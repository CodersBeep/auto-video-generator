"""Resolve physical myth actions from narration against the staged cast."""
import re

import gods
from posture import ANIMAL_RIGS
import story
import verbs

ORBIT = re.compile(r"\b(?:circumambulat\w*|pradakshina|walk\w*\s+(?:slowly\s+)?around|circl(?:es?|ed|ing)|(?:another|full) circle(?: around)?)\b", re.I)
WORLD = re.compile(r"\b(?:circl\w*\s+(?:around )?(?:the|our) world|(?:rac\w*|travel\w*|journey\w*|sail\w*|fl\w*|rid\w*|rode|walk\w*)\s+(?:all the way )?(?:across|around|round) (?:the|our) world)\b", re.I)
RIDE = re.compile(r"\b(?:mounts|mounted|mounting|rides?|riding|rode|astride|(?:flies|flew|flying|streaks? past|races?)\s+on)\b", re.I)
MOTION = {"move", "walk-to", "run-to", "jump", "fly", "ascend", "descend", "climb", "hide", "pose", "stand-up", "sit"}
COMPANION_ACTION = re.compile(
    r"\s*[,–—]?\s*(?:scurr\w*|stumbl\w*|runs?|trots?|flies|flaps?|limps?|pads?|waits?|watches?)\b", re.I)
AIRBORNE = {"peacock", "pegasus", "garuda-mount", "celestial-chariot", "swan", "eagle", "owl"}
MOUNTS = {
    "kartikeya": ("peacock",), "skanda": ("peacock",), "murugan": ("peacock",),
    "bellerophon": ("pegasus",), "poseidon": ("saddle-horse",),
}


def subject(line, cue, cast, actors, previous=None):
    before = re.split(r"[.!?;]|\bwhile\b", line[:cue.start()], flags=re.I)[-1]
    named = verbs.mentions(before, cast)
    if named:
        return named[-1]
    if previous in actors:
        return previous
    standing = [cid for cid, a in actors.items() if a.get("pose") not in {"sit", "sit-ground", "kneel"}]
    return standing[0] if len(standing) == 1 else None


def hook_cast(scenes, cast):
    """Resolve named subjects and unique rig descriptors in the spoken opening."""
    spoken = [s for s in scenes if not any(s.get(k) for k in ("card", "graphic", "replay"))]
    for scene in spoken[:2]:
        line = scene["narration"]
        presence = scene.get("presence")
        named = verbs.mentions(line, cast)
        subjects = [cid for cid in named if presence is None or cid in presence.get("present", [])]
        for descriptor in re.findall(r"\b([a-z]+)[ -]headed\b", line, re.I):
            matches = [cid for cid, look in cast.items() if look.get("head") == descriptor.lower()
                       and not look.get("extra") and not look.get("creature")
                       and not scene.get("looks", {}).get(cid, {}).get("disguised")]
            if len(matches) == 1 and matches[0] not in subjects:
                subjects.append(matches[0])
        actors = {a["id"]: a for a in scene["actors"]}
        for cid in subjects[:5]:
            if cast[cid].get("creature"):
                continue
            if cid not in actors:
                verbs.cast_line(scene, line, cast, [cid], limit=6)
                actors.update((a["id"], a) for a in scene["actors"])
            if cid in actors:
                actors[cid].pop("hidden", None)
                actors[cid].pop("entry", None)
                if "presence" in scene and cid not in scene["presence"]["present"]:
                    scene["presence"]["present"].append(cid)


