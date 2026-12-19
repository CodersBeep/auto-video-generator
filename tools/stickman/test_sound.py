import json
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


class CueTests(unittest.TestCase):
    def test_a_short_strike_has_one_impact(self):
        scene = {"duration": 5, "timeline": [{"t": 1.0, "do": "strike", "who": "hero"}],
                 "camera": [{"t": 0, "shot": "wide"}, {"t": 1.7, "shot": "close", "shake": 0.7}]}
        self.assertEqual([(1.696, "impact")], sound.cues(scene),
                         "the impact's camera shake is not a second rumble")

    def test_action_cues_match_the_choreography(self):
        cases = [
            ({"do": "strike", "who": "thor", "duration": 1}, [(1.58, "thunder")]),
            ({"do": "strike", "target": "sword", "duration": 1}, [(1.58, "clang")]),
            ({"do": "effect", "kind": "shockwave"}, []),
            ({"do": "effect", "kind": "burst"}, []),
            ({"do": "effect", "kind": "beam"}, []),
            ({"do": "change-form", "form": "falcon"}, [(1, "shimmer")]),
            ({"do": "transform"}, [(1, "shimmer")]),
            ({"do": "shimmer"}, [(1, "shimmer")]),
            ({"do": "costume"}, []),
            ({"do": "pose", "pose": "fly"}, [(1, "wingbeats")]),
            ({"do": "ride", "on": "horse"}, [(1, "hooves")]),
            ({"do": "move", "who": "chariot", "duration": 3}, [(1, "wheels"), (3, "wheels")]),
            ({"do": "move", "who": "goat"}, [(1, "hooves")]),
            ({"do": "open", "who": "gatehouse.gate"}, [(1, "creak")]),
            ({"do": "reveal"}, [(1, "chime")]),
            ({"do": "give", "who": "a", "to": "b", "lap": True, "duration": 1}, [(1.4, "swell"), (2, "clink")]),
            ({"do": "eat", "duration": .5}, [(1, "clink")]),
            ({"do": "knock-back"}, [(1, "impact"), (1.7, "thud")]),
            ({"do": "fall-down"}, [(1.495, "thud")]),
        ]
        for action, expected in cases:
            with self.subTest(action=action):
                scene = {"duration": 5, "actors": [{"id": "a", "holding": "mjolnir"}],
                         "timeline": [dict(action, t=1)]}
                self.assertEqual(expected, sound.cues(scene))

    def test_content_cues_land_on_spoken_words(self):
        scene = {"narration": "Shankh, bell and horn. Blades clash.", "words": [
            [.1, .3, "Shankh,"], [.5, .6, "bell"], [.7, .8, "and"], [.9, 1.1, "horn."],
            [1.3, 1.5, "Blades"], [1.6, 1.8, "clash."]]}
        self.assertEqual([(.1, "conch"), (.9, "horn"), (1.6, "clang")], sound.cues(scene))

    def test_ambience_matches_the_setting_even_through_continue(self):
        for place, options, expected in [
            ("mountains", {}, "wind"), ("forest", {}, "birds"), ("forest", {"time": "night"}, "crickets"),
            ("norse-hall", {"recipe": {"fire": "hearth"}}, "fire"), ("riverbank", {}, "stream"), ("sea", {}, "sea"),
            ("plain", {"weather": "rain"}, "rain"),
        ]:
            with self.subTest(place=place, options=options):
                self.assertIn(expected, sound.ambience({"setting": {"id": place, **options}}))
        forest = {"setting": {"id": "forest"}, "sequence": {"id": "grove"}}
        sea = {"setting": {"id": "sea"}, "sequence": {"id": "grove"}, "transition_in": "continue"}
        self.assertEqual([("birds",), ("sea",), ("sea",)],
                         sound.ambience_sequence([forest, sea, dict(sea, transition_in="cut")]))

    def test_music_filters_duck_swell_and_drop_before_the_reveal(self):
        scene = {"timeline": [{"do": "reveal", "t": 4.5}]}
        beats = sound.climaxes(scene)
        self.assertEqual([(4.5, True)], beats)
        with (unittest.mock.patch.object(sound, "music_track", return_value=None),
              unittest.mock.patch.object(sound.subprocess, "run") as ffmpeg):
            sound.bed("ffmpeg", Path("."), 0, 1, 0, 5, scene, speech=[(1, 2)], beats=beats)
        graph = ffmpeg.call_args.args[0]
        filtergraph = graph[graph.index("-filter_complex") + 1]
        self.assertIn("(1-0.683772*min(clip((t-(0.400000))/0.600000", filtergraph)
        self.assertIn("1+.6*clip(min(clip((t-(0.900000))/2.850000", filtergraph)
        self.assertIn("1-.97*clip", filtergraph)
        self.assertEqual("loudnorm=I=-14:TP=-1:LRA=7", sound.LOUDNESS_TARGET)

    def test_bed_is_silent_in_pauses_and_under_the_voice_while_speaking(self):
        speech = [(0.5, 2.0), (2.2, 3.0), (4.5, 6.0)]  # a short breath, then a real pause of 1.5 s
        self.assertEqual([(3.0, 4.5)], sound.pause_gaps(speech))
        gate = sound.pause_gate(speech)
        self.assertEqual("0", sound.pause_gate([(0, 1), (1.2, 2)]), "a breath between words is not a pause")

        def value(expression, t):
            expression = expression.replace("clip", "CLIP").replace("min(", "MIN(").replace("max(", "MAX(")
            return eval(expression, {"t": t, "CLIP": lambda x, a, b: max(a, min(b, x)), "MIN": min, "MAX": max})

        level = sound.bed_level(speech)
        self.assertAlmostEqual(sound.DUCK_GAIN, value(level, 2.1), places=3)  # the breath keeps the dipped bed
        self.assertAlmostEqual(sound.DUCK_GAIN, value(level, 5.0), places=3)
        self.assertLess(value(level, 3.7), 0.001, "silent in the middle of the pause")
        self.assertEqual(1, value(gate, 3.7))
        self.assertEqual(0, value(gate, 4.5))
        self.assertGreater(value(level, 0.0), .85, "the opening has not ducked yet")
        self.assertAlmostEqual(1, value(level, 9.0), places=3, msg="the outro comes back up")
        self.assertEqual("1", sound.bed_level([]), "a scene nobody speaks in keeps its full bed")

    def test_pause_rules_are_configurable(self):
        with unittest.mock.patch.dict(sound.os.environ, {"SOUND_PAUSE_MIN": "2", "SOUND_PAUSE_DB": "30"}):
            self.assertEqual(2, sound.setting("PAUSE_MIN", .45))
            self.assertAlmostEqual(10 ** (-30 / 20), 10 ** (-sound.setting("PAUSE_DB", 60) / 20))
        self.assertEqual(.45, sound.setting("PAUSE_MIN", .45))

    def test_nearby_speech_includes_the_lines_around_a_silent_scene(self):
        windows = [(0.5, 2.0), (12.0, 14.0)]
        local = sound.nearby_speech(windows, 5.0, 3.0)
        self.assertEqual([(-4.5, -3.0), (7.0, 9.0)], local)
        self.assertEqual(1, len(sound.pause_gaps(local)))

    def test_only_big_events_are_heard_and_they_are_spaced(self):
        walk = {"duration": 6, "camera": [{"t": 0, "frame": ["a"]}],
                "timeline": [{"t": 0, "do": "walk-to", "who": "a", "duration": 3}, {"t": 4, "do": "eat", "who": "a"}]}
        self.assertTrue(sound.cues(walk), "the scene itself has footsteps and a clink")
        self.assertEqual([[]], sound.cue_sequence([walk], [6]))
        with unittest.mock.patch.object(sound, "MINOR_EFFECTS", True):
            self.assertTrue(sound.cue_sequence([walk], [6])[0])
        hits = {"duration": 6, "timeline": [{"t": 1, "do": "knock-back"}]}
        self.assertEqual([(1, "impact")], sound.cue_sequence([hits], [6])[0][:1])
        close = [dict(hits, duration=2), dict(hits, duration=2)]
        spaced = sound.cue_sequence(close, [2, 2])
        self.assertEqual([(1, "impact")], spaced[0][:1])
        self.assertEqual([], [c for c in spaced[1] if c[0] + 2 - 1 < sound.EFFECT_SPACING],
                         "effects keep their distance across a cut")

    def test_grapple_splash_lands_at_hull_contact(self):
        scene = {"duration": 6, "timeline": [{"t": 1, "do": "grapple", "who": "kraken",
                                            "target": "boat", "duration": 4}]}
        self.assertEqual([(2.28, "splash")], sound.cues(scene))
        self.assertTrue(sound.tense(scene))

    def test_magic_falls_and_growth_are_heard(self):
        scene = {"duration": 6, "transition_in": "whip", "timeline": [
            {"t": 0.5, "do": "effect", "kind": "sparkle", "from": "a"},
            {"t": 2.0, "do": "fall-down", "who": "a"},
            {"t": 3.0, "do": "scale", "who": "a", "scale": 2.0},
            {"t": 3.1, "do": "scale", "who": "b", "scale": 0.5}]}
        self.assertEqual(["thud", "rumble"], [name for _, name in sound.cues(scene)])

    def test_cues_are_capped_spaced_and_inside_the_scene(self):
        scene = {"duration": 3, "timeline": [{"t": 0.1 * i, "do": "effect", "kind": "sparks", "from": "a"}
                                             for i in range(30)]}
        found = sound.cues(scene)
        self.assertLessEqual(len(found), sound.MAX_CUES)
        self.assertTrue(all(b[0] - a[0] >= 0.3 for a, b in zip(found, found[1:])))
        self.assertTrue(all(t < 2.9 for t, _ in found))

    def test_fights_are_tense_and_talks_are_not(self):
        self.assertTrue(sound.tense({"timeline": [{"do": "strike", "who": "a"}]}))
        self.assertFalse(sound.tense({"timeline": [{"do": "talk-to", "who": "a", "target": "b"}]}))

    def test_only_the_visible_walker_gets_two_steps(self):
        scene = {"duration": 6, "camera": [{"t": 0, "frame": ["a"]}], "timeline": [
            {"t": 0, "do": "walk-to", "who": "b", "duration": 3},
            {"t": 1, "do": "walk-to", "who": "a", "duration": 3},
            {"t": 2, "do": "walk-to", "who": "a", "duration": 3}]}
        self.assertEqual([(1.48, "step-stone"), (1.96, "step-stone")], sound.cues(scene))
        self.assertIn((1.48, "step-snow"), sound.cues(dict(scene, setting={"id": "jotunheim"})))

    def test_small_stumble_and_decorative_effects(self):
        scene = {"duration": 6, "narration": "The mouse stumbles and bells ring.", "timeline": [
            {"t": .3, "do": "move", "who": "mushika", "duration": 3},
            {"t": 1.5, "do": "effect", "kind": "dust", "from": "mushika"},
            {"t": 2, "do": "effect", "kind": "shockwave", "from": "a"},
            {"t": 2.1, "do": "effect", "kind": "sparkle", "from": "a"}]}
        self.assertEqual([(1.8, "patter")], sound.cues(scene))
        blast = {"narration": "The boulder explodes.", "timeline": [{"do": "effect", "kind": "burst", "t": 2}]}
        self.assertEqual([(2, "boom")], sound.cues(blast))

    def test_chime_cooldown_cuts_and_silent_inserts(self):
        first = {"duration": 6, "timeline": [{"do": "reveal", "t": 1}, {"do": "lift-veil", "t": 2},
                                            {"do": "fall", "t": 5.35}]}
        next_scene = {"duration": 6, "timeline": [{"do": "ring-bell", "t": .05}, {"do": "reveal", "t": 1}]}
        third = {"duration": 6, "timeline": [{"do": "reveal", "t": 1}]}
        self.assertEqual([[(1, "chime"), (5.8, "thud")], [], [(1, "chime")]],
                         sound.cue_sequence([first, next_scene, third], [6, 6, 6]))
        self.assertEqual([], sound.cues(dict(third, insert={"start": .5, "duration": 2})))
        self.assertEqual([], sound.cues(dict(third, card={"title": "Title"})))

    def test_halls_and_calm_divine_rooms_have_no_bed(self):
        for place in ("norse-hall", "shrine", "kailash", "unknown"):
            with self.subTest(place=place):
                self.assertEqual((), sound.ambience({"setting": {"id": place},
                                                    "narration": "The lamps were lit during the feast."}))

    def test_story_score_for_race_flight_and_revelation(self):
        saved = Path(__file__).resolve().parents[2] / "ref" / "ganesha-race-2.episode.json"
        scenes = json.loads(saved.read_text())["scenes"] if saved.is_file() else [
            {"id": "s10", "narration": "Whoever circles the world first takes the fruit."},
            {"id": "s12", "narration": "The peacock beats its wings and lifts above the white peaks."},
            {"id": "s18", "narration": "He bows to his seated parents and circles them."},
            {"id": "s20", "narration": "The hall is quieter than he expected."},
        ]
        score = dict(zip((scene["id"] for scene in scenes), sound.moods(scenes)))
        self.assertEqual(["tense", "epic", "wonder", "wonder"], [score[s] for s in ("s10", "s12", "s18", "s20")])
        self.assertEqual("wonder", sound.mood({"props": [{"id": "gift", "divine": True}],
                         "actors": [{"id": "a", "holding": "gift"}], "timeline": [{"do": "give", "who": "a"}]}))
        self.assertEqual(["epic", "epic"], sound.moods([
            {"sequence": {"id": "journey", "headline": "Flight across the sea"}}, {"sequence": {"id": "journey"}},
        ]))

    def test_the_music_follows_the_scene(self):
        self.assertEqual("epic", sound.mood({"timeline": [{"do": "strike", "who": "a"}]}))
        self.assertEqual("triumph", sound.mood({"key": {"pattern": "triumph"}, "timeline": []}))
        self.assertEqual("triumph", sound.mood({"card": {"title": "x"}}))
        self.assertEqual("sad", sound.mood({"timeline": [{"do": "emote", "who": "a", "emotion": "sad"}]}))
        self.assertEqual("mystery", sound.mood({"setting": {"id": "underworld"}, "timeline": []}))
        self.assertEqual("calm", sound.mood({"setting": {"id": "palace"}, "timeline": []}))

    def test_music_holds_a_mood_until_the_story_turns(self):
        calm = {"timeline": []}
        sad = {"timeline": [{"do": "emote", "who": "a", "emotion": "sad"}]}
        strike = {"timeline": [{"do": "strike", "who": "a"}], "key": {"pattern": "strike"}}
        self.assertEqual(["calm", "calm", "calm"], sound.moods([calm, sad, calm]), "one sad scene is not a new piece")
        self.assertEqual(["calm", "sad", "sad"], sound.moods([calm, sad, sad]))
        self.assertEqual(["calm", "epic", "calm"], sound.moods([calm, strike, calm]), "the climax keeps its own")

    def test_recording_variants_are_found_in_turn(self):
        with tempfile.TemporaryDirectory() as folder:
            for name in ("impact-1.ogg", "impact-2.ogg", "impact-big.ogg", "thud.wav", "notes.txt"):
                (Path(folder) / name).write_bytes(b"x")
            self.assertEqual(["impact-1.ogg", "impact-2.ogg"], [f.name for f in sound.recordings(folder, "impact")])
            self.assertEqual("thud.wav", sound.recording(folder, "thud").name)
            self.assertIsNone(sound.recording(folder, "gasp"))

    def test_switched_off_for_comparisons(self):
        with unittest.mock.patch.dict("os.environ", {"SOUND_EFFECTS": "0"}):
            self.assertFalse(sound.enabled())


