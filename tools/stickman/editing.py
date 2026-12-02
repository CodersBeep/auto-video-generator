"""Cutting: the editor's pass over a staged scene's camera, run last in the director.

Fast story channels cut about every second and a half, and about half their shots have no people in them: the object
or place the narration talks about. This pass keeps the shots the staging chose for the line's action, adds one or two
cutaways (an insert on the prop the line names, a shot of the sky or horizon) where nothing happens to the people,
and fills every long stretch with a cut to a different shot size or subject, so no shot runs long and no cut is a
jump between two near-identical framings.
"""
import math
import re

# A cut needs a reason: someone new, the action, a reaction, the thing the line names. Cutting on a timer zoomed
# in and out on the same person every second, which read as a twitch, not as editing.
MAX_SHOT = 3.0     # a shot with nothing new may hold this long before the editor looks for another subject
MIN_SHOT = 1.4     # no cut sooner than this after the last, except a key the staging placed on the action
END_GUARD = 0.4    # no cut this close to the end of the scene: the next scene's cut follows
CUTAWAY = 1.2      # how long a cutaway holds (seconds)
SLOT_X = {"far-left": 120, "left": 300, "center-left": 470, "center": 640, "center-right": 810, "right": 980,
          "far-right": 1160}
CLEAR = 330        # an insert this close to a person (stage px) would show them: not a cutaway without people
GENERIC_IDS = {"thing", "goal", "way", "icon"}
SYNONYMS = {"coins": {"gold", "coin", "treasure", "money"}, "gem": {"jewel", "jewels", "gems"},
            "chest": {"treasure"}, "money-bag": {"gold", "money", "coins"}, "basket": {"food"}}
MOVED = {"pick-up", "hold-up", "give", "throw", "drop", "put-down", "push", "eat", "drink", "strike"}
SIZES = ("establishing", "wide", "medium", "close", "insert")
# What a cut goes to after each shot size: never the same size on the same subject (a jump cut).
NEXT_SIZE = {"establishing": "medium", "wide": "close", "medium": "close", "close": "medium", "insert": "medium"}
REACTIONS = {"emote", "recoil", "cower", "shrug", "nod", "celebrate", "look-at", "think", "stagger"}
ACTS = {"give", "open", "close", "pick-up", "throw", "drop", "drink", "hold-up", "strike", "embrace", "kneel",
        "point-at", "eat", "pray", "bow", "sit", "put-down", "push", "climb", "jump", "fall-down", "knock-back"}
TRAVEL = {"walk-to", "run-to", "move"}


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
    return re.sub(r"(es|s)$", "", word) if len(word) > 3 else word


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


def _object(scene):
    """(prop, time of the word that names it or None): the prop the line names, else the scene's main prop. Props a
    person picks up, throws or holds move with them, so they make no cutaway."""
    narration = _words(scene.get("narration", ""))
    held = {a.get("holding") for a in scene.get("actors", [])}
    held |= {a.get("target") for a in scene.get("timeline", []) if a.get("do") in MOVED}
    held.discard(None)
    stems = [_stem(w) for w in narration]
    found = []
    for prop in scene.get("props", []):
        if prop.get("hidden") or prop["id"] in held or prop.get("on") in held:
            continue
        names = set(_words(prop["kind"].replace("-", " "))) if prop["kind"] != "icon" else set(_words(prop.get("icon", "")))
        if prop["id"] not in GENERIC_IDS:
            names |= set(_words(prop["id"].replace("-", " ")))
        names |= SYNONYMS.get(prop["kind"], set())
        names -= {"icon", "held", "thing"}
        wanted = {_stem(n) for n in names}
        hits = [i for i, w in enumerate(stems) if w in wanted]
        found.append((prop, hits[0] if hits else None))
    if not found:
        return None
    # Only what the line names earns a cutaway: a shot of some other prop in the room tells the viewer nothing.
    named = [f for f in found if f[1] is not None]
    if not named:
        return None
    # A prop with someone standing at it makes a shot with people in it: prefer the named prop that is clear.
    clear = [f for f in named if _clear(scene, f[0])]
    prop, index = (clear or named)[0]
    duration = float(scene.get("duration", 5))
    return prop, 0.25 + (duration - 0.6) * index / max(1, len(narration))


