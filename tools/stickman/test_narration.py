import unittest
from pathlib import Path
from unittest.mock import patch

import narration


class NarrationTests(unittest.TestCase):
    def test_hindi_storytelling_varies_sentence_and_reveal_pauses(self):
        text = "वह रुक गई। अब क्या होगा? सामने देखा… यमराज खड़े थे।"
        self.assertEqual(
            [("वह रुक गई।", 0, False), ("अब क्या होगा?", .28, False),
             ("सामने देखा…", .48, False), ("यमराज खड़े थे।", .72, True)],
            narration.phrases(text, storytelling=True))
        self.assertEqual(("-4%", "+3Hz"), narration.delivery("अब क्या होगा?", "-4%", False, storytelling=True))
        self.assertEqual(("-9%", "-4Hz"), narration.delivery("यमराज खड़े थे।", "-4%", True, storytelling=True))

    def test_sentence_and_reveal_pauses_have_distinct_delivery(self):
        self.assertEqual(
            [("The door opened.", 0, False), ("Inside stood", .55, False), ("Thor himself.", .9, True)],
            narration.phrases("The door opened. Inside stood Thor himself.", "Thor"))
        self.assertEqual([("Thor returns.", .9, True)], narration.phrases("Thor returns.", "Thor"))

    def test_stitch_offsets_include_pause_and_cap_long_inserts(self):
        clips = [(Path(f"{i}.mp3"), [[.2, .6, f"word{i}"]], pause)
                 for i, pause in enumerate((0, .55, .9, 8))]
        with patch.object(narration.subprocess, "run") as ffmpeg:
            words = narration.assemble("ffmpeg", clips, Path("voice.mp3"))
        starts = [round(start - previous[1], 3) for previous, (start, _, _) in zip(words, words[1:])]
        self.assertEqual([.55, .9, 1.2], starts)
        self.assertIn("concat=n=4:v=0:a=1", " ".join(ffmpeg.call_args.args[0]))
