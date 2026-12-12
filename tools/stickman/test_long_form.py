import json
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import ai_episode
import packs
import preview


SETTINGS = ("https://example.test/v1/chat/completions", "key", "model")
STORY = packs.get("general").with_format("story")
CHAPTERS = [
    {"name": name, "beats": count}
    for name, count in zip(("The Warning", "The Journey", "The Bargain", "The Return", "The Reckoning"),
                           (10, 11, 20, 20, 21))
]


def outline():
    lines = ["Why do crows gather near some offerings?", "An old tale gives the offering another meaning."]
    lines.extend(" ".join(f"word{index}x{word}" for word in range(17)) + "." for index in range(2, 81))
    return lines + ["What choice would you make?"]


class ChapterModel:
    def __init__(self):
        self.lines = outline()
        self.written = 0
        self.reviews = []
        self.writes = []

    def __call__(self, settings, messages, max_tokens=4096, response_format=None):
        system, user = (message["content"] for message in messages)
        if system.startswith("Plan a canonical story"):
            self.request = json.loads(user)
            self.outline_prompt = system
            return {"outline": self.lines, "hook_type": "curious_fact", "chapters": CHAPTERS}
        if system.startswith("Review the entire"):
            self.reviews.append(json.loads(user))
            return {"passed": True}
        self.writes.append(user)
        count = int(re.search(r"Return exactly (\d+) beats", user)[1])
        lines = self.lines[self.written:self.written + count]
        self.written += count
        return {"beats": [{"shot": "scene-wide", "narration": line, "label": "Picture",
                           "prop": "box", "setting": ""} for line in lines]}


