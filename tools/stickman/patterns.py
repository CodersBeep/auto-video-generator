"""Director v2 patterns: the model picks a pattern and fills its slots, code choreographs the scene.

A beat is a small dict such as {"pattern": "handover", "who": ["zeus", "pandora"], "object": "jar",
"place": "ancient-courtyard", "time": "dusk", "mood": "curious"}. `expand` turns it into the raw scene shape the
model used to write in full (setting, actors, props, timeline, camera), which then goes through the director's
usual clean-up and checker, so the animator does not change. Each pattern is choreographed once, Icarus-style:
an entrance, the action, a reaction, and a camera push on the key moment, with timings scaled to the line.
"""

import re

import gods
import icons

PATTERNS = {
    "establish": "a place and who is there; someone looks around or greets (who: 1-2, object optional)",
    "journey": "someone travels or flies across the place toward somewhere (who: 1-7 walkers in leader-first order, or one flyer; object: destination, optional)",
    "discover": "someone finds, opens or uncovers a thing (who: 1, object: the thing)",
    "handover": "one person gives a thing to another (who: [giver, receiver], object: the thing)",
    "use": "someone eats, drinks, holds up, wields or works with a thing (who: 1, object: the thing)",
    "confront": "two people face each other; one warns, orders, argues or accuses (who: [speaker, listener])",
    "plead": "one person kneels or begs before another (who: [pleader, listened-to])",
    "transform": "a thing or person changes, by magic or force (who: 1-2, object: what changes, optional)",
    "strike": "one person hits another, with a weapon or bare hands; the other is knocked back (who: [attacker, target], object: weapon, optional)",
    "fight": "two people trade blows (who: [first, second], object: the first one's weapon, optional)",
    "embrace": "two people hug: reunion, love, comfort or forgiveness (who: [one, other])",
    "chase": "one person runs after another who flees (who: [pursuer, fleeing])",
    "fall": "someone is struck down, faints, dies or collapses (who: 1)",
    "eat": "someone eats or drinks (who: 1, object: the food or drink)",
    "grow": "someone grows huge, or shrinks tiny, by power or magic (who: 1-2, the second watches; mood; size: big or small)",
    "tower-over": "a giant or huge god looms over a small person (who: [small person, giant])",
    "react": "close on one person's feeling: fear, joy, grief, shock, doubt (who: 1)",
    "lesson": "a quiet ending or moral; one person alone with a symbol (who: 1, object: the symbol)",
    "triumph": "the hero wins: holds their weapon or prize high in bright light, others cheer (who: [hero, others...], object: what they hold up)",
    "freeform": "anything else: write the full scene instead (setting, actors, props, timeline, camera)",
}

EMOTIONS = ("neutral", "happy", "sad", "angry", "shock", "fear", "curious", "determined", "smug", "laughing")
TIMES = ("dawn", "day", "dusk", "night")
# Things a person can hold in one hand look right held up; bigger things stand on the ground beside them.
SMALL = 60


def _id(value, fallback):
    text = re.sub(r"[^a-z0-9-]", "", str(value or "").lower().replace(" ", "-")).strip("-")
    return text if text and text[0].isalpha() else fallback


def _who(beat, cast, count):
    """The beat's people, in order, limited to the cast; the first cast member when the model named none."""
    named = beat.get("who")
    named = [named] if isinstance(named, str) else named if isinstance(named, list) else []
    people = [n for n in (_id(n, "") for n in named) if n in cast]
    people = list(dict.fromkeys(people))
    if not people and cast:
        people = [next((n for n, look in cast.items() if "creature" not in look), next(iter(cast)))]
    return people[:count]


# Nouns that name a person or creature of the story: those are cast, never drawn as an icon or emoji.
PEOPLE = {"bride", "groom", "king", "queen", "guard", "soldier", "servant", "giant", "god", "goddess", "man", "woman",
          "boy", "girl", "child", "hero", "warrior", "priest", "sage", "maid", "maiden", "prince", "princess", "guest",
          "guests", "people", "crowd", "villager", "farmer", "thief", "wizard", "witch", "mother", "father", "son",
          "daughter", "brother", "sister", "wife", "husband", "stranger", "beggar", "sailor", "monster"}


