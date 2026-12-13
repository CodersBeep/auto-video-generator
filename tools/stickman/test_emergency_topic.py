"""Offline checks for the Emergency documentary and its preview."""

from collections import Counter
import json
from pathlib import Path

import pytest

import clips
import compile_topic
import facts
import shot_pacing
import soundbites


TOPICS = Path(__file__).with_name("topics")


@pytest.mark.parametrize("filename", ["emergency-1975.json", "preview-emergency-1975.json"])
def test_emergency_topic_cites_figures_and_uses_short_full_screen_excerpts(filename, monkeypatch):
    def need_ledger(subject):
        pytest.fail(f"{subject}: add a source to the authored fact ledger")

    monkeypatch.setattr(facts, "wikidata_index", need_ledger)
    draft = json.loads((TOPICS / filename).read_text(encoding="utf-8"))
    problems, topic = compile_topic.schema_check(draft)
    assert problems == []
    assert facts.topic_problems(topic) == ([], [])

    footage, keywords, bites = Counter(), set(), 0
    photos, full_bleed_photos = 0, 0
    for chapter in topic["chapters"]:
        for beat in chapter["beats"]:
            if soundbites.is_soundbite_show(beat.get("show", {})):
                # A soundbite plays the speech in its own voice: its own beat, 4 to 15 seconds of the source.
                show = beat["show"]
                assert beat["say"] == "" and show.get("frame", "full-bleed") == "full-bleed" and show["speaker"]
                assert soundbites.MIN_SECONDS <= show["duration"] <= soundbites.MAX_SECONDS
                footage[show["youtube"]] += show["duration"]
                bites += 1
                continue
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
                if show["type"] == "photo":
                    photos += 1
                    full_bleed_photos += show.get("style") == "full-bleed"
                if show["type"] == "headline":
                    assert show["outlet"] and show["date"]
                if show["type"] != "clip":
                    continue
                # Footage plays full screen, as Dhruv Rathee shows it (compile_topic.frame_media).
                assert show.get("frame", "full-bleed") == "full-bleed"
                assert 3 <= show["duration"] <= clips.YOUTUBE_MAX
                # The planned shot is an estimate from word counts; a shorter clip holds its last frame, so only
                # the lower bound is a rule here.
                assert seconds >= 2.0
                footage[show["youtube"]] += show["duration"]

    assert footage
    # Photos sit in the media frame; full-bleed is kept for a few wide atmosphere shots (quality gate, 1 in 4).
    assert full_bleed_photos <= photos / 4
    assert bites <= soundbites.PER_EPISODE
    assert max(footage.values()) <= clips.YOUTUBE_TOTAL
    assert keywords and all(keyword == keyword.upper() and len(keyword) <= 24 for keyword in keywords)
