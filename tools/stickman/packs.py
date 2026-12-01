"""Visual packs: the topic knowledge the planner and validators use, stored as JSON in packs/.

A pack lists what the renderer can show for a family of topics: shots and their camera setups,
props, backgrounds, planner prompts and editorial rules. Code keeps only the mechanics, so a new
subject area is a new JSON file rather than new branches in Python. Every regex in a pack is
matched case-insensitively as a whole word or phrase.

Kinds:
  cast      presenters with props and backgrounds (StoryboardScene); plannable
  woodland  fixed illustrated shot catalog (WoodlandScene); plannable
  myth      full-frame shots chosen with icarus_shot in hand-written scenes
  diagram   legacy labelled diagram shots for hand-written shot plans
"""
import json
import re
from dataclasses import dataclass, field, replace
from functools import lru_cache
from pathlib import Path

import graphics

PACK_DIR = Path(__file__).with_name("packs")
DEFAULT_PACK = "general"
KINDS = ("cast", "woodland", "myth", "diagram")
PLANNABLE = ("cast", "woodland")
RIG = {
    "framing": ("wide", "medium", "close", "insert"),
    "cast": ("both", "sam", "jo", "none"),
    "pose": ("point", "shrug", "open", "chin", "lean", "rest"),
    "expression": ("neutral", "talking", "surprised", "thinking", "happy", "concerned"),
    "move": ("hold", "push", "pan"),
}
OVERLAYS = ("none", "keyword", "sequence", "compare")
LIGHTS = ("day", "amber", "blue")


def words(pattern):
    return re.compile(r"\b(?:" + pattern + r")\b", re.I)


@dataclass(frozen=True)
class Prop:
    id: str
    planner: bool = True
    words: re.Pattern = None
    concept: re.Pattern = None
    satisfies: tuple = ()


@dataclass(frozen=True)
class Pack:
    id: str
    kind: str
    description: str
    priority: int = 0
    topic: tuple = ()
    cast_names: tuple = ()
    banned_names: tuple = ()
    hook_question: bool = False
    answer_ending: bool = False
    strict_scenes: bool = False
    light_arc: tuple = LIGHTS
    backgrounds: dict = field(default_factory=dict)
    settings: dict = field(default_factory=dict)
    default_backgrounds: tuple = ()
    props: dict = field(default_factory=dict)
    shots: dict = field(default_factory=dict)
    planner: dict = field(default_factory=dict)
    cues: tuple = ()
    default_shot: str = ""
    format: str = ""

    def matches(self, texts):
        text = "\n".join(texts)
        return bool(self.topic) and all(pattern.search(text) for pattern in self.topic)

    @property
    def planner_props(self):
        return tuple(prop for prop, spec in self.props.items() if spec.planner)

    def shot_catalog(self):
        return {shot: spec["description"] for shot, spec in self.shots.items()}

    def concepts(self, line):
        """Concept props a line names, in pack order."""
        return [prop for prop, spec in self.props.items() if spec.concept and spec.concept.search(line)]

    def named_props(self, line):
        return [prop for prop in self.planner_props if self.props[prop].words.search(line)]

    def places(self, line):
        return [name for name, pattern in self.backgrounds.items() if pattern and pattern.search(line)]

    @property
    def formats(self):
        """Video formats the planner can choose from, in preference order (the first is the default)."""
        return self.planner.get("formats", {})

    def with_format(self, name):
        """This pack with one format's chapters, instructions and review rules applied to the planner."""
        formats = self.formats
        if not formats:
            return self
        if name not in formats:
            raise ValueError(f"The {self.id} pack has no {name!r} format. Available: {', '.join(formats)}")
        spec = formats[name]
        planner = {key: value for key, value in self.planner.items() if key != "formats"}
        for key in ("chapters", "single_batch_purpose", "keyword_labels"):
            if key in spec:
                planner[key] = spec[key]
        for key, extra in (("instructions", "instruction"), ("review", "review")):
            if spec.get(extra):
                planner[key] = planner.get(key, "") + " " + spec[extra]
        # A format may relax the pack's copy rules, e.g. a story can open on a moment instead of a question.
        rules = spec.get("rules", {})
        return replace(self, planner=planner, format=name,
                       hook_question=bool(rules.get("hook_question", self.hook_question)),
                       answer_ending=bool(rules.get("answer_ending", self.answer_ending)))

    def text(self, key):
        """A planner prompt with the pack's presenter names filled in."""
        value = self.planner.get(key, "")
        names = self.cast_names
        return (value.replace("{cast_or}", " or ".join(names))
                     .replace("{cast_and}", " and ".join(names)))


