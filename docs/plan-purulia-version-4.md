# Plan: Purulia version 4 (stamps, documents already zoomed in, the right pictures, varied graphics, every review fix)

15 December 2026. Status: **plan only, nothing here is built.**
Target: ready before the anniversary, 17 December 2026. Tara's lines do not change, so no new voice credits.

## What the owner said about version 3

1. Use stamps for denials and similar moments.
2. A document should already be zoomed in when it appears. No zooming in from the whole page.
3. The animations can clearly be better. They are not mandatory. Keep them simple.
4. The app has many kinds of graphics. Use them, instead of repeating the same few.
5. The pictures are just sites (buildings, streets, beaches). They make no sense there.
6. Fix every issue from the version 3 review.

## Before and after

| | Version 3 | Version 4 |
|---|---|---|
| Verdict stamps | 0 | 8 |
| Documents | whole page, then a zoom | open on the sentence |
| Photos of buildings, streets or scenery | 10 | 0 |
| Pictures of the people, guns and plane | 11 clips, one repeated | about 20, none repeated |
| Kinds of graphic | 4 (number, map, compare, animation) | 7, none more than 3 times except maps |
| Drawn animations | 3 | 0 in this video |
| Longest wait with only music | 3.3 s | 1.5 s |
| Sound effects | 1, and it is wrong | 12 to 15 real recordings |

## Part 1: verdict stamps (new)

A rubber stamp that slams onto the picture as Tara says the word: thick rounded border, rough ink edge, tilted 6 to 10
degrees, a quick scale-down with a tiny shake, then still. Red for no, green for yes.

- Topic JSON, in a beat's `over`:
  `{"type": "stamp", "style": "verdict", "text": "Denied", "colour": "red", "at_word": "deny"}`
- Works over a page, photo, clip, map, split and host shot. Today's `stamp` is only a date or place.
- 1 to 3 words, on screen at least 1.5 s, never over a face, the marked sentence, the subtitles or a credit.
- At most 8 a video and 2 a shot. Plays the `rubber-stamp` sound.
- It must state what the source states. "Denied" means someone denied it, never that it is false.

| Moment | Stamp |
|---|---|
| "The police deny it" | DENIED |
| "labelled technical equipment" | TECHNICAL EQUIPMENT, stamped on the real ammunition crates |
| "The MP denied it, and it was never proven" | DENIED |
| "The Latvians were pardoned in 2000, and Bleach in 2004" | PARDONED (green) |
| "reached them after the arms drop" | TOO LATE |
| "and the CBI denies it" | DENIED |
| "refused to hand him over in 2011, and again in 2024" | REFUSED 2011, then REFUSED 2024 |

## Part 2: documents open on the sentence

- The first frame is already at reading size with the full sentence in view. No whole page, no zoom, no dissolve.
- The only movement is a very slow drift (2% over the shot).
- The marker follows Tara's words, as now.
- So it still looks like a real document, a slim strip of the page's own top (the BBC, Independent, Frontline or DR
  masthead, or the court heading) sits at the top of the frame. It replaces the small credit plate.
- With no zoom to wait for, a document holds 5 to 6 s instead of 6 to 9 s.
- **Foreign pages get a translation.** New field `translation`, shown under the marked headline. The Danish page reads:
  "Court: Niels Holck must not be handed over for prosecution in India".
- Code: `RealPage.tsx` (start at the close camera), `explainer_cards.py` (`REAL_PAGE_WHOLE` and `REAL_PAGE_MOVE` go to
  0), `capture_page.py` (save the masthead box), limits in `shot_pacing.py`.

## Part 3: pictures of the story, not of sites

**Rule:** a picture shows the person, object or event in the line. A building or landscape is allowed only when the line is
about that building. `check` gets a warning when a chapter has more than one.

All replacements are in footage we already have. CeY is the trailer of "The Arms Drop" (2014), y7t is its film clip, and
XHZ, 3qQ and z9n are AP Archive news. Times are seconds, to be confirmed frame by frame when pinning.

