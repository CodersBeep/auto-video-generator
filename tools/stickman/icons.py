"""Look up drawable icons in the bundled Fluent Emoji Flat library by plain words.

The planner names any concrete thing ("piggy bank", "rocket", "hospital"). resolve() finds the closest icon
by its name and emoji keywords. StoryboardScene draws the icon from its SVG through IconArt.
"""
import json
import re
from functools import lru_cache
from pathlib import Path

LIBRARY = Path(__file__).with_name("assets") / "icons" / "fluent-emoji-flat.json"
PREFIX = "icon:"
# Faces and gestures rarely illustrate an idea; prefer objects unless the query clearly asks for one.
PEOPLE = {"smileys", "people", "component"}
STOP = {"a", "an", "the", "of", "and", "with", "for", "on", "in", "to", "small", "big", "large"}


def stem(word):
    for suffix, replacement in (("ies", "y"), ("ves", "f"), ("es", ""), ("s", "")):
        if len(word) > 3 + len(suffix) and word.endswith(suffix):
            candidate = word[: -len(suffix)] + replacement
            if suffix != "es" or word[-3] in "sxz" or word[-4:-2] in ("ch", "sh"):
                return candidate
    return word


def tokens(text):
    return [stem(word) for word in re.findall(r"[a-z0-9]+", text.lower()) if word not in STOP and len(word) > 1]


@lru_cache(maxsize=None)
def library():
    return json.loads(LIBRARY.read_text(encoding="utf-8"))["icons"]


@lru_cache(maxsize=None)
def aliases():
    data = json.loads(LIBRARY.with_name("aliases.json").read_text(encoding="utf-8"))
    return {key: value for key, value in data.items() if not key.startswith("_")}


@lru_cache(maxsize=None)
def _index():
    index = []
    for name, icon in library().items():
        words = set(tokens(name.replace("-", " ")))
        tags = {stem(tag) for tag in icon["tags"] for tag in tokens(tag)}
        index.append((name, words, tags, icon["group"]))
    return index


def exists(name):
    return name in library()


def svg(name):
    return library()[name]["svg"]


@lru_cache(maxsize=4096)
def resolve(query):
    """The best icon for a short phrase, or None when nothing in the library fits."""
    if not isinstance(query, str):
        return None
    words = [word for word in re.findall(r"[a-z0-9]+", query.lower()) if len(word) > 1 or word.isdigit()]
    # Exact matches first: the whole phrase, then its head noun ("Pandora's box" -> box). Aliases are deliberate
    # overrides, so they win even over an exact icon name ("cricket" is the sport).
    for tail in (words, words[-2:], words[-1:]):
        if not tail or (tail is not words and len(tail) >= len(words)):
            continue
        hit = aliases().get(" ".join(tail)) or aliases().get(" ".join(stem(word) for word in tail))
        if hit:
            return hit
        if "-".join(tail) in library():
            return "-".join(tail)
    wanted = tokens(query)
    if not wanted:
        return None
    best, best_score = None, 0.0
    for name, words, tags, group in _index():
        named = sum(word in words for word in wanted)
        tagged = sum(word in tags and word not in words for word in wanted)
        if named + tagged < len(wanted) and named == 0:
            continue
        coverage = (named + tagged) / len(wanted)
        if coverage < 0.5:
            continue
        score = 3 * named + tagged + 2 * coverage - 0.35 * len(words - set(wanted))
        if group in PEOPLE and not wanted_people(wanted):
            score -= 1.5
        if words == set(wanted):
            score += 3
        if score > best_score or (score == best_score and best and len(name) < len(best)):
            best, best_score = name, score
    if best_score >= 2:
        return best
    # Nothing fits the whole phrase; the head noun usually comes last ("a glowing magic lamp").
    return resolve(words[-1]) if len(words) > 1 else None


def wanted_people(words):
    return bool(set(words) & {"face", "person", "people", "man", "woman", "boy", "girl", "baby", "hand", "smile"})
