"""Exercise normal server plumbing against explicitly initialized, disposable local stores."""
from __future__ import annotations

import hashlib
import json
import os
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from contextlib import closing
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(1, str(ROOT / "scripts"))

from sapd_wiki import api_server as api, maturity as m, maturity_store as store  # noqa: E402
from sapd_wiki import maturity_upgrade as upgrade, maturity_workspace as w  # noqa: E402
from sapd_wiki.projection_contract import UI_PROJECTION_SUITE_VERSION  # noqa: E402
from audit_maturity_legacy_continuation import standard, fixture  # noqa: E402

OLD = "SAPD_MATURITY_WORKSPACE_DIR"
CANDIDATE = "SAPD_MATURITY_CANDIDATE_DIR"


def snapshot(folder):
    return {str(p.relative_to(folder)): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in folder.rglob("*") if p.is_file()}


class LocalStore(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model = standard()
        cls.model["template"]["knowledgeSnapshotId"] = "synthetic-050"
        cls.source = w.reference(cls.model["template"], {})
        cls.project = dict(cls.model["projectDetails"]["demo-project-002"]["project"],
                           name="合成项目", organization="合成企业")

    def setUp(self):
        tmp = tempfile.TemporaryDirectory(dir=ROOT if Path("/private/tmp") in ROOT.parents else None)
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.live = self.root / "store"
        self.output = self.root / "exports"
        self.addCleanup(w.configure_store)
        for ctx in (patch.dict(os.environ, {OLD: "", CANDIDATE: ""}), patch.object(api, "USER_EXPORT_DIR", self.output),
                    patch.object(api, "_maturity_standard", side_effect=lambda: deepcopy(self.model))):
            ctx.start()
            self.addCleanup(ctx.stop)

    def script(self, *args, ok=True, name="maturity_store"):
        proc = subprocess.run([sys.executable, str(ROOT / "scripts" / (name + ".py")), *map(str, args)],
                              cwd=ROOT, capture_output=True, text=True,
                              env={**os.environ, "HOME": str(self.root), "TMPDIR": str(self.root)})
        self.assertEqual(proc.returncode == 0, ok, proc.stderr + proc.stdout[:2000])
        result = json.loads(proc.stdout)
        self.assertIs(result["ok"], ok)
        return result

    def mount(self, path):
        w.configure_store(path)
        space = api.maturity_workspace_response()
        self.assertEqual((space["persistence"], space["storageVersion"]), ("local_sqlite", 2))
        self.wid = space["workspaceId"]
        return space["projectDetails"]

    def req(self, action, d=None, *, path="project", ok=True, **kwargs):
        p = d["project"] if d else {}
        ctx = {k: p.get(k) for k in ("id", "revision", "binding")} if d else {}
        result = api.maturity_command("/api/v1/maturity/" + path,
                                      {"action": action, "requestId": w.new_id("req"), "workspaceId": self.wid,
                                       **ctx, **kwargs})
        self.assertIs(result.get("ok"), ok, (action, result.get("message")))
        return result.get("detail", result)

    def test_local_project_reopen_report_restore(self):
        first = self.script("init", "--target", self.live)
        details = self.mount(self.live)
        self.assertTrue(details["demo-project-002"]["project"]["fixedExample"])
        self.req("save", details["demo-project-002"], ok=False)
        self.req("trial", id="try", seed="demo-project-002")
        asset = self.req("workspace", id="asset", project={"name": "合成模板"}, source=self.source)
        self.req("activate", asset, template={**asset["template"], "knowledgeSnapshotId": "other"}, ok=False)
        asset = self.req("activate", asset, template=asset["template"])
        d = self.req("create", id="one", project=self.project, source=asset["source"])
        self.req("save", d, workspaceId="another", ok=False)
        self.req("save", d, workspaceId=None, ok=False)
        self.req("save", d, binding="wrong", ok=False)
        rows = deepcopy(d["scoreEntries"])
        rows[0]["elements"]["organization"] = "L3"
        d = self.req("save", d, scoreEntries=rows)
        w.configure_store()
        self.assertFalse(w.enabled())
        self.assertNotIn("one", api.maturity_workspace_response()["projectDetails"])
        original = self.mount(self.live)["one"]
        self.assertEqual(original["scoreEntries"], d["scoreEntries"])
        self.assertEqual(original["project"]["binding"], d["project"]["binding"])
        self.assertEqual(original["project"]["templateSnapshotId"], d["template"]["snapshotId"])
        self.assertEqual(original["template"]["sourceTemplateSnapshotId"], asset["template"]["snapshotId"])
        self.assertEqual(original["project"]["selectedSource"], asset["source"])
        self.assertEqual(original["project"]["knowledgeSnapshotId"], "synthetic-050")
        exported = self.req("score_export", d, path="score/export", saveToConfiguredDirectory=True)
        self.assertTrue(Path(exported["outputPath"]).read_bytes().startswith(b"PK"))
        for row in rows:
            row.update(elements=dict.fromkeys(m.ELEMENT_KEYS, "L3"), targetElements=dict.fromkeys(m.ELEMENT_KEYS, "L4"),
                       evidenceSummary="合成证据", note="独立备注", status="scored")
        d = self.req("complete", self.req("save", d, scoreEntries=rows))
        self.req("report", d, operation="preview", ok=False)
        drafted = self.req("report", d, path="report/export", operation="draft", format="markdown")
        self.assertIn("草稿", Path(drafted["outputPath"]).read_text())
        d = self.req("save", d, reportNarrative={key: "合成正文 " + key for key in m.REPORT_SECTIONS})
        preview = self.req("report", d, operation="preview")
        d = self.req("report", d, operation="formal", preview=preview["preview"])
        d = self.req("archive", d, confirmed=True)
        self.req("unlock", d, confirmed=True, ok=False)
        self.req("delete", d, confirmed=True, ok=False)
        current = d["currentReport"]["artifactId"]
        for fmt in ("html", "markdown"):
            receipt = self.req("history", d, path="report/export", artifactId=current, format=fmt)
            self.assertEqual(Path(receipt["outputPath"]).read_text(), d["report"][fmt])
        follow = self.req("create", id="two", project=self.project, previousProjectId="one",
                          previousRevision=d["project"]["revision"], source=self.source)
        self.assertFalse(any(e["elements"] for e in follow["scoreEntries"]))
        self.assertEqual(api.maturity_summary_response()["resultReadyCount"], 1)
        self.assertTrue(store.init(self.live)["repeated"])
        self.assertEqual(store.verify(self.live)["reports"], 1)
        original_id, backup, copy = self.wid, self.root / "backup", self.root / "restored"
        before = snapshot(self.live)
        key = self.script("backup", "--target", self.live, "--output", backup)["sourceHash"]
        self.script("backup", "--target", self.live, "--output", backup, ok=False)
        self.script("restore", "--source", backup, "--target", copy, "--expect", key)
        self.assertEqual(snapshot(self.live), before)
        restored = self.mount(copy)
        self.assertNotEqual(self.wid, original_id)
        self.req("save", restored["two"], workspaceId=original_id, scoreEntries=rows, ok=False)
        self.assertEqual(restored["one"]["report"], d["report"])
        self.assertEqual(restored["one"]["project"]["status"], "archived")
        self.assertEqual(restored["asset"]["source"], asset["source"])
        self.assertEqual(restored["two"]["scoreEntries"], follow["scoreEntries"])
        store.rollback(self.live, first["sourceHash"])
        with self.assertRaises(ValueError):
            store.verify(self.live)
        self.assertEqual(snapshot(copy / "live").keys(), snapshot(self.live / "live").keys())

    @unittest.skipUnless(os.name == "posix", "Candidate rehearsal is POSIX only")
    def test_upgrade_promotes_current_rehearsal_and_retains_old_unbound_data(self):
        old, rehearsal = self.root / "old", self.root / "run"
        with patch.dict(os.environ, {OLD: str(old)}):
            fixture(old)
        previous = snapshot(old)
        key = store.preflight(old)["sourceHash"]
        upgrade.upgrade(old, rehearsal, key)
        with patch.dict(os.environ, {CANDIDATE: str(rehearsal)}):
            d = w.load(deepcopy(self.model))["projectDetails"]["legacy-171"]
            self.wid = None
            preview = self.req("resume", d)
            updated = self.req("resume", d, preview=preview["preview"], confirmed=True)
        prior = snapshot(rehearsal)
        current = store.preflight(rehearsal)["sourceHash"]
        self.assertNotEqual(current, key)
        with self.assertRaises(ValueError):
            store.migrate(rehearsal, self.live, key)
        self.assertFalse(self.live.exists())
        store.migrate(rehearsal, self.live, current)
        migrated = self.mount(self.live)
        self.assertEqual(migrated["legacy-171"]["project"], updated["project"])
        self.assertEqual(migrated["legacy-171"]["scoreEntries"], updated["scoreEntries"])
        self.assertTrue(migrated["legacy-missing"]["project"]["snapshotMissing"])
        self.req("resume", migrated["legacy-missing"], ok=False)
        self.req("unlock", migrated["legacy-locked"], confirmed=True, ok=False)
        self.assertEqual(snapshot(old), previous)
        self.assertEqual(snapshot(rehearsal), prior)
        old_target = self.root / "standalone"
        store.migrate(old, old_target, key)
        self.assertTrue(self.mount(old_target)["legacy-171"]["project"]["resumePending"])
        self.assertEqual(snapshot(old_target / "source" / "original"), previous)
        self.assertEqual(snapshot(old), previous)

    @unittest.skipUnless(os.name == "posix", "POSIX file size limit")
    def test_disk_limit_after_backup_then_resume_and_rollback(self):
        old = self.root / "old"
        with patch.dict(os.environ, {OLD: str(old)}):
            self.wid = None
            self.req("draft", id="draft", project={"name": "写入限制"})
        prior = snapshot(old)
        key = store.preflight(old)["sourceHash"]
        size = (old / w.DATABASE).stat().st_size
        script = """import resource,runpy,signal,sys
signal.signal(signal.SIGXFSZ, signal.SIG_IGN)
resource.setrlimit(resource.RLIMIT_FSIZE, (int(sys.argv.pop(1)),) * 2)
sys.argv[0] = 'scripts/maturity_store.py'
runpy.run_path(sys.argv[0], run_name='__main__')
"""
        proc = subprocess.run([sys.executable, "-c", script, str(size), "upgrade", "--source", str(old),
                               "--target", str(self.live), "--expect", key], cwd=ROOT, capture_output=True, text=True)
        self.assertNotEqual(proc.returncode, 0)
        self.assertFalse(json.loads(proc.stdout)["ok"])
        self.assertEqual(snapshot(old), prior)
        self.assertEqual(snapshot(self.live / "source" / "original"), prior)
        self.assertFalse((self.live / "published").exists())
        with self.assertRaises(ValueError):
            store.verify(self.live)
        old.rename(self.root / "offline")
        self.assertFalse(store.resume(self.live, key)["repeated"])
        self.assertEqual(self.mount(self.live)["draft"]["project"]["name"], "写入限制")
        self.assertTrue(store.resume(self.live, key)["repeated"])
        store.rollback(self.live, key)
        self.assertEqual(snapshot(self.live / "rollback" / "original"), prior)

    def test_browser_recovery_and_rollback(self):
        original = {"project": {"id": "local:old", "status": "scoring", "name": "旧项目"},
                    "template": None, "scoreEntries": [{"scoreItemId": "legacy", "note": "原文"}]}
        source = self.root / "old.json"
        raw = json.dumps({"version": "2.1", "projects": {"local:old": original}}).encode()
        source.write_bytes(raw)
        key = self.script("preflight", "--source", source)["sourceHash"]
        with patch.object(store, "_activate", side_effect=OSError("disk full")), self.assertRaises(OSError):
            store.migrate(source, self.live, key)
        self.assertEqual(source.read_bytes(), raw)
        source.rename(self.root / "unavailable")
        self.script("verify", "--target", self.live, ok=False)
        self.script("resume", "--target", self.live, "--expect", key)
        d = self.mount(self.live)["local:old"]
        self.assertTrue(d["project"]["snapshotMissing"])
        self.req("save", d, ok=False)
        self.assertEqual(self.req("original_record", d)["record"], original)
        before = snapshot(self.live / "live")
        receipt = self.script("rollback", "--target", self.live, "--expect", key)
        self.assertEqual((Path(receipt["original"]) / upgrade.BROWSER).read_bytes(), raw)
        self.assertEqual(snapshot(self.live / "live"), before)
        self.req("original_record", d, ok=False)
        self.script("resume", "--target", self.live, "--expect", key, ok=False)

    def test_conflicts_incomplete_reports_and_links(self):
        a, b = self.live, self.root / "other"
        store.init(a)
        store.init(b)
        with patch.dict(os.environ, {CANDIDATE: str(b)}), self.assertRaises(ValueError):
            w.configure_store(a)
        with patch.dict(os.environ, {OLD: str(b)}), self.assertRaises(ValueError):
            w.configure_store(a)
        with patch.dict(os.environ, {OLD: str(a / "live")}), self.assertRaises(ValueError):
            w.workspace_root()
        (a / "live" / "tmpdeadbeef" / "files").mkdir(parents=True)
        store.verify(a)
        store.backup(a, self.root / "backup")
        with self.assertRaises(ValueError):
            store.init(a / "live" / "nested")
        link = self.root / "link"
        link.symlink_to(a, target_is_directory=True)
        with self.assertRaises(ValueError):
            store.verify(link)
        adb, bdb = (r / "live" / upgrade.DATABASE for r in (a, b))
        adb.rename(a / "live" / "tmpdeadbeef" / "old")
        adb.write_bytes(bdb.read_bytes())
        with self.assertRaises(ValueError):
            store.verify(a)
        bdb.rename(b / "old-db")
        with self.assertRaises(ValueError):
            store.verify(b)
        self.assertFalse(bdb.exists())
        self.assertTrue(api.reserved_preview_port_blockers(type("Args", (), {"port": 5173, "maturity_store_dir": a})()))

    def test_missing_published_live_never_reinitialized(self):
        key = store.init(self.live)["sourceHash"]
        moved = self.root / "displaced"
        (self.live / "live").rename(moved)
        for operation in (store.verify, store.init, lambda root: store.resume(root, key)):
            with self.assertRaises(ValueError):
                operation(self.live)
            self.assertFalse((self.live / "live").exists())
        moved.rename(self.live / "live")
        self.assertTrue(store.verify(self.live)["repeated"])
        store.rollback(self.live, key)
        # Recovery of post-upgrade work is still possible after a rollback.
        recovered = self.root / "recovered"
        archive = self.root / "separate"
        saved = store.backup(self.live, archive)
        store.migrate(archive, recovered, saved["sourceHash"], restore=True)
        self.assertNotEqual(store.verify(recovered)["workspaceId"], store._receipt(self.live / "source", store.FORMAT)["workspaceId"])

    def test_workbench_retries_after_real_commit_and_dropped_response(self):
        store.init(self.live)
        self.mount(self.live)
        run = subprocess.run(["node", "tests/maturity_store_frontend.mjs", sys.executable, str(self.live)],
                             input=json.dumps({"workspaceId": self.wid, "fields": self.project, "source": self.source}),
                             cwd=ROOT, capture_output=True, text=True, timeout=120)
        self.assertEqual(run.returncode, 0, run.stderr[:1500])
        self.assertIn("trial delete passed", run.stdout)
        reopened = self.mount(self.live)
        real = [d for d in reopened.values() if d["project"]["id"] not in w.SEEDS]
        self.assertIn("interrupted double switch passed", run.stdout)
        self.assertEqual(len(real), 5)
        self.assertEqual({d["project"]["name"]: d["project"]["revision"] for d in real}, {
            "首次建项": 6, "另一次建项": 2, "建项转草稿": 1, "草稿转建项": 2, "连续切换": 3,
        })
        self.assertTrue(all(d["project"]["status"] == "scoring" for d in real))
        self.assertTrue(reopened["demo-project-002"]["project"]["fixedExample"])
        self.assertFalse(any(d["project"].get("temporaryTrial") for d in real))
        first = next(d for d in real if d["project"]["name"] == "首次建项")
        self.assertEqual(first["project"]["revision"], 6)
        self.assertEqual(first["scoreEntries"][0]["note"], "后续独立编辑")
        self.assertEqual(first["scoreEntries"][0]["elements"]["organization"], "L3")
        self.assertEqual(api.maturity_summary_response()["total"], 5)

    def test_user_errors_explain_recovery_and_hide_private_paths(self):
        root = self.live
        def rejected(fragment):
            result = self.script("verify", "--target", root, ok=False)
            self.assertIn(fragment, result["message"])
            self.assertNotIn(str(self.root), result["message"])
            self.assertNotIn("Errno", result["message"])
            with self.assertRaisesRegex(ValueError, fragment):
                w.configure_store(root)
            self.assertFalse(w.enabled())

        rejected("找不到成熟度工作区")
        root.mkdir()
        rejected("init")
        unexpected = root / "external.txt"
        unexpected.write_text("不可覆盖")
        rejected("已初始化")
        unexpected.rename(self.root / "saved-original")
        store.init(root)
        published = root / "published"
        saved = self.root / "marker"
        published.rename(saved)
        rejected("resume")
        saved.rename(published)
        dbfile = root / "live" / upgrade.DATABASE
        if os.name == "posix" and os.getuid() != 0:
            dbfile.chmod(0o400)
            try:
                rejected("读写权限")
            finally:
                dbfile.chmod(0o600)
        dbfile.rename(self.root / "missing")
        rejected("独立备份")
        self.assertFalse(dbfile.exists())
        with patch.object(upgrade, "_read", side_effect=PermissionError(13, "denied", str(dbfile))):
            with self.assertRaisesRegex(ValueError, "读写权限") as error:
                w.configure_store(root)
            self.assertNotIn(str(self.root), str(error.exception))
        commands = (
            ("-m", "sapd_wiki.cli", "serve", "--host", "127.0.0.1", "--port", "0", "--ephemeral-user-state"),
            ("scripts/run_local_server.py", "--bundle-root", str(self.root / "bundle"), "--no-browser"),
        )
        for command, prefix in zip(commands, ("error: ", "maturity_store_error="), strict=True):
            proc = subprocess.run([sys.executable, *command, "--maturity-store-dir", str(root)],
                                  cwd=ROOT, capture_output=True, text=True, timeout=10,
                                  env={**os.environ, "PYTHONPATH": str(ROOT / "src"), "HOME": str(self.root),
                                       "TMPDIR": str(self.root)})
            self.assertEqual(proc.returncode, 1 if command[0] == "-m" else 2)
            self.assertIn(prefix, proc.stderr)
            self.assertIn("独立备份", proc.stderr)
            self.assertNotIn(str(self.root), proc.stderr)
            self.assertNotIn("Errno", proc.stderr)

    def test_desktop_check_only_normal_entry_and_restart(self):
        root = self.root / "bundle"
        for subdir in ("config", "logs", "diagnostics", "app/frontend-dist", "data/base", "data/user"):
            (root / subdir).mkdir(parents=True)
        (root / "SAPD-Wiki-Backend").touch()  # source entry below is what actually executes
        dbfile = root / "data/base/base.sqlite3"
        with closing(sqlite3.connect(dbfile)) as db:
            db.execute("CREATE TABLE content_schema_meta (key TEXT PRIMARY KEY, value TEXT)")
            db.execute("INSERT INTO content_schema_meta VALUES ('base_database_sha256', ?)", ("a" * 64,))
            db.commit()
        digest = hashlib.sha256(dbfile.read_bytes()).hexdigest()
        manifest = {"platform": "mac-arm64", "app_version": "0.5.0", "bundle_type": "test", "build_time": "synthetic",
                    "base_database": {"file": dbfile.name, "sha256": digest}, "user_database": {"file": "test.sqlite3"},
                    "parent_source_db_sha256": "a" * 64, "knowledge_version": "base-" + digest[:16],
                    "projection_contract_version": UI_PROJECTION_SUITE_VERSION, "frontend": {}, "backend": {}}
        (dbfile.parent / "base-manifest.json").write_text(json.dumps(manifest))
        options = {"frontend_dist": "app/frontend-dist", "base_database": "data/base/base.sqlite3",
                   "user_database": "data/user/test.sqlite3", "preferred_port": 28719}
        config = root / "config/app-config.json"
        path = root / "data/user/maturity"
        def check(enabled=None, *args, ok=True):
            config.write_text(json.dumps({**options, **({} if enabled is None else {"maturity_persistence_enabled": enabled})}))
            return self.script("--bundle-root", root, "--check-only", *args, ok=ok, name="run_local_server")

        error = check(True, ok=False)["maturity_store_error"]
        self.assertIn("找不到成熟度工作区", error)
        self.assertNotIn(str(root), error)
        self.assertFalse((root / "data/user/test.sqlite3").exists())
        self.assertFalse(path.exists())
        self.assertEqual(check()["maturity_persistence"], "disabled")
        store.init(path)
        self.assertEqual(check()["maturity_persistence"], "disabled")
        self.assertEqual(check(True)["maturity_persistence"], "local_sqlite")
        self.assertEqual(check(None, "--maturity-store-dir", path)["maturity_persistence"], "local_sqlite")
        check(False, "--maturity-store-dir", path, ok=False)
        check("true", ok=False)
        check(True, "--maturity-store-dir", self.live, ok=False)
        self.assertEqual(check(False)["maturity_persistence"], "disabled")


if __name__ == "__main__":
    unittest.main()
