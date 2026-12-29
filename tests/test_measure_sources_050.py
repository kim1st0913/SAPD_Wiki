from copy import deepcopy
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from openpyxl import Workbook

from scripts import verify_measure_sources_050 as audit


class MeasureReadbackTests(unittest.TestCase):
    def test_merged_rows_are_resolved_only_inside_the_actual_range(self):
        sheet = Workbook().active
        sheet.title = "test"
        sheet["G2"] = "shared"
        sheet.merge_cells("G2:G3")
        refs = [dict(source_sheet="test", source_cell=f"G{i}", source_row=i, raw_value="shared")
                for i in (2, 3, 3)]
        self.assertEqual(audit.check_cells(sheet, refs), {"distinct_cells": 2, "merged_offsets": 2})
        with self.assertRaisesRegex(ValueError, "G4"):
            audit.check_cells(sheet, [dict(refs[0], source_row=4, source_cell="G4")])
        with self.assertRaisesRegex(ValueError, "G3"):
            audit.check_cells(sheet, [dict(refs[1], raw_value="changed")])

    def setUp(self):
        self.version = {"knowledge_version": audit.VERSION, "manifest_digest": "sha256:" + audit.release.QUERY_SHA}
        self.bindings = {"object": {
            name: dict(source_hash="source", source_sheet="sheet", source_column="name",
                       source_row=i, source_cell=f"A{i}")
            for i, name in enumerate(("one", "two", "three"), 1)}}
        self.pages = [
            {"data": {"items": [dict(fields, canonical_ref="object", evidence_ref=name)]},
             "page": {"has_more": i < 3, "next_cursor": f"p{i}"}}
            for i, (name, fields) in enumerate(self.bindings["object"].items(), 1)]

    def reader(self, route, **params):
        if route == "version":
            return {"data": self.version}
        self.assertEqual(params["canonical_ref"], "object")
        return self.pages[int(params.get("cursor", "p0")[1:])]

    def test_full_set_and_boundaries(self):
        self.assertEqual(3, audit.check_api(self.reader, self.bindings))
        self.version["manifest_digest"] = "wrong"
        with self.assertRaisesRegex(ValueError, "database"):
            audit.check_api(self.reader, self.bindings)

    def test_equal_counts_cannot_hide_a_wrong_binding(self):
        for key in ("canonical_ref", "evidence_ref", *audit.FIELDS):
            with self.subTest(key=key):
                row = self.pages[1]["data"]["items"][0]
                old = row[key]
                row[key] = "one" if key == "evidence_ref" else "wrong"
                with self.assertRaises(ValueError):
                    audit.check_api(self.reader, self.bindings)
                row[key] = old

    def test_no_partial_or_stalled_reads(self):
        original = deepcopy(self.pages)
        for key, value in (("has_more", False), ("next_cursor", "p1"), ("next_cursor", "")):
            with self.subTest(key=key, value=value):
                self.pages = deepcopy(original)
                self.pages[1]["page"][key] = value
                with self.assertRaises(ValueError):
                    audit.check_api(self.reader, self.bindings)
        self.pages[1]["data"]["items"].clear()
        with self.assertRaisesRegex(ValueError, "empty page"):
            audit.check_api(self.reader, self.bindings)

    def test_only_explicit_loopback_ports(self):
        for url in ("http://127.0.0.1:0", "http://127.0.0.1:65536", "http://127.0.0.1:5173/x",
                    "http://127.0.0.1:5173@example.org", "http://other.test:5173"):
            with self.subTest(url=url), self.assertRaises(ValueError):
                audit.local_reader(url)

    def test_bundle_must_be_running_from_the_verified_directory(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            (root / "logs").mkdir()
            url = "http://127.0.0.1:12345"
            state = dict(bundle_root=str(root), host="127.0.0.1", port=12345,
                         url=url + "/", pid=123, started_at="run-1")
            (root / "logs/runtime-state.json").write_text(json.dumps(state))
            info = dict(label="bundle", content_query_database=dict(path="data/base/sapd_wiki_base.sqlite3"),
                        content_asset_database=dict(path="data/base/sapd_content_assets.sqlite3"))

            def read(route):
                self.assertEqual(route, "health")
                return dict(ok=True, data=dict(runtime=info), state=state)

            self.assertEqual(audit.bundle_identity(read, root, url), (123, "run-1"))
            with self.assertRaises(ValueError):
                audit.bundle_identity(read, root, "http://127.0.0.1:5173")
            for obj, key, wrong in ((info, "label", "stable"), (state, "pid", 999),
                                    (state, "bundle_root", str(root / "other")),
                                    (info["content_asset_database"], "path", "other")):
                with self.subTest(key=key):
                    old, obj[key] = obj[key], wrong
                    with self.assertRaises(ValueError):
                        audit.bundle_identity(read, root, url)
                    obj[key] = old

    def test_restart_between_readbacks_is_not_an_installation_pass(self):
        argv = ["audit", "--url", "http://127.0.0.1:12345", "--runtime", "sample"]
        with (patch("sys.argv", argv),
              patch.object(audit, "expected", return_value=(self.bindings, {})),
              patch.object(audit, "local_reader", return_value=self.reader),
              patch.object(audit, "bundle_identity", side_effect=[(23, "first"), (24, "second")]),
              self.assertRaisesRegex(ValueError, "process changed")):
            audit.main()
