"""Canonical myth casting, signature props, mount staging, and disguise continuity."""

import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

import casting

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
        if not override.get("disguised") and (NORSE_FIXED.search(cid) or cast.get(cid, {}).get("giant") and figure(cid)):
            for field in ("outfit", "colour", "accent", "hair", "hair_colour", "headwear", "beard", "eye_patch"):
                override.pop(field, None)


ICONOGRAPHY = json.loads((Path(__file__).with_name("assets") / "iconography.json").read_text(encoding="utf-8"))


def name_key(name):
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub(r"[\s_]+", "-", ascii_name.strip().lower())


def iconography_id(name, tradition=None):
    key = name_key(name)
    if tradition not in {"indian", "greek", "norse"}:
        tradition = None
    if key in ICONOGRAPHY:
        return key
    bare = re.sub(r"^(?:lord|lady|god|goddess)-", "", key)
    if bare in ICONOGRAPHY:
        return bare
    for cid, entry in ICONOGRAPHY.items():
        if (tradition is None or entry["tradition"] == tradition) and {key, bare}.intersection(map(name_key, entry["aliases"])):
            return cid
    return None


def cast_identity(cid, look, tradition=None):
    """Prefer a recognized cast ID, then a recognized display name."""
    if cid == "ram" and look.get("rig") == "ram":
        return None
    label = look.get("name")
    return (iconography_id(cid, tradition)
            or (iconography_id(label, tradition) if isinstance(label, str) else None))


def legacy_figure(name):
    for pattern, look, item in FIGURES:
        if re.search(pattern, name, re.I):
            return look, item
    return {}, None


def figure(name, tradition=None):
    """Return the rig look and primary prop for a name or epithet."""
    cid = iconography_id(name, tradition)
    legacy, item = legacy_figure(cid or name_key(name))
    if cid is None:
        return (legacy, item) if legacy else None
    entry = ICONOGRAPHY[cid]
    if "creature" in entry["look"]:
        return None
    return {**legacy, **entry["look"], "tradition": entry["tradition"]}, entry.get("item", item)


# Front-facing deity looks drawn by the animator (tools/animator/src/rigs/presets.ts): a cast entry names one and the
# renderer fills in the crown, skin, arms and ornaments.
DEITY_PRESETS = {"vishnu": "vishnu", "shiva": "shiva", "indra": "indra", "lakshmi": "lakshmi",
                 # The Ramayana and the rest of the Indian gods (front-facing, animal heads included).
                 "hanuman": "hanuman", "rama": "rama", "sita": "sita", "ravana": "ravana", "brahma": "brahma",
                 "agni": "agni", "surya": "surya", "yama": "yama", "ganesha": "ganesha",
                 # Many-armed goddesses with their own halo (animator rigs/presets.ts, rigs/Iconography.tsx).
                 "durga": "durga", "kali": "kali", "garuda": "garuda"}
# Presets that draw an animal head: the cast entry takes that head so the director knows the figure can face front.
PRESET_HEADS = {"hanuman": "monkey", "hanuman-child": "monkey", "vanara": "monkey", "kesari": "monkey",
                "sugriva": "monkey", "angad": "monkey", "jambavan": "bear", "ganesha": "elephant"}
# Presets with a child's version: a young character (casting.young_by_words) takes "<preset>-child" or no preset.
YOUNG_PRESETS = {"hanuman": "hanuman-child"}
NAMED_PRESETS = [
    ("durga", r"(?:^|-)(?:durga|ambika|chandika|chamunda|mahishasuramardini)(?:$|-)"),
    ("kali", r"(?:^|-)(?:kali|kalika|mahakali)(?:$|-)"),
    ("vayu", r"(?:^|-)(?:vayu|pavana|pavan|marut|maruta)(?:$|-)"),
    ("varuna", r"(?:^|-)varuna(?:$|-)"),
    ("kartikeya", r"(?:^|-)(?:kartikeya|karttikeya|murugan|skanda|kumara|subramanya|kartik)(?:$|-)"),
    ("jambavan", r"(?:^|-)(?:jambavan|jambavant|jambavat)(?:$|-)"),
    ("sugriva", r"(?:^|-)(?:sugriva|sugreeva)(?:$|-)"),
    ("kesari", r"(?:^|-)kesari(?:$|-)"),
    ("angad", r"(?:^|-)angada?(?:$|-)"),
    ("vanara", r"(?:^|-)(?:vanaras?|monkeys?)(?:$|-)"),
    ("dhanvantari", r"(?:^|-)dhanvantari(?:$|-)"),
    ("sage", r"(?:^|-)(?:durvasa|durvasas)(?:$|-)"),
    ("asura", r"(?:^|-)(?:asuras?|daityas?|danavas?)(?:$|-)"),
    ("deva", r"(?:^|-)(?:devas?|devatas?)(?:$|-)"),
]
# Norse gods and generic Norse roles (animator rigs/presets.ts). Roles only count in a Norse story.
DEITY_PRESETS.update({"odin": "odin", "thor": "thor", "loki": "loki", "freyja": "freyja", "frigg": "frigg", "tyr": "tyr",
                      "heimdall": "heimdall", "baldr": "baldr", "hel": "hel", "frost-giant": "jotunn"})
