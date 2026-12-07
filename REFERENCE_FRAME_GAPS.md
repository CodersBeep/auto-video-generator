# Frame gaps: The Knowledge Stream compared with our Hanuman render (2026-12-07)

These are the sheets that were compared, both in `storage/temp/reference-compare/`:
- `reference-shots.jpg` has one frame for each shot of 3ERq3n2dxhU.
- `hanuman-ours.jpg` has one frame every 10 s of `hanuman-ava.mp4`.

A ✱ marks a gap that a running wave-1 agent already covers (phases 1, 1b, 2, 3 or 5 of HANUMAN_REVIEW_PLAN.md).
Every other item is new work.

## 1. Look and light (the biggest visual difference)
| # | Reference | Ours | Fix |
|---|---|---|---|
| L1 | Mostly dark scenes: indigo, purple and near-black skies, with warm glows from inside the scene. Daylight scenes are rare and warm (gold or pink dawn) | Bright pastel daylight in almost every shot: pale sky, white sun, snow | A **mood grade for each scene** (night, dusk, dawn, cosmic, sacred, dread). The director picks it from the line; it tints the sky, the ground and the figures and adds a glow |
| L2 | Volumetric light: a cone behind a god, rays from above, a ground glow, haze bands across the frame | Flat; rays appear only as a "burst" effect | **Light cones, haze bands and a ground glow** as layers of the place that the director can turn on |
| L3 | Figures are shaded: a rim light, soft gradients, ornaments that catch the light, so they look like painted wooden puppets | Flat fills with no shading | **Shading on the rigs**: a gradient on the body and limbs, a rim light from the key light, a highlight on gold |
| L4 | A strong vignette and paper grain in every frame | A light vignette on some shots | Grain and vignette on every shot, stronger at night |

## 2. Characters
| # | Reference | Ours | Fix |
|---|---|---|---|
| C1 | Heroes are 60–80% of the frame height, centred and facing the camera | Small, standing in profile at about 30% | ✱ 1b front view and the existing Phase 0 framing. Check after the merge |
| C2 | Full iconography: four arms holding the conch, discus, mace and lotus; a sun-disc halo with petals; the 5-headed Shesha hood; a blue throat; tall gold crowns | Crowns and single halos only, two arms | **Multi-arm rigs** (4 or more arms, each holding an item), **petal and sun-disc halos**, and **canopies** (serpent hood, umbrella) behind a figure |
| C3 | **Seated** figures: Shiva in meditation, devas sitting in rows, a god on a throne | Everyone stands | **Seated and lotus poses**, plus thrones |
| C4 | **Mask close-ups**: Rahu's face fills the frame with fangs, glowing eyes and a flame crown; Garuda's head and shoulders sit in a fan of feathers | Our close-ups are bland, flat cartoon faces | **Emblem close-ups**: a symmetric, frame-filling portrait of a monster or god, with its fierce features (fangs, glowing eyes, a flame or feather crown) |
| C5 | Asuras are red-brown with fangs; devas are gold and white | ✱ casting covers part of this | Check after phase 1 merges |
| C6 | Giant beings shown by scale: Vasuki wrapped round a mountain, the Halahala as a dark mass with eyes | ✱ phase 2 giant rigs (Norse) | Generic **coil-around** (a serpent wrapped round a prop) and a **dark entity with eyes** |

## 3. Shot types that we cannot make yet
| # | Reference | Fix |
|---|---|---|
| S1 | **Cosmic diagrams**: a sun inside a zodiac ring with orbiting planets, and an eclipse with the sun, the moon and a portrait in a circle | A `diagram` shot: rings, orbits and celestial bodies, plus circular portrait insets |
| S2 | **Inset frames**: a circular window into a treasury, a portrait medallion, an ornamental arch framing an inset | An `inset` layer: a circle or arch mask showing a second set, over the main set |
| S3 | **Top-down and abstract views**: a serpent coil seen from above, a black stain spreading on the milk ocean, concentric ripples | A `top-down` view for the ocean, the ground and coils. A **spreading stain** effect |
| S4 | **Underwater cross-section**: the surface line, fish, light shafts going down | An underwater place with its surface line |
| S5 | **Cosmic void**: a purple nebula with dark swirls, for creation and poison | A void place with animated swirl (part of Phase 4 in REFERENCE_GAP_PLAN.md) |
| S6 | **Big set pieces**: a mountain with a serpent and two crowd rows pulling against each other | Compose a giant prop with a coil and two crowd rows (needs ✱ crowd rows) |

## 4. Crowds and depth
| # | Reference | Ours | Fix |
|---|---|---|---|
| D1 | Rows of 6–12 identical figures, standing or seated, across the frame | 3–5 different figures in a line | ✱ phase 3 army and crowd rows. Seated rows need C3 |
| D2 | **Silhouette crowds**: dark layered rows behind the lit front row, with flags, tents and lamps on water (the Kumbh scene) | None | A silhouette crowd layer and floating-lamp props |
| D3 | Depth: foreground silhouettes, mist between layers, the far background blurred | One flat layer of scenery | Fore, mid and back layers with haze between them |

## 5. Places
| # | Reference | Ours | Fix |
|---|---|---|---|
| P1 | Each passage has its own world (heaven spires on clouds, the milk ocean, the void, underwater, the riverbank) | The same snowy mountain backs about 10 shots in a row, and a village or boat shows up uninvited | ✱ phase 3 (place words, no unrequested boats). Also **more places**, and stop reusing the generic mountain |
| P2 | Symbols are drawn in the house style (the amrita pot glowing) | A treasure chest standing in for "opened his eyes" | ✱ phase 4 symbol table |

## 6. Edit
| # | Reference | Ours | Fix |
|---|---|---|---|
| E1 | Slow dissolves and double exposures inside a passage; slide or wipe moves between faces | Mostly cuts | Dissolves inside a held set by default, and a double exposure for before-and-after |
| E2 | No chapter cards on screen in this video | "2. The Leap" chapter cards | Keep them (decided 2026-12-07; the Garuda video has them) |

## Wave 2 (approved 2026-12-07; starts after wave 1 merges)
1. **Look**: L1–L4, the mood grade, light layers, rig shading, grain, depth haze and D3. This touches the animator's style, world and rig files.
2. **Iconography rigs**: C2, C3 and C4, with multi-arm, halos, canopies, seated and lotus poses, thrones and emblem close-ups.
3. **New shot types**: S1–S5 and D2, with diagrams, insets, top-down views, the stain effect, the underwater place, the void and silhouette crowds, all wired into the director's shot types.
4. **Edit**: E1, dissolves and double exposures.
Then S6 and C6, the composed set pieces, once crowd rows (wave 1) and coils exist.

Each item is generic and is not tied to one myth. Each gets a before-and-after frame sheet against `reference-shots.jpg`.
