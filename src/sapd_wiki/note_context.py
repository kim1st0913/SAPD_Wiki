"""Optional, versioned return coordinates for notes. Never migrate a live store."""
from __future__ import annotations

import json
import re
import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Any


_ID_FIELDS = frozenset({
    "environment_id", "segment_id", "object_id", "framework_id", "table_id",
    "row_id", "column_id", "document_id", "process_id", "reference_tab",
    "knowledge_version", "source_hash", "focus_id", "capability_id",
})
# Opaque identifiers only. Do not carry excerpts, URLs, local paths or site data.
_ID = re.compile(r"[\w.:\-@+()（）#｜|·]{1,256}")


def encode(value: Any) -> str | None:
    if value is None:
        return None
    if (not isinstance(value, dict) or type(value.get("v")) is not int
            or value["v"] != 1 or len(value) < 2):
        raise ValueError("invalid note context_json version or shape")
    for field, item in value.items():
        if field == "v":
            continue
        if field == "page_number":
            if type(item) is not int or not 1 <= item <= 1_000_000:
                raise ValueError("invalid note page_number")
        elif field not in _ID_FIELDS or not isinstance(item, str) or not _ID.fullmatch(item):
            raise ValueError("invalid note context_json coordinate")
    encoded = json.dumps(value, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    if len(encoded.encode("utf-8")) > 4096:
        raise ValueError("note context_json too large")
    return encoded


def decode_note(note: dict[str, Any]) -> None:
    raw = note.pop("context_json", None)
    if raw is None:
        return
    try:
        if not isinstance(raw, str) or len(raw) > 4096:
            raise ValueError("invalid stored note context")
        parsed = json.loads(raw)
        if encode(parsed) is None:
            raise ValueError("missing stored context")
        note["context_json"] = parsed
    except (ValueError, TypeError, RecursionError):
        # A corrupt coordinate must not become a legacy jump to a similar object.
        note["context_invalid"] = True


def supported(connection: sqlite3.Connection) -> bool:
    return any(row[1] == "context_json" for row in connection.execute("PRAGMA table_info(user_notes)"))


def select_columns(connection: sqlite3.Connection, legacy: str) -> str:
    return legacy + (", context_json" if supported(connection) else "")


def save(connection: sqlite3.Connection, note_id: str, value: Any) -> None:
    encoded = encode(value)
    if encoded is not None and supported(connection):
        connection.execute("UPDATE user_notes SET context_json = ? WHERE id = ?", (encoded, note_id))


def enable_for_memory(connection: sqlite3.Connection) -> None:
    """Only called for ephemeral databases or a newly created rehearsal copy."""
    if connection.execute("PRAGMA database_list").fetchone()[2]:
        raise ValueError("note context must be rehearsed in memory")
    if not supported(connection):
        connection.execute("ALTER TABLE user_notes ADD COLUMN context_json TEXT")


def rehearse_copy(source: Path, destination: Path) -> None:
    """Take a consistent read-only snapshot. Keep the source as recovery point."""
    with closing(sqlite3.connect(source.resolve(strict=True).as_uri() + "?mode=ro", uri=True)) as original, \
            closing(sqlite3.connect(":memory:")) as snapshot:
        original.backup(snapshot)
        if snapshot.execute("SELECT value FROM user_meta WHERE key='schema_version'").fetchone() != ("user_schema_0.3",):
            raise ValueError("expected a user_schema_0.3 copy")
        enable_for_memory(snapshot)
        if snapshot.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
            raise ValueError("invalid user database snapshot")
        # Never replace the source, a previous rehearsal, or an existing backup.
        destination.touch(mode=0o600, exist_ok=False)
        with closing(sqlite3.connect(destination)) as target:
            snapshot.backup(target)
