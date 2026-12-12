"""Gather documentary research from public Wikimedia APIs, with no narration or rendering."""
import argparse
import hashlib
import json
import re
import sys
from datetime import date
from decimal import Decimal
from html import unescape
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.parse import quote, unquote, urlencode, urlsplit
from urllib.request import Request, urlopen

CACHE_DIR = Path(__file__).resolve().parents[2] / "storage" / "cache" / "facts"
USER_AGENT = "auto-video-generator/1.0 (documentary cards)"
WIKIDATA = "https://www.wikidata.org"
WIKIPEDIA = "https://en.wikipedia.org"
QID = re.compile(r"Q[1-9][0-9]*")
PROPERTIES = {
    "P625": "coordinates", "P571": "inception", "P580": "start_time", "P582": "end_time",
    "P585": "point_in_time", "P131": "administrative_territory", "P17": "country",
    "P1435": "heritage_designation", "P2048": "height", "P2046": "area", "P2043": "length",
    "P84": "architect", "P170": "creator", "P112": "founder", "P138": "named_after",
    "P361": "part_of", "P373": "commons_category", "P18": "image",
}
DATE_LABELS = {"P571": "Inception", "P580": "Start", "P582": "End", "P585": "Recorded date"}
MONTHS = ("", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")


def fetch(url):
    """Cache successful JSON responses atomically, with a separate file per URL."""
    path = CACHE_DIR / (hashlib.sha256(url.encode()).hexdigest() + ".json")
    try:
        return json.loads(path.read_bytes())
    except (FileNotFoundError, ValueError):
        pass
    with urlopen(Request(url, headers={"User-Agent": USER_AGENT}), timeout=20) as response:
        body = response.read()
    result = json.loads(body)
    if "error" in result:
        raise ValueError(f"{url}: {result['error'].get('info', result['error'])}")
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=CACHE_DIR, delete=False) as temporary:
        pending = Path(temporary.name)
        try:
            temporary.write(body)
            temporary.close()
            pending.replace(path)
        finally:
            pending.unlink(missing_ok=True)
    return result


def api_url(site, **params):
    return f"{site}/w/api.php?{urlencode(params)}"


def wiki_path(title):
    return quote(title.replace(" ", "_"), safe="")


def item_id(value):
    return value.rsplit("/", 1)[-1]


def item_url(qid):
    return f"{WIKIDATA}/wiki/{qid}"


def snak_value(snak):
    return snak.get("datavalue", {}).get("value")


def statements(entity, prop):
    return [claim for claim in entity.get("claims", {}).get(prop, [])
            if claim.get("rank") != "deprecated" and snak_value(claim["mainsnak"]) is not None]


def qualifiers(claim, prop):
    return [value for snak in claim.get("qualifiers", {}).get(prop, [])
            if (value := snak_value(snak)) is not None]


def reference_urls(claim):
    urls = []
    for reference in claim.get("references", []):
        snaks = reference["snaks"]
        direct = [url for prop in ("P854", "P4656") for snak in snaks.get(prop, [])
                  if isinstance(url := snak_value(snak), str) and re.match(r"https?://", url)]
        urls.extend(direct or [item_url(value["id"]) for prop in ("P248", "P143")
                               for snak in snaks.get(prop, [])
                               if isinstance(value := snak_value(snak), dict) and "id" in value])
    return list(dict.fromkeys(urls))


def time_value(value):
    # Wikibase JSON uses historical numbering: -0001 is 1 BCE.
    match = re.fullmatch(r"([+-][0-9]+)-([0-9]{2})-([0-9]{2})T.*", value["time"])
    year, month, day = map(int, match.groups())
    precision = value["precision"]
    result = {"precision": precision, "calendar": item_id(value["calendarmodel"])}
    # Keep the source timestamp for uncertainty, coarse dates, and sub-day precision.
    if precision < 9 or precision > 11 or value.get("before") or value.get("after") or not year:
        result["time"] = value["time"]
        for key in ("before", "after"):
            if value.get(key):
                result[key] = value[key]
    if precision >= 9 and year:
        era = " BCE" if year < 0 else ""
        result.update(year=year, date=f"{abs(year)}{era}")
        if precision >= 10 and 1 <= month <= 12:
            result.update(month=month, date=f"{MONTHS[month]} {result['date']}")
        if precision >= 11 and 1 <= day <= 31 and "month" in result:
            result.update(day=day, date=f"{day} {result['date']}")
    return result


