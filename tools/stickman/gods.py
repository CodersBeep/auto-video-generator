"""How the gods and heroes of Indian, Greek and Norse myth look, so every video draws them the same, recognisable way.

The cast model designs characters freely; when a character's id names a figure in this table, the figure's
defining features (head, skin, headwear, body extras, colours) replace the model's guesses, and its signature item
goes in the cast entry as "item". The patterns put that item in the figure's hand (Thor strikes with his hammer
even when the line does not mention it). Matching is on the character id only, as with the elephant head, so a
look never spreads to the wrong person.
"""

import json
import re
from functools import lru_cache
from pathlib import Path

ENSEMBLE_FIGURES = (
    "yudhishthira", "yudhisthira", "bhima", "bheema", "arjuna", "nakula", "sahadeva", "draupadi",
    "karna", "duryodhana", "duhshasana", "dushasana", "vikarna", "bhishma", "drona", "kunti",
    "gandhari", "kumbhakarna", "vibhishana", "sugriva", "lakshmana", "rama", "sita", "hanuman", "ravana",
)

# (id pattern, look, signature item: a prop kind in the animator's library)
FIGURES = [
    # Creature forms precede broad matches such as "giant".
    (r"^(?:polyphemus|cyclops|cyclops-giant)$", {"rig": "cyclops"}, None),
    (r"^(?:golem|stone-golem)$", {"rig": "stone-golem"}, None),
    (r"^(?:giant-spider|spider-giant)$", {"rig": "giant-spider"}, None),
    (r"^(?:griffin|gryphon)$", {"rig": "griffin"}, None),
    # Indian (Hindu)
    (r"(?:^|-)(?:yudhishthira|yudhisthira)(?:$|-)", {"rig": "man", "outfit": "robe", "colour": "white", "accent":
        "#78394c", "hair": "short", "hair_colour": "night", "beard": True, "headwear": "none"}, "staff"),
    (r"(?:^|-)(?:bhima|bheema)(?:$|-)", {"rig": "large", "outfit": "tunic", "colour": "saffron", "accent":
        "white", "scale": 1.15}, "mace"),
    (r"(?:^|-)(?:nakula)(?:$|-)", {"rig": "man", "outfit": "tunic", "colour": "teal", "accent": "white", "hair":
        "short", "beard": False, "headwear": "none"}, None),
    (r"(?:^|-)(?:sahadeva|sahadev)(?:$|-)", {"rig": "man", "outfit": "tunic", "colour": "blue", "accent": "white",
        "hair": "short", "beard": False, "headwear": "none"}, None),
    (r"(?:^|-)(?:draupadi|panchali)(?:$|-)", {"rig": "woman", "outfit": "sari", "colour": "red", "accent": "gold",
        "hair": "long"}, None),
    (r"(?:^|-)(?:karna)(?:$|-)", {"rig": "man", "outfit": "armour", "colour": "gold", "accent": "red"}, None),
    (r"(?:^|-)(?:duryodhana|duryodhan)(?:$|-)", {"rig": "large", "outfit": "armour", "colour": "purple", "accent":
        "gold", "headwear": "mukut"}, "mace"),
    (r"(?:^|-)(?:duhshasana|dushasana)(?:$|-)", {"rig": "man", "outfit": "armour", "colour": "red", "accent":
        "gold"}, None),
    (r"(?:^|-)(?:bhishma|bheeshma)(?:$|-)", {"rig": "elder", "outfit": "armour", "colour": "white", "accent":
        "steel", "beard": True, "hair_colour": "white"}, "bow"),
    (r"(?:^|-)(?:drona|dronacharya)(?:$|-)", {"rig": "elder", "outfit": "robe", "colour": "saffron", "accent":
        "brown", "beard": True, "hair": "bun", "hair_colour": "grey"}, "bow"),
    (r"(?:^|-)(?:kunti)(?:$|-)", {"rig": "woman", "outfit": "sari", "colour": "purple", "accent": "gold", "hair":
        "bun"}, None),
    (r"(?:^|-)(?:gandhari)(?:$|-)", {"rig": "woman", "outfit": "sari", "colour": "blue", "accent": "gold",
        "headwear": "veil"}, None),
    (r"(?:^|-)(?:kumbhakarna|kumbhakarn)(?:$|-)", {"rig": "large", "outfit": "armour", "colour": "blue", "accent":
        "gold", "giant": True, "beard": True}, None),
    (r"(?:^|-)(?:vibhishana|vibhishan)(?:$|-)", {"rig": "man", "outfit": "robe", "colour": "green", "accent":
        "gold", "headwear": "mukut"}, None),
    (r"(?:^|-)(?:sugriva|sugreeva)(?:$|-)", {"rig": "large", "outfit": "tunic", "colour": "orange", "accent":
        "gold", "head": "monkey", "headwear": "mukut", "attachments": ["tail"]}, "mace"),
    (r"(?:^|-)(?:vali|bali)(?:$|-)", {"rig": "large", "outfit": "tunic", "colour": "brown", "accent": "gold",
        "head": "monkey", "attachments": ["tail"]}, "mace"),
    (r"ganesh|ganapati|vinayak|gajanan", {"rig": "large", "head": "elephant", "headwear": "mukut", "outfit": "robe",
                                          "colour": "saffron", "accent": "red", "skin": "tan"}, "modak"),
    (r"shiva|mahadev|shankar|rudra|nataraj", {"force_accent": "#76baff", "rig": "man", "skin": "blue", "headwear": "jata", "outfit": "tunic",
                                              "colour": "brown", "accent": "grey", "hair": "long",
                                              "attachments": ["serpent", "third-eye"]}, "trident"),
    (r"parvati|uma\b|gauri", {"rig": "woman", "outfit": "sari", "colour": "red", "accent": "gold", "hair": "bun",
                              "headwear": "mukut", "skin": "medium"}, "lotus"),
    (r"durga", {"rig": "woman", "outfit": "sari", "colour": "red", "accent": "gold", "hair": "long", "headwear": "mukut",
                "attachments": ["extra-arms"]}, "trident"),
    (r"^kali$|^kali-|-kali$|\bkali\b(?!-?ya)", {"force_accent": "#ff8739", "rig": "woman", "outfit": "dress", "colour": "red", "accent": "night", "hair": "long", "skin": "dark",
               "attachments": ["extra-arms"]}, "sword"),
    (r"vishnu|narayan", {"rig": "man", "skin": "blue", "headwear": "mukut", "outfit": "robe", "colour": "yellow",
                         "accent": "gold", "hair": "long", "attachments": ["extra-arms"]}, "chakra"),
    (r"lakshmi|laxmi", {"rig": "woman", "outfit": "sari", "colour": "red", "accent": "gold", "hair": "long",
                        "headwear": "mukut", "attachments": ["extra-arms"]}, "lotus"),
    (r"saraswati", {"rig": "woman", "outfit": "sari", "colour": "white", "accent": "gold", "hair": "long",
                    "headwear": "mukut"}, "book"),
    (r"brahma\b|^brahma", {"rig": "elder", "beard": True, "hair_colour": "grey", "headwear": "mukut", "outfit": "robe",
                  "colour": "red", "accent": "gold", "attachments": ["extra-arms"]}, "book"),
    (r"krishna|govind|gopal", {"rig": "man", "skin": "blue", "headwear": "peacock-crown", "outfit": "robe",
                               "colour": "yellow", "accent": "teal", "hair": "long"}, "flute"),
    (r"balaram", {"rig": "large", "skin": "light", "headwear": "mukut", "outfit": "tunic", "colour": "blue",
                  "accent": "gold"}, "mace"),
    (r"^rama?$|^ram-|^rama-|ramachandra|^lord-rama", {"rig": "man", "skin": "blue", "headwear": "mukut", "outfit": "tunic",
                                                  "colour": "saffron", "accent": "gold", "hair": "long"}, "bow"),
    (r"lakshman", {"rig": "man", "skin": "light", "headwear": "mukut", "outfit": "tunic", "colour": "yellow",
                   "accent": "gold", "hair": "long"}, "bow"),
    (r"^sita|janaki", {"rig": "woman", "outfit": "sari", "colour": "yellow", "accent": "red", "hair": "long",
                       "skin": "medium"}, None),
    (r"jambavan|jambavant", {"rig": "large", "head": "bear", "outfit": "robe", "colour": "brown", "accent": "gold",
                              "headwear": "mukut"}, None),
    (r"garuda", {"rig": "man", "head": "bird", "outfit": "armour", "colour": "red", "accent": "gold", "headwear": "mukut",
                 "attachments": ["wings"]}, None),
    (r"jatayu|sampati", {"rig": "elder", "head": "bird", "outfit": "robe", "colour": "brown", "accent": "grey",
                         "attachments": ["wings"]}, None),
    (r"nandi", {"rig": "large", "head": "bull", "outfit": "tunic", "colour": "white", "accent": "gold"}, None),
    (r"narasimha|narsimha|narsingh", {"force_accent": "#ff8739", "rig": "large", "head": "lion", "outfit": "armour", "colour": "saffron",
                                      "accent": "gold", "headwear": "mukut", "attachments": ["extra-arms"]}, None),
    (r"sharabha|sharaba", {"force_accent": "#76baff"}, None),
    (r"shani|saturn", {"force_accent": "#a68aff"}, None),
    (r"varaha", {"rig": "large", "head": "boar", "outfit": "robe", "colour": "blue", "accent": "gold",
                 "headwear": "mukut"}, None),
    (r"hayagriva", {"rig": "man", "head": "horse", "outfit": "robe", "colour": "white", "accent": "gold",
                    "headwear": "mukut"}, "book"),
    (r"hanuman|maruti|anjaneya", {"rig": "man", "head": "monkey", "headwear": "mukut", "outfit": "tunic",
                                  "colour": "red", "accent": "gold", "attachments": ["tail"]}, "mace"),
    (r"ravana|ravan", {"force_accent": "#f4be53", "rig": "large", "outfit": "armour", "colour": "night", "accent": "gold", "headwear": "crown",
                       "beard": True, "skin": "brown"}, "sword"),
    (r"(?:^|-)indra(?:$|-)", {"force_accent": "#ffd36a", "rig": "man", "headwear": "mukut", "outfit": "armour", "colour": "gold",
                "accent": "white", "skin": "light", "hair": "bun", "hair_colour": "night", "beard": False,
                "aura": True, "head": "human", "attachments": [], "glasses": False}, "lightning"),
    (r"^(?:lord-|god-)?dharma(?:raja)?$",
        {"rig": "elder", "outfit": "robe", "colour": "#f2e4c7", "accent": "#b5a080", "headwear": "none",
         "hair": "short", "hair_colour": "#98745b", "beard": False, "skin": "tan", "aura": True,
         "head": "human", "attachments": [], "glasses": False}, None),
    (r"kubera|kuber", {"rig": "large", "headwear": "mukut", "outfit": "robe", "colour": "green", "accent": "gold",
                       "beard": True}, "money-bag"),
    (r"arjun", {"rig": "man", "headwear": "mukut", "outfit": "armour", "colour": "white", "accent": "gold",
                "hair": "long"}, "bow"),
    (r"(?:^|-)yama(?:raj)?(?:$|-)", {"rig": "large", "skin": "dark", "headwear": "crown",
         "outfit": "robe", "colour": "#741f36", "accent": "gold", "hair": "long", "hair_colour": "night",
         "beard": True, "head": "human", "attachments": [], "aura": True, "glasses": False,
         "force_accent": "#a68aff"}, "mace"),
    # Greek
    (r"zeus", {"rig": "elder", "beard": True, "hair_colour": "grey", "headwear": "laurel", "outfit": "robe",
               "colour": "white", "accent": "gold"}, "lightning"),
    (r"^hera$", {"rig": "woman", "headwear": "crown", "outfit": "robe", "colour": "purple", "accent": "gold",
             "hair": "bun"}, None),
    (r"poseidon", {"force_accent": "#73cfff", "rig": "large", "beard": True, "hair_colour": "night", "headwear": "crown", "outfit": "robe",
                   "colour": "teal", "accent": "gold", "hair": "long"}, "trident"),
    (r"hades", {"force_accent": "#ac82fa", "rig": "man", "beard": True, "headwear": "crown", "outfit": "robe", "colour": "night", "accent": "purple",
                "skin": "light", "aura": True}, "bident"),
    (r"athena|athene", {"rig": "woman", "headwear": "helmet", "outfit": "armour", "colour": "white", "accent": "bronze",
                        "hair": "long"}, "spear"),
    (r"apollo", {"force_accent": "#ffd36a", "rig": "slim", "headwear": "laurel", "outfit": "tunic", "colour": "gold", "accent": "white",
                 "hair": "curly", "hair_colour": "blonde"}, "bow"),
    (r"artemis", {"rig": "woman", "outfit": "tunic", "colour": "green", "accent": "white", "hair": "ponytail",
                  "hair_colour": "brown"}, "bow"),
    (r"hermes", {"rig": "slim", "headwear": "winged-helmet", "outfit": "tunic", "colour": "honey", "accent": "white",
                 "hair": "curly"}, None),
    (r"aphrodite|venus", {"rig": "woman", "outfit": "dress", "colour": "pink", "accent": "gold", "hair": "long",
                          "hair_colour": "blonde"}, "flower"),
    (r"ares\b|^ares", {"force_accent": "#ff8739", "rig": "large", "headwear": "helmet", "outfit": "armour", "colour": "red", "accent": "bronze",
                       "beard": True}, "sword"),
    (r"demeter", {"rig": "woman", "outfit": "robe", "colour": "green", "accent": "gold", "hair": "bun",
                  "headwear": "laurel"}, "sack"),
    (r"dionysus|bacchus", {"rig": "man", "headwear": "laurel", "outfit": "robe", "colour": "purple", "accent": "green",
                           "hair": "curly", "beard": True}, "goblet"),
    (r"medusa|gorgon", {"force_accent": "#bc8aff", "rig": "woman", "headwear": "snakes", "outfit": "dress", "colour": "green", "accent": "gold"},
     None),
    (r"perseus", {"rig": "man", "outfit": "tunic", "colour": "blue", "accent": "gold", "hair": "curly"},
     "mirror-shield"),
    (r"heracles|hercules", {"rig": "large", "outfit": "tunic", "colour": "honey", "accent": "brown", "beard": True,
                            "hair": "curly"}, "mace"),
    (r"pandora", {"rig": "woman", "outfit": "robe", "colour": "white", "accent": "honey", "hair": "long"}, None),
    (r"midas", {"rig": "large", "headwear": "crown", "outfit": "robe", "colour": "purple", "accent": "gold",
                "beard": True}, None),
    (r"minotaur|asterion", {"rig": "large", "head": "bull", "outfit": "tunic", "colour": "brown", "accent": "red"}, None),
    # Norse
    (r"(?:^|-)hel(?:$|-)", {"rig": "woman", "skin": "light", "headwear": "crown", "outfit": "robe",
         "colour": "night", "accent": "steel", "hair": "long", "hair_colour": "night",
         "head": "human", "attachments": ["split-face"], "aura": True}, None),
    (r"^thor(?:$|-)", {"force_accent": "#86c7ff", "rig": "large", "headwear": "none", "outfit": "tunic", "colour": "red",
                       "accent": "steel", "hair": "long", "hair_colour": "ginger", "beard": True}, "hammer"),
    (r"odin|woden|allfather", {"rig": "elder", "headwear": "hat", "outfit": "coat", "colour": "grey", "accent": "night",
                               "beard": True, "hair_colour": "grey", "attachments": ["eye-patch"]}, "spear"),
    (r"loki", {"force_accent": "#af8bff", "rig": "slim", "outfit": "tunic", "colour": "green", "accent": "black", "hair": "long",
               "hair_colour": "night", "beard": False}, None),
    (r"freyja|freya", {"rig": "woman", "outfit": "dress", "colour": "gold", "accent": "white", "hair": "long",
                       "hair_colour": "blonde", "costume": ["necklace", "cloak"]}, None),
    (r"frigg", {"rig": "woman", "outfit": "robe", "colour": "blue", "accent": "white", "hair": "bun",
                "hair_colour": "blonde", "headwear": "crown"}, None),
    (r"baldr|balder", {"rig": "slim", "outfit": "robe", "colour": "white", "accent": "gold", "hair": "long",
                       "hair_colour": "blonde"}, None),
    (r"heimdall", {"rig": "man", "headwear": "helmet", "outfit": "armour", "colour": "white", "accent": "gold",
                   "beard": True}, "horn"),
    (r"tyr\b|^tyr", {"rig": "man", "headwear": "winged-helmet", "outfit": "armour", "colour": "night", "accent": "steel",
                     "beard": True}, "sword"),
    (r"freyr|frey\b", {"rig": "man", "outfit": "tunic", "colour": "green", "accent": "gold", "hair": "long",
                       "hair_colour": "blonde"}, "sword"),
    (r"thrym", {"rig": "large", "outfit": "tunic", "colour": "#394d62", "accent": "gold",
                "headwear": "crown", "hair": "bald", "hair_colour": "grey", "beard": True,
                "skin": "blue", "giant": True}, None),
    (r"ymir|surtr|jotun|frost-giant|giant", {"rig": "large", "outfit": "tunic", "colour": "#526675",
                "accent": "grey", "headwear": "hood", "hair": "bald", "hair_colour": "grey",
                "beard": True, "skin": "blue", "giant": True}, None),
]


