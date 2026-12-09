"""Dramatic name titles for the major characters of an episode.

Each major character is named on screen once, with a cinematic title (the animator's NameReveal: letters out of a
blur, a gold rule, an epithet underneath), the moment the narrator first says their name while they are in shot. A
low hit and shimmer land on the same word (sound.py "name-hit").

Who counts as major is decided from the episode alone, with no model call: a named cast member who is on screen in
several scenes and named in the narration more than once. Crowds, numbered extras and unnamed figures never get one.
At most MAX_REVEALS per episode, a scene carries at most one, and two reveals are kept apart on the episode clock.

Runs at render time once the voice has word timings (remotion_render.render_episode), so the title starts on the word.
NAME_REVEALS=0 in .env or the environment turns them off.
"""

import re

MAX_REVEALS = 4
MIN_SCENES = 2  # on screen in at least this many scenes
MIN_MENTIONS = 2  # and named at least this often in the whole narration
DURATION = 3.4  # seconds on screen
MIN_ROOM = 2.2  # seconds of the scene left after the name, below which the title would be cut short
SPACING = 9.0  # seconds between two reveals on the episode clock
LEAD = 0.12  # the title starts this much before the name is heard
MAX_EPITHET_WORDS = 7

GENERIC = re.compile(r"(?:^|-)(?:\d+|crowd|army|soldiers?|guards?|villagers?|people|extras?|figure|man|woman|child|boy|girl|"
                     r"servant|attendant|courtier|warrior|deva|asura|sage-\d|narrator)(?:-|$)", re.I)

# Short, well-known epithets for figures that come up often. A cast entry's own "epithet" or "role" wins.
EPITHETS = {
    "zeus": "king of the gods", "hera": "queen of Olympus", "athena": "goddess of wisdom and war",
    "poseidon": "lord of the seas", "hades": "lord of the underworld", "apollo": "god of light and music",
    "artemis": "goddess of the hunt", "ares": "god of war", "aphrodite": "goddess of love",
    "hermes": "messenger of the gods", "hephaestus": "smith of the gods", "dionysus": "god of wine",
    "prometheus": "the titan who stole fire", "pandora": "the first woman", "persephone": "queen of the underworld",
    "odin": "the All-Father", "thor": "god of thunder", "loki": "the trickster", "freya": "goddess of love and war",
    "frigg": "queen of Asgard", "baldur": "the shining god", "tyr": "god of courage", "heimdall": "watchman of the gods",
    "fenrir": "the great wolf", "jormungandr": "the world serpent", "hel": "queen of the dead",
    "vishnu": "the preserver", "shiva": "the destroyer", "brahma": "the creator", "lakshmi": "goddess of fortune",
    "parvati": "the divine mother", "saraswati": "goddess of knowledge", "ganesha": "remover of obstacles",
    "hanuman": "the mighty son of the wind", "rama": "prince of Ayodhya", "sita": "princess of Mithila",
    "ravana": "the demon king of Lanka", "krishna": "the divine cowherd", "indra": "king of the devas",
    "agni": "god of fire", "surya": "the sun god", "yama": "lord of death", "durga": "the invincible goddess",
    "kali": "the dark mother", "garuda": "king of birds", "kartikeya": "commander of the gods",
    "arjuna": "the great archer", "bhima": "the strongest of the Pandavas", "karna": "the son of the sun",
    "nachiketa": "the boy who questioned death", "narada": "the wandering sage",
}


def enabled():
    import ai_episode

    return str(ai_episode.local_settings().get("NAME_REVEALS", "1")).strip().lower() not in {"0", "false", "no"}


def _spoken_name(cid, look):
    """The name as the narration would say it, or None for unnamed or generic figures."""
    name = (look.get("name") or "").strip()
    if not name:
        if GENERIC.search(cid):
            return None
        name = cid.replace("-", " ").title()
    if len(name) > 32 or GENERIC.fullmatch(name.lower().replace(" ", "-")):
        return None
    return name


def _mentions(name, text):
    """Places the name is said in the text, case-insensitively, as whole words (possessives count)."""
    return [m.start() for m in re.finditer(rf"\b{re.escape(name)}(?:'s|’s)?\b", text, re.I)]


