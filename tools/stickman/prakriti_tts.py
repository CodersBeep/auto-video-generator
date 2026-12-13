"""Offline CPU narration, with model inference isolated in the Prakriti virtualenv."""

import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import narration
import repo_paths

COMMIT = "ceb053900777f357e82fb896eb62319d1a8ca38d"
PACKAGE = f"prakriti-tts @ git+https://github.com/anand34577/prakriti.git@{COMMIT}"
MODEL = "anand-k-maurya/prakriti-v1"
PYTHON = repo_paths.CACHE_ROOT / "prakriti-venv" / "bin" / "python"
SETTINGS = ("PRAKRITI_VOICE", "PRAKRITI_PYTHON", "PRAKRITI_DEFAULT_TONE")
DEFAULT_TONE = "calm"
SAMPLE_RATE = 24000
SPEEDS = {"slow": 0.86, "normal": 0.92, "quick": 0.98}


class PrakritiError(RuntimeError):
    pass


def beat_voice(beat, default_tone=DEFAULT_TONE, *, role=None, cliffhanger=False):
    if role == "cold_open" or cliffhanger:
        tone, intensity, pace = "serious", 0.7, "slow"
    elif role == "end":
        tone, intensity, pace = "calm", 0.6, "slow"
    else:
        tone, intensity, pace = default_tone, 0.4, "normal"
    return {"tone": beat.get("tone", tone), "intensity": float(beat.get("intensity", intensity)),
            "pace": beat.get("pace", pace)}


def cache_key(*parts):
    payload = json.dumps(["prakriti", COMMIT, *parts], ensure_ascii=False, sort_keys=True)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:32]


def setup_error(python):
    return PrakritiError(
        f"Prakriti could not load its runtime or cached model using PRAKRITI_PYTHON={python}. "
        f"With Python 3.10–3.12 and espeak-ng, create the venv (python3.11 -m venv <venv>), "
        f"run <venv>/bin/python -m pip install '{PACKAGE}', then cache {MODEL} with "
        f"<venv>/bin/python -c 'from prakriti.tts import Prakriti; Prakriti.from_pretrained(device=\"cpu\")'. "
        "Set PRAKRITI_PYTHON to <venv>/bin/python."
    )


def synthesize_lines(python, voice, lines, output):
    """Run one worker for the uncached lines in a take."""
    request = json.dumps({"voice": voice, "lines": lines})
    try:
        result = subprocess.run(
            [str(python), str(Path(__file__).resolve()), str(output)],
            input=request, capture_output=True, text=True, timeout=900,
            env={**os.environ, "HF_HUB_OFFLINE": "1", "HF_HUB_DISABLE_TELEMETRY": "1"},
        )
    except OSError:
        raise setup_error(python) from None
    except subprocess.TimeoutExpired:
        raise PrakritiError("Prakriti narration timed out") from None
    if result.returncode == 2:
        raise setup_error(python)
    if result.returncode:
        detail = (result.stderr.strip().splitlines() or ["worker exited unexpectedly"])[-1]
        raise PrakritiError(f"Prakriti narration failed: {detail}")


def take_pcm(chunk, joined, voice_settings, pause, config, cache):
    """Return the PCM and alignment cache key for a take of possibly joined items."""
    voice = config.get("PRAKRITI_VOICE") or "Vaidehi"
    python = config.get("PRAKRITI_PYTHON") or PYTHON
    default_tone = config.get("PRAKRITI_DEFAULT_TONE") or DEFAULT_TONE
    cache.mkdir(parents=True, exist_ok=True)
    keys, audio, missing = [], {}, {}
    for group in narration.group_items(chunk, joined):
        text = " ".join(part for _, part in group)
        delivery = beat_voice(voice_settings.get(group[0][0], {}), default_tone)
        key = cache_key(voice, delivery, text)
        keys.append(key)
        if key in audio or key in missing:
            continue
        path = cache / f"{key}.pcm"
        if path.is_file() and (pcm := path.read_bytes()):
            audio[key] = pcm
        else:
            missing[key] = {"text": text, "emotion": delivery["tone"], "intensity": delivery["intensity"],
                            "speed": SPEEDS[delivery["pace"]]}
    if missing:
        with TemporaryDirectory(prefix="prakriti-") as folder:
            synthesize_lines(python, voice, list(missing.values()), folder)
            for index, key in enumerate(missing):
                pcm = (Path(folder) / f"{index}.pcm").read_bytes()
                if not pcm or len(pcm) % 2:
                    raise PrakritiError("Prakriti returned invalid PCM audio")
                narration.write_cache(cache / f"{key}.pcm", pcm)
                audio[key] = pcm
    pause_frames = round(SAMPLE_RATE * pause)
    return (b"\0\0" * pause_frames).join(audio[key] for key in keys), cache_key(keys, pause_frames)


def worker(output):
    try:
        import numpy as np
        import torch
        from prakriti.tts import Prakriti

        torch.set_num_threads(min(4, os.cpu_count() or 1))
        tts = Prakriti.from_pretrained(MODEL, device="cpu")
    except Exception:
        return 2

    request = json.load(sys.stdin)
    voice = request["voice"]
    if voice not in tts.voices:
        raise ValueError(f"PRAKRITI_VOICE={voice!r} is unavailable. Choose from {', '.join(tts.voices)}.")
    emotions = tts.emotions(voice)
    for index, line in enumerate(request["lines"]):
        if line["emotion"] not in emotions:
            raise ValueError(f"{voice} does not support {line['emotion']!r}. Choose from {', '.join(emotions)}.")
        samples = tts.synthesize(**line, voice=voice)
        if not samples.size or not np.isfinite(samples).all():
            raise ValueError("the model returned empty or non-finite audio")
        pcm = (np.clip(samples, -1, 1) * 32767).astype("<i2")
        (output / f"{index}.pcm").write_bytes(pcm.tobytes())
    return 0


if __name__ == "__main__":
    sys.exit(worker(Path(sys.argv[1])))
