"""Stage celestial arrivals and departures, and open landscape beats at full scale."""

import re

from gods import DIVINE, QUADRUPEDS

VAST = {
    "mountains", "snow-path", "snowy-path", "mount-meru", "glacier-mouth", "jotunheim",
    "desert", "sandstone-pass", "sea", "sea-from-above", "sea-cliff", "fjord-shore",
    "sky", "svarga", "olympus", "asgard",
}
JOURNEY = re.compile(
    r"\b(journey\w*|travel\w*|trek\w*|climb\w*|cross\w*|walk\w*|sail\w*|wander\w*|"
    r"arriv\w*|reach\w*|approach\w*|descend\w*|ascend\w*|appear\w*|awe\w*|vast|"
    r"tower\w*|behold\w*|gaze\w*|marvel\w*|stretch\w*)\b", re.I)
VEHICLE = re.compile(r"\b(chariots?|vimanas?|rathas?)\b", re.I)
CELESTIAL = re.compile(
    r"\b(divine|celestial|heavenly|glow\w*|radiant|flying|vimanas?|hover\w*|float\w*|"
    r"hang\w* above|above the snow|in the sky|from the (?:sky|clouds|heavens))\b", re.I)
DOWN = re.compile(r"\b(descend\w*|came down|comes down|swoop\w* down|"
                  r"appear\w* (?:high |up )?(?:in|from|above) (?:the )?(?:(?:night|open) )?(?:sky|clouds|heavens?))\b", re.I)
UP = re.compile(r"\b(ascend\w*|rise\w* (?:into|toward|to)|"
                r"(?:carr(?:y|ies|ied|ying)|tak(?:e|es|ing)|took|lift\w*)[^.!?;]*?"
                r"\b(?:up(?:ward)?s?|(?:to|into|towards?) (?:the )?(?:heavens?|svarga|olympus|asgard)))\b", re.I)
DRIVER = re.compile(r"\b(driver|charioteer)\b")
CHARIOTS = {"chariot", "vimana", "ratha", "celestial-chariot"} | {
    f"{animal}-drawn-chariot" for animal in QUADRUPEDS.values()
}
VEHICLE_WORDS = re.compile(r"\b(chariots?|vimanas?|rathas?|carts?|boats?|ships?|longships?|horses?)\b", re.I)
BOARDING = re.compile(r"\b(?:in|on|from|aboard|sail\w*|rid(?:e|es|ing)|rode|driv(?:e|es|ing)|drove)\b", re.I)
CRAFT = CHARIOTS | {"cart", "boat", "longship", "saddle-horse"}
DISEMBARK = re.compile(r"\b(?:disembark\w*|dismount\w*|(?:step\w*|climb\w*|jump\w*|leap\w*|get\w*|got)\s+(?:down|off|out of)|(?:steps?|stepped|walks?|walked)\s+onto (?:the )?(?:ground|shore))\b", re.I)
CARRY = re.compile(r"\b(?:carr(?:y|ies|ied|ying)|tak(?:e|es|ing)|took|lift\w*)\b", re.I)
SLOTS = {"far-left": 120, "left": 300, "center-left": 470, "center": 640,
         "center-right": 810, "right": 980, "far-right": 1160}


def _name(actor):
    return re.escape(actor["id"].replace("-", " "))


def _named(actor, line):
    return re.search(rf"\b{_name(actor)}\b", line, re.I)


def _vehicle(scene):
    for prop in sorted(scene["props"], key=lambda p: p["kind"] != "celestial-chariot"):
        if prop["kind"] in CHARIOTS or (prop["kind"] == "icon" and VEHICLE.search(prop.get("icon", ""))):
            return prop
    if len(scene["props"]) >= 12:
        return None
    used = {thing["id"] for thing in scene["actors"] + scene["props"]}
    name = "celestial-chariot"
    suffix = 1
    while name in used:
        name = f"celestial-chariot-{suffix}"
        suffix += 1
    prop = {"id": name, "kind": "celestial-chariot", "at": "right"}
    scene["props"].append(prop)
    return prop


def _flight(scene, subject, direction, air, near):
    if any(a["who"] == subject["id"] and a["do"] in ("descend", "ascend")
           for a in scene["timeline"] if "who" in a):
        return
    subject["at"], goal = (air, near) if direction == "descend" else (near, air)
    scene["timeline"] = [a for a in scene["timeline"] if not (
        a.get("who") == subject["id"] and a["do"] in ("move", "walk-to", "run-to"))]
    scene["timeline"].insert(0, {"t": 0, "do": direction, "who": subject["id"], "to": goal,
                                 "duration": round(min(4, scene["duration"] * 0.65), 2)})


def disembarks(actor, line):
    for clause in re.split(r"[.!?;,]|\b(?:and|but|while)\b", line):
        if cue := DISEMBARK.search(clause):
            if _named(actor, clause[:cue.start()]) or re.match(r"\s*(?:he|she|they)\b", clause, re.I):
                return True
    return False


