import json
from pathlib import Path
import unittest
from unittest.mock import patch

import blocking
import director
import explainers
import myth_actions
import remotion_render
import verbs


CATALOG = director.manifest()
REFERENCE = Path(__file__).resolve().parent / "fixtures" / "ganesha-race-2.episode.json"


@unittest.skipUnless(REFERENCE.is_file(), "local Ganesha replay is unavailable")
class SavedWorldReplayTests(unittest.TestCase):
    def setUp(self):
        self.saved = json.loads(REFERENCE.read_text())
        self.cast = {cid: look for cid, look in self.saved["cast"].items() if cid != "mayura"}
        self.scenes = {scene["id"]: scene for scene in self.saved["scenes"] if not scene.get("card")}
        self.rows = [(sid, scene["narration"], scene["duration"], {}, None) for sid, scene in self.scenes.items()]

    def test_saved_world_plan_in_two_validated_batches(self):
        requests = []

        def reply(settings, system, request, tokens):
            request = json.loads(request)
            requests.append(request)
            sequences, lines = [], []
            for line in request["lines"]:
                sid, narration = line["id"], line["narration"]
                scene = self.scenes[sid]
                physical, movers, speakers, addressed = blocking.action_subjects(narration, self.cast)
                present = ({a["id"] for a in scene["actors"]} & self.cast.keys()) | physical | speakers
                present.update(cid for pair in addressed for cid in pair)
                present -= verbs.offstage(narration, self.cast)
                sequence = f"shot-{len(lines) + 1}"
                sequences.append({"id": sequence, "purpose": "Stage the saved narration",
                                  "place": scene["setting"]["id"], "time": "day", "weather": "calm",
                                  "cast": sorted(present), "postures": {
                                      cid: {"pose": "sit-ground", "on": "ground"} for cid in present
                                      if cid == "shiva"}})
                lines.append({"id": sid, "sequence": sequence, "picture": narration, "presence": {},
                              **({"holds": {"shiva": "apple"}} if sid == "s10" else {})})
            return {"sequences": sequences, "lines": lines}

        with patch.object(director, "ask", side_effect=reply) as model:
            plan = director.plan_world(("offline",), "Ganesha's race", self.rows, self.cast, "ancient", CATALOG,
                                       require_presence=True, chapter_starts=(2, 10))
        self.assertEqual(model.call_count, 2, [r.get("fix_these_problems") for r in requests])
        self.assertEqual([10, 10], [len(r["lines"]) for r in requests])
        self.assertTrue(all("presence" in plan[sid] for sid in self.scenes))
        self.assertEqual({"shiva": "apple"}, requests[1]["previous_end_state"]["holds"])
        self.assertIn("shiva", requests[1]["previous_end_state"]["postures"])
        self.assertEqual("indian-palace", plan["s1"]["setting"])
        self.assertEqual("indian-palace", plan["s14"]["setting"])
        self.assertEqual("indian-palace", plan["s18"]["setting"])
        self.assertEqual("indian-palace", plan["s20"]["setting"])
        self.assertIn(plan["s13"]["setting"], director.COASTAL)
        self.assertEqual(len(self.rows), len({v["sequence"]["id"] for v in plan.values()}))
        print("Saved Ganesha replay: 2 world-plan requests of 10 lines, both validated with presence")

    def test_bad_batch_preserves_other_batches_presence(self):
        rows = [("s" + str(i), "Shiva waits at the threshold.", 1, {}, None) for i in range(1, 23)]
        requests = []

        def reply(settings, system, request, tokens):
            request = json.loads(request)
            requests.append(request)
            lines = request["lines"]
            if lines[0]["id"] == "s11":
                return {"sequences": [], "lines": []}
            return {"sequences": [{"id": "hall", "place": "indian-palace", "time": "day",
                                    "weather": "calm", "purpose": "Shiva waits", "cast": ["shiva"]}],
                    "lines": [{"id": line["id"], "sequence": "hall", "presence": {}} for line in lines]}

        with patch.object(director, "ask", side_effect=reply):
            plan = director.plan_world(("offline",), "Shiva", rows, self.cast, "ancient", CATALOG,
                                       require_presence=True)
        self.assertEqual(5, len(requests))
        self.assertTrue(all("presence" in plan[sid] for sid in ("s1", "s10", "s21", "s22")))
        self.assertNotIn("presence", plan["s11"])
        self.assertEqual("indian-palace", plan["s11"]["setting"])

    def test_continuing_batch_reuses_the_previous_shot_and_end_state(self):
        rows = [("s" + str(i), "Shiva waits at the threshold.", 1, {}, None) for i in range(1, 13)]
        requests = []

        def reply(settings, system, request, tokens):
            request = json.loads(request)
            requests.append(request)
            lines = request["lines"]
            prior = request["previous_end_state"]
            initial = prior.get("sequence") or "threshold"
            sequences = [{"id": initial, "place": "indian-palace", "time": "day", "weather": "calm",
                          "purpose": "Shiva waits", "cast": ["shiva"]}]
            if not prior:
                sequences.append({**sequences[0], "id": "waiting"})
            return {"sequences": sequences, "lines": [
                {"id": line["id"], "sequence": "waiting" if not prior and index >= 8 else initial,
                 "presence": {"postures": {"shiva": {"pose": "sit-ground", "on": "ground"}}}
                 if line["id"] == "s10" else {}}
                for index, line in enumerate(lines)]}

        with patch.object(director, "ask", side_effect=reply):
            plan = director.plan_world(("offline",), "Shiva", rows, self.cast, "ancient", CATALOG,
                                       require_presence=True)
        self.assertEqual(2, len(requests))
        self.assertEqual(plan["s10"]["sequence"]["id"], plan["s11"]["sequence"]["id"])
        self.assertTrue(plan["s11"]["continue"])
        self.assertEqual("sit-ground", plan["s11"]["presence"]["postures"]["shiva"]["pose"])

    def test_saved_orbit_and_mouse_pass_animator_check(self):
        scenes = [self.scenes[sid] for sid in ["s15", "s18"]]
        for scene in scenes:
            scene["setting"] = {"id": "indian-palace"}
            director.hold_establishing(scene, self.cast, CATALOG)
        for scene in scenes:
            myth_actions.stage_orbit(scene, self.cast)
            myth_actions.stage_companions(scene, self.cast, CATALOG["props"])
        orbit, = [action for action in scenes[1]["timeline"] if action["do"] == "orbit"]
        self.assertEqual("ganesha", orbit["who"])
        self.assertEqual({"shiva", "parvati"}, set(orbit["around"]))
        mouse, = [prop for prop in scenes[0]["props"] if prop["kind"] == "mouse"]
        self.assertGreaterEqual(mouse["scale"], 4)
        self.assertEqual(mouse["id"], scenes[0]["camera"][0]["on"])
        self.assertTrue(scenes[0]["camera"][0]["follow"])
        if (remotion_render.ANIMATOR / "node_modules" / ".bin" / "tsx").exists():
            self.assertEqual([], director.check({"cast": self.cast, "scenes": scenes, "format": "story"}))

    def test_bad_freeform_action_can_be_simplified_without_losing_the_orbit(self):
        if not (remotion_render.ANIMATOR / "node_modules" / ".bin" / "tsx").exists():
            self.skipTest("animator dependencies unavailable")
        scene = self.scenes["s18"]
        scene["setting"] = {"id": "indian-palace"}
        director.hold_establishing(scene, self.cast, CATALOG)
        scene["timeline"].append({"t": 1, "do": "unsupported-movement", "who": "ganesha"})
        episode = {"cast": self.cast, "scenes": [scene], "format": "story"}
        director.repair(episode, lambda _: None, CATALOG)
        self.assertIn("orbit", {action["do"] for action in scene["timeline"]})
        self.assertEqual([], director.check(episode))


