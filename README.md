# Auto Video Generator

This Java 21 Spring Boot backend turns a supplied script and scene media into a narrated MP4. SQLite or MySQL stores job and scene records, and the local filesystem holds scripts, media, narration, and rendered files.

## Implemented

- Create a video job, upload a script, and upload local scene media. `POST /api/v1/video-jobs/compose` creates a job with supplied or generated narration.
- Generate a narration script from a topic. Use the script-only route to review the result, or omit the script from compose to generate it before uploading scene media.
- Start rendering with `POST /api/v1/pipeline/{jobId}/process` and check progress with `GET /api/v1/video-jobs/{jobId}`.
- Split the script into scenes, generate narration with Google Cloud Text-to-Speech, and render `final.mp4` with FFmpeg. The renderer supports subtitles, background music, and an opening hook.
- Track pipeline stages and record failures. A successful render marks the job `READY_FOR_UPLOAD`.
- Upload an existing render privately to a verified YouTube channel and persist the returned video ID. Verified with a live render from a supplied script and local scene images.

- Automatic rendering and private uploading can be enabled for jobs with a script and scene media.

## Still pending
- Publishing at a future date, public releases, and upload cancellation are pending.
- Reconciliation of uncertain uploads is pending.

## Architecture

The Spring Boot app stores jobs and uploads in SQLite or MySQL and writes media to local storage. Trend intake creates a topic job. With automatic publishing enabled, the scheduler runs the bundled Python code-drawn animation renderer for trend jobs, saves the generated narration and MP4 on the persistent disk, then uploads the result privately to the configured channel. Manually prepared jobs continue through the Java pipeline after scene media are uploaded.

The publishing worker claims an upload, uses the channel’s OAuth credentials, and saves the YouTube video ID. An uncertain upload requires reconciliation before retrying. The cleanup worker clears generated media after the configured retention period.

## Configure narration

Set `GOOGLE_CLOUD_PROJECT` in `.env` and configure Google Application Default Credentials. For local development, run `gcloud auth application-default login`. Narration uses Gemini 3.1 Flash TTS on Google Cloud with the Orus voice and the delivery prompt from the Everest episode. Illustrated renders use Whisper for word timing. On local machines, set it up using the [animator README](tools/animator/README.md).

### Local narration with Prakriti

Set `NARRATION_ENGINE=prakriti` and `NARRATION_WPM=182` in `.env` for automatic CPU narration with Vaidehi. Set
`NARRATION_ENGINE=google` or leave it unset to use Gemini. `PRAKRITI_VOICE` defaults to Vaidehi, and
`PRAKRITI_DEFAULT_TONE` defaults to `calm`.

The local interpreter defaults to `storage/cache/prakriti-venv/bin/python`. Set `PRAKRITI_PYTHON` to use another
Prakriti virtualenv. To provision a new machine, install espeak-ng and use Python 3.10–3.12. Create the virtualenv,
install the pinned package, and populate the model cache once before rendering.

```sh
python3.11 -m venv storage/cache/prakriti-venv
storage/cache/prakriti-venv/bin/python -m pip install 'prakriti-tts @ git+https://github.com/anand34577/prakriti.git@ceb053900777f357e82fb896eb62319d1a8ca38d'
storage/cache/prakriti-venv/bin/python -c 'from prakriti.tts import Prakriti; Prakriti.from_pretrained(device="cpu")'
```

The Docker image uses Ubuntu Jammy's Python 3.10, a separate virtualenv with CPU-only PyTorch, and weights cached
during the build. Prakriti reads its model offline during renders.

Topic beats can set `tone` (`neutral`, `calm`, `serious`, `empathetic`, `surprised`, `fear`, `sad`, or `whisper`),
`intensity` (0–1), and `pace` (`slow`, `normal`, or `quick`). By default the cold open and each chapter's final
beat use serious at 0.7 and slow, the closing question uses calm at 0.6 and slow, and other beats use
`PRAKRITI_DEFAULT_TONE` at 0.4 and normal. Recompile a topic to apply a new default to its compiled scenes.

Vaidehi read the same 72-word English passage at each pace with calm delivery and intensity 0.4. The measurements
exclude silence inserted between lines.

| Pace | Speed | Measured WPM |
| --- | --- | --- |
| Slow | 0.86 | 173.7 |
| Normal | 0.92 | 181.9 |
| Quick | 0.98 | 188.9 |

