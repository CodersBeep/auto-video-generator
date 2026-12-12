"""Cutting: the editor's pass over a staged scene's camera, run last in the director.

This pass keeps the staging's action shots, adds a prop cutaway when the narration calls attention to the object,
and looks for a different subject during long holds.
"""
import math
import re

from explainer_cards import photo_like
from gods import DIVINE

# A cut needs a reason: someone new, the action, a reaction, the thing the line names. Cutting on a timer zoomed
# in and out on the same person every second, which read as a twitch, not as editing.
MAX_SHOT = 3.0     # a shot with nothing new may hold this long before the editor looks for another subject
MIN_SHOT = 1.4     # no cut sooner than this after the last, except a key the staging placed on the action
END_GUARD = 0.4    # no cut this close to the end of the scene: the next scene's cut follows
SLOT_X = {"far-left": 120, "left": 300, "center-left": 470, "center": 640, "center-right": 810, "right": 980,
          "far-right": 1160}
CLEAR = 330        # an insert this close to a person (stage px) would show them: not a cutaway without people
GENERIC_IDS = {"thing", "goal", "way", "icon"}
SYNONYMS = {"coins": {"gold", "coin", "treasure", "money"}, "gem": {"jewel", "jewels", "gems"},
            "chest": {"treasure"}, "money-bag": {"gold", "money", "coins"}, "basket": {"food"}}
SCENERY = set("door gate wall window throne table pillar tree rock kitchen room arch bridge fence path "
              "stair stairway mountain cliff floor ceiling pedestal".split())
PLACE = r"out\s+of|from|to|into|through|towards?|at|in|on|onto|past|across|along|behind|beside|near|under|over"
DETERMINER = r"the|a|an|this|that|these|those|his|her|their|its|some"
ACTION = (r"open(?:s|ed|ing)?|clos(?:e[sd]?|ing)|shut(?:s|ting)?|unlock(?:s|ed)?|slam(?:s|med)?|"
          r"smash(?:es|ed|ing)?|break(?:s|ing)?|broke|shatter(?:s|ed)?|destroy(?:s|ed)?|"
          r"guard(?:s|ed)?|count(?:s|ed)?|hold(?:s|ing)?|held|lift(?:s|ed)?|rais(?:e[sd]?|ing)|"
          r"show(?:s|ed)?|display(?:s|ed)?|reveal(?:s|ed)?|pour(?:s|ed|ing)?|"
          r"giv(?:e[sn]?|ing)|gave|hand(?:s|ed)?|offer(?:s|ed)?|present(?:s|ed)?|"
          r"eat(?:s|en|ing)?|ate|drink(?:s|ing)?|drank|tak(?:e[sn]?|ing)|took|"
          r"pick(?:s|ed)?|grab(?:s|bed)?|seiz(?:e[sd]?|ing)|throw(?:s|n|ing)?|threw|"
          r"drop(?:s|ped)?|push(?:es|ed)?|pull(?:s|ed)?|strik(?:es?|ing)|struck|hits?")
# Match the end of the lead-in to the noun. Prepositions and clause boundaries stop a verb
# from borrowing an object from a different phrase ("pours water into the bowl").
MODIFIER = rf"(?!(?:{PLACE}|{DETERMINER}|and|or|but|then|while|who|which|is|are|was|were)\b)[a-z-]+"
NOUN_LEAD = rf"\s+(?:(?:{DETERMINER})\s+(?:{MODIFIER}\s+){{0,3}})?"
LOCATION_LEAD = re.compile(rf"\b(?:{PLACE}){NOUN_LEAD}$")
ACTION_LEAD = re.compile(rf"\b(?:{ACTION})(?:\s+(?:up|down|open))?{NOUN_LEAD}$")
TRANSFER_LEAD = re.compile(rf"\b(?:gives?|gave|hands?|handed|offers?|offered)\s+{MODIFIER}\s+"
                           rf"(?:{DETERMINER})\s+(?:{MODIFIER}\s+){{0,3}}$")
PASSIVE_ACTION = re.compile(r"\s+(?:is|are|was|were|gets?|got)\s+"
                            r"(?:opened|closed|shut|unlocked|smashed|broken|shattered|destroyed)\b")
