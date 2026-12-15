"""Region maps for documentary/RegionMap.tsx: names to shapes, the geometry a map scene needs, and its timing.

A map scene is written compactly (by hand or by compile_topic.py) and built here by remotion_render.prepare:

    "map": {"view": "region:Jammu and Kashmir", "zoom_from": "country:India",
            "regions": [{"name": "region:Jammu and Kashmir", "label": "Jammu and Kashmir", "start": 2.6}],
            "pins": [{"label": "Srinagar", "start": 3.4, "at_word": "srinagar"}],
            "routes": [{"from": "Delhi", "to": "Srinagar", "start": 5}],
            "lines": [{"boundary": "Line of control", "between": ["India", "Pakistan"], "label": "Line of Control"}],
            "heading": "A valley between three countries"}

`view` and `zoom_from` are "world", "country:<name>", "region:<state or province>" or a box [west, south, east,
north]; the camera fits the view and everything shaded, pinned or drawn on it. Pins and route ends are places from
the bundled gazetteer ("Srinagar", "Leh, India") or {"lat", "lon"}. A line follows a bundled boundary (a line of
control, a disputed border) or runs `through` places and points. Every element starts at `start` seconds, or on its
`at_word` once the voice is recorded (remotion_render.fit_overlays).

Wave 3 D2 adds three map moves. A region starts in its `side` colour ("gold", the default, or "red") and, with
`changes_hands` ({label, at_word or start}), turns to the other side's colour on that word, its label changing to the
new one: territory changing hands. `fronts` are front lines ({through, push, label, side}) that draw themselves with
arrows pushing toward a compass `push` ("north-east"). `place_label` is typed onto the place the camera zooms to as it
arrives.

Set `base` to "relief" for Natural Earth terrain or "paper" for parchment. The default is flat shading.

Geometry is Natural Earth 1:10m (public domain), rebuilt by build_assets.py. Countries are drawn as Natural Earth
draws them, with de facto borders; disputed areas follow its default point of view.
"""
import json
import math
import re
from functools import lru_cache
from pathlib import Path

ASSETS = Path(__file__).with_name("assets") / "maps"
WORLD_BOX = (-180.0, -58.0, 180.0, 80.0)
ASPECT = 16 / 9
FRAME_WIDTH = 1920
MAX_REGIONS, MAX_PINS, MAX_ROUTES, MAX_LINES, MAX_FRONTS = 6, 8, 4, 4, 3
MAX_FACES = 3                # docs/plan-effects-and-script.md step 2: faces in circles pinned to places
VEHICLES = ("plane", "ship")
BUBBLE_SECONDS = 3.5         # a speech bubble stays this long
BUBBLE_WORDS = 8
LABEL_LIMIT = 32
COUNTRY_ALIASES = {
    "usa": "United States of America", "us": "United States of America", "u.s.": "United States of America",
    "america": "United States of America", "united states": "United States of America",
    "uk": "United Kingdom", "u.k.": "United Kingdom", "britain": "United Kingdom", "great britain": "United Kingdom",
    "holland": "Netherlands", "burma": "Myanmar", "czech republic": "Czechia", "uae": "United Arab Emirates",
    "russian federation": "Russia", "persia": "Iran", "turkiye": "Turkey", "türkiye": "Turkey",
    "south korea": "South Korea", "north korea": "North Korea",
}
# Seconds the camera takes, and when map elements come in when no word or time is given.
ZOOM_START = 0.3
ELEMENT_GAP = 0.45
DRAW_SECONDS = {"routes": 1.6, "lines": 1.8, "fronts": 1.6}
SIDES = ("gold", "red")
TURN_AFTER = 2.0       # seconds after a region shades that it changes hands, when no word or time is given
TURN_SECONDS = 0.9     # how long the shade takes to change colour
# Compass words for a front's push, as bearings in degrees (0 north, 90 east).
PUSHES = {"north": 0, "north-east": 45, "east": 90, "south-east": 135, "south": 180, "south-west": 225, "west": 270,
          "north-west": 315}


class MapError(ValueError):
    """A name the map cannot place, in words the topic's writer can act on."""


# --- Geometry -------------------------------------------------------------------------------------------------------

