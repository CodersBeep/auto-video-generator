"""Who is in a shot: young versions of a character, "the child" naming the story's child, and bystanders.

A story can cast a character twice, as an adult and as a child (`hanuman` and `hanuman-child`), and can cast generic
bystanders (a village child). The rules here are about myth in general, not one story:

* a young variant is the same person drawn as a child (rig child, the same head, tail and colours);
* a bare "the child" / "the boy" names the story's own young character, never a bystander, when one exists;
* the adult and the young version of one person never share a shot;
* a generic bystander joins a line only when the line speaks of a crowd or names them, and is never the subject of a
  close-up.
"""

import re

CHILD_NOUNS = ("child", "boy", "girl", "kid", "baby", "infant", "toddler")
_NOUN = "|".join(CHILD_NOUNS)
# A figure whose id or role is a child: "hanuman-child", "young monkey boy", "village child at the shore".
ID_YOUNG = re.compile(rf"(?:^|-)(?:{_NOUN})(?:$|-)", re.I)
NOT_THE_CHILD = re.compile(r"\b(?:mother|father|parents?|nurse|nanny|teacher|guru|guardian|mentor|of|for|to|with)\b", re.I)
# Words that mark a line as about the childhood of someone.
CHILD_CUE = re.compile(rf"\b(?:{_NOUN}|childhood|boyhood|infancy|young)\b", re.I)
# "the child", "this boy", "his baby": a reference to a young character by noun alone.
BARE_NOUN = re.compile(rf"\b(?:the|this|that|a|an|his|her|their|poor|little|young|small)\s+(?:(?:little|young|small|hungry|"
                       rf"frightened|tiny)\s+)*({_NOUN})\b", re.I)
CROWD = re.compile(r"\b(?:villagers?|townsfolk|townspeople|people|crowds?|children|kids|onlookers|bystanders|"
                   r"devotees|worshippers|pilgrims|citizens|passers-?by|everyone|everybody|folk|the world|"
                   r"men and women|families|neighbours|neighbors|servants|attendants)\b", re.I)


def young_by_words(cid, look):
    """True when the cast entry is a child by id or by the head noun of its role ("young monkey boy")."""
    if ID_YOUNG.search(cid) or look.get("young"):
        return True
    role = f"{look.get('role', '')}".lower()
    match = re.search(rf"\b(?:{_NOUN})\b(?!['’]s)", role)
    return bool(match and match.start() < 32 and not NOT_THE_CHILD.search(role[:match.start()]))


def bystander(look):
    """A generic figure of the crowd: no name of its own, not a principal (or a filler the staging added)."""
    return bool(look and (look.get("extra") or (not look.get("name") and not look.get("major"))))


def crowd_member(cid, look):
    """A bystander the staging may only use for a crowd line: a generic child, or a filler the staging added."""
    return bystander(look) and (bool(look.get("extra")) or young_by_words(cid, look))


def young_lead(cast, noun=None):
    """The story's own young character: a named or principal young figure. None when the story has only bystanders."""
    found = []
    for cid, look in cast.items():
        if look.get("extra") or look.get("creature") or bystander(look) or not young_by_words(cid, look):
            continue
        role = look.get("role", "")
        if noun == "boy" and re.search(r"\b(?:girl|daughter)\b", role, re.I):
            continue
        if noun == "girl" and re.search(r"\b(?:boy|son)\b", role, re.I):
            continue
        found.append((not look.get("major"), len(found), cid))
    return min(found)[2] if found else None


def base_of(cid, look):
    """The id of the grown version of a young variant ("hanuman-child" -> "hanuman"), or None."""
    words = [w for w in cid.split("-") if w not in CHILD_NOUNS and w not in ("young", "little", "baby")]
    return "-".join(words) if words and len(words) < len(cid.split("-")) else None


def variants(cast):
    """{young id: adult id} for every character cast twice, as a child and as a grown person."""
    pairs = {}
    for cid, look in cast.items():
        if look.get("extra") or look.get("creature") or not young_by_words(cid, look):
            continue
        base = base_of(cid, look)
        if base and base in cast and base != cid and not young_by_words(base, cast[base]):
            pairs[cid] = base
    return pairs


def lines_young(line):
    """True when the line is about someone's childhood, so the young version of a character is the one on screen."""
    return bool(CHILD_CUE.search(line or ""))


