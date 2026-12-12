"""Sentence shots for story videos, the way the reference (Knowledge Stream) is cut.

The reference puts one picture on screen per sentence: 4 to 7 seconds, a slow dissolve to the next, the whole passage
held in one place. The picture shows what the sentence is about, which is often a thing and not a person: a garland,
the moon, a pot glowing, a foot on flowers, Shiva's blue throat. A line of narration is therefore cut into one shot
per sentence (or per clause when a sentence runs long), and each shot has a type:

* character: one or two figures, one pose and at most one gesture
* object: a prop or treasure alone, large and lit
* detail: an extreme close-up on a face, throat, hand, foot or prop
* place: the set alone, establishing
* symbol: an atmosphere effect (light-cone, radiant-burst, dark-entity, arch-inset, spreading-stain) for an abstract line
* diagram: a cosmic diagram with no actors (zodiac ring and planets, an eclipse), see shotkinds.py
* inset: the set with a circle or arch window onto a second set or a portrait, see shotkinds.py
* team: rows of the figures a plural sentence is about doing what it says (gods and demons pulling a rope round a
  mountain, a sage cursing a row of gods, a row of gods fading away); never a thing standing in for them

How a line becomes shots. A staged line is one scene with one narration, and one voice clip is made per scene. This
module splits that scene after the director has staged it: every piece of the narration becomes its own scene with its
own voice clip, so each shot ends where its words end and the engine's own fitting (fit_duration) trims it to the
voice. The shots of a line share the line's setting (the place is held; they dissolve into each other), and are
separate sequences, so the engine's "same sequence means continue" rule does not apply to them. `sequence.group`
keeps the line's sequence id for the score (sound.moods holds one mood across a group).

The director model picks the type and subject of each piece (director.stage_prompt asks for `shots`). Everything it
may forget is enforced here in code (`plan`): split pieces, valid subjects, one gesture, no repeated subject and
framing in a row, a slow push on every shot.
"""
import copy
import re

import emblems
import shotkinds

TYPES = ("character", "object", "detail", "place", "symbol", "diagram", "inset", "lineup")
INTERNAL_TYPES = TYPES + ("team",)  # `team` is built by code from the sentence, never asked of the model
FRAMES = ("wide", "medium", "close")
SYMBOLS = ("light-cone", "radiant-burst", "dark-entity", "arch-inset", "spreading-stain")
BACKDROP_SYMBOLS = {"dark-entity", "arch-inset"}  # full-frame, no actors, on the cosmic void
VOID = "cosmic-void"
GESTURES = ("nod", "bow", "pray", "think", "shrug", "wave", "recoil", "celebrate", "hold-up", "point-at", "talk-to")
NEEDS_TARGET = {"point-at", "talk-to"}
TRAVEL_GESTURES = ("walk-to", "run-to")
POSES = ("stand", "kneel", "pray", "cower", "bow", "think", "determined", "arms-crossed", "point", "cheer",
         "surprised", "hold", "listen")
TRAVEL_WORDS = re.compile(r"\b(?:walks?|walked|runs?|ran|rush\w*|march\w*|travel\w*|journey\w*|goes|went|"
                          r"flees?|fled|arriv\w+|heads?|headed|approach\w*)\b", re.I)
MIN_WORDS, MAX_WORDS, MIN_PIECE = 5, 12, 4
LONG_WORDS = 15  # a clause this long (about 6.5 s of speech) is cut again at its most balanced comma
WORDS_PER_SECOND = 2.5
SHOT_MIN, SHOT_MAX = 2.4, 8.0
CLAUSE = re.compile(r",\s+(?:and then|and|but|which|while|until|yet|so|then)\s+|;\s+|\s+[—-]{1,2}\s+")
DROPPED_LEAD = re.compile(r"^(?:and then|and|then|so)\s+", re.I)
ABBREVIATIONS = ("mr", "mrs", "dr", "st", "vs", "no")

# Words that tell the fallback which thing a sentence is about when the model did not say.
PROP_WORDS = {"pot": "amrita-pot", "moon": "moon", "garland": "garland", "garlands": "garland", "lotus": "lotus", "conch": "conch", "chakra": "chakra",
              "discus": "chakra", "necklace": "necklace", "mountain": "mountain", "cauldron": "cauldron",
              "crown": "crown", "gem": "gem", "jewel": "gem", "tree": "tree", "elephant": "airavata", "flowers": "garland", "flower": "garland",
              "horse": "white-horse", "trident": "trident", "bow": "bow", "sword": "sword", "mace": "mace",
              "snake": "snake", "serpent": "snake", "rope": "hemp-rope", "noose": "hemp-rope", "chest": "chest", "lamp": "lamp",
              "flame": "sacred-flame", "coins": "coins", "scroll": "scroll", "book": "book", "key": "key"}
ICON_WORDS = {"cow": "cow", "bees": "bee", "bee": "bee",
              "sun": "sun", "star": "star",
              "powder": "red-circle", "sindoor": "red-circle", "vermilion": "red-circle", "kumkum": "red-circle"}
SYMBOL_WORDS = [
    ("dark-entity", re.compile(r"\b(?:poison\w*|halahala|venom\w*|darkness|dread|plague|doom)\b", re.I)),
    ("radiant-burst", re.compile(r"\b(?:rose|rises?|rising|emerged?|shone|shines?|blaz\w+|glow\w*|radian\w+|"
                                 r"appeared|appears)\b", re.I)),
    ("light-cone", re.compile(r"\b(?:blessed?|blessing|boon|favou?r|grace)\b", re.I)),
]
DETAIL_WORDS = re.compile(r"\b(?:throat\w*|neelakantha|nilakantha|neck|foot|feet|hand|hands|eyes?|face|fist|trampl\w+|stepped|crush\w*)\b", re.I)
PLACE_WORDS = re.compile(r"\b(?:heaven\w*|world|worlds|realm|sky|ocean|sea|ground|palace|forest|city)\b", re.I)
CHANGE_WORDS = re.compile(r"\b(?:becomes?|turns?|transforms?|changes?|grows?|until)\b", re.I)

# Plural agents: a group the sentence speaks of, by the word it uses -> the generic cast figure that stands for it.
GROUP_WORDS = (
    ("deva", re.compile(r"\b(?:gods|devas|deities|immortals|olympians|aesir|vanir|celestials)\b", re.I)),
    ("asura", re.compile(r"\b(?:demons|asuras|daityas|danavas|rakshasas)\b", re.I)),
    ("giant", re.compile(r"\b(?:giants|jotnar|jotuns|titans|ogres)\b", re.I)),
    ("warrior", re.compile(r"\b(?:warriors|soldiers|armies|hosts|heroes|vikings|spartans)\b", re.I)),
    ("sage", re.compile(r"\b(?:sages|seers|priests|monks|ascetics)\b", re.I)),
    ("villager", re.compile(r"\b(?:villagers|people|townsfolk|crowds?|mortals|pilgrims|farmers)\b", re.I)),
)
GROUP_ROLE = {"deva": "god", "asura": "demon", "giant": "giant", "warrior": "warrior", "sage": "sage", "villager": "villager"}
GROUP_COLOUR = {"deva": "teal", "asura": "purple", "giant": "brown", "warrior": "red", "sage": "saffron", "villager": "saffron"}
# What a plural agent does that must be SHOWN being done: pulling together, facing off, or gathering.
PULL_VERBS = re.compile(r"\b(?:churn\w*|pull\w*|tugg?\w*|haul\w*|drag\w*|heav(?:e|es|ed|ing)|yank\w*)\b", re.I)
CLASH_VERBS = re.compile(r"\b(?:fight\w*|fought|battl\w+|clash\w*|attack\w*|charg\w+|march\w*|besieg\w+|rush\w*|war)\b", re.I)
GATHER_VERBS = re.compile(r"\b(?:gather\w*|assembl\w+|pray\w*|bow\w*|kneel\w*|worship\w*|cheer\w*|celebrat\w+|rejoic\w+|"
                          r"dance\w*|mourn\w*|flee\w*|fled|cower\w*|beg\w*|plead\w*|listen\w*|watch\w*)\b", re.I)
