"""Shot timing and graphics read from a topic file alone, with no media (docs/plan-topic-json-fewer-rounds.md).

`check --quick` and the full `check` both print a per-beat timing table from this, so a writer sees which shot is long
without decoding a message:

    the-price         host 2.6 | clip 3.1 @190 | clip 2.9* @India

Each shot's seconds are the compiler's estimate (compile_topic.speech_seconds, cut by shot_pacing.place_cues). A `*`
marks a shot outside 1.8 s to its limit: footage and photos 4.5 s, graphics (maps, timelines, compares, processes,
charts) 7 s, a full-frame number 5.5 s, the host 8 s.

It also holds the topic-level rules the quality gate cannot see on its own (plan fix 7): a documentary shows at least
MIN_GRAPHICS graphics and every body chapter at least one, and lines that name places, years or numbers set against
each other get a note naming the graphic that explains them.
"""
from functools import lru_cache
import re

import shot_pacing
import soundbites
from shot_pacing import GRAPHIC_SHOWS, MIN_SHOT, CueError, shot_limit

MIN_GRAPHICS = 3
HOST_SHARE_TARGET = 0.25  # plan wave 3 A1: the host's share of the running time
HOST_SHARE_MAX = 0.30     # ... a problem past this
ALTERNATION_RUN = 2       # evidence runs this short between host shots ...
ALTERNATION_TURNS = 3     # ... this many times in a row read as strict alternation (A2)
GRAPHIC_EVERY = 5         # a graphic in at least every this many shots of a body chapter (D1)
PLACE_POPULATION = 100_000  # smaller towns share names with common words
BODY_ROLES = ("chapter", "legacy")
BEAT_MIN = 3.0            # quality_gate.BEAT_MIN
BEAT_MIX = 6.0            # quality_gate.DOCUMENTARY_BEAT_MIX
REPEAT_MAX = 2            # quality_gate.REPEAT_MAX
# Pictures whose long hold the gate allows while a highlight or quote is still being revealed (quality_gate.timed_reveal).
REVEALS = ("page", "quote", "document")
NAMES = {"timeline": "timeline", "before_after": "before/after", "title": "title", "real_page": "real page"}
YEAR = re.compile(r"\b(1[0-9]\d\d|20\d\d)\b")
FIGURE = re.compile(r"(?<![\w.])(?:[$₹£€])?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:\s?(?:%|percent|million|billion|crore|lakh)\b)?",
                    re.I)
MONTHS = (r"(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|"
          r"Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)")
DAY_OF_MONTH = re.compile(rf"\b\d{{1,2}}(?:st|nd|rd|th)?\s+(?:of\s+)?{MONTHS}\b|\b{MONTHS}\s+\d{{1,2}}\b")
PROCESS_WORDS = re.compile(r"\b(minutes? later|hours? later|days? later|too late|because|which meant|so that|led to|"
                           r"in time|before (?:they|he|she|it)|until)\b", re.I)


def show_list(beat):
    return beat.get("shows") or ([beat["show"]] if beat.get("show") else [])


def is_documentary(topic):
    """compile_topic.compile_topic's test: no myth tradition, and at least one documentary picture."""
    from quality_gate import DOCUMENTARY_PICTURES

    return not topic.get("tradition") and any(
        show.get("type") in (*DOCUMENTARY_PICTURES, "timeline")
        for chapter in topic.get("chapters", []) for beat in chapter.get("beats", []) for show in show_list(beat))


def beat_holds(chapter):
    """{beat id: seconds of silence after its line}, as compile_topic sets them."""
    from compile_topic import CHAPTER_END_HOLD, DEFAULT_HOLD, LEGACY_END_HOLD

    beats = chapter.get("beats", [])
    holds = {}
    for index, beat in enumerate(beats):
        last = index == len(beats) - 1
        default = LEGACY_END_HOLD if last and chapter.get("role") == "legacy" else CHAPTER_END_HOLD if last else DEFAULT_HOLD
        holds[beat.get("id")] = beat.get("hold", default)
    return holds


