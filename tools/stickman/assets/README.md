# Audio assets

Every file here is CC0 or public domain: no attribution is required and nothing here can be claimed. sound.py uses
a file named after a sound (`thunder.ogg`) or its variants (`impact-1.ogg`, `impact-2.ogg` ...) instead of the
synthesized formula, and `music/<mood>/` for each mood's music. Remove a file and the synthesized version returns.

Files are mono 48 kHz Opus. Effects are peak-normalised to -1 dBFS; music is evened out (dynaudnorm) and levelled
to -16 LUFS, with 1.5 s fades at both ends so loops do not click.

## Sound effects

| Sounds | Source | Licence | Where |
|---|---|---|---|
| step-wood/snow/grass/stone-1..5, impact-1..5 (impactPunch_heavy), thud-1..3 (impactSoft_heavy) | Kenney, Impact Sounds | CC0 (KENNEY-LICENSE.txt) | https://kenney.nl/assets/impact-sounds |
| thunder (6.9-9.9 s, low-passed) | Thunder and rain on a v.ogg | Public domain | https://commons.wikimedia.org/wiki/File:Thunder_and_rain_on_a_v.ogg |
| chew (1.85-3.05 s) | Chewing gum mouth close.ogg | Public domain | https://commons.wikimedia.org/wiki/File:Chewing_gum_mouth_close.ogg |

Additional sound names expected under `sounds/` are `whoosh`, `boom`, `shimmer`, `wingbeats`,
`hooves`, `wheels`, `crowd`, `crackle`, `water`, `rain`, `wind`, `conch`, `bell`, `horn`,
`clang`, `creak`, `chime`, `swell`, `splash`, `roar`, `growl`, and `clink`. WAV, Ogg,
MP3, and FLAC are supported, with optional numbered variants such as `wingbeats-1.ogg`.
Every name has a synthesized fallback.

For continuous ambience, use a loop of at least two seconds. Dedicated beds can be named
`amb-fire`, `amb-wind`, `amb-sea`, `amb-stream`, `amb-crickets`, `amb-birds`, `amb-crowd`,
or `amb-rain`. The mixer can also use sufficiently long `crackle`, `water`, `wind`, `crowd`,
and `rain` recordings as beds.

## Music

| Mood | Recording | Licence | Where |
|---|---|---|---|
| calm (0-100 s) | Musopen - Morning.ogg | Public domain | https://commons.wikimedia.org/wiki/File:Musopen_-_Morning.ogg |
| triumph (90-126 s, the climax) | Musopen - Morning.ogg | Public domain | https://commons.wikimedia.org/wiki/File:Musopen_-_Morning.ogg |
| tense (78-150 s, the build) | Musopen - In the Hall Of The Mountain King.ogg | Public domain | https://commons.wikimedia.org/wiki/File:Musopen_-_In_the_Hall_Of_The_Mountain_King.ogg |
| sad (0-150 s) | Peer Gynt Suite No. 1, Op. 46 - II. Aase's Death.ogg | CC0 | https://commons.wikimedia.org/wiki/File:Peer_Gynt_Suite_No._1,_Op._46_-_II._Aase%27s_Death.ogg |
| mystery (0-150 s) | Erik Satie - gymnopedies - la 1 ere. lent et douloureux.ogg | Public domain | https://commons.wikimedia.org/wiki/File:Erik_Satie_-_gymnopedies_-_la_1_ere._lent_et_douloureux.ogg |
