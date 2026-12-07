"""Puts what the line names on screen when the staging left it out: the servants, the lions, the swarm, the soul.

The vision check's second most common verdict is "something the narration names is not on screen". After the line's
cast is added (verbs.cast_line) and before tidy, `add` looks for three kinds of missing thing, for any myth:

* a group of people ("servants", "guards", "the dead"): up to three extra people stand beside whoever the line ties
  them to, drawn from the cast's own look for that kind when it has one (a "servant" in the cast) and a plain look
  otherwise. They are new cast members, so `cast` gains them and the episode draws them;
* a group of animals or a swarm ("lions", "wolves", "ravens", "a swarm of evils", "dark shapes"): rigged animals
  where the animator has a rig (wolf), the library prop where it has one (raven, snake), and an icon otherwise;
  a swarm is bat icons in the air with a dark smoke effect, bursting from the box or jar the line opens;
* a library prop the line names ("the hammer", "the veil") that the scene lacks, and the soul as a floating
  glowing light, placed in a free spot beside the person the line ties it to.

For "gather around", "surround" or "swarm over" the group walks (people, wolves) or flies (icons) to its target.
The engine has no crowd rig: people are individual actors, so a crowd is three of them, not thirty. Nothing here edits
a person or prop the staging already placed, except that icons the staging already used for an animal group are moved
in beside the target instead of being doubled.
"""
import re

import gods
import patterns
import story
import verbs

SLOTS = ("far-left", "left", "center-left", "center", "center-right", "right", "far-right")
MAX_EXTRAS = 3
MAX_ACTORS = verbs.MAX_ACTORS
GATHER = re.compile(r"\b(gathers?|gathered|gathering|crowds?|crowded|surrounds?|surrounded|swarms?\s+(?:over|around|at)|"
                    r"swarmed|rush(?:es)?\s+(?:to|toward|towards)|closes? in|around (?:him|her|them|it))\b", re.I)

# Groups of people: (key, words, look). A cast member whose id starts with the key is the group's look.
PEOPLE_GROUPS = [
    ("brother", r"(?:pandavas|(?:\w+ )?brothers)", {"rig": "man", "outfit": "tunic", "colour": "teal"}),
    ("kaurava", r"kauravas", {"rig": "man", "outfit": "armour", "colour": "purple"}),
    ("sage", r"sages|rishis", {"rig": "elder", "outfit": "robe", "colour": "saffron", "beard": True}),
    ("deity", r"gods|deities", {"rig": "man", "outfit": "robe", "colour": "gold"}),
    ("vanara", r"vanaras", {"rig": "man", "head": "monkey", "outfit": "tunic", "colour": "clay",
                            "attachments": ["tail"]}),
    ("servant", r"servants|attendants|maids|maidservants|handmaids",
     {"rig": "man", "outfit": "tunic", "colour": "olive", "accent": "clay", "headwear": "turban", "skin": "brown"}),
    ("guard", r"guards|soldiers|warriors|sentries|sentinels|army|troops|watchmen",
     {"rig": "man", "outfit": "armour", "colour": "grey", "accent": "honey", "headwear": "helmet", "skin": "tan"}),
    ("villager", r"villagers|townsfolk|townspeople|citizens|crowd|onlookers|farmers|workers|peasants|mourners|"
                 r"the people|merchants",
     {"rig": "woman", "outfit": "dress", "colour": "clay", "accent": "brown", "hair": "bun", "skin": "medium"}),
    ("shade", r"the (?:pale )?dead|ghosts|shades|spirits|souls|phantoms|the departed",
     {"rig": "slim", "outfit": "robe", "colour": "grey", "accent": "grey", "hair": "long", "hair_colour": "grey",
      "skin": "light"}),
]
# Groups of animals: plural word -> (how it is drawn, what).
ANIMALS = {"wolves": ("rig", "wolf"), "ravens": ("prop", "raven"), "crows": ("prop", "raven"),
           "snakes": ("prop", "snake"), "serpents": ("prop", "snake"), "lions": ("icon", "lion"),
           "bears": ("icon", "bear"), "deer": ("icon", "deer"), "stags": ("icon", "deer"),
           "horses": ("icon", "horse"), "bulls": ("icon", "ox"), "boars": ("icon", "boar"), "dogs": ("rig", "dog"),
           "birds": ("icon", "bird"), "bees": ("icon", "honeybee"),
           "locusts": ("icon", "fly"), "insects": ("icon", "fly"), "tigers": ("icon", "tiger"),
           "elephants": ("icon", "elephant"), "monkeys": ("icon", "monkey")}
