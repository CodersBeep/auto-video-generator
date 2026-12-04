"""ElevenLabs speech and character alignment for the Remotion pipeline."""

import base64
import json
import math
import re
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

MODEL = "eleven_v3"


def word_boundaries(alignment):
    """Convert character timings to word timings without splitting Devanagari marks."""
    if not isinstance(alignment, dict):
        return []
    characters = alignment.get("characters", [])
    starts = alignment.get("character_start_times_seconds", [])
    ends = alignment.get("character_end_times_seconds", [])
    if not (len(characters) == len(starts) == len(ends)) or any(len(c) != 1 for c in characters):
        return []
    # Performance tags belong to the synthesis input, outside spoken captions.
    text = re.sub(r"\[[^\]]*\]", lambda tag: " " * len(tag[0]), "".join(characters))
    words = []
    for match in re.finditer(r"\S+", text):
        if not any(char.isalnum() for char in match[0]):
            continue
        start, end = starts[match.start()], ends[match.end() - 1]
        if not (math.isfinite(start) and math.isfinite(end) and 0 <= start <= end):
            return []
        words.append([round(start, 3), round(end, 3), match[0]])
    return words


def synthesize(api_key, voice_id, text, path, *, model=MODEL, language=None, direction=None):
    """Generate an entire spoken beat so the provider can carry phrasing across sentences."""
    directed = f"[{direction}] {text}" if direction and model == MODEL else text
    payload = {"text": directed, "model_id": model}
    if language:
        payload["language_code"] = language
    if model == MODEL:
        payload["voice_settings"] = {"stability": 0.5}
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{quote(voice_id, safe='')}/with-timestamps"
    request = Request(url, json.dumps(payload, ensure_ascii=False).encode("utf-8"),
                      {"xi-api-key": api_key, "Content-Type": "application/json"})
    try:
        with urlopen(request, timeout=60) as response:
            result = json.load(response)
    except HTTPError as error:
        try:
            status = json.load(error).get("detail", {}).get("status", "")
        except (ValueError, AttributeError):
            status = ""
        reason = f" ({status})" if isinstance(status, str) and re.fullmatch(r"[a-z0-9_]+", status) else ""
        raise ValueError(f"ElevenLabs narration failed with HTTP {error.code}{reason}") from None
    except (URLError, TimeoutError):
        raise ValueError("ElevenLabs narration request timed out or could not connect") from None
    words = word_boundaries(result.get("alignment")) or word_boundaries(result.get("normalized_alignment"))
    if not words:
        raise ValueError("ElevenLabs did not return usable word timings")
    audio = base64.b64decode(result.get("audio_base64", ""), validate=True)
    if not audio:
        raise ValueError("ElevenLabs returned empty narration audio")
    path.write_bytes(audio)
    return words
