from __future__ import annotations

import hashlib
import json
import os
import sqlite3
import tempfile
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .paths import DEFAULT_DB_PATH, PROJECT_ROOT, resolve_project_path
from .import_publication import validate_approved_job


INTERMEDIATE_TABLES = (
    "review_decisions",
    "staging_relations",
    "staging_items",
)
FORMAL_TABLES = (
    "knowledge_items",
    "knowledge_relations",
    "source_references",
    "change_logs",
    "source_files",
)
FINALIZABLE_STATUSES = {"approved", "rejected", "failed"}


class ImportFinalizeError(ValueError):
    def __init__(self, code: str, message: str) -> None:
        self.code = code
        super().__init__(f"{code}: {message}")


def require_project_database_write_permission(
    db_path: str | Path,
    *,
    allowed: bool,
) -> Path:
    resolved = resolve_project_path(db_path).resolve()
    if resolved == DEFAULT_DB_PATH.resolve() and not allowed:
        raise ValueError(
            "--allow-project-db-write is required for the real project database"
        )
    return resolved


def _loads(value: str | None) -> dict[str, Any]:
    if not value:
        return {}
    loaded = json.loads(value)
    return loaded if isinstance(loaded, dict) else {}


def _dumps(value: Any, *, indent: int | None = None) -> str:
    return json.dumps(
        value,
        ensure_ascii=False,
        sort_keys=True,
        indent=indent,
        separators=(",", ":") if indent is None else None,
    )


def _connect_readonly(db_path: Path) -> sqlite3.Connection:
    if not db_path.is_file():
        raise FileNotFoundError(f"Database not found: {db_path}")
    connection: sqlite3.Connection | None = None
    try:
        connection = sqlite3.connect(f"{db_path.resolve().as_uri()}?mode=ro", uri=True)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA query_only = ON")
        connection.execute("PRAGMA foreign_keys = ON")
        return connection
    except Exception:
        if connection is not None:
            connection.close()
        raise


def _connect_write(db_path: Path) -> sqlite3.Connection:
    if not db_path.is_file():
        raise FileNotFoundError(f"Database not found: {db_path}")
    connection: sqlite3.Connection | None = None
    try:
        connection = sqlite3.connect(db_path, timeout=30.0)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("PRAGMA busy_timeout = 30000")
        return connection
    except Exception:
        if connection is not None:
            connection.close()
        raise


def _job_row(
    connection: sqlite3.Connection,
    import_job_id: str,
) -> sqlite3.Row:
    row = connection.execute(
        """
        SELECT id, status, summary_json, started_at, finished_at
        FROM import_jobs
        WHERE id = ?
        """,
        (import_job_id,),
    ).fetchone()
    if row is None:
        raise ImportFinalizeError(
            "IMPORT_JOB_NOT_FOUND",
            f"Import job not found: {import_job_id}",
        )
    return row


def _cleanup_record(summary: dict[str, Any]) -> dict[str, Any]:
    lifecycle = summary.get("import_lifecycle")
    if not isinstance(lifecycle, dict):
        return {}
    cleanup = lifecycle.get("intermediate_cleanup")
    return cleanup if isinstance(cleanup, dict) else {}


def _intermediate_counts(
    connection: sqlite3.Connection,
    import_job_id: str,
) -> dict[str, int]:
    return {
        table: int(
            connection.execute(
                f"SELECT COUNT(*) FROM {table} WHERE import_job_id = ?",
                (import_job_id,),
            ).fetchone()[0]
        )
        for table in INTERMEDIATE_TABLES
    }


def _table_digest(connection: sqlite3.Connection, table: str) -> str:
    columns = [
        row["name"]
        for row in connection.execute(f"PRAGMA table_info({table})").fetchall()
    ]
    if not columns:
        raise ImportFinalizeError(
            "IMPORT_SCHEMA_MISSING",
            f"Required table is missing: {table}",
        )
    order_column = "id" if "id" in columns else columns[0]
    digest = hashlib.sha256()
    for row in connection.execute(
        f"SELECT {', '.join(columns)} FROM {table} ORDER BY {order_column}"
    ):
        digest.update(
            _dumps([row[column] for column in columns]).encode("utf-8")
        )
        digest.update(b"\n")
    return digest.hexdigest()


def _formal_fingerprints(
    connection: sqlite3.Connection,
) -> dict[str, str]:
    return {
        table: _table_digest(connection, table)
        for table in FORMAL_TABLES
    }


