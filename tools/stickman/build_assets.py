"""Rebuild the committed icon library, world outlines and map data from pinned upstream releases.

    python3 tools/stickman/build_assets.py          everything
    python3 tools/stickman/build_assets.py maps     only the map data (assets/maps, read by maps.py)

Downloads are verified against pinned SHA-256 hashes, so a rebuild either reproduces the committed files
or fails. To upgrade a source, change its URL and hash together, rebuild, and run the tests.
"""
import hashlib
import io
import json
import re
import tarfile
from pathlib import Path
from urllib.request import Request, urlopen

ASSETS = Path(__file__).with_name("assets")
ICONS = {
    "url": "https://registry.npmjs.org/@iconify-json/fluent-emoji-flat/-/fluent-emoji-flat-1.2.6.tgz",
    "sha256": "7d064769dee690815f823bc5bcc511d957198caf9f5edd8dd9c1aa48a6aeb175",
}
KEYWORDS = {
    "url": "https://cdn.jsdelivr.net/npm/emojibase-data@18.0.0/en/data.json",
    "sha256": "f8c561877ac08c3a33c96d1c02fd064b1dfbe24ddce8b6fd243ecb346ce96913",
}
WORLD = {
    "url": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/"
           "ne_110m_admin_0_countries.geojson",
    "sha256": "6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f",
}
NATURAL_EARTH = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/"
MAPS = {
    "countries": {"url": NATURAL_EARTH + "ne_10m_admin_0_countries.geojson",
                  "sha256": "239eec57ac17f100a11e2536cffc56752c318b50ae765b0918ff7aab4ce8f255"},
    "states": {"url": NATURAL_EARTH + "ne_10m_admin_1_states_provinces.geojson",
               "sha256": "22d0e3ad85eb3e27f17cabf8ba2d50e554fbc27a87796ff891d958185da62fb5"},
    "places": {"url": NATURAL_EARTH + "ne_10m_populated_places_simple.geojson",
               "sha256": "fd3fa867a320cbd5c5b6bb5bc550afeec2939fb2cef688e508007282a55ac42f"},
    "lines": {"url": NATURAL_EARTH + "ne_10m_admin_0_boundary_lines_land.geojson",
              "sha256": "74d9c16229c095fde65943a9919e337682f044bcebccb120764f38edf3b70f4a"},
}
# Map outlines keep detail to about a kilometre: enough for a state filling the frame at 1080p.
MAP_TOLERANCE = 0.01
# The icon library keeps to these simple SVG elements (the original Java2D renderer's limit); icons using
# anything more are left out.
SUPPORTED = {"g", "path", "circle", "ellipse", "rect"}
SKIN_TONE = re.compile(r"-(?:dark|light|medium|medium-dark|medium-light)$")
GROUPS = ("smileys", "people", "component", "nature", "food", "places", "activities", "objects", "symbols", "flags")


def fetch(source):
    request = Request(source["url"], headers={"User-Agent": "auto-video-generator-assets/1.0"})
    with urlopen(request, timeout=60) as response:
        data = response.read()
    digest = hashlib.sha256(data).hexdigest()
    if digest != source["sha256"]:
        raise SystemExit(f"{source['url']} has SHA-256 {digest}, expected {source['sha256']}")
    return data


def build_icons():
    with tarfile.open(fileobj=io.BytesIO(fetch(ICONS))) as archive:
        icons = json.load(archive.extractfile("package/icons.json"))["icons"]
        chars = json.load(archive.extractfile("package/chars.json"))
    emoji = {entry["hexcode"].lower().replace("-fe0f", ""): entry for entry in json.loads(fetch(KEYWORDS))}
    by_name = {}
    for codepoints, name in chars.items():
        entry = emoji.get(codepoints.replace("-fe0f", ""))
        if entry:
            by_name.setdefault(name, entry)
    library = {}
    for name, icon in sorted(icons.items()):
        body = icon["body"]
        if SKIN_TONE.search(name) or set(re.findall(r"<([a-zA-Z]+)", body)) - SUPPORTED:
            continue
        entry = by_name.get(name, {})
        group = entry.get("group")
        library[name] = {"svg": body, "group": GROUPS[group] if isinstance(group, int) else "other",
                         "tags": sorted(set(entry.get("tags", [])) - set(name.split("-")))}
    output = ASSETS / "icons" / "fluent-emoji-flat.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps({"source": ICONS["url"], "license": "MIT, Copyright (c) Microsoft Corporation",
                                  "size": 32, "icons": library}, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {len(library)} icons to {output}")


