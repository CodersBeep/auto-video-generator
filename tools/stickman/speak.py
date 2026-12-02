"""Narrate one line with edge-tts and save its word timings: speak.py VOICE RATE TEXT MP3 WORDS_JSON.

The edge-tts command line only reports sentence timings; actions are timed to single words (Thor's hammer lands
on "smashes"), so this runs the library with word boundaries. remotion_render runs it with the interpreter that
owns the configured edge-tts command, so it works wherever that command does.
"""

import asyncio
import json
import sys

import edge_tts


async def main(voice, rate, text, media, timings):
    words = []
    with open(media, "wb") as out:
        async for chunk in edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary").stream():
            if chunk["type"] == "audio":
                out.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                start = chunk["offset"] / 1e7
                words.append([round(start, 3), round(start + chunk["duration"] / 1e7, 3), chunk["text"]])
    with open(timings, "w", encoding="utf-8") as out:
        json.dump(words, out, ensure_ascii=False)


if __name__ == "__main__":
    asyncio.run(main(*sys.argv[1:6]))
