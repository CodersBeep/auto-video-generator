"""The quality gate: pacing and variety rules a compiled topic must meet before it is queued, and the contact sheet.

The rules (stage 7 of the upgrade plan), checked on the episode a topic compiles to:

- Beat length. No beat is shorter than BEAT_MIN seconds (it would flash by), and no picture sits on screen longer than
  STILL_MAX seconds with nothing new appearing in it. A story shot counts whole unless a stamp, number or name card
  appears over it; a map, timeline, quote, document, comparison, process or cutaway counts the longest stretch
  between the parts it reveals on words. Outside the cold open, host scenes and title cards, no camera framing
  holds over SHOT_MAX seconds. The CLI reports the average and longest shot across those scenes. Documentary
  episodes also check non-host cuts, picture types per long beat, bare photos and full-screen title usage.
- Repeats. The same kind of picture never shows more than REPEAT_MAX times in a row: three maps running, or three
  story shots of the same kind and size (three medium character shots). Chapter, series and end cards break a run.
- Variety. Every body chapter (and the legacy chapter) shows at least CHAPTER_KINDS kinds of picture: documentary
  components, the text laid over pictures (stamp, number, name card) and the story shot kinds (character, object,
  detail, place, symbol) each count as one kind. A myth (a topic that names its tradition) is told in story shots, so
  there each size of story shot counts as well.
- First part. A card built up on words (process, comparison, cutaway) shows its first part within
  HEADING_MAX seconds: the Everest test opened a process card on its heading alone for 4 s.
- Faces. No one's face fills the frame for more than FACE_RUN_MAX seconds in a row (a close, detail or insert of
  them, or a medium of them alone), counted across shots: a person talking over their own face for a whole line is
  the flattest picture there is. The coverage pass (coverage.py) cuts to the beat's `about` after a short look, so
  this catches what it could not fix.
- Framing. Two story shots in a row never look the same: the same place, size and subject twice reads as a frozen
  picture, not a cut.
- Movement. Every body chapter has at least one moving picture: a number counting up, a process, comparison or
  cutaway building on words, a map drawing or travelling, a timeline's cursor, a document's highlight, or a story
  shot where something moves (a gesture, an effect, a prop that animates like the sundial's shadow). A camera
  drifting over a still picture does not count.
- Safe areas. All text stays inside the theme's safe area. That needs the real layout, so it is measured in the
  browser while the contact sheet renders (tools/animator render.ts sheet): the sheet check below.
- Clicks (rendered audio). A sample-to-sample jump more than CLICK_RATIO times the local median jump and over
  CLICK_MIN (full scale 1.0), within CLICK_NEAR seconds of a picture cut, fails the render with its times
  (remotion_render.check_audio runs it on every mix).
- Dead air (a warning). No span longer than SILENCE_MAX seconds has no narration, soundbite or sound effect, outside
  the end card: from the word times, soundbite scenes and effect cues, and from an isolated voice track when given.

Times come from the episode as given: estimated from word counts at intake (compile_topic.estimate), or fitted to the
voice after narration. episode_job.topic_problems runs gate() on every topic file, so a file that breaks a rule goes to
jobs/failed/ with the reasons. preview.py --job renders the contact sheet (one still per picture, with the beat it
belongs to) before it narrates, so text outside the safe area stops the job before any narration is paid for.

    python3 quality_gate.py check <topic.json>                      print {"problems": [...]}, exit 1 if any
    python3 quality_gate.py sheet <topic.json|episode.json> <out>   write <out>.sheet-N.png and <out>.sheet.json
    python3 quality_gate.py clicks <timing> <audio-or-video>        list clicks at cuts, exit 1 if any
    python3 quality_gate.py silence <timing> [voice-audio]          list spans of dead air (warnings)

<timing> is a rendered episode JSON or the <video>.audio.json record a render writes beside the video (exact cuts,
speech and effects). The silence check's audio, if given, is an isolated voice track (a render's work/voice.wav).
"""

import argparse
import array
import copy
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from explainer_cards import (DATA_IN, EVIDENCE_KINDS, FULL_FRAME, PHOTO_MOVE_MAX, STAMP_LAND, SWEEP, WIPE_SECONDS,
                             document_times, evidence_reveal, title_settled)
from shot_pacing import (GRAPHIC_SHOT_MAX, NUMBER_SHOT_MAX, READ_SHOT_MAX, READ_SHOWS, REAL_PAGE_MIN, exempt,
                         shot_limit)
from explainer_cards import REAL_PAGE_LEAD
from page_card import sweep_seconds
from soundbites import is_soundbite, limit_problems as soundbite_problems

ANIMATOR = Path(__file__).resolve().parents[1] / "animator"
BEAT_MIN = 3.0       # seconds: a shorter beat flashes by
SHOT_MAX = 5.0      # maximum hold between picture cuts in an ordinary beat
DOCUMENTARY_SHOT_MAX = 4.5  # footage and photos; graphics GRAPHIC_SHOT_MAX, a full-frame number NUMBER_SHOT_MAX
LINE_HOLD = 0.25  # the ordinary silence after a line (compile_topic.LINE_HOLD)
DOCUMENTARY_AVERAGE_WARN = 2.6
# 3.8 since version 3 (15 December 2026): the owner found 3.5 s too fast to react and think.
DOCUMENTARY_AVERAGE_MAX = 3.8
DOCUMENTARY_BEAT_MIX = 6.0
BARE_PHOTO_SHARE_MAX = 0.25
TITLE_SHARE_MAX = 0.05
# Documentary photos sit in the media frame; full-bleed photos are for wide atmosphere shots, at most 1 in 4.
# Footage plays full screen by default (Dhruv Rathee style), so clips are not counted.
# Version 3 (docs/plan-purulia-version-3.md part 4): at most half the photo shots sit in the media frame; the rest
# fill the screen. Each photo holds 2.5 to 4 s with one slow move.
FRAMED_SHARE_MAX = 0.5
PHOTO_SECONDS = (2.5, 4.0)
# Never more than this many clips in a row without a photo, page, document or animation between them (host shots and
# cards do not count as a break).
CLIP_RUN_MAX = 2
PICTURE_MAX = 6.5   # a documentary picture holds one smooth move at most this long before a new picture or part
STILL_MAX = 8.0      # seconds a picture may sit with nothing new appearing
REPEAT_MAX = 2       # the same kind of picture at most this many times in a row
CHAPTER_KINDS = 3    # kinds of picture a body chapter shows at least
HEADING_MAX = 2.5    # seconds a step-by-step card may show only its heading before its first part appears
FACE_RUN_MAX = 4.0   # seconds one face may fill the frame in a row
ANIMATED_PROPS = {"sundial", "clock", "globe", "flask", "campfire", "candle", "torch", "lamp", "lantern", "brazier",
                  "sacred-flame", "floating-lamps", "coin-stream", "storm-cloud", "lightning"}
