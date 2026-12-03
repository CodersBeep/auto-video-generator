import json
import unittest

import director
import gods
import patterns
import remotion_render

INSTALLED = (remotion_render.ANIMATOR / "node_modules" / ".bin" / "tsx").exists()
CATALOG = director.manifest()
CAST = {"perseus": {"rig": "man", "outfit": "tunic"}, "athena": {"rig": "woman", "outfit": "robe"},
        "icarus": {"rig": "child", "attachments": ["wings"]}}
BEATS = [
    {"pattern": "establish", "who": ["perseus"], "place": "ancient-courtyard", "time": "dawn"},
    {"pattern": "establish", "who": ["perseus", "athena"], "place": "palace"},
    {"pattern": "journey", "who": ["perseus"], "object": "mountain", "place": "desert", "mood": "determined"},
    {"pattern": "journey", "who": ["icarus"], "place": "sky"},
    {"pattern": "discover", "who": ["perseus"], "object": "chest", "place": "forest"},
    {"pattern": "discover", "who": "perseus", "object": "golden fleece"},
    {"pattern": "handover", "who": ["athena", "perseus"], "object": "mirror-shield", "mood": "happy"},
    {"pattern": "handover", "who": ["athena"], "object": "sword"},
    {"pattern": "use", "who": ["perseus"], "object": "sword", "mood": "determined"},
    {"pattern": "use", "who": ["perseus"], "object": "cart"},
    {"pattern": "confront", "who": ["athena", "perseus"], "mood": "fear"},
    {"pattern": "plead", "who": ["perseus", "athena"]},
    {"pattern": "transform", "who": ["perseus"], "object": "rock", "mood": "shock"},
    {"pattern": "transform", "who": ["perseus", "athena"]},
    {"pattern": "react", "who": ["athena"], "mood": "angry"},
    {"pattern": "lesson", "who": ["perseus"], "object": "courage", "place": "mountains", "time": "dusk"},
    {"pattern": "react", "who": ["zeus"]},  # not cast: falls back to the first cast member
    {"pattern": "strike", "who": ["perseus", "athena"], "object": "sword", "place": "mountains"},
    {"pattern": "strike", "who": ["perseus", "athena"], "object": "rock"},
    {"pattern": "fight", "who": ["perseus", "athena"], "object": "hammer"},
    {"pattern": "embrace", "who": ["athena", "perseus"], "mood": "happy"},
    {"pattern": "chase", "who": ["athena", "perseus"], "place": "forest"},
    {"pattern": "chase", "who": ["perseus"]},
    {"pattern": "fall", "who": ["perseus", "athena"], "mood": "sad"},
    {"pattern": "eat", "who": ["perseus"], "object": "modak"},
    {"pattern": "grow", "who": ["perseus", "athena"]},
    {"pattern": "grow", "who": ["perseus"], "size": "small"},
    {"pattern": "tower-over", "who": ["perseus", "athena"], "place": "mountains"},
]


def expanded(beat, sid="s1", duration=5.0):
    raw = patterns.expand({**beat, "id": sid}, duration, CAST, CATALOG, {"setting": "ancient-courtyard"})
    narration = f"The scene shows a {beat['object']}." if isinstance(beat.get("object"), str) else "A line."
    return director.normalise(raw, sid, narration, duration, {}, CAST, "ancient", CATALOG)


