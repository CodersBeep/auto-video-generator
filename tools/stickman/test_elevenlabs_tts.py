import io
import json
import unittest
import urllib.error

import google_tts


def http_error(code, message):
    return urllib.error.HTTPError("https://example.test", code, message, {}, io.BytesIO(message.encode()))


class Response(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


class ElevenLabsTest(unittest.TestCase):
    def test_engine_is_elevenlabs_only_when_set_and_never_for_myths(self):
        env = {"NARRATION_ENGINE": "elevenlabs"}
        self.assertEqual(google_tts.engine(environ=env), "elevenlabs")
        self.assertEqual(google_tts.engine(myth=True, environ=env), "google")
        self.assertEqual(google_tts.engine(environ={"NARRATION_ENGINE": "google"}), "google")

    def test_settings_default_to_tara_on_v4(self):
        model, voice, key = google_tts.eleven_settings(environ={"ELEVENLABS_API_KEY": "k", "ELEVENLABS_MODEL": "",
                                                                "ELEVENLABS_VOICE_ID": ""})
        self.assertEqual((model, voice, key), ("eleven_v4", "P7vsEyTOpZ6YUTulin8m", "k"))

    def test_request_sends_text_model_and_key_and_returns_pcm(self):
        sent = []

        def opener(request, timeout):
            sent.append(request)
            return Response(b"\x01\x00" * 2000)

        pcm = google_tts.eleven_request_pcm("Hello there.", model="eleven_v4", voice="VOICE", key="KEY",
                                            opener=opener, sleep=lambda s: None)
        self.assertEqual(len(pcm), 4000)
        request = sent[0]
        self.assertIn("/text-to-speech/VOICE?output_format=pcm_24000", request.full_url)
        self.assertEqual(request.headers["Xi-api-key"], "KEY")
        self.assertEqual(json.loads(request.data), {"text": "Hello there.", "model_id": "eleven_v4"})

    def test_out_of_credits_is_a_quota_error_without_retry(self):
        calls = []

        def opener(request, timeout):
            calls.append(1)
            raise http_error(401, '{"detail": {"status": "quota_exceeded"}}')

        with self.assertRaises(google_tts.GoogleTTSQuotaError):
            google_tts.eleven_request_pcm("x", model="m", voice="v", key="k", opener=opener, sleep=lambda s: None)
        self.assertEqual(len(calls), 1)

    def test_missing_key_fails_before_any_request(self):
        with self.assertRaises(google_tts.GoogleTTSError):
            google_tts.eleven_request_pcm("x", model="m", voice="v", key="", opener=None)

    def test_cache_key_differs_from_gemini(self):
        a = google_tts.cache_key("elevenlabs:eleven_v4", "P7vsEyTOpZ6YUTulin8m", "", "text")
        b = google_tts.cache_key("cloud:" + google_tts.MODEL, "Sulafat", "style", "text")
        self.assertNotEqual(a, b)


if __name__ == "__main__":
    unittest.main()
