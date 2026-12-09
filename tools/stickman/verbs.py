"""Acts the line's own verb on the object it names, for any story.

The vision check's most common verdict is "the picture does not show the line": the staging put the right people and
the right object on screen, then had them nod and point while the narration says "she shuts the lid". After a scene
is staged, this reads the line's verb; when the engine has an action for it on something in the scene (open, shut,
pick up, give, drop, throw, hold up, drink, and everyday verbs: walk, run, kneel, sit, bow, pray, cower, point, turn
to, embrace, play) and the timeline does not already do it, the action is added where the verb is spoken, the person
walks to the object first if it is out of reach, and the camera frames both. Everyone the line names is put in the
scene first (cast_line), and an object the line has someone use goes in their hand (hold_named).
"""
import re

import gods
import patterns

DET = r"(?:the|a|an|it|its|her|his|their|this|that|them|one|some)"
# Names that stand for one library object, without an article: "seizes Mjolnir".
OBJECT_NAMES = r"(?:mjolnir|mj\u00f6llnir|excalibur|gungnir|sudarshana|trishula|vajra|pinaka|gandiva)\b"
# (action, regex). A verb counts only with an object after it ("shuts the lid"), so an adjective ("a closed box",
# "the sealed jar") or an intransitive use ("the door stays closed") never acts.
VERBS = [
    ("open", re.compile(rf"\b(opens?|opened|unseals?|unsealed|unlocks?|unlocked|pries|pried|uncovers?|uncovered)\s+"
                        rf"(?:up\s+)?{DET}\b|\b(lifts?|lifted|raises?|raised|pulls?|pulled)\s+(?:{DET}\s+)?"
                        rf"(?:\w+\s+)?(?:lid|cover|top)\b|\b(throws?|threw|flings?|flung|pulls?|pulled|tears?|tore|rips?|ripped|"
                        rf"pushes|pushed|swings?|swung|bursts?|kicks?|kicked)\s+(?:back|open|off)\s+(?:{DET}\s+)?"
                        rf"(?:\w+\s+)?(?:lid|cover|top|door|doors|gate|gates)\b|\b(throws?|threw|flings?|flung|pulls?|"
                        rf"pulled|rips?|ripped|pushes|pushed|swings?|swung|kicks?|kicked)\s+{DET}\s+(?:\w+\s+)?"
                        rf"(?:lid|cover|top|door|doors|gate|gates)\s+(?:open|back|off)\b", re.I)),
    ("close", re.compile(rf"\b(shuts?|closes?|closed|slams?|slammed|seals?|sealed)\s+(?:{DET}|down)\b", re.I)),
    ("give", re.compile(rf"\b(gives?|gave|hands?|handed|offers?|offered|presents?|presented)\s+(?:{DET}|\w+\s+{DET})\b",
                        re.I)),
    ("pick-up", re.compile(rf"\b(picks?|picked)\s+(?:{DET}\s+\w+\s+)?up\b|\b(takes?|took|grabs?|grabbed|seizes?|"
                           rf"seized|snatch\w*|steals?|stole|gathers?|gathered|grasps?|grasped|clutch(?:es|ed))\s+{DET}\b|\b(seizes?|seized|grabs?|grabbed|snatch\w*)\s+"
                           rf"(?={OBJECT_NAMES})", re.I)),
    ("throw", re.compile(rf"\b(throws?|threw|hurls?|hurled|flings?|flung|tosses|tossed)\s+{DET}\b", re.I)),
    ("drop", re.compile(rf"\b(drops?|dropped)\s+{DET}\b|\blets?\s+{DET}\s+\w+\s+fall\b|"
                        rf"\b(pours?|poured|spills?|spilled|empties|emptied|tips?|tipped|scatters?|scattered)\s+"
                        rf"(?:out\s+)?{DET}\b", re.I)),
    ("drink", re.compile(r"\b(drinks?|drank|sips?|sipped|drains?|drained)\b", re.I)),
    ("hold-up", re.compile(rf"\b(holds?|held|raises?|raised|lifts?|lifted)\s+(?:up\s+)?{DET}\b|"
                           rf"\bholds?\s+\w+\s+(?:high|aloft|up)\b", re.I)),
    # Everyday body verbs: most lines of a story are someone moving, kneeling, turning or reaching for someone.
    ("play", re.compile(r"\b(plays?|played|strums?|strummed|plucks?|plucked|sings?|sang)\b", re.I)),
    ("embrace", re.compile(r"\b(embraces?|embraced|hugs?|hugged)\b", re.I)),
    ("kneel", re.compile(r"\b(kneels?|knelt|kneeling)\b|\b(falls?|fell|drops?|dropped|sinks?|sank)\s+to\s+"
                         r"(?:his|her|their|one|both)\s+knees?\b", re.I)),
    ("strike", re.compile(r"\b(strikes?|struck|smashes|smashed|hits?|slashes|slashed|stabs?|stabbed|slays?|slew|"
                          r"cuts? down|kills?|killed|punches|punched|attacks?|attacked|wounds?|wounded|beheads?|"
                          r"beheaded|smash|smash\w*\s+(?:in|down|through)|swings?\s+(?:his|her|their|the|a)\s+(?:\w+\s+)?(?:hammer|sword|"
                          r"axe|club|mace|spear|sickle|blade|staff))\b", re.I)),
    # An archer's shot: "Rama shoots an arrow at the demon", "Arjuna draws his bow", "she takes aim".
    ("shoot", re.compile(r"\b(shoots?|shot|fires?|fired|looses?|loosed|lets?\s+fly)\s+(?:(?:an?|the|his|her|their|one|"
                         r"a\s+single|another|\w+)\s+)?(?:\w+\s+)?arrows?\b|\b(draws?|drew|bends?|bent|strings?|strung|raises?|"
                         r"raised)\s+(?:his|her|their|the|a|its)\s+(?:\w+\s+)?bow\b|\b(shoots?|shot)\s+(?:at|down)\b|"
                         r"\b(takes?|took)\s+aim\b", re.I)),
    ("sit", re.compile(r"\b(sits?|sat)\b", re.I)),
    ("bow", re.compile(r"\b(bows?|bowed)\s+(?:low|down|deeply|before|to|his|her|their)\b", re.I)),
    ("pray", re.compile(r"\b(prays?|prayed)\b", re.I)),
    ("cower", re.compile(r"\b(cowers?|cowered|cringes?|cringed|flinch(?:es|ed)?|shrinks? back|shrank back)\b", re.I)),
    ("point-at", re.compile(r"\b(points?|pointed)\b", re.I)),
    ("look-at", re.compile(r"\b(turns?|turned)\b(?=\s+(?:to|toward|towards|around|back|and|,))|"
                           r"\b(looks?|looked|stares?|stared|gazes?|gazed|glances?|glanced)\s+(?:back\s+|up\s+|down\s+)?"
                           r"(?:at|toward|towards|into)\b|\b(finds?|found|spots?|spotted|sees|saw|notices?|noticed|watch(?:es|ed)|"
                           r"listens?|listened|hears|heard)\b", re.I)),
    ("run", re.compile(r"\b(runs?|ran|rushes|rushed|races|raced|dashes|dashed|charges|charged|flees|fled|hurries|"
                       r"hurried|sprints?|sprinted)\b", re.I)),
    ("move", re.compile(r"\b(walks?|walked|follows?|followed|trails?|trailed|creeps?|crept|strides?|strode|approach(?:es|ed)?|sneaks?|snuck|tiptoes?|"
                        r"steps?\s+(?=forward|closer|back|into|onto|out|toward|towards|inside|aside|through|across|"
                        r"past|over|up|down))|"
                        r"\b(rows?|rowed|sails?|sailed|drives?|drove|rides?|rode|marches|marched|travels?|traveled|"
                        r"travelled|journeys?|journeyed|crosses|crossed|heads?\s+(?:for|to|toward|towards|out|into)|"
                        r"(?:goes|went)\s+(?=to|towards?|into|out|away|home)|sets?\s+out|wanders?|wandered|trudges?|trudged|limps?|limped|hastens?|hastened|descends?|"
                        r"descended|enters?|entered|returns?|returned|arrives?|arrived|crawls?|crawled|swims?|swam|wades?|"
                        r"waded|slips?\s+(?:into|through|past|out)|stumbles?|stumbled)\b", re.I)),
    # What the line has someone do with their body or voice: the verbs the writer uses most, after the ones above.
    ("eat", re.compile(r"\b(eats?|ate|eating|devours?|devoured|swallows?|swallowed|gobbles?|gobbled|gulps?|gulped|"
                       r"munch\w*|chews?|chewed|feasts?\s+on|bites?\s+into|bit\s+into|scoops?\s+up)\b", re.I)),
    ("fall-down", re.compile(r"\b(collapses?|collapsed|faints|fainted|slumps?|slumped|(?<!face )crumpl(?:es?|ed)|topples?|"
                             r"toppled|keels?\s+over|drops?\s+dead|falls?\s+(?:down|dead|limp|lifeless|"
                             r"unconscious|to\s+the\s+(?:ground|floor|earth|grass|sand|snow))|sinks?\s+(?:to|into|down)\s+"
                             r"(?:the\s+)?(?:ground|grass|floor|earth|sand|snow))\b", re.I)),
    ("jump", re.compile(r"(?<!the )(?<!a )(?<!his )(?<!her )(?<!one )(?<!single )(?<!great )\b(leaps?|leapt|leaped|jumps?|jumped|vaults?|vaulted|springs?\s+(?:up|"
                        r"forward|at|to)|sprang)\b|\blaunch(?:es|ed)\s+(?:himself|herself|themselves)\b", re.I)),
    ("climb", re.compile(r"\b(climbs?|climbed|clambers?|clambered|scrambles?|scrambled|scales?|scaled|ascends?|"
                         r"ascended)\b", re.I)),
    ("reach", re.compile(r"\b(reach(?:es|ed|ing)?|stretch(?:es|ed)?\s+(?:out|toward|towards|for)|gropes?|groped|"
                         r"lunges?|lunged|touch(?:es|ed))\b", re.I)),
    # Speech: someone tells, asks, refuses or sings to someone.
    ("talk-to", re.compile(r"\b(says?|said|tells?|told|asks?|asked|argues?|argued|admits?|admitted|explains?|explained|"
                           r"warns?|warned|orders?|ordered|demands?|demanded|refuses?|refused|announces?|announced|"
                           r"declares?|declared|commands?|commanded|pleads?|pleaded|begs?|begged|promises?|promised|"
                           r"answers?|answered|repl(?:y|ies|ied)|whispers?|whispered|shouts?|shouted|cries|speaks?|spoke|"
                           r"greets?|greeted|invites?|invited|welcomes?|welcomed|reminds?|reminded|bargains?|bargained|"
                           r"insists?|insisted|protests?|protested|agrees?|agreed|proposes?|"
                           r"proposed|swears?|swore|vows?|vowed)\b", re.I)),
]
# Actions that already show each verb: the staging did its job.
DONE = {"open": {"open"}, "close": {"close"}, "give": {"give"}, "pick-up": {"pick-up", "carry"},
        "throw": {"throw"}, "drop": {"drop", "drop-into", "put-down"}, "drink": {"drink", "eat"},
        "hold-up": {"hold-up", "celebrate"}, "play": {"hold-up"}, "embrace": {"embrace"}, "kneel": {"kneel"},
        "sit": {"sit"}, "bow": {"bow"}, "pray": {"pray"}, "cower": {"cower", "recoil"}, "strike": {"strike", "knock-back", "grapple"}, "shoot": {"shoot"}, "point-at": {"point-at"},
        "look-at": {"look-at", "look-into"}, "eat": {"eat", "drink"}, "fall-down": {"fall-down", "knock-back", "sleep"},
        "jump": {"jump"}, "climb": {"climb"}, "reach": {"reach", "pick-up"}, "talk-to": {"talk-to"}, "run": {"run-to", "move", "walk-to", "climb"},
        "move": {"walk-to", "run-to", "move", "climb"}}
