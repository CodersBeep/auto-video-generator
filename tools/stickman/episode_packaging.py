"""The open and the close of an episode: a cold open on the most dramatic moment, and a bright end card.

Runs at render time, after the voice has fixed every scene's timing, so the cold open replays the exact frames of
the climax (its key moment, as retimed to the spoken verb). Works for any story: the climax is chosen from the
scenes' key actions, not from the topic.
"""

from hashlib import sha256
from pathlib import Path
import os
import re
import repo_paths

# How dramatic each kind of key moment is, for picking the cold open.
DRAMA = {"strike": 6, "fight": 6, "fall": 5, "transform": 5, "grow": 5, "tower-over": 4, "chase": 4, "discover": 3,
         "embrace": 2, "handover": 2, "eat": 2}
HOOK_LENGTH = 2.6   # seconds: long enough to read the image, short enough to leave the viewer wanting it
HOOK_LEAD = 1.4     # the hook starts this long before the key moment, so the blow lands inside it
HOOK_PUSH = 1.25    # the hook pushes in to this zoom over its length
END_LENGTH = 3.2
CHAPTER_LENGTH = 2.5
HOOK_BEATS = 2
CTA_PAUSE = 0.7
CTA_HOLD = 0.9
END_SCREEN = 7.0   # wave 3 E2: seconds of clear end-screen space after the closing line (YouTube needs 5-20)
DOCUMENTARY_CTAS = (
    "If you enjoyed this story, subscribe for more, and tell me in the comments what I should explore next.",
    "For more stories like this one, subscribe, and leave the next topic you want in the comments.",
    "Subscribe for more history, and let me know in the comments which story I should tell next.",
    "Want another story like this? Subscribe, and tell me in the comments what you'd like to see next.",
)
MYTH_CTAS = (
    "For more forgotten myths, subscribe and tell me in the comments which story to tell next.",
    "If you enjoyed this myth, subscribe for more and leave your next story suggestion below.",
    "Subscribe for more myths, and let me know in the comments which tale I should tell next.",
    "Want another myth like this one? Subscribe and tell me in the comments what you'd like to hear next.",
)
STORY_CTAS = DOCUMENTARY_CTAS  # documentary is the channel's main genre (myths are a side series)


DEFAULT_SERIES = "History Stories"


def courtesy_sources(episode):
    """Collect one description credit per source and courtesy name."""
    import commons

    sources = {}
    for scene in episode["scenes"]:
        for item in scene_media(scene):
            if item and item.get("licence") == "courtesy":
                name = re.sub(r"^courtesy\s*:\s*", "", item.get("courtesy") or item["author"], flags=re.I)
                url = item["file_url"]
                sources.setdefault((name, url), f"{name} — {url}")
    return list(sources.values())


def scene_media(scene):
    """Every photo and clip a compiled scene shows, page insets and page footage included."""
    import commons

    page = scene.get("page") or {}
    return (*commons.photos(scene), scene.get("clip"), page.get("photo"), page.get("over_photo"),
            page.get("over_clip"), (scene.get("map_beside") or {}).get("clip"),
            (((scene.get("number") or {}).get("behind")) or {}).get("clip"))


def courtesy_record(episode, folder):
    """The per-upload record of borrowed material: one entry per courtesy photo or clip, in order, with where it
    sits in this video and, for YouTube excerpts, which seconds of which video were used. Soundbites, which play the
    excerpt's own sound, are marked as such. Kept beside the render so a Content ID claim can be traced to its clip."""
    import json

    entries, at = [], 0.0
    for scene in episode["scenes"]:
        for item in scene_media(scene):
            if not item or item.get("licence") != "courtesy":
                continue
            entry = {"beat": scene["id"], "at": round(at, 2), "kind": "clip" if "media_seconds" in item else "photo",
                     "title": item.get("title", ""), "courtesy": item.get("courtesy") or item.get("author", ""),
                     "url": item.get("file_url", ""), "source": item.get("source", "")}
            if "display_seconds" in item:
                entry["seconds"] = item["display_seconds"]
            if item.get("soundbite"):
                # Its original audio plays too, so a Content ID audio match traces back to these exact seconds.
                entry |= {"soundbite": True, "audio": "original", "speaker": item["soundbite"].get("speaker", "")}
            origin = Path(folder) / item.get("src", "")
            origin = origin.with_suffix(".source.json")
            if item.get("src") and origin.is_file():
                try:
                    detail = json.loads(origin.read_text(encoding="utf-8"))
                except ValueError:
                    detail = {}
                entry |= {key: detail[key] for key in ("video_id", "channel", "start", "end") if key in detail}
            entries.append(entry)
        at += float(scene.get("duration") or 0)
    return entries


