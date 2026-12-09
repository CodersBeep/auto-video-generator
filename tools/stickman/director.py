"""Stage a written script as animated scenes for the Remotion animator (tools/animator).

The script planner (ai_episode.py) writes the narration. The director turns it into an episode.json:

1. Cast: one model call picks the period and designs every recurring character, so looks stay consistent.
2. Staging: a few lines per call, the model writes what happens on screen in each scene, choosing only from
   the animator's manifest (settings, props, actions, camera).
3. Clean-up in code: unknown props become library icons, malformed or dangling actions are dropped, times
   are kept inside the scene, and staging rules are applied (something on screen, movement in every scene,
   varied shot sizes, held props and opened lids carried into the next scene).
Director v2 (DIRECTOR_PATTERNS, on by default) adds a world plan before staging, which gives
each line a place and a concrete picture, and lets staging answer with a pattern and its slots (patterns.py) instead of a
full scene; code then choreographs the scene. Lines no pattern fits are still written in full ("freeform").

4. Repair: the animator's checker lists problems in plain words; those scenes are staged again with the
   problems attached, then anything still wrong is removed so the episode always renders.
"""

import copy
import json
import os
import re
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.error import HTTPError, URLError


import quality
import blocking
import casting
import counters
import editing
import effects
import explainers
import mood as mood_grades
import motion
import myth_actions
import extras
import footwork
import gods
import hero
import spectacle
import packs
import patterns
import places
import posture
import requirements
import shotlist
import signs
import story
import verbs
from ai_episode import OutputLimitError, complete, director_settings
import remotion_render

MANIFEST = remotion_render.ANIMATOR / "manifest.json"
ERAS = ("ancient", "medieval", "modern", "future")
SLOTS = ("far-left", "left", "center-left", "center", "center-right", "right", "far-right")
SLOT_X = dict(zip(SLOTS, (120 / 1280, 300 / 1280, 470 / 1280, 0.5, 810 / 1280, 980 / 1280, 1160 / 1280)))
SHOTS = ("extreme-wide", "establishing", "wide", "medium", "close", "insert")
SCENES_PER_REQUEST = 4
WORLD_LINES_PER_REQUEST = 10
# Director v2: world plan plus patterns. DIRECTOR_PATTERNS=0 stages every scene in full, as v1 did.
USE_PATTERNS = os.environ.get("DIRECTOR_PATTERNS", "1") != "0"
PARALLEL_REQUESTS = 3  # staging batches in flight at once; kept low for free-tier rate limits
WORDS_PER_SECOND = 2.5

# Settings from the script planner's packs, mapped to the animator's places.
PACK_SETTINGS = {
    "abstract": "plain", "lab": "lab", "park": "village", "avenue": "market", "platform": "city", "hall": "palace",
    "workshop": "workshop", "ancient": "ancient-courtyard", "sky": "sky", "sea": "sea", "forest": "forest",
    "desert": "desert", "city": "city", "space": "space", "mountains": "mountains", "village": "village",
    **{place: place for place in ("riverbank", "ashram", "snowy-mountain-path", "jotunheim", "olympus", "kailash",
                                 "norse-pine-forest", "greek-grove", "hill-road", "desert-road", "snowfield-road",
                                 "rocky-coast")},
}

# Required fields and what each must point at: an actor, a prop, a prop or prop part, anything, or a place.
ACTIONS = {
    **{name: {"who": "actor", "target": "thing"} for name in ("walk-to", "run-to", "reach", "point-at", "look-at",
                                                              "talk-to")},
    "climb": {"who": "actor", "target": "prop"},
    **{name: {"who": "actor", "target": "thing"} for name in ("dip", "drop-into", "look-into")},
    **{name: {"who": "actor"} for name in ("drink", "hold-up", "eye-patch")},
    "emote": {"who": "actor", "emotion": "emotion"},
    "turn-to-view": {"who": "actor", "view": "view"},
    **{name: {"who": "actor"} for name in ("shrug", "wave", "nod", "bow", "celebrate", "jump", "think", "pray",
                                          "recoil", "strike", "stagger", "embrace", "eat", "kneel", "stand-up", "cower", "fall-down", "knock-back", "sleep", "wake",
                                          "lower-arm", "drop", "shed")},
    "sit": {"who": "actor"},
    "put-down": {"who": "actor"},
    "pick-up": {"who": "actor", "target": "prop"},
    "carry": {"who": "actor", "target": "prop"},
    "give": {"who": "actor", "to": "actor"},
    "throw": {"who": "actor", "to": "place"},
    "shoot": {"who": "actor", "target": "thing"},
    "push": {"who": "actor", "target": "prop", "to": "place"},
    "grapple": {"who": "prop", "target": "prop"},
    "open": {"who": "part"},
    "close": {"who": "part"},
    "pose": {"who": "actor", "pose": "pose"},
    "hide": {"who": "thing"},
    "show": {"who": "thing"},
    "move": {"who": "thing", "to": "place"},
    "descend": {"who": "thing", "to": "place"},
    "ascend": {"who": "thing", "to": "place"},
    "tilt": {"who": "thing", "angle": "number"},
    "scale": {"who": "thing", "scale": "number"},
    "shake": {"who": "thing"},
    "effect": {"kind": "effect", "from": "place"},
    "flash": {},
}

GUIDE = """Actions, each {"t": seconds from the scene start, "do": name, ...}; add "duration" to slow one down:
  walk-to / run-to {who, target}   climb {who, target: prop}   move {who, to: place or id, path: line|arc|fall|drift|bounce}
  descend / ascend {who, to: place} glide from the current position with a divine halo
  reach / point-at / look-at / talk-to {who, target}   lower-arm {who}   emote {who, emotion}
  turn-to-view {who, view: profile|front} switches the drawing at that time, without a duration
  gestures {who}: shrug wave nod bow celebrate jump think pray recoil strike stagger embrace eat
  kneel / stand-up / cower / fall-down / sleep / wake {who}   sit {who, on: prop (optional)}
  pick-up / carry {who, target: prop}   give {who, to: actor}   put-down {who, on: prop (optional)}   drop {who}
  dip / look-into / drop-into {who, target: prop.part}   drink / hold-up / eye-patch {who}
  throw {who, to: place}   push {who, target: prop, to: place}   open / close {who: "prop.part"}
  shoot {who, target} the held bow draws and looses an arrow that flies to the target and sticks (1.6 s)
  pose {who, pose}   hide / show {who}   shake {who}   effect {kind, from: id or place, amount}
For a handoff, object use or climb, add camera frame: [actor id, prop id] to keep both visible.
Places: the ground slots far-left, left, center-left, center, center-right, right, far-right, or {"x": 0-1, "y": 0-1}
for things in the air. Camera keys: {"t", "shot": extreme-wide|establishing|wide|medium|close|insert, "on": id}."""

EXAMPLE = {
    "id": "s3", "setting": {"id": "ancient-courtyard", "time": "day"},
    "actors": [{"id": "hermes", "at": "far-left", "holding": "gift"},
               {"id": "pandora", "at": "center-right", "facing": "left"}],
    "props": [{"id": "gift", "kind": "jar", "at": "far-left", "scale": 0.42}],
    "timeline": [{"t": 0.2, "do": "walk-to", "who": "hermes", "target": "pandora"},
                 {"t": 2.0, "do": "emote", "who": "pandora", "emotion": "curious"},
                 {"t": 2.4, "do": "talk-to", "who": "hermes", "target": "pandora", "duration": 1.6},
                 {"t": 4.1, "do": "give", "who": "hermes", "to": "pandora"},
                 {"t": 5.0, "do": "emote", "who": "pandora", "emotion": "happy"}],
    "camera": [{"t": 0, "shot": "wide"}, {"t": 5.5, "shot": "medium", "on": "pandora"}],
    "transition_in": "dissolve",
}


def manifest():
    return json.loads(MANIFEST.read_text(encoding="utf-8"))


def estimate_duration(narration):
    """Seconds the narrator needs; preview.py stretches the scene if the real voice runs longer."""
    return round(max(3.0, len(narration.split()) / WORDS_PER_SECOND + 0.8), 2)


def ask(settings, system, user, max_tokens):
    """One JSON request to the script model, retrying rate limits and server errors.

    With DIRECTOR_REPLAY set to a folder, each answer is saved there and replayed for the same request, so two
    versions of the code can be compared on identical world plans and staging (the model's run-to-run variation
    otherwise swamps small changes)."""
    replay = os.environ.get("DIRECTOR_REPLAY")
    if replay:
        import hashlib
        key = hashlib.sha256(json.dumps([system, user, max_tokens]).encode()).hexdigest()[:24]
        saved = Path(replay) / f"{key}.json"
        if saved.exists():
            return json.loads(saved.read_text(encoding="utf-8"))
        answer = _ask(settings, system, user, max_tokens)
        saved.parent.mkdir(parents=True, exist_ok=True)
        saved.write_text(json.dumps(answer, ensure_ascii=False), encoding="utf-8")
        return answer
    return _ask(settings, system, user, max_tokens)


def _ask(settings, system, user, max_tokens):
    for attempt in range(4):
        try:
            return complete(settings, [{"role": "system", "content": system}, {"role": "user", "content": user}],
                            max_tokens, response_format={"type": "json_object"})
        except HTTPError as error:
            retry = error.headers.get("Retry-After", "")
            delay = int(retry) if retry.isdigit() else 10 * 2 ** attempt
            if error.code not in (408, 429, 500, 502, 503, 504) or attempt == 3 or delay > 90:
                raise ValueError(f"Director model returned HTTP {error.code}") from None
            print(f"Director model busy (HTTP {error.code}); retrying in {delay}s", flush=True)
            time.sleep(delay)
        except OutputLimitError:
            max_tokens = int(max_tokens * 1.6)
        except (URLError, TimeoutError, json.JSONDecodeError) as error:
            if attempt == 3:
                raise ValueError(f"Director model failed: {type(error).__name__}") from None
            time.sleep(2 ** attempt)
    raise ValueError("Director model kept running out of output space")


# --- Cast -----------------------------------------------------------------------------------------------------

def cast_for(settings, topic, title, lines, presenters, catalog):
    """The episode's period and characters, designed once so every scene draws them the same way."""
    rig = catalog["rig_options"]
    system = (
        "You cast an animated explainer video. Read the topic and narration and return JSON with \"era\" (one of "
        f"{', '.join(ERAS)}: when the story or subject happens) and \"cast\": an object of up to 24 recurring named characters keyed by a "
        "short lowercase id (a name such as pandora, or a role such as farmer). For a named figure include "
        "name (their canonical display name) and role (a specific 2–5 word description). Mark major true for principal or recurring figures "
        "and false for minor figures. Omit name and role for unnamed figures. "
        "Each character has: "
        f"rig ({', '.join(rig['rigs'])}), outfit ({', '.join(rig['outfits'])}), colour and accent (palette colours "
        "such as clay, jade, deep, honey, white, red, blue, green, purple, gold, saffron, olive, teal, grey), hair "
        f"({', '.join(rig['hair'])}), hair_colour (black, brown, blonde, ginger, grey or night), headwear "
        f"({', '.join(rig['headwear'])}), beard (true or false), glasses (true or false), skin "
        f"({', '.join(rig['skins'])}), head ({', '.join(rig.get('heads', ['human']))}) and attachments ([], [\"wings\"] only "
        "for a character the narration says has wings or flies, or [\"tail\"]). Cast an actual raven as rig raven "
        "with no attachments, a wolf as rig wolf, a dog or hound as rig dog, and a winged two-legged dragon as rig wyvern. "
        "Use cyclops for a one-eyed giant such as Polyphemus, stone-golem for an animated stone guardian, "
        "giant-spider for a monstrous spider, and griffin for an eagle-headed winged lion. "
        "A monster that is not a person and has none of these rigs (a sea serpent, giant octopus, many-headed "
        "serpent, snake) gets \"creature\": one of sea-serpent, kraken, hydra, snake, and is drawn as that prop; Norse giants "
        "are world-serpent (Jormungandr), nidhogg, ship-of-nails (Naglfar) and giant-wolf (Fenrir at full size). "
        "If a creature becomes human, cast that human form separately. Draw gods as their myths do: Ganesha "
        "has head elephant; Hanuman has head monkey and a tail; Jambavan has head bear; Garuda and Jatayu head bird with "
        "wings; Nandi and the Minotaur head bull; Narasimha head lion; Varaha head boar; Krishna, Vishnu, Rama and Shiva have skin blue; Hindu "
        "gods and kings wear the mukut, Krishna the peacock-crown; Medusa has headwear snakes; Thor has a red beard and tunic, "
        "and Odin wears a hat and an eye patch. Everyone else has head human. Dress characters for their period and "
        "role. Give characters different colours so they are easy to tell apart. Cast the people the narration "
        "is about, including every named member of an ensemble, even if mentioned only once. Put the leader first. "
        "Resolve named collectives such as the Pandavas into their individual members. "
        "Give each relevant character a groups list drawn from brothers, pandavas, kauravas, husbands, sons, sages, gods, vanaras, army. "
        "Cast Yudhishthira as a calm bearded leader with a spear, Bhima as large with a mace, and Arjuna as a bowman. "
        "Give the young twins Nakula and Sahadeva matching tunics in different colours. Give Draupadi and Kunti distinct saris, "
        "Karna gold armour, Duryodhana a crown and mace, Bhishma a white beard, Drona a grey topknot, and Gandhari a veil. "
        "Cast Kumbhakarna as a giant, Vibhishana in green, Sugriva as a monkey king, and Lakshmana as a bowman. When the narration explains an idea rather than telling a story, cast one or two presenters "
        f"named {' and '.join(presenters) or 'sam and jo'} who demonstrate it, plus any people it mentions.")
    user = json.dumps({"topic": topic, "title": title or "", "narration": lines})
    try:
        result = ask(settings, system, user, 2500)
    except (ValueError, RuntimeError, URLError, TimeoutError, OSError) as error:
        quality.warn(f"Casting request failed ({error}); recovering named figures from narration")
        result = {"era": "ancient"} if myth_tradition(topic, {}, " ".join(lines)) in HALLS else {}
    era = result.get("era") if isinstance(result, dict) and result.get("era") in ERAS else "modern"
    cast = {}
    tradition = myth_tradition(topic, {}, " ".join([title or "", *lines])).lower()
    proposed = result.get("cast") if isinstance(result, dict) else None
    for key, look in proposed.items() if isinstance(proposed, dict) else []:
        name = re.sub(r"[^a-z0-9-]", "", gods.name_key(str(key)))
        if name and name[0].isalpha() and isinstance(look, dict) and len(cast) < 24:
            if name == "ram" and any(re.search(r"\b(?:a|the|his|her) ram\b", line) for line in lines):
                look = {**look, "rig": "ram"}
            identity = gods.cast_identity(name, look, tradition)
            beast = gods.creature(identity or name, look, rig["rigs"])
            cast[name] = beast if beast and "creature" in beast else clean_look(beast or look, rig)
            if isinstance(look.get("groups"), list):
                cast[name]["groups"] = list(dict.fromkeys(group for value in look["groups"]
                                                           if (group := ident(value))))
            if isinstance(look.get("major"), bool):
                cast[name]["major"] = look["major"]
            for field, limit in (("name", 48), ("role", 60)):
                if isinstance(look.get(field), str) and look[field].strip():
                    cast[name][field] = " ".join(look[field].split())[:limit]
    complete_cast(cast, lines, catalog, tradition)
    # Wings change how a character moves (winged characters fly), so they need a reason in the script itself.
    # When a winged thing carries them (Perseus's sandals, Pegasus), flight alone is no reason to grow wings.
    full = " ".join([topic or "", title or "", *lines])
    item = r"winged (sandals?|shoes?|boots?|horse|helmet|cap|chariot)|\bpegasus"
    text = re.sub(item, "", full, flags=re.I)
    flying = re.search(r"\bwing|feather|\bangel|\bbird", text, re.I) or (
        not re.search(item, full, re.I) and re.search(r"\bfl(y|ies|ying|ew|ight)\b", text, re.I))
    for name, look in cast.items():
        if "creature" in look:
            continue
        if look["rig"] == "raven":
            look.pop("attachments", None)
        if not flying and look.get("attachments") == ["wings"]:
            look.pop("attachments", None)
        myth_safety(name, look)
        cast[name] = gods.apply(name, look, rig, tradition)
    gods.plot_items(cast, [topic or "", title or "", *lines])
    if not cast:
        cast = {"sam": clean_look({"rig": "man", "outfit": "casual", "colour": "jade"}, rig),
                "jo": clean_look({"rig": "woman", "outfit": "jacket", "colour": "clay", "hair": "ponytail"}, rig)}
    return era, cast


def complete_cast(cast, lines, catalog, tradition=None):
    """Recover named principals omitted by the cast response."""
    text = " ".join(lines)
    rigs = catalog["rig_options"]["rigs"]
    known = {gods.cast_identity(cid, look, tradition) or cid for cid, look in cast.items()}
    for name in (*gods.ICONOGRAPHY, *gods.ENSEMBLE_FIGURES):
        if name in known or name in cast or len(cast) >= 24:
            continue
        entry = gods.ICONOGRAPHY.get(name, {})
        aliases = entry.get("aliases", []) if entry.get("tradition") == tradition else []
        # Ram is also the animal and Rig is an ordinary English word.
        words = [name.replace("-", " "), *(alias for alias in aliases if alias not in {"ram", "rig", "hari", "mars"})]
        if not any(re.search(rf"\b{re.escape(word)}\b", text, re.I) for word in words):
            continue
        if not entry and any(name in cid.split("-") for cid in cast):
            continue
        if beast := gods.creature(name, rigs=rigs):
            cast[name] = beast
        else:
            cast[name] = gods.apply(name, {"rig": "man", "skin": "tan"}, catalog["rig_options"], tradition)
        known.add(name)



def clean_look(look, rig):
    allowed = {"rig": rig["rigs"], "outfit": rig["outfits"], "hair": rig["hair"], "headwear": rig["headwear"],
               "skin": rig["skins"]}
    out = {"rig": look.get("rig") if look.get("rig") in allowed["rig"] else "man"}
    for field, options in allowed.items():
        if field != "rig" and look.get(field) in options:
            out[field] = look[field]
    for field in ("colour", "accent", "hair_colour"):
        value = str(look.get(field, "")).lower()
        if re.fullmatch(r"[a-z]+|#[0-9a-f]{6}", value):
            out[field] = value
    for field in ("beard", "glasses"):
        if isinstance(look.get(field), bool):
            out[field] = look[field]
    if look.get("head") in rig.get("heads", []):
        out["head"] = look["head"]
    if look.get("attachments") in (["wings"], ["tail"]):
        out["attachments"] = list(look["attachments"])
    return male_read(out)


def male_read(look):
    """A man must read as a man at a glance. Without a beard, long hair and a robe read as a woman in this style
    (Orpheus looked like Eurydice), so his hair is curly; a dress or sari on a man becomes a tunic. Beardless heroes
    (Krishna, Rama) keep their faces."""
    if look.get("rig") in ("man", "slim", "large") and not look.get("beard"):
        if look.get("hair") == "long":
            look["hair"] = "curly"
        if look.get("outfit") in ("dress", "sari"):
            look["outfit"] = "tunic"
    return look


# Looks from myth that change who a character is, kept only on the figure the character id names. The model sometimes
# spreads them (Parvati with an elephant head, every god blue), and those read as mistakes on screen.
MYTH_LOOKS = {
    ("head", "elephant"): r"ganesh|ganapati|vinayak|gajanan",
    ("head", "monkey"): r"hanuman|sugriva|vali|bali|angad\w*|kesari|vanara|monkey",
    ("skin", "blue"): r"krishna|vishnu|rama\b|^ram$|shiva|narayan|balaram",
    ("headwear", "snakes"): r"medusa|gorgon",
    # Animal heads (rigs/AnimalHeads): only for the figures who have one, so a king is never drawn as a bull.
    ("head", "bear"): r"jambavan|jambavant|bear",
    ("head", "bird"): r"garuda|jatayu|sampati|bird|eagle|vulture|hawk",
    ("head", "bull"): r"nandi|minotaur|bull",
    ("head", "lion"): r"narasimha|narsimha|narsingh|lion",
    ("head", "boar"): r"varaha|boar",
    ("head", "horse"): r"hayagriva|horse",
}


def myth_safety(name, look):
    for (field, value), names in MYTH_LOOKS.items():
        if look.get(field) == value and not re.search(names, name, re.I):
            look.pop(field)
    # A tail belongs to a monkey-headed figure only.
    if look.get("attachments") == ["tail"] and look.get("head") != "monkey":
        look.pop("attachments")
    if look.get("head") == "monkey" and not look.get("attachments"):
        look["attachments"] = ["tail"]
    return look


# --- World plan (director v2) ------------------------------------------------------------------------------

TIMES = ("dawn", "day", "dusk", "night")
MATERIALS = ("flesh", "stone", "gold")
# Events that happen under a roof, and the indoor place that matches each outdoor place's culture.
INDOORS = re.compile(r"\b(feast|wedding|banquet|throne|council|audience|hall|inside|indoors|chamber)\b", re.I)
INDOOR_FOR = {"asgard": "norse-hall", "jotunheim": "giant-hall", "ancient-courtyard": "palace", "olympus": "palace",
              "hindu-temple": "indian-palace", "lanka": "indian-palace", "ashram": "indian-palace", "kailash": "indian-palace"}
# Rooms: a line that names a part of a building is shown in that room, in the building's style (world/rooms.tsx).
# First match wins, so "Kubera orders his storehouse opened" is the treasury even though Kubera is a king.
SPECIAL_ROOM_WORDS = {
    "council-hall": r"councils?(?! (?:member|elder))|council chambers?",
    "forge": r"(?:the|his|her|their|a) forge|forges? where|smithy|armou?ry|smith(?:'s|’s) workshop",
    "cottage": r"huts?|cottages?|kutir|longhouse|peasant house",
    "cave-dwelling": r"cave dwellings?|(?:in|inside|into) (?:his|her|their|the|a) (?:cave|grotto)",
    "prison": r"prisons?|dungeons?|prison cells?",
    "weaving-room": r"weaving rooms?|(?:at|to|beside|over) (?:her|his|the|a) loom",
    "hermitage": r"hermitages?|sage(?:'s|’s) retreat",
    "ship-cabin": r"ship(?:'s|’s) cabin|ship cabins?|ship decks?|(?:on|below) (?:the )?deck",
    "library": r"librar(?:y|ies)|scriptori(?:um|a)",
}
SPECIAL_ROOM_PATTERNS = [(room, re.compile(rf"\b(?:{words})\b", re.I))
                         for room, words in SPECIAL_ROOM_WORDS.items()]


def special_room(line, rooms):
    return next((room for room, words in SPECIAL_ROOM_PATTERNS
                 if room in rooms and any(not verbs.hypothetical(line, match.start())
                                          for match in words.finditer(line))), None)


ROOM_WORDS = [
    ("treasury", r"store-?house|storeroom|treasur\w*|vaults?|coffers?|granar\w*|riches"),
    ("kitchen", r"kitchens?|cooks?|cooked|cooking|ovens?|hearth"),
    ("feast-hall", r"feast\w*|banquet\w*|dinner|supper|meals?|dine|dining"),
    ("shrine", r"shrines?|altars?|worship\w*|pray\w*|offerings?|idols?|puja"),
    ("garden", r"gardens?|orchards?|groves?|roses?"),
    ("gate", r"gates?|gateway|city walls?|ramparts?"),
    ("throne", r"thrones?|courtiers?|royal court|audience|council"),
    ("bedchamber", r"bed|bedroom|bedchamber|asleep|sleep(?:s|ing)?|slept|dream(?:s|ed|ing)?"),
]
ROOM_PATTERNS = [(room, re.compile(rf"\b({words})\b", re.I)) for room, words in ROOM_WORDS]
# Places a story can walk through the rooms of. A cave or the open sea has no kitchen, so a sleeping Medusa stays in
# her cave rather than moving to a bedchamber.
ROOM_HOSTS = {"palace", "indian-palace", "norse-hall", "giant-hall", "asgard", "olympus", "lanka", "hindu-temple",
              "ashram", "ancient-courtyard", "home", "village", "city", "jotunheim", "market"}
EMPTY = re.compile(r"\b(empty|emptied|bare|nothing left|nothing remains|all gone|finds? nothing)\b", re.I)
EMPTIES = {"treasury", "feast-hall", "kitchen"}
RIVER = re.compile(r"\b(rivers?|riverbanks?|stream|ganga|ganges|yamuna|pactolus|sarasvati|saraswati|narmada|"
                   r"godavari|kaveri|tiber|nile)\b", re.I)
NOT_RIVER = {"underworld", "sea", "sea-from-above", "sky", "space"}


HEAVEN = re.compile(r"\b(heaven\w*|svarga|swarga|paradise|golden gates?|celestial (city|realm|hall))\b", re.I)
FLIGHT = re.compile(r"\b(fl(y|ies|ew|ying)|soar\w*|glid\w*|wings?|airborne)\b", re.I)


TRADITION_PLACES = {
    "Norse": {"asgard", "norse-hall", "giant-hall", "jotunheim", "fjord", "fjord-shore",
              "world-tree-well", "world-tree-grove", "norse-pine-forest"},
    "Greek": {"ancient-courtyard", "palace", "olympus", "ruined-amphitheater", "greek-grove"},
    "Indian": {"indian-palace", "hindu-temple", "svarga", "lanka", "ashram", "plum-royal-hall",
               "stepwell", "mount-meru", "snowy-mountain-path", "chariot-battlefield", "kailash"},
}
TRADITION_NAMES = {
    "Norse": r"norse|viking\w*|eddas?|thor|loki|odin|allfather|woden|freyja|freya|heimdall|thrym|mj[oö]lnir|"
             r"asgard|valhalla|bifr[oö]st|j[oö]tunheim|midgard|yggdrasil|fenrir|tyr|baldr",
    "Greek": r"greek|hellenic|zeus|hera|athena|apollo|hermes|hades|olympus|odysseus|"
             r"persephone|perseus|demeter|heracles|prometheus|artemis|poseidon|orpheus|medusa",
    "Indian": r"indian|hindu|vedic|ramayana|mahabharata|rama|ravana|sita|hanuman|ganesha|krishna|"
              r"shiva|mahadev\w*|vishnu|narayan\w*|indra|yama|arjuna|nachiketa|yudhishthira|svarga|lanka|durga|parvati|kailash|kailasa",
}
REALMS = [
    ("asgard", r"asgard|valhalla|bifr[oö]st"),
    ("norse-hall", r"j[oö]tunheim|longhouse|mead hall"),
    ("olympus", r"olympus"),
    ("underworld", r"underworld|patala|(?:realm|kingdom|house) of hades|(?:in|to|from) hades"),
    ("svarga", r"svarga|swarga|(?:in|into) heaven"),
    ("lanka", r"lanka"),
    ("kailash", r"(?:mount )?kailash|kailasa"),
    ("mount-meru", r"(?:mount )?meru"),
]
REALM_WORDS = [(place, re.compile(rf"\b(?:{words})\b", re.I)) for place, words in REALMS]
HALLS = {"Norse": "norse-hall", "Greek": "palace", "Indian": "indian-palace"}
LANDMARK_DEFAULT = {"Norse": "asgard", "Greek": "ancient-courtyard", "Indian": "hindu-temple"}
TRAVEL = re.compile(r"\b(?:towards?|en route to|(?:fly|flies|flew|flying|rides?|rode|riding|journeys?|journeyed|journeying|"
                    r"sails?|sailed|sailing|travels?|travelled|traveled)\s+(?:straight |back |onward )?to|rides? home|rode home|"
                    r"(?:walks?|rides?|flies?|sails?|drives?) (?:along|across|through|away|out))\b", re.I)
GODS_COUNCIL = re.compile(r"\b(?:gods?['’]?\s+(?:gather\w* (?:in )?|hold\w* (?:a )?|['’]?\s*)"
                          r"(?:hall|council)|council of (?:the )?gods)\b", re.I)
GIANTS_HALL = re.compile(r"\bgiants?['’]?\s+(?:hall|feast|wedding)\b", re.I)
BED = re.compile(r"\b(?:bed(?:chamber|room)?|wakes? up|awakens?|sleeps? in)\b", re.I)
ROOM_EVENT = re.compile(r"\b(?:feast|wedding|banquet|throne|council|audience|longhouse|mead hall|"
                        r"in (?:his|her|their|the|[\w’']+['’]s) hall|inside|indoors|chamber)\b", re.I)


INDOOR_CUE = re.compile(
    r"\b(?:halls?|chambers?|thresholds?|doorways?|hall doors?|lamplight|under the lamps|"
    r"stone floor|(?:cool|polished) marble|households?|palaces?|courtyards?|indoors)\b", re.I)
WATER_CUE = re.compile(
    r"\b(?:sea|ocean|shore|coast|rivers?|riverbanks?|boats?|ships?|longships?|fjords?|"
    r"sail(?:s|ed|ing)?|landfall)\b", re.I)