def _merge(base, child):
    merged = dict(base)
    for key, value in child.items():
        if key in ("props", "backgrounds", "shots", "planner", "rules", "cast") and isinstance(value, dict):
            merged[key] = {**base.get(key, {}), **value}
        else:
            merged[key] = value
    merged.pop("extends", None)
    return merged


def _build(raw, source):
    def fail(message):
        raise ValueError(f"{source}: {message}")

    kind = raw.get("kind")
    if kind not in KINDS:
        fail(f"kind must be one of {KINDS}")
    for key in ("id", "description"):
        if not isinstance(raw.get(key), str) or not raw[key].strip():
            fail(f"missing {key}")
    shots = raw.get("shots", {})
    if not shots or not all(isinstance(spec, dict) and spec.get("description") for spec in shots.values()):
        fail("every shot needs a description")
    try:
        topic = tuple(words(pattern) for pattern in raw.get("topic", []))
        backgrounds, settings = {}, {}
        for name, spec in raw.get("backgrounds", {}).items():
            # A background is a narration pattern (or null), or {"words": pattern, "description": text}.
            pattern = spec.get("words") if isinstance(spec, dict) else spec
            backgrounds[name] = words(pattern) if pattern else None
            if isinstance(spec, dict) and spec.get("description"):
                settings[name] = spec["description"]
        props = {}
        for prop, spec in raw.get("props", {}).items():
            props[prop] = Prop(prop, spec.get("planner", True), words(spec.get("words") or re.escape(prop) + "s?"),
                               words(spec["concept"]) if spec.get("concept") else None,
                               tuple(spec.get("satisfies", ())))
        cues = tuple((words(pattern), shot) for pattern, shot in raw.get("cues", []))
    except re.error as error:
        fail(f"invalid pattern: {error}")
    if kind == "cast":
        if not props or not backgrounds:
            fail("a cast pack needs props and backgrounds")
        for shot, spec in shots.items():
            if "graphic" in spec:
                if spec["graphic"] not in graphics.TYPES:
                    fail(f"shot {shot} needs graphic from {graphics.TYPES}")
                continue
            if "tableau" in spec:
                if spec["tableau"] not in graphics.TABLEAU_TYPES:
                    fail(f"shot {shot} needs tableau from {graphics.TABLEAU_TYPES}")
                continue
            for option, choices in RIG.items():
                if spec.get(option) not in choices:
                    fail(f"shot {shot} needs {option} from {choices}")
            split = spec.get("split")
            if split and (not split.get("separator") or split.get("overlay") not in OVERLAYS):
                fail(f"shot {shot} has an invalid split")
    if kind in PLANNABLE:
        planner = raw.get("planner", {})
        if not planner.get("instructions") or not planner.get("chapters"):
            fail("a plannable pack needs planner instructions and chapters")
        for name, spec in planner.get("formats", {}).items():
            if not isinstance(spec, dict) or not spec.get("description"):
                fail(f"format {name} needs a description")
            if "chapters" in spec and (not isinstance(spec["chapters"], list) or not spec["chapters"]):
                fail(f"format {name} needs a nonempty chapters list")
            if spec.get("keyword_labels", "chapters") not in ("chapters", "every"):
                fail(f"format {name} keyword_labels must be chapters or every")
            if set(spec.get("rules", {})) - {"hook_question", "answer_ending"}:
                fail(f"format {name} rules may only set hook_question and answer_ending")
    for _, shot in cues:
        if shot not in shots:
            fail(f"cue targets unknown shot {shot}")
    default_shot = raw.get("default_shot", "")
    if default_shot and default_shot not in shots:
        fail(f"unknown default_shot {default_shot}")
    light_arc = tuple(raw.get("light_arc", LIGHTS))
    if not light_arc or any(light not in LIGHTS for light in light_arc):
        fail(f"light_arc must use {LIGHTS}")
    default_backgrounds = tuple(raw.get("default_backgrounds", ()))
    if any(name not in backgrounds for name in default_backgrounds):
        fail("default_backgrounds must name pack backgrounds")
    rules, cast = raw.get("rules", {}), raw.get("cast", {})
    return Pack(id=raw["id"], kind=kind, description=raw["description"], priority=int(raw.get("priority", 0)),
                topic=topic, cast_names=tuple(cast.get("names", ())), banned_names=tuple(cast.get("banned_names", ())),
                hook_question=bool(rules.get("hook_question")), answer_ending=bool(rules.get("answer_ending")),
                strict_scenes=bool(rules.get("strict_scenes")), light_arc=light_arc, backgrounds=backgrounds,
                settings=settings,
                default_backgrounds=default_backgrounds, props=props, shots=shots,
                planner=raw.get("planner", {}), cues=cues, default_shot=default_shot)


