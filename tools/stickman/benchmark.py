"""Make the fixed mythology test set of episodes and compare runs: time, cost, vision scores, and a contact sheet each.

    python3 tools/stickman/benchmark.py baseline            # all six topics into tools/animator/out/bench/baseline
    python3 tools/stickman/benchmark.py library --only ganesha,hanuman
    python3 tools/stickman/benchmark.py --compare baseline patterns

Episodes run one after another (two renders at once can crash Chrome). Each run's table is saved as
summary.md in its folder; --compare prints two runs side by side. Uses whatever models .env selects.
"""
import argparse
import json
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "animator" / "out" / "bench"
# The mythology test set (the channel's focus): Greek, Indian and Norse, two topics each.
TOPICS = {
    "pandora": ("Pandora's box", "story", "The Box That Should Never Have Been Opened"),
    "midas": ("The legend of King Midas", "story", "The King Who Turned Everything to Gold"),
    "perseus": ("Perseus and Medusa", "story", "The Hero Who Could Not Look at His Enemy"),
    "ganesha": ("Ganesha and Kubera's feast", "story", "The Richest God Who Could Not Feed One Guest"),
    "hanuman": ("Hanuman's leap to Lanka", "story", "The Leap Across the Ocean"),
    "thor": ("Thor and the giant who stole his hammer", "story", "The Day Thor Lost His Hammer"),
}
SHOTS = 10


def make(run, name):
    """One episode; returns its row for the summary."""
    topic, video_format, title = TOPICS[name]
    folder = OUT / run
    folder.mkdir(parents=True, exist_ok=True)
    video, log = folder / f"{name}.mp4", folder / f"{name}.log"
    started = time.monotonic()
    with log.open("w", encoding="utf-8") as out:
        code = subprocess.run([sys.executable, "-u", str(HERE / "preview.py"), str(video), "--topic", topic,
                               "--format", video_format, "--title", title, "--shots", str(SHOTS)],
                              stdout=out, stderr=subprocess.STDOUT).returncode
    row = {"name": name, "ok": code == 0 and video.exists(), "seconds": round(time.monotonic() - started)}
    cost = video.with_suffix(".cost.json")
    row["usd"] = json.loads(cost.read_text())["total_usd"] if cost.exists() else None
    scores = video.with_suffix(".vision.json")
    if scores.exists():
        rounds = json.loads(scores.read_text())
        first = [s for s in rounds[0]["scores"].values()] if rounds else []
        # Each scene ends as its best version, so the final score per scene is its best across rounds.
        best = {}
        for entry in rounds:
            for sid, score in entry["scores"].items():
                best[sid] = max(best.get(sid, 0), score)
        row["vision_first"] = round(sum(first) / len(first), 1) if first else None
        row["vision_final"] = round(sum(best.values()) / len(best), 1) if best else None
    if row["ok"]:
        # Every 2 s, 6 across: enough to judge staging by eye without watching the whole video.
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(video), "-vf", "fps=1/2,scale=400:-1,tile=6x5",
                        "-frames:v", "1", str(folder / f"{name}.sheet.png")], check=False)
    print(f"{name}: {'ok' if row['ok'] else 'FAILED'} in {row['seconds']}s, "
          f"${row['usd'] if row['usd'] is not None else '?'}, vision {row.get('vision_first')} -> "
          f"{row.get('vision_final')}", flush=True)
    return row


def table(rows):
    lines = ["| topic | ok | time | cost | vision first | vision final |", "|---|---|---|---|---|---|"]
    for r in rows:
        lines.append(f"| {r['name']} | {'yes' if r['ok'] else 'NO'} | {r['seconds'] // 60}m{r['seconds'] % 60:02d}s | "
                     f"{'$%.3f' % r['usd'] if r.get('usd') is not None else '?'} | {r.get('vision_first', '-')} | "
                     f"{r.get('vision_final', '-')} |")
    done = [r for r in rows if r["ok"]]
    if done:
        mean = lambda key: [r[key] for r in done if r.get(key) is not None]
        avg = lambda values: f"{sum(values) / len(values):.1f}" if values else "-"
        total = sum(mean("usd"))
        lines.append(f"| **all** | {len(done)}/{len(rows)} | {sum(r['seconds'] for r in rows) // 60}m | "
                     f"${total:.3f} | {avg(mean('vision_first'))} | {avg(mean('vision_final'))} |")
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("run", nargs="?", help="name for this run's folder")
    parser.add_argument("--only", help="comma-separated topics: " + ", ".join(TOPICS))
    parser.add_argument("--compare", nargs=2, metavar=("RUN_A", "RUN_B"), help="print two saved runs")
    args = parser.parse_args()
    if args.compare:
        for run in args.compare:
            summary = OUT / run / "summary.json"
            print(f"\n## {run}\n\n" + (table(json.loads(summary.read_text())) if summary.exists() else "(no run)"))
        return
    if not args.run:
        parser.error("name the run, or use --compare")
    names = args.only.split(",") if args.only else list(TOPICS)
    unknown = [n for n in names if n not in TOPICS]
    if unknown:
        parser.error(f"unknown topics: {', '.join(unknown)}")
    summary = OUT / args.run / "summary.json"
    # A partial run (--only) updates its topics and keeps the run's other results.
    kept = {row["name"]: row for row in json.loads(summary.read_text())} if summary.exists() else {}
    for name in names:
        kept[name] = make(args.run, name)
    rows = [kept[name] for name in TOPICS if name in kept]
    summary.parent.mkdir(parents=True, exist_ok=True)
    summary.write_text(json.dumps(rows, indent=2) + "\n")
    (OUT / args.run / "summary.md").write_text(table(rows) + "\n")
    print("\n" + table(rows))


if __name__ == "__main__":
    main()
