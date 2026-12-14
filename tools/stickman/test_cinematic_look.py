"""Compile and time archival cards through the documentary pipeline."""
from unittest.mock import patch

import commons
import compile_topic
import coverage
import editing
import explainer_cards
import images
import quality_gate


def test_archival_cards_compile_stage_and_credit(tmp_path, monkeypatch):
    original = "File:Archive.jpg"
    newer = "File:Modern.jpg"
    searches, downloads = [], []
    third = "Another Delhi pillar"

    def get(title):
        downloads.append(title)
        image = tmp_path / (str(len(downloads)) * 64 + ".jpg")
        image.write_bytes(b"cached jpeg")
        return image, commons.Credit(title, "Archive contributor", "CC BY 4.0",
                                     "https://creativecommons.org/licenses/by/4.0/",
                                     "https://commons.wikimedia.org/wiki/" + title)

    def search(query):
        searches.append(query)
        return [images.Candidate(str(index), title, f"https://example.org/{index}.jpg", 1920, 1080,
                                 "Archive contributor", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/",
                                 f"https://example.org/photos/{index}", "City Archive")
                for index, title in enumerate((newer, third))]

    def download(candidate):
        photo = images.record(candidate)
        (tmp_path / photo["src"].split("/")[-1]).write_bytes(candidate.title.encode())
        return photo

    monkeypatch.setattr(commons, "CACHE", tmp_path)
    monkeypatch.setattr(commons, "get", get)
    monkeypatch.setattr(images, "CACHE", tmp_path)
    monkeypatch.setattr(images, "search", search)
    monkeypatch.setattr(images, "get", download)

    def beat(id, show, **fields):
        return {"id": id, "say": "The archive shows Delhi today and again in older pictures.", "show": show, **fields}

    keyword = {"text": "Today in 2026", "sub": "Delhi", "place": "left", "at_word": "today"}
    split = {"type": "split", "heading": "2026", "colour": "blue",
             "left": {"file": original, "keyword": keyword}, "right": {"search": "Delhi pillar", "keyword": {
                 "text": "Older", "at": 0.75}}}
    photo = {"type": "photo", "file": original, "style": "framed", "grade": "bw", "keyword": keyword}
    raw = {"version": 2, "meta": {"id": "archival", "title": "Archival", "publish_at": "2027-02-07T18:30:00+05:30",
                                "youtube": {"title": "Archival"}}, "chapters": [
        {"id": "look", "role": "chapter", "title": "The archive", "beats": [
            beat("photo", photo),
            beat("split", split),
            beat("cutout", {"type": "cutout", "file": original, "keyword": keyword}, transition="cut"),
            beat("host", {"type": "host"}, transition="leak"),
            beat("next-split", split, transition="leak"),
            beat("map", {"type": "map", "base": "paper", "view": "country:India",
                         "pins": [{"label": "Delhi", "at_word": "Delhi"}], "keyword": keyword}, transition="leak"),
            beat("wave", {"type": "wave", "label": "Current in 2026", "colour": "#77aaff", "frequency": 2.5}),
        ]}
    ]}
    raw["facts"] = [{"id": "year", "claim": "Archive visited in 2026", "value": "2026",
                     "source": "https://example.org/record", "publisher": "City Archive"}]
    problems, topic = compile_topic.schema_check(raw)
    assert problems == []

    for stage in (False, True):
        searches.clear()
        downloads.clear()
        episode, _ = compile_topic.compile_topic(topic, stage=stage)
        scenes = {scene["id"]: scene for scene in episode["scenes"]}
        assert searches == ["Delhi pillar"]
        assert downloads == [original]
        assert scenes["photo"]["photo"]["style"] == "framed"
        assert scenes["photo"]["photo"]["grade"] == "bw"
        assert scenes["split"]["split"]["heading"] == "2026"
        assert scenes["split"]["split"]["source_tag"] == "City Archive"
        assert scenes["split"]["split"]["colour"] == "blue"
        assert scenes["split"]["split"]["left"]["src"] == scenes["photo"]["photo"]["src"]
        assert scenes["split"]["split"]["right"]["keyword"]["start"] == 0.75
        assert scenes["split"]["split"]["right"]["source"] == "City Archive"
        at = compile_topic.word_time(scenes["photo"]["narration"], "today")
        for key in ("photo", "map", "cutout"):
            assert scenes[key]["keyword"] == {**keyword, "start": at, "source_tag": "City Archive"}
        assert scenes["split"]["split"]["left"]["keyword"]["start"] == at
        assert scenes["map"]["map"]["base"] == "paper"
        assert scenes["map"]["map"]["pins"][0]["at_word"] == "Delhi"
        assert scenes["wave"]["wave"] == {"label": "Current in 2026", "colour": "#77aaff", "frequency": 2.5,
                                          "source_tag": "City Archive"}
        assert [scenes[key]["transition_in"] for key in ("split", "cutout", "host", "next-split", "map")] == [
            "cut", "cut", "cut", "cut", "leak"]
        editing.transitions(episode)
        assert [scenes[key]["transition_in"] for key in ("split", "cutout", "host", "next-split", "map")] == [
            "cut", "cut", "cut", "cut", "leak"]
        assert not any(coverage.is_story(scenes[key]) for key in ("split", "wave"))
        assert quality_gate.kinds_shown([scenes[key] for key in ("photo", "split", "wave")]) == {"photo", "split", "wave"}
        assert quality_gate.moving(scenes["wave"])
        assert not scenes["split"].get("picture_cuts")
        assert not scenes["wave"].get("picture_cuts")

    commons.stage_images(episode, tmp_path / "out")
    for photo in commons.photos(scenes["split"]):
        assert (tmp_path / "out" / photo["src"]).read_bytes() == (b"cached jpeg" if photo["title"] == original else newer.encode())
    credits = compile_topic.youtube_copy(topic, episode)["description"]
    assert [line.split(" — ")[0] for line in credits.split("\n\nPhotos\n")[1].splitlines()] == [original, newer, third]
    scenes["split"]["words"] = [(3.3, 3.6, "Today.")]
    assert explainer_cards.fit(scenes["split"])
    assert scenes["split"]["split"]["left"]["keyword"]["start"] == 3.3
    assert scenes["split"]["duration"] >= 5.1


def test_consecutive_authored_photo_slots_cut_unless_the_years_jump(tmp_path):
    topic = {"version": 2, "meta": {"id": "slots", "title": "Slots", "publish_at": "2027-02-07T18:30:00+05:30",
                                    "youtube": {"title": "Slots"}}, "chapters": [
        {"id": "look", "role": "chapter", "title": "The archive", "beats": [{
            "id": "photos", "say": "The archive records the site in its earliest days. Later pictures show the site today.",
                "shows": [{"type": "photo", "file": "File:Archive.jpg"}, {
                    "type": "photo", "file": "File:Modern.jpg", "at_word": "Later", "keyword": {"text": "Today", "at_word": "today"}}],
        }]}
    ]}
    problems, checked = compile_topic.schema_check(topic)
    assert problems == []
    def get(title):
        image = tmp_path / (("a" if "Archive" in title else "b") * 64 + ".jpg")
        return image, commons.Credit(title, "Archive contributor", "CC0", "", "https://commons.wikimedia.org/wiki/" + title)

    with patch.object(commons, "get", side_effect=get):
        episode, _ = compile_topic.compile_topic(checked)
    second = next(scene for scene in episode["scenes"] if scene["id"] == "photos-picture-2")
    assert second["transition_in"] == "cut"  # plan 4: a light leak only on a jump in years
    assert second["keyword"]["start"] == compile_topic.word_time(second["narration"], "today")
