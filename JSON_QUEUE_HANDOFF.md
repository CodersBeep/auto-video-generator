# Handoff: JSON job queue (decided 2026-12-08)

## Decision

Videos no longer call the Anthropic APIs at render time. Each video is a **fully staged episode JSON**: scenes,
places, actors and camera, in the same shape as `storage/temp/nachiketa/nachiketa-vibrant.episode.json`.
Claude writes it in one session from a trend, or the user writes it, and it is shelved in a folder. The **Java app's
existing scheduler** picks each job up, renders it with the normal engine and uploads it at its scheduled time.

- **Thumbnails are dropped entirely.**
- **The Claude API is not called at render time.** That covers the script, director, vision and YouTube-packaging calls.
- **The only paid call left is the narration voice:** Google Cloud Gemini 3.1 Flash TTS with the Orus voice.
- **The work stays in Java for now**, not in a Python cron. This was the user's choice on 2026-12-08.

## Job file format (proposed; confirm with the user before freezing it)

```json
{
  "publish_at": "2026-12-12T18:00:00+05:30",
  "youtube": {"title": "...", "description": "...", "tags": ["...", "..."]},
  "episode": { "version": 1, "fps": 24, "palette": "aegean", "tradition": "Indian", "format": "story",
               "cast": {...}, "title": "...", "scenes": [...] }
}
```

- **`youtube`** is written in the same sitting as the episode. It replaces `youtube_packaging.metadata`, the Haiku call.
- **`publish_at`** is the time at which the upload may happen. Rendering can happen earlier.

## Folders

`jobs/queued/` → `jobs/rendering/` → `jobs/done/`, or `jobs/failed/` with the render log next to the file.

- Jobs move between folders only by rename (`Files.move` with `ATOMIC_MOVE`), so a job is never picked up twice.
- On startup, `JobRecovery` moves anything left in `rendering/` back to `queued/`.
- Validate each file when it is dropped in, not at render time:
  - the header fields;
  - `npx tsx render.ts check` on the episode, run in `tools/animator`;
  - invalid files go straight to `failed/` with the reason.

## Where things are now (read these first)

**Java**, under `src/main/java/com/youtube/automation/`:
- **`scheduler/AutomaticPublishingScheduler.java`**
  - Polls `app.auto-publish.poll-delay` and starts one render per poll, guarded by `RenderGate`.
  - `dispatchNextRender()` takes the oldest `trend-*` job that is `PENDING` or `SCRIPT_COMPLETED`.
  - `uploadPrivately()` uploads `READY_FOR_UPLOAD` jobs as private, using `job.getTitle()`, `getDescription()` and `getTags()`.
- **`service/pipeline/IllustratedVideoPipeline.java`**, in `renderClaimed()`:
  - Runs `python3 tools/stickman/preview.py <out> --topic <topic> --shots N [--title]`. This is the expensive mode.
  - Afterwards it reads `<out>.shots` (via `readNarration`) and `<out>.scenes.json`, then sets `READY_FOR_UPLOAD`.
  - It also sets `IMAGE_GENERATOR_URL` when images are enabled. Drop that: the user said "no ai backgrounds".
- **`scheduler/TrendingContentIntake.java`** creates `trend-<id>` jobs from YouTube trends on a cron.
  - Keep its trend fetch. It only uses the YouTube Data API, which is free, and it gives topics to write JSONs from.
  - Stop it from feeding the render queue.
- **`entity/VideoJob.java`** already has `title`, `description`, `tags`, `status` and `storagePath`.
  - Add `publishAt`, and the job's source file path if needed.
- Config lives in `src/main/resources/application.yml`, under `app.auto-publish`, `app.trend-intake` and `app.illustrated`.

**Python**, under `tools/stickman/`:
- **`preview.py --episode file.json out.mp4`** already renders a staged episode with no model calls. It was verified on 2026-12-08 with Nachiketa.
- **Gap 1: `--episode` does not run the free code-only finishing passes.**
  - These live in `director.finish_myth_staging`: shot pass, narrated places, flat places, varied places, `toured_rooms`, hero pass and `mood_grades.assign`.
  - For Nachiketa, `director.toured_rooms(episode)` was run by hand before rendering.
  - Decide whether the job writer runs these once when the JSON is made (simpler, and what the user saw), or `--episode` runs them at render time (shelved jobs then pick up engine improvements).
  - Any pass that may call a model must stay out of the render path. Check each one.
