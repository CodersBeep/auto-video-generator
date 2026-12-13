import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import remotion_render

HERE = Path(__file__).resolve().parent
EXAMPLE = remotion_render.ANIMATOR / "examples" / "pandora-jar.json"


def preview(*args, engine="remotion"):
    return subprocess.run([sys.executable, str(HERE / "preview.py"), *args], capture_output=True, text=True,
                          env={**os.environ, "ILLUSTRATED_ENGINE": engine})


class RemotionEngineTests(unittest.TestCase):
    def test_story_closing_card_holds_question_through_spoken_cta(self):
        question = "What would you have done?"
        title = "Pandora's Jar"
        cta = remotion_render.episode_packaging.story_cta(title)
        episode = {"title": title, "format": "story", "scenes": [{"id": "opening", "duration": 3.0}]}
        remotion_render.episode_packaging.package_story(episode, title, question)

        def narrate(items, work, ffmpeg, pace, finish, **options):
            return {key: (work / f"voice-{key}.mp3",
                          [[0.1 + i * 0.1, 0.18 + i * 0.1, word] for i, word in enumerate(text.split())])
                    for key, text in items if text}

        class PictureReady(Exception):
            pass

        with tempfile.TemporaryDirectory() as directory:
            work = Path(directory)
            source = work / "source.json"
            source.write_text(json.dumps(episode), encoding="utf-8")
            args = SimpleNamespace(subtitles=True, ffprobe="ffprobe", ffmpeg="ffmpeg")
            with (patch.object(remotion_render, "prepare", return_value=[]),
                  patch.object(remotion_render, "problems", return_value=[]),
                  patch.object(remotion_render.google_tts, "narrate_items", side_effect=narrate) as tts,
                  patch.object(remotion_render.subprocess, "check_output", side_effect=["1.2", "3.4"]),
                  patch.object(remotion_render.subprocess, "run") as ffmpeg,
                  patch.object(remotion_render, "animator", side_effect=PictureReady),
                  self.assertRaises(PictureReady)):
                remotion_render.render_episode(source, work, work / "output.mp4", args)
            rendered = json.loads((work / "episode.json").read_text(encoding="utf-8"))

        self.assertCountEqual([question, cta], [text for _, text in tts.call_args.args[0] if text])
        self.assertIn("apad=pad_dur=0.7", " ".join(ffmpeg.call_args.args[0]))
        self.assertEqual(2, len(rendered["scenes"]))
        end = rendered["scenes"][-1]
        self.assertEqual(question, end["card"]["title"])
        self.assertEqual(question, end["narration"])
        self.assertAlmostEqual(1.9, end["captions"][0]["start"])
        self.assertAlmostEqual(2.0, end["captions"][0]["words"][0]["t"])
        self.assertEqual(cta, " ".join(page["lines"][0] for page in end["captions"]))
        self.assertAlmostEqual(1.9, end["card"]["end_at"], msg="the end card starts as the call to subscribe does")
        self.assertAlmostEqual(5.3, end["card"]["subscribe_at"])
        self.assertGreater(end["duration"], end["card"]["subscribe_at"] + 0.45)

    def test_final_aac_peak_is_measured_and_compensated(self):
        original = dict(input_i="-20", input_tp="-2", input_lra="4", input_thresh="-30", target_offset="0")
        with (patch.object(remotion_render, "loudness_levels",
                           side_effect=[original, {"input_tp": ".25"}, {"input_tp": "-1.08"}]),
              patch.object(remotion_render.subprocess, "run") as ffmpeg):
            remotion_render.normalize_and_mux("ffmpeg", Path("video"), Path("mix"), Path("output"))
        first, retry = [call.args[0] for call in ffmpeg.call_args_list]
        self.assertIn("loudnorm=I=-14:TP=-1.00", first[first.index("-af") + 1])
        self.assertIn("loudnorm=I=-14:TP=-2.40", retry[retry.index("-af") + 1])

    def test_a_stalled_peak_gets_a_limiter_on_the_last_pass(self):
        original = dict(input_i="-20", input_tp="-2", input_lra="4", input_thresh="-30", target_offset="0")
        stalled = [{"input_tp": "-0.71"}] * 4
        with (patch.object(remotion_render, "loudness_levels", side_effect=[original, *stalled, {"input_tp": "-1.6"}]),
              patch.object(remotion_render.subprocess, "run") as ffmpeg):
            remotion_render.normalize_and_mux("ffmpeg", Path("video"), Path("mix"), Path("output"))
        filters = [call.args[0][call.args[0].index("-af") + 1] for call in ffmpeg.call_args_list]
        self.assertEqual(5, len(filters))
        self.assertTrue(all("alimiter" not in f for f in filters[:4]))
        self.assertIn("alimiter=limit=", filters[4])

    def test_an_input_is_required(self):
        result = preview("out.mp4")
        self.assertNotEqual(0, result.returncode)
        self.assertIn("--topic --auto-topic --shot-plan --episode --job is required", result.stderr)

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

        late = {"duration": 4.0, "character_titles": [{"name": "THOR", "start": 1.0}], "key": {"t": 1.0, "word": "falls", "pattern": "fall"},
                "timeline": [{"t": 1.0, "do": "fall-down", "who": "a"},
                             {"t": 3.5, "do": "pose", "who": "a", "pose": "lie"}],
                "camera": [{"t": 0, "shot": "medium"}, {"t": 3.8, "shot": "close"}]}
        remotion_render.retime(late, [[3.6, 3.9, "falls."]])
        self.assertEqual(3.75, late["timeline"][0]["t"])
        self.assertEqual(6.25, late["timeline"][-1]["t"])
        self.assertEqual(3.75, late["character_titles"][0]["start"])
        self.assertEqual(6.55, late["camera"][-1]["t"])
        remotion_render.fit_duration(late, 3.9)
        self.assertGreater(late["duration"], 6.25 + 0.45)
        self.assertFalse(remotion_render.retime({"duration": 3, "timeline": [], "camera": []}, words))

    def test_short_narration_trims_the_planned_hold(self):
        scene = {"duration": 5.0, "camera": [{"t": 0.0, "shot": "medium"}]}
        with patch.dict(os.environ, clear=True):
            remotion_render.fit_duration(scene, 1.0)
        self.assertEqual(1.0 + remotion_render.MAX_GAP, scene["duration"])

    def test_late_action_and_camera_key_keep_time_to_finish(self):
        action = {"t": 3.0, "do": "strike", "who": "hero", "duration": 1.25}
        camera = {"t": 4.0, "shot": "close"}
        scene = {"duration": 6.0, "timeline": [action], "camera": [camera]}
        remotion_render.fit_duration(scene, 1.0, fps=20, max_gap=0.6)
        self.assertAlmostEqual(4.35, scene["duration"])
        self.assertEqual([action], scene["timeline"])
        self.assertEqual([camera], scene["camera"])
        scene["camera"] = [{"t": 4.5, "shot": "close"}]
        remotion_render.fit_duration(scene, 1.0, fps=20, max_gap=0.6)
        self.assertAlmostEqual(4.6, scene["duration"])

    def test_narration_gap_override_respects_the_minimum_tail(self):
        for override, expected in [("0.9", 1.9), ("0.1", 1.45), ("nan", 1.6), ("bad", 1.6)]:
            with self.subTest(override=override), patch.dict(os.environ, {"NARRATION_MAX_GAP": override}):
                scene = {"duration": 5.0}
                remotion_render.fit_duration(scene, 1.0)
                self.assertEqual(expected, scene["duration"])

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



