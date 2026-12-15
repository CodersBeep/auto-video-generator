"""Background music and sounds for documentaries (docs/plan-background-sound.md)."""
import re
import shutil
import subprocess
import tempfile
import unittest
import unittest.mock
from pathlib import Path

import compile_topic
import quality_gate
import remotion_render
import sound

TOPIC_TS = Path(__file__).resolve().parents[1] / "animator" / "src" / "spec" / "topic.ts"


def ts_list(name):
    """The strings of a `export const NAME = [...] as const` list in topic.ts."""
    text = TOPIC_TS.read_text(encoding="utf-8")
    body = re.search(rf"export const {name} = \[(.*?)\] as const", text, re.S).group(1)
    return re.findall(r'"([^"]+)"', body)


class PlaceholderCase(unittest.TestCase):
    """These tests describe the synthesized sounds and beds of docs/plan-background-sound.md, which version 3 keeps
    behind SOUND_PLACEHOLDERS=1 (PlaceholdersOffTests covers the default)."""
    def setUp(self):
        patcher = unittest.mock.patch.object(sound, "PLACEHOLDERS", True)
        patcher.start()
        self.addCleanup(patcher.stop)


class AutomaticSoundTests(PlaceholderCase):
    def test_each_kind_of_picture_gets_its_sound(self):
        cases = [
            ({"page": {"start": .4}}, [(.4, "paper-slide")]),
            ({"document": {"start": 0}}, [(0, "paper-slide")]),
            ({"wiki": {"start": .2}}, [(.2, "paper-slide")]),
            ({"headline": {"start": .5}}, [(.5, "paper-hit")]),
            ({"number": {"start": .3}}, [(round(.3 + sound.NUMBER_LAND, 3), "low-hit")]),
            ({"stamp": {"style": "chip", "start": 1.0}, "host": {}}, [(1.0, "typewriter")]),
            ({"stamp": {"start": 1.0}}, []),  # a plain place stamp is not a date chip
            ({"card": {"chapter": 2, "title": "The drop"}}, [(sound.CHAPTER_BOOM_AT, "chapter-boom")]),
            ({"card": {"title": "Series"}}, []),
            ({"host": {"pose": "talk"}}, []),
        ]
        for scene, expected in cases:
            with self.subTest(scene=scene):
                self.assertEqual(expected, [(t, name) for t, name, _ in sound.doc_cues(scene)])

    def test_a_map_hums_once_while_its_first_route_draws(self):
        scene = {"map": {"routes": [{"start": 1.2, "duration": 2.0, "points": [[0, 0], [1, 1]]},
                                    {"start": 4.0, "duration": 1.0, "points": [[0, 0], [1, 1]]}]}}
        self.assertEqual([(1.2, "propeller-hum", 2.3)], sound.doc_cues(scene))
        self.assertAlmostEqual(2.3, sound.cue_length(scene, 1.2, "propeller-hum", documentary=True))

    def test_long_sounds_stop_at_their_word_or_their_cap(self):
        scene = {"sounds": [{"name": "cabin-hum", "start": 1.0, "until": 4.5}]}
        self.assertAlmostEqual(3.5, sound.cue_length(scene, 1.0, "cabin-hum", True))
        self.assertEqual(sound.SOUND_MAX["cabin-hum"], sound.cue_length({}, 0, "cabin-hum", True))
        self.assertIsNone(sound.cue_length({}, 0, "paper-hit", True))

    def test_nothing_plays_under_a_voice_clip(self):
        bite = {"clip": {"soundbite": True}, "sounds": [{"name": "bell", "start": .5}], "page": {"start": 0}}
        self.assertEqual([], sound.doc_candidates(bite))

    def test_sound_none_keeps_only_the_beats_own_sounds(self):
        scene = {"page": {"start": 0}, "sound_off": True, "sounds": [{"name": "rubber-stamp", "start": 1}]}
        self.assertEqual([(1.0, "rubber-stamp", sound.HAND)], sound.doc_candidates(scene))
        self.assertEqual([], sound.doc_candidates({"page": {"start": 0}, "sound_off": True}))

    def test_nothing_violent_is_invented_over_real_footage(self):
        with unittest.mock.patch.object(sound, "cues", return_value=[(1.0, "impact"), (2.0, "bell")]):
            names = [name for _, name, _ in sound.doc_candidates({"clip": {"file": "a.mp4"}})]
        self.assertEqual(["bell"], names)

    def test_every_hand_sound_is_a_sound(self):
        self.assertLessEqual(set(sound.DOC_SOUNDS), set(sound.SOUNDS))
        self.assertFalse(set(sound.DOC_SOUNDS) & sound.VIOLENT_SOUNDS)


