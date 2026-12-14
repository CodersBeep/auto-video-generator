"""Wave 3 D3: map scenes in a rendered video keep a minimum brightness."""

import shutil
import subprocess

import pytest

import quality_gate


def test_map_windows_follow_the_frame_clock():
    episode = {"fps": 24, "scenes": [{"id": "a", "duration": 2}, {"id": "m", "duration": 3, "map": {}},
                                      {"id": "b", "duration": 1, "map_beside": {}}]}
    assert quality_gate.map_windows(episode) == [("m", 2.0, 3.0), ("b", 5.0, 1.0)]


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="needs ffmpeg")
def test_a_dark_map_is_flagged_and_a_bright_one_passes(tmp_path):
    video = tmp_path / "v.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=c=0x202020:s=320x180:d=2:r=24",
                    "-f", "lavfi", "-i", "color=c=0xa0a0a0:s=320x180:d=2:r=24",
                    "-filter_complex", "[0][1]concat=n=2:v=1", "-pix_fmt", "yuv420p", "-y", str(video)], check=True)
    episode = {"fps": 24, "scenes": [{"id": "dark", "duration": 2, "map": {}}, {"id": "bright", "duration": 2, "map": {}}]}
    readings, warnings = quality_gate.map_brightness(episode, video)
    assert [r["scene"] for r in readings] == ["dark", "bright"]
    assert len(warnings) == 1 and warnings[0].startswith("dark at")
