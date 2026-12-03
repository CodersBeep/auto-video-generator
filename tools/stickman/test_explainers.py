import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import director
import explainers
import remotion_render


def scene(sid, line, *actors, duration=6, **fields):
    return {"id": sid, "narration": line, "duration": duration,
            "actors": [{"id": cid} for cid in actors], **fields}


class ExplainerTests(unittest.TestCase):
    def test_thor_journey_uses_sequence_origin_and_narrated_destination(self):
        scenes = [
            scene("s1", "Thor wakes to find his hammer gone.", "thor"),
            scene("s2", "Loki borrows Freyja's falcon-feather cloak and flies to Jötunheim to learn where the hammer went.", "loki"),
        ]
        world = {"s1": {"setting": "asgard"}, "s2": {"setting": "norse-hall", "site": "jotunheim"}}
        explainers.schedule(scenes, {"thor": {}, "loki": {}}, "Norse", world)
        self.assertNotIn("insert", scenes[0])
        insert = scenes[1]["insert"]
        self.assertEqual(("journey", "norse", "loki", 4),
                         (insert["type"], insert["world"], insert["traveler"], insert["duration"]))
        self.assertEqual(["Asgard", "Jötunheim"], [p["label"] for p in insert["places"]])

    def test_geographic_and_unknown_journeys(self):
        examples = [
            ("Greek", "Odysseus sailed from Ithaca to Troy with his fleet.", "greek", ["Ithaca", "Troy"]),
            ("Indian", "Rama travels from Ayodhya to Lanka.", "indian", ["Ayodhya", "Lanka"]),
            ("Indian", "Shiva descends from Kailash to earth.", "indian-cosmic", ["Mount Kailash", "Earth"]),
            ("Greek", "Odysseus sailed from the Isle of Mists to Dawn Harbor.", "abstract", ["Isle of Mists", "Dawn Harbor"]),
        ]
        for tradition, line, world, endpoints in examples:
            with self.subTest(line=line):
                scenes = [scene("s1", "The story begins."), scene("s2", line)]
                explainers.schedule(scenes, {}, tradition, {})
                insert = scenes[1]["insert"]
                self.assertEqual(world, insert["world"])
                self.assertEqual(endpoints, [p["label"] for p in insert["places"]])
                self.assertEqual(world in ("greek", "indian"), bool(insert.get("land")))

    def test_yudhishthira_relationships(self):
        cast = {cid: {} for cid in ("kunti", "yudhishthira", "bhima", "arjuna", "nakula", "sahadeva")}
        for line, people, edges in [
            ("Yudhishthira was the eldest son of Kunti.", ["yudhishthira", "kunti"],
             [{"from": "yudhishthira", "to": "kunti", "label": "son of"}]),
            ("The sons are known as the five Pandavas.", list(cast)[1:], []),
        ]:
            with self.subTest(line=line):
                scenes = [scene("s1", "Imagine a crown too heavy to wear."), scene("s2", line)]
                explainers.schedule(scenes, cast, "Indian", {})
                insert = scenes[1]["insert"]
                self.assertEqual("relationship", insert["type"])
                self.assertEqual(people, insert["people"])
                self.assertEqual(edges, insert["edges"])

    def test_intro_role_from_mock_casting_and_first_physical_appearance(self):
        answer = {"era": "ancient", "cast": {
            "athena": {"name": "Athena", "role": "goddess of wisdom", "rig": "woman", "major": True},
            "hermes": {"name": "Hermes", "role": "messenger of the gods", "rig": "man", "major": False},
        }}
        with patch.object(director, "ask", return_value=answer):
            _, cast = director.cast_for(None, "Greek mythology", "", [], [], director.manifest())
        scenes = [
            scene("s1", "The city lay quiet."),
            scene("s2", "They spoke of Athena.", "athena", presence={"present": []}),
            scene("s3", "Hermes watched the gate.", "hermes"),
            scene("s4", "Athena finally stepped into view.", "athena", presence={"present": ["athena"]}),
            scene("s5", "Athena watched the city.", "athena", duration=40),
        ]
        explainers.schedule(scenes, cast, "Greek", {})
        self.assertEqual([3], [i for i, item in enumerate(scenes) if item.get("intros")])
        self.assertEqual({"type": "intro", "person": "athena", "name": "Athena", "role": "goddess of wisdom",
                          "start": 0.15, "duration": 2.5}, scenes[3]["intros"][0])
        scenes[3]["sequence"] = {"headline": "ATHENA ARRIVES"}
        explainers.schedule(scenes, cast, "Greek", {})
        self.assertEqual(["athena"], [intro["person"] for item in scenes for intro in item.get("intros", [])])

    def test_object_closeups_and_rate_limit_after_audio_retiming(self):
        scenes = [
            scene("s1", "Pandora lifts the lid of the jar."),
            scene("s2", "Pandora opens the sealed jar.", "pandora"),
            scene("s3", "Athena grants a boon to the city.", "athena"),
            scene("s4", "The city sleeps.", duration=24),
            scene("s5", "Athena grants a boon to the city.", "athena"),
        ]
        explainers.schedule(scenes, {}, "Greek", {})
        self.assertEqual([1, 4], [i for i, item in enumerate(scenes) if item.get("insert")])
        self.assertEqual(("object", "jar", "Jar"), tuple(scenes[1]["insert"][key] for key in ("type", "kind", "label")))
        self.assertEqual("boon", scenes[4]["insert"]["kind"])
        scenes[3]["duration"] = 17
        explainers.refit(scenes)
        self.assertNotIn("insert", scenes[4])

    def test_validator_accepts_staged_map_and_rejects_insert_on_hook(self):
        scenes = [scene("s1", "The sea was calm."), scene("s2", "Odysseus sails from Ithaca to Troy.")]
        explainers.schedule(scenes, {}, "Greek", {})
        with TemporaryDirectory() as work:
            staged = Path(work) / "episode.json"
            staged.write_text(json.dumps({"version": 1, "scenes": scenes}), encoding="utf-8")
            self.assertEqual([], remotion_render.problems(staged))
            scenes[0]["insert"] = scenes[1].pop("insert")
            staged.write_text(json.dumps({"version": 1, "scenes": scenes}), encoding="utf-8")
            self.assertTrue(any("after the hook" in issue for issue in remotion_render.problems(staged)))
