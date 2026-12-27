"""Disk-only tests. Every source below is synthetic and private to this suite."""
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
from sapd_wiki import maturity as m, maturity_upgrade as u, maturity_workspace as w  # noqa: E402
from audit_maturity_legacy_continuation import fixture, standard  # noqa: E402

OLD = "SAPD_MATURITY_WORKSPACE_DIR"
NEW = w.CANDIDATE_ENV


def snapshot(root):
    return {str(p.relative_to(root)): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in root.rglob("*") if p.is_file()}


@unittest.skipUnless(os.name == "posix", "POSIX-only isolated copy rehearsal")
class MaturityUpgrade(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory(dir=ROOT if Path("/private/tmp") in ROOT.parents else None)
        cls.addClassCleanup(cls.temp.cleanup)
        cls.base = Path(cls.temp.name).resolve()
        cls.model = standard()
        cls.model["template"]["knowledgeSnapshotId"] = "synthetic-050"
        cls.fields = dict(cls.model["projectDetails"]["demo-project-002"]["project"],
                          name="演练项目", organization="合成样本")
        cls.source = w.reference(cls.model["template"], {})

    def setUp(self):
        temp = tempfile.TemporaryDirectory(dir=self.base)
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.old, self.target = self.root / "old", self.root / "run"
        cleared = patch.dict(os.environ, {NEW: "", OLD: ""})
        cleared.start()
        self.addCleanup(cleared.stop)

    def request(self, action, d=None, *, ok=True, **kwargs):
        ctx = {k: d["project"][k] for k in ("id", "revision", "binding") if k in d["project"]} if d else {}
        result = w.command({"action": action, "requestId": w.new_id("test"), **ctx, **kwargs}, lambda: self.model)
        self.assertIs(result.get("ok"), ok, (action, result.get("message")))
        return result.get("detail", result)

    def create(self, **kwargs):
        return self.request("create", project=self.fields, source=self.source, **kwargs)

    def load(self):
        return w.load(deepcopy(self.model))["projectDetails"]

    def transfer(self):
        before = snapshot(self.old)
        checked = u.preflight(self.old)
        self.key = checked["sourceHash"]
        self.assertFalse(self.target.exists())
        result = u.upgrade(self.old, self.target, self.key)
        self.assertEqual(snapshot(self.old), before)
        self.assertEqual(snapshot(self.target / "backup"), before)
        self.assertEqual(result["state"], "ready")
        os.environ.update({NEW: str(self.target), OLD: ""})
        return result

    def test_reports_templates_archive_and_reassessment(self):
        os.environ[OLD] = str(self.old)
        template = self.request("workspace", id="asset", project={"name": "合成自定义模板"}, source=self.source)
        template = self.request("activate", template, template=template["template"])
        project = self.request("create", id="first", project=self.fields, source=template["source"])
        rows = deepcopy(project["scoreEntries"])
        for row in rows:
            row.update(elements=dict.fromkeys(m.ELEMENT_KEYS, "L3"), targetElements=dict.fromkeys(m.ELEMENT_KEYS, "L4"),
                       evidenceSummary="旧证据", note="旧备注", status="scored")
        project = self.request("complete", self.request("save", project, scoreEntries=rows))
        project = self.request("save", project, reportNarrative={key: "合成正文 " + key for key in m.REPORT_SECTIONS})
        preview = self.request("report", project, operation="preview")
        reported = self.request("report", project, operation="formal", preview=preview["preview"])
        archived = self.request("archive", reported, confirmed=True)
        follow = self.create(id="next", previousProjectId="first", previousRevision=archived["project"]["revision"])
        before = snapshot(self.old)
        result = self.transfer()
        self.assertEqual((result["reports"], result["bindings"], result["holds"]), (1, 2, {}))
        reopened = self.load()
        self.assertEqual(reopened["asset"]["source"], template["source"])
        self.assertEqual(reopened["next"]["project"], follow["project"])
        self.assertEqual(reopened["first"]["project"], archived["project"])
        self.assertEqual(reopened["first"]["report"], reported["report"])
        self.assertEqual(reopened["first"]["scoreEntries"], archived["scoreEntries"])
        self.assertFalse(any(row["elements"] or row["evidenceSummary"] for row in reopened["next"]["scoreEntries"]))
        for action in ("unlock", "delete", "save", "archive", "report"):
            self.request(action, reopened["first"], confirmed=True, ok=False)
        self.request("save", follow, binding="wrong", scoreEntries=[], ok=False)
        entries = deepcopy(follow["scoreEntries"])
        entries[0]["elements"]["organization"] = "L3"
        saved = self.request("save", follow, scoreEntries=entries, requestId="retry-save")
        self.assertEqual(saved["project"]["revision"], 2)
        self.assertEqual(self.request("save", follow, scoreEntries=entries, requestId="retry-save")["project"],
                         saved["project"])
        self.request("save", follow, scoreEntries=entries, ok=False)
        self.assertTrue(u.upgrade(self.old, self.target, self.key)["repeated"])
        self.assertEqual(self.load()["next"]["project"], saved["project"])
        self.assertEqual(snapshot(self.old), before)
        self.assertEqual(u.verify(self.target, self.key)["reports"], 1)
        after_writes = snapshot(self.target / "candidate")
        self.assertEqual(u.rollback(self.target, self.key)["state"], "restored")
        self.assertTrue(u.rollback(self.target, self.key)["repeated"])
        self.assertEqual(snapshot(self.target / "restored"), before)
        self.assertEqual(snapshot(self.target / "candidate"), after_writes)
        self.request("save", saved, scoreEntries=entries, ok=False)
        os.environ.update({OLD: str(self.target / "restored"), NEW: ""})
        restored = self.load()
        self.assertEqual(restored["next"]["project"]["revision"], 1)
        self.assertEqual(restored["first"]["report"], reported["report"])
        self.assertEqual(snapshot(self.old), before)

    def test_old_revision_continuation_and_missing_source(self):
        os.environ[OLD] = str(self.old)
        fixture(self.old)
        self.assertEqual(set(self.transfer()["holds"]), {
            "legacy-missing", "legacy-weight", "legacy-rubric", "legacy-incomplete"})
        old = self.load()
        self.assertIsNone(old["legacy-171"]["result"])
        for pid in ("legacy-missing", "legacy-incomplete", "legacy-weight", "legacy-rubric"):
            self.assertTrue(old[pid]["project"]["snapshotMissing"])
            self.request("resume", old[pid], ok=False)
            self.request("delete", old[pid], confirmed=True, ok=False)
            record = self.request("original_record", old[pid])["record"]
            self.assertEqual(record["project"]["revision"], 2)
        self.request("unlock", old["legacy-locked"], confirmed=True, ok=False)
        preview = self.request("resume", old["legacy-171"])
        self.assertEqual((preview["total"], preview["completed"], preview["written"]), (171, 90, 0))
        saved = self.request("resume", old["legacy-171"], confirmed=True, preview=preview["preview"])
        self.assertEqual(saved["project"]["bindingEffectiveRevision"], 3)
        self.assertEqual(saved["scoreEntries"], old["legacy-171"]["scoreEntries"])
        self.assertEqual(self.load()["legacy-171"]["scoringLocation"]["ordinal"], 91)
        self.assertEqual(u.verify(self.target, self.key)["bindings"], 1)

    def browser(self):
        path = self.root / "old.json"
        detail = {"project": {"id": "local:old", "status": "scoring", "name": "旧项目"},
                  "template": None, "scoreEntries": [{"scoreItemId": "legacy", "note": "原文"}]}
        seed = {"project": {"id": "demo-project-001", "status": "scoring"}}
        gone = {"project": {"id": "removed", "status": "scoring"}}
        path.write_text(json.dumps({"version": "2.1", "projects": {"local:old": detail, "demo-project-001": seed,
                         "removed": gone}, "deletedProjectIds": [{"id": "removed"}],
                         "templateLibrary": [{"id": "archived-template"}]}))
        return path, detail

    def test_browser_archive_excludes_tombstones_and_controlled_examples(self):
        path, original = self.browser()
        key = u.preflight(path)["sourceHash"]
        info = u.upgrade(path, self.target, key)
        self.assertEqual(info["records"], 1)
        os.environ[NEW] = str(self.target)
        loaded = self.load()
        self.assertNotIn("removed", loaded)
        self.assertTrue(loaded["demo-project-001"]["project"]["fixedExample"])
        d = loaded["local:old"]
        self.assertTrue(d["project"]["snapshotMissing"])
        self.assertEqual(self.request("original_record", d)["record"], original)
        for action in ("resume", "unlock", "save", "activate", "delete", "complete"):
            self.request(action, d, confirmed=True, ok=False)
        self.assertTrue(u.resume(self.target, key)["repeated"])
        self.assertEqual(Path(u.rollback(self.target, key)["restored"]).read_bytes(), path.read_bytes())

    @classmethod
    def browser_locked(cls):
        if not hasattr(cls, "_browser_json"):
            model = standard()
            source = {key: model[key] for key in ("template", "dictionarySnapshot")}
            cls._browser_json = subprocess.check_output(
                ["node", "tests/maturity_browser_upgrade_v21.mjs", sys.executable],
                cwd=ROOT, input=json.dumps(source).encode())
        return cls._browser_json

    def test_browser_locked_keeps_original_criteria_and_result(self):
        path = self.root / "locked.json"
        path.write_bytes(self.browser_locked())
        (pid, detail), = json.loads(path.read_bytes())["projects"].items()
        self.assertEqual(detail["project"]["knowledgeSnapshotId"], detail["template"]["snapshotId"])
        self.assertEqual(detail["project"]["algorithmVersion"], "sapd-maturity-v2.1.0")
        self.assertIs(type(detail["result"]["summary"]["completionRate"]), int)
        self.assertFalse(u._locked_result_matches(detail))  # no SQLite compatibility exception
        with patch.object(m, "calculate_maturity_assessment", side_effect=AssertionError("must not recalculate")):
            key = u.preflight(path)["sourceHash"]
            info = u.upgrade(path, self.target, key)
            self.assertEqual(info["holds"], {})
            os.environ[NEW] = str(self.target)
            workspace = w.load(deepcopy(self.model))
            old = workspace["projectDetails"][pid]
            self.assertTrue(old["project"]["legacyLocked"])
            self.assertFalse(old["project"]["snapshotMissing"])
            self.assertEqual(old["result"], detail["result"])
            self.assertEqual(workspace["summary"]["resultReadyCount"], 1)
            self.assertEqual(self.request("original_record", old)["record"], detail)
            self.request("unlock", old, confirmed=True, ok=False)
            self.request("resume", old, confirmed=True, ok=False)
            self.request("delete", old, confirmed=True, ok=False)

    def test_browser_mismatches_are_not_results(self):
        for case in ("knowledge", "runAlgorithm", "wizardVersion", "project", "inputs", "inputHash", "resultHash",
                     "level", "stale", "rubricVersion", "rubricText", "ownerText", "unbound"):
            with self.subTest(case=case), closing(sqlite3.connect(":memory:")) as db:
                raw = json.loads(self.browser_locked())
                (pid, detail), = raw["projects"].items()
                run = detail["result"]["calculationRun"]
                if case == "knowledge":
                    detail["project"]["knowledgeSnapshotId"] = "another-version"
                elif case == "runAlgorithm":
                    run["algorithmVersion"] = "unverified"
                elif case == "wizardVersion":
                    detail["project"]["algorithmVersion"] = "unverified"
                elif case == "project":
                    detail["result"]["summary"]["id"] = "other"
                elif case == "inputs":
                    detail["scoreEntries"][0]["note"] = "stale note"
                elif case in ("inputHash", "resultHash"):
                    run[case] = "0" * 32
                elif case == "level":
                    detail["result"]["summary"].update(currentLevel="L5", currentIndex=5)
                elif case == "stale":
                    detail["resultStale"] = True
                elif case == "unbound":
                    detail["project"]["status"] = "scoring"
                else:
                    item = detail["template"]["scoreItems"][0]
                    cap = next(c for c in detail["template"]["capabilities"] if c["id"] == item["capabilityId"])
                    item["assessmentRubricEntries"] = deepcopy(cap["rubricEntries"])
                    if case == "ownerText":
                        cap["rubricEntries"][0]["criteria"] = "冲突判据"
                    key = "sourceVersion" if case == "rubricVersion" else "criteria"
                    item["assessmentRubricEntries"][0][key] = "冲突判据"
                data = json.dumps(raw, ensure_ascii=False).encode()
                db.executescript(w.WORKSPACE_SCHEMA + u.SCHEMA)
                u._browser_import(db, data)
                _, holds = u._audit(db, self.root, {})
                self.assertIn(pid, holds)
                db.execute("INSERT INTO migration_holds VALUES (?,?,?)", (pid, *holds[pid]))
                db.execute("PRAGMA user_version=2")
                u._recheck(db, self.root, {}, {u.BROWSER: data})
                d = w._present(db, self.root, w._read(db, pid))
                self.assertTrue(d["project"]["snapshotMissing"])
                self.assertIsNone(d["result"])
                dashboard = w.dashboard(db)
                self.assertEqual(dashboard["resultReadyCount"], 0)
                for summary in (w.overview(d), dashboard["recentProjects"][0]):
                    self.assertFalse(summary["resultReady"])
                    self.assertEqual(summary["currentLevel"], "")
                    self.assertIsNone(summary["currentIndex"])
                original = w._execute(db, self.root, {"action": "original_record", "id": pid, "revision": 1}, None)
                self.assertEqual(original["record"], detail)

    def test_sqlite_bad_input_or_stale_revokes_cached_level_without_rewriting_source(self):
        os.environ[OLD] = str(self.old)
        self.old.mkdir()
        with w.transaction(self.old) as db:
            for pid in ("tampered", "stale"):
                d = deepcopy(self.model["projectDetails"]["demo-project-002"])
                d["project"].pop("controlledDemoRevision")
                d["project"].update(id=pid, knowledgeSnapshotId="synthetic-050")
                w._calculate(d)
                if pid == "tampered":
                    d["scoreEntries"][0]["note"] = "本次输入和原计算不符"
                else:
                    d["resultStale"] = True
                w._store(db, d)
                old = w.overview(d)
                old.update(resultReady=True, currentIndex=5, currentLevel="L5")
                db.execute("UPDATE records SET summary=? WHERE id=?", (json.dumps(old), pid))
        with patch.object(m, "calculate_maturity_assessment", side_effect=AssertionError("must not recalculate")):
            self.assertEqual(set(self.transfer()["holds"]), {"stale", "tampered"})
            workspace = w.load(deepcopy(self.model))
            self.assertEqual(workspace["summary"]["resultReadyCount"], 0)
            for project in workspace["summary"]["recentProjects"]:
                self.assertEqual(project["currentLevel"], "")
                self.assertIsNone(project["currentIndex"])
                d = workspace["projectDetails"][project["id"]]
                self.assertTrue(d["project"]["snapshotMissing"])
                self.assertIsNone(d["result"])
                self.assertTrue(self.request("original_record", d)["record"]["result"]["ok"])
            self.assertEqual(set(u.verify(self.target, self.key)["holds"]), {"stale", "tampered"})

    def test_bound_draft_checks_input_without_recalculating_or_trusting_review(self):
        os.environ[OLD] = str(self.old)
        first = self.create(id="unchanged")
        second = self.create(id="changed")
        with w.transaction(self.old) as db:
            for d in (first, second):
                # Review values are inactive in a draft. The original evidence
                # is preserved even when the calculation disregards it.
                d["scoreEntries"][0]["reviewElements"] = {"tool": "L1"}
                if d is second:
                    d["scoreEntries"][0]["note"] = "与原试算不符"
                w._store(db, d)
        with patch.object(m, "calculate_maturity_assessment", side_effect=AssertionError("must not recalculate")):
            result = self.transfer()
            self.assertEqual(set(result["holds"]), {"changed"})
            loaded = self.load()
            self.assertTrue(loaded["unchanged"]["result"]["ok"])
            self.assertIsNone(loaded["changed"]["result"])
            self.request("save", loaded["changed"], scoreEntries=second["scoreEntries"], ok=False)
            self.assertEqual(self.request("original_record", loaded["changed"])["record"]["scoreEntries"],
                             second["scoreEntries"])

    def test_protect_backup_and_reject_nested_target(self):
        path, _ = self.browser()
        key = u.preflight(path)["sourceHash"]
        u.upgrade(path, self.target, key)
        os.environ[NEW] = str(self.target)
        with self.assertRaises(ValueError):
            u.upgrade(path, self.target / "backup" / "nested", key)
        self.assertFalse((self.target / "backup" / "nested").exists())
        backup = self.target / "backup" / u.BROWSER
        backup.write_bytes(path.read_bytes() + b" ")
        before = snapshot(self.target / "candidate")
        self.request("draft", id="blocked", project={}, ok=False)
        self.assertEqual(snapshot(self.target / "candidate"), before)
        with self.assertRaises(ValueError):
            u.rollback(self.target, key)

    def test_refuse_unknown_sources_changed_input_and_mixed_modes(self):
        self.assertFalse(w.enabled())
        path, _ = self.browser()
        key = u.preflight(path)["sourceHash"]
        path.write_bytes(path.read_bytes() + b" ")
        with self.assertRaises(ValueError):
            u.upgrade(path, self.target, key)
        self.assertFalse(self.target.exists())
        self.old.mkdir()
        with closing(sqlite3.connect(self.old / w.DATABASE)) as db:
            db.execute("CREATE TABLE unrelated (id INTEGER)")
        with self.assertRaises(ValueError):
            u.preflight(self.old)
        for data in ('{"version":"2.1","projects":{},"projects":{}}', '{"version":"3.0","projects":{}}', '{}'):
            path.write_text(data)
            with self.assertRaises(ValueError):
                u.preflight(path)
        path, _ = self.browser()
        self.target.mkdir()
        (self.target / "other").write_bytes(b"keep")
        with self.assertRaises(ValueError):
            u.upgrade(path, self.target, key)
        self.assertEqual((self.target / "other").read_bytes(), b"keep")
        os.environ.update({OLD: str(self.old), NEW: str(self.target)})
        with self.assertRaisesRegex(ValueError, "混用"):
            w.workspace_root()
        self.request("draft", project={}, ok=False)

    def test_links_wrong_owner_tampered_files_and_recovery(self):
        os.environ[OLD] = str(self.old)
        self.request("draft", id="draft", project={"name": "未完成"})
        alias = self.root / "alias"
        alias.symlink_to(self.root, target_is_directory=True)
        with self.assertRaises(ValueError):
            u.preflight(alias / "old")
        hard = self.root / "linked"
        hard.hardlink_to(self.old / w.DATABASE)
        with self.assertRaises(ValueError):
            u.preflight(self.old)
        hard.unlink()
        key = u.preflight(self.old)["sourceHash"]
        with self.assertRaises(ValueError):
            u.upgrade(self.old, alias / "missing", key)
        self.assertFalse((self.root / "missing").exists())
        self.transfer()
        with self.assertRaises(ValueError):
            u.verify(self.target, "0" * 64)
        dbpath = self.target / "candidate" / u.DATABASE
        dbpath.rename(dbpath.with_suffix(".saved"))
        dbpath.symlink_to(self.old / w.DATABASE)
        self.request("draft", project={}, ok=False)
        dbpath.unlink()
        dbpath.with_suffix(".saved").rename(dbpath)
        with closing(sqlite3.connect(dbpath)) as db:
            db.execute("PRAGMA user_version=777")
        self.request("draft", project={}, ok=False)
        with self.assertRaises(ValueError):
            u.verify(self.target, key)
        self.assertEqual(u.rollback(self.target, key)["state"], "restored")
        self.assertEqual(snapshot(self.target / "restored"), snapshot(self.old))
        os.environ.update({NEW: "", OLD: str(self.target / "backup")})
        self.request("draft", project={}, ok=False)
        backup = self.target / "backup" / w.DATABASE
        backup.write_bytes(backup.read_bytes() + b"bad")
        with self.assertRaises(ValueError):
            u.rollback(self.target, key)

    def test_real_file_size_limit_interruption_then_resume_without_source(self):
        os.environ[OLD] = str(self.old)
        self.request("draft", id="one", project={"name": "写入限制"})
        key = u.preflight(self.old)["sourceHash"]
        size = (self.old / w.DATABASE).stat().st_size
        script = """import resource,runpy,signal,sys
signal.signal(signal.SIGXFSZ,signal.SIG_IGN)
resource.setrlimit(resource.RLIMIT_FSIZE,(int(sys.argv.pop(1)),)*2)
sys.argv[0]='scripts/maturity_upgrade.py'
runpy.run_path(sys.argv[0],run_name='__main__')
"""
        result = subprocess.run([sys.executable, "-c", script, str(size), "upgrade", "--source", str(self.old),
                                 "--target", str(self.target), "--expect", key], cwd=ROOT, text=True, capture_output=True)
        self.assertNotEqual(result.returncode, 0, result.stdout)
        self.assertFalse(json.loads(result.stdout)["ok"])
        self.assertEqual(snapshot(self.target / "backup"), snapshot(self.old))
        self.assertFalse((self.target / "candidate").exists())
        os.environ.update({NEW: str(self.target), OLD: ""})
        self.request("draft", project={}, ok=False)
        self.old.rename(self.root / "offline")
        self.assertFalse(u.resume(self.target, key)["repeated"])
        self.assertEqual(self.load()["one"]["project"]["name"], "写入限制")
        self.assertTrue(u.resume(self.target, key)["repeated"])
        self.assertEqual(u.verify(self.target, key)["records"], 1)


if __name__ == "__main__":
    unittest.main()
