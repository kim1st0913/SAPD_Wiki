"""Opt in with a confirmed source copy. Assembles only a disposable macOS placeholder."""
from __future__ import annotations

from contextlib import closing
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest

from scripts.check_bundle_runtime import MAC_DEMO_FILES, check_bundle, sha256_file
from scripts.build_zip_bundle import tree_sha256

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = os.environ.get("SAPD_CONFIRMED_050_ROOT")


@unittest.skipUnless(FIXTURE, "requires an isolated copy of the approved data")
class MacProjectionTests(unittest.TestCase):
    def test_confirmed_placeholder_excludes_demo_and_refuses_resealed_or_mixed_resources(self):
        source = Path(FIXTURE).resolve(strict=True)
        parent = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        inputs = source / "data/database"
        command = [sys.executable, "-B", ROOT / "scripts/build_zip_bundle.py", "--allow-placeholder",
                   "--base-db", inputs / "sapd_wiki.sqlite3", "--content-asset-db", inputs / "sapd_content_assets.sqlite3",
                   "--platform", "mac-arm64", "--app-version", "0.5.0", "--bundle-version", "0.5.0",
                   "--frontend-dist", source / "frontend/capability-browser", "--output-dir", parent]
        result = subprocess.run(command, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        root = parent / "SAPD-Wiki-v0.5.0-mac-arm64"
        base, frontend = root / "data/base", root / "app/frontend-dist"
        path = base / "base-manifest.json"
        manifest = json.loads(path.read_bytes())
        self.assertEqual(manifest["base_database"]["schema_version"], "content-query-schema-v1")
        self.assertEqual(manifest["base_database"]["data_version"], manifest["knowledge_version"])
        self.assertFalse([p for p in frontend.rglob("*") if p.name.casefold() in MAC_DEMO_FILES])
        user = root / "data/user/sapd_wiki_user.sqlite3"
        before = sha256_file(user)
        self.assertTrue(check_bundle(root, read_only=True)["ok"])

        def reject():
            checked = check_bundle(root, create_user=True)
            self.assertFalse(checked["ok"])
            self.assertTrue(any(r["name"] == "database_projection_valid" and not r["ok"] for r in checked["checks"]))
            self.assertEqual(sha256_file(user), before)

        for name in MAC_DEMO_FILES:
            demo = frontend / "components" / name
            demo.write_bytes(b"superseded")
            reject()
            demo.unlink()
        for file in (base / "oi038-reviewed-roles.json", base / "sapd_content_assets.sqlite3"):
            with self.subTest(file=file.name):
                size = file.stat().st_size
                with file.open("ab") as handle:
                    handle.write(b" ")
                reject()
                with file.open("r+b") as handle:
                    handle.truncate(size)
        lifecycle = frontend / "public/data/lifecycle-knowledge.json"
        original = lifecycle.read_bytes()
        payload = json.loads(original)
        stages = payload["application_security_development"]["processes"]
        stages[0]["main_activities"].extend(stages[0]["main_activities"][:1] * 7)
        lifecycle.write_text(json.dumps(payload, ensure_ascii=False))
        original_manifest = path.read_bytes()
        manifest["frontend"]["runtime_sha256"] = tree_sha256(frontend)[0]
        path.write_text(json.dumps(manifest))
        reject()
        lifecycle.write_bytes(original)
        path.write_bytes(original_manifest)
        self.assertTrue(check_bundle(root, read_only=True)["ok"])
        query = base / "sapd_wiki_base.sqlite3"
        with closing(sqlite3.connect(query)) as db, db:
            db.execute("PRAGMA user_version=9")
        manifest = json.loads(original_manifest)
        digest = sha256_file(query)
        manifest["base_database"]["sha256"] = digest
        manifest["knowledge_version"] = manifest["base_database"]["data_version"] = "base-" + digest[:16]
        path.write_text(json.dumps(manifest))
        self.assertFalse(check_bundle(root)["ok"])
        reject()
