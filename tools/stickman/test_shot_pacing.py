import copy
import json
import unittest
from pathlib import Path

import compile_topic
import google_tts
import narration
import quality_gate
import remotion_render
import shot_pacing

SAMPLE = Path(__file__).resolve().parent / "topics" / "fast-cuts-sample.json"


class ShotPacingTest(unittest.TestCase):
    def test_authored_cut_keeps_caption_words_and_narration_group(self):
        raw = json.loads(SAMPLE.read_text())
        problems, topic = compile_topic.schema_check(raw)
        self.assertFalse(problems)
        original = raw["chapters"][0]["beats"][0]
        episode, _ = compile_topic.compile_topic(topic)
        scenes = episode["scenes"]
        [(first, last)] = narration.line_groups(scenes)
        opening, next_picture = scenes[first:last + 1]
        self.assertIn("map", next_picture)
        self.assertEqual(next_picture["transition_in"], "cut")
        self.assertTrue(next_picture["narration"].startswith("Here "))
        self.assertAlmostEqual(opening["duration"], compile_topic.word_time(original["say"], "Here"), places=2)
        items = [(i, s["narration"]) for i, s in enumerate((opening, next_picture))]
        self.assertEqual(google_tts.chunk_items(items, 8, joined={1}), [items])
        spoken = []
        for _, text in items:
            timings = [[at, at + 0.25, word] for at, word in shot_pacing.word_starts({"narration": text})]
            pages = remotion_render.word_captions(timings, text)
            spoken.extend(word["text"] for page in pages for word in page["words"])
        self.assertEqual(spoken, original["say"].split())

    def test_authored_story_cut_stays_a_cut_across_locations(self):
        raw = json.loads(SAMPLE.read_text())
        raw["chapters"][0]["beats"][0]["shows"][1] = {"type": "story", "place": "rocky-mountain", "at_word": "Here"}
        problems, topic = compile_topic.schema_check(raw)
        self.assertFalse(problems)
        episode, _ = compile_topic.compile_topic(topic)
        scenes = episode["scenes"]
        [(first, last)] = narration.line_groups(scenes)
        self.assertNotEqual(scenes[first]["setting"]["id"], scenes[last]["setting"]["id"])
        self.assertEqual(scenes[last]["transition_in"], "cut")
        self.assertNotIn("lead", scenes[last])

    def test_too_close_authored_cut_is_rejected(self):
        beat = {"id": "short", "say": "This cut is too soon to show another picture.",
                "shows": [{"type": "story"}, {"type": "story", "at_word": "cut"}]}
        with self.assertRaisesRegex(ValueError, "at least 1.8 seconds"):
            shot_pacing.authored_parts(beat, 5.5)

    def test_documentary_pictures_keep_one_move_and_count_parts_as_new(self):
        scene = {"id": "facts", "duration": 10, "picture_cuts": [3.41, 6.2],
                 "facts": {"items": [{"start": 3.4}, {"start": 6.2}]}}
        facts = copy.deepcopy(scene["facts"])
        shot_pacing.pace({"scenes": [scene]})
        self.assertEqual(scene["facts"], facts)
        self.assertNotIn("picture_cuts", scene)
        self.assertEqual([round(span, 2) for span in quality_gate.shot_lengths(scene)], [3.4, 2.8, 3.8])

    def test_story_camera_changes_without_restarting_the_staging(self):
        scene = {"id": "story", "narration": "Workers started at the top. They kept cutting downward until the temple stood free.",
                 "duration": 7, "camera": [{"t": 0, "shot": "wide"}], "timeline": [{"t": 1.2, "do": "nod"}]}
        before = copy.deepcopy(scene)
        shot_pacing.pace({"scenes": [scene]})
        generated = scene["camera"][1:]
        self.assertTrue(generated)
        starts = dict(shot_pacing.word_starts(before))
        self.assertTrue(all(key["ease"] == "cut" and key["t"] in starts for key in generated))
        self.assertNotEqual(generated[0]["shot"], "wide")
        self.assertEqual(scene["narration"], before["narration"])
        self.assertEqual(scene["timeline"], before["timeline"])

    def test_short_picture_stays_the_same(self):
        scene = {"id": "short", "duration": 3.7, "narration": "A short sentence with one picture.",
                 "camera": [{"t": 0, "shot": "wide"}]}
        before = copy.deepcopy(scene)
        shot_pacing.pace({"scenes": [scene]})
        self.assertEqual(scene, before)


if __name__ == "__main__":
    unittest.main()
