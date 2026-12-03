"""Plan SSML-free narration phrases and assemble their audio with bounded pauses."""

import re
import subprocess

SENTENCE_PAUSE = .55
REVEAL_PAUSE = .9
MAX_PAUSE = 1.2


def phrases(text, reveal_word=None):
    """Return (text, pause before, emphasis) for each synthesis request."""
    parts = re.split(r'(?<=[.!?])\s+|(?<=[.!?]["”’])\s+', text.strip())
    planned = [(part, SENTENCE_PAUSE if i else 0, False) for i, part in enumerate(parts) if part]
    if reveal_word and planned:
        trigger = reveal_word.strip('.,!?;:…“”"')
        pattern = re.compile(rf"(?<!\w){re.escape(trigger)}(?!\w)", re.I)
        for i, (part, pause, _) in enumerate(planned):
            match = pattern.search(part)
            if not match:
                continue
            prefix = part[:match.start()].rstrip()
            suffix = part[match.start():]
            if len(prefix.split()) > 1:
                planned[i:i + 1] = [(prefix, pause, False), (suffix, REVEAL_PAUSE, True)]
            else:
                planned[i] = (part, REVEAL_PAUSE, True)
            break
        else:
            planned[0] = (planned[0][0], REVEAL_PAUSE, True)
    return planned


def assemble(ffmpeg, clips, media):
    """Trim provider padding and return word boundaries shifted to the assembled file."""
    inputs, graph, words = [], [], []
    cursor = trailing = 0
    for i, (path, boundaries, pause) in enumerate(clips):
        inputs += ["-i", str(path)]
        start = max(0, boundaries[0][0] - .06)
        end = boundaries[-1][1] + .08
        leading = boundaries[0][0] - start
        pad = max(0, min(MAX_PAUSE, pause) - trailing - leading) if pause else 0
        graph.append(f"[{i}:a]aresample=24000,apad,atrim=start={start:.6f}:end={end:.6f},"
                     f"asetpts=PTS-STARTPTS,adelay={round(pad * 24000)}S:all=1[p{i}]")
        cursor += round(pad * 24000) / 24000
        words.extend([round(cursor + a - start, 3), round(cursor + b - start, 3), word]
                     for a, b, word in boundaries)
        cursor += end - start
        trailing = end - boundaries[-1][1]
    labels = "".join(f"[p{i}]" for i in range(len(clips)))
    graph.append(f"{labels}concat=n={len(clips)}:v=0:a=1[out]")
    subprocess.run([ffmpeg, "-v", "error", "-y", *inputs, "-filter_complex", ";".join(graph), "-map", "[out]",
                    "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", str(media)], check=True)
    return words