def beat_shots(beat, length, documentary):
    """([(kind, seconds, cue word or "")], problems, notes) for one beat's pictures."""
    from compile_topic import NUMBER_SCENE

    shows = show_list(beat)
    if beat.get("shows"):
        try:
            parts, cues, notes = shot_pacing.place_cues(beat, length, documentary=documentary)
        except CueError as error:
            return written_shots(beat, length), [str(error)], []
        return [(shot_pacing.show_kind(show), graphic_seconds(show, text, seconds), cue)
                for show, (text, seconds), cue in zip(shows, parts, ["", *cues])], [], notes
    kind = shot_pacing.show_kind(shows[0]) if shows else ""
    if kind == "soundbite":
        return [(kind, shows[0].get("duration"), "")], [], []
    seconds = max(length, NUMBER_SCENE) if kind == "number" else graphic_seconds(shows[0], beat["say"], length)
    return [(kind, seconds, "")], [], []


def graphic_seconds(show, text, seconds):
    """A shot's seconds, raised to the time a timeline needs to bring in every event and let the last one read
    (compile_topic.chronology_seconds), which the compiler holds the shot for."""
    if shot_pacing.show_kind(show) == "real_page":
        return round(max(seconds, shot_pacing.REAL_PAGE_MIN), 2)  # the compiler holds a real page for its read
    if show.get("type") != "timeline" or not show.get("events"):
        return seconds
    from compile_topic import chronology_seconds, event_starts

    starts = event_starts(text, show["events"])
    events = [{"start": start} for start in starts]
    return round(max(seconds, chronology_seconds({"events": events, "focus": show.get("focus", len(events) - 1)})), 2)


def written_shots(beat, length):
    """Rows for a beat whose cues could not be placed: the shots as its written at_words cut them, so the table still
    shows which one is long, or no seconds where a cue is missing."""
    from compile_topic import token

    shows = show_list(beat)
    spoken = shot_pacing.word_starts({"narration": beat["say"]})
    keys = [token(word) for _, word in spoken]
    starts = [0]
    for show in shows[1:]:
        cue = token(show.get("at_word") or "")
        found = next((index for index in range(starts[-1] + 1, len(keys)) if keys[index] == cue), None) if cue else None
        if found is None:
            return [(shot_pacing.show_kind(show), None, "") for show in shows]
        starts.append(found)
    cuts = [spoken[index][0] for index in starts] + [length]
    return [(shot_pacing.show_kind(show), round(cuts[index + 1] - cuts[index], 2),
             show.get("at_word", "") if index else "") for index, show in enumerate(shows)]


def limit_problem(beat, kind, seconds, documentary, *, index=None):
    """(problem, note) for a picture that holds past its limit; index is its place in `shows` (None for one picture)."""
    from quality_gate import PICTURE_MAX

    limit = shot_limit(kind, documentary)
    if seconds is None or seconds <= limit + 0.005 or kind == "soundbite":
        return None, None
    beat_id = beat["id"]
    where = f"beat {beat_id}" if index is None else f"beat {beat_id} show {index + 1}"
    if kind == "photo" and seconds > PICTURE_MAX:
        return None, (f"{where}: the photo holds {seconds:.1f} s; check adds a second photo from the beat's "
                      "`pictures` queries when it finds one, or add a show to cut to")
    if kind in REVEALS:
        return None, (f"{where}: the {kind} holds {seconds:.1f} s; it passes only while its highlight or quote is "
                      f"still appearing after {limit:g} s, otherwise add a show to cut to")
    if index is not None:
        return (f"{where}: the {picture_name(kind)} holds {seconds:.1f} s; it holds at most {limit:g} s, so add a "
                "show to the beat or move a cut"), None
    fewest, most = shot_pacing.shot_range(seconds, [limit], documentary)
    return (f"beat {beat_id}: {seconds:.1f} s of speech needs {shot_pacing.shot_count(fewest, most)}; it has 1 (a {picture_name(kind)} holds at most "
            f"{limit:g} s), so give it shows"), None


def picture_name(kind):
    return NAMES.get(kind, kind)


