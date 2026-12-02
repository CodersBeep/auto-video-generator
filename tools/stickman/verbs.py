"""Acts the line's own verb on the object it names, for any story.

The vision check's most common verdict is "the picture does not show the line": the staging put the right people and
the right object on screen, then had them nod and point while the narration says "she shuts the lid". After a scene
is staged, this reads the line's verb; when the engine has an action for it on something in the scene (open, shut,
pick up, give, drop, throw, hold up, drink) and the timeline does not already do it, the action is added where the
verb is spoken, the person walks to the object first if it is out of reach, and the camera frames both.
"""
import re

import patterns

DET = r"(?:the|a|an|it|its|her|his|their|this|that|them|one|some)"
# (action, regex). A verb counts only with an object after it ("shuts the lid"), so an adjective ("a closed box",
# "the sealed jar") or an intransitive use ("the door stays closed") never acts.
VERBS = [
    ("open", re.compile(rf"\b(opens?|opened|unseals?|unsealed|unlocks?|unlocked|pries|pried|uncovers?|uncovered)\s+"
                        rf"(?:up\s+)?{DET}\b|\b(lifts?|lifted|raises?|raised|pulls?|pulled)\s+(?:{DET}\s+)?"
                        rf"(?:\w+\s+)?(?:lid|cover|top)\b", re.I)),
    ("close", re.compile(rf"\b(shuts?|closes?|closed|slams?|slammed|seals?|sealed)\s+(?:{DET}|down)\b", re.I)),
    ("give", re.compile(rf"\b(gives?|gave|hands?|handed|offers?|offered|presents?|presented)\s+(?:{DET}|\w+\s+{DET})\b",
                        re.I)),
    ("pick-up", re.compile(rf"\b(picks?|picked)\s+(?:{DET}\s+\w+\s+)?up\b|\b(takes?|took|grabs?|grabbed|seizes?|"
                           rf"seized|snatch\w*|steals?|stole|gathers?|gathered)\s+{DET}\b", re.I)),
    ("throw", re.compile(rf"\b(throws?|threw|hurls?|hurled|flings?|flung|tosses|tossed)\s+{DET}\b", re.I)),
    ("drop", re.compile(rf"\b(drops?|dropped)\s+{DET}\b|\blets?\s+{DET}\s+\w+\s+fall\b", re.I)),
    ("drink", re.compile(r"\b(drinks?|drank|sips?|sipped|drains?|drained)\b", re.I)),
    ("hold-up", re.compile(rf"\b(holds?|held|raises?|raised|lifts?|lifted)\s+(?:up\s+)?{DET}\b|"
                           rf"\bholds?\s+\w+\s+(?:high|aloft|up)\b", re.I)),
]
# Actions that already show each verb: the staging did its job.
DONE = {"open": {"open"}, "close": {"close"}, "give": {"give"}, "pick-up": {"pick-up", "carry"},
        "throw": {"throw"}, "drop": {"drop", "drop-into", "put-down"}, "drink": {"drink", "eat"},
        "hold-up": {"hold-up", "celebrate"}}
LENGTH = {"open": 0.7, "close": 0.6, "give": 1.1, "pick-up": 0.9, "throw": 0.7, "drop": 0.7, "drink": 1.6,
          "hold-up": 0.75}
# Small gestures the added action replaces when they overlap it; moves, emotions and effects stay.
GESTURES = {"nod", "shrug", "wave", "point-at", "look-at", "talk-to", "think", "lower-arm", "reach", "bow", "pray",
            "celebrate", "pose"}
RELEASE = re.compile(r"\b(pour|escape|fly|flies|flew|rush|spill|stream|burst|swarm|spread|rise|rose)\w*\b", re.I)
DRINKWARE = {"goblet", "horn", "cup", "bowl", "jar", "pot"}
SMALL = 70
SLOT_X = {"far-left": 120 / 1280, "left": 300 / 1280, "center-left": 470 / 1280, "center": 0.5,
          "center-right": 810 / 1280, "right": 980 / 1280, "far-right": 1160 / 1280}
REACH = 0.12  # how far (in stage widths) a person can reach without walking


def _x(at):
    return SLOT_X.get(at, 0.5) if isinstance(at, str) else float(at.get("x", 0.5)) if isinstance(at, dict) else 0.5


