"""docs/plan-purulia-version-4.md: verdict stamps, documents that open on the sentence, and the version 3 review's
fixes (no horn from one word, no clip past a cut or played twice, subtitles and cuts between sentences, pauses)."""
from pathlib import Path

import pytest

import capture_page
import clips
import compile_topic
import explainer_cards
import remotion_render
import review_checks
import shot_pacing
import sound

VIDEO = "CeYXmXemPDY"


# --- Part 5.1: no sound from a single word in a documentary ----------------------------------------------------------

def test_a_documentary_takes_no_horn_or_drums_from_the_word_army():
    scene = {"narration": "Davy doesn't want the guns sent to any army.", "setting": {"id": "battlefield"}}
    assert {"war-drums", "horn"} <= set(sound.accent_options(scene))
    assert not {"war-drums", "horn", "conch"} & set(sound.accent_options(scene, documentary=True))
    calm = {"narration": "It sat on the runway for four hours.", "setting": {"id": "mountains"}}
    assert sound.accent_options(calm, documentary=True) == sound.accent_options(calm)


# --- Part 5.2: a clip never runs past a cut ------------------------------------------------------------------------

def test_a_cut_inside_an_excerpt_is_refused_but_its_edges_are_not(monkeypatch):
    assert clips.inner_cuts([0.04, 1.2, 2.96], 3.0) == [1.2]
    monkeypatch.setattr(clips, "probe", lambda path: (3.0, 72))
    monkeypatch.setattr(clips, "scene_cuts", lambda path: [0.05, 2.95])
    clips.check_one_shot("excerpt.mp4", 97.0)
    monkeypatch.setattr(clips, "scene_cuts", lambda path: [1.4])
    with pytest.raises(clips.ClipError, match=r"runs past a cut at 98\.4s"):
        clips.check_one_shot("excerpt.mp4", 97.0)


# --- Part 5.7 and part 3: no clip plays twice; the re-enactment trailer's budget ------------------------------------

@pytest.fixture
def youtube(monkeypatch):
    candidate = clips.youtube_candidate({"id": VIDEO, "title": "The Arms Drop trailer", "duration": 120,
                                         "channel": "Studio"})
    monkeypatch.setattr(clips, "youtube_metadata", lambda url: {"id": url[-11:]})
    monkeypatch.setattr(clips, "youtube_candidate", lambda row, **_: candidate)
    monkeypatch.setattr(clips, "prepare_youtube", lambda item, **kwargs: {"id": item.id, **kwargs})


def shows(*starts, duration=2.5, courtesy="The Arms Drop (2014), re-enactment"):
    return [({"id": f"b{i}", "clip": {}}, {"youtube": VIDEO, "start": start, "courtesy": courtesy}, duration)
            for i, start in enumerate(starts)]


def test_no_clip_plays_twice(youtube):
    compile_topic.prepare_youtube_scenes(shows(97, 99.5, 78))  # edges may touch
    with pytest.raises(ValueError, match="beat b0 already shows; no clip plays twice"):
        compile_topic.prepare_youtube_scenes(shows(97, 98))


def test_a_re_enactment_trailer_gives_25_seconds_in_pieces_of_3(youtube):
    compile_topic.prepare_youtube_scenes(shows(*range(10, 100, 9)))  # ten pieces of 2.5 s: 25 s
    with pytest.raises(ValueError, match="exceeds 25 seconds"):
        compile_topic.prepare_youtube_scenes(shows(*range(10, 110, 9)))
    with pytest.raises(ValueError, match="at most 3 seconds"):
        compile_topic.prepare_youtube_scenes(shows(10, duration=4))
    with pytest.raises(ValueError, match="exceeds 20 seconds"):
        compile_topic.prepare_youtube_scenes(shows(*range(10, 100, 9), courtesy="Studio"))
    # The trailer's real interview pieces share its 25 s and its 3 s pieces.
    mixed = shows(*range(10, 100, 9))
    mixed[-1][1]["courtesy"] = "The Arms Drop (2014)"
    compile_topic.prepare_youtube_scenes(mixed)
    real = shows(10, duration=4, courtesy="The Arms Drop (2014)") + shows(20)
    with pytest.raises(ValueError, match="at most 3 seconds"):
        compile_topic.prepare_youtube_scenes([real[0], (real[1][0] | {"id": "b9"}, *real[1][1:])])


