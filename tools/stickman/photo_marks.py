"""Compile word-timed picture marks and produce source-coordinate grids."""
import io
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import clips
import commons
import images

# Match tools/animator/src/documentary/mark-geometry.ts.
DRAW = 0.4
POP = 0.16


def media_path(media):
    src = Path(media["src"])
    if src.parts[:2] == ("clips", "prepared"):
        return clips.CACHE / src.name
    cache = images.CACHE if src.parts[:2] == ("images", "search") else commons.CACHE
    return cache / src.name


def compile_marks(beat, show, media, word_time):
    def timed(item, field):
        start = word_time(beat["say"], item["at_word"]) if "at_word" in item else item["at"]
        if start is None:
            raise ValueError(f"beat {beat['id']} show.{field}: {item['at_word']!r} is not spoken in this shot")
        return {**{key: val for key, val in item.items() if key != "at"}, "start": start}

    if marks := show.get("marks"):
        media["marks"] = [timed(mark, f"marks[{i}]") for i, mark in enumerate(marks)]
        try:
            data = clips.command(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                                  "stream=width,height", "-of", "json", str(media_path(media))], 30)
            stream = json.loads(data.stdout)["streams"][0]
            media["source_size"] = [stream["width"], stream["height"]]
        except (ValueError, KeyError, IndexError) as error:
            raise ValueError(f"beat {beat['id']}: cannot read mark source dimensions: {error}") from error
    if label := show.get("group_label"):
        media["group_label"] = timed(label, "group_label")
    if show.get("dim_previous") and marks:
        media["dim_previous"] = True


def entries(media):
    marks = media.get("marks", [])
    return [*marks, media["group_label"]] if media.get("group_label") else marks


def seconds(media):
    ends = [mark["start"] + DRAW + (POP if mark.get("label") else 0) for mark in media.get("marks", [])]
    if label := media.get("group_label"):
        ends.append(label["start"] + POP)
    return max(ends, default=0)


def check(episode, animator):
    scenes = []
    for scene in episode["scenes"]:
        media = scene.get("photo") or scene.get("clip") or {}
        if entries(media):
            kind = "photo" if "photo" in scene else "clip"
            scenes.append({"id": scene["id"], "duration": scene["duration"], "kind": kind, "media": media})
    if not scenes:
        return
    result = subprocess.run(["node", "--import", "tsx", "src/spec/check-marks.ts"], cwd=animator,
                            input=json.dumps({"theme": episode["theme"], "scenes": scenes}),
                            capture_output=True, text=True, check=False)
    if result.returncode:
        raise ValueError(f"cannot validate picture marks: {result.stderr.strip()}")
    if problems := json.loads(result.stdout):
        raise ValueError("; ".join(problems))


def contact_image(media, topic_id, beat_id, shot):
    try:
        from PIL import Image, ImageDraw
    except ImportError as error:
        raise ValueError("the marks grid requires Pillow") from error

    source = media_path(media)
    if source.suffix == ".mp4":
        with TemporaryDirectory(prefix="clip-grid-") as directory:
            frame = Path(directory) / "first.png"
            clips.command(["ffmpeg", "-v", "error", "-i", str(source), "-frames:v", "1", str(frame)], 30)
            source = io.BytesIO(frame.read_bytes())
    with Image.open(source) as original:
        picture = original.convert("RGB")
    picture.thumbnail((1400, 1000))
    width, height = picture.size
    margin = 32
    sheet = Image.new("RGB", (width + 2 * margin, height + 2 * margin), "#1a1a1a")
    sheet.paste(picture, (margin, margin))
    draw = ImageDraw.Draw(sheet)
    for tick in range(11):
        x, y = margin + round(width * tick / 10), margin + round(height * tick / 10)
        draw.line((x, margin, x, margin + height), fill="#ffd400")
        draw.line((margin, y, margin + width, y), fill="#ffd400")
        draw.text((x, margin - 7), f"{tick / 10:.1f}", fill="white", anchor="mb")
        draw.text((margin - 6, y), f"{tick / 10:.1f}", fill="white", anchor="rm")
    target = commons.CACHE.parent / "marks" / f"{topic_id}-{beat_id}-{shot}.png"
    target.parent.mkdir(parents=True, exist_ok=True)
    output = io.BytesIO()
    sheet.save(output, format="PNG")
    commons._atomic_write(target, output.getvalue())
    return target
