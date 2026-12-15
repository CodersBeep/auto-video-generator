"""Queue jobs: one fully staged episode plus its YouTube copy and publish time, shelved as a JSON file.

    {"publish_at": "2026-12-12T18:00:00+05:30",
     "youtube": {"title": "...", "description": "...", "tags": ["...", "..."]},
     "episode": {... a staged episode, as the director writes it ...}}

The Java app's folder intake (jobs/queued -> rendering -> done | failed) runs `check` on every dropped file, and the
renderer (preview.py --job) renders the episode with no model calls: the only paid call left is the narration voice.

A topic file ({"version": 2, "meta": {...}, "chapters": [...]}, compile_topic.py) is a job too: `check` validates it
and the episode it compiles to, and `load` compiles it, so the renderer takes either kind.
The code-only finishing passes (shot pass, places, room tours, hero pass, mood grades) run when the episode is
staged, so the job holds exactly what was approved; nothing re-stages it at render time.

    python3 episode_job.py check <job.json>             print {"problems": [...]}, exit 1 if any
    python3 episode_job.py make <episode.json> <job.json> --publish-at ... --title ... [--description ...] [--tag ...]
    python3 episode_job.py pack <topic.json> <job.json>

`pack` is for a render server: it compiles a topic where the footage, photos and depth model are (the Mac) and writes
a job that carries the compiled episode, every prepared clip and photo and each photo's depth map beside it, plus the
topic itself for the YouTube chapter list. The server then downloads nothing and needs no torch.
"""

import argparse
import json
import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path

ANIMATOR = Path(__file__).resolve().parents[1] / "animator"
KEYS = {"publish_at", "youtube", "episode"}
OPTIONAL_KEYS = {"topic"}  # a packed topic job keeps its topic, for the chapter list after the render
YOUTUBE_KEYS = {"title", "description", "tags"}
TITLE_LIMIT = 100       # characters, YouTube's limit
DESCRIPTION_LIMIT = 5000  # bytes, YouTube's limit
TAGS_LIMIT = 500        # characters of all tags joined by commas, YouTube's limit
ANGLE_BRACKETS = set("<>")  # YouTube rejects titles and descriptions holding them


def publish_time(value):
    """The publish time as an aware datetime; ValueError unless it is ISO 8601 with a UTC offset."""
    if not isinstance(value, str):
        raise ValueError("publish_at must be an ISO 8601 time string")
    try:
        text = value.strip()
        moment = datetime.fromisoformat(text[:-1] + "+00:00" if text[-1:] in "zZ" and text else text)
    except ValueError:
        raise ValueError(f"publish_at {value!r} is not an ISO 8601 time") from None
    if moment.tzinfo is None:
        raise ValueError(f"publish_at {value!r} needs a UTC offset, such as +05:30")
    return moment


def is_topic(job):
    """True for a topic file (version 2), which compile_topic.py turns into the job's episode."""
    return isinstance(job, dict) and job.get("version") == 2


def header_problems(job):
    """Problems with everything but the episode's drawing: the header, the YouTube copy and the episode's shape."""
    if not isinstance(job, dict):
        return ["The job must be a JSON object"]
    found = [f"Unknown top-level key {key!r}" for key in sorted(set(job) - KEYS - OPTIONAL_KEYS)]
    if "topic" in job and not is_topic(job["topic"]):
        found.append("topic must be the version 2 topic file the episode was compiled from")
    found += [f"Missing {key!r}" for key in sorted(KEYS - set(job))]
    return found + copy_problems(job) + episode_shape_problems(job)


def copy_problems(job):
    """Problems with the publish time and the YouTube copy, the rules YouTube itself enforces."""
    found = []
    if "publish_at" in job:
        try:
            publish_time(job["publish_at"])
        except ValueError as error:
            found.append(str(error))
    youtube = job.get("youtube")
    if "youtube" in job and not isinstance(youtube, dict):
        found.append("youtube must be an object with title, description and tags")
    elif isinstance(youtube, dict):
        found += [f"Unknown youtube key {key!r}" for key in sorted(set(youtube) - YOUTUBE_KEYS)]
        title = youtube.get("title")
        if not isinstance(title, str) or not title.strip():
            found.append("youtube.title must be a nonempty string")
        else:
            if len(title) > TITLE_LIMIT:
                found.append(f"youtube.title is {len(title)} characters; YouTube allows {TITLE_LIMIT}")
            if ANGLE_BRACKETS & set(title):
                found.append("youtube.title cannot hold < or >")
        description = youtube.get("description", "")
        if not isinstance(description, str):
            found.append("youtube.description must be a string")
        else:
            if len(description.encode("utf-8")) > DESCRIPTION_LIMIT:
                found.append(f"youtube.description is over YouTube's {DESCRIPTION_LIMIT} bytes")
            if ANGLE_BRACKETS & set(description):
                found.append("youtube.description cannot hold < or >")
        tags = youtube.get("tags", [])
        if not isinstance(tags, list) or not all(isinstance(tag, str) and tag.strip() for tag in tags):
            found.append("youtube.tags must be a list of nonempty strings")
        elif any("," in tag or ANGLE_BRACKETS & set(tag) for tag in tags):
            found.append("youtube.tags cannot hold commas, < or >")
        elif len(",".join(tag.strip() for tag in tags)) > TAGS_LIMIT:
            found.append(f"youtube.tags are over YouTube's {TAGS_LIMIT} characters together")
    return found