# Words that name a drawable object, in the order they are tried: the specific before the general ("sea serpent"
# before "serpent"). Used for the plan's object noun and for the line itself (director.object_words).
OBJECT_WORDS = [
    ("kraken", r"kraken|giant octopus"),
    ("hydra", r"hydra|three-headed serpent"),
    ("world-serpent", r"world serpent|midgard serpent|j[oö]rmungandr"),
    ("nidhogg", r"nidh[oö]gg"),
    ("ship-of-nails", r"naglfar|ship (?:made )?of (?:the )?nails|nail ship"),
    ("sea-serpent", r"sea[- ]serpent|leviathan"),
    ("gorgon-head", r"(medusa'?s|gorgon'?s?|severed) head|head of (the )?(medusa|gorgon)|gorgon-head"),
    ("roast", r"oxen|ox|boars?|roast\w*|meat|carcass\w*|whole (lamb|goat|pig|deer)"),
    ("cauldron", r"cauldrons?|brew\w*|stew|potions? brewing"),
    ("veil", r"veils?|veiled"),
    ("snake", r"snakes?|serpents?|cobras?|nagas?|vipers?"),
    ("statue", r"statues?|idols?|monuments?"),
    ("weapon-rack", r"hooks?|pegs?|racks?|weapon-rack"),
    ("mountain", r"(lift|lifts|lifted|carr\w*|tears?|tore|uproot\w*|holds?|held|brings?|brought|hoists?)\s+"
                 r"(up\s+)?(\w+\s+){0,3}(mountain|hill|peak)s?\b|mountain peak"),
    ("chariot", r"chariots?"),
    ("garland", r"garlands?|wreaths?|malas?"),
    ("ring", r"(a|the|his|her|their|golden|gold|magic|signet|wedding) rings?"),
    ("chains", r"chains?|chained|shackle\w*|fetter\w*"),
    ("arrow", r"arrows?"),
    ("bridge", r"bridges?|causeway"),
    ("storm-cloud", r"storm[- ]?clouds?|thunderclouds?|dark clouds|tempest"),
    ("lightning", r"thunderbolts?|vajra|lightning bolts?"),
    ("hammer", r"mjolnir|mjöllnir"),
    ("mace", r"gada|club"),
    ("trident", r"trishula?|trident"),
    ("chakra", r"discus|sudarshana"),
    ("conch", r"shankha|conch"),
    ("jar", r"pithos|amphora"),
    ("lyre", r"lyres?|kithara|cithara|harps?|lutes?"),
    ("bucket", r"buckets?|pails?"),
    ("lantern", r"lanterns?"),
    ("teapot", r"tea[- ]?pots?"),
    ("cooking-pot", r"cooking[- ]pots?|stockpots?"),
    ("hand-mirror", r"(?:hand[- ]?held|hand)[- ]mirrors?"),
    ("suitcase", r"suitcases?|briefcases?"),
    ("toolbox", r"tool[- ]?box(?:es)?"),
    ("umbrella", r"umbrellas?|parasols?"),
    ("camera", r"(?:still|film|digital) cameras?|cameras?"),
    ("watering-can", r"watering[- ]cans?"),
    ("fishing-rod", r"fishing[- ](?:rods?|poles?)"),
    ("hay-bale", r"(?:hay|straw)[- ]bales?"),
    ("market-stall", r"market[- ]stalls?|vendor(?:'s)? stalls?"),
    ("bookshelf", r"bookshel(?:f|ves)|bookcases?"),
    ("wardrobe", r"wardrobes?|armoires?"),
    ("sofa", r"sofas?|couches?|settees?"),
    ("floor-rug", r"(?:floor[- ])?rugs?"),
    ("blackboard", r"blackboards?|chalkboards?"),
    ("washbasin", r"wash[- ]?basins?"),
    ("bicycle", r"bicycles?|pedal bikes?"),
    ("backpack", r"backpacks?|rucksacks?"),
    ("shovel", r"shovels?|spades?"),
    ("garden-fork", r"garden[- ]forks?|pitchforks?"),
    ("traffic-light", r"traffic[- ](?:lights?|signals?)|stoplights?"),
    ("street-lamp", r"street[- ](?:lamps?|lights?)"),
    ("guitar", r"(?:acoustic )?guitars?"),
    ("drum", r"drums?"),
    ("violin", r"violins?|fiddles?"),
    ("tambourine", r"tambourines?"),
    ("magnifying-glass", r"magnifying[- ]glass(?:es)?|hand[- ]lenses"),
    ("spectacles", r"spectacles|eyeglasses"),
    ("first-aid-kit", r"first[- ]aid[- ](?:kits?|cases?)"),
    ("pitcher", r"water[- ]jugs?|pitchers?"),
    ("frying-pan", r"frying[- ]pans?|skillets?"),
    ("wooden-spoon", r"(?:wooden|stirring)[- ]spoons?"),
]
OBJECT_PATTERNS = [(kind, re.compile(rf"\b({words})\b", re.I)) for kind, words in OBJECT_WORDS]


# Prop words that are more often a verb or a body part: "he saw the sun", "his small chest". A line names the thing only
# in the context a thing has. The check reads the words before the match (`start` is where the word begins).
BODY_CONTEXT = re.compile(r"\b(?:breath\w*|heart\w*|lungs?|ribs?|pound\w*|beat\w*|thump\w*|touch\w*|clutch\w*|press\w*|"
                          r"puff\w*|heav\w+|swell\w*|wound\w*|pierc\w*|pain\w*)\b", re.I)
TREASURE_CONTEXT = re.compile(r"\b(?:treasure|locked|wooden|iron|jewel\w*|coins?|lid|key|hoard|gold\w*)\b", re.I)
POSSESSIVE_BEFORE = re.compile(r"(?:\b(?:his|her|their|its|my|your|our|own|bare|broad|tiny|small|deep|whole)|['’]s|"
                               r"\b(?:to|into|on|across|against|in|through|from|at|over)\s+the)\s+$", re.I)
DETERMINER_BEFORE = re.compile(r"\b(?:a|an|the|his|her|their|its|old|rusty|iron|sharp)\s+$", re.I)


def word_is_thing(word, text, start):
    """False when the prop word at `start` is a verb or a body part in this text: "saw" after a pronoun, "chest" in
    "his chest" or "Breath returned to the small chest"; True for every other word."""
    text = text or ""
    before = text[:start]
    if word == "saw":
        return bool(DETERMINER_BEFORE.search(before))
    if word == "chest":
        if re.search(r"\b(?:treasure|locked|wooden|iron|jewel\w*|gold\w*)\s+$", before, re.I):
            return True
        if POSSESSIVE_BEFORE.search(before):
            return False
        sentence = re.split(r"(?<=[.!?])\s+", text[:start])[-1] + " " + re.split(r"[.!?]", text[start:])[0]
        return not BODY_CONTEXT.search(sentence) or bool(TREASURE_CONTEXT.search(sentence))
    return True


def object_kind(text, catalog):
    """The library kind a noun or line names through OBJECT_WORDS, earliest in the text first; None if none."""
    found = [(m.start(), kind) for kind, words in OBJECT_PATTERNS if kind in catalog["props"]
             for m in [words.search(text or "")] if m]
    return min(found)[1] if found else None


def thing_for(noun, catalog, pid):
    """(prop, library spec) for a held noun, or None when it names a person or nothing drawable."""
    return _thing({"object": noun}, catalog, pid=pid)


