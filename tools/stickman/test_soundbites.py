"""Original-audio soundbites: topic rules, compiling, subtitles, the audio mix, the pace gate and the sources record."""
from copy import deepcopy
import json
from pathlib import Path
import shutil
import subprocess
from types import SimpleNamespace
import wave

import pytest

import clips
import commons
import compile_topic
import episode_packaging
import quality_gate
import sound
import soundbites

VIDEO = "zfQ1l6oIrGE"
WAV = "clips/prepared/" + "b" * 64 + ".wav"
MP4 = "clips/prepared/" + "b" * 64 + ".mp4"


def soundbite_show(**extra):
    return {"type": "clip", "audio": "original", "youtube": VIDEO, "start": 12, "duration": 8, "frame": "film",
            "grade": "bw", "speaker": "Indira Gandhi", "moment": "radio broadcast · 26 June 1975", "language": "hi",
            "subtitles": [{"at": 0, "text": "The President has proclaimed Emergency.",
                           "original": "राष्ट्रपति जी ने आपातकाल की घोषणा की है।"},
                          {"at": 4.2, "text": "There is no need to panic."}], **extra}


def topic(bite=None, *, lead="This is how she announced it on the radio."):
    beats = [
        {"id": "lead-in", "say": lead, "show": {"type": "host", "framing": "medium"}},
        {"id": "broadcast", "say": "", "show": bite or soundbite_show()},
        {"id": "after", "say": "The broadcast was heard across the country that morning.",
         "show": {"type": "host", "framing": "angle"}},
    ]
    return {"version": 2, "meta": {"id": "soundbite-test", "title": "The Emergency broadcast",
                                   "publish_at": "2027-01-01T18:00:00+05:30",
                                   "youtube": {"title": "The Emergency broadcast", "description": "A test.",
                                               "tags": ["Emergency"]}},
            "chapters": [{"id": "night", "role": "chapter", "title": "The night", "beats": beats}]}


@pytest.fixture
def media(tmp_path, monkeypatch):
    monkeypatch.setattr(clips, "FOOTAGE_CACHE", tmp_path / "footage")
    monkeypatch.setattr(clips, "CACHE", tmp_path / "clips-cache")
    monkeypatch.setattr(commons, "CACHE", tmp_path / "commons")
    calls = []

    def command(args, timeout):
        calls.append(args)
        if "--dump-single-json" in args:
            return SimpleNamespace(stdout=json.dumps({"id": VIDEO, "title": "Indira Gandhi's broadcast to the nation",
                                                      "channel": "Prasar Bharati Archives", "duration": 600}))
        if "--download-sections" in args:
            Path(args[args.index("--output") + 1]).write_bytes(b"section")
        elif args[0] == "ffmpeg" and args[-1] == "-":
            return SimpleNamespace(stderr="")
        elif args[0] == "ffmpeg":
            Path(args[-1]).write_bytes(b"media")
        else:
            assert args[0] == "ffprobe"
            return SimpleNamespace(stdout=json.dumps({"streams": [{"width": 1280, "height": 720,
                                                                   "nb_frames": 240, "duration": 8}]}))

    monkeypatch.setattr(clips, "command", command)
    return calls


def problems(raw):
    found, _ = compile_topic.schema_check(raw)
    return found


# --- The topic's rules ---------------------------------------------------------------------------------------------

def test_a_soundbite_topic_passes_the_schema():
    assert problems(topic()) == []


