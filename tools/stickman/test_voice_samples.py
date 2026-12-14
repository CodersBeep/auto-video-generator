"""voice_samples.py reads the same four lines in each delivery, and the dry run makes no request."""
import io
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import mock

import voice_samples


class VoiceSamplesTest(unittest.TestCase):
    def test_dry_run_makes_no_request(self):
        synthesize = mock.Mock()
        with redirect_stdout(io.StringIO()) as out:
            voice_samples.main(["--dry-run"], synthesize=synthesize)
        synthesize.assert_not_called()
        self.assertIn("speed 0.95", out.getvalue())

    def test_each_delivery_reads_the_same_lines_into_its_own_file(self):
        synthesize, run = mock.Mock(return_value=b"pcm"), mock.Mock()
        with TemporaryDirectory() as folder, redirect_stdout(io.StringIO()), \
                mock.patch.object(voice_samples.google_tts, "voice_and_style", return_value=("Sulafat", "Today:")):
            voice_samples.main(["--out", folder], synthesize=synthesize, run=run)
        texts = {call.args[0] for call in synthesize.call_args_list}
        self.assertEqual(1, len(texts))
        self.assertIn("13 days", texts.pop())
        self.assertEqual([("Sulafat", "Today:", None), ("Sulafat", voice_samples.CONVERSATIONAL_STYLE, 0.95),
                          ("Sulafat", voice_samples.CONVERSATIONAL_STYLE, None),
                          ("Aoede", voice_samples.CONVERSATIONAL_STYLE, None)],
                         [(c.kwargs["voice"], c.kwargs["style"], c.kwargs["rate"]) for c in synthesize.call_args_list])
        names = [Path(call.args[0][-1]).name for call in run.call_args_list]
        self.assertEqual(["conversational-baseline.wav", "conversational-sulafat-new-095.wav",
                          "conversational-sulafat-new-100.wav", "conversational-aoede-new-100.wav"], names)


if __name__ == "__main__":
    unittest.main()
