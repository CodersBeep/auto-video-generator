import tempfile
import unittest
from pathlib import Path
from unittest import mock

import commons
import depth


class ShippedDepthTest(unittest.TestCase):
    def test_a_packed_jobs_depth_map_is_used_instead_of_the_heuristic(self):
        src = "images/commons/" + "a" * 64 + ".jpg"
        with tempfile.TemporaryDirectory() as queued, tempfile.TemporaryDirectory() as staged:
            (Path(queued) / src).parent.mkdir(parents=True)
            (Path(queued) / src).write_bytes(b"photo")
            (Path(queued) / (src + depth.SUFFIX)).write_bytes(b"model depth")
            episode = {"scenes": [{"id": "s1", "photo": {"src": src, "title": "A", "style": "full-bleed"}}]}
            with mock.patch.object(depth, "stage", side_effect=AssertionError("recomputed")):
                commons.stage_images(episode, staged, source=queued)
            self.assertEqual((Path(staged) / (src + depth.SUFFIX)).read_bytes(), b"model depth")
            self.assertEqual(episode["scenes"][0]["photo"]["motion"], "parallax")

    def test_without_a_shipped_map_the_depth_is_made_here(self):
        src = "images/commons/" + "b" * 64 + ".jpg"
        with tempfile.TemporaryDirectory() as queued, tempfile.TemporaryDirectory() as staged:
            (Path(queued) / src).parent.mkdir(parents=True)
            (Path(queued) / src).write_bytes(b"photo")
            episode = {"scenes": [{"id": "s1", "photo": {"src": src, "title": "B", "style": "full-bleed"}}]}
            with mock.patch.object(depth, "stage", return_value=None) as stage:
                commons.stage_images(episode, staged, source=queued)
            stage.assert_called_once()


if __name__ == "__main__":
    unittest.main()
