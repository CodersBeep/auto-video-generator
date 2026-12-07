import copy
import json
import unittest
from pathlib import Path
from unittest.mock import patch

import director
import gods
import packs
import remotion_render
import story

INSTALLED = (remotion_render.ANIMATOR / "node_modules" / ".bin" / "tsx").exists()
CATALOG = director.manifest()
CAST = {"pandora": {"rig": "woman", "outfit": "robe", "colour": "white"},
        "hermes": {"rig": "slim", "outfit": "tunic", "colour": "honey", "headwear": "hat"}}


def scene(raw, sid="s1", narration="Pandora opened the jar.", duration=5.0, hint=None, era="ancient"):
    return director.normalise(raw, sid, narration, duration, hint or {}, CAST, era, CATALOG)


class ActorViewTests(unittest.TestCase):
    def test_keeps_views_and_instant_turns_for_human_actors(self):
        shot = scene({
            "setting": {"id": "ancient-courtyard"},
            "actors": [{"id": "pandora", "at": "center", "view": "front"}],
            "timeline": [{"t": 1, "do": "turn-to-view", "who": "pandora", "view": "profile", "duration": 1.2},
                         {"t": 2, "do": "turn-to-view", "who": "pandora", "view": "sideways"}],
            "camera": [{"t": 0, "shot": "close", "on": "pandora", "portrait": "push"}],
        }, narration="Pandora waited in the courtyard.")
        self.assertEqual("front", shot["actors"][0]["view"])
        turns = [a for a in shot["timeline"] if a["do"] == "turn-to-view"]
        self.assertEqual([{"t": 1, "do": "turn-to-view", "who": "pandora", "view": "profile"}], turns)
        self.assertEqual("push", shot["camera"][0]["portrait"])

    def test_front_view_needs_a_plain_human_rig(self):
        self.assertTrue(director.has_front_view(CAST["pandora"], CATALOG))
        for look in ({"rig": "wolf"}, {"rig": "man", "head": "bird"}, {"rig": "man", "head": "lion"},
                     {"rig": "woman", "extra_arms": 4}):
            self.assertFalse(director.has_front_view(look, CATALOG), look)
        # Monkey, bear and elephant heads have front artwork, and many heads are a fan of faces.
        for look in ({"rig": "man", "head": "monkey"}, {"rig": "large", "head": "bear"},
                     {"rig": "man", "head": "elephant"}, {"rig": "man", "heads": 3}):
            self.assertTrue(director.has_front_view(look, CATALOG), look)
        # Four-armed deities (Vishnu, Dhanvantari) have a front rig.
        self.assertTrue(director.has_front_view({"rig": "man", "extra_arms": 2}, CATALOG))


class SequencePlanDiagnosticsTests(unittest.TestCase):
    def setUp(self):
        self.rows = [(sid, "The hall is quiet.", 6, {}, None) for sid in ("s1", "s2", "s3")]
        self.hall = dict(id="hall", place="norse-hall", time="day", weather="calm", cast=["pandora"],
                         purpose="Opening")
        self.result = {
            "sequences": [self.hall],
            "lines": [dict(id=row[0], sequence="hall", presence={}) for row in self.rows],
        }

    def reject(self, *fragments):
        problems = []
        args = self.result, self.rows, CAST, {"norse-hall": "", "asgard": ""}, {}, {}
        self.assertEqual({}, director.sequence_plan(*args, require_presence=True, problems=problems))
        self.assertEqual({}, director.sequence_plan(*args, require_presence=True))
        for fragment in fragments:
            self.assertTrue(any(fragment in problem for problem in problems), problems)
        return problems

    def test_sequence_fields_report_independent_errors(self):
        self.hall.update(id="Bad ID", place="mead-hall", purpose="", cast=["thor"], time="midday", weather="fog")
        self.reject("id must start with a lowercase letter", "place 'mead-hall' is not a known place",
                    "use one of: asgard, norse-hall", "purpose must be a non-empty string",
                    "cast contains unknown ID 'thor'; allowed: hermes, pandora",
                    "time 'midday' must be one of: dawn, day, dusk, night",
                    "weather 'fog' must be one of: calm, wind, rain",
                    "line s1: sequence 'hall' must name a defined sequence")

    def test_diagnostics_are_capped(self):
        self.hall["cast"] = ["unknown"] * 12
        self.assertEqual(8, len(self.reject("cast contains unknown ID 'unknown'")))

    def test_sequence_shape_duplicate_and_cast_type(self):
        self.result["sequences"] += [None, dict(self.hall, cast="pandora")]
        self.reject("sequences[1]: expected a sequence object", "duplicate id", "cast must be a list")

    def test_world_plan_shape(self):
        self.result = {"sequences": {}, "lines": {}}
        self.reject("sequences must be a list", "lines must be a list")
        self.result = None
        self.reject("expected a JSON object with sequences and lines lists")

    def test_return_to_must_name_an_earlier_anchor(self):
        self.hall.update(return_to="palace", anchor=True)
        self.reject("return_to 'palace' must name an earlier sequence", "anchor must be omitted or false")

    def test_return_to_anchor_must_appear_earlier_in_narration(self):
        self.hall["anchor"] = True
        self.result["sequences"].append(dict(self.hall, id="return", return_to="hall", anchor=False))
        self.result["lines"][0]["sequence"] = "return"
        self.reject("line s1: sequence 'return' uses return_to 'hall' before that anchor appears")

    def test_lines_must_match_narration_ids_and_order(self):
        self.result["lines"] = [None, {"id": "s3"}]
        self.reject("line s1: lines[0] must be a line object",
                    "line s2: lines[1].id is 's3'; expected 's2'", "line s3: missing line object")
        self.result["lines"].extend([{"id": "s3"}, {"id": "extra"}])
        self.reject("lines[3]: unexpected extra entry 'extra'")

    def test_contiguity_and_unused_sequence(self):
        self.result["sequences"].extend(dict(self.hall, id=group) for group in ("other", "unused"))
        self.result["lines"][1]["sequence"] = "other"
        self.reject("line s3: sequence 'hall' resumes after a break", "sequence 'unused': no line uses this id")

    def test_presence_errors_include_line_and_sequence(self):
        self.result["lines"][0]["presence"] = {"facing": [["pandora", "hermes"]]}
        del self.result["lines"][1]["presence"]
        self.reject("line s1, sequence 'hall': presence.facing[0]", "use two distinct present cast IDs from: pandora",
                    "line s2: missing presence object")

    def test_model_repairs_multiple_reported_problems_on_retry(self):
        self.hall.update(place="mead-hall", weather="fog")
        del self.result["lines"][1]["presence"]

        def reply(settings, system, payload, tokens):
            request = json.loads(payload)
            if "fix_these_problems" not in request:
                return self.result
            place, weather, presence = request["fix_these_problems"]
            self.assertIn("sequence 'hall'", place)
            self.assertIn("place 'mead-hall'", place)
            self.assertIn("norse-hall", place)
            self.assertIn("weather 'fog' must be one of: calm, wind, rain", weather)
            self.assertIn("line s2: missing presence object", presence)
            repaired = request["previous_plan"]
            repaired["sequences"][0].update(place="norse-hall", weather="calm")
            repaired["lines"][1]["presence"] = {}
            return repaired

        with patch.object(director, "ask", side_effect=reply) as ask:
            plan = director.plan_world(None, "Thor", self.rows, CAST, "ancient", CATALOG, require_presence=True)
        self.assertEqual(2, ask.call_count)
        self.assertEqual(["pandora"], plan["s2"]["presence"]["present"])
        self.assertEqual("norse-hall", plan["s2"]["setting"])


