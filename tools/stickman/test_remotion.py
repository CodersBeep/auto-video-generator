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
    def test_remotion_engine_refuses_inputs_it_cannot_stage(self):
        result = preview("out.mp4", "--woodland")
        self.assertNotEqual(0, result.returncode)
        self.assertIn("--episode files, or stages --topic", result.stderr)

    def test_unknown_engine(self):
        result = preview("out.mp4", "--topic", "Pandora's box", engine="flash")
        self.assertIn("must be java or remotion", result.stderr)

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
