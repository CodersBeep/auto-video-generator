"""Narrate with Gemini TTS: many lines per request, cached on disk, split per line by local forced alignment.

The free tier allows only a few requests a minute and a small number a day, so the lines of an episode are packed
into takes of about two and a half minutes (NARRATION_GEMINI_CHUNK_WORDS words, whole lines only). Each take is
requested once, stored under storage/cache/tts/ keyed by (model, voice, style, text), aligned against the script
(align.py) and cut into one clip per line. A re-render reads everything from the cache and makes no request.

The API key (GEMINI_API_KEY, from the environment or the repo's .env) is sent in a header and never printed or
put in an error message.
"""

import base64
import hashlib
import json
import os
import re
import subprocess
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

import align
import narration
import quality

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "storage" / "cache" / "tts"
ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
MAX_WAIT = 60  # longest we wait out a 429 before giving up
RATE = 24000


class GeminiError(RuntimeError):
    """A failed request; the text never contains the API key."""


class QuotaError(GeminiError):
    """The free quota is spent (HTTP 429 that did not clear after one wait)."""


class SafetyBlocked(GeminiError):
    """Gemini refused the text (a safety or content block); sending the same text again cannot help."""


SAFETY_FINISH = {"SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "IMAGE_SAFETY", "RECITATION"}
BLOCK_REQUESTS = 12   # most extra requests one video may spend isolating and re-narrating blocked lines
SOFTEN_ATTEMPTS = 2   # rewrites tried for one blocked line


def block_reason(data):
    """Why Gemini refused, or '' when the reply is not a safety/content block."""
    if not isinstance(data, dict):
        return ""
    reason = (data.get("promptFeedback") or {}).get("blockReason")
    if reason:
        return f"prompt blocked: {reason}"
    for candidate in data.get("candidates") or []:
        if isinstance(candidate, dict) and candidate.get("finishReason") in SAFETY_FINISH:
            return f"finishReason {candidate['finishReason']}"
    return ""


def api_key(environ=None):
    """GEMINI_API_KEY from the environment, else the repo's .env; '' when unset."""
    environ = os.environ if environ is None else environ
    if environ.get("GEMINI_API_KEY", "").strip():
        return environ["GEMINI_API_KEY"].strip().strip("\"'")
    path = ROOT / ".env"
    if path.is_file():
        for line in path.read_text(encoding="utf-8").splitlines():
            key, separator, value = line.partition("=")
            if separator and key.strip() == "GEMINI_API_KEY":
                return value.strip().strip("\"'")
    return ""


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
    chunks, current, size = [], [], 0
    for key, text in items:
        count = len(text.split())
        if current and size + count > max_words:
            chunks.append(current)
            current, size = [], 0
        current.append((key, text))
        size += count
    if current:
        chunks.append(current)
    return chunks


def request_body(style, text, voice):
    return {"contents": [{"parts": [{"text": f"{style}\n\n{text}"}]}],
            "generationConfig": {"responseModalities": ["AUDIO"],
                                 "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}}}}}


_gate = threading.Lock()
_last_request = [0.0]


def _pace(interval):
    """Block until `interval` seconds have passed since the previous request (a few a minute on the free tier)."""
    with _gate:
        wait = _last_request[0] + interval - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        _last_request[0] = time.monotonic()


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


def request_pcm(model, voice, style, text, key, interval=20.0, sleep=time.sleep, opener=urllib.request.urlopen):
    """One Gemini TTS request: the raw 16-bit mono 24 kHz PCM. Waits out one 429 (up to MAX_WAIT seconds)."""
    if not key:
        raise GeminiError("GEMINI_API_KEY is not set (environment or the repo's .env)")
    body = json.dumps(request_body(style, text, voice)).encode("utf-8")
    waited = False
    for attempt in range(3):
        _pace(interval)
        request = urllib.request.Request(ENDPOINT.format(model=model), data=body, method="POST",
                                         headers={"x-goog-api-key": key, "Content-Type": "application/json"})
        try:
            with opener(request, timeout=300) as response:
                data = json.load(response)
            try:
                part = data["candidates"][0]["content"]["parts"][0]["inlineData"]["data"]
                pcm = base64.b64decode(part)
            except (KeyError, IndexError, TypeError, ValueError):
                pcm = b""
            if pcm:
                return pcm
            blocked = block_reason(data)
            if blocked:
                raise SafetyBlocked(f"Gemini blocked this narration ({blocked})")
            problem = "the response held no audio"
        except urllib.error.HTTPError as error:
            detail = scrub(error.read().decode("utf-8", "replace"), key)
            if error.code == 429:
                delay = retry_seconds(error.headers, detail)
                if waited or (delay is not None and delay > MAX_WAIT):
                    raise QuotaError("Gemini free quota reached; rerun later - cached takes are kept") from None
                waited = True
                sleep(min(MAX_WAIT, delay if delay is not None else MAX_WAIT))
                continue
            if error.code in (400, 401, 403, 404):
                raise GeminiError(f"Gemini TTS rejected the request (HTTP {error.code}): {detail[:300]}") from None
            problem = f"HTTP {error.code}: {detail[:200]}"
        except (KeyError, IndexError, TypeError, ValueError):
            problem = "the response held no audio"
        except (urllib.error.URLError, OSError) as error:
            problem = f"network error ({scrub(error, key)[:200]})"
        if attempt == 2:
            raise GeminiError(f"Gemini TTS failed: {problem}")
        sleep(5 * (attempt + 1))
    raise GeminiError("Gemini TTS failed")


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


def take_for(text, pace, key, ffmpeg, work, name, aligner=None, requester=request_pcm):
    """(wav path, words) for one take of narration text, from the cache or one request. Words are unsqueezed."""
    model, voice, style = pace["NARRATION_GEMINI_MODEL"], pace["NARRATION_GEMINI_VOICE"], pace["NARRATION_STYLE"]
    CACHE.mkdir(parents=True, exist_ok=True)
    stem = CACHE / cache_key(model, voice, style, text)
    pcm_path, words_path = stem.with_suffix(".pcm"), stem.with_suffix(".words.json")
    blocked_path = stem.with_suffix(".blocked")
    if not pcm_path.is_file():
        if blocked_path.is_file():
            raise SafetyBlocked("Gemini blocked this narration earlier (remembered; not requested again)")
        try:
            pcm = requester(model, voice, style, text, key, interval=pace["NARRATION_GEMINI_MIN_INTERVAL"])
        except SafetyBlocked:
            blocked_path.write_text("blocked", encoding="utf-8")
            raise
        pcm_path.with_suffix(".tmp").write_bytes(pcm)
        pcm_path.with_suffix(".tmp").replace(pcm_path)
    wav = Path(work) / f"{name}.wav"
    # Level the takes alike (the loudness of each request varies); the voice is mixed again later.
    subprocess.run([ffmpeg, "-v", "error", "-y", "-f", "s16le", "-ar", str(RATE), "-ac", "1", "-i", str(pcm_path),
                    "-af", "loudnorm=I=-16:TP=-1.5", "-ar", str(RATE), "-c:a", "pcm_s16le", str(wav)], check=True)
    words = None
    if words_path.is_file():
        try:
            words = json.loads(words_path.read_text(encoding="utf-8"))
        except ValueError:
            words = None
    if words is None or len(words) != len(text.split()):
        words = (aligner or align.align)(text, wav)
        words = align.snap_words(words, align.silences(ffmpeg, wav))
        words_path.write_text(json.dumps(words, ensure_ascii=False), encoding="utf-8")
    return wav, words


def soften_cached(text, rewriter):
    """The gentler rewrite of one line, remembered on disk so a rerun does not ask the model again."""
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / f"soft-{cache_key('soften', '', '', text)}.txt"
    if path.is_file():
        return path.read_text(encoding="utf-8").strip()
    new = (rewriter(text) or "").strip()
    if new:
        path.write_text(new, encoding="utf-8")
    return new


def default_rewriter(text):
    import ai_episode
    return ai_episode.soften_line(text)


def narrate_items(items, work, ffmpeg, pace, finish=None, aligner=None, requester=request_pcm, probe=None,
                  rewriter=None, rewritten=None, key=None):
    """Narrate [(key, text)] in as few requests as possible; {key: (mp3 path, words)} with words per whitespace word.

    On a failed request the keys of that chunk are left out when NARRATION_FALLBACK is "edge" (the caller narrates
    them with edge-tts); otherwise the error is raised. A take Gemini blocks for safety is split in halves by lines
    until the blocked line is alone; that line is rewritten more gently (`rewriter(text) -> text`, at most
    SOFTEN_ATTEMPTS times) and narrated again. The new wording is stored in the `rewritten` dict ({key: text}) when
    one is given, so the caller can use it for subtitles and the saved episode. Extra requests for blocks are
    bounded by BLOCK_REQUESTS.
    """
    key = api_key() if key is None else key
    work = Path(work)
    work.mkdir(parents=True, exist_ok=True)
    out = {}
    rewriter = rewriter or default_rewriter
    rewrites = {} if rewritten is None else rewritten
    state = {"blocked": False, "spent": 0, "take": 0}

    def counted(*args, **kwargs):
        if state["blocked"]:
            if state["spent"] >= BLOCK_REQUESTS:
                raise GeminiError(f"Gemini blocked some narration and the limit of {BLOCK_REQUESTS} extra requests "
                                  "for it is spent; rerun later - cached takes are kept")
            state["spent"] += 1
        return requester(*args, **kwargs)

    def build(chunk, wav, words, number):
        counts = [len(t.split()) for _, t in chunk]
        firsts = [sum(counts[:i]) for i in range(len(counts))]
        # A line start keeps a short natural beat (the picture adds its own hold); other pauses are capped.
        line_limit = max(.1, pace["NARRATION_LINE_GAP"] / 2)
        squeezed = work / f"gemini-take-{number}-tight.wav"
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

    def take(chunk):
        number = state["take"]
        state["take"] += 1
        text = "\n\n".join(t for _, t in chunk)
        wav, words = take_for(text, pace, key, ffmpeg, work, f"gemini-take-{number}", aligner, counted)
        build(chunk, wav, words, number)

    def give_up(error, label):
        message = scrub(error, key)
        if pace["NARRATION_FALLBACK"] == "edge":
            quality.warn(f"Gemini narration unavailable for {label} ({message}); using edge-tts for those lines")
            return
        raise type(error)(message) from None

    def soften(item, label):
        k, text = item
        current = text
        for _ in range(SOFTEN_ATTEMPTS):
            try:
                new = soften_cached(current, rewriter)
            except (ValueError, TimeoutError, OSError) as error:
                quality.warn(f"Could not soften blocked line {k}: {scrub(error, key)}")
                break
            if not new or new == current:
                continue
            current = new
            try:
                take([(k, new)])
            except SafetyBlocked:
                continue
            except (GeminiError, align.AlignmentError) as error:
                give_up(error, label)
                return
            rewrites[k] = new
            quality.warn(f"Gemini blocked narration line {k}; narrated a gentler wording instead: "
                         f"{text!r} -> {new!r}")
            return
        give_up(SafetyBlocked(f"Gemini blocked narration line {k} even after {SOFTEN_ATTEMPTS} gentler rewrites: "
                              f"{text[:160]!r}"), label)

    def run(chunk, label):
        try:
            take(chunk)
        except SafetyBlocked:
            state["blocked"] = True
            if len(chunk) > 1:
                half = len(chunk) // 2
                run(chunk[:half], label)
                run(chunk[half:], label)
            else:
                soften(chunk[0], label)
        except (GeminiError, align.AlignmentError) as error:
            give_up(error, label)

    chunks = chunk_items([(k, t.strip()) for k, t in items if t and t.strip()], int(pace["NARRATION_GEMINI_CHUNK_WORDS"]))
    for number, chunk in enumerate(chunks):
        run(chunk, f"part {number + 1} of {len(chunks)}")
    return out


def _probe(ffmpeg, path):
    """Duration of an audio file in seconds (ffmpeg's own probe: no ffprobe needed)."""
    done = subprocess.run([ffmpeg, "-i", str(path), "-f", "null", "-"], capture_output=True, text=True)
    match = re.findall(r"time=(\d+):(\d+):([\d.]+)", done.stderr)
    h, m, s = match[-1]
    return int(h) * 3600 + int(m) * 60 + float(s)
