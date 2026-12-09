import os
import unittest
from unittest import mock

import name_reveals


def scene(sid, narration, actors, duration=6.0, words=None, **extra):
    return {"id": sid, "narration": narration, "duration": duration,
            "actors": [{"id": a} if isinstance(a, str) else a for a in actors], "words": words or [], **extra}


def timed(narration, start=0.0, step=0.4):
    return [[start + i * step, start + i * step + 0.3, word] for i, word in enumerate(narration.split())]


class NameRevealTest(unittest.TestCase):
    def setUp(self):
        patcher = mock.patch.dict(os.environ, {"NAME_REVEALS": "1"})
        patcher.start()
        self.addCleanup(patcher.stop)

    def episode(self):
        lines = [
            "Long ago, the god Hanuman leapt toward the sun.",
            "The sage Narada watched as Hanuman flew higher.",
            "Indra saw the child and raised his thunderbolt.",
            "Hanuman fell, and Indra turned away.",
        ]
        return {
            "cast": {"hanuman": {"preset": "hanuman"}, "indra": {"preset": "indra", "name": "Indra"},
                     "narada": {"name": "Narada"}, "soldier-1": {}, "villager": {"name": "Villager"}},
            "scenes": [
                scene("s1", lines[0], ["hanuman", "soldier-1"], words=timed(lines[0])),
                scene("s2", lines[1], ["narada", "hanuman"], words=timed(lines[1])),
                scene("s3", lines[2], ["indra", "hanuman"], words=timed(lines[2])),
                scene("s4", lines[3], ["hanuman", "indra"], words=timed(lines[3])),
            ],
        }

    def test_major_characters_are_named_once_on_their_spoken_name(self):
        episode = self.episode()
        self.assertEqual(name_reveals.assign(episode), ["Hanuman", "Indra"])
        first = episode["scenes"][0]["name_reveal"]
        self.assertEqual(first["who"], "hanuman")
        # "Hanuman" is the 5th word, said at 1.6 s.
        self.assertAlmostEqual(first["start"], 1.6 - name_reveals.LEAD, places=3)
        self.assertEqual(first["epithet"], "the mighty son of the wind")
        self.assertEqual(episode["scenes"][2]["name_reveal"]["who"], "indra")
        self.assertEqual(sum("name_reveal" in s for s in episode["scenes"]), 2)

    def test_minor_and_generic_figures_get_none(self):
        episode = self.episode()
        name_reveals.assign(episode)
        named = {s["name_reveal"]["who"] for s in episode["scenes"] if "name_reveal" in s}
        self.assertNotIn("narada", named)  # named once only
        self.assertNotIn("soldier-1", named)
        self.assertNotIn("villager", named)

    def test_reveals_stay_apart_and_fit_their_scene(self):
        episode = self.episode()
        for s in episode["scenes"]:
            s["duration"] = 3.0  # too close together on the clock
        revealed = name_reveals.assign(episode)
        self.assertEqual(len(revealed), 1)
        [reveal] = [s["name_reveal"] for s in episode["scenes"] if "name_reveal" in s]
        self.assertGreaterEqual(3.0 - reveal["start"], name_reveals.MIN_ROOM)
        self.assertLessEqual(reveal["start"] + reveal["duration"], 3.0 + 1e-9)

    def test_a_short_scene_after_the_name_moves_the_reveal_later(self):
        episode = self.episode()
        episode["scenes"][0]["duration"] = 2.5  # the name is said at 1.6 s: too little room
        name_reveals.assign(episode)
        self.assertNotIn("name_reveal", episode["scenes"][0])
        self.assertEqual(episode["scenes"][1]["name_reveal"]["who"], "hanuman")

    def test_switch_off(self):
        episode = self.episode()
        with mock.patch.dict(os.environ, {"NAME_REVEALS": "0"}):
            self.assertEqual(name_reveals.assign(episode), [])
        self.assertFalse(any("name_reveal" in s for s in episode["scenes"]))

    def test_hit_sound_lands_on_the_title(self):
        episode = self.episode()
        name_reveals.assign(episode)
        [(t, sound)] = name_reveals.hits(episode["scenes"][0])
        self.assertEqual(sound, "name-hit")
        self.assertGreater(t, episode["scenes"][0]["name_reveal"]["start"])
        import sound as sound_module
        self.assertIn("name-hit", sound_module.SOUNDS)


if __name__ == "__main__":
    unittest.main()
