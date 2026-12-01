"""Render a narrated stickman preview using Java 21, Edge TTS, and FFmpeg."""

import argparse
import html
import json
from difflib import SequenceMatcher
import re
from concurrent.futures import ThreadPoolExecutor
import math
import os
from pathlib import Path
import subprocess
from tempfile import NamedTemporaryFile, TemporaryDirectory

import packs
from scene_plan import from_script, read_scenes, render_record
from ai_episode import discover_topic, generate_episode


BEATS = [
    ("overwhelm", "Ever open your to-do list and close it again without doing anything? "
     "When everything looks urgent, choosing where to start can feel like another task."),
    ("choose", "Pick one thing you can physically do. If the task is write a report, "
     "make the first step open a blank document."),
    ("timer", "Give yourself just two minutes. Set a timer, and give yourself permission "
     "to stop when it rings."),
    ("write", "Write one rough sentence. It can be ugly. You can fix the wording later, "
     "once you have something on the page."),
    ("walk", "If you feel like continuing, take another step. If you stop, you still did "
     "the thing that was hardest a minute ago. You started."),
]
WOODLAND_SCRIPT = (
    "Picture a camp at the edge of the woods. The light is already dropping, "
    "and two people are still outside. They have different jobs, and the same deadline. "
    "One crouches at a bush to pick ripe berries. She drops them into a woven basket. "
    "The other heads toward camp with a bundle of fallen branches strapped to his back. "
    "The basket will help feed them tonight. The wood will help keep the fire going."
)

def plan_woodland(script):
    pack = packs.get("woodland")
    action = pack.default_shot
    beats = []
    for sentence in re.split(r"(?<=[.!?])\s+", script.strip()):
        if not sentence:
            continue
        shot = next((shot for cue, shot in pack.cues if cue.search(sentence)), action)
        if beats and shot == action:
            beats[-1] = (action, f"{beats[-1][1]} {sentence}")
        else:
            beats.append((shot, sentence))
        action = shot
    if not beats:
        raise ValueError("The woodland script is empty")
    return beats


def cast_beat(action):
    try:
        beat = packs.parse_beat(action)
    except ValueError:
        return False
    return beat["prop"] in packs.planner_props() and bool(beat["label"])


def read_shot_plan(path):
    beats = []
    for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip():
            continue
        shot, separator, narration = line.partition("|")
        action, _, label = shot.strip().partition("~")
        supported = (action in packs.shots("woodland") and not label
                     or action in packs.shots("diagram") and bool(label)
                     or action in packs.shots("cast") and cast_beat(shot.strip()))
        if not separator or not supported or not narration.strip():
            raise ValueError(f"{path}:{number}: expected a supported shot and narration")
        beats.append((shot.strip(), narration.strip()))
    if not beats:
        raise ValueError("The shot plan is empty")
    return beats


FPS = 24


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


def describe(action):
    if isinstance(action, dict):
        if action.get("graphic"):
            return f"{action['graphic']['type']} graphic"
        return "scene " + "/".join(action[key] for key in ("background", "framing", "cast", "prop"))
    return action


