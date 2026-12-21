from __future__ import annotations

import hashlib
import json
import re
import sqlite3
import uuid
from dataclasses import dataclass
from typing import Any

from .import_review import (
    ImportApprovalError, canonical, checked_plan, is_protected, object_key, read_job,
    snapshot, stale_targets,
)


@dataclass(frozen=True)
class ApproveSummary:
    import_job_id: str
    items_created: int
    items_updated: int
    items_deprecated: int
    relations_created: int
    relations_deleted: int
    source_references_created: int
    source_references_reused: int
    warnings: list[str]

    def to_dict(self) -> dict[str, Any]:
        return {
            "import_job_id": self.import_job_id,
            "items_created": self.items_created,
            "items_updated": self.items_updated,
            "items_deprecated": self.items_deprecated,
            "relations_created": self.relations_created,
            "relations_deleted": self.relations_deleted,
            "source_references_created": self.source_references_created,
            "source_references_reused": self.source_references_reused,
            "warnings": self.warnings,
        }


def _loads(value: str | None, default: Any) -> Any:
    if not value:
        return default
    return json.loads(value)


def _dumps(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True)


def _stable_slug(raw: Any, fallback_prefix: str) -> str:
    value = str(raw or "").strip()
    if (
        value
        and re.match(r"^[A-Za-z0-9][A-Za-z0-9._:#/-]*$", value)
        and not re.search(r"\s", value)
    ):
        return value
    digest = hashlib.sha256((value or fallback_prefix).encode("utf-8")).hexdigest()[:16]
    prefix = re.sub(
        r"[^A-Za-z0-9._:#/-]+",
        "-",
        str(fallback_prefix or "object"),
    ).strip("-") or "object"
    return f"{prefix}:hash:{digest}"


def _public_id(prefix: str, stable_ref: str) -> str:
    digest = hashlib.sha256(stable_ref.encode("utf-8")).hexdigest()[:16]
    return f"{prefix}_{digest}"


def _stable_identity_enabled(conn: sqlite3.Connection, table: str) -> bool:
    required = {"stable_key", "stable_ref", "public_id"}
    columns = {
        row["name"]
        for row in conn.execute(f"PRAGMA table_info({table})").fetchall()
    }
    available = required & columns
    if not available:
        return False
    if available != required:
        missing = ", ".join(sorted(required - available))
        raise ValueError(f"STABLE_IDENTITY_SCHEMA_INCOMPLETE: {table} missing {missing}")
    return True


def _item_stable_identity(row: sqlite3.Row, metadata: dict[str, Any]) -> tuple[str, str, str]:
    item_type = row["type"] or "knowledge_item"
    raw_key = (
        metadata.get("stable_key")
        or metadata.get("object_key")
        or row["code"]
        or row["title"]
        or row["id"]
    )
    stable_key = _stable_slug(raw_key, item_type)
    stable_ref = f"base:{item_type}:{stable_key}"
    return stable_key, stable_ref, _public_id("ki", stable_ref)


def _relation_stable_identity(
    row: sqlite3.Row,
    metadata: dict[str, Any],
    *,
    source_item_id: str,
    target_item_id: str,
) -> tuple[str, str, str]:
    relation_type = row["relation_type"] or "relation"
    raw_key = (
        metadata.get("stable_key")
        or metadata.get("relation_key")
        or f"{source_item_id}:{relation_type}:{target_item_id}"
    )
    stable_key = _stable_slug(raw_key, relation_type)
    stable_ref = f"base_relation:{relation_type}:{stable_key}"
    return stable_key, stable_ref, _public_id("kr", stable_ref)