NORSE_FIXED = re.compile(r"^(?:thor|loki|freyja|freya|odin|woden|allfather|heimdall|thrym)(?:$|-)", re.I)


def lock_norse_looks(scene, cast):
    """Keep draft overrides from replacing a signature look or baking in a disguise."""
    for cid, override in scene.get("looks", {}).items():
        if NORSE_FIXED.search(cid) or cast.get(cid, {}).get("giant") and figure(cid):
            for field in ("outfit", "colour", "accent", "hair", "hair_colour", "headwear", "beard", "eye_patch"):
                override.pop(field, None)


def figure(name):
    """(look, item) for a cast id naming a known figure, or None."""
    for pattern, look, item in FIGURES:
        if re.search(pattern, name, re.I):
            return look, item
    return None


def apply(name, look, rig_options=None):
    """The cast entry with the figure's defining look and signature item; others are returned unchanged."""
    if name == "ram" and look.get("rig") == "ram":
        return look
    found = figure(name)
    canonical, item = found or ({}, None)
    out = {**look, **canonical}
    if not found and is_divine(name, look):
        out.update(aura=True, headwear="crown")
        if out.get("rig") == "elder":
            out.update(rig="man", beard=False)
    if force := force_accent(name, out):
        out["force_accent"] = force
    if not found:
        return out
    if rig_options:
        out = {k: v for k, v in out.items()
               if k not in ("headwear", "skin", "outfit", "rig", "hair", "head")
               or v in rig_options.get({"headwear": "headwear", "skin": "skins", "outfit": "outfits", "rig": "rigs",
                                        "hair": "hair", "head": "heads"}[k], [v])}
    if item:
        out["item"] = item
    elif canonical.get("aura"):
        out.pop("item", None)
    return out