LENGTH = {"open": 0.7, "close": 0.6, "give": 1.1, "pick-up": 0.9, "throw": 0.7, "drop": 0.7, "drink": 1.6,
          "hold-up": 0.75, "play": 1.6, "embrace": 2.0, "kneel": 0.6, "sit": 0.7, "bow": 1.5, "pray": 2.0,
          "cower": 0.4, "strike": 1.2, "point-at": 0.8, "look-at": 0.6, "run": 1.1, "move": 1.6, "eat": 2.0,
          "fall-down": 0.9, "jump": 0.7, "climb": 1.6, "reach": 1.0, "talk-to": 2.2, "shoot": 1.6}
# Verbs aimed at someone or something: they need a target, and the camera frames the doer with it.
AIMED = {"point-at", "look-at", "embrace", "strike", "reach", "talk-to", "shoot"}
BOWS = {"bow", "gandiva"}
SHOOT_RELEASE = 0.72  # where in a shot the string is let go (the animator's timeline.ts SHOOT_RELEASE)
# Kneeling, sitting or praying beside someone: the person moves next to them first.
BESIDE = re.compile(r"\b(beside|by|next to|over|before|at)\s+(her|him|them|[A-Z][\w-]+)", re.I)
INSTRUMENTS = {"lyre", "flute", "horn", "conch", "guitar", "drum", "violin", "tambourine"}
# Verbs whose object is held in a hand: "Perseus raises his shield", "Orpheus strums his lyre".
HAND = re.compile(r"\b(raises?|raised|lifts?|lifted|holds?|held|grips?|gripped|clutch\w*|carries|carried|wields?|"
                  r"wielded|draws?|drew|swings?|swung|strums?|strummed|plays?|played|plucks?|plucked|brandish\w*|"
                  r"tilts?|tilted|hoists?|hoisted|waves?|waved|blows?|blew|eats?|ate|devours?|devoured|bites?\s+into|"
                  r"scoops?\s+up)\s+((?:[\w'’-]+[\s,]+){0,3}[\w'’-]+)",
                  re.I)
HELD_MAX = 270  # a spear or trident, held upright; anything taller is not carried
# Small gestures the added action replaces when they overlap it; moves, emotions and effects stay.
GESTURES = {"nod", "shrug", "wave", "point-at", "look-at", "talk-to", "think", "lower-arm", "reach", "bow", "pray",
            "celebrate", "pose"}
