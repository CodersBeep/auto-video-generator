import json
import shutil
import tempfile
import unittest
from pathlib import Path

import packs

HERE = Path(__file__).parent


class PackSelectionTests(unittest.TestCase):
    def test_topics_pick_the_matching_pack(self):
        self.assertEqual("woodland", packs.detect(["How prehistoric people kept a fire going"]).id)
        self.assertEqual("quantum", packs.detect(["Why qubits need cold labs"]).id)
        self.assertEqual("general", packs.detect(["Why supermarkets put milk at the back"]).id)

    def test_general_topics_do_not_offer_specialist_diagrams(self):
        general, quantum = packs.get("general"), packs.get("quantum")
        self.assertNotIn("qubit", general.planner_props)
        self.assertIn("qubit", quantum.planner_props)
        self.assertTrue(set(general.planner_props) <= set(quantum.planner_props))

    def test_cast_names_come_from_the_pack(self):
        prompt = packs.get("quantum").text("review")
        self.assertIn("only Sam and Jo", prompt)
        self.assertNotIn("{cast", packs.get("general").text("instructions"))


class PackValidationTests(unittest.TestCase):
    def load_with(self, **files):
        directory = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, directory)
        shutil.copy(HERE / "packs" / "general.json", directory)
        for name, data in files.items():
            (directory / f"{name}.json").write_text(json.dumps(data))
        return packs.load(directory)

    def test_extending_pack_inherits_and_adds_props(self):
        loaded = self.load_with(space={"id": "space", "extends": "general", "description": "Space",
                                       "topic": ["rocket|orbit"], "props": {"box": {"planner": False}}})
        self.assertEqual(loaded["general"].shots.keys(), loaded["space"].shots.keys())
        self.assertNotIn("box", loaded["space"].planner_props)

    def test_story_voice_rules_stay_in_the_story_format(self):
        general = self.load_with()["general"]
        story = general.with_format("story")
        for instruction in ("challenge a specific assumption", "start with Imagine",
                            "a direct question with a precise detail", "Valmiki Ramayana",
                            "aphorism", "vary sentence length"):
            with self.subTest(instruction=instruction):
                self.assertIn(instruction, story.text("instructions"))
                self.assertNotIn(instruction, general.with_format("explainer").text("instructions"))

    def test_shot_setups_must_use_rig_options(self):
        general = json.loads((HERE / "packs" / "general.json").read_text())
        general["id"] = "broken"
        general["shots"]["cast-demo"]["pose"] = "cartwheel"
        with self.assertRaisesRegex(ValueError, "broken.json: shot cast-demo needs pose"):
            self.load_with(broken=general)

    def test_inheritance_loops_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "loops"):
            self.load_with(a={"id": "a", "extends": "b"}, b={"id": "b", "extends": "a"})

    def test_cues_must_target_pack_shots(self):
        with self.assertRaisesRegex(ValueError, "unknown shot"):
            self.load_with(myth={"id": "myth", "kind": "myth", "description": "Myth",
                                 "shots": {"one": {"description": "a shot"}}, "cues": [["storm", "two"]]})


if __name__ == "__main__":
    unittest.main()
