"""Google Cloud Gemini narration. The voice and the delivery prompt come from .env (GOOGLE_TTS_VOICE, GOOGLE_TTS_STYLE).

With neither set, narration keeps the Orus voice and the Everest delivery prompt. Myths always keep the storyteller
prompt; GOOGLE_TTS_STYLE is for documentaries, and a documentary with a voice set but no style gets DOCUMENTARY_STYLE.
"""
import argparse
import base64
import hashlib
import io
import json
import os
import re
import subprocess
import time
import urllib.error
import urllib.request
import wave

from functools import lru_cache
from pathlib import Path
from tempfile import NamedTemporaryFile

import align
import narration
import repo_paths

ROOT = Path(__file__).resolve().parents[2]
CACHE = repo_paths.CACHE_ROOT / "tts"
SAMPLE_RATE = 24000

MODEL = "gemini-3.1-flash-tts-preview"
ENDPOINT = "https://texttospeech.googleapis.com/v1/text:synthesize"
VOICE = "Orus"
MYTH_STYLE = ("Narrate this as a warm, deep-voiced Indian storyteller telling an ancient myth in a "
         "documentary, unhurried and intimate, with natural pauses after sentences and a long "
         "dramatic beat before reveals, with a gentle Indian English accent:")
STYLE = MYTH_STYLE
DOCUMENTARY_STYLE = ("Narrate this as a clear, warm female Indian documentary narrator, measured and confident, "
                     "explaining history to a curious audience, with natural pauses after sentences and a gentle "
                     "Indian English accent:")
# An older .env named Cloud TTS voices ("en-IN-Chirp3-HD-Despina"); Gemini takes the bare star name.
CHIRP_PREFIX = re.compile(r"^[a-z]{2,3}-[A-Z]{2}-Chirp3?-HD-", re.I)
CHUNK_WORDS = 380
MAX_BYTES = 4000
MAX_WAIT = 60


class GoogleTTSError(RuntimeError):
    pass


class GoogleTTSQuotaError(GoogleTTSError):
    """The project's quota stopped the request."""


class NarrationBlocked(GoogleTTSError):
    """Gemini declined the submitted narration."""


def _env(names, environ=None):
    """{name: value} for the given names: the repo's .env, then the environment."""
    environ = os.environ if environ is None else environ
    values = {}
    path = repo_paths.ENV_FILE
    if path.is_file():
        for line in path.read_text(encoding="utf-8").splitlines():
            key, separator, value = line.partition("=")
            if separator and key.strip() in names:
                values[key.strip()] = value.strip().strip("\"'")
    values.update({k: v.strip().strip("\"'") for k, v in environ.items() if k in names})
    return values


def voice_and_style(myth=False, environ=None):
    """(Gemini voice name, delivery prompt) for narration, from .env and the environment.

    GOOGLE_TTS_VOICE picks the voice (default Orus). Myths keep MYTH_STYLE. Documentaries use GOOGLE_TTS_STYLE, else
    DOCUMENTARY_STYLE when a voice is set, else MYTH_STYLE, so an untouched .env changes nothing (and keeps the cache).
    """
    config = _env(("GOOGLE_TTS_VOICE", "GOOGLE_TTS_STYLE"), environ)
    voice = CHIRP_PREFIX.sub("", config.get("GOOGLE_TTS_VOICE", "")).strip()
    style = config.get("GOOGLE_TTS_STYLE", "").strip()
    if myth:
        style = MYTH_STYLE
    elif not style:
        style = DOCUMENTARY_STYLE if voice else MYTH_STYLE
    return voice or VOICE, style


ELEVEN_ENDPOINT = "https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=pcm_24000"
ELEVEN_MODEL = "eleven_v4"
ELEVEN_VOICE = "P7vsEyTOpZ6YUTulin8m"  # Tara, picked by the owner from samples on 14 Dec 2026


