"""Independent maturity workspaces with explicit test and migration boundaries."""
from __future__ import annotations

import json
import os
import re
import sqlite3
import tempfile
import uuid
import zlib
from contextlib import contextmanager
from copy import deepcopy
from datetime import UTC, date, datetime
from pathlib import Path

from . import maturity as m

LOCKED = {"completed", "reported", "archived"}
ACTIVE = {"scoring", "score_review"}
INFO_FIELDS = ("name", "organization", "industry", "companySize", "owner", "customerCharacteristics",
               "constraints", "plannedStartDate", "plannedEndDate", "assessors", "note")
LABELS = {**m.PROJECT_STATUS_LABELS, "template_ready": "模板已保存", "template_configuring": "配置模板",
          "draft": "建项草稿", "score_review": "评分检查", "archived": "已归档"}
SEEDS = {"demo-project-001", "demo-project-002"}
DATABASE = "maturity-test-v1.sqlite3"
CANDIDATE_ENV = "SAPD_MATURITY_CANDIDATE_DIR"


_store_selection: tuple[Path, str] | None = None


def _test_selection():
    return any(os.environ.get(key, "").strip() for key in ("SAPD_MATURITY_WORKSPACE_DIR", CANDIDATE_ENV))


def prepare_default_store(directory: Path) -> Path:
    """Prepare only the host-selected product location, never an import source."""
    from . import maturity_store
    require(not _test_selection(), "本地持久库与两个测试工作区开关不能同时启用。")
    try:
        maturity_store.prepare_default(directory)
    except maturity_store.STORE_ERRORS as error:
        raise ValueError(maturity_store.user_message(error)) from None
    return directory


def validate_store(directory):
    from . import maturity_store
    require(not _test_selection(), "本地持久库与两个测试工作区开关不能同时启用。")
    root = Path(directory)
    try:
        result = maturity_store.verify(root)
    except maturity_store.STORE_ERRORS as error:
        raise ValueError(maturity_store.user_message(error)) from None
    return root, result["workspaceId"]


def configure_store(directory=None):
    """Mount a verified store selected by the host. None preserves compatibility mode."""
    global _store_selection
    _store_selection = None
    if directory is not None:
        _store_selection = validate_store(directory)


def persistent():
    return _store_selection is not None


def enabled() -> bool:
    return persistent() or _test_selection()


def protected_upgrade_path(root, *, allow_restored=False):
    for part in (root, *root.parents):
        if (part / "store.lock").is_file():
            return True
        if part.name.startswith(".maturity-v2-"):
            return True
        if part.name in {"backup", "candidate", "restored"} or part.name.startswith(".partial-"):
            if any(part.parent.glob(".maturity-v2-*")):
                return not (allow_restored and part == root and part.name == "restored"
                            and (root / DATABASE).is_file())
    return False


def workspace_root() -> Path:
    if _store_selection:
        require(not _test_selection(), "本地存储与测试工作区冲突。")
        return _store_selection[0] / "live"
    configured = os.environ.get("SAPD_MATURITY_WORKSPACE_DIR", "").strip()
    candidate = os.environ.get(CANDIDATE_ENV, "").strip()
    if candidate:
        from .maturity_upgrade import candidate_root
        require(not configured, "请只选择一个成熟度工作区，不能混用原版和升级候选。")
        return candidate_root(Path(candidate))
    if not configured:
        raise ValueError("尚未启用成熟度隔离工作区。")
    root = Path(configured)
    if not root.is_absolute() or root.is_symlink() or (root / DATABASE).is_symlink():
        raise ValueError("成熟度隔离工作区需要独立的绝对目录，不允许使用符号链接。")
    root = root.resolve()
    # Never let the legacy switch initialize a partial run or mutate a sealed backup.
    require(not protected_upgrade_path(root, allow_restored=True), "升级副本只能从已回退的工作区打开。")
    root.mkdir(parents=True, exist_ok=True, mode=0o700)
    if not (root / DATABASE).exists() and any(root.iterdir()):
        raise ValueError("请指定空的隔离目录或已有的成熟度测试工作区。")
    return root


def pack(value):
    return zlib.compress(json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode(), 2)


def unpack(raw):
    return json.loads(zlib.decompress(raw))


def digest(value):
    return m._stable_hash(value, 64)


def now():
    return datetime.now(UTC).isoformat(timespec="microseconds")


def new_id(prefix):
    return prefix + "-" + uuid.uuid4().hex


def require(ok, message):
    if not ok:
        raise ValueError(message)


WORKSPACE_SCHEMA = """
    CREATE TABLE IF NOT EXISTS objects(hash TEXT PRIMARY KEY, body BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY, rev INTEGER, body BLOB NOT NULL, summary TEXT);
    CREATE TABLE IF NOT EXISTS revisions(id TEXT, rev INTEGER, body BLOB NOT NULL, PRIMARY KEY(id,rev));
    CREATE TABLE IF NOT EXISTS requests(key TEXT PRIMARY KEY, fingerprint TEXT, receipt BLOB);
    CREATE TABLE IF NOT EXISTS reports(id TEXT, edition INTEGER, fingerprint TEXT, job BLOB,
      PRIMARY KEY(id,edition));
    CREATE TABLE IF NOT EXISTS exports(hash TEXT, id TEXT, binding TEXT, PRIMARY KEY(hash,id,binding));
    CREATE TABLE IF NOT EXISTS retired(id TEXT PRIMARY KEY, reason TEXT);
"""


@contextmanager
def transaction(root):
    if _store_selection:
        from . import maturity_store
        require(root == workspace_root(), "所选成熟度库已变化。")
        try:
            with maturity_store.transaction(*_store_selection) as db:
                yield db
        except (OSError, sqlite3.Error) as error:
            raise ValueError(maturity_store.user_message(error)) from None
        return
    candidate = os.environ.get(CANDIDATE_ENV, "").strip()
    if candidate:
        from .maturity_upgrade import candidate_transaction
        require(not os.environ.get("SAPD_MATURITY_WORKSPACE_DIR", "").strip(), "工作区开关冲突。")
        with candidate_transaction(Path(candidate), root) as db:
            yield db
        return
    require(not protected_upgrade_path(root.resolve(), allow_restored=True), "禁止直接打开升级备份或未完成的副本。")
    db = sqlite3.connect(root / DATABASE, timeout=20)
    try:
        db.executescript(WORKSPACE_SCHEMA)
        db.execute("BEGIN IMMEDIATE")
        yield db
        db.commit()
    finally:
        db.close()


def overview(detail):
    p = detail["project"]
    result = detail.get("result") or {}
    unavailable = p.get("snapshotMissing") or detail.get("resultStale") or p.get("resultStale")
    summary = {} if unavailable else result.get("summary") or {}
    count = summary.get("scoreItemCount", len(detail.get("scoreEntries", [])))
    applicable = summary.get("applicableItemCount", count)
    ready = bool(result.get("ok") is True and summary.get("statisticsReady") and p["status"] in LOCKED)
    return {**{k: p.get(k, "") for k in ("id", "name", "organization", "owner", "status", "statusLabel", "updatedAt",
                                           "templateWorkspace", "temporaryTrial", "previousProjectId", "deleted")},
            "customerName": p.get("organization", ""), "completionRate": summary.get("completionRate", 0),
            "progress": {"completed": max(0, applicable - summary.get("notScoredCount", applicable)),
                         "applicable": applicable, "total": count},
            "resultReady": ready, "currentLevel": summary.get("currentLevel") if ready else "",
            "currentIndex": summary.get("currentIndex") if ready else None, "route": "/workbench/maturity/" + p["id"]}


def dashboard(db):
    rows = [json.loads(row[0]) for row in db.execute("SELECT summary FROM records ORDER BY id")]
    if db.execute("PRAGMA user_version").fetchone()[0] == 2:
        held = {pid for pid, in db.execute("SELECT id FROM records JOIN migration_holds USING (id, rev)")}
        for row in rows:
            if row["id"] in held:
                row.update(resultReady=False, currentLevel="", currentIndex=None)
    rows = [r for r in rows if not (r["templateWorkspace"] or r["temporaryTrial"] or r["deleted"] or r["id"] in SEEDS)]
    rows.sort(key=lambda row: row["updatedAt"], reverse=True)
    active = [r for r in rows if r["status"] in ACTIVE | {"draft", "template_configuring"}]
    history = sum(r["status"] in LOCKED for r in rows)
    return {"dataState": "ready", "total": len(rows), "inProgress": len(active), "history": history,
            "unknown": len(rows) - len(active) - history, "resultReadyCount": sum(r["resultReady"] for r in rows),
            "recentProjects": rows[:3], "recentInProgress": active[:3]}


