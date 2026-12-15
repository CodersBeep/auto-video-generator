"""`think` pauses: kept after a big line, left out of the pace, and the music plays through them."""
import compile_topic
import quality_gate
import sound


def line(name, hold):
    return {"id": name, "narration": "A line.", "duration": 3.0, "hold": hold}


def test_a_think_pause_is_kept_where_an_ordinary_hold_is_cut():
    scenes = [line("a", 1.6), line("b", 1.6), line("c", 0.2)]
    compile_topic.apply_pause_rules(scenes, {"a"})
    assert scenes[0]["hold"] == 1.6
    assert scenes[1]["hold"] == compile_topic.LINE_HOLD


def test_a_think_pause_does_not_count_as_a_long_shot():
    assert quality_gate.thinking_time({"hold": 1.25}) == 1.0
    assert quality_gate.thinking_time({"hold": 0.1}) == 0


def test_documentary_music_plays_through_a_pause_and_lifts_in_a_long_one():
    speech = [(0.0, 2.0), (4.0, 6.0)]
    through, stopped = sound.bed_level(speech, through=True), sound.bed_level(speech)
    assert f"{sound.PAUSE_LIFT - 1:.6f}" in through
    assert f"{1 - sound.PAUSE_FLOOR:.6f}" in stopped and f"*(1-{1 - sound.PAUSE_FLOOR:.6f}*" not in through
    assert f"{sound.PAUSE_LIFT - 1:.6f}" not in sound.bed_level([(0.0, 2.0), (2.5, 4.0)], through=True)