GATHER_POSE = (("pray", "pray"), ("worship", "pray"), ("bow", "bow"), ("kneel", "kneel"), ("cheer", "cheer"),
               ("celebrat", "cheer"), ("rejoic", "cheer"), ("dance", "cheer"), ("cower", "cower"), ("flee", "cower"),
               ("beg", "kneel"), ("plead", "kneel"), ("mourn", "bow"))
CURSE_WORDS = re.compile(r"\b(?:curs(?:e|es|ed|ing)|condemn\w*|doom(?:s|ed)?|banish\w*|smit\w+|punish\w*|hex(?:es|ed)?|"
                         r"damn\w*)\b", re.I)
# Abstract consequences: what is lost or ends, with no picture of its own; they get a symbol, never the cursed person again.
DRAIN_WORDS = re.compile(r"\b(?:drain\w*|fad(?:e|es|ed|ing)|wither\w*|dwindl\w*|slip\w* away|ebb\w*|vanish\w*|"
                         r"melt\w*|weaken\w*|wan(?:e|es|ed|ing)|crumbl\w*|water through|strength and fortune|"
                         r"lose|loses|lost|losing|leaves? them|abandon\w*)\b", re.I)


# The hook grammar: what the reference puts on screen for these kinds of line, whatever the model drew.
MONSTER_WORDS = re.compile(r"\b(?:demon|demons|asura|asuras|monster|dragon|swallow\w*|devour\w*|eclipse\w*)\b", re.I)
COSMIC_WORDS = re.compile(r"\b(?:sun|moon|sky|eclipse\w*|stars?|heavens?|universe|cosmos|darkness)\b", re.I)
DARK_WORDS = re.compile(r"\b(?:poison\w*|halahala|kalakuta|venom\w*|darkness|goes dark|burn all|doom|plague)\b", re.I)
DRINK_WORDS = re.compile(r"\b(?:drank|drinks?|drinking|swallowed|holds?|held|caught|catches)\b", re.I)
CUSTOM_WORDS = re.compile(r"\b(?:custom|customs|tradition|festival|ritual|families|family|people (?:still|today)|today|"
                          r"every year|each year|to this day|dhanteras|diwali|deepavali|holi|navratri|onam|pongal|"
                          r"karva chauth|raksha bandhan|buy|buys|light|lights|celebrat\w+)\b", re.I)
PIVOT_WORDS = re.compile(r"\b(?:unrelated|seem(?:s|ed)? (?:to be )?(?:separate|different|disconnected)|"
                         r"(?:all|both|each) (?:go|goes|trace|traces|come|comes|lead|leads) back|"
                         r"common (?:thread|root|origin)|one (?:long )?story|connected|link\w* them)\b", re.I)
VESSEL_WORDS = re.compile(r"\b(?:boats?|ships?|rafts?|vessels?|canoes?|sail\w*|ferry|barge|longship|row\w*|aboard)\b", re.I)
# Real-world places for a present-day custom, by what the custom is about.
CUSTOM_PLACES = (("riverbank", re.compile(r"\b(?:river|ganga\w*|ghats?|water|bath\w*|float\w*)\b", re.I)),
                 ("market", re.compile(r"\b(?:buy|buys|bought|market|shop\w*|sell\w*|pot|pots|gold|coins?)\b", re.I)),
                 ("village", re.compile(r"\b(?:lamps?|diyas?|light|lights|lit|home|homes|door\w*|step\w*)\b", re.I)))
TEMPLE_SETTINGS = {"hindu-temple", "indian-palace", "palace", "ashram"}
CUSTOM_OBJECTS = {"pot": "amrita-pot", "pots": "amrita-pot", "lamp": "diya-lamp", "lamps": "diya-lamp", "diya": "diya-lamp", "diyas": "diya-lamp",
                  "garland": "garland", "garlands": "garland", "coins": "coins", "gold": "coins", "flame": "sacred-flame"}


def words(text):
    return len(text.split())


def estimate(text):
    return round(min(SHOT_MAX, max(SHOT_MIN, words(text) / WORDS_PER_SECOND + 0.6)), 2)


def ident(value):
    return value if isinstance(value, str) and re.fullmatch(r"[a-z][a-z0-9-]*", value) else None


def sentences(text):
    parts = re.split(r"(?<=[.!?])[\"'”’]?\s+(?=[\"'“‘]?[A-Z0-9])", text.strip())
    out = []
    for part in parts:
        if out and re.search(rf"\b(?:{'|'.join(ABBREVIATIONS)})\.$", out[-1], re.I):
            out[-1] += " " + part
        elif part:
            out.append(part)
    return out


def comma_cut(text):
    """The most balanced comma of a long clause where both halves stand as a shot (an apposition, a participle),
    as (left, right) or None. The words are not changed, so the voice reads what the shots show."""
    best = None
    for m in re.finditer(r",\s+", text):
        left, right = text[:m.start()], text[m.end():]
        if words(left) >= MIN_WORDS and words(right) >= MIN_WORDS:
            gap = abs(words(left) - words(right))
            if best is None or gap < best[0]:
                best = (gap, left, right)
    return (best[1], best[2]) if best else None


def clauses(sentence):
    """A sentence over MAX_WORDS cut at its clause breaks, each piece at least MIN_WORDS words. A clause that still
    runs past LONG_WORDS is cut at a comma."""
    parts = _clauses(sentence)
    out = []
    for part in parts:
        queue = [part]
        while queue:
            piece = queue.pop(0)
            cut = comma_cut(piece) if words(piece) > LONG_WORDS else None
            if cut is None:
                out.append(piece)
                continue
            end = piece[-1] if piece[-1] in ".!?" else "."
            queue[:0] = [cut[0].rstrip(" ,;") + end, cut[1][:1].upper() + cut[1][1:]]
    return out


def _clauses(sentence):
    if words(sentence) <= MAX_WORDS:
        return [sentence]
    ends = sentence[-1] if sentence[-1] in ".!?" else ""
    pieces, rest = [], sentence
    while words(rest) > MAX_WORDS:
        cut = next((m for m in CLAUSE.finditer(rest)
                    if words(rest[:m.start()]) >= MIN_WORDS and words(rest[m.end():]) >= MIN_PIECE), None)
        if cut is None:
            break
        pieces.append(rest[:cut.start()].rstrip(" ,;"))
        lead = cut.group(0)
        rest = rest[cut.end():] if DROPPED_LEAD.match(lead.lstrip(", ;")) or not lead.strip(", ;—-") else (
            lead.strip(", ;—-") + " " + rest[cut.end():])
    pieces.append(rest)
    out = []
    for piece in pieces:
        piece = piece.strip()
        piece = piece[:1].upper() + piece[1:]
        out.append(piece if piece[-1:] in ".!?\"'”" else piece + (ends or "."))
    # A tail too short to stand alone (", which tramples it") stays with the clause before it.
    merged = []
    for piece in out:
        if merged and words(piece) < MIN_PIECE:
            merged[-1] = merged[-1].rstrip(".!?") + ", " + piece[:1].lower() + piece[1:]
        else:
            merged.append(piece)
    return merged


def split_line(text):
    """The pieces of a narration line, one per shot: sentences, with long ones cut at their clauses."""
    pieces = []
    for sentence in sentences(text or ""):
        pieces.extend(clauses(sentence))
    merged = []
    for piece in pieces:  # a fragment ("And it did.") is not a shot of its own
        if merged and words(piece) < MIN_PIECE:
            merged[-1] += " " + piece
        else:
            merged.append(piece)
    if len(merged) > 1 and words(merged[0]) < MIN_PIECE:
        merged[1] = merged[0] + " " + merged[1]
        merged.pop(0)
    # A list of things ("Red powder, a painted mace and a rising sun drift together") is a shot for each thing,
    # however short: the picture follows the voice through the list.
    return [item for piece in (merged or [text.strip()]) for item in list_items(piece)]


def thing_end(text):
    """Where the first thing a text names as an object (a prop or icon word) ends, or None."""
    ends = [m.end() for table in (PROP_WORDS, ICON_WORDS) for word in table if (m := first_thing(word, text))]
    return min(ends) if ends else None


def first_thing(word, text):
    """The first match of a prop word in the text where it names a thing (not "saw" the verb, "his chest" the body)."""
    import patterns
    return next((m for m in re.finditer(rf"\b{word}\b", text or "", re.I) if patterns.word_is_thing(word, text, m.start())), None)


