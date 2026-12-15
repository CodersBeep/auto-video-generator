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

    def voice(self, myth=False, **environ):
        with mock.patch.object(google_tts.repo_paths, "ENV_FILE", Path("/nonexistent/.env")):
            return google_tts.voice_and_style(myth, environ)

    def test_untouched_env_keeps_orus_and_the_storyteller_prompt(self):
        self.assertEqual(("Orus", google_tts.MYTH_STYLE), self.voice())
        self.assertEqual(("Orus", google_tts.MYTH_STYLE), self.voice(myth=True))

    def test_voice_from_env_gets_the_documentary_style(self):
        voice, style = self.voice(GOOGLE_TTS_VOICE="Sulafat")
        self.assertEqual("Sulafat", voice)
        self.assertEqual(google_tts.DOCUMENTARY_STYLE, style)
        self.assertIn("female Indian documentary narrator", style)

    def test_style_from_env_wins_for_documentaries_but_myths_keep_theirs(self):
        env = {"GOOGLE_TTS_VOICE": "Sulafat", "GOOGLE_TTS_STYLE": "Read calmly:"}
        self.assertEqual(("Sulafat", "Read calmly:"), self.voice(**env))
        self.assertEqual(("Sulafat", google_tts.MYTH_STYLE), self.voice(myth=True, **env))

    def test_old_cloud_voice_names_become_gemini_names(self):
        self.assertEqual("Despina", self.voice(GOOGLE_TTS_VOICE="en-IN-Chirp3-HD-Despina")[0])

    def test_env_file_is_read(self):
        with TemporaryDirectory() as folder:
            env = Path(folder) / ".env"
            env.write_text('GOOGLE_TTS_VOICE="Sulafat"\nGOOGLE_TTS_STYLE=Speak slowly:\n', encoding="utf-8")
            with mock.patch.object(google_tts.repo_paths, "ENV_FILE", env):
                self.assertEqual(("Sulafat", "Speak slowly:"), google_tts.voice_and_style(environ={}))

    def test_request_carries_the_chosen_voice_and_style(self):
        body = google_tts.request_body("Hello.", "Sulafat", google_tts.DOCUMENTARY_STYLE)
        self.assertEqual("Sulafat", body["voice"]["name"])
        self.assertEqual(google_tts.DOCUMENTARY_STYLE, body["input"]["prompt"])

    def test_voice_and_style_are_part_of_the_cache_key(self):
        with (TemporaryDirectory() as folder,
              mock.patch.object(google_tts, "CACHE", Path(folder) / "cache"),
              mock.patch.object(google_tts.align, "silences", return_value=[]),
              mock.patch.object(google_tts.subprocess, "run")):
            requester = mock.Mock(return_value=b"sample")
            aligner = mock.Mock(return_value=[[0.1, 0.4, "Hello."]])
            args = ("Hello.", "ffmpeg", folder)
            google_tts.take_for(*args, "orus", aligner, requester)
            google_tts.take_for(*args, "sulafat", aligner, requester, voice="Sulafat", style=google_tts.DOCUMENTARY_STYLE)
            google_tts.take_for(*args, "again", aligner, requester, voice="Sulafat", style=google_tts.DOCUMENTARY_STYLE)
            google_tts.take_for(*args, "styled", aligner, requester, voice="Sulafat", style="Read calmly:")
        self.assertEqual(3, requester.call_count)

    def test_synthesize_sends_the_voice_to_the_provider(self):
        with mock.patch.object(google_tts, "request_pcm", return_value=b"pcm") as request:
            google_tts.synthesize("Hello.", voice="Sulafat", style="Read calmly:")
        self.assertEqual({"voice": "Sulafat", "style": "Read calmly:", "rate": None}, request.call_args.kwargs)

    def test_the_speaking_rate_from_env_reaches_the_request_and_the_cache_key(self):
        self.assertEqual(0.95, google_tts.speaking_rate({"GOOGLE_TTS_RATE": "0.95"}))
        self.assertIsNone(google_tts.speaking_rate({"GOOGLE_TTS_RATE": "1.0"}))
        self.assertIsNone(google_tts.speaking_rate({"GOOGLE_TTS_RATE": "fast"}))
        with mock.patch.object(google_tts.repo_paths, "ENV_FILE", Path("/nonexistent/.env")):
            self.assertIsNone(google_tts.speaking_rate({}))
        self.assertEqual(0.95, google_tts.request_body("Hi.", rate=0.95)["audioConfig"]["speakingRate"])
        self.assertNotIn("speakingRate", google_tts.request_body("Hi.")["audioConfig"])
        same = google_tts.cache_key("m", "v", "s", "t")
        self.assertEqual(same, google_tts.cache_key("m", "v", "s", "t", None))
        self.assertNotEqual(same, google_tts.cache_key("m", "v", "s", "t", 0.95))

    def test_pauses_inside_a_line_over_the_limit_are_cut_to_the_set_length(self):
        pace = narration.settings({})
        self.assertEqual((.6, .45), (pace["NARRATION_PAUSE_LIMIT"], pace["NARRATION_PAUSE_TO"]))
        words = [[0.0, 1.0, "One."], [1.55, 2.0, "two"], [2.8, 3.5, "three."], [4.6, 5.0, "Next."]]
        quiet = [(1.0, 1.55), (2.0, 2.8), (3.5, 4.6)]  # 0.55 s and 0.8 s inside the line, 1.1 s before the next line
        keep, moved = google_tts.squeeze(words, quiet, [3], .3, pace["NARRATION_PAUSE_LIMIT"],
                                         pace["NARRATION_PAUSE_TO"])
        lengths = {round(b - a, 3) for a, b in zip([w[1] for w in moved], [w[0] for w in moved[1:]])}
        self.assertEqual({.55, .45, .3}, lengths)  # 0.55 left alone, 0.8 cut to 0.45, the line start to its own limit
        self.assertEqual(3, len(keep))

    def test_documentary_pauses_follow_the_punctuation(self):
        words = [[0.0, 1.0, "end."], [1.8, 2.0, "next,"], [2.6, 3.0, "word"]]
        _, moved = google_tts.squeeze(words, [(1.0, 1.8), (2.0, 2.6)], [], .3, .6, .45, None, (.34, .18))
        self.assertAlmostEqual(.34, moved[1][0] - moved[0][1], places=2)
        self.assertAlmostEqual(.18, moved[2][0] - moved[1][1], places=2)

    def test_a_pause_at_the_limit_is_left_alone(self):
        words = [[0.0, 1.0, "One,"], [1.6, 2.0, "two."]]
        keep, moved = google_tts.squeeze(words, [(1.0, 1.6)], [], .3, .6, .45)
        self.assertEqual([(0.0, None)], keep)
        self.assertEqual(words, moved)

    def test_narrate_items_uses_the_env_voice_unless_myth(self):
        items = [(1, "First.")]
        seen = []

        def take(text, *args, voice, style, rate):
            seen.append((voice, style, rate))
            return Path("voice.wav"), [[0.1, 0.4, "First."]]

        env = {"GOOGLE_TTS_VOICE": "Sulafat", "GOOGLE_TTS_RATE": "0.95"}
        with (TemporaryDirectory() as folder,
              mock.patch.object(google_tts.repo_paths, "ENV_FILE", Path("/nonexistent/.env")),
              mock.patch.dict(google_tts.os.environ, env),
              mock.patch.object(google_tts, "take_for", side_effect=take),
              mock.patch.object(google_tts.align, "silences", return_value=[]),
              mock.patch.object(google_tts, "squeeze_audio", side_effect=lambda _ffmpeg, _path, words, *_: words),
              mock.patch.object(google_tts.narration, "slice_audio")):
            google_tts.narrate_items(items, folder, "ffmpeg", narration.settings({}), probe=lambda *_: 1)
            google_tts.narrate_items(items, folder, "ffmpeg", narration.settings({}), probe=lambda *_: 1, myth=True)
        self.assertEqual([("Sulafat", google_tts.DOCUMENTARY_STYLE, 0.95), ("Sulafat", google_tts.MYTH_STYLE, None)], seen)


if __name__ == "__main__":
    unittest.main()