def info(raw, *, allow_partial=False):
    out = {k: m._text(raw.get(k)) for k in INFO_FIELDS}
    assessors = raw.get("assessors")
    out["assessors"] = assessors if isinstance(assessors, list) else [s.strip() for s in re.split("[、,，]", out["assessors"]) if s.strip()]
    if not allow_partial:
        require(all(out[k] for k in INFO_FIELDS[:5]), "请填写项目、客户、行业、企业规模和负责人。")
    start, end = out["plannedStartDate"], out["plannedEndDate"]
    if start and end:
        require(date.fromisoformat(start) <= date.fromisoformat(end), "计划结束日期不能早于开始日期。")
    out["customerContextSnapshot"] = {k: out[k] for k in ("organization", "industry", "companySize", "customerCharacteristics", "constraints")}
    return out


def template_body(template):
    # Store each dictionary / criterion set once, separate from presentation and ownership.
    return {k: value for k, value in template.items() if k in (
        "categories", "capabilities", "focuses", "services", "scoreItems", "scopes", "focusServiceMappings",
        "criticalRules", "elementWeights", "rubricVersion", "stats")}


def _store(db, d, action="retain"):
    p = d["project"]
    labels = {"create": "项目创建", "draft": "保存建项草稿", "trial": "开始试用", "activate": "模板生效",
              "replace": "更换空白项目模板", "candidate": "保存候选模板", "score_import": "确认导入评分文件",
              "discard_issues": "放弃文件错误行", "unlock": "解锁评分", "complete": "完成评估",
              "resume": "核对原版本并续评", "archive": "归档项目", "report": "生成正式报告", "recover": "找回已确认的正式报告", "metadata": "更正项目信息",
              "retire": "停用模板", "restore": "恢复新修订", "workspace": "创建模板", "template_import": "导入结构候选"}
    if action in labels:
        p.setdefault("changeHistory", []).append({"action": action, "label": labels[action], "changedAt": now(),
            "description": p.get("name", "") + " · " + (p.get("templateName") or "未选模板"),
            "revision": p.get("revision", 0) + 1})
    p.update(revision=p.get("revision", 0) + 1, updatedAt=now(), statusLabel=LABELS.get(p["status"], p["status"]),
             readOnly=p["status"] in LOCKED or p["status"] == "template_ready")
    saved = {k: value for k, value in d.items() if k not in {"report", "comparison", "reportHistory", "reportPending", "reportDiagnostic", "available"}}
    if d.get("template"):
        t = d["template"]
        body = template_body(t)
        key = digest(body)
        db.execute("INSERT OR IGNORE INTO objects VALUES(?,?)", (key, pack(body)))
        saved["template"] = {k: value for k, value in t.items() if k not in body}
        saved["contentKey"] = key
    if d.get("result"):
        # Rubric text lives with the immutable binding; avoid copying it into every revision.
        saved["result"] = {**d["result"], "scoreItemResults": [
            {k: v for k, v in item.items() if k != "assessmentRubricEntries"}
            for item in d["result"].get("scoreItemResults", [])]}
    blob = pack(saved)
    db.execute("INSERT INTO revisions VALUES(?,?,?)", (p["id"], p["revision"], blob))
    db.execute("INSERT OR REPLACE INTO records VALUES(?,?,?,?)",
               (p["id"], p["revision"], blob, json.dumps(overview(d), ensure_ascii=False)))


def _read(db, pid, rev=None):
    row = db.execute("SELECT body FROM records WHERE id=?", (pid,)).fetchone() if rev is None else (
        db.execute("SELECT body FROM revisions WHERE id=? AND rev=?", (pid, rev)).fetchone())
    require(row, "原项目或所选来源已失效，请重新选择。")
    d = unpack(row[0])
    if d.get("contentKey"):
        data = db.execute("SELECT body FROM objects WHERE hash=?", (d["contentKey"],)).fetchone()
        if not data or digest(unpack(data[0])) != d["contentKey"]:
            d["project"].update(readOnly=True, snapshotMissing=True)
        else:
            d["template"].update(unpack(data[0]))
    if db.execute("PRAGMA user_version").fetchone()[0] == 2:
        hold = db.execute("SELECT reason FROM migration_holds WHERE id=? AND rev=?",
                          (pid, d["project"]["revision"])).fetchone()
        if hold:
            d["project"].update(readOnly=True, snapshotMissing=True, migrationDiagnostic=hold[0])
    return d


class RevisionConflict(ValueError):
    def __init__(self, project):
        self.project_id = project["id"]
        self.revision = project["revision"]
        self.deleted = bool(project.get("deleted"))
        reason = "原项目已删除" if self.deleted else "项目已在另一处修改"
        super().__init__(reason + "，当前输入已保留。请先核对本页内容，再载入最新记录。")


def _check(d, args):
    p = d["project"]
    if p.get("deleted") or type(args.get("revision")) is not int or args["revision"] != p["revision"]:
        raise RevisionConflict(p)
    require(not p.get("browserArchive"), "浏览器旧记录仅可查看原件。")
    require(not p.get("snapshotMissing"), "原评估依据缺失，请找回原快照。当前记录只读。")
    if p.get("binding"):
        require(args.get("binding") == p["binding"], "评估版本与本项目不匹配，请重新载入。")
    require(p["id"] not in SEEDS, "固定示例只读，请先创建临时试用副本。")


def _available(db, p):
    return all(not db.execute("SELECT 1 FROM retired WHERE id=?", (version,)).fetchone()
               for version in p.get("sourceChain", []) + [p.get("versionId")] if version)


def _blank(template, project):
    return [{"scoreItemId": i["id"], "instanceId": digest([project["id"], project["binding"], i["id"]])[:28],
             "isApplicable": True, "elements": {}, "reviewElements": {}, "dimensionNotes": {},
             "targetElements": {}, "targetDimensionNotes": {}, "targetConfirmed": False,
             "note": "", "naReason": "", "evidenceSummary": "", "evidenceLevel": "E0", "status": "not_scored"}
            for i in template["scoreItems"]]


def _has_assessment_input(d):
    # A restored revision can predate the sticky hasInput flag. Inspect the
    # actual entries before any structural replacement, even without scores.
    if d["project"].get("hasInput"):
        return True
    for row in d.get("scoreEntries", []):
        if (row.get("isApplicable") is False or row.get("evidenceLevel") not in (None, "", "E0")
                or any(row.get(field) for field in ("lastUpdateScope", "note", "naReason", "targetLevel", "targetReason",
                                                     "evidenceSummary", "evidenceReference", "evidenceRef", "evidenceNotes"))
                or any(any((row.get(field) or {}).values()) for field in
                       ("elements", "reviewElements", "dimensionNotes", "targetElements", "targetDimensionNotes"))):
            return True
    return False


def _calculate(d):
    result = m.calculate_maturity_assessment({**d, "strict": True})
    require(result.get("ok"), ((result.get("validation") or {}).get("errors") or [{}])[0].get("message", "评估依据无效。"))
    d["result"] = result
    return result


def _unbound_assessment(d):
    p = d["project"]
    return not (p.get("binding") or p.get("templateWorkspace") or p.get("temporaryTrial") or p["id"] in SEEDS) and (
        p["status"] in ACTIVE or (p["status"] == "template_configuring" and (p.get("hasInput") or bool(d.get("scoreEntries")))))


