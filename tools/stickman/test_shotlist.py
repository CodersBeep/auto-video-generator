import copy
import unittest
from unittest.mock import patch

import director
import shotlist
import sound

CATALOG = director.manifest()
CAST = {
    "indra": {"rig": "man", "name": "Indra", "major": True},
    "durvasa": {"rig": "elder", "name": "Durvasa", "major": True},
    "shiva": {"rig": "man", "name": "Shiva", "major": True},
    "airavata": {"creature": "airavata", "name": "Airavata"},
}


def parent(narration, shots=None, **extra):
    scene = {"id": "s1", "narration": narration, "duration": 8.0, "setting": {"id": "svarga", "time": "day"},
             "actors": [{"id": "indra", "at": {"x": 0.5}}], "props": [], "timeline": [], "camera": [], "looks": {},
             "transition_in": "dissolve", "sequence": {"id": "heaven", "purpose": "x", "cast": ["indra"]}, **extra}
    if shots is not None:
        scene["shots"] = shots
    return scene


class SplitTests(unittest.TestCase):
    def test_one_shot_per_sentence(self):
        pieces = shotlist.split_line("Durvasa offered Indra a garland. Indra tossed it onto the elephant.")
        self.assertEqual(["Durvasa offered Indra a garland.", "Indra tossed it onto the elephant."], pieces)

    def test_long_sentence_is_cut_at_a_clause_and_a_short_tail_stays(self):
        pieces = shotlist.split_line("Durvasa curses the proud gods, and Lakshmi leaves all the worlds behind her.")
        self.assertEqual(["Durvasa curses the proud gods.", "Lakshmi leaves all the worlds behind her."], pieces)
        tail = shotlist.split_line("The sage gives Indra a garland, and Indra sets it on his head, which tramples it.")
        self.assertTrue(all(len(p.split()) >= shotlist.MIN_PIECE for p in tail), tail)

    def test_fragments_are_not_shots_of_their_own(self):
        self.assertEqual(1, len(shotlist.split_line("Heaven fell. And it did.")))

    def test_short_line_stays_whole(self):
        self.assertEqual(["Indra rides through heaven."], shotlist.split_line("Indra rides through heaven."))

    def test_a_list_of_things_is_a_piece_for_each_thing(self):
        pieces = shotlist.split_line("Red powder, a painted mace and a rising sun drift together over one single morning.")
        self.assertEqual(["Red powder.", "A painted mace.", "A rising sun drift together over one single morning."], pieces)

    def test_a_sentence_about_a_person_with_a_list_stays_whole(self):
        for line in ("Hanuman took the mace, the bow and the sun.", "The sword and the bow lay on the ground."):
            self.assertEqual([line], shotlist.split_line(line))


