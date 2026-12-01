"""Sound effects for animator episodes, synthesized with FFmpeg and placed on what happens on screen.

Every effect is generated from a formula (no downloaded samples, so nothing to license) and cued from the scene's
timeline: a strike whooshes and then lands, a fall thuds, magic chimes, a giant's step or a camera shake rumbles.
remotion_render mixes the cues under the voice. SOUND_EFFECTS=0 turns them off for side-by-side comparisons.
"""

import os
import subprocess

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
}

# Seconds an action takes when the timeline gives none (mirrors the animator's defaults for the cued ones).
DEFAULT = {"strike": 0.9, "fall-down": 0.55, "throw": 0.7, "jump": 0.9, "scale": 0.8}
EFFECT_SOUND = {"sparkle": "chime", "glow": "chime", "rays": "chime", "sparks": "crackle", "splash": "splash",
                "smoke": "whoosh", "dust": "thud"}
TENSE_ACTIONS = {"strike", "stagger", "fall-down", "run-to", "cower", "recoil"}
TENSE_EMOTIONS = {"angry", "fear", "shock"}
MAX_CUES = 6


def enabled():
    return os.environ.get("SOUND_EFFECTS", "1") != "0"


def cues(scene):
    """[(seconds, sound)] for a scene, in time order: at most MAX_CUES, and never the same sound twice in 0.3 s."""
    found = []
    if scene.get("transition_in") == "whip":
        found.append((0.0, "whoosh"))
    for action in scene.get("timeline", []):
        t, kind = float(action.get("t", 0)), action.get("do")
        length = float(action.get("duration") or DEFAULT.get(kind, 0.5))
        if kind == "strike":
            found += [(t + 0.3 * length, "whoosh"), (t + 0.5 * length, "impact")]
        elif kind == "fall-down":
            found.append((t + 0.9 * length, "thud"))
        elif kind in ("throw", "jump"):
            found.append((t + 0.3 * length, "whoosh"))
        elif kind == "scale" and float(action.get("scale", 1)) > 1.2:
            found.append((t, "rumble"))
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
        if t >= duration - 0.1 or t - last.get(sound, -1) < 0.3:
            continue
        out.append((round(t, 3), sound))
        last[sound] = t
    return out[:MAX_CUES]


def tense(scene):
    """Fights, chases, falls and frightened faces get a low drone under the music."""
    if any(a.get("do") in TENSE_ACTIONS for a in scene.get("timeline", [])):
        return True
    emotions = [a.get("emotion") for a in scene.get("timeline", []) if a.get("do") == "emote"]
    emotions += [a.get("emotion") for a in scene.get("actors", [])]
    return sum(e in TENSE_EMOTIONS for e in emotions) >= 2


def render(ffmpeg, folder):
    """Writes every sound once into `folder`; returns {name: (path, gain)}."""
    library = {}
    for name, (source, gain) in SOUNDS.items():
        path = folder / f"sfx-{name}.wav"
        if not path.exists():
            subprocess.run([ffmpeg, "-v", "error", "-y", "-f", "lavfi", "-i", source, "-ac", "1", "-ar", "48000",
                            "-c:a", "pcm_s16le", str(path)], check=True)
        library[name] = (path, gain)
    return library


def mix_inputs(scene_cues, library, first_input):
    """FFmpeg inputs and a filter graph fragment that lays the cues on one track labelled [sfx]."""
    if not scene_cues:
        return [], "", None
    inputs, parts = [], []
    for i, (t, sound) in enumerate(scene_cues):
        path, gain = library[sound]
        inputs += ["-i", str(path)]
        delay = int(t * 1000)
        parts.append(f"[{first_input + i}:a]aresample=48000,adelay={delay}|{delay},volume={gain}[c{i}]")
    labels = "".join(f"[c{i}]" for i in range(len(scene_cues)))
    graph = ";".join(parts) + f";{labels}amix=inputs={len(scene_cues)}:normalize=0[sfx]"
    return inputs, graph, "[sfx]"
