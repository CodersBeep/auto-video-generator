from pathlib import Path
from unittest.mock import Mock

import pytest

import google_tts
import narration
import prakriti_tts


@pytest.fixture(autouse=True)
def isolated_narration(monkeypatch, tmp_path):
    monkeypatch.setattr(google_tts.repo_paths, "ENV_FILE", tmp_path / ".env")
    monkeypatch.setattr(google_tts, "CACHE", tmp_path / "cache")
    for setting in ("NARRATION_ENGINE", *prakriti_tts.SETTINGS):
        monkeypatch.delenv(setting, raising=False)
    monkeypatch.setattr(google_tts, "request_pcm", Mock(side_effect=AssertionError("Gemini called")))


def test_joined_line_uses_first_delivery_and_only_changed_lines_are_recorded(monkeypatch, tmp_path):
    first = b"\x01\x00" * 5
    second = b"\x02\x00" * 5

    def record(python, voice, lines, output):
        for i, line in enumerate(lines):
            pcm = first if line["text"] == "First sentence." else second
            (Path(output) / f"{i}.pcm").write_bytes(pcm)

    synthesize = Mock(side_effect=record)
    monkeypatch.setattr(prakriti_tts, "synthesize_lines", synthesize)
    chunk = [(1, "First"), (2, "sentence."), (3, "Another line.")]
    voices = {1: {"tone": "serious", "intensity": 0.7, "pace": "slow"}, 2: {"tone": "fear"}}
    config = {"PRAKRITI_VOICE": "Vaidehi", "PRAKRITI_DEFAULT_TONE": "empathetic"}
    cache = tmp_path / "cache"
    args = (chunk, {2}, voices, 0.25, config, cache)
    pcm, key = prakriti_tts.take_pcm(*args)
    assert pcm == first + b"\0\0" * 6000 + second
    assert synthesize.call_args.args[1:3] == ("Vaidehi", [
        {"text": "First sentence.", "emotion": "serious", "intensity": 0.7, "speed": 0.86},
        {"text": "Another line.", "emotion": "empathetic", "intensity": 0.4, "speed": 0.92},
    ])
    assert prakriti_tts.take_pcm(*args) == (pcm, key)
    synthesize.assert_called_once()

    voices[1]["tone"] = "whisper"
    assert prakriti_tts.take_pcm(*args)[1] != key
    assert synthesize.call_args.args[2] == [
        {"text": "First sentence.", "emotion": "whisper", "intensity": 0.7, "speed": 0.86},
    ]
    assert len(list(cache.glob("*.pcm"))) == 3


@pytest.mark.parametrize("engine", [None, "google", "prakriti"])
def test_narrate_items_selects_engine_and_uses_shared_slices(engine, monkeypatch, tmp_path):
    if engine is not None:
        google_tts.repo_paths.ENV_FILE.write_text(f"NARRATION_ENGINE={engine}\n", encoding="utf-8")
    wav = tmp_path / "voice.wav"
    words = [[0.1, 0.3, "First"], [0.4, 0.6, "line."], [0.8, 0.9, "Second."]]
    google = Mock(return_value=(wav, words))
    local = Mock(return_value=(b"\x01\x00", "take"))
    align = Mock(return_value=(wav, words))
    monkeypatch.setattr(google_tts, "take_for", google)
    monkeypatch.setattr(prakriti_tts, "take_pcm", local)
    monkeypatch.setattr(google_tts, "align_take", align)
    monkeypatch.setattr(google_tts.align, "silences", lambda *args: [])
    monkeypatch.setattr(google_tts, "squeeze_audio", lambda _ffmpeg, _wav, words, *_: words)
    monkeypatch.setattr(google_tts.narration, "slice_audio", Mock())

    items = [(1, "First"), (2, "line."), (3, "Second.")]
    settings = {1: {"tone": "serious"}}
    slices = {}
    clips = google_tts.narrate_items(items, tmp_path, "ffmpeg", narration.settings({}), joined={2},
                                     voice_settings=settings, slices=slices, probe=lambda *_: 1.0)
    assert [words[0][2] for _, words in clips.values()] == ["First", "line.", "Second."]
    assert slices[1][2] == slices[2][1] == 0.4
    if engine == "prakriti":
        google.assert_not_called()
        assert align.call_args.args[0] == "First line.\n\nSecond."
        assert local.call_args.args[:4] == (items, {2}, settings, 0.7)
    else:
        assert google.call_args.args[0] == "First line.\n\nSecond."
        local.assert_not_called()


def test_missing_venv_reports_setup_and_never_falls_back(monkeypatch, tmp_path):
    missing = tmp_path / "missing" / "bin" / "python"
    monkeypatch.setenv("NARRATION_ENGINE", "prakriti")
    monkeypatch.setenv("PRAKRITI_PYTHON", str(missing))
    with pytest.raises(prakriti_tts.PrakritiError, match=rf"PRAKRITI_PYTHON={missing}.*pip install.*{prakriti_tts.COMMIT}"):
        google_tts.narrate_items([(1, "Hello.")], tmp_path, "ffmpeg", narration.settings({}))
    google_tts.request_pcm.assert_not_called()


def test_missing_model_reports_setup(monkeypatch, tmp_path):
    monkeypatch.setattr(prakriti_tts.subprocess, "run", Mock(return_value=Mock(returncode=2)))
    with pytest.raises(prakriti_tts.PrakritiError, match=r"cached model.*PRAKRITI_PYTHON=python.*pip install"):
        prakriti_tts.synthesize_lines("python", "Vaidehi", [], tmp_path)