class LimitTests(PlaceholderCase):
    @staticmethod
    def flat(cues, lengths):
        out, clock = [], 0.0
        for found, length in zip(cues, lengths):
            out += [(clock + t, name) for t, name in found]
            clock += length
        return out

    def test_sounds_are_spaced_and_never_repeat(self):
        scenes = [{"id": f"s{i}", "page": {"start": .2}} if i % 2 else {"id": f"s{i}", "headline": {"start": .2}}
                  for i in range(12)]
        lengths = [2.0] * 12
        cues, _ = sound.doc_sequence(scenes, lengths)
        placed = self.flat(cues, lengths)
        self.assertTrue(placed)
        for (t1, a), (t2, b) in zip(placed, placed[1:]):
            self.assertGreaterEqual(t2 - t1, sound.DOC_SPACING - 1e-9)
            self.assertNotEqual(a, b)

    def test_at_most_25_sounds_in_four_minutes(self):
        names = ["paper-slide", "paper-hit", "low-hit"]
        scenes = [{"id": f"s{i}", "sounds": [{"name": names[i % 3], "start": 0}]} for i in range(80)]
        lengths = [3.0] * 80  # four minutes
        cues, dropped = sound.doc_sequence(scenes, lengths)
        self.assertEqual(25, sum(map(len, cues)))
        self.assertEqual(55, len(dropped))
        self.assertIn("allows", dropped[0][2])
        self.assertEqual(12, sound.doc_limit(120))

    def test_hand_sounds_win_over_automatic_ones(self):
        scenes = [{"id": "a", "page": {"start": 0.5}, "sounds": [{"name": "rubber-stamp", "start": 1.0}]}]
        cues, dropped = sound.doc_sequence(scenes, [6.0])
        self.assertEqual([[(1.0, "rubber-stamp")]], cues)
        self.assertEqual([], dropped)

    def test_a_crowded_hand_sound_is_reported(self):
        scenes = [{"id": "a", "sounds": [{"name": "rubber-stamp", "start": 1.0}, {"name": "bell", "start": 2.0}]}]
        cues, dropped = sound.doc_sequence(scenes, [6.0])
        self.assertEqual([[(1.0, "rubber-stamp")]], cues)
        self.assertEqual([("a", "bell", f"it is less than {sound.DOC_SPACING:g} s from another sound")], dropped)

    def test_documentaries_use_their_own_rules_in_the_mix(self):
        scenes = [{"id": "a", "headline": {"start": .5}}]
        self.assertEqual([[(.5, "paper-hit")]], sound.cue_sequence(scenes, [4.0], documentary=True))

    def test_documentary_flag(self):
        self.assertTrue(sound.is_documentary({"documentary": True, "scenes": []}))
        self.assertFalse(sound.is_documentary({"documentary": False, "scenes": [{"page": {}}]}))
        self.assertTrue(sound.is_documentary({"scenes": [{"map": {"view": "india"}}]}))
        self.assertFalse(sound.is_documentary({"tradition": "Norse", "scenes": [{"map": {"view": "india"}}]}))


class ScoreTests(PlaceholderCase):
    def test_documentary_moods_follow_the_chapters(self):
        scenes = [{"id": "open"}, {"id": "q"}, {"id": "c1", "card": {"chapter": 1}}, {"id": "b1"},
                  {"id": "c2", "card": {"chapter": 2}}, {"id": "b2"}, {"id": "legacy"}, {"id": "end"}]
        roles = {"open": "cold_open", "q": "question", "c1": "chapter", "b1": "chapter", "c2": "chapter",
                 "b2": "chapter", "legacy": "legacy", "end": "end"}
        self.assertEqual(["tense-pulse", "quiet-mystery", "quiet-mystery", "quiet-mystery", "slow-build",
                          "slow-build", "calm", "calm"], sound.score_moods(scenes, roles, documentary=True))

    def test_a_written_score_holds_until_the_next_chapter(self):
        scenes = [{"id": "c1", "card": {"chapter": 1}}, {"id": "a", "score": "tense"}, {"id": "b"},
                  {"id": "c", "score": "sad-sparse"}, {"id": "c2", "card": {"chapter": 2}}, {"id": "d"}]
        roles = {scene["id"]: "chapter" for scene in scenes}
        self.assertEqual(["tense", "tense", "tense", "sad-sparse", "slow-build", "slow-build"],
                         sound.score_moods(scenes, roles, documentary=True))

    def test_other_episodes_keep_their_moods_without_a_score(self):
        scenes = [{"id": "a", "timeline": []}, {"id": "b", "timeline": []}]
        with unittest.mock.patch.object(sound, "slow_ending", return_value=["wonder", "calm"]):
            self.assertEqual(["wonder", "calm"], sound.score_moods(scenes))

    def test_every_mood_has_a_fallback_and_the_schema_knows_it(self):
        for mood in ("tense-pulse", "quiet-mystery", "slow-build", "sad-sparse"):
            self.assertIn(mood, sound.MOODS)
        self.assertEqual(set(sound.MOODS), set(ts_list("SCORES")))
        self.assertEqual(list(sound.DOC_SOUNDS), ts_list("DOC_SOUNDS"))