def simplify(points, tolerance):
    """Douglas-Peucker: the fewest points within `tolerance` degrees of the line."""
    if len(points) < 3 or tolerance <= 0:
        return list(points)
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    limit = tolerance * tolerance
    while stack:
        a, b = stack.pop()
        ax, ay = points[a]
        bx, by = points[b]
        dx, dy = bx - ax, by - ay
        length = dx * dx + dy * dy or 1e-18
        far, at = -1.0, -1
        for i in range(a + 1, b):
            px, py = points[i]
            t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / length))
            ex, ey = ax + t * dx - px, ay + t * dy - py
            d = ex * ex + ey * ey
            if d > far:
                far, at = d, i
        if at > 0 and far > limit:
            keep[at] = True
            stack += [(a, at), (at, b)]
    return [p for p, kept in zip(points, keep) if kept]


def box_of(points):
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    return (min(xs), min(ys), max(xs), max(ys))


def union(*boxes):
    boxes = [b for b in boxes if b]
    if not boxes:
        return None
    return (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))


def overlaps(a, b):
    return a[0] <= b[2] and b[0] <= a[2] and a[1] <= b[3] and b[1] <= a[3]


def grow(box, share):
    w, h = box[2] - box[0], box[3] - box[1]
    return (box[0] - w * share, box[1] - h * share, box[2] + w * share, box[3] + h * share)


def clip(ring, box):
    """Sutherland-Hodgman: the part of a polygon ring inside `box`."""
    west, south, east, north = box
    edges = ((lambda p: p[0] >= west, lambda a, b: _cross_x(a, b, west)),
             (lambda p: p[0] <= east, lambda a, b: _cross_x(a, b, east)),
             (lambda p: p[1] >= south, lambda a, b: _cross_y(a, b, south)),
             (lambda p: p[1] <= north, lambda a, b: _cross_y(a, b, north)))
    out = list(ring)
    for inside, cross in edges:
        if not out:
            break
        points, out = out, []
        previous = points[-1]
        for point in points:
            if inside(point):
                if not inside(previous):
                    out.append(cross(previous, point))
                out.append(point)
            elif inside(previous):
                out.append(cross(previous, point))
            previous = point
    return out


def _cross_x(a, b, x):
    t = (x - a[0]) / ((b[0] - a[0]) or 1e-12)
    return [x, a[1] + t * (b[1] - a[1])]


def _cross_y(a, b, y):
    t = (y - a[1]) / ((b[1] - a[1]) or 1e-12)
    return [a[0] + t * (b[0] - a[0]), y]


def fitted(box, lat0):
    """`box` widened to the 16:9 frame, as the renderer frames it (x scaled by cos(lat0))."""
    cos = math.cos(math.radians(lat0))
    west, south, east, north = box
    width, height = (east - west) * cos, north - south
    if width / max(height, 1e-9) > ASPECT:
        height = width / ASPECT
    else:
        width = height * ASPECT
    cx, cy = (west + east) / 2, (south + north) / 2
    half_lon, half_lat = width / cos / 2, height / 2
    return (cx - half_lon, cy - half_lat, cx + half_lon, cy + half_lat)


def degrees_per_pixel(box, lat0):
    framed = fitted(box, lat0)
    return (framed[2] - framed[0]) * math.cos(math.radians(lat0)) / FRAME_WIDTH


def rounded(points, digits=3):
    return [[round(x, digits), round(y, digits)] for x, y in points]


# --- The bundled data -----------------------------------------------------------------------------------------------

def _load(name):
    path = ASSETS / name
    if not path.exists():
        raise MapError(f"the map data {path.name} is missing; run python3 tools/stickman/build_assets.py maps")
    return json.loads(path.read_text(encoding="utf-8"))


@lru_cache(maxsize=None)
def countries():
    return _load("countries-10m.json")["countries"]


@lru_cache(maxsize=None)
def states():
    return _load("states-10m.json")["states"]


@lru_cache(maxsize=None)
def places():
    data = _load("places-10m.json")
    return [dict(zip(data["fields"], row)) for row in data["places"]]


@lru_cache(maxsize=None)
def boundaries():
    return _load("lines-10m.json")["lines"]


def key(name):
    return re.sub(r"\s+", " ", re.sub(r"^the\s+", "", str(name).strip().casefold()))


@lru_cache(maxsize=None)
def _country_index():
    index = {}
    for record in countries():
        for name in record["names"]:
            index.setdefault(key(name), record)
    for alias, name in COUNTRY_ALIASES.items():
        found = next((c for c in countries() if c["name"] == name), None)
        if found:
            index[alias] = found
    return index


def country(name):
    found = _country_index().get(key(name))
    if not found:
        raise MapError(f"no country called {name!r} on the map")
    return found


