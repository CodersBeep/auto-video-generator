import unittest

import packaging
import sound


def scene(sid, pattern=None, key_t=2.0, duration=6.0):
    out = {"id": sid, "duration": duration, "setting": {"id": "norse-hall", "time": "day"}, "timeline": []}
    if pattern:
        out["key"] = {"t": key_t, "pattern": pattern, "word": "x"}
        out["timeline"] = [{"t": key_t - 0.7, "do": "strike", "who": "thor", "duration": 1.2},
                           {"t": key_t, "do": "knock-back", "who": "thrym"}]
    return out


class PackagingTests(unittest.TestCase):
    def test_the_video_opens_on_its_most_dramatic_moment(self):
        scenes = [scene("s1"), scene("s2", "handover"), scene("s3", "strike", key_t=3.0), scene("s4", "eat")]
        packaging.package(scenes, "The Day Thor Lost His Hammer")
        hook = scenes[0]
        self.assertEqual(("hook", "s3"), (hook["id"], hook["replay"]["scene"]))
        self.assertEqual(round(3.0 - packaging.HOOK_LEAD, 2), hook["replay"]["from"], "the blow lands inside the hook")
        self.assertEqual("fade-white", scenes[1]["transition_in"])
        self.assertIn("impact", [name for _, name in sound.cues(hook)], "the hook carries the climax's sounds")

    def test_every_video_ends_on_a_bright_card_and_calm_stories_get_no_hook(self):
        scenes = [scene("s1"), scene("s2")]
        packaging.package(scenes, "A Quiet Tale")
        self.assertEqual(["s1", "s2", "end"], [s["id"] for s in scenes])
        self.assertEqual("A Quiet Tale", scenes[-1]["card"]["title"])


if __name__ == "__main__":
    unittest.main()
