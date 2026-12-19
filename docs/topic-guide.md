# How to write a documentary topic JSON

Dec 14, 2026 · copy of the Claude Doc https://claude.ai/artifact/NPvpCM8tpr9F2u2XJ9Bvfw (the doc is the master; update both). This copy has the fewer-rounds changes (docs/plan-topic-json-fewer-rounds.md) and the wave 3 changes (docs/plan-video-quality-wave3.md, section "Wave 3 additions"); the Claude Doc has neither yet.

## Agent brief: read this first

You are writing one documentary topic file for the History Stories channel. The job is done only when `python3 tools/stickman/compile_topic.py check <topic.json>` prints `"problems": []`. Notes may remain. The code enforces the rules; this doc tells you how to pass them on the first or second try.

**What the owner has asked for (follow before anything else)**

- **Evidence tells the story; clips only support it.** Explain each point with an article page or headline, a court or official document, a number, a map or a comparison. About 10–14 clips in a 4-minute video is plenty.
- **Sentences must flow.** Join short facts with "and", "but" and "because". No strings of fragments such as "Not by phone. By registered post." Pauses after sentences sounded unnatural; the render now keeps at most 0.34 s after a sentence and 0.18 s at a comma (`NARRATION_SENTENCE_LIMIT`, `NARRATION_COMMA_LIMIT`).
- **Talk to the viewer** like an adult: conversational, never a children's story.
- **Give every document time.** Highlight a short phrase that fits on one line: the page then needs about 3 s. A two-line highlight needs about 4.2 s.
- **Open every photo at full size** before using it, and attribute every contested claim with its denial.
- **Show the real document, never a typed copy** (version 3, 2026-12-15). Court judgments, articles and statements appear as the real page, captured with `capture_page.py`, and stay on screen 6 to 8 s (see "Real pages").
- **Photos and animation, not only footage.** Use 12 to 14 real photos of 2.5 to 4 s each, at most half of them in the photo frame, and never more than two clips in a row. Where something needs explaining, use an `explain` animation, not only a map.

**Common first-run failures** (each cost a round on IC-814; avoid them before the first run)

- **Cues by hand.** Leave `at_word` out of `shows`: `check` places every cut itself, each shot between 1.8 s and its limit, on a word that does not split a phrase, and it keeps a date chip's 7 words. Write `at_word` only to pin a cut to one word. If a beat has too many or too few shows, the problem says how many it needs ("9.8 s of speech needs 3 to 5 shots; it has 2").
- **Limits per shot.** Footage and photos hold at most 4.5 s, articles and documents (`page`, `headline`, `document`, `quote`, `wiki`) 5.5 s, a real page 6 to 8 s, an `explain` animation 10 s, graphics (map, timeline, compare, process, chart) 7 s, a full-frame `number` 5.5 s, the host 8 s. A beat over 6 s needs two shot types.
- **Format.** At most 3 sentences and 60 words a beat. Captions at most 8 words and 48 characters. A one-picture beat may use `show` or a one-item `shows`.
- **Facts wording.** Number words count as figures: "two days", "three wars". "One" as an article ("one plane", "one of them") and ordinals ("the first demand", "the fifth man") don't count, unless a unit follows ("one hour", "first 3 days"). Captions and labels are checked too.
- **Licences.** GFDL-only photos are refused (the GFDL wants its whole text beside the picture); many aviation and news photos on Commons are GFDL. Use AP footage or a CC BY or CC BY-SA photo instead.
- **Footage budget.** One YouTube video gives at most 20 s an episode, and one clip at most 6 s. When you use a video twice, start the second use about 9 s after the first. A written `start` too near a video's end moves back so the clip ends with the video (`check` notes it).
- **Graphics.** A full episode needs at least 3 and one in every body chapter, or `check` fails (the render queue only notes it, so older episodes still render). Plan them before footage (Workflow step 3).
- **Run `check --quick` first.** It lists every schema, facts, timing and graphics problem at once in a few seconds, with a table of each beat's shots. The full `check` then adds the media (licences, clip lengths, dark stretches) once at the end.

**Workflow**

1. **Research.** Open the source pages you take facts from; a search snippet is not a source. Write the `facts` ledger first. Every date, number and name in the narration must match a ledger entry.
2. **Outline** with the episode shape below. Give each chapter an `outline` (who we follow, what they want, what stands in the way, the open question), run `python3 tools/stickman/compile_topic.py outline <topic.json> --out outline.md`, and show that page to the owner **before** any footage is searched. Then write `say` lines before choosing pictures.
3. **Plan the graphics.** List each chapter's maps, timelines, compares, charts and processes before you look for footage, using the trigger lines below ("Graphics first"). Search footage only for what is left.
4. **Find footage.** List candidates with `yt-dlp "ytsearch10:<query>" --print "%(id)s | %(title)s | %(channel)s | %(duration)s"`. Prefer archive channels: Prasar Bharati Archives, AP Archive, British Pathé, Reuters, ITN. Save the list to `storage/episodes/<id>/footage-candidates.md`. A fixed `youtube` id **must** have a `start`; get one from the code's own clean-shot finder, run from `tools/stickman`: `python3 -c "import clips; c=clips.youtube_candidate(clips.youtube_metadata(clips.youtube_url('ID'))); print(clips.auto_start(c, 3.5))"`. When you use one video twice, start the second use about 9 s later. Use `youtube_search` (no `start`) only for generic footage, and never for a key moment: searches often find nothing, or the wrong thing.
5. **Check every soundbite by ear, in text.** Download the speech audio (`yt-dlp -f bestaudio -x --audio-format wav`), transcribe it with faster-whisper (`storage/cache/align-venv/bin/python`, model `small`, `word_timestamps=True`), and set `start` from the word times. Confirm the speaker and date from the video's own title card or transcript, not from its YouTube title alone. Write the `subtitles` yourself.
6. **Write the beats** with the beat rules below. List the pictures in `shows` and leave `at_word` out; the cuts are placed for you.
7. **Look at the footage.** For every fixed clip, grab one frame 1.5 s after its `start` (`yt-dlp --download-sections "*START-END"`, then `ffmpeg -ss 1.5 -frames:v 1`), put the frames on one contact sheet and look at it. Automatic starts often land on a title card, a burnt-in subtitle, the wrong person or the wrong side's spokesman, or something graphic. For a bad one, download the video at 240p, sample a frame every 10–40 s onto a sheet, and pick the moment yourself. Never show dead bodies.
8. **Run `check --quick`, fix every problem, run it again.** It takes seconds and lists every problem it can find without media, together. Its `timing` table shows each beat's shots with estimated seconds, `*` on any outside 1.8 s to its limit, and `@word` where each cut lands: `the-price  host 3.6 | clip 3.3 @190 | clip 2.4 @India`. When it is clean, run the full `check` once: it downloads pictures and clips (minutes) and adds the media problems. Expect 2 or 3 rounds. The table "Fixing check problems" gives the fix for each message.
9. **Stop there.** Do not run `preview.py`: the narrated render costs money and the owner starts it. The contact sheet is made by whoever can launch Chromium.

**Episode shape (every episode)**

| Part | `role` | Beats | What it does |
| --- | --- | --- | --- |
| Hook | `cold_open` | 3 | Stakes, proof, open question (see Script structure). Date chip on the first host shot. |
| Explanation | `chapter` | 3 chapters, 5–9 beats each | The story in time order, each ending on a cliffhanger. Titles are 2–3 words. |
| Final blow | `chapter` | 1 chapter, 5–8 beats | The twist, then the lasting consequence. |
| End | `end` | 1 | One line echoing the hook, no picture (`say` only). |

- Narration: 380–450 words in total, about 3.5 minutes. Beats: 25–30.
- Shows across the episode, as a guide (version 3, 2026-12-15): host 20%, real pages and headlines 20%, graphics, numbers and animations 25% (maps, timelines, compares, charts, processes, `explain`), footage 20%, photos about 18% (12 to 14 photos). At least 3 graphics and one in every body chapter are required; 2 or 3 `explain` animations suit most stories.
- 1–2 soundbites per episode when a real speech exists; never more than 3.
- `meta`: `id` (kebab case, same as the file name), `title`, `series: "History Stories"`, `publish_at` (`2099-01-01T00:00:00+05:30` until scheduled) and `youtube` (title, description, 5 tags). Top level: `version: 2`, `subject` (the Wikidata id of the topic).

