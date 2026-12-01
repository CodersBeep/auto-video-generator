import re
import unittest
from pathlib import Path

import graphics
import icons
import packs
from ai_episode import validate_chapter

HERE = Path(__file__).parent
BASE = {"background": "abstract", "light": "day", "framing": "insert", "move": "hold", "cast": "none",
        "pose": "rest", "expression": "neutral", "prop": "none", "overlay": "none", "label": "Heading"}


class IconLibraryTests(unittest.TestCase):
    def test_library_keeps_only_svg_the_renderer_draws(self):
        for name, icon in icons.library().items():
            self.assertLessEqual(set(re.findall(r"<([a-zA-Z]+)", icon["svg"])), {"g", "path", "circle", "ellipse", "rect"}, name)

    def test_aliases_point_at_real_icons(self):
        self.assertEqual([], [f"{k} -> {v}" for k, v in icons.aliases().items() if not icons.exists(v)])

    def test_common_words_resolve(self):
        expected = {"rocket": "rocket", "rockets": "rocket", "car": "automobile", "money": "money-bag",
                    "coffee": "hot-beverage", "election": "ballot-box-with-ballot", "cricket": "cricket-game",
                    "hospital": "hospital", "Mobile Phone": "mobile-phone"}
        self.assertEqual(expected, {query: icons.resolve(query) for query in expected})

    def test_unknown_words_do_not_force_a_match(self):
        self.assertIsNone(icons.resolve("quarterly regulatory filing"))
        self.assertIsNone(icons.resolve(""))


class GraphicValidationTests(unittest.TestCase):
    def test_numbers_must_be_spoken(self):
        with self.assertRaisesRegex(ValueError, "show only numbers the line speaks"):
            graphics.build("bars", "Rice = 40%; Wheat = 25%", "Rice covers 40 percent of farmland.")
        record = graphics.build("bars", "Rice = 40%; Wheat = 25%", "Rice is 40 percent and wheat 25 percent.")
        self.assertEqual(["40%", "25%"], [row["value"] for row in record["items"]])

    def test_thousands_separators_match_either_way(self):
        graphics.build("stat", "1,400 = new schools", "The state opened 1400 new schools.")

    def test_item_counts_and_lengths(self):
        with self.assertRaisesRegex(ValueError, "compare needs 2 items"):
            graphics.build("compare", "Only one = side", "")
        with self.assertRaisesRegex(ValueError, "longer than 22"):
            graphics.build("steps", "A step name that is far too long to fit; Two", "")
        with self.assertRaisesRegex(ValueError, "without ~ or \\|"):
            graphics.build("timeline", "1900 = a | b; 1950 = c", "")

    def test_map_resolves_common_names_and_keeps_the_spoken_label(self):
        record = graphics.build("map", "USA; the UK; India", "")
        self.assertEqual(["USA", "the UK", "India"], [row["label"] for row in record["items"]])
        highlighted = {c["name"] for c in record["countries"] if c["highlight"]}
        self.assertEqual({"USA", "the UK", "India"}, highlighted)
        with self.assertRaisesRegex(ValueError, "no map outline for 'Atlantis'"):
            graphics.build("map", "Atlantis", "")

    def test_steps_and_compare_pick_icons(self):
        steps = graphics.build("steps", "Plant the seed; Water it = water; Harvest = wheat", "")
        found = [row["icon"] for row in steps["items"]]
        self.assertTrue(found[0], "the step text alone should find an icon")
        self.assertEqual(["water-wave", "sheaf-of-rice"], found[1:], "an explicit hint after = wins")


class PlannerTests(unittest.TestCase):
    pack = packs.get("general")

    def beat(self, shot, narration, data="", icon="rocket"):
        return {"shot": shot, "narration": narration, "prop": "box", "label": "Label", "icon": icon, "data": data}

    def test_chapter_carries_icon_and_data(self):
        beats = validate_chapter({"beats": [
            self.beat("cast-demo", "Why did launches get cheaper after reuse began?"),
            self.beat("info-stat", "Boosters have landed more than 400 times so far.", "400 = booster landings")]},
            2, None, self.pack)
        self.assertEqual("cast-demo~box~rocket~Label~~", beats[0][0])
        self.assertEqual("info-stat~box~rocket~Label~400 = booster landings~", beats[1][0])

    def test_info_shots_cannot_be_adjacent(self):
        with self.assertRaisesRegex(ValueError, r"Beat 2 \(info-stat\): follow an info shot with a presenter shot"):
            validate_chapter({"beats": [
                self.beat("info-map", "It started in India and spread to China.", "India; China"),
                self.beat("info-stat", "Over 400 sites opened.", "400 = sites")]}, 2, None, self.pack)

    def test_last_attempt_turns_invalid_info_shots_into_presenter_shots(self):
        beats = validate_chapter({"beats": [
            self.beat("cast-arrive", "Why did launch costs fall so far?"),
            self.beat("info-bars", "Costs fell sharply over the decade.", "Old = 90; New = 10"),
            self.beat("cast-debate", "Engineers still argue about engine wear.")]}, 3, None, self.pack, downgrade=True)
        shots = [packs.parse_beat(action)["shot"] for action, _ in beats]
        self.assertNotIn("info-bars", shots)
        self.assertNotIn(shots[1], ("cast-arrive", "cast-debate"), "the fallback must not repeat a neighbour")
        self.assertEqual("", packs.parse_beat(beats[1][0])["data"])

    def test_invalid_graphic_names_the_beat(self):
        with self.assertRaisesRegex(ValueError, r"Beat 1 \(info-bars\): show only numbers"):
            validate_chapter({"beats": [self.beat("info-bars", "Costs fell sharply over the decade.", "Old = 90; New = 10")]},
                             1, None, self.pack)

if __name__ == "__main__":
    unittest.main()
