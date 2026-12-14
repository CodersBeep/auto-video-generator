"""Write, stage and render an animated episode: script planner, director, Google Cloud Text-to-Speech and the Remotion animator."""

import argparse
import html
import json
import math
from difflib import SequenceMatcher
import re
import os
import sys
from pathlib import Path
from tempfile import NamedTemporaryFile, TemporaryDirectory

import packs
from ai_episode import discover_topic, generate_episode, long_form_target




def caption_pages(content):
    words = content.split()
    lines = []
    while words:
        end = 1
        while end < len(words) and len(" ".join(words[:end+1])) <= 42:
            end += 1
        if end < len(words):
            breaks = [i for i in range(1,end+1) if len(" ".join(words[:i])) >= 15
                      and (words[i-1][-1] in ",;:.!?" or words[i].lower() in
                           {"and","but","because","when","while","so","until","which"})]
            if breaks:
                end = breaks[-1]
        lines.append(" ".join(words[:end]))
        words = words[end:]
    return [lines[i:i+2] for i in range(0,len(lines),2)]


def caption_timeline(subtitles, timeline, narration=None):
    def seconds(timestamp):
        hours, minutes, seconds = timestamp.replace(",", ".").split(":")
        return 3600 * int(hours) + 60 * int(minutes) + float(seconds)

    cues = []
    for block in subtitles.read_text(encoding="utf-8-sig").strip().split("\n\n"):
        _, times, content = block.split("\n", 2)
        start, end = map(seconds, times.split(" --> "))
        cues.append((start, end, html.unescape(content).split()))
    if narration and cues:
        # Keep the recorded script verbatim even if a provider normalizes numbers
        # or drops a trailing word in its subtitle text.
        spoken = narration.split()
        reported = [word for _, _, chunk in cues for word in chunk]
        def tokens(words):
            return [re.sub(r"[^\w]", "", word.casefold()) for word in words]
        edits = SequenceMatcher(None, tokens(reported), tokens(spoken), autojunk=False).get_opcodes()
        def boundary(position):
            for _, a, b, c, d in edits:
                if a < position <= b:
                    return c + round((position-a)*(d-c)/(b-a))
            return 0
        offset = start_word = 0
        aligned = []
        for index, (start, end, chunk) in enumerate(cues):
            offset += len(chunk)
            stop_word = len(spoken) if index == len(cues)-1 else boundary(offset)
            aligned.append((start, end, spoken[start_word:stop_word]))
            start_word = stop_word
        cues = aligned
    rows = []
    for start, end, chunk in cues:
        pages = caption_pages(" ".join(chunk))
        count = sum(len(" ".join(page).split()) for page in pages)
        elapsed = 0
        for page in pages:
            begin = start + (end - start) * elapsed / count
            elapsed += len(" ".join(page).split())
            finish = start + (end - start) * elapsed / count
            rows.append("\t".join([str(begin), str(finish), *page]))
    if not rows:
        raise ValueError("Speech provider supplied no caption timings")
    timeline.write_text("\n".join(rows), encoding="utf-8")


def save_checkpoint(path, data):
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as file:
        temporary = Path(file.name)
        try:
            json.dump(data, file)
            file.flush()
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)