# Icons that are never a thing in a myth's world, whatever word found them: a stand-in symbol, or a modern object
# a plain word lands on ("the light at the exit" is a light bulb).
NOT_OBJECTS = {"sparkles", "light-bulb", "electric-plug", "battery", "mobile-phone", "television", "laptop"}


def _thing(beat, catalog, key="object", pid="thing"):
    """A prop for the beat's object: a library kind when it has one, otherwise an icon of the noun."""
    value = beat.get(key)
    if isinstance(value, dict):
        value = value.get("kind") or value.get("icon")
    if not isinstance(value, str) or not value.strip():
        return None
    noun = value.strip().lower()
    if noun.split()[-1] in PEOPLE:
        return None
    kind = noun.replace(" ", "-")
    props = catalog["props"]
    if kind not in props or kind == "icon":
        kind = object_kind(noun, catalog) or kind  # "ox" is the roast, "Medusa's head" the gorgon head
    if kind in props and kind != "icon":
        return {"id": pid, "kind": kind}, props[kind]
    # Icons must exist in the library: the noun, then its last word. Nothing fits: no prop at all. A stand-in symbol
    # (sparkles) in a hand reads as magic the story never had: Orpheus's lyre became a fistful of gold stars.
    for query in (noun, noun.split()[-1]):
        found = icons.resolve(query)
        # An icon of a person ("veil" finds a man in a veil) is never an object: people are cast and dressed. An icon
        # of a place ("sand" finds a desert with a cactus) is never one either: places are the setting.
        if found and found not in NOT_OBJECTS and icons.library()[found]["group"] not in ("people", "places"):
            return {"id": pid, "kind": "icon", "icon": query}, None
    return None


def _small(spec):
    return spec is None or spec.get("height", 100) <= SMALL


def _mood(beat, default):
    mood = beat.get("mood") or beat.get("emotion")
    return mood if mood in EMOTIONS else default


def _setting(beat, catalog, hint):
    place = beat.get("place") or beat.get("setting")
    if isinstance(place, dict):
        place = place.get("id")
    if place not in catalog["settings"]:
        place = (hint or {}).get("setting")
    time = beat.get("time") if beat.get("time") in TIMES else (hint or {}).get("time", "day")
    return {"id": place, "time": time} if place else {"time": time}


def cut(t, shot, on=None, shake=0.0, low=False):
    """A camera key that jumps to its framing at `t` (cut on the action) instead of drifting there.

    `low` looks up at the subject, so a god or giant looms over the frame.
    """
    key = {"t": round(t, 2), "shot": shot, "ease": "cut"}
    if on:
        key["on"] = on
    if shake:
        key["shake"] = shake
    if low:
        key["angle"] = "low"
    return key


_LOOMING = {}


def looms(cast, who):
    """Giants and the gods of myth are shot from below; ordinary people are not."""
    look = cast.get(who, {})
    return bool(look.get("giant") or gods.figure(who))


def _at(d, share):
    return round(max(0.2, min(d - 0.2, d * share)), 2)


def establish(beat, d, people, thing, mood):
    a = people[0]
    actors = [{"id": a, "at": "center-left", "facing": "right"}]
    timeline = [{"t": 0.3, "do": "emote", "who": a, "emotion": "curious"},
                {"t": _at(d, 0.45), "do": "think", "who": a}]
    camera = [{"t": 0, "shot": "establishing"}, {"t": _at(d, 0.65), "shot": "medium", "on": a}]
    props = []
    if len(people) > 1:
        b = people[1]
        actors.append({"id": b, "at": "right", "facing": a})
        timeline = [{"t": 0.3, "do": "look-at", "who": a, "target": b},
                    {"t": _at(d, 0.35), "do": "wave", "who": b},
                    {"t": _at(d, 0.55), "do": "walk-to", "who": a, "target": b}]
    elif thing:
        props.append({**thing[0], "at": "right"})
        timeline = [{"t": 0.3, "do": "look-at", "who": a, "target": thing[0]["id"]},
                    {"t": _at(d, 0.4), "do": "walk-to", "who": a, "target": thing[0]["id"]}]
    timeline.append({"t": _at(d, 0.75), "do": "emote", "who": a, "emotion": mood})
    return actors, props, timeline, camera


WALKING = re.compile(
    r"\b(?:walk(?:s|ed|ing)?|march(?:es|ed|ing)?|cross(?:es|ed|ing)?|set(?:s|ting)? out|"
    r"travel(?:s|led|ed|ling|ing)?|trudg(?:e|es|ed|ing)|climb(?:s|ed|ing)?|journey(?:s|ed|ing)?)\b", re.I)


def procession(scene, people, *, continued=False, held=False):
    """A leader and followers take equal steps across the ground at the same time."""
    if not people or (len(people) < 2 and not held):
        return
    duration = scene["duration"] if held else min(3.5, scene["duration"] * 0.8)
    # Leave room around the line for walking drift, held objects and a body tipping over.
    large_group = len(people) >= 5
    distance = min(0.14 if large_group else 0.18, duration * 0.065)
    span = 0.43 if large_group else (0.40 if held else 0.55)
    gap = min(0.15, span / max(1, len(people) - 1))
    tail = 0.16 if large_group else 0.10
    ids = {a["id"] for a in people}
    scene["timeline"][:] = [action for action in scene["timeline"]
                         if action.get("who") not in ids or action["do"] not in ("move", "walk-to", "run-to", "climb")]
    for i, actor in enumerate(people):
        x = tail + (len(people) - 1 - i) * gap
        if not continued:
            actor.update(at={"x": round(x, 4)}, facing="right")
        if held:
            scene["timeline"].append({"t": 0, "do": "move", "who": actor["id"], "path": "line",
                                      "to": {"x": round(x, 4)}, "stride": min(0.24, duration * 0.014),
                                      "duration": duration, "ease": "linear"})
        else:
            scene["timeline"].append({"t": 0.1, "do": "move", "who": actor["id"], "path": "line",
                                      "to": {"x": round(x + distance, 4)}, "duration": duration, "ease": "linear"})



