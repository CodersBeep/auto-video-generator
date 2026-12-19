"""Render a staged episode.json with the Remotion engine in tools/animator.

The animator draws the silent picture. This module narrates each scene, fits scene lengths to the voice,
adds word-timed captions, and mixes voice, music and loudness with FFmpeg, as the Java2D path does.
"""

import json
import math
import os
import random
import re
from pathlib import Path
from statistics import median
import subprocess

import episode_packaging
import google_tts
import lipsync
import explainer_cards
import narration
import quality
import patterns
import performance
import sound

ANIMATOR = Path(os.environ.get("ANIMATOR_DIR", Path(__file__).resolve().parents[1] / "animator"))
TAIL = 0.45  # seconds of picture after the last word of each scene
MAX_GAP = 0.6
# Implicit animation times from the animator's timeline.ts and grapple.ts.
ACTION_DURATION = {
    "reach": 0.6, "point-at": 0.4, "look-at": 0.3, "emote": 0.25, "open": 0.7, "close": 0.6,
    "pose": 0.45, "tilt": 0.6, "scale": 0.8, "shed": 2, "hide": 0.3, "show": 0.3, "talk-to": 2.5,
    "shrug": 1.1, "wave": 1.6, "nod": 0.9, "bow": 1.5, "celebrate": 1.5, "jump": 0.9,
    "think": 2, "pray": 2, "recoil": 0.8, "strike": patterns.STRIKE_LENGTH, "stagger": 0.8,
    "embrace": 2, "eat": 2, "kneel": 0.6, "stand-up": 0.6, "cower": 0.4, "fall-down": 0.55,
    "knock-back": 1, "sleep": 1.2, "sit": 0.7, "transform": 0.6, "reveal": 3.2, "pour": 1.4, "clasp": 1.6,
    "dip": 1, "drink": 1.6, "look-into": 0.85, "hold-up": 0.75, "pick-up": 0.9, "carry": 0.9,
    "give": 1.1, "drop": 0.7, "throw": 0.7, "put-down": 0.9, "grapple": 3.2,
}
EFFECT_DURATION = {
    "smoke": 1.8, "sparkle": 0.6, "dust": 0.8, "feathers": 2, "drips": 1.6, "splash": 0.15,
    "glow": 1.5, "rays": 4, "rain": 60, "leaves": 6, "sparks": 0.25, "bubbles": 3, "embers": 2, "stone-chips": 0.25,
    "torch-smoke": 2, "boat-wake": 3, "burst": 0.35, "beam": 0.7, "shockwave": 1.15,
    "light-cone": 4, "radiant-burst": 3, "dark-entity": 5, "arch-inset": 5, "spreading-stain": 6, "silhouette-crowd": 6,
}


def sentence_subtitles(words, text, path):
    """An SRT with one cue per sentence from the word timings, the shape caption_timeline expects."""
    def stamp(seconds):
        ms = round(seconds * 1000)
        return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"

    sentences = [s for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s]
    counts = [len(s.split()) for s in sentences]
    if sum(counts) != len(words):  # the voice read a number or symbol as several words: one cue for the line
        sentences, counts = [text.strip()], [len(words)]
    blocks, at = [], 0
    for number, (sentence, count) in enumerate(zip(sentences, counts), 1):
        chunk = words[at:at + count]
        at += count
        blocks.append(f"{number}\n{stamp(chunk[0][0])} --> {stamp(chunk[-1][1])}\n{sentence}\n")
    path.write_text("\n".join(blocks), encoding="utf-8")


# Caption pages: short enough to read at a glance, broken where the voice breaks.
PAGE_WORDS = 6
# A page may end before these words (the phrase that follows starts with them).
JOINERS = {"and", "but", "or", "so", "because", "while", "when", "until", "which", "who", "that", "with", "to", "for",
           "from", "into", "in", "on", "at", "by", "of", "as", "if", "then", "than", "after", "before", "where"}
# Words that lean on the next one: a page never ends on them ("guards their / whole world").
BINDERS = JOINERS | {"the", "a", "an", "their", "his", "her", "its", "our", "my", "your", "this", "these", "those",
                     "whole", "every", "each", "some", "no", "is", "was", "are", "were", "has", "have", "had", "will",
                     "would", "can", "could", "not", "very", "toward", "towards", "over", "under", "through",
                     "about", "against", "between", "without", "across", "onto", "upon", "great", "mighty"}


