"""Clean footage before a render (docs/plan-video-quality-wave3.md part C), free and local.

- `text_problems`: samples 3 frames of every prepared clip and reads them with Tesseract OCR. Words outside the
  corners (a channel bug in a corner is tolerated, as the old-film frame covers corners) fail the check with the clip,
  the seconds and the words. A clip's `text_ok` lists words we want on screen (a newspaper headline), and text inside
  one of its `cover` boxes is already hidden. Without Tesseract the check is skipped with a note
  (`brew install tesseract` on a Mac).
- `resolution`: refuse sources under 360p, warn under 480p, and mark anything under 720p soft. Every clip fills the
  screen (docs/plan-purulia-version-3.md part 3); a soft one gets the old-film finish and a slow push-in of at most 5%.
- `lift`: each excerpt's brightness and contrast (ffmpeg signalstats); a flat or dark clip gets a brightness and
  contrast lift that the animator applies before the warm grade.

    python3 footage_check.py storage/episodes/<id>/episode.json   # OCR every clip of a compiled episode
"""
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

REFUSE_BELOW = 360
WARN_BELOW = 480
SOFT_BELOW = 720  # under this a clip is soft: full screen, old-film finish, slow push-in
SAMPLES = (0.2, 0.5, 0.8)       # where in the shown seconds the frames are read
CORNER = 0.18                    # a word inside the outer 18% on both axes sits in a corner
MIN_CONFIDENCE = 70
WORD = re.compile(r"[A-Za-z0-9]{3,}")
# Lift: target mean luma (0-255) and spread (the 10th to 90th percentile range) for an archive clip under the grade.
TARGET_MEAN, TARGET_SPREAD = 105.0, 120.0
MAX_BRIGHTNESS, MAX_CONTRAST = 1.45, 1.5


class FootageError(ValueError):
    """A clip that should not be used."""


def resolution(height):
    """("refuse" | "warn" | "frame" | "ok") for a source of this many lines (0 or None: unknown, "ok"). "frame" is the
    old name for a soft source between 480 and 720 lines; it no longer puts the clip in the media frame."""
    if not height:
        return "ok"
    if height < REFUSE_BELOW:
        return "refuse"
    if height < WARN_BELOW:
        return "warn"
    if height < SOFT_BELOW:
        return "frame"
    return "ok"


def check_resolution(height, what):
    """Raise for a source under 360p; return a note for one under 480p (or None)."""
    verdict = resolution(height)
    if verdict == "refuse":
        raise FootageError(f"{what} is only {height}p; sources under {REFUSE_BELOW}p are refused, choose another")
    if verdict == "warn":
        return f"{what} is only {height}p; it fills the screen soft, but a sharper source or a photo would look better"
    return None


def _run(args, timeout=60):
    return subprocess.run(args, capture_output=True, text=True, timeout=timeout, check=False)


def signal_stats(path, start=0.0, length=None):
    """{"mean", "low", "high"} of a clip's luma (0-255), from ffmpeg signalstats on a few frames, or None."""
    args = ["ffmpeg", "-hide_banner", "-nostdin", "-ss", f"{start:.3f}", "-i", str(path)]
    if length:
        args += ["-t", f"{length:.3f}"]
    args += ["-map", "0:V:0", "-an", "-vf", "scale=320:-2,fps=2,signalstats,metadata=print", "-f", "null", "-"]
    result = _run(args, 120)
    found = {key: [float(value) for value in re.findall(rf"lavfi\.signalstats\.{key}=([\d.]+)", result.stderr)]
             for key in ("YAVG", "YLOW", "YHIGH")}
    if not found["YAVG"]:
        return None
    mean = lambda values: sum(values) / len(values)
    return {"mean": mean(found["YAVG"]), "low": mean(found["YLOW"]), "high": mean(found["YHIGH"])}


def lift(stats):
    """{"brightness", "contrast"} CSS factors that bring a flat or dark clip toward the target, or None if it needs
    none. Gentle: never more than MAX_BRIGHTNESS / MAX_CONTRAST, and nothing for a clip that is already fine."""
    if not stats:
        return None
    spread = max(1.0, stats["high"] - stats["low"])
    contrast = min(MAX_CONTRAST, max(1.0, TARGET_SPREAD / spread))
    brightness = min(MAX_BRIGHTNESS, max(1.0, TARGET_MEAN / max(1.0, stats["mean"])))
    if contrast < 1.05 and brightness < 1.05:
        return None
    return {"brightness": round(brightness, 2), "contrast": round(contrast, 2)}