@lru_cache(maxsize=None)
def _load(directory):
    raw = {}
    for path in sorted(Path(directory).glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        if data.get("id") != path.stem:
            raise ValueError(f"{path}: id must match the file name")
        raw[path.stem] = (data, path)

    resolved = {}

    def resolve(name, chain=()):
        if name in chain:
            raise ValueError(f"Pack inheritance loops through {name}")
        if name not in raw:
            raise ValueError(f"Unknown pack {name}")
        data, path = raw[name]
        if "extends" in data:
            data = _merge(resolve(data["extends"], chain + (name,)), data)
        resolved[name] = data
        return data

    packs = {}
    for name, (_, path) in raw.items():
        packs[name] = _build(resolve(name), path.name)
    if DEFAULT_PACK not in packs or packs[DEFAULT_PACK].kind != "cast":
        raise ValueError(f"The {DEFAULT_PACK} pack must exist and be a cast pack")
    return packs


def load(directory=PACK_DIR):
    return _load(str(directory))


def get(name):
    packs = load()
    if name not in packs:
        raise ValueError(f"Unknown pack {name}. Available: {', '.join(sorted(packs))}")
    return packs[name]


def of_kind(*kinds):
    return [pack for pack in load().values() if pack.kind in kinds]


def detect(texts, kinds=PLANNABLE, fallback=None):
    """The highest-priority pack whose topic patterns all match the texts."""
    candidates = sorted(of_kind(*kinds), key=lambda pack: -pack.priority)
    for pack in candidates:
        if pack.matches(texts):
            return pack
    return fallback or get(DEFAULT_PACK)


def scene_props():
    """Every prop a hand-written or generated storyboard scene may use."""
    return tuple(dict.fromkeys(prop for pack in of_kind("cast") for prop in pack.props)) + ("none",)


def scene_backgrounds():
    return tuple(dict.fromkeys(name for pack in of_kind("cast") for name in pack.backgrounds))


def shots(kind):
    return {shot: spec for pack in of_kind(kind) for shot, spec in pack.shots.items()}


BEAT_FIELDS = ("shot", "prop", "icon", "label", "data", "setting")


def parse_beat(action):
    """Split a planner beat "shot~prop~icon~label~data~setting".

    Older plans have "shot~prop~label" or "shot~prop~icon~label~data"; missing fields are empty.
    """
    parts = action.split("~")
    if len(parts) == 3:
        parts = [parts[0], parts[1], "", parts[2]]
    elif len(parts) not in (5, 6):
        raise ValueError(f"Expected shot~prop~icon~label~data~setting, got {action!r}")
    return dict(zip(BEAT_FIELDS, parts + [""] * (6 - len(parts))))


def format_beat(shot, prop, icon, label, data, setting=""):
    return "~".join((shot, prop, icon, label, data, setting))


def planner_props():
    return tuple(dict.fromkeys(prop for pack in of_kind("cast") for prop in pack.planner_props))
