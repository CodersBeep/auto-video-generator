"""Narrate with Sarvam AI Bulbul (api.sarvam.ai), through the same takes, cache and alignment as Gemini.

Bulbul is trained on Indian speech, so it gives an Indian English narrator (language en-IN). The voice is chosen by
ear from samples: SARVAM_SPEAKER and SARVAM_MODEL (environment or the repo's .env) override the defaults below.
The pipeline adds its own sentence and reveal pauses after alignment, as for the other engines.

Sarvam takes no style prompt, so NARRATION_STYLE is not sent. Each take is one REST request of at most 2,500
characters (takes are kept to SARVAM_CHUNK_WORDS words). The key (SARVAM_API_KEY) is sent in a header and never
printed. Every request spends credits: new accounts get a one-time free allowance, then it is paid per character.
"""
import base64
import json
import os
import subprocess
import time
import urllib.error
import urllib.request

import gemini_tts

ENDPOINT = "https://api.sarvam.ai/text-to-speech"
MODEL = "bulbul:v4-flash"
SPEAKER = "shubh_en_narration_gentle"  # user choice 2026-12-07, picked by ear from five Sarvam samples
LANGUAGE = "en-IN"
PACE = 0.93  # Sarvam speed; 1.0 measured ~167 wpm for this voice, 0.87 ~140 (user: "a bit slow", 2026-12-07)
MAX_CHARS = 2500
SARVAM_CHUNK_WORDS = 280  # about 1,700 characters: well under the 2,500 limit


class SarvamError(gemini_tts.GeminiError):
    pass


class SarvamQuotaError(SarvamError, gemini_tts.QuotaError):
    """The account's credits are spent (HTTP 402)."""


def _env(names, environ=None):
    """{name: value} for the given names: the repo's .env, then the environment."""
    environ = os.environ if environ is None else environ
    values = {}
    path = gemini_tts.ROOT / ".env"
    if path.is_file():
        for line in path.read_text(encoding="utf-8").splitlines():
            key, separator, value = line.partition("=")
            if separator and key.strip() in names:
                values[key.strip()] = value.strip().strip("\"'")
    values.update({k: v.strip().strip("\"'") for k, v in environ.items() if k in names})
    return values


def api_key(environ=None):
    return _env(("SARVAM_API_KEY",), environ).get("SARVAM_API_KEY", "")


def voice(environ=None):
    """(model, speaker): SARVAM_MODEL and SARVAM_SPEAKER when set, else the defaults."""
    values = _env(("SARVAM_MODEL", "SARVAM_SPEAKER"), environ)
    return values.get("SARVAM_MODEL") or MODEL, (values.get("SARVAM_SPEAKER") or SPEAKER).lower()


def speed(environ=None):
    """SARVAM_PACE when it is a number from 0.5 to 2.0, else PACE."""
    try:
        value = float(_env(("SARVAM_PACE",), environ).get("SARVAM_PACE", ""))
    except ValueError:
        return PACE
    return value if 0.5 <= value <= 2.0 else PACE


def to_pcm(wav, ffmpeg="ffmpeg"):
    """Any audio file's bytes -> 16-bit mono PCM at gemini_tts.RATE."""
    result = subprocess.run([ffmpeg, "-v", "error", "-i", "-", "-ac", "1", "-ar", str(gemini_tts.RATE),
                             "-f", "s16le", "-"], input=wav, capture_output=True, check=True)
    return result.stdout


def request_body(model, speaker, text, pace=PACE):
    return {"text": text, "language_code": LANGUAGE, "model": model, "speaker": speaker, "pace": pace,
            "speech_sample_rate": gemini_tts.RATE, "enable_preprocessing": True, "output_audio_codec": "wav"}


def request_pcm(model, voice, style, text, key, interval=0.0, ffmpeg="ffmpeg", sleep=time.sleep,
                opener=urllib.request.urlopen, pace=PACE):
    """One Sarvam request for a take: raw 16-bit mono PCM at gemini_tts.RATE. `style` is ignored (no prompt)."""
    if not key:
        raise SarvamError("SARVAM_API_KEY is not set (environment or the repo's .env)")
    if len(text) > MAX_CHARS:
        raise SarvamError(f"a Sarvam take is limited to {MAX_CHARS} characters; this one has {len(text)}")
    body = json.dumps(request_body(model, voice, text, pace)).encode("utf-8")
    problem = "no attempt"
    for attempt in range(3):
        request = urllib.request.Request(ENDPOINT, data=body, method="POST",
                                         headers={"api-subscription-key": key, "Content-Type": "application/json"})
        try:
            with opener(request, timeout=300) as response:
                data = json.load(response)
            audio = b"".join(base64.b64decode(part) for part in data.get("audios") or [])
            if audio:
                return to_pcm(audio, ffmpeg)
            problem = "the response held no audio"
        except urllib.error.HTTPError as error:
            detail = error.read().decode("utf-8", "replace").replace(key, "***")[:300]
            if error.code == 402:
                raise SarvamQuotaError("Sarvam credits are spent (HTTP 402); top up or switch NARRATION_ENGINE - "
                                       "cached takes are kept") from None
            if error.code in (400, 401, 403, 404, 422):
                raise SarvamError(f"Sarvam TTS rejected the request (HTTP {error.code}): {detail}") from None
            problem = f"HTTP {error.code}: {detail[:200]}"
        except (ValueError, TypeError, AttributeError):
            problem = "the response was not readable audio"
        except (urllib.error.URLError, OSError) as error:
            problem = f"network error ({str(error).replace(key, '***')[:200]})"
        if attempt < 2:
            sleep(5 * 2 ** attempt)
    raise SarvamError(f"Sarvam TTS failed: {problem}")


def pace_for(pace, environ=None):
    """The pacing settings with the Sarvam model and speaker in the Gemini slots, so takes cache under their own keys.

    Sarvam takes no style prompt; the style slot holds the speed instead, so a new speed is not served from the cache.
    """
    model, speaker = voice(environ)
    return {**pace, "NARRATION_GEMINI_MODEL": model, "NARRATION_GEMINI_VOICE": speaker,
            "NARRATION_STYLE": f"sarvam pace {speed(environ)}",
            "NARRATION_GEMINI_CHUNK_WORDS": min(int(pace["NARRATION_GEMINI_CHUNK_WORDS"]), SARVAM_CHUNK_WORDS),
            "NARRATION_GEMINI_MIN_INTERVAL": 0}


def narrate_items(items, work, ffmpeg, pace, finish=None, rewritten=None):
    """Like gemini_tts.narrate_items, spoken by a Sarvam Bulbul voice."""
    rate = speed()

    def requester(model, voice, style, text, key, interval=0.0):
        return request_pcm(model, voice, style, text, key, interval, ffmpeg=ffmpeg, pace=rate)
    return gemini_tts.narrate_items(items, work, ffmpeg, pace_for(pace), finish=finish, requester=requester,
                                    rewritten=rewritten, key=api_key())
