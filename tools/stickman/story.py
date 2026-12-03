"""Continuity and first appearances for narrated stories."""

import re

import gods

FORM_ALIASES = {"dog": ("hound",), "wolf": ("she-wolf",), "snake": ("serpent",),
                "raven": ("crow",), "ox": ("bull",)}

CHANGE = (r"(?:turns?|turned|transforms?|transformed|changes?|changed|shifts?|shifted)\s+(?:back\s+)?into"
          r"|(?:becomes?|became)"
          r"|(?:is|was|are|were)\s+revealed\s+(?:as|to be)"
          r"|reveals?\s+(?:(?:it|him|her)self\s+)?as")
RETURN = (r"(?:returns?|returned|reverts?|reverted|changes?|changed|turns?|turned)\s+"
          r"(?:back\s+)?(?:to|into)\b|resumes?|resumed|regains?|regained|"
          r"(?:takes?|took|assumes?|assumed)\s+(?:on\s+)?(?:the\s+)?form\s+of")
DISGUISE_IDENTITY = r"\s+(?:is|was)\s+(?:(?:an?|the)\s+)?"
DEPARTS = re.compile(r"\b(?:departs?|departed|leaves?|left|walks? away|walked away|(?:is|was|are|were) left behind|vanishes?|vanished|disappears?|disappeared)\s*"
                     r"(?=$|[,;.!?]|(?:alone|forever|for good|the (?:party|group|others)|from (?:the|their|his|her))\b)", re.I)
LEFT_BEHIND = re.compile(r"\b(?:leaves?|left|abandons?|abandoned)\s+([^,;.!?]+?)\s+behind\b", re.I)
SOLO = re.compile(r"\b(?:walks?|walked|travels?|traveled|travelled|continues?|continued|goes|went)"
                  r"\s+(?:on\s+)?alone\b", re.I)

VISUAL_REVEAL = re.compile(r"\b(?:disguise|fur|feathers|scales|skin)\s+"
                           r"(?:(?:begins?|starts?)\s+to\s+)?(?:slides?|falls?|melts?|fades?|drops?)\s+away\b", re.I)


def _forms(cast):
    """Compile the cast vocabulary shared by continuity and on-screen reveals."""
    aliases = {cid.replace("-", " "): cid for cid in cast}
    for cid, look in cast.items():
        animal = look.get("creature") or look.get("rig") or cid
        for alias in (animal, *FORM_ALIASES.get(animal, ())):
            if animal in FORM_ALIASES or look.get("creature"):
                aliases.setdefault(alias.replace("-", " "), cid)
    names = "|".join(re.escape(alias) for alias in sorted(aliases, key=len, reverse=True))
    name = rf"\b({names})\b"
    change = re.compile(rf"{name}\s+(?:{CHANGE})\s+(?:(?:an?|the)\s+)?{name}", re.I)
    returned = re.compile(rf"\b(?:{RETURN})\s+(?:(?:his|her|its|their|an?|the)\s+)?{name}", re.I)
    returns = re.compile(rf"{name}\s+(?:returns?|returned|reappears?|reappeared|comes? back|came back)\b(?!\s+(?:back|to|into)\b)", re.I)
    recognition = re.compile(rf"\b(?:recogni[sz]es?|recogni[sz]ed)\b[^.;!?]*?{name}"
                             rf"[^.;!?]*?\bin\s+(?:the|an?|his|her|its)\s+{name}"
                             r"(?:['’]s\s+(?:[\w-]+\s+){0,2}(?:form|shape|guise|body)\b|(?!['’]s))", re.I)
    replacement = re.compile(rf"{name}\s+(?:is|was)\s+gone[;,.:]\s*(?:and\s+)?{name}"
                             r"[^.!?]*?\bin\s+(?:its|his|her)\s+place\b", re.I)
    hidden = re.compile(rf"{name}\s+(?:hid|hides|concealed|conceals)\s+(?:an?|the)\s+(?:god|goddess|deity)\b", re.I)
    return aliases, name, change, returned, returns, recognition, replacement, hidden