ARRIVAL = re.compile(r"\b(?:arriv\w*|appear\w*|comes?|came|lands?|descend\w*)\b", re.I)
PURPOSE = re.compile(r"\bto\s+(?:carry|take|lift|collect|fetch|pick up)\b", re.I)
WAITING = re.compile(r"\b(?:refus\w*|declin\w*|did not|does not|has not|never|not yet)\s+(?:to\s+)?"
                     r"(?:board\w*|mount\w*|ride|climb|enter|ascend)\b", re.I)
INTO = re.compile(r"\b(?:into|onto|aboard)\s+(?:the |a |his |her |their )?\s*$", re.I)
MOUNT = re.compile(r"\b(?:board\w*|mount\w*|ascend\w*)\s+(?:(?:in|on|into|onto)\s+)?"
                   r"(?:the |a |his |her |their )?\s*$", re.I)
INVITE = re.compile(r"\b(?:invit\w*|offer\w*|ask\w*|beckon\w*|summon\w*)\b", re.I)
PASSIVE_INVITE = re.compile(r"\s+(?:is|was|has been|gets?)\s+(?:invited|offered|asked|summoned)\b", re.I)


def unseat(actor, prop):
    actor.pop("on", None)
    if actor.get("pose") == "sit":
        actor["pose"] = "stand"
    if prop["kind"] == "celestial-chariot" and actor.get("scale", 1) <= prop.get("scale", 1) * 0.56:
        actor.pop("scale", None)


def _ground_passengers(scene, prop, clause):
    blocked = set()
    actors = scene["actors"]
    lead = re.split(r",|\b(?:but|while)\b", clause, maxsplit=1, flags=re.I)[0]
    purpose = PURPOSE.search(lead)
    refusal = WAITING.search(clause)
    for actor in actors:
        name = _named(actor, clause)
        if not name:
            continue
        invited = (name.start() < len(lead) and INVITE.search(lead[:name.start()])
                   or PASSIVE_INVITE.match(clause[name.end():]))
        prospective = purpose and purpose.end() <= name.start() < len(lead)
        refuses = refusal and name.end() <= refusal.start() and not clause[name.end():refusal.start()].strip()
        if prospective or invited or refuses:
            blocked.add(actor["id"])
            if actor.get("on") == prop["id"]:
                unseat(actor, prop)
    if refusal and blocked:
        companion = next((a for a in actors if _named(a, clause[refusal.end():]) and a["id"] not in blocked), None)
        if companion and not companion.get("on"):
            at = companion["at"]
            x = at["x"] if isinstance(at, dict) else SLOTS.get(at, 640) / 1280
            for actor in actors:
                if actor["id"] in blocked:
                    actor["at"] = {"x": max(0.08, x - 0.13)}
    return blocked


def matches_vehicle(kind, word):
    if word in {"chariot", "vimana", "ratha"}:
        return kind in CHARIOTS
    return kind in {"ship": {"longship", "boat"}, "horse": {"saddle-horse"}}.get(word, {word})


def vehicle_mentions(narration):
    for mention in VEHICLE_WORDS.finditer(narration):
        if mention[0].lower().rstrip("s") == "horse" and VEHICLE.search(narration):
            before = narration[:mention.start()]
            if not re.search(r"\b(?:on|mount\w*|rid\w*|rode)\s+(?:(?:a|the|his|her|their)\s+)?$", before, re.I):
                continue
        yield mention


def ensure_vehicles(scene, narration):
    """Replace vehicle icons or supply full-size props for literal vehicle mentions."""
    missing = []
    for mention in vehicle_mentions(narration):
        word = mention[0].lower().rstrip("s")
        if any(matches_vehicle(prop["kind"], word) for prop in scene["props"]):
            continue
        missing.append(word)
        kind = {"chariot": "horse-drawn-chariot", "ratha": "horse-drawn-chariot",
                "vimana": "celestial-chariot", "ship": "longship", "horse": "saddle-horse"}.get(word, word)
        clause = re.split(r"[.!?;,]", narration[:mention.start()])[-1]
        if word in {"chariot", "ratha"} and CELESTIAL.search(clause):
            kind = "celestial-chariot"
        icon = next((prop for prop in scene["props"] if prop["kind"] == "icon"
                     and re.search(rf"\b{word}s?\b", prop.get("icon", ""), re.I)), None)
        if icon is not None:
            icon.update(kind=kind, at="right")
            for field in ("icon", "float", "on"):
                icon.pop(field, None)
        else:
            used = {item["id"] for item in scene["actors"] + scene["props"]}
            pid = kind if kind not in used else next(
                f"{kind}-{n}" for n in range(1, len(used) + 2) if f"{kind}-{n}" not in used)
            scene["props"].append({"id": pid, "kind": kind, "at": "right"})
    return missing