class HookGrammarTests(unittest.TestCase):
    CAST = {**CAST, "rahu": {"rig": "man", "name": "Rahu", "major": True, "role": "demon", "groups": ["asuras"]},
            "lakshmi": {"rig": "woman", "name": "Lakshmi", "major": True}}

    def shots(self, narration, subject="indra"):
        given = [{"type": "character", "subject": subject, "frame": "medium"}] * 4
        scene = parent(narration, given, setting={"id": "hindu-temple", "time": "dusk"})
        return shotlist.plan(scene, self.CAST, CATALOG)

    def test_long_clauses_are_cut_at_a_comma_and_held_lines_split(self):
        self.assertEqual(2, len(shotlist.split_line(
            "Sage Durvasa, a holy man with a quick temper, gave a flower garland to Indra, the king of the gods.")))
        self.assertEqual(2, len(shotlist.split_line(
            "On Dhanteras, many families buy a new brass pot, a custom the tradition ties to Dhanvantari, the divine physician.")))

    def test_action_pattern_lines_with_two_sentences_are_cut(self):
        scene = parent("The Bhagavata Purana tells this story. It begins with a flower garland.",
                       key={"pattern": "discover", "t": 1.0})
        built, _ = shotlist.expand_scene(scene, self.CAST, CATALOG, None, lambda look: True)
        self.assertEqual(2, len(built))

    def test_monster_swallowing_the_moon_is_a_giant_face_not_a_figure_beside_it(self):
        first, second = self.shots("A demon named Rahu swallows the Moon during an eclipse, and the sky goes dark.", "rahu")
        self.assertEqual(("detail", "face"), (first["type"], first["part"]))
        self.assertEqual(("symbol", "dark-entity"), (second["type"], second["effect"]))

    def test_poison_is_the_dark_entity_even_when_the_model_staged_a_god(self):
        (plan,) = self.shots("The first thing the sea gave up was a poison that threatened to burn all creation.")
        self.assertEqual(("symbol", "dark-entity"), (plan["type"], plan["effect"]))

    def test_drinking_the_poison_stays_a_character_shot(self):
        (plan,) = self.shots("Shiva drank the poison.", "shiva")
        self.assertEqual("character", plan["type"])

    def test_present_day_custom_is_its_object_in_a_real_place_not_the_temple(self):
        plans = self.shots("On Dhanteras, many families buy a new brass pot.", "dhanvantari")
        self.assertEqual(("object", "market"), (plans[0]["type"], plans[0]["setting"]))
        scene = parent("On Dhanteras, many families buy a new brass pot.", [{"type": "character", "subject": "indra"}],
                       setting={"id": "hindu-temple", "time": "dusk"})
        built, _ = shotlist.expand_scene(scene, self.CAST, CATALOG, None, lambda look: True)
        self.assertEqual("market", built[0]["setting"]["id"])

    def test_the_blue_throat_is_a_throat_close_up(self):
        (plan,) = self.shots("Shiva, the great god, is called Neelakantha, which means the blue-throated one.", "shiva")
        self.assertEqual(("detail", "throat"), (plan["type"], plan["part"]))

    def test_an_abstract_pivot_is_a_symbol_on_the_sea_of_milk(self):
        (plan,) = self.shots("They seem unrelated, yet they all go back to one long churning of the sea of milk.")
        self.assertEqual(("symbol", "radiant-burst", "milk-ocean"), (plan["type"], plan["effect"], plan["setting"]))


class PlanTests(unittest.TestCase):
    def plan(self, narration, shots, **extra):
        return shotlist.plan(parent(narration, shots, **extra), CAST, CATALOG)

    def test_model_types_are_kept_and_subjects_resolved(self):
        plans = self.plan("The moon rose out of the waves. Shiva drank the poison.",
                          shotlist.clean_shots([{"type": "object", "subject": "moon"},
                                                {"type": "detail", "subject": "shiva.throat"}]))
        self.assertEqual(("prop", "moon"), plans[0]["subject"])
        self.assertEqual(("person", "shiva"), plans[1]["subject"])
        self.assertEqual("throat", plans[1]["part"])

    def test_missing_plan_is_derived_from_the_nouns(self):
        plans = self.plan("Durvasa offered a garland to Indra. The poison spread across the ocean.", None)
        self.assertEqual("character", plans[0]["type"])
        self.assertEqual(("symbol", "dark-entity"), (plans[1]["type"], plans[1]["effect"]))

    def test_each_listed_thing_is_its_own_object_shot_and_a_rising_sun_is_not_a_burst(self):
        plans = self.plan("Red powder, a painted mace and a rising sun drift together over one morning.", None)
        self.assertEqual(["object"] * 3, [p["type"] for p in plans])
        self.assertEqual([("icon", "red-circle"), ("prop", "mace"), ("icon", "sun")], [p["subject"] for p in plans])

    def test_a_thing_named_before_any_person_is_an_object(self):
        plans = self.plan("The garland fell to the ground and Indra watched.", None)
        self.assertEqual(("object", ("prop", "garland")), (plans[0]["type"], plans[0]["subject"]))

    def test_at_most_one_gesture_and_no_walking_without_travel(self):
        plans = self.plan("Durvasa waits in the hall.", [{"type": "character", "subject": "durvasa",
                                                          "gesture": "walk-to"}])
        self.assertIsNone(plans[0]["gesture"])
        plans = self.plan("Durvasa walks towards Indra across the hall.",
                          [{"type": "character", "subject": "durvasa", "with": "indra", "gesture": "walk-to"}])
        self.assertEqual("walk-to", plans[0]["gesture"])
        plans = self.plan("Durvasa nods.", [{"type": "character", "subject": "durvasa", "gesture": "point-at"}])
        self.assertIsNone(plans[0]["gesture"])  # a pointing gesture needs someone to point at

    def test_no_two_shots_in_a_row_share_subject_and_framing(self):
        shots = [{"type": "character", "subject": "indra", "frame": "medium"}] * 3
        plans = self.plan("Indra looks up at the sky. Indra frowns at the clouds. Indra sighs very deeply now.", shots)
        keys = [shotlist.signature(p) for p in plans]
        self.assertTrue(all(a != b for a, b in zip(keys, keys[1:])), keys)
        # ...also across the line boundary
        first = shotlist.plan(parent("Indra looks up at the sky.", [{"type": "character", "subject": "indra",
                                                                    "frame": "medium"}]), CAST, CATALOG)
        again = shotlist.plan(parent("Indra frowns at the clouds.", [{"type": "character", "subject": "indra",
                                                                     "frame": "medium"}]), CAST, CATALOG,
                              previous=shotlist.signature(first[0]))
        self.assertNotEqual(shotlist.signature(first[0]), shotlist.signature(again[0]))

    def test_unknown_things_fall_back_to_a_place(self):
        plans = self.plan("Nothing at all happens here today.", [{"type": "object", "subject": "zzzqqq"}])
        self.assertEqual("place", plans[0]["type"])


