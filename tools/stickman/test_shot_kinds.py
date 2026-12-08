"""Diagram, inset, spreading-stain, shot places, the festival crowd and place variety (shotkinds.py, places.py)."""
import copy
import unittest

import director
import places
import shotkinds
import shotlist

CATALOG = director.manifest()
CAST = {
    "shiva": {"rig": "man", "name": "Shiva", "major": True},
    "indra": {"rig": "man", "name": "Indra", "major": True},
    "rahu": {"rig": "man", "name": "Rahu", "major": True, "role": "demon", "groups": ["asuras"]},
}


def line(narration, shots=None, setting="hindu-temple", **extra):
    scene = {"id": "s1", "narration": narration, "duration": 8.0, "setting": {"id": setting, "time": "day"},
             "actors": [{"id": "indra", "at": {"x": 0.5}}], "props": [], "timeline": [], "camera": [], "looks": {},
             "transition_in": "dissolve", "sequence": {"id": "seq", "purpose": "x", "cast": ["indra"]}, **extra}
    if shots is not None:
        scene["shots"] = shots
    return scene


def cut(narration, shots=None, **extra):
    episode = {"cast": copy.deepcopy(CAST), "format": "story", "tradition": "Indian",
               "scenes": [line(narration, shots, **extra)]}
    shotlist.expand(episode, CATALOG, lambda look: True)
    return episode["scenes"]


class LineupTests(unittest.TestCase):
    """A line that places its subject among others shows the others: the camera does not stay on the subject."""

    def test_the_sixth_avatar_shows_the_five_before_him_as_named_silhouettes(self):
        scenes = cut("Indra rode out at dawn. He was the sixth avatar of Vishnu.",
                     [{"type": "character", "subject": "indra"}, {"type": "character", "subject": "indra"}])
        row = scenes[1]
        self.assertEqual("lineup", row["shot_kind"])
        self.assertEqual(["Matsya", "Kurma", "Varaha", "Narasimha", "Vamana"],
                         [a.get("label") for a in row["actors"][:5]])
        self.assertTrue(all(a.get("silhouette") for a in row["actors"][:5]))
        lit = row["actors"][5]
        self.assertEqual("indra", lit["id"])
        self.assertTrue(lit.get("aura"))
        self.assertNotIn("silhouette", lit)
        self.assertEqual("wide", row["camera"][0]["shot"])
        self.assertEqual(sorted(a["id"] for a in row["actors"]), sorted(row["camera"][0]["frame"]))

    def test_the_youngest_of_five_sons_stands_last_among_four_like_him(self):
        scenes = cut("Indra was the youngest of five sons.", [{"type": "character", "subject": "indra"}])
        row = next(s for s in scenes if s["shot_kind"] == "lineup")
        self.assertEqual(5, len(row["actors"]))
        self.assertEqual("indra", row["actors"][-1]["id"])
        self.assertEqual(4, sum(1 for a in row["actors"] if a.get("silhouette")))

    def test_no_lineup_without_a_count(self):
        scenes = cut("Indra rode out at dawn.", [{"type": "character", "subject": "indra"}])
        self.assertNotIn("lineup", [s["shot_kind"] for s in scenes])


class CatalogTests(unittest.TestCase):
    def test_the_manifest_lists_every_new_place_effect_and_prop(self):
        for place in shotkinds.PLACES:
            self.assertIn(place, CATALOG["settings"], place)
        for effect in ("spreading-stain", "silhouette-crowd"):
            self.assertIn(effect, CATALOG["effects"])
        self.assertIn("floating-lamps", CATALOG["props"])

    def test_the_new_types_are_in_the_directors_vocabulary(self):
        self.assertIn("diagram", shotlist.TYPES)
        self.assertIn("inset", shotlist.TYPES)
        self.assertIn("spreading-stain", shotlist.SYMBOLS)
        self.assertIn("diagram", director.STORY_SHOTS)
        self.assertIn("inset", director.STORY_SHOTS)
        self.assertIn("lineup", shotlist.TYPES)
        self.assertIn("lineup", director.STORY_SHOTS)


