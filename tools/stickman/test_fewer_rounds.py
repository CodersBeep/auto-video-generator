"""docs/plan-topic-json-fewer-rounds.md: cues placed for the writer, one quick check that lists every problem, a
per-beat timing table, the traps that cost rounds, and graphics with room to play."""

import copy
import json
from pathlib import Path
from types import SimpleNamespace

import pytest

import clips
import commons
import compile_topic
import episode_job
import facts
import maps
import pace_calibration
import quality_gate
import shot_pacing
import topic_timing
from shot_pacing import CHIP_WORDS, MIN_SHOT, CueError

TOPICS = Path(__file__).with_name("topics")
IC_814 = TOPICS / "ic-814-kandahar.json"


def seconds(say, hold=0.4):
    return compile_topic.speech_seconds(say) + hold


def ic_814():
    return json.loads(IC_814.read_text(encoding="utf-8"))


def beat_of(topic, beat_id):
    return next(beat for chapter in topic["chapters"] for beat in chapter["beats"] if beat["id"] == beat_id)


# --- 1. Cues placed automatically -----------------------------------------------------------------------------------

def test_cues_left_out_are_placed_with_every_shot_inside_its_limits():
    say = "The Taliban drove all eight men to the border, and then they simply let them go free into Pakistan that night."
    beat = {"id": "border", "say": say, "shows": [{"type": "host"}, {"type": "clip"}, {"type": "clip"}, {"type": "clip"}]}
    parts, cues, notes = shot_pacing.place_cues(beat, seconds(say), documentary=True)
    assert " ".join(text for text, _ in parts) == say
    assert len(cues) == 3 and notes == []
    assert all(MIN_SHOT - 0.005 <= length <= 4.5 for _, length in parts[1:])


def test_a_written_cue_is_kept_and_the_others_are_placed_around_it():
    say = "The Taliban drove all eight men to the border, and then they simply let them go free into Pakistan that night."
    shows = [{"type": "host"}, {"type": "clip", "at_word": "border,"}, {"type": "clip"}]
    parts, cues, _ = shot_pacing.place_cues({"id": "border", "say": say, "shows": shows}, seconds(say), documentary=True)
    assert cues[0] == "border,"
    assert parts[1][0].startswith("border,")


def test_too_few_shows_for_the_line_says_how_many_it_needs():
    say = "The Taliban drove all eight men to the border, and then they simply let them go free into Pakistan that night."
    beat = {"id": "border", "say": say, "shows": [{"type": "clip"}, {"type": "clip"}]}
    with pytest.raises(CueError, match="needs 3 to"):
        shot_pacing.place_cues(beat, seconds(say), documentary=True)


def test_graphics_numbers_and_the_host_get_their_own_limits():
    assert shot_pacing.shot_limit("clip") == shot_pacing.shot_limit("photo") == 4.5
    assert all(shot_pacing.shot_limit(kind) == 7.0 for kind in ("map", "timeline", "compare", "process", "chart"))
    assert shot_pacing.shot_limit("number") == 5.5
    assert shot_pacing.shot_limit("host") == 8.0
    assert shot_pacing.shot_limit("clip", documentary=False) == float("inf")


def test_a_date_chip_keeps_seven_spoken_words_before_the_next_cut():
    say = "On 24 December 1999 a plane left Kathmandu for Delhi with 190 people on board that night."
    beat = {"id": "chip", "say": say, "over": [{"type": "stamp", "style": "chip", "at_word": "On"}],
            "shows": [{"type": "host"}, {"type": "clip"}]}
    parts, _, _ = shot_pacing.place_cues(beat, seconds(say), documentary=True)
    assert len(parts[0][0].split()) >= CHIP_WORDS


def test_a_written_cut_too_early_for_the_chip_is_kept_with_a_note():
    say = "On 24 December 1999 a plane left Kathmandu for Delhi."
    beat = {"id": "chip", "say": say, "over": [{"type": "stamp", "style": "chip", "at_word": "On"}],
            "shows": [{"type": "host"}, {"type": "clip", "at_word": "plane"}]}
    parts, cues, notes = shot_pacing.place_cues(beat, seconds(say), documentary=True)
    assert cues == ["plane"]
    assert notes and "date chip" in notes[0] and "Kathmandu" in notes[0]


# --- 2 and 3. check --quick and the timing table --------------------------------------------------------------------

@pytest.fixture
def offline(monkeypatch):
    def no_lookup(subject):
        raise AssertionError(f"{subject}: the quick check reached Wikidata")

    monkeypatch.setattr(facts, "wikidata_index", lambda subject: [])
    monkeypatch.setattr(clips, "youtube_metadata", no_lookup)
    monkeypatch.setattr(commons, "get", no_lookup)


