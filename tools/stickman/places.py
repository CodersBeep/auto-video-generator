"""Place variety across a passage: each passage gets a world of its own, not one generic landscape.

The reference gives every passage its own set (heaven's spires, the milk ocean, the void, the sea floor, the riverbank)
and holds it. The director's fallback for an outdoor line is a generic landscape ("mountains", "forest"), and a story
that lingers outdoors then shows that one backdrop for ten shots. This pass runs after the shots are cut:

* a run of lines set in a generic landscape is moved into a specific place of the same kind, chosen for the
  tradition and the words of the passage (Indian mountain lines go to Kailash or Meru, Norse ones to Jotunheim);
* the specific place is held across the run, changed when a later line names a different kind of place (a glacier, a
  desert, a river) and rotated after HOLD_LINES lines so a long passage still moves;
* a line that names the sea floor, the primordial void or a festival shore is set there (shotkinds.shot_place), so
  those places are reachable from the narration even when no shot was cut for the line.

Library data only (the animator's manifest), nothing tied to one myth.
"""
import re

import shotkinds

HOLD_LINES = 5
CHAPTER_BREAK = ("card", "graphic", "replay")

# Generic landscape -> the specific places of that kind, by tradition ("" for any). First listed is the default.
FAMILIES = {
    "mountains": {"indian": ("kailash", "mount-meru", "snowy-mountain-path", "glacier-mouth", "sandstone-pass"),
                  "norse": ("jotunheim-flat", "glacier-mouth", "snowfield-road", "mountain-forge"),
                  "greek": ("olympus-flat", "sandstone-pass", "hill-road", "rocky-coast"),
                  "": ("sandstone-pass", "glacier-mouth", "hill-road", "snowy-mountain-path")},
    "forest": {"indian": ("forest-dark", "ashram", "cedar-grove", "reed-marsh"),
               "norse": ("norse-pine-forest", "world-tree-grove", "forest-dark"),
               "greek": ("greek-grove", "forest-dark", "cedar-grove"),
               "": ("forest-dark", "cedar-grove", "reed-marsh")},
    "desert": {"": ("desert-oasis", "desert-road", "salt-flats", "sandstone-pass", "desert-fortress")},
}
# Words in a line that name a kind of place, and the places that show it (checked against the manifest).
NAMED = (
    (re.compile(r"\b(?:glaciers?|ice|frozen|snow\w*)\b", re.I), ("glacier-mouth", "snowfield-road", "snowy-mountain-path")),
    (re.compile(r"\b(?:deserts?|dunes?|sand storm|oasis)\b", re.I), ("desert-oasis", "desert-road", "salt-flats")),
    (re.compile(r"\b(?:rivers?|streams?|banks?|marsh\w*|reeds?)\b", re.I), ("riverbank", "reed-marsh")),
    (re.compile(r"\b(?:volcano\w*|lava|fire mountain|forge)\b", re.I), ("volcanic-basin", "mountain-forge")),
    (re.compile(r"\b(?:waterfalls?|gorge|ravine)\b", re.I), ("waterfall-gorge",)),
    (re.compile(r"\b(?:cliffs?|monaster\w+)\b", re.I), ("cliff-monastery", "sea-cliff")),
    (re.compile(r"\b(?:fields?|farms?|harvest|crops?)\b", re.I), ("terraced-fields",)),
)


def fits(name, catalog, tradition, era):
    spec = catalog["settings"].get(name)
    if not spec or (era and era not in spec.get("eras", [era])):
        return False
    owners = [t.lower() for t in spec.get("traditions", [])]
    return not owners or not tradition or tradition in owners


def alternatives(generic, catalog, tradition, era):
    table = FAMILIES.get(generic, {})
    names = table.get(tradition) or table.get("") or ()
    return [n for n in names if fits(n, catalog, tradition, era)]


def named_place(narration, catalog, tradition, era):
    """The place a line names by kind (a glacier, a desert, a river), when the manifest has one that fits."""
    for words, places in NAMED:
        if words.search(narration):
            found = next((p for p in places if fits(p, catalog, tradition, era)), None)
            if found:
                return found
    return None


def vary(episode, catalog):
    """Rewrite generic outdoor places of a story in place; returns how many scenes changed place."""
    if episode.get("format") != "story":
        return 0
    tradition = str(episode.get("tradition", "")).lower()
    era = episode.get("era")
    changed, run, last_place = 0, None, None
    for scene in episode["scenes"]:
        setting = scene.get("setting")
        if not setting or any(scene.get(key) for key in CHAPTER_BREAK):
            run = None
            continue
        before = setting.get("id")
        narration = scene.get("narration", "")
        plain = not (setting.get("image") or setting.get("room") or setting.get("recipe"))
        if plain and not scene.get("inset") and before not in shotkinds.PLACES and (
                call := shotkinds.shot_place(narration, catalog)):
            setting["id"] = call
            run = None
        elif plain and before in FAMILIES:
            line = scene.get("line") or scene["id"]
            options = alternatives(before, catalog, tradition, era)
            if options:
                if run is None or run["generic"] != before:
                    run = {"generic": before, "line": line, "lines": 1, "place": named_place(narration, catalog, tradition, era)
                           or options[0]}
                elif line != run["line"]:
                    run["line"] = line
                    run["lines"] += 1
                    named = named_place(narration, catalog, tradition, era)
                    if named and named != run["place"]:
                        run.update(place=named, lines=1)
                    elif run["lines"] > HOLD_LINES:
                        at = options.index(run["place"]) if run["place"] in options else -1
                        run.update(place=options[(at + 1) % len(options)], lines=1)  # the next one round the family
                setting["id"] = run["place"]
        else:
            run = None
        if setting.get("id") != before:
            changed += 1
            for key in ("room", "recipe"):
                setting.pop(key, None)
        if scene.get("transition_in") == "continue" and last_place not in (None, setting.get("id")):
            scene["transition_in"] = "dissolve"  # a held cut only joins shots in one place
        last_place = setting.get("id")
    return changed