@unittest.skipUnless(shutil.which("ffmpeg"), "needs ffmpeg")
class RenderTests(unittest.TestCase):
    def test_documentary_mixes_only_the_hand_picked_wind_recording(self):
        beat = {"id": "hook", "say": "A cold wind sweeps the mountain.", "sound": {"name": "wind"}}
        scene = {"id": "hook", "narration": beat["say"], "duration": 8.0, "setting": {"id": "mountains"}}
        episode = {"documentary": True, "scenes": [scene]}
        compile_topic.place_sounds([scene], {"hook": ["hook"]}, {"hook": compile_topic.sound_spec(beat)})

        with tempfile.TemporaryDirectory() as folder, \
                unittest.mock.patch.object(sound, "PLACEHOLDERS", False), \
                unittest.mock.patch.object(sound, "_convert", wraps=sound._convert) as convert, \
                unittest.mock.patch.object(sound, "ambience_loop", wraps=sound.ambience_loop) as ambience_loop, \
                unittest.mock.patch.object(sound, "place", wraps=sound.place) as place:
            self.assertEqual(([], []), quality_gate.sound_report(episode))
            work = Path(folder)
            remotion_render.mix_episode_audio(episode, [None], work, "ffmpeg")
            ambience_loop.assert_not_called()

            effects = [clip for clip in place.call_args.args[1] if clip.path.name.startswith("sfx-")]
            self.assertEqual(1, len(effects))
            effect = effects[0]
            self.assertEqual((0.3, 6.0, sound.LONG_FADE), (effect.at, effect.end - effect.start, effect.fade))
            sources = [call.args[1][:2] for call in convert.call_args_list if call.args[2] == effect.path]
            self.assertEqual([["-i", str(sound.SOUND_DIR / "wind-1.ogg")]], sources)

    def test_ambience_uses_recordings_and_fallback_is_quieter(self):
        with tempfile.TemporaryDirectory() as folder:
            work = Path(folder)
            for name in sound.AMBIENCES:
                with self.subTest(name=name):
                    real = sound.ambience_recording(name)
                    self.assertIsNotNone(real)
                    path, gain = sound.ambience_loop("ffmpeg", work, name)
                    self.assertGreater(sound.wave_length(path), 8, real)
                    target = sound.VOICE_REFERENCE - sound.AMBIENCE_BELOW_VOICE
                    self.assertAlmostEqual(target, sound.integrated_level("ffmpeg", path, f"volume={gain}"), delta=.3)
            with tempfile.TemporaryDirectory() as missing, unittest.mock.patch.object(sound, "SOUND_DIR", Path(missing)):
                path, gain = sound.ambience_loop("ffmpeg", Path(missing), "wind")
                self.assertAlmostEqual(-62, sound.integrated_level("ffmpeg", path, f"volume={gain}"), delta=1)

    def test_loop_segment_wraps_to_the_head_sample(self):
        with tempfile.TemporaryDirectory() as folder:
            path, _ = sound.ambience_loop("ffmpeg", Path(folder), "sea")

            def samples(filters):
                return subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(path),
                                                "-af", filters, "-f", "s16le", "-"])

            start = sound.wave_length(path) - .1
            tail = samples(f"atrim=start={start}")
            head = samples("atrim=end=0.1")
            self.assertEqual(tail + head, samples(sound.loop_segment(path, start, .2)))

    def test_every_mood_and_ambience_renders_a_bed_of_the_scene_length(self):
        with tempfile.TemporaryDirectory() as folder:
            for i, (name, place) in enumerate([("calm", "norse-hall"), ("tense", "mountains"), ("triumph", "sea"),
                                               ("sad", "forest"), ("mystery", "underworld"), ("calm", "riverbank")]):
                scene = {"setting": {"id": place, "time": "night"}, "timeline": []}
                with unittest.mock.patch.object(sound, "mood", return_value=name):
                    path, mood = sound.bed("ffmpeg", Path(folder), i, 6, 3.0 * i, 3.0, scene)
                length = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of",
                                               "csv=p=0", str(path)], capture_output=True, text=True).stdout)
                self.assertAlmostEqual(3.0, length, 1, name)
                stats = subprocess.run(["ffmpeg", "-i", str(path), "-af", "volumedetect", "-f", "null", "-"],
                                       capture_output=True, text=True).stderr
                self.assertGreater(float(stats.split("max_volume:")[1].split("dB")[0]), -45, name)

    def test_every_sound_renders_and_is_audible(self):
        with tempfile.TemporaryDirectory() as folder:
            with unittest.mock.patch.object(sound, "SOUND_DIR", Path(folder)):
                library = sound.render("ffmpeg", Path(folder))
            self.assertEqual(set(sound.SOUNDS) | {f"accent:{name}" for name in sound.SOUNDS}, set(library))
            for name in sound.SOUNDS:
                paths, _ = library[name]
                path = paths[0]
                stats = subprocess.run(["ffmpeg", "-i", str(path), "-af", "volumedetect", "-f", "null", "-"],
                                       capture_output=True, text=True).stderr
                peak = float(stats.split("max_volume:")[1].split("dB")[0])
                self.assertGreater(peak, -30, name)


