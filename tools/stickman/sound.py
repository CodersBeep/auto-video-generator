"""Timeline sound effects, ambience and score for animator episodes."""

import os
import re
import subprocess
import wave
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

def tone(expression, duration):
    return f"aevalsrc='{expression}':s=48000:d={duration}"


def noise(duration, colour, frequency, width, envelope):
    return (f"anoisesrc=d={duration}:c={colour}:a=0.8:r=48000,"
            f"bandpass=f={frequency}:width_type=h:w={width},volume='{envelope}':eval=frame")


SOUNDS.update({
    "boom": (tone("0.75*sin(2*PI*(64-19*t)*t)*exp(-4*t)+0.55*(random(0)*2-1)*exp(-24*t)", 1.4), .72),
    "shimmer": (tone("0.19*(sin(2*PI*1220*t)+sin(2*PI*1630*t)+sin(2*PI*1973*t))*sin(9*t)^2*exp(-2*t)", 1.5), .55),
    "wingbeats": (noise(1.5, "pink", 550, 750, "0.85*pow(sin(PI*3*t),4)*(1-t/1.5)"), .5),
    "hooves": (tone("(0.72*sin(2*PI*98*t)+0.45*(random(0)*2-1))*exp(-42*mod(t,0.25))", 2), .38),
    "wheels": (noise(2, "brown", 230, 360, "(0.7+0.25*sin(2*PI*13*t))*sin(PI*t/2)"), .38),
    "crowd": (noise(8, "pink", 475, 760, "0.65+0.15*sin(2*PI*t)+0.1*sin(2*PI*3.25*t)"), .52),
    "water": (noise(8, "pink", 875, 1400, "0.65+0.3*cos(PI*t/2)"), .5),
    "rain": (noise(8, "white", 1800, 2800, "0.85+0.14*cos(PI*t/2)"), .42),
    "wind": (noise(8, "pink", 390, 750, "0.65+0.3*cos(PI*t/4)"), .5),
    "conch": (tone(
        "st(0,2*PI*(185*t+4*t*t)+0.11*sin(2*PI*5*t));"
        "(0.27*sin(ld(0))+0.20*sin(2*ld(0))+0.13*sin(3*ld(0))+0.06*sin(5*ld(0))"
        "+(0.10+0.13*exp(-6*t))*(2*random(1)-1))"
        "*(1-exp(-8*t))*clip((2.4-t)/0.45,0,1)*(0.93+0.07*sin(2*PI*9*t))", 2.4)
        + ",lowpass=f=2600", .52),
    "horn": (tone("0.33*(sin(2*PI*98*t)+0.4*sin(2*PI*294*t)+0.2*sin(2*PI*490*t))*sin(PI*t/2)", 2), .55),
    "bell": (tone("0.26*(sin(2*PI*440*t)+sin(2*PI*1056*t)+0.5*sin(2*PI*1737*t))*exp(-2.2*t)", 2.3), .58),
    "clang": (tone("0.31*(sin(2*PI*720*t)+sin(2*PI*1720*t)+sin(2*PI*2730*t))*exp(-8*t)", .75), .55),
    "clink": (tone("0.3*(sin(2*PI*1850*t)+sin(2*PI*2860*t))*exp(-15*t)", .45), .4),
    "creak": (tone("0.26*(sin(2*PI*(385-120*t)*t)+0.45*sin(2*PI*(785-185*t)*t))*sin(PI*t)^2", 1), .42),
    "swell": (tone("0.19*(sin(2*PI*196*t)+sin(2*PI*293.66*t)+sin(2*PI*392*t))*sin(PI*t/2.2)^2", 2.2), .55),
    "roar": (noise(1.5, "brown", 300, 560, "2*sin(PI*t/1.5)*(0.8+0.2*sin(2*PI*44*t))"), .72),
    "growl": (tone("0.44*sin(2*PI*(71-10*t)*t+0.8*sin(2*PI*23*t))*sin(PI*t/1.2)", 1.2), .55),
})

