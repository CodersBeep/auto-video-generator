"""Shows a motion verb as the motion, for any story.

A line that says someone flies, leaps, falls, hurls a bolt, reaches up for the sun or grows to a giant has a key
picture: the body in that pose, crossing the sky, with the trail or the flash that goes with it. Without this the
director falls back on what it has most of, a figure standing, an empty place or an object shot, and the story's big
moments are told but never seen. After a scene is staged and the line's everyday verb acted (verbs.act_line), this
reads the line's motion verb and, when it is about a person in the scene, stages the animator's action pose for it:

- fly: the body level, arms ahead, crossing the frame with a motion trail (pose fly, flight fast)
- leap: the launch pose along an arc, with a trail
- fall: the tumbling pose dropping through the sky with a trail, then down on the ground
- hurl: the throwing pose; a thunderbolt becomes a lightning strike and a white flash on whom it is aimed at
- reach-up: an arm stretched to something high; the sun is drawn huge, as a ripe fruit when the line calls it one
- grow: the figure scales up past everyone else, the camera pulling back, the others looking up

The camera is then fixed on the doer, so no later step turns the key moment into a place or an object.
"""
import re

import patterns
import verbs

HUMAN_RIGS = {"man", "woman", "child", "elder", "large", "slim"}
AIR = re.compile(r"\b(sky|air|clouds?|heavens?|mountain|cliff|peak|heights?|above|downward|below|earth|midair)\b", re.I)
SUN = re.compile(r"\b(sun|moon)\b", re.I)
FRUIT = re.compile(r"\b(fruit|mango|apple|ripe|berry|plum|peach)\b", re.I)
BOLT = re.compile(r"\b(thunderbolt|vajra|lightning|bolt|thunder)\b", re.I)
FALL_WORDS = r"tumbl\w+|plunge\w*|plummet\w*|hurtl\w+|crash\w*\s+(?:down|to|into)|topple\w*\s+(?:from|off)"
# (motion, regex). The earliest match in the line decides; the regexes ask for the motion itself, not a figure of speech.
MOTIONS = [
    ("fly", re.compile(r"\b(?:fl(?:y|ies|ew|ying)|soars?|soared|soaring|streaks?\s+(?:across|through|into)|"
                       r"launch(?:es|ed)\s+(?:himself|herself|themselves)|rockets?|rocketed|"
                       r"(?:took|takes)\s+(?:to\s+the\s+)?(?:air|sky)|sails?\s+through\s+the\s+(?:air|sky)|"
                       r"crosses?\s+the\s+(?:sky|ocean|sea)|crossed\s+the\s+(?:sky|ocean|sea))\b", re.I)),
    ("leap", re.compile(r"\b(?:leaps?|leapt|leaped|leaping|springs?\s+(?:up|forward|across|over|into|toward|towards|at)|"
                        r"sprang|bounds?\s+(?:up|across|over|into)|bounded|vaults?|vaulted|jumps?\s+(?:up|across|over|"
                        r"into|toward|towards|from|onto)|jumped\s+(?:up|across|over|into|toward|towards|from|onto))\b", re.I)),
    ("fall", re.compile(rf"\b(?:{FALL_WORDS}|falls?\s+(?:from|through|out\s+of|down|toward|towards|into|onto)|"
                        rf"fell\s+(?:from|through|out\s+of|down|toward|towards|into|onto)|falling\s+(?:from|through|down)|"
                        r"(?:falls?|fell|falling)(?=[\s,.]*(?:and\s+)?(?:\w+\s+){0,6}(?:sky|air|clouds?|heavens?)))\b", re.I)),
    ("hurl", re.compile(r"\b(?:hurls?|hurled|hurling|flings?|flung|casts?\s+(?:his|her|their|the|a)\s+\w+|"
                        r"(?:throws?|threw|launches?|launched)\s+(?:(?:his|her|their|the|a)\s+)?(?:\w+\s+){0,2}"
                        r"(?:thunderbolt|vajra|bolt|lightning|spear|javelin|weapon))\b", re.I)),
    ("reach-up", re.compile(r"\b(?:reach(?:es|ed|ing)?\s+up\b|(?:reach(?:es|ed|ing)?|stretch(?:es|ed)?|"
                            r"grabs?|grabbed|grasps?|grasped)\s+(?:out\s+)?(?:up\s+)?(?:for|toward|towards|to)\s+"
                            r"(?:the\s+)?(?:sun|moon|stars?|sky|heavens?|fruit|mango|clouds?|light|flames?))\b", re.I)),
    ("grow", re.compile(r"\b(?:grows?|grew|growing|swells?|swelled|expands?|expanded|enlarges?|enlarged|"
                        r"towers?\s+over|towered\s+over|becomes?\s+(?:a\s+)?(?:giant|huge|enormous|colossal)|"
                        r"(?:body|figure|form)\s+(?:grew|grows|swelled|swells)|stood\s+like\s+a\s+mountain)\b", re.I)),
]
GROW_NOT = re.compile(r"\bgrow(?:s|n|ing)?\s+(?:up|old|older|tired|weary|quiet|silent|dark|cold|angry|afraid|"
                      r"restless|bored|fond|closer|stronger|wiser|weak|used|accustomed|into|apart|louder)\b|"
                      r"\bgrow(?:s|ing)?\s+(?:\w+\s+)?(?:crops?|plants?|trees?|food|vines?|wheat|grain|rice|flowers?|beard|"
                      r"hair)\b|\bgrew\s+(?:up|old|older|tired|weary|quiet|silent|dark|cold|angry|afraid|restless|"
                      r"fond|closer|stronger|wiser|weak|used|apart|louder)\b|\bgrown\b", re.I)
