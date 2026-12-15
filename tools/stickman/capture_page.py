"""Save a real page as a picture and find the quoted words on it (docs/plan-purulia-version-3.md part 2).

    python3 capture_page.py SOURCE --quote "too much to hold" --out topics/captures/court-p34.png [--page 34]
    python3 capture_page.py --topic topics/purulia-arms-drop.json [--force]

SOURCE is a web address, a PDF (a file or a web address ending in .pdf, with --page) or a picture of a document
(read with tesseract when it is installed). The capture is written as a PNG with a JSON file beside it
(`<name>.png.json`) that holds the source, the date and, for every quoted word, its boxes as fractions of the picture.
The tool fails when a quote is not on the page, so a quote on screen can never be wrong.

Web pages are opened in the headless Chrome the animator renders with (tools/animator/capture-page.ts). Cookie and
consent boxes, adverts, sticky bars and pop-ups are hidden before the picture is taken and the empty margins are cropped
away; the article's own words and layout are never changed. A PDF page is kept whole, so its court heading shows.

With --topic, every `page` show that has `image` and `capture` ({"from": SOURCE, "page": N, "hide": [selectors]}) is
captured to its `image` path, relative to the topic file, with the show's `highlight` as the quote. Existing captures
are kept unless --force is given. Captures are other people's pages, so topics/captures/ stays out of git.
"""
import argparse
import datetime
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from html import unescape
from pathlib import Path

from PIL import Image

from repo_paths import ROOT

CAPTURE_VERSION = 3
ANIMATOR = ROOT / "tools" / "animator"
PDF_DPI = 300  # the camera goes close to the quote, so the print has to stay sharp
PICTURE_SUFFIXES = (".png", ".jpg", ".jpeg", ".webp", ".tif", ".tiff")
# Room kept around the text when the margins are cropped, as a share of the picture's width.
MARGIN = 0.03
# A web capture keeps the page from its masthead to a little past the quote.
BELOW_QUOTE = 0.60


class CaptureError(Exception):
    pass


def letters(text):
    return re.sub(r"[\W_]+", "", unescape(text).casefold())


def locate(words, quote):
    """The boxes of every word of `quote`, in order, from `words` (text, [[x, y, w, h], ...]) in reading order.
    Matching ignores case, spacing and punctuation, so a quote split across lines or hyphenated still matches."""
    stream, owner = [], []
    for index, (text, _) in enumerate(words):
        for char in letters(text):
            stream.append(char)
            owner.append(index)
    stream = "".join(stream)
    tokens = [token for token in (letters(word) for word in quote.split()) if token]
    if not tokens:
        raise CaptureError(f"the quote {quote!r} has no words")
    at = stream.find("".join(tokens))
    if at < 0:
        raise CaptureError(f"the quote {quote!r} is not on the page")
    found = []
    for token in tokens:
        indices = sorted(set(owner[at:at + len(token)]))
        found.append([box for index in indices for box in words[index][1]])
        at += len(token)
    return found


def line_box(words, quote):
    """The quote's own lines at the full width of their paragraph or headline, as one box: the words beside it up to a
    gap wider than a column's word spacing. The camera frames this, so a viewer reads the sentence and not half of it."""
    boxes = [box for _, rects in words for box in rects]
    found = [box for word in quote for box in word]
    left = min(x for x, _, _, _ in found)
    right = max(x + w for x, _, w, _ in found)
    def printed_line(x, y, w, h):
        row = sorted(box for box in boxes if abs(box[1] + box[3] / 2 - y - h / 2) < h * 0.5)
        near, far = x, x + w
        for box in reversed([box for box in row if box[0] < x]):
            if near - box[0] - box[2] > 2 * h:
                break
            near = min(near, box[0])
        for box in row:
            if box[0] > x:
                if box[0] - far > 2 * h:
                    break
                far = max(far, box[0] + box[2])
        return near, far

    for x, y, w, h in found:
        near, far = printed_line(x, y, w, h)
        left, right = min(left, near), max(right, far)
    # The lines of the same paragraph or headline above and below can be wider; the camera has to fit them too.
    for start, step in ((min(found, key=lambda box: box[1]), -1), (max(found, key=lambda box: box[1]), 1)):
        at = start
        for _ in range(3):
            beside = [box for box in boxes if abs(box[3] - at[3]) < at[3] * 0.15 and left - box[2] < box[0] < right
                      and 0.5 * at[3] < step * (box[1] - at[1]) < 2.2 * at[3]]
            if not beside:
                break
            at = min(beside, key=lambda box: abs(box[1] - at[1]))
            near, far = printed_line(*at)
            left, right = min(left, near), max(right, far)
    top = min(y for _, y, _, _ in found)
    return [left, top, right - left, max(y + h for _, y, _, h in found) - top]


