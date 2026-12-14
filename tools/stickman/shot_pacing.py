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


def boundaries(spoken, length, *, count=None, anchors=None, reveals=(), phase=0,
               first_min=MIN_SHOT, max_span=float("inf"), target=None, hosts=()):
    """Return indices of words that start subsequent shots. Authored anchors must fit in order."""
    offsets = [0.0, *(time for time, _ in spoken[1:]), length]
    final = len(offsets) - 1
    fixed = anchors or {}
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
            candidates = [final] if step == pieces else [fixed[step]] if step in fixed else range(1, final)
            following = {}
            for end in candidates:
                for start, (cost, chain) in states.items():
                    span = offsets[end] - offsets[start]
                    minimum = first_min if step == 1 else MIN_SHOT
                    if end <= start or span < minimum - 1e-9 or span > max_span + 1e-9:
                        continue
                    score = cost + 0.32 * (span - ideal) ** 2 + 2.4 * max(0, span - ceiling) ** 2
                    if end < final:
                        prior = spoken[end - 1][1].rstrip('\"\'’”)]')
                        word = re.sub(r'^\W+|\W+$', '', spoken[end][1].lower())
                        score -= 0.55 if prior.endswith(('.', '!', '?')) else 0.32 if prior.endswith((',', ';', ':', '—')) else 0
                        if re.sub(r'^\W+|\W+$', '', prior.lower()) in DANGLING:
                            score += 0.8  # never "At Simla, the | Line of Control": a cut after "the" splits a phrase
                        if word in JOINERS:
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


def authored_parts(beat, length, *, documentary=False):
    spoken = word_starts({"narration": beat["say"]})
    shows = beat["shows"]
    anchors = {}
    after = 0
    from compile_topic import token

    for index, show in enumerate(shows):
        if index == 0 or "at_word" not in show:
            continue
        hit = next((i for i in range(after + 1, len(spoken)) if token(spoken[i][1]) == token(show["at_word"])), None)
        if hit is None:
            raise ValueError(f"beat {beat['id']}: show {index + 1} needs its at_word after the preceding cut")
        anchors[index] = after = hit
    target = DOCUMENTARY_TARGET if documentary else None
    hosts = {i for i, show in enumerate(shows, 1) if show["type"] == "host"} if documentary else ()
    cuts = boundaries(spoken, length, count=len(shows), anchors=anchors, target=target, hosts=hosts)
    if cuts is None:
        raise ValueError(f"beat {beat['id']}: shows need at least {MIN_SHOT:g} seconds each on word boundaries")
    marks = [0, *cuts, len(spoken)]
    times = [0.0, *(spoken[index][0] for index in cuts), length]
    script = beat["say"].split()
    return [(" ".join(script[a:b]), round(end - start, 3))
            for a, b, start, end in zip(marks, marks[1:], times, times[1:])]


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
