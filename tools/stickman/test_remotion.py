import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import remotion_render

HERE = Path(__file__).resolve().parent
EXAMPLE = remotion_render.ANIMATOR / "examples" / "pandora-jar.json"
INSTALLED = (remotion_render.ANIMATOR / "node_modules" / ".bin" / "tsx").exists()


def preview(*args, engine="remotion"):
    return subprocess.run([sys.executable, str(HERE / "preview.py"), *args], capture_output=True, text=True,
                          env={**os.environ, "ILLUSTRATED_ENGINE": engine})


class RemotionEngineTests(unittest.TestCase):
    def test_an_input_is_required(self):
        result = preview("out.mp4")
        self.assertNotEqual(0, result.returncode)
        self.assertIn("--topic --auto-topic --shot-plan --episode is required", result.stderr)

    def test_the_removed_java_engine_is_explained(self):
        result = preview("out.mp4", "--topic", "Pandora's box", engine="java")
        self.assertNotEqual(0, result.returncode)
        self.assertIn("Java2D renderer was removed", result.stderr)

    def test_three_line_caption_pages_keep_every_word(self):
        lines = remotion_render.two_lines(["The lid gives way,", "releasing the jar's contents into the", "world."])
        self.assertEqual(2, len(lines))
        self.assertEqual("The lid gives way, releasing the jar's contents into the world.", " ".join(lines))

    def test_caption_rows_become_scene_captions(self):
        with tempfile.TemporaryDirectory() as directory:
            timeline = Path(directory) / "voice.tsv"
            timeline.write_text("0.1\t1.5\tOne day,\tcuriosity won.\n1.5\t2.4\tPandora lifted the lid.",
                                encoding="utf-8")
            self.assertEqual([{"start": 0.1, "end": 1.5, "lines": ["One day,", "curiosity won."]},
                              {"start": 1.5, "end": 2.4, "lines": ["Pandora lifted the lid."]}],
                             remotion_render.captions(timeline))

    @unittest.skipUnless(INSTALLED, "run npm ci in tools/animator")
    def test_the_key_action_lands_on_its_spoken_word(self):
        scene = {"duration": 5.6, "key": {"t": 2.3, "word": "smashes", "pattern": "strike"},
                 "timeline": [{"t": 0.2, "do": "run-to", "who": "thor", "target": "thrym", "duration": 1.2},
                              {"t": 1.6, "do": "strike", "who": "thor", "duration": 1.2},
                              {"t": 2.3, "do": "knock-back", "who": "thrym"}, {"t": 2.3, "do": "flash"}],
                 "camera": [{"t": 0, "shot": "medium"}, {"t": 1.6, "shot": "close"}, {"t": 2.3, "shot": "close"}]}
        words = [[0.1, 0.4, "Thor"], [0.45, 0.9, "smashes"], [0.95, 1.2, "the"]]
        self.assertTrue(remotion_render.retime(scene, words))
        timeline = {a["do"]: a for a in scene["timeline"]}
        self.assertEqual(0.65, timeline["knock-back"]["t"], "on the stressed beat of the word")
        strike = timeline["strike"]
        self.assertEqual(0.0, strike["t"], "no room before the word: the wind-up starts at once")
        self.assertAlmostEqual(0.65, strike["t"] + remotion_render.patterns.STRIKE_IMPACT * strike["duration"], 1)
        self.assertEqual(0, scene["camera"][0]["t"])
        self.assertEqual([0, 0.65], [k["t"] for k in scene["camera"]], "keys pushed before the start become the opening framing")

        late = {"duration": 4.0, "key": {"t": 1.0, "word": "falls", "pattern": "fall"},
                "timeline": [{"t": 1.0, "do": "fall-down", "who": "a"}], "camera": [{"t": 0, "shot": "medium"}]}
        remotion_render.retime(late, [[3.6, 3.9, "falls."]])
        self.assertEqual(3.75, late["timeline"][0]["t"])
        self.assertGreaterEqual(late["duration"], 3.75 + 1.0, "the fall is held on screen after the word")
        self.assertFalse(remotion_render.retime({"duration": 3, "timeline": [], "camera": []}, words))

    def test_captions_break_on_phrases_and_never_strand_a_word(self):
        line = "The gods gather in a hall and argue, because the hammer guards their whole world."
        words = [[i * 0.3, i * 0.3 + 0.25, w.strip(",.")] for i, w in enumerate(line.split())]
        pages = remotion_render.word_captions(words, line)
        texts = [p["lines"][0] for p in pages]
        self.assertEqual(line, " ".join(texts), "every word, as written")
        for text in texts:
            self.assertTrue(2 <= len(text.split()) <= remotion_render.PAGE_WORDS, text)
            self.assertNotIn(text.split()[-1].strip(",.").lower(), remotion_render.BINDERS, text)
        self.assertEqual("guards their whole world.", texts[-1])
        self.assertEqual([0.0, 1.8], [pages[0]["start"], pages[1]["start"]], "pages turn as their first word is said")
        self.assertEqual(pages[1]["start"], pages[0]["end"])
        self.assertEqual({"t": 1.8, "text": "and"}, pages[1]["words"][0])

    def test_checker_accepts_example_and_names_problems(self):
        self.assertEqual([], remotion_render.problems(EXAMPLE))
        broken = json.loads(EXAMPLE.read_text(encoding="utf-8"))
        broken["scenes"][0]["setting"]["id"] = "volcano"
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as file:
            json.dump(broken, file)
        try:
            self.assertEqual(["scene jar-waits: no setting volcano"], remotion_render.problems(file.name))
        finally:
            os.unlink(file.name)


if __name__ == "__main__":
    unittest.main()
