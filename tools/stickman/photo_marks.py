"""Compile word-timed picture marks and produce source-coordinate grids."""
import io
import json
import logging
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import clips
import commons
import images

# Match tools/animator/src/documentary/mark-geometry.ts.
DRAW = 0.4
POP = 0.16
LOG = logging.getLogger(__name__)
PORTRAIT_FACE = 0.06   # one face covering this share of the picture or more: a portrait, which is never circled
FACE_PAD = 0.35        # a mark this far outside a face box (as a share of the face's size) still counts as on it
FACE_RING = 0.62       # a snapped circle's radius, as a share of the face's larger side


def face_boxes(path):
    """Faces in a picture or a clip's first frame as (x, y, w, h) fractions of the picture, or None when no face
    detector is installed. Uses OpenCV's bundled frontal-face detector (classical, offline, no model download):
    install it with `pip install "opencv-python-headless<5"` to turn the check on (OpenCV 5 dropped that detector)."""
    try:
        import cv2
    except ImportError:
        return None
    if not hasattr(cv2, "CascadeClassifier"):
        return None
    path = Path(path)
    with TemporaryDirectory(prefix="faces-") as directory:
        if path.suffix == ".mp4":
            frame = Path(directory) / "first.png"
            clips.command(["ffmpeg", "-v", "error", "-i", str(path), "-frames:v", "1", str(frame)], 30)
            path = frame
        image = cv2.imread(str(path), cv2.IMREAD_GRAYSCALE)
    if image is None:
        return None
    height, width = image.shape[:2]
    detector = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
    found = detector.detectMultiScale(cv2.equalizeHist(image), scaleFactor=1.1, minNeighbors=6,
                                      minSize=(max(24, width // 60), max(24, width // 60)))
    return [(x / width, y / height, w / width, h / height) for x, y, w, h in found]


def review_faces(beat_id, media, boxes, size):
    """Check circles against the faces found: never circle a one-face portrait, never show a name tag where no face
    was found, and move a circle that sits on part of a face (a nose, a cheek) to ring the whole face. Returns the
    notes on circles it moved; raises ValueError for a mark that must not be shown."""
    width, height = size
    shorter = min(width, height)
    circles = [mark for mark in media.get("marks", []) if mark["kind"] == "circle"]
    if not circles or boxes is None:
        return []
    if len(boxes) == 1 and boxes[0][2] * boxes[0][3] >= PORTRAIT_FACE:
        raise ValueError(f"beat {beat_id}: the picture is a portrait of one person; show it without a circle")
    notes = []
    for index, mark in enumerate(circles):
        near = []
        for x, y, w, h in boxes:
            pad_x, pad_y = w * FACE_PAD, h * FACE_PAD
            if x - pad_x <= mark["x"] <= x + w + pad_x and y - pad_y <= mark["y"] <= y + h + pad_y:
                near.append((abs(mark["x"] - (x + w / 2)) + abs(mark["y"] - (y + h / 2)), (x, y, w, h)))
        if not near:
            if mark.get("label"):
                raise ValueError(f"beat {beat_id}: no face was found under the name tag {mark['label']!r}; "
                                 "leave the name out or place the circle on the person's face")
            continue
        x, y, w, h = min(near)[1]
        ring = FACE_RING * max(w * width, h * height) / shorter
        centre = (round(x + w / 2, 3), round(y + h / 2, 3))
        off_centre = abs(mark["x"] - centre[0]) > w * 0.15 or abs(mark["y"] - centre[1]) > h * 0.15
        if off_centre or mark["r"] < ring * 0.8:
            mark.update(x=centre[0], y=centre[1], r=round(max(mark["r"], ring), 3))
            notes.append(f"beat {beat_id}: moved circle {index + 1} onto the whole face")
    return notes


def media_path(media):
    src = Path(media["src"])
    if src.parts[:2] == ("clips", "prepared"):
        return clips.CACHE / src.name
    cache = images.CACHE if src.parts[:2] == ("images", "search") else commons.CACHE
    return cache / src.name


def crop_mark(mark, crop):
    """Map a mark authored on the original video onto the cropped clip."""
    x, y, w, h = crop
    mark = {**mark, "x": (mark["x"] - x) / w, "y": (mark["y"] - y) / h}
    if mark["kind"] == "arrow":
        mark.update(to_x=(mark["to_x"] - x) / w, to_y=(mark["to_y"] - y) / h)
    elif mark["kind"] == "box":
        mark.update(w=mark["w"] / w, h=mark["h"] / h)
    else:
        mark["r"] /= min(w, h)
    return mark


def compile_marks(beat, show, media, word_time):
    def timed(item, field):
        start = word_time(beat["say"], item["at_word"]) if "at_word" in item else item["at"]
        if start is None:
            raise ValueError(f"beat {beat['id']} show.{field}: {item['at_word']!r} is not spoken in this shot")
        return {**{key: val for key, val in item.items() if key != "at"}, "start": start}

    if marks := show.get("marks"):
        media["marks"] = [timed(mark, f"marks[{i}]") for i, mark in enumerate(marks)]
        path = media_path(media)
        if path.suffix == ".mp4" and (crop := clips.source_crop(path)):
            media["marks"] = [crop_mark(mark, crop) for mark in media["marks"]]
        try:
            data = clips.command(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                                  "stream=width,height", "-of", "json", str(path)], 30)
            stream = json.loads(data.stdout)["streams"][0]
            media["source_size"] = [stream["width"], stream["height"]]
        except (ValueError, KeyError, IndexError) as error:
            raise ValueError(f"beat {beat['id']}: cannot read mark source dimensions: {error}") from error
        for note in review_faces(beat["id"], media, face_boxes(path), media["source_size"]):
            LOG.info(note)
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
    crop = None
    if source.suffix == ".mp4":
        crop = clips.source_crop(source)
        with TemporaryDirectory(prefix="clip-grid-") as directory:
            frame = Path(directory) / "first.png"
            clips.command(["ffmpeg", "-v", "error", "-i", str(source), "-frames:v", "1", str(frame)], 30)
            source = io.BytesIO(frame.read_bytes())
    with Image.open(source) as original:
        picture = original.convert("RGB")
    if crop:
        x, y, w, h = crop
        width, height = round(picture.width / w), round(picture.height / h)
        original = Image.new("RGB", (width, height))
        original.paste(picture, (round(x * width), round(y * height)))
        picture = original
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
