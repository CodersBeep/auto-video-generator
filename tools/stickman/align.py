"""Word timings for narration that comes without them (Google Cloud Text-to-Speech), by forced alignment against the known script.

A small local Whisper model (mlx-whisper on Apple Silicon, or faster-whisper) listens to the take and returns the
words it heard with times. Those words are matched onto the words of the script we sent (difflib, on normalised
tokens); script words the model missed or misheard get times interpolated between their matched neighbours, so the
result always has exactly one [start, end, word] per whitespace word of the script.

Whisper is optional: this module imports without it. Install once (free, local):

    /opt/homebrew/bin/python3.11 -m venv storage/cache/align-venv
    storage/cache/align-venv/bin/pip install mlx-whisper        # Apple Silicon; or: faster-whisper

The model (mlx-community/whisper-base-mlx, ~150 MB) downloads on first use. NARRATION_ALIGN_PYTHON names another
interpreter that has one of the two packages; NARRATION_ALIGN_MODEL another model repo or size.
"""

import difflib
import json
import os
import re
import subprocess
import sys
from pathlib import Path
import repo_paths

ROOT = Path(__file__).resolve().parents[2]
VENV_PYTHON = repo_paths.CACHE_ROOT / "align-venv" / "bin" / "python"
MODEL = "mlx-community/whisper-base-mlx"
MIN_MATCH = .6  # share of script words the recogniser must have heard for the alignment to be trusted


class AlignmentError(RuntimeError):
    pass


def _token(text):
    return re.sub(r"[^a-z0-9]", "", str(text).lower())


def script_words(text):
    """The words of the script, one per whitespace token (what captions and subtitles count)."""
    return str(text).split()


def map_words(script, heard):
    """[[start, end, word]] for every script word, from heard = [[start, end, word]] (the recogniser's words).

    Matched words take the heard times; runs of unmatched words are spread over the gap between their matched
    neighbours in proportion to their length. Raises AlignmentError when too little of the script was heard.
    """
    script = list(script)
    if not script:
        return []
    keys = [_token(w) for w in script]
    hears = [(h, _token(h[2])) for h in heard if _token(h[2])]
    if not hears:
        raise AlignmentError("the recogniser heard no words")
    matcher = difflib.SequenceMatcher(None, keys, [t for _, t in hears], autojunk=False)
    times = [None] * len(script)
    for a, b, size in matcher.get_matching_blocks():
        for k in range(size):
            if keys[a + k]:
                times[a + k] = (hears[b + k][0][0], hears[b + k][0][1])
    counted = [i for i, key in enumerate(keys) if key]
    matched = sum(1 for i in counted if times[i])
    if not counted or matched < MIN_MATCH * len(counted):
        raise AlignmentError(f"only {matched} of {len(counted)} script words were heard in the take")
    start_all, end_all = hears[0][0][0], hears[-1][0][1]
    i = 0
    while i < len(script):
        if times[i]:
            i += 1
            continue
        j = i
        while j < len(script) and not times[j]:
            j += 1
        left = times[i - 1][1] if i else start_all
        right = times[j][0] if j < len(script) else end_all
        right = max(right, left)
        weights = [max(1, len(_token(w))) for w in script[i:j]]
        total, cursor = sum(weights), left
        for k, weight in zip(range(i, j), weights):
            span = (right - left) * weight / total
            times[k] = (cursor, cursor + span)
            cursor += span
        i = j
    words, previous = [], 0.0
    for (a, b), word in zip(times, script):
        a = max(a, previous)
        b = max(b, a)
        words.append([round(a, 3), round(b, 3), word])
        previous = a
    return words


def snap_words(words, silences):
    """Pull word edges out of the silences the audio really has (whisper lets a word run into the pause after it).

    `silences` is [(start, end)]. A word that starts inside a silence starts where the silence ends; one that ends
    inside a silence ends where it starts. A word is never moved before the previous word's start or shortened to
    nothing.
    """
    out, previous = [], 0.0
    for a, b, word in words:
        start, end = a, b
        for low, high in silences:
            if low - .12 <= start < high - .02:
                start = high
            if low + .02 < end < high - .02 and low > start + .04:
                end = low
        if end < start or start < previous:
            start, end = max(a, previous), max(b, a, previous)
        out.append([round(start, 3), round(end, 3), word])
        previous = start
    return out


def silences(ffmpeg, audio, noise="-38dB", length=.15):
    """[(start, end)] of the quiet stretches in an audio file, from ffmpeg's silencedetect."""
    done = subprocess.run([ffmpeg, "-hide_banner", "-i", str(audio), "-af", f"silencedetect=noise={noise}:d={length}",
                           "-f", "null", "-"], capture_output=True, text=True)
    starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", done.stderr)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", done.stderr)]
    return list(zip(starts, ends))


def aligner_python():
    """The interpreter that can run a recogniser, or None."""
    chosen = os.environ.get("NARRATION_ALIGN_PYTHON")
    if chosen:
        return chosen
    if VENV_PYTHON.is_file():
        return str(VENV_PYTHON)
    for name in ("mlx_whisper", "faster_whisper"):
        try:
            __import__(name)
            return sys.executable
        except ImportError:
            continue
    return None


def recognise(audio, python=None):
    """Words heard in the audio file: [[start, end, word]]. Runs recognise_cli in the aligner's interpreter."""
    python = python or aligner_python()
    if not python:
        raise AlignmentError("no speech recogniser found; install one: python3.11 -m venv storage/cache/align-venv "
                             "&& storage/cache/align-venv/bin/pip install mlx-whisper (see tools/stickman/align.py)")
    try:
        done = subprocess.run([python, str(Path(__file__).resolve()), str(audio)], check=True, capture_output=True,
                              text=True, timeout=900)
        return json.loads(done.stdout.strip().splitlines()[-1])
    except (OSError, subprocess.SubprocessError, ValueError, IndexError) as error:
        detail = getattr(error, "stderr", "") or str(error)
        raise AlignmentError(f"the speech recogniser failed: {detail.strip()[-300:]}") from None


def align(text, audio, python=None):
    """One [start, end, word] per whitespace word of the text, timed against the audio."""
    return map_words(script_words(text), recognise(audio, python))


def recognise_cli(audio):
    model = os.environ.get("NARRATION_ALIGN_MODEL", MODEL)
    words = []
    try:
        import mlx_whisper
        result = mlx_whisper.transcribe(str(audio), path_or_hf_repo=model, word_timestamps=True, language="en",
                                        condition_on_previous_text=False)
        for segment in result["segments"]:
            words += [[w["start"], w["end"], w["word"].strip()] for w in segment.get("words", [])]
    except ImportError:
        from faster_whisper import WhisperModel
        size = model if "/" not in model else "base.en"
        segments, _ = WhisperModel(size, compute_type="int8").transcribe(str(audio), word_timestamps=True,
                                                                         language="en",
                                                                         condition_on_previous_text=False)
        for segment in segments:
            words += [[w.start, w.end, w.word.strip()] for w in segment.words]
    print(json.dumps(words))


if __name__ == "__main__":
    recognise_cli(sys.argv[1])