def _existing_relation_for_upsert(
    conn: sqlite3.Connection,
    *,
    source_item_id: str,
    target_item_id: str,
    relation_type: str,
) -> str | None:
    if relation_type == "instance_of":
        rows = conn.execute(
            """
            SELECT id, target_item_id
            FROM knowledge_relations
            WHERE source_item_id = ? AND relation_type = ?
            """,
            (source_item_id, relation_type),
        ).fetchall()
        if len(rows) > 1:
            raise ValueError(
                f"instance_of 来源端存在多重关系：source_item_id={source_item_id}"
            )
        if rows and rows[0]["target_item_id"] != target_item_id:
            raise ValueError(
                "instance_of 目标变更必须停止并人工裁定："
                f"source_item_id={source_item_id}, "
                f"existing_target_item_id={rows[0]['target_item_id']}, "
                f"requested_target_item_id={target_item_id}"
            )
        return rows[0]["id"] if rows else None

    row = conn.execute(
        """
        SELECT id FROM knowledge_relations
        WHERE source_item_id = ? AND target_item_id = ? AND relation_type = ?
        LIMIT 1
        """,
        (source_item_id, target_item_id, relation_type),
    ).fetchone()
    return row["id"] if row else None


def _write_source_refs(
    conn: sqlite3.Connection,
    *,
    target_type: str,
    target_id: str,
    source_file_id: str,
    source_hash: str,
    source_refs: list[dict[str, Any]],
) -> tuple[int, int]:
    created = 0
    reused = 0
    for source in source_refs:
        values = (
            target_type,
            target_id,
            source_file_id,
            source.get("source_sheet"),
            source.get("source_row"),
            source.get("source_column"),
            source.get("source_cell"),
            source.get("raw_value"),
            source_hash,
        )
        existing = conn.execute(
            """
            SELECT id
            FROM source_references
            WHERE target_type = ?
              AND target_id = ?
              AND source_file_id = ?
              AND source_sheet IS ?
              AND source_row IS ?
              AND source_column IS ?
              AND source_cell IS ?
              AND raw_value IS ?
              AND source_hash = ?
            LIMIT 1
            """,
            values,
        ).fetchone()
        if existing:
            reused += 1
            continue
        conn.execute(
            """
            INSERT INTO source_references (
              id, target_type, target_id, source_file_id, source_sheet, source_row,
              source_column, source_cell, raw_value, source_hash
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                str(uuid.uuid4()),
                *values,
            ),
        )
        created += 1
    return created, reused


def _record_review_decision(
    conn: sqlite3.Connection,
    *,
    import_job_id: str,
    staging_type: str,
    staging_id: str,
    decision: str = "approve",
    note: str | None = None,
) -> None:
    existing = conn.execute(
        """
        SELECT id FROM review_decisions
        WHERE import_job_id = ? AND staging_type = ? AND staging_id = ? AND decision = ?
          AND note IS ?
        LIMIT 1
        """,
        (import_job_id, staging_type, staging_id, decision, note),
    ).fetchone()
    if existing:
        return
    conn.execute(
        """
        INSERT INTO review_decisions (id, import_job_id, staging_type, staging_id, decision, note)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (str(uuid.uuid4()), import_job_id, staging_type, staging_id, decision, note),
    )


def _record_change(
    conn: sqlite3.Connection, job_id: str, kind: str, target_id: str, action: str,
    before: dict | None, *, staging_id: str | None = None, reason: dict | None = None,
) -> None:
    current = conn.execute(f"SELECT * FROM knowledge_{kind}s WHERE id=?", (target_id,)).fetchone()
    after = snapshot(conn, kind, current) if current else None
    if after is not None:
        if staging_id:
            after[f"staging_{kind}_id"] = staging_id
        if reason:
            after.update(reason)
    elif before is not None and reason:
        before.update(reason)
    # The existing schema uses deprecate for both soft retirement and physical
    # withdrawal. A null after-image explicitly distinguishes a deleted relation.
    conn.execute(
        """INSERT INTO change_logs
           (id,target_type,target_id,change_type,before_json,after_json,import_job_id)
           VALUES (?,?,?,?,?,?,?)""",
        (str(uuid.uuid4()), kind, target_id, action,
         canonical(before) if before is not None else None,
         canonical(after) if after is not None else None, job_id),
    )


