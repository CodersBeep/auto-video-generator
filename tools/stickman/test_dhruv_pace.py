"""Documentary cuts, host graphics and their narration cues."""

import json
from pathlib import Path

import pytest

import commons
import compile_topic
import quality_gate
import remotion_render
import shot_pacing


PREVIEW = Path(__file__).with_name("topics") / "preview-dhruv-pace.json"


def picture(id, duration, group=None, **fields):
    return {"id": id, "duration": duration, "sequence": {"group": group or id}, **fields}


def documentary(*scenes):
    return {"format": "documentary", "scenes": list(scenes)}


@pytest.mark.parametrize("duration, warn, fail", [(2.6, False, False), (2.8, True, False),
                                                (3.8, True, False), (3.9, False, True)])
def test_non_host_average_warns_then_fails(duration, warn, fail):
    episode = documentary(picture("host", 5, host={"framing": "medium"}),
                          picture("wave", duration, wave={"label": "Radio"}),
                          picture("end", 5, card={"title": "End"}))
    summary, warnings, problems = quality_gate.documentary_pace(episode)
    assert summary["non_host_count"] == 1
    assert summary["non_host_average_seconds"] == duration
    assert bool(warnings) == warn
    assert bool(problems) == fail


def test_an_animated_explanation_is_left_out_of_the_average():
    episode = documentary(picture("wave", 2.5, wave={"label": "Radio"}),
                          picture("explain", 9, explain={"subject": "air-drop", "steps": [{"step": "plan", "start": 1}]}))
    summary, _, _ = quality_gate.documentary_pace(episode)
    assert summary["non_host_average_seconds"] == 2.5


def test_only_pages_and_quotes_with_late_reveals_exceed_the_single_shot_limit():
    # Graphics (charts, processes, maps, timelines, compares) hold up to 7 s on their own
    # (docs/plan-topic-json-fewer-rounds.md fix 7), so only past that does a chart need a late reveal. Pages and
    # quotes hold up to 5.5 s on their own.
    series = [{"start": 0.5}, {"start": 4.2}]
    episode = documentary(picture("chart", 5.5, chart={"series": series}),
                          picture("page", 6.5, page={"highlights": [{"start": 1}, {"start": 5.7}]}),
                          picture("quote", 6.5, quote={"text": "Here is the reading at the end", "read": True,
                                                      "start": 0.5, "reveal": 5.6}),
                          picture("settled-chart", 7.5, chart={"series": [{"start": 1}, {"start": 2}]}),
                          picture("process", 5.5, process={"steps": series}),
                          picture("long-process", 7.5, process={"steps": series}))
    summary, _, problems = quality_gate.documentary_pace(episode)
    assert summary["timed_reveal_exceptions"] == ["page", "quote"]
    assert summary["long_shots"] == ["settled-chart", "long-process"]
    assert summary["non_host_count"] == 4  # articles, documents and quotes are read, so they are not averaged
    assert any("graphics hold at most 7 s" in problem for problem in problems)


def test_documentary_title_warnings_check_chapter_count_and_runtime_independently():
    chapter = picture("chapter-intro", 4, card={"title": "Introduction", "chapter": True})
    host = picture("host", 75, host={"framing": "medium"})
    host.pop("sequence")
    title = picture("title", 2.5, kinetic_title={"text": "One"})
    second = picture("title-two", 2.5, kinetic_title={"text": "Two"})
    episode = documentary(chapter, host, title, second)
    _, warnings, problems = quality_gate.documentary_pace(episode)
    assert any('chapter "Introduction" has 2 full-screen title cards' in warning for warning in warnings)
    assert any("of runtime" in warning for warning in warnings)
    assert problems == []

    second_chapter = picture("chapter-body", 4, card={"title": "Body", "chapter": True})
    _, warnings, _ = quality_gate.documentary_pace(documentary(chapter, host, title, second_chapter, second))
    assert len(warnings) == 1 and "of runtime" in warnings[0]

    _, warnings, _ = quality_gate.documentary_pace(documentary(chapter, {**host, "duration": 91}, title, second))
    assert len(warnings) == 1 and 'chapter "Introduction"' in warnings[0]


