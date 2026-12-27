"""Negative tests for isolated source registration. Real-candidate tests are opt-in."""
from __future__ import annotations

from contextlib import closing, redirect_stderr, redirect_stdout
import io
import json
import os
import shutil
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest

from scripts import rehearse_data_publication_050 as publish
from sapd_wiki import cli, exports, measure_registration as reg, reconciled_sources
from sapd_wiki.import_publication import validate_base_export


class SafetyTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory())).resolve()

    def test_non_candidate_write_refused_before_opening_file(self):
        db = self.root / "data" / "database" / publish.BASE.name
        db.parent.mkdir(parents=True)
        db.write_bytes(b"do not change")
        with self.assertRaisesRegex(ValueError, "candidate copy"):
            publish.apply_repairs(db, None, None, None)
        self.assertEqual(db.read_bytes(), b"do not change")
        with self.enterContext(closing(sqlite3.connect(self.root / "other.sqlite3"))) as other:
            with self.assertRaisesRegex(ValueError, "isolated export destination"):
                with reconciled_sources.isolated_projection(other, workbook=db, review=db, output=self.root):
                    self.fail("accepted a non-candidate")

    def test_field_comparison_records_order_and_identity_when_names_match(self):
        before = [{"id":"a","name":"same"},{"id":"b","name":"same"}]
        after = [{"id":"b","name":"same"},{"id":"a","name":"same","new":True}]
        self.assertEqual(list(publish.retained.differences(before, after)),
                         [((), "order", [["a","b"], ["b","a"]]), (("a","new"),"add",True)])

    def test_output_guard_without_tables_and_with_partial_candidate_markers(self):
        with closing(sqlite3.connect(":memory:")) as db:
            self.assertFalse(reconciled_sources.registered_candidate(db))
            self.assertIsNone(reconciled_sources.candidate_input(db, output=self.root))
            db.execute("CREATE TABLE change_logs(id)")
            db.execute("CREATE TABLE source_references(id)")
            db.execute("CREATE TABLE knowledge_items(type,source_file_id,metadata_json)")
            db.execute("INSERT INTO knowledge_items VALUES (?,NULL,?)", (reg.MEASURE,json.dumps({"sync_task":reg.SYNC_TASK})))
            self.assertFalse(reconciled_sources.registered_candidate(db))
            db.commit()
            for table, marker in (("change_logs",reg.REGISTER), ("change_logs","lifecycle-050:"),
                                  ("source_references",reg.REGISTER)):
                with self.subTest(marker=marker,table=table):
                    db.execute(f"INSERT INTO {table} VALUES (?)",(marker+"one",))
                    with self.assertRaisesRegex(ValueError, "isolated workbook comparison"):
                        reconciled_sources.candidate_input(db,output=self.root)
                    db.rollback()
            db.execute("UPDATE knowledge_items SET source_file_id=?", (reg.SOURCE_ID,))
            self.assertTrue(reconciled_sources.registered_candidate(db))
            with self.assertRaisesRegex(ValueError, "isolated workbook comparison"):
                exports.export_content_views(db,output_path=self.root/"not-created"/"content.json")
            self.assertFalse((self.root/"not-created").exists())

    def test_ordinary_empty_database_still_migrates_before_export(self):
        for name, exists in (("empty.sqlite3",True), ("new.sqlite3",False)):
            path = self.root / name
            if exists:
                path.touch()
            self.assertEqual(cli._prepare_export_database(path), path)
            with closing(sqlite3.connect(path)) as db:
                self.assertTrue(db.execute("SELECT count(*) FROM schema_migrations").fetchone()[0])
                self.assertFalse(reconciled_sources.registered_candidate(db))

    def test_committed_registration_in_live_wal_rejects_before_migration(self):
        path = self.root / "candidate #1.sqlite3"
        out = self.root / "absent"
        with closing(sqlite3.connect(path)) as db:
            self.assertEqual(db.execute("PRAGMA journal_mode=WAL").fetchone()[0], "wal")
            db.execute("CREATE TABLE change_logs(id)")
            db.execute("INSERT INTO change_logs VALUES (?)", (reg.REGISTER + "one",))
            db.commit()
            wal = Path(str(path) + "-wal")
            before = (publish.digest(path), publish.digest(wal), set(self.root.iterdir()))
            with closing(sqlite3.connect(path.as_uri() + "?mode=ro&immutable=1", uri=True)) as snapshot:
                self.assertFalse(reconciled_sources.registered_candidate(snapshot))
            message = io.StringIO()
            with redirect_stderr(message):
                result = cli.main(["--db", str(path), "export-items", "--output-dir", str(out)])
            self.assertEqual(result, 1, message.getvalue())
            self.assertIn("isolated workbook comparison required", message.getvalue())
            self.assertEqual((publish.digest(path), publish.digest(wal), set(self.root.iterdir())), before)
            self.assertFalse(db.execute("SELECT 1 FROM sqlite_master WHERE name='schema_migrations'").fetchone())

    def test_ordinary_live_wal_still_requires_approval(self):
        path = self.root / "ordinary #1.sqlite3"
        out = self.root / "exports"
        with closing(sqlite3.connect(path)) as db:
            self.assertEqual(db.execute("PRAGMA journal_mode=WAL").fetchone()[0], "wal")
            db.execute("CREATE TABLE notes(id)")
            message = io.StringIO()
            with redirect_stdout(io.StringIO()), redirect_stderr(message):
                result = cli.main(["--db", str(path), "export-items", "--output-dir", str(out)])
            self.assertEqual(result, 1, message.getvalue())
            self.assertIn("NO_APPROVED_IMPORT_JOB", message.getvalue())
            self.assertFalse(out.exists())
            self.assertTrue(db.execute("SELECT count(*) FROM schema_migrations").fetchone()[0])

    def test_no_implicit_credentials(self):
        with closing(sqlite3.connect(":memory:")) as db:
            db.execute("CREATE TABLE change_logs(id)")
            self.assertIsNone(reconciled_sources.candidate_input(db, sheet=reg.SHEET))
        cell = [reg.SHEET, 9, "名称", "G9", "甲"]
        owner = dict(id="123", title="甲")
        record = reg.receipt(owner, [cell])
        self.assertFalse(record["approval_granted"])
        self.assertNotIn("import_job_id", record)
        for mutation in ([], [cell,cell], [[*cell[:-1],"乙"]], [[*cell[:3],"G8","甲"]]):
            self.assertNotEqual(reg.receipt(owner, mutation), record)

    def test_collisions_incomplete_sources_bad_restores_and_protected_paths(self):
        run = self.root / "run"
        run.mkdir()
        for args in (["--source-root", self.root, "--output", run],
                     ["--source-root", self.root, "--output", self.root / "data" / "nested"],
                     ["--source-root", self.root, "--output", self.root / "new"],
                     ["--restore", run, "--output", run / "nested"],
                     ["--restore", run, "--output", self.root / "new"]):
            with self.subTest(args=args), redirect_stderr(io.StringIO()):
                self.assertEqual(publish.main([str(v) for v in args]), 2)
                self.assertEqual(list(self.root.iterdir()), [run])
                self.assertFalse(list(run.iterdir()))

    def test_even_a_resealed_unknown_baseline_is_not_recoverable(self):
        source = self.root / "source"
        (source / "baseline").mkdir(parents=True)
        publish.r.write_json(source / "summary.json", {"status":publish.STATUS})
        (source / "SHA256SUMS").write_text(publish.r.checksum_text(publish.r.hashes(source)))
        with self.assertRaisesRegex(ValueError, "unrecognized baseline"):
            publish.restore(source, self.root / "dest")
        self.assertFalse((self.root / "dest").exists())


