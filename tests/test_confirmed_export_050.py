"""Read-only export checks. Set SAPD_CONFIRMED_050_ROOT to a copy of the release for integration tests."""
from __future__ import annotations

from contextlib import closing, redirect_stderr, redirect_stdout
import io
import json
import os
from pathlib import Path
import shutil
import sqlite3
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from sapd_wiki import cli, confirmed_export_050 as confirmed, exports, reconciled_sources
from sapd_wiki.measure_registration import REGISTER
from sapd_wiki.source_files import sha256_file
from scripts import build_zip_bundle
from scripts.check_bundle_runtime import check_bundle, check_database_projection


COMMANDS = {
    "maintenance-knowledge": ("maintenance-knowledge.json", 26),
    "lifecycle-knowledge": ("lifecycle-knowledge.json", 1),
    "shared-lookups": ("shared-lookups.json", 1),
    "capability-workbench": ("capability-workbench.json", 1),
    "lifecycle-workbench": ("lifecycle-workbench.json", 1),
    "environment-workbench": ("environment-workbench.json", 1),
    "standard-frameworks-data": ("standards-index.json", 12),
    "frontend-workbenches": (None, 16),
}
FIXTURE = os.environ.get("SAPD_CONFIRMED_050_ROOT")


def run_export(db, name, out):
    primary = COMMANDS.get(name, (None,))[0]
    args = ["--output", str(out / primary)] if primary else ["--output-dir", str(out)]
    error = io.StringIO()
    with redirect_stderr(error), redirect_stdout(io.StringIO()):
        code = cli.main(["--db", str(db), "export-" + name, *args])
    return code, error.getvalue()


class GuardTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory())).resolve()

    def test_registration_and_self_reported_approval_never_authorize_an_export(self):
        db = self.root / confirmed.DB
        db.parent.mkdir(parents=True)
        with closing(sqlite3.connect(db)) as conn, conn:
            conn.execute("CREATE TABLE change_logs(id)")
            conn.executemany("INSERT INTO change_logs VALUES (?)", [(REGISTER + str(i),) for i in range(26)])
        digest = sha256_file(db)
        db.with_name("base-manifest.json").write_text(json.dumps({
            "publication_authorized": True, "knowledge_version": "base-" + digest[:16],
            "base_database": {"sha256": digest},
        }))
        out = self.root / "absent"
        with patch.object(cli, "run_migrations", side_effect=AssertionError("unexpected migration")):
            for name in COMMANDS:
                with self.subTest(name=name):
                    status, message = run_export(db, name, out)
                    self.assertEqual(status, 1, message)
                    self.assertIn("isolated workbook comparison required", message)
                    self.assertFalse(out.exists())
        self.assertEqual(digest, sha256_file(db))
        with self.assertRaisesRegex(ValueError, "isolated candidate"):
            check_database_projection(db, None, structure_only=False)

    def test_output_must_be_fresh_independent_and_not_redirected(self):
        inputs = confirmed.ConfirmedInputs(self.root)
        (self.root / "existing").mkdir()
        (self.root / "alias").symlink_to(self.root, target_is_directory=True)
        for path in ("existing", "alias/new", "data/new", "frontend/new", ".git/new"):
            with self.subTest(path=path), self.assertRaisesRegex(ValueError, "independent"):
                inputs.check_output(self.root / path)
        inputs.check_output(self.root / "new")
        self.assertFalse((self.root / "new").exists())


