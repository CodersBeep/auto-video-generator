"""Kinetic titles compile, follow speech timing and count towards chapter variety."""
import json
from pathlib import Path

import pytest

import compile_topic
import coverage
import explainer_cards
import quality_gate

SAMPLE = Path(__file__).parent / "topics" / "kinetic-titles.json"


def sample_topic():
    return json.loads(SAMPLE.read_text())


def test_titles_compile_as_intact_pictures_and_pass_the_gate():
    problems, topic = compile_topic.schema_check(sample_topic())
    assert problems == []
    episode, _ = compile_topic.compile_topic(topic)
    scenes = {scene["id"]: scene for scene in episode["scenes"]}
    glow = scenes["glow"]
    assert not coverage.is_story(glow)
    assert glow["kinetic_title"]["start"] == compile_topic.word_time(glow["narration"], "draft")
    assert scenes["type"]["transition_in"] == "cut"
    assert scenes["count"]["kinetic_title"]["style"] == "count"
    assert scenes["chapter-start"]["card"]["style"] == "dark"
    assert quality_gate.gate(episode) == []


@pytest.mark.parametrize(("tradition", "series", "override", "expected"), [
    (None, "Writing Workshop", None, "dark"),
    ("Indian", "Myth Stories", None, None),
    ("Indian", "History Stories", None, "dark"),
    ("Indian", "Myth Stories", "dark", "dark"),
])
def test_chapter_and_legacy_cards_follow_documentary_defaults(tradition, series, override, expected):
    raw = sample_topic()
    raw["meta"].pop("chapter_style")
    raw["meta"]["series"] = series
    if tradition:
        raw["tradition"] = tradition
    if override:
        raw["meta"]["chapter_style"] = override
    raw["chapters"].append({"id": "later", "role": "legacy", "title": "Revising",
                            "beats": [{"id": "revise", "say": "Read the draft back.", "show": raw["chapters"][0]["beats"][1]["show"]}]})
    problems, topic = compile_topic.schema_check(raw)
    assert problems == []
    episode, _ = compile_topic.compile_topic(topic, stage=False)
    cards = [scene["card"] for scene in episode["scenes"] if scene.get("card", {}).get("chapter")]
    assert [(card["number"], card.get("style")) for card in cards] == [(1, expected), (2, expected)]


@pytest.mark.parametrize("word", [(2.9, 3.0, "hundred."), {"t": 2.9, "text": "hundred."}])
def test_spoken_cue_extends_the_title_for_a_reading_hold(word):
    scene = {"id": "count", "duration": 3, "sequence": {"group": "count"},
             "kinetic_title": {"text": "100", "style": "count", "at_word": "hundred", "start": 1},
             "words": [word]}
    assert explainer_cards.fit(scene)
    assert scene["kinetic_title"]["start"] == 2.9
    assert scene["duration"] == 5.25
    assert quality_gate.moving(scene)
    assert quality_gate.kinds_shown([scene]) == {"title"}
    assert quality_gate.still_seconds(scene) == 2.9
    scene["duration"] = 14
    assert any("nothing new" in problem for problem in quality_gate.gate({"scenes": [scene]}))