# --- Part 5.6: subtitles and cuts between sentences ----------------------------------------------------------------

def timed(text):
    return [(i * 0.4, i * 0.4 + 0.35, word) for i, word in enumerate(text.split())]


def test_a_subtitle_page_never_joins_two_sentences():
    text = "Davy doesn't want the guns sent to any army. He points at a map."
    pages = [page["lines"][0] for page in remotion_render.word_captions(timed(text), text)]
    assert not any("army. He" in page for page in pages)
    assert any(page.endswith("army.") for page in pages)
    longer = "So India knew, and the guns hadn't even been loaded yet. Bleach waited."
    pages = [page["lines"][0] for page in remotion_render.word_captions(timed(longer), longer)]
    assert all(page.count(".") <= 1 and (page.endswith(".") or "." not in page) for page in pages)


def test_a_documentary_cut_lands_between_sentences_when_the_lengths_allow():
    text = "So the plane flew on toward the hills and the forest below. Nobody on the ground stopped it."
    spoken = [(at, word) for at, _, word in timed(text)]
    length = spoken[-1][0] + 0.5
    assert not all(spoken[cut - 1][1].endswith(".") for cut in shot_pacing.boundaries(spoken, length, count=2))
    cuts = shot_pacing.boundaries(spoken, length, count=2, sentences=True)
    assert all(spoken[cut - 1][1].endswith(".") for cut in cuts)


# --- Part 5.4, 5.5, 3 and 4: the review checks ---------------------------------------------------------------------

def topic(beats, chapters=None):
    chapters = chapters or [{"id": "one", "role": "chapter", "beats": beats}]
    return {"chapters": chapters}


def photo(caption, **extra):
    return {"type": "photo", "file": "File:X.jpg", "caption": caption, **extra}


def test_pauses_last_at_most_1_5_s_on_6_lines():
    beats = [{"id": f"b{i}", "say": "A line.", "show": photo("Peter Bleach"), "think": 1.0} for i in range(7)]
    beats[0]["think"] = 1.6
    notes = review_checks.pause_checks(topic(beats))
    assert any("b0 pauses 1.6 s" in note for note in notes)
    assert any("7 lines pause" in note for note in notes)
    assert review_checks.pause_checks(topic(beats[1:6])) == []


def test_a_chapter_with_two_site_photos_is_noted():
    beats = [{"id": "a", "say": "x", "show": photo("Police headquarters in Calcutta")},
             {"id": "b", "say": "x", "show": photo("The village of Jhalda from the hills")},
             {"id": "c", "say": "x", "show": photo("Kim Davy at a press conference")}]
    notes = review_checks.picture_checks(topic(beats))
    assert len(notes) == 1 and "a, b" in notes[0]
    assert review_checks.picture_checks(topic(beats[1:])) == []


def test_graphics_vary_and_fill_the_frame():
    compare = {"type": "compare", "left": {"title": "Bleach"}, "right": {"title": "Davy"},
               "rows": [{"left": "Life sentence", "right": "Home in Denmark"}]}
    beats = [{"id": f"b{i}", "say": "x", "show": compare} for i in range(4)]
    notes = review_checks.graphic_checks(topic(beats))
    assert any("4 compare graphics" in note for note in notes)
    assert any("a comparison with one fact" in note for note in notes)
    maps = [{"id": f"m{i}", "say": "x", "show": {"type": "map", "regions": ["India"]}} for i in range(5)]
    assert review_checks.graphic_checks(topic(maps)) == []


def test_the_host_needs_rhubarb_for_lip_sync():
    beats = [{"id": "h", "say": "x", "show": {"type": "host"}}]
    assert "Rhubarb is not installed" in review_checks.lip_sync_checks(topic(beats), lambda: None)[0]
    assert review_checks.lip_sync_checks(topic(beats), lambda: "/usr/bin/rhubarb") == []
    assert review_checks.lip_sync_checks(topic([{"id": "p", "say": "x", "show": photo("x")}]), lambda: None) == []


