import json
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
                  patch.object(preview, "tts_binary", return_value="edge-tts"),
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

    def test_outline_can_choose_an_existing_hook_type(self):
        model = ChapterModel()
        metadata = {}
        with patch.object(ai_episode, "complete", return_value={
            "outline": model.lines, "hook_type": "imagine", "chapters": CHAPTERS,
        }) as complete:
            ai_episode.story_outline(SETTINGS, "A myth", None, 82, metadata, minutes=9)
        self.assertEqual("imagine", metadata["hook_type"])
        self.assertIn("If uncertain, choose another hook", complete.call_args.args[1][0]["content"])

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
