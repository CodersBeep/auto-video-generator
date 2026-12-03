"""Stage celestial arrivals and departures, and open landscape beats at full scale."""

import re

from gods import DIVINE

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
    r"\b(divine|celestial|heavenly|glow\w*|flying|vimanas?|hover\w*|float\w*|"
    r"hang\w* above|above the snow|in the sky|from the (?:sky|clouds|heavens))\b", re.I)
DOWN = re.compile(r"\b(descend\w*|came down|comes down|swoop\w* down|"
                  r"appear\w* (?:high |up )?(?:in|from|above) (?:the )?(?:(?:night|open) )?(?:sky|clouds|heavens?))\b", re.I)
UP = re.compile(r"\b(ascend\w*|rise\w* (?:into|toward|to)|"
                r"(?:carr(?:y|ies|ied|ying)|tak(?:e|es|ing)|took|lift\w*)[^.!?;]*?"
                r"\b(?:up(?:ward)?s?|(?:to|into|towards?) (?:the )?(?:heavens?|svarga|olympus|asgard)))\b", re.I)
DRIVER = re.compile(r"\b(driver|charioteer)\b")
CHARIOTS = {"chariot", "horse-drawn-chariot", "vimana", "ratha", "celestial-chariot"}
VEHICLE_WORDS = re.compile(r"\b(chariots?|vimanas?|rathas?|carts?|boats?|ships?|longships?)\b", re.I)
BOARDING = re.compile(r"\b(?:in|on|from|aboard|rid(?:e|es|ing)|rode|driv(?:e|es|ing)|drove)\b", re.I)
CRAFT = CHARIOTS | {"cart", "boat", "longship"}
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


def _mount(scene, clauses, converted=None):
    for actor in scene["actors"]:
        if disembarks(actor, " ".join(clauses)):
            actor.pop("on", None)
    actors = [actor for actor in scene["actors"] if not actor.get("hidden")]
    vehicles = [prop for prop in scene["props"] if prop["kind"] in CRAFT]
    chariots = [prop for prop in vehicles if prop["kind"] in CHARIOTS]
    for prop in vehicles:
        kind = prop["kind"]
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
        for clause in clauses:
            for mention in VEHICLE_WORDS.finditer(clause):
                word = mention[0].lower().rstrip("s")
                matches = (chariots
                           if word in {"chariot", "vimana", "ratha"} else
                           [item for item in vehicles if item["kind"] == word or word == "ship" and item["kind"] in {"longship", "boat"}])
                if len(matches) != 1 or matches[0] is not prop:
                    continue
                before = re.split(r",|\bbut\b", clause[:mention.start()], flags=re.I)[-1]
                tail = clause[mention.end():]
                for actor in actors:
                    owned = re.search(rf"\b{_name(actor)}['’]s(?:\s+[\w-]+){{0,3}}\s*$", before, re.I)
                    carried = CARRY.match(tail.lstrip())
                    if owned:
                        drivers.append(actor)
                        boarding.append(actor)
                    if carried and _named(actor, re.split(r",|\band\b", tail, maxsplit=1, flags=re.I)[0]):
                        boarding.append(actor)
                cues = list(BOARDING.finditer(before))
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
        boarding = [a for a in boarding if not disembarks(a, " ".join(clauses))]
        drivers = [a for a in drivers if a in boarding]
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
            pose = "sit" if index or len(riders) == 1 and actor.get("pose") == "sit" and actor not in boarding else "stand"
            seat(scene, actor, prop, pose)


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


def board_named(scene, narration=None):
    """Apply the same rider inference during staging and preflight."""
    _mount(scene, re.split(r"[.!?;]+", narration or scene["narration"]))


def stage(scene, narration, cast, catalog, *, hook=False):
    setting = scene["setting"]
    if scene.get("graphic"):
        return
    vast = setting["id"] in VAST
    clauses = re.split(r"[.!?;]+", narration)
    if setting.get("room") and not hook:
        _mount(scene, clauses)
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
            at = prop["at"]
            x = at["x"] if isinstance(at, dict) else SLOTS.get(at, 980) / 1280
            x = min(0.78, max(0.24, x))
            prop["scale"] = min(1.15, max(0.8, prop.get("scale", 1)))
            air, near = {"x": x, "y": 0.39}, {"x": x, "y": 0.68}
            if DOWN.search(vehicle_line) or UP.search(vehicle_line):
                direction = "descend" if DOWN.search(vehicle_line) else "ascend"
                _flight(scene, prop, direction, air, near)
            else:
                prop["at"] = air if hook else near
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
            if carried := UP.search(vehicle_line):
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

    _mount(scene, clauses, prop)
    free_vehicles(scene)
    if vast and (JOURNEY.search(narration) or vehicle_line):
        scene["camera"][0] = {"t": 0, "shot": "extreme-wide"}