# --- Room tours ----------------------------------------------------------------------------------------------------
# The reference never shows one view of a place for long: a palace story moves from the throne to a window, a
# corridor, a bedroom. A story that stays in one place (the underworld for half of Nachiketa) gets the same backdrop
# shot after shot unless something moves it. This pass walks such a run through the rooms of the place: each new group
# of characters gets a room of its own (and keeps it when it comes back), a line that names a room goes there, and a
# view held for TOUR_HOLD shots moves on at the next line. Views change only between lines, never inside one line or
# across a held ('continue') cut. The first view of a place is the place itself, so the passage is still established.

TOUR_HOLD = 4
_PALACE = (None, "throne", "garden", "council-hall", "bedchamber", "shrine", "feast-hall", "gate")
_HEAVEN = (None, "throne", "garden", "council-hall", "gate", "feast-hall")
_NORSE = (None, "feast-hall", "throne", "forge", "gate")
_UNDERWORLD = (None, "gate", "throne", "shrine", "council-hall", "prison")
TOURS = {
    "underworld": _UNDERWORLD, "underworld-flat": _UNDERWORLD, "cave": (None, "cave-dwelling", "prison"),
    "ashram": (None, "hermitage", "garden", "shrine", "cottage"),
    "indian-palace": _PALACE, "palace": _PALACE, "plum-royal-hall": _PALACE, "lanka": _PALACE,
    "hindu-temple": (None, "shrine", "garden", "gate"),
    "svarga": _HEAVEN, "svarga-flat": _HEAVEN, "olympus": _HEAVEN, "olympus-flat": _HEAVEN,
    "asgard": _HEAVEN, "asgard-flat": _HEAVEN,
    "norse-hall": _NORSE, "giant-hall": _NORSE, "jotunheim": _NORSE, "jotunheim-flat": _NORSE,
    "ancient-courtyard": (None, "throne", "garden", "council-hall", "gate"),
    "village": (None, "cottage", "gate"), "home": (None, "kitchen", "bedchamber", "cottage"),
}
# Words in a line that call for one view of the place. The earliest match in the line wins.
TOUR_WORDS = (
    ("gate", r"gates?|doors?|doorsteps?|doorways?|thresholds?|outside (?:the|his|her) (?:house|hall|home)"),
    ("throne", r"thrones?|royal court|courtiers?|audience|enthroned"),
    ("shrine", r"shrines?|altars?|pray\w*|worship\w*|offerings?|sacrific\w*|rituals?|sacred fire"),
    ("prison", r"prisons?|dungeons?|chains?|chained|captive\w*|fetter\w*"),
    ("garden", r"gardens?|orchards?|flowers?|blossom\w*"),
    ("bedchamber", r"beds?|bedchambers?|bedrooms?|asleep|slept|sleep(?:s|ing)?|dream\w*"),
    ("feast-hall", r"feasts?|banquets?|meals?|dine|dined|dining|food"),
    ("council-hall", r"councils?|counsel|debat\w*|plans?|plotted"),
    ("hermitage", r"teach\w*|taught|lessons?|scriptures?|vedas?|manuscripts?|studie[sd]|study\w*"),
    ("kitchen", r"kitchens?|cook\w*|hearth"),
    ("forge", r"forges?|smith\w*|anvils?|hammered"),
)
# Places with no rooms get other views of themselves instead: the far layers mirrored or slid sideways behind the
# ground (animator kit.tsx SET_VIEWS). Written with a leading "@" so they never clash with a room name.
ANGLES = (None, "@mirror", "@left", "@mirror-right", "@right")
NO_ANGLES = {"plain", "zodiac-diagram", "eclipse-diagram", "top-down-ocean", "top-down-ground"}
TOUR_PATTERNS = [(room, re.compile(rf"\b(?:{words})\b", re.I)) for room, words in TOUR_WORDS]
# Rooms a story goes to only when a line names them: a prison or a bedroom chosen just for variety tells the wrong
# story, and a throne room needs its ruler seated (posture.py stages that only for a line about the court).
NAMED_ONLY = {"prison", "bedchamber", "kitchen", "forge", "cave-dwelling", "throne"}
# Things that belong outdoors: a scene with a herd or a chariot stays in the place itself or an open-air room.
OUTDOOR_THINGS = re.compile(r"\b(?:cow|cattle|ox|oxen|bull|horse|goat|sheep|deer|camel|elephant|chariot|cart|wagon|"
                            r"boat|ship|tree|well|river|campfire|storm-cloud|bridge|cliff)\b")