def journey(beat, d, people, thing, mood, flying=False):
    a = people[0]
    if flying:
        actors = [{"id": a, "at": {"x": 0.12, "y": 0.4}, "pose": "fly", "facing": "right"}]
        timeline = [{"t": 0.2, "do": "move", "who": a, "to": {"x": 0.85, "y": 0.35}, "path": "arc",
                     "duration": round(d * 0.8, 2)}]
        camera = [{"t": 0, "shot": "wide"}, {"t": _at(d, 0.5), "shot": "medium", "on": a}]
        props = []
    elif len(people) > 1:
        actors = [{"id": cid} for cid in people]
        props, timeline = [], []
        camera = [{"t": 0, "shot": "wide", "frame": people}]
        procession({"timeline": timeline, "duration": d}, actors)
    else:
        actors = [{"id": a, "at": "far-left", "facing": "right"}]
        props = [{**thing[0], "at": "far-right"}] if thing else []
        travel = {"do": "walk-to", "target": props[0]["id"]} if props else {"do": "move", "to": "far-right"}
        timeline = [{"t": 0.2, **travel, "who": a, "duration": round(d * 0.7, 2)}]
        camera = [{"t": 0, "shot": "wide", "on": a}, {"t": _at(d, 0.8), "shot": "medium", "on": a}]
    timeline.append({"t": _at(d, 0.85), "do": "emote", "who": a, "emotion": mood})
    return actors, props, timeline, camera


def discover(beat, d, people, thing, mood):
    a = people[0]
    prop, spec = thing or ({"id": "thing", "kind": "chest"}, {"parts": ["lid"], "height": 70})
    props = [{**prop, "at": "center-right"}]
    if _small(spec) and prop["kind"] != "icon":
        props = [{"id": "stand", "kind": "table", "at": "center-right"}, {**prop, "at": "center-right", "on": "stand"}]
    actors = [{"id": a, "at": "left", "facing": prop["id"]}]
    timeline = [{"t": 0.3, "do": "walk-to", "who": a, "target": prop["id"]},
                {"t": _at(d, 0.45), "do": "reach", "who": a, "target": prop["id"]}]
    if spec and spec.get("parts"):
        timeline.append({"t": _at(d, 0.55), "do": "open", "who": f"{prop['id']}.{spec['parts'][0]}", "key": True})
    else:
        timeline[-1]["key"] = True
    timeline += [{"t": _at(d, 0.58), "do": "effect", "kind": "glow", "from": prop["id"], "amount": 20},
                 {"t": _at(d, 0.65), "do": "emote", "who": a, "emotion": mood},
                 {"t": _at(d, 0.7), "do": "lower-arm", "who": a}]
    camera = [{"t": 0, "shot": "wide"}, {"t": _at(d, 0.28), "shot": "medium", "on": a},
              cut(_at(d, 0.5), "close", prop["id"]), cut(_at(d, 0.66), "close", a)]
    return actors, props, timeline, camera


def handover(beat, d, people, thing, mood):
    giver = people[0]
    receiver = people[1] if len(people) > 1 else None
    if not thing:
        if not receiver:
            return react(beat, d, people, thing, mood)
        actors = [{"id": giver, "at": "center-left", "facing": receiver},
                  {"id": receiver, "at": "center-right", "facing": giver}]
        timeline = [{"t": _at(d, 0.5), "do": "reach", "who": giver, "target": receiver, "key": True}]
        return actors, [], timeline, [{"t": 0, "shot": "medium", "frame": people[:2]}]
    if not receiver:
        return use(beat, d, people, thing, mood)
    prop = thing[0]
    props = [{**prop, "at": "left"}]
    actors = [{"id": giver, "at": "left", "facing": receiver, "holding": prop["id"]},
              {"id": receiver, "at": "right", "facing": giver}]
    timeline = [{"t": 0.3, "do": "walk-to", "who": giver, "target": receiver},
                {"t": _at(d, 0.5), "do": "give", "who": giver, "to": receiver, "key": True},
                {"t": _at(d, 0.65), "do": "look-at", "who": receiver, "target": prop["id"]},
                {"t": _at(d, 0.72), "do": "emote", "who": receiver, "emotion": mood}]
    camera = [{"t": 0, "shot": "medium", "on": giver}, cut(_at(d, 0.48), "insert", prop["id"]),
              cut(_at(d, 0.6), "close", receiver)]
    return actors, props, timeline, camera


def use(beat, d, people, thing, mood):
    a = people[0]
    prop, spec = thing or ({"id": "thing", "kind": "icon", "icon": "star"}, None)
    if _small(spec):
        actors = [{"id": a, "at": "center", "facing": "right", "holding": prop["id"]}]
        props = [{**prop, "at": "center"}]
        timeline = [{"t": 0.3, "do": "look-at", "who": a, "target": prop["id"]},
                    {"t": _at(d, 0.4), "do": "pose", "who": a, "pose": "hold"},
                    {"t": _at(d, 0.55), "do": "effect", "kind": "sparkle", "from": prop["id"], "amount": 15}]
    else:
        actors = [{"id": a, "at": "center-left", "facing": prop["id"]}]
        props = [{**prop, "at": "center-right"}]
        timeline = [{"t": 0.3, "do": "walk-to", "who": a, "target": prop["id"]},
                    {"t": _at(d, 0.45), "do": "push" if prop["kind"] != "icon" else "reach", "who": a,
                     "target": prop["id"], **({"to": "right"} if prop["kind"] != "icon" else {})}]
    timeline.append({"t": _at(d, 0.7), "do": "emote", "who": a, "emotion": mood})
    camera = [{"t": 0, "shot": "medium", "on": a}, {"t": _at(d, 0.5), "shot": "close", "on": a}]
    return actors, props, timeline, camera