def build_world():
    countries = []
    for feature in json.loads(fetch(WORLD))["features"]:
        props, geometry = feature["properties"], feature["geometry"]
        polygons = geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]
        rings = [[[round(x, 2), round(y, 2)] for x, y in polygon[0]] for polygon in polygons]
        names = {props[key] for key in ("NAME", "NAME_LONG", "ADMIN", "NAME_EN", "FORMAL_EN", "SOVEREIGNT", "ABBREV")
                 if props.get(key)}
        names.update(alt.strip() for alt in (props.get("NAME_ALT") or "").split("|") if alt.strip())
        countries.append({"name": props["NAME"], "iso": props["ISO_A3"] if props["ISO_A3"] != "-99" else props["ADM0_A3"],
                          "names": sorted(names), "rings": rings})
    output = ASSETS / "world-110m.json"
    output.write_text(json.dumps({"source": WORLD["url"], "license": "Public domain (Natural Earth)",
                                  "countries": countries}, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {len(countries)} countries to {output}")


def _outer_rings(geometry, tolerance, digits=2):
    from maps import simplify

    polygons = geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]
    rings = []
    for polygon in polygons:
        ring = simplify(polygon[0], tolerance)
        xs, ys = [p[0] for p in ring], [p[1] for p in ring]
        if len(ring) < 4 or (max(xs) - min(xs) < tolerance * 4 and max(ys) - min(ys) < tolerance * 4):
            continue
        rings.append([[round(x, digits), round(y, digits)] for x, y in ring])
    return rings


def _names(props, keys, alternates=()):
    names = {props[k] for k in keys if props.get(k)}
    for k in alternates:
        names.update(alt.strip() for alt in (props.get(k) or "").split("|") if alt.strip())
    return sorted(names)


def _write(name, payload):
    output = ASSETS / "maps" / name
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(payload, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    return output


def build_maps():
    licence = "Public domain (Natural Earth)"
    countries = []
    for feature in json.loads(fetch(MAPS["countries"]))["features"]:
        props = feature["properties"]
        rings = _outer_rings(feature["geometry"], MAP_TOLERANCE)
        if not rings:
            continue
        countries.append({"name": props["NAME"], "iso": props["ADM0_A3"],
                          "names": _names(props, ("NAME", "NAME_LONG", "ADMIN", "NAME_EN", "FORMAL_EN", "GEOUNIT",
                                                  "ABBREV"), ("NAME_ALT",)),
                          "label": [round(props["LABEL_X"], 3), round(props["LABEL_Y"], 3)], "rings": rings})
    print(f"Wrote {len(countries)} countries to "
          f"{_write('countries-10m.json', {'source': MAPS['countries']['url'], 'license': licence, 'countries': countries})}")
    states = []
    for feature in json.loads(fetch(MAPS["states"]))["features"]:
        props = feature["properties"]
        if not feature["geometry"] or not props.get("name"):
            continue
        rings = _outer_rings(feature["geometry"], MAP_TOLERANCE)
        if not rings:
            continue
        states.append({"name": props["name"], "country": props["admin"], "iso": props["adm0_a3"],
                       "names": _names(props, ("name", "name_en", "gn_name", "woe_name"), ("name_alt",)),
                       "label": [round(props["longitude"], 3), round(props["latitude"], 3)], "rings": rings})
    print(f"Wrote {len(states)} states and provinces to "
          f"{_write('states-10m.json', {'source': MAPS['states']['url'], 'license': licence, 'states': states})}")
    fields = ["name", "ascii", "alt", "iso", "country", "region", "lon", "lat", "pop"]
    rows = []
    for feature in json.loads(fetch(MAPS["places"]))["features"]:
        p = feature["properties"]
        rows.append([p["name"], p["nameascii"], p["namealt"] or "", p["adm0_a3"], p["adm0name"], p["adm1name"] or "",
                     round(p["longitude"], 4), round(p["latitude"], 4), int(p["pop_max"] or 0)])
    print(f"Wrote {len(rows)} places to "
          f"{_write('places-10m.json', {'source': MAPS['places']['url'], 'license': licence, 'fields': fields, 'places': rows})}")
    from maps import simplify

    lines = []
    for feature in json.loads(fetch(MAPS["lines"]))["features"]:
        p, geometry = feature["properties"], feature["geometry"]
        kind = re.sub(r"\s*\((please )?verify\)$", "", p["FEATURECLA"] or "")
        if kind == "International boundary" or not geometry:
            continue
        parts = geometry["coordinates"] if geometry["type"] == "MultiLineString" else [geometry["coordinates"]]
        paths = [[[round(x, 3), round(y, 3)] for x, y in simplify(part, MAP_TOLERANCE / 2)] for part in parts]
        lines.append({"kind": kind, "name": p.get("NAME") or "", "left": p.get("ADM0_A3_L") or "",
                      "right": p.get("ADM0_A3_R") or "", "paths": paths})
    print(f"Wrote {len(lines)} boundary lines to "
          f"{_write('lines-10m.json', {'source': MAPS['lines']['url'], 'license': licence, 'lines': lines})}")


if __name__ == "__main__":
    import sys

    if sys.argv[1:] == ["maps"]:
        build_maps()
    else:
        build_icons()
        build_world()
        build_maps()
