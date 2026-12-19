"""Compile a topic file (version 2) into a staged episode (version 1), with code only.

A topic says what is said and what is shown, chapter by chapter and beat by beat (tools/animator/src/spec/topic.ts):

    {"version": 2, "meta": {"id", "title", "publish_at", "youtube": {...}}, "theme": "myth-dark", "cast": {...},
     "chapters": [{"id": "open", "role": "cold_open", "beats": [
         {"id": "b1", "say": "23rd August 2023. A control room in Bengaluru.",
          "show": {"type": "story", "place": "lab", "subject": "engineer", "shot": "medium"},
          "over": [{"type": "stamp", "date": "23 August 2023", "place": "Bengaluru", "at_word": "2023"}]}]}, ...]}

A page show takes a source citation, an excerpt (about 300 characters are shown, in large type) and an exact highlight. Keep the marked
sentence and its neighbours where they fit, with ellipses at cuts. Books use bounded justification. Articles
and scans are left-aligned. The page can add an inset photo or sit over a dimmed photo or clip.
See ../../JSON_QUEUE_HANDOFF.md for the topic fields.
For a documentary, aim for 1.9 s shots: roughly 35% presenter, 35% footage, 15% highlighted book pages and 10%
annotated photos, with a human face in around 85% of frames. Every shot either moves (clip), points (marks),
proves (page/quote/wiki/headline) or is the host. Cut to fresh pictures in `shows` around 2 s. Keep full-screen
titles to one per chapter and 5% of runtime. Put keywords over footage or marked photos.
Use period headlines for historical scenes. A later headline can set `retrospective: true` to label it on screen.
On a host show, `beside: {file or search, name, at_word}` slides in a credited portrait. A beat overlay with
`type: "stamp"`, `style: "chip"`, `date` and `at_word` types the date in the top left of that host shot.

The compiler checks the topic, stages its pictures, adds chapter and end cards, then writes episode.json.
Authored shows share a narration group. The staging and pacing passes also cut long story shots and reframe cards. Times are estimated from word counts here; preview.py narrates, fits every
scene to the voice and moves each overlay onto its word (remotion_render.fit_overlays). No model is called.

For a courtesy clip, use show {type: "clip", youtube: "<11-character ID>", start: <seconds>} or
youtube_search. Without start, the clip starts inside the first clean shot found by sampling the video. duration defaults to the planned shot length, with a 6-second limit per use and 20 seconds per
video. courtesy overrides the channel name. For courtesy photos,
use wikipedia_file with an exact English Wikipedia File: title or url with a courtesy credit. These photo sources
also work in board photos and cutouts. Courtesy sources appear on screen and in the YouTube description.

In a documentary, photos sit in the media frame by default (photo style "framed"; documentary/MediaFrame.tsx): a
rounded 16:9 frame over a blurred backdrop, with the keyword or heading above it and the caption and credit below. Set
style "full-bleed" for wide atmosphere shots (crowds, a city, a parliament); the quality gate warns when more than 1
photo shot in 4 is full-bleed. Footage plays full screen (clip frame "full-bleed"), as Dhruv Rathee shows it: an
old-film vignette over the archival grade and one small "COURTESY:" line in the top-right corner, with no caption
box. A clip's caption still helps the footage search. Set frame "film" to put a clip in the media frame instead.

A topic file is also a queue job: episode_job.py checks it, preview.py --job compiles and renders it, and the
render writes the YouTube copy with the chapter list from the real chapter start times (<video>.youtube.json).

    python3 compile_topic.py check <topic.json>               print {"problems": [...], "notes": [...]}, exit 1 if any
    python3 compile_topic.py compile <topic.json> <episode.json>   write the staged episode and print the notes
"""

import argparse
from collections import Counter, defaultdict
import copy
from dataclasses import asdict
import difflib
import json
from math import ceil
import re
import subprocess
import sys
import tempfile
import shutil
from pathlib import Path

import commons
import coverage
import doc_effects
import facts
import images
import clips
import footage_check
import photo_marks
import wikipedia
import page_card
import capture_page
import explainer_cards as cards
import activities
import shot_pacing
import sound
import soundbites
import narration
import episode_packaging
import repo_paths

ANIMATOR = Path(__file__).resolve().parents[1] / "animator"
# The narration's measured pace (narration.DEFAULTS, overridable in .env; pace_calibration.py measures it).
WORDS_PER_SECOND = narration.settings()["NARRATION_WPM"] / 60
SENTENCE_PAUSE = narration.settings()["NARRATION_SENTENCE_PAUSE"]
DEFAULT_HOLD = 0.25          # silence after a line (wave 3 B2: at most 0.25 s)
CHAPTER_END_HOLD = 0.75      # after a chapter's last line, before its card (plan 3: 0.7 to 0.8 s)
CHAPTER_CARD = 1.2           # seconds a chapter card holds (wave 3 B2; the next line starts 0.3 s before it ends)
NUMBER_LEAD = 0.3            # a full-frame number starts this far into its beat
NUMBER_SCENE = 5.5           # the shortest beat a full-frame number gets
OVERLAY_LENGTH = {"stamp": 4.5, "number": 5.0, "person": 5.0, "verdict": 2.5}
VERDICT_MIN = 1.5  # seconds a verdict stamp stays on screen, inside its own shot
SILHOUETTE_RISE = 0.7        # seconds a silhouette takes to rise (Silhouette.tsx)
READ_HOLD = 1.2              # seconds a card's text stays fully on screen to be read (check.ts READ_HOLD)
QUOTE_LEAD = 0.5             # a quote nobody reads appears this far into its scene
# The travelling cursor of a timeline (documentary/Timeline.tsx): seconds to move between events, to read one, to
# go back to the focus event, and to zoom into a story shot at the end.
TRAVEL, EVENT_READ, RETURN_WAIT, HAND_OFF = 0.9, 1.6, 1.2, 1.1
EVENT_GAP = 1.3              # events nobody times share the line at least this far apart
FULL_FRAME = ("map", "quote", "chronology", "host", *cards.FULL_FRAME)
SERIES_CARD = 1.5            # the series card holds at least this long (longer while the series line is spoken)
SERIES_TAIL = 0.3            # ... and this long after its line
LEGACY_END_HOLD = 0.8        # the pause after the legacy chapter's last line, before the end (wave 3 B2: final blow)
END_CARD = 5.0               # a silent end card (no closing question): the mark, the series, SUBSCRIBE
END_PRESS = 2.2              # ... and when its SUBSCRIBE button is pressed
YOUTUBE_CHAPTER_MIN = 10     # YouTube ignores a chapter list with a chapter shorter than this, or fewer than three
SLOTS = {1: ["center"], 2: ["center-left", "center-right"], 3: ["left", "center", "right"],
         4: ["left", "center-left", "center-right", "right"]}
TIME_OF_MOOD = {"day": "day", "dawn": "dawn", "dusk": "dusk", "night": "night", "cosmic": "night", "sacred": "day",
                "dread": "night"}
# Plain words for places the library has under another name. The first word that matches picks the place.
PLACE_WORDS = (
    ("lab", r"control|mission|lab|laborator|office|computer|isro|nasa|research|hospital"),
    ("classroom", r"school|class|lecture|university|college"),
    ("space", r"space|orbit|moon|lunar|planet|stars?|galaxy|rocket"),
    ("city", r"city|street|capital|parliament|downtown|metro|station"),
    ("village", r"village|hamlet|farm"),
    ("home", r"home|house|living|apartment|kitchen"),
    ("market", r"market|bazaar|shop"),
    ("hindu-temple", r"temple|mandir|shrine"),
    ("indian-palace", r"palace|court|durbar|fort"),
    ("battlefield", r"battle|war|army|front|border|ceasefire"),
    ("workshop", r"workshop|factory|forge|plant"),
    ("riverbank", r"river|ganga|ghat"),
    ("mountains", r"mountain|himalaya|valley|hill|kashmir"),
    ("desert", r"desert|dune|thar"),
    ("sandy-shore", r"coast|beach|shore|launch|sriharikota"),
    ("sea", r"sea|ocean|bay"),
    ("forest", r"forest|jungle|woods"),
    ("sky", r"sky|cloud|air"),
)
NUMBER_TEXT = re.compile(r"^([^\d\s.,]{1,3})?\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?\s?([^\d\s][^\d]{0,15})?$")


# --- Checking ------------------------------------------------------------------------------------------------------

def schema_check(topic):
    """(problems, topic with its defaults filled in) from the topic schema (tools/animator render.ts topic-check).
    The topic is None when there are problems."""
    with tempfile.TemporaryDirectory(prefix="topic-check-") as folder:
        path = Path(folder) / "topic.json"
        path.write_text(json.dumps(topic, ensure_ascii=False), encoding="utf-8")
        result = subprocess.run(["node", "--import", "tsx", "render.ts", "topic-check", str(path)], cwd=ANIMATOR,
                                capture_output=True, text=True)
    try:
        answer = json.loads(result.stdout or result.stderr)
        return list(answer["problems"]), answer.get("topic")
    except (json.JSONDecodeError, KeyError, TypeError):
        return [f"The animator could not check the topic: {(result.stderr or result.stdout).strip()[:500]}"], None


def drawing_problems(episode):
    """Problems the animator finds in a compiled episode, after graphics and icons are built as the render builds them."""
    import remotion_render

    prepared = copy.deepcopy(episode)
    found = remotion_render.prepare(prepared)
    with tempfile.TemporaryDirectory(prefix="topic-episode-") as folder:
        path = Path(folder) / "episode.json"
        path.write_text(json.dumps(prepared, ensure_ascii=False), encoding="utf-8")
        found += remotion_render.problems(path)
    return found


def check(topic, *, folder=None, quick=False):
    """(problems, notes): problems stop the job; notes say what the compiler chose for the writer to look at. The
    same check the job queue runs (episode_job.py): schema, YouTube copy, then the compiled episode's drawing, and a
    full documentary needs its graphics (the queue only notes those). With quick, every media-free problem at once
    (episode_job.topic_report)."""
    import episode_job

    return episode_job.topic_problems(topic, folder=folder, quick=quick, graphics=True)


def check_report(topic, *, folder=None, quick=False):
    """check's problems and notes with the per-beat timing table: {"problems", "notes", "timing"}."""
    import episode_job

    return episode_job.topic_report(topic, folder=folder, quick=quick, graphics=True)


def event_dates(text, *, latest=False):
    """Read full dates and year ranges from date chips and ledger values."""
    year_text = r"-?\d{4}(?:\s*[-–—]\s*\d{2,4}|\s+(?:BCE?|CE|AD))?"
    for item in facts.number_occurrences(str(text)):
        value, unit = item.number.value, item.number.unit
        if unit == "date" and len(value) == 3 and value[0] is not None:
            year, month, day = value
            yield int(year), month or (12 if latest else 1), day or (31 if latest else 1)
        elif unit in ("", "era") and re.fullmatch(year_text, item.text, re.I):
            years = value if isinstance(value, tuple) else (value,)
            for year in years:
                yield int(year), (12 if latest else 1), (31 if latest else 1)


def headline_date_warnings(topic):
    """Flag headlines published more than five years after the topic's events."""
    headlines, dates = [], []
    for chapter in topic["chapters"]:
        dates.extend(event_dates((chapter.get("stamp") or {}).get("date", ""), latest=True))
        for beat in chapter["beats"]:
            for over in beat.get("over", []):
                if over["type"] == "stamp" and over.get("date"):
                    dates.extend(event_dates(over["date"], latest=True))
            for show in beat.get("shows") or [beat.get("show") or {}]:
                if show.get("type") == "headline":
                    headlines.append((beat["id"], show))
    if not headlines:
        return []
    # A citation for the headline's publication date cannot also extend the event timeline.
    publication_dates = {(show["url"], when) for _, show in headlines
                         for when in event_dates(show["date"], latest=True)}
    for fact in topic.get("facts", []):
        dates.extend(when for when in event_dates(fact["value"], latest=True)
                     if (fact["source"], when) not in publication_dates)
    if not dates:
        return []
    year, month, day = max(dates)
    cutoff = year + 5, month, day
    return [f"beat {beat}: headline date {show['date']} is more than five years after the latest topic event "
            f"({year}); use a period headline or set retrospective: true"
            for beat, show in headlines if not show.get("retrospective")
            and any(when > cutoff for when in event_dates(show["date"]))]


# --- Small pieces --------------------------------------------------------------------------------------------------

def words(text):
    return len(str(text or "").split())


def sentences(text):
    return [s for s in re.split(r"(?<=[.!?])\s+(?=\S)", str(text or "").strip()) if s]


def speech_seconds(text):
    """Seconds the narrator needs for a line, with the pauses between its sentences."""
    return words(text) / WORDS_PER_SECOND + SENTENCE_PAUSE * max(0, len(sentences(text)) - 1)


def token(word):
    return re.sub(r"^[^\w]+|[^\w]+$", "", str(word).casefold())


def word_time(text, wanted):
    """Estimated seconds into a line at which the voice says `wanted`, or None if the line does not say it."""
    elapsed = 0.0
    for sentence in sentences(text):
        for index, word in enumerate(sentence.split()):
            if token(word) == token(wanted):
                return round(elapsed + index / WORDS_PER_SECOND, 2)
        elapsed += words(sentence) / WORDS_PER_SECOND + SENTENCE_PAUSE
    return None


def number_parts(show):
    """The episode's number reveal fields from a topic number: "2.1 km" becomes value 2.1, decimals 1, unit km."""
    value = show["value"]
    out = {key: show[key] for key in ("unit", "prefix", "decimals", "label", "of", "style") if key in show}
    if isinstance(value, str):
        match = NUMBER_TEXT.match(value.strip())
        if not match:
            raise ValueError(f"cannot read the figure {value!r}")
        prefix, whole, fraction, unit = match.groups()
        out["value"] = float(f"{whole.replace(',', '')}.{fraction or 0}")
        if out["value"].is_integer():
            out["value"] = int(out["value"])
        out.setdefault("decimals", len(fraction or ""))
        if prefix:
            out.setdefault("prefix", prefix)
        if unit and unit.strip():
            out.setdefault("unit", unit.strip())
    else:
        out["value"] = value
    return out


def library_place(wanted, places):
    """(library place, note or None) for a place written in plain words."""
    if not wanted:
        return None, None
    key = re.sub(r"[^a-z0-9]+", "-", wanted.casefold()).strip("-")
    if key in places:
        return key, None
    for place, pattern in PLACE_WORDS:
        if place in places and re.search(rf"\b(?:{pattern})", wanted.casefold()):
            return place, f"no place {wanted!r}; showing {place}"
    close = difflib.get_close_matches(key, sorted(places), n=1, cutoff=0.72)
    if close:
        return close[0], f"no place {wanted!r}; showing {close[0]}"
    return "plain", f"no place {wanted!r} and none close to it; showing a plain backdrop"


def spoken_place(line, places, tradition="", held=None):
    """A place the line's words name ("on the shore"), as the director's narrated-places pass reads it. A held place
    that already shows it ("the mountain" on a snowy mountain path) stays."""
    import director

    named = director.narrated_place(line, tradition)
    if named and held in named[0]:
        return held
    if named and named[1] in places:
        return named[1]
    for place, pattern in PLACE_WORDS:
        if place in places and re.search(rf"\b(?:{pattern})\w*\b", line, re.I):
            return place
    return None


# --- Beats into scenes ---------------------------------------------------------------------------------------------

