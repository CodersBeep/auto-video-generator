"""Resting posture in the world plan and across staged narration lines."""

import copy
import re

import story
import verbs


SUPPORTS = {
    "stand": ("none",),
    "sit": ("throne", "bench", "stool", "rock", "log"),
    "sit-ground": ("ground", "cushion"),
    "kneel": ("ground", "cushion"),
    "lie": ("ground", "bed"),
}
ANIMAL_RIGS = {"tortoise", "dog", "wolf", "raven", "wyvern", "griffin", "giant-spider",
               "goat", "ram", "sheep", "ox", "horse", "deer", "boar"}
SEATS = {"throne", "bench", "stool", "cushion", "bed", "rock", "log"}
TRAVEL = {"walk-to", "run-to", "move", "climb", "push", "fly", "ascend", "descend"}
UP = (r"gets? up|got up|gets? to (?:his|her|their) feet|stand(?:s|ing)? up|stood up|"
      r"(?:stand|stands|stood)(?! [a-z]+ing)|ris(?:e|es)\b(?! from the dead)|rose\b|"
      r"receiv(?:e|es|ed)\b.*\bstanding")
WAKE = r"wak(?:es?|ing|ened)|woke(?:n)?|awakes?|awoke"
BATTLE = r"argu(?:es?|ed|ment)|confront\w*|fight\w*|battle\w*|attack\w*|kill(?:s|ed|ing)?|strikes?\b"
CHECKED = {"feast", "court", "sage", "sleep"}
SAGE_WORDS = r"meditat\w*|teach(?:es|ing)?|taught|ashram|(?:the|a) sage"
SAGE_PURPOSE = r"taught|lesson|teaches|teaching"
PROMPT = (
    "\nSupply sequence.postures mapping every initial cast ID to {pose, on}. "
    "In presence.postures supply the same mapping for any entrances or changes, keyed by present cast IDs. "
    "Use stand/none, sit/throne|bench|stool|rock|log, sit-ground/ground|cushion (cross-legged), "
    "kneel/ground|cushion, or lie/ground|bed. Carry a rest through dialogue and continued shots. "
    "Diners sit at the feast table and servants stand. A ruler sits on the throne, courtiers stand, "
    "and a supplicant kneels. Sages, teachers and meditators sit cross-legged. Sleep, waking, and "
    "rest start lying on a bed indoors or the ground outdoors. At a campfire or journey stop, sit on a "
    "log, rock, or the ground. Prisoners, prayer, begging and vows suggest kneeling. The sick, wounded "
    "and dying lie down. Arguments, confrontations and battles call for standing. Travel follows the "
    "vehicle or mount. Make an actor rise before walking, fighting or receiving someone standing. "
    "Plan the opening posture on the line when an actor wakes or rises from rest.\n"
)


def validate(value, present, field):
    if not isinstance(value, dict):
        raise ValueError(f"{field} must map present cast IDs to objects with pose and on")
    allowed = ", ".join(cid for cid in present if isinstance(cid, str)) or "none"
    for cid, rest in value.items():
        if cid not in present:
            raise ValueError(f"{field}[{cid!r}] is for cast not on screen; allowed: {allowed}")
        label = f"{field}[{cid!r}]"
        if not isinstance(rest, dict) or set(rest) != {"pose", "on"}:
            raise ValueError(f"{label} must contain exactly pose and on")
        pose, support = rest["pose"], rest["on"]
        if not isinstance(pose, str) or pose not in SUPPORTS:
            raise ValueError(f"{label}.pose is {pose!r}; use {', '.join(SUPPORTS)}")
        if support not in SUPPORTS[pose]:
            raise ValueError(f"{label}.on is {support!r}; {pose} requires {' or '.join(SUPPORTS[pose])}")
    return value


def is_seat(prop_id):
    return bool(prop_id and prop_id.startswith("rest-seat-"))


