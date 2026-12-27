"""Read-only user database checks shared by Web and desktop startup."""
from __future__ import annotations

import os
import sqlite3
import stat
from contextlib import closing, contextmanager
from pathlib import Path

CURRENT = "user_schema_0.3"
PREVIOUS = "user_schema_0.2"
# Common identity from plan_user_schema_0_3_migration.mjs. Optional extensions
# (including context_json) and workspace-specific tables are not version gates.
_REQUIRED = {
    "user_meta": {"key", "value"},
    "user_favorites": {"id", "target_ref", "note", "created_at", "updated_at"},
    "user_notes": {"id", "target_ref", "body", "created_at", "updated_at"},
    "user_change_logs": {"id", "action", "target_ref", "payload_json", "created_at"},
    "user_schema_migrations": {"version"},
}
_NOTE_FIELDS = {"status", "page_route", "page_title", "anchor_type", "object_type", "object_title", "tags_json"}


def has_unique_key(db: sqlite3.Connection, table: str, columns: tuple[str, ...]) -> bool:
    """Check an entire persisted key, excluding partial, expression and wider indexes."""
    if not columns or any(not name for name in columns) or len(set(columns)) != len(columns):
        return False
    indexed_primary = False
    for name, origin in db.execute(
        "SELECT name, origin FROM pragma_index_list(?, 'main') WHERE [unique] = 1 AND partial = 0", (table,)
    ):
        indexed_primary |= origin == "pk"
        # Keep duplicate columns and NULL expression slots in the length check.
        actual = [row[0] for row in db.execute("SELECT name FROM pragma_index_info(?, 'main')", (name,))]
        if len(actual) == len(columns) and set(actual) == set(columns):
            return True
    if indexed_primary or len(columns) != 1:
        return False
    # An INTEGER PRIMARY KEY can alias rowid without a backing index.
    primary = db.execute("SELECT name, type FROM pragma_table_info(?, 'main') WHERE pk > 0", (table,)).fetchall()
    return len(primary) == 1 and primary[0][0] == columns[0] and primary[0][1].upper() == "INTEGER"


def inspect_connection(db: sqlite3.Connection) -> str:
    """Read only schema and schema_version, never notes, favorites or other records."""
    tables = {row[0] for row in db.execute("SELECT name FROM sqlite_schema WHERE type='table'")}
    if not _REQUIRED.keys() <= tables:
        raise ValueError("用户库缺少必要的表，请保留原件并核对备份。")
    versions = db.execute("SELECT value FROM user_meta WHERE key='schema_version'").fetchmany(2)
    if len(versions) != 1 or versions[0][0] not in {PREVIOUS, CURRENT}:
        raise ValueError("用户库版本缺失或不受支持，请使用匹配的应用版本或恢复已核验的备份。")
    version = versions[0][0]
    for table, required in _REQUIRED.items():
        if table == "user_notes" and version == CURRENT:
            required = required | _NOTE_FIELDS
        if not required <= {row[1] for row in db.execute(f"PRAGMA table_info({table})")}:
            raise ValueError("用户库必要字段不完整，请保留原件并核对备份。")
    if version == CURRENT and not (
        has_unique_key(db, "user_notes", ("id",))
        and has_unique_key(db, "user_favorites", ("target_ref",))
    ):
        raise ValueError("用户库缺少批注标识或收藏目标的唯一约束，请保留原件并核对备份。")
    return version


def check_user_file(db_path: Path) -> os.stat_result:
    info = db_path.lstat()
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
        raise ValueError("用户库须为独立的普通文件，不支持目录或链接。")
    return info


@contextmanager
def _readonly(db_path: Path):
    try:
        before = check_user_file(db_path)
        with closing(sqlite3.connect(db_path.absolute().as_uri() + "?mode=ro", uri=True)) as db:
            db.execute("PRAGMA trusted_schema=OFF")
            db.execute("BEGIN")
            yield db
            if not os.path.samestat(before, check_user_file(db_path)):
                raise ValueError("核对期间用户库已更换，请重新启动服务。")
    except (OSError, sqlite3.Error) as error:
        raise ValueError("用户库无法读取，请核对访问权限和备份完整性。") from error


def inspect_user_schema(db_path: Path, *, structure_only: bool = False) -> str:
    with _readonly(db_path) as db:
        version = inspect_connection(db)
        if not structure_only and db.execute("PRAGMA quick_check").fetchall() != [("ok",)]:
            raise ValueError("用户库完整性检查失败，请保留原件并核对备份。")
        return version
