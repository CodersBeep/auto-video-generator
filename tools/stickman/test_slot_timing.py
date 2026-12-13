import unittest

import slot_timing


class RebalanceTest(unittest.TestCase):
    def test_pictures_that_fit_are_left_alone(self):
        starts, end = slot_timing.rebalance([0.0, 2.0, 4.1], 6.5, [1.5, 3.0, 6.0], 1.8)
        self.assertEqual(starts, [0.0, 2.0, 4.1])
        self.assertEqual(end, 6.5)

    def test_a_short_picture_borrows_from_the_one_before(self):
        # The middle picture lasts 1.4 s; the first has time to spare, so the line keeps its length.
        starts, end = slot_timing.rebalance([0.0, 2.6, 4.0], 6.2, [1.5, 3.0, 5.0], 1.8)
        self.assertEqual(end, 6.2)
        lengths = [b - a for a, b in zip(starts, starts[1:] + [end])]
        self.assertTrue(all(length >= 1.8 - 1e-6 for length in lengths), lengths)
        self.assertEqual(starts[0], 0.0)

    def test_a_reveal_borrows_from_the_picture_after(self):
        # The first picture's page sweep ends at 2.6 s, after its planned cut at 2.0 s.
        starts, end = slot_timing.rebalance([0.0, 2.0, 4.5], 7.0, [2.6, 4.0, 6.5], 1.8)
        self.assertGreaterEqual(starts[1], 2.6)
        self.assertGreaterEqual(starts[2] - starts[1], 1.8)
        self.assertEqual(end, 7.0)

    def test_a_line_too_short_for_all_its_pictures_grows_at_its_end(self):
        starts, end = slot_timing.rebalance([0.0, 1.2, 2.4], 3.6, [1.0, 2.0, 3.0], 1.8)
        self.assertEqual(starts, [0.0, 1.8, 3.6])
        self.assertEqual(end, 5.4)

    def test_moved_cuts_land_in_the_silence_between_words(self):
        starts, _ = slot_timing.rebalance([0.0, 1.5, 4.0], 6.0, [1.0, 3.0, 5.5], 1.8,
                                          snaps=[(1.25, 0.1), (1.95, 0.08), (2.4, 0.1)])
        self.assertEqual(starts[1], 1.95)

    def test_a_snap_never_breaks_the_minimum(self):
        starts, end = slot_timing.rebalance([0.0, 1.5, 4.0], 6.0, [1.0, 3.0, 5.5], 1.8, snaps=[(1.6, 0.1)])
        self.assertEqual(starts[1], 1.8)


class ResliceTest(unittest.TestCase):
    def test_words_go_to_the_picture_on_screen_and_become_local(self):
        words = [[0.0, 0.3, "In"], [0.35, 0.8, "June"], [1.9, 2.3, "the"], [2.35, 2.9, "press"]]
        out = slot_timing.reslice_words(words, [0.0, 2.0])
        self.assertEqual([w[2] for w in out[0]], ["In", "June", "the"])
        self.assertEqual(out[1], [[0.35, 0.9, "press"]])


class LinesTest(unittest.TestCase):
    def scene(self, sid, words, duration, **extra):
        return {"id": sid, "picture_slot": True, "narration": " ".join(w[2] for w in words), "words": words,
                "duration": duration, **extra}

    def test_a_short_slice_is_cut_again_and_its_voice_resliced(self):
        scenes = [
            self.scene("a", [[0.0, 0.4, "Indira"], [0.45, 1.0, "Gandhi"], [1.05, 1.5, "declared"]], 1.6),
            self.scene("b", [[0.0, 0.5, "the"], [0.55, 1.1, "Emergency"]], 1.2),
            self.scene("c", [[0.0, 0.5, "that"], [0.55, 1.2, "night."]], 1.9),
        ]
        slices = {0: ("take.wav", 10.0, 11.6), 1: ("take.wav", 11.6, 12.8), 2: ("take.wav", 12.8, 14.5)}
        cut = []
        lengths = {0: 1.6, 1: 1.2}
        log = slot_timing.rebalance_lines(scenes, [(0, 2)], slices, minimum=1.8, fits=(), ffmpeg="ffmpeg",
                                          voices=["v0.mp3", "v1.mp3", "v2.mp3"], lengths=lengths,
                                          slicer=lambda ffmpeg, take, cuts, paths: cut.append((take, cuts, paths)))
        self.assertTrue(log)
        self.assertTrue(all(s["duration"] >= 1.8 - 1e-6 for s in scenes), [s["duration"] for s in scenes])
        self.assertEqual(lengths, {0: scenes[0]["duration"], 1: scenes[1]["duration"]})
        take, cuts, paths = cut[0]
        self.assertEqual((take, paths), ("take.wav", ["v0.mp3", "v1.mp3", "v2.mp3"]))
        self.assertEqual(cuts[0], 10.0)
        self.assertEqual(cuts[-1], 14.5)
        spoken = [w[2] for s in scenes for w in s["words"]]
        self.assertEqual(spoken, ["Indira", "Gandhi", "declared", "the", "Emergency", "that", "night."])
        for s in scenes:
            self.assertEqual(s["narration"], " ".join(w[2] for w in s["words"]))
            self.assertTrue(all(0 <= w[0] < s["duration"] for w in s["words"]))

    def test_a_reveal_need_is_measured_from_the_words(self):
        def page_sweep(scene):
            spoken = {w[2]: w[0] for w in scene["words"]}
            if "Emergency" in spoken:
                scene["duration"] = max(scene["duration"], spoken["Emergency"] + 1.2)
            return []

        scenes = [
            self.scene("a", [[0.0, 0.5, "the"], [0.55, 1.1, "Emergency"]], 1.9),
            self.scene("b", [[0.0, 0.5, "began"], [0.55, 1.0, "that"], [1.05, 1.5, "night."]], 2.4),
        ]
        slices = {0: ("take.wav", 0.0, 1.9), 1: ("take.wav", 1.9, 4.3)}
        slot_timing.rebalance_lines(scenes, [(0, 1)], slices, minimum=1.8, fits=(page_sweep,), ffmpeg="ffmpeg")
        self.assertGreaterEqual(scenes[0]["duration"], 0.55 + 1.2 - 1e-6)
        self.assertGreaterEqual(scenes[1]["duration"], 1.8 - 1e-6)

    def test_lines_with_other_shots_are_not_touched(self):
        scenes = [self.scene("a", [[0.0, 0.4, "One"]], 1.0), {"id": "b", "narration": "two", "duration": 1.0}]
        slices = {0: ("take.wav", 0.0, 1.0), 1: ("take.wav", 1.0, 2.0)}
        self.assertEqual(slot_timing.rebalance_lines(scenes, [(0, 1)], slices, minimum=1.8, fits=(), ffmpeg="f"), [])
        self.assertEqual(scenes[0]["duration"], 1.0)


if __name__ == "__main__":
    unittest.main()