ANIMALS.update({word: ("rig", rig) for word, rig in gods.QUADRUPEDS.items()
                if word.endswith("s") or word in {"deer", "sheep", "oxen", "cattle"}})
FLYERS = {"raven", "bird", "honeybee", "fly", "bat"}
SWARM = re.compile(r"\b(swarms?|flock|dark shapes|evils|horde)\b", re.I)
DARK = re.compile(r"\b(evils?|dark|shadows?|plagues?|curses?|demons?)\b", re.I)
# A swarm bursts out of a prop that opens.
SOURCES = {"box", "jar", "chest", "cauldron", "sack", "basket", "breakable-vase"}
# Prop names that are verbs or figures of speech, or scenery, more often than the thing.
AMBIGUOUS = {"bow", "horn", "ring", "key", "clock", "rock", "bush", "map", "globe", "book", "lamp", "phone", "laptop",
             "mirror", "flower", "letter", "tree", "bed", "chair", "table", "door", "plate", "bowl", "apple", "bread",
             "flask", "potion", "flute", "rocket", "feast", "well", "cart", "boat"}
HEIGHT_MAX = 110
# Objects a possessive can own that no prop kind covers.
THINGS = {"shield", "sword", "spear", "arrow", "helmet", "cloak", "staff", "sandals", "cup", "net", "chain", "rope",
          "robe", "belt", "armour", "armor", "club", "axe", "harp", "ship", "gift", "treasure", "weapon", "pot",
          "head", "throne", "temple", "palace", "wings", "bolt", "thunderbolt", "gold", "apples", "crown", "ring"}


def owned_thing(noun):
    """True when "X's <noun>" names an object (Athena's shield, Pandora's box), not the person's own presence or act
    (Eurydice's footsteps, her return, his voice): a library prop, a thing the animator draws, or an everyday object."""
    noun = (noun or "").lower().strip()
    if not noun:
        return False
    names = {noun, noun[:-1] if noun.endswith("s") and not noun.endswith("ss") else noun}
    return bool(names & (THINGS | _prop_names())) or any(p.search(noun) for _, p in patterns.OBJECT_PATTERNS)


_PROPS = []


def _prop_names():
    if not _PROPS:
        import director
        _PROPS.append(set(director.manifest()["props"]) - {"icon"})
    return _PROPS[0]


def _actors(scene):
    return [a for a in scene.get("actors", []) if not a.get("hidden")]


def _lead(scene, narration, at):
    """The person the line ties something at `at` to: the nearest one named before it, else the first named after
    it, else the first actor."""
    named = sorted((i, n, a) for n, a in enumerate(_actors(scene)) for i in [verbs._named(narration, a["id"])] if i >= 0)
    before = [a for i, _, a in named if i < at]
    if before:
        return before[-1]
    return named[0][2] if named else (_actors(scene) or [None])[0]


def _slot_of(thing):
    at = thing.get("at") if thing else None
    return at if isinstance(at, str) else "center"


def _free_slots(scene, near):
    """Slots nobody and nothing stands in, nearest `near` first."""
    used = {t["at"] for t in [*scene.get("actors", []), *(p for p in scene.get("props", []) if not p.get("on"))]
            if isinstance(t.get("at"), str)}
    here = SLOTS.index(near) if near in SLOTS else 3
    return sorted((s for s in SLOTS if s not in used), key=lambda s: (abs(SLOTS.index(s) - here), s))


def _frame(scene, lead, ids):
    """Medium and close shots on the lead also frame the extras, so they are in the picture."""
    for key in scene.get("camera", []):
        if lead and key.get("shot") in ("medium", "close") and key.get("on") == lead["id"] and not key.get("frame"):
            key["frame"] = [lead["id"], *ids[:2]]
        elif lead and lead["id"] in (key.get("frame") or []):
            key["frame"] = (key["frame"] + [i for i in ids[:2] if i not in key["frame"]])[:5]