def story_scene(beat, show, cast, catalog, held, tradition, notes):
    """A staged scene for a story beat: the place, the people placed by slot, the framing and a slow push."""
    import mood as mood_grades
    import shotlist

    places = catalog["settings"]
    where = f"beat {beat['id']}"
    place, note = library_place(show.get("place"), places)
    if note:
        notes.append(f"{where}: {note}")
    if not place:
        place = spoken_place(beat["say"], places, tradition, held) or held or "plain"
    setting = {"id": place}
    if show.get("room"):
        if show["room"] in catalog.get("rooms", {}):
            setting["room"] = show["room"]
        else:
            notes.append(f"{where}: no room {show['room']!r}; showing {place} without one")
    if show.get("mood"):
        setting["mood"] = show["mood"]
        setting["time"] = mood_grades.TIME_OF_MOOD[show["mood"]]
    if show.get("time"):
        setting["time"] = show["time"]
    who = list(dict.fromkeys([name for name in [show.get("subject"), *(show.get("cast") or [])] if name]))
    slots = SLOTS[min(len(who), 4)] if who else []
    actors = []
    for name, slot in zip(who, slots):
        actor = {"id": name, "at": slot, "facing": "right" if slot in ("left", "center-left") else
                 "left" if slot in ("right", "center-right") else "right"}
        if name == who[0] and show.get("pose"):
            if show["pose"] in catalog["poses"]:
                actor["pose"] = show["pose"]
            else:
                notes.append(f"{where}: no pose {show['pose']!r}; {name} stands")
        actors.append(actor)
    timeline = []
    gesture = show.get("gesture")
    if gesture and who:
        if gesture not in shotlist.GESTURES:
            notes.append(f"{where}: no gesture {gesture!r}; gestures: {', '.join(shotlist.GESTURES)}")
        elif gesture in shotlist.NEEDS_TARGET:
            if len(who) > 1:
                timeline.append({"t": 0.6, "do": gesture, "who": who[0], "target": who[1]})
            else:
                notes.append(f"{where}: {gesture} needs someone to face; left out")
        else:
            timeline.append({"t": 0.6, "do": gesture, "who": who[0]})
    shot = show.get("shot") or ("medium" if who else "wide")
    camera = {"t": 0, "shot": shot, "push": show.get("push", 0.06)}
    if who and shot in ("medium", "close"):
        camera["on"] = who[0]
    scene = {"id": beat["id"], "narration": beat["say"], "setting": setting, "actors": actors, "props": [],
             "timeline": timeline, "camera": [camera],
             "sequence": {"id": beat["id"], "purpose": beat["say"][:160], "cast": who}}
    if who or show.get("shot"):
        frame = {"extreme-wide": "wide", "establishing": "wide"}.get(shot, shot)
        hint = {"type": "character" if who else "place", "frame": frame}
        if who:
            hint["subject"] = who[0]
        scene["shots"] = [hint]  # the sentence-shot pass keeps the beat's own subject and framing for its first shot
    return scene


PICTURE_KEYS = ("file", "wikipedia_file", "url", "courtesy", "search", "_photo")


def map_scene(beat, show, previous, notes, resolved=None, folder=None, finder=None):
    """A full-frame region map (documentary/RegionMap.tsx), written in the compact form maps.build expands in
    remotion_render.prepare. Elements with an `at_word` start where the word is estimated to fall, and move onto the
    spoken word once the voice is recorded. `previous` is the last map's view, for zoom_from "previous"."""
    import maps

    where = f"beat {beat['id']}"
    spec = {"view": show.get("view", "world")}
    zoom = show.get("zoom_from")
    if zoom == "previous":
        if previous is None:
            notes.append(f"{where}: zoom_from previous, but no map comes before it; the map opens on its view")
        else:
            spec["zoom_from"] = previous
    elif zoom:
        spec["zoom_from"] = zoom

    def timed(entry):
        out = {key: value for key, value in entry.items() if key not in ("at", "at_word")}
        if entry.get("at_word"):
            out["at_word"] = entry["at_word"]
            found = word_time(beat["say"], entry["at_word"])
            if found is not None:
                out["start"] = round(max(0.0, found - 0.1), 2)
        elif entry.get("at") is not None:
            out["start"] = entry["at"]
        return out

    def region(entry):
        out = timed({"name": entry} if isinstance(entry, str) else entry)
        if out.get("changes_hands") is not None:
            out["changes_hands"] = timed(out["changes_hands"])
        if flag := out.get("flag"):
            # docs/plan-effects-and-script.md step 2: the country's flag fills its shape as it shades
            doc_effects.check_flag_region(beat["id"], out["name"])
            title = f"File:Flag of {out['name']}.svg" if flag is True else flag
            out["flag"] = doc_effects.photo_record(resolve_photo(beat, title, "regions.flag", finder.files if finder
                                                                 else resolved if resolved is not None else {}))
            doc_effects.check_flag_licence(beat["id"], out["flag"])
        return out

    def face(index, entry):
        out = timed({key: value for key, value in entry.items() if key not in PICTURE_KEYS})
        out["photo"] = doc_effects.photo_record(resolve_picture(beat, entry, f"faces[{index}]", finder))
        return out

    spec["regions"] = [region(entry) for entry in show.get("regions") or []]
    spec["faces"] = [face(index, entry) for index, entry in enumerate(show.get("faces") or [])]
    if show.get("bubble"):
        spec["bubble"] = timed(show["bubble"])
    spec["fronts"] = [timed(entry) for entry in show.get("fronts") or []]
    if show.get("place_label"):
        spec["place_label"] = show["place_label"]
    spec["pins"] = [timed(entry) for entry in show.get("pins") or []]
    spec["routes"] = [timed(entry) for entry in show.get("routes") or []]
    spec["lines"] = [timed(entry) for entry in show.get("lines") or []]
    if show.get("heading"):
        spec["heading"] = show["heading"]
    spec = {key: value for key, value in spec.items() if value not in ([], None, "")}
    if "base" in show:
        spec["base"] = show["base"]
    try:
        built = maps.build(spec)
    except maps.MapError as error:
        raise ValueError(f"{where}: map: {error}") from None
    if show.get("style"):
        spec["style"] = show["style"]
    scene = {"id": beat["id"], "narration": beat["say"], "setting": {"id": "plain"}, "actors": [], "props": [],
             "timeline": [], "camera": [{"t": 0, "shot": "wide"}], "map": spec,
             "map_seconds": round(maps.last_moment(built), 2)}
    if beside := show.get("beside"):
        scene["map_beside"] = map_beside(beat, beside, resolved if resolved is not None else {}, folder or Path.cwd())
    return scene


def map_beside(beat, beside, resolved, folder):
    """The photo or clip on the panel beside a map. A YouTube clip is filled in later by prepare_youtube_scenes."""
    record = {key: beside[key] for key in ("caption",) if key in beside}
    if beside.get("at_word"):
        found = word_time(beat["say"], beside["at_word"])
        if found is None:
            raise ValueError(f"beat {beat['id']}: the map does not speak beside cue {beside['at_word']!r}")
        record["start"] = round(max(0.0, found - 0.1), 2)
    else:
        record["start"] = beside.get("at", 0)
    if clip := beside.get("clip"):
        youtube = "youtube" in clip or "youtube_search" in clip
        record["clip"] = clip_look(clip) if youtube else resolve_clip(beat, clip, folder, "beside.clip.")
        record["clip"].pop("frame", None)
    else:
        record["photo"] = beside.get("_photo") or resolve_photo(beat, beside["file"], "beside.file", resolved)
    return record


def document_scene(beat, show):
    """A full-frame paper (documentary/Document.tsx): it slides in, the highlighted line is marked as the voice says
    `at_word` (or at `at` seconds), and the stamp lands after it."""
    document = {key: show[key] for key in ("kind", "title", "meta", "lines", "highlight", "stamp") if show.get(key)
                is not None}
    document["start"] = cards.DOCUMENT_LEAD
    if show.get("highlight") is not None:
        found = word_time(beat["say"], show["at_word"]) if show.get("at_word") else None
        at = found - 0.1 if found is not None else show.get("at")
        if at is not None:
            document["highlight_at"] = round(max(at, document["start"] + cards.PAPER_IN), 2)
        if show.get("at_word"):
            document["at_word"] = show["at_word"]
    return plain_scene(beat, document=document)


def compare_scene(beat, show):
    """Two sides with matching facts (documentary/Compare.tsx). A side's lone `text` becomes the one row."""
    sides = {}
    for key in ("left", "right"):
        side = show[key]
        sides[key] = {name: side[name] for name in ("title", "sub", "emblem") if side.get(name)}
    rows = show.get("rows") or [{"left": show["left"]["text"], "right": show["right"]["text"]}]
    starts = cards.spread(rows, speech_seconds(beat["say"]), cards.COMPARE_LEAD + cards.TITLES_IN, cards.ROW_GAP,
                          lambda word: word_time(beat["say"], word))
    out = []
    for row, start in zip(rows, starts):
        item = {key: row[key] for key in ("label", "left", "right") if row.get(key)}
        item["start"] = start
        if row.get("at_word"):
            item["at_word"] = row["at_word"]
        out.append(item)
    compare = {**sides, "rows": out, "start": cards.COMPARE_LEAD}
    if show.get("heading"):
        compare["heading"] = show["heading"]
    return plain_scene(beat, compare=compare)


def process_scene(beat, show):
    """Steps with arrows (documentary/Process.tsx). Steps are numbered s1, s2 ... unless they carry an `id`; edges may
    name steps by id or by number from 1."""
    steps = [step if isinstance(step, dict) else {"text": step} for step in show["steps"]]
    ids = [step.get("id") or f"s{index + 1}" for index, step in enumerate(steps)]
    starts = cards.spread(steps, speech_seconds(beat["say"]), 0.4, cards.STEP_GAP, lambda word: word_time(beat["say"], word))
    out = []
    for step, step_id, start in zip(steps, ids, starts):
        item = {"id": step_id, "text": step["text"], "start": start}
        for key in ("icon", "at_word"):
            if step.get(key):
                item[key] = step[key]
        out.append(item)
    process = {"steps": out, "layout": show.get("layout", "row")}
    if show.get("edges"):
        ref = lambda value: ids[value - 1] if isinstance(value, int) else value
        process["edges"] = [{"from": ref(edge["from"]), "to": ref(edge["to"]),
                             **({"label": edge["label"]} if edge.get("label") else {})} for edge in show["edges"]]
    if show.get("heading"):
        process["heading"] = show["heading"]
    return plain_scene(beat, process=process)


def explain_scene(beat, show):
    """An animated explanation (documentary/Explain.tsx): a drawn subject plays its steps in order, each on its word."""
    steps = [step if isinstance(step, dict) else {"step": step} for step in show["steps"]]
    starts = cards.spread(steps, speech_seconds(beat["say"]), cards.EXPLAIN_FIRST, cards.EXPLAIN_GAP,
                          lambda word: word_time(beat["say"], word))
    out = []
    for step, start in zip(steps, starts):
        item = {"step": step["step"], "start": start}
        for key in ("label", "at_word"):
            if step.get(key):
                item[key] = step[key]
        out.append(item)
    explain = {"subject": show["subject"], "steps": out}
    if show.get("heading"):
        explain["heading"] = show["heading"]
    return plain_scene(beat, explain=explain)


def cutaway_scene(beat, show):
    """A labelled cross-section drawn by code (documentary/Cutaway.tsx), each part labelled as the voice names it."""
    parts = [part if isinstance(part, dict) else {"part": part} for part in show["parts"]]
    reveal = show.get("reveal", "one-by-one")
    starts = cards.spread(parts, speech_seconds(beat["say"]), cards.first_part({"reveal": reveal}), cards.PART_GAP,
                          lambda word: word_time(beat["say"], word))
    out = []
    for part, start in zip(parts, starts):
        item = {"part": part["part"], "start": start}
        for key in ("label", "at_word"):
            if part.get(key):
                item[key] = part[key]
        out.append(item)
    cutaway = {"subject": show["subject"], "parts": out, "reveal": reveal}
    if show.get("heading"):
        cutaway["heading"] = show["heading"]
    return plain_scene(beat, cutaway=cutaway)


def data_scene(beat, show):
    kind = show["type"]
    key = cards.DATA_ITEMS[kind]
    items = [item if isinstance(item, dict) else {"text": item} for item in show[key]]
    if show.get("kind") == "rank":
        items.sort(key=lambda item: item["value"], reverse=True)
    starts = cards.spread(items, speech_seconds(beat["say"]), cards.DATA_LEAD, cards.DATA_GAP,
                          lambda word: word_time(beat["say"], word))
    card = {field: show[field] for field in ("heading", "kind", "unit", "source") if field in show}
    card[key] = [{**{field: value for field, value in item.items() if field != "at"}, "start": start}
                 for item, start in zip(items, starts)]
    return plain_scene(beat, **{kind: card})


def number_scene(beat, show, finder=None):
    number = {**number_parts(show), "layout": "full", "start": NUMBER_LEAD,
              "duration": round(max(OVERLAY_LENGTH["number"], speech_seconds(beat["say"])), 2)}
    if show.get("behind"):
        # docs/plan-effects-and-script.md step 2: the figure over a dimmed picture; left out, number_backdrops borrows one
        number["behind"] = {"photo": doc_effects.photo_record(resolve_picture(beat, show["behind"], "behind", finder))}
    return {"id": beat["id"], "narration": beat["say"], "setting": {"id": "plain"}, "actors": [], "props": [],
            "timeline": [], "camera": [{"t": 0, "shot": "wide"}], "number": number}


def plain_scene(beat, **picture):
    return {"id": beat["id"], "narration": beat["say"], "setting": {"id": "plain"}, "actors": [], "props": [],
            "timeline": [], "camera": [{"t": 0, "shot": "wide"}], **picture}


def resolve_photo(beat, file, field, resolved, crop=None):
    key = (file, crop) if crop is not None else file
    try:
        if key not in resolved:
            image, credit = commons.get(file)
            if crop is not None:
                image = commons.crop_photo(image, crop)
            resolved[key] = {"src": f"images/commons/{image.name}", **asdict(credit), "source": images.WIKIMEDIA}
        return resolved[key]
    except (OSError, ValueError) as error:
        raise ValueError(f"beat {beat['id']} show.{field} ({file}): {error}") from error


def show_photo(beat, show, resolved, prefix=""):
    if "_photo" in show:
        return show["_photo"]
    field = next(field for field in ("file", "wikipedia_file", "url") if field in show)
    value = show[field]
    crop = tuple(map(float, show["crop"])) if "crop" in show else None
    if field == "file":
        return resolve_photo(beat, value, prefix + field, resolved, crop)
    key = field, value, show.get("courtesy"), crop
    try:
        if key not in resolved:
            image, credit = commons.courtesy_photo(**{field: value}, courtesy=show.get("courtesy"))
            if crop is not None:
                image = commons.crop_photo(image, crop)
            resolved[key] = {"src": f"images/commons/{image.name}", **asdict(credit),
                             "source": "Wikipedia" if field == "wikipedia_file" else "Direct image",
                             "courtesy": show.get("courtesy") or credit.author}
        return resolved[key]
    except (OSError, ValueError) as error:
        raise ValueError(f"beat {beat['id']} show.{prefix}{field} ({value}): {error}") from error


def resolve_picture(beat, entry, field, finder):
    """One picture from a topic: `_photo` (searched earlier), a Commons file, a wikipedia_file, a url with courtesy, or
    a search the finder answers with an unused freely licensed picture."""
    if "_photo" in entry:
        return entry["_photo"]
    if query := entry.get("search"):
        choice = finder.pick(query)
        if choice is None:
            raise ValueError(f"beat {beat['id']} show.{field}.search ({query}): no unused freely licensed picture found")
        finder.use(choice)
        return choice[0]
    if "file" in entry:
        return resolve_photo(beat, entry["file"], f"{field}.file", finder.files)
    return show_photo(beat, entry, finder.files)


