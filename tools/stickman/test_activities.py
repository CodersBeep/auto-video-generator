import json
import unittest
from pathlib import Path

import activities
import compile_topic

HERE = Path(__file__).parent


class ForgeActivity(unittest.TestCase):
    def test_every_piece_of_the_line_shows_the_work(self):
        topic = json.loads((HERE / "topics" / "iron-pillar-host.json").read_text())
        problems, topic = compile_topic.schema_check(topic)
        self.assertEqual(problems, [])
        episode, _ = compile_topic.compile_topic(topic)
        forged = [s for s in episode["scenes"] if s["id"].startswith("forged")]
        self.assertGreaterEqual(len(forged), 2)
        for scene in forged:
            kinds = {prop["kind"] for prop in scene["props"]}
            self.assertLessEqual({"anvil", "forge-hammer", "brazier"}, kinds)
            strikes = [cue for cue in scene["timeline"] if cue["do"] == "strike"]
            sparks = [cue for cue in scene["timeline"] if cue["do"] == "effect" and cue["kind"] == "sparks"]
            self.assertGreaterEqual(len(strikes), 1)
            self.assertEqual(len(strikes), len(sparks))
            self.assertNotIn("inset", scene)
        self.assertEqual(len({s["camera"][0]["shot"] for s in forged}), len(forged))  # the framing changes each cut

    def test_beats_without_an_activity_are_left_alone(self):
        scene = {"id": "a", "setting": {"id": "village"}, "duration": 4, "actors": [{"id": "smith"}], "props": [],
                 "timeline": [], "camera": [{"t": 0, "shot": "close", "on": "smith"}]}
        before = json.dumps(scene)
        activities.apply({"scenes": [scene]}, {"a": {"type": "story", "subject": "smith"}})
        self.assertEqual(json.dumps(scene), before)


if __name__ == "__main__":
    unittest.main()