def _when(scene, narration, at, span):
    duration = float(scene.get("duration", 5))
    t = duration * (0.12 + 0.55 * at / max(1, len(narration)))
    return round(min(max(0.4, t), max(0.4, duration - span - 0.3)), 2)


def _go(scene, narration, at, ids, walk, target, flying=False):
    """Everyone in `ids` goes to the target together, a beat after the line opens."""
    t = _when(scene, narration, at, 1.6)
    for n, ident in enumerate(ids):
        start = round(t + 0.12 * n, 2)
        scene["timeline"].append({"t": start, "do": "walk-to", "who": ident, "target": target} if walk else
                                 {"t": start, "do": "move", "who": ident, "to": target, "duration": 1.6,
                                  **({"path": "arc"} if flying else {})})


def _place(scene, lead, count, apart):
    """Slots for `count` things: beside the lead, or (for a gathering) as far from it as the frame allows."""
    free = _free_slots(scene, _slot_of(lead))
    return (free[::-1] if apart else free)[:count]


def people(scene, narration, cast, group, match, catalog):
    key, _, look = group
    # A group is at most MAX_EXTRAS people in all, counting any the staging already put there: a staged servant
    # plus three more crowded the scene and hid the people the line is about.
    present = sum(a["id"].startswith(key) for a in scene["actors"])
    room = min(MAX_EXTRAS - present, MAX_ACTORS - len(scene["actors"]))
    if room <= 0 or present >= 2:
        return []
    lead = _lead(scene, narration, match.start())
    gather = bool(GATHER.search(narration[match.start():]))
    slots = _place(scene, lead, room, gather)
    if room > len(slots):
        occupied = {a["at"] for a in scene["actors"] if isinstance(a["at"], str)}
        slots += [slot for slot in SLOTS if slot not in occupied and slot not in slots][:room - len(slots)]
    base = next((v for k, v in cast.items() if k.startswith(key) and "creature" not in v), look)
    ids = []
    taken = {a["id"] for a in scene["actors"]}
    for slot in slots:
        n = 2
        while f"{key}-{n}" in taken:
            n += 1
        ident = key if key not in taken else f"{key}-{n}"
        taken.add(ident)
        cast.setdefault(ident, {**base, "extra": True})
        scene["actors"].append({"id": ident, "at": slot, "scale": 0.75, **({"facing": lead["id"]} if lead else {})})
        ids.append(ident)
    if gather and lead and ids:
        _go(scene, narration, match.start(), ids, True, lead["id"])
    _frame(scene, lead, ids)
    return ids


def category_mention(narration, match):
    """Recognize rules and general statements about a kind of animal."""
    before = re.split(r"[.;!?]|\bbut\b", narration[:match.start()], flags=re.I)[-1]
    after = re.split(r"[.;!?]|\bbut\b", narration[match.end():], flags=re.I)[0]
    return bool(
        re.search(r"\b(?:no (?:place|room) for|no|without|forbids?|bans?|never allows?)\s+(?:any\s+)?$",
                  before, re.I)
        or re.match(r"\s+(?:(?:are|were)\s+(?:not allowed|forbidden|banned)|(?:cannot|must not|may not)\b)",
                    after, re.I)
        or not re.search(r"\b(?:the|these|those|his|her|their|\d+|two|three|four|five)\s*$", before, re.I)
        and re.match(r"\s+(?:are|were)\s+(?!(?:at|in|on|near|outside|inside|under|behind|beside|"
                     r"gathering|running|waiting|standing|coming|walking|fighting)\b)\w+", after, re.I)
    )


