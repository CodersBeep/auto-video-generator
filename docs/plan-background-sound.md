# Plan: background music and sounds for documentaries

15 December 2026. Status: **built** (steps 2 to 4). The new sounds and the four beds are synthesized until CC0 recordings are dropped in (step 1, see tools/stickman/assets/README.md); steps 5 and 6 are the owner's sample and the full render.

The narrator is not part of this plan. The owner approved Tara's smooth pacing on 15 December 2026 (sample A), and it stays as it is.

## What is wrong now

Measured on version 1 of the Purulia video:

- It has **no sound effects**. The app picks effects from the actions and places in drawn myth scenes, so an article, map, clip or host shot triggers nothing.
- The music is the same "calm" mood in 61 of 71 shots.
- The sound library was made for myths: temple bells, hooves, thunder. It has no aircraft, paper, stamp, press cameras or cell door.

## Rules

1. Every file is CC0 or public domain, with its source listed in `tools/stickman/assets/README.md`.
2. Tara always comes first. Music and sounds drop under her voice.
3. Few sounds, each tied to what is on screen. The owner found an earlier video "too noisy" (3 December 2026).
4. Nothing plays under a real person's voice clip.
5. No invented gunshots, explosions or screams over real footage.

## Part 1: background music

The mood changes only at a chapter or a big turn in the story.

| Part of the Purulia video | Music |
|---|---|
| Opening: guns fall from the sky | Tense, low pulse |
| Chapter 1, The Customer | Quiet mystery |
| Chapter 2, Open Sky | Mystery, slowly building |
| "They had got away with it" | Drops out |
| Chapter 3, One Man Missing | Tense, then sad and sparse after the arrests |
| Chapter 4, The Letter | Quiet mystery |
| "It went by registered post" | Silence, so the line lands |
| Ending | One soft swell, then out |

**To find:** 4 investigative beds: tense pulse, quiet mystery, slow build, sad and sparse. The 13 tracks we have are mostly classical and Indian, and suit myths better.

## Part 2: sounds

**Automatic, from what is on screen**

| On screen | Sound | Level |
|---|---|---|
| Article or court page | Paper slide | Low |
| Headline | Soft paper hit | Low |
| Big number | One low hit as it lands | Low |
| Map route | Faint propeller hum while the line draws | Very low |
| Date chip | Short typewriter | Low |
| Chapter card | Low boom with a tail | Medium |
| Host | Nothing | Off |

**Chosen by hand, for key moments**

| Moment | Sound |
|---|---|
| Opening line | Night crickets, then a propeller plane passing |
| Parachutes found in the fields | Cloth rustle |
| On the runway at Varanasi | Plane cabin hum that stops on "nobody looks inside" |
| 300 feet against 300 metres | Low hit, then a crate landing on soil |
| Forced down at Bombay | Jet flyover |
| The arrests | Press camera shutters |
| "Got life in prison" | Cell door |
| "Registered post" | Rubber stamp |

**Limits:** at least 3 seconds between sounds, at most 25 in a 4-minute video, and never the same one twice in a row.

**To find:** about 12 sounds: propeller plane, cabin hum, jet flyover, cloth rustle, crate landing, paper slide, paper hit, typewriter, rubber stamp, camera shutters, cell door, low hit. Crickets and booms are already in the library.

## How it would be built

1. Find the sounds and music, set their levels and record each licence.
2. Add the automatic sounds for pages, headlines, numbers, maps, date chips and chapter cards.
3. Let a topic file choose a `sound` for a moment (or `none`) and a music mood for a chapter.
4. Add checks: sound count and spacing, nothing under a voice clip, final loudness still -14 LUFS, and a warning when a documentary has no sounds.
5. Render a one-minute sample for the owner to judge by ear.
6. After approval, render the full video with sound. The narration is already recorded by then, so this costs no extra ElevenLabs credits as long as the script does not change.

## Cost

Nothing. The sounds and music are free, and the narration is reused.

## Needs the owner

1. Say when to start building.
2. Listen to the one-minute sample and say what is too loud, too much or missing.