def engine(myth=False, environ=None):
    """'elevenlabs' when NARRATION_ENGINE=elevenlabs (documentaries only; myths keep Gemini), else 'google'."""
    value = _env(("NARRATION_ENGINE",), environ).get("NARRATION_ENGINE", "").strip().lower()
    return "elevenlabs" if value == "elevenlabs" and not myth else "google"


def eleven_settings(environ=None):
    """(model, voice id, API key) from ELEVENLABS_MODEL, ELEVENLABS_VOICE_ID and ELEVENLABS_API_KEY."""
    config = _env(("ELEVENLABS_MODEL", "ELEVENLABS_VOICE_ID", "ELEVENLABS_API_KEY"), environ)
    return (config.get("ELEVENLABS_MODEL") or ELEVEN_MODEL, config.get("ELEVENLABS_VOICE_ID") or ELEVEN_VOICE,
            config.get("ELEVENLABS_API_KEY", ""))


def eleven_request_pcm(text, *, model, voice, key, sleep=time.sleep, opener=urllib.request.urlopen):
    """Mono 24 kHz 16-bit PCM for text from ElevenLabs text-to-speech (paid: it spends the plan's credits)."""
    if not key:
        raise GoogleTTSError("NARRATION_ENGINE=elevenlabs needs ELEVENLABS_API_KEY in .env")
    body = json.dumps({"text": text, "model_id": model}).encode("utf-8")
    problem = "the response contained no audio"
    for attempt in range(3):
        request = urllib.request.Request(ELEVEN_ENDPOINT.format(voice=voice), data=body, method="POST",
                                         headers={"Content-Type": "application/json", "xi-api-key": key,
                                                  "Accept": "audio/pcm"})
        try:
            with opener(request, timeout=300) as response:
                pcm = response.read()
            if len(pcm) > 1000:
                return pcm[:len(pcm) // 2 * 2]
        except urllib.error.HTTPError as error:
            detail = error.read().decode("utf-8", "replace")
            if error.code == 429 or "quota_exceeded" in detail:
                if "quota_exceeded" in detail:
                    raise GoogleTTSQuotaError(f"ElevenLabs credits ran out: {detail[:300]}") from None
                problem = "HTTP 429"
            elif error.code in (400, 401, 403, 404, 422):
                raise GoogleTTSError(f"ElevenLabs rejected the request (HTTP {error.code}): {detail[:300]}") from None
            else:
                problem = f"HTTP {error.code}"
        except (urllib.error.URLError, OSError) as error:
            problem = f"network error ({type(error).__name__})"
        if attempt < 2:
            sleep(5 * (attempt + 1))
    raise GoogleTTSError(f"ElevenLabs TTS failed: {problem}")


def speaking_rate(environ=None):
    """GOOGLE_TTS_RATE as Cloud TTS speakingRate (0.25 to 4), or None when unset, unreadable or 1 (the voice's own
    speed). Until 14 Dec 2026 the pipeline ignored this setting, so takes made before then are at speed 1."""
    value = _env(("GOOGLE_TTS_RATE",), environ).get("GOOGLE_TTS_RATE", "").strip()
    try:
        rate = round(min(4.0, max(0.25, float(value))), 3)
    except ValueError:
        return None
    return None if rate == 1 else rate


@lru_cache(maxsize=1)
def cloud_auth():
    config = _env(("GOOGLE_CLOUD_PROJECT", "GOOGLE_APPLICATION_CREDENTIALS"))
    project = config.get("GOOGLE_CLOUD_PROJECT")
    credentials_file = config.get("GOOGLE_APPLICATION_CREDENTIALS")
    try:
        import google.auth
        from google.auth.transport.requests import Request
    except ImportError:
        if not project:
            raise GoogleTTSError("Set GOOGLE_CLOUD_PROJECT to the Cloud Text-to-Speech project") from None
        try:
            token = subprocess.run(
                ["gcloud", "auth", "application-default", "print-access-token"],
                check=True, capture_output=True, text=True, timeout=45,
                env={**os.environ, "GOOGLE_APPLICATION_CREDENTIALS": credentials_file} if credentials_file else None,
            ).stdout.strip()
        except (OSError, subprocess.SubprocessError):
            raise GoogleTTSError("Cloud authentication failed. Configure Google Application Default Credentials.") from None
        return lambda: {"Authorization": f"Bearer {token}", "X-Goog-User-Project": project}

    from google.auth.exceptions import GoogleAuthError

    scopes = ["https://www.googleapis.com/auth/cloud-platform"]
    try:
        if credentials_file:
            credentials, detected_project = google.auth.load_credentials_from_file(credentials_file, scopes=scopes)
        else:
            credentials, detected_project = google.auth.default(scopes=scopes)
    except (GoogleAuthError, OSError, ValueError):
        raise GoogleTTSError("Cloud authentication failed. Configure Google Application Default Credentials.") from None
    project = project or getattr(credentials, "quota_project_id", None) or detected_project
    if not project:
        raise GoogleTTSError("Set GOOGLE_CLOUD_PROJECT to the Cloud Text-to-Speech project")

    def headers():
        values = {}
        try:
            credentials.before_request(Request(), "POST", ENDPOINT, values)
        except GoogleAuthError:
            raise GoogleTTSError("Google Cloud credentials could not be refreshed") from None
        values["x-goog-user-project"] = project
        return values

    return headers


def request_body(text, voice=VOICE, style=STYLE, rate=None):
    audio = {"audioEncoding": "LINEAR16", "sampleRateHertz": SAMPLE_RATE}
    if rate is not None:
        audio["speakingRate"] = rate
    return {
        "input": {"prompt": style, "text": text},
        "voice": {"languageCode": "en-IN", "name": voice, "modelName": MODEL},
        "audioConfig": audio,
    }


def retry_seconds(headers, body):
    """Seconds the server asks us to wait: Retry-After, else the retryDelay in the error details, else None."""
    value = (headers or {}).get("Retry-After")
    try:
        if value:
            return float(value)
    except ValueError:
        pass
    match = re.search(r'"retryDelay"\s*:\s*"([\d.]+)s"', body or "")
    return float(match[1]) if match else None


def quota_message(body, delay):
    try:
        details = json.loads(body)["error"].get("details", [])
    except (ValueError, KeyError, TypeError):
        details = []
    limits = sorted({violation["quotaId"] for detail in details for violation in detail.get("violations", [])
                     if violation.get("quotaId")})
    limit = f" ({', '.join(limits)})" if limits else ""
    retry = f" Google suggested retrying after {delay:g} seconds." if delay is not None else ""
    return f"Gemini narration quota reached{limit}.{retry} Cached audio is available for a retry."


def request_pcm(text, *, sleep=time.sleep, opener=urllib.request.urlopen, auth_headers=None, voice=VOICE, style=STYLE,
                rate=None):
    """Generate mono 24 kHz PCM with Gemini on Google Cloud Text-to-Speech."""
    body = json.dumps(request_body(text, voice, style, rate)).encode("utf-8")
    headers = auth_headers or cloud_auth()
    waited = False
    problem = "the response contained no audio"
    for attempt in range(3):
        request = urllib.request.Request(ENDPOINT, data=body, method="POST",
                                         headers={"Content-Type": "application/json", **headers()})
        try:
            with opener(request, timeout=300) as response:
                data = json.load(response)
            if data.get("audioContent"):
                with wave.open(io.BytesIO(base64.b64decode(data["audioContent"])), "rb") as audio:
                    if (audio.getnchannels(), audio.getsampwidth(), audio.getframerate()) != (1, 2, SAMPLE_RATE):
                        raise GoogleTTSError("Google Cloud returned an unexpected audio format")
                    pcm = audio.readframes(audio.getnframes())
                if pcm:
                    return pcm
        except urllib.error.HTTPError as error:
            detail = error.read().decode("utf-8", "replace")
            if error.code == 429:
                delay = retry_seconds(error.headers, detail)
                if waited or (delay is not None and delay > MAX_WAIT):
                    raise GoogleTTSQuotaError(quota_message(detail, delay)) from None
                waited = True
                sleep(min(MAX_WAIT, delay if delay is not None else MAX_WAIT))
                continue
            if error.code == 400 and re.search(r"\b(?:blocked|safety)\b", detail, re.I):
                raise NarrationBlocked("Google Cloud rejected this batch on content grounds") from None
            if error.code in (400, 401, 403, 404):
                raise GoogleTTSError(f"Cloud Gemini rejected the request (HTTP {error.code}): {detail[:300]}") from None
            problem = f"HTTP {error.code}"
        except (ValueError, TypeError, EOFError, wave.Error):
            problem = "the response was not readable WAV audio"
        except (urllib.error.URLError, OSError) as error:
            problem = f"network error ({type(error).__name__})"
        if attempt < 2:
            sleep(5 * (attempt + 1))
    raise GoogleTTSError(f"Cloud Gemini TTS failed: {problem}")


def cache_key(model, voice, style, text, rate=None):
    """The take's cache name. A speaking rate joins the key only when set, so takes made at speed 1 keep their names."""
    payload = json.dumps([model, voice, style, text] + ([] if rate is None else [rate]), ensure_ascii=False)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:32]


