"""Tests time narration at the default pace, whatever voice speed this machine's .env was calibrated to."""
import os

import narration

for _key in ("NARRATION_WPM", "NARRATION_SENTENCE_PAUSE", "NARRATION_LINE_GAP"):
    os.environ.setdefault(_key, str(narration.DEFAULTS[_key]))