def drop_graphics(beat):
    """Swap a beat's graphics (silhouette name cards included) for the host."""
    if "shows" in beat:
        beat["shows"] = [show for show in beat["shows"] if not topic_timing.is_graphic(show)] or [{"type": "host"}]
        beat["shows"][0].pop("at_word", None)
    elif topic_timing.is_graphic(beat.get("show", {"type": "host"})):
        beat["show"] = {"type": "host"}


def test_quick_check_lists_problems_from_every_stage_at_once(offline):
    topic = ic_814()
    beat_of(topic, "jaish")["colour"] = "red"                                # schema
    beat_of(topic, "jaish")["say"] = "In 2000, Masood Azhar started his own group with 4321 men."  # facts
    families = beat_of(topic, "families")                                    # timing: one clip for 7 s
    families["shows"] = families["shows"][:1]
    final = next(chapter for chapter in topic["chapters"] if chapter["id"] == "final-blow")
    for beat in final["beats"]:                                              # graphics: a chapter with none
        drop_graphics(beat)
    report = episode_job.topic_report(topic, quick=True, graphics=True)
    problems = "\n".join(report["problems"])
    assert "colour" in problems
    assert "4321" in problems
    assert "beat families" in problems and "it has 1" in problems
    assert 'chapter "Ten Hours" has no graphic' in problems
    assert any(line.startswith("families ") and "*" in line for line in report["timing"])


def test_quick_check_on_ic_814_passes_with_a_table_for_every_beat(offline):
    report = episode_job.topic_report(ic_814(), quick=True)
    assert report["problems"] == []
    beats = [beat for chapter in ic_814()["chapters"] if chapter.get("role") != "end"
             for beat in chapter["beats"] if beat.get("show") or beat.get("shows")]
    assert len(report["timing"]) == len(beats)
    still = next(line for line in report["timing"] if line.startswith("still-paying"))
    assert "timeline" in still and "*" not in still


def test_the_timing_table_marks_a_shot_past_its_limit():
    say = "Everything that happened next took place over the course of one very long and very cold winter night in town."
    topic = {"chapters": [{"id": "c", "role": "chapter", "beats": [
        {"id": "night", "say": say, "shows": [{"type": "clip", "youtube": "x"}, {"type": "host", "at_word": "town."}]}]}]}
    problems, _, table = topic_timing.timing_report(topic)
    assert table[0].startswith("night") and "clip" in table[0] and "*" in table[0]
    assert problems


def test_check_cli_prints_the_timing_table(offline, capsys):
    # Wave 3 (A1, A2, D1) made the mix of pictures a check: IC-814 was written before it, so the mix is all it reports.
    compile_topic.main(["check", "--quick", str(IC_814)])
    answer = json.loads(capsys.readouterr().out)
    assert answer["problems"] == topic_timing.mix_problems(ic_814())[0] and answer["timing"]


# --- 4. Traps -------------------------------------------------------------------------------------------------------

@pytest.mark.parametrize("line, counted", [
    ("one plane landed", []),
    ("one of them stayed", []),
    ("the fifth man", []),
    ("for the second time", []),
    ("176 passengers, one pilot", ["176"]),
    ("one hour later", ["one hour"]),
    ("the first 3 days", ["3 days"]),
    ("a third of the passengers", ["third"]),
    ("one in five people", ["one", "five"]),
    ("one million people", ["one million"]),
])
def test_one_as_an_article_and_ordinals_are_not_figures_unless_a_unit_follows(line, counted):
    assert [occurrence.text for occurrence in facts.number_occurrences(line)] == counted


def test_a_one_item_shows_list_is_accepted():
    topic = ic_814()
    beat_of(topic, "jaish")["shows"] = [beat_of(topic, "jaish").pop("show")]
    problems, _ = compile_topic.schema_check(topic)
    assert problems == []


def test_a_full_frame_number_may_hold_five_and_a_half_seconds():
    scene = {"id": "n", "narration": "x", "duration": 5.4, "number": {"layout": "full", "value": "190"}}
    assert quality_gate.full_frame_kind(scene) == "number"
    assert shot_pacing.shot_limit(quality_gate.full_frame_kind(scene)) == 5.5


def test_a_clip_start_too_near_the_end_moves_back_with_a_note():
    video = SimpleNamespace(id="FpiH7mc0iYE", duration=60.0)
    assert clips.fit_start(video, 57.5, 3.0) == (57.0, clips.fit_start(video, 57.5, 3.0)[1])
    assert "to end with the video" in clips.fit_start(video, 57.5, 3.0)[1]
    assert clips.fit_start(video, 10.0, 3.0) == (10.0, None)
    assert clips.fit_start(video, 59.0, 3.0) == (59.0, None)  # 1 s left: too late to be meant


def test_a_gfdl_photo_names_the_fallback():
    page = {"title": "File:IC814.jpg", "imageinfo": [{"extmetadata": {"LicenseShortName": {"value": "GFDL 1.2"}}}]}
    with pytest.raises(commons.CommonsError, match="AP footage .* CC BY or CC BY-SA photo"):
        commons._candidate(page)