STEPPED = ("process", "compare", "cutaway", "explain", "chart", "facts", "board", "cutout")
BODY_ROLES = ("chapter", "legacy")
DOCUMENTARY = ("map", "quote", "chronology", "host", "page", *FULL_FRAME)
DOCUMENTARY_PICTURES = ("map", "quote", "chronology", "host", "page", "document", "explain", "photo", "clip", "before_after",
                        "split", "board", "cutout", "chart", *EVIDENCE_KINDS)
OVERLAYS = ("stamp", "number", "person")
NAMES = {"explain": "explanation", "chronology": "timeline", "person": "name card", "before_after": "before/after", "kinetic_title": "title"}
# Fields of a scene that are staging, not a component's reveals.
STAGING = {"timeline", "camera", "actors", "props", "sequence", "setting", "looks", "presence", "line", "narration",
           "music", "shot_kind", "transition_in", "id", "duration", "hold", "card", "lead", "backdrop", "inset",
           "cutaway_at", "words", "picture_slot", "picture_cuts", "score", "sounds", "sound_off"}


def name(kind):
    return NAMES.get(kind, kind)


def full_frame_kind(scene):
    """The documentary component that is the scene's whole picture, or None for a story shot or a card."""
    for kind in DOCUMENTARY:
        if scene.get(kind):
            return kind
    for kind in ("number", "person"):
        if (scene.get(kind) or {}).get("layout") == "full":
            return kind
    if scene.get("graphic"):
        return f"graphic {scene['graphic'].get('type', '')}".strip()
    return None


def story_kind(scene):
    """(shot kind, shot size) of a story shot: ("character", "medium")."""
    camera = scene.get("camera") or [{}]
    return scene.get("shot_kind") or "story", camera[0].get("shot") or "medium"


def picture(scene):
    """What the viewer sees, for the repeat rule: "map", or "story medium character"."""
    kind = full_frame_kind(scene)
    if kind == "host":
        return f"host {scene[kind].get('framing', 'medium')}"
    if kind:
        return name(kind)
    shot_kind, size = story_kind(scene)
    if shot_kind in ("story", size):
        return f"{size} shot"
    return f"{size} {shot_kind} shot"


def overlays(scene):
    """The text laid over a picture: a stamp over a story shot or a map, a number or name card over a story shot."""
    return [kind for kind in OVERLAYS if scene.get(kind) and (kind == "stamp" or scene[kind].get("layout") != "full")]


def number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def reveal_times(value, found=None):
    """Every "start" or "at" (seconds into the scene) inside a component's fields. Text that is read out as it
    appears (a quote's "reveal" seconds) keeps changing the picture, so it adds a moment every second it runs."""
    found = [] if found is None else found
    if isinstance(value, dict):
        for key, item in value.items():
            if key in ("start", "at") and number(item):
                found.append(float(item))
            elif key not in ("reveal",):
                reveal_times(item, found)
        if number(value.get("start")) and number(value.get("reveal")):
            steps = int(value["reveal"])
            found.extend(float(value["start"]) + step + 1 for step in range(steps))
            found.append(float(value["start"]) + float(value["reveal"]))
    elif isinstance(value, list):
        for item in value:
            reveal_times(item, found)
    return found


def still_seconds(scene):
    """The longest stretch in seconds with nothing new appearing in the scene's picture."""
    length = float(scene.get("duration", 0))
    if photo := scene.get("photo"):
        return max(0.0, length - PHOTO_MOVE_MAX) if photo.get("style") == "framed" else 0.0
    if clip := scene.get("clip"):
        return max(0.0, length - clip["media_seconds"])
    if scene.get("split") or scene.get("wave"):
        return 0.0
    if pair := scene.get("before_after"):
        start = min(length, pair["start"])
        times = [0.0, start, min(length, start + WIPE_SECONDS), length, *scene.get("picture_cuts", [])]
        marks = sorted(t for t in times if 0 <= t <= length)
        return max(b - a for a, b in zip(marks, marks[1:]))
    if page := scene.get("page"):
        return max(min(length, page["start"]), length - page["start"] - sweep_seconds(page))
    for kind in EVIDENCE_KINDS:
        if card := scene.get(kind):
            start = min(length, card["start"])
            return max(start, length - start - evidence_reveal(kind, card))
    if title := scene.get("kinetic_title"):
        return max(min(length, title["start"]), length - title_settled(title))
    # A story shot is one picture for its whole length, unless a stamp, number or name card appears over it; a
    # documentary card changes each time one of its parts appears.
    fields = [item for key, item in scene.items() if key not in STAGING] if full_frame_kind(scene) else \
        [scene[kind] for kind in overlays(scene)]
    cuts = scene.get("picture_cuts", []) if full_frame_kind(scene) else [
        float(key["t"]) for key in scene.get("camera") or [] if key.get("ease") == "cut" and number(key.get("t"))]
    times = sorted({t for item in fields for t in reveal_times(item) if 0 < t < length} | {t for t in cuts if 0 < t < length})
    marks = [0.0, *times, length]
    return max(b - a for a, b in zip(marks, marks[1:]))


def first_part(scene):
    """Seconds into a stepped card (see STEPPED) before its first part appears, or None for any other picture."""
    kind = full_frame_kind(scene)
    if kind not in STEPPED or (kind == "cutout" and scene[kind]["layout"] == "subject"):
        return None
    times = [t for t in reveal_times(scene[kind]) if t >= 0]
    return min(times) if times else None


def is_card(scene):
    return bool(scene.get("card"))


def beats(episode):
    """[(beat id, [scenes])] in order, for the scenes that belong to a topic beat (cards belong to none)."""
    out = []
    for scene in episode["scenes"]:
        group = (scene.get("sequence") or {}).get("group")
        if not group or is_card(scene):
            continue
        if out and out[-1][0] == group:
            out[-1][1].append(scene)
        else:
            out.append((group, [scene]))
    return out