PRONOUN_SUBJECT = re.compile(r"\b(?:he|she|they|who)\s+(?:\w+\s+){0,2}$|^\s*(?:and\s+)?(?:then\s+)?$|,\s*(?:and\s+)?$", re.I)
CLASH = verbs.GESTURES | {"walk-to", "run-to", "move", "fly", "ascend", "descend", "climb", "jump", "stand-up", "sit",
                          "kneel", "cower", "bow", "pray", "fall-down", "knock-back", "talk-to", "look-at", "reach",
                          "lower-arm", "point-at", "throw", "pose", "hold-up"}
MIN_SCENE = 2.4


def _rig(cast, cid):
    return (cast.get(cid) or {}).get("rig")


def _doer(scene, narration, position, cast, hint):
    """The person who moves: named before the verb in its clause, or the line's lead when the clause starts with a
    pronoun ("he leapt"). Things (an arrow, a boat) never fly this way, and neither do creatures with no human rig."""
    actor = verbs._subject(scene, narration, position)
    if actor is None:
        clause_start = max(narration.rfind(c, 0, position) for c in (",", ";", ":", ".", " and ", " while ", " as "))
        before = narration[max(0, clause_start):position]
        if PRONOUN_SUBJECT.search(before) or not before.strip(" ,.;:").split()[-1:] or \
                before.strip(" ,.;:").lower() in ("and", "then"):
            actor = verbs._lead(scene, narration, hint)
    if actor is None or actor.get("hidden") or actor.get("on"):
        return None
    return actor if _rig(cast, actor["id"]) in HUMAN_RIGS else None


def find(narration, scene, cast, hint):
    """(motion, matched word, position, doer) for the line's first acted motion verb, or None."""
    found = sorted((m.start(), rank, motion, m.group(0)) for rank, (motion, regex) in enumerate(MOTIONS)
                   for m in regex.finditer(narration or "")
                   if not verbs.hypothetical(narration, m.start()) and
                   not (motion == "grow" and GROW_NOT.search(narration[max(0, m.start() - 12):m.end() + 20])) and
                   not (motion == "fall" and re.match(r"(?:falls?|fell)\s+(?:down|onto|into)\b", m.group(0), re.I) and
                        not AIR.search(narration)))
    for position, _, motion, word in found:
        doer = _doer(scene, narration, position, cast, hint)
        if doer and motion == "fly" and patterns.can_fly(cast.get(doer["id"]) or {}):
            continue  # a winged character already flies by the existing staging
        if doer:
            return motion, word, position, doer
    return None


