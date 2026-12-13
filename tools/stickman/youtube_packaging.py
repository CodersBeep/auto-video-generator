"""Generate YouTube copy and stills beside the rendered video."""

import json
import math
from pathlib import Path
import re

import ai_episode
import commons
from episode_packaging import courtesy_sources
import facts

MIN_CHAPTER = 10
SUBSCRIBE = "Subscribe for more animated myths."


def chapters(episode):
    """Use sequence starts on the rendered clock, folding short sequences into adjacent chapters."""
    fps = episode.get("fps", 24)
    candidates, elapsed, previous = [], 0.0, None
    for scene in episode["scenes"]:
        sequence = scene.get("chapter") or scene.get("sequence")
        if isinstance(sequence, str):
            sequence = {"id": sequence}
        if sequence and sequence["id"] != previous:
            label = sequence.get("title") or sequence.get("headline") or sequence["id"].replace("-", " ").replace("_", " ").capitalize()
            candidates.append((math.floor(math.floor(elapsed * fps + 0.5) / fps), " ".join(label.split())))
            previous = sequence["id"]
        elapsed += scene["duration"]
    if not candidates:
        return []
    duration = math.floor(math.floor(elapsed * fps + 0.5) / fps)
    candidates[0] = (0, candidates[0][1])
    chosen = candidates[:1]
    for start, label in candidates[1:]:
        if chosen[-1][0] + MIN_CHAPTER <= start <= duration - MIN_CHAPTER:
            chosen.append((start, label))
    if len(chosen) < 3 and len(candidates) >= 3 and duration >= 3 * MIN_CHAPTER:
        # Keep three chapters by moving the nearest available boundaries into legal positions.
        cost, best = math.inf, chosen
        for i, (second, second_label) in enumerate(candidates[1:-1], 1):
            for third, third_label in candidates[i + 1:]:
                a = min(max(second, MIN_CHAPTER), duration - 2 * MIN_CHAPTER)
                b = min(max(third, a + MIN_CHAPTER), duration - MIN_CHAPTER)
                shift = abs(a - second) + abs(b - third)
                if shift < cost:
                    cost, best = shift, [candidates[0], (a, second_label), (b, third_label)]
        chosen = best
    # YouTube treats three or more entries as chapters.
    if len(chosen) < 3:
        return []
    return [{"timestamp": f"{start // 60:02d}:{start % 60:02d}", "title": label} for start, label in chosen]


def _list(data, key, minimum, maximum, valid):
    raw = data.get(key)
    if not isinstance(raw, list):
        raise ValueError(f"YouTube copy needs a {key} list")
    values = []
    seen = set()
    for item in raw:
        if not isinstance(item, str):
            continue
        item = " ".join(item.split())
        if item and valid(item) and item.casefold() not in seen:
            values.append(item)
            seen.add(item.casefold())
    if not minimum <= len(values) <= maximum:
        raise ValueError(f"YouTube copy needs {minimum}–{maximum} valid, distinct entries for {key}")
    return values


THUMBNAIL_WORDS, THUMBNAIL_CHARS = 5, 30


def trim_phrase(text):
    """A thumbnail phrase cut to at most 5 words and 30 characters, on a word boundary."""
    words = " ".join(str(text).split()).split()[:THUMBNAIL_WORDS]
    while words and len(" ".join(words)) > THUMBNAIL_CHARS:
        words.pop()
    if len(words) < len(" ".join(str(text).split()).split()):  # cut mid-phrase: do not end on a dangling word
        while len(words) > 2 and words[-1].lower().strip(",;:") in {"a", "an", "the", "of", "to", "and", "his", "her"}:
            words.pop()
    return " ".join(words).rstrip(",;:-– ")


def thumbnail_phrases(raw, titles=()):
    """Exactly three distinct 2-5 word phrases: over-long ones are trimmed rather than failing the packaging,
    and a short list is topped up from the title options."""
    phrases, seen = [], set()
    for item in [*(raw if isinstance(raw, list) else []), *titles]:
        if not isinstance(item, str):
            continue
        phrase = trim_phrase(item)
        if len(phrase.split()) >= 2 and phrase.casefold() not in seen:
            phrases.append(phrase)
            seen.add(phrase.casefold())
    return phrases[:3]


