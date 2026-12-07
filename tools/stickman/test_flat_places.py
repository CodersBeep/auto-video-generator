import unittest

import director


def scene(sid, place, narration, transition="cut"):
    return {"id": sid, "setting": {"id": place}, "narration": narration, "transition_in": transition}


class FlatPlacesTests(unittest.TestCase):
    def test_story_places_become_flat_worlds_and_held_pairs_stay_equal(self):
        episode = {"scenes": [scene("s1", "svarga", "Indra ruled heaven."),
                              scene("s2", "svarga", "The sage arrived.", "continue"),
                              scene("s3", "forest", "He walked into the forest."),
                              scene("s4", "rocky-coast", "They reached the shore.")]}
        director.flat_places(episode)
        self.assertEqual(["svarga-flat", "svarga-flat", "forest-dark", "rocky-coast"],
                         [s["setting"]["id"] for s in episode["scenes"]])

    def test_the_shore_is_the_ocean_of_milk_only_in_the_churning(self):
        episode = {"scenes": [scene("s1", "rocky-coast", "Gods and asuras began to churn the ocean.")]}
        director.flat_places(episode)
        self.assertEqual("milk-ocean", episode["scenes"][0]["setting"]["id"])

    def test_image_backdrops_keep_their_fallback(self):
        first = scene("s1", "svarga", "Heaven.")
        first["setting"]["image"] = {"src": "images/x.png", "ground": 0.78}
        director.flat_places({"scenes": [first]})
        self.assertEqual("svarga", first["setting"]["id"])


if __name__ == "__main__":
    unittest.main()


class OceanPassageTests(unittest.TestCase):
    def test_the_churning_holds_the_white_ocean(self):
        episode = {"scenes": [scene("s1", "sea", "They began to churn the ocean."),
                              scene("s2", "cosmic-void", "Poison rose."),
                              scene("s3", "indian-palace", "Shiva drank the poison."),
                              scene("s3b", "indian-palace", "His throat turned blue.", "continue"),
                              scene("s4", "indian-palace", "Back in the palace, the gods rejoiced.")]}
        director.flat_places(episode)
        self.assertEqual(["milk-ocean", "cosmic-void", "milk-ocean", "milk-ocean", "indian-palace"],
                         [s["setting"]["id"] for s in episode["scenes"]])

    def test_other_stories_keep_their_sea(self):
        episode = {"scenes": [scene("s1", "sea", "Hanuman leapt across the sea.")]}
        director.flat_places(episode)
        self.assertEqual("sea", episode["scenes"][0]["setting"]["id"])


def staged(sid, place, narration, transition="dissolve", **extra):
    return {"id": sid, "setting": {"id": place}, "narration": narration, "transition_in": transition,
            "actors": [], "props": [], "timeline": [], **extra}


class NorsePlacesTests(unittest.TestCase):
    def test_asgard_stands_as_the_flat_world_like_the_other_pantheons(self):
        episode = {"tradition": "Norse", "scenes": [scene("s1", "asgard", "Odin ruled Asgard."),
                                                     scene("s2", "asgard", "Thor arrived.", "continue")]}
        director.flat_places(episode)
        self.assertEqual(["asgard-flat", "asgard-flat"], [s["setting"]["id"] for s in episode["scenes"]])