VISIBLE_STATE = re.compile(r"\s+(?:(?:is|are|was|were)\s+(?:already\s+)?)?"
                           r"(?:glow(?:s|ed|ing)?|shin(?:es?|ing)|shone|gleam(?:s|ed|ing)?|"
                           r"spark(?:le[sd]?|ling)|lit|broken|shattered|held|opened|poured|given|eaten|bare|empty)\b")
MOVED = {"pick-up", "hold-up", "give", "throw", "drop", "put-down", "push", "eat", "drink", "strike"}
# What a cut goes to after each shot size: never the same size on the same subject (a jump cut).
NEXT_SIZE = {"establishing": "medium", "wide": "close", "medium": "close", "close": "medium", "insert": "medium"}
REACTIONS = {"emote", "recoil", "cower", "shrug", "nod", "celebrate", "look-at", "think", "stagger"}
ACTS = {"give", "open", "close", "pick-up", "throw", "drop", "drink", "hold-up", "strike", "embrace", "kneel",
        "point-at", "eat", "pray", "bow", "sit", "put-down", "push", "climb", "jump", "fall-down", "knock-back"}
TRAVEL = {"walk-to", "run-to", "move", "climb"}
SPEECH = re.compile(r"\b(?:says?|said|asks?|asked|tells?|told|pleads?|pleaded|warns?|warned|answers?|answered|replies?|replied)\b")
FEELING = re.compile(r"\b(?:grief|griev\w*|mourn\w*|weeps?|wept|shock\w*|stunned|decid\w*|decision|reali[sz]\w*)\b")
EMOTIONAL = {"sad", "shock", "fear", "determined"}


def _people(scene):
    return [a["id"] for a in scene.get("actors", []) if not a.get("hidden")]


def _subject(key):
    """Who or what a shot is on, for telling two shots apart."""
    frame = key.get("frame")
    if key.get("at"):
        return (round(key["at"]["x"], 2), round(key["at"]["y"], 2))
    return tuple(sorted(frame)) if frame else key.get("on")


def _moments(scene):
    """(time, kind, who, action) of what a viewer should see: actions and the reactions to them."""
    found = []
    for action in scene.get("timeline", []):
        who = action.get("who")
        if not isinstance(who, str) or "." in who:
            continue
        kind = "act" if action.get("do") in ACTS else "react" if action.get("do") in REACTIONS else \
            "travel" if action.get("do") in TRAVEL else None
        if kind:
            found.append((float(action.get("t", 0)), kind, who, action))
    return sorted(found, key=lambda m: m[0])


def _travelling(scene, who, t):
    """Whether this person is walking or running at time t: a close-up would lose the walk."""
    for action in scene.get("timeline", []):
        if action.get("who") == who and action.get("do") in TRAVEL:
            start = float(action.get("t", 0))
            if start - 0.1 <= t <= start + float(action.get("duration") or 1.5):
                return True
    return False


def _shot_for(scene, previous, t, moments, people):
    """The shot to cut to at time t: the moment happening there, in a different size or subject from the last."""
    near = [m for m in moments if t - 0.4 <= m[0] <= t + 1.2]
    size = NEXT_SIZE.get(previous.get("shot"), "medium")
    if near:
        _, kind, who, action = near[0]
        if kind == "travel" or _travelling(scene, who, t):
            return {"shot": "wide" if previous.get("shot") != "wide" else "medium", "on": who}
        if kind == "react" and who != previous.get("on"):
            return {"shot": "close", "on": who}
        target = action.get("target")
        if kind == "act" and isinstance(target, str) and target.split(".")[0] in people + \
                [p["id"] for p in scene.get("props", [])] and target.split(".")[0] != who:
            frame = [who, target.split(".")[0]]
            if tuple(sorted(frame)) != _subject(previous):
                return {"shot": "medium" if previous.get("shot") == "close" else "close", "frame": frame}
        if size == "close" and _travelling(scene, who, t):
            size = "medium"
        if who == previous.get("on") and size == previous.get("shot"):
            size = "medium" if size == "close" else "close"
        return {"shot": size, "on": who}
    # Nothing happens here: show someone else, or everyone.
    others = [p for p in people if p != previous.get("on")]
    if not people:
        return {"shot": "medium" if previous.get("shot") == "wide" else "wide"}
    if len(people) == 1:
        # One person: change the size, never the same framing twice.
        return {"shot": size, "on": people[0]}
    if previous.get("shot") in ("close", "insert") and previous.get("on") in people:
        return {"shot": "medium"}
    who = others[0] if others else people[0]
    return {"shot": "medium" if _travelling(scene, who, t) else "close", "on": who}