**Script structure: hook, explanation, final blow**

Every script follows this arc. A list of events in order is not a script.

1. **Hook (cold open, 3 beats, about 20 s).** Beat 1 states the most shocking concrete fact as stakes, not as a date line. Beat 2 is fast proof: two pictures of the consequence. Beat 3 asks the open question the video promises to answer. Example: "Near midnight on 25 June 1975, one signature switched off the world's largest democracy." / "By dawn, opposition leaders were in jail. Newspaper presses had no power." / "And all of it was legal. So how does a democracy suspend itself? And how did India get it back?"
2. **Explanation (3 chapters).** Each chapter answers part of the question and raises the stakes. Its last beat is a cliffhanger on the host that pulls into the next chapter: "She could step down, or change the rules. She changed the rules." / "Only one institution could still stop her: the Supreme Court." / "She seemed untouchable. Then she did something nobody expected."
3. **Final blow (the last chapter, about 40 s).** The twist that answers the hook ("The man whose case started it all took her seat."), then the lasting consequence that makes it matter today, with a source ("Now, only armed rebellion can justify such an Emergency.").
4. **End (1 beat).** One line that echoes the hook: "One signature switched a democracy off. It took a nation of voters to switch it back on."

Weak hooks to avoid: a date on its own ("On 25 June 1975, a proclamation was signed"), background ("India became independent in 1947"), or a vague question ("What really happened?").

Write for the ear: short punchy sentences after long ones, contractions, rhetorical questions, a dash before a reveal.

**Script rules (December 2026, docs/plan-effects-and-script.md part 2)**

1. **Hook in three moves:** a contrast, one small human detail, the question. Never open on a date: "A cowherd walks into his field in Bengal, and finds a parachute." beats "On a December night in 1995…".
2. **One person to follow.** By the end of chapter 1 say who they are, what they want and what they could lose.
3. **"But" and "so", not "and then".** Each beat is caused by the one before or gets in its way. If two beats can swap places, rewrite them.
4. **One open question at all times.** Answer a question only when the next one is open.
5. **One guessing moment a video:** give the clues, ask, pause, reveal.
6. **Say the viewer's doubt once,** just before the twist.
7. **One idea a line,** and a comparison for every big number ("660,000 American cars against 1,600 Japanese").
8. **Why it matters today,** in one or two sourced lines.
9. **The last line turns the first one around.**
10. Accuracy rules stay: every fact in the ledger, every contested claim with its denial.

