#!/usr/bin/env python3
"""U27: reconstruct synthetic, pre-binding projects in an empty isolated directory only."""
from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile
import uuid
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from sapd_wiki import maturity as m, maturity_workspace as w  # noqa: E402


def standard():
    return m.build_maturity_workspace(json.loads(
        (ROOT / "frontend/capability-browser/public/data/capability-workbench.json").read_text(encoding="utf-8")))


def fixture(root):
    if not root.is_absolute() or root.is_symlink() or (root.exists() and any(root.iterdir())):
        raise ValueError("合成样本只可写入全新的空绝对目录。")
    if os.environ.get("SAPD_MATURITY_WORKSPACE_DIR") != str(root):
        raise ValueError("请先显式选择同一测试目录。")
    w.workspace_root()
    template = standard()["template"]
    cap = next(c for c in template["capabilities"] if c["code"] == "T-AS.AD")
    template["capabilities"].remove(cap)
    for key in ("focuses", "focusServiceMappings", "scoreItems"):
        template[key] = [row for row in template[key] if row.get("focusId", row.get("id")) not in cap["focusIds"]]
    template.update(type="custom", status="validated", name="旧版行业评估", readOnly=True)
    check = m.validate_maturity_template(template)
    assert check["valid"], check["errors"]
    template.update(stats=check["stats"], snapshotId=check["snapshotId"])
    assert len(template["scoreItems"]) == 171
    scenarios = {"171": "原版完整", "weight": "权重变化", "rubric": "判据变化", "missing": "原快照缺失",
                 "incomplete": "原判据残缺", "locked": "锁定历史", "draft": "已录入的旧配置草稿"}
    with w.transaction(root) as db:
        for case, label in scenarios.items():
            t = deepcopy(template)
            t["id"] = "legacy-template-" + case
            if case == "draft":
                t["status"] = "draft"
            if case == "incomplete":
                t["scoreItems"][0].pop("assessmentRubricEntries")
            p = {"id": "legacy-" + case, "name": "旧版续评 · " + label, "organization": "合成企业 · " + label,
                 "industry": "合成行业", "companySize": "大型", "owner": "测试负责人",
                 "status": "template_configuring" if case == "draft" else "scoring", "templateId": t["id"],
                 "templateName": t["name"], "templateType": t["type"], "templateSnapshotId": t["snapshotId"],
                 "algorithmVersion": m.ALGORITHM_VERSION, "knowledgeSnapshotId": "synthetic-old-171",
                 "revision": 0, "metadataRevision": 1, "scoreRevision": 1}
            entries = [{"scoreItemId": i["id"], "instanceId": "legacy-" + case + "-" + str(n),
                        "isApplicable": True, "elements": {}, "targetElements": {}, "reviewElements": {},
                        "dimensionNotes": {}, "targetDimensionNotes": {}, "note": "", "naReason": "",
                        "targetConfirmed": False, "evidenceLevel": "E0", "evidenceSummary": "", "status": "not_scored"}
                       for n, i in enumerate(t["scoreItems"], 1)]
            d = {"project": p, "template": t, "scoreEntries": entries}
            w._store(db, d)
            # This reference is part of the pre-existing server record. No API
            # accepts a caller-supplied template or revision as proof of origin.
            p.update(legacyBaselineRevision=p["revision"], hasInput=True, scoreRevision=2)
            for entry in entries[:171 if case == "locked" else 90]:
                entry.update(elements=dict.fromkeys(m.ELEMENT_KEYS, "L3"), targetElements=dict.fromkeys(m.ELEMENT_KEYS, "L4"),
                             status="scored")
            entries[0].update(note="原备注", evidenceSummary="合成原证据", dimensionNotes={"tool": "原说明"})
            entries[90]["targetDimensionNotes"] = {"tool": "第 91 项未完成说明"}
            if case == "locked":
                p["status"] = "completed"
            elif case == "weight":
                t["scoreItems"][4]["weight"] = 1.2
            elif case == "rubric":
                t["scoreItems"][5]["assessmentRubricEntries"][0]["criteria"] += "（已更改）"
            elif case == "missing":
                # Simulate a lost predecessor; leave this project's current record intact.
                db.execute("DELETE FROM revisions WHERE id=? AND rev=1", (p["id"],))
            if case != "incomplete":
                w._calculate(d)
            w._store(db, d)
    return {"directory": str(root), "ids": ["legacy-" + key for key in scenarios],
            "nextItemId": template["scoreItems"][90]["id"], "revision": 2, "standard": 185, "total": 171, "completed": 90}


