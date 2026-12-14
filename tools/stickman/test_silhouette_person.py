"""Person cards for people with no picture: a silhouette, or a row of them (plan part 8)."""
import pytest

import compile_topic


def beat(say="Five men took the plane. Ibrahim, Shahid, Sunny, Bhola and Shankar.", **show):
    return {"id": "five-men", "say": say}, {"type": "person", "name": "The hijackers", **show}


def test_no_cast_draws_a_front_silhouette():
    scene = compile_topic.person_scene(*beat())
    assert scene["person"]["silhouette"] == "front"
    assert "people" not in scene["person"]


def test_pose_and_unknown_pass_through():
    person = compile_topic.person_scene(*beat(pose="masked", unknown=True))["person"]
    assert person["silhouette"] == "masked" and person["unknown"] is True


def test_cast_member_keeps_the_drawn_portrait():
    person = compile_topic.person_scene(*beat(cast="ram"))["person"]
    assert person["portrait"] == "ram" and "silhouette" not in person


def test_cast_with_a_pose_is_refused():
    with pytest.raises(ValueError, match="no silhouette pose"):
        compile_topic.person_scene(*beat(cast="ram", pose="profile"))


def test_row_lands_names_on_their_words_in_order():
    people = [{"name": n, "at_word": w} for n, w in
              (("Ibrahim Athar", "Ibrahim,"), ("Shahid Akhtar", "Shahid,"), ("Sunny Ahmed", "Sunny,"))]
    person = compile_topic.person_scene(*beat(people=people))["person"]
    starts = [m["start"] for m in person["people"]]
    assert starts == sorted(starts) and all(b - a >= compile_topic.PERSON_GAP - 1e-9 for a, b in zip(starts, starts[1:]))
    assert [m["name"] for m in person["people"]] == ["Ibrahim Athar", "Shahid Akhtar", "Sunny Ahmed"]


def test_row_without_words_spreads_out():
    person = compile_topic.person_scene(*beat(people=[{"name": "A one"}, {"name": "B two"}]))["person"]
    assert person["people"][1]["start"] - person["people"][0]["start"] >= compile_topic.PERSON_GAP


def test_row_word_not_in_the_line_is_refused():
    with pytest.raises(ValueError, match="does not say"):
        compile_topic.person_scene(*beat(people=[{"name": "A one", "at_word": "Azhar"}, {"name": "B two"}]))


def test_fit_overlays_leaves_a_full_frame_card_alone():
    import remotion_render
    scene = {"id": "three-names-picture-2", "duration": 1.9, "picture_slot": 1, "words": [],
             "person": {"name": "The 3 men set free", "layout": "full", "start": 0.3, "duration": 5.0}}
    remotion_render.fit_overlays([scene])
    assert scene["person"]["duration"] == 5.0 and scene["duration"] == 1.9


def test_fit_overlays_moves_names_onto_words_and_holds_the_last_shot():
    import remotion_render
    words = [(0.0, 0.4, "Masood"), (0.4, 0.8, "Azhar,"), (0.9, 1.2, "Omar"), (1.2, 1.5, "Sheikh"), (1.6, 1.8, "and"),
             (1.9, 2.3, "Mushtaq"), (2.3, 2.6, "Zargar.")]
    scene = {"id": "three-names-picture-2", "duration": 2.6, "picture_slot": 2, "words": words,
             "sequence": {"group": "three-names"},
             "person": {"name": "The 3 men set free", "layout": "full", "start": 0.3, "duration": 5.0,
                        "people": [{"name": "Masood Azhar", "start": 0.0, "at_word": "Masood"},
                                   {"name": "Omar Sheikh", "start": 0.6, "at_word": "Omar"},
                                   {"name": "Mushtaq Zargar", "start": 1.2, "at_word": "Mushtaq"}]}}
    remotion_render.fit_overlays([scene])
    starts = [m["start"] for m in scene["person"]["people"]]
    assert starts == [0.0, 0.6, 1.5]
    assert scene["duration"] >= 0.3 + 1.5 + remotion_render.SILHOUETTE_RISE + remotion_render.READ_HOLD
