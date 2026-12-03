"""Stage narration-driven accents and climax effects in held story shots."""

import re

import gods
import patterns
import verbs

DIRECTED = re.compile(r"\b(?:gaz(?:e[sd]?|ing)|glanc(?:e[sd]?|ing)|curs(?:e[sd]?|ing)|"
                      r"strik(?:es?|ing)|struck|blasts?|blasted|beams?|bolts?|smote|stares?|stared)\b", re.I)
EYES = re.compile(r"\b(?:gaze|gazes|gazed|gazing|glance\w*|eyes?|stare\w*)\b", re.I)
BURST = re.compile(r"\b(?:triumph\w*|victori(?:ous|y)|captur\w*|seiz(?:e[sd]?|ing)|"
                   r"coronation|crown(?:s|ed|ing)|enthron\w*|"
                   r"(?:divine power|true form|godhood)\b.{0,35}\b(?:reveal\w*|emerg\w*|manifest\w*)|"
                   r"(?:reveal\w*|unleash\w*|manifest\w*)\b.{0,35}\b(?:true form|divine power|godhood))\b", re.I)
POSSESSIVE = re.compile(r"['’]s\b")
SHOCK = re.compile(r"\b(?:impact|collid\w*|collision|roar\w*|shock ?waves?|"
                   r"(?:strik\w*|struck|slam\w*|hit\w*|crash\w*)\b.{0,35}\b(?:ground|earth|floor)|"
                   r"fury|wrath)\b", re.I)


def stage(scene, narration, cast):
    actors = [actor["id"] for actor in scene["actors"]]
    visible = [actor["id"] for actor in scene["actors"] if not actor.get("hidden")]
    names = verbs.mentions(narration, cast)
    subject = next((name for name in names if name in actors), None)
    if subject is None and len(visible) == 1:
        subject = visible[0]

    timeline = scene["timeline"]
    cues = []
    for clause in re.finditer(r"[^.!?;]+", narration):
        text = clause[0]
        # A named wielder still owns an impact when the weapon is the grammatical subject.
        searchable = POSSESSIVE.sub("  ", text)
        mentions = sorted((pos, name) for name in actors if (pos := verbs._named(searchable, name)) >= 0)
        focus = mentions[0][1] if mentions else subject
        if not focus or focus not in visible and not any(
                cue["do"] == "show" and cue["who"] == focus or
                cue["do"] == "reveal" and cue["target"] == focus for cue in timeline):
            continue
        directed = None
        if len(mentions) >= 2:
            first, second = mentions[0][0], mentions[1][0]
            directed = DIRECTED.search(text, first, second)
            if directed is None and re.search(r"\b(?:at|toward|towards|to)\s+(?:the\s+)?$", text[first:second], re.I):
                directed = DIRECTED.search(text, 0, first)
        shock = SHOCK.search(text)
        burst = BURST.search(text)
        if directed:
            source, target = mentions[0][1], mentions[1][1]
            if re.search(r"\b(?:is|was|were|gets?|got)\s*$", text[:directed.start()], re.I):
                source, target = target, source
            if target in visible and source in visible and not verbs.hypothetical(text, directed.start()):
                part = "face" if EYES.search(text) else "hand"
                cues.append(("beam", source, directed, clause.start(), {"from": f"{source}.{part}", "to": target}))
        if shock and not verbs.hypothetical(text, shock.start()):
            origin = f"{focus}.feet" if re.search(r"\b(?:ground|earth|floor)\b", shock[0], re.I) else focus
            cues.append(("shockwave", focus, shock, clause.start(), {"from": origin}))
        if burst and not verbs.hypothetical(text, burst.start()):
            if " by " in text[burst.end():].lower() and len(mentions) >= 2:
                focus = mentions[1][1]
            cues.append(("burst", focus, burst, clause.start(), {"from": focus, "radial": True}))

    if cues:
        subject = cues[0][1]
    if subject:
        scene["accent"] = gods.accent(subject, cast.get(subject, {}))
    added = set()
    for kind, source, match, offset, fields in cues:
        if kind in added or any(cue.get("kind") == kind and cue.get("from") == fields["from"]
                                and (kind != "burst" or cue.get("radial")) for cue in timeline):
            continue
        duration = scene["duration"]
        when = duration * (offset + match.start()) / max(1, len(narration))
        if kind == "beam":
            strike = next((cue for cue in timeline if cue["do"] == "strike" and cue["who"] == source
                           and cue.get("target") == fields["to"]), None)
            if strike:
                when = strike["t"] + strike.get("duration", patterns.STRIKE_LENGTH) * patterns.STRIKE_IMPACT
        if kind == "burst":
            reveal = next((cue for cue in timeline if cue["do"] == "reveal" and cue["target"] == source), None)
            if reveal:
                when = reveal["t"] + reveal.get("duration", 3.2) * 0.5
            elif show := next((cue for cue in timeline if cue["do"] == "show" and cue["who"] == source), None):
                when = max(when, show["t"])
        length = {"burst": 3.4, "beam": 0.7, "shockwave": 1.15}[kind]
        timeline.append({"do": "effect", "kind": kind, "t": round(max(0, min(when, duration - 0.15)), 2),
                         "duration": length, "colour": gods.accent(source, cast.get(source, {})), **fields})
        added.add(kind)
    for action in timeline:
        source = action.get("from")
        if action["do"] == "effect" and action.get("kind") in {"glow", "rays", "sparkle", "burst", "beam", "shockwave"} \
                and isinstance(source, str) and (cid := source.split(".")[0]) in actors:
            action["colour"] = gods.accent(cid, cast.get(cid, {}))
    timeline.sort(key=lambda cue: cue["t"])
