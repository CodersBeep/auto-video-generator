"""Acting from the narration: faces change on emotional words and mouths move when the line says someone speaks.

Runs at render time, once the voice has word timings, so every cue lands on the word as it is spoken. Works for
any story: the words are general ("laughs", "furious", "gasps", "explains"), and who reacts is the cast member the
sentence is about.
"""

import re

EMOTION_WORDS = {
    "laughing": r"laugh|chuckl|giggl|guffaw|cackl|mock",
    "angry": r"furious|fury|rage|raging|enrag|angr|anger|wrath|roar|snarl|seeth|outrag",
    "shock": r"shock|gasp|stun|astonish|aghast|horrif|horror|startl|disbelief|amaz|empty",
    "fear": r"fear|afraid|terrif|scared|trembl|panic|dread|cower",
    "smug": r"smirk|smug|sly|slyly|sneer|gloat|cunning|trick",
    "sad": r"weep|wept|grief|griev|mourn|sorrow|tears|sad|despair",
    "happy": r"joy|delight|rejoic|cheer|glad|happ|smil|grin|celebrat|relie",
    "determined": r"vow|swor|swear|resolv|determin",
}
SPEECH = r"says|said|ask|explain|repli|reply|answer|tell|tells|told|shout|whisper|propos|announc|declar|demand|" \
         r"warn|insist|beg|promis|refus|agree|boast|cries|cried|plead|command|threat"
PRONOUNS = {"he", "she", "they", "his", "her", "him", "their"}


def _token(word):
    return re.sub(r"[^\w]", "", str(word).casefold())


def _matches(rule, token):
    return bool(re.fullmatch(rf"(?:{rule})\w*", token))


def sentences(words, narration):
    """A sentence number for each timed word: from the narration's full stops when the counts agree, else one."""
    spoken = str(narration or "").split()
    if len(spoken) != len(words):
        return [0] * len(words)
    out, number = [], 0
    for word in spoken:
        out.append(number)
        if re.search(r"[.!?][\"')\]]*$", word):
            number += 1
    return out


def subject(index, words, numbers, actors, single):
    """The cast member a word is about: the nearest one named earlier in its sentence (a pronoun keeps the last one
    named), else the scene's only actor; None when unclear."""
    named = None
    for i in range(index - 1, -1, -1):
        if numbers[i] != numbers[index]:
            break
        token = _token(words[i][2])
        if token in actors:
            named = token
            break
    if named is None:
        for i in range(index - 1, -1, -1):  # "Thor ... . He gasps": a pronoun in a later sentence
            token = _token(words[i][2])
            if token in actors:
                named = token if any(_token(w[2]) in PRONOUNS for w in words[i + 1:index]) else None
                break
    return named or single


def cue(scene, words):
    """Adds timed emote actions and the scene's speaker from its narration's words. Returns what it added."""
    actors = [a["id"] for a in scene.get("actors", []) if not a.get("hidden")]
    if not words or not actors:
        return []
    single = actors[0] if len(actors) == 1 else None
    numbers = sentences(words, scene.get("narration"))
    timeline, added = scene.setdefault("timeline", []), []
    duration = float(scene.get("duration", 0)) or float("inf")
    staged_cues = set()
    for action in timeline:
        if action.get("do") != "emote" or not action.get("cue"):
            continue
        word, occurrence = action["cue"]
        matches = [index for index, (_, _, token) in enumerate(words) if _token(token) == word]
        if occurrence < len(matches):
            index = matches[occurrence]
            action["t"] = round(words[index][0], 2)
            staged_cues.add(index)
    for index, (start, end, word) in enumerate(words):
        token = _token(word)
        emotion = next((name for name, rule in EMOTION_WORDS.items() if _matches(rule, token)), None)
        if emotion and index not in staged_cues:
            who = subject(index, words, numbers, actors, single)
            already = any(a.get("do") == "emote" and a.get("who") == who and abs(a["t"] - start) < 0.6
                          for a in timeline)
            if who and not already and start < duration - 0.3:
                timeline.append({"t": round(start, 2), "do": "emote", "who": who, "emotion": emotion})
                added.append(f"{who} {emotion} on \"{word}\"")
        after_relative = index > 0 and _token(words[index - 1][2]) in ("who", "that", "which")
        if not scene.get("speaker") and _matches(SPEECH, token) and not after_relative:
            # "the giants who threaten": the speaker is whoever "who" stands for, not the last name before it.
            who = subject(index, words, numbers, actors, None)
            if who:
                # The mouth moves with the voice from the speech verb on: the narrator voices what they say.
                scene["speaker"], scene["speaker_from"] = who, round(end, 2)
                added.append(f"{who} speaks from \"{word}\"")
    timeline.sort(key=lambda a: a["t"])
    close_on_feeling(scene, added)
    show_what_they_see(scene, added)
    return added