class EverestReviewTests(unittest.TestCase):
    """Shots the Everest test render got wrong (2026-12-12)."""
    CAST = {"sikdar": {"rig": "man"}, "surveyor": {"rig": "man"}, "waugh": {"rig": "man"}}

    def scene(self, narration, who):
        return {**parent(narration), "actors": [{"id": who, "at": {"x": 0.5}}],
                "sequence": {"id": "x", "purpose": "x", "cast": [who]}}

    def test_an_amount_in_feet_is_not_a_shot_of_feet(self):
        self.assertIsNone(shotlist.part_of("It is often said two feet were added."))
        self.assertIsNone(shotlist.part_of("The peak stood twenty nine thousand and two feet high."))
        self.assertEqual("feet", shotlist.part_of("He washed his feet in the river."))

    def test_by_hand_is_how_it_was_done_not_a_hand(self):
        self.assertIsNone(shotlist.part_of("That was a person who did the calculations by hand."))
        self.assertEqual("hand", shotlist.part_of("He raised his hand."))

    def test_the_next_sentence_means_the_person_of_this_one_not_of_the_scene_before(self):
        previous = ("character", ("surveyor",))
        plans = shotlist.plan(self.scene("Sikdar joined the survey in 1831. He raised his hand.", "sikdar"),
                              self.CAST, CATALOG, previous)
        self.assertEqual("detail", plans[1]["type"])
        self.assertEqual(("person", "sikdar"), plans[1]["subject"])