def chunk_items(items, max_words, joined=()):
    """Pack [(key, text)] in order into requests of at most max_words words, never splitting an item.

    Items with a key in joined stay with the preceding item, even when that line exceeds max_words.
    Returns a list of lists of (key, text).
    """
    chunks, current, words, size = [], [], 0, 0
    groups = []
    for key, text in items:
        if groups and key in joined:
            groups[-1].append((key, text))
        else:
            groups.append([(key, text)])
    for group in groups:
        line = " ".join(text for _, text in group)
        count = len(line.split())
        byte_count = len(line.encode("utf-8"))
        if current and (words + count > max_words or size + 2 + byte_count > MAX_BYTES):
            chunks.append(current)
            current, words, size = [], 0, 0
        size += byte_count + (2 if current else 0)
        current.extend(group)
        words += count
    if current:
        chunks.append(current)
    return chunks


def squeeze(words, quiet, starts, line_limit, default, to=None, snap=None, spoken=None):
    """Shorten the audio's own over-long silences: ([(from, to)] to keep, the words moved to match).

    `quiet` is [(start, end)] of detected silences; one that lies at a line start (the first word of a line, from
    `starts`, begins near it) may last `line_limit` seconds and is cut down to that. Any other silence (a pause inside
    a line) is left alone up to `default` seconds; a longer one is cut down to `to` (default: to `default`). A cut
    keeps the silence's first and last half and loses the middle. `snap` moves each cut edge (a time) to a zero
    crossing of the audio. `to` is None for the last piece (to the end of the audio). `spoken` (sentence, comma) caps
    a pause inside a line by the word before it: a sentence's end, or anything else; 0 leaves it to `default`.
    """
    cuts = []
    for low, high in quiet:
        if any(low - .4 <= words[i][0] <= high + .4 for i in starts):
            limit = keep = line_limit
        else:
            limit, keep = default, default if to is None else min(to, default)
            before = [w for a, _, w in words if a < (low + high) / 2]
            cap = spoken[0 if before[-1].rstrip("\"'”’)").endswith((".", "?", "!", "…")) else 1] if spoken and before else 0
            if cap:
                limit = keep = cap
        if high - low > limit + 1e-6:
            a, b = low + keep / 2, high - keep / 2
            if snap:
                a, b = snap(a), snap(b)
            if b > a:
                cuts.append((a, b))

    def moved(t):
        return t - sum(max(0.0, min(t, b) - a) for a, b in cuts)

    keep, cursor = [], 0.0
    for a, b in cuts:
        keep.append((cursor, a))
        cursor = b
    return keep + [(cursor, None)], [[round(moved(a), 3), round(moved(b), 3), w] for a, b, w in words]


