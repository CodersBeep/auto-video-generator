import base64
import io
import json
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest.mock import patch

import align
import gemini_tts
import narration


def heard(text, step=.4, start=.5, drop=(), swap=None):
    """The recogniser's output for a script: one word per `step` seconds, with some words missing or misheard."""
    out = []
    for i, word in enumerate(text.split()):
        if i in drop:
            continue
        out.append([round(start + i * step, 3), round(start + i * step + .3, 3), (swap or {}).get(i, word)])
    return out


class AlignmentTests(unittest.TestCase):
    TEXT = "Every time there is an eclipse, something is being eaten. And the very first thing was death."

    def test_perfect_recognition_keeps_every_time(self):
        words = align.map_words(self.TEXT.split(), heard(self.TEXT))
        self.assertEqual(len(self.TEXT.split()), len(words))
        self.assertEqual("Every", words[0][2])
        self.assertEqual(.5, words[0][0])
        self.assertEqual(.9, words[1][0])

    def test_missed_and_misheard_words_are_interpolated_between_neighbours(self):
        script = self.TEXT.split()
        words = align.map_words(script, heard(self.TEXT, drop=(3, 4), swap={9: "bean"}))
        self.assertEqual(script, [w[2] for w in words])
        starts = [w[0] for w in words]
        self.assertEqual(sorted(starts), starts)
        self.assertGreaterEqual(words[3][0], words[2][1] - 1e-6)
        self.assertLessEqual(words[4][1], words[5][0] + 1e-6)

    def test_punctuation_and_case_do_not_matter_for_matching(self):
        words = align.map_words(["Hello,", "World!"], [[0, .3, "hello"], [.4, .8, "World"]])
        self.assertEqual([[0, .3, "Hello,"], [.4, .8, "World!"]], words)

    def test_number_read_differently_still_aligns_neighbours(self):
        script = "In 12 years the rivers rise".split()
        words = align.map_words(script, [[0, .2, "In"], [.3, .8, "twelve"], [.9, 1.2, "years"], [1.3, 1.5, "the"],
                                         [1.6, 2, "rivers"], [2.1, 2.4, "rise"]])
        self.assertEqual(6, len(words))
        self.assertGreaterEqual(words[1][0], .2)
        self.assertLessEqual(words[1][1], .9)
        self.assertEqual(.9, words[2][0])

    def test_unrelated_audio_is_rejected(self):
        with self.assertRaises(align.AlignmentError):
            align.map_words(self.TEXT.split(), heard("completely different words were said here instead of it"))
        with self.assertRaises(align.AlignmentError):
            align.map_words(["a"], [])

    def test_aligned_words_split_the_take_by_line(self):
        lines = ["Every time there is an eclipse.", "Something is eaten.", "And then, death."]
        text = "\n\n".join(lines)
        words = align.map_words(text.split(), heard(text))
        counts = [len(line.split()) for line in lines]
        firsts = [sum(counts[:i]) for i in range(3)]
        cuts = narration.cut_times(words, firsts, 9.0)
        self.assertEqual(4, len(cuts))
        for cut, first in zip(cuts[1:3], firsts[1:]):
            self.assertGreater(cut, words[first - 1][1])
            self.assertLess(cut, words[first][0])
        slices = narration.slice_words(words, firsts, cuts)
        self.assertEqual(counts, [len(s) for s in slices])
        self.assertLess(slices[1][0][0], .5)


class ChunkTests(unittest.TestCase):
    def test_whole_lines_are_packed_up_to_the_word_limit(self):
        items = [(i, " ".join(["w"] * n)) for i, n in enumerate([100, 120, 90, 200, 50, 400, 10])]
        chunks = gemini_tts.chunk_items(items, 250)
        self.assertEqual([[0, 1], [2], [3, 4], [5], [6]], [[k for k, _ in c] for c in chunks])

    def test_order_is_kept_and_nothing_is_lost(self):
        items = [(i, "one two three") for i in range(40)]
        flat = [k for chunk in gemini_tts.chunk_items(items, 30) for k, _ in chunk]
        self.assertEqual(list(range(40)), flat)
        self.assertEqual([], gemini_tts.chunk_items([], 30))

    def test_an_eight_minute_video_needs_only_a_few_requests(self):
        lines = [(i, " ".join(["word"] * 28)) for i in range(40)]  # 1120 words, about 8 minutes
        self.assertLessEqual(len(gemini_tts.chunk_items(lines, 380)), 4)


