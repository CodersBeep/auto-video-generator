"""Framed media: documentary photos sit in the media frame unless a topic asks for full-bleed; footage plays full
screen unless a topic asks for the frame."""

import compile_topic
import quality_gate


def shot(id, **fields):
    return {"id": id, "duration": 2.0, "sequence": {"group": id}, **fields}


def documentary(*scenes):
    return {"format": "documentary", "scenes": list(scenes)}


def test_documentary_photos_are_framed_and_clips_full_screen_unless_the_topic_says_otherwise():
    photo = {"photo": {"src": "a"}}
    compile_topic.frame_media(photo)
    assert photo["photo"]["style"] == "framed"
    wide = {"photo": {"src": "a", "style": "full-bleed"}}
    compile_topic.frame_media(wide)
    assert wide["photo"]["style"] == "full-bleed"
    clip = {"clip": {}}
    compile_topic.frame_media(clip)
    assert clip["clip"]["frame"] == "full-bleed"
    framed = {"clip": {"frame": "film"}}
    compile_topic.frame_media(framed)
    assert framed["clip"]["frame"] == "film"


def test_full_bleed_counts_photos_but_not_clips_cards_or_other_pictures():
    assert quality_gate.full_bleed({"photo": {"style": "full-bleed"}}) is True
    assert quality_gate.full_bleed({"photo": {"style": "framed"}}) is False
    # Footage is full screen by design, framed or not, so the gate leaves clips alone.
    assert quality_gate.full_bleed({"clip": {}}) is None
    assert quality_gate.full_bleed({"clip": {"frame": "full-bleed"}}) is None
    assert quality_gate.full_bleed({"clip": {"frame": "film"}}) is None
    assert quality_gate.full_bleed({"map": {}}) is None
    episode = documentary(shot("a", photo={"style": "full-bleed"}), shot("b", clip={"frame": "film"}),
                          shot("c", host={"framing": "medium"}), shot("d", card={"title": "End"}, photo={}))
    assert quality_gate.full_bleed_share(episode) == (1, 1)


def test_the_gate_warns_when_more_than_one_photo_shot_in_four_is_full_bleed():
    framed = [shot(f"f{i}", photo={"src": "x", "style": "framed"}, keyword={}) for i in range(3)]
    one_in_four = documentary(*framed, shot("wide", photo={"src": "y", "style": "full-bleed"}, keyword={}))
    summary, warnings, problems = quality_gate.documentary_pace(one_in_four)
    assert not any("fill the screen" in warning for warning in warnings)
    assert (summary["full_bleed_shots"], summary["picture_shots"]) == (1, 4)
    two_in_four = documentary(*framed[:2], shot("w1", photo={"src": "z", "style": "full-bleed"}, keyword={}),
                              shot("w2", photo={"src": "y", "style": "full-bleed"}, keyword={}))
    _, warnings, problems = quality_gate.documentary_pace(two_in_four)
    assert any("2 of 4 photo shots fill the screen" in warning for warning in warnings)
    assert not any("fill the screen" in problem for problem in problems)


def test_full_screen_footage_never_trips_the_full_bleed_warning():
    clips = [shot(f"c{i}", clip={"media_seconds": 3, "frame": "full-bleed"}, keyword={}) for i in range(6)]
    episode = documentary(*clips, shot("p", photo={"src": "x", "style": "framed"}, keyword={}))
    summary, warnings, _ = quality_gate.documentary_pace(episode)
    assert (summary["full_bleed_shots"], summary["picture_shots"]) == (0, 1)
    assert not any("fill the screen" in warning for warning in warnings)
