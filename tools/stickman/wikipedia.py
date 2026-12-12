"""Fetch plain Wikipedia intros at topic compile time and cache the API responses."""
import hashlib
import json
from pathlib import Path
import re
import tempfile
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

from commons import USER_AGENT

CACHE = Path(__file__).resolve().parents[2] / "storage" / "cache" / "wikipedia"
LANG = re.compile(r"[a-z]{2,12}(?:-[a-z0-9]{1,12}){0,2}")


def cache_path(article, lang):
    key = hashlib.sha256(f"{lang}:{article}".encode()).hexdigest()
    return CACHE / f"{key}.json"


def _fetch(article, lang):
    query = urlencode(dict(action="query", prop="extracts", exintro=1, explaintext=1,
                           redirects=1, titles=article, format="json", formatversion=2))
    request = Request(f"https://{lang}.wikipedia.org/w/api.php?{query}", headers={"User-Agent": USER_AGENT})
    with urlopen(request, timeout=20) as response:
        return json.load(response)


def _intro(data, lang):
    pages = data.get("query", {}).get("pages", [])
    if isinstance(pages, dict):
        pages = list(pages.values())  # Also accept the original Action API response format.
    if len(pages) != 1 or not pages[0].get("extract", "").strip():
        error = data.get("error", {}).get("info")
        raise ValueError(error or "Wikipedia returned no article intro")
    page = pages[0]
    title = page["title"]
    if not 1 <= len(title.encode("utf-16-le")) // 2 <= 72:
        raise ValueError("resolved Wikipedia article title must fit within 72 characters")
    slug = quote(title.replace(" ", "_"), safe="")
    return {"title": title, "intro": page["extract"].strip(), "url": f"https://{lang}.wikipedia.org/wiki/{slug}"}


def get(article, lang="en"):
    if not LANG.fullmatch(lang):
        raise ValueError("use a Wikipedia language code")
    path = cache_path(article, lang)
    try:
        if path.is_file():
            return _intro(json.loads(path.read_text(encoding="utf-8")), lang)
        data = _fetch(article, lang)
        intro = _intro(data, lang)
        path.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=path.parent) as folder:
            staged = Path(folder) / path.name
            staged.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
            staged.replace(path)
        return intro
    except (OSError, TypeError, KeyError, AttributeError, UnicodeError, json.JSONDecodeError) as error:
        raise ValueError(f"Wikipedia intro could not be read: {error}") from error
