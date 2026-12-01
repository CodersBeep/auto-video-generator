"""Preflight checks for explanatory narration. Topic vocabularies live in the visual packs."""
import re

import packs


def mentions(text, pattern):
    return re.search(r"\b(?:" + pattern + r")\b", text, re.I) is not None


AMOUNT = r"\d[\d,]*(?:\.\d+)?"
# Phrasing that presents a figure as a fact about the world. The planner has no sources, so such figures are
# invented; the editorial review rejects them, and catching them here gives the retry a precise reason.
STATISTICS = (
    AMOUNT + r"\s*(?:%|percent\b|per cent\b)",
    AMOUNT + r"\s*(?:thousand|million|billion|trillion|lakh|crore)\b",
    r"[$₹€£]\s?" + AMOUNT,
    AMOUNT + r"\s*(?:dollars|rupees|euros|pounds)\b",
    r"\b\d+\s+(?:in|out of)\s+(?:every\s+)?\d+\b",
    AMOUNT + r"\s*(?:x|times)\s+(?:more|less|fewer|higher|lower|faster|slower|likelier|as likely|more likely)\b",
    AMOUNT + r"\b[^.?!]{0,40}\b(?:every|each|per|a)\s+(?:year|day|week|month|hour|minute|second)\b",
)
HYPOTHETICAL = r"imagine|suppose|say|for example|for instance|picture|pretend|let's say|if"


def check_figures(lines, first=1):
    """Reject beats that state statistics as facts, unless the beat frames them as a hypothetical example."""
    for i, line in enumerate(lines, first):
        if mentions(line, HYPOTHETICAL):
            continue
        for pattern in STATISTICS:
            found = re.search(pattern, line, re.I)
            if found:
                raise ValueError(f"Beat {i}: {found.group().strip()!r} reads as a statistic with no source. "
                                 "Say it qualitatively, or introduce a hypothetical example with 'imagine' or 'suppose'")


def check_copy(lines, *, hook=False, ending=False, pack=None):
    pack = pack or packs.get(packs.DEFAULT_PACK)
    banned = "|".join(re.escape(name) for name in pack.banned_names)
    prior = []
    stop = set("a an the in on to of as by and but so for at it is was are be how why can does what".split())
    stop.update(name.lower() for name in pack.cast_names)
    cast = " and ".join(pack.cast_names) or "the presenters"
    for i, line in enumerate(lines, 1):
        # Presenters must not be stage-directed ("Sam enters"); a story's own characters may act ("Midas steps
        # into the hall"), since the story format narrates key actions for the animation to show.
        directed = pack.format != "story" and re.search(
            r"\b[A-Z][a-z]+ (?:enters|steps into|rushes in|strides in|demonstrates|gazes|leans over)\b", line)
        if (banned and mentions(line, banned)) or directed:
            raise ValueError(f"Beat {i}: replace the cast introduction or stage direction with an explanation; cast is {cast}")
        if re.search(r"\b(and|or|the|a|with|in|because|showing)\s*[.!]?\s*$",line,re.I):
            raise ValueError(f"Beat {i}: unfinished narration")
        words = set(re.findall(r"[\w]+",line.lower())) - stop
        for j, other in enumerate(prior, 1):
            if words and other and len(words & other)/len(words | other) >= .72:
                raise ValueError(f"Beat {i} repeats beat {j}; add a different example or fact")
        prior.append(words)
    if hook and "?" not in lines[0]:
        raise ValueError("Open the explainer with a question the last beat can answer")
    if ending and (lines[-1].endswith("?") or mentions(lines[-1], r"sparking a debate|debate continues|argue|disagree")):
        raise ValueError("Resolve the opening question in the last beat")
