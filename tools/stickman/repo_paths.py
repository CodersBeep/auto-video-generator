"""Where the repo keeps its settings and caches, also when the code runs from a git worktree.

A worktree has its own copy of the code but none of the untracked files: no `.env`, and no `storage/cache` with the
speech aligner's venv, the narration takes already paid for, or the prepared footage. Renders from a worktree used to
fail unless those were linked in by hand. Here a worktree falls back to the main checkout's `.env` and
`storage/cache` when it has none of its own, so a render finds the keys, the aligner and every cached take.
"""
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


@lru_cache(maxsize=None)
def main_checkout(root=ROOT):
    """The main checkout that a worktree at `root` belongs to, or `root` itself (also when there is no git at all).

    A worktree's `.git` is a file "gitdir: <main>/.git/worktrees/<name>", whose `commondir` names the main `.git`."""
    marker = Path(root) / ".git"
    if not marker.is_file():
        return Path(root)
    try:
        line = marker.read_text(encoding="utf-8").strip()
        if not line.startswith("gitdir:"):
            return Path(root)
        gitdir = Path(line.split(":", 1)[1].strip())
        if not gitdir.is_absolute():
            gitdir = (Path(root) / gitdir).resolve()
        common = gitdir
        if (gitdir / "commondir").is_file():
            common = (gitdir / (gitdir / "commondir").read_text(encoding="utf-8").strip()).resolve()
        main = common.parent if common.name == ".git" else None
    except OSError:
        return Path(root)
    return main if main and main.is_dir() and main != Path(root) else Path(root)


def env_file(root=ROOT):
    """The `.env` to read: this checkout's, or the main checkout's when a worktree has none."""
    own = Path(root) / ".env"
    if own.is_file():
        return own
    shared = main_checkout(root) / ".env"
    return shared if shared.is_file() else own


def cache_root(root=ROOT):
    """`storage/cache`: this checkout's, or the main checkout's when a worktree has not made its own."""
    own = Path(root) / "storage" / "cache"
    if own.is_dir():
        return own
    shared = main_checkout(root) / "storage" / "cache"
    return shared if shared.is_dir() else own


ENV_FILE = env_file()
CACHE_ROOT = cache_root()