def host_scene(beat, show, resolved):
    host = {key: show[key] for key in ("framing", "gesture", "at_word") if key in show}
    if beside := show.get("beside"):
        start = word_time(beat["say"], beside["at_word"])
        if start is None:
            raise ValueError(f"beat {beat['id']}: the host shot does not speak portrait cue {beside['at_word']!r}")
        photo = beside.get("_photo") or resolve_photo(beat, beside["file"], "beside.file", resolved)
        host["beside"] = {"name": beside["name"], "at_word": beside["at_word"], "start": start, "photo": photo}
    if "framing" in host:
        return plain_scene(beat, host=host)
    # Left unwritten, the framing is chosen from the line's role once the shots are in order (plan_host_shots); until
    # then she stands at medium, which is also what a short or a story keeps.
    return {**plain_scene(beat, host={**host, "framing": "medium"}), AUTO_FRAMING: True}


def host_backdrop(beat, show, chapter, finder, found):
    """docs/plan-effects-and-script.md step 1: the blurred photo behind a host shot, its own or its chapter's, with its
    tone; None keeps the studio. A chapter's photo is found once for all its host shots (`found` keeps it by chapter)."""
    spec = doc_effects.backdrop_spec(show, chapter)
    if spec is None:
        return None
    shared = spec is chapter.get("backdrop")
    photo = found.get(chapter["id"]) if shared else None
    if photo is None:
        photo = doc_effects.photo_record(resolve_picture(beat, spec, "backdrop", finder))
        if shared:
            found[chapter["id"]] = photo
    return {"photo": photo, "tone": doc_effects.backdrop_tone(spec, chapter["role"])}


def title_scene(beat, show):
    title = {key: show[key] for key in ("text", "sub", "style", "colour", "at_word") if key in show}
    at = word_time(beat["say"], show["at_word"]) if "at_word" in show else show.get("at")
    title["start"] = at if at is not None else 0
    return plain_scene(beat, kinetic_title=title)


def photo_scene(beat, show, resolved):
    kind = show["type"]
    picture = {key: show[key] for key in ("heading", "at_word") if key in show}
    if kind == "photo":
        picture.update(show_photo(beat, show, resolved))
        picture.update({key: show[key] for key in ("caption", "focus", "move", "style", "grade", "motion") if key in show})
        photo_marks.compile_marks(beat, show, picture, word_time)
        default_at = 0.0
    else:
        for side in ("before", "after"):
            entry = show[side]
            picture[side] = {**resolve_photo(beat, entry["file"], f"{side}.file", resolved), "label": entry["label"]}
        default_at = cards.WIPE_AT
    at = word_time(beat["say"], show["at_word"]) if "at_word" in show else show.get("at")
    picture["start"] = default_at if at is None else at
    return plain_scene(beat, **{kind: picture})


def resolve_clip(beat, show, folder, field="", *, placement=False):
    if "youtube" in show or "youtube_search" in show:
        raise ValueError(f"beat {beat['id']} show.{field}youtube: YouTube footage is not supported here yet")
    key = next(key for key in ("file", "ia", "nasa", "search", "local") if key in show)
    value, start = show[key], show.get("start")
    options = {"preserve_frame": True} if placement or show.get("marks") else {}
    try:
        if key == "local":
            candidate, path = clips.local_candidate(show, folder)
            clip = clips.prepare(candidate, start=start, local=path, **options)
        elif key == "search":
            clip = pick_clip(clips.search(value), set(), clips.terms(beat["say"]), start=start, **options)
            if clip is None:
                raise clips.ClipError("no relevant, freely licensed clip could be prepared")
        else:
            clip = clips.prepare(clips.named(key, value), start=start, **options)
    except (OSError, ValueError) as error:
        raise ValueError(f"beat {beat['id']} show.{field}{key} ({value}): {error}") from error
    clip.update(clip_look(show))
    return settle_height(clip, show)


def clip_scene(beat, show, folder, *, placement=False):
    clip = resolve_clip(beat, show, folder, placement=placement)
    if not placement:
        photo_marks.compile_marks(beat, show, clip, word_time)
    return plain_scene(beat, clip=clip)


PAGE_CACHE = repo_paths.CACHE_ROOT / "pages"


def real_page(beat, show, folder, notes=None):
    """The captured page for a page show with `image` (docs/plan-purulia-version-3.md part 2), copied into the shared
    cache by its hash so the episode can stage it, or None with a note when it is not captured yet or does not hold
    the highlight (the typed page stands in until then)."""
    image = Path(folder) / show["image"]
    try:
        record, words = capture_page.read(image, show["highlight"])
    except capture_page.CaptureError as error:
        if notes is not None:
            notes.append(f"beat {beat['id']}: {error}. The typed page stands in until it is")
        return None
    name = f"{record['sha256']}.png"
    target = PAGE_CACHE / name
    if not target.is_file():
        PAGE_CACHE.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(image, target)
    real = {"src": f"images/pages/{name}", "width": record["width"], "height": record["height"], "words": words,
            "line": record["line"]}
    # Version 4's masthead strip: the writer's box, else the capture's (captures taken before it have none, and the
    # renderer shows the page's top).
    if masthead := show.get("masthead") or record.get("masthead"):
        real["masthead"] = masthead
    marks = []
    for mark in show.get("marks") or []:
        # docs/plan-effects-and-script.md's extra marks, drawn where the capture found their words
        try:
            found, boxes = capture_page.read(image, mark["text"])
            marks.append({"text": mark["text"], "words": boxes, "line": found["line"]})
        except capture_page.CaptureError as error:
            if notes is not None:
                notes.append(f"beat {beat['id']}: the mark on {mark['text']!r} is left off the real page: {error}")
    if marks:
        real["marks"] = marks
    return real


def page_scene(beat, show, resolved, folder, notes=None, finder=None, documentary=False):
    page = {key: show[key] for key in ("source", "url", "highlight", "mark", "style", "at_word", "translation")
            if key in show}
    if show.get("image") and (real := real_page(beat, show, folder, notes)):
        page["real"] = real
    elif documentary and notes is not None and not show.get("image"):
        notes.append(f"beat {beat['id']}: this documentary shows a typed page; capture the real one "
                     "(page.image and page.capture, then python3 capture_page.py --topic)")
    excerpt = page_card.excerpt(show["text"], show["highlight"])
    inset = "photo" in show or "photos" in show
    page["lines"] = page_card.lines(excerpt, inset=inset, style=show.get("style", "book"))
    page["start"] = page_card.DEFAULT_START
    spoken = [(at, at + 1 / WORDS_PER_SECOND, word)
              for at, word in shot_pacing.word_starts({"narration": beat["say"]})]
    if page.get("real"):
        page["start"] = cards.REAL_PAGE_LEAD  # version 4: the page opens on the sentence, so no lead
    cards.time_page(page, spoken)
    for field in ("photo", "over_photo"):
        if picture := show.get(field):
            page[field] = picture.get("_photo") or resolve_photo(beat, picture["file"], f"{field}.file", resolved)
    if photos := show.get("photos"):
        # docs/plan-effects-and-script.md step 2: the inset swaps as each thing is named
        page["photos"] = [{**doc_effects.photo_record(resolve_picture(beat, entry, f"photos[{index}]", finder)),
                           "at_word": entry["at_word"]} for index, entry in enumerate(photos)]
    if photos or show.get("marks"):
        doc_effects.time_page_extras(page, show, beat["say"], word_time, page_card.sweep_seconds,
                                     notes if notes is not None else [], f"beat {beat['id']}")
    if clip := show.get("over_clip"):
        page["over_clip"] = resolve_clip(beat, clip, folder, "over_clip.")
    return plain_scene(beat, page=page)


def frame_media(scene):
    """Put a documentary photo in the media frame unless its topic asked for full-bleed; play footage full screen
    unless its topic asked for the frame ("film")."""
    if photo := scene.get("photo"):
        photo.setdefault("style", "framed")
    if (clip := scene.get("clip")) is not None:
        clip.setdefault("frame", "full-bleed")


def clip_look(show):
    return {key: show[key] for key in ("grade", "caption", "atmosphere", "frame", "cover", "text_ok") if key in show}


def settle_height(clip, show, notes=None, where=""):
    """Version 3 (docs/plan-purulia-version-3.md part 3): every clip fills the screen. A source under 720 lines is
    marked soft, so it plays with the old-film finish and a slow push-in of at most 5%, with a note under 480 (the
    clip may look better replaced by a photo). Sources under 360 lines were refused when they were prepared."""
    height = clip.pop("_height", None)
    verdict = footage_check.resolution(height)
    if verdict in ("warn", "frame"):
        clip["soft"] = True
    if verdict == "warn" and notes is not None:
        notes.append(f"{where}the clip is only {height}p; it fills the screen soft, under the old-film finish. If it "
                     "looks bad at full size, use a photo instead")
    return clip


REPEAT_SLACK = 0.25  # seconds two excerpts of one video may share at their edges before it counts as a repeat


def prepare_youtube_scenes(pending, notes=None):
    """Reserve explicit IDs first, then choose search results within their remaining budget. A written start too
    near the video's end moves back so the excerpt ends with the video (clips.fit_start), with a note."""
    used = defaultdict(float)
    # A film's trailer credited "re-enactment" (docs/plan-purulia-version-4.md part 3) gives 25 s in pieces of at
    # most 3 s, its real interview pieces included: the whole trailer is one budget.
    trailers = {show["youtube"] for _, show, _ in pending if show.get("youtube") and clips.is_reenactment(show)}
    for scene, show, duration in pending:
        if soundbites.is_soundbite_show(show):
            if not clips.SOUNDBITE_MIN <= duration <= clips.SOUNDBITE_MAX:
                raise ValueError(f"beat {scene['id']}: a soundbite lasts {clips.SOUNDBITE_MIN} to "
                                 f"{clips.SOUNDBITE_MAX} seconds")
        elif not 0 < duration <= clips.YOUTUBE_MAX:
            raise ValueError(f"beat {scene['id']}: YouTube clip duration must be positive and at most 6 seconds")
        if ident := show.get("youtube"):
            used[ident] += duration
            total = clips.REENACTMENT_TOTAL if ident in trailers else clips.YOUTUBE_TOTAL
            if ident in trailers and duration > clips.REENACTMENT_PIECE + 1e-9:
                raise ValueError(f"beat {scene['id']}: a piece of a re-enactment trailer lasts at most "
                                 f"{clips.REENACTMENT_PIECE} seconds; this shot is {duration:.1f} s, so cut it shorter "
                                 "or add a second picture")
            if used[ident] > total + 1e-9:
                raise ValueError(f"beat {scene['id']}: YouTube video {ident} exceeds {total} seconds per episode")
    played = defaultdict(list)  # video id -> [(start, end, beat)] already used: no excerpt plays twice
    metadata, searches = {}, {}
    for scene, show, duration in pending:
        key = "youtube" if "youtube" in show else "youtube_search"
        value = show[key]
        try:
            if key == "youtube":
                identifiers = [value]
            else:
                if value not in searches:
                    searches[value] = [candidate.id for candidate in clips.youtube_search(value)]
                identifiers = searches[value]
            last_error = "no relevant footage with time left in the 20-second per-video budget"
            for ident in identifiers:
                if key == "youtube_search" and used[ident] + duration > clips.YOUTUBE_TOTAL + 1e-9:
                    continue
                try:
                    if ident not in metadata:
                        metadata[ident] = clips.youtube_metadata(clips.youtube_url(ident))
                    candidate = clips.youtube_candidate(metadata[ident], search=key == "youtube_search")
                    if candidate.id != ident:
                        raise clips.ClipError("YouTube returned a different video ID")
                    if "start" in show:
                        start, moved = clips.fit_start(candidate, show["start"], duration)
                        if moved and notes is not None:
                            notes.append(f"beat {scene['id']}: {moved}")
                    else:
                        start = clips.auto_start(candidate, duration)
                    if again := next((beat for a, b, beat in played[ident]
                                      if start < b - REPEAT_SLACK and a < start + duration - REPEAT_SLACK), None):
                        problem = (f"it plays seconds of video {ident} that beat {again} already shows; no clip plays "
                                   "twice, so choose another moment")
                        if key == "youtube":
                            raise ValueError(problem)
                        raise clips.ClipError(problem)
                    bite = soundbites.is_soundbite_show(show)
                    prepared = clips.prepare_youtube(candidate, start=start, duration=duration,
                                                     courtesy=show.get("courtesy"), audio=bite,
                                                     **({"cuts_ok": True} if show.get("cuts_ok") else {}))
                    height = prepared.pop("_height", None)
                    if bite:
                        soundbites.attach(scene, show, prepared, clips.FOOTAGE_CACHE)
                    else:
                        scene["clip"].update(prepared)
                        scene["clip"]["_height"] = height
                        settle_height(scene["clip"], show, notes, f"beat {scene['id']}: ")
                except (OSError, ValueError) as error:
                    if key == "youtube":
                        raise
                    last_error = str(error)
                    clips.LOG.info("YouTube rejected %s: %s", ident, error)
                    continue
                if key == "youtube_search":
                    used[ident] += duration
                played[ident].append((start, start + duration, scene["id"]))
                break
            else:
                raise clips.ClipError(last_error)
        except (OSError, ValueError) as error:
            raise ValueError(f"beat {scene['id']} show.{key} ({value}): {error}") from error


def keyword_card(beat, keyword, ledger=()):
    record = {key: value for key, value in keyword.items() if key != "at"}
    if word := keyword.get("at_word"):
        at = word_time(beat["say"], word)
        if at is None:
            raise ValueError(f"beat {beat['id']}: picture does not speak keyword cue {word!r}")
    else:
        at = keyword.get("at", 0)
    if source := facts.card_sources(keyword, ledger):
        record["source_tag"] = source
    return {**record, "start": at}


def split_scene(beat, show, resolved, ledger):
    split = {key: show[key] for key in ("heading", "colour") if key in show}
    for side in ("left", "right"):
        entry = show[side]
        split[side] = dict(show_photo(beat, entry, resolved, f"{side}."))
        if keyword := entry.get("keyword"):
            split[side]["keyword"] = keyword_card(beat, keyword, ledger)
    return plain_scene(beat, split=split)


def evidence_scene(beat, show, photos, articles):
    kind = show["type"]
    picture = {key: value for key, value in show.items() if key not in ("type", "at", "article", "lang")}
    if kind == "wiki":
        key = show["article"], show.get("lang", "en")
        try:
            if key not in articles:
                articles[key] = wikipedia.get(*key)
        except ValueError as error:
            raise ValueError(f"beat {beat['id']} show.article ({key[0]}): {error}") from error
        picture.update(articles[key])
        if show["highlight"] not in picture["intro"]:
            raise ValueError(f"beat {beat['id']} show.highlight must be an exact substring of the Wikipedia intro for {picture['title']}")
    for field in ("photo", "portrait"):
        if field in picture:
            picture[field] = resolve_photo(beat, picture[field], field, photos)
    at = word_time(beat["say"], show["at_word"]) if "at_word" in show else show.get("at")
    picture["start"] = cards.EVIDENCE_AT[kind] if at is None else at
    return plain_scene(beat, **{kind: picture})


