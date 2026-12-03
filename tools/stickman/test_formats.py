from unittest import mock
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
            return {"outline": outline, "exhausted": "Every source event has a separate entry."}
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
        for requirement in ("requested shot count", "clean establishing image", "central question or dilemma",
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
        beats, saves = plan(model, video_format="story", shots=40, outline_count=35)

        self.assertEqual(35, len(beats))
        self.assertEqual(40, model.outline_requests[0]["target"])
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
        self.assertEqual(35, written)
        resumed = FakeModel()
        self.assertEqual(beats, plan(resumed, saved=saves[-1], shots=40)[0])
        self.assertEqual([], resumed.prompts)
        self.assertEqual([], resumed.outline_requests)

    def test_an_unrepaired_repeat_cannot_truncate_below_the_story_floor(self):
        shot = packs.format_beat("cast-demo", "box", "", "Idea", "")
        saved = {"format": "story", "outline": [f"Event {i}" for i in range(39)] + [QUESTION],
                 "beats": [(shot, "Yudhishthira enters the golden gates beside Dharma.")]}
        duplicate = "The king walks through the radiant gates again."
        bad_batch = [duplicate] + [line(i) for i in range(12)]
        model = FakeModel(planner_lines=bad_batch * 3, repair=lambda flagged: {2: duplicate})
        with patch.object(ai_episode, "ANIMATOR_ENGINE", True):
            with self.assertRaisesRegex(ValueError, "repeats the event"):
                plan(model, saved=saved, shots=40)
        self.assertEqual(3, len(model.prompts))

    def test_saved_story_rejects_inventions_when_repair_would_end_it_early(self):
        opening = "Yudhishthira stands on the ridge beside his dog."
        invented = ["Indra calls him a fool.", "Indra drives off.", "His offer is refused forever."]
        script = [opening, *invented, QUESTION]
        shot = packs.format_beat("cast-demo", "box", "", "Idea", "")
        saved = {"format": "story", "outline": script, "story_depth_checked": True,
                 "beats": [(shot, text) for text in script]}
        reject = {"passed": False, "issue": "canon", "beats": [2, 3, 4],
                  "reason": f"Invented speech, action and outcome. {CANONICAL_END}"}
        model = FakeModel(verdicts=[reject, reject])
        with self.assertRaisesRegex(ValueError, "Invented speech"):
            plan(model, saved=saved, shots=40)
        self.assertEqual([2, 3, 4], model.repairs[0]["rewrite"])

    def test_saved_run_replans_the_compressed_outline(self):
        saved = self.saved_run()
        beats, _ = plan(FakeModel(), saved=saved, shots=40, outline_count=35)
        self.assertEqual(35, len(beats))
        self.assertNotEqual(saved["beats"][0][1], beats[0][1])

    def test_outline_retries_when_a_full_story_is_below_the_floor(self):
        short = [f"Distinct event {i}" for i in range(14)] + [QUESTION]
        full = [f"Distinct event {i}" for i in range(39)] + [QUESTION]
        with patch("ai_episode.complete", side_effect=[
            {"outline": short, "exhausted": "All events covered."}, {"outline": full},
        ]) as complete:
            self.assertEqual(full, ai_episode.story_outline(SETTINGS, "A myth", None, 40))
        self.assertEqual(2, complete.call_count)

    @staticmethod
    def saved_run():
        return json.loads((HERE / "fixtures/yudhishthira-v4.mp4.progress.json").read_text())["planner"]

    def test_real_compound_line_is_rewritten_before_review(self):
        script = (HERE / "fixtures/yudhishthira-v4.shots").read_text().splitlines()
        compressed = script[4].split(" | ", 1)[1]
        moral = script[13].split(" | ", 1)[1]
        for narration in (compressed, compressed.split(";")[0], moral, "Indra arrives and then speaks.",
                          "The king, the prince and the dog fall."):
            with self.subTest(narration=narration):
                self.assertTrue(ai_episode.compound_story_line(narration))
        self.assertFalse(ai_episode.compound_story_line("The king gives Apollo, Hermes and Zeus a gift."))
        rewritten = "Sahadeva falls onto the snow."
        model = FakeModel(planner_lines=[compressed], repair=lambda flagged: {1: rewritten})
        beats, _ = plan(model, video_format="story")
        self.assertEqual(rewritten, beats[0][1])
        self.assertEqual([1], model.repairs[0]["rewrite"])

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

class AbridgedStoryTests(unittest.TestCase):
    topic = "Yudhishthira's final journey to heaven in the Mahabharata"
    moral = "Loyalty outweighs even paradise."
    refusal = "Yudhishthira refuses to board without the dog and then the dog reveals himself as Dharma."
    ascent = "Yudhishthira ascends in Indra's chariot."
    journey = [
        "Imagine Yudhishthira climbing toward heaven with a dog beside him, as the Mahabharata tells it.",
        "Draupadi falls on the mountain path.",
        "Bhima asks why she fell.",
        "Yudhishthira says she favoured Arjuna.",
        "Sahadeva falls on the rocky path.",
        "Yudhishthira speaks of Sahadeva's pride in his wisdom.",
        "Nakula falls beside the trail.",
        "Yudhishthira speaks of Nakula's pride in his beauty.",
        "Arjuna falls on the slope.",
        "Bhima collapses on the climb.",
        "Indra arrives in his chariot and offers heaven to Yudhishthira alone.",
    ]

    def generate(self, outline, script, reviews=(), repair=None, saved=None):
        model = FakeModel(planner_lines=script, repair=repair)
        saves, requests = [], []
        verdicts = iter(reviews)

        def complete(settings, messages, *args, **kwargs):
            system, user = (message["content"] for message in messages)
            if system.startswith("Plan a canonical story outline"):
                self.assertIn("canonical resting point", system)
                self.assertEqual(len(outline), json.loads(user)["target"])
                return {"outline": outline, "natural_length": 26, "abridged": True, "moral": self.moral}
            if system.startswith("Review the entire"):
                requests.append(json.loads(user))
                return next(verdicts, {"passed": True})
            return model(settings, messages, *args, **kwargs)

        with patch("ai_episode.complete", complete), patch("ai_episode.provider_settings", return_value=SETTINGS), \
                patch("time.sleep"):
            beats = ai_episode.generate_episode(self.topic, len(outline), GENERAL, video_format="story",
                                                saved=saved, checkpoint=saves.append)
        self.assertTrue(all(3 <= len(text.split()) <= 20 for _, text in beats))
        self.assertEqual(QUESTION, beats[-1][1])
        return beats, saves, requests, model

    def test_log_sequence_keeps_the_canon_ruling_and_retries_then_trims_the_repair(self):
        fact = "The dog reveals himself as Dharma after Yudhishthira refuses to abandon him."
        outline = self.journey + [self.refusal, self.ascent + " " + self.moral, QUESTION]
        draft = outline[:12] + ["Yudhishthira ascends in a chariot built by his brothers.", QUESTION]
        too_long = self.ascent[:-1] + (
            ", while the clouds spread out far beneath him and the mountain disappears into the blue "
            "distance below the rising light."
        )
        reviews = [
            {"passed": True, "accepted_facts": [fact]},
            {"passed": False, "findings": [
                {"beat": 12, "issue": "compound", "reason": "Split the refusal and reveal."},
                {"beat": 13, "issue": "canon", "reason": "The brothers did not build the chariot.",
                 "fact": draft[12]},
            ]},
            {"passed": False, "findings": [
                {"beat": 12, "issue": "canon", "reason": "The dog does not reveal himself as Dharma.", "fact": fact},
                {"beat": 13, "issue": "style", "reason": "Expand the entire later heaven episode."},
            ]},
        ]
        beats, saves, requests, model = self.generate(outline, draft, reviews, lambda _: {13: too_long})
        self.assertEqual(self.refusal, beats[11][1])
        self.assertEqual(self.ascent + " " + self.moral, beats[12][1])
        self.assertEqual([[13], [13]], [request["rewrite"] for request in model.repairs])
        self.assertEqual(len(too_long.split()), model.repairs[1]["previous_rewrites"][0]["word_count"])
        self.assertIn("3-20", model.repairs[1]["word_limit"])
        self.assertEqual(outline, requests[-1]["story_plan"]["outline"])
        self.assertEqual([fact], requests[-1]["story_plan"]["canon_rulings"])
        self.assertTrue(saves[-1]["story_plan"]["abridged"])

    def test_ten_shots_stop_at_the_agreed_canonical_resting_point(self):
        outline = self.journey[:2] + [self.journey[i] for i in (4, 6, 8, 9, 10)] + [
            self.refusal, self.ascent + " " + self.moral, QUESTION,
        ]
        beats, saves, requests, model = self.generate(outline, outline)
        self.assertEqual(outline, [line for _, line in beats])
        self.assertEqual(outline, saves[0]["outline"])
        self.assertTrue(requests[-1]["story_plan"]["abridged"])
        self.assertIn("The agreed plan is abridged", model.prompts[0])

    def test_partial_checkpoint_from_the_old_planner_is_replanned(self):
        outline = self.journey + [self.refusal, self.ascent + " " + self.moral, QUESTION]
        legacy = outline[:12] + ["His brothers are waiting for him at heaven's gates.", QUESTION]
        shot = packs.format_beat("cast-demo", "box", "", "Idea", "")
        saved = {"format": "story", "outline": legacy, "story_depth_checked": True,
                 "beats": [(shot, text) for text in legacy[:7]]}
        beats, saves, _, _ = self.generate(outline, outline, saved=saved)
        self.assertEqual(outline, [line for _, line in beats])
        self.assertEqual(outline, saves[0]["outline"])
        self.assertTrue(saves[0]["story_plan"]["abridged"])

    def test_late_canon_error_closes_the_good_prefix_and_resumes_as_complete(self):
        outline = self.journey + [self.refusal, self.ascent + " " + self.moral, QUESTION]
        shot = packs.format_beat("cast-demo", "box", "", "Idea", "")
        saved = {"format": "story", "outline": outline, "story_depth_checked": True,
                 "story_plan": {"abridged": True, "moral": self.moral},
                 "beats": [(shot, text) for text in outline]}
        wrong = "Yudhishthira flies away in a chariot built by his brothers."
        saved["beats"][12] = (shot, wrong)
        reject = {"passed": False, "issue": "canon", "beats": [13], "reason": "Invented chariot origin."}
        beats, saves, _, _ = self.generate(outline, [], [reject, reject], lambda _: {13: wrong}, saved=saved)
        self.assertEqual(13, len(beats))
        self.assertTrue(beats[-2][1].endswith(self.moral))
        self.assertTrue(saves[-1]["story_plan"]["closed"])
        resumed, _, requests, _ = self.generate(outline, [], saved=saves[-1])
        self.assertEqual(beats, resumed)
        self.assertEqual([], requests)


class OutlineCheckTests(unittest.TestCase):
    def outline(self, n):
        return [f"Event number {i} happens on the mountain." for i in range(n - 1)] + ["Would you leave a friend behind?"]

    def test_an_outline_between_the_minimum_and_the_target_passes_without_an_explanation(self):
        import ai_episode
        self.assertIsNone(ai_episode.outline_problem({"outline": self.outline(37), "exhausted": ""}, 40, 28))

    def test_a_short_outline_is_told_exactly_what_to_fix(self):
        import ai_episode
        problem = ai_episode.outline_problem({"outline": self.outline(15)}, 40, 28)
        self.assertIn("at least 28", problem)
        self.assertIsNone(ai_episode.outline_problem({"outline": self.outline(15), "brief": True,
                                                       "exhausted": "The fable has only fifteen events."}, 40, 28))



class CrowdedOutlineTests(unittest.TestCase):
    def test_a_short_target_keeps_a_crowded_outline_instead_of_failing(self):
        import ai_episode
        crowded = ["Imagine a king who walks north with a dog."] + [
            f"Brother {i} falls, and the king says he was too proud." for i in range(12)] + [
            "Would you keep faith with a loyal friend?"]
        with mock.patch.object(ai_episode, "complete", return_value={"outline": crowded}), \
                mock.patch.object(ai_episode, "compound_story_line", side_effect=lambda line: "falls, and" in line):
            self.assertEqual(ai_episode.story_outline({}, "topic", "title", 14), crowded)

    def test_an_outline_with_no_closing_question_still_fails(self):
        import ai_episode
        with mock.patch.object(ai_episode, "complete", return_value={"outline": ["One event."] * 3 + ["No question."]}):
            with self.assertRaises(ValueError):
                ai_episode.story_outline({}, "topic", "title", 14)




class QuotedCanonTests(unittest.TestCase):
    def test_a_canon_rejection_that_quotes_a_line_closes_the_story_before_it(self):
        import ai_episode
        draft = [("s", "Imagine a king who walks north with a dog at his heels.")] + [
            ("s", f"The brothers climb the mountain path on day {i}.") for i in range(2, 13)] + [
            ("s", "Gods reveal the trial; loyalty lifts them to heaven."),
            ("s", "Would you keep faith with a loyal friend?")]
        rejection = ai_episode.ReviewRejected(
            "Text 'Gods reveal the trial; loyalty lifts them to heaven' misstates the canonical event.")
        rejection.draft = draft
        closed = ai_episode.close_story_prefix(rejection, {})
        self.assertEqual(len(closed), 13)
        self.assertEqual(closed[-1][1], "Would you keep faith with a loyal friend?")
        self.assertNotIn("Gods reveal the trial", " ".join(line for _, line in closed))




class StyleNoteTests(unittest.TestCase):
    def test_a_hook_objection_after_repairs_keeps_the_draft(self):
        import ai_episode
        rejection = ai_episode.ReviewRejected(
            "The hook 'Heaven had a door no dog could pass' states a dilemma but shows no clean drawable image.",
            [1], "voice")
        self.assertFalse(ai_episode.blocking_rejection(rejection))

    def test_canon_and_repeats_still_block(self):
        import ai_episode
        self.assertTrue(ai_episode.blocking_rejection(ai_episode.ReviewRejected("Beat 8 repeats the event in beat 1", [8], "repetition")))
        self.assertTrue(ai_episode.blocking_rejection(ai_episode.ReviewRejected("Text 'x y z' misstates the canonical event.")))




class QuotedRepairTests(unittest.TestCase):
    def test_a_canon_objection_that_quotes_a_line_repairs_that_beat(self):
        import ai_episode, packs
        from unittest.mock import patch
        pack = packs.get("general").with_format("story")
        beats = [("scene-wide", "Shiva and Parvati sit on Mount Kailash."),
                 ("scene-wide", "A small elephant-headed boy sits still beside them."),
                 ("scene-wide", "His brother Kartikeya leaps onto his peacock.")]
        rejection = ai_episode.ReviewRejected(
            "'a small elephant-headed boy sits still' invents an action for Ganesha.", issue="canon")
        fixed = list(beats)
        fixed[1] = ("scene-wide", "A small elephant-headed boy stands beside his seated parents.")
        with patch.object(ai_episode, "review_explainer", side_effect=[rejection, None]), \
                patch.object(ai_episode, "repair_beats", return_value=fixed) as repair:
            result = ai_episode.reviewed(None, "Ganesha", beats, True, pack)
        self.assertEqual(fixed, result)
        self.assertEqual((2,), repair.call_args.args[3].beats)

class ExciseTests(unittest.TestCase):
    def test_an_invented_clause_is_cut_and_a_wholly_invented_line_is_not(self):
        import ai_episode
        draft = [("w", "Ganesha walks three times around his parents, then bows low before them."),
                 ("w", "Odin hangs on the tree for nine nights and then laughs aloud.")]
        cut = ai_episode.excise_quoted("'then bows low before them' adds an action", draft)
        self.assertEqual("Ganesha walks three times around his parents.", cut[0][1])
        self.assertEqual(draft[1], cut[1])
        self.assertIsNone(ai_episode.excise_quoted(
            "'Ganesha walks three times around his parents, then bows low before them' is invented", draft))
        self.assertEqual("Odin hangs on the tree for nine nights.",
                         ai_episode.excise_quoted("'and then laughs aloud' is invented", draft)[1][1])


if __name__ == "__main__":
    unittest.main()
