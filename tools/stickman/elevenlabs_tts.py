"""ElevenLabs narration through the existing cached take and alignment pipeline."""

import json
import os
import subprocess
import urllib.error
import urllib.request

import gemini_tts

MODEL = "eleven_multilingual_v2"
VOICE = "JBFqnCBsd6RMkjVDRZzb"  # George, premade warm storyteller


def api_key():
    if os.environ.get("ELEVENLABS_API_KEY"):
        return os.environ["ELEVENLABS_API_KEY"].strip()
    path = gemini_tts.ROOT / ".env"
    if path.is_file():
        for line in path.read_text(encoding="utf-8").splitlines():
            key, sep, value = line.partition("=")
            if sep and key.strip() == "ELEVENLABS_API_KEY":
                return value.strip().strip("\"'")
    return ""


def narrate_items(items, work, ffmpeg, pace, finish=None, rewritten=None):
    key = api_key()
    if not key:
        raise gemini_tts.GeminiError("ELEVENLABS_API_KEY is missing")
    voice = os.environ.get("ELEVENLABS_VOICE_ID", VOICE)
    model = os.environ.get("ELEVENLABS_MODEL_ID", MODEL)

    def request_pcm(_model, _voice, _style, text, _key, interval=0.0):
        payload = json.dumps({"text": text, "model_id": model}).encode("utf-8")
        request = urllib.request.Request(
            f"https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_128",
            data=payload,
            headers={"xi-api-key": key, "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(request, timeout=120) as response:
                audio = response.read()
        except urllib.error.HTTPError as error:
            detail = error.read(500).decode("utf-8", "replace")
            raise gemini_tts.GeminiError(f"ElevenLabs HTTP {error.code}: {detail}") from None
        except (urllib.error.URLError, TimeoutError) as error:
            raise gemini_tts.GeminiError(f"ElevenLabs request failed: {error}") from None
        return subprocess.run(
            [ffmpeg, "-v", "error", "-f", "mp3", "-i", "-", "-f", "s16le", "-ar", "24000", "-ac", "1", "-"],
            input=audio, capture_output=True, check=True,
        ).stdout

    settings = {**pace, "NARRATION_GEMINI_MODEL": model, "NARRATION_GEMINI_VOICE": voice,
                "NARRATION_STYLE": "", "NARRATION_GEMINI_CHUNK_WORDS": 110,
                "NARRATION_GEMINI_MIN_INTERVAL": 0}
    return gemini_tts.narrate_items(items, work, ffmpeg, settings, finish=finish,
                                    requester=request_pcm, rewritten=rewritten, key=key)
