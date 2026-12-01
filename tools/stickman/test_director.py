import json
import unittest
from unittest.mock import patch

import director
import remotion_render

INSTALLED = (remotion_render.ANIMATOR / "node_modules" / ".bin" / "tsx").exists()
CATALOG = director.manifest()
CAST = {"pandora": {"rig": "woman", "outfit": "robe", "colour": "white"},
        "hermes": {"rig": "slim", "outfit": "tunic", "colour": "honey", "headwear": "hat"}}


def scene(raw, sid="s1", narration="Pandora opened the jar.", duration=5.0, hint=None, era="ancient"):
    return director.normalise(raw, sid, narration, duration, hint or {}, CAST, era, CATALOG)


class NormaliseTests(unittest.TestCase):
    def test_messy_model_output_becomes_a_drawable_scene(self):
        out = scene({
            "setting": "ancient-courtyard",  # a bare string instead of an object
            "actors": [{"id": "Pandora", "at": "middle"}, {"id": "zeus", "at": "left"}],  # zeus is not cast
            "props": [{"id": "Jar", "kind": "jar", "at": "center-right"}, {"id": "storm", "kind": "thundercloud"}],
            "timeline": [
                {"t": 0.4, "do": "walk-to", "who": "pandora", "target": "jar"},
                {"t": 9, "do": "open", "who": "jar.lid"},  # past the end of the scene
                {"t": 1, "do": "dance", "who": "pandora"},  # not an action
                {"t": 1, "do": "give", "who": "pandora", "to": "zeus"},  # receiver not in the scene
            ],
            "camera": [{"t": 1, "shot": "close", "on": "jar"}],
        })
        self.assertEqual("ancient-courtyard", out["setting"]["id"])
        self.assertEqual(["pandora"], [a["id"] for a in out["actors"]])
        self.assertNotIn(out["actors"][0]["at"], [p["at"] for p in out["props"]], "people never share a spot with props")
        self.assertEqual({"kind": "icon", "icon": "thundercloud"}, {k: out["props"][1][k] for k in ("kind", "icon")})
        self.assertEqual(["walk-to", "open"], [a["do"] for a in out["timeline"]])
        self.assertLessEqual(out["timeline"][-1]["t"], 4.7)
        self.assertEqual({"t": 0, "shot": "wide"}, out["camera"][0], "a camera key is added at the start")

    def test_settings_outside_the_period_fall_back_to_the_hint(self):
        out = scene({"setting": {"id": "city"}}, hint={"setting": "desert"})
        self.assertEqual("desert", out["setting"]["id"])

    def test_an_empty_scene_shows_the_planners_icon(self):
        out = scene({}, hint={"icon": "jar"})
        self.assertEqual("jar", out["props"][0]["icon"])

    def test_wingless_actors_do_not_fly(self):
        out = scene({"actors": [{"id": "pandora", "at": {"x": 0.5, "y": 0.3}, "pose": "fly"}]})
        self.assertNotIn("pose", out["actors"][0])


