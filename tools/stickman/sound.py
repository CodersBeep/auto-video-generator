"""Sound effects for animator episodes, synthesized with FFmpeg and placed on what happens on screen.

Every effect is generated from a formula (no downloaded samples, so nothing to license) and cued from the scene's
timeline: a strike whooshes and then lands, a fall thuds, magic chimes, a giant's step or a camera shake rumbles.
remotion_render mixes the cues under the voice. SOUND_EFFECTS=0 turns them off for side-by-side comparisons.
"""

import os
import subprocess
from pathlib import Path

# Real recordings override the synthesized sounds: a CC0 file named after a sound (impact.wav, step.ogg ...) in
# SOUND_DIR, or tracks in MUSIC_DIR/<mood>/, are used instead of the formula, with no code change.
ASSETS = Path(__file__).resolve().parent / "assets"
SOUND_DIR = Path(os.environ.get("SOUND_DIR", ASSETS / "sounds"))
MUSIC_DIR = Path(os.environ.get("MUSIC_DIR", ASSETS / "music"))

# name: (lavfi source, gain). Short, punchy, and quiet enough to sit under the narration.
SOUNDS = {
    "impact": ("aevalsrc='0.9*sin(2*PI*(70-40*t)*t)*exp(-9*t)+0.35*(random(0)*2-1)*exp(-30*t)':s=48000:d=0.7", 0.9),
    "whoosh": ("anoisesrc=d=0.45:c=pink:a=0.7:r=48000,bandpass=f=1100:width_type=h:w=1400,"
               "afade=t=in:d=0.2:curve=qsin,afade=t=out:st=0.2:d=0.25", 2.2),
    "thud": ("aevalsrc='0.9*sin(2*PI*48*t)*exp(-8*t)+0.2*(random(1)*2-1)*exp(-18*t)':s=48000:d=0.8,"
             "lowpass=f=400", 0.85),
    "chime": ("aevalsrc='0.22*(sin(2*PI*1568*t)+0.8*sin(2*PI*2093*t+1)+0.6*sin(2*PI*2637*t+2))*exp(-3.5*t)':"
              "s=48000:d=1.4", 0.45),
    "crackle": ("anoisesrc=d=0.4:c=white:a=0.5:r=48000,highpass=f=2500,afade=t=out:st=0.05:d=0.35", 0.5),
    "rumble": ("anoisesrc=d=1.6:c=brown:a=0.9:r=48000,lowpass=f=180,afade=t=in:d=0.15,afade=t=out:st=0.6:d=1.0",
               0.9),
    "splash": ("anoisesrc=d=0.7:c=white:a=0.6:r=48000,bandpass=f=900:width_type=h:w=1500,afade=t=out:st=0.05:d=0.65", 0.6),
    "step-stone": ("aevalsrc='0.8*sin(2*PI*90*t)*exp(-40*t)+0.4*(random(0)*2-1)*exp(-60*t)':s=48000:d=0.2,"
                  "lowpass=f=900", 0.45),
    "step-wood": ("aevalsrc='0.8*sin(2*PI*120*t)*exp(-40*t)+0.4*(random(0)*2-1)*exp(-60*t)':s=48000:d=0.2,"
                  "lowpass=f=1400", 0.45),
    "step-grass": ("aevalsrc='0.8*sin(2*PI*70*t)*exp(-40*t)+0.4*(random(0)*2-1)*exp(-60*t)':s=48000:d=0.2,"
                  "lowpass=f=2400", 0.45),
    "step-snow": ("aevalsrc='0.8*sin(2*PI*60*t)*exp(-40*t)+0.4*(random(0)*2-1)*exp(-60*t)':s=48000:d=0.2,"
                  "lowpass=f=3000", 0.45),
    "thunder": ("anoisesrc=d=2.6:c=brown:a=1:r=48000,lowpass=f=280,"
                "volume='if(lt(t,0.1),3.5,1.8*exp(-1.2*t))':eval=frame", 1.0),
    "gasp": ("anoisesrc=d=0.5:c=pink:a=0.6:r=48000,bandpass=f=1800:width_type=h:w=1600,"
             "afade=t=in:d=0.22,afade=t=out:st=0.3:d=0.2", 0.55),
    "crowd-gasp": ("anoisesrc=d=0.9:c=pink:a=0.7:r=48000,bandpass=f=1000:width_type=h:w=1800,"
                   "afade=t=in:d=0.35,afade=t=out:st=0.5:d=0.4", 0.8),
    "chew": ("aevalsrc='0.6*(random(0)*2-1)*exp(-28*mod(t,0.24))':s=48000:d=0.72,"
             "bandpass=f=2200:width_type=h:w=2600", 0.4),
}

