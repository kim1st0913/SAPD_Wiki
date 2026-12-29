"""Offline, copy-only maturity v1 / browser 2.1 rehearsal. Never discover a user DB."""
from __future__ import annotations

import hashlib
import json
import math
import os
import re
import sqlite3
import stat
import sys
import tempfile
from contextlib import closing, contextmanager
from functools import lru_cache
from pathlib import Path

from . import maturity as m, maturity_workspace as w
from .maturity_workspace import require

DATABASE = "maturity-v2.sqlite3"
BROWSER = "browser-2.1.json"
APPLICATION = 0x5341504D
SCHEMA = """
    CREATE TABLE upgrade_origin (source TEXT PRIMARY KEY, format TEXT NOT NULL, imported TEXT NOT NULL);
    CREATE TABLE migration_holds (id TEXT, rev INTEGER, reason TEXT NOT NULL, PRIMARY KEY(id,rev));
    CREATE TABLE browser_originals (id TEXT PRIMARY KEY, body BLOB NOT NULL);
"""
STORE_SCHEMA = "CREATE TABLE store_identity (id TEXT PRIMARY KEY, source_hash TEXT NOT NULL);"
HASH = re.compile("[0-9a-f]{64}")
ARTIFACT = re.compile("maturity-report-[0-9a-f]{64}")
REPORT_FILES = {"report.html", "report.md", "report.json"}
MARK = ".maturity-v2"
MAX_BYTES = 512 << 20


def _path(path: Path) -> Path:
    """Only accept a physical, absolute path below the temporary area."""
    path = Path(path)
    require(os.name == "posix" and path.is_absolute() and ".." not in path.parts,
            "演练仅支持本机 POSIX 临时目录下的绝对路径。")
    # Do not follow a user-selected TMPDIR, even for read-only admission.
    temporary = Path("/private/tmp" if sys.platform == "darwin" else "/tmp") in path.parents
    if sys.platform == "darwin":
        temporary = temporary or re.fullmatch(r"/private/var/folders/[^/]+/[^/]+/T/.+", str(path))
    require(temporary and path.resolve() == path,
            "仅允许物理临时路径，不能包含符号链接、别名或上级跳转。")
    return path


def _regular(path):
    st = path.lstat()
    require(stat.S_ISREG(st.st_mode) and st.st_nlink == 1, "只接受独立普通文件，拒绝软硬链接。")
    return st


