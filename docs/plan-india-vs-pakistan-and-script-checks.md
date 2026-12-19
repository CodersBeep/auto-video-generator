# Plan: finish the India vs Pakistan topic, and stop weak scripts from passing check

Dec 13, 2026. Written for the agent that picks this up. Read `docs/topic-guide.md` first.

## Background

The owner had ChatGPT write `tools/stickman/topics/india-vs-pakistan.json`. The structure was right, but it failed in four ways:

- **Weak script.** It opened on a date line and listed events year by year. It named no people and gave no numbers, the hook's question was never answered, and it ended on a moral.
- **History gaps.** It left out what started each war (the 1947 raid, Operation Gibraltar, the 1971 crackdown, the Kargil intrusion), and it stopped at 2021.
- **Bad facts list.** A Partition fact cited a page about 1965. The `subject` was plain text, not a Wikidata id.
- **Failed `check`.** Seven searches found nothing, and six shots broke the timing rules.

The cause: GPT cannot run `yt-dlp`, the speech transcriber or `check`, so it guessed everything. The checker also missed most of these faults, because it tests numbers and timing, not the script's shape.

Claude has already rewritten the file (part 1 below). Parts 2–4 change code and docs.

## Part 1: finish `india-vs-pakistan.json` (topic only, no code)

**State.** The file in the repo is the new version, still unchecked and uncommitted:

- 30 beats, about 465 words.
- Arc:
  - **Hook:** India froze the Indus Waters Treaty in April 2025, then Operation Sindoor struck.
  - **Midnight's Border:** 1947, from Nehru's speech to the accession of Kashmir.
  - **The Breakup:** 1965, Tashkent, 1971 and Simla.
  - **The Bomb:** the 1998 tests and Kargil.
  - **The Last Thread:** attacks after Kargil, Pahalgam, the treaty frozen, Sindoor, then the answer: the question of 1947 was never settled.
  - **End:** "born on the same night… same rivers… same unanswered question."
- Every number is in `facts`, with a source that was opened (Wikipedia articles, the MEA briefing of 23 Apr 2025, the PIB Sindoor release).
- **Two soundbites, checked word by word with faster-whisper:**
  - Nehru, `VnxirE62Yd8` (Prasar Bharati Archives), start 27.7, 8.1 s: "At the stroke of the midnight hour…"
  - Vajpayee, `xFuUKVxHOX0`, start 28.8, 12.2 s: "Today, at 15:45 hours, India conducted three underground nuclear tests in the Pokhran range."
