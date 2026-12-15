"""Wave 3 part C: clean footage (resolution floor, gentle lift, on-screen text that isn't ours)."""

import shutil
import subprocess

import pytest

import compile_topic
import footage_check


def test_resolution_floor():
    assert [footage_check.resolution(h) for h in (None, 240, 359, 360, 479, 480, 719, 720, 1080)] == [
        "ok", "refuse", "refuse", "warn", "warn", "frame", "frame", "ok", "ok"]
    with pytest.raises(footage_check.FootageError, match="only 240p"):
        footage_check.check_resolution(240, "this clip")
    assert "fills the screen soft" in footage_check.check_resolution(400, "this clip")
    assert footage_check.check_resolution(1080, "this clip") is None


def test_lift_is_gentle_and_only_for_flat_or_dark_clips():
    assert footage_check.lift(None) is None
    assert footage_check.lift({"mean": 110, "low": 10, "high": 240}) is None
    flat = footage_check.lift({"mean": 70, "low": 60, "high": 110})
    assert 1.0 < flat["brightness"] <= footage_check.MAX_BRIGHTNESS
    assert 1.0 < flat["contrast"] <= footage_check.MAX_CONTRAST


def test_foreign_words_skip_corners_cover_boxes_and_wanted_words():
    words = [("SUBSCRIBE", 0.5, 0.5), ("LOGO", 0.92, 0.06), ("Indira", 0.4, 0.8), ("BREAKING", 0.3, 0.2)]
    clip = {"text_ok": ["indira"], "cover": [{"box": [0.2, 0.1, 0.25, 0.2], "kind": "blur"}]}
    assert footage_check.foreign_words(words, clip) == ["SUBSCRIBE"]


def test_settle_height_never_frames_and_marks_soft_sources():
    """Version 3 part 3: every clip fills the screen; under 720p it is soft (old-film finish, slow push-in)."""
    notes = []
    clip = compile_topic.settle_height({"src": "a.mp4", "_height": 400}, {}, notes, "beat x: ")
    assert clip == {"src": "a.mp4", "soft": True} and "only 400p" in notes[0] and "photo" in notes[0]
    assert compile_topic.settle_height({"src": "a.mp4", "_height": 600}, {}) == {"src": "a.mp4", "soft": True}
    assert compile_topic.settle_height({"src": "a.mp4", "_height": 1080}, {}) == {"src": "a.mp4"}


def test_text_check_is_skipped_with_a_note_without_tesseract(monkeypatch):
    monkeypatch.setattr(footage_check, "tesseract", lambda: None)
    episode = {"scenes": [{"id": "s1", "clip": {"src": "a.mp4", "title": "A"}}]}
    problems, notes = footage_check.text_problems(episode)
    assert problems == [] and "brew install tesseract" in notes[0]


@pytest.mark.skipif(not (shutil.which("tesseract") and shutil.which("ffmpeg")), reason="needs tesseract and ffmpeg")
def test_text_check_finds_a_burnt_in_caption(tmp_path):
    from PIL import Image, ImageDraw, ImageFont

    image = Image.new("RGB", (1280, 720), (40, 40, 40))
    draw = ImageDraw.Draw(image)
    try:
        font = ImageFont.truetype("DejaVuSans-Bold.ttf", 72)
    except OSError:
        pytest.skip("no TrueType font to draw the caption")
    draw.text((330, 320), "SUBSCRIBE NOW", fill=(255, 255, 255), font=font)
    still = tmp_path / "frame.png"
    image.save(still)
    subprocess.run(["ffmpeg", "-v", "error", "-loop", "1", "-i", str(still), "-t", "2", "-pix_fmt", "yuv420p",
                    "-y", str(tmp_path / "clip.mp4")], check=True)
    episode = {"scenes": [{"id": "s1", "clip": {"src": "clip.mp4", "title": "Caption", "media_seconds": 2}}]}
    problems, _ = footage_check.text_problems(episode, tmp_path)
    assert problems and "SUBSCRIBE" in problems[0]
    episode["scenes"][0]["clip"]["text_ok"] = ["subscribe", "now"]
    assert footage_check.text_problems(episode, tmp_path)[0] == []
