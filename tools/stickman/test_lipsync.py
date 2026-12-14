"""The host's mouth comes from the recorded voice (plan Part 1a): Rhubarb's shapes where it runs, loudness always."""
import json
import math
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import lipsync
import narration


def speech(path, rate=16000):
    """Two 0.4 s bursts with a 0.3 s gap, as a mono 16-bit WAV."""
    burst = [int(9000 * math.sin(2 * math.pi * 180 * i / rate)) for i in range(int(.4 * rate))]
    narration.write_pcm(path, burst + [0] * int(.3 * rate) + burst, rate)


class LevelsTest(unittest.TestCase):
    def test_loudness_is_one_value_a_frame_and_drops_in_the_gap(self):
        with tempfile.TemporaryDirectory() as folder:
            voice = Path(folder) / "voice-0.wav"
            speech(voice)
            samples, rate = narration.read_pcm(voice)
            values = lipsync.levels(samples, rate)
        self.assertEqual(len(values), math.ceil(1.1 * 24))
        self.assertGreater(min(values[1:8]), .8)
        self.assertLess(max(values[11:16]), .05)
        self.assertTrue(all(0 <= v <= 1 for v in values))

    def test_silence_is_all_zero(self):
        self.assertEqual(lipsync.levels([0] * 24000, 24000), [0.0] * 24)


class CuesTest(unittest.TestCase):
    def test_rhubarb_json_becomes_shape_cues_without_repeats(self):
        data = {"mouthCues": [{"start": 0, "end": .1, "value": "X"}, {"start": .1, "end": .2, "value": "B"},
                              {"start": .2, "end": .3, "value": "B"}, {"start": .3, "end": .4, "value": "Q"},
                              {"start": .4, "end": .5, "value": "D"}]}
        self.assertEqual(lipsync.parse_cues(data), [[0.0, "X"], [0.1, "B"], [0.4, "D"]])


class SyncTest(unittest.TestCase):
    def test_without_rhubarb_the_host_gets_loudness_and_pictures_get_nothing(self):
        with tempfile.TemporaryDirectory() as folder:
            voice = Path(folder) / "voice-0.wav"
            speech(voice)
            scenes = [{"id": "host", "host": {"framing": "medium"}, "narration": "Hello there"},
                      {"id": "photo", "narration": "A picture"}]
            done = lipsync.sync_hosts(scenes, [voice, voice], rhubarb=False)
        self.assertEqual(done, ["host: mouth from loudness"])
        self.assertEqual(scenes[0]["host"]["level"]["rate"], 24)
        self.assertNotIn("mouth", scenes[0]["host"])
        self.assertNotIn("host", scenes[1])

    def test_rhubarb_cues_are_kept_and_reused_while_the_voice_is_the_same(self):
        output = json.dumps({"mouthCues": [{"start": 0, "end": .2, "value": "X"}, {"start": .2, "end": .5, "value": "C"}]})
        with tempfile.TemporaryDirectory() as folder:
            voice = Path(folder) / "voice-0.wav"
            speech(voice)
            scenes = [{"id": "host", "host": {}, "narration": "Hello there"}]
            ran = mock.Mock(return_value=mock.Mock(stdout=output))
            with mock.patch.object(lipsync.subprocess, "run", ran):
                lipsync.sync_hosts(scenes, [voice], rhubarb="rhubarb")
                lipsync.sync_hosts(scenes, [voice], rhubarb="rhubarb")
            self.assertEqual(ran.call_count, 1)
            command = ran.call_args[0][0]
            self.assertIn("-d", command)
            self.assertEqual(scenes[0]["host"]["mouth"], [[0.0, "X"], [0.2, "C"]])
            self.assertFalse(voice.with_suffix(".dialog.txt").exists())
            speech(voice, rate=22050)  # a new take of the line
            with mock.patch.object(lipsync.subprocess, "run", ran):
                lipsync.sync_hosts(scenes, [voice], rhubarb="rhubarb")
            self.assertEqual(ran.call_count, 2)

    def test_a_failed_rhubarb_leaves_the_loudness_mouth(self):
        with tempfile.TemporaryDirectory() as folder:
            voice = Path(folder) / "voice-0.wav"
            speech(voice)
            scenes = [{"id": "host", "host": {}, "narration": "Hello"}]
            with mock.patch.object(lipsync.subprocess, "run", side_effect=OSError("no")):
                done = lipsync.sync_hosts(scenes, [voice], rhubarb="rhubarb")
        self.assertEqual(done, ["host: mouth from loudness"])
        self.assertNotIn("mouth", scenes[0]["host"])


if __name__ == "__main__":
    unittest.main()
