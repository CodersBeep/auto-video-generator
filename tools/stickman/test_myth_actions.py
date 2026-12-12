import copy
import unittest
from unittest.mock import patch

import ai_episode
import director
import explainers
import myth_actions
import episode_packaging
import packs


def shot(sid, line, *people):
    return {"id": sid, "narration": line, "duration": 7, "transition_in": "dissolve",
            "actors": [{"id": cid, "at": {"x": 0.23 + i * 0.24}, "pose": pose} for i, (cid, pose) in enumerate(people)],
            "props": [], "timeline": [], "camera": [{"t": 0, "shot": "wide"}], "setting": {"id": "plain"}}


class MythActionTests(unittest.TestCase):
    def test_movement_and_inserts_across_traditions(self):
        examples = [
            ("Indian", "ganesha", "shiva", "parvati", "kartikeya", "peacock", "elephant",
             "Ganesha begins to walk slowly around them, circling his mother and father on the cold snow.",
             "Kartikeya mounts his peacock and rises into the air, leaving the snowy peaks behind.",
             "Far away, Kartikeya is still racing across the world, and the tale asks what he will find when he returns.",
             "Goddess Parvati, Shiva's consort and mother of both sons, watches the fruit with a quiet smile."),
            ("Greek", "ares", "zeus", "hera", "bellerophon", "pegasus", "lion",
             "Ares circles Zeus and Hera.", "Bellerophon mounts Pegasus and rises into the air.",
             "Bellerophon flies across the world.", "Ares is the son of Hera."),
            ("Norse", "thor", "odin", "frigg", "odin", "sleipnir", "bear",
             "Thor circumambulates Odin and Frigg.", "Odin mounts Sleipnir and rides away.",
             "Odin rides around the world.", "Odin is the father of Thor."),
        ]
        for tradition, walker, parent, partner, rider, steed, head, circle, ride, world, relation in examples:
            with self.subTest(tradition=tradition):
                cast = {cid: {"name": cid.title(), "role": "god"} for cid in {walker, parent, partner, rider}}
                cast[walker].update(head=head, groups=["sons"], aura=True)
                if rider != parent:
                    cast[rider]["groups"] = ["sons"]
                intro = shot("s1", f"His {head}-headed brother stays behind.", (parent, "sit-ground"))
                orbit = shot("s2", circle, (walker, "stand"), (parent, "sit-ground"), (partner, "sit-ground"))
                orbit["props"] += [{"id": "way", "kind": "signpost", "at": "right"},
                                   {"id": f"{parent}-staff", "kind": "staff", "at": "right", "scripted": True}]
                again = shot("s3", "He completes another circle around them.", (walker, "stand"),
                             (parent, "sit-ground"), (partner, "sit-ground"))
                mount = shot("s4", ride, (rider, "stand"))
                route = shot("s5", world, (rider, "stand"))
                family = shot("s6", relation, (partner, "sit-ground"), (parent, "sit-ground"))
                quiet = shot("s7", f"{parent.title()} sits in meditation.", (parent, "sit-ground"))
                power = shot("s8", f"{parent.title()} grants a boon.", (parent, "sit-ground"), ("mortal", "kneel"))
                cast["mortal"] = {"name": "Mortal", "role": "a traveler"}
                scenes = [intro, orbit, again, mount, route, family, quiet, power]
                myth_actions.stage(scenes, cast, director.manifest()["props"])
                explainers.schedule(scenes, cast, tradition, {})
                self.assertIn(walker, [a["id"] for a in intro["actors"]])
                self.assertIn(walker, [i["person"] for i in intro["intros"]])
                for item in (orbit, again):
                    self.assertEqual({parent, partner}, set(item["timeline"][0]["around"]))
                    self.assertEqual("orbit", item["timeline"][0]["do"])
                self.assertEqual([], orbit["props"])
                self.assertEqual("mount", mount["timeline"][0]["do"])
                self.assertEqual(steed, mount["props"][0]["kind"])
                self.assertEqual("World circuit", route["insert"]["places"][-1]["label"])
                self.assertEqual("relationship", family["insert"]["type"])
                self.assertIsNone(explainers.relationship(f"{walker.title()} watches his parents.", cast))
                self.assertTrue(quiet["actors"][0]["meditating"])
                self.assertNotIn("aura", quiet["actors"][0])
                self.assertTrue(power["actors"][0]["aura"])
                self.assertNotIn("aura", power["actors"][1])
                if tradition == "Indian":
                    edges = family["insert"]["edges"]
                    self.assertEqual({walker, parent, partner, rider}, set(family["insert"]["people"]))
                    self.assertIn({"from": partner, "to": walker, "label": "mother of"}, edges)
                    self.assertIn({"from": parent, "to": rider, "label": "father of"}, edges)

    def test_silent_titles_and_both_opening_lines_reach_canon_editor(self):
        stories = [
            ("The Race Ganesha Won Without Running", "In one old Indian tale, an elephant-headed boy sits still on a mountain path and is handed the prize."),
            ("Pandora's Jar", "Pandora hands Zeus the last hope in the jar."),
            ("Thor's Hammer", "Thor gives his hammer away at the wedding."),
        ]
        pack = packs.get("general").with_format("story")
        for title, invented in stories:
            with self.subTest(title=title):
                scenes = [shot("s1", "Someone watches from the doorway."), shot("s2", invented),
                          shot("s3", f"Our story is called {title}."),
                          shot("s4", "A traveler arrives."), shot("s5", "The traveler sits.")]
                episode = {"scenes": copy.deepcopy(scenes)}
                episode_packaging.package_story(
                    episode, title, None,
                    chapters=[{"name": "The arrival", "beats": 4}, {"name": "The wait", "beats": 1}],
                )
                cards = [s for s in episode["scenes"] if s.get("card")]
                self.assertEqual([("", 2.5, "dissolve")] * 2,
                                 [(s["narration"], s["duration"], s["transition_in"]) for s in cards])
                self.assertNotIn("s3", [s["id"] for s in episode["scenes"]])
                findings = {"ok": False, "reason": invented, "findings": [
                    {"beat": 2, "issue": "canon", "fact": invented, "reason": "This transfer is invented."}]}
                plan = {"chapter": 1, "canon_rulings": [invented], "hook_type": "dilemma"}
                with patch.object(ai_episode, "complete", return_value=findings) as editor:
                    with self.assertRaises(ai_episode.ReviewRejected):
                        ai_episode.review_explainer(None, title, [("scene-wide", s["narration"]) for s in scenes[:2]],
                                                    False, pack, plan=plan)
                self.assertIn("Check both opening hook lines for canon", editor.call_args.args[1][0]["content"])


if __name__ == "__main__":
    unittest.main()
