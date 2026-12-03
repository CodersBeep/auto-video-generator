import unittest

import director
import signs

CATALOG = director.manifest()


def scene(actors=(("thor", "left"), ("loki", "center")), place="norse-hall", duration=6, sid="s1"):
    return {"id": sid, "duration": duration, "setting": {"id": place},
            "actors": [{"id": a, "at": at} for a, at in actors], "props": [], "timeline": [],
            "camera": [{"t": 0, "shot": "wide"}, {"t": 4, "shot": "medium", "on": actors[0][0]}]}


def sign_of(s):
    return next((p for p in s["props"] if p["id"] == signs.SIGN_ID), None)


class CleanTests(unittest.TestCase):
    def test_words_are_uppercase_and_short(self):
        self.assertEqual("NEVER OPEN IT", signs.clean("never open it."))
        self.assertEqual("3 WISHES", signs.clean("3 wishes"))
        self.assertEqual("100 YEARS", signs.clean(" 100  years! ".replace("!", "")))
        self.assertEqual("DO NOT LOOK BACK", signs.clean("Do not look back"))

    def test_sentences_and_junk_are_refused(self):
        for bad in ("", None, 5, "he opens the box and a great wind rushes out", "!!!", "x" * 40, ["A"]):
            self.assertIsNone(signs.clean(bad), bad)


class CarrierTests(unittest.TestCase):
    def kind(self, text, line, **kw):
        return signs.carrier(text, line, scene(**kw), CATALOG)

    def test_a_count_or_a_voice_is_floating_words(self):
        self.assertEqual("floating-words", self.kind("3 WISHES", "The genie grants three wishes."))
        self.assertEqual("floating-words", self.kind("HUNGRY", "A voice booms from the heavens."))

    def test_a_prophecy_is_a_glowing_inscription_and_a_law_a_tablet(self):
        self.assertEqual("inscription", self.kind("BEWARE", "The oracle carves a prophecy into the temple wall."))
        self.assertEqual("stone-tablet", self.kind("NEVER OPEN IT", "She must never open the jar."))

    def test_a_message_is_a_scroll_and_a_place_a_signpost(self):
        self.assertEqual("scroll-sign", self.kind("THE PACT", "Hermes delivers a message from Zeus."))
        self.assertEqual("wooden-sign", self.kind("JOTUNHEIM", "Thor reaches the road to the giants."))

    def test_the_carrier_exists_in_the_scenes_era(self):
        for place, eras in (("norse-hall", {"ancient", "medieval"}),):
            for line in ("A rule.", "Never.", "A feast.", "A message.", "He arrives."):
                kind = self.kind("WORDS", line, place=place)
                self.assertTrue(set(CATALOG["props"][kind]["eras"]) & eras, (kind, line))
        modern = next((n for n, s in CATALOG["settings"].items() if "modern" in s["eras"]
                       and not set(s["eras"]) & {"ancient", "medieval"}), None)
        if modern:
            kind = self.kind("NO FLUSHING TONIGHT", "A rule is posted.", place=modern)
            self.assertIn("modern", CATALOG["props"][kind]["eras"])

    def test_every_sign_kind_is_in_the_catalog(self):
        for kind in signs.KINDS:
            self.assertIn(kind, CATALOG["props"])


class PlacementTests(unittest.TestCase):
    def test_a_ground_sign_stands_clear_of_everyone_and_behind(self):
        s = scene(actors=(("thor", "left"), ("loki", "center-left")))
        s["timeline"] = [{"t": 1, "do": "walk-to", "who": "thor", "target": "loki"}]
        signs.add(s, "never open it", "She must never open the jar.", CATALOG)
        sign = sign_of(s)
        self.assertEqual("stone-tablet", sign["kind"])
        self.assertIn(sign["at"], ("right", "center-right"))
        self.assertEqual(-1, sign["z"])
        self.assertLess(sign["scale"], 1)

    def test_floating_words_hang_high_away_from_the_captions(self):
        s = scene()
        signs.add(s, "100 years", "A hundred years pass.", CATALOG)
        sign = sign_of(s)
        self.assertEqual("floating-words", sign["kind"])
        self.assertLessEqual(sign["at"]["y"], 0.45)

    def test_no_words_no_sign_and_graphics_get_none(self):
        s = scene()
        self.assertIsNone(signs.add(s, None, "x", CATALOG))
        self.assertIsNone(signs.add(s, "this is much too long to be a sign", "x", CATALOG))
        self.assertIsNone(sign_of(s))
        g = {"id": "g", "graphic": {"type": "stat"}, "props": [], "camera": []}
        self.assertIsNone(signs.add(g, "2", "x", CATALOG))

    def test_a_sign_without_words_is_removed(self):
        s = scene()
        s["props"] = [{"id": "banner", "kind": "banner", "at": "center"}]
        s["timeline"] = [{"t": 1, "do": "look-at", "who": "thor", "target": "banner"}]
        signs.add(s, None, "A banner.", CATALOG)
        self.assertEqual([], s["props"])
        self.assertEqual([], s["timeline"])


