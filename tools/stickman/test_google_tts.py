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
import narration

def http_error(code, message):
    return urllib.error.HTTPError("https://example.test", code, message, {}, io.BytesIO(message.encode()))


class GoogleTTSTest(unittest.TestCase):
    @staticmethod
    def cloud_headers():
        return {"Authorization": "Bearer mock-token", "X-Goog-User-Project": "mock-project"}

    def test_cloud_request_matches_the_everest_voice_and_delivery(self):
        sent = []
        expected_pcm = b"\x01\x00" * 24000
        buffer = io.BytesIO()
        with wave.open(buffer, "wb") as audio:
            audio.setparams((1, 2, 24000, 0, "NONE", "not compressed"))
            audio.writeframes(expected_pcm)

        def opener(request, timeout):
            sent.append((request.full_url, request.headers, json.loads(request.data)))
            return io.BytesIO(json.dumps({"audioContent": base64.b64encode(buffer.getvalue()).decode()}).encode())

        pcm = google_tts.request_pcm("Hello.", opener=opener, auth_headers=self.cloud_headers)
        endpoint, headers, body = sent[0]
        self.assertEqual("https://texttospeech.googleapis.com/v1/text:synthesize", endpoint)
        self.assertEqual("Bearer mock-token", headers["Authorization"])
        self.assertEqual("mock-project", headers["X-goog-user-project"])
        self.assertEqual("Hello.", body["input"]["text"])
        self.assertIn("documentary, unhurried and intimate", body["input"]["prompt"])
        self.assertIn("gentle Indian English accent", body["input"]["prompt"])
        self.assertEqual({"languageCode": "en-IN", "name": "Orus", "modelName": "gemini-3.1-flash-tts-preview"},
                         body["voice"])
        self.assertEqual(expected_pcm, pcm)

    def test_retries_server_errors(self):
        calls = []

        def opener(request, timeout):
            calls.append(1)
            raise http_error(503, "busy")
        with self.assertRaises(google_tts.GoogleTTSError):
            google_tts.request_pcm("Hi.", opener=opener, sleep=lambda seconds: None, auth_headers=self.cloud_headers)
        self.assertEqual(3, len(calls))

    def test_waits_once_on_quota(self):
        sleeps = []

        def limited(request, timeout):
            raise http_error(429, "RESOURCE_EXHAUSTED")
        with self.assertRaises(google_tts.GoogleTTSQuotaError):
            google_tts.request_pcm("Hi.", opener=limited, sleep=sleeps.append, auth_headers=self.cloud_headers)
        self.assertEqual([60], sleeps)

    def test_batches_respect_the_utf8_limit(self):
        items = [(1, "é" * 3500), (2, "é" * 3500)]
        self.assertEqual([[items[0]], [items[1]]], google_tts.chunk_items(items, 280))
        text = " ".join(["नमस्ते"] * 900)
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
            args = ("Hello.", "ffmpeg", folder)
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
            arguments = ["google_tts.py", "--file", str(script), "--output", str(output)]
            with (mock.patch.object(sys, "argv", arguments),
                  mock.patch.object(google_tts, "request_pcm", return_value=b"\x01\x00" * google_tts.SAMPLE_RATE) as request):
                google_tts.main()
            self.assertGreater(output.stat().st_size, 0)
            self.assertEqual("Hello.", request.call_args.args[0])

    def test_rejected_batch_retries_each_line_with_original_wording(self):
        items = [(1, "First."), (2, "Second.")]
        with TemporaryDirectory() as folder:
            wav = Path(folder) / "voice.wav"
            with (mock.patch.object(google_tts, "take_for", side_effect=[
                      google_tts.NarrationBlocked("Rejected together"),
                      (wav, [[0.1, 0.4, "First."]]),
                      (wav, [[0.1, 0.4, "Second."]]),
                  ]) as takes,
                  mock.patch.object(google_tts.align, "silences", return_value=[]),
                  mock.patch.object(google_tts, "squeeze_audio", side_effect=lambda _ffmpeg, _path, words, *_: words),
                  mock.patch.object(google_tts.narration, "slice_audio")):
                clips = google_tts.narrate_items(items, folder, "ffmpeg", narration.settings({}), probe=lambda *_: 1)
        self.assertEqual(["First.\n\nSecond.", "First.", "Second."], [call.args[0] for call in takes.call_args_list])
        self.assertEqual(["First.", "Second."], [words[0][2] for _, words in clips.values()])


if __name__ == "__main__":
    unittest.main()
