"""The unit suite uses invented rows only. HTTP requires explicit local source selection."""
from __future__ import annotations

from contextlib import closing, redirect_stderr, redirect_stdout
import io
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import tempfile
from threading import Thread
import unittest
from unittest.mock import patch
from urllib.parse import urlsplit

from openpyxl import Workbook

from scripts import audit_data_quality_043 as quality


@unittest.skipUnless(os.environ.get("SAPD_QUALITY_043_SOURCE"), "opt-in local read-only HTTP test")
class QualityHttp(unittest.TestCase):
    def test_read_only_frontend(self):
        root = Path(os.environ["SAPD_QUALITY_043_SOURCE"]).resolve(strict=True)
        base = root / quality.BASE
        data = (root / quality.PACKAGE_DIR).resolve(strict=True)
        self.assertEqual(base.resolve(strict=True), base)
        api = quality.api

        class ReadHandler(api.SapdWikiRequestHandler):
            def do_GET(self):
                path = urlsplit(self.path).path
                if path in {
                    "/api/v1/knowledge/version", "/api/v1/knowledge/evidence",
                    "/api/v1/projections/maintenance/references", "/api/v1/projections/maintenance/work-functions",
                    "/api/v1/projections/maintenance/services", "/api/v1/data-packages/lifecycle",
                    "/api/v1/data-packages/lifecycle-workbench", "/api/v1/data-packages/standards-index",
                }:
                    return super().do_GET()
                if path.startswith("/public/data/") and path.endswith(".json"):
                    target = (data / path.removeprefix("/public/data/")).resolve()
                    if target.is_relative_to(data) and target.is_file():
                        return self._send_json(quality.read(target))
                self.send_error(404)

            def reject(self):
                self.send_error(405)

            do_HEAD = do_POST = do_PUT = do_PATCH = do_DELETE = reject

            def log_message(self, *args):
                pass

        with patch.multiple(api, DATA_PACKAGE_ROOT=data, CONTENT_QUERY_DB_PATH=base, CONTENT_ASSET_DB_PATH=None,
                            _BATCH1_PROJECTION_CACHE=None, _PROJECTION_IDENTITY_CACHE=None, _DATA_PACKAGE_CACHE={}), \
                api.LocalWebServer(("127.0.0.1", 0), ReadHandler) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                proc = subprocess.run(["node", "scripts/audit_data_quality_web_043.mjs",
                                       f"http://127.0.0.1:{server.server_port}"], cwd=quality.ROOT,
                                      timeout=65, capture_output=True, text=True)
                self.assertEqual(proc.returncode, 0, proc.stderr)
                result = json.loads(proc.stdout)
                self.assertEqual(result["http404"], 3)
                self.assertEqual(result["version"], "base-" + quality.digest(base)[:16])
                print(proc.stdout.strip())
            finally:
                server.shutdown()
                thread.join(timeout=5)
                self.assertFalse(thread.is_alive())