NORSE_NAMED_PRESETS = [
    ("valkyrie", r"(?:^|-)valkyr(?:ie|ies|ja)(?:$|-)"),
    ("dwarf-smith", r"(?:^|-)(?:dwarf|dwarves|dwarfs|svartalf|svartalfar|brokkr|eitri|sindri|andvari)(?:$|-)"),
    ("jotunn", r"(?:^|-)(?:jotunn|jotnar|jotun|giants?|thrym|ymir|surtr|surt|utgard-loki|skrymir|hrungnir|geirrod|hymir)(?:$|-)"),
    ("viking", r"(?:^|-)(?:vikings?|einherjar|berserkers?|huscarls?)(?:$|-)"),
]
NORSE_MEN_ONLY = {"dwarf-smith", "jotunn", "viking"}  # these presets are bearded men: a woman or child keeps her own look
NORSE_ROLES = [
    ("valkyrie", r"\bvalkyr(?:ie|ies|ja)\b"),
    ("dwarf-smith", r"\b(?:dwarf|dwarves|dwarfs|svartalf)\b"),
    ("jotunn", r"\b(?:jotunn|jotnar|frost giants?|giants?|ice giants?)\b"),
    ("viking", r"\b(?:vikings?|einherjar|berserkers?|huscarls?|warriors?|soldiers?|guards?|raiders?)\b"),
]
INDIAN_ROLES = [
    ("sage", r"\b(?:sage|rishi|muni|ascetic)\b"),
    ("asura", r"\b(?:asuras?|daityas?|danavas?|demons?)\b"),
    ("deva", r"\b(?:devas?|devatas?|gods?)\b"),
]
SHESHA = re.compile(r"\b(?:shesha|sheshanaga|ananta|serpent bed|ocean of milk|milk ocean|kshira)", re.I)


# Greek gods have a front-view preset of the same name (animator rigs/presets-greek). Generic Greek figures, by
# name or by role, pick up the hero, titan, nymph or citizen look, but only in a Greek story.
GREEK_PRESETS = ("zeus", "hera", "athena", "poseidon", "hades", "apollo", "artemis", "hermes", "aphrodite", "ares",
                 "demeter", "dionysus", "persephone", "prometheus", "heracles")
GREEK_NAMED_PRESETS = [
    ("hero", r"(?:^|-)(?:achilles|hector|odysseus|ulysses|theseus|jason|agamemnon|menelaus|leonidas|ajax|diomedes|"
             r"hoplites?|spartans?)(?:$|-)"),
    ("titan", r"(?:^|-)(?:titans?|cronus|kronos|atlas|oceanus|hyperion|iapetus|coeus)(?:$|-)"),
    ("nymph", r"(?:^|-)(?:nymphs?|naiads?|dryads?|oreads?|nereids?|oceanids?)(?:$|-)"),
]
GREEK_ROLES = [
    ("titan", r"\btitans?\b"),
    ("nymph", r"\b(?:nymphs?|naiads?|dryads?|nereids?)\b"),
    ("hero", r"\b(?:heroe?s?|hoplites?|warriors?|soldiers?)\b"),
    ("citizen", r"\b(?:citizens?|villagers?|townsfolk|townspeople|commoners?|mortals?|farmers?)\b"),
]


