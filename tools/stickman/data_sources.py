"""Fetch keyless documentary data and cache the JSON responses locally."""
import argparse
import hashlib
import json
import math
import re
import tempfile
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

USER_AGENT = "auto-video-generator/1.0 (documentary cards)"
CACHE = Path(__file__).resolve().parents[2] / "storage" / "cache" / "data"
WORLD_BANK = "https://api.worldbank.org/v2"
WIKIDATA = "https://query.wikidata.org/sparql"


def _cache_path(url, source):
    key = hashlib.sha256(url.encode()).hexdigest()
    return CACHE / f"{source}-{key}.json"


def _get_json(url, path):
    if path.is_file():
        return json.loads(path.read_text(encoding="utf-8"))
    request = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urlopen(request, timeout=30) as response:
        return json.load(response)


def _cache_json(path, data):
    if path.is_file():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, encoding="utf-8", delete=False) as stream:
        temp = Path(stream.name)
        try:
            json.dump(data, stream, ensure_ascii=False, allow_nan=False)
            stream.close()
            temp.replace(path)
        finally:
            temp.unlink(missing_ok=True)


def worldbank(iso, indicator, start, end, every=1):
    """Series points oldest first, sampling every n years from start and skipping missing values."""
    if not re.fullmatch(r"[A-Za-z]{2,3}", iso):
        raise ValueError("country must be a two- or three-letter ISO code")
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]*", indicator):
        raise ValueError("indicator must be a World Bank indicator code")
    if not 1 <= start <= end <= 9999 or every < 1:
        raise ValueError("years must be in ascending order (1–9999) and --every must be positive")
    url = f"{WORLD_BANK}/country/{iso.upper()}/indicator/{indicator}"
    params = {"format": "json", "date": f"{start}:{end}", "per_page": 1000}
    series = []
    page = 1
    while True:
        request_url = f"{url}?{urlencode(dict(params, page=page))}"
        path = _cache_path(request_url, "worldbank")
        data = _get_json(request_url, path)
        if not (isinstance(data, list) and len(data) == 2 and isinstance(data[0], dict)
                and isinstance(data[1], list)):
            raise ValueError("World Bank returned no observations; check the country, indicator and years")
        pages = int(data[0]["pages"])
        for row in data[1]:
            year, value = int(row["date"]), row["value"]
            if start <= year <= end and (year - start) % every == 0 and value is not None:
                if type(value) not in (int, float) or not math.isfinite(value):
                    raise ValueError(f"World Bank value for {year} is not a finite number")
                series.append({"label": str(year), "value": value})
        _cache_json(path, data)
        if page >= pages:
            break
        page += 1
    return {"series": sorted(series, key=lambda point: int(point["label"])), "source": "World Bank"}


def sparql(query):
    """Wikidata SELECT results as a list of SPARQL JSON binding rows."""
    if not query.strip():
        raise ValueError("SPARQL query is empty")
    url = f"{WIKIDATA}?{urlencode({'query': query, 'format': 'json'})}"
    path = _cache_path(url, "wikidata")
    data = _get_json(url, path)
    results = data.get("results") if isinstance(data, dict) else None
    if not isinstance(results, dict) or not isinstance(results.get("bindings"), list):
        raise ValueError("Wikidata returned no bindings; use a SELECT query")
    _cache_json(path, data)
    return results["bindings"]


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    indicator = commands.add_parser("worldbank", help="print chart series and source as JSON")
    indicator.add_argument("iso")
    indicator.add_argument("indicator")
    indicator.add_argument("start", type=int)
    indicator.add_argument("end", type=int)
    indicator.add_argument("--every", type=int, default=1)
    query = commands.add_parser("sparql", help="print Wikidata SELECT binding rows as JSON")
    query.add_argument("file", type=Path)
    args = parser.parse_args(argv)
    try:
        result = (worldbank(args.iso, args.indicator, args.start, args.end, args.every)
                  if args.command == "worldbank" else sparql(args.file.read_text(encoding="utf-8")))
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.exit(1, f"{args.command}: {error}\n")
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
