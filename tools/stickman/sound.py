"""Timeline sound effects, ambience and score for animator episodes."""

import math
import os
import re
import subprocess
import wave
from functools import lru_cache
from pathlib import Path
from typing import NamedTuple, Optional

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
    "patter": (tone("0.23*(random(0)*2-1)*exp(-60*t)+0.14*sin(2*PI*240*t)*exp(-55*t)", .12)
               + ",lowpass=f=2100", .27),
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
    # A bowstring let go: a low plucked note that drops a little as it rings out, with a click of release.
    "twang": (tone("0.6*sin(2*PI*(150+60*exp(-25*t))*t)*exp(-6*t)+0.25*sin(2*PI*310*t)*exp(-11*t)"
                   "+0.25*(random(0)*2-1)*exp(-70*t)", .7), .6),
    # A character's name on screen: a deep falling hit with a short noise attack, and a bright shimmer that rings
    # on under the name (name_reveals.py). A recording named name-hit.ogg in SOUND_DIR replaces it.
    "name-hit": (tone("0.85*sin(2*PI*(58-22*t)*t)*exp(-2.6*t)+0.28*(random(0)*2-1)*exp(-26*t)"
                      "+0.12*(sin(2*PI*880*t)+0.8*sin(2*PI*1318.5*t)+0.6*sin(2*PI*1760*t))*(1-exp(-18*t))*exp(-1.4*t)",
                      2.6) + ",lowpass=f=7000", .8),
    "roar": (noise(1.5, "brown", 300, 560, "2*sin(PI*t/1.5)*(0.8+0.2*sin(2*PI*44*t))"), .72),
    "growl": (tone("0.44*sin(2*PI*(71-10*t)*t+0.8*sin(2*PI*23*t))*sin(PI*t/1.2)", 1.2), .55),
})

# --- Documentary sounds (docs/plan-background-sound.md part 2) ---------------------------------------------------
#
# Investigative stories need a different library from the myths: paper, stamps, aircraft, press cameras, a cell door.
# Each name below has a synthesized fallback; a CC0 recording named after it in SOUND_DIR (paper-slide.ogg, or
# camera-shutter-1.ogg, camera-shutter-2.ogg ...) replaces it with no code change. Levels follow the plan's table:
# low (about -9 dB against an ordinary effect), very low (about -18 dB) and medium.
DOC_LOW, DOC_VERY_LOW, DOC_MEDIUM = .35, .12, .6
SOUNDS.update({
    # An article or court page slides in: a soft, bright brush of paper.
    "paper-slide": (noise(.6, "pink", 3200, 3600, "pow(sin(PI*t/0.6),2)*(0.6+0.4*sin(2*PI*9*t))"), DOC_LOW),
    # A headline lands: a short paper slap with a little body under it.
    "paper-hit": (tone("0.55*(random(0)*2-1)*exp(-26*t)+0.4*sin(2*PI*115*t)*exp(-22*t)", .35)
                  + ",lowpass=f=5000", DOC_LOW),
    # A big number lands: one low, round hit.
    "low-hit": (tone("0.9*sin(2*PI*(56-16*t)*t)*exp(-3.4*t)+0.15*(random(0)*2-1)*exp(-40*t)", 1.4)
                + ",lowpass=f=900", DOC_LOW),
    # A route draws on the map: a faint propeller hum, cut to the time the line takes (cue_limits).
    "propeller-hum": (tone("(0.5*sin(2*PI*92*t)+0.3*sin(2*PI*184*t))*(0.7+0.3*sin(2*PI*22*t))"
                           "*pow(sin(PI*t/3.2),0.5)", 3.2) + ",lowpass=f=1200", DOC_VERY_LOW),
    # A date chip types itself: six keys.
    "typewriter": (tone("0.6*(random(0)*2-1)*exp(-70*mod(t,0.11))*lt(t,0.66)", .75) + ",highpass=f=900",
                   DOC_LOW * .85),
    # A chapter card: a low boom with a long tail.
    "chapter-boom": (tone("0.9*sin(2*PI*(48-14*t)*t)*exp(-1.6*t)+0.25*(random(0)*2-1)*exp(-12*t)", 3)
                     + ",lowpass=f=600", DOC_MEDIUM),
    # Chosen by hand for key moments (a topic beat's `sound`).
    "propeller-plane": (tone("(0.5*sin(2*PI*(96-6*t)*t)+0.35*sin(2*PI*(192-12*t)*t))*(0.65+0.35*sin(2*PI*24*t))"
                             "*pow(sin(PI*t/6),2)", 6) + ",lowpass=f=1500", .4),
    "cabin-hum": (tone("(0.4*sin(2*PI*120*t)+0.25*sin(2*PI*240*t)+0.15*(random(0)*2-1))*(0.85+0.15*sin(2*PI*0.4*t))"
                       "*(1-exp(-3*t))", 12) + ",lowpass=f=900", .22),
    "jet-flyover": (noise(5, "pink", 900, 1700, "pow(sin(PI*t/5),3)"), .45),
    "cloth-rustle": (noise(1.2, "white", 3500, 4000, "(0.5+0.5*sin(2*PI*7*t))*sin(PI*t/1.2)"), .25),
    "crate-land": (tone("0.9*sin(2*PI*80*t)*exp(-14*t)+0.5*(random(0)*2-1)*exp(-22*t)"
                        "+0.3*(random(1)*2-1)*exp(-9*(t-0.12))*gt(t,0.12)", .8) + ",lowpass=f=1800", .5),
    "rubber-stamp": (tone("0.8*sin(2*PI*140*t)*exp(-30*t)+0.6*(random(0)*2-1)*exp(-45*t)", .4)
                     + ",lowpass=f=2500", .45),
    "camera-shutter": (tone("0.7*(random(0)*2-1)*(exp(-90*mod(t,0.23))+0.6*exp(-90*mod(t+0.18,0.23)))", 1.2)
                       + ",highpass=f=1200", .3),
    "cell-door": (tone("0.35*(sin(2*PI*180*t)+sin(2*PI*410*t)+0.6*sin(2*PI*960*t))*exp(-4*t)"
                       "+0.4*(random(0)*2-1)*exp(-35*t)", 2) + ",lowpass=f=3000", .5),
    # Night crickets as a spot sound (the bundled crickets.ogg bed replaces it, cut to SOUND_MAX).
    "crickets": (tone("0.1*sin(2*PI*4200*t)*gt(sin(2*PI*28*t),0)*gt(sin(2*PI*1.25*t),0.2)*pow(sin(PI*t/5),0.5)",
                      5), .5),
})
# The sounds a topic beat may choose (topic.ts DOC_SOUNDS). Nothing violent is offered: no gunshot, explosion, scream
# or impact, so none can be put over real footage (plan rule 5).
DOC_SOUNDS = ("propeller-plane", "cabin-hum", "jet-flyover", "cloth-rustle", "crate-land", "paper-slide", "paper-hit",
              "typewriter", "rubber-stamp", "camera-shutter", "cell-door", "low-hit", "crickets", "chapter-boom",
              "propeller-hum", "bell", "chime", "creak", "wind", "rain", "swell", "whoosh")
# Long sounds are cut short with a gentle fade (LONG_FADE), and never run on longer than this.
SOUND_MAX = {"crickets": 5.0, "cabin-hum": 12.0, "propeller-hum": 3.2, "propeller-plane": 6.0, "jet-flyover": 5.0,
             "wind": 6.0, "rain": 6.0}
LONG_FADE = .5
DOC_SPACING = 3.0            # seconds between any two sounds in a documentary
DOC_PER_FOUR_MINUTES = 25    # at most this many sounds in four minutes
NUMBER_LAND = 1.6            # seconds from a number's start to its count landing (theme motion.count)
CHAPTER_BOOM_AT = .25
VERDICT_LAND = .16           # seconds from a verdict stamp's start to its landing (VerdictStamp.tsx LAND)
HAND, CHAPTER, AUTO, OTHER = range(4)  # who chose a documentary sound, strongest first
# Version 3 (docs/plan-purulia-version-3.md part 6): the synthesized documentary sounds and the four synthesized beds
# are placeholders. A documentary plays only real recordings: one of the five kinds below (plane, paper, jet, rubber
# stamp, camera shutter), and only once a file named after it is in SOUND_DIR; its score comes from the recorded music
# folders. SOUND_PLACEHOLDERS=1 brings the synthesized sounds and beds back.
PLACEHOLDERS = os.environ.get("SOUND_PLACEHOLDERS", "0") == "1"
RECORDED_DOC_SOUNDS = ("propeller-plane", "propeller-hum", "cabin-hum", "paper-slide", "paper-hit", "jet-flyover",
                       "rubber-stamp", "camera-shutter",
                       # Version 4 (docs/plan-purulia-version-4.md part 6): the crate, the low hit, the cell door and
                       # the night crickets play too, once their CC0 recordings are in SOUND_DIR (assets/README.md).
                       "crate-land", "low-hit", "cell-door", "crickets",
                       # Roopkund: a cold wind under the hook and the hailstorm; CC0 recordings wind-1/wind-2
                       "wind")