# --- 5. The real voice's pace ---------------------------------------------------------------------------------------

def test_pace_calibration_can_measure_one_topic_s_takes():
    topic = {"chapters": [{"beats": [{"say": "India got its hostages back. And we're still paying for them."}]}]}
    ours = [[0.0, 0.2, "India"], [0.3, 0.5, "got"], [0.6, 0.7, "its"], [0.8, 1.0, "hostages"], [1.1, 1.3, "back."]]
    other = [[0.0, 0.2, "Some"], [0.3, 0.5, "other"], [0.6, 0.7, "episode"], [0.8, 1.0, "entirely"], [1.1, 1.3, "here."]]
    assert pace_calibration.topic_takes(topic, [ours, other]) == [ours]


# --- 7. Graphics ----------------------------------------------------------------------------------------------------

def test_a_map_without_zoom_from_opens_on_its_view():
    camera = maps.build({"view": "country:India"})["camera"]
    assert "from" not in camera and camera["duration"] == 0
    assert "from" in maps.build({"view": "country:India", "zoom_from": "world"})["camera"]


def test_a_documentary_needs_three_graphics_and_one_in_every_chapter():
    topic = ic_814()
    assert topic_timing.graphics_problems(topic)[0] == topic_timing.mix_problems(topic)[0]
    for chapter in topic["chapters"]:
        for beat in chapter["beats"]:
            drop_graphics(beat)
    problems, _ = topic_timing.graphics_problems(topic)
    assert any("the video has 0 graphics" in problem for problem in problems)
    assert sum("has no graphic" in problem for problem in problems) == 4


def test_a_silhouette_name_card_counts_as_a_graphic_but_a_drawn_one_does_not():
    assert topic_timing.is_graphic({"type": "person", "name": "Masood Azhar", "pose": "profile"})
    assert not topic_timing.is_graphic({"type": "person", "name": "Ravi", "cast": "ravi"})
    assert not topic_timing.is_graphic({"type": "clip"})


@pytest.mark.parametrize("say, graphic", [
    ("In 1999 he was freed, and in 2000 he started Jaish.", "a timeline"),
    ("The plane flew from Kathmandu to Delhi, then on to Lahore.", "a route map"),
    ("They asked for 36 prisoners and got 3.", "a compare or chart"),
    ("Twenty-eight minutes later it was too late.", "a process"),
    ("On 14 February a bomber killed 40 soldiers.", None),
])
def test_lines_that_call_for_a_graphic_get_a_note(say, graphic):
    notes = topic_timing.trigger_notes({"id": "b", "say": say})
    assert (graphic in notes[0]) if graphic else notes == []


def test_ic_814_has_its_timeline_back_within_seven_seconds():
    beat = beat_of(ic_814(), "still-paying")
    timeline = beat["shows"][0]
    assert timeline["type"] == "timeline"
    assert [event["year"] for event in timeline["events"]] == [1999, 2000, 2001, 2019]
    parts, _, _ = shot_pacing.place_cues(copy.deepcopy(beat), seconds(beat["say"], beat["hold"]), documentary=True)
    assert topic_timing.graphic_seconds(timeline, parts[0][0], parts[0][1]) <= 7.0


def test_the_queue_check_only_notes_missing_graphics(offline):
    topic = ic_814()
    for chapter in topic["chapters"]:
        for beat in chapter["beats"]:
            drop_graphics(beat)
    queue = episode_job.topic_report(copy.deepcopy(topic), quick=True)
    writer = episode_job.topic_report(copy.deepcopy(topic), quick=True, graphics=True)
    rule = ("has no graphic", "a documentary shows at least")
    assert not any(words in problem for problem in queue["problems"] for words in rule)
    assert any(words in note for note in queue["notes"] for words in rule)
    assert any(words in problem for problem in writer["problems"] for words in rule)


def test_a_timeline_shot_is_cut_no_earlier_than_its_events_need():
    # The cut placement must give the timeline the time it needs (compile_topic.chronology_seconds) in the shot itself,
    # or check --quick passes a beat that the full check then refuses.
    beat = copy.deepcopy(beat_of(ic_814(), "still-paying"))
    parts, _, _ = shot_pacing.place_cues(beat, seconds(beat["say"], beat["hold"]), documentary=True)
    need = shot_pacing.timeline_need(beat["shows"][0], beat["say"].split())(0, len(parts[0][0].split()))
    assert parts[0][1] >= need - 1e-6


def test_a_timeline_that_cannot_fit_says_so():
    beat = copy.deepcopy(beat_of(ic_814(), "still-paying"))
    for event, word in zip(beat["shows"][0]["events"], ("1999", "2000", "2001", "2019")):
        event["at_word"] = word  # the years come late in the line: the timeline would need a cut past 7 s
    with pytest.raises(shot_pacing.CueError, match="the timeline .* needs about"):
        shot_pacing.place_cues(beat, seconds(beat["say"], beat["hold"]), documentary=True)