STORM = re.compile(r"\b(?:thor|zeus|indra|perun|raijin|mj[oö]lnir|vajra|thunderbolts?|lightning|storm-god)\b", re.I)
WEAPON = re.compile(r"\b(?:swords?|blades?|spears?|axes?|daggers?|weapons?|shields?)\b", re.I)
BIRD = re.compile(r"\b(?:falcons?|eagles?|birds?|swans?|fly|flies|flew|flying)\b", re.I)
MOUNT = re.compile(r"\b(?:horses?|goats?|steeds?)\b", re.I)
WHEELED = re.compile(r"\b(?:chariots?|wagons?|carts?|carriages?)\b", re.I)
REVEALS = {"reveal", "lift-veil", "change-form", "transform", "divine-appearance"}
WONDER_ACTIONS = REVEALS | {"revelation", "boon", "grant-boon", "cosmic", "cosmic-scene"}
WONDER_PATTERNS = WONDER_ACTIONS | {"discover"}
REVEAL_PATTERNS = WONDER_PATTERNS | {"handover"}
COMBAT = {"battle", "fight", "strike", "sword-clash", "clash"}
BATTLE_TEXT = re.compile(r"\b(?:battles?|armies clash|at war)\b", re.I)
WONDER_TEXT = re.compile(
    r"\b(?:boons?|revelations?|cosmic|universes?|creation of the world|"
    r"(?:god|goddess|deity) (?:appears?|manifest(?:s|ed)))\b", re.I)
DIRECT_SOUND = {
    "change-form": ("shimmer",), "transform": ("shimmer",), "shimmer": ("shimmer",),
    "costume": ("whoosh",), "lift-veil": ("chime",), "reveal": ("swell", "chime"),
    "divine-appearance": ("swell", "chime"), "fly": ("wingbeats",), "flight": ("wingbeats",),
    "ride": ("hooves", "wheels"), "vehicle": ("wheels",), "clash": ("clang",),
    "sword-clash": ("clang",), "ring-bell": ("bell",), "blow-conch": ("conch",),
    "blow-horn": ("horn",), "roar": ("roar",), "growl": ("growl",), "drink": ("clink",),
}
EFFECT_LAYERS = {"shockwave": ("whoosh", "boom"), "burst": ("boom", "shimmer"),
                 "beam": ("whoosh", "shimmer"), "feathers": ("wingbeats",)}
CONTENT_SOUND = {
    "wingbeats": BIRD, "hooves": MOUNT, "wheels": WHEELED,
    "conch": re.compile(r"\b(?:conch(?:es)?|shankh|shankha)\b", re.I),
    "bell": re.compile(r"\bbells?\b", re.I), "horn": re.compile(r"\bhorns?\b", re.I),
    "clang": re.compile(r"\b(?:swords?|blades?|weapons?) (?:clash|clashed|clashing)\b", re.I),
    "creak": re.compile(r"\b(?:doors?|gates?) (?:creak|creaks|creaked|opens?|closes?)\b", re.I),
    "roar": re.compile(r"\broar(?:s|ed|ing)?\b", re.I),
    "growl": re.compile(r"\bgrowl(?:s|ed|ing)?\b", re.I),
    "swell": re.compile(r"\b(?:manifest(?:s|ed)|divine appearance|god(?:dess)? appears)\b", re.I),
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
                     "castle-ward": "wind", "kailash": "wind", "norse-pine-forest": "wind", "greek-grove": "birds",
                     "hill-road": "wind", "desert-road": "wind", "snowfield-road": "wind", "rocky-coast": "sea"})
# Rooms sound like themselves wherever they are: a kitchen crackles, a gate is windy.
AMBIENCE_FOR.update({"snowy-mountain-path": "wind", "indian-palace": "fire", "plum-royal-hall": "fire",
                     "chariot-battlefield": "crowd", "world-tree-well": "stream", "world-tree-grove": "wind", "mount-meru": "wind",
                     "riverbank": "stream", "kitchen": "fire", "shrine": "fire", "throne": "fire",
                     "feast-hall": "fire", "gate": "wind"})
NIGHT_AMBIENCE = {"cedar-grove": "crickets", "reed-marsh": "crickets", "terraced-fields": "crickets", "garden": "crickets", "riverbank": "crickets", "forest": "crickets", "village": "crickets", "ashram": "crickets", "ancient-courtyard": "crickets"}
AMBIENCES.update({name: SOUNDS[name][0] for name in ("crowd", "rain")})
AMBIENCES["birds"] = tone(
    "0.19*sin(2*PI*(2700*t+5*sin(2*PI*2*t)))*exp(-16*mod(t,1.6))*sin(PI*mod(t,1.6)/1.6)^0.3", 8)
