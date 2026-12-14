# Plan: a natural host, narration that talks to you, cleaner pauses, better cuts

Dec 14, 2026. Feedback from the owner after watching `storage/episodes/india-vs-pakistan/india-vs-pakistan.mp4` (4 min 18 s, 77 shots).

## What the owner said

| Said | Means |
|---|---|
| "topic is nice, politics good" / "video is good ngl" | Keep making topics like this: modern politics and geopolitics, with real stakes. |
| "interactive ni hai, feels like a child is being narrated" | The narration talks *at* the viewer, slowly and simply, like a teacher reading to a child. It never talks *to* them. |
| "the concept of someone narrating is dumb, just make it normal" | The host should not feel like someone reading a story aloud. She should talk like a normal person explaining something to you. (The owner first seemed to mean "remove the host". Their follow-up, "we need to have the host", settled it: **the host stays**.) |
| "natural lip sync ni hai and her hand is just repeating in the same direction" | The host's mouth doesn't match the voice, and she makes the same arm move every time. Fix both (part 1). |
| "unnatural pause tha ek" | At least one silence felt wrong. |
| "cuts and zooms are good but be better" | The cutting works, but camera moves need more variety and should land on the words. |
| "i can hear some flickers during the narration" | Short clicks in the voice. Found: they sit on the picture cuts (part 5). |
| "can you make the host more attractive" | A new, better-drawn host look (part 1d). |

## What the render shows (measured from `india-vs-pakistan.episode.json`)

- **Host:** in 32 of the 77 shots. Gestures: `open` 24 times, `point` 4, `none` 4.
- **Why the hand repeats** (`tools/animator/src/host/HostDesk.tsx`, `performance.ts`):
  - Each shot has one gesture.
  - Only the back arm moves, always to the same fixed angle (`GESTURE_ARMS.open = armB [-31, -92]`).
  - It fires on every long word at least 2.1 s apart, with the same rise and fall each time.
  - The other arm never moves, the eyes never blink (`eyesClosed: 0`), and the head sways on a fixed sine wave.
