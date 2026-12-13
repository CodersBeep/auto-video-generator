"""Lay out and time a page excerpt on the narration clock."""
import re

LINE_SWEEP = 1.2
DEFAULT_START = 0.6


def lines(text, inset=False, *, style="book"):
    """Wrap to the page measure while preserving the source text and its offsets."""
    breaks = r"\s+|[-\u00ad\u2010](?=\S)" if style == "book" else r"\s+"
    rows = []
    while text:
        width = 34 if inset and len(rows) < 3 else 48
        if len(text) <= width:
            rows.append(text)
            break
        boundary = max((match.end() for match in re.finditer(breaks, text[:width + 1])), default=0)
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