class PatternTests(unittest.TestCase):
    def test_freeform_and_unknown_patterns_are_left_to_the_model(self):
        self.assertIsNone(patterns.expand({"pattern": "freeform"}, 5, CAST, CATALOG))
        self.assertIsNone(patterns.expand({"pattern": "dance"}, 5, CAST, CATALOG))
        self.assertIsNone(patterns.expand({"setting": {"id": "sea"}}, 5, CAST, CATALOG))

    def test_every_action_happens_inside_the_line(self):
        for beat in BEATS:
            for duration in (2.5, 5.0, 11.0):
                scene = expanded(beat, duration=duration)
                self.assertTrue(scene["actors"], beat)
                self.assertTrue(all(0 <= a["t"] < duration for a in scene["timeline"]), (beat, duration))
                self.assertGreaterEqual(len(scene["timeline"]), 2, beat)

    def test_slots_are_checked_against_the_cast_and_library(self):
        scene = expanded({"pattern": "handover", "who": ["athena", "perseus"], "object": "golden apple"})
        self.assertEqual({"kind": "icon", "icon": "golden apple"}, {k: scene["props"][0][k] for k in ("kind", "icon")})
        scene = expanded({"pattern": "react", "who": ["zeus"], "place": "atlantis"})
        self.assertEqual(["perseus"], [a["id"] for a in scene["actors"]])
        self.assertEqual("ancient-courtyard", scene["setting"]["id"], "an unknown place falls back to the hint")

    def test_key_moments_are_cut_to_not_drifted_to(self):
        for beat in ({"pattern": "strike", "who": ["perseus", "athena"], "object": "sword"},
                     {"pattern": "handover", "who": ["athena", "perseus"], "object": "sword"},
                     {"pattern": "discover", "who": ["perseus"], "object": "chest"}):
            scene = expanded(beat)
            self.assertIn("cut", [k.get("ease") for k in scene["camera"]], beat["pattern"])
            self.assertTrue(all(k["t"] < 5.0 for k in scene["camera"]))

    def test_a_strike_winds_up_lands_and_throws_the_target_down(self):
        raw = patterns.expand({"pattern": "strike", "who": ["perseus", "athena"], "object": "sword", "id": "s1"},
                              5.0, CAST, CATALOG)
        actions = {a["do"]: a for a in raw["timeline"]}
        hit = actions["knock-back"]["t"]
        self.assertAlmostEqual(actions["strike"]["t"] + patterns.STRIKE_IMPACT * patterns.STRIKE_LENGTH, hit, 2)
        self.assertEqual(hit, actions["flash"]["t"], "the frame flashes on the blow")
        self.assertIn("burst", [a.get("kind") for a in raw["timeline"] if a["t"] == hit])
        self.assertEqual({"t": hit, "pattern": "strike"}, raw["key"])
        self.assertTrue(any(k["t"] == hit and k.get("shake", 0) >= 0.8 for k in raw["camera"]), "cut in on impact")

    def test_action_patterns_mark_their_key_moment_and_find_its_word(self):
        for name in patterns.ACTION - {"tower-over"}:
            raw = patterns.expand({"pattern": name, "who": ["perseus", "athena"], "object": "sword", "id": "s1"},
                                  6.0, CAST, CATALOG)
            self.assertIn("key", raw, name)
        line = "Thor smashes the giant Thrym with the hammer he has just recovered."
        self.assertEqual("smashes", patterns.key_word("strike", line))
        self.assertEqual("smashes", patterns.key_word("strike", line, verb="recovered"), "the pattern's verbs win")
        self.assertEqual("topples", patterns.key_word("strike", "Bhima topples the demon.", verb="topple"),
                         "the plan's verb when the pattern has none in the line")
        self.assertEqual("devours", patterns.key_word("eat", "Bhima devours the whole feast."))
        self.assertIsNone(patterns.key_word("strike", "The gods gather in a hall."))

    def test_impacts_keep_their_camera_shake(self):
        scene = expanded({"pattern": "strike", "who": ["perseus", "athena"], "object": "sword"})
        self.assertTrue(any(key.get("shake", 0) >= 0.5 for key in scene["camera"]))

    def test_gods_carry_their_items_and_giants_are_big(self):
        cast = {"thor": {"rig": "large", "item": "hammer"}, "thrym": {"rig": "large", "giant": True}}
        raw = patterns.expand({"pattern": "strike", "who": ["thor", "thrym"], "id": "s1"}, 5, cast, CATALOG)
        self.assertEqual("hammer", raw["props"][0]["kind"], "strikes with his own weapon")
        self.assertEqual(raw["props"][0]["id"], raw["actors"][0]["holding"])
        self.assertEqual(gods.GIANT_SCALE, raw["actors"][1]["scale"])
        raw = patterns.expand({"pattern": "establish", "who": ["thor"], "id": "s2"}, 5, cast, CATALOG)
        self.assertEqual("thor-hammer", raw["actors"][0]["holding"])
        raw = patterns.expand({"pattern": "embrace", "who": ["thor", "thrym"], "id": "s3"}, 5, cast, CATALOG)
        self.assertNotIn("holding", raw["actors"][0], "hands are free for a hug")

    def test_scenes_get_three_or_more_framings_and_gods_are_shot_from_below(self):
        cast = {**CAST, "thor": {"rig": "large", "item": "hammer"}, "thrym": {"rig": "large", "giant": True}}
        for beat in ({"pattern": "strike", "who": ["thor", "thrym"]}, {"pattern": "confront", "who": ["thor", "athena"]},
                     {"pattern": "discover", "who": ["perseus"], "object": "chest"},
                     {"pattern": "handover", "who": ["athena", "perseus"], "object": "sword"},
                     {"pattern": "tower-over", "who": ["perseus", "thrym"]}):
            raw = patterns.expand({**beat, "id": "s1"}, 6.0, cast, CATALOG)
            line = {"strike": "Thor strikes the giant.", "confront": "Thor confronts Athena.",
                    "discover": "Perseus opens the chest.", "handover": "Athena hands Perseus the sword.",
                    "tower-over": "The giant towers over Perseus."}[beat["pattern"]]
            scene = director.normalise(raw, "s1", line, 6.0, {}, cast, "ancient", CATALOG)
            self.assertGreaterEqual(len({(k["shot"], k.get("on")) for k in scene["camera"]}), 3, beat["pattern"])
            self.assertLessEqual(len(scene["camera"]), 6)
        strike = patterns.expand({"pattern": "strike", "who": ["thor", "perseus"], "id": "s1"}, 6.0, cast, CATALOG)
        self.assertIn(("close", "thor"), [(k["shot"], k["key"] if False else k.get("on")) for k in strike["camera"]
                                           if k.get("angle") == "low"], "the god's wind-up is shot from below")
        confront = patterns.expand({"pattern": "confront", "who": ["perseus", "thor"], "id": "s2"}, 6.0, cast, CATALOG)
        self.assertFalse([k for k in confront["camera"] if k.get("on") == "thor" and k.get("angle")],
                         "a god who is only listening is not shot from below")
        scene = director.normalise(strike, "s1", "x", 6.0, {}, cast, "ancient", CATALOG)
        self.assertIn("low", [k.get("angle") for k in scene["camera"]], "the angle survives clean-up")

    def test_an_object_that_names_a_costume_is_never_a_person_icon(self):
        scene = expanded({"pattern": "transform", "who": ["perseus"], "object": "veil"})
        self.assertTrue(all(p.get("icon") not in ("veil", "bride") for p in scene["props"]))

    def test_people_are_cast_never_icons(self):
        scene = expanded({"pattern": "handover", "who": ["athena", "perseus"], "object": "bride"})
        self.assertEqual([], scene["props"])
        self.assertIn("reach", {action["do"] for action in scene["timeline"]})

    def test_winged_characters_fly_their_journeys(self):
        scene = expanded({"pattern": "journey", "who": ["icarus"], "place": "sky"})
        self.assertEqual("fly", scene["actors"][0]["pose"])

    def test_monster_cast_and_journey_use_the_specialized_rigs(self):
        spider = gods.apply("giant-spider", {"rig": "large"}, CATALOG["rig_options"])
        self.assertEqual("giant-spider", spider["rig"])
        griffin = {"griffin": gods.apply("griffin", {"rig": "large"}, CATALOG["rig_options"])}
        scene = patterns.expand({"pattern": "journey", "who": ["griffin"], "place": "sky"},
                                4.0, griffin, CATALOG)
        self.assertEqual("fly", scene["actors"][0]["pose"])


