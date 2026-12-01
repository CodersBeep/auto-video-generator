"""Scene shots that show the topic itself: settings, costumed characters and tableau records."""
import json
import shutil
import subprocess
import tempfile
import unittest
import unittest.mock
from pathlib import Path

import ai_episode
import characters
import graphics
import packs
from ai_episode import validate_chapter
from scene_plan import from_script, render_record

HERE = Path(__file__).parent
BASE = {"background": "ancient", "light": "day", "framing": "wide", "move": "hold", "cast": "none",
        "pose": "rest", "expression": "neutral", "prop": "none", "overlay": "none", "label": "Heading"}


class LookTests(unittest.TestCase):
    def test_things_are_not_people(self):
        for thing in ("box", "storm cloud", "golden ship", "old temple"):
            with self.subTest(thing=thing):
                self.assertIsNone(characters.look_for(thing))

    def test_role_sets_costume_and_words_override_it(self):
        king = characters.look_for("bearded king")
        self.assertEqual(("robe", "crown", True), (king["outfit"], king["headwear"], king["beard"]))
        pandora = characters.look_for("young woman in a white robe")
        self.assertEqual(("robe", "long"), (pandora["outfit"], pandora["hair"]))
        self.assertEqual(characters.vocabulary()["colours"]["white"], pandora["outfit_color"])

    def test_colour_words_find_hair_skin_and_clothes(self):
        look = characters.look_for("dark skinned farmer with red hair in a blue tunic")
        vocab = characters.vocabulary()
        self.assertEqual("dark", look["skin"])
        self.assertEqual(vocab["hair_colours"]["red"], look["hair_color"])
        self.assertEqual(vocab["colours"]["blue"], look["outfit_color"])

    def test_setting_dresses_people_without_a_costume(self):
        self.assertEqual("spacesuit", characters.look_for("woman", "space")["outfit"])
        self.assertEqual("robe", characters.look_for("man", "ancient")["outfit"])
        self.assertEqual("uniform", characters.look_for("soldier", "ancient")["outfit"], "a role's costume wins")

    def test_unnamed_people_get_stable_distinct_clothes(self):
        first = characters.look_for("man", name="Epimetheus")
        self.assertEqual(first, characters.look_for("man", name="Epimetheus"))
        colours = {characters.look_for("man", name=name)["outfit_color"] for name in ("Zeus", "Hermes", "Hephaestus")}
        self.assertGreater(len(colours), 1)

    def test_children_are_smaller(self):
        self.assertTrue(characters.look_for("little girl")["child"])
        self.assertFalse(characters.look_for("woman")["child"])


class TableauTests(unittest.TestCase):
    def test_pandora_scene(self):
        tableau = graphics.build_tableau("reveal", "Pandora = young woman in a white robe; box; evils = storm cloud",
                                         "ancient")
        self.assertEqual("reveal", tableau["type"])
        pandora, box, evils = tableau["subjects"]
        self.assertEqual(("Pandora", "robe"), (pandora["name"], pandora["look"]["outfit"]))
        self.assertEqual(("", "package", None), (box["name"], box["icon"], box["look"]))
        self.assertEqual("cloud-with-lightning-and-rain", evils["icon"])

    def test_undrawable_subjects_are_dropped_but_one_must_remain(self):
        tableau = graphics.build_tableau("wide", "farmer; zxqvbn", "village")
        self.assertEqual(1, len(tableau["subjects"]))
        with self.assertRaisesRegex(ValueError, "nothing to draw"):
            graphics.build_tableau("wide", "zxqvbn", "")

    def test_counts_and_types(self):
        with self.assertRaises(ValueError):
            graphics.build_tableau("wide", "a; b; c; d", "")
        with self.assertRaises(ValueError):
            graphics.build_tableau("sideways", "box", "")