class MythStoryStagingTests(unittest.TestCase):
    def setUp(self):
        self.cast = {
            "nachiketa": {"rig": "child", "role": "Young seeker who questions death"},
            "vajashravasa": {"rig": "elder", "role": "Father of Nachiketa"},
            "yama": gods.apply("yama", {"rig": "elder", "role": "Lord of death and dharma", "colour": "white"}),
        }

    def stage(self, sid, line, setting, group, raw=None):
        hint = {"story": True, "setting": setting, "sequence": {"id": group, "purpose": line, "cast": list(self.cast)}}
        return director.normalise(raw or {}, sid, line, 6, hint, self.cast, "ancient", CATALOG)

    def test_unnamed_hook_keeps_the_boy_and_the_house_setting(self):
        line = "Imagine a boy who walks into Death's own house and refuses to leave."
        shot = self.stage("s1", line, "underworld", "opening-hook", {
            "props": [{"id": "subject", "kind": "icon", "icon": "temple", "float": True}],
        })
        self.assertEqual("underworld", shot["setting"]["id"])
        self.assertEqual(["nachiketa"], [a["id"] for a in shot["actors"]])
        self.assertEqual([], shot["props"])
        self.assertTrue(any(a.get("who") == "nachiketa" and a["do"] == "move" for a in shot["timeline"]))

    def test_departure_frames_the_boy_and_keeps_the_destination_owner_offstage(self):
        line = "Angered, the father answers, 'I give you to Death,' and Nachiketa goes to Yama's abode."
        shot = self.stage("s4", line, "ashram", "sacrifice", {
            "actors": [{"id": "vajashravasa"}, {"id": "nachiketa"}, {"id": "yama"}],
            "camera": [{"t": 0, "shot": "close", "on": "vajashravasa"}],
        })
        director.apply_rules([shot], cast=self.cast)
        self.assertEqual({"vajashravasa", "nachiketa"}, {a["id"] for a in shot["actors"]})
        self.assertEqual([{"t": 0, "shot": "medium", "on": "nachiketa", "follow": True}], shot["camera"])
        self.assertTrue(any(a.get("who") == "nachiketa" and a["do"] == "move" for a in shot["timeline"]))

    def test_waiting_and_boons_use_narrated_counts_across_sequences(self):
        lines = [
            "Yama is away, so Nachiketa waits at the door three days without food.",
            "Yama returns and honors the boy's patience with three boons.",
            "For the first boon, Nachiketa asks that his father's anger be calmed and that he be welcomed home.",
            "For the second boon, Nachiketa asks to learn the fire sacrifice that leads to heaven, and Yama teaches it.",
            "For the third boon, Nachiketa asks whether a person survives after death. Yama hesitates.",
        ]
        shots = [self.stage(f"s{i + 5}", line, "underworld", "waiting" if i < 3 else "refusal", {
            "actors": [{"id": "nachiketa"}, {"id": "yama"}],
            "props": [{"id": "door", "kind": "locked-door"}],
        }) for i, line in enumerate(lines)]
        director.apply_rules(shots, cast=self.cast)
        self.assertEqual(["nachiketa"], [a["id"] for a in shots[0]["actors"]])
        self.assertIn("yama", {a["id"] for a in shots[1]["actors"]})
        self.assertTrue(all(p["kind"] != "locked-door" for shot in shots for p in shot["props"]))
        self.assertIn("mace", {p["kind"] for p in shots[1]["props"]})
        self.assertEqual([None, None] + [
            {"count": count, "total": 3, "label": "BOON", "label_first": True} for count in (1, 2, 3)
        ], [shot.get("counter") for shot in shots])

    def test_underworld_and_unlisted_divine_looks(self):
        yama = self.cast["yama"]
        self.assertEqual(("dark", "crown", "robe", "mace"),
                         (yama["skin"], yama["headwear"], yama["outfit"], yama["item"]))
        self.assertEqual("bident", gods.apply("hades", {})["item"])
        self.assertIn("split-face", gods.apply("hel", {})["attachments"])
        cast = {"traveler": {"rig": "man", "colour": "#61429b"},
                "dawn": gods.apply("dawn", {"rig": "elder", "groups": ["gods"]}),
                "dusk": gods.apply("dusk", {"rig": "elder", "role": "God of the evening"})}
        gods.distinct_looks(cast)
        self.assertEqual(3, len({look["colour"] for look in cast.values()}))
        for cid in ("dawn", "dusk"):
            self.assertEqual(("man", "crown", True), tuple(cast[cid][key] for key in ("rig", "headwear", "aura")))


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
        out = scene({}, narration="The jar waited.", hint={"icon": "jar"})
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
                     "timeline": [{"t": 2, "do": "show", "who": "glow"}]}, narration="A star appears.")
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
                                  {"t": 2, "do": "pick-up", "who": "pandora", "target": "jar"}]},
                    narration="Pandora and the jar.")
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
                               {"id": "beast", "kind": "icon", "icon": "camel", "at": "left"}]},
                    narration="Pandora watches the camel.")
        self.assertEqual([True, None], [p.get("float") for p in out["props"]])

    def test_wings_need_a_reason_in_the_script(self):
        winged = {"era": "ancient", "cast": {"zeus": {"rig": "elder", "attachments": ["wings"]}}}
        for lines, kept in ((["Zeus hands Pandora a sealed jar."], False), (["Icarus flies toward the sun."], True)):
            with patch.object(director, "ask", return_value=json.loads(json.dumps(winged))):
                _, cast = director.cast_for(("https://x", "k", "m"), "Myth", "", lines, [], CATALOG)
            self.assertEqual(kept, "attachments" in cast["zeus"], lines)

    def test_myth_looks_stay_on_the_figure_they_belong_to(self):
        cast = {"era": "ancient", "cast": {
            "ganesha": {"rig": "child", "head": "elephant", "headwear": "mukut"},
            "parvati": {"rig": "woman", "head": "elephant", "skin": "blue", "outfit": "sari"},
            "hanuman": {"rig": "man", "head": "monkey"},
            "krishna": {"rig": "man", "skin": "blue", "headwear": "peacock-crown"},
            "medusa": {"rig": "woman", "headwear": "snakes"},
            "athena": {"rig": "woman", "headwear": "snakes", "attachments": ["tail"]}}}
        norse = {"era": "ancient", "cast": {"thor": {"rig": "large", "headwear": "winged-helmet", "head": "dragon"}}}
        out = {}
        for reply in (cast, norse):
            with patch.object(director, "ask", return_value=json.loads(json.dumps(reply))):
                out.update(director.cast_for(("https://x", "k", "m"), "Myth", "", ["Ganesha eats."], [], CATALOG)[1])
        self.assertEqual(("elephant", "mukut"), (out["ganesha"]["head"], out["ganesha"]["headwear"]))
        self.assertNotIn("head", out["parvati"])
        self.assertNotEqual("blue", out["parvati"].get("skin"))
        self.assertEqual(("monkey", ["tail"]), (out["hanuman"]["head"], out["hanuman"]["attachments"]))
        self.assertEqual(("blue", "peacock-crown"), (out["krishna"]["skin"], out["krishna"]["headwear"]))
        self.assertEqual("snakes", out["medusa"]["headwear"])
        self.assertEqual("helmet", out["athena"]["headwear"], "Athena's own helmet, not Medusa's snakes")
        self.assertNotIn("attachments", out["athena"])
        self.assertEqual("none", out["thor"]["headwear"])
        self.assertNotIn("head", out["thor"])

    def test_stories_stage_cards_as_scenes(self):
        pack = packs.get(packs.DEFAULT_PACK)
        beats = [("info-compare~coin~gold coin~Gold versus food~Gold = shines; Food = feeds~ancient", "Gold cannot feed him.")]
        self.assertIsNotNone(director.plan_lines(beats, pack.with_format("explainer"))[0][4])
        self.assertIsNone(director.plan_lines(beats, pack.with_format("story"))[0][4])

    def test_known_gods_get_their_look_and_item(self):
        cast = {"era": "ancient", "cast": {"thor": {"rig": "man", "colour": "blue", "headwear": "crown"},
                                           "odin": {"rig": "man"}, "shiva": {"rig": "man"},
                                           "thrym": {"rig": "man"}, "farmer": {"rig": "man", "colour": "olive"}}}
        with patch.object(director, "ask", return_value=json.loads(json.dumps(cast))):
            _, out = director.cast_for(("https://x", "k", "m"), "Myth", "", ["Thor wakes in his hall."], [], CATALOG)
        self.assertEqual(("none", "red", "hammer"), tuple(out["thor"][k] for k in ("headwear", "colour", "item")))
        with patch.object(director, "ask", return_value=json.loads(json.dumps(cast))):
            _, out = director.cast_for(("https://x", "k", "m"), "Myth", "", ["Thor's hammer is stolen."], [], CATALOG)
        self.assertNotIn("item", out["thor"], "a plot item is not costume")
        self.assertIn("eye-patch", out["odin"]["attachments"])
        self.assertEqual(("blue-grey", "jata", "trishul"), tuple(out["shiva"][k] for k in ("skin", "headwear", "item")))
        self.assertTrue(out["thrym"]["giant"])
        self.assertEqual({"rig": "man", "colour": "olive"}, out["farmer"], "ordinary people are left alone")

    def test_removal_puts_people_at_sea_on_a_boat(self):
        wet = scene({"setting": {"id": "sea"}, "actors": [{"id": "hermes", "at": "center"}]}, era="ancient")
        wet["narration"] = "Hermes crossed the water in a boat."
        director.fix_by_removal(wet, ["scene s1: hermes would stand on water in sea; ..."], CATALOG)
        self.assertEqual("boat", wet["props"][-1]["kind"])
        self.assertEqual(wet["props"][-1]["id"], wet["actors"][0]["on"])

    def test_removal_puts_people_on_the_sand_when_the_line_names_no_boat(self):
        wet = scene({"setting": {"id": "sea"}, "actors": [{"id": "hermes", "at": "center"}]}, era="ancient")
        wet["narration"] = "Hermes waited by the water."
        director.fix_by_removal(wet, ["scene s1: hermes would stand on water in sea; ..."], CATALOG)
        self.assertEqual("sandy-shore", wet["setting"]["id"])
        self.assertEqual([], [p for p in wet["props"] if p["kind"] == "boat"])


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
        world = {"lines": [{"id": "s1", "place": "sea", "time": "day", "picture": "pandora sails home"},
                           {"id": "s2", "place": "atlantis", "time": "night", "picture": "pandora walks to a jar"}]}
        answers = iter([cast, world, staged, staged, staged])
        beats = [("scene-wide", "Pandora sailed home across the sea."),
                 ("scene-focus", "That night she walked to the jar.")]
        with patch.object(director, "ask", side_effect=lambda *a, **k: json.loads(json.dumps(next(answers)))), \
                patch.dict("os.environ", {"VISION_CHECK": "0"}):
            episode = director.direct("Pandora", beats, settings=("https://x", "k", "m"))
        self.assertEqual(["s1", "s2"], [s["id"] for s in episode["scenes"]])
        boat = next(p for p in episode["scenes"][0]["props"] if p["kind"] == "boat")
        self.assertEqual(boat["id"], episode["scenes"][0]["actors"][0]["on"])
        self.assertEqual([], director.check(episode))

    def test_patterns_are_choreographed_in_code(self):
        cast = {"era": "ancient", "cast": {"zeus": {"rig": "elder"}, "pandora": {"rig": "woman"}}}
        world = {"lines": [{"id": "s1", "place": "palace", "time": "dusk", "picture": "zeus gives pandora a jar"}]}
        staged = {"scenes": [{"id": "s1", "pattern": "handover", "who": ["zeus", "pandora"], "object": "jar"}]}
        answers = iter([cast, world, staged, staged])
        with patch.object(director, "ask", side_effect=lambda *a, **k: json.loads(json.dumps(next(answers)))), \
                patch.dict("os.environ", {"VISION_CHECK": "0"}):
            # The script's coarse "ancient" tag must not override the planned place.
            episode = director.direct("Pandora", [("scene-wide~jar~jar~~~ancient", "Zeus hands Pandora a sealed jar.")],
                                      settings=("https://x", "k", "m"))
        scene = episode["scenes"][0]
        self.assertEqual("Greek", episode["tradition"])
        self.assertEqual(("palace", "dusk"), (scene["setting"]["id"], scene["setting"]["time"]))
        self.assertIn("give", [a["do"] for a in scene["timeline"]])
        self.assertEqual([], director.check(episode))

    def test_a_planned_pattern_needs_no_staging_call(self):
        cast = {"era": "ancient", "cast": {"thor": {"rig": "large"}, "thrym": {"rig": "large"}}}
        world = {"lines": [{"id": "s1", "place": "mountains", "time": "dusk", "picture": "thor strikes thrym",
                            "pattern": "strike", "who": ["thor", "thrym"], "object": "hammer", "mood": "fear"}]}
        answers = iter([cast, world])  # a staging call would run out of answers and fail
        with patch.object(director, "ask", side_effect=lambda *a, **k: json.loads(json.dumps(next(answers)))), \
                patch.dict("os.environ", {"VISION_CHECK": "0"}):
            episode = director.direct("Thor", [("scene-wide", "Thor swings his hammer at the giant.")],
                                      settings=("https://x", "k", "m"))
        scene = episode["scenes"][0]
        self.assertEqual("Norse", episode["tradition"])
        self.assertEqual("mountains", scene["setting"]["id"])
        self.assertIn("strike", [a["do"] for a in scene["timeline"]])
        self.assertEqual("hammer", scene["props"][0]["kind"])

    def test_the_vision_check_never_restages_an_action_scene(self):
        cast = {"era": "ancient", "cast": {"thor": {"rig": "large"}, "thrym": {"rig": "large", "giant": True}}}
        world = {"lines": [{"id": "s1", "place": "mountains", "time": "dusk", "picture": "thor strikes thrym",
                            "pattern": "strike", "who": ["thor", "thrym"], "object": "hammer", "verb": "smashes"}]}
        answers = iter([cast, world])  # a restage call would run out of answers and fail
        calls = []

        def improve(episode, restage, expect=None, finish=None):
            calls.append(restage({"s1": ["Thor and Thrym stand apart"]}))
            return episode, [{"round": 0}]

        with patch.object(director, "ask", side_effect=lambda *a, **k: json.loads(json.dumps(next(answers)))), \
                patch("vision.improve", side_effect=improve):
            episode = director.direct("Thor", [("scene-wide", "Thor smashes the giant Thrym.")],
                                      settings=("https://x", "k", "m"))
        self.assertEqual([set()], calls, "nothing restaged")
        scene = episode["scenes"][0]
        self.assertIn("knock-back", [a["do"] for a in scene["timeline"]])
        self.assertEqual("smashes", scene["key"]["word"])

    def test_giants_are_giant_in_every_scene_even_freeform(self):
        cast = {**CAST, "thrym": {"rig": "large", "giant": True}}
        raw = {"actors": [{"id": "thrym", "at": "center"}, {"id": "hermes", "at": "left"}]}
        made = director.normalise(raw, "s1", "Thrym laughs.", 4.0, {}, cast, "ancient", CATALOG)
        scales = {a["id"]: a.get("scale", 1) for a in made["actors"]}
        self.assertGreaterEqual(scales["thrym"] / scales["hermes"], 1.8)
        raw["actors"][0]["scale"] = 0.9  # a model that forgot he is a giant
        made = director.normalise(raw, "s1", "Thrym laughs.", 4.0, {}, cast, "ancient", CATALOG)
        self.assertGreaterEqual(made["actors"][0]["scale"], 1.8)

    def test_the_world_plan_keeps_only_known_places(self):
        reply = {"lines": [{"id": "s1", "place": "hindu-temple", "time": "noon", "picture": "  ganesha eats  "},
                           {"id": "s2", "place": "atlantis"}, "junk"]}
        rows = [("s1", "a", 4, {}, None), ("s2", "b", 4, {}, None)]
        with patch.object(director, "ask", return_value=reply):
            plan = director.plan_world(("https://x", "k", "m"), "Ganesha", rows, {"ganesha": {}}, "ancient", CATALOG)
        self.assertEqual("hindu-temple", plan["s1"]["setting"])
        self.assertEqual("ganesha eats", plan["s1"]["picture"])
        self.assertNotIn("time", plan["s1"])
        self.assertIn(plan["s2"]["setting"], CATALOG["settings"])
        self.assertTrue(plan["s2"]["sequence"]["id"])

    def test_story_state_runs_forward_until_the_story_changes_it(self):
        reply = {"lines": [
            {"id": "s1", "place": "norse-hall", "picture": "thor wakes", "pattern": "react", "who": ["thor"]},
            {"id": "s2", "place": "norse-hall", "picture": "thor in a veil", "pattern": "react", "who": ["thor"],
             "looks": {"thor": {"outfit": "dress", "headwear": "veil", "colour": "white", "rig": "child", "skin": "blue"},
                       "nobody": {"outfit": "dress"}},
             "holds": {"thor": "gem", "nobody": "sword"}},
            {"id": "s3", "place": "norse-hall", "picture": "the feast", "pattern": "react", "who": ["thor"]},
            {"id": "s4", "place": "norse-hall", "picture": "veil off", "pattern": "react", "who": ["thor"],
             "looks": {"thor": "reset"}, "holds": {"thor": "hammer"}},
            {"id": "s5", "place": "norse-hall", "picture": "hammer gone", "pattern": "react", "who": ["thor"],
             "holds": {"thor": None}}]}
        rows = [(f"s{i}", "x", 4, {}, None) for i in range(1, 6)]
        with patch.object(director, "ask", return_value=reply):
            plan = director.plan_world(("https://x", "k", "m"), "Thor", rows, {"thor": {}}, "ancient", CATALOG)
        self.assertNotIn("looks", plan["s1"])
        self.assertEqual({"outfit": "dress", "headwear": "veil", "colour": "white"}, plan["s2"]["looks"]["thor"],
                         "only a disguise: no new body or skin, and no unknown characters")
        self.assertEqual({"thor": "gem"}, plan["s2"]["holds"])
        self.assertEqual(plan["s2"]["looks"], plan["s3"]["looks"], "the disguise lasts")
        self.assertEqual({"thor": "gem"}, plan["s3"]["holds"], "and so does what is held")
        self.assertNotIn("looks", plan["s4"])
        self.assertEqual({"thor": "hammer"}, plan["s4"]["holds"])
        self.assertNotIn("holds", plan["s5"], "let go or taken")

    def test_feasts_and_wedding_halls_are_indoors(self):
        reply = {"lines": [
            {"id": "s1", "place": "jotunheim", "picture": "thor charges the giant's halls", "pattern": "strike",
             "who": ["thor", "thrym"]},
            {"id": "s2", "place": "jotunheim", "picture": "the bride eats at the wedding feast", "pattern": "eat",
             "who": ["thor"]},
            {"id": "s3", "place": "mountains", "picture": "a feast in the mountains", "pattern": "eat", "who": ["thor"]}]}
        rows = [("s1", "Thor charges the giant's halls.", 4, {}, None), ("s2", "At the wedding feast the bride eats.", 4, {}, None),
                ("s3", "A feast is laid.", 4, {}, None)]
        with patch.object(director, "ask", return_value=reply):
            plan = director.plan_world(("https://x", "k", "m"), "Thor", rows, {"thor": {}, "thrym": {}}, "ancient", CATALOG)
        self.assertEqual(["jotunheim", "giant-hall", "giant-hall"], [plan[f"s{i}"]["setting"] for i in (1, 2, 3)],
                         "the feast stays in the hall once it moves indoors")

    def test_story_state_dresses_and_arms_the_scene(self):
        cast = {"thor": {"rig": "large"}, "loki": {"rig": "slim"}}
        hint = {"looks": {"thor": {"outfit": "dress", "headwear": "veil"}, "ghost": {"outfit": "dress"}},
                "holds": {"thor": "hammer", "loki": "bride"}, "beat": {"pattern": "confront"}}
        raw = {"actors": [{"id": "thor", "at": "left"}, {"id": "loki", "at": "right"}], "props": []}
        out = director.story_state(raw, hint, cast, CATALOG)
        self.assertEqual({"thor": {"outfit": "dress", "headwear": "veil"}}, out["looks"])
        self.assertEqual(["hammer"], [p["kind"] for p in out["props"]], "a person is never held as an icon")
        self.assertEqual("thor-held", out["actors"][0]["holding"])
        hint["beat"]["pattern"] = "embrace"
        raw = {"actors": [{"id": "thor", "at": "left"}], "props": []}
        self.assertEqual([], director.story_state(raw, hint, cast, CATALOG)["props"], "hands are busy in a hug")
        scene = director.normalise({"actors": [{"id": "thor", "at": "left"}],
                                    "looks": {"thor": {"outfit": "dress", "material": "stone", "rig": "child"},
                                              "loki": {"outfit": "robe"}}}, "s1", "x", 4, {}, cast, "ancient", CATALOG)
        self.assertEqual({"thor": {"outfit": "dress", "material": "stone"}}, scene["looks"])

    def test_winged_sandals_do_not_grow_wings(self):
        winged = {"era": "ancient", "cast": {"perseus": {"rig": "man", "attachments": ["wings"]}}}
        for lines, kept in ((["He flies away on winged sandals."], False), (["Icarus flies toward the sun."], True),
                            (["Perseus flies on winged sandals, and Icarus's wings melt."], True)):
            with patch.object(director, "ask", return_value=json.loads(json.dumps(winged))):
                _, cast = director.cast_for(("https://x", "k", "m"), "Myth", "", lines, [], CATALOG)
            self.assertEqual(kept, "attachments" in cast["perseus"], lines)


