# Plan: Purulia version 3 (real documents, full-screen footage, photos, animated explanations, room to think)

15 December 2026. Status: **plan only**, except part 1, which is coded on the owner's Mac but not rendered or pushed.

## What the owner said about version 2

1. It is too fast. There is no time to react and think, and the documents move very fast.
2. The documents look like plain paper sheets. They should look like real documents.
3. Footage should fill the screen, with no frame around it.
4. There are hardly any photos, just videos.
5. Where something needs explaining, use the animation engine, not only maps.
6. Are the sounds good now?

## What version 2 really shows (measured)

| | Version 2 | Version 3 target |
|---|---|---|
| Tara talking | 81% of the time | about 73% |
| Music in the pauses | cuts to total silence | keeps playing |
| Documents and headlines | 14, about 4 s each | 8, 6 to 8 s each |
| Document look | typed text on a blank sheet | the real page |
| Footage in a frame | 10 of 13 clips | none |
| Photos | 7, 7% of the video | 12 to 14, about 18% |
| Animated explanations | none | 3 |
| Length | 4:21 | about 4:45 |

## Part 1: room to think (coded, not rendered)

- A new `think` pause of 0.6 to 2 s after a big line, with the picture held. Purulia has 24, the longest after "It went by registered post".
- Music plays through every pause and rises a little in the long ones.
- Tara's approved smooth sentences do not change.
- Re-tune the 24 pauses once parts 2 to 5 are in, and drop any that feel empty.

## Part 2: real documents

Show the page itself, the way a viewer would see it on a desk or a screen.

**How a document shot plays (6 to 8 s)**
1. The whole real page appears, with its masthead or court heading, and holds for 1.5 s.
2. The camera moves slowly, once, to the line that matters.
3. The rest of the page dims a little and the marker sweeps the words as Tara says them.
4. It holds for at least 2 s after the marker stops.

**Which pages**

| Moment | Real page | Got it? |
|---|---|---|
| Parachutes found | Calcutta court judgment, page 2, under the heading "JUDGMENT" | Yes |
| Why did nobody stop it? | The Independent, 6 March 2011, headline | Yes |
| The warning reached India | BBC News, 23 July 1998 | Text saved, picture still to make |
| Bangladesh seal on the boxes | Court judgment, page 3 | Yes |
| Released and pardoned | Frontline, 27 February 2004, with its photo of Bleach | Yes |
| The registered post | CPI(M) statement, 2011 | To find and capture |
| "Too much to hold" | Court judgment, page 34 | Yes |
| Denmark refuses | DR, 29 August 2024 | Yes, must be retaken without the cookie box |

The other six document shots in version 2 become photos, footage or animation.

**Build**
- `tools/stickman/capture_page.py`: saves a web page or a PDF page as a picture, finds the quoted words and stores their position. It fails if the words are not on the page, so a quote can never be wrong. Adverts, cookie boxes and empty slots are cropped out; the article itself is never altered.
- `page.image` in the topic file points to a capture. A new component, `RealPage.tsx`, draws it. The old typed page stays for older topics, and `check` notes when a documentary uses it.
- Captures stay in the episode folder and out of git, because they are other people's pages. Each gets an on-screen credit.
- Time limit for a real document: 8 s.

This replaces "Page 2.0" in `docs/plan-effects-and-script.md`. Its extra marks and red circle are added on top of the real page.

## Part 3: full-screen footage

- Every clip fills the screen. The rule that puts anything under 720p in a frame is removed.
- Soft old clips get the old-film finish, and a slow push-in of at most 5%.
- Clips under 360p stay refused.
- **The catch:** some of our clips are only 360p, and they will look softer at full size. Any that look bad are replaced with a photo.

## Part 4: more photos