def _withdraw(
    conn: sqlite3.Connection, job_id: str, kind: str, row: sqlite3.Row,
    source_file_path: str, source_sheets: set[str],
) -> None:
    if is_protected(row):
        raise ImportApprovalError("IMPORT_MANUAL_PROTECTED", row["id"])
    before = snapshot(conn, kind, row)
    if kind == "relation":
        conn.execute("DELETE FROM source_references WHERE target_type='relation' AND target_id=?", (row["id"],))
        conn.execute("DELETE FROM knowledge_relations WHERE id=?", (row["id"],))
    else:
        conn.execute(
            "UPDATE knowledge_items SET status='deprecated', updated_at=datetime('now') WHERE id=?",
            (row["id"],),
        )
    _record_change(
        conn, job_id, kind, row["id"], "deprecate", before,
        reason={"reason": "not_found_in_same_source_sheet_reimport",
                "source_file_path": source_file_path, "source_sheets": sorted(source_sheets)},
    )


def _deprecate_stale_items(
    conn: sqlite3.Connection,
    *,
    import_job_id: str,
    source_file_id: str,
    source_file_path: str | None,
    current_item_keys: set[str],
    current_item_types: set[str],
    source_sheets: set[str],
) -> int:
    if not source_file_path:
        return 0
    rows = stale_targets(conn, "item", source_file_id, source_sheets, current_item_keys)
    for row in rows:
        _withdraw(conn, import_job_id, "item", row, source_file_path, source_sheets)
    return len(rows)


def _delete_stale_relations(
    conn: sqlite3.Connection,
    *,
    import_job_id: str,
    source_file_id: str,
    source_file_path: str | None,
    current_relation_keys: set[tuple[str, str, str]],
    source_sheets: set[str],
) -> int:
    if not source_file_path:
        return 0
    rows = stale_targets(conn, "relation", source_file_id, source_sheets, current_relation_keys)
    for row in rows:
        _withdraw(conn, import_job_id, "relation", row, source_file_path, source_sheets)
    return len(rows)


