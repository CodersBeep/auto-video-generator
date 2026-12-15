"""The audio is mixed once over the whole episode: no clicks at picture cuts, and dead air is reported (plan Part 5, 3).

Everything here is synthetic audio written with the standard library and FFmpeg in a temporary folder."""
import json
import math
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import narration
import quality_gate
import remotion_render
import sound

HERE = Path(__file__).resolve().parent


def tone(seconds, rate=24000, amplitude=12000, frequency=220, phase=.3):
    return [int(amplitude * math.sin(2 * math.pi * frequency * i / rate + phase)) for i in range(round(seconds * rate))]


def take_of(folder, lines, rate=24000):
    """A take of words (0.4 s tone bursts, 0.25 s apart) in lines 0.85 s apart: (path, words, length)."""
    samples, words, t = [0] * round(.1 * rate), [], .1
    for number, count in enumerate(lines):
        if number:
            samples += [0] * round(.6 * rate)
            t += .6
        for k in range(count):
            samples += tone(.4, rate)
            words.append([round(t, 4), round(t + .4, 4), f"w{len(words)}"])
            samples += [0] * round(.25 * rate)
            t += .65
    path = Path(folder) / "take.wav"
    narration.write_pcm(path, samples, rate)
    return path, words, len(samples) / rate


def jump_at(samples, rate, at, reach=.001):
    centre = round(at * rate)
    span = range(max(0, centre - round(reach * rate)), min(len(samples) - 1, centre + round(reach * rate)))
    return max(abs(samples[k + 1] - samples[k]) for k in span)


class VoicePlacementTests(unittest.TestCase):
    def scenes(self, durations, **extra):
        return [{"id": f"s{i}", "duration": d, "narration": "w", "words": [[.1, .3, "w"]], **extra}
                for i, d in enumerate(durations)]

    def test_a_line_over_three_shots_is_one_piece_of_its_take(self):
        spans = {"s0": ("take", 0.0, 1.3), "s1": ("take", 1.3, 2.6), "s2": ("take", 2.6, 4.0)}
        scenes = self.scenes([1.3, 1.3, 4.6 - 2.6])  # the last shot holds after the line
        starts = [round(t * 24) for t in (0, 1.3, 2.6, 4.6)]
        pieces, at = remotion_render.voice_pieces(scenes, ["v0", "v1", "v2"], starts, 24, spans)
        self.assertEqual([sound.Placed(Path("take"), 0.0, 0.0, 4.0)], pieces)
        self.assertEqual({0: 0.0, 1: 1.3, 2: 2.6}, {i: round(t, 6) for i, t in at.items()})

    def test_a_shot_that_outgrows_its_slice_starts_a_new_piece(self):
        spans = {"s0": ("take", 0.0, 1.3), "s1": ("take", 1.3, 2.6)}
        scenes = self.scenes([1.75, 1.3])  # a staged action held the first shot longer than its words
        starts = [0, 42, round(3.05 * 24)]
        pieces, _ = remotion_render.voice_pieces(scenes, ["v0", "v1"], starts, 24, spans)
        self.assertEqual([(0.0, 0.0, 1.3), (1.75, 1.3, 2.6)], [(p.at, p.start, p.end) for p in pieces])

    def test_a_voice_lead_starts_before_its_picture_but_never_over_the_voice_before(self):
        scenes = [{"id": "a", "duration": 2.0, "words": [[.1, 1.0, "One."]]},
                  {"id": "card", "duration": 2.25, "card": {"chapter": True}},
                  {"id": "b", "duration": 3.0, "words": [[.2, 1.0, "Two."]], "voice_lead": .3}]
        starts = [0, 48, 102, 174]
        pieces, at = remotion_render.voice_pieces(scenes, ["va", None, "vb"], starts, 24)
        self.assertAlmostEqual(4.25 - .3, at[2])
        scenes[0]["words"] = [[.1, 1.95, "One."]]  # a line that runs to its cut, and a short card: the lead
        scenes[1]["duration"] = .125              # stops clear of the voice before it
        starts = [0, 48, 51, 123]
        _, at = remotion_render.voice_pieces(scenes, ["va", None, "vb"], starts, 24)
        self.assertAlmostEqual(1.95 + remotion_render.LEAD_CLEAR, at[2])


