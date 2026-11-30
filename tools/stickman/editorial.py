"""Preflight for explanatory narration and the illustrated science vocabulary."""
import re

SCIENCE = {
    "error-chart": r"error rates?|wrong results?|noise|noisy",
    "hybrid-loop": r"hybrid|classical computer",
    "amplitudes": r"cancel|reinforce|interference|amplitudes?",
    "double-gate": r"second gate|two gates|both gates|twice",
    "circuit": r"circuits?|gates?|hadamard|interference",
    "chip": r"chips?|processors?",
    "bit-pair": r"classical bits?|ordinary bits?|binary switch",
    "qubit": r"qubits?|superposition|quantum",
}
PLACES = {"lab": r"lab(?:orator(?:y|ies))?s?", "park": r"parks?", "avenue": r"market|street",
          "platform": r"stations?|platforms?", "workshop": r"workshops?"}
SCIENCE_PROPS = tuple(SCIENCE)


def mentions(text, pattern):
    return re.search(r"\b(?:" + pattern + r")\b", text, re.I) is not None


def science_assets(line):
    return [prop for prop, pattern in SCIENCE.items() if mentions(line, pattern)]


def check_copy(lines, *, hook=False, ending=False):
    prior = []
    stop = set("a an the in on to of as by and but so for at it is was are be sam jo how why can does what".split())
    for i, line in enumerate(lines, 1):
        if mentions(line, r"Alex|Jordan") or re.search(r"\b[A-Z][a-z]+ (?:enters|steps into|rushes in|strides in|demonstrates|gazes|leans over)\b", line):
            raise ValueError(f"Beat {i}: replace the cast introduction or stage direction with an explanation; cast is Sam and Jo")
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


def quantum_topic(lines):
    return any(mentions(line, r"quantum|qubits?|hadamard|superposition|decoherence") for line in lines)