RUN = os.environ.get("SAPD_PUBLICATION_050_RUN")


@unittest.skipUnless(RUN, "requires an isolated D candidate")
class CandidateTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.run_dir = Path(RUN).resolve(strict=True)
        cls.db = sqlite3.connect(":memory:")
        cls.addClassCleanup(cls.db.close)
        cls.db.row_factory = sqlite3.Row
        with closing(publish.a.open_base(cls.run_dir / "candidate" / publish.BASE)) as source:
            source.backup(cls.db)

    def test_ordinary_baseline_in_live_wal_exports_approved_work_functions(self):
        with TemporaryDirectory() as root:
            copy = Path(root) / "ordinary #1.sqlite3"
            target = Path(root) / "exports"
            shutil.copyfile(self.run_dir / "baseline" / publish.BASE, copy)
            with closing(sqlite3.connect(copy)) as db:
                self.assertEqual(db.execute("PRAGMA journal_mode=WAL").fetchone()[0], "wal")
                message = io.StringIO()
                with redirect_stdout(io.StringIO()), redirect_stderr(message):
                    result = cli.main(["--db", str(copy), "export-items", "--type", "work_function",
                                       "--output-dir", str(target)])
                self.assertEqual(result, 0, message.getvalue())
                expected = {row[0] for row in db.execute("SELECT id FROM knowledge_items WHERE type='work_function'")}
                rows = json.loads((target / "knowledge-items-work_function.json").read_text())
                self.assertTrue(expected)
                self.assertEqual({row["id"] for row in rows}, expected)
                self.assertTrue((target / "knowledge-items-work_function.csv").is_file())

    def test_all_export_cli_commands_reject_a_registered_copy_before_output(self):
        commands = {
            "--output-dir": ("items", "relations", "import-summary", "report", "frontend-workbenches"),
            "--output": ("capability-tree", "maintenance-knowledge", "shared-lookups", "lifecycle-knowledge",
                         "content-views", "capability-workbench", "environment-workbench", "lifecycle-workbench",
                         "standard-frameworks-data", "second-batch-summary"),
        }
        with TemporaryDirectory() as root:
            target = Path(root) / "public"
            target.mkdir()
            copy = Path(root) / "copy.sqlite3"
            source = self.run_dir / "candidate" / publish.BASE
            shutil.copyfile(source, copy)
            frozen_sha = publish.digest(source)
            self.assertEqual(publish.digest(copy), frozen_sha)
            def migrations():
                with closing(sqlite3.connect(copy.as_uri() + "?mode=ro&immutable=1", uri=True)) as db:
                    return db.execute("SELECT filename FROM schema_migrations ORDER BY filename").fetchall()
            prior_schema = migrations()
            self.assertEqual(len(prior_schema), 5)
            for name in ("lifecycle-workbench.json", "knowledge-items.json", "knowledge-items.csv",
                         "maintenance-knowledge.json", "lifecycle-knowledge.json"):
                (target / name).write_bytes(b"verified-old-output")
            original = publish.r.hashes(target)
            for option, names in commands.items():
                for name in names:
                    with self.subTest(command=name):
                        destination = target if option == "--output-dir" else target / f"{name}.json"
                        message = io.StringIO()
                        with redirect_stderr(message):
                            result = cli.main(["--db", str(copy), f"export-{name}", option, str(destination)])
                        self.assertEqual(result,1,message.getvalue())
                        self.assertIn("isolated workbook comparison required", message.getvalue())
                        self.assertEqual(publish.r.hashes(target), original)
                        self.assertEqual(set(Path(root).iterdir()), {target,copy})
                        self.assertEqual(publish.digest(copy), frozen_sha)
                        self.assertEqual(migrations(), prior_schema)
            for operation, kwargs in (
                    (exports.export_items, {"output_dir": target / "absent", "item_type":"work_function"}),
                    (exports.export_lifecycle_workbench, {"output_path":target / "absent" / "target.json"}),
                    (exports.write_warning_review, {"import_job_id":reg.SHEET_JOB,"output_dir":target / "absent"})):
                with self.assertRaisesRegex(ValueError, "isolated workbook comparison"):
                    operation(self.db, **kwargs)
                self.assertFalse((target / "absent").exists())

    def test_no_export_outside_comparison_context(self):
        with self.assertRaisesRegex(ValueError, "isolated workbook comparison"):
            exports._latest_xlsx_source_paths(self.db, reg.SHEET)

    def test_unrelated_business_data_and_all_source_packages_are_byte_identical(self):
        old, new = (self.run_dir / branch / publish.PACKAGE_DIR for branch in ("baseline", "candidate"))
        for filename in ("environment-workbench.json", "capability-workbench.json", "shared-lookups.json",
                         "maintenance/measures.json", "maintenance/sections/measures.json"):
            self.assertEqual(publish.digest(old / filename), publish.digest(new / filename))
        for folder in ("capability","environment","source-evidence","shared-lookups"):
            self.assertTrue(publish.r.hashes(old / folder))
            self.assertEqual(publish.r.hashes(old / folder), publish.r.hashes(new / folder))
        prior, current = (publish.read(root / "maintenance-knowledge.json") for root in (old, new))
        prior.pop("generated_at")
        current.pop("generated_at")
        for key in ("gartner_roles", "security_technical_measures"):
            left, right = prior.pop(key), current.pop(key)
            for a, b in zip(left, right, strict=True):
                if key == "gartner_roles":
                    a.pop("review_status")
                    self.assertEqual(b.pop("review_status"), "已确认")
                    for x, y in zip(a["candidate_work_functions"], b["candidate_work_functions"], strict=True):
                        x.pop("id")
                        x.pop("status")
                        self.assertTrue(y.pop("id"))
                        self.assertEqual(y.pop("status"), "已确认")
                elif a["source_kind"] != b["source_kind"]:
                    self.assertEqual(b.pop("source_kind"), "scope_service_module_mapping")
                    self.assertEqual(b.pop("source_label"), "安全知识措施映射表")
                    a.pop("source_kind")
                    a.pop("source_label")
                self.assertEqual(a,b)
        self.assertEqual(prior,current)

    def test_no_approval_fabricated_and_no_hidden_replacement(self):
        db = self.db
        self.assertIn(reg.SHEET_JOB, validate_base_export(db))
        with closing(publish.a.open_base(self.run_dir / "baseline" / publish.BASE)) as before:
            self.assertEqual(publish.audit_registry(db), publish.audit_registry(before))
            for old in before.execute("SELECT * FROM knowledge_items WHERE source_file_id IS NULL"):
                current = db.execute("SELECT * FROM knowledge_items WHERE id=?", (old["id"],)).fetchone()
                self.assertEqual(dict(current), dict(old) | dict(source_file_id=reg.SOURCE_ID, source_hash=reg.BOOK_SHA))
        records = db.execute("SELECT * FROM change_logs WHERE id GLOB ?", (reg.REGISTER+"*",)).fetchall()
        self.assertEqual(len(records), 26)
        self.assertEqual(sum(json.loads(log["after_json"])["ref_count"] for log in records), 534)
        self.assertTrue(all(log["import_job_id"] is None for log in records))

    def test_malformed_binding_or_withdrawn_approval_stops_all_before_install(self):
        db = self.db
        ref = db.execute("SELECT id,target_id FROM source_references WHERE id GLOB ? AND source_cell='F322'",
                         (reg.REGISTER+"*",)).fetchone()
        cases = (
            ("DELETE FROM source_references WHERE id=?", ref["id"]),
            ("UPDATE source_references SET raw_value='other' WHERE id=?", ref["id"]),
            ("UPDATE source_references SET source_hash='other' WHERE id=?", ref["id"]),
            ("UPDATE source_references SET source_cell='F323' WHERE id=?", ref["id"]),
            ("UPDATE source_references SET target_id='other' WHERE id=?", ref["id"]),
            ("UPDATE knowledge_items SET title='other' WHERE id=?", ref["target_id"]),
            ("UPDATE knowledge_items SET source_hash='other' WHERE id=?", ref["target_id"]),
            ("DELETE FROM change_logs WHERE id=?", reg.REGISTER+ref["target_id"]),
            ("UPDATE change_logs SET import_job_id='9cd68f63' WHERE id=?", reg.REGISTER+ref["target_id"]),
            ("UPDATE import_jobs SET status='rejected' WHERE id=?", reg.SHEET_JOB),
            ("UPDATE import_jobs SET summary_json=json_set(summary_json,'$.selected_sheets',json('[]')) WHERE id=?",
             reg.SHEET_JOB),
        )
        with TemporaryDirectory() as name:
            dest = Path(name)
            file = dest / "previous.json"
            file.write_bytes(b"previous")
            for sql, key in cases:
                with self.subTest(sql=sql):
                    try:
                        self.assertEqual(db.execute(sql, (key,)).rowcount, 1)
                        for operation, args in (
                                (exports.export_maintenance_knowledge, {"output_path":file}),
                                (exports.export_lifecycle_knowledge, {"output_path":file}),
                                (exports.export_frontend_workbenches, {"output_dir":dest})):
                            with self.assertRaisesRegex(ValueError, "IMPORT_PUBLICATION_BLOCKED"):
                                operation(db, **args)
                            self.assertEqual(list(dest.iterdir()), [file])
                            self.assertEqual(file.read_bytes(), b"previous")
                    finally:
                        db.rollback()

    def test_approval_scope_changes_rejected_even_if_status_is_still_approved(self):
        for job in reconciled_sources.verify_sheet_jobs(self.db):
            with self.subTest(job=job):
                try:
                    self.db.execute("UPDATE import_jobs SET summary_json=json_set(summary_json,'$.selected_sheets',"
                                    "json('[]')) WHERE id=?", (job,))
                    with self.assertRaisesRegex(ValueError, "scope changed"):
                        reconciled_sources.verify_sheet_jobs(self.db)
                finally:
                    self.db.rollback()


if __name__ == "__main__":
    unittest.main()
