"""Measure the real narration's pace from cached takes, so the planner's estimate matches the voice.

The topic compiler plans every cut from `compile_topic.speech_seconds`: words at NARRATION_WPM and a
NARRATION_SENTENCE_PAUSE between sentences. When that estimate is slower than the voice, shots come out shorter after
alignment than the pace gate allowed for. This reads the aligned word timings that every render caches next to its
take (storage/cache/tts/*.words.json, from google_tts.take_for) and prints the two values to put in .env.

    python3 pace_calibration.py                 # every cached take
    python3 pace_calibration.py a.words.json …  # chosen takes
    python3 pace_calibration.py --topic topics/ic-814-kandahar.json  # only the takes of one topic's narration

No narration is requested: it only reads what earlier renders already paid for.
"""
import argparse
import json
import re
import sys
from pathlib import Path
from statistics import median

import narration
import repo_paths

ROOT = Path(__file__).resolve().parents[2]
CACHE = repo_paths.CACHE_ROOT / "tts"
SENTENCE_END = re.compile(r"[.!?][\"'”’)\]]*$")


def steps(words):
    """(word steps, sentence-end steps) in seconds: start-to-start times between consecutive words."""
    inside, ends = [], []
    for (a, _, word), (b, _, _) in zip(words, words[1:]):
        step = b - a
        if step <= 0:
            continue
        (ends if SENTENCE_END.search(str(word)) else inside).append(step)
    return inside, ends


def measure(takes, max_pause=None):
    """{"words", "wpm", "sentence_pause"} from takes ([[start, end, word]] each), or None with too few words.

    The planner gives every word 1/WPS seconds start to start and adds the pause after a sentence, so the pace is
    the median word step and the pause is the median sentence-end step less one word. Pauses are capped as the
    render squeezes them (NARRATION_MAX_PAUSE)."""
    max_pause = narration.settings()["NARRATION_MAX_PAUSE"] if max_pause is None else max_pause
    inside, ends, count = [], [], 0
    for words in takes:
        count += len(words)
        word_steps, end_steps = steps(words)
        inside += word_steps
        ends += end_steps
    if len(inside) < 20:
        return None
    word = median(inside)
    pause = min(max_pause, max(0.0, median(ends) - word)) if ends else narration.DEFAULTS["NARRATION_SENTENCE_PAUSE"]
    return {"words": count, "wpm": round(60 / word, 1), "sentence_pause": round(pause, 2)}


def spoken_words(text):
    """Casefolded words without punctuation, to match a take's words to a topic's lines."""
    return re.findall(r"[\w']+", str(text).casefold().replace("’", "'"))


def script_words(topic):
    """The topic's spoken words, in chapter order."""
    lines = [beat.get("say", "") for chapter in topic.get("chapters", []) for beat in chapter.get("beats", [])]
    return [word for line in lines for word in spoken_words(line)]


def segments(words, script, shortest=5):
    """[(script position, entries)] for each run of at least `shortest` words of a take that the topic says in that
    order. A take is a chunk of up to a few hundred words that the voice read in one go (ElevenLabs takes also carry
    the series line and run across beats), so it is matched piece by piece rather than whole."""
    text = " " + " ".join(script) + " "
    said = []  # (word, entry index)
    for index, (_, _, token) in enumerate(words):
        said += [(word, index) for word in spoken_words(token)]
    found, i = [], 0
    while i < len(said):
        j = i
        while j < len(said) and f" {' '.join(word for word, _ in said[i:j + 1])} " in text:
            j += 1
        if j - i >= shortest:
            first, last = said[i][1], said[j - 1][1]
            # Keep only entries whose every word falls inside the run.
            if i and said[i - 1][1] == first:
                first += 1
            if j < len(said) and said[j][1] == last:
                last -= 1
            if last - first + 1 >= shortest:
                start = text.index(f" {' '.join(word for word, _ in said[i:j])} ")
                found.append((len(text[:start].split()), words[first:last + 1]))
            i = j
        else:
            i += 1
    return found


def topic_takes(topic, takes, shortest=5, ages=None):
    """The parts of the takes that speak the topic's narration, each line measured once: where two takes read the
    same words (a re-voice, or an older voice), the newest wins. `ages` gives each take's modification time."""
    script = script_words(topic)
    ages = ages or [0] * len(takes)
    pieces = []
    for age, words in zip(ages, takes):
        pieces += [(age, position, entries) for position, entries in segments(words, script, shortest)]
    kept, covered = [], set()
    for age, position, entries in sorted(pieces, key=lambda piece: -piece[0]):
        span = set(range(position, position + sum(len(spoken_words(entry[2])) for entry in entries)))
        if span & covered:
            continue
        covered |= span
        kept.append(entries)
    return kept


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("files", nargs="*", type=Path, help="aligned takes (default: every cached take)")
    parser.add_argument("--topic", type=Path, help="measure only the takes that speak this topic's lines")
    args = parser.parse_args(argv)
    files = args.files or sorted(CACHE.glob("*.words.json"))
    takes, ages = [], []
    for path in files:
        try:
            takes.append(json.loads(path.read_text(encoding="utf-8")))
            ages.append(path.stat().st_mtime)
        except (OSError, ValueError) as error:
            print(f"skipped {path.name}: {error}", file=sys.stderr)
    if args.topic:
        try:
            topic = json.loads(args.topic.read_text(encoding="utf-8"))
        except (OSError, ValueError) as error:
            print(f"Cannot read the topic: {error}", file=sys.stderr)
            return 1
        takes = topic_takes(topic, takes, ages=ages)
    result = measure(takes)
    if result is None:
        print("Not enough aligned narration to measure. Render a topic first (the takes are cached in "
              f"{CACHE.relative_to(ROOT)}).", file=sys.stderr)
        return 1
    current = narration.settings()
    print(f"Measured {result['words']} words in {len(takes)} {'pieces of takes' if args.topic else 'takes'}.")
    print(f"Voice: {result['wpm']:g} words a minute, {result['sentence_pause']:g} s between sentences.")
    print(f"Planner now: {current['NARRATION_WPM']:g} words a minute, {current['NARRATION_SENTENCE_PAUSE']:g} s.")
    print("To match, put these in .env:")
    print(f"NARRATION_WPM={result['wpm']:g}")
    print(f"NARRATION_SENTENCE_PAUSE={result['sentence_pause']:g}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