class SequenceTimingTests(unittest.TestCase):
    def test_procession_keeps_walking_under_retimed_narration(self):
        scene = {
            "duration": 7,
            "key": {"t": 2, "word": "falls"},
            "timeline": [
                {"t": 0, "do": "move", "who": "hero", "stride": 0.098, "duration": 7},
                {"t": 0, "do": "move", "who": "friend", "stride": 0.028, "duration": 2},
                {"t": 2, "do": "fall-down", "who": "friend"},
            ],
        }
        remotion_render.retime(scene, [(3, 3.2, "falls")])
        remotion_render.fit_duration(scene, 5, max_gap=0.5)
        hero, friend, fall = scene["timeline"]
        self.assertEqual(hero["t"], 0)
        self.assertEqual(hero["duration"], scene["duration"])
        self.assertLess(scene["duration"], 7)
        self.assertEqual(friend["duration"], fall["t"])
        self.assertAlmostEqual(friend["stride"] / friend["duration"], 0.014, places=5)

class SingleTakeLineTests(unittest.TestCase):
    def test_an_aligned_shot_keeps_its_slice_duration(self):
        scenes = [{"id": f"s2{i}", "duration": 4.0, "narration": text, "setting": {"id": "plain"},
                   "sequence": {"id": f"s2{i}", "group": "s2"}}
                  for i, text in enumerate(("The gods churned the sea.", "A mountain was the stick."))]

        class PictureReady(Exception):
            pass

        with tempfile.TemporaryDirectory() as directory:
            work = Path(directory)
            source = work / "source.json"
            source.write_text(json.dumps({"title": "T", "format": "story", "scenes": scenes}), encoding="utf-8")
            args = SimpleNamespace(subtitles=False, ffprobe="ffprobe", ffmpeg="ffmpeg")
            aligned = {i: (work / f"voice-{i}.mp3",
                           [[.1 + j * .3, .3 + j * .3, w.strip(".")] for j, w in enumerate(scene["narration"].split())])
                       for i, scene in enumerate(scenes)}
            with (patch.object(remotion_render, "prepare", return_value=[]),
                  patch.object(remotion_render, "problems", return_value=[]),
                  patch.object(remotion_render.google_tts, "narrate_items", return_value=aligned) as tts,
                  patch.object(remotion_render.subprocess, "check_output", side_effect=["2.7", "4.3"]),
                  patch.object(remotion_render.subprocess, "run"),
                  patch.object(remotion_render, "animator", side_effect=PictureReady),
                  self.assertRaises(PictureReady)):
                remotion_render.render_episode(source, work, work / "output.mp4", args)
            rendered = json.loads((work / "episode.json").read_text(encoding="utf-8"))
        tts.assert_called_once()
        first, second = rendered["scenes"]
        self.assertAlmostEqual(2.7, first["duration"], delta=.05)
        self.assertEqual(["A", "mountain"], [w[2] for w in second["words"][:2]])


if __name__ == "__main__":
    unittest.main()
