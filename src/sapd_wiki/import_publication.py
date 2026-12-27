"""Read-only gates shared by the two publication paths, with distinct scope selection."""
from __future__ import annotations

import json
import sqlite3

from .measure_registration import validate_registration
from .import_review import decision_note, digest, edge, object_key, review_decisions, valid_preservation


def _block(job_id: str, reason: str) -> None:
    raise ValueError(f"IMPORT_PUBLICATION_BLOCKED: {job_id} ({reason})")


def _check_legacy_relations(conn: sqlite3.Connection, job_id: str) -> None:
    # Before directed edge receipts, an approved batch could still contain an
    # unresolved staging row. Validate retained rows against real endpoints.
    rows = conn.execute(
        "SELECT source_item_key,relation_type,target_item_key FROM staging_relations WHERE import_job_id=?",
        (job_id,),
    ).fetchall()
    if not rows:
        return
    items = {object_key(row): row["id"] for row in conn.execute(
        "SELECT id,type,code,title,metadata_json FROM knowledge_items"
    )}
    for row in rows:
        src, kind, dst = row
        key = (items.get(src), kind, items.get(dst))
        if conn.execute(
            """SELECT 1 FROM knowledge_relations r JOIN knowledge_items s ON r.source_item_id=s.id
               JOIN knowledge_items t ON r.target_item_id=t.id WHERE r.source_item_id=?
               AND r.relation_type=? AND r.target_item_id=? AND s.status='active' AND t.status='active'""",
            key,
        ).fetchone():
            continue
        if not conn.execute(
            """SELECT 1 FROM change_logs c JOIN import_jobs j ON j.id=c.import_job_id
               WHERE c.target_type='relation' AND c.change_type='deprecate' AND j.status='approved'
                 AND json_extract(c.before_json,'$.source_item_id')=?
                 AND json_extract(c.before_json,'$.relation_type')=?
                 AND json_extract(c.before_json,'$.target_item_id')=?
                 AND c.import_job_id!=?""", (*key, job_id),
        ).fetchone():
            _block(job_id, f"unresolved legacy relation {src} -> {dst}")


