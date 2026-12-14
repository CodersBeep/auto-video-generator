"""Voice samples for the conversational narration (docs/plan-host-natural-narration.md, part 2a).

Reads the same four lines of a topic (the hook, a cliffhanger, a reveal and the ending) in each delivery and writes
one WAV per delivery to storage/episodes/voice-samples/conversational-<name>.wav, so the owner can hear them side by
side and pick one. This makes paid Gemini requests (about 1 rupee for all four), so only the owner runs it:

    python3 voice_samples.py --dry-run     # print what would be read, and how; no request
    python3 voice_samples.py               # the four default deliveries
    python3 voice_samples.py --other-voice Leda

The baseline uses GOOGLE_TTS_VOICE and GOOGLE_TTS_STYLE from .env at the voice's own speed (the pipeline ignored
GOOGLE_TTS_RATE until 14 Dec 2026, so that is how today's narration sounds). After the pick, put the picked voice, style
and rate in .env and re-run pace_calibration.py on the new takes.
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

import google_tts
import repo_paths

ROOT = Path(__file__).resolve().parent
TOPIC = ROOT / "topics" / "india-vs-pakistan.json"
LINES = ("frozen-treaty", "split-kashmir", "surrender", "echo")  # hook, cliffhanger, reveal, ending
CONVERSATIONAL_STYLE = ("Talk like a sharp Indian YouTuber telling a friend a gripping true story: conversational, "
                        "curious, a little dramatic on reveals, natural speed, short pauses only where a person would "
                        "breathe. Not a teacher, not reading to a child. Gentle Indian English accent:")
OUT = repo_paths.ROOT / "storage" / "episodes" / "voice-samples"


def script(topic, ids=LINES):
    """The lines to read, in order, joined into one take with a beat between them."""
    beats = {beat["id"]: beat for chapter in topic["chapters"] for beat in chapter["beats"]}
    missing = [i for i in ids if i not in beats]
    if missing:
        raise SystemExit(f"the topic has no beat {', '.join(missing)}")
    return "\n\n".join(beats[i]["say"] for i in ids)


def deliveries(voice, style, other):
    """[(name, voice, style, rate)]: today's delivery, the new style at 0.95 and 1.0, and another voice at 1.0."""
    found = [("baseline", voice, style, None),
             (f"{voice.lower()}-new-095", voice, CONVERSATIONAL_STYLE, 0.95),
             (f"{voice.lower()}-new-100", voice, CONVERSATIONAL_STYLE, None)]
    if other:
        found.append((f"{other.lower()}-new-100", other, CONVERSATIONAL_STYLE, None))
    return found


def main(argv=None, synthesize=google_tts.synthesize, run=subprocess.run):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--topic", type=Path, default=TOPIC)
    parser.add_argument("--other-voice", default="Aoede", help="a second Gemini voice to try; '' for none")
    parser.add_argument("--out", type=Path, default=OUT)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--dry-run", action="store_true", help="print the plan and make no request")
    args = parser.parse_args(argv)
    text = script(json.loads(args.topic.read_text(encoding="utf-8")))
    voice, style = google_tts.voice_and_style()
    plan = deliveries(voice, style, args.other_voice)
    for name, who, how, rate in plan:
        print(f"{name}: {who}, speed {rate or 1}, style: {how[:70]}…")
    print(f"\nLines ({len(text.split())} words):\n{text}")
    if args.dry_run:
        return 0
    args.out.mkdir(parents=True, exist_ok=True)
    for name, who, how, rate in plan:
        pcm = synthesize(text, voice=who, style=how, rate=rate)
        path = args.out / f"conversational-{name}.wav"
        run([args.ffmpeg, "-v", "error", "-y", "-f", "s16le", "-ar", str(google_tts.SAMPLE_RATE), "-ac", "1", "-i", "-",
             "-af", "loudnorm=I=-16:TP=-1.5", "-c:a", "pcm_s16le", str(path)], input=pcm, check=True)
        print(f"wrote {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
