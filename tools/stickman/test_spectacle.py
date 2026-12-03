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

    def test_thor_hammer_2_narrated_beats(self):
        cast = {cid: {"rig": "man", "name": cid.title()} for cid in ("thor", "loki", "thrym", "giant")}
        lines = [
            "Imagine the thunder god hiding his rage beneath a bride's veil, waiting for the moment to strike.",
            "Thor wakes to find his hammer Mjolnir gone, taken by the giant Thrym.",
            "Loki flies to Jötunheimr in Freyja's falcon cloak. Thrym will return the hammer only if Freyja becomes his bride.",
            "Thor is dressed in linen and jewels, and Loki takes the role of the bridesmaid beside him.",
            "Thor and Loki ride to Jötunheimr in a chariot drawn by goats, the wheels rumbling over the rocky road.",
            "At the feast, Thor devours an ox, eight salmon, and three barrels of drink.",
            "Loki tells Thrym the bride has eaten nothing for eight nights, longing for his hall.",
            "Thrym lifts the veil to kiss the bride, and recoils from the fire blazing in her eyes.",
            "Loki explains the bride has not slept, so Thrym orders Mjolnir brought to bless the marriage.",
            "Thor seizes Mjolnir from the bride's lap, rises, strikes Thrym and every giant. Humility wins back what pride cannot.",
        ]
        scenes = self.staged(lines, cast)
        scenes[0]["actors"] = scenes[0]["actors"][:1]
        scenes[0]["props"] = [{"id": "veil", "kind": "veil", "at": "left"}]
        scenes[4]["actors"] = scenes[4]["actors"][:2]
        scenes[4]["props"] = [{"id": "chariot", "kind": "chariot", "at": "left"},
                              {"id": "goat-draft", "kind": "icon", "icon": "goat", "at": "right"}]
        for i, scene in enumerate(scenes):
            scene["sequence"]["id"] = "feast" if i in (5, 6) else f"beat-{i}"
            scene["setting"] = {"id": "mountains" if i == 4 else "giant-hall"}
        self.plot(scenes, cast)
        def thor(scene):
            return next(actor for actor in scene["actors"] if actor["id"] == "thor")

        self.assertEqual(["veil"], thor(scenes[0])["costume"])
        self.assertNotIn("costume", thor(scenes[1]))
        self.assertTrue(any(cue.get("form") == "falcon" and cue["who"] == "loki" for cue in scenes[2]["timeline"]))
        self.assertTrue(any(cue["do"] == "fly" and cue["who"] == "loki" for cue in scenes[2]["timeline"]))
        self.assertEqual(["dress", "necklace", "veil"], next(
            cue["costume"] for cue in scenes[3]["timeline"] if cue["do"] == "costume"))
        self.assertTrue(all("veil" in thor(scene)["costume"] for scene in scenes[4:]))
        self.assertEqual(["goat-drawn-chariot"], [p["kind"] for p in scenes[4]["props"]])
        self.assertEqual("sit", thor(scenes[6])["pose"])
        self.assertTrue(any(cue["do"] == "give" and cue["who"] == "giant" and cue["lap"]
                            for cue in scenes[8]["timeline"]))
        self.assertEqual("thor", next(p["lap"] for p in scenes[9]["props"] if p["kind"] == "hammer"))
        cues = {cue["do"]: cue for cue in scenes[9]["timeline"]}
        self.assertLess(cues["pick-up"]["t"], cues["hold-up"]["t"])
        self.assertLess(cues["hold-up"]["t"], cues["strike"]["t"])
        self.assertNotIn("veil", cues["costume"]["costume"])
        director.counters.stage(scenes)
        self.assertTrue(all("counter" not in scene for scene in scenes))

    def test_costume_flight_team_and_wedding_across_myths(self):
        examples = [
            ("zeus", "hermes", "Zeus dons a bridal veil.", "Zeus flies as a swan.",
             "Zeus rides in a horse-drawn chariot.", "horse", "thunderbolt", "swan"),
            ("indra", "agni", "Indra is veiled in white linen.", "Indra flies in Agni's feather cloak.",
             "Indra rides in a chariot pulled by oxen.", "ox", "vajra", "falcon"),
        ]
        for hero, helper, costume, flight, ride, animal, object_name, form in examples:
            with self.subTest(hero=hero):
                name = hero.title()
                cast = {cid: {"rig": "man"} for cid in (hero, helper, "giant")}
                scenes = self.staged([costume, flight, f"{name} lands and speaks.", ride,
                                      f"{helper.title()} orders the {object_name} brought to bless the marriage.",
                                      f"{name} grabs the {object_name} from the bride's lap.",
                                      f"{name} tears off the veil."], cast)
                for i, scene in enumerate(scenes):
                    scene["sequence"]["id"] = f"beat-{i}"
                    scene["setting"] = {"id": "palace"}
                self.plot(scenes, cast)
                self.assertIn("veil", scenes[1]["actors"][0]["costume"])
                self.assertTrue(any(cue.get("form") == form for cue in scenes[1]["timeline"]))
                self.assertTrue(any(cue["do"] == "change-form" and cue["form"] is None
                                    for cue in scenes[2]["timeline"]))
                self.assertTrue(any(p["kind"] == f"{animal}-drawn-chariot" for p in scenes[3]["props"]))
                self.assertTrue(any(cue.get("lap") and cue.get("to") == hero for cue in scenes[4]["timeline"]))
                self.assertTrue(any(p.get("lap") == hero for p in scenes[5]["props"]))
                self.assertNotIn("veil", next(cue["costume"] for cue in scenes[6]["timeline"] if cue["do"] == "costume"))

    def test_saved_third_run_lines(self):
        cast = {cid: {"rig": "man", "name": cid.title()} for cid in
                ("thor", "loki", "freyja", "heimdall", "thrym", "giant", "goat")}
        cast["goat"]["rig"] = "goat"
        scenes = self.staged([
            "Imagine Thor, who wakes to find his hammer gone and the sky's thunder silent.",
            "In the Poetic Edda's Thrymskviða, Thor, guardian of Midgard, sends Loki to search for his missing hammer.",
            "Loki borrows Freyja's falcon-feather cloak and flies to Jötunheim to learn where the hammer went.",
            "Thrym the giant admits Mjolnir lies eight leagues beneath the earth, returned only if Freyja becomes his bride.",
            "In Asgard, Freyja's fury shakes the hall of the gods, and her necklace breaks loose.",
            "Heimdall proposes the gods dress Thor, the thunder god, in the bride's veil and keys.",
            "Thor rides to Jötunheim in his goat-drawn chariot, veiled and jeweled, with Loki beside him as the maid.",
            "Thor eats an ox and eight salmon, and drinks three casks of mead, while Thrym marvels at the bride's appetite.",
            "Loki explains that Freyja has eaten nothing for eight nights, longing for Jötunheim.",
            "Thrym lifts the veil, sees fiery eyes, and Loki explains she has not slept for eight nights.",
            "Thrym calls for Mjolnir to be brought in, to bless the wedding and lie in the bride's lap.",
            "Thor seizes Mjolnir and kills Thrym and his giant kin.",
            "Thor carries Mjolnir home to Asgard. Pride guards a hammer poorly; a veiled god keeps his power.",
        ], cast)
        groups = ("hammer-gone", "hammer-gone", "thrym-demand", "thrym-demand", "bride-plan", "bride-plan",
                  "ride-to-wedding", "wedding-feast", "wedding-feast-s9", "hammer-returns", "hammer-returns",
                  "hammer-returns", "home-again")
        actors = ("thor", "thor loki", "loki", "thrym loki", "freyja heimdall thor loki", "heimdall thor",
                  "thor loki goat", "thor loki thrym giant", "loki thrym thor giant", "thrym thor loki giant",
                  "giant thor loki thrym", "thor thrym loki giant", "thor")
        for i, (scene, group, participants) in enumerate(zip(scenes, groups, actors), 1):
            scene.update(id=f"s{i}", sequence={"id": group, "purpose": group, "cast": participants.split()},
                         setting={"id": "jotunheim" if i in (3, 4) else "giant-hall" if i in (8, 10, 11, 12)
                                  else "asgard" if i == 13 else "norse-hall"})
            scene["actors"] = [{"id": cid, "at": slot} for cid, slot in
                               zip(participants.split(), ("left", "center", "right", "far-right"))]
        for scene in scenes[:4]:
            scene["props"].append({"id": "hammer", "kind": "hammer", "at": "left"})
        director.apply_rules(scenes, cast=cast)
        hook, search, flight, arrival = scenes[:4]
        self.assertTrue(all(not any(p["kind"] == "hammer" for p in s["props"])
                            for s in (hook, search, flight, arrival)))
        self.assertTrue(any(c.get("form") == "falcon" and c["who"] == "loki" for c in flight["timeline"]))
        self.assertIsNone(next(a for a in arrival["actors"] if a["id"] == "loki").get("form"))
        ride = scenes[6]
        self.assertNotIn(ride["setting"]["id"], director.INDOOR_PLACES)
        self.assertEqual({"thor", "loki"}, {a["id"] for a in ride["actors"] if a.get("on") == "chariot"})
        self.assertEqual(["goat-drawn-chariot"], [p["kind"] for p in ride["props"]])
        self.assertEqual({"giant-hall"}, {s["setting"]["id"] for s in scenes[7:12]})
        delivery, attack, home = scenes[10:]
        self.assertTrue(any(c["do"] == "give" and c.get("lap") for c in delivery["timeline"]))
        self.assertTrue(any(c["do"] == "strike" and c["who"] == "thor" for c in attack["timeline"]))
        self.assertTrue(any(c["do"] == "costume" and c["costume"] == [] for c in attack["timeline"]))
        self.assertEqual([], home["actors"][0]["costume"])
        self.assertEqual("asgard", home["setting"]["id"])

    def test_costume_loss_flight_and_travel_across_traditions(self):
        examples = [
            ("Greek", "Perseus", "Hermes", "sword", "palace", "horse", "Perseus flew as a bird.",
             "Perseus attacks Hermes.", "Perseus sails to Seriphos."),
            ("Indian", "Arjuna", "Krishna", "bow", "indian-palace", "ox", "Arjuna takes falcon shape.",
             "Arjuna seizes his own bow.", "Arjuna journeys to Kurukshetra."),
        ]
        catalog = director.manifest()
        for tradition, hero, helper, weapon, hall, animal, flight, attack, travel in examples:
            with self.subTest(tradition=tradition):
                cid, other = hero.lower(), helper.lower()
                cast = {cid: {"rig": "man"}, other: {"rig": "man"}}
                lines = [
                    f"{hero} dons a veil and a dress as a disguise.",
                    f"{hero} finds his {weapon} stolen.",
                    f"{helper} searches for the missing {weapon}.",
                    flight,
                    f"{hero} landed and spoke to {helper}.",
                    f"{hero} rides to the gate in a {animal}-drawn chariot with {helper} beside him.",
                    f"{hero} sits in the hall.",
                    f"{helper} replies that the feast is ready.",
                    f"{hero} recovers the {weapon}.",
                    attack,
                    travel,
                ]
                scenes = self.staged(lines, cast)
                for i, scene in enumerate(scenes):
                    scene["setting"] = {"id": hall}
                    scene["sequence"]["id"] = f"beat-{i}"
                scenes[7]["setting"]["id"] = "forest"
                scenes[7]["sequence"]["id"] = "beat-6-s7"
                for scene in scenes[1:3]:
                    scene["props"] = [{"id": weapon, "kind": weapon, "at": "center"},
                                      {"id": "rack", "kind": "weapon-rack", "at": "center"}]
                plan = {s["id"]: {"setting": s["setting"]["id"], "sequence": dict(s["sequence"])} for s in scenes}
                rows = [(s["id"], s["narration"], 6, {}, False) for s in scenes]
                director.resolve_world(plan, rows, cast, tradition, catalog["settings"], catalog["rooms"])
                self.assertEqual(hall, plan["s7"]["setting"])
                self.assertNotIn(plan["s10"]["setting"], director.INDOOR_PLACES)
                self.plot(scenes, cast)
                for scene in scenes[1:3]:
                    self.assertEqual(["rack"], [p["id"] for p in scene["props"]])
                self.assertTrue(any(c.get("form") in {"bird", "falcon"} for c in scenes[3]["timeline"]))
                self.assertTrue(any(c["do"] == "change-form" and c["form"] is None for c in scenes[4]["timeline"]))
                self.assertEqual({cid, other}, {a["id"] for a in scenes[5]["actors"] if a.get("on") == "chariot"})
                self.assertEqual([f"{animal}-drawn-chariot"], [p["kind"] for p in scenes[5]["props"]])
                self.assertTrue(any(p["kind"] == weapon for p in scenes[8]["props"]))
                self.assertTrue(any(c["do"] == "costume" and c["costume"] == [] for c in scenes[9]["timeline"]))
                self.assertEqual([], scenes[10]["actors"][0]["costume"])

    def test_animal_cast_uses_species_rigs(self):
        rigs = director.manifest()["rig_options"]["rigs"]
        for words, rig in (("goat goats", "goat"), ("ram rams", "ram"), ("sheep", "sheep"),
                           ("cows oxen", "ox"), ("horses", "horse"), ("deer", "deer"),
                           ("wolves", "wolf"), ("dogs", "dog"), ("boars", "boar")):
            for name in words.split():
                look = {"rig": "ram"} if name == "ram" else None
                self.assertEqual(rig, director.gods.creature(name, look, rigs)["rig"])
        self.assertIsNone(director.gods.creature("ram", {"rig": "man"}, rigs))

    def test_duration_and_progression_in_greek_and_indian_lines(self):
        for lines, label in [
            (["Demeter searches for nine days.", "On the first day she asks Hecate.",
              "On the second day she asks Helios."], "DAY"),
            (["Nachiketa waits three days without food.", "For the first boon he asks to return home.",
              "For the second boon he asks about the fire.", "For the third boon he asks about death."], "BOON"),
        ]:
            scenes = self.staged(lines, {"demeter": {}, "nachiketa": {}})
            director.counters.stage(scenes)
            self.assertNotIn("counter", scenes[0])
            self.assertEqual(list(range(1, len(lines))), [scene["counter"]["count"] for scene in scenes[1:]])
            self.assertTrue(all(scene["counter"]["label"] == label for scene in scenes[1:]))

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