def confront(beat, d, people, thing, mood):
    a = people[0]
    if len(people) < 2:
        return react(beat, d, people, thing, mood)
    b = people[1]
    actors = [{"id": a, "at": "center-left", "facing": b, "emotion": "determined"},
              {"id": b, "at": "center-right", "facing": a}]
    timeline = [{"t": 0.3, "do": "point-at", "who": a, "target": b},
                {"t": _at(d, 0.3), "do": "talk-to", "who": a, "target": b, "duration": round(d * 0.35, 2)},
                {"t": _at(d, 0.7), "do": "emote", "who": b, "emotion": mood},
                {"t": _at(d, 0.78), "do": "recoil" if mood in ("fear", "shock") else "shrug", "who": b}]
    camera = [{"t": 0, "shot": "medium"}, cut(_at(d, 0.3), "close", a), cut(_at(d, 0.62), "close", b),
              {"t": _at(d, 0.88), "shot": "medium"}]
    return actors, [], timeline, camera


def plead(beat, d, people, thing, mood):
    a = people[0]
    if len(people) < 2:
        return react(beat, d, people, thing, "sad")
    b = people[1]
    actors = [{"id": a, "at": "left", "facing": b}, {"id": b, "at": "center-right", "facing": a}]
    timeline = [{"t": 0.3, "do": "walk-to", "who": a, "target": b},
                {"t": _at(d, 0.4), "do": "kneel", "who": a},
                {"t": _at(d, 0.5), "do": "emote", "who": a, "emotion": "sad"},
                {"t": _at(d, 0.55), "do": "pray", "who": a},
                {"t": _at(d, 0.75), "do": "emote", "who": b, "emotion": mood}]
    camera = [{"t": 0, "shot": "wide"}, {"t": _at(d, 0.45), "shot": "medium", "on": a},
              cut(_at(d, 0.72), "close", b)]
    return actors, [], timeline, camera


def transform(beat, d, people, thing, mood):
    a = people[0]
    actors = [{"id": a, "at": "left", "facing": "right"}]
    if thing:
        prop = {**thing[0], "at": "center-right"}
        subject = prop["id"]
        props = [prop]
    else:
        subject, props = a, []
        actors[0]["at"] = "center"
    watcher = people[1] if len(people) > 1 and thing is None else None
    if watcher:
        actors.append({"id": watcher, "at": "right", "facing": a})
    timeline = [{"t": 0.3, "do": "look-at", "who": a, "target": subject} if subject != a
                else {"t": 0.3, "do": "emote", "who": a, "emotion": "fear"},
                {"t": _at(d, 0.35), "do": "effect", "kind": "sparkle", "from": subject, "amount": 40, "key": True},
                {"t": _at(d, 0.4), "do": "shake", "who": subject, "strength": 0.4, "duration": round(d * 0.2, 2)},
                {"t": _at(d, 0.55), "do": "effect", "kind": "glow", "from": subject, "amount": 25},
                {"t": _at(d, 0.65), "do": "emote", "who": watcher or a, "emotion": mood}]
    camera = [{"t": 0, "shot": "medium"}, cut(_at(d, 0.34), "close", subject),
              cut(_at(d, 0.66), "close", watcher or a)]
    return actors, props, timeline, camera


def react(beat, d, people, thing, mood):
    a = people[0]
    gesture = {"fear": "cower", "shock": "recoil", "sad": "think", "happy": "celebrate", "angry": "shake",
               "curious": "think", "determined": "nod"}.get(mood, "think")
    actors = [{"id": a, "at": "center", "facing": "right"}]
    timeline = [{"t": 0.2, "do": "emote", "who": a, "emotion": mood}]
    timeline.append({"t": _at(d, 0.4), "do": gesture, "who": a, **({"strength": 0.4} if gesture == "shake" else {})})
    camera = [{"t": 0, "shot": "medium", "on": a}, {"t": _at(d, 0.35), "shot": "close", "on": a}]
    return actors, [], timeline, camera


def lesson(beat, d, people, thing, mood):
    a = people[0]
    if not thing:
        return react(beat, d, people, thing, mood)
    symbol = thing[0]
    if symbol["kind"] == "icon":
        symbol = {**symbol, "scale": 1.6, "float": True, "at": {"x": 0.68, "y": 0.35}}
    else:
        symbol = {**symbol, "at": "center-right"}
    actors = [{"id": a, "at": "center-left", "facing": symbol["id"]}]
    timeline = [{"t": 0.3, "do": "look-at", "who": a, "target": symbol["id"]},
                {"t": _at(d, 0.4), "do": "effect", "kind": "glow", "from": symbol["id"], "amount": 20},
                {"t": _at(d, 0.55), "do": "nod", "who": a},
                {"t": _at(d, 0.7), "do": "emote", "who": a, "emotion": mood}]
    camera = [{"t": 0, "shot": "wide"}, {"t": _at(d, 0.5), "shot": "medium", "on": a}]
    return actors, [symbol], timeline, camera


# A strike's swing (tools/animator timeline.ts): wind-up, a fast swing that lands at STRIKE_IMPACT of its length,
# follow-through. Keep the two in step.
STRIKE_LENGTH = 1.2
STRIKE_IMPACT = 0.58


def _impact(d, share):
    """When a strike that starts at `share` of the line lands."""
    return _at(d, share) + STRIKE_IMPACT * STRIKE_LENGTH


