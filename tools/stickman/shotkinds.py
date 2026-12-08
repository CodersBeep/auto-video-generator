"""The shot kinds the reference uses that the first five types cannot show: diagrams, insets, spreading stains,
the underwater cross-section, the cosmic nebula and the festival crowd. Everything here is generic: the words that call
for each, which place and effect the animator draws for it, and how a shot is built from it. shotlist.py calls in.

* diagram: a cosmic diagram with no actors (a sun in a zodiac ring with orbiting planets, an eclipse), optionally with a
  circular portrait inset of the character the sentence names
* inset: the main set with a circle or arch window onto a second set (a treasury seen through a round window) or a
  character's portrait
* spreading-stain (a symbol effect): a dark blot spreading on the ocean or the ground seen from above, for poison and
  corruption
* places: the underwater cross-section, the nebula and the festival shore for sentences that name them
* silhouette crowd: dark rows behind a lit front row, for a crowd or an army gathering
* lineup: a row of figures for a line that places its subject among others ("the sixth avatar of Vishnu", "the youngest
  of five sons", "one of the seven sages"): the others as dark named silhouettes, the subject lit in its place, so the
  reference the line makes is shown instead of the camera staying on the subject
"""
import re

DIAGRAM = "diagram"
INSET = "inset"
STAIN = "spreading-stain"
CROWD = "silhouette-crowd"
LINEUP = "lineup"

DIAGRAM_WORDS = re.compile(r"\b(?:zodiac\w*|planets?|planetary|orbit\w*|solar system|constellations?|astrolog\w+|horoscopes?|"
                           r"celestial (?:sphere|bod(?:y|ies)|map)|nakshatras?|eclipses?)\b", re.I)
ECLIPSE_WORDS = re.compile(r"\b(?:eclipses?|moon|shadow|shadows|covers? the sun|blocks? the sun)\b", re.I)
SPREAD_WORDS = re.compile(r"\b(?:spread\w*|seep\w*|stain\w*|flood\w*|ooze\w*|creep\w*|engulf\w*|taint\w*|pollut\w*|"
                          r"contaminat\w*|corrupt\w*|leak\w*|poisoned|poisons|poisoning|blackened?|darkened?)\b", re.I)
STAIN_CAUSE = re.compile(r"\b(?:poison\w*|halahala|kalakuta|venom\w*|corrupt\w*|taint\w*|blight\w*|plague|curse\w*|"
                         r"darkness|stain\w*|ink|blood)\b", re.I)
WATER_WORDS = re.compile(r"\b(?:ocean|sea|milk|water|waters|waves?|river|lake|flood\w*)\b", re.I)
TOP_DOWN_WORDS = re.compile(r"\b(?:from above|seen from above|overhead|bird'?s[- ]eye|ripples?|concentric|ring after ring)\b", re.I)

UNDERWATER_WORDS = re.compile(r"\b(?:underwater|under ?sea|beneath the (?:waves|sea|ocean|water|surface)|under the (?:sea|ocean|waves|"
                              r"water)|(?:sea|ocean) (?:floor|bed)|bottom of the (?:sea|ocean|lake)|ocean depths|deep sea|"
                              r"dived?|dove|diving|sank|sunk|sinks|drown\w*|submerg\w+|sea ?bed)\b", re.I)
NEBULA_WORDS = re.compile(r"\b(?:before (?:time|creation|the world|the universe)|in the beginning|primordial|nothingness|"
                          r"(?:creation|birth) of the (?:universe|cosmos|world)|universe (?:was|is) born|nebula\w*|cosmic (?:dust|dark\w*|"
                          r"clouds?|swirl\w*)|void|chaos before)\b", re.I)
FESTIVAL_WORDS = re.compile(r"\b(?:kumbh|ghats?|pilgrims?|pilgrimages?|devotees|festivals?|fairs?|bathing in the (?:river|ganga|"
                            r"ganges)|crowds? (?:gather\w*|throng\w*)|thousands (?:of people )?(?:gather\w*|come|flock\w*))\b", re.I)
