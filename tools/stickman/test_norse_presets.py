import unittest

import director
import gods
import sound

NORSE_PLACES = ("yggdrasil-flat", "asgard-flat", "jotunheim-flat", "fjord-flat")


class NorsePresetTests(unittest.TestCase):
    catalog = director.manifest()

    def test_norse_gods_pick_their_front_view_presets(self):
        options = self.catalog["rig_options"]
        for name, preset in (("odin", "odin"), ("the-allfather", "odin"), ("thor", "thor"), ("loki", "loki"), ("freya", "freyja"),
                             ("frigg", "frigg"), ("tyr", "tyr"), ("heimdall", "heimdall"), ("baldr", "baldr"), ("hel", "hel"),
                             ("frost-giant", "jotunn")):
            with self.subTest(name=name):
                look = gods.apply(name, {"rig": "man"}, options, "norse")
                self.assertEqual(preset, look.get("preset"))
                self.assertIn(preset, options["presets"])

    def test_generic_norse_roles_and_names(self):
        options = self.catalog["rig_options"]
        for name, role, preset in (("sigrun", "a valkyrie", "valkyrie"), ("sindri", "master smith", "dwarf-smith"),
                                   ("thrym", "king of the giants", "jotunn"), ("bjorn", "a viking raider", "viking"),
                                   ("einherjar", "", "viking")):
            with self.subTest(name=name):
                look = gods.apply(name, {"rig": "man", "role": role}, options, "norse")
                self.assertEqual(preset, look.get("preset"))
                self.assertIn(preset, options["presets"])

    def test_norse_roles_stay_out_of_other_stories_and_other_people(self):
        options = self.catalog["rig_options"]
        self.assertNotIn("preset", gods.apply("bjorn", {"rig": "man", "role": "a viking raider"}, options, "greek"))
        self.assertNotIn("preset", gods.apply("old-woman", {"rig": "woman", "role": "a giant's wife"}, options, "norse"))
        # Indian behaviour is unchanged.
        self.assertEqual("deva", gods.apply("guard", {"rig": "man", "role": "a deva"}, options, "indian")["preset"])
        self.assertEqual("vishnu", gods.apply("vishnu", {"rig": "man"}, options, "indian")["preset"])

    def test_flat_norse_places_are_offered_and_have_sound(self):
        places = self.catalog["settings"]
        for place in NORSE_PLACES:
            with self.subTest(place=place):
                self.assertIn(place, places)
                self.assertTrue(places[place]["description"])
                self.assertTrue(place in sound.AMBIENCE_FOR or place in sound.QUIET_PLACES)
        self.assertIn("asgard-flat", sound.QUIET_PLACES)
        self.assertEqual("sea", sound.AMBIENCE_FOR["fjord-flat"])


if __name__ == "__main__":
    unittest.main()