- **Gap 2: `--episode` does not write `<out>.shots`, but `IllustratedVideoPipeline.readNarration` requires it.**
  - Either take the narration from the episode JSON in Java, or have `--episode` write the file.
- **Packaging and thumbnails:** `remotion_render.render_episode` ends by calling `youtube_packaging.write(...)` (line ~844).
  - That makes a Haiku call and thumbnail PNGs.
  - Remove the call, or skip it when the job supplies `youtube` metadata. `--no-thumbnails` exists but still asks for metadata.
- **Narration:** Set `GOOGLE_CLOUD_PROJECT` and configure Google Application Default Credentials.
  - Note that the TTS cache (`storage/cache/tts`) was deleted on 2026-12-07.

## Build order

1. **Job format and checker.** A Python `tools/stickman/job_check.py`, or Java, that validates the header and runs `render.ts check`. Add tests.
2. **Folder intake in Java.** A scheduled scan of `jobs/queued/` that validates each file and creates a `VideoJob` (job id from the file name, plus title, description, tags and `publishAt`), then moves the file to `rendering/`.
3. **Render by episode.** `IllustratedVideoPipeline` passes `--job <file>` to the renderer. Fix the `.shots` gap. On success move the file to `done/`, on failure to `failed/` with the log.
4. **Upload at `publish_at`.** `findReadyWithoutUpload` additionally requires `publishAt <= now`. Upload as private, as today, unless the user says otherwise.
5. **Remove** the `--topic` dispatch, the YouTube packaging call, thumbnails and the image-generator environment from the queue path.
6. **Test run:**
   - Drop a job made from `storage/temp/nachiketa/nachiketa-vibrant.episode.json` into `jobs/queued/`.
   - Watch it go from intake to render to `done/`.
   - Check the upload request's metadata without actually uploading: mock it, or use a disabled channel.
   - The Mac must be awake at publish time.

## Rules carried over (see memory)

- **No paid model calls by Claude.** Google Cloud narration in a test render uses the project's quota, so say so before running one.
- **No AI backgrounds, no image model.** Variety comes from the drawn library: rooms, `setting.view`, ornament.
- **Commit only when asked.** Branch off `main` first.

## State of the repo at handoff

- **Branch `feature/vibrant-look`, not merged.** Three commits:
  - `67cab23`: mood grades and colours;
  - `291cb50`: room tours (`places.tour`, `director.toured_rooms`);
  - `ef50d14`: `setting.view` and room ornament.
- All tests pass: 780 Python (`python3 -m unittest discover -p "test_*.py"` in `tools/stickman`) and 213 animator (`npm test` in `tools/animator`).
- **Latest render:** `storage/temp/nachiketa/nachiketa-vibrant.mp4`, brightness 101 and saturation 25. The user said "its good".
- **Next visual step**, queued after this work: draw new places for outdoor stories, such as Yama's court by the river of the dead, a riverside ghat, a forest path and a palace balcony.

## Status 2026-12-08: steps 1–5 built on branch `feature/json-queue` (not committed)

- **Job file:** `tools/stickman/episode_job.py`.
  - `check <job.json>` validates the header and YouTube limits, then runs the animator check.
  - `make <episode.json> <job.json> --publish-at … --title … [--description …] [--tag …]` wraps a staged episode into a job. It writes `*.part` and renames it, so the intake never sees half a file.
  - Tests are in `test_episode_job.py`.
- **Gap 1 decided:** the finishing passes run when the episode is staged; `direct()` already runs `finish_myth_staging`. The render runs no passes, so the job renders exactly what was approved.
- **Gap 2 fixed:** `preview.py --job` writes `<out>.episode.json` and `<out>.shots` from the job. It skips `youtube_packaging`, so there are no Haiku calls and no thumbnails.
- **Java intake:** `scheduler/EpisodeJobIntake`.
  - Every minute it checks `jobs/queued/*.json` and saves a `queue-<name>` `VideoJob` as `PENDING`, then moves the file to `rendering/`. Rejected files go to `failed/` with `<name>.log`.
  - On startup it moves `rendering/` back to `queued/`.
  - A name already rendered is rejected; rename the file to queue the episode again.
