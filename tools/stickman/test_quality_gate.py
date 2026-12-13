"""The stage 7 quality gate: pacing and variety rules on compiled topics (quality_gate.py)."""

import json
import unittest
from pathlib import Path

import episode_job
import quality_gate

HERE = Path(__file__).resolve().parent
BAD = HERE / "fixtures" / "gate-bad-topic.json"


def compiled(path):
    episode, found = quality_gate.compiled(path)
    assert not found, found
    return episode


def story(id, beat, size="medium", kind="character", duration=4.0, **fields):
    return {"id": id, "duration": duration, "sequence": {"group": beat}, "shot_kind": kind,
            "camera": [{"shot": size}], **fields}


def episode(*scenes, roles=None, tradition=None):
    chapter = {"id": "chapter-c1", "duration": 3.5, "card": {"chapter": True, "title": "One"}}
    data = {"scenes": [chapter, *scenes], "topic": {"roles": roles or {"chapter-c1": "chapter"}}}
    if tradition:
        data["tradition"] = tradition
    return data


class RuleTest(unittest.TestCase):
    def test_a_varied_chapter_passes(self):
        scenes = [story("a", "a"), story("b", "b", size="wide", kind="place"),
                  {"id": "m", "duration": 6.0, "sequence": {"group": "m"}, "map": {"pins": [{"start": 1.0}]}, "picture_cuts": [3.0]}]
        self.assertEqual(quality_gate.gate(episode(*scenes)), [])

    def test_relief_keeps_map_pacing_and_variety_rules(self):
        source = HERE / "topics" / "kailasa-ellora-relief.json"
        staged = compiled(source)
        scene = next(scene for scene in staged["scenes"] if scene.get("map"))
        self.assertEqual(scene["map"]["base"], "relief")
        self.assertEqual(quality_gate.general_problems(staged), [])
        scene["map"] = {"base": "relief"}
        scene["duration"] = 9
        scene.pop("picture_cuts", None)
        self.assertTrue(any("holds 9.0 s with nothing new" in problem for problem in quality_gate.gate(staged)))

    def test_shot_limit_and_summary_skip_the_opening_and_cards(self):
        scenes = [story("opening", "opening", duration=7), story("held", "held", duration=5.4),
                  {"id": "paced", "duration": 7, "map": {}, "picture_cuts": [3.2]},
                  {"id": "end", "duration": 12, "card": {"calm": True}}]
        staged = {"scenes": scenes, "topic": {"roles": {"opening": "cold_open"}}}
        self.assertEqual([p for p in quality_gate.gate(staged) if "between cuts" in p],
                         ["shot held: the medium character shot holds 5.4 s between cuts; hold each picture for at most 5 s"])
        self.assertEqual(quality_gate.shot_summary(staged),
                         {"count": 3, "average_seconds": 4.13, "longest_seconds": 5.4, "target_average_seconds": [2, 4]})

    def test_short_beat(self):
        found = quality_gate.gate(episode(story("a", "a", duration=2.0), story("b", "b", kind="place"),
                                          story("c", "c", kind="detail")))
        self.assertTrue(any("beat a lasts 2.0 s" in problem for problem in found), found)

    def test_a_beat_split_into_shots_counts_whole(self):
        # Two 2 s sentence shots of one beat make a 4 s beat.
        found = quality_gate.gate(episode(story("a1", "a", duration=2.0), story("a2", "a", kind="place", duration=2.0),
                                          story("c", "c", kind="detail")))
        self.assertFalse(any("lasts" in problem for problem in found), found)

    def test_a_still_picture_longer_than_eight_seconds(self):
        found = quality_gate.gate(episode(story("a", "a", duration=9.0), story("b", "b", kind="place"),
                                          story("c", "c", kind="detail")))
        self.assertTrue(any("holds 9.0 s with nothing new" in problem for problem in found), found)

    def test_an_overlay_breaks_up_a_long_story_shot(self):
        stamp = {"start": 4.0, "duration": 3.0}
        found = quality_gate.gate(episode(story("a", "a", duration=9.0, stamp=stamp), story("b", "b", kind="place"),
                                          story("c", "c", kind="detail")))
        self.assertFalse(any("nothing new" in problem for problem in found), found)

    def test_three_of_the_same_picture_in_a_row(self):
        found = quality_gate.gate(episode(story("a", "a"), story("b", "b"), story("c", "c"),
                                          story("d", "d", kind="place"), story("e", "e", kind="detail")))
        self.assertTrue(any("3 medium character shots in a row (a, b, c)" in problem for problem in found), found)

    def test_a_card_breaks_a_run(self):
        card = {"id": "chapter-c2", "duration": 3.5, "card": {"chapter": True, "title": "Two"}}
        scenes = [story("a", "a"), story("b", "b"), story("x", "x", kind="place"), card, story("c", "c"),
                  story("d", "d", kind="place"), story("e", "e", kind="detail")]
        roles = {"chapter-c1": "chapter", "chapter-c2": "chapter"}
        self.assertEqual([p for p in quality_gate.gate(episode(*scenes, roles=roles)) if "in a row" in p], [])

    def test_variety_counts_kinds_per_body_chapter(self):
        found = quality_gate.gate(episode(story("a", "a"), story("b", "b", size="wide")))
        self.assertTrue(any("chapter \"One\" shows 1 kind of picture (character shot)" in p for p in found), found)

    def test_a_myth_counts_shot_sizes(self):
        scenes = [story("a", "a", size="wide"), story("b", "b", timeline=[{"t": 0.5, "do": "nod", "who": "x"}]),
                  story("c", "c", size="close")]
        self.assertEqual(quality_gate.gate(episode(*scenes, tradition="Indian")), [])
        self.assertTrue(quality_gate.gate(episode(*scenes)))

    def test_the_cold_open_needs_no_variety(self):
        scenes = [story("a", "a"), story("b", "b", size="wide")]
        self.assertEqual(quality_gate.gate(episode(*scenes, roles={"chapter-c1": "cold_open"})), [])


    def test_a_process_card_that_opens_on_its_heading_alone(self):
        late = {"id": "p", "duration": 7.0, "sequence": {"group": "p"},
                "process": {"heading": "How", "steps": [{"id": "a", "start": 4.7}, {"id": "b", "start": 5.6}]}}
        found = quality_gate.gate(episode(late))
        self.assertTrue(any("only its heading for 4.7 s" in p for p in found), found)
        late["process"]["steps"][0]["start"] = 1.2
        self.assertFalse(any("heading" in p for p in quality_gate.gate(episode(late))))

    def test_a_timeline_may_draw_its_line_before_the_first_date(self):
        line = {"id": "t", "duration": 7.0, "sequence": {"group": "t"},
                "chronology": {"heading": "Dates", "events": [{"year": 1, "start": 3.6}, {"year": 2, "start": 5.0}]}}
        self.assertFalse(any("heading" in p for p in quality_gate.gate(episode(line))))

    def test_data_cards_count_separately_for_variety_and_time_their_parts(self):
        chart = {"id": "a", "duration": 15.0, "sequence": {"group": "a"},
                 "chart": {"series": [{"start": 2.5}, {"start": 10.5}]}, "picture_cuts": [4, 8, 12]}
        facts = {"id": "b", "duration": 15.0, "sequence": {"group": "b"},
                 "facts": {"items": [{"start": 2.5}, {"start": 5}, {"start": 11}]}, "picture_cuts": [4, 8, 12]}
        scenes = (chart, facts, story("c", "c"))
        self.assertEqual(quality_gate.gate(episode(*scenes)), [])
        for kind, key, scene in (("chart", "series", chart), ("facts", "items", facts)):
            with self.subTest(kind=kind):
                self.assertEqual(quality_gate.picture(scene), kind)
                scene[kind][key][0]["start"] = 3
                scene[kind][key][-1]["start"] = 14
                scene.pop("picture_cuts")
                found = quality_gate.gate(episode(*scenes))
                self.assertTrue(any(f"the {kind} shows only its heading" in p for p in found), found)
                self.assertTrue(any(f"the {kind} holds" in p for p in found), found)
                self.assertTrue(any(f"3 {kind}s in a row" in p for p in quality_gate.gate(episode(scene, scene, scene))))