# The recorded folder each synthesized bed borrows while it has no recordings of its own.
RECORDED_MOOD = {"tense-pulse": "tense", "quiet-mystery": "mystery", "slow-build": "mystery", "sad-sparse": "sad"}
DOC_PAPERS = ("page", "document", "wiki")
VIOLENT_SOUNDS = {"boom", "impact", "thunder", "clang", "roar", "growl", "rumble", "thud", "gasp", "crowd-gasp"}


def is_documentary(episode):
    """A documentary episode: marked so by the compiler, or (older files) one with documentary pictures and no myth."""
    if episode.get("documentary") is not None:
        return bool(episode["documentary"])
    return not episode.get("tradition") and any(
        scene.get(key) for scene in episode.get("scenes", ())
        for key in ("page", "document", "headline", "map", "host", "wiki", "chronology"))


def hand_sounds(scene):
    """The sounds a topic chose for this shot: [(t, name, until or None)]."""
    out = []
    for entry in scene.get("sounds") or ():
        if entry.get("name") in SOUNDS:
            until = entry.get("until")
            out.append((round(float(entry.get("start", 0)), 3), entry["name"],
                        None if until is None else float(until)))
    return out


def route_entries(scene):
    """The map's routes with their start and draw time, building a compact map spec when it is not built yet."""
    spec = scene.get("map") or {}
    routes = spec.get("routes") or []
    if not routes or all("points" in route for route in routes):
        return routes
    try:
        import maps

        return maps.build(spec).get("routes") or []
    except Exception:  # an unbuildable map is the map checker's report, not the mixer's
        return [route for route in routes if "start" in route]


def doc_cues(scene):
    """The automatic documentary sounds for what is on screen: [(t, name, seconds or None)]. A host shot makes none;
    its date chip types."""
    found = []
    card = scene.get("card") or {}
    if card.get("chapter"):
        return [(CHAPTER_BOOM_AT, "chapter-boom", None)]
    if card:
        return []
    for key in DOC_PAPERS:
        if isinstance(scene.get(key), dict):
            found.append((float(scene[key].get("start", 0)), "paper-slide", None))
            break
    if isinstance(scene.get("headline"), dict):
        found.append((float(scene["headline"].get("start", 0)), "paper-hit", None))
    number = scene.get("number")
    if isinstance(number, dict):
        found.append((float(number.get("start", 0)) + NUMBER_LAND, "low-hit", None))
    for route in route_entries(scene):
        if route.get("start") is not None:
            found.append((float(route["start"]), "propeller-hum", float(route.get("duration", 1.6)) + .3))
            break  # one hum per map is enough
    stamp = scene.get("stamp")
    if isinstance(stamp, dict) and stamp.get("style") == "chip":
        found.append((float(stamp.get("start", 0)), "typewriter", None))
    return [(round(max(0.0, t), 3), name, seconds) for t, name, seconds in found]


def cue_limits(scene, documentary=False):
    """{(t, name): longest seconds} for this scene's cues that must stop early: a hand-chosen sound's `until`, and a
    map's hum held to the time its line draws."""
    limits = {}
    if documentary:
        for t, name, seconds in doc_cues(scene):
            if seconds is not None:
                limits[(t, name)] = seconds
    for t, name, until in hand_sounds(scene):
        if until is not None and until > t:
            limits[(t, name)] = until - t
    return limits


def cue_length(scene, t, name, documentary=False):
    """The longest a cue at `t` plays (its limit, or the SOUND_MAX of a long sound), or None for the whole file."""
    values = [cue_limits(scene, documentary).get((round(t, 3), name)), SOUND_MAX.get(name)]
    return min([value for value in values if value is not None], default=None)


def is_soundbite(scene):
    return bool((scene.get("clip") or {}).get("soundbite"))


def doc_playable(name):
    """Whether a documentary may play this sound: always with SOUND_PLACEHOLDERS=1, otherwise only one of the
    RECORDED_DOC_SOUNDS that has a real recording in SOUND_DIR."""
    return PLACEHOLDERS or (name in RECORDED_DOC_SOUNDS and bool(recordings(SOUND_DIR, name)))


def recorded_mood(name):
    """The score folder a documentary plays for a mood: a synthesized bed with no recordings of its own borrows a
    recorded folder (RECORDED_MOOD) unless SOUND_PLACEHOLDERS=1."""
    if PLACEHOLDERS or name not in RECORDED_MOOD or music_track(name):
        return name
    return RECORDED_MOOD[name]


def doc_candidates(scene):
    """Every sound a documentary shot could play: [(t, name, priority)]. A beat's `sound: none` silences the automatic
    ones; a soundbite plays nothing at all. Placeholder sounds are left out here (doc_playable), except hand-chosen
    ones, which doc_sequence reports as left out."""
    if is_soundbite(scene):
        return []  # nothing under a real person's voice (plan rule 4)
    hand = [(t, name, HAND) for t, name, _ in hand_sounds(scene)]
    # docs/plan-purulia-version-4.md part 1: a verdict stamp lands with a rubber stamp, as surely as a written sound.
    hand += [(round(float(verdict.get("start", 0)) + VERDICT_LAND, 3), "rubber-stamp", HAND)
             for verdict in scene.get("verdicts") or []]
    if scene.get("sound_off"):
        return hand
    auto = [(t, name, CHAPTER if name == "chapter-boom" else AUTO) for t, name, _ in doc_cues(scene)]
    real = bool(scene.get("clip") or scene.get("photo"))
    other = [] if scene.get("card") or scene.get("host") else [
        (t, name, OTHER) for t, name in cues(scene)
        if (MINOR_EFFECTS or not (name.startswith("step-") or name in MINOR_SOUNDS))
        and not (real and name in VIOLENT_SOUNDS)]  # nothing violent invented over real footage (plan rule 5)
    return hand + [cue for cue in auto + other if doc_playable(cue[1])]


def doc_limit(total):
    """The most sounds a documentary of `total` seconds carries."""
    return max(1, math.floor(DOC_PER_FOUR_MINUTES * total / 240 + 1e-9))


def doc_sequence(scenes, lengths):
    """Choose a documentary's sounds over the whole episode: hand-chosen sounds first, then chapter cards, then what is
    on screen; at least DOC_SPACING seconds apart, never the same sound twice running, at most doc_limit.
    Returns (per-scene [(t, name)], [(scene id, name, reason)] for hand-chosen sounds that were left out)."""
    found, clock = [], 0.0
    for i, (scene, length) in enumerate(zip(scenes, lengths)):
        for t, name, priority in doc_candidates(scene):
            if 0 <= t < length:
                found.append((round(clock + t, 3), i, t, name, priority))
        clock += length
    kept, dropped = [], []

    def drop(item, reason):
        if item[4] == HAND:
            dropped.append((scenes[item[1]]["id"], item[3], reason))

    for item in sorted(found, key=lambda cue: (cue[4], cue[0])):
        if not doc_playable(item[3]):
            drop(item, "it has no real recording yet (placeholder sounds are off; SOUND_PLACEHOLDERS=1 plays them)")
        elif any(abs(item[0] - other[0]) < DOC_SPACING - 1e-9 for other in kept):
            drop(item, f"it is less than {DOC_SPACING:g} s from another sound")
        else:
            kept.append(item)
    repeated = True
    while repeated:
        repeated = False
        kept.sort()
        for a, b in zip(kept, kept[1:]):
            # Every verdict lands with its own stamp, so a stamp may follow a stamp.
            if a[3] == b[3] and not (a[3] == "rubber-stamp" and a[4] == b[4] == HAND):
                loser = b if b[4] >= a[4] else a
                kept.remove(loser)
                drop(loser, "it is the same sound as the one before it")
                repeated = True
                break
    limit = doc_limit(clock)
    while len(kept) > limit:
        loser = max(kept, key=lambda cue: (cue[4], cue[0]))
        kept.remove(loser)
        drop(loser, f"the video already has the {limit} sounds its length allows")
    out = [[] for _ in scenes]
    for _, i, t, name, _ in sorted(kept):
        out[i].append((t, name))
    return out, dropped