# --- Part 1: verdict stamps ----------------------------------------------------------------------------------------

def verdict(text, word, colour="red"):
    return {"type": "stamp", "style": "verdict", "text": text, "colour": colour, "at_word": word}


def test_verdicts_say_what_the_line_says_and_stay_eight_or_fewer():
    beats = [{"id": "warned", "say": "The police deny it.", "over": [verdict("Denied", "deny")]},
             {"id": "late", "say": "It reached them after the arms drop.", "over": [verdict("Too late", "after")]}]
    problems, notes = review_checks.verdict_checks(topic(beats))
    assert problems == [] and len(notes) == 1 and "late stamps 'Too late'" in notes[0]
    many = [{"id": f"b{i}", "say": "They refused.", "over": [verdict("Refused", "refused")]} for i in range(9)]
    assert "9 verdict stamps" in review_checks.verdict_checks(topic(many))[0][0]


def test_a_verdict_compiles_onto_its_shot_and_stays_inside_it():
    kind, spec, at = compile_topic.overlay(verdict("Pardoned", "pardoned", "green"))
    assert kind == "verdict" and spec == {"text": "Pardoned", "colour": "green", "duration": 2.5, "at_word": "pardoned"}
    scenes = [{"id": "freed", "narration": "The Latvians were pardoned in 2000.", "duration": 2.4,
               "photo": {"focus": "right"}}]
    compile_topic.place_overlays(scenes, {"freed": ["freed"]}, {"freed": [(kind, spec, at)]})
    placed = scenes[0]["verdicts"][0]
    assert placed["place"] == "top-left"  # the subject is on the right
    assert placed["start"] + placed["duration"] <= 2.4 - 0.05 + 1e-9
    assert placed["duration"] >= compile_topic.VERDICT_MIN
    assert "stamp" not in scenes[0]


def test_a_verdict_lands_with_a_rubber_stamp():
    scene = {"id": "warned", "photo": {}, "verdicts": [{"text": "Denied", "colour": "red", "start": 1.0,
                                                        "duration": 2.5}]}
    assert (round(1.0 + sound.VERDICT_LAND, 3), "rubber-stamp", sound.HAND) in sound.doc_candidates(scene)


def test_a_late_verdict_moves_earlier_rather_than_leave_its_shot():
    spec = compile_topic.fit_verdict({"start": 2.0, "duration": 2.5}, 3.0)
    assert spec == {"start": 1.45, "duration": 1.5}


# --- Part 2: the masthead strip ------------------------------------------------------------------------------------

def test_the_masthead_is_a_web_pages_top_or_a_documents_first_lines():
    words = [("COURT", [(100, 300, 200, 30)]), ("Holck", [(100, 600, 120, 24)])]
    box = (0, 0, 1000, 1400)
    assert capture_page.masthead_box(words, box, web=True) == [0.0, 0.0, 1.0, round(100 / 1400, 5)]
    document = capture_page.masthead_box(words, box, web=False)
    assert 0.18 < document[1] < 300 / 1400 and document[3] == round(100 / 1400, 5)


def test_every_verdict_keeps_its_stamp_sound(monkeypatch):
    monkeypatch.setattr(sound, "doc_playable", lambda name: True)
    scenes = [{"id": f"s{i}", "sound_off": True, "verdicts": [{"text": "Denied", "start": 1.0}]} for i in range(3)]
    cues, dropped = sound.doc_sequence(scenes, [30.0] * 3)
    assert [len(cue) for cue in cues] == [1, 1, 1] and dropped == []


def test_the_page_hold_matches_the_animator():
    """The two were once 1.5 and 2.0 s: the animator refused the page and the render put six blank seconds in."""
    check = (Path(__file__).parents[1] / "animator/src/spec/check.ts").read_text()
    assert f"const REAL_PAGE_HOLD = {explainer_cards.REAL_PAGE_HOLD};" in check
