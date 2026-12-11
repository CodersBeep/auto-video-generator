"""Plan SSML-free narration phrases, assemble their audio with bounded pauses, and slice one take into shots.

Measured against The Knowledge Stream's narrator (a 65 s cold open and 7 minutes of body): about 140 words a minute
on the clock, 0.5 to 1.0 s of silence after a sentence (about 1 s in the cold open), 0.35 to 0.4 s at a comma, and
1.0 to 1.7 s before the reveal word ("And the very first thing it gave them was ... death."). edge-tts 7 honours only
rate, pitch and volume (it drops custom SSML), so the pauses are real silence stitched between sentence takes.
Every number can be set in the environment or the repo's .env.
"""

import difflib
import os
import re
import subprocess
from pathlib import Path

DEFAULTS = {
    "NARRATION_VOICE": "en-IN-PrabhatNeural",  # user choice 2026-12-06 (was en-US-AvaMultilingualNeural)
    "NARRATION_RATE": "-5%",            # Prabhat, measured with the pauses: -8% 138 wpm, 0% 149; reference 140-148
    "NARRATION_SENTENCE_PAUSE": "0.7",  # silence between sentences of one line, seconds
    "NARRATION_REVEAL_PAUSE": "1.3",    # silence before the reveal word
    "NARRATION_LINE_GAP": "0.6",        # picture held after the last word of a line (the beat between lines)
    "NARRATION_SERIES_GAP": "1.2",      # the same after the line that names the series or channel
    "NARRATION_MAX_PAUSE": "1.8",
    # Engine: "gemini" (default; Gemini TTS, many lines per request, aligned locally), "magpie" (NVIDIA Magpie TTS,
    # voice Leo, picked by ear 2026-12-07; same takes and alignment, no daily cap), "sarvam" (Sarvam Bulbul, Indian
    # English, paid per character after the signup credits; sarvam_tts.py) or "edge" (edge-tts as before).
    "NARRATION_ENGINE": "gemini",
    "NARRATION_GEMINI_MODEL": "gemini-3.1-flash-tts-preview",
    "NARRATION_GEMINI_VOICE": "Orus",   # user choice 2026-12-06, picked by ear
    "NARRATION_STYLE": ("Narrate this as a warm, deep-voiced Indian storyteller telling an ancient myth in a "
                        "documentary, unhurried and intimate, with natural pauses after sentences and a long "
                        "dramatic beat before reveals, with a gentle Indian English accent:"),
    "NARRATION_FALLBACK": "",           # "edge": narrate with edge-tts when Gemini fails or its free quota is spent
    "NARRATION_GEMINI_CHUNK_WORDS": "380",    # words per request (about 2.5 minutes), whole lines only
    "NARRATION_GEMINI_MIN_INTERVAL": "20",    # seconds between requests (the free tier allows a few a minute)
}
TEXT_KEYS = ("NARRATION_ENGINE", "NARRATION_GEMINI_MODEL", "NARRATION_GEMINI_VOICE", "NARRATION_STYLE",
             "NARRATION_FALLBACK")
LIMITS = {"NARRATION_GEMINI_CHUNK_WORDS": 1000, "NARRATION_GEMINI_MIN_INTERVAL": 120}  # others: 0..10
SENTENCE_PAUSE = float(DEFAULTS["NARRATION_SENTENCE_PAUSE"])
REVEAL_PAUSE = float(DEFAULTS["NARRATION_REVEAL_PAUSE"])
MAX_PAUSE = float(DEFAULTS["NARRATION_MAX_PAUSE"])


def settings(environ=None):
    """Pacing numbers: defaults, then the repo's .env, then the environment. Bad values fall back to the default."""
    values = dict(DEFAULTS)
    path = Path(__file__).resolve().parents[2] / ".env"
    if path.is_file():
        for line in path.read_text(encoding="utf-8").splitlines():
            key, separator, value = line.partition("=")
            if separator and key.strip() in values:
                values[key.strip()] = value.strip().strip("\"'") if key.strip() in TEXT_KEYS else value.strip()
    values.update({k: v for k, v in (os.environ if environ is None else environ).items() if k in values})
    out = {}
    for key, value in values.items():
        if key in TEXT_KEYS:
            value = value.strip()
            if key == "NARRATION_ENGINE":
                value = value.lower()
                if value not in ("gemini", "magpie", "sarvam", "google", "google-gemini", "edge"):
                    value = DEFAULTS[key]
            elif key == "NARRATION_FALLBACK":
                value = "edge" if value.lower() == "edge" else ""
            out[key] = value or (DEFAULTS[key] if key != "NARRATION_FALLBACK" else "")
            continue
        if key == "NARRATION_VOICE":
            value = value.strip()
            out[key] = value if re.fullmatch(r"[a-z]{2}-[A-Z]{2}-\w+Neural", value) else DEFAULTS[key]
            continue
        if key == "NARRATION_RATE":
            value = value.strip()
            out[key] = (value if value[:1] in "+-" else "+" + value) if re.fullmatch(r"[+-]?\d{1,2}%", value) \
                else DEFAULTS[key]
            continue
        try:
            number = float(value)
            if not 0 <= number <= LIMITS.get(key, 10):
                raise ValueError
            out[key] = number
        except ValueError:
            out[key] = float(DEFAULTS[key])
    return out