def disguise_pairs(line, cast, name, aliases):
    """Recognize an animal identified as a named figure in disguise."""
    if not re.search(r"\bin disguise\b|\b(?:his|her|their|its) divine form\b", line, re.I):
        return []
    return [(m[1], m[2]) for m in re.finditer(rf"{name}{DISGUISE_IDENTITY}{name}", line, re.I)
            if creature_kind(cast[aliases[m[1].lower()]])]


def creature_kind(look):
    rig = look.get("rig")
    return look.get("creature") or (rig if rig in gods.QUADRUPEDS.values() or rig in {kind for kind, _ in gods.CREATURE_RIGS} else None)


def creature_extras(scene, cast):
    """Find anonymous numbered copies of staged cast creatures."""
    staged = scene["actors"] + scene["props"]
    kinds = {creature_kind(cast[item["id"]]) for item in staged
             if item["id"] in cast and not cast[item["id"]].get("extra")
             and not re.search(r"-\d+$", item["id"])}
    kinds.discard(None)
    return {item["id"] for item in staged if re.search(r"-\d+$", item["id"])
            and not cast.get(item["id"], {}).get("name")
            and (creature_kind(cast.get(item["id"], {})) or item.get("icon") or item.get("kind")) in kinds}


def form_exclusions(rows, cast):
    """Compute retired forms in script order before staging batches run concurrently."""
    if not cast:
        return {}
    gods.distinct_looks(cast)
    aliases, name, change, returned, returns, recognition, replacement, hidden = _forms(cast)
    animals = {cid for cid, look in cast.items() if creature_kind(look)}
    retired, result, last_animal = {}, {}, None
    for sid, line, *_ in rows:
        for match in (*returned.finditer(line), *returns.finditer(line)):
            form = aliases[match[1].lower()]
            previous = retired.pop(form, None)
            if previous:
                while previous in retired and retired[previous]:
                    previous = retired[previous]
                retired[previous] = form
        result[sid] = frozenset(retired)
        changes = [(m[1], m[2], False) for m in change.finditer(line)]
        changes += [(old, new, False) for old, new in disguise_pairs(line, cast, name, aliases)]
        changes += [(m[2], m[1], True) for m in recognition.finditer(line)]
        changes += [(m[1], m[2], True) for m in replacement.finditer(line)]
        changes += [(m[1], None, True) for m in hidden.finditer(line)]
        if reveal := VISUAL_REVEAL.search(line):
            before = list(re.finditer(name, line[:reveal.start()], re.I))
            after = re.search(rf"{name}\s+(?:stands?|stood|appears?|appeared|emerges?|emerged)\b", line[reveal.end():], re.I)
            old = before[-1][1] if before else last_animal
            if old:
                changes.append((old, after[1] if after else None, False))
        for match in re.finditer(name, line, re.I):
            if aliases[match[1].lower()] in animals:
                last_animal = match[1]
        for old, new, immediate in changes:
            old = aliases[old.lower()]
            new = aliases[new.lower()] if new else retired.get(old)
            if old != new:
                retired.pop(new, None)
                retired[old] = new
                result[sid] = (result[sid] - {new}) | ({old} if immediate else set())
    return result


def form_objects(scene, forms, cast):
    """Find a form and anonymous duplicates of its animal rig or prop."""
    found = set()
    for cid in forms:
        look = cast.get(cid, {})
        kind = look.get("creature") or look.get("rig") or cid
        aliases = {cid, kind, *FORM_ALIASES.get(kind, ())}
        animal = kind in FORM_ALIASES or look.get("creature") or kind in {rig for rig, _ in gods.CREATURE_RIGS}
        for actor in scene.get("actors", []):
            aid = actor["id"]
            duplicate = re.sub(r"-\d+$", "", aid)
            if (aid == cid or animal and (duplicate in aliases or creature_kind(cast.get(aid, {})) == kind)
                                and (aid not in cast or duplicate != aid and not cast[aid].get("name"))):
                found.add(aid)
        for prop in scene.get("props", []):
            if prop["id"] == cid or animal and (prop.get("kind") in aliases or prop.get("icon") in aliases):
                found.add(prop["id"])
    return found