# Creatures that are not people and have no rig of their own: drawn as the animator's creature props, so Surasa is a
# sea serpent rising from the waves, never a woman in a boat. First match wins (a sea serpent before a plain snake).
CREATURES = [
    ("sea-serpent", r"jormun|j[oö]rmun|midgard|world-?serpent|surasa|simhika|leviathan|ketos|cetus|sea-?(serpent|monster|dragon)"),
    ("kraken", r"kraken|charybdis|octopus|squid"),
    ("hydra", r"hydra|scylla|kaliya|kaliya-naga|(three|five|seven|many|nine)-?headed"),
    ("snake", r"^python$|vasuki|shesha|sheshnag|ladon|takshak|naga\b|^naga|serpent|snake|cobra"),
]
# Creatures with rigs: they act like people (walk, fly, react), so they stay in the cast with that rig.
QUADRUPEDS = {word: rig for rig, words in {
    "goat": "goat goats ibex", "ram": "ram rams", "sheep": "sheep ewe ewes lamb lambs",
    "ox": "cow cows ox oxen bull bulls cattle buffalo yak yaks", "horse": "horse horses mare mares stallion stallions mule mules donkey donkeys",
    "deer": "deer stag stags hind hinds antelope", "wolf": "wolf wolves", "dog": "dog dogs hound hounds",
    "boar": "boar boars hog hogs pig pigs",
}.items() for word in words.split()}
CREATURE_RIGS = [("wolf", r"fenrir|fenris|skoll|hati|garm|wolf"), ("dog", r"(^|-)(dog|hound|puppy|stray)s?($|-)"), ("raven", r"huginn|muninn|raven|crow"),
                 ("wyvern", r"fafnir|nidhogg|dragon|wyvern"), ("cyclops", r"cyclop|polyphemus"),
                 ("griffin", r"griffin|gryphon"), ("giant-spider", r"spider|arachne-spider")]