def animals(scene, narration, cast, kind, what, match):
    if category_mention(narration, match) or any(
            story.creature_kind(look) == what and not look.get("extra") and
            (look.get("name") or not re.search(r"-\d+$", cid)) for cid, look in cast.items()):
        return []
    if kind == "prop" and any(p.get("kind") == what for p in scene["props"]):
        return []
    if kind == "rig" and sum(a["id"].startswith(what) for a in scene["actors"]) >= 2:
        return []
    lead = _lead(scene, narration, match.start())
    gather = bool(GATHER.search(narration[match.start():]))
    icons = [p for p in scene["props"] if p.get("kind") == "icon" and what in str(p.get("icon", "")).split()]
    if icons:
        # The staging drew them already: bring them in beside the target instead of doubling them.
        for icon, slot in zip(icons, _place(scene, lead, len(icons), False)):
            icon["at"] = slot
        return [p["id"] for p in icons]
    room = MAX_EXTRAS if kind != "rig" else min(MAX_EXTRAS, MAX_ACTORS - len(scene["actors"]))
    ids = []
    for n, slot in enumerate(_place(scene, lead, room, gather), 1):
        ident = f"{what}-{n}"
        if kind == "rig":
            cast.setdefault(ident, {"rig": what})
            scene["actors"].append({"id": ident, "at": slot, "scale": 0.75, **({"facing": lead["id"]} if lead else {})})
        else:
            prop = {"id": ident, "kind": what if kind == "prop" else "icon", "at": slot,
                    "facing": "left" if lead and verbs._x(slot) > verbs._x(lead.get("at")) else "right"}
            if kind == "icon":
                prop.update(icon=what, scale=1.3, float=what in FLYERS)
            scene["props"].append(prop)
        ids.append(ident)
    if gather and lead and ids:
        _go(scene, narration, match.start(), ids, kind == "rig", lead["id"], flying=what in FLYERS)
    _frame(scene, lead, ids)
    return ids


def swarm(scene, narration, match):
    """Shapes in the air that burst out of the box (or from the person) and fly out, or over the person."""
    if any(p.get("kind") == "icon" and p.get("icon") in ("bat", "fly", "honeybee") for p in scene["props"]):
        return []
    lead = _lead(scene, narration, match.start())
    box = next((p for p in scene["props"] if p.get("kind") in SOURCES), None)
    if not box and not lead:
        return []
    dark = bool(DARK.search(narration))
    t = _when(scene, narration, match.start(), 1.6)
    over = bool(re.search(r"\bswarm\w*\s+(over|around|at|toward|towards)\b", narration, re.I))
    # Out of a box they burst into the air around it (some on toward the person, for "swarm over"); with no box
    # they come in from the far side of the frame to the person.
    free = _free_slots(scene, _slot_of(box or lead))
    slots = free[:4] if box else free[::-1][:4]
    ids = []
    for n, slot in enumerate(slots or [_slot_of(box or lead)], 1):
        ident = f"swarm-{n}"
        scene["props"].append({"id": ident, "kind": "icon", "icon": "bat" if dark else "fly", "scale": 0.9,
                               "at": _slot_of(box) if box else slot, "float": True})
        goal = lead["id"] if lead and (not box or over and n % 2) else slot
        scene["timeline"].append({"t": round(t + 0.1 * n, 2), "do": "move", "who": ident, "to": goal,
                                  "duration": 1.6, "path": "arc"})
        ids.append(ident)
    if dark:
        scene["timeline"].append({"t": t, "do": "effect", "kind": "smoke", "from": box["id"] if box else ids[0],
                                  "amount": 40, "colour": "#22222c"})
    _frame(scene, lead, ids)
    return ids


def named_props(scene, narration, catalog):
    """The library prop the line names, when the scene lacks it: placed beside the person the line ties it to."""
    lower = narration.lower()
    present = {p.get("kind") for p in scene["props"]}
    eras = set(catalog["settings"].get(scene["setting"].get("id"), {}).get("eras", ())) if isinstance(
        scene.get("setting"), dict) else set()
    kinds = {k for k, spec in catalog["props"].items() if k != "icon" and k not in AMBIGUOUS
             and spec.get("height", 999) <= HEIGHT_MAX and not spec.get("floats")
             and (not eras or eras & set(spec.get("eras", ())))}
    found = sorted((m.start(), k) for k in kinds - present
                   for m in [next((m for m in re.finditer(rf"\b{re.escape(k)}s?\b(?!['’]s)", lower)
                                   if patterns.word_is_thing(k, lower, m.start())), None)] if m)
    categories = {what for plural, (_, what) in ANIMALS.items()
                  if (match := re.search(rf"\b{plural}\b", narration, re.I)) and category_mention(narration, match)
                  and not re.search(rf"\b{re.escape(what)}\b", narration, re.I)}
    found = [(at, kind) for at, kind in found if kind not in categories]
    hit = patterns.object_kind(narration, catalog)
    if hit in kinds - present - categories and hit not in {k for _, k in found}:
        found.append((lower.find(hit.split("-")[0]), hit))
    if not found:
        return []
    at, kind = sorted(found)[0]  # the line's first object; more would only clutter
    lead = _lead(scene, narration, max(at, 0))
    scene["props"].append({"id": kind, "kind": kind, "at": (_free_slots(scene, _slot_of(lead)) or ["center"])[0]})
    return [kind]