AMBIENCE_GAIN = 0.23
AMBIENCE_ASSET = {"fire": "crackle", "sea": "water", "stream": "water"}
CROWD = re.compile(r"\b(?:crowds?|courts?|arm(?:y|ies)|feasts?|banquets?)\b", re.I)
LOUDNESS_TARGET = "loudnorm=I=-14:TP=-1:LRA=7"
DUCK_RAMP = .3
DUCK_GAIN = 10 ** (-10 / 20)
SWELL_LEAD = 3.6
SWELL_TAIL = .65

# Seconds an action takes when the timeline gives none (mirrors the animator's defaults for the cued ones).
DEFAULT = {"eat": 2.0, "strike": 1.2, "fall-down": 0.55, "knock-back": 1.0, "throw": 0.7, "jump": 0.9, "scale": 0.8}
GRAPPLE_SECONDS = 3.2  # mirrors the animator's grapple.ts
GRAPPLE_REACH = 0.32
STRIKE_IMPACT = 0.58  # where a strike's swing lands (patterns.STRIKE_IMPACT)
EFFECT_SOUND = {"sparkle": "chime", "glow": "chime", "rays": "chime", "sparks": "crackle", "splash": "splash",
                "smoke": "whoosh", "dust": "thud"}
TENSE_ACTIONS = {"grapple", "strike", "stagger", "fall-down", "knock-back", "run-to", "cower", "recoil"}
TENSE_EMOTIONS = {"angry", "fear", "shock"}
MAX_CUES = 6        # per effect, so a build-up cannot crowd out its payoff
MAX_STEPS = 6
# What feet land on: snow in the giants' lands, grass outdoors, timber in halls, stone everywhere else.
SURFACE = {"giant-hall": "snow", "jotunheim": "snow", "mountains": "snow", "forest": "grass", "village": "grass",
           "ashram": "grass", "ancient-courtyard": "stone", "norse-hall": "wood", "home": "wood", "workshop": "wood",
           "glacier-mouth": "snow", "fjord-shore": "snow", "cedar-grove": "grass", "terraced-fields": "grass",
           "reed-marsh": "grass", "smoke-hole-lodge": "wood", "walled-harbor": "wood", "kailash": "snow",
           "norse-pine-forest": "snow", "greek-grove": "grass", "hill-road": "grass", "snowfield-road": "snow"}
STRONG_REACTIONS = {"shock", "fear"}


def enabled():
    return os.environ.get("SOUND_EFFECTS", "1") != "0"