def verify(root, sample):
    def request(pid="legacy-171", *, action="resume", revision=2, ok=True, **payload):
        result = w.command({"action": action, "id": pid, "revision": revision, "requestId": uuid.uuid4().hex, **payload},
                           lambda: (_ for _ in ()).throw(AssertionError("never use today's dictionary for continuation")))
        assert result.get("ok") == ok, (pid, action, result.get("message"))
        return result

    def rows():
        with w.transaction(root) as db:
            return {table: db.execute("SELECT * FROM " + table + " ORDER BY rowid").fetchall()
                    for table in ("records", "objects", "revisions", "requests", "reports", "exports")}

    # Additional service-only cases use a standard version declared independently
    # in the project and template. Both absent or both unknown must still fail.
    base = standard()["template"]
    with w.transaction(root) as db:
        for case in ("no-knowledge", "unknown-knowledge", "conflicting-knowledge", "template-as-knowledge", "original-standard"):
            t = deepcopy(base)
            p = {"id": case, "name": "合成标准项目", "organization": "测试企业", "status": "scoring",
                 "algorithmVersion": m.ALGORITHM_VERSION, "templateId": t["id"], "templateType": t["type"],
                 "templateSnapshotId": t["snapshotId"], "knowledgeSnapshotId": "synthetic-original"}
            if case == "no-knowledge":
                del p["knowledgeSnapshotId"]
            elif case == "unknown-knowledge":
                p["knowledgeSnapshotId"] = "unknown"
            elif case == "template-as-knowledge":
                p["knowledgeSnapshotId"] = t["snapshotId"]
            else:
                t["knowledgeSnapshotId"] = "synthetic-other" if case == "conflicting-knowledge" else p["knowledgeSnapshotId"]
            scores = w._blank(t, {**p, "binding": "synthetic-old-instance"})
            sample_detail = {"project": p, "template": t, "scoreEntries": scores}
            w._store(db, sample_detail)
            p["legacyBaselineRevision"] = p["revision"]
            for index, item in enumerate(t["scoreItems"]):
                if item.get("allowedLevels") == ["L3", "L4", "L5"]:
                    scores[index]["elements"] = {"tool": "L2", "data": "L2"}
                    invalid_index = index
                    break
            w._store(db, sample_detail)
    before = rows()
    workspace = w.load(standard())["projectDetails"]
    old = workspace["legacy-171"]
    assert old["project"]["readOnly"] and old["project"]["resumePending"]
    for pid in ("legacy-weight", "legacy-rubric", "legacy-incomplete", "legacy-missing", "legacy-locked"):
        rejected = request(pid, ok=False)
        assert rejected["message"]
        request(pid, confirmed=True, preview="fake", ok=False)
    for pid in ("no-knowledge", "unknown-knowledge", "conflicting-knowledge", "template-as-knowledge"):
        assert "知识" in request(pid, ok=False)["message"]
        request(pid, confirmed=True, preview="forged", ok=False)
    request("legacy-locked", action="delete", confirmed=True, ok=False)
    for action in ("save", "complete", "candidate", "replace", "score_import", "delete", "activate", "calculate"):
        request(action=action, ok=False)
    request(confirmed=True, preview="fake", template=standard()["template"], ok=False)
    preview = request()
    assert (preview["completed"], preview["total"], preview["differences"], preview["written"]) == (90, 171, 0, 0)
    assert preview["nextItem"]["ordinal"] == 91 and preview["nextItem"]["scoreItemId"] == sample["nextItemId"]
    assert rows() == before  # opening, preview, cancellation and negative cases are read-only
    opts = dict(confirmed=True, preview=preview["preview"], requestId="resume-once")
    with patch.object(w, "_store", side_effect=OSError("模拟存储不可写")):
        request(ok=False, **opts)
    assert rows() == before
    saved = request(**opts)["detail"]
    assert request(**opts)["detail"]["project"] == saved["project"]
    request(confirmed=True, preview=preview["preview"], ok=False)
    assert saved["project"]["id"] == old["project"]["id"] and saved["project"]["revision"] == 3
    assert saved["scoreEntries"] == old["scoreEntries"] and saved["template"] == old["template"]
    assert saved["project"]["scoreRevision"] == 2 and saved["project"]["bindingEffectiveRevision"] == 3
    assert saved["scoringLocation"]["scoreItemId"] == sample["nextItemId"]
    with w.transaction(root) as db:
        previous = w._read(db, "legacy-171", 2)
        assert not previous["project"].get("binding") and previous["scoreEntries"] == old["scoreEntries"]
    restored = w.load(standard())["projectDetails"]["legacy-171"]
    assert restored["scoringLocation"]["ordinal"] == 91 and restored["scoreEntries"] == old["scoreEntries"]
    context = dict(binding=restored["project"]["binding"], revision=3)
    request(action="complete", ok=False, **context)
    entries = deepcopy(restored["scoreEntries"])
    entries[90]["elements"]["organization"] = "L3"
    updated = request(action="save", scoreEntries=entries, **context)["detail"]
    assert updated["scoreEntries"][:90] == old["scoreEntries"][:90]
    assert updated["scoreEntries"][90]["targetDimensionNotes"] == {"tool": "第 91 项未完成说明"}
    draft = request("legacy-draft")
    assert request("legacy-draft", confirmed=True, preview=draft["preview"])["detail"]["project"]["status"] == "scoring"
    standard_preview = request("original-standard")
    resumed = request("original-standard", confirmed=True, preview=standard_preview["preview"])["detail"]
    assert resumed["result"]["summary"]["invalidRangeCount"] == 1
    assert resumed["scoreEntries"][invalid_index]["elements"] == {"tool": "L2", "data": "L2"}
    auth = dict(binding=resumed["project"]["binding"], revision=3)
    request("original-standard", action="complete", ok=False, **auth)
    changes = deepcopy(resumed["scoreEntries"])
    changes[invalid_index]["elements"]["tool"] = "L1"
    request("original-standard", action="save", scoreEntries=changes, ok=False, **auth)
    changes[invalid_index]["elements"]["tool"] = "L3"
    fixed = request("original-standard", action="save", scoreEntries=changes, **auth)["detail"]
    assert fixed["scoreEntries"][invalid_index]["elements"] == {"tool": "L3", "data": "L2"}
    print(json.dumps({"result": "pass", "original": "90/171", "next": 91, "currentStandard": 185,
                      "negativeCases": 9, "writeFailureRollback": True, "historyUnchanged": True,
                      "invalidScorePreserved": True, "standardAndCustom": True}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--fixture-dir", type=Path, help="Create synthetic records in a new empty directory and exit.")
    target = parser.parse_args().fixture_dir
    if target is not None:
        with patch.dict(os.environ, {"SAPD_MATURITY_WORKSPACE_DIR": str(target)}):
            print(json.dumps(fixture(target), ensure_ascii=False))
    else:
        with tempfile.TemporaryDirectory(prefix=".maturity-legacy-", dir=ROOT) as isolated:
            with patch.dict(os.environ, {"SAPD_MATURITY_WORKSPACE_DIR": isolated}):
                verify(Path(isolated), fixture(Path(isolated)))