@pytest.mark.parametrize("change, message", [
    (lambda t: t["chapters"][0]["beats"][1].update(say="She said this."), "leaves say empty"),
    (lambda t: t["chapters"][0]["beats"][0].update(say=""), "only a soundbite beat"),
    (lambda t: t["chapters"][0]["beats"][1]["show"].update(duration=16), "between 4 and 15"),
    (lambda t: t["chapters"][0]["beats"][1]["show"].update(duration=3), "between 4 and 15"),
    (lambda t: t["chapters"][0]["beats"][1]["show"].pop("speaker"), "needs speaker"),
    (lambda t: t["chapters"][0]["beats"][1]["show"].pop("start"), "needs start"),
    (lambda t: t["chapters"][0]["beats"][1]["show"].update(youtube_search="Indira broadcast", youtube=None) or
     t["chapters"][0]["beats"][1]["show"].pop("youtube"), "needs a YouTube ID"),
    (lambda t: t["chapters"][0]["beats"][1]["show"].update(caption="Indira Gandhi"), "replaces its caption"),
    (lambda t: t["chapters"][0]["beats"].insert(1, deepcopy(t["chapters"][0]["beats"][1])) or
     t["chapters"][0]["beats"][1].update(id="twice"), "follows a narrated beat"),
    (lambda t: t["chapters"][0]["beats"][2]["show"].update(type="clip", youtube=VIDEO, start=1, duration=8,
                                                          framing=None) or
     t["chapters"][0]["beats"][2]["show"].pop("framing"), "less than or equal to 6 s"),
    (lambda t: t["chapters"][0]["beats"][0]["show"].update(type="clip", youtube=VIDEO, start=1, speaker="X",
                                                          framing=None) or
     t["chapters"][0]["beats"][0]["show"].pop("framing"), "speaker belongs to a soundbite"),
])
def test_soundbite_rules(change, message):
    raw = topic()
    change(raw)
    found = problems(raw)
    assert any(message in problem for problem in found), found


def test_an_episode_plays_at_most_three_soundbites():
    raw = topic()
    beats = raw["chapters"][0]["beats"]
    for n in range(3):
        beats.append({"id": f"lead-{n}", "say": "And again she spoke.", "show": {"type": "host", "framing": "medium"}})
        beats.append({"id": f"bite-{n}", "say": "", "show": soundbite_show(youtube=f"abcdefghij{n}")})
    assert any("at most 3 soundbites" in problem for problem in problems(raw))


def test_one_source_video_gives_at_most_twenty_seconds_soundbites_included():
    raw = topic()
    raw["chapters"][0]["beats"].insert(1, {"id": "first-look", "say": "Her voice came on at eight.", "show":
                                           {"type": "clip", "youtube": VIDEO, "start": 1, "duration": 6}})
    raw["chapters"][0]["beats"].insert(2, {"id": "second-lead", "say": "This is how she announced it.",
                                           "show": {"type": "host", "framing": "medium"}})
    raw["chapters"][0]["beats"][3]["show"]["duration"] = 15
    assert any("at most 20 s" in problem for problem in problems(raw))


# --- Compiling -----------------------------------------------------------------------------------------------------

def compiled(media, raw=None):
    found, checked = compile_topic.schema_check(raw or topic())
    assert not found
    episode, _ = compile_topic.compile_topic(checked)
    return episode, {scene["id"]: scene for scene in episode["scenes"]}


def test_a_soundbite_compiles_timed_from_its_clip_with_its_sound_and_subtitles(media):
    episode, scenes = compiled(media)
    bite = scenes["broadcast"]
    clip = bite["clip"]
    assert bite["duration"] == 8
    assert bite["narration"] == ""
    assert bite["transition_in"] == "cut" and scenes["after"]["transition_in"] == "cut"
    assert "lead" not in bite and "lead" not in scenes["after"]
    assert clip["audio"] == "original" and clip["display_seconds"] == 8 and clip["media_seconds"] == 8
    assert clip["courtesy"] == "Prasar Bharati Archives"
    assert clip["soundbite"]["speaker"] == "Indira Gandhi"
    assert clip["soundbite"]["moment"] == "radio broadcast · 26 June 1975"
    assert clip["soundbite"]["lines"][0] == {"start": 0, "end": 4.2, "text": "The President has proclaimed Emergency.",
                                             "original": "राष्ट्रपति जी ने आपातकाल की घोषणा की है।"}
    assert clip["soundbite"]["lines"][1]["end"] == 8
    audio = clips.FOOTAGE_CACHE / Path(clip["soundbite"]["audio_src"]).name
    assert audio.is_file() and audio.with_suffix(".mp4").name == Path(clip["src"]).name
    download = next(args for args in media if "--download-sections" in args)
    assert download[download.index("--format") + 1].startswith("bv*[height<=720]+ba")
    extract = next(args for args in media if args[0] == "ffmpeg" and "0:a:0" in args)
    assert extract[extract.index("-ss") + 1].startswith("1.0") and extract[extract.index("-t") + 1].startswith("8.0")
    assert quality_gate.soundbite_problems(episode) == []
    assert episode_packaging.courtesy_record(episode, clips.FOOTAGE_CACHE.parent)[0]["soundbite"] is True


