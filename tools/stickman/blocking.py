"""Validate physical presence and keep staged travel on the line of action."""

import copy
import re

import story
import verbs


SIDES = {"left", "right"}
TRAVEL = {"move", "walk-to", "run-to", "climb", "fly", "ascend", "descend", "push"}
MOTION = re.compile(r"\b(?:walk|run|ran|go|goes|went|approach|leave|leav|left|follow|climb|flee|fled|arriv|"
                    r"return|enter|exit|carr|rid|rode|driv|drove|fl(?:y|ies|ew)|cross|swap|circl|"
                    r"chase|march|travel|step|rush|retreat|advance|depart|push|ascend|descend)\w*\b", re.I)
CROSS = re.compile(r"\b(?:(?:runs?|ran|walks?|walked|flies|flew|rides?|rode|goes|went|rush\w*)\s+past|swap(?:s|ped|ping)?\s+(?:places|sides)|circl\w+\s+(?:around\s+)?"
                   r"(?:him|her|them|each other|the\s+\w+)|overtak\w+)\b", re.I)
QUOTE = re.compile(r'"[^"]*"|“[^”]*”|(?<!\w)\x27.*?\x27(?!\w)|‘.*?’')


def action_subjects(line, cast):
    """Find explicit subjects in simple clauses. The planner resolves pronouns and aliases in context."""
    spoken = QUOTE.sub(" ", line)
    physical = set()
    movers = set()
    speakers = set()
    addressed = set()
    for clause in re.split(r"[.!?;:]|\b(?:but|while|then|and)\b", spoken, flags=re.I):
        for cid in cast:
            name = re.escape(cid.replace("-", " "))
            match = re.match(rf"^\s*,?\s*(?:the\s+)?{name}\s+(?:\w+ly\s+)?", clause, re.I)
            if not match:
                continue
            predicate = clause[match.end():]
            found = verbs.find_verb(predicate)
            if found and found[2] == 0:
                if found[0] == "talk-to":
                    speakers.add(cid)
                    for listener in cast.keys() - {cid}:
                        name = re.escape(listener.replace("-", " "))
                        if re.match(rf"(?:asks?|asked|tells?|told|answers?|answered|greets?|greeted|"
                                    rf"speaks? to|spoke to|repl(?:ies|ied) to)\s+{name}\b(?!['’])",
                                    predicate, re.I):
                            addressed.add((cid, listener))
                else:
                    physical.add(cid)
            if MOTION.match(predicate):
                physical.add(cid)
                movers.add(cid)
            if re.match(r"(?:falls?|fell|dies?|died|transforms?|becomes?|wakes?)\b", predicate, re.I):
                physical.add(cid)
    return physical, movers, speakers, addressed


def clean_events(item, present, cast, line):
    """Return validated per-line state. Present includes actors who leave during this line."""
    def ids(value):
        return isinstance(value, list) and all(isinstance(cid, str) and cid in cast for cid in value) \
            and len(value) == len(set(value))

    def directions(key):
        value = item.get(key, {})
        if not isinstance(value, dict) or any(cid not in cast or side not in ("left", "right", "auto")
                                             for cid, side in value.items()):
            raise ValueError(f"{key} must map cast IDs to left, right or auto")
        return value

    enters, leaves = directions("enters"), directions("leaves")
    falls, moves = item.get("falls", []), item.get("moves", [])
    forms = item.get("transforms", {})
    dialogue = item.get("dialogue", [])
    facing = item.get("facing", [])
    if not ids(falls) or not ids(moves) or not isinstance(forms, dict) or not ids(list(forms.values())):
        raise ValueError("invalid falls, moves or transforms")
    before = set(present)
    during = before | enters.keys() | set(forms.values())
    if (before & enters.keys() or not forms.keys() <= before | enters.keys()
            or set(forms.values()) & (before | enters.keys())
            or not (leaves.keys() | set(falls) | set(moves)) <= during
            or leaves.keys() & (forms.keys() | set(falls))):
        raise ValueError("entrance, departure, fall, motion or transformation conflicts with presence")
    if len(during) > verbs.STAGE_CAPACITY:
        raise ValueError(f"more than {verbs.STAGE_CAPACITY} cast members on screen")
    for pairs in (dialogue, facing):
        if not isinstance(pairs, list) or any(
                not ids(pair) or len(pair) != 2 or not set(pair) <= during for pair in pairs):
            raise ValueError("dialogue and facing pairs must identify two present cast members")
    physical, movers, speakers, addressed = action_subjects(line, cast)
    if missing := (physical | speakers | {listener for _, listener in addressed}) - during:
        raise ValueError("acting or speaking cast missing from the plan: " + ", ".join(sorted(missing)))
    if absent := during & verbs.offstage(line, cast):
        raise ValueError("line explicitly puts cast offstage: " + ", ".join(sorted(absent)))
    if moves and not travel_words(line):
        raise ValueError("moves require physical travel in the line")
    order = list(dict.fromkeys([*present, *enters, *forms.values()]))
    dialogue = [*dialogue, *(list(pair) for pair in sorted(addressed) if list(pair) not in dialogue)]
    return {"present": order, "enters": enters, "leaves": leaves, "falls": falls, "transforms": forms,
            "moves": list(dict.fromkeys([*moves, *sorted(movers)])), "dialogue": dialogue, "facing": facing}, [
                cid for cid in order if cid not in leaves and cid not in forms]


