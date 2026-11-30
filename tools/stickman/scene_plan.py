"""Editable shot records for the illustrated character pipeline."""
import json
import textwrap
import re
from pathlib import Path

import graphics
import icons
import packs
from editorial import check_copy

RENDER_FIELDS = ("background", "light", "framing", "move", "cast", "pose", "expression", "prop", "overlay")


def options():
    return {"background": packs.scene_backgrounds(), "light": packs.LIGHTS, **packs.RIG,
            "prop": packs.scene_props(), "overlay": packs.OVERLAYS}


def drawable_prop(prop, choices):
    return prop in choices or (isinstance(prop, str) and prop.startswith(icons.PREFIX)
                               and icons.exists(prop[len(icons.PREFIX):]))


def render_record(scene):
    """Validate a storyboard scene and return the JSON record StoryboardScene reads."""
    choices = options()
    for name in RENDER_FIELDS:
        if name == "prop" and drawable_prop(scene.get("prop"), choices["prop"]):
            continue
        if scene.get(name) not in choices[name]:
            raise ValueError(f"Invalid {name} in scene: expected one of {choices[name]}")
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
    extras = []
    for item in scene.get("extra_props", []):
        if not isinstance(item, dict) or not drawable_prop(item.get("id"), choices["prop"]):
            raise ValueError("Unknown extra prop")
        coords = [item.get("x"), item.get("y"), item.get("scale", 1)]
        limits = ((0.05, .95), (.05, .95), (.1, 3))
        if any(type(n) not in (float, int) or not lo <= n <= hi
               for n, (lo, hi) in zip(coords, limits)):
            raise ValueError("Use normalized prop positions and a scale between 0.1 and 3")
        extras.append(dict(zip(("id", "x", "y", "scale"), [item["id"], *coords])))
    clock = scene.get("countdown_seconds")
    pause = scene.get("pick_pause_seconds", 0)
    if clock is not None and (type(clock) is not int or not 0 <= clock <= 3600):
        raise ValueError("Countdown must be an integer in seconds")
    if type(pause) not in (float, int) or not 0 <= pause <= 5:
        raise ValueError("Pick pause must be between zero and five seconds")
    cards = scene.get("reveal_cards", [])
    if cards and (not isinstance(cards, list) or len(cards) != 2):
        raise ValueError("A reveal needs two cards")
    for card in cards:
        words = [card.get(k) if isinstance(card, dict) else None for k in ("heading", "working", "unit")]
        if any(not isinstance(w, str) or not w.isprintable() or "|" in w or len(w)>24 for w in words):
            raise ValueError("Use short printable reveal labels")
        if type(card["value"]) is not int or not 0 <= card["value"] <= 999:
            raise ValueError("Reveal totals must be integers from zero to 999")
    myth = scene.get("icarus_shot", "")
    if myth and myth not in packs.shots("myth"):
        raise ValueError(f"Unknown Icarus shot: {myth}")
    graphic = scene.get("graphic")
    if graphic is not None:
        if not isinstance(graphic, dict):
            raise ValueError('A graphic needs {"type": ..., "data": ...}')
        try:
            graphic = graphics.build(graphic.get("type"), graphic.get("data"), scene.get("narration", ""))
        except ValueError as error:
            raise ValueError(f"Invalid {graphic.get('type')} graphic: {error}") from None
    tableau = scene.get("tableau")
    if tableau is not None:
        if not isinstance(tableau, dict):
            raise ValueError('A scene shot needs {"type": ..., "data": ...}')
        try:
            tableau = graphics.build_tableau(tableau.get("type"), tableau.get("data"), scene["background"])
        except ValueError as error:
            raise ValueError(f"Invalid {tableau.get('type')} scene: {error}") from None
    used = [item["id"] for item in [{"id": scene["prop"]}, *extras] if item["id"].startswith(icons.PREFIX)]
    used = [name[len(icons.PREFIX):] for name in used]
    used += [row["icon"] for row in (graphic or {}).get("items", []) if row["icon"]]
    used += [subject["icon"] for subject in (tableau or {}).get("subjects", []) if subject["icon"]]
    return {**{name: scene[name] for name in RENDER_FIELDS}, "label": label, "extra_props": extras,
            "countdown_seconds": clock, "pick_pause_seconds": pause,
            "reveal_cards": [{k: card[k] for k in ("heading", "working", "unit", "value")} for card in cards],
            "icarus_shot": myth, "graphic": graphic, "tableau": tableau,
            "icons": {name: icons.svg(name) for name in sorted(set(used))}}