- **Folders:** `service/pipeline/EpisodeJobFolders`.
  - `publish_at` is read from the file in `done/`, so the DB schema is unchanged.
- **Render:** `IllustratedVideoPipeline` uses `--job` for `queue-*` jobs.
  - Queued renders use Google Cloud narration and omit the image provider environment.
  - On success the file moves to `done/`; on failure it moves to `failed/` with the render log.
- **Scheduler:** it renders the oldest `queue-*` `PENDING` job and no longer renders `trend-*` jobs. It uploads privately once `publish_at` has passed.
- **Trend intake:** it no longer calls `planTrendIdea`, a model call. It records the raw trend headline and description as `trend-*` topics to write jobs from.
- **Config:** `app.job-queue.*` in `application.yml`; `/jobs/` is gitignored.

## Status 2026-12-11: region maps, stage 3 of the upgrade plan

A map beat is now a full-frame region map drawn by code (`tools/animator/src/documentary/RegionMap.tsx`), not the infographic.

- **Writing one:** `show: {type: "map", view, zoom_from, regions[], pins[], routes[], lines[], heading}`. `view` and `zoom_from` are `world`, `country:India`, `region:Jammu and Kashmir` (a state or province; `region:Punjab, India` settles a shared name) or a box `[west, south, east, north]`; `zoom_from: "previous"` starts on the last map's view. Pins and route ends are gazetteer places (`Srinagar`, `Leh, India`) or `{lat, lon}`. Lines follow a bundled boundary (`{boundary: "Line of control", between: ["India", "Pakistan"]}`, dashed) or run `through` places. Every element takes `at_word` or `at`. Add `style: "glow"` for the satellite look: relief tiles, darkened, with the regions glowing red. `beside: {file | search | clip, caption, at_word}` puts a photo or a short clip on a panel beside a glowing map, cued to its word.
- **Building:** `tools/stickman/maps.py` turns names into outlines and points, frames the camera on the view and everything drawn, cuts a coarse layer for the zoom and a detailed one for where it lands, places country labels clear of what is drawn, and gives each element a start. `compile_topic.py` writes the compact form and checks it; `remotion_render.prepare` builds it; `remotion_render.fit_map` moves elements onto their spoken words after the voice and holds the scene until all of it can be read.
- **Data:** Natural Earth 1:10m (public domain) in `tools/stickman/assets/maps`, rebuilt by `build_assets.py maps`. Borders are Natural Earth's de facto lines; Kashmir follows its default point of view, not India's official map.
- **Example:** `tools/animator/examples/documentary-maps.json` (India from the world; Kashmir with three pins and the Line of Control; a Delhi to Srinagar route), with frame references in `tools/animator/tests/reference/doc-map-*.png`.

## Status 2026-12-11: topic files (version 2), stage 2 of the upgrade plan

A queue job can now be a **topic file**: what is said and what is shown, chapter by chapter and beat by beat, with no staging written by hand. The compiler turns it into a staged episode with code only.

- **Schema:** `tools/animator/src/spec/topic.ts` (zod). `tsx render.ts topic-check <topic.json>` prints the problems, one readable line each with its path, or the topic with its defaults filled in. The manifest's `topic` key describes the format.
- **Compiler:** `tools/stickman/compile_topic.py`.
  - `check <topic.json>` runs the same check as the queue; `compile <topic.json> <episode.json>` writes the staged episode and prints notes on what it chose (a place mapped to the nearest library place, a stand-in for an unbuilt component).
  - Story beats are cut into sentence shots and staged by the director's code-only passes (shot pass, room tours, hero pass, standing figures, mood grades). Chapter and legacy chapters get numbered chapter cards; the end beat becomes the calm question card with the call to subscribe.
  - Stand-ins until stage 4: timeline → timeline infographic, compare → compare infographic, process → steps infographic, quote → the speaker in close-up. Maps are drawn by the region map component (stage 3, below).
  - Overlays (`stamp`, `number`) take `at_word`: the compiler estimates the time, and `remotion_render.fit_overlays` moves them onto the spoken word after the voice, lengthening the line's last shot if they need room. On the first scene they wait for the story title (3 seconds).
  - A beat's `hold` sets the silence after its line (`remotion_render.line_gap`); a chapter's last beat holds 1 second by default.