def creature(name, look=None, rigs=()):
    """The cast entry for a creature: {"creature": prop kind} for a monster drawn as a prop, the creature's rig for one
    that acts, or None for a person. A named god or hero (gods.FIGURES) is never a creature."""
    if figure(name) and not (name == "ram" and (look or {}).get("rig") == "ram"):
        return None
    wanted = (look or {}).get("creature")
    for kind, pattern in CREATURES:
        if re.search(pattern, name, re.I) or wanted == kind:
            return {"creature": kind}
    animal = next((QUADRUPEDS[word] for word in re.split(r"[- ]", name.lower()) if word in QUADRUPEDS), None)
    if animal in rigs:
        return {**(look or {}), "rig": animal, "attachments": []}
    for rig, pattern in CREATURE_RIGS:
        if rig in rigs and re.search(pattern, name, re.I):
            return {**(look or {}), "rig": rig, "attachments": []}
    return None


# Giants stand about twice a god's height in every shot (the scale reads only if it never changes).
GIANT_SCALE = 2.0

# Words a script uses for an item, so a plot item (Thor's stolen hammer) is never handed out as costume.
ITEM_WORDS = {"hammer": ["hammer", "mjolnir", "mjollnir"], "lightning": ["lightning", "thunderbolt", "bolt", "vajra"],
              "trident": ["trident", "trishula"], "chakra": ["chakra", "discus"], "money-bag": ["money", "treasure"],
              "mirror-shield": ["shield", "mirror"], "flute": ["flute"], "bow": ["bow", "arrow"], "mace": ["mace", "gada"],
              "spear": ["spear", "gungnir"], "sword": ["sword", "blade"], "horn": ["horn", "gjallarhorn"],
              "gem": ["necklace", "brisingamen", "jewel", "gem"], "lotus": ["lotus"], "modak": ["modak", "sweet"],
              "book": ["book", "veda", "scripture"], "goblet": ["goblet", "cup", "wine"], "sack": ["sack", "grain"],
              "flower": ["flower", "rose"]}


