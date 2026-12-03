import unittest

import director
import spectacle


class SpectacleTests(unittest.TestCase):
    def stage(self, narration, setting="mountains", actors=(), props=()):
        cast = {actor["id"]: {"rig": "man"} for actor in actors}
        return director.normalise(
            {"setting": setting, "actors": list(actors), "props": list(props)},
            "s1", narration, 6, {}, cast, "ancient", director.manifest()
        )

    def test_vehicle_mentions_replace_icons_and_board_the_named_rider(self):
        for word, kind in (("chariot", "horse-drawn-chariot"), ("ship", "longship"), ("boat", "boat"),
                           ("cart", "cart"), ("vimana", "celestial-chariot"), ("horse", "saddle-horse")):
            with self.subTest(vehicle=word):
                scene = self.stage(f"Orpheus arrives on a radiant {word}." if word == "vimana"
                                   else f"Orpheus's {word} arrives.",
                                   actors=[{"id": "orpheus", "at": "left"}],
                                   props=[{"id": "ride", "kind": "icon", "icon": word, "at": "right"}])
                self.assertEqual(kind, next(p["kind"] for p in scene["props"] if p["id"] == scene["actors"][0]["on"]))
                self.assertFalse(any(p.get("icon") == word for p in scene["props"]))

    def test_descending_chariot_upgrades_existing_prop_and_keeps_its_rider(self):
        scene = self.stage("A glowing chariot descends from the clouds.",
                           actors=[{"id": "driver", "at": "right", "on": "car"}],
                           props=[{"id": "car", "kind": "chariot", "at": "right"}])
        car = next(p for p in scene["props"] if p["id"] == "car")
        flight = scene["timeline"][0]
        self.assertEqual((car["kind"], car["aura"]), ("celestial-chariot", True))
        self.assertEqual((flight["do"], flight["who"]), ("descend", "car"))
        self.assertLess(car["at"]["y"], flight["to"]["y"])
        self.assertEqual(scene["actors"][0]["on"], "car")
        self.assertEqual(scene["camera"][0], {"t": 0, "shot": "extreme-wide"})

    def test_vimana_takes_named_passenger_to_heaven_without_a_planned_vehicle(self):
        scene = self.stage("The vimana carries Ariadne to heaven.",
                           actors=[{"id": "ariadne", "at": "left"}])
        flight = scene["timeline"][0]
        car = next(p for p in scene["props"] if p["id"] == flight["who"])
        self.assertEqual(flight["do"], "ascend")
        self.assertGreater(car["at"]["y"], flight["to"]["y"])
        self.assertEqual(scene["actors"][0]["on"], car["id"])

    def test_god_appearing_in_the_sky_descends_without_a_vehicle(self):
        scene = self.stage("Odin appears in the night sky.", actors=[{"id": "odin", "at": "right"}])
        self.assertTrue(scene["actors"][0]["aura"])
        self.assertEqual(scene["timeline"][0]["who"], "odin")
        self.assertEqual(scene["timeline"][0]["do"], "descend")

    def test_landscape_openings_survive_continuity_and_ordinary_chariots_stay_grounded(self):
        actors = [{"id": "hero", "at": "left"}]
        scenes = [self.stage("The hero crosses the desert.", "desert", actors) for _ in range(3)]
        director.apply_rules(scenes)
        self.assertEqual([s["camera"][0]["shot"] for s in scenes], ["extreme-wide"] * 3)
        ordinary = self.stage("The hero drives the golden chariot into battle.", "battlefield", actors,
                              [{"id": "car", "kind": "chariot", "at": "right"}])
        self.assertEqual(ordinary["props"][0]["kind"], "chariot")
        self.assertNotEqual(ordinary["camera"][0]["shot"], "extreme-wide")

    def test_rider_speaking_from_a_vehicle_stands_on_it(self):
        for kind, word in [("celestial-chariot", "chariot"), ("cart", "cart"), ("boat", "boat")]:
            with self.subTest(kind=kind):
                scene = {
                    "setting": {"id": "sky"}, "duration": 6, "camera": [{}],
                    "props": [{"id": "vehicle", "kind": kind, "at": "right"}],
                    "actors": [{"id": name, "pose": "fly"} for name in ("freyja", "thor")],
                    "timeline": [{"who": "freyja", "do": "sit"}, {"who": "freyja", "do": "emote"}],
                }
                spectacle.stage(scene, f"Freyja calls from her golden {word}, challenging Thor.", {}, {})
                rider, listener = scene["actors"]
                self.assertEqual((rider["on"], rider["pose"]), ("vehicle", "stand"))
                self.assertNotIn("on", listener)
                self.assertEqual(scene["timeline"], [{"who": "freyja", "do": "emote"}])

    def test_charioteer_drives_with_the_owner_seated(self):
        scene = {
            "setting": {"id": "sky"}, "duration": 6, "camera": [{}],
            "props": [{"id": "car", "kind": "celestial-chariot", "at": "center"}],
            "actors": [{"id": name, "pose": "fly"} for name in ("helios", "charioteer")],
            "timeline": [{"who": "charioteer", "do": "pose", "pose": "fly"},
                         {"who": "charioteer", "do": "move"}, {"who": "car", "do": "move"}],
        }
        spectacle.stage(scene, "Helios's charioteer whips the horses, and the chariot wheels away.", {}, {})
        self.assertEqual([(actor["on"], actor["pose"]) for actor in scene["actors"]],
                         [("car", "sit"), ("car", "stand")])
        self.assertEqual(scene["timeline"], [{"who": "car", "do": "move"}])
