import tempfile
import unittest
from pathlib import Path

import repo_paths


class WorktreeTest(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        base = Path(self.folder.name)
        self.main = base / "main"
        self.tree = base / "tree"
        (self.main / ".git" / "worktrees" / "tree").mkdir(parents=True)
        (self.main / ".git" / "worktrees" / "tree" / "commondir").write_text("../..\n")
        (self.main / "storage" / "cache" / "align-venv").mkdir(parents=True)
        (self.main / ".env").write_text("GOOGLE_CLOUD_PROJECT=x\n")
        self.tree.mkdir()
        (self.tree / ".git").write_text(f"gitdir: {self.main / '.git' / 'worktrees' / 'tree'}\n")
        repo_paths.main_checkout.cache_clear()

    def tearDown(self):
        repo_paths.main_checkout.cache_clear()
        self.folder.cleanup()

    def test_a_worktree_uses_the_main_checkouts_env_and_cache(self):
        self.assertEqual(repo_paths.main_checkout(self.tree), self.main.resolve())
        self.assertEqual(repo_paths.env_file(self.tree), self.main.resolve() / ".env")
        self.assertEqual(repo_paths.cache_root(self.tree), self.main.resolve() / "storage" / "cache")

    def test_a_worktree_with_its_own_files_keeps_them(self):
        (self.tree / ".env").write_text("A=1\n")
        (self.tree / "storage" / "cache").mkdir(parents=True)
        self.assertEqual(repo_paths.env_file(self.tree), self.tree / ".env")
        self.assertEqual(repo_paths.cache_root(self.tree), self.tree / "storage" / "cache")

    def test_the_main_checkout_and_a_copy_without_git_use_their_own(self):
        self.assertEqual(repo_paths.main_checkout(self.main), self.main)
        plain = Path(self.folder.name) / "plain"
        plain.mkdir()
        self.assertEqual(repo_paths.main_checkout(plain), plain)
        self.assertEqual(repo_paths.cache_root(plain), plain / "storage" / "cache")


if __name__ == "__main__":
    unittest.main()