def cues(scene):
    """[(seconds, sound)] for a scene, in time order: at most MAX_CUES per effect, and never the same sound twice in 0.3 s."""
    found = []
    if scene.get("transition_in") == "whip":
        found.append((0.0, "whoosh"))
    # A cold open replays another scene's frames; its cues are that scene's, shifted (packaging.cold_open).
    actions = scene.get("cue_timeline", scene.get("timeline", []))
    fighting = any(a.get("do") in ("strike", "knock-back", "fight") for a in actions)
    gasped = False
    actors = {actor.get("id"): actor for actor in scene.get("actors", [])}
    props = {prop["id"]: prop for prop in scene.get("props", [])}
    holding = {name: actor.get("holding") for name, actor in actors.items()}
    for action in sorted(actions, key=lambda item: item.get("t", 0)):
        t, kind = float(action.get("t", 0)), action.get("do")
        length = float(action.get("duration") or DEFAULT.get(kind, 0.5))
        who, target = action.get("who", ""), action.get("target", "")
        held = holding.get(who) or ""
        equipment = f"{held} {props.get(held, {}).get('kind', '')} {target} {props.get(target, {}).get('kind', '')}"
        actor = actors.get(who, {})
        mover = f"{who} {actor.get('form')} {props.get(who, {}).get('kind', '')}"
        if kind in DIRECT_SOUND:
            found.extend((t, name) for name in DIRECT_SOUND[kind])
            if kind == "change-form" and BIRD.search(action.get("form") or ""):
                found.append((t, "wingbeats"))
        elif kind in ("open", "close") and re.search(r"\b(door|gate|gatehouse|drawbridge|hatch|portcullis)\b", f"{mover} {equipment}", re.I):
            found.append((t, "creak"))
        elif kind == "give":
            transfer = float(action.get("duration") or 1.1)
            if action.get("lap") or WEAPON.search(equipment):
                found.append((t + transfer, "clink"))
            if STORM.search(equipment) or props.get(held, {}).get("aura"):
                found.append((t + 0.4 * transfer, "swell"))
            holding[action.get("to")] = holding.pop(who, None)
        elif kind in ("pick-up", "carry"):
            holding[who] = target
        elif kind in ("drop", "throw", "put-down"):
            holding.pop(who, None)
            if kind == "throw":
                found.append((t + 0.3 * length, "whoosh"))
        elif kind == "pose" and action.get("pose") in ("fly", "glide"):
            found.append((t, "wingbeats"))
        elif kind in ("show", "ascend") and (actor.get("aura") or props.get(who, {}).get("aura") or kind == "ascend"):
            found.append((t, "swell"))
        elif kind == "move" and (WHEELED.search(mover) or MOUNT.search(mover)):
            effect = "wheels" if WHEELED.search(mover) else "hooves"
            found.extend((t + beat, effect) for beat in range(0, int(length + 1), 2) if beat < length)
        elif kind in ("walk", "walk-to", "run-to") or (kind == "move" and action.get("stride") and not actor.get("on")):
            gap = 0.27 if kind == "run-to" else 0.42
            for k in range(1, MAX_STEPS + 1):
                if k * gap > float(action.get("duration") or (0.9 if kind == "run-to" else 1.4)):
                    break
                found.append((t + k * gap, step_sound(scene)))
        elif kind == "eat":
            found += [(t + min(0.3, length / 2), "chew"), (t + 1.6, "chew")][:1 + (length >= 1.9)]
            found.append((t, "clink"))
        elif kind == "emote" and action.get("emotion") in STRONG_REACTIONS and not gasped:
            gasped = True  # one gasp tells it; three is a sound effect
            found.append((t, "crowd-gasp" if len(scene.get("actors", [])) >= 3 else "gasp"))
        elif kind in ("strike", "hammer"):
            hit = t + STRIKE_IMPACT * length
            found += [(t + 0.42 * length, "whoosh"), (hit, "impact")]
            if STORM.search(f"{who} {equipment}"):
                found.append((hit, "thunder"))
            if WEAPON.search(equipment):
                found.append((hit, "clang"))
        elif kind == "grapple":
            length = float(action.get("duration") or GRAPPLE_SECONDS)
            found.append((t + GRAPPLE_REACH * length, "splash"))
        elif kind == "knock-back":
            found += [(t, "impact"), (t + 0.7 * length, "thud")]
        elif kind in ("fall-down", "fall"):
            found.append((t + 0.9 * length, "thud"))
        elif kind == "jump":
            found.append((t + 0.3 * length, "whoosh"))
        elif kind == "scale" and float(action.get("scale", 1)) > 1.2:
            found.append((t, "rumble"))
        elif kind in EFFECT_LAYERS or (kind == "effect" and action.get("kind") in EFFECT_LAYERS):
            effect = action.get("kind") if kind == "effect" else kind
            found.extend((t, name) for name in EFFECT_LAYERS[effect])
            if effect == "burst" and fighting:
                found.append((t, "thunder"))
        elif kind == "effect" and action.get("kind") in EFFECT_SOUND:
            found.append((t, EFFECT_SOUND[action["kind"]]))
    narration = scene.get("narration", "")
    words = scene.get("words", [])
    # Match against the timed transcript so multiword cues such as "blades clash" have a timestamp.
    transcript = " ".join(word for _, _, word in words)
    word_ends = []
    position = 0
    for start, _, word in words:
        position += len(word)
        word_ends.append((position, start))
        position += 1
    for name, pattern in CONTENT_SOUND.items():
        if pattern.search(narration) and not any(effect == name for _, effect in found):
            match = pattern.search(transcript)
            if match:
                when = next(start for end, start in word_ends if end >= match.end())
            else:
                when = (scene.get("key") or {}).get("t", 0)
            found.append((when, name))
    impacts = {round(t, 1) for t, sound in found if sound == "impact"}
    for key in scene.get("camera", [])[1:]:
        # A shake that is not already an impact is felt as a rumble.
        if float(key.get("shake", 0)) >= 0.25 and not any(abs(key["t"] - i) < 0.4 for i in impacts):
            found.append((float(key["t"]), "rumble"))
    duration = float(scene.get("duration", 0)) or float("inf")
    out, last, counts = [], {}, {}
    for t, sound in sorted(found):
        if t < 0 or t >= duration or counts.get(sound, 0) >= MAX_CUES or (not sound.startswith("step") and t - last.get(sound, -1) < 0.3):
            continue
        out.append((round(t, 3), sound))
        last[sound] = t
        counts[sound] = counts.get(sound, 0) + 1
    return out