def _original_basis(db, d):
    """Use an independently saved project revision. Never infer identity from a current release."""
    p, template = d["project"], d["template"]
    origin = p.get("legacyBaselineRevision")
    require(type(origin) is int and 0 < origin < p["revision"], "缺少原评估时留存的版本记录，请先找回原快照。")
    original = _read(db, p["id"], origin)
    op, old = original["project"], original["template"]
    require(not op.get("snapshotMissing") and not op.get("deleted") and op.get("revision") == origin
            and op.get("id") == p["id"] and _unbound_assessment(original), "原项目或原评估快照缺失，请找回原件。")
    for key, field in (("templateId", "id"), ("templateType", "type"), ("templateSnapshotId", "snapshotId")):
        require(p.get(key) and p[key] == op.get(key) == old.get(field) == template.get(field),
                "项目、原模板与快照身份不一致，不能续评。")
    require(op.get("algorithmVersion") == p.get("algorithmVersion") == m.ALGORITHM_VERSION,
            "原评分算法缺失或版本不同，不能使用当前算法续评。")
    version = p.get("knowledgeSnapshotId")
    require(isinstance(version, str) and version.strip().casefold() not in {"", "unknown", "未知", "none", "null"}
            and version == op.get("knowledgeSnapshotId") and version not in (template["id"], template["snapshotId"])
            and not version.startswith("maturity-template-"), "原知识快照缺失、未知或版本不一致，不能续评。")
    for container in (p, op, old, template):
        declared = [container[k] for k in ("knowledgeSnapshotId", "knowledgeVersion", "knowledge_version") if k in container]
        require(all(value == version for value in declared), "模板与原项目保存的知识版本不一致。")
    require(_available(db, p), "原来源已停用，不能补发新的评估绑定。")
    # Compare complete arrays and fields, including order and assessment rules.
    # Neither an old summary nor equal row counts may substitute for this check.
    for field, label in (("categories", "分类路径与权重"), ("capabilities", "能力范围、权重或判据"),
                         ("focuses", "关注点路径与权重"), ("services", "服务"), ("scopes", "作用域"),
                         ("focusServiceMappings", "映射、粒度或作用域"), ("scoreItems", "评估点、权重或判据"),
                         ("elementWeights", "维度权重"), ("criticalRules", "关键项限制")):
        if old.get(field) != template.get(field):
            prior, current = old.get(field), template.get(field)
            where = ""
            if isinstance(prior, list) and isinstance(current, list):
                n = next((i for i, (a, b) in enumerate(zip(prior, current)) if a != b), min(len(prior), len(current)))
                where = f"第 {n + 1} 项"
            raise ValueError(f"{label}{where}与原快照不同。原记录只读。")
    require(digest(old) == digest(template), "原版本内容与项目保存的模板存在差异。")
    require(isinstance(template.get("criticalRules"), list)
            and set(template.get("elementWeights") or {}) == set(m.ELEMENT_KEYS)
            and all("weight" in row for key in ("categories", "capabilities", "focuses", "scoreItems", "focusServiceMappings")
                    for row in template[key]), "原权重或关键项限制缺失，无法证明计算口径一致。")
    validation = m.validate_maturity_template(template)
    require(validation.get("valid"), ((validation.get("errors") or [{}])[0]).get("message", "原模板校验未通过。"))
    items = template["scoreItems"]
    ids = {item["id"] for item in items}
    entries = d.get("scoreEntries") or []
    require(len(ids) == len(items) == len(entries) and ids == {row.get("scoreItemId") for row in entries},
            "评估点及原录入记录有重复、缺项或新增，请找回完整记录。")
    prior_ids = {row["scoreItemId"]: row.get("instanceId") for row in original["scoreEntries"]}
    require(len(prior_ids) == len(items) == len(original["scoreEntries"]) and set(prior_ids) == ids
            and all(row.get("instanceId") == prior_ids[row["scoreItemId"]] for row in entries),
            "旧评分实例与原项目关联不一致。")
    caps = {cap["id"]: cap for cap in template["capabilities"]}
    for index, item in enumerate(items, 1):
        cap = caps[item["capabilityId"]]
        dedicated = item.get("rubricSourceType") == "CAPABILITY_V1_6"
        levels = item.get("allowedLevels") or []
        rubric = item.get("assessmentRubricEntries") or ([] if dedicated else item.get("rubricEntries"))
        expected = {(dim, level) for dim in m.ELEMENT_KEYS for level in levels}
        cells = {(r.get("dimensionCode"), r.get("level")): m._text(r.get("criteria")) for r in rubric or []}
        require(item.get("rubricSourceType") and item.get("rubricSourceVersion") and levels
                and tuple(levels) == m._allowed_levels_for_template_item(template, item)
                and set(cells) == expected and len(cells) == len(rubric) and all(cells.values())
                and all(r.get("sourceVersion") == item["rubricSourceVersion"] for r in rubric),
                f"第 {index} 个评估点缺少原判据、等级或版本，请找回原始依据。")
        if dedicated:
            linked = {(r.get("dimensionCode"), r.get("level")): m._text(r.get("criteria")) for r in cap.get("rubricEntries") or []}
            require(cap.get("allowedLevels") == levels and cap.get("rubricSourceVersion") == item["rubricSourceVersion"]
                    and linked == cells and len(linked) == len(cap["rubricEntries"]),
                    f"第 {index} 个评估点与原能力判据不一致。")
    return origin, validation


def _resume(db, d, args):
    p, t = d["project"], d["template"]
    require(_unbound_assessment(d) and not args.get("binding"), "仅未绑定的原在评项目可核对续评。")
    origin, validation = _original_basis(db, d)
    result = _calculate(d)
    calculated = {i["id"]: i for i in result["scoreItemResults"]}
    capabilities = {c["id"]: c for c in t["capabilities"]}
    focuses = {f["id"]: f for f in t["focuses"]}
    rows, location = [], None
    for n, item in enumerate(t["scoreItems"], 1):
        r = calculated[item["id"]]
        row = {"ordinal": n, "id": item["id"], "applicable": r["isApplicable"], "complete": r["isComplete"],
               "path": " / ".join(filter(None, (capabilities[item["capabilityId"]]["code"], focuses[item["focusId"]]["name"], r["serviceName"], r["scopeCode"]))),
               "criterion": item["rubricSourceVersion"], "weight": item["weight"]}
        rows.append(row)
        if location is None and r["isApplicable"] and not r["isComplete"]:
            location = {"capabilityId": item["capabilityId"], "focusId": item["focusId"], "scoreItemId": item["id"],
                        "scopeCode": item.get("scopeCode", ""), "viewLevel": "FOCUS", "viewId": item["focusId"], "ordinal": n}
    preview = digest([p["id"], p["revision"], origin, p["algorithmVersion"], t, d["scoreEntries"]])
    if args.get("confirmed") is not True:
        return {"ok": True, "preview": preview, "originalRevision": origin, "differences": 0, "rows": rows,
                "completed": sum(r["applicable"] and r["complete"] for r in rows), "total": len(rows),
                "nextItem": location, "written": 0}
    require(preview == args.get("preview"), "请先核对当前项目原版本及录入明细，确认后再续评。")
    # Only the new project revision receives authority to score. The earlier
    # revision, exact template, point values, evidence and local drafts stay intact.
    binding = new_id("binding")
    p.update(binding=binding, versionId=p.get("versionId") or new_id("version"), hasInput=True,
             status="scoring" if p["status"] == "template_configuring" else p["status"],
             semantics=digest(m._template_semantics(t)), scoreRevision=p.get("scoreRevision", 1),
             metadataRevision=p.get("metadataRevision", 1), resumedFrom=p["revision"],
             bindingEffectiveAt=now(), bindingEffectiveRevision=p["revision"] + 1)
    assigned = False
    for entry in d["scoreEntries"]:
        if not entry.get("instanceId"):
            entry["instanceId"] = digest([p["id"], binding, entry["scoreItemId"]])[:28]
            assigned = True
    if assigned:
        _calculate(d)
    d["validation"] = validation
    d["scoringLocation"] = {**location, "binding": binding} if location else None
    return None


def _validate_source(db, source, base, *, adjust=False):
    pid = source.get("projectId")
    if pid:
        d = _read(db, pid)
        p, t = d["project"], d["template"]
        require(not (_unbound_assessment(d) or p.get("deleted") or p.get("snapshotMissing") or p.get("browserArchive") or p.get("temporaryTrial")) and _available(db, p),
                "所选来源已删除、停用或待找回，请重新选择。")
        require((t["status"] == "validated" and p.get("versionId")) or
                (adjust and p.get("templateWorkspace") and t["status"] == "draft"), "来源尚未校验，不能直接评估。")
    else:
        t, p = base, {}
    require(t.get("id") == source.get("id") and source.get("snapshotId") == t.get("snapshotId")
            and source.get("versionId") == p.get("versionId") and source.get("contentHash") == digest(t),
            "来源版本或内容已变化，请重新核对所选模板。")
    return t, p


def reference(t, p):
    return {"id": t["id"], "snapshotId": t["snapshotId"], "contentHash": digest(t),
            "projectId": p.get("id"), "versionId": p.get("versionId")}


