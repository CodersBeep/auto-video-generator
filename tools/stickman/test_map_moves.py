"""Wave 3 D2: territory changing hands, front lines with arrows and a typed place label (maps.py)."""
import copy
import unittest

import maps
import remotion_render

BORDER = {
    "view": "region:Jammu and Kashmir", "zoom_from": "country:India",
    "regions": [{"name": "region:Jammu and Kashmir", "label": "Princely state",
                 "changes_hands": {"label": "Indian state", "at_word": "acceded"}}],
    "fronts": [{"through": [{"lat": 34.4, "lon": 73.5}, {"lat": 33.6, "lon": 74.2}],
                "push": "north-east", "label": "Raiders"}],
    "place_label": "Kashmir",
}


class MapMovesTest(unittest.TestCase):
    def test_a_region_changes_hands_after_it_has_shaded(self):
        record = maps.build(copy.deepcopy(BORDER))
        region = record["regions"][0]
        self.assertNotIn("side", region)  # gold is the default and is not written
        turn = region["turn"]
        self.assertEqual(turn["label"], "Indian state")
        self.assertAlmostEqual(turn["start"], region["start"] + maps.TURN_AFTER, places=2)
        red = maps.build({**copy.deepcopy(BORDER), "regions": [{"name": "region:Jammu and Kashmir", "side": "red"}]})
        self.assertEqual(red["regions"][0]["side"], "red")
        with self.assertRaisesRegex(maps.MapError, "gold or red"):
            maps.build({**copy.deepcopy(BORDER), "regions": [{"name": "region:Jammu and Kashmir", "side": "blue"}]})

    def test_a_front_draws_with_a_bearing_and_its_label_on_the_line(self):
        record = maps.build(copy.deepcopy(BORDER))
        front, = record["fronts"]
        self.assertEqual(front["push"], maps.PUSHES["north-east"])
        self.assertEqual(len(front["paths"]), 1)
        self.assertEqual(front["label"], "Raiders")
        self.assertNotIn("side", front)  # red is a front's default
        lon, lat = front["label_at"]
        self.assertTrue(73.5 <= lon <= 74.2 and 33.6 <= lat <= 34.4)
        for broken, message in (({"through": [{"lat": 34, "lon": 74}], "push": "north"}, "two points"),
                                ({**BORDER["fronts"][0], "push": "upward"}, "push is one of"),
                                ({**BORDER["fronts"][0], "side": "green"}, "gold or red")):
            with self.assertRaisesRegex(maps.MapError, message):
                maps.build({**copy.deepcopy(BORDER), "fronts": [broken]})
        with self.assertRaises(maps.MapError):
            maps.build({**copy.deepcopy(BORDER), "fronts": [BORDER["fronts"][0]] * (maps.MAX_FRONTS + 1)})

    def test_the_place_label_types_in_once_the_camera_settles_and_the_scene_holds_for_it(self):
        record = maps.build(copy.deepcopy(BORDER))
        typed = record["typed"]
        self.assertEqual(typed["text"], "Kashmir")
        camera = record["camera"]
        self.assertAlmostEqual(typed["start"], camera["start"] + camera["duration"], places=1)
        self.assertGreaterEqual(maps.last_moment(record), typed["start"] + maps.typing_seconds("Kashmir") + 1.0)
        self.assertLessEqual(maps.typing_seconds("x" * 100), 1.4)
        kinds = [kind for kind, _ in maps.timed_elements(record)]
        self.assertIn("fronts", kinds)
        self.assertIn("turns", kinds)
        self.assertGreaterEqual(maps.last_moment(record), record["regions"][0]["turn"]["start"] + maps.TURN_SECONDS)

    def test_the_turn_lands_on_its_spoken_word_but_never_before_the_region_shades(self):
        record = maps.build(copy.deepcopy(BORDER))
        scene = {"id": "border", "duration": 4.0, "map": record,
                 "words": [(0.1, 0.4, "The"), (7.0, 7.5, "acceded")]}
        remotion_render.fit_map(scene)
        region = scene["map"]["regions"][0]
        self.assertGreaterEqual(region["turn"]["start"], region["start"] + 0.7)
        self.assertGreaterEqual(scene["duration"], maps.last_moment(scene["map"]))


if __name__ == "__main__":
    unittest.main()