`check` notes (they never fail the check) when the first beat opens on a date, the cold open asks no question, three
beats in a row have no "but", "so" or "because", or one line reads out more than two figures (years don't count).

A chapter's `outline` is four short lines, used only for the outline page:

```json
"outline": {"person": "Peter Bleach", "want": "to sell the guns and stay out of prison",
  "obstacle": "the buyer wants to arm a militia", "question": "Why did the deal go on after he reported it?"}
```

**Talk to the viewer, don't read a textbook** (`check` notes the ones code can see)

- **Talk to the viewer.** At least one "you" or "we" per chapter: "Now imagine you're on the wrong side.", "But here's what most of us forget." `check` notes a chapter without one.
- **Vary sentence length.** Follow a long, flowing sentence with a short punch. `check` notes five lines in a row that are all under 14 words.
- **Join the lines.** Start about every second line from the one before it: "But…", "So…", "And that's when…", "Here's the strange part." A list of separate facts is not a script.
- **React, rarely.** One reaction per chapter, so it lands: "They still do.", "13 days.", "Think about what that means."
- **Use questions as hooks**, and answer them within two lines: "And do you know how long it lasted? 13 days."
- **No textbook phrasing.** Avoid "was born", "came into being", "it is believed", "it is said that", "played a pivotal role"; `check` notes them. Say it the way you'd tell a friend: "which became Bangladesh".
- **Give the host the talking, and pictures the facts.** She carries the hook, the cliffhangers, the reactions and the ending; dates, numbers and events go on pictures. Aim for about 25% of the running time on the host; `check` counts her seconds, not her shots, and fails over 30%. Don't alternate host and evidence strictly; `check` flags three host returns in a row after only one or two pictures each.
- `tools/stickman/topics/india-vs-pakistan.json` is the model script for these rules.

**Graphics first** (`check` notes a line that calls for one and has none)

Footage and the host carry the feeling; graphics explain. Give each of these lines a graphic:

- A line naming 2 or more places in order: a route map (`map` with `routes` and `pins`). A map without `zoom_from` opens on its view with no zoom, so a short map shot shows its pins at once.
- A line naming 2 or more years: a `timeline`.
- Two numbers set against each other: a `compare` or `chart`.
- A cause and effect, or steps against the clock ("28 minutes later", "too late", "which meant"): a `process`.
- A person with no usable photo or clip: a silhouette name card (`person` with no `cast`). It counts toward the graphics, but holds 4.5 s like other name cards.

Graphics hold up to 7 s, so a timeline of 4 events fits: give each event its year as `at_word`, about a second apart. IC-814's final chapter ends on one (1999 → 2000 → 2001 → 2019).

**What the compiler now chooses for you** (leave these out unless you want something specific)

- Cuts in `shows`: where each picture starts. Without `at_word`, shots run about 2 s in a documentary, each within its limit, and avoid starting a shot on "the", "of", "and" or the like mid-phrase.

- Host shots: the framing (medium, close, angle, never the same twice in a row), a gesture from the line (a question shrugs, a number counts, "look" points; never the same twice in a row), and a glance toward the picture that follows. A written `gesture` is kept; `"open"` is treated as unset. The mouth follows the voice (Rhubarb lip sync, or the voice's loudness when Rhubarb isn't installed).
- Photo moves: a pull-out for a reveal or a big number, a pan for crowds, borders and rivers, a zoom to a marked face when its word lands, one fast punch-in on a hard word ("missiles", a date) every 15 s or more, otherwise a push-in. Each move is fastest on its word. A written `move` is kept.
- Transitions between pictures: a cut by default, a light leak on a jump in years, a whip on "then" or "next", a dip to black into the last chapter, and never more than one non-cut in four shots. A written `transition` is kept.
- Pauses: 0.4 s after a line, 0.75 s before a chapter card or a soundbite; chapter cards last 2.2 s and the next line starts 0.3 s before the card ends.

**Beat rules**

- `say`: 1–2 sentences, each under 20 words, one idea each. Write numbers as the narrator should say them ("eighty-one lakh"); the ledger keeps the digits.
- A beat over about 12 words needs `shows` with 2 or more pictures; the cuts are placed for you. A written `at_word` must be a word in that beat's `say`, later than the previous cue, and leave at least 1.8 s for each show; if it doesn't, the problem names a word that works.
- Put a host shot every 2–3 beats. Leave `framing` out and the compiler picks one from the line's role (`close` for the hook and cliffhangers, `wide` after a chapter card, `screen` coming back from evidence, else `medium`), or write `wide`, `medium`, `close`, `angle` or `screen`. Use the host as the cutaway when a picture would hold too long.
- Never two bare photos in a row: give a photo `marks` or a `keyword`, or use a clip.
- A page highlight must be words the narrator speaks early in that shot.
- Name tags (`marks` with `label`) go only on group photos, never on a portrait of one person.
- Use period headlines; a later one needs `"retrospective": true`.

**Fixing check problems**

| Message contains | Fix |
| --- | --- |
| `needs 3 to 5 shots; it has 2` | Add a show (often a host shot) to that beat; leave its `at_word` out. "has 4, so drop a show" means the reverse. |
| `the written cues leave a shot outside 1.8 to its limit` | Move the `at_word` to the word the message names, or leave it out. |
| `holds 5.2 s; documentary shots hold at most 4.5 s` | Add a show to the beat (no `at_word` needed), often a host shot. |
| `shows need at least 1.8 seconds each` | Drop a show, or lengthen the line. |
| `has no graphic` or `the video has 2 graphics` | Add a map, timeline, compare, chart, process or silhouette name card (see "Graphics first"). |
| `the page needs 5.7s to come in and be read` | Highlight words spoken earlier, shorten the highlight, or move the next cut later. |
| `a documentary beat over 6 s needs at least two shot types` | Add a host shot or a different picture type to that beat. |
| `bare photos in a row` | Add `marks` or a `keyword` to one, or swap it for a clip. |
| `non-host shots average 3.9 s` | Shorten the longest clips and pages: move the next cue earlier, or hand the second half of a long clip to the host (a host shot does not count in the average). Adding a cut to a short beat barely helps. |
| `is not spoken in this shot` | The `at_word` is missing from `say`, or comes before the previous cue. |
| `no face was found under the name tag` | Move the circle onto the face (use `compile_topic.py marks <topic> <beat>`), or drop the label. |
| `the date chip must start on a host shot` | Put the chip on a beat whose first show is the host. |
| note: `the date chip has 4 spoken words before the cut` | Move the next cut to the word it names, or leave that `at_word` out. |
| `use a period headline or set retrospective` | Use a headline from the time, or set `"retrospective": true`. |
| `a soundbite lasts 4 to 15` | Change the soundbite's `duration`. |
| `yt-dlp could not process clip` with `403` | A passing YouTube error. Run `check` again. |
| render stops: `Picture <id> needs more reading time before its cut` | An overlay (usually a date chip) needs longer than the voice gives that shot. Placed cuts keep 7 words for a chip, so this comes from a written `at_word`: remove it or move it later. Don't change `say`, so the re-run reuses the narration. |
| `could not find` a picture or file | Copy the exact `File:` title from the Commons page, or pick another picture. |
| `no unused freely licensed picture found` | The search is too specific ("Srinagar civilian streets 1990 historical photograph"). Use 2–3 words, a fixed `file`, or a clip instead. |
| `no relevant footage with time left in the 20-second per-video budget` | The `youtube_search` found nothing usable. Pick a fixed `youtube` id with a `start`. |
| `start is required for a YouTube ID` | Get a `start` from `clips.auto_start` (see Workflow step 4). |
| `YouTube clip duration must be positive and at most 6 seconds` | The clip covers too many words. Cut to the host or another picture partway through. |
| `unsourced number` in a caption | Caption text is checked too: write "Refugees on the move", not the source title "1,000,000 Indians On The Move". |
| `3 clips in a row` | Start one of the beats with a host shot. A soundbite counts as a clip. |
| `the number reveal runs past the end of the scene` | Give the `number` shot about 6–7 words; it may hold up to 5.5 s. |

**Limits that are easy to miss** (found by the first agent test, 2026-12-13)

- Captions are at most 8 words and 48 characters. A longer one fails with only `Invalid input`.
- Every figure on screen is checked against the ledger, captions included; even `'91` counts as a number.
- Number words in `say` count as numbers: "two days", "three wars", "five weeks", "four days". Give each its own fact (`"value": "2 days"`), or reword ("a fortnight later" needs no fact). Write dates as digits ("22 October 1947"), like the model topic.
- A written `at_word` matches the first matching word after the previous cue, case ignored. A common word such as "The" or "And" can catch an earlier "the" in the same sentence: cue on a word that appears only once, or leave it out.
- The estimate counts words, not syllables: "nineteen forty-seven" counts as one word.
- Media problems arrive one per round in the full `check` (the first missing picture stops it), so fix every risky search before that run.
- The YouTube description, with all credits and sources, is at most 5,000 bytes. Use one URL and one source name per document across facts and pages, and keep page-level references in your notes.
- A `number` shot needs about 2.5 s to count up and may hold up to 5.5 s; give it a few more words than a picture.
- A date chip can lengthen its host shot. Start it on the first word of the line (`at_word` = that word) and give it `"duration": 2.5`; placed cuts then keep 7 spoken words before the next cut. A written cut closer than that is kept with a note, and can stop the render with `Picture <id> needs more reading time before its cut` after the paid narration is made. A re-run with the same `say` lines reuses the recorded narration from the cache, so only change cues and overlays when you fix it.
- The full `check` stops at the first kind of error (schema, then ledger, then media, then timing), so a clean round can uncover new problems. `check --quick` runs the schema, ledger, timing and graphics together, so run it first.
- Shot times are estimated from word counts; the real voice differs a little, and the render refits the cuts to it.
- In a git worktree, tools use the main checkout's `storage/cache` (speech recogniser, clip cache), so `storage/cache/align-venv/bin/python` means the main checkout's path.
- The shot mix percentages count shots, as a guide; only the pace rules are enforced.
- If `yt-dlp` fails with "Sign in to confirm you're not a bot", YouTube wants browser cookies: retry later or ask the owner.

**Before you hand it over**

- [ ] `check` prints no problems.
- [ ] Every number in `say` is in `facts` with an opened source.
- [ ] Each soundbite's words, speaker and date were confirmed from its transcript.
- [ ] The episode shape matches the table above: hook, 3 cliffhanger chapters, final blow, echo ending.
- [ ] No YouTube video is used for more than 20 s in total.
- [ ] You looked at a frame of every fixed clip (Workflow step 7).

**Who writes topic files.** A chat model without tools (ChatGPT in a browser, for example) cannot search footage, transcribe soundbites, look at frames or run `check`, so its files fail. The 2026-12-13 test failed 13 times, with a date-line hook and no causes for the wars. Topic files are written by an agent that can run the workflow above. A chat model's draft can be used as raw notes for the script only.

The sections below are the field reference. Where an older section gives a different limit, the documentary rules in "Dhruv-style documentary shots" win.

## What a topic file is

A topic file is one JSON file that describes a whole documentary: what the voice says, line by line, and what the screen shows while it says it. The pipeline turns it into a finished video with no other input. Files live in `tools/stickman/topics/<id>.json`.

This guide matches the `main` branch as of 2026-12-14, with the natural host and narration plan (docs/plan-host-natural-narration.md).

The workflow is in the agent brief above. For the owner only: the narrated render is `IMAGE_GENERATOR_URL= python3 tools/stickman/preview.py storage/episodes/<id>/<id>.mp4 --job tools/stickman/topics/<id>.json` (paid voice, about 15 rupees a video).

Keep finished episodes in `storage/episodes/`; the app wipes `storage/temp/` on startup.

## File skeleton

Every file has `version: 2`, a `meta` block, an optional `facts` ledger and a list of `chapters`. Each chapter holds `beats`; a beat is one or more spoken sentences plus what the screen shows.

```json
{
  "version": 2,
  "subject": "Dholavira",
  "meta": {
    "id": "dholavira-water",
    "title": "How Dholavira Stored the Monsoon",
    "series": "History Stories",
    "publish_at": "2027-03-14T18:30:00+05:30",
    "youtube": {"title": "...", "description": "...", "tags": ["..."]}
  },
  "facts": [ ... ],
  "chapters": [
    {"id": "open", "role": "cold_open", "beats": [ ... ]},
    {"id": "question", "role": "question", "beats": [ ... ]},
    {"id": "island", "role": "chapter", "title": "A city between two streams", "beats": [ ... ]},
    {"id": "end", "role": "end", "beats": [ ... ]}
  ]
}
```

| Field | Required | What it does |
| --- | --- | --- |
| `version` | yes | Always `2`. |
| `subject` | no | The thing the video is about; used to look up Wikidata facts for the fact check. |
| `meta.id` | yes | Lower-case words joined by hyphens; matches the file name. |
| `meta.title` | yes | Shown on the series card, up to 100 characters. |
| `meta.series` | no | Series name on the cards; documentaries use "History Stories". |
| `meta.publish_at` | yes | ISO date and time with time zone, when the queue uploads it. |
| `meta.youtube` | yes | Upload `title`, `description` (picture credits and sources are added for you) and `tags`. |
| `facts` | yes for documentaries | The fact ledger; see the facts section. |
| `voice` | no | Leave out: the narrator voice comes from .env. |
| `chapters` | yes | 1 to 14 chapters, in the role order below. |

**Chapter roles, in order**

| Role | How many | Purpose | Needs `title` |
| --- | --- | --- | --- |
| `cold_open` | 0 or 1, first | A hook before the title card; may carry a `stamp` (date and place). | no |
| `question` | 0 or 1, before chapters | The question the video answers, usually a host beat. | no |
| `chapter` | at least 1 | The body; each gets a chapter card with its `title`. | yes |
| `legacy` | 0 or 1 | Why it matters today. | yes |
| `end` | 1, last | The closing beat; the end card is added for you. | no |

## Beats: lines and pictures

A beat is 1 to 3 sentences (at most 60 words) and the picture or pictures shown while they are spoken. The beat lasts as long as the voice, plus a short pause.

**One picture for the whole line: `show`**

```json
{
  "id": "stairway",
  "say": "These stone steps lead into a reservoir. When the water fell, you could walk farther down to reach it.",
  "show": {"type": "photo", "file": "File:Water reservoir at Dholavira site.jpg", "caption": "A stepped reservoir at Dholavira"}
}
```

**Several pictures in one line: `shows`**

The first picture starts with the line; each later one starts on a word that `check` picks (shots of about 2 s, each within its limit). To pin a cut, give that picture an `at_word`: it starts when the voice says that word. The first picture never has an `at_word`.

```json
{
  "id": "drains",
  "say": "Rain ran off the streets into covered drains, and the drains fed the reservoirs.",
  "shows": [
    {"type": "photo", "search": "Dholavira street drain"},
    {"type": "photo", "search": "Dholavira reservoir", "move": "pull-out"}
  ]
}
```

| Field | Meaning |
| --- | --- |
| `id` | Unique in the file; lower-case words joined by hyphens. |
| `say` | What the voice reads. Short spoken sentences; write numbers the way they should be read. |
| `show` / `shows` | One picture, or pictures cut on words (a one-item `shows` is fine). Use one of them, not both. |
| `pictures` | Extra image search queries; long photo beats are split and filled from these. |
| `over` | Up to 3 overlays (`stamp`, `number`, `person`) laid over story and map pictures. A `number` with `style: "ring"` and a `person` (a bold name tag by default, or `style: "strap"` for the red name strap) may also go over a photo, clip or host shot. |
| `think` | Seconds (0.6 to 2) to stay on the last picture after a big line, so it can land. The music plays through and rises a little. Unlike `hold` it is never cut. Use it on the strongest lines only. |
| `transition` | How this beat comes in: `cut`, `dissolve`, `leak` (warm film burn), `fade-black`, `fade-white`, `whip`, `wipe`, `slide`, `double-exposure`. Leave out for the automatic choice: in a documentary a cut, with a light leak on a jump in years and a whip on "then" or "next" (at most 1 in 4 shots); plain cuts around the host. |
| `hold` | Seconds of silence after the line; 0.4 at most, 0.75 before a chapter card or a soundbite (longer written holds are cut to these, except on the ending). |
| `music` | `bed`, `low`, `silent` or `swell`. |
| `score` | The music mood from this beat on, for a turn inside a chapter: `tense-pulse`, `quiet-mystery`, `slow-build`, `sad-sparse` (the documentary beds), or `calm`, `tense`, `sad`, `mystery`, `epic`, `triumph`, `wonder`. A chapter can carry `score` too. See "Music and sounds". |
| `sound` | Up to two hand-picked sounds for a key moment: a name, or `{"name", "at_word", "until_word"}`, or a list of two. `"none"` keeps the beat free of the automatic sounds too. See "Music and sounds". |

**Timing rules**

- Cuts without `at_word` are placed for you. A written `at_word` must be a word that appears in `say` after the previous cut, written the same way (case and punctuation are ignored).
- Every picture needs at least 1.8 seconds of speech, about 5 words.
- Aim for a new picture every 2 to 4 seconds; that is roughly 6 to 10 spoken words.
- A beat shorter than 3 seconds flashes by: join it to the next one.

## Music and sounds

Documentaries follow docs/plan-background-sound.md. Tara always comes first: the music sits under her and drops away
while she speaks, and sounds are few.

**Music.** The mood changes only at a chapter or a turn. With nothing written, the cold open gets `tense-pulse`, the
question `quiet-mystery`, the chapters alternate `quiet-mystery` and `slow-build`, and the ending is `calm`. Give a
chapter a `score` to choose its mood, and a beat a `score` for a turn inside it (it holds until the next `score` or the
next chapter). `music: "silent"` drops the music out for a line and `music: "swell"` gives the ending its one swell.

**Automatic sounds.** Nothing to write: an article, court page or Wikipedia page slides in with a paper sound, a headline
lands with a soft paper hit, a big number lands with one low hit, the first route on a map draws with a faint
propeller hum, a date chip types, and a chapter card has a low boom. Host shots stay quiet.

**Hand-picked sounds.** A beat's `sound` adds a sound to a key moment, placed on `at_word` (or the start of the beat)
and stopped on `until_word`. Allowed names: `propeller-plane`, `cabin-hum`, `jet-flyover`, `cloth-rustle`,
`crate-land`, `paper-slide`, `paper-hit`, `typewriter`, `rubber-stamp`, `camera-shutter`, `cell-door`, `low-hit`,
`crickets`, `chapter-boom`, `propeller-hum`, `bell`, `chime`, `creak`, `wind`, `rain`, `swell`, `whoosh`. There are no
gunshots, explosions or screams, and nothing plays under a soundbite.

**Recorded sounds only (version 3, 2026-12-15).** A documentary plays only sounds and music that were really recorded. The synthesized sounds and the four synthesized music beds are placeholders: each mood borrows a recorded music folder instead (`tense-pulse` uses `tense`, `quiet-mystery` and `slow-build` use `mystery`, `sad-sparse` uses `sad`). Only thirteen sounds can play, and each only once a recording named after it is in the sounds folder: `propeller-plane`, `propeller-hum`, `cabin-hum`, `paper-slide`, `paper-hit`, `jet-flyover`, `rubber-stamp`, `camera-shutter`, `crate-land`, `low-hit`, `cell-door`, `crickets` and `wind` (see assets/README.md for recordings). Added for the Roopkund documentary, `wind` is a hand-picked cold mountain wind cue that plays for at most 6 s. Documentaries also get no automatic sound from a single word such as "army": `horn` and `war-drums` stay with myths. A hand-picked sound with no recording is left out and `check` says so. `SOUND_PLACEHOLDERS=1` brings the placeholders back for testing.

**Limits.** At least 3 s between sounds, at most 25 in four minutes, never the same sound twice in a row. Hand-picked
sounds win over automatic ones; `check` warns when one is left out, and when a documentary ends up with no sounds.

The Purulia story as written in the plan:

```json
{"id": "drop", "role": "chapter", "title": "The drop", "score": "quiet-mystery", "beats": [
  {"id": "night", "say": "Crickets sang over the quiet fields of Purulia, and then came a plane nobody expected.", "sound": [
    {"name": "crickets", "at_word": "Crickets"}, {"name": "propeller-plane", "at_word": "plane"}]},
  {"id": "runway", "say": "At Varanasi the plane refuelled, and nobody looks inside.",
   "sound": {"name": "cabin-hum", "at_word": "Varanasi", "until_word": "inside"}},
  {"id": "escape", "say": "They had got away with it.", "music": "silent", "sound": "none"},
  {"id": "arrests", "say": "Then came the arrests.", "score": "sad-sparse",
   "sound": {"name": "camera-shutter", "at_word": "arrests"}}
]}
```

## Picture types

Every picture has a `type`. Real photos carry the cinematic look; cards explain things the photos cannot show.

| Type | Use it for | Main fields |
| --- | --- | --- |
| `photo` | A real photo with a slow 3D move; use `clip` for real video (see below) | `file` or `search`, `caption`, `move`, `focus`, `keyword`, `style`, `grade` |
| `split` | Two photos side by side with a glowing divider (then and now, two rivals) | `left`, `right` (each `file`, `search`, or `url` with `courtesy`, plus `keyword`), `heading`, `colour` |
| `cutout` | A photo cut out on a coloured grid, with icons popping around it | `file` or `search`, `label`, `colour`, `icons`, `keyword` |
| `map` | Where something is | `view`, `zoom_from`, `heading`, `pins`, `routes`, `base` (`paper`, `relief`, `flat`), `style: "glow"` (satellite look, glowing regions), `beside` (a photo or clip panel next to a glowing map) |
| `title` | A big glowing word or counting number | `text`, `sub`, `style` (`count` counts up) |
| `number` | One figure with a label | `value` ("8,840 m"), `label`, `style: "ring"` (a ring that fills to a percentage) |
| `timeline` | Dated events in order | `heading`, `events` (`year`, `label`, `at_word`) |
| `facts` | 3 to 5 short facts with icons | `heading`, `items` (`text`, `icon`, `at_word`) |
| `chart` | Numbers over time or across items | `kind` (`bar`, `line`, `rank`, `share` for a vote-share donut), `heading`, `unit`, `source`, `series` |
| `process` | Steps of how something works | `heading`, `steps` (`text`, `icon`, `at_word`) |
| `compare` | Two sides in words | `heading`, `left`, `right`, `rows` |
| `before_after` | One place then and now, wiped across | `before`, `after` (each `file`, `label`), `heading` |
| `board` | Case-file evidence board: pinned photos, notes, clippings, red string | `film`, `items` (`kind`: `photo`, `note`, `clipping`) |
| `wave` | A glowing animated line with a label | `label`, `colour`, `frequency` |
| `document` | An old report or letter with a highlighted line | `kind`, `title`, `meta`, `lines`, `highlight`, `stamp` |
| `wiki` / `search` / `headline` / `post` | Evidence screens: encyclopedia page, search box, news headline, social post | see the iron-pillar-evidence topic; a `headline` takes `style` `print`, `web`, `cover` (magazine on a wooden table) or `front` (front page on the table), and an optional `photo` |
| `cutaway` | Labelled parts of a building | `subject`, `reveal`, `parts` |
| `explain` | An animated explanation drawn at night, step by step (see "Animated explanations") | `subject` (`air-drop`, `letter-race`, `false-label`), `steps` (each a step name or `{step, label, at_word}`), `heading` |
| `quote` | A real quote with its source | `text`, `name`, `source` |
| `host` | The animated presenter at the desk | `framing` (`medium`, `close`, `angle`), `gesture` (`open`, `point`, `count`, `shrug`, `none`) |
| `story` / `person` | Drawn scenes and name cards; a `person` with no `cast` is a silhouette (documentaries) | see "Silhouette name card" |

**Photo with a gold keyword**

```json
{"type": "photo", "search": "Dholavira citadel", "caption": "The citadel", "move": "pan-left",
 "keyword": {"text": "Dholavira", "sub": "Gujarat, India", "place": "right", "at_word": "Dholavira"}}
```

- `move`: `push-in` (default), `pull-out`, `pan-left`, `pan-right`. Alternate them so two photos in a row never move the same way.
- `focus`: where the move ends: `center`, `left`, `right`, `top`, `bottom`.
- Use `"crop": [0.5, 0, 0.5, 1]` to keep the right half of a named photo in a photo, split or cutout. Coordinates are `[x, y, w, h]` as fractions of the source, the result must be at least 640 px wide, and marks and focus use the cropped image.
- `grade`: `warm` (default) or `bw` for genuinely old photos. `style`: `framed` (the documentary default) or `full-bleed`; at most half the photo shots in a documentary may be framed.
- Keyword `place`: `top`, `center`, `bottom`, `left`, `right`. Use a keyword every 2 or 3 beats, on names, places and numbers, not on every shot.

**3D photo moves and atmosphere**

```json
{"type": "photo", "search": "Dholavira reservoir", "motion": "parallax", "atmosphere": "dust"}
```

- `motion`: `parallax` (default for full-screen photos when a depth map exists) makes near parts of the photo move more than far parts, so the shot looks filmed. `flat` keeps a plain move.
- `atmosphere`: `dust`, `haze`, `heat`, `clouds` or `rain`, drawn over the picture and under the text. Use it only where the line fits (rain on a monsoon line), not on every shot. It works on photos and clips, and on a whole beat.

**Video clip**

A short real clip, played muted. In a documentary it plays full screen with an old-film finish and a corner credit (see "Photos framed, footage full screen"); `"frame": "film"` puts it in the media frame instead. It is cut to 3 to 8 seconds; a longer beat holds its last frame.

```json
{"type": "clip", "search": "monsoon India dam", "caption": "A dam in the monsoon"}
{"type": "clip", "nasa": "ARC-20191025-AAV3233-VIPERShareable-NASAWeb", "start": 12}
{"type": "clip", "local": "clips/road-to-dholavira.mp4", "author": "Name of filmmaker",
 "licence": "CC BY 4.0", "source": "https://example.org/the-clip-page"}
```

- Name a clip with exactly one of: `file` (a Commons video, `File:...webm`), `ia` (an Internet Archive identifier), `nasa` (a NASA video id), `search` (a query), `local` (a file you downloaded, under `clips/` beside the topic, with `author`, `licence` and `source`), or `youtube` / `youtube_search` (see "Dhruv-style documentary shots").
- `start`: seconds into the source to begin; leave out to let the compiler skip titles and black frames (except a fixed `youtube` id, which needs one; see "YouTube courtesy clips").
- Optional: `caption` (feeds the footage search; drawn only on a framed clip), `keyword`, `grade` (`warm` or `bw`), `atmosphere`, `frame` (`film` for the media frame), and `at_word` when used in `shows`.

**Split screen**

```json
{"type": "split", "heading": "Delhi", "colour": "orange",
 "left": {"file": "File:1872 photograph of the Hindu Iron Pillar....jpg", "keyword": {"text": "1872"}},
 "right": {"search": "Iron Pillar of Delhi Qutb", "keyword": {"text": "Today"}}}
```

**Paper map with a pin**

```json
{"type": "map", "base": "paper", "view": [67.5, 21.1, 74.5, 26.2], "zoom_from": "country:India",
 "heading": "Khadir Island, Gujarat",
 "pins": [{"label": "Dholavira", "lat": 23.8884, "lon": 70.2133, "at_word": "Dholavira"}]}
```

`view` is `world`, `country:<name>`, `region:<state>` or a box `[west, south, east, north]` in degrees.

**Silhouette name card (someone with no usable picture)**

```json
{"type": "person", "name": "Rupin Katyal", "role": "Passenger, aged 25", "pose": "profile"}
{"type": "person", "name": "The 3 men set free", "at_word": "Masood",
 "people": [{"name": "Masood Azhar", "at_word": "Masood"}, {"name": "Omar Sheikh", "at_word": "Omar"},
            {"name": "Mushtaq Zargar", "at_word": "Mushtaq"}]}
```

- With no `cast`, the person is drawn as a black head and shoulders lit from behind, in a gold ring, with the name, `role` and `years` beside it. Use it when no licensed photo or clip of the person exists, instead of holding on the host.
- `pose`: `front` (default), `profile`, or `masked` (a covered face with an eye slit, for hijackers or unnamed attackers). `unknown: true` puts a question mark over the face.
- `people`: 2 to 5 names in a row under `name` as the group's title; each rises on its `at_word` (or `at`), at least 0.6 s apart. Each needs about 1.9 s on screen after it arrives, so put the names early in the shot.
- Numbers in `role` or `years` need facts, like any other text. Example: `tools/stickman/topics/ic-814-kandahar.json` (beats honeymoon, three-names, jaish).

**Counting title, host, wave**

```json
{"type": "title", "text": "1600", "sub": "years in the open air", "style": "count"}
{"type": "host", "framing": "close", "gesture": "open"}
{"type": "wave", "label": "Alternating current", "colour": "#59caff", "frequency": 2}
```

## Dhruv-style documentary shots

Since 2026-12-13 a documentary can use copyrighted footage and pictures for a few seconds each, with a courtesy credit, like Dhruv Rathee's videos. Aim for shots of about 2 s: roughly 35% host, 35% footage, 15% highlighted pages and 10% annotated photos. Every shot either moves (a clip), points (marks), proves (a page or headline) or is the host. Full example: `tools/stickman/topics/emergency-1975.json`.

**Photos framed, footage full screen**

Photos sit in a rounded 16:9 frame over a blurred backdrop, with the keyword or heading above it and the caption and credit below, or fill the screen with `"style": "full-bleed"`. Since version 3 (2026-12-15) at most half the photo shots may be framed: put places, buildings, landscapes and crowds full-bleed, and keep the frame for photos that need their caption. Each photo holds 2.5 to 4 s with one slow move. Portraits of one person stay as name-strip cards.

- Aim for 12 to 14 real photos in a four-minute video, and never more than two clips in a row without a photo, page or animation between them (`check` fails on three).
- A photo of something similar is captioned as that: "The same type of plane, an Antonov", "An Indian post box". Never AI-generated images, and never dead bodies.

Clips (footage and soundbites) play full screen by default, including soft clips under 720p, which get a slow push-in of at most 5% instead of a frame (clips under 360p are still refused), the way Dhruv shows archive footage: an old-film finish (oval vignette, flicker, grain, an occasional scratch), the keyword over the picture, and one small "COURTESY:" line in the top-right corner. No caption box is drawn over full-screen footage; a clip's `caption` still feeds the footage search. Set `"frame": "film"` to put a clip back in the media frame.

**YouTube courtesy clips**

```json
{"type": "clip", "youtube": "rqUgz9_gC_k", "start": 3.5, "duration": 3.4,
 "grade": "warm", "caption": "Supporters celebrate • AP Archive", "at_word": "On",
 "keyword": {"text": "MISA", "place": "top", "at": 0.12}}
{"type": "clip", "youtube_search": "Indira Gandhi 1975 emergency archive"}
```

- `youtube` is the 11-character video ID. `start` (seconds into the video) is required with it; get it from `clips.auto_start` or pick it from a frame sheet (Workflow steps 4 and 7).
- `youtube_search` lets the code find and pick the footage itself.
- `duration` is at most 6 s per use, and one video gives at most 20 s per episode. Clips are muted.
- The credit reads "COURTESY: <channel>"; `courtesy` overrides the channel name. Logos of AP, ITN, Reuters and British Pathé are cropped.
- Courtesy photos: `wikipedia_file` (an exact English Wikipedia `File:` title) or `url` plus `courtesy`.

**Soundbites: a real speech in its own voice**

Put the narrator's lead-in in one beat, then the speech as its own beat with `say` left empty.

```json
{"id": "victory-speech", "say": "",
 "show": {"type": "clip", "audio": "original", "youtube": "nsJ_dRRvsBI",
   "start": 171.6, "duration": 7.4, "speaker": "Atal Bihari Vajpayee",
   "moment": "Janata victory rally · March 1977", "language": "hi",
   "subtitles": [{"at": 0, "text": "But as I had made clear,", "original": "लेकिन जैसा मैंने स्पष्ट किया था"},
                 {"at": 4.0, "text": "our fight is not a fight for the chair."}]}}
```

- `duration` is 4 to 15 s; at most 3 soundbites per episode. The narration pauses and the music ducks out.
- `speaker` and `moment` make the lower-third. `language` is `en` or `hi`; Hindi gets English subtitles with the spoken line above.
- Leave out `subtitles` and the speech recogniser writes them. Write them yourself when the recogniser gets the words wrong.
- Listen before you set `start`: transcribe the video and check that the line and the date are what the label says.

**Page: a highlighted book, article or document**

```json
{"type": "page", "source": "Supreme Court Reports | Indira Gandhi v. Raj Narain",
 "text": "As a result of the above, I accept appeal No. 887 of 1975 … set aside the judgment of the High Court …",
 "highlight": "set aside", "style": "scan", "at_word": "set"}
```

- `text` is about 300 characters, with … at cuts; `highlight` is an exact substring.
- `mark` is `highlight`, `underline` or `redact`; `style` is `book`, `article` or `scan`.
- `photo`, `over_photo` or `over_clip` adds an inset picture or puts the page over a dimmed one.
- The highlight sweeps along with the spoken words. A page needs the highlight's last spoken word plus 1.2 s on screen, but a page holds at most 5.5 s. So highlight words spoken early in the shot, or start the page later with `at_word`.

**Real pages: the document itself**

A court judgment, article or statement is shown as the real page: the whole page with its masthead or court heading for 1.5 s, then a slow push to the quoted sentence, framed at its full width, where the words are highlighted as Tara says them. A long web page opens on its masthead and headline and dissolves to the quote. A real page holds 6 to 8 s.

```json
{"type": "page", "source": "Calcutta High Court judgment, 2000", "text": "…dropped by parachutes…",
 "highlight": "parachutes", "image": "captures/court-parachutes.png",
 "capture": {"from": "https://example.org/judgment.pdf", "page": 2}}
```

- `image` is the saved capture, beside the topic; `capture` says where it came from: `from` (a web page or PDF address), `page` (PDF page number) and `hide` (CSS selectors of overlays to remove, such as an advert box).
- Make the captures with `python3 tools/stickman/capture_page.py --topic <topic.json>`. It saves each page as a picture and finds the highlighted words on it; it fails if the words are not on the page, so a quote can never be wrong. Adverts, cookie boxes and empty slots are cropped out; the article itself is never altered. PDFs need `poppler` (`brew install poppler`); picture-only scans also need `tesseract`.
- The extra `marks` of "Page 2.0" work on a real page too: the capture also finds each mark's words, so capture the page again after adding a mark (`--force`). A mark it cannot find is left off with a note. The mark may sit anywhere on the page, not only in `text`.
- Give a real page the last or only show of its beat: as the first show the next cue cuts it short. An old PDF on archive.org needs `id_` after the date in its address (`/web/20110121081225id_/http://…`), or the capture gets the archive's wrapper page.
- Captures live in `topics/captures/`, which git ignores, so run the capture on the machine that renders.
- A page with `image` but no `capture` still renders as typed text, and `check` notes that its source is missing. Typed pages (no `image`) remain for documents with no page to capture.

**Animated explanations**

Where a point needs explaining (how high the plane was, why a letter was too slow, what a false label hid), use an `explain` shot rather than a map alone. Each `subject` is a drawing in `tools/animator/src/documentary/explain-subjects.ts`; add a new one there for the next video.

```json
{"type": "explain", "subject": "letter-race",
 "steps": [{"step": "plane", "at_word": "flew"}, {"step": "letter", "at_word": "still"},
           {"step": "landed", "at_word": "beat"}, {"step": "arrived", "at_word": "Delhi."}]}
```

- Subjects and their steps, in order: `air-drop` (`plan`, `real`), `letter-race` (`plane`, `letter`, `landed`, `arrived`), `false-label` (`crate`, `label`, `count`).
- A step's `label` (up to 5 words) replaces its default label; the first number in `false-label`'s `count` label is the number that counts up.
- Each step takes 1.8 s, with at least 0.8 s between steps; the shot holds up to 10 s so the last step can be read.

**Marks: circles, boxes and arrows on a photo or clip**

```json
"marks": [{"kind": "circle", "x": 0.50, "y": 0.45, "r": 0.12, "label": "Raj Narain", "at_word": "Raj"}]
```

- Up to six marks. `kind` is `circle` (`r`), `box` (`w`, `h`, centred on x,y) or `arrow` (`to_x`, `to_y`). `color` is `red`, `white` or `yellow`.
- Coordinates are 0–1 from the top left of the cropped photo (or the original image or clip if no photo crop is set). `compile_topic.py marks <topic> <beat>` writes a 10×10 grid of the picture to read them off.
- `group_label` (`{text, at_word}`) names a group; `dim_previous` turns older marks white.
- Don't put a name tag on a portrait of one person; it already has a name strip.

**Number, host portrait and date chip**

```json
{"type": "number", "value": "81.3 lakh", "label": "Sterilisations recorded, 1976–77", "at_word": "Records"}
{"type": "host", "framing": "medium", "gesture": "open",
 "beside": {"file": "File:… Morarji Desai ….jpg", "name": "Morarji Desai", "at_word": "Morarji"}}
"over": [{"type": "stamp", "style": "chip", "date": "21 MAR 1977", "at_word": "21", "duration": 3}]
```

- A `number` value must appear in the `facts` ledger.
- `beside` slides a credited portrait in next to the host on the spoken word.
- A date chip goes in the beat's `over` list and must start on a host shot.
- Headlines dated more than 5 years after the events need `"retrospective": true`.

**Host and voice**

The default host is a woman with long hair in a dark jacket (chosen 2026-12-13); `meta.host` can still set another look. The narrator voice is Gemini Sulafat, set in `.env` (`GOOGLE_TTS_VOICE`, `GOOGLE_TTS_STYLE`), not in the topic.

**Documentary pace rules**

These are on top of the pacing rules below.

| Rule | Limit | Fix |
| --- | --- | --- |
| One shot | footage and photos at most 4.5 s; articles and documents 5.5 s; a real page 6 to 8 s; an `explain` animation 10 s; graphics (map, timeline, compare, process, chart) 7 s; a full-frame number 5.5 s; the host 8 s | Add a show to the beat, often a host cutaway. |
| Average non-host shot | aim for 2.6 s; fails over 3.8 s (articles, documents and `explain` animations are not counted) | Cut to fresh pictures about every 2 s. |
| Beat over 6 s | needs 2 or more shot types | Mix the host with a clip, photo or page. |
| Bare photos | never two in a row; at most 25% of shots | Add marks or a keyword, or use a clip. |
| Framed photos | at most half the photo shots (clips are full screen and do not count) | Set `"style": "full-bleed"` on places and wide shots. |
| Photo length | 2.5 to 4 s, one slow move | Move the cut, or add a show. |
| Clips in a row | at most 2 without a photo, page or animation between them | Put a photo, real page or `explain` between the clips. |
| Title cards | at most 1 per chapter or 5% of runtime | Use a keyword over footage instead. |
| Show length | at least 1.8 s each | Drop a show, or move a written `at_word` to a later word. |
| Graphics | at least 3 a video, one in every body chapter | Add a map, timeline, compare, chart, process or silhouette name card. |
| Soundbites | 4–15 s, at most 3 | Exempt from the 4.5 s rule, but they count toward the average. |

## Pictures: where they come from

Use only real photos with a free licence: public domain, CC0, CC BY or CC BY-SA. Never NC or ND licences, never Pexels or Unsplash, never AI-generated images. Credits go on screen and into the YouTube description automatically. (Documentaries may also use courtesy pictures and footage; see "Dhruv-style documentary shots".)

**Two ways to name a picture**

- `"file": "File:Water reservoir at Dholavira site.jpg"`: an exact Wikimedia Commons title. Best when you have checked the photo shows exactly what the line says.
- `"search": "Dholavira stepped reservoir"`: the compiler searches Wikimedia Commons, Openverse, the Met and the Art Institute of Chicago, keeps only allowed licences, and picks the best unused match.

**Writing good searches**

- Name the place and the thing: "Dholavira citadel gate", not "ancient gate".
- One subject per query; add the period for museum objects ("Harappan seal Indus").
- After a check or sheet, look at every photo the search chose. A picture that does not show what the line says is a factual error: swap it for an exact `file`.

**Rules the compiler enforces**

- No photo appears twice in one video.
- Each photo keeps one smooth move for its whole time on screen; there are no re-crop jump cuts.

**Where free clips come from**

- `search` on a clip looks in Wikimedia Commons, the Internet Archive and NASA. Only public domain, CC0, CC BY and CC BY-SA clips pass.
- A clip is used only when its title names the place or subject and matches the line.

## Facts: the ledger

Every number, year, date, measurement and percentage in the narration or on screen must match a fact in the ledger, or the check fails and names the beat and the number. Sources are listed in the YouTube description, and cards that show a ledger number get a small "Source: ..." tag.

```json
"facts": [
  {"id": "mass", "claim": "The pillar weighs more than six tonnes", "value": "6 tonnes",
   "source": "https://en.wikipedia.org/wiki/Iron_pillar_of_Delhi"},
  {"id": "age", "claim": "Approximate age of the Iron Pillar", "value": "1,600 years",
   "source": "https://insa.ndl.gov.in/items/02e942a5-a31c-479e-bd27-6ccdeb4f2186/full", "estimate": true}
]
```

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | yes | A short name for the fact. |
| `claim` | yes | The fact in plain words. |
| `value` | yes | The number as you use it ("1,600 years", "7.2 m", 2021). |
| `source` | yes | An https link to the page that states it. Open the page and read it; a search snippet is not a source. |
| `quote` | no | The exact sentence from the source. |
| `publisher` | no | Name shown on the source tag ("UNESCO"); taken from the link when left out. |
| `estimate` | no | `true` when the value is approximate. |

**Rules**

- "1,600", "1600" and "sixteen hundred" all match the same fact; ranges, BCE/CE and units are understood.
- An `estimate` fact must be hedged in the narration: "about", "around", "roughly", "nearly", "estimated" before the number, or "or so" after it.
- Prefer primary or official sources, then Wikipedia.
- When sources disagree, say so or give the range, never one invented exact year.
- If you cannot confirm a number, cut it or hedge it. Never guess.

## Wave 3 additions

What wave 3 (docs/plan-video-quality-wave3.md) added for topic writers. Everything here is optional unless it says
otherwise; left out, the compiler picks.

**Host**
- `meta.host_room`: the walnut studio is the default room; `studio-night`, `studio-ink` or `bookshelf` change it.
- The `screen` framing puts the last picture on the wall screen behind her, so the evidence stays in view.
- `check` notes a run of more than five shots without a graphic.

**Pace**
- Holds after lines are 0.25 s (cliffhanger 0.75 s, final blow 0.8 s); chapter cards 1.2 s; the series card 1.5 s
  or its line plus 0.3 s.
- Aim for one beat = one line of 8–14 words with 2 pictures.
- A line that runs past 4 s on one photo or clip gets a second picture from the compiler, and `check` notes one
  that has nothing to cut to. Give such beats two pictures.
- `python3 tools/stickman/pace_report.py --topic <topic.json>` estimates the silent time; aim under 15% before
  the end card. After a render, pass the `<video>.audio.json` instead for the real figure.

**Footage**
- When you pin a clip's `start` from the frame sheet (Workflow step 7), skip any part with burnt-in text,
  subtitles, a channel logo or a watermark: pick another start or another source. Cover boxes (below) are for
  what you can't avoid.
- Sources under 360p are refused and under 480p noted; under 720p they play in the film frame, not full
  screen, so softness reads as archive.
- Flat or dark clips are lifted gently when they are prepared.
- `cover: [{box: [x, y, w, h], kind: "blur"|"crop"}]` (shares of the frame, up to 3) hides a watermark or a
  logo on a clip. `text_ok: ["AP", "1975"]` lists words that may show on screen; any other text the check reads
  (Tesseract) is noted.

**Maps**
- A region takes `side` (`gold` or `red`) and `changes_hands: {label?, at_word}`: on that word its shade turns to
  the other side and takes the new label.
- `fronts: [{through: [{lat, lon}, ...], push?, label?, side?, at_word?}]` (up to 3) draws a front line with
  arrows pushing toward a compass bearing.
- `place_label` types a place name in as the camera settles.
- Maps are brighter; `quality_gate.py maps <video>.episode.json <video>.mp4` checks that map frames stay bright enough.
- `check` notes a chapter that names two or more places and has no map, and a body chapter with no marked photo.

**People**
- A `person` name card uses a real face photo: the compiler searches by name and keeps one with a clear face.
  Give `face: {file|wikipedia_file|url|search}` to choose it, or `face: false` for the silhouette.

**Chapter cards and the ending**
- Chapter cards rotate between over the chapter's map, over its first picture and dark. `card_style` (`map`,
  `footage`, `dark`) on a chapter or legacy chapter fixes one.