def board_scene(beat, show, resolved, finder=None):
    kind = show["type"]
    key = cards.evidence_key(kind, show)
    fields = ("strings", "circles", "film") if kind == "board" else ("layout", "colour", "label")
    card = {field: show[field] for field in fields if field in show}
    if kind == "cutout":
        card.setdefault("layout", "subject")
    if kind == "cutout" and key == "icons":
        card.update({field: show[field] for field in ("eye_bar", "eyes") if field in show})
        card["photo"] = show_photo(beat, show, resolved)
    entries = show.get(key, [])
    starts = cards.spread(entries, speech_seconds(beat["say"]), 0, cards.EVIDENCE_GAP,
                          lambda word: word_time(beat["say"], word), lead=0)
    card[key] = []
    for i, (entry, start) in enumerate(zip(entries, starts)):
        item = {field: value for field, value in entry.items()
                if field not in ("at", "file", "wikipedia_file", "url", "courtesy", "search", "crop")}
        if "search" in entry:
            item["photo"] = resolve_picture(beat, entry, f"{key}[{i}]", finder)
        elif any(field in entry for field in ("file", "wikipedia_file", "url")):
            item["photo"] = show_photo(beat, entry, resolved, f"{key}[{i}].")
        card[key].append({**item, "start": start})
    return plain_scene(beat, **{kind: card})


def read_span(say, text):
    """(start, seconds) of the estimated moment `say` speaks `text` word for word, or None when it doesn't."""
    wanted = [token(word) for word in str(text).split() if token(word)]
    spoken = []
    elapsed = 0.0
    for sentence in sentences(say):
        for index, word in enumerate(sentence.split()):
            spoken.append((token(word), elapsed + index / WORDS_PER_SECOND))
        elapsed += words(sentence) / WORDS_PER_SECOND + SENTENCE_PAUSE
    for at in range(len(spoken) - len(wanted) + 1):
        if [word for word, _ in spoken[at:at + len(wanted)]] == wanted:
            return round(spoken[at][1], 2), round(spoken[at + len(wanted) - 1][1] - spoken[at][1], 2)
    return None


def quote_scene(beat, show, cast, notes):
    """A full-frame quote card (documentary/QuoteCard.tsx). A speaker in the cast is drawn beside the words; when the
    beat's line reads the quote, its words appear as they are spoken and the captions step aside."""
    speaker = show["speaker"]
    quote = {"text": show["text"], "speaker": show.get("name") or speaker}
    if speaker in cast:
        quote["portrait"] = speaker
    for key in ("role", "source"):
        if show.get(key):
            quote[key] = show[key]
    if show.get("year") is not None:
        quote["year"] = str(show["year"])
    span = read_span(beat["say"], show["text"])
    if span:
        quote.update(start=max(0.0, round(span[0] - 0.1, 2)), reveal=round(span[1], 2), read=True)
    else:
        quote["start"] = QUOTE_LEAD
        notes.append(f"beat {beat['id']}: the line does not read the quote word for word, so the card shows it whole "
                     "while the narrator speaks")
    return plain_scene(beat, quote=quote)


def person_fields(spec):
    out = {key: spec[key] for key in ("name", "role", "years") if spec.get(key)}
    if spec.get("cast"):
        out["portrait"] = spec["cast"]
    return out


PERSON_GAP = 0.6             # silhouettes in a row arrive at least this far apart


FACE_SEARCH_TRIES = 5        # search results looked at for a name card's face
FACE_MIN = 0.015             # the largest face covers at least this share of the picture to fill a medallion


def face_focus(path):
    """(found, focus): whether a picture shows a usable face, and where its largest face sits as [x, y] fractions.
    found is None when no face detector is installed (photo_marks.face_boxes)."""
    import photo_marks

    boxes = photo_marks.face_boxes(path)
    if boxes is None:
        return None, None
    usable = [box for box in boxes if box[2] * box[3] >= FACE_MIN]
    if not usable:
        return False, None
    x, y, w, h = max(usable, key=lambda box: box[2] * box[3])
    return True, [round(x + w / 2, 3), round(y + h / 2, 3)]


def picture_path(photo):
    cache = commons.CACHE if photo["src"].startswith("images/commons/") else images.CACHE
    return cache / Path(photo["src"]).name


def person_face(beat, show, finder, resolved, notes):
    """Wave 3 D4: a real photo for a full name card, or None for the silhouette. A written `face` is used as given; with
    none, the person's name is searched and the first result with one clear face is taken (only with the face
    detector installed, so a search never puts a stranger's photo on the card)."""
    face = show.get("face")
    if show.get("cast") or face is False or show.get("unknown") or show.get("people") or finder is None:
        return None
    where = f"beat {beat['id']}"
    if face and "search" not in face:
        photo = dict(show_photo(beat, face, resolved))
        found, focus = face_focus(picture_path(photo))
        if found is False:
            notes.append(f"{where}: no face was found in the name card's photo; check it shows {show['name']}")
        if focus:
            photo["focus"] = focus
        return photo
    query = face["search"] if face else show["name"]
    rejected = []
    for _ in range(FACE_SEARCH_TRIES):
        choice = finder.pick(query, rejected)
        if choice is None:
            break
        found, focus = face_focus(picture_path(choice[0]))
        if found is None and not face:
            notes.append(f"{where}: {show['name']} is shown as a silhouette; install the face check (pip install "
                         "opencv-python-headless) to search for a real photo, or give the card a face")
            return None
        if found is not False:
            finder.use(choice)
            return {**choice[0], **({"focus": focus} if focus else {})}
        rejected.append(choice)
    if face:
        raise ValueError(f"{where} face.search ({query}): no freely licensed photo with a clear face was found")
    notes.append(f"{where}: no free photo of {show['name']} with a clear face was found, so the card shows a "
                 "silhouette; give a face (file, url or search) if one exists")
    return None


def person_scene(beat, show, finder=None, resolved=None, notes=None):
    """A full-frame name card. A real face comes first (person_face); with no face and no `cast` drawing, the person is
    a silhouette (`pose`, default front); `people` makes a row of silhouettes, each arriving on its word (or `at`), or
    spread over the line."""
    person = {**person_fields(show), "layout": "full", "start": 0.3,
              "duration": round(min(12.0, max(OVERLAY_LENGTH["person"], speech_seconds(beat["say"]))), 2)}
    if show.get("cast") and (show.get("pose") or show.get("people")):
        raise ValueError(f"beat {beat['id']}: a drawn cast member has no silhouette pose or people row")
    if photo := person_face(beat, show, finder, resolved if resolved is not None else {}, notes if notes is not None else []):
        person["photo"] = photo
    elif not show.get("cast"):
        person["silhouette"] = show.get("pose", "front")
        if show.get("unknown"):
            person["unknown"] = True
    if show.get("people"):
        members, spoken = show["people"], speech_seconds(beat["say"])
        step = max(PERSON_GAP, min(1.2, spoken * 0.6 / len(members)))
        starts, last = [], -PERSON_GAP
        for index, member in enumerate(members):
            found = word_time(beat["say"], member["at_word"]) if member.get("at_word") else None
            if member.get("at_word") and found is None:
                raise ValueError(f"beat {beat['id']}: the line does not say {member['at_word']!r}")
            at = found if found is not None else member.get("at", 0.2 + index * step)
            at = max(at - person["start"], last + PERSON_GAP, 0.0)
            starts.append(round(at, 2))
            last = at
        person["people"] = [{"name": m["name"], "start": at, **({"at_word": m["at_word"]} if m.get("at_word") else {})}
                            for m, at in zip(members, starts)]
    return plain_scene(beat, person=person)


def event_starts(say, events):
    """Seconds into the line at which each timeline event arrives: on its word, at its `at`, or sharing the line
    evenly. Events stay in order and at least the cursor's travel apart."""
    fixed = []
    for event in events:
        found = word_time(say, event["at_word"]) if event.get("at_word") else None
        fixed.append(max(0.0, found - 0.1) if found is not None else event.get("at"))
    spoken = speech_seconds(say)
    step = max(EVENT_GAP, spoken / len(events))
    starts, last = [], None
    for index, at in enumerate(fixed):
        if at is None:
            at = 0.4 if last is None else last + step
        if last is not None:
            at = max(at, last + TRAVEL + 0.1)
        starts.append(round(at, 2))
        last = at
    return starts


def chronology_scene(beat, show, finder=None):
    """A full-frame timeline (documentary/Timeline.tsx): a long axis and a cursor travelling event to event. With a
    photo on every event it is a photo timeline: each photo hangs from its year as the camera slides along."""
    events = []
    for index, (event, start) in enumerate(zip(show["events"], event_starts(beat["say"], show["events"]))):
        out = {"year": str(event["year"]), "label": event["label"], "start": start}
        if event.get("photo"):
            out["photo"] = doc_effects.photo_record(resolve_picture(beat, event["photo"], f"events[{index}].photo", finder))
        if event.get("emblem"):
            out["emblem"] = event["emblem"]
        if event.get("at_word"):
            out["at_word"] = event["at_word"]
        events.append(out)
    chronology = {"events": events}
    for key in ("span", "focus", "heading"):
        if show.get(key) is not None:
            chronology[key] = list(show[key]) if key == "span" else show[key]
    return plain_scene(beat, chronology=chronology)


def chronology_seconds(chronology):
    """When the timeline has finished: the last event read, the cursor back on the focus, the hand-off done."""
    events = chronology["events"]
    focus = chronology.get("focus", len(events) - 1)
    back = RETURN_WAIT + TRAVEL if focus < len(events) - 1 else 0.0
    return events[-1]["start"] + TRAVEL + EVENT_READ + back + (HAND_OFF if chronology.get("hand_off") else 0.0)


def quote_seconds(quote):
    return quote["start"] + quote.get("reveal", 0.0) + 0.3 + READ_HOLD


def is_story(scene):
    return not scene.get("card") and not scene.get("graphic") and not full_frame(scene)


def full_frame(scene):
    return any(scene.get(key) for key in FULL_FRAME) or any((scene.get(key) or {}).get("layout") == "full"
                                                            for key in ("number", "person"))


def overlay(spec, ledger=()):
    """An episode overlay from a topic `over` entry, with the timing left for place_overlays."""
    kind = spec["type"]
    if kind == "stamp" and spec.get("style") == "verdict":
        # docs/plan-purulia-version-4.md part 1: the source's verdict stamped over the picture
        kind, out = "verdict", {"text": spec["text"], "colour": spec.get("colour", "red")}
    elif kind == "stamp":
        out = {key: spec[key] for key in ("date", "place", "sub", "style") if key in spec}
    elif kind == "person":
        out = {**person_fields(spec), "layout": "over"}
        if spec.get("style"):
            out["style"] = spec["style"]
    else:
        out = {**number_parts(spec), "layout": "over"}
        if source := facts.card_sources(spec, ledger):
            out["source_tag"] = source
    out["duration"] = spec.get("duration", 2.5 if out.get("style") == "chip" else OVERLAY_LENGTH[kind])
    if spec.get("at_word"):
        out["at_word"] = spec["at_word"]
    return kind, out, spec.get("at")


def name_tags(entries, scene, beat_id, tagged, notes):
    """docs/plan-effects-and-script.md step 1: over a photo, clip or host shot a name card with no style is a bold name
    tag, and each person gets one tag, the first time they appear. A later tag for the same name is dropped and noted;
    `tagged` maps each tagged name to the beat that tagged it."""
    footage = bool(scene.get("photo") or scene.get("clip") or scene.get("host"))
    kept = []
    for kind, out, at in entries:
        if kind == "person" and out.get("layout") == "over" and footage and not out.get("style"):
            out["style"] = "tag"
        if kind == "person" and out.get("style") == "tag":
            name = out["name"].casefold()
            if name in tagged:
                notes.append(f"{beat_id}: {out['name']} already has a name tag in {tagged[name]}; a person gets one "
                             "tag, the first time they appear, so this one is left out")
                continue
            tagged[name] = beat_id
        kept.append((kind, out, at))
    return kept


def line_room(scenes, index):
    """Seconds from the start of scenes[index] to the end of its line's last shot."""
    line = (scenes[index].get("sequence") or {}).get("group")
    room = scenes[index]["duration"]
    for scene in scenes[index + 1:]:
        if not line or not is_story(scene) or (scene.get("sequence") or {}).get("group") != line:
            break
        room += scene["duration"]
    return room


def make_room(scenes, index, needed):
    """Lengthen the last shot of scenes[index]'s line so an overlay that needs `needed` seconds fits."""
    short = needed - line_room(scenes, index)
    if short <= 0:
        return
    line = (scenes[index].get("sequence") or {}).get("group")
    last = index
    for later in range(index + 1, len(scenes)):
        if not line or (scenes[later].get("sequence") or {}).get("group") != line or scenes[later].get("card"):
            break
        last = later
    scenes[last]["duration"] = round(scenes[last]["duration"] + short + 0.1, 2)


def fit_verdict(spec, length):
    """Keep a verdict stamp inside a shot `length` seconds long: shortened to the shot's end, but never below
    VERDICT_MIN, so it starts earlier instead when the word comes late."""
    spec["duration"] = round(min(spec["duration"], max(VERDICT_MIN, length - spec["start"] - 0.05)), 2)
    if spec["start"] + spec["duration"] > length - 0.05:
        spec["start"] = round(max(0.0, length - 0.05 - spec["duration"]), 2)
    return spec


def place_overlays(scenes, shots, overlays):
    """Put each beat's overlays on the shot that speaks their word, `at` seconds in, or on its first shot."""
    for beat_id, entries in overlays.items():
        ids = shots[beat_id]
        members = [i for i, scene in enumerate(scenes) if scene["id"] in ids]
        for kind, spec, at in entries:
            target, start = members[0], 0.4
            if spec.get("at_word"):
                for i in members:
                    found = word_time(scenes[i]["narration"], spec["at_word"])
                    if found is not None:
                        target, start = i, max(0.0, found - 0.1)
                        break
            elif at is not None:
                elapsed = 0.0
                for i in members:
                    if at < elapsed + scenes[i]["duration"] or i == members[-1]:
                        target, start = i, max(0.0, at - elapsed)
                        break
                    elapsed += scenes[i]["duration"]
            spec["start"] = round(start, 2)
            scene = scenes[target]
            if kind == "verdict":
                # A verdict belongs to its picture (the crates, the page): it stays inside its own shot.
                fit_verdict(spec, scene["duration"])
                if (scene.get("photo") or {}).get("focus") == "right":
                    spec["place"] = "top-left"  # never over the face: the photo's subject is on the right
                verdicts = scene.setdefault("verdicts", [])
                if len(verdicts) >= 2:
                    raise ValueError(f"beat {beat_id}: a shot takes at most 2 verdict stamps")
                verdicts.append(spec)
                verdicts.sort(key=lambda entry: entry["start"])
                continue
            if spec.get("style") == "chip":
                if not scene.get("host"):
                    raise ValueError(f"beat {beat_id}: the date chip must start on a host shot")
                scene["duration"] = max(scene["duration"], round(start + spec["duration"], 2))
            else:
                make_room(scenes, target, start + spec["duration"])
            scene[kind] = spec
            if kind != "stamp":
                widen_under(scenes, target, start + spec["duration"])