- 12 to 14 real photos, each 2.5 to 4 s with a slow move, and at most half of them in the photo frame.
- Never more than two clips in a row without a photo, document or animation between them.
- First choices: Frontline's portrait of Bleach, an Antonov An-26, Purulia's hills and villages, Varanasi airport, Writers' Building, Alipore Jail, the old Calcutta court, South Block, a red Indian post box, Copenhagen, the Danish high court.
- A photo of something similar is captioned as that ("the same type of plane"). No dead bodies and no AI images.

## Part 5: animated explanations

Simple drawn scenes in one style, moving in step with Tara. No faces, so nobody real is misdrawn.

**1. The drop** ("300 metres instead of 300 feet", about 8 s)
A side view of a night sky with a height scale. A faint plane at 300 feet drops crates that land on a white building. The real plane, more than three times higher, drops crates whose parachutes drift and come down on village huts. Labels: "The plan" and "What happened".

**2. The letter against the plane** ("they still beat a letter from Delhi", about 8 s)
Two lanes. On top, the plane goes Bulgaria, Karachi, Varanasi, Purulia. Below, an envelope goes Delhi to Calcutta, stamped and passed slowly from hand to hand. The crates land first, then the letter arrives.

**3. The route and the false label** ("77 cases labelled technical equipment", about 6 s)
A crate closes over rifles, the label "TECHNICAL EQUIPMENT" is stuck on, and a counter runs to 77 as the crates are loaded into a plane.

**Accuracy:** the drawings show only what the sources say. The 300 feet and 300 metres come from The Independent. The drift is marked "illustration". We do not know the letter's dates, so the lanes show order and not days.

**Build:** a new picture type, `explain`, with `subject` (`air-drop`, `letter-race`, `false-label`) and labels timed by `at_word`. Subjects live in one file, as the cutaway drawings do, so the next video can add its own.

## Part 6: sounds

- Not ready. The new sounds and the four music beds from pull request 23 are computer-made placeholders.
- Version 3 uses the recorded music we already have, and **no placeholder sounds**.
- Real recordings to find first: plane, paper, jet, rubber stamp and camera shutters. Only those five go in, and only after the owner has heard them.

## Shot plan

| Part | Pictures |
|---|---|
| Opening | Host, footage of the plane at night, **court page: parachutes**, photo of Purulia, footage of the seized guns, **Independent headline** |
| 1. The Customer | Photo of Copenhagen, the number 2,500, photo of Bleach, footage of Davy, host, map of Purulia, photo of the Ministry of Defence, **BBC page: the warning**, host |
| 2. Open Sky | **Animation: the false label**, **court page: the seal**, route map, photo of the An-26, 4 hours, footage of take-off, **animation: the drop**, photo of a village, map and photo of Phuket, host |
| 3. One Man Missing | Footage of the jet, map to Bombay, footage of the arrests, Davy's own voice, map to Nepal, host, comparison, **Frontline page: pardoned**, host |
| 4. The Letter | Photo of Writers' Building, footage of letters, **CPI(M) page: registered post**, **animation: letter against plane**, host, photo of South Block, comparison, **court page: too much to hold**, timeline, **DR page**, photo of the high court, 18 December, host |
| End | The closing line over the court photo |

## Order of work

1. Real documents, then full-screen footage.
2. The three animations, shown to the owner as short silent clips.
3. Photos, then the new shot plan in the topic file.
4. Full check and one render, using Tara's saved recording.
5. Frame-by-frame review, then to the owner.
6. Rules into `docs/topic-guide.md`, so the next video starts this way.

**Cost:** no voice credits, as long as the script does not change.

**Deadline:** the anniversary is 17 December and the Danish ruling is on 18 December. If time runs short, drop animation 3 first, then the extra sounds. Real documents, full-screen footage and the slower pace are not optional.

**Who does what:** one agent should own this plan. The agent already working on `docs/plan-effects-and-script.md` should leave document pages alone and carry on with light leaks and name tags.

## Done when

- No document is on screen for less than 6 s, and every one is the real page.
- No clip has a frame around it.
- At least 12 photos and 3 animations.
- Music never drops to silence before the end card.
- No blank, black or cut-off frame anywhere in the video.