def _approve_import_locked(
    conn: sqlite3.Connection, import_job_id: str,
) -> ApproveSummary | ImportApprovalError:
    job = read_job(conn, import_job_id)
    plan = checked_plan(conn, job)
    if plan.issues:
        # Only review records may be committed on this path. The actual writes
        # below are never started and a caller receives a non-success result.
        for issue in plan.issues:
            if issue["code"] == "UNRESOLVED_DECISION":
                continue
            _record_review_decision(
                conn, import_job_id=import_job_id, staging_type=issue["kind"],
                staging_id=issue["staging_id"], decision="needs_fix", note=canonical(issue),
            )
        codes = ", ".join(sorted({issue["code"] for issue in plan.issues}))
        return ImportApprovalError("IMPORT_REVIEW_REQUIRED", f"{import_job_id} 需重新预览或人工裁定 ({codes})")

    item_map = plan.item_ids.copy()
    items_created = items_updated = source_refs_created = source_refs_reused = 0
    warnings: list[str] = []
    item_stable_identity_enabled = _stable_identity_enabled(conn, "knowledge_items")
    relation_stable_identity_enabled = _stable_identity_enabled(conn, "knowledge_relations")

    for row in plan.items:
        if row["id"] in plan.kept:
            continue
        metadata = _loads(row["metadata_json"], {})
        stable_identity = _item_stable_identity(row, metadata) if item_stable_identity_enabled else None
        item_key = object_key(row)
        item_id = item_map.get(item_key)
        before = None
        if item_id:
            existing_item = conn.execute("SELECT * FROM knowledge_items WHERE id=?", (item_id,)).fetchone()
            if is_protected(existing_item):
                raise ImportApprovalError("IMPORT_MANUAL_PROTECTED", item_id)
            before = snapshot(conn, "item", existing_item)
            if stable_identity:
                conn.execute(
                    """
                    UPDATE knowledge_items
                    SET code = COALESCE(?, code),
                        title = ?, description = COALESCE(?, description), category = COALESCE(?, category),
                        status = 'active', source_file_id = ?, source_hash = ?, metadata_json = ?,
                        stable_key = COALESCE(stable_key, ?),
                        stable_ref = COALESCE(stable_ref, ?),
                        public_id = COALESCE(public_id, ?),
                        updated_at = datetime('now')
                    WHERE id = ?
                    """,
                    (
                        row["code"], row["title"], row["description"], metadata.get("category"),
                        job["source_file_id"], job["file_hash"], _dumps(metadata),
                        *stable_identity, item_id,
                    ),
                )
            else:
                conn.execute(
                    """
                    UPDATE knowledge_items
                    SET code = COALESCE(?, code),
                        title = ?, description = COALESCE(?, description), category = COALESCE(?, category),
                        status = 'active',
                        source_file_id = ?,
                        source_hash = ?,
                        metadata_json = ?, updated_at = datetime('now')
                    WHERE id = ?
                    """,
                    (
                        row["code"],
                        row["title"],
                        row["description"],
                        metadata.get("category"),
                        job["source_file_id"],
                        job["file_hash"],
                        _dumps(metadata),
                        item_id,
                    ),
                )
            items_updated += 1
            change_type = "update"
        else:
            item_id = str(uuid.uuid4())
            if stable_identity:
                conn.execute(
                    """
                    INSERT INTO knowledge_items (
                      id, type, code, title, description, category, status, source_file_id,
                      source_hash, metadata_json, stable_key, stable_ref, public_id
                    )
                    VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        item_id, row["type"], row["code"], row["title"], row["description"],
                        metadata.get("category"), job["source_file_id"], job["file_hash"],
                        _dumps(metadata), *stable_identity,
                    ),
                )
            else:
                conn.execute(
                    """
                    INSERT INTO knowledge_items (
                      id, type, code, title, description, category, status, source_file_id,
                      source_hash, metadata_json
                    )
                    VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
                    """,
                    (
                        item_id,
                        row["type"],
                        row["code"],
                        row["title"],
                        row["description"],
                        metadata.get("category"),
                        job["source_file_id"],
                        job["file_hash"],
                        _dumps(metadata),
                    ),
                )
            items_created += 1
            change_type = "create"

        item_map[item_key] = item_id
        source_refs = _loads(row["source_reference_json"], [])
        created, reused = _write_source_refs(
            conn,
            target_type="item",
            target_id=item_id,
            source_file_id=job["source_file_id"],
            source_hash=job["file_hash"],
            source_refs=source_refs,
        )
        source_refs_created += created
        source_refs_reused += reused
        _record_change(conn, import_job_id, "item", item_id, change_type, before, staging_id=row["id"])
        _record_review_decision(conn, import_job_id=import_job_id, staging_type="item", staging_id=row["id"])

    relations_created = 0
    required_relations = {}
    for row in plan.relations:
        source_item_id = item_map[row["source_item_key"]]
        target_item_id = item_map[row["target_item_key"]]
        if row["id"] in plan.kept:
            required_relations[plan.relation_ids[row["id"]]] = [source_item_id, row["relation_type"], target_item_id]
            continue
        existing_relation_id = plan.relation_ids.get(row["id"])
        before = None
        metadata = _loads(row["metadata_json"], {})
        stable_identity = (
            _relation_stable_identity(
                row,
                metadata,
                source_item_id=source_item_id,
                target_item_id=target_item_id,
            )
            if relation_stable_identity_enabled
            else None
        )
        if existing_relation_id:
            relation_id = existing_relation_id
            existing = conn.execute("SELECT * FROM knowledge_relations WHERE id=?", (relation_id,)).fetchone()
            if is_protected(existing):
                raise ImportApprovalError("IMPORT_MANUAL_PROTECTED", relation_id)
            before = snapshot(conn, "relation", existing)
            if stable_identity:
                conn.execute(
                    """
                    UPDATE knowledge_relations
                    SET relation_label = COALESCE(?, relation_label),
                        confidence = COALESCE(?, confidence), source_file_id = ?,
                        import_job_id = ?, metadata_json = ?,
                        stable_key = COALESCE(stable_key, ?),
                        stable_ref = COALESCE(stable_ref, ?),
                        public_id = COALESCE(public_id, ?),
                        updated_at = datetime('now')
                    WHERE id = ?
                    """,
                    (
                        metadata.get("relation_label"), metadata.get("confidence", "exact"),
                        job["source_file_id"], import_job_id, _dumps(metadata),
                        *stable_identity, relation_id,
                    ),
                )
            else:
                conn.execute(
                    """
                    UPDATE knowledge_relations
                    SET relation_label = COALESCE(?, relation_label),
                        confidence = COALESCE(?, confidence),
                        source_file_id = ?,
                        import_job_id = ?,
                        metadata_json = ?,
                        updated_at = datetime('now')
                    WHERE id = ?
                    """,
                    (
                        metadata.get("relation_label"),
                        metadata.get("confidence", "exact"),
                        job["source_file_id"],
                        import_job_id,
                        _dumps(metadata),
                        relation_id,
                    ),
                )
        else:
            relation_id = str(uuid.uuid4())
            if stable_identity:
                conn.execute(
                    """
                    INSERT INTO knowledge_relations (
                      id, source_item_id, target_item_id, relation_type, relation_label,
                      confidence, source_file_id, import_job_id, metadata_json,
                      stable_key, stable_ref, public_id
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        relation_id, source_item_id, target_item_id, row["relation_type"],
                        metadata.get("relation_label"), metadata.get("confidence", "exact"),
                        job["source_file_id"], import_job_id, _dumps(metadata), *stable_identity,
                    ),
                )
            else:
                conn.execute(
                    """
                    INSERT INTO knowledge_relations (
                      id, source_item_id, target_item_id, relation_type, relation_label,
                      confidence, source_file_id, import_job_id, metadata_json
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        relation_id,
                        source_item_id,
                        target_item_id,
                        row["relation_type"],
                        metadata.get("relation_label"),
                        metadata.get("confidence", "exact"),
                        job["source_file_id"],
                        import_job_id,
                        _dumps(metadata),
                    ),
                )
            relations_created += 1
        required_relations[relation_id] = [source_item_id, row["relation_type"], target_item_id]
        source_refs = _loads(row["source_reference_json"], [])
        created, reused = _write_source_refs(
            conn,
            target_type="relation",
            target_id=relation_id,
            source_file_id=job["source_file_id"],
            source_hash=job["file_hash"],
            source_refs=source_refs,
        )
        source_refs_created += created
        source_refs_reused += reused
        _record_change(conn, import_job_id, "relation", relation_id,
                       "update" if existing_relation_id else "create", before, staging_id=row["id"])
        _record_review_decision(conn, import_job_id=import_job_id, staging_type="relation", staging_id=row["id"])

    items_deprecated = relations_deleted = 0
    for (kind, sid), old in plan.retire.items():
        if sid in plan.kept:
            continue
        _withdraw(conn, import_job_id, kind, old, job["source_file_path"], set(plan.preview["selected_sheets"]))
        if kind == "item":
            items_deprecated += 1
        else:
            relations_deleted += 1

    violations = conn.execute("PRAGMA foreign_key_check").fetchall()
    if violations:
        raise ValueError(
            f"IMPORT_APPROVAL_FOREIGN_KEY_VIOLATION: {len(violations)} violation(s)"
        )

    summary = ApproveSummary(
        import_job_id=import_job_id,
        items_created=items_created,
        items_updated=items_updated,
        items_deprecated=items_deprecated,
        relations_created=relations_created,
        relations_deleted=relations_deleted,
        source_references_created=source_refs_created,
        source_references_reused=source_refs_reused,
        warnings=warnings,
    )
    job_summary = _loads(job["summary_json"], {})
    job_summary["approval_summary"] = {
        **summary.to_dict(), "review_digest": plan.preview["digest"], "keep_manual": plan.kept,
        "required_relations": required_relations,
    }
    conn.execute(
        """
        UPDATE import_jobs
        SET status = 'approved', finished_at = datetime('now'), summary_json = ?
        WHERE id = ?
        """,
        (_dumps(job_summary), import_job_id),
    )
    return summary


def approve_import(conn: sqlite3.Connection, import_job_id: str) -> ApproveSummary:
    if conn.in_transaction:
        raise RuntimeError(
            "IMPORT_TRANSACTION_NOT_CLEAN: approve_import requires a clean connection"
        )
    try:
        conn.execute("BEGIN IMMEDIATE")
        summary = _approve_import_locked(conn, import_job_id)
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    if isinstance(summary, ImportApprovalError):
        raise summary
    return summary
