"""Original-audio soundbites: an important speech heard in its own voice (docs/plan-female-narrator-framed-media-soundbites.md,
section 4).

A soundbite is a topic beat whose `say` is empty and whose one show is a YouTube clip with `audio: "original"`, `start`
and `duration` (4 to 15 s). The compiler times the beat from the clip; the narration pauses because the beat has no
line; the audio mix (remotion_render.mix_episode_audio) plays the excerpt's own sound in place of the voice and the
music bed ducks out under it (sound.music_levels). Subtitles come from the speech recogniser the narration aligner
already uses (align.py: mlx-whisper in storage/cache/align-venv, or faster-whisper); Hindi speech gets English lines
from Whisper's translate mode, with the spoken line shown small above. Lines written in the topic (`subtitles`)
replace the recogniser.

Limits (also checked by the topic schema, tools/animator/src/spec/soundbite.ts): at most 3 soundbites per episode and
15 s each; one source video gives at most 20 s per episode, soundbites included (clips.YOUTUBE_TOTAL).

Run the recogniser alone:  python3 soundbites.py <excerpt.wav> <en|hi>
"""
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

import align

MIN_SECONDS, MAX_SECONDS, PER_EPISODE = 4, 15, 3
# The base model the narration aligner uses is too weak for Hindi and for translating it; small is still free and local.
MODEL = "mlx-community/whisper-small-mlx"
LINE_CHARS = 84     # one subtitle: two lines of about 42 characters
LINE_MIN = 0.8      # seconds a subtitle stays up at least
EDGE_FADE = 0.04    # seconds of fade at each end of the excerpt's sound, so the cut never clicks


class SoundbiteError(ValueError):
    pass


def is_soundbite(scene):
    return bool((scene.get("clip") or {}).get("soundbite"))


def is_soundbite_show(show):
    return show.get("type") == "clip" and show.get("audio") == "original"


def record(show):
    """The soundbite's lower-third fields from its topic show; the compiler adds the audio and the lines."""
    fields = {"speaker": show["speaker"], "language": show.get("language", "en")}
    if show.get("moment"):
        fields["moment"] = show["moment"]
    return fields


# --- Subtitles -----------------------------------------------------------------------------------------------------

def written_lines(subtitles, duration):
    """Subtitles written in the topic ([{at, text, original?}]) as timed lines: each holds until the next one."""
    lines = []
    for index, entry in enumerate(subtitles):
        end = subtitles[index + 1]["at"] if index + 1 < len(subtitles) else duration
        line = {"start": round(entry["at"], 3), "end": round(min(end, duration), 3), "text": entry["text"].strip()}
        if entry.get("original"):
            line["original"] = entry["original"].strip()
        if line["end"] > line["start"]:
            lines.append(line)
    return lines


def _chunks(text, limit):
    """Words of `text` gathered into pieces of at most `limit` characters (a longer single word stands alone)."""
    pieces, current = [], ""
    for word in text.split():
        joined = f"{current} {word}".strip()
        if current and len(joined) > limit:
            pieces.append(current)
            current = word
        else:
            current = joined
    return pieces + ([current] if current else [])


def _split_words(text, count):
    """`text` cut into `count` pieces of about equal word count."""
    words = text.split()
    if count <= 1 or len(words) <= 1:
        return [text.strip()] + [""] * (count - 1)
    bounds = [round(i * len(words) / count) for i in range(count + 1)]
    return [" ".join(words[a:b]) for a, b in zip(bounds, bounds[1:])]


def timed_lines(segments, duration, originals=()):
    """Readable subtitles from recogniser segments ([{start, end, text}]): long segments are cut into lines of at most
    LINE_CHARS characters, timed by their share of the characters; each line gets the spoken (original) segment it
    overlaps most, cut to match."""
    lines = []
    for segment in segments:
        text = " ".join(str(segment.get("text", "")).split())
        start, end = max(0.0, float(segment["start"])), min(duration, float(segment["end"]))
        if not text or end <= start:
            continue
        overlap = lambda other: min(end, other["end"]) - max(start, other["start"])
        spoken = max(originals, key=overlap, default=None)
        spoken = " ".join(spoken["text"].split()) if spoken and overlap(spoken) > 0 else ""
        pieces = _chunks(text, LINE_CHARS)
        said = _split_words(spoken, len(pieces)) if spoken else [""] * len(pieces)
        total, cursor = sum(len(piece) for piece in pieces), start
        for piece, original in zip(pieces, said):
            span = (end - start) * len(piece) / total
            line = {"start": round(cursor, 3), "end": round(cursor + span, 3), "text": piece}
            if original:
                line["original"] = original
            lines.append(line)
            cursor += span
    # Keep each line up long enough to read, without running into the next one or past the clip.
    for index, line in enumerate(lines):
        following = lines[index + 1]["start"] if index + 1 < len(lines) else duration
        line["end"] = round(min(max(line["end"], line["start"] + LINE_MIN), following, duration), 3)
    return [line for line in lines if line["end"] > line["start"]]


def model():
    return os.environ.get("SOUNDBITE_MODEL", MODEL)


