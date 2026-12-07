import json
import tempfile
import unittest
import unittest.mock
from pathlib import Path
from types import SimpleNamespace

import vision


def verdict(score, **checks):
    return {"score": score, "fix": "Move the cliff outside.", "seen": [],
            **{check: checks.get(check, True) for check in vision.CHECKS}}


class ParseTests(unittest.TestCase):
    def test_failed_checks_cap_a_generous_score(self):
        out = vision.parse('{"seen": [], "shows_line": false, "place_fits": true, "nothing_odd": false, '
                           '"people_clear": true, "score": 9, "fix": "Stage the raid."}')
        self.assertEqual(6, out["score"])
        self.assertFalse(out["shows_line"])

    def test_an_unquoted_fix_is_still_read(self):
        out = vision.parse('{"seen": [], "shows_line": false, "place_fits": false, "nothing_odd": true, '
                           '"people_clear": true, "score": 3,\n "fix": Replace the temple with a border fort.\n}')
        self.assertEqual("Replace the temple with a border fort.", out["fix"])

    def test_replies_without_a_score_are_not_verdicts(self):
        self.assertIsNone(vision.parse("I cannot see the image."))
        self.assertIsNone(vision.parse('{"fix": "none"}'))

    def test_critique_names_the_failed_checks_and_the_fix(self):
        text = vision.critique(verdict(3, nothing_odd=False))
        self.assertIn("3/10", text)
        self.assertIn("oversized", text)
        self.assertIn("Move the cliff outside.", text)


class ImproveTests(unittest.TestCase):
    def episode(self):
        return {"scenes": [{"id": "s1", "narration": "a", "version": 1}, {"id": "s2", "narration": "b", "version": 1}]}

    def test_weak_scenes_are_restaged_until_they_pass(self):
        episode, asked = self.episode(), []
        rounds = iter([{"s1": verdict(8), "s2": verdict(3)}, {"s1": verdict(8), "s2": verdict(7)}])

        def restage(problems):
            asked.append(problems)
            for scene in episode["scenes"]:
                if scene["id"] in problems:
                    scene["version"] += 1

        out, log = vision.improve(episode, restage, judge_scenes=lambda ep, n: next(rounds))
        self.assertEqual([["s2"]], [list(p) for p in asked])
        self.assertEqual([1, 2], [s["version"] for s in out["scenes"]])
        self.assertEqual([{"s1": 8, "s2": 3}, {"s1": 8, "s2": 7}], [entry["scores"] for entry in log])

    def test_a_restage_that_scores_worse_is_undone(self):
        episode = self.episode()
        rounds = iter([{"s2": verdict(5)}, {"s2": verdict(3)}, {"s2": verdict(4)}])

        def restage(problems):
            episode["scenes"][1] = {"id": "s2", "narration": "b", "version": episode["scenes"][1]["version"] + 1}

        out, log = vision.improve(episode, restage, rounds=2, judge_scenes=lambda ep, n: next(rounds))
        self.assertEqual(1, out["scenes"][1]["version"])
        self.assertEqual(2, len(log), "a repair round that scores worse ends the loop")

    def test_only_restaged_scenes_are_judged_again(self):
        episode, asked = self.episode(), []

        def judge(ep, n, only=None):
            asked.append(sorted(only) if only is not None else None)
            return {"s1": verdict(8), "s2": verdict(3)} if n == 0 else {"s2": verdict(6)}

        out, log = vision.improve(episode, restage=lambda problems: None, judge_scenes=judge)
        self.assertEqual([None, ["s2"]], asked)
        self.assertEqual({"s1": 8, "s2": 6}, log[-1]["scores"], "s1 keeps its first verdict")
        self.assertEqual(2, len(log), "one restage round by default")

    def test_the_reviewer_judges_the_finished_picture_and_repairs_the_line(self):
        """Shots are judged, their critiques go to the staged line they were cut from, and the restage is judged again."""
        episode, asked = {"scenes": [{"id": "s1", "narration": "a", "n": 1}]}, []

        def finish(ep):
            scene = ep["scenes"][0]
            ep["scenes"] = [{"id": f"s1{c}", "line": "s1", "narration": scene["narration"], "n": scene["n"]} for c in "ab"]

        def judge(ep, n, only=None):
            asked.append((n, [s["id"] for s in ep["scenes"]], sorted(only) if only is not None else None))
            return {s["id"]: verdict(3 if s["n"] == 1 else 8) for s in ep["scenes"] if only is None or s["id"] in only}

        def restage(problems):
            asked.append(problems)
            episode["scenes"][0]["n"] = 2

        out, log = vision.improve(episode, restage, judge_scenes=judge, finish=finish)
        self.assertEqual(["s1"], list(asked[1]))
        self.assertTrue(all(p.startswith("Shot s1") for p in asked[1]["s1"]))
        self.assertEqual({"s1a": 8, "s1b": 8}, log[-1]["scores"])
        self.assertEqual(2, out["scenes"][0]["n"])

    def test_a_restage_the_finish_discards_ends_the_loop(self):
        episode, judged = {"scenes": [{"id": "s1", "narration": "a", "n": 1}]}, []

        def finish(ep):
            ep["scenes"][0]["n"] = 1  # the finishing passes decide the picture, whatever the restage wrote

        def judge(ep, n, only=None):
            judged.append(n)
            return {"s1": verdict(3)}

        def restage(problems):
            episode["scenes"][0]["n"] = 2
            return set(problems)

        out, log = vision.improve(episode, restage, rounds=3, judge_scenes=judge, finish=finish)
        self.assertEqual([0], judged, "no second judging of an identical picture")
        self.assertEqual(1, len(log))

    def test_the_review_stills_carry_no_headline_boxes(self):
        """Headline boxes are off for stories; the reviewer must not see (and fail) a card the video never shows."""
        episode = {"format": "story", "scenes": [{"id": "s1", "narration": "a", "duration": 3, "actors": [{"id": "x"}], "props": [],
                   "sequence": {"id": "q", "headline": "POISON", "subline": "THE WORLD BEGAN TO BURN", "headline_at": "s1"}}]}
        written = {}

        def animator(command, source, *args, **kwargs):
            written["json"] = Path(source).read_text(encoding="utf-8")
            return unittest.mock.Mock(returncode=1, stderr="stop")

        with tempfile.TemporaryDirectory() as folder, \
                unittest.mock.patch.object(vision.remotion_render, "prepare", return_value=[]), \
                unittest.mock.patch.object(vision.remotion_render, "animator", side_effect=animator):
            vision.stills(episode, Path(folder) / "round-0")
        self.assertNotIn("POISON", written["json"])

    def test_a_deity_preset_is_described_as_the_animator_draws_it(self):
        note = vision.describe("indra", {"rig": "man", "outfit": "armour", "colour": "gold", "preset": "indra"})
        self.assertIn("white and gold armour", note)
        self.assertNotIn("a gold armour", note)

    def test_the_judge_accepts_deliberate_close_ups(self):
        self.assertIn("close-up", vision.PROMPT)
        self.assertIn("different shot sizes", vision.PROMPT)

    def test_a_failing_check_never_costs_the_video(self):
        episode = self.episode()

        def broken(ep, n):
            raise FileNotFoundError("no stills")

        out, log = vision.improve(episode, restage=lambda problems: None, judge_scenes=broken)
        self.assertEqual((episode, []), (out, log))

    def test_stills_folders_are_created(self):
        with tempfile.TemporaryDirectory() as folder, \
                unittest.mock.patch.object(vision.remotion_render, "prepare", return_value=["stop here"]):
            vision.stills({"scenes": []}, Path(folder) / "round-0")
            self.assertTrue((Path(folder) / "round-0").is_dir())

    def test_no_vision_model_means_no_check(self):
        episode = self.episode()
        with unittest.mock.patch.object(vision, "settings", return_value=None):
            self.assertEqual((episode, []), vision.improve(episode, restage=lambda problems: None))


