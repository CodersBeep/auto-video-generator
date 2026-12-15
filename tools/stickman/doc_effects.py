"""The compiler's side of docs/plan-effects-and-script.md: what the new effects need that is not a picture lookup.

Host backdrops pick their tone, page marks and swapping insets are timed on the line, a full-frame number borrows
the last photo or clip of its chapter, and the script checks of part 2 read the narration. Pictures are resolved by
compile_topic (it owns the photo finder); this module only shapes the records.
"""
import re

# Seconds a page's extra mark takes to draw, and the gap between marks left to the compiler.
MARK_IN = 0.6
MARK_GAP = 1.0
PAGE_MARK_DEFAULTS = {"colour": "red", "kind": "underline"}
# Keys of a staged photo record (schema.ts photoFields): a borrowed photo carries only these.
PHOTO_KEYS = ("title", "author", "licence", "licence_url", "file_url", "source", "src", "courtesy")
# Keys of a clip that belong to the scene it played in rather than to the clip.
CLIP_SCENE_KEYS = ("marks", "group_label", "keyword", "caption", "cover", "text_ok", "soundbite", "atmosphere")


def backdrop_spec(show, chapter):
    """The backdrop a host shot asks for: its own, else its chapter's; None for the studio."""
    spec = show.get("backdrop", chapter.get("backdrop"))
    if not spec or spec == "studio":
        return None
    return spec


def backdrop_tone(spec, role):
    """past (grey) unless written, except in the legacy chapter, which is today (colour)."""
    return spec.get("tone") or ("today" if role == "legacy" else "past")


# docs/plan-effects-and-script.md, "Flags and borders": the map shapes are de facto borders, which differ from India's
# official map, so these countries take the gold glow and no flag until the owner decides how India is drawn.
NO_FLAG = {"india", "pakistan", "china", "people's republic of china"}
FLAG_LICENCE = re.compile(r"^\s*(?:public domain|pd\b|cc0\b)", re.I)


def check_flag_region(beat_id, name):
    if name.strip().casefold() in NO_FLAG:
        raise ValueError(f"beat {beat_id}: no flag on {name}: the map's borders differ from India's official map, and "
                         "the owner has not decided how to draw them; leave flag out and the country glows gold")


def check_flag_licence(beat_id, flag):
    if not FLAG_LICENCE.match(flag.get("licence", "")):
        raise ValueError(f"beat {beat_id}: the flag {flag.get('title')} is {flag.get('licence') or 'unlicensed'}; use a "
                         "public domain or CC0 flag file")


def photo_record(photo):
    """A staged photo record with only its source and credit, for a picture borrowed from another shot."""
    return {key: photo[key] for key in PHOTO_KEYS if key in photo}


def time_page_extras(page, show, beat_say, word_time, sweep_seconds, notes, where):
    """Times a page's swapping insets (`photos`, already resolved) and extra marks on the line.

    A swapping picture comes in on its at_word (the first from the start); a mark on its at_word, else one after
    another once the highlight has swept. A mark whose phrase the shortened excerpt left out is dropped and noted."""
    for index, photo in enumerate(page.get("photos") or []):
        at = word_time(beat_say, photo["at_word"]) if photo.get("at_word") else None
        if at is None:
            at = 0.0 if index == 0 else page["photos"][index - 1]["start"] + MARK_GAP * 2
        else:
            at = max(0.0, at - 0.1)
        photo["start"] = round(at, 2)
    text = "".join(page["lines"])
    marks, after = [], page["start"] + sweep_seconds(page) + 0.3
    captured = {mark["text"] for mark in (page.get("real") or {}).get("marks") or []}  # anywhere on the real page
    for mark in show.get("marks") or []:
        if mark["text"] not in text and mark["text"] not in captured:
            notes.append(f"{where}: the mark on {mark['text']!r} falls outside the excerpt shown on the page, so it is "
                         "left out; mark a phrase near the highlight")
            continue
        out = {**PAGE_MARK_DEFAULTS, **{key: mark[key] for key in ("text", "colour", "kind", "at_word") if key in mark}}
        at = word_time(beat_say, mark["at_word"]) if mark.get("at_word") else None
        out["start"] = round(max(0.0, at - 0.1), 2) if at is not None else round(after, 2)
        after = out["start"] + MARK_GAP
        marks.append(out)
    if marks:
        page["marks"] = marks


def page_extras_seconds(page):
    """When the page's last extra mark has drawn and been read (0 with none)."""
    from explainer_cards import READ_HOLD

    return max((mark["start"] + MARK_IN + READ_HOLD for mark in page.get("marks") or []), default=0.0)