def snapper(path):
    """A function moving a time in a mono 16-bit WAV to its nearest zero crossing (unchanged if unreadable)."""
    pcm = narration.read_pcm(path)
    if pcm is None:
        return None
    samples, rate = pcm
    reach = max(1, round(narration.SNAP_REACH * rate))
    return lambda t: narration.zero_crossing(samples, round(t * rate), reach) / rate


def squeeze_audio(ffmpeg, source, words, quiet, starts, line_limit, default, out, to=None, spoken=None):
    """Write `source` with its over-long silences shortened to `out`; returns the words moved to match. Each join
    lands on zero crossings inside the silence, so it leaves no step."""
    keep, shifted = squeeze(words, quiet, starts, line_limit, default, to, snapper(source), spoken)
    if len(keep) == 1:
        subprocess.run([ffmpeg, "-v", "error", "-y", "-i", str(source), "-c:a", "pcm_s16le", str(out)], check=True)
        return words
    graph = []
    for i, (a, b) in enumerate(keep):
        end = f":end={b:.6f}" if b is not None else ""
        graph.append(f"[0:a]atrim=start={a:.6f}{end},asetpts=PTS-STARTPTS[s{i}]")
    graph.append("".join(f"[s{i}]" for i in range(len(keep))) + f"concat=n={len(keep)}:v=0:a=1[out]")
    subprocess.run([ffmpeg, "-v", "error", "-y", "-i", str(source), "-filter_complex", ";".join(graph),
                    "-map", "[out]", "-c:a", "pcm_s16le", str(out)], check=True)
    return shifted


