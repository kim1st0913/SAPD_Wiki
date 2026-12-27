from __future__ import annotations

import hashlib
import json
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from contextlib import closing
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

from sapd_wiki.candidates import ObjectCandidate, ParseResult, RelationCandidate, SourceRef, ValidationMessage
from sapd_wiki.db import connect, run_migrations
from sapd_wiki.exports import (
    _capability_standard_mapping_rows, _latest_xlsx_source_paths,
    export_capability_workbench, export_items, export_second_batch_summary, export_shared_lookups,
)
from sapd_wiki.import_lifecycle import (
    ImportFinalizeError, INTERMEDIATE_TABLES, restore_import_review,
    finalize_import,
    require_project_database_write_permission,
)
from sapd_wiki.paths import DEFAULT_DB_PATH
from sapd_wiki.loader import ImportApprovalError, approve_import
from sapd_wiki.import_review import digest, keep_manual, prepare_review
from sapd_wiki.import_publication import validate_approved_job
from sapd_wiki.source_files import register_source_file
from sapd_wiki.staging import write_staging


def file_hash(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


class ImportApprovalLifecycleTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory(prefix="sapd-import-lifecycle-")
        self.root = Path(self.temp.name)
        self.db_path = self.root / "base.sqlite3"
        self.user_path = self.root / "user.sqlite3"
        self.user_path.write_bytes(b"user-data-sentinel")
        self.user_hash = file_hash(self.user_path)
        run_migrations(self.db_path)
        self.source_file_id = "source-1"
        with closing(connect(self.db_path)) as connection, connection:
            connection.execute(
                """
                INSERT INTO source_files (
                  id, file_name, file_type, file_path, file_hash, file_size,
                  usage_policy, sensitive_level, status
                )
                VALUES (?, 'source.xlsx', 'xlsx', 'source.xlsx', 'hash-1', 10,
                        'import_source', 'internal', 'active')
                """,
                (self.source_file_id,),
            )

    def tearDown(self) -> None:
        self.assertEqual(file_hash(self.user_path), self.user_hash)
        self.temp.cleanup()

    @staticmethod
    def preview(connection, job_id):
        preview = prepare_review(connection, job_id, ["Sheet1"], [])
        connection.execute(
            "UPDATE import_jobs SET summary_json=json_set(summary_json, '$.stage_summary.review_preview', json(?)) WHERE id=?",
            (json.dumps(preview), job_id),
        )

    def create_job(
        self,
        *,
        status: str = "reviewing",
        source_cell: str = "A1",
        raw_value: str = "Alpha",
        with_item: bool = True,
    ) -> str:
        job_id = str(uuid.uuid4())
        with closing(connect(self.db_path)) as connection, connection:
            connection.execute(
                """
                INSERT INTO import_jobs (
                  id, source_file_id, job_type, status, summary_json
                )
                VALUES (?, ?, 'reimport', ?, ?)
                """,
                (
                    job_id,
                    self.source_file_id,
                    status,
                    json.dumps(
                        {
                            "selected_sheets": ["Sheet1"],
                            "stage_summary": {"validations": []},
                        }
                    ),
                ),
            )
            if with_item:
                connection.execute(
                    """
                    INSERT INTO staging_items (
                      id, import_job_id, proposed_action, matched_item_id,
                      type, code, title, description, metadata_json,
                      source_reference_json, validation_status
                    )
                    VALUES (?, ?, 'create', NULL, 'test_type', 'T-1',
                            'Alpha', 'Description', ?, ?, 'ok')
                    """,
                    (
                        f"staging-{job_id}",
                        job_id,
                        json.dumps({"object_key": "test_type::T-1::Alpha"}),
                        json.dumps(
                            [
                                {
                                    "source_sheet": "Sheet1",
                                    "source_row": 1,
                                    "source_column": "A",
                                    "source_cell": source_cell,
                                    "raw_value": raw_value,
                                }
                            ]
                        ),
                    ),
                )
            if status == "reviewing" and with_item:
                self.preview(connection, job_id)
        return job_id

    def create_stable_identity_job(self) -> str:
        job_id = self.create_job(with_item=False)
        with closing(connect(self.db_path)) as connection, connection:
            connection.executemany(
                """
                INSERT INTO staging_items (
                  id, import_job_id, proposed_action, matched_item_id,
                  type, code, title, description, metadata_json,
                  source_reference_json, validation_status
                ) VALUES (?, ?, 'create', NULL, 'test_type', ?, ?, ?, ?, ?, 'ok')
                """,
                [
                    (
                        f"{job_id}-source",
                        job_id,
                        "T-SOURCE",
                        "Source",
                        "Source description",
                        json.dumps(
                            {
                                "stable_key": "test_type:T-SOURCE",
                                "object_key": "test_type::T-SOURCE::Source",
                            }
                        ),
                        json.dumps(
                            [
                                {
                                    "source_sheet": "Sheet1",
                                    "source_row": 1,
                                    "source_column": "A",
                                    "source_cell": "A1",
                                    "raw_value": "Source",
                                }
                            ]
                        ),
                    ),
                    (
                        f"{job_id}-target",
                        job_id,
                        "T-TARGET",
                        "Target",
                        "Target description",
                        json.dumps(
                            {
                                "stable_key": "test_type:T-TARGET",
                                "object_key": "test_type::T-TARGET::Target",
                            }
                        ),
                        json.dumps(
                            [
                                {
                                    "source_sheet": "Sheet1",
                                    "source_row": 2,
                                    "source_column": "A",
                                    "source_cell": "A2",
                                    "raw_value": "Target",
                                }
                            ]
                        ),
                    ),
                ],
            )
            connection.execute(
                """
                INSERT INTO staging_relations (
                  id, import_job_id, proposed_action, matched_relation_id,
                  source_item_key, target_item_key, relation_type,
                  metadata_json, source_reference_json, validation_status
                ) VALUES (?, ?, 'create', NULL, ?, ?, 'supports', ?, ?, 'ok')
                """,
                (
                    f"{job_id}-relation",
                    job_id,
                    "test_type::T-SOURCE::Source",
                    "test_type::T-TARGET::Target",
                    json.dumps({"stable_key": "T-SOURCE:supports:T-TARGET"}),
                    json.dumps(
                        [
                            {
                                "source_sheet": "Sheet1",
                                "source_row": 3,
                                "source_column": "B",
                                "source_cell": "B3",
                                "raw_value": "Source supports Target",
                            }
                        ]
                    ),
                ),
            )
            self.preview(connection, job_id)
        return job_id

    def table_counts(self) -> dict[str, int]:
        with closing(connect(self.db_path)) as connection, connection:
            return {
                table: connection.execute(
                    f"SELECT COUNT(*) FROM {table}"
                ).fetchone()[0]
                for table in (
                    "knowledge_items",
                    "knowledge_relations",
                    "source_references",
                    "change_logs",
                    "review_decisions",
                )
            }

    def job_status(self, job_id: str) -> str:
        with closing(connect(self.db_path)) as connection, connection:
            return connection.execute(
                "SELECT status FROM import_jobs WHERE id = ?",
                (job_id,),
            ).fetchone()["status"]

    def test_duplicate_approval_is_rejected_without_second_write(self) -> None:
        job_id = self.create_job()
        with closing(connect(self.db_path)) as connection, connection:
            summary = approve_import(connection, job_id)
        self.assertEqual(summary.items_created, 1)
        self.assertEqual(summary.source_references_created, 1)
        self.assertEqual(summary.source_references_reused, 0)
        before = self.table_counts()

        with closing(connect(self.db_path)) as connection, connection:
            with self.assertRaisesRegex(
                ImportApprovalError,
                "IMPORT_ALREADY_APPROVED",
            ):
                approve_import(connection, job_id)
        self.assertEqual(self.table_counts(), before)

    def test_new_import_assigns_stable_identity_and_reimport_keeps_it(self) -> None:
        first_job = self.create_stable_identity_job()
        with closing(connect(self.db_path)) as connection, connection:
            first = approve_import(connection, first_job)
            first_items = connection.execute(
                """
                SELECT id, code, stable_key, stable_ref, public_id
                FROM knowledge_items ORDER BY code
                """
            ).fetchall()
            first_relation = connection.execute(
                """
                SELECT id, stable_key, stable_ref, public_id
                FROM knowledge_relations
                """
            ).fetchone()

        self.assertEqual(first.items_created, 2)
        self.assertEqual(first.relations_created, 1)
        expected_item_refs = {
            "T-SOURCE": "base:test_type:test_type:T-SOURCE",
            "T-TARGET": "base:test_type:test_type:T-TARGET",
        }
        for item in first_items:
            stable_ref = expected_item_refs[item["code"]]
            self.assertEqual(item["stable_key"], f"test_type:{item['code']}")
            self.assertEqual(item["stable_ref"], stable_ref)
            self.assertEqual(
                item["public_id"],
                f"ki_{hashlib.sha256(stable_ref.encode('utf-8')).hexdigest()[:16]}",
            )
        expected_relation_ref = "base_relation:supports:T-SOURCE:supports:T-TARGET"
        self.assertEqual(first_relation["stable_key"], "T-SOURCE:supports:T-TARGET")
        self.assertEqual(first_relation["stable_ref"], expected_relation_ref)
        self.assertEqual(
            first_relation["public_id"],
            f"kr_{hashlib.sha256(expected_relation_ref.encode('utf-8')).hexdigest()[:16]}",
        )

        identity_before = {
            "items": [tuple(row) for row in first_items],
            "relation": tuple(first_relation),
        }
        repeated_job = self.create_stable_identity_job()
        with closing(connect(self.db_path)) as connection, connection:
            repeated = approve_import(connection, repeated_job)
            identity_after = {
                "items": [
                    tuple(row)
                    for row in connection.execute(
                        """
                        SELECT id, code, stable_key, stable_ref, public_id
                        FROM knowledge_items ORDER BY code
                        """
                    ).fetchall()
                ],
                "relation": tuple(
                    connection.execute(
                        """
                        SELECT id, stable_key, stable_ref, public_id
                        FROM knowledge_relations
                        """
                    ).fetchone()
                ),
            }

        self.assertEqual(repeated.items_created, 0)
        self.assertEqual(repeated.items_updated, 2)
        self.assertEqual(repeated.relations_created, 0)
        self.assertEqual(repeated.source_references_created, 0)
        self.assertEqual(repeated.source_references_reused, 3)
        self.assertEqual(identity_after, identity_before)

    def test_stable_identity_insert_failure_rolls_back_entire_approval(self) -> None:
        job_id = self.create_stable_identity_job()
        with closing(connect(self.db_path)) as connection, connection:
            connection.execute(
                """
                CREATE TRIGGER reject_relation_stable_identity
                BEFORE INSERT ON knowledge_relations
                WHEN NEW.stable_ref IS NOT NULL
                BEGIN
                  SELECT RAISE(ABORT, 'injected stable identity failure');
                END
                """
            )

        with closing(connect(self.db_path)) as connection, connection:
            with self.assertRaisesRegex(sqlite3.IntegrityError, "injected stable identity failure"):
                approve_import(connection, job_id)

        self.assertEqual(self.job_status(job_id), "reviewing")
        self.assertEqual(
            self.table_counts(),
            {
                "knowledge_items": 0,
                "knowledge_relations": 0,
                "source_references": 0,
                "change_logs": 0,
                "review_decisions": 0,
            },
        )

    def test_wrong_states_and_missing_job_are_rejected(self) -> None:
        cases = {
            "pending": "IMPORT_NOT_STAGED",
            "parsed": "IMPORT_NOT_STAGED",
            "rejected": "IMPORT_JOB_CLOSED",
            "failed": "IMPORT_JOB_CLOSED",
        }
        for status, code in cases.items():
            job_id = self.create_job(status=status, with_item=False)
            with self.subTest(status=status), closing(connect(self.db_path)) as connection, connection:
                with self.assertRaisesRegex(ImportApprovalError, code):
                    approve_import(connection, job_id)
        with closing(connect(self.db_path)) as connection, connection:
            with self.assertRaisesRegex(
                ImportApprovalError,
                "IMPORT_JOB_NOT_FOUND",
            ):
                approve_import(connection, "missing")

    def test_concurrent_approval_only_commits_once(self) -> None:
        job_id = self.create_job()

        def approve_once() -> str:
            with closing(connect(self.db_path)) as connection, connection:
                try:
                    approve_import(connection, job_id)
                    return "approved"
                except ImportApprovalError as error:
                    return error.code

        with ThreadPoolExecutor(max_workers=2) as executor:
            results = list(executor.map(lambda _index: approve_once(), range(2)))
        self.assertCountEqual(
            results,
            ["approved", "IMPORT_ALREADY_APPROVED"],
        )
        self.assertEqual(self.table_counts()["source_references"], 1)
        self.assertEqual(self.table_counts()["change_logs"], 1)

    def test_approval_failure_rolls_back_and_keeps_reviewing(self) -> None:
        job_id = self.create_job()
        with closing(connect(self.db_path)) as connection, connection:
            connection.execute(
                """
                CREATE TRIGGER reject_source_reference
                BEFORE INSERT ON source_references
                BEGIN
                  SELECT RAISE(ABORT, 'injected failure');
                END
                """
            )
        with closing(connect(self.db_path)) as connection, connection:
            with self.assertRaisesRegex(sqlite3.IntegrityError, "injected failure"):
                approve_import(connection, job_id)
        self.assertEqual(self.job_status(job_id), "reviewing")
        self.assertEqual(
            self.table_counts(),
            {
                "knowledge_items": 0,
                "knowledge_relations": 0,
                "source_references": 0,
                "change_logs": 0,
                "review_decisions": 0,
            },
        )

    def test_source_reference_full_evidence_key_is_reused(self) -> None:
        first = self.create_job()
        with closing(connect(self.db_path)) as connection, connection:
            approve_import(connection, first)

        same = self.create_job()
        with closing(connect(self.db_path)) as connection, connection:
            summary = approve_import(connection, same)
        self.assertEqual(summary.source_references_created, 0)
        self.assertEqual(summary.source_references_reused, 1)
        self.assertEqual(self.table_counts()["source_references"], 1)

        changed = self.create_job(source_cell="B1")
        with closing(connect(self.db_path)) as connection, connection:
            summary = approve_import(connection, changed)
        self.assertEqual(summary.source_references_created, 1)
        self.assertEqual(summary.source_references_reused, 0)
        self.assertEqual(self.table_counts()["source_references"], 2)

    def test_empty_selected_sheet_deprecates_its_last_item_type(self) -> None:
        job_id = self.create_job(with_item=False)
        with closing(connect(self.db_path)) as connection, connection:
            connection.execute(
                """
                INSERT INTO knowledge_items (
                  id, type, code, title, status, source_file_id, source_hash, metadata_json
                ) VALUES ('removed-item', 'removed_type', 'R-1', 'Removed item',
                          'active', ?, ?, '{}')
                """,
                (self.source_file_id, self.user_hash),
            )
            connection.execute(
                """
                INSERT INTO source_references (
                  id, target_type, target_id, source_file_id, source_sheet,
                  source_row, source_column, source_cell, raw_value, source_hash
                ) VALUES ('removed-item-ref', 'item', 'removed-item', ?,
                          'Sheet1', 1, 'A', 'A1', 'removed', ?)
                """,
                (self.source_file_id, self.user_hash),
            )
            self.preview(connection, job_id)
            connection.commit()
            summary = approve_import(connection, job_id)
            item = connection.execute(
                "SELECT status FROM knowledge_items WHERE id = 'removed-item'"
            ).fetchone()

        self.assertEqual(summary.items_deprecated, 1)
        self.assertEqual(item["status"], "deprecated")

    def test_unresolved_staging_relation_does_not_delete_existing_relation(self) -> None:
        job_id = self.create_job()
        with closing(connect(self.db_path)) as connection, connection:
            connection.execute(
                """
                INSERT INTO knowledge_items (
                  id, type, code, title, status, source_file_id, source_hash, metadata_json
                ) VALUES ('existing-target', 'test_type', 'T-2', 'Existing target',
                          'active', ?, 'hash-1', ?)
                """,
                (
                    self.source_file_id,
                    json.dumps({"object_key": "test_type::T-2::Existing target"}),
                ),
            )
            connection.execute(
                """
                INSERT INTO knowledge_relations (
                  id, source_item_id, target_item_id, relation_type,
                  confidence, source_file_id, import_job_id, metadata_json
                ) VALUES ('existing-relation', 'existing-target', 'existing-target',
                          'supports', 'exact', ?, ?, '{}')
                """,
                (self.source_file_id, job_id),
            )
            connection.execute(
                """
                INSERT INTO source_references (
                  id, target_type, target_id, source_file_id, source_sheet,
                  source_row, source_column, source_cell, raw_value, source_hash
                ) VALUES ('existing-relation-ref', 'relation', 'existing-relation', ?,
                          'Sheet1', 1, 'A', 'A1', 'existing relation', 'hash-1')
                """,
                (self.source_file_id,),
            )
            connection.execute(
                """
                INSERT INTO staging_relations (
                  id, import_job_id, proposed_action, matched_relation_id,
                  source_item_key, target_item_key, relation_type,
                  metadata_json, source_reference_json, validation_status
                ) VALUES (?, ?, 'create', NULL, ?, ?, 'supports', '{}', '[]', 'ok')
                """,
                (
                    f"staging-relation-{job_id}",
                    job_id,
                    "test_type::T-1::Alpha",
                    "test_type::missing::Missing endpoint",
                ),
            )
            self.preview(connection, job_id)
            connection.commit()
            with self.assertRaisesRegex(ImportApprovalError, "UNRESOLVED_ENDPOINT"):
                approve_import(connection, job_id)
            relation = connection.execute(
                "SELECT id FROM knowledge_relations WHERE id = 'existing-relation'"
            ).fetchone()
            source_ref = connection.execute(
                "SELECT id FROM source_references WHERE id = 'existing-relation-ref'"
            ).fetchone()
            decision = connection.execute(
                """
                SELECT decision FROM review_decisions
                WHERE import_job_id = ? AND staging_type = 'relation'
                """,
                (job_id,),
            ).fetchone()

        self.assertEqual(self.job_status(job_id), "reviewing")
        self.assertEqual(self.table_counts()["knowledge_items"], 1)
        self.assertEqual(self.table_counts()["change_logs"], 0)
        self.assertIsNotNone(relation)
        self.assertIsNotNone(source_ref)
        self.assertEqual(decision["decision"], "needs_fix")

    def test_finalize_dry_run_apply_and_repeat(self) -> None:
        job_id = self.create_job()
        with closing(connect(self.db_path)) as connection, connection:
            approve_import(connection, job_id)
        before_hash = file_hash(self.db_path)
        dry_run = finalize_import(self.db_path, job_id)
        self.assertEqual(dry_run["mode"], "dry-run")
        self.assertEqual(dry_run["result"], "ready")
        self.assertEqual(
            dry_run["delete_counts"],
            {
                "review_decisions": 1,
                "staging_relations": 0,
                "staging_items": 1,
            },
        )
        self.assertEqual(file_hash(self.db_path), before_hash)

        formal_before = dry_run["formal_fingerprints"]
        applied = finalize_import(
            self.db_path,
            job_id,
            apply=True,
            output_root=self.root / "recovery",
        )
        self.assertEqual(applied["result"], "finalized")
        self.assertEqual(applied["formal_fingerprints"], formal_before)
        self.assertTrue(Path(applied["recovery"]["manifest"]).is_file())
        self.assertEqual(
            json.loads(
                Path(applied["recovery"]["manifest"]).read_text(encoding="utf-8")
            )["state"],
            "applied",
        )
        with closing(connect(self.db_path)) as connection, connection:
            counts = {
                table: connection.execute(
                    f"SELECT COUNT(*) FROM {table} WHERE import_job_id = ?",
                    (job_id,),
                ).fetchone()[0]
                for table in (
                    "review_decisions",
                    "staging_relations",
                    "staging_items",
                )
            }
            summary = json.loads(
                connection.execute(
                    "SELECT summary_json FROM import_jobs WHERE id = ?",
                    (job_id,),
                ).fetchone()["summary_json"]
            )
        self.assertEqual(counts, {key: 0 for key in counts})
        self.assertEqual(
            summary["import_lifecycle"]["intermediate_cleanup"]["status"],
            "completed",
        )

        with closing(connect(self.db_path)) as connection, connection:
            connection.execute(
                """
                INSERT INTO staging_items (
                  id, import_job_id, proposed_action, type, title,
                  metadata_json, source_reference_json, validation_status
                ) VALUES (?, ?, 'create', 'test', 'drift', '{}', '[]', 'ok')
                """,
                (f"drift-{job_id}", job_id),
            )
        with self.assertRaisesRegex(
            ImportFinalizeError,
            "IMPORT_FINALIZE_STATE_DRIFT",
        ):
            finalize_import(self.db_path, job_id)

        with closing(connect(self.db_path)) as connection, connection:
            connection.execute(
                "DELETE FROM staging_items WHERE import_job_id = ?",
                (job_id,),
            )
        repeated = finalize_import(
            self.db_path,
            job_id,
            apply=True,
            output_root=self.root / "recovery",
        )
        self.assertEqual(repeated["result"], "already_finalized")
        self.assertEqual(
            repeated["delete_counts"],
            {key: 0 for key in counts},
        )

    def test_finalize_failure_marks_recovery_package_rolled_back(self) -> None:
        job_id = self.create_job(status="rejected")
        with closing(connect(self.db_path)) as connection, connection:
            connection.execute(
                """
                CREATE TRIGGER reject_staging_delete
                BEFORE DELETE ON staging_items
                BEGIN
                  SELECT RAISE(ABORT, 'delete blocked');
                END
                """
            )
        output_root = self.root / "failed-recovery"
        with self.assertRaisesRegex(sqlite3.IntegrityError, "delete blocked"):
            finalize_import(
                self.db_path,
                job_id,
                apply=True,
                output_root=output_root,
            )
        manifests = list(output_root.rglob("manifest.json"))
        self.assertEqual(len(manifests), 1)
        self.assertEqual(
            json.loads(manifests[0].read_text(encoding="utf-8"))["state"],
            "rolled_back",
        )
        self.assertEqual(self.job_status(job_id), "rejected")

    def test_approve_cli_requires_explicit_real_database_write_flag(self) -> None:
        with self.assertRaisesRegex(ValueError, "--allow-project-db-write"):
            require_project_database_write_permission(
                DEFAULT_DB_PATH,
                allowed=False,
            )

    def test_finalize_rejects_open_job(self) -> None:
        for status in ("reviewing", "pending", "parsed"):
            job_id = self.create_job(status=status, with_item=False)
            with self.subTest(status=status):
                with self.assertRaisesRegex(
                    ImportFinalizeError,
                    "IMPORT_JOB_NOT_FINALIZABLE",
                ):
                    finalize_import(self.db_path, job_id)

    def test_default_second_batch_export_uses_latest_approved(self) -> None:
        approved = self.create_job(status="approved", with_item=False)
        rejected = self.create_job(status="rejected", with_item=False)
        with closing(connect(self.db_path)) as connection, connection:
            connection.execute(
                "UPDATE import_jobs SET finished_at = '2026-01-01 00:00:00' WHERE id = ?",
                (approved,),
            )
            connection.execute(
                "UPDATE import_jobs SET finished_at = '2026-01-02 00:00:00' WHERE id = ?",
                (rejected,),
            )
        output = self.root / "second-batch.json"
        with closing(connect(self.db_path)) as connection, connection:
            export_second_batch_summary(connection, output_path=output)
        payload = json.loads(output.read_text(encoding="utf-8"))
        self.assertEqual(payload["import_job_id"], approved)
        self.assertEqual(payload["job_status"], "approved")

        diagnostic = self.root / "rejected.json"
        with closing(connect(self.db_path)) as connection, connection:
            export_second_batch_summary(
                connection,
                output_path=diagnostic,
                import_job_id=rejected,
            )
        diagnostic_payload = json.loads(
            diagnostic.read_text(encoding="utf-8")
        )
        self.assertEqual(diagnostic_payload["job_status"], "rejected")

    def test_default_export_fails_when_no_job_is_approved(self) -> None:
        job_id = self.create_job(status="rejected", with_item=False)
        self.assertTrue(job_id)
        output = self.root / "should-not-exist" / "summary.json"
        with closing(connect(self.db_path)) as connection, connection:
            with self.assertRaisesRegex(ValueError, "NO_APPROVED_IMPORT_JOB"):
                export_second_batch_summary(connection, output_path=output)
        self.assertFalse(output.parent.exists())


class ImportReviewGuardTests(unittest.TestCase):
    """OI-203. Independent synthetic versions of the j1–j8 counterexamples."""

    def setUp(self):
        temp = tempfile.TemporaryDirectory(prefix="sapd-review-")
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        database = self.root / "base.sqlite3"
        run_migrations(database)
        self.conn = connect(database)
        self.addCleanup(self.conn.close)
        self.conn.execute(
            """INSERT INTO source_files(id,file_name,file_type,file_path,file_hash,usage_policy)
               VALUES ('s','test.xlsx','xlsx','test.xlsx','hash','import_source')"""
        )

    def stage(self, job, *, title="服务", relation=False, missing=False, level=None, empty=False, sheet="Sheet1"):
        left = ObjectCandidate("security_technical_service", title, "S1", sources=[SourceRef(sheet, 1)])
        right = ObjectCandidate("capability_focus", "关注点", "F1", sources=[SourceRef(sheet, 2)])
        edges = [RelationCandidate(left.key, "missing::target" if missing else right.key,
                                   "supports_focus", "服务关联", sources=[SourceRef(sheet, 3)])]
        result = ParseResult(
            objects=[] if empty else [left, right],
            relations=edges if relation or missing else [],
            validations=[ValidationMessage(level, sheet, 1, "合成校验")] if level else [],
        )
        self.conn.execute(
            """INSERT OR IGNORE INTO import_jobs(id,source_file_id,job_type,status)
               VALUES (?,'s','reimport','reviewing')""", (job,),
        )
        summary = write_staging(self.conn, job, result, selected_sheets=[sheet])
        self.conn.commit()
        return summary.review_preview

    def formal(self):
        return {
            table: [tuple(row) for row in self.conn.execute(f"SELECT * FROM {table} ORDER BY id")]
            for table in ("knowledge_items", "knowledge_relations", "source_references", "change_logs")
        }

    def blocked(self, job, code):
        self.conn.commit()
        original = self.formal()
        with self.assertRaisesRegex(ImportApprovalError, code):
            approve_import(self.conn, job)
        self.assertEqual(original, self.formal())
        self.assertEqual(self.conn.execute("SELECT status FROM import_jobs WHERE id=?", (job,)).fetchone()[0],
                         "reviewing")
        decisions = self.conn.execute("SELECT decision FROM review_decisions WHERE import_job_id=?", (job,))
        self.assertEqual({r["decision"] for r in decisions}, {"needs_fix"})

    def test_j1_j2_preserve_manual_object_and_require_explicit_bound_decision(self):
        self.stage("j1", title="原始名称")
        self.assertEqual(approve_import(self.conn, "j1").items_created, 2)
        self.conn.execute(
            """UPDATE knowledge_items SET title='人工裁定',
               metadata_json=json_set(metadata_json,'$.manual_protected',1) WHERE code='S1'"""
        )
        preview = self.stage("j2", title="导入新名称")
        self.blocked("j2", "MANUAL_PROTECTED")
        target = preview["issues"][0]
        self.assertEqual(target["before"]["title"], "人工裁定")
        self.assertEqual(target["proposed"]["title"], "导入新名称")
        details = dict(staging_id=target["staging_id"], reviewer="资料负责人", reason="保留已复核原值")
        with self.assertRaisesRegex(ImportApprovalError, "IMPORT_PREVIEW_DRIFT"):
            keep_manual(self.conn, "j2", preview_digest="old", **details)
        keep_manual(self.conn, "j2", preview_digest=preview["digest"], **details)
        approve_import(self.conn, "j2")
        item = self.conn.execute("SELECT title,metadata_json FROM knowledge_items WHERE code='S1'").fetchone()
        self.assertEqual(item["title"], "人工裁定")
        self.assertEqual(json.loads(item["metadata_json"])["manual_protected"], 1)
        validate_approved_job(self.conn, "j2")

    def historical_preview(self, job):
        summary = json.loads(self.conn.execute("SELECT summary_json FROM import_jobs WHERE id=?", (job,)).fetchone()[0])
        preview = summary["stage_summary"]["review_preview"]
        preview["version"] = 1
        preview["digest"] = digest({k: v for k, v in preview.items() if k != "digest"})
        if "approval_summary" in summary:
            approved = summary["approval_summary"]
            approved["review_digest"] = preview["digest"]
            for sid, decision in approved["keep_manual"].items():
                note = {k: decision[k] for k in ("action", "reviewer", "reason")}
                note["preview_digest"] = preview["digest"]
                approved["keep_manual"][sid] = {**note, "decided_at": decision["decided_at"]}
                self.conn.execute("""UPDATE review_decisions SET note=? WHERE import_job_id=?
                                     AND staging_id=? AND decision='keep_manual'""", (json.dumps(note), job, sid))
        self.conn.execute("UPDATE import_jobs SET summary_json=? WHERE id=?", (json.dumps(summary), job))
        self.conn.commit()

    def test_v1_approved_preservation_is_readable_but_pending_requires_new_preview(self):
        self.stage("base")
        approve_import(self.conn, "base")
        self.conn.execute("UPDATE knowledge_items SET metadata_json=json_set(metadata_json,'$.manual_protected',1) WHERE code='S1'")
        preview = self.stage("history")
        keep_manual(self.conn, "history", staging_id=preview["issues"][0]["staging_id"],
                    preview_digest=preview["digest"], reviewer="负责人", reason="保留原值")
        approve_import(self.conn, "history")
        self.historical_preview("history")
        validate_approved_job(self.conn, "history")
        finalize_import(self.root / "base.sqlite3", "history", apply=True, output_root=self.root / "archive")
        validate_approved_job(self.conn, "history")
        self.stage("pending")
        self.historical_preview("pending")
        before = self.formal()
        with self.assertRaisesRegex(ImportApprovalError, "重新预览.*PREVIEW_DRIFT"):
            approve_import(self.conn, "pending")
        self.assertEqual(before, self.formal())
        self.assertEqual(self.stage("pending")["version"], 2)

    def test_v2_preservations_cannot_be_swapped_within_one_batch(self):
        self.stage("base")
        approve_import(self.conn, "base")
        self.conn.execute("UPDATE knowledge_items SET metadata_json=json_set(metadata_json,'$.manual_protected',1)")
        preview = self.stage("protected")
        self.assertEqual(len(preview["issues"]), 2)
        for issue in preview["issues"]:
            keep_manual(self.conn, "protected", staging_id=issue["staging_id"],
                        preview_digest=preview["digest"], reviewer="负责人", reason="保留原值")
        first, second = self.conn.execute("SELECT id,note FROM review_decisions WHERE decision='keep_manual'").fetchall()
        self.conn.executemany("UPDATE review_decisions SET note=? WHERE id=?",
                              [(first["note"], second["id"]), (second["note"], first["id"])])
        self.conn.commit()
        before = self.formal()
        with self.assertRaisesRegex(ImportApprovalError, "UNRESOLVED_DECISION"):
            approve_import(self.conn, "protected")
        self.assertEqual(before, self.formal())

    def test_bound_recovery_cli_restores_order_only_into_new_copy_and_rejects_drift(self):
        self.stage("base", relation=True)
        approve_import(self.conn, "base")
        self.conn.execute("UPDATE knowledge_items SET metadata_json=json_set(metadata_json,'$.manual_protected',1)")
        preview = self.stage("recover", relation=True)
        self.blocked("recover", "MANUAL_PROTECTED")
        for issue in preview["issues"]:
            keep_manual(self.conn, "recover", staging_id=issue["staging_id"],
                        preview_digest=preview["digest"], reviewer="负责人", reason="保留复核结果")
        approve_import(self.conn, "recover")

        def rows(db):
            return {table: [tuple(row) for row in db.execute(f"SELECT * FROM {table} ORDER BY rowid")]
                    for table in (*INTERMEDIATE_TABLES, "import_jobs", "knowledge_items", "knowledge_relations", "source_references")}

        before = rows(self.conn)
        db = self.root / "base.sqlite3"
        applied = finalize_import(db, "recover", apply=True, output_root=self.root / "archive")
        manifest = Path(applied["recovery"]["manifest"])
        copy = self.root.resolve() / "copy.sqlite3"
        source_sha = file_hash(db)
        result = subprocess.run([sys.executable, Path(__file__).resolve().parents[1] / "scripts/restore_import_review.py",
                                 "recover", "--db", db, "--manifest", manifest, "--destination", copy],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)["restored"], applied["deleted"])
        with closing(connect(copy)) as restored:
            self.assertEqual(rows(restored), before)
            validate_approved_job(restored, "recover")
        with self.assertRaisesRegex(ImportFinalizeError, "IMPORT_RECOVERY_PATH"):
            restore_import_review(db, "recover", manifest_path=manifest, destination=copy)
        self.assertEqual(file_hash(db), source_sha)
        target = copy.with_name("blocked.sqlite3")
        details = manifest.parent / "review_decisions.json"
        original = details.read_bytes()
        details.write_bytes(original + b" ")
        with self.assertRaisesRegex(ImportFinalizeError, "IMPORT_RECOVERY_MISMATCH"):
            restore_import_review(db, "recover", manifest_path=manifest, destination=target)
        self.assertFalse(target.exists())
        details.write_bytes(original)
        self.conn.execute("UPDATE source_files SET file_hash='changed'")
        self.conn.commit()
        with self.assertRaisesRegex(ImportFinalizeError, "IMPORT_RECOVERY_DRIFT"):
            restore_import_review(db, "recover", manifest_path=manifest, destination=target)
        self.assertFalse(target.exists())

    def test_j3_j4_j5_blocking_error_missing_or_both_never_partially_approve(self):
        for name, level, missing, reason in (
            ("j3", "blocking", False, "VALIDATION_ERROR"), ("error", "error", False, "VALIDATION_ERROR"),
            ("j4", None, True, "UNRESOLVED_ENDPOINT"), ("j5", "blocking", True, "UNRESOLVED_ENDPOINT"),
        ):
            with self.subTest(job=name):
                self.stage(name, level=level, missing=missing)
                self.blocked(name, reason)
        self.stage("j4", relation=True, level="warning")
        self.assertEqual(approve_import(self.conn, "j4").relations_created, 1)
        validate_approved_job(self.conn, "j4")

    def test_j6_j7_j8_protect_relation_and_its_only_source_across_cleanup(self):
        self.stage("j6", relation=True)
        self.assertEqual(approve_import(self.conn, "j6").relations_created, 1)
        self.conn.execute(
            """UPDATE knowledge_relations SET relation_label='手工校定关系',
               metadata_json=json_set(metadata_json,'$.manual_protected',1)"""
        )
        self.stage("j7", relation=True)
        self.conn.execute("UPDATE knowledge_items SET title='暂存后人工更新' WHERE code='S1'")
        self.blocked("j7", "PREVIEW_DRIFT")
        preview = self.stage("j8")
        self.blocked("j8", "MANUAL_PROTECTED")
        self.assertEqual(preview["issues"][0]["action"], "delete")
        keep_manual(self.conn, "j8", staging_id=preview["issues"][0]["staging_id"],
                    preview_digest=preview["digest"], reviewer="负责人", reason="保留人工关系")
        self.assertEqual(approve_import(self.conn, "j8").relations_deleted, 0)
        self.assertEqual(self.conn.execute("SELECT relation_label FROM knowledge_relations").fetchone()[0], "手工校定关系")
        self.assertEqual(self.conn.execute("SELECT count(*) FROM source_references WHERE target_type='relation'").fetchone()[0], 1)
        self.stage("j8-next")
        self.blocked("j8-next", "MANUAL_PROTECTED")

    def test_retained_endpoint_and_relation_no_longer_count_as_unresolved_retirements(self):
        self.stage("seed", relation=True)
        approve_import(self.conn, "seed")
        self.conn.execute("UPDATE knowledge_items SET metadata_json=json_set(metadata_json,'$.manual_edit',1)")
        self.conn.execute("UPDATE knowledge_relations SET confidence='manual'")
        preview = self.stage("withdraw", empty=True)
        self.blocked("withdraw", "MANUAL_PROTECTED")
        before = self.formal()
        for issue in preview["issues"]:
            keep_manual(self.conn, "withdraw", staging_id=issue["staging_id"], preview_digest=preview["digest"],
                        reviewer="审查人", reason="确认保留对象和关系")
        approve_import(self.conn, "withdraw")
        self.assertEqual(before, self.formal())
        validate_approved_job(self.conn, "withdraw")

    def test_preview_drift_for_same_key_concurrent_insert_evidence_and_staging(self):
        self.stage("first", relation=True)
        self.stage("second", relation=True)
        approve_import(self.conn, "first")
        self.blocked("second", "PREVIEW_DRIFT")
        self.stage("withdraw", empty=True)
        self.conn.execute("UPDATE source_references SET raw_value='人工复核来源' WHERE target_type='relation'")
        self.blocked("withdraw", "PREVIEW_DRIFT")
        self.stage("changed")
        self.conn.execute("UPDATE staging_items SET title='改写候选' WHERE import_job_id='changed'")
        self.blocked("changed", "PREVIEW_DRIFT")
        self.stage("legacy")
        self.conn.execute("UPDATE import_jobs SET summary_json='{}' WHERE id='legacy'")
        self.blocked("legacy", "PREVIEW_REQUIRED")

    def test_delete_and_update_audit_include_exact_before_after_and_sources(self):
        self.stage("initial", relation=True)
        approve_import(self.conn, "initial")
        self.stage("repeat", title="变更", relation=True)
        approve_import(self.conn, "repeat")
        updates = self.conn.execute("SELECT * FROM change_logs WHERE import_job_id='repeat'").fetchall()
        self.assertEqual(len(updates), 3)
        for row in updates:
            self.assertEqual(row["change_type"], "update")
            self.assertTrue(json.loads(row["before_json"])["sources"])
            self.assertTrue(json.loads(row["after_json"])["sources"])
        self.stage("retire", empty=True)
        result = approve_import(self.conn, "retire")
        self.assertEqual((result.items_deprecated, result.relations_deleted), (2, 1))
        deletion = self.conn.execute(
            "SELECT * FROM change_logs WHERE import_job_id='retire' AND target_type='relation'"
        ).fetchone()
        self.assertIsNone(deletion["after_json"])
        self.assertEqual(json.loads(deletion["before_json"])["sources"][0]["source_row"], 3)

    def test_export_only_uses_approved_inputs_and_preserves_previous_files(self):
        self.stage("approved", relation=True)
        approve_import(self.conn, "approved")
        self.stage("unrelated", level="blocking")
        output = self.root / "lookup.json"
        export_shared_lookups(self.conn, output_path=output)
        verified = output.read_bytes()
        self.conn.execute(
            """UPDATE import_jobs SET summary_json=json_set(summary_json,
               '$.stage_summary.validations',json('[{"level":"blocking"}]')) WHERE id='approved'"""
        )
        with self.assertRaisesRegex(ValueError, "IMPORT_PUBLICATION_BLOCKED"):
            export_shared_lookups(self.conn, output_path=output)
        self.assertEqual(output.read_bytes(), verified)

    def test_registered_bytes_job_error_and_scope_drift_stop_approval(self):
        source = self.root / "candidate.xlsx"
        source.write_bytes(b"verified synthetic file")
        self.conn.execute("UPDATE source_files SET file_path=?, file_hash=?", (str(source), file_hash(source)))
        self.stage("edited")
        source.write_bytes(b"edited after staging")
        self.blocked("edited", "SOURCE_MISMATCH")
        source.write_bytes(b"verified synthetic file")
        self.stage("error")
        self.conn.execute("UPDATE import_jobs SET error_json='[1]' WHERE id='error'")
        self.blocked("error", "IMPORT_JOB_ERROR")
        self.stage("scope")
        self.conn.execute(
            """UPDATE import_jobs SET summary_json=json_set(summary_json,'$.selected_sheets',json('["Other"]'))
               WHERE id='scope'"""
        )
        self.blocked("scope", "PREVIEW_DRIFT")

    def test_raw_workbook_is_restricted_to_approved_sheet_and_bytes(self):
        source = self.root / "input.xlsx"
        source.write_bytes(b"sheet fixture")
        self.conn.execute("UPDATE source_files SET file_path=?, file_hash=?", (str(source), file_hash(source)))
        self.stage("scope")
        approve_import(self.conn, "scope")
        self.assertEqual(_latest_xlsx_source_paths(self.conn, "Other"), [])
        self.assertEqual(_latest_xlsx_source_paths(self.conn, "Sheet1"), [source])
        source.write_bytes(b"unpublished edit")
        with self.assertRaisesRegex(ValueError, "source hash changed"):
            _latest_xlsx_source_paths(self.conn, "Sheet1")
        with patch("sapd_wiki.exports.STANDARD_MAPPING_WORKBOOK", source):
            with self.assertRaisesRegex(ValueError, "no matching approved version"):
                _capability_standard_mapping_rows(self.conn)

    def test_standard_mapping_requires_matching_approved_control_not_just_sibling_sheet(self):
        from openpyxl import Workbook

        source = self.root / "standard.xlsx"
        destination = self.root / "capability-workbench.json"
        focus_a, focus_b = "T-AA.AA-01", "T-AA.AA-02"
        directory, iso = "安全能力目录", "27001-2022"

        def workbook(focus):
            book = Workbook()
            book.active.title = directory
            book.create_sheet(iso).cell(4, 11, focus)
            sheet = book.create_sheet("安全能力-网络安全制度、框架映射")
            sheet.cell(5, 5, focus)
            sheet.cell(5, 7, "5.1")
            book.save(source)
            book.close()

        def approve(job, sheets, focus):
            owner = register_source_file(self.conn, source)
            self.conn.execute(
                """INSERT INTO import_jobs(id,source_file_id,job_type,status)
                   VALUES (?,?,'reimport','reviewing')""", (job, owner.id),
            )
            objects = []
            if directory in sheets:
                objects.extend(ObjectCandidate("capability_focus", code, code, sources=[SourceRef(directory, index)])
                               for index, code in enumerate((focus_a, focus_b), 4))
            if iso in sheets:
                objects.append(ObjectCandidate(
                    "standard_control", "合成控制项", "ISO-IEC-27001-2022-5.1", sources=[SourceRef(iso, 4)],
                    metadata={"framework_code": "ISO-IEC-27001-2022", "original_control_id": "5.1",
                              "related_capability_focus": focus},
                ))
            write_staging(self.conn, job, ParseResult(objects=objects), selected_sheets=sheets)
            self.conn.commit()
            approve_import(self.conn, job)

        workbook(focus_a)
        approve("original", [directory, iso], focus_a)
        focuses = [dict(row) for row in self.conn.execute(
            "SELECT id,code,title FROM knowledge_items WHERE type='capability_focus' ORDER BY code"
        )]
        tree = {"categories": [{"id": "c", "domains": [{"id": "d", "capabilities": [
            {"id": "cap", "focuses": focuses}
        ]}]}]}
        tree_path = self.root / "capability-tree.json"
        tree_path.write_text(json.dumps(tree))

        def export():
            export_capability_workbench(self.conn, output_path=destination)
            return [row["sourceId"] for row in json.loads(destination.read_text())["relations"]
                    if row["type"] == "maps_to_standard"]

        with patch("sapd_wiki.exports.STANDARD_MAPPING_WORKBOOK", source), patch(
            "sapd_wiki.exports.FRONTEND_DATA_DIR", self.root
        ):
            self.assertEqual(export(), [focuses[0]["id"]])
            original = destination.read_bytes()
            workbook(focus_b)
            approve("sibling-only", [directory], focus_b)
            with self.assertRaisesRegex(ValueError, "STANDARD_MAPPING_SCOPE_MISMATCH"):
                export()
            self.assertEqual(destination.read_bytes(), original)
            approve("control-reviewed", [iso], focus_b)
            self.assertEqual(export(), [focuses[1]["id"]])
            approved = destination.read_bytes()
            focuses[1]["id"] = "stale-id"
            tree_path.write_text(json.dumps(tree))
            with self.assertRaisesRegex(ValueError, "STANDARD_MAPPING_SCOPE_MISMATCH"):
                export()
            self.assertEqual(destination.read_bytes(), approved)

    def test_publication_rechecks_legacy_dependencies_and_new_finalized_receipts(self):
        self.stage("legacy", missing=True)
        self.conn.execute("UPDATE import_jobs SET status='approved',summary_json='{}' WHERE id='legacy'")
        with self.assertRaisesRegex(ValueError, "unresolved legacy relation"):
            validate_approved_job(self.conn, "legacy")
        self.stage("approved", relation=True)
        approve_import(self.conn, "approved")
        self.conn.execute("DELETE FROM knowledge_relations")
        with self.assertRaisesRegex(ValueError, "unresolved relation"):
            validate_approved_job(self.conn, "approved")

    def test_recheck_approval_for_last_item_withdrawal_before_empty_export(self):
        self.stage("old", relation=True)
        approve_import(self.conn, "old")
        self.stage("empty", empty=True)
        approve_import(self.conn, "empty")
        self.conn.execute("UPDATE import_jobs SET error_json='[1]' WHERE id='empty'")
        target = self.root / "empty.json"
        with self.assertRaisesRegex(ValueError, "unresolved import errors"):
            export_shared_lookups(self.conn, output_path=target)
        self.assertFalse(target.exists())

    def test_review_override_without_explicit_preservation_cannot_authorize_a_write(self):
        self.stage("initial")
        approve_import(self.conn, "initial")
        self.conn.execute("UPDATE knowledge_items SET metadata_json=json_set(metadata_json,'$.manual_override',1)")
        self.stage("protected")
        self.conn.execute(
            """INSERT INTO review_decisions(id,import_job_id,staging_type,staging_id,decision,note)
               SELECT 'unauthorized','protected','item',id,'approve','auto'
               FROM staging_items WHERE import_job_id='protected' LIMIT 1"""
        )
        self.conn.commit()
        original = self.formal()
        with self.assertRaisesRegex(ImportApprovalError, "UNRESOLVED_DECISION"):
            approve_import(self.conn, "protected")
        self.assertEqual(original, self.formal())

    def test_multifile_export_rolls_back_if_second_replace_fails(self):
        import os
        self.stage("approved")
        approve_import(self.conn, "approved")
        original = {"knowledge-items.json": b"old-json", "knowledge-items.csv": b"old-csv"}
        for name, value in original.items():
            (self.root / name).write_bytes(value)
        replace = os.replace
        count = 0

        def fail_once(source, dest):
            nonlocal count
            count += 1
            if count == 2:
                raise OSError("synthetic promotion failure")
            replace(source, dest)

        with patch("sapd_wiki.exports.os.replace", side_effect=fail_once):
            with self.assertRaisesRegex(OSError, "synthetic promotion"):
                export_items(self.conn, output_dir=self.root)
        self.assertEqual({name: (self.root / name).read_bytes() for name in original}, original)


if __name__ == "__main__":
    unittest.main()
