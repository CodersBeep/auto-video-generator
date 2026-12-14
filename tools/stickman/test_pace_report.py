import json
import tempfile
import unittest
from pathlib import Path

import compile_topic
import pace_report


def record(scenes, speech, cuts, duration, ending=None):
    return {"fps": 24, "duration": duration, "cuts": cuts, "speech": speech, "effects": [],
            "ending": duration if ending is None else ending, "scenes": scenes}


class BreakdownTest(unittest.TestCase):
    def test_silent_time_is_split_by_cause(self):
        scenes = [{"id": "a", "kind": "narrated", "hold": 0.4}, {"id": "chapter-1", "kind": "chapter", "hold": 0},
                  {"id": "b", "kind": "narrated", "hold": 0.25}, {"id": "map", "kind": "silent", "hold": 0},
                  {"id": "end", "kind": "end", "hold": 0}]
        # a: speaks 0.2-1.5 and 1.9-3.0 in a 4 s shot (0.2 gap at the cut, 0.4 pause, 0.4 hold, 0.6 held past)
        result = pace_report.breakdown(record(
            scenes, [[0.2, 1.5], [1.9, 3.0], [5.0, 7.75]], [4.0, 5.0, 8.0, 10.0], 15.0, ending=10.0))
        c = result["categories"]
        self.assertAlmostEqual(c["gaps at cuts"], 0.2)
        self.assertAlmostEqual(c["pauses inside lines"], 0.4)
        self.assertAlmostEqual(c["holds after lines"], 0.4 + 0.25)
        self.assertAlmostEqual(c["held past voice"], 0.6)
        self.assertAlmostEqual(c["chapter cards"], 1.0)
        self.assertAlmostEqual(c["silent shots"], 2.0)
        self.assertAlmostEqual(c["end"], 5.0)
        self.assertAlmostEqual(result["speech"], 1.3 + 1.1 + 2.75)
        self.assertAlmostEqual(result["silent"], 10.0 - result["speech"], places=2)

    def test_an_older_record_takes_its_scenes_from_the_episode(self):
        episode = {"scenes": [{"id": "a", "narration": "Hi there.", "hold": 0.4},
                              {"id": "series", "narration": "", "card": {"series": True}},
                              {"id": "s", "narration": "", "clip": {"soundbite": {"audio_src": "x"}}},
                              {"id": "end", "narration": "", "card": {"calm": True}}]}
        scenes = pace_report.scene_records(episode)
        self.assertEqual([s["kind"] for s in scenes], ["narrated", "series", "soundbite", "end"])
        rec = record(None, [[0, 1], [3, 6]], [2, 3, 6], 9, ending=6)
        del rec["scenes"]
        result = pace_report.breakdown(rec, scenes)
        self.assertAlmostEqual(result["categories"]["series card"], 1.0)
        self.assertAlmostEqual(result["categories"]["holds after lines"], 0.4)

    def test_mismatched_scenes_fall_back_to_the_total(self):
        result = pace_report.breakdown(record([{"id": "a", "kind": "narrated"}], [[0, 1]], [2.0], 3.0))
        self.assertAlmostEqual(result["categories"]["pauses inside lines"], 2.0)
        self.assertEqual(result["scenes"], [])


class EstimateTest(unittest.TestCase):
    def test_a_topic_is_estimated_from_its_words(self):
        topic = json.loads((Path(__file__).parent / "topics" / "ic-814-kandahar.json").read_text(encoding="utf-8"))
        result = pace_report.estimate(topic)
        chapters = sum(chapter["role"] == "chapter" for chapter in topic["chapters"])
        self.assertAlmostEqual(result["categories"]["chapter cards"],
                               chapters * (compile_topic.CHAPTER_CARD - compile_topic.CHAPTER_LEAD), places=2)
        self.assertGreater(result["speech"], 100)
        self.assertLess(result["share"], 0.25)

    def test_the_cli_reads_a_record(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "v.audio.json"
            path.write_text(json.dumps(record([{"id": "a", "kind": "narrated", "hold": 0.2}], [[0, 1]], [], 1.5)))
            self.assertEqual(pace_report.main([str(path)]), 0)


if __name__ == "__main__":
    unittest.main()
