"""Rebuild the committed icon library and world outlines from pinned upstream releases.

    python3 tools/stickman/build_assets.py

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


if __name__ == "__main__":
    build_icons()
    build_world()
