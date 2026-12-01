"""Scene shots that show the topic itself: settings, costumed characters and tableau records."""
import unittest
import unittest.mock
from pathlib import Path

import ai_episode
import characters
import graphics
import packs
from ai_episode import validate_chapter

HERE = Path(__file__).parent
BASE = {"background": "ancient", "light": "day", "framing": "wide", "move": "hold", "cast": "none",
        "pose": "rest", "expression": "neutral", "prop": "none", "overlay": "none", "label": "Heading"}


class LookTests(unittest.TestCase):
    def test_things_are_not_people(self):
        for thing in ("box", "storm cloud", "golden ship", "old temple"):
            with self.subTest(thing=thing):
                self.assertIsNone(characters.look_for(thing))

    def test_role_sets_costume_and_words_override_it(self):
        king = characters.look_for("bearded king")
        self.assertEqual(("robe", "crown", True), (king["outfit"], king["headwear"], king["beard"]))
        pandora = characters.look_for("young woman in a white robe")
        self.assertEqual(("robe", "long"), (pandora["outfit"], pandora["hair"]))
        self.assertEqual(characters.vocabulary()["colours"]["white"], pandora["outfit_color"])

    def test_colour_words_find_hair_skin_and_clothes(self):
        look = characters.look_for("dark skinned farmer with red hair in a blue tunic")
        vocab = characters.vocabulary()
        self.assertEqual("dark", look["skin"])
        self.assertEqual(vocab["hair_colours"]["red"], look["hair_color"])
        self.assertEqual(vocab["colours"]["blue"], look["outfit_color"])

    def test_setting_dresses_people_without_a_costume(self):
        self.assertEqual("spacesuit", characters.look_for("woman", "space")["outfit"])
        self.assertEqual("robe", characters.look_for("man", "ancient")["outfit"])
        self.assertEqual("uniform", characters.look_for("soldier", "ancient")["outfit"], "a role's costume wins")

    def test_unnamed_people_get_stable_distinct_clothes(self):
        first = characters.look_for("man", name="Epimetheus")
        self.assertEqual(first, characters.look_for("man", name="Epimetheus"))
        colours = {characters.look_for("man", name=name)["outfit_color"] for name in ("Zeus", "Hermes", "Hephaestus")}
        self.assertGreater(len(colours), 1)

    def test_children_are_smaller(self):
        self.assertTrue(characters.look_for("little girl")["child"])
        self.assertFalse(characters.look_for("woman")["child"])


class TableauTests(unittest.TestCase):
    def test_pandora_scene(self):
        tableau = graphics.build_tableau("reveal", "Pandora = young woman in a white robe; box; evils = storm cloud",
                                         "ancient")
        self.assertEqual("reveal", tableau["type"])
        pandora, box, evils = tableau["subjects"]
        self.assertEqual(("Pandora", "robe"), (pandora["name"], pandora["look"]["outfit"]))
        self.assertEqual(("", "package", None), (box["name"], box["icon"], box["look"]))
        self.assertEqual("cloud-with-lightning-and-rain", evils["icon"])

    def test_undrawable_subjects_are_dropped_but_one_must_remain(self):
        tableau = graphics.build_tableau("wide", "farmer; zxqvbn", "village")
        self.assertEqual(1, len(tableau["subjects"]))
        with self.assertRaisesRegex(ValueError, "nothing to draw"):
            graphics.build_tableau("wide", "zxqvbn", "")

    def test_counts_and_types(self):
        with self.assertRaises(ValueError):
            graphics.build_tableau("wide", "a; b; c; d", "")
        with self.assertRaises(ValueError):
            graphics.build_tableau("sideways", "box", "")


class PlannerTests(unittest.TestCase):
    pack = packs.get("general")

    def beat(self, shot, narration, data="", setting="ancient"):
        return {"shot": shot, "narration": narration, "prop": "box", "label": "Label", "icon": "package",
                "data": data, "setting": setting}

    def test_scene_beat_carries_setting_and_subjects(self):
        beats = validate_chapter({"beats": [
            self.beat("scene-reveal", "Pandora lifted the lid and every evil flew out.", "Pandora = young woman; box")]},
            1, None, self.pack)
        parsed = packs.parse_beat(beats[0][0])
        self.assertEqual(("scene-reveal", "ancient", "Pandora = young woman; box"),
                         (parsed["shot"], parsed["setting"], parsed["data"]))

    def test_trailing_filler_words_are_dropped(self):
        lines = ["Pandora stares at the jar, curiosity tugging her mind now.",
                 "Hope stays with every person who suffers, now and always."]
        beats = validate_chapter({"beats": [self.beat(shot, line, "Pandora = young woman")
                                            for shot, line in zip(("scene-reveal", "scene-wide"), lines)]},
                                 2, None, self.pack)
        self.assertEqual(["Pandora stares at the jar, curiosity tugging her mind.", lines[1]],
                         [narration for _, narration in beats])

    def test_the_animator_engine_skips_java_scene_pictures(self):
        crowded = {"beats": [self.beat("scene-journey", "The caravan crosses deserts, mountains, rivers and seas.",
                                       "desert; mountains; river; sea")]}
        with self.assertRaisesRegex(ValueError, "needs"):
            validate_chapter(crowded, 1, None, self.pack)
        with unittest.mock.patch.object(ai_episode, "ANIMATOR_ENGINE", True):
            beats = validate_chapter(crowded, 1, None, self.pack)
        self.assertEqual("scene-journey", packs.parse_beat(beats[0][0])["shot"])

    def test_unknown_setting_is_rejected_then_dropped(self):
        bad = {"beats": [self.beat("cast-demo", "Why did the jar matter so much?", setting="volcano")]}
        with self.assertRaisesRegex(ValueError, "setting must be one of"):
            validate_chapter(bad, 1, None, self.pack)
        beats = validate_chapter(bad, 1, None, self.pack, downgrade=True)
        self.assertEqual("", packs.parse_beat(beats[0][0])["setting"])

    def test_undrawable_scene_becomes_a_presenter_shot_on_the_last_attempt(self):
        bad = {"beats": [self.beat("scene-wide", "Nobody knows what was really inside.", "zxqvbn")]}
        with self.assertRaisesRegex(ValueError, r"Beat 1 \(scene-wide\): nothing to draw"):
            validate_chapter(bad, 1, None, self.pack)
        beats = validate_chapter(bad, 1, None, self.pack, downgrade=True)
        self.assertNotIn("tableau", self.pack.shots[packs.parse_beat(beats[0][0])["shot"]])

if __name__ == "__main__":
    unittest.main()
