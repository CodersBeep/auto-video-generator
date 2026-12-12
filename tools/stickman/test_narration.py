import unittest
from pathlib import Path
from unittest.mock import patch

import narration
import remotion_render


class NarrationTests(unittest.TestCase):
    def test_pacing_is_configurable_and_bad_values_fall_back(self):
        got = narration.settings({"NARRATION_LINE_GAP": "0.9", "NARRATION_MAX_PAUSE": "-3",
                                  "NARRATION_SERIES_GAP": "loud"})
        self.assertEqual(.9, got["NARRATION_LINE_GAP"])
        self.assertEqual(narration.DEFAULTS["NARRATION_MAX_PAUSE"], got["NARRATION_MAX_PAUSE"])
        self.assertEqual(narration.DEFAULTS["NARRATION_SERIES_GAP"], got["NARRATION_SERIES_GAP"])


class SingleTakeTests(unittest.TestCase):
    def test_shots_are_cut_between_aligned_words(self):
        words = [[0.1, 0.4, "First."], [0.8, 1.2, "Second."]]
        cuts = narration.cut_times(words, [0, 1], 1.5)
        self.assertEqual([0, .6, 1.5], cuts)
        self.assertEqual([[[.1, .4, "First."]], [[.2, .6, "Second."]]], narration.slice_words(words, [0, 1], cuts))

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
