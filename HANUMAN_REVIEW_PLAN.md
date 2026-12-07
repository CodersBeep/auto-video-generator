# Review of "Why Hanuman Forgot His Own Power" and the fix plan

The video is `storage/temp/hanuman-full/hanuman-ava.mp4`, 8 min 17 s, narrated by Ava. It was made on 2026-12-06 through the free bridge.

For this review:
- 124 frames were sampled, one every 4 s, into the sheets in `storage/temp/hanuman-full/review/full/sheet0–5.jpg`.
- Each frame was read against its narration line.
- The staged episode was read to find the causes: `hanuman.episode.json` and `run.log`.
- The sound was measured.

Times are approximate positions in the video.

## Scorecard

| Area | Verdict | Notes |
|---|---|---|
| Story and script | Good | Clear arc across 8 chapters, the present-day hook, the series line and an echo ending. 15 lines were softened for the Gemini filter |
| Places | Mixed | The temple, heaven, the hermitage and the Lanka gate work. The shore passage is set in a palace, and the leap shows an empty sea |
| Casting | Poor | Child Hanuman uses the adult rig, and a generic village boy wanders through about 10 scenes |
| Action and set pieces | Poor | Almost every shot is figures standing. None of the five key moments (sun-fruit, vajra strike, fall, growth, leap) is shown |
| Shot choice | Mixed | Close-ups and crowds work. Some object shots are random: a treasure chest, a cobra, a wave icon, a saw |
| Sound | OK | -14 LUFS, which is right for YouTube. 107 real pauses. The voice is Ava, a stand-in until Orus |
| Ending | Weak | The question card shows twice, then "subscribe and tell me". There is no end card like the reference's |
| Packaging | Failed | One thumbnail phrase I wrote by hand broke the 2–5 word rule |

## Issues, most severe first

### A. The key story moments are not shown

This matters most: the story's big beats are told but never pictured.

| Time | Line | What we show | What it should show |
|---|---|---|---|
| 0:38 | "saw the sun as a ripe red fruit and leapt for it" | Adult Hanuman standing in a dark forest | Child Hanuman on a peak reaching for a huge red sun, and the sun drawn as a fruit |
| 1:30–1:45 | "Hanuman launched himself… arms wide, tail flying" | A figure standing on a white plain, then on a floating island | A flying pose: arms forward, body level, tail streaming, small against a huge sky |
| 1:49 | "He reached for it with open hands" | Hanuman standing in front of a faint sun icon | A hand reaching into the sun's glow, as an extreme close-up |
| 2:05–2:13 | "Indra raised his thunderbolt… found its mark" | Indra standing, a boy standing | Indra hurling the vajra, a lightning streak across the frame, a white flash |
| 2:17 | "The boy fell from the sky" | Indra standing | A small figure falling past clouds, rotated, with a motion trail |
| 2:25 | "He tumbled toward a rocky mountain" | Two adult Hanumans next to a floating rock | Falling figure, then the mountain |
| 6:05–6:13 | "His body grew taller… stood like a mountain" | Jambavan close-up, then a palace | Hanuman scaling up past the others, until he fills the frame and they look up |
| 6:33–6:49 | "With one great spring he crossed the sky… beneath him the ocean" | An empty sea and sky, with no Hanuman at all | Hanuman in flight over the sea (from above or a wide shot), Lanka on the horizon |