def recognise(audio, language, *, python=None):
    """{"segments": [...], "originals": [...]} heard in the excerpt. English is transcribed; Hindi is translated to
    English (segments) and transcribed in Hindi (originals). Cached beside the audio by language and model."""
    audio = Path(audio)
    key = hashlib.sha256(f"{language}\n{model()}".encode()).hexdigest()[:16]
    cache = audio.with_name(f"{audio.stem}.{key}.lines.json")
    if cache.is_file():
        try:
            return json.loads(cache.read_text(encoding="utf-8"))
        except ValueError:
            pass
    python = python or align.aligner_python()
    if not python:
        raise SoundbiteError("no speech recogniser for the subtitles; install one (see tools/stickman/align.py) or "
                             "write the soundbite's subtitles in the topic")
    try:
        done = subprocess.run([python, str(Path(__file__).resolve()), str(audio), language], check=True,
                              capture_output=True, text=True, timeout=900)
        heard = json.loads(done.stdout.strip().splitlines()[-1])
    except (OSError, subprocess.SubprocessError, ValueError, IndexError) as error:
        detail = getattr(error, "stderr", "") or str(error)
        raise SoundbiteError(f"the speech recogniser failed on the soundbite: {detail.strip()[-300:]}") from None
    cache.write_text(json.dumps(heard, ensure_ascii=False), encoding="utf-8")
    return heard


def _segments(audio, task, language):
    name = model()
    try:
        import mlx_whisper

        result = mlx_whisper.transcribe(str(audio), path_or_hf_repo=name, task=task, language=language,
                                        condition_on_previous_text=False)
        return [{"start": s["start"], "end": s["end"], "text": s["text"].strip()} for s in result["segments"]]
    except ImportError:
        from faster_whisper import WhisperModel

        size = name if "/" not in name else "small"
        found, _ = WhisperModel(size, compute_type="int8").transcribe(str(audio), task=task, language=language,
                                                                      condition_on_previous_text=False)
        return [{"start": s.start, "end": s.end, "text": s.text.strip()} for s in found]


def recognise_cli(audio, language):
    if language == "en":
        heard = {"segments": _segments(audio, "transcribe", "en"), "originals": []}
    else:
        heard = {"segments": _segments(audio, "translate", language),
                 "originals": _segments(audio, "transcribe", language)}
    print(json.dumps(heard, ensure_ascii=False))


def subtitle_lines(show, audio, duration, *, recogniser=None):
    """The soundbite's subtitles: the topic's own, or the recogniser's."""
    if show.get("subtitles"):
        return written_lines(show["subtitles"], duration)
    heard = (recogniser or recognise)(audio, show.get("language", "en"))
    lines = timed_lines(heard.get("segments", []), duration, heard.get("originals", []))
    if not lines:
        raise SoundbiteError("the speech recogniser heard no words in the soundbite; check its start, or write its "
                             "subtitles in the topic")
    return lines


# --- Compiling and timing ------------------------------------------------------------------------------------------

def attach(scene, show, prepared, cache_folder, *, recogniser=None):
    """Fill a compiled soundbite scene from its prepared excerpt (clips.prepare_youtube with audio=True)."""
    audio_src = prepared.pop("_audio_src")
    clip = scene["clip"]
    clip.update(prepared)
    clip["audio"] = "original"
    clip.pop("caption", None)
    duration = float(clip["display_seconds"])
    bite = record(show)
    bite["audio_src"] = audio_src
    bite["lines"] = subtitle_lines(show, Path(cache_folder) / Path(audio_src).name, duration, recogniser=recogniser)
    clip["soundbite"] = bite
    scene["duration"] = round(duration, 3)
    return scene


def settle(episode):
    """Soundbites keep their exact length and stand apart: plain cuts in and out, no L-cut across them (the next
    picture must not arrive under the speech, nor the soundbite under the narrator's last words). Returns their ids."""
    scenes = episode["scenes"]
    found = []
    for index, scene in enumerate(scenes):
        if not is_soundbite(scene):
            continue
        found.append(scene["id"])
        scene["duration"] = round(float(scene["clip"]["display_seconds"]), 3)
        scene["narration"] = ""
        scene["transition_in"] = "cut"
        for key in ("lead", "captions", "words", "hold"):
            scene.pop(key, None)
        if index + 1 < len(scenes):
            scenes[index + 1]["transition_in"] = "cut"
            scenes[index + 1].pop("lead", None)
    return found


def limit_problems(episode):
    """The episode-wide soundbite limits, for a compiled episode."""
    problems = []
    bites = [scene for scene in episode["scenes"] if is_soundbite(scene)]
    if len(bites) > PER_EPISODE:
        problems.append(f"{len(bites)} soundbites; an episode plays at most {PER_EPISODE}")
    for scene in bites:
        seconds = float(scene["clip"].get("display_seconds") or 0)
        if not MIN_SECONDS <= seconds <= MAX_SECONDS + 1e-9:
            problems.append(f"soundbite {scene['id']} lasts {seconds:.1f} s; a soundbite lasts {MIN_SECONDS} to "
                            f"{MAX_SECONDS} s")
    return problems


# --- The audio mix -------------------------------------------------------------------------------------------------

def stem(ffmpeg, audio, out, length, voice_level):
    """The excerpt's sound as the scene's voice track: brought to the narration's loudness, faded at its edges and
    padded or cut to the scene's length."""
    import sound

    gain = sound.level_gain(sound.integrated_level(ffmpeg, audio), voice_level)
    fade = min(EDGE_FADE, length / 4)
    subprocess.run([ffmpeg, "-v", "error", "-y", "-i", str(audio), "-af",
                    f"aresample=48000,volume={gain:.6f},afade=t=in:d={fade:.3f},"
                    f"afade=t=out:st={max(0.0, length - fade):.6f}:d={fade:.3f},apad",
                    "-t", f"{length:.6f}", "-ac", "1", "-c:a", "pcm_s16le", str(out)], check=True)
    return out


if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[2] not in ("en", "hi"):
        sys.exit("usage: soundbites.py <excerpt.wav> <en|hi>")
    recognise_cli(sys.argv[1], sys.argv[2])
