import unittest

import director
import extras
import verbs

CATALOG = director.manifest()
RIG = CATALOG["rig_options"]


def scene(actors, props=None, duration=6):
    return {"id": "s", "duration": duration, "setting": {"id": "palace"},
            "actors": [{"id": a, "at": at} for a, at in actors], "props": props or [], "timeline": [],
            "camera": [{"t": 0, "shot": "medium", "on": actors[0][0]}]}


def refs(s):
    ids = {a["id"] for a in s["actors"]} | {p["id"] for p in s["props"]}
    return [a for action in s["timeline"] for f in ("who", "target", "to", "from") for a in [action.get(f)]
            if isinstance(a, str) and a not in extras.SLOTS and a.split(".")[0] not in ids]


class PossessiveTests(unittest.TestCase):
    def test_a_persons_own_presence_names_them_but_their_object_does_not(self):
        for line in ("Eurydice's footsteps echo behind him.", "Hades grants Eurydice's return.",
                     "Eurydice’s voice fades."):
            self.assertGreaterEqual(verbs._named(line, "eurydice"), 0, line)
        for line, who in (("Athena's shield gleams.", "athena"), ("Pandora's box sits on the table.", "pandora"),
                          ("Thor's hammer is gone.", "thor"), ("Orpheus’s lyre rings out.", "orpheus"),
                          ("Odin's spear flies.", "odin")):
            self.assertEqual(-1, verbs._named(line, who), line)

    def test_cast_line_adds_a_possessive_person(self):
        cast = {"orpheus": {"rig": "man"}, "eurydice": {"rig": "woman"}}
        s = scene([("orpheus", "center")])
        self.assertEqual(["eurydice"], verbs.cast_line(s, "Eurydice's footsteps echo behind Orpheus.", cast))


class GroupTests(unittest.TestCase):
    def test_servants_stand_beside_the_person_the_line_names(self):
        cast = {"ganesha": {"rig": "large"}}
        s = scene([("ganesha", "center")], [{"id": "basket", "kind": "basket", "at": "right"}])
        added = extras.add(s, "Servants set down the food, and Ganesha eats the first basket whole.", cast, CATALOG)
        self.assertEqual(["servant", "servant-2", "servant-3"], added)
        self.assertTrue(set(added) <= set(cast))
        self.assertEqual(4, len(s["actors"]))
        slots = [a["at"] for a in s["actors"]]
        self.assertEqual(len(slots), len(set(slots)), "nobody shares a spot")
        for look in (cast[i] for i in added):
            self.assertIn(look["rig"], RIG["rigs"])
            self.assertIn(look["outfit"], RIG["outfits"])
            self.assertIn(look.get("headwear", "none"), RIG["headwear"])

    def test_a_servant_already_in_the_cast_gives_the_look(self):
        cast = {"ganesha": {"rig": "large"}, "servant": {"rig": "man", "headwear": "turban", "colour": "teal"}}
        s = scene([("ganesha", "center")])
        extras.add(s, "Servants set down the food.", cast, CATALOG)
        self.assertEqual("teal", cast["servant-2"]["colour"])
        self.assertEqual("servant", s["actors"][1]["id"])

    def test_enough_servants_on_screen_is_left_alone(self):
        s = scene([("ganesha", "center"), ("servant", "left"), ("servant-2", "right")])
        self.assertEqual([], extras.add(s, "Servants set down the food.", {}, CATALOG))

    def test_the_dead_gather_around_the_person_and_walk_to_him(self):
        cast = {"orpheus": {"rig": "man"}}
        s = scene([("orpheus", "center")])
        added = extras.add(s, "Orpheus kneels before the pale dead, and they gather close around him.", cast, CATALOG)
        self.assertEqual(3, len(added))
        walks = [a for a in s["timeline"] if a["do"] == "walk-to"]
        self.assertEqual(added, [a["who"] for a in walks])
        self.assertTrue(all(a["target"] == "orpheus" for a in walks))
        self.assertEqual({"far-left", "far-right"} & {a["at"] for a in s["actors"]}, {"far-left", "far-right"},
                         "a gathering starts at the edges")
        self.assertEqual([], refs(s))
        self.assertEqual(["orpheus", *added[:2]], s["camera"][0]["frame"])

    def test_icons_the_staging_already_used_come_in_beside_the_person(self):
        s = scene([("orpheus", "center")], [{"id": "g1", "kind": "icon", "icon": "lion", "at": "far-left"},
                                            {"id": "g2", "kind": "icon", "icon": "lion", "at": "far-right"}])
        extras.add(s, "Orpheus plays so sweetly that wild lions lie down.", {}, CATALOG)
        self.assertEqual(2, len(s["props"]))
        self.assertNotIn("far-left", [p["at"] for p in s["props"]])

    def test_lions_are_icons_wolves_are_a_rig_and_ravens_a_prop(self):
        s = scene([("orpheus", "center")])
        extras.add(s, "Orpheus plays his lyre so sweetly that wild lions lie down and listen.", {}, CATALOG)
        lions = [p for p in s["props"] if p.get("icon") == "lion"]
        self.assertEqual(3, len(lions))
        self.assertTrue(all(CATALOG["props"]["icon"] and p["kind"] == "icon" for p in lions))
        cast = {"odin": {"rig": "man"}}
        s = scene([("odin", "center")])
        extras.add(s, "Wolves circle Odin.", cast, CATALOG)
        self.assertEqual(["wolf-1", "wolf-2", "wolf-3"], [a["id"] for a in s["actors"][1:]])
        self.assertEqual({"rig": "wolf"}, cast["wolf-1"])
        s = scene([("odin", "center")])
        extras.add(s, "Two ravens watch Odin.", {}, CATALOG)
        self.assertEqual("raven", s["props"][0]["kind"])

    def test_a_verb_is_not_a_group(self):
        s = scene([("loki", "center")])
        self.assertEqual([], extras.add(s, "Loki flies over the mountains.", {}, CATALOG))

    def test_graphics_and_empty_scenes_are_untouched(self):
        self.assertEqual([], extras.add({"graphic": {}, "actors": []}, "Servants bow.", {}, CATALOG))
        self.assertEqual([], extras.add({"actors": [], "props": []}, "Servants bow.", {}, CATALOG))