class DiagramTests(unittest.TestCase):
    def test_planets_and_the_zodiac_are_a_diagram_with_no_actors(self):
        scenes = cut("Long ago the sages mapped the sky. The planets turn through the zodiac in their orbits.",
                     [{"type": "place"}, {"type": "place"}])
        diagram = scenes[1]
        self.assertEqual("diagram", diagram["shot_kind"])
        self.assertEqual("zodiac-diagram", diagram["setting"]["id"])
        self.assertEqual([], diagram["actors"])
        self.assertNotIn("inset", diagram)

    def test_an_eclipse_is_the_eclipse_diagram_and_a_named_person_gets_a_portrait_inset(self):
        scenes = cut("The sky grew strange and quiet that long day. An eclipse hides the sun and the moon whenever Shiva looks on.",
                     [{"type": "place"}, {"type": "place"}])
        diagram = scenes[1]
        self.assertEqual("diagram", diagram["shot_kind"])
        self.assertEqual("eclipse-diagram", diagram["setting"]["id"])
        self.assertEqual("circle", diagram["inset"]["shape"])
        self.assertEqual("shiva", diagram["inset"]["actor"])
        self.assertEqual(["shiva"], [a["id"] for a in diagram["actors"]])

    def test_the_director_can_ask_for_a_diagram_and_a_bad_place_falls_back(self):
        scenes = cut("The heavens turn above. And the moon follows the sun.",
                     [{"type": "diagram", "place": "eclipse-diagram"}, {"type": "diagram", "place": "milk-ocean"}])
        self.assertEqual("eclipse-diagram", scenes[0]["setting"]["id"])
        self.assertEqual("diagram", scenes[0]["shot_kind"])
        self.assertNotEqual("milk-ocean", scenes[1]["setting"]["id"])

    def test_two_diagrams_in_a_row_are_not_the_same_picture(self):
        scenes = cut("The planets orbit in the zodiac. The planets orbit in the zodiac again.",
                     [{"type": "diagram"}, {"type": "diagram"}])
        kinds = [s["shot_kind"] for s in scenes]
        self.assertNotEqual(["diagram", "diagram"], kinds)

    def test_a_monster_swallowing_the_sun_is_still_the_monsters_face(self):
        scenes = cut("Rahu swallows the sun in an eclipse. And the sky goes dark.", [{"type": "character", "subject": "rahu"}] * 2)
        self.assertEqual("detail", scenes[0]["shot_kind"])


class StainTests(unittest.TestCase):
    def test_spreading_poison_is_a_stain_seen_from_above(self):
        scenes = cut("The ocean churned and it frothed. The poison spread across the milk ocean.", [{"type": "place"}, {"type": "place"}])
        stain = scenes[1]
        self.assertEqual("symbol", stain["shot_kind"])
        self.assertEqual("top-down-ocean", stain["setting"]["id"])
        self.assertEqual([], stain["actors"])
        self.assertEqual("spreading-stain", stain["timeline"][0]["kind"])

    def test_corruption_on_land_is_seen_over_the_ground(self):
        scenes = cut("The king ruled for years. The corruption crept across the whole land.", [{"type": "place"}, {"type": "place"}])
        self.assertEqual("top-down-ground", scenes[1]["setting"]["id"])

    def test_poison_that_does_not_spread_is_still_the_dark_entity_and_a_drinker_is_not_a_stain(self):
        scenes = cut("Halahala, a deadly poison, rose from the sea. Shiva drinks the poison that spreads.",
                     [{"type": "symbol", "effect": "dark-entity"}, {"type": "character", "subject": "shiva"}])
        self.assertEqual("cosmic-void", scenes[0]["setting"]["id"])
        self.assertNotEqual("spreading-stain", scenes[1]["timeline"][0]["kind"] if scenes[1]["timeline"] else None)


class InsetTests(unittest.TestCase):
    def test_a_treasury_seen_through_a_window_is_a_round_inset_over_the_main_set(self):
        scenes = cut("The king wept at the gate. Through the window he saw the treasury of gold.",
                     [{"type": "character", "subject": "indra"}, {"type": "character", "subject": "indra"}], setting="indian-palace")
        inset = scenes[1]
        self.assertEqual("inset", inset["shot_kind"])
        self.assertEqual("indian-palace", inset["setting"]["id"])  # the main set is held
        self.assertEqual({"id": "indian-palace", "room": "treasury"}, inset["inset"]["setting"])
        self.assertEqual("circle", inset["inset"]["shape"])
        self.assertEqual("indra", inset["actors"][0]["id"])

    def test_a_vision_of_the_heavens_shows_that_place_in_the_window(self):
        scenes = cut("He closed his eyes. In a vision he beheld the heavens above.", [{"type": "character", "subject": "indra"}] * 2,
                     setting="hindu-temple")
        self.assertEqual({"id": "svarga-flat"}, scenes[1]["inset"]["setting"])

    def test_the_director_can_ask_for_an_inset_and_the_window_never_repeats_the_set(self):
        scenes = cut("A king dreamed. He dreamed of a star-filled sky.",
                     [{"type": "inset", "place": "nebula", "subject": "indra"}, {"type": "inset", "place": "nebula"}])
        self.assertEqual("nebula", scenes[0]["inset"]["setting"]["id"])

    def test_no_window_without_a_looking_word(self):
        self.assertIsNone(shotkinds.inset_setting("The treasury was full of gold.", CATALOG, "indian", None))