def timing_report(topic):
    """(problems, notes, table lines) for every narrated beat's shots, estimated from the words alone."""
    documentary = is_documentary(topic)
    problems, notes, table = [], [], []
    width = max((len(str(beat.get("id", ""))) for chapter in topic.get("chapters", [])
                 for beat in chapter.get("beats", [])), default=8)
    for chapter in topic.get("chapters", []):
        if chapter.get("role") == "end":
            continue
        holds = beat_holds(chapter)
        run = []
        for beat in chapter.get("beats", []):
            if not show_list(beat) or not isinstance(beat.get("say"), str):
                continue
            from compile_topic import speech_seconds

            length = speech_seconds(beat["say"]) + holds.get(beat.get("id"), 0.4)
            rows, found, said = beat_shots(beat, length, documentary)
            problems += found
            notes += said
            kinds = [kind for kind, _, _ in rows]
            soundbite = all(kind == "soundbite" for kind in kinds)
            cells = []
            for kind, seconds, cue in rows:
                limit = shot_limit(kind, documentary) if kind != "soundbite" else float("inf")
                outside = seconds is not None and documentary and (seconds < MIN_SHOT - 0.005 or seconds > limit + 0.005)
                time = "?" if seconds is None else f"{seconds:.1f}"
                cells.append(f"{picture_name(kind)} {time}{'*' if outside else ''}" + (f" @{cue}" if cue else ""))
            table.append(f"{beat['id']:<{width}}  " + " | ".join(cells))
            if documentary and not found:
                for index, (kind, seconds, _) in enumerate(rows):
                    problem, note = limit_problem(beat, kind, seconds, documentary,
                                                  index=None if len(rows) == 1 else index)
                    problems += [problem] if problem else []
                    notes += [note] if note else []
            if soundbite:
                run = []
                continue
            if length < BEAT_MIN - 0.005:
                problems.append(f"beat {beat['id']} lasts {length:.1f} s; a beat lasts at least {BEAT_MIN:g} s, so give "
                                "it more to say or join it to the beat beside it")
            # A real page is one 6 to 8 s shot by design (docs/plan-purulia-version-3.md part 2).
            alone = kinds == ["real_page"] and length <= shot_pacing.REAL_PAGE_MAX + 0.005
            if documentary and length > BEAT_MIX + 0.005 and len(set(kinds)) < 2 and not alone:
                problems.append(f"beat {beat['id']} lasts {length:.1f} s; a documentary beat over {BEAT_MIX:g} s needs "
                                "at least two shot types, so add a show of another type")
            # The same picture three times running (quality_gate REPEAT_MAX); the host's framing varies by itself.
            for kind in kinds:
                if run and run[-1][0] != kind:
                    run = []
                run.append((kind, beat["id"]))
                if kind != "host" and len(run) == REPEAT_MAX + 1:
                    ids = ", ".join(dict.fromkeys(beat_id for _, beat_id in run))
                    problems.append(f"{REPEAT_MAX + 1} {picture_name(kind)}s in a row (beats {ids}); the same picture "
                                    f"shows at most {REPEAT_MAX} times running, so put another show between them")
    return problems, notes, table


def is_graphic(show):
    """An explainer graphic for the mix: a map, timeline, compare, process or chart, or a silhouette name card (a
    person show with no drawn cast member, plan part 8)."""
    kind = show.get("type")
    return kind in GRAPHIC_SHOWS or (kind == "person" and not show.get("cast"))


def graphics_problems(topic):
    """(problems, notes): enough explainer graphics, one in every body chapter, and notes on the lines that call for
    one (plan fix 7), with the host share, alternation and graphic density rules (mix_problems). Only full documentary
    episodes (a cold open and an end); previews and samples are left alone."""
    roles = {chapter.get("role") for chapter in topic.get("chapters", [])}
    if not is_documentary(topic) or not {"cold_open", "end"} <= roles:
        return [], []
    problems, notes, total = [], [], 0
    for chapter in topic.get("chapters", []):
        count = 0
        for beat in chapter.get("beats", []):
            found = sum(is_graphic(show) for show in show_list(beat))
            graphic = found > 0
            count += found
            if not graphic and chapter.get("role") != "end" and isinstance(beat.get("say"), str):
                notes += trigger_notes(beat)
        total += count
        if chapter.get("role") in BODY_ROLES and not count:
            title = chapter.get("title") or chapter.get("id")
            problems.append(f'chapter "{title}" has no graphic; give each chapter at least one map, timeline, compare, '
                            "chart, process or silhouette name card")
    if total < MIN_GRAPHICS:
        problems.append(f"the video has {total} graphic{'s' if total != 1 else ''}; a documentary shows at least "
                        f"{MIN_GRAPHICS} (maps, timelines, compares, charts or processes) to explain the story")
    mixed, mix_notes = mix_problems(topic)
    return problems + mixed, notes + mix_notes + second_picture_notes(topic) + chapter_aid_notes(topic)