def _split_country(name):
    """("Punjab", "Pakistan") for "Punjab, Pakistan"; the country part only when it names a country."""
    head, sep, tail = str(name).rpartition(",")
    if sep and _country_index().get(key(tail)):
        return head.strip(), _country_index()[key(tail)]["iso"]
    return str(name).strip(), None


@lru_cache(maxsize=None)
def _state_index():
    index = {}
    for record in states():
        for name in record["names"]:
            index.setdefault(key(name), []).append(record)
    return index


def state(name, prefer=()):
    """A state or province by name; "Punjab, Pakistan" or a preferred country settles a name two countries use."""
    wanted, iso = _split_country(name)
    found = _state_index().get(key(wanted), [])
    if iso:
        found = [s for s in found if s["iso"] == iso]
    if not found:
        raise MapError(f"no state or province called {name!r} on the map")
    unique = {s["name"] + s["iso"]: s for s in found}
    if len(unique) == 1:
        return found[0]
    preferred = [s for s in found if s["iso"] in prefer]
    if len({s["name"] + s["iso"] for s in preferred}) == 1:
        return preferred[0]
    options = ", ".join(sorted(f"{s['name']}, {s['country']}" for s in unique.values()))
    raise MapError(f"{name!r} could be {options}; add the country after a comma")


def place(name, prefer=()):
    """(name, lon, lat) of a city or town in the gazetteer; the preferred countries, then the largest, win a tie."""
    wanted, iso = _split_country(name)
    found = [p for p in places() if key(wanted) in (key(p["name"]), key(p["ascii"])) or key(wanted) in
             [key(alt) for alt in (p["alt"] or "").split("|") if alt]]
    if iso:
        found = [p for p in found if p["iso"] == iso]
    if not found:
        raise MapError(f"no place called {name!r} in the gazetteer; give its lat and lon")
    found.sort(key=lambda p: (p["iso"] not in prefer, -p["pop"]))
    best = found[0]
    return best["name"], best["lon"], best["lat"]


def boundary(name, between=()):
    """Paths of a bundled boundary line ("Line of control", "disputed") between the named countries, joined end to
    end where they meet."""
    wanted = key(name)
    isos = {country(c)["iso"] for c in between}
    found = [line for line in boundaries()
             if wanted in (key(line["name"] or ""), key(line["kind"])) or wanted in key(line["kind"])]
    if isos:
        found = [line for line in found if isos <= {line["left"], line["right"]}]
    if not found:
        raise MapError(f"no boundary line called {name!r}" + (f" between {', '.join(between)}" if between else ""))
    pairs = {tuple(sorted((line["left"] or "", line["right"] or ""))) for line in found}
    if len(pairs) > 1:
        options = "; ".join(sorted(" and ".join(pair) for pair in pairs))
        raise MapError(f"{name!r} runs between several pairs of countries ({options}); name two in between")
    return join_paths([path for line in found for path in line["paths"]])


def join_paths(paths):
    """Chain paths that share an end into fewer, longer ones, so a line draws on in one stroke."""
    paths = [list(p) for p in paths if len(p) >= 2]
    joined = True
    while joined and len(paths) > 1:
        joined = False
        for i in range(len(paths)):
            for j in range(len(paths)):
                if i == j:
                    continue
                a, b = paths[i], paths[j]
                close = lambda p, q: abs(p[0] - q[0]) < 1e-6 and abs(p[1] - q[1]) < 1e-6
                if close(a[-1], b[0]):
                    merged = a + b[1:]
                elif close(a[-1], b[-1]):
                    merged = a + b[-2::-1]
                elif close(a[0], b[0]):
                    merged = a[::-1] + b[1:]
                else:
                    continue
                paths = [p for k, p in enumerate(paths) if k not in (i, j)] + [merged]
                joined = True
                break
            if joined:
                break
    return paths


def main_box(rings):
    """The box of a shape's largest ring and the rings near it, leaving out far islands and overseas territory."""
    largest = max(rings, key=lambda r: (lambda b: (b[2] - b[0]) * (b[3] - b[1]))(box_of(r)))
    core = box_of(largest)
    near = grow(core, 0.35)
    return union(*[box_of(r) for r in rings if overlaps(box_of(r), near)])


# --- Building a map scene -------------------------------------------------------------------------------------------