class CameraTests(unittest.TestCase):
    def test_the_camera_inserts_on_the_sign_then_returns(self):
        s = scene(duration=8)
        signs.add(s, "do not look back", "Do not look back, he warns.", CATALOG)
        keys = s["camera"]
        insert = [k for k in keys if k["shot"] == "insert" and k.get("on") == signs.SIGN_ID]
        self.assertEqual(1, len(insert))
        self.assertGreaterEqual(insert[0]["t"], 0.6)
        after = [k for k in keys if k["t"] > insert[0]["t"]]
        self.assertTrue(after and after[0]["t"] - insert[0]["t"] >= 1.5, "time to read it")
        self.assertEqual(0, keys[0]["t"])
        self.assertEqual(sorted(k["t"] for k in keys), [k["t"] for k in keys])

    def test_a_late_sign_appears_as_the_camera_goes_to_it(self):
        s = scene(duration=10)
        signs.add(s, "never open it", "The jar is sealed, and she must never open it.", CATALOG)
        show = [a for a in s["timeline"] if a["do"] == "show" and a["who"] == signs.SIGN_ID]
        insert = next(k for k in s["camera"] if k.get("on") == signs.SIGN_ID)
        self.assertEqual(1, len(show))
        self.assertLess(show[0]["t"], insert["t"])
        self.assertTrue(sign_of(s)["hidden"])

    def test_a_short_scene_still_shows_the_sign(self):
        s = scene(duration=3)
        signs.add(s, "go", "Go!", CATALOG)
        self.assertTrue(any(k.get("on") == signs.SIGN_ID for k in s["camera"]))


class ThinTests(unittest.TestCase):
    def test_signs_are_at_most_one_scene_in_three(self):
        scenes = []
        for i in range(7):
            s = scene(sid=f"s{i}")
            signs.add(s, "no", "She must never open it.", CATALOG)
            scenes.append(s)
        signs.thin(scenes)
        have = [i for i, s in enumerate(scenes) if sign_of(s)]
        self.assertEqual([0, 3, 6], have)
        for s in scenes:
            self.assertFalse(any(k.get("shot") == "insert" and not k.get("on") for k in s["camera"]))
            self.assertEqual(0, s["camera"][0]["t"])

    def test_thin_is_idempotent(self):
        scenes = [scene(sid=f"s{i}") for i in range(4)]
        for s in scenes:
            signs.add(s, "no", "Never.", CATALOG)
        signs.thin(scenes)
        once = [sign_of(s) is not None for s in scenes]
        signs.thin(scenes)
        self.assertEqual(once, [sign_of(s) is not None for s in scenes])


class DirectorTests(unittest.TestCase):
    def test_normalise_places_the_models_sign(self):
        raw = {"setting": {"id": "norse-hall"}, "actors": [{"id": "thor", "at": "left"}],
               "timeline": [{"t": 1, "do": "emote", "who": "thor", "emotion": "angry"}],
               "camera": [{"t": 0, "shot": "wide"}], "sign": "never open it"}
        cast = {"thor": {"rig": "large"}}
        out = director.normalise(raw, "s1", "Thor must never open the chest.", 6, {}, cast, "ancient", CATALOG)
        sign = sign_of(out)
        self.assertEqual("NEVER OPEN IT", sign["text"])
        self.assertTrue(any(k.get("on") == signs.SIGN_ID for k in out["camera"]))
        again = director.normalise({**raw, "sign": None}, "s1", "Thor must never open the chest.", 6, {}, cast,
                                   "ancient", CATALOG)
        self.assertIsNone(sign_of(again))

    def test_a_sign_from_the_world_plan_reaches_a_choreographed_scene(self):
        # Most scenes are choreographed from the world plan's beat and never reach the staging call.
        raw = {"setting": {"id": "norse-hall"}, "actors": [{"id": "thor", "at": "left"}],
               "timeline": [{"t": 1, "do": "emote", "who": "thor", "emotion": "angry"}],
               "camera": [{"t": 0, "shot": "wide"}]}
        out = director.normalise(raw, "s1", "Thor must never open the chest.", 6, {"sign": "never open it"},
                                 {"thor": {"rig": "large"}}, "ancient", CATALOG)
        self.assertEqual("NEVER OPEN IT", sign_of(out)["text"])

    def test_the_prompt_offers_signs_as_a_field_not_as_props(self):
        prompt = director.stage_prompt(CATALOG, "ancient", {"thor": {"rig": "large"}})
        self.assertIn('"sign"', prompt)
        listed = prompt.split("Props: ")[1].split("\n")[0]
        for kind in signs.KINDS:
            self.assertNotIn(f'"{kind}"', listed)

    def test_a_pattern_scene_passes_its_sign_through(self):
        import patterns
        cast = {"thor": {"rig": "large"}, "loki": {"rig": "man"}}
        raw = {"id": "s1", "pattern": "confront", "who": ["thor", "loki"], "place": "norse-hall", "sign": "THE PACT"}
        expanded = patterns.expand(raw, 6, cast, CATALOG, {})
        self.assertEqual("THE PACT", expanded["sign"])


class StorySignTests(unittest.TestCase):
    def test_only_written_words_appear_in_story_scenes(self):
        for line in ("Indra says only the king may enter.", "The king approaches Heaven's Gate.",
                     "The oracle speaks a prophecy.", "The sky thunders a warning."):
            with self.subTest(line=line):
                s = scene()
                s["props"] = [{"id": "old-banner", "kind": "banner", "text": "ONLY THE KING"}]
                s["camera"].append({"t": 5, "shot": "insert", "on": "old-banner"})
                self.assertIsNone(signs.add(s, "only the king", line, CATALOG, story=True))
                self.assertEqual([], s["props"])
                self.assertFalse(any(k.get("on") == "old-banner" for k in s["camera"]))

    def test_written_words_use_a_physical_carrier(self):
        for line, expected in (("Hermes unfolds a letter that reads Three Wishes.", "scroll-sign"),
                               ("The inscription reads Do Not Enter.", "inscription")):
            with self.subTest(line=line):
                s = scene()
                self.assertEqual(signs.SIGN_ID, signs.add(s, "do not enter", line, CATALOG, story=True))
                self.assertEqual(expected, sign_of(s)["kind"])

if __name__ == "__main__":
    unittest.main()
