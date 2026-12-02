# Animation engine plan: Remotion

Goal: every automatically generated episode looks as good as the hand-made Icarus episode
(`tools/stickman/IcarusScene.java`), for any topic, with no human in the loop.

Decided 2026-12-01: rendering moves from Java2D to [Remotion](https://remotion.dev/) (React, rendered
server-side in headless Chrome). Python keeps writing the script, voice and plan. The Java app keeps calling
the same entry point.

## Why the current engine falls short

- Scenes **place** things side by side; Icarus **stages** them. Characters act on objects, objects move
  (feathers fall, wax drips), and the camera and depth layers sell the space.
- The planner only picks from fixed menus (presenter, pose, prop, background, 4 tableau layouts), so it falls
  back to "presenter next to a box" (see `tools/stickman/episodes/pandora/scenes.json`).
- Emoji icons are mixed in with drawn characters, so a scene shows two art styles at once.
- Nothing stops impossible staging: people standing on water, a cruise ship in a Greek myth.
- No memory between scenes: a character's look and the state of the world are not carried over.
- Every new visual means hand-written Java2D code.

## Target architecture

```
Java app (IllustratedVideoPipeline)
   └── tools/stickman/preview.py --topic … --shots …      (same contract as today)
         1. topic → script                    (existing planner, ai_episode.py)
         2. script → staged scenes            (NEW director pass → episode.json)
         3. narration → voice + word timings  (existing edge-tts)
         4. episode.json → video              (NEW: tools/animator, Remotion render)
         5. vision check → re-stage weak scenes → re-render those scenes   (NEW)
         6. audio mix + loudness              (existing ffmpeg, extended with sound effects)
```

New project: `tools/animator/` (TypeScript, Remotion).

```
tools/animator/
  src/spec/        episode.json schema (zod): the only contract between Python and the renderer
  src/engine/      timeline, camera, depth layers, paths, easing, transitions
  src/rigs/        character rig, poses, actions, face, lip-sync, costumes
  src/world/       settings, props (with moving parts), effects, particles
  src/graphics/    infographics (timeline, bars, steps, compare, map, stat)
  src/custom/      sandbox for AI-written scene components
  assets/          CC0 SVG parts, sound effects, ambience
  manifest.json    what the library can draw (generated); the planner reads it
  render.ts        CLI: render episode.json → mp4, render a single frame → png
```

`preview.py` chooses the engine with `ILLUSTRATED_ENGINE=java|remotion`, so both run side by side until the
cutover in phase 7.

## The scene spec (episode.json)

The AI describes **what happens**. The engine works out pixels, ground lines, scale and facing.

```json
{
  "palette": "aegean-dusk",
  "cast": {"pandora": {"rig": "woman", "outfit": "robe", "colour": "white", "hair": "long"}},
  "scenes": [{
    "id": "s3",
    "narration": "One day, curiosity won. Pandora lifted the lid.",
    "duration": 4.2,
    "setting": {"id": "ancient-courtyard", "time": "dusk", "weather": "calm"},
    "actors": [{"id": "pandora", "at": "left", "facing": "jar"}],
    "props": [{"id": "jar", "kind": "jar", "era": "ancient", "at": "center", "on": "pedestal",
               "state": {"lid": "closed"}}],
    "timeline": [
      {"t": 0.0, "do": "walk-to", "who": "pandora", "target": "jar"},
      {"t": 1.4, "do": "reach",   "who": "pandora", "target": "jar.lid"},
      {"t": 2.1, "do": "open",    "who": "jar.lid"},
      {"t": 2.2, "do": "effect",  "kind": "smoke", "from": "jar", "amount": 40, "colour": "dark"},
      {"t": 2.6, "do": "emote",   "who": "pandora", "emotion": "shock"}
    ],
    "camera": [{"t": 0, "shot": "medium", "on": "jar"}, {"t": 2.0, "push": "close", "ease": "inOut"}],
    "transition_in": "dissolve",
    "custom": null
  }]
}
```

`custom` is the escape hatch: a small React component the AI writes when the library cannot show something.
It is checked (types, lint, banned APIs, render timeout) and drawn with the episode palette. Components that
keep passing the vision check get promoted into the library by a developer.

## Phases

Each phase has a deliverable and a test that shows it is done. Phases 1–4 are the core work; after phase 4,
generated myth and history episodes should be close to Icarus quality.

