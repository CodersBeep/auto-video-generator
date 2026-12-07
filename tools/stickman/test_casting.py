import unittest

import casting
import director
import gods
import verbs


class IndianPresetTests(unittest.TestCase):
    catalog = director.manifest()
    options = catalog["rig_options"]

    def apply(self, cid, **look):
        return gods.apply(cid, {"rig": "man", **look}, self.options, "indian")

    def test_named_figures_pick_their_front_presets(self):
        for name, preset in (("hanuman", "hanuman"), ("rama", "rama"), ("sita", "sita"), ("ravana", "ravana"),
                             ("brahma", "brahma"), ("vayu", "vayu"), ("agni", "agni"), ("varuna", "varuna"),
                             ("yama", "yama"), ("surya", "surya"), ("ganesha", "ganesha"), ("kartikeya", "kartikeya"),
                             ("jambavan", "jambavan"), ("kesari", "kesari"), ("sugriva", "sugriva"), ("angad", "angad")):
            with self.subTest(name=name):
                look = self.apply(name)
                self.assertEqual(preset, look.get("preset"))
                self.assertIn(preset, self.options["presets"])
                self.assertTrue(director.has_front_view(look, self.catalog))

    def test_vanaras_have_monkey_heads_and_vayu_is_not_varuna(self):
        for name in ("kesari", "sugriva", "angad", "hanuman"):
            self.assertEqual("monkey", self.apply(name)["head"])
        self.assertEqual("bear", self.apply("jambavan")["head"])
        self.assertEqual("elephant", self.apply("ganesha")["head"])
        self.assertNotEqual(self.apply("vayu")["preset"], self.apply("varuna")["preset"])

    def test_a_child_is_the_same_person_on_the_child_rig(self):
        child = self.apply("hanuman-child", name="Child Hanuman", role="young monkey boy")
        self.assertEqual(("child", "monkey", "hanuman-child"), (child["rig"], child["head"], child["preset"]))
        self.assertIn("tail", child["attachments"])
        bystander = self.apply("villager-child", role="village child at the shore")
        self.assertEqual("child", bystander["rig"])
        self.assertNotIn("preset", bystander)
        self.assertEqual("man", self.apply("hanuman")["rig"])
        self.assertNotEqual("child", self.apply("anjana", role="mother of the child")["rig"])


class CastingTests(unittest.TestCase):
    options = director.manifest()["rig_options"]

    def setUp(self):
        make = lambda cid, **look: gods.apply(cid, {"rig": "man", **look}, self.options, "indian")
        self.cast = {
            "hanuman": make("hanuman", name="Hanuman", major=True),
            "hanuman-child": make("hanuman-child", name="Child Hanuman", role="young monkey boy", major=True),
            "villager-child": make("villager-child", role="village child", major=False),
            "indra": make("indra", name="Indra", major=True),
        }

    def test_the_child_is_the_story_child_not_a_bystander(self):
        self.assertEqual("hanuman-child", casting.young_lead(self.cast))
        self.assertEqual(["hanuman-child"], verbs.mentions("Indra's fear grew as the child climbed higher.", self.cast)[-1:])
        self.assertNotIn("villager-child", verbs.mentions("The boy laughed at first.", self.cast))

    def test_one_version_of_a_person_per_line(self):
        self.assertEqual(["hanuman"], verbs.mentions("Crowds fill the lanes for Hanuman Jayanti.", self.cast))
        self.assertEqual(["hanuman-child"], verbs.mentions("The hungry child Hanuman saw the sun.", self.cast))

    def test_bystanders_only_join_crowd_lines(self):
        present = {"present": ["hanuman-child", "villager-child"], "enters": {}, "leaves": {}, "falls": [], "moves": [],
                   "transforms": {}, "dialogue": [], "facing": []}
        kept = casting.thin_presence("Aimed it at the soaring child.", present, self.cast)["present"]
        self.assertEqual(["hanuman-child"], kept)
        crowd = casting.thin_presence("Village children point at the sea.", present, self.cast)["present"]
        self.assertIn("villager-child", crowd)

    def test_close_ups_are_never_on_a_bystander(self):
        scene = {"actors": [{"id": "villager-child"}, {"id": "indra"}], "camera": [{"t": 0, "shot": "close", "on": "villager-child"}]}
        self.assertTrue(casting.close_up_subject(scene, self.cast))
        self.assertEqual("indra", scene["camera"][0]["on"])


if __name__ == "__main__":
    unittest.main()