def remove_forms(scene, retired, cast):
    """Remove retired actors and creature props and clear their scene references."""
    reveal = _reveal(scene, retired, cast)
    if reveal:
        retired = set(retired) - set(reveal)
    removed = form_objects(scene, retired, cast)
    if reveal:
        removed |= form_objects(scene, {reveal[0]}, cast) - set(reveal)
    remove_objects(scene, removed)


def remove_objects(scene, removed):
    """Remove staged objects and references to their ids."""
    props = scene.get("props", [])
    if not removed:
        return
    scene["actors"] = [a for a in scene["actors"] if a["id"] not in removed]
    scene["props"] = [p for p in props if p["id"] not in removed]

    def missing(ref):
        return isinstance(ref, str) and ref.split(".")[0] in removed

    for thing in scene["actors"] + scene["props"]:
        for key in ("on", "holding", "facing", "lap"):
            if missing(thing.get(key)):
                thing.pop(key)
    scene["timeline"] = [a for a in scene["timeline"]
                         if not any(missing(a.get(k)) for k in ("who", "target", "to", "from", "on"))]
    for key in scene["camera"]:
        if missing(key.get("on")):
            key.pop("on")
        if "frame" in key:
            key["frame"] = [ref for ref in key["frame"] if not missing(ref)]
            if not key["frame"]:
                key.pop("frame")
    if scene.get("speaker") in removed:
        scene.pop("speaker")
        scene.pop("speaker_from", None)
    scene["looks"] = {cid: look for cid, look in scene.get("looks", {}).items() if cid not in removed}


def _reveal(scene, retired, cast):
    if len(cast) < 2 or not scene.get("narration"):
        return None
    aliases, name, change, _, _, recognition, replacement, _ = _forms(cast)
    line = scene.get("narration", "")
    pairs = [(m[1], m[2]) for m in change.finditer(line)] + disguise_pairs(line, cast, name, aliases)
    pairs += [(m[2], m[1]) for m in recognition.finditer(line)]
    pairs += [(m[1], m[2]) for m in replacement.finditer(line)
              if aliases[m[1].lower()] not in retired or aliases[m[2].lower()] not in
              {a["id"] for a in scene["actors"]}]
    if visual := VISUAL_REVEAL.search(line):
        before = list(re.finditer(name, line[:visual.start()], re.I))
        after = re.search(rf"{name}\s+(?:stands?|stood|appears?|appeared|emerges?|emerged)\b", line[visual.end():], re.I)
        if before and after:
            pairs.append((before[-1][1], after[1]))
    existing = next((a for a in scene["timeline"] if a["do"] == "reveal"), None)
    if existing and existing["who"] not in retired and existing["target"] not in retired:
        return existing["who"], existing["target"]
    for first, second in pairs:
        source, target = aliases[first.lower()], aliases[second.lower()]
        if existing and (source, target) == (existing["who"], existing["target"]):
            return source, target
        if source == target or source in retired and target in retired:
            continue
        things = {a["id"]: a for a in scene["actors"] + scene["props"]}
        for cid in (source, target):
            if cid in things:
                continue
            if kind := cast[cid].get("creature"):
                stand_in = next((p for p in scene["props"] if p["kind"] == kind), {})
                things[cid] = {"id": cid, "kind": kind, "at": stand_in.get("at", "center-right")}
                scene["props"].append(things[cid])
            else:
                things[cid] = {"id": cid, "at": "center-right"}
                scene["actors"].append(things[cid])
        old, new = things[source], things[target]
        new["at"] = old["at"]
        duration = min(3.2, scene["duration"] * 0.85)
        start = round(max(0, (scene["duration"] - duration) * 0.38), 2)
        if "kind" not in old and "kind" not in new:
            old.pop("hidden", None)
            new["hidden"] = True
            scene["timeline"].append({"do": "reveal", "who": source, "target": target, "t": start, "duration": duration})
            hold_reveal(scene)
        elif not any(a["do"] == "hide" and a.get("who") == source for a in scene["timeline"]):
            scene["timeline"] = [a for a in scene["timeline"] if a.get("who") not in {source, target}]
            if "kind" in new:
                scene["timeline"].append({"t": 0, "do": "hide", "who": target, "duration": 0.01})
            else:
                new["hidden"] = True
            scene["timeline"].extend([
                {"t": start, "do": "hide", "who": source, "duration": duration},
                {"t": start, "do": "show", "who": target, "duration": duration},
                {"t": start, "do": "effect", "kind": "glow", "from": source, "duration": duration},
            ])
            scene["camera"] = [{"t": 0, "shot": "medium", "frame": [source, target]}]
        return source, target
    return None


