import unittest

import director


def scene(line, place="plain", room=None, *, sid="s1", continued=False, actors=("thor",), timeline=()):
    return {
        "id": sid, "narration": line, "duration": 5,
        "setting": {"id": place, **({"room": room} if room else {})},
        "actors": [{"id": cid, "at": {"x": (i + 1) / (len(actors) + 1)}} for i, cid in enumerate(actors)],
        "props": [], "timeline": list(timeline), "camera": [{"t": 0, "shot": "wide"}],
        "sequence": {"id": "sequence", "purpose": "The story continues", "cast": list(actors)},
        "transition_in": "continue" if continued else "dissolve",
    }


class PostureTests(unittest.TestCase):
    def test_posture_fields_validate_and_persist_in_presence(self):
        cast = {"thor": {}, "loki": {}}
        rows = [(sid, line, 4, {}, None) for sid, line in [("s1", "The hall is quiet."), ("s2", "The doors open.")]]
        rest = {"pose": "sit", "on": "bench"}
        sequence = {"id": "hall", "cast": ["thor"], "purpose": "Feast",
                    "place": "norse-hall", "time": "day", "weather": "calm", "postures": {"thor": rest}}
        lines = [{"id": "s1", "sequence": "hall", "presence": {}},
                 {"id": "s2", "sequence": "hall", "presence": {"enters": {"loki": "left"},
                  "postures": {"loki": {"pose": "stand", "on": "none"}}}}]

        def plan(problems=None):
            return director.sequence_plan({"sequences": [sequence], "lines": lines}, rows, cast,
                                          {"norse-hall"}, {}, {}, require_presence=True, problems=problems)

        self.assertEqual(plan()["s2"]["presence"]["postures"], {"thor": rest, "loki": {"pose": "stand", "on": "none"}})
        for bad, diagnostic in [
            ([], "must map present cast IDs"),
            ({"loki": rest}, "not on screen"),
            ({"thor": {"pose": "recline", "on": "bench"}}, ".pose is 'recline'"),
            ({"thor": {"pose": "lie", "on": "throne"}}, ".on is 'throne'"),
            ({"thor": {"pose": "sit"}}, "exactly pose and on"),
        ]:
            with self.subTest(bad=bad):
                sequence["postures"] = bad
                problems = []
                self.assertEqual({}, plan(problems))
                self.assertIn("sequence.postures", problems[0])
                self.assertIn(diagnostic, problems[0])
        sequence["postures"] = {"thor": rest}
        lines[0]["presence"]["postures"] = {"loki": rest}
        problems = []
        self.assertEqual({}, plan(problems))
        self.assertIn("line s1, sequence 'hall': presence.postures['loki'] is for cast not on screen", problems[0])

    def test_fallbacks_from_myth_scenes(self):
        cases = [
            ("Thor eats an ox and eight salmon, and drinks three casks of mead.",
             "giant-hall", ("thor", "thrym", "cupbearer"), {"thrym": "Giant king of Jötunheim"},
             {"thor": ("sit", "bench"), "thrym": ("sit", "throne"), "cupbearer": ("stand", None)}),
            ("Odysseus dines with Alcinous at the banquet.", "palace", ("odysseus",), {},
             {"odysseus": ("sit", "stool")}),
            ("Janaka holds court as a supplicant asks for justice.", "indian-palace",
             ("janaka", "petitioner", "courtier"), {"janaka": "King of Videha", "petitioner": "Supplicant"},
             {"janaka": ("sit", "throne"), "petitioner": ("kneel", None), "courtier": ("stand", None)}),
            ("Yama teaches Nachiketa the fire sacrifice.", "underworld", ("yama", "nachiketa"), {},
             {"yama": ("sit-ground", None), "nachiketa": ("sit-ground", None)}),
            ("Thor wakes to find his hammer gone.", "norse-hall", ("thor",), {}, {"thor": ("lie", "bed")}),
            ("Odysseus sleeps on the ground among the olive leaves.", "plain", ("odysseus",), {},
             {"odysseus": ("lie", None)}),
            ("Rama rests by the fire on the forest journey.", "plain", ("rama",), {}, {"rama": ("sit", "log")}),
            ("Priam begs Achilles for Hector's body.", "plain", ("priam", "achilles"), {},
             {"priam": ("kneel", None), "achilles": ("stand", None)}),
            ("Bhishma lies wounded on the field.", "plain", ("bhishma",), {}, {"bhishma": ("lie", None)}),
            ("Achilles argues with Agamemnon.", "plain", ("achilles", "agamemnon"), {},
             {"achilles": ("stand", None), "agamemnon": ("stand", None)}),
        ]
        for line, place, names, roles, expected in cases:
            with self.subTest(line=line):
                cast = {cid: {"role": roles.get(cid, "")} for cid in names}
                staged = scene(line, place, actors=names)
                director.staging_preflight([staged], cast, repair=True)
                for actor in staged["actors"]:
                    pose, support = expected[actor["id"]]
                    self.assertEqual(actor.get("pose", "stand"), pose)
                    self.assertEqual(actor.get("on"), f"rest-seat-{actor['id']}-{support}" if support else None)

    def test_resting_cues_across_traditions(self):
        # Narration excerpts and paraphrases of myth episodes, without explicit posture directions.
        rules = {
            ("sit", "bench"): [
                ("Krishna and the cowherds share a meal.", "krishna", "indian-palace"),
                ("Thor eats an ox and eight salmon, and drinks three casks of mead.", "thor", "giant-hall"),
            ],
            ("sit", "stool"): [("Odysseus dines with Alcinous.", "odysseus", "palace")],
            ("sit", "throne"): [
                ("Odin holds court in Asgard.", "odin", "norse-hall"),
                ("Alcinous holds court in Scheria.", "alcinous", "palace"),
                ("Janaka holds court in Mithila.", "janaka", "indian-palace"),
            ],
            ("sit-ground", "ground"): [
                ("Chiron teaches Achilles the healing arts.", "chiron", "plain"),
                ("Sigrdrifa teaches Sigurd the runes.", "sigrdrifa", "plain"),
                ("Yama teaches Nachiketa the fire sacrifice.", "yama", "underworld"),
            ],
            ("lie", "ground"): [
                ("Rama sleeps beneath the tree.", "rama", "plain"),
                ("Odysseus sleeps among the olive leaves.", "odysseus", "plain"),
                ("Baldr is dying from the mistletoe dart.", "baldr", "plain"),
            ],
            ("sit", "log"): [
                ("Sigurd rests by the fire after roasting Fafnir's heart.", "sigurd", "plain"),
                ("Rama rests by the fire in the forest.", "rama", "plain"),
                ("Odysseus and his crew rest at the campfire.", "odysseus", "plain"),
            ],
            ("kneel", "ground"): [
                ("Hermod begs Hel to release Baldr.", "hermod", "plain"),
                ("Draupadi prays to Krishna.", "draupadi", "plain"),
                ("Priam begs Achilles for Hector's body.", "priam", "plain"),
            ],
            ("stand", "none"): [
                ("Thor fights Hrungnir.", "thor", "plain"),
                ("Arjuna fights Karna.", "arjuna", "plain"),
                ("Achilles argues with Agamemnon.", "achilles", "plain"),
            ],
        }
        for (pose, support), examples in rules.items():
            for line, who, place in examples:
                with self.subTest(line=line):
                    cast = {who: {"role": "King" if support == "throne" else ""}}
                    staged = scene(line, place, actors=(who,))
                    director.staging_preflight([staged], cast, repair=True)
                    actor = staged["actors"][0]
                    self.assertEqual(actor.get("pose", "stand"), pose)
                    if support not in {"ground", "none"}:
                        self.assertEqual(actor.get("on"), f"rest-seat-{who}-{support}")

    def test_continued_speech_and_rise_before_walk(self):
        cast = {"thor": {}, "loki": {}}
        actors = tuple(cast)
        first = scene("Thor and Loki eat at the feast.", "norse-hall", actors=actors)
        talk = {"t": 0.5, "do": "talk-to", "who": "thor", "target": "loki"}
        second = scene("Thor explains what happened.", "norse-hall", sid="s2", continued=True, actors=actors,
                       timeline=[talk])
        walk = {"t": 0, "do": "move", "who": "thor", "to": {"x": 0.1}, "duration": 1.2}
        third = scene("Thor walks to the door.", "norse-hall", sid="s3", continued=True, actors=actors, timeline=[walk])
        fourth = scene("Thor answers Loki.", "norse-hall", sid="s4", continued=True, actors=actors)
        shots = [first, second, third, fourth]
        director.staging_preflight(shots, cast, repair=True)
        self.assertEqual(second["actors"][0]["on"], first["actors"][0]["on"])
        self.assertIn(talk, second["timeline"])
        self.assertEqual(third["actors"][0]["pose"], "sit")
        rise = next(c for c in third["timeline"] if c["do"] == "stand-up")
        self.assertLessEqual(rise["t"] + rise["duration"], walk["t"])
        self.assertEqual(fourth["actors"][0]["pose"], "stand")
        self.assertEqual(fourth["actors"][1]["pose"], "sit")

    def test_travelling_rider_keeps_vehicle_posture(self):
        staged = scene("Thor rides towards Jotunheim.", "plain", actors=("thor",))
        staged["actors"][0].update(pose="sit", on="cart")
        staged["props"] = [{"id": "cart", "kind": "cart", "at": "center"}]
        director.staging_preflight([staged], {"thor": {}}, repair=True)
        self.assertEqual(staged["actors"][0]["on"], "cart")
        self.assertEqual(staged["actors"][0]["pose"], "sit")

    def test_ashram_alone_does_not_demand_resting_postures(self):
        cast = {"sage": {}, "boy": {}}
        curse = scene("The curse said the boy would forget his power.", "ashram", actors=("sage", "boy"))
        self.assertFalse(director.staging_preflight([curse], cast))
        director.staging_preflight([curse], cast, repair=True)
        self.assertFalse(director.staging_preflight([curse], cast))
        lesson = scene("The sage teaches the boy.", "ashram", actors=("sage", "boy"))
        self.assertTrue(director.staging_preflight([lesson], cast))

    def test_preflight_flags_all_standing_feast(self):
        staged = scene("Thor and Loki feast in the hall.", "norse-hall", actors=("thor", "loki"))
        cast = {"thor": {}, "loki": {}}
        self.assertIn(("s1", "scene s1: all actors stand in a feast scene; stage the resting postures"),
                      director.staging_preflight([staged], cast))
        director.staging_preflight([staged], cast, repair=True)
        self.assertFalse(director.staging_preflight([staged], cast))
