"""Make the fixed mythology test set of episodes and compare runs: time, cost, vision scores, and a contact sheet each.

    python3 tools/stickman/benchmark.py baseline
    python3 tools/stickman/benchmark.py phase-a --scripts-from baseline
    python3 tools/stickman/benchmark.py library --only ganesha,hanuman
    python3 tools/stickman/benchmark.py --compare baseline patterns

Episodes run one after another (two renders at once can crash Chrome). Each run's table is saved as
summary.md in its folder; --compare prints two runs side by side. Uses whatever models .env selects.
"""
import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = Path(os.environ.get("BENCH_OUTPUT_DIR", HERE.parent / "animator" / "out" / "bench"))
# The mythology test set (the channel's focus): Greek, Indian and Norse, two topics each.
TOPICS = {
    "pandora": ("Pandora's box", "story", "The Box That Should Never Have Been Opened"),
    "midas": ("The legend of King Midas", "story", "The King Who Turned Everything to Gold"),
    "perseus": ("Perseus and Medusa", "story", "The Hero Who Could Not Look at His Enemy"),
    "ganesha": ("Ganesha and Kubera's feast", "story", "The Richest God Who Could Not Feed One Guest"),
    "hanuman": ("Hanuman's leap to Lanka", "story", "The Leap Across the Ocean"),
    "thor": ("Thor and the giant who stole his hammer", "story", "The Day Thor Lost His Hammer"),
    "odin": ("Odin and Mimir's well", "story", "The Eye Odin Gave for Wisdom"),
    "amaterasu": ("Amaterasu hides in the heavenly rock cave", "story", "The Day the Sun Hid"),
    "quetzalcoatl": ("Quetzalcoatl retrieves the bones from Mictlan", "story", "The Bones That Brought People Back"),
    "fionn": ("Fionn mac Cumhaill and the Salmon of Knowledge", "story", "The Salmon of Knowledge"),
    # Never tuned on: one each from the channel's three mythologies, to check fixes hold beyond the test set.
    "orpheus": ("Orpheus and Eurydice", "story", "The Song That Moved the Underworld"),
    "savitri": ("Savitri follows Yama to win back Satyavan", "story", "The Wife Who Out-Argued Death"),
    "fenrir": ("The gods bind the wolf Fenrir", "story", "The Chain Made of Impossible Things"),
}
# The batch for quality work: six tuned topics and three never tuned on, three per mythology.
QUALITY_SET = "pandora,perseus,orpheus,ganesha,hanuman,savitri,thor,odin,fenrir"
# What the vision judge checks on every scene; the summary counts each failure across the batch.
FLAGS = ("shows_line", "people_clear", "place_fits", "nothing_odd")
SHOTS = 10


def vision_metrics(episode_path, *, prefer_visibility=True):
    """Summarize the verdicts for the scene versions that the director kept."""
    scores = episode_path.with_name(episode_path.name.replace(".episode.json", ".vision.json"))
    if not scores.exists():
        return {}
    rounds = json.loads(scores.read_text())
    first = list(rounds[0]["scores"].values()) if rounds else []
    best = {}
    for entry in rounds:
        for sid, score in entry["scores"].items():
            shown = entry.get("verdicts", {}).get(sid, {}).get("shows_line") is True
            rank = (shown, score) if prefer_visibility else (score,)
            if sid not in best or rank > best[sid][0]:
                best[sid] = (rank, shown, score, entry.get("verdicts", {}).get(sid, {}))
    scenes = json.loads(episode_path.read_text())["scenes"]
    return {
        "vision_first": round(sum(first) / len(first), 1) if first else None,
        "vision_final": round(sum(score for _, _, score, _ in best.values()) / len(best), 1) if best else None,
        "shows_line": sum(shown for _, shown, _, _ in best.values()),
        "failed": {flag: sum(verdict.get(flag) is False for *_, verdict in best.values()) for flag in FLAGS},
        "judged": len(best),
        "scenes": len(scenes),
    }


def make(run, name, scripts_from=None, staging_only=False):
    """One episode; returns its row for the summary."""
    topic, video_format, title = TOPICS[name]
    folder = OUT / run
    folder.mkdir(parents=True, exist_ok=True)
    video, log = folder / f"{name}.mp4", folder / f"{name}.log"
    script = video.with_suffix(".shots")
    if scripts_from:
        shutil.copyfile(OUT / scripts_from / f"{name}.shots", script)
        arguments = ["--shot-plan", str(script)]
    else:
        arguments = ["--topic", topic, "--format", video_format, "--title", title, "--shots", str(SHOTS)]
    if staging_only:
        arguments.append("--plan-only")
    started = time.monotonic()
    with log.open("w", encoding="utf-8") as out:
        code = subprocess.run([sys.executable, "-u", str(HERE / "preview.py"), str(video), *arguments],
                              stdout=out, stderr=subprocess.STDOUT).returncode
    artifact = video.with_suffix(".episode.json") if staging_only else video
    row = {"name": name, "ok": code == 0 and artifact.exists(), "seconds": round(time.monotonic() - started)}
    if script.exists():
        row["script_sha256"] = hashlib.sha256(script.read_bytes()).hexdigest()
    cost = video.with_suffix(".cost.json")
    row["usd"] = json.loads(cost.read_text())["total_usd"] if cost.exists() else None
    if row["ok"]:
        row.update(vision_metrics(video.with_suffix(".episode.json")))
    if row["ok"] and not staging_only:
        # Every 2 s, 6 across: enough to judge staging by eye without watching the whole video.
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(video), "-vf", "fps=1/2,scale=400:-1,tile=6x5",
                        "-frames:v", "1", str(folder / f"{name}.sheet.png")], check=False)
    print(f"{name}: {'ok' if row['ok'] else 'FAILED'} in {row['seconds']}s, "
          f"${row['usd'] if row['usd'] is not None else '?'}, vision {row.get('vision_first')} -> "
          f"{row.get('vision_final')}", flush=True)
    return row


