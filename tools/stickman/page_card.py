"""Lay out and time a page excerpt on the narration clock."""
import re
from itertools import accumulate

LINE_SWEEP = 1.2
DEFAULT_START = 0.6
# Fewer, larger words per page (Dhruv's pages show a short passage in big type): about 300 characters on lines of up
# to 36, which tools/animator/src/documentary/Page.tsx sets at up to 6% of the frame height.
EXCERPT_MAX = 300
LINE_WIDTH = 36
INSET_WIDTH = 25


def excerpt(text, highlight):
    """Shorten a long excerpt around the exact marked phrase."""
    if len(text.encode("utf-16-le")) <= EXCERPT_MAX * 2:
        return text
    start = text.index(highlight)
    end = start + len(highlight)
    boundaries = [0, *(m.end() for m in re.finditer(r"""[.!?]["'”’)]?\s+(?=["'“‘(]*[A-Z\d])""", text)),
                  len(text)]
    left = max(i for i, at in enumerate(boundaries) if at <= start)
    right = next(i for i, at in enumerate(boundaries) if at >= end)

    def passage(first, last):
        prefix = "… " if first and not text[first:last].lstrip().startswith("…") else ""
        suffix = " …" if last < len(text) and not text[first:last].rstrip().endswith("…") else ""
        return prefix + text[first:last].strip() + suffix

    for a, b in ((max(0, left - 1), min(len(boundaries) - 1, right + 1)),
                 (left, min(len(boundaries) - 1, right + 1)), (max(0, left - 1), right), (left, right)):
        candidate = passage(boundaries[a], boundaries[b])
        if len(candidate.encode("utf-16-le")) <= EXCERPT_MAX * 2:
            return candidate

    offsets = list(accumulate((len(char.encode("utf-16-le")) // 2 for char in text), initial=0))
    first, last = start, end
    while offsets[last] - offsets[first] < EXCERPT_MAX - 4 and (first or last < len(text)):
        if first and (last == len(text) or offsets[start] - offsets[first] <= offsets[last] - offsets[end]):
            first -= 1
        else:
            last += 1
    if offsets[last] - offsets[first] > EXCERPT_MAX - 4:
        if first < start and offsets[first + 1] - offsets[first] == 2:
            first += 1
        else:
            last -= 1
    if first and not text[first - 1].isspace():
        first = next((m.end() + first for m in re.finditer(r"\s+", text[first:start])), start)
    if last < len(text) and not text[last].isspace():
        last = next((m.start() + end for m in reversed(list(re.finditer(r"\s+", text[end:last])))), end)
    return passage(first, last)


def lines(text, inset=False, *, style="book"):
    """Wrap to the page measure while preserving the source text and its offsets."""
    breaks = r"\s+|[-\u00ad\u2010](?=\S)" if style == "book" else r"\s+"
    rows = []
    while text:
        width = INSET_WIDTH if inset and len(rows) < 3 else LINE_WIDTH
        if len(text) <= width:
            rows.append(text)
            break
        boundary = max((match.end() for match in re.finditer(breaks, text[:width])), default=0)
        end = boundary if boundary > width / 2 else width
        rows.append(text[:end])
        text = text[end:]
    return rows


def token(word):
    return re.sub(r"^[^\w]+|[^\w]+$", "", word.casefold())


def time(page, spoken):
    """Fit the sweep to word spans, keeping an authored start cue when present."""
    if not spoken:
        return
    words = [token(word) for _, _, word in spoken]
    wanted = [token(word) for word in page["highlight"].split()]
    cue = token(page.get("at_word", ""))
    cue_index = words.index(cue) if cue and cue in words else None
    matches = [i for i in range(len(words) - len(wanted) + 1) if words[i:i + len(wanted)] == wanted]
    match = min(matches, key=lambda i: abs(i - cue_index)) if matches and cue_index is not None else next(iter(matches), None)
    start_index = cue_index if cue_index is not None else match
    if start_index is not None:
        page["start"] = round(spoken[start_index][0], 3)
    if match is None:
        return
    spans = spoken[match:match + len(wanted)]
    origin = spans[0][0]
    intervals = []
    for i, (start, end, _) in enumerate(spans):
        first = max(intervals[-1][1] if intervals else 0, round(start - origin, 3))
        last = min(end, spans[i + 1][0]) if i + 1 < len(spans) else end
        intervals.append([first, round(max(first + 0.001, last - origin), 3)])
    page["word_times"] = intervals


def sweep_seconds(page):
    if times := page.get("word_times"):
        return times[-1][1]
    start = "".join(page["lines"]).index(page["highlight"])
    end = start + len(page["highlight"])
    offset = 0
    count = 0
    for row in page["lines"]:
        first, last = max(0, start - offset), min(len(row), end - offset)
        if first < last and row[first:last].strip():
            count += 1
        offset += len(row)
    return count * LINE_SWEEP
