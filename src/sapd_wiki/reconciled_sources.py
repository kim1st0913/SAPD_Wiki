"""Scoped source selection for an isolated, reproducible projection. Never grants approval."""
from __future__ import annotations

from contextlib import contextmanager
from contextvars import ContextVar
from pathlib import Path
import sqlite3

from .import_publication import validate_approved_job, validate_base_export
from .measure_registration import BOOK_SHA, REGISTER, SHEET, SHEET_JOB, MEASURE, SYNC_TASK, signature
from .source_files import sha256_file


SCOPE = "安全能力作用域目录"
POLICY = "LC-DT 安全技术服务、模块、策略映射表"
STANDARD = "安全能力-网络安全制度、框架映射"
_SCOPE_JOB = "c08674ce-3636-4956-82e1-344869add819"
_POLICY_JOB = "b8ed0cfd-42af-48be-83f6-7e56bccbff41"
_STANDARD_JOB = "5b2d252c-6aa0-4449-8b39-353e2cdaea08"
_JOBS = (SHEET_JOB, _SCOPE_JOB, _POLICY_JOB, _STANDARD_JOB)
_ACTIVE = ContextVar("sapd_reconciled_sources", default=None)


def _require(ok, detail):
    if not ok:
        raise ValueError("IMPORT_PUBLICATION_BLOCKED: " + detail)


def verify_sheet_jobs(conn):
    """Pin selected sheets, file identities and the original job summaries as one set."""
    rows = conn.execute("""SELECT j.id,j.status,j.source_file_id,f.file_hash,f.status,j.summary_json
                FROM import_jobs j JOIN source_files f ON f.id=j.source_file_id
                WHERE j.id IN (?,?,?,?) ORDER BY j.id""", _JOBS).fetchall()
    _require(signature([tuple(r) for r in rows]) ==
             "7f2e798a4b16c8e98a5c3d4b195253f57b32fa866a7a97bdc33cf476d75799c2",
             "historical approval file or scope changed")
    jobs = {r["id"]: validate_approved_job(conn, r["id"]) for r in rows}
    _require(jobs[SHEET_JOB]["selected_sheets"] == [SHEET] and SCOPE in jobs[_SCOPE_JOB]["selected_sheets"]
             and POLICY in jobs[_POLICY_JOB]["selected_sheets"] and STANDARD not in jobs[_STANDARD_JOB]["selected_sheets"],
             "unexpected worksheet ownership")
    return {r["id"]: {"sha256": r["file_hash"], "sheets": jobs[r["id"]]["selected_sheets"]} for r in rows}


@contextmanager
def isolated_projection(conn: sqlite3.Connection, *, workbook: Path, review: Path, output: Path):
    """Use the reviewed current workbook for comparison, not as a historical approved copy.

    The normal paths remain strict. This context is restricted to the temporary candidate
    and its own outputs. Consumers also check observed policy/scope rows and mapping pairs.
    """
    path = Path(conn.execute("PRAGMA database_list").fetchone()[2]).resolve(strict=True)
    base = path.parents[2]
    _require(base.name == "candidate" and base.parent.name == "result"
             and base.parent.parent.name.startswith(".sapd-050-")
             and output.resolve(strict=True) == base / "frontend/capability-browser/public/data"
             and conn.execute("PRAGMA query_only").fetchone()[0] and not _ACTIVE.get(),
             "isolated export destination required")
    _require(conn.execute("SELECT count(*) FROM change_logs WHERE id GLOB ?", (REGISTER + "*",)).fetchone()[0] == 26,
             "candidate registration required")
    validate_base_export(conn)
    jobs = verify_sheet_jobs(conn)
    token = _ACTIVE.set((conn, workbook, review, output))
    try:
        yield jobs
    finally:
        _ACTIVE.reset(token)


def registered_candidate(conn: sqlite3.Connection) -> bool:
    """A partial registration is still isolated. Empty/legacy schemas have no markers."""
    tables = {r[0] for r in conn.execute(
        "SELECT name FROM main.sqlite_master WHERE type='table' AND name IN "
        "('change_logs','source_references','knowledge_items')")}
    for table in ("change_logs", "source_references"):
        if table in tables and conn.execute(
                f"SELECT 1 FROM main.{table} WHERE id GLOB ? OR id GLOB 'lifecycle-050:*' LIMIT 1",
                (REGISTER + "*",)).fetchone():
            return True
    if "knowledge_items" in tables:
        columns = {row[1] for row in conn.execute("PRAGMA main.table_info(knowledge_items)")}
        if {"type", "source_file_id", "metadata_json"} <= columns:
            return bool(conn.execute("""SELECT 1 FROM main.knowledge_items WHERE type=?
                            AND source_file_id IS NOT NULL AND json_valid(metadata_json)
                            AND json_extract(metadata_json,'$.sync_task')=? LIMIT 1""", (MEASURE, SYNC_TASK)).fetchone())
    return False


def candidate_input(conn, *, sheet=None, output=None, review=None):
    context = _ACTIVE.get()
    if not context:
        if sheet is not None or output is not None:
            # Gate destinations independently of workbook access. Some exports
            # only read SQLite or JSON and never request a source worksheet.
            _require(not registered_candidate(conn), "isolated workbook comparison required")
        return None
    db, path, csv, dest = context
    _require(conn is db, "candidate connection changed")
    if output is not None:
        _require(output.resolve(strict=True) == dest, "wrong candidate output")
        return dest
    if review is not None:
        return csv
    _require(sheet in (SHEET, SCOPE, POLICY, STANDARD) and sha256_file(path) == BOOK_SHA,
             "candidate sheet or workbook hash mismatch")
    return path