COASTAL = {"sea", "sea-from-above", "shore", "coast", "fjord", "fjord-shore"}
OUTDOOR_CUE = re.compile(
    r"\b(?:outdoors|outside in the open|(?:above|over) the (?:white |snowy )?peaks|"
    r"(?:across|through|into) the (?:forest|woods|snowfields?|desert)|"
    r"(?:across|on|along|by) the (?:sea|ocean|shore|coast|riverbanks?)|"
    r"sail(?:s|ed|ing)? (?:across|out|along|into)|"
    r"(?:in|on|across) the open (?:sea|snow|plains?)|lands? on (?:mount )?(?:kailash|kailasa))\b", re.I)


def location_cue(line):
    if re.search(r"\bcharg\w* (?:at |towards? )?[^.!?]*\bhalls?\b", line, re.I):
        return "outdoor"
    cues = [(match.start(), label) for label, pattern in (("indoor", INDOOR_CUE), ("outdoor", OUTDOOR_CUE))
            for match in pattern.finditer(line) if not verbs.hypothetical(line, match.start())]
    return max(cues)[1] if cues else None


def myth_tradition(topic, cast, narration="", planned=""):
    sources = (topic or "", narration, " ".join(f"{cid} {look.get('role', '')}" for cid, look in cast.items()), planned)
    scores = {name: sum(weight * len(set(re.findall(rf"\b(?:{words})\b", source.lower())))
                        for weight, source in zip((5, 3, 2, 1), sources))
              for name, words in TRADITION_NAMES.items()}
    winner = max(scores, key=scores.get)
    return winner if scores[winner] else "other"


OCEAN_LINE = re.compile(r"\b(?:ocean|seashore|shore|coast|beach|waves|churn\w*)\b|\bthe sea\b", re.I)
NOT_OCEAN = re.compile(r"\b(?:butter|curds?|cream|milk(?:maid)?s?|ghee)\b", re.I)
FOREST_LINE = re.compile(r"\b(?:in|into|through|across|inside|deep in|enters?|reach(?:es)?) the (?:\w+ )?"
                         r"(?:forest|woods|jungle|wilderness)\b", re.I)
MOUNTAIN_LINE = re.compile(r"\b(?:on|up|atop|climbs?|to|at the (?:top|summit|foot) of|summit of|top of) "
                           r"(?:the |a )?(?:\w+ )?(?:mountain|peak|mount|mountains|himalayas?)\b(?! \w+ (?:becomes|sinks|is|was))", re.I)


def natural_place(line, places, inside=True):
    """The outdoor setting a line names, so ocean lines happen at the shore and forest lines in the forest
    instead of inheriting the sequence's palace or heaven. People stand on a shore, never on open water."""
    if OCEAN_LINE.search(line) and not NOT_OCEAN.search(line):
        return next((name for name in ("sandy-shore", "rocky-coast", "sea-cliff", "lanka") if name in places), None)
    if not inside:
        return None  # a place the plan already chose outdoors stands
    if FOREST_LINE.search(line):
        return "forest" if "forest" in places else None
    if MOUNTAIN_LINE.search(line):
        return "mountains" if "mountains" in places else None
    return None


def story_place(entry, line, hint, previous, tradition, places, rooms):
    """Resolve the location of the action, using the planned location for unmarked beats."""
    candidate = entry.get("setting") or hint.get("setting")
    foreign = set().union(*(owned for name, owned in TRADITION_PLACES.items() if name != tradition))
    prior = previous.get("setting")
    cue = location_cue(line)
    travel = None if cue == "indoor" else travel_cue(line)
    named = next((place for place, words in REALM_WORDS if words.search(line) and place not in foreign), None)
    if tradition == "Norse" and re.search(r"\bfjords?\b|\bmidgard\b.*\bsea\b|\bsea\b.*\bmidgard\b", line, re.I):
        named = "fjord" if "fjord" in places else "fjord-shore"
    if named == "norse-hall" and travel:
        named = "jotunheim"
    elif named and travel and named not in ("fjord", "fjord-shore"):
        named = None  # a destination mentioned during travel does not replace the route
    if named == "svarga" and tradition != "Indian" and not re.search(r"\b(?:svarga|swarga)\b", line, re.I):
        named = None
    place = named if named in places else candidate
    if place in COASTAL and not WATER_CUE.search(line):
        place = prior if prior in places and prior not in COASTAL else HALLS.get(tradition, "forest")
    if cue == "outdoor" and indoor_setting(place, entry if place == candidate else {}):
        if FLIGHT.search(line) and "sky" in places:
            place = "sky"
        else:
            place = travel_setting(OUTDOOR_CUE.search(line), tradition, places)
    if (cue != "indoor" and place not in COASTAL and "sea" in places
            and re.search(r"\b(?:sea|ocean|shore|coast)\b", line, re.I)
            and re.search(r"\b(?:over|across|along|toward|on|at|to)\b", line, re.I)):
        sea_setting = "sea-from-above" if FLIGHT.search(line) or re.search(r"\bsweeps? over\b", line, re.I) else "sea"
        place = sea_setting if sea_setting in places else "sea"
    if WATER_CUE.search(line) and cue != "indoor" and re.search(r"\b(?:sails?|sailed|sailing|on the (?:open )?sea)\b", line, re.I):
        place = "sea" if "sea" in places else place
    shore = None
    if cue != "indoor" and not travel and not named and not FLIGHT.search(line) and place not in COASTAL \
            and not (place == "plain" and entry.get("recipe")):
        shore = natural_place(line, places, inside=indoor_setting(place, entry) or place in ("svarga", "sky"))
        if shore:
            place = shore
    if place in foreign:
        place = prior if prior in places and prior not in foreign else None
        if hint.get("setting") == "sky" and not travel and tradition in LANDMARK_DEFAULT:
            place = LANDMARK_DEFAULT[tradition]
    if travel and (indoor_setting(place, entry) or place in (None, "sky") and not FLIGHT.search(line)):
        place = travel_setting(travel, tradition, places)
    setting_missing = place not in places and not (place == "plain" and entry.get("recipe"))
    if setting_missing:
        place = LANDMARK_DEFAULT.get(tradition, "forest")
        if place not in places:
            place = next((key for key in ("forest", "mountains", "riverbank", "sea") if key in places), "plain")

    named_room = None if travel else special_room(line, rooms)
    indoor = cue != "outdoor" and not shore and not (place in COASTAL and cue != "indoor") and not travel and not re.search(r"\b(?:would|what if)\b", line, re.I) and (
        cue == "indoor" or named_room or ROOM_EVENT.search(line) or BED.search(line) or re.search(r"\bwakes?\b.*\b(?:beside|bed)\b", line, re.I)
        or hint.get("setting") == "palace" and tradition in HALLS)
    if indoor:
        if GODS_COUNCIL.search(line):
            place = HALLS.get(tradition, place)
        elif tradition == "Norse" and (GIANTS_HALL.search(line) or place in ("jotunheim", "giant-hall")
                                       or prior == "giant-hall" and not named):
            place = "giant-hall" if "giant-hall" in places else "norse-hall"
        elif not indoor_setting(place, entry if place == candidate and entry.get("recipe") else {}) and place != "underworld":
            place = INDOOR_FOR.get(place, HALLS.get(tradition, "cave"))
    if place not in places and place != "plain":
        place = next((key for key in ("cave", "forest", "mountains") if key in places), "plain")
    recipe = entry.get("recipe") or {}
    decor = set(recipe.get("decor", ()))
    foreign_recipe = (tradition != "Indian" and (recipe.get("arch") == "cusped" or "jali" in decor)
                      or tradition != "Norse" and (recipe.get("arch") == "timber" or "dragon-posts" in decor))
    if foreign_recipe:
        place = HALLS.get(tradition, "cave") if indoor else LANDMARK_DEFAULT.get(tradition, "forest")
        if place not in places:
            place = next((key for key in ("cave", "forest", "mountains") if key in places), "plain")
    if place != candidate or foreign_recipe or travel and indoor_setting(place, entry):
        for key in ("room", "site", "recipe", "empty"):
            entry.pop(key, None)
    entry["setting"] = place
    if indoor and named == "kailash" and place == "indian-palace":
        entry.setdefault("site", "kailash-household")
    if named_room:
        entry.pop("recipe", None)
        entry.pop("empty", None)
        entry["room"] = named_room
    elif not entry.get("recipe") and not (indoor and RIVER.search(line)):
        place_words(entry, line, places, rooms)
    if not named_room and indoor and not BED.search(line) and re.search(r"\bwakes?\b.*\bbeside\b", line, re.I) and "bedchamber" in rooms:
        entry["room"] = "bedchamber"
    if indoor and not entry.get("room") and place == prior and previous.get("room") not in (None, "garden", "gate"):
        entry["room"] = previous["room"]
    if cue == "indoor" and re.search(r"\bcourtyards?\b", line, re.I) and tradition in HALLS:
        entry.pop("room", None)
        material = {"Indian": "sandstone", "Greek": "marble", "Norse": "timber"}[tradition]
        entry["recipe"] = {"structure": "courtyard", "material": material}
        if tradition == "Indian" and (named == "kailash" or previous.get("setting") == "kailash"):
            entry["recipe"].update(features=["mountains"], view="snow")
    if indoor and entry.get("room") in ("gate", "garden"):
        entry.pop("room")
    return entry


def place_words(entry, narration, places, rooms):
    """The place a line names wins over the plan's guess: a river line is on the riverbank, a storehouse line in
    the treasury (of whatever building the story is in), and an empty storehouse is drawn empty."""
    place = entry.get("setting")
    if place == "sky" and HEAVEN.search(narration) and not FLIGHT.search(narration) and "svarga" in places:
        entry["setting"], place = "svarga", "svarga"  # people stand in heaven; the open sky is only for flight
    if RIVER.search(narration) and "riverbank" in places and place not in NOT_RIVER:
        entry["setting"], place = "riverbank", "riverbank"
        entry.pop("room", None)
    if place in ROOM_HOSTS:
        for room, words in ROOM_PATTERNS:
            if room in rooms and words.search(narration):
                entry["room"] = room
                break
    if entry.get("room") in EMPTIES and EMPTY.search(narration):
        entry["empty"] = True
    return entry


# Objects: when the plan's object is a stand-in ("feast" for a whole ox, an icon, nothing) and the line names an
# object the library draws, the line's object is staged. Only for patterns whose object is the thing acted on.
OBJECT_PATTERNS = {"discover", "handover", "use", "transform", "eat", "lesson", "establish", "triumph"}
STAND_INS = {"", "feast", "food", "meal", "thing", "object", "item", "icon", "sparkles", "star", "plate", "dish"}


def object_words(beat, narration, catalog):
    """Puts the object the line names into a pattern beat whose own object is only a stand-in."""
    if not isinstance(beat, dict) or beat.get("pattern") not in OBJECT_PATTERNS:
        return beat
    named = patterns.object_kind(narration, catalog)
    current = str(beat.get("object") or "").strip().lower()
    drawable = current.replace(" ", "-") in catalog["props"] or patterns.object_kind(current, catalog)
    if named and (current in STAND_INS or not drawable):
        beat["object"] = named
    return beat


# Story state is not restaged by patterns where the hands are busy with something else.
NO_HOLD = {"embrace", "eat", "fall", "handover", "chase"}


def clean_override(value, rig):
    """The look changes a scene may apply to a character: a disguise or a transformation, never a new body."""
    if not isinstance(value, dict):
        return {}
    out = {}
    for field, options in (("outfit", rig["outfits"]), ("hair", rig["hair"]), ("headwear", rig["headwear"])):
        if value.get(field) in options:
            out[field] = value[field]
    for field in ("colour", "accent", "hair_colour"):
        text = str(value.get(field, "")).lower()
        if re.fullmatch(r"[a-z]+|#[0-9a-f]{6}", text):
            out[field] = text
    for field in ("beard", "glasses", "eye_patch", "disguised"):
        if isinstance(value.get(field), bool):
            out[field] = value[field]
    if value.get("material") in MATERIALS:
        out["material"] = value["material"]
    return out


def story_state(raw, hint, cast, catalog):
    """Applies who looks different and who holds what at this line to a staged scene (a pattern's or the model's).

    The world plan states these line by line and code carries them forward, so a disguise lasts until the story
    changes it and a plot item is in a hand exactly when the story puts it there.
    """
    if not isinstance(raw, dict):
        return raw
    actors = [a for a in raw.get("actors") or [] if isinstance(a, dict) and ident(a.get("id")) in cast]
    ids = {ident(a["id"]) for a in actors}
    if hint.get("looks"):
        raw["looks"] = {**(raw.get("looks") if isinstance(raw.get("looks"), dict) else {}),
                        **{a: v for a, v in hint["looks"].items() if a in ids}}
    pattern = (hint.get("beat") or {}).get("pattern")
    if pattern in NO_HOLD or not hint.get("holds"):
        return raw
    props = raw.setdefault("props", [])
    for actor in actors:
        noun = hint["holds"].get(ident(actor["id"]))
        if not noun or actor.get("holding") or actor.get("pose") == "fly" or not place(actor.get("at")):
            continue
        made = patterns.thing_for(noun, catalog, f"{ident(actor['id'])}-held")
        if not made:
            continue
        prop = made[0]
        # One copy of a story object: if the staging already placed it (on a table, in someone's hand), that one
        # is the object and no second one appears in this hand.
        if prop["kind"] != "icon" and any(isinstance(p, dict) and p.get("kind") == prop["kind"] for p in props):
            continue
        props.append({**prop, "at": actor["at"]})
        actor["holding"] = prop["id"]
    return raw


def clean_recipe(raw, options):
    if not isinstance(raw, dict) or raw.get("structure") not in options.get("structure", ()):
        return None
    recipe = {}
    for key, values in options.items():
        value = raw.get(key)
        if key in ("decor", "features"):
            if isinstance(value, list):
                recipe[key] = [item for item in value if item in values][:6 if key == "decor" else 4]
        elif value in values:
            recipe[key] = value
    return recipe


# A destination must be reached or entered. Looking at the next place, or walking toward it, keeps the current set.
PLACE_MOVE = re.compile(
    r"\b(?:arrives?|arrived|reaches?|reached|enters?|entered|visits?|visited|travels?|travelled|traveled)\b"
    r"|\b(?:travels?|travelled|traveled|climbs?|climbed|walks?|walked|runs?|ran|rides?|rode|flies|flew|"
    r"sails?|sailed|returns?|returned|steps?|stepped|goes|went|heads?|headed|crosses?|crossed|passes?|passed)"
    r"\s+(?:[\w-]+\s+){0,3}(?:to|into|through|inside|atop)\b", re.I)
GATES = r"(?:[\w’'-]+\s+){0,3}gates?"
HEAVEN_GATE = re.compile(
    rf"\b(?:heaven|svarga|swarga|paradise)\s+(?:itself\s+)?(?:appears?|appeared|opens?|opened)\b"
    rf"|\b(?:arrives?|arrived)\s+(?:at|in)\s+(?:the\s+)?{GATES}\b"
    rf"|\b(?:reaches?|reached|enters?|entered|crosses?|crossed|passes?|passed)\s+(?:the\s+)?{GATES}\b"
    rf"|\b(?:walks?|walked|steps?|stepped|passes?|passed)\s+(?:[\w-]+\s+){{0,4}}through\s+(?:the\s+)?{GATES}\b", re.I)


def travel_cue(line):
    return next((cue for cue in TRAVEL.finditer(line) if not verbs.hypothetical(line, cue.start())), None)


def travel_setting(cue, tradition, places):
    route = cue.string[cue.start():]
    if re.match(r"sail", cue[0], re.I):
        terrain = ("sea", "fjord", "riverbank")
    elif re.search(r"\b(?:desert|dunes?|sand dunes?)\b", route, re.I):
        terrain = ("desert-road", "desert")
    elif re.search(r"\b(?:snowfields?|snowy plains?|frozen plains?)\b", route, re.I):
        terrain = ("snowfield-road", "mountains")
    elif re.search(r"\b(?:roads?|highways?|hills?)\b", route, re.I):
        terrain = ("hill-road", "mountains")
    elif re.search(r"\b(?:forest|woods)\b", route, re.I):
        terrain = ({"Norse": "norse-pine-forest", "Greek": "greek-grove"}.get(tradition, "forest"), "forest")
    elif tradition == "Norse":
        terrain = ("mountains", "norse-pine-forest", "forest")
    else:
        terrain = ("forest", "mountains")
    return next((place for place in (*terrain, "plain") if place in places), "plain")


def sequence_root(group):
    return re.sub(r"(?:-s\d+(?:-split)*)+$", "", group or "")


def event_continues(group, previous_group, line):
    if not group or not previous_group or moves_place(line) or travel_cue(line):
        return False
    if group != previous_group and sequence_root(group) == sequence_root(previous_group):
        return True
    return bool(re.search(r"\b(?:explains?|replies|replied|answers?|answered|continues?)\b", line, re.I)
                and not re.match(r"\s*(?:At|In|Inside|Outside|Back in)\b[^,]+,", line, re.I))



def moves_place(narration):
    return any(not verbs.hypothetical(narration, m.start()) for m in PLACE_MOVE.finditer(narration))


SEQUENCE_PLACE = ("setting", "time", "weather", "room", "site", "recipe", "light", "haze", "empty", "mood", "lights")
WEATHER = ("calm", "wind", "rain")


def sequence_plan(result, rows, cast, places, rooms, recipes, *, require_presence=False, problems=None):
    """Return the validated plan, or append up to eight diagnostics and return {}."""
    errors = []
    plan = _sequence_plan(result, rows, cast, places, rooms, recipes, require_presence, errors)
    if problems is not None:
        problems.extend(errors[:8])
    return plan if not errors else {}


def _sequence_plan(result, rows, cast, places, rooms, recipes, require_presence, errors):
    if not isinstance(result, dict):
        errors.append("world plan: expected a JSON object with sequences and lines lists")
        return {}
    definitions, anchors, sequence_ids = {}, {}, set()
    sequences = result.get("sequences")
    if not isinstance(sequences, list):
        errors.append("world plan: sequences must be a list of sequence objects")
        sequences = []
    for index, item in enumerate(sequences):
        if not isinstance(item, dict):
            errors.append(f"sequences[{index}]: expected a sequence object, got {item!r}")
            continue
        start = len(errors)
        sid = item.get("id")
        label = f"sequence {sid!r}"
        valid_id = isinstance(sid, str) and ident(sid) == sid
        if not valid_id:
            errors.append(f"{label}: sequences[{index}].id must start with a lowercase letter and contain "
                          "only lowercase letters, digits or hyphens")
        elif sid in sequence_ids:
            errors.append(f"{label}: duplicate id at sequences[{index}]; use a unique sequence id")
        if valid_id:
            sequence_ids.add(sid)

        purpose, present = item.get("purpose"), item.get("cast")
        if not isinstance(purpose, str) or not purpose.strip():
            errors.append(f"{label}: purpose must be a non-empty string")
        if not isinstance(present, list):
            errors.append(f"{label}: cast must be a list of cast IDs (or []); allowed: {', '.join(sorted(cast)) or 'none'}")
        else:
            for who in present:
                if not isinstance(who, str) or who not in cast:
                    errors.append(f"{label}: cast contains unknown ID {who!r}; allowed: {', '.join(sorted(cast)) or 'none'}")
        try:
            rests = posture.validate(item.get("postures", {}), present if isinstance(present, list) else [],
                                     "sequence.postures")
        except ValueError as error:
            errors.append(f"{label}: {error}")
        anchor = item.get("return_to")
        if anchor is not None:
            if not isinstance(anchor, str) or anchor not in anchors:
                errors.append(f"{label}: return_to {anchor!r} must name an earlier sequence with anchor: true; "
                              f"allowed: {', '.join(anchors) or 'none (omit return_to)'}")
            if item.get("anchor"):
                errors.append(f"{label}: anchor must be omitted or false when return_to is set")
            if len(errors) != start:
                continue
            place_hint = anchors[anchor]
        else:
            recipe = clean_recipe(item.get("recipe"), recipes)
            place_id = item.get("place")
            if not isinstance(place_id, str) or (place_id not in places and not (recipe and place_id == "plain")):
                allowed = sorted(places)
                if recipe and "plain" not in places:
                    allowed.append("plain")
                repair = ""
                if place_id == "plain" and not recipe:
                    structures = ", ".join(recipes.get("structure", ())) or "none"
                    repair = f"; plain requires a recipe with a valid structure: {structures}"
                errors.append(f"{label}: place {place_id!r} is not a known place; "
                              f"use one of: {', '.join(allowed) or 'none'}{repair}")
            time, weather = item.get("time"), item.get("weather")
            if time not in TIMES:
                errors.append(f"{label}: time {time!r} must be one of: {', '.join(TIMES)}")
            if weather not in WEATHER:
                errors.append(f"{label}: weather {weather!r} must be one of: {', '.join(WEATHER)}")
            if len(errors) != start:
                continue
            place_hint = {"setting": place_id, "time": time, "weather": weather}
            if recipe:
                place_hint["recipe"] = recipe
            elif isinstance(item.get("room"), str) and item["room"] in rooms:
                place_hint["room"] = item["room"]
            if site := ident(item.get("site")):
                place_hint["site"] = site
            if isinstance(item.get("landmarks"), list):
                place_hint["landmarks"] = [kind for kind in item["landmarks"]
                                           if isinstance(kind, str) and kind in requirements.LANDMARKS][:3]
            if item.get("light") in ("warm", "cool"):
                place_hint["light"] = item["light"]
            if type(item.get("haze")) in (int, float):
                place_hint["haze"] = min(0.45, max(0, item["haze"]))
            if item.get("mood") in mood_grades.MOODS and "place" in item:
                place_hint["mood"] = item["mood"]
            if item.get("empty") is True:
                place_hint["empty"] = True
            if item.get("anchor") is True:
                anchors[sid] = place_hint
                anchor = sid
        definitions[sid] = {**place_hint, "sequence": {"id": sid, "purpose": purpose.strip()[:160],
                                                     "cast": list(dict.fromkeys(present)),
                                                     **({"postures": rests} if rests else {}),
                                                     **({"anchor": anchor} if anchor else {})}}

        headline, subline = (item.get(key) for key in ("headline", "subline"))
        if isinstance(headline, str):
            title = " ".join(headline.split()).upper()
            if 0 < len(title.split()) <= 4 and len(title) <= 48 and any(c.isalnum() for c in title):
                definitions[sid]["sequence"]["headline"] = title
                if isinstance(item.get("headline_at"), str):
                    definitions[sid]["sequence"]["headline_at"] = item["headline_at"]
                if isinstance(subline, str):
                    subtitle = " ".join(subline.split()).upper()
                    if 0 < len(subtitle.split()) <= 7 and len(subtitle) <= 84 and any(c.isalnum() for c in subtitle):
                        definitions[sid]["sequence"]["subline"] = subtitle

    lines = result.get("lines")
    if not isinstance(lines, list):
        errors.append("world plan: lines must be a list of line objects")
        return {}
    ids = [row[0] for row in rows if not row[4]]
    events = {}
    for index, item in enumerate(lines):
        expected = ids[index] if index < len(ids) else None
        if expected is None:
            extra = item.get("id") if isinstance(item, dict) else item
            errors.append(f"lines[{index}]: unexpected extra entry {extra!r}; allowed line IDs in order: {', '.join(ids)}")
        elif not isinstance(item, dict):
            errors.append(f"line {expected}: lines[{index}] must be a line object with id {expected!r}")
        elif item.get("id") != expected:
            errors.append(f"line {expected}: lines[{index}].id is {item.get('id')!r}; expected {expected!r} in narration order")
        else:
            events[expected] = item
    for sid in ids[len(lines):]:
        errors.append(f"line {sid}: missing line object in lines; include id {sid!r} in narration order")

    assigned = {sid: item.get("sequence") for sid, item in events.items()}
    has_presence = require_presence or any(item.get("presence") is not None for item in events.values())
    seen, plan, previous = set(), {}, None
    present = None
    rests = {}
    headlines_left = len(definitions) // 2
    for sid, narration, _, _, graphic in rows:
        if graphic:
            previous = None
            continue
        item = events.get(sid, {}).get("presence")
        if has_presence and sid in events and not isinstance(item, dict):
            errors.append(f"line {sid}: missing presence object; supply a JSON object (use {{}} if no events)")
        group = assigned.get(sid)
        if sid not in events or not isinstance(group, str) or group not in definitions:
            if sid in events and (not isinstance(group, str) or group not in sequence_ids):
                errors.append(f"line {sid}: sequence {group!r} must name a defined sequence; "
                              f"allowed: {', '.join(sorted(sequence_ids)) or 'none'}")
            present = None
            continue
        opening = group != previous
        if opening and group in seen:
            errors.append(f"line {sid}: sequence {group!r} resumes after a break; assign it to one contiguous "
                          "block of narration without graphics, or use a new sequence id")
        anchor = definitions[group]["sequence"].get("anchor")
        if opening and anchor and anchor != group and anchor not in seen:
            errors.append(f"line {sid}: sequence {group!r} uses return_to {anchor!r} before that anchor appears; "
                          f"assign earlier lines to {anchor!r} or remove return_to from {group!r}")
        if opening:
            sequence = definitions[group]["sequence"]
            lines_in_group = [line_id for line_id in ids if assigned[line_id] == group]
            turn = sequence.get("headline_at")
            if not seen or not headlines_left or (turn not in lines_in_group and len(lines_in_group) > 1):
                for key in ("headline", "subline", "headline_at"):
                    sequence.pop(key, None)
            elif turn not in lines_in_group:
                sequence.pop("headline_at", None)
            if "headline" in sequence:
                headlines_left -= 1
        seen.add(group)
        plan[sid] = {**definitions[group], "continue": not opening}
        if has_presence:
            if opening:
                present = definitions[group]["sequence"]["cast"]
                rests = definitions[group]["sequence"].get("postures", {})
            if not isinstance(item, dict):
                present = None
            elif present is not None:
                try:
                    state, present = blocking.clean_events(item, present, cast, narration)
                    changes = state.get("postures", {})
                    rests = {**rests, **changes}
                    if rests:
                        state["postures"] = {cid: rests[cid] for cid in state["present"] if cid in rests}
                        state["posture_changes"] = changes
                    rests = {cid: rests[cid] for cid in present if cid in rests}
                    plan[sid]["presence"] = state
                except ValueError as error:
                    errors.append(f"line {sid}, sequence {group!r}: {error}")
                    present = None
        previous = group
    if events.keys() == set(ids):
        for group in sorted(definitions.keys() - seen):
            errors.append(f"sequence {group!r}: no line uses this id in its sequence field; "
                          "assign it a contiguous block of lines or remove the sequence")
    return plan


TEASER = re.compile(r"^\s*(?:imagine|what if|picture this|suppose|would you)\b", re.I)
FRAME_STORY = re.compile(r"\b(?:frame|framing|narrator|storytelling|tells? the story|asking the story|narrating)\b", re.I)


def narrator_sequence(sequence):
    return bool(FRAME_STORY.search(f"{sequence.get('id', '')} {sequence.get('purpose', '')}"))


DESCRIPTIVE_HOOK = re.compile(
    r"^\s*(?:would|could|can|imagine|picture(?: this)?|what if|suppose)[:,]?\s+"
    r"(?:a|an|the)\s+(?:(strongest|mightiest|young|old)\s+)?"
    r"(god|goddess|king|queen|boy|girl|child|man|woman)\b( of the gods)?", re.I)


def hook_subject(line, cast):
    match = DESCRIPTIVE_HOOK.match(line)
    if not match:
        return verbs.hook_subject(line, cast)
    quality, kind, divine_title = (part.lower() if part else "" for part in match.groups())
    matches = []
    for cid, look in cast.items():
        if look.get("extra") or look.get("creature"):
            continue
        rig, role = look.get("rig"), look.get("role", "").lower()
        divine = gods.is_divine(cid, look)
        leader = bool(re.search(r"\b(?:king|queen|ruler|chief|sovereign)\b", role))
        if divine_title:
            fits = (divine and (rig == "woman") == (kind == "queen")
                    and (leader or cid in {"zeus", "odin", "indra", "hera"}))
        elif kind in ("god", "goddess"):
            fits = divine and (rig == "woman") == (kind == "goddess")
        elif kind in ("boy", "girl", "child"):
            fits = rig == "child" and not re.search(
                {"boy": r"\bgirl\b", "girl": r"\bboy\b", "child": r"(?!)"}[kind], role)
        elif kind in ("king", "queen"):
            fits = leader and (rig == "woman") == (kind == "queen")
        else:
            fits = rig == "woman" if kind == "woman" else rig in ("man", "slim", "large", "elder")
        if fits:
            strength = quality in ("strongest", "mightiest") and (
                cid in {"thor", "heracles", "hanuman", "bhima"} or rig == "large"
                or bool(re.search(r"\b(?:strength|strongest|mightiest)\b", role)))
            protagonist = bool(re.search(r"\b(?:protagonist|main character|hero|heroine)\b", role))
            matches.append(((strength, protagonist), cid))
    matches.sort(key=lambda item: item[0], reverse=True)
    if matches and (len(matches) == 1 or matches[0][0] > matches[1][0]):
        return matches[0][1]
    return None