# Everyday words for a thing the library draws under another name: "the tray" is a plate, "a noose" a rope.
ALIASES = {"platter": "plate", "dish": "plate", "loaf": "bread", "noose": "hemp-rope",
           "rope": "hemp-rope", "cup": "goblet", "chalice": "goblet", "wine": "goblet", "mead": "goblet",
           "flagon": "flask", "coin": "coins", "treasure": "chest"}


def aliased_props(scene, narration, catalog):
    """A thing the line names by an everyday word the library knows under another name (tray: plate, noose: rope)."""
    lower = narration.lower()
    present = {p.get("kind") for p in scene["props"]}
    for word, kind in ALIASES.items():
        m = re.search(rf"\b{word}s?\b(?!['’]s)", lower)
        spec = catalog["props"].get(kind)
        if m and spec and kind not in present and not spec.get("floats") and spec.get("height", 999) <= HEIGHT_MAX:
            lead = _lead(scene, narration, m.start())
            scene["props"].append({"id": kind, "kind": kind, "at": (_free_slots(scene, _slot_of(lead)) or ["center"])[0]})
            return [kind]
    return []


# Vehicles: (words, library kind). The rider stands in or on it and it carries them across the frame.
VEHICLES = [(r"chariots?", "chariot"), (r"carts?|wagons?", "cart"),
            (r"boats?|ferry|skiff|raft|galley|ships?|longships?|vessel", "boat"),
            (r"horses?|steeds?|stallions?|pegasus", "saddle-horse")]
DRIVE = re.compile(r"\b(rides?|rode|riding|drives?|drove|driving|rows?|rowed|rowing|sails?|sailed|sailing|steers?|"
                   r"steered|boards?|boarded|mounts?|mounted|gallops?|galloped|climbs?\s+(?:in|into|aboard|onto|on)|"
                   r"stands?\s+in|aboard|carried\s+(?:by|in|on)|in\s+(?:his|her|their|a|the)|on\s+(?:his|her|their))\b",
                   re.I)
# "He rows her across the river": the boat is implied.
ROWING = r"rows?|rowed|rowing|sails?|sailed|sailing|ferr(?:ies|ied|ying)|paddles?|paddled"
# What pulls a chariot, when the line says: "his goat chariot", "her chariot of horses".
DRAFT = {"goat": "goat", "goats": "goat", "horse": "horse", "horses": "horse", "ox": "ox", "oxen": "ox", "deer": "deer",
         "stag": "deer", "stags": "deer", "lion": "lion", "lions": "lion"}