def sound_spec(beat):
    """A beat's hand-picked sounds (docs/plan-background-sound.md) as a list of {name, at_word?, until_word?, at?},
    or "none" for a beat that must stay free of effects."""
    written = beat["sound"]
    if written == "none":
        return "none"
    out = []
    for entry in written if isinstance(written, list) else [written]:
        entry = {"name": entry} if isinstance(entry, str) else dict(entry)
        if entry.get("name") not in sound.DOC_SOUNDS:
            raise ValueError(f"beat {beat['id']}: {entry.get('name')!r} is not a documentary sound "
                             f"({', '.join(sound.DOC_SOUNDS)})")
        for key in ("at_word", "until_word"):
            if entry.get(key) and word_time(beat["say"], entry[key]) is None:
                raise ValueError(f"beat {beat['id']}: the line does not say {entry[key]!r} for the {entry['name']} sound")
        out.append(entry)
    return out


def place_sounds(scenes, shots, specs):
    """Put each beat's hand-picked sounds on the shot that speaks their word (or `at` seconds in, or its first shot),
    with an estimated stop for `until_word`; the mixer re-times both from the voice. A beat marked "none" keeps its
    shots free of every effect but its own."""
    for beat_id, spec in specs.items():
        members = [i for i, scene in enumerate(scenes) if scene["id"] in shots[beat_id]]
        if not members:
            continue
        if spec == "none":
            for i in members:
                scenes[i]["sound_off"] = True
            continue
        for entry in spec:
            target, start = members[0], float(entry.get("at", 0.3))
            if entry.get("at_word"):
                for i in members:
                    found = word_time(scenes[i]["narration"], entry["at_word"])
                    if found is not None:
                        target, start = i, found
                        break
            elif "at" in entry:
                elapsed = 0.0
                for i in members:
                    if start < elapsed + scenes[i]["duration"] or i == members[-1]:
                        target, start = i, start - elapsed
                        break
                    elapsed += scenes[i]["duration"]
            placed = {"name": entry["name"], "start": round(max(0.0, start), 2)}
            if entry.get("at_word"):
                placed["at_word"] = entry["at_word"]
            if entry.get("until_word"):
                placed["until_word"] = entry["until_word"]
                elapsed = 0.0
                for i in members[members.index(target):]:
                    found = word_time(scenes[i]["narration"], entry["until_word"])
                    if found is not None and elapsed + found > placed["start"]:
                        placed["until"] = round(elapsed + found, 2)
                        break
                    elapsed += scenes[i]["duration"]
            scenes[target].setdefault("sounds", []).append(placed)


CLOSE_SHOTS = ("detail", "close", "insert")
CARD_TO_CARD = "fade-black"


def widen_under(scenes, index, until):
    """A name card or a number that runs on into the next shots of its line must not sit over a face filling the frame
    (the Everest test showed "6 stations" across a detail of an eye): those shots open out to a medium of their person."""
    elapsed = scenes[index]["duration"]
    line = (scenes[index].get("sequence") or {}).get("group")
    for scene in scenes[index + 1:]:
        if elapsed >= until or not line or (scene.get("sequence") or {}).get("group") != line or not is_story(scene):
            break
        keys = scene.get("camera") or []
        if keys and keys[0].get("shot") in CLOSE_SHOTS and keys[0].get("on"):
            who = keys[0]["on"].split(".")[0]
            if any(actor["id"] == who for actor in scene.get("actors", [])):
                scene["camera"] = [{"t": 0, "shot": "medium", "on": who, "frame": [who], "follow": True,
                                    **({"push": keys[0]["push"]} if keys[0].get("push") else {})}]
                for actor in scene["actors"]:
                    if actor["id"] == who:
                        actor["scale"] = 1.15
                scene["shot_kind"] = "character"
        elapsed += scene["duration"]


# --- The series opening and ending ---------------------------------------------------------------------------------

def series_identity(meta):
    """{name, channel} for the series card, the end card and the corner mark: the topic's series, else SERIES_NAME
    when it is set (never the placeholder), and CHANNEL_NAME."""
    import episode_packaging

    series, channel = episode_packaging.series_names()
    name = meta.get("series") or (series if explicit_series() else "")
    return {key: value for key, value in (("name", name), ("channel", channel)) if value}


def explicit_series():
    """True when SERIES_NAME is set by the environment or the project's .env (not the built-in placeholder)."""
    import os
    import episode_packaging

    if os.environ.get("SERIES_NAME"):
        return True
    path = repo_paths.ENV_FILE
    return path.is_file() and any(line.split("=", 1)[0].strip() == "SERIES_NAME" and line.split("=", 1)[1].strip()
                                  for line in path.read_text(encoding="utf-8").splitlines() if "=" in line)


def series_line(meta, identity):
    """What the voice says on the series card, or "" for a silent card."""
    line = meta.get("series_line")
    if line is False:
        return ""
    if line:
        return line
    if not identity.get("name"):
        return ""
    on = f" on {identity['channel']}" if identity.get("channel") else ""
    return f"You're watching {identity['name']}{on}."


def series_card(meta, identity):
    """The card after the opening: the mark, the series and the title, with the series line spoken over it."""
    line = series_line(meta, identity)
    scene = {"id": "series", "narration": line, "duration": SERIES_CARD, "transition_in": "dissolve",
             "card": {"title": meta["title"], "series": True}, "chapter_role": "question"}
    if line:
        scene["duration"] = round(max(SERIES_CARD, speech_seconds(line) + SERIES_TAIL), 2)
        scene["hold"] = SERIES_TAIL
    return scene


STAMP_SKIP = {"a", "an", "the", "of", "in", "on", "at", "to", "by", "and", "after", "before", "from", "since", "until"}


def opening_stamp(chapter):
    """The cold open's own stamp as an `over` entry for its first beat: on the first word of the date that the voice
    says, else as the beat starts."""
    stamp = dict(chapter["stamp"])
    say = chapter["beats"][0]["say"]
    spoken = {token(word) for word in say.split()}
    stamp["type"] = "stamp"
    for word in stamp["date"].split():
        if token(word) in spoken and token(word) and token(word) not in STAMP_SKIP:
            stamp["at_word"] = token(word)
            break
    else:
        stamp["at"] = 0.2
    return stamp


def rotate_chapter_cards(scenes, chosen=()):
    """Wave 3 E1: vary a documentary's chapter cards. Each card the topic left to the compiler goes over the chapter's
    first map (map), over its first photo or clip (footage) or on the dark gradient (dark): the first of those the
    chapter can show that differs from the card before it. A card whose chapter has no map or picture stays dark."""
    previous = None
    cards = [i for i, scene in enumerate(scenes) if (scene.get("card") or {}).get("chapter")]
    for n, index in enumerate(cards):
        card = scenes[index]["card"]
        if scenes[index]["id"] not in chosen:
            chapter = scenes[index + 1:cards[n + 1] if n + 1 < len(cards) else None]
            first = next((scene for scene in chapter if not scene.get("card")), {})
            options = []
            if any("map" in scene and "map_beside" not in scene for scene in chapter):
                options.append("map")
            if (first.get("photo") or first.get("clip")) and not first.get("host"):
                options.append("footage")
            options.append("dark")
            if n == 0 and "footage" in options:
                options.insert(0, options.pop(options.index("footage")))  # open the story on a picture
            card["style"] = next((style for style in options if style != previous), options[0])
        previous = card.get("style")


END_SCREEN = episode_packaging.END_SCREEN  # wave 3 E2: clear end-screen space after the closing line
NEXT_LINE = "And there's another story waiting for you, right there on your screen."


def end_screen(scenes, topic, notes):
    """Wave 3 E2: the closing line over the strongest picture of the video instead of a text card, then END_SCREEN
    seconds of clear space for YouTube's end-screen elements, while the voice points to the next video. The picture
    is meta.end_screen.picture (a beat id) when written, otherwise the last full-screen photo or clip of the final
    chapter, otherwise the last one in the video."""
    settings = topic["meta"].get("end_screen") or {}
    if settings.get("off"):
        return
    end = scenes[-1]
    pictures = [scene for scene in scenes if (scene.get("photo") or scene.get("clip")) and not scene.get("host")
                and not scene.get("card")]
    chosen = None
    if written := settings.get("picture"):
        chosen = next((scene for scene in pictures if scene["id"] == written
                       or (scene.get("sequence") or {}).get("group") == written or scene["id"].startswith(f"{written}-")), None)
        if chosen is None:
            notes.append(f"meta.end_screen.picture {written} is not a beat with a photo or clip; the ending uses the "
                         "last picture of the video")
    if chosen is None:
        last_card = max((i for i, scene in enumerate(scenes) if (scene.get("card") or {}).get("chapter")), default=-1)
        final = [scene for scene in pictures if scenes.index(scene) > last_card]
        chosen = (final or pictures or [None])[-1]
    card = end["card"]
    if chosen is not None:
        card["picture"] = chosen["id"]
    card["end_screen"] = True
    card["pointer"] = settings.get("line") or (f"And if you want to keep going, {settings['next']} is right there on "
                                               "your screen." if settings.get("next") else NEXT_LINE)
    end["duration"] = max(end["duration"], END_SCREEN + 2.5)


def end_scene(end_beat, meta):
    """The end card: the closing question, then (after the call to subscribe that preview.py narrates) the channel
    mark and SUBSCRIBE; with no question, the mark and SUBSCRIBE alone."""
    if end_beat:
        return {"id": "end", "narration": end_beat["say"], "duration": END_CARD, "transition_in": "dissolve",
                "card": {"title": end_beat["say"], "calm": True}}
    return {"id": "end", "narration": "", "duration": END_CARD, "transition_in": "dissolve",
            "card": {"title": "", "calm": True, "end_at": 0.0, "subscribe_at": END_PRESS}}


def estimate(scene):
    """Planned seconds for a scene: its words at the narrator's pace, its hold, and room for its full-frame number."""
    if scene.get("card"):
        return scene["duration"]
    seconds = speech_seconds(scene.get("narration", "")) + scene.get("hold", DEFAULT_HOLD)
    number = scene.get("number")
    if number and number.get("layout") == "full":
        seconds = max(seconds, NUMBER_SCENE, number["start"] + number["duration"])
    if scene.get("map"):
        seconds = max(seconds, scene.pop("map_seconds", 0.0))
    if scene.get("quote"):
        seconds = max(seconds, quote_seconds(scene["quote"]))
    if scene.get("chronology"):
        seconds = max(seconds, chronology_seconds(scene["chronology"]))
    seconds = max(seconds, cards.seconds(scene))
    person = scene.get("person")
    if person and person.get("layout") == "full":
        seconds = max(seconds, person["start"] + 1.5 + READ_HOLD)
        for member in person.get("people", ()):
            seconds = max(seconds, person["start"] + member["start"] + SILHOUETTE_RISE + READ_HOLD)
    return round(max(2.0, seconds), 2)


# --- The whole topic -----------------------------------------------------------------------------------------------

PHOTO_MOVES = ("push-in", "pan-left", "pull-out", "pan-right")
# The two fast moves plan_moves picks from what a line says (the animator's Photo.tsx draws all six).
FAST_MOVES = ("punch-in", "detail")


def named_picture_fields(show):
    if show["type"] == "page":
        for field in ("photo", "over_photo"):
            if file := show.get(field, {}).get("file"):
                yield f"{field}.", {"file": file}
        for index, entry in enumerate(show.get("photos") or []):
            if entry.get("file"):
                yield f"photos[{index}].", entry
        return
    # docs/plan-effects-and-script.md: the pictures the new effects name, so a search never repeats one of them
    for field in ("backdrop", "behind"):
        if isinstance(show.get(field), dict) and show[field].get("file"):
            yield f"{field}.", show[field]
    for index, entry in enumerate(show.get("faces") or []):
        if entry.get("file"):
            yield f"faces[{index}].", entry
    for index, entry in enumerate(show.get("events") or []):
        if isinstance(entry, dict) and (entry.get("photo") or {}).get("file"):
            yield f"events[{index}].photo.", entry["photo"]
    if show.get("file") or "crop" in show:
        yield "", show
    for field in ("photo", "portrait"):
        if show.get(field):
            yield f"{field}.", {"file": show[field]}
    for field in ("before", "after", "left", "right", "beside"):
        entry = show.get(field, {})
        if entry.get("file") or "crop" in entry:
            yield f"{field}.", entry
    for index, entry in enumerate(show.get("items") or []):
        if isinstance(entry, dict) and (entry.get("file") or "crop" in entry):
            yield f"items[{index}].", entry


class PhotoFinder:
    """Track chosen pictures, including files authored later in the episode."""
    def __init__(self, topic):
        self.files, self.results, self.downloads = {}, {}, {}
        self.seen, self.hashes = set(), []
        shows = [(beat, index, show) for chapter in topic["chapters"] if chapter["role"] != "end"
                 for beat in chapter["beats"] for index, show in enumerate(beat.get("shows") or [beat["show"]])]
        self.named = [(beat, prefix, entry) for beat, _, show in shows
                      if show["type"] != "clip" for prefix, entry in named_picture_fields(show)]
        self.named += [({"id": f"chapter-{chapter['id']}"}, "backdrop.", chapter["backdrop"])
                       for chapter in topic["chapters"] if (chapter.get("backdrop") or {}).get("file")]
        self.authored = {}
        for beat, index, show in shows:
            if show["type"] == "clip":
                continue
            sides = ("photo", "over_photo") if show["type"] == "page" else ("left", "right", "beside")
            for side, entry in [(None, show), *((side, show[side]) for side in sides if side in show)]:
                if query := entry.get("search"):
                    choice = self.pick(query)
                    if choice is None:
                        field = f"{side}.search" if side else "search"
                        raise ValueError(f"beat {beat['id']} show.{field} ({query}): no unused freely licensed picture found")
                    self.use(choice)
                    self.authored[beat["id"], index, side] = choice[0]

    def use(self, choice):
        _, keys, fingerprint = choice
        self.seen.update(keys)
        self.hashes.append(fingerprint)

    def pick(self, query, pending=()):
        for beat, prefix, entry in self.named:
            photo = show_photo(beat, entry, self.files, prefix)
            keys = set() if "crop" in entry else images.photo_keys(photo["title"], photo["file_url"])
            self.use((photo, keys, images.fingerprints(commons.CACHE / Path(photo["src"]).name)))
        self.named = []
        if query not in self.results:
            self.results[query] = images.search(query)
        for candidate in self.results[query]:
            keys = images.candidate_keys(candidate)
            if keys & self.seen or any(keys & item[1] for item in pending):
                continue
            if candidate.image_url not in self.downloads:
                try:
                    photo = images.get(candidate)
                    fingerprint = images.fingerprints(images.CACHE / Path(photo["src"]).name)
                    self.downloads[candidate.image_url] = fingerprint
                except (OSError, ValueError):
                    images.LOG.warning("Could not download a %s picture", candidate.source)
                    self.downloads[candidate.image_url] = None
                    continue
            fingerprint = self.downloads[candidate.image_url]
            if fingerprint is None:
                continue
            exact, visual = fingerprint
            if any(exact == other_exact or (visual is not None and other_visual is not None
                                           and bin(visual ^ other_visual).count("1") <= 3)
                   for other_exact, other_visual in [*self.hashes, *(item[2] for item in pending)]):
                continue
            return images.record(candidate), keys, fingerprint
        return None


