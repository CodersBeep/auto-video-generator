"""Timing for full-frame cards in tools/animator/src/documentary.

The compiler (compile_topic.py) places each item on its estimated word and sizes the beat from these numbers; after
the voice, remotion_render.fit_overlays moves items with an `at_word` onto the real word timings (fit) and holds the
scene until the card has been read. The constants mirror the components; keep them in step.
"""
import math
import re

import photo_marks
import page_card
from shot_pacing import REAL_PAGE_MIN

READ_HOLD = 1.2              # seconds the card's last words stay whole on screen (check.ts READ_HOLD)
# documentary/Document.tsx
PAPER_IN, SWEEP, STAMP_LAND = 0.9, 0.7, 0.35
DOCUMENT_LEAD = 0.3          # the paper starts coming in this far into the beat
# documentary/Compare.tsx
TITLES_IN, ROW_IN = 0.6, 0.5
COMPARE_LEAD = 0.3
ROW_GAP = 0.6                # rows at least this far apart (check.ts)
# documentary/Process.tsx
ARROW, POP = 0.45, 0.35
STEP_GAP = 0.55              # steps at least this far apart (check.ts)
# documentary/Cutaway.tsx
LEADER, OPEN, OPEN_AT, SWEEP_OUT = 0.5, 0.8, 0.4, 0.8
PART_GAP = 0.6               # parts at least this far apart (check.ts)
# documentary/Photo.tsx
PHOTO_MOVE_MAX, PHOTO_TEXT_IN, WIPE_SECONDS = 10.0, 0.45, 1.2
WIPE_AT = 2.0
# documentary/Chart.tsx and Facts.tsx
DATA_LEAD, DATA_GAP, DATA_IN = 0.4, 0.65, 0.6
DATA_ITEMS = {"chart": "series", "facts": "items"}
# documentary/Evidence.tsx and spec/evidence.ts
EVIDENCE_KINDS = ("wiki", "search", "headline", "post")
EVIDENCE_AT = {"wiki": 0.9, "search": 1.05, "headline": 0.7, "post": 0.55}
EVIDENCE_SWEEP, EVIDENCE_REVEAL, SEARCH_ROW_IN, SEARCH_STAGGER = 0.65, 0.4, 0.24, 0.095

PHOTO_LIKE = ("photo", "clip", "before_after", "split", "cutout")
FULL_FRAME = ("document", "page", "compare", "process", "cutaway", "explain", *PHOTO_LIKE, "wave", "board", "kinetic_title",
              *DATA_ITEMS, *EVIDENCE_KINDS)
KEYWORD_IN = 0.6
# A captured real page (RealPage.tsx): the whole page holds 1.5 s, the camera moves once to the quote (1 s), and the
# page holds at least 2 s after the marker stops (docs/plan-purulia-version-3.md part 2).
# docs/plan-purulia-version-4.md part 2: a real page opens close on the marked sentence, so nothing shows whole and
# the camera does not move (RealPage.tsx keeps the same values); the page holds a moment after the marker stops.
REAL_PAGE_WHOLE, REAL_PAGE_MOVE, REAL_PAGE_HOLD = 0.0, 0.0, 1.5
REAL_PAGE_LEAD = REAL_PAGE_WHOLE + REAL_PAGE_MOVE
# An animated explanation (documentary/Explain.tsx, explain-subjects.ts): each step's animation takes EXPLAIN_STEP s,
# steps start at least EXPLAIN_GAP s apart, the first no sooner than EXPLAIN_FIRST s in.
EXPLAIN_STEP, EXPLAIN_GAP, EXPLAIN_FIRST = 1.8, 0.8, 0.4
# Keep in sync with tools/animator/src/spec/kinetic-title.ts.
TITLE_ENTRANCE = {"glow": 0.7, "slam": 0.55, "type": 1.0, "count": 1.15}
# documentary/Board.tsx and Cutout.tsx
EVIDENCE_IN, EVIDENCE_GAP = 0.6, 0.7


def _token(word):
    return re.sub(r"^[^\w]+|[^\w]+$", "", str(word).casefold())