def vehicle(scene, narration, catalog):
    """The chariot, cart, boat or horse the line has someone ride, with the rider in it and the whole thing moving
    across the frame, for any story. A boat or horse carries its rider (the engine moves them together); a chariot or
    cart has no deck to stand on, so the rider is placed in front of it and both travel the same path. Not at sea
    (the director puts people on a boat there), and only when the line names a rider on screen."""
    text = narration or ""
    setting = scene.get("setting") if isinstance(scene.get("setting"), dict) else {}
    if catalog["settings"].get(setting.get("id"), {}).get("water"):
        return []
    eras = set(catalog["settings"].get(setting.get("id"), {}).get("eras", ()))
    for words, kind in VEHICLES + [(ROWING, "boat")]:
        m = re.search(rf"\b(?:{words})\b(?!['’]s)", text, re.I)
        if not m or kind not in catalog["props"]:
            continue
        verb = DRIVE.search(text[max(0, m.start() - 60):m.end()])
        if not verb or (eras and not eras & set(catalog["props"][kind].get("eras", ()))):
            continue
        if kind == "saddle-horse" and not re.search(r"\b(rides?|rode|riding|mounts?|mounted|gallops?|galloped)\b", text,
                                                    re.I):
            continue
        lead = _lead(scene, text, m.start())
        if not lead or lead.get("pose") == "fly" or lead.get("holding"):
            return []
        existing = next((p for p in scene["props"] if p.get("kind") == kind), None)
        slot = _slot_of(lead)
        away = "far-right" if verbs._x(lead.get("at")) < 0.5 else "far-left"
        prop = existing or {"id": kind, "kind": kind, "at": slot}
        if not existing:
            scene["props"].append(prop)
        prop["at"] = slot
        prop.pop("on", None)
        prop["facing"] = "right" if away == "far-right" else "left"
        lead["at"] = slot
        lead["facing"] = away.split("-")[1]
        t = _when(scene, text, m.start(), 2.0)
        span = round(min(3.2, max(1.2, float(scene.get("duration", 5)) - t - 0.5)), 2)
        move = {"do": "move", "to": away, "duration": span}
        if kind in ("boat", "saddle-horse"):
            lead["on"] = prop["id"]
            scene["timeline"].append({"t": t, "who": prop["id"], **move})
        else:
            prop["z"] = -1
            scene["timeline"].append({"t": t, "who": prop["id"], **move})
            scene["timeline"].append({"t": t, "who": lead["id"], **move})
            pull = next((DRAFT[w] for w in re.findall(r"[a-z]+", text.lower()) if w in DRAFT), None)
            if pull and kind == "chariot" and not any(p.get("icon") == pull for p in scene["props"]):
                step = 1 if away == "far-right" else -1
                front = SLOTS[min(len(SLOTS) - 1, max(0, SLOTS.index(slot) + step))] if slot in SLOTS else slot
                scene["props"].append({"id": f"{pull}-draft", "kind": "icon", "icon": pull, "at": front, "scale": 1.3,
                                       "facing": prop["facing"]})
                scene["timeline"].append({"t": t, "who": f"{pull}-draft", **move})
        scene["timeline"].sort(key=lambda a: a["t"])
        return [prop["id"]]
    return []


# A change of look the line states: turned to gold or stone, or a disguise put on. Applied to the person it names.
TURNS = re.compile(r"\b(?:turns?|turned|freez(?:es|ing)|froze|becomes?|became|hardens?|hardened)\s+(?:in)?to\s+"
                   r"(?:a\s+|an\s+)?(?:solid\s+|pure\s+|shining\s+|cold\s+|hard\s+|golden\s+|gold\s+|grey\s+|gray\s+|"
                   r"marble\s+)*(gold|statue|stone|marble)\b|\bpetrif\w+\b", re.I)
DISGUISE = re.compile(r"\b(?:puts?\s+on|pulls?\s+on|dons?|wears?|wore|dress(?:es|ed)\s+(?:as|in)|disguis(?:es|ed)\s+"
                      r"(?:as|himself|herself)|disguised)\b[^.;]{0,50}?\b(bride|bridal|veil|gown|dress|maid|woman)\b|\bin\s+(?:a\s+)?(?:bridal\s+)?(?:veil|gown)\b|\bas\s+(?:a\s+|the\s+)?"
                      r"(bride|maid|woman)\b", re.I)
GAZE = re.compile(r"\b(gaze|meets?|eyes|glance|touch\w*|looks? at)\b", re.I)
KIN = ("daughter", "son", "wife", "husband", "girl", "boy", "child", "king", "queen", "man", "woman")