def fill_photo(beat, show, text, duration, spoken, finder, title, *, documentary=False):
    """Add new photos to a long slot when there are enough usable pictures for a cut."""
    from quality_gate import DOCUMENTARY_SHOT_MAX, PICTURE_MAX
    from topic_timing import SECOND_PICTURE_AFTER

    if show.get("marks") or show.get("group_label"):
        return [(show, text, duration, False)]

    start = word_time(text, show["at_word"]) if show.get("at_word") else show.get("at")
    picture = {"photo": {**show, "start": start or 0}}
    if keyword := show.get("keyword"):
        picture["keyword"] = keyword_card({**beat, "say": text}, keyword)
    readable = cards.seconds(picture)
    limit = DOCUMENTARY_SHOT_MAX if documentary else PICTURE_MAX
    target = shot_pacing.DOCUMENTARY_TARGET if documentary else None
    # Wave 3 B4: in a documentary a line that has only this picture gets a second one past about 4 s.
    alone = len(beat.get("shows") or [beat.get("show")]) == 1
    if max(duration, readable) <= (SECOND_PICTURE_AFTER if documentary and alone else PICTURE_MAX):
        return [(show, text, duration, False)]
    first_min = max(shot_pacing.MIN_SHOT, readable)
    targets = range(max(2, ceil(duration / (target or shot_pacing.TARGET_MAX))), 1, -1)
    plans = {count: cuts for count in targets
             if (cuts := shot_pacing.boundaries(spoken, duration, count=count, first_min=first_min, target=target,
                                                sentences=documentary))
             is not None}
    if not plans or first_min > limit:
        return [(show, text, duration, False)]

    subject = title.split(":", 1)[0].strip()
    caption = show.get("caption") or show.get("heading")
    fallback = f"{subject} {caption}" if caption and subject.casefold() not in caption.casefold() else caption
    pool = list(dict.fromkeys(beat.get("pictures", [])))
    choices, needed = [], max(plans) - 1
    while pool and len(choices) < needed:
        available = []
        for query in pool:
            if choice := finder.pick(query, choices):
                choices.append(choice)
                available.append(query)
                if len(choices) == needed:
                    break
        pool = available
    for query in filter(None, dict.fromkeys([fallback, show.get("search"), subject])):
        while len(choices) < needed and (choice := finder.pick(query, choices)):
            choices.append(choice)
    count = next((count for count in plans if count <= len(choices) + 1), None)
    if count is None:
        return [(show, text, duration, False)]
    pictures = [show]
    phase = PHOTO_MOVES.index(show.get("move", "push-in"))
    for index, choice in enumerate(choices[:count - 1], 1):
        finder.use(choice)
        look = {key: show[key] for key in ("motion", "atmosphere") if key in show}
        pictures.append({**look, "type": "photo", "_photo": choice[0], "_fill": True,
                         "_clip_queries": [*beat.get("pictures", []), show.get("search"), caption],
                         **({"style": show["style"]} if "style" in show else {}),
                         "move": PHOTO_MOVES[(phase + index) % len(PHOTO_MOVES)]})
    cuts = shot_pacing.boundaries(spoken, duration, count=count, first_min=first_min, max_span=limit, target=target,
                                  sentences=documentary)
    if cuts is None:
        cuts = plans[count]
    marks = [0, *cuts, len(spoken)]
    times = [0.0, *(spoken[index][0] for index in cuts), duration]
    script = text.split()
    return [(picture, " ".join(script[a:b]), round(end - begin, 3), True)
            for picture, a, b, begin, end in zip(pictures, marks, marks[1:], times, times[1:])]


def expand_shows(beats, used, finder, title, *, documentary=False, notes=None):
    for beat in beats:
        authored = beat.get("shows")
        if not authored and beat["show"]["type"] not in ("photo", "cutout", "split", "page", "host", "map"):
            yield beat
            continue
        duration = speech_seconds(beat["say"]) + beat["hold"]
        if authored:
            parts, _, said = shot_pacing.place_cues(beat, duration, documentary=documentary)
            if notes is not None:
                notes += said
        else:
            parts = [(beat["say"], duration)]
        spoken = shot_pacing.word_starts({"narration": beat["say"]})
        slots, offset = [], 0
        for index, (show, (text, duration)) in enumerate(zip(authored or [beat["show"]], parts)):
            picture = {key: value for key, value in show.items() if not authored or key != "at_word"}
            if photo := finder.authored.get((beat["id"], index, None)):
                picture["_photo"] = photo
            sides = ("photo", "over_photo") if picture["type"] == "page" else ("left", "right", "beside")
            for side in sides:
                if photo := finder.authored.get((beat["id"], index, side)):
                    picture[side] = {**picture[side], "_photo": photo}
            end = offset + words(text)
            if picture["type"] == "photo":
                start = spoken[offset][0]
                local = [(round(at - start, 3), word) for at, word in spoken[offset:end]]
                slots.extend(fill_photo(beat, picture, text, duration, local, finder, title, documentary=documentary))
            else:
                slots.append((picture, text, duration, False))
            offset = end
        if not authored and len(slots) == 1:
            yield {**beat, "show": slots[0][0]}
            continue
        for index, (picture, text, duration, filled) in enumerate(slots):
            last = index == len(slots) - 1
            sid = beat["id"] if index == 0 else f"{beat['id']}-picture-{index + 1}"
            while index and sid in used:
                sid += "x"
            used.add(sid)
            for entries in picture.values():
                if isinstance(entries, list):
                    for item in entries:
                        if isinstance(item, dict) and item.get("at_word") and word_time(text, item["at_word"]) is None:
                            raise ValueError(f"beat {beat['id']}: show {index + 1} does not speak {item['at_word']!r}")
            yield {"id": sid, "group": beat["id"], "say": text,
                   "show": picture,
                   "over": [], "hold": beat["hold"] if last else 0.0,
                   "music": beat.get("music") if index == 0 else None,
                   "score": beat.get("score") if index == 0 else None,
                   "atmosphere": beat.get("atmosphere"),
                   "transition": beat.get("transition") if index == 0 else None,
                   "slice_seconds": None if last and not filled else duration, "picture_slot": True}


def pick_clip(candidates, used, spoken, *, start=None, **options):
    for candidate in candidates:
        if candidate.file_url in used or not spoken & clips.terms(f"{candidate.title} {candidate.tags}"):
            continue
        try:
            return clips.prepare(candidate, start=start, **options)
        except (OSError, ValueError) as error:
            clips.LOG.warning("%s rejected %s during preparation: %s", candidate.source, candidate.title, error)
    return None


def fill_clips(scenes, shows, title):
    """Replace eligible photo autofill slots, keeping at least two pictures between clips."""
    pictures = [scene for scene in scenes if cards.photo_like(scene)]
    used = {scene["clip"]["file_url"] for scene in pictures if scene.get("clip")}
    subject = title.split(":", 1)[0].strip()
    searches, filled_groups = {}, set()
    for index, scene in enumerate(pictures):
        show = shows.get(scene["id"], {})
        group = (scene.get("sequence") or {}).get("group", scene["id"])
        if not scene.get("photo") or not show.get("_fill") or group in filled_groups:
            continue
        if any(other.get("clip") for other in pictures[max(0, index - 2):index + 3]):
            continue
        spoken = clips.terms(scene["narration"])
        queries = [query for query in show.get("_clip_queries", []) if query and
                   (words := clips.terms(query)) and words <= spoken]
        for query in dict.fromkeys([*queries, subject]):
            if not clips.terms(query):
                continue
            if query not in searches:
                searches[query] = clips.search(query)
            if clip := pick_clip(searches[query], used, spoken):
                clip["grade"] = scene.pop("photo").get("grade", "warm")
                scene["clip"] = clip
                used.add(clip["file_url"])
                filled_groups.add(group)
                break


def compile_topic(topic, *, stage=True, folder=None):
    """(episode, notes) for a topic as schema_check returns it. `stage` runs the code-only staging passes."""
    import director
    import mood as mood_grades
    from quality_gate import DOCUMENTARY_PICTURES

    catalog = director.manifest()
    problems = coverage.about_problems(topic, catalog)
    if problems:
        raise ValueError("; ".join(problems))
    cast = copy.deepcopy(topic.get("cast") or {})
    tradition = topic.get("tradition")
    documentary = not tradition and any(show["type"] in (*DOCUMENTARY_PICTURES, "timeline")
                                         for chapter in topic["chapters"] for beat in chapter["beats"]
                                         for show in (beat.get("shows") or [beat.get("show")]) if show)
    meta = topic["meta"]
    ledger = facts.ledger_index(topic)
    dark_chapters = (meta.get("chapter_style") == "dark" or not tradition
                     or meta.get("series", "").casefold() == "history stories")
    notes, scenes, overlays, beats_of, shows, written_transitions = [], [], {}, {}, {}, set()
    tagged = {}  # name -> the beat that gave the person their name tag
    chapter_backdrops = {}  # chapter id -> the photo behind its host shots
    sound_specs = {}
    thinking = set()  # beats with a `think` pause
    youtube = []
    finder, resolved_articles = PhotoFinder(topic), {}
    resolved_photos = finder.files
    held = None
    last_view = None
    number = 0
    chosen_looks, era_at = set(), None
    end_beat = None
    identity = series_identity(meta)
    groups = {}
    used = {beat["id"] for chapter in topic["chapters"] for beat in chapter.get("beats", [])}
    used.update(f"chapter-{chapter['id']}" for chapter in topic["chapters"])
    for chapter in topic["chapters"]:
        role = chapter["role"]
        if role == "end":
            end_beat = (chapter.get("beats") or [None])[0]
            continue
        if role in ("chapter", "legacy") and not any((scene.get("card") or {}).get("series") for scene in scenes):
            scenes.append(series_card(meta, identity))
        if role in ("chapter", "legacy"):
            number += 1
            card = {"title": chapter["title"], "chapter": True, "number": number}
            if dark_chapters:
                card["style"] = "dark"
            if chapter.get("card_style"):
                card["style"] = chapter["card_style"]
                chosen_looks.add(f"chapter-{chapter['id']}")
            if strip := meta.get("timeline_strip"):
                # Wave 3 D6: the strip returns on every chapter card; the marker slides on from the last chapter's year.
                current = strip.index(chapter["year"]) if chapter.get("year") in strip else era_at
                card["era"] = {"years": list(strip), "current": current}
                if era_at is not None and era_at != current:
                    card["era"]["from"] = era_at
                if current is None:
                    card.pop("era")
                era_at = current
            if chapter.get("emblem"):
                card["emblem"] = chapter["emblem"]
            scenes.append({"id": f"chapter-{chapter['id']}", "narration": "", "duration": CHAPTER_CARD,
                           "transition_in": "dissolve", "card": card, "chapter_role": role})
        beats = [dict(beat) for beat in chapter["beats"]]
        if role == "cold_open" and chapter.get("stamp"):
            beats[0]["over"] = [opening_stamp(chapter), *beats[0].get("over", [])]
        if chapter.get("score") and beats:
            beats[0].setdefault("score", chapter["score"])  # docs/plan-background-sound.md: the chapter's music mood
        if role == "legacy" and beats:
            beats[0].setdefault("music", "low")  # the ending slows down: a quieter bed under the present day
            beats[-1].setdefault("hold", LEGACY_END_HOLD)
        for index, beat in enumerate(beats):
            beat.setdefault("hold", CHAPTER_END_HOLD if index == len(beats) - 1 else DEFAULT_HOLD)
            if beat.get("think"):
                beat["hold"] = beat["think"]
                thinking.add(beat["id"])
            if beat.get("over"):
                overlays[beat["id"]] = [overlay(spec, ledger) for spec in beat["over"]]
            if beat.get("sound"):
                sound_specs[beat["id"]] = sound_spec(beat)
        for beat in expand_shows(beats, used, finder, meta["title"], documentary=documentary, notes=notes):
            show = beat["show"]
            kind = show["type"]
            youtube_clip = kind == "clip" and ("youtube" in show or "youtube_search" in show)
            if kind == "story":
                scene = story_scene(beat, show, cast, catalog, held, tradition, notes)
                held = scene["setting"]["id"]
            elif kind == "quote":
                scene = quote_scene(beat, show, cast, notes)
            elif kind == "person":
                scene = person_scene(beat, show, finder, resolved_photos, notes)
            elif kind == "timeline":
                scene = chronology_scene(beat, show, finder)
            elif kind == "number":
                scene = number_scene(beat, show, finder)
            elif kind == "map":
                scene = map_scene(beat, show, last_view, notes, resolved_photos, folder, finder)
                last_view = scene["map"]["view"]
                beside_clip = (show.get("beside") or {}).get("clip") or {}
                if "youtube" in beside_clip or "youtube_search" in beside_clip:
                    holder = {"id": scene["id"], "clip": scene["map_beside"]["clip"]}
                    youtube.append((holder, beside_clip, beside_clip.get("duration", min(clips.YOUTUBE_MAX, estimate(scene)))))
            elif kind == "document":
                scene = document_scene(beat, show)
            elif kind == "compare":
                scene = compare_scene(beat, show)
            elif kind == "process":
                scene = process_scene(beat, show)
            elif kind == "host":
                scene = host_scene(beat, show, resolved_photos)
                if backdrop := host_backdrop(beat, show, chapter, finder, chapter_backdrops):
                    scene["host"]["backdrop"] = backdrop
            elif kind in ("photo", "before_after"):
                scene = photo_scene(beat, show, resolved_photos)
            elif kind == "clip":
                scene = (plain_scene(beat, clip=clip_look(show)) if youtube_clip
                         else clip_scene(beat, show, folder or Path.cwd()))
            elif kind == "page":
                scene = page_scene(beat, show, resolved_photos, folder or Path.cwd(), notes, finder, documentary)
            elif kind == "split":
                scene = split_scene(beat, show, resolved_photos, ledger)
            elif kind == "wave":
                scene = plain_scene(beat, wave={key: value for key, value in show.items() if key != "type"})
            elif kind in cards.EVIDENCE_KINDS:
                scene = evidence_scene(beat, show, resolved_photos, resolved_articles)
            elif kind == "title":
                scene = title_scene(beat, show)
            elif kind in ("board", "cutout"):
                scene = board_scene(beat, show, resolved_photos, finder)
            elif kind in cards.DATA_ITEMS:
                scene = data_scene(beat, show)
            elif kind == "explain":
                scene = explain_scene(beat, show)
            else:
                scene = cutaway_scene(beat, show)
            if kind in ("photo", "clip") and (atmosphere := show.get("atmosphere") or beat.get("atmosphere")):
                scene[kind]["atmosphere"] = atmosphere
            if documentary and kind in ("photo", "clip"):
                frame_media(scene)
            if keyword := show.get("keyword"):
                scene["keyword"] = keyword_card(beat, keyword, ledger)
            card_key = {"timeline": "chronology", "title": "kinetic_title"}.get(kind, kind)
            if card_key in ("number", "chart", "facts", "chronology", "kinetic_title", "split", "wave"):
                screen = {"heading": show.get("heading")} if kind == "split" else show
                if source := facts.card_sources(screen, ledger):
                    scene[card_key]["source_tag"] = source
            first = not scenes
            after_card = bool(scenes) and bool(scenes[-1].get("card"))
            scene["transition_in"] = beat.get("transition") or ("cut" if first or kind == "title" else "dissolve")
            if after_card and scene["transition_in"] == "cut" and kind != "title":
                scene["transition_in"] = "dissolve"
            if (kind != "title" and not beat.get("transition") and scenes and full_frame(scenes[-1]) and full_frame(scene)
                    and not scenes[-1].get("card")):
                scene["transition_in"] = CARD_TO_CARD  # two papers dissolved together read as one jumble of text
            if beat.get("picture_slot") and beat["id"] != beat["group"]:
                scene["transition_in"] = "cut"
            scene["hold"] = beat["hold"]
            if beat.get("music"):
                scene["music"] = beat["music"]
            if beat.get("score"):
                scene["score"] = beat["score"]
            scene["chapter_role"] = role
            scene["duration"] = estimate(scene)
            if soundbites.is_soundbite_show(show):
                scene["duration"], scene["hold"] = show["duration"], 0.0  # timed from the clip, not from a line
            if beat.get("picture_slot"):
                groups[beat["id"]] = beat["group"]
                scene["picture_slot"] = True
                scene.pop("shots", None)
                if beat["slice_seconds"] is not None:
                    scene["duration"] = beat["slice_seconds"]
            if beside := scene.get("host", {}).get("beside"):
                scene["duration"] = max(scene["duration"], round(beside["start"] + 0.35, 2))
            if beat.get("over"):
                overlays[beat["id"]] = name_tags([overlay(spec, ledger) for spec in beat["over"]], scene, beat["id"],
                                                 tagged, notes)
            if youtube_clip:
                youtube.append((scene, show, show.get("duration", scene["duration"])))
            beats_of[beat["id"]] = role
            shows[beat["id"]] = {**show, "say": beat["say"]}
            if beat.get("transition"):
                written_transitions.add(beat["id"])
            scenes.append(scene)
    prepare_youtube_scenes(youtube, notes)
    if documentary:
        doc_effects.number_backdrops(scenes, shows)
    hand_offs(scenes)
    if documentary and dark_chapters:
        rotate_chapter_cards(scenes, chosen_looks)
    if not any((scene.get("card") or {}).get("series") for scene in scenes):
        scenes.append(series_card(meta, identity))  # a topic with no chapters of its own still names its series
    scenes.append(end_scene(end_beat, meta))
    if documentary and end_beat:
        end_screen(scenes, topic, notes)

    episode = {"version": 1, "fps": 24, "palette": topic.get("palette", "aegean"), "theme": topic.get("theme", "myth-dark"),
               "format": "story", "title": meta["title"], "cast": cast, "scenes": scenes}
    if "host" in meta:
        episode["host"] = meta["host"]
    if tradition:
        episode["tradition"] = tradition
    episode["series"] = {**identity, "corner_logo": True}
    roles = {scene["id"]: scene.pop("chapter_role") for scene in scenes if "chapter_role" in scene}
    roles["end"] = "end"
    timing = {scene["id"]: (scene.pop("hold", DEFAULT_HOLD), scene.pop("music", None), scene.pop("score", None))
              for scene in scenes if scene["id"] in beats_of}
    shots = {beat_id: [beat_id] for beat_id in beats_of}
    originals = {scene["id"]: copy.deepcopy(scene) for scene in scenes if scene["id"] in beats_of and is_story(scene)}
    if stage:
        shots.update(staging_passes(episode, director, mood_grades))
    else:
        for scene in episode["scenes"]:
            scene.pop("shots", None)
    for beat_id, ids in shots.items():
        members = [scene for scene in episode["scenes"] if scene["id"] in ids]
        for scene in members:
            scene.setdefault("sequence", {"id": scene["id"], "purpose": scene["narration"][:160], "cast": []})
            scene["sequence"]["group"] = groups.get(beat_id, beat_id)
            roles[scene["id"]] = beats_of[beat_id]
        # The beat's hold follows its last shot and its music starts on its first.
        hold, music, score = timing[beat_id]
        if members:
            members[-1]["hold"] = hold
            if music:
                members[0]["music"] = music
            if score:
                members[0]["score"] = score
    roles = {scene["id"]: roles[scene["id"]] for scene in episode["scenes"] if scene["id"] in roles}
    for sid, group in groups.items():
        if sid != group:
            shots[group].extend(shots[sid])
    place_overlays(episode["scenes"], shots, overlays)
    place_sounds(episode["scenes"], shots, sound_specs)
    if stage:
        # The editor's pass, last: faces held only for a short look, cutaways to what each line is about, varied
        # framing, camera moves, cuts inside a place and L-cuts, cards over their place (coverage.py).
        coverage.edit(episode, shows, catalog, originals, kept=written_transitions)
        activities.apply(episode, shows)
    # Resolve archival transitions on the final picture order, with plain cuts beside the host.
    previous = {}
    scenes = episode["scenes"]
    fill_clips(scenes, shows, meta["title"])
    for index, scene in enumerate(scenes):
        if scene.get("host") or previous.get("host"):
            scene["transition_in"] = "cut"
            scene.pop("lead", None)
        elif (scene["id"] not in written_transitions and cards.photo_like(previous) and cards.photo_like(scene)
              and (not tradition or shows.get(scene["id"], {}).get("_fill"))):
            scene["transition_in"] = "leak"
            scene.pop("lead", None)
        if scene.get("photo") and shows.get(scene["id"], {}).get("_fill"):
            before = previous.get("photo", {}).get("move", "push-in") if previous.get("photo") else None
            following = scenes[index + 1].get("photo") if index + 1 < len(scenes) else None
            after = following.get("move", "push-in") if following else None
            move = scene["photo"]["move"]
            if move in (before, after):
                phase = PHOTO_MOVES.index(move)
                scene["photo"]["move"] = next(candidate for candidate in PHOTO_MOVES[phase:] + PHOTO_MOVES[:phase]
                                             if candidate not in (before, after))
        previous = scene
    episode["topic"] = {"id": meta["id"], "roles": roles}
    if documentary:
        episode["documentary"] = True  # the mixer's sound rules for documentaries (sound.py)
    soundbites.settle(episode)
    shot_pacing.pace(episode)
    # docs/plan-host-natural-narration.md: the host shots (1e), no dead air (3) and moves and cuts by meaning (4).
    if documentary:
        notes.extend(script_notes(topic))
        notes.extend(doc_effects.script_checks(topic, sentences))
        notes.extend(plan_host_shots(scenes, roles))
        notes.extend(apply_pause_rules(scenes, thinking))
        notes.extend(plan_moves(scenes, shows, written_transitions))
    if meta.get("host_figure"):
        episode["host_figure"] = meta["host_figure"]
    if meta.get("host_room"):
        episode["host_room"] = meta["host_room"]
    for scene in episode["scenes"]:
        scene.pop(AUTO_FRAMING, None)
    photo_marks.check(episode, ANIMATOR)
    return episode, notes


