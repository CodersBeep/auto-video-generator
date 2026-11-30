"""Preflight checks for explanatory narration. Topic vocabularies live in the visual packs."""
import re

import packs


def mentions(text, pattern):
    return re.search(r"\b(?:" + pattern + r")\b", text, re.I) is not None


def check_copy(lines, *, hook=False, ending=False, pack=None):
    pack = pack or packs.get(packs.DEFAULT_PACK)
    banned = "|".join(re.escape(name) for name in pack.banned_names)
    prior = []
    stop = set("a an the in on to of as by and but so for at it is was are be how why can does what".split())
    stop.update(name.lower() for name in pack.cast_names)
    cast = " and ".join(pack.cast_names) or "the presenters"
    for i, line in enumerate(lines, 1):
        if (banned and mentions(line, banned)) or re.search(
                r"\b[A-Z][a-z]+ (?:enters|steps into|rushes in|strides in|demonstrates|gazes|leans over)\b", line):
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