class LongFormTests(unittest.TestCase):
    def run_preview(self, *options):
        model = ChapterModel()

        def stage(topic, beats, pack, **kwargs):
            return {"scenes": [{"id": f"s{index}", "narration": line,
                                "duration": 6.0, "transition_in": "cut"}
                               for index, (_, line) in enumerate(beats, 1)]}

        with TemporaryDirectory() as directory:
            output = Path(directory) / "myth.mp4"
            with (patch.object(sys, "argv", ["preview.py", str(output), "--topic", "A myth",
                                            "--plan-only", "--minutes", "9", *options]),
                  patch.object(ai_episode, "ANIMATOR_ENGINE", False),
                  patch.object(ai_episode, "provider_settings", return_value=SETTINGS),
                  patch.object(ai_episode, "complete", side_effect=model),
                  patch("director.direct", side_effect=stage) as direct,
                  patch("remotion_render.render_episode") as render):
                preview.main()
                render.assert_not_called()
            return model, json.loads(output.with_suffix(".episode.json").read_text()), direct.call_args

    def test_nine_minute_script_uses_named_chapters_and_dissolving_cards(self):
        model, episode, direction = self.run_preview()
        self.assertEqual(82, model.request["target"])
        self.assertEqual([10, 11, 20, 20, 21], [len(review["narration"]) for review in model.reviews])
        self.assertIn("selected curious_fact hook", model.writes[0])
        self.assertEqual((2, 10, 21, 41, 61), direction.kwargs["chapter_starts"])
        scenes = episode["scenes"]
        cards = [(index, scene) for index, scene in enumerate(scenes) if scene.get("card", {}).get("chapter")]
        self.assertEqual([f"{i}. {c['name']}" for i, c in enumerate(CHAPTERS, 1)],
                         [scene["card"]["title"] for _, scene in cards])
        self.assertEqual(outline()[0], scenes[0]["narration"])
        for index, card in cards:
            self.assertEqual(2.5, card["duration"])
            self.assertEqual("", card["narration"])
            self.assertEqual("dissolve", card["transition_in"])
            self.assertEqual("dissolve", scenes[index + 1]["transition_in"])
        self.assertEqual(outline()[-1], scenes[-1]["narration"])
        self.assertTrue(scenes[-1]["card"]["calm"])

    def test_two_chapter_preview_only_writes_reviews_and_stages_those_chapters(self):
        model, episode, direction = self.run_preview("--chapters", "2")
        self.assertEqual(82, model.request["target"])
        self.assertEqual(21, model.written)
        self.assertEqual(2, len(model.reviews))
        self.assertEqual(21, len(direction.args[1]))
        self.assertEqual(23, len(episode["scenes"]))
        self.assertEqual(outline()[20], episode["scenes"][-1]["narration"])

    def test_long_form_keeps_the_draft_when_the_reviewer_is_unavailable(self):
        model = ChapterModel()
        output = StringIO()
        with (patch.object(ai_episode, "provider_settings", return_value=SETTINGS),
              patch.object(ai_episode, "ANIMATOR_ENGINE", True),
              patch.object(ai_episode, "complete", side_effect=model),
              patch.object(ai_episode, "reviewed", side_effect=TimeoutError("review unavailable")),
              redirect_stdout(output)):
            beats = ai_episode.generate_episode("A myth", 82, pack=packs.get("general"), minutes=9, chapters=2)
        self.assertEqual(outline()[:21], [line for _, line in beats])
        self.assertEqual(21, model.written)
        self.assertEqual(2, output.getvalue().count("Quality warning:"))

    def test_outline_can_choose_an_existing_hook_type(self):
        model = ChapterModel()
        metadata = {}
        with patch.object(ai_episode, "complete", return_value={
            "outline": model.lines, "hook_type": "imagine", "chapters": CHAPTERS,
        }) as complete:
            ai_episode.story_outline(SETTINGS, "A myth", None, 82, metadata, minutes=9)
        self.assertEqual("imagine", metadata["hook_type"])
        self.assertIn("If uncertain, choose another hook", complete.call_args.args[1][0]["content"])

    def test_long_form_plans_visual_explanation_and_places_retention_beats(self):
        model, _, _ = self.run_preview()
        for rule in ("one CONTEXT line", "one MEANING line", "occasionally a VERSIONS",
                     "one drawable", "Near the midpoint", "Pay off every loop", "existing line slots"):
            self.assertIn(rule, model.outline_prompt)
        self.assertEqual(4, sum("End this chapter on a forward hook" in prompt for prompt in model.writes))
        self.assertIn("full canonical name and a short accurate descriptor", model.writes[0])
        self.assertIn("reflection that ties back to the hook", model.writes[-1])
        self.assertIn("followed on that line by a short aphorism", model.writes[-1])
        self.assertIn("spoken CTA is added after the question", model.writes[-1])

    def test_outline_plans_a_present_day_cold_open_series_line_and_legacy_ending(self):
        model = ChapterModel()
        metadata = {}
        chapters = [{"name": f"Part {i}", "beats": 10} for i in range(8)]
        result = {"outline": model.lines[:79] + [model.lines[-1]], "hook_type": "present_day_chain",
                  "hook_beats": 7, "chapters": chapters}
        with patch.dict("os.environ", {"SERIES_NAME": "Gods and Men", "CHANNEL_NAME": "Test Channel"}), \
                patch.object(ai_episode, "complete", return_value=result) as complete:
            ai_episode.story_outline(SETTINGS, "A myth", None, 80, metadata, minutes=8.5)
        prompt = complete.call_args.args[1][0]["content"]
        for rule in ("present_day_chain", "one single day", "60 to 75", "legacy chapter", "about 8 distinct",
                     "quoted lines of dialogue", "wry one-liner", "hook_beats",
                     "You're watching Gods and Men on Test Channel. Let's begin."):
            self.assertIn(rule, prompt)
        self.assertNotIn("Knowledge Stream", prompt)
        self.assertEqual(7, metadata["hook_beats"])
        self.assertEqual(8, len(metadata["chapters"]))

    def test_series_line_and_cta_default_to_a_neutral_placeholder(self):
        import episode_packaging
        with patch.dict("os.environ", {}, clear=True), patch.object(episode_packaging.Path, "is_file", return_value=False):
            self.assertEqual("You're watching History Stories. Let's begin.", ai_episode.series_line())
            self.assertNotIn("subscribe to", episode_packaging.story_cta("A title"))
            self.assertNotIn("myth", episode_packaging.story_cta("A title").lower())
            self.assertIn("myth", episode_packaging.story_cta("A title", myth=True).lower())
        with patch.dict("os.environ", {"CHANNEL_NAME": "Test Channel"}):
            self.assertIn("subscribe to Test Channel and turn on the bell", episode_packaging.story_cta("A title"))

    def test_chapter_plan_accepts_up_to_ten_chapters_and_checks_hook_beats(self):
        chapters = [{"name": f"Part {i}", "beats": 8} for i in range(10)]
        result = {"outline": ["x"] * 80, "hook_type": "present_day_chain", "chapters": chapters, "hook_beats": 6}
        self.assertIsNone(ai_episode.chapter_plan_problem(result, 80))
        self.assertIn("hook_beats", ai_episode.chapter_plan_problem({**result, "hook_beats": 8}, 80))
        self.assertIn("four to ten", ai_episode.chapter_plan_problem({**result, "chapters": chapters[:3]}, 80))
        self.assertEqual((4, 8, 10), (ai_episode.chapter_goal(2), ai_episode.chapter_goal(8.5),
                                      ai_episode.chapter_goal(30)))

    def test_chapter_cards_follow_a_longer_cold_open(self):
        import episode_packaging
        chapters = [{"name": "A", "beats": 10}, {"name": "B", "beats": 10}]
        self.assertEqual({2: "1. A", 10: "2. B"}, episode_packaging.chapter_starts(chapters))
        self.assertEqual({7: "1. A", 10: "2. B"}, episode_packaging.chapter_starts(chapters, 7))

    def test_short_outline_and_review_omit_long_form_rules(self):
        lines = outline()[:7] + [outline()[-1]]
        beats = [("scene-wide", line) for line in lines]
        with patch.object(ai_episode, "complete", side_effect=[{"outline": lines}, {"passed": True}]) as complete:
            ai_episode.story_outline(SETTINGS, "A myth", None, 8)
            ai_episode.review_explainer(SETTINGS, "A myth", beats, True, STORY)
        for call in complete.call_args_list:
            prompt = call.args[1][0]["content"]
            for rule in ("CONTEXT", "midpoint tease", "Long-form style checklist", "reflection that ties back"):
                self.assertNotIn(rule, prompt)

    def test_editor_reports_banned_phrases_and_checklist_as_nonblocking(self):
        beats = [
            ("scene-wide", "Little did they know, Loki would speak."),
            ("scene-wide", "Thor embarks on his journey."),
            ("scene-wide", "A tapestry hangs above the door."),
            ("scene-wide", "The hammer gleams; a testament to their bargain."),
        ]
        plan = {"chapter": 2, "outline": [line for _, line in beats], "canon_rulings": []}
        finding = {"beat": 4, "issue": "style", "reason": "The closing forward hook is missing."}
        output = StringIO()
        with (patch.object(ai_episode, "complete", return_value={"passed": False, "findings": [finding]}) as complete,
              redirect_stdout(output)):
            self.assertEqual(beats, ai_episode.reviewed(SETTINGS, "A myth", beats, False, STORY, plan=plan))
        complete.assert_called_once()
        self.assertIn("Long-form style checklist", complete.call_args.args[1][0]["content"])
        for note in ("Little did they know", "embarks", "tapestry", "testament", "semicolons", finding["reason"]):
            self.assertIn(note, output.getvalue())

    def test_invented_context_is_blocking_even_with_a_style_note(self):
        invented = "In Vedic India, every guest wore a silver crown at the doorway."
        beats = [("scene-wide", invented)]
        plan = {"chapter": 2, "abridged": True, "outline": [invented], "canon_rulings": []}

        def editor(settings, messages, *args, **kwargs):
            self.assertIn("Check each CONTEXT, MEANING and VERSIONS line for source support", messages[0]["content"])
            self.assertEqual([invented], json.loads(messages[1]["content"])["narration"])
            return {"passed": False, "findings": [
                {"beat": 1, "issue": "style", "reason": "Vary the sentence length."},
                {"beat": 1, "issue": "canon", "reason": "The silver crown custom is invented.", "fact": invented},
            ]}

        with patch.object(ai_episode, "complete", side_effect=editor):
            with self.assertRaises(ai_episode.ReviewRejected) as rejected:
                ai_episode.review_explainer(SETTINGS, "A myth", beats, False, STORY, plan)
        self.assertTrue(rejected.exception.hard)
        self.assertEqual("canon", rejected.exception.issue)
        self.assertEqual((1,), rejected.exception.beats)

    def test_editor_rejects_invented_fact_as_canon(self):
        invented = "Why do all crows bring gifts to every funeral?"
        beats = [("scene-wide", invented), ("scene-wide", "An old story connects a crow to one offering.")]
        plan = {"chapter": 1, "hook_type": "curious_fact", "outline": [invented],
                "canon_rulings": ["All crows bring gifts to every funeral."]}

        def editor(settings, messages, *args, **kwargs):
            self.assertIn("assumptions implied by questions", messages[0]["content"])
            self.assertEqual(invented, json.loads(messages[1]["content"])["narration"][0])
            return {"passed": False, "findings": [
                {"beat": 1, "issue": "canon", "reason": "The funeral custom is invented.",
                 "fact": "All crows bring gifts to every funeral."},
            ]}

        with patch.object(ai_episode, "complete", side_effect=editor):
            with self.assertRaises(ai_episode.ReviewRejected) as rejected:
                ai_episode.review_explainer(SETTINGS, "A myth", beats, False, STORY, plan)
        self.assertEqual("canon", rejected.exception.issue)
        self.assertEqual([1], list(rejected.exception.beats))
