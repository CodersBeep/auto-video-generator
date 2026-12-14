"""The host's mouth from the recorded voice (docs/plan-host-natural-narration.md, part 1a).

Rhubarb Lip Sync (https://github.com/DanielSWolf/rhubarb-lip-sync, free, runs offline) turns a host shot's voice
into timed mouth shapes A to H and X, which the animator draws (src/host/performance.ts). Where Rhubarb is not
installed, the shot still gets the voice's loudness 24 times a second, and the mouth opens with it and closes in the
gaps between words. With neither, the animator falls back to guessing shapes from the words' letters.

Rhubarb is found from RHUBARB_PATH, then the PATH, then tools/rhubarb/ in the repo. Its result is kept beside the
voice (voice-<key>.mouth.json) and reused while the voice and its words are the same, so a re-render costs nothing.
"""

import hashlib
import json
import math
import os
import shutil
import subprocess
import sys
from pathlib import Path

import narration

LEVEL_RATE = 24  # loudness values a second, one per frame at 24 fps
SHAPES = set("ABCDEFGHX")
ROOT = Path(__file__).resolve().parents[2]


def find_rhubarb():
    """The Rhubarb executable, or None."""
    named = os.environ.get("RHUBARB_PATH")
    if named and Path(named).is_file():
        return named
    found = shutil.which("rhubarb")
    if found:
        return found
    for candidate in (ROOT / "tools" / "rhubarb" / "rhubarb", Path.home() / "tools" / "rhubarb" / "rhubarb"):
        if candidate.is_file():
            return str(candidate)
    return None


def levels(samples, rate, per_second=LEVEL_RATE):
    """The voice's loudness, 0 to 1, `per_second` values a second: RMS in each window, over a loud speech level."""
    if not samples or not rate:
        return []
    step = rate / per_second
    count = math.ceil(len(samples) / step)
    rms = []
    for i in range(count):
        window = samples[int(i * step):int((i + 1) * step)]
        rms.append(math.sqrt(sum(s * s for s in window) / len(window)) if window else 0.0)
    loud = sorted(rms)[int(0.95 * (len(rms) - 1))] if rms else 0.0
    if loud <= 0:
        return [0.0] * len(rms)
    return [round(min(1.0, value / loud), 3) for value in rms]


def parse_cues(data):
    """Rhubarb's JSON as [[seconds, shape], ...], dropping repeats of the shape before."""
    cues = []
    for cue in data.get("mouthCues", []):
        shape = cue.get("value")
        if shape not in SHAPES:
            continue
        if cues and cues[-1][1] == shape:
            continue
        cues.append([round(float(cue["start"]), 3), shape])
    return cues


def _fingerprint(voice, text):
    digest = hashlib.sha256(Path(voice).read_bytes())
    digest.update(text.encode("utf-8"))
    return digest.hexdigest()


def mouth_cues(voice, text, rhubarb):
    """Rhubarb's mouth cues for one voice file (cached beside it), or None if Rhubarb fails."""
    voice = Path(voice)
    cache = voice.with_suffix(".mouth.json")
    key = _fingerprint(voice, text)
    if cache.is_file():
        try:
            kept = json.loads(cache.read_text())
            if kept.get("key") == key:
                return kept["cues"]
        except (ValueError, KeyError):
            pass
    dialog = voice.with_suffix(".dialog.txt")
    dialog.write_text(text or "")
    command = [rhubarb, "-q", "-f", "json", "--extendedShapes", "GHX", str(voice)]
    if text.strip():
        command[1:1] = ["-d", str(dialog)]
    try:
        result = subprocess.run(command, capture_output=True, text=True, timeout=300, check=True)
        cues = parse_cues(json.loads(result.stdout))
    except (OSError, subprocess.SubprocessError, ValueError) as error:
        print(f"Rhubarb could not read {voice.name}: {error}", file=sys.stderr, flush=True)
        return None
    finally:
        dialog.unlink(missing_ok=True)
    cache.write_text(json.dumps({"key": key, "cues": cues}))
    return cues


def sync_hosts(scenes, voices, rhubarb=None):
    """Give every host shot with a voice its mouth: Rhubarb's shapes where it runs, and the voice's loudness always.
    Returns a line for each shot, for the render log."""
    rhubarb = rhubarb if rhubarb is not None else find_rhubarb()
    done = []
    for scene, voice in zip(scenes, voices):
        host = scene.get("host")
        if not isinstance(host, dict) or not voice or not Path(voice).is_file():
            continue
        pcm = narration.read_pcm(voice)
        if pcm:
            samples, rate = pcm
            host["level"] = {"rate": LEVEL_RATE, "values": levels(samples, rate)}
        cues = mouth_cues(voice, scene.get("narration", ""), rhubarb) if rhubarb else None
        if cues:
            host["mouth"] = cues
            done.append(f"{scene.get('id')}: {len(cues)} mouth shapes")
        elif pcm:
            done.append(f"{scene.get('id')}: mouth from loudness")
    return done