class NarratedPlaceTests(unittest.TestCase):
    def run_pass(self, scenes, tradition="Indian"):
        episode = {"tradition": tradition, "cast": {}, "scenes": scenes}
        director.narrated_places(episode)
        return [s["setting"]["id"] for s in episode["scenes"]]

    def test_the_shore_in_the_line_beats_the_sea_and_the_palace_the_plan_held(self):
        scenes = [staged("s1", "sea", "A monkey army gathered on the sandy shore."),
                  staged("s2", "indian-palace", "Angad stepped forward and asked who could leap."),
                  staged("s3", "indian-palace", "Hanuman sat quietly on the sand.")]
        self.assertEqual(["sandy-shore"] * 3, self.run_pass(scenes))

    def test_a_line_that_names_a_hall_leaves_the_held_place(self):
        scenes = [staged("s1", "sea", "The army waited on the shore."),
                  staged("s2", "indian-palace", "The king called them into the palace hall.")]
        self.assertEqual(["sandy-shore", "indian-palace"], self.run_pass(scenes))

    def test_a_held_pair_stays_one_place(self):
        scenes = [staged("s1", "indian-palace", "They walked the forest path."),
                  staged("s2", "indian-palace", "Nobody spoke.", "continue")]
        self.assertEqual(["forest", "forest"], self.run_pass(scenes))

    def test_a_chapter_card_ends_the_hold(self):
        scenes = [staged("s1", "sea", "They stood on the shore."),
                  {"id": "c1", "card": {"title": "Next"}, "narration": "", "setting": {"id": "plain"}},
                  staged("s2", "indian-palace", "The king spoke.")]
        self.assertEqual(["sandy-shore", "plain", "indian-palace"], self.run_pass(scenes))

    def test_a_comparison_is_not_a_place_and_the_sky_is_left_alone(self):
        scenes = [staged("s1", "sea", "He grew until he stood like a mountain."),
                  staged("s2", "sky", "He leapt from the peak into the clouds.")]
        self.assertEqual(["sea", "sky"], self.run_pass(scenes))

    def test_places_follow_the_tradition(self):
        self.assertEqual(["fjord-shore"], self.run_pass([staged("s1", "norse-hall", "Longships touched the shore.")], "Norse"))
        self.assertEqual(["norse-pine-forest"], self.run_pass([staged("s1", "norse-hall", "Thor walked into the forest.")], "Norse"))

    def test_peak_lines_stay_on_a_mountain_and_a_climb_goes_to_the_summit(self):
        scenes = [staged("s1", "mount-meru", "Anjana prayed on a windy mountain."),
                  staged("s2", "sea-cliff", "He climbed to the peak.")]
        self.assertEqual(["mount-meru", "mountain-summit"], self.run_pass(scenes))


class TerrainChoiceTests(unittest.TestCase):
    """The places the director picks from the words of a line (the Hanuman lines are the cases that went wrong)."""
    def pick(self, line, place="sea", tradition="Indian"):
        episode = {"tradition": tradition, "cast": {}, "scenes": [staged("s1", place, line)]}
        director.narrated_places(episode)
        return episode["scenes"][0]["setting"]["id"]

    def test_the_hanuman_army_gathers_on_a_sandy_shore(self):
        self.assertEqual("sandy-shore", self.pick("Years later, a monkey army gathered on the sandy shore of the southern sea."))

    def test_the_hanuman_climb_goes_to_the_summit(self):
        self.assertEqual("mountain-summit", self.pick("Hanuman climbed to the peak of the mountain, his whole body ready to leap.", "indian-palace"))

    def test_shore_words_pick_the_sand_and_rock_words_pick_the_rocks(self):
        for line in ("They waited on the beach.", "The fleet reached the coast.", "Gathered by the sea, on the sand."):
            self.assertEqual("sandy-shore", self.pick(line, "indian-palace"), line)
        self.assertEqual("rocky-shore", self.pick("Waves crashed on the rocky shore.", "indian-palace"))
        self.assertEqual("rocky-mountain", self.pick("He scrambled over the crags.", "indian-palace"))
        self.assertEqual("rocky-mountain", self.pick("Boulders blocked the path through the mountains.", "indian-palace"))

    def test_summit_words(self):
        for line in ("He stood on the mountain and shouted.", "At the summit he rested.", "The mountaintop was bare."):
            self.assertEqual("mountain-summit", self.pick(line, "indian-palace"), line)

    def test_a_cliff_over_the_sea(self):
        self.assertEqual("cliff-over-sea", self.pick("She stood at the cliff edge above the waves.", "indian-palace"))

    def test_norse_shores_stay_fjords(self):
        self.assertEqual("fjord-shore", self.pick("The longships reached the shore.", "norse-hall", "Norse"))

    def test_every_new_place_is_in_the_catalog_with_its_ground(self):
        settings = director.manifest()["settings"]
        for name in ("sandy-shore", "rocky-mountain", "mountain-summit", "cliff-over-sea", "rocky-shore", "sea-crossing"):
            self.assertIn(name, settings)
            self.assertGreater(len(settings[name]["description"]), 60)
        self.assertTrue(settings["sea-crossing"].get("water"))
        for name in ("sandy-shore", "rocky-mountain", "mountain-summit", "cliff-over-sea", "rocky-shore"):
            self.assertFalse(settings[name].get("water"), name)


