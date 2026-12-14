# Plan: topic JSON in 2–3 check rounds, not 12

14 Dec 2026 · from writing `tools/stickman/topics/ic-814-kandahar.json`

## The problem

The IC-814 topic needed about 12 `check` rounds before it passed, and then one more fix after the paid narration. Only two of those rounds were about the story or the facts. The rest came from the pipeline's own limits, which a writer finds only by failing them.

Where the rounds went:

| Cause | Rounds | Example |
| --- | --- | --- |
| Cue placement by trial and error | ~5 | `shows need at least 1.8 seconds each`, `the clip holds 5.2 s; documentary shots hold at most 4.5 s`, `3 clips in a row`, `beat over 6 s needs two shot types` |
| One kind of problem per round | every round | Format, then facts, then media, then timing; fixing one round uncovers the next. Media rounds take minutes. |
| Number cards can never pass | 1 | `NUMBER_SCENE = 5.5` s in `compile_topic.py`, but the quality gate caps documentary shots at 4.5 s |
| Literal facts check | 1 | "One plane", "their first demand" and a caption date counted as unsourced numbers |
| Format traps | 3 | A one-picture beat must use `show`, not a one-item `shows`; at most 3 sentences a beat; GFDL photos refused; a clip end past the video's length; a dark stretch in a clip |
| The real voice differs from the estimate | 1, after paying | `Picture the-price needs more reading time before its cut`: Tara speaks faster than the 146 words-a-minute estimate |

## The fixes, in order of payoff

### 1. Automatic cue placement (removes about half the rounds)

Today the writer picks `at_word` for every cut and guesses whether each shot lands between 1.8 s and 4.5 s.

- **New:** when shows in a beat have no `at_word`, the compiler places the cuts itself. It splits the beat's estimated time into shots of 2–4 s each (at least 1.8 s, at most 4.5 s, host at most 8 s). It lands each cut on the nearest word that is not "the", "of", "and" or similar, and moves a date chip's cut until the chip has 7 spoken words.
- A written `at_word` is kept. If it breaks a limit, the error says which word would work ("move `at_word` to 'plane,' or later").
- Too many or too few shows for the line's length becomes a single clear error: "beat cliff-two: 9.8 s of speech needs 3 to 5 shots; it has 2".
- Code: a `place_cues(beat)` step in `compile_topic.py` before timing, using the existing `word_time` and `speech_seconds`. Tests: every placed shot falls between 1.8 s and 4.5 s, written cues are kept, and a chip gets 7 words.

### 2. `check --quick`: every format, facts and timing problem at once, in seconds

- Run the schema, facts ledger, format traps and estimated timing together, and report all of them in one list. Download no media.
- Media (licences, dark stretches, clip lengths, footage budget) stays in the full `check`, which the writer runs once at the end.
- Code: `topic_problems` in `episode_job.py` stops at the first failing stage; `--quick` runs each stage on what it can and collects every problem.

### 3. A per-beat timing table

- `check` (and `--quick`) prints each beat's shots with estimated seconds, marking any outside 1.8–4.5 s:
  `the-price  host 2.6 | clip 3.1 | clip 2.9*`
- The writer sees which shot is long without decoding the message.

### 4. Remove the contradictions and the traps

- **Number cards:** in documentaries, let a `number` hold up to 5.5 s (exempt it from the 4.5 s cap), or lower `NUMBER_SCENE` to 4.5 s with a faster count-up. Recommended: exempt it, since a count-up needs the time.
- **Facts:** don't count "one" used as an article ("one plane", "one of them") or ordinals like "first" and "second" as numbers. Keep counting them when a unit follows ("one hour", "first 3 days").
- **`show` vs `shows`:** accept a one-item `shows` list.
- **Clip end past the video:** clamp the clip to the video's end and add a note, unless less than 1.8 s would remain.
- **GFDL:** the error suggests the fallback ("use AP footage or a CC BY/CC BY-SA photo"), since many aviation photos on Commons are GFDL.

### 5. Estimate with the real voice's pace

