"""Invented statistics are caught early, and editorial rejections are repaired instead of failing the episode."""
import json
import re
import unittest
from unittest.mock import patch

import ai_episode
import packs
from editorial import check_figures

SETTINGS = ("https://example.test/v1/chat/completions", "key", "model")
GENERAL = packs.get("general")


def line(n, question=False):
    words = " ".join(f"w{n}x{k}" for k in range(8))
    return words + ("?" if question else ".")


class FakeModel:
    """Plays planner, editor and repairer. Reviews and repairs follow scripted verdicts in order."""

    def __init__(self, verdicts=(), planner_lines=None, repair=None, video_format="explainer"):
        self.video_format = video_format
        self.choices = []
        self.verdicts = list(verdicts)
        self.planner_lines = list(planner_lines or [])
        self.repair = repair or (lambda flagged: {n: f"Rewritten beat {n} explains the mechanism plainly." for n in flagged})
        self.reviews, self.repairs, self.prompts = [], [], []
        self.written = 0
        self.batch_sizes = []

    def __call__(self, settings, messages, max_tokens=4096, response_format=None):
        system, user = messages[0]["content"], messages[1]["content"]
        if system.startswith("Pick the video format"):
            self.choices.append(json.loads(user))
            return {"format": self.video_format}
        if system.startswith("Review the entire"):
            self.reviews.append(json.loads(user)["narration"])
            return self.verdicts.pop(0) if self.verdicts else {"passed": True}
        if system.startswith("You fix"):
            request = json.loads(user)
            self.repairs.append(request)
            return {"beats": [{"beat": n, "narration": text} for n, text in self.repair(request["rewrite"]).items()]}
        self.prompts.append(user)
        self.systems = getattr(self, "systems", []) + [system]
        count = int(re.search(r"Return exactly (\d+) beats", user).group(1))
        self.batch_sizes.append(count)
        opening = "Open on movement" in user
        beats = []
        for i in range(count):
            text = self.planner_lines.pop(0) if self.planner_lines else line(self.written, opening and i == 0)
            beats.append({"shot": "cast-debate" if self.written % 2 else "cast-demo", "narration": text,
                          "prop": "box", "label": f"Idea {self.written}", "icon": "", "data": ""})
            self.written += 1
        return {"outline": "An outline.", "beats": beats}


def plan(model, shots, saved=None):
    saves = []
    with patch("ai_episode.complete", model), patch("ai_episode.provider_settings", return_value=SETTINGS), \
            patch("time.sleep"):
        beats = ai_episode.generate_episode("Why do crashes happen near home", shots, GENERAL,
                                            saved=saved, checkpoint=saves.append)
    return beats, saves


class StatisticCheckTests(unittest.TestCase):
    def test_flags_statistics_stated_as_fact(self):
        for text in ("About 1.35 million people die in road accidents every year.",
                     "Speeding causes 30% of crashes on highways.", "1 in 3 accidents happen near home.",
                     "Drunk drivers are 4 times more likely to crash.", "Repairs cost ₹50,000 on average.",
                     "Roughly 1200 crashes happen every day."):
            with self.subTest(text=text), self.assertRaisesRegex(ValueError, "Beat 4: .* reads as a statistic"):
                check_figures([text], first=4)

    def test_allows_dates_counts_and_hypothetical_examples(self):
        check_figures(["Imagine 100 drivers: 30 of them speed.", "In 1969 people landed on the Moon.",
                       "Two people share one road.", "Suppose a trip takes 20 minutes every day.",
                       "The train leaves in 8 minutes."])


