# Plan: video quality, wave 3 (host, pace, clean footage, graphics, packaging)

2026-12-14. Based on a review of the two finished documentaries:
`storage/episodes/ic-814-kandahar/ic-814-kandahar.mp4` (3:29) and
`storage/episodes/india-vs-pakistan/india-vs-pakistan.mp4` (4:40), through their frame sheets and
measurements. The quality bar is still Dhruv Rathee, "How Hitler Became a Dictator"
(https://youtu.be/HWMCbNsEhBk), as in `docs/known-issues.md`.

## Where we are (measured)

| | IC-814 | India vs Pakistan | Reference |
|---|---|---|---|
| Average shot | 3.5 s (64 shots) | 3.8 s | 1.9 s |
| Host share of time | 42% (23 shots) | 47% (31 shots) | ~35%, our target 25% |
| Clips | 37% | 40% | ~35% |
| Pages + photos + maps + other graphics | 21% | 8% (no map) | ~25% annotated photos / pages |
| Chapter + series cards | 6 cards | 6 cards | quick or none |
| Loudness | −14 LUFS, LRA 3.7 | −14 LUFS, LRA 4.4 | −14 ✓ |
| Tara's speaking pace | 178 wpm | | |
| Pace over the whole video | 122 wpm, **65 s of 208 s are not speech** | | |

What works and stays: real archive clips of the right people and places, gold keywords over
footage, IC-814's route maps and its "Demanded vs Paid" compare card, Simla and accession pages,
the loudness.

## Part A: the host

**Problem.** The host fills 42–47% of the time and looks the same in every shot: the same pastel
bookshelf room, pose and mic, framed left or centre. The cuts go host → clip → host → clip all the
way through. The bright cartoon room clashes with the dark, warm archive footage around it.

**Changes.**
1. **Host share at 25% of time, as a check error.** `compile_topic.py` `HOST_SHARE` (line ~1643)
   only warns at 30% of *shots*. Count *seconds*, and raise past 30% of time. The host goes where
   she adds something: the hook, each chapter's opening turn, a cliffhanger line, the final blow
   and the echo ending. A plain fact line gets evidence on screen, not the host.
2. **No strict alternation.** A check that refuses three host → evidence → host flips in a row.
   Evidence runs of 3–6 shots between host shots are normal.
3. **Framings that vary** (`tools/animator/src/host/HostDesk.tsx`): `wide` (today), `medium`
   (waist up, mic edge), `close` (face and shoulders, for the hook and cliffhangers) and `screen`
   (host to one side, the current clip or map playing on a wall screen behind her). The compiler
   picks the framing from the line's role. The same framing never twice in a row.
4. **A room that matches the footage.** A darker "studio night" set: deep navy or walnut walls,
   warm practical lamps, soft vignette, a small map or archive print on the wall. The same warm
   grade as the clips so a cut doesn't jump from pastel to sepia. Keep today's room as an option.
   **Owner picks from stills** before any render (2–3 variants).
5. Keep the lip sync, gesture variety and signs of life from `plan-host-natural-narration.md`.
   Re-check after the framing change that the close framing shows the mouth movement clearly.

**Done when.** On a re-render of IC-814: host ≤ 30% of time, no three-flip alternation, at least 3
framings used, and the owner approves the room from stills.

## Part B: pace

**Problem.** Shots average 3.5–3.8 s against 1.9 s. Most lines get a single picture. A third of
the running time has no narration: Tara talks at 178 wpm but the video runs at 122 wpm.

**Changes.**
1. **Find the 65 s of non-speech.** Break it down from `ic-814-kandahar.audio.json` (speech
   intervals) against `episode.json`: chapter and series cards, `hold` after lines, the end card,
   gaps at cuts. Write the numbers in this doc before changing anything.
2. **Trim the holds.** Chapter cards ≤ 1.2 s or narrated over; series card once, ≤ 1.5 s;
   line `hold` ≤ 0.25 s except on a cliffhanger or the final blow (≤ 0.8 s). Target: non-speech
   under 15% of the running time.
3. **Calibrate the planner to Tara.** `pace_calibration.py` only reads Google takes
   (`storage/cache/tts/*.words.json`); it reports "not enough aligned narration" for IC-814. Teach
   it the ElevenLabs takes (their word timings), then set `NARRATION_WPM` and
   `NARRATION_SENTENCE_PAUSE` in `.env` from the measured values (about 178 wpm).
4. **2–3 pictures per line.** With the pace right, the planner aims for 1.9–2.4 s shots. A line
   longer than about 4 s gets a second picture (a different clip, a mark on a photo, a keyword
   punch-in, a map move). `slot_timing.py` already moves cuts into word gaps, so the 1.8 s floor
   holds.
5. Topic guide: one beat = one line of 8–14 words with 2 pictures. Update the Claude Doc too.

**Done when.** IC-814 re-render: average shot ≤ 2.4 s, non-speech ≤ 15%, no render stop.

## Part C: clean footage

**Problem.** Clips carry text that isn't ours: "Subscribe, follow & like our page" on the Nehru
clip (India vs Pakistan 0:43), "Vintage Pakistan" and "Menimoona Joya" watermarks, a stray
"MAY 11, 1998" over Vajpayee. Many sources are blurry 240–360p, scaled to 1080p and then muddied
further by the warm grade.

**Changes.**
1. **Frame-sheet rules while pinning clips by hand** (footage stays hand-picked): reject a clip
   with burnt-in text, subtitles or a watermark in the part we use; prefer another start or another
   source. Add these rules to the topic guide.
2. **Text check before render, free and local.** Sample 3 frames per prepared excerpt and run an
   offline OCR (Tesseract or Apple Vision through a small Swift CLI). Any text outside the corners
   fails the check with the clip, the seconds and the words found. An allowlist for text we want,
   such as a newspaper on screen.
3. **Resolution floor.** Refuse sources under 360p; warn under 480p. Below 720p, show the clip
   inside a `MediaFrame` (framed TV/archive screen on a backdrop) instead of full bleed, so
   softness reads as archive, not as a bad upscale.
4. **Grade per clip.** Measure each excerpt's brightness and contrast and lift flat or dark clips
   before the warm grade (auto levels, gentle unsharp), so the grade doesn't sink them.
5. **Cover what can't be avoided.** A `blur` or `crop` box per clip in the topic JSON for a logo
   or caption we have to keep.

**Done when.** No foreign text in any frame of the next render (OCR clean), no full-bleed clip
under 720p, and the owner sees no watermark in the frame sheets.

## Part D: graphics

**Problem.** India vs Pakistan is a story about borders and has no map. Graphics are 8% of it.
Silhouette name cards (black head on navy) look like placeholders, even for people whose real
photos exist (Masood Azhar, Omar Sheikh, Mushtaq Zargar).

**Changes.**
1. **A graphic in every chapter is not enough. One in every 4–5 shots**, as a check: maps,
   annotated photos (`marks`), pages, number reveals, compare, process, timeline.
2. **Maps for every place-based chapter.** `MapRelief`/`RegionMap` today. Add: a border line that
   draws itself (Radcliffe Line, LoC), a shaded region that changes hands over time, a zoom from
   country to place with a typed label, and front lines with arrows (1947, 1965, 1971, Kargil). The
   HyperFrames registry (`~/.claude/skills/hyperframes-registry`) has map overlays and camera moves
   to use as design references, rebuilt in our Remotion components, not as a second renderer.
3. **Brighter first maps.** The two opening maps in IC-814 are too dark. Set a minimum
   brightness for maps (measured with signalstats, as in `vibrance-and-variety`).
4. **Real faces in name cards.** A face photo (Commons/Openverse, or a courtesy still from a clip)
   comes first, the silhouette only when there is none. Silhouette card restyle: lighter warm
   background, a paper texture and the gold ring, so it doesn't read as missing.
5. **Annotated photos.** Use `marks` (circle, arrow, name tag) on group photos and documents; one
   per chapter at least. Turn on the face check: `pip install opencv-python-headless`
   (known-issues item 5).
6. **Timeline strip.** For multi-war stories (India vs Pakistan): a strip 1947 → 1965 → 1971 →
   1999 → 2025 that returns at each chapter with the current year lit.

**Done when.** Next topic: graphics ≥ 20% of time, every geography chapter has a map, no
silhouette where a photo exists, at least one annotated photo per chapter.

## Part E: packaging

**Problem.** All chapter cards are the same dark red card; the series card repeats. IC-814 ends on
a flat orange text card with no final picture and no hook to another video. YouTube copy and
thumbnails are made by hand from scratch.

**Changes.**
1. **Chapter cards that vary.** Three styles: over footage (title over the first clip of the
   chapter, darkened), on a map (title over the chapter's place), and today's dark card. The
   compiler rotates them; each ≤ 1.2 s (part B).
2. **Ending.** The echo line over the strongest picture of the video (not a text card), then a
   5–8 s end screen safe area for YouTube's end-screen elements, with a spoken line pointing to the
   next video.
3. **YouTube copy.** Use `/youtube metadata` (claude-youtube skill) for title variants, description,
   chapters (from our chapter cards' real timestamps), tags, cards and end screens. Keep the rules:
   no words like "terrorists" in titles or thumbnails; credits from `<video>.sources.json`.
4. **Thumbnails stay hand-made**, no silhouettes. Add a PIL template (photo, dark grade, the
   yellow strip of 2–4 words, a red arrow or circle) so each one takes minutes. Use
   `/youtube thumbnail` for 3 variants to pick from.

**Done when.** IC-814 re-render ends on a picture and an end-screen space, chapter cards use at
least 2 styles, and its upload package comes from `/youtube metadata`.

## Order and cost

1. **B1–B2** (non-speech breakdown, trims) and **C1** (frame-sheet rules): small, no money.
2. **A1–A2** (host share in seconds, no alternation) and **D1, D4** (graphic density check, real
   faces in name cards).
3. **A3–A4** (framings, new room): owner picks from stills before any render.
4. **B3–B4** (calibration for ElevenLabs takes, 2–3 pictures a line).
5. **C2–C5** (OCR check, resolution floor, per-clip grade, cover boxes) and **D2–D3, D5–D6** (maps,
   brightness, marks, timeline strip).
6. **E1–E4**.
7. **Test render:** IC-814 again (about 1,000 ElevenLabs credits), compared side by side with the
   current render and the reference; numbers in the table above re-measured.

No paid API calls. The only spend is ElevenLabs credits for test renders, on request.

## Built (Dec 14, 2026, branch claude/project-thread-hkm6f7)

Everything that runs without a render or a paid call is built and tested. The owner picked the Walnut room
from the stills (`/mnt/project-files/wave3-host-room-stills/`); graphics stills are in
`/mnt/project-files/wave3-graphics-stills/`. The topic guide has a "Wave 3 additions" section.

- **A1–A2.** The writer's check counts the host's seconds (a problem over 30%, 25% the aim), a run of
  strict host/evidence alternation, and a run of more than five shots without a graphic.
- **A3–A4.** A host shot with no framing gets one from its line's role (close, wide, medium, or `screen`: the last
  picture on the wall screen behind her). Three darker rooms; Walnut is the default.
- **B1.** `pace_report.py` splits the silent time by cause from a render's `audio.json` (which now names its
  scenes), or estimates it from a topic. IC-814 estimated from its topic after B2: 209.7 s, speech 173.0 s,
  silent 31.6 s (16% before the end card; chapter cards 3.6 s, holds 10.2 s, pauses inside lines 17.5 s).
  The 65 s figure came from the real audio; re-measure on the Mac after a render.
- **B2.** Holds 0.25 s, cliffhanger 0.75 s, final blow 0.8 s; chapter cards 1.2 s; series card 1.5 s.
- **B3.** `pace_calibration.py` reads ElevenLabs takes in pieces, run by run against the script.
- **B4.** A documentary line past 4 s gets a second picture; the check notes one with nothing to cut to.
- **C1.** Frame-sheet rules are in the topic guide.
- **C2.** Tesseract reads 3 frames of each prepared excerpt; text outside the corners is a problem, with
  `text_ok` for wanted words. Apple Vision was not built.
- **C3–C5.** Under 360p refused, under 480p noted, under 720p framed; flat or dark excerpts lifted before the
  grade; `cover` blur or crop boxes per clip.
- **D1.** The graphic-density check (more than five shots without one).
- **D2–D3.** Regions with `side` and `changes_hands`, `fronts` with arrows, a typed `place_label`; a brighter
  satellite base and lighter vignette; `quality_gate.py maps` checks map frames stay above luma 95.
- **D4.** Name cards use a real face photo (searched by name, kept only with a clear face), or a chosen `face`;
  the silhouette is the fallback, restyled. The face check needs OpenCV 4 (`opencv-python-headless<5`);
  OpenCV 5 dropped the face detector, so on 5 the check is off.
- **D5.** The check notes a body chapter with no marked photo, and a chapter that names places with no map.
  Marks themselves are still written by hand.
- **D6.** `meta.timeline_strip` and a chapter `year`: a strip along each chapter card with that year lit.
- **E1.** Documentary chapter cards rotate between over the map, over the first picture and dark;
  `card_style` fixes one.
- **E2.** The ending holds the closing line over the last photo or clip of the final chapter, then about 7 s of
  clear end-screen space (a WATCH NEXT frame left, the channel mark right) while the voice points to the next
  video. `meta.end_screen` picks the picture, the next title or the line, or turns it off.
- **E3.** The `/youtube` skill isn't available where this was built, so the render writes its own upload sheet,
  `<video>.upload.txt`: title options (`meta.upload.titles`), the description with chapters from the real
  chapter-card times, tags, thumbnail words and when the end screen starts. Titles and thumbnail words with
  words like "terrorist" are refused.
- **E4.** `thumbnail.py`: a photo, a dark grade, a yellow strip of 2–4 words and a red ring or arrow, 1280x720.
  Three `/youtube thumbnail` variants were not made (no skill here).

**Left for the Mac**
1. `brew install tesseract` and `pip install "opencv-python-headless<5"`.
2. After the next render: `python3 tools/stickman/pace_report.py <video>.audio.json` for the real silent time,
   then `pace_calibration.py` and the `NARRATION_WPM` / `NARRATION_SENTENCE_PAUSE` lines it prints into `.env`.
3. `python3 tools/stickman/quality_gate.py maps <video>.episode.json <video>.mp4` on the render.
4. The test render (step 7 above, ElevenLabs credits) and the owner's side-by-side look.

## Open questions for the owner

1. Host room: a new darker room, or keep today's room and only add framings? (Stills first.)
2. Host share: 25% of time is the target. Is that too little?
3. Which re-render: IC-814 (known script, easy to compare) or India vs Pakistan (needs maps most)?
4. OCR: Tesseract (`brew install tesseract`) or Apple Vision through a small Swift tool?
5. End screen: which video should the ending point to?