class ExpandTests(unittest.TestCase):
    def episode(self, *scenes, story=True):
        return {"cast": CAST, "scenes": list(scenes), **({"format": "story"} if story else {})}

    def test_story_line_becomes_one_scene_per_sentence_in_one_place(self):
        line = parent("Durvasa offered Indra a garland. The elephant stepped on it.",
                      [{"type": "character", "subject": "durvasa", "with": "garland", "gesture": "hold-up"},
                       {"type": "detail", "subject": "airavata.foot"}])
        episode = self.episode(line)
        made = shotlist.expand(episode, CATALOG, lambda look: True)
        scenes = episode["scenes"]
        self.assertEqual({"s1": ["s1a", "s1b"]}, made)
        self.assertEqual(["s1a", "s1b"], [s["id"] for s in scenes])
        self.assertEqual(["Durvasa offered Indra a garland.", "The elephant stepped on it."],
                         [s["narration"] for s in scenes])
        self.assertEqual({"svarga"}, {s["setting"]["id"] for s in scenes})
        self.assertEqual(["dissolve", "dissolve"], [s["transition_in"] for s in scenes])
        self.assertEqual(["s1a", "s1b"], [s["sequence"]["id"] for s in scenes])  # never a continue pair
        self.assertEqual({"heaven"}, {s["sequence"]["group"] for s in scenes})
        self.assertEqual(1, len([c for c in scenes[0]["timeline"]]))
        self.assertEqual("detail", scenes[1]["camera"][0]["shot"])
        self.assertEqual("airavata.foot", scenes[1]["camera"][0]["on"])
        self.assertEqual([], scenes[1]["actors"])
        self.assertTrue(all(c.get("push") for s in scenes for c in s["camera"][:1] if s["shot_kind"] != "detail" or True))

    def test_non_story_and_protected_scenes_are_untouched(self):
        line = parent("Durvasa offered Indra a garland. The elephant stepped on it.")
        plain = self.episode(copy.deepcopy(line), story=False)
        self.assertEqual({}, shotlist.expand(plain, CATALOG, lambda look: True))
        self.assertEqual(1, len(plain["scenes"]))
        for key in ("card", "graphic", "replay", "insert"):
            protected = self.episode({**copy.deepcopy(line), key: {"x": 1}})
            self.assertEqual({}, shotlist.expand(protected, CATALOG, lambda look: True), key)
        one = parent("Indra strikes the demon down.")  # one sentence of choreographed action keeps its choreography
        action = self.episode({**one, "key": {"t": 1, "pattern": "strike", "word": "x"}})
        self.assertEqual({}, shotlist.expand(action, CATALOG, lambda look: True))

    def test_one_sentence_about_people_keeps_the_directors_staging(self):
        episode = self.episode(parent("Indra rides through heaven sure of it."))
        self.assertEqual({}, shotlist.expand(episode, CATALOG, lambda look: True))
        self.assertEqual(["s1"], [s["id"] for s in episode["scenes"]])

    def test_symbol_on_the_void_has_no_actors_and_blend_uses_double_exposure(self):
        line = parent("Halahala, a deadly poison, threatens all creation. Shiva drinks it and his neck turns blue "
                      "for all time.",
                      [{"type": "symbol", "effect": "dark-entity"},
                       {"type": "character", "subject": "shiva"}])
        line["actors"] = [{"id": "shiva", "at": {"x": 0.5}}]
        episode = self.episode(line)
        shotlist.expand(episode, CATALOG, lambda look: True)
        first, second = episode["scenes"]
        self.assertEqual("cosmic-void", first["setting"]["id"])
        self.assertEqual([], first["actors"])
        self.assertEqual("dark-entity", first["timeline"][0]["kind"])
        self.assertEqual("dissolve", second["transition_in"])
        two = self.episode(parent("Shiva sits in silence. Shiva turns blue for all time and forever.",
                                  [{"type": "character", "subject": "shiva", "frame": "wide"},
                                   {"type": "character", "subject": "shiva", "frame": "close", "blend": True}]))
        shotlist.expand(two, CATALOG, lambda look: True)
        self.assertEqual("double-exposure", two["scenes"][1]["transition_in"])

    def test_old_engine_falls_back_to_the_nearest_shot(self):
        old = copy.deepcopy(CATALOG)
        old["shots"] = [s for s in old["shots"] if s not in ("object", "detail")]
        old["transitions"] = [t for t in old["transitions"] if t != "double-exposure"]
        old.pop("camera_options", None)
        line = parent("The moon rose out of the waves. Shiva drank the poison and his throat burned.",
                      [{"type": "object", "subject": "moon"},
                       {"type": "detail", "subject": "shiva.throat", "blend": True}])
        episode = self.episode(line)
        shotlist.expand(episode, old, lambda look: True)
        moon, throat = episode["scenes"]
        self.assertEqual("medium", moon["camera"][0]["shot"])
        self.assertEqual("close", moon["camera"][1]["shot"])  # the slow push is a second, tighter key
        self.assertEqual("insert", throat["camera"][0]["shot"])  # the face portrait
        self.assertEqual("dissolve", throat["transition_in"])

    def test_shot_pass_restores_a_line_whose_shots_the_checker_rejects(self):
        line = parent("Durvasa offered Indra a garland. The elephant stepped on it.",
                      [{"type": "character", "subject": "durvasa"}, {"type": "detail", "subject": "airavata.foot"}])
        episode = self.episode(line)
        original = copy.deepcopy(episode["scenes"])

        def check(ep, cast=None, rows=None):
            return [("s1b", "scene s1b: something is undrawable")] if len(ep["scenes"]) == 2 else []

        with patch.object(director, "check", check):
            director.shot_pass(episode)
        self.assertEqual([s["id"] for s in original], [s["id"] for s in episode["scenes"]])
        self.assertNotIn("shots", episode["scenes"][0])


