"""LC-AP parser tests plus opt-in checks against a disposable copy of the 0.5.0 base."""
from __future__ import annotations

import json
import os
from pathlib import Path
import shutil
import sqlite3
from tempfile import TemporaryDirectory
import unittest

import openpyxl

from scripts import repair_lifecycle_050 as repair
from sapd_wiki.parsers import _application_main_activities, _split_lines, parse_application_security_lifecycle_sheet


class ApplicationActivities(unittest.TestCase):
    def test_numbering_and_inline_references_roundtrip(self):
        book = openpyxl.Workbook()
        sheet = book.active
        sheet.title = repair.AP_SHEET
        source = "1）评审：[1]；[2];[3]\n2）实现\n2'）采购\n3）验收：[4]；"
        sheet["B4"], sheet["D4"], sheet["R4"] = "验证", source, ""
        parsed = parse_application_security_lifecycle_sheet(book)
        stage, = [o for o in parsed.objects if o.type == "lifecycle_process"]
        acts = [o for o in parsed.objects if o.type == "lifecycle_activity"]
        self.assertEqual(stage.metadata["original_business_fields"][repair.MAIN], source)
        self.assertEqual(stage.metadata["main_activities"], source.splitlines())
        self.assertEqual([o.title for o in acts], source.splitlines())
        self.assertEqual([o.metadata["order"] for o in acts], [1, 2, 3, 4])
        self.assertEqual([(o.sources[0].cell, o.sources[0].raw_value) for o in acts],
                         [("D4", s) for s in source.splitlines()])
        self.assertEqual([r.target_key for r in parsed.relations if r.relation_type == "has_main_activity"],
                         [o.key for o in acts])
        book.close()

    def test_continuation_and_unchanged_general_splitter(self):
        self.assertEqual(_application_main_activities("1）甲；\r\n [注释];[补充]\r2’）乙\n2′）丙\n3)丁"),
                         ["1）甲； [注释];[补充]", "2’）乙", "2′）丙", "3)丁"])
        self.assertEqual(_application_main_activities("甲；乙\n丙"), ["甲；乙", "丙"])
        self.assertEqual(_split_lines("甲；乙\n丙"), ["甲", "乙", "丙"])
        self.assertEqual(_application_main_activities(" / "), [])

    def test_unmarked_connection_rejected(self):
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("BEGIN")
        with self.assertRaisesRegex(ValueError, "isolated"):
            repair.apply_candidate(db, None)
        self.assertTrue(db.in_transaction)