class PlannerTests(unittest.TestCase):
    pack = packs.get("general")

    def beat(self, shot, narration, data="", setting="ancient"):
        return {"shot": shot, "narration": narration, "prop": "box", "label": "Label", "icon": "package",
                "data": data, "setting": setting}

    def test_scene_beat_carries_setting_and_subjects(self):
        beats = validate_chapter({"beats": [
            self.beat("scene-reveal", "Pandora lifted the lid and every evil flew out.", "Pandora = young woman; box")]},
            1, None, self.pack)
        parsed = packs.parse_beat(beats[0][0])
        self.assertEqual(("scene-reveal", "ancient", "Pandora = young woman; box"),
                         (parsed["shot"], parsed["setting"], parsed["data"]))

    def test_trailing_filler_words_are_dropped(self):
        lines = ["Pandora stares at the jar, curiosity tugging her mind now.",
                 "Hope stays with every person who suffers, now and always."]
        beats = validate_chapter({"beats": [self.beat(shot, line, "Pandora = young woman")
                                            for shot, line in zip(("scene-reveal", "scene-wide"), lines)]},
                                 2, None, self.pack)
        self.assertEqual(["Pandora stares at the jar, curiosity tugging her mind.", lines[1]],
                         [narration for _, narration in beats])

    def test_the_animator_engine_skips_java_scene_pictures(self):
        crowded = {"beats": [self.beat("scene-journey", "The caravan crosses deserts, mountains, rivers and seas.",
                                       "desert; mountains; river; sea")]}
        with self.assertRaisesRegex(ValueError, "needs"):
            validate_chapter(crowded, 1, None, self.pack)
        with unittest.mock.patch.object(ai_episode, "ANIMATOR_ENGINE", True):
            beats = validate_chapter(crowded, 1, None, self.pack)
        self.assertEqual("scene-journey", packs.parse_beat(beats[0][0])["shot"])

    def test_unknown_setting_is_rejected_then_dropped(self):
        bad = {"beats": [self.beat("cast-demo", "Why did the jar matter so much?", setting="volcano")]}
        with self.assertRaisesRegex(ValueError, "setting must be one of"):
            validate_chapter(bad, 1, None, self.pack)
        beats = validate_chapter(bad, 1, None, self.pack, downgrade=True)
        self.assertEqual("", packs.parse_beat(beats[0][0])["setting"])

    def test_undrawable_scene_becomes_a_presenter_shot_on_the_last_attempt(self):
        bad = {"beats": [self.beat("scene-wide", "Nobody knows what was really inside.", "zxqvbn")]}
        with self.assertRaisesRegex(ValueError, r"Beat 1 \(scene-wide\): nothing to draw"):
            validate_chapter(bad, 1, None, self.pack)
        beats = validate_chapter(bad, 1, None, self.pack, downgrade=True)
        self.assertNotIn("tableau", self.pack.shots[packs.parse_beat(beats[0][0])["shot"]])

    def test_scene_shots_fill_the_frame_with_the_setting(self):
        scenes = from_script([
            ("scene-wide~box~package~Pandora~Pandora = young woman; box~ancient", "Why did Pandora open the sealed box?"),
            ("cast-demo~box~package~Why open it~~ancient", "Curiosity was stronger than any warning the gods gave."),
            ("scene-focus~box~package~The box~box~", "She opened it because curiosity is what makes us human.")])
        self.assertEqual(("ancient", "none", "wide"),
                         (scenes[0]["background"], scenes[0]["cast"], scenes[0]["framing"]))
        self.assertEqual({"type": "wide", "data": "Pandora = young woman; box"}, scenes[0]["tableau"])
        self.assertEqual("ancient", scenes[1]["background"], "presenters stand in the setting too")
        self.assertNotEqual("abstract", scenes[2]["background"], "a scene shot always gets a backdrop")
        record = render_record(scenes[0])
        self.assertIn("package", record["icons"])
        self.assertEqual("Pandora", record["tableau"]["subjects"][0]["name"])


@unittest.skipUnless(shutil.which("javac") and shutil.which("java"), "needs a JDK")
class RenderingTests(unittest.TestCase):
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

    def render(self, record, frames=1):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "scene.json"
            path.write_text(json.dumps(record))
            return subprocess.run(["java", "-Djava.awt.headless=true", "-cp", str(self.classes), "StickmanFrames",
                                   str(path), str(frames), "", ""], capture_output=True)

    def test_character_vocabulary_is_drawable(self):
        vocab = characters.vocabulary()
        looks = [vocab["defaults"], *vocab["roles"].values()]
        named = {"outfits": {*vocab["outfits"].values(), *vocab["setting_outfits"].values(),
                             *(look["outfit"] for look in looks if "outfit" in look)},
                 "headwear": {*vocab["headwear"].values(), *(look["headwear"] for look in looks if "headwear" in look)},
                 "hair": {*vocab["hair"].values(), *(look["hair"] for look in looks if "hair" in look)},
                 "skin": {*vocab["skin"].values(), vocab["defaults"]["skin"]}}
        for group, ids in named.items():
            with self.subTest(group=group):
                self.assertEqual(set(), ids - self.capabilities[group])

    def test_every_setting_and_scene_type_renders(self):
        types = sorted(self.capabilities["tableaux"])
        for index, setting in enumerate(sorted(packs.scene_backgrounds())):
            kind = types[index % len(types)]
            record = render_record({**BASE, "background": setting, "narration": "",
                                    "tableau": {"type": kind, "data": "Pandora = young woman in a robe; box; "
                                                                      "evils = storm cloud"}})
            with self.subTest(setting=setting, kind=kind):
                frames = self.render(record, 20)
                self.assertEqual(0, frames.returncode, frames.stderr.decode())
                size = 1920 * 1080 * 3
                self.assertEqual(20 * size, len(frames.stdout))
                self.assertNotEqual(frames.stdout[:size], frames.stdout[-size:], "scene should animate")

    def test_every_costume_renders(self):
        outfits, hair = sorted(self.capabilities["outfits"]), sorted(self.capabilities["hair"])
        headwear, skin = sorted(self.capabilities["headwear"]), sorted(self.capabilities["skin"])
        count = max(len(outfits), len(hair), len(headwear), len(skin))
        people = [{"skin": skin[i % len(skin)], "hair": hair[i % len(hair)], "hair_color": "#3a2a22",
                   "outfit": outfits[i % len(outfits)], "outfit_color": "#3f6fb0",
                   "headwear": headwear[i % len(headwear)], "beard": i % 2 == 0, "glasses": i % 3 == 0,
                   "child": i % 4 == 0} for i in range(count)]
        record = render_record({**BASE, "tableau": {"type": "wide", "data": "box"}})
        for start in range(0, count, 3):
            subjects = [{"name": f"P{start + i}", "icon": "", "look": look}
                        for i, look in enumerate(people[start:start + 3])]
            for kind in sorted(self.capabilities["tableaux"]):
                with self.subTest(people=start, kind=kind):
                    frames = self.render({**record, "tableau": {"type": kind, "subjects": subjects}}, 1)
                    self.assertEqual(0, frames.returncode, frames.stderr.decode())

    def test_unknown_costume_is_refused(self):
        look = {**characters.vocabulary()["defaults"], "outfit": "pyjamas", "outfit_color": "#3f6fb0"}
        record = render_record({**BASE, "tableau": {"type": "wide", "data": "box"}})
        frames = self.render({**record, "tableau": {"type": "wide", "subjects": [{"name": "", "icon": "",
                                                                                 "look": look}]}})
        self.assertNotEqual(0, frames.returncode)


if __name__ == "__main__":
    unittest.main()
