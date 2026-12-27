"""Disk user schema gates and independent maturity startup in disposable profiles."""
from __future__ import annotations

import os
import sqlite3
import sys
import tempfile
import unittest
from argparse import Namespace
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from sapd_wiki import api_server as api, maturity_store, maturity_upgrade, user_schema  # noqa: E402


class WebUserSchema(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.path = self.root / "sapd_wiki_user.sqlite3"
        self.store = self.root / "maturity"
        self.args = Namespace(port=0, host="127.0.0.1", static_dir=ROOT, user_db=self.path)
        for scope in (patch.dict(os.environ, SAPD_MATURITY_WORKSPACE_DIR="", SAPD_MATURITY_CANDIDATE_DIR=""),
                      patch.multiple(api, USER_DB_PATH=self.path, USER_STATE_EPHEMERAL=False, _USER_DB_IDENTITY=None)):
            scope.start()
            self.addCleanup(scope.stop)

    def seed(self):
        with closing(sqlite3.connect(self.path)) as db, db:
            api._initialize_user_schema(db)
            db.execute("INSERT INTO user_notes (id, target_ref, body) VALUES ('A', 'unit', '合成说明')")

    def fail_launch(self, reason):
        original = self.path.read_bytes()
        with patch.object(api, "configure_runtime_paths") as configure, patch.object(api, "LocalWebServer") as server:
            with self.assertRaisesRegex(ValueError, reason):
                api.serve(self.args)
            server.assert_not_called()
            configure.assert_not_called()
        self.assertEqual(self.path.read_bytes(), original)

    def test_failed_default_mount_or_unsupported_maturity_version_never_touches_user(self):
        self.seed()
        self.store.mkdir()
        self.fail_launch("标识")
        self.store.rmdir()
        maturity_store.init(self.store)
        live = self.store / "live" / maturity_upgrade.DATABASE
        with closing(sqlite3.connect(live)) as db:
            db.execute("PRAGMA user_version=99")
        original = live.read_bytes()
        self.fail_launch("版本")
        self.assertEqual(live.read_bytes(), original)

    def test_old_unknown_missing_or_incomplete_schema_never_upgraded_on_launch_or_use(self):
        self.seed()
        for sql, reason in (
            ("UPDATE user_meta SET value='user_schema_0.2' WHERE key='schema_version'", "备份.*升级"),
            ("UPDATE user_meta SET value='user_schema_9.0' WHERE key='schema_version'", "版本"),
            ("DELETE FROM user_meta WHERE key='schema_version'", "版本"),
            ("DROP TABLE user_notes", "必要"),
        ):
            with self.subTest(sql=sql):
                with closing(sqlite3.connect(self.path)) as db, db:
                    db.execute(sql)
                self.fail_launch(reason)
                original = self.path.read_bytes()
                with self.assertRaisesRegex(ValueError, reason):
                    api.ensure_user_db()
                self.assertEqual(self.path.read_bytes(), original)
                self.assertFalse(self.store.exists())

    def test_duplicate_note_ids_block_startup_and_running_writes(self):
        self.seed()
        api.ensure_user_db()
        with closing(sqlite3.connect(self.path)) as db, db:
            db.executescript("""
                ALTER TABLE user_notes RENAME TO before_restore;
                CREATE TABLE user_notes AS SELECT * FROM before_restore;
                DROP TABLE before_restore;
                INSERT INTO user_notes (id, target_ref, body) VALUES ('A', 'other', '另一条批注');
                CREATE UNIQUE INDEX partial_note ON user_notes(id) WHERE target_ref='unit';
                CREATE UNIQUE INDEX wider_note ON user_notes(id, target_ref);
            """)
        self.fail_launch("唯一约束")
        original = self.path.read_bytes()
        with self.assertRaisesRegex(ValueError, "唯一约束"):
            api.update_user_note("A", {"body": "不得同时覆盖"})
        with self.assertRaisesRegex(ValueError, "唯一约束"):
            api.delete_user_note("A")
        self.assertEqual(self.path.read_bytes(), original)

    def test_only_complete_single_column_keys_support_existing_write_contracts(self):
        with closing(sqlite3.connect(":memory:")) as db:
            api._initialize_user_schema(db)
            for table, column, other in (("user_notes", "id", "target_ref"), ("user_favorites", "target_ref", "id")):
                with self.subTest(table=table):
                    db.executescript(f"""
                        ALTER TABLE {table} RENAME TO before_restore;
                        CREATE TABLE {table} AS SELECT * FROM before_restore;
                        DROP TABLE before_restore;
                        CREATE INDEX plain_key ON {table}({column});
                        CREATE UNIQUE INDEX partial_key ON {table}({column}) WHERE {column} IS NOT NULL;
                        CREATE UNIQUE INDEX duplicate_key ON {table}({column}, {column});
                        CREATE UNIQUE INDEX wider_key ON {table}({column}, {other});
                        CREATE UNIQUE INDEX expression_key ON {table}({column}, lower({other}));
                        CREATE UNIQUE INDEX wrong_key ON {table}({other});
                    """)
                    with self.assertRaisesRegex(ValueError, "唯一约束"):
                        user_schema.inspect_connection(db)
                    db.execute("UPDATE user_meta SET value=? WHERE key='schema_version'", (user_schema.PREVIOUS,))
                    self.assertEqual(user_schema.inspect_connection(db), user_schema.PREVIOUS)
                    db.execute("UPDATE user_meta SET value=? WHERE key='schema_version'", (user_schema.CURRENT,))
                    db.execute(f'CREATE UNIQUE INDEX "restored {table}" ON {table}({column})')
                    self.assertEqual(user_schema.inspect_connection(db), user_schema.CURRENT)
                    for name in ("plain", "partial", "duplicate", "wider", "expression", "wrong"):
                        db.execute(f"DROP INDEX {name}_key")

    def test_shared_key_check_accepts_rowid_and_reordered_primary_but_not_partial_or_duplicate(self):
        with closing(sqlite3.connect(":memory:")) as db:
            db.executescript("""
                CREATE TABLE row_key (id INTEGER PRIMARY KEY);
                CREATE TABLE pair (a TEXT, b TEXT, PRIMARY KEY (b, a)) WITHOUT ROWID;
                CREATE TABLE damaged (a TEXT, b TEXT);
                CREATE UNIQUE INDEX partial_pair ON damaged(b, a) WHERE a IS NOT NULL;
                CREATE UNIQUE INDEX repeated_pair ON damaged(a, a);
                CREATE UNIQUE INDEX expression_pair ON damaged(a, lower(b));
                CREATE TEMP TABLE damaged (a TEXT PRIMARY KEY, b TEXT, UNIQUE(a, b));
            """)
            self.assertTrue(user_schema.has_unique_key(db, "row_key", ("id",)))
            self.assertTrue(user_schema.has_unique_key(db, "pair", ("a", "b")))
            self.assertFalse(user_schema.has_unique_key(db, "pair", ("a",)))
            for columns in ((), ("a",), ("a", "a"), ("a", "b"), ("a", "")):
                self.assertFalse(user_schema.has_unique_key(db, "damaged", columns))

    def test_supported_copy_without_extensions_and_runtime_replacement(self):
        self.seed()
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("DROP TABLE user_workspaces")
        data = self.path.read_bytes()
        self.assertEqual(user_schema.inspect_user_schema(self.path, structure_only=True), user_schema.CURRENT)
        with patch.object(api, "_initialize_user_schema", side_effect=AssertionError("unexpected DDL")):
            api.ensure_user_db()
            for _ in range(2):
                self.assertEqual(api.list_user_notes({})["notes"][0]["body"], "合成说明")
        self.assertEqual(self.path.read_bytes(), data)
        original = self.path.rename(self.root / "original.sqlite3")
        with self.assertRaisesRegex(ValueError, "更换|丢失"):
            api.list_user_notes({})
        self.assertFalse(self.path.exists())
        self.path.write_bytes(data)
        with self.assertRaisesRegex(ValueError, "更换"):
            api.upsert_user_favorite({"target_ref": "wrong-profile"})
        self.assertEqual(self.path.read_bytes(), original.read_bytes())
        # A deliberate restart may accept a valid independent user copy.
        with patch.object(api, "_USER_DB_IDENTITY", None):
            api.ensure_user_db()
            api.upsert_user_favorite({"target_ref": "accepted-copy"})
            self.assertEqual(api.list_user_favorites()["favorites"][0]["target_ref"], "accepted-copy")
            self.assertEqual(api.list_user_notes({})["notes"][0]["body"], "合成说明")
            self.assertEqual(original.read_bytes(), data)
            with closing(sqlite3.connect(self.path)) as db:
                self.assertIsNone(db.execute("SELECT 1 FROM sqlite_schema WHERE name='user_workspaces'").fetchone())
            with closing(sqlite3.connect(self.path)) as db, db:
                db.execute("UPDATE user_meta SET value='user_schema_9' WHERE key='schema_version'")
            future = self.path.read_bytes()
            with self.assertRaisesRegex(ValueError, "版本"):
                api.upsert_user_favorite({"target_ref": "future-profile"})
            self.assertEqual(self.path.read_bytes(), future)

    def test_first_use_empty_file_sidecars_and_links(self):
        self.path.touch()
        wal = self.path.with_name(self.path.name + "-wal")
        wal.write_bytes(b"retained")
        self.fail_launch("事务")
        self.assertEqual(wal.read_bytes(), b"retained")
        wal.unlink()
        api.ensure_user_db()
        self.assertEqual(user_schema.inspect_user_schema(self.path), user_schema.CURRENT)
        link = self.root / "alias.sqlite3"
        link.symlink_to(self.path)
        with self.assertRaisesRegex(ValueError, "链接"):
            user_schema.inspect_user_schema(link)


if __name__ == "__main__":
    unittest.main()