# A verb inside a choice, a duty, a warning or a denial has not happened: "she must decide: obey, or lift the lid",
# "never open the box", "if he drinks". Acting it would show the story's turn a line early.
UNREAL = re.compile(r"\b(must|should|could|would|might|may|shall|if|unless|whether|never|not|don't|doesn't|"
                    r"didn't|cannot|can't|won't|decide\w*|tempted|wants?|wanted|longs?|dares?|forbid\w*|warns?|"
                    r"warned|or|to)\s*(?:\w+\s+){0,3}$", re.I)


def hypothetical(narration, start):
    """True when the clause before a verb makes it a choice, a duty or a denial rather than something done."""
    clause = re.split(r"[.;!?]", narration[:start])[-1]
    return bool(UNREAL.search(clause))


def find_verb(narration):
    """(action, matched word, position) of the line's first actable verb, or None."""
    found = [(m.start(), rank, action, m.group(0).split()[0]) for rank, (action, regex) in enumerate(VERBS)
             for m in regex.finditer(narration or "") if not hypothetical(narration, m.start())]
    if not found:
        return None
    start, _, action, word = min(found)  # earliest verb; at the same word the list's order wins (open over hold-up)
    return action, word, start


def _lead(scene, narration, hint):
    actors = [a for a in scene.get("actors", []) if not a.get("hidden")]
    ids = [a["id"] for a in actors]
    beat = hint.get("beat") or {}
    named = beat.get("who")
    for who in ([named] if isinstance(named, str) else named or []):
        if who in ids:
            return next(a for a in actors if a["id"] == who)
    text = (narration or "").lower()
    spoken = sorted((text.find(i.replace("-", " ")), a) for i, a in zip(ids, actors) if i.replace("-", " ") in text)
    if spoken:
        return spoken[0][1]
    return actors[0] if actors else None


def _target(scene, action, narration, catalog, lead):
    """The prop the verb acts on: the named kind first, then any that fits the action."""
    props = scene.get("props", [])
    named = patterns.object_kind(narration, catalog)
    parts = lambda p: catalog["props"].get(p.get("kind"), {}).get("parts", [])
    height = lambda p: catalog["props"].get(p.get("kind"), {}).get("height", 999)
    held = lead.get("holding")
    if action in ("open", "close"):
        fits = [p for p in props if "lid" in parts(p) or "door" in parts(p)]
    elif action == "pick-up":
        holders = {a.get("holding") for a in scene.get("actors", [])}
        fits = [p for p in props if height(p) <= SMALL and p["id"] not in holders and not p.get("on")]
    else:
        fits = [p for p in props if p["id"] == held]
        if action == "drink":
            fits = [p for p in fits if p.get("kind") in DRINKWARE]
    fits.sort(key=lambda p: (p.get("kind") != named, abs(_x(p.get("at")) - _x(lead.get("at")))))
    return fits[0] if fits else None


def _moment(scene, word, position, narration, length):
    """When the verb is spoken: the scene's key if it is this word, else its share of the line."""
    duration = float(scene["duration"])
    key = scene.get("key") or {}
    if key.get("word", "").lower() == word.lower():
        t = float(key["t"])
    else:
        t = duration * (0.15 + 0.7 * position / max(1, len(narration)))
    return round(min(max(0.4, t), duration - length - 0.3), 2)


