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


class PlotContinuityTests(unittest.TestCase):
    def staged(self, lines, cast):
        scenes = []
        for i, line in enumerate(lines):
            scenes.append({"id": f"s{i}", "narration": line, "duration": 6, "sequence": {"id": "first"},
                           "actors": [{"id": cid, "at": slot} for cid, slot in
                                      zip(cast, ("left", "center", "right", "far-right"))],
                           "props": [], "timeline": [], "camera": [{"t": 0, "shot": "wide"}]})
        return scenes

    def plot(self, scenes, cast):
        import story
        story.plot_continuity(scenes, cast, director.manifest()["props"])

    def test_saved_thor_lines_follow_costume_form_and_hammer(self):
        cast = {name: director.gods.apply(name, {"rig": "man"}) for name in ("thor", "loki", "freyja", "thrym")}
        scenes = self.staged([
            "In the Poetic Edda's Thrymskviða, Thor wakes in Asgard to find Mjolnir gone from beside him.",
            "Freyja gives Loki her falcon cloak for the flight north.",
            "Loki flies to Thrym in falcon shape, searching for the stolen hammer.",
            "Thor pulls on a bridal veil and fastens the necklace Brisingamen.",
            "Thrym lifts the veil to kiss the bride, but Loki explains her fiery eyes are sleeplessness.",
            "Thrym orders Mjolnir brought in to bless the bride, and it is laid in her lap.",
            "Thor seizes Mjolnir from the bride's lap and strikes down Thrym.",
            "Thor throws off the veil and reveals himself.",
        ], cast)
        scenes[0]["props"].append({"id": "hammer", "kind": "hammer", "at": "left"})
        scenes[5]["actors"] = [{"id": "giant", "at": "left"}, {"id": "thor", "at": "center"},
                               {"id": "thrym", "at": "right"}]
        cast["giant"] = director.gods.apply("giant", {"rig": "man"})
        for s in scenes[4:]:
            s["sequence"] = {"id": "wedding"}
        self.plot(scenes, cast)
        self.assertFalse(scenes[0]["props"])
        self.assertIn({"id": "falcon-cloak", "kind": "cloak", "at": "right", "scale": 1, "scripted": True},
                      scenes[1]["props"])
        self.assertEqual("loki", next(c["who"] for c in scenes[2]["timeline"] if c["do"] == "change-form"))
        self.assertEqual(["dress", "necklace", "veil"], scenes[3]["timeline"][0]["costume"])
        self.assertNotIn("form", scenes[4]["actors"][1])
        self.assertTrue(any(c["do"] == "lift-veil" and c["who"] == "thor" for c in scenes[4]["timeline"]))
        self.assertTrue(any(c["do"] == "give" and c["lap"] and c["who"] == "giant" for c in scenes[5]["timeline"]))
        self.assertEqual("thor", next(p["lap"] for p in scenes[6]["props"] if p["kind"] == "hammer"))
        cues = {c["do"]: c for c in scenes[6]["timeline"]}
        self.assertLess(cues["pick-up"]["t"], cues["strike"]["t"])
        self.assertEqual(cues["knock-back"]["t"], cues["effect"]["t"])
        self.assertEqual("shockwave", cues["effect"]["kind"])
        self.assertEqual([], scenes[7]["timeline"][-1]["costume"])

    def test_greek_and_indian_cues(self):
        examples = [
            ("zeus", "hermes", "typhon", "Zeus disguises himself as a pilgrim.",
             "Zeus takes the form of a swan.", "Hermes gives Zeus the thunderbolt.",
             "Zeus seizes the thunderbolt and strikes down Typhon.", "swan"),
            ("indra", "vishvakarma", "vritra", "Indra is dressed as an ascetic.",
             "Indra becomes a wolf.", "Vishvakarma hands him the vajra.",
             "Indra seizes the vajra and strikes down Vritra.", "wolf"),
        ]
        for hero, donor, foe, dress, transform, give, strike, animal in examples:
            with self.subTest(hero=hero):
                cast = {cid: {"rig": "man"} for cid in (hero, donor, foe)}
                scenes = self.staged([dress, transform, f"{hero.title()} returns to his own shape.",
                                      give, strike], cast)
                scenes[3]["actors"].pop()
                self.plot(scenes, cast)
                self.assertEqual(["cloak", "robe"], scenes[0]["timeline"][0]["costume"])
                self.assertEqual(animal, scenes[1]["timeline"][0]["form"])
                self.assertIsNone(scenes[2]["timeline"][0]["form"])
                self.assertEqual("lightning", scenes[3]["props"][0]["kind"])
                self.assertTrue(any(a["do"] == "give" and a["to"] == hero for a in scenes[3]["timeline"]))
                self.assertTrue(any(a["do"] == "knock-back" and a["who"] == foe for a in scenes[4]["timeline"]))

    def test_norse_figures_have_distinct_designs(self):
        from gods import apply, distinct_looks
        cast = {cid: apply(cid, {"rig": "man"}) for cid in
                ("thor", "loki", "freyja", "odin", "heimdall", "giant", "thrym")}
        distinct_looks(cast)
        self.assertEqual(len(cast), len({(look["rig"], look.get("colour"), look.get("headwear"))
                                        for look in cast.values()}))
        self.assertEqual(("red", "ginger", "tunic", "hammer"),
                         tuple(cast["thor"][field] for field in ("colour", "hair_colour", "outfit", "item")))
        self.assertEqual(["necklace", "cloak"], cast["freyja"]["costume"])
        self.assertEqual(["eye-patch"], cast["odin"]["attachments"])
        self.assertEqual("spear", cast["odin"]["item"])
        self.assertEqual("horn", cast["heimdall"]["item"])
        self.assertTrue(cast["thrym"]["giant"])
