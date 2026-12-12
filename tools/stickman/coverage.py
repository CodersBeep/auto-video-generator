"""Coverage: the editing pass a topic gets after its story shots are staged (compile_topic.compile_topic).

The sentence-shot pass cuts each line into shots, but a line about a thing, said by a person, used to come out as the
person and then their face, close, for the whole line: a talking head over a sentence about a shadow on a marble
scale. This pass edits the staged shots the way a documentary editor would:

- Faces are a short look. A person's face (a close, detail or insert, or a medium of them alone) holds at most
  FACE_MAX seconds in a row. Then the picture cuts to what the line is about, the beat's `about` (a library prop, an
  icon, or "place"), with the voice going on: mid-shot as a cut in the camera, or for a whole repeated shot as a
  cutaway with the person kept small in a portrait medallion.
- No identical framing twice in a row. Two shots of the same place at the same size become a wide and then the
  beat's subject, or a different size and move.
- Every shot moves, and no two moves in a row are the same: closes and objects push in or pull out, wides and
  mediums travel sideways, a little further the longer the shot holds.
- Cuts, not dissolves, inside a place: a dissolve is kept for a change of place or time and for the chapter cards;
  cards meeting cards cut too. A story shot on a cut comes in a beat ahead of its line (`lead`, an L-cut).
- Full-frame numbers, processes and comparisons sit over the place they are about (`backdrop`), softened, instead
  of a flat dark card.

A beat's own `transition` is always kept, and so is a timeline's hand-off into the shot after it.
"""

import copy
import re

from explainer_cards import EVIDENCE_KINDS

FACE_MAX = 3.0        # seconds a face holds before the picture cuts to what the line is about
FACE_SLACK = 0.8      # a face may run this far past FACE_MAX rather than cut away for a moment (the gate allows 4 s)
FACE_MIN_LOOK = 1.2   # a look at a face shorter than this is not worth cutting back to: the shot is a cutaway
FACE_SHOTS = ("close", "detail", "insert")
CUTAWAY_FILL = 0.6    # the share of frame height a cutaway's object fills
DETAIL_FILL = 0.95    # ... and a closer look at it, after a shot that showed it whole
SIDE_X = 0.84         # where a mid-shot cutaway's object stands, out of the face's frame
INSET = {"shape": "circle", "at": {"x": 0.13, "y": 0.25}, "size": 0.15}  # the speaker, small, top left
LEAD = 0.28           # seconds a story shot on a cut comes in ahead of its line
LEAD_AFTER = 1.5      # ... only after a shot that held at least this long
PUSH_RATE, PUSH_MIN, PUSH_MAX = 0.022, 0.06, 0.14    # push in or out, per second of shot
TRAVEL_RATE, TRAVEL_MIN, TRAVEL_MAX = 0.03, 0.08, 0.18  # sideways travel, share of view width per second
PLACE_SHOTS = ("extreme-wide", "establishing")
OVER_PICTURE = ("process", "compare")  # full-frame cards that sit over their place (and a full-frame number)

# Plain words a writer may give for `about` that name a library prop differently.
ABOUT_WORDS = {"shadow": "sundial", "dial": "sundial", "gnomon": "sundial", "yantra": "sundial", "samrat yantra": "sundial",
               "instrument": "sundial", "hourglass": "clock", "lens": "magnifying-glass", "spyglass": "telescope",
               "chart": "map", "parchment": "scroll", "tablet": "stone-tablet", "stepwell": "place"}


# --- What a beat is about ------------------------------------------------------------------------------------------

def about_subject(about, catalog):
    """("prop", name), ("icon", name), ("place", None), or None when the words name nothing the library draws.
    Exact names only: the icon search's nearest match drew a barber pole for "pole" and a gem for "stone"."""
    import icons

    if not about:
        return None
    words = " ".join(re.findall(r"[a-z0-9]+", about.lower()))
    if words in ("place", "setting", "the place"):
        return ("place", None)
    named = ABOUT_WORDS.get(words, words)
    if named == "place":
        return ("place", None)
    slug = named.replace(" ", "-")
    if slug in catalog["props"] and slug != "icon":
        return ("prop", slug)
    if icons.exists(slug):
        return ("icon", slug)
    if slug.endswith("s") and slug[:-1] in catalog["props"]:
        return ("prop", slug[:-1])
    if slug.endswith("s") and icons.exists(slug[:-1]):
        return ("icon", slug[:-1])
    return None


