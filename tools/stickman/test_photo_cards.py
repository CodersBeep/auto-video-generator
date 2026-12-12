"""Photo compilation, cache staging, description copy and quality gate."""
import json
from pathlib import Path

import commons
import compile_topic
import episode_job
import explainer_cards
import images
import quality_gate

EXAMPLE = Path(__file__).parent / "topics" / "kailasa-ellora-photos.json"


def test_compile_keeps_photo_scenes_whole_and_adds_each_credit_once(tmp_path, monkeypatch):
    calls = []
    monkeypatch.setattr(commons, "CACHE", tmp_path / "commons")
    commons.CACHE.mkdir()

    def get(title):
        calls.append(title)
        name = str(len(calls)) * 64 + ".jpg"
        path = commons.CACHE / name
        path.write_bytes(b"cached jpeg")
        return path, commons.Credit(title, "Archive contributor", "CC BY 4.0",
                                    "https://creativecommons.org/licenses/by/4.0/",
                                    "https://commons.wikimedia.org/wiki/" + title.replace(" ", "_"))

    monkeypatch.setattr(commons, "get", get)
    monkeypatch.setattr(images, "search", lambda query: [])
    problems, topic = compile_topic.schema_check(json.loads(EXAMPLE.read_text()))
    assert problems == []
    episode, _ = compile_topic.compile_topic(topic)
    assert len(calls) == 2
    by_id = {scene["id"]: scene for scene in episode["scenes"]}
    photo, pair = by_id["courtyard-photo"], by_id["archive-wipe"]
    assert photo["photo"]["caption"] == "Temple and cliff"
    assert photo["photo"]["move"] == "push-in"
    assert photo["photo"]["start"] == compile_topic.word_time(photo["narration"], "courtyard")
    assert pair["before_after"]["start"] == 2
    assert pair["before_after"]["after"]["src"] == photo["photo"]["src"]
    assert quality_gate.gate(episode) == []
    commons.stage_images(episode, tmp_path / "output")
    assert (tmp_path / "output" / photo["photo"]["src"]).read_bytes() == b"cached jpeg"
    topic["meta"]["youtube"]["description"] = "é" * 2499
    description = compile_topic.youtube_copy(topic, episode)["description"]
    assert len(description.encode("utf-8")) <= 5000
    credits = description.split("\n\nPhotos\n")[1]
    assert len(credits.splitlines()) == 2
    assert all(credits.count(title) == 1 for title in calls)
    assert "Archive contributor — CC BY 4.0 — https://commons.wikimedia.org/" in credits


def test_compile_check_names_the_beat_and_file_field_on_fetch_failure(monkeypatch):
    def get(title):
        raise commons.CommonsError("licence CC BY-NC 4.0 is not allowed")

    monkeypatch.setattr(commons, "get", get)
    problems, _ = episode_job.topic_problems(json.loads(EXAMPLE.read_text()), draw=False)
    assert len(problems) == 1
    assert "beat courtyard-photo show.file" in problems[0]
    assert "CC BY-NC 4.0 is not allowed" in problems[0]


def test_fit_moves_the_wipe_to_speech_and_keeps_time_for_reading():
    scene = {"id": "wipe", "before_after": {"start": 2, "at_word": "today"},
             "duration": 3.0, "words": [(2.8, 3.0, "Today.")] }
    assert explainer_cards.fit(scene)
    assert scene["before_after"]["start"] == 2.8
    assert scene["duration"] == 5.2


def test_gate_limits_motion_credit_and_counts_the_cards_as_distinct_kinds():
    # A photo keeps one smooth move; past the hold limit the gate asks for a new picture.
    photo = {"id": "p", "duration": 6, "sequence": {"group": "p"}, "photo": {"start": 0}}
    wipe = {"id": "w", "duration": 10, "before_after": {"start": 2, "before": {}, "after": {}}}
    assert quality_gate.kinds_shown([photo, wipe]) == {"photo", "before/after"}
    assert quality_gate.still_seconds(wipe) == 10 - 2 - explainer_cards.WIPE_SECONDS
    assert quality_gate.gate({"scenes": [photo]}) == []
    long = {**photo, "duration": 9, "picture_cuts": [4], "keyword": {"start": 5}}
    assert any("show a new picture within 6.5 s" in issue for issue in quality_gate.gate({"scenes": [long]}))
    long["photo"] = {"start": 4.5, "caption": "Temple and cliff"}
    assert any("show a new picture within 6.5 s" in issue for issue in quality_gate.gate({"scenes": [long]}))
    assert any("3 photos in a row" in issue for issue in quality_gate.gate({"scenes": [photo] * 3}))
    late = {**wipe, "duration": 14, "sequence": {"group": "w"}}
    assert any("nothing new" in issue for issue in quality_gate.gate({"scenes": [late]}))


def test_compile_carries_authored_atmosphere_and_motion_into_media(monkeypatch):
    def get(title):
        return Path("a" * 64 + ".jpg"), commons.Credit(title, "Photographer", "CC BY 4.0",
                                                       "https://creativecommons.org/licenses/by/4.0/",
                                                       "https://commons.wikimedia.org/wiki/File:Temple.jpg")

    monkeypatch.setattr(commons, "get", get)
    monkeypatch.setattr(images, "search", lambda query: [])
    raw = json.loads(EXAMPLE.read_text())
    authored = next(beat for chapter in raw["chapters"] for beat in chapter["beats"]
                    if beat["id"] == "courtyard-photo")
    authored["atmosphere"] = "haze"
    authored["show"].update(motion="parallax", atmosphere="heat", move="pan-left")
    chapter = next(chapter for chapter in raw["chapters"] if chapter["role"] == "chapter")
    chapter["beats"].append({"id": "footage", "say": "The cliff rises above the courtyard.",
        "atmosphere": "rain", "show": {"type": "clip", "src": "images/clips/cliff.mp4", "title": "Cliff",
            "author": "Archive", "licence": "CC BY 4.0", "licence_url": "https://creativecommons.org/licenses/by/4.0/",
            "file_url": "https://commons.wikimedia.org/wiki/File:Cliff.mp4"}})
    problems, topic = compile_topic.schema_check(raw)
    assert problems == []
    episode, _ = compile_topic.compile_topic(topic)
    by_id = {scene["id"]: scene for scene in episode["scenes"]}
    photo = by_id["courtyard-photo"]["photo"]
    assert (photo["motion"], photo["move"], photo["atmosphere"]) == ("parallax", "pan-left", "heat")
    assert by_id["footage"]["clip"]["atmosphere"] == "rain"
    assert "atmosphere" not in by_id["archive-wipe"]["before_after"]
    description = compile_topic.youtube_copy(topic, episode)["description"]
    assert "Footage\nCliff — Archive — CC BY 4.0" in description


def test_stages_clip_and_measures_when_to_hold_its_last_frame(tmp_path):
    import subprocess

    clip = {"src": "images/clips/cliff.mp4", "title": "Clip", "author": "Archive", "licence": "CC0",
            "licence_url": "https://creativecommons.org/publicdomain/zero/1.0/"}
    source = tmp_path / "topic"
    path = source / clip["src"]
    path.parent.mkdir(parents=True)
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=s=64x36:d=1", str(path)], check=True)
    scene = {"id": "footage", "duration": 4, "clip": clip}
    out = tmp_path / "episode"
    commons.stage_images({"scenes": [scene]}, out, source=source)
    assert (out / clip["src"]).read_bytes() == path.read_bytes()
    assert clip["length"] == 1
    assert quality_gate.still_seconds(scene) == 3