class TopicTests(unittest.TestCase):
    def test_a_beat_sound_is_read_and_checked(self):
        beat = {"id": "b1", "say": "The plane lands at Varanasi and nobody looks inside."}
        self.assertEqual("none", compile_topic.sound_spec({**beat, "sound": "none"}))
        self.assertEqual([{"name": "cabin-hum", "until_word": "inside"}],
                         compile_topic.sound_spec({**beat, "sound": {"name": "cabin-hum", "until_word": "inside"}}))
        self.assertEqual([{"name": "bell"}, {"name": "chime"}],
                         compile_topic.sound_spec({**beat, "sound": ["bell", "chime"]}))
        with self.assertRaisesRegex(ValueError, "not a documentary sound"):
            compile_topic.sound_spec({**beat, "sound": "impact"})
        with self.assertRaisesRegex(ValueError, "does not say"):
            compile_topic.sound_spec({**beat, "sound": {"name": "bell", "at_word": "Bombay"}})

    def test_sounds_land_on_the_shot_that_speaks_their_word(self):
        scenes = [{"id": "b1", "narration": "The plane lands at Varanasi.", "duration": 2.5},
                  {"id": "b1-2", "narration": "Nobody looks inside.", "duration": 2.0},
                  {"id": "b2", "narration": "Then Bombay.", "duration": 2.0}]
        specs = {"b1": [{"name": "cabin-hum", "until_word": "inside"}, {"name": "rubber-stamp", "at_word": "looks"}],
                 "b2": "none"}
        compile_topic.place_sounds(scenes, {"b1": ["b1", "b1-2"], "b2": ["b2"]}, specs)
        hum, stamp = scenes[0]["sounds"][0], scenes[1]["sounds"][0]
        self.assertEqual("cabin-hum", hum["name"])
        self.assertAlmostEqual(2.5 + compile_topic.word_time("Nobody looks inside.", "inside"), hum["until"])
        self.assertEqual({"name": "rubber-stamp", "at_word": "looks",
                          "start": compile_topic.word_time("Nobody looks inside.", "looks")}, stamp)
        self.assertTrue(scenes[2]["sound_off"])

    def test_the_voice_retimes_the_sounds(self):
        scenes = [{"id": "a", "duration": 3.0, "sequence": {"group": "b1"},
                   "words": [(0.1, .4, "The"), (.5, 1.0, "plane")],
                   "sounds": [{"name": "cabin-hum", "start": 0.3, "at_word": "plane", "until_word": "inside"}]},
                  {"id": "b", "duration": 2.0, "sequence": {"group": "b1"},
                   "words": [(0.2, .6, "Nobody"), (.7, 1.2, "inside.")]}]
        remotion_render.fit_sounds(scenes)
        self.assertEqual(.45, scenes[0]["sounds"][0]["start"])
        self.assertEqual(3.7, scenes[0]["sounds"][0]["until"])


class CheckTests(PlaceholderCase):
    def episode(self, *scenes):
        return {"documentary": True, "fps": 24, "topic": {"id": "t", "roles": {}}, "scenes": list(scenes)}

    def test_a_sound_under_a_voice_clip_is_a_problem(self):
        episode = self.episode({"id": "bite", "duration": 6.0, "clip": {"soundbite": True},
                                "sounds": [{"name": "bell", "start": 1.0}]})
        problems, _ = quality_gate.sound_report(episode)
        self.assertTrue(any("voice clip" in problem for problem in problems), problems)

    def test_no_sounds_and_left_out_sounds_are_warnings(self):
        _, warnings = quality_gate.sound_report(self.episode({"id": "a", "duration": 5.0, "host": {}}))
        self.assertTrue(any("no sound effects" in warning for warning in warnings), warnings)
        crowded = self.episode({"id": "a", "duration": 6.0, "sounds": [{"name": "bell", "start": 1.0},
                                                                       {"name": "chime", "start": 2.0}]})
        problems, warnings = quality_gate.sound_report(crowded)
        self.assertEqual([], problems)
        self.assertTrue(any("chime sound was left out" in warning for warning in warnings), warnings)

    def test_other_episodes_are_not_checked(self):
        self.assertEqual(([], []), quality_gate.sound_report({"tradition": "Norse", "scenes": [{"id": "a"}]}))

    def test_final_loudness_is_checked(self):
        with unittest.mock.patch.object(remotion_render.quality, "warn") as warn:
            remotion_render.check_loudness(-14.4)
            warn.assert_not_called()
            remotion_render.check_loudness(-17.2)
            self.assertIn("-17.2 LUFS", warn.call_args.args[0])