def save_vision_log(log, path):
    """Keep the vision check's scores beside the episode, so quality can be compared across runs."""
    if log:
        path.write_text(json.dumps(log, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Saved the vision scores to {path}", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--ffprobe", default="ffprobe")
    parser.add_argument("--subtitles", action=argparse.BooleanOptionalAction, default=True,
                        help="draw timed narration captions (enabled by default)")
    parser.add_argument("--no-thumbnails", action="store_true", help="skip thumbnail PNGs and still write YouTube metadata")
    parser.add_argument("--sheet", action=argparse.BooleanOptionalAction, default=True,
                        help="for a topic --job: render the contact sheet first (<output>.sheet-N.png) and stop before "
                             "narrating if any text falls outside the safe area")
    inputs = parser.add_mutually_exclusive_group(required=True)
    inputs.add_argument("--topic", help="write, stage and render an episode about this topic")
    inputs.add_argument("--auto-topic", action="store_true", help="pick a matching trend from YouTube")
    inputs.add_argument("--shot-plan", type=Path,
                        help="stage and render a ready-made script: 'shot | narration' lines (shot names are hints)")
    inputs.add_argument("--episode", type=Path, help="render a staged episode.json (tools/animator)")
    inputs.add_argument("--job", type=Path,
                        help="render a queue job (episode_job.py): its staged episode, with no model calls and no "
                             "YouTube copy or thumbnails, since the job carries its own")
    parser.add_argument("--api-url", help="running main app API base for --auto-topic")
    length = parser.add_mutually_exclusive_group()
    length.add_argument("--shots", type=int, default=24, help="AI shot target, 8–120 (24 is about 2.5 minutes)")
    length.add_argument("--minutes", type=float, help="target narration length for a chaptered myth")
    parser.add_argument("--chapters", type=int, help="write and render just the first N chapters with --minutes")
    parser.add_argument("--plan-only", action="store_true", help="stop after staging, without voice or render")
    parser.add_argument("--title", help="video title for --topic; the planner picks a format that delivers on it")
    parser.add_argument("--format", dest="video_format",
                        help="video format for --topic or --auto-topic, such as top-list or how-to (chosen by default)")
    parser.add_argument("--pack", choices=sorted(pack.id for pack in packs.of_kind(*packs.PLANNABLE)),
                        help="visual pack for --topic or --auto-topic (detected from the topic by default)")
    args = parser.parse_args()
    if args.plan_only and (args.episode or args.job):
        parser.error("--plan-only stages a script; an --episode or --job is already staged")
    if (args.pack or args.video_format or args.title) and not (args.topic or args.auto_topic):
        parser.error("--pack, --format and --title require --topic or --auto-topic")
    if args.chapters is not None and (args.minutes is None or not 1 <= args.chapters <= 6):
        parser.error("--chapters requires --minutes and a limit between 1 and 6")
    if args.minutes is not None:
        if not (args.topic or args.auto_topic) or args.video_format not in (None, "story"):
            parser.error("--minutes requires --topic or --auto-topic and uses the story format")
        if not math.isfinite(args.minutes) or not 2 <= args.minutes <= 13.2:
            parser.error("--minutes must be between 2 and 13.2")
        args.shots = long_form_target(args.minutes)
        args.video_format = "story"
    if not 8 <= args.shots <= 120:
        parser.error("--shots must be between 8 and 120")
    if os.environ.get("ILLUSTRATED_ENGINE", "remotion") != "remotion":
        parser.error("The Java2D renderer was removed; unset ILLUSTRATED_ENGINE to use the animator")
    import ai_episode
    ai_episode.ANIMATOR_ENGINE = True
    output = args.output.resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    global RUN_OUTPUT
    RUN_OUTPUT = output
    from remotion_render import render_episode

    def stage_and_render(topic, beats, pack, staged, *, chapters=None, preview=False, hook_beats=2, **direct_options):
        """Stage a script with the director, save it, then voice and render it unless --plan-only."""
        from director import direct
        vision_log = []
        is_story = pack.format == "story"
        scene_beats = beats[:-1] if is_story and not preview else beats
        if is_story and not preview and not beats[-1][1].endswith("?"):
            raise ValueError("The final story beat must be a question addressed to the viewer")
        saved_director = direct_options.get("saved") or {}
        if is_story and len(saved_director.get("scenes", [])) > len(scene_beats):
            direct_options.pop("saved")
        if chapters:
            from episode_packaging import chapter_starts

            direct_options["chapter_starts"] = tuple(chapter_starts(chapters, hook_beats))
        episode = direct(topic, scene_beats, pack, vision_log=vision_log, **direct_options)
        if not episode.get("title"):
            episode["title"] = direct_options.get("title") or topic
        if is_story:
            from episode_packaging import package_story

            package_story(episode, direct_options.get("title") or topic, None if preview else beats[-1][1],
                          chapters=chapters, hook_beats=hook_beats)
        if is_story:
            import art_plan

            art_plan.add_images(episode, staged.parent, name=staged.name)  # no-op unless image generation is enabled
        staged.write_text(json.dumps(episode, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Saved the staged episode to {staged}", flush=True)
        save_vision_log(vision_log, staged.with_name(staged.name.replace(".episode.json", ".vision.json")))
        if not args.plan_only:
            with TemporaryDirectory(prefix="animator-", dir=output.parent) as directory:
                render_episode(staged, Path(directory), output, args)

    if args.job:
        import episode_job

        try:
            job = episode_job.load(args.job)
            staged = output.with_suffix(".episode.json")
            import commons
            import clips

            assets = episode_job.asset_folder(args.job)
            commons.stage_images(job["episode"], staged.parent, source=assets)
            clips.stage(job["episode"], staged.parent, source=assets)
            staged.write_text(json.dumps(job["episode"], indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
            # The narration, for the Java app's script record (the same shape as a planner's shot list).
            output.with_suffix(".shots").write_text(episode_job.shot_lines(job["episode"]), encoding="utf-8")
            args.youtube_copy = False
            topic = job.get("topic")
            if topic:
                for note in job.get("notes", []):
                    print(f"Topic note: {note}", flush=True)
                if args.sheet:
                    import quality_gate

                    # The quality gate's contact sheet, before anything is narrated: one still per picture, its text
                    # measured against the safe area. Text outside it stops the job here, before narration is paid for.
                    sheet = quality_gate.sheet(job["episode"], output, base=output.parent)
                    for page in sheet["pages"]:
                        print(f"Contact sheet: {page}", flush=True)
                    if sheet["problems"]:
                        parser.exit(1, "The contact sheet found text outside the safe area:\n"
                                    + "\n".join(f"- {problem}" for problem in sheet["problems"]) + "\n")
            with TemporaryDirectory(prefix="animator-", dir=output.parent) as directory:
                rendered = render_episode(staged, Path(directory), output, args)
            copy = None
            if topic:
                import compile_topic

                # The YouTube copy with the chapter list from the real chapter start times, for the Java app.
                copy = compile_topic.youtube_copy(topic, rendered)
                # Wave 3 E3: the upload sheet (title options, chapters, tags, thumbnail words, end-screen timing).
                output.with_suffix(".upload.txt").write_text(compile_topic.upload_package(topic, rendered, copy),
                                                             encoding="utf-8")
            else:
                from episode_packaging import courtesy_sources
                from youtube_packaging import attributed_description

                if courtesy_sources(rendered):
                    copy = dict(job["youtube"])
                    copy["description"] = attributed_description(rendered, copy.get("description", ""))
            if copy is not None:
                output.with_suffix(".youtube.json").write_text(json.dumps(copy, indent=2, ensure_ascii=False) + "\n",
                                                               encoding="utf-8")
        except ValueError as error:
            parser.exit(1, f"{error}\n")
        return

    if args.episode:
        try:
            with TemporaryDirectory(prefix="animator-", dir=output.parent) as directory:
                render_episode(args.episode.resolve(), Path(directory), output, args)
        except ValueError as error:
            parser.exit(1, f"{error}\n")
        return

    if args.shot_plan:
        # A ready-made script: the director stages it, no script model involved.
        try:
            beats = []
            for line in args.shot_plan.read_text(encoding="utf-8").splitlines():
                shot, separator, narration = line.partition("|")
                if line.strip():
                    beats.append((shot.strip() if separator else "scene-wide", (narration if separator else shot).strip()))
            if not beats:
                raise ValueError("The shot plan is empty")
            stage_and_render(args.shot_plan.stem, beats, packs.get("general"), output.with_suffix(".episode.json"))
        except ValueError as error:
            parser.exit(1, f"{error}\n")
        return

    checkpoint_path = output.with_name(output.name + ".progress.json")
    try:
        topic = args.topic
        previous = []
        storage = Path(__file__).resolve().parents[2] / "storage"
        history = storage / "cache" / "illustrated-topic-history.json"
        options = {"general": args.auto_topic, "topic": args.topic, "shots": args.shots}
        if args.minutes is not None:
            options.update(minutes=args.minutes, chapters=args.chapters)
        if args.pack:
            options["pack"] = args.pack
        if args.video_format:
            options["format"] = args.video_format
        state = json.loads(checkpoint_path.read_text(encoding="utf-8")) if checkpoint_path.exists() else {}
        if state and state.get("options") != options:
            raise ValueError(f"An unfinished episode already uses this output. Choose a different output "
                             f"path, or restore the original options to resume {checkpoint_path}.")
        trend = state.get("trend")
        saved = state.get("planner", {})
        if args.auto_topic and any(shot.startswith("explain-") for shot, _ in saved.get("beats", [])):
            raise ValueError("This checkpoint uses diagram shots. Choose a new output path for the character format.")
        if args.auto_topic:
            legacy_history = storage / "temp" / history.name
            if not history.exists() and legacy_history.is_file():
                history.parent.mkdir(parents=True, exist_ok=True)
                save_checkpoint(history, json.loads(legacy_history.read_text(encoding="utf-8")))
            previous = json.loads(history.read_text(encoding="utf-8")) if history.exists() else []
            if trend is None:
                trend = discover_topic(args.api_url, previous, turn=len(previous))
            if trend["sourceId"] not in previous:
                history.parent.mkdir(parents=True, exist_ok=True)
                save_checkpoint(history, previous + [trend["sourceId"]])
            topic = trend["headline"]
            print(f"Selected YouTube source {trend['sourceId']}: {topic} "
                  f"({trend['averageViewsPerHour']} average views/hour)", flush=True)
        if saved.get("beats"):
            print(f"Resuming with {len(saved['beats'])} of {args.shots} saved shots", flush=True)

        latest = dict(saved)

        def persist(planner):
            director_state = latest.get("director")
            same_beats = [tuple(beat) for beat in planner.get("beats", [])] == [
                tuple(beat) for beat in latest.get("beats", [])]
            if director_state and "director" not in planner and same_beats:
                planner = {**planner, "director": director_state}
            latest.clear()
            latest.update(planner)
            save_checkpoint(checkpoint_path, {"options": options, "trend": trend, "planner": planner})

        persist(saved)
        pack = packs.get(args.pack or packs.detect([topic]).id)
        print(f"Using the {pack.id} visual pack", flush=True)
        if args.video_format and args.video_format not in pack.formats:
            raise ValueError(f"The {pack.id} pack has no {args.video_format!r} format. "
                             f"Available: {', '.join(pack.formats) or 'none'}")
        length_options = {"minutes": args.minutes, "chapters": args.chapters} if args.minutes is not None else {}
        beats = generate_episode(topic, args.shots, pack=pack, saved=saved, checkpoint=persist,
                                 title=args.title, video_format=args.video_format, **length_options)
        if latest.get("format"):
            pack = pack.with_format(latest["format"])
        plan = output.with_suffix(".shots")
        plan.write_text("".join(f"{shot} | {line}\n" for shot, line in beats), encoding="utf-8")
        print(f"Saved {len(beats)} shots to {plan}", flush=True)
        planned = dict(latest)
        chapters = planned.get("story_plan", {}).get("chapters", []) if args.minutes is not None else []
        stage_and_render(topic, beats, pack, plan.with_suffix(".episode.json"), title=args.title,
                         chapters=chapters[:args.chapters],
                         hook_beats=planned.get("story_plan", {}).get("hook_beats", 2),
                         preview=args.chapters is not None and args.chapters < len(chapters),
                         saved=planned.get("director"),
                         checkpoint=lambda director_state: persist({**planned, "director": director_state}))
    except ValueError as error:
        parser.exit(1, f"{error}\n")
    checkpoint_path.unlink(missing_ok=True)


RUN_OUTPUT = None  # set by main() once the output path is known, for the spend report


def run():
    """main(), plus the run's model spend: printed, saved as <video>.cost.json, and a clean stop over budget."""
    import quality
    import spend
    quality.warnings.clear()
    try:
        main()
    except spend.BudgetExceeded as error:
        sys.exit(f"{error}")
    finally:
        print(f"Quality warnings: {len(quality.warnings)}", flush=True)
        for warning in dict.fromkeys(quality.warnings):
            print(f"  {warning}", flush=True)
        spend.report(RUN_OUTPUT and RUN_OUTPUT.with_suffix(".cost.json"))


if __name__ == "__main__":
    run()
