"""Render a staged episode.json with the Remotion engine in tools/animator.

The animator draws the silent picture. This module narrates each scene, fits scene lengths to the voice,
adds word-timed captions, and mixes voice, music and loudness with FFmpeg, as the Java2D path does.
"""

import json
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess

import sound

ANIMATOR = Path(os.environ.get("ANIMATOR_DIR", Path(__file__).resolve().parents[1] / "animator"))
TAIL = 0.45  # seconds of picture after the last word of each scene


def animator(*args, capture=False):
    tsx = ANIMATOR / "node_modules" / ".bin" / "tsx"
    if not tsx.exists():
        raise ValueError(f"The Remotion engine is not installed. Run npm ci in {ANIMATOR}")
    return subprocess.run([str(tsx), "render.ts", *map(str, args)], cwd=ANIMATOR, check=not capture,
                          capture_output=capture, text=True)


def prepare(episode):
    """Turn the planner-friendly forms into what the animator draws, in place.

    A graphic written as {"type", "data", "heading"} is built by graphics.build (with country outlines for
    maps); an icon prop names a thing in plain words and gets the closest library icon. Every icon used is
    embedded once in episode["icons"]. Returns problems the planner can fix, in plain words.
    """
    import graphics
    import icons

    found = []
    used = set()
    for scene in episode.get("scenes", []):
        where = f"scene {scene.get('id', '?')}"
        graphic = scene.get("graphic")
        if isinstance(graphic, dict) and "data" in graphic:
            try:
                built = graphics.build(graphic.get("type"), graphic["data"], scene.get("narration", ""))
            except ValueError as error:
                found.append(f"{where}: {graphic.get('type')} graphic: {error}")
            else:
                scene["graphic"] = {**built, "heading": graphic.get("heading", "")}
        for item in (scene.get("graphic") or {}).get("items", []):
            if item.get("icon"):
                used.add(item["icon"])
        for prop in scene.get("props", []):
            if prop.get("kind") != "icon":
                continue
            wanted = prop.get("icon", "")
            name = wanted if icons.exists(wanted) else icons.resolve(wanted)
            if not name:
                found.append(f"{where}: no icon looks like {wanted!r}; name a common object")
                continue
            prop["icon"] = name
            used.add(name)
    episode["icons"] = {**episode.get("icons", {}), **{name: icons.svg(name) for name in sorted(used)}}
    return found


def problems(path):
    """Problems the animator finds in an episode file; empty when it can draw all of it."""
    result = animator("check", path, capture=True)
    try:
        return json.loads(result.stdout or result.stderr)["problems"]
    except (json.JSONDecodeError, KeyError):
        raise RuntimeError(f"The animator could not check {path}: {result.stderr.strip()}") from None


def voice_levels(ffmpeg, voice):
    """Voice loudness 24 times a second (0..1), which drives the speaking character's mouth."""
    result = subprocess.run([ffmpeg, "-v", "error", "-i", str(voice), "-af",
                             "aresample=24000,asetnsamples=n=1000:p=0,astats=metadata=1:reset=1,"
                             "ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-",
                             "-f", "null", "-"], capture_output=True, text=True, check=True)
    levels = []
    for row in result.stdout.splitlines():
        if row.startswith("lavfi.astats.Overall.RMS_level="):
            value = row.split("=", 1)[1]
            decibels = -90.0 if value in ("-inf", "inf", "nan") else float(value)
            levels.append(round(min(1.0, max(0.0, (decibels + 42) / 26)), 3))
    return levels


def captions(timeline):
    rows = []
    for row in timeline.read_text(encoding="utf-8").splitlines():
        start, end, *lines = row.split("\t")
        rows.append({"start": float(start), "end": float(end), "lines": two_lines(lines)})
    return rows


def two_lines(lines):
    """Caption boxes hold two lines; a longer page is rewrapped into two balanced lines, never cut short."""
    lines = [line for line in lines if line.strip()]
    if len(lines) <= 2:
        return lines
    words = " ".join(lines).split()
    total = sum(len(word) + 1 for word in words)
    used = 0
    for index, word in enumerate(words):
        used += len(word) + 1
        if used >= total / 2:
            return [" ".join(words[:index + 1]), " ".join(words[index + 1:])]
    return [" ".join(words)]