def test_the_animator_accepts_a_compiled_soundbite(media):
    episode, _ = compiled(media)
    assert compile_topic.drawing_problems(episode) == []


def test_the_recogniser_supplies_subtitles_when_none_are_written(media, monkeypatch):
    raw = topic(soundbite_show(subtitles=None))
    raw["chapters"][0]["beats"][1]["show"].pop("subtitles")
    heard = {"segments": [{"start": 0.2, "end": 7.5, "text": "The President has proclaimed Emergency. "
                                                           "This is nothing to panic about, and I want to say this."}],
             "originals": [{"start": 0.1, "end": 7.6, "text": "राष्ट्रपति जी ने आपातकाल की घोषणा की है। घबराने की कोई बात नहीं है।"}]}
    asked = []
    monkeypatch.setattr(soundbites, "recognise", lambda audio, language, **_: asked.append(language) or heard)
    _, scenes = compiled(media, raw)
    lines = scenes["broadcast"]["clip"]["soundbite"]["lines"]
    assert asked == ["hi"]
    assert len(lines) == 2 and all(len(line["text"]) <= soundbites.LINE_CHARS for line in lines)
    assert all(line["original"] for line in lines)
    assert lines[0]["start"] == 0.2 and lines[-1]["end"] == 7.5


def test_a_soundbite_with_no_recogniser_and_no_written_subtitles_stops_the_compile(media, monkeypatch):
    raw = topic()
    raw["chapters"][0]["beats"][1]["show"].pop("subtitles")
    monkeypatch.setattr(soundbites.align, "aligner_python", lambda: None)
    with pytest.raises(ValueError, match="no speech recogniser"):
        compiled(media, raw)


def test_staging_carries_the_soundbite_sound_beside_its_picture(media, tmp_path):
    _, scenes = compiled(media)
    episode = {"scenes": [scenes["broadcast"]]}
    clips.stage(episode, tmp_path / "job")
    assert (tmp_path / "job" / scenes["broadcast"]["clip"]["soundbite"]["audio_src"]).read_bytes() == b"media"


# --- Subtitles -----------------------------------------------------------------------------------------------------

def test_written_subtitles_hold_until_the_next_one():
    lines = soundbites.written_lines([{"at": 0.5, "text": "One"}, {"at": 3, "text": "Two", "original": "दो"}], 6)
    assert lines == [{"start": 0.5, "end": 3, "text": "One"}, {"start": 3, "end": 6, "text": "Two", "original": "दो"}]


def test_long_segments_are_cut_into_readable_lines_timed_by_their_length():
    text = " ".join(["word"] * 40)
    lines = soundbites.timed_lines([{"start": 1, "end": 9, "text": text}], 10)
    assert len(lines) == 3
    assert lines[0]["start"] == 1 and lines[-1]["end"] == 9
    assert all(b["start"] >= a["end"] - 1e-6 for a, b in zip(lines, lines[1:]))


def test_short_lines_stay_up_long_enough_to_read_but_never_past_the_clip():
    lines = soundbites.timed_lines([{"start": 7.7, "end": 7.9, "text": "Jai Hind"}], 8)
    assert lines == [{"start": 7.7, "end": 8, "text": "Jai Hind"}]


# --- Timing, the gate, the mix and the record ----------------------------------------------------------------------

