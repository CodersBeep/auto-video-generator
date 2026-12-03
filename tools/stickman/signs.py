"""Words in the picture: a banner, a stone tablet, a scroll, a signpost, a glowing inscription or floating words.

Like the channel Ricks Clips, a line whose key fact is a short phrase (a rule, a warning, a number, a name, a place)
gets that phrase written in the scene: "NEVER OPEN IT", "3 WISHES", "DO NOT LOOK BACK", "100 YEARS". Mythology has no
screens, so the words live on things of the age: a hanging banner, a carved tablet, an unrolled scroll, a wooden
sign (a painted board in modern times), a temple inscription that glows, or large floating words for a divine
voice, a decree or a count.

The staging model proposes the words (`sign`, 1-4 words) only when they clarify the line, about one scene in three.
This module, called from director.normalise after the line's cast and objects are on screen and before tidy:

* cleans the words (uppercase, at most 4 short words, nothing that reads as a sentence);
* picks the carrier from what the line is about and the setting's era (the carrier must exist in that era);
* places it where nobody stands or walks: the free ground slot farthest from the people, behind them; floating
  words and scrolls hang in the air above or beside the action, well clear of the caption zone at the bottom;
* makes the camera show it: an insert shot on the sign (the animator keeps its whole board in frame) for about two
  seconds, timed to where the line says the words, and then back to the shot that was running.

`thin` keeps signs rare across the whole episode.
"""
import re
import zlib

SIGN_ID = "sign-text"
KINDS = ("banner", "stone-tablet", "scroll-sign", "wooden-sign", "inscription", "floating-words")
GROUND = ("banner", "stone-tablet", "wooden-sign", "inscription")
SLOTS = ("far-left", "left", "center-left", "center", "center-right", "right", "far-right")
SLOT_X = {"far-left": 120, "left": 300, "center-left": 470, "center": 640, "center-right": 810, "right": 980,
          "far-right": 1160}
PREFERRED = ("left", "right", "center-left", "center-right", "center")  # the far edges cut a wide sign off
MAX_WORDS = 4
MAX_LENGTH = 24
MIN_GAP = 3  # a sign every third scene at most
SHOW_FOR = 2.2  # seconds the camera stays on the sign: time to read 1-4 words
GROUND_SCALE = 0.8

NUMBER = re.compile(r"\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|twice|thrice|once|"
                    r"seven|dozen|million)\b", re.I)
VOICE = re.compile(r"\b(voice|booms?|boomed|thunders?|thundered|declares?|declared|decree[sd]?|proclaims?|"
                   r"proclaimed|commands?|commanded|announces?|announced|echoes|echoed|cries|cried|roars?|roared|"
                   r"calls? out|called out|from the sky|from the heavens|heavens)\b", re.I)
SACRED = re.compile(r"\b(prophec\w+|oracle|curse[sd]?|fate|destiny|doom|sacred|holy|divine|rune[s]?|carved|engraved|"
                    r"inscri\w+|mantra|prayer|blessing|boon|vow|temple|shrine|altar)\b", re.I)
LAW = re.compile(r"\b(law|laws|rule[sd]?|commandment|forbid\w*|forbidden|taboo|oath|sworn|swear|swore|never|"
                 r"must not|mustn't|do not|don't|tomb|grave|warning|warn\w*|beware)\b", re.I)
MESSAGE = re.compile(r"\b(letter|message|messenger|pact|contract|bargain|promise[sd]?|summons|summoned|list|scroll|"
                     r"writes?|wrote|written|reads?|read|decree|treaty|riddle|answer|question)\b", re.I)
PLACE = re.compile(r"\b(gate|gates|road|path|bridge|crossroads|border|entrance|enters?|entered|arrives?|arrived|"
                   r"journeys?|travel\w*|realm|kingdom|city|village|land of|world of|forest|mountain|river|sea)\b", re.I)
EVENT = re.compile(r"\b(feast|festival|wedding|tournament|contest|battle|war|army|armies|siege|banquet|coronation|"
                   r"celebrat\w+|king|queen|court)\b", re.I)


# A physical carrier or an explicit act of reading/writing is required in stories.
STORY_WRITING = (
    (re.compile(r"\b(?:letters?|scrolls?|manuscripts?|parchment|writes?|wrote|written)\b", re.I),
     ("scroll-sign", "wooden-sign")),
    (re.compile(r"\b(?:inscriptions?|runes?|engravings?|carv(?:es?|ed|ing) (?:a |the )?prophecy|engraved words|"
                r"carved words|carved decree|inscribed)\b", re.I), ("inscription", "stone-tablet")),
    (re.compile(r"\b(?:reads? (?:aloud )?(?:the |a )?(?:words|text|message|decree|prophecy)|"
                r"(?:words|text|message|decree|prophecy) on (?:the |a )?(?:wall|stone|tablet|board))\b", re.I),
     ("stone-tablet", "wooden-sign")),
)


