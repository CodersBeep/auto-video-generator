# Known issues — Dhruv-style documentaries

Status after the 1975 Emergency episode (`storage/episodes/emergency-1975/emergency-1975.mp4`, 3:38, merged to main in `a495a1a`, 2026-12-13), updated with the fixes on branch `claude/project-thread-1eyzi3`.
Most important first. Reference: Dhruv Rathee, "How Hitler Became a Dictator" (https://youtu.be/HWMCbNsEhBk): 1.9 s average shot, ~85% of frames show a face, ~35% presenter, ~35% footage, ~15% highlighted pages, ~10% annotated photos.

Each item says **Fixed**, **Partly fixed** or **Open**, what changed, and what is still left.

## Breaks renders

1. **Renderer stops on short shots.** **Fixed in code; the pace measurement is left.**
   The planner estimated narration about 20% slower than the real Google voice, so after alignment some ~2 s shots came out too short and `remotion_render.py` raised "needs more reading time before its cut" or "lasts under 1.8s with the aligned voice".
   - Done: `slot_timing.py` moves the cuts between the pictures of one narrated line before anything is raised. A short picture borrows time from its neighbours, cuts land in the gaps between words, the voice is re-sliced from the same take, and words, captions and narration follow the new cuts. The render only stops now when the whole line cannot give every picture 1.8 s.
   - Done: the planner's pace is a setting (`NARRATION_WPM`, `NARRATION_SENTENCE_PAUSE` in `.env`, default 146 words a minute) instead of a constant, and `pace_calibration.py` measures the real pace from the cached Google takes (`storage/cache/tts/*.words.json`) without asking for any narration.
   - Left: run `python3 tools/stickman/pace_calibration.py` on the Mac and put the two lines it prints in `.env`. The default stays at 146 because the authored topics (Emergency included) are timed to it: a guessed 175 made them fail their checks.
2. **Server cannot render this yet.** **Partly fixed.**
   - Done: `episode_job.py pack <topic.json> <job.json>` compiles a topic on the Mac and writes a queue job that carries the compiled episode, the topic, and its photos, depth maps and YouTube clips in the job folder. The server only narrates and renders it.
   - Done: depth maps made on the Mac (`<photo>.depth.png`) travel with the job and are used on the server, which has no torch.
   - Done: courtesy YouTube clips ship inside the job (and their source records with them).
   - Left: build and test the Docker image (Docker could not run where this was fixed), and a real end-to-end server render.
   - Left, your decision: `render.yaml` is still on the starter plan (0.5 GB RAM, 5 GB disk). Pro (4 GB) and a 10 GB disk would raise the Render bill. Rendered videos are already deleted 24 hours after upload (`app.render-cleanup`).
3. **Renders from a git worktree fail.** **Fixed.** `repo_paths.py` finds the main checkout from a worktree, so a worktree uses the main `.env`, narration cache and `align-venv` without links.

## Not automatic yet

4. **Footage picking is manual.** **Partly fixed.**
   - Done: `youtube_search` puts archive channels first (Prasar Bharati Archives, AP Archive, British Pathé, ITN, Reuters, Films Division and others) and skips explainer and commentary channels.
   - Done: without `start`, the compiler samples 90 s of the video at low resolution, finds the shot changes and dark stretches, and starts the clip inside the first clean shot past the opening (`clips.auto_start`). The choice is cached.
   - Left: the writer emitting footage search phrases per beat, skipping anchors, title cards and burnt-in text, and a vision check that the clip matches the line. These need a vision model, so they wait for your call on paid model use.
5. **Photo mark placement is manual.** **Partly fixed.**
   - Done: `photo_marks.review_faces` checks circles against detected faces. It refuses a circle on a one-face portrait, refuses a name tag where no face is found, and moves a circle that sits on a nose or cheek to ring the whole face.
   - Left: the face detector is OpenCV's offline frontal-face detector, which is not installed yet. The check turns on once `pip install opencv-python-headless` is run in the Python the tools use. Without it, marks are placed as written, as before. Profile faces and faces in old newspaper prints may still be missed.

## Look

6. **Average shot is 2.7 s vs Dhruv's 1.9 s.** **Open.** Short shots no longer crash the render (item 1), so shots removed for the voice timing can be put back. The planner can only aim for 1.9 s once its pace matches the real voice (run the calibration in item 1).
7. **Near-black moment** at "Some morning editions never appeared". **Fixed in code; not checked on that render.** A courtesy clip used to go dark once its excerpt ran out while the shot went on. It now holds its last frame with the credit showing. YouTube excerpts with more than 0.4 s of near-black picture are rejected when they are prepared, with the dark seconds named so another start can be chosen.
8. **Channel logos visible** on clips; "Doordarshan" text burnt into the Vajpayee clip. **Partly fixed.** Excerpts from AP Archive, ITN, Reuters and British Pathé are cropped in by 8% on every side, so corner logos fall outside the picture. Text burnt into the middle of a frame is not removed; that needs a different clip or a start time where the text is gone.
9. **Page text still smaller than Dhruv's** on long excerpts. **Fixed.** Pages show about 300 characters (was 420) on lines of up to 36 characters (was 43), and the type can grow to 6% of the frame height (was 5%).
10. **Cartoon host next to real footage** looks mixed. **Open, by decision.** The host stays as it is.

## Risk

11. **Courtesy clips can draw Content ID claims.** **Partly fixed.** Every render with borrowed material now writes `<video>.sources.json` beside the video: each courtesy clip and photo, where it sits in the video, the channel and URL, and for YouTube excerpts the exact seconds used. Footage under a page is now credited in the YouTube description too (it was missed). Left: tracking the claims themselves, which needs YouTube's Content ID data.

## Housekeeping

12. **Topic JSON Claude Doc is out of date.** **Open.** The repo's own references (`JSON_QUEUE_HANDOFF.md`, the `compile_topic.py` docstring) are updated for automatic clip starts, archive-channel search, logo crops, the sources record, shorter pages and `episode_job.py pack`. The Claude Doc itself lives outside the repo and still needs the same changes plus the older ones listed before: `youtube` / `youtube_search` clips, `page` shows, `marks`, host `beside` portraits, `stamp` style `chip`, headline `retrospective`, and the pace and title-card rules.
13. **Animator test "key frames match the references" still fails.** **Partly fixed.**
    - Done: `test_emergency_topic.py` no longer pins exact keywords, the headline's outlet and date, or a planned shot length that only matched the old estimate.
    - Left: the key frames test needs Chrome Headless Shell, which could not be downloaded where this was fixed, so its cause is still unknown. Run `npm test` in `tools/animator` on the Mac and look at `tests/output/*.diff.png`; if the change is intended, update the references with `UPDATE_REFERENCES=1 npm test`.
14. **Dholavira not redone** with the new tools. **Open.** Needs a rewritten topic with pages, marks, numbers and maps, and a narrated render (Google narration uses your quota).