def test_first_marked_photo_in_a_beat_breaks_a_run_of_clips():
    clip = {"media_seconds": 3}
    episode = documentary(picture("a", 3, clip=clip), picture("b", 3, clip=clip),
                          picture("photo", 2, group="new", picture_slot=True, photo={"src": "archive.jpg"}),
                          picture("c", 3, group="new", clip=clip))
    assert quality_gate.general_problems(episode) == []


@pytest.mark.parametrize("field", ["marks", "keyword", "chip", "split", "page"])
def test_photo_decorations_are_detected_by_field_presence(field):
    assert quality_gate.bare_photo({"photo": {"src": "a"}})
    assert not quality_gate.bare_photo({"photo": {"src": "a"}, field: {}})
    assert not quality_gate.bare_photo({"photo": {"src": "a", field: []}})


def test_bare_photo_runs_share_and_long_beat_mix_only_apply_to_documentaries():
    shots = [picture("a", 3.2, "photos", photo={"src": "a"}),
             picture("b", 3.2, "photos", photo={"src": "b"}),
             picture("host", 4.0, "mixed", host={"framing": "close"}),
             picture("wave", 2.2, "mixed", wave={"label": "Radio"})]
    episode = documentary(*shots)
    summary, _, problems = quality_gate.documentary_pace(episode)
    assert summary["consecutive_bare_photos"] == [["a", "b"]]
    assert summary["unmixed_beats"] == ["photos"]
    assert summary["bare_photo_share"] > 0.25
    assert len(problems) == 3
    assert quality_gate.gate(episode) == problems
    assert quality_gate.gate({**episode, "tradition": "Indian"}) == []
    assert quality_gate.gate({**episode, "format": "story"}) == []


def test_documentary_authored_cuts_give_short_inserts_and_keep_the_rest_of_the_line_on_the_host():
    say = "Radio carried voices through space while the crew were on their way down to the surface of the Moon."
    beat = {"id": "radio", "say": say, "shows": [{"type": "wave"}, {"type": "host"}]}
    seconds = compile_topic.speech_seconds(say)
    first, second = shot_pacing.authored_parts(beat, seconds, documentary=True)
    assert 1.8 <= first[1] <= 2.2
    assert f"{first[0]} {second[0]}" == say
    assert second[1] > first[1]
    assert shot_pacing.authored_parts(beat, seconds)[0][1] > 3.5


@pytest.mark.parametrize("search", [False, True])
def test_preview_compiles_the_host_extras_and_stages_the_portrait(monkeypatch, tmp_path, search):
    raw = json.loads(PREVIEW.read_text())
    name = "a" * 64 + ".jpg"
    path = tmp_path / name
    path.write_bytes(b"portrait")
    url = "https://commons.wikimedia.org/wiki/File:Neil_Armstrong_official.jpg"
    credit = commons.Credit("File:Neil Armstrong official.jpg", "NASA", "Public domain", "", url)
    monkeypatch.setattr(commons, "get", lambda file: (path, credit))
    monkeypatch.setattr(commons, "CACHE", tmp_path)
    if search:
        beside = raw["chapters"][0]["beats"][0]["show"]["beside"]
        beside.pop("file")
        beside["search"] = "Neil Armstrong official portrait"
        photo = {"src": f"images/commons/{name}", **vars(credit)}
        monkeypatch.setattr(compile_topic.PhotoFinder, "pick", lambda self, query: (photo, {url}, ("hash", None)))
    problems, topic = compile_topic.schema_check(raw)
    assert not problems
    episode, _ = compile_topic.compile_topic(topic)
    assert quality_gate.gate(episode) == []
    assert compile_topic.drawing_problems(episode) == []
    host = next(scene for scene in episode["scenes"] if scene.get("stamp"))
    assert host["stamp"]["style"] == "chip"
    beside = host["host"]["beside"]
    assert beside["start"] == compile_topic.word_time(host["narration"], "Armstrong")
    host["words"] = [(0.75, 0.9, "July"), (2.5, 3.0, "Armstrong")]
    remotion_render.fit_overlays([host], title=True)
    assert host["stamp"]["start"] == 0.65
    assert beside["start"] == 2.5
    assert host["stamp"]["start"] + host["stamp"]["duration"] <= host["duration"]
    commons.stage_images(episode, tmp_path / "episode")
    assert (tmp_path / "episode" / beside["photo"]["src"]).read_bytes() == b"portrait"
    assert f"NASA — Public domain — {url}" in compile_topic.youtube_copy(topic, episode)["description"]