### Phase 0: Foundations
- Create `tools/animator` with Remotion, TypeScript, zod and a pinned Node version.
- `render.ts` CLI: `render episode.json out.mp4` and `still episode.json scene-id time out.png`.
- Python side: `preview.py` writes `episode.json`, calls the CLI, keeps its ffmpeg audio mix and loudness
  normalisation. Add the `ILLUSTRATED_ENGINE` switch.
- Dockerfile: add Node and Chrome headless shell; the Render.com service must have enough memory for Chrome.
- Frame tests: render fixed stills and compare them with saved reference images, so later changes don't
  silently break scenes.
- Licence: Remotion is free for individuals and teams of up to 3. Check its LICENSE before the team grows.

**Done when:** a hand-written one-scene `episode.json` renders through `preview.py` to an mp4 with voice,
and the Docker image does the same.

**Status (2026-12-01):** built. `tools/animator` renders `examples/pandora-jar.json` (two scenes: walk to
the jar, lift the lid, smoke, recoil) through `preview.py --episode` with voice, captions, music and a
dissolve; 11.6 s of video renders in about 12 s on a Mac. Frame tests and Python tests pass.
Still open: building and running the Docker image (no Docker on the dev machine), and measuring render time
and memory on the Render.com `starter` plan, which may be too small for Chrome.

### Phase 1: Engine core
- Timeline: actions with start time, duration and easing; actions can run in parallel or wait for others.
- Depth layers (sky, far, mid, ground, foreground), each shifting at its own speed when the camera moves.
- Camera: shot sizes (establishing, wide, medium, close, insert), push, pan, track, slight handheld drift,
  framing on a named actor or prop.
- Paths: arc, fall with gravity, drift, orbit, shake, bounce, follow a curve.
- Effects v1: particle system (feathers, leaves, rain, sparks, smoke, dust, bubbles), glow, splash ring,
  light rays, sparkle.
- Transitions between scenes: cut, dissolve, match cut, whip pan, fade through colour.
- Palette system: one palette per episode; every layer takes its colours from it.
- Captions: word-timed from the edge-tts subtitles, as today.
- **Benchmark:** rebuild Icarus `launch`, `melt` and `fall` as data, using temporary flyer art.

**Done when:** the three Icarus shots built from data look as good as the Java2D originals side by side.

**Status (2026-12-01):** built. `examples/icarus-benchmark.json` rebuilds `launch`, `melt` and `fall` as
data and matches the Java2D originals side by side (same flyers, wings, sea, cliff, paths, shedding and
splash). Also added: frame-point placement, flight pose, paths (line, arc, fall, drift, bounce, curve),
spin, tilt, scale, shake, hide and show, wing shedding, 12 effects with emitters that follow moving things,
camera following and shake, time-of-day shading with light effects drawn over it, draw-order rules, and
cut, dissolve, fade-black, fade-white, whip and wipe transitions. `examples/showcase.json` exercises the rest.
18 s of benchmark video renders in about 9 s on a Mac. Not done: match cuts (they need the director to plan
matching shots, phase 4).

### Phase 2: Characters
- Rig: SVG body parts on a skeleton (head, torso, upper and lower arms and legs, hands), with inverse
  kinematics so a hand can reach a named target.
