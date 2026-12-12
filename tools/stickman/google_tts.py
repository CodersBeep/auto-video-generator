"""Google Cloud Chirp narration with cached takes and local word alignment."""
import argparse
import base64
import hashlib
import json
import os
import re
import subprocess
import time
import urllib.error
import urllib.request

from pathlib import Path
from tempfile import NamedTemporaryFile

import align
import narration

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "storage" / "cache" / "tts"
SAMPLE_RATE = 24000

ENDPOINT = "https://texttospeech.googleapis.com/v1/text:synthesize"
VOICE = "en-IN-Chirp3-HD-Orus"
RATE = 0.95  # speaking rate, 0.25-2.0
MAX_BYTES = 5000
GOOGLE_CHUNK_WORDS = 280  # about 1,700 characters


class GoogleTTSError(RuntimeError):
    pass


class GoogleTTSQuotaError(GoogleTTSError):
    """The project's quota or billing stopped the request (HTTP 429)."""


def _env(names, environ=None):
    """{name: value} for the given names: the repo's .env, then the environment."""
    environ = os.environ if environ is None else environ
    values = {}
    path = ROOT / ".env"
    if path.is_file():
        for line in path.read_text(encoding="utf-8").splitlines():
            key, separator, value = line.partition("=")
            if separator and key.strip() in names:
                values[key.strip()] = value.strip().strip("\"'")
    values.update({k: v.strip().strip("\"'") for k, v in environ.items() if k in names})
    return values


def api_key(environ=None):
    return _env(("GOOGLE_TTS_API_KEY",), environ).get("GOOGLE_TTS_API_KEY", "")


def voice(environ=None):
    return _env(("GOOGLE_TTS_VOICE",), environ).get("GOOGLE_TTS_VOICE") or VOICE


def speed(environ=None, default=RATE):
    """GOOGLE_TTS_RATE when it is a number from 0.5 to 2.0, else the supplied default."""
    try:
        value = float(_env(("GOOGLE_TTS_RATE",), environ).get("GOOGLE_TTS_RATE", ""))
    except ValueError:
        return default
    return value if 0.5 <= value <= 2.0 else default


def language(name):
    """en-IN-Chirp3-HD-Orus -> en-IN."""
    return "-".join(name.split("-")[:2])


def request_body(name, text, rate=RATE):
    return {"input": {"text": text}, "voice": {"languageCode": language(name), "name": name},
            "audioConfig": {"audioEncoding": "LINEAR16", "sampleRateHertz": SAMPLE_RATE, "speakingRate": rate}}


def request_pcm(voice, text, key, *, ffmpeg="ffmpeg", sleep=time.sleep,
                opener=urllib.request.urlopen, rate=RATE):
    """Synthesize raw 16-bit mono PCM at SAMPLE_RATE."""
    if not key:
        raise GoogleTTSError("GOOGLE_TTS_API_KEY is not set (environment or the repo's .env)")
    if len(text.encode("utf-8")) > MAX_BYTES:
        raise GoogleTTSError(f"a Google take is limited to {MAX_BYTES} bytes")
    payload = request_body(voice, text, rate)
    body = json.dumps(payload).encode("utf-8")
    problem = "no attempt"
    headers = {"Content-Type": "application/json", "X-Goog-Api-Key": key}
    for attempt in range(3):
        request = urllib.request.Request(ENDPOINT, data=body, method="POST", headers=headers)
        try:
            with opener(request, timeout=300) as response:
                data = json.load(response)
            audio = base64.b64decode(data.get("audioContent") or "")
            if audio:
                result = subprocess.run([ffmpeg, "-v", "error", "-i", "-", "-ac", "1",
                                         "-ar", str(SAMPLE_RATE), "-f", "s16le", "-"],
                                        input=audio, capture_output=True, check=True)
                if result.stdout:
                    return result.stdout
            problem = "the response held no audio"
        except urllib.error.HTTPError as error:
            detail = error.read().decode("utf-8", "replace")
            detail = scrub(detail, key)[:300]
            if error.code == 429:
                raise GoogleTTSQuotaError("Google TTS quota reached (HTTP 429); cached takes are kept") from None
            if error.code in (400, 401, 403, 404):
                raise GoogleTTSError(f"Google TTS rejected the request (HTTP {error.code}): {detail}") from None
            problem = f"HTTP {error.code}: {detail[:200]}"
        except (ValueError, TypeError, AttributeError):
            problem = "the response was not readable audio"
        except (urllib.error.URLError, OSError) as error:
            problem = f"network error ({scrub(error, key)[:200]})"
        if attempt < 2:
            sleep(5 * 2 ** attempt)
    raise GoogleTTSError(f"Google TTS failed: {problem}")