def validate_approved_job(conn: sqlite3.Connection, job_id: str) -> dict:
    """Validate one *selected* input, including decisions retained after finalize."""
    job = conn.execute(
        """SELECT j.*, f.file_hash FROM import_jobs j
           LEFT JOIN source_files f ON f.id=j.source_file_id WHERE j.id=?""", (job_id,),
    ).fetchone()
    if not job or job["status"] != "approved":
        _block(job_id, "not approved")
    summary = json.loads(job["summary_json"] or "{}")
    stage = summary.get("stage_summary", {})
    approval = summary.get("approval_summary", {})
    preview = stage.get("review_preview", {})
    if not job["file_hash"] or summary.get("source_file", {}).get("file_hash", job["file_hash"]) != job["file_hash"]:
        _block(job_id, "source hash mismatch")
    if job["error_json"] and json.loads(job["error_json"]):
        _block(job_id, "unresolved import errors")
    if any(msg.get("level") in {"blocking", "error"} for msg in stage.get("validations", [])):
        _block(job_id, "blocking/error")
    # Old approvals could have skipped missing endpoints and then purged staging.
    # Retain that signal even when no row-level decisions remain.
    if any(any(term in str(warning) for term in ("未解析关系", "关系端点未找到", "error/blocking"))
           for warning in approval.get("warnings", [])):
        _block(job_id, "unresolved approval warning")
    kept = approval.get("keep_manual", {})
    if preview or approval.get("review_digest"):
        if (not preview or type(preview.get("version")) is not int or preview["version"] not in (1, 2)
                or preview.get("job_id") != job_id
                or preview.get("digest") != approval.get("review_digest")
                or digest({k: v for k, v in preview.items() if k != "digest"}) != preview.get("digest")
                or preview["source"]["file_hash"] != job["file_hash"]
                or preview["source"]["id"] != job["source_file_id"]):
            _block(job_id, "invalid approved preview")
        for issue in preview["issues"]:
            decision = kept.get(issue["staging_id"], {})
            if (issue["code"] != "MANUAL_PROTECTED" or not valid_preservation(decision, preview, issue)
                    or not decision.get("decided_at")):
                _block(job_id, "unresolved preview conflict")

    decisions = review_decisions(conn, job_id, preview)
    preserved = set()
    protected = {issue["staging_id"]: issue for issue in preview.get("issues", [])
                 if issue["code"] == "MANUAL_PROTECTED"}
    if set(kept) != set(protected):
        _block(job_id, "manual decisions outside approved preview")
    for row in decisions:
        sid = row["staging_id"]
        note = decision_note(row)
        if row["decision"] == "needs_fix":
            if note != protected.get(sid) or sid not in kept or sid in preserved:
                _block(job_id, f"needs_fix {sid}")
        elif row["decision"] == "keep_manual":
            if (sid not in kept or sid in preserved or row["staging_type"] != protected[sid]["kind"]
                    or {**note, "decided_at": row["decided_at"]} != kept[sid]):
                _block(job_id, f"unverified keep_manual {sid}")
            preserved.add(sid)
        elif row["decision"] != "approve":
            _block(job_id, f"unresolved decision {sid}")
    cleanup = summary.get("import_lifecycle", {}).get("intermediate_cleanup", {})
    if cleanup.get("status") != "completed" and set(kept) != preserved:
        _block(job_id, "missing manual decision")
    for kind in ("item", "relation"):
        for row in conn.execute(
            f"""SELECT id, validation_status, proposed_action FROM staging_{kind}s
                WHERE import_job_id=? AND (validation_status='error' OR proposed_action IN ('conflict','skip'))""",
            (job_id,),
        ):
            if row["validation_status"] == "error" or row["id"] not in kept:
                _block(job_id, f"unresolved staging {row['id']}")

    # Verify the directed relation, including its original endpoint identities.
    # A later, separately approved retirement supersedes this requirement.
    if not preview:
        _check_legacy_relations(conn, job_id)
    elif len(approval.get("required_relations", {})) != sum(
        target["kind"] == "relation" and target["action"] in ("create", "update")
        for target in preview["targets"].values()
    ):
        _block(job_id, "missing required relation receipts")
    for rel_id, expected in approval.get("required_relations", {}).items():
        row = conn.execute(
            """SELECT r.*, s.status AS src_state, t.status AS dst_state
               FROM knowledge_relations r LEFT JOIN knowledge_items s ON r.source_item_id=s.id
               LEFT JOIN knowledge_items t ON r.target_item_id=t.id WHERE r.id=?""", (rel_id,),
        ).fetchone()
        if not row and conn.execute(
            """SELECT 1 FROM change_logs c JOIN import_jobs j ON c.import_job_id=j.id
               WHERE c.target_type='relation' AND c.target_id=? AND c.change_type='deprecate'
                 AND j.status='approved' AND c.import_job_id!=?""", (rel_id, job_id),
        ).fetchone():
            continue
        if (not row or list(edge(row)) != expected or row["src_state"] != "active"
                or row["dst_state"] != "active"):
            _block(job_id, f"unresolved relation {rel_id}")
    return summary


