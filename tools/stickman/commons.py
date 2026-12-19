"""Find and cache freely licensed Wikimedia Commons photos."""
import argparse
from dataclasses import asdict, dataclass
from html.parser import HTMLParser
import hashlib
from io import BytesIO
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from urllib.error import URLError
from urllib.parse import urlencode, urlsplit, urlunsplit
from urllib.request import Request, urlopen
import repo_paths

API = "https://commons.wikimedia.org/w/api.php"
WIKIPEDIA_API = "https://en.wikipedia.org/w/api.php"
USER_AGENT = "auto-video-generator/1.0 (documentary cards)"
CACHE = repo_paths.CACHE_ROOT / "commons"
IMAGE_PATH = re.compile(r"images/commons/([a-f0-9]{64}\.jpg)")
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


def _query(*, read=None, photos_only=False, api=API, **params):
    fields = "url|extmetadata|size|mediatype" if photos_only else "url|extmetadata|size"
    url = api + "?" + urlencode(dict(action="query", format="json", formatversion=2, prop="imageinfo",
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
        raise CommonsError(f"{title}: licence {licence or 'unknown'} is not allowed" + licence_fallback(licence))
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


def licence_fallback(licence):
    """What to use instead when a file's licence is refused. GFDL-only files are common among aviation and older
    news photos on Commons, and the GFDL asks for its whole text beside the picture, which a video cannot carry."""
    if "gfdl" in (licence or "").casefold() or "gnu free documentation" in (licence or "").casefold():
        return ("; the GFDL needs its full text shown with the picture, so use AP footage (a clip) or a CC BY or "
                "CC BY-SA photo of the same subject instead")
    return "; use a public domain, CC0, CC BY or CC BY-SA file, or a clip, instead"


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


def courtesy_photo(*, wikipedia_file=None, url=None, courtesy=None):
    """Cache an explicitly sourced courtesy picture using the existing JPEG staging path."""
    if wikipedia_file:
        title = " ".join(wikipedia_file.replace("_", " ").split())
        key = f"wikipedia\n{title}"
    else:
        parsed = urlsplit(url)
        if parsed.scheme not in ("http", "https") or not parsed.hostname or parsed.username is not None:
            raise CommonsError("give the picture's HTTP source URL")
        if not courtesy:
            raise CommonsError("a direct picture URL requires courtesy")
        title = "Courtesy photo"
        key = f"url\n{url}"
    digest = hashlib.sha256(key.encode()).hexdigest()
    image, metadata = CACHE / f"{digest}.jpg", CACHE / f"{digest}.json"
    try:
        if image.stat().st_size:
            credit = Credit(**json.loads(metadata.read_bytes()))
            if credit.licence == "courtesy":
                return image, credit
    except (OSError, ValueError, TypeError):
        pass
    if wikipedia_file:
        pages = _query(api=WIKIPEDIA_API, photos_only=True, titles=title, redirects=1)
        page = next(iter(pages), {})
        info = next(iter(page.get("imageinfo", [])), {})
        if info.get("mediatype") not in ("BITMAP", "DRAWING") or not info.get("descriptionurl"):
            raise CommonsError(f"{title}: English Wikipedia picture not found")
        fields = info.get("extmetadata", {})
        labels = " ".join(plain(fields.get(name, {}).get("value", "")) for name in
                          ("Categories", "ImageDescription", "Credit", "Artist"))
        thumbnail = urlsplit(info.get("thumburl") or info.get("url", ""))
        if thumbnail.scheme != "https" or thumbnail.hostname not in ("upload.wikimedia.org", "thumb.wikimedia.org"):
            raise CommonsError(f"{title}: Wikipedia did not supply a usable thumbnail")
        title = page["title"]
        author = _undoubled(plain(fields.get("Artist", {}).get("value", ""))) or "Wikipedia"
        download = urlunsplit(thumbnail._replace(query="", fragment=""))
        file_url = info["descriptionurl"]
    else:
        author, download, file_url, labels = "", url, url, url
    if GENERATED.search(f"{title} {labels} {courtesy or ''}"):
        raise CommonsError(f"{title}: AI-generated images are not allowed")
    credit = Credit(title, author or courtesy, "courtesy", "", file_url)
    data = _jpeg(_read(download))
    CACHE.mkdir(parents=True, exist_ok=True)
    _atomic_write(image, data)
    _atomic_write(metadata, json.dumps(asdict(credit), ensure_ascii=False).encode())
    return image, credit


def crop_photo(image, crop):
    """Cache a panel as a separate JPEG, keeping the original available for other shots."""
    try:
        from PIL import Image, ImageOps
    except ImportError as error:
        raise CommonsError("photo crops require Pillow") from error

    digest = hashlib.sha256(f"{image.name}\ncrop\n{crop}".encode()).hexdigest()
    target = image.with_name(f"{digest}.jpg")
    if target.is_file() and target.stat().st_size:
        return target

    x, y, w, h = crop
    with Image.open(image) as original:
        photo = ImageOps.exif_transpose(original)
        left, top = round(x * photo.width), round(y * photo.height)
        right, bottom = round((x + w) * photo.width), round((y + h) * photo.height)
        if right - left < 640:
            raise CommonsError(f"photo crop is {right - left} px wide (minimum 640 px)")
        if bottom == top:
            raise CommonsError("photo crop must be at least 1 px high")
        output = BytesIO()
        photo.crop((left, top, right, bottom)).convert("RGB").save(output, format="JPEG", quality=95)
    _atomic_write(target, output.getvalue())
    return target


def photos(scene):
    """The photo records carried by a compiled scene, in display order."""
    return _shot_photos(scene) + effect_photos(scene)


def effect_photos(scene):
    """The pictures the effects of docs/plan-effects-and-script.md add to a scene: a host backdrop, swapping page
    insets, flags and faces on a map, photos hanging from a timeline and the photo dimmed behind a number."""
    found = [((scene.get("host") or {}).get("backdrop") or {}).get("photo"),
             *((scene.get("page") or {}).get("photos") or []),
             *(region.get("flag") for region in (scene.get("map") or {}).get("regions") or [] if isinstance(region, dict)),
             *(face.get("photo") for face in (scene.get("map") or {}).get("faces") or []),
             *(event.get("photo") for event in (scene.get("chronology") or {}).get("events") or []),
             (((scene.get("number") or {}).get("behind")) or {}).get("photo")]
    return tuple(photo for photo in found if isinstance(photo, dict) and photo.get("src"))


def _shot_photos(scene):
    host = scene.get("host") or {}
    if host.get("beside") or (host.get("screen") or {}).get("photo"):
        # Wave 3 A3: the wall screen behind the host shows the last shot's photo again; it is staged and credited too.
        return tuple(photo for photo in ((host.get("beside") or {}).get("photo"), (host.get("screen") or {}).get("photo"))
                     if photo)
    if photo := (scene.get("map_beside") or {}).get("photo"):
        return (photo,)
    if scene.get("photo"):
        return (scene["photo"],)
    if pair := scene.get("before_after"):
        return pair["before"], pair["after"]
    if split := scene.get("split"):
        return split["left"], split["right"]
    if board := scene.get("board"):
        return tuple(item["photo"] for item in board["items"] if item["kind"] == "photo")
    if cutout := scene.get("cutout"):
        if cutout["layout"] != "subject":
            return tuple(item["photo"] for item in cutout["items"])
        return (cutout["photo"],)
    if page := scene.get("page"):
        return tuple(page[field] for field in ("photo", "over_photo") if field in page)
    extras = tuple(photo for photo in ((scene.get("wiki") or {}).get("photo"), (scene.get("post") or {}).get("portrait"),
                                       (scene.get("headline") or {}).get("photo"),
                                       # Wave 3 D4: a real face on a name card is staged and credited too.
                                       (scene.get("person") or {}).get("photo")) if photo)
    return extras


PAGE_PATH = re.compile(r"images/pages/([a-f0-9]{64}\.png)")


def stage_page(scene, src, folder, source=None):
    """Copy a captured real page (compile_topic.real_page) beside the episode."""
    match = PAGE_PATH.fullmatch(src)
    if not match:
        raise CommonsError(f"beat {scene}: invalid page capture path {src}")
    target = Path(folder) / src
    if target.is_file() and target.stat().st_size:
        return
    local = Path(source) / src if source else target
    original = local if local.is_file() and local.stat().st_size else repo_paths.CACHE_ROOT / "pages" / match[1]
    try:
        target.parent.mkdir(parents=True, exist_ok=True)
        _atomic_write(target, original.read_bytes())
    except OSError as error:
        raise CommonsError(f"beat {scene}: cannot stage the captured page: {error}") from error


def stage_images(episode, folder, *, source=None):
    """Stage documentary media beside an episode and prepare offline photo depth."""
    import depth
    import images

    depths = {}
    for scene in episode["scenes"]:
        if real := (scene.get("page") or {}).get("real"):
            stage_page(scene["id"], real["src"], folder, source)
        # Clips are staged by clips.stage.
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
            # A framed photo holds still in its frame, so it needs depth only when it asks for parallax.
            parallax = photo.get("motion") != "flat" and (photo.get("style") != "framed" or photo.get("motion") == "parallax")
            if photo is scene.get("photo") and parallax:
                if target not in depths:
                    # A packed job ships the depth map made where the model runs (episode_job.py pack), so a
                    # server without torch keeps the real 3D parallax instead of the heuristic.
                    shipped = Path(source) / (src + depth.SUFFIX) if source else None
                    sidecar = target.with_name(target.name + depth.SUFFIX)
                    if shipped and shipped.is_file() and shipped.stat().st_size and shipped != sidecar:
                        _atomic_write(sidecar, shipped.read_bytes())
                        depths[target] = sidecar
                    elif sidecar.is_file() and sidecar.stat().st_size and not depth.model_available():
                        depths[target] = sidecar
                    else:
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
