"""Editable shot records for the illustrated character pipeline."""
import json
import re
import textwrap
from pathlib import Path

from ai_episode import CAST_PROPS
from editorial import PLACES, SCIENCE_PROPS, check_copy, mentions, quantum_topic, science_assets

ICARUS_SHOTS = ("island", "craft", "down", "warning", "launch", "flight", "climb", "melt", "fall", "search")

OPTIONS = {
    "background": ("platform", "avenue", "park", "hall", "workshop", "lab", "abstract"),
    "light": ("day", "amber", "blue"),
    "framing": ("wide", "medium", "close", "insert"),
    "move": ("hold", "push", "pan"),
    "cast": ("both", "sam", "jo", "none"),
    "pose": ("point", "shrug", "open", "chin", "lean", "rest"),
    "expression": ("neutral", "talking", "surprised", "thinking", "happy", "concerned"),
    "prop": (*CAST_PROPS, "carton", "calendar", "socks", "coin", "route-choice", "none"),
    "overlay": ("none", "keyword", "sequence", "compare"),
}


def encoded(scene):
    for field, choices in OPTIONS.items():
        if scene.get(field) not in choices:
            raise ValueError(f"Invalid {field} in scene: expected one of {choices}")
    label = scene.get("label", "")
    if not isinstance(label, str) or any(c in label for c in "\t\r\n"):
        raise ValueError("Scene labels must fit on one line")
    parts = label.split("|")
    expected = 2 if scene["overlay"] in ("sequence", "compare") else 1
    if len(parts) != expected or any(len(part) > 26 for part in parts):
        raise ValueError("Overlay needs one short label or two panel labels separated by |")
    if scene["overlay"] != "none" and not all(part.strip() for part in parts):
        raise ValueError("Missing overlay label")
    if scene["framing"] == "insert" and scene["cast"] != "none":
        raise ValueError("Use an object alone for an insert")
    props = []
    for item in scene.get("extra_props", []):
        if not isinstance(item, dict) or item.get("id") not in OPTIONS["prop"]:
            raise ValueError("Unknown extra prop")
        coords = [item.get("x"), item.get("y"), item.get("scale", 1)]
        limits = ((0.05, .95), (.05, .95), (.1, 3))
        if any(type(n) not in (float, int) or not lo <= n <= hi
               for n, (lo, hi) in zip(coords, limits)):
            raise ValueError("Use normalized prop positions and a scale between 0.1 and 3")
        props.append(",".join([item["id"], *map(str, coords)]))
    clock = scene.get("countdown_seconds")
    pause = scene.get("pick_pause_seconds", 0)
    if clock is not None and (type(clock) is not int or not 0 <= clock <= 3600):
        raise ValueError("Countdown must be an integer in seconds")
    if type(pause) not in (float, int) or not 0 <= pause <= 5:
        raise ValueError("Pick pause must be between zero and five seconds")
    cards = scene.get("reveal_cards", [])
    if cards and (not isinstance(cards, list) or len(cards) != 2):
        raise ValueError("A reveal needs two cards")
    packed = []
    for card in cards:
        words = [card[k] for k in ("heading", "working", "unit")]
        if any(not isinstance(w, str) or not w.isprintable() or "|" in w or len(w)>24 for w in words):
            raise ValueError("Use short printable reveal labels")
        if type(card["value"]) is not int or not 0 <= card["value"] <= 999:
            raise ValueError("Reveal totals must be integers from zero to 999")
        packed.extend([*words, str(card["value"])])
    myth = scene.get("icarus_shot", "")
    if myth and myth not in ICARUS_SHOTS:
        raise ValueError(f"Unknown Icarus shot: {myth}")
    return "\t".join(["scene", *(scene[key] for key in OPTIONS), label, ";".join(props),
                      "" if clock is None else str(clock), str(pause), "|".join(packed), myth])


def read_scenes(path):
    scenes = json.loads(Path(path).read_text())
    if not isinstance(scenes, list) or not scenes:
        raise ValueError("Expected a nonempty list of shots")
    beats = []
    for scene in scenes:
        if not isinstance(scene, dict) or not isinstance(scene.get("narration"), str) or not scene["narration"].strip():
            raise ValueError("Each scene needs narration")
        beats.append((encoded(scene), scene["narration"]))
    lines = [text for _, text in beats]
    science = quantum_topic(lines)
    check_copy(lines, hook=science, ending=science)
    if science:
        for i, scene in enumerate(scenes, 1):
            assets = science_assets(scene["narration"])
            shown = {scene["prop"], *(item["id"] for item in scene.get("extra_props", []))}
            if "double-gate" in shown:
                shown.add("circuit")
            if assets and not shown.intersection(assets):
                raise ValueError(f"Beat {i}: show a named concept ({', '.join(assets)})")
            places = [key for key, pat in PLACES.items() if mentions(scene["narration"], pat)]
            if scene["background"] not in (places or ["lab", "abstract"]):
                raise ValueError(f"Beat {i}: use a matching setting for the science narration")
    return beats


def from_script(beats):
    scenes = []
    lines = [text for _, text in beats]
    check_copy(lines, hook=True, ending=True)
    science = quantum_topic(lines)
    setups = {
        "cast-arrive": ("wide", "both", "open", "neutral", "pan"),
        "cast-demo": ("medium", "sam", "point", "talking", "push"),
        "cast-investigate": ("insert", "none", "lean", "thinking", "push"),
        "cast-debate": ("medium", "both", "shrug", "concerned", "hold"),
        "cast-choice": ("medium", "jo", "chin", "thinking", "hold"),
        "cast-reaction": ("close", "jo", "shrug", "surprised", "push"),
        "cast-resolution": ("wide", "both", "open", "happy", "hold"),
    }
    for i, (action, narration) in enumerate(beats):
        shot, prop, cue = action.split("~", 2)
        framing, cast, pose, expression, move = setups[shot]
        scene = dict(zip(("framing", "cast", "pose", "expression", "move"),
                         (framing, cast, pose, expression, move)))
        places = [key for key, pat in PLACES.items() if mentions(narration, pat)]
        background = places[0] if len(places)==1 else "abstract"
        assets = science_assets(narration) if science else []
        if assets and prop not in assets:
            prop = assets[0]
        elif not assets:
            named = [p for p in CAST_PROPS if mentions(narration, re.escape(p) + "s?")]
            if named:
                prop = named[0] if prop not in named else prop
            elif background == "abstract" and prop not in SCIENCE_PROPS:
                prop = "none"
                if cast == "none":
                    scene.update(cast="sam", framing="medium")
        scene.update(background=background, light=("day", "amber", "blue")[3*i//len(beats)],
                     prop=prop, overlay="none", label="", narration=narration)
        separator = " versus " if shot == "cast-choice" else " then " if shot == "cast-demo" else None
        panels = re.split(separator, cue, flags=re.IGNORECASE) if separator else []
        if len(panels) == 2 and all(0 < len(panel.strip()) <= 26 for panel in panels):
            scene.update(overlay="compare" if shot == "cast-choice" else "sequence",
                         label="|".join(panel.strip() for panel in panels))
        elif i == 0 or 4*i//len(beats) != 4*(i-1)//len(beats):
            scene.update(overlay="keyword", label=textwrap.shorten(cue, width=26, placeholder="…"))
        if i == 0:
            scene.update(overlay="none", label="")
        scenes.append(scene)
    return scenes