def bite_scene(**extra):
    return {"id": "bite", "narration": "", "duration": 9.0, "transition_in": "leak", "lead": 0.3,
            "sequence": {"id": "bite", "group": "bite", "purpose": "", "cast": []},
            "clip": {"src": MP4, "title": "Broadcast", "author": "Prasar Bharati Archives", "licence": "courtesy",
                     "licence_url": "", "file_url": f"https://www.youtube.com/watch?v={VIDEO}", "source": "YouTube",
                     "courtesy": "Prasar Bharati Archives", "media_seconds": 8.0, "display_seconds": 8.0,
                     "grade": "bw", "audio": "original",
                     "soundbite": {"speaker": "Indira Gandhi", "audio_src": WAV, "language": "en",
                                   "lines": [{"start": 0, "end": 8, "text": "Hello"}]}}, **extra}


def test_settle_keeps_the_clip_length_and_plain_cuts_around_it():
    after = {"id": "after", "narration": "x", "duration": 3, "transition_in": "dissolve", "lead": 0.4}
    episode = {"scenes": [bite_scene(), after]}
    assert soundbites.settle(episode) == ["bite"]
    bite = episode["scenes"][0]
    assert (bite["duration"], bite["transition_in"], "lead" in bite) == (8.0, "cut", False)
    assert (after["transition_in"], "lead" in after) == ("cut", False)


def test_the_music_bed_ducks_out_under_a_soundbite_and_comes_back():
    scenes = [{"id": "a", "music": "low"}, bite_scene(), {"id": "c"}]
    levels = sound.music_levels(scenes)
    assert levels[1] == 0.0 and levels[0] == levels[2] == sound.MUSIC_LEVELS["low"]


def test_the_pace_gate_exempts_soundbites_but_counts_them_in_the_average():
    episode = {"scenes": [bite_scene()], "topic": {"roles": {"bite": "chapter"}}}
    summary, _, found = quality_gate.documentary_pace(episode)
    assert summary["soundbite_exceptions"] == ["bite"] and summary["long_shots"] == []
    assert summary["non_host_average_seconds"] == 9.0
    assert not any("bite" in problem for problem in found if "holds" in problem)
    assert not any("bite" in problem and "holds" in problem for problem in quality_gate.general_problems(episode))


def test_the_gate_enforces_the_soundbite_limits():
    scenes = [bite_scene(id=f"b{i}") for i in range(4)]
    scenes[0]["clip"]["display_seconds"] = 16
    found = soundbites.limit_problems({"scenes": scenes})
    assert any("at most 3" in problem for problem in found)
    assert any("b0 lasts 16.0 s" in problem for problem in found)


def test_the_sources_record_lists_a_soundbite_with_its_exact_seconds(tmp_path):
    origin = tmp_path / MP4.replace(".mp4", ".source.json")
    origin.parent.mkdir(parents=True)
    origin.write_text(json.dumps({"video_id": VIDEO, "channel": "Prasar Bharati Archives", "start": 12, "end": 20}))
    episode = {"scenes": [{"id": "lead", "duration": 2.5}, bite_scene()]}
    [entry] = episode_packaging.courtesy_record(episode, tmp_path)
    assert entry["at"] == 2.5 and entry["seconds"] == 8.0
    assert (entry["start"], entry["end"], entry["video_id"]) == (12, 20, VIDEO)
    assert entry["soundbite"] is True and entry["audio"] == "original" and entry["speaker"] == "Indira Gandhi"


ffmpeg = shutil.which("ffmpeg")


@pytest.mark.skipif(not ffmpeg, reason="needs ffmpeg")
def test_the_stem_matches_the_narration_level_and_fills_the_scene(tmp_path):
    source = tmp_path / "speech.wav"
    subprocess.run([ffmpeg, "-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=300:duration=3",
                    "-af", "volume=0.5", str(source)], check=True)
    out = soundbites.stem(ffmpeg, source, tmp_path / "stem.wav", 3.5, -20.0)
    with wave.open(str(out)) as audio:
        assert abs(audio.getnframes() / audio.getframerate() - 3.5) < 0.02
    level = sound.integrated_level(ffmpeg, out)
    assert level is not None and abs(level - -20.0) < 2.5
