"""Hero staging for story videos: one big front-facing hero per shot, crowds as neat rows, nobody in a line-up.

The reference channel (cut-out puppets, like ours) shows ONE hero (two at most) drawn large, centred and facing the
camera in an iconic pose; deities stand front-on; a crowd of gods or asuras is a tidy row of identical figures. The
director's own staging puts three or four small profile figures in a line. This pass runs on a staged story, after
the checker and the vision loop, so it holds whatever the model wrote (or forgot to write):

* `front_views`: every standing figure that has a front drawing is staged `view: front`, unless the scene has that
  figure walking or running, fighting, riding, or talking to another character (profile, facing each other).
* `compose`: at most two featured figures in frame: the lead centred (a partner beside the lead when they interact),
  the camera a medium shot on them. Anyone else the line mentions waits in the wings, outside the framing, until a
  later shot. Scenes with travel, or anyone seated on a prop keep their own composition.
* `crowd`: a plural generic group ("the gods", "asuras") becomes a row of identical figures, drawn as extra cast
  entries that copy the group's look (the engine has no crowd rig; extras.py does the same for servants and guards).
  Ordinary groups are 4-5 in a medium row; a line about armies, hosts or "all the gods" is an extreme-wide shot of one
  or two rows of ten small figures (actor scale 0.5 under the engine's `extreme-wide` camera: about a tenth of the
  frame high, like the reference). Rows that act together (pulling, marching, fighting) stand in profile, facing the
  action or each other; rows that merely witness face the camera.
* `scale_rhythm`: across consecutive cuts the shot scale varies (wide, medium, close) and never stays the same for
  three in a row; an emotional peak (a curse, poison, fear, awe) is a giant close-up on the face (a cut-in `insert` on the
  figure with no frame: the engine's face portrait).
"""
import copy
import re

import casting
import counters

MOVING = {"walk-to", "run-to", "move", "climb", "push", "descend", "ascend", "orbit", "mount", "fall-down", "throw"}
FIGHTING = {"strike", "stagger", "knock-back", "grapple", "recoil"}
FIGHT_WORDS = re.compile(r"\b(?:fights?|fought|fighting|battles?|battled|duels?|wrestl\w+|clash\w*|attacks?|attacked|"
                         r"slays?|slew|kills?|killed|strikes?|struck|smites?|smote|seiz\w+|drives? \w+ out|"
                         r"drag(?:s|ged)?|pulls?|pulling|tug\w*|charg\w+|march\w*|chas\w+|flees?|fled)\b", re.I)
SEATED = {"sit", "sit-ground", "kneel", "lie", "fly", "cower"}
WINGS = (0.02, 0.98, 0.04, 0.96, 0.06, 0.94, 0.03, 0.97)
CROWD_SIZE = 4
CROWD_CAPACITY = 9
ARMY_ROW = 10
ARMY_SCALE = 0.35
ARMY_WORDS = re.compile(r"\b(?:armies|army|hosts?|legions?|hordes?|multitudes?|throngs?|thousands?|countless|"
                        r"myriads?|all (?:the )?(?:gods|asuras|devas|demons|giants|warriors|soldiers)|"
                        r"(?:gods|devas|asuras|demons|giants|warriors|soldiers) (?:against|versus) "
                        r"(?:the )?(?:gods|devas|asuras|demons|giants|warriors|soldiers))\b", re.I)
TOGETHER_WORDS = re.compile(r"\b(?:pull\w*|tug\w*|drag\w*|haul\w*|march\w*|heav(?:e|es|ed|ing)|charg\w+|advanc\w+)\b", re.I)
PEAK_WORDS = re.compile(r"\b(?:curs(?:e|es|ed|ing)|poison\w*|halahala|fear\w*|terror|terrif\w+|dread\w*|horror|"
                        r"awe\w*|despair\w*|agon\w+|anguish\w*|grief|rage|fury|furious|tremb\w+|gasp\w*|"
                        r"shock\w*|wrath|doom\w*)\b", re.I)
HERO_X, PARTNER_X = 0.5, 0.62
HERO_SCALE = 1.15


def people(scene):
    return [a for a in scene.get("actors", []) if not a.get("hidden")]


def staged(scene):
    return not any(scene.get(key) for key in ("card", "graphic", "replay")) and bool(scene.get("actors"))


