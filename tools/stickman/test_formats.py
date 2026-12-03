"""Video formats: chosen to fit the title, applied to the planner, and kept across retries."""
import json
import shutil
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import ai_episode
import packs
from test_review import SETTINGS, FakeModel, line

GENERAL = packs.get("general")
HERE = Path(__file__).parent


QUESTION = "If heaven asked you to abandon someone who trusted you, what would you do?"
CANONICAL_END = "After Dharma reveals himself, Yudhishthira ascends to heaven in Indra's chariot."


def plan(model, saved=None, title=None, video_format=None, shots=8, outline_count=None):
    saves = []
    outline_requests = []
    outline = [f"Canonical event {i}" for i in range((outline_count or shots) - 1)] + [QUESTION]

    def complete(settings, messages, *args, **kwargs):
        if messages[0]["content"].startswith("Plan a canonical story outline"):
            outline_requests.append(json.loads(messages[1]["content"]))
            return {"outline": outline}
        return model(settings, messages, *args, **kwargs)

    model.outline_requests = outline_requests
    with patch("ai_episode.complete", complete), patch("ai_episode.provider_settings", return_value=SETTINGS), \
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

    def test_story_prompt_pairs_a_spoken_arc_with_drawable_beats(self):
        story = GENERAL.with_format("story")
        instruction = story.text("instructions")
        for requirement in ("shot count as a maximum", "clean establishing image", "central question or dilemma",
                            "establish who is involved", "raising the stakes", "its own line with a strong verb",
                            "reveal a twist if the myth has one", "spoken over a calm card",
                            "8–20 words", "shorter punch line", "consistent present or past",
                            "previous line makes the subject clear", "without repeating a beat",
                            "one main drawable action or a drawable image",
                            "a person walks, runs or flies", "storm clouds or lightning"):
            with self.subTest(requirement=requirement):
                self.assertIn(requirement, instruction)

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

    def test_long_story_requests_keep_the_outline_and_preceding_lines(self):
        model = FakeModel()
        beats, saves = plan(model, video_format="story", shots=40, outline_count=26)

        self.assertEqual(26, len(beats))
        self.assertEqual(40, model.outline_requests[0]["maximum"])
        self.assertEqual(QUESTION, beats[-1][1])
        self.assertIn("clean establishing image", model.prompts[0])
        self.assertIn("one short, memorable moral aphorism", model.prompts[-1])
        self.assertIn("testament to", model.prompts[0])
        self.assertIn("Recent beats, for continuity:\n(none)", model.prompts[0])
        written = 0
        for prompt, batch_size in zip(model.prompts, model.batch_sizes):
            self.assertLessEqual(batch_size, ai_episode.MAX_SHOTS_PER_REQUEST)
            self.assertIn("8–20 spoken words", prompt)
            self.assertIn('Established outline: [', prompt)
            if written:
                for shot, narration in beats[written - 2:written]:
                    self.assertIn(f"{shot} | {narration}", prompt)
            written += batch_size
        self.assertEqual(26, written)
        resumed = FakeModel()
        self.assertEqual(beats, plan(resumed, saved=saves[-1], shots=40)[0])
        self.assertEqual([], resumed.prompts)
        self.assertEqual([], resumed.outline_requests)

    def test_an_unrepaired_repeat_cuts_the_current_batch_and_stops(self):
        shot = packs.format_beat("cast-demo", "box", "", "Idea", "")
        saved = {"format": "story", "outline": ["Event"] * 25 + [QUESTION],
                 "beats": [(shot, "Yudhishthira enters the golden gates beside Dharma.")]}
        duplicate = "The king walks through the radiant gates again."
        bad_batch = [duplicate] + [line(i) for i in range(8)]
        model = FakeModel(planner_lines=bad_batch * 3, repair=lambda flagged: {2: duplicate})
        with patch.object(ai_episode, "ANIMATOR_ENGINE", True):
            beats, checkpoints = plan(model, saved=saved, shots=40)

        self.assertEqual([saved["beats"][0][1], QUESTION], [text for _, text in beats])
        self.assertTrue(checkpoints[-1]["truncated"])
        self.assertEqual(3, len(model.prompts))

    def test_saved_story_drops_rejected_inventions_when_repair_fails(self):
        opening = "Yudhishthira stands on the ridge beside his dog."
        invented = ["Indra calls him a fool.", "Indra drives off.", "His offer is refused forever."]
        script = [opening, *invented, QUESTION]
        shot = packs.format_beat("cast-demo", "box", "", "Idea", "")
        saved = {"format": "story", "outline": script, "beats": [(shot, text) for text in script]}
        reject = {"passed": False, "issue": "canon", "beats": [2, 3, 4],
                  "reason": f"Invented speech, action and outcome. {CANONICAL_END}"}
        model = FakeModel(verdicts=[reject, reject])
        beats, _ = plan(model, saved=saved, shots=40)
        self.assertEqual([opening, QUESTION], [text for _, text in beats])
        self.assertEqual([2, 3, 4], model.repairs[0]["rewrite"])

    def test_a_story_keeps_its_last_draft_when_only_the_editor_objects(self):
        no = {"passed": False, "reason": "beat 2 is close to beat 1", "beats": [2]}
        model = FakeModel(verdicts=[no] * 12)
        beats, _ = plan(model, video_format="story")
        self.assertEqual(8, len(beats))

    def test_story_voice_repair_replaces_generic_hook_before_acceptance(self):
        opening = "Why did Kaikeyi ask for exactly fourteen years?"
        model = FakeModel(planner_lines=["Long ago, Kaikeyi claimed two boons."],
                          repair=lambda flagged: {1: opening})
        beats, _ = plan(model, video_format="story")
        self.assertEqual(opening, beats[0][1])
        self.assertEqual([1], model.repairs[0]["rewrite"])
        self.assertIn("Rewrite line 1", model.repairs[0]["objection"])

    def test_story_accepts_a_twenty_word_line(self):
        narration = ("Midas drops the golden apple at the riverbank and asks the god to take back "
                     "the gift that ruined him.")
        beats, _ = plan(FakeModel(planner_lines=[narration]), video_format="story")
        self.assertEqual(20, len(narration.split()))
        self.assertEqual(narration, beats[0][1])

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

if __name__ == "__main__":
    unittest.main()