RELEASE = re.compile(r"\b(pour|escape|fly|flies|flew|rush|spill|stream|burst|swarm|spread|rise|rose)\w*\b", re.I)
DRINKWARE = {"goblet", "horn", "cup", "bowl", "jar", "pot"}
SMALL = 70
SLOT_X = {"far-left": 120 / 1280, "left": 300 / 1280, "center-left": 470 / 1280, "center": 0.5,
          "center-right": 810 / 1280, "right": 980 / 1280, "far-right": 1160 / 1280}
REACH = 0.12  # how far (in stage widths) a person can reach without walking


def _x(at):
    return SLOT_X.get(at, 0.5) if isinstance(at, str) else float(at.get("x", 0.5)) if isinstance(at, dict) else 0.5


# A verb inside a choice, a duty, a warning or a denial has not happened: "she must decide: obey, or lift the lid",
# "never open the box", "if he drinks". Acting it would show the story's turn a line early.
UNREAL = re.compile(r"\b(must|should|could|would|might|may|shall|if|unless|whether|never|not|don't|doesn't|"
                    r"didn't|cannot|can't|won't|decide\w*|tempted|wants?|wanted|longs?|dares?|forbid\w*|warns?|"
                    r"warned|or|to)\b\s*(?:\w+\s+){0,3}$", re.I)  # whole words: "Orpheus" is not "or"


def hypothetical(narration, start):
    """True when the clause before a verb makes it a choice, a duty or a denial rather than something done."""
    clause = re.split(r"[.;!?]", narration[:start])[-1]
    return bool(UNREAL.search(clause))


def find_verbs(narration):
    """Every actable verb of the line as (action, matched word, position), earliest first; at the same word the
    list's order wins (open over hold-up)."""
    found = [(m.start(), rank, action, m.group(0).split()[0]) for rank, (action, regex) in enumerate(VERBS)
             for m in regex.finditer(narration or "") if not hypothetical(narration, m.start())]
    return [(action, word, start) for start, _, action, word in sorted(found)]


def find_verb(narration):
    """(action, matched word, position) of the line's first actable verb, or None."""
    return (find_verbs(narration) or [None])[0]


def _subject(scene, narration, position):
    """Who does the verb: the person named last before it in the same clause ("Eurydice dies, and Orpheus falls to
    his knees": Orpheus). None when the clause names no one before the verb."""
    clause_start = max(narration.rfind(c, 0, position) for c in (",", ";", ":", ".", " and ", " while ", " as "))
    clause = narration[max(0, clause_start):position]
    found = [(m.start(), a) for a in scene.get("actors", []) if not a.get("hidden")
             for m in [re.search(rf"\b{re.escape(a['id'].replace('-', ' '))}\b(?!'s|’s)", clause, re.I)] if m]
    return max(found, key=lambda f: f[0])[1] if found else None


def _lead(scene, narration, hint):
    actors = [a for a in scene.get("actors", []) if not a.get("hidden")]
    ids = [a["id"] for a in actors]
    beat = hint.get("beat") or {}
    named = beat.get("who")
    for who in ([named] if isinstance(named, str) else named or []):
        if who in ids:
            return next(a for a in actors if a["id"] == who)
    text = (narration or "").lower()
    spoken = sorted((text.find(i.replace("-", " ")), a) for i, a in zip(ids, actors) if i.replace("-", " ") in text)
    if spoken:
        return spoken[0][1]
    return actors[0] if actors else None


def _named(narration, cid, skip=()):
    """Where the line names this cast member as a person, or -1. A possessive counts when it is the person's own
    presence or act ("Eurydice's footsteps", "Eurydice's return"), not when it owns an object ("Athena's shield")."""
    import extras
    words = [cid.replace("-", " ")] + [w for w in cid.split("-") if len(w) > 3 and w not in GENERIC and w not in skip]
    for word in words:
        for m in re.finditer(rf"\b{re.escape(word)}\b(?:['’]s\s+(\w+))?", narration or "", re.I):
            if not m.group(1) or not extras.owned_thing(m.group(1)):
                return m.start()
    return -1


GENERIC = {"king", "queen", "god", "goddess", "lord", "lady", "the", "great", "young", "old"}
MAX_ACTORS = 7
STAGE_CAPACITY = 10
OPEN_SLOTS = ("center-right", "center-left", "right", "left", "center", "far-right", "far-left")

GROUPS = {
    "pandavas": r"pandavas",
    "kauravas": r"kauravas",
    "brothers": r"(?:(?:the|his|her|their)\s+)?(?:(?:two|three|four|five|six|seven)\s+)?brothers",
    "husbands": r"husbands",
    "sons": r"(?:(?:the|his|her|their)\s+)?sons",
    "sages": r"sages|rishis",
    "gods": r"gods|deities",
    "vanaras": r"vanaras|monkeys",
    "army": r"army|troops|soldiers|warriors|guards",
}

PANDAVAS = ("yudhishthira", "yudhisthira", "bhima", "bheema", "arjuna", "arjun", "nakula", "sahadeva", "sahadev")
KAURAVAS = ("duryodhana", "duryodhan", "duhshasana", "dushasana", "vikarna")


def group_members(group, cast, narration=""):
    """Resolve collective names through explicit cast membership and familiar roles."""
    def belongs(cid, look):
        words = set(cid.split("-"))
        pandava = bool(words.intersection(PANDAVAS))
        if group == "brothers" and pandava:
            # When the line names a different family, use that family's cast metadata.
            return not any(_named(narration, name) >= 0 and not set(name.split("-")).intersection(PANDAVAS)
                           and "brothers" in other.get("groups", []) for name, other in cast.items())
        if group in look.get("groups", []):
            return True
        return {
            "pandavas": pandava,
            "kauravas": bool(words.intersection(KAURAVAS)),
            "husbands": pandava and any("draupadi" in name.split("-") for name in cast),
            "brothers": "brother" in words,
            "sons": "son" in words or bool(re.search(r"\bson of\b", look.get("role", ""), re.I)),
            "sages": bool(words & {"sage", "rishi", "drona", "dronacharya", "vyasa", "narada", "vashishta", "vishvamitra"}),
            "gods": bool(gods.DIVINE.search(cid)) or "ares" in words,
            "vanaras": look.get("head") == "monkey" or bool(words & {"vanara", "monkey"}),
            "army": bool(words & {"soldier", "guard", "trooper", "warrior"}),
        }[group]

    return [cid for cid, look in cast.items() if not look.get("extra") and "creature" not in look and belongs(cid, look)]


def title_holder(title, cast):
    holders = [cid for cid, look in cast.items()
               if re.search(rf"\b{title}\b", look.get("role", ""), re.I) or title in cid.split("-")]
    if len(holders) > 1:
        # An unqualified title usually names the earthly ruler when another holds a divine title.
        holders = [cid for cid in holders if not re.search(
            rf"\b{title} of (?:the )?(?:gods|goddesses|deities|heaven)\b", cast[cid].get("role", ""), re.I)]
    return holders[0] if len(holders) == 1 else None