def _activate(d, base):
    p, t = d["project"], d["template"]
    require(not p.get("hasInput") and not d.get("scoreEntries"), "已有业务输入，不能替换原评估。请另建项目。")
    require(not t.get("looseNodes"), "请先处理未挂接节点。")
    if persistent():
        knowledge = p.get("knowledgeSnapshotId")
        require(isinstance(knowledge, str) and knowledge.strip().casefold() not in {"", "unknown", "未知", "none", "null"}
                and knowledge not in (t.get("id"), t.get("snapshotId"))
                and all(t[field] == knowledge for field in ("knowledgeSnapshotId", "knowledgeVersion", "knowledge_version")
                        if field in t), "所选版本和模板的知识快照不符，请核对原件。")
    _resolve_criteria(t, base)
    validation = m.validate_maturity_template(t)
    if not validation["valid"]:
        return {"ok": False, "validation": validation, "message": validation["errors"][0]["message"]}
    if t["type"] == "custom":
        t.update(status="validated", publishedAt=now(), snapshotId=validation["snapshotId"], readOnly=True,
                 structureMutable=False, weightMutable=False)
        t["stats"] = {**t.get("stats", {}), **validation["stats"]}
    semantics = digest(m._template_semantics(t))
    if p.get("sourceSemantics") and p["sourceSemantics"] != semantics:
        p["sourceChain"] = []
    p.update(templateSnapshotId=t["snapshotId"], templateId=t["id"], templateName=t["name"],
             templateType=t["type"], versionId=new_id("version"), semantics=semantics)
    d["validation"] = validation
    if p.get("templateWorkspace"):
        p.update(status="template_ready", name=t["name"])
    else:
        p.update(status="scoring", binding=new_id("binding"), scoreRevision=1, metadataRevision=1)
        d["scoreEntries"] = _blank(t, p)
        _calculate(d)
        first = next((item for item in t["scoreItems"] if item.get("id")), None)
        if first:
            d["scoringLocation"] = {"capabilityId": first["capabilityId"], "focusId": first["focusId"],
                                    "scoreItemId": first["id"], "scopeCode": first.get("scopeCode"),
                                    "viewLevel": "FOCUS", "viewId": first["focusId"]}
    return None


def _resolve_criteria(template, base):
    """A new relation gets generic text even when its destination is a known capability."""
    if template.get("type") == "base":
        require(template == base, "标准模板不可覆盖。")
        return
    known = {c["id"]: c for c in base["capabilities"]}
    original = {i["id"]: i for i in base["scoreItems"]}
    caps = {c["id"]: c for c in template["capabilities"]}
    focuses = {c["id"]: c for c in template["focuses"]}
    old_focuses = {c["id"]: c for c in base["focuses"]}
    for cap in caps.values():
        source = known.get(cap["id"])
        if source:
            require(cap.get("rubricEntries") == source.get("rubricEntries")
                    and cap.get("allowedLevels") == source.get("allowedLevels")
                    and cap.get("rubricSourceVersion") == source.get("rubricSourceVersion"),
                    f"{cap['name']} 的专用判据、等级或版本不完整，请核对原版。")
        else:
            cap.update(allowedLevels=list(m.LEVEL_INDEX), minimumLevel="L1", maximumLevel="L5",
                       rubricSourceType="CUSTOM_GENERIC_FALLBACK", rubricEntries=[])
    for item in template["scoreItems"]:
        cap = caps.get(item.get("capabilityId"), {})
        src = original.get(item["id"])
        focus_id = item.get("focusId")
        if (src and all(src.get(k) == item.get(k) for k in ("focusId", "capabilityId", "itemType", "scopeCode", "serviceId"))
                and cap.get("description") == known.get(cap.get("id"), {}).get("description")
                and focuses.get(focus_id, {}).get("description") == old_focuses.get(focus_id, {}).get("description")):
            require(all(item.get(key) == src.get(key) for key in
                        ("rubricSourceType", "rubricSourceVersion", "assessmentRubricEntries", "allowedLevels")),
                    "原评估点判据来源、正文或等级不一致。")
            continue
        levels = cap.get("allowedLevels") or list(m.LEVEL_INDEX)
        rubric = [r for r in m._custom_generic_rubric_entries_for_item(item["id"]) if r["level"] in levels]
        require(bool(levels) and len(rubric) == 4 * len(levels), "通用判据不完整，请检查评估点。")
        if item.get("rubricSourceType") == "CUSTOM_GENERIC_FALLBACK" and item.get("rangeSource") == "GENERIC_INTERSECTION":
            require(item.get("rubricEntries") == rubric and item.get("assessmentRubricEntries") == rubric
                    and item.get("rubricSourceVersion") == m.CUSTOM_GENERIC_RUBRIC_VERSION, "通用判据丢失或版本有变，请检查原模板。")
        item.update(minimumLevel=levels[0], maximumLevel=levels[-1], allowedLevels=levels,
                    rubricSourceType="CUSTOM_GENERIC_FALLBACK", rubricSourceVersion=m.CUSTOM_GENERIC_RUBRIC_VERSION,
                    rangeSource="GENERIC_INTERSECTION", rubricEntries=rubric, assessmentRubricEntries=rubric)


def _create(db, args, base, seeds):
    kind = args["action"]
    project_id = args.get("id") or new_id("project")
    require(bool(re.fullmatch(r"[A-Za-z0-9_-]{1,100}", project_id)) and project_id not in SEEDS, "项目标识无效。")
    exists = db.execute("SELECT 1 FROM records WHERE id=?", (project_id,)).fetchone()
    revision = 0
    if exists:
        old = _read(db, project_id)
        _check(old, args)
        require(old["project"]["status"] == "draft", "当前项目已有评估版本，请另建项目。")
        revision = old["project"]["revision"]
    raw = args.get("project", {})
    p = {"id": project_id, "revision": revision, "assessmentObjectType": "ENTERPRISE_ORGANIZATION",
         "algorithmVersion": m.ALGORITHM_VERSION, "knowledgeSnapshotId": base.get("knowledgeSnapshotId") or "unknown"}
    d = {"project": p, "scoreEntries": [], "template": {}, "result": None}
    if persistent():
        require(p["knowledgeSnapshotId"] not in {"unknown", base["snapshotId"]}, "基础知识版本不明，无法创建本地评估。")
    if kind == "trial":
        require(args.get("seed") in seeds, "固定示例不存在。")
        seed = seeds[args["seed"]]
        p.update(info(seed["project"]), temporaryTrial=True, trialSource=args["seed"])
        d["template"] = deepcopy(base)
        issue = _activate(d, base)
        if issue:
            return issue
        for item, sample in zip(d["scoreEntries"], seed["scoreEntries"], strict=True):
            item.update(deepcopy(sample), reviewElements={}, targetConfirmed=False, targetElements=m._entry_target_levels(sample))
        p["hasInput"] = True
        p["name"] = "临时试用 · " + p["name"]
        _calculate(d)
        return d
    if kind in {"workspace", "template_import"}:
        p.update(templateWorkspace=True, name=m._text(raw.get("name")) or "自定义模板", organization="模板管理")
    else:
        p.update(info(raw, allow_partial=kind == "draft"))
        if args.get("previousProjectId"):
            parent = _read(db, args["previousProjectId"])
            prev = parent["project"]
            require(not prev.get("deleted") and not prev.get("temporaryTrial") and prev["status"] in LOCKED,
                    "前序评估不可用，请重选。")
            require(prev["revision"] == args.get("previousRevision"), "前序项目已变化，请重新发起复评。")
            p.update(previousProjectId=prev["id"], previousRevision=prev["revision"])
        if kind == "draft":
            p.update(status="draft", draftStep=raw.get("draftStep", 1), templateType=raw.get("templateType"),
                     templateLibraryId=raw.get("templateLibraryId"), selectedSource=args.get("source"), intent=args.get("intent"))
            return d
    adjust = bool(p.get("templateWorkspace") or args.get("intent") == "adjust")
    if kind == "template_import":
        imported = m.import_maturity_template_exchange(args)
        if not imported.get("ok"):
            return imported
        t, source_project = imported["template"], {}
        p["name"] = t["name"]
        p["imported"] = True
    else:
        t, source_project = _validate_source(db, args.get("source", {}), base, adjust=adjust)
    if source_project.get("knowledgeSnapshotId"):
        p["knowledgeSnapshotId"] = source_project["knowledgeSnapshotId"]
    p.update(sourceChain=[*source_project.get("sourceChain", []), *([source_project["versionId"]] if source_project.get("versionId") else [])],
             sourceSemantics=digest(m._template_semantics(t)), selectedSource=args.get("source"))
    custom = adjust or t["type"] == "custom"
    t = deepcopy(t)
    if custom:
        name = p["name"] if p.get("templateWorkspace") else p["name"] + " · 评估模板"
        t.update(sourceTemplateId=t["id"], sourceTemplateSnapshotId=t["snapshotId"],
                 id=new_id("template"), name=name, type="custom", status="draft",
                 snapshotId=new_id("draft"), structureMutable=True, weightMutable=True, readOnly=False)
        for key in ("publishedAt", "publishedFromProjectId", "publishedFromProjectName"):
            t.pop(key, None)
    d["template"] = t
    p.update(templateType=t["type"], templateId=t["id"], templateName=t["name"], templateSnapshotId=t["snapshotId"],
             status="template_configuring", templateLibraryId=t.get("sourceTemplateId"))
    if not adjust:
        issue = _activate(d, base)
        if issue:
            return issue
    return d


