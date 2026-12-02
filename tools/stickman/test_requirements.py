import unittest
from unittest.mock import patch

import director
import requirements
import vision


class RequiredScenesTests(unittest.TestCase):
    def test_any_myth_drops_an_object_into_its_own_place(self):
        """No story is scripted by name: the plan's interaction drives the staging, in the place the plan chose."""
        catalog = director.manifest()
        cast = {"perseus": {"rig": "man"}}
        rows = [("s1", "Perseus drops the ring into the palace well.", 5, {}, None)]
        interaction = {"action": "drop-into", "who": "perseus", "object": "ring", "target": "water-well"}
        reply = {"lines": [{"id": "s1", "place": "palace", "interaction": interaction}]}
        with patch.object(director, "ask", return_value=reply):
            plan = director.plan_world(None, "Perseus", rows, cast, "ancient", catalog)
        stage = director.safe_normalise({}, ("s1", rows[0][1], 5, plan["s1"]), cast, "ancient", catalog)
        self.assertEqual("palace", stage["setting"]["id"])
        self.assertEqual(["reach", "drop-into", "effect"], [a["do"] for a in stage["timeline"]])
        self.assertEqual(["perseus", "story-well"], stage["camera"][0]["frame"])
        self.assertFalse(hasattr(requirements, "bind_odin"))

    def test_sites_keep_one_recipe_and_anchor_across_lines(self):
        rows = [("s1", "He enters the court.", 4, {}, None), ("s2", "He looks over the well.", 4, {}, None)]
        output = {"lines": [
            {"id": "s1", "site": "court", "recipe": {"structure": "hall", "material": "marble", "decor": ["torches", "invalid"]}},
            {"id": "s2", "site": "court", "landmarks": ["water-well", "nonexistent"]},
        ]}
        with patch.object(director, "ask", return_value=output):
            plan = director.plan_world(None, "a royal court", rows, {}, "ancient", director.manifest())
        self.assertEqual(plan["s1"]["recipe"], plan["s2"]["recipe"])
        self.assertEqual(["torches"], plan["s2"]["recipe"]["decor"])
        self.assertEqual(["water-well"], plan["s1"]["landmarks"])
        raw = {"props": [{"id": "w", "kind": "water-well", "at": "right", "on": "bench"}],
               "timeline": [{"do": "look-into", "target": "w.water"}]}
        repaired = requirements.install_landmarks(raw, plan["s1"])
        self.assertEqual("center", repaired["props"][0]["at"])
        self.assertNotIn("on", repaired["props"][0])
        self.assertEqual("w.water", repaired["timeline"][0]["target"])

    def test_a_norwegian_story_does_not_need_to_name_odin_to_choreograph_a_well(self):
        rows = [("s1", "Astrid dips her horn into the well and drinks.", 5, {}, None)]
        cast = {"astrid": {"rig": "woman"}}
        catalog = director.manifest()
        interaction = {"action": "drink", "who": "astrid", "object": "horn", "target": "water-well"}
        with patch.object(director, "ask", return_value={"lines": [{"id": "s1", "interaction": interaction}]}):
            plan = director.plan_world(None, "Astrid", rows, cast, "medieval", catalog)
        stage = director.safe_normalise({}, ("s1", rows[0][1], 5, plan["s1"]), cast, "medieval", catalog)
        self.assertEqual(["dip", "drink"], [action["do"] for action in stage["timeline"]])
        self.assertEqual("story-well.water", stage["timeline"][0]["target"])
        self.assertEqual(["astrid", "story-well"], stage["camera"][0]["frame"])
        self.assertIsNone(requirements.clean_interaction({**interaction, "object": "watchtower"}, cast, catalog, "medieval"))

    def test_vision_samples_dip_and_drink(self):
        scene = {"duration": 6, "timeline": [{"do": "dip", "t": 1, "duration": 2},
                                             {"do": "drink", "t": 3.4, "duration": 2}]}
        dip, drink, result = vision.evidence_times(scene)
        self.assertEqual(2, dip)
        self.assertTrue(3.4 < drink < 5.4 < result < 6)