class QualityUnit(unittest.TestCase):
    def setUp(self):
        self.book = Workbook()
        self.addCleanup(self.book.close)
        self.ws = self.book.active
        self.ws.title = "CSF2.0"
        self.tmp = tempfile.TemporaryDirectory(dir=quality.ROOT / "tests")
        self.addCleanup(self.tmp.cleanup)
        self.dir = Path(self.tmp.name)

    def test_merged_values_only_inside_real_range(self):
        self.ws["B3"] = "分类 一"
        self.ws.merge_cells("B3:B4")
        self.ws["E4"] = "GV.OC-02:  风险\n管理"
        cells = quality.Cells(self.ws)
        coords, values = quality.standard_cells(cells, 4, "csf-core")
        self.assertEqual(values[:4], ("分类 一", "", "", "GV.OC-02: 风险 管理"))
        self.assertEqual(coords[0]["range"], "B3:B4")
        self.assertEqual(coords[3]["raw"], "GV.OC-02:  风险\n管理")
        self.assertEqual(cells.value("B5"), "")

    def test_duplicate_key_is_never_a_first_match(self):
        with self.assertRaisesRegex(ValueError, "duplicate key"):
            quality.unique([{"id": "x"}, {"id": "x"}], lambda v: v["id"], "projection")

    def test_same_title_cannot_replace_a_service_code(self):
        official = {"a": {"id": "id1", "title": "同名"}, "b": {"id": "id2", "title": "同名"}}
        self.assertEqual(quality.source_services(" a 同名\nb 同名", official, "H11"), {"a", "b"})
        for raw in ("a 同名\na 同名", "a 他名", "c 同名", "同名"):
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                quality.source_services(raw, official, "H11")
        with self.assertRaisesRegex(ValueError, "invalid service"):
            quality.projected_services([{"id": "id1", "code": "b", "type": quality.SERVICE,
                                         "title": "同名"}], official, "H11")

    def test_stage_owner_rejects_wrong_scope_draft_and_duplicate_edge(self):
        with closing(sqlite3.connect(":memory:")) as db:
            db.row_factory = sqlite3.Row
            db.executescript("""
                CREATE TABLE knowledge_items(id,type,code,status);
                CREATE TABLE knowledge_relations(id,source_item_id,target_item_id,relation_type,stable_ref,
                                                import_job_id,source_file_id,metadata_json);
                CREATE TABLE import_jobs(id,status,source_file_id,summary_json);
                CREATE TABLE source_files(id,file_hash);
                INSERT INTO source_files VALUES('book','hash');
                INSERT INTO knowledge_items VALUES ('s','security_technical_service','svc','active'),
                                                   ('a','lifecycle_process','DT-04','active');
                INSERT INTO knowledge_relations VALUES ('r','s','a','maps_to_lifecycle','ref','j','book','{}');
                INSERT INTO import_jobs VALUES ('j','approved','book','{"selected_sheets":["other"]}');
            """)
            with self.assertRaisesRegex(ValueError, "unapproved"):
                quality.relation_owners(db)
            db.execute("UPDATE import_jobs SET summary_json=?,status='reviewing'",
                       (json.dumps({"selected_sheets": [quality.STAGE_SHEET, quality.POLICY_SHEET]}),))
            with self.assertRaisesRegex(ValueError, "unapproved"):
                quality.relation_owners(db)
            db.execute("UPDATE import_jobs SET status='approved'")
            self.assertEqual(quality.relation_owners(db)["a"]["svc"]["id"], "r")
            db.execute("INSERT INTO knowledge_relations SELECT * FROM knowledge_relations")
            with self.assertRaisesRegex(ValueError, "ambiguous"):
                quality.relation_owners(db)

    def test_standard_source_ambiguity_and_lost_merge_rejected(self):
        self.book.create_sheet("等保三级测评清单")
        for col, value in zip("BCDE", ("a", "b", "GV.OC", "GV.OC-01: 标题")):
            self.ws[f"{col}3"] = value
        self.ws["E4"] = "GV.OC-02: 标题"
        for col in "BCD":
            self.ws.merge_cells(f"{col}3:{col}4")
        with closing(sqlite3.connect(":memory:")) as db:
            db.row_factory = sqlite3.Row
            db.execute("""CREATE TABLE knowledge_items(id,type,code,title,description,metadata_json,status,
                          source_hash,stable_ref)""")
            for obj in quality.parse_csf_2_sheet(self.book).objects[1:]:
                db.execute("INSERT INTO knowledge_items VALUES (?,?,?,?,?,?,'active','old',?)",
                           (obj.code, obj.type, obj.code, obj.title, obj.description, json.dumps(obj.metadata), obj.code))
            self.assertEqual(len(quality.standard_candidates(self.book, db)["csf-core"]), 2)
            self.ws.unmerge_cells("D3:D4")
            with self.assertRaisesRegex(ValueError, "field drift"):
                quality.standard_candidates(self.book, db)
            self.ws.merge_cells("D3:D4")
            db.execute("INSERT INTO knowledge_items SELECT * FROM knowledge_items LIMIT 1")
            with self.assertRaisesRegex(ValueError, "one active owner"):
                quality.standard_candidates(self.book, db)

    def test_role_review_requires_decision_and_no_duplicate_code(self):
        row = {"gartner_role_id": "example", "candidate_work_functions": "1 甲；2 乙", "candidate_count": "2",
               "review_status": "user_confirmed", "candidate_quality": "user_confirmed_mapping",
               "confidence_or_rule": "user_confirmed"}
        self.assertEqual(quality.confirmed_candidates(row), [["1", "甲"], ["2", "乙"]])
        for change in ({"review_status": "pending"}, {"candidate_work_functions": "1 甲；1 乙"},
                       {"candidate_quality": "candidate"}, {"candidate_count": "3"}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                quality.confirmed_candidates({**row, **change})

    def test_immutable_connection_and_sidecar(self):
        path = self.dir / quality.BASE.name
        with closing(sqlite3.connect(path)) as db:
            db.execute("CREATE TABLE sample(id)")
        before = quality.digest(path)
        with closing(quality.open_base(path)) as db:
            with self.assertRaises(sqlite3.OperationalError):
                db.execute("INSERT INTO sample VALUES(3)")
        self.assertEqual(quality.digest(path), before)
        Path(str(path) + "-wal").touch()
        with self.assertRaisesRegex(ValueError, "sidecar"):
            quality.open_base(path)
        with self.assertRaisesRegex(ValueError, "base knowledge"):
            quality.open_base(self.dir / "other.sqlite3")

    def test_no_new_reports_on_failure_or_check(self):
        result = ({"release_ready": False}, {}, {}, {})
        with patch.object(quality, "run", return_value=result), patch.object(quality, "save") as save, \
                redirect_stdout(io.StringIO()):
            for switches, expected in (([], 0), (["--strict"], 1)):
                rc = quality.main(["--source-root", str(self.dir), "--package-dir", str(self.dir), "--check", *switches])
                self.assertEqual(rc, expected)
            save.assert_not_called()
        with patch.object(quality, "run", side_effect=ValueError("unapproved")), redirect_stderr(io.StringIO()):
            self.assertEqual(quality.main(["--source-root", str(self.dir), "--package-dir", str(self.dir),
                                          "--output", str(self.dir / "result")]), 2)
        self.assertFalse((self.dir / "result").exists())

    def test_unrelated_or_user_edited_report_is_not_replaced(self):
        result = ({"audit": "0.4.3-D"}, {"rows": [{"text": "example"}]}, {}, {})
        target = self.dir / "summary.json"
        target.write_text("another report")
        with self.assertRaisesRegex(ValueError, "collides"):
            quality.save(self.dir, result, self.dir, self.dir / "custom")
        self.assertEqual(target.read_text(), "another report")
        output = self.dir / "reports"
        quality.save(output, result, self.dir, self.dir / "custom")
        (output / "rows.jsonl").write_text("manual edit")
        with self.assertRaisesRegex(ValueError, "modified"):
            quality.save(output, result, self.dir, self.dir / "custom")
        self.assertEqual((output / "rows.jsonl").read_text(), "manual edit")

    def test_report_output_guard_and_reproducible_checksums(self):
        result = ({"audit": "0.4.3-D"}, {"rows": [{"text": "例"}]}, {}, {})
        for protected in (self.dir / "data/database", self.dir / "custom", self.dir / quality.PACKAGE_DIR):
            with self.subTest(protected=protected), self.assertRaisesRegex(ValueError, "protected"):
                quality.save(protected, result, self.dir, self.dir / "custom")
            self.assertFalse(protected.exists())
        output = self.dir / "reports"
        quality.save(output, result, self.dir, self.dir / "custom")
        before = quality.digest(output / "SHA256SUMS")
        quality.save(output, result, self.dir, self.dir / "custom")
        self.assertEqual(quality.digest(output / "SHA256SUMS"), before)
        self.assertEqual(json.loads((output / "rows.jsonl").read_text())["text"], "例")


if __name__ == "__main__":
    unittest.main()