LIST_DETERMINER = re.compile(r"^(?:a|an|the|some|one|his|her|their|its|two|three)\s", re.I)
LIST_HEAD = re.compile(r"^(?P<items>[^.!?]+?),?\s+(?:and|or)\s+(?P<last>[^.!?]+)$")


def list_items(piece):
    """The pieces of a sentence that opens with a list of things ("A, B and C verb ..."): one per thing, the rest of
    the sentence on the last. Every item is a short noun phrase that names a drawable thing; otherwise [piece]."""
    m = LIST_HEAD.match(piece.strip().rstrip(".!?"))
    if not m:
        return [piece]
    items = [part.strip() for part in re.split(r",\s*", m.group("items"))]
    last, end = m.group("last").strip(), None
    end = thing_end(last)
    if len(items) < 1 or end is None or words(last[:end]) > 4:
        return [piece]
    items = [*items, last[:end]]
    if any(not 1 <= words(item) <= 4 or thing_end(item) is None or thing_end(item) != len(item.rstrip()) for item in items):
        return [piece]
    if len(items) < 3 or len(set(i.lower() for i in items)) < len(items):
        return [piece]
    if any(words(item) > 2 and not LIST_DETERMINER.match(item) for item in items):
        return [piece]  # "Hanuman took the mace, the bow and the sword" is a sentence about Hanuman
    tail = last[end:].strip()
    stop = piece.strip()[-1] if piece.strip()[-1] in ".!?" else "."
    out = [item[:1].upper() + item[1:] + "." for item in items[:-1]]
    out.append((items[-1] + (" " + tail.rstrip(".!?") if tail else "")).strip())
    out[-1] = out[-1][:1].upper() + out[-1][1:]
    out[-1] = out[-1].rstrip(".!?") + stop
    return out


# --- The model's plan ----------------------------------------------------------------------------------------

def clean_shots(raw):
    """The model's `shots` list reduced to known fields. Anything else is dropped."""
    out = []
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict):
            out.append({})
            continue
        shot = {}
        if item.get("type") in TYPES:
            shot["type"] = item["type"]
        for key in ("subject", "with", "effect", "pose", "gesture", "target", "icon", "place"):
            if isinstance(item.get(key), str) and item[key].strip():
                shot[key] = item[key].strip().lower() if key != "icon" else item[key].strip()
        if item.get("frame") in FRAMES:
            shot["frame"] = item["frame"]
        if item.get("blend") is True:
            shot["blend"] = True
        out.append(shot)
    return out


def capability(catalog):
    """What the animator can draw beyond the baseline, from its manifest. Missing names fall back to older shots."""
    shots, transitions = set(catalog.get("shots", ())), set(catalog.get("transitions", ()))
    return {"object": "object" in shots, "detail": "detail" in shots, "blend": "double-exposure" in transitions,
            "push": "push" in catalog.get("camera_options", {})}


# --- Resolving subjects ---------------------------------------------------------------------------------------

ALIASES = {"pot": "amrita-pot", "amrita": "amrita-pot", "kumbha": "amrita-pot", "horse": "white-horse",
           "elephant": "airavata", "moon": "moon"}
PERSON_PARTS = {"face": "face", "head": "face", "eyes": "eyes", "eye": "eyes", "throat": "throat", "neck": "throat",
                "hand": "hand", "hands": "hand", "fingers": "hand", "fist": "hand", "palm": "hand", "palms": "hand",
                "feet": "feet", "foot": "feet", "chest": "chest"}
# The body part a sentence is about, by its words (the first one named): "opened his eyes" is the eyes, not the face.
PART_WORDS = re.compile(r"\b(?:(?P<eyes>eyes?|gaze)|(?P<hand>hands?|fingers?|fists?|palms?)|(?P<feet>feet|foot|toes?)|"
                        r"(?P<throat>throat|neck)|(?P<face>face|head|lips?|mouth|cheeks?))\b", re.I)
# A shot of a thing needs the thing named: in the line itself or the line before it (hero rule from the Hanuman review).
TIME_WORDS = re.compile(r"\b(?:(?:years?|days?|months?|seasons?|ages?|centuries|decades|moons?|winters?|summers?|"
                        r"generations?)\s+(?:passed|went by|rolled by|flew by|later|slipped by)|time passed|"
                        r"(?:many|long|countless)\s+(?:years|seasons|ages|days)|(?:years|days|ages) (?:and|then) later)\b", re.I)
PUSH_BY = 0.06


def entity(name, cast, catalog):
    """What a subject name is: ("person", id), ("prop", kind), ("icon", icon) or None. A cast creature is its prop."""
    base = (name or "").split(".")[0]
    if not base:
        return None
    look = cast.get(base)
    if look is not None:
        if look.get("creature"):
            return ("prop", look["creature"]) if look["creature"] in catalog["props"] else None
        return ("person", base)
    if base in catalog["props"]:
        return ("prop", base)
    if ALIASES.get(base) in catalog["props"]:
        return ("prop", ALIASES[base])
    import icons
    found = base if icons.exists(base) else icons.resolve(base.replace("-", " "))
    return ("icon", found) if found else None


def mentioned_at(piece, cast):
    import verbs
    best = {}
    for cid, look in cast.items():
        if look.get("extra") or look.get("creature"):
            continue
        at = verbs._named(piece, cid)
        if at >= 0:
            best[cid] = at
    import casting
    best = casting.resolve_mentions(piece, cast, best)  # "the child" is the story's child, not a bystander
    best = {cid: at for cid, at in best.items() if not (
        casting.crowd_member(cid, cast.get(cid, {})) and not casting.CROWD.search(piece) and not casting.named_in(piece, cid))}
    return sorted(best, key=best.get)


def part_of(piece):
    """The body part a sentence is about ("eyes", "hand", "feet", "throat", "face"), or None."""
    import counters
    m = PART_WORDS.search(counters.without_measures(piece))  # "two feet were added" names no feet
    return PERSON_PARTS.get(m.lastgroup if m.lastgroup != "face" else "face", "face") if m else None


def object_at(piece):
    """(position, kind, name) of the first thing the sentence names that is shown as an object."""
    found = []
    for table, kind in ((PROP_WORDS, "prop"), (ICON_WORDS, "icon")):
        for word, name in table.items():
            if m := first_thing(word, piece):
                found.append((m.start(), kind, name))
    return min(found) if found else None


def derive(piece, cast, scene_ids, referent=None):
    """The fallback plan for a piece the model left out: what the sentence is about, by its words. `referent` is who
    "his hands" means when the sentence names no one: the person of the shot before."""
    people = mentioned_at(piece, cast)
    thing = object_at(piece)
    first_person = next((verbs_at(piece, cid) for cid in people[:1]), 10 ** 6)
    part = part_of(piece)
    import counters
    if part and DETAIL_WORDS.search(counters.without_measures(piece)) and not thing and (people or referent or scene_ids):
        who = (people[-1] if len(people) > 1 else people[0]) if people else (referent or scene_ids[0])
        return {"type": "detail", "subject": who, "part": part}
    if TIME_WORDS.search(piece) and not people and not thing:
        return {"type": "place"}  # time passing has no object: the held place, establishing
    for effect, pattern in SYMBOL_WORDS:
        at = pattern.search(piece)
        if at and thing and piece[at.end():thing[0]].strip() == "":
            continue  # "a rising sun": the word describes the thing the shot is about
        if at and not (people and first_person < at.start() and effect != "dark-entity"):
            return {"type": "symbol", "effect": effect}
    if thing and thing[0] < first_person:
        return {"type": "object", "subject": thing[2]}
    if people:
        return {"type": "character", "subject": people[0], **({"with": people[1]} if len(people) > 1 else {})}
    if thing:
        return {"type": "object", "subject": thing[2]}
    if scene_ids:
        return {"type": "character", "subject": scene_ids[0]}
    return {"type": "place"}


def verbs_at(piece, cid):
    import verbs
    return verbs._named(piece, cid)


FOOT_WORDS = re.compile(r"\b(?:trampl\w+|stamp\w*|stomp\w*|crush\w*|feet|foot|stepped|steps? on)\b", re.I)