# The gods' own world, by tradition. A passage whose cast includes the ruler of the gods is set there, not on a generic
# road: the plan took "on a road" in the line as overland travel, but the story has Indra, Zeus or Odin at home.
GODS_HOME = {"Indian": "svarga", "Greek": "olympus", "Norse": "asgard"}
GOD_KING = re.compile(r"\b(?:king|queen|ruler|lord|chief|father|master)\s+of\s+(?:the\s+)?(?:gods|devas|heavens?|olympians|"
                      r"aesir|immortals|sky)\b|\ballfather\b|\bsky[- ]?father\b", re.I)
WAYSIDE = {"hill-road", "desert-road", "snowfield-road", "plain", "mountains", "forest", "norse-pine-forest", "greek-grove",
           "village", "desert", "snowy-mountain-path", "sandstone-pass"}
EARTHLY = re.compile(r"\b(?:disguis\w+|wanderer|travell?er|mortals?|on earth|earthly|human|beggar|stranger)\b", re.I)


def gods_home(plan, rows, cast, tradition, places):
    """Put a passage with the ruler of the gods at the gods' own place (heaven, Olympus, Asgard) when the plan set it
    on a generic wayside and nothing in the passage is a journey or a visit to the mortal world."""
    home = GODS_HOME.get(tradition)
    if home not in places:
        return
    lines = {}
    for sid, line, _, _, graphic in rows:
        group = (plan.get(sid, {}).get("sequence") or {}).get("id")
        if group and not graphic:
            lines.setdefault(group, []).append((sid, line))
    for group, members in lines.items():
        text = " ".join(line for _, line in members)
        entries = [plan[sid] for sid, _ in members]
        if (any(e.get("setting") not in WAYSIDE for e in entries) or travel_cue(text) or moves_place(text)
                or EARTHLY.search(text) or any(e.get("recipe") or e.get("site") for e in entries)):
            continue
        named = set(verbs.mentions(text, cast)) | set((entries[0].get("sequence") or {}).get("cast") or ())
        if any(GOD_KING.search(f"{cast[c].get('role', '')} {cast[c].get('name', '')}") for c in named if c in cast) \
                or GOD_KING.search(text):
            for entry in entries:
                entry["setting"] = home
                for key in ("room", "site", "recipe", "empty"):
                    entry.pop(key, None)


def resolve_world(plan, rows, cast, tradition, places, rooms, *, chapter_starts=()):
    """Repair both fresh and saved plans before continuity can carry a backdrop across a cut."""
    previous = {}
    previous_group = previous_location = None
    locations = {}
    location_fields = ("setting", "room", "site", "recipe")
    for sid, line, _, hint, graphic in rows:
        if graphic:
            previous = {}
            previous_group = previous_location = None
            continue
        entry = plan.setdefault(sid, {})
        group = (entry.get("sequence") or {}).get("id")
        location = tuple(entry.get(key) for key in location_fields)
        root = sequence_root(group)
        inherited = None
        if not travel_cue(line) and not moves_place(line) and not special_room(line, rooms):
            if group and root != group:
                inherited = locations.get(root)
            if inherited is None and group != previous_group and event_continues(group, previous_group, line):
                inherited = previous
            if group and group == previous_group and location == previous_location and inherited is None:
                for key in location_fields:
                    if key in previous:
                        entry[key] = previous[key]
                    else:
                        entry.pop(key, None)
        if inherited and not location_cue(line) and not (inherited.get("setting") in COASTAL and not WATER_CUE.search(line)):
            for key in location_fields:
                if key in inherited:
                    entry[key] = inherited[key]
                else:
                    entry.pop(key, None)
        story_place(entry, line, hint, previous, tradition, places, rooms)
        if root:
            locations[root] = entry
        previous = entry
        previous_group, previous_location = group, location
    gods_home(plan, rows, cast, tradition, places)
    anchor_hook(plan, rows, cast)

    used, anchors = set(), {}
    current = original = location = None
    elapsed = 0
    total = sum(row[2] for row in rows if not row[4])
    limit = min(25, total / 2)
    for index, (sid, line, duration, _, graphic) in enumerate(rows):
        if graphic:
            current = None
            continue
        entry = plan[sid]
        sequence = dict(entry.get("sequence") or {})
        group = sequence.get("id")
        place = tuple(entry.get(key) for key in ("setting", "room", "site", "recipe"))
        opening = (current is None or index in chapter_starts or group != original or place != location
                   or elapsed + duration > 25
                   or elapsed + duration > limit and elapsed >= 12 and not DOWN.search(line))
        if opening:
            new_id = group or sid
            if new_id in used:
                new_id = f"{new_id}-{sid}"
                while new_id in used:
                    new_id += "-split"
            used.add(new_id)
            sequence.update(id=new_id, purpose=sequence.get("purpose") or line[:160],
                            cast=list(sequence.get("cast") or verbs.mentions(line, cast)))
            anchor = sequence.get("anchor")
            if anchor == group and group is not None and new_id == group:
                anchors[anchor] = place
            elif anchor and (anchor == group or anchors.get(anchor) != place):
                sequence.pop("anchor")
            if new_id != group and group in used:
                for key in ("headline", "subline", "headline_at"):
                    sequence.pop(key, None)
            current, original, location, elapsed = sequence, group, place, 0
        entry.update(sequence=current, **{"continue": not opening})
        elapsed += duration
    return plan


def anchor_hook(plan, rows, cast):
    """Use a journey for a walking teaser and reuse a later composition for a matching preview."""
    live = [row for row in rows if not row[4] and plan.get(row[0], {}).get("setting")]
    if not live:
        return plan
    sid, line, *_ = live[0]
    opening = plan[sid]
    if not (DESCRIPTIVE_HOOK.match(line) or TEASER.search(line) or narrator_sequence(opening.get("sequence", {}))):
        return plan
    presence = opening.get("presence")
    subject = hook_subject(line, cast)
    if presence is not None:
        if subject in presence["present"] or DESCRIPTIVE_HOOK.match(line):
            opening.update(hook=line, picture=line, **{"continue": False})
            if opening.get("setting") == "asgard" and opening.get("time") in (None, "day"):
                opening["time"] = "dawn"
            opening["sequence"] = {"id": "opening-hook", "purpose": line[:160],
                                   "cast": list(presence["present"])}
        return plan
    if subject:
        opening.update(hook=line, party=[subject], picture=line, **{"continue": False})
        if opening.get("setting") == "asgard" and opening.get("time") in (None, "day"):
            opening["time"] = "dawn"
        opening["sequence"] = {"id": "opening-hook", "purpose": line[:160], "cast": [subject]}
        return plan
    if DESCRIPTIVE_HOOK.match(line):
        opening.update(hook=line, party=[], picture=line, **{"continue": False})
        opening["sequence"] = {"id": "opening-hook", "purpose": line[:160], "cast": []}
        return plan
    if len(live) < 2:
        return plan
    if opening.get("hook") == line and opening.get("party"):
        return plan
    vehicle = spectacle.VEHICLE.search(line)
    gate = re.search(r"\bgates?\b", line, re.I)
    offer = re.search(r"\b(?:offer\w*|invit\w*)\b", line, re.I)
    travel = patterns.WALKING.search(line) and not (vehicle or gate or offer)
    words = set(re.findall(r"[a-z]{5,}", line.lower()))
    candidates = [row for row in live[1:] if not narrator_sequence(plan[row[0]].get("sequence", {}))]
    if vehicle:
        candidates = [row for row in candidates if (other := spectacle.VEHICLE.search(row[1]))
                      and other[0].lower().rstrip("s") == vehicle[0].lower().rstrip("s")]
    elif gate or offer:
        candidates = [row for row in candidates if re.search(
            r"\bgates?\b" if gate else r"\b(?:offer\w*|invit\w*)\b", row[1], re.I)]
    elif travel:
        # Use the journey's geography when an older plan put the opening at its destination.
        candidates = [row for row in candidates if patterns.WALKING.search(row[1])
                      or patterns.WALKING.search(plan[row[0]].get("sequence", {}).get("purpose", ""))]
    else:
        return plan

    def score(row):
        entry = plan[row[0]]
        overlap = words.intersection(re.findall(r"[a-z]{5,}", row[1].lower()))
        return (bool(travel and re.search(r"\b(?:path|trail|road|ridge|pass)\b",
                                         entry["setting"].replace("-", " "))),
                len(overlap), bool(entry.get("sequence", {}).get("anchor")))

    if not candidates and not travel:
        return plan
    anchor = max(candidates, key=score) if candidates else live[0]
    entry = plan[anchor[0]]
    if travel and not (opening.get("hook") or narrator_sequence(opening.get("sequence", {}))
                       or (opening.get("setting") in GATED_PLACES and not HEAVEN.search(line) and candidates)):
        entry = opening
    sequence = entry.get("sequence", {})
    people = verbs.mentions(line, cast)
    if not travel:
        people = list(dict.fromkeys([*people, *verbs.mentions(anchor[1], cast), *sequence.get("cast", ())]))
        counts = [verbs.mentions(row[1], cast) for row in live]
        people.sort(key=lambda cid: -sum(cid in names for names in counts))
    used = {v.get("sequence", {}).get("id") for v in plan.values()}
    group = "opening-hook" if "opening-hook" not in used else f"opening-hook-{sid}"
    next_entry = plan[live[1][0]]
    if next_entry.get("sequence", {}).get("id") == opening.get("sequence", {}).get("id"):
        plan[live[1][0]] = {**next_entry, "continue": False}
    plan[sid] = {
        **{field: entry[field] for field in SEQUENCE_PLACE if field in entry},
        "hook": line if travel else anchor[1], "continue": False,
        **({"party": people} if travel else {}),
        "sequence": {"id": group, "purpose": (line if travel else anchor[1])[:160], "cast": people,
                     **({"anchor": sequence["anchor"]} if sequence.get("anchor") and not travel else {})},
        "picture": line if travel else anchor[1],
    }
    return plan


def plan_world(settings, topic, rows, cast, era, catalog, *, story_format=True, require_presence=False, chapter_starts=()):
    """Plan bounded batches, preserving the final physical state between calls."""
    options = dict(story_format=story_format, require_presence=require_presence)
    if not story_format or (not chapter_starts and len(rows) <= WORLD_LINES_PER_REQUEST):
        return plan_world_batch(settings, topic, rows, cast, era, catalog, **options)
    from packaging import HOOK_BEATS

    boundaries = sorted({0, len(rows), *(i for i in chapter_starts if HOOK_BEATS < i < len(rows))})
    places = {name for name, spec in catalog["settings"].items() if era in spec["eras"] and name != "plain"}
    rooms = catalog.get("rooms", {})
    tradition = myth_tradition(topic, cast, " ".join(row[1] for row in rows))
    plan, prior = {}, {}
    for start, end in zip(boundaries, boundaries[1:]):
        for index in range(start, end, WORLD_LINES_PER_REQUEST):
            batch = rows[index:min(index + WORLD_LINES_PER_REQUEST, end)]
            chapter_cut = index == start and index in chapter_starts
            part = plan_world_batch(settings, topic, batch, cast, era, catalog, **options,
                                    prior=prior, chapter_cut=chapter_cut, defer_resolution=True)
            first = next((part.get(row[0], {}) for row in batch if not row[4]), {})
            continuation = first.get("sequence", {}).get("id") if first.get("resume_sequence") else None
            for sid, entry in part.items():
                sequence = entry.get("sequence")
                if not sequence:
                    continue
                local_id = sequence["id"]
                new_id = (prior["sequence"] if continuation == local_id and not chapter_cut else
                          f"batch-{index + 1}-{local_id}")
                entry["sequence"] = {**sequence, "id": new_id}
                if anchor := sequence.get("anchor"):
                    entry["sequence"]["anchor"] = f"batch-{index + 1}-{anchor}"
                entry.pop("resume_sequence", None)
            plan.update(part)
            for sid, line, _, hint, graphic in batch:
                if graphic:
                    continue
                entry = plan.setdefault(sid, {})
                if not entry.get("setting") and prior.get("setting"):
                    entry.update({key: prior[key] for key in SEQUENCE_PLACE if key in prior})
                resolved = story_place(dict(entry), line, hint, prior, tradition, places, rooms)
                presence = entry.get("presence")
                if presence is not None:
                    present = [who for who in presence["present"]
                               if who not in presence.get("leaves", {}) and who not in presence.get("transforms", {})]
                    rests = {who: pose for who, pose in presence.get("postures", {}).items() if who in present}
                    rests.update({who: {"pose": "lie", "on": "ground"}
                                  for who in presence.get("falls", []) if who in present})
                else:
                    present = list(verbs.mentions(line, cast)) or prior.get("present", [])
                    rests = {who: pose for who, pose in prior.get("postures", {}).items() if who in present}
                prior = {**{key: resolved[key] for key in SEQUENCE_PLACE if key in resolved},
                         "sequence": entry.get("sequence", {}).get("id"), "present": present,
                         "postures": rests, "holds": entry.get("holds", prior.get("holds", {})),
                         "looks": entry.get("looks", prior.get("looks", {})), "last_line": line}
    plan = resolve_world(plan, rows, cast, tradition, places, rooms, chapter_starts=chapter_starts)
    requirements.bind_sites(plan, rows)
    return plan


def plan_world_batch(settings, topic, rows, cast, era, catalog, *, story_format=True, require_presence=False,
                     prior=None, chapter_cut=False, defer_resolution=False):
    """Request and validate the world plan for one batch."""
    prior = prior or {}
    places = {name: f"{spec['name']}. {spec['description']}" if spec.get("name") else spec["description"]
              for name, spec in catalog["settings"].items()
              if era in spec["eras"] and name != "plain"}
    rooms = {name: spec["description"] for name, spec in catalog.get("rooms", {}).items()}
    recipes = catalog.get("recipe_options", {})
    tradition = myth_tradition(topic, cast, " ".join(row[1] for row in rows))
    available = {name: sorted(owned & places.keys()) for name, owned in TRADITION_PLACES.items()}
    sign_rule = (
        "- sign (optional): up to four words the narration explicitly presents as written, such as words "
        "on a letter, tablet or carved inscription. Never turn dialogue, rules or place names into labels.\n"
        if story_format else
        "- sign (optional): 1-4 UPPERCASE words for a key fact, rule, number, name or place. "
        "Only when those words clarify the line, about one line in three or four.\n"
    )
    system = (
        ("You plan the shots of an animated story video. Group consecutive narration lines into held sequences. "
        "Aim for 15–25 seconds per sequence, about 8–12 sequences in three minutes. Keep a procession, its successive "
        "falls, or a transformation together. The first line's picture names the cast already in view. "
        "Stage line 1 at the place and with the people its own words describe. Use the climax composition only if line 1 describes that event. "
        "A narrator and listener appear only on lines that name them, never in the hook. "
        "Later pictures name physically present characters only. Give each sequence a unique lowercase id, "
        "one place, time and weather "
        "(calm, wind or rain), cast ids physically present at the start of the sequence, and a short purpose. Mark an anchor with "
        "anchor: true and return to its exact place and composition using return_to: anchor id on a new sequence. "
        "Start a new sequence on a realm change or a move indoors or outdoors. Put room, site, recipe, landmarks, light and haze on the sequence. "
        "For about half the sequences whose purpose is a major reversal, reveal, intervention or resolution, add a "
        "headline (2–4 words, or one emphatic word) and an optional subline (up to 7 words) describing the turn. Set headline_at to the exact line id where the turn occurs. "
        "Omit both on the opening sequence, routine travel, and connective beats. "
        "Return JSON {\"sequences\": [{\"id\", \"place\", \"time\", \"weather\", \"cast\", \"purpose\", \"headline\", \"subline\", \"headline_at\"}], "
        "\"lines\": [{\"id\", \"sequence\", "
         if story_format else
         "You plan the pictures of an animated video. For each narration line choose the place and describe "
         "what a viewer sees. Return JSON {\"lines\": [{\"id\", \"place\", \"time\", ")
        + "\"picture\", \"pattern\", \"who\", \"object\", "
        "\"mood\", \"verb\", \"sign\", \"looks\", \"holds\"}]} with every line, in order; include looks and holds only on lines "
        "where they change.\n"
        + sign_rule +
        "- place: keep the same setting, room and site while the action stays there. Vary framing and action "
        "within the location. Change places when the narration moves the story. A view of a destination or a "
        "promise of arrival does not move the scene there. Match the culture: Indian stories in Indian places, "
        "Greek stories in Greek places, Norse stories in Norse places. Feasts, weddings, councils and "
        "audiences happen indoors (a hall or palace), journeys and battles outdoors. For overland travel, use a "
        "road or trail that matches the terrain named in the line; a road is for a journey, so a line that only meets or talks "
        "with the king of the gods \"on a road\" is still the gods' own world (heaven, Olympus, Asgard). A hall, household, palace, chamber, doorway, "
        "threshold, lamplight or stone floor calls for an interior of the tradition. Use a courtyard for courtyard action. "
        "On Kailash, use an Indian hall or hermitage for household scenes. Use sea, shore or river settings only "
        "when the line mentions water travel, sea, shore, river, or a boat. "
        "Each side of the story keeps "
        "its own places: the gods' hall is never the giants' or demons' hall, so a viewer always knows whose home "
        "a scene is in.\n"
        "- If the catalog has no fitting place, or the story needs another part of a place it already uses, supply site (a short stable name) and a recipe using the "
        "options below. Reuse site for the same physical place. For a fixed object this scene depends "
        "on, use landmarks with one or more of " + ", ".join(requirements.LANDMARKS) + ". "
        "For an underlit location, choose light warm or cool and haze between 0 and 0.30 if it suits the place.\n"
        "- mood (optional, per sequence): the colour of the scene, one of " + ", ".join(mood_grades.MOODS) + ". Most myth scenes "
        "are dark: night or dusk for ordinary moments, cosmic for heavens and creation, sacred for blessings and gods, dread "
        "for curses and monsters, dawn for hope; day only when the line is plainly bright. Leave it out to let the staging pick.\n"
        "- room (optional, inside a building): which part of the place the line happens in, from the rooms below. "
        "A palace story moves through its rooms as the story does: orders in the throne room, the meal in the feast "
        "hall, the stores in the treasury, prayers at the shrine, a walk in the garden, arrivals at the gate. Leave it "
        "out to show the place itself. Rooms take the place's look, so the gods' treasury and the demons' differ.\n"
        + kit_rules(" ".join([topic or "", *(r[1] for r in rows), json.dumps(cast)]), plan=True) +
        "- time: dawn, day, dusk or night, to suit the moment and stay continuous.\n"
        + ("- Stage the resolution in the place and light of its sequence.\n" if story_format else
           "- The last line is a bright resolution in daylight or dawn: the hero's triumph, a reunion, or a calm "
           "closing picture; never end on a dark frame.\n") +
        "- For a decisive interaction the kit can choreograph, supply interaction with who (cast id), action "
        "(climb, drop-into, dip, drink, look-into, hold-up), object (small prop kind for hold-up or drop-into, "
        "goblet or horn for drink or dip), and target (water-well for water actions, world-root, castle-stairs, "
        "siege-ladder or watchtower for climb). Use this only for the action the narration asks to show.\n"
        "- picture: one plain sentence, under 25 words, naming who is on screen (by cast id) doing what, with "
        "what. Show the action itself, not people standing near it. A line about an idea gets a person acting it "
        "out or a symbol. Something missing or stolen is shown by where it was: an empty weapon-rack, a bare "
        "pedestal, an open chest with nothing inside.\n"
        "- looks (only when the story changes how someone looks: a disguise, a transformation, turned to stone or "
        "gold): {\"thor\": {\"outfit\": \"dress\", \"headwear\": \"veil\", \"colour\": \"white\"}} or "
        "{\"perseus\": {\"material\": \"stone\"}}. It lasts until you change it; \"reset\" returns someone to "
        f"normal. Fields: outfit ({', '.join(catalog['rig_options']['outfits'])}), headwear "
        f"({', '.join(catalog['rig_options']['headwear'])}), colour, accent, hair, hair_colour, beard, glasses, "
        "material (stone or gold), eye_patch (true or false after it changes). Never use an icon or emoji for a person: people are the cast.\n"
        "- holds (who is holding what from this line on): {\"thor\": \"hammer\"}; null when they let go, lose it, "
        "or it is taken. Only what the story has put in their hand: a stolen hammer is in nobody's hand of ours.\n"
        + ("- pattern: the one below that best stages the picture; \"freeform\" only when none fits (a crowd, "
           "something unusual). who: cast ids, main person first, as the pattern asks. object: a prop kind from the "
           "list or a plain noun (optional). mood: " + ", ".join(patterns.EMOTIONS) + ". For grow, add \"size\": "
           "big or small. verb: the one word of the line that names the action (\"smashes\", \"seizes\", "
           "\"devours\"), copied exactly, so the action lands as it is spoken.\nPatterns:\n" + "\n".join(f"  {k}: {v}" for k, v in patterns.PATTERNS.items()) + "\n"
           f"Props: {json.dumps(sorted(k for k, v in catalog['props'].items() if era in v['eras'] and k != 'icon' and k not in signs.KINDS))}\n"
           if USE_PATTERNS else "")
        + f"Tradition: {tradition}. Available settings by tradition: {json.dumps(available)}\n"
        "Use this tradition’s architecture or neutral nature. A gods’ council belongs in the gods’ hall.\n"
        + f"Cast: {json.dumps(list(cast))}\nSettings: {json.dumps(places)}\nRooms: {json.dumps(rooms)}\nRecipe options: {json.dumps(recipes)}")
    if story_format:
        system += (
            posture.PROMPT + "\nEach line also needs a presence object. Use enters and leaves as maps from cast ID to "
            "left, right or auto (nearest clear edge). Choose direction from where they come from or go. "
            "Use falls as a list of IDs, transforms as an old-to-new cast ID map, moves as a list of "
            "actors who physically travel, dialogue as ordered [speaker, listener] pairs, and facing as pairs of "
            "actors who face each other in a physical interaction. Omit empty fields "
            "but supply the presence object on every line. Initial cast plus entrances and transformation "
            "targets determine presence.present. Supply the cast and events that put each actor on screen. "
            "A departure and an old form remain until the event plays. "
            "Fallen characters stay down and must be left behind when the story moves on. "
            "Include every physical actor and face-to-face listener. References to absent people, destinations, "
            "comparisons, memories, promises, and hypothetical actions never add people. Resolve names, titles "
            "and pronouns in context. For a third person discussed in dialogue, list only the speaker and the "
            "actual listener in dialogue."
        )
    lines = [{"id": row[0], "narration": row[1], **({"duration": row[2]} if story_format else {})}
             for row in rows if not row[4]]
    if not lines:
        return {}
    request = {"topic": topic, "lines": lines}
    if defer_resolution:
        request["previous_end_state"] = prior
        request["chapter_starts_here"] = chapter_cut
        system += (
            "\nUse previous_end_state for the physical continuity of this batch. If it opens in the same "
            "uninterrupted scene, reuse the previous sequence ID for the first sequence with its place, "
            "present cast and postures. At a chapter card use a new sequence ID, preserving physical state "
            "when the story continues there. List only changes to looks and carried objects. "
            "Use return_to only for anchors defined earlier in this reply."
        )
    opening = lines[0]
    subject = hook_subject(opening["narration"], cast) if require_presence and not prior else None
    if subject:
        system += f"\nThe opening line {opening['id']} describes {subject}. Include {subject} in its starting cast."
    result = None
    for _ in range(3 if story_format else 1):
        try:
            result = ask(settings, system, json.dumps(request), 480 * len(lines) + 1800)
            problems = []
            first_group = None
            if prior.get("sequence") and not chapter_cut and isinstance(result, dict):
                reply_lines = result.get("lines")
                if isinstance(reply_lines, list) and reply_lines and isinstance(reply_lines[0], dict):
                    first_group = reply_lines[0].get("sequence")
            if first_group and first_group == prior.get("sequence") and isinstance(result.get("sequences"), list):
                carry = {key: prior[key] for key in SEQUENCE_PLACE if key in prior and key != "setting"}
                carry.update(place=prior["setting"], cast=prior["present"], postures=prior["postures"])
                fields = {*SEQUENCE_PLACE, "return_to"}
                definitions = [{**{k: v for k, v in item.items() if k not in fields}, **carry}
                               if isinstance(item, dict) and item.get("id") == first_group else item
                               for item in result["sequences"]]
                result = {**result, "sequences": definitions}
            sequences = sequence_plan(result, rows, cast, places, rooms, recipes,
                                      require_presence=require_presence, problems=problems)
            has_presence = isinstance(result, dict) and isinstance(result.get("lines"), list) and any(
                isinstance(item, dict) and item.get("presence") is not None for item in result["lines"])
            if problems and (require_presence or (story_format and has_presence)):
                request["fix_these_problems"] = problems
                request["previous_plan"] = result
                continue
            if subject and subject not in sequences[opening["id"]]["presence"]["present"]:
                request["fix_these_problems"] = [
                    f"line {opening['id']}: presence.present must include {subject!r} for the descriptive hook; "
                    "include that ID in the sequence cast or presence.enters"
                ]
                request["previous_plan"] = result
                continue
        except (ValueError, RuntimeError, KeyError, TypeError, URLError, TimeoutError, OSError) as error:
            if require_presence or (story_format and isinstance(error, ValueError) and result is not None):
                request["fix_these_problems"] = str(error)
                if result is not None:
                    request["previous_plan"] = result
                continue
            quality.warn(f"World plan failed for {lines[0]['id']} ({error}); using narration cues")
            return {}
        break
    else:
        # Use the last plan's valid places and pictures. Local staging recovers the cast from narration.
        quality.warn(f"World plan could not establish physical presence for {lines[0]['id']}–{lines[-1]['id']} "
                     f"({request['fix_these_problems']}); using local staging")
        if isinstance(result, dict) and isinstance(result.get("lines"), list):
            result = {**result, "lines": [{k: v for k, v in item.items() if k != "presence"}
                                         if isinstance(item, dict) else item for item in result["lines"]]}
        sequences = sequence_plan(result, rows, cast, places, rooms, recipes)
    if isinstance(result, dict) and isinstance(result.get("sequences"), list):
        purposes = " ".join(str(item.get("purpose", "")) for item in result["sequences"] if isinstance(item, dict))
        tradition = myth_tradition(topic, cast, " ".join(row[1] for row in rows), purposes)
    plan, changes = {}, {}
    items = result.get("lines") if isinstance(result, dict) else None
    valid_ids = {row[0] for row in rows if not row[4]}
    for item in items if isinstance(items, list) else []:
        if not isinstance(item, dict) or not isinstance(item.get("id"), str) or item["id"] not in valid_ids:
            continue
        entry = {}
        if isinstance(item.get("place"), str) and item["place"] in places:
            entry["setting"] = item["place"]
        if item.get("time") in TIMES:
            entry["time"] = item["time"]
        if site := ident(item.get("site")):
            entry["site"] = site
        if recipe := clean_recipe(item.get("recipe"), recipes):
            entry["recipe"] = recipe
            entry.setdefault("setting", "plain")
        if isinstance(item.get("landmarks"), list):
            entry["landmarks"] = [kind for kind in item["landmarks"]
                                  if isinstance(kind, str) and kind in requirements.LANDMARKS][:3]
        if item.get("light") in ("warm", "cool"):
            entry["light"] = item["light"]
        if type(item.get("haze")) in (int, float):
            entry["haze"] = min(0.45, max(0, item["haze"]))
        if item.get("mood") in mood_grades.MOODS and "place" in item:
            entry["mood"] = item["mood"]
        if isinstance(item.get("room"), str) and item["room"] in rooms:
            entry["room"] = item["room"]
        if isinstance(item.get("picture"), str) and item["picture"].strip():
            entry["picture"] = item["picture"].strip()[:240]
        if required := requirements.clean_interaction(item.get("interaction"), cast, catalog, era):
            entry["required"] = required
            entry.setdefault("setting", "plain")  # the line's own place; the kit adds the well or root to it
        elif patterns.is_pattern(item):
            # The line's staging, chosen with the whole story in view; code choreographs it without a staging call.
            entry["beat"] = {k: item[k] for k in ("pattern", "who", "object", "mood", "size", "speaker", "verb", "sign")
                             if k in item}
        if isinstance(item.get("sign"), str) and item["sign"].strip():
            entry["sign"] = item["sign"].strip()[:40]  # signs.add cleans it; a freeform scene may also bring its own
        if entry:
            plan[item["id"]] = entry
        changes[item["id"]] = item
    # Story state runs forward through every line, graphics included: a disguise lasts until the story changes it.
    rig = catalog["rig_options"]
    looks, holds, site_recipes = dict(prior.get("looks", {})), dict(prior.get("holds", {})), {}
    for entry in plan.values():
        if entry.get("site") and entry.get("recipe"):
            site_recipes.setdefault(entry["site"], (entry["recipe"], entry["setting"]))
    previous = {}
    for row in rows:
        item = changes.get(row[0], {})
        for who, change in (item.get("looks") if isinstance(item.get("looks"), dict) else {}).items():
            who = ident(who)
            if who not in cast:
                continue
            if change in ("reset", None, "none", "normal"):
                looks.pop(who, None)
            elif clean_override(change, rig):
                looks[who] = {**looks.get(who, {}), **clean_override(change, rig)}
        for who, noun in (item.get("holds") if isinstance(item.get("holds"), dict) else {}).items():
            who = ident(who)
            if who not in cast:
                continue
            if isinstance(noun, str) and noun.strip().lower() not in ("", "none", "nothing", "null"):
                holds[who] = noun.strip().lower()[:40]
            else:
                holds.pop(who, None)
        if row[4]:  # a graphic line has no scene to dress
            continue
        entry = plan.get(row[0], {})
        if entry.get("site") in site_recipes:
            entry["recipe"], entry["setting"] = site_recipes[entry["site"]]
        if entry.get("setting") and row[0] not in sequences:
            narration = row[1]
            candidate = entry["setting"]
            indoor = INDOOR_FOR.get(candidate)
            if indoor in places and INDOORS.search(f"{narration} {entry.get('picture', '')}"):
                entry["setting"] = indoor
            if entry.get("recipe"):
                entry.pop("room", None)
            else:
                place_words(entry, narration, places, rooms)
            change = moves_place(narration)
            heaven_arrival = HEAVEN_GATE.search(narration) or (
                change and re.search(r"\b(?:enters?|entered|reaches?|reached|arrives? in|arrived in)\s+"
                                     r"(?:the\s+)?(?:heaven|svarga|swarga|paradise)\b", narration, re.I))
            if heaven_arrival and (
                    HEAVEN.search(narration) or entry["setting"] == "svarga" or previous.get("setting") == "svarga"
            ) and "svarga" in places:
                entry["setting"] = "svarga"
                change = True
            elif entry["setting"] == "svarga" and previous.get("setting") != "svarga":
                change = False
            elif entry["setting"] != candidate:
                change = True  # An indoor scene or riverbank identified from the narration.
            if previous and not change:
                for key in ("setting", "room", "site", "recipe"):
                    if key in previous:
                        entry[key] = previous[key]
                    else:
                        entry.pop(key, None)
            previous = {key: entry[key] for key in ("setting", "room", "site", "recipe") if key in entry}
            plan[row[0]] = entry
        if entry.get("beat"):
            object_words(entry["beat"], row[1], catalog)
        if looks or prior.get("looks") or defer_resolution and item.get("looks"):
            plan.setdefault(row[0], {})["looks"] = {w: dict(v) for w, v in looks.items()}
        if holds or prior.get("holds") or defer_resolution and item.get("holds"):
            plan.setdefault(row[0], {})["holds"] = dict(holds)
    for sid, sequence in sequences.items():
        entry = plan.setdefault(sid, {})
        for field in SEQUENCE_PLACE:
            entry.pop(field, None)
        entry.update(sequence)
    if defer_resolution:
        first = plan.get(opening["id"], {})
        if prior.get("sequence") and first.get("sequence", {}).get("id") == prior["sequence"]:
            first["resume_sequence"] = True
        return plan
    plan = resolve_world(plan, rows, cast, tradition, places, rooms) if story_format else plan
    requirements.bind_sites(plan, rows)
    return plan