- `meta.timeline_strip: ["1999", "2000", ...]` (3 to 7 years) draws a strip along each chapter card; a chapter's
  `year` (one of them) is lit on its card.
- The documentary ends on its closing line over the last photo or clip of the final chapter, then about 7 s of
  clear space for YouTube's end-screen elements while the voice points to the next video.
  `meta.end_screen: {picture?, next?, line?, off?}`: `picture` a beat id, `next` the next video's title, `line` the
  spoken pointer, `off: true` the plain end card.

**Upload**
- `meta.upload: {titles?, thumbnail_words?}`: more title options and 1 to 3 thumbnail phrases of 2 to 4 words.
  The render writes `<video>.upload.txt` with them, the description with chapters from the real chapter-card
  times, the tags and when the end screen starts. Keep words like "terrorist" out of titles and thumbnail words;
  `check` refuses them.
- Thumbnails: `python3 tools/stickman/thumbnail.py photo.jpg "STILL PAYING" out.png --circle 0.62,0.40,0.16`
  (or `--arrow x1,y1,x2,y2`, `--focus x,y`, `--side right`). Use a real photo, never a silhouette.

## Effects (December 2026)

What docs/plan-effects-and-script.md, steps 1 and 2, added. All optional; one main effect a shot, and it must explain
something. A picture field below takes one of `file`, `wikipedia_file`, `url` (with `courtesy`) or `search`, as
everywhere else; every picture is credited like any photo.

