# Matching the reference: gap list and plan

The reference is The Knowledge Stream, "Why the Gods Needed Their Greatest Enemies?"
(https://youtu.be/3ERq3n2dxhU), an 8.5-minute telling of the Samudra Manthan. It is compared here with
our test render of the same story (`storage/temp/churning-test/churning.mp4`, 2026-12-06).

The reference is **cut-out puppet animation**: flat, rigid figures on flat layered backgrounds, moved by the
camera and lit with glows. That is the same kind of video our engine makes. The gap is in what we draw and
how we frame it, not in the architecture.

## 1. Measured differences

| Area | Reference | Our test | Status |
|---|---|---|---|
| **Hero framing** | One subject per shot, sometimes two, at 60–80% of frame height, centred | 3–4 small figures in a row at about 30% of frame height | Phase 0 (agent running) |
| **Facing** | Gods and sages face the camera in iconic, symmetric poses | Everyone in profile; the front-view rig (af9e2fd) was never used | Phase 0 (agent running) |
| **Character design** | Each deity is recognisable at a glance. **Vishnu:** blue, four arms, conch and discus, under Shesha's hood. **Shiva:** blue throat, serpent, matted hair. **Devas:** tall gold crowns, coloured dhotis. **Asuras:** red-brown skin, fangs. **Durvasa:** white beard, hair bun, beads | Generic thin figures in tunics; a halo or a crown is the only marker | Phase 2 |
| **Places** | Very simple flat worlds. **Ocean of milk:** white with rippled rings. **Sky:** indigo with stars and a row of clouds. **Heaven:** gold spires on clouds. **Forest:** dark green trunks. **Halahala:** dark cosmic void. Paper grain and a vignette over all of them | A busy painted image backdrop reused in every scene, ocean lines included | Phase 0 (image backdrops off), Phase 1 |
| **Place follows story** | The chapter's world changes as the story moves: heaven, then the forest, then the ocean | Everything in one place | Phase 0 (agent running) |
| **Scale contrast** | Extreme wides of tiny figure rows on a vast ocean; a giant face filling the frame | All shots at the same size | Phase 3 |
| **Crowds** | Gods and asuras as rows of 4–12 identical figures | One of each | Phase 3 (the engine may need a crowd item) |
| **Effects** | Light cones, rays, glows, sparkles. Halahala is a dark shape with glowing eyes. Lakshmi's arrival is a burst of light. An ornamental arch frames an inset | Few effects | Phase 4 |
| **Signature images** | Hand-drawn, in the same style as the characters | Image-model pictures: good, but more detailed than the rest of the video | Keep; prompt for a flatter style |
| **On-screen text** | None: no subtitles, no labels, no headlines | Subtitle bar, headline boxes and name cards | Headlines and name cards off (done). Subtitles stay (decision of 2026-12-03) |
| **Pace** | About 53 picture changes in 510 s (one every 9–10 s), mostly slow dissolves; about 149 words a minute | About one scene every 9 s | Close enough |
| **Opening** | Cold open on the most striking image (Rahu's face eating the sun), then a hook that ties the myth to today: eclipses, the Kumbh Mela, Shiva's blue throat, Dhanteras. Then the series line: "You're watching Gods, Monsters and Mortals" | "Most people assume…" over a generic shot | Phase 5 |
| **Structure** | 8 named chapters of 60–75 s each; conversational asides ("Imagine asking the people who threw you out…") | An 11-line test (short on purpose) | Phase 5 (the chapter format exists) |
| **Ending** | A "legacy" chapter linking the myth to the present, then a logo and subscribe end card | A question card and "Subscribe and tell me" | Phase 5 |
| **Sound** | Real pauses: 62 near-silent gaps (−50 dB, ≥0.3 s) in 8.5 min, so the music bed is quiet or absent between lines | 1 near-silent gap in 91 s, so a bed runs throughout | Phase 6 (matches the saved sound feedback) |

## 2. Plan

Each phase ends with a comparison before the next one starts:
1. Render the same Samudra Manthan test.
2. Build a frame grid at matching story moments beside the reference.
3. Score it with the vision judge.
4. Have the user look at it.

Tests run through the model bridge; images come from the free Cloudflare quota.

- **Phase 0. Clean up and frame**
  - Done: headline boxes off, name cards off, image backdrops off by default, set-piece spacing relaxed.
  - Running: front view as the default for heroes, at most two large centred actors per shot, each scene's
    place chosen from its narration.
- **Phase 1. Flat worlds**
  - Restyle the library places used in myths into the reference's flat look: milk ocean, starry sky with
    cloud rows, heaven of gold spires on clouds, dark forest, cosmic void, demon camp.
  - Add paper grain and a vignette.
  - Code-drawn; no image model.
- **Phase 2. Deity drawings**
  - Front-facing iconographic rigs, larger on screen.
  - Characters: Vishnu, Shiva, Brahma, Indra, Lakshmi, a sage, a generic deva and a generic asura, then the
    Greek and Norse figures.
  - This is the largest phase, and the roadmap's deity library.
- **Phase 3. Crowds and scale**
  - A crowd item: a row of N identical figures.
  - Extreme-wide shots with tiny figures, and giant close-ups.
- **Phase 4. Atmosphere and effects**
  - Light cones, rays, glows, the dark-entity shot, an ornamental arch inset.
- **Phase 5. Script and format**
  - Present-day hook, series line, 8–10 minute chapters, conversational asides, a legacy ending and an end
    card.
- **Phase 6. Sound**
  - Quiet beds and real pauses, as in the reference.

The signature images stay on the image model, prompted toward the flatter style of the reference.

## 3. Direction: measured from the reference shot by shot (2026-12-06)

The shot list is at `/private/tmp/claude-501/s/704365051832/scratchpad/shots/`: `shots.tsv` holds cut times and lines, and `longA.jpg` and `longB.jpg` sample frames inside the long passages.
The reference rarely hard-cuts; passages of 50 to 80 s are chains of slow dissolves, with a new picture every 4 to 7 s.

| Rule in the reference | Example | Ours |
|---|---|---|
| **One picture per sentence**, showing that sentence's concrete noun or action | "garland" shows the sage offering a garland. "Bees came" shows bees round the elephant's head. "The elephant stepped on it" shows a giant foot crushing flowers | One staging per narration line, often 2 to 3 sentences |
| **The subject is what the sentence is about**: often an object or a detail, not a person | The pot of amrita alone, glowing. The moon. The white horse. Shiva's blue throat in close-up | People are always staged |
| **Hold the place, change the shot**: a passage stays in one set while the shots change inside it | The heaven spires hold for about 50 s: Indra on the elephant, then the sage, then the elephant's head, the foot, Indra alone, and the curse | The set changes, or the same wide two-shot repeats |
| **Scale for emphasis**: an extreme close-up on the decisive detail | The foot on the garland, Shiva's face and throat | Every shot is the same size |
| **Poses, not actions**: figures hold one pose with one small gesture; slow camera pushes and dissolves carry the motion | The sage holds out the garland, Indra raises a hand | Walk-tos, gives and several cues in each scene |
| **Before and after as a double exposure** | Shiva dissolves into Shiva; Indra and the elephant cross-fade | Not used |
| **Symbols for abstract lines** | Poison spreading as flowing lines; "something rose" as a light burst | Abstract lines get people standing |

### Phase 7: Direction (after Phase 3 merges)

Build these pieces:
1. **Sentence shots.** Split each line into one shot per sentence, timed from the voice word timings. Each shot is 3 to 7 s long, with dissolves inside a place and cuts between places.
2. **A shot type for each shot.** The types are:
   - character
   - object, where a prop or treasure stands alone, large and lit
   - detail, an extreme close-up on a prop or body part
   - place
   - symbol, using the Phase 4 effects
3. **A held set per passage.** Rotate the shots inside it, and never repeat the same framing twice in a row.
4. **Calm motion.** Each shot gets one pose and one gesture at most, plus a slow camera push by default.
5. **A rewritten director prompt** built around this grammar, with examples taken from the reference shot list.

Check the result on the same churning lines: compare our shot list with the reference's, beat by beat, then make the side-by-side render.