def chapters(episode):
    """[(title, role, [scenes])] for the body chapters, each from its chapter card to the next card that ends it."""
    roles = (episode.get("topic") or {}).get("roles", {})
    out, current = [], None
    for scene in episode["scenes"]:
        card = scene.get("card") or {}
        if card.get("chapter"):
            current = (card.get("title", scene["id"]), roles.get(scene["id"], "chapter"), [])
            out.append(current)
        elif card.get("series") or scene["id"] == "end":
            current = None
        elif current is not None and not is_card(scene):
            current[2].append(scene)
    return [chapter for chapter in out if chapter[1] in BODY_ROLES]


def kinds_shown(scenes, myth=False):
    """The kinds of picture a run of scenes shows, for the variety rule. A myth is told in story shots (the channel's
    myth videos carry almost no text), so there each size of story shot counts too: a wide, a medium and a close
    shot of the same god are three pictures; elsewhere they are one kind, a character shot."""
    kinds = set()
    for scene in scenes:
        kind = full_frame_kind(scene)
        kinds.add(name(kind) if kind else picture(scene) if myth else f"{story_kind(scene)[0]} shot")
        kinds.update(name(kind) for kind in overlays(scene))
    return kinds


def moving(scene):
    """True when something in the picture moves on its own, not only the camera (see Movement above)."""
    kind = full_frame_kind(scene)
    if scene.get("number") or scene.get("keyword"):
        return True
    if kind == "cutout":
        return scene[kind]["layout"] == "wall" or bool(scene[kind].get("icons"))
    if kind in (*STEPPED, "chronology", "clip", "before_after", "split", "wave", "host", "kinetic_title", "page", *EVIDENCE_KINDS):
        return True
    if kind == "map":
        drawn = scene["map"]
        return any(drawn.get(key) for key in ("pins", "routes", "regions", "lines", "zoom_from"))
    if kind == "document":
        return scene["document"].get("highlight") is not None
    if kind:
        return False
    if any(cue.get("do") not in (None, "say") for cue in scene.get("timeline") or []):
        return True
    return any(prop.get("kind") in ANIMATED_PROPS for prop in scene.get("props") or [])


def face_problems(episode):
    import coverage

    found = []
    for who, seconds, ids in coverage.face_runs(episode["scenes"]):
        if seconds > FACE_RUN_MAX + 0.005:
            found.append(f"{who}'s face fills the frame for {seconds:.1f} s in a row ({', '.join(ids)}); a face holds "
                         f"at most {FACE_RUN_MAX:g} s, so give the beat an about (what the picture shows while they "
                         f"talk) or a wider shot")
    return found


def framing_problems(episode):
    import coverage

    found = []
    scenes = episode["scenes"]
    for before, scene in zip(scenes, scenes[1:]):
        if coverage.is_story(before) and coverage.is_story(scene) and coverage.framing(before) == coverage.framing(scene):
            found.append(f"shots {before['id']} and {scene['id']} look the same (same place, size and subject); "
                         f"change the second one's shot or give its beat an about")
    return found


def shot_lengths(scene, *, include_reveals=True):
    """Durations between successive cuts on the picture clock."""
    length = scene["duration"]
    if any(scene.get(key) for key in ("photo", "clip", "split", "wave")):
        return [length]
    cuts = set(scene.get("picture_cuts", []))
    if full_frame_kind(scene) and include_reveals:
        # Each part that appears on a documentary card is something new on screen.
        cuts.update(t for key, item in scene.items() if key not in STAGING for t in reveal_times(item))
    elif not full_frame_kind(scene):
        cuts.update(key.get("t", 0) for key in scene.get("camera", []) if key.get("ease") == "cut")
    marks = [0.0, *(t for t in sorted(cuts) if 0 < t < length), length]
    return [end - start for start, end in zip(marks, marks[1:])]


def shot_summary(episode):
    roles = episode.get("topic", {}).get("roles", {})
    lengths = [length for scene in episode["scenes"] if not exempt(scene, roles) for length in shot_lengths(scene)]
    return {"count": len(lengths), "average_seconds": round(sum(lengths) / len(lengths), 2) if lengths else 0,
            "longest_seconds": round(max(lengths, default=0), 2), "target_average_seconds": [2, 4]}


def is_documentary(episode):
    """Compiled topics use the story renderer even when their pictures are documentary."""
    return not episode.get("tradition") and (
        episode.get("format") == "documentary" or
        bool(episode.get("topic", {}).get("id")) and any(
            any(scene.get(kind) for kind in DOCUMENTARY_PICTURES) for scene in episode["scenes"]))


def full_bleed(scene):
    """Whether a scene is a photo that fills the screen instead of sitting in the media frame, or None when it shows
    no photo. Footage is full screen by design, so a clip shot is None."""
    if scene.get("clip") is not None:
        return None
    if (photo := scene.get("photo")) is not None:
        return photo.get("style") != "framed"
    return None


def full_bleed_share(episode):
    """(full-bleed photo shots, all photo shots)."""
    shots = [full_bleed(scene) for scene in episode["scenes"] if not is_card(scene)]
    shots = [shot for shot in shots if shot is not None]
    return sum(shots), len(shots)


def clip_runs(scenes):
    """[[scene ids]] for each run of more than CLIP_RUN_MAX clip shots with no other picture between them; host shots
    and cards neither break a run nor count in it."""
    runs, run = [], []
    for scene in scenes:
        if is_card(scene) or scene.get("host"):
            continue
        if scene.get("clip") is not None:
            run.append(scene["id"])
            continue
        if len(run) > CLIP_RUN_MAX:
            runs.append(run)
        run = []
    if len(run) > CLIP_RUN_MAX:
        runs.append(run)
    return runs


def bare_photo(scene):
    photo = scene.get("photo")
    decorations = {"marks", "keyword", "chip", "split", "page"}
    return isinstance(photo, dict) and not (decorations & (scene.keys() | photo.keys())
                                           or (scene.get("stamp") or {}).get("style") == "chip")