def episode_shape_problems(job):
    found = []
    episode = job.get("episode")
    if "episode" in job:
        if not isinstance(episode, dict) or not isinstance(episode.get("scenes"), list) or not episode["scenes"]:
            found.append("episode must be a staged episode with a nonempty scenes list")
        elif not any(isinstance(s, dict) and str(s.get("narration") or "").strip() for s in episode["scenes"]):
            found.append("episode has no narrated scene")
        elif not isinstance(episode.get("cast"), dict):
            found.append("episode has no cast: it must be staged (direct.py output), not a script")
    return found


def drawing_problems(episode):
    """Problems the animator finds in the episode (tools/animator render.ts check); empty when it can draw it all."""
    with tempfile.TemporaryDirectory(prefix="job-check-") as folder:
        path = Path(folder) / "episode.json"
        path.write_text(json.dumps(episode, ensure_ascii=False), encoding="utf-8")
        result = subprocess.run(["node", "--import", "tsx", "render.ts", "check", str(path)], cwd=ANIMATOR,
                                capture_output=True, text=True)
    try:
        return [f"episode: {problem}" for problem in json.loads(result.stdout or result.stderr)["problems"]]
    except (json.JSONDecodeError, KeyError, TypeError):
        return [f"The animator could not check the episode: {(result.stderr or result.stdout).strip()[:500]}"]


def topic_header(topic):
    """The publish time and YouTube copy of a topic, in a job's shape, for copy_problems."""
    meta = topic.get("meta") if isinstance(topic.get("meta"), dict) else {}
    return {key: value for key, value in (("publish_at", meta.get("publish_at")), ("youtube", meta.get("youtube")))
            if value is not None}


def topic_problems(topic, draw=True, *, folder=None, quick=False, graphics=False):
    """(problems, notes) for a topic file: its schema, its YouTube copy, then the episode it compiles to (its drawing
    and the quality gate's pacing and variety rules, quality_gate.py). With quick, every stage that needs no media
    runs and all their problems come back together (topic_report)."""
    report = topic_report(topic, draw, folder=folder, quick=quick, graphics=graphics)
    return report["problems"], report["notes"]


def topic_report(topic, draw=True, *, folder=None, quick=False, graphics=False):
    """{"problems", "notes", "timing"} for a topic file. "timing" is the per-beat table of estimated shot seconds
    (topic_timing.timing_report).

    graphics makes a full episode with too few graphics a problem (topic_timing.graphics_problems), as the writer's
    `check` does. The job queue and render leave it a note, so episodes written before the rule still render.

    The full check stops at the first failing stage, since each needs the one before it: schema and copy, then the
    facts ledger, then the compiled episode with its media, drawing and quality gate. quick runs the schema, copy,
    facts ledger, estimated timing and graphics rules side by side on what each can read, collects every problem in
    one list, and downloads no media; licences, clip lengths and dark stretches wait for the full check."""
    import compile_topic
    import facts
    import topic_timing

    found, parsed = compile_topic.schema_check(topic)
    # YouTube's own rules on the copy (an offset on the publish time, no < or >), beside the schema's problems.
    found += [f"meta.{problem}" for problem in copy_problems(topic_header(topic))]
    if quick:
        return quick_report(topic if parsed is None else parsed, found, graphics=graphics)
    if found:
        return {"problems": found, "notes": [], "timing": []}
    _, _, table = topic_timing.timing_report(parsed)  # its problems come from the compiled episode's gate below
    found, research_notes = facts.topic_problems(parsed)
    research_notes += compile_topic.headline_date_warnings(parsed)
    import review_checks

    review_found, review_notes = review_checks.topic_checks(parsed)
    found += review_found
    research_notes += review_notes
    if found:
        return {"problems": found, "notes": research_notes, "timing": table}
    try:
        episode, notes = compile_topic.compile_topic(parsed, stage=draw, folder=folder)
        compile_topic.youtube_copy(parsed, episode)
    except ValueError as error:
        return {"problems": [str(error)], "notes": research_notes, "timing": table}
    graphic_problems, graphic_notes = topic_timing.graphics_problems(parsed)
    found = list(graphic_problems) if graphics else []
    graphic_notes = graphic_notes if graphics else graphic_problems + graphic_notes
    if draw:
        import quality_gate

        found += [f"compiled episode: {problem}" for problem in compile_topic.drawing_problems(episode)]
        # Pacing and variety (stage 7): beat lengths, repeats and kinds of picture per chapter, on the staged shots.
        found += [f"quality gate: {problem}" for problem in quality_gate.gate(episode)]
        if quality_gate.is_documentary(episode):
            notes += quality_gate.documentary_pace(episode)[1]
        if graphics:
            # Wave 3 C2: text in the footage that isn't ours (watermarks, burnt-in captions), read with local OCR.
            import footage_check

            text_found, text_notes = footage_check.text_problems(episode, folder)
            found += [f"footage text: {problem}" for problem in text_found]
            notes += text_notes
    return {"problems": found, "notes": list(dict.fromkeys(research_notes + notes + graphic_notes)), "timing": table}


