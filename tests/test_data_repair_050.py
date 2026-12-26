"""Invented rows only. Real-data and recovery checks are in rehearse_data_repair_050."""
from __future__ import annotations

from contextlib import redirect_stderr
import csv
import hashlib
import io
import http.client
import os
from threading import Thread
from urllib.parse import urlencode, urlsplit
import json
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from openpyxl import Workbook

from scripts import rehearse_data_repair_050 as run
from sapd_wiki import reviewed_roles
from sapd_wiki.maintenance_evidence import resolve_maintenance_ref
from sapd_wiki.projection_contract import ProjectionManifestError


class ReviewedRoleTests(unittest.TestCase):
    def setUp(self):
        self.role = {"type": "work_role_reference", "id": "a", "category": "组", "title": "岗位"}
        self.functions = [{"type": "work_function", "id": f"id-{i}", "code": str(i),
                           "title": t, "status": "active"} for i, t in enumerate(("甲", "乙"), 1)]
        self.rows = [{"category": "组", "title": "岗位", "role": "R", "functions": [["2", "乙"], ["1", "甲"]]}]
        self.dir = Path(self.enterContext(TemporaryDirectory()))

    def test_reordered_review_and_new_formal_ids(self):
        actual = reviewed_roles.project_roles([self.role], self.functions, self.rows)[0]
        self.assertEqual(actual["review_status"], "已确认")
        self.assertEqual(actual["candidate_count"], 2)
        self.assertEqual([f["id"] for f in actual["candidate_work_functions"]], ["id-2", "id-1"])
        self.assertTrue(all(f["status"] == "已确认" for f in actual["candidate_work_functions"]))
        self.assertNotIn("candidate_count", self.role)
        self.assertEqual(self.functions[0]["status"], "active")

    def test_ambiguous_stale_and_candidate_identities_fail_closed(self):
        first, second = self.functions
        for changes in ({"title": "乙"}, {"status": "inactive"}, {"type": "work_task"},
                        {"id": "work-function-candidate:1"}, {"id": second["id"]}, {"code": "2"}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                reviewed_roles.project_roles([self.role], [{**first, **changes}, second], self.rows)
        for roles in ([], [self.role, self.role], [{**self.role, "category": "错"}],
                      [{**self.role, "gartner_role_candidate_id": "R2"}]):
            with self.subTest(roles=roles), self.assertRaises(ValueError):
                reviewed_roles.project_roles(roles, self.functions, self.rows)

    def test_source_csv_and_sidecar_both_pinned(self):
        path = self.dir / "review.csv"
        data = {"gartner_role_id": "R", "gartner_role_name": "岗位", "gartner_role_category": "组",
                "candidate_work_functions": "2 乙；1 甲", "candidate_work_function_layers": "",
                "candidate_work_function_groups": "", "match_basis": "说明", "candidate_count": 2,
                "confidence_or_rule": "user_confirmed", "review_status": "user_confirmed",
                "candidate_quality": "user_confirmed_mapping"}
        with path.open("w", encoding="utf-8", newline="") as f:
            out = csv.DictWriter(f, list(data))
            out.writeheader()
            out.writerow(data)
        raw = reviewed_roles.decision_bytes(self.rows)
        pin = hashlib.sha256(raw).hexdigest()
        sidecar = self.dir / reviewed_roles.REVIEW_FILE
        with patch.object(reviewed_roles, "APPROVED_SHA256", pin):
            self.assertEqual(reviewed_roles.read_decisions(path)[0], self.rows)
            with self.assertRaises(ProjectionManifestError):
                reviewed_roles.runtime_decisions(self.dir, pin)
            self.assertIsNone(reviewed_roles.runtime_decisions(self.dir, ""))
            sidecar.write_bytes(raw)
            with self.assertRaises(ProjectionManifestError):
                reviewed_roles.runtime_decisions(self.dir, "")
            self.assertEqual(reviewed_roles.runtime_decisions(self.dir, pin), self.rows)
            sidecar.write_bytes(raw + b" ")
            for digest in (pin, run.digest(sidecar)):
                with self.assertRaises(ProjectionManifestError):
                    reviewed_roles.runtime_decisions(self.dir, digest)
            original = path.read_text()
            for changed in (original.replace("乙", "丙"), original.replace("user_confirmed", "pending"),
                            original.replace("2 乙", "1 甲")):
                path.write_text(changed)
                with self.assertRaises(ValueError):
                    reviewed_roles.read_decisions(path)


class StandardTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.row_factory = sqlite3.Row
        self.db.execute("CREATE TABLE knowledge_items(stable_ref,type,status,metadata_json)")
        self.service = SimpleNamespace(runtime=SimpleNamespace(connection=self.db))
        self.index = {"generated_at": "now", "frameworks": []}
        self.tables = []
        self.targets = {}
        for tab, (fid, fw, kind, section, _) in run.old.GAPS.items():
            field = "tierId" if kind == "standard_tier" else "controlId"
            source = "original_tier_id" if field == "tierId" else "original_control_id"
            md = {"framework_code": fw, "standard_section": section, source: "A"}
            self.db.execute("INSERT INTO knowledge_items VALUES (?,?,'active',?)", (tab, kind, json.dumps(md)))
            fid_object = next((v for v in self.index["frameworks"] if v["id"] == fid), None)
            if not fid_object:
                fid_object = {"id": fid, "frameworkCode": fw}
                self.index["frameworks"].append(fid_object)
            if tab != fid:
                fid_object.setdefault("tabs", []).append({"id": tab})
            rows = [{"id": f"{tab}:original:{k}", field: k, "title": "同名"} for k in ("B", "A")]
            self.tables.append({"generated_at": "now", "frameworkId": fid, "frameworkCode": fw, "id": tab, "rows": rows})
            self.targets[tab] = f"standard_control:{fid}:{tab}:{tab}:original:A"

    def resolve(self, target):
        return resolve_maintenance_ref(target, service=self.service, standards=self.index,
                                       read_tables=lambda _: self.tables)

    def test_all_three_require_their_own_original_id_and_survive_reordering(self):
        for table in self.tables:
            tab = table["id"]
            target = self.targets[tab]
            self.assertEqual(self.resolve(target), tab)
            table["rows"].reverse()
            self.assertEqual(self.resolve(target), tab)
            self.assertEqual(self.resolve(target.replace(f"{tab}:original:A", f'{table["frameworkId"]}:{tab}:0')), "")
            row = table["rows"][0]
            column = "tierId" if tab == "csf-tiers" else "controlId"
            for change in ({column: None}, {column: "B"}, {"id": ""}, {column: True}):
                with patch.dict(row, change):
                    self.assertEqual(self.resolve(target), "")

    def test_duplicate_row_or_original_wrong_framework_old_generation_and_ambiguous_owner(self):
        for table in self.tables:
            tab = table["id"]
            target = self.targets[tab]
            row = table["rows"][-1]
            for copy in (dict(row), {**row, "id": "other"}):
                table["rows"].append(copy)
                self.assertEqual(self.resolve(target), "")
                table["rows"].pop()
            for change in ({"frameworkCode": "other"}, {"generated_at": "old"}, {"frameworkId": "wrong"}):
                with patch.dict(table, change):
                    self.assertEqual(self.resolve(target), "")
            with patch.dict(self.index, {"generated_at": ""}):
                self.assertEqual(self.resolve(target), "")
        self.db.execute("INSERT INTO knowledge_items SELECT * FROM knowledge_items")
        self.assertTrue(all(not self.resolve(t) for t in self.targets.values()))

    def test_wrong_or_missing_section_not_a_core_or_tier(self):
        for section in ["other", None]:
            self.db.execute("UPDATE knowledge_items SET metadata_json=json_set(metadata_json,'$.standard_section',?)",
                            (section,))
            for k in ("csf-core", "csf-tiers"):
                self.assertFalse(self.resolve(self.targets[k]))


class RehearsalTests(unittest.TestCase):
    def setUp(self):
        self.dir = Path(self.enterContext(TemporaryDirectory()))

    def test_real_merges_do_not_authorize_service_or_object_pairings(self):
        book = Workbook()
        self.addCleanup(book.close)
        sheet = book.active
        sheet["G3"] = "措施"
        sheet.merge_cells("G3:G4")
        sheet["D3"], sheet["E3"] = "对象", "范围"
        sheet["F3"], sheet["F4"] = "A 乙", "B 乙"
        sources = [{"cell": "D7", "raw_value": "对象"}, {"cell": "E7", "raw_value": "范围"},
                   {"cell": "F8", "raw_value": "B 乙"}]
        found = run.candidate_contexts(run.Cells(sheet), "措施", sources, {"A": "甲", "B": "乙"})
        self.assertEqual([v["range"] for v in found], ["G3:G4"])
        a, b = found[0]["contexts"]
        self.assertFalse(a["environment_in_history"])
        self.assertEqual(a["historical_object_scope_anchors"], [["D7", "E7"]])
        self.assertEqual(b["historical_object_scope_anchors"], [])
        self.assertFalse(a["unique_active_service_code_and_title"])
        self.assertEqual(a["service_conflict"]["official_codes_for_title"], ["B"])
        self.assertTrue(b["unique_active_service_code_and_title"])

    def test_query_and_assets_must_belong_to_same_content_release(self):
        shared = {k: k for k in run.SHARED_META}
        query = {**shared, "schema_version": "content-query-schema-v1"}
        asset = {**shared, "schema_version": "content-asset-schema-v1"}
        self.assertEqual(run.paired_meta(query, asset), shared)
        for key in (*run.SHARED_META, "schema_version"):
            with self.subTest(field=key), self.assertRaises(ValueError):
                run.paired_meta(query, {**asset, key: "different"})

    def test_asset_bytes_and_document_owner_checked(self):
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.executescript("""
            CREATE TABLE content_documents(stable_ref, source_asset_hash);
            CREATE TABLE content_assets(asset_hash, byte_count, content_bytes);
            CREATE TABLE document_assets(owner_ref,asset_hash,asset_role);
        """)
        digest = hashlib.sha256(b"x").hexdigest()
        db.execute("INSERT INTO content_documents VALUES ('owner',?)", (digest,))
        db.execute("INSERT INTO content_assets VALUES (?,1,?)", (digest, b"x"))
        db.execute("INSERT INTO document_assets VALUES ('owner',?,'original')", (digest,))
        self.assertEqual(run.verify_asset_pair(db, db)["verified_blobs"], 1)
        db.execute("UPDATE content_assets SET content_bytes=?", (b"y",))
        with self.assertRaisesRegex(ValueError, "hash mismatch"):
            run.verify_asset_pair(db, db)
        db.execute("UPDATE document_assets SET owner_ref='other'")
        with self.assertRaisesRegex(ValueError, "owners differ"):
            run.verify_asset_pair(db, db)

    def test_restore_is_a_fresh_copy_and_rejects_tampering(self):
        tree = self.dir / "run"
        baseline = tree / "baseline"
        (baseline / run.BASE.parent).mkdir(parents=True)
        (baseline / run.PACKAGE_DIR).mkdir(parents=True)
        for file in (*run.DB_FILES, run.PACKAGE_DIR / "one.json"):
            (baseline / file).write_bytes(b"example")
        run.write_json(tree / "summary.json", {"audit": run.BASELINE_NAME, "status": "candidate_verified_release_blocked"})
        run.write_json(tree / "inputs.json", run.hashes(baseline))
        (tree / "SHA256SUMS").write_text(run.checksum_text(run.hashes(tree)))
        dest = self.dir / "restored"
        self.assertTrue(run.restore(tree, dest)["all_files_byte_identical"])
        for target in (dest, tree / "overwrite", run.ROOT / run.PACKAGE_DIR / "block-unsafe-write"):
            with redirect_stderr(io.StringIO()):
                self.assertEqual(run.main(["--restore", str(tree), "--output", str(target)]), 2)
        (baseline / run.BASE).write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "checksum"):
            run.restore(tree, self.dir / "new")
        self.assertFalse((self.dir / "new").exists())
        self.assertEqual((dest / run.BASE).read_bytes(), b"example")