def _proper(name, narration):
    """True when the narration writes the name capitalised somewhere other than at a sentence start: evidence that
    it is a name, not a common noun ("the sage", "a king")."""
    for m in re.finditer(rf"\b{re.escape(name)}\b", narration):
        before = narration[:m.start()].rstrip()
        if before and before[-1] not in ".!?\"“":
            return True
    return bool(re.search(rf"\b{re.escape(name)}\b", narration)) and len(name.split()) > 1


def _epithet(cid, look):
    text = (look.get("epithet") or look.get("role") or EPITHETS.get(cid) or EPITHETS.get(str(look.get("preset", ""))) or "").strip()
    if not text or len(text.split()) > MAX_EPITHET_WORDS or len(text) > 48:
        return None
    return text


def _visible(scene, cid):
    return any(a.get("id") == cid and not a.get("hidden") and not a.get("silhouette") for a in scene.get("actors", []))


def _word_time(scene, name):
    """When the narrator says the name's first word in this scene, from the voice's word timings."""
    first = re.sub(r"[^\w]", "", name.split()[0]).casefold()
    for start, _end, word in scene.get("words") or []:
        token = re.sub(r"[^\w]", "", str(word)).casefold()
        if token in (first, first + "s"):
            return float(start)
    return None


def candidates(episode):
    """Major characters, most important first: (score, cast id, name)."""
    scenes = [s for s in episode.get("scenes", []) if not (s.get("card") or s.get("graphic") or s.get("replay"))]
    narration = " ".join(s.get("narration", "") for s in scenes)
    found = []
    for cid, look in (episode.get("cast") or {}).items():
        name = _spoken_name(cid, look)
        if not name or look.get("material") not in (None, "flesh") and not look.get("name"):
            continue
        mentions = len(_mentions(name, narration))
        on_screen = sum(_visible(s, cid) for s in scenes)
        if mentions < MIN_MENTIONS or on_screen < MIN_SCENES or not _proper(name, narration):
            continue
        found.append((on_screen + 2 * mentions, cid, name))
    return sorted(found, key=lambda item: (-item[0], item[1]))[:MAX_REVEALS]


def assign(episode):
    """Add scene["name_reveal"] for each major character. Returns the names revealed, in episode order."""
    scenes = episode.get("scenes", [])
    for scene in scenes:
        scene.pop("name_reveal", None)
    if not enabled():
        return []
    starts, clock = [], 0.0
    for scene in scenes:
        starts.append(clock)
        clock += float(scene.get("duration", 0))
    placed = []  # (episode time, scene index, name)
    for _score, cid, name in candidates(episode):
        look = episode["cast"][cid]
        for index, scene in enumerate(scenes):
            if scene.get("card") or scene.get("graphic") or scene.get("replay") or scene.get("name_reveal"):
                continue
            if not _visible(scene, cid) or not _mentions(name, scene.get("narration", "")):
                continue
            said = _word_time(scene, name)
            start = max(0.0, (said if said is not None else 0.4) - LEAD)
            duration = float(scene.get("duration", 0))
            if duration - start < MIN_ROOM:
                continue
            # Keep clear of a character intro card or an insert in the same scene.
            busy = [(i.get("start", 0), i.get("start", 0) + i.get("duration", 0))
                    for i in [scene.get("insert") or {}, *scene.get("intros", [])] if i]
            if any(a < start + DURATION and start < b for a, b in busy):
                continue
            at = starts[index] + start
            if any(abs(at - other) < SPACING for other, _, _ in placed):
                continue
            reveal = {"who": cid, "name": name, "start": round(start, 3),
                      "duration": round(min(DURATION, duration - start), 3)}
            if epithet := _epithet(cid, look):
                reveal["epithet"] = epithet
            scene["name_reveal"] = reveal
            placed.append((at, index, name))
            break
    return [name for _, _, name in sorted(placed)]


def hits(scene):
    """The sound cue for a scene's reveal: (seconds into the scene, sound name)."""
    reveal = scene.get("name_reveal")
    return [(float(reveal["start"]) + 0.08, "name-hit")] if reveal else []
