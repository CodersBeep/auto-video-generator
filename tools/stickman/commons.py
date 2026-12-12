"""Find and cache freely licensed Wikimedia Commons photos."""
import argparse
from dataclasses import asdict, dataclass
from html.parser import HTMLParser
import hashlib
import json
from math import isfinite
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from urllib.error import URLError
from urllib.parse import urlencode, urlsplit, urlunsplit
from urllib.request import Request, urlopen

API = "https://commons.wikimedia.org/w/api.php"
USER_AGENT = "auto-video-generator/1.0 (documentary cards)"
CACHE = Path(__file__).resolve().parents[2] / "storage" / "cache" / "commons"
IMAGE_PATH = re.compile(r"images/commons/([a-f0-9]{64}\.jpg)")
CLIP_PATH = re.compile(r"images/clips/[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}\.mp4")
CC_LICENCE = r"CC BY(?:-SA)? (\d+(?:\.\d+)*)(?: ((?!NC\b|ND\b)[A-Z]{2,3}|International|Unported|Generic))?"
FREE_LICENCE = re.compile(rf"(?:public domain|PD-[\w-]+|CC0(?: 1\.0)?|{CC_LICENCE})", re.I)
GENERATED = re.compile(r"\b(?:ai[- _]?generated|generative[- _]ai|midjourney|dall[- _·]?e|stable diffusion)\b", re.I)


class CommonsError(ValueError):
    pass


class _Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)

    def handle_starttag(self, tag, attrs):
        if tag in ("br", "p", "div", "li"):
            self.parts.append(" ")


def plain(value):
    parser = _Text()
    parser.feed(value)
    parser.close()
    return " ".join("".join(parser.parts).split())


@dataclass(frozen=True)
class Credit:
    title: str
    author: str
    licence: str
    licence_url: str
    file_url: str


@dataclass(frozen=True)
class Candidate:
    credit: Credit
    width: int
    height: int
    thumbnail: str


def _read(url):
    try:
        with urlopen(Request(url, headers={"User-Agent": USER_AGENT}), timeout=30) as response:
            return response.read()
    except (OSError, URLError) as error:
        raise CommonsError(f"Wikimedia request failed: {error}") from error


def _query(*, read=None, photos_only=False, **params):
    fields = "url|extmetadata|size|mediatype" if photos_only else "url|extmetadata|size"
    url = API + "?" + urlencode(dict(action="query", format="json", formatversion=2, prop="imageinfo",
                                     iiprop=fields, iiurlwidth=1920, **params))
    cached = CACHE / "search" / (hashlib.sha256(url.encode()).hexdigest() + ".json")
    response = None
    if photos_only:
        try:
            response = cached.read_bytes()
        except FileNotFoundError:
            pass
    fetched = response is None
    if fetched:
        response = (read or _read)(url)
    try:
        data = json.loads(response)
    except (ValueError, UnicodeError) as error:
        raise CommonsError("Wikimedia returned invalid JSON") from error
    if "error" in data:
        raise CommonsError(data["error"].get("info", "Wikimedia API error"))
    if photos_only and fetched:
        try:
            cached.parent.mkdir(parents=True, exist_ok=True)
            _atomic_write(cached, response)
        except OSError as error:
            raise CommonsError(f"cannot write the Commons search cache: {error}") from error
    return data.get("query", {}).get("pages", [])


def _candidate(page):
    title = page["title"]
    if not page.get("imageinfo"):
        raise CommonsError(f"{title}: Commons file not found")
    info = page["imageinfo"][0]
    metadata = info.get("extmetadata", {})

    def field(name):
        return plain(metadata.get(name, {}).get("value", ""))

    licence = field("LicenseShortName")
    if not allowed_licence(licence, field("LicenseUrl")):
        raise CommonsError(f"{title}: licence {licence or 'unknown'} is not allowed")
    if any(GENERATED.search(text) for text in (title, field("Categories"), field("ImageDescription"), field("Credit"))):
        raise CommonsError(f"{title}: AI-generated images are not allowed")
    thumbnail = urlsplit(info.get("thumburl") or info.get("url", ""))
    if thumbnail.scheme != "https" or thumbnail.hostname not in ("upload.wikimedia.org", "thumb.wikimedia.org"):
        raise CommonsError(f"{title}: Wikimedia did not supply a usable thumbnail")
    # MediaWiki adds campaign tracking parameters. The underlying image URL is stable.
    thumbnail = urlunsplit(thumbnail._replace(query="", fragment=""))
    width, height = info.get("width", 0), info.get("height", 0)
    if not width or not height or not info.get("descriptionurl"):
        raise CommonsError(f"{title}: Wikimedia did not supply image dimensions or a file page")
    author = _undoubled(field("Artist")) or "Unknown author"
    credit = Credit(title, author, licence, field("LicenseUrl") or _licence_url(licence), info["descriptionurl"])
    return Candidate(credit, width, height, thumbnail)