if __name__ == "__main__":
    import unittest.mock  # noqa: F401
    unittest.main()


class EveryPlaceTests(unittest.TestCase):
    def test_every_outdoor_or_story_place_has_life_or_sound(self):
        import re
        root = Path(__file__).parent.parent / "animator"
        places = json.loads((root / "manifest.json").read_text())["settings"]
        ambient = (root / "src/world/ambient.tsx").read_text()
        quiet = {"plain", "lab", "classroom", "home", "space"}
        missing = [k for k in places if k not in quiet and k not in sound.AMBIENCE_FOR and k not in sound.QUIET_PLACES
                   and not re.search('["\']?' + re.escape(k) + '["\']?\\s*:', ambient)]
        self.assertEqual([], missing, "a new place needs an entry in sound.AMBIENCE_FOR or ambient.tsx AMBIENT")


class SeriesEndingMusicTest(unittest.TestCase):
    def test_a_level_holds_until_changed_and_the_end_card_comes_back_up(self):
        scenes = [{"id": "a", "music": "low"}, {"id": "b"}, {"id": "c", "music": "bed"}, {"id": "d", "music": "low"},
                  {"id": "end", "card": {"title": ""}}]
        levels = sound.music_levels(scenes)
        self.assertAlmostEqual(levels[0], sound.MUSIC_LEVELS["low"])
        self.assertAlmostEqual(levels[1], sound.MUSIC_LEVELS["low"])
        self.assertEqual(levels[2], 1.0)
        self.assertEqual(levels[4], 1.0)

    def test_the_legacy_chapter_and_end_card_share_the_calm_cue(self):
        scenes = [{"id": "c1"}, {"id": "c3"}, {"id": "end"}]
        roles = {"c1": "chapter", "c3": "legacy", "end": "end"}
        self.assertEqual(sound.slow_ending(scenes, ["tense", "tense", "tense"], roles), ["tense", "calm", "calm"])
        self.assertEqual(sound.slow_ending(scenes, ["tense"] * 3, {"c1": "chapter", "end": "end"}), ["tense"] * 3)
        self.assertEqual(sound.slow_ending(scenes, ["tense"] * 3, {}), ["tense"] * 3)
