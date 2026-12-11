import base64
import json
import unittest
from unittest import mock

import gemini_tts
import google_tts
import narration
from test_sarvam_tts import Reply, http_error, wav_bytes


class GoogleTTSTest(unittest.TestCase):
    def setUp(self):
        patcher = mock.patch.object(gemini_tts, "ROOT", gemini_tts.ROOT / "no-such-dir")
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_settings_accept_google_engine(self):
        self.assertEqual("google", narration.settings({"NARRATION_ENGINE": "Google"})["NARRATION_ENGINE"])

    def test_key_voice_and_rate_come_from_the_environment(self):
        self.assertEqual("AIza1", google_tts.api_key({"GOOGLE_TTS_API_KEY": "'AIza1'"}))
        self.assertEqual(google_tts.VOICE, google_tts.voice({}))
        self.assertEqual("en-IN-Chirp3-HD-Charon", google_tts.voice({"GOOGLE_TTS_VOICE": "en-IN-Chirp3-HD-Charon"}))
        self.assertEqual(0.9, google_tts.speed({"GOOGLE_TTS_RATE": "0.9"}))
        self.assertEqual(google_tts.RATE, google_tts.speed({"GOOGLE_TTS_RATE": "fast"}))
        self.assertEqual(google_tts.RATE, google_tts.speed({"GOOGLE_TTS_RATE": "9"}))

    def test_request_sends_the_voice_and_returns_take_rate_pcm(self):
        sent = []

        def opener(request, timeout):
            sent.append((request.headers, json.loads(request.data)))
            return Reply(json.dumps({"audioContent": base64.b64encode(wav_bytes()).decode()}).encode())
        pcm = google_tts.request_pcm("", "en-IN-Chirp3-HD-Orus", "style", "Hello.", "AIzaK", opener=opener, rate=0.9)
        headers, body = sent[0]
        self.assertEqual("AIzaK", headers["X-goog-api-key"])
        self.assertEqual({"languageCode": "en-IN", "name": "en-IN-Chirp3-HD-Orus"}, body["voice"])
        self.assertEqual("Hello.", body["input"]["text"])
        self.assertEqual(0.9, body["audioConfig"]["speakingRate"])
        self.assertAlmostEqual(gemini_tts.RATE * 2, len(pcm), delta=gemini_tts.RATE * 0.02)

    def test_cloud_gemini_sends_model_voice_and_style(self):
        def opener(request, timeout):
            body = json.loads(request.data)
            self.assertEqual({"text": "Hello.", "prompt": "Tell it slowly."}, body["input"])
            self.assertEqual({"languageCode": "en-IN", "name": "Orus",
                              "modelName": "gemini-3.1-flash-tts-preview"}, body["voice"])
            self.assertNotIn("speakingRate", body["audioConfig"])
            return Reply(json.dumps({"audioContent": base64.b64encode(wav_bytes()).decode()}).encode())

        google_tts.request_pcm("cloud:gemini-3.1-flash-tts-preview", "Orus", "Tell it slowly.",
                               "Hello.", "AIzaK", opener=opener)

    def test_retries_server_errors_and_hides_the_key(self):
        calls = []

        def opener(request, timeout):
            calls.append(1)
            raise http_error(503, "busy AIzaSecret")
        with self.assertRaises(google_tts.GoogleTTSError) as caught:
            google_tts.request_pcm("", "v-x-y", "", "Hi.", "AIzaSecret", opener=opener, sleep=lambda s: None)
        self.assertEqual(3, len(calls))
        self.assertNotIn("AIzaSecret", str(caught.exception))

    def test_quota_bad_requests_and_missing_key_stop_at_once(self):
        def limited(request, timeout):
            raise http_error(429, "RESOURCE_EXHAUSTED")
        with self.assertRaises(gemini_tts.QuotaError):
            google_tts.request_pcm("", "v-x-y", "", "Hi.", "k", opener=limited, sleep=lambda s: None)
        with self.assertRaises(google_tts.GoogleTTSError):
            google_tts.request_pcm("", "v-x-y", "", "x" * (google_tts.MAX_BYTES + 1), "k")
        with self.assertRaises(google_tts.GoogleTTSError):
            google_tts.request_pcm("", "v-x-y", "", "Hi.", "")

    def test_takes_cache_under_the_google_voice(self):
        pace = narration.settings({})
        out = google_tts.pace_for(pace, {"GOOGLE_TTS_VOICE": "en-IN-Chirp3-HD-Charon", "GOOGLE_TTS_RATE": "0.9"})
        self.assertEqual("en-IN-Chirp3-HD-Charon", out["NARRATION_GEMINI_VOICE"])
        self.assertIn("0.9", out["NARRATION_STYLE"])
        self.assertLessEqual(out["NARRATION_GEMINI_CHUNK_WORDS"], google_tts.GOOGLE_CHUNK_WORDS)


if __name__ == "__main__":
    unittest.main()
