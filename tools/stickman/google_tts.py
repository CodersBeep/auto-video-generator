"""Narrate with Google Cloud Text-to-Speech (Chirp 3 HD voices), through the same takes, cache and alignment as Gemini.

Chirp 3 HD has Indian English voices (language en-IN) named like the Gemini voices, e.g. en-IN-Chirp3-HD-Orus. Each
month the first million Chirp 3 HD characters are free (a 6-minute episode is about 3,600); past that, Google bills
the Cloud project, so keep a budget alert on it. The voice is chosen by ear from samples: GOOGLE_TTS_VOICE and
GOOGLE_TTS_RATE (environment or the repo's .env) override the defaults below.

The key (GOOGLE_TTS_API_KEY) must be a Google Cloud API key from a project with the Text-to-Speech API enabled; an AI
Studio Gemini key is refused (HTTP 401). For Cloud Gemini, set GOOGLE_CLOUD_PROJECT to use Application Default
Credentials through the gcloud CLI. Cloud Gemini sends NARRATION_STYLE as a separate prompt.
"""
import base64
import json
import subprocess
import time
import urllib.error
import urllib.request

import gemini_tts
import sarvam_tts

ENDPOINT = "https://texttospeech.googleapis.com/v1/text:synthesize"
VOICE = "en-IN-Chirp3-HD-Orus"  # Orus was picked by ear for Gemini on 2026-12-06; confirm from samples
RATE = 0.95  # speaking rate, 0.25-2.0
MAX_BYTES = 5000
GOOGLE_CHUNK_WORDS = 280  # about 1,700 characters


class GoogleTTSError(gemini_tts.GeminiError):
    pass


class GoogleTTSQuotaError(GoogleTTSError, gemini_tts.QuotaError):
    """The project's quota or billing stopped the request (HTTP 429)."""


def api_key(environ=None):
    return sarvam_tts._env(("GOOGLE_TTS_API_KEY",), environ).get("GOOGLE_TTS_API_KEY", "")


def voice(environ=None):
    return sarvam_tts._env(("GOOGLE_TTS_VOICE",), environ).get("GOOGLE_TTS_VOICE") or VOICE


def speed(environ=None):
    """GOOGLE_TTS_RATE when it is a number from 0.5 to 2.0, else RATE."""
    try:
        value = float(sarvam_tts._env(("GOOGLE_TTS_RATE",), environ).get("GOOGLE_TTS_RATE", ""))
    except ValueError:
        return RATE
    return value if 0.5 <= value <= 2.0 else RATE


def language(name):
    """en-IN-Chirp3-HD-Orus -> en-IN."""
    return "-".join(name.split("-")[:2])


def request_body(name, text, rate=RATE):
    return {"input": {"text": text}, "voice": {"languageCode": language(name), "name": name},
            "audioConfig": {"audioEncoding": "LINEAR16", "sampleRateHertz": gemini_tts.RATE, "speakingRate": rate}}


def request_pcm(model, voice, style, text, key, interval=0.0, ffmpeg="ffmpeg", sleep=time.sleep,
                opener=urllib.request.urlopen, rate=RATE, auth_headers=None):
    """Synthesize a take as raw 16-bit mono PCM at gemini_tts.RATE."""
    if not key and not auth_headers:
        raise GoogleTTSError("GOOGLE_TTS_API_KEY is not set (environment or the repo's .env)")
    is_gemini = model.startswith("cloud:")
    limit = 4000 if is_gemini else MAX_BYTES
    if len(text.encode("utf-8")) > limit:
        raise GoogleTTSError(f"a Google take is limited to {limit} bytes")
    payload = request_body(voice, text, rate)
    if is_gemini:
        if len(style.encode("utf-8")) > limit:
            raise GoogleTTSError(f"a Cloud Gemini prompt is limited to {limit} bytes")
        payload["input"]["prompt"] = style
        payload["voice"] = {"languageCode": "en-IN", "name": voice, "modelName": model[len("cloud:"):]}
        del payload["audioConfig"]["speakingRate"]
    body = json.dumps(payload).encode("utf-8")
    problem = "no attempt"
    headers = {"Content-Type": "application/json", **(auth_headers or {"X-Goog-Api-Key": key})}
    for attempt in range(3):
        request = urllib.request.Request(ENDPOINT, data=body, method="POST", headers=headers)
        try:
            with opener(request, timeout=300) as response:
                data = json.load(response)
            audio = base64.b64decode(data.get("audioContent") or "")
            if audio:
                return sarvam_tts.to_pcm(audio, ffmpeg)  # LINEAR16 comes as a WAV file
            problem = "the response held no audio"
        except urllib.error.HTTPError as error:
            detail = error.read().decode("utf-8", "replace")
            detail = (detail.replace(key, "***") if key else detail)[:300]
            if error.code == 429:
                raise GoogleTTSQuotaError("Google TTS quota reached (HTTP 429); cached takes are kept") from None
            if error.code in (400, 401, 403, 404):
                raise GoogleTTSError(f"Google TTS rejected the request (HTTP {error.code}): {detail}") from None
            problem = f"HTTP {error.code}: {detail[:200]}"
        except (ValueError, TypeError, AttributeError):
            problem = "the response was not readable audio"
        except (urllib.error.URLError, OSError) as error:
            detail = str(error)
            problem = f"network error ({(detail.replace(key, '***') if key else detail)[:200]})"
        if attempt < 2:
            sleep(5 * 2 ** attempt)
    raise GoogleTTSError(f"Google TTS failed: {problem}")


def pace_for(pace, environ=None):
    """The pacing settings with the Google voice in the Gemini slots, so takes cache under their own keys."""
    if pace.get("NARRATION_ENGINE") == "google-gemini":
        return {**pace, "NARRATION_GEMINI_MODEL": "cloud:" + pace["NARRATION_GEMINI_MODEL"]}
    return {**pace, "NARRATION_GEMINI_MODEL": "google-chirp3-hd", "NARRATION_GEMINI_VOICE": voice(environ),
            "NARRATION_STYLE": f"google rate {speed(environ)}",
            "NARRATION_GEMINI_CHUNK_WORDS": min(int(pace["NARRATION_GEMINI_CHUNK_WORDS"]), GOOGLE_CHUNK_WORDS),
            "NARRATION_GEMINI_MIN_INTERVAL": 0}


def narrate_items(items, work, ffmpeg, pace, finish=None, rewritten=None):
    """Narrate through Google Cloud Text-to-Speech and align the takes."""
    rate = speed()
    project = sarvam_tts._env(("GOOGLE_CLOUD_PROJECT",)).get("GOOGLE_CLOUD_PROJECT")
    auth_headers = None
    key = api_key()
    if pace.get("NARRATION_ENGINE") == "google-gemini" and project:
        try:
            token = subprocess.run(["gcloud", "auth", "application-default", "print-access-token"],
                                   check=True, capture_output=True, text=True).stdout.strip()
        except (OSError, subprocess.CalledProcessError):
            raise GoogleTTSError("Cloud Gemini authentication failed. Run gcloud auth application-default login.") from None
        auth_headers = {"Authorization": f"Bearer {token}", "X-Goog-User-Project": project}
        key = ""

    def requester(model, voice, style, text, key, interval=0.0):
        return request_pcm(model, voice, style, text, key, interval, ffmpeg=ffmpeg, rate=rate,
                           auth_headers=auth_headers)
    return gemini_tts.narrate_items(items, work, ffmpeg, pace_for(pace), finish=finish, requester=requester,
                                    rewritten=rewritten, key=key)