class TidyTests(unittest.TestCase):
    def test_small_props_sit_on_surfaces_and_people_step_aside(self):
        out = scene({"setting": {"id": "ancient-courtyard"}, "actors": [{"id": "pandora", "at": "center"}],
                     "props": [{"id": "stand", "kind": "pedestal", "at": "center"},
                               {"id": "jar", "kind": "jar", "at": "center", "scale": 0.4}]})
        jar = next(p for p in out["props"] if p["id"] == "jar")
        self.assertEqual("stand", jar["on"])
        self.assertNotEqual("center", out["actors"][0]["at"])

    def test_givers_start_out_holding_what_they_give(self):
        out = scene({"setting": {"id": "ancient-courtyard"},
                     "actors": [{"id": "hermes", "at": "left"}, {"id": "pandora", "at": "right"}],
                     "props": [{"id": "stand", "kind": "pedestal", "at": "center"},
                               {"id": "jar", "kind": "jar", "at": "center", "on": "stand", "scale": 0.4}],
                     "timeline": [{"t": 1, "do": "give", "who": "hermes", "to": "pandora"}]})
        hermes = next(a for a in out["actors"] if a["id"] == "hermes")
        self.assertEqual("jar", hermes.get("holding"))
        self.assertNotIn("on", next(p for p in out["props"] if p["id"] == "jar"))

    def test_things_that_appear_start_hidden(self):
        out = scene({"setting": {"id": "ancient-courtyard"}, "actors": [{"id": "pandora", "at": "left"}],
                     "props": [{"id": "glow", "kind": "icon", "icon": "star", "at": "center"}],
                     "timeline": [{"t": 2, "do": "show", "who": "glow"}]})
        self.assertTrue(out["props"][0]["hidden"])

    def test_framing_without_a_subject_frames_the_busiest_character(self):
        out = scene({"setting": {"id": "ancient-courtyard"}, "actors": [{"id": "pandora", "at": "left"}],
                     "timeline": [{"t": 1, "do": "wave", "who": "pandora"}],
                     "camera": [{"t": 0, "shot": "medium"}]})
        self.assertEqual("pandora", out["camera"][0]["on"])

    def test_a_framed_character_steps_in_from_the_edge_unless_walking_in(self):
        still = scene({"setting": {"id": "village"}, "actors": [{"id": "pandora", "at": "far-left"}],
                       "camera": [{"t": 0, "shot": "wide"}, {"t": 3, "shot": "close", "on": "pandora"}]})
        self.assertEqual("left", still["actors"][0]["at"])
        entering = scene({"setting": {"id": "village"}, "actors": [{"id": "pandora", "at": "far-left"}],
                          "props": [{"id": "jar", "kind": "jar", "at": "center"}],
                          "timeline": [{"t": 1, "do": "walk-to", "who": "pandora", "target": "jar"}],
                          "camera": [{"t": 0, "shot": "wide"}, {"t": 3, "shot": "medium", "on": "pandora"}]})
        self.assertEqual("far-left", entering["actors"][0]["at"])

    def test_winged_characters_fly_beside_people_and_walkers_walk(self):
        cast = {**CAST, "hope": {"rig": "child", "attachments": ["wings"]}}
        out = director.normalise({"setting": {"id": "ancient-courtyard"},
                                  "actors": [{"id": "pandora", "at": "center"}, {"id": "hope", "at": "left"},
                                             {"id": "hermes", "at": "far-left"}],
                                  "timeline": [{"t": 1, "do": "move", "who": "hope", "to": "pandora"},
                                               {"t": 2, "do": "move", "who": "hermes", "to": "pandora"}]},
                                 "s1", "Hope flew to her.", 5, {}, cast, "ancient", CATALOG)
        moves = {a["who"]: a for a in out["timeline"] if a["do"] in ("move", "walk-to")}
        self.assertEqual("walk-to", moves["hermes"]["do"])
        self.assertNotEqual(0.5, moves["hope"]["to"]["x"], "stops beside Pandora, not on her")
        self.assertTrue(any(a["do"] == "pose" and a["who"] == "hope" and a["pose"] == "fly" for a in out["timeline"]))