def outdoor_only(scene):
    kinds = [prop.get("kind", "") for prop in scene.get("props", [])]
    return any(OUTDOOR_THINGS.search(kind) for kind in kinds)


def line_of(scene):
    """The script line a shot was cut from: shots s10a, s10b, s10c all belong to line s10."""
    return scene.get("line") or re.sub(r"(?<=\d)[a-z]$", "", scene["id"])


def tour_views(place, catalog, tradition):
    rooms = catalog.get("rooms", {})
    def allowed(room):
        if room is None:
            return True
        spec = rooms.get(room)
        owners = [t.lower() for t in (spec or {}).get("traditions", [])] if spec is not None else None
        return spec is not None and (not owners or not tradition or tradition in owners or "other" in owners)
    if place not in TOURS:
        return [] if place in NO_ANGLES or place not in catalog.get("settings", {}) else list(ANGLES)
    return [view for view in TOURS[place] if allowed(view)]


def named_view(narration, views):
    found = [(match.start(), room) for room, words in TOUR_PATTERNS if room in views
             for match in [words.search(narration)] if match]
    return min(found)[1] if found else None


def tour(episode, catalog, hold=TOUR_HOLD):
    """Walk long stays in one place through its rooms, in place; returns how many scenes changed view."""
    if episode.get("format") != "story":
        return 0
    tradition = str(episode.get("tradition", "")).lower()
    places = {}  # place -> views, the view each group of people has, and how many lines each view has shown
    changed, previous = 0, None
    for scene in episode["scenes"]:
        setting = scene.get("setting")
        if not setting or any(scene.get(key) for key in CHAPTER_BREAK):
            continue
        place = setting.get("id")
        # Shots that need the open sky stay outside: the sun or moon set behind a head, a vast establishing view,
        # and a lineup of silhouettes read against the sky.
        open_sky = (setting.get("sun") or any(key.get("shot") == "extreme-wide" for key in scene.get("camera") or [])
                    or any(actor.get("silhouette") for actor in scene.get("actors") or []))
        if setting.get("image") or setting.get("recipe") or scene.get("setpiece") or scene.get("inset") or open_sky:
            previous = None
            continue
        state = places.setdefault(place, {"views": tour_views(place, catalog, tradition), "groups": {}, "uses": {}})
        views, uses = state["views"], state["uses"]
        if len(views) < 2:
            previous = None
            continue
        before = setting.get("room") or (f"@{setting['view']}" if setting.get("view") else None)
        same_place = previous is not None and previous["setting"].get("id") == place
        current = previous["setting"].get("room") if same_place else None
        group = frozenset(actor["id"] for actor in scene.get("actors", []) if not actor.get("hidden"))
        joined = same_place and (scene.get("transition_in") == "continue" or line_of(scene) == line_of(previous))
        fixed = False
        if joined:
            view, fixed = current, True  # one line, or one held sequence, stays in one view
        elif before is not None and before in views:
            view, fixed = before, True   # the director chose the room
        elif named := named_view(scene.get("narration", ""), views):
            view, fixed = named, True
        elif group and group in state["groups"]:
            view = state["groups"][group]  # the same people go back to their room
        elif not uses:
            view = None  # the first visit shows the place itself
        elif same_place and (not group or current not in state["groups"].values()):
            view = current  # an object shot, or nobody owns this view yet
        else:
            view = _next_view(state, current)  # new people get a room of their own
        # A view that has had its share of lines (TOUR_HOLD more than the least-shown view) is retired: move on.
        if not fixed and uses.get(view, 0) >= hold + min(uses.get(v, 0) for v in views):
            view = _next_view(state, current if current != view else view)
        rooms = catalog.get("rooms", {})
        if view is not None and not view.startswith("@") and not rooms.get(view, {}).get("outdoor") and outdoor_only(scene):
            open_air = [v for v in views if v is None or v.startswith("@") or rooms.get(v, {}).get("outdoor")]
            view = min(open_air, key=lambda v: (uses.get(v, 0), views.index(v)))  # the herd stays outside
        if group and not joined:
            state["groups"][group] = view  # the people stay where the story last put them
        if not joined:
            uses[view] = uses.get(view, 0) + 1
        if view != before:
            changed += 1
            setting.pop("room", None)
            setting.pop("view", None)
            if view and view.startswith("@"):
                setting["view"] = view[1:]
            elif view:
                setting["room"] = view
            setting.pop("empty", None)
        previous = scene
    return changed


def _next_view(state, current):
    """The least-shown view of the place other than the current one (the listed order breaks ties)."""
    views, uses = state["views"], state["uses"]
    choices = [view for view in views if view != current and view not in NAMED_ONLY]
    if not choices:
        return current  # every other view is one the narration must name: stay where we are
    return min(choices, key=lambda view: (uses.get(view, 0), views.index(view)))