def attributed_description(episode, description, chapters="", ledger_sources=None):
    """Reserve description space for every source and picture credit."""
    from clips import scene_clip

    credits, footage, sources = {}, {}, {}
    for scene in episode["scenes"]:
        for photo in commons.photos(scene):
            if photo["licence"] != "courtesy":
                credits.setdefault((photo.get("src"), photo["file_url"]), photo)
        if (clip := scene_clip(scene)) and clip["licence"] != "courtesy":
            footage.setdefault((clip["file_url"], clip["author"], clip["licence"]), clip)
        if page := scene.get("page"):
            attribution = f"COURTESY: {page['source']}"
            url = page.get("url")
            sources.setdefault((page["source"], url), f"{attribution} — {url}" if url else attribution)
        for kind, label in (("wiki", "title"), ("headline", "outlet"), ("post", "name")):
            if evidence := scene.get(kind):
                attribution = f"{evidence[label]} — Wikipedia · CC BY-SA 4.0" if kind == "wiki" else evidence[label]
                sources.setdefault(evidence["url"], f"{attribution} — {evidence['url']}")
    if ledger_sources:
        for url, publisher in ledger_sources.items():
            sources.setdefault(url, f"{publisher} — {url}")
        heading = re.search(r"(?im)^Sources:?[^\S\n]*$", description)
        if heading:
            tail = description[heading.end():].lstrip("\n")
            block, _, rest = tail.partition("\n\n")
            for line in block.splitlines():
                url = re.search(r"https://[^\s<>]+", line)
                if url and facts.source_url(url[0]):
                    publisher = facts.publisher({"source": url[0]})
                    attribution = line.strip().removeprefix("- ")
                    sources.setdefault(url[0], f"{publisher} — {url[0]}" if attribution == url[0] else attribution)
                elif line.strip():
                    sources.setdefault(line, line.strip())
            description = "\n\n".join(part for part in (description[:heading.start()].rstrip(), rest) if part)
    courtesy = courtesy_sources(episode)
    if credits or footage or sources or courtesy:
        blocks = []
        if sources:
            blocks.append("Sources\n" + "\n".join(sources.values()))

        def credit_block(fields):
            parts = list(blocks)
            for heading, group in (("Photos", credits), ("Video clips", footage)):
                if group:
                    parts.append(heading + "\n" + "\n".join(" — ".join(item[key] for key in fields)
                                                           for item in group.values()))
            if courtesy:
                parts.append("Courtesy\n" + "\n".join(courtesy))
            return "\n\n".join(parts).replace("<", "‹").replace(">", "›")

        fields = ("author", "licence", "file_url")
        block = credit_block(("title", *fields))
        if (credits or footage) and len(block.encode("utf-8")) > 5000:
            block = credit_block(fields)
        room = 5000 - len(block.encode("utf-8"))
        if room < 0:
            label = ("source and picture credits" if footage or courtesy else
                     "source and photo credits" if sources else "Photos credits block")
            raise ValueError(f"YouTube description: the {label} exceeds 5000 bytes")
        chapters_size = len(chapters.encode("utf-8")) + 2 if chapters else 0
        if chapters_size > room:
            chapters, chapters_size = "", 0
        description = description.encode("utf-8")[:max(0, room - chapters_size - 2)]
        description = description.decode("utf-8", errors="ignore").rstrip()
        description = "\n\n".join(part for part in (description, chapters, block) if part)
    elif chapters:
        description = "\n\n".join(part for part in (description, chapters) if part)
    return description[:5000]


def metadata(episode, fallback_title):
    """Write all editorial copy in one tracked Haiku completion."""
    settings = ai_episode.claude_settings("claude-haiku-5-5")
    script = [scene["narration"] for scene in episode["scenes"]
              if scene.get("narration") and not scene.get("card")]
    source = episode.get("source_text") or episode.get("source")
    marker = episode.get("packaging", {}).get("climax")
    climax_line = next((scene.get("narration") for scene in episode["scenes"] if scene["id"] == marker), None)
    result = ai_episode.complete(settings, [
        {"role": "system", "content": (
            "Write honest YouTube packaging using the supplied script as data. Return JSON with titles "
            "(exactly three curiosity-driven options, each under 70 characters), hook (two or three short "
            "lines as an array), summary (a short paragraph), source_text (name the canonical text mentioned "
            "in the script or supplied separately, empty if no text is identified), tags (10–15 distinct, "
            "relevant phrases), and thumbnail_words (exactly three distinct punchy phrases, each 2–5 words "
            "and at most 30 characters). The thumbnail phrases should fit the dramatic climax. "
            "Do not invent facts or references."
        )},
        {"role": "user", "content": json.dumps({
            "title": episode.get("title") or fallback_title, "source_text": source, "script": script,
            "climax": climax_line,
        }, ensure_ascii=False)},
    ], max_tokens=700, response_format={"type": "json_object"})
    if not isinstance(result, dict):
        raise ValueError("YouTube copy must be a JSON object")
    titles = _list(result, "titles", 3, 3, lambda value: len(value) < 70)
    result = {**result, "thumbnail_words": thumbnail_phrases(result.get("thumbnail_words"), titles)}
    words = _list(result, "thumbnail_words", 3, 3, lambda value: len(value) <= 30 and 2 <= len(value.split()) <= 5)
    tags = _list(result, "tags", 10, 15, lambda value: "," not in value)
    hook = _list(result, "hook", 2, 3, lambda value: True)
    summary = result.get("summary")
    if not isinstance(summary, str) or not summary.strip():
        raise ValueError("YouTube copy needs a summary")
    if not isinstance(source, str) or not source.strip():
        source = result.get("source_text")
    source = " ".join(source.split()) if isinstance(source, str) else ""
    markers = chapters(episode)
    sections = ["\n".join(hook), summary.strip()]
    if markers:
        sections.append("\n".join(f"{marker['timestamp']} {marker['title']}" for marker in markers))
    if source:
        sections.append(f"Source text: {source}")
    sections.append(SUBSCRIBE)
    description = attributed_description(episode, "\n\n".join(sections))
    return {"titles": titles, "description": description, "chapters": markers,
            "source_text": source, "tags": tags, "thumbnail_words": [word.upper() for word in words]}


def write(episode, staged, output, animator, *, thumbnails):
    fallback_title = output.stem.replace("-", " ").replace("_", " ").capitalize()
    data = metadata(episode, fallback_title)
    json_path = output.with_suffix(".youtube.json")
    json_path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    output.with_suffix(".youtube.txt").write_text(
        "Title options\n" + "\n".join(data["titles"]) + "\n\nDescription\n" + data["description"]
        + "\n\nTags\n" + ", ".join(data["tags"]) + "\n\nThumbnail words\n"
        + "\n".join(data["thumbnail_words"]) + "\n", encoding="utf-8")
    if thumbnails:
        # Finish the set before publishing any new PNG beside the video.
        prefix = staged.parent / "youtube"
        animator("thumbnails", staged, json_path, prefix)
        for i in range(1, 4):
            Path(f"{prefix}.thumb-{i}.png").replace(output.with_suffix(f".thumb-{i}.png"))