# --- Staging --------------------------------------------------------------------------------------------------

# Rules for one family of components each, sent only to an episode whose script, plan or cast mentions them: a
# Ganesha episode needs no portcullis mechanics. (name, trigger pattern, rule text)
KITS = [
    ("raven", r"raven|crow|smoke-?hole|daylight|sun-?box",
     "- A raven rig can fly without attachments: set pose to fly and use tilt nose-down for a dive. "
     "To escape a smoke-hole-lodge, fly up through x=0.5, y=0.25; use holding to carry a prop in its claws. "
     "Use open on the sun box prop id with .lid when the story releases the light.\n"),
    ("castle", r"castle|fort|portcullis|drawbridge|brazier|moat|rampart|siege|gatehouse|battlement",
     "- Castle mechanics use open/close on the prop id and part: gatehouse .gate raises/lowers the portcullis, "
     "drawbridge .deck lowers/raises the bridge, brazier .fire lights/extinguishes it. Set an already-open "
     "part in prop.state with value open; time dust or stone-chips at the impact, embers at the fire. "
     "Use a negative z to keep walls behind actors and facing left to mirror a bridge or stairs.\n"),
    ("adventure", r"horse|\brid(e|es|ing)\b|\brode\b|steed|door|\bkey|lock|torch|rope|vase|\bjar|\burn\b|wyvern|dragon|boat|ship|\bsail",
     "- For mounted travel, put a seated rider on a saddle-horse, open its stride and move the horse. "
     "A wyvern can fly without attachments. For door action, bring the held iron-key to locked-door's lock "
     "before opening its door part. Open the rope's taut or the vase's break part when that change happens. "
     "Emit torch-smoke from the torch's flame and boat-wake from the moving boat's wake.\n"),
    ("monsters", r"kraken|octopus|tentacle|charybdis|hydra|scylla|kaliya|headed|griffin|gryphon|sea-?(serpent|monster)|creature",
     "- For a kraken in the sea, place it at the waterline (e.g. y=0.9) and open its tentacles part as it "
     "rises. For a boat grab, include both props near each other and use grapple {t, who: kraken prop id, "
     "target: boat prop id, duration}. It reaches, rocks the boat with a splash, and releases automatically. "
     "Give the kraken a higher z than the boat so the grasp is visible. For a hydra, open/close its jaw to snap the three heads. A griffin can fly without attachments.\n"),
    ("sea-monsters-plan", r"kraken|octopus|tentacle|charybdis",
     "- When a kraken grabs or rocks a boat, choose freeform so the scene can use the grapple action.\n"),
    ("lodge-plan", r"smoke-?hole|daylight|sun-?box|raven",
     "- For a roof escape through a smoke hole, use smoke-hole-lodge and freeform. For a container that "
     "releases daylight, name the object sun-box.\n"),
]
PLAN_KITS = ("sea-monsters-plan", "lodge-plan")


def kit_rules(text, plan=False):
    """The component rules an episode needs: those whose trigger appears anywhere in its text."""
    return "".join(rule for name, trigger, rule in KITS
                   if (name in PLAN_KITS) == plan and re.search(trigger, text, re.I))


STORY_SHOTS = (
    "- STORY SHOTS. A story is cut like a picture book read aloud: one picture per sentence, each held 3-7 seconds, "
    "dissolving into the next, the whole passage in ONE place. Each line comes with \"pieces\" (its sentences and "
    "clauses, already cut). Give the scene a \"shots\" list with exactly one entry per piece, in order. Each entry: "
    "{\"type\", \"subject\", \"frame\", and only when needed \"with\", \"pose\", \"gesture\", \"effect\"}.\n"
    "  Types, chosen by what the SENTENCE IS ABOUT (a noun like garland, pot, moon, horse or poison is an object "
    "or symbol shot, not people standing about):\n"
    "  character: one figure, two at most (\"subject\": a cast id; \"with\": the second cast id, or a prop for a "
    "mount or a held thing). One pose and at most ONE gesture (nod, bow, pray, think, shrug, recoil, hold-up, "
    "point-at, talk-to). No walking or running unless the sentence is about travel.\n"
    "  object: one prop or treasure alone, large and lit (\"subject\": a prop kind, a cast creature, or a plain "
    "noun for an icon: moon, pot, horse).\n"
    "  detail: an extreme close-up of the part that matters: \"subject\" \"shiva.throat\", \"airavata.foot\", "
    "\"durvasa.face\", or a prop.\n"
    "  place: the setting alone, to establish it (no subject).\n"
    "  symbol: an abstract line shown as an effect (\"effect\": light-cone, radiant-burst, dark-entity, "
    "arch-inset or spreading-stain): something rising in light, a blessing, a monster of poison; spreading-stain is a "
    "dark blot spreading over the ocean or the ground seen from above, for poison or corruption that SPREADS.\n"
    "  diagram: a cosmic diagram with no actors, for planets, the zodiac, orbits or an eclipse (\"place\": "
    "zodiac-diagram or eclipse-diagram; \"subject\" a cast id adds a round portrait of that character).\n"
    "  inset: the set with a round or arch window onto a second set (\"place\": the second set, e.g. a "
    "setting id), for a vision, a dream, or a place seen through a window; \"subject\" is the figure beside it.\n"
    "  lineup: a row of figures for a sentence that places its subject among others: \"the sixth avatar of Vishnu\", "
    "\"the youngest of five sons\", \"one of the seven sages\" (\"subject\": the cast id it is about). The code draws "
    "the others as dark named silhouettes and the subject lit in its place; it needs the count in the words.\n"
    "  A sentence whose subject is a plural group doing something (gods and demons churning or pulling, an army "
    "marching, the gods cursed) is NEVER an object or symbol: the code stages the rows of those figures doing it, so "
    "leave the shot as a character shot of the leader or omit the group. Never repeat the same subject, symbol or "
    "picture in two shots in a row, across lines too: show the other person, the thing acted on, or a symbol.\n"
    "  frame: wide, medium or close. Vary it: never two shots in a row with the same subject and frame, and use a "
    "detail or object shot for the decisive noun. The camera pushes in slowly on every shot, so add no camera keys. "
    "Set \"blend\": true on a shot that shows the same figure changed (a before and after).\n"
    "  Keep every shot of a line in the line's one place (the hint's setting). Cut to a new place only when the "
    "story moves. Do not stage actors, props or a timeline for the line: the shots are the staging.\n"
    "  Worked examples (sentence -> shot):\n"
    "  \"One day he met Indra, the king of the gods, riding his great white elephant Airavata.\" -> "
    "{\"type\": \"character\", \"subject\": \"indra\", \"with\": \"airavata\", \"frame\": \"wide\"} "
    "(Indra seated on the elephant, the heaven spires behind).\n"
    "  \"Durvasa offered him a gift, a garland of heavenly flowers.\" -> {\"type\": \"character\", "
    "\"subject\": \"durvasa\", \"with\": \"garland\", \"gesture\": \"hold-up\", \"frame\": \"medium\"} "
    "(the sage holds out the garland).\n"
    "  \"The flowers were fragrant, bees came buzzing.\" -> {\"type\": \"object\", \"subject\": "
    "\"airavata\", \"frame\": \"medium\"} (the elephant's head, the garland on it).\n"
    "  \"The elephant stepped on it.\" -> {\"type\": \"detail\", \"subject\": \"airavata.foot\", "
    "\"frame\": \"close\"} (a giant foot crushing flowers).\n"
    "  \"Then he looked at Indra.\" -> {\"type\": \"character\", \"subject\": \"indra\", \"frame\": "
    "\"medium\"}; the curse that follows -> {\"type\": \"character\", \"subject\": \"durvasa\", \"gesture\": "
    "\"point-at\", \"with\": \"indra\", \"frame\": \"medium\"}.\n"
    "  \"Halahala, the poison of the ocean.\" -> {\"type\": \"symbol\", \"effect\": \"dark-entity\"}. "
    "\"And Shiva's throat turned blue forever.\" -> {\"type\": \"detail\", \"subject\": \"shiva.throat\", "
    "\"frame\": \"close\", \"blend\": true}. \"The moon rose out of the waves.\" -> {\"type\": "
    "\"object\", \"subject\": \"moon\", \"frame\": \"medium\"}. \"A man walked out of the ocean carrying "
    "a golden pot.\" -> {\"type\": \"object\", \"subject\": \"pot\", \"frame\": \"medium\"}.\n"
    "  HOOK AND ABSTRACT LINES (cold open, present-day facts, pivots). The picture is what the line is ABOUT, not "
    "whoever is nearest:\n"
    "  - A cosmic event or a monster (an eclipse, a demon swallowing the sun or moon): a giant detail of the "
    "monster's face, or a dark-entity symbol on the cosmic void. Never the monster standing beside the moon. "
    "\"A demon named Rahu swallows the Moon during an eclipse.\" -> {\"type\": \"detail\", \"subject\": "
    "\"rahu.face\", \"frame\": \"close\"}; \"And the sky goes dark.\" -> {\"type\": \"symbol\", "
    "\"effect\": \"dark-entity\"}.\n"
    "  - A custom people keep today (a festival, something families buy or light): an object shot of the custom's "
    "own object (pot, lamp, garland), or a place shot of a real-world place (market, riverbank, village), not a "
    "temple by default and not the gods standing about. \"On Dhanteras, families buy a new brass pot.\" -> "
    "{\"type\": \"object\", \"subject\": \"pot\", \"frame\": \"medium\"}; \"At Diwali, families light lamps.\" "
    "-> {\"type\": \"object\", \"subject\": \"lamp\", \"frame\": \"close\"}; \"Shiva is called Neelakantha, the "
    "blue-throated one.\" -> {\"type\": \"detail\", \"subject\": \"shiva.throat\", \"frame\": \"close\"}.\n"
    "  - An abstract pivot (\"they seem unrelated, but they go back to one story\"): a symbol or place shot, never a "
    "character. -> {\"type\": \"symbol\", \"effect\": \"radiant-burst\", \"frame\": \"wide\"} (light rising over "
    "the sea of milk).\n"
    "  - Poison, darkness or doom: {\"type\": \"symbol\", \"effect\": \"dark-entity\"}, even when a god is in the "
    "line, unless the god is the one drinking or holding it.\n"
    "  - Never show a prop or vehicle the sentence does not mention: no boat under a figure, no chair, no table, "
    "unless the words name it.\n"
    "  Every piece gets its own entry: a line of two sentences or one long clause is two shots, and a held "
    "sequence ('continue') splits exactly the same way.\n"
    "  SHOW WHAT THE LINE POINTS AT. When a sentence refers to something beyond the person speaking or acting - a "
    "count or rank among others, someone spoken of, an earlier event, a place far away, a thing named - the picture "
    "is that reference, not the same face again: a lineup for a rank or a count, an inset for a memory, a vision or a "
    "far place, an object or detail shot for a thing named. \"Parashurama, the sixth avatar of Vishnu.\" -> "
    "{\"type\": \"lineup\", \"subject\": \"parashurama\"} (five dark avatars in a row, the sixth lit). \"He "
    "remembered his father's ashram.\" -> {\"type\": \"inset\", \"subject\": \"parashurama\", \"place\": "
    "\"ashram\"}. \"Shiva gave him an axe that could never break.\" -> {\"type\": \"object\", \"subject\": "
    "\"axe\", \"frame\": \"close\"}.\n"
    "- Use the hint's presence.present as the cast of the line; anyone else the line mentions is not added standing "
    "about, but is shown when the line points at them (SHOW WHAT THE LINE POINTS AT). "
    "Gods and plain human figures are drawn front-on. A crowd of gods or asuras is one tidy row of identical "
    "figures.\n"
)


def stage_prompt(catalog, era, cast, text=None, *, story_format=False):
    places = {name: f"{spec['name']}. {spec['description']}" if spec.get("name") else spec["description"]
              for name, spec in catalog["settings"].items()
              if era in spec["eras"] and name != "plain"}
    props = {name: spec["description"] + (f" (parts: {', '.join(spec['parts'])})" if spec["parts"] else "")
             for name, spec in catalog["props"].items() if era in spec["eras"] and name != "icon" and name not in signs.KINDS}
    sign_rule = (
        "- Optional \"sign\": up to four words the line presents as written on a letter, tablet or inscription. "
        "The director places them. Keep \"retired_forms\" from the line hint out of the scene.\n"
        if story_format else
        "- Optional \"sign\": 1-4 UPPERCASE words written in the picture on a banner, tablet, scroll or glowing "
        "inscription, as a YouTube explainer puts a caption on a sign (\"NEVER OPEN IT\", \"3 WISHES\", \"DO NOT LOOK "
        "BACK\", \"HUNGRY\", \"100 YEARS\"). Add it only when a short phrase is the line's key fact: a rule, a warning, a "
        "number, a name or a place. About one scene in three at most, usually fewer; most lines get none. Never a "
        "sentence, never the whole narration; code draws and places it, so do not add a prop for it.\n"
    )
    return (
        "You direct a 2D animated video. For each narration line, write the scene a viewer sees while the line is "
        "spoken. Return JSON {\"scenes\": [...]} with one scene per line, in order, using the given ids.\n"
        "Rules:\n"
        "- Show what the line says happening. Use gestures and reactions for people acting in place.\n"
        + ("- Use the hint's presence.present as the cast on this line. Mentioned people outside that list stay off screen. "
           "Keep the established screen sides. Only use locomotion for a planned move, entrance or departure. "
           "Use presence.dialogue for the speaker and listener, and use talk-to for a small gesture in place. "
           "Use the planned resting posture and let seated speakers gesture in place. "
           "A departure or entrance uses its planned edge.\n"
           if story_format else "- Stage the subject of the line.\n") +
        "- Place each cue near the action it illustrates.\n"
        "- Stay in one place while the story does, and change setting when it moves. Pick time of day to suit "
        "the mood; use weather rain or wind only when it helps.\n"
        "- Vary the camera: alternate wide, medium and close across scenes, and add a second camera key to push "
        "in on the key moment.\n"
        + (STORY_SHOTS if story_format else
           "- Use profile for action and front for straight-on dialogue or reactions; switch with turn-to-view on a "
           "camera cut. The actor's facing still sets their direction on screen.\n") +
        "- Props: use the kinds below. For anything else, use {\"kind\": \"icon\", \"icon\": \"plain noun\"}. Put small "
        "props on a table, pedestal or chest with \"on\"; never put two characters, or a character and a prop, in the "
        "same spot.\n"
        "- Show abstract things (troubles, ideas, magic, hope) with effects such as smoke, sparks, glow or sparkle, or a "
        "large icon (scale 1.5 or more) with \"float\": true so it hangs in the air as a symbol, never with tiny "
        "props. An icon for a real thing (a camel, a car) stands on the ground: leave float out.\n"
        "- Atmosphere effects for big moments (use sparingly, at most one per scene, from a point or an actor's feet): "
        "light-cone (a pale spotlight from above onto a god or hero), radiant-burst (light and rays bursting from a "
        "point: a treasure rising, a goddess arriving), dark-entity (a huge dark shape with glowing violet eyes "
        "filling the frame, for poison or a monster; no actors, on cosmic-void), arch-inset (a gold arch framing a "
        "small glowing vignette on a dark swirl; no actors, on cosmic-void).\n"
        + sign_rule +
        "- A character who gives, puts down, drops or throws something must hold it first (\"holding\" or pick-up).\n"
        "- People never stand on water: at sea put them \"on\" a boat or rock, or give them wings and pose fly.\n"
        "- When a line's action is a motion verb (flies, leaps, falls, hurls, reaches up for, grows), show that motion, "
        "never a standing figure, an empty place or an object: pose fly (with \"flight\": \"fast\"), leap, fall, hurl or "
        "reach-up on the subject at a point in the frame, a grow action to scale up, and effects motion-trail, "
        "lightning-strike (from the thrower's hand to the target) or sun-disc (look fruit for a sun taken for fruit). "
        "Flying, leaping and falling figures may be over sea or sky without a boat.\n"
        + ("" if story_format else
         "- transition_in: dissolve within a place, fade-black for a jump in time, whip for an energetic change, "
         "cut otherwise.\n") +
        "- Set \"speaker\" to a character's id only when the line is that character's own words.\n"
        "- A line's hint may give its setting, time and \"picture\": stage exactly that picture there.\n"
        + kit_rules(json.dumps(cast) if text is None else text + json.dumps(cast))
        + (pattern_rules() if USE_PATTERNS else "") +
        "- A cast member with \"creature\" is a monster drawn as that prop: put it in props with its own id as "
        "id and the creature as kind, at the waterline for a sea creature, never in actors. Actors react to it.\n"
        f"Cast (use only these ids for actors): {json.dumps(cast)}\n"
        f"Settings: {json.dumps(places)}\n"
        f"Props: {json.dumps(props)}\n"
        f"Poses: {', '.join(catalog['poses'])}. Emotions: {', '.join(catalog['emotions'])}. "
        f"Effects: {', '.join(catalog['effects'])}.\n"
        f"{GUIDE}\n"
        + (f"Example freeform scene (only when no pattern fits): {json.dumps(EXAMPLE)}\n"
           f"Example pattern scenes (the usual answer): {json.dumps(PATTERN_EXAMPLES)}\n"
           "Answer most lines with pattern scenes like these; they are short, so keep them short."
           if USE_PATTERNS else f"Example scene: {json.dumps(EXAMPLE)}"))


PATTERN_EXAMPLES = [
    {"id": "s2", "pattern": "handover", "who": ["hermes", "pandora"], "object": "jar", "place": "ancient-courtyard",
     "time": "dusk", "mood": "curious"},
    {"id": "s3", "pattern": "discover", "who": ["pandora"], "object": "jar", "place": "ancient-courtyard",
     "time": "night", "mood": "shock"},
]


def pattern_rules():
    listed = "\n".join(f"  {name}: {text}" for name, text in patterns.PATTERNS.items())
    return (
        "- IMPORTANT: answer each line with a short pattern scene when one fits; code then choreographs it. A pattern scene is "
        "{\"id\", \"pattern\", \"who\": [cast ids, main person first], \"object\": a prop kind from the list or a "
        "plain noun, \"place\": setting id, \"time\", \"mood\": emotion, \"speaker\" (optional), \"sign\" (optional, "
        "as above)}. Write a full "
        "scene, with \"pattern\": \"freeform\", only when no pattern fits. When fixing problems, switch pattern or "
        "go freeform if the old choice caused them.\nPatterns:\n" + listed + "\n")


def describe(scene):
    """A one-line summary of a scene for continuity in the next request."""
    if scene.get("graphic"):
        return f"{scene['id']}: {scene['graphic']['type']} graphic"
    if scene.get("card") or scene.get("replay"):
        return f"{scene['id']}: {scene['narration']}"
    actors = ", ".join(a["id"] for a in scene.get("actors", []))
    props = ", ".join(f"{p['id']} ({p['kind']})" for p in scene.get("props", []))
    return f"{scene['id']}: {scene['setting']['id']} at {scene['setting'].get('time', 'day')}; actors {actors or 'none'}; props {props or 'none'}"


def safe_normalise(raw, row, cast, era, catalog):
    """normalise(), but a scene the model wrote in a shape the clean-up cannot handle is dropped, not fatal.

    The caller then keeps the scene's previous version, or a plain fallback, so one odd scene never costs the
    whole video.
    """
    try:
        sid, narration, duration, hint = row
        if USE_PATTERNS and patterns.is_pattern(raw):
            beat = object_words({**raw, "id": sid}, narration, catalog)
            if (thing := patterns._thing(beat, catalog)) and thing[0]["kind"] == "icon" and not literal_icon(
                    thing[0]["icon"], narration):
                beat.pop("object", None)
            raw = patterns.expand(beat, duration, cast, catalog, hint) or raw
        if hint.get("required"):
            raw = requirements.choreograph(hint, duration)
            requirements.install_landmarks(raw, hint)
        elif USE_PATTERNS:
            story_state(raw, hint, cast, catalog)
            requirements.install_landmarks(raw, hint)
        if USE_PATTERNS and hint.get("planned") and hint.get("setting") and isinstance(raw, dict):
            # The world plan (or the script) chose this line's place; a freeform scene may not move it elsewhere.
            setting = raw.get("setting") if isinstance(raw.get("setting"), dict) else {}
            raw["setting"] = {**setting, "id": hint["setting"]}
        scene = normalise(raw, *row, cast, era, catalog)
        afloat(scene, cast, catalog)
        return scene
    except Exception as error:  # noqa: BLE001 - model output is untrusted; any shape may arrive
        quality.warn(f"Could not clean up scene {row[0]} ({type(error).__name__}: {error}); using available staging")
        return None


# Things a person can stand on at sea, in the order they are used: a cliff the line names before any boat.
FOOTING = ("cliff", "temple-cliff", "rock", "longship", "bridge", "boat")
SKIES = {"sky", "space", "sea-crossing"}
# Weather and landscape belong outdoors: a storm cloud in a bedchamber reads as a mistake, not a mood.
OUTDOOR_PROPS = {"storm-cloud", "bridge", "cliff", "temple-cliff", "longship", "sea-serpent", "kraken"}
INDOOR_PLACES = {"palace", "indian-palace", "plum-royal-hall", "norse-hall", "giant-hall", "home", "lab",
                 "workshop", "classroom", "smoke-hole-lodge", "mountain-forge"}


def indoor_setting(place, setting):
    if recipe := setting.get("recipe"):
        return recipe.get("structure") in {"hall", "palace", "cave"}
    if setting.get("room") in {"garden", "gate"}:
        return False
    return (place in INDOOR_PLACES
            or setting.get("room") in SPECIAL_ROOM_WORDS
            or setting.get("room") in {"bedchamber", "throne", "feast-hall", "treasury", "kitchen", "shrine"})


def indoors(scene, catalog):
    room = scene["setting"].get("room")
    if room:
        return not catalog.get("rooms", {}).get(room, {}).get("outdoor")
    return indoor_setting(scene["setting"]["id"], scene["setting"])


def afloat(scene, cast, catalog):
    """Where there is no floor, people still need footing. In the sky everyone flies. At sea, flyers fly, then people
    stand on a cliff, rock or ship the scene already has ("crouches at the cliff edge"), and only then get a boat.
    Indoors, outdoor things (a storm cloud, a cliff) are dropped."""
    if indoors(scene, catalog):
        dropped = {p["id"] for p in scene["props"] if p.get("kind") in OUTDOOR_PROPS}
        scene["props"] = [p for p in scene["props"] if p["id"] not in dropped]
        scene["timeline"] = [a for a in scene.get("timeline", []) if not ({a.get("who"), a.get("target"), a.get("from")} & dropped)]
        for actor in scene.get("actors", []):
            if actor.get("on") in dropped:
                actor.pop("on")
    if scene["setting"]["id"] in SKIES:
        for actor in scene.get("actors", []):
            if not actor.get("on"):
                actor["pose"] = "fly"
        return
    if scene["setting"].get("recipe") or not catalog["settings"].get(scene["setting"]["id"], {}).get("water"):
        return
    if shore_instead_of_boat(scene, cast, catalog):
        return
    spots = {p["id"]: p["at"] for p in scene["props"] if p.get("kind") in FOOTING}
    for actor in scene.get("actors", []):
        if actor.get("on") in spots:
            actor["at"] = spots[actor["on"]]  # the model put Hanuman "on" the cliff but beside it
    taken = {a.get("on") for a in scene.get("actors", [])}
    footing = sorted((p for p in scene["props"] if p.get("kind") in FOOTING and p["id"] not in taken),
                     key=lambda p: FOOTING.index(p["kind"]))
    for actor in scene.get("actors", []):
        if actor.get("on") or actor.get("pose") == "fly":
            continue
        if patterns.can_fly(cast.get(actor["id"], {})):
            actor["pose"] = "fly"
            continue
        if footing:
            ground = footing.pop(0)
            actor["on"], actor["at"] = ground["id"], ground["at"]  # standing on it means standing where it is
            continue
        boat = f"boat-{actor['id']}"
        if boat not in {p["id"] for p in scene["props"]}:
            scene["props"].append({"id": boat, "kind": "boat", "at": actor["at"] if actor["at"] in SLOTS else "center"})
        actor["on"] = boat

# A leap, flight or crossing of the sea by one figure is drawn from the sky; anything else by the sea is a shore.
SEA_LEAP = re.compile(r"\b(?:leap\w*|jump\w*|fl(?:y|ies|ew|ying|own)|soar\w*|cross\w*|glid\w*)\b", re.I)


def shore_instead_of_boat(scene, cast, catalog):
    """Root cause of boats on shore lines: the water rule gave every figure on a water place a boat, whatever the line
    said. Now a line that names no boat, ship, raft or sailing puts its figures on land instead: the sandy shore, or
    the sea seen from the sky for one figure's leap or flight. Returns True when the place was changed."""
    setting = scene["setting"]
    places = catalog["settings"]
    if (setting.get("image") or setting.get("room") or setting["id"] not in ("sea", "sea-from-above")
            or shotlist.VESSEL_WORDS.search(scene.get("narration", ""))
            or any(p.get("kind") in ("boat", "longship", "canoe") for p in scene.get("props", []))):
        return False
    actors = [a for a in scene.get("actors", []) if not a.get("hidden")]
    leap = len(actors) <= 1 and SEA_LEAP.search(scene.get("narration", ""))
    target = "sea-crossing" if leap and "sea-crossing" in places else "sandy-shore"
    if target not in places:
        return False
    setting["id"] = target
    if target == "sea-crossing":
        for actor in actors:
            if not actor.get("on"):
                actor["pose"], actor["flight"] = "fly", "fast"
    else:
        for actor in actors:
            if isinstance(actor.get("at"), dict) and actor["at"].get("y") == 0.58:
                actor["at"] = {k: v for k, v in actor["at"].items() if k != "y"}
    return True