def event(text, pattern):
    return [m for m in re.finditer(rf"\b(?:{pattern})\b", text, re.I)
            if not verbs.hypothetical(text, m.start())]


def context(scene, prior=None):
    setting = scene["setting"]
    place, room = setting["id"], setting.get("room")
    text = re.sub(r'“[^”]*”|"[^"]*"|\b(?:has|had|have) not slept\b', " ", scene["narration"], flags=re.I)
    purpose = scene.get("sequence", {}).get("purpose", "")
    if event(text, r"campfires?|around the fire|makes? camp|rest(?:s|ed|ing)? (?:on (?:the|their) (?:journey|road)|beside|by the fire)"):
        return "camp"
    if event(text, WAKE + r"|sleeping|sleeps?|asleep|lay(?:s)? (?:down|in bed|on the ground|still)|"
             r"lies? (?:down|in bed|on the ground|still)|(?:settles?|stops?) to rest|rests?(?=\s*(?:[.,;!]|$))|rests? (?:in bed|for the night)"):
        return "sleep"
    if event(text, r"feasts?|banquets?|dined?|dines|dining|meals?|(?:eats?|ate)\b.{0,55}\b(?:drinks?|drank|salmon)|"
             r"(?:at|around) (?:the|a) table") or room == "feast-hall":
        return "feast"
    if (event(text, r"(?:holds?|held) court|royal audience|throne room|supplicants?|courtiers?")
            or room == "throne" and not event(text, r"gate|door|threshold")):
        return "court"
    if event(text, SAGE_WORDS) or place == "ashram" or event(purpose, SAGE_PURPOSE):
        return "sage"
    if prior:
        return prior if prior != "sleep" else None
    if setting.get("time") == "night" and (
            room == "bedchamber" or event(text, r"night (?:falls|fell)|turns? in for the night")):
        return "sleep"
    if event(purpose, r"feast|banquet|meal") and room != "bedchamber":
        return "feast"
    return None


def subjects(scene, text, pattern):
    return {actor["id"] for match in event(text, pattern)
            if (actor := verbs._subject(scene, text, match.start()) or
                next((a for a in scene["actors"] if not a.get("hidden")), None))}


def fallback(scene, cast, category, indoors, text, tradition):
    """Infer a starting rest from roles and the current physical situation."""
    sleepers = subjects(scene, text, WAKE + r"|sleep\w*|asleep|lay\b|lies? down|rests?")
    wounded = subjects(scene, text, r"(?:is|was|lies?) (?:sick|wounded|dying)|"
                       r"wounded|dying|falls? ill|bleeds?")
    kneeling = subjects(scene, text, r"pray\w*|beg(?:s|ged|ging)?|vows?|kneel\w*|knelt")
    rests = {}
    for actor in scene["actors"]:
        cid = actor["id"]
        look = cast.get(cid, {})
        role = f"{cid.replace('-', ' ')} {look.get('role', '')}".lower()
        ruler = re.search(r"\b(?:king|queen|ruler|emperor|chief|monarch)\b", role)
        servant = re.search(r"\b(?:servant|attendant|cupbearer|server)\b", role)
        if cid in wounded or (category == "sleep" and (cid in sleepers or not sleepers)):
            rests[cid] = ("lie", "bed" if indoors else "ground")
        elif cid in kneeling or re.search(r"\b(?:prisoner|captive|supplicant|petitioner)\b", role):
            rests[cid] = ("kneel", "ground")
        elif category == "feast" and not servant:
            rests[cid] = ("sit", "throne" if ruler else "stool" if tradition == "Greek" else "bench")
        elif category == "court":
            rests[cid] = ("sit", "throne") if ruler else ("stand", "none")
        elif category == "sage" or (re.search(r"\b(?:sage|hermit|rishi)\b", role)
                                    and not category):
            rests[cid] = ("sit-ground", "cushion" if tradition == "Indian" and indoors else "ground")
        elif category == "camp":
            if event(text, r"(?:on|atop) (?:a|the) (?:rock|boulder)"):
                rests[cid] = ("sit", "rock")
            elif event(text, r"on the ground"):
                rests[cid] = ("sit-ground", "ground")
            else:
                rests[cid] = ("sit", "log")
    return rests


