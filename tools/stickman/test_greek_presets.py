import unittest

import director
import gods
import sound


class GreekPresetTests(unittest.TestCase):
    options = director.manifest()["rig_options"]

    def apply(self, name, tradition="greek", **look):
        return gods.apply(name, {"rig": "man", **look}, self.options, tradition)

    def test_every_greek_god_picks_the_preset_of_its_name(self):
        for name in gods.GREEK_PRESETS:
            with self.subTest(name=name):
                self.assertIn(name, self.options["presets"])
                self.assertEqual(name, self.apply(name)["preset"])
        self.assertEqual("zeus", self.apply("the-thunderer")["preset"])
        self.assertEqual("ares", self.apply("mars")["preset"])
        self.assertEqual("heracles", self.apply("hercules")["preset"])

    def test_generic_greek_figures_by_name_and_role(self):
        self.assertEqual("hero", self.apply("achilles")["preset"])
        self.assertEqual("titan", self.apply("atlas")["preset"])
        self.assertEqual("nymph", self.apply("calypso", role="a nymph of the island")["preset"])
        self.assertEqual("citizen", self.apply("fisher", role="a village farmer")["preset"])
        self.assertEqual("hero", self.apply("guard", role="a hoplite soldier")["preset"])
        for preset in ("hero", "titan", "nymph", "citizen"):
            self.assertIn(preset, self.options["presets"])

    def test_plain_names_get_no_greek_preset_outside_a_greek_story(self):
        self.assertNotIn("preset", self.apply("farmer", tradition="indian", role="a farmer"))
        self.assertEqual("viking", self.apply("guard", tradition="norse", role="a soldier").get("preset"))  # Norse, not Greek
        self.assertNotIn("preset", self.apply("old-man", tradition=None))

    def test_indian_behaviour_is_unchanged(self):
        self.assertEqual("vishnu", self.apply("vishnu", "indian")["preset"])
        self.assertEqual("deva", self.apply("guard", "indian", role="a deva of heaven")["preset"])
        self.assertEqual("sage", self.apply("durvasa", "indian")["preset"])
        # A Greek-style role in an Indian story is not a Greek hero.
        self.assertNotIn("preset", self.apply("guard", "indian", role="a soldier"))

    def test_athena_holds_a_shield_because_the_aegis_is_on_her_chest(self):
        self.assertEqual("shield", gods.ICONOGRAPHY["athena"]["offhand"])
        self.assertEqual("staff", gods.ICONOGRAPHY["hera"]["item"])

    def test_greek_flat_places_are_offered_and_have_sound_rules(self):
        places = director.manifest()["settings"]
        for place in ("olympus-flat", "underworld-flat", "aegean-sea-flat"):
            self.assertIn(place, places)
            self.assertEqual(["Greek"], places[place]["traditions"])
        self.assertEqual("sea", sound.AMBIENCE_FOR["aegean-sea-flat"])
        self.assertLessEqual({"olympus-flat", "underworld-flat"}, sound.QUIET_PLACES)


if __name__ == "__main__":
    unittest.main()
