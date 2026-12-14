"""Where a documentary's running time goes when nobody is speaking (docs/plan-video-quality-wave3.md, part B1).

A rendered video talks for only part of its length: Tara speaks at about 178 words a minute, but IC-814 ran at 122
over its whole 208 s. This breaks the silent time down by cause, so the trims go where the time is:

    chapter cards       the chapter cards (less the next line's voice that starts over them)
    series card         the series card after the opening
    end                 the end card or end screen (reported apart: the share counts up to where it starts)
    holds after lines   silence after a line's last word, up to the hold the compiler gave the line
    held past voice     a picture that stays on after its line and hold (a graphic's minimum, a number's reveal)
    pauses inside lines silence between the words and sentences of one line (the voice's own pauses)
    gaps at cuts        silence at the start of a shot before its first word
    silent shots        a non-card shot nobody speaks over

From a render (exact: the speech windows and cuts that the mix wrote):

    python3 pace_report.py storage/episodes/ic-814-kandahar/ic-814-kandahar.audio.json
    python3 pace_report.py <video>.audio.json <video>.episode.json   # renders made before audio.json named scenes

From a topic alone (estimated with the planner's pace and the compiler's holds and cards, no media):

    python3 pace_report.py --topic topics/ic-814-kandahar.json

Nothing is downloaded or paid for.
"""
import argparse
import json
import sys
from pathlib import Path

TARGET_SHARE = 0.15  # plan B2: non-speech under 15% of the running time (up to the end card)
CATEGORIES = ("chapter cards", "series card", "holds after lines", "held past voice", "pauses inside lines",
              "gaps at cuts", "silent shots", "end")


def scene_kind(scene):
    """The scene's place in the breakdown: chapter, series, end, soundbite, narrated or silent."""
    card = scene.get("card") or {}
    if scene.get("id") == "end" or card.get("calm") or card.get("end_screen"):
        return "end"
    if card.get("chapter"):
        return "chapter"
    if card.get("series"):
        return "series"
    if (scene.get("clip") or {}).get("soundbite"):
        return "soundbite"
    if card:
        return "chapter"
    return "narrated" if str(scene.get("narration") or "").strip() else "silent"


def scene_records(episode):
    """[{"id", "kind", "hold"}] for an episode's scenes, as the mix records them in audio.json."""
    return [{"id": scene.get("id", ""), "kind": scene_kind(scene), "hold": round(float(scene.get("hold") or 0.0), 3)}
            for scene in episode.get("scenes", [])]


def overlap(windows, start, end):
    """[(a, b)] parts of the speech windows inside [start, end)."""
    return [(max(a, start), min(b, end)) for a, b in windows if b > start and a < end]


def breakdown(record, scenes=None):
    """{"duration", "ending", "speech", "silent", "share", "categories": {name: seconds}, "scenes": [...]} from an
    audio.json record. `scenes` ([{"id", "kind", "hold"}]) default to the record's own; without either, the silent
    time is split only into gaps between speech."""
    scenes = scenes if scenes is not None else record.get("scenes")
    duration = float(record["duration"])
    ending = float(record.get("ending", duration))
    speech = sorted((float(a), float(b)) for a, b in record.get("speech", []))
    cuts = [0.0, *[float(c) for c in record.get("cuts", [])], duration]
    totals = dict.fromkeys(CATEGORIES, 0.0)
    rows = []
    if scenes is None or len(scenes) != len(cuts) - 1:
        spoken = sum(b - a for a, b in overlap(speech, 0.0, ending))
        totals["pauses inside lines"] = ending - spoken
        totals["end"] = duration - ending
        scenes = None
    else:
        for scene, start, end in zip(scenes, cuts, cuts[1:]):
            inside = overlap(speech, start, end)
            spoken = sum(b - a for a, b in inside)
            silent = (end - start) - spoken
            kind = scene.get("kind", "narrated")
            parts = dict.fromkeys(CATEGORIES, 0.0)
            if kind in ("chapter", "series", "end"):
                parts[{"chapter": "chapter cards", "series": "series card", "end": "end"}[kind]] = silent
            elif kind == "soundbite":
                pass  # the excerpt's own sound fills the shot
            elif not inside:
                parts["silent shots" if kind == "silent" else "held past voice"] = silent
            else:
                parts["gaps at cuts"] = inside[0][0] - start
                parts["pauses inside lines"] = sum(b[0] - a[1] for a, b in zip(inside, inside[1:]))
                tail = end - inside[-1][1]
                hold = min(tail, float(scene.get("hold") or 0.0))
                parts["holds after lines"] = hold
                parts["held past voice"] = tail - hold
            for name, seconds in parts.items():
                totals[name] += seconds
            rows.append({"id": scene.get("id", ""), "kind": kind, "start": round(start, 2), "length": round(end - start, 2),
                         "silent": round(silent, 2)})
    spoken = sum(b - a for a, b in overlap(speech, 0.0, ending))
    silent_body = ending - spoken
    return {"duration": round(duration, 2), "ending": round(ending, 2), "speech": round(spoken, 2),
            "silent": round(silent_body, 2), "share": round(silent_body / ending, 3) if ending else 0.0,
            "categories": {name: round(seconds, 2) for name, seconds in totals.items()},
            "scenes": rows if scenes is not None else []}