def about_problems(topic, catalog):
    """Beats whose `about` names nothing the library draws, worded for the writer."""
    found = []
    for chapter in topic["chapters"]:
        for beat in chapter.get("beats") or []:
            for show in beat.get("shows") or [beat.get("show") or {}]:
                about = show.get("about")
                if about and not about_subject(about, catalog):
                    found.append(f"beat {beat['id']}: about {about!r} is not a library prop or icon; name one "
                                 "(sundial, clock, telescope, sun, watch, compass) or say place")
    return found


def spoken_subject(say, catalog):
    """For a beat with nobody naming its subject (an older file): the first library prop its words name, else the
    place. Icons are left out: any word ("foot", "line") has one, and it is rarely what the line is about."""
    for word in re.findall(r"[a-z]+", say.lower()):
        named = ABOUT_WORDS.get(word, word)
        if named in catalog["props"] and named != "icon":
            return ("prop", named)
    return ("place", None)


# --- Reading the staged shots --------------------------------------------------------------------------------------

def is_story(scene):
    return bool(scene.get("setting")) and not scene.get("card") and not scene.get("graphic") and not any(
        scene.get(key) for key in ("map", "quote", "chronology", "document", "compare", "process", "cutaway", "photo", "before_after", "chart", "facts", "board", "cutout", "host", "kinetic_title", *EVIDENCE_KINDS)) and not any(
        (scene.get(key) or {}).get("layout") == "full" for key in ("number", "person"))


def key_face(scene, key):
    """The person a camera key fills the frame with (their face or them alone, medium), or None."""
    shot = key.get("shot")
    on = (key.get("on") or "").split(".")[0]
    inset = (scene.get("inset") or {}).get("actor")
    actors = [actor["id"] for actor in scene.get("actors", []) if actor["id"] != inset]
    if on not in actors:
        return None
    if shot in FACE_SHOTS:
        return on
    if shot == "medium" and len(actors) == 1:
        return on
    return None


def face_spans(scene):
    """[(start, end, person)] for the stretches of a scene that hold one person's face."""
    keys = scene.get("camera") or []
    spans = []
    for i, key in enumerate(keys):
        start = key.get("t", 0)
        end = keys[i + 1].get("t", scene["duration"]) if i + 1 < len(keys) else scene["duration"]
        who = key_face(scene, key)
        if who and end > start:
            spans.append((start, min(end, scene["duration"]), who))
    return spans


def face_runs(scenes):
    """Runs of one face held across shots: [(person, seconds, [scene ids])]. A card or another picture ends a run."""
    runs, current = [], None
    for scene in scenes:
        spans = face_spans(scene) if is_story(scene) else []
        duration = scene.get("duration", 0)
        if not spans:
            current = None
            continue
        for start, end, who in spans:
            continues = (current and current[0] == who and start <= 0.05 and current[3])
            if continues:
                current[1] += end - start
                if scene["id"] not in current[2]:
                    current[2].append(scene["id"])
            else:
                current = [who, end - start, [scene["id"]], False]
                runs.append(current)
            current[3] = end >= duration - 0.05  # still on the face when the shot ends
    return [(who, round(seconds, 2), ids) for who, seconds, ids, _ in runs]


# --- Edits ---------------------------------------------------------------------------------------------------------

def thing(subject, at_x, catalog):
    """The prop a cutaway frames: a library prop, or an icon drawn as one."""
    kind, name = subject
    if kind == "prop":
        spec = catalog["props"].get(name, {})
        at = {"x": at_x, "y": 0.42} if spec.get("floats") else {"x": at_x}
        return {"id": name, "kind": name, "scale": 1.0, "at": at}
    return {"id": "focus", "kind": "icon", "icon": name, "scale": 2.4, "at": {"x": at_x}}


def glow(length):
    return {"t": 0.2, "do": "effect", "kind": "glow", "from": "focus", "amount": 20, "colour": "#ffd27a",
            "duration": round(max(1.0, length * 0.7), 2)}


