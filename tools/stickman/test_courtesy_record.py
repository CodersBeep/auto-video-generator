import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import episode_packaging

CLIP = "clips/prepared/" + "a" * 64 + ".mp4"


def courtesy_clip(**extra):
    return {"src": CLIP, "title": "Delhi 1975", "author": "AP Archive", "licence": "courtesy",
            "file_url": "https://www.youtube.com/watch?v=abcdefghijk", "source": "YouTube",
            "courtesy": "AP Archive", "media_seconds": 3.0, "display_seconds": 3.0, **extra}


class CourtesyRecordTest(unittest.TestCase):
    def episode(self):
        return {"scenes": [
            {"id": "b1", "duration": 2.0, "narration": "x"},
            {"id": "b2", "duration": 3.0, "narration": "y", "clip": courtesy_clip()},
            {"id": "b3", "duration": 2.5, "narration": "z",
             "page": {"over_clip": courtesy_clip(courtesy="ITN Source", title="Parliament")}},
        ]}

    def test_records_each_courtesy_clip_with_its_place_and_source_seconds(self):
        with TemporaryDirectory() as folder:
            origin = Path(folder) / CLIP.replace(".mp4", ".source.json")
            origin.parent.mkdir(parents=True)
            origin.write_text(json.dumps({"video_id": "abcdefghijk", "channel": "AP Archive",
                                          "start": 61.5, "end": 64.5}))
            record = episode_packaging.courtesy_record(self.episode(), folder)
        self.assertEqual([entry["beat"] for entry in record], ["b2", "b3"])
        self.assertEqual(record[0]["at"], 2.0)
        self.assertEqual(record[1]["at"], 5.0)
        self.assertEqual((record[0]["start"], record[0]["end"]), (61.5, 64.5))
        self.assertEqual(record[1]["courtesy"], "ITN Source")
        self.assertEqual(record[0]["kind"], "clip")

    def test_description_credits_include_footage_under_a_page(self):
        credits = episode_packaging.courtesy_sources(self.episode())
        self.assertTrue(any(line.startswith("ITN Source") for line in credits))

    def test_no_courtesy_items_gives_an_empty_record(self):
        self.assertEqual(episode_packaging.courtesy_record({"scenes": [{"id": "b1", "duration": 1}]}, "."), [])


if __name__ == "__main__":
    unittest.main()