def timed_reveal(scene):
    """Whether a full-frame evidence shot is still revealing material at the ordinary cut limit."""
    length = scene["duration"]
    if page := scene.get("page"):
        times = reveal_times(page)
    elif (doc := scene.get("document")) and "start" in doc:
        highlight, stamp, _ = document_times(doc)
        times = [highlight + SWEEP] if highlight is not None else []
        if stamp is not None:
            times.append(stamp + STAMP_LAND)
    elif quote := scene.get("quote"):
        words = quote.get("text", "").split()
        if not quote.get("read") or len(words) < 2 or quote.get("reveal", 0) <= 0:
            return False
        total = sum(len(word) + 1 for word in words)
        last_word = quote["start"] + quote["reveal"] * (total - len(words[-1]) - 1) / total
        times = [last_word + 0.3] if last_word < length else []
    elif chart := scene.get("chart"):
        times = [item["start"] + DATA_IN for item in chart.get("series", []) if 0 <= item["start"] < length]
    else:
        return False
    return any(READ_SHOT_MAX < at <= length for at in times)


def real_page(scene):
    return (scene.get("page") or {}).get("real")


def real_page_problems(scene):
    """(problems, warnings) for a captured real page shot (docs/plan-purulia-version-3.md part 2): 6 to 8 s, with the
    whole page on screen before the camera moves to the quote."""
    if not real_page(scene):
        return [], []
    length, start = scene["duration"], scene["page"]["start"]
    problems, warnings = [], []
    if length < REAL_PAGE_MIN - 0.005:
        problems.append(f"shot {scene['id']}: the real page holds {length:.1f} s; a document holds at least "
                        f"{REAL_PAGE_MIN:g} s so it can be read")
    if start < REAL_PAGE_LEAD - 0.005:
        warnings.append(f"shot {scene['id']}: the quote is spoken {start:.1f} s into the real page, before the whole "
                        f"page has shown and the camera has reached it ({REAL_PAGE_LEAD:g} s); open the line with "
                        "other words or cut to the page earlier")
    return problems, warnings


def thinking_time(scene):
    """Seconds a shot stays on after its line beyond the ordinary hold: a `think` pause or a cliffhanger, meant to be
    held, so it counts toward neither the shot limits nor the average."""
    return max(0.0, float(scene.get("hold") or 0) - LINE_HOLD)


def documentary_pace(episode):
    """Return the documentary shot metrics, warnings and failures for the gate."""
    scenes = episode["scenes"]
    problems, warnings, lengths = [], [], []
    long_shots, exceptions, pairs, unmixed, bites = [], [], [], [], []
    previous = None
    bare_seconds = 0.0
    for scene in scenes:
        if not is_card(scene) and not scene.get("host"):
            cuts = shot_lengths(scene, include_reveals=False)
            cuts = [*cuts[:-1], max(0.1, cuts[-1] - thinking_time(scene))]
            # An article is read and an animated explanation plays out; neither is flashed past.
            if full_frame_kind(scene) not in READ_SHOWS and not scene.get("explain"):
                lengths.extend(cuts)  # a soundbite counts toward the average
            limit = shot_limit("real_page" if real_page(scene) else full_frame_kind(scene) or "")
            if max(cuts) > limit + 0.005:
                if is_soundbite(scene):
                    bites.append(scene["id"])  # a speech heard in its own voice runs as long as it is said
                elif len(cuts) == 1 and timed_reveal(scene):
                    exceptions.append(scene["id"])
                else:
                    long_shots.append(scene["id"])
                    what = ("graphics hold" if limit == GRAPHIC_SHOT_MAX else "a full-frame number holds"
                            if full_frame_kind(scene) == "number" else "articles and documents hold"
                            if limit == READ_SHOT_MAX else "documentary shots hold")
                    problems.append(f"shot {scene['id']}: the {picture(scene)} holds {max(cuts):.1f} s; "
                                    f"{what} at most {limit:g} s")
        found, warned = real_page_problems(scene)
        problems += found
        warnings += warned
        if bare_photo(scene):
            bare_seconds += scene["duration"]
            if previous:
                pairs.append([previous["id"], scene["id"]])
                problems.append(f"shots {previous['id']} and {scene['id']} are bare photos in a row")
            previous = scene
        else:
            previous = None

    for beat, members in beats(episode):
        length = sum(scene["duration"] - thinking_time(scene) for scene in members)
        kinds = {full_frame_kind(scene) or story_kind(scene)[0] for scene in members}
        # A real page is one 6 to 8 s shot by design (docs/plan-purulia-version-3.md part 2).
        alone = len(members) == 1 and real_page(members[0])
        if (length > DOCUMENTARY_BEAT_MIX + 0.005 and len(kinds) < 2 and not all(map(is_soundbite, members))
                and not alone):
            unmixed.append(beat)
            problems.append(f"beat {beat} lasts {length:.1f} s; a documentary beat over {DOCUMENTARY_BEAT_MIX:g} s "
                            "needs at least two shot types")

    average = sum(lengths) / len(lengths) if lengths else 0.0
    runtime = sum(scene["duration"] for scene in scenes)
    share = bare_seconds / runtime if runtime else 0.0
    if average > DOCUMENTARY_AVERAGE_WARN + 0.005:
        limit = DOCUMENTARY_AVERAGE_MAX if average > DOCUMENTARY_AVERAGE_MAX + 0.005 else DOCUMENTARY_AVERAGE_WARN
        message = f"documentary non-host shots average {average:.2f} s; aim for {limit:g} s or less"
        (problems if limit == DOCUMENTARY_AVERAGE_MAX else warnings).append(message)
    if share > BARE_PHOTO_SHARE_MAX:
        problems.append(f"bare photos fill {share:.1%} of runtime; the documentary limit is {BARE_PHOTO_SHARE_MAX:.0%}")
    title_seconds = sum(scene["duration"] for scene in scenes if scene.get("kinetic_title"))
    if runtime and title_seconds / runtime > TITLE_SHARE_MAX:
        warnings.append(f"full-screen title cards fill {title_seconds / runtime:.1%} of runtime; aim for at most "
                        f"{TITLE_SHARE_MAX:.0%} and use keyword overlays on footage or marked photos")
    bleed, pictures = full_bleed_share(episode)
    framed = pictures - bleed
    if pictures > 1 and framed / pictures > FRAMED_SHARE_MAX + 1e-9:  # one photo alone is no pattern
        warnings.append(f"{framed} of {pictures} photo shots sit in the photo frame; frame at most half and let the "
                        "rest fill the screen (style: full-bleed)")
    for scene in scenes:
        if scene.get("photo") is not None and not is_card(scene) and not (
                PHOTO_SECONDS[0] - 0.005 <= scene["duration"] <= PHOTO_SECONDS[1] + 0.005):
            warnings.append(f"shot {scene['id']}: the photo holds {scene['duration']:.1f} s; a photo holds "
                            f"{PHOTO_SECONDS[0]:g} to {PHOTO_SECONDS[1]:g} s with one slow move")
    runs = clip_runs(scenes)
    for run in runs:
        problems.append(f"shots {', '.join(run)} are {len(run)} clips in a row; put a photo, page or animation "
                        f"between them (at most {CLIP_RUN_MAX} clips in a row)")
    for title, _, members in chapters(episode):
        count = sum(bool(scene.get("kinetic_title")) for scene in members)
        if count > 1:
            warnings.append(f'chapter "{title}" has {count} full-screen title cards; aim for at most one')
    summary = {"non_host_count": len(lengths), "non_host_average_seconds": round(average, 2),
               "non_host_longest_seconds": round(max(lengths, default=0.0), 2),
               "warn_average_seconds": DOCUMENTARY_AVERAGE_WARN, "max_average_seconds": DOCUMENTARY_AVERAGE_MAX,
               "max_shot_seconds": DOCUMENTARY_SHOT_MAX, "max_graphic_seconds": GRAPHIC_SHOT_MAX,
               "max_number_seconds": NUMBER_SHOT_MAX, "long_shots": long_shots, "timed_reveal_exceptions": exceptions,
               "soundbite_exceptions": bites,
               "bare_photo_share": round(share, 4), "max_bare_photo_share": BARE_PHOTO_SHARE_MAX,
               "consecutive_bare_photos": pairs, "mix_required_over_seconds": DOCUMENTARY_BEAT_MIX,
               "unmixed_beats": unmixed, "full_bleed_shots": bleed, "picture_shots": pictures,
               "max_framed_share": FRAMED_SHARE_MAX, "clip_runs": runs}
    return summary, warnings, problems


