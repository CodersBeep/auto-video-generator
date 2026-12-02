"""Render a staged episode.json with the Remotion engine in tools/animator.

The animator draws the silent picture. This module narrates each scene, fits scene lengths to the voice,
adds word-timed captions, and mixes voice, music and loudness with FFmpeg, as the Java2D path does.
"""

import json
import os
import re
import shutil
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess

import packaging
import patterns
import performance
import sound

ANIMATOR = Path(os.environ.get("ANIMATOR_DIR", Path(__file__).resolve().parents[1] / "animator"))
TAIL = 0.45  # seconds of picture after the last word of each scene
VOICE, RATE = "en-US-AvaMultilingualNeural", "-4%"
SPEAK = Path(__file__).resolve().parent / "speak.py"
# After a scene's key action lands, the picture holds this long on the result (Thrym on the floor), even when the
# line ends sooner; a scene grows by at most MAX_HOLD for it.
HOLD = {"strike": 1.3, "fight": 1.0, "fall": 1.1}
MAX_HOLD = 1.5


def tts_python(binary):
    """The interpreter that owns the edge-tts command (its shebang), so speak.py can import edge_tts."""
    path = shutil.which(binary) or binary
    try:
        with open(path, "rb") as script:
            first = script.readline().decode("utf-8", "replace")
    except OSError:
        return sys.executable
    if not first.startswith("#!") or "python" not in first:
        return sys.executable
    parts = first[2:].split()
    return parts[1] if Path(parts[0]).name == "env" and len(parts) > 1 else parts[0]


def speak(binary, text, voice):
    """Narrate with word timings: [[start, end, word]], or None when the edge-tts library cannot be run."""
    timings = voice.with_suffix(".words.json")
    try:
        subprocess.run([tts_python(binary), str(SPEAK), VOICE, RATE, text, str(voice), str(timings)], check=True,
                       capture_output=True, timeout=180)
        words = json.loads(timings.read_text(encoding="utf-8"))
    except (OSError, subprocess.SubprocessError, ValueError) as error:
        print(f"Word timings unavailable ({type(error).__name__}); narrating without them", flush=True)
        return None
    return words if words and voice.exists() and voice.stat().st_size else None


def sentence_subtitles(words, text, path):
    """An SRT with one cue per sentence from the word timings, the shape caption_timeline expects."""
    def stamp(seconds):
        ms = round(seconds * 1000)
        return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"

    sentences = [s for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s]
    counts = [len(s.split()) for s in sentences]
    if sum(counts) != len(words):  # the voice read a number or symbol as several words: one cue for the line
        sentences, counts = [text.strip()], [len(words)]
    blocks, at = [], 0
    for number, (sentence, count) in enumerate(zip(sentences, counts), 1):
        chunk = words[at:at + count]
        at += count
        blocks.append(f"{number}\n{stamp(chunk[0][0])} --> {stamp(chunk[-1][1])}\n{sentence}\n")
    path.write_text("\n".join(blocks), encoding="utf-8")


# Caption pages: short enough to read at a glance, broken where the voice breaks.
PAGE_WORDS = 6
# A page may end before these words (the phrase that follows starts with them).
JOINERS = {"and", "but", "or", "so", "because", "while", "when", "until", "which", "who", "that", "with", "to", "for",
           "from", "into", "in", "on", "at", "by", "of", "as", "if", "then", "than", "after", "before", "where"}
# Words that lean on the next one: a page never ends on them ("guards their / whole world").
BINDERS = JOINERS | {"the", "a", "an", "their", "his", "her", "its", "our", "my", "your", "this", "these", "those",
                     "whole", "every", "each", "some", "no", "is", "was", "are", "were", "has", "have", "had", "will",
                     "would", "can", "could", "not", "very", "toward", "towards", "over", "under", "through",
                     "about", "against", "between", "without", "across", "onto", "upon", "great", "mighty"}