# Ambience: an 8-second loop per kind of place, low under everything (a hall's fire, mountain wind, the sea).
AMBIENCES = {
    "fire": "aevalsrc='0.12*(random(0)*2-1)*(0.6+0.4*sin(2*PI*0.3*t))+0.5*(random(1)*2-1)*gt(random(2),0.993)'"
            ":s=48000:d=8,lowpass=f=2600",
    "wind": "anoisesrc=d=8:c=pink:a=0.5:r=48000,bandpass=f=500:width_type=h:w=600,"
            "volume='0.5+0.5*sin(2*PI*0.125*t)':eval=frame",
    "sea": "anoisesrc=d=8:c=brown:a=0.7:r=48000,lowpass=f=900,volume='0.3+0.7*pow(sin(PI*t/4),2)':eval=frame",
    "stream": "anoisesrc=d=8:c=pink:a=0.5:r=48000,highpass=f=600,lowpass=f=4000,"
              "volume='0.55+0.15*sin(2*PI*0.6*t)+0.1*sin(2*PI*1.7*t)':eval=frame",
    "crickets": "aevalsrc='0.1*sin(2*PI*4200*t)*gt(sin(2*PI*28*t),0)*gt(sin(2*PI*1.25*t),0.2)':s=48000:d=8",
}
AMBIENCE_FOR = {"norse-hall": "fire", "giant-hall": "wind", "ashram": "fire", "hindu-temple": "fire",
                "battlefield": "fire", "mountains": "wind", "jotunheim": "wind", "sky": "wind", "desert": "wind",
                "sea-from-above": "wind", "sea": "sea", "lanka": "sea", "olympus": "wind", "underworld": "wind"}
AMBIENCE_FOR.update({"sea-cliff": "sea", "fjord-shore": "sea", "walled-harbor": "sea", "waterfall-gorge": "stream",
                     "reed-marsh": "stream", "canal-city": "stream", "castle-moat": "stream", "stepwell": "stream",
                     "mountain-forge": "fire", "volcanic-basin": "fire", "smoke-hole-lodge": "fire",
                     "glacier-mouth": "wind", "salt-flats": "wind", "sandstone-pass": "wind", "desert-oasis": "wind",
                     "cliff-monastery": "wind", "caravanserai": "wind", "ruined-amphitheater": "wind",
                     "castle-ward": "wind"})
# Rooms sound like themselves wherever they are: a kitchen crackles, a gate is windy.
AMBIENCE_FOR.update({"world-tree-well": "stream", "world-tree-grove": "wind", "mount-meru": "wind",
                     "riverbank": "stream", "kitchen": "fire", "shrine": "fire", "throne": "fire",
                     "feast-hall": "fire", "gate": "wind"})
NIGHT_AMBIENCE = {"cedar-grove": "crickets", "reed-marsh": "crickets", "terraced-fields": "crickets", "garden": "crickets", "riverbank": "crickets", "forest": "crickets", "village": "crickets", "ashram": "crickets", "ancient-courtyard": "crickets"}
AMBIENCE_GAIN = 0.35

# Seconds an action takes when the timeline gives none (mirrors the animator's defaults for the cued ones).
DEFAULT = {"eat": 2.0, "strike": 1.2, "fall-down": 0.55, "knock-back": 1.0, "throw": 0.7, "jump": 0.9, "scale": 0.8}
GRAPPLE_SECONDS = 3.2  # mirrors the animator's grapple.ts
GRAPPLE_REACH = 0.32
STRIKE_IMPACT = 0.58  # where a strike's swing lands (patterns.STRIKE_IMPACT)
EFFECT_SOUND = {"sparkle": "chime", "glow": "chime", "rays": "chime", "sparks": "crackle", "splash": "splash",
                "smoke": "whoosh", "dust": "thud"}