def validate_base_export(
    conn: sqlite3.Connection, *, item_types: tuple[str, ...] | None = None,
    relation_types: tuple[str, ...] | None = None, include_inactive: bool = False,
) -> set[str]:
    """Use current owners and last writes, never the most recent draft in the database."""
    items = {row["id"]: row for row in conn.execute("SELECT * FROM knowledge_items")}
    targets = {}
    jobs = set()
    current_edges = set()
    for item_id, row in items.items():
        if (item_types is None or row["type"] in item_types) and (include_inactive or row["status"] == "active"):
            targets["item", item_id] = row
    if relation_types != ():
        for rel in conn.execute("SELECT * FROM knowledge_relations"):
            if relation_types is not None and rel["relation_type"] not in relation_types:
                continue
            src, _, dst = edge(rel)
            if src not in items or dst not in items:
                _block(rel["id"], "missing endpoint")
            if not include_inactive and any(items[k]["status"] != "active" for k in (src, dst)):
                continue
            targets["relation", rel["id"]] = rel
            current_edges.add(edge(rel))
            targets["item", src] = items[src]
            targets["item", dst] = items[dst]
            if rel["import_job_id"]:
                jobs.add(rel["import_job_id"])

    sources = {r["id"]: r["file_hash"] for r in conn.execute("SELECT id, file_hash FROM source_files")}
    latest_writes = {}
    for row in conn.execute(
        """SELECT target_type, target_id, import_job_id, change_type,
                  CASE WHEN change_type='deprecate' THEN before_json END AS withdrawal
           FROM change_logs
           WHERE import_job_id IS NOT NULL ORDER BY rowid"""
    ):
        key = row["target_type"], row["target_id"]
        if key in targets:
            latest_writes[key] = row["import_job_id"]
        elif row["change_type"] == "deprecate":
            # An empty sheet can remove the very last item/edge. That version
            # also needs approval even when there is no live row left to join.
            previous = json.loads(row["withdrawal"] or "{}")
            if row["target_type"] == "item":
                item = items.get(row["target_id"])
                if item and item["status"] == "deprecated" and (item_types is None or item["type"] in item_types):
                    latest_writes[key] = row["import_job_id"]
            elif (relation_types is None or previous.get("relation_type") in relation_types) and (
                previous.get("source_item_id"), previous.get("relation_type"), previous.get("target_item_id")
            ) not in current_edges:
                latest_writes[key] = row["import_job_id"]
    jobs.update(latest_writes.values())
    owners = {}
    for row in conn.execute(
        """SELECT id,source_file_id FROM import_jobs WHERE status='approved'
           ORDER BY finished_at DESC,started_at DESC,rowid DESC"""
    ):
        owners.setdefault(row["source_file_id"], row["id"])
    seen = set()
    for key, row in targets.items():
        kind, target_id = key
        source_id = row["source_file_id"]
        if source_id not in sources or (kind == "item" and row["source_hash"] != sources[source_id]):
            _block(target_id, "missing source or hash mismatch")
        if key not in latest_writes and not (kind == "relation" and row["import_job_id"]):
            if source_id not in owners:
                _block(target_id, "missing approved source")
            jobs.add(owners[source_id])
        if kind == "item" and row["parent_id"] and (
            row["parent_id"] not in items or (row["status"] == "active" and items[row["parent_id"]]["status"] != "active")
        ):
            _block(target_id, "missing parent")
        if not row["stable_ref"] or not row["stable_key"] or not row["public_id"]:
            _block(target_id, "missing stable identity")
        for identity in (row["stable_ref"], row["public_id"]):
            if identity in seen:
                _block(target_id, "duplicate stable identity")
            seen.add(identity)
    valid_evidence = set()
    for ref in conn.execute("SELECT target_type,target_id,source_file_id,source_hash FROM source_references"):
        key = ref["target_type"], ref["target_id"]
        if key in targets:
            source_id = ref["source_file_id"]
            if sources.get(source_id) != ref["source_hash"]:
                continue  # The projection excludes this obsolete evidence as well.
            if source_id not in owners:
                _block(ref["target_id"], "invalid evidence source")
            valid_evidence.add(key)
            if source_id != targets[key]["source_file_id"]:
                jobs.add(owners[source_id])
    for key, row in targets.items():
        if key not in valid_evidence and json.loads(row["metadata_json"] or "{}").get("source_count", 0):
            _block(row["id"], "no valid source evidence")
    validate_registration(conn, targets, owners)
    if not jobs and not owners:
        raise ValueError("NO_APPROVED_IMPORT_JOB: no approved data to export")
    for job_id in sorted(jobs):
        validate_approved_job(conn, job_id)
    return jobs
