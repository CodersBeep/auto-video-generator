"""Derive count badges from quantities and progression in the narration."""

import re
from itertools import groupby

CARDINAL = dict(zip(
    "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(),
    range(1, 21)))
ORDINAL = dict(zip(
    "first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth".split(),
    range(1, 21)))
NUMBER = r"(?:[1-9][0-9]{0,5}|" + "|".join(CARDINAL) + ")"
UNIT = r"[a-z]+(?:-[a-z]+)*"
FALL = re.compile(r"\b(?:fell|falls?|dropped dead|died|collapsed|collapses?)\b"
                  r"(?!\s+(?:in love|asleep|silent|short|back|behind|away|in step)\b)", re.I)
TIME = {"day", "night", "hour", "week", "month", "year"}
FRACTION = re.compile(rf"\b({NUMBER})\s+of\s+(?:the\s+)?({NUMBER})\b(?:\s+({UNIT}))?")
GROUP = re.compile(rf"\b(all\s+)?(?:the\s+)?({NUMBER})\s+({UNIT})\b")
ORDER = re.compile(r"\b(?:(?:the|his|her|their|on)\s+|^)(?:" + "|".join(ORDINAL) + r")\b")
SERIAL = re.compile(r"\b(?:one by one|one at a time|in turn)\b")
SERIAL_ACTION = re.compile(r"\b(?:captur\w*|binds?|bound|chain\w*|collect\w*|gather\w*|"
                           r"deliver\w*|claim\w*|seiz\w*|arriv\w*|vanish\w*|shatter\w*)\b")


# A spoken amount with its unit: "twenty nine thousand and two feet", "29,002 ft", "a hundred and sixty kilometres".
# Its words ("thousand", "feet") are a measure, not a crowd or a body part.
_SPOKEN = (r"(?:\d[\d,.]*|a|an|and|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|"
           r"fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|"
           r"ninety|hundred|thousand|million|billion|half)")
MEASURE_UNITS = (r"(?:feet|foot|ft|inch(?:es)?|yards?|miles?|metres?|meters?|kilomet(?:re|er)s?|km|centimet(?:re|er)s?|"
                 r"cm|millimet(?:re|er)s?|mm|tons?|tonnes?|kilos?|kilograms?|kg|grams?|pounds?|lbs?|litres?|liters?|"
                 r"rupees?|dollars?|degrees?|acres?|hectares?|years?|days?|hours?|minutes?|seconds?)")
MEASURE = re.compile(rf"\b{_SPOKEN}(?:[\s-]+{_SPOKEN})*[\s-]+{MEASURE_UNITS}\b", re.I)
# "by hand": the way a thing was done, not a hand to film.
MANNER = re.compile(r"\b(?:by|in|at|on the one|on the other|first|second)[\s-]+hand\b", re.I)


def without_measures(text):
    """The text with spoken amounts and their units, and "by hand", blanked out (same length, so positions hold)."""
    blank = lambda m: " " * len(m.group(0))
    return MANNER.sub(blank, MEASURE.sub(blank, text or ""))


def _number(word):
    return int(word) if word.isdigit() else CARDINAL[word]


def _unit(word):
    special = {"children": "child", "men": "man", "women": "woman"}
    return special.get(word, word.removesuffix("s"))


def _plural(word):
    return bool(word and (word in {"children", "men", "women"} or word.endswith("s") and len(word) > 3))