class RoomTests(unittest.TestCase):
    places = {"indian-palace": "", "cave": "", "riverbank": "", "ancient-courtyard": "", "underworld": ""}
    rooms = {r: "" for r in ("treasury", "kitchen", "feast-hall", "shrine", "garden", "gate", "throne", "bedchamber")}

    def words(self, place, line):
        return director.place_words({"setting": place}, line, self.places, self.rooms)

    def test_a_line_that_names_a_room_is_shown_there(self):
        self.assertEqual("treasury", self.words("indian-palace",
                                                "Kubera orders his storehouse opened, and the servants find it empty.")["room"])
        self.assertTrue(self.words("indian-palace", "Kubera orders his storehouse opened, and it is empty.")["empty"])
        self.assertEqual("garden", self.words("ancient-courtyard", "He touches a rose in the garden.")["room"])
        self.assertEqual("feast-hall", self.words("indian-palace", "Kubera prepares a grand feast.")["room"])
        self.assertNotIn("empty", self.words("indian-palace", "Kubera prepares a grand feast."))

    def test_a_cave_has_no_bedchamber(self):
        self.assertNotIn("room", self.words("cave", "Medusa sleeps in her cave, her snakes still."))

    def test_rivers_are_on_the_riverbank_but_the_styx_stays_below(self):
        entry = self.words("ancient-courtyard", "The god tells him to wash in the river Pactolus.")
        self.assertEqual("riverbank", entry["setting"])
        self.assertNotIn("room", entry)
        self.assertEqual("underworld", self.words("underworld", "Charon rows across the river of the dead.")["setting"])


class FootingTests(unittest.TestCase):
    catalog = {"settings": {"sea": {"water": True}, "sky": {}, "norse-hall": {}}, "rooms": {"bedchamber": {}}}

    def test_a_named_cliff_is_stood_on_before_anyone_gets_a_boat(self):
        scene = {"setting": {"id": "sea"}, "actors": [{"id": "hanuman", "at": "left"}, {"id": "jambavan", "at": "right"}],
                 "props": [{"id": "edge", "kind": "cliff", "at": "left"}], "timeline": []}
        director.afloat(scene, {}, self.catalog)
        self.assertEqual("edge", scene["actors"][0]["on"])
        self.assertEqual("left", scene["actors"][0]["at"])
        self.assertEqual("boat-jambavan", scene["actors"][1]["on"])

    def test_everyone_flies_in_the_sky_and_storms_stay_outdoors(self):
        sky = {"setting": {"id": "sky"}, "actors": [{"id": "hanuman", "at": "center"}], "props": [], "timeline": []}
        director.afloat(sky, {}, self.catalog)
        self.assertEqual("fly", sky["actors"][0]["pose"])
        room = {"setting": {"id": "norse-hall", "room": "bedchamber"}, "actors": [{"id": "thor", "at": "center"}],
                "props": [{"id": "cloud", "kind": "storm-cloud", "at": "right"}, {"id": "bed", "kind": "bed", "at": "left"}],
                "timeline": [{"t": 1, "do": "effect", "kind": "flash", "from": "cloud"}]}
        director.afloat(room, {}, self.catalog)
        self.assertEqual(["bed"], [p["id"] for p in room["props"]])
        self.assertEqual([], room["timeline"], "the cloud's lightning goes with it")