class TopicTest(unittest.TestCase):
    def test_the_deliberately_bad_file_breaks_every_rule(self):
        found = quality_gate.gate(compiled(BAD))
        joined = "\n".join(found)
        self.assertIn("beat short lasts", joined)
        self.assertIn("long-number", joined)
        self.assertIn("3 maps in a row (map-1, map-2, map-3)", joined)
        self.assertIn("chapter \"The same map three times\" shows 1 kind of picture (map)", joined)

    def test_intake_turns_the_bad_file_away(self):
        found, _ = episode_job.topic_problems(json.loads(BAD.read_text(encoding="utf-8")))
        self.assertTrue(found)
        self.assertTrue(all(problem.startswith("quality gate: ") for problem in found), found)

    def test_the_shipped_topics_pass_the_shared_rules(self):
        for name in ("moon-south-pole", "kashmir-1947", "dog-over-paradise", "great-arc"):
            with self.subTest(topic=name):
                self.assertEqual(quality_gate.general_problems(compiled(HERE / "topics" / f"{name}.json")), [])

    def test_the_sample_topic_runs_about_ten_minutes(self):
        scenes = compiled(HERE / "topics" / "great-arc.json")["scenes"]
        self.assertGreater(sum(scene["duration"] for scene in scenes), 9 * 60)


if __name__ == "__main__":
    unittest.main()