CROWD_WORDS = re.compile(r"\b(?:crowds?|thousands|multitudes?|hosts?|armies|army|throngs?|pilgrims?|devotees|everyone|"
                         r"all the (?:gods|people|asuras|devas|warriors)|countless)\b", re.I)

INSET_LOOK = re.compile(r"\b(?:inside|within|through (?:a|the) (?:window|gate|door|doorway|portal|arch)|vision|dream\w*|"
                        r"saw|sees|beheld|gaz\w+|peer\w+|glimps\w+|remember\w*|memor(?:y|ies)|showed|shows|revealed?|"
                        r"behind (?:a|the) (?:door|curtain|gate)|opened (?:a|the) (?:door|gate|doors))\b", re.I)
# What the window shows, by the noun the sentence gives: (words, a second set as a {setting id, room} by tradition).
INSET_PLACES = (
    (re.compile(r"\b(?:treasur\w+|vault|riches|hoard|gold(?:en)? coins)\b", re.I), {"room": "treasury"}),
    (re.compile(r"\b(?:throne|court|kingdom|palace)\b", re.I), {"room": "throne"}),
    (re.compile(r"\b(?:heavens?|svarga|paradise|celestial city)\b", re.I), {"id": ("svarga-flat",)}),
    (re.compile(r"\b(?:olympus)\b", re.I), {"id": ("olympus-flat",)}),
    (re.compile(r"\b(?:asgard)\b", re.I), {"id": ("asgard-flat",)}),
    (re.compile(r"\b(?:ocean depths|underwater|beneath the waves|sunken)\b", re.I), {"id": ("ocean-depths",)}),
    (re.compile(r"\b(?:stars|cosmos|universe|nebula|creation)\b", re.I), {"id": ("nebula",)}),
    (re.compile(r"\b(?:underworld|land of the dead|hell|naraka|hel)\b", re.I), {"id": ("underworld-flat", "underworld")}),
    (re.compile(r"\b(?:forest|woods)\b", re.I), {"id": ("forest-dark", "forest")}),
    (re.compile(r"\b(?:ocean|sea|waves)\b", re.I), {"id": ("milk-ocean", "sea")}),
)
HALL_FOR = {"indian": "indian-palace", "greek": "palace", "norse": "norse-hall"}

# Places by the sentence's own words, tried in this order (a sentence that names one is set in it).
SHOT_PLACES = (("ocean-depths", UNDERWATER_WORDS), ("nebula", NEBULA_WORDS), ("ghat-festival", FESTIVAL_WORDS))
PLACES = {"zodiac-diagram", "eclipse-diagram", "ocean-depths", "nebula", "top-down-ocean", "top-down-ground", "ghat-festival"}
DIAGRAM_PLACES = {"zodiac-diagram", "eclipse-diagram"}
NEEDS = {DIAGRAM: DIAGRAM_PLACES, INSET: set()}


def diagram_place(piece, catalog):
    """The diagram a sentence is about: the eclipse for sun, moon and shadow, else the zodiac and planets."""
    place = "eclipse-diagram" if re.search(r"\becl\w+|\bshadow", piece, re.I) or (
        re.search(r"\bmoon\b", piece, re.I) and re.search(r"\bsun\b", piece, re.I)) else "zodiac-diagram"
    return place if place in catalog["settings"] else next((p for p in DIAGRAM_PLACES if p in catalog["settings"]), None)


def stain_place(piece, catalog):
    """Where a spreading stain is seen from above: the ocean when the sentence speaks of water, else the ground."""
    place = "top-down-ocean" if WATER_WORDS.search(piece) else "top-down-ground"
    return place if place in catalog["settings"] else None


def shot_place(piece, catalog):
    """A place that a sentence's own words call for (underwater, the primordial void, a festival shore) or None."""
    for place, words in SHOT_PLACES:
        if place in catalog["settings"] and words.search(piece):
            return place
    return None


def inset_setting(piece, catalog, tradition, current):
    """The second set a window can show for the noun the sentence names, or None. Never the set already on screen."""
    if not INSET_LOOK.search(piece):
        return None
    for words, target in INSET_PLACES:
        if not words.search(piece):
            continue
        if "room" in target:
            base = HALL_FOR.get(str(tradition or "").lower(), "indian-palace")
            if base not in catalog["settings"] or target["room"] not in catalog.get("rooms", {}):
                continue
            return {"id": base, "room": target["room"]}
        found = next((i for i in target["id"] if i in catalog["settings"]), None)
        if found and found != current:
            return {"id": found}
    return None


