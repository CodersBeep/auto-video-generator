import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import eleven_narration


def alignment(text):
    return {"characters": list(text),
            "character_start_times_seconds": [i / 10 for i in range(len(text))],
            "character_end_times_seconds": [(i + 1) / 10 for i in range(len(text))]}


class ElevenNarrationTests(unittest.TestCase):
    def test_aligns_hindi_words_without_including_audio_tags(self):
        timings = eleven_narration.word_boundaries(alignment("[quietly] फिर क्या हुआ?"))
        self.assertEqual([[1.0, 1.3, "फिर"], [1.4, 1.8, "क्या"], [1.9, 2.3, "हुआ?"]], timings)

    def test_one_timed_request_preserves_a_whole_spoken_beat(self):
        text = "वह रुक गई। फिर क्या हुआ?"
        result = {"audio_base64": "bXAz", "alignment": None, "normalized_alignment": alignment(text)}
        with tempfile.TemporaryDirectory() as temp, patch.object(eleven_narration, "urlopen") as send:
            send.return_value.__enter__.return_value.read.return_value = json.dumps(result).encode("utf-8")
            output = Path(temp) / "voice.mp3"
            words = eleven_narration.synthesize("key", "voice", text, output, language="hi", direction="quietly")
            self.assertEqual(output.read_bytes(), b"mp3")
        self.assertEqual(["वह", "रुक", "गई।", "फिर", "क्या", "हुआ?"], [word[2] for word in words])
        send.assert_called_once()
        request = send.call_args.args[0]
        self.assertTrue(request.full_url.endswith("/voice/with-timestamps"))
        self.assertEqual({"text": f"[quietly] {text}", "model_id": "eleven_v3",
                          "language_code": "hi", "voice_settings": {"stability": 0.5}}, json.loads(request.data))
