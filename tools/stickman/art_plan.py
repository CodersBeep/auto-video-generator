"""Art plan: image-model backdrops and signature pictures for a staged story episode.

After the director has staged the episode, the director model (DIRECTOR_MODEL) reads the title, tradition, chapters
and narration and plans
  * worlds: one empty illustrated place per chapter (or run of chapters), reused behind every place scene there;
  * setpieces: 3-5 full-frame tableaux for the story's signature moments (held on screen, no actors).
Pictures come from the Java app's ImageGenerationService through IMAGE_GENERATOR_URL (set by the pipeline only when
image generation is enabled). Without that, or when anything fails, the episode is left exactly as the director
staged it: library settings, no model call.

Episode JSON additions (src is relative to the folder holding the episode JSON):
    scene["setting"]["image"] = {"src": "images/world-<id>.png", "ground": <fraction of frame height>}
    scene["setpiece"] = {"src": "images/setpiece-<id>.png", "move": "push-in|pan-left|pan-right|still",
                         "focus": {"x": 0..1, "y": 0..1}}
"""

import json
import re
import shutil
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen

MOVES = ("push-in", "pan-left", "pan-right", "still")
MAX_WORLDS = 6
MIN_SETPIECES, MAX_SETPIECES = 3, 5
SHORT_VIDEO_SCENES, SHORT_MAX_SETPIECES = 15, 4  # videos under 15 scenes get at most 4 signature pictures
SETPIECE_HOLD = 6.0  # seconds a signature picture stays on screen at least
SETPIECE_GAP = 1     # scene-index distance between two signature pictures at least (1 = different scenes)
DEFAULT_COST = 0.016
BACKDROP_GROUND = 0.78  # the ground line the image service asks backdrops for

def backdrops_enabled(config=None):
    """Image-model backdrops behind the acting rigs are off unless ART_PLAN_BACKDROPS=1 (busy painted places clash
    with the flat vector rigs; the reference channel uses simple flat backgrounds and pictures only for big moments)."""
    if config is None:
        import ai_episode
        config = ai_episode.local_settings()
    return str(config.get("ART_PLAN_BACKDROPS", "")).strip().lower() in {"1", "true", "yes", "on"}


def max_setpieces(episode):
    scenes = sum(1 for scene in episode.get("scenes", []) if not scene.get("card"))
    return SHORT_MAX_SETPIECES if scenes < SHORT_VIDEO_SCENES else MAX_SETPIECES


_INTRO = """You are the art director of an illustrated mythology video. Signature pictures are made \
by an image model; the characters that act and speak are separate flat animated figures on simple vector \
backgrounds."""

_WORLDS_INTRO = """ Backdrops are made by the image model too and the figures stand in front of them, so backdrops must \
be EMPTY places."""

_WORLDS = """Worlds: one per chapter or run of chapters that share a place (3-6 worlds in total, every chapter \
covered once). Each prompt describes an EMPTY place with no people, gods, animals or creatures: the architecture or \
landscape, palette, time of day, light and mood, concretely, in the painted storybook style of the tradition. Wide \
side-on view with open floor or ground across the lower third where figures will stand.

"""

_SETPIECES = """Setpieces: 3 to 5 signature moments of the whole story, spread across it, each on a different scene (pick \
the scene whose narration tells that moment); adjacent scenes are allowed when both are big moments. Each prompt is \
the full tableau, iconographically correct for the tradition and faithful to the myth: name every figure, what each \
holds, wears, their colours and what they are doing. Examples of the accuracy wanted: Shiva with a blue throat \
holding the poison; Vasuki coiled round Mount Mandara, which stands on Kurma the turtle in the ocean of milk; Rahu \
as a giant severed head swallowing the sun. No text, no letters, no borders. move is the slow camera move over the \
picture and focus the point of interest (0,0 top left, 1,1 bottom right)."""

_JSON = """

Reply with JSON only:
{%s"setpieces": [{"id": "short-slug", "line": "<a scene id from the input>", "prompt": "...",
                "move": "push-in|pan-left|pan-right|still", "focus": {"x": 0.5, "y": 0.5}}]}

"""

SYSTEM = (_INTRO + _WORLDS_INTRO + _JSON % '"worlds": [{"id": "short-slug", "chapters": [1], "prompt": "..."}],\n '
          + _WORLDS + _SETPIECES)