def stage(settings, system, topic, lines, previous, problems=None, script=None):
    """Ask the model for the scenes of these lines: [(id, narration, duration, hint), ...].

    `script` is every line of the episode, so batches staged at the same time still know the whole story.
    """
    request = {"topic": topic, **({"whole_script": script} if script else {}), "previous_scenes": previous[-3:],
               "lines": [{"id": sid, "narration": text, "duration": duration, **({"hint": hint} if hint else {}),
                          **({"pieces": shotlist.split_line(text)} if hint.get("story") else {})}
                         for sid, text, duration, hint in lines]}
    if problems:
        request["fix_these_problems"] = problems
    result = ask(settings, system, json.dumps(request), 1800 * len(lines) + 1200)
    scenes = result.get("scenes") if isinstance(result, dict) else None
    if not isinstance(scenes, list):
        raise ValueError("Director returned no scenes")
    by_id = {s.get("id"): s for s in scenes if isinstance(s, dict)}
    # Match by id, falling back to order when the model renamed them.
    return [by_id.get(sid) or (scenes[i] if i < len(scenes) and isinstance(scenes[i], dict) else {})
            for i, (sid, *_rest) in enumerate(lines)]


# --- Clean-up -------------------------------------------------------------------------------------------------

def place(value):
    if value in SLOTS:
        return value
    if isinstance(value, dict) and isinstance(value.get("x"), (int, float)) and (
            "y" not in value or isinstance(value["y"], (int, float))):
        return {k: min(1.4, max(-0.4, float(value[k]))) for k in ("x", "y") if k in value}
    return None


def ident(value):
    name = re.sub(r"[^a-z0-9-]", "", str(value or "").lower().replace(" ", "-").replace("_", "-"))
    return name if name and name[0].isalpha() else None


GATE_OPENING = re.compile(r"\b(?:open(?:s|ed|ing)?|part(?:s|ed|ing)?)\s+(?:(?:the|its|their|his|her)\s+)?"
                          r"(?:[\w-]+\s+){0,2}gates?\b"
                          r"|\bgates?\s+(?:swing(?:s|ing)?\s+open|open(?:s|ed|ing)?|parts?|parted)\b", re.I)
GATED_PLACES = {"svarga", "underworld", "hindu-temple"}


def literal_icon(icon, narration):
    noun = re.escape(icon.replace("-", " ").strip())
    return bool(noun and re.search(rf"\b{noun}(?:s|es)?\b", narration, re.I))


DOOR_PROPS = {"door", "locked-door", "gate", "portcullis"}


def scenery_props(scene, catalog):
    setting = scene["setting"]
    place_id = setting["id"]
    description = catalog["settings"].get(place_id, {}).get("description", "")
    built_in = (place_id in GATED_PLACES or setting.get("room") == "gate"
                or re.search(r"\b(?:gates?|gateways?|doors?|doorways?)\b", description, re.I))
    removed = set()
    for prop in scene["props"]:
        pid = prop["id"]
        icon = prop.get("icon", "").lower()
        if prop["kind"] == "icon" and re.fullmatch(rf"{verbs.PLACE_NOUN}s?", icon):
            removed.add(pid)
        elif prop["kind"] in DOOR_PROPS:
            used = any(cue["do"] in {"open", "close"} and cue.get("who", "").split(".")[0] == pid
                       for cue in scene["timeline"])
            if built_in or not (used or re.search(r"\b(?:unlock|lock|open|close|key|barred)\w*\b",
                                                  scene["narration"], re.I)):
                removed.add(pid)
    return removed


def has_front_view(look, catalog):
    """Mirror of hasFrontView in the animator schema: human figures, and the monkey, bear and elephant heads of myth,
    with at most two extra arms. Many heads (Brahma, Ravana) are drawn as a fan of faces behind the main one."""
    options = catalog["rig_options"]
    return (look.get("rig") in options["human_rigs"]
            and look.get("head", "human") in options.get("front_heads", ("human",))
            and look.get("extra_arms", 0) <= 2)


def normalise(raw, sid, narration, duration, hint, cast, era, catalog):
    """A scene the animator can draw, built from whatever the model returned. A story line keeps the model's sentence
    shots (shotlist.py) for the pass that splits it."""
    scene = _normalise(raw, sid, narration, duration, hint, cast, era, catalog)
    if hint.get("story") and isinstance(raw, dict) and raw.get("shots"):
        scene["shots"] = shotlist.clean_shots(raw["shots"])
    return scene


def _normalise(raw, sid, narration, duration, hint, cast, era, catalog):
    raw = raw if isinstance(raw, dict) else {}
    settings = catalog["settings"]
    sequence = hint.get("sequence")
    presence = hint.get("presence")
    subject = hook_subject(narration, cast) if hint.get("hook") or hint.get("story") and sid == "s1" else None
    if hint.get("hook"):
        people = (presence["present"] if presence is not None else
                  [subject] if subject else (sequence or {}).get("cast", ()))
        raw = {
            "actors": [{"id": cid, "at": slot} for cid, slot in zip(
                people, ("center", "left", "right", "center-left", "far-left", "far-right", "center-right"))],
            "props": [],
            "camera": [{"t": 0, "shot": "establishing"}],
        }
    elif sequence and presence is None and narrator_sequence(sequence):
        named = set(verbs.mentions(narration, cast))
        raw = {**raw, "actors": [item for item in raw.get("actors") or []
                                 if isinstance(item, dict) and ident(item.get("id")) in named]}
    setting = raw.get("setting") if isinstance(raw.get("setting"), dict) else {"id": raw.get("setting")}
    if sequence:
        setting = {**{field: hint[field] for field in SEQUENCE_PLACE if field in hint}, "id": hint["setting"]}
    place_id = setting.get("id") if setting.get("id") in settings else None
    if not place_id or era not in settings[place_id]["eras"]:
        place_id = hint.get("setting") if hint.get("setting") in settings else next(
            name for name, spec in settings.items() if era in spec["eras"] and name not in ("plain", "sea", "sky",
                                                                                         "sea-from-above"))
    scene = {"id": sid, "narration": narration, "duration": duration,
             "setting": {"id": place_id,
                         "time": setting.get("time") if setting.get("time") in TIMES else hint.get("time", "day"),
                         "weather": setting.get("weather") if setting.get("weather") in ("calm", "wind", "rain") else "calm"}}
    room = setting.get("room") if sequence or setting.get("room") in catalog.get("rooms", {}) else hint.get("room")
    if recipe := clean_recipe(hint.get("recipe") or setting.get("recipe"), catalog.get("recipe_options", {})):
        scene["setting"]["recipe"] = recipe
    if setting.get("mood", hint.get("mood")) in mood_grades.MOODS:
        scene["setting"]["mood"] = setting.get("mood", hint.get("mood"))
    if isinstance(lights := setting.get("lights", hint.get("lights")), list):
        scene["setting"]["lights"] = [name for name in lights if name in mood_grades.LIGHTS][:4]
    for field in ("light", "haze"):
        value = setting.get(field, hint.get(field))
        if field == "light" and value in ("warm", "cool"):
            scene["setting"]["light"] = value
        elif field == "haze" and type(value) in (int, float):
            scene["setting"]["haze"] = min(0.45, max(0, value))
    if room in catalog.get("rooms", {}) and "recipe" not in scene["setting"]:
        scene["setting"]["room"] = room
        if setting.get("empty", hint.get("empty")):
            scene["setting"]["empty"] = True

    has_gate = (place_id in GATED_PLACES or room == "gate"
                or re.search(r"\bgates?\b", settings[place_id].get("description", ""), re.I))
    gate_opening = has_gate and GATE_OPENING.search(narration)
    absent = (set(cast) - set(presence["present"])) if presence is not None else verbs.offstage(narration, cast)
    offstage_items = {ident(item.get("holding")) for item in raw.get("actors") or []
                      if isinstance(item, dict) and ident(item.get("id")) in absent}
    props, kinds = [], catalog["props"]
    # A monster cast as a creature is its prop, wherever the model put it: Surasa rises from the sea as a serpent.
    beasts = [dict(item, kind=cast[ident(item.get("id"))]["creature"]) for item in raw.get("actors") or []
              if isinstance(item, dict) and "creature" in cast.get(ident(item.get("id")), {})]
    for item in list(raw.get("props") or []) + beasts:
        if not isinstance(item, dict) or not ident(item.get("id")) or ident(item["id"]) in offstage_items \
                or len(props) >= 12 \
                or any(p["id"] == ident(item["id"]) for p in props):
            continue
        prop = {"id": ident(item["id"]), "at": place(item.get("at")) or "center"}
        kind = str(item.get("kind", "")).lower()
        if gate_opening and (kind in {"door", "locked-door", "gate", "portcullis"}
                             or str(item.get("icon", "")).lower() in {"door", "doors", "gate", "gates"}):
            continue
        icon = str(item.get("icon") or kind)
        if kind == "icon" and (hint.get("story") or not item.get("float") or
                               icon.replace(" ", "-") in patterns.NOT_OBJECTS) and not literal_icon(icon, narration):
            continue
        if kind == "icon" or kind not in kinds:
            # Anything the library has no drawing for becomes the closest icon.
            prop.update(kind="icon", icon=str(item.get("icon") or kind or prop["id"]).replace("-", " ")[:40])
            if item.get("float") is True:
                prop["float"] = True
        else:
            prop["kind"] = kind
        if item.get("aura") is True:
            prop["aura"] = True
        if isinstance(item.get("scale"), (int, float)):
            prop["scale"] = min(4, max(0.2, float(item["scale"])))
        if item.get("era") in ERAS:
            prop["era"] = item["era"]
        if item.get("facing") in ("left", "right"):
            prop["facing"] = item["facing"]
        if type(item.get("z")) is int:
            prop["z"] = min(5, max(-5, item["z"]))
        if isinstance(item.get("state"), dict):
            prop["state"] = {str(k): "open" if v == "open" else "closed" for k, v in item["state"].items()}
        if ident(item.get("on")):
            prop["on"] = ident(item["on"])
        props.append(prop)
    prop_ids = {p["id"] for p in props}
    for prop in props:
        if prop.get("on") not in prop_ids or prop.get("on") == prop["id"]:
            prop.pop("on", None)

    down = set(hint.get("down", ())) | absent
    if presence is None:
        down.update(hint.get("departed", ()))
    solo = hint.get("solo")
    if solo is not None and presence is None:
        down.update(cast.keys() - set(solo))
    companions = [*hint.get("party", ()), *hint.get("recovered", ())]
    if subject:
        companions.insert(0, subject)
    wanted = set(presence["present"]) if presence is not None else set(verbs.mentions(narration, cast)) | set(companions)
    wanted = {cid for cid in wanted if cid not in down and "creature" not in cast.get(cid, {})}
    raw_actors = raw.get("actors") or []
    limit = min(verbs.STAGE_CAPACITY, max(verbs.MAX_ACTORS, len(wanted)))
    if wanted:
        staged = {ident(item.get("id")) for item in raw_actors if isinstance(item, dict)}
        reserve = len(wanted - staged)
        if len(staged) + reserve > limit:
            raw_actors = sorted(raw_actors, key=lambda item: not isinstance(item, dict)
                                or ident(item.get("id")) not in wanted)
            raw_actors = raw_actors[:max(0, limit - reserve)]
    if presence is not None:
        supplied = {ident(item.get("id")) for item in raw_actors if isinstance(item, dict)}
        raw_actors = [*raw_actors, *({"id": cid, "at": {"x": (i + 1) / (len(presence["present"]) + 1)}}
                                     for i, cid in enumerate(presence["present"])
                                     if cid not in supplied and cid not in down)]
    actors = []
    for item in raw_actors:
        if not isinstance(item, dict) or ident(item.get("id")) not in cast or len(actors) >= limit \
                or ident(item["id"]) in down or "creature" in cast[ident(item["id"])]:
            continue
        actor = {"id": ident(item["id"]), "at": place(item.get("at")) or "center"}
        if any(a["id"] == actor["id"] for a in actors):
            continue
        if item.get("pose") in catalog["poses"]:
            actor["pose"] = item["pose"]
        if isinstance(item.get("eye_patch"), bool):
            actor["eye_patch"] = item["eye_patch"]
        if item.get("emotion") in catalog["emotions"]:
            actor["emotion"] = item["emotion"]
        if item.get("facing") in ("left", "right"):
            actor["facing"] = item["facing"]
        elif ident(item.get("facing")) in prop_ids | {a["id"] for a in raw.get("actors") or [] if isinstance(a, dict)}:
            actor["facing"] = ident(item["facing"])
        for field in ("on", "holding"):
            if ident(item.get(field)) in prop_ids:
                actor[field] = ident(item[field])
        if isinstance(item.get("scale"), (int, float)):
            actor["scale"] = min(3, max(0.3, float(item["scale"])))
        if cast[actor["id"]].get("giant"):
            # A giant is giant in every shot, whoever staged it: freeform scenes and restages included.
            actor["scale"] = min(2.5, max(actor.get("scale", 0), gods.GIANT_SCALE))
        if type(item.get("z")) is int:
            actor["z"] = min(5, max(-5, item["z"]))
        if item.get("view") in catalog["actor_views"] and \
                (item["view"] != "front" or has_front_view(cast[actor["id"]], catalog)):
            actor["view"] = item["view"]
        actors.append(actor)
    actor_ids = {a["id"] for a in actors}
    for actor in actors:
        if isinstance(actor.get("facing"), str) and actor["facing"] not in {"left", "right"} | actor_ids | prop_ids:
            actor.pop("facing")
        if actor.get("pose") == "fly" and not patterns.can_fly(cast[actor["id"]]):
            actor.pop("pose")

    fallback_icon = None
    # The line's subject must be on screen: fall back to the script planner's icon for it.
    if not hint.get("continue") and not actors and not props and (not wanted or hint.get("icon")):
        props.append({"id": "subject", "kind": "icon", "icon": hint.get("icon") or narration.split()[-1], "at": "center",
                      "scale": 2.2})
        fallback_icon = props[-1]
        prop_ids.add("subject")

    things = actor_ids | prop_ids
    prop_kinds = {p["id"]: p["kind"] for p in props}
    parts = {pid: set(kinds.get(kind, {}).get("parts", [])) for pid, kind in prop_kinds.items()}

    def points_at(kind, value):
        if kind == "actor":
            return ident(value) in actor_ids
        if kind == "prop":
            return ident(value) in prop_ids
        if kind == "thing":
            if not isinstance(value, str):
                return False
            name, _, part = value.partition(".")
            return ident(name) in things and (not part or part in parts.get(name, ()) or
                                               part == "face" and name in actor_ids)
        if kind == "part":
            name, _, part = str(value).partition(".")
            return name in prop_ids and (part in parts[name] if part else "lid" in parts[name])
        if kind == "place":
            return place(value) is not None or ident(value) in things or points_at("thing", value)
        if kind == "emotion":
            return value in catalog["emotions"]
        if kind == "pose":
            return value in catalog["poses"]
        if kind == "view":
            return value in catalog["actor_views"]
        if kind == "effect":
            return value in catalog["effects"]
        return isinstance(value, (int, float))

    timeline = []
    for item in raw.get("timeline") or []:
        if not isinstance(item, dict) or item.get("do") not in ACTIONS or not isinstance(item.get("t"), (int, float)):
            continue
        need = ACTIONS[item["do"]]
        emitter = item.get("from")
        actor_anchor = (item["do"] == "effect" and isinstance(emitter, str)
                        and emitter.split(".")[0] in actor_ids and emitter.endswith((".hand", ".feet")))
        if not all((field == "from" and actor_anchor) or points_at(kind, item.get(field)) for field, kind in need.items()):
            continue
        if item["do"] == "turn-to-view" and item["view"] == "front" \
                and not has_front_view(cast[ident(item["who"])], catalog):
            continue
        action = {"t": round(min(max(0.0, float(item["t"])), duration - 0.3), 2), "do": item["do"]}
        for field, kind in need.items():
            value = item[field]
            action[field] = value if kind in ("emotion", "pose", "view", "effect", "number") or not isinstance(value, str) \
                else (value if "." in value else ident(value))
        if item["do"] != "turn-to-view" and isinstance(item.get("duration"), (int, float)) \
                and 0.1 <= item["duration"] <= 20:
            action["duration"] = float(item["duration"])
        if item["do"] == "grapple":
            if prop_kinds.get(action["who"]) != "kraken" or prop_kinds.get(action["target"]) != "boat":
                continue
            action["duration"] = min(action.get("duration", 3.2), duration - action["t"])
        if item["do"] == "move" and item.get("path") in catalog["paths"]:
            action["path"] = item["path"]
        if item["do"] in ("sit", "put-down") and ident(item.get("on")) in prop_ids:
            action["on"] = ident(item["on"])
        if item["do"] == "effect":
            if action["kind"] == "beam":
                source = str(action["from"]).split(".")[0]
                target = ident(item.get("to"))
                if source not in actor_ids or target not in actor_ids or source == target:
                    continue
                action["to"] = target
            if item.get("radial") is True and action["kind"] == "burst":
                action["radial"] = True
            if isinstance(item.get("amount"), int):
                action["amount"] = min(200, max(1, item["amount"]))
            if re.fullmatch(r"#[0-9a-fA-F]{6}", str(item.get("colour", ""))):
                action["colour"] = item["colour"]
        timeline.append(action)
    timeline.sort(key=lambda a: a["t"])

    camera = []
    for item in raw.get("camera") or []:
        if isinstance(item, dict) and item.get("shot") in SHOTS and isinstance(item.get("t"), (int, float)):
            key = {"t": round(min(max(0.0, float(item["t"])), duration), 2), "shot": item["shot"]}
            if points_at("thing", item.get("on")) or ident(item.get("on")) in things:
                key["on"] = item["on"] if "." in str(item["on"]) else ident(item["on"])
            if isinstance(item.get("frame"), list):
                frame = [ref for ref in item["frame"] if points_at("thing", ref)]
                if frame:
                    key["frame"] = frame[:10]
            if item.get("ease") in ("cut", "travel", "settle", "entrance"):
                key["ease"] = item["ease"]  # "cut" jumps to this key at its time (cut on the action)
            if item.get("angle") == "low":
                key["angle"] = "low"  # looking up at a god or giant
            if key["shot"] == "close" and item.get("portrait") in ("dialogue", "push"):
                key["portrait"] = item["portrait"]
            if isinstance(item.get("shake"), (int, float)) and item["shake"] > 0:
                key["shake"] = round(min(1.0, float(item["shake"])), 2)  # impacts and quakes jolt the frame
            camera.append(key)
    camera.sort(key=lambda k: k["t"])
    if not camera or camera[0]["t"] > 0:
        camera.insert(0, {"t": 0, "shot": "wide"})

    scene.update(actors=actors, props=props, timeline=timeline, camera=camera[:6])
    looks = {ident(a): clean_override(v, catalog["rig_options"])
             for a, v in (raw.get("looks") if isinstance(raw.get("looks"), dict) else {}).items()}
    scene["looks"] = {a: v for a, v in looks.items() if v and a in actor_ids}
    if sequence:
        scene["sequence"] = sequence
        scene["transition_in"] = "continue" if hint.get("continue") else "dissolve"
    elif raw.get("transition_in") in catalog["transitions"] and raw.get("transition_in") != "continue":
        scene["transition_in"] = raw["transition_in"]
    if ident(raw.get("speaker")) in actor_ids:
        scene["speaker"] = ident(raw["speaker"])
    key = raw.get("key")
    if isinstance(key, dict) and isinstance(key.get("t"), (int, float)):
        word = patterns.key_word(key.get("pattern"), narration, key.get("verb"))
        if word:
            # Render time shifts the choreography so this moment lands on the word as it is spoken.
            scene["key"] = {"t": round(min(max(0.0, float(key["t"])), duration - 0.3), 2), "word": word,
                            "pattern": key.get("pattern")}
    retired = hint.get("retired_forms", ())
    story.remove_forms(scene, retired, cast)
    if presence is not None:
        scene["presence"] = presence
        blocking.cast_scene(scene, presence, cast, down | set(retired))
    if hint.get("required"):
        story.remove_objects(scene, scenery_props(scene, catalog))
        if hint.get("story"):
            signs.add(scene, raw.get("sign") or hint.get("sign"), narration, catalog, story=True)
        if sequence:
            effects.stage(scene, narration, cast)
            counters.stage([scene])
            editing.sequence_shot(scene)
        return scene
    active_cast = {cid: look for cid, look in cast.items() if cid not in retired} if retired else cast
    if presence is None:
        verbs.cast_line(scene, narration, active_cast, companions, down, limit=limit)
    added = extras.add(scene, narration, cast, catalog, allow_empty=True)  # and the group, swarm, soul or prop it names
    if fallback_icon in scene["props"] and (len(scene["actors"]) >= 2 or hint.get("story") and scene["actors"]):
        scene["props"].remove(fallback_icon)
        for key in scene["camera"]:
            if key.get("on") == "subject":
                key.pop("on")
            if "subject" in key.get("frame", []):
                key["frame"].remove("subject")
        scene["timeline"][:] = [a for a in scene["timeline"] if "subject" not in a.values()]
    story.remove_forms(scene, retired, cast)  # extras can also put creature forms on the stage
    story.remove_objects(scene, story.form_objects(scene, hint.get("departed", ()), cast))
    story.remove_objects(scene, story.creature_extras(scene, cast))
    if solo is not None and presence is None:
        story.remove_objects(scene, {a["id"] for a in scene["actors"] if a["id"] not in solo})
    story.remove_objects(scene, scenery_props(scene, catalog))
    signs.add(scene, raw.get("sign") or hint.get("sign"), narration, catalog, story=hint.get("story", False))
    if len(scene["actors"]) >= 5:
        start = len(scene["props"])
        patterns._signatures("establish", scene["actors"], scene["props"], cast, catalog)
        for prop in scene["props"][start:]:
            prop["scale"] = 0.8
    casting.close_up_subject(scene, cast)  # no bystander is the subject of a close-up
    scene = tidy(scene, cast, catalog, presence=presence)
    requirements.install_landmarks(scene, hint)
    if gate_opening:
        scene["timeline"].append({"t": round(duration * 0.42, 2), "do": "effect", "kind": "glow",
                                  "from": {"x": 0.5, "y": 0.43}, "amount": 24, "colour": "#ffd27a"})
    else:
        verbs.act_line(scene, narration, hint, catalog)  # the line's own verb, acted on its object
    verbs.pace(scene)  # every walk at a natural pace: no one hurries across the frame
    if not sequence:
        editing.cut(scene, choreographed=isinstance(key, dict) and key.get("pattern") in patterns.ACTION)
    party = (presence["moves"] if presence is not None else
             hint.get("walkers", hint.get("party")) or
             (verbs.mentions(narration, cast) + added if walking_party(narration, cast) else ()))
    members = {a["id"]: a for a in scene["actors"]
               if not a.get("hidden") and not a.get("on") and a.get("pose") != "fly"}
    walkers = [members[cid] for cid in dict.fromkeys(party)
               if cid in members and not patterns.can_fly(cast[cid])]
    if walkers and sequence and (presence is None or len(walkers) > 1):
        patterns.procession(scene, walkers, continued=hint.get("continue", False), held=True)
    elif len(walkers) > 1:
        patterns.procession(scene, walkers)
    falling = list(dict.fromkeys([*hint.get("falling", ()), *(presence["falls"] if presence else ())]))
    for cid in falling:
        if cid not in members:
            continue
        members[cid]["pose"] = "stand"
        if not any(a["do"] == "fall-down" and a.get("who") == cid for a in scene["timeline"]):
            scene["timeline"].append({"t": round(duration * 0.45, 2), "do": "fall-down", "who": cid})
    if sequence:
        falls = {a["who"]: a["t"] for a in scene["timeline"] if a["do"] == "fall-down"}
        for cue in scene["timeline"]:
            if "stride" in cue and cue["who"] in falls:
                duration_before_fall = max(0.05, falls[cue["who"]] - cue["t"])
                if duration_before_fall < cue["duration"]:
                    cue["stride"] *= duration_before_fall / cue["duration"]
                    cue["duration"] = duration_before_fall
    scene["timeline"].sort(key=lambda a: a["t"])
    visible = [a["id"] for a in scene["actors"] if not a.get("hidden")]
    if len(walkers) > 1:  # a procession is held whole
        for key in scene["camera"]:
            key.update(shot="wide", frame=visible)
            key.pop("on", None)
    elif len(visible) >= 5 and scene["camera"]:  # a big group opens wide, then the story camera cuts in
        scene["camera"][0].update(shot="wide", frame=visible)
        scene["camera"][0].pop("on", None)
    hook = hint.get("hook")
    if hook:
        if not hint.get("party"):
            scene["timeline"] = []
        scene.pop("key", None)
        named_props = {p["id"] for p in scene["props"] if literal_icon(p.get("icon", p["kind"]), narration)}
        for actor in scene["actors"]:
            if actor.get("holding") in named_props:
                actor.pop("holding")
        for prop in scene["props"]:
            if prop["id"] in named_props:
                prop.pop("on", None)
                prop["scale"] = max(1, prop.get("scale", 1))
            if spectacle.VEHICLE.search(prop.get("icon", prop["kind"])):
                prop.update(at="right", scale=1)
    spectacle.stage(scene, narration, cast, catalog, hook=bool(hook))
    if hook:
        if DESCRIPTIVE_HOOK.match(narration):
            story.remove_objects(scene, {actor["id"] for actor in scene["actors"] if actor["id"] != subject})
        spectacle.board_named(scene, hook, cast=cast)
        scene["camera"] = [{"t": 0, "shot": "establishing",
                            "frame": [a["id"] for a in scene["actors"]] + [p["id"] for p in scene["props"]]}]
    stage_gathering(scene, cast, hint.get("lead"))
    if hint.get("story"):
        hero.front_views(scene, cast, lambda look: has_front_view(look, catalog), catalog)  # holds if the model forgets
    story.hold_reveal(scene)
    gods.halo(scene, narration, cast)  # a god appearing or blessing stands in a soft halo
    motion.stage(scene, narration, hint, cast)  # a leap, flight, fall, hurl, reach or growth is shown as that pose
    if sequence:
        effects.stage(scene, narration, cast)
        counters.stage([scene])
        editing.sequence_shot(scene)
    return scene


SURFACES = {"pedestal", "table", "chest", "crate", "barrel", "rock", "cart", "well", "bed"}
PEOPLE_FIRST = ("walk-to", "run-to", "talk-to", "give", "reach", "point-at", "pick-up", "carry")


def prop_height(prop, catalog):
    spec = catalog["props"].get(prop["kind"], {})
    return spec.get("height", 80) * prop.get("scale", 1)