def greek_preset_for(name, cid, role):
    if cid in GREEK_PRESETS:
        return cid
    key = name_key(name)
    for preset, pattern in GREEK_NAMED_PRESETS:
        if re.search(pattern, key):
            return preset
    for preset, pattern in GREEK_ROLES:
        if re.search(pattern, role, re.I):
            return preset
    return None


def preset_for(name, cid, look, tradition):
    """The animator's deity preset for a figure, or None. Generic roles only count in a story of their own tradition."""
    if cid in GREEK_PRESETS and ICONOGRAPHY[cid]["tradition"] == "greek":
        return cid
    if cid in DEITY_PRESETS:
        return DEITY_PRESETS[cid]
    key = name_key(name)
    for preset, pattern in NAMED_PRESETS:
        if re.search(pattern, key):
            return preset
    role = f"{look.get('role', '')} {look.get('name', '')}"
    if tradition == "greek" or look.get("tradition") == "greek":
        return greek_preset_for(name, cid, role)
    if tradition == "indian":
        for preset, pattern in INDIAN_ROLES:
            if re.search(pattern, role, re.I):
                return preset
    if tradition == "norse":
        for preset, pattern in NORSE_NAMED_PRESETS:
            if re.search(pattern, key) and not (preset in NORSE_MEN_ONLY and look.get("rig") in ("woman", "child")):
                return preset
        for preset, pattern in NORSE_ROLES:
            if re.search(pattern, role, re.I) and not (preset in NORSE_MEN_ONLY and look.get("rig") in ("woman", "child")):
                return preset
    return None


def apply(name, look, rig_options=None, tradition=None):
    """The cast entry with the figure's defining look and signature item; others are returned unchanged. A young
    character (a child, a boy, a baby) is the same person drawn on the child rig: the canonical look gives the head,
    tail and colours, never the grown body."""
    out = _apply(name, look, rig_options, tradition)
    if "creature" in out or not casting.young_by_words(name_key(name), look):
        return out
    if out.get("rig") in (rig_options or {}).get("human_rigs", ("man", "woman", "child", "elder", "large", "slim")) \
            or "rig" not in out:
        out.update(rig="child", young=True)
        out.pop("stature", None)
        if out.get("beard"):
            out["beard"] = False
        if out.get("hair_colour") in ("grey", "white"):
            out["hair_colour"] = "black"
        out.pop("extra_arms", None)
        if out.get("attachments") == ["extra-arms"]:
            out["attachments"] = []
    return out


def _apply(name, look, rig_options=None, tradition=None):
    if name == "ram" and look.get("rig") == "ram":
        return look
    if kurma := tortoise(name, look, (rig_options or {}).get("rigs")):
        return kurma
    cid = cast_identity(name, look, tradition)
    found = figure(cid or name, tradition)
    canonical, item = found or ({}, None)
    out = {**look, **canonical}
    preset = preset_for(name, cid, out, tradition)
    young = casting.young_by_words(name_key(name), look)
    if young:
        # A child is the same person drawn small: the child preset if there is one, else no adult preset.
        if preset is None:
            for label in (name_key(name), name_key(look.get("name") or "")):
                base = casting.base_of(label, look) if label else None
                grown = iconography_id(base, tradition) if base else None
                preset = DEITY_PRESETS.get(grown) if grown else None
                if preset:
                    break
        preset = YOUNG_PRESETS.get(preset)
    if preset and preset in (rig_options or {}).get("presets", {preset: 1}) \
            and (out.get("head", "human") == "human" or preset in PRESET_HEADS):
        out["preset"] = preset
        if preset in PRESET_HEADS:
            out["head"] = PRESET_HEADS[preset]
    if cid:
        out["iconography"] = cid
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
ICONIC_CREATURES = {
    "nandi": ("nandi", "nandin"),
    "garuda-mount": ("garuda mount", "vishnu's garuda"),
    "mouse": ("mouse", "mushika", "mooshika"),
    "durga-lion": ("lion", "durga lion", "durgas lion"),
    "durga-tiger": ("tiger", "durga tiger", "durgas tiger"),
    "airavata": ("airavata", "white elephant"),
    "buffalo": ("buffalo", "yama buffalo", "yamas buffalo"),
    "sleipnir": ("sleipnir", "eight legged horse"),
    "cerberus": ("cerberus", "kerberos", "three headed hound"),
    "pegasus": ("pegasus", "winged horse", "pegasos"),
    "swan": ("swan", "hamsa"), "peacock": ("peacock", "mayura"),
    "owl": ("owl",), "eagle": ("eagle",),
    "huginn": ("huginn", "hugin"), "muninn": ("muninn", "munin"),
    "goat-drawn-chariot": ("goat drawn chariot", "chariot drawn by goats", "tanngrisnir", "tanngnjostr"),
    "cat-drawn-chariot": ("cat drawn chariot", "chariot drawn by cats"),
    "bifrost": ("bifrost", "bifröst", "rainbow bridge"),
}