@unittest.skipUnless(INSTALLED, "run npm ci in tools/animator")
class PatternCheckTests(unittest.TestCase):
    def test_every_pattern_passes_the_animator_checker(self):
        scenes = [expanded(beat, sid=f"s{i + 1}", duration=(3.0, 6.0, 9.0)[i % 3]) for i, beat in enumerate(BEATS)]
        episode = {"version": 1, "fps": 24, "palette": "aegean", "cast": CAST, "scenes": director.apply_rules(scenes)}
        self.assertEqual([], director.check(episode))


if __name__ == "__main__":
    unittest.main()


class ObjectWordTests(unittest.TestCase):
    def test_nouns_find_the_object_they_mean(self):
        catalog = json.loads(director.MANIFEST.read_text())
        for noun, kind in [("ox", "roast"), ("a whole roasted boar", "roast"), ("Medusa's head", "gorgon-head"),
                           ("wall hook", "weapon-rack"), ("storm cloud", "storm-cloud"), ("veil", "veil"),
                           ("Mjolnir", "hammer"), ("sea serpent", "sea-serpent"), ("serpent", "snake"),
                           ("giant octopus", "kraken"), ("three-headed serpent", "hydra")]:
            self.assertEqual(kind, patterns.thing_for(noun, catalog, "x")[0]["kind"], noun)
        self.assertIsNone(patterns.object_kind("Thrym carries the hammer to his mountain home", catalog),
                          "a mountain home is not a mountain to carry")
        self.assertEqual("mountain", patterns.object_kind("Hanuman lifts the whole mountain", catalog))
        self.assertIsNone(patterns.thing_for("sand", catalog, "x"),
                          "a desert icon on a riverbank is a place, not a thing")

    def test_no_stand_in_symbols_or_modern_objects(self):
        catalog = json.loads(director.MANIFEST.read_text())
        self.assertEqual("lyre", patterns.thing_for("lyre", catalog, "x")[0]["kind"], "Orpheus holds a real lyre")
        self.assertIsNone(patterns.thing_for("bagpipes", catalog, "x"), "no fistful of sparkles for a missing object")
        self.assertIsNone(patterns.thing_for("light", catalog, "x"), "the light at the exit is not a light bulb")
        self.assertEqual("flute", patterns.thing_for("flute", catalog, "x")[0]["kind"])

    def test_the_line_names_the_object_when_the_plan_only_has_a_stand_in(self):
        catalog = json.loads(director.MANIFEST.read_text())
        line = "At the feast, the disguised Thor eats a whole ox and drains three horns of mead."
        self.assertEqual("roast", director.object_words({"pattern": "eat", "object": "feast"}, line, catalog)["object"])
        self.assertEqual("hammer", director.object_words({"pattern": "strike", "object": "hammer"},
                                                         "Thor throws off the veil and strikes", catalog)["object"])
        self.assertEqual("bowl", director.object_words({"pattern": "eat", "object": "bowl"},
                                                       "Parvati offers a bowl of rice with a garland", catalog)["object"])