def mentions(narration, cast):
    """Cast ids in mention order, including collective references."""
    from spectacle import VEHICLE_WORDS

    import casting
    # A bare "child" in a figure's id names that figure only when it is the story's own young character, and the
    # grown name of a character cast twice (adult and child) names one version only (casting.resolve_mentions).
    lead = casting.young_lead(cast)
    young = casting.variants(cast)
    positions = {cid: start for cid, look in cast.items()
                 if not look.get("extra") and (start := _named(
                     narration, cid, skip=(set(casting.CHILD_NOUNS) if lead and cid != lead else set())
                     | (set(cid.split("-")) - set(casting.CHILD_NOUNS) if cid in young else set()))) >= 0}
    import gods
    for cid, look in cast.items():
        entry = gods.ICONOGRAPHY.get(look.get("iconography"))
        if not entry or look.get("extra") or cid in positions:
            continue
        names = [look["iconography"].replace("-", " "), *entry["aliases"]]
        aliases = "|".join(re.escape(name) for name in sorted(names, key=len, reverse=True))
        if match := re.search(rf"\b(?:{aliases})\b", narration or "", re.I):
            positions[cid] = match.start()
    for title in ("king", "queen"):
        if (match := re.search(rf"\bthe {title}\b", narration or "", re.I)) and (cid := title_holder(title, cast)):
            positions.setdefault(cid, match.start())
    for group, words in GROUPS.items():
        if match := re.search(rf"\b(?:{words})\b", narration or "", re.I):
            for cid in group_members(group, cast, narration):
                positions.setdefault(cid, match.start())
    for cid, look in cast.items():
        if look.get("extra"):
            continue
        for group in look.get("groups", []):
            if group not in GROUPS and (match := re.search(rf"\b{re.escape(group.replace('-', ' '))}\b", narration, re.I)):
                positions.setdefault(cid, match.start())
        if re.search(rf"\b{re.escape(cid.replace('-', ' '))}['’]s\s+(?:[\w-]+\s+){{0,3}}"
                     + VEHICLE_WORDS.pattern, narration, re.I):
            positions.setdefault(cid, re.search(rf"\b{re.escape(cid.replace('-', ' '))}\b", narration, re.I).start())
    positions = casting.resolve_mentions(narration, cast, positions)
    absent = offstage(narration, cast)
    return sorted((cid for cid in positions if cid not in absent), key=positions.get)


PLACE_NOUN = r"(?:house|home|abode|palace|temple|hall|court|kingdom|realm|gate|door|shrine|castle|cave|domain)"
ABSENCE = r"(?:is|was|are|were|remains?|stays?)\s+(?:still\s+)?(?:away|absent|elsewhere|gone)"
DEPARTURE = re.compile(r"\b(?:departs?|departed|leaves?|left|sets? out|set out|walks? away|walked away|"
                       r"(?:goes|went|heads?|headed)\s+(?:to|towards?|for|away|out|home))\b", re.I)


def offstage(narration, cast):
    """Recognize explicit absence, destination owners and names only mentioned in quoted speech."""
    spoken = re.sub(r'"[^"]*"|“[^”]*”|(?<!\w)\x27.*?\x27(?!\w)|‘.*?’(?!\w)', " ", narration)
    absent = set()
    for cid, look in cast.items():
        names = [re.escape(cid.replace("-", " "))]
        names.extend(re.escape(word) for word in cid.split("-") if len(word) > 3 and word not in GENERIC)
        name = "(?:" + "|".join(names) + ")"
        if not re.search(rf"\b{name}\b", narration, re.I):
            continue
        indirect = (rf"\b{name}['’]s\s+(?:own\s+)?{PLACE_NOUN}\b|"
                    rf"\b{name}\s+{ABSENCE}\b")
        if gods.is_divine(cid, look):
            indirect += (rf"|\b(?:says?|said|declares?|declared|vows?|vowed|promises?|promised)\b[^.!?]*?"
                         rf"\b(?:give|send|offer|sacrifice)\b[^.!?]*?\bto\s+(?:the\s+)?{name}\b")
        physical = re.sub(indirect, " ", spoken, flags=re.I)
        if physical != narration and not re.search(rf"\b{name}\b", physical, re.I):
            absent.add(cid)
    return absent


def hook_subject(narration, cast):
    match = re.match(r"\s*(?:imagine|picture(?: this)?|what if|suppose)[:,]?\s+(?:a|an|the)\s+"
                     r"(?:young\s+|old\s+)?(boy|girl|child|king|queen|woman|man|god|goddess)\b", narration, re.I)
    if not match:
        return None
    kind = match[1].lower()
    rig_kinds = {"boy": {"child"}, "girl": {"child"}, "child": {"child"}, "woman": {"woman"},
                 "man": {"man", "elder", "large", "slim"}}
    matches = []
    for cid, look in cast.items():
        if look.get("extra") or look.get("creature"):
            continue
        role = look.get("role", "")
        rig = look.get("rig")
        if kind in rig_kinds:
            fits = rig in rig_kinds[kind]
        elif kind in {"god", "goddess"}:
            fits = gods.is_divine(cid, look) and (rig == "woman") == (kind == "goddess")
        else:
            fits = bool(re.search(rf"\b{kind}\b", f"{cid} {role}", re.I))
        if fits and not (kind in {"boy", "girl"} and re.search(
                r"\b" + ("girl|daughter" if kind == "boy" else "boy|son") + r"\b", role, re.I)):
            matches.append(cid)
    return next((cid for cid in matches if re.search(r"\b(?:protagonist|main character|heroine|hero)\b",
                                                    cast[cid].get("role", ""), re.I)),
                matches[0] if len(matches) == 1 else None)


def cast_line(scene, narration, cast, companions=(), down=(), *, limit=MAX_ACTORS):
    """Puts everyone the line names in the scene: "Hades raises a hand toward Eurydice" needs Eurydice on screen.
    Returns the ids added. Creatures are props, so they are left to the staging."""
    if not isinstance(scene, dict) or "graphic" in scene:
        return []
    actors = scene.setdefault("actors", [])
    present = {a["id"] for a in actors}
    down = set(down) | offstage(narration, cast)
    named = [cid for cid in dict.fromkeys([*mentions(narration, cast), *companions])
             if cid in cast and cid not in present and cid not in down and "creature" not in cast[cid]]
    added = []
    for cid in named:
        if len(actors) >= limit:
            break
        taken = [_x(a.get("at")) for a in actors] + [_x(p.get("at")) for p in scene.get("props", [])
                                                     if not p.get("on")]
        slot = next((s for s in OPEN_SLOTS if all(abs(SLOT_X[s] - x) > 0.12 for x in taken)), "center-right")
        lead = actors[0]["id"] if actors else None
        actors.append({"id": cid, "at": slot, **({"facing": lead} if lead else {})})
        if cast[cid].get("giant"):
            actors[-1]["scale"] = gods.GIANT_SCALE
        added.append(cid)
    return added


