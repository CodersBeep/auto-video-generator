# Audio assets

Every file here is CC0 or public domain: no attribution is required and nothing here can be claimed. sound.py uses
a file named after a sound (`thunder.ogg`) or its variants (`impact-1.ogg`, `impact-2.ogg` ...) instead of the
synthesized formula, and `music/<mood>/` for each mood's music. Remove a file and the synthesized version returns.

Files are mono 48 kHz Opus. Staged spot effects are generally peak-normalised to -3 dBFS.
Staged beds and music average about -20 dB with peaks capped at -1.5 dB. The mixer trims baked
edge fades from the bundled beds and crossfades the loop join. Episode loudness targets -14 LUFS
with a -1 dBTP ceiling.

## Sound effects

| Sounds | Source | Licence | Where |
|---|---|---|---|
| step-wood/snow/grass/stone-1..5, impact-1..5 (impactPunch_heavy), thud-1..3 (impactSoft_heavy) | Kenney, Impact Sounds | CC0 (KENNEY-LICENSE.txt) | https://kenney.nl/assets/impact-sounds |
| rubber-stamp-1.ogg (impactSoft_heavy, a copy of thud-1; stands in for a rubber stamp hitting paper, not checked by ear) | Kenney, Impact Sounds | CC0 (KENNEY-LICENSE.txt) | https://kenney.nl/assets/impact-sounds |
| thunder.ogg (6.9-9.9 s, low-passed) | Thunder and rain on a v.ogg | Public domain | https://commons.wikimedia.org/wiki/File:Thunder_and_rain_on_a_v.ogg |
| chew.ogg (1.85-3.05 s) | Chewing gum mouth close.ogg | Public domain | https://commons.wikimedia.org/wiki/File:Chewing_gum_mouth_close.ogg |
| whoosh-1.ogg (whoosh2_0.wav, whole file, 5.2 s) | OGA "Air whoosh" | CC0 | https://opengameart.org/content/air-whoosh |
| whoosh-2.ogg (wind woosh loop.ogg, first 3.0 s) | OGA "Wind whoosh loop" | CC0 | https://opengameart.org/content/wind-whoosh-loop |
| whoosh-3.ogg (wind/Wind3.ogg, whole, 1.4 s) | OGA "Wind" | CC0 | https://opengameart.org/content/wind |
| boom-1.ogg (explosion.ogg, whole, 0.3 s after trim) | OGA "100 CC0 SFX" (rubberduck) | CC0 | https://opengameart.org/content/100-cc0-sfx |
| boom-2.ogg (sfx100v2_thunder_01.ogg, whole (thunder clap used as a boom)) | OGA "100 CC0 SFX #2" (rubberduck) | CC0 | https://opengameart.org/content/100-cc0-sfx-2 |
| boom-3.ogg (rumble.wav, first 4.0 s (low rumble)) | OGA "Rumble FX" | CC0 | https://opengameart.org/content/rumble-fx |
| shimmer-1.ogg, shimmer-2.ogg, shimmer-3.ogg (magical_1_0.ogg, magical_3.ogg, magical_4.ogg, whole) | OGA "Magic Spell SFX" | CC0 | https://opengameart.org/content/magic-spell-sfx |
| swell-1.ogg, swell-2.ogg (ChoirChordsBassMaster.wav; swell-1 = 8.0-14.5 s, swell-2 = 40-48 s, with a made-up rise (exp fade-in 4.2 s / 5.5 s) and quadratic decay, -4 dB. Derived by me from a sustained choir chord, not a native swell recording) | OGA "Epic Endgame Cinematic" (cynicmusic) | CC0 | https://opengameart.org/content/epic-endgame-cinematic |
| wingbeats-1.ogg (wings_flap_large.ogg, whole, 2.6 s) | OGA "Large wings flap" | CC0 | https://opengameart.org/content/large-wings-flap |
| hooves-1.ogg, hooves-2.ogg (Trot.ogg, 0-6.0 s and 6.2-12.2 s) | OGA "Horse trotting" | CC0 | https://opengameart.org/content/horse-trotting |
| wheels-1.ogg (loops/rolling.ogg, whole, 1.1 s. NOT verified by ear: a rolling loop, may not read as cart wheels; loop it) | OGA "30 CC0 SFX loops" (rubberduck) | CC0 | https://opengameart.org/content/30-cc0-sfx-loops |
| crackle-1.ogg (fire.wav, 0-28 s (bed)) | OGA "Fireplace sound loop" | CC0 | https://opengameart.org/content/fireplace-sound-loop |
| crackle-2.ogg (fire-1_0.ogg, whole, 3.5 s) | OGA "Fire crackling" | CC0 | https://opengameart.org/content/fire-crackling |
| water-1.ogg (VistulaShort_0.mp3, 0-42 s (bed, river)) | OGA "Sea and river wave sounds" | CC0 | https://opengameart.org/content/sea-and-river-wave-sounds |
| splash-1.ogg, splash-2.ogg, splash-3.ogg (splash_01, splash_05, splash_03, whole) | OGA "40 CC0 water / splash / slime SFX" | CC0 | https://opengameart.org/content/40-cc0-water-splash-slime-sfx |
| rain-1.ogg (heavy_rain_mastered_0.mp3, 20-80 s (bed)) | OGA "Heavy rain" | CC0 | https://opengameart.org/content/heavy-rain |
| rain-2.ogg (light_rain_and_heavy_rain.mp3, 10-70 s (bed)) | OGA "Light rain and heavy rain" | CC0 | https://opengameart.org/content/light-rain-and-heavy-rain |
| rain-3.ogg (Dark_Rainy_Night(ambience).ogg, 0-60 s (bed, contains thunder)) | OGA "Rain and thunders" | CC0 | https://opengameart.org/content/rain-and-thunders |
| wind-1.ogg (winter-wind_0.mp3, 10-70 s (bed)) | OGA "Winter wind" | CC0 | https://opengameart.org/content/winter-wind |
| wind-2.ogg (wind1.wav, 0-45 s (bed)) | OGA "wind1" | CC0 | https://opengameart.org/content/wind1 |
| crowd-1.ogg (crowd_shouting_0.ogg, 0-27 s (bed). Title says shouting; a quiet murmur could not be found under CC0) | OGA "Crowd shouting/speaking ambience" | CC0 | https://opengameart.org/content/crowd-shoutingspeaking-ambience |
| birds.ogg (birds-isaiah658_0.ogg, 0-30 s (bed)) | OGA "Ambient bird sounds" (isaiah658) | CC0 | https://opengameart.org/content/ambient-bird-sounds |
| crickets.ogg (cricketsounds090613_0.mp3, 0-38 s (bed)) | OGA "Cricket sounds" | CC0 | https://opengameart.org/content/cricket-sounds |
| horn-1.ogg, horn-2.ogg (0-4.0 s and 4.0-8.5 s of a 14 s hunting-horn call (a horn call, not specifically a war horn / lur); not checked by ear) | Commons, "Hunting horn tone", Alon-De-Lon | CC0 | https://commons.wikimedia.org/wiki/File:Hunting_horn_tone.ogg |
| roar-1.ogg (creature_roar_02.ogg, whole) | OGA "80 CC0 RPG SFX" (rubberduck) | CC0 | https://opengameart.org/content/80-cc0-rpg-sfx |
| roar-2.ogg (roar_02.ogg, whole) | OGA "80 CC0 creature SFX" | CC0 | https://opengameart.org/content/80-cc0-creature-sfx |
| roar-3.ogg (roar_05.ogg, whole) | OGA "80 CC0 creature SFX #2" | CC0 | https://opengameart.org/content/80-cc0-creture-sfx-2 |
| growl-1.ogg (monster_04.ogg, whole) | OGA "80 CC0 creature SFX" | CC0 | https://opengameart.org/content/80-cc0-creature-sfx |
| growl-2.ogg (monster_20.ogg, whole) | OGA "80 CC0 creature SFX #2" | CC0 | https://opengameart.org/content/80-cc0-creture-sfx-2 |
| growl-3.ogg (creature_monster_03.ogg, whole) | OGA "80 CC0 RPG SFX" | CC0 | https://opengameart.org/content/80-cc0-rpg-sfx |
| clang-1.ogg (sfx100v2_metal_hit_01.ogg, whole) | OGA "100 CC0 SFX #2" | CC0 | https://opengameart.org/content/100-cc0-sfx-2 |
| clang-2.ogg, clang-3.ogg (sword_clash.1.ogg, sword_clash.5.ogg, whole) | OGA "20 sword sound effects: attacks and clashes" (StarNinjas) | CC0 | https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes |
| creak-1.ogg (creaky_door_hinge.wav, whole, 4.3 s) | OGA "Creaky door hinge (spooky)" | CC0 | https://opengameart.org/content/creaky-door-hinge-spooky |
| creak-2.ogg, creak-3.ogg (OGG/creak1.ogg, OGG/creak2.ogg, whole) | OGA "50 RPG sound effects" (Kenney) | CC0 | https://opengameart.org/content/50-rpg-sound-effects |
| bell-1.ogg, bell-2.ogg (bell_01.ogg, bell_03.ogg, whole (small bells, not a temple ghanta)) | OGA "100 CC0 SFX" (rubberduck) | CC0 | https://opengameart.org/content/100-cc0-sfx |
| chime-1.ogg (tipa16.mp3, first 6 s) | OGA "Moon chime" | CC0 | https://opengameart.org/content/moon-chime |
| chime-2.ogg (the_chime_0.mp3, first 6 s) | OGA "The chime" | CC0 | https://opengameart.org/content/the-chime |

