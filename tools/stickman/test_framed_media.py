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


def test_the_gate_warns_when_more_than_half_the_photo_shots_are_framed():
    """Version 3 (docs/plan-purulia-version-3.md part 4): at most half the photos sit in the frame."""
    def photo(name, style):
        return shot(name, photo={"src": name, "style": style}, keyword={}, duration=3.0)
    half = documentary(photo("f1", "framed"), photo("f2", "framed"), photo("w1", "full-bleed"), photo("w2", "full-bleed"))
    summary, warnings, problems = quality_gate.documentary_pace(half)
    assert not any("photo frame" in warning for warning in warnings)
    assert (summary["full_bleed_shots"], summary["picture_shots"]) == (2, 4)
    three = documentary(photo("f1", "framed"), photo("f2", "framed"), photo("f3", "framed"), photo("w1", "full-bleed"))
    _, warnings, problems = quality_gate.documentary_pace(three)
    assert any("3 of 4 photo shots sit in the photo frame" in warning for warning in warnings)
    assert not any("photo frame" in problem for problem in problems)


def test_full_screen_footage_never_counts_as_a_photo_shot():
    clips = [shot(f"c{i}", clip={"media_seconds": 3, "frame": "full-bleed"}, keyword={}) for i in range(6)]
    episode = documentary(*clips, shot("p", photo={"src": "x", "style": "full-bleed"}, keyword={}, duration=3.0))
    summary, warnings, _ = quality_gate.documentary_pace(episode)
    assert (summary["full_bleed_shots"], summary["picture_shots"]) == (1, 1)
    assert not any("photo frame" in warning for warning in warnings)


def test_no_more_than_two_clips_in_a_row_without_another_picture():
    clip = lambda name: shot(name, clip={"media_seconds": 3}, keyword={})
    photo = shot("p", photo={"src": "x", "style": "full-bleed"}, keyword={}, duration=3.0)
    host = shot("h", host={"framing": "medium"})
    two = documentary(clip("a"), clip("b"), photo, clip("c"), host, clip("d"))
    assert quality_gate.clip_runs(two["scenes"]) == []
    three = documentary(clip("a"), clip("b"), host, clip("c"), photo)
    assert quality_gate.clip_runs(three["scenes"]) == [["a", "b", "c"]]
    _, _, problems = quality_gate.documentary_pace(three)
    assert any("3 clips in a row" in problem for problem in problems)


def test_a_photo_holds_two_and_a_half_to_four_seconds():
    photo = lambda name, seconds: shot(name, photo={"src": name, "style": "full-bleed"}, keyword={}, duration=seconds)
    _, warnings, _ = quality_gate.documentary_pace(documentary(photo("short", 1.5), photo("fine", 3.0), photo("long", 5.0)))
    assert [w.split(":")[0] for w in warnings if "a photo holds" in w] == ["shot short", "shot long"]