def hold_named(scene, narration, catalog, lead):
    """Puts the object the line has someone use in their hand: "raises his shield", "strums his lyre". Returns the
    prop id, or None when the line names no such object, the hand is full, or someone else holds it."""
    if lead.get("holding") or lead.get("pose") == "fly":
        return None
    props = catalog["props"]
    for m in HAND.finditer(narration or ""):
        if hypothetical(narration, m.start()):
            continue
        # The object is one of the next few words: "raises his polished shield".
        nouns = [w.lower().strip(",") for w in re.findall(r"[\w-]+", m.group(2))]
        kind = next((k for noun in nouns for k in (noun, noun.rstrip("s")) if k in props and k != "icon"), None) \
            or patterns.object_kind(m.group(0), catalog)
        if not kind or props[kind].get("height", 999) > HELD_MAX or props[kind].get("floats"):
            continue
        held = {a.get("holding") for a in scene.get("actors", [])}
        # "draws his bow" takes up the scene's bow, whichever bow it is (a plain bow, Arjuna's Gandiva).
        same = BOWS if kind in BOWS else {kind}
        existing = next((p for p in scene.get("props", []) if p.get("kind") in same), None)
        if existing and existing["id"] in held:
            return None
        if existing:
            existing.pop("on", None)
            existing["at"] = lead.get("at")
            pid = existing["id"]
        else:
            pid = f"{lead['id']}-{kind}"
            scene.setdefault("props", []).append({"id": pid, "kind": kind, "at": lead.get("at")})
        lead["holding"] = pid
        return pid
    return None


def _aim(scene, narration, position, catalog, lead, anyone=True):
    """Who or what a verb is aimed at: the next person the line names, then a named thing, then (for a look or a
    point, not a walk) anyone there."""
    others = [a for a in scene.get("actors", []) if a["id"] != lead["id"] and not a.get("hidden")]
    after = sorted((i, a["id"]) for a in others for i in [_named(narration[position:], a["id"])] if i >= 0)
    if after:
        return after[0][1]
    kind = patterns.object_kind(narration[position:], catalog)
    words = set(re.findall(r"[a-z]+", narration[position:].lower()))
    thing = next((p["id"] for p in scene.get("props", []) if p.get("kind") == kind or p.get("kind") in words), None)
    return thing or (others[0]["id"] if others and anyone else None)


def _target(scene, action, narration, catalog, lead):
    """The prop the verb acts on: the named kind first, then any that fits the action."""
    props = scene.get("props", [])
    named = patterns.object_kind(narration, catalog)
    parts = lambda p: catalog["props"].get(p.get("kind"), {}).get("parts", [])
    height = lambda p: catalog["props"].get(p.get("kind"), {}).get("height", 999)
    held = lead.get("holding")
    if action in ("open", "close"):
        fits = [p for p in props if "lid" in parts(p) or "door" in parts(p)]
    elif action == "pick-up":
        holders = {a.get("holding") for a in scene.get("actors", [])}
        fits = [p for p in props if height(p) <= SMALL and p["id"] not in holders and not p.get("on")]
    else:
        fits = [p for p in props if p["id"] == held]
        if action == "drink":
            fits = [p for p in fits if p.get("kind") in DRINKWARE]
    fits.sort(key=lambda p: (p.get("kind") != named, abs(_x(p.get("at")) - _x(lead.get("at")))))
    return fits[0] if fits else None


def _moment(scene, word, position, narration, length):
    """When the verb is spoken: the scene's key if it is this word, else its share of the line."""
    duration = float(scene["duration"])
    key = scene.get("key") or {}
    if key.get("word", "").lower() == word.lower():
        t = float(key["t"])
    else:
        t = duration * (0.15 + 0.7 * position / max(1, len(narration)))
    return round(min(max(0.4, t), duration - length - 0.3), 2)


EXPRESSIONS = (
    ("shock", re.compile(r"\b(?:jaw (?:drops?|dropped)|eyes (?:widen|widened)|gasps?|gasped)\b", re.I)),
    ("sad", re.compile(r"\b(?:weeps?|wept|weeping|tears(?!\s+(?:off|through|into|away)))\b", re.I)),
    ("happy", re.compile(r"\b(?:smiles?|smiled)\b", re.I)),
    ("angry", re.compile(r"\b(?:glares?|glared)\b", re.I)),
)
SHIMMER = re.compile(r"\b(?:(?:begins?|began|starts?|started)\s+to\s+)?"
                     r"(?:shimmers?|glows?|blazes?\s+gold(?:en)?)\b", re.I)


def _reaction_actor(scene, narration, position, hint, *, shimmer=False):
    # Possessive subjects are common here ("her jaw", "the hound's fur").
    start = max(narration.rfind(mark, 0, position) for mark in (".", ";", "!", "?", ",", " and ", " as "))
    clause = narration[max(0, start):position]
    visible = [a for a in scene["actors"] if not a.get("hidden")]
    from story import FORM_ALIASES

    named = [(max(_named(clause, alias) for alias in (a["id"], *FORM_ALIASES.get(a["id"], ()))), a)
             for a in visible]
    named = [(index, a) for index, a in named if index >= 0]
    if named:
        return max(named, key=lambda entry: entry[0])[1]
    if shimmer and not re.search(r"\b(?:he|she|it|they|his|her|its|their)\b", clause, re.I):
        return None
    return next((a for a in visible if a["id"] == scene.get("speaker")), None) or _lead(scene, narration, hint)


def _reactions(scene, narration, hint):
    timeline = scene.setdefault("timeline", [])
    added = []
    cues = sorted((m.start(), m.group(), emotion) for emotion, pattern in EXPRESSIONS
                  for m in pattern.finditer(narration) if not hypothetical(narration, m.start()))
    for position, phrase, emotion in cues:
        actor = _reaction_actor(scene, narration, position, hint)
        if actor is None:
            continue
        key = scene.get("key", {}).get("word", "").lower()
        word = key if key in phrase.lower().split() else phrase.split()[-1]
        at = position + phrase.lower().rfind(word.lower())
        t = max(0, _moment(scene, word, at, narration, 0.25))
        occurrence = len(re.findall(rf"\b{re.escape(word)}\b", narration[:at], re.I))
        action = {"t": t, "do": "emote", "who": actor["id"], "emotion": emotion,
                  "cue": [word.lower(), occurrence]}
        timeline[:] = [a for a in timeline if a.get("who") != actor["id"] or a["do"] != "emote" or a in added]
        timeline.append(action)
        added.append(action)
    for match in SHIMMER.finditer(narration):
        if hypothetical(narration, match.start()):
            continue
        actor = _reaction_actor(scene, narration, match.start(), hint, shimmer=True)
        if actor and not any(a["do"] == "shimmer" and a.get("who") == actor["id"] for a in timeline):
            action = {"t": 0, "do": "shimmer", "who": actor["id"]}
            timeline.append(action)
            added.append(action)
    return added[0]["do"] if added else None


MAX_TRIES = 3


def act_line(scene, narration, hint, catalog):
    """Adds the line's verb to a staged scene that does not act it yet. Returns the action added, or None. When the
    first verb cannot be acted here (a swing with no one to hit) the next verb of the line is tried, so "swings his
    axe and collapses" still shows the collapse."""
    if not isinstance(scene, dict) or scene.get("graphic") or not scene.get("actors"):
        return None
    reaction = _reactions(scene, narration, hint)
    found_verbs = find_verbs(narration)
    departure = next((found for found in found_verbs if found[0] == "move"
                      and DEPARTURE.match(narration, found[2]) and _subject(scene, narration, found[2])), None)
    if departure:
        result = _act(scene, narration, hint, catalog, departure)
        if result:
            return result
    for found in found_verbs[:MAX_TRIES]:
        shown = {a.get("do") for a in scene.get("timeline", [])} & DONE[found[0]]
        result = _act(scene, narration, hint, catalog, found)
        if result or shown:
            return result or reaction
    return reaction


