"""Turn a planner's plain description of a person ("young woman in a white robe") into a character look.

The vocabulary lives in assets/characters.json. A description is a person when it names a role (woman, king,
farmer, astronaut...). The role sets defaults; outfit, headwear, hair, colour and skin words override them.
PersonArt.java draws the result.
"""
import json
import re
import zlib
from functools import lru_cache
from pathlib import Path

DATA = Path(__file__).with_name("assets") / "characters.json"


@lru_cache(maxsize=None)
def vocabulary():
    return json.loads(DATA.read_text(encoding="utf-8"))


def _find(words, table):
    """The longest phrase from table that appears in words, or None."""
    text = " " + " ".join(words) + " "
    return next((phrase for phrase in sorted(table, key=len, reverse=True) if f" {phrase} " in text), None)


def look_for(description, setting="", name=""):
    """A look dict for a person description, or None when the description is not a person."""
    vocab = vocabulary()
    words = re.findall(r"[a-z]+", description.lower())
    role = _find(words, vocab["roles"])
    if role is None:
        return None
    look = dict(vocab["defaults"])
    look.update(vocab["roles"][role])
    outfit = _find(words, vocab["outfits"])
    if outfit:
        look["outfit"] = vocab["outfits"][outfit]
    elif "outfit" not in vocab["roles"][role] and setting in vocab["setting_outfits"]:
        look["outfit"] = vocab["setting_outfits"][setting]
    headwear = _find(words, vocab["headwear"])
    if headwear:
        look["headwear"] = vocab["headwear"][headwear]
    hair = _find(words, vocab["hair"])
    if hair:
        look["hair"] = vocab["hair"][hair]
    if "beard" in words or "bearded" in words:
        look["beard"] = True
    if "glasses" in words or "spectacles" in words:
        look["glasses"] = True
    if {"young", "little", "small"} & set(words) and role in ("boy", "girl", "child", "kid"):
        look["child"] = True
    if {"old", "elderly", "aged"} & set(words):
        look["hair_color"] = vocab["hair_colours"]["grey"]
    # A colour word describes the hair or skin it precedes, otherwise the clothes (the first one wins).
    described = False
    for i, word in enumerate(words):
        following = words[i + 1] if i + 1 < len(words) else ""
        if following in ("hair", "haired") and word in vocab["hair_colours"]:
            look["hair_color"] = vocab["hair_colours"][word]
        elif following in ("skin", "skinned") and word in vocab["skin"]:
            look["skin"] = vocab["skin"][word]
        elif word in ("blonde", "blond", "ginger"):
            look["hair_color"] = vocab["hair_colours"][word]
        elif word in vocab["colours"] and not described:
            look["outfit_color"] = vocab["colours"][word]
            described = True
    if "outfit_color" not in look:
        # Distinct, stable clothes per character so two unnamed people never look identical.
        palette = vocab["palette"]
        look["outfit_color"] = palette[zlib.crc32((name or description).encode()) % len(palette)]
    return look
