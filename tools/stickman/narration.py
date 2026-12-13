"""Episode pacing settings and helpers for slicing aligned narration."""

import os
import subprocess
from pathlib import Path
from tempfile import NamedTemporaryFile
import repo_paths

DEFAULTS = {
    "NARRATION_LINE_GAP": 0.6,  # hold after an ordinary line, in seconds
    "NARRATION_SERIES_GAP": 1.2,  # hold after the series name
    "NARRATION_MAX_PAUSE": 1.8,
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


def group_items(items, joined):
    """Group adjacent items that belong to the same spoken line."""
    groups = []
    for key, text in items:
        if groups and key in joined:
            groups[-1].append((key, text))
        else:
            groups.append([(key, text)])
    return groups


def write_cache(path, data):
    """Publish a cache entry atomically so other renders never see a partial file."""
    temporary = NamedTemporaryFile(dir=path.parent, delete=False)
    temporary_path = Path(temporary.name)
    try:
        with temporary:
            temporary.write(data)
        temporary_path.replace(path)
    finally:
        temporary_path.unlink(missing_ok=True)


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


def slice_audio(ffmpeg, take, cuts, paths):
    """Cut the one-take audio at the cut times into one file per shot."""
    for path, a, b in zip(paths, cuts, cuts[1:]):
        subprocess.run([ffmpeg, "-v", "error", "-y", "-i", str(take), "-ss", f"{a:.3f}", "-to", f"{b:.3f}",
                        "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", str(path)], check=True)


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