# Match the animator's defaults so omitted properties also participate in collision checks.
LOOK_DEFAULTS = {"rig": "man", "head": "human", "skin": "tan", "hair": "short", "hair_colour": "night",
                 "beard": False, "outfit": "tunic", "colour": "clay"}

@lru_cache(maxsize=1)
def _cloth_colours():
    manifest = Path(__file__).resolve().parent.parent / "animator" / "manifest.json"
    return json.loads(manifest.read_text(encoding="utf-8"))["cloth_colours"]


def distinct_looks(cast):
    """Give each human cast member a distinct face, hair and clothing combination."""
    colours = _cloth_colours()

    def signature(look):
        values = {field: look.get(field, default) for field, default in LOOK_DEFAULTS.items()}
        for field in ("hair_colour", "colour"):
            colour = values[field].lower()
            values[field] = colours.get(colour, colour if colour.startswith("#") else colours["clay"])
        if look.get("headwear") in {"headscarf", "hood", "turban", "snakes"} or values["head"] != "human":
            values["hair"] = None
        if (values["hair"] is None or (values["hair"] == "bald" and values["rig"] != "elder")) and not values["beard"]:
            values["hair_colour"] = None
        return tuple(values.values())

    people = [(cid, look) for cid, look in cast.items() if not look.get("creature")
              and look.get("rig", "man") in {"man", "elder", "slim", "large", "woman", "child", "cyclops"}]
    people.sort(key=lambda entry: (not (entry[1].get("aura") or entry[1].get("item") == "staff"),
                                   not bool(figure(entry[0])), entry[0]))
    used_colours = {signature(look)[-1] for cid, look in people if figure(cid) or not is_divine(cid, look)}
    index = 0
    for cid, look in people:
        if figure(cid) or not is_divine(cid, look):
            continue
        while True:
            colour = f"#{(0x61429b + index * 0x5b394d) % 0x1000000:06x}"
            index += 1
            if colour not in used_colours:
                break
        look["colour"] = colour
        used_colours.add(colour)
    reserved = {signature(look) for _, look in people}
    seen = set()
    for _, look in people:
        original = signature(look)
        if original not in seen:
            seen.add(original)
            continue
        # Visible garment colour also works for characters whose hair is covered.
        index = 0
        while True:
            colour = f"#{(0x426b87 + index * 0x5b394d) % 0x1000000:06x}"
            changed = {**look, "colour": colour}
            key = signature(changed)
            if key not in reserved:
                look["colour"] = colour
                reserved.add(key)
                break
            index += 1


