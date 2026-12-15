"""Real-page captures (docs/plan-purulia-version-3.md part 2)."""
import json
import shutil
import tempfile
import unittest
from pathlib import Path

from PIL import Image

import capture_page

HAS_POPPLER = all(shutil.which(tool) for tool in ("pdftoppm", "pdftotext"))
HAS_BROWSER = (capture_page.ANIMATOR / "node_modules" / ".remotion").is_dir() and shutil.which("npx")


def write_pdf(path, lines):
    """A one-page PDF with real text, written by hand so the test needs no PDF library."""
    text = "\n".join(f"BT /F1 14 Tf 72 {720 - 24 * i} Td ({line}) Tj ET" for i, line in enumerate(lines)).encode()
    objects = [b"<< /Type /Catalog /Pages 2 0 R >>", b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
               b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R "
               b"/Resources << /Font << /F1 5 0 R >> >> >>",
               b"<< /Length %d >>\nstream\n" % len(text) + text + b"\nendstream",
               b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    out, offsets = bytearray(b"%PDF-1.4\n"), []
    for number, body in enumerate(objects, 1):
        offsets.append(len(out))
        out += b"%d 0 obj\n" % number + body + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1)
    out += b"".join(b"%010d 00000 n \n" % offset for offset in offsets)
    out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objects) + 1, xref)
    Path(path).write_bytes(out)


class LocateTests(unittest.TestCase):
    words = [("Some", [[0, 0, 4, 1]]), ("cow-", [[5, 0, 4, 1]]), ("boy", [[0, 2, 3, 1]]), ("found", [[4, 2, 5, 1]]),
             ("PARACHUTES,", [[10, 2, 9, 1]]), ("there", [[20, 2, 5, 1]])]

    def test_quote_matches_across_case_punctuation_and_broken_words(self):
        found = capture_page.locate(self.words, "cow-boy found parachutes")
        self.assertEqual(found, [[[5, 0, 4, 1], [0, 2, 3, 1]], [[4, 2, 5, 1]], [[10, 2, 9, 1]]])

    def test_missing_quote_fails(self):
        with self.assertRaisesRegex(capture_page.CaptureError, "not on the page"):
            capture_page.locate(self.words, "found rifles")

    def test_web_crop_stops_a_little_past_the_quote_and_pdf_keeps_the_page(self):
        words = [("Masthead", [[100, 50, 300, 60]]), ("quote", [[100, 300, 80, 20]]), ("footer", [[100, 3000, 80, 20]])]
        found = [capture_page.locate(words, "quote")]
        web = capture_page.crop_box(words, found, 1000, 4000, whole=False)
        self.assertEqual(web[1], 0)  # from the very top: the masthead stays
        self.assertLess(web[3], 1000)
        self.assertEqual(tuple(capture_page.crop_box(words, found, 1000, 4000, whole=True)), (0, 0, 1000, 4000))

    def test_the_camera_line_covers_the_paragraph_and_not_the_next_column(self):
        words = [("before", [[100, 100, 80, 20]]), ("quote", [[190, 100, 80, 20]]), ("after", [[280, 100, 80, 20]]),
                 ("wider", [[100, 130, 300, 20]]), ("sidebar", [[600, 100, 80, 20]])]
        left, top, width, height = capture_page.line_box(words, capture_page.locate(words, "quote"))
        self.assertEqual((left, top, width, height), (100, 100, 300, 20))


@unittest.skipUnless(HAS_POPPLER, "poppler is not installed")
class PdfTests(unittest.TestCase):
    def setUp(self):
        self.folder = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.folder)
        self.pdf = self.folder / "judgment.pdf"
        write_pdf(self.pdf, ["IN THE COURT OF THE CITY SESSIONS JUDGE", "it will be too much to hold that all the",
                             "members were involved"])

    def test_pdf_page_is_captured_whole_with_word_boxes(self):
        out = self.folder / "captures" / "p1.png"
        record = capture_page.capture(str(self.pdf), ["too much to hold"], out, page=1)
        self.assertTrue(out.is_file())
        self.assertEqual(Image.open(out).size, (record["width"], record["height"]))
        words = record["quotes"][0]["words"]
        self.assertEqual(len(words), 4)
        x, y, w, h = words[0][0]
        self.assertTrue(0 < x < 1 and 0 < y < 1 and w > 0 and h > 0)
        self.assertLess(words[0][0][0], words[3][0][0])
        self.assertEqual(capture_page.read(out, "Too much to hold")[1], words)

    def test_pdf_without_the_quote_fails_and_saves_nothing(self):
        out = self.folder / "p1.png"
        with self.assertRaisesRegex(capture_page.CaptureError, "not on the page"):
            capture_page.capture(str(self.pdf), ["parachutes"], out, page=1)
        self.assertFalse(out.exists())

    def test_a_changed_capture_or_another_quote_is_refused(self):
        out = self.folder / "p1.png"
        capture_page.capture(str(self.pdf), ["too much to hold"], out, page=1)
        with self.assertRaisesRegex(capture_page.CaptureError, "other words"):
            capture_page.read(out, "members were involved")
        Image.new("RGB", (10, 10)).save(out)
        with self.assertRaisesRegex(capture_page.CaptureError, "changed after"):
            capture_page.read(out, "too much to hold")

    def test_topic_mode_captures_each_page_show_once(self):
        topic = self.folder / "topic.json"
        show = {"type": "page", "source": "Court", "text": "too much to hold", "highlight": "too much to hold",
                "image": "captures/p1.png", "capture": {"from": str(self.pdf), "page": 1}}
        topic.write_text(json.dumps({"chapters": [{"beats": [{"id": "judge", "say": "x", "shows": [show]}]}]}))
        log = []
        self.assertEqual(capture_page.capture_topic(topic, log=log.append), 0)
        self.assertEqual(capture_page.capture_topic(topic, log=log.append), 0)
        self.assertEqual(log, ["judge: captured captures/p1.png", "judge: captures/p1.png is already captured"])


@unittest.skipUnless(HAS_BROWSER, "the animator's Chrome is not installed")
class WebTests(unittest.TestCase):
    def test_cookie_box_and_advert_are_hidden_and_the_article_is_kept(self):
        folder = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, folder)
        page = folder / "story.html"
        page.write_text("""<html><body style="margin:40px;font:20px Georgia">
            <h1>The Daily Paper</h1>
            <div id="cookie-banner" style="position:fixed;left:0;right:0;bottom:0;height:300px;background:#f00">
              We use cookies. Accept all</div>
            <div class="ad-slot" style="height:300px;background:#f0f">ADVERT</div>
            <article><p>Villagers found parachutes in the fields at dawn.</p></article>
            <div style="height:3000px"></div><footer>Comments</footer></body></html>""")
        out = folder / "story.png"
        record = capture_page.capture(page.as_uri(), ["found parachutes"], out)
        image = Image.open(out).convert("RGB")
        colours = {image.getpixel((x, y)) for x in range(0, image.width, 7) for y in range(0, image.height, 7)}
        self.assertNotIn((255, 0, 0), colours)
        self.assertNotIn((255, 0, 255), colours)
        self.assertLess(image.height, image.width * 1.5)  # cropped a little past the quote, not the 3,000 px below it
        self.assertEqual(len(record["quotes"][0]["words"]), 2)


if __name__ == "__main__":
    unittest.main()
