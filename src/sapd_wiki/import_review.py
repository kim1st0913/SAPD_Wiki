"""Build the same source-scoped change plan at staging and under the approval lock."""
from __future__ import annotations

import hashlib
import json
import sqlite3
import uuid
from dataclasses import dataclass, field
from typing import Any

from .candidates import item_key
from .paths import resolve_project_path
from .source_files import sha256_file


class ImportApprovalError(ValueError):
    def __init__(self, code: str, message: str) -> None:
        self.code = code
        super().__init__(f"{code}: {message}")


def canonical(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def digest(value: Any) -> str:
    return hashlib.sha256(canonical(value).encode("utf-8")).hexdigest()


def object_key(row: sqlite3.Row | dict) -> str:
    metadata = json.loads(row["metadata_json"] or "{}")
    return metadata.get("object_key") or item_key(row["type"], row["code"], row["title"])


def is_protected(row: sqlite3.Row | dict) -> bool:
    metadata = json.loads(row["metadata_json"] or "{}")
    return bool(
        metadata.get("manual_protected")
        or metadata.get("manual_override")
        or metadata.get("manual_edit")
        or metadata.get("source_mode") == "manual"
        or metadata.get("managed_by") == "manual"
        or ("confidence" in row.keys() and row["confidence"] == "manual")
    )


def _normalized(row: sqlite3.Row | dict) -> dict:
    result = dict(row)
    for name in ("metadata_json", "source_reference_json"):
        if result.get(name):
            result[name] = json.loads(result[name])
    return result


def snapshot(conn: sqlite3.Connection, kind: str, row: sqlite3.Row | dict) -> dict:
    result = _normalized(row)
    result["sources"] = [
        dict(ref) for ref in conn.execute(
            """SELECT refs.*, f.file_hash AS registered_hash, f.status AS source_status
               FROM source_references refs LEFT JOIN source_files f ON f.id=refs.source_file_id
               WHERE target_type=? AND target_id=? ORDER BY refs.id""",
            (kind, row["id"]),
        )
    ]
    return result


def stale_targets(
    conn: sqlite3.Connection, kind: str, source_id: str, sheets: set[str], current: set,
) -> list[sqlite3.Row]:
    """Only withdraw a target wholly owned by this source and these sheets."""
    if not source_id or not sheets:
        return []
    marks = ",".join("?" for _ in sheets)
    rows = conn.execute(
        f"""SELECT t.* FROM knowledge_{kind}s t
            JOIN (
                SELECT DISTINCT target_id FROM source_references
                WHERE target_type=? AND source_file_id=? AND source_sheet IN ({marks})
            ) scoped ON t.id=scoped.target_id
            WHERE NOT EXISTS (
                SELECT 1 FROM source_references r JOIN source_files f ON f.id=r.source_file_id
                WHERE r.target_type=? AND r.target_id=t.id AND (
                    (r.source_file_id=? AND (r.source_sheet IS NULL OR r.source_sheet NOT IN ({marks})))
                    OR (r.source_file_id!=? AND r.source_hash=f.file_hash)
                )
            ) ORDER BY t.id""",
        (kind, source_id, *sorted(sheets), kind, source_id, *sorted(sheets), source_id),
    )
    if kind == "item":
        return [r for r in rows if r["status"] == "active" and object_key(r) not in current]
    return [r for r in rows if edge(r) not in current]


def edge(row: sqlite3.Row | dict) -> tuple:
    return row["source_item_id"], row["relation_type"], row["target_item_id"]


@dataclass
class ReviewPlan:
    items: list[dict]
    relations: list[dict]
    item_ids: dict[str, str] = field(default_factory=dict)
    relation_ids: dict[str, str] = field(default_factory=dict)
    retire: dict[tuple[str, str], sqlite3.Row] = field(default_factory=dict)
    preview: dict = field(default_factory=dict)
    issues: list[dict] = field(default_factory=list)
    kept: dict[str, dict] = field(default_factory=dict)

    def issue(self, kind: str, staging_id: str, code: str, **details) -> None:
        self.issues.append(dict(kind=kind, staging_id=staging_id, code=code, **details))


def read_job(conn: sqlite3.Connection, job_id: str) -> sqlite3.Row:
    job = conn.execute(
        """SELECT j.*, f.file_hash, f.file_path AS source_file_path, f.status AS source_status
           FROM import_jobs j JOIN source_files f ON j.source_file_id=f.id WHERE j.id=?""",
        (job_id,),
    ).fetchone()
    if not job:
        raise ImportApprovalError("IMPORT_JOB_NOT_FOUND", f"Import job not found: {job_id}")
    status = job["status"]
    if status != "reviewing":
        code = {
            "approved": "IMPORT_ALREADY_APPROVED", "pending": "IMPORT_NOT_STAGED",
            "parsed": "IMPORT_NOT_STAGED",
        }.get(status, "IMPORT_JOB_CLOSED")
        raise ImportApprovalError(code, f"Import job {job_id} cannot be approved from status={status}")
    return job


def _build_plan(
    conn: sqlite3.Connection, job: sqlite3.Row, selected_sheets: list[str] | None,
    validations: list[dict], *, preparing: bool, revision: str, superseded: list[str],
) -> ReviewPlan:
    def rows(kind: str) -> list[dict]:
        return [dict(row) for row in conn.execute(
            f"SELECT * FROM staging_{kind}s WHERE import_job_id=? ORDER BY id", (job["id"],)
        )]

    plan = ReviewPlan(rows("item"), rows("relation"))
    sheets = {s.strip() for s in selected_sheets or [] if isinstance(s, str) and s.strip()}
    if not sheets:
        sheets = {
            ref["source_sheet"] for row in plan.items + plan.relations
            for ref in json.loads(row["source_reference_json"]) if ref.get("source_sheet")
        }
    if job["source_status"] != "active":
        plan.issue("item", job["id"], "SOURCE_INACTIVE")
    if job["error_json"]:
        try:
            errors = json.loads(job["error_json"])
        except ValueError:
            errors = job["error_json"]
        if errors:
            plan.issue("item", job["id"], "IMPORT_JOB_ERROR", errors=errors)
    for msg in validations:
        if msg.get("level") in ("blocking", "error"):
            plan.issue("item", job["id"], "VALIDATION_ERROR", validation=msg)

    staged_keys = {object_key(row) for row in plan.items}
    required_keys = staged_keys | {
        row[col] for row in plan.relations for col in ("source_item_key", "target_item_key")
    }
    by_key = {}
    item_rows = {}
    for item in conn.execute("SELECT * FROM knowledge_items ORDER BY id"):
        key = object_key(item)
        if key not in required_keys:
            continue
        if key in by_key:
            plan.issue("item", job["id"], "AMBIGUOUS_ITEM", key=key)
        by_key[key] = item
        item_rows[item["id"]] = item
        if key in staged_keys or item["status"] == "active":
            plan.item_ids[key] = item["id"]

    targets = {}
    def bind(kind: str, identity: str | tuple, current: sqlite3.Row | None,
             action: str, staged: dict | None = None) -> None:
        sid = staged["id"] if staged else f"{action}:{current['id']}"
        protected = current is not None and is_protected(current)
        state = snapshot(conn, kind, current) if current else None
        targets[sid] = {
            "kind": kind, "key": identity, "action": action,
            "id": current["id"] if current else None,
            "updated_at": current["updated_at"] if current else None,
            "digest": digest(state) if current else None,
        }
        if preparing and staged is not None:
            matched = current["id"] if current else None
            proposed = "conflict" if protected else action
            staged[f"matched_{kind}_id"] = matched
            staged["proposed_action"] = proposed
            conn.execute(
                f"UPDATE staging_{kind}s SET matched_{kind}_id=?, proposed_action=? WHERE id=?",
                (matched, proposed, sid),
            )
        if protected:
            plan.issue(kind, sid, "MANUAL_PROTECTED", action=action, before=state,
                       proposed=_normalized(staged) if staged else None)
        if staged is None:
            plan.retire[(kind, sid)] = current
            return
        if staged["validation_status"] == "error":
            plan.issue(kind, sid, "STAGING_ERROR", message=staged["validation_message"])
        if staged["proposed_action"] not in ("create", "update") and not protected:
            plan.issue(kind, sid, "UNRESOLVED_ACTION", action=staged["proposed_action"])

    for row in plan.items:
        key = object_key(row)
        match = by_key.get(key)
        bind("item", key, match, "update" if match else "create", row)

    # Use the directed endpoint pair and type. A label or source ID alone is ambiguous.
    existing = {}
    instance_targets = {}
    for rel in conn.execute("SELECT * FROM knowledge_relations ORDER BY id"):
        src, kind, dst = edge(rel)
        if src not in item_rows:
            continue
        if kind == "instance_of":
            instance_targets.setdefault(src, []).append(dst)
        if dst in item_rows:
            existing.setdefault(edge(rel), []).append(rel)
    current_edges = set()
    for row in plan.relations:
        src, kind, dst = row["source_item_key"], row["relation_type"], row["target_item_key"]
        id_pair = (plan.item_ids.get(src), kind, plan.item_ids.get(dst))
        current_edges.add(id_pair)
        matches = existing.get(id_pair, [])
        if len(matches) > 1:
            plan.issue("relation", row["id"], "AMBIGUOUS_RELATION", key=[src, kind, dst])
        if matches:
            plan.relation_ids[row["id"]] = matches[0]["id"]
        bind("relation", (src, kind, dst), matches[0] if matches else None,
             "update" if matches else "create", row)
        if any(key not in staged_keys and key not in plan.item_ids for key in (src, dst)):
            plan.issue("relation", row["id"], "UNRESOLVED_ENDPOINT", key=[src, kind, dst])
        if kind == "instance_of":
            targets_for_src = instance_targets.setdefault(id_pair[0] or src, [])
            target = id_pair[2] or dst
            if targets_for_src and targets_for_src != [target]:
                plan.issue("relation", row["id"], "INSTANCE_OF_CONFLICT", key=[src, kind, dst])
            if not targets_for_src:
                targets_for_src.append(target)

    if job["source_file_path"]:
        for kind, current in (("item", staged_keys), ("relation", current_edges)):
            for row in stale_targets(conn, kind, job["source_file_id"], sheets, current):
                if kind == "item":
                    bind(kind, object_key(row), row, "deprecate")
                else:
                    bind(kind, edge(row), row, "delete")

    # Stale relationships and referenced existing objects also bind both endpoints,
    # including the absence of any endpoint in the formal database at preview time.
    endpoint_ids = set(plan.item_ids.values())
    for (kind, _), row in plan.retire.items():
        if kind == "relation":
            endpoint_ids.update((row["source_item_id"], row["target_item_id"]))
    already_bound = {t["id"] for t in targets.values() if t["kind"] == "item"}
    for target_id in sorted(endpoint_ids - already_bound):
        row = item_rows.get(target_id) or conn.execute(
            "SELECT * FROM knowledge_items WHERE id=?", (target_id,)
        ).fetchone()
        targets[f"endpoint:{target_id}"] = {
            "kind": "item", "id": target_id, "action": "endpoint",
            "digest": digest(snapshot(conn, "item", row)) if row else None,
        }
    source = {
        "id": job["source_file_id"], "file_hash": job["file_hash"],
        "path": job["source_file_path"], "status": job["source_status"],
    }
    # Registration can refer to a canonical copy that has since moved. Bind
    # actual bytes when present and detect changes or disappearance after review.
    source_path = resolve_project_path(job["source_file_path"])
    if len(job["file_hash"]) == 64 and source_path.is_file():
        source["observed_sha256"] = sha256_file(source_path)
        if source["observed_sha256"] != job["file_hash"]:
            plan.issue("item", job["id"], "SOURCE_MISMATCH")
    preview = {
        "version": 2, "revision": revision, "job_id": job["id"], "source": source,
        "selected_sheets": sorted(sheets), "targets": targets,
        "stage_digest": digest([[_normalized(row) for row in plan.items + plan.relations], validations]),
        "issues": plan.issues.copy(), "superseded_decisions": superseded,
    }
    plan.preview = {**preview, "digest": digest(preview)}
    return plan


def prepare_review(
    conn: sqlite3.Connection, job_id: str, selected_sheets: list[str] | None, validations: list[dict],
) -> dict:
    job = read_job(conn, job_id)
    previous = json.loads(job["summary_json"] or "{}")
    superseded = [r["id"] for r in conn.execute(
        "SELECT id FROM review_decisions WHERE import_job_id=? ORDER BY id", (job_id,)
    )]
    return _build_plan(
        conn, job, selected_sheets if selected_sheets is not None else previous.get("selected_sheets"),
        validations, preparing=True, revision=str(uuid.uuid4()), superseded=superseded,
    ).preview


def review_decisions(conn: sqlite3.Connection, job_id: str, preview: dict) -> list[dict]:
    superseded = set(preview.get("superseded_decisions", []))
    return [dict(row) for row in conn.execute(
        "SELECT * FROM review_decisions WHERE import_job_id=? ORDER BY rowid", (job_id,)
    ) if row["id"] not in superseded]


def decision_note(decision: dict) -> dict:
    try:
        data = json.loads(decision["note"] or "{}")
    except ValueError:
        return {}
    return data if isinstance(data, dict) else {}


def preservation_binding(preview: dict, sid: str) -> dict:
    target = preview["targets"][sid]
    return {
        "preview_digest": preview["digest"], "staging_id": sid, "kind": target["kind"],
        "target_id": target["id"], "target_digest": target["digest"], "action": target["action"],
    }


def valid_preservation(note: dict, preview: dict, issue: dict) -> bool:
    if not all(isinstance(note.get(k), str) and note[k].strip() for k in ("reviewer", "reason")):
        return False
    if preview.get("version") == 1:  # Preserve already approved historical receipts.
        return note.get("preview_digest") == preview.get("digest") and note.get("action") == issue["action"]
    sid = issue["staging_id"]
    if preview.get("version") != 2 or sid not in preview.get("targets", {}):
        return False
    binding = preservation_binding(preview, sid)
    return (binding["kind"] == issue["kind"] and binding["action"] == issue["action"]
            and all(note.get(k) == v for k, v in binding.items()))


def checked_plan(conn: sqlite3.Connection, job: sqlite3.Row) -> ReviewPlan:
    summary = json.loads(job["summary_json"] or "{}")
    stage = summary.get("stage_summary", {})
    expected = stage.get("review_preview") or {}
    plan = _build_plan(
        conn, job, summary.get("selected_sheets"), stage.get("validations", []),
        preparing=False, revision=expected.get("revision", ""),
        superseded=expected.get("superseded_decisions", []),
    )
    if not expected.get("digest") or not expected.get("revision"):
        plan.issue("item", job["id"], "PREVIEW_REQUIRED")
    elif canonical(expected) != canonical(plan.preview):
        changed = sorted(
            sid for sid in set(expected.get("targets", {})) | set(plan.preview["targets"])
            if canonical(expected.get("targets", {}).get(sid)) != canonical(plan.preview["targets"].get(sid))
        )
        plan.issue("item", job["id"], "PREVIEW_DRIFT", changed_targets=changed,
                   expected=expected["digest"], actual=plan.preview["digest"],
                   preview_version=expected.get("version"), required_version=plan.preview["version"])
    declared = summary.get("source_file", {})
    if any(declared.get(k, v) != v for k, v in (
        ("id", job["source_file_id"]), ("file_hash", job["file_hash"]),
    )):
        plan.issue("item", job["id"], "SOURCE_MISMATCH")

    protected = {i["staging_id"]: i for i in plan.issues if i["code"] == "MANUAL_PROTECTED"}
    for decision in review_decisions(conn, job["id"], expected):
        sid = decision["staging_id"]
        note = decision_note(decision)
        if decision["decision"] == "keep_manual" and sid in protected and (
            sid not in plan.kept and protected[sid]["kind"] == decision["staging_type"]
            and valid_preservation(note, plan.preview, protected[sid])
        ):
            plan.kept[sid] = {**note, "decided_at": decision["decided_at"]}
        elif (decision["decision"] == "needs_fix" and sid in protected
              and canonical(note) == canonical(protected[sid])):
            plan.kept.pop(sid, None)
        else:
            plan.issue(decision["staging_type"], sid, "UNRESOLVED_DECISION", decision_id=decision["id"])
    plan.issues = [i for i in plan.issues if not (
        i["code"] == "MANUAL_PROTECTED" and i["staging_id"] in plan.kept
    )]
    # A protected endpoint may be retained. Until the preservation decisions
    # are complete there is no final retirement set to validate or record.
    if not plan.issues:
        _check_dependencies(conn, plan)
    return plan


def _check_dependencies(conn: sqlite3.Connection, plan: ReviewPlan) -> None:
    retired = {row["id"] for (kind, sid), row in plan.retire.items()
               if kind == "item" and sid not in plan.kept}
    deleted_relations = {row["id"] for (kind, sid), row in plan.retire.items()
                         if kind == "relation" and sid not in plan.kept}
    for row in plan.items:
        if row["id"] in plan.kept:
            item_id = plan.item_ids[object_key(row)]
            if conn.execute("SELECT status FROM knowledge_items WHERE id=?", (item_id,)).fetchone()[0] != "active":
                retired.add(item_id)
    for rel in plan.relations:
        if any(plan.item_ids.get(rel[col]) in retired for col in ("source_item_key", "target_item_key")):
            plan.issue("relation", rel["id"], "ENDPOINT_RETIRING")
    if retired:
        for row in conn.execute("SELECT id,source_item_id,target_item_id FROM knowledge_relations"):
            if row["id"] not in deleted_relations and (row["source_item_id"] in retired or row["target_item_id"] in retired):
                plan.issue("relation", row["id"], "DEPENDENT_RELATION")
        for row in conn.execute("SELECT id,parent_id FROM knowledge_items WHERE status='active' AND parent_id IS NOT NULL"):
            if row["id"] not in retired and row["parent_id"] in retired:
                plan.issue("item", row["id"], "DEPENDENT_CHILD")


def keep_manual(
    conn: sqlite3.Connection, job_id: str, *, staging_id: str, preview_digest: str,
    reviewer: str, reason: str,
) -> None:
    """Record an explicit preservation decision. No override command is supported."""
    if conn.in_transaction:
        raise RuntimeError("IMPORT_TRANSACTION_NOT_CLEAN")
    if not reviewer.strip() or not reason.strip():
        raise ValueError("裁定人和依据不能为空")
    with conn:
        conn.execute("BEGIN IMMEDIATE")
        plan = checked_plan(conn, read_job(conn, job_id))
        if preview_digest != plan.preview["digest"] or any(
            issue["code"] in {"PREVIEW_REQUIRED", "PREVIEW_DRIFT", "SOURCE_MISMATCH"}
            for issue in plan.issues
        ):
            raise ImportApprovalError("IMPORT_PREVIEW_DRIFT", "请重新预览后再裁定")
        if staging_id in plan.kept:
            return
        issue = next((i for i in plan.issues if i["staging_id"] == staging_id
                      and i["code"] == "MANUAL_PROTECTED"), None)
        if not issue:
            raise ImportApprovalError("IMPORT_NOT_PROTECTED", "未找到对应的受保护目标")
        note = canonical({**preservation_binding(plan.preview, staging_id),
                          "reviewer": reviewer.strip(), "reason": reason.strip()})
        conn.execute(
            """INSERT INTO review_decisions(id,import_job_id,staging_type,staging_id,decision,note)
               VALUES (?,?,?,?,'keep_manual',?)""",
            (str(uuid.uuid4()), job_id, issue["kind"], staging_id, note),
        )