def plot_items(cast, lines):
    """Drop signature items the script itself talks about: those are plot, staged only where the plan puts them."""
    text = " ".join(lines).lower()
    for look in cast.values():
        item = look.get("item")
        if item and any(re.search(rf"\b{w}", text) for w in ITEM_WORDS.get(item, [item.replace("-", " ")])):
            look.pop("item")
    distinct_looks(cast)
    return cast


# Gods (not heroes, giants or monsters) who glow when the line is a divine moment: appearing, descending, blessing.
DIVINE = re.compile(r"ganesh|ganapati|vinayak|shiva|mahadev|rudra|nataraj|parvati|durga|^kali\b|vishnu|narayan|lakshmi|"
                    r"laxmi|saraswati|brahma|krishna|^rama?$|^ram-|^rama-|ramachandra|^lord-rama|narasimha|varaha|"
                    r"hayagriva|hanuman|indra|yama|dharma|surya|agni|vayu|varuna|ganga|zeus|^hera$|poseidon|hades|"
                    r"athena|apollo|artemis|hermes|aphrodite|demeter|dionysus|odin|thor\b|^thor|freyja|freya|frigg|"
                    r"baldr|balder|heimdall|^tyr|freyr|god|goddess|^devi?\b|deity|angel", re.I)

def is_divine(name, look):
    return bool(DIVINE.search(name) or {"gods", "goddesses", "deities"}.intersection(look.get("groups", ()))
                or re.search(r"\b(?:god(?:dess)?|deity)\b", look.get("role", ""), re.I))