**Causes**
- The director has no **poses or set pieces** for flying, leaping, falling, hurling, growing or reaching.
- With only "stand", it chooses a static figure or an empty place.
- In the leap shot, the actor was dropped because "figures would sink in sea/sky" (the bridge agent's report). On sea or sky settings the engine refuses to place figures that are not standing on ground.

**Fixes (generic)**
1. **Action poses in the animator:**
   - `fly`: horizontal body, arms forward
   - `leap`: crouched launch, then extended
   - `fall`: tumbling rotation
   - `hurl`: throwing arm
   - `reach-up`
   - Each also needs a front or profile variant for monkey-head and human rigs.
2. **Airborne actors.** An actor marked `airborne` may sit over sea or sky with no ground check and drifts along a path. This fixes the "would sink" rejection.
3. **Scale animation.** A `grow` cue scales an actor from 1× to about 4× over the shot, with the camera pulling back. It is reusable for Hanuman, Vamana and any giant.
4. **Effect set pieces:**
   - `lightning-strike`: a jagged bolt along a path, plus a flash.
   - `sun-disc-large`: a huge sun that can be drawn as a fruit.
   - `motion-trail` for flyers and fallers.
5. **Director rule.** A sentence with a motion verb (leap, fly, fall, hurl, grow, reach) must stage that pose on the subject. It may never become an empty place shot or an object shot, which extends the "action lines show the action" rule from the churning fix.

### B. Casting

| Time | Problem |
|---|---|
| 0:38, 1:30–1:49, 2:09 | **Child Hanuman uses the adult rig** (`hanuman-child` has `rig: man`), so the "baby" is a grown Hanuman |
| 0:21, 2:13, 2:45, 3:13, 4:01, 4:49, 5:05, 7:57 | **A generic village boy (`villager-child`) appears wherever a line says "the child"**: beside Indra in heaven, in the sky, at the mountain, at the hermitage and at the temple. He even gets a full close-up for "His face tight with fear" (Indra's line) at 2:03 |
| 2:25 | **Two adult Hanumans** appear in one shot: the child and the adult both rendered as adults |
| 1:05 | The Kesari, Anjana and Vayu scene is fine, but Kesari is a plain man, not a vanara chief (no monkey head) |
| 2:41–3:20 | Brahma has four heads in the cast, but the front view stacks three faces, which reads oddly at 3:13. Vayu, a god, is drawn the same way as Varuna (blue skin, purple robe) |

**Causes**
- The cast step gives a young version the adult rig. Only a separate `child` rig exists, and it has no monkey head or tail.
- Line-to-actor matching sends the word "child" to the extra `villager-child`, not to the story's child (`hanuman-child`).
- Vanara and deity looks fall back to generic presets.

**Fixes**
1. **Age variants:** a `young` flag on any cast entry renders the `child` rig with that character's head, tail and colours. For example, `hanuman-child` becomes the child rig with a monkey head and a tail.
2. **Resolving "the child" and "the boy":** these resolve to the story's named young character when one exists. Generic extras never join a line unless the line names a crowd or bystanders ("villagers", "children", "people").
3. **No extra in a close-up:** a close-up or detail shot must be on a named cast member or a prop.
4. **One version per scene:** an adult and a child version of the same person never share a scene.
5. **Vanara looks:**
   - Kesari and Sugriva get the monkey head.
   - Angad is a monkey; at 5:13 he reads as a man in a yellow cap.
   - Jambavan as a bear works.
6. **Deity distinctions:**
   - Vayu: pale sky colours with a wind sash, not blue.
   - Brahma's four heads: show three faces only in profile, or a simpler single-face front with a beard.

### B2. Front-facing figures are missing

Hanuman, the vanaras and Jambavan are always in profile. The gods are front-facing only when they are plain humans.

**Causes**
- `director.has_front_view`, which mirrors `hasFrontView` in the animator, allows a front drawing only for a human head, one head and at most two arms.
- Hanuman, Kesari, Sugriva and Angad have `head: monkey`. Jambavan has `head: bear`. All of them are therefore always profile.
- The new iconographic front-facing deities are presets, and the Indian preset list holds only Vishnu, Shiva, Indra, Lakshmi, a sage, a deva, an asura and Dhanvantari.
- Brahma, Vayu, Agni, Varuna, Yama, Surya, Rama, Sita and Ravana get generic looks from `gods.py`.
- Brahma's four heads fail the one-head rule, so he renders as stacked faces (3:13).

**Fixes**
1. **Front drawings for animal heads:** monkey, bear, and the elephant head for Ganesha, in the same flat style.
   - Hanuman faces the camera in iconic shots: mace on his shoulder, chest out.
   - Jambavan faces the camera for his speech.
2. **More Indian front-facing presets**, the way Shiva and Indra were done:
   - Hanuman: adult and child, with a red-orange body, a gold mukut and the gada.
   - Rama: blue, with a bow.
   - Sita.
   - Ravana: ten heads, drawn front-on as a fan.
   - Brahma: four faces with three visible front-on, a beard, and the Vedas.
   - Vayu, Agni, Varuna, Yama and Surya.
   - Ganesha and Kartikeya.
3. **Hero framing:** one big front-facing hero in establishing and close shots of the main character, as the reference does with each deity.

### C. Places

| Time | Line | Problem |
|---|---|---|
| 5:20–6:13 | Jambavan at the shore, "Hanuman sat quietly on the sand" | **The scene is in a palace interior** (`indian-palace` is used 11 times), so the whole chapter 7 shore passage happens indoors |
| 4:57–5:09 | "a monkey army gathered on the sandy shore" | Three monkeys **standing in a boat**. The shore is right, but the boat is a sea-setting default and there's no army |
| 6:21–6:29 | "Hanuman climbed to the peak of the mountain" | A red rock slab (`sea-cliff`) passes for a mountain. Acceptable |
| 0:29–0:33 | Hook: "Red powder, a painted mace and a rising sun drift together" | A palace interior with a light burst, with no link to the line |
| 6:57 | "He carried his strength across the ocean" | A wave icon in front of a palace wall |
| 1:01–1:21 | Anjana prays on "a windy mountain" | A snowy mount-meru, which is fine. Mount-meru is used for 27 scenes, so the boons passage also sits on a snowy peak; heaven would read better |

**Causes**
- A passage's place can drift to a recent indoor set.
- The world plan picked `indian-palace` for "the monkey army" (possibly Kishkindha court thinking) and kept it for the whole sequence.
- Sea settings come with a boat by default.

**Fixes**
1. **Words in a line override the planned place:**
   - shore, sand, beach → coast or shore
   - forest → forest
   - peak → peak
   - This has to win over a held sequence. It is the same mechanism as the churning ocean passage, made general.
2. **No boat unless the line says boat, ship or sail.** `drop_unrequested_boats` exists for myths; it is not catching the sea setting here.
3. **Crowds:** "army" and "crowds" stage a crowd row, as the gods and asuras now do in the churning.
4. **Hook abstract lines:** each listed thing gets its own symbol shot (sindoor, then the mace, then the sun), not a palace.

### D. Shot choice

| Time | Problem |
|---|---|
| 2:45 | A **treasure chest** object shot during the boons. It is the "gift" icon, but it reads as a chest |
| 3:57 | A **cobra** for "Years passed", from the time-passing symbol table |
| 5:57–6:01 | A **saw** prop on the palace floor for "who once leapt for the sun" |
| 6:57 | A **wave icon** again |
| 4:33 | An **empty blurred shot** with a red ball for "But Hanuman looked down at his own hands, puzzled". It should be a detail shot of his hands |
| 3:21 | The light burst stands in for "One by one they began to give" |

**Fixes**
1. **Rework the symbol and object table:**
   - "years passed": seasons, sun and moon arcs, or a growing tree. Never a cobra.
   - "gift" and "boon": a glow passing from a god's hand to the child. Never a chest.
   - Remove the saw, which is a prop-word false match.
2. **Body-part detail shots** ("his hands", "his eyes", "his face") must render that body part, as the churning fix did for "foot". The blur-and-ball frame is a broken detail shot.
3. **A per-video check** fails when any object shot's prop is not named in its line or in the line before it.

### E. Motion and staging feel

- About 80% of shots are medium or establishing shots of figures **standing in a row facing the camera**:
  - the gods in heaven at 1:57 and 2:01;
  - the devas at the hermitage at 4:09;
  - the boons line-up.
- They read as a lineup, not a scene. The reference also uses poses and few actions, but each pose carries a **gesture**: offering, pointing, bowing or praying.
- **Fixes:**
  - The director gives each figure in a shot a gesture tied to its verb, such as giving, praying, pointing or cowering. The `point-at` gesture from the curse fix is the model.
  - A crowd row facing the camera is used only for "watched" and "gathered" lines.

### F. Pipeline bugs found

1. **Vision check did not run** on the long-form render. `run.log` has no "Vision round" lines and `hanuman.vision.json` holds one entry. The repair rounds that worked on the churning test were skipped here. Find out why: possibly the long-form path, or the cost cap.
2. **Final animator check:** it reports "could not check action framing (hanuman is not in scene s2)" for about 55 scenes. That is a bug in `tools/animator/src/spec/check.ts`, line 179: it looks up the wrong scene, so the action-framing check is effectively off.
3. **Six scenes were "simplified to an establishing composition"** (s30, s36, s50–s53), meaning their staging was thrown away. The sage-posture rule ("all actors stand in a sage scene") rejected the director three times.
4. **Packaging failed:** the thumbnail phrase had 6 words. The bridge reply was mine, not the model's.
5. **The question card appears twice** at the end (7:45–7:53), then the subscribe text. Show it once, followed by a short logo and subscribe end card as in the reference.

### G. Voice and sound (for the Orus render)

- Loudness is -14 LUFS integrated, with a 4.2 LU range: right for YouTube.
- There are 107 pauses of at least 0.3 s: close to the reference's breathing pace.
- Ava is a stand-in. Orus is the chosen voice; render tomorrow after the Gemini quota resets, and expect 3 requests.
- Check the music bed under the Orus pauses. The churning feedback asked for quiet beds or silence.

## Plan

Run each phase with Sonnet agents in worktrees, then review and merge. Re-render from the saved Hanuman episode after each phase where possible, so script tokens are not spent again.

| Phase | Work | Files | Size |
|---|---|---|---|
| **1b. Front-facing figures** (B2) | Front drawings for monkey and bear heads; Indian presets for Hanuman (adult and child), Rama, Sita, Ravana, Brahma, Vayu, Agni, Varuna, Yama, Surya and Ganesha | animator rigs and presets, gods.py, has_front_view | Large |
| **1. Casting** (B) | Young variants; "the child" resolves to the story child; extras only on crowd lines; no extras in close-ups; vanara heads; Vayu and Brahma looks | gods.py, director.py, hero.py, the cast prompt, rigs | Medium |
| **2. Action poses and set pieces** (A) | fly, leap, fall, hurl, reach-up and grow poses; airborne actors; lightning-strike, giant sun and motion trail; the director rule for motion verbs | animator rigs and effects, schema.ts, shotlist.py, director prompt | **Large: the biggest win** |
| **3. Places** (C) | Line words override the held place; no unrequested boats; army and crowd rows; one symbol per item in hook lists | director.py, shotlist.py | Small |
| **4. Shot and symbol table** (D, E) | Fix the cobra, chest, saw and wave picks; body-part details render; an object must be named; a gesture for each figure | shotlist.py, hero.py, animator props | Medium |
| **5. Pipeline bugs** (F) | Vision check on long-form; the check.ts scene lookup; the sage-posture rule; a single question card plus an end card | vision.py, preview.py, check.ts, packaging.py | Small |
| **6. Final render** | Orus narration (3 Gemini requests after the quota reset) and a full re-review at a 4 s frame grid | none | — |

Phases 1, 3 and 5 touch separate code and can run in parallel. Phase 2 is the largest and runs alongside them in the animator. Phase 4 follows Phase 2, because body-part details and gestures need the new poses.

**Verifying each phase**
- Re-stage the saved `hanuman.episode.json` and render stills at the times in the tables above.
- Write a before-and-after sheet for each issue.
- Run the unit tests.
- Make no paid calls.