class MixTests(unittest.TestCase):
    def test_overlapping_beds_crossfade_instead_of_stepping(self):
        rate = 48000
        with tempfile.TemporaryDirectory() as folder:
            loud, soft = Path(folder) / "loud.wav", Path(folder) / "soft.wav"
            # Two scenes' beds of one continuous tone at different levels, each running JOIN past its scene.
            narration.write_pcm(loud, tone(1 + sound.JOIN, rate, 16000, 300, math.pi / 2), rate)
            narration.write_pcm(soft, tone(1, rate, 4000, 300, math.pi / 2), rate)  # the cut is on a peak
            joined = sound.place("ffmpeg", [sound.Placed(loud, 0, 0, 1 + sound.JOIN, fade=sound.JOIN),
                                            sound.Placed(soft, 1.0, 0, 1.0, fade=sound.JOIN)], 2.0,
                                 Path(folder) / "joined.wav")
            butted = Path(folder) / "butted.wav"
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(loud), "-i", str(soft), "-filter_complex",
                            f"[0:a]atrim=end={1:.6f}[a];[a][1:a]concat=n=2:v=0:a=1", "-c:a", "pcm_f32le",
                            str(butted)], check=True)
            smooth = quality_gate.read_audio("ffmpeg", joined)
            hard = quality_gate.read_audio("ffmpeg", butted)
        self.assertAlmostEqual(2.0, len(smooth[0]) / rate, places=3)
        self.assertLess(jump_at(*smooth, 1.0), .03)
        self.assertGreater(jump_at(*hard, 1.0), .3)  # the same level change glued at the cut is a step

    def test_every_placed_sound_fades_in_and_out(self):
        rate = 48000
        with tempfile.TemporaryDirectory() as folder:
            hit = Path(folder) / "hit.wav"
            narration.write_pcm(hit, [20000] * round(.2 * rate), rate)  # a sound that starts and stops on a step
            out = sound.place("ffmpeg", [sound.Placed(hit, .5, gain=.9)], 1.0, Path(folder) / "out.wav")
            samples, _ = quality_gate.read_audio("ffmpeg", out)
        steps = max(abs(b - a) for a, b in zip(samples, samples[1:]))
        self.assertLess(steps, .55 / (sound.EDGE_FADE * rate) * 1.5)
        self.assertAlmostEqual(.55, max(samples), delta=.01)

    def test_the_whole_episode_mixes_once_with_no_steps_at_cuts(self):
        with tempfile.TemporaryDirectory() as folder, \
                mock.patch.dict(os.environ, {"SOUND_EFFECTS": "0"}), \
                mock.patch.object(sound, "MUSIC_DIR", Path(folder) / "no-music"):
            work = Path(folder)
            take, words, length = take_of(work, [6, 3])
            firsts = [0, 2, 4, 6]
            cuts = narration.snap_cuts(take, narration.cut_times(words, firsts, length))
            paths = [work / f"voice-{i}.wav" for i in range(4)]
            narration.slice_audio("ffmpeg", take, cuts, paths)
            scenes = []
            for i, shot_words in enumerate(narration.slice_words(words, firsts, cuts)):
                scenes.append({"id": f"s{i}", "duration": cuts[i + 1] - cuts[i] + (.6 if i in (2, 3) else 0),
                               "words": shot_words, "narration": "words", "setting": {"id": "plain"}})
            scenes[1]["music"], scenes[2]["music"] = "low", "swell"  # the bed's level changes from shot to shot
            scenes.insert(3, {"id": "card", "duration": 2.0, "card": {"chapter": True, "title": "Two"}})
            scenes[4]["voice_lead"] = .3
            spans = {f"s{i}": (take, cuts[i], cuts[i + 1]) for i in range(4)}
            episode = {"title": "Mix", "fps": 24, "scenes": scenes}
            mixed = remotion_render.mix_episode_audio(episode, [paths[0], paths[1], paths[2], None, paths[3]], work,
                                                      "ffmpeg", spans=spans)
            record = json.loads((work / "audio.json").read_text())
            audio = quality_gate.read_audio("ffmpeg", mixed)
            voice = quality_gate.read_audio("ffmpeg", work / "voice.wav")
        self.assertEqual([], quality_gate.clicks(audio, record["cuts"]))
        for cut in record["cuts"]:
            self.assertLess(jump_at(*audio, cut), .05, f"step at {cut}")
        # The voice of the first line plays whole from 0: its third word sits where the take has it, across the cut.
        rate = voice[1]
        onset = next(k for k in range(round(1.3 * rate), len(voice[0])) if abs(voice[0][k]) > .05) / rate
        self.assertAlmostEqual(words[2][0], onset, delta=.002)
        # The second line's voice starts 0.3 s before its picture, over the end of the card.
        self.assertAlmostEqual(record["cuts"][3] - .3 + .425, record["speech"][6][0], delta=.01)