def chapter_aid_notes(topic):
    """Notes for body chapters (plan wave 3 D2 and D5): one with no marked photo or clip (a circle, arrow or name tag
    on a group photo or document), and one whose lines name two or more places with no map."""
    notes = []
    for chapter in topic.get("chapters", []):
        if chapter.get("role") not in BODY_ROLES:
            continue
        title = chapter.get("title") or chapter.get("id")
        shows = [show for beat in chapter.get("beats", []) for show in show_list(beat)]
        if shows and not any(show.get("marks") for show in shows):
            notes.append(f'chapter "{title}" has no marked photo; circle a face, point an arrow or tag a name on one '
                         "group photo or document (`marks`)")
        places = []
        for beat in chapter.get("beats", []):
            if isinstance(beat.get("say"), str):
                places += [place for place in places_named(beat["say"]) if place not in places]
        if len(places) >= 2 and not any(show.get("type") == "map" for show in shows):
            notes.append(f'chapter "{title}" names {", ".join(places[:3])} and has no map; a map shows where it happens')
    return notes


def topic_shots(topic):
    """[(chapter, beat, show, kind, seconds)] for every picture of a topic in order, with the seconds the timing table
    estimates (None where a cue cannot be placed). The end chapter's card has no shots."""
    from compile_topic import speech_seconds

    documentary = is_documentary(topic)
    out = []
    for chapter in topic.get("chapters", []):
        if chapter.get("role") == "end":
            continue
        holds = beat_holds(chapter)
        for beat in chapter.get("beats", []):
            shows = show_list(beat)
            if not shows or not isinstance(beat.get("say"), str):
                continue
            length = speech_seconds(beat["say"]) + holds.get(beat.get("id"), 0.4)
            rows, _, _ = beat_shots(beat, length, documentary)
            for show, (kind, seconds, _) in zip(shows, rows):
                out.append((chapter, beat, show, kind, seconds))
    return out


SECOND_PICTURE_AFTER = 4.0  # plan wave 3 B4: a line longer than this gets a second picture
SHOT_AIM = (1.9, 2.4)       # the planner's aim for a documentary shot, in seconds


def second_picture_notes(topic):
    """Notes for documentary lines that hold one photo or clip longer than SECOND_PICTURE_AFTER and give the compiler
    nothing to cut to (plan wave 3 B4: 2 to 3 pictures a line)."""
    if not is_documentary(topic):
        return []
    notes, counts = [], {}
    shots = topic_shots(topic)
    for _, beat, _, _, _ in shots:
        counts[beat["id"]] = counts.get(beat["id"], 0) + 1
    for _, beat, show, kind, seconds in shots:
        if (counts[beat["id"]] == 1 and kind in ("photo", "clip") and seconds and seconds > SECOND_PICTURE_AFTER
                and not beat.get("pictures") and not show.get("marks")):
            notes.append(f"beat {beat['id']}: one {kind} holds {seconds:.1f} s; give the line a second picture (another "
                         "clip, a mark on the photo, a keyword or `pictures` queries) so shots land near "
                         f"{SHOT_AIM[0]:g}-{SHOT_AIM[1]:g} s")
    return notes


def is_visual_aid(show, beat=None, first=False):
    """A shot that explains rather than just shows (plan wave 3 D1): a graphic, a page or document, a number, an
    annotated photo or clip (marks), or the first shot of a beat that lays a number or name card over its picture."""
    if is_graphic(show) or show.get("type") in ("page", "document", "number", "quote", "chronology"):
        return True
    if show.get("marks"):
        return True
    return bool(first and beat and any((over or {}).get("type") in ("number", "person") for over in beat.get("over", [])))


