"""Full-frame infographic shots: parse the planner's compact data into records InfographicScene draws.

Data is a list of items separated by semicolons; an item may pair a label and a value with "=":
    timeline  "1903 = First powered flight; 1969 = Moon landing"     2-5 moments in order
    bars      "Rice = 40%; Wheat = 25%"                               2-5 quantities spoken in the line
    steps     "Collect rainwater; Filter it; Store it covered"        2-4 steps, each illustrated
    compare   "Renting = flexible, no deposit; Buying = builds equity" exactly two sides
    map       "India; Bangladesh"                                     1-3 countries to highlight
    stat      "1.4 billion = people live in India"                    one number spoken in the line
Every number shown in bars and stat must also be spoken in that beat's narration, so a chart can never
show a figure the script does not state (and the editorial review can check).
"""
import json
import re
from functools import lru_cache
from pathlib import Path

import characters
import icons

WORLD = Path(__file__).with_name("assets") / "world-110m.json"
NUMBER = re.compile(r"\d[\d,]*(?:\.\d+)?")
VALUE = re.compile(r"^[^\d\s]{0,2}\s?\d[\d,]*(?:\.\d+)?\s?[%a-zA-Z×x ]{0,14}$")
COUNTRY_ALIASES = {
    "usa": "United States of America", "us": "United States of America", "u.s.": "United States of America",
    "america": "United States of America", "united states": "United States of America",
    "uk": "United Kingdom", "u.k.": "United Kingdom", "britain": "United Kingdom",
    "great britain": "United Kingdom", "england": "United Kingdom", "scotland": "United Kingdom",
    "wales": "United Kingdom", "northern ireland": "United Kingdom", "holland": "Netherlands",
    "burma": "Myanmar", "czech republic": "Czechia", "ivory coast": "Côte d'Ivoire", "uae": "United Arab Emirates",
    "drc": "Dem. Rep. Congo", "congo": "Congo", "south korea": "South Korea", "north korea": "North Korea",
    "russian federation": "Russia", "persia": "Iran", "turkiye": "Turkey", "türkiye": "Turkey",
}


def items(data):
    if not isinstance(data, str) or not data.strip():
        raise ValueError("needs data items separated by semicolons")
    if any(c in data for c in "~|\t\r\n") or not data.isprintable() or len(data) > 240:
        raise ValueError("data must be one printable line under 240 characters without ~ or |")
    parsed = []
    for part in data.split(";"):
        if not part.strip():
            continue
        label, _, value = part.partition("=")
        parsed.append((label.strip(), value.strip()))
    return parsed


def spoken_numbers(text):
    return {number.replace(",", "") for number in NUMBER.findall(text)}


def require_spoken(value, narration):
    number = NUMBER.search(value)
    if not number or number.group().replace(",", "") not in spoken_numbers(narration):
        raise ValueError(f"show only numbers the line speaks; say {value!r} in digits in the narration")


def count(parsed, low, high, kind):
    if not low <= len(parsed) <= high:
        expected = str(low) if low == high else f"{low}-{high}"
        raise ValueError(f"{kind} needs {expected} items, got {len(parsed)}")


def fits(text, limit, what):
    if not text:
        raise ValueError(f"missing {what}")
    if len(text) > limit:
        raise ValueError(f"{what} {text!r} is longer than {limit} characters")


@lru_cache(maxsize=None)
def world():
    return json.loads(WORLD.read_text(encoding="utf-8"))["countries"]


@lru_cache(maxsize=None)
def _country_index():
    index = {}
    for country in world():
        for name in country["names"]:
            index.setdefault(name.casefold(), country["name"])
    for alias, name in COUNTRY_ALIASES.items():
        if any(country["name"] == name for country in world()):
            index[alias] = name
    return index


def country(name):
    key = re.sub(r"^the\s+", "", name.strip().casefold())
    found = _country_index().get(key)
    if not found:
        raise ValueError(f"no map outline for {name!r}; name a country")
    return found


def build(kind, data, narration=""):
    """Validate one graphic and return its render record (without icon SVGs; see scene_plan)."""
    parsed = items(data)
    rows = []
    if kind == "timeline":
        count(parsed, 2, 5, kind)
        for when, what in parsed:
            fits(when, 14, "timeline date")
            fits(what, 40, "timeline event")
            rows.append({"label": when, "value": what, "icon": ""})
    elif kind == "bars":
        count(parsed, 2, 5, kind)
        for label, value in parsed:
            fits(label, 18, "bar label")
            if not VALUE.match(value):
                raise ValueError(f"bar value {value!r} must be a number with an optional unit")
            require_spoken(value, narration)
            rows.append({"label": label, "value": value, "icon": ""})
    elif kind == "steps":
        count(parsed, 2, 4, kind)
        for label, hint in parsed:
            fits(label, 22, "step")
            rows.append({"label": label, "value": "", "icon": icons.resolve(hint) or icons.resolve(label) or ""})
    elif kind == "compare":
        count(parsed, 2, 2, kind)
        for label, detail in parsed:
            fits(label, 18, "comparison title")
            fits(detail, 40, "comparison detail")
            rows.append({"label": label, "value": detail, "icon": icons.resolve(detail) or icons.resolve(label) or ""})
    elif kind == "map":
        count(parsed, 1, 3, kind)
        shown = {country(label): label for label, _ in parsed}
        if len(shown) != len(parsed):
            raise ValueError("map names the same country twice")
        rows = [{"label": label, "value": name, "icon": ""} for name, label in shown.items()]
    elif kind == "stat":
        count(parsed, 1, 1, kind)
        value, caption = parsed[0]
        fits(value, 14, "stat value")
        fits(caption, 40, "stat caption")
        if not VALUE.match(value):
            raise ValueError(f"stat value {value!r} must be a number with an optional unit")
        require_spoken(value, narration)
        rows.append({"label": value, "value": caption, "icon": icons.resolve(caption) or ""})
    else:
        raise ValueError(f"unknown graphic type {kind!r}")
    record = {"type": kind, "items": rows}
    if kind == "map":
        shown = {row["value"]: row["label"] for row in rows}
        record["countries"] = [{"name": shown.get(c["name"], c["name"]), "highlight": c["name"] in shown,
                                "rings": c["rings"]} for c in world()]
    return record


TYPES = ("timeline", "bars", "steps", "compare", "map", "stat")
TABLEAU_TYPES = ("wide", "focus", "reveal", "journey")


def build_tableau(kind, data, setting=""):
    """A scene shot: 1-3 subjects, each a person drawn from its description or a thing drawn as an icon.

    Data items are "description" or "Name = description", as in "Pandora = young woman in a white robe; box;
    evils = storm cloud". A subject the library cannot draw is left out; at least one must remain.
    """
    if kind not in TABLEAU_TYPES:
        raise ValueError(f"unknown scene shot {kind!r}")
    parsed = items(data)
    count(parsed, 1, 3, f"scene-{kind}")
    subjects, missing = [], []
    for first, second in parsed:
        name, what = (first, second) if second else ("", first)
        if name:
            fits(name, 18, "subject name")
        fits(what, 60, "subject description")
        look = characters.look_for(what, setting, name)
        icon = "" if look else icons.resolve(what) or (icons.resolve(name) if name else None)
        if look or icon:
            subjects.append({"name": name, "icon": icon or "", "look": look})
        else:
            missing.append(what)
    if not subjects:
        raise ValueError(f"nothing to draw for {', '.join(missing)}; describe people plainly (young woman in a "
                         "robe, old farmer) and name things with common nouns (box, ship, storm cloud)")
    return {"type": kind, "subjects": subjects}
