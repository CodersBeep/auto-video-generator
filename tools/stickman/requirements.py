"""Concrete staging for story beats whose actions depend on a fixed landmark."""
import copy

LANDMARKS = {
    "weapon-rack": {"id": "story-rack", "kind": "weapon-rack", "at": "right", "z": -1},
    "well": {"id": "story-roofed-well", "kind": "well", "at": "center", "z": 0},
    "water-well": {"id": "story-well", "kind": "water-well", "at": "center", "z": 0},
    "world-root": {"id": "story-root", "kind": "world-root", "at": {"x": 0.82, "y": 620 / 720}, "z": -2},
}

def bind_sites(world, rows):
    """A named site gets one set of fixed landmarks, including lines where narration omits them."""
    fixed = {}
    for sid, *_ in rows:
        entry = world.get(sid, {})
        site = entry.get("site")
        if site and entry.get("landmarks"):
            fixed.setdefault(site, []).extend(kind for kind in entry["landmarks"] if kind not in fixed.get(site, []))
    for entry in world.values():
        if entry.get("site") in fixed:
            kinds = fixed[entry["site"]]
            entry["landmarks"] = [kind for kind in kinds if kind != "well" or "water-well" not in kinds][:3]


def install_landmarks(raw, hint):
    """Repair a missing or misplaced fixed prop without replacing the choreography."""
    if not isinstance(raw, dict) or not hint.get("landmarks"):
        return raw
    props = raw.setdefault("props", [])
    if not isinstance(props, list):
        return raw
    for kind in hint["landmarks"]:
        if kind not in LANDMARKS:
            continue
        anchor = copy.deepcopy(LANDMARKS[kind])
        existing = next((p for p in props if isinstance(p, dict) and
                         (p.get("kind") == kind or p.get("id") == anchor["id"])), None)
        if existing:
            # Keep the original id so hand positions and camera references keep working.
            anchor["id"] = existing.get("id") or anchor["id"]
            existing.pop("on", None)
            existing.update(anchor)
        else:
            props.insert(0, anchor)
    return raw


def _actor(who, at, facing, scale, **extras):
    return {"id": who, "at": at, "facing": facing, "scale": scale, **extras}


def _cue(d, when, do, **data):
    return {"t": round(d * when, 2), "do": do, **data}


def choreograph(hint, duration):
    """Return a complete staged scene for a planned interaction, with action and object bound together."""
    req = hint.get("required")
    if not req or req.get("kind") != "interaction":
        return None
    return choreograph_interaction(req, hint, duration)


WATER_ACTIONS = {"dip", "drink", "drop-into", "look-into"}
CLIMBABLE = {"world-root", "castle-stairs", "siege-ladder", "watchtower"}
DRINKWARE = {"goblet", "horn"}


def clean_interaction(raw, cast, catalog, era):
    """Only plan actions whose participants and contacts are drawable in this era."""
    if not isinstance(raw, dict):
        return None
    action, who, item, target = (raw.get(k) for k in ("action", "who", "object", "target"))
    if not all(isinstance(value, str) for value in (action, who)) or who not in cast or "creature" in cast[who]:
        return None
    if action not in WATER_ACTIONS | {"climb", "hold-up"}:
        return None
    if action in WATER_ACTIONS and target != "water-well":
        return None
    if action == "climb" and (not isinstance(target, str) or target not in CLIMBABLE):
        return None
    catalog_props = catalog["props"]

    def drawable(kind):
        return isinstance(kind, str) and era in catalog_props.get(kind, {}).get("eras", ())

    if action != "hold-up" and not drawable(target):
        return None
    if action in ("dip", "drink"):
        if not isinstance(item, str) or item not in DRINKWARE or not drawable(item):
            return None
    if action in ("hold-up", "drop-into") and (not drawable(item) or catalog_props[item]["height"] > 70):
        return None
    return {"kind": "interaction", "tag": action, "who": who, "object": item, "target": target}


def choreograph_interaction(req, hint, d):
    """Stage action and destination as a single beat, then keep them in the same camera frame."""
    action, who, item, target = (req[k] for k in ("tag", "who", "object", "target"))
    water = action in WATER_ACTIONS
    at = {"x": 0.419, "y": 620 / 720} if water else "center-left" if action == "climb" else "center"
    actor = _actor(who, at, "right", 0.92)
    props, frame = [], [who]
    held = action in ("dip", "drink", "drop-into", "hold-up")
    if held:
        actor["holding"] = "interacted-item"
        props.append({"id": "interacted-item", "kind": item, "at": at, "z": 1})
    if action != "hold-up":
        surface = copy.deepcopy(LANDMARKS.get(target, {"id": "climb-surface", "kind": target, "at": "center"}))
        props.append(surface)
        actor["facing"] = surface["id"]
        frame.append(surface["id"])
    if action == "climb":
        actor["scale"] = 0.72
        if target == "world-root":
            actor["at"] = {"x": 0.765, "y": 620 / 720}
        timeline = [_cue(d, 0.12, "climb", who=who, target=surface["id"], duration=round(d * 0.7, 2))]
        shot = "wide"
    elif action == "hold-up":
        timeline = [_cue(d, 0.18, "hold-up", who=who, duration=round(d * 0.25, 2))]
        shot = "close"
    else:
        water_part = f"{surface['id']}.water"
        shot = "close"
        if action == "drink":
            timeline = [_cue(d, 0.08, "dip", who=who, target=water_part, duration=round(d * 0.32, 2)),
                        _cue(d, 0.46, "drink", who=who, duration=round(d * 0.40, 2))]
        elif action == "drop-into":
            timeline = [_cue(d, 0.16, "reach", who=who, target=f"{surface['id']}.above"),
                        _cue(d, 0.51, "drop-into", who=who, target=water_part, duration=round(d * 0.15, 2)),
                        _cue(d, 0.66, "effect", kind="splash", **{"from": water_part}, amount=8)]
        else:
            timeline = [_cue(d, 0.19, action, who=who, target=water_part, duration=round(d * 0.54, 2))]
    return {"setting": {"id": hint.get("setting", "plain"), "time": hint.get("time", "day")}, "props": props, "actors": [actor],
            "timeline": timeline, "camera": [{"t": 0, "shot": shot, "frame": frame}]}
