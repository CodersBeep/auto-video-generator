"""Cutting: the editor's pass over a staged scene's camera, run last in the director.

A scene used to be one or two slow shots of five or six seconds. Fast story channels cut every two or three seconds:
where we are, who acts, the action itself, who reacts. This pass keeps the shots the staging chose for the line's
action and fills every long stretch with a cut to a different shot size or subject, so no shot runs long and no
cut is a jump between two near-identical framings.
"""

MAX_SHOT = 2.6     # no shot runs longer than this (seconds)
MIN_SHOT = 1.1     # nor shorter, except a key the staging placed itself
END_GUARD = 0.5    # no cut this close to the end of the scene: the next scene's cut follows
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
    return tuple(sorted(frame)) if frame else key.get("on")


def _moments(scene):
    """(time, kind, who) of what a viewer should see: actions and the reactions to them."""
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
    if previous.get("shot") in ("close", "insert"):
        return {"shot": "medium"}
    who = others[0]
    return {"shot": "medium" if _travelling(scene, who, t) else "close", "on": who}


def cut(scene):
    """Rewrites the scene's camera so shots run MIN_SHOT to MAX_SHOT seconds and change by cuts. Keeps the
    staging's own keys (they frame the line's action) and adds cuts in the long stretches between them."""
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
    out = [keys[0]]
    pending = keys[1:]
    while True:
        last = out[-1]
        start = float(last["t"])
        upcoming = float(pending[0]["t"]) if pending else duration
        if upcoming - start > MAX_SHOT:
            t = start + min(MAX_SHOT, max(MIN_SHOT, (upcoming - start) / 2 if upcoming - start < 2 * MAX_SHOT
                                          else MAX_SHOT))
            # Cut on the moment if one falls in this stretch: a cut on an action hides itself.
            on_beat = [m[0] for m in moments if start + MIN_SHOT <= m[0] - 0.15 <= start + MAX_SHOT]
            if on_beat:
                t = on_beat[0] - 0.15
            t = round(t, 2)
            if t > duration - END_GUARD or upcoming - t < MIN_SHOT * 0.8 and pending:
                if not pending:
                    break
                out.append(pending.pop(0))
                continue
            out.append({"t": t, **_shot_for(scene, last, t, moments, people), "ease": "cut"})
            continue
        if not pending:
            break
        nxt = pending.pop(0)
        # Two cuts closer than MIN_SHOT/2 flicker: the staging's key wins.
        if float(nxt["t"]) - start < MIN_SHOT / 2 and len(out) > 1 and out[-1] not in keys:
            out[-1] = nxt
        elif _subject(nxt) == _subject(last) and nxt.get("shot") == last.get("shot"):
            continue  # the same shot again is no cut at all
        else:
            out.append(nxt)
    out[0].pop("ease", None)
    scene["camera"] = out
    return scene
