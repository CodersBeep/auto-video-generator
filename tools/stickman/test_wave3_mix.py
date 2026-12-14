"""The writer's check on the mix of pictures (docs/plan-video-quality-wave3.md A1, A2 and D1)."""
import json
import unittest
from pathlib import Path

import topic_timing

TOPICS = Path(__file__).parent / "topics"


class MixTest(unittest.TestCase):
    def test_ic814_is_told_the_host_share_alternation_and_graphic_gaps(self):
        topic = json.loads((TOPICS / "ic-814-kandahar.json").read_text())
        problems, _ = topic_timing.mix_problems(topic)
        self.assertTrue(any(p.startswith("the host is on screen") and "keep her at or under 30%" in p for p in problems))
        self.assertTrue(any("host, evidence, host" in p for p in problems))
        self.assertTrue(any("without a graphic" in p for p in problems))

    def test_mix_problems_reach_the_graphics_check(self):
        topic = json.loads((TOPICS / "ic-814-kandahar.json").read_text())
        problems, _ = topic_timing.graphics_problems(topic)
        self.assertIn(topic_timing.mix_problems(topic)[0][0], problems)

    def test_short_topics_are_left_alone(self):
        self.assertEqual(topic_timing.mix_problems({"meta": {}, "chapters": [{"role": "body", "beats": []}]}), ([], []))

    def test_limits(self):
        self.assertEqual((topic_timing.HOST_SHARE_TARGET, topic_timing.HOST_SHARE_MAX), (0.25, 0.30))
        self.assertEqual(topic_timing.GRAPHIC_EVERY, 5)


if __name__ == "__main__":
    unittest.main()
