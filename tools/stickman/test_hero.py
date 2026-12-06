import copy
import unittest

import director
import hero

CATALOG = director.manifest()
CAST = {
    "indra": {"rig": "man", "name": "Indra", "major": True},
    "shiva": {"rig": "man", "name": "Shiva", "major": True},
    "vishnu": {"rig": "man", "name": "Vishnu", "major": True, "attachments": ["extra-arms"], "extra_arms": 2},
    "god": {"rig": "man", "outfit": "robe", "role": "defeated god", "groups": ["gods"]},
    "asura": {"rig": "large", "outfit": "armour", "role": "asura warrior", "groups": ["army"]},
}


def can_front(look):
    return director.has_front_view(look, CATALOG)


def make(line, actors, timeline=(), **extra):
    return {"id": "s1", "narration": line, "duration": 6.0, "setting": {"id": "svarga"},
            "actors": [{"id": cid, "at": {"x": (i + 1) / (len(actors) + 1)}, "pose": "stand", **more}
                       for i, (cid, more) in enumerate(actors)],
            "props": [], "timeline": list(timeline), "camera": [{"t": 0, "shot": "establishing"}],
            "transition_in": "dissolve", "sequence": {"id": "s1", "purpose": line, "cast": [a for a, _ in actors]},
            **extra}


def episode(*scenes):
    return {"cast": copy.deepcopy(CAST), "scenes": list(scenes), "format": "story"}


def views(scene):
    return {a["id"]: a.get("view", "profile") for a in scene["actors"]}


class FrontViewTests(unittest.TestCase):
    def stage(self, scene):
        hero.front_views(scene, CAST, can_front, CATALOG)
        return views(scene)

    def test_qualifying_figures_face_the_camera_by_default(self):
        found = self.stage(make("Indra waits in heaven.", [("indra", {}), ("shiva", {}), ("vishnu", {})]))
        self.assertEqual({"indra": "front", "shiva": "front", "vishnu": "front"}, found)  # four arms front-on since the deity rigs

    def test_travel_fighting_riding_and_talk_stay_in_profile(self):
        walk = make("Indra walks to Shiva.", [("indra", {}), ("shiva", {})],
                    [{"t": 1, "do": "walk-to", "who": "indra", "target": "shiva"}])
        self.assertEqual({"indra": "profile", "shiva": "front"}, self.stage(walk))
        fight = make("Indra strikes the asura.", [("indra", {}), ("asura", {})],
                     [{"t": 1, "do": "strike", "who": "indra"}])
        self.assertEqual({"indra": "profile", "asura": "profile"}, self.stage(fight))
        ride = make("Indra sits on Airavata.", [("indra", {"on": "airavata"})])
        ride["props"] = [{"id": "airavata", "kind": "airavata", "at": "center"}]
        self.assertEqual({"indra": "profile"}, self.stage(ride))
        talk = make("Indra speaks to Shiva.", [("indra", {"facing": "shiva"}), ("shiva", {"facing": "indra"})],
                    [{"t": 1, "do": "talk-to", "who": "indra", "target": "shiva"}])
        self.assertEqual({"indra": "profile", "shiva": "profile"}, self.stage(talk))

    def test_a_model_turn_back_to_profile_is_dropped_for_a_figure_with_no_reason(self):
        scene = make("Indra waits.", [("indra", {})], [{"t": 2, "do": "turn-to-view", "who": "indra", "view": "profile"}])
        self.stage(scene)
        self.assertEqual([], scene["timeline"])

    def test_normalise_stages_story_heroes_front_on(self):
        cast = {"indra": CAST["indra"]}
        shot = director.normalise({"actors": [{"id": "indra", "at": "center"}], "camera": [{"t": 0, "shot": "wide"}]},
                                  "s1", "Indra waits in heaven.", 5, {"story": True, "setting": "svarga"},
                                  cast, "ancient", CATALOG)
        self.assertEqual("front", shot["actors"][0].get("view"))

    def test_prompt_asks_for_hero_shots_in_story_format_only(self):
        story = director.stage_prompt(CATALOG, "ancient", CAST, story_format=True)
        self.assertIn("one hero, two at most", story)
        self.assertNotIn("one hero, two at most", director.stage_prompt(CATALOG, "ancient", CAST))