def _editable(d):
    p = d["project"]
    require(p.get("binding") and p["status"] in ACTIVE and not p.get("templateWorkspace")
            and p["templateSnapshotId"] == d["template"].get("snapshotId"), "请先校验并保存本项目模板，或确认解锁后再评分。")


def _invalid_fields(result):
    return {(r["id"], side, issue["dimension"], issue["level"])
            for r in result.get("scoreItemResults", []) if r.get("isApplicable")
            for side in ("rangeViolations", "targetRangeViolations") for issue in r.get(side, [])}


def _apply_scores(d, incoming):
    p, t = d["project"], d["template"]
    _editable(d)
    old = {e["scoreItemId"]: e for e in d["scoreEntries"]}
    require(len(incoming) == len(old) and {e.get("scoreItemId") for e in incoming} == set(old),
            "评估点集合已变化，请重新核对版本。")
    fields = ("elements", "dimensionNotes", "targetElements", "targetDimensionNotes", "note", "naReason",
              "isApplicable", "evidenceLevel", "evidenceSummary", "evidenceReference", "evidenceRef", "evidenceNotes",
              "l2CurrentIndividuallyAdjusted", "l2TargetIndividuallyAdjusted", "capabilityBatchSourceId",
              "lastUpdateScope", "lastUpdatedAt", "targetLevel", "targetReason", "status")
    changed = False
    for row in incoming:
        entry = old[row["scoreItemId"]]
        require(row.get("instanceId") == entry["instanceId"], "文件评估点实例不属于本项目。")
        patch = {k: row[k] for k in fields if k in row}
        require(all(isinstance(patch.get(k, {}), dict) and not set(patch.get(k, {})).difference(m.ELEMENT_KEYS)
                    for k in ("elements", "targetElements", "dimensionNotes", "targetDimensionNotes")), "维度字段无效。")
        require(isinstance(patch.get("isApplicable", True), bool), "适用性必须明确。")
        if any(entry.get(k) != v for k, v in patch.items()):
            changed = True
            entry.update(patch, reviewElements={}, targetConfirmed=False)
    if changed:
        p.update(hasInput=True, scoreRevision=p["scoreRevision"] + 1, status="scoring")
        d.pop("currentReport", None)
        previous_invalid = _invalid_fields(d["result"]) if p.get("resumedFrom") else set()
        result = _calculate(d)
        if previous_invalid:
            # Old out-of-range values may be corrected one at a time. A new or
            # modified invalid value is never grandfathered into the project.
            require(_invalid_fields(result) <= previous_invalid, "评分超出当前判据范围。")
        else:
            require(not result["summary"].get("invalidRangeCount"), "评分超出当前判据范围。")
    return changed


def _complete(d):
    _editable(d)
    require(not d.get("scoreImportIssues"), "请先处理评分导入问题。")
    result = _calculate(d)
    summary = result["summary"]
    require(summary["applicableItemCount"] > 0, "没有适用评估点，请核对范围。")
    require(summary["statisticsReady"] and not summary["notScoredCount"], "请补齐评分并核对同维目标下限。")
    for row in d["scoreEntries"]:
        if row["isApplicable"]:
            row.update(reviewElements=deepcopy(row["elements"]), status="confirmed", targetConfirmed=True)
    d["project"].update(status="completed", hasInput=True)
    require(_calculate(d)["summary"]["statisticsReady"], "终算未通过。")
    if persistent():
        from .maturity_upgrade import _locked_result_matches
        require(_locked_result_matches(d), "无法核对当前知识、模板或评估结果，已中止锁定。")


def _comparison(d, previous):
    from .maturity_upgrade import _locked_result_matches

    p, pp = d["project"], previous["project"]
    unknown = {"label": "不可比或待核", "difference": None, "rows": []}
    if not p.get("organization") or p["organization"] != pp.get("organization"):
        return {**unknown, "reason": "两次评估的客户组织不同或无法核对。"}
    if p["status"] not in LOCKED or pp["status"] not in LOCKED:
        return {"label": "待核", "reason": "请在完成评估后比较。", "rows": []}

    def units(detail):
        project = detail["project"]
        if (project.get("snapshotMissing") or project.get("browserArchive") or not project.get("binding")
                or not detail.get("template") or not _locked_result_matches(detail)):
            return None
        basis = m._template_semantics(detail["template"])
        entries = {e["scoreItemId"]: e["isApplicable"] for e in detail["scoreEntries"]}
        if (digest(basis) != project.get("semantics") or set(entries) != {item["id"] for item in basis["scoreItems"]}
                or not all(type(value) is bool for value in entries.values())):
            return None
        result = {}
        for c in basis["capabilities"]:
            cid = c["id"]
            focuses = [f for f in basis["focuses"] if f.get("capabilityId") == cid]
            ids = {f["id"] for f in focuses}
            items = [i for i in basis["scoreItems"] if i.get("focusId") in ids]
            mappings = [r for r in basis["focusServiceMappings"] if r.get("focusId") in ids]
            categories = [r for r in basis["categories"] if r["id"] in {c.get("categoryId"), c.get("topCategoryId")}]
            service_ids = {row.get("serviceId") for row in items + mappings}
            scope_codes = {row.get("scopeCode") for row in items + mappings}
            services = [r for r in basis["services"] if r.get("id") in service_ids]
            scopes = [r for r in basis["scopes"] if r.get("code") in scope_codes]
            result[cid] = digest([c, focuses, items, mappings, categories, services, scopes, basis["elementWeights"],
                                  basis["criticalRules"], basis["rubricVersion"], project["algorithmVersion"],
                                  [entries[i["id"]] for i in items]])
        return result, {"total": len(entries), "applicable": sum(entries.values()),
                        "notApplicable": len(entries) - sum(entries.values())}

    prior, latest = units(previous), units(d)
    if not prior or not latest:
        return {**unknown, "reason": "原始评分、模板判据或锁定结果无法核实，请找回原始评估依据。"}
    (older, previous_scope), (newer, current_scope) = prior, latest
    oldrows = {r["id"]: r for r in previous["result"]["capabilityResults"]}
    newrows = {r["id"]: r for r in d["result"]["capabilityResults"]}
    rows = []
    for cid in sorted(set(older) | set(newer)):
        before, after = oldrows.get(cid, {}), newrows.get(cid, {})
        match = older.get(cid) == newer.get(cid)
        eligible = match and before.get("currentIndex") is not None and after.get("currentIndex") is not None
        rows.append({"id": cid, "name": after.get("name") or before.get("name"), "eligible": eligible,
                     "previousTarget": before.get("targetIndex"), "target": after.get("targetIndex"),
                     "difference": round(after["currentIndex"] - before["currentIndex"], 3) if eligible else None,
                     "reason": "" if eligible else "新增或移除" if not before or not after else
                               "无适用项" if match else "范围、适用性、判据、权重或映射发生变化"})
    same = older == newer and p["semantics"] == pp["semantics"]
    return {"label": "同口径" if same else "部分可比" if any(r["eligible"] for r in rows) else "不可比或待核",
            "previousScope": previous_scope, "currentScope": current_scope,
            "reason": "两次评估口径一致。" if same else "评估范围、适用性或评分依据不同，仅列出可比能力的变化，不计算总体差值。",
            "rows": rows, "difference": round(d["result"]["summary"]["currentIndex"] -
                                              previous["result"]["summary"]["currentIndex"], 3) if same else None}


def _report_basis(d):
    p = d["project"]
    run = d["result"]["calculationRun"]
    return digest([p["id"], p["scoreRevision"], p["metadataRevision"], p["templateSnapshotId"], p["semantics"],
                   run["inputHash"], run["resultHash"], {k: p.get(k) for k in INFO_FIELDS},
                   d.get("reportNarrative", {}), d.get("improvementRoadmap", []), "customer-v3"])