class CreatureTests(unittest.TestCase):
    rigs = ["man", "woman", "wolf", "raven", "wyvern", "cyclops", "griffin", "giant-spider"]

    def test_named_monsters_become_their_creatures(self):
        self.assertEqual({"creature": "sea-serpent"}, gods.creature("surasa", {"rig": "woman"}, self.rigs))
        self.assertEqual({"creature": "world-serpent"}, gods.creature("jormungandr", {}, self.rigs))
        self.assertEqual({"creature": "nidhogg"}, gods.creature("nidhogg", {}, self.rigs))
        self.assertEqual({"creature": "ship-of-nails"}, gods.creature("naglfar", {}, self.rigs))
        self.assertEqual({"creature": "giant-wolf"}, gods.creature("fenrir", {"giant": True}, self.rigs))
        self.assertEqual({"creature": "hydra"}, gods.creature("kaliya", {}, self.rigs))
        self.assertEqual({"creature": "kraken"}, gods.creature("charybdis", {}, self.rigs))
        self.assertEqual("wolf", gods.creature("fenrir", {"rig": "large"}, self.rigs)["rig"])
        self.assertEqual({"creature": "snake"}, gods.creature("serpent", {"creature": "snake"}, self.rigs))
        for person in ("hanuman", "thor", "medusa", "sita", "perseus"):
            self.assertIsNone(gods.creature(person, {"rig": "man"}, self.rigs), person)

    def test_a_creature_staged_as_an_actor_is_drawn_as_its_prop(self):
        cast = {"hanuman": {"rig": "man"}, "surasa": {"creature": "sea-serpent"}}
        raw = {"setting": {"id": "sea"}, "actors": [{"id": "hanuman", "at": "left", "pose": "fly"},
                                                    {"id": "surasa", "at": "right", "emotion": "angry"}],
               "timeline": [{"t": 1, "do": "emote", "who": "surasa", "emotion": "angry"},
                            {"t": 1.5, "do": "move", "who": "surasa", "to": "center"}]}
        scene = director.normalise(raw, "s1", "Surasa rises", 4.0, {}, cast, "ancient", CATALOG)
        self.assertEqual(["hanuman"], [a["id"] for a in scene["actors"]])
        self.assertIn({"id": "surasa", "kind": "sea-serpent", "at": "right"}, scene["props"])
        self.assertEqual(["move"], [a["do"] for a in scene["timeline"] if a.get("who") == "surasa"])


class KitRuleTests(unittest.TestCase):
    def test_component_rules_go_only_to_episodes_that_use_them(self):
        ganesha = "Ganesha races his brother around the world by circling his parents. {\"ganesha\": {\"rig\": \"large\"}}"
        self.assertEqual("", director.kit_rules(ganesha))
        sea = "Surasa rises from the waves to swallow Hanuman. {\"surasa\": {\"creature\": \"sea-serpent\"}}"
        rules = director.kit_rules(sea)
        self.assertIn("kraken", rules)
        self.assertNotIn("portcullis", rules)
        self.assertIn("portcullis", director.kit_rules("The army storms the castle gatehouse"))
        self.assertIn("smoke-hole", director.kit_rules("Raven steals the light", plan=True))
        self.assertNotIn("choose freeform", director.kit_rules("Raven steals the light"))


class AnimalHeadTests(unittest.TestCase):
    def test_animal_headed_figures_get_their_heads_and_no_one_else_does(self):
        rig = CATALOG["rig_options"]
        for name, head in [("jambavan", "bear"), ("garuda", "bird"), ("minotaur", "bull"), ("narasimha", "lion"),
                           ("varaha", "boar"), ("hayagriva", "horse")]:
            self.assertEqual(head, gods.apply(name, {"rig": "man"}, rig)["head"], name)
        self.assertNotIn("head", director.myth_safety("king", {"rig": "man", "head": "bull"}))


class OnFootingTests(unittest.TestCase):
    def test_an_actor_on_a_cliff_stands_where_the_cliff_is(self):
        scene = {"setting": {"id": "sea"}, "actors": [{"id": "hanuman", "at": "left", "on": "rock"}],
                 "props": [{"id": "rock", "kind": "cliff", "at": "right"}], "timeline": []}
        director.afloat(scene, {}, {"settings": {"sea": {"water": True}}})
        self.assertEqual("right", scene["actors"][0]["at"])


class PlaceContinuityTests(unittest.TestCase):
    def plan(self, lines, picks):
        rows = [(f"s{i}", line, 4, {}, None) for i, line in enumerate(lines, 1)]
        reply = {"lines": [{"id": row[0], "place": pick} for row, pick in zip(rows, picks)]}
        with patch.object(director, "ask", return_value=reply) as ask:
            plan = director.plan_world(None, "a myth", rows, {}, "ancient", CATALOG)
        ask.assert_called_once()
        return [plan[row[0]]["setting"] for row in rows]

    def test_the_peak_stays_until_heaven_opens(self):
        lines = [
            "A cold wind sweeps the peak, and driving snow bites at the king and his hound.",
            "Yudhishthira looks down at the shimmering dog, unafraid, and stays beside it.",
            "Slowly, Yudhishthira looks back at the gates of light, the dog pressed against his leg.",
            "At the peak's edge, the king and his shining hound wait before the gates of light.",
            "Yudhishthira walks across the peak toward the gates, his father's glow ahead of him.",
            "Dharma spreads golden light over the peak, and the storm falls silent.",
            "Heaven opens its gates, and golden light pours out over the king and his god.",
            "Yudhishthira and Dharma walk side by side through the parting gates.",
            "A scruffy hound hid a god, and loyalty alone had opened the gates.",
        ]
        picks = ["snowy-mountain-path", "mount-meru", "svarga", "svarga", "svarga", "mountains",
                 "svarga", "svarga", "mountains"]
        self.assertEqual(["snowy-mountain-path"] * 6 + ["svarga"] * 3, self.plan(lines, picks))

    def test_travel_fallback_matches_terrain_in_the_catalogue(self):
        for line, expected in [
            ("Rama rides through the dunes.", "desert-road"),
            ("Rama rides across the snowfield.", "snowfield-road"),
            ("Rama walks along the road.", "hill-road"),
            ("Rama sails across the sea.", "sea"),
        ]:
            with self.subTest(line=line):
                self.assertEqual([expected], self.plan([line], ["indian-palace"]))

    def test_entering_a_palace_changes_the_set(self):
        lines = ["Athena waits.", "Athena enters the palace.", "Athena calls to Hermes."]
        self.assertEqual(["ancient-courtyard", "palace", "palace"],
                         self.plan(lines, ["ancient-courtyard", "palace", "ancient-courtyard"]))


class MaleReadTests(unittest.TestCase):
    def test_a_beardless_man_with_long_hair_does_not_read_as_a_woman(self):
        rig = CATALOG["rig_options"]
        orpheus = director.clean_look({"rig": "man", "hair": "long", "outfit": "robe", "beard": False}, rig)
        self.assertEqual("curly", orpheus["hair"])
        self.assertEqual("tunic", director.clean_look({"rig": "man", "outfit": "sari"}, rig)["outfit"])
        self.assertEqual("long", director.clean_look({"rig": "man", "hair": "long", "beard": True}, rig)["hair"])
        self.assertEqual("long", director.clean_look({"rig": "woman", "hair": "long"}, rig)["hair"])


class HeavenPlaceTests(unittest.TestCase):
    def test_heaven_lines_stand_in_svarga_not_open_sky(self):
        places = {"sky", "svarga"}
        entry = director.place_words({"setting": "sky"}, "The golden gates of heaven swing open.", places, set())
        self.assertEqual("svarga", entry["setting"])
        flying = director.place_words({"setting": "sky"}, "He flies up toward heaven.", places, set())
        self.assertEqual("sky", flying["setting"])


class EnsembleDirectorTests(unittest.TestCase):
    def test_seven_named_actors_replace_unmentioned_fillers_and_share_a_wide_frame(self):
        cast = {name: {"rig": "man"} for name in ("zeus", "hera", "ares", "athena", "apollo",
                                                  "artemis", "hermes", "visitor")}
        raw = {"actors": [{"id": cid, "at": "center"} for cid in reversed(cast)]}
        shot = director.normalise(raw, "s1", "Zeus, Hera, Ares, Athena, Apollo, Artemis, and Hermes wait.",
                                  5, {}, cast, "ancient", CATALOG)
        self.assertEqual(set(cast) - {"visitor"}, {a["id"] for a in shot["actors"]})
        xs = sorted(a["at"]["x"] for a in shot["actors"])
        self.assertEqual(1, len({round(b - a, 3) for a, b in zip(xs, xs[1:])}))
        self.assertTrue(shot["camera"][0]["shot"] == "wide" and len(shot["camera"][0]["frame"]) == 7)

    def test_fallen_members_stay_out_of_later_groups_until_revived(self):
        cast = {name: {"rig": "man", "groups": ["brothers"]} for name in ("thor", "loki", "baldr")}
        lines = ("The brothers set out.", "Loki and Baldr fall.", "They cross the desert.",
                 "Baldr comes back to life.", "The brothers walk.")
        rows = [(f"s{i}", line, 5, {}, None) for i, line in enumerate(lines)]
        planned = list(director.ensemble_rows(rows, cast))
        staged = [director.normalise({"actors": [{"id": "loki"}]}, *row[:4], cast, "ancient", CATALOG)
                  for row in planned]
        self.assertEqual({"loki", "baldr"}, {a["who"] for a in staged[1]["timeline"] if a["do"] == "fall-down"})
        self.assertEqual(["thor"], [a["id"] for a in staged[2]["actors"]])
        self.assertEqual({"thor", "baldr"}, {a["id"] for a in staged[-1]["actors"]})

    def test_casting_recovers_named_figures_missing_from_the_model_output(self):
        with patch.object(director, "ask", return_value={"era": "ancient", "cast": {"yudhishthira": {"rig": "man"}}}):
            _, cast = director.cast_for(None, "", "", ["Bhima, Nakula, and Sahadeva greet Yudhishthira."], (), CATALOG)
        self.assertTrue(cast["yudhishthira"]["beard"])
        self.assertEqual(("large", "mace"), (cast["bhima"]["rig"], cast["bhima"]["item"]))
        self.assertEqual(cast["nakula"]["rig"], cast["sahadeva"]["rig"])
        self.assertNotEqual(cast["nakula"]["colour"], cast["sahadeva"]["colour"])

class StoryContinuityTests(unittest.TestCase):
    def test_revealed_form_stays_retired_until_an_explicit_return(self):
        import story

        cast = {"hound": {}, "artemis": {}, "hunter": {}}
        rows = [
            ("s1", "The hound is revealed as Artemis."),
            ("s2", "Artemis tells the hunter why the hound followed him."),
            ("s3", "Artemis returns to hound form."),
            ("s4", "The hound walks into the forest."),
        ]
        retired = story.form_exclusions(rows, cast)
        self.assertEqual(set(), retired["s1"])
        self.assertEqual({"hound"}, retired["s2"])
        self.assertEqual({"artemis"}, retired["s4"])
        catalog = director.manifest()
        staged = director.normalise({"actors": [{"id": "hound", "at": "left"}]},
                                    *rows[1], 5, {"retired_forms": retired["s2"]}, cast, "ancient", catalog)
        self.assertNotIn("hound", {a["id"] for a in staged["actors"]})
        self.assertIn("artemis", {a["id"] for a in staged["actors"]})

    def test_visual_reveal_and_creature_prop_cleanup(self):
        import story

        cast = {"serpent": {"creature": "sea-serpent"}, "surasa": {}}
        rows = [("s1", "The serpent's scales melt away, and Surasa stands tall."),
                ("s2", "Surasa waves to the serpent's former opponent.")]
        retired = story.form_exclusions(rows, cast)
        scene = {"actors": [{"id": "surasa", "facing": "beast"}],
                 "props": [{"id": "beast", "kind": "sea-serpent"}],
                 "timeline": [{"do": "talk-to", "who": "surasa", "target": "beast"}],
                 "camera": [{"t": 0, "shot": "wide", "frame": ["surasa", "beast"]}]}
        story.remove_forms(scene, retired["s2"], cast)
        self.assertEqual([], scene["props"])
        self.assertEqual([], scene["timeline"])
        self.assertEqual(["surasa"], scene["camera"][0]["frame"])

    def test_explicit_reveals_stage_missing_forms_for_any_cast(self):
        cast = {"wolf": {"rig": "wolf"}, "freyja": {"rig": "woman"}}
        shot = director.normalise({}, "s1", "The wolf turns into Freyja.", 5, {}, cast, "ancient", director.manifest())
        action, = [a for a in shot["timeline"] if a["do"] == "reveal"]
        self.assertEqual(("wolf", "freyja"), (action["who"], action["target"]))
        self.assertEqual(1, len(shot["camera"]))

    def test_titles_wait_for_a_named_figures_first_visible_appearance(self):
        import story

        cast = {"duryodhana": {"name": "Duryodhana", "role": "eldest Kaurava"}, "soldier": {}}
        scenes = [{"duration": 5, "actors": [{"id": "duryodhana", "hidden": True}]},
                  {"duration": 5, "actors": [{"id": "duryodhana", "hidden": True}, {"id": "soldier"}],
                   "timeline": [{"do": "show", "who": "duryodhana", "t": 1}]},
                  {"duration": 5, "actors": [{"id": "duryodhana"}]}]
        story.add_titles(scenes, cast)
        self.assertNotIn("character_titles", scenes[0])
        self.assertEqual([{"name": "DURYODHANA", "role": "eldest Kaurava", "start": 1}],
                         scenes[1]["character_titles"])
        self.assertNotIn("character_titles", scenes[2])


