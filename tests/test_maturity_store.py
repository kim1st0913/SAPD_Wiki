"""Exercise normal server plumbing against explicitly initialized, disposable local stores."""
from __future__ import annotations

import base64
import hashlib
import json
import os
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from argparse import Namespace
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from copy import deepcopy
from io import BytesIO
from pathlib import Path
from threading import Barrier
from unittest.mock import patch

from openpyxl import load_workbook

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

    def test_default_web_store_and_compatibility_preserve_user_profiles(self):
        user = self.root / "profiles" / "sapd_wiki_user.sqlite3"
        default = user.parent / "maturity"
        args = Namespace(port=0, user_db=user)
        self.assertEqual(api.web_maturity_store(args), default)
        self.assertFalse(user.exists())
        self.mount(default)
        initial_id = self.wid
        self.req("draft", id="A", project={"name": "独立记录"})
        before = snapshot(default)
        with patch.object(store, "init", side_effect=AssertionError("must not recreate")):
            self.assertEqual(api.web_maturity_store(args), default)
        args.maturity_mode = "compat"
        self.assertIsNone(api.web_maturity_store(args))
        self.assertEqual(snapshot(default), before)
        w.configure_store()
        self.assertEqual(api.maturity_workspace_response()["persistence"], "browser_local_only")
        args.maturity_mode = None
        args.user_db = user.with_name("temporary.sqlite3")
        args.user_db.write_bytes(b"unrelated profile")
        sibling = api.web_maturity_store(args)
        self.assertNotEqual(sibling, default)
        self.assertEqual(sibling.parent, user.parent)
        self.assertNotIn("A", self.mount(sibling))
        self.assertNotEqual(self.wid, initial_id)
        self.assertEqual(api.web_maturity_store(args), sibling)
        self.assertEqual(args.user_db.read_bytes(), b"unrelated profile")
        self.assertEqual(snapshot(default), before)
        args.maturity_store_dir = default
        self.assertEqual(self.mount(api.web_maturity_store(args))["A"]["project"]["name"], "独立记录")
        self.assertEqual(self.wid, initial_id)
        args.maturity_mode = "compat"
        with self.assertRaisesRegex(ValueError, "兼容"):
            api.web_maturity_store(args)

    def test_default_store_blocks_recreation_and_implicit_test_writes(self):
        user = self.root / "profiles" / "sapd_wiki_user.sqlite3"
        args = Namespace(port=5173)
        self.assertIsNone(api.web_maturity_store(args))
        args.maturity_mode = "local"
        with self.assertRaisesRegex(ValueError, "5173"):
            api.web_maturity_store(args)
        args.port, args.ephemeral_user_state, args.user_db = 0, True, user
        with self.assertRaisesRegex(ValueError, "临时"):
            api.web_maturity_store(args)
        args.maturity_mode = None
        self.assertIsNone(api.web_maturity_store(args))
        args.ephemeral_user_state = False
        for variable in (OLD, CANDIDATE):
            with patch.dict(os.environ, {variable: str(self.root / "unmounted")}):
                self.assertIsNone(api.web_maturity_store(args))
                self.assertTrue(api.reserved_preview_port_blockers(Namespace(port=5173)))
        self.assertFalse(user.parent.exists())
        default = user.parent / "maturity"
        default.mkdir(parents=True)
        with self.assertRaisesRegex(ValueError, "工作区标识"):
            api.web_maturity_store(args)
        self.assertFalse(any(default.iterdir()))
        default.rmdir()
        default.symlink_to(self.root / "elsewhere", target_is_directory=True)
        with self.assertRaisesRegex(ValueError, "链接"):
            api.web_maturity_store(args)
        self.assertFalse((self.root / "elsewhere").exists())
        default.unlink()
        state = store.init(default)
        marker = default / "published"
        marker.rename(self.root / "saved")
        with self.assertRaisesRegex(ValueError, "发布标记"):
            api.web_maturity_store(args)
        self.assertFalse(marker.exists())
        (self.root / "saved").rename(marker)
        store.rollback(default, state["sourceHash"])
        rolled = snapshot(default)
        with self.assertRaisesRegex(ValueError, "回退"):
            api.web_maturity_store(args)
        self.assertEqual(snapshot(default), rolled)
        args.maturity_mode = "compat"
        self.assertIsNone(api.web_maturity_store(args))
        self.assertFalse(user.exists())

    def test_product_scopes_templates_and_cross_customer_reassessment(self):
        directory = api.web_maturity_store(Namespace(port=0, user_db=self.root / "sapd_wiki_user.sqlite3"))
        self.mount(directory)
        first = dict(self.project, name="初评", organization="甲企业")
        second = dict(self.project, name="直接评估", organization="乙企业")
        standard = self.req("create", project=first, source=self.source)
        self.assertEqual(len(standard["scoreEntries"]), 185)
        candidate = self.req("create", project=first, source=self.source, intent="adjust")
        template = deepcopy(candidate["template"])
        removed = next(c for c in template["capabilities"] if c["code"] == "T-AS.AD")
        template["capabilities"].remove(removed)
        template["focuses"] = [f for f in template["focuses"] if f["capabilityId"] != removed["id"]]
        for key in ("focusServiceMappings", "scoreItems"):
            template[key] = [r for r in template[key] if r["focusId"] not in removed["focusIds"]]
        trimmed = self.req("activate", candidate, template=template)

        def finish(detail, *, skip=None):
            rows = deepcopy(detail["scoreEntries"])
            excluded = {item["id"] for item in detail["template"]["scoreItems"] if item["capabilityId"] == skip}
            for row in rows:
                if row["scoreItemId"] in excluded:
                    row["isApplicable"] = False
                else:
                    row.update(elements=dict.fromkeys(m.ELEMENT_KEYS, "L3"), targetElements=dict.fromkeys(m.ELEMENT_KEYS, "L4"),
                               evidenceSummary="仅甲企业证据", note="仅甲企业说明", status="scored")
            return self.req("complete", self.req("save", detail, scoreEntries=rows))

        prior = finish(trimmed)
        self.assertEqual(len(prior["scoreEntries"]), 171)
        industry = self.req("workspace", project={"name": "行业模板"}, source=prior["source"])
        industry = self.req("activate", industry, template=industry["template"])
        for source in (prior["source"], industry["source"]):
            direct = self.req("create", project=second, source=source, intent="direct")
            self.assertEqual(direct["project"]["organization"], "乙企业")
            self.assertEqual(len(direct["scoreEntries"]), 171)
            self.assertEqual(direct["result"]["summary"]["scoredItemCount"], 0)
            self.assertNotEqual(direct["project"]["binding"], prior["project"]["binding"])
            self.assertFalse(any(e["elements"] or e["targetElements"] or e["note"] or e["evidenceSummary"]
                                 for e in direct["scoreEntries"]))
            adjusted = self.req("create", project=second, source=source, intent="adjust")
            self.assertEqual(adjusted["project"]["status"], "template_configuring")
            self.assertNotEqual(adjusted["template"]["id"], source["id"])
            self.assertFalse(adjusted["scoreEntries"])
        reopened = self.mount(directory)[prior["project"]["id"]]
        self.assertEqual(reopened["scoreEntries"], prior["scoreEntries"])
        self.assertEqual(reopened["template"], prior["template"])
        follow = self.req("create", project={**first, "name": "复评"}, previousProjectId=prior["project"]["id"],
                          previousRevision=prior["project"]["revision"], source=self.source)
        current = finish(follow, skip=removed["id"])
        comparison = current["comparison"]
        self.assertEqual(comparison["label"], "部分可比")
        self.assertEqual(comparison["previousScope"], {"total": 171, "applicable": 171, "notApplicable": 0})
        self.assertEqual(comparison["currentScope"], {"total": 185, "applicable": 171, "notApplicable": 14})
        self.assertIsNone(comparison["difference"])
        self.assertTrue(any(row["eligible"] for row in comparison["rows"]))
        self.assertTrue(any(not row["eligible"] and row["reason"] for row in comparison["rows"]))
        for change in ({"result": None}, {"result": ["无法确认的旧结果"]}, {"resultStale": True}, {"template": {}},
                       {"project": {**prior["project"], "algorithmVersion": "未知旧版本"}},
                       {"project": {**prior["project"], "snapshotMissing": True}},
                       {"project": {**prior["project"], "organization": "乙企业"}}):
            unavailable = w._comparison(current, {**prior, **change})
            self.assertFalse(unavailable["rows"])
            self.assertIsNone(unavailable["difference"])
        self.assertEqual(self.mount(directory)[current["project"]["id"]]["comparison"], comparison)

    def formal_ready(self):
        store.init(self.live)
        self.mount(self.live)
        d = self.req("create", id="one", project=self.project, source=self.source)
        rows = deepcopy(d["scoreEntries"])
        for row in rows:
            row.update(elements=dict.fromkeys(m.ELEMENT_KEYS, "L3"),
                       targetElements=dict.fromkeys(m.ELEMENT_KEYS, "L4"), status="scored")
        d = self.req("complete", self.req("save", d, scoreEntries=rows))
        d = self.req("save", d, reportNarrative={key: "合成正文 " + key for key in m.REPORT_SECTIONS})
        return d, dict(operation="formal", requestId="confirmed", preview=self.req("report", d, operation="preview")["preview"])

    def test_history_exact_bytes_and_permission_recovery(self):
        original, formal = self.formal_ready()
        d = self.req("report", original, **formal)
        artifact = d["currentReport"]["artifactId"]
        path = self.live / "live" / artifact / "report.md"
        data = path.read_bytes()
        self.assertIn(b"\n", data)
        with self.subTest("line endings"):
            path.write_bytes(data.replace(b"\n", b"\r\n"))
            try:
                self.req("history", d, artifactId=artifact, ok=False)
                self.req("archive", d, confirmed=True, ok=False)
            finally:
                path.write_bytes(data)
        with self.subTest("permission"), patch.object(w, "_report_read", side_effect=PermissionError(13, "denied", "/private/secret")):
            detail = api.maturity_workspace_response()["projectDetails"]["one"]
            self.assertIsNone(detail["report"])
            self.assertNotIn("secret", detail["reportDiagnostic"])
            self.assertIn("权限", detail["reportDiagnostic"])
        restored = self.mount(self.live)["one"]
        self.assertNotIn("reportDiagnostic", restored)
        self.assertEqual(self.req("history", restored, artifactId=artifact)["markdown"].encode(), data)
        self.assertEqual(self.req("report", original, **formal)["project"]["revision"], restored["project"]["revision"])

    def test_missing_report_cannot_replace_or_erase_locked_comparison_basis(self):
        original, formal = self.formal_ready()
        prior = self.req("report", original, **formal)
        follow = self.req("create", id="two", project={**self.project, "name": "同口径复评"}, source=self.source,
                          previousProjectId="one", previousRevision=prior["project"]["revision"])
        rows = deepcopy(follow["scoreEntries"])
        for row in rows:
            row.update(elements=dict.fromkeys(m.ELEMENT_KEYS, "L3"),
                       targetElements=dict.fromkeys(m.ELEMENT_KEYS, "L4"), status="scored")
        active = self.req("complete", self.req("save", follow, scoreEntries=rows))
        comparison = active["comparison"]
        self.assertEqual((comparison["label"], comparison["difference"]), ("同口径", 0))
        artifact = prior["currentReport"]["artifactId"]
        path = self.live / "live" / artifact / "report.md"
        displaced = self.root / "displaced.md"
        path.rename(displaced)
        try:
            details = api.maturity_workspace_response()["projectDetails"]
            self.assertIsNone(details["one"]["report"])
            self.assertTrue(details["one"]["reportDiagnostic"])
            self.assertEqual(details["two"]["comparison"], comparison)
            self.req("history", prior, artifactId=artifact, ok=False)
        finally:
            displaced.rename(path)
        details = self.mount(self.live)
        self.assertEqual(details["two"]["comparison"], comparison)
        self.assertEqual(details["one"]["report"]["markdown"], path.read_text())
        missing = w._comparison(active, {**prior, "result": None})
        self.assertEqual((missing["difference"], missing["rows"]), (None, []))

    def test_publication_interrupted_before_and_after_file_commit(self):
        d, formal = self.formal_ready()
        error = PermissionError(13, "denied", "/private/secret")
        with patch.object(upgrade, "_publish", side_effect=error):
            rejected = self.req("report", d, **formal, ok=False)
            self.assertIn("权限", rejected["message"])
        self.assertEqual(len(self.mount(self.live)["one"]["reportPending"]), 1)
        publish = w._publish_job

        def fail_ready(db, job):
            if job["state"] == "ready":
                raise error
            return publish(db, job)

        with patch.object(w, "_publish_job", side_effect=fail_ready):
            self.req("report", d, **formal, ok=False)
        self.req("save", d, requestId=formal["requestId"], reportNarrative={"nextSteps": "不应生效"}, ok=False)
        recovered = self.mount(self.live)["one"]
        self.assertEqual(recovered["currentReport"]["edition"], 1)
        self.assertEqual(recovered["reportPending"], [])
        repeated = self.req("report", d, **formal)
        self.assertEqual(repeated["project"]["revision"], recovered["project"]["revision"])
        self.assertEqual(len(self.mount(self.live)["one"]["reportHistory"]), 1)

    def test_unlock_reimport_retry_and_reexport_preserve_report(self):
        original, formal = self.formal_ready()
        reported = self.req("report", original, **formal)
        artifact = reported["currentReport"]["artifactId"]
        files = self.live / "live" / artifact
        before = snapshot(files)
        d = self.req("unlock", reported, confirmed=True)

        def download(detail):
            data = self.req("score_export", detail)["package"]["workbookBase64"]
            return load_workbook(BytesIO(base64.b64decode(data)))

        book = download(d)
        for columns, value in (("IJKL", "L2"), ("QRST", "L3")):
            for col in columns:
                book["评估模板"][col + "3"] = value
        output = BytesIO()
        book.save(output)
        args = {"exchange": {"workbookBase64": base64.b64encode(output.getvalue()).decode("ascii")}}
        preview = self.req("score_import", d, **args)
        self.assertEqual(preview["batch"]["changedCount"], 1)
        args.update(confirm=True, confirmSource=True, preview=preview["preview"], requestId="upload-one")
        first = self.req("score_import", d, **args)
        self.assertEqual(self.req("score_import", d, **args)["project"]["revision"], first["project"]["revision"])
        reopened = self.mount(self.live)["one"]
        self.assertEqual(len(reopened["exchangeBatches"]), 1)
        self.assertEqual(reopened["project"]["revision"], d["project"]["revision"] + 1)
        self.assertEqual(reopened["scoreEntries"][1:], d["scoreEntries"][1:])
        sheet = download(reopened)["评估模板"]
        self.assertEqual([sheet[col + "3"].value for col in "IJKLQRST"], ["L2"] * 4 + ["L3"] * 4)
        self.assertEqual(self.req("history", reopened, artifactId=artifact)["html"], reported["report"]["html"])
        self.assertEqual(snapshot(files), before)

    def test_existing_inputs_and_stale_same_name_source(self):
        store.init(self.live)
        self.mount(self.live)
        asset = self.req("workspace", id="asset", project={"name": "行业模板"}, source=self.source)
        asset = self.req("activate", asset, template=asset["template"])
        source = asset["source"]
        draft = self.req("draft", project=self.project, source=source)
        candidate = self.req("create", project=self.project, source=source, intent="adjust")
        bound = self.req("create", project=self.project, source=source)
        retired = self.req("retire", asset, reason="停用旧版")
        restored = self.req("restore", retired, reason="已核对")
        self.assertEqual(asset["template"]["name"], restored["template"]["name"])
        self.assertNotEqual(source["versionId"], restored["source"]["versionId"])
        self.req("create", draft, project=self.project, source=source, ok=False)
        self.req("activate", candidate, template=candidate["template"], ok=False)
        renewed = self.req("create", draft, project=self.project, source=restored["source"])
        for detail, key, value in ((bound, "evidenceReference", "仅证据"),
                                   (renewed, "targetElements", {"organization": "L3"})):
            rows = deepcopy(detail["scoreEntries"])
            for edit in (value, {} if isinstance(value, dict) else ""):
                rows[0][key] = edit
                detail = self.req("save", detail, scoreEntries=rows)
                self.req("replace", detail, confirmed=True, source=self.source, ok=False)
                if edit:
                    # Older restored rows need not carry the later sticky input flag.
                    historical = deepcopy(detail)
                    historical["project"].pop("hasInput")
                    with w.transaction(w.workspace_root()) as db, self.assertRaisesRegex(ValueError, "从未录入"):
                        w._change(db, w.workspace_root(), historical,
                                  {"action": "replace", "confirmed": True, "source": self.source}, self.model["template"])
                self.req("candidate", detail, template=asset["template"], ok=False)
                reread = self.mount(self.live)[detail["project"]["id"]]
                self.assertEqual(reread["scoreEntries"][0][key], edit)
                self.assertEqual(reread["project"]["binding"], detail["project"]["binding"])

    def test_forced_exit_before_and_after_report_publication(self):
        original, formal = self.formal_ready()
        args = {**formal, "action": "report", "workspaceId": self.wid,
                **{field: original["project"][field] for field in ("id", "revision", "binding")}}
        child = """import json, os, sys
sys.path.insert(0, "src")
from sapd_wiki import maturity_upgrade as upgrade, maturity_workspace as w
w.configure_store(sys.argv[1])
publish = upgrade._publish
def stop(stage, dest):
    if sys.argv[2] == "after":
        publish(stage, dest)
    os._exit(97)
upgrade._publish = stop
print(w.command(json.load(sys.stdin), None))
"""
        for phase in ("before", "after"):
            process = subprocess.run([sys.executable, "-c", child, str(self.live), phase], cwd=ROOT,
                                     env={**os.environ, "HOME": str(self.root), "TMPDIR": str(self.root)},
                                     input=json.dumps(args), capture_output=True, text=True, timeout=30)
            self.assertEqual(process.returncode, 97, process.stderr + process.stdout[:200])
            restored = self.mount(self.live)["one"]
            if phase == "before":
                self.assertEqual(len(restored["reportPending"]), 1)
                self.assertFalse(restored["reportHistory"])
                self.assertEqual(restored["project"]["revision"], original["project"]["revision"])
        self.assertEqual(restored["reportPending"], [])
        self.assertEqual(restored["currentReport"]["edition"], 1)
        self.assertEqual(restored["project"]["revision"], original["project"]["revision"] + 1)
        self.assertEqual(self.req("report", original, **formal)["project"]["revision"], restored["project"]["revision"])
        self.assertEqual(store.verify(self.live)["reports"], 1)

    def test_late_publication_is_history_only_after_new_edits(self):
        d, formal = self.formal_ready()
        publish = w._publish_job

        def fail_ready(db, job):
            if job["state"] == "ready":
                raise OSError(28, "disk full")
            return publish(db, job)

        with patch.object(w, "_publish_job", side_effect=fail_ready):
            failed = self.req("report", d, **formal, ok=False)
            self.assertIn("空间", failed["message"])
        newer = self.req("save", d, reportNarrative={**d["reportNarrative"], "nextSteps": "新计划"})
        self.assertEqual(self.req("report", d, **formal, ok=False)["code"], "revision_conflict")
        preview = self.req("report", newer, operation="preview")
        current = self.req("report", newer, operation="formal", preview=preview["preview"])
        self.assertEqual([j["edition"] for j in current["reportHistory"]], [2, 1])
        self.assertFalse(current["reportPending"])
        archived = self.req("archive", current, confirmed=True)
        restored = self.mount(self.live)["one"]
        self.assertEqual(restored["currentReport"]["edition"], 2)
        self.assertEqual(restored["reportNarrative"]["nextSteps"], "新计划")
        self.assertEqual(restored["project"]["revision"], archived["project"]["revision"])
        self.assertNotIn("新计划", self.req("history", restored, artifactId=restored["reportHistory"][1]["artifactId"])["markdown"])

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

    def test_two_writers_stale_revision_and_repeated_commit(self):
        store.init(self.live)
        self.mount(self.live)
        detail = self.req("create", id="shared", project=self.project, source=self.source)
        gate = Barrier(2)

        def submit(note):
            rows = deepcopy(detail["scoreEntries"])
            rows[0]["note"] = note
            args = {"action": "save", "requestId": "request-" + note, "workspaceId": self.wid, "id": "shared",
                    "revision": 1, "binding": detail["project"]["binding"], "scoreEntries": rows}
            gate.wait(timeout=10)
            return args, w.command(args, None)

        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(submit, ("A", "B")))
        (winner, accepted), = [pair for pair in responses if pair[1]["ok"]]
        (loser, rejected), = [pair for pair in responses if not pair[1]["ok"]]
        self.assertEqual(rejected["code"], "revision_conflict")
        self.assertEqual(rejected["conflict"], {"id": "shared", "revision": 2, "deleted": False})
        self.assertTrue(w.command(winner, None)["repeated"])
        self.assertEqual(w.command(loser, None), rejected)
        self.assertEqual(self.mount(self.live)["shared"]["scoreEntries"], accepted["detail"]["scoreEntries"])
        self.assertEqual(store.verify(self.live)["revisions"], 2)
        self.req("delete", accepted["detail"], confirmed=True)
        self.assertTrue(w.command(loser, None)["conflict"]["deleted"])
        refreshed = api.maturity_workspace_response()
        self.assertNotIn("shared", refreshed["projectDetails"])
        self.assertEqual(refreshed["deletedProjectRevisions"], {"shared": 3})

    def test_score_partial_import_ignores_only_blank_default_applicable_rows(self):
        store.init(self.live)
        self.mount(self.live)
        d = self.req("create", id="partial", project=self.project, source=self.source)
        exported = self.req("score_export", d, path="score/export", saveToConfiguredDirectory=True)
        book = load_workbook(BytesIO(Path(exported["outputPath"]).read_bytes()))
        sheet = book["评估模板"]
        self.assertEqual([sheet[f"H{i}"].value for i in range(3, 188)], ["适用"] * 185)

        def exchange():
            data = BytesIO()
            book.save(data)
            return {"workbookBase64": base64.b64encode(data.getvalue()).decode("ascii")}

        def counts(receipt):
            return tuple(receipt["batch"][field] for field in
                         ("successCount", "changedCount", "skippedCount", "failureCount", "written"))

        blank = self.req("score_import", d, exchange=exported["package"], ok=False)
        self.assertEqual(counts(blank), (0, 0, 0, 185, 0))
        for column in "IJKL":
            sheet[column + "3"] = "L3"
        for column in "QRST":
            sheet[column + "3"] = "L4"
        incoming = exchange()
        full = self.req("score_import", d, exchange=incoming)
        self.assertEqual(counts(full), (1, 1, 0, 184, 0))
        opts = {"exchange": incoming, "partial": True, "notePolicy": "keep"}
        preview = self.req("score_import", d, **opts)
        self.assertEqual(counts(preview), (1, 1, 184, 0, 0))
        self.assertFalse(preview["rowErrors"])
        self.assertEqual(self.mount(self.live)["partial"]["scoreEntries"], d["scoreEntries"])
        confirmed = self.req("score_import", d, **opts, confirm=True, confirmSource=True, preview=preview["preview"])
        self.assertEqual(confirmed["exchangeBatches"][-1]["written"], 1)
        restored = self.mount(self.live)["partial"]
        self.assertFalse(restored["scoreImportIssues"])
        self.assertEqual(restored["scoreEntries"][0]["elements"], dict.fromkeys(m.ELEMENT_KEYS, "L3"))
        self.assertEqual(restored["scoreEntries"][1:], d["scoreEntries"][1:])

        rows = deepcopy(restored["scoreEntries"])
        rows[1].update(isApplicable=False, naReason="原来不适用")
        rows[2].update(note="原备注", evidenceSummary="保留证据")
        updated = self.req("save", restored, scoreEntries=rows)
        # H4 now reactivates an excluded item. H5 explicitly excludes another.
        sheet["H5"] = "不适用"
        sheet["H6"] = "非法值"
        sheet["I7"] = "L2"
        sheet["Y8"] = "仅备注"
        sheet["M9"] = "仅现状说明"
        sheet["X10"] = "仅目标说明"
        sheet["Q11"] = "L4"
        sheet["H12"] = None
        partial = self.req("score_import", updated, exchange=exchange(), partial=True)
        self.assertEqual(counts(partial), (2, 1, 176, 7, 0))
        self.assertEqual({e["row"]: e["code"] for e in partial["rowErrors"]},
                         {6: "applicability_invalid", **{i: "dimension_level_invalid" for i in (4, 7, 8, 9, 10, 11)}})
        self.assertEqual(partial["changes"][0]["row"], 5)
        self.assertFalse(partial["changes"][0]["after"]["isApplicable"])
        self.assertEqual(self.mount(self.live)["partial"]["scoreEntries"], updated["scoreEntries"])

        book = load_workbook(BytesIO(base64.b64decode(incoming["workbookBase64"])))
        sheet = book["评估模板"]
        for column in "IJKLQRST":
            sheet[column + "4"] = "L3"
        sheet["H5"] = "不适用"
        opts["exchange"] = exchange()
        preview = self.req("score_import", updated, **opts)
        self.assertEqual(counts(preview), (3, 2, 182, 0, 0))
        saved = self.req("score_import", updated, **opts, confirm=True, confirmSource=True, preview=preview["preview"])
        included, excluded = saved["scoreEntries"][1:3]
        self.assertTrue(included["isApplicable"])
        self.assertEqual(included["elements"], dict.fromkeys(m.ELEMENT_KEYS, "L3"))
        self.assertFalse(excluded["isApplicable"])
        self.assertEqual((excluded["note"], excluded["evidenceSummary"]), ("原备注", "保留证据"))

    def test_legacy_manual_locks_and_old_name_partial_import(self):
        store.init(self.live)
        self.mount(self.live)
        d = self.req("create", project={**self.project, "name": "合成  项目"}, source=self.source, intent="adjust")
        d = self.req("activate", d, template=d["template"])
        old_name = d["template"]["name"]
        rows = deepcopy(d["scoreEntries"])
        ids = [r["itemId"] for r in m._template_business_rows(d["template"])]
        by_id = {r["scoreItemId"]: r for r in rows}
        for item in ids[:3]:
            by_id[item].update(elements=dict.fromkeys(m.ELEMENT_KEYS, "L3"), targetElements=dict.fromkeys(m.ELEMENT_KEYS, "L4"),
                               dimensionNotes={"tool": "保留工具说明"}, evidenceReference="保留证据", lastUpdateScope="ITEM")
        by_id[ids[1]].update(l2CurrentIndividuallyAdjusted=False, l2TargetIndividuallyAdjusted=True)
        d = self.req("save", d, scoreEntries=rows)
        package = self.req("score_export", d)["package"]
        d = self.req("save", d, project={**self.project, "name": "更名后的评估"})
        self.assertIn(old_name, d["project"]["aliases"])
        book = load_workbook(BytesIO(base64.b64decode(package["workbookBase64"])))
        sheet = book["评估模板"]
        sheet["Y3"] = "核对后的备注"
        sheet["H4"] = "不适用"
        sheet["Q5"] = "L1"

        def exchange():
            stream = BytesIO()
            book.save(stream)
            return {"workbookBase64": base64.b64encode(stream.getvalue()).decode("ascii")}

        options = dict(exchange=exchange(), partial=True)
        preview = self.req("score_import", d, **options)
        self.assertEqual(preview["batch"]["fileTemplateName"], old_name)
        self.assertEqual(preview["batch"]["templateName"], d["template"]["name"])
        self.assertFalse(preview["batch"]["sourceVerified"])
        self.assertEqual([c["manual"] for c in preview["changes"]], [True, True])
        self.assertEqual([e["row"] for e in preview["rowErrors"]], [5])
        self.req("score_import", d, **options, preview=preview["preview"], confirm=True, ok=False)
        saved = self.req("score_import", d, **options, preview=preview["preview"], confirm=True, confirmSource=True)
        entries = {r["scoreItemId"]: r for r in saved["scoreEntries"]}
        for item, flags in zip(ids[:2], [(True, True), (False, True)]):
            self.assertEqual(tuple(entries[item][k] for k in ("l2CurrentIndividuallyAdjusted", "l2TargetIndividuallyAdjusted")), flags)
            self.assertEqual(entries[item]["evidenceReference"], "保留证据")
            self.assertEqual(entries[item]["dimensionNotes"]["tool"], "保留工具说明")
        self.assertFalse(entries[ids[1]]["isApplicable"])
        self.assertEqual(entries[ids[2]], by_id[ids[2]])
        self.assertEqual(self.mount(self.live)[saved["project"]["id"]]["scoreEntries"], saved["scoreEntries"])
        info = book["模板基础信息"]
        self.assertIn("  ", old_name)
        info["B2"] = old_name.replace("  ", " ")
        other = self.req("score_import", saved, exchange=exchange(), partial=True, ok=False)
        self.assertEqual(other["rowErrors"][0]["code"], "template_name_mismatch")
        info["B2"], info["B4"] = old_name, "错误版本"
        bad = self.req("score_import", saved, exchange=exchange(), partial=True, ok=False)
        self.assertEqual(bad["rowErrors"][0]["code"], "template_version_mismatch")

    def test_score_exchange_preserves_literal_notes_and_rejects_stale_preview(self):
        store.init(self.live)
        self.mount(self.live)
        d = self.req("create", id="sheet", project=self.project, source=self.source)
        rows = deepcopy(d["scoreEntries"])
        row = rows[0]
        row.update(elements=dict.fromkeys(m.ELEMENT_KEYS, "L3"), targetElements=dict.fromkeys(m.ELEMENT_KEYS, "L4"),
                   note="=有等号的说明", evidenceSummary="独立证据", dimensionNotes={"tool": "=1+1"})
        d = self.req("save", d, scoreEntries=rows)
        result = self.req("score_export", d, path="score/export", saveToConfiguredDirectory=True)
        package = result["package"]
        book = load_workbook(BytesIO(Path(result["outputPath"]).read_bytes()))
        sheet = book["评估模板"]
        self.assertEqual((sheet["Y3"].value, sheet["Y3"].data_type), ("=有等号的说明", "s"))
        self.assertEqual((sheet["O3"].value, sheet["O3"].data_type), ("=1+1", "s"))
        sheet["AB10001"].number_format = "0.00"  # styled blank outside the business area
        book["模板基础信息"]["E9"].number_format = "0.00"

        def exchange():
            data = BytesIO()
            book.save(data)
            return {"workbookBase64": base64.b64encode(data.getvalue()).decode("ascii")}

        original = self.req("score_import", d, exchange=exchange())
        self.assertEqual(original["batch"]["changedCount"], 0)
        sheet["Y3"] = "=1+1"
        invalid = self.req("score_import", d, exchange=exchange(), ok=False)
        self.assertEqual(invalid["rowErrors"][0]["code"], "xlsx_nonliteral")
        sheet["Y3"] = "核对后的说明"
        incoming = exchange()
        opts = {"exchange": incoming, "notePolicy": "keep", "partial": True}
        preview = self.req("score_import", d, **opts)
        self.assertEqual(preview["batch"]["changedCount"], 1)
        self.assertFalse(preview["batch"]["sourceVerified"])
        submit = {**opts, "confirmSource": True, "preview": preview["preview"]}
        self.req("score_import", d, **submit, confirm="false", ok=False)
        self.req("score_import", d, **{**submit, "confirmSource": False}, confirm=True, ok=False)
        rows[0]["note"] = "另一窗口的输入"
        newer = self.req("save", d, scoreEntries=rows)
        self.assertEqual(self.req("score_import", d, **submit, confirm=True, ok=False)["code"], "revision_conflict")
        self.req("score_import", newer, **submit, confirm=True, ok=False)
        self.req("score_export", d, path="score/export", saveToConfiguredDirectory=True, ok=False)
        self.assertEqual(self.mount(self.live)["sheet"]["scoreEntries"], newer["scoreEntries"])
        check = self.req("score_import", newer, **opts)
        saved = self.req("score_import", newer, **opts, confirm=True, confirmSource=True, preview=check["preview"])
        self.assertEqual(saved["scoreEntries"][0]["note"], "核对后的说明")
        self.assertEqual(saved["scoreEntries"][0]["evidenceSummary"], "独立证据")
        self.assertEqual(saved["scoreEntries"][0]["dimensionNotes"]["tool"], "=1+1")
        self.assertEqual(len(list(self.output.rglob("*.xlsx"))), 1)
        rows[0]["note"] = "甲" * 32768
        self.assertEqual(m.export_maturity_score_exchange({**d, "scoreEntries": rows})["dataState"], "invalid_text")

    def test_restore_retains_backup_history_and_browser_rejects_nonfinite(self):
        key = store.init(self.live)["sourceHash"]
        self.mount(self.live)
        d = self.req("draft", id="imported", project={"name": "历史计划"}, requestId="historic")
        self.req("draft", d, project={"name": "补充计划"})
        archive, copy = self.root / "backup", self.root / "restored"
        backup_key = store.backup(self.live, archive)["sourceHash"]
        store.migrate(archive, copy, backup_key, restore=True)
        # A valid current row and an empty initial store do not establish retention.
        with closing(sqlite3.connect(copy / "live" / upgrade.DATABASE)) as db:
            db.execute("DELETE FROM requests WHERE key='historic'")
            db.commit()
        with self.assertRaisesRegex(ValueError, "请求登记"):
            store.verify(copy)
        self.assertEqual(store.verify(self.live, key)["revisions"], 2)
        raw = self.root / "old.json"
        raw.write_text('{"version":"2.1","projects":{},"sample":1e9999}')
        with self.assertRaisesRegex(ValueError, "非有限"):
            store.preflight(raw)

    def test_offline_upgrade_interrupted_after_rename(self):
        # Exit in a separate process after fsync/rename so no context manager
        # gets an opportunity to clean up the lock or run the next step.
        child = """import os, runpy, sys
sys.path.insert(0, "src")
from sapd_wiki import maturity_upgrade as upgrade
phase = sys.argv.pop(1)
publish = upgrade._publish
def stop_after(stage, dest):
    publish(stage, dest)
    if dest.name == phase:
        os._exit(97)
upgrade._publish = stop_after
runpy.run_path("scripts/maturity_store.py", run_name="__main__")
"""
        def interrupt(phase, *args):
            proc = subprocess.run([sys.executable, "-c", child, phase, *map(str, args)], cwd=ROOT,
                                  env={**os.environ, "HOME": str(self.root), "TMPDIR": str(self.root)},
                                  capture_output=True, timeout=30)
            self.assertEqual(proc.returncode, 97, proc.stderr + proc.stdout)

        old = self.root / "old"
        with patch.dict(os.environ, {OLD: str(old)}):
            self.wid = None
            self.req("draft", id="plan", project={"name": "原始记录"})
        initial = snapshot(old)
        key = store.preflight(old)["sourceHash"]
        interrupt("live", "upgrade", "--source", old, "--target", self.live, "--expect", key)
        with self.assertRaisesRegex(ValueError, "发布标记"):
            store.verify(self.live)
        old.rename(self.root / "offline")
        self.assertTrue(store.resume(self.live, key)["repeated"])
        d = self.mount(self.live)["plan"]
        self.req("draft", d, project={"name": "迁入后修改"})
        w.configure_store()
        archive, copy = self.root / "backup", self.root / "restored"
        interrupt("archive", "backup", "--target", self.live, "--output", archive)
        backup_key = store.preflight(archive)["sourceHash"]
        snap = snapshot(archive)
        interrupt("source", "restore", "--source", archive, "--target", copy, "--expect", backup_key)
        self.assertEqual(snapshot(archive), snap)
        archive.rename(self.root / "external")
        self.assertFalse(store.resume(copy, backup_key)["repeated"])
        interrupt("rollback", "rollback", "--target", self.live, "--expect", key)
        with self.assertRaisesRegex(ValueError, "回退"):
            store.verify(self.live)
        self.assertEqual(snapshot(self.live / "rollback" / "original"), initial)
        self.assertEqual(snapshot(self.root / "offline"), initial)
        self.assertEqual(self.mount(copy)["plan"]["project"]["name"], "迁入后修改")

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
        self.assertEqual(check()["maturity_persistence"], "pending_initialization")
        store.init(path)
        self.assertEqual(check()["maturity_persistence"], "local_sqlite")
        self.assertEqual(check(True)["maturity_persistence"], "local_sqlite")
        self.assertEqual(check(None, "--maturity-store-dir", path)["maturity_persistence"], "local_sqlite")
        check(False, "--maturity-store-dir", path, ok=False)
        check("true", ok=False)
        check(True, "--maturity-store-dir", self.live, ok=False)
        self.assertEqual(check(False)["maturity_persistence"], "disabled")


if __name__ == "__main__":
    unittest.main()