def stage(scenes, cast, catalog):
    hook_cast(scenes, cast)
    previous_orbit = None
    riding = {}
    meditating = set()
    awakened = set()
    for scene in scenes:
        if any(scene.get(k) for k in ("card", "graphic", "replay")):
            continue
        line = scene["narration"]
        actors = {a["id"]: a for a in scene["actors"]}
        cues = scene["timeline"]
        held = {pid for a in actors.values() for pid in [a.get("holding"), *a.get("extra_holding", [])]}
        used = {cue.get(k) for cue in cues for k in ("target", "on")}
        story.remove_objects(scene, {p["id"] for p in scene["props"]
            if (p["kind"] == "signpost" and not re.search(r"\b(?:signpost|sign|marker)\b", line, re.I))
            or (p.get("scripted") and p["id"] not in held | used
                and any(p["id"].startswith(cid + "-") for cid in actors))})
        cues = scene["timeline"]
        # Resting eyes persist across held shots until the narration opens them.
        for cid, a in actors.items():
            a.pop("meditating", None)
            if a.get("pose") not in {"sit", "sit-ground", "kneel"}:
                meditating.discard(cid)
                continue
            named = verbs.mentions(line, cast)
            if (re.search(r"\bmeditat\w*\b", line, re.I) and (cid in named or len(actors) == 1)
                    or a.get("pose") == "sit-ground" and cid not in meditating
                    and re.search(r"\bmeditation\b", cast[cid].get("role", ""))
                    and not any(cue.get("who") == cid and cue["do"] == "wake" for cue in cues)
                    and cid not in awakened):
                meditating.add(cid)
            if cid in named and re.search(r"\bopens? (?:his |her |their )?eyes\b", line, re.I):
                if cid in meditating:
                    a["meditating"] = True
                    if not any(cue.get("who") == cid and cue["do"] == "wake" for cue in cues):
                        cues.append({"t": round(scene["duration"] * 0.25, 3), "do": "wake", "who": cid})
                meditating.discard(cid)
                awakened.add(cid)
            elif cid in meditating:
                a["meditating"] = True
        resting_items = {a["holding"] for a in actors.values() if a.get("holding") and a.get("meditating")
                         and any(p["id"] == a["holding"] and (p.get("scripted")
                                     or p["id"] == f'{a["id"]}-{p["kind"]}')
                                 and p["kind"] in {"staff", "trident", "trishul"}
                                 and not gods.item_named(p["kind"], line) for p in scene["props"])}
        story.remove_objects(scene, resting_items)
        cues = scene["timeline"]
        for cue in cues:
            if cue["do"] != "give":
                continue
            giver = actors.get(cue["who"], {})
            receiver = actors.get(cue["to"], {})
            item = next((p for p in scene["props"] if p["id"] == giver.get("holding")), None)
            if item and item.get("kind") == "icon" and item.get("icon") in {"fruit", "golden fruit", "golden apple"}:
                item.update(kind="apple", scale=1.6)
                item.pop("icon", None)
                old = receiver.pop("holding", None)
                if old and any(p["id"] == old and p.get("scripted") for p in scene["props"]):
                    story.remove_objects(scene, {old})
        separate_seats(scene, actors)
        cues = scene["timeline"]
        gods.stage_halos(scene, line, cast)
        scene["timeline"] = cues = [cue for cue in cues
            if not (cue["do"] == "effect" and cue.get("kind") in {"rays", "glow"}
                    and isinstance(cue.get("from"), str) and cue["from"] in actors
                    and not actors[cue["from"]].get("aura"))]
        if step := re.search(r"\bsteps? forward\b", line, re.I):
            walker = subject(line, step, cast, actors)
            if (walker in actors and actors[walker].get("pose") == "stand"
                    and not any(c.get("who") == walker and c["do"] in MOTION for c in cues)):
                start = actors[walker]["at"]
                if isinstance(start, dict) and "y" not in start and 0.15 <= start["x"] <= 0.85:
                    delta = -0.07 if actors[walker].get("facing") == "left" else 0.07
                    cues.append({"t": round(scene["duration"] * 0.25, 3), "do": "move", "who": walker,
                                 "to": {"x": round(start["x"] + delta, 3)}, "duration": 0.9})

        previous_orbit = stage_orbit(scene, cast, previous_orbit) or previous_orbit
        ride = RIDE.search(line)
        cid = subject(line, ride, cast, actors) if ride else None
        if cid not in actors and len(actors) == 1 and WORLD.search(line):
            cid = next(iter(actors))
            if cid not in riding:
                cid = None
        if cid in actors and (not ride or not verbs.hypothetical(line, ride.start())):
            actor = actors[cid]
            look = cast[cid]
            identity = look.get("iconography") or cid
            known = (*gods.ICONOGRAPHY.get(identity, {}).get("companions", ()), *MOUNTS.get(identity, ()))
            allowed = {kind for kind, spec in catalog.items() if spec.get("carriesRiders")}
            after = line[ride.end():].split(",")[0] if ride else ""
            named_mounts = [kind for kind in sorted(allowed, key=len, reverse=True)
                            if any(re.search(rf"\b{re.escape(alias)}\b", after, re.I)
                                   for alias in (*gods.ICONIC_CREATURES.get(kind, ()), kind.replace("-", " ")))]
            candidates = [kind for kind in known if kind in allowed]
            kind = next(iter(named_mounts or candidates), riding.get(cid))
            if kind in allowed:
                place_rider(scene, actor, kind, bool(ride and ride[0].lower().startswith("mount")),
                            bool(re.search(r"\bstreaks? past\b", line, re.I)))
                riding[cid] = kind
        stage_companions(scene, cast, catalog)
        for cue in scene["timeline"]:
            if cue["do"] == "wake" and cue.get("who") in actors:
                meditating.discard(cue["who"])
        scene["timeline"].sort(key=lambda a: a["t"])