def kind_words(name):
    """The words a line may use for a prop or icon: its own name and parts, and the words the tables map to it."""
    words = {name, *name.split("-")}
    for table in (PROP_WORDS, ICON_WORDS, ALIASES, CUSTOM_OBJECTS):
        words |= {w for w, kind in table.items() if kind == name}
    return {w for w in words if len(w) > 2}


def names_thing(name, *texts):
    """True when one of the texts names the thing (a prop or icon kind) in the sense of a thing."""
    import patterns
    for text in texts:
        for word in kind_words(name):
            if any(patterns.word_is_thing(word, text, m.start())
                   for m in re.finditer(rf"\b{re.escape(word)}(?:s|es)?\b", text or "", re.I)):
                return True
    return False


def resolve(item, piece, cast, catalog, scene_ids, context="", before="", referent=None, _checked=False):
    """A complete, drawable shot plan for one piece: type, subject entities, frame. Never raises. A shot of a thing
    shows only what its line, or the line before it, names; otherwise the shot is re-derived from the line's words."""
    item = dict(item or {})
    if item.get("type") not in TYPES:
        item = {**derive(piece, cast, scene_ids, referent), **{k: v for k, v in item.items() if k != "type"}}
    kind = item["type"]
    subject = entity(item.get("subject"), cast, catalog) or (
        entity(item.get("icon"), cast, catalog) if item.get("icon") else None)
    if (not _checked and kind in ("object", "detail") and subject and subject[0] in ("prop", "icon")
            and (item.get("subject") or "").split(".")[0] not in cast
            and not names_thing(subject[1], piece, context, before)
            and not names_thing((item.get("subject") or item.get("icon") or "").split(".")[0], piece, context, before)):
        fallback = derive(piece, cast, scene_ids, referent)
        if fallback.get("type") in ("object", "detail") and fallback.get("subject") not in cast and not names_thing(
                (entity(fallback.get("subject"), cast, catalog) or ("", ""))[1], piece, context, before):
            fallback = {"type": "place"}
        keep = {k: v for k, v in item.items() if k in ("frame", "pose", "gesture", "blend")}
        return resolve({**keep, **fallback}, piece, cast, catalog, scene_ids, context, before, referent, True)
    partner = entity(item.get("with"), cast, catalog)
    if kind == "character":
        if subject is None or subject[0] != "person":
            # A character shot of a thing is an object shot; a character shot with no one in it is the place.
            if subject and subject[0] in ("prop", "icon"):
                kind = "object"
            else:
                person = next(iter(mentioned_at(piece, cast) or scene_ids), None)
                subject = ("person", person) if person else None
                kind = "character" if subject else "place"
    if kind in ("object", "detail") and subject is None:
        thing = object_at(piece)
        if thing:
            subject = entity(thing[2], cast, catalog)
        if subject is None and kind == "detail" and (people := mentioned_at(piece, cast) or scene_ids):
            subject = ("person", people[0])
        if subject is None:
            kind = "place"
    part = (item.get("subject") or "").partition(".")[2] or (item.get("part") if kind == "detail" else None) or None
    if kind == "detail" and subject and subject[0] == "person" and not part:
        part = part_of(piece)  # "opened his eyes", "looked at his hands": that part of the person
    if subject and subject[0] == "prop":
        if subject[1] == "flower" and "garland" in catalog["props"] and re.search(r"\bgarlands?\b", context, re.I):
            subject = ("prop", "garland")  # the flowers of a garland line are the garland
        if "foot" in catalog["props"].get(subject[1], {}).get("parts", ()) and FOOT_WORDS.search(piece) and kind != "character":
            kind, part = "detail", "foot"  # a creature that tramples is shown by its foot, and what it treads on
    if kind == "character" and subject and subject[0] == "person" and partner is None:
        thing = object_at(piece)  # "Indra hangs it on his elephant": the elephant is in the picture, ridden
        if thing and thing[1] == "prop" and catalog["props"].get(thing[2], {}).get("carriesRiders") and (
                entity(thing[2], cast, catalog) or ("",))[0] == "prop":
            partner = ("prop", thing[2])
    if swap := emblems.emblem_shot(subject, part, kind, cast, catalog):
        subject, kind, part = swap, "object", None  # the monster's face fills the frame as its emblem
    elif coil := emblems.coil_shot(piece, kind, subject, catalog):
        subject, kind, part = coil, "object", None  # a serpent wrapped round a mountain or a pillar
    if kind == "symbol":
        effect = item.get("effect") if item.get("effect") in SYMBOLS else next(
            (name for name, pattern in SYMBOL_WORDS if pattern.search(piece)), "radiant-burst")
        item["effect"] = effect
    if kind in (shotkinds.DIAGRAM, shotkinds.INSET):
        if kind == shotkinds.DIAGRAM:
            item["place"] = item.get("place") if item.get("place") in shotkinds.DIAGRAM_PLACES and item["place"] in catalog["settings"] \
                else shotkinds.diagram_place(piece, catalog)
            if not item["place"]:
                kind = "place"
        elif (opening := shotkinds.inset_setting(piece + " vision", catalog, "", None)) or (
                item.get("place") in catalog["settings"]):
            item["inset"] = opening or {"id": item["place"]}
        if kind == shotkinds.INSET and subject is not None and subject[0] != "person":
            subject = None
    lineup = shotkinds.lineup_of(piece) if kind == shotkinds.LINEUP else None
    if kind == shotkinds.LINEUP and not (lineup and subject and subject[0] == "person"):
        kind, lineup = ("character" if subject and subject[0] == "person" else "place"), None
    plan = {"type": kind, "subject": subject, "frame": item.get("frame") if item.get("frame") in FRAMES else None,
            "pose": item.get("pose") if item.get("pose") in POSES else None,
            "gesture": item.get("gesture"), "target": item.get("target"),
            "partner": partner if partner and partner[0] in ("person", "prop") else None,
            "effect": item.get("effect"), "part": part, "team": None, "place": item.get("place"), "inset": item.get("inset"),
            "blend": bool(item.get("blend")), "text": piece, "setting": None, "lineup": lineup}
    return plan


def present_day(piece):
    """A line about a custom people keep today, not about the myth's own figures."""
    return bool(CUSTOM_WORDS.search(piece)) and bool(re.search(
        r"\b(?:custom|customs|tradition|festival|ritual|families|family|today|every year|each year|to this day|"
        r"dhanteras|diwali|deepavali|holi|navratri|onam|pongal)\b", piece, re.I))


def hook_grammar(plan, piece, cast, catalog, tradition=""):
    """The reference's picture for lines the model tends to stage as people standing about. Only character and place
    shots are replaced; an object, detail or symbol the model chose stays. Returns the plan, changed in place."""
    named = mentioned_at(piece, cast)
    if plan["type"] not in ("character", "place") and not (plan["type"] == "object" and present_day(piece)):
        return plan
    drinking = DRINK_WORDS.search(piece) and named
    who = next((c for c in named if not cast[c].get("extra")), None) or (
        plan["subject"][1] if plan["subject"] and plan["subject"][0] == "person" else None)
    if (lineup := shotkinds.lineup_of(piece)) and who:
        # "the sixth avatar of Vishnu": the line points at the others, so they are shown, in a row, with the subject.
        plan.update(type=shotkinds.LINEUP, lineup=lineup, subject=("person", who), partner=None, gesture=None,
                    frame="wide")
    elif DETAIL_WORDS.search(piece) and re.search(r"throat\w*|neelakantha|nilakantha", piece, re.I) and named:
        who = next((c for c in named if c == "shiva"), named[0])
        plan.update(type="detail", subject=("person", who), partner=None, part="throat", frame="close")
    elif MONSTER_WORDS.search(piece) and COSMIC_WORDS.search(piece) and not drinking and not shotkinds.explains_sky(
            piece, cast, named):
        face = next((c for c in named if cast[c].get("head") != "human" or "demon" in str(cast[c].get("role", "")).lower()
                     or "asura" in cast[c].get("groups", [])), None) or (named[0] if named else None)
        if face and catalog["props"]:
            plan.update(type="detail", subject=("person", face), partner=None, part="face", frame="close")
        else:
            plan.update(type="symbol", effect="dark-entity", subject=None, partner=None)
    elif shotkinds.hook(plan, piece, cast, catalog, named, tradition):
        pass
    elif DARK_WORDS.search(piece) and not drinking:
        plan.update(type="symbol", effect="dark-entity", subject=None, partner=None)
    elif PIVOT_WORDS.search(piece):
        plan.update(type="symbol", effect="radiant-burst", subject=None, partner=None, gesture=None)
        if re.search(r"\b(?:milk|churn\w*|ocean|sea)\b", piece, re.I) and "milk-ocean" in catalog["settings"]:
            plan["setting"] = "milk-ocean"
    elif present_day(piece) and not named:
        thing = next((CUSTOM_OBJECTS[w] for w in re.findall(r"[a-z]+", piece.lower()) if w in CUSTOM_OBJECTS), None)
        if thing and entity(thing, cast, catalog):
            plan.update(type="object", subject=entity(thing, cast, catalog), partner=None, gesture=None)
        elif plan["type"] == "character":
            plan.update(type="place", subject=None, partner=None, gesture=None)
        plan["setting"] = custom_place(piece)
    elif present_day(piece) and plan["type"] != "place":
        thing = next((CUSTOM_OBJECTS[w] for w in re.findall(r"[a-z]+", piece.lower()) if w in CUSTOM_OBJECTS), None)
        if thing and entity(thing, cast, catalog):
            plan.update(type="object", subject=entity(thing, cast, catalog), partner=None, gesture=None)
            plan["setting"] = custom_place(piece)
    return plan


