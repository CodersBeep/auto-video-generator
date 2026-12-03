"""Warnings from recoverable quality steps in a preview run."""

warnings = []


def warn(message):
    warnings.append(message)
    print(f"Quality warning: {message}", flush=True)