Additional sound names expected under `sounds/` are `whoosh`, `boom`, `shimmer`, `wingbeats`,
`hooves`, `wheels`, `crowd`, `crackle`, `water`, `rain`, `wind`, `conch`, `bell`, `horn`,
`clang`, `creak`, `chime`, `swell`, `splash`, `roar`, `growl`, and `clink`. WAV, Ogg,
MP3, and FLAC are supported, with optional numbered variants such as `wingbeats-1.ogg`.
Every name has a synthesized fallback. The `conch` (shankh) cue is synthesized because
there is no licensed recording in the collection. The recorded bells are small bells.
A temple ghanta recording is still missing.

For continuous ambience, use a loop of at least two seconds. Dedicated beds can be named
`amb-fire`, `amb-wind`, `amb-sea`, `amb-stream`, `amb-crickets`, `amb-birds`, `amb-crowd`,
or `amb-rain`. The mixer can also use sufficiently long `crackle`, `water`, `wind`, `crowd`,
and `rain` recordings as beds.

### Documentary sounds (docs/plan-background-sound.md)

These are synthesized until a CC0 or public-domain recording is dropped in under the same name (with a row added
above): `paper-slide`, `paper-hit`, `low-hit`, `propeller-hum`, `typewriter`, `chapter-boom` (the automatic ones), and
`propeller-plane`, `cabin-hum`, `jet-flyover`, `cloth-rustle`, `crate-land`, `rubber-stamp`, `camera-shutter`,
`cell-door` (hand-picked by a topic beat's `sound`). `crickets` uses the bundled `crickets.ogg`, cut to 5 s. Peak-
normalise them to -3 dBFS like the rest; the mixer sets each one's level (low, very low for the map hum, medium for
the chapter boom). Long ones (`cabin-hum`, `propeller-plane`, `jet-flyover`) are cut with a half-second fade.

