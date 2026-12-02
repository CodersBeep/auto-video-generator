import copy
import unittest

import director
import verbs

CATALOG = director.manifest()


def scene(narration_props, actors=None, timeline=None, duration=5):
    return {"id": "s", "duration": duration, "setting": {"id": "palace"},
            "actors": actors or [{"id": "pandora", "at": "center-left"}],
            "props": narration_props, "timeline": timeline or [], "camera": [{"t": 0, "shot": "medium"}]}


class VerbTests(unittest.TestCase):
    def test_adjectives_and_intransitives_do_not_act(self):
        for line in ("Pandora's story begins with a rule: a closed box stays closed.",
                     "She lives among columns, with a sealed box placed in her care.",
                     "The door stays closed."):
            self.assertIsNone(verbs.find_verb(line), line)

    def test_a_choice_a_warning_or_a_denial_is_not_acted(self):
        for line in ("Pandora must decide: obey the warning, or lift the lid just a little.",
                     "He told her never to open the box.", "She wants to open the jar."):
            self.assertIsNone(verbs.find_verb(line), line)
        self.assertEqual("open", verbs.find_verb("She lifts the lid, and dark shapes pour out.")[0])

    def test_shutting_the_lid_closes_it_from_open_with_the_box_in_frame(self):
        s = scene([{"id": "box", "kind": "box", "at": "center"}],
                  timeline=[{"t": 2.0, "do": "nod", "who": "pandora"}, {"t": 1, "do": "emote", "who": "pandora",
                                                                       "emotion": "fear"}])
        line = "Only hope stays behind, because she shuts the lid in time."
        self.assertEqual("close", verbs.act_line(s, line, {}, CATALOG))
        dos = [a["do"] for a in s["timeline"]]
        self.assertIn("close", dos)
        self.assertNotIn("nod", dos)
        self.assertIn("emote", dos)
        self.assertEqual("open", s["props"][0]["state"]["lid"])
        self.assertTrue(any(k.get("frame") == ["pandora", "box"] for k in s["camera"]))

    def test_opening_releases_what_pours_out(self):
        s = scene([{"id": "jar", "kind": "jar", "at": "far-right"}])
        line = "She lifts the lid, and dark shapes pour out over the roofs."
        self.assertEqual("open", verbs.act_line(s, line, {}, CATALOG))
        dos = [a["do"] for a in s["timeline"]]
        self.assertEqual(["reach", "open", "effect"], dos)  # spoken early: no time to walk, so she starts beside it
        self.assertAlmostEqual(1160 / 1280 - 0.07, s["actors"][0]["at"]["x"], places=2)
        late = scene([{"id": "jar", "kind": "jar", "at": "far-right"}], duration=7)
        verbs.act_line(late, "After a long night of whispers and doubt, at last she lifts the lid.", {}, CATALOG)
        self.assertEqual("walk-to", late["timeline"][0]["do"])
        self.assertEqual("lifts", s["key"]["word"])

    def test_a_scene_that_already_acts_the_verb_is_left_alone(self):
        s = scene([{"id": "box", "kind": "box", "at": "center"}],
                  timeline=[{"t": 1, "do": "open", "who": "box.lid"}])
        before = copy.deepcopy(s)
        self.assertIsNone(verbs.act_line(s, "She opens the box.", {}, CATALOG))
        self.assertEqual(before, s)

    def test_giving_needs_a_receiver_and_frames_both(self):
        actors = [{"id": "kubera", "at": "left", "holding": "gold"}, {"id": "ganesha", "at": "right"}]
        s = scene([{"id": "gold", "kind": "coin-pile", "at": "left"}], actors=actors)
        self.assertEqual("give", verbs.act_line(s, "Kubera hands the gold to Ganesha.", {}, CATALOG))
        self.assertEqual(["kubera", "ganesha"], next(k["frame"] for k in s["camera"] if k.get("frame")))
        alone = scene([{"id": "gold", "kind": "coin-pile", "at": "left"}], actors=actors[:1])
        self.assertIsNone(verbs.act_line(alone, "Kubera hands the gold over.", {}, CATALOG))

    def test_nothing_to_act_on_means_no_change(self):
        s = scene([])
        self.assertIsNone(verbs.act_line(s, "Thor picks the hammer up.", {}, CATALOG))
        self.assertEqual([], s["timeline"])