def story_carrier(narration, scene, catalog):
    eras = _eras(scene, catalog)
    return next((kind for pattern, kinds in STORY_WRITING if pattern.search(narration)
                 for kind in kinds if _exists_in(kind, eras, catalog)), None)


def drop_story_signs(scene):
    ids = {p["id"] for p in scene.get("props", []) if p.get("kind") in KINDS}
    if not ids:
        return
    scene["camera"] = [key for key in scene.get("camera", [])
                       if key.get("shot") != "insert" or key.get("on") not in ids]
    _drop(scene, ids)
    if not scene["camera"] or scene["camera"][0]["t"] > 0:
        scene["camera"].insert(0, {"t": 0, "shot": "wide"})


def clean(text):
    """Uppercase words of a sign, or None: 1-4 short words, no sentence, no stray symbols."""
    if not isinstance(text, str):
        return None
    words = re.sub(r"[^\w\s'’!?%+\-]", " ", text.replace("_", " ")).upper().split()
    words = [w.strip("-") for w in words if w.strip("-")]
    if not words or len(words) > MAX_WORDS:
        return None
    result = " ".join(words)
    return result if len(result) <= MAX_LENGTH and re.search(r"[A-Z0-9]", result) else None


def _x(at):
    if isinstance(at, str):
        return SLOT_X.get(at, 640)
    if isinstance(at, dict):
        return float(at.get("x", 0.5)) * 1280
    return 640


def _eras(scene, catalog):
    spec = catalog["settings"].get((scene.get("setting") or {}).get("id"), {})
    return set(spec.get("eras") or ())


def _exists_in(kind, eras, catalog):
    spec = catalog["props"].get(kind)
    return bool(spec) and (not eras or bool(eras & set(spec.get("eras") or ())))


def carrier(text, narration, scene, catalog):
    """The kind of thing the words are written on: chosen by what the line is about, then by era."""
    eras = _eras(scene, catalog)
    old = not eras or bool(eras & {"ancient", "medieval"})
    if NUMBER.search(text) or (VOICE.search(narration) and not LAW.search(narration)):
        order = ["floating-words"]
    elif SACRED.search(narration):
        order = ["inscription", "stone-tablet"]
    elif MESSAGE.search(narration):
        order = ["scroll-sign", "wooden-sign"]
    elif LAW.search(narration):
        order = ["stone-tablet", "wooden-sign", "banner"]
    elif PLACE.search(narration):
        order = ["wooden-sign", "banner"]
    elif EVENT.search(narration):
        order = ["banner", "wooden-sign"]
    else:
        order = [("banner", "wooden-sign", "stone-tablet")[zlib.crc32(str(scene.get("id")).encode()) % 3]]
    for kind in order + (["wooden-sign"] if not old else []) + ["floating-words"]:
        if _exists_in(kind, eras, catalog):
            return kind
    return None


def _positions(scene):
    """Stage x of everyone and everything the scene puts on the floor, including where people walk to."""
    spots = {t["id"]: _x(t.get("at")) for t in list(scene.get("actors", [])) + list(scene.get("props", []))
             if not t.get("on")}
    xs = list(spots.values())
    for actor in scene.get("actors", []):  # a giant fills more of the floor: count it as standing a slot wider
        if actor.get("scale", 1) > 1.5 and not actor.get("on"):
            xs += [spots[actor["id"]] - 150, spots[actor["id"]] + 150]
    for action in scene.get("timeline", []):
        target = action.get("target") if action.get("do") in ("walk-to", "run-to") else action.get("to")
        if isinstance(target, str):
            name = target.split(".")[0]
            if name in spots:
                xs.append(spots[name])
            elif target in SLOT_X:
                xs.append(SLOT_X[target])
        elif isinstance(target, dict):
            xs.append(_x(target))
    return xs


def free_slot(scene):
    """The ground slot farthest from everyone, preferring the middle slots (a far-edge sign gets cut by the frame)."""
    xs = _positions(scene)
    pool = PREFERRED + tuple(s for s in SLOTS if s not in PREFERRED)
    best = max(pool, key=lambda s: (min((abs(SLOT_X[s] - x) for x in xs), default=999) - (0 if s in PREFERRED else 300)))
    return best