class SkyStandingTests(unittest.TestCase):
    def test_someone_standing_in_open_sky_flies_instead_of_getting_a_boat(self):
        scene = {"setting": {"id": "sky"}, "actors": [{"id": "charioteer", "at": "center"}], "props": [],
                 "timeline": [{"t": 0.5, "do": "walk-to", "who": "charioteer", "target": "left"}], "camera": []}
        director.fix_by_removal(scene, ["scene s13: charioteer would stand on water in sky; ..."], CATALOG)
        self.assertEqual("fly", scene["actors"][0]["pose"])
        self.assertEqual([], scene["props"])
        self.assertEqual([], scene["timeline"])


class EpisodeContinuityTests(unittest.TestCase):
    cast = {"yudhishthira": {"rig": "man", "role": "eldest Pandava king seeking heaven", "groups": ["brothers"]},
            "bhima": {"rig": "large", "groups": ["brothers"]}, "draupadi": {"rig": "woman"},
            "dharma": {"rig": "man"}, "dog": {"rig": "dog"}, "indra": {"rig": "man", "role": "king of the gods"}}

    def test_only_the_subject_falls_and_the_king_is_visible(self):
        lines = {
            "s4": "Draupadi slips on the icy path and falls first into the snow. Yudhishthira says she loved Arjuna most.",
            "s8": "Bhima falls, undone by his gluttony, and Yudhishthira climbs on alone with the dog.",
            "s34": "Yudhishthira looks down at the empty snow where his brothers fell behind him.",
            "s35": "The king holds out his hand to his father Dharma, and they walk together through the gates.",
            "s36": "Yudhishthira kneels and presses his palm into the snow where his brothers fell.",
            "s38": "The snow slides from the king's shoulders and melts into golden light.",
            "s40": "Yudhishthira walks through heaven's gate beside his father Dharma, never leaving his loyal companion behind.",
        }
        rows = [(sid, line, 5, {"story": True}, None) for sid, line in lines.items()]
        planned = {row[0]: row for row in director.ensemble_rows(rows, self.cast)}
        self.assertEqual(["draupadi"], planned["s4"][3]["falling"])
        self.assertEqual(["bhima"], planned["s8"][3]["falling"])
        for sid in ("s34", "s35", "s36", "s38", "s40"):
            row = planned[sid]
            self.assertEqual([], row[3]["falling"], sid)
            shot = director.normalise({}, *row[:4], self.cast, "ancient", CATALOG)
            shown = {actor["id"] for actor in shot["actors"] if not actor.get("hidden")}
            self.assertIn("yudhishthira", shown, sid)
            self.assertNotIn("bhima", shown, sid)

    def test_a_fallen_character_explicitly_acts_again(self):
        rows = [("s1", "Bhima falls.", 5, {}, None), ("s2", "Bhima catches a branch.", 5, {}, None)]
        row = list(director.ensemble_rows(rows, self.cast))[1]
        shot = director.normalise({}, *row[:4], self.cast, "ancient", CATALOG)
        self.assertEqual(["bhima"], [actor["id"] for actor in shot["actors"]])

    def test_hound_reveal_retires_the_dog_across_later_mentions(self):
        import story

        lines = {
            "s22": "Yudhishthira's jaw drops as he recognises his father Dharma, god of justice, in the hound's glowing form.",
            "s30": "A scruffy hound hid a god, and loyalty alone had opened the gates.",
            "s31": "The scruffy hound's fur blazes gold as it steps over the threshold beside the king.",
            "s37": "The hound's golden glow falls across the frozen bars of heaven's gate.",
            "s39": "The scruffy hound is gone; Dharma, his father and the god of justice, stands in its place.",
        }
        for sid in ("s22", "s30", "s39"):
            self.assertIn("dog", story.form_exclusions([(sid, lines[sid])], self.cast)[sid])
        retired = story.form_exclusions(list(lines.items()) + [("return", "Dharma returns to hound form.")], self.cast)
        for sid, narration in lines.items():
            shot = director.normalise({"actors": [{"id": "dog"}, {"id": "dharma"}]}, sid, narration, 5,
                                      {"retired_forms": retired[sid]}, self.cast, "ancient", CATALOG)
            actors = {actor["id"]: actor for actor in shot["actors"]}
            if sid == "s22":
                self.assertIn("dog", actors)
                self.assertTrue(actors["dharma"]["hidden"])
                self.assertEqual(1, len(shot["camera"]))
                reveal, = [action for action in shot["timeline"] if action["do"] == "reveal"]
                self.assertEqual(("dog", "dharma"), (reveal["who"], reveal["target"]))
                self.assertTrue(any(a["do"] == "emote" and a["who"] == "yudhishthira" and a["emotion"] == "shock"
                                    for a in shot["timeline"]))
            else:
                self.assertNotIn("dog", actors, sid)
        self.assertEqual({"dharma"}, retired["return"])

    def test_disguise_begins_to_fall_away(self):
        import story

        rows = [("s21", "The hound's glowing shape trembles, and its scruffy disguise begins to fall away."),
                ("s22", "The king steps forward.")]
        self.assertEqual({"dog"}, story.form_exclusions(rows, self.cast)["s22"])

    def test_no_unspoken_props(self):
        cases = [
            ("s11", "Indra thunders from his golden chariot, calling the king a fool for choosing a beast.",
             {"actors": [{"id": "indra"}], "props": [{"id": "cow", "kind": "icon", "icon": "cow"}]}, "cow"),
            ("s27", "Dharma turns and offers his hand to Yudhishthira across the snow.",
             {"pattern": "handover", "who": ["dharma", "yudhishthira"]}, "gift"),
            ("s34", "Yudhishthira looks down at the empty snow where his brothers fell behind him.",
             {"pattern": "lesson", "who": ["yudhishthira"]}, "light bulb"),
            ("s35", "The king holds out his hand to his father Dharma, and they walk together through the gates.",
             {"pattern": "handover", "who": ["yudhishthira", "dharma"], "object": "gift"}, "gift"),
        ]
        for sid, line, raw, icon in cases:
            with self.subTest(scene=sid):
                shot = director.safe_normalise(raw, (sid, line, 5, {"story": True}), self.cast, "ancient", CATALOG)
                self.assertNotIn(icon, {p.get("icon") for p in shot["props"]})

    def test_heaven_gate_uses_the_set_and_light(self):
        raw = {"setting": {"id": "svarga"},
               "props": [{"id": side, "kind": "door"} for side in ("gate-left", "gate-right")],
               "timeline": [{"t": 1, "do": "open", "who": "gate-left.door"}]}
        line = "Heaven opens its gates, and golden light pours out over the king and his god."
        shot = director.normalise(raw, "s28", line, 5, {}, self.cast, "ancient", CATALOG)
        self.assertFalse(any(prop["kind"] == "door" for prop in shot["props"]))
        self.assertFalse(any(a["do"] == "open" for a in shot["timeline"]))
        self.assertTrue(any(a.get("kind") == "glow" for a in shot["timeline"]))