CREATURES = [
    # Giants of Norse myth, drawn at full size as props: the world serpent, the dragon at the root, the ship of nails.
    ("world-serpent", r"j[oö]rmun|world-?serpent|midgard-?serpent"),
    ("nidhogg", r"nidh[oö]gg"),
    ("ship-of-nails", r"naglfar|nail-?ship|ship-of-(?:the-)?nails"),
    ("giant-wolf", r"giant-?wolf|world-?wolf"),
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


# Kurma, Vishnu's tortoise avatar, and any tortoise or turtle: the animator's giant tortoise rig, never a humanoid.
TORTOISE_NAME = re.compile(r"(?:^|-)(?:kurma|kurmavatara|tortoises?|turtles?)(?:$|-)", re.I)
TORTOISE_ROLE = re.compile(r"(?:tortoise|turtle)\s+(?:avatar|form|incarnation)|^(?:the |a |an )?(?:giant |divine |great |cosmic )?"
                           r"(?:tortoise|turtle)\b", re.I)


def tortoise(name, look, rigs=None):
    """The cast entry for a tortoise (by name or role), or None. Kurma is divine: a crown and a golden glow."""
    if rigs is not None and "tortoise" not in rigs:
        return None
    look = look or {}
    if not (TORTOISE_NAME.search(name_key(name)) or TORTOISE_ROLE.search(look.get("role", "") or "")):
        return None
    out = {**look, "rig": "tortoise", "attachments": []}
    for field in ("head", "hair", "beard", "outfit", "extra_arms", "heads", "insignia", "item", "preset"):
        out.pop(field, None)
    if re.search(r"kurma|vishnu|divine|avatar", f"{name} {look.get('role', '')}", re.I):
        out.update(aura=True, headwear="crown", skin="blue-green")
    return out


def creature(name, look=None, rigs=()):
    """The cast entry for a creature: {"creature": prop kind} for a monster drawn as a prop, the creature's rig for one
    that acts, or None for a person. A named god or hero (gods.FIGURES) is never a creature."""
    key = name_key(name)
    if kurma := tortoise(name, look, rigs):
        return kurma
    if (look or {}).get("giant") and re.search(r"fenrir|fenris", name, re.I):
        return {"creature": "giant-wolf"}  # a giant Fenrir fills the frame; the plain wolf rig is the small one
    for kind, aliases in ICONIC_CREATURES.items():
        if key in map(name_key, aliases):
            if kind in {"huginn", "muninn"} and "raven" in rigs:
                return {**(look or {}), "rig": "raven", "attachments": []}
            return {"creature": "raven" if kind in {"huginn", "muninn"} else kind}
    entry = ICONOGRAPHY.get(iconography_id(name), {})
    if entry.get("look", {}).get("rig") == "wolf" and "wolf" in rigs:
        return {**(look or {}), "rig": "wolf", "attachments": []}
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
ITEM_WORDS = {"coin-stream": ["coins", "coin stream"],
              "trishul": ["trident", "trishul", "trishula", "damaru"], "vajra": ["vajra", "thunderbolt", "lightning"],
              "gandiva": ["gandiva", "bow", "arrow"], "hammer": ["hammer", "mjolnir", "mjollnir"], "lightning": ["lightning", "thunderbolt", "bolt", "vajra"],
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


def item_named(kind, text):
    return any(re.search(rf"\b{re.escape(word)}s?\b", text, re.I)
               for word in ITEM_WORDS.get(kind, [kind.replace("-", " ")]))


def plot_items(cast, lines):
    """Drop signature items the script itself talks about: those are plot, staged only where the plan puts them."""
    text = " ".join(lines).lower()
    for look in cast.values():
        if look.get("preset") == "vishnu" and SHESHA.search(text):
            look["preset"] = "vishnu-shesha"
        entry = ICONOGRAPHY.get(look.get("iconography"), {})
        supplemental = [entry.get("offhand"), *entry.get("extra_items", [])]
        blocked = [kind for kind in dict.fromkeys(supplemental) if kind and item_named(kind, text)]
        if blocked:
            look["iconography_omitted"] = blocked
        item = look.get("item")
        if item and item_named(item, text):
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
    return bool(DIVINE.search(look.get("iconography") or name) or {"gods", "goddesses", "deities"}.intersection(look.get("groups", ()))
                or re.search(r"\b(?:god(?:dess)?|deity)\b", look.get("role", ""), re.I))


def force_accent(name, look):
    """Fixed palette for a force, independent of wardrobe or scene overrides."""
    if look.get("force_accent"):
        return look["force_accent"]
    canonical = figure(look.get("iconography") or name)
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


POWER = re.compile(r"\b(?:bless\w*|manifest\w*|reveal\w* (?:his|her|their) true form|grant\w* (?:a |the )?boon|unleash\w*|summon\w*|descend\w* (?:from (?:heaven|the sky)|in a golden chariot)|appears? in (?:a |an )?(?:flash|light|glory)|appears? in the (?:night )?sky)\b", re.I)

def stage_halos(scene, narration, cast):
    import verbs

    actors = scene.get("actors", [])
    cue = POWER.search(narration)
    eligible = {actor["id"]: cast.get(actor["id"], {}) for actor in actors}
    named = verbs.mentions(narration[:cue.start()], eligible) if cue else []
    for actor in actors:
        cid = actor["id"]
        actor.pop("aura", None)
        if (cue and (cid == (named[-1] if named else None) or not named and len(actors) == 1)
                and is_divine(cid, cast.get(cid, {})) and not actor.get("hidden")
                and not scene.get("looks", {}).get(cid, {}).get("disguised")):
            actor["aura"] = True


def halo(scene, narration, cast):
    """Finish the held reveal and keep canonical looks and divine light consistent."""
    from story import hold_reveal

    hold_reveal(scene)
    stage_halos(scene, narration or "", cast)
    props = {p["id"]: p for p in scene.get("props", [])}
    empty_hands = re.search(r"\b(?:empty|bare) hands\b|\b(?:unarmed|empty-handed)\b", narration or "", re.I)
    looks = scene.get("looks", {})
    for actor in scene.get("actors", []):
        look = cast.get(actor.get("id"), {})
        canonical = figure(actor["id"])
        if not looks.get(actor["id"], {}).get("disguised") and (look.get("aura") or (canonical and (canonical[0].get("aura") or canonical[1] in {"staff", "mace", "bident"}))):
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


    if looks:
        effective = {a["id"]: {**cast[a["id"]], **looks.get(a["id"], {})}
                     for a in scene["actors"] if a["id"] in cast}
        distinct_looks(effective)
        for cid, look in effective.items():
            if look.get("colour") != looks.get(cid, {}).get("colour", cast[cid].get("colour")):
                looks.setdefault(cid, {})["colour"] = look["colour"]


HUMAN_DISGUISES = {
    "brahmin": {"outfit": "robe", "colour": "cream", "accent": "white", "hair": "bun",
                "hair_colour": "grey", "headwear": "none", "beard": True},
    "ascetic": {"outfit": "robe", "colour": "saffron", "accent": "cream", "hair": "bun",
                "headwear": "none", "beard": True},
    "wanderer": {"outfit": "coat", "colour": "brown", "accent": "grey", "headwear": "hood"},
    "pilgrim": {"outfit": "robe", "colour": "brown", "accent": "cream", "headwear": "hood"},
    "beggar": {"outfit": "robe", "colour": "grey", "accent": "brown", "headwear": "none"},
    "shepherd": {"outfit": "tunic", "colour": "olive", "accent": "cream", "headwear": "cap"},
}
DISGUISE_CHANGE = re.compile(
    r"\b(?:as|disguised as|posing as)\s+(?:an?\s+)?(?:old\s+)?("
    + "|".join(HUMAN_DISGUISES) + r")\b", re.I)
DISGUISE_REVEAL = re.compile(
    r"\b(?:reveals? (?:himself|herself|(?:his|her) true (?:form|identity))|"
    r"(?:drops?|sheds?|removes?) (?:his |her |the )?disguise|returns? to (?:his|her) own shape)\b", re.I)
REGALIA_VARIANTS = {"trishul": "trident", "vajra": "lightning", "gandiva": "bow",
                    "forge-hammer": "hammer", "veena": "lyre", "shankha": "conch"}

BUSY_HANDS = {"pick-up", "give", "carry", "embrace", "clasp", "eat", "drink", "throw", "put-down", "drop"}


def stage_iconography(scenes, cast, prop_kinds, settings=None):
    """Add the freely carried regalia after the story has assigned ownership and wardrobe."""
    disguises = {}
    for scene in scenes:
        if any(scene.get(key) for key in ("graphic", "card", "replay")):
            continue
        line = scene.get("narration", "")
        props = scene.setdefault("props", [])
        timeline = scene.get("timeline", [])
        looks = scene.setdefault("looks", {})
        place = (settings or {}).get(scene.get("setting", {}).get("id"), {})
        eras = set(place.get("eras", ()))
        kinds = {kind: spec for kind, spec in prop_kinds.items() if not eras or eras.intersection(spec.get("eras", eras))}
        actors = {actor["id"]: actor for actor in scene.get("actors", [])}
        for cid, actor in actors.items():
            look = cast.get(cid, {})
            canonical = look.get("iconography")
            if canonical not in ICONOGRAPHY:
                continue
            entry = ICONOGRAPHY[canonical]
            spellings = [cid.replace("-", " "), canonical.replace("-", " "), *entry["aliases"]]
            names = "|".join(map(re.escape, sorted(set(spellings), key=len, reverse=True)))
            named = re.search(rf"\b(?:{names})\b", line, re.I)
            change = None
            if named:
                after = DISGUISE_CHANGE.search(line, named.end())
                before = DISGUISE_CHANGE.search(line, max(0, named.start() - 45), named.start())
                if after and after.start() - named.end() <= 55 and not re.search(r"[,.!?;]", line[named.end():after.start()]):
                    change = after
                elif before and re.fullmatch(r",?\s*", line[before.end():named.start()]):
                    change = before
            override = looks.get(cid, {})
            if change:
                disguises[cid] = HUMAN_DISGUISES[change[1].lower()]
            elif override.get("disguised") is False or (
                    DISGUISE_REVEAL.search(line) and (named or (len(disguises) == 1 and cid in disguises))):
                disguises.pop(cid, None)
            elif override.get("disguised"):
                disguises[cid] = {**HUMAN_DISGUISES["wanderer"], **override}
            disguised = cid in disguises
            empty = re.search(r"\b(?:unarmed|empty-handed|(?:empty|bare) hands)\b", line, re.I)
            if disguised or empty:
                held = actor.get("holding")
                if held and held == f"{cid}-{entry.get('item') or look.get('item')}" and not any(
                        any(isinstance(value, str) and value.split(".")[0] == held for value in cue.values())
                        for cue in timeline):
                    actor.pop("holding")
                    props[:] = [prop for prop in props if prop["id"] != held]
                    for key in scene.get("camera", []):
                        for field in ("on", "over"):
                            if key.get(field) == held:
                                key.pop(field)
                        if held in key.get("frame", []):
                            key["frame"] = [ref for ref in key["frame"] if ref != held]
                            if not key["frame"]:
                                key.pop("frame")
            if disguised:
                looks[cid] = {**disguises[cid], **override, "disguised": True}
                actor.pop("aura", None)
                continue
            transforming = any(cue.get("who") == cid and cue["do"] == "change-form" and cue.get("form")
                               for cue in timeline)
            if actor.get("hidden") or actor.get("form") or transforming or "veil" in actor.get("costume", []):
                continue
            if not empty:
                specialize_held_prop(entry.get("item"), actor, actors, timeline, props, kinds)
                busy = any(cue.get("who") == cid and cue["do"] in BUSY_HANDS for cue in timeline)
                item = look.get("item")
                if item and not actor.get("holding") and not busy:
                    held = add_regalia(props, kinds, actor, item, item)
                    if held:
                        actor["holding"] = held
                secondary = [entry.get("offhand"), *entry.get("extra_items", [])]
                held = [add_regalia(props, kinds, actor, kind, f"hand-{index}", scale=0.76)
                        if kind and kind not in look.get("iconography_omitted", []) and not item_named(kind, line)
                        and not (busy and index == 0)
                        else None for index, kind in enumerate(secondary)]
                if any(held):
                    actor["extra_holding"] = held
            if named:
                garuda = next((other for oid, other in actors.items()
                               if cast.get(oid, {}).get("iconography") == "garuda"), None) if canonical == "vishnu" else None
                stage_companion(entry, actor, line, props, kinds, actors, garuda=garuda,
                                water=place.get("water") and not scene.get("setting", {}).get("room"))


def specialize_held_prop(item, actor, actors, timeline, props, kinds):
    base = REGALIA_VARIANTS.get(item)
    if not base or item not in kinds:
        return
    ids = {actor.get("holding")}
    for cue in timeline:
        if cue["do"] == "pick-up" and cue.get("who") == actor["id"]:
            ids.add(cue.get("target"))
        elif cue["do"] == "give" and cue.get("to") == actor["id"]:
            ids.add(actors.get(cue.get("who"), {}).get("holding"))
    for prop in props:
        if prop["id"] in ids and prop["kind"] == base:
            prop["kind"] = item


def add_regalia(props, kinds, actor, kind, suffix, scale=1):
    pid = f"{actor['id']}-{suffix}"
    if kind not in kinds or len(props) >= 30 or any(prop["id"] == pid for prop in props):
        return None
    props.append({"id": pid, "kind": kind, "at": actor["at"], "scale": scale, "scripted": True})
    return pid


def stage_companion(entry, actor, line, props, kinds, actor_ids, water=False, garuda=None):
    riding = re.search(r"\b(?:rides?|rode|riding|astride|mounted on)\b", line, re.I)
    for kind in entry.get("companions", []):
        if kind in actor_ids:
            continue
        spellings = (*ICONIC_CREATURES.get(kind, (kind,)), kind.replace("-", " "))
        if kind == "garuda-mount":
            names = (*ICONOGRAPHY["garuda"]["aliases"], "Garuda")
            names_pattern = "|".join(map(re.escape, names))
            if not re.search(rf"\b(?:rides?|rode|riding|astride|mounted on)\s+(?:on\s+)?(?:his\s+)?(?:{names_pattern})\b", line, re.I):
                continue
            spellings += names
        if kind == "agni-ram" and "ram" not in actor_ids:
            spellings += ("ram",)
        if kind == "cat-drawn-chariot":
            spellings += ("cats",)
        if kind == "goat-drawn-chariot":
            spellings += ("goats",)
        if kind == "celestial-chariot":
            spellings += ("sun chariot", "his chariot")
        if kind in {"huginn", "muninn"}:
            spellings += ("two ravens", "his ravens")
            if any(aid in actor_ids for aid in ICONIC_CREATURES[kind]):
                continue
        if not any(re.search(rf"\b{re.escape(name)}\b", line, re.I) for name in spellings):
            continue
        shape = "raven" if kind in {"huginn", "muninn"} else kind
        existing = next((prop["id"] for prop in props if prop["kind"] == shape and
                         (shape != "raven" or prop["id"] == kind)), None)
        if water and not existing and not kinds.get(shape, {}).get("floats"):
            continue
        can_ride = riding and kinds.get(shape, {}).get("carriesRiders")
        location = actor["at"]
        if not can_ride:
            slots = ("far-left", "left", "center-left", "center", "center-right", "right", "far-right")
            if isinstance(location, str) and location in slots:
                index = slots.index(location)
                delta = -1 if kind == "huginn" else 1
                location = slots[index + delta if 0 <= index + delta < len(slots) else index - delta]
            elif isinstance(location, dict):
                location = {"x": min(0.94, max(0.06, location["x"] + (0.12 if location["x"] < 0.8 else -0.12)))}
        placed = existing or add_regalia(props, kinds, {**actor, "at": location}, shape, kind)
        if placed and can_ride and "on" not in actor:
            actor["on"] = placed
            actor["pose"] = "sit"
        if kind == "garuda-mount" and placed and actor.get("on") == placed and garuda:
            garuda["hidden"] = True