SETPIECES_SYSTEM = _INTRO + _JSON % "" + _SETPIECES


def clean(text, limit=700):
    return re.sub(r"\s+", " ", str(text or "")).strip()[:limit]


def slug(text, fallback):
    return re.sub(r"[^a-z0-9]+", "-", str(text or "").lower()).strip("-")[:40] or fallback


def chapters_of(episode):
    """[(number, [scene, ...])]: place scenes grouped by chapter; the hook belongs to chapter one."""
    chapters, cards = [[]], 0
    for scene in episode["scenes"]:
        if scene.get("card", {}).get("chapter"):
            cards += 1
            if cards > 1:  # the first card opens chapter one, which the hook before it already belongs to
                chapters.append([])
            continue
        if not scene.get("card"):
            chapters[-1].append(scene)
    return [(number, scenes) for number, scenes in enumerate(chapters, 1) if scenes]


def request_for(episode, chapters):
    titles = {}
    for scene in episode["scenes"]:
        card = scene.get("card") or {}
        if card.get("chapter"):
            titles[len(titles) + 1] = card.get("title", "")
    return {"title": episode.get("title", ""), "tradition": episode.get("tradition", ""),
            "chapters": [{"chapter": number, "title": titles.get(number, ""),
                          "lines": [{"id": scene["id"], "narration": scene.get("narration", "")}
                                    for scene in scenes if scene.get("narration")]}
                         for number, scenes in chapters]}


def validate(raw, episode, chapters, backdrops=True):
    """Clamped plan {"worlds": [...], "setpieces": [...]} or None when the model's answer is unusable."""
    if not isinstance(raw, dict):
        return None
    numbers = {number for number, _ in chapters}
    scenes = {scene["id"]: number for number, group in chapters for scene in group}
    worlds, covered = [], set()
    for item in (raw.get("worlds") or []) if backdrops else []:
        if not isinstance(item, dict) or len(worlds) >= MAX_WORLDS:
            continue
        prompt = clean(item.get("prompt"))
        covers = sorted({c for c in item.get("chapters") or [] if isinstance(c, int) and c in numbers} - covered)
        if len(prompt) < 20 or not covers:
            continue
        covered.update(covers)
        worlds.append({"id": slug(item.get("id"), f"world-{len(worlds) + 1}"), "chapters": covers,
                       "prompt": prompt + " Empty place with no people, figures or animals, no text."})
    setpieces, used = [], []
    order = list(scenes)
    limit = max_setpieces(episode)
    for item in raw.get("setpieces") or []:
        if not isinstance(item, dict) or len(setpieces) >= limit:
            continue
        line, prompt = item.get("line"), clean(item.get("prompt"), 1200)
        if line not in scenes or len(prompt) < 20:
            continue
        index = order.index(line)
        if any(abs(index - other) < SETPIECE_GAP for other in used):
            continue
        focus = item.get("focus") if isinstance(item.get("focus"), dict) else {}

        def unit(value):
            try:
                return round(min(1.0, max(0.0, float(value))), 2)
            except (TypeError, ValueError):
                return 0.5

        used.append(index)
        setpieces.append({"id": slug(item.get("id"), f"setpiece-{len(setpieces) + 1}"), "line": line,
                          "prompt": prompt + " No text or lettering.",
                          "move": item.get("move") if item.get("move") in MOVES else "push-in",
                          "focus": {"x": unit(focus.get("x")), "y": unit(focus.get("y"))}})
    if not worlds and not setpieces:
        return None
    return {"worlds": worlds, "setpieces": setpieces}


def plan(episode, settings, ask=None):
    """The validated art plan for this episode, or None (the step is skipped) when the model fails."""
    import spend
    if ask is None:
        from director import ask
    chapters = chapters_of(episode)
    if not chapters:
        return None
    backdrops = backdrops_enabled()
    try:
        raw = ask(settings, SYSTEM if backdrops else SETPIECES_SYSTEM, json.dumps(request_for(episode, chapters), ensure_ascii=False), 4000)
    except (ValueError, TimeoutError, spend.BudgetExceeded, OSError) as error:
        print(f"Art plan skipped: {error}", flush=True)
        return None
    result = validate(raw, episode, chapters, backdrops)
    if result is None:
        print("Art plan skipped: the model's plan had no usable worlds or setpieces", flush=True)
    return result