- **Queue:** `episode_job.py check` and `load` take topic files beside version 1 jobs. `preview.py --job` compiles a topic, renders it, and writes `<out>.youtube.json` with the chapter list from the real chapter start times (listed only when YouTube would show it: three chapters or more, each at least 10 seconds).
- **Server jobs:** `episode_job.py pack <topic.json> <job.json>` compiles a topic on the Mac (where YouTube downloads and torch depth maps work) and writes a version 1 job that carries the compiled episode, the original topic, and its photos, depth maps and clips in the job folder. The server only narrates and renders it; `preview.py --job` keeps the YouTube copy and chapter list from the topic.
- **Java:** `EpisodeJobFolders` reads the header and `publish_at` from `meta` for version 2. `IllustratedVideoPipeline` takes title, description and tags from `<out>.youtube.json` after a render, before moving the file to `done/`.
- **Examples:** `tools/stickman/topics/moon-south-pole.json` (the plan's worked example), `dog-over-paradise.json` (the Yudhishthira myth as beats) and `broken-example.json` (fails with readable reasons).
- **Not run yet:** a full queued → mp4 render of a topic, because the narration uses the Cloud project's quota. The Java tests were written but not run here (Maven could not fetch dependencies offline).

### Courtesy footage and photos

- For a clip, give `youtube` with the 11-character ID and `start` in seconds. `start` is required with a fixed ID (get one from `clips.auto_start`). Use `youtube_search` to find footage by title. For a search, the compiler samples the video at low resolution and starts the clip inside the first clean shot (clear of cuts and dark frames, past the opening). Searches prefer archive channels (Prasar Bharati Archives, AP Archive, British Pathé, ITN, Reuters, Films Division) and skip explainer and commentary channels. Corner logos of AP, ITN, Reuters and Pathé excerpts are cropped out; each render writes `<video>.sources.json` recording which seconds of which video every courtesy clip used. The planned shot length supplies the default `duration`. Use at most 6 seconds per clip and 20 seconds per video per episode.
- Clips are silent and use the existing archival grade. Footage plays full screen by default (`frame: "full-bleed"`), the way Dhruv Rathee shows it: an old-film vignette with light flicker and grain over the archival grade, the keyword over the picture, and one small `COURTESY:` line in the top-right corner, with no caption box (the caption still feeds the footage search). `frame: "film"` puts the clip in the media frame instead (rounded, over dark paper, keyword above and caption and courtesy below). `courtesy` overrides the channel name. If the narration or transition runs past the excerpt, the picture clears to the archival background.
- Photos, board photo items and cutouts accept an English Wikipedia `wikipedia_file` title or a direct image `url` with a `courtesy` name. A Wikipedia credit can use the file's listed artist or an authored `courtesy` name. Use authentic images.
- Courtesy sources appear on screen and under **Courtesy** in the YouTube description. The compiler uses `yt-dlp` and FFmpeg, and caches prepared sections in `storage/cache/footage/`. When wrapping a compiled episode, `episode_job.py make` copies prepared media next to the queued JSON. The render worker reads those assets from `queued/` after the JSON moves to `rendering/`.
- Example topic: `tools/stickman/topics/preview-dhruv-footage.json`.

### Gather facts before drafting a topic

Run from the repository root.

```sh
python3 tools/stickman/facts.py lookup "Rani ki Vav"
python3 tools/stickman/facts.py summary "Rani ki Vav"
python3 tools/stickman/facts.py topic-skeleton "Rani ki Vav" --id rani-ki-vav > /tmp/rani-draft.json
python3 tools/stickman/facts.py check-topic /tmp/rani-draft.json
(cd tools/animator && npx tsx render.ts topic-check /tmp/rani-draft.json)
```

`lookup` accepts a subject name or Wikidata QID. It reports claims by property ID with source links where available, date precision, and measurement units. `summary` gives the English Wikipedia lead and links to individual sections. Both use public Wikimedia APIs and cache successful responses by URL in `storage/cache/facts/`.

`topic-skeleton` writes a version 2 draft with a `Sources:` block and TODO narration. It adds a pin when Wikidata has Earth coordinates and a timeline when it can place at least two dated events. Add any missing evidence, replace the TODOs and the placeholder `publish_at`, and run the full topic check before queueing.

`check-topic` reports numbers in `say` lines that appear among the subject's dates or measurements, and flags the rest for review. A numerical match still needs a source that supports the narration's context and units. The command uses the draft's sources or topic ID to find the subject. Pass `--subject Q7293002` to override that choice. The check is advisory and exits zero.

## Status 2026-12-12: quality gate and contact sheet, stage 7 of the upgrade plan

Every topic is checked for pacing and variety before it is queued, and a contact sheet is saved next to each render.

- **Gate:** `tools/stickman/quality_gate.py`, run on the staged episode a topic compiles to. `check <topic.json>` prints the problems. The rules:
  - every beat lasts at least 3 seconds;
  - no picture sits more than 8 seconds with nothing new appearing in it (a stamp, number or name card over a story shot, or the next pin, step or row of a card, counts as new);
  - the same kind of picture shows at most twice in a row (three maps running, or three medium character shots); chapter cards break a run;
  - every body chapter, and the legacy chapter, shows at least three kinds of picture. Documentary components, overlays and story shot kinds each count; in a myth (a topic with a `tradition`) wide, medium and close shots count too.
- **Audio:** the render mixes the audio once over the whole episode: each narrated line's take is laid on the timeline whole (shots of one line only change the picture), every other voice cut lands on a zero crossing with a 5 ms fade, beds crossfade over 10 ms, and nothing is joined with `concat -c copy`. After the render, `quality_gate.py clicks <video>.audio.json <video>` fails it on any click at a picture cut (`AUDIO_CLICKS=warn` renders anyway), and `quality_gate.py silence <video>.audio.json` warns on any span over 1.5 s with no voice, soundbite or effect before the end card; `check` adds the same warning, from estimated times.
- **Queue:** `episode_job.topic_problems` adds the gate's problems (prefixed `quality gate:`), so the Java intake moves a failing file to `failed/` with the reasons. No Java change.
- **Safe areas and the contact sheet:** `tsx render.ts sheet <episode.json> <prefix>` renders one still per picture at its fullest moment, measures every line of text in the browser, and writes `<prefix>.sheet-N.png` (30 stills a page, each labelled with its time, beat, kind and chapter, with text outside the safe area outlined in red) and `<prefix>.sheet.json`. `quality_gate.py sheet <topic.json> <prefix>` runs it from a topic. `preview.py --job` makes the sheet before narration and stops if any text crosses the safe area, so no narration requests are sent on a bad layout (`--no-sheet` skips it).
- **Examples:** `tools/stickman/topics/great-arc.json` is a sample topic of about ten minutes (its facts need checking before it is published); `tools/stickman/fixtures/gate-bad-topic.json` breaks every rule on purpose. Tests: `test_quality_gate.py`, `tools/animator/tests/sheet.test.ts`.

### Book and article excerpts

Use `show.type: "page"` for a book or article passage. Give `source` as the displayed citation
(up to 160 characters), an optional public `url`, `text` as one paragraph (the page shows about 300 characters in large type, cut around the highlight),
and `highlight` as an exact substring of up to 160 characters. Keep the
highlighted sentence and its neighbours where they fit, with ellipses at cuts. The citation covers the on-screen
excerpt in the fact check. Source any additional numeric claims in `say` through the fact ledger.

- Set `style` to `book` (default), `article`, or `scan` and `mark` to `highlight` (default),
  `underline`, or `redact`.
- Set `at_word` to the word in `say` that starts the sweep. Use the marked phrase in `say` to
  match its spoken cadence. If the phrase is absent, the sweep takes 1.2 seconds per marked line.
  In a multi-picture `shows` beat, `at_word` cues the cut and the page times itself within that slice.
- An inset `photo` takes `{file}` for a Commons title or `{search}` for a licensed image query.
  Give `over_photo` in the same form to centre a smaller aged-paper card on a dimmed photo.
  For a moving background use `over_clip` with the clip's source fields and optional source
  `start`. The clip plays muted behind the card for up to six seconds.
- The page displays a courtesy credit and the compiler adds it to the YouTube description.

See `tools/stickman/topics/preview-dhruv-pages.json` for a book page with an inset, article
redaction, and a card over a photograph.

Use a contemporary `headline` for period news. A later article can set `retrospective: true`
to display a RETROSPECTIVE tag. `style` is `print` (a cutting on a dark desk, the default), `web`, `cover` (a magazine cover on a
wooden table) or `front` (a newspaper front page on the table); `photo` adds a picture to a cover or front page. The topic check warns when an unlabelled headline's date is
more than five years after the latest topic event.

### Chart and facts beats

- Set `show.type` to `chart` with `kind` set to `bar`, `line`, `rank` or `share`. A chart needs a `heading`
  (8 words and 48 characters), a `source` (10 words and 60 characters) and 2–8 `series` points.
  Each point needs a `label` (3 words and 20 characters) and a numeric `value`. Optional `unit`
  (16 characters) describes the scale of the values, and `highlight: true` draws a point in gold.
  Bars and lines follow series order. Ranks reveal in descending value order, so write narration cues in that order.
  A `share` chart is a donut of the parts of one whole, such as vote share: values cannot be negative, slices draw in
  series order, a highlighted slice lifts out and its share counts up in the centre, and a key lists every part.
- Set `show.type` to `facts` with a `heading` (8 words and 48 characters) and 3–5 `items`. Each
  item is a short string or an object with `text` (10 words and 60 characters) and an optional library `icon`.
  Items without an icon display a gold number.
- For either card, use `at_word` to time an individual point or fact to a narration word, or `at` for seconds
  into the beat. Untimed parts share the line. Leave out `over`. The first part must appear within 2.5 seconds,
  with at most 8 seconds between changes.

`tools/stickman/topics/kailasa-ellora-charts.json` shows both cards. The data helper can generate `series`
and `source` from a free World Bank indicator or print Wikidata SELECT binding rows. It caches responses in
`storage/cache/data/`. Choose 2–8 points for a chart and scale the values to match the stated unit.

```sh
python3 tools/stickman/data_sources.py worldbank IN SP.POP.TOTL 1960 2020 --every 10
python3 tools/stickman/data_sources.py sparql query.rq
```

## Status 2026-12-12: edited coverage (cutaways, camera moves, cuts)

A topic's story shots are now edited after staging, so a talking person is not held on screen for a whole line.

- **Topic field:** a story beat with a `subject` or `cast` must name what the picture shows while they talk: `show.about`, a library prop (`sundial`, `telescope`, `notebook`, `monitor`...), an icon (`watch`, `sun`, `scroll`, `mountain`...) or `place`. A few everyday words map to props (`shadow`, `dial`, `yantra` → `sundial`). The schema refuses a missing `about`; the compiler refuses one it cannot draw. All topics in `tools/stickman/topics` have it.
- **Editing pass:** `tools/stickman/coverage.py`, run last by `compile_topic.py` (after overlays are placed). It, in order:
  - puts back a beat's subject or gesture when the sentence-shot pass dropped it;
  - shows a face once per line, for at most 3 seconds, then cuts to what the line is about with the voice continuing; a later shot of the same face becomes a cutaway with the speaker in a small round inset (`scene.inset`), closer each time;
  - changes the size or subject of a shot that would look the same as the one before;
  - gives every story shot a slow camera move (`camera[].move`: in, out, left, right), alternating, sized by its length;
  - cuts between shots in one place (with a short lead of the next picture under the end of the line, `scene.lead`, a J cut), and dissolves where the place or time changes; a writer's transition into a beat is kept;
  - puts full-frame number, process and compare cards over a blurred, darkened still of the chapter's place (`scene.backdrop`) instead of a flat colour.
- **Gate, two new rules:** a face fills the frame at most 4 seconds in a row across shots; every body chapter has at least one moving picture (a number, process, compare, map with pins or routes, a highlighted document, or a story shot with an action or an animated prop). Identical framing in consecutive story shots fails too.
- **Animator:** `moved()` in `engine/camera.ts`, the `sundial` prop (its shadow sweeps the scale), the backdrop under cards (`Episode.tsx`, `documentary/kit.tsx`), and the contact sheet takes two stills of a shot that cuts mid-line (`spec/sheet.ts`). `check.ts` checks a held shot's framing only up to its next cut.
- **Tests:** `tools/stickman/test_coverage.py`, `tools/animator/tests/editing.test.ts`.
