"""Render a staged episode.json with the Remotion engine in tools/animator.

The animator draws the silent picture. This module narrates each scene, fits scene lengths to the voice,
adds word-timed captions, and mixes voice, music and loudness with FFmpeg, as the Java2D path does.
"""

import json
import math
import os
import random
import re
import shutil
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from statistics import median
import subprocess

import packaging
import explainer_cards
import narration
import quality
import patterns
import performance
import sound

ANIMATOR = Path(os.environ.get("ANIMATOR_DIR", Path(__file__).resolve().parents[1] / "animator"))
TAIL = 0.45  # seconds of picture after the last word of each scene
MAX_GAP = 0.6
VOICE = "en-US-AvaMultilingualNeural"  # fallback only; the narrator comes from narration.settings()


def narrator():
    import narration
    return narration.settings()["NARRATION_VOICE"]
RATE = narration.DEFAULTS["NARRATION_RATE"]  # the pacing numbers live in narration.settings()
CHAPTER_RATE = RATE
SPEAK = Path(__file__).resolve().parent / "speak.py"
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


def tts_python(binary):
    """The interpreter that owns the edge-tts command (its shebang), so speak.py can import edge_tts."""
    path = shutil.which(binary) or binary
    try:
        with open(path, "rb") as script:
            first = script.readline().decode("utf-8", "replace")
    except OSError:
        return sys.executable
    if not first.startswith("#!") or "python" not in first:
        return sys.executable
    parts = first[2:].split()
    return parts[1] if Path(parts[0]).name == "env" and len(parts) > 1 else parts[0]