def step_sound(scene):
    setting = scene.get("setting", {})
    terrain = setting.get("recipe", {}).get("terrain")
    surface = terrain if terrain in ("snow", "grass") else SURFACE.get(setting.get("id"), "stone")
    return "step-" + surface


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
    variants = (f for f in folder.iterdir() if f.suffix in audio and (
        f.stem == name or (f.stem.startswith(name + "-") and f.stem[len(name) + 1:].isdecimal())))
    return sorted(variants, key=lambda f: (0 if f.stem == name else int(f.stem[len(name) + 1:]), f.name))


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
    "epic": ((1, 1.2, 1.5, 2), 0.6, 0.018, True),
    "wonder": ((1, 1.25, 1.5, 2), 1.8, 0.014, False),
}
SAD = {"sad"}
MUSIC_GAIN = 0.16  # keep recordings under the voice before ducking
WORDLESS_LIFT = 3.0  # about +10 dB


def mood(scene):
    """Choose the score mood for a scene’s action, setting and narration."""
    pattern = (scene.get("key") or {}).get("pattern")
    if scene.get("card"):
        return "triumph"
    actions = {a.get("do") for a in scene.get("cue_timeline", scene.get("timeline", []))}
    narration = scene.get("narration", "")
    setting = (scene.get("setting") or {}).get("id", "")
    if (pattern in COMBAT or actions & COMBAT or setting in ("battlefield", "chariot-battlefield")
            or BATTLE_TEXT.search(narration)):
        return "epic"
    if (pattern in WONDER_PATTERNS or actions & WONDER_ACTIONS
            or setting in ("cosmic", "cosmos", "space") or WONDER_TEXT.search(narration)):
        return "wonder"
    if scene.get("id") == "hook" or tense(scene):
        return "tense"
    if pattern in ("triumph", "embrace"):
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
        fixed = (raw[i] in ("epic", "wonder") or scene.get("id") == "hook" or scene.get("card")
                 or (scene.get("key") or {}).get("pattern") == "triumph")
        if not fixed and raw[i] != out[i - 1] and i + 1 < len(raw) and raw[i + 1] != raw[i]:
            out[i] = out[i - 1]
    return out


def music_track(name, tradition="", rng=None, previous=None):
    """Choose a recording for a new score cue, excluding the previous piece when possible."""
    tracks = sorted(p for p in (MUSIC_DIR / name).glob("*")
                    if p.is_file() and p.suffix in (".wav", ".ogg", ".mp3", ".flac"))
    if not tracks:
        return None

    def piece(track):
        return track.stem.removesuffix("-climax")

    if previous:
        tracks = [track for track in tracks if piece(track) != piece(previous)] or tracks
    tradition = (tradition or "").strip().lower()
    nordic = ("grieg-", "wagner-", "nordic-")
    preferred = []
    if tradition == "indian":
        preferred = [track for track in tracks if track.name.startswith("indian-")]
    elif tradition == "norse" and name in ("tense", "epic"):
        preferred = [track for track in tracks if track.name.startswith(nordic)]
    general = [track for track in tracks if not track.name.startswith("indian-")
               and not (name in ("tense", "epic") and track.name.startswith(nordic))]
    choices = preferred or general or tracks
    return rng.choice(choices) if rng is not None else choices[0]