def _undoubled(text):
    """Commons templates such as {{Unknown|author}} print their text twice (a hidden copy and a shown one)."""
    half = len(text) // 2
    return text[:half] if len(text) % 2 == 0 and half and text[:half] == text[half:] else text


def _licence_url(licence):
    if licence.lower().startswith(("public domain", "pd-")):
        return "https://commons.wikimedia.org/wiki/Commons:Public_domain"
    if licence.upper().startswith("CC0"):
        return "https://creativecommons.org/publicdomain/zero/1.0/"
    version, qualifier = re.fullmatch(CC_LICENCE, licence, re.I).groups()
    kind = "by-sa" if licence.upper().startswith("CC BY-SA") else "by"
    port = qualifier.lower() + "/" if qualifier and len(qualifier) <= 3 else ""
    return f"https://creativecommons.org/licenses/{kind}/{version}/{port}"


def allowed_licence(name, url=""):
    """Reject unknown labels and contradictory Creative Commons URLs."""
    if not isinstance(name, str) or not FREE_LICENCE.fullmatch(name):
        return False
    if not url:
        return True
    expected = urlsplit(_licence_url(name))
    actual = urlsplit(url)
    if (actual.hostname or "").removeprefix("www.") != "creativecommons.org":
        return expected.hostname != "creativecommons.org"
    parts = actual.path.lower().strip("/").split("/")
    if expected.hostname != "creativecommons.org":
        return parts[:3] in (["publicdomain", "mark", "1.0"], ["publicdomain", "zero", "1.0"])
    return parts[:3] == expected.path.strip("/").split("/")[:3]


def search(query, *, photos_only=False):
    """Return allowed candidates in preferred order and reasons for discarded results."""
    accepted, rejected = [], []
    if photos_only:
        query += ' -incategory:"AI-generated images"'
    for page in _query(photos_only=photos_only, generator="search", gsrsearch=query, gsrnamespace=6, gsrlimit=20,
                       gsrwhat="text"):
        try:
            candidate = _candidate(page)
            if photos_only and page["imageinfo"][0].get("mediatype") != "BITMAP":
                raise CommonsError(f"{candidate.credit.title}: expected a bitmap photo")
            accepted.append(candidate)
        except CommonsError as error:
            rejected.append(str(error))
    accepted.sort(key=lambda item: (item.width < 1280, item.width < item.height))
    return accepted, rejected


