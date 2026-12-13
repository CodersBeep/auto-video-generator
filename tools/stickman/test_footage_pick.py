import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest import mock

import clips


def candidate(ident="abcdefghijk", title="Emergency 1975 Delhi", author="AP Archive", duration=600):
    return clips.Candidate(ident, title, "", "", clips.youtube_url(ident), duration, 1280, 720, 0, author,
                           "courtesy", "", clips.youtube_url(ident), "YouTube")


class CleanShotTest(unittest.TestCase):
    def test_skips_the_opening_shot_and_keeps_clear_of_cuts(self):
        self.assertEqual(clips.clean_shot([2.0, 4.0, 12.0], [], 30, 3), 4.2)

    def test_needs_one_shot_long_enough(self):
        self.assertEqual(clips.clean_shot([2.0, 4.0, 6.5, 9.0], [], 11, 3), None)

    def test_moves_past_a_dark_stretch_inside_a_shot(self):
        self.assertEqual(clips.clean_shot([1.0, 10.0], [(1.5, 3.0)], 20, 4), 3.2)

    def test_a_single_long_shot_is_used_from_its_start(self):
        self.assertEqual(clips.clean_shot([], [], 20, 5), 0.0)


class ArchivePreferenceTest(unittest.TestCase):
    def test_archive_channels_rank_first_and_explainers_are_skipped(self):
        rows = [{"id": "aaaaaaaaaaa", "title": "Emergency 1975 explained", "channel": "Some Channel", "duration": 600},
                {"id": "bbbbbbbbbbb", "title": "Indira Gandhi Emergency 1975", "channel": "News Mix", "duration": 600},
                {"id": "ccccccccccc", "title": "Delhi 1975", "channel": "AP Archive", "duration": 300}]
        with mock.patch.object(clips, "youtube_metadata", return_value=rows), \
                mock.patch.object(clips, "relevance", side_effect=lambda q, c: 1.0 if "Emergency" in c.title else 0.1):
            found = clips.youtube_search("Emergency 1975 India")
        self.assertEqual([clip.id for clip in found], ["ccccccccccc", "bbbbbbbbbbb"])

    def test_archive_channel_matches_whole_names(self):
        self.assertTrue(clips.archive_channel(candidate(author="British Pathé")))
        self.assertFalse(clips.archive_channel(candidate(author="Pathetic Reviews")))


class AutoStartTest(unittest.TestCase):
    def run_with(self, cuts, length=90.0):
        def command(args, timeout):
            if "--download-sections" in args:
                Path(args[args.index("--output") + 1]).write_bytes(b"x")
                return SimpleNamespace(stdout="", stderr="")
            if args[0] == "ffprobe":
                return SimpleNamespace(stdout=json.dumps({"streams": [{"width": 640, "height": 360,
                                                                       "duration": length}]}))
            if "select=" in " ".join(args) or any("select=" in a for a in args):
                return SimpleNamespace(stderr="".join(f"[Parsed_showinfo_2] n:1 pts_time:{t} \n" for t in cuts))
            return SimpleNamespace(stderr="")
        return command

    def test_picks_a_clean_shot_inside_the_sample_and_caches_it(self):
        with TemporaryDirectory() as folder, mock.patch.object(clips, "FOOTAGE_CACHE", Path(folder)):
            with mock.patch.object(clips, "command", self.run_with([3.0, 5.0, 14.0])):
                self.assertEqual(clips.auto_start(candidate(duration=600), 4), 15 + 5.2)
            with mock.patch.object(clips, "command", side_effect=AssertionError("cached")):
                self.assertEqual(clips.auto_start(candidate(duration=600), 4), 20.2)

    def test_falls_back_to_the_fixed_rule_when_sampling_fails(self):
        def broken(args, timeout):
            raise clips.ClipError("yt-dlp could not process clip")
        with TemporaryDirectory() as folder, mock.patch.object(clips, "FOOTAGE_CACHE", Path(folder)), \
                mock.patch.object(clips, "command", broken):
            self.assertEqual(clips.auto_start(candidate(duration=100), 4), 10.0)


if __name__ == "__main__":
    unittest.main()