def hold_reveal(scene):
    """Keep the transformation in one shot and keep both forms still."""
    reveal = next((a for a in scene.get("timeline", []) if a["do"] == "reveal"), None)
    if not reveal:
        return
    source, target = reveal["who"], reveal["target"]
    forms = {source, target}
    actors = {a["id"]: a for a in scene["actors"]}
    if not forms <= actors.keys():
        return
    actors[target]["at"] = actors[source]["at"]
    for cid in forms:
        actor = actors[cid]
        actor["pose"] = "stand"
        actor.pop("on", None)
        if actor.get("facing") in forms:
            actor["facing"] = "right"
    scene["timeline"] = [a for a in scene["timeline"] if a is reveal or
                         (a.get("who") not in forms and not (a["do"] in {"move", "walk-to", "run-to"}
                                                            and a.get("target") in forms))]
    reactions = [a["who"] for a in scene["timeline"] if a["do"] == "emote" and a.get("cue")]
    scene["camera"] = [{"t": 0, "shot": "medium", "frame": list(dict.fromkeys([source, target, *reactions]))}]


def add_titles(scenes, cast):
    """Title named figures at their first visible appearance."""
    seen = set()
    narration = " ".join(s.get("narration", "") for s in scenes)
    titles = {}
    for cid, look in cast.items():
        name = look.get("name")
        if not name:
            spelled = cid.replace("-", " ")
            known = any(re.fullmatch(pattern, cid) for pattern, _, _ in gods.FIGURES)
            match = re.search(rf"\b{re.escape(spelled.title())}\b", narration)
            # A sentence-initial common noun is not evidence of a proper name.
            named = match and any(m.start() > 0 and narration[:m.start()].rstrip()[-1:] not in ".!?"
                                  for m in re.finditer(rf"\b{re.escape(spelled.title())}\b", narration))
            if not (known or named):
                continue
            name = spelled.title()
        titles[cid] = {"name": name.upper()}
        if look.get("role"):
            titles[cid]["role"] = look["role"]
    for scene in scenes:
        scene.pop("character_titles", None)
        if scene.get("graphic"):
            continue
        for thing in scene.get("actors", []) + scene.get("props", []):
            cid = thing["id"]
            if cid in seen or cid not in titles:
                continue
            start = 0
            if thing.get("hidden"):
                start = min((a["t"] for a in scene.get("timeline", [])
                             if (a["do"] == "show" and a.get("who") == cid) or
                             (a["do"] == "reveal" and a.get("target") == cid)), default=scene["duration"])
            if start < scene["duration"]:
                scene.setdefault("character_titles", []).append({**titles[cid], "start": start})
                seen.add(cid)


