#!/usr/bin/env python3
"""Exercise opt-in maturity state with generated projects, XLSX and actual report files only."""
from __future__ import annotations

import base64
import json
import os
import sys
import tempfile
import uuid
from copy import deepcopy
from io import BytesIO
from pathlib import Path
from unittest.mock import patch

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from sapd_wiki import maturity as m, maturity_workspace as w  # noqa: E402
from audit_maturity_report_surface_parity import result_matrix, source_contract_checks  # noqa: E402


def alter(package, change):
    workbook = load_workbook(BytesIO(base64.b64decode(package["workbookBase64"])))
    change(workbook["评估模板"])
    output = BytesIO()
    workbook.save(output)
    return {"fileName": "合成.xlsx", "workbookBase64": base64.b64encode(output.getvalue()).decode("ascii")}


def run(root: Path):
    standard = m.build_maturity_workspace(json.loads(
        (ROOT / "frontend/capability-browser/public/data/capability-workbench.json").read_text(encoding="utf-8")))
    standard["template"]["knowledgeSnapshotId"] = "synthetic-1"
    source = w.reference(standard["template"], {})
    seed = standard["projectDetails"]["demo-project-002"]
    fields = dict(seed["project"], name="合成测试", organization="合成企业")
    groups = []

    def request(action, d=None, *, ok=True, **kwargs):
        context = {k: d["project"][k] for k in ("id", "revision", "binding") if k in d["project"]} if d else {}
        result = w.command({"action": action, "requestId": uuid.uuid4().hex, **context, **kwargs}, lambda: standard)
        assert result.get("ok") is ok, (action, result.get("message"), str(result.get("rowErrors"))[:300])
        return result.get("detail", result)

    def read(d):
        with w.transaction(root) as db:
            return w._present(db, root, w._read(db, d["project"]["id"]))

    def filled(d):
        rows = deepcopy(d["scoreEntries"])
        for row in rows:
            row.update(elements=dict.fromkeys(m.ELEMENT_KEYS, "L3"), targetElements=dict.fromkeys(m.ELEMENT_KEYS, "L4"),
                       evidenceSummary="仅限机构内部的证据", note="内部手记", status="scored")
        return rows

    def stats():
        with w.transaction(root) as db:
            return w.dashboard(db)

    assert not stats()["total"]
    choice = request("draft", project={"name": "待建项目", "templateType": "custom", "draftStep": 2})
    removed = request("delete", choice, confirmed=True)
    assert not removed.get("retained") and not stats()["total"]
    with w.transaction(root) as db:
        assert db.execute("SELECT COUNT(*) FROM records").fetchone()[0] == 1
    trial = request("trial", seed="demo-project-001")
    assert trial["project"]["temporaryTrial"] and stats()["total"] == 0
    request("delete", trial, confirmed=True)
    request("create", project=fields, source={}, ok=False)
    request("create", project={**fields, "plannedEndDate": "2000-01-01", "plannedStartDate": "2001-01-01"}, source=source, ok=False)
    draft = request("draft", project={"name": "草稿", "draftStep": 2}, source=source)
    assert read(draft)["project"]["draftStep"] == 2
    request("calculate", draft, ok=False)
    d = request("create", draft, project=fields, source=source, requestId="create-once")
    again = request("create", draft, project=fields, source=source, requestId="create-once")
    assert again["project"] == d["project"] and len(d["scoreEntries"]) == 185 and stats()["total"] == 1
    assert d["project"]["knowledgeSnapshotId"] == "synthetic-1"
    request("create", draft, project={**fields, "name": "不一致"}, source=source, requestId="create-once", ok=False)
    request("save", d, binding="foreign", scoreEntries=filled(d), ok=False)
    groups.append("U01/02/03/15/36/39")

    candidate = request("create", project=dict(fields, name="裁剪"), source=source, intent="adjust")
    t = deepcopy(candidate["template"])
    bad = deepcopy(t)
    bad["capabilities"][0]["rubricEntries"].pop()
    request("activate", candidate, template=bad, ok=False)
    cap = next(c for c in t["capabilities"] if c["code"] == "T-AS.AD")
    focus_ids = set(cap["focusIds"])
    t["capabilities"].remove(cap)
    t["focuses"] = [f for f in t["focuses"] if f["id"] not in focus_ids]
    for key in ("focusServiceMappings", "scoreItems"):
        t[key] = [row for row in t[key] if row["focusId"] not in focus_ids]
    clipped = request("activate", candidate, template=t)
    assert len(read(clipped)["scoreEntries"]) == 171 and len(t["focuses"]) == 88
    other = request("create", project=dict(fields, name="从项目复用"), source=clipped["source"])
    assert len(other["scoreEntries"]) == 171 and other["template"]["id"] != clipped["template"]["id"]
    assert not set(e["instanceId"] for e in other["scoreEntries"]).intersection(e["instanceId"] for e in clipped["scoreEntries"])
    assert all(not e["elements"] and not e["targetElements"] for e in other["scoreEntries"])
    swapped = request("replace", other, source=source, confirmed=True)
    assert len(swapped["scoreEntries"]) == 185 and swapped["project"]["binding"] != other["project"]["binding"]
    asset = request("workspace", project={"name": "行业试验"}, source=clipped["source"])
    active = request("activate", asset, template=asset["template"])
    direct = request("create", project=fields, source=active["source"])
    assert len(direct["scoreEntries"]) == 171
    old_count = stats()["total"]
    retired = request("retire", active, reason="模拟停用")
    request("create", project=fields, source=direct["source"], ok=False)
    restored = request("restore", retired, reason="再次校验")
    assert restored["source"]["versionId"] != active["source"]["versionId"]
    request("create", project=fields, source=active["source"], ok=False)
    waiting = request("workspace", project={"name": "副本待生效"}, source=restored["source"])
    request("delete", restored, confirmed=True)
    request("activate", waiting, template=waiting["template"], ok=False)
    assert read(waiting)["project"]["status"] == "template_configuring"
    request("create", project=fields, source=restored["source"], ok=False)
    assert stats()["total"] == old_count and len(read(direct)["scoreEntries"]) == 171
    deleted = request("delete", clipped, confirmed=True)
    retained = read({"project": {"id": deleted["retained"]}})
    assert retained["project"]["templateWorkspace"] and retained["project"]["retainedFrom"] == clipped["project"]["id"]
    request("delete", retained, confirmed=True)
    assert len(read(direct)["scoreEntries"]) == 171
    groups.append("U04/05/06/07/08/09/10/12/13/31")

    # Identical denominators do not prove that two scopes agree.
    prior = request("complete", request("save", direct, scoreEntries=filled(direct)))
    cycle = request("create", previousProjectId=prior["project"]["id"], previousRevision=prior["project"]["revision"],
                    project=fields, source=source)
    excluded = {i["id"] for i in cycle["template"]["scoreItems"] if i["capabilityId"] == cap["id"]}
    entries = filled(cycle)
    for entry in entries:
        if entry["scoreItemId"] in excluded:
            entry["isApplicable"] = False
    cycle = request("complete", request("save", cycle, scoreEntries=entries))
    assert sum(e["isApplicable"] for e in cycle["scoreEntries"]) == 171
    assert cycle["comparison"]["label"] == "部分可比" and cycle["comparison"]["difference"] is None
    assert any(not row["eligible"] and row["reason"] for row in cycle["comparison"]["rows"])
    changed_org = deepcopy(cycle)
    changed_org["project"]["organization"] = "另一家企业"
    assert w._comparison(changed_org, prior)["rows"] == []
    moved = deepcopy(cycle)
    moved["template"]["capabilities"][1]["importance"] = 77
    assert w._comparison(moved, cycle)["label"] == "同口径"
    moved["template"]["capabilities"][1]["weight"] = 123
    assert w._comparison(moved, cycle)["difference"] is None
    groups.append("U30/40")

    rows = deepcopy(d["scoreEntries"])
    rows[0]["elements"]["organization"] = "L2"
    rows[0]["note"] = "原备注"
    rows[0]["evidenceSummary"] = "原始证据"
    updated = request("save", d, scoreEntries=rows)
    assert read(updated)["scoreEntries"][0]["elements"] == {"organization": "L2"}
    request("replace", updated, confirmed=True, source=direct["source"], ok=False)
    request("candidate", updated, template=t, ok=False)
    request("save", d, scoreEntries=filled(d), ok=False)
    na = request("save", updated, scoreEntries=[{**e, "isApplicable": False} for e in rows])
    request("complete", na, ok=False)
    assert read(na)["scoreEntries"][0]["elements"] == {"organization": "L2"}
    d = request("save", na, scoreEntries=rows)
    groups.append("U11/15/16/17")

    package = request("score_export", d)["package"]
    request("score_import", swapped, exchange=package, ok=False)
    def file_changes(sheet):
        assert sheet["Z1"].value == "作用域" and sheet["Y3"].value == "原备注"
        for row in sheet.iter_rows(min_row=3, min_col=8, max_col=25):
            for cell in row:
                cell.value = None
        sheet["H3"] = "适用"
        for column in "IJKL":
            sheet[column + "3"] = "L3"
        for column in "QRST":
            sheet[column + "3"] = "L4"
        sheet["Y3"] = "原始证据"
        sheet["H4"] = "适用"
        sheet["I4"] = "L2"  # An actual incomplete score, beyond the default applicability cell.

    exchange = alter(package, file_changes)
    opts = {"exchange": exchange, "partial": True}
    preview = request("score_import", d, **opts)
    b = preview["batch"]
    assert (b["successCount"], b["changedCount"], b["skippedCount"], b["failureCount"], b["written"]) == (1, 1, 183, 1, 0)
    assert not b["sourceVerified"] and preview["noteChecks"][0]["note"] == "原备注"
    request("score_import", d, **opts, confirm=True, preview=preview["preview"], ok=False)
    assert read(d)["project"]["revision"] == d["project"]["revision"]
    commit = dict(opts, confirm=True, preview=preview["preview"], confirmSource=True, requestId="upload-1")
    applied = request("score_import", d, **commit)
    repeated = request("score_import", d, **commit)
    assert repeated["project"] == applied["project"] and applied["exchangeBatches"][-1]["written"] == 1
    assert applied["scoreEntries"][0]["note"] == "原备注" and applied["scoreEntries"][0]["evidenceSummary"] == "原始证据"
    same = request("score_import", applied, **opts)
    assert not same["batch"]["changedCount"]
    request("score_import", applied, **opts, confirm=True, preview=same["preview"], confirmSource=True)
    assert read(applied)["project"] == applied["project"] and len(read(applied)["scoreImportIssues"]) == 1
    request("score_import", applied, exchange={"workbookBase64": "bad"}, ok=False)
    d = request("discard_issues", applied)
    groups.append("U18/19/20/21/35")

    d = request("save", d, scoreEntries=filled(d))
    d = request("complete", d)
    assert d["project"]["readOnly"]
    request("save", d, scoreEntries=rows, ok=False)
    request("report", d, operation="formal", ok=False)
    draft_report = request("report", d, operation="draft")
    assert not draft_report["formal"] and "草稿" in draft_report["html"] and "草稿" in draft_report["markdown"]
    assert all("草稿" in name for name in draft_report["fileNames"].values())
    for field in m.REPORT_SECTIONS:
        for placeholder in ("  ", "待填写", "已录 [待填写：下一步计划与复评安排]"):
            incomplete = {k: "合成研判" for k in m.REPORT_SECTIONS}
            incomplete[field] = placeholder
            assert m.missing_report_sections(incomplete) == [field]
    first, second = [c["id"] for c in d["template"]["capabilities"][:2]]
    action = {"capabilityId": first, "owner": "负责人", "resources": "已有资源", "status": "暂缓", "dueDate": "2026-01-01"}
    d = request("save", d, improvementRoadmap=[action])
    uid = d["improvementRoadmap"][0]["actionId"]
    score_rev = d["project"]["scoreRevision"]
    d = request("save", d, improvementRoadmap=[{"capabilityId": second, "status": "已完成"}])
    retained_action = next(row for row in read(d)["improvementRoadmap"] if row["capabilityId"] == first)
    assert retained_action["actionId"] == uid and retained_action["status"] == "暂缓" and "dueDate" not in retained_action
    assert d["project"]["scoreRevision"] == score_rev
    request("save", d, improvementRoadmap=[{"capabilityId": "unknown"}], ok=False)
    assert read(d)["project"]["revision"] == d["project"]["revision"]
    groups.append("U28")
    d = request("save", d, reportNarrative={k: "合成文字 " + title for k, title in m.REPORT_SECTIONS.items()})
    formal = request("report", d, operation="preview")
    args = dict(operation="formal", preview=formal["preview"], requestId="formal-1")
    original = w._report_read
    with patch.object(w, "_report_read", side_effect=OSError("模拟文件已写、尚未登记")):
        request("report", d, **args, ok=False)
    assert read(d)["reportPending"][0]["edition"] == 1 and read(d)["project"]["status"] == "completed"
    assert request("report", d, operation="draft")["formal"] is False
    assert request("report", d, operation="preview")["preview"] == formal["preview"]
    # Rebegin on the same isolated directory: reconciliation finds the exact
    # three files and completes the receipt without a second generation request.
    with patch.object(m, "create_maturity_report_snapshot", side_effect=AssertionError("must not regenerate")):
        reopened = w.load(deepcopy(standard))["projectDetails"][d["project"]["id"]]
    assert not reopened["reportPending"] and reopened["report"]["edition"] == 1
    assert reopened["project"]["changeHistory"][-1]["action"] == "recover"
    reported = request("report", d, **args)
    assert reported["project"] == reopened["project"]
    assert reported["project"]["status"] == "reported" and reported["report"]["edition"] == 1
    assert request("report", d, **args)["project"] == reported["project"]
    path = root / reported["currentReport"]["artifactId"] / "report.json"
    matrix = result_matrix(path)
    assert matrix["ok"], [row["item"] for row in matrix["checks"] if not row["ok"]]
    assert all(v["ok"] for v in source_contract_checks())
    for body in (reported["report"]["markdown"], reported["report"]["html"]):
        assert "仅限机构内部的证据" not in body and "内部手记" not in body
    assert original(root, reported["currentReport"])["formal"]
    request("archive", d, confirmed=True, ok=False)
    next_cycle = request("create", previousProjectId=reported["project"]["id"], previousRevision=reported["project"]["revision"],
                         project=fields, source=source)
    assert not any(e["elements"] for e in next_cycle["scoreEntries"])
    request("delete", reported, confirmed=True, ok=False)
    next_cycle = request("save", next_cycle, scoreEntries=filled(next_cycle))
    next_cycle = request("complete", next_cycle)
    assert next_cycle["comparison"]["label"] == "同口径" and next_cycle["comparison"]["difference"] == 0
    # A stale pending receipt remains historical after the confirmed text changes.
    revised = request("save", next_cycle, reportNarrative=d["reportNarrative"])
    next_preview = request("report", revised, operation="preview")
    with patch.object(w, "_report_read", side_effect=OSError("模拟文件已写，登记中断")):
        request("report", revised, operation="formal", preview=next_preview["preview"], ok=False)
    updated_text = {k: title + " 修改" for k, title in d["reportNarrative"].items()}
    revised = request("save", revised, reportNarrative=updated_text)
    recovered = w.load(deepcopy(standard))["projectDetails"][revised["project"]["id"]]
    assert recovered["project"]["status"] == "completed" and not recovered.get("currentReport")
    assert recovered["reportNarrative"] == updated_text and len(recovered["reportHistory"]) == 1
    assert request("report", recovered, operation="preview")["edition"] == 2
    archived = request("archive", reported, confirmed=True)
    for action in ("unlock", "archive", "delete", "save", "report"):
        request(action, archived, confirmed=True, ok=False)
    assert read(archived)["project"]["status"] == "archived"
    path.with_suffix(".md").unlink()
    broken = read(archived)
    assert broken["reportDiagnostic"] and not broken["report"]
    request("history", broken, artifactId=reported["currentReport"]["artifactId"], ok=False)
    groups.append("U22/23/24/25/26/29/30/36/37/38/39/40")
    print(json.dumps({"result": "pass", "groups": groups, "reportChecks": len(matrix["checks"]),
                      "isolated": True, "realUserDatabase": False}, ensure_ascii=False))


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix=".maturity-test-", dir=ROOT) as isolated:
        with patch.dict(os.environ, {"SAPD_MATURITY_WORKSPACE_DIR": isolated}):
            run(Path(isolated))