STORM = re.compile(r"\b(?:thor|zeus|indra|perun|raijin|mj[oö]lnir|vajra|thunderbolts?|lightning|storm-god)\b", re.I)
WEAPON = re.compile(r"\b(?:swords?|blades?|spears?|axes?|daggers?|weapons?|shields?)\b", re.I)
BIRD = re.compile(r"\b(?:falcons?|eagles?|birds?|swans?|peacocks?|mayura|fly|flies|flew|flying)\b", re.I)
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
    "lift-veil": ("chime",), "reveal": ("chime",),
    "divine-appearance": ("chime",), "fly": ("wingbeats",), "flight": ("wingbeats",),
     "vehicle": ("wheels",), "clash": ("clang",),
    "sword-clash": ("clang",), "ring-bell": ("bell",), "blow-conch": ("conch",),
    "blow-horn": ("horn",), "roar": ("roar",), "growl": ("growl",), "drink": ("clink",),
}
POWER_EFFECTS = {"shockwave": "boom", "burst": "boom", "beam": "whoosh"}
SMALL_ANIMAL = re.compile(r"\b(?:mouse|mice|mushika|rats?|squirrels?|rabbits?|insects?|ants?)\b", re.I)
STUMBLE = re.compile(r"\b(?:stumbl\w*|trips?|tripped|falls?|fell)\b", re.I)
BIG_EVENT = re.compile(r"\b(?:explod\w*|explosion|shatter\w*|blast|erupts?|casts? a spell|divine power)\b", re.I)
WALKING = re.compile(r"\b(?:walk\w*|step\w*|strid\w*|strode|runs?|ran|approach\w*)\b", re.I)
CONTENT_SOUND = {
    "conch": re.compile(r"\b(?:conch(?:es)?|shankh|shankha)\b", re.I),
    "bell": re.compile(r"\b(?:bells? (?:rings?|rang|tolls?|tolled)|(?:rings?|rang|tolls?|tolled) (?:the )?bells?)\b", re.I), "horn": re.compile(r"\bhorns?\b", re.I),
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
AMBIENCE_FOR = {
    "mountains": "wind", "jotunheim": "wind", "sky": "wind", "desert": "wind",
    "sea-from-above": "wind", "sea": "sea", "sea-cliff": "sea", "fjord-shore": "sea",
    "sandy-shore": "sea", "rocky-shore": "sea", "cliff-over-sea": "sea", "sea-crossing": "wind",
    "rocky-mountain": "wind", "mountain-summit": "wind",
    "walled-harbor": "sea", "waterfall-gorge": "stream", "reed-marsh": "stream",
    "canal-city": "stream", "castle-moat": "stream", "stepwell": "stream",
    "mountain-forge": "fire", "volcanic-basin": "fire", "smoke-hole-lodge": "fire",
    "glacier-mouth": "wind", "salt-flats": "wind", "sandstone-pass": "wind",
    "desert-oasis": "birds", "norse-pine-forest": "wind", "greek-grove": "birds",
    "hill-road": "wind", "desert-road": "wind", "snowfield-road": "wind", "rocky-coast": "sea",
    "snowy-mountain-path": "wind", "chariot-battlefield": "crowd", "world-tree-well": "stream",
    "world-tree-grove": "birds", "riverbank": "stream", "kitchen": "fire", "gate": "wind",
    "forest": "birds", "cedar-grove": "birds", "garden": "birds",
    "milk-ocean": "sea", "sky-clouds": "wind", "forest-dark": "birds", "asura-camp": "fire",
    "aegean-sea-flat": "sea",
    "yggdrasil-flat": "wind", "jotunheim-flat": "wind", "fjord-flat": "sea",
    "ghat-festival": "stream",  # a river shore; the diagrams, the nebula and the views from above are silent
}
QUIET_PLACES = {
    "norse-hall", "giant-hall", "ashram", "hindu-temple", "battlefield", "lanka", "olympus",
    "underworld", "cliff-monastery", "caravanserai", "ruined-amphitheater", "castle-ward",
    "kailash", "indian-palace", "plum-royal-hall", "mount-meru", "shrine", "throne", "feast-hall",
    "svarga-flat", "cosmic-void", "asgard-flat",
    "olympus-flat", "underworld-flat",
    "zodiac-diagram", "eclipse-diagram", "nebula", "ocean-depths", "top-down-ocean", "top-down-ground",
}
INDOOR = re.compile(r"\b(?:halls?|marble|stone floor|threshold)\b", re.I)
OUTDOOR = re.compile(r"\b(?:open air|snowy path|outdoors|lands? on|takes? flight|flies|flew|lifts? above|sweeps? over)\b", re.I)
NIGHT_AMBIENCE = {"cedar-grove": "crickets", "reed-marsh": "crickets", "terraced-fields": "crickets", "garden": "crickets", "riverbank": "crickets", "forest": "crickets", "forest-dark": "crickets", "village": "crickets", "ashram": "crickets", "ancient-courtyard": "crickets"}
AMBIENCES.update({name: SOUNDS[name][0] for name in ("crowd", "rain")})
AMBIENCES["birds"] = tone(
    "0.19*sin(2*PI*(2700*t+5*sin(2*PI*2*t)))*exp(-16*mod(t,1.6))*sin(PI*mod(t,1.6)/1.6)^0.3", 8)
AMBIENCE_FADE = 1.5
AMBIENCE_EQ = "highpass=f=60,highshelf=f=6000:g=-4"
AMBIENCE_ASSET = {"fire": "crackle", "sea": "water", "stream": "water"}
CROWD = re.compile(r"\b(?:crowds?|spectators|assembled guests|armies clash)\b", re.I)
LOUDNESS_TARGET = "loudnorm=I=-14:TP=-1:LRA=7"
def setting(name, default):
    """A mix rule, overridable from the environment (SOUND_<NAME>) so it can be tuned without code changes."""
    try:
        return float(os.environ.get("SOUND_" + name, default))
    except ValueError:
        return default


DUCK_RAMP = .3
DUCK_GAIN = 10 ** (-setting("BED_UNDER_VOICE_DB", 10) / 20)  # extra dip of the bed while the narrator speaks
PAUSE_MIN = setting("PAUSE_MIN", .45)  # a gap between narrated words this long goes quiet
PAUSE_FLOOR = 10 ** (-setting("PAUSE_DB", 60) / 20)  # bed and ambience level inside such a gap (default: silent)
PAUSE_FADE_OUT = .12  # seconds to close after the last word, and to reopen before the next
PAUSE_FADE_IN = .2
OPEN_RAMP = .6  # the bed dips under the first word, and returns after the last
CLOSE_RAMP = 1.2
EFFECT_SPACING = setting("EFFECT_SPACING", 3.0)
BRIDGE = setting("AMBIENCE_BRIDGE", .8)  # seconds the next place's ambience leads the cut (0: off)  # seconds between sound effects on the episode clock
MINOR_EFFECTS = os.environ.get("SOUND_MINOR_EFFECTS", "0") == "1"
MINOR_SOUNDS = {"patter", "gasp", "crowd-gasp", "chew", "clink", "creak", "wheels", "hooves", "growl", "whoosh"}
SWELL_LEAD = 3.6
SWELL_TAIL = .65

# Seconds an action takes when the timeline gives none (mirrors the animator's defaults for the cued ones).
SHOOT_RELEASE = .72  # where a shot looses its arrow (the animator's timeline.ts SHOOT_RELEASE)
DEFAULT = {"shoot": 1.6, "eat": 2.0, "strike": 1.2, "fall-down": 0.55, "knock-back": 1.0, "throw": 0.7, "jump": 0.9, "scale": 0.8}
GRAPPLE_SECONDS = 3.2  # mirrors the animator's grapple.ts
GRAPPLE_REACH = 0.32
STRIKE_IMPACT = 0.58  # where a strike's swing lands (patterns.STRIKE_IMPACT)
EFFECT_SOUND = {"sparks": "crackle", "splash": "splash", "feathers": "wingbeats"}
TENSE_ACTIONS = {"grapple", "strike", "stagger", "fall-down", "knock-back", "run-to", "cower", "recoil"}
TENSE_EMOTIONS = {"angry", "fear", "shock"}
MAX_CUES = 3
BATTLE_CUES = 8
MAX_STEPS = 2
CUE_GAP = .3
CHIME_GAP = 12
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
    """Pick a few audible beats from the visible choreography."""
    if scene.get("card"):
        return []
    found = []
    # A soft whoosh on a whip cut and on a photo's punch-in only (plan 4: keep sounds sparse).
    if scene.get("transition_in") == "whip" and (scene.get("photo") or scene.get("clip") is not None or scene.get("page")):
        found.append((0.0, "whoosh"))
    photo = scene.get("photo") or {}
    if photo.get("move") == "punch-in":
        found.append((max(0.0, float(photo.get("peak", min(float(scene.get("duration", 0)) * 0.4, 1.5))) - 0.1), "whoosh"))
    actions = scene.get("cue_timeline", scene.get("timeline", []))
    narration = scene.get("narration", "")
    fighting = any(a.get("do") in COMBAT | {"knock-back"} for a in actions)
    battle = BATTLE_TEXT.search(narration) or sum(a.get("do") in COMBAT for a in actions) >= 2
    powerful = fighting or BIG_EVENT.search(narration) or any(a.get("do") in REVEALS for a in actions)
    gasped = False
    actors = {actor.get("id"): actor for actor in scene.get("actors", [])}
    props = {prop["id"]: prop for prop in scene.get("props", [])}
    small_stumble = SMALL_ANIMAL.search(narration) and STUMBLE.search(narration)
    steps = 0
    walker = None
    camera = sorted(scene.get("camera", []), key=lambda key: key.get("t", 0))
    hidden = {item.get("id") for item in (*actors.values(), *props.values()) if item.get("hidden")}
    holding = {name: actor.get("holding") for name, actor in actors.items()}
    for action in sorted(actions, key=lambda item: item.get("t", 0)):
        t, kind = float(action.get("t", 0)), action.get("do")
        length = float(action.get("duration") or DEFAULT.get(kind, 0.5))
        who, target = action.get("who", ""), action.get("target", "")
        held = holding.get(who) or ""
        equipment = f"{held} {props.get(held, {}).get('kind', '')} {target} {props.get(target, {}).get('kind', '')}"
        actor = actors.get(who, {})
        mover = f"{who} {actor.get('form')} {props.get(who, {}).get('kind', '')}"
        if kind == "hide":
            hidden.add(who)
        elif kind == "show":
            hidden.discard(who)
        if who in hidden:
            continue
        if SMALL_ANIMAL.search(mover) and (kind in {"stumble", "stagger", "fall", "fall-down", "knock-back"}
                                             or (small_stumble and kind == "move")):
            found.append((t + .5 * length, "patter"))
        elif kind == "ride":
            mount = f"{equipment} {action.get('on', '')} {actor.get('on', '')}"
            if WHEELED.search(mount):
                found.append((t, "wheels"))
            elif MOUNT.search(mount):
                found.append((t, "hooves"))
            elif BIRD.search(mount):
                found.append((t, "wingbeats"))
        elif kind in DIRECT_SOUND:
            found.extend((t, name) for name in DIRECT_SOUND[kind])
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
            if kind == "throw" and (fighting or WEAPON.search(equipment)):
                found.append((t + 0.3 * length, "whoosh"))
        elif kind == "pose" and action.get("pose") in ("fly", "glide"):
            found.append((t, "wingbeats"))
        elif kind == "ascend":
            found.append((t, "swell"))
        elif kind == "move" and (WHEELED.search(mover) or MOUNT.search(mover)):
            effect = "wheels" if WHEELED.search(mover) else "hooves"
            found.extend((t + beat, effect) for beat in range(0, int(length + 1), 2) if beat < length)
        elif kind in ("walk", "walk-to", "run-to") or (kind == "move" and action.get("stride") and not actor.get("on")):
            if walker not in (None, who) or actor.get("on"):
                continue
            named = any(re.search(rf"\b{re.escape(name)}\b", narration, re.I)
                        for name in (who, actor.get("name")) if name)
            described = named and WALKING.search(narration)
            gap = .36 if kind == "run-to" else .48
            walking_time = float(action.get("duration") or 1.4)
            step = "patter" if SMALL_ANIMAL.search(mover) else step_sound(scene)
            for k in range(1, int(walking_time / gap) + 1):
                hit = t + k * gap
                shot = next((key for key in reversed(camera) if key.get("t", 0) <= hit), {})
                frame = shot.get("frame") or ([shot["on"]] if shot.get("on") else [])
                if (shot.get("shot") in {"close", "insert"} or (frame and who not in frame)
                        or (kind == "move" and not (described or frame == [who]))):
                    continue
                if steps == MAX_STEPS:
                    break
                walker = who
                found.append((hit, step))
                steps += 1
        elif kind == "eat":
            found += [(t + min(0.3, length / 2), "chew"), (t + 1.6, "chew")][:1 + (length >= 1.9)]
            found.append((t, "clink"))
        elif kind == "emote" and action.get("emotion") in STRONG_REACTIONS and not gasped:
            gasped = True  # one gasp tells it; three is a sound effect
            found.append((t, "crowd-gasp" if len(scene.get("actors", [])) >= 3 else "gasp"))
        elif kind == "shoot":
            release = t + SHOOT_RELEASE * length
            found.append((release, "twang"))
            found.append((release + .28, "thud"))
        elif kind in ("strike", "hammer"):
            hit = t + STRIKE_IMPACT * length
            strike_sound = "thunder" if STORM.search(f"{who} {equipment}") else (
                "clang" if WEAPON.search(equipment) else "impact")
            if length >= 2 and not SMALL_ANIMAL.search(mover):
                found.append((hit - .35, "whoosh"))
            found.append((hit, "patter" if SMALL_ANIMAL.search(mover) else strike_sound))
        elif kind == "grapple":
            length = float(action.get("duration") or GRAPPLE_SECONDS)
            found.append((t + GRAPPLE_REACH * length, "splash"))
        elif kind == "knock-back":
            found += [(t, "impact"), (t + 0.7 * length, "thud")]
        elif kind in ("fall-down", "fall"):
            found.append((t + 0.9 * length, "thud"))
        elif kind == "jump" and powerful:
            found.append((t + 0.3 * length, "whoosh"))
        elif kind == "scale" and not SMALL_ANIMAL.search(mover) and float(action.get("scale", 1)) > 1.2:
            found.append((t, "rumble"))
        elif kind == "effect" or kind in POWER_EFFECTS:
            effect = action.get("kind") if kind == "effect" else kind
            if effect in POWER_EFFECTS and powerful and not small_stumble:
                found.append((t, POWER_EFFECTS[effect]))
            elif effect in EFFECT_SOUND:
                found.append((t, EFFECT_SOUND[effect]))
    if (FLIGHT.search(narration) and not any(name == "wingbeats" for _, name in found)
            and not any(a.get("kind") == "feathers" for a in actions)):
        flight = next((a for a in actions if a.get("do") == "move"
                       and BIRD.search(a.get("who") or "")), None)
        if flight:
            found.append((float(flight.get("t", 0)), "wingbeats"))
    if small_stumble and not any(name == "patter" for _, name in found):
        found.append((float((scene.get("key") or {}).get("t", 0)), "patter"))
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
        if (pattern.search(narration) and not any(effect == name for _, effect in found)
                and not (small_stumble and name == "bell")):
            match = pattern.search(transcript)
            if match:
                when = next(start for end, start in word_ends if end >= match.end())
            else:
                when = (scene.get("key") or {}).get("t", 0)
            found.append((when, name))
    duration = float(scene.get("duration", 0)) or float("inf")
    insert = scene.get("insert") or {}
    insert_start = insert.get("start", 0)
    insert_end = insert_start + insert.get("duration", 0)
    # Prioritize physical beats over incidental reactions and footsteps.
    def priority(item):
        name = item[1]
        return 2 if name.startswith("step-") else 1 if name in {"gasp", "crowd-gasp", "clink", "chew"} else 0

    out = []
    for t, name in sorted(found, key=lambda item: (priority(item), item[0])):
        t = round(t, 3)
        if (0 <= t < duration and not insert_start <= t < insert_end
                and not any(abs(t - other) < CUE_GAP - 1e-9 or name == existing == "chime"
                            for other, existing in out)):
            out.append((t, name))
            if len(out) == (BATTLE_CUES if battle else MAX_CUES):
                break
    return sorted(out)


def cue_sequence(scenes, lengths, documentary=False):
    """Space onsets across cuts and rate-limit chimes on the episode clock. A documentary follows its own rules
    (doc_sequence): sounds for what is on screen and the moments the topic chose, few and well spaced."""
    if documentary:
        return doc_sequence(scenes, lengths)[0]
    clock, last, chime = 0.0, -math.inf, -math.inf
    result = []
    for scene, length in zip(scenes, lengths):
        selected = []
        found = cues(scene)
        # A fight is allowed to be busy; everywhere else only the big on-screen events are heard, well spaced.
        busy = len(found) > MAX_CUES
        for t, name in found:
            now = clock + t
            spacing = CUE_GAP if busy else max(CUE_GAP, EFFECT_SPACING)
            if (t >= length or now - last < spacing - 1e-9 or (name == "chime" and now - chime < CHIME_GAP)
                    or (name.startswith("step-") or name in MINOR_SOUNDS) and not MINOR_EFFECTS and not busy):
                continue
            selected.append((t, name))
            last = now
            if name == "chime":
                chime = now
        result.append(selected)
        clock += length
    return result


def step_sound(scene):
    setting = scene.get("setting") or {}
    if (INDOOR.search(scene.get("narration", "")) or INDOOR.search((scene.get("sequence") or {}).get("purpose", ""))
            or setting.get("id") == "kailash" and setting.get("weather") == "calm"
            and not OUTDOOR.search(scene.get("narration", ""))):
        return "step-stone"
    terrain = (setting.get("recipe") or {}).get("terrain")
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
        library[name] = (paths, gain * (.24 if name.startswith("step-") else .55 if name == "chime" else 1))
    for name in RECORDED_ACCENTS:
        real = recordings(SOUND_DIR, name)
        if real and name not in library:
            paths = []
            for i, file in enumerate(real):
                path = folder / f"sfx-{name}-{i}.wav"
                if not path.exists():
                    _convert(ffmpeg, ["-i", str(file), "-af", "areverse,silenceremove=1:0:-50dB,areverse"], path)
                paths.append(path)
            library[name] = (paths, 1.0)
    # Accents are heard from a distance: the same sounds, quieter, with the top rolled off by the gain alone.
    for name, (paths, gain) in list(library.items()):
        library[f"accent:{name}"] = (paths, gain * ACCENT_GAIN)
    return library


# --- Environment accents ---------------------------------------------------------------------------------------
#
# The mix closes the bed in the pauses between lines (as the reference channel does). A pause is also where a place
# can speak for itself: one distant sound, alone in the silence (a temple bell, thunder rolling in, a war horn, a
# log settling in the fire), placed at the start of a longer pause. At most one per scene and well spaced, so they
# stay events rather than wallpaper. SOUND_ACCENTS=0 turns them off.

ACCENTS_ON = os.environ.get("SOUND_ACCENTS", "1") != "0"
ACCENT_GAP = setting("ACCENT_GAP", 1.0)  # shortest pause that gets an accent, in seconds
ACCENT_SPACING = setting("ACCENT_SPACING", 8.0)  # seconds between accents on the episode clock
ACCENT_CLEAR = 1.5  # seconds kept clear of any other cue
ACCENT_GAIN = setting("ACCENT_GAIN", .55)
# Accents that are only played from a recording in SOUND_DIR (there is no formula good enough): drop in e.g.
# eagle.ogg or wave-1.ogg ... wave-3.ogg and they are used with no code change.
RECORDED_ACCENTS = ("wave", "eagle", "owl", "wolf-howl", "seagull", "temple-bell", "war-drums", "distant-thunder",
                    "raven", "horse", "camel", "market", "chant")
SACRED_PLACES = {"hindu-temple", "shrine", "ashram", "kailash", "mount-meru", "svarga-flat", "ghat-festival", "stepwell",
                 "cliff-monastery"}
BATTLE_PLACES = {"battlefield", "chariot-battlefield", "asura-camp", "castle-ward", "fortification"}
HALL_PLACES = {"norse-hall", "giant-hall", "feast-hall", "smoke-hole-lodge", "mountain-forge"}
COSMIC_PLACES = {"cosmic-void", "nebula", "space", "zodiac-diagram", "eclipse-diagram", "sky-clouds"}
DARK_PLACES = {"underworld", "underworld-flat", "cave", "volcanic-basin", "lanka"}
SEA_SOUND = re.compile(r"\b(?:waves?|tides?|surf|shore)\b", re.I)
HIGH_PLACES = {"mountains", "mountain-summit", "rocky-mountain", "snowy-mountain-path", "sky", "cliff-over-sea", "kailash"}
ACCENT_TEXT = [
    (re.compile(r"\b(?:storms?|thunder\w*|lightning)\b", re.I), ("distant-thunder", "thunder")),
    (re.compile(r"\b(?:wolf|wolves|howl\w*)\b", re.I), ("wolf-howl",)),
    (re.compile(r"\b(?:ravens?|crows?)\b", re.I), ("raven",)),
    (re.compile(r"\b(?:temple|prayers?|worship\w*|offerings?)\b", re.I), ("temple-bell", "bell")),
    (re.compile(r"\b(?:war|armies|army|battle)\b", re.I), ("war-drums", "horn")),
]
# Sounds that belong to myths and legends only (docs/plan-purulia-version-4.md part 5.1): a documentary about the
# real world never plays them, and never picks an accent from a single word of the script ("army" brought a war horn
# into the Purulia video).
MYTH_ACCENTS = {"horn", "war-drums", "conch"}


def accent_options(scene, ambience_names=(), tradition="", documentary=False):
    """Distant sounds that belong to this place, best first. Names may need a recording (RECORDED_ACCENTS). A
    documentary takes no sound from the script's words and none of MYTH_ACCENTS."""
    if scene.get("card") or scene.get("graphic") or scene.get("replay"):
        return []
    place = scene.get("setting") or {}
    where = place.get("room") or place.get("id", "")
    narration = scene.get("narration", "")
    indian = str(tradition).lower() in ("indian", "hindu")
    found = []
    for pattern, names in ACCENT_TEXT:
        if pattern.search(narration) and not documentary:
            found += names
    if place.get("weather") in ("rain", "storm"):
        found += ["distant-thunder", "thunder"]
    if where in SACRED_PLACES:
        found += ["temple-bell", "bell", "chant"] + (["conch"] if indian else [])
    if where in BATTLE_PLACES:
        found += ["war-drums"] + (["conch"] if indian else ["horn"])
    if where in HALL_PLACES or "fire" in ambience_names:
        found += ["crackle"]
    if where in COSMIC_PLACES:
        found += ["shimmer"]
    if where in DARK_PLACES:
        found += ["rumble"]
    if "sea" in ambience_names or SEA_SOUND.search(narration):
        found += ["wave", "seagull"]
    if where in HIGH_PLACES or "wind" in ambience_names:
        found += ["eagle"]
    if place.get("time") == "night" and ("crickets" in ambience_names or "birds" in ambience_names):
        found += ["owl"]
    if documentary:
        found = [name for name in found if name not in MYTH_ACCENTS]
    return list(dict.fromkeys(found))


def accents(scenes, starts, lengths, speech, cue_lists, ambiences, tradition, library, documentary=False):
    """Accent cues per scene, as (scene-local seconds, "accent:<sound>"), in the pauses of `speech` (episode clock).
    A documentary's accents follow accent_options(documentary=True)."""
    out = [[] for _ in scenes]
    if not ACCENTS_ON or not library:
        return out
    gaps = [(a, b) for a, b in pause_gaps(speech) if b - a >= ACCENT_GAP]
    if speech and speech[0][0] >= ACCENT_GAP + .4:
        gaps.insert(0, (0.0, speech[0][0]))  # a silent opening: the place is the first thing heard
    last = -math.inf
    used = {}
    for i, scene in enumerate(scenes):
        options = [name for name in accent_options(scene, ambiences[i], tradition, documentary) if name in library]
        if not options:
            continue
        start, length = starts[i], lengths[i]
        for a, b in gaps:
            t = (a + .1 if a > 0 else .25) - start
            if not (0 <= t < length - .4) or a + .1 - last < ACCENT_SPACING:
                continue
            if any(abs(t - other) < ACCENT_CLEAR for other, _ in cue_lists[i]):
                continue
            # Rotate through the place's sounds so a long stay does not repeat one bell.
            name = min(options, key=lambda option: (used.get(option, 0), options.index(option)))
            used[name] = used.get(name, 0) + 1
            out[i].append((round(t, 3), f"accent:{name}"))
            last = start + t
            break
    return out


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
    # The investigative beds (docs/plan-background-sound.md part 1). Recordings in MUSIC_DIR/<mood>/ replace these.
    "tense-pulse": ((1, 1.2, 1.414), 0.5, 0.011, True),
    "quiet-mystery": ((1, 1.189, 1.414), 2.6, 0.010, True),
    "slow-build": ((1, 1.2, 1.5, 2), 1.4, 0.012, True),
    "sad-sparse": ((1, 1.2, 1.5), 3.2, 0.010, False),
}
# A synthesized mood that rises: from 35% to its full level over this many seconds of the piece.
MOOD_RISE = {"slow-build": 45.0}
# What a documentary plays when its topic chooses no `score`: a tense pulse under the cold open, quiet mystery under
# the question, the chapters taking quiet mystery and a slow build in turn, and the calm ending (slow_ending).
DOC_ROLE_SCORE = {"cold_open": "tense-pulse", "question": "quiet-mystery", "legacy": "calm", "end": "calm"}
DOC_CHAPTER_SCORES = ("quiet-mystery", "slow-build")
VOICE_REFERENCE = -18
MUSIC_BELOW_VOICE = 16
# Recorded ambience sits this far under the narrator. Pauses still close it (PAUSE_DB), so the place is heard under
# the voice and at changes of place, never as hiss in the silences.
AMBIENCE_BELOW_VOICE = setting("AMBIENCE_BELOW_VOICE", 27)
FALLBACK_AMBIENCE_BELOW_VOICE = 44
RACE = re.compile(r"\b(?:rac(?:e|es|ing)|contest|compet(?:e|es|ition)|chase|circles? the world first)\b", re.I)
FLIGHT = re.compile(
    r"\b(?:fly|flies|flew|flying|flight|takes? wing|wings? (?:beat|beats|lift)|beats? (?:its|his|her) wings|"
    r"sweeps? over|soar\w*|racing the sun|climbs onto .{0,45}peacock)\b", re.I)
