"""Episode pacing settings and helpers for slicing aligned narration.

The voice is never cut inside a narrated line in the mix (remotion_render lays each line's take on the timeline whole).
Where a take is still cut (between lines, and into the per-shot files that captions and levels read), the cut lands
on a zero crossing inside a silence, each side fades over EDGE_FADE, and the slices stay WAV: no MP3 padding.
"""

import array
import os
import subprocess
import sys
import wave
from pathlib import Path
import repo_paths

DEFAULTS = {
    "NARRATION_LINE_GAP": 0.6,  # hold after an ordinary line, in seconds
    "NARRATION_SERIES_GAP": 1.2,  # hold after the series name
    # Kept for pace_calibration's model of older renders; inner pauses now follow the two settings below.
    "NARRATION_MAX_PAUSE": 1.8,
    # A silence inside a line (not at a line start) longer than NARRATION_PAUSE_LIMIT is cut down to
    # NARRATION_PAUSE_TO; shorter ones are the voice's own breathing and are left alone.
    "NARRATION_PAUSE_LIMIT": 0.6,
    "NARRATION_PAUSE_TO": 0.45,
    # Documentary pauses by punctuation (owner, 2026-12-15: "after every sentence there is unnatural pause"): the
    # longest silence kept inside a line after a sentence, and after a comma or between words. 0 turns one off and
    # leaves that pause to the two settings above. Myths keep the storyteller's pauses.
    "NARRATION_SENTENCE_LIMIT": 0.34,
    "NARRATION_COMMA_LIMIT": 0.18,
    # The planner's estimate of the voice (compile_topic.speech_seconds). The Google Orus voice, with its pauses
    # squeezed, ran faster than this in the 1975 Emergency render (docs/known-issues.md item 1 says about 20%), but
    # the authored topics are timed to 146, so it stays the default until the real takes are measured: run
    # `python3 pace_calibration.py` where the narration cache is and put the two lines it prints in .env.
    # Renders no longer depend on it being exact: slot_timing moves cuts inside a take when a shot comes out short.
    "NARRATION_WPM": 146.0,
    "NARRATION_SENTENCE_PAUSE": 0.7,
}
RANGES = {"NARRATION_WPM": (90.0, 260.0)}  # every other setting is seconds, between 0 and 10


def settings(environ=None):
    """Read pacing settings from the repo .env and the environment."""
    values = dict(DEFAULTS)
    path = repo_paths.ENV_FILE
    if path.is_file():
        for line in path.read_text(encoding="utf-8").splitlines():
            key, separator, value = line.partition("=")
            if separator and key.strip() in values:
                values[key.strip()] = value.strip().strip("\"'")
    values.update({k: v for k, v in (os.environ if environ is None else environ).items() if k in values})
    for key, value in values.items():
        try:
            number = float(value)
            low, high = RANGES.get(key, (0, 10))
            values[key] = number if low <= number <= high else DEFAULTS[key]
        except ValueError:
            values[key] = DEFAULTS[key]
    return values


def cut_times(words, firsts, length):
    """Seconds at which the take is cut into slices: the middle of the silence before each slice's first word."""
    cuts = [0.0]
    for first in firsts[1:]:
        before, after = words[first - 1][1], words[first][0]
        cuts.append(round(before + max(0.0, after - before) / 2, 3))
    return cuts + [length]


def slice_words(words, firsts, cuts):
    """Each slice's words, shifted so the slice starts at 0."""
    ends = firsts[1:] + [len(words)]
    return [[[round(a - cuts[i], 3), round(b - cuts[i], 3), w] for a, b, w in words[first:end]]
            for i, (first, end) in enumerate(zip(firsts, ends))]


EDGE_FADE = 0.005  # seconds of fade on each side of any cut in the voice
SNAP_REACH = 0.005  # how far a cut may move to find a zero crossing


def read_pcm(path):
    """(samples as array('h'), rate) of a mono 16-bit WAV, or None for anything else (or a missing file)."""
    try:
        with wave.open(str(path), "rb") as audio:
            if audio.getnchannels() != 1 or audio.getsampwidth() != 2:
                return None
            rate = audio.getframerate()
            samples = array.array("h", audio.readframes(audio.getnframes()))
    except (OSError, EOFError, wave.Error):
        return None
    if sys.byteorder == "big":
        samples.byteswap()
    return samples, rate