def refine_cuts(cuts, quiet, reach=.8):
    """Move each inner cut to the middle of the real silence nearest to it (within `reach` seconds).

    Word times from the recogniser are good to about a tenth of a second, which is enough to find the pause between
    two lines but not to cut inside it; the audio's own silences are exact.
    """
    out = list(cuts)
    for i in range(1, len(cuts) - 1):
        near = [(abs((a + b) / 2 - cuts[i]), (a + b) / 2) for a, b in quiet
                if b - a >= .12 and abs((a + b) / 2 - cuts[i]) <= reach]
        if near:
            out[i] = round(min(near)[1], 3)
    return out if all(a < b for a, b in zip(out, out[1:])) else list(cuts)


def write_cache(path, data):
    temporary = NamedTemporaryFile(dir=path.parent, delete=False)
    temporary_path = Path(temporary.name)
    try:
        with temporary:
            temporary.write(data)
        temporary_path.replace(path)
    finally:
        temporary_path.unlink(missing_ok=True)


def take_for(text, ffmpeg, work, name, aligner=None, requester=None, *, voice=VOICE, style=STYLE, rate=None,
             eleven=None):
    """(wav path, words) for one take of narration text, from the cache or one request. Words are unsqueezed.

    The voice and style are part of the cache key, so a new voice records new narration. `eleven` is
    (model, voice id, key) to record with ElevenLabs instead of Gemini."""
    CACHE.mkdir(parents=True, exist_ok=True)
    if eleven:
        model, voice_id, key = eleven
        stem = CACHE / cache_key("elevenlabs:" + model, voice_id, "", text)
        if requester is None:
            def requester(part):
                return eleven_request_pcm(part, model=model, voice=voice_id, key=key)
    else:
        stem = CACHE / cache_key("cloud:" + MODEL, voice, style, text, rate)
    pcm_path, words_path = stem.with_suffix(".pcm"), stem.with_suffix(".words.json")
    if not pcm_path.is_file():
        blocked_path = stem.with_suffix(".blocked")
        if blocked_path.is_file():
            raise NarrationBlocked("Gemini rejected this batch in an earlier render")
        try:
            pcm = synthesize(text, requester, voice=voice, style=style, rate=rate)
        except NarrationBlocked:
            write_cache(blocked_path, b"blocked")
            raise
        write_cache(pcm_path, pcm)
    wav = Path(work) / f"{name}.wav"
    # Level the takes alike (the loudness of each request varies); the voice is mixed again later.
    subprocess.run([ffmpeg, "-v", "error", "-y", "-f", "s16le", "-ar", str(SAMPLE_RATE), "-ac", "1", "-i", str(pcm_path),
                    "-af", "loudnorm=I=-16:TP=-1.5", "-ar", str(SAMPLE_RATE), "-c:a", "pcm_s16le", str(wav)], check=True)
    words = None
    if words_path.is_file():
        try:
            words = json.loads(words_path.read_text(encoding="utf-8"))
        except ValueError:
            words = None
    if words is None or len(words) != len(text.split()):
        words = (aligner or align.align)(text, wav)
        words = align.snap_words(words, align.silences(ffmpeg, wav))
        write_cache(words_path, json.dumps(words, ensure_ascii=False).encode("utf-8"))
    return wav, words


