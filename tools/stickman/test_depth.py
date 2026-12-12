"""Offline depth and sidecar staging."""
import subprocess
import sys

import commons
import depth


def picture(path):
    size = 48
    pixels = bytes(32 + (x % 6 < 3) * 160 if 16 < x < 32 and 22 < y < 39 else 128
                   for y in range(size) for x in range(size))
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-f", "rawvideo", "-pixel_format", "gray",
                    "-video_size", f"{size}x{size}", "-i", "pipe:0", "-frames:v", "1", str(path)],
                   check=True, input=pixels)


def test_heuristic_distinguishes_ground_and_textured_foreground(tmp_path):
    photo = tmp_path / "photo.jpg"
    picture(photo)
    values = depth.heuristic(photo.read_bytes())

    def at(x, y):
        return values[y * depth.SIZE + x]

    assert len(values) == depth.SIZE ** 2
    assert all(0 <= value <= 255 for value in values)
    assert at(80, 140) > at(80, 20)
    assert at(80, 100) > at(28, 100) + 10


def test_missing_depth_library_warns_once_on_stderr(monkeypatch, capsys):
    monkeypatch.setitem(sys.modules, "huggingface_hub", None)
    depth.preferred_backend.cache_clear()
    try:
        assert depth.preferred_backend() is depth.HEURISTIC
        assert depth.preferred_backend() is depth.HEURISTIC
    finally:
        depth.preferred_backend.cache_clear()

    captured = capsys.readouterr()
    assert captured.out == ""
    assert len(captured.err.splitlines()) == 1
    assert "heuristic-v1" in captured.err
    assert "required library unavailable" in captured.err
    assert "huggingface_hub" in captured.err


def test_depth_cache_is_shared_and_keys_invalidate_on_backend_or_image_change(tmp_path, monkeypatch):
    monkeypatch.setattr(depth, "CACHE", tmp_path / "cache")
    calls = []

    def estimate(data):
        calls.append(data)
        return [100] * depth.SIZE ** 2

    a, b = (tmp_path / name for name in ("a.jpg", "b.jpg"))
    a.write_bytes(b"first")
    b.write_bytes(b"first")
    backend = depth.Backend("test-v1", estimate)
    first = depth.stage(a, backend=backend)
    assert first.name == "a.jpg.depth.png"
    assert first.read_bytes().startswith(depth.PNG)
    assert depth.stage(b, backend=backend).read_bytes() == first.read_bytes()
    assert calls == [b"first"]
    depth.stage(a, backend=depth.Backend("test-v2", estimate))
    a.write_bytes(b"second")
    depth.stage(a, backend=backend)
    assert calls == [b"first", b"first", b"second"]


def test_full_bleed_staging_falls_back_to_heuristic_and_respects_opt_out(tmp_path, monkeypatch):
    monkeypatch.setattr(depth, "CACHE", tmp_path / "cache")

    def failed_model(data):
        raise RuntimeError("no local model")

    monkeypatch.setattr(depth, "preferred_backend", lambda: depth.Backend("unavailable", failed_model))
    source, out = tmp_path / "source", tmp_path / "out"
    src, framed, flat = [f"images/commons/{letter * 64}.jpg" for letter in "abc"]
    photos = [{"src": src}, {"src": framed, "style": "framed"}, {"src": flat, "motion": "flat"}]
    for photo in photos:
        picture(source / photo["src"])
    episode = {"scenes": [{"id": str(i), "photo": {"title": "Example", **photo}} for i, photo in enumerate(photos)]}
    commons.stage_images(episode, out, source=source)
    assert (out / (src + depth.SUFFIX)).is_file()
    assert episode["scenes"][0]["photo"]["motion"] == "parallax"
    assert not (out / (framed + depth.SUFFIX)).exists()
    assert not (out / (flat + depth.SUFFIX)).exists()