def _stem(word):
    if len(word) > 3 and word.endswith(("ches", "shes", "xes", "sses")):
        return word[:-2]
    return word[:-1] if len(word) > 3 and word.endswith("s") else word


def _words(text):
    return re.findall(r"[a-z]+", text.lower())


def _x(place):
    if isinstance(place, dict):
        return float(place.get("x", 0.5)) * 1280
    return SLOT_X.get(place, 640)


def _clear(scene, prop):
    """Whether no one stands near this prop at the start, so a close shot of it shows no people."""
    x = _x(prop.get("at"))
    return all(abs(_x(a.get("at")) - x) >= CLEAR * (a.get("scale") or 1) ** 0.5 for a in scene.get("actors", [])
               if not a.get("hidden"))


OBJECT_STATE = re.compile(r"\s+(?:of\s+(?:[a-z-]+\s+){1,3}?)?"
                          r"(?:is|are|was|were|stands?|stood|hangs?|hung|sits?|sat|remains?|"
                          r"holds?|held|gleamed|filled|waits?|lay|lies|rest(?:s|ed)?)\b")


def _named_object(prop, narration, words, *, story=False):
    """Index of an object mention that can motivate a close shot."""
    kind = prop["kind"] if prop["kind"] != "icon" else prop.get("icon", "")
    kind_words = _words(kind)
    id_words = _words(prop["id"]) if prop["id"] not in GENERIC_IDS else []
    # Use the noun, so a shared modifier like "golden" cannot match a different prop.
    names = {_stem(w) for w in kind_words[-1:] + id_words[-1:]} - {"icon", "held", "thing", "left", "right", "center"}
    names.update(_stem(w) for w in SYNONYMS.get(kind, ()))
    scenery = {_stem(w) for w in kind_words[-1:] + id_words[-1:]} & SCENERY
    if scenery:
        names &= scenery  # "kitchen" alone does not name a kitchen door
    for index, word in enumerate(words):
        if _stem(word[0]) not in names:
            continue
        before = narration[:word.start()]
        after = narration[word.end():]
        if LOCATION_LEAD.search(before):
            continue
        if ACTION_LEAD.search(before) or TRANSFER_LEAD.search(before) or PASSIVE_ACTION.match(after):
            return index
        if story and OBJECT_STATE.match(after) and not ACTION_LEAD.search(before):
            return index
        if not scenery and VISIBLE_STATE.match(after):
            return index
    return None


def _object(scene, narration, words, *, story=False):
    """Choose a named prop that can be shown separately from the people."""
    held = {a.get("target") for a in scene.get("timeline", []) if a.get("do") in MOVED}
    if not story:
        held.update(a.get("holding") for a in scene.get("actors", []))
    held.discard(None)
    named = []
    for prop in scene.get("props", []):
        if prop.get("hidden") or prop["id"] in held or prop.get("on") in held:
            continue
        index = _named_object(prop, narration, words, story=story)
        if index is not None:
            named.append((prop, index))
    if not named:
        return None
    # Prefer the named prop that can be framed without someone standing in the shot.
    prop, index = next((f for f in named if _clear(scene, f[0])), named[0])
    duration = float(scene.get("duration", 5))
    return prop, 0.25 + (duration - 0.6) * index / max(1, len(words))


def _blocked(moments):
    """Stretches where something happens that a cutaway would hide: actions and reactions."""
    spans = []
    for t, kind, _, action in moments:
        if kind == "act":
            spans.append((t - 0.25, t + max(0.8, min(2.0, float(action.get("duration") or 1.0)))))
        elif kind == "react":
            spans.append((t - 0.1, t + 0.8))
    return spans