class PromptTests(unittest.TestCase):
    def test_story_prompt_teaches_the_shot_grammar_and_other_formats_do_not(self):
        story = director.stage_prompt(CATALOG, "ancient", {}, story_format=True)
        other = director.stage_prompt(CATALOG, "ancient", {}, story_format=False)
        for word in ("STORY SHOTS", "airavata.foot", "shiva.throat", "dark-entity", "one picture per sentence"):
            self.assertIn(word, story)
        self.assertNotIn("STORY SHOTS", other)
        self.assertIn("transition_in: dissolve within a place", other)

    def test_stage_request_carries_the_pieces_for_story_lines_only(self):
        seen = []

        def ask(settings, system, request, tokens):
            seen.append(request)
            return {"scenes": []}

        with patch.object(director, "ask", ask):
            director.stage(None, "", "t", [("s1", "The first sentence is right here. Another sentence follows it there.", 5, {"story": True}),
                                           ("s2", "Plain line of text.", 5, {})], [])
        import json
        lines = json.loads(seen[0])["lines"]
        self.assertEqual(2, len(lines[0]["pieces"]))
        self.assertNotIn("pieces", lines[1])


class SoundHoldTests(unittest.TestCase):
    def test_mood_is_held_across_the_shots_of_one_line(self):
        self.assertEqual("heaven", sound.hold_key({"sequence": {"id": "s1a", "group": "heaven"}}))
        self.assertEqual("s2", sound.hold_key({"sequence": {"id": "s2"}}))
        self.assertIsNone(sound.hold_key({}))


