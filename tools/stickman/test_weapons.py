"""Archery from the narration (verbs.py "shoot") and its sound (sound.py)."""

import unittest

import director
import sound
import verbs

CATALOG = director.manifest()


def scene(actors, props=(), duration=5.0):
    return {"id": "s", "duration": duration, "setting": {"id": "forest"}, "actors": list(actors), "props": list(props),
            "timeline": [], "camera": [{"t": 0, "shot": "wide"}]}


class ShootTests(unittest.TestCase):
    def test_a_named_shot_puts_a_bow_in_hand_and_looses_on_the_word(self):
        s = scene([{"id": "rama", "at": "left"}, {"id": "ravana", "at": "right"}])
        self.assertEqual("shoot", verbs.act_line(s, "Rama shoots an arrow at Ravana.", {}, CATALOG))
        shot = next(a for a in s["timeline"] if a["do"] == "shoot")
        self.assertEqual((shot["who"], shot["target"]), ("rama", "ravana"))
        bow = next(p for p in s["props"] if p["id"] == s["actors"][0]["holding"])
        self.assertEqual(bow["kind"], "bow")
        # The target reels as the arrow arrives.
        hit = next(a for a in s["timeline"] if a["do"] == "stagger")
        self.assertEqual(hit["who"], "ravana")
        self.assertGreater(hit["t"], shot["t"] + verbs.SHOOT_RELEASE * shot["duration"])

    def test_an_existing_bow_is_used_and_a_full_hand_does_not_shoot(self):
        s = scene([{"id": "arjuna", "at": "left"}, {"id": "karna", "at": "right"}],
                  [{"id": "gandiva", "kind": "gandiva", "at": "center"}])
        verbs.act_line(s, "Arjuna draws his bow at Karna.", {}, CATALOG)
        self.assertEqual(s["actors"][0]["holding"], "gandiva")
        busy = scene([{"id": "arjuna", "at": "left", "holding": "jar"}, {"id": "karna", "at": "right"}],
                     [{"id": "jar", "kind": "jar", "at": "left"}])
        verbs.act_line(busy, "Arjuna shoots an arrow at Karna.", {}, CATALOG)
        self.assertFalse(any(a["do"] == "shoot" for a in busy["timeline"]))

    def test_the_director_knows_the_action(self):
        self.assertIn("shoot", director.ACTION_FIELDS if hasattr(director, "ACTION_FIELDS") else CATALOG["actions"])
        self.assertIn("shoot {who, target}", director.GUIDE)

    def test_a_shot_twangs_on_the_release(self):
        s = scene([{"id": "rama", "at": "left"}])
        s["timeline"] = [{"t": 1.0, "do": "shoot", "who": "rama", "target": "rama", "duration": 1.6}]
        self.assertIn((round(1.0 + 0.72 * 1.6, 3), "twang"), sound.cues(s))
        self.assertIn("twang", sound.SOUNDS)


if __name__ == "__main__":
    unittest.main()