def _mount(scene, clauses, converted=None, cast=None):
    for actor in scene["actors"]:
        if disembarks(actor, " ".join(clauses)):
            actor.pop("on", None)
    grounded = set()
    actors = [actor for actor in scene["actors"] if not actor.get("hidden")]
    vehicles = [prop for prop in scene["props"] if prop["kind"] in CRAFT]
    chariots = [prop for prop in vehicles if prop["kind"] in CHARIOTS]
    for prop in vehicles:
        kind = prop["kind"]
        blocked = set().union(*(_ground_passengers(scene, prop, clause) for clause in clauses
                                 if VEHICLE_WORDS.search(clause) or WAITING.search(clause)))
        riders = [actor for actor in actors if actor.get("on") == prop["id"]]
        drivers = []
        if kind in CHARIOTS and len(chariots) == 1:
            for actor in actors:
                if actor.get("on") not in (None, prop["id"]):
                    continue
                role = re.compile(rf"\b{_name(actor)}\s+(?:is|was|serves as)\s+(?:the|its|his|her)\s+charioteer\b", re.I)
                if any(role.search(clause) or DRIVER.search(actor["id"]) and _named(actor, clause) for clause in clauses):
                    drivers.append(actor)
        riders.extend(actor for actor in drivers if actor not in riders)
        boarding = list(drivers)
        arrives = False
        for clause in clauses:
            for mention in vehicle_mentions(clause):
                word = mention[0].lower().rstrip("s")
                matches = [item for item in vehicles if matches_vehicle(item["kind"], word)]
                if len(matches) > 1:
                    moving = {cue.get("who") for cue in scene["timeline"] if cue["do"] in {"ascend", "descend"}}
                    active = [item for item in matches if item["id"] in moving]
                    if active:
                        matches = active
                if len(matches) != 1 or matches[0] is not prop:
                    continue
                before = re.split(r",|\bbut\b", clause[:mention.start()], flags=re.I)[-1]
                tail = clause[mention.end():]
                arrives |= bool(ARRIVAL.match(tail.lstrip()))
                for actor in actors:
                    owned = re.search(rf"\b{_name(actor)}['’]s(?:\s+[\w-]+){{0,3}}\s*$", before, re.I)
                    carried = CARRY.match(tail.lstrip())
                    if owned:
                        drivers.append(actor)
                        boarding.append(actor)
                    if carried and _named(actor, re.split(r",|\band\b", tail, maxsplit=1, flags=re.I)[0]):
                        boarding.append(actor)
                # "Lifts the king into the chariot" names the passenger between the verb and the vehicle.
                into = INTO.search(before)
                lift = CARRY.search(before[:into.start()]) if into else None
                if lift:
                    from verbs import mentions
                    carried_text = before[lift.end():into.start()]
                    named = mentions(carried_text, cast or {a["id"]: {} for a in actors})
                    boarding.extend(actor for actor in actors if actor["id"] in named)
                    if named:
                        continue
                cues = list(BOARDING.finditer(before))
                if mount := MOUNT.search(before):
                    cues.append(mount)
                if cues and not re.search(r"\bturn\w* (?:his|her|their) back on\b", before, re.I):
                    cue = cues[-1]
                    subjects = [(match, actor) for actor in actors if actor.get("on") in (None, prop["id"])
                                and (match := _named(actor, before[:cue.start()]))]
                    if subjects:
                        # The closest named subject owns the boarding verb. Include subjects joined by "and".
                        last, subject = max(subjects, key=lambda entry: entry[0].start())
                        for match, actor in subjects:
                            tail = before[match.end():last.start()]
                            if actor is subject or re.fullmatch(r"\s+and\s+", tail, re.I):
                                boarding.append(actor)
                        if re.match(r"driv|drove", cue[0], re.I):
                            drivers.append(subject)
                if kind in CHARIOTS:
                    for actor in actors:
                        if actor.get("on") not in (None, prop["id"]):
                            continue
                        if DRIVER.search(actor["id"]):
                            drivers.append(actor)
                            boarding.append(actor)
                        elif re.search(rf"\b{_name(actor)}['’]s\s+charioteer\b", clause, re.I):
                            boarding.append(actor)
        boarding = [a for a in boarding if a["id"] not in blocked and not disembarks(a, " ".join(clauses))]
        drivers = [a for a in drivers if a in boarding]
        if arrives:
            for actor in riders:
                if actor not in boarding:
                    blocked.add(actor["id"])
                    unseat(actor, prop)
            riders = [actor for actor in riders if actor["id"] not in blocked]
        for actor in boarding:
            if actor not in riders:
                riders.append(actor)
        if drivers:
            driver = drivers[0]
            riders = [driver] + [actor for actor in riders if actor is not driver]
        for index, actor in enumerate(riders):
            if prop is not converted and actor not in boarding and actor.get("pose") != "fly":
                continue
            if index >= 2 and actor.get("on") != prop["id"]:
                continue
            pose = "sit" if kind == "saddle-horse" or index or len(riders) == 1 and actor.get("pose") == "sit" and actor not in boarding else "stand"
            seat(scene, actor, prop, pose)
        grounded.update(blocked)
    return grounded