def custom_place(piece):
    return next((place for place, pattern in CUSTOM_PLACES if pattern.search(piece)), "village")


# --- Teams: plural agents doing what the sentence says ---------------------------------------------------------

def groups_in(text):
    """The plural groups a text speaks of (deva, asura, ...), in the order it names them."""
    found = sorted((m.start(), base) for base, pattern in GROUP_WORDS if (m := pattern.search(text)))
    return [base for _, base in found]


def group_start(text, base):
    pattern = next(p for b, p in GROUP_WORDS if b == base)
    return pattern.search(text).start()


def team_of(piece, cast, context=""):
    """The team shot a sentence calls for, or None. A plural agent with a collective action verb (gods and demons
    churn, pull, fight, gather) is the agent doing it; a named agent who curses a group is shown pointing at the group;
    an abstract loss (strength draining away) is the group fading. An object or detail shot is only for a sentence whose
    subject is a thing."""
    groups = groups_in(piece)
    named = mentioned_at(piece, cast)
    if curse := CURSE_WORDS.search(piece):
        agent = next((c for c in named if verbs_at(piece, c) < curse.start()), None)
        victims = [g for g in groups if group_start(piece, g) > curse.start()]
        if agent and victims:
            return {"kind": "victims", "groups": victims[:1], "agent": agent}
    for kind, pattern in (("pull", PULL_VERBS), ("clash", CLASH_VERBS), ("gather", GATHER_VERBS)):
        verb = pattern.search(piece)
        if not verb:
            continue
        agents = [g for g in groups if group_start(piece, g) < verb.start()]
        if not agents or any(verbs_at(piece, c) < verb.start() for c in named):
            continue
        if kind == "gather" and agents == ["villager"]:
            continue  # a crowd of pilgrims or villagers is the model's own staging
        pose = next((pose for stem, pose in GATHER_POSE if re.search(stem, piece, re.I)), "stand") if kind == "gather" else None
        return {"kind": kind, "groups": agents[:2], "pose": pose}
    if DRAIN_WORDS.search(piece) and not any(verbs_at(piece, c) >= 0 and verbs_at(piece, c) < DRAIN_WORDS.search(piece).start()
                                             for c in named):
        who = (groups or groups_in(context))[:1]
        if who:
            return {"kind": "fade", "groups": who}
    return None


def team_look(base, cast, catalog, tradition):
    """The cast id of the generic figure for a group, adding it (as an extra, so no line treats it as a named
    character) when the director's cast has none."""
    cid = next((c for c, look in cast.items() if re.sub(r"-\d+x*$", "", c) == base), None)
    if cid:
        return cid
    import gods
    look = {"role": GROUP_ROLE[base], "rig": "man", "outfit": "robe", "colour": GROUP_COLOUR[base], "accent": "gold",
            "hair": "short", "hair_colour": "night", "beard": False, "headwear": "none", "head": "human", "extra": True}
    if base in ("deva", "asura"):
        look["groups"] = ["gods" if base == "deva" else "demons"]
    look = gods.apply(base, look, catalog.get("rig_options"), str(tradition or "").lower() or None)
    cast[base] = {**look, "extra": True}
    return base


def row_of(base, size, cast):
    """`size` ids of one group: the first is the group's own cast entry, the others copies of it."""
    members = [base]
    for n in range(2, size + 1):
        name = f"{base}-{n}"
        while name in cast and not cast[name].get("extra"):
            name += "x"
        cast.setdefault(name, {**copy.deepcopy(cast[base]), "extra": True})
        members.append(name)
    return members


# --- The rules that hold when the model forgets ---------------------------------------------------------------

def signature(plan):
    """What the shot shows, for the rule that no two shots in a row show the same thing."""
    if plan["type"] == "team":
        return "team", (plan["team"]["kind"], *plan["team"]["groups"]), plan["frame"]
    if plan["type"] == "symbol":
        return "symbol", (plan["effect"],), plan["frame"]
    if plan["type"] == shotkinds.DIAGRAM:
        return "diagram", (plan["place"],), plan["frame"]
    people = tuple(sorted(x[1] for x in (plan["subject"], plan["partner"]) if x))
    return plan["type"], people, plan["frame"]


def staged_signature(scene, cast):
    """The signature of a line the director staged and the shot pass left whole: its people and framing."""
    ids = tuple(sorted(a["id"] for a in scene.get("actors", []) if not a.get("hidden") and a["id"] in cast))
    if not ids:
        return None
    shot = (scene.get("camera") or [{}])[0].get("shot")
    return "character", ids, shot if shot in FRAMES else None


ROTATE_EFFECTS = ("radiant-burst", "light-cone")


def avoid_repeat(item, previous, catalog, capable):
    """The same picture twice in a row is never cut: the second shot shows something else about its sentence."""
    kind = item["type"]
    if kind in (shotkinds.DIAGRAM, shotkinds.INSET):
        item.update(type="place", place=None, inset=None, subject=None, partner=None)
    elif kind == "symbol":
        if item["effect"] in ROTATE_EFFECTS:
            item["effect"] = next(e for e in ROTATE_EFFECTS if e != item["effect"])
        else:
            item.update(type="place", effect=None)
    elif kind == "team" and item["team"]["kind"] == "fade":
        item.update(type="symbol", team=None, effect="light-cone")  # the loss, as a light draining from the set
    elif kind == "character" and item["subject"] and item["subject"][0] == "person" and not item["partner"]:
        item.update(type="detail", part="face", frame="close")  # the same person again: their face, close
    elif kind == "detail" and item["subject"] and item["subject"][0] == "person":
        item.update(type="character", part=None, frame="wide")
    elif kind == "object" and capable["detail"] and item["subject"] and item["subject"][0] == "prop":
        item.update(type="detail", frame="close")
    elif kind == "detail" and item["subject"] and item["subject"][0] == "prop":
        item.update(type="object", part=None, frame="wide")


def default_frame(plan, previous):
    options = {"team": ("wide", "medium", "close"), "character": ("medium", "close", "wide"), "object": ("medium", "close", "wide"),
               "detail": ("close", "medium", "wide"), "place": ("wide", "medium", "close"),
               "symbol": ("wide", "medium", "close"), "diagram": ("wide", "medium", "close"),
               "inset": ("wide", "medium", "close"), "lineup": ("wide", "wide", "wide")}[plan["type"]]
    return options[0] if previous is None or previous[0] != plan["type"] else options[1]