| Line | Version 3 | Version 4 |
|---|---|---|
| Sky rained Kalashnikovs | host, then a dark wing | plane at night (CeY 97), red-lit cargo hold (CeY 99), rows of rifles (CeY 78). Host comes later |
| India had been warned | palm tree | Bleach facing the camera (CeY 73) with the question on screen |
| A Danish customer in Copenhagen | harbour houses | the two men meeting by the car (CeY 56) |
| 2,500 rifles | dark number card | number over the rifles |
| He points at a map | host, then map | the hand on the map (CeY 26), then our map |
| He phoned the Ministry of Defence | ministry doors | the man on the phone (CeY 52) |
| 77 cases loaded | crate animation | real ammunition crates (CeY 76.5) with the stamp |
| Nobody looks inside | plane photo, number card | man at the plane's door (y7t 84), "4 hours" over it |
| Takes off at 10 p.m. | plane, then arrest footage by mistake | plane on the runway only (CeY 65, cut before 67) |
| The crates go out | farmer on a haystack | cargo hold (a different moment from the opening) |
| Bleach turns on the TV | beach hotel | the rifles playing on a TV set, "BBC World News" in words only, no logo |
| Crew arrested | police van | the crew led out (XHZ 5 and 15) |
| That warning, weeks before | post box | host only, close |
| Passed it to West Bengal | government offices | letters being sorted (D2c) |
| Pardoned | article only | Bleach speaking as a free man (z9n 60), then the article |
| Did somebody want those guns to land? | government offices | evidence board (part 4) |
| High court decides | court building | Davy in Denmark (CeY 93) with the date |
| In front of an Indian judge | court building | host, then Alipore Jail (z9n 1), where Bleach was held |

Left out on purpose: the red-flag rally (`feLTU-a4AZ4`) is Jyoti Basu's funeral, and the Republic weapons picture cannot
be confirmed as Purulia. Actors are always credited "re-enactment", as now.

**Risk to accept:** this takes about 9 short pieces from one film's trailer. Each stays under 3 s with a credit, and the
total stays under 25 s. If a claim comes, those shots are the ones to replace.

## Part 4: varied graphics that already exist

The app has 20 picture types and version 3 used four kinds of graphic. Each one below explains something Tara says.

| Moment | Graphic | Replaces |
|---|---|---|
| Peter Bleach and Kim Davy appear | bold name tags (`person`) | gold words over their eyes |
| 300 metres instead of 300 feet | bar `chart`: planned 91 m, actual 300 m, "3 times too high" | air-drop animation |
| Men who came back, man who ran | `split`: Bleach and Davy, "Life sentence" and "Home in Denmark" | nearly empty table |
| The letter lost to the plane | photo `timeline`: India warned, guns land, letter arrives | letter animation |
| Did Delhi know? | evidence `board`: Davy's claim, the CBI's denial, red string | nearly empty table |
| 46 false names | number over Davy's face, filling the frame | dark number card |
| Routes | the maps stay, with a plane riding the route | plain line |

- **No drawn animation in this video.** The three stay in the app for when no picture or chart can explain a line.
- If an animation is used later: one idea, objects filling at least half the frame, and the right plane (a propeller
  Antonov, not a jet).
- `check` gets two notes: the same graphic more than 3 times (maps excepted), and a graphic that fills under a third
  of the frame.

## Part 5: the mistakes from the review

1. **War horn:** documentaries get no automatic sound from a single word such as "army". `horn` and `war-drums` are for
   myths only.
2. **Arrest footage at 1:49:** the compiler already finds cuts inside a clip. Use that to refuse a clip that runs past a
   cut, also on the screen behind the host.
3. **Dates do not count up:** "18 December" appears whole. So does any figure of 12 or less, such as "4 hours".
4. **Lip sync:** install Rhubarb (free) on the Mac, check the mouth against Tara's voice on three host shots, and make
   `check` warn when it is missing.
5. **Pauses:** at most 1.5 s of music alone, and only after the 6 strongest lines. The rest return to Tara's approved
   pacing.
6. **Pictures change between sentences,** not inside them, unless the new word is the reason for the cut. Subtitles never
   join the end of one sentence to the start of the next ("to any army. He").
7. **No clip plays twice.** `check` fails on it.

## Part 6: real sounds

The video is nearly silent because the recordings were never added. Find public domain (CC0) recordings for: rubber
stamp, paper, propeller plane, crate landing, camera shutter, low hit, cell door and night crickets. Note each source
in `assets/README.md`. Keep them quiet and sparse: 12 to 15 in the video, none under Davy's own voice.

## Order of work

1. Push the pause work that is still only on the owner's Mac, so whoever builds this starts from it.
2. Part 5 (mistakes) and part 2 (documents).
3. Part 1 (stamps).
4. Part 3 and part 4 in the Purulia topic: pin every clip from a frame sheet first.
5. Part 6 (sounds).
6. Render, then check the finished video at one frame per second before handing it over.
7. Update `docs/topic-guide.md` and the shared guide.

**If time is short,** 1 to 4 are enough to publish on 17 December. Sounds can follow in the next video, but then the horn
must still go.

## Done when

- No whole-page document shots, no building or scenery photos, no repeated clip, no counting dates.
- Every stamp lands on its word and covers no face or text.
- No wait over 1.5 s with music alone.
- The owner has watched it and said yes.