**Host backdrops.** A blurred, darkened photo of the subject behind the host in place of the studio.
- On a chapter: `"backdrop": {"search": "rural Purulia village"}` puts it behind every host shot of that chapter.
- On one host show: `{"type": "host", "backdrop": {"file": "File:…", "tone": "shock"}}`, or `"backdrop": "studio"` to
  keep the studio for that shot.
- `tone`: `past` (grey, the default), `today` (full colour, the default in the `legacy` chapter) or `shock` (red).
  `shock` is for one host line a video, never a whole chapter; `check` refuses a second one.
- Left out everywhere, the host stays in the studio as before.

**Name tags.** A `person` in `over` on a photo, clip or host shot with no `style` is now a bold, slightly tilted name
tag (`style: "tag"`); `style: "strap"` keeps the red news strap. Each person gets one tag, the first time they appear;
`check` notes and drops a later one.

**Page 2.0.** Every page now opens blurred and sharpens, and the camera leans toward each mark as it draws.
- `marks`: up to two more marks after the `highlight`, each an exact phrase of `text`:
  `{"text": "not acted upon", "colour": "red", "kind": "circle", "at_word": "acted"}`. `colour` is `yellow` or `red`
  (red by default), `kind` is `highlight`, `underline` (the default) or `circle` (one or two words only). Without
  `at_word` a mark follows the one before it by a second. A mark cut from the excerpt is noted and left out.
