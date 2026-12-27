"""Desktop startup against isolated databases. No packaged App or persistent profile."""
from __future__ import annotations

from contextlib import closing
import hashlib
import json
import os
from pathlib import Path
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch
from urllib.request import ProxyHandler, build_opener

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from create_user_db import DEFAULT_SCHEMA_VERSION, SCHEMA_SQL, initialize_user_db
from check_bundle_runtime import check_bundle
import run_local_server as desktop


class DesktopStartup(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="desktop-user-")
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name).resolve() / "Runtime"
        for folder in ("app/frontend-dist", "data/base", "data/user", "config", "logs", "diagnostics"):
            (self.root / folder).mkdir(parents=True)
        (self.root / "SAPD-Wiki-Backend").touch()
        db = self.root / "data/base/base.sqlite3"
        with closing(sqlite3.connect(db)) as conn, conn:
            conn.execute("CREATE TABLE content_schema_meta(key TEXT PRIMARY KEY,value TEXT)")
            conn.execute("INSERT INTO content_schema_meta VALUES('base_database_sha256', ?)", ("a" * 64,))
        digest = hashlib.sha256(db.read_bytes()).hexdigest()
        self.user = self.root / "data/user/sapd_wiki_user.sqlite3"
        self.store = self.user.parent / "maturity"
        initialize_user_db(self.user, DEFAULT_SCHEMA_VERSION)
        with closing(sqlite3.connect(self.user)) as conn, conn:
            conn.execute("UPDATE user_meta SET updated_at='2000-01-01'")
            conn.execute("INSERT INTO user_notes(id,target_ref,body) VALUES('n','u:1','preserve')")
        manifest = {
            "platform": "mac-arm64", "app_version": "synthetic", "bundle_type": "test", "build_time": "fixture",
            "base_database": {"file": db.name, "sha256": digest}, "user_database": {"file": self.user.name},
            "parent_source_db_sha256": "a"*64, "knowledge_version": "base-" + digest[:16],
            "projection_contract_version": "sapd-ui-projection-v1", "frontend": {}, "backend": {},
        }
        (db.parent / "base-manifest.json").write_text(json.dumps(manifest))
        self.port = 28719
        self.config = self.root / "config/app-config.json"
        self.options = {"frontend_dist": "app/frontend-dist", "base_database": "data/base/base.sqlite3",
                        "user_database": "data/user/" + self.user.name, "preferred_port": self.port,
                        "fallback_ports": [], "mcp_platform_integration": False}
        self.config.write_text(json.dumps(self.options))
        self.command = [sys.executable, "-B", ROOT / "scripts/run_local_server.py",
                        "--bundle-root", self.root, "--no-browser"]
        self.env = {key: val for key, val in os.environ.items() if not key.startswith("SAPD_MATURITY_")}

    def fingerprint(self):
        with closing(sqlite3.connect(self.user.as_uri() + "?mode=ro", uri=True)) as db:
            return hashlib.sha256(self.user.read_bytes()).hexdigest(), db.execute("SELECT * FROM user_meta ORDER BY key").fetchall()

    def run_entry(self, *args, ok=False, **variables):
        result = subprocess.run(self.command + list(args), timeout=12, capture_output=True, text=True,
                                env={**self.env, **variables})
        self.assertEqual(result.returncode == 0, ok, result.stderr + result.stdout)
        return result

    def launch(self, *args):
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            self.port = sock.getsockname()[1]
        self.config.write_text(json.dumps({**self.options, "preferred_port": self.port}))
        with subprocess.Popen(self.command + list(args), env=self.env, stdout=subprocess.PIPE, stderr=subprocess.PIPE) as server:
            try:
                for _ in range(150):
                    if server.poll() is not None:
                        self.fail(server.communicate())
                    try:
                        with build_opener(ProxyHandler({})).open(f"http://127.0.0.1:{self.port}/api/v1/health", timeout=1) as r:
                            health = json.load(r)
                        self.assertEqual(health["state"]["pid"], server.pid)
                        self.assertEqual(health["data"]["runtime"]["label"], "bundle")
                        return
                    except OSError:
                        time.sleep(0.05)
                self.fail("server did not start")
            finally:
                if server.poll() is None:
                    server.terminate()
                    server.wait(timeout=8)

    def test_check_first_launch_compatibility_restart_leave_existing_user_db_byte_identical(self):
        before = self.fingerprint()
        result = json.loads(self.run_entry("--check-only", ok=True).stdout)
        self.assertEqual(result["maturity_persistence"], "pending_initialization")
        self.assertFalse(self.store.exists())
        self.assertIn("旧项目", result["maturity_compatibility"])
        self.launch("--maturity-compatibility")
        self.assertFalse(self.store.exists())
        self.assertEqual(before, self.fingerprint())
        self.launch()
        self.assertTrue((self.store / "live/maturity-v2.sqlite3").is_file())
        self.assertEqual(before, self.fingerprint())
        self.launch()
        self.assertEqual(before, self.fingerprint())

    def test_existing_empty_or_creation_failure_never_writes_user_database(self):
        before = self.fingerprint()
        self.store.mkdir()
        for args in (("--check-only",), ()):
            self.run_entry(*args)
            self.assertEqual(list(self.store.iterdir()), [])
            self.assertEqual(before, self.fingerprint())
        self.store.rmdir()
        with patch.object(desktop.projection_api.maturity_workspace, "prepare_default_store", side_effect=OSError("test")) as create:
            self.assertEqual(desktop.run_server(self.root, no_browser=True), 2)
            create.assert_called_once_with(self.store)
        self.assertEqual(before, self.fingerprint())
        self.assertFalse(self.store.exists())

    def test_rehearsal_variables_cannot_mount_on_desktop(self):
        before = self.fingerprint()
        rehearsal = self.root / "must-not-create"
        for var in ("SAPD_MATURITY_CANDIDATE_DIR", "SAPD_MATURITY_WORKSPACE_DIR"):
            for config, mode in (({}, []), ({"maturity_persistence_enabled": False}, []), ({}, ["--maturity-compatibility"])):
                self.config.write_text(json.dumps({**self.options, **config}))
                for args in (("--check-only",), ()):
                    with self.subTest(var=var, config=config, mode=mode, args=args):
                        result = self.run_entry(*args, *mode, **{var: str(rehearsal)})
                        self.assertIn("演练", result.stdout + result.stderr)
                        self.assertFalse(rehearsal.exists())
                        self.assertFalse(self.store.exists())
                        self.assertEqual(before, self.fingerprint())

    def test_missing_and_unsupported_schemas_never_initialize_or_downgrade(self):
        for version in ("user_schema_0.2", "user_schema_0.4", "", None):
            with self.subTest(version=version):
                with closing(sqlite3.connect(self.user)) as db, db:
                    db.execute("DELETE FROM user_meta WHERE key='schema_version'")
                    if version is not None:
                        db.execute("INSERT INTO user_meta(key,value) VALUES('schema_version',?)", (version,))
                before = self.fingerprint()
                self.assertFalse(check_bundle(self.root, create_user=True)["ok"])
                self.run_entry("--check-only")
                self.run_entry()
                export = self.run_entry("--export-user-notes")
                self.assertEqual(export.returncode, 2)
                self.assertIn("user_notes_export_error=", export.stderr)
                self.assertNotIn("NameError", export.stderr)
                self.assertFalse(self.store.exists())
                self.assertEqual(before, self.fingerprint())

    def test_optional_tables_are_created_only_for_an_explicit_user_action(self):
        self.user.unlink()
        with closing(sqlite3.connect(self.user)) as db, db:
            db.executescript(SCHEMA_SQL)
            db.execute("INSERT INTO user_meta(key,value) VALUES('schema_version',?)", (DEFAULT_SCHEMA_VERSION,))
        before = self.fingerprint()
        runtime = desktop.BundleRuntime(self.root, desktop.RuntimeLogger(self.root / "logs/runtime.log"))
        self.assertEqual(runtime.list_data_baskets()["data_baskets"], [])
        self.assertEqual(runtime.list_workspaces()["workspaces"], [])
        self.assertEqual(runtime.list_export_profiles()["export_profiles"], [])
        self.assertEqual(before, self.fingerprint())
        runtime.create_workspace({"name": "temporary"})
        self.assertEqual(runtime.list_workspaces()["workspaces"][0]["name"], "temporary")
        self.assertEqual(before[1], self.fingerprint()[1])
        with closing(sqlite3.connect(self.user)) as db:
            self.assertFalse(db.execute("SELECT 1 FROM sqlite_schema WHERE name='user_data_baskets'").fetchone())

    def test_runtime_rejects_replaced_linked_and_mid_transaction_swapped_users(self):
        runtime = desktop.BundleRuntime(self.root, desktop.RuntimeLogger(self.root / "logs/runtime.log"))
        original = self.user.with_name("original.sqlite3")
        second = self.user.with_name("another.sqlite3")
        initialize_user_db(second, DEFAULT_SCHEMA_VERSION)
        before = self.fingerprint()
        other = second.read_bytes()
        for method in (runtime.open_user_connection, runtime.open_connection):
            with self.subTest(method=method.__name__):
                self.user.rename(original)
                for link in (False, True):
                    if link:
                        self.user.symlink_to(second)
                    else:
                        second.rename(self.user)
                    with self.assertRaises(ValueError):
                        with method() as conn:
                            conn.execute("DELETE FROM user_notes")
                    if link:
                        self.user.unlink()
                    else:
                        self.user.rename(second)
                original.rename(self.user)
                with self.assertRaises(ValueError):
                    with method() as conn:
                        conn.execute("DELETE FROM user_notes")
                        self.user.rename(original)
                        second.rename(self.user)
                self.user.rename(second)
                original.rename(self.user)
                self.assertEqual(self.fingerprint(), before)
                self.assertEqual(second.read_bytes(), other)

    def test_incomplete_optional_groups_columns_and_conflict_keys_block_without_writing(self):
        saved = self.user.read_bytes()
        for group, column, key in ((desktop.USER_WORKSPACE_TABLES, "item_status", "workspace_id"),
                                   (desktop.USER_DATA_BASKET_TABLES, "object_title", "basket_id")):
            parent, child = group
            for problem in ("parent", "child", "column", "unique", "reference", "duplicate", "partial"):
                self.user.write_bytes(saved)
                with self.subTest(feature=parent, problem=problem):
                    with closing(sqlite3.connect(self.user)) as db, db:
                        db.execute(f"DROP TABLE {child}")
                        if problem == "child":
                            db.execute(f"DROP TABLE {parent}")
                        if problem != "parent":
                            sql = group[child]
                            if problem in ("unique", "partial"):
                                sql = sql.replace(f"UNIQUE({key}, target_ref),", "")
                            if problem == "duplicate":
                                sql = sql.replace(f"UNIQUE({key}, target_ref)", f"UNIQUE({key}, target_ref, target_ref)")
                            if problem == "reference":
                                sql = sql.replace("ON DELETE CASCADE", "")
                            if problem == "column":
                                sql = sql.replace(column, "wrong_column")
                            db.execute(sql)
                            if problem == "partial":
                                db.execute(f"CREATE UNIQUE INDEX subset ON {child}({key},target_ref) WHERE target_ref!=''")
                    before = self.fingerprint()
                    check = check_bundle(self.root, read_only=True)
                    self.assertFalse(check["ok"])
                    self.assertTrue(any("不完整" in r["detail"] for r in check["checks"]))
                    with self.assertRaisesRegex(ValueError, "不完整"):
                        desktop.BundleRuntime(self.root, desktop.RuntimeLogger(self.root / "logs/runtime.log"))
                    self.assertEqual(self.fingerprint(), before)

    def test_absent_groups_persist_the_first_parent_and_detail_and_support_upsert(self):
        with closing(sqlite3.connect(self.user)) as db, db:
            for group in (desktop.USER_WORKSPACE_TABLES, desktop.USER_DATA_BASKET_TABLES, desktop.USER_EXPORT_TABLES):
                for name in reversed(group):
                    db.execute(f"DROP TABLE {name}")
        runtime = desktop.BundleRuntime(self.root, desktop.RuntimeLogger(self.root / "logs/runtime.log"))
        workspace = runtime.create_workspace({"name": "w"})["workspace"]["id"]
        basket = runtime.create_data_basket({"name": "b"})["data_basket"]["id"]
        runtime.create_export_profile({"name": "p", "export_type": "current_view"})
        for label in ("first", "final"):
            runtime.add_workspace_item(workspace, {"target_ref": "user:x", "payload": {"test": label}})
            runtime.add_data_basket_item(basket, {"target_ref": "user:x", "object_title": label})
        with closing(sqlite3.connect(self.user)) as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM user_workspace_items").fetchone()[0], 1)
            self.assertIn("final", db.execute("SELECT payload_json FROM user_workspace_items").fetchone()[0])
            self.assertEqual(db.execute("SELECT object_title FROM user_data_basket_items").fetchall(), [("final",)])
            self.assertEqual(db.execute("SELECT name FROM user_export_profiles").fetchall(), [("p",)])
        self.assertTrue(check_bundle(self.root, read_only=True)["ok"])

    def test_export_download_is_bound_to_job_directory_and_verified_bytes(self):
        first = self.root.parent / "first"
        second = self.root.parent / "second"
        logger = desktop.RuntimeLogger(self.root / "logs/runtime.log")

        def configured(folder):
            self.config.write_text(json.dumps({**self.options, "download_dir": str(folder)}))
            return desktop.BundleRuntime(self.root, logger)

        runtime = configured(first)
        job_id = runtime.create_export_preview({"export_type": "current_view"})["export_job"]["id"]
        self.assertIsNone(runtime.read_export_job(job_id))
        job = runtime.execute_export_job({"job_id": job_id})["export_job"]
        name = "user-export-" + job_id + ".json"
        output = first / name
        self.assertEqual(job["output_path"], "data/exports/" + name)
        body = output.read_bytes()
        self.assertEqual(configured(first).read_export_job(job_id), (output, body))
        other = configured(second)
        same = second / name
        same.write_bytes(body)
        self.assertIsNone(other.read_export_job(job_id))
        runtime = configured(first)
        self.assertEqual(runtime.export_job_download_path(job_id), output)
        output.write_bytes(body + b" ")
        self.assertIsNone(runtime.read_export_job(job_id))
        output.unlink()
        self.assertIsNone(runtime.read_export_job(job_id))
        output.symlink_to(same)
        self.assertIsNone(runtime.read_export_job(job_id))
        output.unlink()
        os.link(same, output)
        self.assertIsNone(runtime.read_export_job(job_id))
        output.unlink()
        output.write_bytes(body)
        for status, path in (("draft", job["output_path"]), ("completed", "../first/" + name),
                             ("completed", str(output)), ("completed", "data/exports/user-export-other.json")):
            with closing(sqlite3.connect(self.user)) as db, db:
                db.execute("UPDATE user_export_jobs SET status=?, output_path=? WHERE id=?", (status, path, job_id))
            self.assertIsNone(runtime.read_export_job(job_id))
        self.assertIsNone(runtime.read_export_job("../" + job_id))

    def test_legacy_download_only_resolves_under_the_original_default_directory(self):
        logger = desktop.RuntimeLogger(self.root / "logs/runtime.log")
        runtime = desktop.BundleRuntime(self.root, logger)
        job_id = runtime.create_export_preview({"export_type": "current_view"})["export_job"]["id"]
        job = runtime.execute_export_job({"job_id": job_id})["export_job"]
        path = self.root / job["output_path"]
        body = path.read_bytes()
        with closing(sqlite3.connect(self.user)) as db, db:
            db.execute("""UPDATE user_change_logs SET payload_json=json_remove(payload_json,'$.output_binding')
                          WHERE action='execute_export_job'""")
        self.assertEqual(runtime.read_export_job(job_id), (path, body))
        folder = self.root.parent / "other"
        self.config.write_text(json.dumps({**self.options, "download_dir": str(folder)}))
        other = desktop.BundleRuntime(self.root, logger)
        (folder / path.name).write_bytes(body)
        self.assertIsNone(other.read_export_job(job_id))

    def test_missing_user_db_requires_no_orphan_files(self):
        self.user.unlink()
        for suffix in ("-wal", "-shm", "-journal"):
            sidecar = Path(str(self.user) + suffix)
            sidecar.write_bytes(b"keep")
            self.assertFalse(check_bundle(self.root, create_user=True)["ok"])
            self.assertFalse(self.user.exists())
            self.assertEqual(sidecar.read_bytes(), b"keep")
            sidecar.unlink()
        self.run_entry("--check-only", ok=True)
        self.assertFalse(self.user.exists())
        self.launch()
        self.assertTrue(self.user.is_file())