def write_pcm(path, samples, rate):
    data = array.array("h", samples)
    if sys.byteorder == "big":
        data.byteswap()
    with wave.open(str(path), "wb") as audio:
        audio.setnchannels(1)
        audio.setsampwidth(2)
        audio.setframerate(rate)
        audio.writeframes(data.tobytes())


def zero_crossing(samples, index, reach):
    """The sample index nearest to `index` (within `reach` samples) where the wave crosses zero; else the quietest
    sample there. A cut at a zero crossing leaves no step for the fade to hide."""
    low, high = max(1, index - reach), min(len(samples) - 1, index + reach)
    if low > high:
        return max(0, min(index, len(samples)))
    best = None
    for i in range(low, high + 1):
        a, b = samples[i - 1], samples[i]
        if b == 0 or (a < 0) != (b < 0):
            if best is None or abs(i - index) < abs(best - index):
                best = i
    if best is None:
        best = min(range(low, high + 1), key=lambda i: (abs(samples[i]), abs(i - index)))
    return best


def snap_cuts(take, cuts, reach=SNAP_REACH):
    """The inner cut times moved to the nearest zero crossing of the take (the first and last stay). Unchanged when
    the take is not a mono 16-bit WAV that can be read."""
    pcm = read_pcm(take)
    if pcm is None or len(cuts) < 3:
        return list(cuts)
    samples, rate = pcm
    out = [cuts[0]]
    for t in cuts[1:-1]:
        out.append(round(zero_crossing(samples, round(t * rate), max(1, round(reach * rate))) / rate, 6))
    out.append(cuts[-1])
    return out if all(a < b for a, b in zip(out, out[1:])) else list(cuts)


def fade_edges(samples, rate, fade=EDGE_FADE):
    """The samples with a linear fade in and out of `fade` seconds (shorter for a very short slice)."""
    out = array.array("h", samples)
    count = min(max(1, round(fade * rate)), len(out) // 2)
    for i in range(count):
        gain = i / count
        out[i] = int(round(out[i] * gain))
        out[-1 - i] = int(round(out[-1 - i] * gain))
    return out


def slice_audio(ffmpeg, take, cuts, paths):
    """Cut the one-take audio at the cut times into one WAV per shot, sample-exact, faded over EDGE_FADE at each side.

    A take that is not a mono 16-bit WAV is cut by ffmpeg, to WAV, with the same fades."""
    pcm = read_pcm(take)
    for path, a, b in zip(paths, cuts, cuts[1:]):
        path = Path(path)
        if pcm is not None:
            samples, rate = pcm
            write_pcm(path, fade_edges(samples[round(a * rate):round(b * rate)], rate), rate)
            continue
        length = max(0.0, b - a)
        fade = min(EDGE_FADE, length / 2)
        subprocess.run([ffmpeg, "-v", "error", "-y", "-i", str(take), "-af",
                        f"atrim=start={a:.6f}:end={b:.6f},asetpts=PTS-STARTPTS,afade=t=in:d={fade:.6f},"
                        f"afade=t=out:st={max(0.0, length - fade):.6f}:d={fade:.6f}",
                        "-ac", "1", "-c:a", "pcm_s16le", "-f", "wav", str(path)], check=True)


def line_groups(scenes):
    """Runs of consecutive scenes that are shots of one narrated line: [(first index, last index)], two or more.

    A group is the scenes sharing sequence.group (the line's id); each has its own narration text.
    """
    runs, i = [], 0
    while i < len(scenes):
        group = (scenes[i].get("sequence") or {}).get("group")
        j = i
        while group and j + 1 < len(scenes) and (scenes[j + 1].get("sequence") or {}).get("group") == group:
            j += 1
        if j > i and all(scenes[k].get("narration", "").strip() and not scenes[k].get("card") for k in range(i, j + 1)):
            runs.append((i, j))
        i = j + 1
    return runs