class RejectedSceneTests(unittest.TestCase):
    def test_scenes_the_animator_rejects_are_left_out_so_the_rest_are_still_reviewed(self):
        def scene(sid, **extra):
            return {"id": sid, "narration": "Words.", "duration": 4, "setting": {"id": "plain"},
                    "actors": [{"id": "ann", "at": "center"}], "props": [], "timeline": [], "camera": [], **extra}

        episode = {"fps": 24, "cast": {"ann": {"rig": "woman"}},
                   "scenes": [scene("s1"), scene("s2", facing="x"), scene("s3")]}
        calls = []

        def animator(command, source, frames, *names, capture):
            calls.append((json.loads(Path(source).read_text())["scenes"][1]["timeline"], names))
            frames.mkdir(exist_ok=True)
            if len(calls) == 1:
                report = {"problems": ["scene s2: could not check action framing (ann is not in scene s2)"]}
                return SimpleNamespace(returncode=1, stderr=json.dumps(report))
            return SimpleNamespace(returncode=0, stderr="")

        def convert(args, check):
            Path(args[-1]).write_bytes(b"x")

        episode["scenes"][1]["timeline"] = [{"t": 1, "do": "emote", "who": "ann", "emotion": "happy"}]
        with tempfile.TemporaryDirectory() as folder, \
                unittest.mock.patch.object(vision.remotion_render, "prepare", return_value=[]), \
                unittest.mock.patch.object(vision.remotion_render, "animator", side_effect=animator), \
                unittest.mock.patch.object(vision.subprocess, "run", side_effect=convert):
            shots = vision.stills(episode, Path(folder) / "round-0")
        self.assertEqual(2, len(calls))
        self.assertEqual({"s1", "s3"}, set(shots))
        self.assertTrue(all(not name.startswith("s2@") for name in calls[1][1]))
        self.assertEqual([], calls[1][0], "the rejected scene was simplified before the second attempt")
        self.assertEqual(1, len(episode["scenes"][1]["timeline"]), "the caller's episode is left alone")

    def test_a_whole_episode_problem_still_skips_the_check(self):
        report = json.dumps({"problems": ["palette x does not exist"]})
        episode = {"fps": 24, "cast": {}, "scenes": [
            {"id": "s1", "narration": "W", "duration": 4, "actors": [{"id": "a"}], "props": [], "timeline": []}]}
        with tempfile.TemporaryDirectory() as folder, \
                unittest.mock.patch.object(vision.remotion_render, "prepare", return_value=[]), \
                unittest.mock.patch.object(vision.remotion_render, "animator",
                                           return_value=SimpleNamespace(returncode=1, stderr=report)) as animator:
            self.assertEqual({}, vision.stills(episode, Path(folder) / "round-0"))
        self.assertEqual(1, animator.call_count)