def tesseract():
    return shutil.which("tesseract")


def read_words(image):
    """[(word, x, y)] Tesseract finds in an image, x and y the word's centre as fractions of the frame."""
    result = _run([tesseract(), str(image), "stdout", "--psm", "11", "tsv"], 60)
    rows = [line.split("\t") for line in result.stdout.splitlines()[1:]]
    width = height = None
    words = []
    for row in rows:
        if len(row) < 12:
            continue
        level, left, top, w, h, confidence, text = row[0], *map(float, row[6:11]), row[11]
        if level == "1":
            width, height = w, h
            continue
        if confidence < MIN_CONFIDENCE or not WORD.search(text) or not width:
            continue
        words.append((text.strip(), (left + w / 2) / width, (top + h / 2) / height))
    return words


def in_corner(x, y):
    return (x < CORNER or x > 1 - CORNER) and (y < CORNER or y > 1 - CORNER)


def covered(x, y, boxes):
    return any(bx <= x <= bx + bw and by <= y <= by + bh for bx, by, bw, bh in (box["box"] for box in boxes))


def foreign_words(words, clip):
    """The words that are not ours: outside the corners, not inside a cover box, not on the clip's text_ok list."""
    allowed = {word.casefold() for word in clip.get("text_ok", [])}
    return [word for word, x, y in words
            if not in_corner(x, y) and not covered(x, y, clip.get("cover", []))
            and not any(part.casefold() in allowed for part in WORD.findall(word))]


def episode_clips(episode):
    """[(scene id, clip)] for every clip an episode shows (page footage and map panels included)."""
    import clips

    return [(scene["id"], clip) for scene in episode.get("scenes", []) if (clip := clips.scene_clip(scene))]


def clip_file(clip, folder):
    import clips

    for candidate in (Path(folder) / clip["src"] if folder else None,
                      (clips.FOOTAGE_CACHE if clip.get("licence") == "courtesy" else clips.CACHE)
                      / Path(clip["src"]).name):
        if candidate and candidate.is_file():
            return candidate
    return None


def text_problems(episode, folder=None):
    """(problems, notes): clips that carry text which isn't ours, read with OCR on SAMPLES of their shown seconds."""
    pairs = episode_clips(episode)
    if not pairs:
        return [], []
    if not tesseract():
        return [], ["the on-screen text check was skipped: install Tesseract (brew install tesseract) so watermarks "
                    "and burnt-in captions are caught before a render"]
    problems, notes = [], []
    with TemporaryDirectory(prefix="ocr-") as directory:
        for scene_id, clip in pairs:
            path = clip_file(clip, folder)
            if path is None:
                notes.append(f"{scene_id}: clip {clip['src']} is not on disk, so its text was not checked")
                continue
            shown = clip.get("display_seconds") or clip.get("media_seconds") or 3
            found = {}
            for at in SAMPLES:
                image = Path(directory) / f"{scene_id}-{at}.png"
                _run(["ffmpeg", "-hide_banner", "-nostdin", "-v", "error", "-ss", f"{shown * at:.2f}", "-i", str(path),
                      "-frames:v", "1", "-vf", "scale=1280:-2", "-y", str(image)])
                if image.is_file():
                    for word in foreign_words(read_words(image), clip):
                        found.setdefault(word, round(shown * at, 1))
            if found:
                seconds = sorted(set(found.values()))
                problems.append(f"{scene_id}: clip {clip['title']!r} shows text that isn't ours at "
                                f"{', '.join(f'{s:g}' for s in seconds)} s: {' '.join(list(found)[:8])}. Pick another "
                                "start or source, add a cover box, or list wanted words in text_ok")
    return problems, notes


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    if len(argv) != 1:
        print(__doc__.strip().splitlines()[-1].strip(), file=sys.stderr)
        return 2
    path = Path(argv[0])
    episode = json.loads(path.read_text(encoding="utf-8"))
    problems, notes = text_problems(episode, path.parent)
    print(json.dumps({"problems": problems, "notes": notes}, indent=2, ensure_ascii=False))
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
