"""Check page compilation, media staging, attribution and narration timing."""
import json
from pathlib import Path

import clips
import commons
import compile_topic
import explainer_cards
import facts
import page_card

PREVIEW = Path(__file__).parent / "topics" / "preview-dhruv-pages.json"


def test_preview_pages_compile_with_credits_and_stage_both_photo_inputs(monkeypatch, tmp_path):
    topic = json.loads(PREVIEW.read_text())
    book = topic["chapters"][0]["beats"][0]["show"]
    book["url"] = "https://example.com/field-notebook"
    book["text"] = book["text"].replace("The survey began", "In 1888, the survey began")
    background = topic["chapters"][1]["beats"][1]["show"]
    background["over_photo"] = {"search": "test background"}
    jpg = tmp_path / ("a" * 64 + ".jpg")
    jpg.write_bytes(b"test JPEG")
    credit = commons.Credit(book["photo"]["file"], "Photographer", "CC BY 4.0", "", "https://example.com/inset")
    search = {"src": f"images/commons/{jpg.name}", "title": "Site photo", "author": "Archive", "licence": "public domain",
              "licence_url": "", "file_url": "https://example.com/background"}
    monkeypatch.setattr(commons, "CACHE", tmp_path)
    monkeypatch.setattr(commons, "get", lambda title: (jpg, credit))
    monkeypatch.setattr(compile_topic.PhotoFinder, "pick", lambda self, query: (search, {"background"}, (None, None)))

    problems, parsed = compile_topic.schema_check(topic)
    assert problems == []
    assert facts.topic_problems(parsed) == ([], [])
    episode, _ = compile_topic.compile_topic(parsed)
    assert compile_topic.drawing_problems(episode) == []
    pages = {scene["id"]: scene["page"] for scene in episode["scenes"] if "page" in scene}
    # Pages show a short passage in large type: a long source text is cut to the sentences around the highlight.
    assert "".join(pages["book-page"]["lines"]) == page_card.excerpt(book["text"], book["highlight"])
    assert book["highlight"] in "".join(pages["book-page"]["lines"])
    for scene_id, page in pages.items():
        lengths = [len(row.rstrip()) for row in page["lines"]]
        first_full = 3 if scene_id == "book-page" else 0
        assert all(page_card.LINE_WIDTH * 0.6 <= length <= page_card.LINE_WIDTH for length in lengths[first_full:-1])
        assert all(length <= page_card.INSET_WIDTH for length in lengths[:first_full])
    assert pages["book-page"]["photo"]["title"] == credit.title
    assert round(pages["book-page"]["start"], 2) == compile_topic.word_time(
        topic["chapters"][0]["beats"][0]["say"], "rainwater")
    assert pages["book-page"]["word_times"]
    assert pages["article-redaction"]["mark"] == "redact"
    assert "word_times" not in pages["article-redaction"]
    assert pages["photo-card"]["over_photo"] == search
    commons.stage_images(episode, tmp_path / "staged")
    assert (tmp_path / "staged" / search["src"]).read_bytes() == jpg.read_bytes()
    description = compile_topic.youtube_copy(parsed, episode)["description"]
    assert "COURTESY: Field Notebook — Preview Edition — https://example.com/field-notebook" in description
    assert "COURTESY: Archive Bulletin — Preview Edition" in description
    assert credit.file_url in description and search["file_url"] in description


def test_book_wrap_uses_discretionary_hyphens_and_keeps_source_offsets():
    text = "The notes cite an early archaeolo\u00adgical observation."
    book = page_card.lines(text, style="book")
    article = page_card.lines(text, style="article")
    assert book[0].endswith("\u00ad")
    assert article[0].endswith("early ")
    assert "".join(book) == "".join(article) == text


def test_long_excerpt_retains_the_highlight_and_neighboring_sentences():
    text = ("Unrelated background. " * 16 + "This sentence comes before. "
            "The exact marked phrase belongs in this sentence. Its neighbor adds context. "
            + "More unrelated background. " * 16)
    assert page_card.excerpt(text, "exact marked phrase") == (
        "… This sentence comes before. The exact marked phrase belongs in this sentence. Its neighbor adds context. …")


def test_long_sentence_preserves_a_highlight_at_word_boundaries():
    text = "first " * 80 + "exact marked phrase" + " final" * 80
    excerpt = page_card.excerpt(text, "exact marked phrase")
    assert len(excerpt) <= page_card.EXCERPT_MAX
    assert excerpt.startswith("… first ") and excerpt.endswith(" final …")
    assert "exact marked phrase" in excerpt


def test_page_background_clip_uses_the_clip_resolver_and_staging(monkeypatch, tmp_path):
    topic = json.loads(PREVIEW.read_text())
    topic["chapters"][0]["beats"][0]["show"].pop("photo")
    background = topic["chapters"][1]["beats"][1]["show"]
    background.pop("over_photo")
    background["over_clip"] = {"ia": "archival-test", "start": 12}
    clip = {"src": f"clips/prepared/{'b' * 64}.mp4", "media_seconds": 8, "title": "Test archive",
            "author": "Test source", "licence": "public domain", "licence_url": "",
            "file_url": "https://example.com/film", "source": "Internet Archive"}
    monkeypatch.setattr(clips, "named", lambda kind, value: (kind, value))

    def prepare(candidate, *, start):
        assert (candidate, start) == (("ia", "archival-test"), 12)
        return clip

    monkeypatch.setattr(clips, "prepare", prepare)
    monkeypatch.setattr(clips, "CACHE", tmp_path)
    (tmp_path / Path(clip["src"]).name).write_bytes(b"test MP4")

    problems, parsed = compile_topic.schema_check(topic)
    assert problems == []
    episode, _ = compile_topic.compile_topic(parsed)
    assert compile_topic.drawing_problems(episode) == []
    page = next(scene["page"] for scene in episode["scenes"] if scene["id"] == "photo-card")
    assert page["over_clip"] == clip
    clips.stage(episode, tmp_path / "staged")
    assert (tmp_path / "staged" / clip["src"]).read_bytes() == b"test MP4"
    assert clip["file_url"] in compile_topic.youtube_copy(parsed, episode)["description"]


def test_aligned_phrase_uses_word_intervals_and_holds_for_reading():
    page = {"lines": ["A day ", "of rain arrived."], "highlight": "day of rain", "at_word": "day", "start": 0}
    assert page_card.sweep_seconds(page) == 2.4
    scene = {"id": "sample", "page": page, "duration": 2, "words": [
        (1.3, 1.6, "day"), (1.8, 1.9, "of"), (1.95, 2.4, "rain,"),
    ]}
    assert explainer_cards.fit(scene)
    assert page["start"] == 1.3
    assert page["word_times"] == [[0, 0.3], [0.5, 0.6], [0.65, 1.1]]
    assert scene["duration"] == 3.6