def travel_words(line):
    spoken = QUOTE.sub(" ", line)
    return any(not verbs.hypothetical(spoken, match.start()) for match in MOTION.finditer(spoken))


def allowed_motion(scene, cue, plan):
    if cue["do"] not in TRAVEL:
        return True
    who = cue.get("who")
    affected = {a["id"] for a in scene["actors"] if a["id"] == who or a.get("on") == who}
    if not affected:
        return True
    motivated = plan["enters"].keys() | plan["leaves"].keys()
    if travel_words(scene["narration"]):
        motivated.update(plan["moves"])
    return bool(affected & motivated)


def cast_scene(scene, plan, cast, blocked=()):
    present = [cid for cid in plan["present"] if cid not in blocked]
    story.remove_objects(scene, {a["id"] for a in scene["actors"] if a["id"] not in present}
                         | {p["id"] for p in scene["props"] if p["id"] in cast and p["id"] not in present})
    have = {a["id"] for a in scene["actors"] + scene["props"]}
    for index, cid in enumerate(present):
        if cid in have:
            continue
        at = {"x": (index + 1) / (len(present) + 1)}
        if kind := cast[cid].get("creature"):
            scene["props"].append({"id": cid, "kind": kind, "at": at})
        else:
            scene["actors"].append({"id": cid, "at": at})


def _at(x, old):
    return {**(old if isinstance(old, dict) else {}), "x": round(x, 5)}


def _talk(scene, plan, actors, issues):
    pairs = [(a, b) for a, b in plan["dialogue"] if a in actors and b in actors]
    cues = [c for c in scene["timeline"] if c["do"] != "talk-to" or
            (c.get("who"), c.get("target")) in pairs]
    first = set()
    poses = [tuple(pair) for pair in plan.get("facing", ()) if all(cid in actors for cid in pair)]
    for a, b in [*poses, *pairs]:
        for who, target in ((a, b), (b, a)):
            if who in first:
                continue
            first.add(who)
            actor = actors[who]
            facing = "left" if verbs._x(actors[target]["at"]) < verbs._x(actor["at"]) else "right"
            if actor.get("facing") not in (target, facing):
                issues.append(f"{who} is not facing {target}")
            actor["facing"] = target
    for index, (speaker, listener) in enumerate(pairs):
        if not any(c["do"] == "talk-to" and c["who"] == speaker and c["target"] == listener for c in cues):
            span = scene["duration"] / len(pairs)
            cues.append({"do": "talk-to", "who": speaker, "target": listener,
                         "t": round(span * (index + 0.2), 3), "duration": max(0.05, round(span * 0.65, 3))})
    scene["timeline"] = cues