def ambience(scene):
    """Loop names for the weather and activity visible in a scene."""
    if scene.get("card"):
        return ()
    place = scene.get("setting", {})
    where = place.get("room") or place.get("id", "")
    setting = place.get("id", "")
    props = " ".join(p.get("kind", "") for p in scene.get("props", []) if not p.get("hidden"))
    context = f"{where} {setting} {props} {scene.get('narration', '')} {(scene.get('sequence') or {}).get('id', '')}"
    loops = []
    weather = place.get("weather")
    recipe = place.get("recipe", {})
    features = recipe.get("features") or []
    rain = re.search(r"\b(?:rain (?:falls?|fell|pours?|poured)|pouring rain|downpour)\b", context, re.I)
    if weather in ("rain", "storm") or rain or any(a.get("kind") == "rain" for a in scene.get("timeline", [])):
        loops.append("rain")
    if (weather in ("wind", "snow", "storm") or recipe.get("terrain") == "snow" or re.search(r"\b(?:snow|mountains?)\b", where, re.I)
            or re.search(r"\b(?:storm|gale) (?:rages|blows|howls)\b", context, re.I)):
        loops.append("wind")
    if CROWD.search(context) or where in ("throne", "plum-royal-hall") or any(a.get("do") == "eat" for a in scene.get("timeline", [])):
        loops.append("crowd")
    local = f"{where} {setting}"
    if "sea" in features or re.search(r"\b(?:sea|ocean|coast)\b", local):
        loops.append("sea")
    elif "river" in features or re.search(r"\b(?:river|stream|riverbank)\b", local):
        loops.append("stream")
    if recipe.get("fire") in ("hearth", "pit") or re.search(r"\b(?:fire|forge|lamps?|torches?|hearth|brazier)\b", context):
        loops.append("fire")
    if place.get("time") == "night" and where in NIGHT_AMBIENCE:
        loops.append("crickets")
    elif where in ("forest", "cedar-grove", "garden", "world-tree-grove"):
        loops.append("birds")
    known = AMBIENCE_FOR.get(where) or AMBIENCE_FOR.get(setting)
    if known:
        loops.append(known)
    return tuple(dict.fromkeys(loops))


def ambience_sequence(scenes):
    loops = []
    for i, scene in enumerate(scenes):
        held = i > 0 and scene.get("transition_in") == "continue" and scene.get("sequence") \
            and scene["sequence"].get("id") == (scenes[i - 1].get("sequence") or {}).get("id")
        loops.append(loops[-1] if held else ambience(scene))
    return loops


def reveal(scene):
    key = scene.get("key") or {}
    return key.get("pattern") in REVEAL_PATTERNS or any(
        a.get("do") in WONDER_ACTIONS for a in scene.get("timeline", []))


def headline_turns(scenes):
    """The scenes that introduce a chapter headline."""
    first_id = next((s["sequence"].get("id") for s in scenes if s.get("sequence")), None)
    turns = set()
    start = 0
    while start < len(scenes):
        heading = scenes[start].get("sequence") or {}
        end = start + 1
        while (end < len(scenes) and scenes[end].get("transition_in") == "continue"
               and (scenes[end].get("sequence") or {}).get("id") == heading.get("id")):
            end += 1
        if heading.get("headline") and heading.get("id") != first_id:
            target = heading.get("headline_at")
            if target:
                turns.update(i for i in range(start, end) if scenes[i].get("id") == target)
            elif end == start + 1:
                turns.add(start)
            elif re.search(r"\b(?:reveal|transform|unmask)\w*\b", heading["headline"], re.I):
                turn = next((i for i in range(start, end) if reveal(scenes[i])), None)
                if turn is not None:
                    turns.add(turn)
        start = end
    return turns


def climaxes(scene, headline=False):
    key = scene.get("key") or {}
    beats = {}
    if key.get("pattern") in REVEAL_PATTERNS | COMBAT | {"triumph"} and "t" in key:
        beats[float(key["t"])] = key["pattern"] in REVEAL_PATTERNS
    for action in scene.get("cue_timeline", scene.get("timeline", [])):
        t = float(action.get("t", 0))
        if action.get("do") in WONDER_ACTIONS:
            beats[t] = True
        elif action.get("do") == "strike":
            beats[t + STRIKE_IMPACT * float(action.get("duration") or DEFAULT["strike"])] = False
        elif action.get("do") in COMBAT:
            beats[t] = False
    if not beats and scene.get("id") == "hook":
        hit = next((t for t, name in cues(scene) if name == "impact"), None)
        if hit is not None:
            beats[hit] = False
    if not beats:
        name = mood(scene)
        if name in ("epic", "wonder"):
            beats[float(key.get("t", float(scene.get("duration", 0)) / 2))] = name == "wonder"
    if headline:
        beats.setdefault(0.0, False)
    return sorted(beats.items())


def ramp(start, duration):
    return f"clip((t-({start:.6f}))/{duration:.6f},0,1)"


