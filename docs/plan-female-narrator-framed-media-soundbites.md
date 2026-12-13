# Plan: female narrator, framed media, original-audio soundbites

Asked 2026-12-13 after watching the 1975 Emergency render (`storage/episodes/emergency-1975/emergency-1975.mp4`):

1. Make the narrator female: both the voice and the on-screen host.
2. Pictures and videos fill the whole screen, which makes the point hard to follow. Show them **in a frame**, the way Dhruv Rathee does.
3. When a clip is an **important speech**, let viewers hear it from the video itself instead of our narrator describing it.

Reference: Dhruv Rathee, "How Hitler Became a Dictator" (https://youtu.be/HWMCbNsEhBk). Contact sheets from the comparison: archival clips sit in a rounded frame about 75–80% of the frame width, on a dark, blurred backdrop, with a soft shadow; portraits sit in cards with a name strip; book pages fill the screen; full-screen picture is mostly kept for dramatised film scenes.

---

## 1. Female narrator voice

**What we have today (found while planning):** narration uses Gemini TTS in `tools/stickman/google_tts.py` with a hard-coded **male** voice, `VOICE = "Orus"`, and the style prompt "a warm, deep-voiced Indian storyteller telling an ancient myth". `.env` has `GOOGLE_TTS_VOICE=en-IN-Chirp3-HD-Despina` (a female voice), but `google_tts.py` never reads it, so the setting does nothing.

**Plan**
- `google_tts.py` reads the voice and style from `.env`: `GOOGLE_TTS_VOICE` (Gemini voice name) and a new `GOOGLE_TTS_STYLE`. The current values stay as the fallback, so nothing changes until `.env` is edited.
- New default style text for documentaries: "a clear, warm female Indian documentary narrator, measured and confident, explaining history to a curious audience, with natural pauses after sentences and a gentle Indian English accent". Myths can keep their own style.
- Make **voice samples** before switching, as with every voice change so far: the same 2–3 lines of the Emergency script read by 4 female Gemini voices (for example Kore, Aoede, Leda, Sulafat; Despina if Gemini offers it). About 1 rupee in total. You pick one.
- After the switch, run `python3 tools/stickman/pace_calibration.py` on the new voice's takes and put its two lines in `.env`. A new voice has a different pace, and the shot planning depends on it (see known issue 1).
- The voice and style are part of the narration cache key, so the next render records new narration: about 15 rupees for a 3-minute episode.

**Decision (2026-12-13): Sulafat.** Five samples were made (Kore, Aoede, Leda, Sulafat, Despina; `storage/episodes/voice-samples/`, same Emergency lines, female documentary style above, normal speed). The user picked **Sulafat** (`female-sulafat.wav`). Set `GOOGLE_TTS_VOICE=Sulafat` and the documentary style in `.env` once `google_tts.py` reads them; keep the rate at 0.85.

**Done when:** `.env` holds `GOOGLE_TTS_VOICE=Sulafat` and the style; one narrated render uses it.

## 2. Female on-screen host

**What we have today:** `DEFAULT_HOST_LOOK` in `tools/animator/src/spec/schema.ts` is a bearded man in a red casual shirt. A topic can override it with `meta.host`. The drawn library already has a `woman` rig, `long` / `bun` / `ponytail` hair, and `sari` / `casual` / `jacket` / `suit` outfits.

**Plan**
- Render 3–4 host options as stills at the desk (for example: woman, bun, cream kurta-style casual top with a maroon accent; woman, long hair, dark jacket; woman, ponytail, sari in muted colours). You pick one.
- Make the chosen look the default `DEFAULT_HOST_LOOK` for documentaries, keeping the desk, framing, gestures and the date-chip and portrait layouts as they are.
- Check the presenter's mouth movement and gestures with the female rig; fix any rig-specific gaps, such as hair through the microphone or the portrait card overlapping her.
- The current host look was approved on 2026-12-12 ("look A"), so this replaces that approval.

**Decision (2026-12-13): host 2.** Four stills were drawn (bun and cream top; long hair and dark jacket; sari with tied-back hair; long hair and maroon top). The user picked **host 2**: `woman`, `long` night hair, `jacket` in `ink` with a `cream` collar, `tan` skin. It is now `DEFAULT_HOST_LOOK`. Long hair on the plain front rig now parts below the chin so the neck shows, and a ponytail shows only its tail from the front. All five gestures in the medium, close and angle framings, a closed mouth, and the portrait card in each framing were checked on drawn stills: no overlaps.

**Done when:** you have picked a host still; the Emergency contact sheet shows the female host in every host shot with no overlaps.

## 3. Framed pictures and footage (Dhruv style)

**The problem:** full-bleed photos and clips fill the screen, so the viewer can't tell what matters. The keyword, credit and caption all fight the picture.

**Plan**
- New default for documentaries: **framed media.** Photos and clips sit in a frame about 78% of the frame width (16:9 inside), centred slightly high, with:
  - rounded corners (about 1.2% of the frame height), a thin dark border and a soft drop shadow;
  - a backdrop of the same picture, blurred and darkened (as the framed photo style already does), or a dark paper texture for clips;
  - the keyword or heading **above** the frame, and the caption and courtesy credit **below** it, never on top of the picture;
  - a slow push-in on the frame itself (about 3% over the shot), not on the picture inside it.
- Full-bleed stays available (`style: "full-bleed"`) for wide atmosphere shots: crowds, a city, a parliament building. At most 1 shot in 4 may be full-bleed; the quality gate warns past that.
- Marks (circles and name tags) and parallax keep working inside the frame. Marks are pinned to the picture inside the frame.
- Portrait cards (one person) stay as they are: a card with a name strip.
- Clips: today `frame: "film"` is a thin border almost the size of the screen. It becomes this frame at 78%.

**Built (2026-12-13), not yet on the Emergency topic.** Framed media is the documentary default in `documentary/MediaFrame.tsx`: the compiler sets photo style `framed` and clip frame `film` unless a topic asks for `full-bleed`, and the quality gate warns when more than 1 picture shot in 4 is full-bleed. The frame is **72%** wide, not 78%: at 78% the credit line under the frame ran into the narration captions. Marks, group labels and parallax are pinned to the picture inside the frame.

**Changed (2026-12-13): footage plays full screen.** Comparing our Emergency render with Dhruv's videos again, the user asked for footage the way Dhruv shows it: full screen, an old-film vignette, and one small "COURTESY:" line in the corner, instead of a small inset on a dark brown card with captions above and below. So clips now default to `frame: "full-bleed"` in documentaries (`compile_topic.frame_media`): the archival grade, an old-film finish (`OldFilmFinish` in `documentary/Photo.tsx`: a heavy oval vignette, light flicker, grain and a faint scratch now and then), the keyword over the picture as on any full-screen shot, and one small credit line in the top-right corner inside the safe area (`CornerCredit`). No caption box is drawn over full-screen footage; a clip's `caption` still feeds the footage search, and `check` only asks for reading time when the clip is framed. Soundbites play full screen too: the lower-third top left, the subtitles fitted into the lower part of the picture inside the safe area. The quality gate's full-bleed rule now counts photos only. `frame: "film"` still puts a clip in the media frame. Photos, pages and portrait cards are unchanged: photos stay framed by default. The Emergency topic, its preview, the Harshad Mehta topic and the footage preview no longer ask for `frame: "film"`.

**Done when:** the Emergency contact sheet shows framed photos and full-screen clips by default, with keywords above and credits below; full-bleed is under 25% of picture shots; the existing photo, marks and parallax tests pass.

## 4. Original-audio soundbites for important speeches

**The idea:** when a beat is about a famous speech (Indira Gandhi's 26 June 1975 radio broadcast, Vajpayee's 1977 victory speech), we play **the real voice from the footage** for a few seconds, with subtitles, instead of our narrator paraphrasing it. Dhruv does this throughout.

**Plan**
- New field on a clip: `audio: "original"`, with `start` and `duration` (4–15 s). That marks it as a **soundbite**:
  - our narration pauses for the soundbite; the music bed ducks out under it;
  - the clip keeps its source audio (today every courtesy clip is muted);
  - subtitles show what is said. The transcript comes from the speech recogniser we already use for alignment (mlx-whisper in `storage/cache/align-venv`); for Hindi speech, Whisper's translate mode gives English subtitles, with the original line shown small above;
  - a lower-third names the speaker and the moment: "Indira Gandhi · radio broadcast · 26 June 1975", plus the courtesy credit;
  - the footage is shown like the rest of the archive footage (full screen with the old-film finish since the change in section 3).
- In the topic, the beat's `say` holds the narrator's lead-in ("This is how she announced it."), and the soundbite follows as its own beat with `say` left empty. The compiler times the soundbite from the clip, not from narration.
- Limits: at most 3 soundbites per episode and 15 s each; one source video at most 20 s in total (the existing courtesy rule).
- Pace gate: soundbites are exempt from the 4.5 s shot limit, but count toward the episode's average.
- Footage for the Emergency episode: Prasar Bharati Archives "1975 – Then PM Indira Gandhi's Broadcast To The Nation" (`zfQ1l6oIrGE`) for the 26 June broadcast; "1977 – Atal Bihari Vajpayee victory rally speech" (`nsJ_dRRvsBI`) for the Janata win.

**Risk to decide:** playing the original audio raises the chance of a Content ID match, because audio fingerprints match more easily than cropped, muted video. The claim risk is already accepted for footage; this extends it to audio. Keeping soundbites short (under 15 s) and few (3 per episode) keeps the risk low.

**Decision (2026-12-13):** the user accepted the higher Content ID risk, at up to 3 soundbites per episode and 15 s each.

**Built (2026-12-13).** `audio: "original"` clips, the narration pause, the music duck, subtitles from the speech recogniser or the topic, and the lower-third are in `tools/stickman/soundbites.py` and `documentary/Soundbite.tsx`. Soundbites now play full screen like the rest of the footage (see the change in section 3): the lower-third sits top left, the courtesy line top right, and the subtitles in the lower part of the picture, inside the safe area. With `frame: "film"` they still sit in the media frame. The Emergency topic has both soundbites (the 26 June broadcast at 0:04 and the Vajpayee 1977 speech at 1:43). Both start times are guesses and the broadcast is assumed to be in English, so both need a listen before a render.

**Done when:** the Emergency episode has the 26 June broadcast as a soundbite with readable subtitles; narration stops cleanly before it and resumes after; the sources record lists it with its exact seconds.

---

## Order of work

| Step | What | Who | Cost |
|---|---|---|---|
| 1 | Read voice and style from `.env`; female voice samples (**done: Sulafat picked**) | Codex for the `.env` reading | samples cost about 1 rupee |
| 2 | Render 3–4 female host stills | Claude | free |
| 3 | You pick a voice and a host | You | — |
| 4 | Framed media as the documentary default; gate rule for full-bleed (**done**) | Codex (worktree) | free |
| 5 | Soundbites: `audio: "original"`, narration pause, subtitles, lower-third (**done**, in the media frame) | Codex (worktree, parallel with 4) | free |
| 6 | Female host as default; rig fixes (**done: host 2**) | Codex | free |
| 7 | Update the Emergency topic: framed shots, 26 June broadcast soundbite, Vajpayee soundbite (**done in the topic**: photos framed except the wide Supreme Court building shot, both soundbites in; contact sheet still to check on the Mac) | Claude or Codex | free |
| 8 | Pace calibration on the new voice; narrated render | Claude, with your OK | about 15 rupees |
| 9 | Update the topic JSON Claude Doc (new fields: `audio`, framed default, female host) | Claude | free |

Steps 4 and 5 can run while you choose the voice and host.

## Decisions needed from you

1. ~~Which female voice~~ **Decided: Sulafat.**
2. ~~Which female host look~~ **Decided: host 2.**
3. ~~Whether to accept the higher Content ID risk of original-audio soundbites~~ **Accepted**, at up to 3 per episode and 15 s each.

## Left for the Mac

- Set `GOOGLE_TTS_VOICE=Sulafat` (and the documentary `GOOGLE_TTS_STYLE`) in `.env`.
- Listen to the two Emergency soundbites and correct their `start` (0:04 and 1:43 are guesses) and `language` (the broadcast is assumed to be English).
- Make the Emergency contact sheet to check framed photos, full-screen clips with the old-film look, the female host and both soundbites.