def quick_report(topic, found, *, graphics=False):
    """topic_report's quick check: each media-free stage on what it can read, every problem in one list."""
    import compile_topic
    import doc_effects
    import facts
    import review_checks
    import topic_timing

    problems, notes, table = list(found), [], []
    stages = (("facts", lambda: facts.topic_problems(topic)),
              ("timing", lambda: topic_timing.timing_report(topic)),
              ("graphics", lambda: topic_timing.graphics_problems(topic)),
              ("dates", lambda: ([], compile_topic.headline_date_warnings(topic))),
              # docs/plan-effects-and-script.md part 2: the script rules a program can see
              ("script", lambda: ([], doc_effects.script_checks(topic, compile_topic.sentences))),
              # docs/plan-purulia-version-4.md: the version 3 review's rules
              ("review", lambda: review_checks.topic_checks(topic)))
    for name, stage in stages:
        try:
            result = stage()
        except (KeyError, TypeError, AttributeError, IndexError, ValueError) as error:
            # A topic the schema refused can be missing what a stage reads; the schema problem already says why.
            if not found:
                problems.append(f"{name} check could not run: {error!r}")
            continue
        if name == "graphics" and not graphics:
            notes += result[0] + result[1]
            continue
        problems += result[0]
        notes += result[1]
        if name == "timing":
            table = result[2]
    return {"problems": list(dict.fromkeys(problems)), "notes": list(dict.fromkeys(notes)), "timing": table}


def problems(job, draw=True):
    if is_topic(job):
        return topic_problems(job, draw)[0]
    found = header_problems(job)
    if not found and draw:
        found = drawing_problems(job["episode"])
    return found


def asset_folder(path):
    """Queue transitions move the JSON while its assets stay in queued."""
    folder = Path(path).parent
    queued = folder.parent / "queued"
    return queued if folder.name == "rendering" and queued.is_dir() else folder


def load(path):
    """The job in the file, or ValueError naming what is wrong with its header. A topic file comes back compiled:
    {"publish_at", "youtube", "episode", "topic", "notes"}."""
    try:
        job = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as error:
        raise ValueError(f"Cannot read the job {path}: {error}") from None
    if is_topic(job):
        import compile_topic

        found, topic = compile_topic.schema_check(job)
        found = found or [f"meta.{problem}" for problem in copy_problems(topic_header(topic))]
        if found:
            raise ValueError(f"The topic {path} is invalid: " + "; ".join(found))
        episode, notes = compile_topic.compile_topic(topic, folder=asset_folder(path))
        return {**topic_header(topic), "episode": episode, "topic": topic, "notes": notes}
    found = header_problems(job)
    if found:
        raise ValueError(f"The job {path} is invalid: " + "; ".join(found))
    if "topic" in job:  # a packed topic: its defaults filled in, for the chapter list after the render
        import compile_topic

        found, topic = compile_topic.schema_check(job["topic"])
        if found:
            raise ValueError(f"The topic packed in {path} is invalid: " + "; ".join(found))
        job = {**job, "topic": topic}
    return job


def shot_lines(episode):
    """'scene id | narration' lines for the narrated scenes, the same shape as a planner's .shots file."""
    return "".join(f"{scene.get('id', index)} | {' '.join(str(scene['narration']).split())}\n"
                   for index, scene in enumerate(episode["scenes"]) if str(scene.get("narration") or "").strip())


