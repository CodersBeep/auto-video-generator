"""The editor's pass on staged topic shots (coverage.py) and the gate rules that back it (quality_gate.py)."""

import json
import unittest
from pathlib import Path

import coverage
import director
import quality_gate

HERE = Path(__file__).resolve().parent
CATALOG = director.manifest()


def face(id, group, duration, shot="close", who="ravi", **fields):
    return {"id": id, "duration": duration, "narration": "A shadow crosses a line on a marble scale.",
            "setting": {"id": "lab", "time": "day"}, "actors": [{"id": who, "at": {"x": 0.5}}], "props": [],
            "timeline": [], "camera": [{"t": 0, "shot": shot, "on": who}], "sequence": {"id": id, "group": group},
            "transition_in": "dissolve", **fields}


def place(id, group, duration, setting="lab", shot="extreme-wide"):
    return {"id": id, "duration": duration, "narration": "The courtyard.", "setting": {"id": setting, "time": "day"},
            "actors": [], "props": [], "timeline": [], "camera": [{"t": 0, "shot": shot}],
            "sequence": {"id": id, "group": group}, "transition_in": "dissolve"}


def edit(*scenes, beats=None):
    episode = {"scenes": list(scenes)}
    coverage.edit(episode, beats or {}, CATALOG)
    return episode["scenes"]


class AboutTest(unittest.TestCase):
    def test_props_icons_and_place(self):
        self.assertEqual(coverage.about_subject("sundial", CATALOG), ("prop", "sundial"))
        self.assertEqual(coverage.about_subject("shadow", CATALOG), ("prop", "sundial"))
        self.assertEqual(coverage.about_subject("watch", CATALOG), ("icon", "watch"))
        self.assertEqual(coverage.about_subject("Place", CATALOG), ("place", None))
        self.assertIsNone(coverage.about_subject("a wobbly feeling", CATALOG))

    def test_a_topic_naming_nothing_drawable_is_turned_away(self):
        topic = {"chapters": [{"beats": [{"id": "b1", "show": {"type": "story", "about": "a wobbly feeling"}}]}]}
        self.assertIn("beat b1: about 'a wobbly feeling'", coverage.about_problems(topic, CATALOG)[0])


class FaceTest(unittest.TestCase):
    beats = {"b1": {"type": "story", "about": "sundial", "subject": "ravi", "say": "A shadow crosses."}}

    def test_a_long_face_cuts_to_what_the_line_is_about(self):
        first, = edit(face("b1a", "b1", 6.0), beats=self.beats)
        keys = first["camera"]
        self.assertEqual(keys[1]["t"], coverage.FACE_MAX)
        self.assertEqual((keys[1]["shot"], keys[1]["on"], keys[1]["ease"]), ("object", "sundial", "cut"))
        self.assertTrue(any(prop["kind"] == "sundial" for prop in first["props"]))

    def test_a_second_look_at_the_same_face_is_a_cutaway_with_a_medallion(self):
        first, second = edit(face("b1a", "b1", 6.0), face("b1b", "b1", 3.0, shot="detail"), beats=self.beats)
        self.assertEqual(second["inset"]["actor"], "ravi")
        self.assertEqual(second["camera"][0]["shot"], "object")
        self.assertEqual(second["camera"][0]["fill"], coverage.DETAIL_FILL)  # the sundial again, closer

    def test_no_face_run_is_left_over_the_gate_limit(self):
        scenes = edit(face("b1a", "b1", 6.0), face("b1b", "b1", 5.0, shot="detail"), beats=self.beats)
        self.assertTrue(all(seconds <= quality_gate.FACE_RUN_MAX for _, seconds, _ in coverage.face_runs(scenes)))


class CuttingTest(unittest.TestCase):
    def test_cuts_inside_a_place_dissolves_between_places(self):
        a, b, c = edit(place("a", "a", 4.0), place("b", "b", 4.0, shot="wide"), place("c", "c", 4.0, setting="desert"))
        self.assertEqual((b["transition_in"], c["transition_in"]), ("cut", "dissolve"))
        self.assertEqual(b["lead"], coverage.LEAD)

    def test_moves_never_repeat_and_scale_with_length(self):
        scenes = edit(place("a", "a", 4.0, shot="wide"), place("b", "b", 8.0, shot="medium"),
                      place("c", "c", 4.0, setting="desert"))
        moves = [scene["camera"][0]["move"] for scene in scenes]
        self.assertTrue(all(x != y for x, y in zip(moves, moves[1:])), moves)
        self.assertGreater(scenes[1]["camera"][0]["push"], scenes[0]["camera"][0]["push"])

    def test_identical_framing_is_varied(self):
        a, b = edit(place("a", "a", 4.0), place("b", "b", 4.0))
        self.assertNotEqual(coverage.framing(a), coverage.framing(b))

    def test_a_number_card_sits_over_its_place(self):
        chapter = {"id": "chapter-c1", "duration": 3.5, "card": {"chapter": True, "title": "One"}}
        number = {"id": "n", "duration": 6.0, "number": {"layout": "full", "value": 19}, "sequence": {"group": "n"}}
        scenes = edit(chapter, place("a", "a", 4.0), number)
        self.assertEqual(scenes[2]["backdrop"], "a")


class GateTest(unittest.TestCase):
    def episode(self, *scenes):
        chapter = {"id": "chapter-c1", "duration": 3.5, "card": {"chapter": True, "title": "One"}}
        return {"scenes": [chapter, *scenes], "topic": {"roles": {"chapter-c1": "chapter"}}}

    def test_a_face_held_past_four_seconds_fails(self):
        found = quality_gate.gate(self.episode(face("a", "a", 3.0), face("b", "b", 2.5, shot="detail")))
        self.assertTrue(any("ravi's face fills the frame for 5.5 s" in problem for problem in found), found)

    def test_a_chapter_with_nothing_moving_fails(self):
        found = quality_gate.gate(self.episode(place("a", "a", 4.0), place("b", "b", 4.0, setting="desert")))
        self.assertTrue(any("nothing that moves" in problem for problem in found), found)

    def test_the_sundial_counts_as_moving(self):
        scene = place("a", "a", 4.0)
        scene["props"] = [{"id": "sundial", "kind": "sundial"}]
        self.assertTrue(quality_gate.moving(scene))

    def test_two_identical_shots_fail(self):
        found = quality_gate.gate(self.episode(place("a", "a", 4.0), place("b", "b", 4.0)))
        self.assertTrue(any("look the same" in problem for problem in found), found)

    def test_the_jaipur_topic_is_edited_and_passes_the_shared_rules(self):
        episode, found = quality_gate.compiled(HERE / "topics" / "jaipur-sundial.json")
        self.assertEqual(found, [])
        self.assertEqual(quality_gate.general_problems(episode), [])
        story = [scene for scene in episode["scenes"] if coverage.is_story(scene)]
        self.assertTrue(any(any(prop["kind"] == "sundial" for prop in scene["props"]) for scene in story))
        self.assertGreater(sum(scene.get("transition_in") == "cut" for scene in episode["scenes"]), 10)


if __name__ == "__main__":
    unittest.main()