def vehicles(catalog):
    return {kind for kind, spec in catalog.get("props", {}).items() if spec.get("carriesRiders")}


def interplay(scene):
    """Ids of figures in talk with another character: they stay in profile, facing each other."""
    ids = {a["id"] for a in scene["actors"]}
    paired = set()
    for cue in scene.get("timeline", []):
        if cue["do"] in ("talk-to", "give") and cue.get("target", cue.get("to")) in ids:
            paired.update((cue.get("who"), cue.get("target", cue.get("to"))))
    for pair in (scene.get("presence") or {}).get("dialogue", ()):
        paired.update(cid for cid in pair if cid in ids)
    for actor in scene["actors"]:
        if actor.get("facing") in ids and actor["facing"] != actor["id"]:
            paired.update((actor["id"], actor["facing"]))
    return paired & ids


def profile_ids(scene, catalog):
    """Figures the scene needs in profile: travelling, fighting, riding, or talking to another character."""
    ids = {a["id"] for a in scene["actors"]}
    timeline = scene.get("timeline", [])
    if scene.get("team") in ("pull", "clash", "victims"):
        return ids  # teams that pull, face off or are pointed at stand in profile, facing the action
    pointing = {a["id"] for a in scene["actors"] if a.get("pose") == "point"}  # an arm out reads from the side only
    fighting = (any(cue["do"] in FIGHTING or cue["do"] == "effect" and cue.get("kind") == "beam" for cue in timeline)
                or bool(FIGHT_WORDS.search(scene.get("narration", ""))))
    if fighting:
        return ids
    rides = vehicles(catalog)
    props = {p["id"]: p for p in scene.get("props", [])}
    out = {cue.get("who") for cue in timeline if cue["do"] in MOVING} | {
        cue.get("who") for cue in timeline if cue["do"] == "carry"}
    out |= {a["id"] for a in scene["actors"] if props.get(a.get("on"), {}).get("kind") in rides}
    return (out | interplay(scene) | pointing) & ids


def front_views(scene, cast, can_front, catalog):
    """Set view front on every figure that qualifies and is not needed in profile. Returns True if anything changed."""
    if not staged(scene):
        return False
    profile = profile_ids(scene, catalog)
    changed = False
    cues = scene.get("timeline", [])
    for actor in scene["actors"]:
        cid = actor["id"]
        front = (can_front(cast.get(cid, {})) and cid not in profile and not actor.get("hidden")
                 and actor.get("pose", "stand") not in SEATED and not actor.get("on")
                 and not actor.get("form"))
        want = "front" if front else actor.get("view", "profile")
        if front:
            # A cut back to profile on a figure that has no reason to be in profile would undo the rule.
            cues[:] = [c for c in cues if not (c["do"] == "turn-to-view" and c.get("who") == cid and c["view"] == "profile")]
        if want != actor.get("view", "profile") or (front and actor.get("view") != "front"):
            changed = True
        if front:
            actor["view"] = "front"
        elif actor.get("view") == "front" and cid in profile:
            actor.pop("view")
            changed = True
    return changed


# Gestures a figure can make with nothing else in the picture (no target, no held thing).
SOLO_GESTURES = ("pray", "bow", "recoil", "celebrate", "think", "wave", "nod")
GESTURE_CUES = SOLO_GESTURES + ("shrug", "hold-up", "point-at", "talk-to", "reach", "embrace", "strike", "jump", "eat", "drink")


def gestures(scene):
    """Every visible figure of a staged shot with two or more figures makes one small gesture tied to the line's verb
    (praying, bowing, cowering, cheering, wondering), staggered so a row does not move as one. Figures that already
    have a cue, travel, fight or sit stay as staged. Returns the number of gestures added."""
    import shotlist
    if not staged(scene) or scene.get("team") in ("pull", "clash", "victims", "fade"):
        return 0
    cues = scene.setdefault("timeline", [])
    if any(cue["do"] in MOVING | FIGHTING for cue in cues) or FIGHT_WORDS.search(scene.get("narration", "")):
        return 0
    figures = [a for a in people(scene) if a.get("pose", "stand") not in SEATED and not a.get("on")
               and not a.get("form") and a.get("at") not in (None, "offstage")]
    if len(figures) < 2:
        return 0
    gesture = shotlist.gesture_for(scene.get("narration", ""), False)
    if gesture not in SOLO_GESTURES:
        gesture = "nod" if gesture in ("talk-to", "point-at") else ("bow" if gesture == "hold-up" else None)
    if gesture is None:
        return 0
    busy = {cue.get("who") for cue in cues if cue["do"] in GESTURE_CUES}
    added = 0
    for i, actor in enumerate(figures):
        if actor["id"] in busy:
            continue
        cues.append({"t": round(0.5 + 0.35 * i, 2), "do": gesture, "who": actor["id"]})
        added += 1
    cues.sort(key=lambda cue: cue.get("t", 0))
    return added