def table(rows):
    lines = ["| topic | ok | time | cost | vision first | vision final | shows line |", "|---|---|---|---|---|---|---|"]
    for r in rows:
        visibility = f"{r['shows_line']}/{r.get('scenes', r['judged'])}" if r.get("judged") else "-"
        lines.append(f"| {r['name']} | {'yes' if r['ok'] else 'NO'} | {r['seconds'] // 60}m{r['seconds'] % 60:02d}s | "
                     f"{'$%.3f' % r['usd'] if r.get('usd') is not None else '?'} | {r.get('vision_first', '-')} | "
                     f"{r.get('vision_final', '-')} | {visibility} |")
    done = [r for r in rows if r["ok"]]
    if done:
        mean = lambda key: [r[key] for r in done if r.get(key) is not None]
        avg = lambda values: f"{sum(values) / len(values):.1f}" if values else "-"
        total = sum(mean("usd"))
        judged = sum(r.get("judged", 0) for r in done)
        scenes = sum(r.get("scenes", r.get("judged", 0)) for r in done)
        visibility = f"{sum(r.get('shows_line', 0) for r in done)}/{scenes}" if judged else "-"
        lines.append(f"| **all** | {len(done)}/{len(rows)} | {sum(r['seconds'] for r in rows) // 60}m | "
                     f"${total:.3f} | {avg(mean('vision_first'))} | {avg(mean('vision_final'))} | {visibility} |")
        if judged:
            # Failures by type across the batch: fix the biggest type, and accept a fix only if its count drops.
            failed = {flag: sum(r.get("failed", {}).get(flag, 0) for r in done) for flag in FLAGS}
            lines += ["", f"Failures across {judged} judged scenes:", "", "| check | failed |", "|---|---|"]
            lines += [f"| {flag.replace('_', ' ')} | {count} ({100 * count // judged}%) |"
                      for flag, count in sorted(failed.items(), key=lambda item: -item[1])]
    return "\n".join(lines)


def matched_topics(before, after):
    """A topic counts only if both runs used identical narration and every scene was judged."""
    by_name = {row["name"]: row for row in before}
    matched = []
    for row in after:
        previous = by_name.get(row["name"], {})
        if (row.get("ok") and previous.get("ok") and row.get("script_sha256")
                and row["script_sha256"] == previous.get("script_sha256")
                and row.get("judged") == previous.get("judged")
                and all(item.get("judged") and item["judged"] == item.get("scenes", item["judged"])
                        for item in (row, previous))):
            matched.append(row["name"])
    return matched


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("run", nargs="?", help="name for this run's folder")
    parser.add_argument("--only", help="comma-separated topics, or 'quality' for the quality batch: " + ", ".join(TOPICS))
    parser.add_argument("--staging-only", action="store_true", help="judge rendered stills without narration or full video")
    parser.add_argument("--scripts-from", help="reuse the named run's saved narration for a matched comparison")
    parser.add_argument("--compare", nargs=2, metavar=("RUN_A", "RUN_B"), help="print two saved runs")
    args = parser.parse_args()
    if args.compare:
        compared = []
        for run in args.compare:
            summary = OUT / run / "summary.json"
            rows = json.loads(summary.read_text()) if summary.exists() else []
            compared.append(rows)
            print(f"\n## {run}\n\n" + (table(rows) if rows else "(no run)"))
        matched = matched_topics(*compared)
        print(f"\nFully judged topics with identical scripts ({len(matched)}/{len(TOPICS)}): "
              + (", ".join(matched) if matched else "none"))
        return
    if not args.run:
        parser.error("name the run, or use --compare")
    only = QUALITY_SET if args.only == "quality" else args.only
    names = only.split(",") if only else list(TOPICS)
    unknown = [n for n in names if n not in TOPICS]
    if unknown:
        parser.error(f"unknown topics: {', '.join(unknown)}")
    if args.scripts_from:
        if args.run == args.scripts_from:
            parser.error("the output run and script source must differ")
        missing = [name for name in names if not (OUT / args.scripts_from / f"{name}.shots").is_file()]
        if missing:
            parser.error("frozen scripts missing for: " + ", ".join(missing))
    summary = OUT / args.run / "summary.json"
    # A partial run (--only) updates its topics and keeps the run's other results.
    kept = {row["name"]: row for row in json.loads(summary.read_text())} if summary.exists() else {}
    summary.parent.mkdir(parents=True, exist_ok=True)
    for name in names:
        kept[name] = make(args.run, name, args.scripts_from, args.staging_only)
        rows = [kept[topic] for topic in TOPICS if topic in kept]
        summary.write_text(json.dumps(rows, indent=2) + "\n")
        (OUT / args.run / "summary.md").write_text(table(rows) + "\n")
    print("\n" + table(rows))


if __name__ == "__main__":
    main()