def _act(scene, narration, hint, catalog, found):
    action, word, position = found
    timeline = scene.setdefault("timeline", [])
    lead = _subject(scene, narration, position) or _lead(scene, narration, hint)
    if lead:
        hold_named(scene, narration, catalog, lead)
    done = next((a for a in timeline if a.get("do") in DONE[action]
                 and (action in ("open", "close") or a.get("who") in (None, lead and lead["id"]))), None)
    if done:
        return reinforce(scene, done, action, narration, position, hint)
    if not lead or lead.get("pose") == "fly":
        return None
    if action in LENGTH and action not in DONE_BY_OBJECT:
        return act_body(scene, action, word, position, narration, catalog, lead)
    receiver = None
    if action == "give":
        receiver = next((a for a in scene["actors"] if a["id"] != lead["id"] and not a.get("hidden")), None)
        if not receiver:
            return None
    target = _target(scene, action, narration, catalog, lead)
    if not target:
        return None
    length = LENGTH[action]
    if float(scene["duration"]) < length + 1.2:
        return None
    t = _moment(scene, word, position, narration, length)
    part = "lid" if "lid" in catalog["props"].get(target["kind"], {}).get("parts", []) else "door"
    added = []
    # Out of reach: walk to the object first, if there is time; otherwise start beside it.
    far = action in ("open", "close", "pick-up") and abs(_x(target.get("at")) - _x(lead.get("at"))) > REACH
    if far:
        if t >= 1.6:
            added.append({"t": round(t - 1.4, 2), "do": "walk-to", "who": lead["id"], "target": target["id"],
                          "duration": 1.1})
        else:
            side = -0.07 if _x(lead.get("at")) < _x(target.get("at")) else 0.07
            lead["at"] = {"x": round(min(0.95, max(0.05, _x(target.get("at")) + side)), 3), "y": 620 / 720}
    if action in ("open", "close"):
        if action == "close":
            target.setdefault("state", {})[part] = "open"
        added.append({"t": round(t - 0.3, 2), "do": "reach", "who": lead["id"], "target": f"{target['id']}.{part}",
                      "duration": 0.5})
        added.append({"t": t, "do": action, "who": f"{target['id']}.{part}", "duration": length})
        if action == "open" and RELEASE.search(narration[position:]) and \
                not any(a.get("do") == "effect" for a in timeline):
            added.append({"t": round(t + length * 0.6, 2), "do": "effect", "kind": "smoke",
                          "from": f"{target['id']}.{part}", "amount": 14})
    elif action == "pick-up":
        added.append({"t": t, "do": "pick-up", "who": lead["id"], "target": target["id"], "duration": length})
    elif action == "give":
        added.append({"t": t, "do": "give", "who": lead["id"], "to": receiver["id"], "duration": length})
    elif action == "throw":
        side = "far-right" if _x(lead.get("at")) < 0.5 else "far-left"
        added.append({"t": t, "do": "throw", "who": lead["id"], "to": side, "duration": length})
    else:
        added.append({"t": t, "do": action, "who": lead["id"], "duration": length})
    start, end = added[0]["t"] - 0.2, t + length + 0.2
    # The added action owns the lead's arms while it plays: overlapping small gestures go.
    timeline[:] = [a for a in timeline if not (a.get("who") == lead["id"] and a.get("do") in GESTURES
                                               and start <= float(a.get("t", 0)) <= end)]
    timeline.extend(added)
    timeline.sort(key=lambda a: a["t"])
    # Frame the doer with what they act on (or whom they give to) from just before the verb until it lands.
    frame = [lead["id"], receiver["id"] if receiver else target["id"]]
    shot = "medium" if receiver else "close"
    camera = scene.setdefault("camera", [{"t": 0, "shot": "medium"}])
    cut = round(max(0.0, t - 0.6), 2)
    camera[:] = [k for k in camera if not (cut - 0.4 < float(k["t"]) <= t + length + 0.3)]
    if not camera or cut < 0.5:
        camera[:] = [k for k in camera if float(k["t"]) > t + length + 0.3]
        camera.insert(0, {"t": 0, "shot": shot, "frame": frame})
    else:
        camera.append({"t": cut, "shot": shot, "frame": frame, "ease": "cut"})
    camera.sort(key=lambda k: k["t"])
    if not scene.get("key"):
        scene["key"] = {"t": t, "word": word, "pattern": None}
    return action


DONE_BY_OBJECT = {"open", "close", "give", "pick-up", "throw", "drop", "drink", "hold-up"}