def hook(plan, piece, cast, catalog, named, tradition=""):
    """Fill `plan` for a sentence that calls for a diagram, a stain or an inset. True when the plan was changed."""
    import shotlist
    settings = catalog["settings"]
    if (STAIN_CAUSE.search(piece) and SPREAD_WORDS.search(piece) and stain_place(piece, catalog)
            and not shotlist.DRINK_WORDS.search(piece)):
        plan.update(type="symbol", effect=STAIN, subject=None, partner=None, gesture=None, place=stain_place(piece, catalog))
        return True
    if DIAGRAM_WORDS.search(piece) and diagram_place(piece, catalog):
        who = next((c for c in named if not cast[c].get("extra")), None)
        plan.update(type=DIAGRAM, place=diagram_place(piece, catalog), subject=("person", who) if who else None,
                    partner=None, gesture=None)
        return True
    if (opening := inset_setting(piece, catalog, tradition, None)) and plan["type"] in ("character", "place"):
        who = next((c for c in named if not cast[c].get("extra")), None)
        kept = plan["subject"] if plan["subject"] and plan["subject"][0] == "person" else None
        plan.update(type=INSET, inset=opening, subject=("person", who) if who else kept, partner=None, gesture=None)
        return True
    if (place := shot_place(piece, catalog)) and plan["type"] in ("character", "place"):
        plan["setting"] = place
        return True
    if TOP_DOWN_WORDS.search(piece) and plan["type"] == "place" and (stain := stain_place(piece, catalog)):
        plan["setting"] = stain
        return True
    return False


def explains_sky(piece, cast, named):
    """A sentence about the heavens themselves (an eclipse, the planets) with no monster in it: a diagram, where one
    that names a demon swallowing the sun is the monster's face (the reference's hook)."""
    monstrous = re.search(r"\b(?:demons?|asuras?|monsters?|dragons?|swallow\w*|devour\w*|rahu|ketu|serpent)\b", piece, re.I)
    beast = any("demon" in str(cast[c].get("role", "")).lower() or "asura" in cast[c].get("groups", []) for c in named)
    return bool(DIAGRAM_WORDS.search(piece)) and not monstrous and not beast


def is_crowd(piece):
    return bool(CROWD_WORDS.search(piece))


def crowd_effect(length):
    """The timeline entry for dark rows standing behind a lit front row."""
    return {"t": 0.1, "do": "effect", "kind": CROWD, "from": {"x": 0.5, "y": 0.8}, "amount": 36,
            "duration": round(length + 2, 2)}


def stain_effect(length):
    return {"t": 0.2, "do": "effect", "kind": STAIN, "from": {"x": 0.5, "y": 0.5}, "amount": 24,
            "duration": round(length + 3, 2)}


def inset_spec(opening, person):
    """The scene's `inset`: a circle window onto a second set, or a portrait medallion of a person."""
    if opening:
        return {"shape": "circle", "at": {"x": 0.68, "y": 0.46}, "size": 0.34, "setting": dict(opening)}
    return {"shape": "circle", "at": {"x": 0.74, "y": 0.66}, "size": 0.2, **({"actor": person} if person else {})}


# --- Lineups ----------------------------------------------------------------------------------------------------

def _god(rig="man", head="human", headwear="kirita"):
    return {"rig": rig, "outfit": "robe", "hair": "short", "headwear": headwear, "skin": "deep-blue", "colour": "yellow",
            "accent": "gold", "hair_colour": "night", "beard": False, "glasses": False, "head": head,
            "attachments": ["bare-chest"], "tradition": "indian"}