class ComposeTests(unittest.TestCase):
    def test_lead_is_centred_large_and_everyone_else_waits_in_the_wings(self):
        scene = make("Shiva drinks the poison while Indra and Vishnu watch.",
                     [("indra", {}), ("shiva", {}), ("vishnu", {})])
        self.assertTrue(hero.compose(scene, CAST, CATALOG))
        by = {a["id"]: a for a in scene["actors"]}
        self.assertEqual(0.5, by["shiva"]["at"]["x"])
        self.assertGreater(by["shiva"]["scale"], 1)
        self.assertTrue(all(by[c]["at"]["x"] < 0.08 or by[c]["at"]["x"] > 0.92 for c in ("indra", "vishnu")))
        key = scene["camera"][0]
        self.assertEqual(("medium", "shiva", ["shiva"], True), (key["shot"], key["on"], key["frame"], key["follow"]))

    def test_two_figures_at_most_and_a_partner_when_they_interact(self):
        scene = make("Indra gives Shiva a garland, and Vishnu watches.", [("indra", {}), ("shiva", {}), ("vishnu", {})],
                     [{"t": 1, "do": "give", "who": "indra", "to": "shiva"}])
        hero.compose(scene, CAST, CATALOG)
        self.assertEqual(["indra", "shiva"], scene["camera"][0]["frame"])
        inside = [a["id"] for a in scene["actors"] if 0.2 < a["at"]["x"] < 0.8]
        self.assertEqual(["indra", "shiva"], inside)

    def test_introduced_person_is_the_hero(self):
        scene = make("Indra meets Shiva.", [("indra", {}), ("shiva", {})],
                     intros=[{"type": "intro", "person": "shiva", "name": "Shiva", "start": 0.2, "duration": 2}])
        hero.compose(scene, CAST, CATALOG)
        self.assertEqual("shiva", scene["camera"][0]["on"])

    def test_travel_scenes_keep_their_own_composition(self):
        scene = make("Indra walks to Shiva.", [("indra", {}), ("shiva", {})],
                     [{"t": 1, "do": "walk-to", "who": "indra", "target": "shiva"}])
        before = copy.deepcopy(scene)
        self.assertFalse(hero.compose(scene, CAST, CATALOG))
        self.assertEqual(before, scene)

    def test_continued_scenes_keep_the_held_framing_and_cut_views_on_a_cue(self):
        first = make("Indra waits.", [("indra", {}), ("shiva", {})])
        second = make("Indra speaks to Shiva.", [("indra", {"facing": "shiva"}), ("shiva", {"facing": "indra"})],
                      [{"t": 1, "do": "talk-to", "who": "indra", "target": "shiva"}],
                      transition_in="continue")
        second["id"] = "s2"
        out = hero.stage_episode(episode(first, second), can_front, CATALOG)["scenes"]
        self.assertEqual(out[0]["camera"], out[1]["camera"])
        turns = [c for c in out[1]["timeline"] if c["do"] == "turn-to-view"]
        self.assertEqual({("indra", "profile"), ("shiva", "profile")}, {(c["who"], c["view"]) for c in turns})


class CrowdTests(unittest.TestCase):
    def test_plural_groups_become_rows_of_identical_figures(self):
        scene = make("Asuras pull the serpent's head and the gods its tail.", [("asura", {}), ("god", {})])
        ep = episode(scene)
        self.assertTrue(hero.crowd(scene, ep["cast"], can_front, CATALOG))
        rows = {}
        for actor in scene["actors"]:
            rows.setdefault(actor["id"].split("-")[0], []).append(actor)
        self.assertEqual({"asura": 4, "god": 4}, {k: len(v) for k, v in rows.items()})
        for row in rows.values():
            self.assertEqual(1, len({(a["at"].get("y"), a.get("scale"), a.get("pose"), a.get("view")) for a in row}))
            xs = [a["at"]["x"] for a in row]
            self.assertEqual(xs, sorted(xs))
        self.assertTrue(all(ep["cast"][a["id"]].get("extra") for a in scene["actors"] if a["id"] not in CAST))
        self.assertEqual(8, len(scene["camera"][0]["frame"]))

    def test_a_named_hero_in_the_line_beats_the_crowd(self):
        scene = make("The gods go to Vishnu.", [("god", {}), ("vishnu", {})])
        self.assertFalse(hero.crowd(scene, CAST, can_front, CATALOG))

    def test_a_single_group_stands_front_on(self):
        scene = make("The gods gather in heaven.", [("god", {})])
        ep = episode(scene)
        hero.crowd(scene, ep["cast"], can_front, CATALOG)
        self.assertEqual(5, len(scene["actors"]))
        self.assertEqual({"front"}, {a["view"] for a in scene["actors"]})


class PlaceTests(unittest.TestCase):
    places = {name for name, spec in CATALOG["settings"].items() if "ancient" in spec["eras"] and name != "plain"}

    def place(self, line, setting="indian-palace", previous=None, hint="palace"):
        entry = director.story_place({"setting": setting}, line, {"setting": hint}, previous or {}, "Indian",
                                     self.places, CATALOG.get("rooms", {}))
        return entry["setting"]

    def test_ocean_lines_happen_at_the_shore(self):
        self.assertEqual("rocky-coast", self.place("Lakshmi rises from the churned ocean and chooses Vishnu."))
        self.assertEqual("rocky-coast", self.place("The gods and asuras churn with the serpent as the rope."))

    def test_butter_churning_stays_where_it_is(self):
        self.assertNotEqual("rocky-coast", self.place("Yashoda churns butter in the courtyard.", "village"))

    def test_forest_and_mountain_lines_leave_a_palace(self):
        self.assertEqual("forest", self.place("Rama walks into the forest with Sita.", "indian-palace"))
        self.assertEqual("mountains", self.place("Shiva climbs the mountain to meditate.", "svarga"))

    def test_a_place_chosen_outdoors_by_the_plan_stands(self):
        self.assertEqual("snowy-mountain-path", self.place("The pilgrims climb the mountain.", "snowy-mountain-path", hint="snowy-mountain-path"))

    def test_a_new_place_ends_the_held_sequence(self):
        rows = [("s1", "Indra rules in heaven.", 6, {"story": True}, None),
                ("s2", "Lakshmi rises from the churned ocean.", 6, {"story": True}, None)]
        plan = {"s1": {"setting": "svarga", "sequence": {"id": "a", "cast": []}},
                "s2": {"setting": "svarga", "sequence": {"id": "a", "cast": []}}}
        world = director.resolve_world(plan, rows, {}, "Indian", self.places, CATALOG.get("rooms", {}))
        self.assertEqual("rocky-coast", world["s2"]["setting"])
        self.assertFalse(world["s2"]["continue"])


if __name__ == "__main__":
    unittest.main()