DIVINE_OBJECT = re.compile(
    r"\b(?:divine (?:gift|fruit|object|weapon)|(?:golden|sacred|magic(?:al)?) (?:mango|fruit)|"
    r"gains? (?:divine )?wisdom|circl\w* (?:his|her|their|them|the) (?:seated )?parents)\b", re.I)
REFLECTION = re.compile(
    r"\b(?:reflect\w*|bows? to (?:his|her|their) (?:seated )?parents|pauses?, breathes? slowly|"
    r"hall (?:falls quiet|is quieter)|the lesson|at peace)\b", re.I)
SAD_TEXT = re.compile(r"\b(?:grief|griev\w*|mourn\w*|heartbroken|sorrow|shoulders sinking)\b", re.I)
MYSTERY_TEXT = re.compile(r"\b(?:myster\w*|riddle|ominous|unseen presence)\b", re.I)
TRIUMPH_TEXT = re.compile(r"\b(?:victor(?:y|ious)|triumph\w*|celebrat\w*)\b", re.I)
FEAR_TEXT = re.compile(r"\b(?:terrif\w*|afraid|dread|panic|danger|desperate)\b", re.I)


def mood(scene):
    """Choose the score mood for the strongest story beat in the scene."""
    pattern = (scene.get("key") or {}).get("pattern")
    card = scene.get("card") or {}
    if card:
        return "wonder" if card.get("calm") or scene.get("id") == "end" else "triumph"
    timeline = scene.get("cue_timeline", scene.get("timeline", []))
    actions = {a.get("do") for a in timeline}
    narration = scene.get("narration") or ""
    place = scene.get("setting") or {}
    setting = place.get("id", "")
    sequence = scene.get("sequence") or {}
    context = " ".join(str(sequence.get(key) or "") for key in ("purpose", "headline"))
    if (pattern in COMBAT or actions & COMBAT or setting in ("battlefield", "chariot-battlefield")
            or BATTLE_TEXT.search(narration)):
        return "epic"
    sacred = {p.get("id") for p in scene.get("props", []) if p.get("aura") or p.get("divine")}
    held = {a.get("id"): a.get("holding") for a in scene.get("actors", [])}
    if (pattern in WONDER_PATTERNS or actions & WONDER_ACTIONS
            or setting in ("cosmic", "cosmos", "space") or WONDER_TEXT.search(narration)
            or REFLECTION.search(narration)
            or any(a.get("do") == "give" and (a.get("target") or a.get("prop") or held.get(a.get("who")))
                   in sacred for a in timeline)):
        return "wonder"
    if (actions & {"fly", "flight", "ride"} or FLIGHT.search(narration)
            or any(a.get("pose") in ("fly", "glide") or a.get("kind") == "feathers" for a in timeline)):
        return "epic"
    if RACE.search(narration):
        return "tense"
    if DIVINE_OBJECT.search(narration) or re.search(r"\b(?:mango|fruit)\b.{0,65}\bglowing gold\b", narration, re.I):
        return "wonder"
    if pattern in ("triumph", "embrace") or TRIUMPH_TEXT.search(narration):
        return "triumph"
    emotions = {a.get("emotion") for a in timeline if a.get("do") == "emote"}
    emotions.update(a.get("emotion") for a in scene.get("actors", []))
    if SAD_TEXT.search(narration) or ("sad" in emotions and not emotions & {"happy", "laughing"}):
        return "sad"
    if scene.get("id") == "hook" or tense(scene) or FEAR_TEXT.search(narration):
        return "tense"
    if setting in ("underworld", "cave") or MYSTERY_TEXT.search(narration) or (
            place.get("time") == "night" and "curious" in emotions):
        return "mystery"
    if FLIGHT.search(context) or BATTLE_TEXT.search(context):
        return "epic"
    if WONDER_TEXT.search(context) or DIVINE_OBJECT.search(context) or REFLECTION.search(context):
        return "wonder"
    if RACE.search(context):
        return "tense"
    if MYSTERY_TEXT.search(context):
        return "mystery"
    return "calm"


