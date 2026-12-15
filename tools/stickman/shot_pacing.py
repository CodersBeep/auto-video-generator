"""Word-boundary picture edits for compiled topics."""
from math import ceil
import re

MIN_SHOT = 1.8
TARGET_MAX = 4.0
DOCUMENTARY_TARGET = 2.0
EXEMPT_ROLES = {"cold_open", "end"}
EXEMPT_PICTURES = {"card", "host"}
OPEN_SIZES = {"extreme-wide", "establishing", "wide"}
JOINERS = {"and", "but", "then", "when", "while", "because", "after", "before"}
UNSTRESSED = JOINERS | {"a", "an", "the", "in", "of", "to", "for", "its", "is", "was", "at", "on", "by"}
RHYTHM = (3.5, 2.25, 3.9, 2.8)
# Words a phrase cannot end on: a cut right after one falls in the middle of a clause (plan 4: cut on the sound).
DANGLING = {"a", "an", "the", "of", "to", "in", "on", "at", "by", "for", "with", "from", "into", "his", "her", "its",
            "their", "our", "my", "your", "this", "that", "these", "those"}


def exempt(scene, roles):
    return roles.get(scene["id"]) in EXEMPT_ROLES or any(scene.get(key) for key in EXEMPT_PICTURES)


def word_starts(scene):
    """Use the aligned voice when present, otherwise the compiler's speech estimate."""
    from compile_topic import WORDS_PER_SECOND, SENTENCE_PAUSE, sentences

    timing = scene.get("words")
    if timing:
        return [(word["t"], word["text"]) if isinstance(word, dict) else (word[0], word[2]) for word in timing]

    elapsed, spoken = 0.0, []
    for sentence in sentences(scene.get("narration", "")):
        for word in sentence.split():
            spoken.append((round(elapsed, 3), word))
            elapsed += 1 / WORDS_PER_SECOND
        elapsed += SENTENCE_PAUSE
    return spoken


# Documentary shot limits (docs/plan-topic-json-fewer-rounds.md fixes 1, 4 and 7). The quality gate holds footage
# and photos to SHOT_MAX; graphics that explain (maps, timelines, compares, processes, charts) need time for their
# routes, pins and steps to draw, a full-frame number counts up, and the host may hold a whole thought.
SHOT_MAX = 4.5
GRAPHIC_SHOT_MAX = 7.0
NUMBER_SHOT_MAX = 5.5
HOST_SHOT_MAX = 8.0
# An animated explanation plays out whole (docs/plan-purulia-version-3.md part 5: about 6 to 8 s, with room for the
# last step to be read).
EXPLAIN_SHOT_MAX = 10.0
# Evidence the viewer reads (owner, 2026-12-15: articles and facts explain the story, clips support it). It may hold
# longer than footage, and the quality gate leaves it out of the fast-cut average.
READ_SHOT_MAX = 5.5
# A captured real page (docs/plan-purulia-version-3.md part 2) shows whole, moves once to its line, sweeps the quote
# and holds: 6 to 8 seconds.
REAL_PAGE_MIN, REAL_PAGE_MAX = 5.0, 6.0  # version 4: the page opens at reading size, so 5 to 6 s reads it
READ_SHOWS = ("page", "headline", "document", "quote", "wiki")
SOFT_LIMIT = ("photo", "page", "real_page", "quote", "document")  # may hold past SHOT_MAX when the cuts cannot help it (place_cues)
# Version 4 (docs/plan-purulia-version-4.md part 4): an evidence board explains like a compare, so it holds as long.
GRAPHIC_SHOWS = ("map", "timeline", "compare", "process", "chart", "board")
# A date chip types its date on the host shot and is read there: this many spoken words before the next cut.
CHIP_WORDS = 7
CHIP_WORDS_PER_SECOND = 2.75  # the fastest voice measured (about 165 words a minute)
# A shot that starts on one of these mid-phrase splits the phrase: "the price | of freedom".
WEAK_STARTS = {"of", "the", "a", "an", "to", "and", "'s"}


class CueError(ValueError):
    """A beat's pictures cannot be cut on its words within the shot limits; the message says what to change."""