def _finalize_plan(
    connection: sqlite3.Connection,
    import_job_id: str,
) -> dict[str, Any]:
    job = _job_row(connection, import_job_id)
    summary = _loads(job["summary_json"])
    cleanup = _cleanup_record(summary)
    counts = _intermediate_counts(connection, import_job_id)
    if cleanup.get("status") == "completed":
        if any(counts.values()):
            raise ImportFinalizeError(
                "IMPORT_FINALIZE_STATE_DRIFT",
                "Cleanup is marked completed but intermediate rows exist",
            )
        return {
            "result": "already_finalized",
            "import_job_id": import_job_id,
            "job_status": job["status"],
            "delete_counts": counts,
            "formal_fingerprints": _formal_fingerprints(connection),
            "cleanup": cleanup,
        }
    if job["status"] not in FINALIZABLE_STATUSES:
        raise ImportFinalizeError(
            "IMPORT_JOB_NOT_FINALIZABLE",
            f"Import job {import_job_id} cannot be finalized from status={job['status']}",
        )
    if job["status"] == "approved":
        # Never erase the only evidence of a blocked or unreviewed decision.
        validate_approved_job(connection, import_job_id)
    return {
        "result": "ready",
        "import_job_id": import_job_id,
        "job_status": job["status"],
        "delete_counts": counts,
        "formal_fingerprints": _formal_fingerprints(connection),
        "cleanup": cleanup,
    }


def _write_recovery_package(
    run_dir: Path,
    *,
    connection: sqlite3.Connection,
    db_path: Path,
    plan: dict[str, Any],
) -> dict[str, Any]:
    run_dir.mkdir(parents=True, exist_ok=False)
    files: list[dict[str, Any]] = []
    for table in INTERMEDIATE_TABLES:
        output = run_dir / f"{table}.json"
        rows = [
            dict(row)
            for row in connection.execute(
                f"SELECT * FROM {table} WHERE import_job_id = ? ORDER BY rowid",
                (plan["import_job_id"],),
            ).fetchall()
        ]
        content = (_dumps(rows, indent=2) + "\n").encode("utf-8")
        output.write_bytes(content)
        files.append(
            {
                "table": table,
                "path": output.name,
                "rows": len(rows),
                "sha256": hashlib.sha256(content).hexdigest(),
            }
        )
    job = _job_row(connection, plan["import_job_id"])
    manifest = {
        "schema_version": "import-finalize-recovery-v2",
        "job": dict(connection.execute("SELECT * FROM import_jobs WHERE id=?", (plan["import_job_id"],)).fetchone()),
        "created_at": datetime.now(timezone.utc).isoformat(),
        "database": str(db_path),
        "import_job_id": plan["import_job_id"],
        "job_status": plan["job_status"],
        "job_summary_json": job["summary_json"],
        "state": "prepared",
        "delete_counts": plan["delete_counts"],
        "formal_fingerprints": plan["formal_fingerprints"],
        "files": files,
    }
    manifest_path = run_dir / "manifest.json"
    manifest_path.write_bytes((_dumps(manifest, indent=2) + "\n").encode("utf-8"))
    return {
        "recovery_sha256": _recovery_binding(manifest),
        "directory": str(run_dir),
        "manifest": str(manifest_path),
        "files": files,
    }


def _recovery_binding(manifest: dict) -> str:
    core = {k: v for k, v in manifest.items()
            if k not in {"state", "updated_at", "committed_at", "reconciled_at"}}
    return hashlib.sha256(_dumps(core).encode("utf-8")).hexdigest()


def _read_recovery(path: Path, expected: str, job_id: str) -> tuple[dict, dict]:
    def require(ok):
        if not ok:
            raise ImportFinalizeError("IMPORT_RECOVERY_MISMATCH", "Recovery files do not match the finalized job")

    require(path.resolve(strict=True) == path and path.name == "manifest.json" and path.stat().st_nlink == 1)
    record = json.loads(path.read_bytes())
    require(record.get("schema_version") == "import-finalize-recovery-v2"
            and record["import_job_id"] == job_id and _recovery_binding(record) == expected
            and [file["table"] for file in record["files"]] == list(INTERMEDIATE_TABLES))
    tables = {}
    for file in record["files"]:
        name = file["table"]
        source = path.parent / (name + ".json")
        require(source.is_file() and not source.is_symlink() and source.stat().st_nlink == 1
                and file["path"] == source.name)
        data = source.read_bytes()
        require(hashlib.sha256(data).hexdigest() == file["sha256"])
        rows = json.loads(data)
        require(isinstance(rows, list) and len(rows) == file["rows"] == record["delete_counts"][name]
                and all(row["import_job_id"] == job_id for row in rows))
        tables[name] = rows
    return record, tables


