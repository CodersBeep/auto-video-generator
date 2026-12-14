"""Offline compilation, timing and placement tests for picture annotations."""
import json
from pathlib import Path
import shutil
import subprocess

import pytest

import clips
import commons
import compile_topic
import photo_marks
import explainer_cards
from test_images import normalize

FILE = "File:Cabinet.jpg"
SAY = "The cabinet included several ministers seated by the president."
CIRCLE = {"kind": "circle", "x": .5, "y": .43, "r": .04, "label": "Cabinet", "at_word": "cabinet"}
GROUP = {"text": "Ministers", "at_word": "ministers"}


@pytest.fixture
def cached_photo(tmp_path, monkeypatch):
    Image = pytest.importorskip("PIL.Image")
    monkeypatch.setattr(commons, "CACHE", tmp_path / "commons")
    commons.CACHE.mkdir()
    path = commons.CACHE / ("a" * 64 + ".jpg")
    Image.new("RGB", (800, 600), "#333333").save(path)
    credit = commons.Credit(FILE, "Archive", "Public domain",
                            "https://commons.wikimedia.org/wiki/Commons:Public_domain",
                            "https://commons.wikimedia.org/wiki/File:Cabinet.jpg")
    monkeypatch.setattr(commons, "get", lambda title: (path, credit))
    return path


def topic_for(show):
    path = Path(__file__).parent / "topics" / "preview-dhruv-marks.json"
    topic = json.loads(path.read_text())
    topic["chapters"][0]["beats"] = [{"id": "cabinet", "say": SAY, "show": show}]
    return topic


@pytest.fixture(autouse=True)
def no_face_detector(monkeypatch):
    """These pictures are blank test cards with no faces: run the mark rules as on a machine with no face detector
    (the face rules have their own tests with known face boxes)."""
    monkeypatch.setattr(photo_marks, "face_boxes", lambda path: None)


def test_compile_photo_marks_and_align_them_to_spoken_words(cached_photo):
    raw = topic_for({"type": "photo", "file": FILE, "marks": [CIRCLE, {"kind": "box", "x": .5, "y": .5,
                     "w": .1, "h": .1, "at": 2}], "group_label": GROUP, "dim_previous": True})
    episode, _ = compile_topic.compile_topic(normalize(raw), stage=False)
    assert compile_topic.drawing_problems(episode) == []
    scene = next(scene for scene in episode["scenes"] if scene["id"] == "cabinet")
    photo = scene["photo"]
    assert photo["source_size"] == [800, 600]
    assert photo["move"] == "push-in" and photo["dim_previous"]
    assert photo["marks"][0]["start"] == compile_topic.word_time(SAY, "cabinet")
    assert photo["marks"][0]["color"] == "red"
    assert photo["group_label"]["start"] == compile_topic.word_time(SAY, "ministers")
    scene["words"] = [(1.8, 1.9, "Cabinet,"), (3.1, 3.3, "ministers.")]
    assert len(explainer_cards.fit(scene)) == 2
    assert [mark["start"] for mark in photo["marks"]] == [1.8, 2]
    assert photo["group_label"]["start"] == 3.1


def test_compile_rejects_crop_and_cues_spoken_in_another_shot(cached_photo):
    raw = topic_for({"type": "photo", "file": FILE, "marks": [{**CIRCLE, "x": 0.09}],
                     "move": "pan-right", "style": "full-bleed"})
    with pytest.raises(ValueError, match=r"beat cabinet: mark 1 .*leaves the picture safe area"):
        compile_topic.compile_topic(normalize(raw), stage=False)
    # In the media frame no caption shares the picture and the picture holds still, so the same mark fits.
    del raw["chapters"][0]["beats"][0]["show"]["style"]
    episode, _ = compile_topic.compile_topic(normalize(raw), stage=False)
    assert [scene["photo"]["style"] for scene in episode["scenes"] if "photo" in scene] == ["framed"]

    beat = raw["chapters"][0]["beats"][0]
    beat["shows"] = [
        {"type": "photo", "file": FILE, "group_label": {"text": "President", "at_word": "president"}},
        {"type": "photo", "file": FILE, "at_word": "ministers"},
    ]
    del beat["show"]
    beat["say"] = "The cabinet once held its meetings in this room. Several ministers sat beside their president."
    with pytest.raises(ValueError, match=r"show.group_label: 'president' is not spoken in this shot"):
        compile_topic.compile_topic(normalize(raw), stage=False)


def test_marks_cli_writes_a_labelled_source_grid(cached_photo, tmp_path, capsys):
    raw = topic_for({"type": "photo", "file": FILE})
    path = tmp_path / "topic.json"
    path.write_text(json.dumps(raw))
    assert compile_topic.main(["marks", str(path), "cabinet"]) == 0
    output = Path(capsys.readouterr().out.strip())
    assert output.parent == cached_photo.parent.parent / "marks"
    from PIL import Image
    with Image.open(output) as sheet:
        assert sheet.size == (864, 664)
        assert sheet.getpixel((112, 90)) == (255, 212, 0)
        assert sheet.getpixel((113, 90)) == (51, 51, 51)


@pytest.mark.skipif(not (shutil.which("ffmpeg") and shutil.which("ffprobe")), reason="needs FFmpeg")
def test_marked_clip_preserves_its_source_frame_and_accepts_a_grid(tmp_path, monkeypatch):
    pytest.importorskip("PIL.Image")
    monkeypatch.setattr(clips, "CACHE", tmp_path / "cache" / "clips")
    monkeypatch.setattr(commons, "CACHE", tmp_path / "cache" / "commons")
    original = tmp_path / "clips" / "archive.mp4"
    original.parent.mkdir()
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=red:size=640x480:rate=30",
                    "-t", "4", "-c:v", "libx264", str(original)], check=True)
    show = {"type": "clip", "local": "clips/archive.mp4", "author": "Archive", "licence": "Public domain",
            "source": "https://example.org/archive", "start": 0, "marks": [CIRCLE]}
    topic = normalize(topic_for(show))
    episode, _ = compile_topic.compile_topic(topic, stage=False, folder=tmp_path)
    clip = next(scene["clip"] for scene in episode["scenes"] if "clip" in scene)
    assert clip["source_size"] == [1440, 1080]
    assert clip["marks"][0]["start"] == compile_topic.word_time(SAY, "cabinet")
    assert compile_topic.marks_image(topic, "cabinet", tmp_path).is_file()



def test_cropped_clip_marks_keep_original_subject_coordinates():
    crop = (0.1, 0.125, 0.8, 0.75)
    box = photo_marks.crop_mark({"kind": "box", "x": 0.5, "y": 0.5, "w": 0.16, "h": 0.15}, crop)
    assert (box["x"], box["y"], box["w"], box["h"]) == pytest.approx((0.5, 0.5, 0.2, 0.2))
    arrow = photo_marks.crop_mark({"kind": "arrow", "x": 0.5, "y": 0.5, "to_x": 0.7, "to_y": 0.65}, crop)
    assert (arrow["to_x"], arrow["to_y"]) == pytest.approx((0.75, 0.7))