@unittest.skipUnless(os.environ.get("SAPD_QUALITY_050_RUN"), "opt-in read-only candidate HTTP checks")
class CandidateHTTPTests(unittest.TestCase):
    def test_all_standard_rows_have_a_unique_owner_in_each_table(self):
        root = Path(os.environ["SAPD_QUALITY_050_RUN"]).resolve(strict=True) / "candidate"
        owners = []
        with run.read_runtime(root), run.old.BaseKnowledgeQueryService.create(
                base_database=root / run.BASE, cursor_key=run.api._CONTENT_CURSOR_KEY) as service:
            index = run.api.read_data_package("standards-index")
            for framework in index["frameworks"]:
                fid = framework["id"]
                tables = run.api._standard_detail_payloads(framework)
                for table in tables:
                    tab = table["id"]
                    current = set()
                    for pos, row in enumerate(table["rows"]):
                        rid = row.get("id") or f"{fid}:{tab}:{pos}"
                        target = f"standard_control:{fid}:{tab}:{rid}"
                        ref = resolve_maintenance_ref(target, service=service, standards=index, read_tables=lambda _: tables)
                        self.assertTrue(ref, target)
                        self.assertNotIn(ref, current)
                        current.add(ref)
                    owners.extend(current)
        self.assertEqual((len(owners), len(set(owners))), (4893, 3425))

    def test_candidate_dispatch_matches_the_reviewed_rows(self):
        folder = Path(os.environ["SAPD_QUALITY_050_RUN"]).resolve(strict=True)
        candidate = folder / "candidate"
        summary = run.read(folder / "summary.json")
        self.assertEqual(summary["audit"], run.BASELINE_NAME)
        version = "/api/v1/knowledge/version"
        roles = "/api/v1/projections/maintenance/references"
        sources = "/api/v1/knowledge/evidence"
        refs = [json.loads(s) for s in (folder / "standards.jsonl").read_text().splitlines()]
        expected = run.read(candidate / run.PACKAGE_DIR / run.ROLE_FILES[1])["gartner_roles"]

        class ReadHandler(run.api.SapdWikiRequestHandler):
            def do_GET(self):
                if urlsplit(self.path).path in {version, roles, sources}:
                    return super().do_GET()
                self.send_error(404)

            def reject(self):
                self.send_error(405)

            do_HEAD = do_POST = do_PUT = do_PATCH = do_DELETE = reject

            def log_message(self, *args):
                pass

        def get(path, status=200):
            conn = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=15)
            try:
                conn.request("GET", path)
                reply = conn.getresponse()
                self.assertEqual(reply.status, status)
                return json.loads(reply.read())
            finally:
                conn.close()

        with run.read_runtime(candidate), run.api.LocalWebServer(("127.0.0.1", 0), ReadHandler) as server:
            self.assertNotEqual(server.server_port, 5173)
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                identity = get(version)["knowledge_version"]
                actual = get(roles)
                self.assertEqual(identity, summary["identity"]["after"]["knowledge_version"])
                self.assertEqual(actual["identity"], summary["identity"]["after"])
                def links(rows):
                    return {row["id"]: (row["review_status"], row["candidate_work_functions"]) for row in rows}
                self.assertEqual(links(actual["data"]["gartner_roles"]), links(expected))
                self.assertEqual(sum(len(v[1]) for v in links(expected).values()), 46)
                for tab in run.old.GAPS:
                    row = next(v for v in reversed(refs) if v["table"] == tab)
                    reply = get(sources + "?" + urlencode({"target_ref": row["target_ref"]}))
                    self.assertEqual(reply["knowledge_version"], identity)
                    self.assertEqual(reply["data"]["canonical_ref"], row["resolved_ref"])
                    self.assertIn(row["evidence_ref"], [v["evidence_ref"] for v in reply["data"]["items"]])
                    fid = run.old.GAPS[tab][0]
                    stale = f"standard_control:{fid}:{tab}:{fid}:{tab}:0"
                    get(sources + "?" + urlencode({"target_ref": stale}), 404)
            finally:
                server.shutdown()
                thread.join(timeout=5)
                self.assertFalse(thread.is_alive())


if __name__ == "__main__":
    unittest.main()