Version 4 (docs/plan-purulia-version-4.md part 6): a documentary plays a hand-picked sound only once its real
recording is here (`sound.RECORDED_DOC_SOUNDS`), so a missing one is left out rather than synthesized. The Purulia
video asks for these, each a short CC0 or public-domain recording under the name given (one file, or `-1`, `-2` ...):

| Name | What to find | Where to look |
|---|---|---|
| `rubber-stamp` | a better one than the bundled soft thud: one firm rubber stamp on paper, under 1 s | Freesound (licence filter: Creative Commons 0), OpenGameArt |
| `paper-slide` | a sheet sliding over a desk, about 1 s | Freesound CC0, Kenney "UI Audio" |
| `propeller-plane` | a propeller plane passing at night, 6 to 10 s | Freesound CC0, Wikimedia Commons |
| `crate-land` | a wooden crate dropped on earth, a dull thump | Freesound CC0, Kenney "Impact Sounds" |
| `camera-shutter` | one film camera shutter | Freesound CC0 |
| `low-hit` | a deep cinematic hit, under 2 s | OpenGameArt CC0 packs |
| `cell-door` | a heavy metal door closing with a clank | Freesound CC0 |

`crickets` already plays the bundled `crickets.ogg`. Add a row to the effects table above for each new file.