def _clear(scene, who, *, keep_pose=False):
    """The doer's small gestures and travel give way to the motion."""
    scene["timeline"][:] = [a for a in scene["timeline"]
                            if not (a.get("who") == who and a.get("do") in CLASH and not (keep_pose and a["do"] == "pose"))]


def _x(actor):
    x = verbs._x(actor.get("at"))
    return min(0.9, max(0.1, x))


def _start(narration, position, duration, length):
    """When the verb is spoken: its share of the line, kept inside the scene."""
    return round(min(max(0.3, duration * (0.12 + 0.6 * position / max(1, len(narration)))), duration - length - 0.3), 2)


def _sun(scene, narration, t, duration):
    """The sun a motion verb is aimed at is drawn huge (a ripe fruit when the line calls it one)."""
    if not SUN.search(narration) or any(a.get("do") == "effect" and a.get("kind") == "sun-disc" for a in scene["timeline"]):
        return
    look = "fruit" if FRUIT.search(narration) else "disc"
    scene["timeline"].append({"t": 0, "do": "effect", "kind": "sun-disc", "from": {"x": 0.74, "y": 0.27},
                              "look": look, "amount": 18, "duration": round(duration, 2),
                              **({"colour": "#ff8a3d"} if look == "disc" and "moon" not in narration.lower() else {})})
    if look == "disc" and re.search(r"\bmoon\b", narration, re.I) and not re.search(r"\bsun\b", narration, re.I):
        scene["timeline"][-1]["colour"] = "#e8eefc"