def spread(items, spoken, first, gap, word_time, *, lead=0.1):
    """Seconds into the line at which each item arrives: on its `at_word` (via word_time), at its `at`, or, untimed,
    sharing the time between the timed items around it (or the rest of the spoken line) evenly. Items keep their order
    and stay at least `gap` apart, never before `first`."""
    fixed = []
    for item in items:
        found = word_time(item["at_word"]) if item.get("at_word") else None
        fixed.append(max(0.0, found - lead) if found is not None else item.get("at"))
    starts, last = [], None
    for index, at in enumerate(fixed):
        if at is None:
            ahead = next(((j, t) for j, t in enumerate(fixed[index + 1:], index + 1) if t is not None), None)
            begin = first if last is None else last
            if ahead:
                # Untimed items share the stretch up to the next timed one; the first may sit right at `first`.
                count = ahead[0] - index + (0 if last is None else 1)
                at = begin + (ahead[1] - begin) / max(1, count) * (0 if last is None else 1)
            else:
                # The rest share the line up to a second before it ends, so the last is read while the voice runs.
                end = max(spoken - 1.0, begin)
                at = begin + (0 if last is None else max(gap, (end - begin) / (len(items) - index)))
        at = max(at, first) if last is None else max(at, last + gap)
        starts.append(math.ceil(at * 100 - 1e-6) / 100)
        last = starts[-1]
    return starts


def first_part(cutaway):
    """The earliest a cutaway's first label may come: once a one-by-one shell has opened, or as a top-down cut starts."""
    return OPEN_AT + OPEN if cutaway.get("reveal", "one-by-one") == "one-by-one" else 0.9


# --- When each card has been read ----------------------------------------------------------------------------------

def document_times(doc):
    """(highlight, stamp, done) in seconds into the scene, as documentary/Document.tsx documentTimes."""
    arrived = doc["start"] + PAPER_IN
    highlight = None if doc.get("highlight") is None else doc.get("highlight_at", arrived + 0.6)
    stamp = None
    if doc.get("stamp"):
        stamp = doc.get("stamp_at", highlight + SWEEP + 0.5 if highlight is not None else arrived + 0.8)
    done = max(arrived, highlight + SWEEP if highlight is not None else 0.0,
               stamp + STAMP_LAND if stamp is not None else 0.0) + READ_HOLD
    return highlight, stamp, done


def document_seconds(doc):
    return document_times(doc)[2]


def compare_seconds(compare):
    return max(compare.get("start", 0.0) + TITLES_IN, compare["rows"][-1]["start"] + ROW_IN) + READ_HOLD


def process_edges(process):
    if process.get("edges"):
        return process["edges"]
    ids = [step["id"] for step in process["steps"]]
    chain = [{"from": a, "to": b} for a, b in zip(ids, ids[1:])]
    return chain + [{"from": ids[-1], "to": ids[0]}] if process.get("layout") == "cycle" else chain


def process_seconds(process):
    index = {step["id"]: i for i, step in enumerate(process["steps"])}
    edges = process_edges(process)
    pops = [step["start"] + (ARROW if any(e["to"] == step["id"] and index[e["from"]] < i for e in edges) else 0.0)
            for i, step in enumerate(process["steps"])]
    ends = [pop + POP for pop in pops]
    for edge in edges:
        a, b = index[edge["from"]], index[edge["to"]]
        ends.append((process["steps"][b]["start"] if a < b else pops[a] + POP) + ARROW)
    return max(ends) + READ_HOLD


def cutaway_open(cutaway):
    return max(0.0, min(OPEN_AT, cutaway["parts"][0]["start"] - OPEN))


def time_page(page, spoken):
    """page_card.time, but a captured real page never hurries: the whole page shows, then the camera moves to the quote.
    When the voice says the quote sooner than that, the marker follows a moment later, at the spoken pace."""
    page_card.time(page, spoken)
    if page.get("real"):
        page["start"] = max(page["start"], REAL_PAGE_LEAD)