def seat(scene, actor, prop, pose="stand"):
    actor.update(on=prop["id"], pose=pose)
    if prop["kind"] == "celestial-chariot":
        actor["scale"] = min(actor.get("scale", 1), prop.get("scale", 1) * 0.56)
    scene["timeline"] = [action for action in scene["timeline"] if not (
        action.get("who") == actor["id"] and (
            action["do"] in {"move", "walk-to", "run-to", "ascend", "descend", "sit", "stand-up"}
            or action["do"] == "pose" and action.get("pose") == "fly"))]


def free_vehicles(scene):
    vehicles = {p["id"] for p in scene["props"] if p["kind"] in CRAFT or
                p["kind"] == "icon" and VEHICLE.search(p.get("icon", ""))}
    for actor in scene["actors"]:
        if actor.get("holding") in vehicles:
            actor.pop("holding")
    scene["timeline"] = [a for a in scene["timeline"] if not (
        a.get("target") in vehicles and a["do"] in {"pick-up", "carry"})]


def board_named(scene, narration=None, *, cast=None):
    """Apply the same rider inference during staging and preflight."""
    return _mount(scene, re.split(r"[.!?;]+", narration or scene["narration"]), cast=cast)


def stage_chariot(scene, prop, line, *, ascent=False, hook=False):
    at = prop["at"]
    x = at["x"] if isinstance(at, dict) else SLOTS.get(at, 980) / 1280
    x = min(0.78, max(0.24, x))
    prop.update(aura=True, scale=min(1.15, max(0.8, prop.get("scale", 1))))
    air, near = {"x": x, "y": 0.39}, {"x": x, "y": 0.68}
    arrival = ARRIVAL.search(line)
    if arrival or ascent:
        _flight(scene, prop, "descend" if arrival else "ascend", air, near)
    else:
        prop["at"] = air if hook else near


def stage(scene, narration, cast, catalog, *, hook=False):
    setting = scene["setting"]
    if scene.get("graphic"):
        return
    ensure_vehicles(scene, narration)
    vast = setting["id"] in VAST
    clauses = re.split(r"[.!?;]+", narration)
    if setting.get("room") and not hook:
        _mount(scene, clauses, cast=cast)
        free_vehicles(scene)
        return
    beat = next((line for line in clauses if DOWN.search(line) or UP.search(line)), "")
    named_gods = [a for a in scene["actors"] if DIVINE.search(a["id"]) and
                  not cast.get(a["id"], {}).get("giant") and not a.get("hidden")]
    deity = next((a for a in named_gods if _named(a, beat)), None)
    generic_god = re.search(r"\b(god|goddess|deity|angel)\b", beat, re.I)
    if deity is None and generic_god:
        deity = next((a for a in scene["actors"] if _named(a, beat) and not a.get("hidden")), None)
        if deity is None and len(named_gods) == 1:
            deity = named_gods[0]
    direction = "descend" if DOWN.search(beat) else "ascend"
    vehicle_line = next((line for line in clauses if VEHICLE.search(line) and
                         (hook or DOWN.search(line) or UP.search(line) or CELESTIAL.search(line))), "")
    prop = None
    if vehicle_line and "celestial-chariot" in catalog["props"]:
        prop = _vehicle(scene)
        if prop is not None:
            prop.update(kind="celestial-chariot", aura=True)
            prop.pop("on", None)
            prop.pop("era", None)
            ascent = UP.search(PURPOSE.split(vehicle_line, maxsplit=1)[0])
            stage_chariot(scene, prop, vehicle_line, ascent=bool(ascent), hook=hook)
            riders = [a for a in scene["actors"] if a.get("on") == prop["id"]]
            driver = next((a for a in named_gods if _named(a, vehicle_line)), None)
            if driver is None:
                driver = next((a for a in scene["actors"] if DRIVER.search(a["id"])), None)
            if driver is None and not riders and len(scene["actors"]) < 6:
                used = {thing["id"] for thing in scene["actors"] + scene["props"]}
                driver_id = next((name for name in cast if DRIVER.search(name) and name not in used
                                  and not cast[name].get("creature")), None)
                if driver_id:
                    driver = {"id": driver_id, "at": prop["at"]}
                    scene["actors"].append(driver)
            if driver and driver not in riders and not driver.get("on") and not riders and not disembarks(driver, vehicle_line):
                driver["on"] = prop["id"]
                riders.append(driver)
            if carried := ascent:
                passenger = next((a for a in scene["actors"] if not a.get("on") and _named(a, carried[0])), None)
                if passenger:
                    passenger.update(on=prop["id"], pose="sit" if riders else "stand")
                    riders.append(passenger)
    elif deity and not deity.get("on"):
        at = deity["at"]
        x = at["x"] if isinstance(at, dict) else SLOTS.get(at, 640) / 1280
        deity["aura"] = True
        water = catalog["settings"].get(setting["id"], {}).get("water")
        near = {"x": x, "y": 0.72} if water else at if isinstance(at, str) else {"x": x, "y": 0.8}
        _flight(scene, deity, direction, {"x": x, "y": 0.32}, near)

    _mount(scene, clauses, prop, cast)
    free_vehicles(scene)
    if vast and (JOURNEY.search(narration) or vehicle_line):
        scene["camera"][0] = {"t": 0, "shot": "extreme-wide"}