def _place(t0, duration, spans, protected, taken):
    """(start, length) of the first cutaway at or after t0 (then before it) that hides nothing. It runs on into the
    staging's next action key when one comes soon after, so the cut back is that key's own."""
    def fit(t):
        if t < MIN_SHOT:
            return None
        length = MIN_SHOT
        for k in protected:
            if t + MIN_SHOT * 0.9 <= k <= t + MIN_SHOT + 0.8:
                length = k - t
            elif t - MIN_SHOT < k < t + MIN_SHOT * 0.9:
                return None
        if t + length > duration - 0.8 or any(a < t + length and t < b for a, b in spans + taken):
            return None
        return round(length, 2)
    steps = [round(t0 + i * 0.1, 2) for i in range(0, max(0, int((duration - t0) * 10)))]
    steps += [round(t0 - i * 0.1, 2) for i in range(1, max(1, int(t0 * 10)))]
    return next(((t, fit(t)) for t in steps if fit(t)), None)


def _protected(keys, moments):
    """The staging's keys that frame the line's action (a framed pair, a shot on a moment): a cutaway never covers
    these. Its other keys are plain changes of size, which the editor is free to move."""
    return [k for k in keys[1:] if k.get("frame") or any(abs(m[0] - float(k["t"])) <= 0.5 for m in moments
                                                         if m[1] != "travel")]


def _cutaways(scene, moments, keys, narration, words, *, story=False):
    """Return [(start, length, key)] for a cutaway near the relevant prop mention."""
    duration = float(scene.get("duration", 5))
    spans = _blocked(moments)
    ts = [float(k["t"]) for k in _protected(keys, moments)]
    taken, out = [], []
    found = _object(scene, narration, words, story=story)
    if found:
        prop, when = found
        spot = _place(when, duration, spans, ts, taken)
        if spot and abs(spot[0] - when) <= 1.5:
            t, length = spot
            size = "close" if not story and (prop.get("scale") or 1) >= 1.2 else "insert"
            out.append((t, length, {"t": round(t, 2), "shot": size, "on": prop["id"], "ease": "cut"}))
            taken.append((t - MIN_SHOT, t + length + MIN_SHOT))
    # No empty place shots (sky, back wall): they showed nothing the line is about and read as mistakes.
    return sorted(out, key=lambda c: c[0])


def establish(scene):
    """Open a new location on the whole stage, then pick up the scene's coverage."""
    keys = scene["camera"]
    first = keys[0]
    if first["shot"] in ("establishing", "extreme-wide"):  # a vast place already opens wider still
        return
    end = keys[1]["t"] if len(keys) > 1 else scene["duration"]
    opening = {"t": 0, "shot": "establishing"}
    if first.get("angle"):
        opening["angle"] = first["angle"]
    keys[0] = opening
    if first["shot"] != "wide" and end >= 2 * MIN_SHOT and _subject(first):
        keys.insert(1, {**first, "t": MIN_SHOT, "ease": "cut"})