- **Lip sync:** `performance.ts` guesses mouth shapes from the letters in each word (a/o open, m/p/b closed), using word start times only. It ignores the audio, so the mouth opens on silent letters, stays open through pauses inside words, and drifts away from the voice.
- **Narration tone:** `.env` asks Gemini Sulafat for "a clear, warm female Indian documentary narrator, measured and confident, explaining history to a curious audience, with natural pauses after sentences", at `GOOGLE_TTS_RATE=0.85`. That is slowed down on purpose and "explaining to a curious audience" gives the teacher voice.
- **Script:** all 30 lines are short statements of about 8 to 12 words ("Jammu and Kashmir had not chosen. Its ruler, Maharaja Hari Singh, waited."). The narrator never says "you", never reacts, and joins few lines with "but", "so" or "and that's when".
- **Places a pause could come from** (the owner didn't say which one):
  1. `bigger-weapon-picture-2` (2:17): 6.3 s for half a sentence plus a 0.7 s hold, then a 3.5 s silent chapter card. That is about 4 s with no voice.
  2. `pokhran` (2:27): 6.0 s on one shot just before the Vajpayee soundbite.
  3. The silent title cards: `series` (0:24, 3.6 s) and four chapter cards (3.5 s each).
  4. Pauses inside the speech: the style text asks for "natural pauses after sentences", and at 0.85 speed Gemini makes them long.

---

## Part 1: a host who looks like she's really talking

The host stays in documentaries. The work is lip sync, gestures and small signs of life. **Show stills and a short clip to the owner before shipping** (the host-look rule).

### 1a. Lip sync from the audio

**Built:** `lipsync.py` runs Rhubarb (`RHUBARB_PATH`, `PATH`, `tools/rhubarb/rhubarb` or `~/tools/rhubarb/rhubarb`) on each host shot's voice at render time, caches the cues next to the take (`*.mouth.json`), and always adds the loudness levels as the fallback. `performance.ts` eases between the drawn shapes (closed, slightly open, open, wide, rounded, teeth, rest) and shuts the mouth in pauses.

- Make mouth shapes from the narration audio itself with **Rhubarb Lip Sync** (MIT, offline, runs on the Mac and in Docker). It reads the WAV and the line's text and gives timed mouth shapes A–H and X (rest).
- Run it once per narrated line when the narration is recorded, cache the result next to the audio, and ship it with queued jobs (like the depth maps).
- Map Rhubarb's shapes to our mouth: closed (M/B/P), slightly open, open, wide (A/O), rounded (U/W), teeth (F/V), and rest. The rig has a single `mouth` amount today, so add 3 drawn shapes (closed-lips, rounded, teeth) to the front and angle heads.
- Ease between shapes over 2 frames, and close the mouth fully during any silence over 0.15 s.
- **Fallback** when Rhubarb has no data: drive the mouth from the audio's loudness (RMS every frame, smoothed), not from letters.
- Check by eye: a side-by-side clip of 10 s with the waveform under it. The mouth closes on every pause and on "m/p/b".

### 1b. Gestures that don't repeat

**Built:** nine gestures over both arms (`open`, `both`, `together`, `point`, `count`, `chop`, `calm`, `shrug`, `none`); one-hand ones use the arm away from the microphone. At most one accent a sentence on its stressed word, seeded angle (±12°), reach and speed, and never the same gesture twice running inside a shot. `compile_topic.plan_host_shots` picks a shot's gesture from its line when none is written (the old default `open` counts as none), never the gesture of the host shot before or after, and notes a gesture used in more than 1 host shot in 3.

- **Use both arms.** Add front-arm and both-arm versions of the gestures (open palm out, both hands open, hands together, a small chop on a hard word, palm down to calm it).
- **Vary each move:** randomise the target angle (±12°) and the speed for each accent, using a seed from the shot id so renders stay the same each time.
- **Fewer, meaningful accents.** At most one gesture per sentence, on the stressed word (a number, a name, "never", "every"). Between gestures, hands rest on the desk or stay loosely together, not snapping back to the same pose.
- **Pick gestures from the line:** a question → shrug or open palms; a list or number → count; "this", "here" or a person → point toward the picture side; a reveal → both hands down, then still.
- **No repeats:** never the same gesture in two host shots in a row, and no gesture used in more than 1 shot in 3. `check` warns.

### 1c. Signs of life

**Built:** seeded blinks every 2.5–5 s plus at the end of most sentences, a nod on each accent, irregular head drift and a tilt on questions, breathing every 3–4 s, brows up on questions, and a glance toward the picture in the last 0.7 s of a shot that hands over to one (`hand_over`).

- Blink every 2.5–5 s (random, seeded), plus a blink at the end of most sentences.
- A small head nod on stressed words, and a head tilt on questions. Replace the fixed sine sway with slow, irregular drift.
- Breathing: a slight shoulder rise every 3–4 s.
- Eyebrows lift on questions and reveals (the rig's `emotion` already has this).
- She looks toward the picture side for a beat before a cut-in, as if handing over to it.

### 1d. A more attractive host

**Built:** `host/HostFigure.tsx`, four looks (a–d). The owner picked **Look C** (shoulder-length brown hair, cream blazer, rust top, green eyes) on 14 Dec 2026 after two redraws of the face and body; it is `DEFAULT_HOST_FIGURE`. `meta.host_figure: "rig"` brings back Host 2.

**What she looks like today** (frame at 0:01): the art is the plain stick rig with a face on it, so she looks stiff and blocky.
- **Head and face:** a long, rectangular head with a narrow chin. The eyes are tiny, with heavy black outlines, the mouth is a short line, and there's no nose. Dark edges down the cheeks read like sideburns.
- **Hair:** a flat dark helmet with no volume, no part and no shine.
- **Body:** thin stick arms and no real shoulders or neck, inside a boxy jacket.

**Plan.** Draw a new, finer face and upper body for the host only (the story rigs stay as they are), in the elegant style the owner liked in The Knowledge Stream:
- **Face:** a soft oval face with a gentle jaw. Larger almond eyes with a coloured iris, a catchlight and lashes. Shaped brows, a light nose line, fuller lips with colour, a soft blush, and no dark cheek edges.
- **Hair:** volume and a side part, a few strands framing the face, one soft highlight, and the ends falling past the shoulders.
- **Body:** a real neck and shoulders, and arms with shape (upper arm, forearm, hands with fingers) instead of sticks.
- **Outfit:** a fitted blazer over a coloured top (maroon or teal), small earrings, and maybe a thin necklace.
- **Light:** a warm key light on the face, a soft rim light on the hair and shoulders from the lamp side, and a soft shadow under the chin and hair.
- **Set:** blur the bookshelf slightly so she stands out, with a warm glow behind her head.
- The new mouth shapes from 1a and the blinks and brows from 1c are drawn on this new face, not the old one.

**Approval:** draw 3–4 stills (same pose and desk, different face, hair and outfit choices), and the owner picks one. Then the 20 s talking clip. This replaces "host 2" (the approval of 2026-12-13).

### 1e. Fewer host shots, better used

**Built:** framing rotates (never twice in a row), and `check` notes a host share over 30%. The India vs Pakistan rewrite is at 31 of 70 shots (44%): getting to 25% needs about 13 more pictures, chosen and frame-checked on the Mac (Workflow steps 3 and 6 of the topic guide).

- Today 32 of 77 shots (42%) are the host. Cut that to **about 25%**: she carries the hook, the chapter cliffhangers, reactions and the ending, while facts and events go to pictures.
- Vary framing between host shots (medium, close, angle) and never use the same framing twice in a row.

**Done when:** the owner approves a 20 s host clip (lip sync, gestures, blinks), and the India vs Pakistan contact sheet shows no gesture repeated in back-to-back host shots.

## Part 2: a narrator who talks to you

This is the other half of "make it normal": the host's voice and words should sound like a person talking to you, not a storybook.

### 2a. Voice delivery (needs samples; the owner picks)

**Built:** `voice_samples.py` (paid, the owner runs it). Note: `GOOGLE_TTS_RATE` in `.env` was never read before, so today's narration is at speed 1, not 0.85. It is now sent as Cloud TTS `speakingRate` and is part of the cache key when set (unset or 1 keeps the old cache).

- New style text to try in place of today's:
  "Talk like a sharp Indian YouTuber telling a friend a gripping true story: conversational, curious, a little dramatic on reveals, natural speed, short pauses only where a person would breathe. Not a teacher, not reading to a child."
- Rate: try **1.0** and **0.95** instead of 0.85.
- **Samples before switching** (the voice rule): the same 4 lines of this script (hook, a cliffhanger, a reveal, the ending) as
  - Sulafat with today's style at 0.85 (the baseline);
  - Sulafat with the new style at 0.95;
  - Sulafat with the new style at 1.0;
  - optionally one other Gemini female voice with the new style at 1.0.
  About ₹1. **The owner runs this**, because it's a paid call. Save the samples to `storage/episodes/voice-samples/conversational-*.wav`.
- After the owner picks, run `pace_calibration.py` on the new takes and update `.env`. Shot timing depends on the pace.

### 2b. Script rules (topic guide, and `check`)

**Built:** the rules are in the topic guide's agent brief; `compile_topic.script_notes` notes a chapter with no "you"/"we", five short lines in a row and textbook phrases. India vs Pakistan is rewritten (facts and sources unchanged) and passes the timing rules with media faked offline; a real `check` on the Mac is still needed.

Add to the topic guide's script section, and check them where code can:

- **Talk to the viewer.** At least one "you" or "we" per chapter ("Think about that: you're a soldier and…", "Now here's where it gets strange.").
- **Vary sentence length.** Mix one long, flowing sentence with short punches. `check` warns when 5 lines in a row are all under 14 words.
- **Join the lines.** Every second line should start from the one before it ("But…", "So…", "And that's when…", "Here's the problem."), not as a separate fact.
- **React.** One reaction per chapter ("That's not a typo." / "Read that again: 13 days."). Keep it rare so it lands.
- **Use questions as hooks**, then answer them within two lines.
- **No textbook phrasing:** avoid "was born", "came into being", "it is believed". `check` warns on a short list of these.
- Rewrite `india-vs-pakistan.json` with these rules as the new model topic. Facts and sources stay the same.

**Done when:** the owner picks a voice sample, and India vs Pakistan is re-voiced with the new script and the new voice.

## Part 3: no dead air

**Built:** inner pauses over 0.6 s cut to 0.45 s; holds capped at 0.4 s, 0.75 s before a chapter card or soundbite (`apply_pause_rules`); chapter cards 2.2 s, series card 2.5 s, and the first line after a chapter card starts 0.3 s early (`voice_lead`); a note on any narrated photo or clip shot over 5 s; `quality_gate.py silence` warns on gaps.

- **Find the pause:** ask the owner for the timestamp. Until then, fix all four places listed above.
- **Gemini pauses:** the new style text asks only for breathing pauses. After TTS, cut any silence inside a line that is longer than **0.6 s** down to 0.45 s (ffmpeg `silenceremove`, or our own trim on the word times). Leave the gaps between sentences alone if they are 0.6 s or less.
- **Holds:** cap a line's end hold at 0.4 s. Keep 0.7 to 0.8 s only before a chapter card or a soundbite.
- **Long single shots:** split any narrated shot longer than 5 s into two pictures (fixes `bigger-weapon-picture-2` and `pokhran`).
- **Chapter cards:** shorten them from 3.5 s to 2.2 s, and start the next line's voice 0.3 s before the card ends. Over the card, use a sound hit and the music, not silence.
- **Series card:** 3.6 s → 2.5 s, or drop it after the first 30 s.
- `check`: warn on any span with no narration, soundbite or sound effect longer than 1.5 s, outside the ending.

**Done when:** a scan of the new render's audio finds no voice gap over 1.5 s except the soundbite edges and the ending.

## Part 4: better cuts and zooms

**Built:** `plan_moves` picks pull-out, pan, detail, punch-in (once in 15 s) or push-in from the line, never the same move on two photos in a row, and sets `peak_word`; the render turns it into `peak` from the word times and `Photo.tsx` makes the move fastest there. Cuts inside a line land 1.5 frames before the word (`google_tts.CUT_LEAD`) and the cut planner avoids cutting after "the", "of" and the like. Transitions between documentary pictures follow meaning (at most 1 non-cut in 4; the last chapter card dips to black), and `sound.cues` adds a whoosh on a whip or punch-in only.

Keep what works: a new picture every 2 to 4 s, light-leak transitions, one smooth move per picture.

- **More moves, chosen by the line**, not the same slow push-in each time:
  - **push-in** (default, about 6% over the shot);
  - **pull-out** for a reveal or a big number ("93,000 surrendered");
  - **pan** across wide photos (crowds, mountains, maps), left to right or along the subject;
  - **zoom to a detail** when a keyword lands: ease to a face or sign that is already in `marks`;
  - **punch-in**: a fast 8 to 10% scale in 4 frames on a hard word (a number, a date, "missiles"). At most once every 15 s.
- **Moves land on words:** a move's fastest moment falls on the stressed word's time, using the narration word times we already have.
- **Cut on the sound:** cut 1 to 2 frames before a word starts, not in the middle of a word. Today, shot changes fall in the middle of a clause ("At Simla, the | Line of Control").
- **Transitions by meaning:** hard cut by default; light leak for a jump in time; a quick whip (blur pan) for "then" / "next"; a dip to black before the final blow. No more than 1 non-cut transition in 4 shots.
- **No two shots in a row with the same move and direction.** `check` warns.
- **Sound with picture:** a soft whoosh on whips and punch-ins only (CC0 sounds already in `assets/`). Keep sounds sparse (the sound feedback rule).

**Done when:** the contact sheet and a 60 s cut of the new render show at least 4 kinds of move and no repeated move twice in a row, and the owner says the cuts feel better.

---

## Part 5: clicks ("flickers") in the narration

**Built:** the mix lays each line's take whole (`remotion_render.voice_pieces`) and mixes voice, bed and effects in one pass (`sound.place`; beds crossfade over 10 ms, every sound fades over 5 ms); other voice cuts snap to zero crossings and stay WAV (`narration.snap_cuts`, `slice_audio`); `quality_gate.py clicks` fails a render with a click at a cut, and `quality_gate.py silence` warns on dead air. Inner pauses over 0.6 s are cut to 0.45 s (`NARRATION_PAUSE_LIMIT`, `NARRATION_PAUSE_TO`), and a scene's `voice_lead` starts its voice before its picture.

**What it is.** Short clicks heard during the voice. Measured on the India vs Pakistan audio:
- The strongest clicks are single-sample jumps in the middle of loud speech (36.04 s, 106.33 s, 117.67 s, 124.38 s, 179.58 s, 204.54 s).
- Each one falls **exactly on a picture cut**, to the frame.
- 15 of the 74 cuts have a click, against 3% of random points, so the clicks come from how shots are joined, not from the voice itself.

**Why.** At each shot the audio is broken and glued back together twice:
1. **The voice is sliced per shot.** `narrate_items` → `narration.slice_audio` cuts the take into one MP3 per shot (`-ss/-to`, libmp3lame, 24 kHz). When a line is split over 2–4 shots ("How did nations born on the | same night end up here?"), the cut falls in the middle of speech, at the start time of a word, with no fade and not at a zero crossing. MP3 also adds its own padding at each end.
2. **The mix is made per shot.** `remotion_render` mixes voice, music bed, ambience and effects separately for every shot into a WAV segment, then joins the segments with `concat -c copy`. Any level step in the music or ambience between two segments, or a voice slice that doesn't end exactly where the next begins, becomes a hard step at the cut.

**Plan**
- **One voice track per line, not per shot.** Keep each narrated line (or the whole take) as one continuous WAV and lay it on the timeline at the line's start. Shots of the same line change only the picture. Never cut the voice inside a line. If a slice is still needed (a soundbite edge, a chapter card), cut at the nearest zero crossing inside a silence, with a 5 ms fade on both sides, and keep it as WAV (no MP3 in between).
- **One continuous mix.** Build the music bed and ambience for the whole episode, or at least per music piece, as one track, with level changes as smooth ramps (300 ms or more), not one segment per shot. Mix voice, bed and effects once over the full timeline. If segments stay for speed, join them with a 10 ms crossfade instead of `concat -c copy`.
- **Effects:** every sound effect starts and ends with a fade of at least 5 ms (most already do in `sound.py`; check the clip and soundbite audio too).
- **Check:** add a click detector to the quality gate: a sample-to-sample jump more than 8× the local median and over 0.08 within 1 ms of a cut fails the render, and it lists the times.

**Done when:** the click detector finds no clicks at cuts in the new render, and the owner hears none.

## How the work runs: all parts at once

All four parts are done together in one pass, not one after another, and tested with a single re-render.

| Part | Main files it changes |
|---|---|
| 1: host (lip sync, gestures, signs of life, host share) | `tools/animator/src/host/*`, the host fields in `spec/schema.ts`, a Rhubarb step when narration is recorded |
| 2a: voice samples | none; the owner records them (paid, about ₹1) into `storage/episodes/voice-samples/` |
| 2b: script rules and the India vs Pakistan rewrite | `tools/stickman/topics/india-vs-pakistan.json`, `docs/topic-guide.md`, script warnings in `check` |
| 3: no dead air | silence trim after TTS; holds and chapter-card timing in `compile_topic`; the silence check |
| 1d: host looks | the host head, hair, body and outfit drawing in `tools/animator/src/host/` and the drawn library; `DEFAULT_HOST_LOOK` in `spec/schema.ts` |
| 5: clicks | `narration.slice_audio` and `narrate_items` in `google_tts.py` (one voice track per line), the per-shot mix and `concat` in `remotion_render.py`, the click check |
| 4: cuts and zooms | camera moves in `documentary/Photo.tsx` and the shot camera code; cut timing and transitions in `compile_topic`; the move-repeat check |

Parts 1, 3 and 4 all touch `compile_topic`. Keep each part's change in its own function so they don't tangle:
- part 1: `plan_host_shots`
- part 3: `apply_pause_rules`
- part 4: `plan_moves`

**One test at the end:**
1. Re-voice the new India vs Pakistan script with the voice the owner picks (about ₹15, the owner's call). Until then, test with the current narration.
2. Render it with the free bridge.
3. Run the click detector and the silence check.
4. Show the owner the full video plus a 20 s close-up of the host. The host stills (1d) are shown and picked before this render.

**Defaults until the owner answers** (the work doesn't wait on these):
- **Pause:** fix all four likely places.
- **Host share:** about 25% of shots.
- **Voice samples:** Sulafat with the new style, plus one other Gemini voice.

## Open questions for the owner

1. Where was the unnatural pause (a rough timestamp)?
2. Is about 25% host shots right, or should she be on screen as much as today?
3. Keep Sulafat and only change how she speaks, or also hear one or two other voices in the samples?
