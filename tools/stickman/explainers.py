"""Script-driven inserts, timed independently of camera cues and narration."""
import re
import unicodedata
from functools import lru_cache

import graphics
import verbs

# Geographic positions are approximate; the cosmology uses positions in the illustration.
PLACES = {
    "Norse": {
        "Asgard|Valhalla": (0.43, 0.22), "Vanaheim": (0.23, 0.31), "Alfheim": (0.70, 0.23),
        "Midgard|Earth": (0.48, 0.51), "Jötunheim|Jotunheimr|land of the frost giants": (0.80, 0.44),
        "Nidavellir|Svartalfheim": (0.24, 0.57), "Muspelheim": (0.80, 0.71),
        "Niflheim": (0.25, 0.77), "Helheim": (0.54, 0.77),
    },
    "Indian": {
        "Ayodhya": (82.2, 26.8), "Lanka|Sri Lanka": (80.7, 7.5), "Mount Kailash|Kailash": (81.3, 31.1),
        "Hastinapura|Hastinapur": (78, 29.2), "Kurukshetra": (76.8, 30), "Indraprastha": (77.2, 28.6),
        "Dwarka|Dvaraka": (69, 22.2), "Panchavati": (73.8, 20),
        "Kishkindha": (76.5, 15.3), "Rameswaram|Rameshwaram": (79.3, 9.3),
        "Earth|Bhuloka": None, "Svarga|Swarga": None, "Patala": None, "Mount Meru|Meru": None,
    },
    "Greek": {
        "Ithaca|Ithaka": (20.7, 38.4), "Troy|Ilion|Ilios": (26.2, 39.9), "Olympus|Mount Olympus": (22.4, 40.1),
        "Athens": (23.7, 38), "Crete|Knossos": (25.1, 35.3), "Sparta": (22.4, 37.1),
        "Delphi": (22.5, 38.5), "Corinth": (22.9, 37.9), "Mycenae": (22.8, 37.7),
        "Underworld|realm of Hades": None, "Ogygia": None, "Aeaea": None,
    },
}
INDIAN_REALMS = {
    "Mount Kailash": (0.40, 0.29), "Mount Meru": (0.30, 0.34), "Svarga": (0.73, 0.20),
    "Earth": (0.68, 0.57), "Patala": (0.45, 0.84),
}
VIEWS = {
    "Indian": ((61, 5, 102, 36), {"India", "Sri Lanka", "Pakistan", "Bangladesh", "Nepal", "Bhutan", "Myanmar"}),
    "Greek": ((18, 33, 31, 43), {"Greece", "Turkey", "Albania", "Bulgaria", "Italy", "North Macedonia"}),
}
ROUTE = re.compile(r"\bfrom\s+(?P<origin>[^,.!?;]+?)\s+(?:all the way |back )?(?:to|towards?)\s+(?P<end>[^,.!?;]+)", re.I)
TRAVEL = re.compile(r"\b(?:travels?|travell?ed|travelling|journey\w*|goes|went|rides?|rode|flies|flew|sails?|sailed|march\w*|"
                    r"sets? (?:out|sail)|embarks?|flees?|fled|heads?|headed|returns?|returned|cross\w*|descends?|descended|ascends?|ascended|"
                    r"leaves?|left|walk\w*|carr(?:ies|ied))\b", re.I)
DESTINATION = re.compile(r"\b(?:to|towards?|into|for|reaches|reached|arrives? (?:in|at))\s+([^,.!?;]+)", re.I)
LOCATION = re.compile(r"(?:^|[.!?]\s+)\s*(?:back |high |deep )?(?:in|at|on)\s+([^,.!?;]+)", re.I)
RELATION = re.compile(r"\b(?:(son|daughter|child|mother|father|brother|sister|wife|husband) of|(married|marries|wed) to|"
                      r"(?:married|marries|weds?)(?!\s+to\b))\s+", re.I)
OBJECTS = {
    "hammer": ("Mjölnir", r"mjoll?nir|(?:war )?hammer"),
    "jar": ("Jar", r"jar|amphora|pithos"),
    "necklace": ("Necklace", r"necklace|brisingamen|pendant"),
    "sword": ("Sword", r"sword|blade|weapon"), "bow": ("Bow", r"bow|gandiva"),
    "mace": ("Mace", r"mace|gada"), "spear": ("Spear", r"spear|gungnir"),
    "lightning": ("Thunderbolt", r"thunderbolt|vajra"),
    "boon": ("Boon", r"boon"),
}
OBJECT_ACTION = re.compile(r"\b(?:seiz\w*|grasp\w*|lift\w*|open\w*|steal\w*|stole|stolen|recover\w*|"
                           r"creat\w*|forg\w*|grant\w*|reveal\w*|bestow\w*|bring\w*|brought|"
                           r"vanish\w*|break\w*|broke|hid\w*|lost|miss(?:ing|es)|wield\w*|"
                           r"draws?|drew|choos\w*|find\w*|found|contain\w*|hold\w*|lies|lay)\b", re.I)