def speak(binary, text, voice, ffmpeg="ffmpeg", reveal_word=None, rate=RATE):
    """Narrate with word timings: [[start, end, word]], or None when the edge-tts library cannot be run."""
    timings = voice.with_suffix(".words.json")
    try:
        pacing = [ffmpeg, reveal_word] if reveal_word else [ffmpeg]
        subprocess.run([tts_python(binary), str(SPEAK), narrator(), rate, text, str(voice), str(timings), *pacing],
                       check=True, capture_output=True, timeout=180)
        words = json.loads(timings.read_text(encoding="utf-8"))
    except (OSError, subprocess.SubprocessError, ValueError) as error:
        print(f"Word timings unavailable ({type(error).__name__}); narrating without them", flush=True)
        return None
    return words if words and voice.exists() and voice.stat().st_size else None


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
        if left <= PAGE_WORDS:
            end = len(texts)
        else:
            # Best break among page lengths 2..PAGE_WORDS that leaves at least two words for the next page.
            options = [n for n in range(2, PAGE_WORDS + 1) if left - n >= 2] or [PAGE_WORDS]
            sentence = [n for n in options if strength(start + n - 1) >= 4]
            target = left / -(-left // PAGE_WORDS)  # even pages: 8 words read as 4 + 4, not 6 + 2
            best = max(options, key=lambda n: (strength(start + n - 1), -abs(n - target)))
            end = start + (sentence[0] if sentence else best)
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
    names = [name.lower() for name in packaging.series_names() if name]
    named = any(name in text for name in names) or "let's begin" in text
    return max(TAIL if not named else 0.0, pace["NARRATION_SERIES_GAP" if named else "NARRATION_LINE_GAP"])


OVERLAYS = ("stamp", "number", "person")
FULL_FRAME = ("card", "graphic", "replay", "map", "quote", "chronology", "document", "compare", "process", "cutaway")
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
SERIES_CARD = 3.6    # the series card holds at least this long (compile_topic.SERIES_CARD)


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
            wanted = spoken_token(spec.get("at_word", ""))
            if wanted:
                hit = next((start for start, _, word in scene.get("words") or [] if spoken_token(word) == wanted), None)
                if hit is not None:
                    spec["start"] = round(max(0.0, hit - 0.1, OPENING_TITLE if title and index == 0 else 0.0), 2)
                    moved.append(f"{scene['id']} {kind} on \"{spec['at_word']}\" at {spec['start']:.2f}s")
            last = line_end(scenes, index)
            room = sum(scenes[i]["duration"] for i in range(index, last + 1))
            needed = spec.get("start", 0) + spec.get("duration", 0) + 0.05
            if needed > room:
                scenes[last]["duration"] = round(scenes[last]["duration"] + needed - room, 3)
        moved += fit_map(scene)
        moved += fit_quote(scene)
        moved += fit_chronology(scene)
        moved += explainer_cards.fit(scene)
    return moved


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
    needed = round(maps.last_moment(record), 3)
    if needed > scene["duration"]:
        scene["duration"] = needed
    return moved


def narration_max_gap():
    try:
        gap = float(os.environ.get("NARRATION_MAX_GAP", MAX_GAP))
    except ValueError:
        return MAX_GAP
    return max(TAIL, gap) if math.isfinite(gap) else MAX_GAP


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


def normalize_and_mux(ffmpeg, picture, mixed, rendered):
    target = sound.LOUDNESS_TARGET
    levels = loudness_levels(ffmpeg, mixed, target)
    measured = {"I": "input_i", "TP": "input_tp", "LRA": "input_lra", "thresh": "input_thresh"}
    # Encoding can create new intersample peaks. Check the delivered AAC and compensate for its overshoot.
    ceiling = -1.0
    for _ in range(4):
        normalization = target.replace("TP=-1:", f"TP={ceiling:.2f}:")
        if all(math.isfinite(float(levels[key])) for key in (*measured.values(), "target_offset")):
            normalization += "".join(f":measured_{name}={levels[key]}" for name, key in measured.items())
            normalization += f":offset={levels['target_offset']}:linear=true"
        subprocess.run(mux_args(ffmpeg, picture, mixed, normalization, rendered), check=True)
        peak = float(loudness_levels(ffmpeg, rendered, target)["input_tp"])
        if peak <= -1:
            return
        ceiling = max(-9, ceiling - (peak + 1) - .15)
    raise ValueError(f"Final AAC true peak is {peak:.2f} dBTP after normalization")


def mix_episode_audio(episode, voices, work, ffmpeg, headlines=(), title=None):
    """Mix an already timed episode with its narration stems."""
    scenes = episode["scenes"]
    fps = episode.get("fps", 24)
    library = sound.render(ffmpeg, work) if sound.enabled() else None
    segments, elapsed = [], 0.0
    music_moods = sound.slow_ending(scenes, sound.moods(scenes), (episode.get("topic") or {}).get("roles") or {})
    music_levels = sound.music_levels(scenes)
    music_rng = random.Random(episode.get("title") or title or "")
    track, piece_start, piece_end = None, 0.0, 0
    effect_turns = {}
    ambiences = sound.ambience_sequence(scenes)
    starts = [0]
    for scene in scenes:
        elapsed += scene["duration"]
        starts.append(round(elapsed * fps))
    lengths = [(b - a) / fps for a, b in zip(starts, starts[1:])]
    cue_lists = sound.cue_sequence(scenes, lengths) if library else [[] for _ in scenes]
    if library:
        import name_reveals

        # The name hit is the scene's headline sound: it replaces any other cue too close to it.
        for i, scene in enumerate(scenes):
            for t, name in name_reveals.hits(scene):
                if t < lengths[i]:
                    cue_lists[i] = sorted([cue for cue in cue_lists[i] if abs(cue[0] - t) >= 1.2] + [(t, name)])
    music_beats = [(starts[i] / fps + t, reveal) for i, scene in enumerate(scenes)
                   for t, reveal in sound.climaxes(scene, scene.get("id") in headlines) if 0 <= t < lengths[i]]
    speech, levels = [], []
    for i, (scene, voice) in enumerate(zip(scenes, voices)):
        if voice:
            level = sound.integrated_level(ffmpeg, voice)
            if level is not None:
                levels.append(level)
            clock = starts[i] / fps
            words = scene.get("words")
            windows = [(a, b) for a, b, _ in words] if words else sound.detect_speech(ffmpeg, voice, lengths[i])
            speech.extend((clock + a, clock + b) for a, b in windows)
    speech = sound.merge_speech(speech)
    voice_level = median(levels) if levels else sound.VOICE_REFERENCE
    if library:
        placed = sound.accents(scenes, [s / fps for s in starts[:-1]], lengths, speech, cue_lists, ambiences,
                               episode.get("tradition", ""), library)
        for i, extra in enumerate(placed):
            cue_lists[i] = sorted(cue_lists[i] + extra)
    count = len(scenes)
    for index, (scene, voice) in enumerate(zip(scenes, voices)):
        start, length = starts[index] / fps, lengths[index]
        segment = work / f"audio-{index}.wav"
        if index == piece_end:
            piece_start = start
            piece_end = next((i for i in range(index + 1, count) if music_moods[i] != music_moods[index]), count)
            track = sound.music_track(music_moods[index], episode.get("tradition"), music_rng, track)
        previous = ambiences[index - 1] if index else ()
        following = ambiences[index + 1] if index + 1 < count else ()
        fade = min(sound.AMBIENCE_FADE, length / 2)
        bed, music_mood = sound.bed(
            ffmpeg, work, index, count, start, length, scene, music_moods[index], start - piece_start,
            speech=sound.nearby_speech(speech, start, length),
            span=(speech[0][0] - start, speech[-1][1] - start) if speech else None,
            beats=[(t - start, reveal) for t, reveal in music_beats if t - sound.SWELL_LEAD < start + length and t + sound.SWELL_TAIL > start],
            surroundings=(previous, ambiences[index], following), fade_in=fade, fade_out=fade, track=track,
            voice_level=voice_level, music_end=index + 1 == piece_end,
            piece_duration=starts[piece_end] / fps - piece_start,
            bed_levels=(music_levels[index - 1] if index else music_levels[0], music_levels[index]))
        cues = cue_lists[index]
        if voice:
            inputs = ["-i", str(voice), "-i", str(bed)]
            extra, graph, sfx = sound.mix_inputs(cues, library, 2, effect_turns)
            mixing = ("[0:a]aresample=48000,apad[v];"
                      + (f"{graph};[v][1:a]{sfx}amix=inputs=3:normalize=0[out]" if sfx else
                         "[v][1:a]amix=inputs=2:normalize=0[out]"))
        else:
            inputs = ["-i", str(bed)]
            extra, graph, sfx = sound.mix_inputs(cues, library, 1, effect_turns)
            mixing = f"{graph};[0:a]{sfx}amix=inputs=2:normalize=0[out]" if sfx else "[0:a]anull[out]"
        inputs += extra
        subprocess.run([ffmpeg, "-v", "error", "-y", *inputs, "-filter_complex", mixing, "-map", "[out]",
                        "-t", f"{length:.6f}", "-ar", "48000", "-ac", "2", "-c:a", "pcm_f32le", str(segment)],
                       check=True)
        segments.append(segment)
        print(f"Mixed audio for scene {scene['id']}: {length:.2f}s, {music_mood} music, "
              + f"ambience {', '.join(ambiences[index]) or 'none'}"
              + (f", sounds {', '.join(name for _, name in cues)}" if cues else ""), flush=True)

    manifest = work / "audio.txt"
    manifest.write_text("".join(f"file '{segment.name}'\n" for segment in segments))
    mixed = work / "sound.wav"
    subprocess.run([ffmpeg, "-v", "error", "-y", "-f", "concat", "-i", str(manifest), "-c", "copy", str(mixed)],
                   check=True)

    return mixed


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
    packaging.silence_story_titles(episode)
    packaging.drop_name_labels(episode)
    from explainers import refit

    refit(episode["scenes"])
    from director import manifest
    from editing import transitions

    chosen = transitions(episode, manifest().get("transitions"))  # dissolves, double exposures, slides, cuts between places
    if chosen:
        print("Transitions: " + ", ".join(f"{count} {kind}" for kind, count in sorted(chosen.items())), flush=True)
    chaptered = any(scene.get("card", {}).get("chapter") for scene in episode["scenes"])
    recover = chaptered or getattr(args, "minutes", None) is not None

    def validate_staging(path):
        def validate():
            found = prepare(episode)
            path.write_text(json.dumps(packaging.without_headlines(episode), ensure_ascii=False), encoding="utf-8")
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
    rate = pace["NARRATION_RATE"]

    def reveal_for(scene, text):
        if scene and (sound.reveal(scene) or scene.get("id") in headlines):
            return (scene.get("key") or {}).get("word") or next(
                (word for word in text.split() if re.search(r"\b(?:reveal|appear|transform|admit|unmask)\w*", word, re.I)),
                text.split()[0])
        return None

    def delivery(reveal_word):
        return {k: v for k, v in (("ffmpeg", args.ffmpeg), ("reveal_word", reveal_word), ("rate", rate))
                if v != {"ffmpeg": "ffmpeg", "reveal_word": None, "rate": RATE}[k]}

    def finish(text, voice, words):
        """Subtitles and captions for one clip, from its word timings."""
        if args.subtitles and words:
            sentence_subtitles(words, text, voice.with_suffix(".srt"))
        if args.subtitles:
            caption_timeline(voice.with_suffix(".srt"), voice.with_suffix(".tsv"), text)

    def narrate(text, voice, scene=None):
        text = text.strip()
        if not text:
            return None
        words = speak(args.edge_tts, text, voice, **delivery(reveal_for(scene, text)))
        if words is None:
            subtitles = ["--write-subtitles", str(voice.with_suffix(".srt"))] if args.subtitles else []
            subprocess.run([args.edge_tts, "--voice", narrator(), f"--rate={rate}",
                            "--text", text, "--write-media", str(voice), *subtitles], check=True)
        finish(text, voice, words)
        return voice, words

    def probe_length(voice):
        return float(subprocess.check_output(
            [args.ffprobe, "-v", "error", "-show_entries", "format=duration",
             "-of", "default=nw=1:nk=1", str(voice)], text=True))

    def narrate_line(first, last):
        """One take for a line whose shots are scenes first..last; each shot gets its slice of the take.

        Returns {scene index: (voice, words)}, or None when the take cannot be split reliably (the shots are then
        narrated one by one).
        """
        members = scenes[first:last + 1]
        texts = [scene["narration"].strip() for scene in members]
        reveal_word = next((w for scene, text in zip(members, texts) if (w := reveal_for(scene, text))), None)
        take = work / f"voice-line-{first}.mp3"
        words = speak(args.edge_tts, " ".join(texts), take, **delivery(reveal_word))
        firsts = narration.first_words(texts, words) if words else None
        if not firsts:
            return None
        cuts = narration.cut_times(words, firsts, probe_length(take))
        paths = [work / f"voice-{index}.mp3" for index in range(first, last + 1)]
        narration.slice_audio(args.ffmpeg, take, cuts, paths)
        out = {}
        for index, voice_path, text, shot_words in zip(range(first, last + 1), paths, texts,
                                                       narration.slice_words(words, firsts, cuts)):
            finish(text, voice_path, shot_words)
            out[index] = (voice_path, shot_words)
        return out

    end = scenes[-1]
    cta = (packaging.story_cta(episode.get("title"))
           if episode.get("format") == "story" and end.get("id") == "end"
           and (end.get("card") or {}).get("calm") and end.get("narration", "").strip() else None)
    headlines = {scenes[i]["id"] for i in sound.headline_turns(scenes)} if episode.get("format") == "story" else set()
    lines = [group for group in narration.line_groups(scenes) if not (cta and scenes[group[1]] is end)]
    in_line = {index for first, last in lines for index in range(first, last + 1)}
    continuing = {index for first, last in lines for index in range(first, last)}  # all but a line's last shot
    narrated = [None] * len(scenes)
    gemini = {}  # scene index (or "cta") -> (voice, words): every line of the episode, in a few requests
    if pace["NARRATION_ENGINE"] in ("gemini", "magpie", "sarvam", "google", "google-gemini"):
        import gemini_tts
        import magpie_tts
        import sarvam_tts

        wanted = [(index, scene.get("narration", "")) for index, scene in enumerate(scenes)] \
            + ([("cta", cta)] if cta else [])
        softened = {}
        if pace["NARRATION_ENGINE"] in ("google", "google-gemini"):
            import google_tts as engine
        else:
            engine = {"magpie": magpie_tts, "sarvam": sarvam_tts}.get(pace["NARRATION_ENGINE"], gemini_tts)
        gemini = engine.narrate_items(wanted, work, args.ffmpeg, pace, finish=finish, rewritten=softened)
        # Lines Gemini's safety filter refused were narrated in gentler words: those words now replace the scene's
        # narration, so subtitles, captions, word timings and the saved episode all match what is spoken.
        for index, text in softened.items():
            if index == "cta":
                cta = text
            else:
                scenes[index]["narration"] = text
    with ThreadPoolExecutor(max_workers=3) as pool:
        jobs = {index: pool.submit(narrate, scene.get("narration", ""), work / f"voice-{index}.mp3", scene)
                for index, scene in enumerate(scenes) if index not in in_line and index not in gemini}
        line_jobs = {group: pool.submit(narrate_line, *group) for group in lines
                     if not all(index in gemini for index in range(group[0], group[1] + 1))}
        cta_job = pool.submit(narrate, cta, work / "voice-cta.mp3") if cta and "cta" not in gemini else None
        for index, job in jobs.items():
            narrated[index] = job.result()
        for (first, last), job in line_jobs.items():
            done = job.result()
            if done is None:
                quality.warn(f"Line {scenes[first]['id']} to {scenes[last]['id']}: the one-take narration could not "
                             "be split by words; narrating its shots one by one")
                continuing -= set(range(first, last))
                done = {index: narrate(scenes[index]["narration"], work / f"voice-{index}.mp3", scenes[index])
                        for index in range(first, last + 1)}
            for index, item in done.items():
                narrated[index] = item
        cta_audio = cta_job.result() if cta_job else gemini.get("cta")
        for index, item in gemini.items():
            if index != "cta":
                narrated[index] = item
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
            offset = audio_length + packaging.CTA_PAUSE
            cta_length = probe_length(cta_voice)
            combined = work / "voice-end.wav"
            subprocess.run([args.ffmpeg, "-v", "error", "-y", "-i", str(voice), "-i", str(cta_voice),
                            "-filter_complex", f"[0:a]apad=pad_dur={packaging.CTA_PAUSE}[question];"
                            "[question][1:a]concat=n=2:v=0:a=1[out]",
                            "-map", "[out]", "-c:a", "pcm_s16le", str(combined)], check=True)
            voices[index] = combined
            if words and cta_words:
                end["words"] = words + [[a + offset, b + offset, word] for a, b, word in cta_words]
            # The question is shown once, while it is spoken; the call to subscribe gets its own end card.
            end["card"]["end_at"] = round(offset, 3)
            end["card"]["subscribe_at"] = offset + cta_length
            end["duration"] = max(packaging.END_LENGTH, end["card"]["subscribe_at"] + packaging.CTA_HOLD)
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
            fit_duration(scene, audio_length, fps=fps, max_gap=max_gap, travel_shift=travel_shift,
                         held_next=held_next, continuous=True)
        else:
            fit_duration(scene, spoken, audio_length=audio_length, fps=fps, max_gap=max_gap,
                         travel_shift=travel_shift, held_next=held_next, tail=line_gap(scene, pace))
        if scene.get("card", {}).get("calm"):
            scene["duration"] = max(scene["duration"], packaging.END_LENGTH)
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
    # A topic's title is on its series card, so the first shot carries no opening title for overlays to wait for.
    timed = fit_overlays(scenes, title=episode.get("format") == "story" and bool(episode.get("title"))
                         and not episode.get("series"))
    if timed:
        print("Overlays on their words: " + "; ".join(timed), flush=True)
    if episode.get("format") != "story" and os.environ.get("PACKAGING", "1") != "0":
        # A cold open on the climax and a bright end card; both are silent under the music bed.
        by_id = {scene["id"]: voice for scene, voice in zip(scenes, voices)}
        added = packaging.package(scenes, getattr(args, "title", None) or episode.get("title"))
        voices = [by_id.get(scene["id"]) for scene in scenes]
        print(f"Packaged the episode: {', '.join(added)}", flush=True)
    refit(scenes)
    import name_reveals

    revealed = name_reveals.assign(episode)  # after the voice: each title starts on its spoken name
    if revealed:
        print("Name reveals: " + ", ".join(revealed), flush=True)
    marker = episode.setdefault("packaging", {})
    if (not marker.get("climax") and (moment := packaging.climax(scenes))
            and packaging.DRAMA.get(moment["key"].get("pattern"), 0) >= 3):
        marker["climax"] = moment["id"]
    staged = work / "episode.json"
    # Generated backdrops and set pieces live in images/ beside the source episode; the animator resolves their
    # src against the staged copy's folder, so the work folder needs the same images/.
    images = Path(source).resolve().parent / "images"
    linked = Path(work) / "images"
    if images.is_dir() and images != linked.resolve() and not linked.exists():
        linked.symlink_to(images, target_is_directory=True)
    if recover:
        validate_staging(staged)
    else:
        staged.write_text(json.dumps(packaging.without_headlines(episode), ensure_ascii=False), encoding="utf-8")

    picture = work / "picture.mp4"
    animator("video", staged, picture)

    mixed = mix_episode_audio(episode, voices, work, args.ffmpeg, headlines, getattr(args, "title", None))

    rendered = work / "preview.mp4"
    normalize_and_mux(args.ffmpeg, picture, mixed, rendered)
    rendered.replace(output)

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