def general_problems(episode):
    """Pacing and variety rules shared by stories and documentaries."""
    problems = []
    roles = episode.get("topic", {}).get("roles", {})
    for scene in episode["scenes"]:
        archival = scene.get("photo") or scene.get("clip") or scene.get("split")
        if exempt(scene, roles) and not archival:
            continue
        # Cards with timed reveals answer to the still rule below.
        if full_frame_kind(scene) and not archival:
            continue
        if is_soundbite(scene):
            continue  # its own rules: soundbites.limit_problems
        limit = PICTURE_MAX if archival else SHOT_MAX
        for length in shot_lengths(scene):
            if archival and length > limit + 0.005:
                move = "" if scene.get("clip") else " with one move"
                problems.append(f"shot {scene['id']}: the {picture(scene)} holds {length:.1f} s{move}; "
                                f"show a new picture within {PICTURE_MAX:g} s (add a show with at_word, or split the line)")
            elif length > limit + 0.005:
                problems.append(f"shot {scene['id']}: the {picture(scene)} holds {length:.1f} s between cuts; "
                                f"hold each picture for at most {SHOT_MAX:g} s")
    for beat, scenes in beats(episode):
        seconds = sum(float(scene.get("duration", 0)) for scene in scenes)
        if seconds < BEAT_MIN - 0.005:
            problems.append(f"beat {beat} lasts {seconds:.1f} s; a beat lasts at least {BEAT_MIN:g} s, so give it "
                            f"more to say or join it to the beat beside it")
        for scene in scenes:
            first = first_part(scene)
            if first is not None and first > HEADING_MAX + 0.005:
                shot = f" (shot {scene['id']})" if scene["id"] != beat else ""
                problems.append(f"beat {beat}{shot}: the {picture(scene)} shows only its heading for {first:.1f} s; "
                                f"its first part comes within {HEADING_MAX:g} s, so time it to an earlier word")
            if (scene.get("photo") or {}).get("style") == "framed" and scene["duration"] > PHOTO_MOVE_MAX + 0.005:
                problems.append(f"beat {beat}: the photo runs {scene['duration']:.1f} s; a photo move lasts "
                                f"at most {PHOTO_MOVE_MAX:g} s, so shorten the line or split the beat")
                continue
            still = still_seconds(scene)
            if still > STILL_MAX + 0.005:
                what = picture(scene)
                fix = ("split its line into two beats" if scene.get("host") or not full_frame_kind(scene)
                       else "reveal its parts on later words, or shorten its line")
                shot = f" (shot {scene['id']})" if scene["id"] != beat else ""
                problems.append(f"beat {beat}{shot}: the {what} holds {still:.1f} s with nothing new; a picture "
                                f"changes at least every {STILL_MAX:g} s, so {fix}")
    run = []
    previous_group = None
    group_photos = set()
    for scene in episode["scenes"]:
        group = (scene.get("sequence") or {}).get("group") if scene.get("picture_slot") and scene.get("photo") else None
        src = (scene.get("photo") or {}).get("src")
        if group != previous_group:
            group_photos.clear()
        previous_group = group
        if group and src:
            follows_distinct_photo = bool(group_photos) and src not in group_photos
            group_photos.add(src)
            if follows_distinct_photo:
                continue
        if is_card(scene):
            run = []
            continue
        if run and picture(run[-1]) != picture(scene):
            run = []
        run.append(scene)
        if len(run) == REPEAT_MAX + 1:
            ids = ", ".join(s["id"] for s in run)
            problems.append(f"{REPEAT_MAX + 1} {picture(scene)}s in a row ({ids}); the same picture shows at most "
                            f"{REPEAT_MAX} times running, so change one of them")
    problems += face_problems(episode)
    problems += framing_problems(episode)
    myth = bool(episode.get("tradition"))
    for title, _, scenes in chapters(episode):
        if scenes and not any(moving(scene) for scene in scenes):
            problems.append(f"chapter \"{title}\" has nothing that moves on screen; a chapter shows at least one "
                            f"moving picture, so add a number, a process or a map, or a story shot where something "
                            f"moves")
        kinds = kinds_shown(scenes, myth)
        if len(kinds) < CHAPTER_KINDS:
            shown = ", ".join(sorted(kinds)) or "nothing"
            if myth:
                advice = "vary the shots: wide, medium and close, or a place or detail"
            elif any(not full_frame_kind(scene) for scene in scenes):
                advice = "add a map, a number or a stamp beside its story shots"
            else:
                advice = "add a story shot, or a different kind of card"
            problems.append(f"chapter \"{title}\" shows {len(kinds)} kind{'s' if len(kinds) != 1 else ''} of picture "
                            f"({shown}); a chapter shows at least {CHAPTER_KINDS}, so {advice}")
    return problems


