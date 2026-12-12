"""Search and cache freely licensed documentary pictures."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, replace
import hashlib
from io import BytesIO
import json
import logging
import os
from pathlib import Path
import re
from threading import Event, Lock
from time import monotonic
from urllib.error import HTTPError
from urllib.parse import parse_qs, parse_qsl, quote, unquote, urlencode, urlsplit, urlunsplit
from urllib.request import Request, urlopen

import commons

try:
    from PIL import Image
except ImportError:
    Image = None

CACHE = commons.CACHE.parent / "images"
IMAGE_PATH = re.compile(r"images/search/([a-f0-9]{64}\.jpg)")
TIMEOUT = 15
LIMIT = 16
LOG = logging.getLogger(__name__)
WIKIMEDIA = "Wikimedia Commons"
MET = "The Metropolitan Museum of Art"
ARTIC = "Art Institute of Chicago"
ARTIC_HOSTS = {"api.artic.edu", "www.artic.edu"}
LOC = "Library of Congress"
SMITHSONIAN = "Smithsonian Open Access"
PDM = "https://creativecommons.org/publicdomain/mark/1.0/"
CC0 = "https://creativecommons.org/publicdomain/zero/1.0/"
LOC_BLOCKED = Event()
LOC_LOCK = Lock()
BANNED = {"pexels", "unsplash"}
OPENVERSE_SOURCES = {
    "wikimedia": WIKIMEDIA, "flickr": "Flickr", "met": MET, "artic": ARTIC,
    "loc": LOC, "smithsonian": SMITHSONIAN, "europeana": "Europeana",
    "rawpixel": "Rawpixel", "wellcome_collection": "Wellcome Collection",
}


@dataclass(frozen=True)
class Candidate:
    id: str
    title: str
    image_url: str
    width: int
    height: int
    author: str
    licence: str
    licence_url: str
    file_url: str
    source: str
    relevance: int = 0


def _digest(text):
    return hashlib.sha256(text.encode()).hexdigest()


def _read(url, *, deadline, limit=None, headers=None):
    timeout = min(TIMEOUT, deadline - monotonic())
    if timeout <= 0:
        raise TimeoutError("request budget exhausted")
    request_headers = {"User-Agent": commons.USER_AGENT, **(headers or {})}
    if urlsplit(url).hostname in ARTIC_HOSTS:
        request_headers["AIC-User-Agent"] = commons.USER_AGENT
    request = Request(url, headers=request_headers)
    with urlopen(request, timeout=timeout) as response:
        return response.read(limit) if limit is not None else response.read()


def _cached(url, suffix, read):
    path = CACHE / (_digest(url) + suffix)
    try:
        return path.read_bytes()
    except FileNotFoundError:
        data = read(url)
        path.parent.mkdir(parents=True, exist_ok=True)
        commons._atomic_write(path, data)
        return data


class Requests:
    """A search source shares a 15-second request budget."""
    def __init__(self):
        self.deadline = monotonic() + TIMEOUT

    def json(self, url, **params):
        if params:
            url += "?" + urlencode(params)
        return json.loads(self.bytes(url))

    def bytes(self, url):
        def read_json(addr):
            data = _read(addr, deadline=self.deadline)
            json.loads(data)
            return data

        return _cached(url, ".json", read_json)

    def size(self, url):
        if not _web_url(url):
            return 0, 0

        def prefix(addr):
            return _read(addr, deadline=self.deadline, limit=65536, headers={"Range": "bytes=0-65535"})

        try:
            return _dimensions(_cached(url, ".header", prefix))
        except (OSError, ValueError):
            return 0, 0


def _dimensions(data):
    if data.startswith(b"\x89PNG\r\n\x1a\n") and len(data) >= 24:
        return int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big")
    if data.startswith(b"\xff\xd8"):
        at = 2
        while at + 8 < len(data) and data[at] == 255:
            marker = data[at + 1]
            if marker == 255:
                at += 1
                continue
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                return int.from_bytes(data[at + 7:at + 9], "big"), int.from_bytes(data[at + 5:at + 7], "big")
            if marker in (0xDA, 0xD9):
                break
            at += 2 + int.from_bytes(data[at + 2:at + 4], "big")
    return 0, 0


def _web_url(url):
    if not isinstance(url, str):
        return ""
    if url.startswith("//"):
        url = "https:" + url
    parsed = urlsplit(url)
    domains = (parsed.hostname or "").split(".")
    if parsed.scheme not in ("http", "https") or not parsed.hostname or parsed.username:
        return ""
    if BANNED.intersection(domains):
        return ""
    return urlunsplit(parsed._replace(scheme="https", fragment=""))


def _text(value):
    return commons.plain(value) if isinstance(value, str) else ""


def _int(value):
    return int(value) if str(value).isdigit() else 0


def _candidate(source, ident, rank, title, url, size, author, licence, licence_url, page):
    image_url, file_url = _web_url(url), _web_url(page)
    title = _text(title)
    if not (ident and title and image_url and file_url and commons.allowed_licence(licence, licence_url)):
        return None
    if commons.GENERATED.search(title):
        return None
    return Candidate(str(ident), title, image_url, *map(_int, size), _text(author) or "Unknown author",
                     licence, _web_url(licence_url) or commons._licence_url(licence), file_url, source, rank)


def _commons(query, requests):
    pages = commons._query(read=requests.bytes, generator="search", gsrsearch=query + " filetype:bitmap",
                           gsrnamespace=6, gsrlimit=LIMIT, gsrwhat="text")
    for rank, page in enumerate(sorted(pages, key=lambda page: page.get("index", LIMIT))):
        try:
            photo = commons._candidate(page)
        except commons.CommonsError:
            continue
        info = page["imageinfo"][0]
        credit = photo.credit
        yield _candidate(WIKIMEDIA, page.get("pageid") or credit.title, rank, credit.title, photo.thumbnail,
                         (info.get("thumbwidth", photo.width), info.get("thumbheight", photo.height)),
                         credit.author, credit.licence, credit.licence_url, credit.file_url)


def _openverse(query, requests):
    data = requests.json("https://api.openverse.org/v1/images/", q=query, license="pdm,cc0,by,by-sa", page_size=LIMIT)
    for rank, item in enumerate(data["results"]):
        provider = (item.get("provider") or "").lower()
        source = (item.get("source") or provider).lower()
        if BANNED.intersection((provider, source)) or item.get("mature"):
            continue
        if any(commons.GENERATED.search(_text(tag.get("name"))) for tag in item.get("tags") or []):
            continue
        kind = item.get("license")
        if kind in ("cc0", "pdm"):
            licence = "CC0 1.0" if kind == "cc0" else "Public domain"
        elif kind in ("by", "by-sa"):
            licence = f"CC {kind.upper()} {item.get('license_version')}"
        else:
            continue
        name = OPENVERSE_SOURCES.get(source, source.replace("_", " ").title() or "Openverse")
        size = item.get("width"), item.get("height")
        candidate = _candidate(name, item.get("id"), rank, item.get("title"), item.get("url"), size,
                               item.get("creator"), licence, item.get("license_url") or (PDM if kind == "pdm" else ""),
                               item.get("foreign_landing_url"))
        if candidate:
            if not all(size):
                width, height = requests.size(candidate.image_url)
                candidate = replace(candidate, width=width, height=height)
            yield candidate


def _met(query, requests):
    api = "https://collectionapi.metmuseum.org/public/collection"
    data = requests.json(api + "/v1.1/search", q=query, hasImages="true", limit=LIMIT)
    for rank, ident in enumerate(data["objectIDs"] or []):
        try:
            item = requests.json(f"{api}/v1/objects/{ident}")
        except HTTPError as error:
            if error.code != 404:
                raise
            continue
        url = item.get("primaryImage") or item.get("primaryImageSmall")
        if item.get("isPublicDomain") is True and url:
            yield _candidate(MET, ident, rank, item.get("title"), url, requests.size(url),
                             item.get("artistDisplayName") or item.get("culture"),
                             "Public domain", PDM, item.get("objectURL"))


def _artic(query, requests):
    data = requests.json("https://api.artic.edu/api/v1/artworks/search", q=query, limit=LIMIT,
                         fields="id,title,artist_title,image_id,is_public_domain",
                         **{"query[term][is_public_domain]": "true"})
    base = data["config"]["iiif_url"]
    for rank, item in enumerate(data["data"]):
        if item.get("is_public_domain") is not True or not item.get("image_id"):
            continue
        iiif = f"{base}/{quote(item['image_id'], safe='')}"
        url = f"{iiif}/full/1686,/0/default.jpg"
        width, height = requests.size(url)
        if not width:
            smaller = f"{iiif}/full/843,/0/default.jpg"
            if (size := requests.size(smaller))[0]:
                url, (width, height) = smaller, size
        ident = item["id"]
        yield _candidate(ARTIC, ident, rank, item.get("title"), url, (width, height), item.get("artist_title"),
                         "Public domain", PDM, f"https://www.artic.edu/artworks/{ident}")


def _loc_rights(item):
    if item.get("access_restricted") or item.get("restriction"):
        return ""
    for field in ("rights_advisory", "rights_information", "rights"):
        rights = item.get(field)
        if rights:
            notes = [_text(note).lower() for note in (rights if isinstance(rights, list) else [rights])]
            # A qualified or conflicting advisory needs human review.
            if all(re.fullmatch(r"(?:no known (?:copyright )?restrictions(?: on publication)?|"
                                r"(?:in the )?public domain)\.?\s*(?:https?://\S+)?", note) for note in notes):
                return "Public domain" if any("public domain" in note for note in notes) else ""
            return ""
    return ""


def _loc_image(data, urls, requests):
    sizes = []
    for resource in data.get("resources") or []:
        for files in resource.get("files") or []:
            for file in files:
                if file.get("mimetype") in ("image/jpeg", "image/png") and (url := _web_url(file.get("url"))):
                    sizes.append((_int(file.get("width")), _int(file.get("height")), url))
    for raw in urls if isinstance(urls, list) else [urls]:
        if url := _web_url(raw):
            dimensions = parse_qs(urlsplit(raw).fragment)
            sizes.append((_int(dimensions.get("w", [0])[0]), _int(dimensions.get("h", [0])[0]), url))
    for width, height, url in sorted(sizes, reverse=True):
        if urlsplit(url).hostname in ("tile.loc.gov", "cdn.loc.gov", "lcweb2.loc.gov") and "/static/" not in url:
            return url, (width, height) if width and height else requests.size(url)
    return "", (0, 0)


def _loc(query, requests):
    with LOC_LOCK:
        if LOC_BLOCKED.is_set():
            return
        try:
            yield from _loc_results(query, requests)
        except HTTPError as error:
            if error.code == 403:
                LOC_BLOCKED.set()  # A new compiler process can try the source again.
            raise


def _loc_results(query, requests):
    data = requests.json("https://www.loc.gov/photos/", q=query, fo="json", c=LIMIT)
    for rank, result in enumerate(data["results"]):
        page = _web_url(result.get("id"))
        if not page or urlsplit(page).hostname not in ("www.loc.gov", "loc.gov") or "/item/" not in page:
            continue
        try:
            item = result.get("item") or {}
            data = result if item.get("rights_advisory") else requests.json(page, fo="json")
        except HTTPError as error:
            if error.code != 404:
                raise
            continue
        item = data.get("item") or {}
        licence = _loc_rights({**result, **item})
        if not licence:
            continue
        urls = item.get("image_url") or result.get("image_url") or []
        url, size = _loc_image(data, urls, requests)
        if not url:
            continue
        author = item.get("contributor_names") or item.get("creator") or item.get("contributors") or result.get("contributor") or ""
        if isinstance(author, list):
            author = ", ".join(name for entry in author for name in (entry if isinstance(entry, dict) else [entry])
                               if isinstance(name, str))
        yield _candidate(LOC, page, rank, item.get("title") or result.get("title"), url, size, author,
                         licence, PDM, page)


def _smithsonian(query, requests):
    key = os.environ.get("SMITHSONIAN_API_KEY")
    if not key:
        return
    data = requests.json("https://api.si.edu/openaccess/api/v1.0/search",
                         q=f"({query}) AND online_media_type:Images AND media_usage:CC0", rows=LIMIT, api_key=key)
    for rank, item in enumerate(data["response"]["rows"]):
        if item.get("type") != "edanmdm":
            continue
        content = item.get("content", {})
        desc = content.get("descriptiveNonRepeating", {})
        names = content.get("freetext", {}).get("name", [])
        author = ", ".join(name["content"] for name in names
                           if name.get("label", "").casefold() in ("artist", "photographer", "maker", "creator")
                           and name.get("content"))
        page = desc.get("record_link") or ("https://www.si.edu/object/" + quote(item.get("url", ""), safe=":"))
        for media in desc.get("online_media", {}).get("media", []):
            if media.get("type") != "Images" or media.get("usage", {}).get("access") != "CC0":
                continue
            jpeg = next((asset for asset in media.get("resources", [])
                         if asset.get("label") == "High-resolution JPEG"), {})
            url = jpeg.get("url") or media.get("content")
            if not url:
                continue
            ident = media.get("idsId") or media.get("id") or url
            size = (jpeg.get("width"), jpeg.get("height"))
            yield _candidate(SMITHSONIAN, ident, rank, item.get("title"), url,
                             size if all(size) else requests.size(url), author, "CC0 1.0", CC0, page)


SOURCES = {WIKIMEDIA: _commons, "Openverse": _openverse, MET: _met, ARTIC: _artic,
           LOC: _loc, SMITHSONIAN: _smithsonian}


def _source(name, search, query):
    if name == LOC and LOC_BLOCKED.is_set():
        return []
    found = []
    try:
        found.extend(photo for photo in search(query, Requests()) if photo is not None)
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
        reason = f"HTTP {error.code}" if isinstance(error, HTTPError) else type(error).__name__
        LOG.warning("%s image search stopped (%s)", name, reason)
    return found


def search_sources(query):
    """Return usable metadata by provider, before cross-provider deduplication."""
    with ThreadPoolExecutor(max_workers=len(SOURCES)) as pool:
        futures = {name: pool.submit(_source, name, source, query) for name, source in SOURCES.items()
                   if name != SMITHSONIAN or os.environ.get("SMITHSONIAN_API_KEY")}
        return {name: future.result() for name, future in futures.items()}


def _title(title):
    title = re.sub(r"\.(?:jpe?g|png|webp|tiff?|gif|svg)$", "", title.casefold().removeprefix("file:"))
    return " ".join(re.findall(r"[^\W_]+", title))


def _url_key(url):
    parsed = urlsplit(url)
    host = (parsed.hostname or "").removeprefix("www.")
    path = unquote(parsed.path).rstrip("/").replace("_", " ")
    if host in ("upload.wikimedia.org", "thumb.wikimedia.org") and "/commons/" in path:
        # Original and scaled thumbnails share the hashed directory and file name.
        parts = path.split("/")
        if "thumb" in parts:
            parts.remove("thumb")
            parts.pop()
        return "commons.wikimedia.org/wiki/File:" + parts[-1]
    if host == "ids.si.edu" and (ident := parse_qs(parsed.query).get("id")):
        return f"{host}/{ident[0].removesuffix('.jpg')}"
    ignored = {"w", "h", "width", "height", "size", "maxsize", "fbclid", "gclid"}
    params = sorted((name, value) for name, value in parse_qsl(parsed.query)
                    if name.casefold() not in ignored and not name.casefold().startswith("utm_"))
    return host + path + ("?" + urlencode(params) if params else "")


def photo_keys(title, page=""):
    return {("title", _title(title))} | ({("url", _url_key(page))} if page else set())


def candidate_keys(photo):
    return photo_keys(photo.title, photo.file_url) | {
        ("id", photo.source, photo.id), ("url", _url_key(photo.image_url)),
    }


def rank(query, candidates):
    """Prefer relevant, large landscape pictures and keep one of each duplicate."""
    terms = set(_title(query).split())

    def score(photo):
        matches = len(terms.intersection(_title(photo.title).split()))
        return (-matches, photo.width < 1280, not (photo.width >= photo.height > 0), photo.relevance,
                -min(photo.width, 1920))

    seen, ranked = set(), []
    for photo in sorted(candidates, key=score):
        keys = candidate_keys(photo)
        if not seen.intersection(keys):
            ranked.append(photo)
        seen.update(keys)
    return ranked


def search(query):
    return rank(query, (photo for group in search_sources(query).values() for photo in group))


def get(photo):
    """Download an allowed picture to the atomic JPEG cache and return its episode record."""
    if not commons.allowed_licence(photo.licence, photo.licence_url):
        raise ValueError(f"licence {photo.licence!r} is not allowed")
    url = _web_url(photo.image_url)
    if not url:
        raise ValueError("invalid image URL")
    _cached(url, ".jpg", lambda addr: commons._jpeg(_read(addr, deadline=monotonic() + TIMEOUT)))
    return record(photo)


def record(photo):
    name = _digest(_web_url(photo.image_url)) + ".jpg"
    return {"src": f"images/search/{name}", "title": photo.title, "author": photo.author,
            "licence": photo.licence, "licence_url": photo.licence_url, "file_url": photo.file_url, "source": photo.source}


def fingerprints(path):
    """Hash the JPEG and, when Pillow is installed, its visual content."""
    data = path.read_bytes()
    exact = hashlib.sha256(data).hexdigest()
    if Image is not None:
        try:
            with Image.open(BytesIO(data)) as photo:
                pixels = list(photo.convert("L").resize((9, 8), Image.Resampling.LANCZOS).getdata())
            visual = sum((pixels[i] > pixels[i + 1]) << bit
                         for bit, i in enumerate(row * 9 + col for row in range(8) for col in range(8)))
            if 8 <= bin(visual).count("1") <= 56:
                return exact, visual
        except (OSError, ValueError, Image.DecompressionBombError):
            pass
    return exact, None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("query")
    args = parser.parse_args()
    logging.basicConfig(level=logging.WARNING)
    groups = search_sources(args.query)
    for source, candidates in groups.items():
        print(f"{source}\t{len(rank(args.query, candidates))}")
    print(f"Unique total\t{len(rank(args.query, (photo for group in groups.values() for photo in group)))}")


if __name__ == "__main__":
    main()