def add_thing(scene, subject, at_x, catalog, glow_from=0.0):
    """Puts the beat's subject in the scene (once) and returns the id the camera frames."""
    prop = thing(subject, at_x, catalog)
    if not any(other["id"] == prop["id"] for other in scene.get("props", [])):
        scene.setdefault("props", []).append(prop)
        if prop["kind"] == "icon":
            cue = glow(scene["duration"] - glow_from)
            cue["t"] = round(glow_from + 0.2, 2)
            scene.setdefault("timeline", []).append(cue)
        elif prop["kind"] != "sundial":
            prop["aura"] = True
    return prop["id"]


def cut_to(scene, at, subject, catalog):
    """A cut in the camera at `at` seconds: from the face to the line's subject, the voice going on over it."""
    keys = [key for key in scene["camera"] if key.get("t", 0) < at]
    if subject[0] == "place":
        keys.append({"t": round(at, 2), "shot": "wide", "ease": "cut"})
    else:
        target = add_thing(scene, subject, SIDE_X, catalog, glow_from=at)
        keys.append({"t": round(at, 2), "shot": "object", "on": target, "fill": CUTAWAY_FILL, "ease": "cut"})
    scene["camera"] = keys
    scene["cutaway_at"] = round(at, 2)


def cutaway(scene, subject, speaker, catalog, closer=False):
    """The whole shot shows the line's subject; the speaker stays in a portrait medallion. `closer` goes in on the
    subject (its detail) when the shot before already showed it whole."""
    if speaker and any(actor["id"] == speaker for actor in scene.get("actors", [])):
        scene["inset"] = {**copy.deepcopy(INSET), "actor": speaker}
        scene["actors"] = [actor for actor in scene["actors"] if actor["id"] == speaker]
    else:
        scene["actors"] = []
        scene.pop("inset", None)
    scene["timeline"] = [cue for cue in scene.get("timeline", []) if cue.get("do") == "effect"]
    if subject[0] == "place":
        scene["camera"] = [{"t": 0, "shot": "establishing"}]
        scene["shot_kind"] = "place"
    else:
        target = add_thing(scene, subject, 0.5, catalog)
        scene["camera"] = [{"t": 0, "shot": "object", "on": target, "fill": DETAIL_FILL if closer else CUTAWAY_FILL}]
        scene["shot_kind"] = "object"
    scene["cutaway_at"] = 0


def ends_on(scene):
    """What the last camera key of a shot frames: ("object", target) or (shot, None)."""
    key = (scene.get("camera") or [{}])[-1]
    return (key.get("shot"), key.get("on") if key.get("shot") == "object" else None)


def cap_faces(scenes, subject_of):
    """No face holds longer than FACE_MAX: cut to the subject mid-shot. A line looks at a person's face once: a later
    shot of the same face in the same line is a cutaway, with the person in a medallion."""
    carried, carrier = 0.0, None
    looked = set()
    for index, scene in enumerate(scenes):
        if not is_story(scene) or scene.get("card"):
            carried, carrier = 0.0, None
            continue
        spans = face_spans(scene)
        if not spans:
            carried, carrier = 0.0, None
            continue
        start, end, who = spans[0]
        group = (scene.get("sequence") or {}).get("group") or scene["id"]
        before = carried if (carrier == who and start <= 0.05) else 0.0
        allowed = FACE_MAX - before
        subject = subject_of(scene)
        if start <= 0.05 and (allowed < FACE_MIN_LOOK or (group, who) in looked):
            previous = scenes[index - 1] if index else {}
            shown = subject[0] != "place" and ends_on(previous) == ("object", thing(subject, 0.5, _CATALOG["catalog"])["id"])
            cutaway(scene, subject, who, _CATALOG["catalog"], closer=shown)
        elif end - start > allowed + FACE_SLACK:
            cut_to(scene, start + max(allowed, FACE_MIN_LOOK), subject, _CATALOG["catalog"])
        looked.add((group, who))
        spans = face_spans(scene)
        last = spans[-1] if spans else None
        if last and last[1] >= scene["duration"] - 0.05:
            carried = (before if last[0] == 0 and carrier == last[2] else 0.0) + last[1] - last[0]
            carrier = last[2]
        else:
            carried, carrier = 0.0, None


_CATALOG = {}  # the library this run edits with (edit sets it)