CUT_LEAD = 1.5 / 24  # seconds a picture cut inside a line comes before its first word (plan 4: cut on the sound)


def narrate_items(items, work, ffmpeg, pace, finish=None, *, aligner=None, requester=None, probe=None, joined=(), cut_durations=None, slices=None,
                  myth=False):
    """Narrate each batch once and return its aligned WAV clips by item key: {key: (path, words)}.

    The clips are slices of one take per batch, cut at zero crossings inside the silences between lines with a short
    fade (narration.slice_audio). They feed captions, levels and lengths; the mix lays each line's take whole.

    `myth` keeps the storyteller prompt; otherwise the documentary voice and style from .env apply (voice_and_style).

    `cut_durations` receives each item's slice length; `slices` receives (take path, start, end) for each item, so a
    caller can cut the take again at other times (slot_timing.rebalance_lines)."""
    work = Path(work)
    work.mkdir(parents=True, exist_ok=True)
    out = {}
    voice, style = voice_and_style(myth)
    rate = None if myth else speaking_rate()
    eleven = eleven_settings() if engine(myth) == "elevenlabs" else None

    def build(chunk, wav, words, number):
        counts = [len(t.split()) for _, t in chunk]
        firsts = [sum(counts[:i]) for i in range(len(counts))]
        # A line start keeps a short natural beat (the picture adds its own hold). A pause inside a line longer than
        # NARRATION_PAUSE_LIMIT is cut down to NARRATION_PAUSE_TO; shorter ones are left as the voice made them.
        line_limit = max(.1, pace["NARRATION_LINE_GAP"] / 2)
        squeezed = work / f"google-take-{number}-tight.wav"
        words = squeeze_audio(ffmpeg, wav, words, align.silences(ffmpeg, wav), [f for (key, _), f in zip(chunk, firsts) if f and key not in joined], line_limit,
                              pace["NARRATION_PAUSE_LIMIT"], squeezed, pace["NARRATION_PAUSE_TO"],
                              None if myth else (pace["NARRATION_SENTENCE_LIMIT"], pace["NARRATION_COMMA_LIMIT"]))
        length = (probe or _probe)(ffmpeg, squeezed)
        quiet = align.silences(ffmpeg, squeezed)
        words = align.snap_words(words, quiet)
        cuts = refine_cuts(narration.cut_times(words, firsts, length), quiet)
        for i, ((key, _), first) in enumerate(zip(chunk, firsts)):
            if i and key in joined:
                # A picture cut inside a line lands 1 to 2 frames before its first word, never inside the word before.
                cuts[i] = max(words[first - 1][1] if first else 0.0, words[first][0] - CUT_LEAD)
        cuts = narration.snap_cuts(squeezed, cuts)  # every cut on a zero crossing, so a slice edge has no step
        if cut_durations is not None:
            cut_durations.update({key: cuts[i + 1] - cuts[i] for i, (key, _) in enumerate(chunk)})
        if slices is not None:
            slices.update({key: (squeezed, cuts[i], cuts[i + 1]) for i, (key, _) in enumerate(chunk)})
        words = [[max(a, cuts[i]), max(b, cuts[i]), w] for i, (first, end) in enumerate(zip(firsts, firsts[1:] + [len(words)]))
                 for a, b, w in words[first:end]]
        paths = [work / f"voice-{k}.wav" for k, _ in chunk]
        narration.slice_audio(ffmpeg, squeezed, cuts, paths)
        for (k, t), path, shot_words in zip(chunk, paths, narration.slice_words(words, firsts, cuts)):
            out[k] = (path, shot_words)
            if finish:
                finish(t, path, shot_words)

    number = 0

    def render_chunk(chunk):
        nonlocal number
        number += 1
        text = chunk[0][1] + "".join((" " if key in joined else "\n\n") + part for key, part in chunk[1:])
        try:
            wav, words = take_for(text, ffmpeg, work, f"google-take-{number}", aligner, requester, voice=voice, style=style,
                                   rate=rate, **({"eleven": eleven} if eleven else {}))
        except NarrationBlocked as error:
            if len(chunk) == 1:
                raise NarrationBlocked(f"Gemini rejected narration for item {chunk[0][0]}: {error}") from None
            starts = [i for i, (key, _) in enumerate(chunk) if i and key not in joined]
            if not starts:
                raise
            midpoint = min(starts, key=lambda i: abs(i - len(chunk) / 2))
            render_chunk(chunk[:midpoint])
            render_chunk(chunk[midpoint:])
            return
        build(chunk, wav, words, number)

    value = _env(("NARRATION_GEMINI_CHUNK_WORDS",)).get("NARRATION_GEMINI_CHUNK_WORDS", "")
    try:
        chunk_words = int(value)
    except ValueError:
        chunk_words = CHUNK_WORDS
    for chunk in chunk_items([(k, t.strip()) for k, t in items if t and t.strip()], max(1, chunk_words), joined):
        render_chunk(chunk)
    return out


