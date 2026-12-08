import base64
import io
import json
import struct
import unittest
import urllib.error
from unittest import mock

import gemini_tts
import narration
import sarvam_tts


def wav_bytes(seconds=1.0, rate=22050):
    frames = struct.pack("<h", 1000) * int(rate * seconds)
    header = (b"RIFF" + struct.pack("<I", 36 + len(frames)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, rate,
              rate * 2, 2, 16) + b"data" + struct.pack("<I", len(frames)))
    return header + frames


class Reply(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def http_error(code, body):
    return urllib.error.HTTPError(sarvam_tts.ENDPOINT, code, "x", {}, io.BytesIO(body.encode()))


class SarvamTest(unittest.TestCase):
    def setUp(self):
        patcher = mock.patch.object(gemini_tts, "ROOT", gemini_tts.ROOT / "no-such-dir")
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_settings_accept_sarvam_engine(self):
        self.assertEqual("sarvam", narration.settings({"NARRATION_ENGINE": "Sarvam"})["NARRATION_ENGINE"])

    def test_key_and_voice_come_from_the_environment(self):
        self.assertEqual("sk_1", sarvam_tts.api_key({"SARVAM_API_KEY": "'sk_1'"}))
        self.assertEqual("", sarvam_tts.api_key({}))
        self.assertEqual((sarvam_tts.MODEL, sarvam_tts.SPEAKER), sarvam_tts.voice({}))
        self.assertEqual(("bulbul:v3", "ratan"), sarvam_tts.voice({"SARVAM_MODEL": "bulbul:v3", "SARVAM_SPEAKER": "Ratan"}))

    def test_request_sends_indian_english_and_returns_take_rate_pcm(self):
        sent = []

        def opener(request, timeout):
            sent.append((request.headers, json.loads(request.data)))
            return Reply(json.dumps({"audios": [base64.b64encode(wav_bytes()).decode()]}).encode())
        pcm = sarvam_tts.request_pcm("bulbul:v4-flash", "shubh_en_narration", "style", "Hello.", "sk_k", opener=opener)
        headers, body = sent[0]
        self.assertEqual("sk_k", headers["Api-subscription-key"])
        self.assertEqual(("en-IN", "shubh_en_narration", "Hello."), (body["language_code"], body["speaker"], body["text"]))
        self.assertAlmostEqual(gemini_tts.RATE * 2, len(pcm), delta=gemini_tts.RATE * 0.02)

    def test_retries_server_errors_and_hides_the_key(self):
        calls = []

        def opener(request, timeout):
            calls.append(1)
            raise http_error(500, "boom sk_secret")
        with self.assertRaises(sarvam_tts.SarvamError) as caught:
            sarvam_tts.request_pcm("m", "v", "", "Hi.", "sk_secret", opener=opener, sleep=lambda s: None)
        self.assertEqual(3, len(calls))
        self.assertNotIn("sk_secret", str(caught.exception))

    def test_spent_credits_and_bad_requests_stop_at_once(self):
        def spent(request, timeout):
            raise http_error(402, "insufficient_quota_error")
        with self.assertRaises(gemini_tts.QuotaError):
            sarvam_tts.request_pcm("m", "v", "", "Hi.", "k", opener=spent, sleep=lambda s: None)
        with self.assertRaises(sarvam_tts.SarvamError):
            sarvam_tts.request_pcm("m", "v", "", "x" * (sarvam_tts.MAX_CHARS + 1), "k")
        with self.assertRaises(sarvam_tts.SarvamError):
            sarvam_tts.request_pcm("m", "v", "", "Hi.", "")

    def test_takes_cache_under_sarvam_and_fit_the_limit(self):
        pace = sarvam_tts.pace_for(narration.settings({}), {})
        self.assertEqual((sarvam_tts.MODEL, sarvam_tts.SPEAKER), (pace["NARRATION_GEMINI_MODEL"],
                         pace["NARRATION_GEMINI_VOICE"]))
        self.assertNotEqual(pace["NARRATION_STYLE"],
                            sarvam_tts.pace_for(narration.settings({}), {"SARVAM_PACE": "0.8"})["NARRATION_STYLE"])
        self.assertLessEqual(pace["NARRATION_GEMINI_CHUNK_WORDS"] * 7, sarvam_tts.MAX_CHARS)

    def test_speed_is_bounded(self):
        self.assertEqual(0.8, sarvam_tts.speed({"SARVAM_PACE": "0.8"}))
        self.assertEqual(sarvam_tts.PACE, sarvam_tts.speed({"SARVAM_PACE": "5"}))
        self.assertEqual(sarvam_tts.PACE, sarvam_tts.speed({"SARVAM_PACE": "fast"}))


if __name__ == "__main__":
    unittest.main()