# --- The host, pauses, moves and cuts (docs/plan-host-natural-narration.md parts 1e, 3 and 4) --------------------

TEXTBOOK = ("was born", "came into being", "it is believed", "it is said that", "is considered to be",
            "played a pivotal role", "in the annals of")
SHORT_LINE = 14              # words; five shorter lines in a row read as a list of facts
TALKING = re.compile(r"\b(you|your|you're|we|we're|us|our|let's)\b", re.I)


def script_notes(topic):
    """The script rules (docs/topic-guide.md, plan 2b) a program can see: five short lines in a row, textbook phrases,
    and a chapter that never talks to the viewer. Returns notes for the writer."""
    notes, run = [], []
    for chapter in topic["chapters"]:
        said = [beat for beat in chapter.get("beats", []) if beat.get("say", "").strip()]
        if chapter["role"] in ("chapter", "legacy") and said and not any(TALKING.search(b["say"]) for b in said):
            notes.append(f"chapter {chapter['id']}: no line says \"you\" or \"we\"; talk to the viewer at least once")
        for beat in said:
            text = beat["say"]
            for phrase in TEXTBOOK:
                if phrase in text.casefold():
                    notes.append(f"beat {beat['id']}: \"{phrase}\" sounds like a textbook; say it the way you'd tell a friend")
            run = run + [beat["id"]] if words(text) < SHORT_LINE else []
            if len(run) == 5:
                notes.append(f"beats {run[0]} to {run[-1]}: five short lines in a row; join two with \"but\", \"so\" "
                             "or \"and that's when\", or let one run long")
                run = []
    return notes


HOST_FRAMINGS = ("wide", "medium", "close", "screen", "angle")
AUTO_FRAMING = "_framing_auto"  # set on a host scene whose topic wrote no framing; removed before the episode is written
HOST_SHARE = 0.30            # warn past this share of the episode's time on the host (the target is about 25%)
HARD_WORDS = re.compile(r"\b(never|nothing|every|only|war|wars|bomb|missiles?|nuclear|killed|died|dead|surrender(?:ed)?|"
                        r"froze|weapon|attack(?:s|ed)?|lost|broke|cut)\b", re.I)
POINTING = re.compile(r"\b(this|here|these|look|that's|that is)\b", re.I)


def host_gesture_for(text):
    """The gesture a host line asks for (the animator varies the rest of its sentences): a question shrugs, a
    number counts, "this" or "here" points, a hard word chops, a short line calms; None leaves it to the line."""
    text = str(text or "")
    if "?" in text:
        return "shrug"
    if re.search(r"\d", text):
        return "count"
    if POINTING.search(text):
        return "point"
    if HARD_WORDS.search(text):
        return "chop"
    if 0 < words(text) <= 5:
        return "calm"
    return None


def screen_picture(scene):
    """The clip or photo of an evidence shot, for the wall screen behind the host (framing "screen"), or None."""
    if scene.get("clip") and not soundbites.is_soundbite(scene):
        return {"clip": copy.deepcopy(scene["clip"])}
    if scene.get("photo"):
        return {"photo": copy.deepcopy(scene["photo"])}
    return None


def host_framing_for(scenes, index, roles, previous):
    """The host's framing from the line's place in the story (plan wave 3 A3): close for the hook and for a
    cliffhanger before a chapter card or the ending, wide for a chapter's opening turn, the wall screen (the shot she
    has just cut from, still playing behind her) when she comes back from evidence, else medium."""
    scene = scenes[index]
    following = scenes[index + 1] if index + 1 < len(scenes) else {}
    before = scenes[index - 1] if index else {}
    following_card = following.get("card") or {}
    if previous is None and roles.get(scene["id"]) == "cold_open":
        return "close"
    if following_card.get("chapter") or following_card.get("calm") or following.get("id") == "end":
        return "close"
    if (before.get("card") or {}).get("chapter") or (before.get("card") or {}).get("series"):
        return "wide"
    if screen_picture(before) and previous is not None and previous.get("framing") != "screen":
        return "screen"
    return "medium"


def plan_host_shots(scenes, roles=None):
    """Vary the host (plan 1e, wave 3 A3): a framing chosen from the line's role (host_framing_for) unless the topic
    wrote one, never the same framing twice in a row, never the same chosen gesture as her last
    shot (a written one is kept), a glance to the picture that follows (hand_over), and a warning when she holds more than 30% of the
    time. The old default gesture `open` is dropped so the line picks one. Returns notes."""
    notes, previous = [], None
    rotation = ("open", "both", "together", "calm")
    roles = roles or {}
    for index, scene in enumerate(scenes):
        host = scene.get("host")
        if not isinstance(host, dict):
            continue
        if scene.pop(AUTO_FRAMING, False) or not host.get("framing"):
            host["framing"] = host_framing_for(scenes, index, roles, previous)
        if previous is not None and host["framing"] == previous.get("framing", "medium"):
            taken = previous.get("framing", "medium")
            order = [framing for framing in ("medium", "close", "wide") if framing != taken]
            host["framing"] = order[0]
        if host["framing"] == "screen" and not host.get("screen"):
            screen = screen_picture(scenes[index - 1] if index else {})
            if screen:
                host["screen"] = screen
            else:
                host["framing"] = "medium" if previous is None or previous.get("framing") != "medium" else "wide"
        gesture = host.get("gesture")
        written = gesture not in (None, "open")  # a writer's own gesture is kept, even a repeat
        if not written:
            gesture = host_gesture_for(scene.get("narration"))
        if gesture != "none":
            last = previous.get("gesture") if previous else None
            following_host = next((s["host"] for s in scenes[index + 1:] if isinstance(s.get("host"), dict)), {})
            ahead = following_host.get("gesture") if following_host.get("gesture") not in (None, "open") else None
            if gesture is None or (not written and gesture in (last, ahead)):
                gesture = next(g for g in rotation[index % len(rotation):] + rotation if g not in (last, ahead))
            host["gesture"] = gesture
        following = scenes[index + 1] if index + 1 < len(scenes) else {}
        host["hand_over"] = bool(following) and not following.get("host") and not following.get("card")
        previous = host
    shots = [scene for scene in scenes if not scene.get("card")]
    hosted = sum(1 for scene in shots if scene.get("host"))
    total = sum(float(scene.get("duration") or 0) for scene in shots)
    on_air = sum(float(scene.get("duration") or 0) for scene in shots if scene.get("host"))
    if total and on_air / total > HOST_SHARE:
        notes.append(f"The host is on screen {on_air:.0f} s of {total:.0f} s ({100 * on_air / total:.0f}% of the time, "
                     f"{hosted} of {len(shots)} shots); about 25% works best: keep her for the hook, cliffhangers, "
                     "reactions and the ending, and give facts to pictures")
    gestures = Counter(scene["host"].get("gesture") for scene in shots if scene.get("host"))
    for gesture, count in gestures.items():
        if gesture not in (None, "none") and hosted >= 6 and count * 3 > hosted:
            notes.append(f"the host gestures \"{gesture}\" in {count} of {hosted} host shots; keep each gesture to 1 shot in 3")
    return notes


LINE_HOLD = DEFAULT_HOLD     # the most silence after a line's last word
BIG_HOLD = CHAPTER_END_HOLD  # ... before a chapter card or a soundbite (a cliffhanger)
FINAL_HOLD = LEGACY_END_HOLD # ... after the final blow, before the ending
CHAPTER_LEAD = 0.3           # the first line after a chapter card starts this far before the card ends
LONG_SHOT = 5.0              # a narrated shot on one picture longer than this should be two pictures


def apply_pause_rules(scenes, thinking=()):
    """No dead air (plan 3, wave 3 B2): cap each line's end hold at 0.25 s, 0.75 s before a chapter card or a soundbite
    (a cliffhanger) and 0.8 s before the ending (the final blow), except after a beat with a `think` pause
    (`thinking`, its beat ids), which keeps what was written; start
    the voice of the first line after a chapter card 0.3 s early (not on a host shot, whose mouth must match); and
    note narrated shots longer than 5 s on one picture. Returns notes."""
    notes = []
    for index, scene in enumerate(scenes):
        following = scenes[index + 1] if index + 1 < len(scenes) else {}
        if scene.get("hold") is not None and scene.get("narration") and not scene.get("card"):
            ending = following.get("id") == "end" or (following.get("card") or {}).get("calm")
            big = (following.get("card") or {}).get("chapter") or soundbites.is_soundbite(following)
            cap = FINAL_HOLD if ending else BIG_HOLD if big else LINE_HOLD
            beat = (scene.get("sequence") or {}).get("group", scene["id"])
            if beat not in thinking and scene["id"] not in thinking:
                scene["hold"] = min(scene["hold"], cap)  # the render fits each shot to its voice plus this hold
        if (scene.get("card") or {}).get("chapter") and following.get("narration") and not following.get("host"):
            following["voice_lead"] = CHAPTER_LEAD
        if (scene.get("narration") and not scene.get("card") and not scene.get("host")
                and not scene.get("picture_slot") and scene.get("duration", 0) > LONG_SHOT
                and (scene.get("photo") or scene.get("clip"))):
            notes.append(f"{scene['id']}: one picture for {scene['duration']:.1f} s of narration; split it into two "
                         "pictures (shows) so nothing sits still past 5 s")
    return notes


TIME_JUMP = re.compile(r"\b(1[89]\d\d|20\d\d)\b")
WHIP_WORDS = re.compile(r"^\W*(then|next|and then|meanwhile)\b", re.I)
WIDE_WORDS = re.compile(r"\b(crowds?|mountains?|peaks?|valley|rivers?|border|line|map|across|refugees|millions?|"
                        r"thousands?|fled|march(?:ed)?|camps?)\b", re.I)
