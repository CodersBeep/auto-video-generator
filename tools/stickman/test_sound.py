import shutil
import subprocess
import tempfile
import unittest
import unittest.mock
from pathlib import Path

import sound


class CueTests(unittest.TestCase):
    def test_a_strike_whooshes_then_lands(self):
        scene = {"duration": 5, "timeline": [{"t": 1.0, "do": "strike", "who": "hero"}],
                 "camera": [{"t": 0, "shot": "wide"}, {"t": 1.7, "shot": "close", "shake": 0.7}]}
        self.assertEqual([(1.504, "whoosh"), (1.696, "impact")], sound.cues(scene),
                         "the impact's camera shake is not a second rumble")

    def test_action_layers_match_the_choreography(self):
        cases = [
            ({"do": "strike", "who": "thor", "duration": 1}, [(1.42, "whoosh"), (1.58, "impact"), (1.58, "thunder")]),
            ({"do": "strike", "target": "sword", "duration": 1}, [(1.42, "whoosh"), (1.58, "clang"), (1.58, "impact")]),
            ({"do": "effect", "kind": "shockwave"}, [(1, "boom"), (1, "whoosh")]),
            ({"do": "effect", "kind": "burst"}, [(1, "boom"), (1, "shimmer")]),
            ({"do": "effect", "kind": "beam"}, [(1, "shimmer"), (1, "whoosh")]),
            ({"do": "change-form", "form": "falcon"}, [(1, "shimmer"), (1, "wingbeats")]),
            ({"do": "transform"}, [(1, "shimmer")]),
            ({"do": "shimmer"}, [(1, "shimmer")]),
            ({"do": "costume"}, [(1, "whoosh")]),
            ({"do": "pose", "pose": "fly"}, [(1, "wingbeats")]),
            ({"do": "ride"}, [(1, "hooves"), (1, "wheels")]),
            ({"do": "move", "who": "chariot", "duration": 3}, [(1, "wheels"), (3, "wheels")]),
            ({"do": "move", "who": "goat"}, [(1, "hooves")]),
            ({"do": "open", "who": "gatehouse.gate"}, [(1, "creak")]),
            ({"do": "reveal"}, [(1, "chime"), (1, "swell")]),
            ({"do": "give", "who": "a", "to": "b", "lap": True, "duration": 1}, [(1.4, "swell"), (2, "clink")]),
            ({"do": "eat", "duration": .5}, [(1, "clink"), (1.25, "chew")]),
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
        self.assertEqual([(.1, "conch"), (.5, "bell"), (.9, "horn"), (1.6, "clang")], sound.cues(scene))

    def test_ambience_matches_the_setting_and_holds_through_continue(self):
        for place, options, expected in [
            ("mountains", {}, "wind"), ("forest", {}, "birds"), ("forest", {"time": "night"}, "crickets"),
            ("norse-hall", {}, "fire"), ("riverbank", {}, "stream"), ("sea", {}, "sea"),
            ("plain", {"room": "throne"}, "crowd"), ("plain", {"room": "feast-hall"}, "crowd"),
            ("plain", {"weather": "rain"}, "rain"),
        ]:
            with self.subTest(place=place, options=options):
                self.assertIn(expected, sound.ambience({"setting": {"id": place, **options}}))
        forest = {"setting": {"id": "forest"}, "sequence": {"id": "grove"}}
        sea = {"setting": {"id": "sea"}, "sequence": {"id": "grove"}, "transition_in": "continue"}
        self.assertEqual([("birds",), ("birds",), ("sea",)],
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
        self.assertIn("1-0.683772*min(clip((t-(0.700000))/0.300000", filtergraph)
        self.assertIn("1+1.2*clip(min(clip((t-(0.900000))/2.850000", filtergraph)
        self.assertIn("1-.97*clip", filtergraph)
        self.assertEqual("loudnorm=I=-14:TP=-1:LRA=7", sound.LOUDNESS_TARGET)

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
        self.assertEqual(["whoosh", "chime", "thud", "rumble"], [name for _, name in sound.cues(scene)])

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

    def test_walks_have_footsteps_blows_thunder_and_shocks_gasp(self):
        scene = {"duration": 6, "actors": [{"id": "a"}, {"id": "b"}, {"id": "c"}], "timeline": [
            {"t": 0.2, "do": "walk-to", "who": "a", "target": "b", "duration": 1.3},
            {"t": 2.0, "do": "effect", "kind": "burst", "from": "b"},
            {"t": 3.0, "do": "emote", "who": "c", "emotion": "shock"},
            {"t": 4.0, "do": "eat", "who": "a"}]}
        names = [name for _, name in sound.cues(scene)]
        self.assertEqual(3, names.count("step-stone"), "a step every 0.42 s of a 1.3 s walk")
        snowy = dict(scene, setting={"id": "giant-hall"})
        self.assertIn("step-snow", [name for _, name in sound.cues(snowy)], "feet crunch in the giants' snow")
        self.assertNotIn("thunder", names, "a happy burst is not a thunderclap")
        fight = dict(scene, timeline=scene["timeline"] + [{"t": 1.9, "do": "knock-back", "who": "b"}])
        self.assertIn("thunder", [name for _, name in sound.cues(fight)], "a blow's lightning brings thunder")
        self.assertEqual(1, [n for _, n in sound.cues(dict(scene, timeline=[
            {"t": 0.5 * i, "do": "emote", "who": "c", "emotion": "fear"} for i in range(4)]))].count("crowd-gasp"))
        self.assertIn("crowd-gasp", names, "three people on screen gasp together")
        self.assertEqual(2, names.count("chew"))

    def test_the_music_follows_the_scene(self):
        self.assertEqual("tense", sound.mood({"timeline": [{"do": "strike", "who": "a"}]}))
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
        self.assertEqual(["calm", "tense", "calm"], sound.moods([calm, strike, calm]), "the climax keeps its own")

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
            self.assertEqual(set(sound.SOUNDS), set(library))
            for name, (paths, _) in library.items():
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
        import json, pathlib, re
        root = pathlib.Path(__file__).parent.parent / "animator"
        places = json.load(open(root / "manifest.json"))["settings"]
        ambient = (root / "src/world/ambient.tsx").read_text()
        quiet = {"plain", "lab", "classroom", "home", "space"}
        missing = [k for k in places if k not in quiet and k not in sound.AMBIENCE_FOR
                   and not re.search('["\']?' + re.escape(k) + '["\']?\\s*:', ambient)]
        self.assertEqual([], missing, "a new place needs an entry in sound.AMBIENCE_FOR or ambient.tsx AMBIENT")