def _report_read(root, job):
    key = job["artifactId"]
    require(re.fullmatch(r"maturity-report-[0-9a-f]{64}", key), "报告标识无效。")
    folder = root / key
    require(not folder.is_symlink() and folder.is_dir(), "找不到原报告文件，请找回原件。")
    raw = {}
    for ext in ("html", "md", "json"):
        path = folder / ("report." + ext)
        require(not path.is_symlink() and path.is_file() and path.stat().st_nlink == 1, "报告文件不全，请找回原件。")
        try:
            raw[ext] = path.read_bytes().decode("utf-8")
        except UnicodeDecodeError:
            raise ValueError("原报告内容已变化，请核对文件。") from None
    require(digest(raw) == job.get("fileHash"), "原报告内容已变化，请核对文件。")
    report = json.loads(raw["json"])
    require(report.get("formal") and report["persistence"]["artifactId"] == key, "原报告身份不一致。")
    return report


def _reports(db, pid):
    return [unpack(row[0]) for row in db.execute("SELECT job FROM reports WHERE id=? ORDER BY edition DESC", (pid,))]


def _publish_job(db, job):
    db.execute("UPDATE reports SET job=? WHERE id=? AND edition=?", (pack(job), job["projectId"], job["edition"]))


def _report_diagnostic(error):
    from .maturity_store import user_message
    return user_message(error)


def _recover_confirmed(db, root, d, *, history_only=False):
    """Finish an interrupted receipt only when all files match the persisted manifest."""
    p = d["project"]
    if (not p.get("binding") or p.get("snapshotMissing") or p.get("deleted")
            or p.get("temporaryTrial") or p["status"] == "archived"):
        return
    pending = [job for job in _reports(db, p["id"]) if job["state"] == "pending"]
    if not pending:
        return
    basis = _report_basis(d) if p["status"] in {"completed", "reported"} and d.get("result") else None
    for job in pending:
        folder = root / job["artifactId"]
        live = basis == job["basis"]
        if live and history_only:
            continue
        try:
            try:
                folder.lstat()
            except FileNotFoundError:
                if not live:
                    # Do not rebuild an abandoned edition with newer inputs.
                    _publish_job(db, {**job, "state": "superseded"})
                continue
            report = _report_read(root, job)
            require(report["contentHash"] == digest([p["id"], job["basis"], job["edition"]])
                    and report["edition"] == job["edition"], "原报告与待办版本不一致。")
        except (KeyError, TypeError, OSError, ValueError) as error:
            d["reportDiagnostic"] = "待恢复的正式报告文件尚未核实。" + _report_diagnostic(error)
            continue
        job["state"] = "ready"
        key = job.pop("pendingKey", None)
        fingerprint = job.pop("pendingRequest", None)
        _publish_job(db, job)
        # A late receipt belongs in history when the original inputs no longer match.
        if live and job["edition"] > (d.get("currentReport") or {}).get("edition", 0):
            p.update(status="reported")
            d.update(currentReport=job, reportNarrativeDirty=False, report=report)
            _store(db, d, "recover")
            if key and fingerprint:
                db.execute("INSERT OR IGNORE INTO requests VALUES(?,?,?)",
                           (key, fingerprint, pack((p["id"], p["revision"]))))


def _report(db, root, d, args):
    p = d["project"]
    require(p["status"] in {"completed", "reported"} and p.get("binding") and not p.get("temporaryTrial"),
            "报告仅限已完成的普通项目。归档或试用只可查看原记录。")
    payload = {"project": p, "template": d["template"], "scoreEntries": d["scoreEntries"],
               "improvementRoadmap": d.get("improvementRoadmap", []), "narrative": d.get("reportNarrative", {})}
    if args.get("operation") == "draft":
        return m.create_maturity_report_snapshot({**payload, "operation": "draft"})
    missing = m.missing_report_sections(payload["narrative"])
    require(not missing, "正式报告尚缺" + "、".join(m.REPORT_SECTIONS[k] for k in missing) + "。请补齐或导出草稿。")
    basis = _report_basis(d)
    jobs = _reports(db, p["id"])
    pending = next((j for j in jobs if j["basis"] == basis and j["state"] == "pending"), None)
    edition = pending["edition"] if pending else max((j["edition"] for j in jobs), default=0) + 1
    fingerprint = digest([p["id"], basis, edition])
    if args.get("operation") == "preview":
        return {"ok": True, "preview": fingerprint, "edition": edition, "narrative": payload["narrative"]}
    require(args.get("operation") == "formal" and args.get("preview") == fingerprint, "请先预览并确认当前版本。")
    require(m._text(args.get("requestId")), "请提供本次提交的请求标识。")
    if any(j["state"] == "pending" and j["basis"] != basis for j in jobs):
        _recover_confirmed(db, root, d, history_only=True)
    job = pending or {"edition": edition, "artifactId": "maturity-report-" + fingerprint,
                      "basis": basis, "state": "pending", "projectId": p["id"], "createdAt": now(),
                      "pendingKey": args["requestId"], "pendingRequest": digest(args)}
    if not pending:
        db.execute("INSERT INTO reports VALUES(?,?,?,?)", (p["id"], edition, fingerprint, pack(job)))
        db.commit()
        db.execute("BEGIN IMMEDIATE")
    current = _read(db, p["id"])
    _check(current, args)
    folder = root / job["artifactId"]
    if folder.exists():
        require(not folder.is_symlink(), "报告目录不可用。")
        report_path = folder / "report.json"
        require(report_path.is_file() and not report_path.is_symlink(), "原报告文件不完整，请找回原件。")
        report = _report_read(root, job)
        require(report.get("contentHash") == fingerprint and report.get("formal"), "待恢复的文件与项目版本不一致。")
    else:
        report = m.create_maturity_report_snapshot({**payload, "formal": True})
        require(report.get("ok") and report.get("formal"), report.get("message", "正式报告生成失败。"))
        require(report["reportModel"]["resultVersion"]["resultHash"] == d["result"]["calculationRun"]["resultHash"],
                "锁定结果已变化，请核对原依据。")
        receipt = {k: job[k] for k in ("artifactId", "projectId", "edition", "basis", "createdAt")}
        report.update(contentHash=fingerprint, edition=edition,
                      persistence={**receipt, "reportId": report["id"],
                                   "mode": "local_sqlite" if persistent() else "isolated", "state": "ready"})
    raw = {"html": report["html"], "md": report["markdown"], "json": json.dumps(report, ensure_ascii=False)}
    if not folder.exists():
        job.update(fileHash=digest(raw), reportId=report["id"],
                   pendingKey=args["requestId"], pendingRequest=digest(args))
        _publish_job(db, job)
        db.commit()
        db.execute("BEGIN IMMEDIATE")
        current = _read(db, p["id"])
        _check(current, args)
        require(job in _reports(db, p["id"]), "报告版本已变化，请刷新并核对。")
        with tempfile.TemporaryDirectory(dir=root) as tmp:
            tmpdir = Path(tmp) / "files"
            tmpdir.mkdir()
            for ext, body in raw.items():
                with (tmpdir / ("report." + ext)).open("x", encoding="utf-8", newline="") as stream:
                    stream.write(body)
                    stream.flush()
                    os.fsync(stream.fileno())
            from .maturity_upgrade import _publish
            _publish(tmpdir, folder)
    _report_read(root, job)
    job.update(state="ready")
    job.pop("pendingKey", None)
    job.pop("pendingRequest", None)
    _publish_job(db, job)
    p.update(status="reported")
    d.update(currentReport=job, reportNarrativeDirty=False, report=report)
    return None


