import unittest

import director
import emblems
import gods
import shotlist

CATALOG = director.manifest()


class EmblemTests(unittest.TestCase):
    def test_emblem_kind_by_name_and_role(self):
        for name, kind in (("rahu", "emblem-eclipse-demon"), ("Ravana", "emblem-demon-king"), ("kali", "emblem-dark-goddess"),
                           ("garuda", "emblem-bird-lord"), ("fenrir", "emblem-wolf")):
            with self.subTest(name=name):
                self.assertEqual(kind, emblems.emblem_kind(name))
        self.assertEqual("emblem-demon", emblems.emblem_kind("khara", {"role": "a fierce rakshasa"}))
        self.assertIsNone(emblems.emblem_kind("rama"))

    def test_every_emblem_and_coil_prop_is_in_the_catalog(self):
        props = CATALOG["props"]
        for kind, _ in emblems.EMBLEMS:
            self.assertIn(kind, props)
        for kind in ("emblem-demon", "coiled-mountain", "coiled-pillar", "lotus-seat"):
            self.assertIn(kind, props)

    def test_only_a_face_detail_becomes_an_emblem(self):
        cast = {"rahu": {"rig": "large", "name": "Rahu"}}
        self.assertEqual(("prop", "emblem-eclipse-demon"),
                         emblems.emblem_shot(("person", "rahu"), "face", "detail", cast, CATALOG))
        self.assertIsNone(emblems.emblem_shot(("person", "rahu"), None, "character", cast, CATALOG))
        self.assertIsNone(emblems.emblem_shot(("person", "rahu"), "hand", "detail", cast, CATALOG))

    def test_coil_around_a_mountain_or_pillar(self):
        self.assertEqual(("prop", "coiled-mountain"),
                         emblems.coil_shot("The serpent wrapped itself around the mountain.", "object", None, CATALOG))
        self.assertEqual(("prop", "coiled-pillar"),
                         emblems.coil_shot("A snake coiled round the pillar.", "object", None, CATALOG))
        self.assertIsNone(emblems.coil_shot("The mountain rose.", "object", None, CATALOG))
        self.assertIsNone(emblems.coil_shot("The serpent wrapped around the mountain.", "object", ("person", "x"), CATALOG))

    def test_durga_and_kali_pick_their_presets(self):
        options = CATALOG["rig_options"]
        for name, preset in (("durga", "durga"), ("kali", "kali")):
            self.assertEqual(preset, gods.apply(name, {"rig": "woman"}, options, "indian").get("preset"))
        self.assertIn("durga", options["presets"])


if __name__ == "__main__":
    unittest.main()