class SwarmTests(unittest.TestCase):
    def test_evils_burst_out_of_the_box_in_dark_smoke(self):
        s = scene([("pandora", "center")], [{"id": "thing", "kind": "box", "at": "center-right"}])
        added = extras.add(s, "Pandora throws back the lid, and a swarm of evils bursts out of the box.", {}, CATALOG)
        self.assertEqual(4, len(added))
        swarm = [p for p in s["props"] if p["id"].startswith("swarm")]
        self.assertTrue(all(p["at"] == "center-right" and p["float"] for p in swarm), "they start in the box")
        self.assertEqual(4, sum(a["do"] == "move" for a in s["timeline"]))
        smoke = next(a for a in s["timeline"] if a["do"] == "effect")
        self.assertEqual(("smoke", "thing"), (smoke["kind"], smoke["from"]))
        self.assertIn(smoke["kind"], CATALOG["effects"])
        self.assertEqual([], refs(s))

    def test_dark_shapes_swarm_over_the_person_from_the_far_side(self):
        s = scene([("epimetheus", "center")])
        extras.add(s, "Epimetheus shields his face as dark shapes swarm over crops.", {}, CATALOG)
        moves = [a for a in s["timeline"] if a["do"] == "move"]
        self.assertEqual(4, len(moves))
        self.assertTrue(all(a["to"] == "epimetheus" for a in moves))
        self.assertNotIn("center", [p["at"] for p in s["props"]])

    def test_a_swarm_already_drawn_is_not_doubled(self):
        s = scene([("pandora", "center")], [{"id": "bats", "kind": "icon", "icon": "bat", "at": "left"}])
        self.assertEqual([], extras.add(s, "A swarm of evils bursts out.", {}, CATALOG))