def strike(beat, d, people, thing, mood):
    if len(people) < 2:
        return react(beat, d, people, thing, "angry")
    a, b = people[:2]
    props = []
    # The target stands at centre so the blow has room to throw them back without leaving the frame.
    actors = [{"id": a, "at": "left", "facing": b, "emotion": "angry"},
              {"id": b, "at": "center", "facing": a}]
    if thing and _small(thing[1]) or thing and thing[0]["kind"] in ("sword", "spear", "trident", "mace", "hammer"):
        props.append({**thing[0], "at": "left"})
        actors[0]["holding"] = thing[0]["id"]
    # Anticipation, a fast swing, the impact (flash, burst, shake, a cut in close) and the target thrown down,
    # then a short hold on the result. The impact is the key moment, timed to the spoken verb at render.
    swing = max(0.8, _at(d, 0.3))
    hit = round(swing + STRIKE_IMPACT * STRIKE_LENGTH, 2)
    timeline = [{"t": 0.2, "do": "run-to", "who": a, "target": b, "duration": round(max(0.5, swing - 0.3), 2)},
                {"t": round(swing, 2), "do": "emote", "who": a, "emotion": "angry"},
                {"t": round(swing, 2), "do": "strike", "who": a, "duration": STRIKE_LENGTH},
                {"t": hit, "do": "knock-back", "who": b, "key": True},
                {"t": hit, "do": "flash"},
                {"t": hit, "do": "effect", "kind": "burst", "from": b, "amount": 40},
                {"t": hit, "do": "effect", "kind": "sparks", "from": b, "amount": 30},
                {"t": round(hit + 0.05, 2), "do": "emote", "who": b, "emotion": mood},
                {"t": round(hit + 0.7, 2), "do": "effect", "kind": "dust", "from": b, "amount": 25},
                {"t": round(hit + 0.9, 2), "do": "emote", "who": a, "emotion": "determined"}]
    camera = [{"t": 0, "shot": "medium"}, cut(swing, "close", a), cut(hit, "close", b, shake=0.9),
              {"t": round(hit + 0.8, 2), "shot": "medium", "on": b}]
    return actors, props, timeline, camera


def fight(beat, d, people, thing, mood):
    if len(people) < 2:
        return react(beat, d, people, thing, "angry")
    a, b = people[:2]
    props = []
    actors = [{"id": a, "at": "center-left", "facing": b, "emotion": "angry"},
              {"id": b, "at": "center-right", "facing": a, "emotion": "angry"}]
    if thing:
        props.append({**thing[0], "at": "center-left"})
        actors[0]["holding"] = thing[0]["id"]
    first, second = _impact(d, 0.15), _impact(d, 0.5)
    timeline = [{"t": _at(d, 0.15), "do": "strike", "who": a},
                {"t": round(first, 2), "do": "stagger", "who": b, "key": True},
                {"t": round(first, 2), "do": "effect", "kind": "sparks", "from": b, "amount": 25},
                {"t": _at(d, 0.5), "do": "strike", "who": b},
                {"t": round(second, 2), "do": "stagger", "who": a},
                {"t": round(second, 2), "do": "effect", "kind": "dust", "from": a, "amount": 20},
                {"t": _at(d, 0.85), "do": "emote", "who": a, "emotion": mood}]
    camera = [{"t": 0, "shot": "medium"}, cut(first - 0.1, "close", b, shake=0.6),
              cut(second - 0.1, "close", a, shake=0.6), {"t": round(second + 0.7, 2), "shot": "medium"}]
    return actors, props, [x for x in timeline if x["t"] < d - 0.1], [c for c in camera if c["t"] < d]


def embrace(beat, d, people, thing, mood):
    if len(people) < 2:
        return react(beat, d, people, thing, "happy")
    a, b = people[:2]
    actors = [{"id": a, "at": "left", "facing": b}, {"id": b, "at": "center-right", "facing": a}]
    timeline = [{"t": 0.2, "do": "emote", "who": b, "emotion": mood},
                {"t": 0.3, "do": "walk-to", "who": a, "target": b},
                {"t": _at(d, 0.45), "do": "embrace", "who": a, "duration": round(max(1.2, d * 0.45), 2), "key": True},
                {"t": _at(d, 0.47), "do": "embrace", "who": b, "duration": round(max(1.2, d * 0.43), 2)},
                {"t": _at(d, 0.5), "do": "emote", "who": a, "emotion": mood},
                {"t": _at(d, 0.6), "do": "effect", "kind": "sparkle", "from": a, "amount": 12}]
    camera = [{"t": 0, "shot": "medium"}, {"t": _at(d, 0.5), "shot": "close", "on": a}]
    return actors, [], timeline, camera


def chase(beat, d, people, thing, mood):
    if len(people) < 2:
        return journey(beat, d, people, thing, "fear")
    a, b = people[:2]
    goal = {"id": "goal", "kind": "rock", "at": "far-right"}
    actors = [{"id": a, "at": "far-left", "facing": "right", "emotion": "angry"},
              {"id": b, "at": "center-left", "facing": "right", "emotion": "fear"}]
    timeline = [{"t": 0.1, "do": "run-to", "who": b, "target": "goal", "duration": round(d * 0.75, 2)},
                {"t": 0.4, "do": "run-to", "who": a, "target": b, "duration": round(d * 0.7, 2), "key": True},
                {"t": _at(d, 0.5), "do": "effect", "kind": "dust", "from": a, "amount": 15},
                {"t": _at(d, 0.6), "do": "look-at", "who": b, "target": a}]
    camera = [{"t": 0, "shot": "wide", "on": b}, {"t": _at(d, 0.6), "shot": "medium", "on": b}]
    return actors, [goal], timeline, camera


def fall(beat, d, people, thing, mood):
    a = people[0]
    actors = [{"id": a, "at": "center", "facing": "right"}]
    timeline = [{"t": 0.2, "do": "emote", "who": a, "emotion": "shock"},
                {"t": _at(d, 0.25), "do": "shake", "who": a, "strength": 0.6},
                {"t": _at(d, 0.4), "do": "recoil", "who": a},
                {"t": _at(d, 0.55), "do": "fall-down", "who": a, "key": True},
                {"t": _at(d, 0.62), "do": "effect", "kind": "dust", "from": a, "amount": 25}]
    if len(people) > 1:
        actors.append({"id": people[1], "at": "right", "facing": a})
        timeline.append({"t": _at(d, 0.75), "do": "emote", "who": people[1], "emotion": mood})
    camera = [{"t": 0, "shot": "medium", "on": a}, {"t": _at(d, 0.55), "shot": "wide", "on": a, "shake": 0.3}]
    return actors, [], timeline, camera