@unittest.skipUnless(FIXTURE, "requires a full copy of the confirmed December release")
class ConfirmedTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory())).resolve()
        self.inputs = confirmed.ConfirmedInputs(Path(FIXTURE).resolve(strict=True))
        self.db = self.inputs.root / confirmed.DB
        self.asset = self.db.with_name("sapd_content_assets.sqlite3")
        self.frontend = (self.inputs.root / confirmed.DATA).parents[1]

    def test_all_independent_commands_match_approved_files_and_keep_the_database_clean(self):
        pins = self.inputs.projection_hashes()
        with patch.object(cli, "run_migrations", side_effect=AssertionError("unexpected migration")):
            for name, (primary, count) in COMMANDS.items():
                with self.subTest(name=name):
                    target = self.root / name
                    self.assertEqual(run_export(self.db, name, target), (0, ""))
                    files = [p for p in target.rglob("*") if p.is_file()]
                    self.assertEqual(len(files), count)
                    if primary:
                        self.assertTrue((target / primary).is_file())
                    for path in files:
                        self.assertEqual(sha256_file(path), pins[path.relative_to(target).as_posix()])
                    self.assertIsNone(reconciled_sources.confirmed_sources())
        self.assertEqual(sha256_file(self.db), confirmed.QUERY_SHA)
        self.assertEqual(self.inputs.projection_hashes(), pins)
        self.assertFalse(list(self.root.glob(".sapd-export-*")))
        env = json.loads((self.root / "environment-workbench/environment-workbench.json").read_bytes())
        pairs = {(r["sourceId"], r["targetId"]) for r in env["relations"] if r["type"] == "has_measure"}
        paths = [(s["id"], m["id"]) for e in env["environment_scope_tree"] for obj in e["objects"]
                 for link in obj["scope_mappings"] for s in link["services"] for m in s["measures"]]
        self.assertEqual((len(env["relations"]), len(pairs), len(paths), len(set(paths)), len(pairs - set(paths))),
                         (2535, 75, 191, 48, 27))

    def test_wrong_input_sidecar_missing_source_and_resealed_database_blocked(self):
        db = self.root / confirmed.DB
        db.parent.mkdir(parents=True)
        shutil.copyfile(self.db, db)
        dest = self.root / "out"
        status, message = run_export(db, "lifecycle-workbench", dest)
        self.assertEqual(status, 1, message)
        self.assertIn("missing or changed confirmed input", message)
        self.assertFalse(dest.exists())
        with closing(sqlite3.connect(db)) as conn, conn:
            cursor = conn.execute("DELETE FROM source_references WHERE id = "
                                  "(SELECT id FROM source_references WHERE id GLOB ? LIMIT 1)", (REGISTER + "*",))
            self.assertEqual(cursor.rowcount, 1)
        digest = sha256_file(db)
        fake = json.loads(self.db.with_name("base-manifest.json").read_bytes())
        fake["base_database"]["sha256"] = digest
        fake["knowledge_version"] = "base-" + digest[:16]
        db.with_name("base-manifest.json").write_text(json.dumps(fake))
        shutil.copyfile(self.db.with_name(confirmed.REVIEW_FILE), db.with_name(confirmed.REVIEW_FILE))
        status, message = run_export(db, "standard-frameworks-data", dest)
        self.assertEqual(status, 1, message)
        self.assertIn("isolated workbook comparison", message)
        self.assertFalse(dest.exists())
        self.assertEqual(sha256_file(db), digest)
        with self.assertRaisesRegex(ValueError, "isolated candidate"):
            check_database_projection(db, self.asset, structure_only=False)

    def test_runtime_checks_exact_query_and_asset_without_packaging(self):
        identity = check_database_projection(self.db, self.asset, structure_only=False, frontend=self.frontend)
        self.assertEqual(identity.artifact_db_sha256, confirmed.QUERY_SHA)
        self.assertEqual(identity.parent_source_db_sha256, confirmed.PARENT_SHA)
        wrong_asset = self.root / self.asset.name
        wrong_asset.write_bytes(b"not the approved asset")
        with self.assertRaisesRegex(ValueError, "isolated candidate"):
            check_database_projection(self.db, wrong_asset, structure_only=False)

    def test_confirmed_query_requires_same_frontend_before_copy_or_user_initialization(self):
        # Exercise only the gate. No backend, application or ZIP is assembled.
        frontend = self.root / "app/frontend-dist"
        data = frontend / "public/data"
        shutil.copytree(self.frontend / "public/data", data)
        with self.assertRaisesRegex(ValueError, "confirmed frontend required"):
            check_database_projection(self.db, self.asset, structure_only=False)
        with self.assertRaisesRegex(ValueError, "original in packaged frontend"):
            confirmed.verify_bundle_frontend(frontend, packaged=True)
        (data / confirmed.POSTER).unlink()  # The Windows staging exclusion.
        confirmed.verify_bundle_frontend(frontend, packaged=False)
        confirmed.verify_bundle_frontend(frontend, packaged=True)
        path = data / "lifecycle-knowledge.json"
        payload = json.loads(path.read_bytes())
        stage = payload["application_security_development"]["processes"][0]
        stage["main_activities"].extend(stage["main_activities"][:1] * 7)
        path.write_text(json.dumps(payload, ensure_ascii=False))
        args = SimpleNamespace(
            output_dir=self.root / "must-not-exist", bundle_version="0.5.0", platform="mac-arm64",
            base_db=self.db, content_asset_db=self.asset, frontend_dist=frontend,
            backend_binary=self.root / "not-a-backend", backend_executable=None,
            allow_placeholder=False, make_zip=False,
        )
        with patch.object(build_zip_bundle, "_require_new_output", side_effect=AssertionError("reached assembly")):
            with self.assertRaisesRegex(ValueError, "confirmed frontend projection"):
                build_zip_bundle.build_bundle(args)
        self.assertFalse(args.output_dir.exists())
        # Mimic the data/config inputs, with an operator-computed replacement digest.
        base = self.root / "data/base"
        shutil.copytree(self.db.parent, base)
        manifest = base / "base-manifest.json"
        fields = json.loads(manifest.read_text())
        fields["frontend"] = {"runtime_sha256": build_zip_bundle.tree_sha256(frontend)[0]}
        manifest.write_text(json.dumps(fields))
        with patch("scripts.check_bundle_runtime.initialize_user_db", side_effect=AssertionError("unexpected user")):
            checks = check_bundle(self.root, create_user=True)["checks"]
        check = next(c for c in checks if c["name"] == "database_projection_valid")
        self.assertFalse(check["ok"])
        self.assertIn("confirmed frontend projection", check["detail"])
        self.assertFalse((self.root / "data/user").exists())

    def test_wrong_destination_unapproved_commands_and_missing_computed_fields_are_blocked(self):
        out = self.root / "existing"
        out.mkdir()
        sentinel = out / "lifecycle-knowledge.json"
        sentinel.write_bytes(b"prior")
        status, message = run_export(self.db, "lifecycle-knowledge", out)
        self.assertEqual(status, 1, message)
        self.assertIn("fresh independent", message)
        self.assertEqual(sentinel.read_bytes(), b"prior")
        absent = self.root / "absent"
        status, message = run_export(self.db, "items", absent)
        self.assertEqual(status, 1, message)
        self.assertIn("not a confirmed projection command", message)
        self.assertFalse(absent.exists())
        with patch.object(exports, "_scope_catalog_rows_from_xlsx", return_value=[]):
            status, message = run_export(self.db, "maintenance-knowledge", absent)
            self.assertEqual(status, 1, message)
            self.assertIn("scope fields changed", message)
        self.assertFalse(absent.exists())
        self.assertIsNone(reconciled_sources.confirmed_sources())
        self.assertFalse(list(self.root.glob(".sapd-export-*")))
        with closing(cli._export_connection(self.db)) as conn:
            with self.assertRaisesRegex(ValueError, "isolated workbook comparison"):
                reconciled_sources.candidate_input(conn, sheet=reconciled_sources.POLICY)

    def test_changed_ap_activity_dt_service_or_policy_cannot_be_hidden(self):
        content = self.inputs.frontend("lifecycle-knowledge.json").read_bytes()
        payload = json.loads(content)
        confirmed.verify_lifecycle(payload)
        payload["application_security_development"]["processes"][0]["main_activities"][0]["title"] += "!"
        with self.assertRaisesRegex(ValueError, "AP activity"):
            confirmed.verify_lifecycle(payload)
        payload = json.loads(content)
        dt = payload["data_lifecycle"]["processes"]
        next(stage for stage in dt if stage["technical_services"])["technical_services"].pop()
        with self.assertRaisesRegex(ValueError, "DT stage"):
            confirmed.verify_lifecycle(payload)
        payload = json.loads(content)
        dt = payload["data_lifecycle"]["processes"]
        next(stage for stage in dt if stage["data_policy_rows"])["data_policy_rows"][0]["sources"].pop()
        with self.assertRaisesRegex(ValueError, "DT policy"):
            confirmed.verify_lifecycle(payload)
