import base64
import io
import json
import sys
import urllib.error
import wave
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest import mock

import google_tts

def http_error(code, message):
    return urllib.error.HTTPError("https://example.test", code, message, {}, io.BytesIO(message.encode()))


def wav_bytes():
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as wav:
        wav.setparams((1, 2, google_tts.SAMPLE_RATE, 0, "NONE", "not compressed"))
        wav.writeframes(b"\x01\x00" * google_tts.SAMPLE_RATE)
    return buffer.getvalue()


class GoogleTTSTest(unittest.TestCase):
    def setUp(self):
        patcher = mock.patch.object(google_tts, "ROOT", google_tts.ROOT / "no-such-dir")
        patcher.start()
        self.addCleanup(patcher.stop)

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
            return io.BytesIO(json.dumps({"audioContent": base64.b64encode(wav_bytes()).decode()}).encode())
        pcm = google_tts.request_pcm("en-IN-Chirp3-HD-Orus", "Hello.", "AIzaK", opener=opener, rate=0.9)
        headers, body = sent[0]
        self.assertEqual("AIzaK", headers["X-goog-api-key"])
        self.assertEqual({"languageCode": "en-IN", "name": "en-IN-Chirp3-HD-Orus"}, body["voice"])
        self.assertEqual("Hello.", body["input"]["text"])
        self.assertEqual(0.9, body["audioConfig"]["speakingRate"])
        self.assertAlmostEqual(google_tts.SAMPLE_RATE * 2, len(pcm), delta=google_tts.SAMPLE_RATE * 0.02)

    def test_retries_server_errors_and_hides_the_key(self):
        calls = []

        def opener(request, timeout):
            calls.append(1)
            raise http_error(503, "busy AIzaSecret")
        with self.assertRaises(google_tts.GoogleTTSError) as caught:
            google_tts.request_pcm("v-x-y", "Hi.", "AIzaSecret", opener=opener, sleep=lambda s: None)
        self.assertEqual(3, len(calls))
        self.assertNotIn("AIzaSecret", str(caught.exception))

    def test_quota_bad_requests_and_missing_key_stop_at_once(self):
        def limited(request, timeout):
            raise http_error(429, "RESOURCE_EXHAUSTED")
        with self.assertRaises(google_tts.GoogleTTSQuotaError):
            google_tts.request_pcm("v-x-y", "Hi.", "k", opener=limited, sleep=lambda s: None)
        with self.assertRaises(google_tts.GoogleTTSError):
            google_tts.request_pcm("v-x-y", "x" * (google_tts.MAX_BYTES + 1), "k")
        with self.assertRaises(google_tts.GoogleTTSError):
            google_tts.request_pcm("v-x-y", "Hi.", "")

    def test_batches_respect_the_utf8_limit(self):
        items = [(1, "é" * 1500), (2, "é" * 1500)]
        self.assertEqual([[items[0]], [items[1]]], google_tts.chunk_items(items, 280))
        text = " ".join(["नमस्ते"] * 400)
        parts = list(google_tts.text_parts(text))
        self.assertGreater(len(parts), 1)
        self.assertEqual(text, " ".join(parts))
        self.assertTrue(all(len(part.encode("utf-8")) <= google_tts.MAX_BYTES for part in parts))

    def test_cached_take_skips_the_provider_and_alignment(self):
        with (TemporaryDirectory() as folder,
              mock.patch.object(google_tts, "CACHE", Path(folder) / "cache"),
              mock.patch.object(google_tts.align, "silences", return_value=[])):
            requester = mock.Mock(return_value=b"sample")
            aligner = mock.Mock(return_value=[[0.1, 0.4, "Hello."]])
            args = ("Hello.", google_tts.VOICE, 0.9, "key", "ffmpeg", folder)
            with mock.patch.object(google_tts.subprocess, "run"):
                _, first = google_tts.take_for(*args, "first", aligner, requester)
                _, second = google_tts.take_for(*args, "second", aligner, requester)
            self.assertEqual(first, second)
            requester.assert_called_once()
            aligner.assert_called_once()

    def test_cli_writes_an_mp3_for_the_java_pipeline(self):
        with TemporaryDirectory() as folder:
            script = Path(folder) / "script.txt"
            output = Path(folder) / "narration.mp3"
            script.write_text("Hello.", encoding="utf-8")
            arguments = ["google_tts.py", "--voice", google_tts.VOICE, "--file", str(script), "--output", str(output)]
            with (mock.patch.object(sys, "argv", arguments),
                  mock.patch.object(google_tts, "request_pcm", return_value=b"\x01\x00" * google_tts.SAMPLE_RATE) as request):
                google_tts.main()
            self.assertGreater(output.stat().st_size, 0)
            self.assertEqual("Hello.", request.call_args.args[1])


if __name__ == "__main__":
    unittest.main()
