import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

import packs
from preview import WOODLAND_SCRIPT, plan_woodland
from scene_plan import from_script, render_record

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

    def test_general_narration_naming_a_chip_keeps_everyday_props(self):
        scenes = from_script([("cast-demo~phone~Hook", "Why does a phone chip get warm?"),
                              ("cast-resolution~phone~Answer", "Its phone battery works harder in the sun.")])
        self.assertEqual(["phone", "phone"], [scene["prop"] for scene in scenes])

    def test_woodland_script_cues_come_from_the_pack(self):
        self.assertEqual(["woods-wide", "woods-food", "woods-basket", "woods-wood"],
                         [shot for shot, _ in plan_woodland(WOODLAND_SCRIPT)])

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


@unittest.skipUnless(shutil.which("javac") and shutil.which("java"), "needs a JDK")
class RendererCapabilityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.classes = Path(tempfile.mkdtemp())
        subprocess.run(["javac", "-d", str(cls.classes), *map(str, sorted(HERE.glob("*.java")))], check=True)
        output = subprocess.run(["java", "-cp", str(cls.classes), "StickmanFrames", "--capabilities"],
                                capture_output=True, text=True, check=True).stdout
        cls.capabilities = {name: set(ids) for name, ids in json.loads(output).items()}

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.classes)

    def test_every_pack_id_is_drawable(self):
        cast = packs.shots("cast")
        named = {"props": packs.scene_props(), "backgrounds": packs.scene_backgrounds(),
                 "cast": [shot for shot, spec in cast.items() if "graphic" not in spec and "tableau" not in spec],
                 "graphics": {spec["graphic"] for spec in cast.values() if "graphic" in spec},
                 "tableaux": {spec["tableau"] for spec in cast.values() if "tableau" in spec},
                 **{kind: packs.shots(kind) for kind in ("woodland", "diagram", "myth")}}
        for group, ids in named.items():
            with self.subTest(group=group):
                self.assertEqual(set(), set(ids) - self.capabilities[group], f"{group} the renderer cannot draw")

    def test_scene_records_render_every_prop_and_background(self):
        backgrounds = sorted(self.capabilities["backgrounds"])
        with tempfile.TemporaryDirectory() as directory:
            for index, prop in enumerate(sorted(self.capabilities["props"])):
                scene = {"background": backgrounds[index % len(backgrounds)], "light": "day", "framing": "insert",
                         "move": "push", "cast": "none", "pose": "point", "expression": "neutral", "prop": prop,
                         "overlay": "keyword", "label": prop}
                path = Path(directory) / f"{prop}.json"
                path.write_text(json.dumps(render_record(scene)))
                with self.subTest(prop=prop):
                    frame = subprocess.run(["java", "-Djava.awt.headless=true", "-cp", str(self.classes),
                                            "StickmanFrames", str(path), "1", "", ""], capture_output=True)
                    self.assertEqual(0, frame.returncode, frame.stderr.decode())
                    self.assertEqual(1920 * 1080 * 3, len(frame.stdout))

    def test_unknown_background_fails_instead_of_drawing_a_hall(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "scene.json"
            record = render_record({"background": "hall", "light": "day", "framing": "wide", "move": "hold",
                                    "cast": "both", "pose": "open", "expression": "happy", "prop": "none",
                                    "overlay": "none", "label": ""})
            path.write_text(json.dumps({**record, "background": "volcano"}))
            frame = subprocess.run(["java", "-Djava.awt.headless=true", "-cp", str(self.classes),
                                    "StickmanFrames", str(path), "1", "", ""], capture_output=True, text=True)
            self.assertNotEqual(0, frame.returncode)
            self.assertIn("cannot draw background volcano", frame.stderr)


if __name__ == "__main__":
    unittest.main()