def _story_keys(scene, keys, people, narration):
    """Plan coverage on the start of a journey, the speaker, and the response."""
    duration = float(scene.get("duration", 5))
    timeline = sorted(scene.get("timeline", []), key=lambda a: a.get("t", 0))
    shown = {a.get("who") for a in timeline if a.get("do") == "show"}
    cast = [a["id"] for a in scene.get("actors", []) if a["id"] in shown or not a.get("hidden")]
    visible = set(cast)
    journeys = []
    for action in timeline:
        if action.get("do") not in TRAVEL or action.get("who") not in visible:
            continue
        start = float(action.get("t", 0))
        end = start + float(action.get("duration") or 1.5)
        if journeys and start <= journeys[-1][1] + MIN_SHOT:
            journeys[-1][1] = max(end, journeys[-1][1])
        else:
            journeys.append([start, end])

    def portrait(who, listener=None, push=False):
        key = {"shot": "close", "on": who, "portrait": "push" if push else "dialogue"}
        if listener:
            key["over"] = listener
        return key

    candidates = []
    for start, _ in journeys:
        # A fixed wide covers the whole crossing, including companions without their own walk cue.
        candidates.append((start, 0, {"shot": "wide", "frame": cast} if len(cast) <= 5 else {"shot": "establishing"}))
    speech = [a for a in timeline if a.get("do") == "talk-to" and a.get("who") in visible]
    if not speech and SPEECH.search(narration) and cast:
        who = scene.get("speaker") or next((a for a in people if re.search(
            rf"\b{re.escape(a.replace('-', ' '))}\s+(?:\w+\s+)?{SPEECH.pattern}", narration)), None)
        if who in visible:
            speech = [{"who": who, "t": 0, "target": next((a for a in people if a != who), None)}]
    spoken = []
    for index, action in enumerate(speech):
        start = float(action.get("t", 0))
        who, listener = action["who"], action.get("target")
        listener = listener if listener in visible and listener != who else None
        end = max(start + MIN_SHOT, start + float(action.get("duration") or 2.2))
        start = max([start] + [finish for begin, finish in journeys if begin <= start < finish])
        if start >= end:
            continue
        spoken.append((start, end))
        candidates.append((start, 1, portrait(who, listener)))
        if listener:
            end = max(start + MIN_SHOT, end)
            next_speech = float(speech[index + 1].get("t", 0)) if index + 1 < len(speech) else duration
            if end + MIN_SHOT <= next_speech:
                candidates.append((end, 1, portrait(listener, who)))
    for t, kind, who, action in _moments(scene):
        if who in visible and kind == "react" and (action.get("emotion") in EMOTIONAL or action["do"] == "think") \
                and not any(start <= t < end for start, end in spoken):
            candidates.append((t, 2, portrait(who, push=True)))
    if not speech and not any(key.get("portrait") == "push" for _, _, key in candidates) \
            and FEELING.search(narration) and people:
        who = next((who for who in people if re.search(rf"\b{re.escape(who.replace('-', ' '))}\b", narration)),
                   keys[0].get("on") if keys[0].get("on") in people else people[0])
        candidates.append((0, 2, portrait(who, push=True)))
    if not candidates:
        return None

    for key in keys:
        # Keep explicitly framed actions where they do not interrupt story coverage.
        if key.get("frame"):
            candidates.append((float(key["t"]), 3, key))
    opening = keys[0]
    if speech and opening.get("on") == speech[0]["who"] and any(
            a.get("do") == "point-at" and a.get("who") == speech[0]["who"]
            and a.get("target") == speech[0].get("target") and a["t"] < speech[0].get("t", 0) for a in timeline):
        opening = {k: v for k, v in opening.items() if k != "on"}
    out = [opening]
    for time, priority, key in sorted(candidates, key=lambda item: (item[0], item[1])):
        t = round(time, 2)
        if priority and any(start <= t < end for start, end in journeys):
            continue
        if priority >= 2 and any(start <= t < end for start, end in spoken):
            continue
        if len(out) == 1 and out[0] is keys[0] and priority < 3 and not keys[0].get("frame"):
            if t < MIN_SHOT or (key.get("portrait") and _subject(key) == _subject(keys[0])):
                if priority == 0 and len(cast) == 1 and keys[0]["shot"] == "wide" and not keys[0].get("on"):
                    continue  # the opening wide already covers the solo walk
                out[0] = {**key, "t": 0}
                continue
        if round(t - out[-1]["t"], 2) < MIN_SHOT or t > duration - MIN_SHOT or _subject(key) == _subject(out[-1]):
            continue
        out.append({**key, "t": t, "ease": "cut"})
    # Preserve staged inserts in gaps where there is room to cut away and
    # return without interrupting the walk, the exchange or a timed action.
    blocked = journeys + spoken + _blocked(_moments(scene))
    for insert, back in zip(keys, keys[1:]):
        start, end = insert["t"], back["t"]
        if insert["shot"] != "insert" or not insert.get("on") or start < MIN_SHOT or end - start < MIN_SHOT:
            continue
        if any(start < b and a < end for a, b in blocked):
            continue
        index = next((i for i, shot in enumerate(out) if shot["t"] > start), len(out))
        running = out[index - 1]
        next_time = out[index]["t"] if index < len(out) else duration
        if start - running["t"] >= MIN_SHOT and end + MIN_SHOT <= next_time:
            out[index:index] = [{**insert, "ease": "cut"}, {**running, "t": end, "ease": "cut"}]
    return out