def tidy(scene, cast, catalog, *, presence=None):
    """Staging rules inside one scene, applied to whatever the model wrote.

    Things that appear with "show" start hidden; small props sharing a spot with a table, pedestal or chest
    stand on it; whoever gives, puts down, drops or throws something starts out holding it; people and props
    do not stand in the same spot; framing without a subject frames the main character; winged characters
    fly when they move into the air; and moving to a person stops beside them.
    """
    actors = {a["id"]: a for a in scene["actors"]}
    props = {p["id"]: p for p in scene["props"]}
    timeline = scene["timeline"]
    if presence is not None:
        timeline[:] = [cue for cue in timeline if blocking.allowed_motion(scene, cue, presence)]

    # Anything that "shows" up must be hidden until then.
    for action in timeline:
        if action["do"] == "show":
            thing = actors.get(action["who"]) or props.get(action["who"])
            earlier = [a for a in timeline if a.get("who") == action["who"] and a["t"] < action["t"] and a["do"] == "hide"]
            if thing and not earlier and action["t"] > 0.05:
                thing["hidden"] = True

    # Whoever hands over, sets down, drops or throws something must be holding it first.
    held = {a.get("holding") for a in actors.values()}
    for action in timeline:
        if action["do"] in ("pick-up", "carry"):
            held.add(action["target"])
        if action["do"] not in ("give", "put-down", "drop", "throw"):
            continue
        actor = actors[action["who"]]
        gets_it = any(a["do"] in ("pick-up", "carry") and a.get("who") == actor["id"] and a["t"] <= action["t"] for a in timeline) or \
            any(a["do"] == "give" and a.get("to") == actor["id"] and a["t"] < action["t"] for a in timeline)
        if actor.get("holding") or gets_it:
            continue
        candidates = [p for p in scene["props"] if p["id"] not in held and p["kind"] not in SURFACES
                      and p["kind"] != "icon" and prop_height(p, catalog) <= 110]
        if candidates:
            choice = candidates[0]
            actor["holding"] = choice["id"]
            choice.pop("on", None)
            held.add(choice["id"])

    # Small props sharing a ground spot with a surface sit on it.
    for prop in scene["props"]:
        if prop.get("on") or prop["kind"] in SURFACES or not isinstance(prop["at"], str) or prop["id"] in held:
            continue
        surface = next((q for q in scene["props"] if q is not prop and q["kind"] in SURFACES and q["at"] == prop["at"]
                        and not q.get("on") and prop_height(prop, catalog) < prop_height(q, catalog) * 2.5), None)
        if surface:
            prop["on"] = surface["id"]

    # Nobody shares a ground spot: move people (then props) to the nearest free spot.
    taken = {}
    for prop in scene["props"]:
        if isinstance(prop["at"], str) and not prop.get("on") and prop["id"] not in held:
            if prop["at"] in taken:
                prop["at"] = nearest_free(prop["at"], taken)
            taken[prop["at"]] = prop["id"]
    for actor in scene["actors"]:
        if isinstance(actor["at"], str) and not actor.get("on"):
            if actor["at"] in taken:
                actor["at"] = nearest_free(actor["at"], taken)
            taken[actor["at"]] = actor["id"]

    group = [a for a in actors.values() if not a.get("on") and not a.get("hidden")
             and a.get("pose") != "fly" and (isinstance(a["at"], str) or "y" not in a["at"])]
    if len(group) >= 5 and not all(isinstance(a["at"], dict) for a in group):
        group.sort(key=lambda a: verbs._x(a["at"]))
        for i, actor in enumerate(group):
            actor["at"] = {"x": round(0.09 + 0.82 * i / (len(group) - 1), 4)}

    # Medium and close shots need a subject: the character who does the most.
    busy = sorted(actors, key=lambda name: -sum(a.get("who") == name for a in timeline))
    for key in scene["camera"]:
        if key["shot"] in ("medium", "close", "insert") and "on" not in key and busy:
            key["on"] = busy[0]

    # The camera cannot centre a medium or close shot on someone at the very edge of the set without running
    # past the painted backdrop, so a framed character who is still standing there steps one slot inward.
    inward = {"far-left": "left", "far-right": "right"}
    used = {thing["at"] for thing in [*actors.values(), *(p for p in props.values() if not p.get("on"))]
            if isinstance(thing.get("at"), str)}
    for key in scene["camera"]:
        actor = actors.get(key.get("on"))
        if key["shot"] in ("medium", "close", "insert") and actor and isinstance(actor.get("at"), str) \
                and actor["at"] in inward:
            walked = any(a.get("who") == actor["id"] and a["do"] in ("walk-to", "run-to", "climb", "move")
                         and a["t"] < key["t"] for a in timeline)
            if not walked and inward[actor["at"]] not in used:
                used.add(inward[actor["at"]])
                actor["at"] = inward[actor["at"]]

    # Winged characters fly into the air; moving to a person stops beside them.
    extra = []
    for action in timeline:
        if action["do"] != "move" or action["who"] not in actors:
            continue
        mover = actors[action["who"]]
        winged = patterns.can_fly(cast.get(mover["id"], {}))
        target = action["to"]
        if isinstance(target, str) and target in actors:
            other = actors[target]
            if winged:
                x = SLOT_X.get(other["at"], 0.5) if isinstance(other["at"], str) else other["at"]["x"]
                side = -0.1 if (SLOT_X.get(mover["at"], 0.5) if isinstance(mover["at"], str) else mover["at"]["x"]) < x else 0.1
                action["to"] = {"x": round(min(0.95, max(0.05, x + side)), 3), "y": 0.42}
            else:
                action.update(do="walk-to", target=target)
                action.pop("to", None)
                action.pop("path", None)
                continue
        if winged and isinstance(action.get("to"), dict) and action["to"].get("y", 1) < 0.8 and mover.get("pose") != "fly":
            if not any(a["do"] == "pose" and a.get("who") == mover["id"] and a.get("pose") == "fly" for a in timeline):
                extra.append({"t": action["t"], "do": "pose", "who": mover["id"], "pose": "fly"})
    timeline.extend(extra)
    timeline.sort(key=lambda a: a["t"])
    return scene


def nearest_free(slot, taken):
    index = SLOTS.index(slot)
    for step in range(1, len(SLOTS)):
        for candidate in (index + step, index - step):
            if 0 <= candidate < len(SLOTS) and SLOTS[candidate] not in taken:
                return SLOTS[candidate]
    return slot


# --- Episode-wide rules ---------------------------------------------------------------------------------------

GATHERING = re.compile(r"\b(?:embrac(?:e[sd]?|ing)|hugs?|hugged|meets?|met|reunit(?:e[sd]?|ing))\b", re.I)


def required_names(line, cast, down=()):
    """Resolve named participants while keeping fallen marchers out of ongoing travel."""
    return [cid for cid in verbs.mentions(line, cast) if cid not in down]


def stage_gathering(scene, cast, lead=None):
    line = scene["narration"]
    cue = GATHERING.search(line)
    if not cue or verbs.hypothetical(line, cue.start()):
        return
    actors = {a["id"]: a for a in scene["actors"] if not a.get("hidden") and not a.get("on")}
    start = re.split(r"[.!?;]", line[:cue.start()])[-1]
    end = re.split(r"[.!?;]", line[cue.end():])[0]
    subjects = [cid for cid in verbs.mentions(start, cast) if cid in actors]
    lead = subjects[-1] if subjects else lead
    others = [cid for cid in verbs.mentions(end, cast) if cid in actors and cid != lead]
    if not others and re.match(r"\s+(?:them|him|her)\b", end, re.I):
        others = [cid for cid in subjects if cid != lead]
        if subjects and verbs.find_verbs(start):
            lead, *others = subjects
    if lead not in actors or not others:
        return
    names = [lead, *others]
    target = others[0]
    running = any(action == "run" for action, _, _ in verbs.find_verbs(line[:cue.start()]))
    length = scene["duration"]
    travel = min(1.8, length * 0.38)
    start = round(length * 0.12, 2)
    arrival = round(start + travel, 2)
    scene["timeline"] = [a for a in scene["timeline"] if not (
        (a.get("who") in names and a["do"] in {"move", "walk-to", "run-to"} or a["do"] == "embrace"))]
    actors[lead].update(at={"x": 0.22}, facing=target)
    for index, cid in enumerate(others):
        actors[cid].update(at={"x": round(0.52 + index * min(0.075, 0.34 / len(others)), 3)}, facing=lead)
        if actors[cid].get("pose") in {"lie", "kneel", "sit", "sit-ground"}:
            actors[cid]["pose"] = "stand"
    scene["timeline"].append({"t": start, "do": "run-to" if running else "walk-to",
                              "who": lead, "target": target, "duration": travel})
    if cue[0].lower().startswith(("embrac", "hug")) or re.search(r"\b(?:embrac\w*|hug\w*)\b", line[cue.end():], re.I):
        scene["timeline"].extend({"t": arrival, "do": "embrace", "who": cid,
                                  "duration": min(2, round(length - arrival, 2))} for cid in names)
    scene["timeline"].sort(key=lambda a: a["t"])
    scene["camera"] = [{"t": 0, "shot": "wide", "frame": names}]


def copy_ridden_vehicle(scene, vehicle):
    prop = copy.deepcopy(vehicle)
    used = {item["id"] for item in scene["actors"] + scene["props"]}
    if prop["id"] in used:
        prop["id"] = next(f"{prop['kind']}-{n}" for n in range(1, len(used) + 2)
                          if f"{prop['kind']}-{n}" not in used)
    scene["props"].append(prop)
    return prop


def scene_ensemble_rows(scenes, cast):
    rows = [(scene["id"], scene.get("narration", ""), scene.get("duration", 1),
             {"sequence": scene.get("sequence", {}), "setting": scene.get("setting", {}).get("id"),
              "room": scene.get("setting", {}).get("room"),
              **({"presence": scene["presence"]} if "presence" in scene else {})},
             scene.get("graphic") or scene.get("card") or scene.get("replay")) for scene in scenes]
    return ensemble_rows(rows, cast)


def staging_preflight(scenes, cast, *, rows=None, repair=False):
    """Check story facts in order, optionally applying the same deterministic corrections."""
    rows = rows or {}
    script = [(s["id"], s.get("narration", ""), s.get("duration", 1), {}, s.get("graphic")) for s in scenes]
    exclusions = story.form_exclusions(script, copy.deepcopy(cast))
    planned = {row[0]: row[3] for row in scene_ensemble_rows(scenes, cast)}
    tradition = myth_tradition("", cast, " ".join(row[1] for row in script))
    catalog = manifest() if tradition in HALLS else None
    problems, rides, grounded = [], {}, set()
    previous = None
    scene_group = split_group = None
    for original in scenes:
        if any(original.get(key) for key in ("graphic", "card", "replay")):
            previous = None
            rides.clear()
            grounded.clear()
            continue
        scene = original if repair else copy.deepcopy(original)
        sid, line = scene["id"], scene.get("narration", "")
        group = scene.get("sequence", {}).get("id")
        if group != scene_group:
            scene_group, split_group = group, None
        if split_group:
            scene["sequence"] = {**scene["sequence"], "id": split_group}
            scene["sequence"].pop("headline", None)
            scene["sequence"].pop("subline", None)
            scene["sequence"].pop("headline_at", None)
        scene.setdefault("narration", line)
        for key in ("actors", "props", "timeline", "camera"):
            scene.setdefault(key, [])
        hint = planned[sid]
        if sid in rows:
            row_hint = rows[sid][3]
            hint = {**row_hint, **hint}
            if row_hint.get("presence") is not None:
                hint["down"] = row_hint.get("down", hint["down"])
                hint["falling"] = row_hint.get("falling", hint["falling"])
        if catalog and "setting" in scene:
            setting = scene["setting"]
            place = setting["id"]
            cue = location_cue(line)
            inside = indoor_setting(place, setting)
            courtyard = re.search(r"\bcourtyards?\b", line, re.I)
            fits_courtyard = (setting.get("recipe") or {}).get("structure") == "courtyard"
            if (cue == "indoor" and not (fits_courtyard if courtyard else inside) or cue == "outdoor" and inside
                    or place in COASTAL and not WATER_CUE.search(line)):
                problems.append((sid, f"scene {sid}: narrated location disagrees with {place}"))
                corrected = story_place({**setting, "setting": place}, line, {},
                                        {"setting": previous["setting"]["id"]} if previous else {},
                                        tradition, catalog["settings"], catalog.get("rooms", {}))
                scene["setting"] = {key: value for key, value in corrected.items() if key != "setting"}
                scene["setting"]["id"] = corrected["setting"]
                if scene["setting"] != setting:
                    story.remove_objects(scene, {p["id"] for p in scene["props"] if p["kind"] in FOOTING})
                    for actor in scene["actors"]:
                        if isinstance(actor.get("at"), dict):
                            actor["at"].pop("y", None)
                    scene["transition_in"] = "dissolve"
                    if group:
                        split_group = f"{group}-{sid}-location"
                        scene["sequence"] = {**scene["sequence"], "id": split_group}
        same_place = previous and all(previous["setting"].get(k) == scene["setting"].get(k)
                                      for k in ("id", "room", "recipe"))
        retired = set(exclusions.get(sid, ())) | set(hint.get("retired_forms", ()))
        before = {a["id"]: a for a in scene["actors"]}
        # Keep the standalone checker on the same world plan used during staging.
        if "presence" not in hint and "presence" in scene:
            hint["presence"] = scene["presence"]
        # Hidden reveal targets become visible when the transformation plays.
        revealed = {a["target"] for a in scene["timeline"] if a["do"] == "reveal"}
        present = {cid for cid, actor in before.items() if not actor.get("hidden")} | revealed
        down = set(hint.get("down", ()))
        presence = hint.get("presence")
        indirect = set(cast) - set(presence["present"]) if presence is not None else verbs.offstage(line, cast)
        absent = set(indirect)
        if presence is None:
            absent.update(hint.get("departed", ()))
        solo = hint.get("solo")
        if solo is not None and presence is None:
            absent.update(cast.keys() - set(solo))
        for cid in sorted(down & before.keys()):
            actor = before[cid]
            cues = [cue for cue in scene["timeline"] if cue.get("who") == cid]
            settled = previous and (
                any(a["id"] == cid and a.get("pose") == "lie" for a in previous["actors"])
                or any(cue["do"] == "fall-down" and cue.get("who") == cid for cue in previous["timeline"]))
            carried = settled and same_place and scene.get("transition_in") == "continue"
            if cues or not carried:
                problems.append((sid, f"scene {sid}: fallen character {cid} is staged upright or active"))
            if carried and cid not in absent:
                actor["pose"] = "lie"
                actor.pop("on", None)
                scene["timeline"] = [cue for cue in scene["timeline"] if cue.get("who") != cid]
            else:
                absent.add(cid)
        offstage = before.keys() & indirect
        problems.extend((sid, f"scene {sid}: offstage character {cid} is present") for cid in sorted(offstage))
        held = {before[cid].get("holding") for cid in offstage} - {None}
        story.remove_objects(scene, story.form_objects(scene, absent, cast) | held)
        if presence is None and previous and solo is None and previous["setting"]["id"] == scene["setting"]["id"]:
            # A rule about the species can still be spoken in front of an established companion.
            categories = {kind for plural, (_, kind) in extras.ANIMALS.items()
                          if (match := re.search(rf"\b{plural}\b", line, re.I)) and extras.category_mention(line, match)}
            for actor in previous["actors"]:
                cid = actor["id"]
                if (story.creature_kind(cast.get(cid, {})) in categories
                        and cid not in absent and cid not in down and cid not in retired
                        and not re.search(r"-\d+$", cid) and cid not in before
                        and len(scene["actors"]) < verbs.STAGE_CAPACITY):
                    carried = {key: value for key, value in actor.items() if key not in ("on", "holding", "facing")}
                    scene["actors"].append(carried)
        duplicates = story.creature_extras(scene, cast)
        problems.extend((sid, f"scene {sid}: duplicate cast creature {cid}") for cid in sorted(duplicates))
        story.remove_objects(scene, duplicates)
        named = [cid for cid in required_names(line, cast, down | absent) if cid not in retired]
        if group and group.startswith("opening-hook") and (subject := hook_subject(line, cast)):
            named.insert(0, subject)
        companions = [cid for cid in [*hint["party"], *hint["recovered"]]
                      if cid not in retired and cid not in absent]
        named = list(dict.fromkeys([*named, *companions]))
        missing = [cid for cid in named if cid not in present and cid not in {p["id"] for p in scene["props"]}] \
            if presence is None else []
        problems.extend((sid, f"scene {sid}: named character {cid} is missing") for cid in missing)
        before_forms = story.form_objects(scene, retired, cast)
        story.remove_forms(scene, retired, cast)
        existing = {a["id"] for a in scene["actors"] + scene["props"]}
        problems.extend((sid, f"scene {sid}: retired form {cid} is present") for cid in sorted(before_forms - existing))
        if missing:
            for actor in scene["actors"]:
                if actor["id"] in missing:
                    actor.pop("hidden", None)
            missing_cast = {cid: cast[cid] for cid in missing if cid not in existing}
            for cid, look in missing_cast.items():
                if kind := look.get("creature"):
                    scene["props"].append({"id": cid, "kind": kind, "at": "right"})
            needed = len([cid for cid, look in missing_cast.items() if not look.get("creature")])
            if len(scene["actors"]) + needed > verbs.STAGE_CAPACITY:
                discard = [a["id"] for a in reversed(scene["actors"]) if a["id"] not in named and a["id"] not in revealed]
                story.remove_forms(scene, discard[:len(scene["actors"]) + needed - verbs.STAGE_CAPACITY], cast)
            verbs.cast_line(scene, "", missing_cast, missing, limit=verbs.STAGE_CAPACITY)
            if set(missing).intersection(hint["party"]):
                visible = [actor["id"] for actor in scene["actors"] if not actor.get("hidden")]
                scene["camera"] = [{"t": 0, "shot": "establishing", "frame": visible}]
        face_reaction = FACE_CRUMPLES.search(line)
        if hint["afterlife"] or face_reaction:
            false_falls = {a["id"] for a in scene["actors"]} - set(hint["falling"]) - down
            if face_reaction:
                false_falls.intersection_update({hint["lead"], *verbs.mentions(line[:face_reaction.start()], cast)})
                kept = [cue for cue in scene["timeline"] if not (
                    cue.get("who") in false_falls and cue["do"] == "fall-down")]
                if len(kept) != len(scene["timeline"]):
                    problems.append((sid, f"scene {sid}: facial reaction is staged as a fall"))
                    scene["timeline"] = kept
            for actor in scene["actors"]:
                if actor["id"] in false_falls and actor.get("pose") == "lie":
                    problems.append((sid, f"scene {sid}: {actor['id']} has a stale prone pose"))
                    actor["pose"] = "stand"
        falling = set(hint["falling"]) | (set(presence["falls"]) if presence is not None else set())
        for actor in scene["actors"]:
            cid = actor["id"]
            if cid in falling and not actor.get("hidden"):
                if actor.get("pose", "stand") != "stand" or actor.get("on"):
                    problems.append((sid, f"scene {sid}: {cid} must start the fall standing"))
                    actor["pose"] = "stand"
                    actor.pop("on", None)
                if not any(cue["do"] in {"fall-down", "knock-back"} and cue.get("who") == cid
                           for cue in scene["timeline"]):
                    problems.append((sid, f"scene {sid}: missing fall for {cid}"))
                    scene["timeline"].append({"t": round(scene["duration"] * 0.45, 2),
                                              "do": "fall-down", "who": cid})
            if cid in hint["recovered"] and not actor.get("on"):
                if actor.get("pose") == "lie":
                    problems.append((sid, f"scene {sid}: revived character {cid} is prone"))
                actor["pose"] = "stand"
        if missing or hint["recovered"] or face_reaction:
            stage_gathering(scene, cast, hint.get("lead"))
        if previous and scene.get("transition_in") == "continue":
            fallen_before = {a["id"] for a in previous["actors"] if a.get("pose") == "lie"
                             and a["id"] not in previous.get("resting_postures", {})}
            fallen_before.update(cue["who"] for cue in previous["timeline"] if cue["do"] == "fall-down")
            for cid in fallen_before.intersection(named) - down:
                if not any(cue["do"] == "stand-up" and cue.get("who") == cid for cue in scene["timeline"]):
                    scene["timeline"].insert(0, {"t": 0, "do": "stand-up", "who": cid})
        same_sequence = previous and scene.get("sequence") and (
            previous.get("sequence", {}).get("id") == scene["sequence"]["id"])
        if scene["setting"]["id"] in INDOOR_PLACES and not any(spectacle.vehicle_mentions(line)):
            rides.clear()
            story.remove_objects(scene, {p["id"] for p in scene["props"] if p["kind"] in spectacle.CRAFT})
        if not (same_place or same_sequence):
            # A sky vehicle can follow its operator to another location. Passengers
            # exit at the destination, unless their next shot explicitly boards them.
            rides = {cid: (vehicle, pose) for cid, (vehicle, pose) in rides.items()
                     if vehicle["kind"] == "celestial-chariot" and pose == "stand"}
        seats = {a["id"]: a.get("on") for a in scene["actors"]}
        props = {p["id"]: p for p in scene["props"]}
        if not (same_place or same_sequence):
            grounded.clear()
        for actor in scene["actors"]:
            prop = props.get(actor.get("on"))
            if actor["id"] in grounded and prop and prop["kind"] in spectacle.CRAFT:
                spectacle.unseat(actor, prop)
        for mention in spectacle.vehicle_mentions(line):
            word = mention[0].lower().rstrip("s")
            if not any(spectacle.matches_vehicle(p["kind"], word) for p in props.values()):
                problems.append((sid, f"scene {sid}: missing vehicle prop for {word}"))
                vehicle = next((p for p, _ in rides.values() if spectacle.matches_vehicle(p["kind"], word)), None)
                if vehicle:
                    prop = copy_ridden_vehicle(scene, vehicle)
                    props[prop["id"]] = prop
        if spectacle.ensure_vehicles(scene, line):
            for prop in scene["props"]:
                if prop["kind"] == "celestial-chariot" and prop["id"] not in props:
                    spectacle.stage_chariot(scene, prop, line)
        props = {p["id"]: p for p in scene["props"]}
        blocked = spectacle.board_named(scene, cast=cast)
        grounded.update(blocked)
        for cid in blocked:
            rides.pop(cid, None)
        if blocked and spectacle.ARRIVAL.search(line):
            for cue in scene["timeline"]:
                if cue["do"] == "ascend" and (prop := props.get(cue.get("who"))) and prop["kind"] in spectacle.CRAFT:
                    prop["at"], cue["to"] = cue["to"], prop["at"]
                    cue["do"] = "descend"
        for actor in scene["actors"]:
            cid = actor["id"]
            if spectacle.disembarks(actor, line):
                rides.pop(cid, None)
                if cid in before and seats.get(cid) and actor.get("scale", 1) <= 0.65:
                    actor.pop("scale", None)
                continue
            if cid in grounded and seats.get(cid) in props and not actor.get("on"):
                problems.append((sid, f"scene {sid}: passenger {cid} has not boarded"))
            if cid in grounded and actor.get("on") and cid not in blocked:
                grounded.discard(cid)
            if cid in rides and not actor.get("on"):
                vehicle, pose = rides[cid]
                prop = props.get(vehicle["id"])
                if prop is None or prop["kind"] != vehicle["kind"]:
                    matches = [p for p in props.values() if p["kind"] == vehicle["kind"]]
                    prop = matches[0] if len(matches) == 1 else None
                if prop is None:
                    prop = copy_ridden_vehicle(scene, vehicle)
                    props[prop["id"]] = prop
                spectacle.seat(scene, actor, prop, pose)
            on = actor.get("on")
            if on in props and props[on]["kind"] in spectacle.CRAFT:
                if cid in before and seats.get(cid) != on:
                    problems.append((sid, f"scene {sid}: rider {cid} is on foot beside {on}"))
                vehicle = copy.deepcopy(props[on])
                if cid in rides and rides[cid][0]["id"] == on and scene.get("transition_in") == "continue":
                    vehicle["at"] = rides[cid][0]["at"]
                for cue in scene["timeline"]:
                    if cue.get("who") == on and cue["do"] in {"descend", "ascend", "move"} and isinstance(cue.get("to"), dict):
                        vehicle["at"] = cue["to"]
                rides[cid] = vehicle, actor.get("pose", "stand")
        spectacle.free_vehicles(scene)
        story.hold_reveal(scene)
        scene["timeline"].sort(key=lambda cue: cue["t"])
        if previous and scene.get("transition_in") == "continue" and presence is None:
            previous_seats = {a["id"]: a.get("on") for a in previous["actors"]}
            craft = {p["id"] for s in (scene, previous) for p in s["props"] if p["kind"] in spectacle.CRAFT}
            if any(a["id"] in previous_seats and previous_seats[a["id"]] != a.get("on")
                   and ({previous_seats[a["id"]], a.get("on")} & craft) for a in scene["actors"]):
                problems.append((sid, f"scene {sid}: continued shot carries a stale vehicle attachment"))
                scene["transition_in"] = "dissolve"
                if group:
                    split_group = f"{group}-{sid}"
                    scene["sequence"] = {**scene["sequence"], "id": split_group}
                    scene["sequence"].pop("headline", None)
                    scene["sequence"].pop("subline", None)
                    scene["sequence"].pop("headline_at", None)
        if scene.get("sequence", {}).get("id", "").startswith("opening-hook"):
            rides.clear()
        previous = scene
    problems.extend(blocking.preflight(scenes, rows, cast, repair))
    tradition = myth_tradition("", cast, " ".join(s.get("narration", "") for s in scenes),
                               " ".join(s.get("setting", {}).get("id", "") for s in scenes))
    prior, category, last_setting = {}, None, None
    for original in scenes:
        if any(original.get(key) for key in ("graphic", "card", "replay")):
            prior, category, last_setting = {}, None, None
            continue
        scene = original if repair else copy.deepcopy(original)
        sid = scene["id"]
        hint = rows.get(sid, (None, None, None, {}))[3]
        if not hint.get("presence") and scene.get("presence") is not None:
            hint = {**hint, "presence": scene["presence"]}
        setting = scene["setting"]
        continued = scene.get("transition_in") == "continue"
        same_place = last_setting == setting["id"]
        previous_category = category if continued or same_place and category in {"feast", "sage"} else None
        category = posture.context(scene, previous_category)
        _, movers, _, _ = blocking.action_subjects(scene["narration"], cast)
        hint = {**hint, "posture_movers": movers}
        prior, issue = posture.stage(
            scene, cast, hint, prior if continued else {}, category,
            indoor_setting(setting["id"], setting), tradition, repair=repair,
            same_context=category == previous_category, travel=blocking.travel_words(scene["narration"]),
        )
        if issue:
            problems.append((sid, f"scene {sid}: {issue}"))
        last_setting = setting["id"]
    return problems


# Furniture a line stages only to put one thing on (the garland on its table). Once the thing is lifted, the next
# line of the sequence has no use for it, so it is not carried unless the new line's own staging refers to it.
STAGING_FURNITURE = {"table", "stool", "bench", "pedestal", "shelf"}


def references(scene):
    """Every id a scene's actors, props, cues and camera name."""
    names = set()

    def add(ref):
        if isinstance(ref, str):
            names.add(ref.split(".")[0])

    for item in scene.get("actors", []) + scene.get("props", []):
        for field in ("on", "holding", "facing", "lap", "seat"):
            add(item.get(field))
    for cue in scene.get("timeline", []):
        for field in ("who", "target", "to", "from", "on", "over"):
            add(cue.get(field))
    for key in scene.get("camera", []):
        add(key.get("on"))
        for ref in key.get("frame", ()):
            add(ref)
    return names


def continue_scene(scene, previous, hint):
    """Keep the established set available to the next line's cues."""
    retired = set(hint.get("retired_forms", ())) | set(hint.get("departed", ()))
    presence = hint.get("presence")
    if presence is not None:
        retired.update(item["id"] for item in previous["actors"] + previous["props"]
                       if item["id"] in hint.get("cast_ids", ()) and item["id"] not in presence["present"])
        retired.update(c["who"] for c in previous["timeline"]
                       if c["do"] == "hide" and c["who"] not in presence["present"])
    actors, props = ({item["id"]: item for item in scene[key]} for key in ("actors", "props"))
    refs = {a.get(field) for a in previous["actors"] for field in ("on", "holding")}
    refs.update(a.get("target") for a in previous["timeline"] if a["do"] in ("pick-up", "carry"))
    for prop in previous["props"]:
        pid = prop["id"]
        if pid in props or pid in retired or len(scene["props"]) >= 30:
            continue
        if pid not in refs and (prop.get("text") or prop["kind"] == "icon"):
            continue
        if prop["kind"] in STAGING_FURNITURE and pid not in refs and pid not in references(scene):
            continue
        scene["props"].append(copy.deepcopy(prop))
        props[pid] = scene["props"][-1]
    for actor in previous["actors"]:
        cid = actor["id"]
        if cid in retired or (presence is not None and cid not in presence["present"]):
            continue
        if cid in actors and presence is None:
            actors[cid]["at"] = actor["at"]
        elif cid in actors:
            continue
        elif len(scene["actors"]) < 10:
            kept = {**actor}
            for field in ("on", "holding"):
                if field in kept and kept[field] not in props:
                    kept.pop(field)
            scene["actors"].append(kept)
            actors[cid] = kept
            looks = hint.get("looks", {}) if hint else previous.get("looks", {})
            if cid in looks:
                scene.setdefault("looks", {}).setdefault(cid, looks[cid])
    for prop in scene["props"]:
        if prop.get("on") and prop["on"] not in props:
            prop.pop("on")
    for actor in scene["actors"]:
        if actor.get("facing") not in (None, "left", "right") and actor["facing"] not in actors.keys() | props.keys():
            actor.pop("facing")