def eat(beat, d, people, thing, mood):
    a = people[0]
    prop = (thing or ({"id": "food", "kind": "bread"}, None))[0]
    actors = [{"id": a, "at": "center", "facing": "right", "holding": prop["id"]}]
    timeline = [{"t": 0.3, "do": "look-at", "who": a, "target": prop["id"]},
                {"t": _at(d, 0.25), "do": "eat", "who": a, "duration": round(max(1.5, d * 0.5), 2), "key": True},
                {"t": _at(d, 0.8), "do": "emote", "who": a, "emotion": mood}]
    camera = [{"t": 0, "shot": "medium", "on": a}, {"t": _at(d, 0.4), "shot": "close", "on": a}]
    return actors, [{**prop, "at": "center"}], timeline, camera


def grow(beat, d, people, thing, mood):
    a = people[0]
    small = str(beat.get("size", "")).lower() in ("small", "tiny", "shrink")
    target = 0.4 if small else 2.0
    actors = [{"id": a, "at": "center-left" if not small else "center", "facing": "right"}]
    timeline = [{"t": 0.3, "do": "emote", "who": a, "emotion": "determined"},
                {"t": _at(d, 0.25), "do": "effect", "kind": "glow", "from": a, "amount": 30},
                {"t": _at(d, 0.3), "do": "scale", "who": a, "scale": target, "duration": round(d * 0.4, 2), "key": True},
                {"t": _at(d, 0.35), "do": "effect", "kind": "sparkle", "from": a, "amount": 40}]
    if len(people) > 1:
        actors.append({"id": people[1], "at": "far-right", "facing": a})
        timeline.append({"t": _at(d, 0.6), "do": "recoil" if not small else "think", "who": people[1]})
        timeline.append({"t": _at(d, 0.62), "do": "emote", "who": people[1], "emotion": mood})
    camera = [{"t": 0, "shot": "medium", "on": a},
              {"t": _at(d, 0.3), "shot": "establishing" if not small else "close", "shake": 0.25 if not small else 0}]
    return actors, [], timeline, camera


def tower_over(beat, d, people, thing, mood):
    if len(people) < 2:
        return grow(beat, d, people, thing, mood)
    small, giant = people[:2]
    actors = [{"id": small, "at": "left", "facing": giant},
              {"id": giant, "at": "center-right", "facing": small, "scale": 2.0, "emotion": "angry"}]
    timeline = [{"t": 0.3, "do": "look-at", "who": small, "target": giant},
                {"t": _at(d, 0.3), "do": "emote", "who": small, "emotion": mood},
                {"t": _at(d, 0.45), "do": "point-at", "who": giant, "target": small},
                {"t": _at(d, 0.5), "do": "shake", "who": giant, "strength": 0.3},
                {"t": _at(d, 0.7), "do": "recoil", "who": small}]
    camera = [{"t": 0, "shot": "establishing"}, cut(_at(d, 0.42), "medium", giant, shake=0.3),
              cut(_at(d, 0.72), "close", small)]
    return actors, [], timeline, camera


def triumph(beat, d, people, thing, mood):
    """A bright resolution: the hero raises what they won, light breaks over them, the others cheer; shot from below."""
    a = people[0]
    actors = [{"id": a, "at": "center", "facing": "right", "emotion": "determined"}]
    props = []
    if thing and (_small(thing[1]) or thing[0]["kind"] in ("sword", "spear", "trident", "mace", "hammer", "bow")):
        props.append({**thing[0], "at": "center"})
        actors[0]["holding"] = thing[0]["id"]
    for i, other in enumerate(people[1:3]):
        actors.append({"id": other, "at": ("left", "right")[i], "facing": a})
    lift = _at(d, 0.3)
    timeline = [{"t": lift, "do": "pose", "who": a, "pose": "cheer", "key": True},
                {"t": lift, "do": "effect", "kind": "rays", "from": a, "amount": 20},
                {"t": round(lift + 0.15, 2), "do": "effect", "kind": "burst", "from": a, "amount": 30},
                {"t": round(lift + 0.2, 2), "do": "emote", "who": a, "emotion": "happy"}]
    timeline += [{"t": round(lift + 0.4 + 0.15 * i, 2), "do": "celebrate", "who": o} for i, o in enumerate(people[1:3])]
    camera = [{"t": 0, "shot": "medium", "on": a}, cut(lift, "close", a, low=True),
              {"t": round(lift + 1.2, 2), "shot": "wide"}]
    return actors, props, timeline, camera


CHOREOGRAPHY = {"establish": establish, "journey": journey, "discover": discover, "handover": handover,
                "use": use, "confront": confront, "plead": plead, "transform": transform, "react": react,
                "lesson": lesson, "strike": strike, "fight": fight, "embrace": embrace, "chase": chase,
                "fall": fall, "eat": eat, "grow": grow, "tower-over": tower_over, "triumph": triumph}
DEFAULT_MOOD = {"establish": "neutral", "journey": "determined", "discover": "shock", "handover": "curious",
                "use": "happy", "confront": "fear", "plead": "neutral", "transform": "shock", "react": "shock",
                "lesson": "neutral", "strike": "fear", "fight": "determined", "embrace": "happy", "chase": "fear",
                "fall": "shock", "eat": "happy", "grow": "shock", "tower-over": "fear", "triumph": "happy"}
TRANSITION = {"journey": "whip", "lesson": "dissolve", "triumph": "dissolve", "react": "cut", "establish": "dissolve", "strike": "cut",
              "fight": "whip", "chase": "whip", "embrace": "dissolve"}