class CacheKeyTests(unittest.TestCase):
    def test_key_depends_on_model_voice_style_and_text(self):
        base = gemini_tts.cache_key("m", "Orus", "style", "text")
        self.assertEqual(base, gemini_tts.cache_key("m", "Orus", "style", "text"))
        for other in (("m2", "Orus", "style", "text"), ("m", "Charon", "style", "text"),
                      ("m", "Orus", "style2", "text"), ("m", "Orus", "style", "text2")):
            self.assertNotEqual(base, gemini_tts.cache_key(*other))

    def test_fields_cannot_run_together(self):
        self.assertNotEqual(gemini_tts.cache_key("m", "ab", "c", "t"), gemini_tts.cache_key("m", "a", "bc", "t"))


class SqueezeTests(unittest.TestCase):
    def test_long_silences_shrink_and_later_words_move_up(self):
        words = [[0, .5, "a"], [.6, 1.0, "b"], [3.0, 3.4, "c"], [3.5, 4.0, "d"]]
        keep, shifted = gemini_tts.squeeze(words, [(1.0, 3.0)], [], .3, 1.0)
        self.assertEqual([[0, .5, "a"], [.6, 1.0, "b"], [2.0, 2.4, "c"], [2.5, 3.0, "d"]], shifted)
        self.assertEqual([(0.0, 1.5), (2.5, None)], keep)

    def test_a_line_start_silence_gets_its_own_limit(self):
        words = [[0, .5, "a"], [2.0, 2.5, "b"], [3.0, 3.5, "c"]]
        keep, shifted = gemini_tts.squeeze(words, [(.5, 2.0)], [1], .3, 2.0)
        self.assertEqual([[0, .5, "a"], [.8, 1.3, "b"], [1.8, 2.3, "c"]], shifted)
        self.assertEqual([(0.0, .65), (1.85, None)], keep)

    def test_short_silences_are_untouched(self):
        words = [[0, .5, "a"], [.9, 1.2, "b"]]
        keep, shifted = gemini_tts.squeeze(words, [(.5, .9)], [], .3, 1.8)
        self.assertEqual([(0.0, None)], keep)
        self.assertEqual(words, shifted)

    def test_a_word_inside_a_removed_stretch_lands_at_its_start(self):
        words = [[0, .5, "a"], [2.0, 2.2, "b"], [4.0, 4.5, "c"]]
        _, shifted = gemini_tts.squeeze(words, [(1.0, 3.0)], [], .3, 1.0)
        self.assertEqual(1.5, shifted[1][0])


class CutTests(unittest.TestCase):
    def test_a_cut_moves_to_the_middle_of_the_nearest_real_silence(self):
        cuts = gemini_tts.refine_cuts([0, 4.0, 9.0, 12.0], [(4.4, 5.0), (8.9, 9.1), (11.9, 12.0)])
        self.assertEqual([0, 4.7, 9.0, 12.0], cuts)

    def test_a_cut_with_no_silence_in_reach_stays(self):
        self.assertEqual([0, 4.0, 9.0], gemini_tts.refine_cuts([0, 4.0, 9.0], [(7.0, 7.5)]))


class SnapTests(unittest.TestCase):
    def test_words_that_run_into_a_pause_are_pulled_out_of_it(self):
        words = [[0, 1.0, "a"], [1.15, 2.6, "b"], [2.6, 3.0, "c"]]
        snapped = align.snap_words(words, [(1.2, 2.2)])
        self.assertEqual([[0, 1.0, "a"], [2.2, 2.6, "b"], [2.6, 3.0, "c"]], snapped)

    def test_a_word_ending_inside_a_pause_ends_where_the_pause_starts(self):
        words = [[0, 1.6, "a"], [2.4, 3.0, "b"]]
        self.assertEqual([[0, 1.2, "a"], [2.4, 3.0, "b"]], align.snap_words(words, [(1.2, 2.2)]))


