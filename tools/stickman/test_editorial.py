import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from ai_episode import review_explainer
from editorial import check_copy
from preview import caption_timeline
from scene_plan import from_script, read_scenes


class EditorialRegressionTests(unittest.TestCase):
    def test_review_rejects_paraphrased_loop(self):
        with patch("ai_episode.complete", return_value={"passed": False, "reason": "Beat 4 restarts beat 2"}):
            with self.assertRaisesRegex(ValueError, "restarts beat 2"):
                review_explainer(None, "Qubits", [("shot", "A line")])

    def test_repeated_fact_across_chapters(self):
        with self.assertRaisesRegex(ValueError, "repeats beat"):
            check_copy(["Measuring this qubit returns one classical bit.",
                        "Noise can change the observed result.",
                        "Measuring this qubit returns one classical bit again."])

    def test_quantum_script_replaces_irrelevant_props(self):
        scenes = from_script([("cast-demo~clock~Hook", "How does a quantum chip work?"),
                              ("cast-resolution~sign~Control", "A classical computer controls the quantum processor.")])
        self.assertEqual(["chip", "hybrid-loop"], [s["prop"] for s in scenes])
        self.assertEqual(["abstract", "abstract"], [s["background"] for s in scenes])
        self.assertEqual("none", scenes[0]["overlay"])

    def test_captions_keep_words_missing_from_provider_cues(self):
        text = ("An error can come from imperfect controls and noise. "
                "The example shows the observed results in a clear chart.")
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/"beat.srt"
            path.write_text("1\n00:00:00,050 --> 00:00:02,500\nAn error can come from imperfect controls and\n\n"
                            "2\n00:00:02,500 --> 00:00:05,000\nThe example shows the observed results in a clear")
            output = path.with_suffix(".tsv")
            caption_timeline(path,output,text)
            pages = [row.split("\t")[2:] for row in output.read_text().splitlines()]
            self.assertEqual(text, " ".join(line for page in pages for line in page))
            self.assertTrue(all(len(page)<=2 and all(len(line)<=42 for line in page) for page in pages))

    def test_handwritten_plans_remain_renderable(self):
        for plan in (Path(__file__).parent/"episodes").rglob("*.json"):
            with self.subTest(plan=plan):
                self.assertTrue(read_scenes(plan))