def gate(episode):
    """Problems with the episode's pacing and variety, including documentary cuts and sounds."""
    problems = general_problems(episode) + soundbite_problems(episode)
    if is_documentary(episode):
        problems += documentary_pace(episode)[2]
    return problems + sound_report(episode)[0]


# --- Documentary sounds (docs/plan-background-sound.md part 4) -----------------------------------------------------

def frame_clocks(scenes, fps):
    """Each scene's start on the frame clock and its length in seconds, as the mix lays them out."""
    starts, elapsed = [0], 0.0
    for scene in scenes:
        elapsed += float(scene.get("duration", 0))
        starts.append(round(elapsed * fps))
    clocks = [s / fps for s in starts]
    return clocks, [b - a for a, b in zip(clocks, clocks[1:])]


def sound_report(episode):
    """(problems, warnings) for a documentary's sound effects as the mix would place them: nothing under a real
    person's voice clip, at least sound.DOC_SPACING seconds apart, never the same sound twice running, at most
    sound.doc_limit for the length; warnings for hand-picked sounds the limits left out and for no sounds at all."""
    import sound

    scenes = episode.get("scenes", [])
    if not scenes or not sound.enabled() or not sound.is_documentary(episode):
        return [], []
    problems, warnings = [], []
    for scene in scenes:
        for entry in scene.get("sounds") or ():
            if entry.get("name") not in sound.SOUNDS:
                problems.append(f"{scene['id']}: there is no sound called {entry.get('name')!r}")
            elif is_soundbite(scene):
                problems.append(f"{scene['id']}: the {entry['name']} sound is set under a real person's voice clip; "
                                "nothing plays under a soundbite, so take it off")
    clocks, lengths = frame_clocks(scenes, episode.get("fps", 24))
    cues, dropped = sound.doc_sequence(scenes, lengths)
    placed = sorted((clocks[i] + t, name, scenes[i]["id"]) for i, found in enumerate(cues) for t, name in found)
    limit = sound.doc_limit(clocks[-1])
    if len(placed) > limit:
        problems.append(f"{len(placed)} sound effects; a video this long carries at most {limit}")
    for (t1, name1, _), (t2, name2, scene_id) in zip(placed, placed[1:]):
        if t2 - t1 < sound.DOC_SPACING - 1e-6:
            problems.append(f"{scene_id} at {clock(t2)}: the {name2} sound is {t2 - t1:.1f} s after the {name1} "
                            f"sound; keep sounds at least {sound.DOC_SPACING:g} s apart")
        if name1 == name2 != "rubber-stamp":  # each verdict stamp lands with its own (sound.doc_sequence)
            problems.append(f"{scene_id} at {clock(t2)}: the {name2} sound plays twice in a row")
    for i, scene in enumerate(scenes):
        if is_soundbite(scene) and cues[i]:
            problems.append(f"{scene['id']}: a sound plays under a real person's voice clip")
        for entry in scene.get("sounds") or ():
            if entry.get("name") in sound.SOUNDS and not 0 <= float(entry.get("start", 0)) < lengths[i]:
                warnings.append(f"{scene['id']}: the {entry['name']} sound starts after the shot ends, so it is left out")
    warnings += [f"{scene_id}: the {name} sound was left out because {reason}" for scene_id, name, reason in dropped]
    if not placed:
        warnings.append("this documentary has no sound effects; give a few beats a `sound` or check that its pages, "
                        "maps and chapter cards came through")
    return problems, warnings


# --- Audio: clicks at cuts and dead air ----------------------------------------------------------------------------

CLICK_RATIO = 8.0     # a jump this many times the local median jump ...
CLICK_MIN = 0.08      # ... and over this (full scale 1.0) is a click
CLICK_NEAR = 0.001    # seconds either side of a cut where a click counts
CLICK_OVER_VOICE = 1.5  # ... and this many times the biggest jump beside it: a voice's own pulses repeat, a click does not
CLICK_WINDOW = 0.02   # seconds either side of a cut the local median is taken over
SILENCE_MAX = 1.5     # seconds with no narration, soundbite or sound effect before it is dead air
EFFECT_SECONDS = 0.5  # an effect cue counted from the episode JSON alone is heard for about this long
AUDIO_RATE = 48000