| Mood | Recording | Licence | Where |
|---|---|---|---|
| calm/grieg-morning-mood.ogg (0-100 s) | Musopen - Morning.ogg | Public domain | https://commons.wikimedia.org/wiki/File:Musopen_-_Morning.ogg |
| triumph/grieg-morning-mood-climax.ogg (90-126 s, the climax) | Musopen - Morning.ogg | Public domain | https://commons.wikimedia.org/wiki/File:Musopen_-_Morning.ogg |
| tense/grieg-hall-of-the-mountain-king.ogg (78-150 s, the build) | Musopen - In the Hall Of The Mountain King.ogg | Public domain | https://commons.wikimedia.org/wiki/File:Musopen_-_In_the_Hall_Of_The_Mountain_King.ogg |
| sad/grieg-death-of-aase.ogg (0-150 s) | Peer Gynt Suite No. 1, Op. 46 - II. Aase's Death.ogg | CC0 | https://commons.wikimedia.org/wiki/File:Peer_Gynt_Suite_No._1,_Op._46_-_II._Aase%27s_Death.ogg |
| mystery/satie-gymnopedie-1.ogg (0-150 s) | Erik Satie - gymnopedies - la 1 ere. lent et douloureux.ogg | Public domain | https://commons.wikimedia.org/wiki/File:Erik_Satie_-_gymnopedies_-_la_1_ere._lent_et_douloureux.ogg |
| calm/indian-veena-kiravani-alapana.ogg (first 270 s of 812 s. Veena, no vocals) | Commons, L. Ramakrishnan, Veena alapana in raga Kiravani (improvisation, 2004) | CC0 | https://commons.wikimedia.org/wiki/File:Kiravani-L_Ramakrishnan.ogg |
| calm/moonlit-lullaby-for-the-lost.ogg (moonlit_lullaby_for_the_lost.flac, whole, 119 s) | OGA, Tsorthan Grove | CC0 | https://opengameart.org/content/moonlit-lullaby-for-the-lost |
| tense/indian-raga-adana.ogg (whole, 258 s. Traditional raga; the PD status is Commons' claim for an old recording of unknown author) | Commons, "Raga Adana", live recording of Uday Shankar's company (Ravi Shankar among musicians), 1930s, author unknown | Public domain | https://commons.wikimedia.org/wiki/File:Raga_Adana.ogg |
| tense/indian-newcomer-tense.ogg (a_newcomer_full.wav, whole, 113 s. Synthesised, Indian flavour) | OGA, "A Newcomer (Indian tense music)", Emmntt | CC0 | https://opengameart.org/content/a-newcomer-indian-tense-music |
| triumph/holst-jupiter.ogg (first 300 s of 480 s. Concert-band transcription) | Commons, Holst, The Planets: Jupiter, US Air Force Heritage of America Band | Public domain | https://commons.wikimedia.org/wiki/File:Holst_The_Planets_Jupiter.ogg |
| sad/chopin-funeral-march.ogg (whole, 352 s) | Commons, Chopin Funeral March Op. posth. 72/2, Aya Higuchi via Musopen | CC0 | https://commons.wikimedia.org/wiki/File:Funeral_March_Chopin_Op_72_2.ogg |
| mystery/holst-neptune.ogg (whole, 332 s. Fades to a distant women's chorus) | Commons, Holst, Neptune, LSO conducted by Holst, Columbia 1923 | Public domain | https://commons.wikimedia.org/wiki/File:Holst_-_Neptune.ogg |
| mystery/indian-raga-malkounsa.ogg (whole, 254 s. Same caveat as Raga Adana) | Commons, "Raga Malkounsa", live recording of Uday Shankar's company, author unknown | Public domain | https://commons.wikimedia.org/wiki/File:Raga_Malkounsa.ogg |
| mystery/mystical-enigmatic-sitar.ogg (whole, 114 s. Tagged sitar on OGA; not checked by ear) | OGA, "Mystical Enigmatic Background Music", CleytonKauffman | CC0 | https://opengameart.org/content/mystical-enigmatic-background-music |
| epic/holst-mars.ogg (first 300 s of 478 s) | Commons, Holst, Mars the Bringer of War, US Air Force Band | Public domain | https://commons.wikimedia.org/wiki/File:Holst-_mars.ogg |
| epic/wagner-ride-of-the-valkyries.ogg (whole, 258 s. Old acoustic recording, noisy) | Commons, Wagner, Ride of the Valkyries, American Symphony Orchestra, Edison Diamond Disc 80638 (acoustic era) | Public domain | https://commons.wikimedia.org/wiki/File:Richard_Wagner_-_Ride_of_the_Valkyries.ogg |
| epic/the-last-horn.ogg (whole, 227 s. Orchestral) | OGA, "The Last Horn", redFireMeat | CC0 | https://opengameart.org/content/the-last-horn |
| wonder/indian-veena-viriboni.ogg (first 300 s of 813 s) | Commons, Viriboni varnam (Pachimiriyam Adiyappa, 19th c.) on Veena, Smt. Pushpa Srivatsan | CC0 | https://commons.wikimedia.org/wiki/File:Viriboni,_rendered_on_the_Veena.ogg |
| wonder/rise-of-the-early-dawn.ogg (whole, 102 s) | OGA, "Rise of the early dawn", antonioraymond71 | CC0 | https://opengameart.org/content/rise-of-the-early-dawn |

The four documentary beds, `tense-pulse/`, `quiet-mystery/`, `slow-build/` and `sad-sparse/`, have no recordings
yet and use a synthesized pad (slow-build rises over its first 45 s). Drop CC0 or public-domain tracks into those
folders, with a row in this table, and they replace the pad with no code change.

Greek-style music is still missing. Greek episodes use the general score.

## Generated images (backdrops and set pieces)

Chapter backdrops and full-frame set pieces are drawn by the provider chosen with `IMAGE_PROVIDER`:
Cloudflare Workers AI (default; FLUX.2 klein 9B from Black Forest Labs, id from `CLOUDFLARE_IMAGE_MODEL`,
needs `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`) or Google's Gemini image model (`GEMINI_API_KEY`,
id from `GEMINI_IMAGE_MODEL`). They are cached under `<storage>/assets/generated/`, and
`manifest.jsonl` there records file, model, prompt, kind and date for every new image. Generated
images are subject to the provider's terms: Black Forest Labs' terms and Cloudflare's terms for Workers AI (FLUX.2 klein), or Google's terms for the Gemini API and its generated-content policy; check them
before publishing. Optional style references go in `assets/style-refs/` (own or CC0 images only).

## Map relief

The documentary map uses Natural Earth I with Shaded Relief and Water in relief mode. The JPEGs are
public domain and bundled with the animator. [Raster source and licence](../../animator/public/map-relief/README.md)