def lookup(subject):
    qid = subject.strip()
    if not QID.fullmatch(qid):
        search = fetch(api_url(WIKIDATA, action="wbsearchentities", search=qid, language="en",
                               format="json", limit=5))["search"]
        if not search:
            raise ValueError(f"subject: no Wikidata item found for {subject!r}")
        exact = next((item for item in search if item.get("label", "").casefold() == qid.casefold()), None)
        qid = (exact or search[0])["id"]
    entity = fetch(api_url(WIKIDATA, action="wbgetentities", ids=qid,
                           props="labels|descriptions|claims|sitelinks", languages="en",
                           sitefilter="enwiki", format="json"))["entities"].get(qid, {})
    if "id" not in entity or "missing" in entity:
        raise ValueError(f"subject: no Wikidata item found for {qid}")

    selected = {prop: statements(entity, prop) for prop in PROPERTIES}
    linked = set()
    for claims in selected.values():
        for claim in claims:
            value = snak_value(claim["mainsnak"])
            for candidate in [value, *qualifiers(claim, "P518")]:
                if isinstance(candidate, dict) and "id" in candidate:
                    linked.add(candidate["id"])
            if isinstance(value, dict) and QID.fullmatch(item_id(value.get("unit", ""))):
                linked.add(item_id(value["unit"]))

    labels = {}
    ids = sorted(linked - {qid})
    for start in range(0, len(ids), 50):
        batch = "|".join(ids[start:start + 50])
        records = fetch(api_url(WIKIDATA, action="wbgetentities", ids=batch, props="labels",
                                languages="en", format="json"))["entities"]
        labels.update({key: record.get("labels", {}).get("en", {}).get("value", key)
                       for key, record in records.items()})
    label = entity.get("labels", {}).get("en", {}).get("value", qid)
    labels[qid] = label

    def linked_item(key):
        return {"qid": key, "label": labels.get(key, key)}

    facts = {}
    for prop, claims in selected.items():
        values = []
        for claim in claims:
            snak = claim["mainsnak"]
            value = snak_value(snak)
            kind = snak["datavalue"]["type"]
            if kind == "time":
                value = time_value(value)
            elif kind == "wikibase-entityid":
                value = linked_item(value["id"])
            elif kind == "quantity":
                unit = item_id(value["unit"])
                value = {**value, "unit": linked_item(unit) if QID.fullmatch(unit) else value["unit"]}
            elif kind == "globecoordinate":
                value = {"lat": value["latitude"], "lon": value["longitude"],
                         "globe": item_id(value["globe"]), "precision": value.get("precision")}
            entry = {"value": value}
            if prop == "P1435" and (starts := qualifiers(claim, "P580")):
                entry["start_time"] = [time_value(start) for start in starts]
            if parts := [linked_item(part["id"]) for part in qualifiers(claim, "P518")
                         if isinstance(part, dict) and "id" in part]:
                entry["applies_to_part"] = parts
            if urls := reference_urls(claim):
                entry["references"] = urls
            if claim.get("rank") == "preferred":
                entry["rank"] = "preferred"
            values.append(entry)
        if values:
            facts[prop] = values
    title = entity.get("sitelinks", {}).get("enwiki", {}).get("title")
    return {"label": label, "description": entity.get("descriptions", {}).get("en", {}).get("value"),
            "qid": qid, "wikipedia": f"{WIKIPEDIA}/wiki/{wiki_path(title)}" if title else None, "facts": facts}


def summary(title):
    article = fetch(f"{WIKIPEDIA}/api/rest_v1/page/summary/{wiki_path(title.strip())}")
    canonical = article["title"].replace("_", " ")
    sections = fetch(api_url(WIKIPEDIA, action="parse", page=canonical, prop="sections", redirects=1,
                             format="json", formatversion=2))["parse"]["sections"]
    url = article.get("content_urls", {}).get("desktop", {}).get("page", f"{WIKIPEDIA}/wiki/{wiki_path(canonical)}")
    return {"title": canonical, "url": url, "extract": article.get("extract", ""),
            "sections": [{"heading": unescape(re.sub(r"<[^>]+>", "", section["line"])),
                          "level": int(section["level"]),
                          "url": f"{url}#{quote(section['anchor'], safe=':_')}"}
                         for section in sections]}


def clip(text, length):
    # Zod's string limits are counted in UTF-16 code units.
    return text.encode("utf-16-le")[:2 * length].decode("utf-16-le", errors="ignore").strip()


