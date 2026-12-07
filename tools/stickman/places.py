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