def plot_cue(scene, action, actor, at, *, span=None, **fields):
    duration = scene["duration"]
    cue = {"do": action, "who": actor, "t": round(duration * at, 3), **fields}
    if span is not None:
        cue["duration"] = round(duration * span, 3)
    if cue not in scene["timeline"]:
        scene["timeline"].append(cue)


def plot_frame(scene, *ids, wide=False):
    staged = {a["id"] for a in scene["actors"]} | {p["id"] for p in scene["props"]}
    frame = list(dict.fromkeys(cid for cid in ids if cid in staged))
    if frame:
        scene["camera"] = [{"t": 0, "shot": "wide" if wide else "medium", "frame": frame}]


def clear_plot_motion(scene, cid):
    scene["timeline"] = [cue for cue in scene["timeline"] if cue.get("who") != cid or cue["do"] in {
        "costume", "lift-veil", "change-form", "emote", "talk-to", "reach", "look-at", "point-at", "eat",
    }]


def draft_ride(scene, kind, actors, prop_kinds, *, animal=None, cast=None):
    """Attach the narrated team to a single prop so they travel together."""
    import story

    if kind not in prop_kinds or not actors:
        return
    vehicle = next((p for p in scene["props"] if p["kind"] in CHARIOTS | {"cart"}), None)
    if not vehicle:
        vehicle = {"id": "chariot", "kind": kind, "at": "left"}
        scene["props"].append(vehicle)
    words = {word for word, rig in QUADRUPEDS.items() if rig == animal}
    animals = {cid for cid in actors if animal and (
        re.sub(r"-\d+$", "", cid) in words or story.creature_kind((cast or {}).get(cid, {})) == animal)}
    story.remove_objects(scene, animals | {p["id"] for p in scene["props"]
                         if p["id"] != vehicle["id"] and
                         (p["kind"] in CHARIOTS | {"cart"} | words or p.get("icon") in words)})
    for cid in animals:
        actors.pop(cid)
    if animals and (presence := scene.get("presence")):
        presence = scene["presence"] = dict(presence)
        for key in ("present", "falls", "moves"):
            if key in presence:
                presence[key] = [cid for cid in presence[key] if cid not in animals]
        for key in ("enters", "leaves", "transforms"):
            if key in presence:
                presence[key] = {cid: value for cid, value in presence[key].items() if cid not in animals}
        for key in ("dialogue", "facing"):
            if key in presence:
                presence[key] = [pair for pair in presence[key] if not animals.intersection(pair)]
    vehicle.update(kind=kind, at={"x": 0.30}, scale=0.9, facing="right", scripted=True)
    scene["timeline"] = [cue for cue in scene["timeline"] if cue.get("who") != vehicle["id"]]
    riders = [a for a in scene["actors"] if a.get("on") == vehicle["id"]]
    line = scene["narration"]
    from verbs import DRAFT_TEAM

    draft = DRAFT_TEAM.search(line) if animal else None
    if not riders:
        rider_text = line[:draft.start()] if draft else line.split(",")[0]
        riders = [actor for actor in scene["actors"] if _named(actor, rider_text)]
    if draft:
        companion = re.search(r"\b(?:with|alongside|accompanied by|carrying)\b[^.!?;]*", line[draft.end():], re.I)
        if companion:
            riders.extend(actor for actor in scene["actors"] if actor not in riders and _named(actor, companion[0]))
    if not riders and scene["actors"]:
        riders = scene["actors"][:1]
    for index, actor in enumerate(riders):
        actor.update(on=vehicle["id"], pose="sit" if index else "stand", facing="right")
        clear_plot_motion(scene, actor["id"])
    plot_cue(scene, "move", vehicle["id"], 0.10, span=0.80, to={"x": 0.57})
    if animal is None and kind == "horse-drawn-chariot" and "saddle-horse" in prop_kinds:
        passenger = next((a for a in actors.values() if a not in riders), None)
        if passenger:
            horse = f"{passenger['id']}-horse"
            if not any(p["id"] == horse for p in scene["props"]):
                scene["props"].append({"id": horse, "kind": "saddle-horse", "at": {"x": 0.14}, "scale": 0.8})
            passenger.update(on=horse, pose="sit")
            clear_plot_motion(scene, passenger["id"])
            plot_cue(scene, "move", horse, 0.10, span=0.80, to={"x": 0.41}, stride=1)
            riders.append(passenger)
    plot_frame(scene, vehicle["id"], *(a["id"] for a in riders), wide=True)


