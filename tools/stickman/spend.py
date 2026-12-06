"""What the Claude calls cost: per call, per video, and in total.

Every Claude call records its tokens here (ai_episode.claude_call). A run's total is printed and saved beside the
video as <video>.cost.json, every call is appended to storage/cache/api-spend.jsonl, and a video stops once its
calls pass VIDEO_BUDGET_USD (default $1.00) so a retry loop cannot keep spending.

    python3 tools/stickman/spend.py          # today, the last 7 days and all time, by model

Prices are Anthropic's list prices per million tokens (input, output), thinking included in output. Models not
listed (NVIDIA NIM's free tier) are recorded at $0. The Anthropic Console's usage page is the bill of record;
these figures are estimates that should match it closely.
"""
import json
import sys
import threading
from collections import defaultdict
from datetime import datetime, timedelta
from pathlib import Path

LEDGER = Path(__file__).resolve().parents[2] / "storage" / "cache" / "api-spend.jsonl"
DEFAULT_BUDGET = 1.00
# (input, output) dollars per million tokens. Haiku 5.5 doubles past 100K prompt tokens ($0.50 / $2.50).
PRICES = {
    "claude-haiku-5-5": (0.10, 0.50),
    "claude-sonnet-5-5": (2.00, 10.00),
    "claude-opus-5-5": (4.00, 20.00),
}
LONG_PROMPT = {"claude-haiku-5-5": (100_000, (0.50, 2.50))}


class BudgetExceeded(Exception):
    """A video's model calls passed its budget. Deliberately not a ValueError, so retry loops cannot swallow it."""


_lock = threading.Lock()
_run = {"cost": 0.0, "calls": 0, "input": 0, "output": 0, "by_model": defaultdict(lambda: [0, 0, 0, 0.0])}
_budget = None


def budget():
    global _budget
    if _budget is None:
        import ai_episode
        _budget = float(ai_episode.local_settings().get("VIDEO_BUDGET_USD", "") or DEFAULT_BUDGET)
    return _budget


def cost_of(model, input_tokens, output_tokens, cache_written=0, cache_read=0):
    """Dollars for one call. input_tokens counts the whole prompt; of it, cache_written tokens bill at 1.25x the
    input price and cache_read tokens at 0.1x."""
    price_in, price_out = PRICES.get(model, (0.0, 0.0))
    if model in LONG_PROMPT and input_tokens > LONG_PROMPT[model][0]:
        price_in, price_out = LONG_PROMPT[model][1]
    plain = input_tokens - cache_written - cache_read
    prompt = plain * price_in + cache_written * price_in * 1.25 + cache_read * price_in * 0.1
    return (prompt + output_tokens * price_out) / 1_000_000


def check():
    """Raise BudgetExceeded before a call if this video has already spent its budget."""
    if _run["cost"] >= budget():
        raise BudgetExceeded(f"This video's model calls cost ${_run['cost']:.2f}, past the ${budget():.2f} budget "
                             f"(VIDEO_BUDGET_USD in .env). Stopped to avoid further spend.")


def record(model, input_tokens, output_tokens, purpose="", cache_written=0, cache_read=0):
    """Add one call's tokens to this run and the ledger; returns its cost."""
    cost = cost_of(model, input_tokens, output_tokens, cache_written, cache_read)
    entry = {"time": datetime.now().isoformat(timespec="seconds"), "model": model, "input": input_tokens,
             "output": output_tokens, "cost": round(cost, 6), **({"purpose": purpose} if purpose else {})}
    with _lock:
        _run["cost"] += cost
        _run["calls"] += 1
        _run["input"] += input_tokens
        _run["output"] += output_tokens
        line = _run["by_model"][model]
        line[0] += 1
        line[1] += input_tokens
        line[2] += output_tokens
        line[3] += cost
        try:
            LEDGER.parent.mkdir(parents=True, exist_ok=True)
            with LEDGER.open("a", encoding="utf-8") as ledger:
                ledger.write(json.dumps(entry) + "\n")
        except OSError:
            pass  # the ledger is a convenience; never fail a video over it
    return cost


def charge(cost, purpose="image"):
    """Count a non-token cost (one generated image) against this video's budget. False, and nothing counted,
    when it would pass VIDEO_BUDGET_USD."""
    with _lock:
        if _run["cost"] + cost > budget():
            return False
        _run["cost"] += cost
        _run["calls"] += 1
        _run["by_model"]["images"][0] += 1
        _run["by_model"]["images"][3] += cost
    return True


def summary():
    """This run's spend as a dict (for <video>.cost.json)."""
    with _lock:
        return {"total_usd": round(_run["cost"], 4), "calls": _run["calls"], "input_tokens": _run["input"],
                "output_tokens": _run["output"], "budget_usd": budget(),
                "by_model": {model: {"calls": c, "input_tokens": i, "output_tokens": o, "usd": round(usd, 4)}
                             for model, (c, i, o, usd) in _run["by_model"].items()}}


def report(path=None):
    """Print this run's spend, and save it beside the video when a path is given."""
    data = summary()
    if not data["calls"]:
        return
    parts = ", ".join(f"{model} ${d['usd']:.3f} ({d['calls']} calls)" for model, d in data["by_model"].items())
    print(f"Model spend for this video: ${data['total_usd']:.3f} of ${data['budget_usd']:.2f} budget: {parts}",
          flush=True)
    if path:
        Path(path).write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def totals(now=None):
    """Spend from the ledger: {period: {model: [calls, usd]}} for today, the last 7 days and all time."""
    now = now or datetime.now()
    periods = {"today": now.replace(hour=0, minute=0, second=0, microsecond=0),
               "last 7 days": now - timedelta(days=7), "all time": datetime.min}
    out = {name: defaultdict(lambda: [0, 0.0]) for name in periods}
    if LEDGER.exists():
        for line in LEDGER.read_text(encoding="utf-8").splitlines():
            try:
                entry = json.loads(line)
                when = datetime.fromisoformat(entry["time"])
            except (ValueError, KeyError):
                continue
            for name, since in periods.items():
                if when >= since:
                    out[name][entry["model"]][0] += 1
                    out[name][entry["model"]][1] += entry["cost"]
    return out


def main():
    for name, models in totals().items():
        total = sum(usd for _, usd in models.values())
        detail = ", ".join(f"{model} ${usd:.3f} ({calls} calls)" for model, (calls, usd) in sorted(models.items()))
        print(f"{name:>12}: ${total:.3f}" + (f"  [{detail}]" if detail else ""))
    print(f"Ledger: {LEDGER}" if LEDGER.exists() else "No Claude calls recorded yet.")


if __name__ == "__main__":
    sys.exit(main())