def stage_line(scene, plan, cast, positions):
    """Constrain start positions and travel; report deviations before applying corrections."""
    issues = []
    allowed = set(plan["present"])
    for thing in scene["actors"] + scene["props"]:
        if thing["id"] in cast and thing["id"] not in allowed:
            issues.append(f"unplanned presence of {thing['id']}")
    story.remove_objects(scene, {a["id"] for a in scene["actors"] + scene["props"]
                                 if a["id"] in cast and a["id"] not in allowed})
    actors = {a["id"]: a for a in scene["actors"]}
    scene["planned_blocking"] = True
    scene["presence"] = plan
    for cid, actor in actors.items():
        if cid not in plan["enters"]:
            actor.pop("entry", None)
    transforming_flyers = {cue["who"] for cue in scene["timeline"] if cue["do"] == "change-form"
                           and cue.get("form") in {"falcon", "bird", "eagle", "swan"}} & {
        cue["who"] for cue in scene["timeline"] if cue["do"] == "fly"
    }
    floor = {cid: a for cid, a in actors.items() if not a.get("on") and a.get("pose") != "fly"
             and cid not in plan["transforms"].values() and cid not in transforming_flyers and not a.get("hidden")}
    initial = {cid: verbs._x(actor["at"]) for cid, actor in floor.items()}
    established = sorted(floor.keys() & positions.keys(), key=positions.get)
    for left, right in zip(established, established[1:]):
        if initial[left] > initial[right]:
            issues.append(f"side swap between {left} and {right}")
    x = {**initial, **{cid: positions[cid] for cid in established}}
    entering = {}
    for cid, side in plan["enters"].items():
        if cid in floor:
            entering[cid] = (("left" if x[cid] < 0.5 else "right") if side == "auto" else side)
    ordered = sorted(floor, key=lambda cid: (-1 if entering.get(cid) == "left" else
                                            2 if entering.get(cid) == "right" else x[cid]))
    # Make room for newcomers without moving anyone already carried from the previous line.
    neighbors = {cid: (ordered[i - 1] if i else None, ordered[i + 1] if i + 1 < len(ordered) else None)
                 for i, cid in enumerate(ordered)}
    for side in ("left", "right"):
        newcomers = [cid for cid in ordered if entering.get(cid) == side]
        if not newcomers:
            continue
        occupied = [x[cid] for cid in ordered if cid not in entering]
        inner = (min(occupied, default=0.48) if side == "left" else max(occupied, default=0.52))
        outer = -0.06 if side == "left" else 1.06
        for i, cid in enumerate(newcomers if side == "left" else reversed(newcomers), 1):
            x[cid] = outer + (inner - outer) * i / (len(newcomers) + 1)
            floor[cid]["entry"] = side
    for cid in ordered:
        floor[cid]["at"] = _at(x[cid], floor[cid]["at"])
    for source, target in plan["transforms"].items():
        if source in actors and target in actors:
            actors[target].update(at=copy.deepcopy(actors[source]["at"]), hidden=True)
            if not any(c["do"] == "reveal" and c["who"] == source and c["target"] == target
                       for c in scene["timeline"]):
                scene["timeline"].append({"t": round(scene["duration"] * 0.3, 3), "do": "reveal",
                                          "who": source, "target": target})
    props = {prop["id"]: prop for prop in scene["props"]}
    moved_mounts = set()
    for cid, side in plan["enters"].items():
        actor = actors.get(cid)
        if not actor or cid in floor or actor.get("hidden"):
            continue
        mount = props.get(actor.get("on"))
        if mount is None:
            if actor.get("pose") == "fly" and cid not in transforming_flyers:
                actor["entry"] = ("left" if verbs._x(actor["at"]) < 0.5 else "right") if side == "auto" else side
            continue
        if mount["id"] in moved_mounts or any(other["id"] not in plan["enters"]
                                              for other in actors.values() if other.get("on") == mount["id"]):
            continue
        moved_mounts.add(mount["id"])
        travel = next((cue for cue in scene["timeline"] if cue.get("who") == mount["id"]
                       and cue["do"] in {"move", "descend", "fly"}), None)
        destination = travel["to"] if travel else mount["at"]
        if side == "auto":
            side = "left" if verbs._x(destination) < 0.5 else "right"
        mount["at"] = _at(-0.12 if side == "left" else 1.12, mount["at"])
        if travel is None:
            scene["timeline"].append({"t": 0, "do": "move", "who": mount["id"], "to": destination,
                                      "duration": min(2.5, scene["duration"] * 0.7)})

    _talk(scene, plan, actors, issues)
    targets = {thing["id"]: thing for thing in scene["props"] + scene["actors"]}
    grounded_targets = {**x}
    ends = dict(x)
    cues = []
    narration = QUOTE.sub(" ", scene["narration"])
    explicit_cross = any(not verbs.hypothetical(narration, match.start())
                         for match in CROSS.finditer(narration)) and travel_words(narration)
    scene["allow_crossing"] = explicit_cross
    strides = {c["who"]: c for c in scene["timeline"] if "stride" in c and c.get("who") in floor
               and allowed_motion(scene, c, plan)}
    for cue in sorted(scene["timeline"], key=lambda action: action["t"]):
        who, action = cue.get("who"), cue["do"]
        if not allowed_motion(scene, cue, plan):
            issues.append(f"unmotivated move by {who}")
            continue
        if who in plan["leaves"] and action in (TRAVEL | {"hide"}) and who in floor:
            continue
        if who in floor and action in {"walk-to", "run-to", "move", "push"}:
            left, right = neighbors[who]
            start = ends[who]
            to = cue.get("to") if "to" in cue else cue.get("target")
            ref = to.split(".")[0] if isinstance(to, str) else None
            destination = grounded_targets.get(ref, verbs._x(targets.get(ref, {}).get("at", to)))
            if "stride" in cue:
                destination = max(0.028, min(0.972, start + cue["stride"]))
            elif action in ("walk-to", "run-to") and ref in targets:
                gap = 0.12 if ref in actors else 0.065
                destination += -gap if destination >= start else gap
            low = (x[left] + x[who]) / 2 if left else -0.15
            high = (x[right] + x[who]) / 2 if right else 1.15
            def matching_stride(neighbor):
                return neighbor in strides and all(cue.get(k) == strides[neighbor].get(k)
                                                   for k in ("stride", "duration", "t", "ease"))

            crosses = (destination < low and not matching_stride(left)
                       or destination > high and not matching_stride(right) or cue.get("via"))
            if not explicit_cross and crosses:
                issues.append(f"crossing path by {who}")
                destination = min(high, max(low, destination))
                if abs(destination - start) < 0.002:
                    continue
                if action == "push":
                    cue = {**cue, "to": _at(destination, to)}
                else:
                    cue = {**{k: v for k, v in cue.items() if k not in ("target", "stride", "via", "path")},
                           "do": "move", "to": _at(destination, to)}
            ends[who] = destination
        cues.append(cue)
    for cid, side in plan["leaves"].items():
        if cid not in floor:
            continue
        left, right = neighbors[cid]
        if side == "auto":
            side = "left" if not left or (right and x[cid] < 0.5) else "right"
        edge = -0.06 if side == "left" else 1.06
        neighbor = left if side == "left" else right
        if neighbor and not explicit_cross:
            edge = (x[neighbor] + x[cid]) / 2
        duration = scene["duration"]
        walk_time = abs(edge - x[cid]) * 1280 / (190 * max(0.3, floor[cid].get("scale", 1)))
        start = max(0, duration - walk_time - 0.35)
        cues += [{"t": round(start, 3), "do": "move", "who": cid, "to": {"x": edge},
                  "duration": min(max(0.05, duration - start), max(0.25, round(walk_time, 3)))},
                 {"t": round(max(0, duration - 0.3), 3), "do": "hide", "who": cid, "duration": 0.25}]
    scene["timeline"] = sorted(cues, key=lambda action: action["t"])
    for source, target in plan["transforms"].items():
        if source in ends:
            ends[target] = ends[source]
    positions.update(ends)
    return issues


def preflight(scenes, rows, cast, repair):
    positions = {}
    problems = []
    for original in scenes:
        row = rows.get(original["id"])
        plan = row[3].get("presence") if row else original.get("presence")
        if plan is None:
            continue
        scene = original if repair else copy.deepcopy(original)
        sequence = scene["sequence"]
        group = sequence.get("anchor") or sequence["id"]
        issues = stage_line(scene, plan, cast, positions.setdefault(group, {}))
        problems.extend((scene["id"], f"scene {scene['id']}: {issue}") for issue in issues)
    return problems