def act_body(scene, action, word, position, narration, catalog, lead):
    """The everyday verbs: someone moves, kneels, turns to someone, plays. Returns the action added, or None."""
    length = LENGTH[action]
    if float(scene["duration"]) < length + 1.0:
        return None
    t = _moment(scene, word, position, narration, length)
    me = lead["id"]
    aim = _aim(scene, narration, position, catalog, lead, anyone=action in AIMED) \
        if action in AIMED | {"move", "run", "climb"} else None
    if word.lower().startswith(("follow", "trail")):
        # Following someone: walk after them, whether the line names them before or after the verb.
        others = [a for a in scene.get("actors", []) if a["id"] != me and not a.get("hidden")]
        named = sorted((i, a["id"]) for a in others for i in [_named(narration, a["id"])] if i >= 0)
        aim = named[0][1] if named else (others[0]["id"] if others else aim)
    added = []
    if action in AIMED:
        if not aim:
            return None
        if action == "strike":
            other = next((a for a in scene["actors"] if a["id"] == aim), None)
            lead["facing"] = aim
            added.append({"t": t, "do": "strike", "who": me, "duration": length})
            hit = round(t + 0.6 * length, 2)  # the engine's swing lands at about 60%
            if other:
                if abs(_x(other.get("at")) - _x(lead.get("at"))) > REACH * 2:
                    side = -0.1 if _x(lead.get("at")) < _x(other.get("at")) else 0.1
                    lead["at"] = {"x": round(min(0.95, max(0.05, _x(other.get("at")) + side)), 3), "y": 620 / 720}
                added.append({"t": hit, "do": "stagger", "who": aim, "duration": 0.8})
            else:
                added.append({"t": hit, "do": "effect", "kind": "smoke", "from": aim, "amount": 12})
        elif action == "shoot":
            # The bow goes in the archer's hand, and the string is let go on the verb's word.
            held = next((p for p in scene.get("props", []) if p["id"] == lead.get("holding")), None)
            if held and held.get("kind") not in BOWS:
                return None
            if not held:
                bow = next((p for p in scene.get("props", []) if p.get("kind") in BOWS
                            and p["id"] not in {a.get("holding") for a in scene["actors"]}), None)
                if not bow:
                    bow = {"id": f"{me}-bow", "kind": "bow", "at": lead.get("at")}
                    scene.setdefault("props", []).append(bow)
                bow.pop("on", None)
                bow["at"] = lead.get("at")
                lead["holding"] = bow["id"]
            start = round(max(0.1, t - SHOOT_RELEASE * length), 2)
            lead["facing"] = aim
            added.append({"t": start, "do": "shoot", "who": me, "target": aim, "duration": length})
            other = next((a for a in scene["actors"] if a["id"] == aim), None)
            if other:
                added.append({"t": round(start + SHOOT_RELEASE * length + 0.3, 2), "do": "stagger", "who": aim,
                              "duration": 0.8})
        elif action == "embrace":
            other = next((a for a in scene["actors"] if a["id"] == aim), None)
            if not other:
                return None
            if abs(_x(other.get("at")) - _x(lead.get("at"))) > REACH * 1.5:
                side = -0.08 if _x(lead.get("at")) < _x(other.get("at")) else 0.08
                lead["at"] = {"x": round(min(0.95, max(0.05, _x(other.get("at")) + side)), 3), "y": 620 / 720}
            added += [{"t": t, "do": "embrace", "who": me, "duration": length},
                      {"t": t, "do": "embrace", "who": aim, "duration": length}]
        else:
            added.append({"t": t, "do": action, "who": me, "target": aim, "duration": length})
            if action == "reach":
                added.append({"t": round(t + length + 0.6, 2), "do": "lower-arm", "who": me})
    elif action == "climb":
        # Up something named (a tree, a cliff, a ladder); with nothing to climb it is a walk.
        up = next((p for p in scene.get("props", []) if p["id"] == aim), None)
        if up and not up.get("float"):
            added.append({"t": round(max(0.2, t - 0.3), 2), "do": "climb", "who": me, "target": up["id"]})
        else:
            to = "right" if _x(lead.get("at")) < 0.5 else "left"
            added.append({"t": round(max(0.2, t - 0.3), 2), "do": "move", "who": me, "to": to, "duration": length})
    elif action in ("move", "run"):
        do = "run-to" if action == "run" else "walk-to"
        if aim:
            added.append({"t": round(max(0.2, t - 0.3), 2), "do": do, "who": me, "target": aim, "duration": length})
        else:
            # No destination named: cross the frame toward the open side.
            to = "right" if _x(lead.get("at")) < 0.5 else "left"
            added.append({"t": round(max(0.2, t - 0.3), 2), "do": "move", "who": me, "to": to, "duration": length})
    elif action == "play":
        held = next((p for p in scene.get("props", []) if p["id"] == lead.get("holding")), None)
        if not held or held.get("kind") not in INSTRUMENTS:
            # A song with no instrument in hand is sung to whoever listens.
            listener = _aim(scene, narration, position, catalog, lead, anyone=True)
            if not listener or listener == me or not word.lower().startswith(("sing", "sang")):
                return None
            added.append({"t": t, "do": "talk-to", "who": me, "target": listener, "duration": length})
        else:
            added += [{"t": t, "do": "hold-up", "who": me, "duration": length},
                  {"t": round(t + 0.3, 2), "do": "effect", "kind": "sparkle", "from": held["id"], "amount": 8}]
    else:
        near = BESIDE.search(narration[position:]) if action in ("kneel", "sit", "pray", "bow") else None
        if near:
            word_ = near.group(2).lower()
            others = [a for a in scene["actors"] if a["id"] != me and not a.get("hidden")]
            other = next((a for a in others if _named(word_, a["id"]) >= 0), None) or \
                (others[0] if word_ in ("her", "him", "them") and others else None)
            if other and abs(_x(other.get("at")) - _x(lead.get("at"))) > REACH:
                side = -0.08 if _x(lead.get("at")) < _x(other.get("at")) else 0.08
                lead["at"] = {"x": round(min(0.95, max(0.05, _x(other.get("at")) + side)), 3), "y": 620 / 720}
                lead["facing"] = other["id"]
        added.append({"t": t, "do": action, "who": me, "duration": length})
    timeline = scene["timeline"]
    start, end = added[0]["t"] - 0.2, t + length + 0.2
    clash = GESTURES | ({"walk-to", "run-to", "move"} if action in ("move", "run") else set())
    timeline[:] = [a for a in timeline if not (a.get("who") == me and a.get("do") in clash
                                               and start <= float(a.get("t", 0)) <= end)]
    timeline.extend(added)
    timeline.sort(key=lambda a: a["t"])
    if aim and action in AIMED:
        camera = scene.setdefault("camera", [{"t": 0, "shot": "medium"}])
        cut = round(max(0.0, t - 0.5), 2)
        camera[:] = [k for k in camera if not (cut - 0.4 < float(k["t"]) <= t + length + 0.3)]
        key = {"t": cut, "shot": "medium", "frame": [me, aim]}
        if cut < 0.5 or not camera:
            camera[:] = [k for k in camera if float(k["t"]) > t + length + 0.3]
            camera.insert(0, {**key, "t": 0})
        else:
            camera.append({**key, "ease": "cut"})
        camera.sort(key=lambda k: k["t"])
    if not scene.get("key"):
        scene["key"] = {"t": t, "word": word, "pattern": None}
    return action


def reinforce(scene, done, action, narration, position, hint):
    """The staging acts the verb already; make it read. A close-up on the object alone at that moment becomes a frame
    on the doer with the object (in stills an object-only insert reads as the thing jumping in size and the person
    vanishing), and something said to pour out of what is opened is shown pouring out."""
    who = done.get("who", "")
    thing = who.split(".")[0] if action in ("open", "close") else done.get("target") or done.get("to")
    lead = _lead(scene, narration, hint)
    t = float(done.get("t", 0))
    changed = None
    if lead and thing and thing != lead["id"]:
        for key in scene.get("camera", []):
            on = str(key.get("on", "")).split(".")[0]
            if on == thing and key.get("shot") in ("close", "insert") and abs(float(key["t"]) - t) <= 1.0:
                key.pop("on", None)
                key["frame"] = [lead["id"], thing]  # same tight shot; the frame only widens it to fit both
                changed = action
    if action == "open" and RELEASE.search(narration[position:]) and not any(
            a.get("do") == "effect" and a.get("kind") in ("smoke", "torch-smoke") for a in scene["timeline"]):
        scene["timeline"].append({"t": round(t + 0.4, 2), "do": "effect", "kind": "smoke", "from": who if "." in who
                                  else f"{thing}.lid", "amount": 14})
        scene["timeline"].sort(key=lambda a: a["t"])
        changed = action
    return changed


# Natural pace, matching the animator: stage pixels per second on a 1280-wide stage.
WALK_PX, RUN_PX, PACE_LIMIT, STAGE = 190, 430, 1.15, 1280
TRAVEL = {"walk-to": WALK_PX, "run-to": RUN_PX, "move": WALK_PX}