def series_names():
    """(series, channel) for the spoken series line and the closing call to action.

    Set SERIES_NAME and CHANNEL_NAME in the environment or the project's .env. The series defaults to a neutral
    placeholder and the channel to nothing, so no one else's name is ever spoken.
    """
    values = {}
    path = repo_paths.ENV_FILE
    if path.is_file():
        for line in path.read_text(encoding="utf-8").splitlines():
            key, separator, value = line.partition("=")
            if separator and not key.lstrip().startswith("#"):
                values[key.strip()] = value.strip().strip("\"'")
    values |= {key: os.environ[key] for key in ("SERIES_NAME", "CHANNEL_NAME") if os.environ.get(key)}
    return values.get("SERIES_NAME") or DEFAULT_SERIES, values.get("CHANNEL_NAME") or ""


def story_cta(title, myth=False):
    """Choose a repeatable closing line for a story title; it names the channel once one is configured. Documentary
    lines by default; myth lines when the episode retells a myth (it carries a tradition)."""
    channel = series_names()[1]
    if channel:
        return f"If you liked this one, subscribe to {channel} and turn on the bell."
    lines = MYTH_CTAS if myth else DOCUMENTARY_CTAS
    digest = sha256(str(title or "").strip().casefold().encode("utf-8")).digest()
    return lines[digest[0] % len(lines)]


def climax(scenes):
    """The scene with the most dramatic key moment (later scenes win ties: stories build to their climax)."""
    best, score = None, 0
    for index, scene in enumerate(scenes):
        key = scene.get("key")
        if not key or scene.get("graphic"):
            continue
        value = DRAMA.get(key.get("pattern"), 1) + index / max(1, len(scenes)) * 0.9
        if value > score:
            best, score = scene, value
    return best


def cold_open(scenes):
    """A HOOK_LENGTH scene at the front replaying the climax around its key moment, or None when the story has no
    action to open on. Its sound cues are the climax's, shifted into the hook."""
    source = climax(scenes)
    if not source:
        return None
    start = round(max(0.0, min(source["key"]["t"] - HOOK_LEAD, source["duration"] - HOOK_LENGTH)), 2)
    cues = [{**action, "t": round(action["t"] - start, 2)} for action in source.get("timeline", [])
            if start <= action["t"] < start + HOOK_LENGTH]
    return {"id": "hook", "narration": "", "duration": HOOK_LENGTH, "transition_in": "cut",
            "setting": dict(source["setting"]),
            "replay": {"scene": source["id"], "from": start, "push": HOOK_PUSH}, "cue_timeline": cues}


def end_card(title):
    """A bright closing card with the title, so the video never ends on a dark frame."""
    return {"id": "end", "narration": "", "duration": END_LENGTH, "transition_in": "fade-white",
            "card": {"title": str(title or "").strip()[:80]}}


def package(scenes, title=None):
    """Adds the cold open and the end card in place; returns the ids added."""
    added = []
    hook = cold_open(scenes)
    if hook:
        scenes.insert(0, hook)
        if len(scenes) > 1:
            scenes[1]["transition_in"] = "fade-white"  # out of the flash-forward, into the story's start
        added.append(f"cold open from {hook['replay']['scene']}")
    scenes.append(end_card(title))
    added.append("end card")
    return added


def chapter_starts(chapters, hook_beats=HOOK_BEATS):
    """Map each card's insertion point to its numbered title. The spoken hook leads chapter one."""
    offset = 0
    starts = {}
    for number, chapter in enumerate(chapters, 1):
        starts[hook_beats if number == 1 else offset] = f'{number}. {chapter["name"]}'
        offset += chapter["beats"]
    return starts


SPOKEN_TITLE = re.compile(r"^\s*(?:our|this|the) (?:story|tale|episode) (?:is called|is titled|is entitled)\b", re.I)


def silence_story_titles(episode):
    """Drop standalone title announcements when the story already has an onscreen title."""
    if episode.get("format") != "story" or not episode.get("title"):
        return
    scenes = episode["scenes"]
    for index in reversed(range(len(scenes))):
        if not SPOKEN_TITLE.search(scenes[index].get("narration", "")):
            continue
        if index + 1 < len(scenes):
            scenes[index + 1]["transition_in"] = "dissolve"
        scenes.pop(index)