def stage_orbit(scene, cast, previous=None):
    """Install the animator's native orbit around visible, stationary targets."""
    line = scene["narration"]
    cue = next((cue for cue in ORBIT.finditer(line) if not verbs.hypothetical(line, cue.start())
                or re.search(r"\bbegins? to\s*$", line[:cue.start()], re.I)), None)
    if not cue or WORLD.search(line):
        return None
    actors = {actor["id"]: actor for actor in scene["actors"] if not actor.get("hidden")}
    remainder = line[cue.end():]
    preceding = line[:cue.start()]
    bow = re.search(r"\bbows?\b", preceding, re.I)
    named = verbs.mentions(preceding[:bow.start()], cast) if bow else []
    cid = named[-1] if named else subject(line, cue, cast, actors, previous[0] if previous else None)
    if cid not in actors:
        return None
    targets = [name for name in verbs.mentions(remainder, cast) if name in actors and name != cid]
    if not targets and bow:
        targets = [name for name in verbs.mentions(preceding[bow.end():], cast) if name in actors and name != cid]
    if not targets and previous and previous[0] == cid:
        targets = [name for name in previous[1] if name in actors]
    if not targets and re.search(r"\b(?:them|him|her|parents?|mother|father|couple)\b", remainder, re.I):
        targets = [name for name, actor in actors.items()
                   if name != cid and actor.get("pose") in {"sit", "sit-ground", "kneel"}]
    if not targets:
        return None
    for name in [cid, *targets]:
        actors[name].pop("entry", None)
    actors[cid].update(pose="stand")
    actors[cid].pop("on", None)
    if bow and re.search(r"\bseated\b", preceding, re.I):
        for name in targets:
            if not actors[name].get("on"):
                actors[name]["pose"] = "sit-ground"
    scene["allow_crossing"] = True
    scene["camera"] = [{"t": 0, "shot": "establishing"}]
    scene["timeline"] = [action for action in scene["timeline"] if not (
        action.get("who") in {cid, *targets} and action["do"] in MOTION | {"orbit"})]
    duration = scene["duration"]
    start = round(min(0.85, duration * 0.18), 3) if bow else 0
    if bow and not any(action["do"] == "bow" and action.get("who") == cid and action["t"] < start
                       for action in scene["timeline"]):
        scene["timeline"].append({"t": 0, "do": "bow", "who": cid, "duration": start})
    scene["timeline"].append({"t": start, "do": "orbit", "who": cid, "around": targets,
                              "duration": round(max(0.01, duration - start - 0.1), 3)})
    scene["timeline"].sort(key=lambda action: action["t"])
    return cid, targets


def stage_companions(scene, cast, catalog):
    """Give a narrated companion a visible prop or frame its existing animal rig."""
    line = scene["narration"]
    visible = {actor["id"]: actor for actor in scene["actors"] if not actor.get("hidden")}
    named = verbs.mentions(line, cast)
    for cid in named:
        look = cast[cid]
        if cid not in visible or look.get("rig") not in ANIMAL_RIGS:
            continue
        labels = [cid.replace("-", " "), look.get("name", "")]
        for label in filter(None, labels):
            if re.search(rf"\b{re.escape(label)}\b{COMPANION_ACTION.pattern}", line, re.I):
                scene["camera"] = [{"t": 0, "shot": "close", "on": cid, "follow": True}]
                break
    creatures = {kind: list(aliases) for kind, aliases in gods.ICONIC_CREATURES.items()
                 if kind in catalog and kind not in {"bifrost", "goat-drawn-chariot", "cat-drawn-chariot"}}
    for cid, look in cast.items():
        if look.get("creature") in creatures:
            creatures[look["creature"]].append(cid.replace("-", " "))
    for kind, aliases in creatures.items():
        names = "|".join(re.escape(alias) for alias in sorted(set(aliases), key=len, reverse=True))
        cue = re.search(rf"\b(?:{names})\b", line, re.I)
        if not cue or verbs.hypothetical(line, cue.start()):
            continue
        prop = next((p for p in scene["props"] if p["kind"] == kind), None)
        if not prop and any(cid in visible and cast[cid].get("rig") in ANIMAL_RIGS
                            and cid.replace("-", " ") in aliases for cid in named):
            continue
        if not prop:
            if len(scene["props"]) >= 30:
                occupied = {actor.get(key) for actor in visible.values() for key in ("on", "holding")}
                expendable = next((p["id"] for p in reversed(scene["props"])
                                   if p["kind"] not in creatures and p["id"] not in occupied), None)
                if expendable is None:
                    continue
                story.remove_objects(scene, {expendable})
            name = next((cid for cid in named if cast[cid].get("creature") == kind), f"companion-{kind}")
            prop = {"id": name, "kind": kind, "at": {"x": 0.36}}
            scene["props"].append(prop)
        prop["scale"] = max(prop.get("scale", 1), 4 if kind == "mouse" else 1.25)
        action_cue = COMPANION_ACTION.match(line[cue.end():])
        if action_cue and not any(actor.get("on") == prop["id"] for actor in visible.values()):
            if (not re.search(r"\b(?:waits|watches)\b", action_cue[0], re.I)
                    and not any(action.get("who") == prop["id"] and action["do"] in MOTION
                                for action in scene["timeline"])):
                prop["at"] = {"x": 0.32}
                scene["timeline"].append({"t": 0, "do": "move", "who": prop["id"], "to": {"x": 0.64},
                                          "duration": round(max(0.1, scene["duration"] * 0.7), 3),
                                          **({"path": "bounce", "height": 0.025}
                                             if re.search(r"\bstumbl\w*\b", line[cue.end():], re.I) else {})})
            scene["camera"] = [{"t": 0, "shot": "close", "on": prop["id"], "follow": True}]