TENSE_ACTIONS = {"grapple", "strike", "stagger", "fall-down", "knock-back", "run-to", "cower", "recoil"}
TENSE_EMOTIONS = {"angry", "fear", "shock"}
MAX_CUES = 6        # events (footsteps are counted apart: a walk is a rhythm, not an event)
MAX_STEPS = 6
# What feet land on: snow in the giants' lands, grass outdoors, timber in halls, stone everywhere else.
SURFACE = {"giant-hall": "snow", "jotunheim": "snow", "mountains": "snow", "forest": "grass", "village": "grass",
           "ashram": "grass", "ancient-courtyard": "stone", "norse-hall": "wood", "home": "wood", "workshop": "wood",
           "glacier-mouth": "snow", "fjord-shore": "snow", "cedar-grove": "grass", "terraced-fields": "grass",
           "reed-marsh": "grass", "smoke-hole-lodge": "wood", "walled-harbor": "wood"}
STRONG_REACTIONS = {"shock", "fear"}


def enabled():
    return os.environ.get("SOUND_EFFECTS", "1") != "0"


def cues(scene):
    """[(seconds, sound)] for a scene, in time order: at most MAX_CUES, and never the same sound twice in 0.3 s."""
    found = []
    if scene.get("transition_in") == "whip":
        found.append((0.0, "whoosh"))
    # A cold open replays another scene's frames; its cues are that scene's, shifted (packaging.cold_open).
    actions = scene.get("cue_timeline", scene.get("timeline", []))
    fighting = any(a.get("do") in ("strike", "knock-back", "fight") for a in actions)
    gasped = False
    for action in scene.get("cue_timeline", scene.get("timeline", [])):
        t, kind = float(action.get("t", 0)), action.get("do")
        length = float(action.get("duration") or DEFAULT.get(kind, 0.5))
        if kind in ("walk-to", "run-to"):
            gap = 0.27 if kind == "run-to" else 0.42
            for k in range(1, MAX_STEPS + 1):
                if k * gap > float(action.get("duration") or (0.9 if kind == "run-to" else 1.4)):
                    break
                found.append((t + k * gap, step_sound(scene)))
        elif kind == "eat":
            found += [(t + 0.3, "chew"), (t + 1.6, "chew")][:1 + (length >= 1.9)]
        elif kind == "emote" and action.get("emotion") in STRONG_REACTIONS and not gasped:
            gasped = True  # one gasp tells it; three is a sound effect
            found.append((t, "crowd-gasp" if len(scene.get("actors", [])) >= 3 else "gasp"))
        elif kind == "strike":
            found += [(t + 0.42 * length, "whoosh"), (t + STRIKE_IMPACT * length, "impact")]
        elif kind == "grapple":
            length = float(action.get("duration") or GRAPPLE_SECONDS)
            found.append((t + GRAPPLE_REACH * length, "splash"))
        elif kind == "knock-back":
            found += [(t, "impact"), (t + 0.7 * length, "thud")]
        elif kind == "fall-down":
            found.append((t + 0.9 * length, "thud"))
        elif kind in ("throw", "jump"):
            found.append((t + 0.3 * length, "whoosh"))
        elif kind == "scale" and float(action.get("scale", 1)) > 1.2:
            found.append((t, "rumble"))
        elif kind == "effect" and action.get("kind") == "burst" and fighting:
            found.append((t + 0.05, "thunder"))  # the blow's lightning; a happy burst stays a chime
        elif kind == "effect" and action.get("kind") in EFFECT_SOUND:
            found.append((t, EFFECT_SOUND[action["kind"]]))
    impacts = {round(t, 1) for t, sound in found if sound == "impact"}
    for key in scene.get("camera", [])[1:]:
        # A shake that is not already an impact is felt as a rumble.
        if float(key.get("shake", 0)) >= 0.25 and not any(abs(key["t"] - i) < 0.4 for i in impacts):
            found.append((float(key["t"]), "rumble"))
    duration = float(scene.get("duration", 0)) or float("inf")
    out, last = [], {}
    for t, sound in sorted(found):
        if t >= duration - 0.1 or (not sound.startswith("step") and t - last.get(sound, -1) < 0.3):
            continue
        out.append((round(t, 3), sound))
        last[sound] = t
    events = [c for c in out if not c[1].startswith("step")][:MAX_CUES]
    steps = [c for c in out if c[1].startswith("step")][:MAX_STEPS]
    return sorted(events + steps)


def step_sound(scene):
    return "step-" + SURFACE.get(scene.get("setting", {}).get("id"), "stone")


def tense(scene):
    """Fights, chases, falls and frightened faces get a low drone under the music."""
    if any(a.get("do") in TENSE_ACTIONS for a in scene.get("timeline", [])):
        return True
    emotions = [a.get("emotion") for a in scene.get("timeline", []) if a.get("do") == "emote"]
    emotions += [a.get("emotion") for a in scene.get("actors", [])]
    return sum(e in TENSE_EMOTIONS for e in emotions) >= 2