def _mark_recovery_manifest(path: Path, state: str, **details: Any) -> None:
    manifest = json.loads(path.read_text(encoding="utf-8"))
    manifest.update(
        {
            "state": state,
            "updated_at": datetime.now(timezone.utc).isoformat(),
            **details,
        }
    )
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as output:
        output.write((_dumps(manifest, indent=2) + "\n").encode("utf-8"))
    os.replace(output.name, path)


def finalize_import(
    db_path: str | Path,
    import_job_id: str,
    *,
    apply: bool = False,
    output_root: str | Path | None = None,
) -> dict[str, Any]:
    resolved_db = resolve_project_path(db_path).resolve()
    if not apply:
        with closing(_connect_readonly(resolved_db)) as connection, connection:
            plan = _finalize_plan(connection, import_job_id)
        return {
            "schema_version": "import-finalize-v1",
            "mode": "dry-run",
            **plan,
        }

    root = resolve_project_path(
        output_root
        or (
            PROJECT_ROOT
            / "data/exports/worker-verify/import-finalize"
        )
    ).resolve()
    generated = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    if (not import_job_id or Path(import_job_id).name != import_job_id or import_job_id in (".", "..")
            or "\\" in import_job_id or (root / import_job_id).is_symlink()):
        raise ImportFinalizeError("IMPORT_RECOVERY_PATH", "Invalid job directory")
    run_dir = root / import_job_id / generated
    with closing(_connect_write(resolved_db)) as connection, connection:
        try:
            connection.execute("BEGIN IMMEDIATE")
            plan = _finalize_plan(connection, import_job_id)
            if plan["result"] == "already_finalized":
                connection.rollback()
                recovery_manifest = plan["cleanup"].get("recovery_manifest")
                binding = plan["cleanup"].get("recovery_sha256")
                if binding and recovery_manifest:
                    manifest_path = Path(recovery_manifest)
                    record, _ = _read_recovery(manifest_path, binding, import_job_id)
                    if record["state"] == "committing":
                        _mark_recovery_manifest(manifest_path, "applied", reconciled_at=datetime.now(timezone.utc).isoformat())
                    elif record["state"] != "applied":
                        raise ImportFinalizeError("IMPORT_RECOVERY_MISMATCH", "Unexpected recovery state")
                return {
                    "schema_version": "import-finalize-v1",
                    "mode": "apply",
                    **plan,
                }

            recovery = _write_recovery_package(
                run_dir,
                connection=connection,
                db_path=resolved_db,
                plan=plan,
            )
            _read_recovery(Path(recovery["manifest"]), recovery["recovery_sha256"], import_job_id)
            deleted: dict[str, int] = {}
            for table in INTERMEDIATE_TABLES:
                deleted[table] = connection.execute(
                    f"DELETE FROM {table} WHERE import_job_id = ?",
                    (import_job_id,),
                ).rowcount
            if deleted != plan["delete_counts"]:
                raise ImportFinalizeError(
                    "IMPORT_FINALIZE_COUNT_MISMATCH",
                    f"Expected {plan['delete_counts']}, deleted {deleted}",
                )

            formal_after = _formal_fingerprints(connection)
            if formal_after != plan["formal_fingerprints"]:
                raise ImportFinalizeError(
                    "IMPORT_FINALIZE_FORMAL_DATA_CHANGED",
                    "Formal table fingerprints changed during finalize",
                )
            integrity = connection.execute("PRAGMA integrity_check").fetchone()[0]
            foreign_keys = connection.execute("PRAGMA foreign_key_check").fetchall()
            if integrity != "ok" or foreign_keys:
                raise ImportFinalizeError(
                    "IMPORT_FINALIZE_INTEGRITY_FAILED",
                    f"integrity={integrity}, foreign_key_violations={len(foreign_keys)}",
                )

            job = _job_row(connection, import_job_id)
            summary = _loads(job["summary_json"])
            lifecycle = summary.setdefault("import_lifecycle", {})
            lifecycle["intermediate_cleanup"] = {
                "status": "completed",
                "completed_at": datetime.now(timezone.utc).isoformat(),
                "deleted": deleted,
                "recovery_manifest": recovery["manifest"],
                "recovery_sha256": recovery["recovery_sha256"],
                "formal_fingerprints_verified": True,
                "integrity_check": integrity,
                "foreign_key_violations": 0,
            }
            connection.execute(
                "UPDATE import_jobs SET summary_json = ? WHERE id = ?",
                (_dumps(summary), import_job_id),
            )
            _mark_recovery_manifest(
                Path(recovery["manifest"]),
                "committing",
            )
            connection.commit()
        except Exception as error:
            connection.rollback()
            if "recovery" in locals():
                _mark_recovery_manifest(
                    Path(recovery["manifest"]),
                    "rolled_back",
                    error=type(error).__name__,
                )
            raise

    manifest_warning = None
    try:
        _mark_recovery_manifest(
            Path(recovery["manifest"]),
            "applied",
            committed_at=datetime.now(timezone.utc).isoformat(),
        )
    except OSError as error:
        manifest_warning = (
            "database cleanup committed; recovery manifest state update failed: "
            f"{type(error).__name__}"
        )

    return {
        "schema_version": "import-finalize-v1",
        "mode": "apply",
        "result": (
            "finalized_with_recovery_state_warning"
            if manifest_warning
            else "finalized"
        ),
        "import_job_id": import_job_id,
        "job_status": plan["job_status"],
        "deleted": deleted,
        "formal_fingerprints": formal_after,
        "integrity_check": "ok",
        "foreign_key_violations": 0,
        "recovery": recovery,
        "warning": manifest_warning,
    }


