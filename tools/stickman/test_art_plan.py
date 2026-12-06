import copy
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import art_plan
import spend

REFERENCE = Path(__file__).resolve().parent / "fixtures" / "ganesha-race-2.episode.json"
PNG = bytes.fromhex("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002"
                    "0001e221bc330000000049454e44ae426082")

PLAN = {"worlds": [{"id": "Kailash Hall", "chapters": [1], "prompt": "A high snowy hall of Kailasa with gold lamps, dusk"},
                   {"id": "world-road", "chapters": [2], "prompt": "A green plain under a wide evening sky, far hills"}],
        "setpieces": [{"id": "mango", "line": "s2", "prompt": "Shiva, blue throated, holds a golden mango on a tray",
                       "move": "spin", "focus": {"x": 2, "y": "bad"}},
                      {"id": "too-close", "line": "s3", "prompt": "A tableau right after the first one"},
                      {"id": "race", "line": "s15", "prompt": "Kartikeya on his peacock circles the glowing world",
                       "move": "pan-left", "focus": {"x": 0.3, "y": 0.4}},
                      {"id": "ghost", "line": "nope", "prompt": "A scene that does not exist at all"}]}


def fake_generator(folder, calls):
    def generate(prompt, kind, tradition):
        calls.append((prompt, kind, tradition))
        file = Path(folder) / f"gen-{len(calls)}.png"
        file.write_bytes(PNG)
        return {"file": str(file), "ground": 0.72}
    return generate


@unittest.skipUnless(REFERENCE.is_file(), "Ganesha fixture is unavailable")
class ArtPlanTests(unittest.TestCase):
    def setUp(self):
        self.episode = json.loads(REFERENCE.read_text())
        self.work = tempfile.TemporaryDirectory()
        self.folder = Path(self.work.name)
        self.calls = []

    def tearDown(self):
        self.work.cleanup()

    def settings(self, **values):
        return patch("ai_episode.local_settings", return_value=values)

    def test_plan_is_validated_and_clamped(self):
        plan = art_plan.validate(PLAN, self.episode, art_plan.chapters_of(self.episode))
        self.assertEqual(["kailash-hall", "world-road"], [w["id"] for w in plan["worlds"]])
        self.assertIn("no people", plan["worlds"][0]["prompt"])
        self.assertEqual(["mango", "race"], [p["id"] for p in plan["setpieces"]])
        self.assertEqual("push-in", plan["setpieces"][0]["move"])
        self.assertEqual({"x": 1.0, "y": 0.5}, plan["setpieces"][0]["focus"])

    def test_bad_model_json_skips_the_step(self):
        for answer in ({"nonsense": 1}, ["x"], {"worlds": [{"prompt": "short"}], "setpieces": []}):
            self.assertIsNone(art_plan.plan(self.episode, ("x",), ask=lambda *a: answer))
        self.assertIsNone(art_plan.plan(self.episode, ("x",), ask=lambda *a: (_ for _ in ()).throw(ValueError("bad"))))

    def test_plan_request_names_chapters_and_lines(self):
        seen = []
        art_plan.plan(self.episode, ("x",), ask=lambda settings, system, user, tokens: seen.append(json.loads(user)) or PLAN)
        self.assertEqual("Indian", seen[0]["tradition"])
        self.assertEqual("1. The Golden Fruit", seen[0]["chapters"][0]["title"])
        self.assertEqual("s1", seen[0]["chapters"][0]["lines"][0]["id"])

    def test_scenes_get_backdrops_and_setpiece_lands_on_its_scene(self):
        with self.settings(IMAGE_GENERATOR_URL="x"):
            stats = art_plan.add_images(self.episode, self.folder, ("x",), ask=lambda *a: PLAN,
                                        generate=fake_generator(self.folder, self.calls))
        self.assertEqual({"worlds": 2, "setpieces": 2, "missing": []}, stats)
        scenes = {s["id"]: s for s in self.episode["scenes"]}
        self.assertEqual({"src": "images/world-kailash-hall.png", "ground": 0.72}, scenes["s1"]["setting"]["image"])
        self.assertEqual("kailash", scenes["s1"]["setting"]["id"])  # library setting stays as the fallback
        self.assertEqual("images/world-world-road.png", scenes["s11"]["setting"]["image"]["src"])
        self.assertEqual("images/world-world-road.png", scenes["s18"]["setting"]["image"]["src"])
        piece = scenes["s2"]["setpiece"]
        self.assertEqual("images/setpiece-mango.png", piece["src"])
        self.assertNotIn("image", scenes["s2"]["setting"])
        self.assertEqual([], scenes["s2"]["actors"])
        self.assertGreaterEqual(scenes["s2"]["duration"], 6)
        self.assertEqual([{"t": 0, "shot": "wide"}], scenes["s2"]["camera"])  # no framing on actors that are gone
        self.assertNotIn("speaker", scenes["s2"])
        self.assertNotIn("sequence", scenes["s2"])
        self.assertNotEqual("continue", scenes["s2"].get("transition_in"))
        self.assertEqual("pan-left", scenes["s15"]["setpiece"]["move"])
        self.assertEqual(1, sum("setpiece" in s for s in self.episode["scenes"] if s["id"] in ("s3", "s4")) + 1)
        for name in ("world-kailash-hall", "setpiece-mango", "setpiece-race"):
            self.assertTrue((self.folder / "images" / f"{name}.png").is_file())
        self.assertEqual(["BACKDROP", "BACKDROP", "SETPIECE", "SETPIECE"], [c[1] for c in self.calls])
        self.assertEqual("Indian", self.calls[0][2])

    def test_disabled_leaves_episode_identical_and_asks_no_model(self):
        before = copy.deepcopy(self.episode)

        def never(*args):
            raise AssertionError("the model must not be called")

        with self.settings():
            self.assertIsNone(art_plan.add_images(self.episode, self.folder, ("x",), ask=never))
        self.assertEqual(before, self.episode)
        self.assertFalse((self.folder / "images").exists())

    def test_failed_generation_keeps_library_settings(self):
        before = copy.deepcopy(self.episode)
        with self.settings(IMAGE_GENERATOR_URL="x"):
            art_plan.add_images(self.episode, self.folder, ("x",), ask=lambda *a: PLAN, generate=lambda *a: None)
        self.assertEqual(before, self.episode)

    def test_budget_stops_image_generation(self):
        with patch.object(spend, "_budget", 0.05), patch.dict(
                spend._run, {"cost": 0.0, "calls": 0, "input": 0, "output": 0,
                             "by_model": spend.defaultdict(lambda: [0, 0, 0, 0.0])}):
            with self.settings(IMAGE_GENERATOR_URL="x", IMAGE_COST_USD="0.04"):
                stats = art_plan.add_images(self.episode, self.folder, ("x",), ask=lambda *a: PLAN,
                                            generate=fake_generator(self.folder, self.calls))
        self.assertEqual({"worlds": 1, "setpieces": 0,
                          "missing": ["world-world-road", "setpiece-mango", "setpiece-race"]}, stats)
        self.assertEqual(1, len(self.calls))