def content_box(words, width, height):
    boxes = [box for _, rects in words for box in rects]
    if not boxes:
        raise CaptureError("no words were found on the page")
    pad = MARGIN * width
    left = max(0, min(x for x, _, _, _ in boxes) - pad)
    top = max(0, min(y for _, y, _, _ in boxes) - pad)
    right = min(width, max(x + w for x, _, w, _ in boxes) + pad)
    bottom = min(height, max(y + h for _, y, _, h in boxes) + pad)
    return left, top, right, bottom


def crop_box(words, quotes, width, height, *, whole):
    """The part of the picture to keep: all of a document's page, its white margins included, so it reads as a sheet.
    A web page keeps its top (a masthead is often a picture with no words), loses its empty sides, and ends a little
    past the last quote, so the comments and footer are not in it."""
    left, _, right, bottom = content_box(words, width, height)
    top = 0
    if whole:
        return 0, 0, round(width), round(height)
    last = max(y + h for quote in quotes for word in quote for _, y, _, h in word)
    bottom = min(bottom, last + max(BELOW_QUOTE * (right - left), MARGIN * width))
    return tuple(round(value) for value in (left, top, right, bottom))


MASTHEAD_SHARE = 0.1  # the masthead strip takes a band of the page this share of its width tall


def masthead_box(words, box, *, web):
    """The page's own top for the masthead strip (docs/plan-purulia-version-4.md part 2), as fractions of the
    cropped picture: a web page's top, where the site's name and logo sit, or a document's first printed lines (the
    court or the paper), a band a tenth of the page's width tall."""
    left, top, right, bottom = box
    width, height = right - left, bottom - top
    start = 0.0
    if not web:
        boxes = [rect for _, rects in words for rect in rects]
        start = max(0.0, min((y for _, y, _, _ in boxes), default=top) - top - MARGIN * width / 2)
    band = min(MASTHEAD_SHARE * width, height - start)
    return [0.0, round(start / height, 5), 1.0, round(band / height, 5)]


def fractions(quotes, box):
    left, top, right, bottom = box
    width, height = right - left, bottom - top
    return [[[[round((x - left) / width, 5), round((y - top) / height, 5), round(w / width, 5), round(h / height, 5)]
              for x, y, w, h in word] for word in quote] for quote in quotes]


def fetch(source, folder):
    """A local path for `source`; a web address is downloaded into `folder`."""
    if not re.match(r"https?://", source):
        path = Path(urllib.request.url2pathname(source[7:]) if source.startswith("file://") else source).expanduser()
        if not path.is_file():
            raise CaptureError(f"{source} does not exist")
        return path
    target = Path(folder) / ("download" + (Path(source.split("?")[0]).suffix or ".bin"))
    request = urllib.request.Request(source, headers={"User-Agent": "Mozilla/5.0 (auto-video-generator page capture)"})
    try:
        with urllib.request.urlopen(request, timeout=60) as response, open(target, "wb") as out:
            shutil.copyfileobj(response, out)
    except OSError as error:
        raise CaptureError(f"cannot download {source}: {error}") from error
    return target


