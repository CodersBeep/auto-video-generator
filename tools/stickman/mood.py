"""Mood grades for staged scenes (animator world/mood.ts).

The reference video is mostly dark indigo, purple or near-black with warm light glowing from inside the picture,
and daylight is rare. Every staged myth scene gets a mood from its line and the story moment: the animator tints the
sky, ground and figures by it and adds a glow, light layers, vignette and grain. The words are generic: nothing here
names a story. Daylight stays when the line calls for it ("at noon", "bright morning sun").
"""
import re

MOODS = ("day", "dawn", "dusk", "night", "cosmic", "sacred", "dread")
LIGHTS = ("cone", "rays", "ground-glow", "haze-bands")
# The time of day each mood draws its sky at, so stars, moon and sun match the grade.
TIME_OF_MOOD = {"day": "day", "dawn": "dawn", "dusk": "dusk", "night": "night", "cosmic": "night",
                "sacred": "dawn", "dread": "night"}

# (weight 2 words, weight 1 words) per mood; a mood is chosen when its score reaches TURN.
DREAD = (r"curse[sd]?|poison\w*|venom\w*|death|dead|die[sd]?|dying|demons?|monsters?|terror|dread\w*|doom\w*|slain|"
         r"kill\w*|rage|fury|drown\w*|famine|plague|despair|darkness|grief|betray\w*|dies",
         r"fear\w*|dark|cold|angry|anger|danger\w*|shadows?|trap\w*|alone|forgot\w*|silent")
COSMIC = (r"cosmos|cosmic|universe|creation|created|void|heavens?|celestial|eclipse|galax\w*|nebula|eternal\w*|"
          r"ocean of milk|churn\w*|primordial|beginning of (?:time|the world)|the worlds?|realms?",
          r"sky|skies|stars?|moon|sun|clouds?|ether|space|beyond|infinite|endless|rises? above|soar\w*|leap\w*")
SACRED = (r"blessed|blessing|bless|boons?|divine|holy|sacred|prayed|prayer|pray|worship\w*|granted|miracle|"
          r"radiant|glow\w*|golden light|nectar|amrita|immortal\w*|devotees?|offering\w*|shrine|"
          r"appeared in light|halo",
          r"gods?|goddess\w*|temple|honou?r\w*|reward\w*|gift\w*|light|peace\w*|calm|gentle|gently|joy\w*|pleased|"
          r"wisdom|sage|vow|promise\w*")
# Daylight that the line itself asks for.
DAYLIGHT = re.compile(r"\b(?:noon|midday|afternoon|broad daylight|bright (?:day|sun\w*|morning)|sunny|sunlit|"
                      r"sunlight|clear sky|blue sky)\b", re.I)
# Calm everyday daytime: a line with two of these and nothing menacing stays in daylight.
CALM_DAY = re.compile(r"\b(?:village|villagers|market|festival|crowds?|children|play\w*|laugh\w*|joyful|carefree|"
                      r"harvest|fields?|farmers?|cows?|sandy|beach|shore|walk\w*|years (?:later|passed)|grew|garden|"
                      r"orchard|morning|singing|feast\w*)\b", re.I)
NIGHT = re.compile(r"\b(?:night|midnight|moonlit|moonlight|starlit|starry|after dark)\b", re.I)
DUSK = re.compile(r"\b(?:dusk|evening|sunset|twilight|nightfall|setting sun|sun set)\b", re.I)
DAWN = re.compile(r"\b(?:dawn|sunrise|daybreak|first light|rising sun|sun rose|sun rises|at sunrise)\b", re.I)
TURN = 2

# Place ids (or parts of them) that carry a default mood when the line says nothing.
PLACE_MOODS = (
    (re.compile(r"void|space|cosmic"), "cosmic"),
    (re.compile(r"heaven|celestial|svarga|vaikuntha|olympus|asgard|bifrost"), "sacred"),
    (re.compile(r"sky|cloud|from-above"), "dusk"),
    (re.compile(r"temple|palace|hall|throne|shrine|ashram|sanctum|room|court"), "sacred"),
    (re.compile(r"kailash|meru|mount|peak|summit|forest|wood|cave|underworld|hel|hades|tartarus|swamp|jungle|grove|"
                r"dark|pit|well|mine"), "night"),
    (re.compile(r"sea|ocean|river|shore|coast|beach|harbou?r|lake|desert|village|market|field|plain|road|city|camp"),
     "dusk"),
)


def score(line, words):
    strong, weak = (re.compile(rf"\b(?:{w})\b", re.I) for w in words)
    return 2 * len(strong.findall(line)) + len(weak.findall(line))


def explicit(line):
    """A time of day the line states outright, else None."""
    for pattern, mood in ((NIGHT, "night"), (DUSK, "dusk"), (DAWN, "dawn"), (DAYLIGHT, "day")):
        if pattern.search(line):
            return mood
    return None


def by_place(place):
    for pattern, mood in PLACE_MOODS:
        if pattern.search(place or ""):
            return mood
    return "dusk"


def choose(line, place, previous=None, time=None):
    """The mood for one line. `previous` is the mood of the shot before it in the same place: the grade only turns
    when the line gives a reason, so a held place does not flicker between moods."""
    said = explicit(line)
    scores = {"dread": score(line, DREAD), "cosmic": score(line, COSMIC), "sacred": score(line, SACRED)}
    top = max(scores, key=lambda mood: (scores[mood], mood == "dread", mood == "sacred"))
    # Once a place has a mood, one stray word does not turn it: the line has to give a clear reason.
    need = (TURN if previous is None else TURN + 1) + (2 if top == "dread" else 0)
    if scores[top] >= need and said in (None, "dawn", "dusk"):
        return top
    if said:
        return said
    if len(CALM_DAY.findall(line)) >= 2 and scores["dread"] == 0 and time in (None, "day"):
        return "day"
    return previous or (time if time in ("dawn", "dusk", "night") else None) or by_place(place)


def assign(episode):
    """Give every staged story scene a mood (and the time of day that goes with it) unless one is already set.
    Episodes with no tradition are left as they were drawn."""
    if not episode.get("tradition"):
        return
    previous, previous_place = None, None
    for scene in episode["scenes"]:
        if scene.get("graphic") or scene.get("card") or scene.get("replay"):
            previous = previous_place = None
            continue
        setting = scene.setdefault("setting", {})
        place = setting.get("id", "")
        if setting.get("mood") in MOODS:
            previous, previous_place = setting["mood"], place
            continue
        held = previous if place == previous_place else None
        mood = choose(scene.get("narration", ""), place, held, setting.get("time"))
        setting["mood"] = mood
        if not setting.get("image"):
            setting["time"] = TIME_OF_MOOD[mood]
        previous, previous_place = mood, place