def plot_seat(scene, actor, prop_kinds):
    actor["pose"] = "sit"
    if actor.get("on") in {p["id"] for p in scene["props"] if p["kind"] in {"chair", "bench", "bed"}}:
        return
    actor.pop("on", None)
    if "chair" in prop_kinds and len(scene["props"]) < 30:
        seat = f"{actor['id']}-seat"
        if not any(prop["id"] == seat for prop in scene["props"]):
            scene["props"].append({"id": seat, "kind": "chair", "at": actor["at"], "scale": 0.85})
        actor["on"] = seat


def plot_objects(scene, prop_kinds, owners, actors, actor_for, subject, matches, names, bride, wardrobe, last_subject, *, loss_only=False):
    """Block a prop at its source, then move that same prop through the handoff."""
    import story
    import verbs
    from patterns import STRIKE_IMPACT

    line = scene["narration"]
    objects = dict(verbs.PLOT_OBJECTS)
    recovered = {}
    if re.search(rf"\b(?:{verbs.OBJECT_LOSS})\b", line, re.I) or any(mode == "absent" for mode, _ in owners.values()) or (
            verbs.HAND_OVER.search(line) or verbs.TAKE_OBJECT.search(line) or verbs.LAY_IN_LAP.search(line)):
        for kind in prop_kinds:
            if kind not in CRAFT | {"icon"} and kind not in objects and not any(kind == shape for shape, _ in objects.values()):
                words = re.escape(kind.replace("-", " "))
                if re.search(rf"\b{words}\b", line, re.I) or kind in owners:
                    objects[kind] = (kind, words)
        for prop in scene["props"]:
            kind = prop["kind"]
            if kind in CRAFT | {"icon"} or any(kind == shape for shape, _ in objects.values()):
                continue
            label = re.escape(prop["id"].replace("-", " "))
            shape = re.escape(kind.replace("-", " "))
            objects[prop["id"]] = (kind, shape if prop["id"] == "thing" else f"{label}|{shape}")
    for pid, (kind, words) in objects.items():
        if kind not in prop_kinds:
            continue
        mention = re.search(rf"\b(?:{words})\b", line, re.I)
        existing = [p for p in scene["props"] if p["id"] == pid or
                    (p.get("kind") == kind and (mention or pid in owners)) or
                    any(re.fullmatch(words, str(p.get(key, "")).replace("-", " "), re.I)
                        for key in ("id", "icon", "kind"))]
        mode, owner = owners.get(pid, (None, None))
        give_cue = verbs.HAND_OVER.search(line)
        implicit_gift = give_cue and mode == "hand" and subject(give_cue.start()) == owner and re.search(
            r"\bit\b", line[give_cue.end():], re.I) and sum(
                status == ("hand", owner) for status in owners.values()) == 1
        give = give_cue if mention or implicit_gift else None
        lay = verbs.LAY_IN_LAP.search(line) if mention else None
        take = verbs.TAKE_OBJECT.search(line) if mention else None
        if take and mention.start() < take.end():
            take = None

        if not mention and mode not in {"hand", "lap", "absent", "worn", "hidden"}:
            continue
        if not mention and not existing and (mode not in {"hand", "lap"} or owner not in actors):
            continue
        if not mention and mode == "hand" and kind == "cloak" and owner in actors and actors[owner].get("form"):
            story.remove_objects(scene, {p["id"] for p in existing})
            continue

        def install(at, *, scale=None):
            old = next(iter(existing), {})
            story.remove_objects(scene, {p["id"] for p in existing})
            size = old.get("scale", scale if scale is not None else 1)
            if scale is not None:
                size = max(scale, size)
            prop = {"id": pid, "kind": kind, "at": at, "scale": size, "scripted": True}
            if len(scene["props"]) >= 30:
                expendable = next((p for p in reversed(scene["props"]) if p["kind"] == "icon" and
                                   not any(a.get("holding") == p["id"] for a in actors.values())), None)
                if expendable:
                    story.remove_objects(scene, {expendable["id"]})
            scene["props"].append(prop)
            return prop

        gone = mention and (
            re.search(rf"\b(?:{verbs.OBJECT_LOSS})\s+$", line[:mention.start()], re.I) or
            re.match(rf"(?:\s+(?:is|was|had|has|been|now|lay|went))*\s+(?:{verbs.OBJECT_LOSS})\b", line[mention.end():], re.I) or
            re.search(rf"\b(?:steals?|stole|stolen)\s+(?:(?:the|his|her|their|a)\s+)?$",
                      line[:mention.start()], re.I) or
            re.match(r"stolen\b", mention[0], re.I))
        back = mention and next((cue for cue in verbs.OBJECT_BACK.finditer(line)
                                 if not verbs.hypothetical(line, cue.start()) and
                                 (re.fullmatch(r"(?:\s+(?:his|her|their|the|own|lost|stolen|missing))*\s*",
                                               line[cue.end():mention.start()], re.I) if cue.end() <= mention.start()
                                  else cue.start() >= mention.end() and
                                  re.fullmatch(r"(?:\s+(?:is|was|has|had|been|finally))*\s*",
                                                   line[mention.end():cue.start()], re.I))), None)
        if back:
            gone = False
        if gone:
            story.remove_objects(scene, {p["id"] for p in existing})
            owners[pid] = ("absent", owner)
            finder = subject(mention.start())
            bed = next((p for p in scene["props"] if p["kind"] == "bed"), None)
            if finder in actors and re.search(r"\b(?:wakes?|awakes?|finds?|found|discovers?|notices?)\b",
                                              line[:mention.start()], re.I):
                actor = actors[finder]
                clear_plot_motion(scene, finder)
                actor.update(pose="sit", at=bed["at"] if bed else actor["at"], emotion="shock")
                if bed:
                    actor["on"] = bed["id"]
                else:
                    actor.pop("on", None)
                actor["facing"] = "right"
                plot_frame(scene, finder, bed and bed["id"], wide=True)
            continue

        if loss_only:
            continue

        if back and mode == "absent":
            cid = subject(back.start()) if back.end() <= mention.start() else None
            actor = actors.get(cid)
            install(actor["at"] if actor else existing[0]["at"] if existing else "center")
            if actor:
                actor["holding"] = pid
            owners[pid] = ("hand", cid) if actor else ("ground", None)
            continue

        if mention and re.search(r"\bbursts?(?: apart)?\b|\b(?:breaks?|shatters?) apart\b", line[mention.end():], re.I):
            cid = subject(mention.start())
            if actor := actor_for(cid):
                actor.update(emotion="angry", holding=pid)
                wardrobe.setdefault(cid, set()).discard(kind)
                actor["costume"] = sorted(wardrobe[cid])
                install(actor["at"])
                actor["holding"] = pid
                effect = {"do": "effect", "t": round(scene["duration"] * 0.42, 3), "kind": "sparks", "from": pid}
                if effect not in scene["timeline"]:
                    scene["timeline"].append(effect)
                plot_cue(scene, "hide", pid, 0.43, span=0.06)
                plot_frame(scene, cid)
                owners[pid] = ("absent", None)
            continue

        delivery = mention and bride and verbs.WEDDING_DELIVERY.search(line)
        if delivery and not lay:
            giver = next((cid for cid in actors if cid != bride and
                          (cid == "giant" or re.search(r"\bgiant\b", cid))), None)
            if giver is None:
                giver = subject(mention.start())
            if giver in actors and giver != bride:
                clear_plot_motion(scene, giver)
                clear_plot_motion(scene, bride)
                receiver_x = verbs._x(actors[bride]["at"])
                side = 1 if receiver_x < 0.5 else -1
                actors[giver]["at"] = {"x": round(receiver_x + side * 0.24, 4)}
                plot_seat(scene, actors[bride], prop_kinds)
                install(actors[giver]["at"], scale=1.4)
                actors[giver].update(holding=pid, facing=bride)
                plot_cue(scene, "give", giver, 0.36, span=0.34, to=bride, lap=True)
                owners[pid] = ("lap", bride)
                plot_frame(scene, giver, bride, *[names[m[0].lower()] for m in matches], wide=True)
                continue

        if lay:
            after = [names[m[0].lower()] for m in matches if lay.start() < m.start() < lay.end()]
            receiver = next(iter(after), bride)
            if receiver is None and mention:
                receiver = next((names[m[0].lower()] for m in matches if mention.end() <= m.start() < lay.start()), None)
            giver = subject(lay.start())
            if re.match(r"(?:laid|placed|set)\b", lay[0], re.I):
                giver = owner if mode == "hand" else next((cid for cid in actors if cid != receiver and
                            not any(names[m[0].lower()] == cid for m in matches)), giver)
            if giver != receiver and actor_for(giver) and actor_for(receiver):
                clear_plot_motion(scene, giver)
                clear_plot_motion(scene, receiver)
                plot_seat(scene, actors[receiver], prop_kinds)
                install(actors[giver]["at"])
                actors[giver].update(holding=pid, facing=receiver)
                plot_cue(scene, "give", giver, 0.18, span=0.5, to=receiver, lap=True)
                owners[pid] = ("lap", receiver)
                plot_frame(scene, giver, receiver, *[names[m[0].lower()] for m in matches], wide=True)
                continue

        if give and not lay:
            giver = subject(give.start())
            recipients = [names[m[0].lower()] for m in matches if m.start() >= give.end() and names[m[0].lower()] != giver]
            receiver = next(iter(recipients), None)
            if not receiver and re.search(r"\b(?:him|her|them)\b", line[give.end():], re.I):
                others = [cid for cid in actors if cid != giver]
                receiver = last_subject if last_subject in others else next(iter(others)) if len(others) == 1 else None
            if giver != receiver and actor_for(giver) and actor_for(receiver):
                install(actors[giver]["at"])
                for cid in (giver, receiver):
                    clear_plot_motion(scene, cid)
                actors[giver].update(holding=pid, facing=receiver)
                actors[receiver]["facing"] = giver
                if kind in wardrobe.get(giver, ()):
                    wardrobe[giver].discard(kind)
                    actors[giver]["costume"] = sorted(wardrobe[giver])
                plot_cue(scene, "give", giver, 0.16, span=0.55, to=receiver)
                owners[pid] = ("hand", receiver)
                plot_frame(scene, giver, receiver)
                continue

        if (take and not verbs.ANIMAL_CHANGE.search(line, take.start(), mention.end())
                and (cid := subject(take.start())) and (actor := actor_for(cid))):
            clear_plot_motion(scene, cid)
            prop = install(actor["at"], scale=1.4 if kind == "hammer" else None)
            from_lap = re.search(r"\bfrom\b[^.!?]*?\blap\b", line[mention.end():], re.I)
            source = owner if owner in actors else bride or cid
            if from_lap or mode == "lap":
                for other in actors.values():
                    if other.get("holding") == pid:
                        other.pop("holding")
                prop["lap"] = source
                plot_seat(scene, actors[source], prop_kinds)
            elif mode == "hand" and owner in actors and owner != cid:
                actors[owner]["holding"] = pid
            elif existing and not existing[0].get("scripted"):
                prop["at"] = existing[0]["at"]
                if existing[0].get("on") in {p["id"] for p in scene["props"]}:
                    prop["on"] = existing[0]["on"]
            plot_cue(scene, "pick-up", cid, 0.08, span=0.23, target=pid)
            if (owner == cid or
                    re.search(r"\b(?:his|her|their) (?:own )?$", line[take.end():mention.start()], re.I)):
                recovered[cid] = 0.31
            owners[pid] = ("hand", cid)
            if strike := verbs.STRIKE_DOWN.search(line):
                victim = next((names[m[0].lower()] for m in matches if m.start() >= strike.end()), None)
                if victim != cid and actor_for(victim):
                    victims = {victim}
                    if re.search(r"\bevery\b", line[strike.end():], re.I):
                        victims.update((scene.get("presence") or {}).get("falls", ()))
                    victims.intersection_update(actors)
                    scene["timeline"] = [cue for cue in scene["timeline"] if not (
                        cue.get("who") in victims | {cid} and cue["do"] in
                        {"strike", "fall-down", "knock-back", "stand-up"} or
                        cue["do"] == "flash" or cue["do"] == "effect" and
                        cue.get("from", "").split(".")[0] in victims | {cid})]
                    for other in victims:
                        clear_plot_motion(scene, other)
                        actors[other].update(facing=cid, pose="stand", hidden=False)
                    actor["facing"] = victim
                    if prop.get("lap") == cid:
                        plot_cue(scene, "stand-up", cid, 0.28, span=0.13)
                    plot_cue(scene, "walk-to", cid, 0.40, span=0.13, target=victim)
                    if prop.get("lap") == cid:
                        plot_cue(scene, "hold-up", cid, 0.40, span=0.14)
                    plot_cue(scene, "strike", cid, 0.54, span=0.23)
                    impact = 0.54 + 0.23 * STRIKE_IMPACT
                    for other in sorted(victims):
                        plot_cue(scene, "knock-back", other, impact, span=0.29)
                    effect = {"do": "effect", "kind": "shockwave", "from": victim,
                              "t": round(scene["duration"] * impact, 3)}
                    if effect not in scene["timeline"]:
                        scene["timeline"].append(effect)
                    plot_frame(scene, cid, *sorted(victims), wide=True)
            else:
                plot_frame(scene, cid, source)
            continue

        if mention and re.search(r"\bhides?\b", line, re.I):
            owners[pid] = ("hidden", None)
            story.remove_objects(scene, {p["id"] for p in existing})
        elif kind in ("necklace", "cloak") and any(kind in wardrobe.get(cid, ()) for cid in actors) and (
                mode == "worn" or not mention):
            story.remove_objects(scene, {p["id"] for p in existing})
        elif mode in {"hand", "lap"} and owner in actors:
            actor = actors[owner]
            prop = install(actor["at"])
            if mode == "lap":
                prop["lap"] = owner
                actor["pose"] = "sit"
            else:
                actor["holding"] = pid
                if mention and re.search(r"\b(?:recovered|ride home|rides home)\b", line, re.I):
                    plot_cue(scene, "hold-up", owner, 0.24, span=0.25)
        elif mode in {"absent", "hidden", "worn"}:
            story.remove_objects(scene, {p["id"] for p in existing})
        elif mention and existing:
            old = existing[0]
            install(old["at"])
    return recovered
