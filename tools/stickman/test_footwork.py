import unittest

import footwork


def scene(timeline, actors=None, props=None, camera=None):
    return {"id": "s1", "duration": 5,
            "actors": actors or [{"id": "rama", "at": "left"}, {"id": "sita", "at": "right"}],
            "props": props or [], "timeline": timeline, "camera": camera or [{"t": 0, "shot": "wide"}]}


class HoldStillTest(unittest.TestCase):
    def test_a_walk_to_someone_is_dropped(self):
        s = scene([{"t": 0.5, "do": "walk-to", "who": "rama", "target": "sita"},
                   {"t": 2.5, "do": "talk-to", "who": "rama", "target": "sita"}])
        self.assertTrue(footwork.hold_still(s))
        self.assertEqual(["talk-to"], [cue["do"] for cue in s["timeline"]])
        self.assertEqual("left", s["actors"][0]["at"])  # talking needs no contact: Rama stays where he stood

    def test_a_walk_before_a_gift_starts_beside_the_receiver(self):
        s = scene([{"t": 0.5, "do": "walk-to", "who": "rama", "target": "sita"},
                   {"t": 2.5, "do": "give", "who": "rama", "target": "sita"}])
        footwork.hold_still(s)
        self.assertEqual(["give"], [cue["do"] for cue in s["timeline"]])
        rama = s["actors"][0]
        self.assertLess(rama["at"]["x"], 0.78)  # beside Sita (right is 0.77), on the side he came from
        self.assertGreater(rama["at"]["x"], 0.6)
        self.assertEqual("sita", rama["facing"])

    def test_a_procession_treading_in_place_is_dropped(self):
        s = scene([{"t": 0, "do": "move", "who": "rama", "path": "line", "to": {"x": 0.3}, "stride": 0.1,
                    "duration": 5, "ease": "linear"}])
        footwork.hold_still(s)
        self.assertEqual([], s["timeline"])
        self.assertEqual(0.05, s["camera"][0]["push"])  # nothing moves now: the camera moves in instead

    def test_flight_falls_and_riders_keep_moving(self):
        actors = [{"id": "rama", "at": "left", "on": "chariot"}, {"id": "garuda", "at": "right", "pose": "fly"},
                  {"id": "sita", "at": "center"}]
        timeline = [{"t": 0, "do": "move", "who": "rama", "to": "right"},
                    {"t": 0, "do": "move", "who": "garuda", "to": "left"},
                    {"t": 0, "do": "move", "who": "sita", "to": {"x": 0.5, "y": 0.3}, "path": "arc"},
                    {"t": 1, "do": "move", "who": "sita", "to": "left", "path": "fall"}]
        s = scene([dict(cue) for cue in timeline], actors=actors)
        self.assertFalse(footwork.hold_still(s))
        self.assertEqual(timeline, s["timeline"])

    def test_a_charge_into_a_blow_stays(self):
        s = scene([{"t": 0.5, "do": "run-to", "who": "rama", "target": "sita"},
                   {"t": 1.6, "do": "strike", "who": "rama", "target": "sita"}])
        self.assertFalse(footwork.hold_still(s))
        self.assertEqual(2, len(s["timeline"]))

    def test_a_run_with_no_blow_is_dropped(self):
        s = scene([{"t": 0.5, "do": "run-to", "who": "rama", "target": "sita"}])
        self.assertTrue(footwork.hold_still(s))
        self.assertEqual([], s["timeline"])

    def test_graphics_are_left_alone(self):
        episode = {"scenes": [{**scene([{"t": 0.5, "do": "walk-to", "who": "rama", "target": "sita"}]),
                               "graphic": {"type": "map"}},
                              {**scene([{"t": 0.5, "do": "walk-to", "who": "rama", "target": "sita"}]), "id": "s2"}]}
        self.assertEqual(["s2"], footwork.stage(episode))
        self.assertEqual(1, len(episode["scenes"][0]["timeline"]))


if __name__ == "__main__":
    unittest.main()