def stage(scene, narration, hint, cast):
    """Stage the line's motion verb as its pose and effect. Returns the motion shown, or None."""
    if not isinstance(scene, dict) or scene.get("graphic") or hint.get("hook"):
        return None
    duration = float(scene.get("duration", 5))
    if duration < MIN_SCENE:
        return None
    found = find(narration, scene, cast, hint)
    if not found:
        return None
    motion, word, position, actor = found
    who = actor["id"]
    timeline = scene.setdefault("timeline", [])
    start_x = _x(actor)
    right = start_x < 0.55
    actor["facing"] = "right" if right else "left"
    actor.pop("hidden", None)
    _clear(scene, who)
    sequence = bool(hint.get("sequence"))
    added = []

    if motion == "fly":
        span = round(min(duration - 0.6, 3.4), 2)
        t = 0.3
        actor.update(pose="fly", flight="fast", at={"x": 0.14 if right else 0.86, "y": 0.5})
        added += [{"t": t, "do": "fly", "who": who, "to": {"x": 0.8 if right else 0.2, "y": 0.34}, "path": "arc",
                   "height": 0.06, "duration": span, "ease": "inOut"},
                  {"t": t, "do": "effect", "kind": "motion-trail", "from": who, "duration": round(span + 0.2, 2)}]
        _sun(scene, narration, t, duration)
    elif motion == "leap":
        length = round(min(duration - 0.8, 2.4), 2)
        t = _start(narration, position, duration, length)
        ground = 0.74
        end_x = min(0.88, start_x + 0.4) if right else max(0.12, start_x - 0.4)
        actor.update(at={"x": round(start_x, 3), "y": ground})
        actor["pose"] = "stand"
        added += [{"t": t, "do": "pose", "who": who, "pose": "leap", "duration": 0.3},
                  {"t": t, "do": "move", "who": who, "to": {"x": round(end_x, 3), "y": 0.62}, "path": "arc",
                   "height": 0.2, "duration": length, "ease": "inOut"},
                  {"t": t, "do": "effect", "kind": "motion-trail", "from": who, "duration": round(length + 0.2, 2)},
                  {"t": round(t + length, 2), "do": "pose", "who": who, "pose": "stand", "duration": 0.3}]
        _sun(scene, narration, t, duration)
    elif motion == "fall":
        length = round(min(duration - 0.7, 2.2), 2)
        t = _start(narration, position, duration, length)
        drift = 0.1 if right else -0.1
        actor.update(at={"x": round(start_x, 3), "y": 0.18}, pose="fall")
        land = {"x": round(min(0.9, max(0.1, start_x + drift)), 3), "y": 0.8}
        added += [{"t": t, "do": "move", "who": who, "to": land, "path": "fall", "spin": 330 if right else -330,
                   "duration": length, "ease": "in"},
                  {"t": t, "do": "effect", "kind": "motion-trail", "from": who, "duration": round(length + 0.1, 2)},
                  {"t": round(t + length, 2), "do": "tilt", "who": who, "angle": 0, "duration": 0.2},
                  {"t": round(t + length, 2), "do": "effect", "kind": "dust", "from": who, "amount": 10}]
    elif motion == "hurl":
        t = _start(narration, position, duration, 1.2)
        aim = verbs._aim(scene, narration, position, {"props": {}}, actor, anyone=True)
        target = next((a for a in scene["actors"] if a["id"] == aim and a["id"] != who), None)
        if target:
            actor["facing"] = target["id"]
            lead_x, tx = _x(actor), _x(target)
            if abs(lead_x - tx) < 0.28:
                actor["at"] = {"x": round(max(0.1, min(0.9, tx - 0.34 * (1 if tx >= lead_x else -1))), 3), "y": 0.8}
        actor["pose"] = "stand"
        added.append({"t": t, "do": "pose", "who": who, "pose": "hurl", "duration": 0.35})
        if BOLT.search(narration):
            origin = f"{who}.hand"
            strike = {"t": round(t + 0.35, 2), "do": "effect", "kind": "lightning-strike", "from": origin,
                      "duration": 0.9}
            if target:
                strike["to"] = target["id"]
                added.append({"t": round(t + 0.5, 2), "do": "stagger", "who": target["id"], "duration": 0.8})
            added += [strike, {"t": round(t + 0.35, 2), "do": "flash", "duration": 0.15}]
        added.append({"t": round(t + 1.1, 2), "do": "pose", "who": who, "pose": "stand", "duration": 0.4})
    elif motion == "reach-up":
        t = _start(narration, position, duration, 1.0)
        actor["pose"] = "stand"
        added += [{"t": max(0.2, round(t - 0.2, 2)), "do": "pose", "who": who, "pose": "reach-up", "duration": 0.7}]
        _sun(scene, narration, t, duration)
    else:  # grow
        length = round(min(duration - 0.9, 3.2), 2)
        t = _start(narration, position, duration, length)
        actor["pose"] = "stand"
        scale = 2.8
        added += [{"t": t, "do": "grow", "who": who, "scale": scale, "duration": length}]
        for other in scene["actors"]:
            if other["id"] != who and not other.get("hidden") and not other.get("on"):
                added.append({"t": round(t + 0.5, 2), "do": "look-at", "who": other["id"], "target": who})

    if scene.get("setting", {}).get("id") == "sky":
        # Nothing to stand on in open sky: the others hang in the air where they are, level with the cloud tops.
        for other in scene["actors"]:
            if other["id"] != who and isinstance(other.get("at"), str) and not other.get("on"):
                other["at"] = {"x": round(_x(other), 3), "y": 0.78}
    timeline.extend(added)
    timeline.sort(key=lambda a: a["t"])
    scene["key"] = {"t": t, "word": word.split()[0].lower(), "pattern": None}
    others = [a["id"] for a in scene["actors"] if a["id"] != who and not a.get("hidden")]
    if not sequence:
        if motion == "grow":
            scene["camera"] = [{"t": 0, "shot": "wide", "frame": [who, *others]},
                               {"t": round(t, 2), "shot": "extreme-wide", "on": who, "ease": "travel"}]
        elif motion == "hurl":
            scene["camera"] = [{"t": 0, "shot": "wide", "frame": [who, *others]}]
        elif motion in ("reach-up", "leap"):
            scene["camera"] = [{"t": 0, "shot": "wide", "on": who}]
        else:  # fly, fall: follow the figure across the sky
            scene["camera"] = [{"t": 0, "shot": "wide", "on": who, "follow": True}]
    return motion