class SequenceTests(unittest.TestCase):
    def setUp(self):
        self.cast = {name: {"rig": "man"} for name in ("thor", "loki", "tyr")}
        self.rows = [(f"s{i}", line, 6, {"story": True}, None) for i, line in enumerate(
            ["Thor, Loki, and Tyr walk along the ridge.", "Loki falls.", "Tyr falls next.",
             "Earlier, Thor waits in the hall.", "Back on the ridge, Thor looks ahead."], 1)]
        self.reply = {"sequences": [
            {"id": "ridge", "place": "mountains", "time": "night", "weather": "wind",
             "cast": list(self.cast), "purpose": "the procession", "anchor": True},
            {"id": "hall", "place": "norse-hall", "time": "day", "weather": "calm",
             "cast": ["thor"], "purpose": "flashback to the hall"},
            {"id": "return", "return_to": "ridge", "cast": ["thor"], "purpose": "return to the ridge"},
        ], "lines": [{"id": row[0], "sequence": group, "place": "forest", "time": "dusk"}
                     for row, group in zip(self.rows, ("ridge", "ridge", "ridge", "hall", "return"))]}

    def plan(self):
        with patch.object(director, "ask", return_value=self.reply):
            return director.plan_world(None, "a myth", self.rows, self.cast, "ancient", CATALOG)

    def test_sequence_settings_override_per_line_places_and_anchor_return(self):
        plan = self.plan()
        setting = ("setting", "time", "weather")
        self.assertEqual([tuple(plan[row[0]][k] for k in setting) for row in self.rows],
                         [("mountains", "night", "wind")] * 3 + [("norse-hall", "day", "calm"),
                                                                ("mountains", "night", "wind")])
        self.assertEqual([plan[row[0]]["continue"] for row in self.rows], [False, True, True, False, False])
        self.assertEqual(plan["s5"]["sequence"]["anchor"], "ridge")

    def test_multi_line_headline_requires_a_turn_inside_its_sequence(self):
        self.reply["lines"][3]["sequence"] = "return"
        del self.reply["sequences"][1]
        turn = self.reply["sequences"][1]
        turn.update(headline="A DIVINE TRIAL", headline_at="s5")
        self.assertEqual("s5", self.plan()["s4"]["sequence"]["headline_at"])
        turn["headline_at"] = "s2"
        self.assertNotIn("headline", self.plan()["s4"]["sequence"])

    def test_headlines_are_validated_and_reserved_for_later_turns(self):
        opening, hall, returned = self.reply["sequences"]
        for item in (opening, hall, returned):
            item.update(headline="  a new   threat  ", subline="the watcher wakes")
        plan = self.plan()
        self.assertNotIn("headline", plan["s1"]["sequence"])
        self.assertEqual(plan["s4"]["sequence"]["headline"], "A NEW THREAT")
        self.assertEqual(plan["s4"]["sequence"]["subline"], "THE WATCHER WAKES")
        self.assertNotIn("headline", plan["s5"]["sequence"])
        hall["headline"] = "too many words for this title"
        returned["subline"] = "one two three four five six seven eight"
        plan = self.plan()
        self.assertNotIn("headline", plan["s4"]["sequence"])
        self.assertEqual(plan["s5"]["sequence"]["headline"], "A NEW THREAT")
        self.assertNotIn("subline", plan["s5"]["sequence"])

    def test_story_counters_follow_narrated_counts_and_reset_between_sequences(self):
        def beat(sid, narration, group="journey"):
            hint = {"story": True, "setting": "forest", "sequence": {"id": group, "purpose": "the ordeal", "cast": []}}
            return scene({}, sid, narration, hint=hint)

        staged = [
            beat("s1", "They stumbled one by one."),
            beat("s2", "The first brother fell."),
            beat("s3", "The wind howled."),
            beat("s4", "The second brother fell."),
            beat("s5", "All five brothers fell."),
            beat("s6", "The storm ended.", "later"),
            beat("s7", "Four of the nine orbs remained.", "later"),
            beat("s8", "Now seven of the nine were shining.", "later"),
            beat("s9", "Seven days passed.", "waiting"),
        ]
        self.assertNotIn("counter", staged[4])
        director.apply_rules(staged)
        self.assertEqual([item.get("counter") for item in staged], [
            None, {"count": 1, "total": 5, "label": "FALLEN"}, {"count": 1, "total": 5, "label": "FALLEN"},
            {"count": 2, "total": 5, "label": "FALLEN"}, {"count": 5, "total": 5, "label": "FALLEN"},
            None, {"count": 4, "total": 9, "label": "ORBS"}, {"count": 7, "total": 9, "label": "ORBS"},
            None,
        ])
        self.assertNotIn("counter", scene({}, narration="Seven days passed."))

    def test_climax_cues_use_the_acting_figures_fixed_colours(self):
        cast = {name: gods.apply(name, {"rig": "man"}) for name in ("medusa", "perseus", "thor")}
        hint = {"story": True, "setting": "forest", "sequence": {"id": "climax", "purpose": "the reversal", "cast": list(cast)}}
        raw = {"actors": [{"id": name} for name in cast]}
        for line, kind, source, target in (
            ("Medusa's gaze struck Perseus.", "beam", "medusa.face", "perseus"),
            ("Perseus was cursed by Medusa.", "beam", "medusa.hand", "perseus"),
            ("Thor's hammer struck the ground.", "shockwave", "thor.feet", None),
            ("Thor revealed his divine power.", "burst", "thor", None),
        ):
            with self.subTest(line=line):
                shot = director.normalise(raw, "s1", line, 5, hint, cast, "ancient", CATALOG)
                cue = next(cue for cue in shot["timeline"] if cue.get("kind") == kind)
                self.assertEqual((cue["from"], cue.get("to")), (source, target))
                self.assertEqual(cue["colour"], cast[source.split(".")[0]]["force_accent"])
                self.assertEqual(shot["accent"], cue["colour"])
                if kind == "burst":
                    self.assertTrue(cue["radial"])
        self.assertNotEqual(cast["thor"]["force_accent"], cast["medusa"]["force_accent"])

    def test_sequence_ids_must_be_known_unique_and_contiguous(self):
        import copy
        original = self.reply
        for label, mutate in (
            ("unknown", lambda reply: reply["lines"][1].update(sequence="missing")),
            ("duplicate", lambda reply: reply["sequences"].append(reply["sequences"][0])),
            ("reopened", lambda reply: reply["lines"][1].update(sequence="hall")),
            ("unknown cast", lambda reply: reply["sequences"][0]["cast"].append("unknown")),
            ("invalid anchor", lambda reply: reply["sequences"][2].update(return_to="hall")),
        ):
            with self.subTest(label=label):
                self.reply = copy.deepcopy(original)
                mutate(self.reply)
                plan = self.plan()
                self.assertTrue(all(entry["sequence"]["id"] in {row[0] for row in self.rows}
                                    for entry in plan.values()))

    def test_consecutive_falls_keep_the_party_walking_and_keep_fallen_actors_on_set(self):
        plan = self.plan()
        rows = list(director.ensemble_rows([
            (sid, line, duration, {**hint, **plan[sid]}, graphic)
            for sid, line, duration, hint, graphic in self.rows
        ], self.cast))
        scenes = [director.normalise({"setting": {"id": "forest", "time": "day"}, "transition_in": "whip"},
                                     *row[:4], self.cast, "ancient", CATALOG) for row in rows]
        director.apply_rules(scenes, {row[0]: row for row in rows})
        first, second, third = scenes[:3]
        self.assertEqual([first["transition_in"], second["transition_in"], third["transition_in"]],
                         ["dissolve", "continue", "continue"])
        self.assertEqual(first["setting"], second["setting"])
        self.assertEqual(second["setting"], third["setting"])
        self.assertEqual([a["at"] for a in first["actors"]],
                         [next(b["at"] for b in second["actors"] if a["id"] == b["id"]) for a in first["actors"]])
        self.assertIn("loki", [a["id"] for a in third["actors"]])
        self.assertEqual({a["who"] for a in third["timeline"] if "stride" in a}, {"thor", "tyr"})
        for scene, who in [(second, "loki"), (third, "tyr")]:
            fall = next(a for a in scene["timeline"] if a["do"] == "fall-down" and a["who"] == who)
            walk = next(a for a in scene["timeline"] if "stride" in a and a["who"] == who)
            self.assertLessEqual(walk["t"] + walk["duration"], fall["t"])
            self.assertEqual([(key["t"], key["shot"]) for key in scene["camera"]], [(0, "establishing")])
        self.assertEqual(scenes[-1]["setting"], first["setting"])
        self.assertEqual(next(a["at"] for a in first["actors"] if a["id"] == "thor"),
                         next(a["at"] for a in scenes[-1]["actors"] if a["id"] == "thor"))

    @unittest.skipUnless(INSTALLED, "animator not installed")
    def test_sequence_passes_the_animator_checker(self):
        plan = self.plan()
        rows = list(director.ensemble_rows([
            (sid, text, duration, {**hint, **plan[sid]}, graphic)
            for sid, text, duration, hint, graphic in self.rows
        ], self.cast))
        scenes = [director.normalise({}, *row[:4], self.cast, "ancient", CATALOG) for row in rows]
        director.apply_rules(scenes, {row[0]: row for row in rows})
        self.assertEqual(director.check({"scenes": scenes, "cast": self.cast}), [])

class RepairFallbackTests(unittest.TestCase):
    @unittest.skipUnless(INSTALLED, "animator not installed")
    def test_saved_mountain_sequence_passes_without_restaging(self):
        path = Path(__file__).parent / "fixtures/yudhishthira-v4.mp4.progress.json"
        planner = json.loads(path.read_text())["planner"]
        with patch("director.stage", side_effect=AssertionError("Unexpected model call")) as stage, \
                patch("vision.improve", side_effect=lambda episode, *args, **kwargs: (episode, [])):
            episode = director.direct("Yudhishthira", planner["beats"][:-1], packs.get("general").with_format("story"),
                                      saved=planner["director"], settings=("unused",))
        stage.assert_not_called()
        self.assertEqual("Indian", episode["tradition"])
        # Sentence shots (shotlist.py) cut each line into a picture per sentence, so the 14 lines are at least 14 scenes.
        lines = {scene["id"].rstrip("abcdefghijklmnopqrstuvwxyz") for scene in episode["scenes"]}
        self.assertEqual(14, len(lines))
        self.assertGreaterEqual(len(episode["scenes"]), 14)
        self.assertEqual([], director.check(episode))

    @unittest.skipUnless(INSTALLED, "animator not installed")
    def test_local_staging_failure_preserves_the_episode(self):
        first = scene({"actors": [{"id": "pandora", "at": "center"}]})
        broken = scene({"actors": [{"id": "pandora", "at": "center"}]}, sid="s2")
        third = scene({"actors": [{"id": "pandora", "at": "center"}]}, sid="s3")
        broken["timeline"].append({"t": 1, "do": "unsupported-movement", "who": "pandora"})
        setting = broken["setting"]["id"]
        episode = {"scenes": [first, broken, third], "cast": CAST}
        self.assertTrue(any(sid == "s2" for sid, _ in director.check(episode)))

        attempts = []
        director.repair(episode, attempts.append, CATALOG)

        self.assertEqual(2, len(attempts))
        self.assertTrue(all(set(attempt) == {"s2"} for attempt in attempts))
        self.assertEqual(["s1", "s2", "s3"], [item["id"] for item in episode["scenes"]])
        self.assertEqual((setting, ["pandora"], [], [{"t": 0, "shot": "establishing"}]),
                         (broken["setting"]["id"], [actor["id"] for actor in broken["actors"]],
                          broken["timeline"], broken["camera"]))
        self.assertIs(episode["scenes"][0], first)
        self.assertIs(episode["scenes"][2], third)
        self.assertEqual([], director.check(episode))


