"""Compile evidence beats from an offline Wikipedia response and check their timed reveals."""
from dataclasses import asdict
import io
import json
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import commons
import compile_topic
import episode_job
import explainer_cards
import pytest
import quality_gate
import wikipedia

HERE = Path(__file__).parent
EXAMPLE = HERE / "topics" / "iron-pillar-evidence.json"
INTRO = HERE / "fixtures" / "wikipedia-iron-pillar-intro.json"


def sample_topic():
    """The sample topic plus a headline and a post beat. Their outlet, author and URLs are made up for the test:
    real topics must quote real, sourced headlines and posts."""
    topic = json.loads(EXAMPLE.read_text())
    topic["facts"] += [
        {"id": "fixture-headline", "claim": "Test headline date", "value": "18 January 2004",
         "source": "https://example.com/news/iron-pillar"},
        {"id": "fixture-post", "claim": "Test post date", "value": "21 July 2024",
         "source": "https://example.com/posts/1"},
    ]
    topic["chapters"][1]["beats"] += [
        {"id": "news-clipping", "say": "A newspaper asked why it resisted corrosion.", "show": {
            "type": "headline", "outlet": "Example Daily", "date": "18 January 2004",
            "headline": "Why hasn't this iron pillar rusted?", "dek": "A made-up headline for tests.",
            "highlight": "iron pillar rusted", "url": "https://example.com/news/iron-pillar", "style": "print",
            "at_word": "asked"}},
        {"id": "public-post", "say": "A writer praised its engineering decades later.", "show": {
            "type": "post", "name": "Example Author", "handle": "@example", "date": "21 July 2024",
            "text": "A made-up post for tests.", "url": "https://example.com/posts/1", "at_word": "praised"}},
    ]
    return topic


@pytest.fixture
def wiki_cache(monkeypatch, tmp_path):
    monkeypatch.setattr(wikipedia, "CACHE", tmp_path / "wikipedia")
    calls = []

    def open_request(request, timeout):
        calls.append(request)
        return io.BytesIO(INTRO.read_bytes())

    monkeypatch.setattr(wikipedia, "urlopen", open_request)
    return calls


def test_sample_compiles_with_wikipedia_credit_and_source_urls(wiki_cache):
    topic = sample_topic()
    problems, normalized = compile_topic.schema_check(topic)
    assert problems == []
    episode, _ = compile_topic.compile_topic(normalized)
    scenes = {scene["id"]: scene for scene in episode["scenes"]}
    wiki = scenes["wiki-entry"]["wiki"]
    assert wiki["title"] == "Iron pillar of Delhi"
    assert wiki["highlight"] in wiki["intro"]
    assert wiki["start"] == compile_topic.word_time(scenes["wiki-entry"]["narration"], "metals")
    assert quality_gate.general_problems(episode) == []
    pace_problems = quality_gate.documentary_pace(episode)[2]
    assert pace_problems
    assert episode_job.topic_problems(topic)[0] == [f"quality gate: {problem}" for problem in pace_problems]
    request, = wiki_cache  # Rechecking the topic uses the cache.
    url = urlsplit(request.full_url)
    assert url.netloc == "en.wikipedia.org"
    assert parse_qs(url.query)["titles"] == ["Iron pillar of Delhi"]
    assert request.get_header("User-agent") == "auto-video-generator/1.0 (documentary cards)"

    topic["meta"]["youtube"]["description"] = "é" * 2499
    description = compile_topic.youtube_copy(topic, episode)["description"]
    assert len(description.encode("utf-8")) <= 5000
    assert "Iron pillar of Delhi — Wikipedia · CC BY-SA 4.0 — " + wiki["url"] in description
    assert scenes["news-clipping"]["headline"]["url"] in description
    assert scenes["public-post"]["post"]["url"] in description


def test_bad_highlight_names_the_beat_and_does_not_compile(wiki_cache):
    topic = sample_topic()
    topic["chapters"][0]["beats"][0]["show"]["highlight"] = "Have a rust-resistant composition"
    problems, _ = episode_job.topic_problems(topic, draw=False)
    assert len(problems) == 1
    assert "beat wiki-entry show.highlight must be an exact substring" in problems[0]


def test_optional_commons_photos_share_existing_credit_and_staging(wiki_cache, monkeypatch, tmp_path):
    photo = tmp_path / ("f" * 64 + ".jpg")
    photo.write_bytes(b"fixture JPEG")
    credit = commons.Credit("File:Pillar.jpg", "Archive contributor", "CC BY 4.0",
                            "https://creativecommons.org/licenses/by/4.0/",
                            "https://commons.wikimedia.org/wiki/File:Pillar.jpg")
    calls = []

    def resolve(title):
        calls.append(title)
        return photo, credit

    monkeypatch.setattr(commons, "get", resolve)
    monkeypatch.setattr(commons, "CACHE", tmp_path)
    topic = sample_topic()
    topic["chapters"][0]["beats"][0]["show"]["photo"] = credit.title
    topic["chapters"][1]["beats"][-1]["show"]["portrait"] = credit.title
    problems, normalized = compile_topic.schema_check(topic)
    assert problems == []
    episode, _ = compile_topic.compile_topic(normalized)
    assert calls.count(credit.title) == 1  # shared by the wiki photo and the post portrait, fetched once
    for kind, field in [("wiki", "photo"), ("post", "portrait")]:
        scene = next(scene for scene in episode["scenes"] if kind in scene)
        assert scene[kind][field] == {"src": f"images/commons/{photo.name}", **asdict(credit), "source": "Wikimedia Commons"}
    commons.stage_images(episode, tmp_path / "staged")
    assert (tmp_path / "staged" / f"images/commons/{photo.name}").read_bytes() == photo.read_bytes()
    description = compile_topic.youtube_copy(topic, episode)["description"]
    assert description.count(credit.file_url) == 1


@pytest.mark.parametrize("words", [[{"t": 2.75, "text": "Pillar."}], [(2.75, 2.95, "Pillar.")]])
def test_evidence_retimes_to_speech_and_holds_for_the_reveal(words):
    scene = {"id": "search", "search": {"start": 1.0, "at_word": "pillar", "query": "Delhi pillar"},
             "duration": 3, "words": words}
    assert explainer_cards.fit(scene)
    assert scene["search"]["start"] == 2.75
    assert scene["duration"] == 4.38
    assert quality_gate.moving(scene)
    assert quality_gate.kinds_shown([scene]) == {"search"}
