"""A captured real page in a topic: compile, timing, gate and staging (docs/plan-purulia-version-3.md part 2)."""
import json
import shutil
from pathlib import Path

import pytest

import capture_page
import commons
import compile_topic
import explainer_cards
import quality_gate
import shot_pacing
import topic_timing
from test_capture_page import HAS_POPPLER, write_pdf

pytestmark = pytest.mark.skipif(not HAS_POPPLER, reason="poppler is not installed")

LINES = ["IN THE COURT OF THE CITY SESSIONS JUDGE, CALCUTTA", "Judgment", "",
         "On such evidence so adduced before this Court it will be too much",
         "to hold that all the members were involved in the commission of the offence."]


def topic(capture=True):
    show = {"type": "page", "style": "scan", "source": "Calcutta trial court | Judgment",
            "text": "it will be too much to hold that all the members were involved",
            "highlight": "too much to hold", "image": "captures/judge.png"}
    if capture:
        show["capture"] = {"from": "judgment.pdf", "page": 1}
    return {"version": 2, "meta": {"id": "real-page", "title": "Real Page", "series": "History Stories",
                                   "publish_at": "2099-01-01T00:00:00+05:30",
                                   "youtube": {"title": "Real Page", "description": "A test.\n\nSource\nhttps://example.com"}},
            "chapters": [{"id": "court", "role": "chapter", "title": "The Court", "beats": [
                {"id": "judge", "say": "The judge was careful. It was too much to hold, he wrote, that all were guilty.",
                 "show": show}]}]}


@pytest.fixture
def folder(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    write_pdf(tmp_path / "judgment.pdf", LINES)
    monkeypatch.setattr(compile_topic, "PAGE_CACHE", tmp_path / "cache" / "pages")
    monkeypatch.setattr(commons.repo_paths, "CACHE_ROOT", tmp_path / "cache")
    return tmp_path


def compiled(folder, data):
    problems, parsed = compile_topic.schema_check(data)
    assert problems == []
    return compile_topic.compile_topic(parsed, folder=folder)


def test_a_captured_page_compiles_to_a_real_page_held_five_to_six_seconds(folder):
    data = topic()
    (folder / "topic.json").write_text(json.dumps(data))
    assert capture_page.capture_topic(folder / "topic.json", log=lambda _: None) == 0
    episode, notes = compiled(folder, data)
    scene = next(scene for scene in episode["scenes"] if scene.get("page"))
    real = scene["page"]["real"]
    assert real["src"].startswith("images/pages/") and len(real["words"]) == 4
    assert (folder / "cache" / "pages" / Path(real["src"]).name).is_file()
    assert scene["page"]["start"] >= 0
    assert shot_pacing.REAL_PAGE_MIN <= scene["duration"]
    assert explainer_cards.card_seconds(scene) >= scene["page"]["start"] + explainer_cards.REAL_PAGE_HOLD
    assert not [note for note in notes if "typed page" in note]
    commons.stage_images(episode, folder / "episode", source=folder)
    assert (folder / "episode" / real["src"]).is_file()


def test_a_page_not_yet_captured_falls_back_to_the_typed_page_with_a_note(folder):
    episode, notes = compiled(folder, topic())
    scene = next(scene for scene in episode["scenes"] if scene.get("page"))
    assert "real" not in scene["page"] and scene["page"]["lines"]
    assert any("has not been captured yet" in note for note in notes)


def test_a_documentary_typed_page_gets_a_note(folder):
    data = topic()
    show = data["chapters"][0]["beats"][0]["show"]
    del show["image"], show["capture"]
    _, notes = compiled(folder, data)
    assert any("shows a typed page" in note for note in notes)


def test_real_page_limits_and_gate():
    show = {"type": "page", "image": "captures/x.png"}
    assert shot_pacing.show_kind(show) == "real_page"
    # docs/plan-purulia-version-4.md part 2: the page opens at reading size, so it holds 5 to 6 s with no lead
    assert shot_pacing.shot_limit("real_page") == shot_pacing.REAL_PAGE_MAX == 6.0
    assert topic_timing.graphic_seconds(show, "", 4.0) == shot_pacing.REAL_PAGE_MIN == 5.0
    page = {"start": 0.4, "real": {"src": "images/pages/" + "a" * 64 + ".png"}}
    short = {"id": "p", "duration": 4.0, "page": page}
    problems, warnings = quality_gate.real_page_problems(short)
    assert any("at least 5 s" in problem for problem in problems)
    assert warnings == []
    assert quality_gate.real_page_problems({"id": "p", "duration": 5.5, "page": page}) == ([], [])


def test_an_extra_mark_is_captured_and_drawn_on_the_real_page(folder):
    # docs/plan-effects-and-script.md's extra marks carry over to the real page (plan-purulia-version-3.md part 2)
    data = topic()
    show = data["chapters"][0]["beats"][0]["show"]
    show["marks"] = [{"text": "all the members", "kind": "underline"}]
    assert capture_page.page_quotes(show) == ["too much to hold", "all the members"]
    (folder / "topic.json").write_text(json.dumps(data))
    assert capture_page.capture_topic(folder / "topic.json", log=lambda _: None) == 0
    episode, notes = compiled(folder, data)
    page = next(scene for scene in episode["scenes"] if scene.get("page"))["page"]
    assert page["marks"][0]["text"] == "all the members"
    assert [mark["text"] for mark in page["real"]["marks"]] == ["all the members"]
    assert len(page["real"]["marks"][0]["words"]) == 3
    assert not [note for note in notes if "left off the real page" in note]
