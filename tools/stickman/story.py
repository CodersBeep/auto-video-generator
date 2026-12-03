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
VISUAL_REVEAL = re.compile(r"\b(?:disguise|fur|feathers|scales|skin)\s+"
                           r"(?:(?:begins?|starts?)\s+to\s+)?(?:slides?|falls?|melts?|fades?|drops?)\s+away\b", re.I)


def form_exclusions(rows, cast):
    """Compute retired forms in script order before staging batches run concurrently."""
    if not cast:
        return {}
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
    returns = re.compile(rf"{name}\s+(?:returns?|returned|reappears?|reappeared)\b(?!\s+(?:back|to|into)\b)", re.I)
    recognition = re.compile(rf"\b(?:recogni[sz]es?|recogni[sz]ed)\b[^.;!?]*?{name}"
                             rf"[^.;!?]*?\bin\s+(?:the|an?|his|her|its)\s+{name}"
                             r"(?:['’]s\s+(?:[\w-]+\s+){0,2}(?:form|shape|guise|body)\b|(?!['’]s))", re.I)
    replacement = re.compile(rf"{name}\s+(?:is|was)\s+gone[;,.:]\s*(?:and\s+)?{name}"
                             r"[^.;!?]*?\bin\s+(?:its|his|her)\s+place\b", re.I)
    hidden = re.compile(rf"{name}\s+(?:hid|hides|concealed|conceals)\s+(?:an?|the)\s+(?:god|goddess|deity)\b", re.I)
    animals = {cid for cid, look in cast.items() if look.get("creature") or
               (look.get("rig") or cid) in FORM_ALIASES}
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


def remove_forms(scene, retired, cast):
    """Remove retired actors and creature props and clear their scene references."""
    removed = {a["id"] for a in scene.get("actors", []) if a["id"] in retired}
    props = scene.get("props", [])
    creature_kinds = {cast[cid].get("creature") for cid in retired}
    removed.update(p["id"] for p in props if p["id"] in retired or p.get("kind") in creature_kinds)
    if not removed:
        return
    scene["actors"] = [a for a in scene["actors"] if a["id"] not in removed]
    scene["props"] = [p for p in props if p["id"] not in removed]

    def missing(ref):
        return isinstance(ref, str) and ref.split(".")[0] in removed

    for thing in scene["actors"] + scene["props"]:
        for key in ("on", "holding", "facing"):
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
                             if a["do"] == "show" and a.get("who") == cid), default=scene["duration"])
            if start < scene["duration"]:
                scene.setdefault("character_titles", []).append({**titles[cid], "start": start})
                seen.add(cid)