class RuleTests(unittest.TestCase):
    def test_held_props_and_open_lids_carry_into_the_next_scene(self):
        first = scene({"setting": {"id": "ancient-courtyard"}, "actors": [{"id": "pandora", "at": "center"}],
                       "props": [{"id": "jar", "kind": "jar", "at": "center-right", "scale": 0.4}],
                       "timeline": [{"t": 0.5, "do": "open", "who": "jar.lid"},
                                    {"t": 1.5, "do": "pick-up", "who": "pandora", "target": "jar"}]})
        second = scene({"setting": {"id": "ancient-courtyard"}, "actors": [{"id": "pandora", "at": "center"}],
                        "props": [{"id": "jar", "kind": "jar", "at": "center-right", "scale": 0.4}]}, sid="s2")
        director.apply_rules([first, second])
        self.assertEqual("jar", second["actors"][0].get("holding"))
        self.assertEqual("open", second["props"][0]["state"]["lid"])

    def test_time_of_day_only_runs_forward_in_one_place(self):
        times = ["day", "dusk", "day", "night"]
        scenes = [scene({"setting": {"id": "ancient-courtyard", "time": t}}, sid=f"s{i}") for i, t in enumerate(times)]
        scenes.insert(2, {"id": "g", "graphic": {"type": "compare"}})
        moved = scene({"setting": {"id": "forest", "time": "day"}}, sid="s9")
        director.apply_rules(scenes + [moved])
        self.assertEqual(["day", "dusk", "dusk", "night"], [s["setting"]["time"] for s in scenes if "setting" in s])
        self.assertEqual("day", moved["setting"]["time"])

    def test_still_scenes_get_a_camera_move_and_framing_varies(self):
        scenes = [scene({"setting": {"id": "forest"}, "props": [{"id": "tree", "kind": "tree", "at": "center"}],
                         "camera": [{"t": 0, "shot": "wide"}]}, sid=f"s{i}") for i in range(3)]
        director.apply_rules(scenes)
        self.assertTrue(all(len(s["camera"]) >= 2 for s in scenes))
        self.assertNotEqual("wide", scenes[2]["camera"][0]["shot"])

    def test_effects_without_a_who_sit_beside_show_and_give(self):
        out = scene({"setting": {"id": "ancient-courtyard"}, "actors": [{"id": "pandora", "at": "left"}],
                     "props": [{"id": "jar", "kind": "jar", "at": "center"}],
                     "timeline": [{"t": 0.5, "do": "effect", "kind": "glow", "from": "jar"},
                                  {"t": 1, "do": "show", "who": "jar"},
                                  {"t": 2, "do": "pick-up", "who": "pandora", "target": "jar"}]})
        self.assertEqual(["effect", "show", "pick-up"], [a["do"] for a in out["timeline"]])

    def test_an_exact_point_position_survives_the_edge_framing_rule(self):
        out = scene({"setting": {"id": "village"}, "actors": [{"id": "pandora", "at": {"x": 0.1, "y": 0.8}}],
                     "camera": [{"t": 0, "shot": "close", "on": "pandora"}]})
        self.assertEqual({"x": 0.1, "y": 0.8}, out["actors"][0]["at"])

    def test_a_scene_the_clean_up_cannot_handle_is_dropped_not_fatal(self):
        with patch.object(director, "normalise", side_effect=TypeError("odd shape")):
            self.assertIsNone(director.safe_normalise({}, ("s1", "Line.", 5.0, {}), CAST, "ancient", CATALOG))

    def test_symbol_icons_keep_float_and_things_stand(self):
        out = scene({"setting": {"id": "ancient-courtyard"},
                     "props": [{"id": "hope", "kind": "icon", "icon": "heart", "float": True, "at": "center"},
                               {"id": "beast", "kind": "camel", "at": "left"}]})
        self.assertEqual([True, None], [p.get("float") for p in out["props"]])

    def test_wings_need_a_reason_in_the_script(self):
        winged = {"era": "ancient", "cast": {"zeus": {"rig": "elder", "attachments": ["wings"]}}}
        for lines, kept in ((["Zeus hands Pandora a sealed jar."], False), (["Icarus flies toward the sun."], True)):
            with patch.object(director, "ask", return_value=json.loads(json.dumps(winged))):
                _, cast = director.cast_for(("https://x", "k", "m"), "Myth", "", lines, [], CATALOG)
            self.assertEqual(kept, "attachments" in cast["zeus"], lines)

    def test_removal_puts_people_at_sea_on_a_boat(self):
        wet = scene({"setting": {"id": "sea"}, "actors": [{"id": "hermes", "at": "center"}]}, era="ancient")
        director.fix_by_removal(wet, ["scene s1: hermes would stand on water in sea; ..."], CATALOG)
        self.assertEqual("boat", wet["props"][-1]["kind"])
        self.assertEqual(wet["props"][-1]["id"], wet["actors"][0]["on"])


@unittest.skipUnless(INSTALLED, "run npm ci in tools/animator")
class DirectTests(unittest.TestCase):
    def test_a_script_becomes_a_checked_episode(self):
        cast = {"era": "ancient", "cast": {"pandora": {"rig": "woman", "outfit": "robe", "colour": "white"}}}
        staged = {"scenes": [
            {"id": "s1", "setting": {"id": "sea"}, "actors": [{"id": "pandora", "at": "center"}],  # on water
             "timeline": [{"t": 0.5, "do": "wave", "who": "pandora"}]},
            {"id": "s2", "setting": {"id": "ancient-courtyard", "time": "night"},
             "actors": [{"id": "pandora", "at": "left"}], "props": [{"id": "jar", "kind": "jar", "at": "center"}],
             "timeline": [{"t": 0.5, "do": "walk-to", "who": "pandora", "target": "jar"}]},
        ]}
        answers = iter([cast, staged, staged, staged])
        beats = [("scene-wide", "Pandora sailed home across the sea."),
                 ("scene-focus", "That night she walked to the jar.")]
        with patch.object(director, "ask", side_effect=lambda *a, **k: json.loads(json.dumps(next(answers)))), \
                patch.dict("os.environ", {"VISION_CHECK": "0"}):
            episode = director.direct("Pandora", beats, settings=("https://x", "k", "m"))
        self.assertEqual(["s1", "s2"], [s["id"] for s in episode["scenes"]])
        boat = next(p for p in episode["scenes"][0]["props"] if p["kind"] == "boat")
        self.assertEqual(boat["id"], episode["scenes"][0]["actors"][0]["on"])
        self.assertEqual([], director.check(episode))


if __name__ == "__main__":
    unittest.main()