def detect_speech(ffmpeg, voice, length):
    """Recover speech windows when the CLI fallback supplies no word timings."""
    result = subprocess.run([ffmpeg, "-hide_banner", "-i", str(voice), "-af",
                             "silencedetect=n=-38dB:d=0.18", "-f", "null", "-"],
                            check=True, capture_output=True, text=True)
    windows, start = [], 0.0
    for edge, value in re.findall(r"silence_(start|end): ([-.\d]+)", result.stderr):
        t = min(length, max(0, float(value)))
        if edge == "start":
            if t > start:
                windows.append((start, t))
            start = length
        else:
            start = t
    if start < length:
        windows.append((start, length))
    return windows


def merge_speech(windows):
    merged = []
    for start, end in sorted(windows):
        if merged and start - merged[-1][1] <= .20:
            merged[-1] = (merged[-1][0], max(end, merged[-1][1]))
        else:
            merged.append((start, end))
    return merged


def ducking(speech):
    """A 10 dB reduction on words with 300 ms ramps into and out of speech."""
    if not speech:
        return "1"
    windows = [f"min({ramp(start - DUCK_RAMP, DUCK_RAMP)},1-{ramp(end, DUCK_RAMP)})"
               for start, end in speech]
    overlap = windows[0]
    for window in windows[1:]:
        overlap = f"max({overlap},{window})"
    return f"1-{1 - DUCK_GAIN:.6f}*{overlap}"


def score_dynamics(beats):
    swells, drops = [], []
    for hit, is_reveal in beats:
        peak = hit - .75 if is_reveal else hit
        swells.append(f"min({ramp(hit - SWELL_LEAD, peak - hit + SWELL_LEAD)},1-{ramp(peak, .22 if is_reveal else SWELL_TAIL)})")
        if is_reveal:
            drops.append(f"min({ramp(hit - .75, .22)},1-{ramp(hit, .25)})")
    gain = f"1+1.2*clip({'+'.join(swells)},0,1)" if swells else "1"
    if drops:
        gain = f"({gain})*(1-.97*clip({'+'.join(drops)},0,1))"
    return gain


def crossfade_loop(ffmpeg, source, path, baked_fade=0):
    """Trim baked fades and overlap the tail with the head to make a repeatable WAV."""
    length = wave_length(source)
    if length < 2 * baked_fade + .5:
        baked_fade = 0
    fade = min(.5, (length - 2 * baked_fade) / 4)
    end = length - baked_fade
    graph = (
        f"[0:a]asplit=3[body][tail][head];"
        f"[body]atrim=start={baked_fade + fade:.6f}:end={end - fade:.6f},asetpts=PTS-STARTPTS[mid];"
        f"[tail]atrim=start={end - fade:.6f}:end={end:.6f},asetpts=PTS-STARTPTS[last];"
        f"[head]atrim=start={baked_fade:.6f}:end={baked_fade + fade:.6f},asetpts=PTS-STARTPTS[first];"
        f"[last][first]acrossfade=d={fade:.6f}:c1=qsin:c2=qsin[join];[mid][join]concat=n=2:v=0:a=1[out]"
    )
    _convert(ffmpeg, ["-i", str(source), "-filter_complex", graph, "-map", "[out]"], path)


def loop_input(ffmpeg, folder, ambience_name, start):
    path = folder / f"amb-{ambience_name}.wav"
    if not path.exists():
        real = (recording(SOUND_DIR, f"amb-{ambience_name}")
                or recording(SOUND_DIR, AMBIENCE_ASSET.get(ambience_name, ambience_name)))
        source = path.with_suffix(".source.wav")
        try:
            if real:
                _convert(ffmpeg, ["-i", str(real)], source)
            if not real or wave_length(source) < 2:
                _convert(ffmpeg, ["-f", "lavfi", "-i", AMBIENCES[ambience_name]], source)
                real = None
            bundled_bed = real and real.parent == ASSETS / "sounds" and not real.stem.startswith("amb-")
            baked_fade = 1.5 if bundled_bed else 0
            crossfade_loop(ffmpeg, source, path, baked_fade)
        finally:
            source.unlink(missing_ok=True)
    return ["-stream_loop", "-1", "-ss", f"{start % wave_length(path):.6f}", "-i", str(path)]


def wave_length(path):
    with wave.open(str(path)) as audio:
        return audio.getnframes() / audio.getframerate()