@unittest.skipUnless(os.environ.get("SAPD_LIFECYCLE_050_FIXTURE"), "supply isolated 0.5.0 fixture root")
class CandidateLifecycle(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        root = Path(os.environ["SAPD_LIFECYCLE_050_FIXTURE"]).resolve(strict=True)
        temp = TemporaryDirectory(prefix=".sapd-050-")
        cls.addClassCleanup(temp.cleanup)
        cls.path = Path(temp.name).resolve() / "result/candidate/data/database/sapd_wiki.sqlite3"
        cls.path.parent.mkdir(parents=True)
        shutil.copyfile(root / "data/database/sapd_wiki.sqlite3", cls.path)
        cls.book = openpyxl.load_workbook(root / "data/raw-samples/wiki sample.xlsx", data_only=True, keep_links=False)
        cls.addClassCleanup(cls.book.close)

    def setUp(self):
        self.db = db = sqlite3.connect(self.path)
        self.addCleanup(db.close)
        self.addCleanup(db.rollback)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("BEGIN IMMEDIATE")
        db.execute("CREATE TEMP TABLE sapd_candidate_050(path TEXT NOT NULL)")
        db.execute("INSERT INTO temp.sapd_candidate_050 VALUES(?)", (str(self.path),))

    def test_candidate_roundtrip_and_evidence(self):
        db = self.db
        def approvals():
            return [tuple(r) for r in db.execute("SELECT * FROM import_jobs ORDER BY id")]
        old_approvals = approvals()
        before = {r["id"]: (r["stable_ref"], r["public_id"]) for r in repair.items(db, "lifecycle_activity")}
        parsed = parse_application_security_lifecycle_sheet(self.book)
        names = [item.title for item in parsed.objects if item.type == "lifecycle_activity"]
        report = repair.apply_candidate(db, self.book)
        json.dumps(report, ensure_ascii=False)
        self.assertTrue(db.in_transaction)
        self.assertEqual(old_approvals, approvals())
        self.assertEqual(len(before), 43)
        active = list(repair.items(db, "lifecycle_activity"))
        self.assertEqual(len(active), 36)
        self.assertCountEqual([a["title"] for a in active], names)
        self.assertEqual([a["after"] for a in report["ap"].values()], list(repair.AP_COUNTS))
        self.assertEqual([report["dt"][k]["after"] for k in ("DT-04", "DT-05")], [15, 14])
        for a in active:
            self.assertEqual((a["stable_ref"], a["public_id"]), before[a["id"]])
            self.assertTrue(db.execute("""SELECT 1 FROM source_references WHERE target_id=?
                AND target_type='item' AND raw_value=?""", (a["id"], a["title"])).fetchone())
        snapshots = [json.loads(r[0]) for r in db.execute("""SELECT before_json FROM change_logs
            WHERE id LIKE 'lifecycle-050:relation:%' AND change_type='deprecate' AND import_job_id IS NULL""")]
        self.assertEqual(len(snapshots), 10)
        self.assertEqual(sum(len(x["sources"]) for x in snapshots if x["import_job_id"] == repair.DT_JOB), 12)
        history = repair._verify_archives(db, repair._owners(db, "lifecycle_process"), repair._owners(db, repair.SERVICE))
        self.assertEqual(history, {"archived_edges": 10, "old_source_references": 33})
        self.assertFalse(db.execute("PRAGMA foreign_key_check").fetchall())
        with self.assertRaisesRegex(ValueError, "already applied"):
            repair.apply_candidate(db, self.book)
        db.rollback()
        self.assertEqual(len(list(repair.items(db, "lifecycle_activity"))), 43)
        self.assertFalse(db.execute("SELECT 1 FROM change_logs WHERE id LIKE 'lifecycle-050:%'").fetchone())

    def test_wrong_marker(self):
        self.db.execute("UPDATE temp.sapd_candidate_050 SET path='wrong'")
        with self.assertRaisesRegex(ValueError, "marker"):
            repair.apply_candidate(self.db, self.book)

    def test_referenced_fragment_blocks(self):
        self.db.execute("""UPDATE knowledge_items SET parent_id=(SELECT id FROM knowledge_items
            WHERE type='lifecycle_activity' AND title='[6.4.2.3 (c) 1)]')
            WHERE type='lifecycle_process' AND code='AP-08'""")
        with self.assertRaisesRegex(ValueError, "referenced AP fragment"):
            repair.apply_candidate(self.db, self.book)

    def test_external_redirect_blocks_watermark_retirement(self):
        rows = self.db.execute("""INSERT INTO base_id_redirects(id, old_ref, new_ref, redirect_type)
            SELECT 'external', 'other', r.stable_ref, 'alias' FROM knowledge_relations r
            JOIN knowledge_items s ON s.id=r.source_item_id JOIN knowledge_items t ON t.id=r.target_item_id
            WHERE r.relation_type='maps_to_lifecycle' AND s.code=? AND t.code='DT-04'""", (repair.DI_MARK,))
        self.assertEqual(rows.rowcount, 1)
        with self.assertRaisesRegex(ValueError, "external reference"):
            repair.apply_candidate(self.db, self.book)

    def test_unexpected_older_fragment_source_blocks(self):
        rows = self.db.execute("""UPDATE source_references SET raw_value='external source'
            WHERE target_type='relation' AND source_sheet=? AND source_cell='D4'
            AND raw_value='[6.4.2.3 (c) 1)]' AND source_hash LIKE '523a00ed%'""", (repair.AP_SHEET,))
        self.assertEqual(rows.rowcount, 1)
        with self.assertRaisesRegex(ValueError, "unexpected AP fragment evidence"):
            repair.apply_candidate(self.db, self.book)

    def test_wrong_policy_anchor_blocks(self):
        target = self.book[repair.POLICY_SHEET]["M40"]
        self.addCleanup(setattr, target, "value", target.value)
        target.value = self.book[repair.POLICY_SHEET]["M55"].value
        with self.assertRaisesRegex(ValueError, "policy anchor"):
            repair.apply_candidate(self.db, self.book)

    def test_merge_mismatch_blocks(self):
        sheet = self.book[repair.STAGE_SHEET]
        sheet.unmerge_cells("H22:H25")
        self.addCleanup(sheet.merge_cells, "H22:H25")
        with self.assertRaisesRegex(ValueError, "stage merge"):
            repair.apply_candidate(self.db, self.book)


if __name__ == "__main__":
    unittest.main()