def force_accent(name, look):
    """Fixed palette for a force, independent of wardrobe or scene overrides."""
    if look.get("force_accent"):
        return look["force_accent"]
    canonical = figure(name)
    if canonical and canonical[0].get("force_accent"):
        return canonical[0]["force_accent"]
    identity = f"{name} {look.get('role', '')} {look.get('name', '')}"
    if re.search(r"\b(?:curse|sorcer\w*|demon\w*|asura|rakshasa|jotun|underworld)\b", identity, re.I):
        return "#b58aff"
    if re.search(r"\b(?:fire|flame|fury|rage|war god)\b", identity, re.I):
        return "#ff8739"
    if re.search(r"\b(?:ice|frost|restraint|binding|sea god)\b", identity, re.I):
        return "#76baff"
    if look.get("aura") or DIVINE.search(name) or re.search(r"\b(?:god(?:dess)?|deity|divine)\b", identity, re.I):
        return "#ffd36a"
    return None


def accent(name, look):
    return force_accent(name, look) or "#ffd36a"


MOMENT = re.compile(r"\b(appear\w*|descend\w*|reveal\w*|manifest\w*|bless\w*|boons?|grant\w*|heaven\w*|celestial|"
                    r"divine|glow\w*|radian\w*|shin(e|es|ing)|true form|arriv\w*|emerg\w*|vision)\b", re.I)


