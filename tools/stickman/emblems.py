"""Emblem close-ups and coil-around set pieces, from the animator's iconography props.

An emblem is a symmetric, frame-filling portrait of a monster or a god (fangs, glowing eyes, a crown of flames or
feathers) that stands in for a plain close-up of the same figure. A coil is a serpent wrapped round a mountain or
a pillar. Both are chosen by what the line is about, never by one myth: Rahu, Ravana, Kali, Garuda, Fenrir and any
unnamed demon each get the emblem that fits their kind.
"""

import re

# (prop kind, name pattern). The first match wins, so the specific figures come before the generic demon.
EMBLEMS = (
    ("emblem-eclipse-demon", re.compile(r"(?:^|-)(?:rahu|ketu|svarbhanu|swarbhanu)(?:$|-)|eclipse[- ]demon", re.I)),
    ("emblem-dark-goddess", re.compile(r"(?:^|-)(?:kali|kalika|mahakali|chamunda|chamundi)(?:$|-)", re.I)),
    ("emblem-demon-king", re.compile(r"(?:^|-)(?:ravana|ravan|dashanana|dashagriva|hiranyakashipu|hiranyakasipu|"
                                    r"mahishasura)(?:$|-)", re.I)),
    ("emblem-bird-lord", re.compile(r"(?:^|-)(?:garuda|garud|suparna|vainateya|roc|thunderbird)(?:$|-)", re.I)),
    ("emblem-wolf", re.compile(r"(?:^|-)(?:fenrir|fenris|giant-wolf|world-wolf)(?:$|-)", re.I)),
)
GENERIC_DEMON = re.compile(r"\b(?:demon|asura|rakshasa|danava|daitya|monster|ogre|fiend)\b", re.I)
FACE_PARTS = (None, "face", "head")

SERPENT = re.compile(r"\b(?:serpents?|snakes?|vasuki|shesha|naga|cobra|dragon|jormungandr)\b", re.I)
MOUNTAIN = re.compile(r"\b(?:mountains?|mandara|mandar|peak|hill)\b", re.I)
PILLAR = re.compile(r"\b(?:pillar|column|world[- ]tree|yggdrasil|tree trunk|trunk)\b", re.I)
WRAP = re.compile(r"\b(?:wrapp?(?:ed|ing)?|coil(?:ed|s|ing)?|twist\w*|wound|winds?|winding|round|around|encircl\w+)\b", re.I)


def emblem_kind(name, look=None):
    """The emblem prop kind for a figure's name (and its cast entry), or None when it has none."""
    key = re.sub(r"[\s_]+", "-", (name or "").strip().lower())
    label = f"{key} {(look or {}).get('name', '')}"
    for kind, pattern in EMBLEMS:
        if pattern.search(key) or pattern.search(label):
            return kind
    if (look or {}).get("creature") == "giant-wolf":
        return "emblem-wolf"
    role = str((look or {}).get("role", ""))
    if GENERIC_DEMON.search(role) or "asura" in (look or {}).get("groups", []):
        return "emblem-demon"
    return None


def emblem_shot(subject, part, kind, cast, catalog):
    """("prop", emblem kind) when a close-up of this subject should be its emblem, else None.

    Only a detail shot of a face (or a creature's close-up) is swapped; an object shot of a creature prop stays the
    creature at full size, and a character shot keeps the figure standing in its place."""
    if kind != "detail" or part not in FACE_PARTS or not subject:
        return None
    props = catalog.get("props", {})
    if subject[0] == "person":
        emblem = emblem_kind(subject[1], cast.get(subject[1]))
    elif subject[0] == "prop":
        emblem = "emblem-wolf" if subject[1] == "giant-wolf" else None
    else:
        emblem = None
    return ("prop", emblem) if emblem in props else None


def coil_shot(piece, kind, subject, catalog):
    """("prop", coiled-mountain or coiled-pillar) when the line wraps a serpent round a mountain or a pillar and the
    shot is an object or a place (a person in the picture keeps their own shot), else None."""
    if kind not in ("object", "place") or (subject and subject[0] == "person"):
        return None
    if not (SERPENT.search(piece) and WRAP.search(piece)):
        return None
    props = catalog.get("props", {})
    for pattern, name in ((MOUNTAIN, "coiled-mountain"), (PILLAR, "coiled-pillar")):
        if pattern.search(piece) and name in props:
            return ("prop", name)
    return None