def bed(ffmpeg, folder, index, count, start, length, scene, name=None, offset=None, *,
        speech=(), beats=(), surroundings=None, fade_in=.4, fade_out=.4, track=None):
    """Render a scene's score and ambience against the episode clock."""
    name = name or mood(scene)
    offset = start if offset is None else offset
    track = track or music_track(name)
    new_piece = index == 0 or offset < .01
    if track:
        loop = folder / f"music-{name}-{track.name}.wav"
        if not loop.exists():
            source = loop.with_suffix(".source.wav")
            try:
                _convert(ffmpeg, ["-i", str(track)], source)
                baked_fade = 1.5 if track.parent.parent == ASSETS / "music" else 0
                crossfade_loop(ffmpeg, source, loop, baked_fade)
            finally:
                source.unlink(missing_ok=True)
        inputs = ["-stream_loop", "-1", "-ss", f"{offset % wave_length(loop):.6f}", "-i", str(loop)]
        gain = MUSIC_GAIN * WORDLESS_LIFT
    else:
        chord, period, level, drone = MOODS[name]
        root = 146.83
        clock = f"(t+{offset:.6f})"
        notes = "+".join(f"sin(2*PI*{root * ratio:.4f}*{clock})*exp(-3*mod({clock}+{phase:.2f},{period}))"
                         for ratio, phase in zip(chord, (0, .8 * period / 1.6, .4 * period / 1.6, 1.2 * period / 1.6)))
        if drone:
            notes += f"+0.8*sin(2*PI*{root / 2:.4f}*{clock})*(0.6+0.4*sin(2*PI*0.7*{clock}))"
        inputs = ["-f", "lavfi", "-i", tone(notes, length)]
        gain = level * WORDLESS_LIFT
    envelope = f"{gain:.6f}*({ducking(speech)})*({score_dynamics(beats)})"
    graph = [f"[0:a]aresample=48000,atrim=duration={length:.6f},volume='{envelope}':eval=frame"
             + (",afade=t=in:d=0.35" if new_piece else "")
             + (f",afade=t=out:st={max(0, length - .4):.6f}:d=0.4" if index == count - 1 else "")
             + "[music]"]
    labels = ["[music]"]
    previous, current, following = surroundings if surroundings is not None else ((), ambience(scene), ())
    for i, loop in enumerate(dict.fromkeys((*current, *previous, *following)), 1):
        inputs += loop_input(ffmpeg, folder, loop, start)
        # Each half of the overlap uses the same loop clock and reaches half gain at the cut.
        entering = ramp(0, fade_in) if index == 0 else ramp(-fade_in, 2 * fade_in)
        leaving = ramp(length - fade_out, fade_out if index == count - 1 else 2 * fade_out)
        if loop in current:
            head = "1" if loop in previous else entering
            tail = "1" if loop in following else f"(1-{leaving})"
            weight = f"{head}*{tail}"
        else:
            left = f"(1-{entering})" if loop in previous else "0"
            right = leaving if loop in following else "0"
            weight = f"({left}+{right})"
        label = f"[amb{i}]"
        graph.append(f"[{i}:a]aresample=48000,atrim=duration={length:.6f},"
                     f"volume='{AMBIENCE_GAIN}*{weight}':eval=frame{label}")
        labels.append(label)
    graph.append(f"{''.join(labels)}amix=inputs={len(labels)}:normalize=0[out]")
    path = folder / f"bed-{index}.wav"
    subprocess.run([ffmpeg, "-v", "error", "-y", *inputs, "-filter_complex", ";".join(graph), "-map", "[out]",
                    "-t", f"{length:.6f}", "-ar", "48000", "-ac", "1", "-c:a", "pcm_f32le", str(path)], check=True)
    return path, name


def mix_inputs(scene_cues, library, first_input, turn=None):
    """FFmpeg inputs and a filter graph fragment that lays the cues on one track labelled [sfx]."""
    if not scene_cues:
        return [], "", None
    inputs, parts = [], []
    turn = {} if turn is None else turn
    for i, (t, sound) in enumerate(scene_cues):
        paths, gain = library[sound]
        turn[sound] = turn.get(sound, -1) + 1
        inputs += ["-i", str(paths[turn[sound] % len(paths)])]
        delay = round(t * 48000)
        parts.append(f"[{first_input + i}:a]aresample=48000,adelay={delay}S:all=1,volume={gain}[c{i}]")
    labels = "".join(f"[c{i}]" for i in range(len(scene_cues)))
    graph = ";".join(parts) + f";{labels}amix=inputs={len(scene_cues)}:normalize=0[sfx]"
    return inputs, graph, "[sfx]"
