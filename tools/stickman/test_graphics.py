import json
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

import graphics
import icons
import packs
from ai_episode import validate_chapter
from scene_plan import from_script, render_record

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

    def test_scenes_use_icons_graphics_and_older_plans(self):
        scenes = from_script([
            ("cast-demo~box~rocket~Reuse~", "Why did rocket launches get cheaper?"),
            ("info-map~box~~Launch sites~India; China", "India and China both launch often."),
            ("cast-reaction~gear~Old format", "Older plans made in the workshop still load."),
            ("cast-resolution~box~trophy~Answer~", "The phone in your pocket shows the same idea.")])
        self.assertEqual("icon:rocket", scenes[0]["prop"])
        self.assertEqual({"type": "map", "data": "India; China"}, scenes[1]["graphic"])
        self.assertEqual("gear", scenes[2]["prop"])
        self.assertEqual("phone", scenes[3]["prop"], "a pack prop named in the narration beats the icon")
        record = render_record(scenes[0])
        self.assertIn("rocket", record["icons"])


@unittest.skipUnless(shutil.which("javac") and shutil.which("java"), "needs a JDK")
class GraphicRenderingTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.classes = Path(tempfile.mkdtemp())
        subprocess.run(["javac", "-d", str(cls.classes), *map(str, sorted(HERE.glob("*.java")))], check=True)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.classes)

    def java(self, *args):
        return subprocess.run(["java", "-Djava.awt.headless=true", "-cp", str(self.classes), "StickmanFrames", *args],
                              capture_output=True)

    def test_every_library_icon_is_drawable(self):
        result = self.java("--check-icons", str(icons.LIBRARY))
        self.assertEqual(0, result.returncode, result.stderr.decode())
        self.assertIn(f"{len(icons.library())} icons drawable", result.stdout.decode())

    def test_every_graphic_type_renders(self):
        samples = {
            "timeline": ("1903 = First flight; 1969 = Moon landing; 2015 = Booster lands", ""),
            "bars": ("Shuttle = 54,500 dollars; Falcon 9 = 2,700 dollars", "From 54500 dollars down to 2700 dollars."),
            "steps": ("Separate = rocket; Flip and burn = fire; Land = ship", ""),
            "compare": ("Renting = flexible, no deposit; Buying = builds equity over time", ""),
            "map": ("India; Brazil", ""),
            "stat": ("1.4 billion = people live in India", "About 1.4 billion people live there."),
        }
        with tempfile.TemporaryDirectory() as directory:
            for kind, (data, narration) in samples.items():
                path = Path(directory) / f"{kind}.json"
                path.write_text(json.dumps(render_record({**BASE, "narration": narration,
                                                         "graphic": {"type": kind, "data": data}})))
                with self.subTest(kind=kind):
                    frame = self.java(str(path), "30", "", "")
                    self.assertEqual(0, frame.returncode, frame.stderr.decode())
                    self.assertEqual(30 * 1920 * 1080 * 3, len(frame.stdout))
                    self.assertNotEqual(frame.stdout[:1920 * 1080 * 3], frame.stdout[-1920 * 1080 * 3:], "graphic should animate")

    def test_icon_prop_renders(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "icon.json"
            path.write_text(json.dumps(render_record({**BASE, "cast": "both", "framing": "wide", "prop": "icon:rocket",
                                                     "extra_props": [{"id": "icon:satellite", "x": .8, "y": .3}]})))
            frame = self.java(str(path), "1", "", "")
            self.assertEqual(0, frame.returncode, frame.stderr.decode())

    def test_icons_must_ship_with_the_scene(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "icon.json"
            record = render_record({**BASE, "prop": "icon:rocket"})
            path.write_text(json.dumps({**record, "icons": {}}))
            frame = self.java(str(path), "1", "", "")
            self.assertNotEqual(0, frame.returncode)
            self.assertIn("cannot draw prop icon:rocket", frame.stderr.decode())


if __name__ == "__main__":
    unittest.main()