- `photos`: 2 or 3 pictures that swap in the inset as each thing is named, in place of `photo`:
  `"photos": [{"search": "rice husks", "at_word": "husks"}, {"search": "coconut shells", "at_word": "shells"}]`.
  Each is `{file}` or `{search}` with an optional `at_word`; the first shows from the start.

**Light leaks.** Automatic: the film-burn transition now runs on every jump in time (a new year, "N years later"),
at most 6 a video, never into or out of the host or a chapter card, and never after a timeline that hands off.

**Living map.** On a `map` show:
- a region's `flag: true` fills it with "File:Flag of <name>.svg" (or give a Commons flag
  file). The file must be public domain or CC0, and the flag must be the one of the period. India, Pakistan and China
  take **no flag** until the owner decides how their borders are drawn: the compiler refuses it;
- a route's `vehicle: "plane"` or `"ship"` rides along it as it draws;
- `faces`: up to 3 `{name, place (or lat and lon), <picture>, at_word?}`, a face in a circle pinned to the place;
- `bubble`: `{text, place (or lat and lon), at_word?}`, a speech bubble of 8 words at most, on screen 3.5 s.

**Photo timeline.** Give every event of a `timeline` (2 to 5 events) a `photo` picture: the photos hang above the
axis, the labels go under it and the camera slides from year to year. All events have a photo or none.