def _angled(scene, keys, *, pair_giants=True):
    actors = {a["id"]: a for a in scene.get("actors", []) if not a.get("hidden")}
    giants = {who for who, actor in actors.items() if (actor.get("scale") or 1) >= 1.4}
    forceful = {m[2] for m in _moments(scene) if m[3].get("do") in ("strike", "hold-up", "celebrate", "point-at", "pray")
                or m[3].get("emotion") in ("angry", "proud", "smug", "determined")}
    for key in keys:
        who = key.get("on")
        subjects = key.get("frame") or ([who] if who else list(actors))
        giant = next((ref for ref in subjects if ref in giants), None)
        divine = who and who in actors and DIVINE.search(who)
        if giant or divine or (who in forceful and key["shot"] == "close"):
            key["angle"] = "low"
        if pair_giants and giant and who == giant and not key.get("frame") and key["shot"] != "establishing":
            smaller = [a for a in actors.values() if (a.get("scale") or 1) <= (actors[giant].get("scale") or 1) / 1.35]
            if smaller:
                companion = key.get("over") or min(smaller, key=lambda a: abs(
                    _x(a.get("at")) - _x(actors[giant].get("at"))))["id"]
                key.update(shot="medium", frame=[giant, companion])
                key.pop("portrait", None)
                key.pop("over", None)
    return keys


def departure_shot(scene):
    from verbs import DEPARTURE, _subject, hypothetical

    line = scene.get("narration", "")
    for match in DEPARTURE.finditer(line):
        actor = _subject(scene, line, match.start())
        if actor and not hypothetical(line, match.start()):
            scene["camera"] = [{"t": 0, "shot": "medium", "on": actor["id"], "follow": True}]
            return True
    return False


def cut(scene, *, choreographed=False):
    """Frame story beats and retain the staging's timed action coverage and motivated inserts."""
    if not isinstance(scene, dict) or scene.get("graphic") or departure_shot(scene):
        return scene
    people = _people(scene)
    duration = float(scene.get("duration", 5))
    keys = sorted((dict(k) for k in scene.get("camera") or [{"t": 0, "shot": "medium"}]), key=lambda k: float(k["t"]))
    narration = scene.get("narration", "").lower()
    words = list(re.finditer(r"[a-z]+", narration))
    props = {p["id"]: p for p in scene.get("props", [])}
    keys = [k for k in keys if not k.get("at") and float(k["t"]) <= duration - END_GUARD
            and (k.get("shot") != "insert" or k.get("frame") or k.get("on") not in props
                 or props[k["on"]].get("text") or _named_object(props[k["on"]], narration, words) is not None)]
    if not keys or float(keys[0]["t"]) > 0:
        keys.insert(0, {"t": 0, "shot": "medium"})
    # The staging's eased drifts become cuts: a slow push over three seconds reads as nothing happening.
    for key in keys[1:]:
        key["ease"] = "cut"
    choreographed = choreographed or any(k.get("shake") for k in keys)
    story = None if choreographed else _story_keys(scene, keys, people, narration)
    if story:
        story[0].pop("ease", None)
        scene["camera"] = _angled(scene, story)
        return scene
    moments = _moments(scene)
    fixed = list(keys)
    keep = _protected(keys, moments)
    for t, length, key in _cutaways(scene, moments, keys, narration, words):
        fixed = [k for k in fixed if k is keys[0] or k in keep or not t - MIN_SHOT < float(k["t"]) < t + length + 0.8]
        fixed.append(key)
        back = round(t + length, 2)
        if not any(abs(float(k["t"]) - back) < 0.05 for k in keep):  # no action key of the staging's to cut back to
            fixed.append({"t": back, **_shot_for(scene, key, back, moments, people), "ease": "cut"})
    fixed.sort(key=lambda k: float(k["t"]))
    out = [fixed[0]]
    for nxt in fixed[1:] + [{"t": duration, "end": True}]:
        start, end = float(out[-1]["t"]), float(nxt["t"])
        if end - start > MAX_SHOT:
            n = math.ceil((end - start) / MAX_SHOT)
            step = (end - start) / n
            for i in range(1, n):
                t = start + i * step
                # Cut on the moment if one falls close by: a cut on an action hides itself.
                near = [m[0] - 0.15 for m in moments if abs(m[0] - 0.15 - t) <= 0.3
                        and m[0] - 0.15 - float(out[-1]["t"]) >= 0.8 and end - (m[0] - 0.15) >= 0.8]
                t = round(near[0] if near else t, 2)
                shot = _shot_for(scene, out[-1], t, moments, people)
                # Only a different subject earns a cut: the same person at another size is a twitch, and a cut
                # while they walk loses the walk.
                if _subject(shot) == _subject(out[-1]) or (shot.get("on") and _travelling(scene, shot["on"], t)) \
                        or (out[-1].get("on") and _travelling(scene, out[-1]["on"], t)):
                    continue
                if not nxt.get("end") and _subject(shot) == _subject(nxt):
                    continue  # the staging's next key is on them already
                out.append({"t": t, **shot, "ease": "cut"})
        if nxt.get("end"):
            break
        if _subject(nxt) == _subject(out[-1]) and (not choreographed or nxt["shot"] == out[-1]["shot"]):
            continue  # the same shot again is no cut at all
        out.append(nxt)
    # Cuts too close together flicker: keep the staging's action keys and drop the editor's own in between.
    keep_ids = {id(k) for k in keep}
    spaced = [out[0]]
    for key in out[1:]:
        if round(float(key["t"]) - float(spaced[-1]["t"]), 2) < MIN_SHOT and id(key) not in keep_ids:
            continue
        spaced.append(key)
    # A cut back to the subject of the shot before last, at another size, is the same twitch: hold instead.
    out = [spaced[0]]
    for key in spaced[1:]:
        if id(key) not in keep_ids and len(out) >= 2 and _subject(key) == _subject(out[-2]) \
                and float(key["t"]) - float(out[-2]["t"]) < 2 * MIN_SHOT + 0.6 and key.get("on") not in props \
                and out[-1].get("on") not in props:
            continue
        out.append(key)
    out[0].pop("ease", None)
    scene["camera"] = _angled(scene, out, pair_giants=not choreographed)
    return scene