class ReviewRepairTests(unittest.TestCase):
    def test_invented_statistic_is_rejected_before_review_with_a_precise_reason(self):
        model = FakeModel(planner_lines=[line(0, True), "Speeding causes 30% of crashes on city roads."])
        beats, _ = plan(model, 8)

        self.assertEqual(8, len(beats))
        self.assertTrue(all("30%" not in narration for review in model.reviews for narration in review))
        self.assertIn("'30%' reads as a statistic", model.prompts[-1])

    def test_rejection_rewrites_only_the_flagged_beat(self):
        model = FakeModel(verdicts=[{"passed": False, "reason": "Beat 3 claims an unsupported figure", "beats": [3]}])
        beats, saves = plan(model, 8)

        self.assertEqual(1, len(model.repairs))
        self.assertEqual([3], model.repairs[0]["rewrite"])
        self.assertEqual("Rewritten beat 3 explains the mechanism plainly.", beats[2][1])
        self.assertEqual([line(n, n == 0) for n in (0, 1, 3, 4, 5, 6, 7)],
                         [narration for i, (_, narration) in enumerate(beats) if i != 2])
        self.assertEqual(beats, saves[-1]["beats"])

    def test_rejection_of_an_earlier_saved_beat_is_repaired_in_place(self):
        # 16 shots plan in four batches. The second batch's review objects to beat 2, saved with the first batch;
        # regenerating only the new batch could never satisfy it.
        model = FakeModel(verdicts=[{"passed": True},
                                    {"passed": False, "reason": "Beat 2 states an invented figure", "beats": [2]}])
        beats, saves = plan(model, 16)

        self.assertEqual(16, len(beats))
        self.assertEqual("Rewritten beat 2 explains the mechanism plainly.", beats[1][1])
        self.assertEqual("Rewritten beat 2 explains the mechanism plainly.", saves[-1]["beats"][1][1])
        self.assertEqual(16, model.written, "no batch should have been regenerated")

    def test_saved_script_rejected_on_retry_is_repaired_not_failed_forever(self):
        saved = [(packs.format_beat("cast-demo", "box", "", f"Idea {n}", ""), line(n, n == 0)) for n in range(8)]
        model = FakeModel(verdicts=[{"passed": False, "reason": "Beat 5 is unsupported", "beats": [5]}])
        beats, saves = plan(model, 8, saved={"outline": "An outline.", "beats": saved})

        self.assertEqual("Rewritten beat 5 explains the mechanism plainly.", beats[4][1])
        self.assertEqual(beats, saves[-1]["beats"])
        self.assertEqual(0, model.written)

    def test_repair_that_drops_a_charts_numbers_shows_presenters_instead(self):
        stat = packs.format_beat("info-stat", "box", "", "Example", "100 = drivers in the example")
        beats = [(packs.format_beat("cast-demo", "box", "", "Hook", ""), line(0, True)),
                 (stat, "Imagine 100 drivers on one busy road."),
                 (packs.format_beat("cast-debate", "box", "", "End", ""), line(2))]
        rejection = ai_episode.ReviewRejected("Beat 2 needs rewording", [2])
        with patch("ai_episode.complete", FakeModel()):
            repaired = ai_episode.repair_beats(SETTINGS, "Topic", beats, rejection, GENERAL, True)

        shot = packs.parse_beat(repaired[1][0])
        self.assertNotIn(shot["shot"], ("info-stat", "cast-demo", "cast-debate"))
        self.assertEqual("", shot["data"])

    def test_rejection_naming_no_beats_still_fails_after_retries(self):
        model = FakeModel(verdicts=[{"passed": False, "reason": "The whole script is off topic"}] * 3)
        with self.assertRaisesRegex(ValueError, "off topic"):
            plan(model, 8)
        self.assertEqual([], model.repairs)

    def test_repeated_rejections_stop_after_one_repair(self):
        model = FakeModel(verdicts=[{"passed": False, "reason": "Beat 3 is unsupported", "beats": [3]}] * 9)
        with self.assertRaisesRegex(ValueError, "Beat 3 is unsupported"):
            plan(model, 8)
        self.assertEqual(3, len(model.repairs), "one repair on each of three attempts")

    def test_the_animator_engine_keeps_the_script_once_repairs_are_spent(self):
        model = FakeModel(verdicts=[{"passed": False, "reason": "Beat 3 is unsupported", "beats": [3]}] * 9)
        with patch.object(ai_episode, "ANIMATOR_ENGINE", True):
            beats, _ = plan(model, 8)
        self.assertEqual(8, len(beats))
        self.assertEqual(1, len(model.repairs), "one repair, then the script is kept")

    def test_story_endings_need_not_restate_the_opening_question(self):
        story = GENERAL.with_format("story")
        self.assertFalse(story.answer_ending)
        self.assertIn("final narrator question addressed to the viewer", story.text("review"))

    def test_story_reviewer_accepts_spoken_context_and_requires_a_picture(self):
        review = GENERAL.with_format("story").text("review")
        for requirement in ("Accept spoken storytelling", "short punch lines with a drawable image",
                            "clear pronouns referring to the previous line", "callbacks that add meaning",
                            "Reject only a beat that retells the same event",
                            "reject any line with no drawable action, reaction or image"):
            with self.subTest(requirement=requirement):
                self.assertIn(requirement, review)