def _probe(ffmpeg, path):
    """Duration of an audio file in seconds (ffmpeg's own probe: no ffprobe needed)."""
    done = subprocess.run([ffmpeg, "-i", str(path), "-f", "null", "-"], capture_output=True, text=True)
    match = re.findall(r"time=(\d+):(\d+):([\d.]+)", done.stderr)
    h, m, s = match[-1]
    return int(h) * 3600 + int(m) * 60 + float(s)


def text_parts(text):
    """Split long scripts at whitespace before the request gets too long."""
    while len(text.encode("utf-8")) > MAX_BYTES:
        prefix = text.encode("utf-8")[:MAX_BYTES].decode("utf-8", errors="ignore")
        boundary = max((i for i, char in enumerate(prefix) if char.isspace()), default=len(prefix)) or len(prefix)
        yield text[:boundary].rstrip()
        text = text[boundary:].lstrip()
    if text:
        yield text


def synthesize(text, requester=None, *, voice=VOICE, style=STYLE, rate=None):
    if requester is None:
        def requester(part):
            return request_pcm(part, voice=voice, style=style, rate=rate)
    return b"".join(requester(part) for part in text_parts(text))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--file", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--myth", action="store_true", help="keep the myth storyteller prompt")
    args = parser.parse_args()
    text = args.file.read_text(encoding="utf-8").strip()
    if not text:
        parser.error("narration text is empty")
    try:
        voice, style = voice_and_style(args.myth)
        pcm = synthesize(text, voice=voice, style=style, rate=None if args.myth else speaking_rate())
        subprocess.run([args.ffmpeg, "-v", "error", "-y", "-f", "s16le", "-ar", str(SAMPLE_RATE),
                        "-ac", "1", "-i", "-", "-c:a", "libmp3lame", str(args.output)],
                       input=pcm, check=True)
    except (GoogleTTSError, OSError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"{error}\n")


if __name__ == "__main__":
    main()