def timeline_events(facts):
    dates = [(entry["value"], label) for prop, label in DATE_LABELS.items() for entry in facts.get(prop, [])]
    dates += [(start, clip(entry["value"]["label"], 44)) for entry in facts.get("P1435", [])
              for start in entry.get("start_time", [])]
    dated = [(value, label) for value, label in dates if "year" in value]
    dated.sort(key=lambda pair: tuple(pair[0].get(key, 0) for key in ("year", "month", "day")))
    events = []
    for value, label in dated:
        year = value["year"]
        year_text = f"{abs(year)} BCE" if year < 0 else str(year)
        label = " ".join(label.split()[:7])
        if not any(char.isalnum() for char in label):
            label = "Heritage designation"
        if len(year_text) <= 14:
            events.append((year_text, label))
    return [{"year": year, "label": label, "at": 0.4 + index}
            for index, (year, label) in enumerate(list(dict.fromkeys(events))[:8])]


def topic_skeleton(sheet, slug):
    if not re.fullmatch(r"[a-z][a-z0-9-]*", slug):
        raise ValueError("meta.id (--id): use lowercase ids such as rani-ki-vav")
    facts = sheet["facts"]
    title = clip(sheet["label"], 100) or sheet["qid"]
    sources = list(dict.fromkeys(url for url in [item_url(sheet["qid"]), sheet["wikipedia"],
                                *(url for claims in facts.values() for claim in claims
                                  for url in claim.get("references", []))] if url))
    events = timeline_events(facts)
    description = "TODO: Write the video description."
    if len(events) == 1:
        event = events[0]
        description += f"\nTODO: Verify the recorded date ({event['label']}, {event['year']})."
    description += "\n\nSources:"
    for url in sources:
        if len((description + "\n" + url).encode("utf-16-le")) <= 10000:
            description += "\n" + url

    beats = []
    coordinates = sorted(facts.get("P625", []), key=lambda entry: entry.get("rank") != "preferred")
    point = next((entry["value"] for entry in coordinates if entry["value"]["globe"] == "Q2"
                  and -90 <= entry["value"]["lat"] <= 90 and -180 <= entry["value"]["lon"] <= 180), None)
    if point:
        pin = clip(" ".join(title.split()[:4]), 32)
        if not any(char.isalnum() for char in pin):
            pin = sheet["qid"]
        lat, lon = point["lat"], point["lon"]
        view = [max(-180, lon - 8), max(-90, lat - 5), min(180, lon + 8), min(90, lat + 5)]
        beats.append({"id": "location", "say": "TODO: Introduce the location and set the scene.",
                      "show": {"type": "map", "view": view,
                               "pins": [{"label": pin, "lat": lat, "lon": lon, "at": 0.4}]}})
    if len(events) >= 2:
        beats.append({"id": "chronology", "say": "TODO: Narrate the dated events in order.",
                      "show": {"type": "timeline", "events": events}})
    todo = ["TODO: Write the main chapter."]
    if not point:
        todo.append("TODO: Source Earth coordinates for a map.")
    if len(events) < 2:
        todo.append("TODO: Source enough dates for a timeline.")
    beats.append({"id": "main-story", "say": " ".join(todo), "show": {"type": "story", "place": "plain"}})
    return {"version": 2, "theme": "myth-dark",
            "meta": {"id": slug, "title": title, "publish_at": "2099-01-01T00:00:00Z",
                     "youtube": {"title": title, "description": description}},
            "chapters": [{"id": "main", "role": "chapter", "title": "The story", "beats": beats},
                         {"id": "closing", "role": "end",
                          "beats": [{"id": "closing-line", "say": "TODO: Write the closing question."}]}]}


SMALL = dict(zip("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen "
                 "fifteen sixteen seventeen eighteen nineteen".split(), range(20)))
TENS = dict(zip("twenty thirty forty fifty sixty seventy eighty ninety".split(), range(20, 100, 10)))
SCALES = {"thousand": 1000, "million": 10**6, "billion": 10**9, "trillion": 10**12}
ORDINALS = dict(zip("first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth "
                    "thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth".split(),
                    list(SMALL)[1:]))