**Object row.** A `cutout` with `layout: "row"` and 2 to 5 `items` (each a picture with a caption and an optional
`at_word`) puts things side by side, each popping in as it is named.

**Number backdrops.** A full-screen `number` now shows the chapter's last photo (or freely licensed clip) before it,
dimmed, behind the figure. A courtesy or YouTube clip is never played again this way. `behind: <picture>` chooses one; `behind: false` keeps the plain card.

## Version 4 additions (December 2026)

What docs/plan-purulia-version-4.md added. The Purulia topic uses all of it.

**Clips that cross a cut.** `check` refuses a silent clip that runs past a cut in its video. When you have looked at every
shot inside it and each one fits the line (crates, then the rifles in them), write `"cuts_ok": true` on the clip. Always
look at the frames: a caption must name what is really on screen.

**Verdict stamps.** `{"type": "stamp", "style": "verdict", "text": "Denied", "colour": "red", "at_word": "deny"}` in
`over` slams the source's own verdict on the shot that speaks its word, with a rubber-stamp sound. 1 to 3 words, `red`
for a no and `green` for a yes; at most 2 a shot, never over a real person's voice clip. It goes over a page, photo,
clip, map, split screen, timeline, board or host shot and stays inside that shot. `check` notes a verdict whose words the line does not
say, and refuses more than 8 in one video.