class StoryFaithfulnessTests(unittest.TestCase):
    def test_story_writer_and_reviewer_require_canonical_names_and_outcomes(self):
        pack = GENERAL.with_format("story")
        self.assertIn("canonical names in the spoken narration", pack.text("instructions"))
        self.assertIn("Do not invent outcomes", pack.text("instructions"))
        beats = [("scene", "A driver in gold armour steps down."), ("scene", "The fallen rise from the snow.")]
        verdict = {"passed": False, "reason": "Name Indra and remove the invented revival.", "beats": [1, 2]}
        with patch("ai_episode.complete", return_value=verdict) as complete:
            with self.assertRaises(ai_episode.ReviewRejected) as rejected:
                ai_episode.review_explainer(SETTINGS, "Yudhishthira and the dog", beats, False, pack)
        self.assertEqual((1, 2), rejected.exception.beats)
        prompt = complete.call_args.args[1][0]["content"]
        self.assertIn("anonymised canonical figure", prompt)
        self.assertIn("invented speech or action", prompt)
        self.assertIn("even in unfinished batches", prompt)


    def test_generic_story_openers_request_line_one_rewrite(self):
        story = GENERAL.with_format("story")
        for opening in ("Long ago, Thor lost his hammer.", "In ancient times, Rama left Ayodhya.",
                        "Once upon a time, Midas asked for gold."):
            with self.subTest(opening=opening), patch("ai_episode.complete") as complete:
                with self.assertRaisesRegex(ai_episode.ReviewRejected, "Rewrite line 1") as rejected:
                    ai_episode.review_explainer(SETTINGS, "Myth", [("scene", opening)], False, story)
                self.assertEqual((1,), rejected.exception.beats)
                complete.assert_not_called()

    def test_cliches_report_each_line_and_allow_literal_details(self):
        with self.assertRaisesRegex(ai_episode.ReviewRejected, "line 2.*line 3") as rejected:
            ai_episode.check_story_voice([
                ("scene", "Why did Kaikeyi ask for exactly fourteen years?"),
                ("scene", "Rama steps into an ETHEREAL forest."),
                ("scene", "Bharata's vow is a testament to his loyalty."),
            ])
        self.assertEqual((2, 3), rejected.exception.beats)
        ai_episode.check_story_voice([
            ("scene", "Imagine a king who turns his dinner into gold."),
            ("scene", "Odin must give up an eye to drink from Mimir's well."),
            ("scene", "Arachne wove Athena into her cloth."),
            ("scene", "Rama left Ayodhya long ago."),
        ])

    def test_mismatched_source_is_flagged_for_rewrite(self):
        story = GENERAL.with_format("story")
        beats = [("scene", "Why would Odin give up an eye for a drink?"),
                 ("scene", "In Hesiod’s Theogony, Odin leaves an eye at Mimir’s well.")]
        verdict = {"passed": False, "issue": "source", "beats": [2],
                   "reason": "Attribute Odin's sacrifice at the well to the Prose Edda."}
        with patch("ai_episode.complete", return_value=verdict) as complete:
            with self.assertRaises(ai_episode.ReviewRejected) as rejected:
                ai_episode.review_explainer(SETTINGS, "Odin and Mimir's well", beats, False, story)
        self.assertEqual((2,), rejected.exception.beats)
        self.assertTrue(rejected.exception.voice)
        self.assertIn("Verify that the named source contains this myth", complete.call_args.args[1][0]["content"])

    def test_story_duplicate_event_checks_run_before_model_review(self):
        story = GENERAL.with_format("story")
        pairs = [
            ("Yudhishthira enters the golden gates with Dharma.", "The king walks through the radiant gates again."),
            ("The dog melts into golden light.", "Beside the king, the hound dissolves into brilliant light."),
            ("Dharma reveals himself amid the snow.", "Dharma reveals himself before the astonished king."),
        ]
        for first, second in pairs:
            with self.subTest(first=first), patch("ai_episode.complete") as complete:
                with self.assertRaises(ai_episode.ReviewRejected) as rejected:
                    ai_episode.review_explainer(SETTINGS, "Yudhishthira and the dog",
                                               [("scene", first), ("scene", second)], False, story)
                self.assertEqual((2,), rejected.exception.beats)
                self.assertTrue(rejected.exception.hard)
                complete.assert_not_called()

    def test_repair_restores_the_canonical_ending_before_the_viewer_question(self):
        story = GENERAL.with_format("story")
        topic = "Yudhishthira and the dog in the Mahaprasthanika Parva"
        question = "If heaven asked you to abandon someone who trusted you, what would you do?"
        ending = "After Dharma reveals himself, Yudhishthira ascends to heaven in Indra's chariot."
        shot = packs.format_beat("cast-demo", "box", "", "Idea", "")
        beats = [(shot, text) for text in ("Yudhishthira stands beside his dog.", "Indra drives off.", question)]
        reject = {"passed": False, "issue": "ending", "beats": [2], "reason": f"Indra driving off is invented. {ending}"}
        model = FakeModel(verdicts=[reject], repair=lambda flagged: {2: ending})
        with patch("ai_episode.complete", model):
            repaired = ai_episode.reviewed(SETTINGS, topic, beats, True, story)
        self.assertEqual([beats[0][1], ending, question], [text for _, text in repaired])
        self.assertEqual([2], model.repairs[0]["rewrite"])

    def test_animator_does_not_accept_a_story_that_still_fails_review(self):
        pack = GENERAL.with_format("story")
        rejection = ai_episode.ReviewRejected("The revival is invented.", [1])
        with patch.object(ai_episode, "ANIMATOR_ENGINE", True), \
                patch("ai_episode.review_explainer", side_effect=rejection):
            with self.assertRaises(ai_episode.ReviewRejected):
                ai_episode.reviewed(SETTINGS, "Yudhishthira and the dog", [("scene", "The fallen revive.")],
                                    True, pack, repairs=0)