def area(spec, prefer=()):
    """(box, focus country iso or None, label) for a view, zoom_from or region written as text or a box."""
    if isinstance(spec, (list, tuple)):
        if len(spec) != 4 or not spec[0] < spec[2] or not spec[1] < spec[3]:
            raise MapError("a map box is [west, south, east, north] in degrees")
        return tuple(float(v) for v in spec), None, None
    text = str(spec).strip()
    if text == "world":
        return WORLD_BOX, None, None
    kind, _, name = text.partition(":")
    if kind == "country" and name:
        record = country(name)
        return main_box(record["rings"]), record["iso"], record["name"]
    if kind == "region" and name:
        record = state(name, prefer)
        return main_box(record["rings"]), record["iso"], record["name"]
    raise MapError(f"a map view is world, country:<name>, region:<state> or a box, not {text!r}")


def shape(name, prefer=()):
    """A shaded region: a state written "region:<name>", or a country, or failing that a state."""
    text = str(name).strip()
    if text.startswith("region:"):
        return state(text.split(":", 1)[1].strip(), prefer)
    try:
        return country(text.split(":", 1)[1] if text.startswith("country:") else text)
    except MapError:
        try:
            return state(text, prefer)
        except MapError:
            raise MapError(f"no country, state or province called {text!r} on the map") from None


def point(spec, pins, prefer):
    """(label, lon, lat) for a pin, a route end or a line point: {"lat", "lon"}, a pin's label or a place name."""
    if isinstance(spec, dict) and "lat" in spec and "lon" in spec:
        return spec.get("label", ""), float(spec["lon"]), float(spec["lat"])
    if isinstance(spec, (list, tuple)) and len(spec) == 2:
        return "", float(spec[1]), float(spec[0])
    name = spec.get("label") if isinstance(spec, dict) else spec
    for pin in pins:
        if key(pin["label"]) == key(name):
            return pin["label"], pin["at"][0], pin["at"][1]
    return place(name, prefer)


def _label(text, what):
    text = str(text or "").strip()
    if len(text) > LABEL_LIMIT:
        raise MapError(f"{what} {text!r} is longer than {LABEL_LIMIT} characters")
    return text


def arc(a, b, lat0, bend):
    """Points along a gentle curve from a to b (lon, lat), bowed by `bend` of its length, in the renderer's plane."""
    cos = math.cos(math.radians(lat0))
    ax, ay, bx, by = a[0] * cos, a[1], b[0] * cos, b[1]
    mx, my = (ax + bx) / 2, (ay + by) / 2
    dx, dy = bx - ax, by - ay
    cx, cy = mx - dy * bend, my + dx * bend
    out = []
    for i in range(33):
        t = i / 32
        x = (1 - t) ** 2 * ax + 2 * (1 - t) * t * cx + t * t * bx
        y = (1 - t) ** 2 * ay + 2 * (1 - t) * t * cy + t * t * by
        out.append([round(x / cos, 4), round(y, 4)])
    return out


def along(paths, share):
    """The point `share` of the way along a list of paths (lon, lat), for a line's label."""
    lengths = [math.dist(p, q) for path in paths for p, q in zip(path, path[1:])]
    goal, walked = sum(lengths) * share, 0.0
    for path in paths:
        for p, q in zip(path, path[1:]):
            step = math.dist(p, q)
            if walked + step >= goal and step:
                t = (goal - walked) / step
                return [round(p[0] + t * (q[0] - p[0]), 4), round(p[1] + t * (q[1] - p[1]), 4)]
            walked += step
    return paths[-1][-1]


def _rings(record, box, tolerance, clip_box=None):
    out = []
    for ring in record["rings"]:
        if not overlaps(box_of(ring), box):
            continue
        b = box_of(ring)
        if (b[2] - b[0]) < tolerance * 3 and (b[3] - b[1]) < tolerance * 3:
            continue  # smaller than a few pixels
        points = simplify(ring, tolerance)
        if clip_box:
            points = clip(points, clip_box)
        if len(points) >= 3:
            out.append(rounded(points, digits_for(tolerance)))
    return out


def digits_for(tolerance):
    """Decimal places that keep a simplified outline's detail and no more."""
    return 2 if tolerance >= 0.008 else 3


def _timing(entry, out, default, floor=0.0):
    """`start` as written (never before `floor`, when the camera has nearly arrived), or `default`."""
    out["start"] = round(max(floor, float(entry.get("start", default))), 2)
    if entry.get("at_word"):
        out["at_word"] = str(entry["at_word"])
    return out


