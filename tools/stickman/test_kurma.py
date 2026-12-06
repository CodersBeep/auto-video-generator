import json
import unittest
from pathlib import Path

import gods

RIGS = json.loads((Path(__file__).resolve().parent.parent / "animator" / "manifest.json").read_text())["rig_options"]["rigs"]


class KurmaTest(unittest.TestCase):
    def test_manifest_offers_the_tortoise_rig(self):
        self.assertIn("tortoise", RIGS)

    def test_kurma_by_name_or_role_is_the_divine_tortoise(self):
        for name, look in (("kurma", {"rig": "large", "skin": "blue-green", "role": "Vishnu's tortoise form"}),
                           ("kurma-avatar", {"rig": "man"}), ("vishnus-form", {"rig": "large", "role": "Vishnu's tortoise form"})):
            for entry in (gods.creature(name, look, RIGS), gods.apply(name, look, {"rigs": RIGS})):
                self.assertEqual("tortoise", entry["rig"], name)
                self.assertTrue(entry["aura"])
                self.assertEqual("crown", entry["headwear"])
                self.assertEqual([], entry["attachments"])

    def test_any_tortoise_or_turtle_gets_the_rig_but_people_do_not(self):
        self.assertEqual("tortoise", gods.creature("the-turtle", None, RIGS)["rig"])
        self.assertEqual("tortoise", gods.creature("old-one", {"role": "a giant tortoise"}, RIGS)["rig"])
        self.assertNotIn("aura", gods.creature("tortoise", None, RIGS))
        self.assertIsNone(gods.creature("fisherman", {"role": "fisherman who rescues a turtle"}, RIGS))

    def test_without_the_rig_nothing_changes(self):
        self.assertIsNone(gods.creature("kurma", {}, ["man", "large"]))


if __name__ == "__main__":
    unittest.main()