def apply(episode, art, folder, generate, *, tradition=None, cost=DEFAULT_COST, charge=None, backdrops=None):
    """Generate the planned pictures and put them in the episode. `generate(prompt, kind, tradition)` returns
    {"file", "ground", ...} or None; `charge(cost, label)` returns False once the video budget is spent."""
    folder = Path(folder)
    images = folder / "images"
    chapters = dict(chapters_of(episode))
    scenes = {scene["id"]: scene for group in chapters.values() for scene in group}
    stats = {"worlds": 0, "setpieces": 0, "missing": []}
    if backdrops is None:
        backdrops = backdrops_enabled()

    def make(prompt, kind, name):
        target = images / f"{name}.png"
        if target.is_file():  # made on an earlier day: reuse it, no call and no charge
            ground = 1.0 if kind == "SETPIECE" else BACKDROP_GROUND
            return {"src": f"images/{name}.png", "ground": ground}
        if charge and not charge(cost, f"image {name}"):
            print(f"Image budget reached; skipping {name}", flush=True)
            return None
        try:
            made = generate(prompt, kind, tradition)
            source = Path(made["file"]) if made else None
            if not source or not source.is_file():
                return None
            images.mkdir(parents=True, exist_ok=True)
            if source.resolve() != target.resolve():
                shutil.copyfile(source, target)
            return {"src": f"images/{name}.png", "ground": made.get("ground", 0.7)}
        except (OSError, ValueError, KeyError, TypeError) as error:
            print(f"Image {name} failed: {error}", flush=True)
            return None

    for world in (art["worlds"] if backdrops else []):  # a saved plan's worlds are skipped while backdrops are off
        made = make(world["prompt"], "BACKDROP", f"world-{world['id']}")
        if not made:
            stats["missing"].append(f"world-{world['id']}")
            continue
        stats["worlds"] += 1
        for number in world["chapters"]:
            for scene in chapters.get(number, []):
                # Insert scenes (maps and the like) keep their own picture; the setting id stays as the fallback.
                if scene.get("setting") and not scene.get("insert") and "setpiece" not in scene:
                    scene["setting"]["image"] = {"src": made["src"], "ground": made["ground"]}
    order = list(scenes)
    for piece in art["setpieces"]:
        made = make(piece["prompt"], "SETPIECE", f"setpiece-{piece['id']}")
        scene = scenes.get(piece["line"])
        if not made:
            stats["missing"].append(f"setpiece-{piece['id']}")
        if not made or not scene:
            continue
        stats["setpieces"] += 1
        scene["setpiece"] = {"src": made["src"], "move": piece["move"], "focus": piece["focus"]}
        scene["duration"] = max(scene.get("duration", 0), SETPIECE_HOLD)
        # The picture is the whole frame: no actors, props or timeline over it.
        for key, empty in (("actors", []), ("props", []), ("timeline", [])):
            if key in scene:
                scene[key] = empty
        # Nothing may still point at the actors that are gone: the camera holds the whole picture, no one speaks
        # on screen, and the scene does not continue the previous shot's staging.
        scene["camera"] = [{"t": 0, "shot": "wide"}]
        # A full-frame picture is a cutaway: it leaves the staged sequence, so cuts into and out of it are valid.
        for key in ("speaker", "speaker_from", "looks", "character_titles", "resting_postures", "intros", "sequence"):
            scene.pop(key, None)
        if scene.get("transition_in") == "continue":
            scene["transition_in"] = "dissolve"
        following = order.index(piece["line"]) + 1
        if following < len(order) and scenes[order[following]].get("transition_in") == "continue":
            scenes[order[following]]["transition_in"] = "cut"
        scene.setdefault("setting", {}).pop("image", None)
    return stats