EYELINE_LAG = 0.6   # the look lands first, then the cut shows what they see
EYELINE_HOLD = 1.8  # how long the object holds the screen before the camera goes back to who looked


def show_what_they_see(scene, added):
    """An eyeline cut: when someone looks at an object no shot shows (Thor at the empty weapon rack while the camera
    is on Thor), cut to the object after the look, then back. Once per scene, only into a quiet moment."""
    camera = scene.get("camera") or []
    props = {p["id"] for p in scene.get("props", [])}
    key = scene.get("key", {}).get("t")
    duration = float(scene.get("duration", 0)) or float("inf")
    if any(k.get("frame") for k in camera):
        return  # the director has marked this as a shared action frame
    shown = {str(k.get("on", "")).split(".")[0] for k in camera}
    for action in scene.get("timeline", []):
        target = str(action.get("target", "")).split(".")[0]
        if action.get("do") != "look-at" or target not in props or target in shown or len(camera) >= 6:
            continue
        t = round(action["t"] + EYELINE_LAG, 2)
        before = [k for k in camera if k["t"] <= t]
        if not before or (not before[-1].get("on") and before[-1].get("shot") in ("wide", "establishing")):
            continue  # a wide shot already shows the room
        if t > duration - 1.2 or any(abs(k["t"] - t) < 0.5 for k in camera) or (key is not None and abs(key - t) < 1.0):
            continue
        camera.append({"t": t, "shot": "medium", "on": action["target"], "ease": "cut"})
        back = round(t + EYELINE_HOLD, 2)
        if back < duration - 0.4 and not any(t < k["t"] < back + 0.8 for k in camera):
            camera.append({**{f: v for f, v in before[-1].items() if f != "t"}, "t": back, "ease": "cut"})
        camera.sort(key=lambda k: k["t"])
        scene["camera"] = camera
        added.append(f"eyeline cut to {action['target']}")
        return


# Feelings worth a close-up: the face is the action.
STRONG = {"shock", "fear", "angry", "laughing", "sad"}


def close_on_feeling(scene, added):
    """Cuts to a close-up of the first strong reaction, unless the camera is already busy around it (an action's
    own cuts) or the scene's key action is that moment."""
    camera = scene.setdefault("camera", [])
    if any(k.get("frame") for k in camera):
        return
    key = scene.get("key", {}).get("t")
    for action in scene.get("timeline", []):
        if action.get("do") != "emote" or action.get("emotion") not in STRONG:
            continue
        t = action["t"]
        if len(camera) >= 6 or any(abs(k["t"] - t) < 1.0 for k in camera[1:]) or (key is not None and abs(key - t) < 1.0):
            continue
        if any(k.get("shot") == "close" and k.get("on") == action["who"] for k in camera if k["t"] <= t):
            continue  # already close on them
        camera.append({"t": round(max(0.05, t - 0.05), 2), "shot": "close", "on": action["who"], "ease": "cut"})
        camera.sort(key=lambda k: k["t"])
        added.append(f"close-up on {action['who']}'s {action['emotion']}")
        return