def drop_name_labels(episode):
    """Stories carry no on-screen name labels (user decision 2026-12-03: subtitles kept, name labels dropped).

    Two mechanisms draw them: scene["character_titles"] (name titles) and scene["intros"] (the character intro cards
    "Vishnu - preserver god" that explainers.schedule adds). 039faf3 dropped the first only, so the intro cards
    kept appearing in stories. STORY_NAME_CARDS=1 in .env or the environment brings the intro cards back."""
    if episode.get("format") != "story":
        return
    import ai_episode
    keep_cards = str(ai_episode.local_settings().get("STORY_NAME_CARDS", "")).strip().lower() in {"1", "true", "yes"}
    for scene in episode.get("scenes", []):
        scene.pop("character_titles", None)
        if not keep_cards:
            scene.pop("intros", None)


def without_headlines(episode):
    """The episode as the animator should draw it: stories carry no headline boxes ("MAKE PEACE / CHURN THE OCEAN")
    and open cold with no on-screen title box (the reference video has none; the title stays in the metadata).

    The director still plans sequence headlines (director.py) and the sound design reads them to time its cues, so
    they stay in the episode; only the copy handed to the animator loses them. STORY_HEADLINES=1 draws them and
    STORY_TITLE_CARD=1 restores the opening title box."""
    if episode.get("format") != "story":
        return episode
    import ai_episode
    settings = ai_episode.local_settings()

    def on(name):
        return str(settings.get(name, "")).strip().lower() in {"1", "true", "yes"}

    if on("STORY_HEADLINES") and on("STORY_TITLE_CARD"):
        return episode
    import copy
    shown = copy.deepcopy(episode)
    if not on("STORY_TITLE_CARD"):
        shown.pop("title", None)
    if not on("STORY_HEADLINES"):
        for scene in shown.get("scenes", []):
            for key in ("headline", "subline", "headline_at"):
                (scene.get("sequence") or {}).pop(key, None)
    return shown


def beat_scene_indexes(scenes, starts):
    """Move insertion points counted in spoken lines to indexes in the scene list.

    The director splits a long line into several scenes (s6a, s6b), so line 8 is no longer scene 8. Scene ids carry
    the line number (s8 is the eighth line); a card for line k goes before the first scene of line k or later."""
    numbers = []
    for scene in scenes:
        match = re.fullmatch(r"s(\d+)[a-z]*", str(scene.get("id", "")))
        numbers.append(int(match[1]) if match else None)
    if any(n is None for n in numbers) or numbers != sorted(numbers):
        return dict(starts)
    moved = {}
    for line, title in starts.items():
        index = next((i for i, n in enumerate(numbers) if n > line), len(scenes))
        moved[index] = title
    return moved


def package_story(episode, title, question, *, chapters=None, hook_beats=HOOK_BEATS):
    """Keep the opening scene under the title and voice the closing card as a normal scene."""
    episode["format"] = "story"
    episode["title"] = str(title or "").strip()
    drop_name_labels(episode)
    opening = episode["scenes"][0]
    prohibited = {"fall-down", "knock-back", "strike", "stagger", "grapple", "sleep"}
    opening["timeline"] = [action for action in opening.get("timeline", [])
                           if action["do"] not in prohibited
                           and action.get("pose") != "lie" and action.get("path") != "fall"]
    opening.pop("key", None)
    for actor in opening.get("actors", []):
        if actor.get("pose") == "lie":
            actor["pose"] = "stand"
    if chapters:
        starts = beat_scene_indexes(episode["scenes"], chapter_starts(chapters, hook_beats))
        scenes = []
        for index, scene in enumerate(episode["scenes"]):
            if index in starts:
                number = sum(1 for other in scenes if (other.get("card") or {}).get("chapter")) + 1
                scenes.append({
                    "id": f"chapter-{starts[index].partition('.')[0]}", "narration": "", "duration": CHAPTER_LENGTH,
                    "transition_in": "dissolve", "card": {"title": starts[index], "chapter": True, "number": number},
                })
                scene["transition_in"] = "dissolve"
            elif scene["transition_in"] != "continue":
                scene["transition_in"] = "dissolve"
            scenes.append(scene)
        episode["scenes"] = scenes
    silence_story_titles(episode)
    if question is not None:
        episode["scenes"].append({
            "id": "end", "narration": question, "duration": END_LENGTH,
            "transition_in": "dissolve" if chapters else "cut",
            "card": {"title": question, "calm": True},
        })

    from explainers import refit

    refit(episode["scenes"])