def shot_limit(kind, documentary=True):
    """The longest a picture of this show type (or episode scene kind) may hold in a documentary."""
    if not documentary:
        return float("inf")
    if kind == "host":
        return HOST_SHOT_MAX
    if kind in (*GRAPHIC_SHOWS, "chronology"):
        return GRAPHIC_SHOT_MAX
    if kind == "number":
        return NUMBER_SHOT_MAX
    if kind == "real_page":
        return REAL_PAGE_MAX
    if kind == "explain":
        return EXPLAIN_SHOT_MAX
    if kind in READ_SHOWS:
        return READ_SHOT_MAX
    return SHOT_MAX


SENTENCE_CUT = 2.0  # what a documentary's cut inside a sentence costs boundaries(), against about 0.3 per second off


def boundaries(spoken, length, *, count=None, anchors=None, reveals=(), phase=0,
               first_min=MIN_SHOT, max_span=float("inf"), target=None, hosts=(), limits=None,
               forbidden=(), contains=None, needs=None, sentences=False):
    """Return indices of words that start subsequent shots. Authored anchors must fit in order.

    `limits` gives each shot's longest hold (1-based by position), `forbidden` word indices no cut may land on,
    `contains` {word index: shots it must fall in} (a date chip's word stays on the host), and `needs` {shot (1-based):
    function (first word, end word) -> the seconds that shot needs for what it says} (a timeline's events).

    With `sentences` (a documentary, docs/plan-purulia-version-4.md part 5.6) a cut inside a sentence costs
    SENTENCE_CUT more, so the picture changes between sentences whenever the lengths allow it."""
    offsets = [0.0, *(time for time, _ in spoken[1:]), length]
    final = len(offsets) - 1
    fixed = anchors or {}
    contains = contains or {}
    if count is None and length <= TARGET_MAX:
        return []
    counts = [count] if count else range(max(2, ceil(length / TARGET_MAX)), 1, -1)
    for pieces in counts:
        states = {0: (0.0, [])}
        for step in range(1, pieces + 1):
            ideal = target if target is not None else RHYTHM[(phase + step - 1) % len(RHYTHM)]
            ceiling = target if target is not None else TARGET_MAX
            if step in hosts:
                ideal = ceiling = max(ideal, (length - ideal * (pieces - len(hosts))) / len(hosts))
            longest = min(max_span, limits[step - 1]) if limits else max_span
            candidates = [final] if step == pieces else [fixed[step]] if step in fixed else range(1, final)
            following = {}
            for end in candidates:
                if end < final and end in forbidden:
                    continue
                for start, (cost, chain) in states.items():
                    span = offsets[end] - offsets[start]
                    minimum = first_min if step == 1 else MIN_SHOT
                    if end <= start or span < minimum - 1e-9 or span > longest + 1e-9:
                        continue
                    if any(start <= word < end and step not in steps for word, steps in contains.items()):
                        continue
                    if needs and step in needs and span < needs[step](start, end) - 1e-9:
                        continue
                    score = cost + 0.32 * (span - ideal) ** 2 + 2.4 * max(0, span - ceiling) ** 2
                    if end < final:
                        prior = spoken[end - 1][1].rstrip('\"\'’”)]')
                        word = re.sub(r'^\W+|\W+$', '', spoken[end][1].lower())
                        clause = prior.endswith(('.', '!', '?', ',', ';', ':', '—'))
                        score -= 0.55 if prior.endswith(('.', '!', '?')) else 0.32 if prior.endswith((',', ';', ':', '—')) else 0
                        if sentences and not prior.endswith(('.', '!', '?')):
                            score += SENTENCE_CUT
                        if re.sub(r'^\W+|\W+$', '', prior.lower()) in DANGLING:
                            score += 0.8  # never "At Simla, the | Line of Control": a cut after "the" splits a phrase
                        if word in WEAK_STARTS and not clause:
                            score += 0.6  # nor "the price | of freedom", nor "Omar Sheikh | and Mushtaq Zargar"
                        elif word in JOINERS:
                            score -= 0.12
                        elif word not in UNSTRESSED and len(word) >= 5:
                            score -= 0.16
                        if reveals and min(abs(offsets[end] - cue) for cue in reveals) <= 0.35:
                            score -= 1.0
                    if end not in following or score < following[end][0]:
                        following[end] = (score, chain + [end])
            states = following
        if final in states:
            return states[final][1][:-1]
    return None if count else []