def hold_key(scene):
    """What a scene's mood is held with: its sequence, or the line it was cut from (sentence shots, shotlist.py)."""
    sequence = scene.get("sequence") or {}
    return sequence.get("group") or sequence.get("id")


def moods(scenes):
    """Hold the score through each sequence and let chapter cards introduce the next cue."""
    raw = [mood(scene) for scene in scenes]
    out = list(raw)
    turns = headline_turns(scenes)
    # A cut from an airborne journey to an interior viewpoint is a story turn even if the
    # saved scene still carries the journey's sequence ID and purpose.
    interiors = {i for i in range(1, len(scenes))
                 if INDOOR.search(scenes[i].get("narration", ""))
                 and FLIGHT.search(scenes[i - 1].get("narration", ""))}
    turns.update(interiors)
    start = 0
    while start < len(scenes):
        scene = scenes[start]
        sequence = hold_key(scene)
        end = start + 1
        while (sequence and end < len(scenes) and end not in turns and not scenes[end].get("card")
               and hold_key(scenes[end]) == sequence):
            end += 1
        choices = ([mood(dict(shot, sequence=None)) for shot in scenes[start:end]]
                   if start in interiors else raw[start:end])
        reflective_end = end == len(scenes) and any(
            REFLECTION.search(s.get("narration", "")) for s in scenes[start:end])
        if reflective_end:
            selected = "wonder"
        else:
            selected = next((name for name in ("epic", "wonder", "triumph", "tense", "sad", "mystery")
                             if name in choices), "calm")
        if (not sequence and start and end < len(scenes) and not scene.get("card")
                and selected in {"sad", "tense", "mystery"} and raw[end] != selected
                and scene.get("id") != "hook"):
            selected = out[start - 1]
        out[start:end] = [selected] * (end - start)
        start = end
    for i in range(len(scenes) - 2, -1, -1):
        if (scenes[i].get("card") or {}).get("chapter"):
            out[i] = out[i + 1]
    return out