def estimate(topic):
    """breakdown()'s shape for a topic file, estimated from its words alone: the planner's pace and sentence pauses
    (compile_topic.speech_seconds), the compiler's holds and cards, and each picture's minimum seconds
    (topic_timing.beat_shots). No media is read."""
    import compile_topic
    import topic_timing

    documentary = topic_timing.is_documentary(topic)
    totals = dict.fromkeys(CATEGORIES, 0.0)
    spoken = 0.0
    series_done = False
    for chapter in topic.get("chapters", []):
        role = chapter.get("role")
        if role == "end":
            totals["end"] += compile_topic.END_CARD  # a closing question is spoken over it, after the share's end
            continue
        if role in ("chapter", "legacy"):
            if not series_done:
                series_done = True
                meta = topic.get("meta", {})
                identity = compile_topic.series_identity(meta)
                line = compile_topic.series_line(meta, identity)
                card = compile_topic.series_card(meta, identity)
                voiced = compile_topic.words(line) / compile_topic.WORDS_PER_SECOND if line else 0.0
                spoken += voiced
                totals["series card"] += card["duration"] - voiced
            totals["chapter cards"] += max(0.0, compile_topic.CHAPTER_CARD - compile_topic.CHAPTER_LEAD)
        holds = topic_timing.beat_holds(chapter)
        for beat in chapter.get("beats", []):
            say = beat.get("say")
            if not isinstance(say, str) or not say.strip():
                continue
            hold = holds.get(beat.get("id"), compile_topic.DEFAULT_HOLD)
            words = compile_topic.words(say) / compile_topic.WORDS_PER_SECOND
            pauses = compile_topic.speech_seconds(say) - words
            length = words + pauses + hold
            rows, _, _ = topic_timing.beat_shots(beat, length, documentary)
            shown = sum(seconds for _, seconds, _ in rows if seconds is not None)
            kinds = {kind for kind, _, _ in rows}
            if kinds == {"soundbite"}:
                spoken += shown
                continue
            spoken += words
            totals["pauses inside lines"] += pauses
            totals["holds after lines"] += hold
            totals["held past voice"] += max(0.0, shown - length)
    silent_body = sum(seconds for name, seconds in totals.items() if name != "end")
    ending = spoken + silent_body
    return {"duration": round(ending + totals["end"], 2), "ending": round(ending, 2), "speech": round(spoken, 2),
            "silent": round(silent_body, 2), "share": round(silent_body / ending, 3) if ending else 0.0,
            "categories": {name: round(seconds, 2) for name, seconds in totals.items()}, "scenes": []}


def lines(result, *, estimated=False):
    """The report as text lines."""
    out = [f"{'Estimated' if estimated else 'Measured'}: {result['duration']:.1f} s in all, {result['ending']:.1f} s "
           f"before the end card; speech {result['speech']:.1f} s, silent {result['silent']:.1f} s "
           f"({100 * result['share']:.0f}% of the time before the end card; target under {100 * TARGET_SHARE:.0f}%)."]
    for name in CATEGORIES:
        seconds = result["categories"].get(name, 0.0)
        if seconds >= 0.05:
            out.append(f"  {name:<20} {seconds:6.1f} s")
    loud = sorted((row for row in result.get("scenes", []) if row["kind"] != "soundbite" and row["silent"] >= 1.0),
                  key=lambda row: -row["silent"])[:8]
    if loud:
        out.append("Longest silent stretches by shot:")
        out += [f"  {row['id']:<28} {row['kind']:<9} {row['silent']:.1f} s silent of {row['length']:.1f} s at "
                f"{int(row['start'] // 60)}:{row['start'] % 60:04.1f}" for row in loud]
    return out


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("record", nargs="?", type=Path, help="the <video>.audio.json a render wrote")
    parser.add_argument("episode", nargs="?", type=Path, help="the <video>.episode.json, for older audio.json records")
    parser.add_argument("--topic", type=Path, help="estimate from a topic file instead of a render")
    parser.add_argument("--json", action="store_true", help="print the breakdown as JSON")
    args = parser.parse_args(argv)
    try:
        if args.topic:
            result, estimated = estimate(json.loads(args.topic.read_text(encoding="utf-8"))), True
        elif args.record:
            record = json.loads(args.record.read_text(encoding="utf-8"))
            scenes = None
            if args.episode:
                scenes = scene_records(json.loads(args.episode.read_text(encoding="utf-8")))
            result, estimated = breakdown(record, scenes), False
        else:
            parser.error("give a <video>.audio.json or --topic <topic.json>")
    except (OSError, ValueError, KeyError) as error:
        print(f"Cannot read it: {error}", file=sys.stderr)
        return 1
    print(json.dumps(result, indent=1) if args.json else "\n".join(lines(result, estimated=estimated)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