def apply_rules(scenes, rows=None, cast=None):
    """Staging rules that span scenes: continuity of held props and open lids, and establishing shots."""
    signs.thin(scenes)  # words in the picture stay rare: one scene in three at most
    holder, opened = {}, set()
    previous = last_staged = None
    cutaway_used = False
    processions = {s.get("sequence", {}).get("id") for s in scenes if editing.procession(s)}
    anchors, locations = {}, {}
    original_group = route_group = None
    rows = rows or {}
    catalog = manifest()
    places = catalog["settings"]
    tradition = myth_tradition("", cast or {}, " ".join(scene.get("narration", "") for scene in scenes),
                               " ".join(scene.get("setting", {}).get("id", "") for scene in scenes))
    hours = ("dawn", "day", "dusk", "night")
    for scene in scenes:
        if scene.get("graphic") or scene.get("card") or scene.get("replay"):
            previous = original_group = route_group = None
            continue
        sequence = scene.get("sequence")
        line = scene.get("narration", "")
        travel = travel_cue(line)
        setting = scene["setting"]
        group = (sequence or {}).get("id")
        root = sequence_root(group)
        prior_group = (previous or {}).get("sequence", {}).get("id")
        if group != original_group:
            original_group, route_group = group, None
        inherited = None
        if travel and indoor_setting(setting["id"], setting):
            setting = {"id": travel_setting(travel, tradition, places),
                       **{key: setting[key] for key in ("time", "weather") if key in setting}}
        elif not travel and not moves_place(line):
            if group and group != root:
                inherited = locations.get(root)
            if inherited is None and previous and event_continues(group, prior_group, line):
                inherited = previous["setting"]
        if inherited:
            setting = copy.deepcopy(inherited)
        changed_place = setting != scene["setting"]
        scene["setting"] = setting
        if sequence:
            if changed_place:
                sequence.pop("anchor", None)
            if travel and previous and prior_group == (route_group or group) and setting != previous["setting"]:
                route_group = f"{group}-{scene['id']}"
            if route_group:
                sequence = scene["sequence"] = {**sequence, "id": route_group}
                for key in ("anchor", "headline", "headline_at", "subline"):
                    sequence.pop(key, None)
            continued = previous and prior_group == sequence["id"]
            scene["transition_in"] = "continue" if continued else "dissolve"
            if continued:
                scene["setting"] = copy.deepcopy(previous["setting"])
                row = rows.get(scene["id"])
                if not narrator_sequence(sequence):
                    continue_scene(scene, previous, {**row[3], "cast_ids": cast or {}} if row else {})
            else:
                cutaway_used = False
                anchor = sequence.get("anchor")
                if anchor == sequence["id"]:
                    anchors[anchor] = scene
                elif anchor in anchors:
                    opening = anchors[anchor]
                    scene["setting"] = copy.deepcopy(opening["setting"])
                    for key in ("actors", "props"):
                        places = {item["id"]: item["at"] for item in opening[key]}
                        for item in scene[key]:
                            if item["id"] in places:
                                item["at"] = copy.deepcopy(places[item["id"]])
            if cast is not None and not (rows.get(scene["id"]) and rows[scene["id"]][3].get("presence") is not None):
                offstage = verbs.offstage(scene["narration"], cast)
                held = {actor["holding"] for actor in scene["actors"]
                        if actor["id"] in offstage and actor.get("holding")}
                story.remove_objects(scene, offstage | held)
            chaptered = rows.get(scene["id"], (None, None, None, {}))[3].get("chaptered")
            cutaway_used = editing.sequence_shot(
                scene, allow_cutaway=not chaptered and not cutaway_used and sequence["id"] not in processions
            ) or cutaway_used
        if root:
            locations[root] = scene["setting"]
        actors = {a["id"]: a for a in scene["actors"]}
        props = {p["id"]: p for p in scene["props"]}
        same_place = previous is not None and (previous["setting"]["id"], previous["setting"].get("room")) == (
            scene["setting"]["id"], scene["setting"].get("room"))
        # In one place the clock only runs forward, even across a graphic: day, dusk, then day again reads as a
        # lighting glitch. A new place may start a new day.
        if not sequence and last_staged and last_staged["setting"]["id"] == scene["setting"]["id"]:
            before, now = (s["setting"].get("time", "day") for s in (last_staged, scene))
            if before in hours and now in hours and hours.index(now) < hours.index(before):
                scene["setting"]["time"] = before
        last_staged = scene
        # Whoever held a prop at the end of the last scene still holds it, if both are here.
        for prop_id, actor_id in holder.items():
            if same_place and prop_id in props and actor_id in actors and not any(
                    a.get("holding") == prop_id for a in actors.values()):
                if "holding" not in actors[actor_id] and "on" not in props[prop_id]:
                    actors[actor_id]["holding"] = prop_id
        # A lid opened earlier stays open.
        for key in opened:
            prop_id, part = key.split(".")
            if same_place and prop_id in props and part not in props[prop_id].get("state", {}):
                props[prop_id].setdefault("state", {})[part] = "open"
        holder = {p: a["id"] for a in actors.values() for p in [a.get("holding")] if p}
        for action in scene["timeline"]:
            if action["do"] in ("pick-up", "carry"):
                holder[action["target"]] = action["who"]
            elif action["do"] == "give":
                for prop_id, actor_id in list(holder.items()):
                    if actor_id == action["who"]:
                        holder[prop_id] = action["to"]
            elif action["do"] in ("drop", "drop-into", "put-down", "throw"):
                holder = {p: a for p, a in holder.items() if a != action["who"]}
            elif action["do"] == "open":
                name, _, part = action["who"].partition(".")
                opened.add(f"{name}.{part or 'lid'}")
            elif action["do"] == "close":
                name, _, part = action["who"].partition(".")
                opened.discard(f"{name}.{part or 'lid'}")
        if not same_place:
            opened = {k for k in opened if k.split(".")[0] in props}
            if not sequence:
                editing.establish(scene)
        elif not sequence and not scene["timeline"] and scene["camera"][0]["shot"] in ("wide", "establishing") \
                and not scene["camera"][0].get("frame"):
            scene["camera"][0]["shot"] = "medium"
        if not sequence and not scene["timeline"] and len(scene["camera"]) == 1:
            subject = next((a["id"] for a in actors.values() if not a.get("hidden")), None) or next(iter(props), None)
            if subject:
                scene["camera"].append({"t": round(scene["duration"] * 0.6, 2), "shot": "medium", "on": subject})
        editing.departure_shot(scene)
        previous = scene
    falls = {sid: hint["falling"] for sid, _, _, hint, _ in scene_ensemble_rows(scenes, cast or {})}
    counters.stage(scenes, falls)
    if cast is not None:
        story.plot_continuity(scenes, cast, catalog["props"])
        staging_preflight(scenes, cast, rows=rows, repair=True)
        gods.stage_iconography(scenes, cast, catalog["props"], places)
    return scenes


# --- Repair ---------------------------------------------------------------------------------------------------

def check(episode, *, cast=None, rows=None):
    """Problems for the episode as (scene id, text), after building graphics and icons."""
    prepared = json.loads(json.dumps(episode))
    found = [(None, problem) for problem in remotion_render.prepare(prepared)]
    path = Path(remotion_render.ANIMATOR) / "out" / ".director-check.json"
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(prepared), encoding="utf-8")
    found += [(None, problem) for problem in remotion_render.problems(path)]
    ids = [s["id"] for s in episode["scenes"]]
    out = staging_preflight(episode["scenes"], cast if cast is not None else episode["cast"], rows=rows)
    shots = {s["id"] for s in episode["scenes"] if s.get("shot_kind")}
    out = [(sid, problem) for sid, problem in out if not (sid in shots and PROSE_CHECKS.search(problem))]
    for _, problem in found:
        match = re.match(r"scene ([a-z0-9-]+):", problem) or re.match(r"scenes\.(\d+)", problem)
        sid = None
        if match:
            sid = match.group(1) if not match.group(1).isdigit() else ids[int(match.group(1))]
        out.append((sid, problem))
    return out


def fix_by_removal(scene, problems, catalog):
    """Last resort: change or remove whatever the checker objects to, so the scene renders."""
    if scene.get("graphic"):
        return scene
    for problem in problems:
        text = problem.split(": ", 1)[-1]
        if m := re.match(r"(\S+) would stand on water", text):
            # Give them a boat to stand on.
            actor = next((a for a in scene["actors"] if a["id"] == m.group(1)), None)
            if actor and scene.get("setting", {}).get("id") == "sky":
                # In open sky there is nothing to stand on: they fly, and keep flying through the scene.
                actor.pop("on", None)
                actor["pose"] = "fly"
                scene["timeline"][:] = [a for a in scene["timeline"]
                                        if not (a.get("who") == actor["id"] and a.get("do") in ("walk-to", "run-to", "move", "pose", "sit", "kneel", "jump"))]
            elif actor and shore_instead_of_boat(scene, {}, catalog):
                actor.pop("on", None)
            elif actor:
                scene["props"].append({"id": f"boat-{actor['id']}", "kind": "boat", "at": actor["at"] if actor["at"] in SLOTS else "center"})
                actor["on"] = f"boat-{actor['id']}"
                actor.pop("holding", None)
        elif m := re.match(r"(\S+) would sink", text):
            scene["props"] = [p for p in scene["props"] if p["id"] != m.group(1)]
        elif m := re.match(r"(?:a \w+ )?(\S+) (?:does not exist in the time|has no \w+ version|does not belong)", text):
            scene["props"] = [p for p in scene["props"] if p.get("kind") != m.group(1)]
        elif "no icon looks like" in text or text.startswith("icon prop"):
            scene["props"] = [p for p in scene["props"] if p.get("kind") != "icon" or p.get("icon", "") not in text
                              and p["id"] not in text]
        elif m := re.match(r"no setting (\S+)", text):
            scene["setting"]["id"] = "plain"
    # Drop anything that now points at something no longer in the scene.
    things = {a["id"] for a in scene["actors"]} | {p["id"] for p in scene["props"]}
    for prop in scene["props"]:
        if prop.get("on") and prop["on"] not in things:
            prop.pop("on")
    for actor in scene["actors"]:
        for field in ("on", "holding"):
            if actor.get(field) and actor[field] not in things:
                actor.pop(field)
        if isinstance(actor.get("facing"), str) and actor["facing"] not in ("left", "right") and actor["facing"] not in things:
            actor.pop("facing")

    def alive(value):
        return not isinstance(value, str) or value in SLOTS or value.split(".")[0] in things

    scene["timeline"] = [a for a in scene["timeline"] if all(alive(a.get(f)) for f in ("who", "target", "to", "from", "on"))]
    scene["camera"] = [k for k in scene["camera"] if alive(k.get("on"))] or [{"t": 0, "shot": "wide"}]
    for key in scene["camera"]:
        if not alive(key.get("over")):
            key.pop("over")
        if key.get("frame"):
            key["frame"] = [ref for ref in key["frame"] if alive(ref)]
    return scene


# --- Episode --------------------------------------------------------------------------------------------------

def plan_lines(beats, pack):
    """Each beat as (scene id, narration, duration, hint), plus graphic scenes the script already specified."""
    rows = []
    for index, (shot, narration) in enumerate(beats):
        sid = f"s{index + 1}"
        beat = packs.parse_beat(shot) if "~" in shot else {"shot": shot}
        setup = pack.shots.get(beat["shot"], {}) if pack else {}
        hint = {}
        if beat.get("setting") in PACK_SETTINGS:
            hint["setting"] = PACK_SETTINGS[beat["setting"]]
        if beat.get("icon"):
            hint["icon"] = beat["icon"]
        graphic = None
        # Stories are told in pictures of their people: a card the planner still wrote is staged as a scene.
        story = pack is not None and getattr(pack, "format", None) == "story"
        if setup.get("graphic") and beat.get("data") and not story:
            graphic = {"type": setup["graphic"], "data": beat["data"], "heading": (beat.get("label") or "")[:40]}
        rows.append((sid, narration, estimate_duration(narration), hint, graphic))
    return rows


DOWN = re.compile(r"\b(?:falls?|fell|dies?|died|collapses?|collapsed|drops? dead|dropped dead)\b"
                  r"(?!\s+(?:in step|in love|asleep|silent|short|back|behind|away|to (?:his|her|their) knees))", re.I)
REVIVE = re.compile(r"\b(?:revives?|revived|returns? to life|returned to life|comes? back to life|"
                     r"came back to life|rises?|rose|stands? up|stood up|reappears?|reappeared|"
                     r"rejoins?|rejoined|comes? back|came back|restores?|restored)\b", re.I)
AFTERLIFE = re.compile(r"\b(?:afterlife|heavens?|svarga|elysium|underworld|hell|valhalla|asgard|paradise)\b", re.I)
AFTERLIFE_CONTACT = re.compile(r"\b(?:embrac\w*|hugs?|hugged|meets?|met|reunit\w*|sees?|saw|"
                               r"speaks? to|spoke to|talks? to|talked to)\b", re.I)
WAITING_DEAD = re.compile(r"\b(?:waits?|waiting|waited|awaits?|awaiting|awaited)\b", re.I)
FACE_CRUMPLES = re.compile(r"\bface\s+crumpl(?:es?|ed|ing)\b", re.I)
PLURAL = re.compile(r"\bthey\b", re.I)


def walking_party(narration, cast):
    for match in patterns.WALKING.finditer(narration):
        before = re.split(r"[.!?;]|\bbut\b", narration[:match.start()], flags=re.I)[-1]
        if verbs.hypothetical(narration, match.start()):
            continue
        if PLURAL.search(before) or len(verbs.mentions(before, cast)) >= 2 or any(
                re.search(rf"\b(?:{words})\b", before, re.I) for words in verbs.GROUPS.values()):
            return True
    return False


def fall_subjects(before, cast, last_named):
    """Read a subject phrase, including coordinated names and a preceding slip or stumble."""
    if re.search(r"\b(?:where|why|how|whether|when|after|before|because)\b", before.rsplit(",", 1)[-1], re.I):
        return []
    before = re.sub(r"\s+(?:slips?|slipped|stumbles?|stumbled)\b[^,;]*?\s+and\s*$", "", before, flags=re.I)
    if pronoun := re.search(r"\b(he|she|they)\s*$", before, re.I):
        return last_named if pronoun[1].lower() == "they" else last_named[:1]
    parts = re.split(r",\s*|\s+and\s+|\s+(?:but|while|as)\s+", before.strip(), flags=re.I)
    subjects = []
    for part in reversed(parts):
        part = re.sub(r"^(?:and|the)\s+", "", part.strip(), flags=re.I)
        named = verbs.mentions("the " + part, cast)
        exact = any(part.lower() in (cid.replace("-", " "), cid) for cid in named)
        group = any(re.fullmatch(words, part, re.I) for words in verbs.GROUPS.values())
        title = part.lower() in ("king", "queen")
        if not (exact or group or title):
            break
        subjects[:0] = named
    return list(dict.fromkeys(subjects))


def active_subjects(text, cast, down):
    """A fallen figure can still appear when explicitly given a new action."""
    acting = set()
    for cid in down:
        names = [re.escape(cid.replace("-", " "))]
        names.extend(f"the {title}" for title in ("king", "queen") if verbs.title_holder(title, cast) == cid)
        if re.search(rf"(?:^|[.!?;,] |\b(?:and|while|but)\s+)(?:{'|'.join(names)})\s+"
                     r"(?:catches?|caught|grabs?|grabbed|climbs?|climbed|crawls?|crawled|"
                     r"struggles?|struggled|gets? up|got up|stands?|stood|kneels?|knelt)\b", text, re.I):
            acting.add(cid)
    return acting


def ensemble_rows(rows, cast):
    """Read continuity in script order before any of the parallel staging requests."""
    down, departed, party, last_named = set(), set(), [], []
    previous_place = None
    lead = None
    for sid, text, duration, hint, graphic in rows:
        sequence = hint.get("sequence", {}).get("id")
        place = (hint.get("setting"), hint.get("room"))
        afterlife = bool(AFTERLIFE.search(" ".join(value or "" for value in place).replace("-", " ")))
        if graphic or (place != previous_place and not patterns.WALKING.search(text) and not DOWN.search(text)):
            party = []
        previous_place = place
        named = verbs.mentions(text, cast)
        previous_lead = lead
        if named and named[0] not in down:
            lead = named[0]
        if re.match(r"\s*alone\b", text, re.I):
            party = []
        falling = []
        leaving = set()
        recovered = set()
        solo = None
        if match := story.SOLO.search(text):
            subject = fall_subjects(text[:match.start()], cast, last_named)
            if subject and not verbs.hypothetical(text, match.start()):
                with_companion = re.match(r"\s+with\s+([^,;.!?]+)", text[match.end():], re.I)
                companions = verbs.mentions(with_companion[1], cast) if with_companion else []
                solo = subject + companions
                party = solo
        for clause in re.split(r"[.!?;]", text):
            for event in story.DEPARTS.finditer(clause):
                if not verbs.hypothetical(clause, event.start()):
                    leaving.update(fall_subjects(clause[:event.start()], cast, last_named))
            for event in story.LEFT_BEHIND.finditer(clause):
                if not verbs.hypothetical(clause, event.start()):
                    leaving.update(verbs.mentions(event[1], cast))
            if re.search(r"\b(?:reunites?|reunited|reunion)\b|"
                         r"\b(?:waits?|awaits?|stands?|appears?)\s+in heaven\b|"
                         r"\b(?:ascends?|ascended)\b.*\bto (?:his|her|their)\b", clause, re.I):
                if not verbs.hypothetical(clause, len(clause)):
                    recovered.update(verbs.mentions(clause, cast))
            if afterlife or AFTERLIFE.search(clause):
                for event in AFTERLIFE_CONTACT.finditer(clause):
                    if verbs.hypothetical(clause, event.start()):
                        continue
                    objects = re.split(r",?\s+and\s+(?:(?:he|she|they)\s+)?(?:asks?|says?|wants?)\b",
                                       clause[event.end():], maxsplit=1, flags=re.I)[0]
                    people = verbs.mentions(objects, cast)
                    if not people and re.match(r"\s+(?:with\s+)?(?:them|him|her)\b", objects, re.I):
                        people = last_named
                    recovered.update(down.intersection(people))
            if (waiting := WAITING_DEAD.search(clause)) and not verbs.hypothetical(clause, waiting.start()):
                recovered.update(down.intersection(verbs.mentions(clause[:waiting.start()], cast)))
            for regex, revive in ((DOWN, False), (REVIVE, True)):
                for event in regex.finditer(clause):
                    if verbs.hypothetical(clause, event.start()):
                        continue
                    before = clause[:event.start()]
                    if not revive:
                        falling.extend(cid for cid in fall_subjects(before, cast, last_named)
                                       if cid not in down and cid not in falling)
                        continue
                    # Keep comma-separated names together, but read a new subject after a completed action.
                    earlier = verbs.find_verbs(before)
                    if REVIVE.search(before) and ", and " in before.lower():
                        before = re.split(r", and ", before, flags=re.I)[-1]
                        earlier = verbs.find_verbs(before)
                    subjects = verbs.mentions(before, cast)
                    if earlier and "," in before[earlier[-1][2]:]:
                        subjects = verbs.mentions(before[before.rfind(",") + 1:], cast) or subjects
                    if not subjects:
                        subjects = [cid for cid in verbs.mentions(clause[event.end():], cast) if cid in down]
                    if not subjects and re.search(r"\b(?:he|she|they)\b", before, re.I):
                        subjects = last_named
                    recovered.update(subjects)
                    down.difference_update(subjects)
        departed.difference_update(recovered | {cid for cid in departed if re.search(
            rf"\b{re.escape(cid.replace('-', ' '))}\s+(?:returns?|returned|reappears?|reappeared)\b", text, re.I)})
        down.difference_update(recovered)
        if walking_party(text, cast):
            if PLURAL.search(text):
                companions = party or last_named or named
            else:
                companions = named
            party = [cid for cid in companions if cid not in down]
        elif not party and sequence and patterns.WALKING.search(text) and not re.match(r"\s*alone\b", text, re.I):
            party = list(dict.fromkeys([*named, *(cid for cid in hint["sequence"].get("cast", ())
                                                  if cid in cast)]))
            companions = party
        elif party and (joins := re.search(r"\b(?:follows?|joins?|falls? in step)\b", text, re.I)):
            for cid in verbs.mentions(text[:joins.start()], cast):
                if cid not in party and cid not in down:
                    party.append(cid)
            companions = ()
        else:
            companions = ()
        if sequence and party:
            if not falling and re.search(r"\b(?:stops?|stopped|halts?|halted|pauses?|paused)\b", text, re.I):
                party = []
            else:
                companions = party
        present_party = [cid for cid in companions if cid not in down and cid not in departed]
        walking = falling or patterns.WALKING.search(text) or not verbs.find_verbs(text)
        if named:
            last_named = named
        yield sid, text, duration, {**hint, "down": tuple(sorted(down - active_subjects(text, cast, down))),
                                    "departed": tuple(sorted(departed)), "solo": solo, "falling": falling,
                                    "recovered": sorted(recovered), "afterlife": afterlife, "lead": previous_lead,
                                    "party": present_party, "walkers": present_party if walking else []}, graphic
        declared = hint.get("presence", {}).get("falls", ())
        down.update(cid for cid in [*falling, *declared] if cid not in recovered)
        departed.update(leaving - recovered)



def direct(topic, beats, pack=None, title=None, saved=None, checkpoint=None, settings=None, vision_log=None,
           *, chapter_starts=()):
    """The staged episode for a script, ready for remotion_render.render_episode.

    When a vision model is configured (see vision.py), staged scenes are also reviewed from rendered stills and
    weak ones restaged; each round's scores are appended to `vision_log`.
    """
    settings = settings or director_settings()
    catalog = manifest()
    saved = saved or {}
    lines = [text for _, text in beats]
    rows = plan_lines(beats, pack)
    is_story = getattr(pack, "format", None) == "story"
    if is_story:
        rows = [(sid, line, duration, {**hint, "story": True, **({"chaptered": True} if chapter_starts else {})}, graphic)
                for sid, line, duration, hint, graphic in rows]
    if saved.get("cast"):
        era, cast = saved["era"], copy.deepcopy(saved["cast"])
        complete_cast(cast, lines, catalog)
        for cid, look in cast.items():
            if not look.get("creature"):
                cast[cid] = gods.apply(cid, look, catalog["rig_options"])
        gods.plot_items(cast, [topic or "", title or "", *lines])
    else:
        presenters = [name.lower() for name in (pack.cast_names if pack else ())]
        era, cast = cast_for(settings, topic, title, lines, presenters, catalog)
        print(f"Cast the {era} episode: {', '.join(cast)}", flush=True)
    if USE_PATTERNS or is_story:
        world = (copy.deepcopy(saved["world"]) if "world" in saved
                 else plan_world(settings, topic, rows, cast, era, catalog, story_format=is_story,
                                 require_presence=is_story, **({"chapter_starts": chapter_starts}
                                                              if chapter_starts else {})))
        tradition = myth_tradition(" ".join(filter(None, (topic, title))), cast, " ".join(lines), repr(world))
        if is_story:
            if "world" in saved or not all(world.get(row[0], {}).get("sequence") for row in rows if not row[4]):
                places = {name for name, spec in catalog["settings"].items()
                          if era in spec["eras"] and name != "plain"}
                world = resolve_world(world, rows, cast, tradition, places, catalog.get("rooms", {}))
        if world:
            print(f"Planned {len(world)} pictures across {len({w.get('setting') for w in world.values()})} places",
                  flush=True)
        # A card interrupts a held picture. Split a sequence the planner carried across that boundary.
        for index in chapter_starts:
            if not 0 < index < len(rows):
                continue
            before = world.get(rows[index - 1][0], {}).get("sequence", {}).get("id")
            group = world.get(rows[index][0], {}).get("sequence", {}).get("id")
            if not group or group != before:
                continue
            replacement = f"{group}-chapter-{index}"
            for sid, *_ in rows[index:]:
                sequence = world.get(sid, {}).get("sequence", {})
                if sequence.get("id") != group:
                    break
                world[sid]["sequence"] = {**sequence, "id": replacement}
        # The plan wins: it picks from the whole library with the story in view, while the script's setting is a
        # coarse tag ("ancient" for every myth, which maps to the Greek courtyard). The tag stays as a fallback.
        rows = [(sid, text, duration, {**hint, **world.get(sid, {}), "planned": sid in world}, graphic)
                for sid, text, duration, hint, graphic in rows]
    else:
        world = {}
        tradition = myth_tradition(" ".join(filter(None, (topic, title))), cast, " ".join(lines))
    rows = list(ensemble_rows(rows, cast))
    retired = story.form_exclusions(rows, cast)
    replaced = set()
    for sid, _, _, hint, _ in rows:
        transforms = hint.get("presence", {}).get("transforms", {})
        replaced.difference_update(transforms.values())
        retired[sid] = set(retired.get(sid, ())) | replaced
        replaced.update(transforms)
    rows = [(sid, text, duration, {**hint, **({"retired_forms": sorted(retired[sid])} if retired.get(sid) else {})}, graphic)
            for sid, text, duration, hint, graphic in rows]
    system = stage_prompt(catalog, era, cast, " ".join([topic or "", *(r[1] for r in rows), json.dumps(world)]),
                          story_format=is_story)
    scenes = list(saved.get("scenes", []))
    by_id = {row[0]: row for row in rows}
    for i, scene in enumerate(scenes):
        row = by_id.get(scene.get("id"))
        if row and (required := requirements.choreograph(row[3], row[2])):
            scenes[i] = normalise(required, *row[:4], cast, era, catalog)
        elif row and not (scene.get("graphic") or scene.get("card") or scene.get("replay")):
            if any(row[3].get(key) for key in ("hook", "down", "falling", "party", "sequence")) or verbs.mentions(row[1], cast):
                scenes[i] = scene = safe_normalise(copy.deepcopy(scene), row[:4], cast, era, catalog) or scene
            story.remove_forms(scene, retired.get(row[0], ()), cast)
            if is_story and not signs.story_carrier(row[1], scene, catalog):
                signs.drop_story_signs(scene)

    def persist():
        if checkpoint:
            checkpoint({"era": era, "cast": cast, "world": world, "scenes": scenes})

    persist()
    script = [f"{row[0]}: {row[1]}" for row in rows]
    pending = rows[len(scenes):]
    batches = [pending[i:i + SCENES_PER_REQUEST] for i in range(0, len(pending), SCENES_PER_REQUEST)]
    earlier = [describe(s) for s in scenes]

    def stage_batch(batch):
        staged = {}
        for sid, text, duration, hint, graphic in batch:
            if not graphic and hint.get("required"):
                scene = safe_normalise({}, (sid, text, duration, hint), cast, era, catalog)
                if scene:
                    staged[sid] = scene
            elif not graphic and hint.get("beat"):
                beat = {**hint["beat"], "place": hint.get("setting"), "time": hint.get("time")}
                scene = safe_normalise(beat, (sid, text, duration, hint), cast, era, catalog)
                if scene:
                    staged[sid] = scene
        to_stage = [(sid, text, duration, hint) for sid, text, duration, hint, graphic in batch
                    if not graphic and sid not in staged]
        if staged:
            done = [f"{row[0]} ({row[3].get('beat', {}).get('pattern') or row[3]['required']['tag']})" for row in batch if row[0] in staged]
            print(f"Choreographed {', '.join(done)}", flush=True)
        if to_stage:
            raw = []
            for attempt in range(2):
                try:
                    raw = stage(settings, system, topic, to_stage, earlier, script=script)
                    break
                except (ValueError, RuntimeError, URLError, TimeoutError, OSError) as error:
                    quality.warn(f"Staging {to_stage[0][0]}–{to_stage[-1][0]} failed ({error}); "
                                 + ("retrying" if attempt == 0 else "using local staging"))
            staged.update({row[0]: scene for row, r in zip(to_stage, raw)
                           for scene in [safe_normalise(r, row, cast, era, catalog)] if scene})
            used = [r.get("pattern") for r in raw if isinstance(r, dict) and patterns.is_pattern(r)]
            if USE_PATTERNS:
                print(f"Patterns for {to_stage[0][0]}-{to_stage[-1][0]}: {', '.join(used) or 'none'}"
                      f" ({len(to_stage) - len(used)} freeform)", flush=True)
        missing = [sid for sid, _, _, _, graphic in batch if not graphic and sid not in staged]
        if missing:
            quality.warn(f"Using local staging for {', '.join(missing)}")
        print(f"Staged scenes {batch[0][0]}-{batch[-1][0]}", flush=True)

        def fallback(sid, text, duration, hint, graphic):
            # A graphic line keeps its chart; any other line the model left out (or wrote in an unusable shape)
            # becomes the plain scene an empty staging gives: the line's subject as an icon.
            if graphic:
                return {"id": sid, "narration": text, "duration": duration, "graphic": graphic,
                        "transition_in": "dissolve"}
            scene = safe_normalise({}, (sid, text, duration, hint), cast, era, catalog)
            if scene is not None:
                return scene
            return normalise({}, sid, text, duration, {"setting": hint.get("setting")}, cast, era, catalog)

        return [staged.get(row[0]) or fallback(*row) for row in batch]

    # Batches are staged at the same time; each sees the whole script, and code keeps continuity between them.
    with ThreadPoolExecutor(max_workers=PARALLEL_REQUESTS) as pool:
        for staged in pool.map(stage_batch, batches):
            scenes.extend(staged)
    print(f"Staged {len(scenes)}/{len(rows)} scenes", flush=True)
    persist()

    # Creatures are drawn as props (Surasa as the sea serpent), so the animator's cast lists only the rigged.
    drawn = {name: look for name, look in cast.items() if "creature" not in look}
    if is_story:
        for name, look in drawn.items():
            if force := gods.force_accent(name, look):
                look["force_accent"] = force
    episode = {"version": 1, "fps": 24, "palette": "aegean", "cast": drawn, "scenes": apply_rules(scenes, by_id, cast)}
    if tradition != "other":
        episode["tradition"] = tradition
    if is_story:
        episode["format"] = "story"
    if chapter_starts:
        episode["caption_names"] = list(dict.fromkeys(
            look.get("name") or cid.replace("-", " ")
            for cid, look in cast.items() if look.get("name") or cid in gods.ENSEMBLE_FIGURES
        ))
    rows_by_id = {row[0]: row for row in rows}

    locked = {sid for sid, entry in world.items()
              if entry.get("beat", {}).get("pattern") in patterns.ACTION and not rows_by_id[sid][4]} if USE_PATTERNS \
        else set()

    def repair_required(sid, index):
        row = rows_by_id[sid]
        if not row[3].get("required"):
            return False
        required = safe_normalise({}, row[:4], cast, era, catalog)
        if not required or required == episode["scenes"][index[sid]]:
            return False
        episode["scenes"][index[sid]] = required
        return True

    def restage_scenes(by_scene):
        """Repair required choreography directly, and restage other failing scenes."""
        index = {s["id"]: i for i, s in enumerate(episode["scenes"])}
        for sid in list(by_scene):
            if sid in index and rows_by_id[sid][3].get("required"):
                if not repair_required(sid, index):
                    fix_by_removal(episode["scenes"][index[sid]], by_scene[sid], catalog)
                by_scene.pop(sid)
        for sid in [sid for sid in by_scene if sid in locked and sid in index]:
            # An action scene is mended where it stands, never re-written: that would lose the action.
            fix_by_removal(episode["scenes"][index[sid]], by_scene.pop(sid), catalog)
        failing = [sid for sid in by_scene if sid in index and not episode["scenes"][index[sid]].get("graphic")
                   and not any(a["do"] == "orbit" for a in episode["scenes"][index[sid]].get("timeline", []))]
        groups = [failing[i:i + SCENES_PER_REQUEST] for i in range(0, len(failing), SCENES_PER_REQUEST)]

        def restage(group):
            to_stage = [rows_by_id[sid][:4] for sid in group]
            try:
                raw = stage(settings, system, topic, to_stage,
                            [describe(s) for s in episode["scenes"][:index[group[0]]]],
                            problems=[p for sid in group for p in by_scene[sid]], script=script)
            except (ValueError, RuntimeError, URLError, TimeoutError, OSError) as error:
                quality.warn(f"Repair request failed ({error}); keeping staged scenes")
                return []
            return [(row[0], scene) for row, r in zip(to_stage, raw)
                    for scene in [safe_normalise(r, row, cast, era, catalog)] if scene]

        with ThreadPoolExecutor(max_workers=PARALLEL_REQUESTS) as pool:
            for repaired in pool.map(restage, groups):
                for sid, scene in repaired:
                    episode["scenes"][index[sid]] = scene
        apply_rules(episode["scenes"], rows_by_id, cast)

    def checked_repair():
        best = copy.deepcopy(episode["scenes"])
        try:
            repair(episode, restage_scenes, catalog, cast=cast, rows=rows_by_id)
        except (ValueError, RuntimeError, OSError) as error:
            if not is_story:
                raise
            quality.warn(f"Staging review failed ({error}); keeping the staged version")
            episode["scenes"] = best

    checked_repair()
    # Vision check: rendered stills of each scene are judged against its line; weak scenes are restaged.
    import vision
    def restage_for_vision(weak):
        # An action scene keeps its choreography: a free restage loses the action it was planned to show.
        orbits = {scene["id"] for scene in episode["scenes"]
                  if any(action["do"] == "orbit" for action in scene.get("timeline", []))}
        kept = sorted(set(weak) & locked,  key=lambda sid: int(re.sub(r"\D", "", sid) or 0))
        if kept:
            print(f"Kept the choreography of {', '.join(kept)} ({', '.join(world[s]['beat']['pattern'] for s in kept)})",
                  flush=True)
        index = {scene["id"]: i for i, scene in enumerate(episode["scenes"])}
        repaired = {sid for sid in weak if sid in index and repair_required(sid, index)}
        for sid in set(weak) & index.keys():
            hint = rows_by_id[sid][3]
            if not hint.get("landmarks") or hint.get("required"):
                continue
            current = episode["scenes"][index[sid]]
            candidate = requirements.install_landmarks(copy.deepcopy(current), hint)
            if current != candidate:
                episode["scenes"][index[sid]] = candidate
                repaired.add(sid)
        weak = {sid: found for sid, found in weak.items()
                if sid not in locked and sid not in orbits and sid not in repaired and not rows_by_id[sid][3].get("required")}
        if not weak and not repaired:
            return set()
        # Restaged scenes pass the checker (missing icons, impossible staging) before they are judged again.
        asked = copy.deepcopy({sid: episode["scenes"][index[sid]] for sid in weak if sid in index})
        restage_scenes(weak)
        try:
            repair(episode, restage_scenes, catalog, cast=cast, rows=rows_by_id)
        except ValueError as error:
            # Still undrawable: the vision loop keeps each scene's best judged version, and the final repair
            # after it removes whatever is left.
            print(f"Restaged scenes still have problems: {error}", flush=True)
        # Only a scene the repair actually changed is judged again (a reply that restates the same staging is no repair).
        changed = {sid for sid, old in asked.items() if episode["scenes"][index[sid]] != old}
        return changed | repaired

    pictures = {sid: entry["picture"] for sid, entry in world.items() if entry.get("picture")}
    best = copy.deepcopy(episode)
    try:
        # The reviewer judges what ships: sentence shots, flat places and hero staging are applied to a copy first,
        # so a critique of a shot reaches the staged line it was cut from and a restage that the finishing
        # passes would throw away is seen as no repair.
        episode, log = vision.improve(
            episode, restage_for_vision, expect=pictures,
            finish=(lambda shown: finish_myth_staging(shown, world, tradition)) if is_story else None)
    except (ValueError, RuntimeError, URLError, TimeoutError, OSError) as error:
        quality.warn(f"Vision review failed ({error}); keeping checked staging")
        episode, log = best, []
    if vision_log is not None:
        vision_log.extend(log)
    if log:
        apply_rules(episode["scenes"], rows_by_id, cast)
        checked_repair()
    if is_story:
        for scene in episode["scenes"]:
            scene.pop("character_titles", None)
            if not scene.get("sequence", {}).get("id"):
                scene["sequence"] = {"id": scene["id"], "purpose": scene["narration"][:160], "cast": []}
        tradition = myth_tradition(" ".join(filter(None, (topic, title))), drawn, " ".join(lines))
        finish_myth_staging(episode, world, tradition)
    return episode


