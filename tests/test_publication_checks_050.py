"""Physical scene paths, frozen exceptions and read-only 0.5.0 publication preflight."""
from __future__ import annotations

from collections import Counter
from contextlib import redirect_stderr, redirect_stdout
from copy import deepcopy
import io
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from openpyxl import Workbook
from openpyxl.styles import Color, PatternFill

from scripts import publication_checks_050 as checks
from scripts import rehearse_data_publication_050 as publish
from sapd_wiki import exports, measure_registration as reg


class ScenePaths(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory())).resolve()
        self.book = Workbook()
        self.addCleanup(self.book.close)
        self.sheet = self.book.active
        self.sheet.title = reg.SHEET
        self.sheet.append(["mapping"])
        self.sheet.append(["", "environment", "segment", "object", "scope", "service", "measure"])
        self.sheet.append(["", "甲", "内网", "系统", "I-NT 网络", "I-NT&T-AS.AD-01 服务一", "措施甲"])
        self.sheet.append(["", None, None, None, None, "I-NT&T-AS.AD-02 服务二"])
        self.sheet.append(["", None, None, None, None, "I-NT&T-AS.AD-03 服务三"])
        self.sheet.append(["", "乙", "外网", "系统", "I-DI 数据", "I-NT&T-AS.AD-01 旧称", "措施乙"])
        self.sheet["G3"].fill = PatternFill(patternType="solid", fgColor=Color(theme=0))
        for col in "BCDE":
            self.sheet.merge_cells(f"{col}3:{col}5")
        self.sheet.merge_cells("G3:G4")
        self.path = self.root / "scene.xlsx"
        self.book.save(self.path)
        self.rows = exports._scene_mapping_rows(self.path)
        self.services = {n:{"code":f"I-NT&T-AS.AD-0{n}"} for n in ("1", "2", "3")}
        self.measures = [
            {"id":"m1","name":"措施甲","related_service_ids":["1","2","3"],
             "sources":[{"sheet":reg.SHEET,"row":6,"cell":"G6","source_hash":"different-version"}]},
            {"id":"m2","name":"措施乙","related_service_ids":["1"],
             "sources":[{"sheet":reg.SHEET,"row":3,"cell":"G3","source_hash":"different-version"}]},
        ]

    def test_cross_version_rows_and_repeated_object_names_cannot_create_edges(self):
        index = exports._scene_measure_index(self.rows, self.measures, self.services)
        one = ("甲", "内网", "系统", "I-NT", "1")
        two = (*one[:-1], "2")
        other = ("乙", "外网", "系统", "I-DI", "1")
        self.assertEqual(set(index), {one, two, other})
        self.assertEqual(set(index[one]), {"m1"})
        self.assertEqual(set(index[other]), {"m2"})
        self.assertEqual([s["cell"] for s in index[two]["m1"]["mapping_sources"]],
                         ["B3","C3","D3","E3","F4","G3"])
        self.assertEqual([v["service_raw"] for v in exports._scene_measure_candidates_from_xlsx(self.path)],
                         ["I-NT&T-AS.AD-01 服务一", "I-NT&T-AS.AD-02 服务二"])
        self.assertNotIn("G", self.rows[5])

    def test_missing_or_conflicting_coordinates_and_ambiguous_paths(self):
        self.measures[0]["related_service_ids"].remove("2")
        self.rows[6]["F"]["value"] = "I-NT&T-AS.AD-99 服务一"
        self.assertEqual(len(exports._scene_measure_index(self.rows, self.measures, self.services)), 1)
        for col in "BCDEFG":
            with self.subTest(col=col):
                item = deepcopy(self.rows[3])
                item.pop(col)
                self.assertEqual(exports._scene_measure_index({3:item}, self.measures, self.services), {})
        with self.assertRaisesRegex(ValueError, "ambiguous scene measure path"):
            exports._scene_measure_index({3:self.rows[3], 7:self.rows[3]}, self.measures, self.services)
        with self.assertRaisesRegex(ValueError, "ambiguous scene service code"):
            exports._scene_measure_index(self.rows, self.measures, {**self.services,"4":self.services["1"]})

    def test_graph_only_exception_keeps_legacy_evidence_without_path(self):
        kind, service = reg.MEASURE, "security_technical_service"
        edge = {"sourceId":"1", "targetId":"m1", "type":"has_measure", "evidenceRefs":["original"]}
        objects = {kind:{"m1":{"type":kind,"id":"m1","title":"措施甲","code":""}},
                   service:{"1":{"type":service,"id":"1","title":"服务一","code":"s1"}}}
        prior = {"environment_scope_tree":[], "objects":deepcopy(objects), "relations":[edge],
                 "evidenceRefs":[{"id":"original"}]}
        graph, seen, refs = [], set(), {}
        exports._retain_graph_only_measures(prior, objects, graph, seen, refs)
        self.assertEqual(graph,[edge])
        self.assertEqual(refs,{"original":{"id":"original"}})
        self.assertFalse(prior["environment_scope_tree"])
        with self.assertRaisesRegex(ValueError,"promoted to scene"):
            exports._retain_graph_only_measures(prior, objects, [], seen, {})
        objects[kind]["m1"]["title"] = "改名"
        with self.assertRaisesRegex(ValueError,"endpoint changed"):
            exports._retain_graph_only_measures(prior, objects, [], set(), {})

    def test_historical_field_granularity(self):
        sheet = publish.Cells(self.sheet)
        for address, raw, expected in (
                ("G4", "措施甲", "literal"), ("G4", "  措施甲", "whitespace_only"),
                ("G5", "措施甲", "different_or_blank"), ("F4:G4", "措施甲", "range_only")):
            category, refs = checks.compare_locator(sheet,address,raw)
            self.assertEqual(category,expected)
            if address == "G4":
                self.assertEqual(refs[0]["anchor"], "G3")
        self.sheet["D6"] = "一\n二"
        self.assertEqual(checks.compare_locator(sheet,"D6","一")[0],"single_line_only")

    def test_copy_bytes_never_grant_approval_or_allow_an_output(self):
        sha = publish.digest(self.path)
        jobs = {"job":{"sha256":sha},reg.SHEET_JOB:{"sha256":"current"}}
        self.assertEqual(checks.historical_copies(jobs, [self.path]),
                         {"verified_copy_sha256":[sha],"missing_sha256":[]})
        with self.assertRaisesRegex(ValueError,"repeated"):
            checks.historical_copies(jobs, [self.path, self.path])
        self.path.write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError,"unknown"):
            checks.historical_copies(jobs, [self.path])
        dest = self.root/"uncreated"
        for args in (["--preflight",str(self.root),"--output",str(dest)],
                     ["--historical-copy",str(self.path),"--output",str(dest)]):
            with redirect_stderr(io.StringIO()):
                self.assertEqual(publish.main(args),2)
            self.assertFalse(dest.exists())