- Body types: about 6 (man, woman, child, elder, large, slim). Start from CC0 parts
  ([Open Peeps](https://openpeeps.com), [Kenney](https://kenney.nl/assets/modular-characters)) and restyle
  them to match Icarus.
- Costumes: port `PersonArt.java` outfits, hair, headwear and skin tones, plus era sets (ancient, medieval,
  modern, sci-fi).
- Actions (about 25): idle, walk-to, run, reach, pick-up, give, hold, open, point-at, look-at, talk-to, sit,
  kneel, fall, fly, climb, cower, celebrate, shrug, think, carry, push, throw, wave, sleep.
- Face: blink, breathe, eyes follow the look-at target, emotions (neutral, happy, sad, angry, shock, fear,
  curious, determined).
- Lip-sync: mouth shapes from edge-tts word timings and voice loudness, for whichever character is speaking.
- Smooth blending between poses instead of switching instantly.
- Wings and other attachments as rig parts, so Icarus's flyers become normal characters.

**Done when:** a hand-written Pandora scene (walk to jar, reach, open the lid, recoil) looks like an animated
short, not a puppet.

**Status (2026-12-01):** built. `examples/pandora-short.json` is a five-scene story with three characters
(arrival with a handover, a spoken warning with lip-sync and pointing, a night of wondering, the opening, and
hope at dawn). The rig is a joint-angle skeleton with 6 body types and 21 key poses that blend, walk, run and
climb gaits, two-bone arm IK, gestures that move only the upper body, held props that follow the hand,
11 outfits, 6 hairstyles, 8 headwear, beards and glasses, 5 skin tones, and faces that blend between 8
emotions, blink, look up and down, and open the mouth with the voice. 43 actions in all (about 30 for
characters). Changed from the plan: the body parts are drawn in code rather than taken from Open Peeps or
Kenney, whose styles (sketchy line art, game sprites) do not match the flat Icarus look. Not done yet: eye
direction left and right (the profile view shows one eye), and hands are simple circles.

### Phase 3: World library
- Settings: about 15 at the Icarus standard, each with 4–5 depth layers, time of day (dawn, day, dusk, night),
  weather, and ambient motion (clouds, water, birds, dust, crowds). Start with the ones topics use most:
  ancient temple, sea, sky, forest, desert, city, village, mountains, space, lab, workshop, home interior,
  market, palace, battlefield.
- Props: about 40, made of parts that move (jar lid, door, book pages, chest, sail, sword, scroll, lamp
  flame), with era variants (ship: ancient, sailing, modern).
- Placement rules: things stand on the ground or on another object; people cannot stand on water unless they
  are in a boat; sizes follow a scale chart (a ship is bigger than a person).
- Icons: the emoji library stays for infographics only; in story scenes, recolour icons to the palette and
  remove outlines as a fallback when no prop fits.
- Generate `manifest.json` from the code: every setting, prop, part, action, effect and rig, with a
  one-line description. It replaces `StickmanFrames --capabilities` and is the menu the planner reads.
- Port the infographics (`InfographicScene.java`) to `src/graphics`, with animated transitions.

**Done when:** 10 hand-written scenes on different topics (myth, history, science, travel) all draw with no
missing assets and no impossible staging.

**Status (2026-12-01):** built. `examples/world-tour.json` draws eleven scenes (farming, a laptop at night,
the Moon, a desert caravan, a rainy campfire, a palace, a lab, a voyage, and map, steps and stat graphics)
with no problems from the checker. 18 settings from a shared kit (sky with sun, moon and stars, clouds,
ridges, trees, ground, dust), 49 props with natural sizes, moving parts and period versions, icons recoloured
to the palette for anything else, rain and wind, all six infographics ported, the placement rules (water,
sinking, period), and `manifest.json` kept current by a test. Graphics and icons are resolved by
`remotion_render.py prepare`, reusing `graphics.py` and `icons.py`. Changed from the plan: about 45 props
instead of 40, and a palm is part of the desert rather than a prop.

### Phase 4: Director (the AI stages the scenes)
- Two passes: the existing script planner writes narration; a new director call turns each line into a scene
  from `manifest.json`, with a few example scenes in the prompt.
- Staging rules in code, not only in the prompt: what the line names must appear on screen; vary shot sizes
  (no three identical shots in a row); every scene has motion; story formats use the story's own characters,
  not presenters; no plain backdrop in story formats.
- Continuity record across the episode: cast looks, world state (the jar stays open), location and light.
- Validator plus repair loop, building on `ai_episode.py`'s current repair code.
- Escape hatch: the director may write a `custom` component; it runs in the sandbox from the scene spec
  section.
- Presenter and explainer formats (`top-list`, `myth-fact`, `how-to`, `explainer`) move to the new engine
  too, with presenters as normal rigs.

**Done when:** `preview.py --topic "Pandora's box"` and five other varied topics produce episodes with no
hand edits that a viewer would call animated stories, not slideshows.

**Status (2026-12-01):** in progress. `tools/stickman/director.py` casts once (era and every look), stages 4
lines per batch with batches in parallel, cleans each scene (`normalise`, `tidy`), keeps continuity across
scenes (`apply_rules`: held props, open lids, time of day only moving forward in one place, motion, varied
framing), then restages scenes the checker rejects and removes whatever is still wrong. `preview.py` with
`ILLUSTRATED_ENGINE=remotion` runs topic → script → director → render, and `--shot-plan` stages a ready-made
script. "Pandora's box" now goes from topic to a 44-second video in about 7 minutes with no hand edits
(NVIDIA NIM, Nemotron Ultra). Speed and reliability fixes: a hard thinking budget on NIM (it ignores
`reasoning_effort`), JSON mode, per-call timing in the log, and Java-only script rules (prop list, repeated
shot IDs, question openers and the movement ban for stories) relaxed for the new engine. Not done: the five
other topics, the `custom` component escape hatch (icons cover that gap for now), and moving the presenter
formats over (the director already casts presenters as normal rigs when a line explains rather than tells).

### Phase 5: Vision check
- After rendering, take 3 stills per scene and ask a vision model to score them: does it show the line, is
  anything floating, overlapping or cut off, does the style match, is it readable on a phone.
- Low-scoring scenes go back to the director with the critique, are re-staged and re-rendered
  (up to 2 rounds, then keep the best version).
- New settings `VISION_ENDPOINT`, `VISION_MODEL` and `VISION_API_KEY`, in case the script model cannot read
  images.
- Log the scores for each episode, so quality can be tracked over time.

**Done when:** the check catches deliberately broken scenes in a test set, and average scores rise on real
episodes.

**Status (2026-12-01):** built (`tools/stickman/vision.py`). Three stills per scene are judged before voice and
render with a describe-then-check prompt (shows the line, place fits, nothing odd, people clear) and a 1-10
score; scenes under 6 are restaged with the critique, up to two rounds, each keeping its best version; scores go
to `<video>.vision.json`. It caught the known-bad frames (the Rome cliff, a floating boulder, a mismatched
setting) and passed the good one, so the first half of "done when" holds. The second half does not yet: the
judge is noisy (unchanged scenes move by about 2 points between rounds), and restaging lifted the average only
sometimes (Moon 3.3 to 4.7 on Nemotron; flat on Haiku; 3.8 to 4.5 with a Sonnet director). Next: re-judge only
restaged scenes, one round by default.

### Phase 6: Sound and editing polish
- Sound effects tied to actions and effects (footsteps, lid creak, whoosh, splash, thunder) from a CC0 library.
- Ambience for each setting (sea, wind, forest, city).
- Music: keep the generated bed or add a small licensed or CC0 library, ducked under the voice as today.
- Captions: hook-style animated captions with a choice of styles.
- Intro sting and end card; thumbnail made from the highest-scoring frame plus the existing headline.
- Pacing: hold on key moments, and cut on actions instead of only at sentence ends.

**Done when:** an episode needs no manual editing before upload.

### Phase 7: Cutover
- `ILLUSTRATED_ENGINE=remotion` becomes the default; the Java app needs no change.
- Speed: render scenes in parallel; set a time budget for each episode and measure it on the Render.com plan.
- Remove the Java2D drawing classes and their tests once nothing uses them; keep `IcarusScene.java` until
  its data version is accepted.
- Update `tools/stickman/packs/README.md` and the planner docs.

**Done when:** a week of automatic episodes renders on the server with the new engine and no failures.

**Status (2026-12-01):** cut over locally. `preview.py` renders with the animator by default, and the Java app's
own command (`--topic ... --shots 10 --title ...`) produced two episodes with no change on the Java side. The
Java2D renderer, `scene_plan.py`, the Java-only `preview.py` modes (`--woodland`, `--script`, `--scene-plan`)
and their tests are removed; the Icarus reference lives on as `tools/animator/examples/icarus-benchmark.json`.
Models moved to Claude (Haiku for script and vision, Sonnet for the director: about 4.5 minutes and 25-35 cents
per episode). Not done: the Docker image is written (Node, the animator, Chrome headless shell, edge-tts and
the Anthropic SDK) but has never been built or run; the server memory check for Chrome; and the week of server
runs.

### Phase 8: Director v2 (patterns: the AI picks, code choreographs)

**Why.** Seven test topics on 2026-12-01 (Pandora, Rome, Marco Polo, bread, the Moon, Midas, Ganesha) failed in
the same places, whatever the model: the scene is in the wrong place (Rome's farm and frontier in a temple), the
people stand instead of acting the line, odd stand-ins fill gaps (a cliff as a border, a train as an oven), and
critiques rarely get fixed (vision scores moved 0-1.4 points across restages). The cause is the director's job:
one call invents every scene's full JSON (setting, positions, a timed action list, camera) from a narration line.
A small model does the safe thing, and nothing makes a scene feel choreographed the way Icarus is.

**Architecture.** Split the director's one hard job into easy choices plus deterministic craft:

```
topic
  -> script planner      narration + a "picture" per line: where, who, doing what, with what (one sentence)
  -> world plan (1 call) places (each mapped to a library setting), cast with looks, recurring objects
  -> beat director       per line: a pattern and its slots, e.g. {"pattern": "handover", "giver": "zeus",
                         "receiver": "pandora", "object": "jar", "place": "courtyard", "mood": "warning"}
  -> pattern expander    code turns pattern + slots + duration into a full scene: positions, timed actions,
                         camera keys, effects, transition (tools/stickman/patterns.py)
  -> clean-up + checker  normalise, tidy, apply_rules, check (unchanged)
  -> vision check        one round; re-judge only restaged scenes
  -> render              tools/animator (unchanged)
```

- **Patterns** are small Python functions that return today's scene spec, so the animator does not change. Each
  is choreographed once by hand the way Icarus was (entrance, action, reaction, camera push on the key moment)
  and scales its timing to the line's duration. First set (covers almost every beat in the seven tests):
  `establish` (place and who is there), `arrive` / `journey` (travel, with a setting change), `discover`
  (open or find a thing; effect on reveal), `handover` (give or receive), `use` (eat, drink, write, work with an
  object), `confront` / `warn` (two people face each other, point, talk), `plead` / `comfort` (kneel, approach,
  touch), `transform` (a thing or person changes; effect), `react` (close on a face), `lesson` (alone, quiet
  close shot, symbol icon). Later: `chase`, `crowd`, `celebrate`, `sleep`, `explain` (presenter with a chart).
- **Freeform fallback.** A line no pattern fits is staged as today (full JSON), so nothing is lost.
- **Slots are checked in code** against the cast, the world plan and `manifest.json`: an unknown place maps to
  the nearest library setting, an unknown object to an icon, a missing person to the cast member the line names.
- **The picture line** gives the director a concrete target instead of guessing from narration, and gives the
  vision check a precise expectation ("does this show: Midas hugs his daughter, she turns gold?").

**Also in this phase** (small fixes the tests showed):
- Stories stop using the explainer's "imagine / suppose" phrasing.
- An editor objection naming half the lines or more rewrites the chapter instead of being kept.
- Vision: one round by default, and unchanged scenes keep their earlier verdict (removes judge noise).

**Testing.** A fixed set of six topics (Pandora, Midas, Rome, Marco Polo, bread, Ganesha), run on Haiku for
script and director before and after each step. Compare contact sheets by eye, vision averages, time and cost.
Unit tests: every pattern, with varied slots and durations, expands to a scene that passes the checker.

**Order.**
1. Picture line in the planner, plus the small fixes above. Measure.
2. Pattern expander with the first six patterns (`establish`, `journey`, `discover`, `handover`, `use`,
   `react`) and the freeform fallback. Director picks patterns. Measure.
3. The remaining first-set patterns. Measure.
4. Library growth driven by the gaps the tests and vision logs name most (first: Indian palace and temple,
   special looks such as Ganesha's elephant head, kitchen, fields, fort, market, chart icons).

**Done when:** on the six-topic set, scenes act out their lines and change place with the story (judged by eye),
the vision average rises by at least 1.5 points over today's 3.1-4.5, and a ten-line episode still takes under
six minutes on Haiku.

**Status (2026-12-01):** steps 1-2 built, not yet measured on the full set. Library batch 1 (step 4's first
items) is in and measured: on the six myth topics the vision average went 3.7 → 4.0 first round and 4.5 → 4.7
final, and by eye Ganesha, Hanuman, Rama, Medusa and Thor now look like themselves in Indian or Greek places.
Built for v2: the world plan (`plan_world`: a place, time and picture per line), ten patterns in
`tools/stickman/patterns.py`, the planned place binding on every scene, one vision round that re-judges only
restaged scenes against the planned picture, no "imagine/suppose" in stories, broad editor objections rewrite
the batch, and winged sandals or horses no longer grow wings. `DIRECTOR_PATTERNS=0` switches back to v1. Two
single-topic runs on Ganesha found that Haiku copied the full-scene example (fixed: patterns are now the
default answer, 3 of 8 lines used them) and that the script's coarse "ancient" tag overrode the plan's Indian
places (fixed, with a test). Next: one Ganesha rerun, then the six-topic run against the `library` baseline.

### Phase 9: YouTube-worthy myths (Indian, Greek, Norse)

**Why.** By eye, after library batch 1 the stories are right and the figures recognisable, but a viewer would not
stay. The gaps, from the 18 contact sheets of 2026-12-01, roughly by how much they hurt:
1. Scenes are people standing in a room: no touching, fighting, embracing, chasing or carrying, so the climax
   looks like every other shot.
2. No scale or spectacle: the giant Thrym is a man-sized bald man, Hanuman "swells to a huge size" without
   growing, the sea serpent is a small icon, turning to stone is a few sparkles.
3. Too few places: Thor spends seven scenes in a European palace; Lanka is Ganesha's palace; no cave,
   underworld, Olympus, Asgard or ashram.
4. Gods look alike: Kubera, Shiva and Rama are one body in different colours; no signature items unless the
   script names them.
5. Explainer cards in stories: about a third of each video is "X versus Y" and step cards, often with letter
   placeholders. Myth channels tell the story instead.
6. A lazy camera: mostly a fixed wide or medium shot with a slow push; no low angles, reaction cut-ins or
   fast cuts in action.
7. Flat script and sound: summary narration, no dialogue, one voice, no music bed or sound effects.
8. Small staging bugs: people cut off at the frame edge, a stray black frame, tiny or floating props, a
   freestanding door, Sita standing on water.
9. No deliberate hook, title card or thumbnail.

**Steps** (each measured on the six myth topics against the previous run: contact sheets by eye, vision
average, time and cost; about $0.30 and 30 minutes a run):
1. **Stories without cards.** In the story format, scene shots only (at most one graphic, and never a
   letter-placeholder icon). Smallest change, biggest visible gain.
2. **Action and scale.** Patterns `strike` / `fight`, `embrace`, `chase`, `carry-person`, `fall`, `eat`,
   `grow` / `shrink`, `tower-over` (a giant at 2-3x scale), plus stronger key poses (wind-up, impact,
   follow-through) in the rig. Each choreographed by hand once and tested like the first ten.
3. **Sound** (Phase 6, pulled forward): a CC0 music bed per mood, sound effects tied to patterns and effects
   (thunder, whoosh, impact, crowd, splash), ducked under the voice.
4. **Gods' iconography.** A table of about 30 major figures (Shiva: snake, crescent moon, trident, ash-blue;
   Kubera: pot belly, money bag; Loki; Freyja: feather cloak; Odin: eye patch, ravens, spear; Zeus, Poseidon,
   Hades, Athena, Hermes, Vishnu, Lakshmi, Durga, Saraswati, Brahma, Indra...) that gives each its look and items
   automatically when the script names them, with the same name-match safety rule as the elephant head; new
   rig parts where needed (pot belly, many arms, eye patch, third eye, crescent moon).
5. **Library batch 2.** Norse first: longhouse hall, Asgard, Jotunheim, longship; then Lanka, Olympus, cave,
   underworld, forest ashram, battlefield by the sea; creatures: sea serpent, giant, Pegasus, monkey army, ravens.
6. **Camera grammar.** Low angle for gods and giants, reaction cut-ins, quicker cuts during action, varied
   transitions; each pattern names its camera beats.
7. **Storytelling script.** A myth prompt with short quoted dialogue, rising tension and a cliffhanger before
   the turn; quoted lines voiced in the speaker's own voice.
8. **Hook and packaging.** A cold-open on the most dramatic picture, a title card, and a thumbnail from the
   best-scoring frame with the headline.
9. **Staging fixes** as the runs show them: keep people inside the frame in close shots, no stray black
   frames, props at believable size.

**Done when:** on the six myth topics, plus three new ones the system has never seen (one per mythology), each
video has a clear climax shot, no explainer cards, music and sound effects, and gods that read as themselves
without the narration; by eye it could sit next to a mid-sized mythology channel; a ten-line episode still takes
under six minutes and under $0.10 on Haiku.

### Phase 10: Place kit and recipes (variety without drawing every place)

**Why.** Every place is one hand-drawn component (28 so far, about 150 lines each), and every new myth needs places
the library does not have: Ravana's court, Hades' throne room, Ayodhya, a longship deck. Topics wait on art, and two
sides of a story end up in one set (Thor's two halls before the giant hall; Rama's and Ravana's palaces still).
Open asset libraries do not have mythology places either, and mixing their styles looks like clipart.

**What.** Places become recipes built from a kit of parameterised parts:

```json
{"structure": "hall", "material": "stone", "scale": "giant", "light": "cold",
 "decor": ["antlers", "skull", "icicles"], "fire": "blue", "opening": "doorway-snow"}
```

- **Kit (code, tools/animator/src/world/kit/):** structures (hall, palace, temple, cave, courtyard, open land with
  river / sea / mountains), materials (timber, stone, marble, gold, ice, sandstone), light moods (warm, cold, eerie,
  divine), openings, fires and a decor library. Every part takes the palette, the time of day, parallax depth and
  the ground line, like today's settings.
- **Recipes (data):** the world plan picks a library place when one fits and otherwise writes a recipe, validated
  against the kit (zod schema plus manifest) like any scene spec. Each side of a story gets its own recipe.
- **Open parts for decor only:** CC0 SVG pieces (Kenney, Openclipart public domain, CC0 OpenGameArt) pulled through
  `build_assets.py`, pinned, hashed and licence-recorded, recoloured to the palette at render. Nothing is stock
  footage or an image API.
- **Signature places stay hand-drawn** (Asgard, Olympus, Lanka) where a bespoke look is worth it.

**Step 0, done (2026-12-02): rooms.** `setting.room` draws one of 8 rooms (throne, feast-hall, treasury, kitchen,
bedchamber, shrine, garden, gate) in the style of the place it belongs to (`world/rooms.tsx`: indian, lanka, greek,
olympian, norse, giant, underworld, common), plus `setting.empty` for a bare treasury, feast or kitchen, and a new
riverbank place. The world plan may pick a room; a line that names one (storehouse, kitchen, garden, river) always
gets it (`director.place_words`). Rooms are the first slice of the kit: styles become kit materials later.

**Props and creatures, done (2026-12-02).** 15 myth props (`world/myth-props.tsx`: roast, cauldron, veil, snake,
statue, gorgon-head, weapon-rack, mountain, chariot, garland, ring, chains, arrow, bridge, storm-cloud); a line's
nouns pick the prop (`patterns.object_kind`), and something missing is shown by where it was (an empty weapon-rack).
Monster rigs and props (cyclops, golem, spider, griffin, wyvern, wolf, raven, kraken with grapple, hydra), castle and
adventure parts, 18 story and regional places. Named monsters are cast as their creature (`gods.creature`: Surasa
is the sea serpent); six animal heads (bear, bird, bull, lion, boar, horse) for Jambavan, Garuda, Nandi, Narasimha,
Varaha, Hayagriva and the Minotaur. Component rules reach the director only for episodes that use them
(`director.KITS`).

**Steps:** (1) kit core with hall, palace and open land; rebuild norse-hall, giant-hall and indian-palace as recipes
and compare stills with the hand-drawn ones; (2) recipe schema, checker and manifest; the world plan writes recipes
for places the library lacks; (3) scout and import the first CC0 decor batch; (4) remaining structures (temple,
cave, courtyard, river, sea).

**Done when:** six-topic bench plus three unseen myths: no line set in a place that contradicts it, the two sides
of every story in different places, at least 5 recipe-made places across the nine videos that look as good as the
hand-drawn ones by eye, and no rise in render time.

## Risks

- **Render speed and memory:** Chrome is heavier than Java2D. Mitigation: parallel scene rendering,
  measured in phase 0 on the real server plan.
- **Library coverage:** topics will ask for things that are not there. Mitigation: placement fallback, the
  custom-component escape hatch, and a log of missing assets that tells us what to add next.
- **Art quality:** the engine is only as good as the art. Rigs and settings need real design time in phases 2
  and 3; this is where Icarus-level quality comes from.
- **Model cost:** a director pass and vision checks add calls for each episode. Mitigation: re-check only
  low-scoring scenes, and use stills instead of video.
- **Licence:** Remotion's terms change above 3 people; review before the team grows.

## First step

Phase 0 and the one-scene proof: Pandora opens the jar, rendered from a hand-written `episode.json` through
`preview.py`, with voice and captions.