def folded(value):
    return "".join(c for c in unicodedata.normalize("NFKD", value) if not unicodedata.combining(c)).casefold()


def registry(tradition):
    return {folded(alias): (names.split("|")[0], point)
            for names, point in PLACES.get(tradition, {}).items() for alias in names.split("|")}


def endpoint(text, places, *, unknown=True):
    """Read a place at the front of a route clause, ignoring prose after the place name."""
    value = re.sub(r"^the\s+", "", text.strip(), flags=re.I)
    normal = folded(value)
    for alias in sorted(places, key=len, reverse=True):
        if re.match(rf"{re.escape(alias)}\b", normal):
            return places[alias]
    if unknown and (name := re.match(r"[A-ZÀ-ÖØ-Þ][\w’'-]*(?: (?:of |the )?[A-ZÀ-ÖØ-Þ][\w’'-]*){0,3}", value)):
        return name[0][:48], None
    return None


def project(tradition, point):
    left, bottom, right, top = VIEWS[tradition][0]
    x, y = point
    return round((x - left) / (right - left), 4), round((top - y) / (top - bottom), 4)


@lru_cache(maxsize=2)
def coastline(tradition):
    """Project nearby Natural Earth outlines once. Borders are omitted in the drawing."""
    (left, bottom, right, top), countries = VIEWS[tradition]
    return [[project(tradition, point) for point in ring] for country in graphics.world()
            if country["name"] in countries for ring in country["rings"]
            if min(x for x, _ in ring) <= right and max(x for x, _ in ring) >= left
            and min(y for _, y in ring) <= top and max(y for _, y in ring) >= bottom]


def route(tradition, start, end, traveler):
    world = tradition.lower() if start[1] and end[1] else "abstract"
    if world in ("indian", "greek"):
        points = [project(tradition, place[1]) for place in (start, end)]
    elif world == "norse":
        points = [start[1], end[1]]
    elif tradition == "Indian" and start[0] in INDIAN_REALMS and end[0] in INDIAN_REALMS:
        world = "indian-cosmic"
        points = [INDIAN_REALMS[start[0]], INDIAN_REALMS[end[0]]]
    else:
        points = [(0.24, 0.64), (0.76, 0.34)]
    realms = ({"realms": [{"label": names.split("|")[0], "x": x, "y": y}
                          for names, (x, y) in PLACES["Norse"].items()]} if world == "norse" else {})
    return {"type": "journey", "world": world, **realms,
            "places": [{"label": place[0], "x": point[0], "y": point[1]} for place, point in zip((start, end), points)],
            **({"land": coastline(tradition)} if world in ("indian", "greek") else {}),
            **({"traveler": traveler} if traveler else {})}


def journey(line, places, location, planned):
    travel = TRAVEL.search(line)
    if travel and not verbs.hypothetical(line, travel.start()):
        explicit = ROUTE.search(line)
        if explicit:
            start, end = [endpoint(explicit[key], places) for key in ("origin", "end")]
            if start and end:
                return start, end
        destination = DESTINATION.search(line, travel.end())
        end = endpoint(destination[1], places) if destination else planned
        if location and end:
            return location, end
    return None


def display(cid, cast):
    return cast[cid].get("name") or cid.replace("-", " ").title()


def relationships(line, cast):
    for clause in re.split(r"[.!?;]|,?\s+and\s+(?=\w+\s+was\b)", line):
        if match := RELATION.search(clause):
            left = verbs.mentions(clause[:match.start()], cast)
            right = verbs.mentions(clause[match.end():], cast)
            if left and right and left[-1] != right[0]:
                yield left[-1], right[0], match[1] + " of" if match[1] else "married to"


def relationship(line, cast):
    edges = list(dict.fromkeys(relationships(line, cast)))[:3]
    people = list(dict.fromkeys(cid for edge in edges for cid in edge[:2]))
    if not edges and re.search(r"\b(?:the (?:five )?pandavas|the (?:two|three|four|five|six) brothers)\b", line, re.I):
        group = "pandavas" if re.search(r"\bpandavas\b", line, re.I) else "brothers"
        people = verbs.group_members(group, cast, line)[:6]
        if len(people) >= 2:
            return {"type": "relationship", "people": people, "edges": [], "group": "Brothers"}
    if edges:
        return {"type": "relationship", "people": people,
                "edges": [{"from": a, "to": b, "label": label.lower()} for a, b, label in edges]}