**Overlays go by the shot they land on.** In a beat of several `shows`, an overlay with an `at_word` sits on the shot
that speaks that word (one without timing sits on the first shot), and only that shot decides what may go over it. So a
name tag can sit on the clip of the person even when the beat later cuts to a page or a number.

**Real pages.** A captured page gets the publication's own masthead strip at the top of the frame (taken from the
capture, or `masthead: [x, y, w, h]` as fractions of the page). A page in another language takes `translation`: the
marked sentence in English under it. The page sits whole for 1.5 s before the camera moves, and holds 5 to 6 s.

**YouTube clips never repeat.** The same seconds of one video may not play twice in a video (0.25 s of slack). Choose
a later `start` for the second use. A clip that would run past a scene cut inside the video is refused: move `start`.

**Re-enactment budget.** A video with any clip credited "re-enactment" (a film's trailer) is used for at most 25 s in
all, in pieces of at most 3 s, real interview pieces of that video included. Credit actors "re-enactment" always.

**The board is a graphic.** An evidence `board` counts as a graphic for the "graphic every 5 shots" rule and holds up
to 7 s, like a map or a chart.

**Pauses.** A `think` pause of music alone lasts at most 1.5 s, on the 6 strongest lines at most; `check` notes more.

**Review notes.** `check` also notes when Rhubarb is missing (the host's mouth will not move with the words) and a
graphic that fills less than a third of the frame or repeats more than 3 times (maps excepted).

## Pacing rules and common errors

**For documentaries the stricter limits in "Documentary pace rules" apply:** footage and photos hold at most 4.5 s (graphics 7 s), not the 6.5 s or 5 s below.

The check runs the quality gate on the compiled video. It passes only when every rule below holds.

| Rule | Limit | Fix |
| --- | --- | --- |
| Beat length | at least 3 s | Join a short beat to its neighbour. |
| Photo hold | at most 6.5 s per photo | Add a second picture to `shows`, add `pictures` queries, or split the line. |
| Story shot hold | at most 5 s between cuts | Split the line or add a picture. |
| Nothing new on a card | at most 8 s | Reveal its parts on later words (`at_word` on items) or shorten the line. |
| Heading alone on a step card | at most 2.5 s before the first part | Time the first item to an earlier word. |
| Same picture kind in a row | at most 2 | Put a different kind between them (photo, map, title, card). |
| Kinds per chapter | at least 3 | Mix photos with a map, a title, a split or a card. |
| Facts | every number sourced | Add it to the ledger, hedge it, or cut it. |

**Common errors**

| Message says | Cause | Fix |
| --- | --- | --- |
| `the first picture starts at the first word` | The first entry in `shows` has an `at_word`. | Remove it from the first entry. |
| `needs its at_word after the preceding cut` | The word is not in `say`, or comes before the previous cut. | Use a word that appears later in the line, spelled the same. |
| `shows need at least 1.8 seconds each` | Too many pictures for the line. | Use fewer pictures, or lengthen the line. |
| `use an exact Commons title beginning with File:` | The `file` value is a URL or is missing `File:`. | Copy the title from the Commons page, starting with `File:`. |
| `... is not allowed` (licence) | The picture is NC, ND, GFDL-only or unknown. | Choose another picture; for GFDL, AP footage or a CC BY or CC BY-SA photo. |
| unsourced number in beat ... | A figure has no ledger fact. | Add the fact with a source, or remove the figure. |
| `holds ... s with one move` | One photo is on screen too long. | Add a picture or split the line. |
| `the end card shows the line itself; leave out show and over` | The `end` beat has a picture. | Remove `show` and `over` from the end beat. |

## Complete example

The full model for a real episode is `tools/stickman/topics/emergency-1975.json`. Read it before you start.