class ObjectTests(unittest.TestCase):
    def test_the_named_library_prop_is_added_beside_the_person(self):
        s = scene([("thrym", "center-left"), ("loki", "center-right")])
        added = extras.add(s, "Thrym the giant admits he hid the hammer deep underground.", {}, CATALOG)
        self.assertEqual(["hammer"], added)
        hammer = s["props"][0]
        self.assertEqual("hammer", hammer["kind"])
        self.assertNotIn(hammer["at"], ("center-left", "center-right"))
        s = scene([("thrym", "center-left")])
        self.assertEqual(["hammer"], extras.add(s, "Thrym will return the hammer only if Freyja becomes his bride.",
                                                {}, CATALOG))

    def test_a_prop_already_there_or_a_figure_of_speech_adds_nothing(self):
        s = scene([("thor", "center")], [{"id": "hammer", "kind": "hammer", "at": "left"}])
        self.assertEqual([], extras.add(s, "Thor lifts the hammer.", {}, CATALOG))
        s = scene([("thor", "center")])
        self.assertEqual([], extras.add(s, "Thor bows his head, and the key moment comes.", {}, CATALOG))

    def test_a_soul_is_a_floating_light_with_a_glow(self):
        s = scene([("yama", "center"), ("savitri", "right")])
        self.assertEqual(["soul"], extras.add(s, "Yama carries the soul southward, and Savitri follows.", {}, CATALOG))
        soul = s["props"][0]
        self.assertEqual(("icon", "glowing-star", True), (soul["kind"], soul["icon"], soul["float"]))
        self.assertEqual("glow", s["timeline"][0]["kind"])
        self.assertIn(soul["at"], extras.SLOTS)
        self.assertEqual([], extras.add(s, "Yama carries the soul southward.", {}, CATALOG), "only once")


class WaterTests(unittest.TestCase):
    def test_nothing_is_stood_on_the_sea_or_in_the_sky(self):
        s = scene([("loki", "center")])
        s["setting"] = {"id": "sky"}
        self.assertEqual([], extras.add(s, "Loki searches for the hammer as servants watch.", {}, CATALOG))
        self.assertEqual(1, len(s["actors"]))
        self.assertEqual(["soul"], extras.add(s, "Loki carries the soul.", {}, CATALOG))

    def test_a_prop_from_another_age_is_not_added(self):
        s = scene([("sam", "center")])
        s["setting"] = {"id": "city"}
        self.assertNotIn("hammer", [p["kind"] for p in s["props"]])


class DirectorHookTests(unittest.TestCase):
    def test_normalise_runs_it_before_tidy(self):
        cast = {"pandora": {"rig": "woman"}}
        raw = {"actors": [{"id": "pandora", "at": "center"}], "props": [{"id": "box", "kind": "box", "at": "right"}],
               "timeline": [], "camera": [{"t": 0, "shot": "medium", "on": "pandora"}]}
        line = "Pandora throws back the lid, and a swarm of evils bursts out of the box."
        s = director.normalise(raw, "s1", line, 6, {}, cast, "ancient", CATALOG)
        self.assertEqual(4, sum(p["id"].startswith("swarm") for p in s["props"]))


if __name__ == "__main__":
    unittest.main()


class GroupSizeTests(unittest.TestCase):
    def test_a_staged_member_counts_toward_the_group(self):
        cast = {"ganesha": {"rig": "large"}, "kubera": {"rig": "man"}, "servant": {"rig": "man"}}
        scene = {"duration": 5, "actors": [{"id": "servant", "at": "left"}, {"id": "ganesha", "at": "center"},
                                           {"id": "kubera", "at": "right"}], "props": [], "timeline": [],
                 "camera": [{"t": 0, "shot": "medium"}]}
        extras.add(scene, "Kubera claps, and servants hurry in with fresh baskets.", cast, CATALOG)
        self.assertEqual(3, sum(a["id"].startswith("servant") for a in scene["actors"]))


class VehicleTests(unittest.TestCase):
    def test_a_chariot_the_line_drives_is_drawn_with_its_driver_and_its_team_and_all_travel(self):
        s = scene([("thor", "left")], duration=8)
        added = extras.add(s, "Thor drives his goat chariot over the mountains to the giant's hall.", {}, CATALOG)
        self.assertIn("chariot", added)
        chariot = next(p for p in s["props"] if p["kind"] == "chariot")
        self.assertEqual(s["actors"][0]["at"], chariot["at"])
        self.assertTrue(any(p.get("icon") == "goat" for p in s["props"]))
        moved = {a["who"] for a in s["timeline"] if a["do"] == "move"}
        self.assertTrue({"thor", "chariot", "goat-draft"} <= moved)
        self.assertEqual([], refs(s))

    def test_a_boat_carries_the_rider_on_its_deck(self):
        s = scene([("orpheus", "center")], duration=8)
        s["setting"] = {"id": "ancient-courtyard"}
        extras.add(s, "Orpheus sails across the black river toward the gates.", {}, CATALOG)
        self.assertEqual("boat", s["actors"][0].get("on"))
        self.assertTrue(any(a["do"] == "move" and a["who"] == "boat" for a in s["timeline"]))

    def test_a_vehicle_that_is_only_named_is_not_added(self):
        s = scene([("thor", "left")])
        self.assertEqual([], extras.vehicle(s, "Thor admires the old chariot in the hall.", CATALOG))
        self.assertEqual([], [p for p in s["props"] if p["kind"] == "chariot"])


