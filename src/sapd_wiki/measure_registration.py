"""Read-only checks for the 26 legacy measure bindings, independent of relation approvals."""
from __future__ import annotations

from collections import defaultdict
from hashlib import sha256
import json
import sqlite3

MEASURE = "security_technical_measure"
SYNC_TASK = "security-measures-sync-and-env-containment"
SHEET = "作用域-安全技术服务-安全技术模块映射"
BOOK_SHA = "8127291446b44000e1390b269ad727f17cae0a04cdc7c0ea3dc1310f460e890f"
SYNC_SHA = "94b4665f7659fb274bc0cc5b835fbd4ad21f476a5df88b298c15fcd0c796fd7f"
SWEEP_SHA = "c0665c7fb103e4dbdb752b94c469c343644239ef34168e19816a72ac2dd6617d"
EVIDENCE_SHA = "f23bee43291f978567f963ff9a07b70c0c5974f356412ee1d56c81686c7f8dab"
# Canonical SHA-256 of the June item identities and current per-item cell tuples.
# The independently checked evidence packet is the authority, not a later sheet job.
BINDINGS_SHA = "2d6cd2767d60b3c3715eff18679aad8923a25738bf8788ccbd134d4125424cdc"
REGISTER = "oi207:source-registration:"
SOURCE_ID = "08386125-4355-408e-a6f4-1935870b4bb3"
SHEET_JOB = "9cd68f63-b102-4139-acd5-e7ee993d3e64"


def signature(data) -> str:
    return sha256(json.dumps(data, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode()).hexdigest()


def receipt(item, cells):
    return dict(registration="OI-207", item_id=item["id"], title=item["title"],
                sync_sha256=SYNC_SHA, sweep_sha256=SWEEP_SHA, evidence_sha256=EVIDENCE_SHA,
                source_file_id=SOURCE_ID, source_hash=BOOK_SHA, ref_count=len(cells),
                refs_sha256=signature(sorted(cells)), approval_granted=False)


def validate_registration(conn: sqlite3.Connection, targets: dict, owners: dict) -> None:
    """A sheet-level job or a single surviving cell cannot authorize a repaired item."""
    measures = [row for (kind, _), row in targets.items() if kind == "item" and row["type"] == MEASURE]
    if not measures:
        return
    legacy = {r["id"]: r for r in measures if json.loads(r["metadata_json"] or "{}").get("sync_task") == SYNC_TASK}
    logs = conn.execute("SELECT * FROM change_logs WHERE id GLOB ?", (REGISTER + "*",)).fetchall()
    if not legacy and not logs:
        return
    # A scoped export may include only one endpoint. Verify the complete registered set.
    rows = conn.execute("""SELECT * FROM knowledge_items WHERE type=? AND status='active'
                        AND json_extract(metadata_json,'$.sync_task')=?""", (MEASURE, SYNC_TASK))
    legacy = {r["id"]: r for r in rows}

    def invalid(message):
        raise ValueError(f"IMPORT_PUBLICATION_BLOCKED: OI-207 {message}")

    if len(legacy) != 26 or {r["id"] for r in logs} != {REGISTER + k for k in legacy}:
        invalid("incomplete historical registration")
    source = conn.execute("""SELECT status,file_hash,file_type,usage_policy FROM source_files
                          WHERE id=?""", (SOURCE_ID,)).fetchone()
    job = conn.execute("SELECT status,summary_json FROM import_jobs WHERE id=? AND source_file_id=?",
                       (SHEET_JOB, SOURCE_ID)).fetchone()
    if (not source or tuple(source) != ("active", BOOK_SHA, "xlsx", "import_source")
            or not job or job["status"] != "approved" or owners.get(SOURCE_ID) != SHEET_JOB
            or sha256(job["summary_json"].encode()).hexdigest() !=
            "c0048c80ed52000726c6da3a2abb02a91456e62f5b28965bfa9cfa5e45ed00fd"):
        invalid("workbook owner or scope mismatch")
    cells = defaultdict(list)
    for ref in conn.execute("""SELECT r.* FROM source_references r JOIN knowledge_items k ON k.id=r.target_id
             WHERE r.target_type='item' AND k.type=?""", (MEASURE,)):
        if ref["target_id"] in legacy:
            if ref["source_file_id"] != SOURCE_ID or ref["source_hash"] != BOOK_SHA:
                invalid("wrong evidence file")
            cells[ref["target_id"]].append([ref[k] for k in (
                "source_sheet", "source_row", "source_column", "source_cell", "raw_value")])
    bound = {}
    for log in logs:
        key = log["target_id"]
        item = legacy.get(key)
        if (not item or item["source_file_id"] != SOURCE_ID or item["source_hash"] != BOOK_SHA
                or log["id"] != REGISTER + key or log["target_type"] != "item" or log["change_type"] != "update"
                or log["import_job_id"] is not None or json.loads(log["before_json"] or "{}") != {
                    "source_file_id": None, "source_hash": None, "ref_count": 0}
                or json.loads(log["after_json"] or "{}") != receipt(item, cells[key])):
            invalid(f"changed binding {key}")
        bound[key] = [item["title"], item["stable_ref"], item["metadata_json"], sorted(cells[key])]
    if signature(bound) != BINDINGS_SHA:
        invalid("unreviewed measure or evidence change")