def phrases(text, reveal_word=None, sentence=None, reveal=None):
    """Return (text, pause before, emphasis) for each synthesis request."""
    sentence = SENTENCE_PAUSE if sentence is None else sentence
    reveal = REVEAL_PAUSE if reveal is None else reveal
    parts = re.split(r'(?<=[.!?])\s+|(?<=[.!?]["”’])\s+', text.strip())
    planned = [(part, sentence if i else 0, False) for i, part in enumerate(parts) if part]
    if reveal_word and planned:
        trigger = reveal_word.strip('.,!?;:…“”"')
        pattern = re.compile(rf"(?<!\w){re.escape(trigger)}(?!\w)", re.I)
        for i, (part, pause, _) in enumerate(planned):
            match = pattern.search(part)
            if not match:
                continue
            prefix = part[:match.start()].rstrip()
            suffix = part[match.start():]
            if len(prefix.split()) > 1:
                planned[i:i + 1] = [(prefix, pause, False), (suffix, reveal, True)]
            else:
                planned[i] = (part, reveal, True)
            break
        else:
            planned[0] = (planned[0][0], reveal, True)
    return planned


def assemble(ffmpeg, clips, media, max_pause=None):
    """Trim provider padding and return word boundaries shifted to the assembled file."""
    max_pause = MAX_PAUSE if max_pause is None else max_pause
    inputs, graph, words = [], [], []
    cursor = trailing = 0
    for i, (path, boundaries, pause) in enumerate(clips):
        inputs += ["-i", str(path)]
        start = max(0, boundaries[0][0] - .06)
        end = boundaries[-1][1] + .08
        leading = boundaries[0][0] - start
        pad = max(0, min(max_pause, pause) - trailing - leading) if pause else 0
        graph.append(f"[{i}:a]aresample=24000,apad,atrim=start={start:.6f}:end={end:.6f},"
                     f"asetpts=PTS-STARTPTS,adelay={round(pad * 24000)}S:all=1[p{i}]")
        cursor += round(pad * 24000) / 24000
        words.extend([round(cursor + a - start, 3), round(cursor + b - start, 3), word]
                     for a, b, word in boundaries)
        cursor += end - start
        trailing = end - boundaries[-1][1]
    labels = "".join(f"[p{i}]" for i in range(len(clips)))
    graph.append(f"{labels}concat=n={len(clips)}:v=0:a=1[out]")
    subprocess.run([ffmpeg, "-v", "error", "-y", *inputs, "-filter_complex", ";".join(graph), "-map", "[out]",
                    "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", str(media)], check=True)
    return words


# One take per line: the shots of a line share one voice file and take their slices of it.

def _token(text):
    return re.sub(r"[^a-z0-9]", "", str(text).lower())


def first_words(texts, words):
    """The index in `words` of each text's first spoken word, or None when the take cannot be split reliably.

    The voice may read "12" or "fought-over" as a different number of words than the text has, so the texts are
    matched to the spoken words by content, not by counting.
    """
    source = [(i, _token(w)) for i, text in enumerate(texts) for w in text.split() if _token(w)]
    spoken = [_token(w[2]) for w in words]
    if not source or not spoken:
        return None
    matcher = difflib.SequenceMatcher(None, [t for _, t in source], spoken, autojunk=False)
    matched = {}  # text index -> (spoken index of its first matched token, tokens of that text before it)
    position, seen = [], {}
    for i, _ in source:
        position.append(seen.get(i, 0))
        seen[i] = seen.get(i, 0) + 1
    for a, b, size in matcher.get_matching_blocks():
        for k in range(size):
            matched.setdefault(source[a + k][0], (b + k, position[a + k]))
    if any(i not in matched for i in range(len(texts))):
        return None
    firsts = [max(0, spoken_at - lead) for spoken_at, lead in (matched[i] for i in range(len(texts)))]
    firsts[0] = 0
    if any(b <= a for a, b in zip(firsts, firsts[1:])):
        return None
    covered = sum(size for _, _, size in matcher.get_matching_blocks())
    return firsts if covered >= .7 * len(source) else None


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