def explain_seconds(explain):
    """The explanation has played its last step and been read."""
    return explain["steps"][-1]["start"] + EXPLAIN_STEP + READ_HOLD


def cutaway_seconds(cutaway):
    last = cutaway["parts"][-1]["start"]
    opened = cutaway_open(cutaway) + OPEN if cutaway.get("reveal", "one-by-one") == "one-by-one" else last + SWEEP_OUT
    return max(last + LEADER + 0.3, opened) + READ_HOLD


def photo_seconds(photo):
    caption = photo.get("start", 0) + PHOTO_TEXT_IN + READ_HOLD if photo.get("caption") or photo.get("heading") else 0.0
    marks = photo_marks.seconds(photo)
    return max(caption, marks + 0.25 if marks else 0.0)


def before_after_seconds(pair):
    return pair["start"] + WIPE_SECONDS + READ_HOLD


def evidence_reveal(kind, card):
    if kind == "search":
        return SEARCH_ROW_IN + (len(card.get("suggestions", (None,) * 3)) - 1) * SEARCH_STAGGER
    return EVIDENCE_SWEEP if card.get("highlight") else EVIDENCE_REVEAL


def title_settled(title):
    return title["start"] + TITLE_ENTRANCE[title.get("style", "glow")]


def evidence_key(kind, card):
    return "icons" if kind == "cutout" and card.get("layout", "subject") == "subject" else "items"


def photo_like(scene):
    return any(scene.get(key) for key in PHOTO_LIKE)


def keywords(scene):
    if keyword := scene.get("keyword"):
        yield "keyword", keyword
    if split := scene.get("split"):
        for side in ("left", "right"):
            if keyword := split[side].get("keyword"):
                yield f"split {side} keyword", keyword


def seconds(scene):
    """Room for the card and its keywords to be read."""
    keyword_end = max((entry["start"] + KEYWORD_IN + READ_HOLD for _, entry in keywords(scene)), default=0.0)
    return max(card_seconds(scene), keyword_end)


def card_seconds(scene):
    """When the scene's card has been read, or 0 when it has none of these cards."""
    if (page := scene.get("page")) and page.get("real"):
        return max(REAL_PAGE_MIN, page["start"] + page_card.sweep_seconds(page) + REAL_PAGE_HOLD)
    if page := scene.get("page"):
        import doc_effects

        return max(page["start"] + page_card.sweep_seconds(page) + READ_HOLD, doc_effects.page_extras_seconds(page))
    for kind in EVIDENCE_KINDS:
        if picture := scene.get(kind):
            return picture["start"] + evidence_reveal(kind, picture) + READ_HOLD
    for key in ("board", "cutout"):
        if card := scene.get(key):
            entries = card.get(evidence_key(key, card), [])
            return entries[-1]["start"] + EVIDENCE_IN + READ_HOLD if entries else 0.0
    for key, items in DATA_ITEMS.items():
        if scene.get(key):
            return scene[key][items][-1]["start"] + DATA_IN + READ_HOLD
    if title := scene.get("kinetic_title"):
        return title_settled(title) + READ_HOLD
    for key, done in (("document", document_seconds), ("compare", compare_seconds), ("process", process_seconds),
                      ("cutaway", cutaway_seconds), ("explain", explain_seconds), ("photo", photo_seconds), ("clip", photo_seconds),
                      ("before_after", before_after_seconds)):
        if scene.get(key):
            return done(scene[key])
    return 0.0


# --- After the voice -------------------------------------------------------------------------------------------------

