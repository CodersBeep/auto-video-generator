"""Offline checks for the Emergency documentary and its preview."""

from collections import Counter
import json
from pathlib import Path

import pytest

import clips
import compile_topic
import facts
import shot_pacing


TOPICS = Path(__file__).with_name("topics")
KEYWORDS = {"ELECTORAL MALPRACTICE", "CALL FOR RESIGNATION", "POWER CUT", "MISA", "PRESS CENSORSHIP",
            "ACCESS TO COURTS", "HABEAS CORPUS", "JUDICIAL REVIEW", "STERILISATION", "GENERAL ELECTION"}


@pytest.mark.parametrize("filename", ["emergency-1975.json", "preview-emergency-1975.json"])
def test_emergency_topic_cites_figures_and_uses_short_framed_excerpts(filename, monkeypatch):
    def need_ledger(subject):
        pytest.fail(f"{subject}: add a source to the authored fact ledger")

    monkeypatch.setattr(facts, "wikidata_index", need_ledger)
    draft = json.loads((TOPICS / filename).read_text(encoding="utf-8"))
    problems, topic = compile_topic.schema_check(draft)
    assert problems == []
    assert facts.topic_problems(topic) == ([], [])

    footage, keywords = Counter(), set()
    for chapter in topic["chapters"]:
        for beat in chapter["beats"]:
            if not beat.get("shows"):
                assert beat.get("show", {}).get("type") != "clip"
                continue
            runtime = compile_topic.speech_seconds(beat["say"]) + beat["hold"]
            cuts = shot_pacing.authored_parts(beat, runtime, documentary=True)
            for show, (_, seconds) in zip(beat["shows"], cuts):
                assert show["type"] != "title"
                if keyword := show.get("keyword"):
                    assert show["type"] in ("clip", "photo")
                    keywords.add(keyword["text"])
                if show["type"] == "headline":
                    assert show["outlet"] == "The Hindu" and show["date"] == "27 JUN 1975"
                if show["type"] != "clip":
                    continue
                assert show["frame"] == "film"
                assert 3 <= show["duration"] <= clips.YOUTUBE_MAX
                assert 2.0 <= seconds <= show["duration"] + 0.05
                footage[show["youtube"]] += show["duration"]

    assert footage
    assert max(footage.values()) <= clips.YOUTUBE_TOTAL
    assert keywords == (KEYWORDS if filename == "emergency-1975.json" else {"POWER CUT", "MISA"})
