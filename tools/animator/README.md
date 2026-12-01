# Animator

Renders staged `episode.json` files to video with [Remotion](https://remotion.dev/). It is replacing the
Java2D renderer in `tools/stickman`; see [ANIMATION_ENGINE_PLAN.md](../../ANIMATION_ENGINE_PLAN.md).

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

Direct commands:

```sh
npx tsx render.ts check examples/pandora-jar.json          # problems as JSON, exit 1 if any
npx tsx render.ts manifest                                 # what the library can draw
npx tsx render.ts video examples/pandora-jar.json out.mp4  # silent picture track
npx tsx render.ts still examples/pandora-jar.json lid-lifts 3.4 frame.png
npx tsx render.ts stills examples/showcase.json out/ night-glow@1.4 storm-sea@2   # many frames
npm run studio                                             # live preview in the browser
```

`ANIMATOR_CONCURRENCY` sets how many frames render in parallel (default: Remotion's choice).

## Episode format

`src/spec/schema.ts` defines it. The planner names what happens; the engine works out positions:

- `palette`: one colour set for the whole episode (`aegean` comes from the Icarus episode).
- `cast`: each character's look (rig, outfit, colour, accent, hair, beard, skin, `wings`), kept across scenes.
- `scenes[]`:
  - `setting`: `ancient-courtyard`, `sea` or `sea-from-above`, with `time` (dawn, day, dusk, night).
  - `actors` and `props`: placed at a slot (`far-left` … `far-right`, on the ground) or a frame point
    (`{"x": 0.5, "y": 0.3}`, for things in the air). They can stand `on` a prop; actors have a `pose`
    (`stand`, `fly`), `scale`, `tilt`, `emotion`; `z` overrides draw order; `hidden` starts them invisible.
  - `timeline`: `walk-to`, `reach`, `lower-arm`, `look-at`, `emote`, `recoil`, `open`, `close`, `pose`,
    `hide`, `show`, `move` (paths `line`, `arc`, `fall`, `drift`, `bounce`, `curve` through `via` points,
    with `spin`), `tilt`, `scale`, `shake`, `shed` (wings lose feathers) and `effect`.
  - Effects: `smoke`, `sparkle`, `dust`, `feathers`, `drips`, `splash`, `glow`, `rays`, `rain`, `leaves`,
    `sparks`, `bubbles`. An effect emits from an actor or prop (following it as it moves) or a fixed place.
  - `camera`: keys with a shot size (`establishing` … `insert`), a subject it follows, and `shake`.
  - `transition_in`: `cut`, `dissolve`, `fade-black`, `fade-white`, `whip` or `wipe`.
- `duration` is a minimum: `preview.py` lengthens a scene to fit its narration.

Examples: `pandora-jar.json` (phase 0 proof), `icarus-benchmark.json` (three Icarus shots rebuilt as data),
`showcase.json` (night light, rain, flight, wipe and whip transitions, leaves, dust).

## Layout

| Path | What |
|---|---|
| `src/spec` | Episode schema and the checker that reports what cannot be drawn |
| `src/engine` | Timeline, paths, layout, camera and depth layers, lighting, scenes, captions, transitions |
| `src/rigs` | Characters: standing rig (phase 2 replaces it), flyer and feather wings ported from Icarus |
| `src/world` | Palettes, settings, props, effects |
| `examples` | Hand-written test episodes |
| `tests` | Checker tests and reference frames |

## Tests

```sh
npm run typecheck && npm test
```

The frame test renders key frames and compares them with `tests/reference`. After an intended visual
change, run `UPDATE_REFERENCES=1 npm test` and look at the new PNGs before committing them.