- `NARRATION_WPM` is 146, measured on Gemini Sulafat. Tara on ElevenLabs is faster (IC-814: 425 words in about 160 s of narration).
- Re-run `pace_calibration.py` on the IC-814 takes (free; the takes are cached) and set `NARRATION_WPM` and the pause values in `.env` for ElevenLabs.
- Make the date-chip rule in the estimate match the render (7 spoken words before the next cut), so the render can't stop on reading time after the narration is paid.

### 6. Shorter guide, with the traps up front

- Add a "Common first-run failures" list at the top of `docs/topic-guide.md` (and its Claude Doc): the format traps, the facts wording, the footage budget and the 9-second spacing.
- Remove the instructions that fix 1 makes unnecessary (placing `at_word` by hand).

### 7. Make explainer graphics expected, and give them time (owner, 14 Dec 2026)

The owner's point after IC-814: the video leans on footage and the host, and the maps, graphs and diagrams that explain the story are missing. The animator already draws them (`map` with self-drawing routes and pins, `timeline`, `compare`, `chart`, `process`, `split`, `board`), but nothing asks for them, and the timing rules push them out:

- **The 4.5 s cap blocks graphics.** A `timeline` needed 8.7 s and could not pass at all. A map's opening zoom takes 2.6 s, so a short map shot cannot show its pins. Give graphics their own limit: maps, timelines, compares and processes may hold up to 7 s (the cap stays 4.5 s for footage and photos). A map without `zoom_from` should not zoom.
- **Require them.** The guide's shot mix becomes: host 25%, footage 30%, graphics 20% (maps, timelines, compares, charts, processes), photos and pages 15%, other 10%. `check` adds a problem when a video has fewer than 3 graphics, or a chapter has none.
- **Name the trigger lines.** In the guide and in `check` notes: a line naming 2 or more places in order gets a route map; 2 or more years gets a timeline; two numbers set against each other get a compare or chart; a cause and effect, or steps against the clock, get a process.
- **Plan graphics before footage.** In the workflow, after the outline: list the graphics per chapter first, then search footage for what is left.
- IC-814 now has 5 route maps (Kathmandu → Delhi, → Amritsar, Lahore → Dubai, → Kandahar, → the border), a process (the 28 minutes at Amritsar) and a compare (36 prisoners and $200 million demanded, 3 and nothing paid). Its timeline (1999 freed → 2000 Jaish → 2001 Parliament → 2019 Pulwama) was dropped only because of the 4.5 s cap; add it back once graphics get 7 s.

### 8. A silhouette card for people without a picture (owner, 14 Dec 2026) — built 14 Dec 2026

When no usable photo or clip of a person exists, show them as a dark, rounded silhouette figure (head and shoulders, black with a soft rim light) in a medallion, with their name, role and years beside it. Today a `person` card without a drawn cast member shows only text, so writers fall back on the host instead.

- **Schema:** `person` show gets `figure: "silhouette"` (the default when there is no `cast` and no photo). Optional `pose`: `front`, `profile`, `masked` (a covered face, for hijackers or unnamed attackers).
- **Drawing:** a new `Silhouette.tsx` in `tools/animator/src/documentary/`: a filled head-and-shoulders shape with a thin accent rim light, it fades up from black, then the name card slides in as now. Groups: `people: 2–5` draws a row of silhouettes (the five hijackers, the three freed men), each name arriving on its `at_word`.
- **Rules:** counts as a graphic for part 7's mix; holds up to 4.5 s; a "?" over the face for people whose identity is disputed.
- **In IC-814 it would show:** the five hijackers (masked row), the three freed men (Masood Azhar, Omar Sheikh, Mushtaq Zargar), Captain Devi Sharan, and Rupin Katyal where the footage is thin.

## Also seen in this session (not about the JSON)

- **Chapter cards are dead air.** Every render warns of 2.4–3 s with no voice at each chapter card. If this is the unnatural pause the owner heard, shorten cards to 1.6 s, or start the next line 0.6 s before the card ends.
- **Host share stays at about 44%** (target 25%). Archive reels limit how many distinct clips a topic can use (20 s a video, starts 9 s apart). Fix 1 helps here: with cuts placed automatically, a writer can add pictures without breaking timing.

## Done when

- A new topic passes `check` in 3 rounds or fewer, measured on the next topic written.
- No render stops on a timing problem after the narration is paid.
- Tests cover cue placement, `--quick` collecting all stages, the number-card limit and the facts wording rules.
