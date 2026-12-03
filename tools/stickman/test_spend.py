import json
import tempfile
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from unittest.mock import patch

import ai_episode
import spend


class SpendTests(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.ledger = Path(self.folder.name) / "spend.jsonl"
        self.patches = [patch.object(spend, "LEDGER", self.ledger), patch.object(spend, "_budget", 1.0),
                        patch.dict(spend._run, {"cost": 0.0, "calls": 0, "input": 0, "output": 0,
                                                "by_model": spend.defaultdict(lambda: [0, 0, 0, 0.0])})]
        for p in self.patches:
            p.start()

    def tearDown(self):
        for p in reversed(self.patches):
            p.stop()
        self.folder.cleanup()

    def test_list_prices_per_model(self):
        self.assertAlmostEqual(0.01 + 0.50, spend.cost_of("claude-haiku-5-5", 100_000, 1_000_000))
        self.assertAlmostEqual(2.00 + 10.00, spend.cost_of("claude-sonnet-5-5", 1_000_000, 1_000_000))
        self.assertEqual(0, spend.cost_of("nvidia/nemotron", 1_000_000, 1_000_000))

    def test_long_haiku_prompts_cost_more(self):
        self.assertAlmostEqual(200_000 * 0.50 / 1e6, spend.cost_of("claude-haiku-5-5", 200_000, 0))

    def test_calls_add_up_and_reach_the_ledger(self):
        spend.record("claude-haiku-5-5", 10_000, 4_000)
        spend.record("claude-sonnet-5-5", 10_000, 4_000)
        data = spend.summary()
        self.assertEqual(2, data["calls"])
        self.assertAlmostEqual(0.003 + 0.06, data["total_usd"], places=4)
        self.assertEqual(2, len(self.ledger.read_text().splitlines()))

    def test_the_budget_stops_the_next_call(self):
        spend.record("claude-sonnet-5-5", 0, 100_000)  # $1.00
        with self.assertRaises(spend.BudgetExceeded):
            spend.check()

    def test_retry_loops_cannot_swallow_the_budget_stop(self):
        self.assertFalse(issubclass(spend.BudgetExceeded, (ValueError, TimeoutError, KeyError, TypeError)))
        spend.record("claude-sonnet-5-5", 0, 100_000)
        with patch.object(ai_episode, "local_settings", return_value={}):
            with self.assertRaises(spend.BudgetExceeded):
                ai_episode.claude_call("sk-ant-test", "claude-haiku-5-5", "", "Hi", 100)

    def test_totals_by_period(self):
        now = datetime(2026, 12, 1, 18, 0)
        rows = [(now - timedelta(hours=2), 0.10), (now - timedelta(days=3), 0.20), (now - timedelta(days=30), 0.40)]
        self.ledger.write_text("".join(json.dumps({"time": t.isoformat(), "model": "claude-haiku-5-5", "input": 1,
                                                   "output": 1, "cost": c}) + "\n" for t, c in rows))
        totals = spend.totals(now)
        self.assertAlmostEqual(0.10, totals["today"]["claude-haiku-5-5"][1])
        self.assertAlmostEqual(0.30, totals["last 7 days"]["claude-haiku-5-5"][1])
        self.assertAlmostEqual(0.70, totals["all time"]["claude-haiku-5-5"][1])




class CacheCostTests(unittest.TestCase):
    def test_cached_prompt_tokens_bill_at_a_tenth_and_writes_at_a_quarter_more(self):
        import spend
        full = spend.cost_of("claude-sonnet-5-5", 10_000, 0)
        self.assertAlmostEqual(spend.cost_of("claude-sonnet-5-5", 10_000, 0, cache_read=10_000), full * 0.1)
        self.assertAlmostEqual(spend.cost_of("claude-sonnet-5-5", 10_000, 0, cache_written=10_000), full * 1.25)


if __name__ == "__main__":
    unittest.main()