def procession(scene):
    return any(cue["do"] == "fall-down" or cue.get("stride") is not None for cue in scene.get("timeline", []))


def sequence_shot(scene, *, allow_cutaway=False):
    """Master plus at most one motivated cutaway, returning to the moving master."""
    if departure_shot(scene):
        return False
    keys = scene.get("camera", [])
    frame = next((key["frame"] for key in keys if key.get("frame")), None)
    scene["camera"] = [{"t": 0, "shot": "establishing", **({"frame": frame} if frame else {})}]
    if not allow_cutaway or any(a.get("pose") == "lie" for a in scene.get("actors", [])):
        return False
    timeline = scene.get("timeline", [])
    if any(cue["do"] in TRAVEL | {"fall-down", "effect", "show", "hide"} for cue in timeline):
        return False
    moments = _moments(scene)
    narration = scene.get("narration", "").lower()
    duration = scene["duration"]
    for t, kind, who, cue in moments:
        if kind == "react" and (cue.get("emotion") in EMOTIONAL or cue["do"] == "think") and FEELING.search(narration):
            start = max(MIN_SHOT, t)
            if start + MIN_SHOT + 0.8 <= duration:
                scene["camera"].append({"t": round(start, 2), "shot": "close", "on": who, "ease": "cut"})
                return True
    inserts = _cutaways(scene, moments, scene["camera"], narration, list(re.finditer(r"[a-z]+", narration)), story=True)
    if inserts:
        scene["camera"].append(inserts[0][2])
        return True
    return False


# --- Transitions between shots ---------------------------------------------------------------------------------
# The reference's passages are chains of slow dissolves, a new picture every 4 to 7 s; a double exposure for a
# before and after; the picture sliding or wiping from one face to the next; a hard cut only between places.

CHANGED = re.compile(r"\b(?:becom\w+|became|turn(?:s|ed)?\s+(?:in)?to|transform\w*|chang(?:e|es|ed|ing)|grew|grows|growing|"
                     r"shr(?:ank|inks?|unk)|no longer|used to|had been|was once|were once|reborn|restor\w+|healed|"
                     r"reviv\w+|awoke|awakened|remembered|forgot|forgotten|years later|vanish\w*|fad(?:e|es|ed)|"
                     r"melt\w*)\b", re.I)
EXCHANGE = re.compile(r"\b(?:giv(?:e|es|en|ing)|gave|offer\w*|hand(?:s|ed)|grant\w*|bestow\w*|replac\w+|instead of|"
                      r"in place of|gave way|swap\w*|trad(?:e|es|ed))\b", re.I)
EXPOSURE_GAP = 4          # a double exposure is rare: no other within this many transitions
KEEP_TRANSITIONS = ("continue", "whip", "fade-black", "fade-white", "leak")  # the director's own choices stand


def place_of(scene):
    """The place a shot is in: set, room and picture. A time or weather change is still the same place."""
    setting = scene.get("setting") if isinstance(scene.get("setting"), dict) else {}
    return setting.get("id"), setting.get("room"), setting.get("image")