class MissingOutlineBeatTests(unittest.TestCase):
    def test_legacy_style_verdict_repairs_omitted_plot_points(self):
        cases = [
            ("Thor", "Loki flies to Thrym in falcon shape, searching for the stolen hammer.",
             "Thrym demands Freyja as his bride before he will return Mjolnir.",
             "Outline beat 4 requires Thrym to admit he hid Mjolnir eight leagues beneath the earth "
             "and demand Freyja as his bride. The script shows only the flight and never states the demand."),
            ("Persephone", "Hermes descends to the underworld.",
             "Persephone eats the pomegranate seeds Hades offers her.",
             "Outline beat 2 requires Persephone to eat the seeds. The script never shows it."),
            ("Nachiketa", "Yama returns to his hall.",
             "Yama grants Nachiketa three boons for waiting outside his home.",
             "Outline beat 2 requires Yama to grant three boons. The script omits the grant."),
        ]
        for topic, original, replacement, reason in cases:
            with self.subTest(topic=topic):
                shot = "scene-wide~gear~hammer~A choice~Hero = protagonist~ancient"
                beats = [(shot, "What would you do to keep an impossible promise?"),
                         (shot, original), (shot, "What choice would you make?")]
                verdict = ai_episode.ReviewRejected(reason, [2], "style")
                self.assertTrue(ai_episode.blocking_rejection(verdict))
                with patch("ai_episode.review_explainer", side_effect=[verdict, None]), \
                     patch("ai_episode.complete", return_value={"beats": [{"beat": 2, "narration": replacement}]}) as repair, \
                     patch("ai_episode.check_story_events"):
                    result = ai_episode.reviewed(SETTINGS, topic, beats, True, GENERAL.with_format("story"))
                self.assertEqual([beats[0], (shot, replacement), beats[2]], result)
                self.assertIn("keep the shot count fixed", repair.call_args.args[1][0]["content"])

    def test_keeps_draft_only_after_two_failed_attempts_and_logs_missing_beat(self):
        beats = [("scene", "What did Thor find?"), ("scene", "Loki flies north."),
                 ("scene", "Would you follow him?")]
        verdict = ai_episode.ReviewRejected("Thrym's demand is missing", [2], "missing_beat")
        with patch("ai_episode.review_explainer", side_effect=verdict), \
             patch("ai_episode.repair_beats", side_effect=ValueError("unusable")) as repair, \
             patch("builtins.print") as log:
            result = ai_episode.reviewed(SETTINGS, "Thor", beats, True, GENERAL.with_format("story"))
        self.assertEqual(2, repair.call_count)
        self.assertEqual(beats, result)
        self.assertIn("missing beat: Thrym's demand is missing", log.call_args.args[0])


if __name__ == "__main__":
    unittest.main()