class HaloTests(unittest.TestCase):
    def test_gods_glow_only_in_divine_moments(self):
        scene = lambda: {"actors": [{"id": "indra"}, {"id": "yudhishthira"}, {"id": "ymir"}]}
        cast = {"ymir": {"giant": True}}
        lit = scene()
        gods.halo(lit, "Indra descends in a golden chariot and Ymir watches.", cast)
        self.assertEqual([a.get("aura") for a in lit["actors"]], [True, None, None])
        plain = scene()
        gods.halo(plain, "Indra sits beside the king and talks.", cast)
        self.assertFalse(any(a.get("aura") for a in plain["actors"]))

    def test_canonical_appearance_persists_without_halos_on_quiet_lines(self):
        cast = {cid: gods.apply(cid, {"rig": "man", "hair": "curly"}) for cid in ("indra", "dharma", "bhima", "yudhishthira")}
        scene = {"actors": [{"id": cid, "at": "left"} for cid in cast], "props": [], "timeline": [],
                 "looks": {"indra": {"beard": True}, "dharma": {"headwear": "crown"}}}
        gods.halo(scene, "They wait in silence.", cast)
        self.assertEqual([None, None, None, None], [a.get("aura") for a in scene["actors"]])
        self.assertEqual({}, scene["looks"])
        self.assertEqual(("mukut", "gold"), (cast["indra"]["headwear"], cast["indra"]["colour"]))
        self.assertEqual(("elder", "robe", "none"), tuple(cast["dharma"][key] for key in ("rig", "outfit", "headwear")))
        self.assertEqual(("large", 1.15), (cast["bhima"]["rig"], scene["actors"][2]["scale"]))
        self.assertEqual(("robe", "white", "#78394c", True), tuple(
            cast["yudhishthira"][key] for key in ("outfit", "colour", "accent", "beard")))
        self.assertEqual("staff", scene["props"][0]["kind"])

    def test_cast_distinctness_resolves_collisions_with_default_looks(self):
        cast = {"ada": {}, "bela": {"rig": "man", "colour": "clay"}, "cleon": {"hair": "short"},
                "daedalus": {"colour": "#426b87"}}
        gods.distinct_looks(cast)
        self.assertEqual(4, len({look.get("colour", "clay") for look in cast.values()}))
        original = {name: dict(look) for name, look in cast.items()}
        gods.distinct_looks(cast)
        self.assertEqual(original, cast)



class ProcessionTests(unittest.TestCase):
    def test_journey_preserves_order_and_spacing_through_the_walk(self):
        ids = ["leader", "brother", "sister", "dog"]
        cast = {cid: {"rig": "dog" if cid == "dog" else "man"} for cid in ids}
        staged = patterns.expand({"pattern": "journey", "who": ids}, 5, cast, director.manifest())
        starts = {actor["id"]: actor["at"]["x"] for actor in staged["actors"]}
        self.assertEqual(ids, sorted(starts, key=starts.get, reverse=True))
        self.assertEqual(ids, staged["camera"][0]["frame"])
        moves = [action for action in staged["timeline"] if action["do"] == "move"]
        self.assertEqual(len(ids), len(moves))
        self.assertEqual(1, len({(action["t"], action["duration"], action["ease"],
                                 round(action["to"]["x"] - starts[action["who"]], 3)) for action in moves}))