def _present(db, root, d):
    p = d["project"]
    if p.get("snapshotMissing") or d.get("resultStale") or p.get("resultStale"):
        d.update(result=None, resultStale=True)
    if _unbound_assessment(d):
        p.update(resumePending=True, statusLabel="待核对原版本", readOnly=True)
        d.update(result=None, resultStale=True, available=False)
        return d
    if p["status"] in LOCKED and not p.get("binding"):
        p.update(readOnly=True, legacyLocked=True)
    if p.get("snapshotMissing") or p.get("browserArchive"):
        d["available"] = False
        d["reportHistory"] = [job for job in _reports(db, p["id"]) if job["state"] == "ready"]
        return d
    if p["status"] == "draft":
        return d
    if p.get("binding"):
        cards = {}
        applicable = {e["scoreItemId"] for e in d["scoreEntries"] if e["isApplicable"]}
        groups = {}
        for item in d["template"]["scoreItems"]:
            if item["id"] not in applicable:
                continue
            basis = (item.get("rubricSourceType"), item.get("rubricSourceVersion"), tuple(item.get("allowedLevels", ())))
            groups.setdefault(item["capabilityId"], {})[basis] = item
        for cid, variants in groups.items():
            if len(variants) != 1:
                cards[cid] = {"allowed": False, "reason": "下级判据来源、版本或等级范围不同，请逐点评分。"}
            else:
                sample = next(iter(variants.values()))
                cards[cid] = {"allowed": True, "itemId": sample["id"], "source": sample.get("rubricSourceType"),
                              "version": sample.get("rubricSourceVersion"), "levels": sample.get("allowedLevels", [])}
        d["batchPolicy"] = cards
    d["source"] = reference(d["template"], p)
    d["available"] = _available(db, p)
    jobs = _reports(db, p["id"])
    d["reportHistory"] = [job for job in jobs if job["state"] == "ready"]
    d["reportPending"] = [{k: job[k] for k in ("edition", "state", "createdAt", "artifactId")}
                          for job in jobs if job["state"] == "pending"]
    if d.get("currentReport"):
        try:
            d["report"] = _report_read(root, d["currentReport"])
        except (OSError, ValueError) as error:
            d.update(report=None, reportDiagnostic=_report_diagnostic(error))
    if p.get("previousProjectId"):
        previous = _read(db, p["previousProjectId"], p["previousRevision"])
        d["comparison"] = _comparison(d, previous)
    return d


def load(workspace):
    root = workspace_root()
    with transaction(root) as db:
        workspace["deletedProjectRevisions"] = {}
        for seed in workspace["projectDetails"].values():
            seed["project"].update(readOnly=True, fixedExample=True)
        for pid, in list(db.execute("SELECT id FROM records")):
            d = _read(db, pid)
            if d["project"].get("deleted"):
                workspace["deletedProjectRevisions"][pid] = d["project"]["revision"]
            else:
                _recover_confirmed(db, root, d)
                workspace["projectDetails"][pid] = _present(db, root, d)
        workspace.update(persistence="isolated_sqlite", notice="成熟度测试工作区独立保存。不会迁入或修改正式用户数据。",
                         standardSource=reference(workspace["template"], {}), summary=dashboard(db))
        if _store_selection:
            workspace.update(persistence="local_sqlite", storageVersion=2, workspaceId=_store_selection[1],
                             notice="项目、评分和报告保存在所选本地工作区。")
        elif os.environ.get(CANDIDATE_ENV, "").strip():
            workspace.update(storageVersion=2, notice="成熟度升级演练副本。原件和备份不随候选修改。")
        workspace["projects"] = [d["project"] for d in workspace["projectDetails"].values()
                                 if not d["project"].get("templateWorkspace")]
    return workspace


def _import(db, d, args):
    _editable(d)
    p = d["project"]
    sha = digest(args.get("exchange", {}).get("workbookBase64"))
    registrations = list(db.execute("SELECT id,binding FROM exports WHERE hash=?", (sha,)))
    require(not registrations or (p["id"], p["binding"]) in registrations,
            "文件登记在其他项目或版本，请下载当前项目的评分表。")
    incoming = m.import_maturity_score_exchange({**d, "exchange": args.get("exchange"),
                                                  "partial": args.get("partial") is True,
                                                  "notePolicy": args.get("notePolicy")})
    batch = incoming["batch"]
    verified = registrations == [(p["id"], p["binding"])]
    batch.update(written=0, sourceVerified=verified, changedCount=batch.get("changedCount", 0),
                 skippedCount=batch.get("skippedCount", 0))
    if not incoming["ok"]:
        return incoming
    preview = digest([p["id"], p["revision"], p["binding"], sha, args.get("partial"), args.get("notePolicy"),
                      incoming.get("changes"), incoming.get("rowErrors")])
    require(type(args.get("confirm", False)) is bool, "请明确确认本次评分导入。")
    if not args.get("confirm") or batch.get("changedCount", 0) == 0:
        incoming.pop("scoreEntries", None)
        return {**incoming, "preview": preview}
    require(preview == args.get("preview"), "评分文件或项目版本已变化，请重新预览。")
    require(verified or args.get("confirmSource") is True, "来源未核实，请单独核对目标项目和文件差异。")
    require(_apply_scores(d, incoming["scoreEntries"]), "没有需要写入的变化。")
    batch.update(written=batch["changedCount"], id=preview)
    changed_ids = {change["itemInstanceId"] for change in incoming["changes"]}
    new_errors = {row.get("itemInstanceId"): row for row in incoming["rowErrors"]}
    for row in d.get("scoreImportIssues", []):
        if row.get("itemInstanceId") not in changed_ids:
            new_errors.setdefault(row.get("itemInstanceId"), row)
    d["scoreImportIssues"] = list(new_errors.values())
    d.setdefault("exchangeBatches", []).append(batch)
    return None


def _change(db, root, d, args, base):
    p, kind = d["project"], args["action"]
    require(p["status"] != "archived", "已归档原件只读，可以发起复评。")
    if kind == "delete":
        require(args.get("confirmed") is True, "请再次确认删除。")
        children = [json.loads(summary) for summary, in db.execute("SELECT summary FROM records")]
        children = [r["name"] for r in children if not r["deleted"] and r["previousProjectId"] == p["id"]]
        require(not children, "以下复评项目仍引用原项目：" + "、".join(children))
        p["deleted"] = True
        # A build draft only points to the selected source. It owns no template yet.
        if (p.get("templateType") == "custom" and p["status"] != "draft"
                and not (p.get("templateWorkspace") or p.get("temporaryTrial"))):
            rp = {k: p.get(k) for k in ("knowledgeSnapshotId", "versionId", "sourceChain", "semantics", "sourceSemantics", "templateId", "templateType", "templateName", "templateSnapshotId")}
            rp.update(id=new_id("retained"), templateWorkspace=True, retainedFrom=p["id"], name=d["template"]["name"],
                      organization="原项目已删除", status="template_ready" if p.get("versionId") else "template_configuring")
            retained = {"project": rp, "template": d["template"], "scoreEntries": []}
            _store(db, retained)
            d["retained"] = rp["id"]
        return None
    if kind == "retire":
        require(p.get("templateWorkspace") and not p.get("retainedFrom") and p["status"] == "template_ready", "仅独立有效模板可停用。")
        db.execute("INSERT INTO retired VALUES(?,?)", (p["versionId"], m._text(args.get("reason")) or "已停用"))
        return None
    if kind == "restore":
        require(p.get("templateWorkspace") and not p.get("retainedFrom") and p["status"] == "template_ready"
                and db.execute("SELECT 1 FROM retired WHERE id=?", (p["versionId"],)).fetchone(), "请选择原停用版本。")
        require(m._text(args.get("reason")), "请填写恢复原因。")
        p.update(restoredFrom=p["versionId"], restorationReason=m._text(args["reason"]))
        require(all(not db.execute("SELECT 1 FROM retired WHERE id=?", (key,)).fetchone() for key in p.get("sourceChain", [])),
                "上游版本已停用，请在原独立资产上恢复。")
        d["template"]["version"] = d["template"].get("version", "") + " · 修订" + str(p["revision"] + 1)
        return _activate(d, base)
    if kind == "replace":
        _editable(d)
        require(not _has_assessment_input(d) and args.get("confirmed") is True and not d.get("currentReport"),
                "只有从未录入的空白评估可更换模板，请另建项目。")
        replacement = _create(db, {"action": "create", "project": p, "source": args["source"]}, base, {})
        if replacement.get("ok") is False:
            return replacement
        update = replacement["project"]
        update.update(id=p["id"], revision=p["revision"], metadataRevision=p["metadataRevision"],
                      scoreRevision=p["scoreRevision"] + 1, changeHistory=p.get("changeHistory", []),
                      replacedRevision=p["revision"], previousProjectId=p.get("previousProjectId"),
                      previousRevision=p.get("previousRevision"))
        replacement["scoreEntries"] = _blank(replacement["template"], update)
        _calculate(replacement)
        d.clear()
        d.update(replacement)
        return None
    if kind in {"candidate", "activate"}:
        require(p["status"] == "template_configuring" and not p.get("binding") and not _has_assessment_input(d),
                "评估已绑定。为保护评分，请另建空白项目调整范围。")
        candidate = args["template"]
        require(candidate.get("type") == "custom" and candidate.get("id") == p["templateId"], "候选身份不匹配。")
        require(_available(db, p), "候选的来源已停用，请重新选择。")
        d["template"] = {**candidate, "status": "draft", "readOnly": False, "structureMutable": True}
        p["templateName"] = candidate["name"]
        if p.get("templateWorkspace"):
            p["name"] = candidate["name"]
        if kind == "activate":
            if p.get("selectedSource"):
                _validate_source(db, p["selectedSource"], base, adjust=True)
            return _activate(d, base)
    elif kind == "save":
        if "scoreEntries" in args:
            changed = _apply_scores(d, args["scoreEntries"])
            if not changed:
                return {"ok": True, "unchanged": True}
        if "project" in args:
            require(not p.get("templateWorkspace"), "模板工作区不含客户资料。")
            before = info(p)
            after = info(args["project"])
            if before != after:
                require(before["organization"] == after["organization"] or args.get("sameOrganization") is True,
                        "更正组织名时须确认仍为同一评估对象。")
                if p.get("templateType") == "custom" and before["name"] != after["name"]:
                    p.setdefault("aliases", []).append(d["template"]["name"])
                    d["template"]["name"] = p["templateName"] = after["name"] + " · 评估模板"
                p.update(after, metadataRevision=p.get("metadataRevision", 0) + 1)
                d.pop("currentReport", None)
                if p.get("binding"):
                    _calculate(d)
        for field in ("reportNarrative", "reportV2Conclusions", "improvementRoadmap"):
            if field not in args or args[field] == d.get(field):
                continue
            require(p["status"] in LOCKED and p.get("binding"), "评估完成后才可编辑报告和行动。")
            if field == "improvementRoadmap":
                retained = {r["capabilityId"]: r for r in d.get(field, [])}
                eligible = set(retained) | {c["id"] for c in d["template"]["capabilities"]}
                for row in args[field]:
                    cid = row["capabilityId"]
                    require(cid in eligible, "行动与本项目能力不匹配，请重新选择。")
                    retained[cid] = {**retained.get(cid, {}), **{k: v for k, v in row.items() if k != "dueDate"},
                                     "actionId": retained.get(cid, {}).get("actionId") or new_id("action"),
                                     "originalRevision": retained.get(cid, {}).get("originalRevision", p["scoreRevision"])}
                d[field] = list(retained.values())
            else:
                d[field] = args[field]
            if field != "reportV2Conclusions":
                d["reportNarrativeDirty"] = True
    elif kind == "complete":
        _complete(d)
    elif kind == "unlock":
        require(p.get("binding") and p["status"] in {"completed", "reported"} and args.get("confirmed") is True,
                "请先核对并确认解锁当前项目。")
        p.update(status="score_review", scoreRevision=p["scoreRevision"] + 1)
        for entry in d["scoreEntries"]:
            entry.update(reviewElements={}, targetConfirmed=False, status="scored" if entry.get("isApplicable") else "not_applicable")
        d.pop("currentReport", None)
        _calculate(d)
    elif kind == "archive":
        require(p["status"] == "reported" and not p.get("temporaryTrial") and args.get("confirmed") is True,
                "仅有当前正式版的项目可以确认归档。")
        require(d.get("currentReport") and _report_basis(d) == d["currentReport"]["basis"] and not d.get("reportNarrativeDirty")
                and not any(j["state"] == "pending" for j in _reports(db, p["id"])), "请先完成待办、处理未发布修改或重出正式报告。")
        _report_read(root, d["currentReport"])
        p["status"] = "archived"
    elif kind == "report":
        return _report(db, root, d, args)
    elif kind == "score_import":
        return _import(db, d, args)
    elif kind == "discard_issues":
        _editable(d)
        d["scoreImportIssues"] = []
    else:
        raise ValueError("未知的成熟度操作。")
    return None