class LookTests(unittest.TestCase):
    def test_turned_to_gold_or_stone_changes_the_person_the_line_names(self):
        s = scene([("midas", "left"), ("daughter", "right")])
        extras.looks(s, "Then the daughter touches his hand, and Midas turns to gold.")
        self.assertEqual({"material": "gold"}, s["looks"]["midas"])
        s = scene([("midas", "left"), ("daughter", "right")])
        extras.looks(s, "His daughter runs to hug him, and she freezes into gold.")
        self.assertEqual({"material": "gold"}, s["looks"]["daughter"])

    def test_a_gaze_that_turns_others_to_stone_is_not_the_persons_own_look(self):
        s = scene([("medusa", "left"), ("perseus", "right")])
        extras.looks(s, "Anyone who meets Medusa's gaze turns to stone.")
        self.assertEqual({}, s.get("looks", {}))

    def test_a_disguise_dresses_the_person_it_names(self):
        s = scene([("thor", "left"), ("loki", "right")])
        extras.looks(s, "Thor puts on a bridal veil, pretending to be the bride.")
        self.assertEqual({"outfit": "dress", "headwear": "veil"}, s["looks"]["thor"])
        s = scene([("thor", "left"), ("thrym", "right")])
        extras.looks(s, "At the feast, Thor is dressed as a maid and eats a whole ox.")
        self.assertIn("thor", s["looks"])

    def test_a_look_the_staging_set_is_kept(self):
        s = scene([("thor", "left")])
        s["looks"] = {"thor": {"headwear": "hood"}}
        extras.looks(s, "Thor puts on a bridal veil.")
        self.assertEqual({"headwear": "hood"}, s["looks"]["thor"])


class AliasTests(unittest.TestCase):
    def test_everyday_words_land_on_the_library_prop(self):
        for line, kind in (("Servants run, but the last tray is bare.", "tray"), ("Yama ties his noose.", "hemp-rope"),
                           ("Midas lifts a cup of wine.", "goblet"), ("A loaf turns hard.", "bread")):
            s = scene([("midas", "left")])
            extras.add(s, line, {}, CATALOG)
            self.assertIn(kind, {p["kind"] for p in s["props"]}, line)


class EnsembleExtrasTests(unittest.TestCase):
    def test_unrepresented_collective_uses_small_extras_up_to_seven(self):
        cast = {}
        shot = scene([(f"hero-{i}", slot) for i, slot in enumerate(extras.SLOTS[:5])])
        added = extras.add(shot, "The army waits.", cast, CATALOG)
        self.assertEqual(2, len(added))
        self.assertEqual(7, len(shot["actors"]))
        self.assertTrue(all(actor["scale"] < 1 for actor in shot["actors"][-2:]))
        self.assertEqual([], verbs.mentions("The army waits.", cast))

    def test_named_group_members_prevent_generic_replacements(self):
        cast = {"odin": {"rig": "elder"}, "thor": {"rig": "large"}}
        shot = scene([("odin", "center"), ("thor", "right")])
        self.assertEqual([], extras.add(shot, "The gods wait.", cast, CATALOG))

    def test_animal_rules_and_named_companions_do_not_generate_crowds(self):
        cast = {"indra": {"rig": "man"}, "hound": {"rig": "dog"}}
        for line in ("Indra replies that heaven has no place for dogs, but Yudhishthira insists he will not leave a devoted follower.",
                     "Horses are forbidden in the temple.", "The dogs gather around Indra."):
            with self.subTest(line=line):
                shot = scene([("indra", "center"), ("hound", "right")])
                extras.add(shot, line, cast, CATALOG)
                self.assertEqual(["indra", "hound"], [actor["id"] for actor in shot["actors"]])
                self.assertFalse(any(p.get("icon") == "horse" or p["kind"] == "saddle-horse" for p in shot["props"]))