class RequestTests(unittest.TestCase):
    KEY = "AIzaSyFAKEFAKEFAKEFAKEFAKEFAKE12345678"

    def error(self, code, body="{}", headers=None):
        return urllib.error.HTTPError("https://x/?key=" + self.KEY, code, "err", headers or {}, io.BytesIO(body.encode()))

    @staticmethod
    def audio(data=b"\x01\x02\x03\x04"):
        return {"candidates": [{"content": {"parts": [{"inlineData": {"data": base64.b64encode(data).decode()}}]}}]}

    def run_request(self, effects):
        calls, sleeps = [], []

        def opener(request, timeout=0):
            calls.append(request)
            effect = effects[min(len(calls), len(effects)) - 1]
            if isinstance(effect, Exception):
                raise effect
            return io.BytesIO(json.dumps(effect).encode())

        with patch.object(gemini_tts, "_pace"):
            try:
                result = gemini_tts.request_pcm("m", "Orus", "style", "hello", self.KEY, sleep=sleeps.append,
                                                opener=opener)
            except Exception as error:
                return error, calls, sleeps
        return result, calls, sleeps

    def test_request_shape_and_key_in_header_only(self):
        pcm, calls, _ = self.run_request([self.audio()])
        self.assertEqual(b"\x01\x02\x03\x04", pcm)
        request = calls[0]
        self.assertNotIn(self.KEY, request.full_url)
        self.assertEqual(self.KEY, request.get_header("X-goog-api-key"))
        body = json.loads(request.data)
        self.assertEqual("style\n\nhello", body["contents"][0]["parts"][0]["text"])
        voice = body["generationConfig"]["speechConfig"]["voiceConfig"]["prebuiltVoiceConfig"]["voiceName"]
        self.assertEqual("Orus", voice)
        self.assertEqual(["AUDIO"], body["generationConfig"]["responseModalities"])

    def test_quota_waits_once_then_fails_clearly_without_the_key(self):
        quota = self.error(429, '{"error": {"message": "quota ' + self.KEY + '", "details": [{"retryDelay": "12s"}]}}')
        error, calls, sleeps = self.run_request([quota, self.error(429, "{}")])
        self.assertIsInstance(error, gemini_tts.QuotaError)
        self.assertIn("free quota reached", str(error))
        self.assertNotIn(self.KEY, str(error))
        self.assertEqual([12.0], sleeps)
        self.assertEqual(2, len(calls))

    def test_quota_that_clears_after_the_wait_succeeds(self):
        pcm, calls, sleeps = self.run_request([self.error(429, "{}", {"Retry-After": "7"}), self.audio()])
        self.assertEqual(b"\x01\x02\x03\x04", pcm)
        self.assertEqual([7.0], sleeps)

    def test_a_retry_delay_over_a_minute_fails_at_once(self):
        error, calls, sleeps = self.run_request([self.error(429, '{"retryDelay": "300s"}')])
        self.assertIsInstance(error, gemini_tts.QuotaError)
        self.assertEqual([], sleeps)
        self.assertEqual(1, len(calls))

    def test_key_never_appears_in_other_errors(self):
        error, _, _ = self.run_request([self.error(400, "bad key " + self.KEY)])
        self.assertIsInstance(error, gemini_tts.GeminiError)
        self.assertNotIn(self.KEY, str(error))
        error, _, _ = self.run_request([urllib.error.URLError("failed for " + self.KEY)] * 3)
        self.assertIsInstance(error, gemini_tts.GeminiError)
        self.assertNotIn(self.KEY, str(error))
        self.assertNotIn(self.KEY, repr(error))

    def test_missing_key_is_a_clear_error(self):
        with self.assertRaises(gemini_tts.GeminiError):
            gemini_tts.request_pcm("m", "Orus", "s", "t", "")

    def test_scrub_removes_the_key_and_key_shaped_text(self):
        self.assertEqual("a *** b", gemini_tts.scrub("a secret b", "secret"))
        self.assertNotIn("AIza", gemini_tts.scrub("x " + self.KEY, ""))

    def test_api_key_from_environment_or_env_file(self):
        self.assertEqual("abc", gemini_tts.api_key({"GEMINI_API_KEY": " abc "}))
        with tempfile.TemporaryDirectory() as folder, patch.object(gemini_tts, "ROOT", Path(folder)):
            (Path(folder) / ".env").write_text('OTHER=1\nGEMINI_API_KEY="fromfile"\n')
            self.assertEqual("fromfile", gemini_tts.api_key({}))
            self.assertEqual("abc", gemini_tts.api_key({"GEMINI_API_KEY": "abc"}))