def pace(scene):
    """Gives every walk and run the time it takes at a natural pace, so no one hurries across the frame: a walk too
    long for its moment starts earlier, and one too long for the scene starts closer to where it ends. The animator
    caps the pace too; this keeps the walk inside the scene and in time with the line."""
    if not isinstance(scene, dict) or scene.get("graphic"):
        return scene
    actors = {a["id"]: a for a in scene.get("actors", [])}
    props = {p["id"]: p for p in scene.get("props", [])}
    end = float(scene.get("duration", 5)) - 0.2
    where = {cid: _x(a.get("at")) for cid, a in actors.items()}
    moved = set()
    for action in sorted(scene.get("timeline", []), key=lambda a: float(a.get("t", 0))):
        who = action.get("who")
        if action.get("do") not in TRAVEL or who not in actors or actors[who].get("pose") == "fly":
            continue
        goal = action.get("target") if action["do"] != "move" else action.get("to")
        if isinstance(goal, dict) or goal is None:
            continue
        goal = str(goal).split(".")[0]
        dest = where.get(goal) if goal in actors else _x(props[goal].get("at")) if goal in props else \
            SLOT_X.get(goal)
        if dest is None:
            continue
        gap = 0.09 if goal in actors else 0.05 if goal in props else 0.0  # the animator stops short of its target
        stop = dest - gap if dest > where[who] else dest + gap
        speed = TRAVEL[action["do"]] * PACE_LIMIT / STAGE
        need = abs(stop - where[who]) / speed
        t = float(action.get("t", 0))
        if need > float(action.get("duration") or 0):
            action["duration"] = round(need, 2)
            if t + need > end:
                action["t"] = t = round(max(0.2, end - need), 2)
            if t + need > end and who not in moved:
                # Still too long for the scene: they start nearer, so the walk is a few calm steps.
                reach = speed * max(0.6, end - t)
                start = stop - reach if stop > where[who] else stop + reach
                actors[who]["at"] = {"x": round(min(0.95, max(0.05, start)), 3), "y": 620 / 720}
                action["duration"] = round(max(0.6, end - t), 2)
        moved.add(who)
        where[who] = stop
    scene.get("timeline", []).sort(key=lambda a: float(a.get("t", 0)))
    return scene


# Plot objects use their own drawable shape regardless of how the draft labelled them.
PLOT_OBJECTS = {
    "mjolnir": ("hammer", r"mj[oö]lnir|(?:stolen |thunder )?hammer"),
    "brisingamen": ("necklace", r"br[ií]singamen|(?:gold(?:en)? )?necklace"),
    "falcon-cloak": ("cloak", r"(?:falcon|feathered) cloak|cloak"),
    "gungnir": ("spear", r"gungnir|spear"),
    "vajra": ("lightning", r"vajra|thunderbolt"),
}
COSTUME_ON = re.compile(
    r"\b(?:pulls? on|puts? on|dons?|wears?|wearing|fastens?|veiled(?=\s+(?:as|in|and)\b|[,.;])(?: (?:as|in))?|"
    r"(?:in|beneath|under)(?=\s+(?:(?:a|the|his|her) )?(?:bride['’]s|bridal) veil)|dress(?:es|ed) (?:as|in)|disguis(?:es|ed) (?:himself |herself )?as)\b\s*([^,.!?;]*)", re.I)
COSTUME_OFF = re.compile(
    r"\b(?:throws? off|tears? off|takes? off|removes?|casts? off|drops?)\s+(?:his |her |the |a )?"
    r"(?:bridal )?(veil|dress|necklace|cloak|robe|armou?r|disguise)\b|\breveals? (?:(?:himself|herself|themselves)|(?:his|her|their) (?:true (?:identity|form)|identity))\b", re.I)
LIFT_VEIL = re.compile(r"\blifts? (?:up )?(?:(?:the|his|her|a) )?veil\b", re.I)
ANIMAL_NAMES = dict(bird="bird", falcon="falcon", eagle="eagle", swan="swan", wolf="wolf",
                    mare="horse", horse="horse", serpent="snake", snake="snake", deer="deer", stag="deer")
_ANIMALS = "|".join(ANIMAL_NAMES)
FLIGHT = re.compile(r"\b(?:flies|flew|flying|soars?|soared|swoops?|swooped)\b", re.I)
FLIGHT_FORM = re.compile(
    r"\b(?:(?P<cloak>(?:(?P<species>falcon|bird|eagle|swan)(?:[- ]feather(?:ed|s)?)?"
    r"|feather(?:ed)?) cloak)|as (?:a|an) (?P<bird>falcon|bird|eagle|swan))\b", re.I)
ANIMAL_CHANGE = re.compile(
    rf"\b(?:(?:{_ANIMALS})\s+(?:form|shape)\b|"
    rf"(?:becomes?|became|turns? into|changes? into|transforms? into|"
    rf"(?:takes?|took|assumes?|assumed) (?:on )?(?:the )?form of)\s+(?:an? |the )?(?:{_ANIMALS})\b)", re.I)
ANIMAL_RETURN = re.compile(
    r"\b(?:lands?|landed|alights?|alighted)\b|\b(?:returns? to|reverts? to|resumes?|regains?|changes? back (?:into|to))"
    r"\s+(?:his|her|their|its|the)\s+(?:own|human|divine|original|true|natural)\s+(?:form|shape)\b", re.I)
HAND_OVER = re.compile(r"\b(?:gives?|gave|hands?|handed|passes?|passed|offers?|offered)\b", re.I)
LAY_IN_LAP = re.compile(r"\b(?:laid|lays?|placed|places?|sets?|set)\b[^.!?]*?\bin\s+(?:(?:his|her|their|the) |[\w-]+['’]s )?lap\b", re.I)
_DRAFT_ANIMALS = "|".join(gods.QUADRUPEDS)
DRAFT_TEAM = re.compile(
    rf"\b(?:(?P<before>{_DRAFT_ANIMALS})[- ]drawn (?:chariot|cart|wagon)|"
    rf"(?:chariot|cart|wagon) (?:drawn|pulled|hauled) by (?:[\w-]+ ){{0,2}}?(?P<after>{_DRAFT_ANIMALS}))\b", re.I)
WEDDING_DELIVERY = re.compile(r"\b(?:brought|carried|bring|carry)\b[^.!?]*\b(?:bless|consecrate)\b", re.I)
TAKE_OBJECT = re.compile(r"\b(?:seizes?|seized|grabs?|grabbed|takes?|took|snatches?|snatched|picks? up)\b", re.I)
STRIKE_DOWN = re.compile(r"\b(?:strikes?(?: down)?|struck(?: down)?|knocks? down|knocked down|fells?|felled|attacks?|attacked|kills?|killed|slays?|slew)\b", re.I)


def costume_pieces(description):
    """Map garments in a dressing cue to rig overlays."""
    pieces = set()
    if re.search(r"\bbrid(?:e|al)\b", description, re.I):
        pieces.update(("veil", "dress"))
    for piece in ("veil", "dress", "necklace", "cloak", "robe", "armour"):
        if re.search(rf"\b{piece if piece != 'armour' else 'armou?r'}\b", description, re.I):
            pieces.add(piece)
    if re.search(r"\blinen\b", description, re.I):
        pieces.add("dress")
    if re.search(r"\b(?:br[ií]singamen|jewels)\b", description, re.I):
        pieces.add("necklace")
    if not pieces and re.search(r"\b(?:beggar|pilgrim|hermit|monk|ascetic|travell?er|old (?:man|woman))\b", description, re.I):
        pieces.update(("robe", "cloak"))
    if not pieces and re.search(r"\b(?:warrior|soldier|guard)\b", description, re.I):
        pieces.add("armour")
    return pieces or {"cloak"}


OBJECT_LOSS = r"gone|missing|stolen|vanished|taken"
OBJECT_BACK = re.compile(r"\b(?:recovers?|recovered|retrieves?|retrieved|reclaims?|reclaimed|"
                         r"returns?|returned|restores?|restored|brings? back|brought back|reappears?|reappeared)\b", re.I)
