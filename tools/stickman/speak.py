"""Narrate via Edge TTS and save word boundaries for choreography and captions."""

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


async def main(voice, rate, text, media, timings, ffmpeg="ffmpeg", reveal_word=None, *, storytelling=False):
    planned = narration.phrases(text, reveal_word, storytelling=storytelling)
    if len(planned) == 1 and not planned[0][1]:
        delivery, pitch = narration.delivery(text, rate, False, storytelling=storytelling)
        words = await synthesize(voice, delivery, pitch, text, media)
    else:
        with tempfile.TemporaryDirectory(dir=Path(media).parent) as folder:
            clips = []
            for i, (phrase, pause, emphasis) in enumerate(planned):
                path = Path(folder) / f"{i}.mp3"
                delivery, pitch = narration.delivery(phrase, rate, emphasis, storytelling=storytelling)
                boundaries = await synthesize(voice, delivery, pitch, phrase, path)
                if not boundaries:
                    raise ValueError("edge-tts returned no word boundaries for a phrase")
                clips.append((path, boundaries, pause))
            words = narration.assemble(ffmpeg, clips, media)
    Path(timings).write_text(json.dumps(words, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    args = sys.argv[1:]
    storytelling = len(args) > 7 and args[-1] == "--storytelling"
    asyncio.run(main(*(args[:-1] if storytelling else args), storytelling=storytelling))
