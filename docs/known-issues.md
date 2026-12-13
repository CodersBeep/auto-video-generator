# Known issues — Dhruv-style documentaries

Status after the 1975 Emergency episode (`storage/episodes/emergency-1975/emergency-1975.mp4`, 3:38, merged to main in `a495a1a`, 2026-12-13).
Most important first. Reference: Dhruv Rathee, "How Hitler Became a Dictator" (https://youtu.be/HWMCbNsEhBk): 1.9 s average shot, ~85% of frames show a face, ~35% presenter, ~35% footage, ~15% highlighted pages, ~10% annotated photos.

## Breaks renders

1. **Renderer stops on short shots.** The planner estimates narration about 20% slower than the real Google voice. With ~2 s shots there is no slack, so after alignment some shots are too short and `remotion_render.py` raises "needs more reading time before its cut" or "lasts under 1.8s with the aligned voice". The Emergency render needed four re-runs and hand edits to the topic.
   Fix: borrow time from the neighbouring shot instead of failing, and calibrate `speech_seconds` / the pace gate to the real voice.
2. **Server cannot render this yet.**
   - Docker image not built or tested with the new code.
   - No torch on the server, so no depth maps / 3D parallax (make depth maps on the Mac at queue time and ship them in the job).
   - Courtesy YouTube clips must ship inside the queued job; untested end to end.
   - `render.yaml` is on the starter plan (0.5 GB RAM); this episode is 270 MB. Suggested: Pro (4 GB RAM) and a 10 GB disk, or delete videos after upload.
3. **Renders from a git worktree fail** unless `.env` and `storage/cache/align-venv` are linked in from the main checkout.

## Not automatic yet

4. **Footage picking is manual.** For the Emergency topic, Codex chose YouTube start times by looking at frames (~40 minutes). Needed: the writer emits footage search phrases per beat; code prefers archive channels (Prasar Bharati Archives, AP Archive, British Pathé, ITN, Reuters, Films Division), skips explainer channels, finds scene cuts, skips anchors / title cards / burnt-in text, takes a clean 3–6 s piece, and a vision check confirms the clip matches the line.
5. **Photo mark placement is manual** (coordinates read off the `compile_topic.py marks` grid). Circles landed on noses and cheeks, and JP / Morarji Desai could not be confirmed in one newspaper photo, so their labels were removed. Needed: face detection or a vision check before any name tag is shown; never circle single-face portraits.

## Look

6. **Average shot is 2.7 s vs Dhruv's 1.9 s.** Shots were removed to fit the real voice timing (see 1).
7. **Near-black moment** at "Some morning editions never appeared" (dark clip or transition).
8. **Channel logos visible** on clips (AP, ITN); "Doordarshan" text burnt into the Vajpayee clip.
9. **Page text still smaller than Dhruv's** on long excerpts.
10. **Cartoon host next to real footage** looks mixed. The host stays as it is by decision; noted only.

## Risk

11. **Courtesy clips can draw Content ID claims** (AP Archive claims often). Accepted risk, but there is no per-upload record of which clips came from where, and no tracking of claims.

## Housekeeping

12. **Topic JSON Claude Doc is out of date**: missing `youtube` / `youtube_search` clips, `page` shows, `marks`, host `beside` portraits, `stamp` style `chip`, headline `retrospective`, and the new pace and title-card rules.
13. **Animator test "key frames match the references" still fails** (it failed before this work). `tools/stickman/test_emergency_topic.py` is pinned to this one episode (exact keywords, headline) and is brittle.
14. **Dholavira not redone** with the new tools. Ancient topics have no footage, so they need pages, marks, numbers and maps instead of a photo slideshow.
