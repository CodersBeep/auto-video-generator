"""Generate YouTube copy and stills beside the rendered video."""

import json
import math
from pathlib import Path

import ai_episode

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
    return {"titles": titles, "description": "\n\n".join(sections), "chapters": markers,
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
