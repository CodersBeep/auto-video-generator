import unittest
from pathlib import Path
from unittest.mock import patch

import narration
import remotion_render


class NarrationTests(unittest.TestCase):
    def test_sentence_and_reveal_pauses_have_distinct_delivery(self):
        self.assertEqual(
            [("The door opened.", 0, False), ("Inside stood", .55, False), ("Thor himself.", .9, True)],
            narration.phrases("The door opened. Inside stood Thor himself.", "Thor", .55, .9))
        self.assertEqual([("Thor returns.", .9, True)], narration.phrases("Thor returns.", "Thor", .55, .9))

    def test_default_pauses_are_the_measured_reference_pacing(self):
        planned = narration.phrases("It began. The sea rose. The very first thing it gave them was death.", "death")
        self.assertEqual([0, narration.SENTENCE_PAUSE, narration.SENTENCE_PAUSE, narration.REVEAL_PAUSE],
                         [pause for _, pause, _ in planned])
        self.assertGreaterEqual(narration.SENTENCE_PAUSE, .6)  # the reference leaves .5 to 1 s after a sentence
        self.assertGreaterEqual(narration.REVEAL_PAUSE, 1.0)   # and about a second before the reveal word

    def test_pacing_is_configurable_and_bad_values_fall_back(self):
        got = narration.settings({"NARRATION_RATE": "-22%", "NARRATION_SENTENCE_PAUSE": "0.9",
                                  "NARRATION_REVEAL_PAUSE": "loud", "NARRATION_LINE_GAP": "-3"})
        self.assertEqual("-22%", got["NARRATION_RATE"])
        self.assertEqual(.9, got["NARRATION_SENTENCE_PAUSE"])
        self.assertEqual(float(narration.DEFAULTS["NARRATION_REVEAL_PAUSE"]), got["NARRATION_REVEAL_PAUSE"])
        self.assertEqual(float(narration.DEFAULTS["NARRATION_LINE_GAP"]), got["NARRATION_LINE_GAP"])
        self.assertEqual("-9%", narration.settings({"NARRATION_RATE": "-9%"})["NARRATION_RATE"])
        self.assertEqual(narration.DEFAULTS["NARRATION_RATE"],
                         narration.settings({"NARRATION_RATE": "fast"})["NARRATION_RATE"])

    def test_stitch_offsets_include_pause_and_cap_long_inserts(self):
        clips = [(Path(f"{i}.mp3"), [[.2, .6, f"word{i}"]], pause)
                 for i, pause in enumerate((0, .55, .9, 8))]
        with patch.object(narration.subprocess, "run") as ffmpeg:
            words = narration.assemble("ffmpeg", clips, Path("voice.mp3"), 1.2)
        starts = [round(start - previous[1], 3) for previous, (start, _, _) in zip(words, words[1:])]
        self.assertEqual([.55, .9, 1.2], starts)
        self.assertIn("concat=n=4:v=0:a=1", " ".join(ffmpeg.call_args.args[0]))


def spoken(text, step=.4):
    """Word boundaries as edge-tts gives them: no punctuation, a pause after each sentence."""
    out, at = [], 0.1
    for word in text.split():
        out.append([round(at, 3), round(at + step - .1, 3), word.strip(".,!?;:")])
        at += step + (.5 if word.endswith((".", "!", "?")) else 0)
    return out


class SingleTakeTests(unittest.TestCase):
    TEXTS = ["The gods churned the sea of milk.", "A great mountain was the churning stick, and a serpent the rope."]

    def test_shots_of_a_line_take_their_slices_of_one_take(self):
        words = spoken(" ".join(self.TEXTS))
        firsts = narration.first_words(self.TEXTS, words)
        self.assertEqual([0, 7], firsts)
        cuts = narration.cut_times(words, firsts, 9.0)
        # The cut is in the silence before the second shot's first word, so no word is clipped.
        self.assertGreater(cuts[1], words[6][1])
        self.assertLess(cuts[1], words[7][0])
        shots = narration.slice_words(words, firsts, cuts)
        self.assertEqual([7, 12], [len(shot) for shot in shots])
        self.assertEqual(0.1, shots[0][0][0])
        self.assertAlmostEqual(words[7][0] - cuts[1], shots[1][0][0], places=3)
        self.assertEqual(9.0, cuts[2])

    def test_numbers_and_hyphens_read_differently_still_split(self):
        texts = ["In 12 years they came.", "The most fought-over treasure appeared."]
        words = [[.1, .3, "In"], [.4, .6, "twelve"], [.7, .9, "years"], [1, 1.2, "they"], [1.3, 1.5, "came"],
                 [2.4, 2.6, "The"], [2.7, 2.9, "most"], [3, 3.2, "fought"], [3.3, 3.5, "over"], [3.6, 3.9, "treasure"],
                 [4, 4.4, "appeared"]]
        self.assertEqual([0, 5], narration.first_words(texts, words))

    def test_a_take_that_does_not_match_the_text_is_not_split(self):
        self.assertIsNone(narration.first_words(self.TEXTS, spoken("Something else entirely was said here.")))
        self.assertIsNone(narration.first_words(self.TEXTS, []))

    def test_slicing_cuts_one_file_per_shot(self):
        with patch.object(narration.subprocess, "run") as ffmpeg:
            narration.slice_audio("ffmpeg", Path("take.mp3"), [0, 3.2, 9], [Path("a.mp3"), Path("b.mp3")])
        calls = [call.args[0] for call in ffmpeg.call_args_list]
        self.assertEqual(["0.000", "3.200"], [c[c.index("-ss") + 1] for c in calls])
        self.assertEqual(["3.200", "9.000"], [c[c.index("-to") + 1] for c in calls])

    def test_line_groups_are_runs_of_shots_sharing_a_group(self):
        def shot(sid, group, text="Words."):
            return {"id": sid, "narration": text, "sequence": {"id": sid, "group": group}}
        scenes = [{"id": "s1", "narration": "One."}, shot("s2a", "s2"), shot("s2b", "s2"), shot("s3a", "s3"),
                  shot("s4a", "s4"), shot("s4b", "s4", ""), shot("s4c", "s4")]
        self.assertEqual([(1, 2)], narration.line_groups(scenes))  # a lone shot or a silent member is no group
        scenes[5]["narration"] = "Words."
        self.assertEqual([(1, 2), (4, 6)], narration.line_groups(scenes))


class ShotDurationTests(unittest.TestCase):
    def scene(self):
        return {"id": "s", "duration": 6.0, "camera": [{"t": 0, "shot": "wide"}], "timeline": []}

    def test_a_slice_of_a_take_lasts_exactly_as_long_as_its_slice(self):
        scene = self.scene()
        remotion_render.fit_duration(scene, 2.8, continuous=True)
        self.assertEqual(2.8, scene["duration"])

    def test_a_lines_last_shot_holds_the_line_gap_after_its_last_word(self):
        scene = self.scene()
        remotion_render.fit_duration(scene, 2.0, tail=.6, max_gap=.5)
        self.assertEqual(2.6, scene["duration"])

    def test_the_series_line_gets_the_longer_beat(self):
        pace = narration.settings({})
        plain = remotion_render.line_gap({"narration": "Then the sea rose."}, pace)
        series = remotion_render.line_gap({"narration": "You're watching it. Let's begin."}, pace)
        self.assertEqual(pace["NARRATION_LINE_GAP"], plain)
        self.assertEqual(pace["NARRATION_SERIES_GAP"], series)
        self.assertGreater(series, plain)


if __name__ == "__main__":
    unittest.main()
