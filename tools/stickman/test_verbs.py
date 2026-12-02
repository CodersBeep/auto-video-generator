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


if __name__ == "__main__":
    unittest.main()