def act_line(scene, narration, hint, catalog):
    """Adds the line's verb to a staged scene that does not act it yet. Returns the action added, or None."""
    if not isinstance(scene, dict) or scene.get("graphic") or not scene.get("actors"):
        return None
    found = find_verb(narration)
    if not found:
        return None
    action, word, position = found
    timeline = scene.setdefault("timeline", [])
    done = next((a for a in timeline if a.get("do") in DONE[action]), None)
    if done:
        return reinforce(scene, done, action, narration, position, hint)
    lead = _lead(scene, narration, hint)
    if not lead or lead.get("pose") == "fly":
        return None
    receiver = None
    if action == "give":
        receiver = next((a for a in scene["actors"] if a["id"] != lead["id"] and not a.get("hidden")), None)
        if not receiver:
            return None
    target = _target(scene, action, narration, catalog, lead)
    if not target:
        return None
    length = LENGTH[action]
    if float(scene["duration"]) < length + 1.2:
        return None
    t = _moment(scene, word, position, narration, length)
    part = "lid" if "lid" in catalog["props"].get(target["kind"], {}).get("parts", []) else "door"
    added = []
    # Out of reach: walk to the object first, if there is time; otherwise start beside it.
    far = action in ("open", "close", "pick-up") and abs(_x(target.get("at")) - _x(lead.get("at"))) > REACH
    if far:
        if t >= 1.6:
            added.append({"t": round(t - 1.4, 2), "do": "walk-to", "who": lead["id"], "target": target["id"],
                          "duration": 1.1})
        else:
            side = -0.07 if _x(lead.get("at")) < _x(target.get("at")) else 0.07
            lead["at"] = {"x": round(min(0.95, max(0.05, _x(target.get("at")) + side)), 3), "y": 620 / 720}
    if action in ("open", "close"):
        if action == "close":
            target.setdefault("state", {})[part] = "open"
        added.append({"t": round(t - 0.3, 2), "do": "reach", "who": lead["id"], "target": f"{target['id']}.{part}",
                      "duration": 0.5})
        added.append({"t": t, "do": action, "who": f"{target['id']}.{part}", "duration": length})
        if action == "open" and RELEASE.search(narration[position:]) and \
                not any(a.get("do") == "effect" for a in timeline):
            added.append({"t": round(t + length * 0.6, 2), "do": "effect", "kind": "smoke",
                          "from": f"{target['id']}.{part}", "amount": 14})
    elif action == "pick-up":
        added.append({"t": t, "do": "pick-up", "who": lead["id"], "target": target["id"], "duration": length})
    elif action == "give":
        added.append({"t": t, "do": "give", "who": lead["id"], "to": receiver["id"], "duration": length})
    elif action == "throw":
        side = "far-right" if _x(lead.get("at")) < 0.5 else "far-left"
        added.append({"t": t, "do": "throw", "who": lead["id"], "to": side, "duration": length})
    else:
        added.append({"t": t, "do": action, "who": lead["id"], "duration": length})
    start, end = added[0]["t"] - 0.2, t + length + 0.2
    # The added action owns the lead's arms while it plays: overlapping small gestures go.
    timeline[:] = [a for a in timeline if not (a.get("who") == lead["id"] and a.get("do") in GESTURES
                                               and start <= float(a.get("t", 0)) <= end)]
    timeline.extend(added)
    timeline.sort(key=lambda a: a["t"])
    # Frame the doer with what they act on (or whom they give to) from just before the verb until it lands.
    frame = [lead["id"], receiver["id"] if receiver else target["id"]]
    shot = "medium" if receiver else "close"
    camera = scene.setdefault("camera", [{"t": 0, "shot": "medium"}])
    cut = round(max(0.0, t - 0.6), 2)
    camera[:] = [k for k in camera if not (cut - 0.4 < float(k["t"]) <= t + length + 0.3)]
    if not camera or cut < 0.5:
        camera[:] = [k for k in camera if float(k["t"]) > t + length + 0.3]
        camera.insert(0, {"t": 0, "shot": shot, "frame": frame})
    else:
        camera.append({"t": cut, "shot": shot, "frame": frame, "ease": "cut"})
    camera.sort(key=lambda k: k["t"])
    if not scene.get("key"):
        scene["key"] = {"t": t, "word": word, "pattern": None}
    return action


def reinforce(scene, done, action, narration, position, hint):
    """The staging acts the verb already; make it read. A close-up on the object alone at that moment becomes a frame
    on the doer with the object (in stills an object-only insert reads as the thing jumping in size and the person
    vanishing), and something said to pour out of what is opened is shown pouring out."""
    who = done.get("who", "")
    thing = who.split(".")[0] if action in ("open", "close") else done.get("target") or done.get("to")
    lead = _lead(scene, narration, hint)
    t = float(done.get("t", 0))
    changed = None
    if lead and thing and thing != lead["id"]:
        for key in scene.get("camera", []):
            on = str(key.get("on", "")).split(".")[0]
            if on == thing and key.get("shot") in ("close", "insert") and abs(float(key["t"]) - t) <= 1.0:
                key.pop("on", None)
                key["frame"] = [lead["id"], thing]  # same tight shot; the frame only widens it to fit both
                changed = action
    if action == "open" and RELEASE.search(narration[position:]) and not any(
            a.get("do") == "effect" and a.get("kind") in ("smoke", "torch-smoke") for a in scene["timeline"]):
        scene["timeline"].append({"t": round(t + 0.4, 2), "do": "effect", "kind": "smoke", "from": who if "." in who
                                  else f"{thing}.lid", "amount": 14})
        scene["timeline"].sort(key=lambda a: a["t"])
        changed = action
    return changed