if __name__ == "__main__":
    unittest.main()


@unittest.skipUnless(REFERENCE.is_file(), "Ganesha fixture is unavailable")
class FillOverDaysTests(unittest.TestCase):
    """A day's free image quota covers part of the plan; later days make only the missing pictures."""

    def setUp(self):
        self.episode = json.loads(REFERENCE.read_text())
        self.work = tempfile.TemporaryDirectory()
        self.folder = Path(self.work.name)
        self.staged = self.folder / "ganesha.episode.json"

    def tearDown(self):
        self.work.cleanup()

    def test_quota_runs_out_then_fill_completes_without_remaking_pictures(self):
        calls, day_one = [], fake_generator(self.folder, [])

        def quota_of_two(prompt, kind, tradition):
            calls.append(prompt)
            return day_one(prompt, kind, tradition) if len(calls) <= 2 else None

        with patch("ai_episode.local_settings", return_value={}):
            stats = art_plan.add_images(self.episode, self.folder, ("x",), ask=lambda *a: copy.deepcopy(PLAN),
                                        generate=quota_of_two, name=self.staged.name)
        self.assertEqual(2, len(stats["missing"]))
        self.staged.write_text(json.dumps(self.episode))
        self.assertTrue((self.folder / "ganesha.art-plan.json").is_file())
        self.assertTrue((self.folder / "ganesha.base.json").is_file())

        day_two, charged = [], []
        with patch("ai_episode.local_settings", return_value={}):
            missing = art_plan.fill(self.staged, fake_generator(self.folder, day_two),
                                    charge=lambda cost, label: charged.append(label) or True)
        self.assertEqual([], missing)
        self.assertEqual(2, len(day_two))  # only the two missing pictures were made
        self.assertEqual(2, len(charged))  # pictures from day one cost nothing again
        scenes = {s["id"]: s for s in json.loads(self.staged.read_text())["scenes"]}
        self.assertEqual("images/setpiece-mango.png", scenes["s2"]["setpiece"]["src"])
        self.assertEqual("images/setpiece-race.png", scenes["s15"]["setpiece"]["src"])
        self.assertEqual("images/world-kailash-hall.png", scenes["s1"]["setting"]["image"]["src"])

    def test_fill_without_a_saved_plan_reports_nothing_planned(self):
        self.staged.write_text(json.dumps(self.episode))
        with patch("ai_episode.local_settings", return_value={}):
            self.assertIsNone(art_plan.fill(self.staged, lambda *a: None))