def read_scenes(path):
    scenes = json.loads(Path(path).read_text())
    if not isinstance(scenes, list) or not scenes:
        raise ValueError("Expected a nonempty list of shots")
    beats = []
    for scene in scenes:
        if not isinstance(scene, dict) or not isinstance(scene.get("narration"), str) or not scene["narration"].strip():
            raise ValueError("Each scene needs narration")
        beats.append((render_record(scene), scene["narration"]))
    lines = [text for _, text in beats]
    pack = packs.detect(lines, kinds=("cast",))
    check_copy(lines, hook=pack.strict_scenes, ending=pack.strict_scenes, pack=pack)
    if pack.strict_scenes:
        for i, scene in enumerate(scenes, 1):
            assets = pack.concepts(scene["narration"])
            shown = {scene["prop"], *(item["id"] for item in scene.get("extra_props", []))}
            for prop in list(shown):
                if prop in pack.props:
                    shown.update(pack.props[prop].satisfies)
            if assets and not shown.intersection(assets):
                raise ValueError(f"Beat {i}: show a named concept ({', '.join(assets)})")
            places = pack.places(scene["narration"])
            if scene["background"] not in (places or pack.default_backgrounds):
                raise ValueError(f"Beat {i}: use a matching setting for the {pack.id} narration")
    return beats


def from_script(beats, pack=None):
    """Turn planner beats (shot~prop~cue, narration) into storyboard scenes using the pack's setups."""
    lines = [text for _, text in beats]
    chosen = pack.format if pack else ""
    pack = packs.detect(lines, kinds=("cast",), fallback=pack)
    if chosen and chosen in pack.formats and pack.format != chosen:
        pack = pack.with_format(chosen)
    every_label = pack.planner.get("keyword_labels") == "every"
    check_copy(lines, hook=pack.hook_question, ending=pack.answer_ending, pack=pack)
    concept_props = {prop for prop, spec in pack.props.items() if spec.concept}
    scenes = []
    for i, (action, narration) in enumerate(beats):
        beat = packs.parse_beat(action)
        shot, prop, cue = beat["shot"], beat["prop"], beat["label"]
        setup = pack.shots.get(shot)
        if setup is None:
            raise ValueError(f"Beat {i + 1}: the {pack.id} pack has no shot {shot}")
        arc = pack.light_arc
        places = pack.places(narration)
        background = beat["setting"] or (places[0] if len(places) == 1 else "abstract")
        if "tableau" in setup:
            scenes.append({"framing": "wide", "cast": "none", "pose": "rest", "expression": "neutral",
                           "move": "hold", "background": background if background != "abstract" else "sky",
                           "light": arc[len(arc)*i//len(beats)], "prop": "none", "overlay": "none", "label": "",
                           "narration": narration, "tableau": {"type": setup["tableau"], "data": beat["data"]}})
            continue
        if "graphic" in setup:
            scenes.append({"framing": "insert", "cast": "none", "pose": "rest", "expression": "neutral",
                           "move": "hold", "background": "abstract", "light": arc[len(arc)*i//len(beats)],
                           "prop": "none", "overlay": "none",
                           "label": textwrap.shorten(cue, width=26, placeholder="…"), "narration": narration,
                           "graphic": {"type": setup["graphic"], "data": beat["data"]}})
            continue
        scene = {option: setup[option] for option in packs.RIG}
        assets = pack.concepts(narration)
        if assets and prop not in assets:
            prop = assets[0]
        elif not assets:
            named = pack.named_props(narration)
            icon = icons.resolve(beat["icon"]) if beat["icon"] else None
            if named:
                prop = named[0] if prop not in named else prop
            elif icon:
                prop = icons.PREFIX + icon
            elif background == "abstract" and prop not in concept_props:
                prop = "none"
                if scene["cast"] == "none":
                    scene.update(cast="sam", framing="medium")
        scene.update(background=background, light=arc[len(arc)*i//len(beats)],
                     prop=prop, overlay="none", label="", narration=narration)
        split = setup.get("split")
        panels = re.split(f" {split['separator']} ", cue, flags=re.IGNORECASE) if split else []
        if len(panels) == 2 and all(0 < len(panel.strip()) <= 26 for panel in panels):
            scene.update(overlay=split["overlay"], label="|".join(panel.strip() for panel in panels))
        elif every_label or i == 0 or 4*i//len(beats) != 4*(i-1)//len(beats):
            scene.update(overlay="keyword", label=textwrap.shorten(cue, width=26, placeholder="…"))
        if i == 0:
            scene.update(overlay="none", label="")
        scenes.append(scene)
    return scenes