def _execute(db, root, args, standard):
    kind = args["action"]
    key = m._text(args.get("requestId"))
    fingerprint = digest(args)
    if key:
        prior = db.execute("SELECT fingerprint,receipt FROM requests WHERE key=?", (key,)).fetchone()
        if prior:
            require(prior[0] == fingerprint, "请求标识已用于不同内容，请重新核对。")
            receipt = unpack(prior[1])
            return {"ok": True, "repeated": True, "detail": _present(db, root, _read(db, *receipt)),
                    "summary": dashboard(db)}
        # A report reserves its request before writing files. Its receipt is
        # committed later, so a different mutation cannot claim the same key.
        for body, in db.execute("SELECT job FROM reports"):
            job = unpack(body)
            if job.get("pendingKey") == key:
                require(job.get("pendingRequest") == fingerprint, "请求标识已用于不同内容，请重新核对。")
    if kind in {"create", "draft", "trial", "workspace", "template_import"}:
        w = standard()
        d = _create(db, args, w["template"], w["projectDetails"])
        if d.get("ok") is False:
            return d
    else:
        d = _read(db, args["id"])
        p = d["project"]
        if kind == "original_record":
            require((_unbound_assessment(d) or p.get("snapshotMissing") or p.get("browserArchive"))
                    and not p.get("deleted") and p["revision"] == args.get("revision")
                    and p.get("binding") == args.get("binding"),
                    "原项目状态已变化，请重新加载。")
            if p.get("browserArchive"):
                original = db.execute("SELECT body FROM browser_originals WHERE id=?", (p["id"],)).fetchone()
                require(original, "缺少浏览器原件。")
                return {"ok": True, "record": unpack(original[0])}
            return {"ok": True, "record": d}
        if kind == "history" and p.get("snapshotMissing"):
            require(not p.get("deleted") and p["revision"] == args.get("revision")
                    and p.get("binding") == args.get("binding"), "请先核对原报告所属项目版本。")
        else:
            _check(d, args)
        require(not _unbound_assessment(d) or kind == "resume", "旧评估尚未绑定，请先核对原版本并续评。")
        require(p.get("binding") or p["status"] not in LOCKED or kind == "history", "旧版锁定评估仅可查看历史。")
        if kind == "history":
            job = next((job for job in _reports(db, p["id"]) if job["state"] == "ready" and job["artifactId"] == args.get("artifactId")), None)
            require(job, "找不到指定报告版次。")
            return _report_read(root, job)
        if kind == "score_export":
            require(p.get("binding") and not p.get("templateWorkspace"), "请先校验并保存项目模板。")
            result = m.export_maturity_score_exchange(d)
            if result.get("ok") and persistent():
                result["exportProject"] = {"id": p["id"], "name": p["name"]}
            if result.get("ok"):
                db.execute("INSERT OR IGNORE INTO exports VALUES(?,?,?)",
                           (digest(result["package"]["workbookBase64"]), p["id"], p["binding"]))
            return result
        if kind == "calculate":
            _editable(d)
            return _calculate(d)
        base = standard()["template"] if kind in {"activate", "restore", "replace"} else None
        result = _resume(db, d, args) if kind == "resume" else _change(db, root, d, args, base)
        if result is not None:
            return result
    require(key, "请提供本次提交的请求标识。")
    _store(db, d, "metadata" if kind == "save" and "project" in args else kind)
    p = d["project"]
    db.execute("INSERT INTO requests VALUES(?,?,?)", (key, fingerprint, pack((p["id"], p["revision"]))))
    detail = _present(db, root, d)
    if args.get("compact") is True and kind in {"save", "candidate"}:
        detail = {k: detail[k] for k in ("project", "source", "result", "scoreImportIssues", "batchPolicy") if k in detail}
        if detail.get("result"):
            detail["result"]["scoreItemResults"] = [
                {k: v for k, v in row.items() if k != "assessmentRubricEntries"}
                for row in detail["result"].get("scoreItemResults", [])]
    return {"ok": True, "detail": detail, "summary": dashboard(db)}


def command(args, standard):
    try:
        args = dict(args)
        selected = args.pop("workspaceId", None)
        require(selected == (_store_selection[1] if _store_selection else None),
                "工作区已切换，请重新打开成熟度页面并核对项目。")
        root = workspace_root()
        with transaction(root) as db:
            return _execute(db, root, args, standard)
    except RevisionConflict as exc:
        return {"ok": False, "dataState": "rejected", "code": "revision_conflict", "message": str(exc),
                "conflict": {"id": exc.project_id, "revision": exc.revision, "deleted": exc.deleted}}
    except (ValueError, KeyError, TypeError, AttributeError, OSError, sqlite3.Error, zlib.error) as exc:
        message = str(exc) if isinstance(exc, ValueError) else "保存未完成，请核对工作区可写性、项目和版本后重试。"
        return {"ok": False, "dataState": "rejected", "message": message}
