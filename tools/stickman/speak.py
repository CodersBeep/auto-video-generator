"""Narrate with Ava via edge-tts and save word boundaries for choreography and captions."""

import asyncio
import json
import sys
import tempfile
from pathlib import Path

import edge_tts

import narration


async def synthesize(voice, rate, pitch, text, media):
    words = []
    with open(media, "wb") as out:
        async for chunk in edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, boundary="WordBoundary").stream():
            if chunk["type"] == "audio":
                out.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                start = chunk["offset"] / 1e7
                words.append([round(start, 3), round(start + chunk["duration"] / 1e7, 3), chunk["text"]])
    return words


async def main(voice, rate, text, media, timings, ffmpeg="ffmpeg", reveal_word=None):
    planned = narration.phrases(text, reveal_word)
    if len(planned) == 1 and not planned[0][1]:
        words = await synthesize(voice, rate, "+0Hz", text, media)
    else:
        with tempfile.TemporaryDirectory(dir=Path(media).parent) as folder:
            clips = []
            for i, (phrase, pause, emphasis) in enumerate(planned):
                path = Path(folder) / f"{i}.mp3"
                delivery = f"{int(rate.rstrip('%')) - 3:+d}%" if emphasis else rate
                boundaries = await synthesize(voice, delivery, "-4Hz" if emphasis else "+0Hz", phrase, path)
                if not boundaries:
                    raise ValueError("edge-tts returned no word boundaries for a phrase")
                clips.append((path, boundaries, pause))
            words = narration.assemble(ffmpeg, clips, media)
    Path(timings).write_text(json.dumps(words, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    asyncio.run(main(*sys.argv[1:]))
