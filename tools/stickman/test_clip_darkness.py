import subprocess
import tempfile
import unittest
from pathlib import Path

import clips


def video(path, filters):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", filters, "-t", "3", "-pix_fmt", "yuv420p",
                    "-c:v", "libx264", str(path)], check=True)


class DarknessTest(unittest.TestCase):
    def test_a_dark_stretch_in_an_excerpt_is_found(self):
        with tempfile.TemporaryDirectory() as folder:
            dark = Path(folder) / "dark.mp4"
            # Bright for 1.5 s, then black: the kind of fade that showed as a near-black moment.
            video(dark, "color=c=gray:s=640x360:r=30:d=3,drawbox=enable='gte(t,1.5)':c=black:t=fill")
            found = clips.dark_stretches(dark)
            self.assertEqual(len(found), 1)
            self.assertAlmostEqual(found[0][0], 1.5, delta=0.1)

    def test_an_ordinary_excerpt_passes(self):
        with tempfile.TemporaryDirectory() as folder:
            bright = Path(folder) / "bright.mp4"
            video(bright, "testsrc2=s=640x360:r=30:d=3")
            self.assertEqual(clips.dark_stretches(bright), [])


if __name__ == "__main__":
    unittest.main()
