"""Compile host beats and verify the cuts after normal staging, without narration."""
import json
from pathlib import Path

import compile_topic
import coverage
import quality_gate


SAMPLE = Path(__file__).parent / "topics" / "iron-pillar-host-sample.json"


def test_host_shots_survive_coverage_and_cut_to_cards():
    raw = json.loads(SAMPLE.read_text())
    raw["meta"]["host"] = {"rig": "woman", "tradition": "plain", "outfit": "casual", "colour": "teal"}
    raw["chapters"][0]["beats"][1]["transition"] = "dissolve"
    problems, topic = compile_topic.schema_check(raw)
    assert problems == []

    for stage in (False, True):
        episode, _ = compile_topic.compile_topic(topic, stage=stage)
        assert episode["host"] == topic["meta"]["host"]
        scenes = episode["scenes"]
        hosts = [(i, scene) for i, scene in enumerate(scenes) if scene.get("host")]
        assert [scene["host"]["framing"] for _, scene in hosts] == ["wide", "close", "angle"]  # the first, left unset, follows a chapter card (wave 3 A3)
        # A written "open" was the old default, so the line picks instead, never the gesture of the next host shot;
        # the written "point" and "count" are kept (docs/plan-host-natural-narration.md 1b).
        assert [scene["host"]["gesture"] for _, scene in hosts] == ["together", "point", "count"]
        assert [scene["host"]["at_word"] for _, scene in hosts] == ["size", "surface", "Look"]
        for index, scene in hosts:
            assert not coverage.is_story(scene)
            assert quality_gate.moving(scene)
            assert scenes[index]["transition_in"] == scenes[index + 1]["transition_in"] == "cut"
            assert "lead" not in scenes[index]
            assert "lead" not in scenes[index + 1]
        assert quality_gate.general_problems(episode) == []
