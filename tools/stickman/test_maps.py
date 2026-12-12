import copy
import unittest

import compile_topic
import maps
import remotion_render

KASHMIR = {
    "view": "region:Jammu and Kashmir", "zoom_from": "country:India",
    "regions": [{"name": "region:Jammu and Kashmir", "label": "Jammu and Kashmir"}],
    "pins": [{"label": "Srinagar", "at_word": "srinagar"}, {"label": "Pahalgam", "lat": 34.0161, "lon": 75.315},
             {"label": "Jammu"}],
    "lines": [{"boundary": "Line of control", "between": ["India", "Pakistan"], "label": "Line of Control"}],
    "heading": "Kashmir",
}


def inside_box(point, box):
    return box[0] <= point[0] <= box[2] and box[1] <= point[1] <= box[3]


class NamesTest(unittest.TestCase):
    def test_countries_states_and_places_are_found_by_their_usual_names(self):
        self.assertEqual(maps.country("USA")["iso"], "USA")
        self.assertEqual(maps.country("india")["name"], "India")
        self.assertEqual(maps.state("Punjab, Pakistan")["iso"], "PAK")
        self.assertEqual(maps.state("Punjab", prefer=["IND"])["iso"], "IND")
        name, lon, lat = maps.place("Srinagar")
        self.assertEqual(name, "Srinagar")
        self.assertAlmostEqual(lon, 74.81, delta=0.1)
        self.assertAlmostEqual(lat, 34.1, delta=0.1)

    def test_names_the_map_cannot_place_say_what_to_do(self):
        with self.assertRaisesRegex(maps.MapError, "Narnia"):
            maps.build({"view": "country:Narnia"})
        with self.assertRaisesRegex(maps.MapError, "Punjab"):
            maps.state("Punjab")  # India and Pakistan both have one
        with self.assertRaisesRegex(maps.MapError, "Xyzzyville"):
            maps.build({"view": "country:India", "pins": [{"label": "Xyzzyville"}]})
        self.assertTrue(maps.check({"view": "country:India", "pins": [{"label": f"P{i}", "lat": 20, "lon": 78}
                                                                     for i in range(9)]}))


class BuildTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.record = maps.build(copy.deepcopy(KASHMIR))

    def test_the_camera_zooms_from_the_country_to_everything_drawn(self):
        camera = self.record["camera"]
        self.assertEqual(camera["start"], maps.ZOOM_START)
        self.assertGreater(camera["duration"], 1.4)
        self.assertGreater(camera["from"][2] - camera["from"][0], 3 * (camera["to"][2] - camera["to"][0]))
        for pin in self.record["pins"]:
            self.assertTrue(inside_box(pin["at"], camera["to"]), pin)

    def test_an_explicit_site_view_keeps_nearby_pins_apart(self):
        view = [70.207, 23.883, 70.221, 23.893]
        record = maps.build({"view": view, "pins": [
            {"label": "North stream", "lat": 23.891, "lon": 70.212},
            {"label": "South stream", "lat": 23.8855, "lon": 70.216},
        ]})
        west, south, east, north = record["camera"]["to"]
        self.assertLess(east - west, 0.02)
        self.assertLess(north - south, 0.015)
        for pin in record["pins"]:
            self.assertTrue(inside_box(pin["at"], record["camera"]["to"]), pin)

    def test_elements_come_in_one_after_another_after_the_zoom(self):
        starts = [entry["start"] for _, entry in maps.timed_elements(self.record)]
        settle = self.record["camera"]["start"] + self.record["camera"]["duration"]
        self.assertEqual(starts, sorted(starts))
        self.assertGreaterEqual(min(starts), settle - 0.4)
        self.assertEqual(self.record["pins"][0]["at_word"], "srinagar")

    def test_the_line_of_control_is_one_dashed_stroke_with_a_label(self):
        line = self.record["lines"][0]
        self.assertEqual(line["style"], "dashed")
        self.assertEqual(len(line["paths"]), 1)
        self.assertGreater(len(line["paths"][0]), 20)
        self.assertEqual(line["label"], "Line of Control")

    def test_labels_name_the_neighbours_and_stay_off_the_shaded_region(self):
        names = [label["text"] for label in self.record["labels"]]
        self.assertIn("Pakistan", names)
        self.assertIn("India", names)
        region = self.record["regions"][0]
        self.assertTrue(any(maps.inside(region["at"], ring) for ring in region["rings"]))

    def test_the_zoom_has_a_coarse_layer_and_a_detailed_one(self):
        self.assertIn("detail", self.record)
        coarse = sum(len(ring) for country in self.record["land"] for ring in country["rings"])
        self.assertLess(coarse, 20000)
        self.assertTrue(any(country.get("focus") for country in self.record["detail"]["land"]))

    def test_a_route_runs_between_two_cities(self):
        record = maps.build({"view": "region:Punjab, India", "pins": [{"label": "Delhi", "place": "New Delhi"},
                                                                      {"label": "Srinagar"}],
                             "routes": [{"from": "Delhi", "to": "Srinagar", "label": "Delhi to Srinagar"}]})
        route = record["routes"][0]
        self.assertAlmostEqual(route["points"][0][1], 28.6, delta=0.2)
        self.assertAlmostEqual(route["points"][-1][1], 34.1, delta=0.2)
        self.assertIn("label_at", route)

    def test_a_built_map_is_left_as_it_is(self):
        self.assertIs(maps.build(self.record), self.record)

    def test_base_survives_compile_and_prepare_with_the_same_geometry_and_pin_starts(self):
        beat = {"id": "terrain", "say": "Srinagar lies in the Kashmir Valley."}
        show = {"type": "map", "view": [73, 32, 77, 36], "zoom_from": "country:India",
                "pins": [{"label": "Srinagar", "at_word": "Srinagar"}]}
        defaults = compile_topic.map_scene(beat, show, None, [])
        self.assertNotIn("base", defaults["map"])
        for base in ("flat", "relief", "paper"):
            scene = compile_topic.map_scene(beat, {**show, "base": base}, None, [])
            self.assertEqual(scene["map"]["base"], base)
            self.assertAlmostEqual(scene["map_seconds"], defaults["map_seconds"] + (0.22 if base == "paper" else 0))
            remotion_render.prepare({"scenes": [scene]})
            self.assertEqual(scene["map"].pop("base"), base)
            self.assertEqual(scene["map"], maps.build(defaults["map"]))
        with self.assertRaisesRegex(ValueError, r"beat terrain: map: base must be flat, relief or paper"):
            compile_topic.map_scene(beat, {**show, "base": "satellite"}, None, [])


class TimingTest(unittest.TestCase):
    def test_elements_move_onto_their_spoken_word_and_the_scene_holds_for_them(self):
        scene = {"id": "kashmir", "duration": 4.0, "map": maps.build(copy.deepcopy(KASHMIR)),
                 "words": [(0.2, 0.5, "In"), (6.1, 6.6, "Srinagar,")]}
        moved = remotion_render.fit_map(scene)
        self.assertEqual(scene["map"]["pins"][0]["start"], 6.0)
        self.assertEqual(moved, ['kashmir map pin on "srinagar" at 6.00s'])
        self.assertGreaterEqual(scene["duration"], maps.last_moment(scene["map"]))

    def test_the_compiler_writes_the_compact_map_and_resolves_previous(self):
        notes = []
        first = compile_topic.map_scene({"id": "a", "say": "India."}, {"type": "map", "view": "country:India"},
                                        None, notes)
        second = compile_topic.map_scene(
            {"id": "b", "say": "Here is Kashmir and Srinagar."},
            {"type": "map", "view": "region:Jammu and Kashmir", "zoom_from": "previous",
             "pins": [{"label": "Srinagar", "at_word": "Srinagar"}]}, first["map"]["view"], notes)
        self.assertEqual(second["map"]["zoom_from"], "country:India")
        self.assertEqual(second["map"]["pins"][0]["at_word"], "Srinagar")
        self.assertGreater(second["map"]["pins"][0]["start"], 0)
        self.assertGreater(second["map_seconds"], 3)
        compile_topic.map_scene({"id": "c", "say": "x"}, {"type": "map", "zoom_from": "previous"}, None, notes)
        self.assertTrue(any("no map comes before it" in note for note in notes))
        with self.assertRaisesRegex(ValueError, "beat d: map:"):
            compile_topic.map_scene({"id": "d", "say": "x"}, {"type": "map", "view": "country:Narnia"}, None, [])


if __name__ == "__main__":
    unittest.main()