class MythLocationAndInsertTests(unittest.TestCase):
    def test_indoor_and_outdoor_cues_in_three_traditions(self):
        examples = [
            ("Indian", "shiva", "Shiva stands at the threshold in the lamplight.", "sea", "indian-palace"),
            ("Greek", "hera", "Hera crosses the stone floor of the chamber.", "olympus", "palace"),
            ("Norse", "thor", "Thor waits beneath the lamps in the hall.", "fjord", "norse-hall"),
            ("Norse", "thor", "Thor walks through the forest.", "norse-hall", "norse-pine-forest"),
        ]
        for tradition, cid, line, setting, expected in examples:
            with self.subTest(line=line):
                cast = {cid: {}}
                resolved = director.story_place({"setting": setting}, line, {}, {}, tradition,
                                                 CATALOG["settings"], CATALOG["rooms"])
                self.assertEqual(expected, resolved["setting"])
                scene = director.normalise({}, "s1", line, 5, {"setting": setting}, cast, "ancient", CATALOG)
                self.assertTrue(any("narrated location" in message
                                    for _, message in director.staging_preflight([scene], cast)))
                director.staging_preflight([scene], cast, repair=True)
                self.assertFalse(any("narrated location" in message
                                     for _, message in director.staging_preflight([scene], cast)))

    def test_inserts_move_past_chapter_dissolve_and_headline(self):
        insert = explainers.route("Greek", ("Origin", None), ("Destination", None), None)
        scenes = [{"id": f"s{i}", "duration": 6, "transition_in": "dissolve",
                   "sequence": {"id": f"s{i}"}} for i in range(5)]
        scenes[1]["card"] = {"chapter": True}
        scenes[2]["insert"] = {**insert, "start": 0.15}
        scenes[3]["sequence"]["headline"] = "THE TURN"
        explainers.refit(scenes)
        self.assertEqual([False, False, False, False, True], ["insert" in scene for scene in scenes])
