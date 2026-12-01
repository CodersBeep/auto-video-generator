"""Video formats: chosen to fit the title, applied to the planner, and kept across retries."""
import json
import shutil
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import ai_episode
import packs
from scene_plan import from_script
from test_review import SETTINGS, FakeModel, line

GENERAL = packs.get("general")
HERE = Path(__file__).parent


def plan(model, saved=None, title=None, video_format=None, shots=8):
    saves = []
    with patch("ai_episode.complete", model), patch("ai_episode.provider_settings", return_value=SETTINGS), \
            patch("time.sleep"):
        beats = ai_episode.generate_episode("Why trains run late", shots, GENERAL, saved=saved,
                                            checkpoint=saves.append, title=title, video_format=video_format)
    return beats, saves


class FormatPackTests(unittest.TestCase):
    def test_general_offers_five_formats_with_explainer_first(self):
        self.assertEqual(["explainer", "top-list", "myth-fact", "story", "how-to"], list(GENERAL.formats))
        self.assertEqual(GENERAL.formats.keys(), packs.get("quantum").formats.keys())

    def test_explainer_leaves_the_existing_prompts_unchanged(self):
        explainer = GENERAL.with_format("explainer")
        for key in ("instructions", "review", "single_batch_purpose", "beat_instruction"):
            self.assertEqual(GENERAL.text(key), explainer.text(key), key)
        self.assertEqual(GENERAL.planner["chapters"], explainer.planner["chapters"])

    def test_format_adds_its_instruction_review_and_chapters(self):
        listing = GENERAL.with_format("top-list")
        self.assertTrue(listing.text("instructions").startswith(GENERAL.text("instructions")))
        self.assertIn("Format: numbered list", listing.text("instructions"))
        self.assertIn("number of points differs", listing.text("review"))
        self.assertNotEqual(GENERAL.planner["chapters"], listing.planner["chapters"])
        self.assertNotIn("formats", listing.planner)

    def test_story_may_open_on_a_moment_instead_of_a_question(self):
        self.assertTrue(GENERAL.with_format("explainer").hook_question)
        story = GENERAL.with_format("story")
        self.assertFalse(story.hook_question)
        self.assertFalse(story.answer_ending, "a story ends on its lesson, not a restated answer")
        self.assertTrue(GENERAL.with_format("explainer").answer_ending)

    def test_unknown_format_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "no 'quiz' format"):
            GENERAL.with_format("quiz")

    def test_formats_need_descriptions(self):
        directory = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, directory)
        data = json.loads((HERE / "packs" / "general.json").read_text())
        data["planner"]["formats"]["quiz"] = {"instruction": "Ask questions."}
        (directory / "general.json").write_text(json.dumps(data))
        with self.assertRaisesRegex(ValueError, "format quiz needs a description"):
            packs.load(directory)


class FormatChoiceTests(unittest.TestCase):
    def choose(self, reply):
        with patch("ai_episode.complete", return_value=reply):
            return ai_episode.choose_format(SETTINGS, "Why trains run late", "5 Reasons Your Train Is Late", GENERAL)

    def test_uses_the_models_choice(self):
        self.assertEqual("top-list", self.choose({"format": "top-list"}))

    def test_falls_back_to_the_default_on_an_unknown_or_failed_choice(self):
        self.assertEqual("explainer", self.choose({"format": "quiz"}))
        self.assertEqual("explainer", self.choose(["not", "an", "object"]))
        with patch("ai_episode.complete", side_effect=TimeoutError()):
            self.assertEqual("explainer", ai_episode.choose_format(SETTINGS, "Topic", None, GENERAL))


class FormatPlanningTests(unittest.TestCase):
    def test_chosen_format_shapes_the_prompt_and_is_saved(self):
        model = FakeModel(video_format="myth-fact")
        beats, saves = plan(model, title="3 Myths About Late Trains")

        self.assertEqual([{"topic": "Why trains run late", "title": "3 Myths About Late Trains"}], model.choices)
        self.assertIn("Format: myth versus fact", model.systems[0])
        self.assertIn("Video title, which the script must deliver on: 3 Myths About Late Trains", model.prompts[0])
        self.assertTrue(all(save["format"] == "myth-fact" for save in saves))
        self.assertEqual(8, len(beats))

    def test_explicit_format_skips_the_choice(self):
        model = FakeModel()
        plan(model, video_format="how-to")
        self.assertEqual([], model.choices)
        self.assertIn("Format: how-to", model.systems[0])

    def test_retry_resumes_in_the_saved_format(self):
        saved = {"outline": "An outline.", "format": "story",
                 "beats": [(packs.format_beat("cast-demo", "box", "", "Idea", ""), line(0, True))]}
        model = FakeModel(video_format="top-list")
        _, saves = plan(model, saved=saved)

        self.assertEqual([], model.choices)
        self.assertIn("Format: story", model.systems[0])
        self.assertEqual("story", saves[-1]["format"])

    def test_plans_saved_before_formats_existed_resume_as_explainers(self):
        saved = {"outline": "An outline.",
                 "beats": [(packs.format_beat("cast-demo", "box", "", "Idea", ""), line(0, True))]}
        model = FakeModel(video_format="top-list")
        _, saves = plan(model, saved=saved)

        self.assertEqual([], model.choices)
        self.assertNotIn("Format:", model.systems[0])
        self.assertEqual("explainer", saves[-1]["format"])

    def test_list_format_labels_every_point(self):
        beats = [(packs.format_beat("cast-demo" if i % 2 else "cast-debate", "box", "", f"{i} · Point", ""),
                  line(i, i == 0)) for i in range(8)]
        listing = [scene["overlay"] for scene in from_script(beats, GENERAL.with_format("top-list"))]
        explainer = [scene["overlay"] for scene in from_script(beats, GENERAL.with_format("explainer"))]

        self.assertEqual(["none"] + ["keyword"] * 7, listing)
        self.assertLess(explainer.count("keyword"), 7)


if __name__ == "__main__":
    unittest.main()