class SavedEpisodeStagingTests(unittest.TestCase):
    cast = {
        "yudhishthira": {"rig": "man", "groups": ["brothers", "pandavas"]},
        "dog": {"rig": "dog"},
        "indra": {"rig": "man", "groups": ["gods"]},
        "dharma": {"rig": "elder", "groups": ["gods"]},
        "draupadi": {"rig": "woman"},
        "janamejaya": {"rig": "man"},
        "vaishampayana": {"rig": "elder"},
        **{cid: {"rig": "man", "groups": ["brothers", "pandavas"]}
           for cid in ("bhima", "arjuna", "nakula", "sahadeva")},
    }
    arrival = "Indra descends in a golden chariot and invites Yudhishthira to heaven."
    reveal = "The dog transforms into Dharma, Yudhishthira's father, standing in shining light."
    praise = "Dharma praises Yudhishthira's steadfastness, saying his loyalty to the dog proved his righteousness."
    reunion = "Yudhishthira runs to his brothers and Draupadi in heaven and embraces them."

    def shots(self, lines, raw, setting="snowy-mountain-path"):
        cast = copy.deepcopy(self.cast)
        sequence = {"id": "trial", "purpose": "The trial", "cast": list(cast)}
        rows = [(f"s{i}", line, 6, {"story": True, "setting": setting, "sequence": sequence,
                                    "continue": i > 1}, None) for i, line in enumerate(lines, 1)]
        retired = story.form_exclusions(rows, cast)
        rows = list(director.ensemble_rows(rows, cast))
        for row in rows:
            row[3]["retired_forms"] = retired[row[0]]
        scenes = [director.normalise(spec, *row[:4], cast, "ancient", CATALOG)
                  for spec, row in zip(raw, rows)]
        return director.apply_rules(scenes, {row[0]: row for row in rows}, cast)

    def test_walking_hook_uses_the_journey_and_only_its_party(self):
        hook = ("Imagine King Yudhishthira walking north with his brothers, Draupadi and a stray dog, "
                "in the Mahaprasthanika Parva.")
        fall = "Draupadi falls first on the steep mountain path, and the others walk on."
        reunion = "In heaven, Yudhishthira is reunited with his brothers and with Draupadi, who has been there all along."
        rows = [(f"s{i}", line, 6, {"story": True}, None)
                for i, line in enumerate((hook, fall, reunion), 1)]
        reply = {"sequences": [
            {"id": "opening", "place": "svarga", "purpose": "A preview of the reunion", "cast": []},
            {"id": "ascent", "place": "snowy-mountain-path", "purpose": "The pilgrims climb north", "anchor": True, "cast": []},
            {"id": "reunion", "place": "svarga", "purpose": "Reunion in heaven", "cast": ["indra"]},
        ], "lines": [{"id": row[0], "sequence": group}
                     for row, group in zip(rows, ("opening", "ascent", "reunion"))]}
        for sequence in reply["sequences"]:
            sequence.update(time="day", weather="wind")
        cast = copy.deepcopy(self.cast)
        with patch.object(director, "ask", return_value=reply):
            plan = director.plan_world(None, "A myth", rows, cast, "ancient", CATALOG)
        shot = director.normalise({}, "s1", hook, 6, plan["s1"], cast, "ancient", CATALOG)
        self.assertEqual("snowy-mountain-path", shot["setting"]["id"])
        self.assertEqual(set(cast) - {"indra", "dharma", "janamejaya", "vaishampayana"},
                         {actor["id"] for actor in shot["actors"]})
        self.assertEqual({actor["id"] for actor in shot["actors"]},
                         {cue["who"] for cue in shot["timeline"] if cue.get("stride")})

    def test_hook_replaces_narrator_frame_with_climax(self):
        hook = "Imagine being offered paradise in a golden chariot, on one condition: abandon the only creature still loyal to you."
        frame = "Janamejaya asks Vaishampayana how the Pandavas made their final journey."
        rows = [(f"s{i}", line, 6, {}, None) for i, line in enumerate((hook, frame, self.arrival), 1)]
        reply = {"sequences": [
            {"id": "frame", "place": "ashram", "time": "day", "weather": "calm", "purpose": "frame story",
             "cast": ["janamejaya", "vaishampayana"]},
            {"id": "arrival", "place": "snowy-mountain-path", "time": "day", "weather": "wind", "purpose": "the choice",
             "cast": ["yudhishthira", "dog", "indra"], "anchor": True},
        ], "lines": [{"id": row[0], "sequence": group} for row, group in zip(rows, ("frame", "frame", "arrival"))]}
        with patch.object(director, "ask", return_value=reply):
            plan = director.plan_world(None, "A myth", rows, self.cast, "ancient", CATALOG)
        cast = copy.deepcopy(self.cast)
        shot = director.normalise({"actors": [{"id": "vaishampayana", "holding": "car"}],
                                   "props": [{"id": "car", "kind": "chariot", "scale": 0.25}]},
                                  "s1", hook, 6, plan["s1"], cast, "ancient", CATALOG)
        car, = [p for p in shot["props"] if p["kind"] == "celestial-chariot"]
        actors = {a["id"]: a for a in shot["actors"]}
        self.assertEqual("snowy-mountain-path", shot["setting"]["id"])
        self.assertEqual({"yudhishthira", "dog", "indra"}, set(actors))
        self.assertEqual(car["id"], actors["indra"]["on"])
        self.assertTrue(car["aura"])
        self.assertGreaterEqual(car["scale"], 1)
        self.assertLess(car["at"]["y"], 0.5)
        self.assertFalse(any(a.get("holding") == car["id"] for a in actors.values()))
        self.assertEqual("ashram", plan["s2"]["setting"])

    def test_refusing_passenger_stays_with_dog_through_reveal_and_can_board_later(self):
        line = "Indra's chariot arrives to carry Yudhishthira to heaven, but he refuses to board without the dog."
        cast = copy.deepcopy(self.cast)
        cast["yudhishthira"]["role"] = "king"
        scene = {"id": "s10", "narration": line, "duration": 6, "setting": {"id": "snowy-mountain-path"},
                 "actors": [{"id": "indra", "at": "right"}, {"id": "dog", "at": "right"},
                            {"id": "yudhishthira", "at": "right", "on": "car", "pose": "sit", "scale": 0.56}],
                 "props": [{"id": "car", "kind": "celestial-chariot", "at": "right"}], "timeline": [],
                 "camera": [{"t": 0, "shot": "wide"}]}
        stale = copy.deepcopy(scene)
        director.spectacle.stage(scene, line, cast, CATALOG)
        prince = lambda shot: next(a for a in shot["actors"] if a["id"] == "yudhishthira")
        self.assertNotIn("on", prince(scene))
        self.assertNotIn("scale", prince(scene))
        self.assertAlmostEqual(0.13, director.spectacle.SLOTS["right"] / 1280 - prince(scene)["at"]["x"])
        self.assertEqual("descend", scene["timeline"][0]["do"])
        reveal = {**copy.deepcopy(stale), "id": "s11", "narration": self.reveal, "transition_in": "continue"}
        board = {**copy.deepcopy(stale), "id": "s12", "narration": "Indra lifts the king into the chariot."}
        prince(board).pop("on")
        director.staging_preflight([stale, reveal, board], cast, repair=True)
        self.assertEqual(["indra"], [a["id"] for a in stale["actors"] if a.get("on")])
        self.assertNotIn("on", prince(reveal))
        self.assertEqual("car", prince(board)["on"])

    def test_arrival_and_ascent_keep_riders_attached_with_continuity(self):
        lines = ["Indra waits beside Yudhishthira.", self.arrival,
                 "Indra argues that the dog is unfit for heaven and cannot enter there.",
                 "Indra's chariot carries Yudhishthira up through the clouds toward heaven.",
                 "Indra steps down from the chariot."]
        first, arrival, dispute, ascent, exit_shot = self.shots(lines, [{} for _ in lines])
        self.assertEqual("dissolve", arrival["transition_in"])
        self.assertNotEqual(first["sequence"]["id"], arrival["sequence"]["id"])
        descend = next(a for a in arrival["timeline"] if a["do"] == "descend")
        self.assertEqual(descend["who"], next(a["on"] for a in dispute["actors"] if a["id"] == "indra"))
        rise = next(a for a in ascent["timeline"] if a["do"] == "ascend")
        self.assertEqual(1, len({a["on"] for a in ascent["actors"] if a["id"] in {"indra", "yudhishthira"}}))
        self.assertEqual(rise["who"], next(a["on"] for a in ascent["actors"] if a["id"] == "yudhishthira"))
        self.assertIsNone(next(a for a in exit_shot["actors"] if a["id"] == "indra").get("on"))

    def test_disguise_retires_after_reveal_and_cannot_leak_through_carry(self):
        first, reveal, praise = self.shots(
            ["Yudhishthira walks with the dog.", self.reveal, self.praise],
            [{"actors": [{"id": "dog", "at": "left"}]}, {"props": [{"id": "copy", "kind": "icon", "icon": "dog"}]},
             {"actors": [{"id": "dog", "at": "right"}]}])
        form = next(a for a in reveal["timeline"] if a["do"] == "reveal")
        actors = {a["id"]: a for a in reveal["actors"]}
        self.assertEqual(("dog", "dharma"), (form["who"], form["target"]))
        self.assertEqual(actors["dog"]["at"], actors["dharma"]["at"])
        self.assertNotIn("copy", {p["id"] for p in reveal["props"]})
        self.assertNotIn("dog", {a["id"] for a in praise["actors"]})
        self.assertEqual("continue", praise["transition_in"])

    @unittest.skipUnless(INSTALLED, "animator not installed")
    def test_preflight_reports_and_repairs_missing_cast_rider_and_retired_form(self):
        lines = [
            self.arrival, self.reveal, self.praise,
            "Dharma, who had come as the dog, reveals the hellish scene was a trial set by the gods.",
            "Indra tells Yudhishthira that his brothers and Draupadi have already gone to heaven.",
            self.reunion,
        ]
        scenes = self.shots(lines, [{} for _ in lines])
        next(a for a in scenes[0]["actors"] if a["id"] == "indra").pop("on")
        scenes[2]["props"].append({"id": "stray", "kind": "icon", "icon": "dog", "at": "left"})
        reunion = scenes[-1]
        reunion["actors"] = [a for a in reunion["actors"] if a["id"] == "yudhishthira"]
        problems = director.staging_preflight(scenes, self.cast)
        self.assertTrue(any("rider indra" in issue for _, issue in problems))
        self.assertTrue(any("retired form stray" in issue for _, issue in problems))
        self.assertTrue(any("named character draupadi" in issue for _, issue in problems))
        attempts = []
        director.repair({"scenes": scenes, "cast": self.cast}, attempts.append, CATALOG)
        self.assertEqual([], attempts)
        self.assertEqual([], director.staging_preflight(scenes, self.cast))
        self.assertTrue({"indra", "dharma"} <= {a["id"] for a in scenes[3]["actors"]})
        relatives = {"bhima", "arjuna", "nakula", "sahadeva", "draupadi"}
        self.assertTrue(relatives <= {a["id"] for a in scenes[4]["actors"]})
        self.assertEqual(relatives | {"yudhishthira"}, {a["who"] for a in reunion["timeline"] if a["do"] == "embrace"})
        self.assertTrue(any(a["do"] == "run-to" and a["target"] in relatives for a in reunion["timeline"]))