def finish_myth_staging(episode, world=None, tradition=None):
    """Install script-driven actions and inserts on a staged story, including offline replays."""
    myth_actions.stage(episode["scenes"], episode["cast"], manifest()["props"])
    explainers.schedule(episode["scenes"], episode["cast"], tradition or episode.get("tradition"), world or {})
    if episode.get("format") == "story":
        import packaging
        packaging.drop_name_labels(episode)  # stories carry no name cards, so they must not hold a scene's staging
        shot_pass(episode)
        narrated_places(episode)
        flat_places(episode)
        varied_places(episode)
        toured_rooms(episode)
        hero_pass(episode)
        still_pass(episode)
        mood_grades.assign(episode)


# Preflight notes that read the line's prose ("sage scene", "narrated location") rather than what is drawn: a shot of one
# sentence inherits the context of the shots around it, so they cannot fail a shot.
PROSE_CHECKS = re.compile(r"stage the resting postures|narrated location disagrees")


def shot_pass(episode):
    """Cut each story line into one shot per sentence (shotlist.py). Lines whose new shots the checker finds new
    problems in keep the single scene they were staged as."""
    catalog = manifest()
    before = copy.deepcopy(episode["scenes"])
    made = shotlist.expand(episode, catalog, lambda look: has_front_view(look, catalog))
    if not made:
        return made
    parent = {new: line for line, ids in made.items() for new in ids}
    try:
        known = {problem for _, problem in check({**episode, "scenes": before}, cast=episode["cast"])}
        # A shot inherits the problems its line already had (the checker names scenes in the text).
        failing = {sid for sid, problem in check(episode, cast=episode["cast"])
                   if sid and not PROSE_CHECKS.search(problem)
                   and re.sub(rf"\bscene {sid}\b", f"scene {parent.get(sid, sid)}", problem) not in known}
    except (OSError, ValueError, RuntimeError):
        return made
    broken = {line for line, ids in made.items() if failing & set(ids)}
    if broken:
        quality.warn(f"Sentence shots reverted in {', '.join(sorted(broken))}")
        original = {scene["id"]: scene for scene in before}
        scenes = []
        for scene in episode["scenes"]:
            line = next((line for line, ids in made.items() if scene["id"] in ids), None)
            if line in broken:
                if scene["id"] == made[line][0]:
                    scenes.append(original[line])
            else:
                scenes.append(scene)
        episode["scenes"] = scenes
        made = {line: ids for line, ids in made.items() if line not in broken}
    for scene in episode["scenes"]:
        scene.pop("shots", None)
    for sid, name in shotlist.unnamed_objects(episode):
        quality.warn(f"Shot {sid} shows {name}, which its line and the line before never name")
    return made


# Library places and the flat, reference-style world that stands in for them in stories (animator flat-places.tsx).
FLAT_PLACE = {"svarga": "svarga-flat", "sky": "sky-clouds", "forest": "forest-dark",
              "olympus": "olympus-flat", "underworld": "underworld-flat", "asgard": "asgard-flat",
              "jotunheim": "jotunheim-flat"}
# Sea places by tradition, for stories that are not the churning.
TRADITION_SEA = {"greek": "aegean-sea-flat"}
MILK_OCEAN = re.compile(r"\b(?:ocean of milk|milk(?:y)? ocean|kshira\w*|churn\w*)\b", re.I)


def flat_places(episode):
    """Stories stand in simple flat worlds like the reference video. The swap is the same for every scene, so held
    sequences ('continue' needs the same place on both sides) stay intact. The shore becomes the ocean of milk only in
    a story about the churning."""
    places = manifest()["settings"]
    swap = {old: new for old, new in FLAT_PLACE.items() if new in places}
    churning = "milk-ocean" in places and MILK_OCEAN.search(" ".join(s.get("narration", "") for s in episode["scenes"]))
    if churning:
        swap.update({sea: "milk-ocean" for sea in OCEAN_PLACES})
    elif (sea := TRADITION_SEA.get(str(episode.get("tradition", "")).lower())) and sea in places:
        swap.update({old: sea for old in ("sea", "sea-cliff", "rocky-coast")})
    for scene in episode["scenes"]:
        setting = scene.get("setting") or {}
        if setting.get("id") in swap and not setting.get("image"):
            setting["id"] = swap[setting["id"]]
    if churning:
        hold_the_ocean(episode["scenes"])
        drop_unrequested_boats(episode["scenes"])


# A place the line itself names beats the place held from the lines before it: (words, places that already show it,
# the place to go to, by tradition). The earliest word in the line decides; "like a mountain" is a comparison.
NARRATED_PLACES = (
    (re.compile(r"\b(?:shore|shores|sand|sandy|beach|beaches|seashore|seaside|coast|coastline)\b", re.I),
     {"sandy-shore", "rocky-shore", "rocky-coast", "fjord-shore", "fjord-flat", "walled-harbor", "milk-ocean",
      "aegean-sea-flat", "sea-crossing"},
     {"": "sandy-shore", "norse": "fjord-shore"}),
    (re.compile(r"\b(?:cliffs?|clifftops?|cliff edge)\b", re.I),
     {"cliff-over-sea", "sea-cliff", "fjord-shore", "milk-ocean", "aegean-sea-flat"}, {"": "cliff-over-sea"}),
    (re.compile(r"\b(?:forests?|woods?|woodland|jungle|grove)\b", re.I),
     {"forest", "forest-dark", "cedar-grove", "norse-pine-forest", "greek-grove", "world-tree-grove", "ashram"},
     {"": "forest", "norse": "norse-pine-forest", "greek": "greek-grove"}),
    (re.compile(r"\b(?:peaks?|summits?|mountaintops?|mountain tops?|(?:on|atop|up|upon|top of) (?:the |a )?mountain)\b", re.I),
     {"mountain-summit", "mount-meru", "kailash", "snowy-mountain-path", "glacier-mouth", "mountain-forge", "olympus",
      "olympus-flat", "asgard", "asgard-flat", "svarga", "svarga-flat"},
     {"": "mountain-summit"}),
    (re.compile(r"\b(?:rocky|crags?|craggy|boulders?|mountains?|mountainsides?)\b", re.I),
     {"rocky-mountain", "mountain-summit", "mountains", "mount-meru", "kailash", "snowy-mountain-path", "sandstone-pass",
      "glacier-mouth", "mountain-forge", "olympus", "olympus-flat", "asgard", "asgard-flat", "svarga", "svarga-flat",
      "rocky-shore", "jotunheim", "jotunheim-flat"},
     {"": "rocky-mountain"}),
    (re.compile(r"\b(?:deserts?|dunes?)\b", re.I),
     {"desert", "desert-oasis", "desert-road", "salt-flats", "desert-fortress", "sandstone-pass"}, {"": "desert"}),
    (re.compile(r"\b(?:caves?|caverns?)\b", re.I), {"cave"}, {"": "cave"}),
    (re.compile(r"\b(?:riverbanks?|river banks?|riverside)\b", re.I), {"riverbank", "reed-marsh"}, {"": "riverbank"}),
)
# Rock beside the water makes the shore a rocky one.
ROCKY_SHORE = re.compile(r"\b(?:rocky|rocks|boulders?|crags?|surf|crashing|reef)\b", re.I)
SEA_WORDS = re.compile(r"\b(?:sea|ocean|waves?|shore|coast|beach|tide|surf)\b", re.I)
COMPARISON = re.compile(r"\b(?:like|as \w+ as|than) (?:a|an|the) (?:\w+ )?(?:peak|mountain|forest|cave|shore)\b", re.I)
FLYING_PLACES = {"sky", "sky-clouds", "sea-from-above", "sea-crossing", "space", "cosmic-void"}
CHAPTER_BREAK = ("card", "graphic", "replay")
HOLD_SCENES = 10  # shots after a named place that still stand there when the plan sent them indoors


def varied_places(episode):
    """Each passage gets a world of its own instead of one generic landscape (places.py). A scene the checker finds new
    problems in keeps its place."""
    before = copy.deepcopy(episode["scenes"])
    if places.vary(episode, manifest()):
        revert_new_problems(episode, before, "Place variety")


def toured_rooms(episode):
    """A long stay in one place walks through its rooms instead of showing one backdrop (places.tour). A scene the
    checker finds new problems in keeps its view."""
    before = copy.deepcopy(episode["scenes"])
    if places.tour(episode, manifest()):
        revert_new_problems(episode, before, "Room tour")


def narrated_place(line, tradition=""):
    """(place families it names, target place) for the first place word of a line, or None."""
    line = COMPARISON.sub(" ", line or "")
    found = [(m.start(), index) for index, (word, _, _) in enumerate(NARRATED_PLACES) if (m := word.search(line))]
    if not found:
        return None
    _, shown, target = NARRATED_PLACES[min(found)[1]]
    place = target.get(str(tradition).lower(), target[""])
    if place == "sandy-shore" and ROCKY_SHORE.search(line):
        place, shown = "rocky-shore", shown - {"sandy-shore"}
    elif place == "rocky-mountain" and re.search(r"\b(?:rocky|boulders?|crags?)\b", line, re.I) and SEA_WORDS.search(line):
        place, shown = "rocky-shore", shown - {"rocky-mountain", "mountains"}
    return shown, place


def narrated_places(episode):
    """Words in a line override the place held from the lines before: a monkey army "on the sandy shore" stands on a
    shore, not in the sea or the palace the plan kept. Lines after it that carry no place of their own, and that the
    plan set indoors without the line saying so, stay where the passage was set until the chapter ends. A shot the
    checker finds new problems in keeps its place."""
    places = manifest()["settings"]
    before = copy.deepcopy(episode["scenes"])
    tradition = episode.get("tradition", "")
    held, moved, since = None, None, 0
    for scene in episode["scenes"]:
        setting = scene.get("setting")
        if not setting or any(scene.get(key) for key in CHAPTER_BREAK):
            held = moved = None
            continue
        since += 1
        if since > HOLD_SCENES:
            held = None
        place, line = setting.get("id"), scene.get("narration", "")
        if setting.get("image") or place in FLYING_PLACES:
            continue  # a figure in the sky or the void names where it left, not where it is
        named = narrated_place(line, tradition)
        follows = scene.get("transition_in") == "continue"
        if named:
            shown, target = named
            held, moved, since = None, None, 0
            if place not in shown and target in places:
                moved = (place, target)
                setting["id"] = target
                for key in ("room", "recipe"):
                    setting.pop(key, None)
            held = setting["id"]
        elif follows and moved and place == moved[0]:
            setting["id"] = moved[1]
        elif held and indoor_setting(place, setting) and not NAMED_INDOORS.search(line):
            moved = (place, held)
            setting["id"] = held
            for key in ("room", "recipe"):
                setting.pop(key, None)
        else:
            moved = None
        if NAMED_INDOORS.search(line):
            held = None
    unrequested_boats(episode["scenes"], places)
    revert_new_problems(episode, before, "Place words")


def unrequested_boats(scenes, places):
    """A boat code added under a figure (the water rule: people never stand on water) stays only when the line speaks
    of a boat, ship, raft or sailing. Where the line has none, the open sea becomes the shore the figures stand on
    (or the sea from the sky for one figure's leap), and the boat goes."""
    for scene in scenes:
        setting = scene.get("setting") or {}
        if shotlist.VESSEL_WORDS.search(scene.get("narration", "")):
            continue
        gone = {p["id"] for p in scene.get("props", []) if p.get("kind") == "boat" and p["id"].startswith("boat-")}
        if not gone:
            continue
        if setting.get("id") in ("sea", "sea-from-above") and not setting.get("image") and not setting.get("room"):
            fresh = [a for a in scene.get("actors", []) if not a.get("hidden")]
            leap = len(fresh) <= 1 and SEA_LEAP.search(scene.get("narration", "")) and "sea-crossing" in places
            target = "sea-crossing" if leap else "sandy-shore" if "sandy-shore" in places else "rocky-coast"
            setting["id"] = target
            for key in ("room", "recipe"):
                setting.pop(key, None)
            if target == "sea-crossing":
                for actor in scene.get("actors", []):
                    actor["pose"], actor["flight"] = "fly", "fast"
        scene["props"] = [p for p in scene["props"] if p["id"] not in gone]
        for actor in scene.get("actors", []):
            if actor.get("on") in gone:
                actor.pop("on")
                if isinstance(actor.get("at"), dict):
                    actor["at"] = {k: v for k, v in actor["at"].items() if k != "y"}
        scene["timeline"] = [a for a in scene.get("timeline", []) if not ({a.get("who"), a.get("target")} & gone)]


def drop_unrequested_boats(scenes):
    """The milk ocean is a white floor people stand on. A boat that code added under a figure (the water rule) stays
    only when the line speaks of a boat, ship or the like."""
    for scene in scenes:
        if (scene.get("setting") or {}).get("id") != "milk-ocean" or shotlist.VESSEL_WORDS.search(scene.get("narration", "")):
            continue
        gone = {p["id"] for p in scene.get("props", []) if p.get("kind") == "boat" and p["id"].startswith("boat-")}
        if not gone:
            continue
        scene["props"] = [p for p in scene["props"] if p["id"] not in gone]
        for actor in scene.get("actors", []):
            if actor.get("on") in gone:
                actor.pop("on")
                actor["at"] = {**(actor["at"] if isinstance(actor.get("at"), dict) else {"x": 0.5}), "y": 0.58}
        scene["timeline"] = [a for a in scene.get("timeline", []) if not ({a.get("who"), a.get("target")} & gone)]


# Places that are the open sea; in the churning they are all the one ocean of milk.
OCEAN_PLACES = ("rocky-coast", "sea", "sea-cliff", "sea-from-above", "fjord-shore", "sandy-shore", "rocky-shore",
                "cliff-over-sea", "sea-crossing")
# Lines that really are indoors, so the ocean passage lets them leave the water.
NAMED_INDOORS = re.compile(r"\b(?:palace|halls?|court|throne|heaven\w*|svarga|swarga|temple|home|house|chamber)\b", re.I)


def hold_the_ocean(scenes):
    """The reference holds the white ocean through the churning: poison, treasures and the pot all rise out of it.
    An indoor scene in the middle of that passage stays at the ocean unless its line names an indoor place; a held
    continuation follows the scene it continues, so 'continue' keeps one place on both sides."""
    last, moved = None, None
    for scene in scenes:
        setting = scene.get("setting") or {}
        place = setting.get("id")
        held = scene.get("transition_in") == "continue"
        if held and moved and place == moved[0]:
            setting["id"] = moved[1]
        elif (not held and last == "milk-ocean" and not setting.get("image") and indoor_setting(place, setting)
              and not NAMED_INDOORS.search(scene.get("narration", ""))):
            moved = (place, "milk-ocean")
            setting["id"] = "milk-ocean"
            for key in ("room", "recipe"):
                setting.pop(key, None)
        else:
            moved = None
        if setting.get("id") != "cosmic-void":  # a symbol shot on the void does not end the ocean passage
            last = setting.get("id")


def hero_pass(episode):
    """Front-facing heroes, rows for crowds, two figures at most in frame (hero.py). A scene the checker finds new
    problems in goes back to the staging it had."""
    catalog = manifest()
    before = copy.deepcopy(episode["scenes"])
    hero.stage_episode(episode, lambda look: has_front_view(look, catalog), catalog)
    revert_new_problems(episode, before, "Hero staging")
    # Scale rhythm: peaks as face close-ups, no three cuts at one scale in a row. Checked on its own so a refused
    # camera change does not take the hero staging with it.
    staged_scenes = copy.deepcopy(episode["scenes"])
    if hero.scale_rhythm(episode):
        refused = revert_new_problems(episode, staged_scenes, "Scale rhythm", quiet=True)
        if refused:
            # A face close-up that clips an action goes back to an upper-body close before giving up on the change.
            episode["scenes"] = copy.deepcopy(staged_scenes)
            hero.scale_rhythm(episode, softened=refused)
            revert_new_problems(episode, staged_scenes, "Scale rhythm")


def still_pass(episode):
    """No one walks in a story (footwork.py). A scene the checker finds new problems in keeps its walk."""
    before = copy.deepcopy(episode["scenes"])
    if footwork.stage(episode):
        revert_new_problems(episode, before, "Standing still")


def revert_new_problems(episode, before, label, quiet=False):
    """Scenes the checker finds new problems in go back to `before`. Returns their ids."""
    if episode["scenes"] == before:
        return set()
    try:
        known = {problem for _, problem in check({**episode, "scenes": before}, cast=episode["cast"])}
        failing = {sid for sid, problem in check(episode, cast=episode["cast"]) if sid and problem not in known}
    except (OSError, ValueError, RuntimeError):
        return set()
    if failing:
        if not quiet:
            quality.warn(f"{label} reverted in {', '.join(sorted(failing))}")
        episode["scenes"] = [old if new["id"] in failing else new for old, new in zip(before, episode["scenes"])]
    return failing


def hold_establishing(scene, cast, catalog):
    """Keep the narrated place and cast in a static composition."""
    setting = scene.get("setting", {})
    place = catalog["settings"].get(setting.get("id"), {})
    scene["setting"] = {"id": setting["id"] if place else "plain"}
    if setting.get("room") in catalog.get("rooms", {}):
        scene["setting"]["room"] = setting["room"]
    if setting.get("time") in ("dawn", "day", "dusk", "night"):
        scene["setting"]["time"] = setting["time"]
    visible = [actor for actor in scene.get("actors", []) if actor["id"] in cast and not actor.get("hidden")]
    actors = []
    for i, actor in enumerate(visible):
        at = {"x": round(0.18 + 0.64 * (i + 0.5) / len(visible), 4)}
        if place.get("water") and not scene["setting"].get("room"):
            at["y"] = 0.58
        actors.append({"id": actor["id"], "at": at, "facing": "right",
                       **({"pose": "lie"} if actor.get("pose") == "lie" else {})})
    if scene.get("sequence"):
        scene["sequence"] = {"id": f'{scene["id"]}-static', "purpose": scene["narration"][:160],
                             "cast": [actor["id"] for actor in actors]}
    if scene.get("speaker") not in {actor["id"] for actor in actors}:
        scene.pop("speaker", None)
        scene.pop("speaker_from", None)
    for key in ("graphic", "card", "replay", "key", "looks", "counter", "character_titles"):
        scene.pop(key, None)
    scene.update(actors=actors, props=[], timeline=[], transition_in="dissolve",
                 camera=[{"t": 0, "shot": "establishing"}])


def repair(episode, restage_scenes, catalog, *, cast=None, rows=None):
    """Restage with checker feedback, then simplify individual scenes that still fail."""
    cast = cast if cast is not None else episode["cast"]
    def install_actions():
        if episode.get("format") != "story":
            return
        prior = None
        for scene in episode["scenes"]:
            if any(scene.get(key) for key in ("card", "graphic", "replay")):
                continue
            prior = myth_actions.stage_orbit(scene, cast, prior) or prior
            myth_actions.stage_companions(scene, cast, catalog["props"])
            scene["timeline"].sort(key=lambda action: action["t"])

    rebuilt = set()
    for round_ in range(3):
        if staging_preflight(episode["scenes"], cast, rows=rows):
            staging_preflight(episode["scenes"], cast, rows=rows, repair=True)
        install_actions()
        problems = check(episode, cast=cast, **({"rows": rows} if rows else {}))
        if not problems:
            break
        print(f"Checker found {len(problems)} problems" + (" ; repairing" if round_ < 2 else "; simplifying"), flush=True)
        by_scene = {}
        for sid, problem in problems:
            by_scene.setdefault(sid, []).append(problem)
        if None in by_scene:
            # Problems not tied to one scene (bad graphic data and the like) turn that scene into a plain one.
            for problem in by_scene.pop(None):
                print(f"  {problem}", flush=True)
                for scene in episode["scenes"]:
                    if scene.get("graphic") and scene["id"] in problem:
                        scene.pop("graphic")
                        scene.update(setting={"id": "plain"}, actors=[], props=[{"id": "subject", "kind": "icon",
                                     "icon": scene["narration"].split()[-1], "at": "center", "scale": 2.2}],
                                     timeline=[], camera=[{"t": 0, "shot": "wide"}, {"t": 2, "shot": "medium", "on": "subject"}])
        index = {s["id"]: i for i, s in enumerate(episode["scenes"])}
        if round_ < 2:
            restage_scenes(by_scene)
        else:
            for sid, found in by_scene.items():
                if sid in index:
                    fix_by_removal(episode["scenes"][index[sid]], found, catalog)
    remaining = check(episode, cast=cast, **({"rows": rows} if rows else {}))
    for _ in range(len(episode["scenes"]) + 1):
        failing = {sid for sid, _ in remaining if sid is not None}
        if not failing:
            break
        rebuilding = False
        for scene in episode["scenes"]:
            if scene["id"] in failing:
                sid = scene["id"]
                row = rows.get(sid) if rows else None
                hint = row[3] if row else {}
                beat = hint.get("beat") or {}
                if sid not in rebuilt and beat.get("pattern") in patterns.ACTION:
                    eras = catalog["settings"].get(hint.get("setting"), {}).get("eras", [])
                    era = next(iter(eras), "ancient")
                    candidate = safe_normalise(dict(beat), row[:4], cast, era, catalog)
                    if candidate:
                        rebuilt.add(sid)
                        rebuilding = True
                        scene.clear()
                        scene.update(candidate)
                        quality.warn(f"Rebuilt scene {sid} with its {beat['pattern']} choreography")
                        continue
                orbit = any(cue["do"] == "orbit" for cue in scene.get("timeline", []))
                quality.warn(f"Simplifying scene {sid}" +
                             (" while preserving its orbit" if orbit else " to an establishing composition"))
                hold_establishing(scene, episode["cast"], catalog)
                if row and row[3].get("presence") is not None:
                    hint = row[3]
                    blocking.cast_scene(scene, hint["presence"], cast,
                                        set(hint.get("down", ())) | set(hint.get("retired_forms", ())))
        if rows:
            staging_preflight(episode["scenes"], cast, rows=rows, repair=True)
        install_actions()
        for before, after in zip(episode["scenes"], episode["scenes"][1:]):
            if (before["id"] in failing and after.get("transition_in") == "continue"
                    and before.get("sequence", {}).get("id") != after.get("sequence", {}).get("id")):
                after["transition_in"] = "dissolve"
        updated = check(episode, cast=cast, **({"rows": rows} if rows else {}))
        if updated == remaining and not rebuilding:
            break
        remaining = updated
    if remaining:
        message = "Remaining staging issues: " + "; ".join(p for _, p in remaining)
        if episode.get("format") == "story":
            quality.warn(message)
        else:
            raise ValueError(message)
