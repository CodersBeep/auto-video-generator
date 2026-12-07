"""Shot and symbol table fixes from the Hanuman review (phase 4): no chest for a body, no saw for a verb, no cobra for
time, an object shot only for a thing the line names, body-part details that show the part, a gesture for each figure."""
import unittest

import director
import hero
import patterns
import shotlist

CATALOG = director.manifest()
CAST = {
    "hanuman": {"rig": "man", "head": "monkey", "name": "Hanuman", "major": True},
    "hanuman-child": {"rig": "child", "head": "monkey", "name": "Hanuman as a child", "major": True},
    "brahma": {"rig": "man", "name": "Brahma", "major": True},
    "indra": {"rig": "man", "name": "Indra", "major": True},
    "villager-child": {"rig": "child", "name": "Village child", "extra": True},
}


def shots(narration, given=None, previous=None, before=""):
    scene = {"id": "s1", "narration": narration, "duration": 6.0, "setting": {"id": "hindu-temple", "time": "day"},
             "actors": [{"id": "hanuman", "at": {"x": 0.5}}], "props": [], "timeline": [], "camera": [], "looks": {},
             "sequence": {"id": "x", "purpose": "x", "cast": ["hanuman"]}}
    if given:
        scene["shots"] = given
    return shotlist.plan(scene, CAST, CATALOG, previous, before)


class WordSenseTests(unittest.TestCase):
    def test_saw_is_a_prop_only_after_a_determiner(self):
        for line in ("Hanuman saw the sun as a ripe fruit.", "Jambavan, who once leapt for the sun, saw him sitting apart."):
            self.assertFalse(patterns.word_is_thing("saw", line, line.index("saw")), line)
        line = "He picked up the saw and began to cut."
        self.assertTrue(patterns.word_is_thing("saw", line, line.index("saw")))

    def test_chest_is_a_body_unless_the_line_is_about_treasure(self):
        for line in ("Breath returned to the small chest.", "He touched his chest as the strength returned.",
                     "He gathered a deep breath into his chest."):
            self.assertFalse(patterns.word_is_thing("chest", line, line.index("chest")), line)
        line = "A locked chest lay in the cave."
        self.assertTrue(patterns.word_is_thing("chest", line, line.index("chest")))

    def test_the_director_does_not_add_a_saw_or_chest_for_those_lines(self):
        import extras
        for line in ("On that morning the hungry child Hanuman saw the sun as a ripe red fruit.",
                     "Hanuman's eyes widened, and he touched his chest as the strength returned."):
            scene = {"id": "s1", "setting": {"id": "hindu-temple"}, "actors": [{"id": "hanuman", "at": {"x": 0.5}}],
                     "props": [], "timeline": []}
            self.assertEqual([], extras.named_props(scene, line, CATALOG), line)


class ObjectNamedTests(unittest.TestCase):
    def test_a_rope_is_a_rope_never_a_cobra(self):
        thing = shotlist.object_at("The rope slipped away.")
        self.assertEqual("hemp-rope", thing[2])

    def test_the_ocean_is_a_place_not_a_wave_icon(self):
        self.assertIsNone(shotlist.object_at("He carried his strength across the ocean."))

    def test_a_chest_the_line_never_names_is_not_shown(self):
        plan = shots("The child opened his eyes.", [{"type": "object", "subject": "chest"}])[0]
        self.assertNotEqual("object", plan["type"])
        self.assertTrue(plan["subject"] is None or plan["subject"][0] == "person")

    def test_a_cobra_for_years_passing_becomes_the_place(self):
        plan = shots("Years passed in the quiet forest.", [{"type": "object", "subject": "snake"}])[0]
        self.assertEqual("place", plan["type"])

    def test_a_thing_named_in_the_line_before_may_be_shown(self):
        plan = shots("It glowed in the dark.", [{"type": "object", "subject": "chest"}],
                     before="Deep in the cave lay a locked chest.")[0]
        self.assertEqual("object", plan["type"])

    def test_the_whole_video_check_names_a_shot_whose_prop_is_unnamed(self):
        episode = {"cast": CAST, "scenes": [
            {"id": "a", "narration": "The child opened his eyes.", "shot_kind": "object", "props": [{"id": "chest", "kind": "chest"}]},
            {"id": "b", "narration": "Indra lifted the mace.", "shot_kind": "object", "props": [{"id": "mace", "kind": "mace"}]}]}
        self.assertEqual([("a", "chest")], shotlist.unnamed_objects(episode))


class BodyPartTests(unittest.TestCase):
    def test_opened_his_eyes_is_the_childs_eyes(self):
        plan = shots("The child opened his eyes.")[0]
        self.assertEqual(("detail", ("person", "hanuman-child"), "eyes"), (plan["type"], plan["subject"], plan["part"]))

    def test_his_own_hands_with_no_name_follows_the_person_before(self):
        previous = ("character", ("hanuman",), "medium")
        plan = shots("He looked down at his own hands, puzzled.", previous=previous)[0]
        self.assertEqual(("detail", ("person", "hanuman"), "hand"), (plan["type"], plan["subject"], plan["part"]))

    def test_the_detail_scene_frames_that_part(self):
        episode = {"format": "story", "cast": CAST, "scenes": [
            {"id": "s1", "narration": "The child opened his eyes.", "duration": 4, "setting": {"id": "hindu-temple"},
             "actors": [], "props": [], "timeline": [], "camera": [], "looks": {},
             "sequence": {"id": "s1", "purpose": "x", "cast": []}}]}
        self.assertEqual({"s1": ["s1a"]}, shotlist.expand(episode, CATALOG, lambda look: True))
        built = episode["scenes"][0]
        self.assertEqual("hanuman-child.eyes", built["camera"][0]["on"])
        self.assertEqual("hanuman-child", built["actors"][0]["id"])


class GestureTests(unittest.TestCase):
    def test_a_praying_line_gives_a_praying_gesture(self):
        item = shots("Hanuman prayed quietly at dawn.", [{"type": "character", "subject": "hanuman"}])[0]
        self.assertEqual("pray", item["gesture"])

    def test_a_fearful_line_gives_a_recoil(self):
        item = shots("Indra trembled in fear.", [{"type": "character", "subject": "indra"}])[0]
        self.assertEqual("recoil", item["gesture"])

    def test_every_figure_of_a_line_up_gets_a_gesture_staggered(self):
        scene = {"id": "s9", "narration": "The gods bowed before the child.", "setting": {"id": "heaven"},
                 "actors": [{"id": cid, "at": {"x": 0.2 + 0.2 * i}, "pose": "stand"} for i, cid in enumerate(("indra", "brahma", "hanuman"))],
                 "props": [], "timeline": [], "camera": [{"t": 0, "shot": "medium"}]}
        self.assertEqual(3, hero.gestures(scene))
        cues = scene["timeline"]
        self.assertEqual({"bow"}, {cue["do"] for cue in cues})
        self.assertEqual(3, len({cue["t"] for cue in cues}))
        self.assertEqual(0, hero.gestures(scene))  # nobody is given a second one

    def test_seated_and_fighting_figures_are_left_alone(self):
        scene = {"id": "s9", "narration": "The gods fought and prayed.", "setting": {"id": "heaven"},
                 "actors": [{"id": "indra", "at": {"x": 0.3}}, {"id": "brahma", "at": {"x": 0.6}}], "props": [],
                 "timeline": [], "camera": []}
        self.assertEqual(0, hero.gestures(scene))


if __name__ == "__main__":
    unittest.main()