def build(spec):
    """The render record RegionMap.tsx draws, from a compact map spec (see the module docstring)."""
    if "camera" in spec:
        return spec  # already built
    base = spec.get("base", "flat")
    if base not in ("flat", "relief", "paper"):
        raise MapError("base must be flat, relief or paper")
    prefer = []
    requested_view = spec.get("view", "world")
    view, focus, _ = area(requested_view)
    if focus:
        prefer.append(focus)
    regions_in = list(spec.get("regions") or [])
    pins_in = list(spec.get("pins") or [])
    routes_in = list(spec.get("routes") or [])
    lines_in = list(spec.get("lines") or [])
    fronts_in = list(spec.get("fronts") or [])
    faces_in = list(spec.get("faces") or [])
    for name, items, limit in (("regions", regions_in, MAX_REGIONS), ("pins", pins_in, MAX_PINS),
                               ("routes", routes_in, MAX_ROUTES), ("lines", lines_in, MAX_LINES),
                               ("fronts", fronts_in, MAX_FRONTS), ("faces", faces_in, MAX_FACES)):
        if len(items) > limit:
            raise MapError(f"a map takes at most {limit} {name}")

    shaded = []
    for entry in regions_in:
        entry = entry if isinstance(entry, dict) else {"name": entry}
        record = shape(entry["name"], prefer)
        shaded.append((entry, record))
        if record["iso"] not in prefer:
            prefer.append(record["iso"])
    pins = []
    for entry in pins_in:
        entry = entry if isinstance(entry, dict) else {"label": entry}
        name, lon, lat = point(entry if "lat" in entry else entry.get("place") or entry["label"], [], prefer)
        pins.append((entry, {"label": _label(entry.get("label") or name, "pin label"), "at": [round(lon, 4), round(lat, 4)]}))
    pinned = [p for _, p in pins]
    routes = []
    for entry in routes_in:
        a = point(entry["from"], pinned, prefer)
        b = point(entry["to"], pinned, prefer)
        via = [point(v, pinned, prefer) for v in entry.get("via") or []]
        routes.append((entry, [a, *via, b]))
    lines = []
    for entry in lines_in:
        if entry.get("boundary"):
            paths = boundary(entry["boundary"], entry.get("between") or ())
        else:
            through = [point(p, pinned, prefer) for p in entry.get("through") or []]
            if len(through) < 2:
                raise MapError("a line needs a boundary or at least two points to run through")
            paths = [[[lon, lat] for _, lon, lat in through]]
        lines.append((entry, paths))
    fronts = []
    for entry in fronts_in:
        through = [point(p, pinned, prefer) for p in entry.get("through") or []]
        if len(through) < 2:
            raise MapError("a front needs at least two points to run through")
        if entry.get("push") not in PUSHES:
            raise MapError(f"a front's push is one of {', '.join(PUSHES)}")
        if entry.get("side", "red") not in SIDES:
            raise MapError("a front's side is gold or red")
        fronts.append((entry, [[lon, lat] for _, lon, lat in through]))
    faces = []
    for entry in faces_in:
        if not entry.get("photo"):
            raise MapError("a face on a map needs its photo")
        _, lon, lat = point(entry if "lat" in entry else entry.get("place") or entry["name"], pinned, prefer)
        faces.append((entry, [round(lon, 4), round(lat, 4)]))
    bubble = None
    if said := spec.get("bubble"):
        if len(str(said.get("text", "")).split()) > BUBBLE_WORDS:
            raise MapError(f"a speech bubble holds at most {BUBBLE_WORDS} words")
        _, lon, lat = point(said if "lat" in said else said.get("place"), pinned, prefer)
        bubble = (said, [round(lon, 4), round(lat, 4)])

    # The camera ends on the view and everything drawn on it.
    drawn = [main_box(r["rings"]) for _, r in shaded]
    drawn += [box_of([p["at"]]) for p in pinned]
    drawn += [box_of([[lon, lat] for _, lon, lat in pts]) for _, pts in routes]
    drawn += [box_of([pt for path in paths for pt in path]) for _, paths in lines]
    drawn += [box_of(points) for _, points in fronts]
    drawn += [box_of([at]) for _, at in faces] + ([box_of([bubble[1]])] if bubble else [])
    target = union(view, *drawn)
    width, height = target[2] - target[0], target[3] - target[1]
    # Pins and route ends need room for the marker and its label, not only their point.
    pad = (0.18 if pinned or routes or faces or bubble else 0.1) if requested_view != "world" else 0.0
    to = grow(target, pad) if pad else target
    to = (to[0], max(-85.0, to[1]), to[2], min(85.0, to[3]))
    # Keep intentional site-scale boxes. A small named region needs more geographic context.
    explicit_view = isinstance(requested_view, (list, tuple))
    if not explicit_view and (width < 0.6 or height < 0.4):
        to = grow((target[0] - 0.6, target[1] - 0.4, target[2] + 0.6, target[3] + 0.4), 0.1)
    lat0 = max(-70.0, min(70.0, (to[1] + to[3]) / 2))
    start = None
    if spec.get("zoom_from"):
        start = area(spec["zoom_from"], prefer)[0]
    camera = {"to": [round(v, 6 if explicit_view else 3) for v in to],
              "start": 0.0, "duration": 0.0, "push": 0.04}
    if start:
        ratio = max((start[2] - start[0]) / max(to[2] - to[0], 1e-6), (to[2] - to[0]) / max(start[2] - start[0], 1e-6))
        camera.update({"from": [round(v, 6 if isinstance(spec["zoom_from"], (list, tuple)) else 3) for v in start],
                       "start": ZOOM_START,
                       "duration": round(min(3.4, 1.4 + 0.45 * math.log2(max(ratio, 1.0))), 2)})

    # Geometry: a coarse layer for the whole journey, and a detailed layer for the view the camera settles on.
    fine_tol = degrees_per_pixel(to, lat0) * 1.1
    seen_box = grow(fitted(union(to, start) if start else to, lat0), 0.12)
    coarse_tol = degrees_per_pixel(union(to, start), lat0) * 1.6 if start else fine_tol
    focus_isos = {iso for iso in prefer}

    def land(tol, box, clip_box=None):
        out = []
        for record in countries():
            rings = _rings(record, box, tol, clip_box)
            if rings:
                entry = {"name": record["name"], "rings": rings}
                if record["iso"] in focus_isos:
                    entry["focus"] = True
                out.append(entry)
        return out

    record = {"lat0": round(lat0, 3), "camera": camera}
    if "base" in spec:
        record["base"] = base
    if start and coarse_tol > fine_tol * 2.5:
        detail_box = grow(fitted(to, lat0), 0.3)
        record["land"] = land(coarse_tol, seen_box)
        record["detail"] = {"clip": [round(v, 3) for v in detail_box], "land": land(fine_tol, detail_box, detail_box)}
    else:
        record["land"] = land(fine_tol, seen_box, grow(seen_box, 0.05))

    # State borders inside the focus countries, once the camera is close enough to read them.
    framed = fitted(to, lat0)
    if framed[2] - framed[0] < 70:
        border_box = grow(framed, 0.3)
        record["states"] = [rounded(clip(simplify(ring, fine_tol), border_box), digits_for(fine_tol)) for s in states()
                            if s["iso"] in focus_isos for ring in s["rings"]
                            if overlaps(box_of(ring), border_box) and len(ring) > 3
                            and len(clip(simplify(ring, fine_tol), border_box)) >= 3]

    # What labels keep clear of: pins, and the points of lines and routes.
    avoid = [p["at"] for p in pinned] + [[lon, lat] for _, pts in routes for _, lon, lat in pts]
    avoid += [pt for _, paths in lines for path in paths for pt in path[::max(1, len(path) // 80)]]
    avoid += [pt for _, points in fronts for pt in points] + [along([points], 0.5) for _, points in fronts]
    avoid += [at for _, at in faces] + ([bubble[1]] if bubble else [])
    order = 0
    settle = camera["start"] + camera["duration"] if start else 0.4
    floor = max(0.0, settle - 0.4) if start else 0.0
    regions = []
    for entry, shaded_record in shaded:
        label = entry.get("label", shaded_record["name"])
        out = {"name": shaded_record["name"], "rings": _rings(shaded_record, grow(fitted(to, lat0), 0.3), fine_tol),
               "at": interior(shaded_record["rings"], avoid, shaded_record["label"])}
        if label:
            out["label"] = _label(label, "region label")
        side = entry.get("side", "gold")
        if side not in SIDES:
            raise MapError("a region's side is gold or red")
        if side != "gold":
            out["side"] = side
        if entry.get("flag"):
            out["flag"] = entry["flag"]  # a staged photo record: the flag fills the shape as it shades
        _timing(entry, out, settle + ELEMENT_GAP * order, floor)
        if (turn := entry.get("changes_hands")) is not None:
            turned = {"label": _label(turn["label"], "region label")} if turn.get("label") else {}
            out["turn"] = _timing(turn, turned, out["start"] + TURN_AFTER, out["start"] + 0.7)
        regions.append(out)
        order += 1
    record["regions"] = regions
    record["lines"] = []
    for entry, paths in lines:
        simplified = [rounded(simplify(path, fine_tol), 4) for path in paths]
        out = {"paths": simplified, "style": entry.get("style", "dashed"),
               "duration": float(entry.get("duration", DRAW_SECONDS["lines"]))}
        if entry.get("label"):
            out["label"] = _label(entry["label"], "line label")
            out["label_at"] = along(simplified, 0.55)
        record["lines"].append(_timing(entry, out, settle + ELEMENT_GAP * order, floor))
        order += 1
    record["pins"] = []
    for entry, pin in pins:
        record["pins"].append(_timing(entry, dict(pin), settle + ELEMENT_GAP * order, floor))
        order += 1
    record["routes"] = []
    for entry, points in routes:
        ends = [[lon, lat] for _, lon, lat in points]
        bend = float(entry.get("curve", 0.16))
        path = []
        for a, b in zip(ends, ends[1:]):
            leg = arc(a, b, lat0, bend) if bend else [[round(a[0], 4), round(a[1], 4)], [round(b[0], 4), round(b[1], 4)]]
            path += leg if not path else leg[1:]
        out = {"points": path, "style": entry.get("style", "solid"),
               "duration": float(entry.get("duration", DRAW_SECONDS["routes"]))}
        if entry.get("label"):
            out["label"] = _label(entry["label"], "route label")
            out["label_at"] = along([path], 0.5)
        if vehicle := entry.get("vehicle"):
            if vehicle not in VEHICLES:
                raise MapError("a route's vehicle is plane or ship")
            out["vehicle"] = vehicle
        record["routes"].append(_timing(entry, out, settle + ELEMENT_GAP * order, floor))
        order += 1
    record["fronts"] = []
    for entry, points in fronts:
        path = rounded(points, 4)
        out = {"paths": [path], "push": PUSHES[entry["push"]],
               "duration": float(entry.get("duration", DRAW_SECONDS["fronts"]))}
        if entry.get("side", "red") != "red":
            out["side"] = entry["side"]
        if entry.get("label"):
            out["label"] = _label(entry["label"], "front label")
            out["label_at"] = along([path], 0.5)
        record["fronts"].append(_timing(entry, out, settle + ELEMENT_GAP * order, floor))
        order += 1
    record["faces"] = []
    for entry, at in faces:
        out = {"name": _label(entry.get("name"), "face name"), "at": at, "photo": entry["photo"]}
        record["faces"].append(_timing(entry, out, settle + ELEMENT_GAP * order, floor))
        order += 1
    if bubble:
        said, at = bubble
        out = {"text": str(said["text"]).strip(), "at": at, "duration": float(said.get("duration", BUBBLE_SECONDS))}
        record["bubble"] = _timing(said, out, settle + ELEMENT_GAP * order, floor)
        order += 1
    if spec.get("place_label"):
        record["typed"] = {"text": _label(spec["place_label"], "place label"), "start": round(settle, 2)}
    record["labels"] = labels(to, lat0, focus_isos, [r for _, r in shaded], avoid)
    if spec.get("heading"):
        record["heading"] = str(spec["heading"])[:48]
    if style := spec.get("style"):
        if style not in ("plain", "glow"):
            raise MapError("style must be plain or glow")
        record["style"] = style
    return record


def clear_of(point, avoid, dx, dy):
    """Whether `point` keeps at least (dx, dy) degrees from every point in `avoid` (pins, lines, routes)."""
    return all(abs(point[0] - a[0]) >= dx or abs(point[1] - a[1]) >= dy for a in avoid)


def interior(rings, avoid=(), near=None):
    """A point well inside a shape for its label: `near` (Natural Earth's label point) when it is inside and clear of
    what is drawn, otherwise the inside point closest to the middle of the shape that is clear of it."""
    box = main_box(rings)
    dx, dy = (box[2] - box[0]) / 10, (box[3] - box[1]) / 10
    main = [ring for ring in rings if overlaps(box_of(ring), box)]
    if near and any(inside(near, ring) for ring in main) and clear_of(near, avoid, dx, dy):
        return [round(near[0], 3), round(near[1], 3)]
    cols = rows = 14
    grid = [(box[0] + (box[2] - box[0]) * (i + 0.5) / cols, box[1] + (box[3] - box[1]) * (j + 0.5) / rows)
            for i in range(cols) for j in range(rows)]
    hits = [g for g in grid if any(inside(g, ring) for ring in main)]
    if not hits:
        return near
    mx, my = sum(g[0] for g in hits) / len(hits), sum(g[1] for g in hits) / len(hits)
    # Deeper points first: a point whose neighbours are all inside too, then clear of pins and lines.
    def depth(g):
        return sum(any(inside((g[0] + ox * dx, g[1] + oy * dy), ring) for ring in main)
                   for ox, oy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
    best = min(hits, key=lambda g: (-depth(g), not clear_of(g, avoid, dx, dy), (g[0] - mx) ** 2 + (g[1] - my) ** 2))
    return [round(best[0], 3), round(best[1], 3)]


def labels(to, lat0, focus, shaded, avoid=()):
    """Country names worth reading in the settled view, at most 5: the focus countries and the neighbours that fill
    a fair part of the frame, each named over a part of it that shows, is not shaded and is clear of pins and lines."""
    framed = fitted(to, lat0)
    inner = grow(framed, -0.1)
    if framed[2] - framed[0] > 200:
        return []  # the whole world: shapes, not names
    cols, rows = 16, 9
    grid = [(inner[0] + (inner[2] - inner[0]) * (i + 0.5) / cols, inner[1] + (inner[3] - inner[1]) * (j + 0.5) / rows)
            for i in range(cols) for j in range(rows)]
    covered = [ring for record in shaded for ring in record["rings"] if overlaps(box_of(ring), framed)]
    # A label is wide: keep it a couple of cells from a drawn line or pin across, and a cell up and down.
    dx, dy = (inner[2] - inner[0]) / cols * 2.2, (inner[3] - inner[1]) / rows * 1.1
    grid = [g for g in grid if not any(inside(g, ring) for ring in covered) and clear_of(g, avoid, dx, dy)]
    found = []
    for record in countries():
        rings = [ring for ring in record["rings"] if overlaps(box_of(ring), inner)]
        if not rings or record["name"] in {r["name"] for r in shaded}:
            continue
        hits = [g for g in grid if any(inside(g, ring) for ring in rings)]
        share = len(hits) / (cols * rows)
        if not hits or (record["iso"] not in focus and share < 0.05):
            continue
        at = record["label"]
        if not (inner[0] <= at[0] <= inner[2] and inner[1] <= at[1] <= inner[3]) or \
                any(inside(at, ring) for ring in covered) or not clear_of(at, avoid, dx, dy):
            mx, my = sum(g[0] for g in hits) / len(hits), sum(g[1] for g in hits) / len(hits)
            best = min(hits, key=lambda g: (g[0] - mx) ** 2 + (g[1] - my) ** 2)
            at = [round(best[0], 3), round(best[1], 3)]
        found.append((record["iso"] not in focus, -share, record["name"], at))
    found.sort(key=lambda item: item[:2])
    return [{"text": name, "at": at} for _, _, name, at in found[:5]]


def inside(point, ring):
    """Whether a point (lon, lat) lies inside a polygon ring (even-odd rule)."""
    x, y = point
    result = False
    for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
        if (ay > y) != (by > y) and x < ax + (y - ay) * (bx - ax) / (by - ay):
            result = not result
    return result


def timed_elements(record):
    """Every element of a built map that comes in on a word or a time: (kind, entry)."""
    for kind in ("regions", "lines", "pins", "routes", "fronts", "faces"):
        for entry in record.get(kind) or []:
            yield kind, entry
            if kind == "regions" and entry.get("turn"):
                yield "turns", entry["turn"]
    if record.get("bubble"):
        yield "bubbles", record["bubble"]


def last_moment(record):
    """Seconds into the scene by which every element has come in and can be read."""
    camera = record.get("camera") or {}
    end = camera.get("start", 0) + camera.get("duration", 0)
    for kind, entry in timed_elements(record):
        entrance = 0.82 if kind == "pins" and record.get("base") == "paper" else TURN_SECONDS if kind == "turns" else 0.6
        if kind == "bubbles":
            end = max(end, entry["start"] + entry.get("duration", BUBBLE_SECONDS))  # read while it stays
            continue
        end = max(end, entry["start"] + entry.get("duration", entrance) + 1.2)
    if typed := record.get("typed"):
        end = max(end, typed["start"] + typing_seconds(typed["text"]) + 1.0)
    return end


def typing_seconds(text):
    """How long a typed place label takes to type in (RegionMap.tsx types it at the same rate)."""
    return min(1.4, 0.07 * len(text))


def check(spec):
    """Problems with a compact map spec, as readable lines; [] when it builds."""
    try:
        build(spec)
    except (MapError, KeyError, TypeError, ValueError) as error:
        return [str(error) if isinstance(error, MapError) else f"map: {error!r}"]
    return []