def plot_continuity(scenes, cast, prop_kinds):
    """Stage ordered costume, animal and named-prop beats after scene continuity repair."""
    import spectacle
    import verbs

    wardrobe = {cid: set(look["costume"]) for cid, look in cast.items() if look.get("costume")}
    forms, owners = {}, {}
    disguised = set()
    last_subject = None
    previous_group = split_group = previous_scene = None
    defeated = set()
    seated_bride = None
    names = {cid.replace("-", " "): cid for cid in cast}
    names.update({look["name"].lower(): cid for cid, look in cast.items() if look.get("name")})
    if not names:
        return
    actor_name = re.compile(r"\b(?:" + "|".join(map(re.escape, sorted(names, key=len, reverse=True))) + r")\b", re.I)

    for scene in scenes:
        if any(scene.get(key) for key in ("graphic", "card", "replay")):
            continue
        line = scene["narration"]
        hook = bool(scene.get("hook") or scene.get("sequence", {}).get("id", "").startswith(("hook", "opening-hook"))
                    or re.match(r"Imagine\b", line, re.I))
        saved_wardrobe = {cid: pieces.copy() for cid, pieces in wardrobe.items()} if hook else None
        gods.lock_norse_looks(scene, cast)
        group = scene.get("sequence", {}).get("id")
        if group != previous_group:
            split_group = None
        if split_group:
            scene["sequence"] = {**scene["sequence"], "id": split_group}
        previous_group = group
        actors = {a["id"]: a for a in scene["actors"]}
        presence = scene.get("presence")
        matches = [m for m in actor_name.finditer(line) if not re.match(r"[’']s\b|[- ]drawn\b", line[m.end():], re.I)]
        bride = next((cid for cid, pieces in wardrobe.items() if pieces & {"veil", "dress"} and cid in actors), None)
        pronoun = re.compile(r"\b(?:he|she|they)\b", re.I)

        def subject(index):
            start = max(line.rfind(mark, 0, index) for mark in ".!?;") + 1
            named = [names[m[0].lower()] for m in matches if start <= m.start() < index]
            if named:
                return named[-1]
            if bride and re.search(r"\b(?:bride|veiled figure)\b", line[start:index], re.I):
                return bride
            return last_subject if last_subject in actors and pronoun.search(line[start:index]) else (
                next(iter(actors)) if len(actors) == 1 else None)

        if presence is None and defeated and re.search(r"\b(?:ride|rides|rode|return|returns|returned) home\b", line, re.I):
            participants = {names[m[0].lower()] for m in matches}
            if participants:
                remove_objects(scene, actors.keys() - participants)
                actors = {a["id"]: a for a in scene["actors"]}

        def actor_for(cid):
            if cid not in cast or (presence is not None and cid not in presence["present"]):
                return None
            if cid not in actors:
                if len(actors) >= 10 or cast[cid].get("creature"):
                    return None
                actors[cid] = {"id": cid, "at": "center-left" if not actors else "left"}
                scene["actors"].append(actors[cid])
            return actors[cid]

        for cid, actor in actors.items():
            if cid in wardrobe:
                actor["costume"] = sorted(wardrobe[cid])
                scene.get("looks", {}).pop(cid, None)
            if cid == "loki" and actor.get("emotion", "neutral") == "neutral":
                actor["emotion"] = "smug"
            if cid in forms and forms[cid] in {"bird", "falcon", "eagle", "swan"} and not (verbs.FLIGHT.search(line) or verbs.ANIMAL_RETURN.search(line)):
                forms.pop(cid)
                actor.update(form=None, pose="stand")
            elif cid in forms:
                actor.update(form=forms[cid], pose="fly" if forms[cid] in {"falcon", "bird", "swan", "eagle"} else "stand")
                actor.pop("on", None)
            elif "form" in actor:
                actor.pop("form")

        initial_costumes = {cid: sorted(pieces) for cid, pieces in wardrobe.items()}
        worked = set()
        for event in verbs.COSTUME_ON.finditer(line):
            prefix = line[:event.start()]
            if line.rstrip().endswith("?"):
                continue
            if proposal := re.search(r"\b(?:proposes?|suggests?)\b[^.!?;]*\b(?:be|should)\s*$", prefix, re.I):
                proposer, recipient = subject(proposal.start()), subject(event.start())
                if proposer != recipient and actor_for(proposer) and actor_for(recipient):
                    if any(a["at"] == actors[recipient]["at"] for a in actors.values() if a["id"] != recipient):
                        actors[recipient]["at"] = "right"
                    spectacle.clear_plot_motion(scene, proposer)
                    spectacle.plot_cue(scene, "point-at", proposer, 0.22, span=0.32, target=recipient)
                continue
            cid = subject(event.start())
            actor = actor_for(cid)
            if actor is None:
                continue
            description = event[1] or "veil"
            if event[0].lower().startswith("veiled"):
                description += " veil"
            pieces = verbs.costume_pieces(description)
            if re.search(r"\blinen and jewels\b", description, re.I) and re.search(r"\bbrid(?:e|al|esmaid)\b", line, re.I):
                pieces.add("veil")
            old = wardrobe.get(cid, set())
            wardrobe[cid] = old | pieces
            if not hook and ("veil" in pieces or re.search(
                    r"\b(?:disguis\w*|(?:dre\w*|veiled) as|pretend\w*|as a disguise)\b", event[0], re.I)):
                disguised.add(cid)
            if hook:
                actor.update(costume=sorted(wardrobe[cid] - {"dress"}), emotion="angry")
                spectacle.plot_seat(scene, actor, prop_kinds)
            elif old != wardrobe[cid]:
                actor["costume"] = initial_costumes.get(cid, [])
                scene.get("looks", {}).pop(cid, None)
                spectacle.plot_cue(scene, "costume", cid, 0.16 + (0.18 if "necklace" in pieces else 0),
                                   costume=sorted(wardrobe[cid]))
            worked.update(pieces)
            if pieces & {"veil", "dress"}:
                bride = cid
            if "necklace" in pieces:
                for pid, (kind, words) in verbs.PLOT_OBJECTS.items():
                    if kind == "necklace" and re.search(words, event[1], re.I):
                        former = next((other for other, costume in wardrobe.items()
                                       if other != cid and "necklace" in costume), None)
                        if former:
                            wardrobe[former].discard("necklace")
                            if former in actors:
                                actors[former]["costume"] = sorted(wardrobe[former])
                        owners[pid] = ("worn", cid)

        if hook:
            wardrobe = saved_wardrobe
            remove_objects(scene, {p["id"] for p in scene["props"]
                                   if p.get("kind") in worked or p.get("icon") in worked})
            spectacle.plot_objects(scene, prop_kinds, owners, actors, actor_for, subject, matches, names, bride,
                                   wardrobe, last_subject, loss_only=True)
            continue

        if bride and (re.search(r"\b(?:devours?|eats?|feasts?|sits? for the feast)\b", line, re.I)
                      or seated_bride == bride and group == (previous_scene or {}).get("sequence", {}).get("id")):
            old_mounts = {p["id"] for p in (previous_scene or {}).get("props", []) if p["kind"] in spectacle.CRAFT}
            if scene.get("transition_in") == "continue" and group and any(
                    a["id"] == bride and a.get("on") in old_mounts for a in previous_scene["actors"]):
                split_group = f"{group}-{scene['id']}"
                scene["transition_in"] = "dissolve"
                scene["sequence"] = {k: v for k, v in scene["sequence"].items()
                                     if k not in {"anchor", "headline", "headline_at", "subline"}}
                scene["sequence"]["id"] = split_group
                remove_objects(scene, {p["id"] for p in scene["props"] if p["kind"] in spectacle.CRAFT})
            seated_bride = bride
            spectacle.plot_seat(scene, actors[bride], prop_kinds)
            if re.search(r"\b(?:devours?|eats?)\b", line, re.I):
                spectacle.plot_cue(scene, "lift-veil", bride, 0.12, span=0.28)
        for event in verbs.COSTUME_OFF.finditer(line):
            cid = subject(event.start()) or bride
            actor = actor_for(cid)
            if actor is None or cid not in wardrobe:
                continue
            old = wardrobe[cid]
            removed = {event[1].lower().replace("armor", "armour")} if event[1] else old
            if not event[1] or removed == {"disguise"} or (cid in disguised and
                    removed & {"veil", "cloak", "robe", "dress"}):
                removed = old - set(cast[cid].get("costume", ()))
                disguised.discard(cid)
            wardrobe[cid] = old - removed
            actor["costume"] = sorted(old)
            spectacle.plot_cue(scene, "costume", cid, 0.25, span=0.18, costume=sorted(wardrobe[cid]))
        if event := verbs.LIFT_VEIL.search(line):
            lifter = subject(event.start())
            wearer = lifter if "veil" in wardrobe.get(lifter, ()) else bride
            if not wearer:
                wearer = next((cid for cid in actors if "veil" in wardrobe.get(cid, ())), None)
            if wearer and actor_for(wearer):
                spectacle.plot_seat(scene, actors[wearer], prop_kinds)
                args = {"from": lifter} if lifter != wearer and lifter in actors else {}
                spectacle.plot_cue(scene, "lift-veil", wearer, 0.22, span=0.45, **args)
                if lifter and lifter != wearer:
                    spectacle.plot_cue(scene, "recoil", lifter, 0.6, span=0.20)
                if explains := re.search(r"\bexplains?\b", line, re.I):
                    speaker = subject(explains.start())
                    if speaker in actors and lifter and speaker != lifter:
                        if presence is not None:
                            scene["timeline"] = [cue for cue in scene["timeline"] if not (
                                cue["do"] == "talk-to" and cue["who"] == speaker and cue["target"] == lifter)]
                        spectacle.plot_cue(scene, "talk-to", speaker, 0.58, span=0.37, target=lifter)
                spectacle.plot_frame(scene, wearer, lifter, *(names[m[0].lower()] for m in matches))
        if bride and "veil" in wardrobe.get(bride, ()) and not verbs.COSTUME_OFF.search(line):
            worked.add("veil")
        if presence is None and worked and bride and verbs.COSTUME_ON.search(line) and "dress" in worked:
            named = {names[m[0].lower()] for m in matches}
            overlaps = {cid for cid, actor in actors.items() if cid != bride and cid not in named
                        and actor["at"] == actors[bride]["at"]}
            remove_objects(scene, overlaps)
            for cid in overlaps:
                actors.pop(cid)
            spectacle.plot_frame(scene, bride, wide=True)
        if worked:
            remove_objects(scene, {p["id"] for p in scene["props"]
                                   if p.get("kind") in worked or p.get("icon") in worked})
            for cid in actors:
                override = scene.get("looks", {}).get(cid, {})
                if override.get("headwear") == "veil":
                    override.pop("headwear")

        changes = [(event, False) for event in verbs.ANIMAL_CHANGE.finditer(line)]
        changes.extend((event, True) for event in verbs.FLIGHT_FORM.finditer(line))
        for event, flight_form in sorted(changes, key=lambda entry: entry[0].start()):
            clause_start = max(line.rfind(mark, 0, event.start()) for mark in ".!?;") + 1
            clause_end = re.search(r"[.!?;]", line[event.end():])
            end = event.end() + clause_end.start() if clause_end else len(line)
            flight = verbs.FLIGHT.search(line, clause_start, end)
            if flight_form and not flight:
                continue
            cid = subject(min(event.start(), flight.start()) if flight else event.start())
            actor = actor_for(cid)
            if actor is None:
                continue
            animal = ((event["bird"] or event["species"] or "falcon").lower() if flight_form else
                      next(verbs.ANIMAL_NAMES[w] for w in event[0].lower().split() if w in verbs.ANIMAL_NAMES))
            stand_ins = {a["id"] for a in scene["actors"] if a["id"] != cid and
                         re.sub(r"-\d+$", "", a["id"]) in verbs.ANIMAL_NAMES and not cast.get(a["id"], {}).get("name")
                         and verbs.ANIMAL_NAMES[re.sub(r"-\d+$", "", a["id"])] == animal}
            stand_ins.update(p["id"] for p in scene["props"] if
                             verbs.ANIMAL_NAMES.get(p.get("icon", p["kind"])) == animal)
            remove_objects(scene, stand_ins)
            for other in stand_ins:
                actors.pop(other, None)
            spectacle.clear_plot_motion(scene, cid)
            actor.pop("on", None)
            actor.update(pose="stand", hidden=False)
            if animal in {"bird", "falcon", "eagle", "swan"}:
                actor["at"] = "center-left"
                actor["facing"] = "right"
                remove_objects(scene, {p["id"] for p in scene["props"] if p["kind"] == "signpost"})
            elif isinstance(actor["at"], dict) and "y" in actor["at"]:
                actor["at"] = {"x": actor["at"]["x"]}
            target = next((names[m[0].lower()] for m in matches if m.start() >= event.end()
                           and names[m[0].lower()] in actors and names[m[0].lower()] != cid), None)
            if not target:
                target = next((names[m[0].lower()] for m in matches if names[m[0].lower()] in actors and names[m[0].lower()] != cid), None)
            if target in actors:
                actor["facing"] = target
                if animal in {"bird", "falcon", "eagle", "swan"}:
                    actors[target].update(facing=cid, pose="stand")
            spectacle.plot_cue(scene, "change-form", cid, 0.02 if flight else 0.1,
                               span=0.14 if flight else 0.48, form=animal)
            forms[cid] = animal
            if flight and animal in {"bird", "falcon", "eagle", "swan"}:
                side = (presence or {}).get("enters", {}).get(cid, "left")
                direction = -1 if side == "right" else 1
                actor.update(at={"x": 0.08 if direction > 0 else 0.92, "y": 0.68},
                             facing="right" if direction > 0 else "left", form=None)
                actor.pop("entry", None)
                actor.pop("exit", None)
                spectacle.plot_cue(scene, "fly", cid, 0.16, span=0.42,
                                   to={"x": 0.88 if direction > 0 else 0.12, "y": 0.44}, path="arc", height=0.10)
                replies = [cue for cue in scene["timeline"] if cue["do"] == "talk-to" and cue.get("target") == cid]
                if replies and re.search(r"[.!?]\s+\w", line[event.end():]):
                    spectacle.plot_cue(scene, "change-form", cid, 0.58, span=0.12, form=None)
                    forms.pop(cid)
                    for cue in replies:
                        cue["t"] = max(cue["t"], round(scene["duration"] * 0.71, 3))
                        cue["duration"] = min(cue.get("duration", 1.5), scene["duration"] - cue["t"])
            for pid, (mode, owner) in list(owners.items()):
                if mode == "hand" and owner == cid and verbs.PLOT_OBJECTS.get(pid, (None,))[0] == "cloak":
                    owners.pop(pid)
                    remove_objects(scene, {pid})
            if target in actors:
                actors[target]["facing"] = cid
                if actors[target].get("scale", 1) > 1.7:
                    actors[target]["scale"] = 1.7
            spectacle.plot_frame(scene, cid, target, wide=True)
        for event in verbs.ANIMAL_RETURN.finditer(line):
            cid = subject(event.start())
            if cid in forms and cid in actors:
                forms.pop(cid)
                spectacle.plot_cue(scene, "change-form", cid, 0.22, span=0.48, form=None)

        if draft := verbs.DRAFT_TEAM.search(line):
            animal = gods.QUADRUPEDS[(draft["before"] or draft["after"]).lower()]
            spectacle.draft_ride(scene, f"{animal}-drawn-chariot", actors, prop_kinds, animal=animal, cast=cast)
        elif defeated and re.search(r"\b(?:ride|rides|rode) home\b", line, re.I):
            spectacle.draft_ride(scene, "horse-drawn-chariot", actors, prop_kinds)
        recovered = spectacle.plot_objects(scene, prop_kinds, owners, actors, actor_for, subject, matches, names,
                                          bride, wardrobe, last_subject)
        for event in verbs.STRIKE_DOWN.finditer(line):
            cid = subject(event.start())
            if cid in actors and not verbs.hypothetical(line, event.start()):
                strike = next((cue for cue in scene["timeline"] if cue.get("who") == cid and cue["do"] == "strike"), None)
                recovered.setdefault(cid, strike["t"] / scene["duration"] if strike else 0.25)
        for cid, when in recovered.items():
            pieces = wardrobe.get(cid, set())
            baseline = set(cast[cid].get("costume", ()))
            if cid in disguised and pieces - baseline:
                disguised.discard(cid)
                wardrobe[cid] = baseline
                spectacle.plot_cue(scene, "costume", cid, when, span=0.18, costume=sorted(baseline))
        defeated.update(cue["who"] for cue in scene["timeline"] if cue["do"] == "knock-back")
        if matches:
            last_subject = names[matches[0][0].lower()]
        scene["timeline"].sort(key=lambda action: action["t"])
        previous_scene = scene