class ClickTests(unittest.TestCase):
    def audio(self, click_at=None, rate=48000):
        samples = [.4 * math.sin(2 * math.pi * 180 * i / rate) for i in range(rate)]
        if click_at is not None:
            k = round(click_at * rate)
            samples[k:] = [x + .3 for x in samples[k:k + round(.002 * rate)]] + samples[k + round(.002 * rate):]
        return samples, rate

    def test_a_click_on_a_cut_is_found_and_a_clean_cut_passes(self):
        self.assertEqual([], quality_gate.clicks(self.audio(), [.25, .5, .75]))
        self.assertEqual([.5], quality_gate.clicks(self.audio(.5), [.25, .5, .75]))
        self.assertEqual([], quality_gate.clicks(self.audio(.6), [.25, .5, .75]), "only clicks at cuts count")

    def test_a_voice_pulsing_across_a_cut_is_not_a_click(self):
        samples, rate = self.audio()
        for k in range(round(.4 * rate), round(.6 * rate), 400):  # 120 pulses a second, one of them on the cut
            samples[k] += .2
        self.assertEqual([], quality_gate.clicks((samples, rate), [.5]))
        samples[round(.5 * rate)] += .6
        self.assertEqual([.5], quality_gate.clicks((samples, rate), [.5]))

    def test_the_cli_reads_a_wav_and_fails_on_a_click(self):
        with tempfile.TemporaryDirectory() as folder:
            record = Path(folder) / "episode.json"
            record.write_text(json.dumps({"fps": 24, "scenes": [{"id": "a", "duration": .5}, {"id": "b", "duration": .5}]}))
            for click, expected in ((None, 0), (.5, 1)):
                samples, rate = self.audio(click)
                wav = Path(folder) / "mix.wav"
                narration.write_pcm(wav, [round(x * 32767) for x in samples], rate)
                done = subprocess.run([sys.executable, str(HERE / "quality_gate.py"), "clicks", str(record), str(wav)],
                                      capture_output=True, text=True, cwd=HERE)
                self.assertEqual(expected, done.returncode, done.stdout + done.stderr)
                self.assertEqual([.5] if click else [], json.loads(done.stdout)["clicks"])


class SilenceTests(unittest.TestCase):
    def test_dead_air_over_the_limit_is_reported_outside_the_end_card(self):
        episode = {"fps": 25, "scenes": [
            {"id": "a", "duration": 3.0, "narration": "One two.", "words": [[.2, 1.0, "One"], [1.1, 2.6, "two."]]},
            {"id": "card", "duration": 2.0, "card": {"chapter": True}},
            {"id": "b", "duration": 2.0, "narration": "Three.", "words": [[.1, 1.9, "Three."]]},
            {"id": "end", "duration": 5.0, "card": {"title": "Bye"}}]}
        with mock.patch.dict(os.environ, {"SOUND_EFFECTS": "0"}):
            record = quality_gate.timing(episode)
            self.assertEqual([(2.6, 5.1)], quality_gate.silences(record))
            self.assertIn("from 0:02.6 to 0:05.1 (2.5 s)", quality_gate.silence_warnings(record)[0])
            episode["scenes"][2]["voice_lead"] = 1.2  # the next voice starts over the card: under the limit
            self.assertEqual([], quality_gate.silences(quality_gate.timing(episode)))

    def test_soundbites_effects_and_heard_audio_fill_the_air(self):
        record = {"cuts": [3.0], "speech": [[0.0, 1.0], [6.0, 7.0]], "effects": [[2.0, .5]], "ending": 7.0}
        self.assertEqual([(2.5, 6.0)], quality_gate.silences(record))
        self.assertEqual([], quality_gate.silences(record, heard=[(2.4, 5.0)]))


if __name__ == "__main__":
    unittest.main()