def stage(scenes, falls=None):
    """Annotate beats in a held sequence, using an explicit total anywhere in that sequence."""
    falls = falls or {}
    for scene in scenes:
        scene.pop("counter", None)
    # Narrated ordinal nouns can cross an editorial sequence boundary.
    ordinal_units = {}
    totals_by_unit = {}
    for index, scene in enumerate(scenes):
        if not scene.get("sequence", {}).get("id"):
            continue
        line = scene.get("narration", "").lower()
        for match in ORDER.finditer(line):
            noun = re.match(rf"\s+({UNIT})\b", line[match.end():])
            if noun:
                ordinal_units[index] = (_unit(noun[1]), ORDINAL[match[0].split()[-1]])
        for match in GROUP.finditer(line):
            if _plural(match[3]):
                totals_by_unit.setdefault(_unit(match[3]), []).append((index, _number(match[2])))
    index_by_scene = {id(scene): index for index, scene in enumerate(scenes)}
    evidence = {}
    badges = []
    fallen_count = 0
    for sequence, entries in groupby(scenes, lambda scene: scene.get("sequence", {}).get("id")):
        if not sequence:
            fallen_count = 0
            continue
        beats = list(entries)
        named_falls = [bool(falls.get(scene["id"])) for scene in beats]
        if not any(named_falls):
            fallen_count = 0
        lines = [scene.get("narration", "").lower() for scene in beats]
        serial = any(SERIAL.search(line) for line in lines)
        fractions = [FRACTION.search(line) for line in lines]
        fraction_totals = {_number(match[2]) for match in fractions if match}
        totals = {}
        groups = []
        orders = [list(ORDER.finditer(line)) for line in lines]
        ordered = [ORDINAL[match[0].split()[-1]] for matches in orders for match in matches]
        progressing = sum(bool(matches) for matches in orders) >= 2 and len(set(ordered)) >= 2 and ordered == sorted(ordered)
        for line, fraction in zip(lines, fractions):
            entries = []
            for match in GROUP.finditer(line):
                all_, count, word = match.groups()
                unit = _unit(word)
                count = _number(count)
                if all_ or count > 1 and _plural(word) and (serial or progressing or count in fraction_totals):
                    totals[unit] = (count, word)
                    entries.append((unit, count, bool(all_)))
            if fraction and _plural(fraction[3]):
                totals[_unit(fraction[3])] = (_number(fraction[2]), fraction[3])
            groups.append(entries)
        current = ("fallen", fallen_count, None, "fallen", False) if fallen_count else None
        for scene, line, entries, matches, fraction, named_fall in zip(beats, lines, groups, orders, fractions, named_falls):
            index = index_by_scene[id(scene)]
            ordinal = ordinal_units.get(index)
            fallen = bool(FALL.search(line))
            unit = None
            value = None
            stated_total = None
            if fraction:
                count, total, word = fraction.groups()
                value, stated_total = _number(count), _number(total)
                if _plural(word):
                    unit = _unit(word)
                else:
                    unit = next((name for name, (total, _) in totals.items() if total == stated_total),
                                current[0] if current else "fallen" if fallen else "item")
            elif (ordinal and ordinal[0] in totals_by_unit and not fallen
                  and not (serial and ordinal[0] not in totals)):
                unit, value = ordinal
                candidates = [(at, total) for at, total in totals_by_unit[unit] if total >= value]
                if candidates:
                    stated_total = min(candidates, key=lambda entry: (entry[0] > index, abs(entry[0] - index)))[1]
            elif explicit := next((entry for entry in entries if entry[2] and entry[0] not in TIME), None):
                unit, value, _ = explicit
                stated_total = value
            elif matches:
                match = matches[-1]
                word = re.match(r"\s+([a-z]+)", line[match.end():])
                named_unit = _unit(word[1]) if word else None
                if named_unit in totals or (named_unit and not fallen and progressing and not serial):
                    unit = named_unit
                elif progressing or serial:
                    unit = next(iter(totals)) if len(totals) == 1 else current and current[0]
                    if unit is None and not totals:
                        unit = "fallen" if fallen else named_unit or "step"
                value = ORDINAL[match[0].split()[-1]]
            elif named_fall and not serial:
                unit = "fallen"
                value = fallen_count + 1
            elif serial and (fallen or SERIAL_ACTION.search(line)):
                unit = next(iter(totals)) if len(totals) == 1 else "fallen" if fallen else "item"
                value = (current[1] if current and current[0] == unit else 0) + 1
            if named_fall:
                fallen_count += 1
            if unit:
                total, label = totals.get(unit, (None, unit + "s"))
                if stated_total is not None:
                    total = stated_total
                if ordinal and ordinal[0] == unit and not fallen:
                    label = unit
                if unit == "fallen" or fallen and unit not in TIME:
                    label = "fallen"
                if total is None or value <= total:
                    current = (unit, value, total, label, bool(ordinal and ordinal[0] == unit and not fallen))
            if current:
                name, count, total, label, label_first = current
                key = (None if label_first or name == "fallen" else sequence, name)
                # A recap or held badge cannot establish a count on its own.
                if unit and value is not None:
                    evidence.setdefault(key, set()).add(count)
                badges.append((scene, key, {"count": count, "label": label.upper()[:24],
                                           **({"total": total} if total is not None else {}),
                                           **({"label_first": True} if label_first else {})}))
    for scene, key, badge in badges:
        if len(evidence.get(key, ())) >= 2:
            scene["counter"] = badge