# Ordered series a line can count into, by the noun that counts them. Each member: (id, name, look). Silhouettes, so
# only the outline has to tell them apart: the boar and lion heads, the dwarf, the axe-man's topknot.
SERIES = {
    "avatar": [
        ("matsya", "Matsya", _god()), ("kurma", "Kurma", _god("large")), ("varaha", "Varaha", _god("large", "boar")),
        ("narasimha", "Narasimha", _god("large", "lion")), ("vamana", "Vamana", {**_god("child", headwear="none")}),
        ("parashurama", "Parashurama", {**_god(headwear="jata"), "skin": "brown", "beard": True}),
        ("rama", "Rama", _god()), ("krishna", "Krishna", _god()), ("buddha", "Buddha", _god(headwear="none")),
        ("kalki", "Kalki", _god()),
    ],
}
SERIES_WORDS = {"avatar": re.compile(r"\b(?:avatars?|incarnations?) of vishnu\b|\bvishnu'?s \w+ (?:avatar|incarnation)\b", re.I)}
ORDINALS = {w: i + 1 for i, w in enumerate(("first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth",
                                            "ninth", "tenth"))}
NUMBERS = {w: i + 2 for i, w in enumerate(("two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"))}
ORDINAL_SERIES = re.compile(r"\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+(?:avatar|incarnation)\b", re.I)
# "the youngest of five sons", "the third of seven brothers", "one of the seven sages"
OF_GROUP = re.compile(r"\b(youngest|eldest|oldest|last|one|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|"
                      r"tenth)\s+of\s+(?:the\s+|his\s+|her\s+|their\s+)?(two|three|four|five|six|seven|eight|nine|ten)\s+"
                      r"(sons|daughters|brothers|sisters|sages|rishis|children|wives|queens|kings|princes|princesses|"
                      r"warriors|gods|goddesses|brothers?)\b", re.I)


def lineup_of(piece):
    """The row a sentence calls for, or None: {"size", "at" (the subject's 0-based place), "members" (series
    entries, or None for figures like the subject)}."""
    for series, words in SERIES_WORDS.items():
        if (ordinal := ORDINAL_SERIES.search(piece)) and words.search(piece):
            n = ORDINALS[ordinal.group(1).lower()]
            if n >= 2:
                return {"size": n, "at": n - 1, "members": SERIES[series][:n]}
    if found := OF_GROUP.search(piece):
        size, rank = NUMBERS[found.group(2).lower()], found.group(1).lower()
        at = {"youngest": size - 1, "last": size - 1, "eldest": 0, "oldest": 0, "one": size // 2}.get(
            rank, ORDINALS.get(rank, 1) - 1)
        if at < size:
            return {"size": size, "at": at, "members": None}
    return None


def build_lineup(scene, lineup, subject, cast):
    """Stage the row in `scene`: silhouettes for the others (added to the cast when the series brings them), the subject
    lit with its name. Returns the ids to frame."""
    size, at = lineup["size"], lineup["at"]
    step = min(0.14, 0.76 / max(1, size - 1))
    left = 0.5 - step * (size - 1) / 2
    scale = 0.75 if size <= 6 else 0.6
    ids = []
    for i in range(size):
        x = round(left + step * i, 3)
        member = lineup["members"][i] if lineup["members"] else None
        if i == at:
            cid, label = subject, (cast.get(subject, {}).get("name") if lineup["members"] else None)
        elif member:
            cid, label = member[0], member[1]
            if cid not in cast:
                cast[cid] = {**member[2], "name": member[1], "role": "one of a series", "extra": True}
        else:
            cid, label = f"{subject}-peer-{i + 1}", None
            if cid not in cast:
                cast[cid] = {**{k: v for k, v in cast[subject].items() if k not in ("major", "name", "role", "preset")},
                             "name": f"{cast[subject].get('name', subject)}'s kin", "role": "one of a group", "extra": True}
        look = cast[cid]
        actor = {"id": cid, "at": {"x": x}, "pose": "stand", "facing": "right" if x < 0.5 else "left",
                 "scale": round(scale * (1.12 if i == at else 1.0) * (0.8 if look.get("rig") == "large" else 1), 3)}
        if look.get("head", "human") in ("human", "monkey", "bear", "elephant"):
            actor["view"] = "front"
        if i == at:
            actor.update(aura=True, emotion="determined")
        else:
            actor["silhouette"] = True
        if label:
            actor["label"] = label
        scene["actors"].append(actor)
        ids.append(cid)
    return ids
