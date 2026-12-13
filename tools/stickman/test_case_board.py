"""Compile and retime the evidence cards using offline Commons records."""
import json
from pathlib import Path

import commons
import compile_topic
import explainer_cards
import quality_gate
import remotion_render


SAMPLE = Path(__file__).parent / "topics" / "iron-pillar-case-board.json"


def test_sample_compiles_and_stages_licensed_images_and_icons(tmp_path, monkeypatch):
    calls = []
    monkeypatch.setattr(commons, "CACHE", tmp_path / "cache")
    commons.CACHE.mkdir()

    def get(title):
        calls.append(title)
        picture = commons.CACHE / (str(len(calls)) * 64 + ".jpg")
        picture.write_bytes(b"cached jpeg")
        return picture, commons.Credit(title, "Archive contributor", "CC BY 4.0",
                                       "https://creativecommons.org/licenses/by/4.0/",
                                       "https://commons.wikimedia.org/wiki/" + title.replace(" ", "_"))

    monkeypatch.setattr(commons, "get", get)
    problems, topic = compile_topic.schema_check(json.loads(SAMPLE.read_text()))
    assert problems == []
    episode, _ = compile_topic.compile_topic(topic)
    scenes = {scene["id"]: scene for scene in episode["scenes"]}
    board, subject, wall = (scenes[key] for key in ("evidence", "pillar-cutout", "pillar-wall"))
    assert len(calls) == 4
    assert board["board"]["items"][0]["start"] == compile_topic.word_time(board["narration"], "photograph")
    assert [item["kind"] for item in board["board"]["items"]] == ["photo", "note", "clipping"]
    assert subject["cutout"]["photo"] == wall["cutout"]["items"][0]["photo"]
    assert not quality_gate.general_problems(episode)
    assert not remotion_render.prepare(episode)
    assert all(icon["icon"] in episode["icons"] for icon in subject["cutout"]["icons"])
    commons.stage_images(episode, tmp_path / "output")
    for scene in (board, subject, wall):
        for photo in commons.photos(scene):
            assert (tmp_path / "output" / photo["src"]).read_bytes() == b"cached jpeg"
    credits = compile_topic.youtube_copy(topic, episode)["description"].split("\n\nPhotos\n")[1]
    assert len(credits.splitlines()) == len(calls)
    assert all(title in credits for title in calls)


def test_retime_keeps_reveals_in_order_and_holds_the_last_card():
    for key, layout, field in [("board", None, "items"), ("cutout", "wall", "items"), ("cutout", "subject", "icons")]:
        card = {field: [{"start": 0, "at_word": "first"}, {"start": 1, "at_word": "last"}, {"start": 2}]}
        if layout:
            card["layout"] = layout
        scene = {"id": "test", key: card, "duration": 3,
                 "words": [{"t": 1.2, "text": "First."}, {"t": 2.9, "text": "Last."}]}
        assert len(explainer_cards.fit(scene)) == 2
        assert [entry["start"] for entry in card[field]] == [1.2, 2.9, 3.6]
        assert scene["duration"] == 5.4
        scene["words"][0] = (1.25, 1.5, "First")
        explainer_cards.fit(scene)
        assert card[field][0]["start"] == 1.25


def test_missing_commons_asset_names_the_item_and_beat(monkeypatch):
    def get(_title):
        raise commons.CommonsError("unavailable in fixture")

    monkeypatch.setattr(commons, "get", get)
    found, _ = compile_topic.check(json.loads(SAMPLE.read_text()))
    assert len(found) == 1
    assert "beat evidence show.items[0].file" in found[0]
    assert "unavailable in fixture" in found[0]