def _mentioned(scene, cast):
    """Figures in the scene in narration order, named characters first."""
    import verbs
    ids = [a["id"] for a in people(scene)]
    order = [cid for cid in verbs.mentions(scene.get("narration", ""), {c: cast[c] for c in ids if c in cast})
             if cid in ids]
    rest = [cid for cid in ids if cid not in order]
    return order + rest


def lead_of(scene, cast, ids):
    """The scene's hero: the speaker, else the first named character the line mentions, else the first figure."""
    introduced = [i["person"] for i in scene.get("intros", ()) if i.get("person") in ids]
    if introduced:
        return introduced[0]  # the viewer is told who this is: that person is in frame
    if scene.get("speaker") in ids:
        return scene["speaker"]
    named = [cid for cid in ids if cast.get(cid, {}).get("name") or cast.get(cid, {}).get("major")]
    return (named or ids)[0]


def partner_of(scene, lead, ids):
    """A second featured figure only when the lead acts on, or talks to, someone."""
    links = [i["person"] for i in scene.get("intros", ()) if i.get("person") in ids]
    for cue in scene.get("timeline", []):
        for field in ("target", "to"):
            if cue.get(field) in ids and cue.get("who") == lead and cue[field] != lead:
                links.append(cue[field])
            if cue.get("who") in ids and cue.get(field) == lead and cue.get("who") != lead:
                links.append(cue.get("who"))
    lead_actor = next(a for a in scene["actors"] if a["id"] == lead)
    if lead_actor.get("facing") in ids:
        links.append(lead_actor["facing"])
    links += [a["id"] for a in scene["actors"] if a.get("facing") == lead and a["id"] in ids]
    return next((cid for cid in links if cid != lead), None)


def keeps_composition(scene, shots=True):
    """Travel, seats and mounts are staged as written, and so are sentence shots (shotlist.py), except that a row of
    figures is still laid out as a row (`shots=False`)."""
    if shots and scene.get("shot_kind"):
        return True
    if any(cue["do"] in MOVING for cue in scene.get("timeline", [])):
        return True
    presence = scene.get("presence") or {}
    if any(presence.get(field) for field in ("moves", "falls", "transforms")):
        return True
    return any(a.get("on") or a.get("pose") in {"fly", "lie"} for a in scene["actors"])


def plural_group(scene, cast):
    """Generic cast ids (no name of their own) the line speaks of in the plural: ["god", "asura"]."""
    line = scene.get("narration", "")
    out = []
    for actor in scene["actors"]:
        cid, look = actor["id"], cast.get(actor["id"], {})
        if look.get("name") or look.get("major") or look.get("extra") or actor.get("hidden"):
            continue
        base = re.sub(r"-\d+$", "", cid).replace("-", " ")
        if re.search(rf"\b{re.escape(base)}(?:s|es)\b", line, re.I):
            out.append(cid)
    if not out and ARMY_WORDS.search(counters.without_measures(line)):
        # "a monkey army": the unnamed figure the plan staged for the host stands for all of it.
        out = [a["id"] for a in scene["actors"] if not a.get("hidden") and not (
            cast.get(a["id"], {}).get("name") or cast.get(a["id"], {}).get("major")
            or cast.get(a["id"], {}).get("extra") or cast.get(a["id"], {}).get("creature"))][:1]
    return out


def named_lead(scene, cast):
    """Characters with a name of their own that the line mentions by name (a collective "the gods" does not count)."""
    import verbs
    line = scene.get("narration", "")
    ids = {a["id"] for a in scene["actors"]}
    return [cid for cid in ids if (cast[cid].get("name") or cast[cid].get("major")) and verbs._named(line, cid) >= 0]