ORDINALS.update({word[:-1] + "ieth": word for word in TENS})
ORDINALS.update({word + "th": word for word in ("hundred", *SCALES)})
NUMBER_WORDS = {*SMALL, *TENS, *SCALES, *ORDINALS, "hundred"}
NUMBER_CONNECTORS = NUMBER_WORDS | {"and", "oh"}
NUMBER_TOKEN = re.compile(r"(?<!\w)(?:(?<![\w\d])[-−+])?(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)"
                          r"(?:\.[0-9]+)?(?:st|nd|rd|th|s)?(?!\w)|[^\W\d_]+", re.IGNORECASE)
ERA = re.compile(r"^\s*(BCE?|CE|AD)\b", re.IGNORECASE)


def word_number(words):
    """Read one cardinal or ordinal, plus common two-part years such as nineteen forty-seven."""
    words = [ORDINALS.get(word, word) for word in words]
    if len(words) >= 2 and (SMALL.get(words[0], 0) >= 10 or words[0] == "twenty"):
        century = SMALL.get(words[0], 20)
        tail = words[1:]
        if tail[0] == "oh" and len(tail) == 2 and 0 < SMALL.get(tail[1], 0) < 10:
            return century * 100 + SMALL[tail[1]]
        if tail[0] in TENS and (len(tail) == 1 or len(tail) == 2 and 0 < SMALL.get(tail[1], 0) < 10):
            return century * 100 + word_number(tail)
        if len(tail) == 1 and SMALL.get(tail[0], 0) >= 10:
            return century * 100 + SMALL[tail[0]]
    total = group = 0
    previous = ""
    used = 0
    limit = float("inf")
    for word in words:
        if word in SMALL and (not previous or previous in ("and", "hundred") or previous in SCALES
                              or previous in TENS and 0 < SMALL[word] < 10):
            group += SMALL[word]
        elif word in TENS and (not previous or previous in ("and", "hundred") or previous in SCALES):
            group += TENS[word]
        elif word == "hundred" and (not previous or previous in SMALL and 0 < group < 100):
            group = (group or 1) * 100
        elif word in SCALES and (group > 0 or not previous) and SCALES[word] < limit:
            limit = SCALES[word]
            total += (group or 1) * limit
            group = 0
        elif word == "and" and (previous == "hundred" or previous in SCALES):
            previous = word
            continue
        else:
            return None
        used += 1
        previous = word
    return total + group if used and previous != "and" else None


def spoken_numbers(line):
    tokens = list(NUMBER_TOKEN.finditer(line))
    index = 0
    while index < len(tokens):
        token = tokens[index]
        word = token[0].lower()
        first = token.start()
        end = token.end()
        index += 1
        decade = False
        if re.search(r"[0-9]", word):
            decade = word.endswith("s")
            number = Decimal(re.sub(r"(st|nd|rd|th|s)$", "", word).replace(",", "").replace("−", "-"))
            if not decade and index < len(tokens) and tokens[index][0].lower() in SCALES and line[end:tokens[index].start()].isspace():
                number *= SCALES[tokens[index][0].lower()]
                end = tokens[index].end()
                index += 1
        elif word in NUMBER_WORDS or word in ("minus", "negative"):
            sign = -1 if word in ("minus", "negative") else 1
            words = [] if sign < 0 else [word]
            number = None
            best = index
            stop = index
            cursor = end
            while True:
                parsed = word_number(words)
                if parsed is not None:
                    number, best, end = Decimal(sign * parsed), stop, cursor
                if stop >= len(tokens):
                    break
                next_token = tokens[stop]
                next_word = next_token[0].lower()
                if next_word not in NUMBER_CONNECTORS or not re.fullmatch(r"[\s-]+", line[cursor:next_token.start()]):
                    break
                words.append(next_word)
                cursor = next_token.end()
                stop += 1
                if len(words) > 12:
                    break
            if number is None:
                continue
            index = best
            if index < len(tokens) and tokens[index][0].lower() == "point" and not line[end:tokens[index].start()].strip():
                fraction = []
                cursor = tokens[index].end()
                for digit in tokens[index + 1:]:
                    value = SMALL.get(digit[0].lower(), 10)
                    if value > 9 or not line[cursor:digit.start()].isspace():
                        break
                    fraction.append(str(value))
                    cursor = digit.end()
                if fraction:
                    number += sign * Decimal("0." + "".join(fraction))
                    end = cursor
                    index += len(fraction) + 1
        else:
            continue
        era = ERA.match(line[end:])
        if era:
            if era[1].upper().startswith("B"):
                number = -abs(number)
            end += era.end()
        yield line[first:end], None if decade else number, bool(era)


