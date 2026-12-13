# Animator

Renders staged `episode.json` files to video with [Remotion](https://remotion.dev/).

## Setup

```sh
npm ci
```

The first render downloads Chrome headless shell (the Docker image downloads it at build time).

## Use

`preview.py` drives it; it narrates each scene, fits scene lengths to the voice, adds captions and mixes audio:

```sh
cd ../stickman
python3 preview.py out.mp4 --episode ../animator/examples/pandora-jar.json
```

Automatic episodes: the animator is `preview.py`'s default engine, so `--topic` and `--auto-topic` write the
script, then `tools/stickman/director.py` stages it and the animator renders it. This is the command the Java app
runs for each trend job. The staged episode is saved next to the video as `<name>.episode.json` and the vision
check's scores as `<name>.vision.json`; `--plan-only` stops after staging. Set `GOOGLE_CLOUD_PROJECT` in the repo
`.env` or environment and configure Google Application Default Credentials. Google Cloud runs the Everest episode's
Gemini 3.1 Flash TTS model, Orus voice, and delivery prompt.

For local word alignment, install `mlx-whisper` on Apple Silicon or `faster-whisper` on other systems. Use the
same Python interpreter as the renderer, or set `NARRATION_ALIGN_PYTHON` to the interpreter with Whisper installed.
The first alignment downloads the Whisper model. The Docker image includes `faster-whisper`.

```sh
python3 preview.py out.mp4 --topic "Pandora's box" --format story --shots 10
```

Models are chosen in the repo `.env`: `SCRIPT_GENERATION_MODEL` writes and reviews the script,
`DIRECTOR_MODEL` (optional, defaults to the script model) stages the scenes, and `VISION_MODEL` judges the stills.
A `claude-*` name goes through the Anthropic SDK with `ANTHROPIC_API_KEY` (`pip3 install --user "anthropic<1"`
on Python 3.9); any other name uses the OpenAI-style `SCRIPT_GENERATION_ENDPOINT` and key, such as NVIDIA NIM.
The current setup is Haiku for the script and vision and Sonnet for the director: about 4-6 minutes and 25-35
cents per ten-line episode in the first tests.

Spend: every Claude call prints its cost on its `Model call` line, each run prints a total and saves it as
`<video>.cost.json`, and every call is appended to `storage/cache/api-spend.jsonl`. `python3
tools/stickman/spend.py` shows today, the last 7 days and all time by model. A video stops once its calls pass
`VIDEO_BUDGET_USD` (default $1.00), so a retry loop cannot keep spending. Costs use Anthropic's list prices; the
Anthropic Console's usage page is the bill of record.

The vision check (phase 5) renders three stills per scene before voice and render, has a vision model judge
them against the narration, and restages scenes scoring under 6 with its critique. Configure it with
`VISION_MODEL`, `VISION_ENDPOINT` and `VISION_API_KEY` (defaults: the script model's endpoint and key, NVIDIA's
vision Nemotron), or turn it off with `VISION_CHECK=0`.

The director makes one model call to cast the episode (its period and every character's look), then one call
per four lines to stage them from `manifest.json`. Code then cleans up the answer (unknown props become icons,
broken actions are dropped, times stay inside the scene), applies staging rules (something on screen, motion in
every scene, varied shot sizes, held props and opened lids carried into the next scene), and runs the checker.
Scenes with problems are staged again with the problems attached, twice; anything still wrong is removed.

Direct commands:

```sh
npx tsx render.ts check examples/pandora-jar.json          # problems as JSON, exit 1 if any
npx tsx render.ts manifest                                 # what the library can draw
npx tsx render.ts video examples/pandora-jar.json out.mp4  # silent picture track
npx tsx render.ts still examples/pandora-jar.json lid-lifts 3.4 frame.png
npx tsx render.ts stills examples/showcase.json out/ night-glow@1.4 storm-sea@2   # many frames
npm run studio                                             # live preview in the browser
npm run manifest                                           # rewrite manifest.json after library changes
python3 ../stickman/remotion_render.py prepare in.json out.json   # build graphics and icons, as preview.py does
```

`ANIMATOR_CONCURRENCY` sets how many frames render in parallel (default: Remotion's choice).

## Episode format

`src/spec/schema.ts` defines it. The planner names what happens; the engine works out positions:

- `palette`: one colour set for the whole episode (`aegean` comes from the Icarus episode).
- `cast`: each character's look, kept across scenes: `rig` (man, woman, child, elder, large, slim), `outfit`
  (tunic, robe, dress, sari, armour, suit, jacket, coat, uniform, spacesuit, casual), `colour`, `accent`, `hair`
  (short, curly, long, bun, bald, ponytail), `hair_colour`, `headwear` (crown, helmet, laurel, hat, headscarf,
  turban, hood, cap), `beard`, `glasses`, `skin` (light, medium, tan, brown, dark) and `attachments` (`wings`).
- `scenes[]`:
  - `setting`: one of 18 places (`npx tsx render.ts manifest`): outdoors `ancient-courtyard`, `sea`,
    `sea-from-above`, `sky`, `forest`, `desert`, `mountains`, `village`, `city`, `space`, `battlefield`,
    `market`; indoors `lab`, `workshop`, `home`, `palace`, `classroom`; and `plain` paper. With `time`
    (dawn, day, dusk, night) and `weather` (calm, wind blows leaves, rain falls and greys the light).
  - `graphic`: a full-frame infographic (`timeline`, `bars`, `steps`, `compare`, `map`, `stat`) instead of
    the setting. Write it as `{"type", "data", "heading"}` in the planner's compact form; `preview.py` builds
    it with `graphics.py`, the same code the script planner checks charts with, so the same number and
    wording rules apply.
  - Props: 49 kinds with natural sizes (`manifest.json` lists them, their parts and periods). A prop's `era`
    picks its version (a galley, a sailing ship or a motorboat); left out, the setting's period decides.
    Kind `icon` with `"icon": "camel"` draws the closest library icon in the episode palette for anything
    else. Placement rules: people stand on a boat or rock at sea or fly, heavy props cannot float, and props
    must exist in the setting's period.
  - `actors` and `props`: placed at a slot (`far-left` … `far-right`, on the ground) or a frame point
    (`{"x": 0.5, "y": 0.3}`, for things in the air). They can stand `on` a prop; actors have a `pose`
    (`stand`, `fly`, or a key pose such as `sit`, `kneel`, `think`, `pray`, `lie`), `scale`, `tilt`,
    `emotion`, `holding` (a prop in hand from the start); `z` overrides draw order; `hidden` starts them
    invisible.
  - Human actors can set `view` to `profile` (the default) or `front`. `facing` still sets which side of the
    stage they address. A `turn-to-view` cue switches the drawing at `t`, with no duration, for example
    `{"t": 1.2, "do": "turn-to-view", "who": "pandora", "view": "front"}`. A held shot carries the view
    forward; start a new scene with the view you want for the cut. Only single-headed, two-armed human rigs
    have a front view; creatures, extra arms and flight keep their profile rigs.
  - Cast entries can name a deity `preset` (`src/rigs/presets.ts`, listed in the manifest under `rig_options.presets`):
    `vishnu`, `vishnu-shesha`, `shiva`, `indra`, `lakshmi`, `sage`, `deva`, `asura`, `dhanvantari`. The preset fills the
    design (skin, crown, arms, ornaments, stature) when the episode is parsed; `deva` and `asura` keep a given
    `colour` so a row of them wears different dhotis. They are drawn front-on (flat, symmetric, gold ornaments);
    the front rig also allows up to two extra arms (Vishnu, Dhanvantari), `examples/deities.json` shows all of them.
  - `speaker`: the actor voicing the narration; `preview.py` adds `voice_levels` so their mouth follows it.
  - `timeline` (`npx tsx render.ts manifest` lists all 43 actions):
    - Moving: `walk-to`, `run-to`, `climb`, `move` (paths `line`, `arc`, `fall`, `drift`, `bounce`, `curve`
      through `via` points, with `spin`), `tilt`, `scale`, `shake`, `hide`, `show`.
    - Body: `pose`, `sit` (on a prop or the ground), `kneel`, `stand-up`, `cower`, `fall-down`, `sleep`, `wake`.
    - Gestures (upper body, then back): `shrug`, `wave`, `nod`, `bow`, `celebrate`, `jump`, `think`, `pray`,
      `recoil`.
    - Attention: `look-at`, `talk-to` (mouth and hands), `point-at`, `reach`, `lower-arm`, `emote`.
    - Props in hand: `pick-up`, `carry`, `give`, `put-down`, `drop`, `throw`, `push`; `open`, `close`.
      Weapons and long tools (`src/engine/wield.ts`) are held by their grip and follow the forearm: a blade rests
      up and forward and sweeps through a `strike`, a spear stands upright and is launched point first by `throw`,
      and a fighter who is knocked down or falls drops the weapon, which tumbles to the ground.
    - `shoot` `{who, target, arrow?}` (1.6 s): the held bow is raised square to the target, an arrow is nocked and
      the string drawn to the cheek, then loosed at 72%; the arrow flies point first and sticks in the target. With
      no `arrow` named, one is added. `tools/stickman` stages it from lines such as "Rama shoots an arrow at Ravana".
    - `shed` (wings lose feathers) and `effect`.
  - Effects: `smoke`, `sparkle`, `dust`, `feathers`, `drips`, `splash`, `glow`, `rays`, `rain`, `leaves`,
    `sparks`, `bubbles`. An effect emits from an actor or prop (following it as it moves) or a fixed place.
  - `camera`: keys with a shot size (`establishing` … `insert`), a subject it follows, and `shake`.
    Use `portrait: "dialogue"` on a close shot for a tight head-and-shoulders composition, or
    `portrait: "push"` to move in gently during the hold.
  - Non-person shots (the reference's object and detail pictures), set in `camera` keys:
    - `{"shot": "object", "on": "amrita-pot"}`: one prop or treasure as the subject, large and centred (50% of the
      frame height by default; `fill` changes it), neighbours ignored. New props for it: `amrita-pot` (glowing kumbha
      with light rays), `moon`, `white-horse`; `garland`, `conch`, `airavata` and the rest work too. Add `aura: true`
      to a prop for a halo.
    - `{"shot": "detail", "on": "shiva.throat"}`: an extreme close-up that frames only its target and fills 80% of the
      frame height (`fill` 0.2-0.95). Actor parts: `face`, `throat`, `hand`, `feet`. Prop parts: `airavata.foot`,
      `airavata.head`, `airavata.trunk`, `amrita-pot.mouth`, or any part the manifest lists. It crops neighbours on
      purpose, so the checker does not test it for clipped actions (it only needs `on`).
    - `"push": 0.06` on any camera key: a slow continuous push-in over the key's span (zoom +6% by its end).
  - `transition_in`: `cut`, `dissolve` (0.5 s), `double-exposure` (1.5 s overprint: the outgoing picture lingers
    semi-transparent over the incoming one, for before-and-after such as Shiva dissolving into Shiva), `fade-black`,
    `fade-white`, `whip` or `wipe`. `examples/object-detail.json` shows all of them.
  - `name_reveal`: a dramatic title for a major character (`{"who", "name", "epithet", "start", "duration"}`):
    letters come out of a blur as their spacing tightens, a gold rule draws under them, the epithet settles below.
    `preview.py` adds these itself (`tools/stickman/name_reveals.py`): one per major character, on the word where
    the narrator first says the name while they are in shot, with a low hit and shimmer in the mix.
- `camera_life` (episode, default 1): a slow, non-repeating drift of the drawn camera on every shot, so held shots
  breathe; 0 holds the frame still. `motion_blur` (default true): thrown props, leaping and flying figures and fast
  camera pans are smeared along their path, measured on screen so a followed figure stays sharp
  (`src/engine/motion-life.ts`). Neither changes the planned camera the checker and tests use.
- `duration` is a minimum: `preview.py` lengthens a scene to fit its narration.
- `theme` (episode, default `"myth-dark"`): the shared look for documentary overlays and cards: fonts, colours,
  spacing, grain and vignette, motion timing and the end card's line (`src/theme/themes.ts`). Give a theme's name,
  or overrides on top of one: `{"base": "myth-dark", "palette": {"accent": "#9fd3ff"}, "locale": "en-IN"}`. A
  second look (for example a light poster style) is one more entry in `THEMES`. The fonts are bundled in
  `public/fonts` under the SIL Open Font License: Cinzel for display, EB Garamond for text, Oswald for figures and
  Courier Prime for the typewriter stamp.
- `stamp` on a scene: a date-and-place line typed in lower left, `{"date", "place", "sub", "style", "start",
  "duration"}`. `typewriter` types it with a caret; `stencil` thumps the letters in. The checker makes sure it has
  time to type and be read, and that it does not share the corner with a name reveal.
- `number` on a scene: a figure counted up with what it means, `{"value", "unit", "label", "of", "decimals",
  "prefix", "style", "layout", "start", "duration"}`. `layout: "over"` puts it on the right of the picture;
  `"full"` makes it the scene's picture. `style: "grid"` fills one cell per unit (up to 200), out of `of` when set.
  `style: "ring"` draws a glowing ring that fills to the share as the figure counts up (a percentage, at most 100);
  over a picture it sits on the right, below the courtesy line of full-screen footage, and it may go over a photo,
  clip or host shot.
  Figures are grouped by the theme's `locale` (`en-IN` writes 3,84,400).
- `map` on a scene, or `show: {"type": "map", ...}` on a version 2 topic beat, accepts `"base": "relief"` for
  shaded terrain from Natural Earth. Omit `base` or use `"base": "flat"` for the default country shading.
  The terrain follows the same camera for country and region names and for `[west, south, east, north]` boxes.
  See [the Ellora topic](../stickman/topics/kailasa-ellora-relief.json).
  `"style": "glow"` is the satellite look: darkened relief tiles with the regions glowing red. A scene's
  `map_beside` (`{photo | clip, caption, start}`; a topic map's `beside`) slides a photo or short clip in on a panel
  beside the glowing map.
- `person` with `"style": "strap"` is a red name strap low on the left (name, role, years) instead of the card; like
  the card, it may go over a photo, clip or host shot. Marks on a photo add a red circle and a yellow name tag.
- `card.number` and `card.emblem` on a chapter card: the chapter's number, drawn large, and an icon from the
  library above the title. `tools/stickman/episode_packaging.py` fills in the number.
- `chart` on a scene fills the frame with a bar, line, rank or share (donut) chart. Give `kind`, `heading`, `source`, optional
  `unit`, and `series` with two to eight `{label, value, start, highlight?, at_word?}` points.
- `facts` on a scene fills the frame with three to five `items` under a `heading`. Each item has `text`,
  `start` and optional `icon` and `at_word`. See the [topic guide](../../JSON_QUEUE_HANDOFF.md#chart-and-facts-beats)
  for writing both cards in a version 2 topic.

Examples: `pandora-jar.json` (phase 0 proof), `icarus-benchmark.json` (three Icarus shots rebuilt as data),
`showcase.json` (night light, rain, flight, wipe and whip transitions, leaves, dust), `pandora-short.json`
(five-scene story with three characters), `action-reel.json` (throw, push, climb, sleep and more) and
`cast-lineup.json` (every body type with different outfits) and `world-tour.json` (eleven scenes across
settings, props, icons, weather and graphics) and `documentary-kit.json` (a 60 s sample with both stamp
styles, two chapter cards and three number reveals; its narration is sample text).

## Layout

| Path | What |
|---|---|
| `src/spec` | Episode schema and the checker that reports what cannot be drawn |
| `src/engine` | Timeline, paths, layout, camera and depth layers, lighting, scenes, captions, transitions |
| `src/rigs` | Characters: skeleton, body types, poses and kinematics (`body.ts`), costumes and faces (`Person.tsx`), the Icarus flyer and wings |
| `src/world` | Palettes, the setting kit, outdoor and indoor settings, the prop library, icons, effects |
| `src/graphics` | Infographics ported from the Java renderer |
| `src/theme` | The shared theme, bundled fonts and motion helpers |
| `src/documentary` | The date-and-place stamp and the number reveal |
| `public/fonts` | Bundled fonts and their licences |
| `manifest.json` | What the library can draw, for the planner; a test keeps it current |
| `examples` | Hand-written test episodes |
| `tests` | Checker tests and reference frames |

## Tests

```sh
npm run typecheck && npm test
```

The frame test renders key frames and compares them with `tests/reference`. After an intended visual
change, run `UPDATE_REFERENCES=1 npm test` and look at the new PNGs before committing them.

## Commons photos in version 2 topics

Use an exact Commons file title in a `photo` or `before_after` beat. Both types fill the frame and include attribution. Use `commons.py search` to find eligible titles, then `get` to cache the JPEG and its credit. The compiler fetches uncached titles automatically. It accepts public domain, CC0, CC BY, and CC BY-SA files.

```sh
python3 tools/stickman/commons.py search "Kailasa Ellora"
python3 tools/stickman/commons.py get "File:Ellora Caves, India, Kailasa Temple.jpg"
python3 tools/stickman/compile_topic.py check tools/stickman/topics/kailasa-ellora-photos.json
python3 tools/stickman/quality_gate.py sheet tools/stickman/topics/kailasa-ellora-photos.json storage/cache/photo-sheets/kailasa
```

A `photo` in an episode defaults to `"style": "full-bleed"` with a warm grade and one smooth move; documentary topics compile photos to `"style": "framed"`, the media frame (72% wide, rounded, over a blurred copy of the picture, keyword or heading above and caption and credit below, a slow 3% push on the frame). Keep `"full-bleed"` for wide atmosphere shots: the quality gate warns past 1 in 4 photo shots. Clips play full screen by default, with an old-film vignette and one small courtesy line in the top-right corner (`"frame": "film"` puts a clip in the media frame instead), and the gate does not count them. Use `"grade": "bw"` for archival monochrome. A photo takes an optional `caption` and `heading` of up to 8 words and 48 characters each. `focus` accepts `center`, `left`, `right`, `top`, and `bottom`. `move` accepts `push-in` (the default), `pull-out`, `pan-left`, and `pan-right`. The documentary gate allows up to 6.5 seconds per photo. `at_word` or `at` cues the heading and caption.

A `photo` or `clip` accepts up to six timed `marks`. Author coordinates as fractions of the uncropped source, with `(0,0)` in the upper left. A circle uses center `x,y` and radius `r` along both normalized axes. A box uses center `x,y` and size `w,h`. An arrow runs from `x,y` to `to_x,to_y`. Set `at_word` to a word spoken in that shot or give `at` in seconds from the shot's start. Optional fields are `label` and `color` (`red`, `white`, or `yellow`). Set `group_label: {text, at_word}` for a bottom-right label, and `dim_previous: true` to turn earlier marks white. On clips the marks use a fixed position in each source frame.

Marked photos default to a gentle push toward the marks. The compiler checks the complete outlines and name tags against the picture safe area for the whole move. To place marks, use the source grid written under `storage/cache/marks/`. Use `beat:2` to select the second picture in an authored `shows` list. For clips the grid uses the first frame of the prepared segment.

```sh
python3 tools/stickman/compile_topic.py marks tools/stickman/topics/preview-dhruv-marks.json cabinet
python3 tools/stickman/compile_topic.py check tools/stickman/topics/preview-dhruv-marks.json
```

A `photo`, `cutout`, or `map` can also carry a timed gold keyword, for example `"keyword": {"text": "10 July 1856", "sub": "Austrian Empire", "at_word": "July", "place": "left"}`. Positions are `top`, `center`, `bottom`, `left`, and `right`. On a map, `"base": "paper"` gives the map parchment and timed red pins with typed labels.

A `split` takes `left` and `right` objects, each with a Commons `file` or a Commons `search` query and an optional `keyword`. Set a one-word `heading` over the divider and choose its `colour` (`orange` or `blue`). A `wave` takes a `label`, an optional hex `colour`, and an optional `frequency` of 0.5 to 8 cycles across the frame.

Set `"transition": "leak"` on the incoming beat for a 0.4-second film burn. Documentary shots default to a leak between consecutive photos, before/after cards, cutouts, or splits. The host always cuts at the spoken boundary.

A `before_after` takes `before` and `after` objects, each with a `file` and a `label` of up to 3 words and 20 characters. It also takes an optional `heading` of up to 8 words and 48 characters. Use `at_word` or `at` to cue the wipe. It starts at 2 seconds by default.

```json
{
  "type": "before_after",
  "before": {"file": "File:Kailash temple,Ellora,1880 (1).jpg", "label": "1880"},
  "after": {"file": "File:Ellora Caves, India, Kailasa Temple.jpg", "label": "Modern view"},
  "heading": "Kailasa across time",
  "at": 2
}
```

The cache lives at `storage/cache/commons/`. The compile command copies assets alongside the staged episode under `images/commons/`. Keep that directory with the episode if you move it. The topic's generated YouTube description includes a deduplicated Photos credit block.

## Desk host in version 2 topics

Use a `host` show to cut to the same presenter between documentary cards.
The default presenter is the front-facing man in a red tee with cream trim.
Set `meta.host` once to use a different front-view human cast look.

```json
{
  "id": "back-at-desk",
  "say": "Two details stand out.",
  "show": {"type": "host", "framing": "angle", "gesture": "count", "at_word": "Two"}
}
```

Framing defaults to `medium`. Use `close` for a head-and-chest shot or
`angle` for an off-centre view of the same set. Choose `open`, `point`,
`count`, `shrug`, or `none`, or omit the gesture for gentle open-hand
emphasis on stressed words. Use `at_word` to cue a specific gesture.
The compiler uses plain cuts into and out of the host, and the usual captions
can play over the desk shot.

Use `beside: {"file": "File:Neil Armstrong official.jpg", "name": "Neil Armstrong", "at_word": "Armstrong"}`
on the host show to slide in a credited portrait under a black name strip. Use `search` in place of `file`
to choose a freely licensed portrait by query. Put
`{"type": "stamp", "style": "chip", "date": "20 JUL 1969", "at_word": "July"}`
in the beat's `over` array to type a date chip at the top left of the host shot.

For documentaries, aim for shots around 1.9 seconds, with roughly 35% presenter, 35% footage, 15%
highlighted book pages and 10% annotated photos. Aim for faces in around 85% of frames.
Every shot either moves (clip), points (marks), proves (page/quote/wiki/headline) or is the host.
Average non-host shot length warns above 2.6 seconds and fails above 3.5 seconds. A non-host shot
over 4.5 seconds needs a page, quote or chart with a timed reveal still running. Mix at least two
shot types in beats over 6 seconds. Keep bare photos to at most 25% of runtime and separate them with
other shot types. Use at most one full-screen title per chapter and 5% of runtime. Put keywords
over footage or marked photos.

The host's mouth follows the narration pipeline's word intervals even when
captions are disabled. A hand-authored episode can provide scene `words` as
`{t, text, end?}` objects with scene-relative seconds. Caption word timings
are also supported. When a shot has a chip or portrait, the contact sheet samples the
overlays. Otherwise it samples an open mouth when word timings are available.

```sh
python3 tools/stickman/compile_topic.py check tools/stickman/topics/preview-dhruv-pace.json
python3 tools/stickman/compile_topic.py compile tools/stickman/topics/preview-dhruv-pace.json /tmp/dhruv-pace/episode.json
cd tools/animator
npx tsx render.ts stills /tmp/dhruv-pace/episode.json tests/output/host commander@2.4
```

## Evidence cards in version 2 topics

[The Iron Pillar sample](../stickman/topics/iron-pillar-evidence.json) uses all four cards. Set `at_word` to one word from the beat's `say`, or set `at` in seconds. The compiler estimates the cue and the narration pass adjusts it to the spoken word. The cue starts a highlight or quote reveal. On a search card it finishes typing and starts the suggestion rows.

| `show.type` | Fields |
| --- | --- |
| `wiki` | `article` (up to 72 characters), `lang` (defaults to `en`), `highlight` (an exact substring of the intro, up to 90 characters), optional `photo` (exact Commons `File:` title) |
| `search` | `query` (48 characters), optional `suggestions` (3–4 rows, 68 characters each). When omitted, the card shows three illustrative suggestions derived from the query. |
| `headline` | `outlet` (36), `date` (26), `headline` (105), required source `url`, optional `dek` (120), exact `highlight` (60), `style` (`print` by default, `web`, `cover` for a magazine cover on a wooden table, or `front` for a newspaper front page), optional `photo`, and `retrospective` (boolean) |
| `post` | `name` (42), `date` (26), `text` (200), required source `url`, optional `handle` (36), Commons `portrait`, `replies` and `likes` |

Use the original published wording for headlines and post quotes. Set `retrospective: true` to label later coverage with a small RETROSPECTIVE tag. The topic check warns when an unlabelled headline is more than five years after the latest topic event. The compiler fetches plain Wikipedia intros through the Action API, caches API responses under `storage/cache/wikipedia/`, and embeds the intro in the episode. The render shows an excerpt around the exact highlight and credits Wikipedia. The generated YouTube description lists the Wikipedia, headline and post URLs, plus credits for any Commons photos. Rendering the episode uses the embedded text and the staged image files.

```sh
python3 tools/stickman/compile_topic.py check tools/stickman/topics/iron-pillar-evidence.json
cd tools/animator
npx tsx render.ts check tests/fixtures/evidence-cards.json
npx tsx render.ts stills tests/fixtures/evidence-cards.json tests/output/evidence-cards wiki-entry@2.5 find-reporting@2.5 news-clipping@2.5 news-web@2.5 public-post@2.5
```

## Book and article pages

Use a [page beat](../../JSON_QUEUE_HANDOFF.md#book-and-article-excerpts) for a justified excerpt with
a narration-timed marker. The page pushes in toward the marked rows. Highlights use yellow, while
underlines and redaction bars use red. When the beat omits the marked phrase from its narration, the
marker sweeps one line every 1.2 seconds. An optional inset sits at the top right. A photo or silent
clip background places the passage on a smaller aged-paper card.

```sh
python3 tools/stickman/compile_topic.py check tools/stickman/topics/preview-dhruv-pages.json
python3 tools/stickman/compile_topic.py compile tools/stickman/topics/preview-dhruv-pages.json /tmp/dhruv-pages/episode.json
cd tools/animator
npx tsx render.ts stills /tmp/dhruv-pages/episode.json /tmp/dhruv-pages/stills book-page@7.6 article-redaction@6.6 photo-card@7.6
```

## Kinetic titles and dark chapters

Give a beat a `title` show to fill the frame with one to three words. Use an explicit newline to arrange the words across lines of up to 14 characters each. The optional `sub` is one line of up to 48 characters. The title uses the theme's staged figures or typewriter face and shrinks to fit the safe area.

```json
{"type":"title","text":"STEP 1\nSCRIPTING","sub":"Start with one clear idea","style":"slam","colour":"#ffb793","at_word":"step"}
```

`glow` (the default) brings the text in with light streaks. `slam` adds a brief flash and shake. `type` writes the title with a cursor. `count` counts from zero and accepts numeric text such as `1806` or `1,234.5`. Set `at_word` to a word from the beat's narration, or use `at` in seconds. The title starts at the beginning of the beat by default. The compiler leaves time after the entrance to read it.

Chapter and legacy cards in topics with no `tradition` or with the series `History Stories` use the dark gradient and display `CHAPTER N` in card order. Set `meta.chapter_style` to `"dark"` to use the same style for a myth topic. Other myth topics keep their existing chapter treatment. In episode JSON, use `scene.kinetic_title` with `start` in seconds for the title, and `card.style: "dark"` with `card.chapter: true` for a dark chapter. The sample topic is `tools/stickman/topics/kinetic-titles.json`.
## Cutting between pictures in a topic

Give a beat a `shows` array when its narration should carry across pictures. The first picture starts with the line. Each later picture can give an `at_word` to start on that word. Without a cue, the compiler chooses a word near a natural break. Inside a show, a timed item such as a map pin uses a word spoken during that picture.

```json
{
  "id": "changing-views",
  "say": "Kailasa was carved into rock at Ellora. Here in Maharashtra, it stands among the Ellora caves.",
  "shows": [
    {"type": "story", "place": "hindu-temple", "shot": "wide"},
    {"type": "map", "view": "region:Maharashtra", "at_word": "Here"}
  ]
}
```

Each authored picture needs at least 1.8 seconds. Long single-picture beats get reframed automatically. Timed cards keep their reveals running through the camera changes. The pacing report in `quality_gate.py check` gives the average and longest shot and flags any picture held over five seconds outside the cold open, cards, and host scenes.

The complete example is in `tools/stickman/topics/fast-cuts-sample.json`.
## Evidence boards and photo cutouts

Use `show.type: "board"` for one to six pieces of evidence on a cork board. Give each item a unique lowercase `id`. The camera moves to each item in order.

- A `photo` needs an exact Wikimedia Commons `file` title. It can take a `caption`, `tone` (`colour`, `bw`, or `sepia`), and `fastener` (`pin` or `tape`).
- A `note` takes short `text` and an optional `source` URL. A `clipping` needs `text`, a verbatim `highlight`, and the original `source` URL. The clipping uses a generic bulletin masthead.
- Set `strings` to pairs of item IDs. Each thread draws once both items have appeared. Give `circles` an item ID for an outline or `{"id": "date", "word": "1872"}` to circle text inside an item. Set `film: true` for perforated film edges.

Use `show.type: "cutout"` with `colour` (`red`, `green`, `blue`, or `yellow`) and an optional `label`. The default `subject` layout takes a Commons `file` and up to six `icons` such as `{"icon": "camera", "at_word": "photograph"}`. An optional `eye_bar: true` needs `eyes: {x, y, w}`. Measure `x` from the left edge, `y` from the top to the bar’s centre, and `w` across the photo, all on a 0–1 scale. Set `layout: "wall"` and give three to six `items` with `file` and optional `caption` and `tone` for a polaroid gallery.

Each board item, cutout icon, and wall photo takes `at_word` or `at`. Reveals keep their array order with at least 0.7 seconds between starts. Photos use the Commons cache and carry author and licence on screen and in the YouTube description.

Check the sample and stage the Commons JPEGs beside the stills fixture from the repository root.

```sh
python3 tools/stickman/compile_topic.py check tools/stickman/topics/iron-pillar-case-board.json
python3 tools/stickman/compile_topic.py compile tools/stickman/topics/iron-pillar-case-board.json tools/animator/tests/output/case-board/compiled.episode.json --no-stage
cd tools/animator
cp tests/fixtures/case-board.episode.json tests/output/case-board/
npx tsx render.ts check tests/fixtures/case-board.episode.json
npx tsx render.ts stills tests/output/case-board/case-board.episode.json tests/output/case-board evidence@1.05 evidence@2.1 evidence@5.7 pillar-cutout@4.4 pillar-wall@8.2
```
