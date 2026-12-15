"""The topic checks that came out of the Purulia version 3 review (docs/plan-purulia-version-4.md).

topic_checks(topic) returns (problems, notes) that need no media, so `compile_topic.py check` runs them in both its
quick and its full form:

- part 1: verdict stamps say what the line says, at most 8 a video;
- part 3: a chapter shows at most one picture of a building or a landscape (pictures of the story, not of sites);
- part 4: no graphic kind more than 3 times (maps aside), and no graphic too sparse to fill a third of the frame;
- part 5.4: the host's lip sync needs Rhubarb on this computer;
- part 5.5: pauses of music alone last at most 1.5 s, after the 6 strongest lines only.

The other review fixes live where the work happens: clips that run past a cut (clips.check_one_shot), clips that
play twice (compile_topic.prepare_youtube_scenes), figures that count up (NumberReveal.countsUp), sounds picked from a
single word (sound.MYTH_ACCENTS) and subtitles across sentences (remotion_render.word_captions).
"""

import re

import topic_timing

THINK_MAX = 1.5  # seconds of music alone after a line (part 5.5)
THINK_COUNT = 6  # lines a video gives that pause
VERDICT_MAX = 8  # verdict stamps in one video (part 1)
GRAPHIC_REPEAT = 3  # times one kind of graphic may appear (part 4)
# Graphics, as the writer names them. Maps are left out of the repeat rule: a route is told on one map after another.
GRAPHICS = {"number", "timeline", "document", "compare", "process", "cutaway", "explain", "quote", "split", "wave",
            "before_after", "chart", "facts", "board", "person", "headline", "post", "wiki", "search", "title"}
# Words in a photo's caption, file or search that say it shows a place rather than a person or a thing of the story.
SITE = re.compile(r"\b(?:buildings?|offices?|headquarters|hq|house|mansion|street|road|village|town|city|skyline|"
                  r"landscapes?|hills?|fields?|beach(?:es)?|harbou?r|port|airport|airfield|runway|station|church|"
                  r"temple|palace|fort|court ?house|aerial|exterior|facade|façade|bridge|panorama|view of|"
                  r"countryside|coast(?:line)?|valley)\b", re.I)


def beats(topic):
    for chapter in topic.get("chapters", []):
        for beat in chapter.get("beats", []):
            yield chapter, beat


def stem(word):
    """A rough stem for matching a stamp's words with the line's ("Denied" with "deny", "refused" with "refuse")."""
    word = re.sub(r"[^\w]", "", word.casefold())
    for ending in ("ied", "ies", "ing", "ed", "es", "s", "y", "e"):
        if len(word) > len(ending) + 2 and word.endswith(ending):
            return word[:-len(ending)]
    return word


def verdict_checks(topic):
    """Part 1: at most VERDICT_MAX verdict stamps, and each one names something its line says. A verdict states what
    the source states, so a stamp none of whose words the narrator says is noted for the writer to look at."""
    problems, notes, count = [], [], 0
    for _, beat in beats(topic):
        line = {stem(word) for word in str(beat.get("say", "")).split()}
        for over in beat.get("over", []):
            if over.get("type") != "stamp" or over.get("style") != "verdict":
                continue
            count += 1
            words = [stem(word) for word in str(over.get("text", "")).split()]
            if words and not any(word in line for word in words):
                notes.append(f"stamp: {beat['id']} stamps {over.get('text')!r} but its line says none of those words; "
                             "a verdict states what the source states")
    if count > VERDICT_MAX:
        problems.append(f"stamp: the video has {count} verdict stamps; keep it to {VERDICT_MAX} so each one lands")
    return problems, notes


def is_site(show):
    """Whether a photo shows a building or a landscape, from its caption, file and search words."""
    if show.get("type") != "photo":
        return False
    words = " ".join(str(show.get(key) or "") for key in ("caption", "file", "wikipedia_file", "search", "keyword"))
    return bool(SITE.search(words.replace("_", " ")))