# A topic beat's `music` (compile_topic.py), as gain on the bed from that scene on: low is 6 dB down, swell 4 dB up.
MUSIC_LEVELS = {"bed": 1.0, "low": 10 ** (-6 / 20), "silent": 0.0, "swell": 10 ** (4 / 20)}
LEVEL_RAMP = 0.8  # seconds the bed takes to reach a new level


def music_levels(scenes):
    """The bed's gain for each scene: a scene's `music` holds until a later scene changes it. Cards keep the level
    before them, except the end card, which comes back to the full bed under the mark. A soundbite is silent."""
    levels, level = [], 1.0
    for scene in scenes:
        if (scene.get("clip") or {}).get("soundbite"):
            levels.append(0.0)  # the bed ducks out under a soundbite's own voice, then comes back to its level
            continue
        if scene.get("music") in MUSIC_LEVELS:
            level = MUSIC_LEVELS[scene["music"]]
        elif scene.get("id") == "end" and scene.get("card"):
            level = 1.0
        levels.append(level)
    return levels


def slow_ending(scenes, moods_, roles):
    """A topic's present-day ending (its legacy chapter) and the end card after it share one calm cue, slower and
    quieter than the chapters before it, so every video of a series ends the same way."""
    if not roles:
        return moods_
    out = list(moods_)
    ending = [i for i, scene in enumerate(scenes) if roles.get(scene.get("id")) in ("legacy", "end")]
    if any(roles.get(scenes[i].get("id")) == "legacy" for i in ending):
        for i in ending:
            out[i] = "calm"
    return out


def score_moods(scenes, roles=None, documentary=False):
    """The score's mood for every scene. A documentary changes mood only at a chapter or a turn the topic marks: each
    role and chapter has a default (DOC_ROLE_SCORE, DOC_CHAPTER_SCORES), and a beat's `score` (a chapter's `score`
    lands on its first beat) holds until the next `score` or the next chapter. Other episodes keep the mood chosen
    from what is on screen (moods, slow_ending), with any written `score` laid over it the same way. A chapter card
    takes the mood of the chapter it opens."""
    roles = roles or {}
    written = any(scene.get("score") in MOODS for scene in scenes)
    if not documentary:
        base = slow_ending(scenes, moods(scenes), roles)
        if not written:
            return base
    else:
        base, chapter, current = [], 0, DOC_ROLE_SCORE["cold_open"]
        for scene in scenes:
            role = roles.get(scene.get("id"))
            if (scene.get("card") or {}).get("chapter") and role == "chapter":
                chapter += 1
            if role == "chapter":
                current = DOC_CHAPTER_SCORES[(max(chapter, 1) - 1) % len(DOC_CHAPTER_SCORES)]
            elif role in DOC_ROLE_SCORE:
                current = DOC_ROLE_SCORE[role]
            base.append(current)
    out, chosen, previous_role = [], None, None
    for scene, mood_ in zip(scenes, base):
        role = roles.get(scene.get("id"))
        if (scene.get("card") or {}).get("chapter") or (role and previous_role and role != previous_role):
            chosen = None
        if role:
            previous_role = role
        if scene.get("score") in MOODS:
            chosen = scene["score"]
        out.append(chosen or mood_)
    for i in range(len(scenes) - 2, -1, -1):
        if (scenes[i].get("card") or {}).get("chapter"):
            out[i] = out[i + 1]
    return [recorded_mood(name) for name in out] if documentary else out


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