## Generate scripts from a topic

Set `SCRIPT_GENERATION_API_KEY` and `SCRIPT_GENERATION_MODEL` in your local `.env` for your Chat Completions provider. Set `SCRIPT_GENERATION_TOKEN` to a separate secret for calling the generation routes. The default endpoint is OpenAI Chat Completions. Set `SCRIPT_GENERATION_ENDPOINT` to use another compatible endpoint. [Chat Completions API reference](https://developers.openai.com/api/reference/resources/chat)

```sh
curl -X POST http://localhost:8080/youtube-automation/api/v1/video-jobs/generate-script \
  -H "X-Script-Token: $SCRIPT_GENERATION_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"topic":"How to build a consistent morning routine"}'
```

This creates a job and returns the saved script. To compose a job with your own narration, send `{"job":{"topic":"A daily walk"},"script":"Step outside."}` to `POST /api/v1/video-jobs/compose`. Upload images or clips as multipart `files` to `POST /api/v1/video-jobs/{jobId}/images` before processing. The illustrated CLI draws its own frames.

## Prepare jobs from YouTube trends

Set `YOUTUBE_API_KEY`, and the script provider key and model in your local `.env`. Set `TREND_INTAKE_ENABLED=true` on one app instance. By default it runs daily at 03:00 UTC, searches technology, science and history, internet and pop culture, and business topics available in India, and prepares up to one scripted job per run. Change the query, region, or schedule using the `TREND_INTAKE_*` settings in [.env.example](.env.example).

The scheduler compares videos published in the last 72 hours using average views per hour since publication. It uses a 12-hour minimum denominator for very new uploads. The script provider uses the selected headline and description to pitch a new angle and title. This is a snapshot-based signal of audience interest. Set `TREND_INTAKE_QUERY` to one to four comma-separated search groups, using `|` for alternatives within a group. The source video ID becomes part of the job ID, so repeated polls reuse the same job. If an incomplete job reappears in search results, the scheduler can resume its preparation. Trend jobs are rendered automatically by the bundled Python animation tool and uploaded privately when automatic publishing is enabled. `ILLUSTRATED_SHOTS` controls the number of generated shots (default 10). [YouTube search API](https://developers.google.com/youtube/data/reference/rest/v3/search/list)

## Try a private upload

1. Enable the YouTube Data API in your Google Cloud project and provision an OAuth client and an offline refresh token for the target channel. Request both `https://www.googleapis.com/auth/youtube.upload` and `https://www.googleapis.com/auth/youtube.readonly` so the app can upload and verify the channel. [YouTube OAuth guide](https://developers.google.com/youtube/v3/guides/authentication)
2. Set `YOUTUBE_CLIENT_SECRETS` to the downloaded OAuth client JSON and place the raw refresh token in `$YOUTUBE_CREDENTIALS_DIR/<channelId>.refresh-token`. Set `YOUTUBE_UPLOAD_TOKEN` to a separate secret for accessing the app's upload endpoint.
3. With the app running and an existing job at `READY_FOR_UPLOAD`, use the job ID and target YouTube channel ID below.

```sh
curl -X POST http://localhost:8080/youtube-automation/api/v1/uploads \
  -H "X-Upload-Token: $YOUTUBE_UPLOAD_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"jobId":"YOUR_JOB_ID","channelId":"YOUR_CHANNEL_ID","title":"Private upload test"}'
```

The request waits for YouTube to respond. A successful response includes `UPLOADED` and the YouTube video ID. Check an attempt with `GET /api/v1/uploads/by-job/{jobId}` using the same header. If a transfer ends with an uncertain outcome, the upload stays `UPLOADING` and blocks another attempt for that job and channel. Check YouTube Studio to determine whether the video arrived. Automated reconciliation is planned for the next milestone.

## Local render cleanup

The background worker clears generated audio and video 24 hours after a confirmed YouTube upload and marks the job `COMPLETED`. It keeps the uploaded video, the database record, the script, and source scene media. If another upload is pending, scheduled, or in progress for the same job, cleanup waits. Set `RENDER_CLEANUP_RETENTION` to change the delay or `RENDER_CLEANUP_ENABLED=false` to disable cleanup.

## Automatic private uploads

Set `AUTO_PUBLISH_ENABLED=true` and `AUTO_PUBLISH_CHANNEL_ID` to the channel ID in your local `.env`. The worker checks every 30 seconds by default. It generates code-drawn episodes for discovered trend topics, saves their narration and MP4, then uploads them to YouTube privately. Manually prepared jobs with a script and scene media still use the Java renderer. The video ID is recorded against the job, and saved upload records are skipped on future polls.

A failed or uncertain upload needs review before another transfer. Unclaimed jobs survive a restart. Scheduled public releases are still pending.

## Render reliability

One render runs at a time; others wait their turn. FFmpeg, ffprobe, Google Cloud narration and the Python renderer each run with a timeout that stops the whole process tree.

A recovery worker runs every 10 minutes. A job left in progress with no update for `RECOVERY_STALE_AFTER` (default 2h, which must exceed `ILLUSTRATED_TIMEOUT`) is marked `FAILED`. This usually happens after a restart mid-render. A failed trend job returns to `PENDING` after `RECOVERY_TREND_RETRY_AFTER` (default 3h) while it is younger than `RECOVERY_TREND_RETRY_WINDOW` (default 12h). With the defaults, a trend gets at most four attempts, and each retry resumes from its saved shot plan. Set the window to `0` to stop retries, or `RECOVERY_ENABLED=false` to turn recovery off. Manually prepared jobs stay `FAILED` until you process them again.

## SQLite for a single worker

Set `SPRING_PROFILES_ACTIVE=sqlite` to run without a database service. The app creates and validates its schema at startup. It defaults to `youtube-automation.sqlite` inside `STORAGE_BASE_DIR`. Set `SQLITE_DB_PATH` to override the filename, with an existing parent directory.

For Render, attach a persistent disk to a single background worker. With a mount at `/var/data`, use these settings. The database and its WAL files then share the same persistent disk as the media. [Render persistent disks](https://render.com/docs/disks)

```dotenv
SPRING_PROFILES_ACTIVE=sqlite
STORAGE_BASE_DIR=/var/data
SQLITE_DB_PATH=/var/data/youtube-automation.sqlite
```

The worker uses WAL mode, foreign key checks, and a single pooled connection. Rendering and narration run outside database transactions. Cleanup removes generated files after a confirmed upload and retains upload history for duplicate prevention. MySQL remains available through the existing `local` profile and `DB_*` settings. Selecting SQLite opens a separate database file. Import any MySQL history you want to keep before switching an existing deployment.


## Ten-shot character animation test

From the repository root, run the station shortcut story with Java 21, Python 3.9+, FFmpeg and ffprobe on PATH, and Google Cloud narration configured.

```sh
python3 -B tools/stickman/preview.py storage/temp/station-shortcut/final.mp4 \
  --scene-plan tools/stickman/station-shortcut.scenes.json
```

The JSON file holds one narrated beat per shot. Edit the background, light, camera, focal prop, cast, acting or overlay to try another cut. An optional `extra_props` array places objects using normalized `x` and `y` coordinates and a `scale` multiplier. Google Cloud supplies the audio, and local alignment provides word timings. Java draws the frames, and FFmpeg ducks the synthesized music under speech and normalizes the final mix.

For a new topic from the running app, use `--auto-topic --shots 10` in place of `--scene-plan …`. General character episodes save their editable scene records beside the shot list. Woodland episodes use their existing renderer.

The planner chooses a visual pack from the topic. A pack is a JSON file in [tools/stickman/packs](tools/stickman/packs/README.md) listing the shots, props, settings, planner prompts and editorial rules for a family of topics. Pass `--pack <id>` with `--topic` or `--auto-topic` to choose one explicitly. Each video also gets a format (question-and-answer explainer, numbered list, myth versus fact, story or how-to) chosen to fit its English title; pass `--format <id>` and `--title <text>` with `--topic` to set them. Scenes can also use any of 1,570 bundled icons, full-frame infographics (timeline, bars, steps, compare, map and stat), and full-frame scenes of the topic itself: costumed characters (kings, farmers, astronauts, a young woman in a white robe...) and icons in one of nine drawn settings such as ancient, space or village. Run `python3 -m unittest test_editorial test_packs test_graphics test_review test_formats test_characters` in `tools/stickman` to check the packs, icons and graphics against what the Java renderer can draw.