def picture_checks(topic):
    """Part 3: more than one building or landscape photo in a chapter is noted; tell the story with its people and
    its things instead."""
    notes = []
    for chapter in topic.get("chapters", []):
        sites = [beat["id"] for beat in chapter.get("beats", []) for show in topic_timing.show_list(beat)
                 if is_site(show)]
        if len(sites) > 1:
            notes.append(f"pictures: {chapter['id']} shows {len(sites)} buildings or landscapes ({', '.join(sites)}); "
                         "keep one and show the story's people and things in the others")
    return notes


def sparse(show):
    """Why a graphic would fill less than a third of the frame, or None."""
    kind = show.get("type")
    if kind == "compare" and len(show.get("rows") or []) < 2 and not all(
            (show.get(side) or {}).get("text") for side in ("left", "right")):
        return "a comparison with one fact"
    if kind == "board" and len(show.get("items") or []) < 2:
        return "a board with one item"
    if kind == "document" and len(show.get("lines") or []) < 2:
        return "a document with one line"
    if kind == "process" and len(show.get("steps") or []) < 3:
        return "a process with two steps"
    if kind == "timeline" and len(show.get("events") or []) < 3 and not any(
            event.get("photo") for event in show.get("events") or []):
        return "a timeline with two dates"
    return None


def graphic_checks(topic):
    """Part 4: one kind of graphic more than GRAPHIC_REPEAT times (maps aside), and graphics too sparse to fill a
    third of the frame."""
    notes, seen = [], {}
    for _, beat in beats(topic):
        for show in topic_timing.show_list(beat):
            kind = show.get("type")
            if kind in GRAPHICS:
                seen.setdefault(kind, []).append(beat["id"])
            if why := sparse(show):
                notes.append(f"graphics: {beat['id']} has {why}, which fills under a third of the frame; give it "
                             "more to show or use a photo")
    for kind, where in seen.items():
        if len(where) > GRAPHIC_REPEAT:
            notes.append(f"graphics: {len(where)} {kind} graphics ({', '.join(where)}); vary them, at most "
                         f"{GRAPHIC_REPEAT} of one kind")
    return notes


def pause_checks(topic):
    """Part 5.5: a `think` pause lasts at most THINK_MAX seconds, on THINK_COUNT lines at most."""
    notes = []
    thinking = [(beat["id"], beat["think"]) for _, beat in beats(topic) if beat.get("think")]
    for beat, seconds in thinking:
        if seconds > THINK_MAX + 1e-9:
            notes.append(f"pauses: {beat} pauses {seconds:g} s; music alone holds at most {THINK_MAX:g} s")
    if len(thinking) > THINK_COUNT:
        notes.append(f"pauses: {len(thinking)} lines pause to think; keep the pause for the {THINK_COUNT} strongest")
    return notes


def lip_sync_checks(topic, finder=None):
    """Part 5.4: a topic with the host on screen needs Rhubarb, or the host's mouth only opens with the voice's
    loudness instead of shaping the words."""
    if not any(show.get("type") == "host" for _, beat in beats(topic) for show in topic_timing.show_list(beat)):
        return []
    if finder is None:
        import lipsync

        finder = lipsync.find_rhubarb
    if finder():
        return []
    return ["lip sync: Rhubarb is not installed on this computer, so the host's mouth will not shape the words; put "
            "it in tools/rhubarb/ or set RHUBARB_PATH before the render"]


def topic_checks(topic, *, rhubarb=None):
    """(problems, notes) for the version 4 rules above. Documentary rules apply to documentaries only."""
    problems, notes = verdict_checks(topic)
    notes += lip_sync_checks(topic, rhubarb)
    if topic_timing.is_documentary(topic):
        notes += picture_checks(topic) + graphic_checks(topic) + pause_checks(topic)
    return problems, notes
