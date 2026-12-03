import copy
import json
from pathlib import Path
import unittest
from unittest.mock import patch

import blocking
import director
import packs
import verbs


REF = Path(__file__).resolve().parent / "fixtures"
CATALOG = json.loads(director.MANIFEST.read_text())
CAST = {cid: {"rig": "man"} for cid in ("hero", "guest", "oracle")}


def presence(line, present, cast=CAST, **events):
    return blocking.clean_events(events, present, cast, line)[0]


def make_scene(line, actors, *, sid="s1", sequence="hall", timeline=(), anchor=None):
    return {"id": sid, "narration": line, "duration": 6,
            "sequence": {"id": sequence, "purpose": "the audience", "cast": list(actors),
                         **({"anchor": anchor} if anchor else {})},
            "setting": {"id": "ancient-courtyard"}, "props": [],
            "actors": [{"id": cid, "at": at} for cid, at in actors.items()],
            "timeline": list(timeline), "camera": [{"t": 0, "shot": "wide"}]}


class BlockingTests(unittest.TestCase):
    def test_replans_missing_physical_actor_and_addressee(self):
        line = "Hero asks Oracle for help. Guest walks over."
        row = ("s1", line, 6, {}, None)
        bad = {"sequences": [{"id": "hall", "place": "ancient-courtyard", "time": "day",
                              "weather": "calm", "cast": ["hero"], "purpose": "request for help"}],
               "lines": [{"id": "s1", "sequence": "hall", "presence": {}}]}
        fixed = copy.deepcopy(bad)
        fixed["sequences"][0]["cast"].append("oracle")
        fixed["lines"][0]["presence"] = {"enters": {"guest": "right"}, "dialogue": [["hero", "oracle"]]}
        with patch.object(director, "ask", side_effect=[bad, fixed]) as model:
            plan = director.plan_world(None, "a myth", [row], CAST, "ancient", CATALOG, require_presence=True)
        self.assertEqual(plan["s1"]["presence"]["present"], ["hero", "oracle", "guest"])
        self.assertIn("guest, oracle", model.call_args.args[2])

    def test_presence_that_never_validates_falls_back_to_the_plan_without_it(self):
        line = "Hero asks Oracle for help."
        row = ("s1", line, 6, {}, None)
        bad = {"sequences": [{"id": "hall", "place": "ancient-courtyard", "time": "day",
                              "weather": "calm", "cast": ["hero"], "purpose": "request for help"}],
               "lines": [{"id": "s1", "sequence": "hall"}]}
        with patch.object(director, "ask", side_effect=[bad, bad, bad]):
            plan = director.plan_world(None, "a myth", [row], CAST, "ancient", CATALOG, require_presence=True)
        self.assertEqual("hall", plan["s1"]["sequence"]["id"])
        self.assertIsNone(plan["s1"].get("presence"))

    def test_direct_uses_repaired_plan_even_when_staging_adds_a_mentioned_actor(self):
        line = "Hero asks Guest about Oracle."
        raw = make_scene(line, {"hero": "left", "guest": "right", "oracle": "center"},
                         timeline=[{"t": 1, "do": "walk-to", "who": "hero", "target": "guest"}])
        world = {"sequences": [{"id": "hall", "place": "ancient-courtyard", "time": "day",
                                "weather": "calm", "cast": ["hero", "guest"], "purpose": "audience"}],
                 "lines": [{"id": "s1", "sequence": "hall",
                            "presence": {"dialogue": [["hero", "guest"]]}}]}
        with patch.object(director, "ask", side_effect=[world, {"scenes": [raw]}]), \
                patch("vision.improve", side_effect=lambda episode, *args, **kwargs: (episode, [])):
            episode = director.direct("A myth", [("scene-wide", line)], packs.get("general").with_format("story"),
                                      saved={"era": "ancient", "cast": CAST}, settings=("unused",))
        scene = episode["scenes"][0]
        self.assertEqual({"hero", "guest"}, {actor["id"] for actor in scene["actors"]})
        self.assertEqual([("hero", "guest")], [(cue["who"], cue["target"]) for cue in scene["timeline"]
                                              if cue["do"] == "talk-to"])
        self.assertFalse(any(cue["do"] in blocking.TRAVEL for cue in scene["timeline"]))
        self.assertEqual([], director.staging_preflight(episode["scenes"], episode["cast"]))

    def test_events_update_cast_and_reject_conflicts(self):
        plan, next_cast = blocking.clean_events(
            {"leaves": {"hero": "left"}, "transforms": {"guest": "oracle"}}, ["hero", "guest"], CAST, "")
        self.assertEqual(plan["present"], ["hero", "guest", "oracle"])
        self.assertEqual(next_cast, ["oracle"])
        for events in ({"enters": {"hero": "left"}}, {"leaves": {"guest": "east"}},
                       {"falls": ["guest"]}, {"dialogue": [["hero", "guest"]]},
                       {"transforms": {"oracle": "guest"}}):
            with self.subTest(events=events), self.assertRaises(ValueError):
                presence("", ["hero"], **events)

    def test_event_errors_name_the_field_and_repair(self):
        cases = (
            ({"enters": []}, "presence.enters must map cast IDs (guest, hero, oracle) to left, right or auto"),
            ({"enters": {"stranger": "left"}}, "presence.enters contains unknown cast ID 'stranger'"),
            ({"leaves": {"hero": "east"}}, "presence.leaves['hero'] is 'east'; use left, right or auto"),
            ({"falls": {}}, "presence.falls must be a list of cast IDs"),
            ({"moves": ["hero", "hero"]}, "presence.moves repeats cast ID 'hero'"),
            ({"transforms": []}, "presence.transforms must map old cast IDs to new cast IDs"),
            ({"transforms": {"hero": "stranger"}}, "presence.transforms targets contains unknown cast ID 'stranger'"),
            ({"enters": {"hero": "left"}}, "presence.enters includes already present cast: hero"),
            ({"transforms": {"guest": "oracle"}}, "presence.transforms sources are not present or entering: guest"),
            ({"transforms": {"hero": "hero"}}, "presence.transforms targets already present or entering: hero"),
            ({"leaves": {"guest": "right"}}, "presence.leaves includes cast not on screen: guest; allowed: hero"),
            ({"falls": ["guest"]}, "presence.falls includes cast not on screen: guest; allowed: hero"),
            ({"moves": ["guest"]}, "presence.moves includes cast not on screen: guest; allowed: hero"),
            ({"leaves": {"hero": "left"}, "falls": ["hero"]}, "presence.leaves conflicts with presence.transforms or presence.falls for hero"),
            ({"dialogue": {}}, "presence.dialogue must be a list of pairs of present cast IDs; allowed: hero"),
            ({"facing": [["hero", "guest"]]}, "presence.facing[0] is ['hero', 'guest']; use two distinct present cast IDs from: hero"),
            ({"moves": ["hero"]}, "presence.moves lists hero but the line has no physical travel; omit moves"),
        )
        for events, expected in cases:
            with self.subTest(events=events), self.assertRaises(ValueError) as caught:
                presence("", ["hero"], **events)
            self.assertIn(expected, str(caught.exception))

    def test_presence_errors_explain_narration_and_stage_capacity(self):
        with self.assertRaisesRegex(ValueError, "presence.present is missing cast required by narration: guest"):
            presence("Hero asks Guest.", ["hero"])
        with self.assertRaisesRegex(ValueError, "presence.present includes cast explicitly offstage: hero"):
            presence("Hero is away.", ["hero"])
        cast = {f"actor-{i}": {} for i in range(verbs.STAGE_CAPACITY + 1)}
        with self.assertRaisesRegex(ValueError, f"maximum {verbs.STAGE_CAPACITY}"):
            presence("", list(cast), cast)

    def test_preflight_flags_and_repairs_facing_swap_absence_and_motion(self):
        first = make_scene("Hero asks Guest.", {"hero": "left", "guest": "right"})
        second = make_scene("Guest answers Hero.", {"hero": "right", "guest": "left", "oracle": "center"},
                            sid="s2", timeline=[{"t": 1, "do": "move", "who": "guest", "to": "right"}])
        returned = make_scene("Hero asks Guest.", {"guest": "left", "hero": "right"},
                              sid="s3", sequence="return", anchor="hall")
        scenes = [first, second, returned]
        rows = {scene["id"]: (scene["id"], scene["narration"], 6, {"presence": presence(
            scene["narration"], ["hero", "guest"],
            dialogue=[["guest", "hero"]] if scene is second else [["hero", "guest"]])}, None) for scene in scenes}
        messages = [message for _, message in blocking.preflight(scenes, rows, CAST, False)]
        for fragment in ("not facing", "side swap", "unplanned presence", "unmotivated move"):
            self.assertTrue(any(fragment in message for message in messages), messages)
        blocking.preflight(scenes, rows, CAST, True)
        for scene in scenes:
            actors = {a["id"]: a for a in scene["actors"]}
            self.assertLess(verbs._x(actors["hero"]["at"]), verbs._x(actors["guest"]["at"]))
            self.assertEqual(actors["hero"]["facing"], "guest")
            self.assertEqual(actors["guest"]["facing"], "hero")
            self.assertEqual(["talk-to"], [cue["do"] for cue in scene["timeline"]])
        self.assertEqual([], blocking.preflight(scenes, rows, CAST, False))

    def test_travel_targets_keep_order_unless_pass_is_explicit(self):
        for line, crossing in (("Hero approaches the gate.", False), ("Hero runs past Guest.", True)):
            scene = make_scene(line, {"hero": "left", "guest": "center"},
                               timeline=[{"t": 1, "do": "move", "who": "hero", "to": "right"}])
            issues = blocking.stage_line(scene, presence(line, ["hero", "guest"]), CAST, {})
            self.assertEqual(crossing, not any("crossing path" in issue for issue in issues))
            self.assertEqual(crossing, verbs._x(scene["timeline"][0]["to"]) > 0.5)

    def test_entrance_exit_use_plan_edges_and_no_duplicate_cues(self):
        line = "Guest arrives while Hero leaves."
        scene = make_scene(line, {"hero": "left", "guest": "left"})
        plan = presence(line, ["hero"], enters={"guest": "right"}, leaves={"hero": "left"})
        for _ in range(2):
            blocking.stage_line(scene, plan, CAST, {})
        self.assertEqual("right", scene["actors"][1]["entry"])
        self.assertEqual(["move", "hide"], [cue["do"] for cue in scene["timeline"]])
        self.assertLess(scene["timeline"][0]["to"]["x"], 0)

    def test_narration_based_exclusions_cannot_reintroduce_cast(self):
        line = "Angered, the father answers, 'I give you to Death,' and Nachiketa goes to Yama's abode."
        cast = {cid: {"rig": "man"} for cid in ("nachiketa", "vajashravasa", "yama")}
        raw = make_scene(line, {"nachiketa": "left", "vajashravasa": "center", "yama": "right"})
        plan = presence(line, ["nachiketa", "vajashravasa"], cast, dialogue=[["vajashravasa", "nachiketa"]])
        hint = {"sequence": raw["sequence"], "setting": "ancient-courtyard", "presence": plan, "story": True}
        clean = director.normalise(raw, "s4", line, 6, hint, cast, "ancient", CATALOG)
        self.assertEqual({"nachiketa", "vajashravasa"}, {a["id"] for a in clean["actors"]})


    def test_thrym_faces_the_bride_with_loki_on_her_side(self):
        episode = json.loads((REF / "thor-hammer.episode.json").read_text())
        cast = episode["cast"]
        visit, veil = (next(scene for scene in episode["scenes"] if scene["id"] == sid) for sid in ("s9", "s10"))
        actors = {"thor": "center-left", "loki": "left", "thrym": "center-right"}
        positions = {}
        for saved, initial, dialogue in ((visit, actors, []),
                                         (veil, {"thor": "left", "loki": "right", "thrym": "center"},
                                          [["loki", "thrym"]])):
            line = saved["narration"]
            scene = make_scene(line, initial, sid=saved["id"])
            next(actor for actor in scene["actors"] if actor["id"] == "thor")["facing"] = "thrym"
            blocking.stage_line(scene, presence(line, list(actors), cast, dialogue=dialogue, facing=[["thor", "thrym"]] if dialogue else []), cast, positions)
        final = {actor["id"]: actor for actor in scene["actors"]}
        self.assertLess(positions["loki"], positions["thor"])
        self.assertLess(positions["thor"], positions["thrym"])
        self.assertEqual(final["thor"]["facing"], "thrym")
        self.assertEqual(final["thrym"]["facing"], "thor")

    def test_indra_keeps_his_side_on_the_refusal_line(self):
        episode = json.loads((REF / "yudhishthira-v8.episode.json").read_text())
        cast = episode["cast"]
        actors = ["yudhishthira", "dog", "indra"]
        arrival, refusal = (next(scene for scene in episode["scenes"] if scene["id"] == sid)
                            for sid in ("s9", "s10"))
        positions = {}
        first = make_scene(arrival["narration"], dict(zip(actors, ("center", "left", "right"))))
        blocking.stage_line(first, presence(arrival["narration"], actors[:2], cast, enters={"indra": "right"}),
                            cast, positions)
        next_scene = make_scene(refusal["narration"], dict(zip(actors, ("right", "center", "left"))), sid="s10")
        blocking.stage_line(next_scene, presence(refusal["narration"], actors, cast,
                                                dialogue=[["yudhishthira", "indra"]]), cast, positions)
        self.assertGreater(positions["indra"], positions["yudhishthira"])
        self.assertEqual([("yudhishthira", "indra")], [(cue["who"], cue["target"]) for cue in next_scene["timeline"]])


if __name__ == "__main__":
    unittest.main()