class NoBoatOnTheShoreTests(unittest.TestCase):
    """Root cause: afloat() gave every figure on a water place a boat. It now needs the line to name one."""
    def wet_scene(self, line, actors=2):
        return {"id": "s1", "narration": line, "setting": {"id": "sea"}, "props": [], "timeline": [],
                "actors": [{"id": f"m{i}", "at": {"x": 0.3 + 0.2 * i, "y": 0.58}} for i in range(actors)]}

    def settle(self, scene):
        director.afloat(scene, {}, director.manifest())
        return scene

    def test_a_shore_line_gets_the_sand_and_no_boats(self):
        scene = self.settle(self.wet_scene("A monkey army gathered by the water."))
        self.assertEqual("sandy-shore", scene["setting"]["id"])
        self.assertEqual([], scene["props"])
        self.assertTrue(all("on" not in a and "y" not in a["at"] for a in scene["actors"]))

    def test_a_named_boat_keeps_the_sea_and_gets_boats(self):
        scene = self.settle(self.wet_scene("They sailed out in a ship."))
        self.assertEqual("sea", scene["setting"]["id"])
        self.assertEqual(2, len([p for p in scene["props"] if p["kind"] == "boat"]))

    def test_raft_and_sailing_count_as_boats(self):
        for line in ("They built a raft.", "The crew went sailing at dawn."):
            self.assertEqual("sea", self.settle(self.wet_scene(line))["setting"]["id"], line)

    def test_one_figure_leaping_the_sea_is_drawn_from_the_sky(self):
        scene = self.settle(self.wet_scene("Hanuman leapt across the sea.", actors=1))
        self.assertEqual("sea-crossing", scene["setting"]["id"])
        self.assertEqual("fly", scene["actors"][0]["pose"])
        self.assertEqual([], scene["props"])


class UnrequestedBoatTests(unittest.TestCase):
    def boat_scene(self, narration):
        return staged("s1", "sea", narration, actors=[{"id": "a", "at": {"x": 0.4, "y": 0.58}, "on": "boat-a"}],
                      props=[{"id": "boat-a", "kind": "boat", "at": "center"}])

    def test_no_boat_unless_the_line_speaks_of_one(self):
        scenes = [self.boat_scene("The monkeys waited by the water.")]
        director.unrequested_boats(scenes, director.manifest()["settings"])
        self.assertEqual([], scenes[0]["props"])
        self.assertNotIn("on", scenes[0]["actors"][0])
        self.assertEqual("sandy-shore", scenes[0]["setting"]["id"])

    def test_a_named_boat_stays(self):
        scenes = [self.boat_scene("They rowed a boat across the water.")]
        director.unrequested_boats(scenes, director.manifest()["settings"])
        self.assertEqual(1, len(scenes[0]["props"]))
        self.assertEqual("sea", scenes[0]["setting"]["id"])


class GreekPlacesTests(unittest.TestCase):
    def test_greek_stories_stand_on_olympus_and_the_aegean(self):
        episode = {"tradition": "Greek", "scenes": [scene("s1", "olympus", "Zeus ruled Olympus."),
                                                     scene("s2", "sea", "Odysseus sailed the sea.")]}
        director.flat_places(episode)
        self.assertEqual(["olympus-flat", "aegean-sea-flat"], [s["setting"]["id"] for s in episode["scenes"]])