@unittest.skipUnless(shutil.which("ffmpeg"), "needs ffmpeg")
class RenderTests(PlaceholderCase):
    def test_every_documentary_sound_renders_and_is_heard(self):
        names = set(sound.DOC_SOUNDS)
        with tempfile.TemporaryDirectory() as folder, \
                unittest.mock.patch.object(sound, "SOUNDS", {k: v for k, v in sound.SOUNDS.items() if k in names}), \
                unittest.mock.patch.object(sound, "SOUND_DIR", Path(folder) / "none"):
            library = sound.render("ffmpeg", Path(folder))
            for name in names:
                with self.subTest(name=name):
                    stats = subprocess.run(["ffmpeg", "-i", str(library[name][0][0]), "-af", "volumedetect", "-f",
                                            "null", "-"], capture_output=True, text=True).stderr
                    self.assertGreater(float(stats.split("max_volume:")[1].split("dB")[0]), -30)

    def test_the_new_moods_render_a_bed(self):
        with tempfile.TemporaryDirectory() as folder, \
                unittest.mock.patch.object(sound, "MUSIC_DIR", Path(folder) / "none", create=True):
            for i, mood in enumerate(("tense-pulse", "quiet-mystery", "slow-build", "sad-sparse")):
                with self.subTest(mood=mood):
                    path, chosen = sound.bed("ffmpeg", Path(folder), i, 4, 3.0 * i, 3.0, {"timeline": []}, name=mood)
                    self.assertEqual(mood, chosen)
                    stats = subprocess.run(["ffmpeg", "-i", str(path), "-af", "volumedetect", "-f", "null", "-"],
                                           capture_output=True, text=True).stderr
                    self.assertGreater(float(stats.split("max_volume:")[1].split("dB")[0]), -45)


if __name__ == "__main__":
    unittest.main()


class PlaceholdersOffTests(unittest.TestCase):
    """Version 3 (docs/plan-purulia-version-3.md part 6): real recordings only, and the recorded music folders."""
    def setUp(self):
        patcher = unittest.mock.patch.object(sound, "PLACEHOLDERS", False)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.folder = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.folder)

    def test_synthesized_sounds_are_left_out(self):
        with unittest.mock.patch.object(sound, "SOUND_DIR", self.folder):
            scenes = [{"id": "a", "card": {"chapter": 1, "title": "One"}}, {"id": "b", "page": {"start": .4}},
                      {"id": "c", "number": {"start": .3}, "sounds": [{"name": "rubber-stamp", "start": 1.0}]}]
            cues, dropped = sound.doc_sequence(scenes, [4.0, 6.0, 6.0])
        self.assertEqual([[], [], []], cues)
        self.assertEqual([("c", "rubber-stamp")], [(scene, name) for scene, name, _ in dropped])
        self.assertIn("no real recording", dropped[0][2])

    def test_a_recording_of_one_of_the_five_kinds_plays(self):
        (self.folder / "paper-slide.ogg").write_bytes(b"x")
        (self.folder / "chapter-boom.ogg").write_bytes(b"x")  # not one of the five kinds the plan allows yet
        with unittest.mock.patch.object(sound, "SOUND_DIR", self.folder):
            scenes = [{"id": "a", "card": {"chapter": 1, "title": "One"}}, {"id": "b", "page": {"start": .4}}]
            cues, _ = sound.doc_sequence(scenes, [4.0, 6.0])
        self.assertEqual([[], [(.4, "paper-slide")]], cues)

    def test_documentary_beds_come_from_the_recorded_folders(self):
        roles = {"open": "cold_open", "q": "question", "c1": "chapter", "c2": "chapter", "end": "end"}
        scenes = [{"id": "open"}, {"id": "q"}, {"id": "c1", "card": {"chapter": 1, "title": "One"}}, {"id": "c1"},
                  {"id": "c2", "card": {"chapter": 2, "title": "Two"}}, {"id": "c2"}, {"id": "end"}]
        with unittest.mock.patch.object(sound, "MUSIC_DIR", self.folder):
            for mood in ("tense", "mystery", "calm"):
                (self.folder / mood).mkdir()
                (self.folder / mood / f"{mood}-piece.ogg").write_bytes(b"x")
            moods = sound.score_moods(scenes, roles, documentary=True)
            self.assertEqual(["tense", "mystery", "mystery", "mystery", "mystery", "mystery", "calm"], moods)
            (self.folder / "slow-build").mkdir()
            (self.folder / "slow-build" / "recorded.ogg").write_bytes(b"x")
            self.assertEqual("slow-build", sound.score_moods(scenes, roles, documentary=True)[4])