def halo(scene, narration, cast):
    """Finish the held reveal and keep canonical looks and divine light consistent."""
    from story import hold_reveal

    hold_reveal(scene)
    divine_moment = MOMENT.search(narration or "")
    props = {p["id"]: p for p in scene.get("props", [])}
    empty_hands = re.search(r"\b(?:empty|bare) hands\b|\b(?:unarmed|empty-handed)\b", narration or "", re.I)
    looks = scene.get("looks", {})
    for actor in scene.get("actors", []):
        look = cast.get(actor.get("id"), {})
        canonical = figure(actor["id"])
        if look.get("aura") or (canonical and (canonical[0].get("aura") or canonical[1] in {"staff", "mace", "bident"})):
            looks.pop(actor["id"], None)
        if look.get("aura") and look.get("rig") == "elder":
            actor["emotion"] = "neutral"
        if canonical and canonical[0].get("scale"):
            actor["scale"] = max(actor.get("scale", 1), canonical[0]["scale"])
        if canonical and canonical[1] == "staff" and "props" in scene:
            held = props.get(actor.get("holding"))
            if held and held["kind"] == "spear":
                held["kind"] = "staff"
            if empty_hands and held and held["kind"] == "staff":
                actor.pop("holding", None)
                scene["props"].remove(held)
                scene["timeline"] = [a for a in scene["timeline"] if held["id"] not in a.values()]
                for key in scene["camera"]:
                    if key.get("on") == held["id"]:
                        key.pop("on")
                    if "frame" in key:
                        key["frame"] = [ref for ref in key["frame"] if ref != held["id"]]
                        if not key["frame"]:
                            key.pop("frame")
            elif (not held and not empty_hands and actor.get("pose") != "fly" and len(props) < 12
                  and not actor.get("hidden") and not any(a.get("who") == actor["id"] and a["do"] in
                      {"pick-up", "carry", "give", "embrace", "clasp", "eat", "drink"} for a in scene["timeline"])):
                pid = f"{actor['id']}-staff"
                if pid not in props:
                    props[pid] = {"id": pid, "kind": "staff", "at": actor["at"]}
                    scene["props"].append(props[pid])
                actor["holding"] = pid
        item = look.get("item")
        if (item in {"mace", "bident"} and look.get("aura") and not empty_hands
                and not actor.get("holding") and not actor.get("hidden") and len(props) < 12
                and not any(cue.get("who") == actor["id"] and cue["do"] in {"pick-up", "carry", "give", "embrace"}
                            for cue in scene["timeline"])):
            pid = f"{actor['id']}-{item}"
            if pid not in props:
                props[pid] = {"id": pid, "kind": item, "at": actor["at"]}
                scene["props"].append(props[pid])
            actor["holding"] = pid
        if look.get("aura") or (divine_moment and DIVINE.search(actor["id"]) and not look.get("giant")
                               and not actor.get("hidden")):
            actor["aura"] = True

    if looks:
        effective = {a["id"]: {**cast[a["id"]], **looks.get(a["id"], {})}
                     for a in scene["actors"] if a["id"] in cast}
        distinct_looks(effective)
        for cid, look in effective.items():
            if look.get("colour") != looks.get(cid, {}).get("colour", cast[cid].get("colour")):
                looks.setdefault(cid, {})["colour"] = look["colour"]