def is_pdf(source, path=None):
    if path is not None and Path(path).is_file():
        with open(path, "rb") as handle:
            return handle.read(5) == b"%PDF-"
    return source.split("?")[0].lower().endswith(".pdf")


def pdf_page(path, page, folder):
    """The page as a picture, with its words in pixels."""
    if not page or page < 1:
        raise CaptureError("a PDF needs --page (counted from 1)")
    stem = Path(folder) / "page"
    for tool in ("pdftoppm", "pdftotext"):
        if not shutil.which(tool):
            raise CaptureError(f"{tool} is missing; install poppler (brew install poppler)")
    run = lambda *args: subprocess.run(args, check=True, capture_output=True, text=True)
    try:
        run("pdftoppm", "-f", str(page), "-l", str(page), "-r", str(PDF_DPI), "-png", "-singlefile", str(path), str(stem))
        layout = run("pdftotext", "-f", str(page), "-l", str(page), "-bbox", str(path), "-").stdout
    except subprocess.CalledProcessError as error:
        raise CaptureError(f"cannot read page {page} of {path}: {error.stderr.strip()}") from error
    image = Image.open(f"{stem}.png")
    size = re.search(r'<page width="([\d.]+)" height="([\d.]+)"', layout)
    if not size:
        raise CaptureError(f"{path} has no page {page}")
    scale = image.width / float(size[1])
    words = []
    for match in re.finditer(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>', layout):
        x0, y0, x1, y1 = (float(value) * scale for value in match.groups()[:4])
        words.append((match[5], [[x0, y0, x1 - x0, y1 - y0]]))
    if not words:
        raise CaptureError(f"page {page} of {path} has no text layer; save it as a picture and capture that with "
                           "tesseract installed")
    return image, words


def picture_page(path):
    """A photographed or scanned document, read with tesseract."""
    if not shutil.which("tesseract"):
        raise CaptureError("reading a picture of a document needs tesseract (brew install tesseract)")
    image = Image.open(path)
    tsv = subprocess.run(["tesseract", str(path), "stdout", "tsv"], check=True, capture_output=True, text=True).stdout
    words = []
    for row in tsv.splitlines()[1:]:
        cells = row.split("\t")
        if len(cells) == 12 and cells[11].strip() and float(cells[10]) >= 0:
            x, y, w, h = (float(value) for value in cells[6:10])
            words.append((cells[11], [[x, y, w, h]]))
    return image, words


def web_page(url, hide, quotes, folder):
    png, data = Path(folder) / "web.png", Path(folder) / "web.json"
    command = ["npx", "tsx", "capture-page.ts", url, str(png), str(data)]
    for quote in quotes:
        command += ["--quote", quote]
    for selector in hide:
        command += ["--hide", selector]
    result = subprocess.run(command, cwd=ANIMATOR, capture_output=True, text=True)
    if result.returncode:
        raise CaptureError(f"cannot open {url}: {(result.stderr or result.stdout).strip()[-400:]}")
    found = json.loads(data.read_text())
    scale = found["scale"]
    words = [(word["t"], [[value * scale for value in box] for box in word["r"]]) for word in found["words"]]
    return Image.open(png), words


def capture(source, quotes, out, *, page=None, hide=(), now=None):
    """Capture `source` to `out` (a .png) and its sidecar; return the sidecar's contents."""
    out = Path(out)
    if out.suffix.lower() != ".png":
        raise CaptureError("save captures as .png")
    with tempfile.TemporaryDirectory(prefix="capture-") as folder:
        web = bool(re.match(r"(https?|file)://", source)) and not is_pdf(source)
        if web:
            image, words = web_page(source, hide, quotes, folder)
        else:
            path = fetch(source, folder)
            if is_pdf(source, path):
                image, words = pdf_page(path, page, folder)
            elif path.suffix.lower() in PICTURE_SUFFIXES:
                image, words = picture_page(path)
            else:
                raise CaptureError(f"{source} is not a web page, a PDF or a picture")
        found = [locate(words, quote) for quote in quotes]
        box = crop_box(words, found, image.width, image.height, whole=not web)
        cropped = image.convert("RGB").crop(box)
        out.parent.mkdir(parents=True, exist_ok=True)
        cropped.save(out, optimize=True)
    record = {"capture": CAPTURE_VERSION, "source": source, **({"page": page} if page else {}),
              "captured": (now or datetime.date.today()).isoformat(), "width": cropped.width, "height": cropped.height,
              "sha256": hashlib.sha256(out.read_bytes()).hexdigest(),
              "masthead": masthead_box(words, box, web=web),
              "quotes": [{"text": quote, "words": boxes, "line": line[0][0]} for quote, boxes, line in
                         zip(quotes, fractions(found, box), fractions([[[line_box(words, quote)]] for quote in found], box))]}
    sidecar(out).write_text(json.dumps(record, ensure_ascii=False) + "\n")
    return record


def sidecar(image):
    image = Path(image)
    return image.with_name(image.name + ".json")


def read(image, quote):
    """The capture record for `image` and the boxes of `quote` on it; CaptureError when the capture is missing, was
    changed after it was taken, or does not hold the quote."""
    image = Path(image)
    if not image.is_file() or not sidecar(image).is_file():
        raise CaptureError(f"{image.name} has not been captured yet (python3 capture_page.py --topic TOPIC)")
    record = json.loads(sidecar(image).read_text())
    if record.get("capture") != CAPTURE_VERSION:
        raise CaptureError(f"{image.name} was captured by another version; capture it again")
    if record.get("sha256") != hashlib.sha256(image.read_bytes()).hexdigest():
        raise CaptureError(f"{image.name} was changed after it was captured; capture it again")
    for entry in record["quotes"]:
        if letters(entry["text"]) == letters(quote):
            return {**record, "line": entry["line"]}, entry["words"]
    raise CaptureError(f"{image.name} was captured for other words, not {quote!r}; capture it again")


def topic_pages(topic):
    for chapter in topic.get("chapters", []):
        for beat in chapter.get("beats", []):
            for show in beat.get("shows") or ([beat["show"]] if beat.get("show") else []):
                if show.get("type") == "page" and show.get("image") and show.get("capture"):
                    yield beat["id"], show


def page_quotes(show):
    """The words to find on a page show's capture: its highlight, then the text of each extra mark."""
    return [show["highlight"], *(mark["text"] for mark in show.get("marks") or [])]


def capture_topic(path, *, force=False, log=print):
    path = Path(path)
    topic = json.loads(path.read_text())
    failed = 0
    for beat, show in topic_pages(topic):
        out = path.parent / show["image"]
        spec = show["capture"]
        quotes = page_quotes(show)
        if not force and out.is_file():
            try:
                for quote in quotes:
                    read(out, quote)
                log(f"{beat}: {show['image']} is already captured")
                continue
            except CaptureError:
                pass
        try:
            capture(spec["from"], quotes, out, page=spec.get("page"), hide=spec.get("hide", ()))
            log(f"{beat}: captured {show['image']}")
        except CaptureError as error:
            failed += 1
            log(f"{beat}: {error}")
    return failed


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("source", nargs="?")
    parser.add_argument("--quote", action="append", default=[])
    parser.add_argument("--out")
    parser.add_argument("--page", type=int)
    parser.add_argument("--hide", action="append", default=[])
    parser.add_argument("--topic")
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args(argv)
    if args.topic:
        return 1 if capture_topic(args.topic, force=args.force) else 0
    if not (args.source and args.quote and args.out):
        parser.error("give SOURCE, --quote and --out, or --topic")
    try:
        record = capture(args.source, args.quote, args.out, page=args.page, hide=args.hide)
    except CaptureError as error:
        print(error, file=sys.stderr)
        return 1
    print(f"saved {args.out} ({record['width']}x{record['height']})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
