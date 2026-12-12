"""Keep local-only inputs out of both normal adds and the public index."""

import subprocess
import tempfile
import unittest
from pathlib import Path

from scripts.check_github_data_boundary import PROJECT_ROOT, is_forbidden


class GitHubDataBoundaryTests(unittest.TestCase):
    def test_local_paths_are_ignored_and_rejected_by_the_index_check(self):
        paths = [
            "data/user/maturity-reports/example.html",
            "data/user/maturity-reports/example.md",
            "data/user/maturity-reports/example.json",
            "data/user/state.sqlite3-wal",
            "data/import/example.csv",
            "data/mcp/control.json",
            ".handoff/round-1/brief.md",
            "artifacts/review/notes.md",
            "docs/05-archive/current-state-history/local/snapshot.md",
            "docs/05-archive/progress-history/local/changes.md",
            "frontend/capability-browser/generated/branchOfficeBasemap.drawio",
            "frontend/capability-browser/generated/branchOfficeBasemap.svg",
        ]
        # Test repository rules independently of the developer's global excludes.
        with tempfile.TemporaryDirectory() as tmp:
            subprocess.run(["git", "init", "-q"], cwd=tmp, check=True)
            (Path(tmp) / ".gitignore").write_bytes((PROJECT_ROOT / ".gitignore").read_bytes())
            ignored = subprocess.run(
                ["git", "-c", "core.excludesFile=", "check-ignore", "--no-index", "--stdin"],
                cwd=tmp, input="\n".join(paths) + "\n", text=True, check=True, capture_output=True,
            )
            self.assertEqual(set(ignored.stdout.splitlines()), set(paths))
        for path in paths:
            with self.subTest(path=path):
                self.assertTrue(is_forbidden(path))

    def test_similarly_named_sources_are_allowed(self):
        for path in (
            "scripts/check_github_data_boundary.py",
            "tests/mcp/test_method_unit_content.py",
            "frontend/capability-browser/generated/environmentBasemap.svg",
            "frontend/capability-browser/public/data/.gitkeep",
            "docs/01-architecture/contracts/mcp/control/README.md",
        ):
            with self.subTest(path=path):
                self.assertFalse(is_forbidden(path))