def _timing(text, narration, duration):
    """When the camera goes to the sign: where the line says the words, else a third of the way in."""
    words = [w for w in re.findall(r"[a-z0-9']+", text.lower()) if len(w) > 2]
    lower = narration.lower()
    spots = [lower.find(w) for w in words if lower.find(w) >= 0]
    share = min(spots) / max(len(lower), 1) if spots else 0.3
    start = max(0.6, duration * share * 0.9)
    return round(max(0.6, min(start, duration - 1.6)), 2)


def _drop(scene, ids):
    """Removes props (and what points at them) from a scene."""
    ids = set(ids)
    if not ids:
        return
    scene["props"] = [p for p in scene.get("props", []) if p["id"] not in ids]
    for actor in scene.get("actors", []):
        if actor.get("holding") in ids:
            actor.pop("holding")
    refs = lambda ref: isinstance(ref, str) and ref.split(".")[0] in ids  # noqa: E731
    scene["timeline"] = [a for a in scene.get("timeline", [])
                         if not any(refs(a.get(f)) for f in ("who", "target", "to", "from", "on"))]
    for key in scene.get("camera", []):
        if refs(key.get("on")):
            key.pop("on")
        if key.get("frame"):
            key["frame"] = [r for r in key["frame"] if not refs(r)] or None
            if key["frame"] is None:
                key.pop("frame")


def add(scene, text, narration, catalog, *, story=False):
    """Writes `text` into the scene on a carrier, and has the camera show it. Returns the sign's prop id or None.

    Props of a sign kind that carry no words (the staging or an object lookup drew a "banner") are removed first:
    only this function places signs, because only it knows the words.
    """
    if not isinstance(scene, dict) or scene.get("graphic"):
        return None
    if story:
        drop_story_signs(scene)
    else:
        _drop(scene, [p["id"] for p in scene.get("props", []) if p.get("kind") in KINDS and not p.get("text")])
    words = clean(text)
    if not words or any(p["id"] == SIGN_ID for p in scene.get("props", [])):
        return None
    kind = story_carrier(narration or "", scene, catalog) if story else carrier(words, narration or "", scene, catalog)
    if not kind:
        return None
    sign = {"id": SIGN_ID, "kind": kind, "text": words}
    if kind in GROUND:
        sign.update(at=free_slot(scene), scale=GROUND_SCALE, z=-1)
    elif kind == "scroll-sign":
        sign.update(at={"x": round(SLOT_X[free_slot(scene)] / 1280, 3), "y": 0.62})
    else:  # floating words hang above the heads, centred, far from the captions along the bottom
        sign.update(at={"x": 0.5, "y": 0.36}, z=2)
    scene["props"].append(sign)
    duration = float(scene.get("duration") or 6)
    start = _timing(words, narration or "", duration)
    if start > 0.9:  # it appears as the camera goes to it
        scene.setdefault("timeline", []).append({"t": round(start - 0.5, 2), "do": "show", "who": SIGN_ID,
                                                  "duration": 0.4})
        sign["hidden"] = True
    _camera(scene, start, min(SHOW_FOR, max(1.0, duration - start - 0.3)))
    scene["timeline"].sort(key=lambda a: a["t"])
    return SIGN_ID


def _camera(scene, start, hold):
    """An insert shot on the sign from `start` for `hold` seconds, then back to the shot that was running."""
    keys = sorted(scene.get("camera") or [{"t": 0, "shot": "wide"}], key=lambda k: k["t"])
    running = next((k for k in reversed(keys) if k["t"] <= start), keys[0])
    end = round(start + hold, 2)
    keep = [k for k in keys if k["t"] < start - 0.3 or k["t"] > end + 0.3]
    keys = keep + [{"t": round(start, 2), "shot": "insert", "on": SIGN_ID, "ease": "settle"}]
    if end < float(scene.get("duration") or 6) - 0.4:
        back = {k: v for k, v in running.items() if k != "t"}
        keys.append({**back, "t": end})
    keys = sorted(keys, key=lambda k: k["t"])
    if keys[0]["t"] > 0:
        keys.insert(0, {"t": 0, "shot": "wide"})
    scene["camera"] = keys[:7]


def thin(scenes, gap=MIN_GAP):
    """Keeps signs rare: a scene gets one only when none of the previous gap-1 scenes did."""
    last = None
    for i, scene in enumerate(scenes):
        if not any(p["id"] == SIGN_ID for p in scene.get("props", [])):
            continue
        if last is not None and i - last < gap:
            _drop(scene, [SIGN_ID])
            scene["camera"] = [k for k in scene["camera"] if k.get("shot") != "insert" or k.get("on")] or [
                {"t": 0, "shot": "wide"}]
            if scene["camera"][0]["t"] > 0:
                scene["camera"].insert(0, {"t": 0, "shot": "wide"})
        else:
            last = i