# The gesture a verb carries, so no figure stands in a line-up doing nothing: (words, gesture, needs a partner).
GESTURE_VERBS = (
    (re.compile(r"\b(?:curs\w+|condemn\w*|point\w*|accus\w*|command\w*|order\w*|demand\w*|warn\w*|banish\w*)\b", re.I), "point-at", True),
    (re.compile(r"\b(?:gives?|gave|giving|offer\w*|presents?|presented|grants?|granted|bestow\w*|hands?\s+(?:over|him|her|them)|"
                r"holding|holds?|held|carr(?:y|ies|ied)|brings?|brought|showed|shows?)\b", re.I), "hold-up", False),
    (re.compile(r"\b(?:pray\w*|worship\w*|chant\w*|meditat\w*|bless\w*|vow\w*|plead\w*|beg\w*)\b", re.I), "pray", False),
    (re.compile(r"\b(?:bow\w*|kneel\w*|salut\w*|greet\w*|honou?r\w*|thank\w*)\b", re.I), "bow", False),
    (re.compile(r"\b(?:afraid|fear\w*|frighten\w*|terrif\w+|cower\w*|trembl\w+|shrank|shrink\w*|flinch\w*|recoil\w*|"
                r"stagger\w*|gasp\w*)\b", re.I), "recoil", False),
    (re.compile(r"\b(?:cheer\w*|celebrat\w+|rejoic\w+|triumph\w*|laugh\w*|danc\w+|joy\w*|victor\w+)\b", re.I), "celebrate", False),
    (re.compile(r"\b(?:puzzl\w+|wonder\w*|think\w*|thought|ponder\w*|remember\w*|remembered|recall\w*|forgot|forgotten|"
                r"confus\w+|doubt\w*|unsure|hesitat\w*)\b", re.I), "think", False),
    (re.compile(r"\b(?:wav(?:e|es|ed|ing)|farewell|goodbye|called out|calls out|shout\w*)\b", re.I), "wave", False),
    (re.compile(r"\b(?:agree\w*|nodd\w+|understood|understand\w*|accept\w*|promis\w+|answered|replied)\b", re.I), "nod", False),
    (re.compile(r"\b(?:said|says|asked|asks|spoke|speaks|told|tells|whisper\w*|explain\w*|declar\w+|announc\w+)\b", re.I), "talk-to", True),
)


def gesture_for(piece, has_partner):
    """The gesture the sentence's verb carries, or None. A gesture aimed at someone needs a partner in the picture."""
    for pattern, gesture, aimed in GESTURE_VERBS:
        if pattern.search(piece or ""):
            if aimed and not has_partner:
                continue
            return gesture
    return None


def one_gesture(plan, piece):
    """At most one gesture per character shot; walking and running only when the sentence is about travel."""
    gesture = plan.get("gesture")
    if plan["type"] == "character" and not gesture and not plan.get("pose"):
        gesture = gesture_for(piece, bool(plan["partner"] and plan["partner"][0] == "person" or plan["target"]))
    if plan["type"] != "character" or not gesture:
        plan["gesture"] = None
        return
    if gesture in TRAVEL_GESTURES:
        if not TRAVEL_WORDS.search(piece):
            gesture = None
    elif gesture not in GESTURES:
        gesture = None
    if gesture in NEEDS_TARGET and not (plan["partner"] or plan["target"]):
        gesture = None
    plan["gesture"] = gesture


def plan(scene, cast, catalog, previous=None, before="", tradition=""):
    """The ordered shot plans for a scene's narration, rules applied. `previous` is the signature of the shot before,
    `before` the narration of the line before."""
    pieces = split_line(scene["narration"])
    given = scene.get("shots") or []
    scene_ids = [a["id"] for a in scene.get("actors", []) if a["id"] in cast and not a.get("hidden")
                 and not cast[a["id"]].get("creature")]
    context = scene.get("narration", "")
    referent = previous[1][0] if previous and previous[0] in ("character", "detail") and len(previous[1]) == 1 else None
    plans = []
    for i, piece in enumerate(pieces):
        plans.append(resolve(given[i] if i < len(given) else {}, piece, cast, catalog, scene_ids, context,
                             before if i == 0 else pieces[i - 1], referent))
        # "his hands" in the next sentence is the person of this one, not of the scene before.
        subject = plans[-1].get("subject")
        if plans[-1]["type"] in ("character", "detail") and subject and subject[0] == "person":
            referent = subject[1]
    capable = capability(catalog)
    out = []
    for item in plans:
        if team := team_of(item["text"], cast, context):
            item.update(type="team", team=team, subject=None, partner=None, gesture=None, effect=None, part=None)
        else:
            hook_grammar(item, item["text"], cast, catalog, tradition)
            if (item["type"] == "character" and CURSE_WORDS.search(item["text"]) and not item["gesture"]
                    and not item["pose"]):
                if item["partner"] and item["partner"][0] == "person":
                    item["gesture"] = "point-at"  # the curse is the decisive line: an arm out at its target
                else:
                    item["pose"] = "point"
        one_gesture(item, item["text"])
        if item["type"] == "symbol" and item["effect"] in BACKDROP_SYMBOLS:
            item["subject"] = item["partner"] = None
        if item["type"] == "place":
            item["subject"] = item["partner"] = None
        if item["type"] == "symbol" and item["effect"] == shotkinds.STAIN:
            item["subject"] = item["partner"] = None
        if (previous is not None and signature(item)[:2] == previous[:2]
                and not (item["blend"] or CHANGE_WORDS.search(item["text"]))):  # a change in the same figure is the point
            avoid_repeat(item, previous, catalog, capable)
            if item["type"] in ("place", "symbol", shotkinds.DIAGRAM):
                item["subject"] = item["partner"] = None
        item["frame"] = item["frame"] or default_frame(item, previous)
        if previous is not None and signature(item) == previous:
            item["frame"] = next(f for f in FRAMES if (item["type"], signature(item)[1], f) != previous)
        if (out and signature(item) == signature(out[-1]) and item["type"] != "symbol"
                and item["frame"] == out[-1]["frame"]):
            item["frame"] = next(f for f in FRAMES if f != out[-1]["frame"])
        out.append(item)
        previous = signature(item)
    return out


# --- Building the scenes --------------------------------------------------------------------------------------

LETTERS = "abcdefghijklmnopqrstuvwxyz"
PROP_HEIGHT = 300  # object shots draw the prop about this tall (pixels of the 720-high frame)
PUSH = {"wide": "medium", "medium": "close", "close": "close", "extreme-wide": "establishing", "establishing": "wide"}


def push(key, capable, amount=PUSH_BY):
    if capable["push"]:
        key["push"] = amount
    return key


def camera_for(item, on, frame_ids, length, capable, person, part=None, fill=None):
    """Opening key with a slow push: the engine's own `push` when the manifest has it, else a second, tighter key
    that the engine drifts to over the shot. Object and detail shots fall back to close and insert on an older engine."""
    kind, frame = item["type"], item["frame"]
    if kind == "place":
        return [push({"t": 0, "shot": "extreme-wide"}, capable)] if capable["push"] else [
            {"t": 0, "shot": "extreme-wide"}, {"t": round(length * 0.8, 2), "shot": "establishing"}]
    if kind == "symbol":
        return [{"t": 0, "shot": "wide" if item["effect"] in BACKDROP_SYMBOLS or item["effect"] == shotkinds.STAIN else "establishing"}]
    if kind == shotkinds.DIAGRAM or kind == shotkinds.INSET and not on:
        return [{"t": 0, "shot": "wide"}]
    if kind == shotkinds.LINEUP:
        return [push({"t": 0, "shot": "wide", "frame": frame_ids}, capable)]
    if kind == "detail":
        if capable["detail"]:
            return [push({"t": 0, "shot": "detail", "on": f"{on}.{part}" if part else on,
                          **({"fill": fill} if fill else {})}, capable)]
        if person:
            return [{"t": 0, "shot": "insert", "on": on}]  # an insert with no frame is the face portrait
        return [{"t": 0, "shot": "close", "on": on, "frame": [on]}]
    if kind == "object":
        if capable["object"]:
            return [push({"t": 0, "shot": "object", "on": on, **({"fill": fill} if fill else {})}, capable)]
        first = {"t": 0, "shot": "medium" if frame != "close" else "close", "on": on}
        return [first, {"t": round(length * 0.8, 2), "shot": "close", "on": on}] if frame != "close" else [first]
    start = {"wide": "wide", "medium": "medium", "close": "close"}[frame]
    keys = [{"t": 0, "shot": start, "on": on, "frame": frame_ids, "follow": True}]
    if start == "close":
        keys[0]["portrait"] = "push"
    elif capable["push"]:
        push(keys[0], capable)
    elif start != PUSH[start] and length >= 3.0:
        keys.append({"t": round(length * 0.75, 2), "shot": PUSH[start], "on": on, "frame": frame_ids, "follow": True})
    return keys