def separate_seats(scene, actors):
    """Move a portable seat when it was staged directly on another resting figure."""
    slots = dict(zip(("far-left", "left", "center-left", "center", "center-right", "right", "far-right"),
                     (0.094, 0.234, 0.367, 0.5, 0.633, 0.766, 0.906)))

    def x(at):
        return at.get("x", 0.5) if isinstance(at, dict) else slots.get(at, 0.5)

    props = {p["id"]: p for p in scene["props"]}
    floor = [x(a["at"]) for a in actors.values() if a.get("pose") in {"sit-ground", "kneel"} and not a.get("on")]
    for actor in actors.values():
        seat = props.get(actor.get("on"))
        if actor.get("pose") != "sit" or not seat:
            continue
        if seat["kind"].endswith("cushion"):
            actor["pose"] = "sit-ground"
        if not (seat["kind"] in {"rock", "log"} or seat["kind"].startswith("rest-")):
            continue
        position = x(seat["at"])
        if not any(abs(position - other) < 0.09 for other in floor):
            continue
        choices = [v for v in (position - 0.18, position + 0.18) if 0.09 <= v <= 0.91]
        if choices:
            position = max(choices, key=lambda v: min(abs(v - other) for other in floor))
            actor["at"] = seat["at"] = {"x": round(position, 4)}


def place_rider(scene, actor, kind, boarding, streak):
    cid = actor["id"]
    props = scene["props"]
    mount = next((p for p in props if p["kind"] == kind and p["id"] == actor.get("on")), None)
    mount = mount or next((p for p in props if p["kind"] == kind), None)
    airborne = kind in AIRBORNE
    if not mount:
        mount = {"kind": kind, "id": f"{cid}-mount"}
        props.append(mount)
    start = {"x": 0.18, "y": 0.57} if scene["setting"]["id"] == "sky" else {"x": 0.24 if boarding else 0.16}
    mount.update(at=start, scale=max(mount.get("scale", 1), {"mouse": 4, "peacock": 2, "swan": 2.5, "eagle": 2.5, "owl": 2.5}.get(kind, 1.15)),
                 facing="right", scripted=True)
    actor.update(at=start, facing="right")
    duration = scene["duration"]
    start_travel = round(min(1.55, duration * 0.28), 3) if boarding else 0
    actor.pop("entry", None)
    actor.pop("hidden", None)
    if boarding:
        actor.update(at={"x": 0.13}, pose="stand")
        actor.pop("on", None)
    else:
        actor.update(on=mount["id"], pose="sit", scale=min(actor.get("scale", 1), mount["scale"] * (0.14 if kind == "mouse" else 0.48)))
    scene["timeline"] = [cue for cue in scene["timeline"]
                         if cue.get("who") not in {cid, mount["id"]} or cue["do"] not in MOTION | {"mount"}]
    if boarding:
        scene["timeline"].append({"t": 0, "do": "mount", "who": cid, "target": mount["id"], "duration": start_travel})
    dest = {"x": 0.89 if streak else 0.67 if len(scene["actors"]) > 1 else 0.83}
    if airborne:
        dest["y"] = 0.34 if streak else 0.39 if len(scene["actors"]) == 1 else 0.47
    travel_time = max(0.1, duration - start_travel - 0.12)
    if streak:
        travel_time = min(2.8, travel_time)
    scene["timeline"].append({"t": start_travel, "do": "fly" if airborne else "move", "who": mount["id"],
                              "to": dest, "duration": round(travel_time, 3),
                              "path": "line", "ease": "inOut"})
    scene["camera"] = [{"t": 0, "shot": "establishing"}]