RUN = os.environ.get("SAPD_PUBLICATION_050_RUN")


@unittest.skipUnless(RUN, "requires an isolated D candidate")
class PublicationReceipt(unittest.TestCase):
    def setUp(self):
        self.run_dir = Path(RUN).resolve(strict=True)

    def test_raw_graph_and_exact_paths_before_retention(self):
        result = publish.read(self.run_dir/"comparison.json")["workbench_comparison"][publish.retained.ENV]
        self.assertEqual(result["raw_edges"],result["old_edges"])
        self.assertEqual((result["raw_added"],result["raw_removed"]),([],[]))
        self.assertEqual((result["path_count"],result["path_pairs"],result["graph_only_pairs"]),(191,48,27))
        prior = publish.read(self.run_dir/"environment.json")
        raw = publish.read(self.run_dir/"environment-raw.json")
        exceptions = {(x["sourceId"],x["targetId"]) for x in raw["edges"]}
        self.assertEqual(exceptions, set(map(tuple, prior["edges_outside_catalog"])))
        self.assertTrue(exceptions.isdisjoint({tuple(v["identity"][-2:]) for v in raw["rows"]}))
        self.assertEqual(Counter(r["physical_row"] for r in raw["rows"]),Counter(v["source_row"] for v in prior["rows"]))
        self.assertEqual({v["source_row"] for v in prior["rows"] if not v["present"]},{610,681,755,761,801})

    def test_standard_batch_only_three_tables_gain_locators_and_all_require_one_generation(self):
        prior, new = (self.run_dir/branch/publish.PACKAGE_DIR for branch in ("baseline","candidate"))
        details = checks.standard_batch(prior,new)
        self.assertEqual(details,publish.read(self.run_dir/"comparison.json")["standard_batch"])
        self.assertEqual(sorted(details["locator_rows_by_file"].values()), [4,106,113])
        self.assertEqual(len(details["generated_at_only"]),9)
        path = new/"standards/cis-csc-v8.json"
        def stale(filename):
            observed = publish.read(filename)
            if filename == path:
                observed["generated_at"] = details["before"]
            return observed
        with patch.object(checks,"read",stale), self.assertRaisesRegex(ValueError,"mixed standard batch"):
            checks.standard_batch(prior,new)

    def test_false_authorization_does_not_pass_preflight(self):
        def forged(filename):
            observed = publish.a.read(filename)
            if filename.name == "summary.json":
                observed["publication_authorized"] = True
            return observed
        with patch.object(publish,"read",forged), self.assertRaisesRegex(ValueError,"invalid authorization"):
            publish.preflight(self.run_dir, publish.ROOT)

    def test_preflight_recomputes_three_historical_scopes_and_never_writes(self):
        before = publish.r.hashes(self.run_dir)
        message = io.StringIO()
        with redirect_stdout(message):
            self.assertEqual(publish.main(["--preflight", str(self.run_dir)]),2)
        result = json.loads(message.getvalue())
        self.assertEqual(result["status"], "publication_blocked")
        self.assertTrue(result["evidence_verified"])
        self.assertEqual(result["writes"],0)
        self.assertIn("REPLACEMENT_NOT_AUTHORIZED",result["blockers"])
        self.assertEqual(len(result["historical"]["missing_sha256"]),3)
        self.assertEqual(before,publish.r.hashes(self.run_dir))
        metadata = publish.read(self.run_dir/"approvals.json")
        for job, entry in metadata["historical_comparison"].items():
            self.assertEqual(set(entry["sheets"]),set(metadata["historical_jobs"][job]["sheets"]))
            self.assertFalse(entry["historical_bytes_verified"])
        self.assertEqual(result["fields_checked"],9 + 756 + 2300)


if __name__ == "__main__":
    unittest.main()