class LineCastAndBodyTests(unittest.TestCase):
    def test_names_inside_words_do_not_make_a_line_hypothetical(self):
        for line, action in (("In a grove, Orpheus strums his lyre.", "play"), ("Orpheus kneels beside her.", "kneel"),
                             ("Maya walks toward the gate.", "move"), ("Pandora must decide: obey, or lift the lid.", None)):
            found = verbs.find_verb(line)
            self.assertEqual(action, found and found[0], line)

    def test_everyone_the_line_names_is_put_in_the_scene(self):
        cast = {"hades": {"rig": "man"}, "eurydice": {"rig": "woman"}, "orpheus": {"rig": "man"},
                "cerberus": {"creature": "wolf"}}
        s = scene([], actors=[{"id": "hades", "at": "center"}])
        added = verbs.cast_line(s, "Hades raises a hand toward Eurydice, and Cerberus growls.", cast)
        self.assertEqual(["eurydice"], added, "a creature is a prop, left to the staging")
        self.assertNotEqual("center", s["actors"][1]["at"])
        self.assertEqual([], verbs.cast_line(scene([]), "Athena's shield gleams.", {"athena": {"rig": "woman"}}),
                         "a possessive names her shield, not her")

    def test_the_object_a_line_has_someone_use_goes_in_their_hand(self):
        s = scene([{"id": "thing", "kind": "shield", "at": "center-right"}],
                  actors=[{"id": "perseus", "at": "left"}])
        self.assertEqual("hold-up", verbs.act_line(s, "Perseus raises his polished shield.", {}, CATALOG))
        self.assertEqual("thing", s["actors"][0]["holding"])
        lyre = scene([], actors=[{"id": "orpheus", "at": "left"}])
        self.assertEqual("play", verbs.act_line(lyre, "In a grove, Orpheus strums his lyre.", {}, CATALOG))
        self.assertEqual("lyre", next(p["kind"] for p in lyre["props"] if p["id"] == lyre["actors"][0]["holding"]))

    def test_body_verbs_act_and_aim_at_who_the_line_names(self):
        s = scene([], actors=[{"id": "orpheus", "at": "left"}, {"id": "eurydice", "at": "right"}])
        self.assertEqual("look-at", verbs.act_line(s, "Orpheus turns and reaches as Eurydice drifts back.", {},
                                                   CATALOG))
        self.assertEqual("eurydice", next(a for a in s["timeline"] if a["do"] == "look-at")["target"])
        self.assertTrue(any(k.get("frame") == ["orpheus", "eurydice"] for k in s["camera"]))
        walk = scene([], actors=[{"id": "orpheus", "at": "left"}, {"id": "cerberus", "at": "right"}])
        verbs.act_line(walk, "Orpheus walks past the gate, where a huge dog growls.", {}, CATALOG)
        self.assertEqual({"do": "move", "to": "right"}, {k: walk["timeline"][0][k] for k in ("do", "to")},
                         "no one named: he crosses the frame instead of walking into the dog")
        kneel = scene([], actors=[{"id": "orpheus", "at": "left"}])
        self.assertEqual("kneel", verbs.act_line(kneel, "Orpheus kneels beside her.", {}, CATALOG))


class MoreVerbTests(unittest.TestCase):
    def test_lines_from_the_batch_find_their_verb(self):
        for line, action in (("Pandora throws back the lid, and a swarm bursts out.", "open"),
                             ("Pandora rips the lid open.", "open"),
                             ("Kubera pours out his gold coins onto the floor.", "drop"),
                             ("Thor tears off the veil and seizes Mjolnir.", "pick-up"),
                             ("Savitri follows at a distance.", "move"),
                             ("Orpheus falls to his knees beside her.", "kneel"),
                             ("Bhima strikes the demon.", "strike")):
            found = verbs.find_verb(line)
            self.assertEqual(action, found and found[0], line)

    def test_the_doer_is_who_the_verbs_clause_names(self):
        s = scene([], actors=[{"id": "eurydice", "at": "center"}, {"id": "orpheus", "at": "far-right"}])
        self.assertEqual("kneel", verbs.act_line(s, "Eurydice dies in the grass, and Orpheus falls to his knees "
                                                    "beside her.", {}, CATALOG))
        kneel = next(a for a in s["timeline"] if a["do"] == "kneel")
        self.assertEqual("orpheus", kneel["who"])
        self.assertLess(abs(s["actors"][1]["at"]["x"] - 0.5), 0.15, "he kneels beside her, not across the frame")

    def test_following_walks_after_the_person_named(self):
        s = scene([], actors=[{"id": "yama", "at": "left"}, {"id": "savitri", "at": "right"}])
        verbs.act_line(s, "Yama carries the soul south, and Savitri follows at a distance.", {}, CATALOG)
        walk = next(a for a in s["timeline"] if a["do"] == "walk-to")
        self.assertEqual(("savitri", "yama"), (walk["who"], walk["target"]))

    def test_a_strike_turns_to_its_target_and_the_target_reels(self):
        s = scene([], actors=[{"id": "bhima", "at": "left"}, {"id": "demon", "at": "right"}])
        self.assertEqual("strike", verbs.act_line(s, "Bhima strikes the demon down.", {}, CATALOG))
        self.assertEqual("demon", s["actors"][0]["facing"])
        self.assertTrue(any(a["do"] == "stagger" and a["who"] == "demon" for a in s["timeline"]))


if __name__ == "__main__":
    unittest.main()


class PaceTests(unittest.TestCase):
    def test_a_walk_takes_at_least_its_natural_time(self):
        s = scene([], actors=[{"id": "ganesha", "at": "far-left"}, {"id": "kubera", "at": "far-right"}])
        s["duration"] = 8
        s["timeline"] = [{"t": 0.3, "do": "walk-to", "who": "ganesha", "target": "kubera", "duration": 1.5}]
        verbs.pace(s)
        walk = s["timeline"][0]
        speed = (verbs.SLOT_X["far-right"] - 0.09 - verbs.SLOT_X["far-left"]) * 1280 / walk["duration"]
        self.assertLessEqual(speed, 190 * 1.15 + 1)

    def test_a_walk_too_long_for_the_scene_starts_closer_and_ends_in_time(self):
        s = scene([], actors=[{"id": "ganesha", "at": "far-left"}, {"id": "kubera", "at": "far-right"}])
        s["duration"] = 3
        s["timeline"] = [{"t": 1.0, "do": "move", "who": "ganesha", "to": "far-right", "duration": 1.0}]
        verbs.pace(s)
        walk = s["timeline"][0]
        self.assertLessEqual(walk["t"] + walk["duration"], 2.81)
        self.assertGreater(s["actors"][0]["at"]["x"], verbs.SLOT_X["far-left"])