if __name__ == "__main__":
    unittest.main()


class WhoIsWhoTests(unittest.TestCase):
    def test_the_judge_is_told_how_each_person_in_the_scene_looks(self):
        episode = {"cast": {"pandora": {"rig": "woman", "outfit": "robe", "colour": "white", "headwear": "veil"},
                            "ganesha": {"rig": "large", "head": "elephant", "skin": "blue"}}}
        scene = {"actors": [{"id": "pandora"}, {"id": "ganesha"}, {"id": "stranger"}]}
        note = vision.who_note(episode, scene)
        self.assertIn("pandora: a woman, in a white robe, with veil", note)
        self.assertIn("ganesha: a big man, with an elephant head", note)
        self.assertNotIn("stranger", note)
        self.assertIn("{who}", vision.PROMPT)
        self.assertIn("main action", vision.PROMPT)


class ContinuedReviewTests(unittest.TestCase):
    def test_saved_reveal_uses_previous_last_frame_and_separate_guidance(self):
        current = "The stray dog transforms into Dharma, the god of righteousness, his father, and praises him."
        previous = "Indra's chariot arrives to carry Yudhishthira to heaven, but he refuses to board without the dog."
        episode = {"fps": 24, "scenes": [
            {"id": "s10", "narration": previous, "duration": 6, "actors": [{"id": "dog"}]},
            {"id": "s11", "narration": current, "duration": 5, "transition_in": "continue",
             "actors": [{"id": "dog"}, {"id": "dharma", "hidden": True}]},
        ]}

        def animator(command, source, frames, *names, capture):
            self.assertEqual("stills", command)
            self.assertEqual(f"s10@{143 / 24}", names[0])
            self.assertEqual(4, len(names))
            frames.mkdir()
            return SimpleNamespace(returncode=0)

        def convert(args, check):
            path = Path(args[-1])
            path.write_bytes(path.stem.encode())

        with tempfile.TemporaryDirectory() as folder, \
                unittest.mock.patch.object(vision.remotion_render, "prepare", return_value=[]), \
                unittest.mock.patch.object(vision.remotion_render, "animator", side_effect=animator), \
                unittest.mock.patch.object(vision.subprocess, "run", side_effect=convert), \
                unittest.mock.patch.object(vision.ai_episode, "claude_call") as call:
            for checks in ({}, {"shows_line": False}, {"shows_line": False, "place_fits": False}):
                with self.subTest(checks=checks):
                    call.return_value = json.dumps(verdict(9, **checks)), None
                    result = vision.review(episode, (vision.ai_episode.CLAUDE, "", "mock"),
                                           Path(folder) / str(len(checks)), only={"s11"},
                                           expect={"s11": "Use a glowing orb and an exact praise gesture"})
                    self.assertEqual({"s11"}, set(result))
                    self.assertEqual(checks.get("shows_line", True), result["s11"]["shows_line"])
                    self.assertEqual(checks.get("place_fits", True), result["s11"]["place_fits"])
                    content = call.call_args.args[3]
                    self.assertEqual(f"s10@{143 / 24}".encode(),
                                     vision.base64.b64decode(content[0]["source"]["data"]))
                    prompt = content[-1]["text"]
                    self.assertIn("3 current-scene frames", prompt)
                    self.assertIn("previous scene's last frame", prompt)
                    self.assertIn(f'Narration: "{current}"', prompt)
                    self.assertIn("Optional staging guidance", prompt)
                    self.assertIn("wrong central object", prompt)
                    self.assertIn("missing named participant", prompt)