def framing(scene):
    """What the viewer sees, for the identical-framing rule: place, room, size and who or what fills it."""
    key = (scene.get("camera") or [{}])[0]
    setting = scene.get("setting") or {}
    return (setting.get("id"), setting.get("room"), key.get("shot"), key.get("on"),
            tuple(sorted(actor["id"] for actor in scene.get("actors", []))), (scene.get("inset") or {}).get("actor"))


def vary_framing(scenes, subject_of):
    """Two shots in a row that would look the same: the second shows the beat's subject, or a different size."""
    for before, scene in zip(scenes, scenes[1:]):
        if not (is_story(before) and is_story(scene)) or framing(before) != framing(scene):
            continue
        key = scene["camera"][0]
        if key.get("shot") == "object" and scene.get("cutaway_at") == 0:
            if key.get("fill") != DETAIL_FILL:
                key["fill"] = DETAIL_FILL  # the same thing again: closer
            else:
                key.update(shot="establishing")  # and closer still would be the same picture: the place around it
                key.pop("on", None)
                key.pop("fill", None)
                scene["shot_kind"] = "place"
            continue
        subject = subject_of(scene)
        if subject[0] != "place" and not face_spans(scene):
            cutaway(scene, subject, None, _CATALOG["catalog"])
            continue
        sizes = {"extreme-wide": "wide", "establishing": "wide", "wide": "establishing", "medium": "wide",
                 "close": "medium", "object": "wide", "detail": "medium", "insert": "medium"}
        key["shot"] = sizes.get(key.get("shot"), "wide")
        key.pop("portrait", None)


def move_amount(rate, low, high, seconds):
    return round(min(high, max(low, rate * seconds)), 3)


def assign_moves(scenes):
    """Every story shot moves, never the same way twice running."""
    last = None
    for scene in scenes:
        if not is_story(scene):
            continue
        keys = scene.get("camera") or []
        if not keys:
            continue
        key = keys[0]
        span = (keys[1].get("t", scene["duration"]) if len(keys) > 1 else scene["duration"]) - key.get("t", 0)
        shot = key.get("shot")
        if key.get("portrait"):
            move = "out" if last == "in" else "in"
            key.pop("portrait", None)
        elif shot in ("wide", "medium"):
            move = "left" if last == "right" else "right"
        else:
            move = "out" if last == "in" else "in"
        key["move"] = move
        if move in ("left", "right"):
            key["push"] = move_amount(TRAVEL_RATE, TRAVEL_MIN, TRAVEL_MAX, span)
        else:
            key["push"] = move_amount(PUSH_RATE, PUSH_MIN, PUSH_MAX, span)
        for later in keys[1:]:
            if later.get("ease") == "cut":
                later.setdefault("push", move_amount(PUSH_RATE, PUSH_MIN, PUSH_MAX, scene["duration"] - later["t"]))
                later["move"] = "in" if move != "in" else "out"
        last = keys[-1].get("move", move)


def chapter_of(scenes):
    """The chapter card index each scene sits under (cards included)."""
    out, current = [], -1
    for index, scene in enumerate(scenes):
        if (scene.get("card") or {}).get("chapter") or (scene.get("card") or {}).get("series"):
            current = index
        out.append(current)
    return out


def place_of(scene):
    setting = scene.get("setting") or {}
    return setting.get("id"), setting.get("room"), setting.get("time")


def cut_or_dissolve(scenes, kept):
    """Cuts inside a place and between cards; a dissolve for a change of place or time, and around chapter cards."""
    for index in range(1, len(scenes)):
        scene, before = scenes[index], scenes[index - 1]
        group = (scene.get("sequence") or {}).get("group") or scene["id"]
        enters = group != ((before.get("sequence") or {}).get("group") or before["id"])
        if scene.get("picture_slot") and not enters:
            continue
        if (group in kept and enters) or scene.get("card") or before.get("card"):
            continue
        if (before.get("chronology") or {}).get("hand_off"):
            continue
        if is_story(scene) and is_story(before) and place_of(scene) != place_of(before):
            scene["transition_in"] = "dissolve"
        else:
            scene["transition_in"] = "cut"
        if (scene["transition_in"] == "cut" and is_story(scene) and not scene.get("stamp")
                and before.get("duration", 0) >= LEAD_AFTER):
            scene["lead"] = LEAD