class SavedMountainContinuityTests(unittest.TestCase):
    def test_v8_saved_lines_restore_the_journey_and_reunion(self):
        cast = {**SavedEpisodeStagingTests.cast, "duryodhana": {"rig": "man"}}
        lines = [
            "The Mahabharata's Mahaprasthanika Parva shows Yudhishthira walking north over sand, stones and snow, a dog at his heels.",
            "Draupadi falls on the climb. Bhima asks why; Yudhishthira says she loved Arjuna more than the others.",
            "Sahadeva falls next. Yudhishthira says he thought himself the wisest, and wisdom without humility left him.",
            "Nakula falls, and Yudhishthira says he was too proud of his beauty.",
            "Arjuna falls. Yudhishthira says he boasted of defeating all enemies in a day, and broke that promise.",
            "Bhima falls. Yudhishthira names his gluttony and his pride in his strength, then walks on without looking back.",
            "Alone now, Yudhishthira climbs the mountain, and the scruffy dog keeps pace through the silent cold.",
            "Indra arrives in a radiant chariot, offering heaven, but the dog must stay behind.",
            "Yudhishthira refuses to enter heaven without the dog: abandoning a faithful companion is not righteous.",
            "The scruffy dog transforms into Dharma, god of righteousness and Yudhishthira's father, praising his loyalty.",
            "In heaven, Yudhishthira sees Duryodhana enjoying glory, and asks to be taken where his brothers are.",
            "His face crumples at the cries. Gods reveal the test; he embraces Draupadi and brothers. Faithfulness outlasts reward.",
        ]
        groups = ("walk",) * 3 + ("falls",) * 3 + ("mountain",) * 4 + ("heaven",) * 2
        party = ["yudhishthira", "dog", "draupadi", "sahadeva", "nakula", "arjuna", "bhima"]
        actors = [
            party, party, party, ["nakula", "yudhishthira"], ["arjuna", "yudhishthira"],
            ["bhima", "yudhishthira"], party[:2], ["indra", *party[:2]], ["indra", *party[:2]],
            ["indra", "dog", "dharma", "yudhishthira"], ["yudhishthira", "indra", "duryodhana", "bhima"],
            ["yudhishthira", "indra", "dharma", "duryodhana", "nakula"],
        ]
        scenes = [
            {"id": f"s{i + 2}", "narration": line, "duration": 8,
             "setting": {"id": "svarga" if group == "heaven" else "snowy-mountain-path"},
             "sequence": {"id": group, "cast": party if group == "walk" else ids},
             "actors": [{"id": cid, "at": "left"} for cid in ids],
             "props": [], "timeline": [], "camera": [{"t": 0, "shot": "wide"}]}
            for i, (line, group, ids) in enumerate(zip(lines, groups, actors))
        ]
        scenes[7]["props"] = [{"id": "lightning", "kind": "lightning", "at": "right"}]
        scenes[-2]["actors"][-1]["pose"] = "lie"
        scenes[-1]["actors"][-1]["pose"] = "lie"
        scenes[-1]["timeline"] = [{"t": 2, "do": "fall-down", "who": "yudhishthira"}]
        scenes[4]["actors"][0]["pose"] = "lie"
        director.apply_rules(scenes, cast=cast)
        self.assertEqual([1, 2, 3, 4, 5], [s["counter"]["count"] for s in scenes[1:6]])
        self.assertTrue(all(s["counter"]["label"] == "FALLEN" for s in scenes[1:6]))
        self.assertNotIn("counter", scenes[6])
        self.assertTrue({"arjuna", "bhima", "dog"} <= {a["id"] for a in scenes[3]["actors"]})
        for scene, cid in zip(scenes[1:6], party[2:]):
            actor = next(a for a in scene["actors"] if a["id"] == cid)
            self.assertEqual("stand", actor.get("pose", "stand"))
            self.assertTrue(any(cue["do"] == "fall-down" and cue["who"] == cid for cue in scene["timeline"]))
        for scene in scenes[7:10]:
            indra = next(a for a in scene["actors"] if a["id"] == "indra")
            self.assertTrue(any(p["id"] == indra["on"] and p["kind"] == "celestial-chariot"
                                for p in scene["props"]))
        self.assertNotIn("bhima", {a["id"] for a in scenes[-2]["actors"]})
        reunion = scenes[-1]
        self.assertTrue(set(party[2:]) <= {a["id"] for a in reunion["actors"] if a.get("pose") == "stand"})
        self.assertFalse(any(a["do"] == "fall-down" for a in reunion["timeline"]))
        self.assertEqual({"yudhishthira", *party[2:]},
                         {a["who"] for a in reunion["timeline"] if a["do"] == "embrace"})

    def test_afterlife_contact_resolves_family_groups(self):
        cast = {"king": {"rig": "man"}, "prince": {"rig": "man", "groups": ["sons"]}}
        for line, setting in (("The king sees his sons.", "underworld"),
                              ("The king speaks to his sons.", "svarga"),
                              ("His sons are waiting.", "mountain-pass"),
                              ("His sons are restored.", "mountain-pass")):
            with self.subTest(line=line):
                rows = [("fall", "Prince falls.", 4, {"setting": "mountain-pass"}, None),
                        ("memory", "The king sees his sons.", 4, {"setting": "mountain-pass"}, None),
                        ("return", line, 4, {"setting": setting}, None)]
                _, memory, returned = director.ensemble_rows(rows, cast)
                self.assertIn("prince", memory[3]["down"])
                self.assertIn("prince", returned[3]["recovered"])
                self.assertNotIn("prince", returned[3]["down"])

    def test_fall_solo_walk_rule_reveal_and_reunion(self):
        cast = {cid: {"rig": rig} for cid, rig in (
            ("yudhishthira", "man"), ("draupadi", "woman"), ("bhima", "large"),
            ("dog", "dog"), ("dog-1", "dog"), ("indra", "man"), ("dharma", "elder"))}
        cast["bhima"]["groups"] = ["brothers"]
        beats = [
            ("s3", "Draupadi falls first on the mountain path, and Bhima asks Yudhishthira why she has fallen.",
             "first-falls", ["yudhishthira", "draupadi", "bhima", "dog"]),
            ("s8", "Yudhishthira walks on alone with the dog, and he never looks back at his fallen brothers or Draupadi.",
             "indra-arrives", ["yudhishthira", "dog", "draupadi", "indra"]),
            ("s11", "Indra replies that heaven has no place for dogs, but Yudhishthira insists he will not leave a devoted follower.",
             "dharma-revealed", ["yudhishthira", "indra", "dog-1"]),
            ("s12", "The dog is Dharma, Yudhishthira's father, in disguise; he praises his steadfastness, then vanishes into his divine form.",
             "dharma-revealed", ["yudhishthira", "dog", "dharma", "dog-1"]),
            ("later", "Yudhishthira remembers the dog that followed him.",
             "dharma-revealed", ["yudhishthira", "dog", "dog-1", "dharma"]),
            ("s13", "Yudhishthira ascends, past Duryodhana's glory and hell, to his brothers and Draupadi. Faithfulness is the true path to heaven.",
             "heaven-reunion", ["yudhishthira"]),
        ]
        scenes = [
            {"id": sid, "narration": line, "duration": 6, "setting": {"id": "mountain-pass"},
             "sequence": {"id": sequence}, "transition_in": "continue" if sid in {"s12", "later"} else "dissolve",
             "actors": [{"id": cid, "at": "left"} for cid in actors], "props": [], "timeline": [], "camera": []}
            for sid, line, sequence, actors in beats
        ]
        verdicts = director.staging_preflight(scenes, cast, repair=True)
        self.assertTrue(any(sid == "s8" and "fallen character draupadi" in issue for sid, issue in verdicts))
        self.assertTrue(any(sid == "s11" and "duplicate cast creature dog-1" in issue for sid, issue in verdicts))
        actors = [{actor["id"] for actor in scene["actors"]} for scene in scenes]
        self.assertEqual({"yudhishthira", "dog"}, actors[1])
        self.assertEqual({"yudhishthira", "indra", "dog"}, actors[2])
        reveal, = [cue for cue in scenes[3]["timeline"] if cue["do"] == "reveal"]
        self.assertEqual(("dog", "dharma"), (reveal["who"], reveal["target"]))
        self.assertFalse({"dog", "dog-1"} & actors[4])
        self.assertIn("draupadi", actors[5])


class MythLocationRegressionTests(unittest.TestCase):
    def test_named_myth_rooms_override_a_held_plan(self):
        catalogue = CATALOG
        lines = {
            "Krishna waits in his hut.": "cottage",
            "Krishna enters the forge.": "forge",
            "The council listens to Krishna.": "council-hall",
            "Krishna enters a prison.": "prison",
            "At the sage’s hermitage, Krishna rests.": "hermitage",
            "Krishna waits in the cave.": "cave-dwelling",
            "Krishna pauses beside the loom.": "weaving-room",
            "Below the deck, Krishna secures the cargo.": "ship-cabin",
            "Krishna reads in the library.": "library",
        }
        rows = [(str(i), line, 2, {"setting": "forest"}, None) for i, line in enumerate(lines)]
        plan = {sid: {"setting": "forest", "sequence": {"id": "held"}} for sid, *_ in rows}
        director.resolve_world(plan, rows, {"krishna": {"rig": "man"}}, "Indian",
                               catalogue["settings"], catalogue["rooms"])
        self.assertEqual([plan[sid].get("room") for sid, *_ in rows], list(lines.values()))


    def test_held_plan_is_repaired_in_three_traditions(self):
        cases = [
            ("Thor", {"thor": {"rig": "large"}, "freyja": {"rig": "woman"}, "heimdall": {"rig": "man"}},
             "ancient-courtyard", [
                 "Would the strongest god in Asgard wear a bride's veil to win back his stolen hammer?",
                 "In the Poetic Edda's Thrymskviða, Thor wakes in Asgard to find Mjolnir gone from beside him.",
                 "The gods gather in council, and Heimdall proposes that Thor be dressed as the bride.",
                 "Thor, veiled as a bride, drives a goat-drawn chariot toward Jötunheim, where Thrym hides Mjolnir eight leagues deep.",
                 "The disguised Thor devours an ox at the giants' feast.",
                 "Thrym lifts the veil to kiss the bride, but Loki explains her fiery eyes are sleeplessness.",
             ], ["asgard", "norse-hall", "norse-hall", "jotunheim", "giant-hall", "giant-hall"]),
            ("Olympus", {"zeus": {"rig": "man"}, "hera": {"rig": "woman"}},
             "norse-hall", [
                 "Would the king of the gods in Olympus forgive a thief?",
                 "The gods gather in council on Olympus.",
                 "Zeus wakes in his bed on Olympus.",
                 "In the realm of Hades, a shade waits by the gate.",
             ], ["olympus", "palace", "palace", "underworld"]),
            ("Nachiketa", {"nachiketa": {"rig": "child"}, "yama": {"rig": "man"}},
             "ancient-courtyard", [
                 "Imagine a boy asking a question in Svarga.",
                 "The gods hold a banquet in Svarga.",
                 "Nachiketa sleeps in his bed.",
                 "In Lanka, a messenger waits by the shore.",
             ], ["svarga", "indian-palace", "indian-palace", "lanka"]),
        ]
        for topic, cast, wrong, lines, expected in cases:
            with self.subTest(topic=topic):
                rows = [(f"s{i}", line, 6, {"story": True}, None) for i, line in enumerate(lines, 1)]
                reply = {"sequences": [{"id": "whole-story", "place": wrong, "cast": list(cast),
                                        "time": "day", "weather": "calm", "purpose": "the story"}],
                         "lines": [{"id": sid, "sequence": "whole-story"} for sid, *_ in rows]}
                with patch.object(director, "ask", return_value=reply) as ask:
                    plan = director.plan_world(None, topic, rows, cast, "ancient", CATALOG)
                self.assertIn("Available settings by tradition", ask.call_args.args[1])
                self.assertEqual(expected, [plan[sid]["setting"] for sid, *_ in rows])
                ids = [plan[sid]["sequence"]["id"] for sid, *_ in rows]
                self.assertTrue(all(ids))
                self.assertLessEqual(max(ids.count(group) for group in ids), len(lines) / 2)
                for i in range(1, len(ids)):
                    if expected[i - 1] != expected[i]:
                        self.assertNotEqual(ids[i - 1], ids[i])
                protagonist, distractor = list(cast)[:2]
                shot = director.normalise({"actors": [{"id": distractor}]}, *rows[0][:3],
                                          plan["s1"], cast, "ancient", CATALOG)
                self.assertEqual([protagonist], [actor["id"] for actor in shot["actors"]])

    def test_named_norse_places_use_the_available_library(self):
        lines = ["Thor waits in Valhalla.", "Thor stands by Bifrost.",
                 "Thor enters Jötunheim.", "Thor waits by the Midgard sea."]
        rows = [(f"s{i}", line, 5, {}, None) for i, line in enumerate(lines, 1)]
        with patch.object(director, "ask", return_value={}):
            plan = director.plan_world(None, "Thor", rows, {"thor": {}}, "ancient", CATALOG)
        self.assertEqual(["asgard", "asgard", "norse-hall", "fjord-shore"],
                         [plan[sid]["setting"] for sid, *_ in rows])


if __name__ == "__main__":
    unittest.main()