def _atomic_write(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as file:
        temp = Path(file.name)
        try:
            file.write(data)
            file.close()
            temp.replace(path)
        finally:
            temp.unlink(missing_ok=True)


def _jpeg(data):
    if data.startswith(b"\xff\xd8\xff"):
        return data
    try:
        result = subprocess.run(["ffmpeg", "-v", "error", "-i", "pipe:0", "-frames:v", "1", "-f", "image2pipe",
                                 "-c:v", "mjpeg", "pipe:1"], input=data, capture_output=True, check=True)
    except (OSError, subprocess.CalledProcessError) as error:
        raise CommonsError("Wikimedia thumbnail could not be converted to JPEG") from error
    if not result.stdout.startswith(b"\xff\xd8\xff"):
        raise CommonsError("Wikimedia thumbnail is not an image")
    return result.stdout


def get(title):
    """Return the local JPEG and its credit. A complete, allowed cache entry works offline."""
    title = " ".join(title.replace("_", " ").split())
    if not re.fullmatch(r"File:[^\[\]{}<>|#]+", title) or len(title) > 260:
        raise CommonsError("use an exact Commons title beginning with File:")
    digest = hashlib.sha256(title.encode("utf-8")).hexdigest()
    image, metadata = CACHE / f"{digest}.jpg", CACHE / f"{digest}.json"
    try:
        if image.stat().st_size:
            credit = Credit(**json.loads(metadata.read_text(encoding="utf-8")))
            if allowed_licence(credit.licence, credit.licence_url):
                if not credit.licence_url:
                    credit = Credit(credit.title, credit.author, credit.licence, _licence_url(credit.licence), credit.file_url)
                    _atomic_write(metadata, json.dumps(asdict(credit), ensure_ascii=False, indent=2).encode("utf-8"))
                return image, credit
    except (OSError, ValueError, TypeError):
        pass
    pages = _query(titles=title, redirects=1)
    if not pages:
        raise CommonsError(f"{title}: Commons file not found")
    candidate = _candidate(pages[0])
    data = _jpeg(_read(candidate.thumbnail))
    try:
        CACHE.mkdir(parents=True, exist_ok=True)
        _atomic_write(image, data)
        _atomic_write(metadata, json.dumps(asdict(candidate.credit), ensure_ascii=False, indent=2).encode("utf-8"))
    except OSError as error:
        raise CommonsError(f"{title}: cannot write the Commons cache: {error}") from error
    return image, candidate.credit


def photos(scene):
    """The photo records carried by a compiled scene, in display order."""
    if scene.get("photo"):
        return (scene["photo"],)
    if pair := scene.get("before_after"):
        return pair["before"], pair["after"]
    if split := scene.get("split"):
        return split["left"], split["right"]
    if board := scene.get("board"):
        return tuple(item["photo"] for item in board["items"] if item["kind"] == "photo")
    if cutout := scene.get("cutout"):
        if cutout["layout"] == "wall":
            return tuple(item["photo"] for item in cutout["items"])
        return (cutout["photo"],)
    extras = tuple(photo for photo in ((scene.get("wiki") or {}).get("photo"), (scene.get("post") or {}).get("portrait")) if photo)
    return extras


def _stage_clip(src, folder, source):
    target = Path(folder) / src
    if not target.is_file() or not target.stat().st_size:
        target.parent.mkdir(parents=True, exist_ok=True)
        local = Path(source or folder) / src
        with tempfile.TemporaryDirectory(dir=target.parent) as scratch:
            temp = Path(scratch) / target.name
            shutil.copyfile(local, temp)
            temp.replace(target)
    result = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                             "stream=duration:format=duration", "-of", "json", str(target)],
                            capture_output=True, text=True, check=True)
    info = json.loads(result.stdout)
    stream = info.get("streams", [])
    if not stream:
        raise ValueError("missing video stream")
    seconds = stream[0].get("duration")
    if seconds in (None, "N/A"):
        seconds = info.get("format", {}).get("duration", "0")
    length = float(seconds)
    if not isfinite(length) or length <= 0:
        raise ValueError("invalid video duration")
    return length


def stage_images(episode, folder, *, source=None):
    """Stage documentary media beside an episode and prepare offline photo depth."""
    import depth
    import images

    depths, clips = {}, {}
    for scene in episode["scenes"]:
        if clip := scene.get("clip"):
            src = clip["src"]
            try:
                if not CLIP_PATH.fullmatch(src) or not allowed_licence(clip["licence"], clip["licence_url"]):
                    raise ValueError("invalid clip path or licence")
                if src not in clips:
                    clips[src] = _stage_clip(src, folder, source)
                clip["length"] = clips[src]
            except (OSError, ValueError, subprocess.CalledProcessError) as error:
                raise CommonsError(f"beat {scene['id']}: cannot stage clip {src}: {error}") from error
        for photo in photos(scene):
            src = photo["src"]
            match = IMAGE_PATH.fullmatch(src) or images.IMAGE_PATH.fullmatch(src)
            if not match:
                raise CommonsError(f"beat {scene['id']}: invalid photo path {src}")
            cache = CACHE if src.startswith("images/commons/") else images.CACHE
            target = Path(folder) / src
            if not target.is_file() or not target.stat().st_size:
                try:
                    target.parent.mkdir(parents=True, exist_ok=True)
                    local = Path(source) / src if source else target
                    original = local if local.is_file() and local.stat().st_size else cache / match[1]
                    _atomic_write(target, original.read_bytes())
                except OSError as error:
                    raise CommonsError(f"beat {scene['id']}: cannot stage {photo['title']}: {error}") from error
            if photo is scene.get("photo") and photo.get("style") != "framed" and photo.get("motion") != "flat":
                if target not in depths:
                    depths[target] = depth.stage(target)
                if depths[target]:
                    photo["motion"] = "parallax"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("search").add_argument("query")
    commands.add_parser("get").add_argument("title")
    args = parser.parse_args()
    try:
        if args.command == "get":
            path, credit = get(args.title)
            print(json.dumps({"path": str(path), **asdict(credit)}, ensure_ascii=False, indent=2))
            return 0
        candidates, rejected = search(args.query)
        for candidate in candidates:
            print(f"{candidate.credit.title}\t{candidate.credit.licence}\t{candidate.width} × {candidate.height}")
        for reason in rejected:
            print(f"Skipped {reason}", file=sys.stderr)
        if not candidates:
            print("No freely licensed photos found", file=sys.stderr)
            return 1
    except CommonsError as error:
        print(error, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