def read_audio(ffmpeg, path, rate=AUDIO_RATE):
    """(mono samples as array('f') at `rate`, rate) of any audio or video file, decoded by ffmpeg."""
    done = subprocess.run([ffmpeg, "-v", "error", "-i", str(path), "-vn", "-ac", "1", "-ar", str(rate),
                           "-f", "f32le", "-"], capture_output=True, check=True)
    samples = array.array("f")
    samples.frombytes(done.stdout[:len(done.stdout) // 4 * 4])
    if sys.byteorder == "big":
        samples.byteswap()
    return samples, rate


def clicks(audio, cuts, *, ratio=CLICK_RATIO, minimum=CLICK_MIN, near=CLICK_NEAR, window=CLICK_WINDOW):
    """Seconds of the clicks at cuts: for each cut, the biggest sample-to-sample jump within `near` of it that is more
    than `ratio` times the median jump over `window` either side, over `minimum`, and clearly over the biggest jump
    beside it (a cut inside a spoken word lands on the voice's own pulses). `audio` is (samples, rate)."""
    samples, rate = audio
    found = []
    for cut in cuts:
        centre = round(cut * rate)
        low, high = max(0, centre - round(window * rate)), min(len(samples) - 1, centre + round(window * rate))
        if high - low < 4:
            continue
        jumps = [abs(samples[k + 1] - samples[k]) for k in range(low, high)]
        local = sorted(jumps)[len(jumps) // 2]
        reach = max(1, round(near * rate))
        worst = max((jumps[k - low] for k in range(max(low, centre - reach), min(high, centre + reach + 1))),
                    default=0.0)
        apart = 3 * reach  # a click rings a little in the compressed audio
        beside = max((jump for k, jump in enumerate(jumps, low) if abs(k - centre) > apart), default=0.0)
        if worst > minimum and worst > ratio * local and worst > CLICK_OVER_VOICE * beside:
            found.append(round(cut, 3))
    return found


def clock(seconds):
    return f"{int(seconds // 60)}:{seconds % 60:04.1f}"


def click_problem(times):
    return (f"{len(times)} click{'s' if len(times) != 1 else ''} in the audio at picture cuts: "
            + ", ".join(clock(t) for t in times))


def timing(episode):
    """The audio timing record (as remotion_render.mix_episode_audio writes it) estimated from an episode JSON: picture
    cuts on the frame clock, speech from the word times (or the narrated part of a scene without them) and soundbite
    scenes, the effect cues the mix would place, and where the end card starts."""
    import sound

    scenes = episode.get("scenes", [])
    fps = episode.get("fps", 24)
    starts, elapsed = [0], 0.0
    for scene in scenes:
        elapsed += float(scene.get("duration", 0))
        starts.append(round(elapsed * fps))
    clocks = [s / fps for s in starts]
    lengths = [b - a for a, b in zip(clocks, clocks[1:])]
    speech = []
    for i, scene in enumerate(scenes):
        start, length = clocks[i], lengths[i]
        if is_soundbite(scene):
            speech.append((start, start + length))
        elif scene.get("words"):
            lead = float(scene.get("voice_lead") or 0)
            speech.extend((max(0.0, start - lead + a), max(0.0, start - lead + b)) for a, b, _ in scene["words"])
        elif str(scene.get("narration") or "").strip():
            speech.append((start, start + max(0.0, length - float(scene.get("hold") or 0))))
    effects = []
    if sound.enabled() and scenes:
        import name_reveals

        for i, cues in enumerate(sound.cue_sequence(scenes, lengths, sound.is_documentary(episode))):
            if is_soundbite(scenes[i]):
                continue
            hits = [t for t, _ in name_reveals.hits(scenes[i]) if t < lengths[i]]
            effects.extend([clocks[i] + t, EFFECT_SECONDS] for t in sorted({t for t, _ in cues} | set(hits)))
    last = scenes[-1] if scenes else {}
    ending = clocks[-2] if scenes and (last.get("card") or last.get("id") == "end") else clocks[-1]
    return {"fps": fps, "duration": clocks[-1], "cuts": clocks[1:-1], "speech": sorted(speech), "effects": effects,
            "ending": ending}


MAP_MIN_LUMA = 95.0    # mean luma (0-255) a map frame keeps at least; wave 3 D3 (the IC-814 openers sat near 80)
MAP_SAMPLES = (0.1, 0.5, 0.9)


def map_windows(episode):
    """[(scene id, start, length)] for every scene that shows a full-frame map or a map beside a picture."""
    fps = episode.get("fps", 24)
    out, elapsed = [], 0.0
    for scene in episode.get("scenes", []):
        length = round(float(scene.get("duration", 0)) * fps) / fps
        if "map" in scene or "map_beside" in scene:
            out.append((scene["id"], elapsed, length))
        elapsed += length
    return out


def frame_luma(ffmpeg, video, at):
    """The mean luma (YAVG) of the video's frame at `at` seconds, or None."""
    result = subprocess.run([ffmpeg, "-hide_banner", "-nostdin", "-ss", f"{at:.3f}", "-i", str(video), "-frames:v", "1",
                             "-vf", "scale=480:-2,signalstats,metadata=print", "-f", "null", "-"],
                            capture_output=True, text=True, check=False)
    found = re.findall(r"lavfi\.signalstats\.YAVG=([\d.]+)", result.stderr)
    return float(found[0]) if found else None


def map_brightness(episode, video, ffmpeg="ffmpeg", floor=MAP_MIN_LUMA):
    """(readings, warnings): each map scene's darkest sampled frame, and a warning for each under the floor."""
    readings, warnings = [], []
    for scene_id, start, length in map_windows(episode):
        values = [v for share in MAP_SAMPLES if (v := frame_luma(ffmpeg, video, start + length * share)) is not None]
        if not values:
            continue
        darkest = round(min(values), 1)
        readings.append({"scene": scene_id, "at": clock(start), "luma": darkest})
        if darkest < floor:
            warnings.append(f"{scene_id} at {clock(start)}: the map is dark (mean brightness {darkest:g} of 255, aim for "
                            f"{floor:g} or more); use a lighter base or style, or check the render")
    return readings, warnings


def record_of(data):
    """A timing record from either an audio.json record (as is) or an episode JSON (estimated)."""
    return data if "cuts" in data and "scenes" not in data else timing(data)


def voice_windows(ffmpeg, path, noise="-40dB", length=0.25):
    """[(start, end)] where an isolated voice track (voice, soundbites) is not silent."""
    done = subprocess.run([ffmpeg, "-hide_banner", "-i", str(path), "-af", f"silencedetect=noise={noise}:d={length}",
                           "-f", "null", "-"], capture_output=True, text=True, check=True)
    durations = re.findall(r"time=(\d+):(\d+):([\d.]+)", done.stderr)
    h, m, sec = durations[-1] if durations else (0, 0, 0)
    end = int(h) * 3600 + int(m) * 60 + float(sec)
    windows, cursor = [], 0.0
    for edge, value in re.findall(r"silence_(start|end): ([-.\d]+)", done.stderr):
        if edge == "start":
            if float(value) > cursor:
                windows.append((cursor, float(value)))
            cursor = None
        else:
            cursor = float(value)
    if cursor is not None and cursor < end:
        windows.append((cursor, end))
    return windows


def silences(record, heard=(), longest=SILENCE_MAX):
    """[(start, end)] longer than `longest` seconds before the end card with no speech, soundbite or effect. `heard`
    adds windows found in audio (voice_windows)."""
    sounds = sorted([(a, b) for a, b in record.get("speech", [])] + [(t, t + d) for t, d in record.get("effects", [])]
                    + list(heard))
    ending = record.get("ending", record.get("duration", 0.0))
    found, cursor = [], 0.0
    for a, b in sounds:
        if a - cursor > longest and cursor < ending:
            found.append((round(cursor, 2), round(min(a, ending), 2)))
        cursor = max(cursor, b)
    if ending - cursor > longest:
        found.append((round(cursor, 2), round(ending, 2)))
    return [(a, b) for a, b in found if b - a > longest]


def silence_warnings(record, heard=()):
    return [f"no narration, soundbite or sound effect from {clock(a)} to {clock(b)} ({b - a:.1f} s)"
            for a, b in silences(record, heard)]


# --- The contact sheet ---------------------------------------------------------------------------------------------

def sheet(episode, out, *, base=None):
    """Render the contact sheet for an episode: <out>.sheet-N.png pages and <out>.sheet.json. Returns the sheet record
    {"pages", "tiles", "problems"}: problems are text found outside the safe area. `base` is the folder the episode's
    pictures are named from (the folder of its file)."""
    import clips
    import commons
    import remotion_render

    prepared = copy.deepcopy(episode)
    remotion_render.prepare(prepared)
    out = Path(out).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    folder = Path(base).resolve() if base else out.parent
    # Topic photos start in the shared cache. Stage them in a scratch episode folder, preserving any other
    # relative images from the source episode.
    with tempfile.TemporaryDirectory(prefix="topic-sheet-") as scratch:
        if any(commons.photos(scene) or clips.scene_clip(scene) for scene in prepared["scenes"]):
            scratch = Path(scratch)
            for scene in prepared["scenes"]:
                for picture in (scene.get("setpiece"), (scene.get("setting") or {}).get("image")):
                    if not picture:
                        continue
                    src = Path(picture["src"])
                    source = folder / src
                    target = scratch / src
                    if not src.is_absolute() and ".." not in src.parts and source.is_file() and not target.exists():
                        target.parent.mkdir(parents=True, exist_ok=True)
                        target.symlink_to(source)
            commons.stage_images(prepared, scratch, source=folder)
            clips.stage(prepared, scratch, source=folder)
            folder = scratch
        with tempfile.NamedTemporaryFile("w", suffix=".episode.json", dir=folder, delete=False, encoding="utf-8") as file:
            json.dump(prepared, file, ensure_ascii=False)
            path = Path(file.name)
        try:
            result = subprocess.run(["node", "--import", "tsx", "render.ts", "sheet", str(path), str(out)], cwd=ANIMATOR,
                                    capture_output=True, text=True)
        finally:
            path.unlink(missing_ok=True)
    record = out.with_name(out.name + ".sheet.json")
    if result.returncode != 0 or not record.is_file():
        raise RuntimeError(f"The contact sheet did not render: {(result.stderr or result.stdout).strip()[-800:]}")
    return json.loads(record.read_text(encoding="utf-8"))


def compiled(path):
    """(episode, problems) for a topic file (compiled with staging) or a staged episode file."""
    import compile_topic

    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if data.get("version") != 2:
        return data, []
    found, topic = compile_topic.schema_check(data)
    if found:
        return None, found
    episode, _ = compile_topic.compile_topic(topic, folder=Path(path).parent)
    return episode, []


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    checking = commands.add_parser("check", help="run the pacing and variety rules on a topic or episode file")
    checking.add_argument("file", type=Path)
    sheeting = commands.add_parser("sheet", help="render the contact sheet and measure text against the safe area")
    sheeting.add_argument("file", type=Path)
    sheeting.add_argument("out", type=Path, help="output prefix: writes <out>.sheet-1.png ... and <out>.sheet.json")
    clicking = commands.add_parser("clicks", help="find clicks at picture cuts in a rendered episode's audio")
    clicking.add_argument("file", type=Path, help="the rendered episode JSON or its <video>.audio.json")
    clicking.add_argument("audio", type=Path, help="the mixed audio or the rendered video")
    silent = commands.add_parser("silence", help="find spans of dead air (no voice, soundbite or effect)")
    silent.add_argument("file", type=Path, help="the rendered episode JSON or its <video>.audio.json")
    silent.add_argument("audio", type=Path, nargs="?", help="an isolated voice track (optional)")
    lighting = commands.add_parser("maps", help="measure how bright each map scene is in a rendered video")
    lighting.add_argument("file", type=Path, help="the rendered episode JSON")
    lighting.add_argument("video", type=Path, help="the rendered video")
    parser.add_argument("--ffmpeg", default="ffmpeg")
    args = parser.parse_args(argv)
    if args.command == "maps":
        try:
            readings, warnings = map_brightness(json.loads(args.file.read_text(encoding="utf-8")), args.video,
                                                args.ffmpeg)
        except (OSError, UnicodeDecodeError, json.JSONDecodeError, ValueError, KeyError) as error:
            print(json.dumps({"problems": [f"Cannot check {args.file}: {error}"]}, indent=2))
            return 1
        print(json.dumps({"maps": readings, "warnings": warnings}, indent=2, ensure_ascii=False))
        return 0
    if args.command in ("clicks", "silence"):
        try:
            record = record_of(json.loads(args.file.read_text(encoding="utf-8")))
            if args.command == "clicks":
                times = clicks(read_audio(args.ffmpeg, args.audio), record["cuts"])
                print(json.dumps({"cuts": len(record["cuts"]), "clicks": times,
                                  "problems": [click_problem(times)] if times else []}, indent=2))
                return 1 if times else 0
            heard = voice_windows(args.ffmpeg, args.audio) if args.audio else ()
            print(json.dumps({"warnings": silence_warnings(record, heard)}, indent=2, ensure_ascii=False))
            return 0
        except (OSError, UnicodeDecodeError, json.JSONDecodeError, ValueError, KeyError,
                subprocess.CalledProcessError) as error:
            print(json.dumps({"problems": [f"Cannot check {args.file}: {error}"]}, indent=2))
            return 1
    try:
        episode, found = compiled(args.file)
    except (OSError, UnicodeDecodeError, json.JSONDecodeError, ValueError) as error:
        episode, found = None, [f"Cannot read {args.file}: {error}"]
    if episode is not None:
        found = gate(episode)
    if args.command == "sheet" and episode is not None:
        record = sheet(episode, args.out, base=args.file.parent)
        found += record["problems"]
        for page in record["pages"]:
            print(page, file=sys.stderr)
    report = {"problems": found}
    if episode is not None:
        report["shots"] = shot_summary(episode)
        if is_documentary(episode):
            report["documentary_pace"], report["warnings"], _ = documentary_pace(episode)
        quiet = silence_warnings(timing(episode)) + sound_report(episode)[1]
        if quiet:
            report["warnings"] = report.get("warnings", []) + quiet
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