def closeup(scene, cast):
    line = folded(scene["narration"])
    props = {prop["kind"] for prop in scene.get("props", [])}
    for kind, (label, words) in OBJECTS.items():
        match = re.search(rf"\b(?:{words})\b", line)
        if not match:
            continue
        clause = re.split(r"[,.!?;]", line[:match.start()])[-1]
        after = re.split(r"[,.!?;]", line[match.end():])[0]
        if not OBJECT_ACTION.search(clause + " " + after) and not re.search(r"\b(?:was|is|lay)\b", after):
            continue
        if match[0] == "weapon":
            kind = next((item for item in ("sword", "bow", "mace", "spear", "hammer") if item in props),
                        next((cast[a["id"]].get("item") for a in scene.get("actors", [])
                              if cast.get(a["id"], {}).get("item") in OBJECTS), "sword"))
            label = "Weapon"
        elif kind == "hammer" and "hammer" in match[0]:
            label = "Hammer"
        return {"type": "object", "kind": kind, "label": label}


LENGTHS = {"journey": 4, "relationship": 3.5, "object": 2.6, "intro": 2.5}
MIN_LENGTHS = {"journey": 3, "relationship": 3, "object": 2, "intro": 2.5}
SPACING = 30


def timing(scene, insert, start):
    length = min(insert.get("duration", LENGTHS[insert["type"]]), round(scene["duration"] - start, 6))
    if length >= MIN_LENGTHS[insert["type"]]:
        return {**insert, "start": start, "duration": length}
    return None


def schedule(scenes, cast, tradition, world):
    """Use the final staged cast and world plan. The opening beat consumes first appearances."""
    places = registry(tradition)
    people = {cid: look for cid, look in cast.items() if not look.get("extra")}
    seen = set()
    location = None
    hook = True
    elapsed = 0
    full_frames = []
    intros = []
    for scene in scenes:
        start = elapsed
        elapsed += scene["duration"]
        scene.pop("insert", None)
        if any(scene.get(key) for key in ("card", "graphic", "replay")):
            location = None
            continue
        line = scene.get("narration", "")
        plan = world.get(scene["id"], {})
        planned_places = [plan.get("site"), plan.get("setting"), scene.get("setting", {}).get("id")]
        planned = next((p for label in planned_places if label
                        and (p := endpoint(label.replace("-", " "), places, unknown=False))), None)
        established = LOCATION.search(line)
        if established and (named := endpoint(established[1], places)):
            location = named
        trip = journey(line, places, location, planned)
        if trip:
            location = trip[1]
        else:
            location = planned or location
        visible = {actor["id"]: 0.45 if actor.get("entry") else 0.15
                   for actor in scene.get("actors", []) if not actor.get("hidden")}
        for action in scene.get("timeline", []):
            if action["do"] == "reveal" and action.get("target") in people:
                length = min(action.get("duration", 3.2), scene["duration"] - action["t"])
                visible[action["target"]] = round(action["t"] + 0.74 * length, 3)
            if action["do"] == "show" and action.get("who") in people:
                visible.setdefault(action["who"], round(action["t"] + action.get("duration", 0.3), 3))
        visible = {cid: first for cid, first in visible.items() if first < scene["duration"]}
        presence = scene.get("presence")
        if presence is not None:
            visible = {cid: start for cid, start in visible.items() if cid in presence["present"]}
        arrivals = [cid for cid in people if cid in visible and cid not in seen]
        seen.update(visible)
        if hook:
            hook = False
            continue
        speaker = next((cid for cid in verbs.mentions(line, people) if cid in visible), None)
        insert = route(tradition, *trip, speaker or next((cid for cid in visible if cid in people), None)) \
            if trip and trip[0][0] != trip[1][0] else relationship(line, people) or closeup(scene, people)
        if insert and (fitted := timing(scene, insert, 0.15)):
            at = start + fitted["start"]
            if not full_frames or at - full_frames[-1] >= SPACING - 1e-6:
                scene["insert"] = fitted
                full_frames.append(at)
        if "insert" not in scene and not scene.get("sequence", {}).get("headline"):
            for cid in arrivals:
                look = people[cid]
                if look.get("major", True) and look.get("name") and look.get("role") and (fitted := timing(
                        scene, {"type": "intro", "person": cid, "name": display(cid, people), "role": look["role"]},
                        visible[cid])):
                    intros.append((start + fitted["start"], scene, fitted))
                    break
    last_intro = float("-inf")
    for start, scene, intro in intros:
        if start - last_intro >= SPACING - 1e-6 and all(abs(start - at) >= SPACING - 1e-6 for at in full_frames):
            scene["insert"] = intro
            last_intro = start


def refit(scenes):
    """Enforce spacing again after narration retiming or chapter packaging."""
    elapsed, last = 0, float("-inf")
    for scene in scenes:
        if (insert := scene.pop("insert", None)) and (fitted := timing(scene, insert, insert["start"])):
            start = elapsed + fitted["start"]
            if start - last >= SPACING - 1e-6:
                scene["insert"] = fitted
                last = start
        elapsed += scene["duration"]