def _x(actor):
    at = actor.get("at")
    if isinstance(at, dict):
        return at.get("x", 0.5)
    return {"far-left": 0.1, "left": 0.25, "center-left": 0.4, "center": 0.5, "center-right": 0.6,
            "right": 0.75, "far-right": 0.9}.get(at, 0.5)


def _forget_others(scene, ids, gone):
    """The multitude is the whole picture: nothing else in the scene may still refer to a figure that left it."""
    keep = set(ids)
    scene["timeline"] = [c for c in scene["timeline"]
                         if not any(str(c.get(f, "")).split(".")[0] in gone for f in ("who", "from", "to", "target"))]
    scene.pop("resting_postures", None)
    for holder in (scene.get("presence"), scene.get("sequence")):
        if not isinstance(holder, dict):
            continue
        for field in ("enters", "leaves", "postures"):
            if isinstance(holder.get(field), dict):
                holder[field] = {k: v for k, v in holder[field].items() if k in keep}
        for field in ("present", "cast", "moves", "falls", "facing", "dialogue"):
            if isinstance(holder.get(field), list):
                holder[field] = [c for c in holder[field] if isinstance(c, str) and c in keep]
        if "transforms" in holder:
            holder["transforms"] = {}


def crowd(scene, cast, can_front, catalog):
    """A plural generic group becomes a row of identical figures, in a wide shot. True when the scene was changed."""
    groups = plural_group(scene, cast)[:2]
    line = scene.get("narration", "")
    army = bool(ARMY_WORDS.search(counters.without_measures(line)))  # "29,000 feet" is no host
    together = bool(TOGETHER_WORDS.search(line))
    # An army line is about the multitude, whoever leads it; a line of people pulling a rope is about the row.
    named = named_lead(scene, cast) if not (army or together) else []
    if not groups or named or (keeps_composition(scene, shots=False) and not (army or together)) or (scene.get("intros") and not (army or together)):
        return False
    originals = {a["id"]: a for a in scene["actors"]}
    if army:
        size = ARMY_ROW
    else:
        size = CROWD_SIZE if len(groups) > 1 else CROWD_SIZE + 1
        size = min(size, CROWD_CAPACITY // len(groups))
    sides = sorted(groups, key=lambda cid: _x(originals[cid]))
    fights = bool(FIGHT_WORDS.search(line))
    acting = fights or together or (army and len(sides) == 2)  # acting together, or facing each other across a field
    if army:
        spans = [(0.05, 0.95)] if len(sides) == 1 else [(0.04, 0.46), (0.54, 0.96)]
    else:
        spans = [(0.1, 0.9)] if len(sides) == 1 else [(0.08, 0.44), (0.56, 0.92)]
    presence = copy.deepcopy(scene.get("presence")) if scene.get("presence") else None
    keep = [a for a in scene["actors"] if a["id"] in groups]
    rows, ids = [], []
    for side, (cid, (low, high)) in enumerate(zip(sides, spans)):
        look = cast[cid]
        base = originals[cid]
        members = [cid]
        for n in range(2, size + 1):
            name = f"{cid}-{n}"
            while name in cast and not cast[name].get("extra"):
                name += "x"
            cast.setdefault(name, {**copy.deepcopy(look), "extra": True})
            members.append(name)
        for i, name in enumerate(members):
            x = low + (high - low) * (i + 0.5) / len(members) if len(members) > 1 else (low + high) / 2
            row = {k: v for k, v in base.items() if k not in ("id", "at", "view", "hold", "holding", "on")}
            row.update(id=name, at={"x": round(x, 4)})
            row.setdefault("pose", "stand")
            if army:
                row["scale"] = ARMY_SCALE
            if acting:
                # Together in the action: in profile, facing the other row, or all the way along a single row.
                row["facing"] = "right" if side == 0 or len(sides) == 1 else "left"
            elif can_front(look):
                row["view"] = "front"
            rows.append(row)
            ids.append(name)
    scene["actors"] = rows
    # Cues of a group's own figure that touch nobody else are copied across the row.
    cues = scene.get("timeline", [])
    extra = []
    for cue in list(cues):
        if cue.get("who") in groups and not any(cue.get(f) for f in ("target", "to", "on")) and cue["do"] not in MOVING:
            extra += [{**cue, "who": name} for name in ids if name.startswith(cue.get("who") + "-")]
    cues[:] = sorted([c for c in cues if c.get("who") in ids or c["do"] == "effect"] + extra, key=lambda c: c["t"])
    scene["props"] = [p for p in scene.get("props", []) if p.get("kind") != "icon" or p.get("float")]
    if army:
        _forget_others(scene, ids, set(originals) - set(ids))
    if scene.get("intros"):
        scene["intros"] = [i for i in scene["intros"] if i.get("person") in ids]
    scene["camera"] = ([{"t": 0, "shot": "extreme-wide"}] if army else [{"t": 0, "shot": "wide", "frame": ids}])
    if presence is not None:
        presence["present"] = list(dict.fromkeys([*presence.get("present", ()), *ids]))
        if army:
            presence["moves"] = list(ids)  # a host in formation is not a standing tableau
        scene["presence"] = presence
    if isinstance(scene.get("sequence"), dict) and scene["sequence"].get("cast") is not None:
        scene["sequence"] = {**scene["sequence"], "cast": list(dict.fromkeys([*scene["sequence"]["cast"], *ids]))}
    if scene.get("speaker") not in ids:
        scene.pop("speaker", None)
        scene.pop("speaker_from", None)
    return True


def compose(scene, cast, catalog):
    """Lead centred and large, at most one partner, everyone else in the wings. True when the scene was changed."""
    if not staged(scene) or keeps_composition(scene):
        return False
    ids = [a["id"] for a in people(scene)]
    if not ids or len({i.get("person") for i in scene.get("intros", ())}) > 2:
        return False
    lead = lead_of(scene, cast, _mentioned(scene, cast))
    partner = partner_of(scene, lead, ids)
    featured = [lead] + ([partner] if partner else [])
    actors = {a["id"]: a for a in scene["actors"]}
    spots = {lead: PARTNER_X - 0.2 if partner else HERO_X}
    if partner:
        spots[partner] = PARTNER_X
    wings = iter(WINGS)
    for cid in ids:
        spots.setdefault(cid, next(wings, 0.97))
    for cid, x in spots.items():
        old = actors[cid].get("at")
        actors[cid]["at"] = {**({"y": old["y"]} if isinstance(old, dict) and "y" in old else {}), "x": round(x, 4)}
    for cid in featured:
        actors[cid].pop("entry", None)  # the hero is in the picture when the shot opens
    actors[lead]["scale"] = max(HERO_SCALE, actors[lead].get("scale", 1.0))
    if partner:
        actors[partner]["scale"] = max(HERO_SCALE, actors[partner].get("scale", 1.0))
        actors[lead]["facing"], actors[partner]["facing"] = partner, lead
    # follow: the sequence's master shot would widen to everyone on stage, the wings included.
    scene["camera"] = [{"t": 0, "shot": "medium", "on": lead, "frame": featured, "follow": True}]
    if scene.get("speaker") not in ids:
        scene.pop("speaker", None)
    return True


def stage_episode(episode, can_front, catalog):
    """Apply the hero rules to every story scene of a staged episode."""
    cast = episode["cast"]
    previous = {}
    for scene in episode["scenes"]:
        if not staged(scene):
            previous = {}
            continue
        continued = scene.get("transition_in") == "continue"
        if not continued:
            crowd(scene, cast, can_front, catalog) or compose(scene, cast, catalog)
        elif previous and all(shot["shot"] in ("establishing", "wide", "extreme-wide") for shot in scene["camera"]):
            # A held shot keeps the framing it was cut in; the staging it carries over already has its hero.
            scene["camera"] = copy.deepcopy(previous["camera"])[:1]
        front_views(scene, cast, can_front, catalog)
        if not scene.get("shot_kind"):
            gestures(scene)  # sentence shots carry their own single gesture (shotlist.py)
        views = {a["id"]: a.get("view", "profile") for a in scene["actors"]}
        if continued:
            # The same figure changing drawing inside a held shot is a cut on its own cue, at the scene's start.
            for cid, view in views.items():
                if cid in previous.get("views", {}) and previous["views"][cid] != view and not any(
                        c["do"] == "turn-to-view" and c.get("who") == cid for c in scene["timeline"]):
                    scene["timeline"].insert(0, {"t": 0, "do": "turn-to-view", "who": cid, "view": view})
        previous = {"camera": scene["camera"], "views": views}
    return episode


# Shot scale classes for the rhythm rule: the far shots read the same size, the close ones differ.
FAR, MEDIUM, CLOSE, FACE = 0, 1, 2, 3


def scale_of(scene):
    """The scale class the scene mostly shows: its closing cutaway if it has one, else its opening shot."""
    key = scene["camera"][-1] if scene["camera"][-1]["shot"] in ("close", "insert") else scene["camera"][0]
    shot = key["shot"]
    if shot in ("extreme-wide", "establishing", "wide"):
        return FAR
    return FACE if shot == "insert" else CLOSE if shot == "close" else MEDIUM


CUTAWAY_AT = 0.8  # the engine takes a close cutaway only from here, and only with a hard cut


def _lead_shot(scene, cast, shot):
    """Camera keys for the scene at the wanted scale, on its lead. A held scene's master shot would swallow a plain
    close (and a `follow` key frames the whole body), so closes are cutaways: the engine's cut-in key (a hard cut at
    0.8 s or later, `ease: cut`) planned as a real portrait."""
    ids = [a["id"] for a in people(scene)]
    if not ids or scene["duration"] < CUTAWAY_AT + 1.8:
        return None
    lead = lead_of(scene, cast, _mentioned(scene, cast))
    if shot != "medium" and casting.bystander(cast.get(lead, {})):
        return None  # a close-up is on a named character, never on a generic bystander
    if shot == "face":
        # The face that takes the blow: the last named figure the line mentions (the one cursed, poisoned, afraid).
        order = _mentioned(scene, cast)
        named = sorted((cid for cid in named_lead(scene, cast) if cid in ids), key=order.index)
        lead = named[-1] if named else lead
    if shot == "medium":
        return [{"t": 0, "shot": "medium", "on": lead, "follow": True,
                 "frame": [lead] + ([p] if (p := partner_of(scene, lead, ids)) else [])}]
    first = {k: v for k, v in scene["camera"][0].items()} if scene["camera"][0]["shot"] != "close" else {
        "t": 0, "shot": "medium", "on": lead, "follow": True, "frame": [lead]}
    # An `insert` with no frame is the engine's face portrait (head bounds, filling the frame).
    cut = {"t": CUTAWAY_AT, "shot": "insert" if shot == "face" else "close", "on": lead, "ease": "cut"}
    return [first, cut]


def scale_rhythm(episode, softened=()):
    """Vary the shot scale from cut to cut. An emotional peak is a face-filling close-up; otherwise a third cut at the
    same scale in a row is changed (far to medium, medium to close, close to medium). A crowd row keeps its framing,
    so the cut before it changes instead. A continued scene is the same cut as the one before it and a card, graphic
    or replay breaks the run. A scene in `softened` (its face close-up was refused) gets an upper-body close instead.
    Returns the ids of the changed scenes."""
    cast = episode["cast"]
    changed, run, last, prior = [], 0, None, None  # run: cuts in a row at the scale of `last`
    peaked, cuts = -9, 0

    def recut(scene, shot):
        keys = _lead_shot(scene, cast, shot)
        if keys:
            scene["camera"] = keys
            changed.append(scene["id"])
            return True
        return False

    for scene in episode["scenes"]:
        if not staged(scene) or scene.get("shot_kind"):
            run, last, prior = 0, None, None  # a sentence shot has its own framing and breaks the run
            continue
        if scene.get("transition_in") == "continue" and last is not None:
            continue
        cuts += 1
        now = scale_of(scene)
        crowded = any(cast.get(a["id"], {}).get("extra") for a in scene["actors"]) or len(people(scene)) > 6
        if (PEAK_WORDS.search(scene.get("narration", "")) and now != FACE and cuts - peaked > 2
                and last != FACE and not crowded and recut(scene, "close" if scene["id"] in softened else "face")):
            now = scale_of(scene)
        elif run >= 2 and now == last and now != FACE:
            if not crowded:
                if recut(scene, {FAR: "medium", MEDIUM: "close", CLOSE: "medium"}[now]):
                    now = scale_of(scene)
            elif prior is not None and not any(cast.get(a["id"], {}).get("extra") for a in prior["actors"]):
                # Step the cut before the crowd in: it is the only one free to change.
                if recut(prior, {FAR: "medium", MEDIUM: "close", CLOSE: "medium"}[last]):
                    last = scale_of(prior)
        if now == FACE:
            peaked = cuts
        run = run + 1 if now == last else 1
        last, prior = now, scene
    return changed