def resolve_mentions(line, cast, positions):
    """Fix the mention positions of a line: a bare child noun names the story's young character, and a person cast as
    both adult and child is mentioned in one version only. Returns the new positions dict."""
    pairs = variants(cast)
    lead = young_lead(cast)
    out = dict(positions)
    for young, adult in pairs.items():
        if young in out or adult in out:
            cue = CHILD_CUE.search(line or "")
            if cue and (adult in out or young in out):
                first = min(out.get(young, cue.start()), out.get(adult, cue.start()))
                out[young] = first
                out.pop(adult, None)
            else:
                out.pop(young, None)
    bare = BARE_NOUN.search(line or "")
    if bare and lead:
        noun = bare.group(1).lower()
        look = cast[lead]
        wrong = (noun == "boy" and re.search(r"\b(?:girl|daughter)\b", look.get("role", ""), re.I)) or (
            noun == "girl" and re.search(r"\b(?:boy|son)\b", look.get("role", ""), re.I))
        if not wrong:
            out.setdefault(lead, bare.start())
            adult = pairs.get(lead)
            if adult:
                out.pop(adult, None)
    return out


def named_in(line, cid):
    """Whether the line names this figure by something other than a bare child noun."""
    words = [cid.replace("-", " "), *(w for w in cid.split("-") if len(w) > 3 and w not in CHILD_NOUNS
                                      and w not in ("villager", "young", "little", "great", "king", "queen"))]
    return any(re.search(rf"\b{re.escape(word)}\b", line or "", re.I) for word in words)


def thin(line, present, cast):
    """The figures of `present` that belong in this line. Returns (kept, added): generic bystanders go unless the line
    names a crowd or them; a child and a grown version of one person never share a line (the line's cue decides)."""
    pairs = variants(cast)
    lead = young_lead(cast)
    crowd = bool(CROWD.search(line or ""))
    drop, added = set(), []
    original = list(present)
    present = list(present)
    for young, adult in pairs.items():
        if young in present and adult in present:
            drop.add(adult if lines_young(line) else young)
        elif adult in present and lines_young(line) and named_in(line, adult):
            present[present.index(adult)] = young  # "the child Hanuman": the young version stands in
            added.append(young)
    for cid in present:
        look = cast.get(cid, {})
        if crowd_member(cid, look) and not look.get("extra") and not crowd and not named_in(line, cid):
            drop.add(cid)
            if lead and lead not in present and BARE_NOUN.search(line or ""):
                added.append(lead)
    kept = [cid for cid in present if cid not in drop]
    kept += [cid for cid in dict.fromkeys(added) if cid not in kept]
    if not kept:
        return list(original), []  # never empty a shot: keep the line's own figures
    return kept, [cid for cid in kept if cid not in original]


def thin_presence(line, presence, cast):
    """The validated presence of a line without bystanders the line does not call for (see `thin`)."""
    kept, added = thin(line, presence["present"], cast)
    gone = set(presence["present"]) - set(kept)
    if not gone and not added:
        return presence
    out = dict(presence)
    out["present"] = kept
    for key in ("enters", "leaves", "transforms"):
        if isinstance(out.get(key), dict):
            out[key] = {k: v for k, v in out[key].items() if k not in gone}
    for key in ("falls", "moves"):
        out[key] = [cid for cid in out.get(key, ()) if cid not in gone]
    for key in ("dialogue", "facing"):
        out[key] = [pair for pair in out.get(key, ()) if not gone.intersection(pair)]
    if isinstance(out.get("postures"), dict):
        out["postures"] = {k: v for k, v in out["postures"].items() if k not in gone}
    return out


def close_up_subject(scene, cast):
    """The figure a close-up or detail shot should be on: a named one, never a bystander. Retargets a camera key that
    is on a bystander; with nobody named in the scene the key is left alone."""
    named = [a["id"] for a in scene.get("actors", ()) if not bystander(cast.get(a["id"], {})) and not a.get("hidden")]
    if not named:
        return False
    changed = False
    for key in scene.get("camera", ()):
        if key.get("shot") in ("close", "detail", "insert") and key.get("on") in {a["id"] for a in scene["actors"]} \
                and bystander(cast.get(key["on"], {})):
            key["on"] = named[0]
            if "frame" in key:
                key["frame"] = [named[0]]
            changed = True
    return changed