def ground(scenes):
    """A full-frame number, process or comparison sits over the place its chapter is in: the nearest story shot in the
    chapter before it (else after it), preferring one that does not end on a face."""
    chapters = chapter_of(scenes)
    for index, scene in enumerate(scenes):
        over = any(scene.get(key) for key in OVER_PICTURE) or (scene.get("number") or {}).get("layout") == "full"
        if not over:
            continue
        candidates = [i for i in range(len(scenes)) if chapters[i] == chapters[index] and is_story(scenes[i])]
        candidates.sort(key=lambda i: (i > index, abs(i - index)))
        calm = [i for i in candidates if not scenes[i].get("inset")
                and not any(end >= scenes[i]["duration"] - 0.05 for _, end, _ in face_spans(scenes[i]))]
        pick = (calm or candidates or [None])[0]
        if pick is not None:
            scene["backdrop"] = scenes[pick]["id"]


def restore_subjects(scenes, beats, originals):
    """A beat whose subject the sentence-shot pass left out of every shot (a "today" line sent to a village) gets its
    own place and person back in its first shot."""
    for beat_id, show in beats.items():
        who = show.get("subject")
        group = [scene for scene in scenes if (scene.get("sequence") or {}).get("group") == beat_id and is_story(scene)]
        if not who or not group or beat_id not in originals:
            continue
        if any(who in [actor["id"] for actor in scene.get("actors", [])] for scene in group):
            continue
        first, original = group[0], originals[beat_id]
        first["setting"] = copy.deepcopy(original["setting"])
        first["actors"] = copy.deepcopy(original["actors"])
        first["timeline"] = [cue for cue in copy.deepcopy(original.get("timeline", []))]
        first["camera"] = [{"t": 0, "shot": "wide", "on": who, "frame": [who], "follow": True}]
        first["shot_kind"] = "character"
        present = [actor["id"] for actor in first["actors"]]
        if first.get("presence"):
            first["presence"]["present"] = present
            first["presence"]["postures"] = {actor["id"]: {"pose": actor.get("pose", "stand"), "on": "none"}
                                             for actor in first["actors"]}
        first["sequence"]["cast"] = present


def restore_gestures(scenes, beats, originals):
    """The beat's own gesture (the writer's `gesture`), which the sentence-shot pass drops when its words name no verb,
    goes on the first shot of the line that shows everyone it needs."""
    for beat_id, show in beats.items():
        cues = [cue for cue in (originals.get(beat_id) or {}).get("timeline", []) if cue.get("do") != "effect"]
        group = [scene for scene in scenes if (scene.get("sequence") or {}).get("group") == beat_id and is_story(scene)]
        if not show.get("gesture") or not cues or not group:
            continue
        if any(cue.get("do") not in (None, "effect") for scene in group for cue in scene.get("timeline", [])):
            continue
        for scene in group:
            present = {actor["id"] for actor in scene.get("actors", [])} - {(scene.get("inset") or {}).get("actor")}
            fits = [cue for cue in cues if cue["who"] in present and cue.get("target", cue["who"]) in present]
            if fits:
                for cue in fits:
                    scene.setdefault("timeline", []).append({**copy.deepcopy(cue), "t": min(cue["t"], round(scene["duration"] * 0.3, 2))})
                break


def edit(episode, beats, catalog, originals=None, kept=()):
    """Runs the coverage pass on a staged topic episode in place. `beats` is {beat id: its show}; `originals` the
    story scenes as the topic staged them, before the sentence-shot pass; `kept` the scene ids whose transition the
    writer chose."""
    _CATALOG["catalog"] = catalog
    scenes = episode["scenes"]
    subjects = {}
    for beat_id, show in beats.items():
        if show.get("type") != "story":
            continue
        subjects[beat_id] = about_subject(show.get("about"), catalog) or spoken_subject(show.get("say", ""), catalog)

    def subject_of(scene):
        group = (scene.get("sequence") or {}).get("group") or scene.get("line") or scene["id"]
        key = scene["id"] if scene.get("picture_slot") else group
        return subjects.get(key) or spoken_subject(scene.get("narration", ""), catalog)

    restore_subjects(scenes, beats, originals or {})
    cap_faces(scenes, subject_of)
    vary_framing(scenes, subject_of)
    restore_gestures(scenes, beats, originals or {})
    assign_moves(scenes)
    cut_or_dissolve(scenes, set(kept))
    ground(scenes)
    return episode