def word_captions(words, narration):
    """Caption pages from the voice's word timings: at most PAGE_WORDS words, breaking at a sentence end, then at
    a comma, then before a joining word, and never leaving one word alone on a page.

    Each page is {"start", "end", "lines": [text], "words": [{"t", "text"}]} for the highlighted current word.
    """
    spoken = str(narration or "").split()
    texts = spoken if len(spoken) == len(words) else [w[2] for w in words]
    def strength(i):
        """How good a break after word i is (higher is better)."""
        if i >= len(texts) - 1:
            return 5
        word, following = texts[i], re.sub(r"[^\w]", "", texts[i + 1].lower())
        bare = re.sub(r"[^\w']", "", word.lower())
        if re.search(r"[.!?][\"')\]]*$", word):
            return 4
        if re.search(r"[,;:\u2014-][\"')\]]*$", word):
            return 3
        if bare in BINDERS or bare.endswith("'") or bare.endswith("'s"):
            return -1
        if following in JOINERS:
            return 2
        return 1 if words[i + 1][0] - words[i][1] > 0.25 else 0  # a pause in the voice

    pages, start = [], 0
    while start < len(texts):
        left = len(texts) - start
        # A page never runs from the end of one sentence into the next ("to any army. He",
        # docs/plan-purulia-version-4.md part 5.6): break at the first sentence end in reach, whatever it leaves.
        ends = [n for n in range(1, min(PAGE_WORDS, left - 1) + 1) if strength(start + n - 1) >= 4]
        if ends:
            end = start + ends[0]
        elif left <= PAGE_WORDS:
            end = len(texts)
        else:
            # The words up to the sentence's end, which the pages of this sentence share out.
            sentence_left = next((n for n in range(PAGE_WORDS + 1, left + 1) if strength(start + n - 1) >= 4), left)
            # Best break among page lengths 2..PAGE_WORDS that leaves at least two words of the sentence.
            options = [n for n in range(2, PAGE_WORDS + 1) if sentence_left - n >= 2] or [PAGE_WORDS]
            target = sentence_left / -(-sentence_left // PAGE_WORDS)  # even pages: 8 words read as 4 + 4, not 6 + 2
            best = max(options, key=lambda n: (strength(start + n - 1), -abs(n - target)))
            end = start + best
        pages.append((start, end))
        start = end
    out = []
    for number, (a, b) in enumerate(pages):
        finish = pages[number + 1][0] if number + 1 < len(pages) else None
        out.append({"start": round(words[a][0], 3),
                    "end": round(words[finish][0] if finish is not None else words[b - 1][1] + TAIL, 3),
                    "lines": [" ".join(texts[a:b])],
                    "words": [{"t": round(words[i][0], 3), "text": texts[i]} for i in range(a, b)]})
    if out:
        out[0]["start"] = 0.0  # the first page is up as the scene starts
    return out


def _token(word):
    return re.sub(r"[^\w]", "", str(word).casefold())


def retime(scene, words):
    """Move a scene's choreography so its key action lands on the word that names it, as the voice says it.

    The whole timeline and camera shift together, so the wind-up still comes before the blow. A strike with no
    room for its wind-up before the word swings faster.
    """
    key = scene.get("key")
    if not key or not words:
        return False
    wanted = _token(key.get("word"))
    span = next(((start, end) for start, end, word in words if _token(word) == wanted), None)
    if span is None:
        return False
    # The blow lands on the word's stressed beat, just after it starts, not on its first instant.
    spoken = round(span[0] + min(0.2, (span[1] - span[0]) / 2), 3)
    delta = spoken - key["t"]
    timeline = scene.get("timeline", [])
    lead = next((a for a in timeline if a["do"] == "strike" and abs(
        a["t"] + patterns.STRIKE_IMPACT * a.get("duration", patterns.STRIKE_LENGTH) - key["t"]) < 0.06), None)
    for action in timeline:
        if "stride" in action:
            continue  # the procession runs underneath the timed narration beat
        if action["do"] in {"shimmer", "reveal"}:
            continue
        action["t"] = round(action["t"] + delta, 2)
        if action["t"] < 0:
            if action is lead:
                action["duration"] = round(max(0.7, spoken / patterns.STRIKE_IMPACT), 2)
            action["t"] = 0.0
    reveals = {a["t"] for a in timeline if a["do"] == "reveal"}
    for title in scene.get("character_titles", []):
        if title["start"] > 0 and title["start"] not in reveals:
            title["start"] = round(max(0.0, title["start"] + delta), 2)
    camera = scene.get("camera", [])
    for camera_key in camera[1:]:
        camera_key["t"] = round(max(0.0, camera_key["t"] + delta), 2)
    opening = [k for k in camera if k["t"] <= 0.05]
    if len(opening) > 1:
        # The location wide already covers action that was moved to the opening.
        first = opening[0] if opening[0]["shot"] == "establishing" else opening[-1]
        camera[:] = [first] + [k for k in camera if k["t"] > 0.05]
        camera[0]["t"] = 0
    key["t"] = round(spoken, 2)
    return True


def line_gap(scene, pace):
    """Seconds of picture after a line's last word: the beat before the next line, longer after the series line.
    A topic beat's own `hold` (compile_topic.py) wins."""
    if scene.get("hold") is not None:
        return float(scene["hold"])
    text = scene.get("narration", "").lower()
    names = [name.lower() for name in episode_packaging.series_names() if name]
    named = any(name in text for name in names) or "let's begin" in text
    return max(TAIL if not named else 0.0, pace["NARRATION_SERIES_GAP" if named else "NARRATION_LINE_GAP"])


OVERLAYS = ("stamp", "number", "person")
FULL_FRAME = ("card", "graphic", "replay", "map", "quote", "chronology", "host", *explainer_cards.FULL_FRAME)
READ_HOLD = 1.2  # seconds a card's words stay whole on screen to be read (check.ts)
# The timeline's travelling cursor (documentary/Timeline.tsx): move, read, return to the focus, hand off.
TRAVEL, EVENT_READ, RETURN_WAIT, HAND_OFF = 0.9, 1.6, 1.2, 1.1


def spoken_token(word):
    return re.sub(r"^[^\w]+|[^\w]+$", "", str(word).casefold())


def line_end(scenes, index):
    """Index of the last shot of scenes[index]'s line (scenes sharing sequence.group, as check.ts overlayRoom)."""
    group = (scenes[index].get("sequence") or {}).get("group")
    last = index
    while group and last + 1 < len(scenes):
        nxt = scenes[last + 1]
        if any(nxt.get(key) for key in FULL_FRAME) or (nxt.get("sequence") or {}).get("group") != group:
            break
        last += 1
    return last


OPENING_TITLE = 3.0  # seconds a story's title holds its first scene (Episode.tsx "Opening title")
SERIES_CARD = 2.5    # the series card holds at least this long (compile_topic.SERIES_CARD)


SILHOUETTE_RISE = 0.7  # Silhouette.tsx
READ_HOLD = 1.2        # check.ts
PERSON_GAP = 0.6       # compile_topic.PERSON_GAP


def fit_people(scenes, index, person):
    scene, moved, last = scenes[index], [], -PERSON_GAP
    for member in person.get("people", ()):
        wanted = spoken_token(member.get("at_word", ""))
        hit = next((start for start, _, word in scene.get("words") or [] if spoken_token(word) == wanted),
                   None) if wanted else None
        if hit is not None:
            member["start"] = round(max(hit - 0.1 - person.get("start", 0), 0.0), 2)
            moved.append(f"{scene['id']} {member['name']} on \"{member['at_word']}\" at {member['start']:.2f}s")
        member["start"] = round(max(member["start"], last + PERSON_GAP), 2)
        last = member["start"]
    if person.get("people") and line_end(scenes, index) == index:
        needed = person.get("start", 0) + last + SILHOUETTE_RISE + READ_HOLD + 0.05
        scene["duration"] = round(max(scene["duration"], needed), 3)
    return moved


def fit_overlays(scenes, title=False):
    """After the voice: move each date stamp or number with an `at_word` onto the moment that word is spoken, and
    lengthen a line's last shot when an overlay would run past the line. Overlays are never shortened below what the
    writer asked for. With a story `title` on screen, overlays on the first scene wait for it to go. Returns what
    moved, for the log."""
    moved = []
    for index, scene in enumerate(scenes):
        for kind in OVERLAYS:
            spec = scene.get(kind)
            if not isinstance(spec, dict):
                continue
            chip = kind == "stamp" and spec.get("style") == "chip"
            wanted = spoken_token(spec.get("at_word", ""))
            if wanted:
                hit = next((start for start, _, word in scene.get("words") or [] if spoken_token(word) == wanted), None)
                if hit is not None:
                    earliest = OPENING_TITLE if title and index == 0 and not chip else 0.0
                    spec["start"] = round(max(earliest, hit - 0.1), 2)
                    moved.append(f"{scene['id']} {kind} on \"{spec['at_word']}\" at {spec['start']:.2f}s")
            if kind == "person" and spec.get("layout") == "full":
                # A full-frame name card is the shot itself: never trimmed. A row of silhouettes moves each name onto
                # its spoken word, and the line's last shot holds until the last name can be read.
                moved += fit_people(scenes, index, spec)
                continue
            last = index if chip else line_end(scenes, index)
            room = sum(scenes[i]["duration"] for i in range(index, last + 1))
            needed = spec.get("start", 0) + spec.get("duration", 0) + 0.05
            if needed > room and scene.get("picture_slot") and spec.get("duration") and not chip:
                # A slice of a line cut to the next picture: the cut ends the overlay, it never moves the cut.
                spec["duration"] = round(max(0.5, room - spec.get("start", 0) - 0.05), 2)
            elif needed > room:
                scenes[last]["duration"] = round(scenes[last]["duration"] + needed - room, 3)
        for verdict in scene.get("verdicts") or []:
            # docs/plan-purulia-version-4.md part 1: onto its spoken word, inside its own shot
            wanted = spoken_token(verdict.get("at_word", ""))
            hit = next((start for start, _, word in scene.get("words") or [] if spoken_token(word) == wanted),
                       None) if wanted else None
            if hit is not None:
                verdict["start"] = round(max(0.0, hit - 0.1), 2)
                moved.append(f"{scene['id']} verdict on \"{verdict['at_word']}\" at {verdict['start']:.2f}s")
            import compile_topic

            compile_topic.fit_verdict(verdict, scene["duration"])
        if beside := scene.get("host", {}).get("beside"):
            wanted = spoken_token(beside["at_word"])
            hit = next((start for start, _, word in scene.get("words") or [] if spoken_token(word) == wanted), None)
            if hit is not None:
                beside["start"] = round(hit, 2)
                moved.append(f"{scene['id']} portrait on \"{beside['at_word']}\" at {beside['start']:.2f}s")
            scene["duration"] = max(scene["duration"], round(beside["start"] + 0.35, 2))
        moved += fit_map(scene)
        moved += fit_quote(scene)
        moved += fit_chronology(scene)
        moved += explainer_cards.fit(scene)
    return moved


def fit_sounds(scenes):
    """After the voice: a sound the topic chose on a word (`at_word`) starts as the word is spoken, and one that stops
    on a word (`until_word`, here or in a later shot of the same line) stops there. Returns what moved, for the log."""
    moved = []

    def word_at(scene, wanted):
        return next((start for start, _, word in scene.get("words") or [] if spoken_token(word) == wanted), None)

    for index, scene in enumerate(scenes):
        for entry in scene.get("sounds") or ():
            wanted = spoken_token(entry.get("at_word", ""))
            hit = word_at(scene, wanted) if wanted else None
            if hit is not None:
                entry["start"] = round(max(0.0, hit - 0.05), 2)
                moved.append(f"{scene['id']} {entry['name']} on \"{entry['at_word']}\" at {entry['start']:.2f}s")
            until = spoken_token(entry.get("until_word", ""))
            if not until:
                continue
            group, elapsed = (scene.get("sequence") or {}).get("group"), 0.0
            for later in scenes[index:]:
                if later is not scene and (not group or (later.get("sequence") or {}).get("group") != group):
                    break
                found = word_at(later, until)
                if found is not None and elapsed + found > entry.get("start", 0):
                    entry["until"] = round(elapsed + found, 2)
                    break
                elapsed += later["duration"]
    return moved


def fit_host_beside(scene):
    """A portrait beside the host comes in on its spoken name and stays a moment (as fit_overlays places it)."""
    beside = scene.get("host", {}).get("beside")
    if not beside:
        return []
    wanted = spoken_token(beside.get("at_word", ""))
    hit = next((start for start, _, word in scene.get("words") or [] if spoken_token(word) == wanted), None)
    start = hit if hit is not None else beside.get("start", 0)
    scene["duration"] = max(scene["duration"], round(start + 0.35, 2))
    return []


def fit_quote(scene):
    """After the voice: a quote the narrator reads appears word by word from the moment the voice starts it, and the
    card holds until the last word can be read."""
    quote = scene.get("quote")
    if not isinstance(quote, dict):
        return []
    moved = []
    wanted = [spoken_token(word) for word in quote["text"].split() if spoken_token(word)]
    spoken = [(start, spoken_token(word)) for start, _, word in scene.get("words") or []]
    if quote.get("read") and wanted:
        for at in range(len(spoken) - len(wanted) + 1):
            if [word for _, word in spoken[at:at + len(wanted)]] == wanted:
                first, last = spoken[at][0], spoken[at + len(wanted) - 1][0]
                quote["start"] = round(max(0.0, first - 0.1), 2)
                quote["reveal"] = round(last - first, 2)
                moved.append(f"{scene['id']} quote read from {quote['start']:.2f}s over {quote['reveal']:.2f}s")
                break
    needed = round(quote.get("start", 0) + quote.get("reveal", 0) + 0.3 + READ_HOLD, 3)
    if needed > scene["duration"]:
        scene["duration"] = needed
    return moved


def fit_chronology(scene):
    """After the voice: each timeline event with an `at_word` arrives as its word is spoken, events keep their order
    and the cursor's travel time apart, and the timeline holds until it has finished."""
    chronology = scene.get("chronology")
    if not isinstance(chronology, dict):
        return []
    moved = []
    words = scene.get("words") or []
    last = None
    for event in chronology["events"]:
        wanted = spoken_token(event.get("at_word", ""))
        hit = next((start for start, _, word in words if spoken_token(word) == wanted), None) if wanted else None
        if hit is not None:
            event["start"] = round(max(0.0, hit - 0.1), 2)
            moved.append(f"{scene['id']} timeline {event['year']} on \"{event['at_word']}\" at {event['start']:.2f}s")
        if last is not None and event["start"] < last + TRAVEL:
            event["start"] = round(last + TRAVEL + 0.1, 2)
        last = event["start"]
    events = chronology["events"]
    focus = chronology.get("focus", len(events) - 1)
    needed = (events[-1]["start"] + TRAVEL + EVENT_READ + (RETURN_WAIT + TRAVEL if focus < len(events) - 1 else 0)
              + (HAND_OFF if chronology.get("hand_off") else 0))
    if needed > scene["duration"]:
        scene["duration"] = round(needed, 3)
    return moved


def fit_map(scene):
    """After the voice: drop each pin, shade each region and draw each line or route of a built map on the word
    that names it (never before the camera has nearly arrived), and hold the map until all of it can be read."""
    import maps

    record = scene.get("map")
    if not isinstance(record, dict) or "camera" not in record:
        return []
    moved = []
    camera = record["camera"]
    settle = camera.get("start", 0) + camera.get("duration", 0) if camera.get("from") else 0.0
    words = scene.get("words") or []
    for kind, entry in maps.timed_elements(record):
        wanted = spoken_token(entry.get("at_word", ""))
        if not wanted:
            continue
        hit = next((start for start, _, word in words if spoken_token(word) == wanted), None)
        if hit is not None:
            entry["start"] = round(max(0.0, hit - 0.1, settle - 0.4), 2)
            moved.append(f"{scene['id']} map {kind[:-1]} on \"{entry['at_word']}\" at {entry['start']:.2f}s")
    for region in record.get("regions") or []:
        if turn := region.get("turn"):  # a region changes hands only after it has shaded
            turn["start"] = round(max(turn["start"], region["start"] + 0.7), 2)
    needed = round(maps.last_moment(record), 3)
    if needed > scene["duration"]:
        scene["duration"] = needed
    return moved


NUMBER_READ = 3.6  # s a full-frame number needs to arrive, count up and be read (check.ts, NumberReveal.tsx)


def fit_number(scene):
    """After the voice: hold a full-frame number until it has counted up and been read."""
    number = scene.get("number") or {}
    if number.get("layout") == "full":
        scene["duration"] = max(scene["duration"], round(number["start"] + NUMBER_READ, 3))
    return []


def narration_max_gap():
    try:
        gap = float(os.environ.get("NARRATION_MAX_GAP", MAX_GAP))
    except ValueError:
        return MAX_GAP
    return max(TAIL, gap) if math.isfinite(gap) else MAX_GAP


# What a picture slot needs after its words, measured by slot_timing.reading_need before cuts are moved.
SLOT_FITS = (fit_map, fit_quote, fit_chronology, explainer_cards.fit, fit_host_beside, fit_number)


def fit_duration(scene, spoken, *, audio_length=None, fps=24, max_gap=None, travel_shift=0.0, held_next=False,
                 tail=None, continuous=False):
    """Trim the trailing hold after narration and keep the staged beats in view.

    `tail` is the picture held after the last word (the beat before the next line). A `continuous` shot is one
    slice of a line's single take: it ends where its slice ends, because the next shot starts on the next word.
    """
    tail = TAIL if tail is None else tail
    if max_gap is None:
        max_gap = narration_max_gap()
    planned = scene["duration"]
    # Cuts are rounded on the episode clock and the last visible frame precedes the cut.
    frame_margin = 2 / fps
    staged_end = max((key["t"] + frame_margin for key in scene.get("camera", [])), default=0.0)
    if scene.get("sequence"):
        for key in scene.get("camera", []):
            if key["shot"] == "insert" and key.get("ease") == "cut" and key["t"] >= 0.8:
                staged_end = max(staged_end, key["t"] + 1.7 + frame_margin)
    for intro in scene.get("intros", []):
        staged_end = max(staged_end, intro["start"] + intro["duration"])
    if scene.get("key"):
        staged_end = max(staged_end, scene["key"]["t"] + frame_margin)
    actors = {actor["id"] for actor in scene.get("actors", [])}
    for action in scene.get("timeline", []):
        if "stride" in action:
            continue
        verb = action["do"]
        duration = action.get("duration", ACTION_DURATION.get(verb, 0.5))
        if verb == "turn-to-view":
            duration = 0.0
        elif verb == "effect":
            kind = action.get("kind")
            duration = action.get("duration", EFFECT_DURATION.get(kind, 0.5))
            if held_next and (kind in {"beam", "shockwave"} or kind == "burst" and action.get("radial")):
                duration = min(duration, 0.18)  # the climax effect can finish during the next held line
            if kind in {"rain", "leaves"} and not action.get("key"):
                duration = 0.0  # ambient particles can continue up to the cut
        elif verb == "throw":
            duration = max(duration, duration * 0.55 + 0.9)  # the prop lands after release
        elif verb == "flash":
            duration = frame_margin + 0.12
        # The animator can lengthen travel for distance and actor scale. Keep the staged allowance
        # when the JSON alone does not give a reliable finish for that movement.
        if (verb in {"walk-to", "run-to"} or
                (verb in {"move", "climb", "push"} and "duration" not in action) or
                (verb == "move" and action.get("who") in actors and action.get("path", "line") in {"line", "curve"})):
            staged_end = max(staged_end, planned + travel_shift)
        staged_end = max(staged_end, action["t"] + duration + frame_margin)
    audio_end = audio_length + 1 / fps if audio_length is not None else 0.0
    if continuous:
        scene["duration"] = round(max(0.5, spoken, staged_end), 9)
    else:
        scene["duration"] = round(max(0.5, spoken + tail, audio_end, staged_end,
                                      min(planned, spoken + max_gap)), 9)
    falls = {cue["who"]: cue["t"] for cue in scene.get("timeline", []) if cue["do"] == "fall-down"}
    for cue in scene.get("timeline", []):
        if "stride" in cue:
            walking = max(0.05, falls.get(cue["who"], scene["duration"]) - cue["t"])
            cue["stride"] = round(min(1, cue["stride"] / cue["duration"] * walking), 6)
            cue["duration"] = walking


def animator(*args, capture=False):
    tsx = ANIMATOR / "node_modules" / ".bin" / "tsx"
    if not tsx.exists():
        raise ValueError(f"The Remotion engine is not installed. Run npm ci in {ANIMATOR}")
    return subprocess.run(["node", "--import", "tsx", "render.ts", *map(str, args)], cwd=ANIMATOR, check=not capture,
                          capture_output=capture, text=True)


def drop_stray_stands(scene):
    """The table a line staged to show one thing on (id "stand") goes when nothing in the scene uses it any more,
    as when the garland was lifted off it in an earlier line and the table was carried on alone."""
    if not scene.get("props") or scene.get("card") or scene.get("graphic") or scene.get("replay"):
        return
    from director import STAGING_FURNITURE, references

    used = references({**scene, "props": [p for p in scene["props"] if p.get("id") != "stand"]})
    scene["props"] = [p for p in scene["props"]
                      if not (p.get("id") == "stand" and p.get("kind") in STAGING_FURNITURE and "stand" not in used)]


def prepare(episode):
    """Turn the planner-friendly forms into what the animator draws, in place.

    A graphic written as {"type", "data", "heading"} is built by graphics.build (with country outlines for
    maps); a region map written as {"view", "regions", "pins", ...} is built by maps.build; an icon prop or a chapter card's emblem names a thing in plain words and gets the closest library icon.
    Every icon used is
    embedded once in episode["icons"]. Returns problems the planner can fix, in plain words.
    """
    import graphics
    import icons

    import ai_episode
    keep_cards = str(ai_episode.local_settings().get("STORY_NAME_CARDS", "")).strip().lower() in {"1", "true", "yes"}
    found = []
    used = set()
    for scene in episode.get("scenes", []):
        if episode.get("format") == "story":
            scene.pop("character_titles", None)
            if not keep_cards:
                scene.pop("intros", None)
        where = f"scene {scene.get('id', '?')}"
        drop_stray_stands(scene)
        graphic = scene.get("graphic")
        if isinstance(graphic, dict) and "data" in graphic:
            try:
                built = graphics.build(graphic.get("type"), graphic["data"], scene.get("narration", ""))
            except ValueError as error:
                found.append(f"{where}: {graphic.get('type')} graphic: {error}")
            else:
                scene["graphic"] = {**built, "heading": graphic.get("heading", "")}
        if isinstance(scene.get("map"), dict):
            import maps
            try:
                scene["map"] = maps.build(scene["map"])
            except maps.MapError as error:
                found.append(f"{where}: map: {error}")
        for item in (scene.get("graphic") or {}).get("items", []):
            if item.get("icon"):
                used.add(item["icon"])
        card = scene.get("card")
        if isinstance(card, dict) and card.get("emblem"):
            wanted = card["emblem"]
            name = wanted if icons.exists(wanted) else icons.resolve(wanted)
            if name:
                card["emblem"] = name
                used.add(name)
            else:
                found.append(f"{where}: no icon looks like {wanted!r} for the chapter emblem; name a common object")
        for event in (scene.get("chronology") or {}).get("events", []):
            wanted = event.get("emblem")
            if not wanted:
                continue
            name = wanted if icons.exists(wanted) else icons.resolve(wanted)
            if name:
                event["emblem"] = name
                used.add(name)
            else:
                found.append(f"{where}: no icon looks like {wanted!r} for the {event.get('year')} event; name a common object")
        icon_fields = [(step, "icon", f"process step {step.get('id')}") for step in (scene.get("process") or {}).get("steps", [])]
        icon_fields += [(scene["compare"][key], "emblem", f"comparison's {key} side") for key in ("left", "right")
                        if isinstance(scene.get("compare"), dict)]
        icon_fields += [(item, "icon", f"facts item {i + 1}")
                        for i, item in enumerate((scene.get("facts") or {}).get("items", []))]
        icon_fields += [(item, "icon", f"cutout icon {i + 1}")
                        for i, item in enumerate((scene.get("cutout") or {}).get("icons", []))]
        for holder, field, what in icon_fields:
            wanted = holder.get(field)
            if not wanted:
                continue
            name = wanted if icons.exists(wanted) else icons.resolve(wanted)
            if name:
                holder[field] = name
                used.add(name)
            else:
                found.append(f"{where}: no icon looks like {wanted!r} for the {what}; name a common object")
        for prop in scene.get("props", []):
            if prop.get("kind") != "icon":
                continue
            wanted = prop.get("icon", "")
            name = wanted if icons.exists(wanted) else icons.resolve(wanted)
            if not name:
                found.append(f"{where}: no icon looks like {wanted!r}; name a common object")
                continue
            prop["icon"] = name
            used.add(name)
    episode["icons"] = {**episode.get("icons", {}), **{name: icons.svg(name) for name in sorted(used)}}
    return found


def problems(path):
    """Problems the animator finds in an episode file; empty when it can draw all of it."""
    result = animator("check", path, capture=True)
    try:
        return json.loads(result.stdout or result.stderr)["problems"]
    except (json.JSONDecodeError, KeyError):
        raise RuntimeError(f"The animator could not check {path}: {result.stderr.strip()}") from None


def voice_levels(ffmpeg, voice):
    """Voice loudness 24 times a second (0..1), which drives the speaking character's mouth."""
    result = subprocess.run([ffmpeg, "-v", "error", "-i", str(voice), "-af",
                             "aresample=24000,asetnsamples=n=1000:p=0,astats=metadata=1:reset=1,"
                             "ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-",
                             "-f", "null", "-"], capture_output=True, text=True, check=True)
    levels = []
    for row in result.stdout.splitlines():
        if row.startswith("lavfi.astats.Overall.RMS_level="):
            value = row.split("=", 1)[1]
            decibels = -90.0 if value in ("-inf", "inf", "nan") else float(value)
            levels.append(round(min(1.0, max(0.0, (decibels + 42) / 26)), 3))
    return levels


def captions(timeline):
    rows = []
    for row in timeline.read_text(encoding="utf-8").splitlines():
        start, end, *lines = row.split("\t")
        rows.append({"start": float(start), "end": float(end), "lines": two_lines(lines)})
    return rows


def two_lines(lines):
    """Caption boxes hold two lines; a longer page is rewrapped into two balanced lines, never cut short."""
    lines = [line for line in lines if line.strip()]
    if len(lines) <= 2:
        return lines
    words = " ".join(lines).split()
    total = sum(len(word) + 1 for word in words)
    used = 0
    for index, word in enumerate(words):
        used += len(word) + 1
        if used >= total / 2:
            return [" ".join(words[:index + 1]), " ".join(words[index + 1:])]
    return [" ".join(words)]


def mux_args(ffmpeg, picture, mixed, normalization, output):
    return [ffmpeg, "-v", "error", "-y", "-i", str(picture), "-i", str(mixed),
            "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-af", normalization,
            "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-shortest",
            "-movflags", "+faststart", str(output)]


def loudness_levels(ffmpeg, audio, target):
    analysis = subprocess.run([ffmpeg, "-nostats", "-i", str(audio), "-vn", "-af",
                               target + ":print_format=json", "-f", "null", "-"],
                              capture_output=True, text=True, check=True)
    levels, _ = json.JSONDecoder().raw_decode(analysis.stderr[analysis.stderr.rindex("{"):])
    return levels


PEAK_MARGIN = 1.0  # dB the fallback limiter sits under the true-peak ceiling (AAC overshoots a little)
LOUDNESS = float(re.search(r"I=(-?[\d.]+)", sound.LOUDNESS_TARGET).group(1))  # LUFS the finished video is mixed to
LOUDNESS_SLACK = 1.0   # LU either side of it before the check warns


def check_loudness(measured):
    """The finished video's loudness stays at -14 LUFS with music and sounds in it (docs/plan-background-sound.md):
    a warning when it lands more than LOUDNESS_SLACK away."""
    if not math.isfinite(measured) or abs(measured - LOUDNESS) > LOUDNESS_SLACK:
        quality.warn(f"Final loudness is {measured:.1f} LUFS; it should be {LOUDNESS:g} LUFS (within "
                     f"{LOUDNESS_SLACK:g} LU)")
    else:
        print(f"Final loudness {measured:.1f} LUFS", flush=True)


def normalize_and_mux(ffmpeg, picture, mixed, rendered):
    target = sound.LOUDNESS_TARGET
    levels = loudness_levels(ffmpeg, mixed, target)
    measured = {"I": "input_i", "TP": "input_tp", "LRA": "input_lra", "thresh": "input_thresh"}
    # Encoding can create new intersample peaks. Check the delivered AAC and compensate for its overshoot.
    ceiling = -1.0
    for attempt in range(5):
        normalization = target.replace("TP=-1:", f"TP={ceiling:.2f}:")
        if all(math.isfinite(float(levels[key])) for key in (*measured.values(), "target_offset")):
            normalization += "".join(f":measured_{name}={levels[key]}" for name, key in measured.items())
            normalization += f":offset={levels['target_offset']}:linear=true"
        if attempt == 4:
            # loudnorm can stall on a peak it will not lower (archive soundbites with sharp transients): a last pass
            # puts a lookahead limiter after it, PEAK_MARGIN dB under the ceiling, for the encoder's overshoot.
            normalization += f",alimiter=limit={10 ** ((ceiling - PEAK_MARGIN) / 20):.4f}:level=0:latency=1"
        subprocess.run(mux_args(ffmpeg, picture, mixed, normalization, rendered), check=True)
        final = loudness_levels(ffmpeg, rendered, target)
        peak = float(final["input_tp"])
        if peak <= -1:
            if "input_i" in final:
                check_loudness(float(final["input_i"]))
            return
        ceiling = max(-9, ceiling - (peak + 1) - .15)
    raise ValueError(f"Final AAC true peak is {peak:.2f} dBTP after normalization")


LEAD_CLEAR = 0.05  # seconds a voice that leads its scene (voice_lead) keeps clear of the voice before it


def voice_pieces(scenes, voices, starts, fps, spans=None, bites=None):
    """Where each voice plays on the episode timeline: ([sound.Placed], {scene index: episode time of the scene's
    voice clock 0}).

    A narrated line is one piece of its take, laid whole at the line's first shot: the shots after it only change the
    picture, so the voice is never cut inside the line. Shots join the piece while their slices of the take
    (`spans`, scene id to (take, start, end)) follow on and their scenes follow on by the same time. Anything else
    is a piece of its own: a slice of the take at its scene's start, or the scene's voice file (a soundbite's stem,
    the closing question with its call to subscribe). A scene's `voice_lead` starts its voice that many seconds
    before its picture, never over the voice before it.
    """
    spans, bites = spans or {}, bites or {}
    clocks = [start / fps for start in starts[:-1]]
    exact, elapsed = [], 0.0
    for scene in scenes:
        exact.append(elapsed)
        elapsed += scene["duration"]
    pieces, voice_at, run = [], {}, None
    last_end = 0.0  # where the last voice placed so far stops speaking

    def close():
        nonlocal run
        if run:
            pieces.append(sound.Placed(Path(run["take"]), run["at"], run["a"], run["b"]))
        run = None

    for i, scene in enumerate(scenes):
        voice = bites.get(i) if i in bites else voices[i]
        if not voice:
            close()
            continue
        span = None if i in bites else spans.get(scene.get("id"))
        if (span and run and span[0] == run["take"] and abs(span[1] - run["b"]) < 1e-3
                and abs((exact[i] - run["exact"]) - (span[1] - run["a"])) < .01):
            run["b"] = span[2]
            voice_at[i] = run["at"] + span[1] - run["a"]
        else:
            close()
            at = clocks[i]
            lead = float(scene.get("voice_lead") or 0) if i not in bites else 0.0
            if lead > 0:
                at = min(at, max(at - lead, last_end + LEAD_CLEAR, 0.0))
            if span:
                run = {"take": span[0], "a": span[1], "b": span[2], "at": at, "exact": exact[i]}
            else:
                pieces.append(sound.Placed(Path(voice), at))
            voice_at[i] = at
        words = scene.get("words") if i not in bites else None
        spoken = words[-1][1] if words else (span[2] - span[1] if span else scene["duration"])
        last_end = max(last_end, voice_at[i] + spoken)
    close()
    return pieces, voice_at


def trim_overlaps(ffmpeg, pieces):
    """Each piece ends where the next one starts, if it would run on into it (with its fade, inside the silence)."""
    out = sorted(pieces, key=lambda piece: piece.at)
    for k, (piece, following) in enumerate(zip(out, out[1:])):
        end = piece.end if piece.end is not None else sound.audio_length(ffmpeg, piece.path)
        if piece.at + end - piece.start > following.at + 1e-6:
            out[k] = piece._replace(end=piece.start + max(0.0, following.at - piece.at))
    return out


def mix_episode_audio(episode, voices, work, ffmpeg, headlines=(), title=None, spans=None):
    """Mix an already timed episode with its narration once over the whole timeline. A soundbite scene plays its
    excerpt's own sound in place of a narration stem, with no music, ambience or sound effects under it (soundbites.py).

    The voice is one track: each narrated line's take laid whole at its start (voice_pieces), never cut per shot.
    The bed (score and ambience) is rendered per scene against the episode clock and each scene's bed overlaps the
    next by sound.JOIN, crossfaded; every effect, clip and voice piece fades in and out. Voice, bed and effects are
    mixed in one pass. `spans` (scene id to (take, start, end)) says which slice of a take each scene's voice is.
    Also writes work/voice.wav (the voice track with the soundbites) and work/audio.json, the timing record the quality
    gate's click and silence checks read (cuts, speech, effects, ending)."""
    import soundbites

    work = Path(work)
    scenes = episode["scenes"]
    voices = list(voices)
    bites = {i: work / scene["clip"]["soundbite"]["audio_src"] for i, scene in enumerate(scenes)
             if soundbites.is_soundbite(scene)}
    fps = episode.get("fps", 24)
    library = sound.render(ffmpeg, work) if sound.enabled() else None
    elapsed = 0.0
    documentary = sound.is_documentary(episode)
    music_moods = sound.score_moods(scenes, (episode.get("topic") or {}).get("roles") or {}, documentary)
    music_levels = sound.music_levels(scenes)
    music_rng = random.Random(episode.get("title") or title or "")
    track, piece_start, piece_end = None, 0.0, 0
    effect_turns = {}
    ambiences = [() if i in bites else loops for i, loops in enumerate(sound.ambience_sequence(scenes))]
    if documentary:
        ambiences = [tuple(loop for loop in loops if loop != "wind") for loops in ambiences]
    starts = [0]
    for scene in scenes:
        elapsed += scene["duration"]
        starts.append(round(elapsed * fps))
    lengths = [(b - a) / fps for a, b in zip(starts, starts[1:])]
    total = starts[-1] / fps
    if library and documentary:
        cue_lists, left_out = sound.doc_sequence(scenes, lengths)
        for scene_id, name, reason in left_out:
            quality.warn(f"Sound {name} on {scene_id} was left out: {reason}")
    else:
        cue_lists = sound.cue_sequence(scenes, lengths) if library else [[] for _ in scenes]
    cue_lists = [[] if i in bites else cues for i, cues in enumerate(cue_lists)]
    if library:
        import name_reveals

        # The name hit is the scene's headline sound: it replaces any other cue too close to it.
        for i, scene in enumerate(scenes):
            for t, name in name_reveals.hits(scene):
                if t < lengths[i]:
                    cue_lists[i] = sorted([cue for cue in cue_lists[i] if abs(cue[0] - t) >= 1.2] + [(t, name)])
    music_beats = [(starts[i] / fps + t, reveal) for i, scene in enumerate(scenes)
                   for t, reveal in sound.climaxes(scene, scene.get("id") in headlines) if 0 <= t < lengths[i]]
    levels = []
    for i, voice in enumerate(voices):
        if voice and i not in bites:
            level = sound.integrated_level(ffmpeg, voice)
            if level is not None:
                levels.append(level)
    voice_level = median(levels) if levels else sound.VOICE_REFERENCE
    for i, audio in bites.items():
        if not audio.is_file():
            raise ValueError(f"Soundbite {scenes[i]['id']} has no sound file at {scenes[i]['clip']['soundbite']['audio_src']}")
        voices[i] = soundbites.stem(ffmpeg, audio, work / f"soundbite-{i}.wav", lengths[i], voice_level)
    pieces, voice_at = voice_pieces(scenes, voices, starts, fps, spans,
                                    {i: voices[i] for i in bites})
    pieces = trim_overlaps(ffmpeg, pieces)
    speech = []
    for i, (scene, voice) in enumerate(zip(scenes, voices)):
        if not voice or i not in voice_at:
            continue
        clock = voice_at[i]
        words = scene.get("words") if i not in bites else None
        windows = [(a, b) for a, b, _ in words] if words else sound.detect_speech(ffmpeg, voice, lengths[i])
        speech.extend((clock + a, clock + b) for a, b in windows)
    speech = sound.merge_speech(speech)
    if library:
        placed = sound.accents(scenes, [s / fps for s in starts[:-1]], lengths, speech, cue_lists, ambiences,
                               episode.get("tradition", ""), library, documentary)
        for i, extra in enumerate(placed):
            cue_lists[i] = sorted(cue_lists[i] + extra)
    count = len(scenes)
    beds, effects = [], []
    bite_starts = sorted(starts[i] / fps for i in bites)
    for index, scene in enumerate(scenes):
        start, length = starts[index] / fps, lengths[index]
        if index == piece_end:
            piece_start = start
            piece_end = next((i for i in range(index + 1, count) if music_moods[i] != music_moods[index]), count)
            track = sound.music_track(music_moods[index], episode.get("tradition"), music_rng, track)
        previous = ambiences[index - 1] if index else ()
        following = ambiences[index + 1] if index + 1 < count else ()
        fade = min(sound.AMBIENCE_FADE, length / 2)
        extra = sound.JOIN if index + 1 < count else 0.0
        bed, music_mood = sound.bed(
            ffmpeg, work, index, count, start, length, scene, music_moods[index], start - piece_start,
            speech=sound.nearby_speech(speech, start, length),
            span=(speech[0][0] - start, speech[-1][1] - start) if speech else None,
            beats=[(t - start, reveal) for t, reveal in music_beats if t - sound.SWELL_LEAD < start + length and t + sound.SWELL_TAIL > start],
            surroundings=(previous, ambiences[index], following), fade_in=fade, fade_out=fade, track=track,
            voice_level=voice_level, music_end=index + 1 == piece_end,
            piece_duration=starts[piece_end] / fps - piece_start,
            bed_levels=(music_levels[index - 1] if index else music_levels[0], music_levels[index]), extra=extra,
            through=documentary)
        # The beds of two scenes overlap by JOIN and crossfade there: complementary fades over the same span.
        beds.append(sound.Placed(bed, start, 0.0, length + extra, fade=sound.JOIN))
        cues = cue_lists[index]
        for t, name in cues:
            paths, gain = library[name]
            effect_turns[name] = effect_turns.get(name, -1) + 1
            path = paths[effect_turns[name] % len(paths)]
            at = start + t
            # An effect may ring on past its cut, but never into a soundbite or past the end. A long sound (a hum, a
            # bed of crickets) stops where its limit says, with a gentle fade.
            stop = min([b for b in bite_starts if b > at + 1e-6] + [total])
            limit = sound.cue_length(scene, t, name, documentary)
            whole = sound.audio_length(ffmpeg, path)
            played = min(whole, stop - at, limit if limit is not None else whole)
            fade = sound.LONG_FADE if limit is not None and played >= 4 * sound.LONG_FADE else sound.EDGE_FADE
            effects.append(sound.Placed(path, at, 0.0, played, gain, fade))
        print(f"Mixed audio for scene {scene['id']}: {length:.2f}s, {music_mood} music, "
              + f"ambience {', '.join(ambiences[index]) or 'none'}"
              + (f", sounds {', '.join(name for _, name in cues)}" if cues else ""), flush=True)

    voice_track = sound.place(ffmpeg, pieces, total, work / "voice.wav")
    mixed = work / "sound.wav"
    sound.place(ffmpeg, [sound.Placed(voice_track, 0.0, fade=0), *beds, *effects], total, mixed, channels=2)
    ending = starts[-2] / fps if count and (scenes[-1].get("card") or scenes[-1].get("id") == "end") else total
    record = {"fps": fps, "duration": round(total, 6), "cuts": [round(s / fps, 6) for s in starts[1:-1]],
              "speech": [[round(a, 3), round(b, 3)] for a, b in speech],
              "effects": [[round(e.at, 3), round(e.end - e.start, 3)] for e in effects],
              "ending": round(ending, 6)}
    import pace_report

    record["scenes"] = pace_report.scene_records(episode)  # for pace_report.py's breakdown of the silent time
    (work / "audio.json").write_text(json.dumps(record), encoding="utf-8")
    return mixed


def check_audio(ffmpeg, work, rendered, output):
    """The quality gate's audio checks on the rendered video: a click at a picture cut fails the render (it lists the
    times; AUDIO_CLICKS=warn makes it a warning); a span over quality_gate.SILENCE_MAX seconds with no voice,
    soundbite or sound effect is a warning. The timing record is kept beside the video as <name>.audio.json, so
    `quality_gate.py clicks|silence` can be run on it again later."""
    import quality_gate

    record_path = Path(work) / "audio.json"
    if not record_path.is_file():
        return
    record = json.loads(record_path.read_text(encoding="utf-8"))
    Path(output).with_suffix(".audio.json").write_text(json.dumps(record, indent=1) + "\n", encoding="utf-8")
    voice = Path(work) / "voice.wav"
    heard = quality_gate.voice_windows(ffmpeg, voice) if voice.is_file() else ()
    for warning in quality_gate.silence_warnings(record, heard):
        quality.warn(f"Dead air: {warning}")
    clicks = quality_gate.clicks(quality_gate.read_audio(ffmpeg, rendered), record["cuts"])
    if clicks and os.environ.get("AUDIO_CLICKS", "fail") == "warn":
        quality.warn(quality_gate.click_problem(clicks))
    elif clicks:
        raise ValueError(quality_gate.click_problem(clicks) + " (AUDIO_CLICKS=warn renders anyway)")
    else:
        print(f"Audio checked: no clicks at {len(record['cuts'])} picture cuts", flush=True)


def establishing_only(scene):
    """The scene's own setting, people and props under one establishing shot with no staged action or hero framing."""
    for key in ("insert", "intros", "sequence"):
        scene.pop(key, None)
    scene["timeline"] = []
    scene["camera"] = [{"t": 0, "shot": "establishing"}]
    if scene.get("transition_in") == "continue":
        scene["transition_in"] = "dissolve"


def render_episode(source, work, output, args):
    """Narrate, time and render an episode to `output`. Returns the episode as rendered (scenes fitted to the voice)."""
    from preview import caption_timeline  # imported here: preview imports this module lazily

    episode = json.loads(Path(source).read_text(encoding="utf-8"))
    episode_packaging.silence_story_titles(episode)
    episode_packaging.drop_name_labels(episode)
    from explainers import refit

    refit(episode["scenes"])
    from director import manifest
    from editing import transitions

    chosen = transitions(episode, manifest().get("transitions"))  # dissolves, double exposures, slides, cuts between places
    import soundbites

    soundbites.settle(episode)  # plain cuts around soundbites, whatever the transitions chose
    if chosen:
        print("Transitions: " + ", ".join(f"{count} {kind}" for kind, count in sorted(chosen.items())), flush=True)
    chaptered = any(scene.get("card", {}).get("chapter") for scene in episode["scenes"])
    recover = chaptered or getattr(args, "minutes", None) is not None

    def validate_staging(path):
        def validate():
            found = prepare(episode)
            path.write_text(json.dumps(episode_packaging.without_headlines(episode), ensure_ascii=False), encoding="utf-8")
            return found + problems(path)

        found = validate()
        if found and recover:
            from director import hold_establishing, manifest
            from myth_actions import stage_orbit

            catalog = manifest()
            scenes = episode["scenes"]

            def failures(issues):
                by_scene = {}
                for issue in issues:
                    match = re.match(r"scene ([a-z0-9-]+):", issue)
                    if match:
                        sid = match[1]
                    elif (match := re.match(r"scenes\.(\d+)\b", issue)) and int(match[1]) < len(scenes):
                        sid = scenes[int(match[1])]["id"]
                    else:
                        continue
                    by_scene.setdefault(sid, []).append(issue)
                return by_scene

            def break_invalid_holds():
                for before, scene in zip(scenes, scenes[1:]):
                    if scene.get("transition_in") == "continue" and (
                            before.get("card") or before.get("graphic") or before.get("replay")
                            or before.get("sequence", {}).get("id") != scene.get("sequence", {}).get("id")):
                        scene["transition_in"] = "dissolve"

            quality.warn("Final animator check needed local scene recovery: " + "; ".join(found))
            failing = failures(found)
            for scene in scenes:
                issues = failing.get(scene["id"])
                if not issues or scene.get("card"):
                    continue
                scene.pop("insert", None)
                scene.pop("intros", None)
                if all(any(word in issue for word in ("insert", "intro", "journey", "relationship")) for issue in issues):
                    continue
                hold_establishing(scene, episode["cast"], catalog)
                stage_orbit(scene, episode["cast"])
            break_invalid_holds()
            found = validate()
            if found:
                # First keep the scene's own place and people under a plain establishing frame; only a scene that is
                # still rejected loses them (a flat cream frame is the worst outcome, a wide shot of the set is fine).
                quality.warn("Showing the establishing frame for scenes the animator still rejects")
                for scene in scenes:
                    if scene["id"] in failures(found) and not scene.get("card"):
                        establishing_only(scene)
                break_invalid_holds()
                found = validate()
            if found:
                if episode.get("topic"):
                    # A topic's shot is a page, a photo or a map: its minimal composition is an empty background, which
                    # once left a document's line on six blank seconds. Stop, so the shot gets fixed.
                    raise ValueError("The animator cannot draw this episode:\n  " + "\n  ".join(found))
                quality.warn("Using a minimal composition for scenes the animator still rejects")
                failing = failures(found)
                for scene in scenes:
                    if scene["id"] in failing and not scene.get("card"):
                        base = {key: scene[key] for key in ("id", "narration", "duration")}
                        scene.clear()
                        scene.update(base, setting={"id": "plain"}, transition_in="cut",
                                     camera=[{"t": 0, "shot": "establishing"}])
                break_invalid_holds()
                found = validate()
        if found:
            raise ValueError("The animator cannot draw this episode:\n  " + "\n  ".join(found))

    validate_staging(work / "prepared.json")
    scenes = episode["scenes"]

    pace = narration.settings()

    def finish(text, voice, words):
        """Subtitles and captions for one clip, from its word timings."""
        if args.subtitles and words:
            sentence_subtitles(words, text, voice.with_suffix(".srt"))
        if args.subtitles:
            caption_timeline(voice.with_suffix(".srt"), voice.with_suffix(".tsv"), text)

    def probe_length(voice):
        return float(subprocess.check_output(
            [args.ffprobe, "-v", "error", "-show_entries", "format=duration",
             "-of", "default=nw=1:nk=1", str(voice)], text=True))

    end = scenes[-1]
    cta = (episode_packaging.story_cta(episode.get("title"), myth=bool(episode.get("tradition")))
           if episode.get("format") == "story" and end.get("id") == "end"
           and (end.get("card") or {}).get("calm") and end.get("narration", "").strip() else None)
    if cta and (pointer := (end.get("card") or {}).get("pointer")):
        cta = f"{cta} {pointer}"  # wave 3 E2: the voice points to the next video over the end-screen space
    headlines = {scenes[i]["id"] for i in sound.headline_turns(scenes)} if episode.get("format") == "story" else set()
    lines = [group for group in narration.line_groups(scenes) if not (cta and scenes[group[1]] is end)]
    continuing = {index for first, last in lines for index in range(first, last)}  # all but a line's last shot
    wanted = [(index, scene.get("narration", "")) for index, scene in enumerate(scenes)]
    if cta:
        wanted.append(("cta", cta))
    joined = {index + 1 for index in continuing if scenes[index].get("picture_slot")}
    cut_durations, take_slices = {}, {}
    clips = google_tts.narrate_items(wanted, work, args.ffmpeg, pace, finish=finish, joined=joined,
                                    cut_durations=cut_durations, slices=take_slices,
                                    myth=bool(episode.get("tradition")))
    narrated = [clips.get(index) for index in range(len(scenes))]
    cta_audio = clips.get("cta")
    voices = [item[0] if item else None for item in narrated]

    fps = episode.get("fps", 24)
    max_gap = narration_max_gap()
    total_narration = silence_removed = 0.0
    for index, (scene, item) in enumerate(zip(scenes, narrated)):
        if item is None:
            continue
        voice, words = item
        audio_length = probe_length(voice)
        spoken = words[-1][1] if words else audio_length
        planned = scene["duration"]
        if scene is end and cta_audio:
            cta_voice, cta_words = cta_audio
            # Match the caption offset to the padded question's audio length.
            offset = audio_length + episode_packaging.CTA_PAUSE
            cta_length = probe_length(cta_voice)
            combined = work / "voice-end.wav"
            subprocess.run([args.ffmpeg, "-v", "error", "-y", "-i", str(voice), "-i", str(cta_voice),
                            "-filter_complex", f"[0:a]apad=pad_dur={episode_packaging.CTA_PAUSE}[question];"
                            "[question][1:a]concat=n=2:v=0:a=1[out]",
                            "-map", "[out]", "-c:a", "pcm_s16le", str(combined)], check=True)
            voices[index] = combined
            take_slices.pop(index, None)  # the voice is now the question and the call together, not a take's slice
            if words and cta_words:
                end["words"] = words + [[a + offset, b + offset, word] for a, b, word in cta_words]
            # The question is shown once, while it is spoken; the call to subscribe gets its own end card.
            end["card"]["end_at"] = round(offset, 3)
            end["card"]["subscribe_at"] = offset + cta_length
            end["duration"] = max(episode_packaging.END_LENGTH, end["card"]["subscribe_at"] + episode_packaging.CTA_HOLD)
            if end["card"].get("end_screen"):
                # Wave 3 E2: at least END_SCREEN seconds of clear space after the closing line, for YouTube's elements.
                end["duration"] = max(end["duration"], round(offset + episode_packaging.END_SCREEN, 3))
            end["captions"] = []
            if args.subtitles:
                pages = word_captions(cta_words, cta) if cta_words else captions(cta_voice.with_suffix(".tsv"))
                for page in pages:
                    page["start"] += offset
                    page["end"] += offset
                    for word in page.get("words", []):
                        word["t"] += offset
                end["captions"] = pages
            total_narration += spoken + (cta_words[-1][1] if cta_words else cta_length)
            continue
        if scene.get("camera"):
            scene["camera"] = [key for key in scene["camera"] if not key.get("paced")]
        travel_shift = 0.0
        if args.subtitles and not scene.get("card", {}).get("calm"):
            scene["captions"] = word_captions(words, scene.get("narration")) if words \
                else captions(voice.with_suffix(".tsv"))
            if not words and scene["captions"]:
                spoken = scene["captions"][-1]["end"]
        if words:
            scene["words"] = words  # kept for captions and lip-sync
            original_key_time = (scene.get("key") or {}).get("t", 0.0)
            if retime(scene, words):
                travel_shift = max(0.0, scene["key"]["t"] - original_key_time)
                print(f"Timed {scene['id']}'s {scene['key'].get('pattern')} to \"{scene['key']['word']}\" "
                      f"at {scene['key']['t']:.2f}s", flush=True)
        next_scene = scenes[index + 1] if index + 1 < len(scenes) else {}
        held_next = bool(scene.get("sequence") and next_scene.get("transition_in") == "continue"
                         and next_scene.get("sequence", {}).get("id") == scene["sequence"]["id"])
        if index in continuing:
            # A slice of a line's one take: the shot lasts exactly as long as its slice, so the next shot starts on
            # the next word and the voice never gaps or doubles at the cut.
            if scene.get("picture_slot"):
                scene["duration"] = cut_durations[index]
            else:
                fit_duration(scene, audio_length, fps=fps, max_gap=max_gap, travel_shift=travel_shift,
                             held_next=held_next, continuous=True)
        else:
            fit_duration(scene, spoken, audio_length=audio_length, fps=fps, max_gap=max_gap,
                         travel_shift=travel_shift, held_next=held_next, tail=line_gap(scene, pace))
        if scene.get("card", {}).get("calm"):
            scene["duration"] = max(scene["duration"], episode_packaging.END_LENGTH)
        if scene.get("card", {}).get("series"):
            scene["duration"] = max(scene["duration"], SERIES_CARD)  # the mark, the series and the title can be read
        if words:
            # After the retime, which moves the choreography: these cues are already on their words.
            acted = performance.cue(scene, words)
            if acted:
                print(f"Acting in {scene['id']}: {'; '.join(acted)}", flush=True)
        if scene.get("speaker"):
            scene["voice_levels"] = voice_levels(args.ffmpeg, voice)
        total_narration += spoken
        silence_removed += max(0.0, planned - scene["duration"])
    print(f"Total narration: {total_narration:.2f}s, total silence removed: {silence_removed:.2f}s", flush=True)
    slice_lengths = {i: scenes[i]["duration"] for i in continuing if scenes[i].get("picture_slot")}
    # The voice is faster than the compiler's estimate, so a picture's slice of its line can come out shorter than
    # the picture needs. Move the cuts inside the line's take instead of failing (slot_timing), before the overlays
    # are placed on the words each picture now carries.
    import shot_pacing
    import slot_timing

    rebalanced = slot_timing.rebalance_lines(
        scenes, lines, take_slices, minimum=shot_pacing.MIN_SHOT if episode.get("topic") else 0.0,
        fits=SLOT_FITS, ffmpeg=args.ffmpeg, voices=voices, lengths=slice_lengths,
        captions=word_captions if args.subtitles else None)
    if rebalanced:
        print("Moved cuts for reading time: " + "; ".join(rebalanced), flush=True)
    # A topic's title is on its series card, so the first shot carries no opening title for overlays to wait for.
    timed = fit_overlays(scenes, title=episode.get("format") == "story" and bool(episode.get("title"))
                         and not episode.get("series"))
    for i, length in slice_lengths.items():
        if scenes[i]["duration"] > length + 0.05:
            raise ValueError(f"Picture {scenes[i]['id']} needs more reading time before its cut")
        scenes[i]["duration"] = length
    if timed:
        print("Overlays on their words: " + "; ".join(timed), flush=True)
    voiced = fit_sounds(scenes)
    if voiced:
        print("Sounds on their words: " + "; ".join(voiced), flush=True)
    # A photo's move peaks on its stressed word (compile_topic.plan_moves), a frame or two before the word starts.
    for scene in scenes:
        photo = scene.get("photo") or {}
        if photo.get("peak_word") and scene.get("words"):
            said = next((start for start, _, word in scene["words"]
                         if spoken_token(word) == spoken_token(photo["peak_word"])), None)
            if said is not None and said < scene["duration"]:
                photo["peak"] = round(max(0.0, said - 1.5 / fps), 3)
    # The host's mouth from the recorded voice (Rhubarb where installed, else its loudness), on the final slices.
    synced = lipsync.sync_hosts(scenes, voices)
    if synced:
        print("Lip sync: " + "; ".join(synced), flush=True)
    # Which slice of which take each scene's voice is (moved by rebalance_lines), by scene id: the mix lays a line's
    # take whole from these, so the packaging below can add scenes without losing track.
    spans = {scenes[i]["id"]: take_slices[i] for i in take_slices
             if isinstance(i, int) and i < len(scenes) and voices[i] is not None}
    if episode.get("format") != "story" and os.environ.get("PACKAGING", "1") != "0":
        # A cold open on the climax and a bright end card; both are silent under the music bed.
        by_id = {scene["id"]: voice for scene, voice in zip(scenes, voices)}
        added = episode_packaging.package(scenes, getattr(args, "title", None) or episode.get("title"))
        voices = [by_id.get(scene["id"]) for scene in scenes]
        print(f"Packaged the episode: {', '.join(added)}", flush=True)
    refit(scenes)
    if episode.get("topic"):
        import shot_pacing
        for scene in scenes:
            if scene.get("picture_slot") and scene["duration"] < shot_pacing.MIN_SHOT - 0.001:
                raise ValueError(f"Picture {scene['id']} lasts under {shot_pacing.MIN_SHOT:g}s with the aligned voice")
        shot_pacing.pace(episode)
    import name_reveals

    revealed = name_reveals.assign(episode)  # after the voice: each title starts on its spoken name
    if revealed:
        print("Name reveals: " + ", ".join(revealed), flush=True)
    marker = episode.setdefault("packaging", {})
    if (not marker.get("climax") and (moment := episode_packaging.climax(scenes))
            and episode_packaging.DRAMA.get(moment["key"].get("pattern"), 0) >= 3):
        marker["climax"] = moment["id"]
    staged = work / "episode.json"
    # The animator resolves media relative to the copy of the episode in the work folder.
    for directory in ("images", "clips"):
        assets = Path(source).resolve().parent / directory
        linked = Path(work) / directory
        if assets.is_dir() and assets != linked.resolve() and not linked.exists():
            linked.symlink_to(assets, target_is_directory=True)
    if recover:
        validate_staging(staged)
    else:
        staged.write_text(json.dumps(episode_packaging.without_headlines(episode), ensure_ascii=False), encoding="utf-8")

    picture = work / "picture.mp4"
    animator("video", staged, picture)

    mixed = mix_episode_audio(episode, voices, work, args.ffmpeg, headlines, getattr(args, "title", None), spans)

    rendered = work / "preview.mp4"
    normalize_and_mux(args.ffmpeg, picture, mixed, rendered)
    check_audio(args.ffmpeg, work, rendered, output)
    rendered.replace(output)
    borrowed = episode_packaging.courtesy_record(episode, Path(source).parent)
    if borrowed:
        record = Path(output).with_suffix(".sources.json")
        record.write_text(json.dumps({"video": Path(output).name, "courtesy": borrowed}, indent=2,
                                     ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Recorded {len(borrowed)} courtesy source(s) in {record.name}", flush=True)

    if not getattr(args, "youtube_copy", True):
        return episode  # a queue job carries its own YouTube copy and has no thumbnails: no model call here
    import youtube_packaging
    from spend import BudgetExceeded

    try:
        youtube_packaging.write(episode, staged, output, animator, thumbnails=not getattr(args, "no_thumbnails", False))
    except (ValueError, RuntimeError, OSError, subprocess.SubprocessError, BudgetExceeded) as error:
        quality.warn(f"Video rendered, but YouTube packaging failed ({error})")
    return episode


if __name__ == "__main__":
    import sys

    if len(sys.argv) != 4 or sys.argv[1] != "prepare":
        sys.exit("usage: remotion_render.py prepare <episode.json> <prepared.json>")
    data = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
    issues = prepare(data)
    Path(sys.argv[3]).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    if issues:
        sys.exit("\n".join(issues))
