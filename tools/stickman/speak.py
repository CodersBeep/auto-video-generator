"""Narrate with Ava via edge-tts and save word boundaries for choreography and captions."""

import asyncio
import json
import sys
import tempfile
from pathlib import Path

import edge_tts

import narration


GATE = None  # at most a few sentence requests in flight: the service closes connections it finds greedy


async def synthesize(voice, rate, pitch, text, media):
    global GATE
    GATE = GATE or asyncio.Semaphore(3)
    async with GATE:
        for attempt in range(3):
            try:
                return await request(voice, rate, pitch, text, media)
            except edge_tts.exceptions.EdgeTTSException:
                if attempt == 2:
                    raise
                await asyncio.sleep(1 + attempt)


async def request(voice, rate, pitch, text, media):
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
    pacing = narration.settings()
    planned = narration.phrases(text, reveal_word, pacing["NARRATION_SENTENCE_PAUSE"], pacing["NARRATION_REVEAL_PAUSE"])
    if len(planned) == 1 and not planned[0][1]:
        words = await synthesize(voice, rate, "+0Hz", text, media)
    else:
        with tempfile.TemporaryDirectory(dir=Path(media).parent) as folder:
            jobs = []
            for i, (phrase, pause, emphasis) in enumerate(planned):
                path = Path(folder) / f"{i}.mp3"
                delivery = f"{int(rate.rstrip('%')) - 3:+d}%" if emphasis else rate
                jobs.append(synthesize(voice, delivery, "-4Hz" if emphasis else "+0Hz", phrase, path))
            results = await asyncio.gather(*jobs)  # sentences are independent takes: ask for them together
            clips = []
            for i, ((phrase, pause, emphasis), boundaries) in enumerate(zip(planned, results)):
                if not boundaries:
                    raise ValueError("edge-tts returned no word boundaries for a phrase")
                clips.append((Path(folder) / f"{i}.mp3", boundaries, pause))
            words = narration.assemble(ffmpeg, clips, media, pacing["NARRATION_MAX_PAUSE"])
    Path(timings).write_text(json.dumps(words, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    asyncio.run(main(*sys.argv[1:]))