def stage(scene, cast, hint, prior, category, indoors, tradition, *, repair, same_context=False, travel=False):
    """Install resting poses after blocking, and return each actor's end-of-line rest."""
    actors = scene.get("actors", [])
    scene.setdefault("props", [])
    scene.setdefault("timeline", [])
    text = re.sub(r'“[^”]*”|"[^"]*"|(?<!\w)\x27[^\x27]*\x27(?!\w)', " ", scene["narration"])
    presence = hint.get("presence") or {}
    planned = presence.get("postures", scene.get("sequence", {}).get("postures", {}))
    changes = presence.get("posture_changes", presence.get("postures", {}))
    default = fallback(scene, cast, category, indoors, text, tradition)
    wakers = subjects(scene, text, WAKE)
    rising = subjects(scene, text, UP) | wakers
    sitting = subjects(scene, text, r"sit(?:s|ting)?(?: down)?|sat(?: down)?|waits?\b.{0,55}\b(?:days|hours)")
    kneeling = subjects(scene, text, r"kneels?|knelt|falls? to (?:his|her|their) knees")
    if category in {None, "court"}:
        kneeling.update(c["who"] for c in scene["timeline"] if c["do"] == "kneel" and c["who"] not in planned)
    for cid in kneeling:
        default[cid] = ("kneel", "ground")
    for cid in sitting:
        default.setdefault(cid, ("sit-ground", "ground"))
    fighters = subjects(scene, text, BATTLE)
    if event(text, BATTLE):
        fighters.update(a["id"] for a in actors if a["id"] in verbs.mentions(text, cast))
    movers = (set(hint.get("posture_movers", ())) | set(presence.get("moves", ())) | presence.get("leaves", {}).keys()
              | presence.get("enters", {}).keys())
    falls = set(hint.get("falling", ())) | set(presence.get("falls", ()))
    props = {p["id"]: p for p in scene["props"]}
    positions = {a["id"]: a["at"] for a in actors} | {p["id"]: p["at"] for p in props.values()}
    result = {}
    active_seats, replaced_seats = set(), set()

    def seat(actor, support):
        if support not in SEATS:
            return None
        cid = actor["id"]
        pid = f"rest-seat-{cid}-{support}"
        if pid not in props and len(scene["props"]) >= 30:
            reused = next((p for p in props.values() if p["kind"] == support and p["at"] == actor["at"]
                           and p["id"] not in active_seats), None)
            if reused is None:
                return None
            pid = reused["id"]
        style = {"Indian": "indian", "Greek": "greek", "Norse": "norse"}.get(tradition, "plain")
        kind = f"{style}-{support}" if support in {"throne", "bed", "stool", "bench", "cushion"} else f"rest-{support}"
        if style == "greek" and support == "stool" and category == "feast":
            kind = "greek-kline"
        if pid not in props:
            props[pid] = {"id": pid, "kind": kind, "at": actor["at"]}
            scene["props"].append(props[pid])
        if pid not in active_seats:
            at = copy.deepcopy(actor["at"])
            scale = actor.get("scale", 1)
            props[pid].update(kind=kind, at=at, scale=scale)
            if support == "bed":
                facing = actor.get("facing", "right")
                x = verbs._x(at)
                left = facing == "left" or facing in positions and verbs._x(positions[facing]) < x
                props[pid].update(facing="left" if left else "right",
                                  at={**(at if isinstance(at, dict) else {}),
                                      "x": x + (1 if left else -1) * 120 * scale / 1280})
        active_seats.add(pid)
        return pid

    for actor in actors:
        cid = actor["id"]
        support = props.get(actor.get("on"), {}).get("kind")
        legacy_seat = support in SEATS | {"chair"} and actor.get("pose") in SUPPORTS.keys() - {"stand"}
        if (actor.get("hidden") or cast.get(cid, {}).get("rig") in ANIMAL_RIGS
                or actor.get("form") or actor.get("pose") == "fly" or (
                actor.get("on") and not (is_seat(actor["on"]) or legacy_seat))):
            continue
        authored = planned.get(cid)
        previous = prior.get(cid)
        cues = [c for c in scene["timeline"] if c.get("who") == cid]
        motion = [c for c in cues if c["do"] in TRAVEL | {"strike", "throw", "chase", "grapple", "fall-down", "knock-back"}]
        was_resting = previous and previous[0] != "stand"
        if (category in CHECKED or cid in sitting or was_resting) and not travel and cid not in movers | fighters | falls:
            movement = [c for c in motion if c["do"] in TRAVEL]
            if repair and (cid in default or was_resting):
                scene["timeline"] = [c for c in scene["timeline"] if c not in movement]
                motion = [c for c in motion if c not in movement]
        raw_pose = actor.get("pose")
        staged_floor_rest = not actor.get("on") and raw_pose in {"sit", "sit-ground", "kneel"}
        managed = (authored or previous or cid in default or cid in rising | fighters
                   or is_seat(actor.get("on")) or legacy_seat or staged_floor_rest)
        if not managed:
            continue
        desired = (authored["pose"], authored["on"]) if authored else default.get(cid)
        if previous and cid not in changes.keys() | sitting | kneeling and (same_context or was_resting and not desired):
            desired = previous
        if desired is None:
            if legacy_seat:
                desired = (raw_pose, "stool" if support == "chair" else support)
            elif staged_floor_rest:
                desired = ("kneel" if raw_pose == "kneel" else "sit-ground", "ground")
            else:
                desired = ("stand", "none")
        must_rise = cid in (rising | fighters | movers | falls) or bool(motion)
        if not repair:
            continue
        start = previous or desired
        if must_rise:
            if cid in wakers and not previous:
                start = desired if desired[0] == "lie" else ("lie", "bed" if indoors else "ground")
            elif not previous:
                start = ("stand", "none")
            desired = ("stand", "none")
        if cid in presence.get("enters", {}) and not previous:
            start = ("stand", "none")
            if cid not in presence.get("leaves", {}) and not motion and cid not in falls | fighters:
                desired = (authored["pose"], authored["on"]) if authored else default.get(cid, desired)
        start_seat = seat(actor, start[1])
        if start[0] == "sit" and not start_seat:
            start = ("sit-ground", "ground")
        actor["pose"] = start[0]
        if legacy_seat and actor["on"] != start_seat:
            replaced_seats.add(actor["on"])
        if start_seat:
            actor["on"] = start_seat
        else:
            actor.pop("on", None)
        # Resting postures own the lower body. Dialogue and other upper-body cues remain intact.
        replaced = {"wake", "stand-up", "sit", "kneel", "sleep"}
        scene["timeline"] = [c for c in scene["timeline"] if c.get("who") != cid or (
            c["do"] not in replaced and not (c["do"] == "pose" and c.get("pose") in SUPPORTS))]
        if desired != start:
            if desired[0] == "stand":
                duration = min(0.6, scene["duration"] * 0.4)
                first_motion = min((c["t"] for c in motion), default=scene["duration"])
                at = max(0, min(first_motion - duration, scene["duration"] * 0.2))
                scene["timeline"].append({"t": round(at, 4), "do": "stand-up", "who": cid, "duration": duration})
                for cue in motion:
                    if cue["t"] < at + duration:
                        cue["t"] = round(at + duration, 4)
                        if cue.get("duration", 0) > scene["duration"] - cue["t"]:
                            cue["duration"] = round(max(0.05, scene["duration"] - cue["t"]), 4)
            else:
                on = seat(actor, desired[1])
                if desired[0] == "sit" and not on:
                    desired = ("sit-ground", "ground")
                at = scene["duration"] * 0.7 if actor.get("entry") else 0
                duration = min(0.6, scene["duration"] - at)
                cue = {"t": round(at, 4), "duration": duration, "who": cid}
                if desired == ("kneel", "ground") and not start_seat:
                    cue["do"] = "kneel"
                else:
                    cue.update(do="pose", pose=desired[0])
                    if on:
                        cue["on"] = on
                    elif start_seat:
                        cue["dismount"] = True
                scene["timeline"].append(cue)
        if must_rise and cid in kneeling and motion:
            at = max(c["t"] + c.get("duration", 0.6) for c in motion)
            if at + 0.05 <= scene["duration"]:
                desired = ("kneel", "ground")
                scene["timeline"].append({"t": at, "do": "kneel", "who": cid,
                                          "duration": min(0.6, scene["duration"] - at)})
        result[cid] = ("lie", "ground") if any(c["do"] in {"fall-down", "knock-back"} for c in motion) else desired
    if repair:
        seated = {cid: rest[0] for cid, rest in result.items() if rest[0] in {"sit", "sit-ground"}}
        if category == "feast" and seated:
            table = next((p for p in scene["props"] if p["kind"] in {"table", "feast-table"}), None)
            if table is None and scene["setting"].get("room") != "feast-hall" and len(scene["props"]) < 30:
                table = {"id": "rest-feast-table", "kind": "feast-table", "at": "center", "z": 1}
                scene["props"].append(table)
            if table:
                table["z"] = max(1, table.get("z", 0))
                held = {a.get("holding") for a in actors}
                for prop in scene["props"]:
                    if prop["kind"] in {"roast", "bread", "goblet", "tankard", "cup", "bowl", "plate"} and (
                            prop["id"] not in held and not (prop.get("on") or prop.get("lap"))):
                        prop.update(on=table["id"], z=max(table["z"], prop.get("z", 0)))
            if scene["setting"].get("room") == "feast-hall" and table is None:
                for actor in actors:
                    if actor["id"] in seated:
                        actor["at"] = {"x": verbs._x(actor["at"]), "y": 560 / 720}
                for pid in active_seats:
                    props[pid]["at"] = {"x": verbs._x(props[pid]["at"]), "y": 560 / 720}
        if result:
            scene["resting_postures"] = result
        else:
            scene.pop("resting_postures", None)
        refs = {thing.get(key) for thing in actors + scene["props"] for key in ("on", "holding", "facing")}
        for cue in scene["timeline"]:
            refs.update(ref.split(".")[0] for key in ("who", "target", "from", "to", "on")
                        if isinstance(ref := cue.get(key), str))
        obsolete = {p["id"] for p in scene["props"] if is_seat(p["id"]) and p["id"] not in active_seats}
        story.remove_objects(scene, obsolete | (replaced_seats - refs))
        scene["timeline"].sort(key=lambda c: c["t"])
    visible = [a for a in actors if not a.get("hidden") and not a.get("form")
               and cast.get(a["id"], {}).get("rig") not in ANIMAL_RIGS]
    # An ashram alone makes the default rest cross-legged, but a line that only happens there (a curse, a laugh, a
    # scolding) may keep everyone on their feet; only a line about teaching or meditating must be staged at rest.
    place_only = category == "sage" and not (event(text, SAGE_WORDS)
                                              or event(scene.get("sequence", {}).get("purpose", ""), SAGE_PURPOSE))
    if category in CHECKED and not place_only and visible and all(a.get("pose", "stand") == "stand" for a in visible):
        transitioning = any(c["do"] == "pose" and c.get("pose") in SUPPORTS.keys() - {"stand"}
                            or c["do"] in {"sit", "kneel", "sleep"} for c in scene["timeline"])
        # A line of actual travel or combat can end a previously quiet moment.
        if not transitioning and not all(a["id"] in movers | rising | fighters | falls for a in visible):
            return result, f"all actors stand in a {category} scene; stage the resting postures"
    return result, None