def scrub(text, key):
    """The text with the key (and anything shaped like a Google API key) removed."""
    text = str(text)
    if key:
        text = text.replace(key, "***")
    return re.sub(r"AIza[0-9A-Za-z_\-]{20,}", "***", text)


def cache_key(model, voice, style, text):
    payload = json.dumps([model, voice, style, text], ensure_ascii=False)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:32]


def chunk_items(items, max_words):
    """Pack [(key, text)] in order into requests of at most max_words words, never splitting an item.

    An item longer than max_words is a request of its own. Returns a list of lists of (key, text).
    """
    chunks, current, words, size = [], [], 0, 0
    for key, text in items:
        count = len(text.split())
        byte_count = len(text.encode("utf-8"))
        if current and (words + count > max_words or size + 2 + byte_count > MAX_BYTES):
            chunks.append(current)
            current, words, size = [], 0, 0
        size += byte_count + (2 if current else 0)
        current.append((key, text))
        words += count
    if current:
        chunks.append(current)
    return chunks


def squeeze(words, quiet, starts, line_limit, default):
    """Shorten the audio's own over-long silences: ([(from, to)] to keep, the words moved to match).

    `quiet` is [(start, end)] of detected silences; one that lies at a line start (the first word of a line, from
    `starts`, begins near it) may last `line_limit` seconds, any other `default`. A longer silence keeps its first
    and last half-allowance and loses the middle. `to` is None for the last piece (to the end of the audio).
    """
    cuts = []
    for low, high in quiet:
        allowed = line_limit if any(low - .4 <= words[i][0] <= high + .4 for i in starts) else default
        if high - low > allowed:
            cuts.append((low + allowed / 2, high - allowed / 2))

    def moved(t):
        return t - sum(max(0.0, min(t, b) - a) for a, b in cuts)

    keep, cursor = [], 0.0
    for a, b in cuts:
        keep.append((cursor, a))
        cursor = b
    return keep + [(cursor, None)], [[round(moved(a), 3), round(moved(b), 3), w] for a, b, w in words]


def squeeze_audio(ffmpeg, source, words, quiet, starts, line_limit, default, out):
    """Write `source` with its over-long silences shortened to `out`; returns the words moved to match."""
    keep, shifted = squeeze(words, quiet, starts, line_limit, default)
    if len(keep) == 1:
        subprocess.run([ffmpeg, "-v", "error", "-y", "-i", str(source), "-c:a", "pcm_s16le", str(out)], check=True)
        return words
    graph = []
    for i, (a, b) in enumerate(keep):
        end = f":end={b:.4f}" if b is not None else ""
        graph.append(f"[0:a]atrim=start={a:.4f}{end},asetpts=PTS-STARTPTS[s{i}]")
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


def take_for(text, voice_name, rate, key, ffmpeg, work, name, aligner=None, requester=None):
    """(wav path, words) for one take of narration text, from the cache or one request. Words are unsqueezed."""
    CACHE.mkdir(parents=True, exist_ok=True)
    stem = CACHE / cache_key("google-chirp3-hd", voice_name, f"google rate {rate}", text)
    pcm_path, words_path = stem.with_suffix(".pcm"), stem.with_suffix(".words.json")
    if not pcm_path.is_file():
        pcm = synthesize(text, voice_name, rate, key, ffmpeg, requester)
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