# Patterns where a figure can stand with their signature item in hand (not while giving, eating, hugging or running).
HOLDING = {"establish", "journey", "confront", "react", "lesson", "tower-over", "grow", "transform", "plead"}


def _signatures(name, actors, props, cast, catalog):
    """Giants are drawn big, and gods and heroes carry their signature item when their hands are free."""
    kinds = {p["kind"] for p in props}
    for actor in actors:
        look = cast.get(actor["id"], {})
        if look.get("giant") and "scale" not in actor:
            actor["scale"] = gods.GIANT_SCALE
        item = look.get("item")
        if (len(props) < 12 and name in HOLDING and item in catalog["props"] and item not in kinds and not actor.get("holding")
                and actor.get("pose") != "fly"):
            pid = f"{actor['id']}-{item}"
            props.append({"id": pid, "kind": item, "at": actor["at"]})
            actor["holding"] = pid
            kinds.add(item)


# Where the one who looms is the aggressor or the speaker, their close-ups are shot from below.
LOW_ANGLE = {"confront", "strike", "fight", "tower-over", "establish"}


def _low_angles(name, camera, people, cast):
    if name not in LOW_ANGLE:
        return
    for key in camera:
        who = key.get("on")
        if (key.get("ease") == "cut" and key["shot"] in ("close", "medium") and who in people[:2]
                and looms(cast, who) and (who == people[0] or name == "tower-over")):
            key["angle"] = "low"


# Patterns whose scene is one physical action: code choreographs them better than a free restage can, so the
# vision check never hands them back to the model (it once turned Thor's smash into two people standing apart).
ACTION = {"strike", "fight", "embrace", "chase", "fall", "eat", "grow", "tower-over", "handover", "discover",
          "transform", "triumph"}

# Words that name each pattern's key action, for timing it to the narration when the plan gave no verb.
VERBS = {
    "strike": r"smash|smit|smot|strik|struck|hit|slay|slew|slain|kill|punch|stab|pierc|crush|cleav|cut|beat|blow|"
              r"knock|hurl|batter|bash|swing|swung",
    "fight": r"fight|fought|battl|clash|duel|wrestl|struggl|attack|strik|struck",
    "embrace": r"embrac|hug|held|hold|clasp|reunit",
    "chase": r"chas|pursu|hunt|ran|run|fle|fled",
    "fall": r"fall|fell|fallen|die|died|dies|collaps|faint|drop|perish|slain|dead",
    "eat": r"eat|ate|devour|drink|drank|drain|swallow|gulp|gobbl|consum|chew",
    "grow": r"grow|grew|swell|swoll|shrink|shrank|tower|expand",
    "handover": r"give|gave|hand|offer|present|brought|bring|bless|return",
    "discover": r"find|found|open|discover|uncover|reveal|lift|reach|spot",
    "transform": r"turn|became|become|transform|chang|curse|shift",
    "triumph": r"rais|lift|held|hold|won|win|triumph|victor|return|reclaim|recover",
}


def key_word(pattern, narration, verb=None):
    """The word of the line that names its key action, as written in the narration, or None.

    The pattern's own verbs win ("strikes" for a strike), so a loose plan verb ("parts", "orders") cannot move the
    blow; the plan's verb is used only when none of the pattern's words is in the line.
    """
    words = [w.strip(".,;:!?\"'()") for w in str(narration or "").split()]
    rule = VERBS.get(pattern)
    if rule:
        for word in words:
            if re.fullmatch(rf"(?:{rule})\w*", word.lower()):
                return word
    if isinstance(verb, str) and verb.strip():
        wanted = verb.strip().lower()
        for word in words:
            if word.lower() == wanted or (len(wanted) > 3 and word.lower().startswith(wanted[:max(4, len(wanted) - 2)])):
                return word
    return None


def is_pattern(raw):
    return isinstance(raw, dict) and raw.get("pattern") in CHOREOGRAPHY


def can_fly(look):
    return look.get("rig") in ("raven", "wyvern", "griffin") or "wings" in look.get("attachments", [])


def expand(raw, duration, cast, catalog, hint=None):
    """The raw scene for a pattern beat, ready for director.normalise; None for freeform or unknown patterns."""
    if not is_pattern(raw):
        return None
    name = raw["pattern"]
    people = _who(raw, cast, 7 if name == "journey" else 2)
    if not people:
        return None
    thing = _thing(raw, catalog)
    if thing is None and name in ("strike", "fight") and cast.get(people[0], {}).get("item"):
        thing = _thing({"object": cast[people[0]]["item"]}, catalog)  # Thor strikes with his hammer
    mood = _mood(raw, DEFAULT_MOOD[name])
    d = float(duration)
    if name == "journey":
        flying = can_fly(cast.get(people[0], {})) or raw.get("flying") is True
        actors, props, timeline, camera = journey(raw, d, people, thing, mood, flying=flying)
    else:
        actors, props, timeline, camera = CHOREOGRAPHY[name](raw, d, people, thing, mood)
    _signatures(name, actors, props, cast, catalog)
    _low_angles(name, camera, people, cast)
    scene = {"id": raw.get("id"), "setting": _setting(raw, catalog, hint), "actors": actors, "props": props,
             "timeline": sorted(timeline, key=lambda a: a["t"]), "camera": camera,
             "transition_in": raw.get("transition_in") or TRANSITION.get(name, "cut")}
    keyed = [a for a in timeline if a.pop("key", False)]
    if keyed:
        # The moment the action lands; render time moves the scene's choreography so it falls on the spoken verb.
        scene["key"] = {"t": keyed[0]["t"], "pattern": name, **({"verb": raw["verb"]} if raw.get("verb") else {})}
    if raw.get("speaker") in cast and any(a["id"] == raw["speaker"] for a in actors):
        scene["speaker"] = raw["speaker"]
    if raw.get("sign"):
        scene["sign"] = raw["sign"]  # words for the picture; signs.add places them
    return scene