def _place_safe(scene):
    """A shot of the sky, horizon or back wall shows no one when nobody stands tall or high in the frame."""
    if (scene.get("setting") or {}).get("id") in ("space", "sky"):
        return False
    for a in scene.get("actors", []):
        at = a.get("at")
        if a.get("hidden"):
            continue
        if a.get("pose") == "fly" or (a.get("scale") or 1) > 1.5 or (isinstance(at, dict) and at.get("y", 1) < 0.62):
            return False
    return True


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
        length = CUTAWAY
        for k in protected:
            if t + MIN_SHOT * 0.9 <= k <= t + CUTAWAY + 0.8:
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


def _cutaways(scene, moments, keys):
    """One or two shots with no people: an insert on the prop the line names (right as it is named), and a shot of
    the sky, horizon or back wall of the place. Returns [(start, length, key)]."""
    duration = float(scene.get("duration", 5))
    spans = _blocked(moments)
    ts = [float(k["t"]) for k in _protected(keys, moments)]
    taken, out = [], []
    found = _object(scene)
    if found:
        prop, when = found
        spot = _place(when if when is not None else duration * 0.35, duration, spans, ts, taken)
        if spot and (when is None or abs(spot[0] - when) <= 1.5):
            t, length = spot
            size = "close" if (prop.get("scale") or 1) >= 1.2 else "insert"
            out.append((t, length, {"t": round(t, 2), "shot": size, "on": prop["id"], "ease": "cut"}))
            taken.append((t - MIN_SHOT, t + length + MIN_SHOT))
    # No empty place shots (sky, back wall): they showed nothing the line is about and read as mistakes.
    return sorted(out, key=lambda c: c[0])


def _angled(scene, keys):
    """A low angle where it reads: a giant is always looked up at, and one person per scene at a forceful beat."""
    scales = {a["id"]: a.get("scale") or 1 for a in scene.get("actors", [])}
    forceful = {m[2] for m in _moments(scene) if m[3].get("do") in ("strike", "hold-up", "celebrate", "point-at", "pray")
                or m[3].get("emotion") in ("angry", "proud", "smug", "determined")}
    used = any(scales.get(k.get("on"), 1) >= 1.4 for k in keys)  # a giant already gives the scene its low angle
    for key in keys:
        who = key.get("on")
        if key.get("angle") or key.get("shot") not in ("close", "medium") or who not in scales:
            continue
        if scales[who] >= 1.4 or (not used and who in forceful and key["shot"] == "close"):
            key["angle"] = "low"
            used = used or scales[who] < 1.4
    return keys


def cut(scene):
    """Rewrites the scene's camera so shots run about MIN_SHOT to MAX_SHOT seconds and change by cuts. Keeps the
    staging's own keys (they frame the line's action), adds cutaways to what the line names, and cuts the long
    stretches between."""
    if not isinstance(scene, dict) or scene.get("graphic"):
        return scene
    people = _people(scene)
    duration = float(scene.get("duration", 5))
    keys = sorted((dict(k) for k in scene.get("camera") or [{"t": 0, "shot": "medium"}]), key=lambda k: float(k["t"]))
    if not keys or float(keys[0]["t"]) > 0:
        keys.insert(0, {"t": 0, "shot": "medium"})
    # The staging's eased drifts become cuts: a slow push over three seconds reads as nothing happening.
    for key in keys[1:]:
        key["ease"] = "cut"
    moments = _moments(scene)
    fixed = list(keys)
    keep = _protected(keys, moments)
    for t, length, key in _cutaways(scene, moments, keys):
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
        if _subject(nxt) == _subject(out[-1]) and nxt.get("shot") == out[-1].get("shot") \
                and nxt.get("angle") == out[-1].get("angle"):
            continue  # the same shot again is no cut at all
        out.append(nxt)
    # Cuts too close together flicker: keep the staging's action keys and drop the editor's own in between.
    keep_ids = {id(k) for k in keep}
    spaced = [out[0]]
    for key in out[1:]:
        if float(key["t"]) - float(spaced[-1]["t"]) < MIN_SHOT and id(key) not in keep_ids:
            continue
        spaced.append(key)
    # A cut back to the subject of the shot before last, at another size, is the same twitch: hold instead.
    out = [spaced[0]]
    for key in spaced[1:]:
        if id(key) not in keep_ids and len(out) >= 2 and _subject(key) == _subject(out[-2]) \
                and float(key["t"]) - float(out[-2]["t"]) < 2 * MIN_SHOT + 0.6 and key.get("on") not in \
                {p["id"] for p in scene.get("props", [])}:
            continue
        out.append(key)
    out[0].pop("ease", None)
    scene["camera"] = _angled(scene, out)
    return scene
