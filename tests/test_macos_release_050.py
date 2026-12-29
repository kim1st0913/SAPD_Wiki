"""0.5.0 image checks without staging an App or touching the user's Runtime."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from scripts import build_zip_bundle as builder
from scripts import verify_mac_dmg_artifacts as verifier
from scripts.run_local_server import BundleRuntime, projection_api

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = ROOT / "apps/macos/SAPDWiki/script"


class MacReleaseTests(unittest.TestCase):
    def test_release_lookup_follows_package_version_and_explicit_directory(self):
        args = ("0.5.0", "20261227-123456Z", "arm64", "no-license")
        name = "SAPD-Wiki-0.5.0-no-license-20261227-123456Z-mac-arm64.dmg"
        with patch.dict(os.environ, {}, clear=True):
            expected = Path("0.5.0/no-license") / name
            self.assertEqual(verifier.artifact_path(*args), verifier.MAC_ROOT / "dist/releases" / expected)
            os.environ["SAPD_WIKI_DIST_DIR"] = "/example/different dist"
            self.assertEqual(verifier.artifact_path(*args), Path("/example/different dist/releases") / expected)
            os.environ["SAPD_WIKI_RELEASES_DIR"] = "/example/archive"
            self.assertEqual(verifier.artifact_path(*args), Path("/example/archive") / expected)

    def test_release_does_not_accept_a_private_seed_or_duplicate_user_folder(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        foreign = root / "customer"
        foreign.mkdir()
        for name in ("SAPD_WIKI_MATURITY_REPORT_SEED", "SAPD_WIKI_MATURITY_REPORT_SEED_ARTIFACT"):
            # Exercise only the argument checks. Do not run any build commands.
            prefix = (SCRIPTS / "package_dmg.sh").read_text().split("normalize_variant() {", 1)[0]
            result = subprocess.run(["bash", "-c", prefix + "\nexit 99"], capture_output=True, text=True,
                                    env={"PATH": os.environ["PATH"], name: str(foreign),
                                         "SAPD_WIKI_INTERNAL_PACKAGE_LOCK_HELD": "1"})
            self.assertIn("rejects external maturity report seeds", result.stderr)
            self.assertEqual(result.returncode, 1)
        for directory, names in {"app": ["frontend-dist", "maturity-reports"], "config": ["app-config.json"],
               "logs": [".gitkeep"], "diagnostics": [".gitkeep", "export-user-notes.command", "export-diagnostics.command"],
               "data/base": ["base-manifest.json", "sapd_wiki_base.sqlite3", "sapd_content_assets.sqlite3",
                             "oi038-reviewed-roles.json"], "data/user": ["sapd_wiki_user.sqlite3", "private-report.json"]}.items():
            (root / directory).mkdir(parents=True)
            for name in names:
                (root / directory / name).touch()
        with self.assertRaisesRegex(RuntimeError, "data/user"):
            verifier._verify_mac_release_contents(root, {})

    def test_missing_and_damaged_example_leave_local_projects_and_history_available(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        artifact = "maturity-report-" + "a" * 20 + "-demo-050"
        report = root / "app/maturity-reports/demo-project-002/artifacts" / artifact / "report.json"
        report.parent.mkdir(parents=True)
        runtime = BundleRuntime.__new__(BundleRuntime)
        runtime.root = root
        runtime.manifest = {"platform": "mac-arm64", "app_version": "0.5.0",
                            "package": {"maturity_example": {"artifact": artifact, "sha256": "0" * 64}}}
        request = {"project": {"id": "demo-project-002"}, "reportId": "example", "artifactId": artifact,
                   "inputHash": "input", "resultHash": "result", "format": "html"}
        for body in (None, b"corrupt"):
            with self.subTest(body=body):
                if body is not None:
                    report.write_bytes(body)
                fixed = {"project": {"id": "demo-project-002", "fixedExample": True, "readOnly": True},
                         "result": {"calculationRun": {"inputHash": "input", "resultHash": "result"}},
                         "report": {"stale": True}}
                own = {"project": {"id": "own", "revision": 7}, "report": {"id": "untouched"}}
                workspace = {"persistence": "local_sqlite", "projectDetails": {"demo-project-002": fixed, "own": own}}
                before = json.dumps(own)
                runtime.attach_fixed_maturity_report(workspace)
                self.assertIsNone(fixed["report"])
                self.assertIn("固定示例报告", fixed["reportDiagnostic"])
                self.assertEqual(json.dumps(workspace["projectDetails"]["own"]), before)
                with self.assertRaises(ValueError):
                    runtime.fixed_maturity_report(detail=fixed)
                with self.assertRaises(ValueError):
                    runtime.export_fixed_maturity_report(request)
                self.assertEqual(report.read_bytes() if report.exists() else None, body)

    def test_fixed_example_is_reproducible_and_never_replaces_or_selects_an_old_report(self):
        from sapd_wiki.maturity import build_maturity_workspace

        frontend = ROOT / "frontend/capability-browser"
        root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        files = builder.build_mac_demo_seed(frontend)
        self.assertEqual(files, builder.build_mac_demo_seed(frontend))
        self.assertEqual(len(files), 4)
        seed = root / "app/maturity-reports"
        for name, content in files.items():
            path = seed / name
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_bytes(content)
        report_path = next(seed.rglob("report.json"))
        builder.verify_mac_demo_seed(root, files)
        historical = root / "data/user/maturity-reports/demo-project-002/manifest.json"
        historical.parent.mkdir(parents=True)
        historical.write_bytes(b"previous")
        runtime = SimpleNamespace(root=root, manifest={"app_version": "0.5.0", "platform": "mac-arm64",
            "package": {"maturity_example": {"artifact": report_path.parent.name,
                                              "sha256": hashlib.sha256(report_path.read_bytes()).hexdigest()}}})
        details = build_maturity_workspace(
            json.loads((frontend / "public/data/capability-workbench.json").read_bytes()), project_profile="delivery"
        )["projectDetails"]
        completed = details["demo-project-002"]
        completed["project"].update(fixedExample=True, readOnly=True)
        report = BundleRuntime.fixed_maturity_report(runtime, detail=completed)
        self.assertTrue(report["formal"])
        self.assertIn("固定示例", report["html"])
        self.assertEqual(len(report["reportModel"]["narrativeFields"]), 4)
        self.assertIsNone(BundleRuntime.fixed_maturity_report(runtime, detail=details["demo-project-001"]))
        run = completed["result"]["calculationRun"]
        selector = {"input_hash": run["inputHash"], "result_hash": run["resultHash"]}
        self.assertEqual(BundleRuntime.fixed_maturity_report(runtime, **selector)["id"], report["id"])
        self.assertIsNone(BundleRuntime.fixed_maturity_report(runtime, **selector, artifact_id="legacy"))
        self.assertIsNone(BundleRuntime.fixed_maturity_report(runtime, input_hash="old", result_hash=run["resultHash"]))
        self.assertEqual(historical.read_bytes(), b"previous")
        runtime.fixed_maturity_report = BundleRuntime.fixed_maturity_report.__get__(runtime)
        request = {"project": {"id": "demo-project-002", "name": "../../fake"},
                   "format": "html", "reportId": report["id"], "artifactId": report_path.parent.name,
                   "inputHash": run["inputHash"], "resultHash": run["resultHash"],
                   "html": "forged", "outputPath": str(root / "fake.html")}
        with patch.object(projection_api, "USER_EXPORT_DIR", root / "export"):
            for key in ("inputHash", "resultHash", "reportId", "artifactId", "format"):
                denied = BundleRuntime.export_fixed_maturity_report(runtime, {**request, key: "wrong"})
                self.assertFalse(denied["ok"])
            self.assertFalse((root / "export").exists())
            for fmt in ("html", "markdown"):
                saved = BundleRuntime.export_fixed_maturity_report(runtime, {**request, "format": fmt})
                self.assertTrue(saved["ok"])
                output = Path(saved["outputPath"])
                self.assertEqual(output.parent.parent, root / "export/maturity-reports")
                self.assertNotIn("fake", output.name)
                self.assertEqual(output.read_text(), report[fmt])
            self.assertFalse((root / "fake.html").exists())
        private = seed / "extra.html"
        private.write_bytes(b"private")
        with self.assertRaises(ValueError):
            builder.verify_mac_demo_seed(root, files)
        private.unlink()
        report_path.write_bytes(b"replaced")
        runtime.manifest["package"]["maturity_example"]["sha256"] = hashlib.sha256(b"replaced").hexdigest()
        with self.assertRaises(ValueError):
            builder.verify_mac_demo_seed(root, files)
        with self.assertRaises(ValueError):
            BundleRuntime.fixed_maturity_report(runtime, detail=completed)