def http_generator(url):
    """generate() backed by the Java app's loopback endpoint, or None when images are not enabled there."""
    if not url:
        return None
    try:
        with urlopen(url, timeout=10) as reply:
            if not json.loads(reply.read().decode()).get("enabled"):
                return None
    except (URLError, OSError, ValueError):
        return None

    def generate(prompt, kind, tradition):
        body = json.dumps({"prompt": prompt, "kind": kind, "tradition": tradition}).encode()
        request = Request(url, data=body, headers={"Content-Type": "application/json"})
        try:
            with urlopen(request, timeout=300) as reply:
                text = reply.read().decode()
            return json.loads(text) if text.strip() else None
        except (URLError, OSError, ValueError):
            return None

    return generate


def saved_paths(folder, name):
    """(art plan, episode before pictures) kept beside a staged episode so later days can fill missing pictures."""
    stem = name[:-len(".episode.json")] if name and name.endswith(".episode.json") else (name or "episode")
    return Path(folder) / f"{stem}.art-plan.json", Path(folder) / f"{stem}.base.json"


def add_images(episode, folder, settings=None, *, generate=None, ask=None, name=None):
    """The whole step. Does nothing (and calls no model) unless an image generator is available.

    The plan and the episode as the director left it are saved beside the staged episode, so `fill` can make the
    pictures the day's free image quota did not cover and put them in, with the same prompts and file names."""
    import ai_episode
    import spend
    if episode.get("format") != "story":
        return None
    config = ai_episode.local_settings()
    generate = generate or http_generator(config.get("IMAGE_GENERATOR_URL", ""))
    if generate is None:
        return None
    if settings is None:
        settings = ai_episode.director_settings()
    art = plan(episode, settings, ask)
    if art is None:
        return None
    plan_path, base_path = saved_paths(folder, name)
    plan_path.write_text(json.dumps(art, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    base_path.write_text(json.dumps(episode, ensure_ascii=False) + "\n", encoding="utf-8")
    try:
        cost = float(config.get("IMAGE_COST_USD") or DEFAULT_COST)
    except ValueError:
        cost = DEFAULT_COST
    stats = apply(episode, art, folder, generate, tradition=episode.get("tradition") or None, cost=cost,
                  charge=spend.charge)
    report(stats)
    return stats


def report(stats):
    missing = stats["missing"]
    print(f"Art plan: {stats['worlds']} backdrops, {stats['setpieces']} signature pictures"
          + (f"; {len(missing)} still missing ({', '.join(missing)}): run `art_plan.py fill` again tomorrow"
             if missing else "; all pictures ready"), flush=True)


def default_url(config):
    port = config.get("SERVER_PORT") or "8080"
    base = config.get("SERVER_CONTEXT_PATH", "/youtube-automation")  # server.servlet.context-path
    return config.get("IMAGE_GENERATOR_URL") or f"http://127.0.0.1:{port}{base}/api/v1/internal/images"


def fill(staged, generate=None, *, cost=None, charge=None):
    """Make the planned pictures that are still missing and rewrite the staged episode from its saved base.
    Returns the names still missing (empty when the episode is complete), or None when nothing was planned."""
    import ai_episode
    staged = Path(staged)
    plan_path, base_path = saved_paths(staged.parent, staged.name)
    if not plan_path.is_file() or not base_path.is_file():
        print(f"No saved art plan beside {staged}", flush=True)
        return None
    config = ai_episode.local_settings()
    generate = generate or http_generator(default_url(config))
    if generate is None:
        print("Image generation is not available (is the app running with an image provider?)", flush=True)
        generate = lambda *_: None  # still re-applies the pictures already made
    episode = json.loads(base_path.read_text(encoding="utf-8"))
    art = json.loads(plan_path.read_text(encoding="utf-8"))
    if cost is None:
        try:
            cost = float(config.get("IMAGE_COST_USD") or DEFAULT_COST)
        except ValueError:
            cost = DEFAULT_COST
    stats = apply(episode, art, staged.parent, generate, tradition=episode.get("tradition") or None, cost=cost,
                  charge=charge)
    staged.write_text(json.dumps(episode, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    report(stats)
    return stats["missing"]


if __name__ == "__main__":
    import argparse
    import sys

    parser = argparse.ArgumentParser(description="Make a staged episode's missing art-plan pictures.")
    parser.add_argument("command", choices=["fill"])
    parser.add_argument("episode", type=Path, help="the staged *.episode.json")
    arguments = parser.parse_args()
    missing = fill(arguments.episode)
    sys.exit(2 if missing is None else (1 if missing else 0))