def show_kind(show):
    """A topic show's type for the shot limits; a soundbite is heard whole."""
    if show.get("type") == "clip" and show.get("audio") == "original":
        return "soundbite"
    if show.get("type") == "page" and show.get("image"):
        return "real_page"
    return show.get("type", "")


def chip_words(beat, spoken):
    """[(word index, words it needs on screen)] for each date chip over the beat (compile_topic.place_overlays)."""
    from compile_topic import token

    found = []
    for over in beat.get("over") or []:
        if over.get("type") != "stamp" or over.get("style") != "chip":
            continue
        index = 0
        if over.get("at_word"):
            index = next((i for i, (_, word) in enumerate(spoken) if token(word) == token(over["at_word"])), 0)
        elif over.get("at") is not None:
            index = max((i for i, (at, _) in enumerate(spoken) if at <= over["at"]), default=0)
        seconds = over.get("duration", 2.5)
        found.append((index, max(CHIP_WORDS, round((seconds + 0.05) * CHIP_WORDS_PER_SECOND))))
    return found


def shot_range(length, limits, documentary=True):
    """(fewest, most) shots that can fill `length` seconds: a new shot is footage, held 1.8 to 4.5 s."""
    most = max(1, int((length + 1e-9) // MIN_SHOT))
    room = sum(limits)
    fewest = len(limits) + (ceil((length - room - 1e-9) / SHOT_MAX) if documentary and length > room else 0)
    return fewest, most


def shot_count(fewest, most):
    """"3 to 5 shots", or "2 shots" when both ends agree."""
    return f"{fewest} shots" if fewest == most else f"{fewest} to {most} shots"


def place_cues(beat, length, *, documentary=False):
    """Cut a beat's `shows` on its words. Returns (parts, cues, notes): parts are (text, seconds) per show, cues the
    word each show after the first starts on, written or placed, and notes what the writer may want to move.

    A show without `at_word` gets its cut placed here: shots of about 2 s in a documentary, each between MIN_SHOT and
    its type's limit (shot_limit), on a word that does not split a phrase, and a date chip keeps CHIP_WORDS spoken
    words on its host shot. A written `at_word` is kept; when it breaks a limit, the error names a word that works."""
    from compile_topic import token

    spoken = word_starts({"narration": beat["say"]})
    script = beat["say"].split()
    shows = beat["shows"]
    count = len(shows)
    beat_id = beat["id"]
    anchors, after, written = {}, 0, {}
    for index, show in enumerate(shows):
        if index == 0 or "at_word" not in show or not show["at_word"]:
            continue
        hit = next((i for i in range(after + 1, len(spoken)) if token(spoken[i][1]) == token(show["at_word"])), None)
        if hit is None:
            raise CueError(f"beat {beat_id}: show {index + 1} needs its at_word after the preceding cut")
        anchors[index] = after = hit
        written[index] = show["at_word"]
    def cut_word(index):
        return script[index] if index < len(script) else ""

    kinds = [show_kind(show) for show in shows]
    limits = [shot_limit(kind, documentary) if kind != "soundbite" else float("inf") for kind in kinds]
    target = DOCUMENTARY_TARGET if documentary else None
    hosts = {i for i, kind in enumerate(kinds, 1) if kind == "host"} if documentary else ()
    host_steps = {i for i, kind in enumerate(kinds, 1) if kind == "host"}
    forbidden, contains, notes = set(), {}, []
    for word, needed in chip_words(beat, spoken):
        close = set(range(word + 1, word + needed))
        if early := sorted(close & set(anchors.values())):
            # A written cut is kept; the render may still stop on the chip's reading time, so say which word works.
            notes.append(f"beat {beat_id}: the date chip has {early[0] - word} spoken words before the cut on "
                         f"{cut_word(early[0])!r}; give it {needed} (cut on {cut_word(min(word + needed, len(script) - 1))!r} "
                         "or later) so the render cannot stop on its reading time")
            close -= set(range(early[0], word + needed))
        forbidden |= close
        if host_steps:
            contains[word] = host_steps

    # A timeline holds until its last event has been read (compile_topic.chronology_seconds): its shot must be at
    # least that long, or the compiled scene ends before the timeline does.
    needs = {index: timeline_need(show, script) for index, show in enumerate(shows, 1)
             if show.get("type") == "timeline" and show.get("events")}

    def solve(fixed, *, chips=True, caps=limits, timed=True):
        return boundaries(spoken, length, count=count, anchors=fixed, target=target, hosts=hosts, limits=caps,
                          forbidden=forbidden if chips else (), contains=contains if chips else None,
                          needs=needs if timed else None, sentences=bool(documentary))

    # A photo past its limit gets a second picture from the beat's searches (compile_topic.fill_photo), and a page or
    # quote may hold while its highlight is still coming in (quality_gate.timed_reveal): when the cuts cannot keep
    # them inside 4.5 s, they may run longer and the quality gate has the last word.
    soft = [float("inf") if kind in SOFT_LIMIT else limit for kind, limit in zip(kinds, limits)]
    cuts = solve(anchors)
    if cuts is None and soft != limits:
        cuts = solve(anchors, caps=soft)
        limits = soft
    if cuts is None:
        fewest, most = shot_range(length, limits, documentary)
        if count > most:
            raise CueError(f"beat {beat_id}: {length:.1f} s of speech fits at most {most} shots of at least "
                           f"{MIN_SHOT:g} s; it has {count}, so drop a show (shows need at least {MIN_SHOT:g} seconds each)")
        if count < fewest:
            raise CueError(f"beat {beat_id}: {length:.1f} s of speech needs {shot_count(fewest, most)}; it has {count} "
                           f"(footage and photos hold at most {SHOT_MAX:g} s, graphics {GRAPHIC_SHOT_MAX:g} s, the host "
                           f"{HOST_SHOT_MAX:g} s), so add a show")
        if anchors:
            free = solve({})
            if free is not None:
                moves = []
                for index, word in written.items():
                    placed = free[index - 1]
                    if placed == anchors[index]:
                        continue
                    side = "earlier" if placed < anchors[index] else "later"
                    moves.append(f"show {index + 1}'s at_word {word!r} to {cut_word(placed)!r} or {side}")
                raise CueError(f"beat {beat_id}: the written cues leave a shot outside {MIN_SHOT:g} to its limit "
                               f"(shows need at least {MIN_SHOT:g} seconds each); move " + "; ".join(moves)
                               + ", or leave at_word out and the cut is placed for you")
        if needs and solve({}, timed=False) is not None:
            shown = [(index, timeline_need(shows[index - 1], script)(0, len(script))) for index in needs]
            raise CueError(f"beat {beat_id}: the timeline (show {shown[0][0]}) needs about {shown[0][1]:.1f} s to bring in "
                           f"its events and read the last one, and no cut on a word gives it that within "
                           f"{GRAPHIC_SHOT_MAX:g} s; put its events' at_word on earlier words, give it fewer events, "
                           "or let it fill the beat")
        if forbidden and solve(anchors, chips=False) is not None:
            raise CueError(f"beat {beat_id}: the date chip needs {CHIP_WORDS} spoken words on its host shot before "
                           "the next cut; start the host on the chip's word and cut later, or move the chip")
        raise CueError(f"beat {beat_id}: shows need at least {MIN_SHOT:g} seconds each on word boundaries, and at most "
                       "their limit; drop a show or lengthen the line")
    marks = [0, *cuts, len(spoken)]
    times = [0.0, *(spoken[index][0] for index in cuts), length]
    parts = [(" ".join(script[a:b]), round(end - start, 3))
             for a, b, start, end in zip(marks, marks[1:], times, times[1:])]
    return parts, [cut_word(index) for index in cuts], notes


def timeline_need(show, script):
    """A function (first word, end word) -> the seconds a timeline shot over those words needs: its events placed on
    the words it speaks, the last one read, the cursor back on its focus (compile_topic.chronology_seconds)."""
    from compile_topic import chronology_seconds, event_starts

    def need(start, end):
        text = " ".join(script[start:end])
        events = [{"start": at} for at in event_starts(text, show["events"])]
        return chronology_seconds({"events": events, "focus": show.get("focus", len(events) - 1)})

    return need


def authored_parts(beat, length, *, documentary=False):
    return place_cues(beat, length, documentary=documentary)[0]


def picture_kind(scene):
    from compile_topic import FULL_FRAME
    return next((kind for kind in FULL_FRAME if scene.get(kind)), None) or next(
        (kind for kind in ("number", "person") if scene.get(kind, {}).get("layout") == "full"), None)


def reveals(scene, kind):
    card = scene[kind]
    if kind == "chronology":
        from compile_topic import TRAVEL, RETURN_WAIT
        events = card["events"]
        times = [event["start"] for event in events]
        if card.get("focus", len(events) - 1) < len(events) - 1:
            times.append(times[-1] + TRAVEL + RETURN_WAIT)
        return times
    for key in ("series", "items", "events", "steps", "rows", "parts"):
        if card.get(key):
            return [item["start"] for item in card[key]]
    if kind == "number":
        return [card["start"] + 1.7]
    if kind == "before_after":
        return [card["start"] + 1.2]
    if kind == "document":
        return [card[key] for key in ("highlight_at", "stamp_at") if key in card]
    return []


def story_key(scene, camera, at):
    last = camera[-1]
    on = last.get("on")
    actors = [a for a in scene.get("actors", []) if not a.get("hidden")]
    wide = last["shot"] in OPEN_SIZES
    key = {"t": at, "ease": "cut", "push": 0.05, "paced": True}
    if wide:
        return {**key, "shot": "medium", "at": {"x": 0.55, "y": 0.52}}
    if last["shot"] == "medium":
        if not actors:
            return {**key, "shot": "close", "at": {"x": 0.44, "y": 0.51}}
        if props := scene.get("props"):
            return {**key, "shot": "insert", "on": props[0]["id"]}
    if last["shot"] == "object" and on:
        return {**key, "shot": "detail", "on": on, "fill": 0.7}
    return {**key, "shot": "wide"}


def pace(episode):
    """Frame long pictures on the existing scene clock, keeping staging and every reveal on that clock."""
    for index, scene in enumerate(episode["scenes"]):
        if any(scene.get(key) for key in EXEMPT_PICTURES):
            continue
        length = scene["duration"]
        camera = [key for key in scene.get("camera", []) if not key.get("paced")]
        scene.pop("picture_cuts", None)
        if camera:
            scene["camera"] = camera
        spoken = word_starts(scene)
        if picture_kind(scene):
            # A documentary picture keeps one smooth camera move for its whole length. Re-cropping the same picture
            # every few seconds reads as a shaky jump cut; pacing comes from a new picture instead (see quality_gate).
            continue
        if not camera or scene.get("graphic") or scene.get("replay"):
            continue
        # Coverage may already cut from a face. Land that cut on a word before filling the surrounding holds.
        coverage_cut = scene.get("cutaway_at")
        if length > TARGET_MAX and coverage_cut:
            nearby = [at for at, _ in spoken if MIN_SHOT <= at <= length - MIN_SHOT]
            if nearby:
                new_at = min(nearby, key=lambda at: abs(at - coverage_cut))
                for key in camera:
                    if key.get("ease") == "cut" and key["t"] == coverage_cut:
                        key["t"] = new_at
                        scene["cutaway_at"] = new_at
                for cue in scene.get("timeline", []):
                    if cue.get("kind") == "glow" and abs(cue["t"] - coverage_cut) < 0.01:
                        cue["t"] = new_at
        # Fill the holds on either side of the staged cuts independently.
        inserted = []
        edges = [0.0, *(key["t"] for key in camera[1:] if key.get("ease") == "cut"), length]
        from coverage import key_face
        for start, end in zip(edges, edges[1:]):
            local = [(at - start, word) for at, word in spoken if start < at < end]
            chosen = boundaries([(0.0, ""), *local], end - start, phase=index)
            active = next((key for key in reversed(camera) if key["t"] <= start), camera[0])
            if key_face(scene, active) and chosen:
                available = [i for i, (dt, _) in enumerate(local, 1) if MIN_SHOT <= dt <= TARGET_MAX
                             and end - start - dt >= MIN_SHOT]
                if available and local[chosen[0] - 1][0] > TARGET_MAX:
                    chosen = [available[-1], *chosen[1:]]

            for i in chosen:
                at = round(start + local[i - 1][0], 3)
                if any(abs(key["t"] - at) < 0.4 for key in camera[1:]):
                    continue
                keys = sorted([key for key in camera if key["t"] < at] + inserted, key=lambda key: key["t"])
                inserted.append(story_key(scene, keys, at))
        scene["camera"] = sorted(camera + inserted, key=lambda key: key["t"])