def restore_import_review(
    db_path: str | Path, import_job_id: str, *, manifest_path: str | Path, destination: str | Path,
) -> dict:
    """Recover this job's review detail in a new database. Never alter the live database or reopen approval."""
    source = resolve_project_path(db_path).resolve(strict=True)
    path = resolve_project_path(manifest_path)
    target = resolve_project_path(destination)
    if (not target.parent.is_dir() or target.parent.resolve() != target.parent or os.path.lexists(target)
            or any(os.path.lexists(str(target) + suffix) for suffix in ("-wal", "-shm", "-journal"))
            or target.is_relative_to(PROJECT_ROOT / "data") or target.is_relative_to(PROJECT_ROOT / "frontend")):
        raise ImportFinalizeError("IMPORT_RECOVERY_PATH", "Use a new, separate recovery database")
    with tempfile.TemporaryDirectory(dir=target.parent) as staging:
        candidate = Path(staging) / "review.sqlite3"
        with closing(_connect_readonly(source)) as origin, closing(sqlite3.connect(candidate)) as copy:
            origin.backup(copy)
            copy.execute("PRAGMA journal_mode=DELETE")
        with closing(_connect_write(candidate)) as db, db:
            db.execute("BEGIN IMMEDIATE")
            plan = _finalize_plan(db, import_job_id)
            cleanup = plan["cleanup"]
            if plan["result"] != "already_finalized" or not cleanup.get("recovery_sha256"):
                raise ImportFinalizeError("IMPORT_RECOVERY_MISMATCH", "A finalized job with a bound receipt is required")
            record, tables = _read_recovery(path, cleanup["recovery_sha256"], import_job_id)
            current = dict(db.execute("SELECT * FROM import_jobs WHERE id=?", (import_job_id,)).fetchone())
            expected = _loads(record["job_summary_json"])
            expected.setdefault("import_lifecycle", {})["intermediate_cleanup"] = cleanup
            if (record["state"] not in {"committing", "applied"} or record["delete_counts"] != cleanup["deleted"]
                    or record["formal_fingerprints"] != plan["formal_fingerprints"]
                    or _loads(current["summary_json"]) != expected
                    or {**current, "summary_json": record["job_summary_json"]} != record["job"]):
                raise ImportFinalizeError("IMPORT_RECOVERY_DRIFT", "Database changed after the selected cleanup")
            for table in reversed(INTERMEDIATE_TABLES):
                columns = [row["name"] for row in db.execute(f"PRAGMA table_info({table})")]
                if any(set(row) != set(columns) for row in tables[table]):
                    raise ImportFinalizeError("IMPORT_RECOVERY_SCHEMA", table)
                placeholders = ", ".join("?" for _ in columns)
                db.executemany(f"INSERT INTO {table} ({', '.join(columns)}) VALUES ({placeholders})",
                               ([row[key] for key in columns] for row in tables[table]))
            db.execute("UPDATE import_jobs SET summary_json=? WHERE id=?", (record["job_summary_json"], import_job_id))
            if plan["job_status"] == "approved":
                validate_approved_job(db, import_job_id)
            if (_intermediate_counts(db, import_job_id) != record["delete_counts"]
                    or _formal_fingerprints(db) != record["formal_fingerprints"]
                    or db.execute("PRAGMA integrity_check").fetchone()[0] != "ok"
                    or db.execute("PRAGMA foreign_key_check").fetchone()):
                raise ImportFinalizeError("IMPORT_RECOVERY_INTEGRITY", "Restored database verification failed")
        os.link(candidate, target)  # Same filesystem, exclusive publication. No partial result or replacement.
    return {"result": "restored_review_copy", "destination": str(target), "import_job_id": import_job_id,
            "job_status": plan["job_status"], "restored": record["delete_counts"]}