def fact_numbers(sheet):
    quantities, years = {}, {}
    for prop, claims in sheet["facts"].items():
        for claim in claims:
            value = claim["value"]
            if prop in DATE_LABELS or prop == "P1435":
                dates = claim.get("start_time", []) if prop == "P1435" else [value]
                for dated in dates:
                    if "year" in dated:
                        years.setdefault(Decimal(dated["year"]), set()).add(prop)
            elif prop in ("P2048", "P2046", "P2043"):
                quantities.setdefault(Decimal(value["amount"]), set()).add(prop)
            elif prop == "P625":
                for key in ("lat", "lon"):
                    quantities.setdefault(Decimal(str(value[key])), set()).add(prop)
    return quantities, years


def topic_subject(topic):
    meta = topic["meta"]
    description = meta.get("youtube", {}).get("description", "")
    _, *blocks = re.split(r"(?im)^\s*Sources:\s*$", description)
    sources = blocks[-1] if blocks else ""
    article = None
    for line in sources.splitlines():
        url = urlsplit(line.strip().removeprefix("- "))
        name = unquote(url.path.removeprefix("/wiki/"))
        if url.hostname == "www.wikidata.org" and QID.fullmatch(name):
            return name
        if url.hostname == "en.wikipedia.org" and url.path.startswith("/wiki/") and not article:
            article = name.replace("_", " ")
    return article or meta["id"].replace("-", " ")


PROSE_NUMBERS = {"one", "first"}


def check_topic(path, subject=None):
    topic = json.loads(path.read_bytes())
    occurrences = []
    for c, chapter in enumerate(topic["chapters"]):
        for b, beat in enumerate(chapter["beats"]):
            occurrences.extend((f"chapters.{c}.beats.{b}.say", text, number, era)
                               for text, number, era in spoken_numbers(beat["say"]))
    if not occurrences:
        print("No numbers found in say lines.")
        return
    # A lone "one" or "first" is prose ("First they cut...", "this one"), not a claim to check.
    occurrences = [item for item in occurrences if item[1].lower() not in PROSE_NUMBERS]
    quantities, years = {}, {}
    try:
        sheet = lookup(subject or topic_subject(topic))
        print(f"{sheet['label']} ({sheet['qid']})")
        quantities, years = fact_numbers(sheet)
        # Facts of what the subject is part of (a temple's cave complex holds its World Heritage date).
        for claim in sheet["facts"].get("P361", []):
            parent = claim["value"].get("qid")
            if not parent:
                continue
            try:
                parent_sheet = lookup(parent)
            except (OSError, ValueError, KeyError):
                continue
            print(f"  part of {parent_sheet['label']} ({parent})")
            more_quantities, more_years = fact_numbers(parent_sheet)
            for table, extra in ((quantities, more_quantities), (years, more_years)):
                for number, props in extra.items():
                    table.setdefault(number, set()).update(f"{parent}:{prop}" for prop in props)
    except (OSError, ValueError, KeyError) as error:
        print(f"Could not load subject facts: {error}", file=sys.stderr)

    def named(prop):
        parent, _, own = prop.rpartition(":")
        return f"{prop} ({PROPERTIES[own]}{' of ' + parent if parent else ''})"

    for location, text, number, era in occurrences:
        matches = years.get(number, set()) | (set() if era else quantities.get(number, set()))
        status = "found in " + ", ".join(named(prop) for prop in sorted(matches)) if matches else "unverified"
        print(f"{location}: {text!r} — {status}")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("lookup", help="find a Wikidata item and its claims").add_argument("subject")
    commands.add_parser("summary", help="get a Wikipedia lead and section links").add_argument("title")
    skeleton = commands.add_parser("topic-skeleton", help="draft a topic around available facts")
    skeleton.add_argument("subject")
    skeleton.add_argument("--id", required=True)
    check = commands.add_parser("check-topic", help="compare narration numbers with Wikidata")
    check.add_argument("topic_json", type=Path)
    check.add_argument("--subject", help="override the subject with a Wikidata QID or search term")
    args = parser.parse_args(argv)
    try:
        if args.command == "check-topic":
            check_topic(args.topic_json, args.subject)
            return 0
        if args.command == "summary":
            result = summary(args.title)
        else:
            result = lookup(args.subject)
            if args.command == "topic-skeleton":
                result = topic_skeleton(result, args.id)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
        print(f"{args.command}: {error}", file=sys.stderr)
        return 0 if args.command == "check-topic" else 1


if __name__ == "__main__":
    sys.exit(main())