def _read(path, budget=MAX_BYTES):
    before = _regular(path)
    require(before.st_size <= budget, "副本超出演练容量。")
    with os.fdopen(os.open(path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_BINARY", 0)), "rb") as stream:
        require(os.path.samestat(before, os.fstat(stream.fileno())), "读取时文件已更换。")
        data = stream.read(before.st_size + 1)
    after = _regular(path)
    require(len(data) == before.st_size and os.path.samestat(before, after)
            and before.st_mtime_ns == after.st_mtime_ns, "文件正被修改，请停服后重新核对。")
    return data


def _files(root, database, *, live=False, compare=None):
    require(not root.is_symlink() and root.is_dir(), "工作区目录缺失或为符号链接。")
    paths = [root / database]
    for child in root.iterdir():
        if child.name == database:
            continue
        if live and re.fullmatch(r"tmp[a-z0-9_]{8}", child.name):
            require(child.is_dir() and not child.is_symlink(), "报告暂存目录无效。")
            continue  # Unpublished files are never restored as report artifacts.
        require(ARTIFACT.fullmatch(child.name) and not child.is_symlink() and child.is_dir(),
                "工作区含未知文件、日志或链接，请先停服并核对副本。")
        require({p.name for p in child.iterdir()} == REPORT_FILES, "正式报告组缺件或含未知文件。")
        paths.extend(child / name for name in REPORT_FILES)
    data, budget = {}, MAX_BYTES
    for path in paths:
        name = path.relative_to(root).as_posix()
        if compare is not None and name not in compare:
            _regular(path)
            data[name] = None  # _audit reads registered reports, never copy the live DB on startup.
            continue
        raw = _read(path, budget)
        budget -= len(raw)
        data[name] = raw
    return data


def _fingerprint(files):
    return w.digest({name: hashlib.sha256(data).hexdigest() for name, data in files.items()})


def _schema(db):
    return sorted((kind, name, " ".join(sql.split())) for kind, name, sql in db.execute(
        "SELECT type, name, sql FROM sqlite_schema WHERE sql IS NOT NULL"))


@lru_cache(maxsize=3)
def _expected(version, persistent=False):
    with closing(sqlite3.connect(":memory:")) as db:
        db.executescript(w.WORKSPACE_SCHEMA + (SCHEMA if version == 2 else "") + (STORE_SCHEMA if persistent else ""))
        return _schema(db)


def _check_db(db, source=None, identity=None):
    version = 0 if source is None else 2
    db.execute("PRAGMA trusted_schema=OFF")
    require(db.execute("PRAGMA user_version").fetchone()[0] == version
            and db.execute("PRAGMA application_id").fetchone()[0] == (APPLICATION if version else 0)
            and _schema(db) == _expected(version, identity is not None), "无法识别成熟度库的结构、版本或归属。")
    if identity is not None:
        require(db.execute("SELECT id, source_hash FROM store_identity").fetchall() == [identity],
                "成熟度数据库与所选工作区不匹配。")
    if source is not None:
        rows = db.execute("SELECT source, format FROM upgrade_origin").fetchall()
        require(len(rows) == 1 and rows[0][0] == source and rows[0][1] in {"workspace-v1", "browser-2.1"},
                "候选库不属于本次演练。")


@contextmanager
def _offline(raw, source=None, identity=None):
    require(raw[:16] == b"SQLite format 3\x00" and raw[18:20] == b"\x01\x01",
            "需要已停服且无 WAL 的完整 SQLite 副本。")
    with closing(sqlite3.connect(":memory:")) as db:
        require(hasattr(db, "deserialize"), "当前 Python 缺少 SQLite 只读副本加载支持。")
        db.deserialize(raw)
        db.execute("PRAGMA query_only=ON")
        _check_db(db, source, identity)
        require(db.execute("PRAGMA integrity_check").fetchall() == [("ok",)]
                and not db.execute("PRAGMA foreign_key_check").fetchall(), "SQLite 完整性核对未通过。")
        yield db


def _browser(raw):
    def unique(pairs):
        obj = dict(pairs)
        require(len(obj) == len(pairs), "浏览器副本含重复键。")
        return obj

    def invalid_number(value):
        raise ValueError("浏览器副本含非有限数值。")

    def finite(value):
        number = float(value)
        return number if math.isfinite(number) else invalid_number(value)

    data = json.loads(raw.decode("utf-8"), object_pairs_hook=unique, parse_constant=invalid_number, parse_float=finite)
    require(isinstance(data, dict) and data.get("version") == "2.1" and isinstance(data.get("projects"), dict)
            and isinstance(data.get("deletedProjectIds", []), list)
            and isinstance(data.get("templateLibrary", []), list), "无法识别浏览器成熟度 2.1 副本。")
    deleted = {item["id"] if isinstance(item, dict) else item for item in data.get("deletedProjectIds", [])}
    live = {}
    for pid, original in data["projects"].items():
        p = original["project"]
        require(re.fullmatch("[A-Za-z0-9_:-]{1,150}", pid) and pid == p["id"] and p["status"] in w.LABELS,
                "浏览器项目身份或状态不匹配。")
        if pid in deleted or pid in w.SEEDS or p.get("deleted") or p.get("fixedExample") or p.get("controlledDemoRevision"):
            continue
        require(isinstance(original.get("scoreEntries", []), list)
                and all(isinstance(row, dict) for row in original.get("scoreEntries", []))
                and isinstance(original.get("template") or {}, dict)
                and isinstance(original.get("result") or {}, dict), "浏览器评分记录结构不明。")
        live[pid] = original
    return live, {"records": len(live), "archivedOnly": len(live), "excluded": len(data["projects"]) - len(live),
                  "templateLibraryInBackup": len(data.get("templateLibrary", [])), "deletionMarkers": len(deleted)}


def _browser_result_hash(fields):
    """Restore only the float fields emitted by v2.2, lost to JSON.stringify."""
    def numbers(row, names):
        return {**row, **{name: float(row[name]) for name in names if type(row.get(name)) is int}}

    def result_row(original):
        row = numbers(original, ("currentIndex", "targetIndex", "targetAchievementRate", "gapIndex",
                                 "gapPercent", "completionRate", "evidenceCoverage", "weight",
                                 "businessImportance", "riskUrgency", "priorityScore"))
        # _result_record emits integer zero for an unavailable currentIndex.
        if original.get("currentIndex") is not None:
            row = numbers(row, ("currentPercent",))
        for key in ("dimensionResults", "targetDimensionResults"):
            if key in row:
                row[key] = numbers(row[key], m.ELEMENT_KEYS)
        if "appliedCriticalRules" in row:
            row["appliedCriticalRules"] = [numbers(rule, ("beforeIndex", "afterIndex"))
                                           for rule in row["appliedCriticalRules"]]
        return row

    value = {key: result_row(rows) if key == "summary" else [result_row(row) for row in rows]
             for key, rows in fields.items()}
    return m._stable_hash(value, 32)


def _input_matches(detail, run):
    p, t = detail["project"], detail["template"]
    knowledge = p["knowledgeSnapshotId"]
    # Match calculate_maturity_assessment's input exactly. Revision,
    # display name and lastUpdatedAt are not inputs to this fingerprint.
    rows = detail.get("scoreEntries") or []
    entries = {m._text(row.get("scoreItemId")): row for row in rows if isinstance(row, dict)}
    if not entries or "" in entries or len(entries) != len(rows):
        return False
    if p["status"] not in w.LOCKED:
        entries = {key: {**row, "reviewElements": {}} for key, row in entries.items()}
    basis = {"projectId": p["id"], "templateSnapshotId": t["snapshotId"], "knowledgeSnapshotId": knowledge,
             "algorithmVersion": m.ALGORITHM_VERSION,
             "entries": [dict(row, lastUpdatedAt=None) for row in entries.values()]}
    fingerprint = m._stable_hash(basis, 32)
    return run.get("id") == "maturity-calc-" + fingerprint[:20] and run.get("inputHash") == fingerprint


def _locked_result_matches(detail, *, browser=False):
    """Verify the original calculation envelope without running the scoring engine."""
    p, t = detail["project"], detail["template"]
    result = detail.get("result")
    if not isinstance(result, dict) or not isinstance(t, dict):
        return False
    run, summary = result.get("calculationRun") or {}, result.get("summary") or {}
    knowledge = p.get("knowledgeSnapshotId")
    if (detail.get("resultStale") or p.get("resultStale") or result.get("ok") is not True
            or not isinstance(run, dict) or not isinstance(summary, dict)
            or run.get("status") != "formal" or summary.get("statisticsReady") is not True
            or summary.get("completionRate") != 100
            or not isinstance(knowledge, str) or knowledge.strip().casefold() in {"", "unknown", "未知", "none", "null"}
            or knowledge == t.get("id")
            or (knowledge == t.get("snapshotId") and not (browser and t.get("type") == "base"))
            or summary.get("id") != p["id"]
            or not p.get("templateSnapshotId") or t.get("snapshotId") != p["templateSnapshotId"]
            or not p.get("templateId") or t.get("id") != p["templateId"]
            or p.get("templateType") != t.get("type")):
        return False
    # Browser 2.1 stamps a wizard version on the project. Its actual scorer
    # and summary must still both name the exact supported algorithm.
    if p.get("algorithmVersion") != m.ALGORITHM_VERSION and not (
            browser and p.get("algorithmVersion") == "sapd-maturity-v2.1.0" and m.ALGORITHM_VERSION == "sapd-maturity-v2.2.0"):
        return False
    for owner in (run, summary):
        if (owner.get("templateSnapshotId") != t["snapshotId"] or owner.get("knowledgeSnapshotId") != knowledge
                or owner.get("algorithmVersion") != m.ALGORITHM_VERSION):
            return False
    for owner in (p, t):
        if any(owner[key] != knowledge for key in ("knowledgeSnapshotId", "knowledgeVersion", "knowledge_version")
               if key in owner):
            return False
    fields = ("summary", "categoryResults", "capabilityResults", "gapItems")
    if not _input_matches(detail, run) or not all(key in result for key in fields):
        return False
    values = {key: result[key] for key in fields}
    if run.get("resultHash") == m._stable_hash(values, 32):
        return True
    if not browser:
        return False
    try:
        return run.get("resultHash") == _browser_result_hash(values)
    except (TypeError, KeyError, AttributeError, OverflowError):
        return False


def _browser_history(detail):
    """Only uncompact rubric cells recorded on the same snapshot's owning L2."""
    p, t = detail["project"], detail["template"]
    if p["status"] not in w.LOCKED or not t.get("scoreItems") or not _locked_result_matches(detail, browser=True):
        return False
    try:
        return _restore_browser_criteria(t, detail["scoreEntries"], detail["result"]["capabilityResults"])
    except (KeyError, TypeError, AttributeError):
        return False


def _restore_browser_criteria(t, entries, calculated):
    caps = {row["id"]: row for row in t["capabilities"]}
    results = {row["id"]: row for row in calculated}
    if len(caps) != len(t["capabilities"]) or len(results) != len(calculated):
        return False
    item_ids = {item["id"] for item in t["scoreItems"]}
    if len(item_ids) != len(t["scoreItems"]) or len(entries) != len(item_ids) or {
            row.get("scoreItemId") for row in entries} != item_ids:
        return False
    restore = []
    for item in t["scoreItems"]:
        levels, version = item["allowedLevels"], item["rubricSourceVersion"]
        expected = {(dim, level) for dim in m.ELEMENT_KEYS for level in levels}
        if not expected or not version:
            return False

        def cells(rows):
            if len(rows) != len(expected):
                return None
            values = {(row["dimensionCode"], row["level"]): row["criteria"] for row in rows
                      if row["sourceVersion"] == version and row["sourceType"] == item["rubricSourceType"]
                      and m._text(row.get("criteria"))}
            return values if values.keys() == expected else None

        if item["rubricSourceType"] == "CAPABILITY_V1_6":
            cap, locked = caps[item["capabilityId"]], results[item["capabilityId"]]
            if any(owner["rubricSourceType"] != "CAPABILITY_V1_6" or owner["rubricSourceVersion"] != version
                   or owner["allowedLevels"] != levels for owner in (cap, locked)):
                return False
            rubric = cells(cap["rubricEntries"])
            if not rubric or cells(locked["rubricEntries"]) != rubric:
                return False
            if "assessmentRubricEntries" in item:
                if cells(item["assessmentRubricEntries"]) != rubric:
                    return False
            else:
                # The v2.1 writer deletes this exact field. Its generic
                # rubricEntries fallback cannot stand in for the owning L2.
                restore.append((item, cap["rubricEntries"]))
        elif not cells(item.get("assessmentRubricEntries") or item.get("rubricEntries") or []):
            return False
    for item, rubric in restore:
        item["assessmentRubricEntries"] = rubric
    return True


def _browser_import(db, raw):
    # A browser object has neither an independent earlier revision nor a
    # server-issued binding. Keep the full original separately from the UI projection.
    for pid, original in _browser(raw)[0].items():
        p = {key: original["project"][key] for key in (*w.INFO_FIELDS, "id", "status", "statusLabel", "updatedAt",
             "templateId", "templateType", "templateName", "templateSnapshotId", "templateWorkspace",
             "algorithmVersion", "knowledgeSnapshotId", "knowledgeVersion", "knowledge_version", "temporaryTrial")
             if key in original["project"]}
        p.update(revision=1, readOnly=True, browserArchive=True, legacyLocked=True, snapshotMissing=True,
                 migrationDiagnostic="浏览器单份记录没有独立原修订，只读保留，不能据此补发评估绑定。")
        db.execute("INSERT INTO browser_originals VALUES (?,?)", (pid, w.pack(original)))
        detail = {"project": p, "template": original.get("template") or {},
                  "scoreEntries": original.get("scoreEntries", []), "result": original.get("result"),
                  "resultStale": bool(original.get("resultStale") or original["project"].get("resultStale"))}
        if _browser_history(detail):
            p.update(snapshotMissing=False, migrationDiagnostic="按浏览器原快照只读查看。")
        elif p["status"] in w.LOCKED:
            p.update(migrationDiagnostic="原模板、知识版本、输入或结果无法核对，或结果已失效。请查阅原件。")
        blob = w.pack(detail)
        db.execute("INSERT INTO revisions VALUES (?,1,?)", (pid, blob))
        db.execute("INSERT INTO records VALUES (?,1,?,?)", (pid, blob, json.dumps(w.overview(detail))))


def _diagnose(db, d):
    p, template = d["project"], d.get("template") or {}
    if p.get("snapshotMissing"):
        return p.get("migrationDiagnostic") or "缺少原模板快照。"
    if p.get("browserArchive"):
        require(not p.get("binding") and p.get("legacyLocked") and db.execute(
            "SELECT 1 FROM browser_originals WHERE id=?", (p["id"],)).fetchone()
            and _browser_history(d), "浏览器原记录不足以显示锁定结论。")
        return
    if p.get("previousProjectId"):
        previous = w._read(db, p["previousProjectId"], p["previousRevision"])
        require(previous["project"]["status"] in w.LOCKED, "复评引用的原修订未锁定。")
    if w._unbound_assessment(d):
        w._original_basis(db, d)
    if p["status"] == "draft":
        require(not p.get("binding") and not d.get("scoreEntries"), "草稿含已有评分。")
        return
    require(template and d.get("contentKey") and p.get("templateId") == template["id"], "原模板身份缺失。")
    if p.get("binding") or p["status"] in w.LOCKED or p["status"] == "template_ready":
        require(p["templateSnapshotId"] == template["snapshotId"] and p["templateType"] == template["type"],
                "原模板版本不一致。")
        if p.get("binding") or p["status"] == "template_ready":
            require(p.get("versionId") and p.get("semantics") == w.digest(m._template_semantics(template)),
                    "原版本或评估口径不一致。")
        if not p.get("templateWorkspace"):
            require(p["algorithmVersion"] == m.ALGORITHM_VERSION and d.get("result", {}).get("ok"),
                    "原结果或计分版本不可用。")
            rows = d["scoreEntries"]
            ids = {r["scoreItemId"] for r in rows}
            require(ids == {i["id"] for i in template["scoreItems"]} and len(ids) == len(rows) == len(template["scoreItems"]),
                    "评估点与原模板不一致。")
            if p.get("binding") and not p.get("resumedFrom"):
                require(all(row.get("instanceId") == w.digest([p["id"], p["binding"], row["scoreItemId"]])[:28]
                            for row in rows), "评分实例不属于项目的原始绑定。")
            if p["status"] in w.LOCKED:
                require(_locked_result_matches(d), "原知识版本、输入或锁定结果无法核对，或结果已失效。")
                return
            result = d["result"]
            run = result["calculationRun"]
            require(not d.get("resultStale") and not p.get("resultStale") and _input_matches(d, run),
                    "原在评项目的评分输入与试算快照不符，请先核对原记录。")
            require(run["knowledgeSnapshotId"] == p["knowledgeSnapshotId"], "原知识版本与结果不一致。")
            require(run["templateSnapshotId"] == p["templateSnapshotId"] and run["algorithmVersion"] == p["algorithmVersion"]
                    and run["resultHash"] == m._stable_hash({k: result[k] for k in (
                        "summary", "categoryResults", "capabilityResults", "gapItems")}, 32), "原结果快照身份不一致。")
    if p.get("binding"):
        require(p["status"] in w.LOCKED | w.ACTIVE and not p.get("templateWorkspace"), "绑定与项目状态冲突。")


def _audit(db, root, files):
    candidate = db.execute("PRAGMA user_version").fetchone()[0] == 2
    holds, projects, bindings = {}, {}, {}
    for pid, rev, blob, summary in db.execute("SELECT * FROM records"):
        d = w._read(db, pid)
        p = d["project"]
        require(pid not in w.SEEDS and p["id"] == pid and p["status"] in w.LABELS
                and type(rev) is int and p["revision"] == rev and rev > 0, "项目标识、状态或修订不明。")
        require(db.execute("SELECT rev, body FROM revisions WHERE id=? ORDER BY rev DESC LIMIT 1",
                           (pid,)).fetchone() == (rev, blob), "项目与最后修订不一致。")
        if p.get("binding"):
            require(bindings.setdefault(p["binding"], pid) == pid, "项目间绑定冲突。")
        projects[pid] = d
        try:
            reason = _diagnose(db, d)
        except (KeyError, TypeError, AttributeError, ValueError) as exc:
            reason = str(exc) if isinstance(exc, ValueError) else "缺少原版本或评估依据。"
        actual, expected = json.loads(summary), w.overview(d)
        if reason:
            holds[pid] = (rev, reason)
            if not candidate:
                # Legacy summaries can still advertise a result now on hold.
                # Compare ownership and status, never trust the stale grade.
                for field in ("completionRate", "progress", "resultReady", "currentLevel", "currentIndex"):
                    actual[field] = expected[field]
        require(actual == expected, "项目摘要与修订不一致。")
    for pid, rev, body in db.execute("SELECT * FROM revisions"):
        p = w.unpack(body)["project"]
        require(pid in projects and pid == p["id"] and type(rev) is int and rev > 0
                and type(p["revision"]) is int and rev == p["revision"], "历史修订身份冲突。")
    for receipt, in db.execute("SELECT receipt FROM requests"):
        pid, rev = w.unpack(receipt)
        require(db.execute("SELECT 1 FROM revisions WHERE id=? AND rev=?", (pid, rev)).fetchone(),
                "请求回执缺少对应修订。")
    found = set()
    for pid, edition, fp, body in db.execute("SELECT * FROM reports"):
        job = w.unpack(body)
        require(pid in projects and job["projectId"] == pid and job["edition"] == edition
                and fp == w.digest([pid, job["basis"], edition]) and job["artifactId"] == "maturity-report-" + fp
                and job["state"] in {"ready", "pending", "superseded"}, "报告版次或归属冲突。")
        name = job["artifactId"]
        if job["state"] == "ready" or name + "/report.json" in files:
            report = w._report_read(root, job)
            require(report["contentHash"] == fp and report["edition"] == edition
                    and report["persistence"]["projectId"] == pid and report["id"] == job["reportId"],
                    "报告文件与项目登记不一致。")
            found.add(name)
    require(found == {key.split("/")[0] for key in files if "/" in key}, "包含未登记的报告目录。")
    for pid, d in projects.items():
        job = d.get("currentReport")
        if job:
            require(job["projectId"] == pid and job["state"] == "ready" and job in w._reports(db, pid),
                    "当前报告不属于所选项目。")
    return {"records": len(projects), "reports": len(found), "bindings": len(bindings),
            "revisions": db.execute("SELECT count(*) FROM revisions").fetchone()[0],
            "holds": {pid: reason for pid, (_, reason) in holds.items()}}, holds


def _inspect(source):
    return _inspect_data(_path(source))


def _inspect_data(source):
    if source.is_file():
        require(source.suffix == ".json", "浏览器导出副本应为 JSON。")
        files = {BROWSER: _read(source)}
        kind, counts = "browser-2.1", _browser(files[BROWSER])[1]
    else:
        files = _files(source, w.DATABASE)
        with _offline(files[w.DATABASE]) as db:
            counts = _audit(db, source, files)[0]
        kind = "workspace-v1"
    return {"format": kind, "sourceHash": _fingerprint(files), **counts}, files


def preflight(source):
    return {"state": "checked", **_inspect(source)[0]}


@contextmanager
def _lock(root, *, exclusive):
    # Lock the directory itself. A crashed process cannot leave a stale lock file.
    import fcntl
    descriptor = os.open(_path(root), os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        fcntl.flock(descriptor, (fcntl.LOCK_EX if exclusive else fcntl.LOCK_SH) | fcntl.LOCK_NB)
        require(os.path.samestat(root.lstat(), os.fstat(descriptor)), "演练目录已发生变化。")
        yield
    finally:
        os.close(descriptor)


def _sync(folder):
    if os.name == "nt":
        return  # File data is flushed individually. Directory descriptors are POSIX-only.
    descriptor = os.open(folder, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        os.fsync(descriptor)
    finally:
        os.close(descriptor)


def _publish(stage, dest):
    _sync(stage)
    require(not os.path.lexists(dest), "拒绝覆盖既有目录。")
    stage.rename(dest)
    _sync(dest.parent)


def _stage(root, files):
    stage = Path(tempfile.mkdtemp(prefix=".partial-", dir=root))
    for name, data in files.items():
        path = stage / name
        require(stage in path.parents and ".." not in path.parts, "副本内文件路径无效。")
        if path.parent != stage:
            path.parent.mkdir(mode=0o700, exist_ok=True)
        with path.open("xb") as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
    for folder in {path.parent for path in stage.glob("*/*")}:
        _sync(folder)
    return stage


def _plan(root, expect=None, *, create=False):
    root = _path(root)
    require(root.is_dir() and root.stat().st_uid == os.getuid() and not root.stat().st_mode & 0o022,
            "演练目录须归当前用户且不允许其他用户写入。")
    if create and not any(root.iterdir()):
        (root / (MARK + "-" + expect)).mkdir(mode=0o700)
        _sync(root)
    keys = []
    for path in root.iterdir():
        require(not path.is_symlink() and path.is_dir(), "演练目录含未知文件或符号链接。")
        if path.name.startswith(MARK + "-"):
            keys.append(path.name[len(MARK) + 1:])
            require(not any(path.iterdir()), "演练标记已改变。")
        else:
            require(path.name in {"backup", "candidate", "restored"}
                    or re.fullmatch(r"\.partial-[a-z0-9_]{8}", path.name), "演练目录含未知内容。")
    require(len(keys) == 1 and HASH.fullmatch(keys[0]) and (expect is None or keys[0] == expect),
            "演练目录不属于本次预检。")
    return keys[0]


def _backup(root, expect):
    folder = root / "backup"
    require(folder.is_dir() and not folder.is_symlink(), "未找到已完成备份，请按原指纹重新执行 upgrade。")
    if (folder / BROWSER).exists():
        require({p.name for p in folder.iterdir()} == {BROWSER}, "浏览器备份含未知内容。")
        folder = folder / BROWSER
    info, files = _inspect(folder)
    require(info["sourceHash"] == expect, "备份指纹不符，停止恢复。")
    return info, files


def _retained_history(db, previous):
    # Revisions, receipts, export registrations and template bodies are append-only.
    for table, key in (("revisions", "id=? AND rev=?"), ("objects", "hash=?"),
                       ("requests", "key=?"), ("exports", "hash=? AND id=? AND binding=?"),
                       ("retired", "id=?")):
        for row in previous.execute("SELECT * FROM " + table):
            require(db.execute("SELECT * FROM " + table + " WHERE " + key, row[:key.count("?")]).fetchone() == row,
                    "旧修订、模板或请求登记与备份不一致。")
    # Pending publications can legitimately complete or become superseded.
    for row in previous.execute("SELECT * FROM reports"):
        if w.unpack(row[3])["state"] == "ready":
            require(db.execute("SELECT * FROM reports WHERE id=? AND edition=?", row[:2]).fetchone() == row,
                    "已发布报告登记与备份不一致。")


def _recheck(db, root, files, original):
    counts, holds = _audit(db, root, files)
    recorded = {pid: rev for pid, rev in db.execute("SELECT id, rev FROM migration_holds")}
    require({pid: rev for pid, (rev, _) in holds.items()} == recorded, "只读保护清单不一致。")
    if BROWSER in original:
        prior = _browser(original[BROWSER])[0]
        require({pid: w.unpack(body) for pid, body in db.execute("SELECT * FROM browser_originals")} == prior,
                "浏览器历史原件与备份不一致。")
        for pid in prior:
            p = w._read(db, pid)["project"]
            require(p.get("browserArchive") and p.get("readOnly") and p.get("legacyLocked")
                    and not p.get("binding") and not p.get("deleted") and p["revision"] == 1,
                    "浏览器历史项目的只读状态或身份已变化。")
    else:
        # Reopening after legitimate new edits must still prove retention of every old revision.
        with _offline(original[w.DATABASE]) as previous:
            _retained_history(db, previous)
        require(all(files.get(name) == data for name, data in original.items() if "/" in name),
                "原报告文件与备份不一致。")
    return counts


def _candidate_info(folder, expect, original):
    files = _files(folder, DATABASE)
    with _offline(files[DATABASE], expect) as db:
        return _recheck(db, folder, files, original)


def _build(root, info, original):
    stage = _prepare_v2(root, info, original)
    counts = _candidate_info(stage, info["sourceHash"], original)
    _publish(stage, root / "candidate")
    return counts


def _prepare_v2(root, info, original):
    expect = info["sourceHash"]
    files = {DATABASE if k == w.DATABASE else k: v for k, v in original.items() if k != BROWSER}
    stage = _stage(root, files)
    with closing(sqlite3.connect(stage / DATABASE)) as db:
        db.execute("PRAGMA trusted_schema=OFF")
        db.executescript("BEGIN IMMEDIATE;\n" + w.WORKSPACE_SCHEMA + SCHEMA)
        db.execute("INSERT INTO upgrade_origin VALUES (?,?,?)", (expect, info["format"], w.now()))
        if BROWSER in original:
            _browser_import(db, original[BROWSER])
        _, holds = _audit(db, stage, files)
        db.executemany("INSERT INTO migration_holds VALUES (?,?,?)",
                       ((pid, rev, reason) for pid, (rev, reason) in holds.items()))
        db.execute(f"PRAGMA application_id={APPLICATION}")
        db.execute("PRAGMA user_version=2")
        # Only the candidate's derived index changes. Old revision bytes and
        # raw browser archives remain available through original_record.
        for pid in holds:
            summary = w.overview(w._read(db, pid))
            db.execute("UPDATE records SET summary=? WHERE id=?", (json.dumps(summary, ensure_ascii=False), pid))
        db.commit()
    return stage


def _run(root, expect, operation, source=None):
    require(HASH.fullmatch(expect), "请核对预检返回的完整 sourceHash。")
    root = _path(root)
    require(not w.protected_upgrade_path(root), "演练目标不得嵌入其他演练的备份、候选或回退目录。")
    if source is not None:
        source = _path(source)
        require(source != root and source not in root.parents and root not in source.parents,
                "原件与演练目录必须互相独立。")
        checked, files = _inspect(source)
        require(checked["sourceHash"] == expect, "预检后原件已变化，请重新核对。")
        root.mkdir(exist_ok=True, mode=0o700)
    with _lock(root, exclusive=True):
        _plan(root, expect, create=source is not None)
        if source is not None and not (root / "backup").exists():
            stage = _stage(root, files)
            require(_fingerprint(_files(stage, w.DATABASE) if w.DATABASE in files else {BROWSER: _read(stage / BROWSER)})
                    == expect == _inspect(source)[0]["sourceHash"], "备份或原件已变化。")
            _publish(stage, root / "backup")
        info, original = _backup(root, expect)
        candidate, restored = root / "candidate", root / "restored"
        common = {"target": str(root), "sourceHash": expect, "format": info["format"]}
        if operation == "rollback" or restored.exists():
            require(operation in {"verify", "rollback"}, "此轮已回退，请在独立新目录发起下一轮演练。")
            repeated = restored.exists()
            if not repeated:
                stage = _stage(root, original)
                restored_info = _inspect(stage / BROWSER if BROWSER in original else stage)[0]
                require(restored_info["sourceHash"] == expect, "回退副本不一致。")
                _publish(stage, restored)
            path = restored / BROWSER if BROWSER in original else restored
            current = _inspect(path)[0]
            require(current["sourceHash"] == expect, "已回退副本与备份不同，保留后续修改，拒绝覆盖。")
            return {**common, "state": "restored", "restored": str(path), "repeated": repeated}
        repeated = candidate.exists()
        if repeated:
            counts = _candidate_info(candidate, expect, original)
        else:
            require(operation != "verify", "候选尚未就绪，请执行 resume。")
            counts = _build(root, info, original)
        return {**common, "state": "ready", "schemaVersion": 2, "candidate": str(candidate),
                "repeated": repeated, **counts}


def upgrade(source, target, expect):
    return _run(target, expect, "upgrade", source)


def resume(target, expect):
    return _run(target, expect, "resume")


def verify(target, expect):
    return _run(target, expect, "verify")


def rollback(target, expect):
    return _run(target, expect, "rollback")


def candidate_root(root):
    _plan(root)
    require(not (root / "restored").exists() and (root / "backup").is_dir(),
            "本轮已回退或没有备份，禁止挂载候选。")
    folder = root / "candidate"
    require(folder.is_dir(), "迁入尚未完成，不能打开候选。")
    _regular(folder / DATABASE)
    for path in folder.iterdir():
        require(not path.is_symlink(), "候选目录不允许符号链接。")
        if path.name in {DATABASE, DATABASE + "-journal"}:
            _regular(path)
        else:
            require(path.is_dir() and (ARTIFACT.fullmatch(path.name) or path.name.startswith("tmp")),
                    "候选目录含未知内容。")
    return folder


@contextmanager
def candidate_transaction(root, folder):
    with _lock(root, exclusive=False):
        require(folder == candidate_root(root), "工作区与演练目标不一致。")
        source = _plan(root)
        backup = root / "backup"
        if (backup / BROWSER).is_file():
            require({p.name for p in backup.iterdir()} == {BROWSER}, "浏览器备份含未知内容。")
            fingerprint = _fingerprint({BROWSER: _read(backup / BROWSER)})
        else:
            fingerprint = _fingerprint(_files(backup, w.DATABASE))
        require(fingerprint == source, "升级备份已变化，停止写入。")
        with closing(sqlite3.connect((folder / DATABASE).as_uri() + "?mode=rw", uri=True, timeout=20)) as db:
            _check_db(db, source)
            db.execute("BEGIN IMMEDIATE")
            yield db
            db.commit()