- **Clip starts:** fixed YouTube clips got their `start` from `clips.auto_start` (the code's own clean-shot finder). When a video is used twice, the second use starts 9 s later.

**Last `check` result.** One problem: `beat split-kashmir-picture-2 show.youtube_search (Kashmir ceasefire line United Nations observers 1949): no relevant footage with time left in the 20-second per-video budget`.

**Steps**

1. Fix the problem above. Replace that `youtube_search` with a fixed id, for example `TU5gN2zslCc` (British Pathé, "Britons Evacuated From Kashmir", 1947), and get its `start` from `clips.auto_start`. Or swap it for a photo with a keyword.
2. Run `python3 tools/stickman/compile_topic.py check tools/stickman/topics/india-vs-pakistan.json` again and repeat until `"problems": []`. The check stops at the first kind of error, so expect a few more rounds of timing problems. Fix them with the table in the guide.
3. Trim the narration to 450 words or fewer. Good places to cut: `tashkent`, `the-answer`, `sindoor`.
4. **Check the footage by eye.** The auto starts were never looked at. For each fixed clip, grab one frame at `start + 1` with ffmpeg and look at it. Swap any shot that shows a title card, an anchor or the wrong subject. Check these first:
   - `kTy0K_qDS5A`, the Huntley film of the treaty signing
   - `Xv_E94FaNus`, "River Indus" from British Movietone
   - `8CCE1t2TB1c`, Mumbai 2008
   - `aeCuP7QAsyM`, Pahalgam
5. **Stop there.** The narrated render is paid (Gemini voice, about ₹15) and the owner starts it with:

   `IMAGE_GENERATOR_URL= python3 tools/stickman/preview.py storage/episodes/india-vs-pakistan/india-vs-pakistan.mp4 --job tools/stickman/topics/india-vs-pakistan.json`

   Use `--job`, not `--episode`. `--episode` makes a paid packaging call.
6. Commit the topic on a branch. Leave `storage/episodes/` and `.claude/handoffs/` out.

## Part 2: script-shape checks in code (Codex, in a worktree)

The guide's "Script structure" and "Episode shape" rules are not enforced, so a list of dates passes `check`. Add a script-shape pass for documentary topics (`meta.series == "History Stories"`, or `facts` present). Put it in a new module `tools/stickman/script_shape.py`. Call it from `episode_job.topic_problems` after the schema check and before `facts.topic_problems`, so it runs without network access.

**Problems (check fails)**

| Rule | Message (include the beat id) |
| --- | --- |
| Exactly one `cold_open` with 3 beats | `the hook needs 3 beats (has N)` |
| The first hook beat doesn't open with a date or year (regex on the first 4 words: a 4-digit year, a month name or "On <day>") | `the hook opens on a date: lead with the stakes` |
| The last hook beat contains a `?` | `the hook's last beat must ask the question the video answers` |
| 4 or more `chapter` chapters, each with 5–9 beats | `chapter X has N beats; 5–9` |
| Each chapter's last beat (except the final one) has a host shot as its last show and `hold` ≥ 0.6 | `chapter X must end on a host cliffhanger` |
| One `end` beat with `say` only and no shows | `the end beat is one spoken line, no picture` |
| Total narration 380–450 words, 25–30 beats | `narration is N words; 380–450` |
| No more than 3 beats in a row whose `say` starts with a year or date | `beats A–C all open on a date: tell it as a story` |
| No more than 3 soundbites | (exists already, keep it) |

**Notes (printed, don't fail)**

- No `page` show in the whole episode.
- No soundbite.
- `subject` is not a Wikidata id (`^Q\d+$`).
- A fact's `source` is used for claims whose `value` year is more than 10 years from the years in that source's other facts. This is a cheap hint for a mismatch like the Partition fact citing a 1965 page.

**Tests:** `tools/stickman/test_script_shape.py`. `emergency-1975.json` must pass with no problems. The GPT version is saved as `tools/stickman/topics/broken-example-gpt.json` (with a few searches shortened during testing); it must fail on the date-line hook and the chapter rules. Run all the stickman tests.

## Part 3: report every missing picture in one round

Today `check` stops at the first missing picture or clip, so the GPT file took 8 rounds just to find its 7 dead searches. In `compile_topic.py`, collect every `no unused freely licensed picture found` and `no relevant footage` problem across all beats, and return them together. Media problems still block the timing stage. Add a test with two bad searches that shows both are reported.

## Part 4: fix the guide (and the Claude Doc master)

Update `docs/topic-guide.md` and the Claude Doc https://claude.ai/artifact/NPvpCM8tpr9F2u2XJ9Bvfw. The doc is the master, so keep both the same.

1. Correct the false rule. The guide says "Leave out `start` unless you need a specific moment; the code picks a clean shot." That's only true for `youtube_search`. A fixed `youtube` id must have `start`. Tell the agent to get one with `python3 -c "import clips; c=clips.youtube_candidate(clips.youtube_metadata(clips.youtube_url(ID))); print(clips.auto_start(c, 3.5))"`, run from `tools/stickman`. Or relax the schema so a missing `start` calls `auto_start`. The code fix is better; pick one and keep the doc in step.
2. Add three limits to "Limits that are easy to miss":
   - number words in `say` are checked too ("two days", "three wars", "one deal")
   - clip captions are checked for numbers ("1,000,000 Indians On The Move" failed)
   - a `youtube_search` clip over 6 s fails, so add a host cut before it
3. Add a short section, "Using ChatGPT or another chat model". It may draft the script (hook, chapter lines, sources), but an agent that can run `check` must build the JSON. Name the four tool steps a chat model can't do: footage search, soundbite transcription, `check`, and frame checks.

## Order

Do part 1 first. It's topic-only and gets the video ready for the owner. Parts 2 and 3 are code, for Codex in worktrees, reviewed and merged by Claude. Part 4 follows each code change. Don't run any paid narration.