def borrowed_backdrop(scenes, index):
    """{"photo"} or {"clip"} for the number at scenes[index]: the last photo, or freely licensed clip, before it in its
    chapter."""
    for scene in reversed(scenes[:index]):
        if (scene.get("card") or {}).get("chapter"):
            return None
        if photo := scene.get("photo"):
            return {"photo": photo_record(photo)}
        clip = scene.get("clip")
        # A courtesy clip is never played again here: its seconds count toward the 20 a YouTube video may lend.
        if clip and not clip.get("soundbite") and clip.get("licence") != "courtesy":
            return {"clip": {key: value for key, value in clip.items() if key not in CLIP_SCENE_KEYS}}
    return None


def number_backdrops(scenes, shows):
    """docs/plan-effects-and-script.md step 2: a full-frame number over a dimmed photo or clip instead of plain navy.
    A number the topic gave no `behind` borrows its chapter's last photo or clip; `behind: false` keeps the card."""
    for index, scene in enumerate(scenes):
        number = scene.get("number")
        if not number or number.get("layout") != "full" or number.get("behind"):
            continue
        if shows.get(scene["id"], {}).get("behind") is False:
            continue
        if behind := borrowed_backdrop(scenes, index):
            number["behind"] = behind


# --- Part 2: script checks -------------------------------------------------------------------------------------------

MONTHS = r"(?:january|february|march|april|may|june|july|august|september|october|november|december)"
DATE_OPENING = re.compile(rf"^\W*(?:(?:on|in|by)\s+)?(?:(?:\d{{1,2}}(?:st|nd|rd|th)?\s+)?{MONTHS}\b|1[0-9]{{3}}\b|20\d\d\b)",
                          re.I)
TURN_WORDS = re.compile(r"\b(?:but|so|because|yet|until|unless|however)\b", re.I)
FIGURE = re.compile(r"(?<![\w.])(?:[$£€₹]\s?)?\d[\d,]*(?:\.\d+)?(?:\s?(?:%|per cent|percent|million|billion|crore|"
                    r"lakh|thousand))?(?!\w)", re.I)
YEAR = re.compile(r"^(?:1[0-9]{3}|20\d\d)s?$")
TURN_RUN = 3            # beats in a row with no "but", "so" or "because" before a note
FIGURES_PER_LINE = 2    # a sentence with more figures than this is noted


def figures(sentence):
    """The figures a sentence reads out, years left aside (a date is not a number to take in)."""
    found = []
    for match in FIGURE.finditer(sentence):
        text = match.group(0).strip()
        if not YEAR.match(text.replace(",", "")):
            found.append(text)
    return found


def script_checks(topic, sentences):
    """Notes for the script rules of docs/plan-effects-and-script.md part 2: the video opens on a date, the hook has
    no question, three beats in a row turn on nothing ("and then"), or one sentence carries more than two figures."""
    notes = []
    beats = [(chapter, beat) for chapter in topic["chapters"] if chapter["role"] != "end"
             for beat in chapter.get("beats", []) if beat.get("say", "").strip()]
    if not beats:
        return notes
    first = beats[0][1]
    if DATE_OPENING.match(first["say"]):
        notes.append(f"script: {first['id']} opens on a date; open on a contrast or a small human detail and give the "
                     "date after it")
    hook = [beat for chapter, beat in beats if chapter["role"] in ("cold_open", "question")]
    if hook and not any("?" in beat["say"] for beat in hook):
        notes.append("script: the hook asks no question; end the cold open or the question on the one the video "
                     "answers")
    run = []
    for _, beat in beats:
        if TURN_WORDS.search(beat["say"]):
            run = []
            continue
        run.append(beat["id"])
        if len(run) == TURN_RUN:
            notes.append(f"script: {', '.join(run)} go three beats with no \"but\", \"so\" or \"because\"; make one "
                         "answer open the next question")
    for _, beat in beats:
        for sentence in sentences(beat["say"]):
            found = figures(sentence)
            if len(found) > FIGURES_PER_LINE:
                notes.append(f"script: {beat['id']} puts {len(found)} figures in one line ({', '.join(found)}); keep "
                             "one idea a line and compare the big number to something")
    return notes


# --- The one-page outline --------------------------------------------------------------------------------------------

OUTLINE_FIELDS = (("person", "Person"), ("want", "Wants"), ("obstacle", "In the way"), ("question", "Open question"))


def outline(topic):
    """(markdown, missing): the one-page outline shown to the owner before the footage search. For each chapter the
    person we follow, what they want, what stands in the way and the open question; `missing` lists the chapters
    that have no outline yet."""
    lines = [f"# {topic['meta']['title']}: outline", ""]
    missing = []
    for chapter in topic["chapters"]:
        if chapter["role"] == "end":
            continue
        lines += [f"## {chapter.get('title') or chapter['role'].replace('_', ' ').capitalize()}", ""]
        written = chapter.get("outline")
        if not written:
            lines += ["No outline yet.", ""]
            missing.append(chapter["id"])
            continue
        lines += [f"- **{label}:** {written[key]}" for key, label in OUTLINE_FIELDS]
        lines.append("")
    if missing:
        lines.append(f"Chapters with no outline: {', '.join(missing)}.")
    return "\n".join(lines).rstrip() + "\n", missing