def recordings(folder, name):
    """Real recordings for `name` in `folder`: name.ogg, or variants name-1.ogg, name-2.ogg ... (wav, ogg, mp3, flac).
    Variants are played in turn, so footsteps and blows never repeat the same sample twice running."""
    folder = Path(folder)
    if not folder.is_dir():
        return []
    audio = (".wav", ".ogg", ".mp3", ".flac")
    return sorted(f for f in folder.iterdir() if f.suffix in audio and (
        f.stem == name or (f.stem.startswith(name + "-") and f.stem[len(name) + 1:].isdigit())))


def recording(folder, name):
    """The first real recording for `name`, or None."""
    found = recordings(folder, name)
    return found[0] if found else None


def _convert(ffmpeg, source_args, path):
    subprocess.run([ffmpeg, "-v", "error", "-y", *source_args, "-ac", "1", "-ar", "48000", "-c:a", "pcm_s16le",
                    str(path)], check=True)


def render(ffmpeg, folder):
    """Writes every sound once into `folder`; returns {name: ([paths], gain)}. Recordings in SOUND_DIR win over the
    formula; keep them peak-normalised (as in assets/), so the same gain sets their level in the mix."""
    library = {}
    for name, (source, gain) in SOUNDS.items():
        real = recordings(SOUND_DIR, name)
        paths = []
        for i, file in enumerate(real or [None]):
            path = folder / f"sfx-{name}-{i}.wav"
            if not path.exists():
                _convert(ffmpeg, ["-i", str(file), "-af", "areverse,silenceremove=1:0:-50dB,areverse"]
                         if file else ["-f", "lavfi", "-i", source], path)
            paths.append(path)
        library[name] = (paths, gain)
    return library


# --- Music -----------------------------------------------------------------------------------------------------

# Each mood: chord (ratios over the root), seconds between plucks, level, and a low drone for tension.
MOODS = {
    "calm": ((1, 1.25, 1.5), 1.6, 0.014, False),
    "tense": ((1, 1.2, 1.5), 0.9, 0.014, True),
    "triumph": ((1, 1.25, 1.5, 2), 0.7, 0.018, False),
    "sad": ((1, 1.2, 1.5), 2.2, 0.012, False),
    "mystery": ((1, 1.189, 1.414), 2.0, 0.012, True),
}
SAD = {"sad"}
MUSIC_GAIN = 0.16  # tracks are stored at about -16 LUFS; this keeps music well under the voice before ducking
WORDLESS_LIFT = 3.0  # about +10 dB


def mood(scene):
    """The music a scene wants, from what happens in it: the hook is tense, the end card triumphant."""
    if scene.get("id") == "hook" or tense(scene):
        return "tense"
    if scene.get("card") or scene.get("key", {}).get("pattern") in ("triumph", "embrace"):
        return "triumph"
    emotions = [a.get("emotion") for a in scene.get("timeline", []) if a.get("do") == "emote"]
    if sum(e in SAD for e in emotions) >= 1 and not any(e in ("happy", "laughing") for e in emotions):
        return "sad"
    if scene.get("setting", {}).get("id") in ("underworld", "cave") or (
            scene.get("setting", {}).get("time") == "night" and "curious" in emotions):
        return "mystery"
    return "calm"


def moods(scenes):
    """One mood per scene, smoothed into runs: real music cannot change every six seconds, so a scene whose mood
    differs from both neighbours keeps the one before. The cold open, the climax and the end card keep their own."""
    raw = [mood(scene) for scene in scenes]
    out = list(raw)
    for i in range(1, len(raw)):
        scene = scenes[i]
        if scene.get("card", {}).get("chapter"):
            out[i] = out[i - 1]
            continue
        fixed = scene.get("id") == "hook" or scene.get("card") or scene.get("key", {}).get("pattern") in (
            "strike", "fight", "triumph")
        if not fixed and raw[i] != out[i - 1] and i + 1 < len(raw) and raw[i + 1] != raw[i]:
            out[i] = out[i - 1]
    return out


def music_track(name):
    """The CC0 track for a mood in MUSIC_DIR/<mood>/, or None for the synthesized bed."""
    folder = MUSIC_DIR / name
    tracks = sorted(p for p in folder.glob("*") if p.suffix in (".wav", ".ogg", ".mp3", ".flac")) \
        if folder.is_dir() else []
    return tracks[0] if tracks else None


