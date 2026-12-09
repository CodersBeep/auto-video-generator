"""Environment accents in the pauses and the sound bridge between places (sound.py). No ffmpeg needed."""

import unittest
from pathlib import Path
from unittest import mock

import sound


def place(pid, time="day", weather="calm", **extra):
    return {"setting": {"id": pid, "time": time, "weather": weather}, "narration": "", "timeline": [], **extra}


LIBRARY = {name: ([Path(f"{name}.wav")], 1.0) for name in
           ("bell", "conch", "horn", "thunder", "crackle", "shimmer", "rumble")}
LIBRARY.update({f"accent:{name}": value for name, value in list(LIBRARY.items())})


class AccentOptionsTest(unittest.TestCase):
    def test_places_have_their_own_distant_sounds(self):
        self.assertEqual(sound.accent_options(place("hindu-temple"), (), "Indian")[:2], ["temple-bell", "bell"])
        self.assertIn("conch", sound.accent_options(place("hindu-temple"), (), "Indian"))
        self.assertIn("horn", sound.accent_options(place("battlefield"), (), "Greek"))
        self.assertNotIn("horn", sound.accent_options(place("battlefield"), (), "Indian"))
        self.assertIn("crackle", sound.accent_options(place("norse-hall")))
        self.assertIn("shimmer", sound.accent_options(place("cosmic-void")))
        self.assertIn("thunder", sound.accent_options(place("forest", weather="rain")))

    def test_the_line_can_call_for_one(self):
        storm = place("village", narration="Then the storm broke over the hills.")
        self.assertEqual(sound.accent_options(storm)[:2], ["distant-thunder", "thunder"])

    def test_cards_and_graphics_have_none(self):
        self.assertEqual(sound.accent_options({"card": {"title": "x"}, "setting": {"id": "hindu-temple"}}), [])


class AccentPlacementTest(unittest.TestCase):
    def test_one_accent_in_a_long_pause_with_a_sound_it_can_play(self):
        scenes = [place("hindu-temple"), place("hindu-temple")]
        speech = [(0.2, 3.0), (4.4, 7.0), (8.6, 11.5)]  # pauses of 1.4 s and 1.6 s
        placed = sound.accents(scenes, [0, 6], [6, 6], speech, [[], []], [(), ()], "Indian", LIBRARY)
        self.assertEqual(placed[0], [(3.1, "accent:bell")])  # temple-bell has no recording here
        self.assertEqual(placed[1], [])  # the next pause is within ACCENT_SPACING

    def test_short_pauses_and_busy_moments_get_none(self):
        scenes = [place("hindu-temple")]
        self.assertEqual(sound.accents(scenes, [0], [6], [(0.2, 3.0), (3.6, 5.0)], [[]], [()], "", LIBRARY), [[]])
        busy = [[(3.5, "boom")]]
        self.assertEqual(sound.accents(scenes, [0], [6], [(0.2, 3.0), (4.4, 5.6)], busy, [()], "", LIBRARY), [[]])

    def test_a_silent_opening_starts_with_the_place(self):
        scenes = [place("norse-hall")]
        placed = sound.accents(scenes, [0], [8], [(2.0, 6.0)], [[]], [("fire",)], "Norse", LIBRARY)
        self.assertEqual(placed, [[(0.25, "accent:crackle")]])

    def test_switch_off(self):
        with mock.patch.object(sound, "ACCENTS_ON", False):
            self.assertEqual(sound.accents([place("hindu-temple")], [0], [6], [(0, 1), (3, 4)], [[]], [()], "", LIBRARY), [[]])


class SoundBridgeTest(unittest.TestCase):
    def graph(self, index, count, surroundings, speech):
        calls = []
        with mock.patch.object(sound, "ambience_loop", side_effect=lambda f, d, name, v: (Path(f"amb-{name}.wav"), 1.0)), \
                mock.patch.object(sound, "loop_segment", return_value="anull"), \
                mock.patch.object(sound, "music_track", return_value=None), \
                mock.patch.object(sound.subprocess, "run", side_effect=lambda args, **kw: calls.append(args)):
            sound.bed("ffmpeg", Path("."), index, count, 10.0, 6.0, place("forest"), "calm",
                      surroundings=surroundings, speech=speech)
        args = calls[-1]
        graph = args[args.index("-filter_complex") + 1].split(";")
        loops = [args[i + 1] for i, a in enumerate(args) if a == "-i" and args[i + 1].startswith("amb-")]
        return dict(zip(loops, graph[1:]))

    def test_the_next_place_rises_before_the_cut(self):
        graph = self.graph(1, 3, ((), ("birds",), ("sea",)), [(0.5, 4.0)])
        self.assertIn("amb-sea.wav", graph)
        self.assertIn(f"clip((t-({6 - sound.BRIDGE:.6f}))/{sound.BRIDGE:.6f},0,1)", graph["amb-sea.wav"])

    def test_an_arriving_place_is_heard_through_the_pause_it_arrives_in(self):
        # Speech windows are scene-local: the previous line ended 0.7 s before the cut, the next starts at 1.2 s.
        graph = self.graph(1, 3, (("birds",), ("sea",), ("sea",)), [(-3.0, -0.7), (1.2, 4.0)])
        self.assertNotIn("max(", graph["amb-sea.wav"])
        self.assertNotIn(f"clip((t-({-0.7 + .04:.6f}))", graph["amb-sea.wav"])

    def test_a_place_that_stays_is_still_gated_in_pauses(self):
        graph = self.graph(1, 3, (("sea",), ("sea",), ("sea",)), [(0.2, 1.5), (2.5, 4.0)])
        self.assertIn(f"clip((t-({1.5 + .04:.6f}))", graph["amb-sea.wav"])

    def test_the_last_scene_bridges_to_nothing(self):
        graph = self.graph(2, 3, (("sea",), ("sea",), ()), [(0.2, 4.0)])
        self.assertEqual(list(graph), ["amb-sea.wav"])


if __name__ == "__main__":
    unittest.main()