def ambience(scene, indoors=False):
    """Select recordings for the current place and visible activity."""
    if scene.get("card"):
        return ()
    place = scene.get("setting") or {}
    where = place.get("room") or place.get("id", "")
    recipe = place.get("recipe") or {}
    features = recipe.get("features") or []
    narration = scene.get("narration", "")
    props = " ".join(p.get("kind", "") for p in scene.get("props", []) if not p.get("hidden"))
    context = f"{where} {props} {narration}"
    indoors = indoors or bool(INDOOR.search(where) or INDOOR.search(narration))
    weather = place.get("weather")
    if recipe.get("fire") in ("hearth", "pit") or re.search(r"\b(?:hearth|brazier|bonfire|campfire|forge)\b", context):
        return ("fire",)
    if CROWD.search(narration):
        return ("crowd",)
    if indoors:
        return ()
    if (weather in ("rain", "storm") or re.search(r"\b(?:pouring rain|downpour|rain (?:falls?|pours?))\b", narration, re.I)
            or any(a.get("kind") == "rain" for a in scene.get("timeline", []))):
        return ("rain",)
    if weather in ("wind", "snow") or recipe.get("terrain") == "snow":
        return ("wind",)
    if place.get("time") == "night" and where in NIGHT_AMBIENCE:
        return (NIGHT_AMBIENCE[where],)
    if "sea" in features:
        return ("sea",)
    if "river" in features:
        return ("stream",)
    known = AMBIENCE_FOR.get(where) if where not in QUIET_PLACES else None
    return (known,) if known else ()


def ambience_sequence(scenes):
    loops = []
    indoors = False
    previous_place = None
    for scene in scenes:
        place = scene.get("setting") or {}
        location = place.get("id"), place.get("room")
        narration = scene.get("narration", "")
        if location != previous_place or OUTDOOR.search(narration):
            indoors = False
        if INDOOR.search(narration) or (not OUTDOOR.search(narration)
                and INDOOR.search((scene.get("sequence") or {}).get("purpose", ""))):
            indoors = True
        loops.append(ambience(scene, indoors))
        if not scene.get("card"):
            previous_place = location
        else:
            indoors = False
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
        hit = next((t for t, name in cues(scene) if name in {"impact", "clang", "thunder"}), None)
        if hit is not None:
            beats[hit] = False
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


def nearby_speech(windows, start, length):
    """Episode speech windows as scene-local times: those touching the scene plus one on either side, so a pause
    that straddles a cut is still seen whole."""
    inside = [i for i, (a, b) in enumerate(windows) if a - DUCK_RAMP < start + length and b + DUCK_RAMP > start]
    if not inside:  # a scene nobody speaks in: the nearest lines before and after it
        before = sum(b <= start for _, b in windows)
        inside = [before - 1, before] if 0 < before < len(windows) else [min(before, len(windows) - 1)] if windows else []
        inside = [i for i in inside if 0 <= i < len(windows)]
        if not inside:
            return []
        return [(a - start, b - start) for a, b in (windows[i] for i in inside)]
    low, high = max(0, inside[0] - 1), min(len(windows), inside[-1] + 2)
    return [(a - start, b - start) for a, b in windows[low:high]]


def pause_gaps(speech):
    """Gaps between narrated words long enough to be real pauses."""
    return [(a_end, b_start) for (_, a_end), (b_start, _) in zip(speech, speech[1:])
            if b_start - a_end >= PAUSE_MIN]


def pause_gate(speech):
    """1 inside a pause between lines (closed after a short fade), 0 while someone is speaking."""
    return gate_of(pause_gaps(speech))


def gate_of(gaps):
    """1 inside any of these pauses (closed after a short fade), else 0."""
    gates = [f"min({ramp(a + .04, PAUSE_FADE_OUT)},1-{ramp(b - PAUSE_FADE_IN - .04, PAUSE_FADE_IN)})"
             for a, b in gaps]
    if not gates:
        return "0"
    gate = gates[0]
    for other in gates[1:]:
        gate = f"max({gate},{other})"
    return gate


PAUSE_LIFT = 10 ** (setting("PAUSE_LIFT_DB", 8) / 20)  # how far the music rises in a documentary's long pause
LONG_PAUSE = .9  # seconds between words that count as one


def bed_level(speech, span=None, through=False):
    """Bed gain against its full level: full where nobody speaks (opening and outro), under the voice while the
    narrator speaks, and silent in the pauses between lines. `span` is when narration starts and ends overall. `through` (documentaries)
    keeps the music playing through the pauses, and lifts it in a long one: cut to silence, every gap between two
    sentences sounds like a drop-out (owner, 2026-12-15: "after every sentence there was a break")."""
    if not speech:
        return "1"
    first, last = span or (speech[0][0], speech[-1][1])
    narrating = f"min({ramp(first - OPEN_RAMP, OPEN_RAMP)},1-{ramp(last + .3, CLOSE_RAMP)})"
    level = f"(1-{1 - DUCK_GAIN:.6f}*{narrating})"
    if through:
        lifts = [f"min({ramp(a, .3)},1-{ramp(b - .3, .3)})" for a, b in pause_gaps(speech) if b - a >= LONG_PAUSE]
        if lifts:
            level += f"*(1+{PAUSE_LIFT - 1:.6f}*({'+'.join(lifts)}))"
    elif pause_gaps(speech):
        level += f"*(1-{1 - PAUSE_FLOOR:.6f}*{pause_gate(speech)})"
    return level


def ducking(speech):
    """Kept for callers that only want the dip under speech."""
    return bed_level(speech)


def score_dynamics(beats):
    swells, drops = [], []
    for hit, is_reveal in beats:
        peak = hit - .75 if is_reveal else hit
        swells.append(f"min({ramp(hit - SWELL_LEAD, peak - hit + SWELL_LEAD)},1-{ramp(peak, .22 if is_reveal else SWELL_TAIL)})")
        if is_reveal:
            drops.append(f"min({ramp(hit - .75, .22)},1-{ramp(hit, .25)})")
    gain = f"1+.6*clip({'+'.join(swells)},0,1)" if swells else "1"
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


@lru_cache(maxsize=128)
def integrated_level(ffmpeg, path, filters=None):
    chain = f"{filters},ebur128" if filters else "ebur128"
    result = subprocess.run([ffmpeg, "-hide_banner", "-nostats", "-i", str(path), "-af", chain,
                             "-f", "null", "-"], check=True, capture_output=True, text=True)
    summary = result.stderr.rsplit("Summary:", 1)[-1]
    match = re.search(r"I:\s+(-?[\d.]+) LUFS", summary)
    level = float(match[1]) if match else -70
    return level if level > -70 else None


def level_gain(level, target, max_boost=12):
    return 0 if level is None else 10 ** (min(max_boost, target - level) / 20)


def ambience_recording(name):
    return (recording(SOUND_DIR, f"amb-{name}")
            or recording(SOUND_DIR, AMBIENCE_ASSET.get(name, name)))


def ambience_loop(ffmpeg, folder, ambience_name, voice_level=VOICE_REFERENCE):
    """Prepare and measure a recorded loop, or a quieter synthesized substitute."""
    path = folder / f"amb-bed-{ambience_name}.wav"
    real = ambience_recording(ambience_name)
    if not path.exists():
        source = path.with_suffix(".source.wav")
        try:
            if real:
                _convert(ffmpeg, ["-i", str(real), "-af", AMBIENCE_EQ], source)
            else:
                _convert(ffmpeg, ["-f", "lavfi", "-i", AMBIENCES[ambience_name], "-af", AMBIENCE_EQ], source)
            bundled_bed = real and real.parent == ASSETS / "sounds" and not real.stem.startswith("amb-")
            crossfade_loop(ffmpeg, source, path, 1.5 if bundled_bed else 0)
        finally:
            source.unlink(missing_ok=True)
    below_voice = AMBIENCE_BELOW_VOICE if real else FALLBACK_AMBIENCE_BELOW_VOICE
    gain = level_gain(integrated_level(ffmpeg, path), voice_level - below_voice)
    return path, gain


def loop_segment(path, start, length):
    """Read a sample-aligned slice across loop seams with a fresh local clock."""
    with wave.open(str(path)) as audio:
        samples = audio.getnframes()
        rate = audio.getframerate()
    first = round(start * rate) % samples
    end = first + round(length * rate)
    return (f"aloop=loop=-1:size={samples},atrim=start_sample={first}:end_sample={end},"
            "asetpts=N/SR/TB")