def render_episode(source, work, output, args):
    from preview import caption_timeline  # imported here: preview imports this module lazily

    episode = json.loads(Path(source).read_text(encoding="utf-8"))
    found = prepare(episode)
    if found:
        raise ValueError("The episode needs fixing:\n  " + "\n  ".join(found))
    prepared = work / "prepared.json"
    prepared.write_text(json.dumps(episode, ensure_ascii=False), encoding="utf-8")
    found = problems(prepared)
    if found:
        raise ValueError("The animator cannot draw this episode:\n  " + "\n  ".join(found))
    scenes = episode["scenes"]

    def narrate(index):
        text = scenes[index].get("narration", "").strip()
        if not text:
            return None
        voice = work / f"voice-{index}.mp3"
        subtitles = ["--write-subtitles", str(voice.with_suffix(".srt"))] if args.subtitles else []
        subprocess.run([args.edge_tts, "--voice", "en-US-AvaMultilingualNeural", "--rate=-4%",
                        "--text", text, "--write-media", str(voice), *subtitles], check=True)
        if args.subtitles:
            caption_timeline(voice.with_suffix(".srt"), voice.with_suffix(".tsv"), text)
        return voice

    with ThreadPoolExecutor(max_workers=3) as pool:
        voices = list(pool.map(narrate, range(len(scenes))))

    for scene, voice in zip(scenes, voices):
        if voice is None:
            continue
        spoken = float(subprocess.check_output(
            [args.ffprobe, "-v", "error", "-show_entries", "format=duration",
             "-of", "default=nw=1:nk=1", str(voice)], text=True))
        # The planned length is a minimum: the scene never cuts off its own narration.
        scene["duration"] = round(max(scene["duration"], spoken + TAIL), 3)
        if args.subtitles:
            scene["captions"] = captions(voice.with_suffix(".tsv"))
        if scene.get("speaker"):
            scene["voice_levels"] = voice_levels(args.ffmpeg, voice)
    staged = work / "episode.json"
    staged.write_text(json.dumps(episode, ensure_ascii=False), encoding="utf-8")

    picture = work / "picture.mp4"
    animator("video", staged, picture)

    fps = episode.get("fps", 24)
    library = sound.render(args.ffmpeg, work) if sound.enabled() else None
    segments, elapsed = [], 0.0
    for index, (scene, voice) in enumerate(zip(scenes, voices)):
        start = round(elapsed * fps)
        elapsed += scene["duration"]
        length = (round(elapsed * fps) - start) / fps
        segment = work / f"audio-{index}.wav"
        # The same plucked arpeggio bed as the Java2D path, kept in musical time across cuts.
        root = (146.83, 174.61, 130.81)[min(2, 3 * index // len(scenes))]
        clock = f"(t+{start / fps:.6f})"
        notes = "+".join(f"sin(2*PI*{root * ratio:.4f}*{clock})*exp(-3*mod({clock}+{phase},1.6))"
                         for ratio, phase in ((1, 0), (1.5, .8), (2.5, .4)))
        fade_in = 1 if index == 0 else .12
        fade_out = 1 if index == len(scenes) - 1 else .12
        if library and sound.tense(scene):
            # Fights, chases and fear: a low pulsing drone an octave under the bed.
            notes += f"+0.8*sin(2*PI*{root / 2:.4f}*{clock})*(0.6+0.4*sin(2*PI*0.7*{clock}))"
        bed = (f"aevalsrc='0.014*({notes})':s=48000:d={length},"
               f"afade=t=in:d={fade_in},afade=t=out:st={max(0, length - fade_out)}:d={fade_out}")
        cues = sound.cues(scene) if library else []
        if voice:
            inputs = ["-i", str(voice), "-f", "lavfi", "-i", bed]
            extra, graph, sfx = sound.mix_inputs(cues, library, 2)
            mixing = ("[0:a]aresample=48000,apad[voice];[voice]asplit[v][key];"
                      "[1:a][key]sidechaincompress=threshold=0.018:ratio=5:attack=20:release=280[ducked];"
                      + (f"{graph};[v][ducked]{sfx}amix=inputs=3:normalize=0[out]" if sfx else
                         "[v][ducked]amix=inputs=2:normalize=0[out]"))
        else:
            inputs = ["-f", "lavfi", "-i", bed]
            extra, graph, sfx = sound.mix_inputs(cues, library, 1)
            mixing = f"{graph};[0:a]{sfx}amix=inputs=2:normalize=0[out]" if sfx else "[0:a]anull[out]"
        inputs += extra
        subprocess.run([args.ffmpeg, "-v", "error", "-y", *inputs, "-filter_complex", mixing, "-map", "[out]",
                        "-t", f"{length:.6f}", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(segment)],
                       check=True)
        segments.append(segment)
        print(f"Mixed audio for scene {scene['id']}: {length:.2f}s"
              + (f", sounds {', '.join(name for _, name in cues)}" if cues else ""), flush=True)

    manifest = work / "audio.txt"
    manifest.write_text("".join(f"file '{segment.name}'\n" for segment in segments))
    mixed = work / "sound.wav"
    subprocess.run([args.ffmpeg, "-v", "error", "-y", "-f", "concat", "-i", str(manifest), "-c", "copy", str(mixed)],
                   check=True)

    target = "loudnorm=I=-14:TP=-1.7:LRA=7"
    analysis = subprocess.run([args.ffmpeg, "-nostats", "-i", str(mixed), "-af", target + ":print_format=json",
                               "-f", "null", "-"], capture_output=True, text=True, check=True)
    levels, _ = json.JSONDecoder().raw_decode(analysis.stderr[analysis.stderr.rindex("{"):])
    normalization = (f"{target}:measured_I={levels['input_i']}:measured_TP={levels['input_tp']}"
                     f":measured_LRA={levels['input_lra']}:measured_thresh={levels['input_thresh']}"
                     f":offset={levels['target_offset']}:linear=true")
    rendered = work / "preview.mp4"
    subprocess.run([args.ffmpeg, "-v", "error", "-y", "-i", str(picture), "-i", str(mixed),
                    "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-af", normalization,
                    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-shortest",
                    "-movflags", "+faststart", str(rendered)], check=True)
    rendered.replace(output)


if __name__ == "__main__":
    import sys

    if len(sys.argv) != 4 or sys.argv[1] != "prepare":
        sys.exit("usage: remotion_render.py prepare <episode.json> <prepared.json>")
    data = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
    issues = prepare(data)
    Path(sys.argv[3]).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    if issues:
        sys.exit("\n".join(issues))
