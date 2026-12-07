import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import preview
import remotion_render
import youtube_packaging


def episode(durations):
    return {"title": "Thor's Disguise", "source_text": "Poetic Edda", "scenes": [
        {"id": f"s{i}", "duration": duration, "narration": f"Story beat {i}.",
         "sequence": {"id": f"beat-{i}", "headline": f"Beat {i}"}}
        for i, duration in enumerate(durations)
    ]}


class YouTubePackagingTests(unittest.TestCase):
    def test_chapters_use_durations_and_merge_short_sequences(self):
        data = youtube_packaging.chapters(episode([12, 4, 12, 10, 15]))
        self.assertEqual([item["timestamp"] for item in data], ["00:00", "00:12", "00:28", "00:38"])
        data = youtube_packaging.chapters(episode([4, 8, 20]))
        self.assertEqual([item["timestamp"] for item in data], ["00:00", "00:10", "00:20"])
        self.assertEqual(youtube_packaging.chapters(episode([4, 8, 10])), [])

    def test_writes_metadata_and_skips_pngs(self):
        copy = {
            "titles": ["Why Did Thor Wear a Veil?", "How Thor Fooled a Giant", "Where Was Thor’s Hammer?"],
            "hook": ["Thor’s hammer is missing.", "His plan involves a wedding."],
            "summary": "Thor disguises himself to reclaim his hammer.",
            "tags": [f"mythology tag {i}" for i in range(10)],
            "thumbnail_words": ["He wore a veil?!", "The missing hammer", "Thor's wedding plan"],
        }
        with (tempfile.TemporaryDirectory() as directory,
              patch("ai_episode.claude_settings", return_value=("anthropic", "mock", "claude-haiku-5-5")),
              patch("ai_episode.complete", return_value=copy) as complete,
              patch.object(remotion_render, "animator") as animator):
            output = Path(directory) / "thor.mp4"
            youtube_packaging.write(episode([11, 12, 13]), output.with_suffix(".episode.json"),
                                    output, animator, thumbnails=False)
            complete.assert_called_once()
            self.assertIn("Story beat 0.", complete.call_args.args[1][1]["content"])
            animator.assert_not_called()
            data = json.loads(output.with_suffix(".youtube.json").read_text())
            self.assertEqual(set(data), {"titles", "description", "chapters", "source_text", "tags", "thumbnail_words"})
            self.assertEqual(data["titles"], copy["titles"])
            self.assertEqual(data["thumbnail_words"][0], "HE WORE A VEIL?!")
            self.assertIn("00:11 Beat 1", data["description"])
            self.assertIn("Source text: Poetic Edda", data["description"])
            self.assertIn(data["description"], output.with_suffix(".youtube.txt").read_text())

    def test_an_over_long_thumbnail_phrase_is_trimmed_not_fatal(self):
        copy = {
            "titles": ["Why Did Thor Wear a Veil?", "How Thor Fooled a Giant", "Where Was Thor’s Hammer?"],
            "hook": ["Thor’s hammer is missing.", "His plan involves a wedding."],
            "summary": "Thor disguises himself to reclaim his hammer.",
            "tags": [f"mythology tag {i}" for i in range(10)],
            "thumbnail_words": ["The boy who forgot his own power", "Remind him", "One word extraordinarily long phrase"],
        }
        with (patch("ai_episode.claude_settings", return_value=("anthropic", "mock", "claude-haiku-5-5")),
              patch("ai_episode.complete", return_value=copy)):
            data = youtube_packaging.metadata(episode([11, 12, 13]), "Thor")
        self.assertEqual(3, len(data["thumbnail_words"]))
        self.assertEqual("THE BOY WHO FORGOT", data["thumbnail_words"][0])
        for phrase in data["thumbnail_words"]:
            self.assertTrue(2 <= len(phrase.split()) <= 5 and len(phrase) <= 30, phrase)

    def test_a_short_thumbnail_list_is_topped_up_from_the_titles(self):
        titles = ["Why Did Thor Wear a Veil?", "How Thor Fooled a Giant"]
        phrases = youtube_packaging.thumbnail_phrases(["Veil", "Remind him"], titles)
        self.assertEqual(["Remind him", "Why Did Thor Wear", "How Thor Fooled a Giant"], phrases)

    def test_publishes_three_pngs_under_the_video_name(self):
        def stills(command, staged, metadata, prefix):
            self.assertEqual(command, "thumbnails")
            self.assertEqual(staged.name, "episode.json")
            self.assertEqual(metadata.name, "thor.final.youtube.json")
            for i in range(1, 4):
                Path(f"{prefix}.thumb-{i}.png").write_bytes(bytes([i]))

        copy = {"titles": [], "description": "", "tags": [], "thumbnail_words": ["One", "Two", "Three"]}
        with tempfile.TemporaryDirectory() as directory, patch("youtube_packaging.metadata", return_value=copy):
            work = Path(directory) / "work"
            work.mkdir()
            output = work.parent / "thor.final.mp4"
            youtube_packaging.write(episode([]), work / "episode.json", output, stills, thumbnails=True)
            for i in range(1, 4):
                self.assertEqual(output.with_suffix(f".thumb-{i}.png").read_bytes(), bytes([i]))

    def test_preview_passes_thumbnail_switch_to_renderer(self):
        with (tempfile.TemporaryDirectory() as directory,
              patch("preview.tts_binary", return_value="mock-tts"),
              patch.object(remotion_render, "render_episode") as render,
              patch.object(preview, "RUN_OUTPUT", None)):
            output = Path(directory) / "thor.mp4"
            for flag in ([], ["--no-thumbnails"]):
                with patch.object(sys, "argv", ["preview.py", str(output), "--episode", "staged.json", *flag]):
                    preview.main()
                self.assertEqual(render.call_args.args[3].no_thumbnails, bool(flag))