def wave_length(path):
    with wave.open(str(path)) as audio:
        return audio.getnframes() / audio.getframerate()


def bed(ffmpeg, folder, index, count, start, length, scene, name=None, offset=None, *,
        speech=(), beats=(), surroundings=None, fade_in=AMBIENCE_FADE, fade_out=AMBIENCE_FADE, track=None,
        voice_level=VOICE_REFERENCE, music_end=False, piece_duration=None, span=None, bed_levels=(1.0, 1.0),
        extra=0.0, through=False):
    """Render a scene's score and ambience against the episode clock. `bed_levels` is the bed's gain (music_levels) at the
    end of the scene before and in this one; a change ramps in over LEVEL_RAMP seconds. `extra` seconds run on past
    the scene's end, so the mix can crossfade this scene's bed into the next one's (JOIN) instead of butting them."""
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
        inputs = ["-i", str(loop)]
        segment = loop_segment(loop, offset, length + extra)
        # Match the excerpt being played. Some full recordings build from a quiet opening.
        excerpt = f"atrim=duration={piece_duration:.6f}" if piece_duration else None
        gain = level_gain(integrated_level(ffmpeg, loop, excerpt), voice_level - MUSIC_BELOW_VOICE)
    else:
        chord, period, level, drone = MOODS[name]
        root = 146.83
        clock = f"(t+{offset:.6f})"
        notes = "+".join(f"sin(2*PI*{root * ratio:.4f}*{clock})*exp(-3*mod({clock}+{phase:.2f},{period}))"
                         for ratio, phase in zip(chord, (0, .8 * period / 1.6, .4 * period / 1.6, 1.2 * period / 1.6)))
        if drone:
            notes += f"+0.8*sin(2*PI*{root / 2:.4f}*{clock})*(0.6+0.4*sin(2*PI*0.7*{clock}))"
        if name in MOOD_RISE:
            notes = f"({notes})*min(1,0.35+0.65*{clock}/{MOOD_RISE[name]:.3f})"
        inputs = ["-f", "lavfi", "-i", tone(notes, length + extra)]
        segment = f"atrim=duration={length + extra:.6f}"
        gain = level * 10 ** ((voice_level - VOICE_REFERENCE) / 20)
    before, now = bed_levels
    shift = f"({before:.6f}+{now - before:.6f}*{ramp(0, LEVEL_RAMP)})" if abs(now - before) > 1e-6 else f"{now:.6f}"
    envelope = f"{gain:.6f}*{shift}*({bed_level(speech, span, through)})*({score_dynamics(beats)})"
    graph = [f"[0:a]{segment},aresample=48000,volume='{envelope}':eval=frame"
             + (",afade=t=in:d=0.35" if new_piece else "")
             + (f",afade=t=out:st={max(0, length - .4):.6f}:d=0.4" if music_end or index == count - 1 else "")
             + "[music]"]
    labels = ["[music]"]
    previous, current, following = surroundings if surroundings is not None else ((), ambience(scene), ())
    # A sound bridge: the next place's ambience rises out of the silence just before the cut, so the ear arrives
    # first. That loop then carries on at full level from the cut, ungated by the pause it arrives in.
    bridge = min(BRIDGE, length / 2) if index + 1 < count else 0
    incoming = [loop for loop in following if loop not in current] if bridge else []
    bridged_in = index > 0 and BRIDGE > 0
    for i, loop in enumerate([*current, *incoming], 1):
        path, loop_gain = ambience_loop(ffmpeg, folder, loop, voice_level)
        inputs += ["-i", str(path)]
        label = f"[amb{i}]"
        if loop in incoming:
            graph.append(f"[{i}:a]{loop_segment(path, start, length + extra)},aresample=48000,"
                         f"volume='{loop_gain:.8f}*{ramp(length - bridge, bridge)}':eval=frame{label}")
            labels.append(label)
            continue
        arrived = loop not in previous
        # The opening place is there from the first frame: a quick fade, not a slow one, so it hooks the ear at once.
        head = "1" if loop in previous or bridged_in else ramp(0, .3 if index == 0 else fade_in)
        tail = "1" if loop in following else f"(1-{ramp(length - fade_out, fade_out)})"
        gaps = pause_gaps(speech)
        if arrived and bridged_in:
            gaps = [(a, b) for a, b in gaps if not a <= 0 <= b]  # the pause the place arrived in stays open
        quiet = f"*(1-{1 - PAUSE_FLOOR:.6f}*{gate_of(gaps)})" if gaps else ""
        graph.append(f"[{i}:a]{loop_segment(path, start, length + extra)},aresample=48000,"
                     f"volume='{loop_gain:.8f}*{head}*{tail}{quiet}':eval=frame{label}")
        labels.append(label)
    graph.append(f"{''.join(labels)}amix=inputs={len(labels)}:normalize=0[out]")
    path = folder / f"bed-{index}.wav"
    subprocess.run([ffmpeg, "-v", "error", "-y", *inputs, "-filter_complex", ";".join(graph), "-map", "[out]",
                    "-t", f"{length + extra:.6f}", "-ar", "48000", "-ac", "1", "-c:a", "pcm_f32le", str(path)], check=True)
    return path, name


# --- One mix over the whole episode -----------------------------------------------------------------------------
#
# Sounds are laid on one timeline and mixed once (remotion_render.mix_episode_audio), never mixed per shot and glued:
# a glued join turns any difference between two shots' audio into a step, heard as a click on the picture cut.

RATE = 48000
EDGE_FADE = 0.005  # every placed sound fades in and out over at least this long, so none starts or stops on a step
JOIN = 0.01  # seconds one scene's bed overlaps the next one's, crossfaded


class Placed(NamedTuple):
    """One sound on the episode timeline: `path` from `start` to `end` seconds of the file (None: its end), starting
    at `at` seconds, at `gain`, faded in and out over `fade` seconds (0: no fade)."""
    path: Path
    at: float
    start: float = 0.0
    end: Optional[float] = None
    gain: float = 1.0
    fade: float = EDGE_FADE


def audio_length(ffmpeg, path):
    """Seconds of audio in a file: from the WAV header when it has one, else from ffmpeg decoding it."""
    try:
        return wave_length(path)
    except (OSError, EOFError, wave.Error):
        pass
    done = subprocess.run([ffmpeg, "-hide_banner", "-i", str(path), "-f", "null", "-"], capture_output=True, text=True)
    found = re.findall(r"time=(\d+):(\d+):([\d.]+)", done.stderr)
    if not found:
        raise ValueError(f"Cannot read the length of {path}")
    h, m, sec = found[-1]
    return int(h) * 3600 + int(m) * 60 + float(sec)


def place(ffmpeg, items, total, out, channels=1):
    """Write one track of `total` seconds at 48 kHz with every Placed item laid at its time, in one FFmpeg pass.
    Items are summed (overlaps add), so two items with complementary fades over the same span crossfade."""
    inputs, parts = [], []
    for item in items:
        length = None
        if item.fade > 0 or item.end is not None:
            length = (item.end if item.end is not None else audio_length(ffmpeg, item.path)) - item.start
            if length <= 0:
                continue
        index = len(parts)
        inputs += ["-i", str(item.path)]
        chain = []
        if item.start > 0 or item.end is not None:
            chain.append(f"atrim=start={item.start:.6f}" + (f":end={item.end:.6f}" if item.end is not None else "")
                         + ",asetpts=PTS-STARTPTS")
        chain.append(f"aresample={RATE},aformat=sample_fmts=fltp:channel_layouts=mono")
        if abs(item.gain - 1) > 1e-9:
            chain.append(f"volume={item.gain:.6f}")
        if item.fade > 0:
            fade = min(item.fade, length / 2)
            chain.append(f"afade=t=in:d={fade:.6f},afade=t=out:st={max(0.0, length - fade):.6f}:d={fade:.6f}")
        chain.append(f"adelay={max(0, round(item.at * RATE))}S:all=1")
        parts.append(f"[{index}:a]{','.join(chain)}[p{index}]")
    if not parts:
        subprocess.run([ffmpeg, "-v", "error", "-y", "-f", "lavfi", "-i", f"anullsrc=r={RATE}:cl=mono",
                        "-t", f"{total:.6f}", "-ac", str(channels), "-c:a", "pcm_f32le", str(out)], check=True)
        return out
    labels = "".join(f"[p{i}]" for i in range(len(parts)))
    mixing = (f"{labels}amix=inputs={len(parts)}:normalize=0:dropout_transition=0" if len(parts) > 1
              else f"{labels}anull")
    graph = ";".join(parts) + f";{mixing},apad[out]"
    subprocess.run([ffmpeg, "-v", "error", "-y", *inputs, "-filter_complex", graph, "-map", "[out]",
                    "-t", f"{total:.6f}", "-ar", str(RATE), "-ac", str(channels), "-c:a", "pcm_f32le", str(out)],
                   check=True)
    return out
