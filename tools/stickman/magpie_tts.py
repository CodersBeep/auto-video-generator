"""Narrate with NVIDIA Magpie TTS (hosted on build.nvidia.com), through the same takes, cache and alignment as Gemini.

The user picked the voice by ear on 2026-12-07: Magpie-Multilingual EN-US Leo, Calm style, as it comes out (no
slowing). Magpie takes no style prompt, so NARRATION_STYLE is not sent. Each take is one gRPC request (at most
2,000 characters, so takes are kept to MAGPIE_CHUNK_WORDS words); the key is the NVIDIA key in the repo's .env.
"""
import os
import subprocess

import gemini_tts

SERVER = "grpc.nvcf.nvidia.com:443"
FUNCTION_ID = "877104f7-e885-42b9-8de8-f6e4c6303969"  # ai-magpie-tts-multilingual on NVCF
MODEL = "magpie-tts-multilingual"
VOICE = "EN-US.Leo.Calm"
LANGUAGE = "en-US"
SOURCE_RATE = 22050  # a Magpie rate; resampled to gemini_tts.RATE (24 kHz is not one of Magpie's rates)
MAX_CHARS = 2000
MAGPIE_CHUNK_WORDS = 120  # about 50 s, about 2 MB of 22 kHz audio: under gRPC's 4 MB reply limit


class MagpieError(gemini_tts.GeminiError):
    pass


def api_key(environ=None):
    """The NVIDIA key (nvapi-...): NVIDIA_API_KEY, else the script-generation key when it is an NVIDIA one."""
    environ = os.environ if environ is None else environ
    values = {}
    path = gemini_tts.ROOT / ".env"
    if path.is_file():
        for line in path.read_text(encoding="utf-8").splitlines():
            key, separator, value = line.partition("=")
            if separator:
                values[key.strip()] = value.strip().strip("\"'")
    values.update({k: v.strip().strip("\"'") for k, v in environ.items()
                   if k in ("NVIDIA_API_KEY", "SCRIPT_GENERATION_API_KEY")})
    for name in ("NVIDIA_API_KEY", "SCRIPT_GENERATION_API_KEY"):
        if values.get(name, "").startswith("nvapi-"):
            return values[name]
    return ""


def resample(pcm, ffmpeg="ffmpeg"):
    """16-bit mono PCM at SOURCE_RATE -> 16-bit mono PCM at gemini_tts.RATE."""
    result = subprocess.run([ffmpeg, "-v", "error", "-f", "s16le", "-ar", str(SOURCE_RATE), "-ac", "1", "-i", "-",
                             "-ar", str(gemini_tts.RATE), "-f", "s16le", "-"], input=pcm, capture_output=True, check=True)
    return result.stdout


def request_pcm(model, voice, style, text, key, interval=0.0, synthesize=None, ffmpeg="ffmpeg"):
    """One Magpie request for a take: raw 16-bit mono PCM at gemini_tts.RATE. `style` is ignored (no prompt)."""
    if not key:
        raise MagpieError("no NVIDIA key (NVIDIA_API_KEY or an nvapi- SCRIPT_GENERATION_API_KEY in the repo's .env)")
    if len(text) > MAX_CHARS:
        raise MagpieError(f"a Magpie take is limited to {MAX_CHARS} characters; this one has {len(text)}")
    if synthesize is None:
        import riva.client

        auth = riva.client.Auth(uri=SERVER, use_ssl=True,
                                metadata_args=[["function-id", FUNCTION_ID], ["authorization", f"Bearer {key}"]])
        service = riva.client.SpeechSynthesisService(auth)

        def synthesize(words):
            return service.synthesize(words, voice_name=f"Magpie-Multilingual.{voice}", language_code=LANGUAGE,
                                      sample_rate_hz=SOURCE_RATE).audio
    last = None
    for _ in range(3):
        try:
            audio = synthesize(text)
        except Exception as error:  # gRPC errors carry no stable type across client versions
            last = str(error).replace(key, "***")[:300]
            continue
        if audio:
            return resample(audio, ffmpeg)
        last = "the response held no audio"
    raise MagpieError(f"Magpie TTS failed: {last}")


def pace_for(pace):
    """The pacing settings with the Magpie model and voice in the Gemini slots, so takes cache under their own keys."""
    return {**pace, "NARRATION_GEMINI_MODEL": MODEL, "NARRATION_GEMINI_VOICE": VOICE, "NARRATION_STYLE": "",
            "NARRATION_GEMINI_CHUNK_WORDS": min(int(pace["NARRATION_GEMINI_CHUNK_WORDS"]), MAGPIE_CHUNK_WORDS),
            "NARRATION_GEMINI_MIN_INTERVAL": 0}


def narrate_items(items, work, ffmpeg, pace, finish=None, rewritten=None):
    """Like gemini_tts.narrate_items, spoken by Magpie Leo."""
    def requester(model, voice, style, text, key, interval=0.0):
        return request_pcm(model, voice, style, text, key, interval, ffmpeg=ffmpeg)
    return gemini_tts.narrate_items(items, work, ffmpeg, pace_for(pace), finish=finish, requester=requester,
                                    rewritten=rewritten, key=api_key())