class DirectionTests(unittest.TestCase):
    """The shots of a churning, a curse and a trampled garland, from the saved myth test render (churning-v3)."""
    CAST = {**CAST, "lakshmi": {"rig": "woman", "name": "Lakshmi", "major": True}}

    def plans(self, narration, previous=None, cast=None, **extra):
        scene = parent(narration, **extra)
        scene["actors"] = []
        return shotlist.plan(scene, cast if cast is not None else copy.deepcopy(self.CAST), CATALOG, previous)

    def test_gods_and_demons_churning_are_a_team_pulling_not_an_icon_of_a_wave(self):
        (plan,) = self.plans("On that day, gods and demons churned the ocean of milk.")
        self.assertEqual(("team", "pull", ["deva", "asura"]), (plan["type"], plan["team"]["kind"], plan["team"]["groups"]))

    def test_the_model_choosing_an_object_for_a_plural_agent_is_overruled(self):
        scene = parent("The gods and the asuras pull on the serpent with all their strength.",
                       [{"type": "object", "subject": "snake"}])
        scene["actors"] = []
        (plan,) = shotlist.plan(scene, copy.deepcopy(self.CAST), CATALOG)
        self.assertEqual("team", plan["type"])

    def test_a_sentence_about_a_thing_stays_an_object(self):
        (plan,) = self.plans("The moon, the tradition says, rose pale over the waves.")
        self.assertNotEqual("team", plan["type"])

    def test_the_churning_shot_has_two_facing_rows_and_a_rope_round_the_mountain(self):
        cast = copy.deepcopy(self.CAST)
        scene = parent("On that day, gods and demons churned the ocean of milk. The sea gave up its treasures.")
        scene["actors"] = []
        episode = {"format": "story", "tradition": "Indian", "cast": cast, "scenes": [scene]}
        shotlist.expand(episode, CATALOG, lambda look: True)
        shot = episode["scenes"][0]
        self.assertEqual("pull", shot["team"])
        self.assertEqual(["tug-rope"], [p["kind"] for p in shot["props"]])
        sides = {a["facing"] for a in shot["actors"]}
        self.assertEqual({"left", "right"}, sides)
        self.assertEqual({"deva", "asura"}, {a["id"].split("-")[0] for a in shot["actors"]})
        self.assertTrue(all(cast[a["id"]].get("extra") for a in shot["actors"]), "no line treats the rows as named cast")
        self.assertEqual("s1", shot["line"])

    def test_a_curse_points_at_the_cursed_and_the_loss_is_a_symbol_not_the_sage_again(self):
        first, second = self.plans("Durvasa curses the gods, and their strength and fortune begin to drain away. "
                                   "Like water through their fingers.")
        self.assertEqual(("team", "victims", "durvasa"), (first["type"], first["team"]["kind"], first["team"]["agent"]))
        self.assertEqual(("team", "fade"), (second["type"], second["team"]["kind"]))

    def test_the_curse_names_a_person_and_the_gesture_is_an_arm_out(self):
        (plan,) = self.plans("Durvasa curses Indra.")
        self.assertEqual("point-at", plan["gesture"])

    def test_a_third_shot_of_the_same_loss_becomes_a_light_symbol(self):
        shots = self.plans("The gods grow weak, their strength drains away. Their fortune fades. "
                           "Their glory ebbs like water through their fingers.")
        kinds = [(s["type"], (s["team"] or {}).get("kind") or s["effect"]) for s in shots]
        self.assertEqual(len(kinds), len(set(kinds)), kinds)

    def test_no_two_shots_in_a_row_show_the_same_symbol(self):
        shots = self.plans("The healer rose from the sea with a pot, glowing. The moon rose, shining over the waves. "
                           "Lakshmi appeared, radiant.")
        symbols = [s["effect"] for s in shots if s["type"] == "symbol"]
        self.assertTrue(all(a != b for a, b in zip(shots, shots[1:]) if a["type"] == b["type"] == "symbol"
                            for a, b in [(a["effect"], b["effect"])]) or len(symbols) < 2, symbols)
        for before, after in zip(shots, shots[1:]):
            self.assertNotEqual(shotlist.signature(before)[:2], shotlist.signature(after)[:2])

    def test_the_same_person_is_not_the_subject_of_two_shots_in_a_row_across_lines(self):
        previous = ("character", ("durvasa",), "medium")
        (plan,) = self.plans("Durvasa stands firm and silent.", previous)
        self.assertNotEqual(("character", ("durvasa",)), shotlist.signature(plan)[:2])

    def test_a_staged_line_left_whole_counts_as_the_shot_before_the_next_line(self):
        whole = parent("Durvasa stands firm and silent.")
        whole["actors"] = [{"id": "durvasa", "at": {"x": 0.5}}]
        whole["camera"] = [{"t": 0, "shot": "medium"}]
        second = parent("Durvasa waits, still and silent.")
        second.update(id="s2")
        second["actors"] = [{"id": "durvasa", "at": {"x": 0.5}}]
        episode = {"format": "story", "cast": copy.deepcopy(self.CAST), "scenes": [whole, second]}
        with patch.object(shotlist, "splittable", return_value=True), \
                patch.object(shotlist, "expand_scene", side_effect=[(None, None), (None, None)]) as expand_scene:
            shotlist.expand(episode, CATALOG, lambda look: True)
        self.assertEqual(("character", ("durvasa",), "medium"), expand_scene.call_args_list[1].args[3])

    def test_a_creature_that_tramples_is_shown_by_its_foot_on_the_garland(self):
        scene = parent("The elephant shakes the garland down and tramples it into the dust. The flowers crushed under its feet.",
                       setting={"id": "svarga", "time": "day"})
        scene["actors"] = []
        episode = {"format": "story", "tradition": "Indian", "cast": copy.deepcopy(self.CAST), "scenes": [scene]}
        shotlist.expand(episode, CATALOG, lambda look: True)
        first, second = episode["scenes"]
        self.assertEqual(("detail", {"airavata", "garland"}), (first["shot_kind"], {p["kind"] for p in first["props"]}))
        self.assertEqual("airavata.foot", first["camera"][0]["on"])
        self.assertEqual("garland", second["props"][0]["kind"], "the flowers crushed are the garland")
        self.assertEqual([], second["actors"], "not the sage who happens to be first in the line's cast")

    def test_the_owner_rides_the_elephant_he_hangs_the_garland_on(self):
        (plan,) = self.plans("Indra hangs it on his elephant.")
        self.assertEqual(("person", "indra"), plan["subject"])
        self.assertEqual(("prop", "airavata"), plan["partner"])

    def test_symbols_last_the_whole_shot_so_the_void_is_never_empty_under_the_voice(self):
        scene = parent("First it gave up a poison so strong that the world began to burn.")
        scene["actors"] = []
        episode = {"format": "story", "cast": copy.deepcopy(self.CAST), "scenes": [scene]}
        shotlist.expand(episode, CATALOG, lambda look: True)
        shot = episode["scenes"][0]
        effect = shot["timeline"][0]
        self.assertGreaterEqual(effect["duration"], shot["duration"])


if __name__ == "__main__":
    unittest.main()
