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


class GreekPlacesTests(unittest.TestCase):
    def test_greek_stories_stand_on_olympus_and_the_aegean(self):
        episode = {"tradition": "Greek", "scenes": [scene("s1", "olympus", "Zeus ruled Olympus."),
                                                     scene("s2", "sea", "Odysseus sailed the sea.")]}
        director.flat_places(episode)
        self.assertEqual(["olympus-flat", "aegean-sea-flat"], [s["setting"]["id"] for s in episode["scenes"]])