def fit(scene):
    """Moves each item with an `at_word` onto the moment its word is spoken (in `scene["words"]`), keeps items in
    order and apart, and holds the scene until the card has been read. Returns what moved, for the log."""
    words = [(word["t"], word["text"]) if isinstance(word, dict) else (word[0], word[2])
             for word in scene.get("words") or []]

    def hit(item):
        wanted = _token(item.get("at_word", ""))
        return next((start for start, word in words if _token(word) == wanted), None) if wanted else None

    moved = []
    if (page := scene.get("page")) and words:
        before = page["start"], page.get("word_times")
        spans = [(start, raw[1] if not isinstance(raw, dict) else raw.get("end", start + 0.35), text)
                 for (start, text), raw in zip(words, scene["words"])]
        time_page(page, spans)
        if before != (page["start"], page.get("word_times")):
            moved.append(f"{scene['id']} page sweep at {page['start']:.2f}s")
        # docs/plan-effects-and-script.md: the extra marks and swapping pictures move onto their spoken words too
        for key in ("marks", "photos"):
            last = None
            for i, item in enumerate(page.get(key) or []):
                if (at := hit(item)) is not None:
                    item["start"] = round(max(0.0, at - 0.1), 2)
                    moved.append(f"{scene['id']} page {key[:-1]} {i + 1} on \"{item['at_word']}\" at {item['start']:.2f}s")
                if last is not None and item["start"] < last:
                    item["start"] = last
                last = item["start"]
    doc = scene.get("document")
    if isinstance(doc, dict) and doc.get("at_word") and doc.get("highlight") is not None:
        at = hit(doc)
        if at is not None:
            doc["highlight_at"] = round(max(at - 0.1, doc["start"] + PAPER_IN), 2)
            if doc.get("stamp"):
                doc["stamp_at"] = round(doc["highlight_at"] + SWEEP + 0.5, 2)
            moved.append(f"{scene['id']} document highlight on \"{doc['at_word']}\" at {doc['highlight_at']:.2f}s")
    stepped = [("compare", "rows", ROW_GAP), ("process", "steps", STEP_GAP), ("cutaway", "parts", PART_GAP),
               ("explain", "steps", EXPLAIN_GAP), *((key, items, DATA_GAP) for key, items in DATA_ITEMS.items())]
    for key, items, gap in stepped:
        card = scene.get(key)
        if not isinstance(card, dict):
            continue
        floor = {"compare": card.get("start", 0.0) + TITLES_IN, "process": 0.3, "cutaway": first_part(card),
                 "explain": EXPLAIN_FIRST}.get(
            key, DATA_LEAD)
        last = None
        for i, item in enumerate(card[items]):
            at = hit(item)
            if at is not None:
                item["start"] = round(max(at - 0.1, floor), 2)
                part = "point" if key == "chart" else items[:-1]
                moved.append(f"{scene['id']} {key} {part} {i + 1} on \"{item['at_word']}\" at {item['start']:.2f}s")
            if last is not None and item["start"] < last + gap:
                item["start"] = round(last + gap, 2)
            last = item["start"]
    for key in ("photo", "before_after", "kinetic_title", *EVIDENCE_KINDS):
        picture = scene.get(key)
        if picture and (at := hit(picture)) is not None:
            picture["start"] = round(max(0, at), 2)
            moved.append(f"{scene['id']} {key} on \"{picture['at_word']}\" at {picture['start']:.2f}s")
    for key in ("photo", "clip"):
        for item in photo_marks.entries(scene.get(key, {})):
            if (at := hit(item)) is not None:
                item["start"] = round(max(0, at), 2)
                moved.append(f"{scene['id']} {key} mark on \"{item['at_word']}\" at {item['start']:.2f}s")
    for key, keyword in keywords(scene):
        if (at := hit(keyword)) is not None:
            keyword["start"] = round(max(0, at), 2)
            moved.append(f"{scene['id']} {key} on \"{keyword['at_word']}\" at {keyword['start']:.2f}s")
    for key in ("board", "cutout"):
        if card := scene.get(key):
            entries = card.get(evidence_key(key, card), [])
            earliest = 0.0
            for i, item in enumerate(entries):
                at = hit(item)
                item["start"] = round(max(earliest, item["start"] if at is None else at), 2)
                earliest = item["start"] + EVIDENCE_GAP
                if at is not None:
                    moved.append(f"{scene['id']} {key} reveal {i + 1} on \"{item['at_word']}\" at {item['start']:.2f}s")
    needed = seconds(scene)
    if needed > scene.get("duration", 0):
        scene["duration"] = round(needed, 3)
    return moved