def render(work, output, args, beats):
    for action, text in beats:
        print(f"Planned {describe(action)}: {text}", flush=True)

    def narrate(index, text):
        voice = work / f"voice-{index}.mp3"
        subtitle_args = []
        if args.subtitles:
            subtitle_args = ["--write-subtitles", str(voice.with_suffix(".srt"))]
        subprocess.run([args.edge_tts, "--voice", "en-US-AvaMultilingualNeural",
                        "--rate=-4%", "--text", text, "--write-media", str(voice), *subtitle_args], check=True)
        if args.subtitles:
            caption_timeline(voice.with_suffix(".srt"), voice.with_suffix(".tsv"), text)
        return voice

    with ThreadPoolExecutor(max_workers=3) as pool:
        voices = list(pool.map(narrate, range(len(beats)), (text for _, text in beats)))

    source = Path(__file__).with_name("StickmanFrames.java")
    subprocess.run(["javac", "-d", str(work), *map(str, sorted(source.parent.glob("*.java")))], check=True)
    foliage = str(source.with_name("assets") / "forest-parallax.png")
    clips = []
    elapsed = 0.0
    previous_duration = 0.0
    for index, ((action, _), voice) in enumerate(zip(beats, voices)):
        duration = float(subprocess.check_output(
            [args.ffprobe, "-v", "error", "-show_entries", "format=duration",
             "-of", "default=nw=1:nk=1", str(voice)], text=True))
        scene = action if isinstance(action, dict) else None
        hold = scene["pick_pause_seconds"] if scene else 0
        frames = math.ceil((duration + 0.22 + hold) * FPS)
        clip = work / f"beat-{index}.mov"
        transition = []
        audio_args = ["-af", "apad"]
        frame_source = action
        if scene:
            frame_source = str(work / f"scene-{index}.json")
            Path(frame_source).write_text(json.dumps(scene), encoding="utf-8")
            prior = beats[index - 1][0] if index else None
            if isinstance(prior, dict) and prior["light"] != scene["light"] and not scene["reveal_cards"]:
                transition = [str(work / f"scene-{index - 1}.json"), str(previous_duration)]
            # A plucked arpeggio retains musical time across cuts. The harmony changes by segment.
            root = (146.83, 174.61, 130.81)[min(2, 3 * index // len(beats))]
            clock = f"(t+{elapsed:.6f})"
            notes = "+".join(f"sin(2*PI*{root * ratio:.4f}*{clock})"
                             f"*exp(-3*mod({clock}+{phase},1.6))"
                             for ratio, phase in ((1,0),(1.5,.8),(2.5,.4)))
            chime = "+0.012*sin(2*PI*660*t)*exp(-14*t)" if scene["overlay"] != "none" or scene["graphic"] else ""
            music = f"aevalsrc='0.014*({notes}){chime}':s=24000"
            end = frames / FPS
            fade_in = 1 if index == 0 else .12
            fade_out = 1 if index == len(beats)-1 else .12
            mixing = (f"[2:a]afade=t=in:d={fade_in},afade=t=out:st={max(0,end-fade_out)}:d={fade_out}[bed];"
                      "[1:a]apad,asplit[voice][key];[bed][key]sidechaincompress="
                      "threshold=0.018:ratio=5:attack=20:release=280[ducked];"
                      "[voice][ducked]amix=inputs=2:normalize=0[out]")
            audio_args = ["-f", "lavfi", "-i", music, "-filter_complex", mixing,
                          "-map", "0:v", "-map", "[out]"]
        previous_duration = (frames - 1) / FPS
        timer_args = []
        if scene and scene["countdown_seconds"] is not None:
            timer_args = [f"-Depisode.clock={max(0, scene['countdown_seconds']-elapsed)}"]
        elapsed += frames / FPS
        with subprocess.Popen(["java", "-Djava.awt.headless=true", *timer_args, "-cp", str(work),
                               "StickmanFrames", frame_source, str(frames), foliage,
                               str(voice.with_suffix(".tsv")) if args.subtitles else "", *transition], stdout=subprocess.PIPE) as drawing:
            subprocess.run([args.ffmpeg, "-v", "error", "-y", "-f", "rawvideo",
                            "-pixel_format", "bgr24", "-video_size", "1920x1080",
                            "-framerate", str(FPS), "-i", "pipe:0", "-i", str(voice),
                            *audio_args, "-ar", "48000", "-ac", "2",
                            "-c:a", "pcm_s16le", "-c:v", "libx264",
                            "-pix_fmt", "yuv420p", "-profile:v", "high", "-crf", "18", "-preset", "veryfast",
                            "-t", str(frames / FPS), str(clip)], stdin=drawing.stdout, check=True)
            drawing.stdout.close()
            if drawing.wait():
                raise RuntimeError(f"Drawing failed for beat {index + 1}")
        clips.append(clip)
        print(f"Rendered {describe(action)}: {frames / FPS:.2f}s", flush=True)

    manifest = work / "clips.txt"
    manifest.write_text("".join(f"file '{clip.name}'\n" for clip in clips))
    rendered = work / "preview.mp4"
    source_args = [args.ffmpeg, "-nostats", "-f", "concat", "-i", str(manifest)]
    target = "loudnorm=I=-14:TP=-1.7:LRA=7"
    analysis = subprocess.run([*source_args, "-vn", "-af", target + ":print_format=json",
                               "-f", "null", "-"], capture_output=True, text=True, check=True)
    levels, _ = json.JSONDecoder().raw_decode(analysis.stderr[analysis.stderr.rindex("{"):])
    normalization = (f"{target}:measured_I={levels['input_i']}:measured_TP={levels['input_tp']}"
                     f":measured_LRA={levels['input_lra']}:measured_thresh={levels['input_thresh']}"
                     f":offset={levels['target_offset']}:linear=true")
    subprocess.run([*source_args, "-v", "error", "-y", "-c:v", "copy", "-af", normalization,
                    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
                    "-movflags", "+faststart", str(rendered)], check=True)
    rendered.replace(output)


def save_checkpoint(path, data):
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as file:
        temporary = Path(file.name)
        try:
            json.dump(data, file)
            file.flush()
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)


def tts_binary():
    """The edge-tts command: TTS_BINARY from the environment or the repo .env, else edge-tts on PATH."""
    from ai_episode import local_settings
    return os.environ.get("TTS_BINARY") or local_settings().get("TTS_BINARY") or "edge-tts"


def save_vision_log(log, path):
    """Keep the vision check's scores beside the episode, so quality can be compared across runs."""
    if log:
        path.write_text(json.dumps(log, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Saved the vision scores to {path}", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    # Same setting as the Java app's narration (TTS_BINARY in the environment or the repo .env).
    parser.add_argument("--edge-tts", default=tts_binary())
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--ffprobe", default="ffprobe")
    parser.add_argument("--subtitles", action=argparse.BooleanOptionalAction, default=True,
                        help="draw timed narration captions (enabled by default)")
    parser.add_argument("--woodland", action="store_true", help="render the illustrated woodland scene")
    inputs = parser.add_mutually_exclusive_group()
    inputs.add_argument("--scene-plan", type=Path, help="render editable JSON character scene records")
    inputs.add_argument("--script", type=Path, help="UTF-8 narration for woodland mode")
    inputs.add_argument("--shot-plan", type=Path, help="woodland shot and narration pairs, one per line")
    inputs.add_argument("--topic", help="generate a woodland story and shot plan from a topic")
    inputs.add_argument("--auto-topic", action="store_true", help="pick a matching trend from YouTube")
    inputs.add_argument("--episode", type=Path,
                        help="render a staged episode.json with the Remotion engine (tools/animator)")
    parser.add_argument("--api-url", help="running main app API base for --auto-topic")
    parser.add_argument("--shots", type=int, default=48, help="number of AI-planned shots, 8–120")
    parser.add_argument("--plan-only", action="store_true", help="save the AI shot plan without rendering")
    parser.add_argument("--title", help="video title for --topic; the planner picks a format that delivers on it")
    parser.add_argument("--format", dest="video_format",
                        help="video format for --topic or --auto-topic, such as top-list or how-to (chosen by default)")
    parser.add_argument("--pack", choices=sorted(pack.id for pack in packs.of_kind(*packs.PLANNABLE)),
                        help="visual pack for --topic or --auto-topic (detected from the topic by default)")
    args = parser.parse_args()
    if args.script and not args.woodland:
        parser.error("--script requires --woodland")
    if args.plan_only and not (args.topic or args.auto_topic):
        parser.error("--plan-only requires --topic or --auto-topic")
    if (args.pack or args.video_format or args.title) and not (args.topic or args.auto_topic):
        parser.error("--pack, --format and --title require --topic or --auto-topic")
    if not 8 <= args.shots <= 120:
        parser.error("--shots must be between 8 and 120")
    # The Remotion animator (tools/animator) is the default; ILLUSTRATED_ENGINE=java keeps the old Java2D renderer
    # available until it is removed.
    engine = os.environ.get("ILLUSTRATED_ENGINE", "remotion")
    if engine not in ("java", "remotion"):
        parser.error("ILLUSTRATED_ENGINE must be java or remotion")
    if engine == "remotion" and not (args.episode or args.topic or args.auto_topic or args.shot_plan):
        parser.error("The Remotion engine renders --episode files, or stages --topic, --auto-topic and --shot-plan "
                     "scripts with the director. Use ILLUSTRATED_ENGINE=java for the other inputs.")
    output = args.output.resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    if engine == "remotion":
        import ai_episode
        ai_episode.ANIMATOR_ENGINE = True
    if engine == "remotion" and args.shot_plan:
        # A ready-made script ("shot | narration" lines): the director stages it, no script model involved.
        from director import direct
        from remotion_render import render_episode
        try:
            # Shot names only hint at graphics here; the director stages every line itself.
            beats = []
            for line in args.shot_plan.read_text(encoding="utf-8").splitlines():
                shot, separator, narration = line.partition("|")
                if line.strip():
                    beats.append((shot.strip() if separator else "scene-wide", (narration if separator else shot).strip()))
            if not beats:
                raise ValueError("The shot plan is empty")
            pack = packs.get("general")
            vision_log = []
            episode = direct(args.shot_plan.stem, beats, pack, vision_log=vision_log)
            staged = output.with_suffix(".episode.json")
            staged.write_text(json.dumps(episode, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
            print(f"Saved the staged episode to {staged}", flush=True)
            save_vision_log(vision_log, output.with_suffix(".vision.json"))
            if not args.plan_only:
                with TemporaryDirectory(prefix="animator-", dir=output.parent) as directory:
                    render_episode(staged, Path(directory), output, args)
        except ValueError as error:
            parser.exit(1, f"{error}\n")
        return

    output = args.output.resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    if args.episode:
        from remotion_render import render_episode
        try:
            with TemporaryDirectory(prefix="animator-", dir=output.parent) as directory:
                render_episode(args.episode.resolve(), Path(directory), output, args)
        except ValueError as error:
            parser.exit(1, f"{error}\n")
        return

    checkpoint_path = output.with_name(output.name + ".progress.json")
    try:
        topic = args.topic
        previous = []
        trend = None
        storage = Path(__file__).resolve().parents[2] / "storage"
        history = storage / "cache" / "illustrated-topic-history.json"
        if args.auto_topic or topic:
            options = {"general": args.auto_topic, "topic": args.topic, "shots": args.shots}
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
                latest.clear()
                latest.update(planner)
                save_checkpoint(checkpoint_path, {"options": options, "trend": trend, "planner": planner})

            persist(saved)
            pack = packs.get(args.pack or ("woodland" if args.woodland else packs.detect([topic]).id))
            character_format = pack.kind == "cast"
            print(f"Using the {pack.id} visual pack", flush=True)
            if args.video_format and args.video_format not in pack.formats:
                raise ValueError(f"The {pack.id} pack has no {args.video_format!r} format. "
                                 f"Available: {', '.join(pack.formats) or 'none'}")
            beats = generate_episode(topic, args.shots, pack=pack, saved=saved, checkpoint=persist,
                                     title=args.title, video_format=args.video_format)
            if latest.get("format"):
                pack = pack.with_format(latest["format"])
            plan = output if args.plan_only else output.with_suffix(".shots")
            plan.write_text("".join(f"{shot} | {line}\n" for shot, line in beats), encoding="utf-8")
            print(f"Saved {len(beats)} shots to {plan}", flush=True)
            if engine == "remotion":
                from director import direct
                planned = dict(latest)
                vision_log = []
                episode = direct(topic, beats, pack, title=args.title, saved=planned.get("director"),
                                 checkpoint=lambda state: persist({**planned, "director": state}),
                                 vision_log=vision_log)
                staged = plan.with_suffix(".episode.json")
                staged.write_text(json.dumps(episode, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
                print(f"Saved the staged episode to {staged}", flush=True)
                save_vision_log(vision_log, plan.with_suffix(".vision.json"))
                if args.plan_only:
                    checkpoint_path.unlink(missing_ok=True)
                    return
                from remotion_render import render_episode
                with TemporaryDirectory(prefix="animator-", dir=output.parent) as directory:
                    render_episode(staged, Path(directory), output, args)
                checkpoint_path.unlink(missing_ok=True)
                return
            if character_format:
                scenes = from_script(beats, pack)
                scene_path = plan.with_suffix(".scenes.json")
                scene_path.write_text(json.dumps(scenes, indent=2, ensure_ascii=False) + "\n")
                beats = [(render_record(scene), scene["narration"]) for scene in scenes]
            if args.plan_only:
                checkpoint_path.unlink(missing_ok=True)
                return
        elif args.scene_plan:
            beats = read_scenes(args.scene_plan)
        elif args.shot_plan:
            beats = read_shot_plan(args.shot_plan)
            if all(action.startswith("cast-") for action, _ in beats):
                beats = [(render_record(scene), scene["narration"]) for scene in from_script(beats)]
        else:
            script = args.script.read_text(encoding="utf-8") if args.script else WOODLAND_SCRIPT
            beats = plan_woodland(script) if args.woodland else BEATS
    except ValueError as error:
        parser.exit(1, f"{error}\n")
    with TemporaryDirectory(prefix="stickman-", dir=output.parent) as directory:
        render(Path(directory), output, args, beats)
    if args.auto_topic or args.topic:
        checkpoint_path.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