class NarrateItemsTests(unittest.TestCase):
    @staticmethod
    def refuse(*args, **kwargs):
        raise gemini_tts.QuotaError("Gemini free quota reached; rerun later - cached takes are kept")

    def run_narrate(self, fallback=""):
        pace = {**narration.settings({}), "NARRATION_FALLBACK": fallback}
        with tempfile.TemporaryDirectory() as folder, patch.object(gemini_tts, "CACHE", Path(folder) / "tts"), \
                patch.object(gemini_tts, "api_key", return_value="K"), patch.object(gemini_tts.quality, "warn"):
            return gemini_tts.narrate_items([(0, "Hello there.")], folder, "ffmpeg", pace, requester=self.refuse)

    def test_failure_without_fallback_raises_a_clean_error(self):
        with self.assertRaises(gemini_tts.QuotaError):
            self.run_narrate()

    def test_failure_with_edge_fallback_leaves_the_lines_to_edge(self):
        self.assertEqual({}, self.run_narrate("edge"))

    def test_safety_reply_raises_safety_blocked_without_retrying(self):
        for reply in ({"candidates": [{"finishReason": "SAFETY"}]},
                      {"candidates": [{"finishReason": "PROHIBITED_CONTENT"}]},
                      {"promptFeedback": {"blockReason": "PROHIBITED_CONTENT"}}):
            error, calls, sleeps = RequestTests.run_request(RequestTests(), [reply])
            self.assertIsInstance(error, gemini_tts.SafetyBlocked)
            self.assertIsInstance(error, gemini_tts.GeminiError)
            self.assertEqual(1, len(calls))
            self.assertEqual([], sleeps)