def narrate_items(items, work, ffmpeg, pace, finish=None, *, aligner=None, requester=None, probe=None, topic_rate=RATE):
    """Narrate each batch once and return its aligned MP3 clips by item key."""
    key, voice_name, rate = api_key(), voice(), speed(default=topic_rate)
    work = Path(work)
    work.mkdir(parents=True, exist_ok=True)
    out = {}

    def build(chunk, wav, words, number):
        counts = [len(t.split()) for _, t in chunk]
        firsts = [sum(counts[:i]) for i in range(len(counts))]
        # A line start keeps a short natural beat (the picture adds its own hold); other pauses are capped.
        line_limit = max(.1, pace["NARRATION_LINE_GAP"] / 2)
        squeezed = work / f"google-take-{number}-tight.wav"
        words = squeeze_audio(ffmpeg, wav, words, align.silences(ffmpeg, wav), [f for f in firsts if f], line_limit,
                              pace["NARRATION_MAX_PAUSE"], squeezed)
        length = (probe or _probe)(ffmpeg, squeezed)
        quiet = align.silences(ffmpeg, squeezed)
        words = align.snap_words(words, quiet)
        cuts = refine_cuts(narration.cut_times(words, firsts, length), quiet)
        words = [[max(a, cuts[i]), max(b, cuts[i]), w] for i, (first, end) in enumerate(zip(firsts, firsts[1:] + [len(words)]))
                 for a, b, w in words[first:end]]
        paths = [work / f"voice-{k}.mp3" for k, _ in chunk]
        narration.slice_audio(ffmpeg, squeezed, cuts, paths)
        for (k, t), path, shot_words in zip(chunk, paths, narration.slice_words(words, firsts, cuts)):
            out[k] = (path, shot_words)
            if finish:
                finish(t, path, shot_words)

    chunks = chunk_items([(k, t.strip()) for k, t in items if t and t.strip()], GOOGLE_CHUNK_WORDS)
    for number, chunk in enumerate(chunks):
        text = "\n\n".join(t for _, t in chunk)
        wav, words = take_for(text, voice_name, rate, key, ffmpeg, work, f"google-take-{number}", aligner, requester)
        build(chunk, wav, words, number)
    return out


def _probe(ffmpeg, path):
    """Duration of an audio file in seconds (ffmpeg's own probe: no ffprobe needed)."""
    done = subprocess.run([ffmpeg, "-i", str(path), "-f", "null", "-"], capture_output=True, text=True)
    match = re.findall(r"time=(\d+):(\d+):([\d.]+)", done.stderr)
    h, m, s = match[-1]
    return int(h) * 3600 + int(m) * 60 + float(s)


def text_parts(text):
    """Split long scripts at whitespace within Google's UTF-8 request limit."""
    while len(text.encode("utf-8")) > MAX_BYTES:
        prefix = text.encode("utf-8")[:MAX_BYTES].decode("utf-8", errors="ignore")
        boundary = max((i for i, char in enumerate(prefix) if char.isspace()), default=len(prefix)) or len(prefix)
        yield text[:boundary].rstrip()
        text = text[boundary:].lstrip()
    if text:
        yield text


def synthesize(text, voice_name, rate, key, ffmpeg, requester=None):
    request = requester or request_pcm
    return b"".join(request(voice_name, part, key, ffmpeg=ffmpeg, rate=rate) for part in text_parts(text))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--voice", default=voice())
    parser.add_argument("--file", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    args = parser.parse_args()
    text = args.file.read_text(encoding="utf-8").strip()
    if not text:
        parser.error("narration text is empty")
    try:
        pcm = synthesize(text, args.voice, speed(), api_key(), args.ffmpeg)
        subprocess.run([args.ffmpeg, "-v", "error", "-y", "-f", "s16le", "-ar", str(SAMPLE_RATE),
                        "-ac", "1", "-i", "-", "-c:a", "libmp3lame", str(args.output)],
                       input=pcm, check=True)
    except (GoogleTTSError, OSError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"{error}\n")


if __name__ == "__main__":
    main()