def object_prop(subject, scale_hint=1.0, catalog=None, capable=None):
    kind, name = subject
    if kind == "prop":
        spec = (catalog or {}).get("props", {}).get(name, {})
        if capable and capable["object"]:
            at = {"x": 0.5, "y": 0.42} if spec.get("floats") and name == "moon" else {"x": 0.5}
            return {"kind": name, "scale": 1.4 if name == "moon" else 1.0, "at": at}
        scale = min(4.0, max(0.5, PROP_HEIGHT / spec.get("height", 100) * scale_hint))
        return {"kind": name, "scale": round(scale, 2)}
    return {"kind": "icon", "icon": name, "scale": round(min(4.0, 2.4 * scale_hint), 2)}


def build_scene(parent, item, index, count, length, cast, catalog, capable, can_front, parent_group, tradition=""):
    sid = f'{parent["id"]}{LETTERS[index]}'
    scene = {"id": sid, "narration": item["text"], "duration": length,
             "setting": copy.deepcopy(parent["setting"]), "actors": [], "props": [], "timeline": [], "looks": {},
             "shot_kind": item["type"]}
    if parent.get("accent"):
        scene["accent"] = parent["accent"]
    place = item.get("setting")
    if place and place in catalog["settings"] and (
            place == "milk-ocean" or place in shotkinds.PLACES or scene["setting"].get("id") in TEMPLE_SETTINGS):
        scene["setting"] = {"id": place, "time": scene["setting"].get("time", "day"),
                            "weather": scene["setting"].get("weather", "calm")}
    kind, subject, partner = item["type"], item["subject"], item["partner"]
    on, person, part, fill = None, False, None, None
    frame_ids = []
    if kind in ("character", shotkinds.INSET) and subject and subject[0] == "person":
        person = True
        figures = [subject[1]] + ([partner[1]] if partner and partner[0] == "person" else [])
        spots = [0.5] if len(figures) == 1 else [0.4, 0.6]
        for cid, x in zip(figures, spots):
            pose = item["pose"] if cid == figures[0] and item["pose"] else "stand"
            if kind == shotkinds.INSET:
                x = 0.3
            actor = {"id": cid, "at": {"x": x}, "pose": pose, "scale": (1.15 if len(figures) == 1 else 0.8) * (0.75 if cast.get(cid, {}).get("rig") == "large" else 1),
                     "facing": "right" if len(figures) == 1 or x < 0.5 else "left"}
            if len(figures) == 2:
                actor["facing"] = figures[1 - figures.index(cid)]
            before = next((a for a in parent.get("actors", []) if a["id"] == cid), {})
            if before.get("emotion"):
                actor["emotion"] = before["emotion"]
            if parent.get("looks", {}).get(cid):
                scene["looks"][cid] = copy.deepcopy(parent["looks"][cid])
            scene["actors"].append(actor)
        if partner and partner[0] == "prop":  # a mount or a held thing
            prop = {"id": partner[1], "kind": partner[1], "at": {"x": 0.5}, "scale": 1.0}
            if catalog["props"][partner[1]].get("carriesRiders"):
                prop.update(scale=1.15)
                scene["actors"][0].update(on=prop["id"], pose="sit", at={"x": 0.5}, scale=0.55)
            else:
                scene["actors"][0]["holding"] = prop["id"]
            scene["props"].append(prop)
        frame_ids = [a["id"] for a in scene["actors"]] + [p["id"] for p in scene["props"] if p["id"] in
                                                         {a.get("on") for a in scene["actors"]}]
        on = figures[0]
        if (cue := item["gesture"]):
            who, other = figures[0], (figures[1] if len(figures) > 1 else item["target"])
            action = {"t": round(min(0.9, length * 0.2), 2), "do": cue, "who": who}
            if cue in NEEDS_TARGET:
                action["target"] = other
            if cue in TRAVEL_GESTURES:
                action["target"] = other
            if cue == "hold-up" and not scene["actors"][0].get("holding"):
                action = None
            if action:
                scene["timeline"].append(action)
    elif kind in ("object", "detail") and subject and subject[0] in ("prop", "icon"):
        spec = catalog["props"].get(subject[1], {}) if subject[0] == "prop" else {}
        part = item["part"] if item["part"] in spec.get("parts", ()) else None
        prop = {"id": subject[1] if subject[0] == "prop" else "focus", "at": {"x": 0.5},
                **object_prop(subject, 1.6 if kind == "detail" else 1.0, catalog, capable)}
        if prop["kind"].startswith("emblem-"):
            prop["scale"] = 1.15  # an emblem is a whole portrait: it fills the frame in its own glow
        elif prop["kind"] != "icon" and kind == "object":
            prop["aura"] = True  # a treasure stands in its own soft light
        if prop["kind"] == "icon" and kind == "object":
            scene["timeline"].append({"t": 0.2, "do": "effect", "kind": "glow", "from": "focus", "amount": 20,
                                      "colour": "#ffd27a", "duration": round(max(1.0, length * 0.7), 2)})
        scene["props"].append(prop)
        if (kind == "detail" and part == "foot" and capable["detail"]
                and re.search(r"garland|flowers?", parent["narration"], re.I) and "garland" in catalog["props"]):
            # The foot comes down on what the line is about: the garland lies at the elephant's feet.
            prop["at"] = "center-left"
            prop["scale"] = 1.2
            scene["props"].append({"id": "garland", "kind": "garland", "at": {"x": 0.408}, "scale": 1, "z": 1})
        on, fill = prop["id"], (0.6 if kind == "detail" else None)
    elif kind in ("object", "detail") and subject and subject[0] == "person":
        person = True
        scene["actors"].append({"id": subject[1], "at": {"x": 0.5}, "pose": "stand", "facing": "right",
                                "scale": 1.4 if kind == "detail" else 1.15})
        on = subject[1]
        part = PERSON_PARTS.get(item["part"] or "", "face") if kind == "detail" else None
    elif kind == "team":
        on, frame_ids = build_team(scene, item["team"], cast, catalog, length, parent, tradition)
        person = True
    elif kind == "symbol":
        effect = item["effect"]
        if effect == shotkinds.STAIN:
            scene["setting"] = {"id": item["place"] or "top-down-ground", "time": "day"}
            scene["timeline"].append(shotkinds.stain_effect(length))
        else:
            if effect in BACKDROP_SYMBOLS and VOID in catalog["settings"]:
                scene["setting"] = {"id": VOID}
            scene["timeline"].append({"t": 0.1, "do": "effect", "kind": effect, "from": {"x": 0.5, "y": 0.6},
                                      "amount": 40, "duration": round(length + 2, 2)})  # never fades inside the shot
    elif kind == shotkinds.LINEUP:
        frame_ids = shotkinds.build_lineup(scene, item["lineup"], subject[1], cast)
        person = True
    elif kind == shotkinds.DIAGRAM:
        scene["setting"] = {"id": item["place"], "time": "night"}
        if subject and subject[0] == "person":
            person = True
            scene["actors"].append({"id": subject[1], "at": {"x": 0.5}, "pose": "stand", "facing": "right", "scale": 1.0})
            scene["inset"] = shotkinds.inset_spec(None, subject[1])
            on = subject[1]
    if kind == shotkinds.INSET:
        scene["inset"] = shotkinds.inset_spec(item["inset"], None)
    if kind == "team" and item["team"]["kind"] in ("gather", "clash") and shotkinds.is_crowd(item["text"]):
        scene["timeline"].append(shotkinds.crowd_effect(length))
    water = catalog["settings"].get(scene["setting"].get("id"), {}).get("water") and not scene["setting"].get("room")
    if water:  # people never stand on water: the shore line, as hold_establishing puts it
        for actor in scene["actors"]:
            actor["at"]["y"] = 0.58
    present = [a["id"] for a in scene["actors"]]
    scene["presence"] = {
        "present": present, "enters": {}, "leaves": {}, "falls": [], "transforms": {}, "moves": [],
        "dialogue": [present[:2]] if len(present) == 2 and any(c["do"] == "talk-to" for c in scene["timeline"]) else [],
        "facing": [], "postures": {a["id"]: {"pose": a.get("pose", "stand"), "on": "none"} for a in scene["actors"]},
        "posture_changes": {}}
    cam = camera_for(item, on, frame_ids or ([on] if on else []), length, capable, person, part, fill)
    scene["camera"] = cam
    people = [a["id"] for a in scene["actors"]]
    scene["sequence"] = {"id": sid, "purpose": item["text"][:160],
                         "cast": people, "group": parent_group}
    scene["line"] = parent["id"]  # the staged line this shot was cut from (the vision repair restages lines)
    return scene