class PlaceTests(unittest.TestCase):
    def test_words_pick_the_underwater_void_and_festival_places(self):
        self.assertEqual("ocean-depths", shotkinds.shot_place("The boy dived beneath the waves.", CATALOG))
        self.assertEqual("nebula", shotkinds.shot_place("In the beginning there was only primordial darkness.", CATALOG))
        self.assertEqual("ghat-festival", shotkinds.shot_place("At the Kumbh, pilgrims bathe at the ghat.", CATALOG))
        self.assertIsNone(shotkinds.shot_place("Indra rode through heaven.", CATALOG))

    def test_a_shot_set_underwater_is_drawn_in_the_cross_section(self):
        scenes = cut("The serpent slept in peace. Indra dived beneath the waves to find it.", [{"type": "character", "subject": "indra"}] * 2)
        self.assertEqual("ocean-depths", scenes[1]["setting"]["id"])
        self.assertFalse(CATALOG["settings"]["ocean-depths"]["water"])  # people stand on its floor

    def test_a_crowd_gathering_gets_dark_rows_behind_it(self):
        scenes = cut("The festival began at dusk. Countless gods gathered and bowed together in heaven.",
                     [{"type": "place"}, {"type": "place"}], setting="riverbank")
        crowd = scenes[1]
        self.assertEqual("team", crowd["shot_kind"])
        self.assertIn("silhouette-crowd", [a.get("kind") for a in crowd["timeline"]])

    def test_a_small_group_has_no_crowd_layer(self):
        scenes = cut("The festival began at dusk. The gods gathered and bowed in heaven.", [{"type": "place"}, {"type": "place"}])
        self.assertNotIn("silhouette-crowd", [a.get("kind") for s in scenes for a in s["timeline"]])


class VarietyTests(unittest.TestCase):
    def passage(self, lines, setting="mountains", tradition="Indian"):
        scenes = [line(text, setting=setting, id=f"s{i}") for i, text in enumerate(lines)]
        for i, scene in enumerate(scenes):
            scene["id"] = f"s{i}"
            scene["transition_in"] = "dissolve" if i == 0 else "continue"
        return {"format": "story", "tradition": tradition, "cast": CAST, "scenes": scenes}

    def test_a_long_mountain_passage_is_not_one_backdrop(self):
        lines = [f"He climbed higher, step {i}." for i in range(14)]
        episode = self.passage(lines)
        changed = places.vary(episode, CATALOG)
        used = [s["setting"]["id"] for s in episode["scenes"]]
        self.assertTrue(changed)
        self.assertNotIn("mountains", used)
        self.assertGreaterEqual(len(set(used)), 3, used)
        self.assertEqual("kailash", used[0])  # an Indian passage starts in the Indian mountain

    def test_each_place_is_held_for_several_lines_and_a_cut_ends_a_held_pair(self):
        episode = self.passage([f"He climbed higher, step {i}." for i in range(8)])
        places.vary(episode, CATALOG)
        scenes = episode["scenes"]
        self.assertEqual(scenes[0]["setting"]["id"], scenes[1]["setting"]["id"])
        for before, scene in zip(scenes, scenes[1:]):
            if scene["transition_in"] == "continue":
                self.assertEqual(before["setting"]["id"], scene["setting"]["id"])

    def test_a_line_that_names_a_place_goes_there(self):
        episode = self.passage(["He climbed on.", "Across the glacier he walked alone.", "He climbed on again."])
        places.vary(episode, CATALOG)
        self.assertEqual("glacier-mouth", episode["scenes"][1]["setting"]["id"])

    def test_tradition_keeps_foreign_places_out(self):
        episode = self.passage([f"He climbed higher, step {i}." for i in range(10)], tradition="Norse")
        places.vary(episode, CATALOG)
        used = {s["setting"]["id"] for s in episode["scenes"]}
        self.assertFalse(used & {"kailash", "mount-meru"}, used)

    def test_specific_places_rooms_and_chapters_are_left_alone(self):
        episode = self.passage(["He climbed.", "He rested.", "He climbed.", "He rested."], setting="kailash")
        self.assertEqual(0, places.vary(episode, CATALOG))
        room = self.passage(["He climbed."])
        room["scenes"][0]["setting"]["room"] = "treasury"
        self.assertEqual(0, places.vary(room, CATALOG))
        card = self.passage(["a", "b"])
        card["scenes"][0]["card"] = {"title": "x"}
        places.vary(card, CATALOG)
        self.assertEqual("mountains", card["scenes"][0]["setting"]["id"])

    def test_a_line_that_names_the_sea_floor_is_set_there_even_when_unsplit(self):
        episode = self.passage(["He dived beneath the waves."], setting="rocky-coast")
        places.vary(episode, CATALOG)
        self.assertEqual("ocean-depths", episode["scenes"][0]["setting"]["id"])

    def test_non_story_episodes_are_untouched(self):
        episode = self.passage(["He climbed."])
        episode["format"] = "explainer"
        self.assertEqual(0, places.vary(episode, CATALOG))


if __name__ == "__main__":
    unittest.main()
