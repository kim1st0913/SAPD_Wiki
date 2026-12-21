"""Current maintenance IDs must resolve to a single, typed, active evidence owner."""
from __future__ import annotations

from contextlib import closing
from copy import deepcopy
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch

from sapd_wiki import api_server
from sapd_wiki.capability_maintenance_projection import _project_object
from sapd_wiki.local_mcp.base_query_service import BaseKnowledgeQueryService
from sapd_wiki.local_mcp.dev_fixture import create_dev_formal_base
from sapd_wiki.maintenance_evidence import resolve_maintenance_ref
from tests.mcp.test_unified_content_query import request_context


CRF = "CRF-SAFEGUARDS-CORE-2026"
TABLE = "crf-safeguards-core-2026"
PREFIX = f"standard_control:crf:{TABLE}:"
REF = "base:standard_control:opaque-id"


class MaintenanceEvidenceTests(unittest.TestCase):
    def setUp(self) -> None:
        root = tempfile.TemporaryDirectory(prefix="sapd-maintenance-evidence-")
        self.addCleanup(root.cleanup)
        database = create_dev_formal_base(Path(root.name) / "base")
        control = {"framework_code": CRF, "original_control_id": "SDO-23", "standard_section": "safeguards_core"}
        duplicate = {**control, "original_control_id": "SDO-24"}
        items = [
            ("wrong-framework", "standard_control", "active", "other", {**control, "framework_code": "OTHER"}),
            ("malformed", "standard_control", "active", "malformed", {}),
            ("retired", "standard_control", "inactive", "retired", control),
            ("selected", "standard_control", "active", REF, control),
            ("duplicate-a", "standard_control", "active", "duplicate-a", duplicate),
            ("duplicate-b", "standard_control", "active", "duplicate-b", duplicate),
            ("bad-section", "standard_control", "active", "bad-section", {
                **control, "original_control_id": "SDO-25", "standard_section": "maturity_model",
            }),
            ("tier", "standard_tier", "active", "tier-owner", {
                "framework_code": "CRF-MATURITY-MODEL-2026", "original_tier_id": "Level 1",
                "standard_section": "maturity_model",
            }),
            ("service:1", "security_technical_service", "active", "service-owner", {}),
            ("service:2", "security_technical_service", "inactive", "old-service", {}),
            ("process:1", "process_reference", "active", "process-owner", {}),
            ("measure:1", "security_technical_measure", "active", "measure-owner", {}),
        ]
        with closing(sqlite3.connect(database)) as connection, connection:
            connection.executemany(
                """INSERT INTO knowledge_items
                   (id,type,status,stable_ref,metadata_json,title,code,created_at,updated_at)
                   VALUES (?,?,?,?,?,'同名对象','SAME-CODE','now','now')""",
                [(*item[:-1], json.dumps(item[-1])) for item in items],
            )
            connection.execute("UPDATE source_references SET target_id='selected' WHERE id='evidence-a'")
            connection.execute("UPDATE knowledge_items SET metadata_json='malformed' WHERE id='malformed'")
        self.service = BaseKnowledgeQueryService.create(base_database=database, cursor_key=b"x" * 32)
        self.addCleanup(self.service.close)
        self.framework = {"id": "crf", "frameworkCode": CRF, "tabs": [{"id": TABLE}]}
        self.standards = {"frameworks": [self.framework], "generated_at": "now"}
        self.rows = [
            {"Safeguard ID": "SDO-24", "title": "同名对象"},
            {"Safeguard ID": "SDO-23", "title": "同名对象"},
        ]
        self.table = {"id": TABLE, "frameworkId": "crf", "generated_at": "now", "rows": self.rows}
        self.tables = [self.table]

    def resolve(self, ref: str) -> str:
        return resolve_maintenance_ref(
            ref, service=self.service, standards=self.standards, read_tables=lambda _: self.tables,
        )

    def test_actual_search_id_resolves_by_framework_and_original_id_then_reads_source(self) -> None:
        before = deepcopy((self.standards, self.tables))
        search = []
        with patch.object(api_server, "read_data_package", return_value=self.standards), \
             patch.object(api_server, "_standard_detail_payloads", return_value=self.tables):
            api_server._add_standard_search_items(search, set())
        item = next(i for i in search if i.get("code") == "SDO-23")
        self.assertEqual(item["target_ref"], PREFIX + f"crf:{TABLE}:1")
        ref = self.resolve(item["target_ref"])
        self.assertEqual(ref, REF)
        source = self.service.get_source_evidence(ref, include_excerpt=False, request=request_context())
        self.assertEqual(len(source.data["items"]), 1)
        self.assertNotIn("Synthetic raw value", str(source.data))
        self.assertEqual(before, (self.standards, self.tables))

    def test_explicit_row_identity_survives_reorder_and_excludes_ordinal_aliases(self) -> None:
        self.rows[1] = {"id": "explicit:a", "values": {"Safeguard ID": "SDO-23"}}
        self.assertEqual(self.resolve(PREFIX + "explicit:a"), REF)
        self.rows.reverse()
        self.assertEqual(self.resolve(PREFIX + "explicit:a"), REF)
        for tail in ("0", f"crf:{TABLE}:0", "SDO-23", "同名对象", "explicit:b"):
            with self.subTest(tail=tail):
                self.assertEqual(self.resolve(PREFIX + tail), "")
        self.rows[0]["values"].clear()
        self.assertEqual(self.resolve(PREFIX + "explicit:a"), "")

    def test_ambiguous_and_mixed_version_selections_fail_closed(self) -> None:
        target = PREFIX + f"crf:{TABLE}:1"
        self.assertEqual(self.resolve(PREFIX + f"crf:{TABLE}:0"), "")  # two active owners
        self.assertEqual(self.resolve(target), REF)
        for collection, extra in [
            (self.standards["frameworks"], dict(self.framework)),
            (self.tables, dict(self.table)),
            (self.rows, {"id": f"crf:{TABLE}:1", "Safeguard ID": "OTHER"}),
            (self.rows, {"id": "other", "Safeguard ID": "SDO-23"}),
        ]:
            collection.append(extra)
            self.assertEqual(self.resolve(target), "")
            collection.pop()
        for key, value in [
            ("generated_at", "then"), ("frameworkId", "other"), ("frameworkCode", "OTHER"),
            ("data_state", "missing_file"), ("rows", None),
        ]:
            with self.subTest(key=key), patch.dict(self.table, {key: value}):
                self.assertEqual(self.resolve(target), "")
        with patch.dict(self.framework, {"frameworkCode": "OTHER"}):
            self.assertEqual(self.resolve(target), "")
        with patch.dict(self.framework, {"tabs": [{"id": "another-table"}]}):
            self.assertEqual(self.resolve(target), "")
        with patch.dict(self.rows[1], {"Safeguard ID": "SDO-25"}):
            self.assertEqual(self.resolve(target), "")

    def test_tier_table_uses_its_own_object_type_and_number(self) -> None:
        tab = "crf-maturity-model-2026"
        self.framework["tabs"].append({"id": tab})
        self.tables.append({"id": tab, "generated_at": "now", "rows": [
            {"id": "one", "等级编号": "Level 1", "Safeguard ID": "SDO-23"},
        ]})
        self.assertEqual(self.resolve(f"standard_control:crf:{tab}:one"), "tier-owner")

    def test_dictionary_uses_only_exact_projected_ids_and_never_reads_standard_tables(self) -> None:
        measure, = self.service.repository.list_base_objects(object_types=("security_technical_measure",))
        measure_id = _project_object(measure)["id"]
        for ref, expected in [
            ("base:security_technical_service:service:1", "service-owner"),
            ("base:security_technical_service:service:2", ""),
            ("base:security_technical_service:SAME-CODE", ""),
            ("base:security_technical_service:同名对象", ""),
            ("base:security_technology_module:service:1", ""),
            ("base:security_process:process:1", "process-owner"),
            (f"base:security_technical_measure:{measure_id}", "measure-owner"),
            ("base:security_technical_measure:measure:1", "measure-owner"),
            ("base:standard_control:selected", ""),
            ("base:fixture_standard_control:object-a", ""),
            ("standard_control:nist-csf-2:csf-core:any", ""),
            ("standard_control:other:crf-safeguards-core-2026:one", ""),
            ("standard_control:crf:unknown:one", ""),
            ("standard_control:crf:crf-safeguards-core-2026:", ""),
            ("base:security_technical_service:", ""),
            ("", ""),
        ]:
            with self.subTest(ref=ref):
                self.assertEqual(resolve_maintenance_ref(
                    ref, service=self.service, standards={}, read_tables=lambda _: self.fail("unexpected read"),
                ), expected)


if __name__ == "__main__":
    unittest.main()