def looks(scene, narration):
    """Turned to gold or stone, or a disguise put on: the person's look changes in this scene, so the picture shows
    what the line says. Only for a person the line names, and not when the staging already set that look."""
    text = narration or ""
    found = {}
    m = TURNS.search(text)
    if m:
        clause = text[max(text.rfind(c, 0, m.start()) for c in (",", ";", ":", ".")) + 1:m.start()]
        who = [a for a in _actors(scene) if re.search(rf"\b{re.escape(a['id'].replace('-', ' '))}\b(?!['’]s)", clause, re.I)]
        material = "gold" if "gold" in m.group(0).lower() else "stone"
        if len(who) == 1 and not GAZE.search(clause + " " + m.group(0)):
            found[who[0]["id"]] = {"material": material}
        elif not who and re.search(r"\b(she|he)\s*$", clause, re.I):
            # "His daughter runs to hug him, and she turns to gold": the person the earlier clause named, not the lead.
            kin = [a for a in _actors(scene) if a["id"].split("-")[0] in KIN]
            if len(kin) == 1:
                found[kin[0]["id"]] = {"material": material}
    d = DISGUISE.search(text)
    if d and not found:
        near = [(abs(verbs._named(text, a["id"]) - d.start()), a) for a in _actors(scene)
                if verbs._named(text, a["id"]) >= 0]
        target = min(near, key=lambda n: n[0])[1] if near else (_actors(scene) or [None])[0]
        if target:
            found[target["id"]] = {"outfit": "dress", "headwear": "veil" if re.search(r"bride|bridal|veil", text, re.I)
                                   else "headscarf"}
    done = []
    for who, change in found.items():
        current = scene.setdefault("looks", {}).setdefault(who, {})
        if any(k in current for k in change):
            continue
        current.update(change)
        done.append(who)
    return done


def soul(scene, narration):
    """A soul or spirit: a glowing light beside the person it is tied to (no icon draws a soul)."""
    m = re.search(r"\b(?:the|a|his|her|their|its)\s+(?:\w+\s+)?(soul|spirit)\b", narration, re.I)
    if not m or any(p.get("id") == "soul" for p in scene["props"]):
        return []
    lead = _lead(scene, narration, m.start())
    scene["props"].append({"id": "soul", "kind": "icon", "icon": "glowing-star", "float": True, "scale": 1.2,
                           "at": (_free_slots(scene, _slot_of(lead)) or ["center"])[0]})
    scene["timeline"].append({"t": _when(scene, narration, m.start(), 1.0), "do": "effect", "kind": "glow",
                              "from": "soul", "amount": 25})
    return ["soul"]


def add(scene, narration, cast, catalog, allow_empty=False):
    """Adds what the line names and the scene lacks. Returns the ids of everything added."""
    if not isinstance(scene, dict) or "graphic" in scene or (not scene.get("actors") and not allow_empty):
        return []
    scene.setdefault("props", [])
    scene.setdefault("timeline", [])
    text = narration or ""
    added = []
    setting = scene.get("setting") if isinstance(scene.get("setting"), dict) else {}
    if catalog["settings"].get(setting.get("id"), {}).get("water"):
        # Nothing stands on the sea or in the sky: only what floats (a swarm, a soul) can be added.
        m = SWARM.search(text)
        return (swarm(scene, text, m) if m else []) + soul(scene, text)
    for group in PEOPLE_GROUPS:
        m = re.search(rf"\b(?:{group[1]})\b", text, re.I)
        if m:
            collective = next((key for key, words in verbs.GROUPS.items()
                               if re.search(rf"\b(?:{words})\b", m.group(), re.I)), None)
            if collective and verbs.group_members(collective, cast, text):
                continue
            added += people(scene, text, cast, group, m, catalog)
            break
    for word, (kind, what) in ANIMALS.items():
        m = re.search(rf"\b{word}\b", text, re.I)
        if m:
            if what in gods.QUADRUPEDS.values() and verbs.DRAFT_TEAM.search(text):
                continue
            if word == "monkeys" and verbs.group_members("vanaras", cast, text):
                continue
            added += animals(scene, text, cast, kind, what, m)
            break
    m = SWARM.search(text)
    if m and not any(i.startswith(("fly-", "honeybee-")) for i in added):
        added += swarm(scene, text, m)
    added += vehicle(scene, text, catalog)
    looks(scene, text)
    named = named_props(scene, text, catalog)
    return added + soul(scene, text) + named + ([] if named else aliased_props(scene, text, catalog))
