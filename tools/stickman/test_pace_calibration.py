import json
import tempfile
import unittest
from pathlib import Path

import compile_topic
import narration
import pace_calibration


def take(wpm, pause, sentences=6, length=8):
    words, t, step = [], 0.0, 60 / wpm
    for s in range(sentences):
        for w in range(length):
            last = w == length - 1
            words.append([round(t, 3), round(t + step * 0.8, 3), f"word{w}." if last else f"word{w}"])
            t += step + (pause if last else 0)
    return words


class MeasureTest(unittest.TestCase):
    def test_pace_and_pause_come_back_from_the_word_timings(self):
        result = pace_calibration.measure([take(175, 0.5), take(175, 0.5)])
        self.assertAlmostEqual(result["wpm"], 175, delta=1)
        self.assertAlmostEqual(result["sentence_pause"], 0.5, delta=0.02)
        self.assertEqual(result["words"], 96)

    def test_long_pauses_are_capped_as_the_render_squeezes_them(self):
        result = pace_calibration.measure([take(160, 4.0)], max_pause=1.8)
        self.assertEqual(result["sentence_pause"], 1.8)

    def test_too_little_narration_is_not_measured(self):
        self.assertIsNone(pace_calibration.measure([take(175, 0.5, sentences=1)]))

    def test_the_cli_prints_the_env_lines(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "a.words.json"
            path.write_text(json.dumps(take(180, 0.6)), encoding="utf-8")
            self.assertEqual(pace_calibration.main([str(path)]), 0)


class PlannerTest(unittest.TestCase):
    def test_the_planner_reads_its_pace_from_the_settings(self):
        self.assertEqual(narration.DEFAULTS["NARRATION_WPM"], 146.0)
        self.assertAlmostEqual(compile_topic.WORDS_PER_SECOND, narration.settings()["NARRATION_WPM"] / 60)
        self.assertAlmostEqual(compile_topic.speech_seconds("one two three four five six seven"), 7 / compile_topic.WORDS_PER_SECOND, places=2)

    def test_the_pace_can_be_set_in_the_environment_within_reason(self):
        self.assertEqual(narration.settings({"NARRATION_WPM": "190"})["NARRATION_WPM"], 190)
        self.assertEqual(narration.settings({"NARRATION_WPM": "9"})["NARRATION_WPM"], 146)
        self.assertEqual(narration.settings({"NARRATION_LINE_GAP": "40"})["NARRATION_LINE_GAP"], 0.6)


if __name__ == "__main__":
    unittest.main()


class ElevenLabsTakeTest(unittest.TestCase):
    """Wave 3 B3: an ElevenLabs take is a long chunk that also reads the series line, so it is matched in pieces."""

    TOPIC = {"chapters": [{"beats": [
        {"say": "The plane left Kathmandu at four in the afternoon with one hundred and seventy six people."},
        {"say": "Forty minutes later five men stood up and took the cockpit."}]}]}

    def timed(self, text, start=0.0, step=0.3):
        return [[start + i * step, start + i * step + 0.25, word] for i, word in enumerate(text.split())]

    def test_a_take_with_the_series_line_is_measured_in_pieces(self):
        take = self.timed("You're watching History Stories. The plane left Kathmandu at four in the afternoon with one "
                          "hundred and seventy six people. Forty minutes later five men stood up and took the cockpit.")
        kept = pace_calibration.topic_takes(self.TOPIC, [take])
        words = [entry[2] for piece in kept for entry in piece]
        self.assertNotIn("History", words)
        self.assertIn("Kathmandu", words)
        self.assertEqual(words[-1], "cockpit.")

    def test_the_newest_reading_of_a_line_wins(self):
        old = self.timed("The plane left Kathmandu at four in the afternoon", step=0.5)
        new = self.timed("The plane left Kathmandu at four in the afternoon", step=0.3)
        kept = pace_calibration.topic_takes(self.TOPIC, [old, new], ages=[1, 2])
        self.assertEqual(kept, [new])

    def test_other_topics_are_left_out(self):
        other = self.timed("Indira Gandhi declared the Emergency on the night of the twenty fifth")
        self.assertEqual(pace_calibration.topic_takes(self.TOPIC, [other]), [])