def word_captions(words, narration):
    """Caption pages from the voice's word timings: at most PAGE_WORDS words, breaking at a sentence end, then at
    a comma, then before a joining word, and never leaving one word alone on a page.

    Each page is {"start", "end", "lines": [text], "words": [{"t", "text"}]} for the highlighted current word.
    """
    spoken = str(narration or "").split()
    texts = spoken if len(spoken) == len(words) else [w[2] for w in words]
    def strength(i):
        """How good a break after word i is (higher is better)."""
        if i >= len(texts) - 1:
            return 5
        word, following = texts[i], re.sub(r"[^\w]", "", texts[i + 1].lower())
        bare = re.sub(r"[^\w']", "", word.lower())
        if re.search(r"[.!?][\"')\]]*$", word):
            return 4
        if re.search(r"[,;:\u2014-][\"')\]]*$", word):
            return 3
        if bare in BINDERS or bare.endswith("'") or bare.endswith("'s"):
            return -1
        if following in JOINERS:
            return 2
        return 1 if words[i + 1][0] - words[i][1] > 0.25 else 0  # a pause in the voice

    pages, start = [], 0
    while start < len(texts):
        left = len(texts) - start
        if left <= PAGE_WORDS:
            end = len(texts)
        else:
            # Best break among page lengths 2..PAGE_WORDS that leaves at least two words for the next page.
            options = [n for n in range(2, PAGE_WORDS + 1) if left - n >= 2] or [PAGE_WORDS]
            sentence = [n for n in options if strength(start + n - 1) >= 4]
            target = left / -(-left // PAGE_WORDS)  # even pages: 8 words read as 4 + 4, not 6 + 2
            best = max(options, key=lambda n: (strength(start + n - 1), -abs(n - target)))
            end = start + (sentence[0] if sentence else best)
        pages.append((start, end))
        start = end
    out = []
    for number, (a, b) in enumerate(pages):
        finish = pages[number + 1][0] if number + 1 < len(pages) else None
        out.append({"start": round(words[a][0], 3),
                    "end": round(words[finish][0] if finish is not None else words[b - 1][1] + TAIL, 3),
                    "lines": [" ".join(texts[a:b])],
                    "words": [{"t": round(words[i][0], 3), "text": texts[i]} for i in range(a, b)]})
    if out:
        out[0]["start"] = 0.0  # the first page is up as the scene starts
    return out


def _token(word):
    return re.sub(r"[^\w]", "", str(word).casefold())


def retime(scene, words):
    """Move a scene's choreography so its key action lands on the word that names it, as the voice says it.

    The whole timeline and camera shift together, so the wind-up still comes before the blow. A strike with no
    room for its wind-up before the word swings faster; a key moment late in the line lengthens the scene so the
    result is held on screen (up to MAX_HOLD).
    """
    key = scene.get("key")
    if not key or not words:
        return False
    wanted = _token(key.get("word"))
    span = next(((start, end) for start, end, word in words if _token(word) == wanted), None)
    if span is None:
        return False
    # The blow lands on the word's stressed beat, just after it starts, not on its first instant.
    spoken = round(span[0] + min(0.2, (span[1] - span[0]) / 2), 3)
    delta = spoken - key["t"]
    timeline = scene.get("timeline", [])
    lead = next((a for a in timeline if a["do"] == "strike" and abs(
        a["t"] + patterns.STRIKE_IMPACT * a.get("duration", patterns.STRIKE_LENGTH) - key["t"]) < 0.06), None)
    for action in timeline:
        action["t"] = round(action["t"] + delta, 2)
        if action["t"] < 0:
            if action is lead:
                action["duration"] = round(max(0.7, spoken / patterns.STRIKE_IMPACT), 2)
            elif "duration" in action:
                action["duration"] = round(max(0.2, action["duration"] + action["t"]), 2)
            action["t"] = 0.0
    camera = scene.get("camera", [])
    for camera_key in camera[1:]:
        camera_key["t"] = round(max(0.0, camera_key["t"] + delta), 2)
    opening = [k for k in camera if k["t"] <= 0.05]
    if len(opening) > 1:  # keys moved to the start: the last one is the opening framing
        camera[:] = [opening[-1]] + [k for k in camera if k["t"] > 0.05]
        camera[0]["t"] = 0
    needed = max([spoken + HOLD.get(key.get("pattern"), 0.6)] + [a["t"] + 0.3 for a in timeline]
                 + [k["t"] + 0.3 for k in camera])
    scene["duration"] = round(max(scene["duration"], min(needed, scene["duration"] + MAX_HOLD)), 3)
    scene["timeline"] = [a for a in timeline if a["t"] < scene["duration"] - 0.05]
    scene["camera"] = [k for k in camera if k["t"] < scene["duration"] - 0.05] or camera[:1]
    key["t"] = round(spoken, 2)
    return True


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
        words = speak(args.edge_tts, text, voice)
        if words is None:
            subtitles = ["--write-subtitles", str(voice.with_suffix(".srt"))] if args.subtitles else []
            subprocess.run([args.edge_tts, "--voice", VOICE, f"--rate={RATE}",
                            "--text", text, "--write-media", str(voice), *subtitles], check=True)
        elif args.subtitles:
            sentence_subtitles(words, text, voice.with_suffix(".srt"))
        if args.subtitles:
            caption_timeline(voice.with_suffix(".srt"), voice.with_suffix(".tsv"), text)
        return voice, words

    with ThreadPoolExecutor(max_workers=3) as pool:
        narrated = list(pool.map(narrate, range(len(scenes))))
    voices = [item[0] if item else None for item in narrated]

    for scene, item in zip(scenes, narrated):
        if item is None:
            continue
        voice, words = item
        spoken = float(subprocess.check_output(
            [args.ffprobe, "-v", "error", "-show_entries", "format=duration",
             "-of", "default=nw=1:nk=1", str(voice)], text=True))
        # The planned length is a minimum: the scene never cuts off its own narration.
        scene["duration"] = round(max(scene["duration"], spoken + TAIL), 3)
        if words:
            scene["words"] = words  # kept for captions and lip-sync
            if retime(scene, words):
                print(f"Timed {scene['id']}'s {scene['key'].get('pattern')} to \"{scene['key']['word']}\" "
                      f"at {scene['key']['t']:.2f}s", flush=True)
            # After the retime, which moves the choreography: these cues are already on their words.
            acted = performance.cue(scene, words)
            if acted:
                print(f"Acting in {scene['id']}: {'; '.join(acted)}", flush=True)
        if args.subtitles:
            scene["captions"] = word_captions(words, scene.get("narration")) if words \
                else captions(voice.with_suffix(".tsv"))
        if scene.get("speaker"):
            scene["voice_levels"] = voice_levels(args.ffmpeg, voice)
    if os.environ.get("PACKAGING", "1") != "0":
        # A cold open on the climax and a bright end card; both are silent under the music bed.
        by_id = {scene["id"]: voice for scene, voice in zip(scenes, voices)}
        added = packaging.package(scenes, getattr(args, "title", None) or episode.get("title"))
        voices = [by_id.get(scene["id"]) for scene in scenes]
        print(f"Packaged the episode: {', '.join(added)}", flush=True)
    staged = work / "episode.json"
    staged.write_text(json.dumps(episode, ensure_ascii=False), encoding="utf-8")

    picture = work / "picture.mp4"
    animator("video", staged, picture)

    fps = episode.get("fps", 24)
    library = sound.render(args.ffmpeg, work) if sound.enabled() else None
    segments, elapsed = [], 0.0
    music_moods, piece_start = sound.moods(scenes), 0.0
    for index, (scene, voice) in enumerate(zip(scenes, voices)):
        start = round(elapsed * fps)
        elapsed += scene["duration"]
        length = (round(elapsed * fps) - start) / fps
        segment = work / f"audio-{index}.wav"
        # Music in the scene's mood, played on the episode clock so it flows across cuts, with the place's ambience.
        # A new mood starts its piece from the top; so does the end card, landing on the piece's opening chord.
        if index and (music_moods[index] != music_moods[index - 1] or scene.get("card")):
            piece_start = start / fps
        bed, music_mood = sound.bed(args.ffmpeg, work, index, len(scenes), start / fps, length, scene,
                                    music_moods[index], start / fps - piece_start)
        cues = sound.cues(scene) if library else []
        if voice:
            inputs = ["-i", str(voice), "-i", str(bed)]
            extra, graph, sfx = sound.mix_inputs(cues, library, 2)
            mixing = ("[0:a]aresample=48000,apad[voice];[voice]asplit[v][key];"
                      "[1:a][key]sidechaincompress=threshold=0.018:ratio=5:attack=20:release=280[ducked];"
                      + (f"{graph};[v][ducked]{sfx}amix=inputs=3:normalize=0[out]" if sfx else
                         "[v][ducked]amix=inputs=2:normalize=0[out]"))
        else:
            inputs = ["-i", str(bed)]
            extra, graph, sfx = sound.mix_inputs(cues, library, 1)
            mixing = f"{graph};[0:a]{sfx}amix=inputs=2:normalize=0[out]" if sfx else "[0:a]anull[out]"
        inputs += extra
        subprocess.run([args.ffmpeg, "-v", "error", "-y", *inputs, "-filter_complex", mixing, "-map", "[out]",
                        "-t", f"{length:.6f}", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(segment)],
                       check=True)
        segments.append(segment)
        print(f"Mixed audio for scene {scene['id']}: {length:.2f}s, {music_mood} music"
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