def mix_problems(topic):
    """(problems, notes) for a full documentary's mix of pictures (plan wave 3, A1, A2 and D1):

    - the host holds at most HOST_SHARE_MAX of the running time (the target is HOST_SHARE_TARGET);
    - no strict alternation: three host returns in a row each after only one or two shots of evidence;
    - a graphic, page, number or annotated photo at least once in every GRAPHIC_EVERY shots of a body chapter."""
    roles = {chapter.get("role") for chapter in topic.get("chapters", [])}
    if not is_documentary(topic) or not {"cold_open", "end"} <= roles:
        return [], []
    problems, notes = [], []
    shots = [shot for shot in topic_shots(topic) if shot[3] != "soundbite"]
    timed = [(kind, seconds) for _, _, _, kind, seconds in shots if seconds is not None]
    total = sum(seconds for _, seconds in timed)
    hosted = sum(seconds for kind, seconds in timed if kind == "host")
    if total and hosted / total > HOST_SHARE_MAX + 0.005:
        problems.append(f"the host is on screen {hosted:.0f} s of {total:.0f} s ({100 * hosted / total:.0f}%); keep her at "
                        f"or under {100 * HOST_SHARE_MAX:.0f}% (about {100 * HOST_SHARE_TARGET:.0f}% works best): give "
                        "plain fact lines a clip, photo or graphic and keep her for the hook, chapter turns, cliffhangers "
                        "and the ending")
    elif total and hosted / total > HOST_SHARE_TARGET + 0.05:
        notes.append(f"the host is on screen {100 * hosted / total:.0f}% of the time; about "
                     f"{100 * HOST_SHARE_TARGET:.0f}% works best")
    # Strict alternation: host, one or two evidence shots, host, again and again.
    run, short_returns = 0, []
    seen_host = False
    for _, beat, _, kind, _ in shots:
        if kind == "host":
            if seen_host and 0 < run <= ALTERNATION_RUN:
                short_returns.append(beat["id"])
                if len(short_returns) == ALTERNATION_TURNS:
                    problems.append(f"the cuts go host, evidence, host {ALTERNATION_TURNS} times in a row (returns at "
                                    f"beats {', '.join(dict.fromkeys(short_returns))}); let 3 to 6 shots of evidence "
                                    "run between host shots")
                    short_returns = []
            elif seen_host:
                short_returns = []
            seen_host, run = True, 0
        else:
            run += 1
    # Graphic density inside each body chapter.
    for chapter in topic.get("chapters", []):
        if chapter.get("role") not in BODY_ROLES:
            continue
        run, start, first_beat = 0, None, None
        for owner, beat, show, kind, _ in shots:
            if owner is not chapter:
                continue
            first = show is show_list(beat)[0]
            if is_visual_aid(show, beat, first):
                run = 0
                continue
            if run == 0:
                start = beat["id"]
            run += 1
            if run == GRAPHIC_EVERY + 1:
                title = chapter.get("title") or chapter.get("id")
                problems.append(f'chapter "{title}" runs {run} shots without a graphic from beat {start}; put a map, '
                                f"page, number, compare, timeline or marked photo in at least every {GRAPHIC_EVERY} shots")
    return problems, notes


@lru_cache(maxsize=1)
def place_names():
    """Casefolded names of countries and of cities over PLACE_POPULATION people, from the map gazetteer."""
    try:
        import maps

        names = {maps.key(name) for record in maps.countries() for name in record["names"]}
        names |= {maps.key(place["name"]) for place in maps.places() if (place.get("pop") or 0) >= PLACE_POPULATION}
    except (ImportError, OSError, KeyError, ValueError):
        return frozenset()
    return frozenset(names)


def places_named(say):
    """Places the line names, in order."""
    known = place_names()
    found = []
    for match in re.finditer(r"\b[A-Z][a-z]+(?:\s[A-Z][a-z]+)?\b", say):
        for name in (match.group(0), match.group(0).split()[0]):
            if name.casefold() in known and name not in found:
                found.append(name)
                break
    return found


def trigger_notes(beat):
    """Notes for a line without a graphic that names what a graphic explains best."""
    say = beat["say"]
    beat_id = beat["id"]
    years = list(dict.fromkeys(YEAR.findall(say)))
    if len(years) >= 2:
        return [f"beat {beat_id} names {', '.join(years)}: a timeline shows them in order"]
    places = places_named(say)
    if len(places) >= 2:
        return [f"beat {beat_id} names {' and '.join(places[:3])}: a route map shows the way between them"]
    # Days of the month and years are dates, not figures to set side by side.
    figures = [figure for figure in FIGURE.findall(DAY_OF_MONTH.sub(" ", say)) if not YEAR.fullmatch(figure.strip())]
    if len(figures) >= 2:
        return [f"beat {beat_id} sets {figures[0].strip()} against {figures[1].strip()}: a compare or chart shows the gap"]
    if PROCESS_WORDS.search(say):
        return [f"beat {beat_id} tells a cause and effect or steps against the clock: a process shows them"]
    return []
