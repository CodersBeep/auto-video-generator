"""Continuity and first appearances for narrated stories."""

import re

import gods

CHANGE = (r"(?:turns?|turned|transforms?|transformed|changes?|changed|shifts?|shifted)\s+(?:back\s+)?into"
          r"|(?:becomes?|became)"
          r"|(?:is|was|are|were)\s+revealed\s+(?:as|to be)"
          r"|reveals?\s+(?:(?:it|him|her)self\s+)?as")
RETURN = (r"(?:returns?|returned|reverts?|reverted|changes?|changed|turns?|turned)\s+"
          r"(?:back\s+)?(?:to|into)\b|resumes?|resumed|regains?|regained|"
          r"(?:takes?|took|assumes?|assumed)\s+(?:on\s+)?(?:the\s+)?form\s+of")
VISUAL_REVEAL = re.compile(r"\b(?:disguise|fur|feathers|scales|skin)\s+"
                           r"(?:slides?|falls?|melts?|fades?|drops?)\s+away\b", re.I)


def form_exclusions(rows, cast):
    """Compute retired forms in script order before staging batches run concurrently."""
    if not cast:
        return {}
    names = "|".join(re.escape(cid).replace(r"\-", r"[- ]") for cid in sorted(cast, key=len, reverse=True))
    name = rf"\b({names})\b"
    change = re.compile(rf"{name}\s+(?:{CHANGE})\s+(?:(?:an?|the)\s+)?{name}", re.I)
    returned = re.compile(rf"\b(?:{RETURN})\s+(?:(?:his|her|its|their|an?|the)\s+)?{name}", re.I)
    returns = re.compile(rf"{name}\s+(?:returns?|returned|reappears?|reappeared)\b(?!\s+(?:back|to|into)\b)", re.I)
    retired, result = {}, {}
    for sid, line, *_ in rows:
        for match in (*returned.finditer(line), *returns.finditer(line)):
            form = match[1].lower().replace(" ", "-")
            previous = retired.pop(form, None)
            if previous:
                while previous in retired:
                    previous = retired[previous]
                retired[previous] = form
        result[sid] = frozenset(retired)
        changes = [m.groups() for m in change.finditer(line)]
        if not changes and (reveal := VISUAL_REVEAL.search(line)):
            before = list(re.finditer(name, line[:reveal.start()], re.I))
            after = re.search(rf"{name}\s+(?:stands?|stood|appears?|appeared|emerges?|emerged)\b", line[reveal.end():], re.I)
            if before and after:
                changes.append((before[-1][1], after[1]))
        for old, new in changes:
            old, new = (form.lower().replace(" ", "-") for form in (old, new))
            if old != new:
                retired.pop(new, None)
                retired[old] = new
                result[sid] = result[sid] - {old, new}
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