def pack(topic_path, job_path):
    """Compile a topic and write a self-contained job beside its staged media: (problems, notes)."""
    import clips
    import commons
    import compile_topic
    import quality_gate

    topic_path, job_path = Path(topic_path), Path(job_path)
    try:
        raw = json.loads(topic_path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as error:
        return [f"Cannot read the topic: {error}"], []
    found, topic = compile_topic.schema_check(raw)
    found = found or [f"meta.{problem}" for problem in copy_problems(topic_header(topic))]
    if found:
        return found, []
    folder = job_path.parent
    folder.mkdir(parents=True, exist_ok=True)
    try:
        episode, notes = compile_topic.compile_topic(topic, folder=folder)
        compile_topic.youtube_copy(topic, episode)  # the copy's rules, checked before anything is written
        commons.stage_images(episode, folder, source=topic_path.parent)  # with each photo's depth map
        clips.stage(episode, folder, source=topic_path.parent)
    except ValueError as error:
        return [str(error)], []
    found = [f"compiled episode: {problem}" for problem in compile_topic.drawing_problems(episode)]
    found += [f"quality gate: {problem}" for problem in quality_gate.gate(episode)]
    if found:
        return found, notes
    meta = topic["meta"]
    job = make(episode, meta["publish_at"], meta["youtube"]["title"], meta["youtube"].get("description", ""),
               meta["youtube"].get("tags", []))
    job["topic"] = raw
    temporary = job_path.with_name(job_path.name + ".part")  # the intake ignores files until they are complete
    temporary.write_text(json.dumps(job, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    temporary.replace(job_path)
    return [], notes


def make(episode, publish_at, title, description="", tags=()):
    return {"publish_at": publish_at, "youtube": {"title": title, "description": description, "tags": list(tags)},
            "episode": episode}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    check = commands.add_parser("check", help="validate a job file")
    check.add_argument("job", type=Path)
    check.add_argument("--no-draw", action="store_true", help="skip the animator check")
    check.add_argument("--quick", action="store_true",
                       help="a topic's schema, facts, timing and graphics problems all at once, with no media")
    build = commands.add_parser("make", help="wrap a staged episode into a job file and check it")
    build.add_argument("episode", type=Path)
    build.add_argument("job", type=Path)
    build.add_argument("--publish-at", required=True, help="ISO 8601 with offset, e.g. 2026-12-12T18:00:00+05:30")
    build.add_argument("--title", required=True)
    build.add_argument("--description", default="")
    build.add_argument("--tag", action="append", default=[], dest="tags")
    packing = commands.add_parser("pack", help="compile a topic into a self-contained job for a render server")
    packing.add_argument("topic", type=Path)
    packing.add_argument("job", type=Path)
    args = parser.parse_args(argv)

    if args.command == "pack":
        found, notes = pack(args.topic, args.job)
        for note in notes:
            print(f"Topic note: {note}", file=sys.stderr)
        if found:
            print("\n".join(found), file=sys.stderr)
            return 1
        print(f"Wrote {args.job}")
        return 0

    if args.command == "check":
        try:
            job = json.loads(args.job.read_text(encoding="utf-8"))
        except (OSError, UnicodeDecodeError, json.JSONDecodeError) as error:
            found = [f"Cannot read the job: {error}"]
        else:
            notes, timing = [], []
            if is_topic(job):
                report = topic_report(job, draw=not args.no_draw, folder=args.job.parent, quick=args.quick)
                found, notes, timing = report["problems"], report["notes"], report["timing"]
            else:
                found = problems(job, draw=not args.no_draw)
        answer = {"problems": found}
        answer.update({key: value for key, value in (("notes", notes), ("timing", timing)) if value})
        print(json.dumps(answer, ensure_ascii=False, indent=1 if timing else None))
        return 1 if found else 0

    episode = json.loads(args.episode.read_text(encoding="utf-8"))
    job = make(episode, args.publish_at, args.title, args.description, args.tags)
    found = problems(job)
    if found:
        print("\n".join(found), file=sys.stderr)
        return 1
    import clips
    import commons

    try:
        commons.stage_images(episode, args.job.parent, source=args.episode.parent)
        clips.stage(episode, args.job.parent, source=args.episode.parent)
    except ValueError as error:
        print(error, file=sys.stderr)
        return 1
    args.job.parent.mkdir(parents=True, exist_ok=True)
    temporary = args.job.with_name(args.job.name + ".part")  # the intake ignores files until they are complete
    temporary.write_text(json.dumps(job, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    temporary.replace(args.job)
    print(f"Wrote {args.job}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