REVEAL_WORDS = re.compile(r"\b(\d{1,3}(?:,\d{3})+|\d{4,}|million|billion|surrender(?:ed)?|born|revealed?|turned out)\b", re.I)
PUNCH_WORDS = re.compile(r"\b(\d{1,3}(?:,\d{3})+|\d+|missiles?|bomb|nuclear|killed|war|froze|tests?)\b", re.I)
PUNCH_GAP = 15.0             # at most one punch-in this often
MAX_LEAKS = 6                # docs/plan-effects-and-script.md: a light leak on every jump in time, at most 6 a video
LATER_WORDS = re.compile(r"\b(?:years|decades|a century|centuries|months) later\b", re.I)
NON_CUT_EVERY = 4            # at most one transition other than a cut in this many shots


def stressed_word(text, pattern):
    """The first word of a line that matches `pattern`, as spoken (for a move's peak), or None."""
    for word in str(text or "").split():
        if pattern.search(word):
            return re.sub(r"^[^\w]+|[^\w]+$", "", word)
    return None


def plan_moves(scenes, shows, kept=()):
    """Moves and cuts by meaning (plan 4). A photo nobody gave a move gets one from its line: a pull-out for a reveal
    or a big number, a pan across wide pictures, a punch-in on a hard word (one per 15 s), a detail zoom when it has
    marks, else a push-in; no two photos in a row with the same move, and each move peaks on its stressed word.
    Transitions: a light leak on every jump in time (a new year, or "years later"), at most MAX_LEAKS a video and never
    at a host shot's edge; between archival pictures otherwise a cut, or a whip on "then" / "next" no more than once
    in four shots; a dip to black into the last chapter (written ones are kept). Returns notes."""
    notes, elapsed, last_punch, last_move = [], 0.0, -PUNCH_GAP, None
    last_year, since_fancy, leaks = None, NON_CUT_EVERY, 0
    chapters = [i for i, scene in enumerate(scenes) if (scene.get("card") or {}).get("chapter")]
    for index, scene in enumerate(scenes):
        text = scene.get("narration", "")
        photo = scene.get("photo")
        authored = "move" in shows.get(scene["id"], {})
        if photo and not authored:
            move, word = "push-in", stressed_word(text, PUNCH_WORDS) or stressed_word(text, REVEAL_WORDS)
            if photo.get("marks") and word:
                move = "detail"
            elif REVEAL_WORDS.search(text):
                move, word = "pull-out", stressed_word(text, REVEAL_WORDS)
            elif WIDE_WORDS.search(text):
                move, word = ("pan-right" if last_move != "pan-right" else "pan-left"), stressed_word(text, WIDE_WORDS)
            elif PUNCH_WORDS.search(text) and elapsed - last_punch >= PUNCH_GAP:
                move, last_punch = "punch-in", elapsed
            if move == last_move:
                move = next(m for m in ("push-in", "pull-out", "pan-right", "pan-left") if m != last_move)
            photo["move"] = move
            if word and word_time(text, word) is not None:
                photo["peak_word"] = word
        if photo:
            last_move = photo.get("move", "push-in")
        elif scene.get("narration") or scene.get("card"):
            last_move = None
        year = (TIME_JUMP.findall(text) or [None])[0]
        jump = bool((year and last_year and year != last_year) or LATER_WORDS.search(text))
        if scene["id"] not in kept and not scene.get("card") and index:
            wanted = scene.get("transition_in", "cut")
            # A timeline handing off pushes into the next shot under a dissolve (hand_offs), which stays.
            edge = (scene.get("host") or scenes[index - 1].get("host") or scenes[index - 1].get("card")
                    or (scenes[index - 1].get("chronology") or {}).get("hand_off"))
            if jump and not edge and leaks < MAX_LEAKS:
                # docs/plan-effects-and-script.md step 1: the light leak marks every jump in time, at most 6 a video.
                wanted = "leak"
            elif scene.get("host") or scenes[index - 1].get("host"):
                wanted = "cut"  # host shots keep a plain cut at both edges
            elif wanted in ("leak", "dissolve") and cards.photo_like(scenes[index - 1]) and cards.photo_like(scene):
                wanted = "whip" if WHIP_WORDS.search(text) and since_fancy >= NON_CUT_EVERY - 1 else "cut"
            scene["transition_in"] = wanted
            if wanted == "leak":
                leaks += 1
                scene.pop("lead", None)
            if scene.get("transition_in", "cut") != "cut":
                since_fancy = 0
            else:
                since_fancy += 1
        elif jump and scene["id"] in kept and scene.get("transition_in") == "leak":
            leaks += 1
        if year:
            last_year = year
        elapsed += float(scene.get("duration", 0))
    last = chapters[-1] if chapters else None
    if (last and len(chapters) > 1 and scenes[last]["id"] not in kept
            and not scenes[last].get("host") and not scenes[last - 1].get("host")):
        # Host shots keep a plain cut at both edges (the schema refuses anything else).
        scenes[last]["transition_in"] = "fade-black"
    for a, b in zip(scenes, scenes[1:]):
        if a.get("photo") and b.get("photo") and a["photo"].get("move", "push-in") == b["photo"].get("move", "push-in"):
            notes.append(f"{a['id']} and {b['id']} both {b['photo'].get('move', 'push-in')}: give one of them another move")
    return notes


def hand_offs(scenes):
    """A timeline whose next beat is a story shot zooms into its focus event and hands the picture on."""
    for index, scene in enumerate(scenes[:-1]):
        chronology = scene.get("chronology")
        if (chronology and not scene.get("picture_slot") and is_story(scenes[index + 1])
                and scenes[index + 1].get("transition_in") != "leak"):
            chronology["hand_off"] = True
            scenes[index + 1]["transition_in"] = "dissolve"
            scene["duration"] = estimate(scene)


def staging_passes(episode, director, mood_grades):
    """The director's code-only story passes, in its order: sentence shots, room tours, hero staging and shot sizes,
    standing figures, mood grades. Each pass keeps a scene as it was if the checker finds new problems in it.
    Full-frame pictures (numbers, maps, quotes, name cards and timelines) and the series card sit out the passes,
    which would stage them as story shots. Returns {beat id: [shot ids]} for the beats the sentence-shot pass cut."""
    scenes = episode["scenes"]
    set_aside = lambda scene: full_frame(scene) or (scene.get("card") or {}).get("series")  # noqa: E731
    aside = [(scenes[i - 1]["id"] if i else None, scene) for i, scene in enumerate(scenes) if set_aside(scene)]
    episode["scenes"] = [scene for scene in scenes if not set_aside(scene)]
    made = director.shot_pass(episode)
    director.toured_rooms(episode)
    director.hero_pass(episode)
    director.still_pass(episode)
    mood_grades.assign(episode)
    for scene in episode["scenes"]:
        scene.pop("shots", None)
    for before, scene in aside:
        ids = made.get(before, [before]) if before else []
        at = max((i + 1 for i, other in enumerate(episode["scenes"]) if other["id"] in ids), default=0)
        episode["scenes"].insert(at, scene)
    return made


# --- After the render ----------------------------------------------------------------------------------------------

def clock(seconds):
    seconds = int(seconds)
    hours, rest = divmod(seconds, 3600)
    return f"{hours}:{rest // 60:02}:{rest % 60:02}" if hours else f"{rest // 60}:{rest % 60:02}"


def chapter_list(episode, intro="Introduction"):
    """YouTube chapter lines ("0:00 Introduction") from the episode's scene lengths; [] when YouTube would ignore them
    (fewer than three chapters, or one shorter than YOUTUBE_CHAPTER_MIN seconds)."""
    starts, elapsed = [], 0.0
    for scene in episode["scenes"]:
        card = scene.get("card") or {}
        if card.get("chapter"):
            starts.append((elapsed, card.get("title", "")))
        elif scene.get("id") == "end" and starts:
            starts.append((elapsed, None))  # the end card closes the last chapter
        elapsed += float(scene.get("duration", 0))
    if not starts or starts[0][0] > 0.05:
        starts.insert(0, (0.0, intro))
    ends = [start for start, _ in starts[1:]] + [elapsed]
    chapters = [(start, title, end) for (start, title), end in zip(starts, ends) if title]
    if len(chapters) < 3 or any(end - start < YOUTUBE_CHAPTER_MIN for start, _, end in chapters):
        return []
    return [f"{clock(start)} {title}" for start, title, _ in chapters]


WORDS_TO_AVOID = ("terror",)  # wave 3 E3: no "terrorist(s)" or "terrorism" in titles or thumbnail words


def copy_word_problems(topic):
    """Titles and thumbnail words that use a word the channel keeps out of them (YouTube limits ads on these)."""
    meta = topic["meta"]
    upload = meta.get("upload") or {}
    lines = [("meta.youtube.title", meta["youtube"]["title"])]
    lines += [(f"meta.upload.titles[{i}]", title) for i, title in enumerate(upload.get("titles", []))]
    lines += [(f"meta.upload.thumbnail_words[{i}]", words) for i, words in enumerate(upload.get("thumbnail_words", []))]
    return [f"{where} uses \"{word}\"; keep words like it out of titles and thumbnails"
            for where, text in lines for word in WORDS_TO_AVOID if word in text.lower()]


def end_screen_start(episode):
    """Seconds into the video where the end-screen space starts (the closing line has ended), or None."""
    elapsed = 0.0
    for scene in episode["scenes"]:
        card = scene.get("card") or {}
        if card.get("end_screen"):
            duration = float(scene.get("duration", 0))
            at = card.get("end_at")
            if at is None:
                at = max(1.5, min(2.5, duration - episode_packaging.END_SCREEN))
            return elapsed + float(at)
        elapsed += float(scene.get("duration", 0))
    return None


def upload_package(topic, episode, copy):
    """The upload sheet beside the video (wave 3 E3): title options, the description with its chapter list, tags,
    thumbnail words and where to put YouTube's end-screen elements, so uploading is copy and paste."""
    meta = topic["meta"]
    upload = meta.get("upload") or {}
    titles = [copy["title"]] + [title for title in upload.get("titles", []) if title != copy["title"]]
    parts = ["Title options\n" + "\n".join(titles), "Description\n" + copy["description"].strip()]
    if copy.get("tags"):
        parts.append("Tags\n" + ", ".join(copy["tags"]))
    if upload.get("thumbnail_words"):
        parts.append("Thumbnail words\n" + "\n".join(words.upper() for words in upload["thumbnail_words"]))
    start, total = end_screen_start(episode), sum(float(scene.get("duration", 0)) for scene in episode["scenes"])
    if start is not None:
        nxt = (meta.get("end_screen") or {}).get("next")
        parts.append("End screen\n" + f"Starts at {clock(start)} and runs {total - start:.0f} s to the end. "
                     "Put the video element over the WATCH NEXT frame on the left and the subscribe element over "
                     "the round mark on the right."
                     + (f" The voice points to: {nxt}." if nxt else " Pick the video it points to in YouTube Studio."))
    return "\n\n".join(parts) + "\n"


def youtube_copy(topic, episode):
    """The topic's YouTube copy, with the chapter list appended to the description when YouTube would show it."""
    from youtube_packaging import attributed_description

    problems = copy_word_problems(topic)
    if problems:
        raise ValueError("; ".join(problems))
    youtube = dict(topic["meta"]["youtube"])
    intro = next((chapter.get("title") for chapter in topic["chapters"] if chapter["role"] == "cold_open"), None)
    lines = chapter_list(episode, intro or "Introduction")
    description = youtube.get("description", "").rstrip()
    chapters = "Chapters\n" + "\n".join(lines) if lines else ""
    youtube["description"] = attributed_description(episode, description, chapters, facts.ledger_sources(topic))
    youtube.setdefault("tags", [])
    return youtube


def marks_image(topic, beat_slot, folder):
    """Find the authored photo or clip and write its source coordinate grid."""
    beat_id, _, slot = beat_slot.partition(":")
    if slot and (not slot.isdecimal() or int(slot) < 1):
        raise ValueError("use beat or beat:shot-number, starting at 1")
    index = int(slot or "1") - 1
    beat = next((beat for chapter in topic["chapters"] for beat in chapter["beats"] if beat["id"] == beat_id), None)
    shows = (beat.get("shows") or [beat["show"]]) if beat else []
    if index >= len(shows) or shows[index]["type"] not in ("photo", "clip"):
        raise ValueError(f"beat {beat_slot}: choose a photo or clip shot")
    show = shows[index]
    if show["type"] == "clip":
        if beat.get("shows"):
            duration = speech_seconds(beat["say"]) + beat.get("hold", DEFAULT_HOLD)
            text, _ = shot_pacing.authored_parts(beat, duration)[index]
            beat = {**beat, "say": text}
        media = clip_scene(beat, show, folder, placement=True)["clip"]
    elif "search" not in show:
        media = show_photo(beat, show, {})
    else:
        media = PhotoFinder(topic).authored[beat_id, index, None]
    return photo_marks.contact_image(media, topic["meta"]["id"], beat_id, index + 1)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    checking = commands.add_parser("check", help="validate a topic file and the episode it compiles to")
    checking.add_argument("topic", type=Path)
    checking.add_argument("--quick", action="store_true",
                          help="schema, facts, timing and graphics problems all at once, with no media (seconds)")
    marking = commands.add_parser("marks", help="write a 10×10 source grid for a photo or clip shot")
    marking.add_argument("topic", type=Path)
    marking.add_argument("beat", help="beat id, or beat:shot-number for a beat with several pictures")
    outlining = commands.add_parser("outline", help="the one-page outline (person, want, obstacle, question for each "
                                    "chapter) to show the owner before any footage is searched")
    outlining.add_argument("topic", type=Path)
    outlining.add_argument("--out", type=Path, help="also write the outline to this Markdown file")
    compiling = commands.add_parser("compile", help="write the staged episode for a topic file")
    compiling.add_argument("topic", type=Path)
    compiling.add_argument("episode", type=Path)
    compiling.add_argument("--no-stage", action="store_true", help="skip the staging passes (faster, rougher)")
    args = parser.parse_args(argv)
    try:
        topic = json.loads(args.topic.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as error:
        print(json.dumps({"problems": [f"Cannot read the topic: {error}"], "notes": []}))
        return 1
    if args.command == "check":
        report = check_report(topic, folder=args.topic.parent, quick=args.quick)
        print(json.dumps(report, ensure_ascii=False, indent=1))
        return 1 if report["problems"] else 0
    found, topic = schema_check(topic)
    if found:
        print("\n".join(found), file=sys.stderr)
        return 1
    if args.command == "outline":
        text, missing = doc_effects.outline(topic)
        print(text, end="")
        if args.out:
            args.out.write_text(text, encoding="utf-8")
        if missing:
            print(f"note: write an outline for {', '.join(missing)} before the footage search", file=sys.stderr)
        return 0
    if args.command == "marks":
        try:
            print(marks_image(topic, args.beat, args.topic.parent))
        except (OSError, ValueError) as error:
            print(error, file=sys.stderr)
            return 1
        return 0
    try:
        episode, notes = compile_topic(topic, stage=not args.no_stage, folder=args.topic.parent)
        commons.stage_images(episode, args.episode.parent, source=args.topic.parent)
        clips.stage(episode, args.episode.parent)
    except ValueError as error:
        print(error, file=sys.stderr)
        return 1
    args.episode.parent.mkdir(parents=True, exist_ok=True)
    args.episode.write_text(json.dumps(episode, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    for note in notes:
        print(f"note: {note}")
    print(f"Wrote {args.episode}: {len(episode['scenes'])} scenes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
