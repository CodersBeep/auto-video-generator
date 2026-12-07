import struct
import unittest
from unittest import mock

import gemini_tts
import magpie_tts
import narration


class MagpieTest(unittest.TestCase):
    def test_settings_accept_magpie_engine(self):
        self.assertEqual("magpie", narration.settings({"NARRATION_ENGINE": "Magpie"})["NARRATION_ENGINE"])
        self.assertEqual("gemini", narration.settings({"NARRATION_ENGINE": "nope"})["NARRATION_ENGINE"])

    def test_key_prefers_an_nvidia_key(self):
        with mock.patch.object(magpie_tts.gemini_tts, "ROOT", magpie_tts.gemini_tts.ROOT / "no-such-dir"):
            self.assertEqual("nvapi-x", magpie_tts.api_key({"SCRIPT_GENERATION_API_KEY": "nvapi-x"}))
            self.assertEqual("nvapi-y", magpie_tts.api_key({"NVIDIA_API_KEY": "nvapi-y", "SCRIPT_GENERATION_API_KEY": "sk-1"}))
            self.assertEqual("", magpie_tts.api_key({"SCRIPT_GENERATION_API_KEY": "sk-ant-1"}))

    def test_request_resamples_to_the_take_rate_and_retries(self):
        second = struct.pack("<h", 1000) * magpie_tts.SOURCE_RATE  # one second of audio
        calls = []

        def synthesize(text):
            calls.append(text)
            if len(calls) == 1:
                raise RuntimeError("UNAVAILABLE")
            return second
        pcm = magpie_tts.request_pcm("m", "v", "ignored style", "Hello there.", "nvapi-k", synthesize=synthesize)
        self.assertEqual(2, len(calls))
        self.assertAlmostEqual(gemini_tts.RATE * 2, len(pcm), delta=gemini_tts.RATE * 0.02)

    def test_request_refuses_long_takes_and_hides_the_key(self):
        with self.assertRaises(magpie_tts.MagpieError):
            magpie_tts.request_pcm("m", "v", "", "x" * (magpie_tts.MAX_CHARS + 1), "nvapi-k", synthesize=lambda t: b"")

        def fail(text):
            raise RuntimeError("denied for nvapi-secret")
        with self.assertRaises(magpie_tts.MagpieError) as caught:
            magpie_tts.request_pcm("m", "v", "", "Hi.", "nvapi-secret", synthesize=fail)
        self.assertNotIn("nvapi-secret", str(caught.exception))

    def test_takes_cache_under_magpie_and_stay_short(self):
        pace = magpie_tts.pace_for(narration.settings({}))
        self.assertEqual((magpie_tts.MODEL, magpie_tts.VOICE, ""), (pace["NARRATION_GEMINI_MODEL"],
                         pace["NARRATION_GEMINI_VOICE"], pace["NARRATION_STYLE"]))
        self.assertLessEqual(pace["NARRATION_GEMINI_CHUNK_WORDS"], magpie_tts.MAGPIE_CHUNK_WORDS)

    def test_narrate_items_passes_the_nvidia_key(self):
        with mock.patch.object(magpie_tts.gemini_tts, "narrate_items", return_value={}) as narrate, \
                mock.patch.object(magpie_tts, "api_key", return_value="nvapi-z"):
            magpie_tts.narrate_items([(0, "Hi.")], "/tmp/w", "ffmpeg", narration.settings({}))
        self.assertEqual("nvapi-z", narrate.call_args.kwargs["key"])
        self.assertEqual(magpie_tts.VOICE, narrate.call_args.args[3]["NARRATION_GEMINI_VOICE"])


if __name__ == "__main__":
    unittest.main()