ROW_SIZE = 4


def build_team(scene, team, cast, catalog, length, parent, tradition=""):
    """Fill a team shot: rows of the group's figures doing the sentence's action. Returns (lead id, frame ids)."""
    kind = team["kind"]
    ids = [team_look(base, cast, catalog, tradition) for base in team["groups"]]
    actors, props, timeline = [], [], []
    if kind in ("pull", "clash"):
        spans = [(0.08, 0.4), (0.6, 0.92)] if len(ids) > 1 else [(0.08, 0.4)]
        rope = kind == "pull" and "tug-rope" in catalog["props"]
        for side, (cid, (low, high)) in enumerate(zip(ids, spans)):
            for i, name in enumerate(row_of(cid, ROW_SIZE, cast)):
                x = low + (high - low) * (i + 0.5) / ROW_SIZE
                actors.append({"id": name, "at": {"x": round(x, 4)}, "pose": "determined" if rope else "stand",
                               "scale": 0.8, "facing": "right" if side == 0 else "left"})
        if rope:
            props.append({"id": "tug-rope", "kind": "tug-rope", "at": {"x": 0.5}, "scale": 0.9, "z": -1})
    elif kind == "victims":
        agent, cid = team["agent"], ids[0]
        actors.append({"id": agent, "at": {"x": 0.3}, "pose": "point", "scale": 1.15, "facing": "right"})
        members = row_of(cid, 3, cast)
        for i, name in enumerate(members):
            actors.append({"id": name, "at": {"x": round(0.58 + 0.14 * i, 4)}, "pose": "cower", "scale": 0.8,
                           "facing": "left"})
        timeline.append({"t": 0.3, "do": "point-at", "who": agent, "target": members[0]})
        if parent.get("looks", {}).get(agent):
            scene["looks"][agent] = copy.deepcopy(parent["looks"][agent])
    elif kind == "fade":
        members = row_of(ids[0], ROW_SIZE, cast)
        for i, name in enumerate(members):
            actors.append({"id": name, "at": {"x": round(0.2 + 0.6 * (i + 0.5) / ROW_SIZE, 4)}, "pose": "stand",
                           "scale": 1.0, "facing": "right"})
            start = round(0.3 + i * max(0.2, length * 0.45 / ROW_SIZE), 2)
            timeline.append({"t": start, "do": "effect", "kind": "glow", "from": name, "amount": 20,
                             "colour": "#ffd27a", "duration": round(max(1.0, length * 0.5), 2)})
            timeline.append({"t": round(start + 0.2, 2), "do": "hide", "who": name,
                             "duration": round(max(0.8, length * 0.4), 2)})
    else:  # gather: one row, doing what the sentence says
        members = row_of(ids[0], ROW_SIZE + 1, cast)
        for i, name in enumerate(members):
            actors.append({"id": name, "at": {"x": round(0.12 + 0.76 * (i + 0.5) / len(members), 4)},
                           "pose": team.get("pose") or "stand", "scale": 0.9, "facing": "right"})
    scene["actors"], scene["props"], scene["timeline"] = actors, props, timeline
    scene["team"] = kind
    return actors[0]["id"], [a["id"] for a in actors] + [p["id"] for p in props]


def lengths(parent, pieces):
    """Planned seconds per piece: the line's planned time shared by word count, within the shot range."""
    total = max(1, sum(words(p) for p in pieces))
    planned = max(parent.get("duration", 0), sum(estimate(p) for p in pieces))
    return [round(min(SHOT_MAX, max(SHOT_MIN, planned * words(p) / total)), 2) for p in pieces]


def splittable(scene):
    """Scenes the pass leaves alone: cards, graphics, replays, orbits and inserts. A choreographed action line is cut
    too when it has several sentences, or when its one sentence is about a thing (expand_scene)."""
    if any(scene.get(key) for key in ("card", "graphic", "replay", "insert", "setpiece")):
        return False
    if any(a.get("do") == "orbit" for a in scene.get("timeline", [])):
        return False
    return bool(scene.get("narration", "").strip()) and not scene.get("counter")


def expand_scene(scene, cast, catalog, previous, can_front, tradition="", before=""):
    """The scene as its sentence shots, with the transition into each, and the last shot's signature. None leaves
    the scene as staged."""
    capable = capability(catalog)
    shots = plan(scene, cast, catalog, previous, before, tradition)
    import patterns
    action = (scene.get("key") or {}).get("pattern") in patterns.ACTION
    if len(shots) == 1 and shots[0]["type"] == "character" and (action or not scene.get("shots")):
        return None, None  # one sentence about people: the director's own staging (hero rules) already shows it
    pieces = [s["text"] for s in shots]
    group = (scene.get("sequence") or {}).get("id") or scene["id"]
    out = []
    for i, (item, length) in enumerate(zip(shots, lengths(scene, pieces))):
        built = build_scene(scene, item, i, len(shots), length, cast, catalog, capable, can_front, group, tradition)
        if i == 0:
            built["transition_in"] = "dissolve" if scene.get("transition_in") == "continue" else scene.get(
                "transition_in", "dissolve")
            heading = {k: v for k, v in (scene.get("sequence") or {}).items() if k in ("headline", "headline_at", "subline")}
            if heading.get("headline_at") == scene["id"]:
                heading["headline_at"] = built["id"]
            built["sequence"].update(heading)
        else:
            blend = (capable["blend"] and shots[i - 1]["subject"] == item["subject"] and item["subject"]
                     and item["type"] == "character" == shots[i - 1]["type"]
                     and (item["blend"] or CHANGE_WORDS.search(item["text"])))
            built["transition_in"] = "double-exposure" if blend else "dissolve"
        out.append(built)
    return out, signature(shots[-1])


def unnamed_objects(episode):
    """Object and detail shots whose prop is named neither in their own line nor in the line before. Returns
    [(scene id, prop)]; the per-video check that fails a shot of a treasure chest for "the child opened his eyes"."""
    out, before = [], ""
    cast = episode.get("cast", {})
    for scene in episode["scenes"]:
        text = scene.get("narration", "")
        if scene.get("shot_kind") in ("object", "detail"):
            for prop in scene.get("props", []):
                name = prop.get("icon") if prop.get("kind") == "icon" else prop.get("kind")
                if name and name not in cast and prop.get("id") != "garland" and not names_thing(
                        name, text, before, scene.get("line_text", "")):
                    # An icon the model named by another word is found through the id it was staged under.
                    out.append((scene["id"], name))
        before = text or before
    return out


def expand(episode, catalog, can_front):
    """Replace every splittable story scene by its sentence shots. Returns {line id: [new scene ids]}."""
    if episode.get("format") != "story":
        return {}
    cast, result, scenes, previous, before = episode["cast"], {}, [], None, ""
    for scene in episode["scenes"]:
        built, signed = (expand_scene(scene, cast, catalog, previous, can_front, episode.get("tradition", ""), before)
                         if splittable(scene) else (None, None))
        before = scene.get("narration", "") or before
        if not built:
            scene.pop("shots", None)
            scenes.append(scene)
            # A line left as the director staged it still counts as the shot before the next: never the same
            # people and framing twice in a row across lines.
            previous = staged_signature(scene, cast) if splittable(scene) else None
            continue
        result[scene["id"]] = [s["id"] for s in built]
        scenes.extend(built)
        previous = signed
    for before, scene in zip(scenes, scenes[1:]):
        # A held line after a line that was cut into shots no longer follows the same sequence and place.
        if scene.get("transition_in") == "continue" and scene["id"] not in {i for ids in result.values() for i in ids} and (
                (before.get("sequence") or {}).get("id") != (scene.get("sequence") or {}).get("id")
                or any((before.get("setting") or {}).get(k) != (scene.get("setting") or {}).get(k)
                       for k in ("id", "room", "time", "weather"))):
            scene["transition_in"] = "dissolve"
    episode["scenes"] = scenes
    return result
