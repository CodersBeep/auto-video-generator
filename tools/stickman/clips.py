"""Find and prepare freely licensed documentary footage."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
import hashlib
import json
import logging
from math import isfinite
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import TemporaryDirectory
from time import monotonic
import unicodedata
from urllib.parse import quote, urlencode, urlsplit, urlunsplit
from urllib.request import Request, urlopen

import commons
import images

CACHE = commons.CACHE.parent / "clips"
CLIP_PATH = re.compile(r"clips/prepared/([a-f0-9]{64}\.mp4)")
LOCAL_PATH = re.compile(r"clips/(?:[\w -][\w .-]*/)*[\w -][\w .-]*\.mp4", re.I)
IA = "Internet Archive"
NASA = "NASA Image and Video Library"
NASA_API = "https://images-api.nasa.gov"
NASA_RIGHTS = "https://www.nasa.gov/nasa-brand-center/images-and-media/"
LIMIT = 12
MAX_DOWNLOAD = 256 * 1024 * 1024
MIN_SEGMENT, TARGET_SEGMENT, MAX_SEGMENT = 3, 6, 8
FPS = 30
THRESHOLD = 0.8
LOG = logging.getLogger(__name__)
AI = re.compile(r"\b(?:a\.?i\.?[\s_-]+(?:generated|created|made|video)|"
                r"(?:generated|created|made)[\s_-]+(?:by|with|using)[\s_-]+a\.?i\b|"
                r"synthetic[\s_-]+media|text[\s_-]+to[\s_-]+video)\b", re.I)
TALK = re.compile(r"\b(?:lectures?|talks?|webinars?|podcasts?|panel discussion|talking[- ]head|"
                  r"(?:press|news) (?:conference|briefing|program(?:me)?s?|bulletins?|broadcasts?|reports?)|"
                  r"newscasts?|keynote address|interviews?|speech(?:es)?|symposium)\b", re.I)
PROMO = re.compile(r"\b(?:promos?|promotional|adverts?|advertisements?|corporate)\b", re.I)
COMPANY = re.compile(r"\b(?:engineering|construction|industries|infrastructure|corporation|company|"
                     r"limited|ltd|inc|llc|gmbh|pvt)\b", re.I)
BIOGRAPHY = re.compile(r"\b(?:biograph\w*|personal profile|life (?:and times )?of)\b", re.I)
PERSON_ROLE = re.compile(r"\b(?i:scientist|cosmologist|professor|president|minister|dr\.?|"
                         r"mr\.?|mrs\.?|ms\.?|sir|rani|raja) (?:[A-Z][\w'’-]* ){1,3}[A-Z][\w'’-]*")
NAME_WORD = re.compile(r"[A-Z][a-z]+(?:[-'’][A-Z]?[a-z]+)*")
PLACE_WORDS = set("abbey base bay bridge canyon castle cathedral city coast dam desert falls fort glacier "
                  "harbor harbour hill island lake minar moon mosque mountain museum palace park pass pole "
                  "river road sea site street temple tower valley village volcano".split())
ILLUSTRATION = re.compile(r"\b(?:animations?|simulations?|visualizations?|visualisations?|artist(?:'s|’s)? "
                          r"(?:concept|impression)|cgi|gameplay|video games?|animated)\b", re.I)
PRODUCED = re.compile(r"\b(?:this week (?:at |@)NASA|official (?:nasa )?trailer|anniversary discussion)\b", re.I)
MODELED = re.compile(r"\b(?:satellites and models|virtual camera|animated view|(?:this|the|these) "
                     r"(?:animation|simulation|visualization)s?|(?:animation|simulations?|visualizations?) "
                     r"(?:of|shows?|sequences?)|narrated by)\b", re.I)
SPOKEN = re.compile(r"\b(?:(?:news|exclusive|recorded) interview|keynote (?:speech|address)|"
                    r"(?:press|news) (?:conference|briefing))\b", re.I)
NASA_NOTICE = re.compile(r"for copyright and restrictions,? refer to https?://www\.nasa\.gov/"
                         r"(?:multimedia/guidelines/index\.html|nasa-brand-center/images-and-media/?)\.?$", re.I)
ROMAN = {label: str(i) for i, label in enumerate("i ii iii iv v vi vii viii ix x".split(), 1)}
NUMBERED = re.compile(rf"\b([^\W\d_]{{3,}})\s+(\d+|{'|'.join(ROMAN)})\b")
GENERIC = set("""about after again along also and are archive archival around been before being between broll
    called camera can city clip could day documentary during each film films first footage found from
    had has have here historical history how into its known landscape last later like made make making
    many moments more most new now old one only over people place real recording region same scene
    see set short shows side some still such sunset take taken than that the their them then there these
    they this those time town two under until used very video videos view was were what when where which
    while who will with work world would years your aerial drone shot stock motion tour travel walk""".split())


@dataclass(frozen=True)
class Candidate:
    id: str
    title: str
    description: str
    tags: str
    video_url: str
    duration: float
    width: int
    height: int
    size: int
    author: str
    licence: str
    licence_url: str
    file_url: str
    source: str


class ClipError(ValueError):
    pass


class Requests:
    """Share a request budget per archive search and cache its JSON responses."""
    def __init__(self):
        self.deadline = monotonic() + 35

    def json(self, url, **params):
        if params:
            url += "?" + urlencode(params)
        path = CACHE / "responses" / (digest(url) + ".json")
        if path.is_file():
            return json.loads(path.read_bytes())
        data = images._read(url, deadline=self.deadline, limit=16 * 1024 * 1024)
        parsed = json.loads(data)
        path.parent.mkdir(parents=True, exist_ok=True)
        commons._atomic_write(path, data)
        return parsed

    def size(self, url):
        path = CACHE / "responses" / (digest(f"HEAD {url}") + ".json")
        if path.is_file():
            return json.loads(path.read_bytes())
        timeout = min(images.TIMEOUT, self.deadline - monotonic())
        if timeout <= 0:
            raise TimeoutError("request budget exhausted")
        request = Request(url, method="HEAD", headers={"User-Agent": commons.USER_AGENT})
        with urlopen(request, timeout=timeout) as response:
            size = images._int(response.headers.get("Content-Length"))
        path.parent.mkdir(parents=True, exist_ok=True)
        commons._atomic_write(path, json.dumps(size).encode())
        return size


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def cleaned(value):
    if isinstance(value, list):
        return " ".join(filter(None, map(cleaned, value)))
    return images._text(value)


def seconds(value):
    try:
        parts = str(value).split(":")
        duration = sum(float(part) * 60 ** i for i, part in enumerate(reversed(parts)))
        return duration if isfinite(duration) and duration > 0 else 0
    except (ValueError, OverflowError):
        return 0


def web_url(url):
    if isinstance(url, str):
        parsed = urlsplit(url)
        if parsed.scheme in ("https", "http") and parsed.hostname and not parsed.username:
            return url
    raise ClipError("expected an HTTP source URL")


def reject_content(title, description="", tags="", *, archive=True):
    text = " ".join((title, description, tags))
    if commons.GENERATED.search(text) or AI.search(text):
        raise ClipError("metadata identifies AI-generated content")
    if archive and (TALK.search(f"{title} {tags}") or PRODUCED.search(title) or SPOKEN.search(description)):
        raise ClipError("title or tags identify an interview, lecture or similar recording")
    if archive and (ILLUSTRATION.search(f"{title} {tags}") or MODELED.search(description)):
        raise ClipError("title or tags identify animation or simulation")


def terms(text):
    return set(term_words(text))


def term_words(text):
    text = unicodedata.normalize("NFKD", text.casefold())
    text = "".join(char for char in text if not unicodedata.combining(char))
    return [word for word in re.findall(r"[^\W\d_]+", text) if len(word) >= 3 and word not in GENERIC]


def numbered_subjects(text):
    return {(word, ROMAN.get(number, number)) for word, number in NUMBERED.findall(text.casefold())}


def profile(query, title, tags):
    """Identify titles led by a person other than the requested subject."""
    head = re.split(r"[,;:|]|\s+[–—-]\s+|\s+of\s+", title, maxsplit=1)[0]
    words = head.split()
    name = PERSON_ROLE.search(head)
    if name:
        return not terms(query) <= terms(name[0])
    if 2 <= len(words) <= 3 and all(NAME_WORD.fullmatch(word) for word in words):
        if not terms(head) & PLACE_WORDS and not terms(head) <= terms(query):
            return True
    return bool(BIOGRAPHY.search(f"{title} {tags}") and
                (terms(query) & PLACE_WORDS or len(terms(query)) == 1))


def relevance(query, candidate):
    """Require the subject in the title and use tags for supporting query terms."""
    query_words = term_words(query)
    wanted = set(query_words)
    if not query_words:
        return 0.0
    label = re.sub(r"\.(?:webm|ogv|ogg|mp4)$", "", candidate.title, flags=re.I)
    title_words = term_words(label)
    title = set(title_words)
    tagged = terms(candidate.tags)
    if query_words[0] not in title or not wanted <= (title | tagged):
        return 0.0
    if len(query_words) == 2 and query_words[1] in PLACE_WORDS:
        if tuple(query_words) not in zip(title_words, title_words[1:]):
            return 0.0
    if profile(query, label, candidate.tags):
        return 0.0
    # Distinguish numbered subjects such as Artemis I and Artemis II.
    title_ids = numbered_subjects(candidate.title)
    other_ids = numbered_subjects(candidate.tags)
    for word, number in ((word, number) for word, number in numbered_subjects(query) if word in wanted):
        matches = {pair for pair in title_ids if pair[0] == word}
        if (word, number) not in (matches or other_ids):
            return 0.0
    return (len(wanted & title) + 0.9 * len(wanted - title)) / len(wanted)


def cc_licence(url):
    if not isinstance(url, str):
        raise ClipError("licence URL is missing or ambiguous")
    parsed = urlsplit(url.strip())
    if parsed.scheme in ("https", "http") and parsed.hostname in ("creativecommons.org", "www.creativecommons.org"):
        path = parsed.path.strip("/").lower()
        if path in ("publicdomain/mark/1.0", "publicdomain/zero/1.0"):
            return "CC0" if "/zero/" in path else "Public domain"
        if match := re.fullmatch(r"licenses/(by|by-sa)/(\d+(?:\.\d+)*)(?:/[a-z]{2,3})?(?:/deed(?:\.[\w-]+)?)?", path):
            return f"CC {match[1].upper()} {match[2]}"
    raise ClipError(f"licence URL {url!r} is not allowed")


def commons_pages(requests, **params):
    data = requests.json(commons.API, action="query", format="json", formatversion=2, prop="imageinfo",
                         iiprop="url|extmetadata|size|mediatype|mime|commonmetadata", **params)
    if "error" in data:
        raise ClipError(data["error"].get("info", "Wikimedia API error"))
    return data.get("query", {}).get("pages", [])


def commons_candidate(page):
    title = page["title"]
    info = next(iter(page.get("imageinfo", [])), {})
    if not title.lower().endswith((".webm", ".ogv", ".ogg")) or info.get("mediatype") != "VIDEO":
        raise ClipError("expected a Commons WebM or Ogg video")
    url = web_url(info.get("url"))
    if urlsplit(url).hostname != "upload.wikimedia.org":
        raise ClipError("Commons did not provide a video download")
    metadata = info.get("extmetadata", {})

    def field(name):
        return cleaned(metadata.get(name, {}).get("value"))

    description, tags = field("ImageDescription"), field("Categories")
    reject_content(title, description, tags)
    licence, licence_url = field("LicenseShortName"), field("LicenseUrl")
    if not commons.allowed_licence(licence, licence_url):
        raise ClipError(f"licence {licence or 'unknown'} is not allowed")
    return Candidate(title, title.removeprefix("File:"), description, tags, urlunsplit(urlsplit(url)._replace(query="")),
                     seconds(info.get("duration") or field("Duration")),
                     images._int(info.get("width")), images._int(info.get("height")), images._int(info.get("size")),
                     commons._undoubled(field("Artist")) or "Unknown author",
                     licence, licence_url or commons._licence_url(licence),
                     web_url(info.get("descriptionurl")), images.WIKIMEDIA)


def ia_candidate(ident, requests):
    ident = quote(ident, safe="")
    data = requests.json(f"https://archive.org/metadata/{ident}")
    meta = data.get("metadata") or {}
    if meta.get("mediatype") != "movies" or data.get("is_dark") or meta.get("access-restricted-item") in ("true", True):
        raise ClipError("item is missing or is not a public movie")
    licence_url = meta.get("licenseurl")
    licence = cc_licence(licence_url)
    title, description, tags = (cleaned(meta.get(key)) for key in ("title", "description", "subject"))
    reject_content(title, description, tags)
    files = [file for file in data.get("files", []) if file.get("name", "").lower().endswith(".mp4")
             and file.get("private") not in ("true", True) and images._int(file.get("size")) <= MAX_DOWNLOAD]
    if not files:
        raise ClipError("item has no usable public MP4")
    file = max(files, key=lambda item: (images._int(item.get("width")) >= images._int(item.get("height")),
                                        images._int(item.get("height")) >= 720, images._int(item.get("height")),
                                        item.get("source") == "original"))
    return Candidate(ident, title or ident, description, tags,
                     f"https://archive.org/download/{ident}/{quote(file['name'])}",
                     seconds(file.get("length") or file.get("duration") or meta.get("runtime")),
                     images._int(file.get("width")), images._int(file.get("height")), images._int(file.get("size")),
                     cleaned(meta.get("creator")) or "Unknown author", licence, licence_url,
                     f"https://archive.org/details/{ident}", IA)


def nasa_items(requests, **params):
    data = requests.json(f"{NASA_API}/search", media_type="video", page_size=LIMIT, **params)
    if "collection" not in data:
        raise ClipError(data.get("reason", "NASA did not return a collection"))
    return (row for item in data["collection"].get("items", []) for row in item.get("data", []))


def nasa_rights(meta):
    for key, raw in meta.items():
        field = re.sub(r"[\W_]", "", key.casefold().split(":")[-1])
        if field in ("copyright", "copyrightholder", "copyrightowner", "copyrightnotice", "rights", "rightsholder",
                     "rightsowner"):
            value = cleaned(raw)
            if value and not NASA_NOTICE.fullmatch(value) and not re.fullmatch(r"(?i)(?:(?:©|copyright)\s*)?(?:\d{4}\s+)?"
                                          r"(?:NASA(?:\s*[/-]\s*(?:GSFC|JPL|JSC|KSC|GRC|MSFC|LaRC|ARC))?"
                                          r"|National Aeronautics and Space Administration|Public domain)\.?", value):
                raise ClipError(f"copyright metadata names outside or unverified rights: {value}")


def nasa_candidate(row, requests):
    ident = row.get("nasa_id")
    if not ident or row.get("media_type") != "video":
        raise ClipError("NASA did not supply a video ID")
    title, description, tags = (cleaned(row.get(key)) for key in ("title", "description", "keywords"))
    reject_content(title, description, f"{tags} {ident.replace('_', ' ')}")
    nasa_rights(row)
    notices = re.findall(r"(?:©|\bcopyright(?:\s+holder)?\s*:|\bcopyright\s+by)\s*([^\n;]+)",
                         description, re.I)
    for notice in notices:
        nasa_rights({"copyright": notice})
    ident_path = quote(ident, safe="")
    manifest = requests.json(f"{NASA_API}/asset/{ident_path}")
    urls = [item.get("href", "") for item in manifest.get("collection", {}).get("items", [])]
    urls = [urlunsplit(("https", addr.netloc, quote(addr.path, safe="/%"), addr.query, ""))
            for url in urls if (addr := urlsplit(url)).hostname == "images-assets.nasa.gov"]
    assets = [url for url in urls if urlsplit(url).path.lower().endswith(".mp4")]
    if not assets:
        raise ClipError("NASA did not supply an MP4")
    meta = {}
    for url in set(urls):
        if urlsplit(url).path.endswith("/metadata.json"):
            embedded = requests.json(web_url(url))
            nasa_rights(embedded)
            meta.update(embedded)
    order = ("~large", "~orig", "~medium", "~small", "~mobile")
    assets = sorted(set(assets), key=lambda addr: (next((i for i, key in enumerate(order) if key in addr), len(order)), addr))
    for url in assets:
        try:
            size = requests.size(url)
        except OSError as error:
            LOG.info("NASA could not check the size of %s: %s", url, error)
            size = 0
        if size > MAX_DOWNLOAD:
            continue
        return Candidate(ident, title or ident, description, tags, web_url(url),
                         seconds(row.get("duration") or meta.get("QuickTime:Duration")),
                         images._int(meta.get("QuickTime:ImageWidth")), images._int(meta.get("QuickTime:ImageHeight")), size,
                         cleaned(row.get("photographer")) or cleaned(row.get("secondary_creator")) or "NASA",
                         "Public domain", NASA_RIGHTS, f"https://images.nasa.gov/details/{ident_path}", NASA)
    raise ClipError("NASA has no MP4 within the download size limit")


def search_rows(source, query, requests):
    if source == images.WIKIMEDIA:
        pages = commons_pages(requests, generator="search", gsrsearch=f"{query} filetype:video",
                             gsrnamespace=6, gsrlimit=LIMIT)
        for page in pages:
            yield page.get("title", ""), commons_candidate, (page,)
    elif source == IA:
        safe_query = " AND ".join(f'"{word}"' for word in sorted(terms(query)))
        results = requests.json("https://archive.org/advancedsearch.php",
                                q=f"mediatype:movies AND ({safe_query})",
                                **{"fl[]": "identifier", "rows": LIMIT, "output": "json"})
        if "response" not in results:
            raise ClipError(results.get("error", "Internet Archive did not return search results"))
        for row in results["response"].get("docs", []):
            yield row["identifier"], ia_candidate, (row["identifier"], requests)
    else:
        for row in nasa_items(requests, q=query):
            yield row.get("title", ""), nasa_candidate, (row, requests)


def rank(candidates, query):
    return sorted(candidates, key=lambda clip: (-relevance(query, clip), clip.width < clip.height,
                  bool(clip.height and clip.height < 720), not 4 <= clip.duration <= 60,
                  -min(clip.height, 1080)))


def search_sources(query, *, errors=None):
    """Return the metadata-filtered results per archive and report request failures separately."""
    sources = (images.WIKIMEDIA, IA, NASA)

    def search_one(source):
        found, failures = [], []

        def read(row):
            title, parse, args = row
            try:
                candidate = parse(*args)
                if PROMO.search(f"{candidate.title} {candidate.tags}") or (
                        "project" in terms(candidate.title) and
                        (COMPANY.search(candidate.author) or COMPANY.search(candidate.title))):
                    raise ClipError("metadata identifies corporate or promotional footage")
                if candidate.size > MAX_DOWNLOAD:
                    raise ClipError("download too large")
                if candidate.duration and candidate.duration * 0.9 < MIN_SEGMENT:
                    raise ClipError("source is too short to trim")
                score = relevance(query, candidate)
                if score < THRESHOLD:
                    raise ClipError(f"relevance {score:.2f} below {THRESHOLD:g} for {query!r}")
                return candidate, None
            except ClipError as error:
                LOG.info("%s rejected %s: %s", source, title, error)
                return None, None
            except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
                return None, f"{title}: {error}"

        try:
            rows = list(search_rows(source, query, Requests())) if terms(query) else []
            with ThreadPoolExecutor(max_workers=4) as workers:
                for candidate, failure in workers.map(read, rows):
                    if candidate:
                        found.append(candidate)
                    if failure:
                        failures.append(failure)
        except (OSError, ValueError) as error:
            failures.append(str(error))
        for failure in failures:
            LOG.warning("%s search request failed: %s", source, failure)
        return rank(found, query), failures

    with ThreadPoolExecutor(max_workers=len(sources)) as workers:
        groups = list(workers.map(search_one, sources))
    if errors is not None:
        errors.update({source: failures for source, (_, failures) in zip(sources, groups) if failures})
    return {source: found for source, (found, _) in zip(sources, groups)}


def search(query):
    return rank((clip for group in search_sources(query).values() for clip in group), query)


def named(key, value):
    requests = Requests()
    if key == "file":
        pages = commons_pages(requests, titles=value, redirects=1)
        if pages:
            return commons_candidate(pages[0])
    elif key == "ia":
        return ia_candidate(value, requests)
    else:
        for row in nasa_items(requests, nasa_id=value):
            if row.get("nasa_id", "").casefold() == value.casefold():
                return nasa_candidate(row, requests)
    raise ClipError(f"{value}: video was not found")


def local_candidate(show, folder):
    relative = show["local"]
    if not LOCAL_PATH.fullmatch(relative):
        raise ClipError("local clip must be an MP4 inside the topic's clips folder")
    folder = (Path(folder) / "clips").resolve()
    path = (folder / Path(relative).relative_to("clips")).resolve()
    if not path.is_relative_to(folder) or not path.is_file():
        raise ClipError(f"local clip is missing or outside the topic's clips folder: {relative}")
    author, licence, url = show.get("author"), show.get("licence"), show.get("source")
    if not author or not licence:
        raise ClipError("local clips require author, licence and source")
    url = web_url(url)
    if not commons.allowed_licence(licence, url if urlsplit(url).hostname in
                                   ("creativecommons.org", "www.creativecommons.org") else ""):
        raise ClipError(f"licence {licence!r} is not allowed")
    title = path.stem.replace("_", " ")
    reject_content(title, archive=False)
    return Candidate(relative, title, "", "", "", 0, 0, 0, path.stat().st_size, author, licence,
                     commons._licence_url(licence), url, urlsplit(url).hostname), path


def segment(duration, black, *, start=None, scan_end=None):
    """Pick a clean segment after the opening slate, or at an authored source time."""
    lower = duration * 0.1 if start is None else start
    upper = duration if scan_end is None else min(duration, scan_end)
    available, cursor = [], lower
    for a, b in sorted(black):
        if b <= cursor:
            continue
        if a >= upper:
            break
        if a > cursor:
            available.append((cursor, a))
        cursor = max(cursor, b)
    if cursor < upper:
        available.append((cursor, upper))
    best = None
    for a, b in available:
        if start is not None and a != start:
            break
        length = min(MAX_SEGMENT, b - a)
        if length >= TARGET_SEGMENT:
            return a, TARGET_SEGMENT
        if length >= MIN_SEGMENT and (best is None or length > best[1]):
            best = (a, length)
    if best is None:
        raise ClipError("no clean three-second segment at the requested time" if start is not None
                        else "no clean three-second segment after the opening slate")
    return best


def command(args, timeout):
    try:
        return subprocess.run(args, capture_output=True, text=True, check=True, timeout=timeout)
    except (subprocess.SubprocessError, OSError) as error:
        detail = (getattr(error, "stderr", "") or "").strip().splitlines()
        raise ClipError(f"{args[0]} could not process clip: {detail[-1] if detail else error}") from error


def probe(path):
    result = command(["ffprobe", "-v", "error", "-select_streams", "V:0", "-show_entries",
                      "stream=width,height,duration,nb_frames:format=duration", "-of", "json", str(path)], 30)
    data = json.loads(result.stdout)
    video = next(iter(data.get("streams", [])), {})
    duration = seconds(video.get("duration")) or seconds(data.get("format", {}).get("duration"))
    if not duration or not video.get("height") or not video.get("width"):
        raise ClipError("source has no video with a known duration")
    return duration, images._int(video.get("nb_frames"))


def download(url, target):
    url = web_url(url)
    with urlopen(Request(url, headers={"User-Agent": commons.USER_AGENT}), timeout=25) as response:
        if images._int(response.headers.get("Content-Length")) > MAX_DOWNLOAD:
            raise ClipError("download too large")
        remaining = MAX_DOWNLOAD
        while chunk := response.read(min(1024 * 1024, remaining + 1)):
            remaining -= len(chunk)
            if remaining < 0:
                raise ClipError("download too large")
            target.write(chunk)


def prepare(candidate, *, start=None, local=None, preserve_frame=False):
    """Cache one silent 1080p H.264 segment and return its episode record."""
    if not commons.allowed_licence(candidate.licence, candidate.licence_url):
        raise ClipError(f"licence {candidate.licence!r} is not allowed")
    basis = candidate.video_url
    if local is not None:
        with local.open("rb") as file:
            checksum = hashlib.sha256()
            for chunk in iter(lambda: file.read(1024 * 1024), b""):
                checksum.update(chunk)
            basis = checksum.hexdigest()
    version = "full-source-v2" if preserve_frame else "v1"
    name = digest(f"{version}\n{basis}\n{start}") + ".mp4"
    CACHE.mkdir(parents=True, exist_ok=True)
    target = CACHE / name
    if not target.is_file():
        with TemporaryDirectory(prefix="prepare-", dir=CACHE) as directory:
            raw = local
            if raw is None:
                raw = Path(directory) / "source"
                with raw.open("wb") as file:
                    download(candidate.video_url, file)
            duration, _ = probe(raw)
            seek = duration * 0.1 if start is None else start
            scan = min(45, duration - seek)
            if scan < MIN_SEGMENT:
                raise ClipError("source is too short at the requested start")
            analysis = command(["ffmpeg", "-hide_banner", "-nostdin", "-ss", str(seek), "-i", str(raw),
                                "-t", str(scan), "-map", "0:V:0", "-an", "-vf",
                                "scale=320:-2,blackdetect=d=0.03:pix_th=0.10", "-f", "null", "-"], 120)
            black = [(seek + float(a), seek + float(b)) for a, b in
                     re.findall(r"black_start:([\d.]+)\s+black_end:([\d.]+)", analysis.stderr)]
            # A trailing interval may close on the last decoded frame rather than its end time.
            if black and black[-1][1] >= seek + scan - 0.15:
                black[-1] = (black[-1][0], seek + scan)
            at, length = segment(duration, black, start=start, scan_end=seek + scan)
            temp = Path(directory) / "segment.mp4"
            crop = "" if preserve_frame else ",crop=1920:1080"
            scale = ("scale='if(gte(dar,16/9),1920,ceil(1080*dar/2)*2)':"
                     "'if(gte(dar,16/9),ceil(1920/dar/2)*2,1080)'" if preserve_frame else
                     "scale='if(gte(dar,16/9),ceil(1080*dar/2)*2,1920)':"
                     "'if(gte(dar,16/9),1080,ceil(1920/dar/2)*2)'")
            command(["ffmpeg", "-hide_banner", "-nostdin", "-v", "error", "-ss", str(at), "-i", str(raw),
                     "-map", "0:V:0", "-an", "-sn", "-dn", "-map_metadata", "-1", "-map_chapters", "-1",
                     "-t", str(length), "-vf", f"{scale},setsar=1{crop},fps=30",
                     "-c:v", "libx264", "-preset", "fast", "-crf", "20", "-pix_fmt", "yuv420p",
                     "-movflags", "+faststart", str(temp)], 120)
            _, frames = probe(temp)
            if frames < MIN_SEGMENT * FPS:
                raise ClipError("encoded clip is shorter than three seconds")
            temp.replace(target)
    else:
        _, frames = probe(target)
    return {"src": f"clips/prepared/{name}", "title": candidate.title, "author": candidate.author,
            "licence": candidate.licence, "licence_url": candidate.licence_url, "file_url": candidate.file_url,
            "source": candidate.source, "media_seconds": frames / FPS}


def stage(episode, folder, *, source=None):
    """Copy prepared clips beside the episode using atomic renames."""
    for scene in episode["scenes"]:
        if not (clip := scene.get("clip")):
            continue
        src = clip["src"]
        match = CLIP_PATH.fullmatch(src)
        if not match:
            raise ClipError(f"beat {scene['id']}: invalid clip path {src}")
        target = Path(folder) / src
        if target.is_file() and target.stat().st_size:
            continue
        original = Path(source) / src if source else target
        if not original.is_file() or not original.stat().st_size:
            original = CACHE / match[1]
        try:
            target.parent.mkdir(parents=True, exist_ok=True)
            with TemporaryDirectory(prefix="stage-", dir=target.parent) as directory:
                temp = Path(directory) / target.name
                shutil.copyfile(original, temp)
                temp.replace(target)
        except OSError as error:
            raise ClipError(f"beat {scene['id']}: cannot stage {clip['title']}: {error}") from error


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("query", nargs="+")
    parser.add_argument("--verbose", action="store_true")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO if args.verbose else logging.WARNING)
    failed = False
    for query in args.query:
        errors = {}
        print(query, flush=True)
        for source, found in search_sources(query, errors=errors).items():
            suffix = " (results incomplete)" if source in errors else ""
            print(f"  {source}: {len(found)}{suffix}", flush=True)
            for clip in found:
                print(f"    {clip.title} [{clip.licence}] {clip.file_url}", flush=True)
        failed |= bool(errors)
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