class SafetyBlockTests(unittest.TestCase):
    LINES = [(0, "Calm opening line here."), (1, "The boy fell like a stone."), (2, "Birds sang over the hills."),
             (3, "A river ran through the valley.")]

    def run_items(self, items, bad, rewrites=None, fallback="", rewriter_calls=None, limit=None):
        pace = {**narration.settings({}), "NARRATION_FALLBACK": fallback}
        requests, spoken = [], {}

        def requester(model, voice, style, text, key, interval=0):
            requests.append(text)
            if any(word in text for word in bad):
                raise gemini_tts.SafetyBlocked("blocked")
            return b"\x01\x02" * 10

        def rewriter(text):
            if rewriter_calls is not None:
                rewriter_calls.append(text)
            return (rewrites or {}).get(text, text + " gently")

        def aligner(text, wav):
            return [[i * .3, i * .3 + .2, w] for i, w in enumerate(text.split())]

        def finish(text, path, words):
            spoken[path.name] = text

        softened = {}
        patches = [patch.object(gemini_tts, "api_key", return_value="K"), patch.object(gemini_tts.quality, "warn"),
                   patch.object(gemini_tts.subprocess, "run"), patch.object(gemini_tts.align, "silences", return_value=[]),
                   patch.object(gemini_tts, "squeeze_audio", side_effect=lambda f, s, words, *a: words),
                   patch.object(gemini_tts.narration, "slice_audio")]
        if limit is not None:
            patches.append(patch.object(gemini_tts, "BLOCK_REQUESTS", limit))
        with tempfile.TemporaryDirectory() as folder, patch.object(gemini_tts, "CACHE", Path(folder) / "tts"):
            from contextlib import ExitStack
            with ExitStack() as stack:
                for p in patches:
                    stack.enter_context(p)
                try:
                    out = gemini_tts.narrate_items(items, folder, "ffmpeg", pace, finish=finish, aligner=aligner,
                                                   requester=requester, probe=lambda f, p: 20.0, rewriter=rewriter,
                                                   rewritten=softened)
                except Exception as error:
                    return error, requests, spoken, softened
        return out, requests, spoken, softened

    def test_blocked_line_is_isolated_rewritten_and_reported(self):
        out, requests, spoken, softened = self.run_items(self.LINES, ["stone"],
                                                         {"The boy fell like a stone.": "The boy fell still."})
        self.assertEqual({0, 1, 2, 3}, set(out))
        self.assertEqual({1: "The boy fell still."}, softened)
        self.assertEqual("The boy fell still.", spoken["voice-1.mp3"])
        self.assertEqual("Calm opening line here.", spoken["voice-0.mp3"])
        self.assertEqual(1, requests.count("The boy fell like a stone."))  # asked alone once, never again
        # whole take, two halves, then the half's halves down to the line, then the rewrite
        self.assertLessEqual(len(requests), 1 + 2 + 2 + 1)

    def test_second_rewrite_is_tried_then_clear_error(self):
        calls = []
        error, requests, _, softened = self.run_items(self.LINES, ["stone", "gently"], rewriter_calls=calls)
        self.assertIsInstance(error, gemini_tts.SafetyBlocked)
        self.assertIn("The boy fell like a stone.", str(error))
        self.assertEqual(2, len(calls))
        self.assertEqual({}, softened)

    def test_edge_fallback_when_rewrites_stay_blocked(self):
        out, _, _, softened = self.run_items(self.LINES, ["stone", "gently"], fallback="edge")
        self.assertEqual({0, 2, 3}, set(out))
        self.assertEqual({}, softened)

    def test_request_bound_is_respected(self):
        lines = [(i, f"Blocked line {i} here.") for i in range(8)]
        error, requests, _, _ = self.run_items(lines, ["Blocked"], limit=5)
        self.assertIsInstance(error, gemini_tts.GeminiError)
        self.assertLessEqual(len(requests), 1 + 5)

    def test_blocked_text_is_remembered_not_requested_again(self):
        pace = narration.settings({})
        calls = []

        def requester(*args, **kwargs):
            calls.append(1)
            raise gemini_tts.SafetyBlocked("blocked")

        with tempfile.TemporaryDirectory() as folder, patch.object(gemini_tts, "CACHE", Path(folder) / "tts"):
            for _ in range(2):
                with self.assertRaises(gemini_tts.SafetyBlocked):
                    gemini_tts.take_for("bad", pace, "K", "ffmpeg", folder, "t", None, requester)
        self.assertEqual(1, len(calls))


class SettingsTests(unittest.TestCase):
    @patch.object(Path, "is_file", return_value=False)
    def test_settings_default_to_gemini_orus_and_other_engines_are_selectable(self, _is_file):
        pace = narration.settings({})
        self.assertEqual("gemini", pace["NARRATION_ENGINE"])
        self.assertEqual("Orus", pace["NARRATION_GEMINI_VOICE"])
        self.assertEqual("gemini-3.1-flash-tts-preview", pace["NARRATION_GEMINI_MODEL"])
        self.assertIn("warm, deep-voiced Indian storyteller", pace["NARRATION_STYLE"])
        self.assertEqual("edge", narration.settings({"NARRATION_ENGINE": "edge"})["NARRATION_ENGINE"])
        self.assertEqual("google-gemini", narration.settings({"NARRATION_ENGINE": "google-gemini"})["NARRATION_ENGINE"])
        self.assertEqual("gemini", narration.settings({"NARRATION_ENGINE": "bogus"})["NARRATION_ENGINE"])
        self.assertEqual("edge", narration.settings({"NARRATION_FALLBACK": "edge"})["NARRATION_FALLBACK"])
        self.assertEqual("", narration.settings({"NARRATION_FALLBACK": "x"})["NARRATION_FALLBACK"])


if __name__ == "__main__":
    unittest.main()