def bed(ffmpeg, folder, index, count, start, length, scene, name=None, offset=None):
    """This scene's music and ambience as one wav: a CC0 track for its mood when MUSIC_DIR has one (played on from
    the episode clock, so it never restarts at a cut), else the synthesized pluck in that mood; plus the place's
    ambience loop."""
    name = name or mood(scene)
    offset = start if offset is None else offset
    track = music_track(name)
    # A new piece fades in over a second; the same piece carrying on across a cut joins with no fade at all.
    new_piece = index == 0 or offset < 0.01
    fade_in = 1 if new_piece else .02
    fade_out = 1 if index == count - 1 else .02
    if track:
        music = ["-stream_loop", "-1", "-ss", f"{offset:.3f}", "-i", str(track)]
        # With no voice to sit under (the cold open, the end card) the music comes up to carry the scene.
        gain = MUSIC_GAIN * (1 if scene.get("narration") else WORDLESS_LIFT)
        music_chain = f"[0:a]aresample=48000,volume={gain:.3f}"
        if not scene.get("narration") and not new_piece:
            fade_in = 0.5  # swell up from the level it had under the voice
    else:
        chord, period, level, drone = MOODS[name]
        root = (146.83, 174.61, 130.81)[min(2, 3 * index // max(1, count))]
        clock = f"(t+{start:.6f})"
        notes = "+".join(f"sin(2*PI*{root * ratio:.4f}*{clock})*exp(-3*mod({clock}+{phase:.2f},{period}))"
                         for ratio, phase in zip(chord, (0, .8 * period / 1.6, .4 * period / 1.6, 1.2 * period / 1.6)))
        if drone:
            notes += f"+0.8*sin(2*PI*{root / 2:.4f}*{clock})*(0.6+0.4*sin(2*PI*0.7*{clock}))"
        music = ["-f", "lavfi", "-i", f"aevalsrc='{level}*({notes})':s=48000:d={length}"]
        music_chain = "[0:a]anull"
    place = scene.get("setting", {})
    where = place.get("room") or place.get("id")
    ambience = (NIGHT_AMBIENCE.get(where) if place.get("time") == "night" else None) or AMBIENCE_FOR.get(where)
    inputs, graph = list(music), f"{music_chain},atrim=0:{length:.6f}[m]"
    if ambience and not scene.get("card"):
        loop = folder / f"amb-{ambience}.wav"
        if not loop.exists():
            real = recording(SOUND_DIR, f"amb-{ambience}")
            source = ["-i", str(real)] if real else ["-f", "lavfi", "-i", AMBIENCES[ambience]]
            subprocess.run([ffmpeg, "-v", "error", "-y", *source, "-ac", "1", "-ar", "48000", "-c:a", "pcm_s16le",
                            str(loop)], check=True)
        inputs += ["-stream_loop", "-1", "-i", str(loop)]
        graph += (f";[1:a]aresample=48000,atrim=0:{length:.6f},volume={AMBIENCE_GAIN}[a];"
                  "[m][a]amix=inputs=2:normalize=0[mixed]")
        last = "[mixed]"
    else:
        last = "[m]"
    graph += f";{last}afade=t=in:d={fade_in},afade=t=out:st={max(0, length - fade_out):.6f}:d={fade_out}[out]"
    path = folder / f"bed-{index}.wav"
    subprocess.run([ffmpeg, "-v", "error", "-y", *inputs, "-filter_complex", graph, "-map", "[out]",
                    "-t", f"{length:.6f}", "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", str(path)], check=True)
    return path, name


def mix_inputs(scene_cues, library, first_input):
    """FFmpeg inputs and a filter graph fragment that lays the cues on one track labelled [sfx]."""
    if not scene_cues:
        return [], "", None
    inputs, parts, turn = [], [], {}
    for i, (t, sound) in enumerate(scene_cues):
        paths, gain = library[sound]
        turn[sound] = turn.get(sound, -1) + 1
        inputs += ["-i", str(paths[turn[sound] % len(paths)])]
        delay = int(t * 1000)
        parts.append(f"[{first_input + i}:a]aresample=48000,adelay={delay}|{delay},volume={gain}[c{i}]")
    labels = "".join(f"[c{i}]" for i in range(len(scene_cues)))
    graph = ";".join(parts) + f";{labels}amix=inputs={len(scene_cues)}:normalize=0[sfx]"
    return inputs, graph, "[sfx]"