def _void_insert(scene):
    """A symbol on the dark void is an insert in its passage, not a place of its own."""
    return scene.get("shot_kind") == "symbol" and (scene.get("setting") or {}).get("id") == "cosmic-void"


def _figures(scene):
    return [a["id"] for a in scene.get("actors", []) if not a.get("hidden")]


def _face_of(scene):
    """The one person whose face fills the shot, or None: a portrait close-up, an insert, or a detail on face or eyes."""
    camera = (scene.get("camera") or [{}])[0]
    figures = _figures(scene)
    on = (camera.get("on") or "").partition(".")
    if camera.get("shot") == "detail" and on[2] in ("face", "eyes") and on[0] in figures:
        return on[0]
    if camera.get("shot") == "insert" and (on[0] in figures or len(figures) == 1):
        return on[0] if on[0] in figures else figures[0]
    if camera.get("shot") == "close" and len(figures) == 1 and (camera.get("portrait") or camera.get("on") == figures[0]):
        return figures[0]
    return None


def _changed_figure(earlier, scene):
    """True when the same single figure is shown changed: a new look, a different form, or the line says so."""
    ids = _figures(scene)
    if len(ids) != 1 or _figures(earlier) != ids:
        return False
    who = ids[0]
    looks = (earlier.get("looks") or {}).get(who), (scene.get("looks") or {}).get(who)
    forms = [next((a.get("form") for a in s.get("actors", []) if a["id"] == who), None) for s in (earlier, scene)]
    return bool(CHANGED.search(scene.get("narration", "")) or (looks[0] != looks[1] and any(looks)) or forms[0] != forms[1])


def _cross_fade(earlier, scene):
    """Two single figures linked by what the line says: one changes into, gives way to or hands over to the other."""
    a, b = _figures(earlier), _figures(scene)
    if len(a) != 1 or len(b) != 1 or a == b:
        return False
    import verbs
    text = scene.get("narration", "")
    return bool((CHANGED.search(text) or EXCHANGE.search(text)) and verbs._named(text, a[0]) >= 0)


def transitions(episode, available=None):
    """Choose how each shot of a story leads into the next: a hard cut between places; inside one place a slow
    dissolve, a slide (then a wipe) from one face to the next, a double exposure for a figure changed or two figures
    cross-fading. Cards, replays, graphics, the director's held scenes, whips and fades stay as they are. Returns
    {transition: count} for the shots set."""
    scenes = episode.get("scenes", [])
    if episode.get("format") != "story":
        return {}
    available = set(available or ("cut", "dissolve", "double-exposure", "slide", "wipe"))
    counts, since_exposure, last_face_move = {}, EXPOSURE_GAP, None
    for earlier, scene in zip(scenes, scenes[1:]):
        since_exposure += 1
        if earlier.get("host") or scene.get("host"):
            scene["transition_in"] = "cut"  # the host is always cut to and from, never dissolved (animator rule)
            scene.pop("lead", None)
            last_face_move = None
            continue
        if any(s.get(key) for s in (earlier, scene) for key in ("card", "replay", "graphic")):
            last_face_move = None
            continue
        if not episode.get("tradition") and photo_like(earlier) and photo_like(scene):
            scene.setdefault("transition_in", "leak")
            last_face_move = None
            continue
        if scene.get("transition_in", "cut") in KEEP_TRANSITIONS:
            continue
        if place_of(earlier) != place_of(scene) and not (_void_insert(earlier) or _void_insert(scene)):
            choice = "cut"
        elif (_changed_figure(earlier, scene) or _cross_fade(earlier, scene)) and since_exposure >= EXPOSURE_GAP:
            choice = "double-exposure"
        elif (a := _face_of(earlier)) and (b := _face_of(scene)) and a != b:
            choice = "wipe" if last_face_move == "slide" else "slide"
        else:
            choice = "dissolve"
        if choice not in available:
            choice = {"slide": "wipe"}.get(choice, "dissolve") if choice != "cut" else "cut"
            if choice not in available:
                choice = "dissolve"
        if choice == "double-exposure":
            since_exposure = 0
        last_face_move = choice if choice in ("slide", "wipe") else None
        scene["transition_in"] = choice
        counts[choice] = counts.get(choice, 0) + 1
    return counts
