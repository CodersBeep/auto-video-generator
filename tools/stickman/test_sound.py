import shutil
import subprocess
import tempfile
import unittest
import unittest.mock
from pathlib import Path

import sound


class CueTests(unittest.TestCase):
    def test_a_strike_whooshes_then_lands(self):
        scene = {"duration": 5, "timeline": [{"t": 1.0, "do": "strike", "who": "thor"}],
                 "camera": [{"t": 0, "shot": "wide"}, {"t": 1.45, "shot": "close", "shake": 0.7}]}
        self.assertEqual([(1.27, "whoosh"), (1.45, "impact")], sound.cues(scene),
                         "the impact's camera shake is not a second rumble")

    def test_magic_falls_and_growth_are_heard(self):
        scene = {"duration": 6, "transition_in": "whip", "timeline": [
            {"t": 0.5, "do": "effect", "kind": "sparkle", "from": "a"},
            {"t": 2.0, "do": "fall-down", "who": "a"},
            {"t": 3.0, "do": "scale", "who": "a", "scale": 2.0},
            {"t": 3.1, "do": "scale", "who": "b", "scale": 0.5}]}
        self.assertEqual(["whoosh", "chime", "thud", "rumble"], [name for _, name in sound.cues(scene)])

    def test_cues_are_capped_spaced_and_inside_the_scene(self):
        scene = {"duration": 3, "timeline": [{"t": 0.1 * i, "do": "effect", "kind": "sparks", "from": "a"}
                                             for i in range(30)]}
        found = sound.cues(scene)
        self.assertLessEqual(len(found), sound.MAX_CUES)
        self.assertTrue(all(b[0] - a[0] >= 0.3 for a, b in zip(found, found[1:])))
        self.assertTrue(all(t < 2.9 for t, _ in found))

    def test_fights_are_tense_and_talks_are_not(self):
        self.assertTrue(sound.tense({"timeline": [{"do": "strike", "who": "a"}]}))
        self.assertFalse(sound.tense({"timeline": [{"do": "talk-to", "who": "a", "target": "b"}]}))

    def test_switched_off_for_comparisons(self):
        with unittest.mock.patch.dict("os.environ", {"SOUND_EFFECTS": "0"}):
            self.assertFalse(sound.enabled())


@unittest.skipUnless(shutil.which("ffmpeg"), "needs ffmpeg")
class RenderTests(unittest.TestCase):
    def test_every_sound_renders_and_is_audible(self):
        with tempfile.TemporaryDirectory() as folder:
            library = sound.render("ffmpeg", Path(folder))
            self.assertEqual(set(sound.SOUNDS), set(library))
            for name, (path, _) in library.items():
                stats = subprocess.run(["ffmpeg", "-i", str(path), "-af", "volumedetect", "-f", "null", "-"],
                                       capture_output=True, text=True).stderr
                peak = float(stats.split("max_volume:")[1].split("dB")[0])
                self.assertGreater(peak, -30, name)


if __name__ == "__main__":
    import unittest.mock  # noqa: F401
    unittest.main()
