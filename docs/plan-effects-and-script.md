# Plan: better effects and stronger scripts

15 December 2026. Status: **steps 1 and 2 and the script checks built** (branch feature/effects-and-script); step 3 (globe opening, themed concept cards) not built, as planned "only if still needed". The script rules and new fields are in `docs/topic-guide.md`.
Reference from the owner: Dhruv Rathee, "How Japan Became a SUPERPOWER?" (https://www.youtube.com/watch?v=Clzax3wVBtg, 28 minutes).

How it was studied: one frame a second for the first 5 minutes, cut times and loudness measured from the file, and the whole narration machine-translated from Hindi. The translation is rough, so it was used for structure only. No fact from it may be used without its own source. We copy methods, never his footage or wording.

Background music and sounds are separate: `docs/plan-background-sound.md`, built and merged on 15 December 2026 (pull request 23).

## What we learned

| | Dhruv, first 5 min | Purulia, version 2 |
|---|---|---|
| Cuts a minute | about 19 | about 16 |
| Host on screen | about 16% | 21% |
| Background behind the host | changes with the subject | the same studio every time |
| Movement inside a shot | nearly always | little on numbers, comparisons and timelines |
| Colour | changes with the story: grey past, bright present, red for shock | mostly navy, brown and paper |
| Story told through | people with names and small details | events and documents |

**Cutting faster will not close the gap. Two things will:** pictures that keep changing while the voice talks, and a script that makes each answer open the next question.

# Part 1: effects

## What he does, and what we have

| Effect | In his video | Ours now |
|---|---|---|
| Host in front of the subject | Blurred Mount Fuji, a US flag, a war photo; grey for the past; red on the shock line | A studio room, with an optional wall screen |
| Person beside the host | Black and white cut-out with a name tag (MacArthur, Hirohito) | Portrait beside the host exists; not used in Purulia |
| Moving document | Opens blurred, sharpens, then the camera moves to the line | Page with a slow move |
| Several marks on one page | Yellow, then red, then a hand-drawn circle on the key word | One highlight a page |
| Pictures that swap on a page | Husks, then shells, then sawdust, as each is named | One fixed inset |
| Living map | Countries filled with flags, leaders' faces in circles, money lines, a percentage ring, a speech bubble | Glowing regions, pins, routes |
| Photo timeline | Photos hang from the years as the camera slides along | Line with years and text |
| Concept card | "Bamboo Shoot Existence" on a bamboo drawing | Plain title card |
| Object row | Coat, watch and jewellery pop in as they are named | Cut-out with icons |
| Light-leak transition | Orange and red film burn at changes of time | Built, but rarely triggered |
| Name labels | Bright, slightly tilted tags | Small captions |
| Globe opening | Spins and lands on the country | Not built |

## Build in this order

**Step 1: the biggest change for the least work**
1. **Host backdrops.** A blurred, darkened photo of the subject behind the host, changed by chapter. Grey for the past, colour for today, and red for one shock line a video. The host drawing does not change.
2. **Page 2.0.** Opens blurred and sharpens, moves to the marked line, takes up to three marks in two colours, and can circle a word.
3. **Light leaks.** Use the one we have on every jump in time, at most 6 a video.
4. **Name tags.** One bold tag the first time each person appears.

**Step 2: graphics that move**

5. **Living map.** Flag-filled countries, a face in a circle pinned to a place, flowing lines and a short speech bubble.
6. **Photo timeline.** Two to five years, each with its own photo, with the camera sliding along.
7. **Swapping insets and object row.** Pictures change as each thing is named.
8. **Livelier number cards.** A dimmed photo or clip behind the number instead of plain navy.

**Step 3: only if still needed**

9. Globe opening.
10. Themed concept cards.

## Rules

- One main effect a shot, and it must explain something.
- No AI images, no flashing, no shaking.
- Text stays on screen long enough to read, under the limits we already have.
- Each effect is tested on a one-minute Purulia sample before it goes into the guide.

## What Purulia would look like

| Moment | Now | With the new effects |
|---|---|---|
| "Davy doesn't want the guns sent to any army" | Host in the studio | Host before a darkened photo of rural Purulia |
| Bleach and Davy introduced | Clips with a small title | Bold name tags, Davy's 46 false names ticking up over his photo |
| Route from Bulgaria | Line on a map | Flags on Bulgaria, Pakistan and India, with a plane moving along the line |
| The BBC warning | One highlight | "warning was passed" in yellow, then a red circle on "not acted upon" |
| 2000, 2004, 2011, 2024 | Text on a line | A photo hanging from each year |
| "It went by registered post" | Clip of letters | Host on red, then silence |

# Part 2: script

## How his script is built

1. **It opens on a contrast.** First the Japan everyone admires, then "only 80 years ago, people were starving". The gap between the two is the hook.
2. **It proves the low point with small details.** People selling clothes and watches for food hit harder than a total.
3. **It names the mystery early.** "The Japanese Miracle" arrives at 1:13, so the viewer knows what will be explained.
4. **Every answer causes a new problem.** Prices are fixed, but companies sack workers. No jobs means no demand. The economy stalls, and then sudden demand arrives from somewhere.
5. **It breaks right after the open question.** At 5:54 he asks where that demand came from, then holds the answer for nearly two minutes (he runs his sponsor there).
6. **People carry the big ideas.** Three teachers and 37 children in a ruined school. A radio repairman whose first product failed.
7. **It plays a guessing game.** He tells the story of a small company that refused a giant order, asks which company it was, and only then says Sony.
8. **It says the viewer's doubt out loud.** "What do two companies have to do with the country?" Then he answers it.
9. **Every number has a partner.** 660,000 American cars against 1,600 Japanese.
10. **It comes home.** He compares Japan with India today.
11. **It ends by turning the opening around.** The country that was mocked is now the one others study, followed by a Japanese proverb.

## What is weak in ours

- Purulia moves from event to event. The people in it want things, but we rarely say what.
- Our best character is wasted. Bleach says he reported the deal, flew anyway and got life in prison. That is the human story, and it gets two lines.
- The villagers vanish after the opening.
- The best surprise, a warning sent by post, sits in the last chapter with little build-up.
- Some lines carry three facts at once.

## New script rules

1. **Hook in three moves:** a contrast, one small human detail, the question.
2. **One person to follow.** Say by the end of chapter 1 who they are, what they want and what they could lose.
3. **"But" and "so", not "and then".** Each beat must be caused by the one before or get in its way. If two beats can swap places, rewrite them.
4. **One open question at all times.** A question is answered only when the next one is open.
5. **One guessing moment a video.** Give the clues, ask, pause, reveal.
6. **Say the viewer's doubt once,** just before the twist.
7. **One idea a line,** and a comparison for every big number.
8. **Why it matters today,** in one or two sourced lines.
9. **The last line turns the first one around.**
10. Accuracy rules stay: every fact in the ledger, every contested claim with its denial.

## Example: the Purulia opening

**Now**
> On a December night in 1995, the sky over a village in Bengal rained Kalashnikovs. By morning, cowherds had found huge parachutes in the fields…

**New draft** (needs the normal fact check before use)
> A cowherd walks into his field in Bengal, and finds a parachute. Under it is a wooden crate, and inside the crate are rifles. Somebody has dropped an arsenal on his village in the night. India had been warned it was coming. So who sent it, and why did nobody stop the plane?

**New shape for the story**

| Part | Question it opens | Answer, and the new problem |
|---|---|---|
| Hook | Who dropped guns on a village? | – |
| 1. The Customer | Who wants 2,500 rifles in rural Bengal? | Davy. But Bleach says he reported him, so why did the deal go on? |
| 2. Open Sky | Will anyone stop the plane? | Nobody does. But then they fly back. |
| 3. One Man Missing | Who pays for it? | Bleach gets life, and Davy gets home. But India had been warned. |
| 4. The Letter | What happened to the warning? | It went by post, and arrived after the guns. |
| Ending | Will Davy ever face an Indian court? | The Danish ruling on 18 December 2026. |

## Checks to add

- `check` notes when a script opens on a date, has no question in the hook, goes three beats with no "but", "so" or "because", or puts more than two figures in one line.
- A one-page outline (person, want, obstacle, question for each chapter) is written and shown to the owner **before** any footage is searched.

Build these as one new module, `tools/stickman/script_shape.py`, called from `episode_job.topic_problems` after the schema check, so it needs no network. These are **notes, not failures**, so older topics still render. Also note: no question in the last hook beat, a body chapter that does not end on a host shot, and more than 3 beats in a row that open on a date. Tests go in `tools/stickman/test_script_shape.py`; `emergency-1975.json` is the good example.

# Part 3: build details for the agent

Field names below are proposals. Keep them unless the code gives a good reason to change one, and record the change here.

## Before starting

- Branch from the latest `main`. Read `docs/topic-guide.md`, starting with "What the owner has asked for".
- **Start with Page 2.0, light leaks and name tags.** They need no decision from the owner.
- **Wait for the owner's yes** on host backdrops (on 12 December 2026 the decision was to keep the host as it is) and on any flag-filled map.
- The narrator's voice and pause settings are settled. Do not touch them.
- Make no paid calls. Do not render narration: the owner's Mac has the saved recording, and the sample is rendered there. Use contact sheets and silent renders.

## Every effect needs

1. An optional field, so every existing topic compiles and looks the same without it.
2. The topic field in `tools/animator/src/spec/topic.ts`, the render field in `spec/schema.ts`, and `npm run manifest` run in `tools/animator`.
3. The compile step in `tools/stickman/compile_topic.py`, with a plain-language problem when the input is wrong.
4. Text inside the safe area, and reading time checked in `quality_gate.py`.
5. Tests, a paragraph and example in `docs/topic-guide.md`, and a contact sheet showing start, middle and end.

## Step 1

| Effect | Topic field | Where | Limits | Done when |
|---|---|---|---|---|
| Page 2.0 | `page.marks`: up to 3 of `{text, kind: highlight, underline, redact or circle, color: yellow or red, at_word}`. `highlight` keeps working as one yellow mark | `documentary/Page.tsx`, the page timing in `compile_topic.py`, `reveal_times` in `quality_gate.py` | Blur clears in 0.4 s. The camera moves once. A page holds at most 5.5 s | Two colours and a circle land on the spoken words, and the last one stays 1.2 s |
| Light leaks | none; `transition: "leak"` still forces one | `plan_moves` in `compile_topic.py`, `LightLeak` in `engine/Episode.tsx` | At most 6 a video, 0.5 s each, never at a host shot's edge, never hiding text being read | A jump in years between clips, photos, pages or maps gets one. Today only photo-like pairs do, and Purulia gets none |
| Name tags | `name_tag: {text, color, at_word}` on a photo or clip | A new component beside `documentary/Keyword.tsx` | First appearance only, at least 2 s, clear of the face, the captions and the logo | The tag replaces the small keyword title, and `check` notes a person shown twice with no tag |
| Host backdrops | `host.backdrop: {file or search, tone: colour, grey or red}`; a chapter can set one for all its host shots | `host/HostDesk.tsx`, `host/rooms.tsx` | Blurred and darkened; one red shot a video; needs a photo credit | Host, desk and microphone stay sharp and unchanged. **Owner's yes first** |

## Step 2

| Effect | Topic field | Limits |
|---|---|---|
| Living map | On `map`: `regions[].fill: "flag"`, `pins[].portrait` (a photo), `routes[].flow: true`, `bubble: {text, at, at_word}` | At most 3 portraits, 1 bubble of 6 words |
| Photo timeline | `timeline.events[].photo` | 2 to 5 events, each readable for 1.2 s |
| Swapping insets | `page.insets`: up to 3 of `{file, at_word}` | One at a time, 0.8 s or longer |
| Object row | `type: "objects"`, 2 to 4 of `{file, label, at_word}` | Real photos only |
| Number backdrop | `number.over_photo` or `over_clip` | Dimmed until the number is clearly readable |

## Flags and borders

- Flags come from Wikimedia Commons files marked public domain or CC0. Record each one in `tools/stickman/assets/README.md`. Use the flag of the period: the Soviet flag for 1947, for example.
- A flag fill uses only the shapes already in `tools/stickman/assets/maps`. Never trace a border from a picture.
- Those shapes are Natural Earth's **de facto** borders, which differ from India's official map in Kashmir, Aksai Chin and Arunachal Pradesh. A flag fill makes that difference far more visible. Until the owner decides how India is drawn, do not flag-fill India, Pakistan or China. Use the gold glow instead.

## The sample

One minute of `tools/stickman/topics/purulia-arms-drop.json`: the opening, the BBC warning page and the flight map. It also uses the new music and sounds. Most of those are synthesized placeholders, so real CC0 recordings should replace them first.

# Order of work

1. Publish Purulia version 2 as it is, if the owner is happy with it. It is tied to 17 and 18 December.
2. Script rules go into the topic guide, and the outline step starts with the next video. No code needed.
3. Effects step 1, with a one-minute sample for the owner.
4. The same sample uses the new background music and sounds, so the owner judges both together.
5. Effects step 2.
6. The next video is the first made with all of it.

# Cost

Effects and script rules cost nothing to run. Samples can reuse narration already recorded. A rewritten script needs new narration, at roughly 1 ElevenLabs credit a character.

# Questions for the owner

1. **Host backdrops:** may the studio be replaced by photo backdrops, or should it stay for some shots?
2. **Length:** stay at about 4 minutes, or try 8 to 10? A longer video leaves room for people and build-up, and roughly doubles the narration credits.
3. **Purulia:** publish version 2 for the anniversary, or rewrite it with these rules first and risk missing 18 December?
