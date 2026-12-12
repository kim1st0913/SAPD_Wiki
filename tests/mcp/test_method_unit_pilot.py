"""Affected source-to-SDK acceptance on a disposable copy; not native Agent acceptance."""
from __future__ import annotations

import asyncio
import copy
import json
import os
import sqlite3
import tempfile
import time
import unittest
from contextlib import closing
from pathlib import Path

from mcp.server.fastmcp import FastMCP
from sapd_wiki.local_mcp.base_query_service import BaseKnowledgeQueryService
from sapd_wiki.local_mcp.core_adapter import CoreKnowledgeServiceAdapter
from sapd_wiki.local_mcp.mcp_tools import ToolRegistrar
from tests.test_content_candidate_t1 import MODULE as builder
from tests.test_content_release_pipeline import MODULE as publisher

ROOT = Path(__file__).resolve().parents[2]
ARTIFACT = ROOT / "artifacts/method-unit-pilot-20261026"
FORMAL = ROOT / "data/database/sapd_wiki.sqlite3"


@unittest.skipUnless(FORMAL.is_file(), "local source snapshot unavailable")
class MethodUnitPilotTests(unittest.TestCase):
    def test_target_design_source_to_existing_sdk(self):
        started = time.perf_counter()
        unit = json.loads((ARTIFACT / "target-design.unit.json").read_text())
        manifest = json.loads((ROOT / "config/content-source-manifest.v1.json").read_text())
        document = copy.deepcopy(next(d for d in manifest["documents"] if d["document_id"] == "business-oriented-data-security-design-method-v2.1"))
        document["method_units"] = [unit]
        source_path = ROOT / document["source_path"]
        self.assertEqual(builder.sha256_file(source_path), unit["structure"]["source_sha256"])
        source_hash_before = builder.sha256_file(source_path)
        formal_hash_before = builder.sha256_file(FORMAL)
        with tempfile.TemporaryDirectory(prefix="sapd-method-pilot-") as directory:
            database = Path(directory) / "candidate.sqlite3"
            builder.sqlite_backup(FORMAL, database)
            with closing(sqlite3.connect(database)) as conn, conn:
                conn.row_factory = sqlite3.Row
                registered = conn.execute("SELECT source_asset_hash FROM content_documents WHERE stable_ref=?", (document["stable_ref"],)).fetchone()
                self.assertEqual(registered[0], source_hash_before)
                protected_before = {table: conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
                                    for table in publisher.PROTECTED_BASE_TABLES}
                directory_before = conn.execute("SELECT COUNT(*) FROM content_relations WHERE source_ref=?", (document["stable_ref"],)).fetchone()[0]
                builder.insert_method_units(conn, document, "2026-10-26")
                row = conn.execute("SELECT stable_ref,body,metadata_json FROM content_fragments WHERE extraction_status='method_structure_v1'").fetchone()
                ref = row["stable_ref"]
                self.assertEqual(json.loads(row["metadata_json"])["method_structure"], unit["structure"])
                for table, count in protected_before.items():
                    self.assertEqual(conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0], count)
                self.assertEqual(conn.execute("SELECT COUNT(*) FROM content_relations WHERE source_ref=?", (document["stable_ref"],)).fetchone()[0], directory_before)
            build_seconds = time.perf_counter() - started
            core = BaseKnowledgeQueryService.create(base_database=database, content_asset_db=ROOT / "data/database/sapd_content_assets.sqlite3", cursor_key=b"method-pilot-readonly-key-" + b"x" * 32)
            try:
                server = FastMCP("method-pilot-existing-sdk")
                ToolRegistrar(server, CoreKnowledgeServiceAdapter(core)).register()
                tools = server._tool_manager._tools
                responses = {}
                timings = {}
                # No prescribed page/ref in the Search input; this is service
                # discoverability, not a claim that an Agent chose the result.
                for name, params in [
                    ("search_knowledge", {"query": "数据安全 目标设计", "object_types": ["content_section"]}),
                    ("get_knowledge_object", {"canonical_ref": ref}),
                    ("get_source_evidence", {"canonical_ref": ref}),
                ]:
                    t0 = time.perf_counter()
                    value = asyncio.run(tools[name].run(params))
                    payload = value if isinstance(value, dict) else value.structuredContent
                    self.assertIsNotNone(payload)
                    responses[name] = payload
                    timings[name] = round(time.perf_counter() - t0, 6)
                search = responses["search_knowledge"]["data"]["items"]
                self.assertIn(ref, {x["canonical_ref"] for x in search})
                detail = responses["get_knowledge_object"]["data"]
                self.assertEqual(detail["status"], "candidate")
                structure = detail["business_metadata"]["method_structure"]
                self.assertEqual(structure, unit["structure"])
                self.assertEqual([s["parent_key"] for s in structure["steps"]], ["4", "4"])
                self.assertEqual([s["key"] for s in structure["steps"]], ["4.1", "4.2"])
                self.assertFalse(structure["coverage"]["complete_method"])
                self.assertEqual(len(structure["steps"][0]["views"][0]["fields"][0]["values"]), 3)
                self.assertEqual(len(structure["steps"][0]["views"][1]["fields"][0]["values"]), 5)
                evidence = responses["get_source_evidence"]["data"]["items"]
                self.assertEqual({e["content_location"] for e in evidence}, {"pdf-page:26", "pdf-page:27", "pdf-page:28"})
                original_refs = [s["ref"] for s in structure["sources"]]
                originals = [core.repository.get_object(r) for r in original_refs]
                self.assertTrue(all(x and x.get("content_asset_links", {}).get("visual") for x in originals))
                self.assertLess(len(builder.json_text(detail)), 16000)
                self.assertLess(len(builder.json_text(responses["get_knowledge_object"]).encode()), 65536)
                report = {
                    "result": "supply_sdk_pass", "native_agent_acceptance": "not_run_tools_unavailable",
                    "content_owner_approval": "pending", "production_apply": "not_run_not_authorized",
                    "source_sha256": source_hash_before, "formal_sha256": formal_hash_before,
                    "unit_ref": ref, "search_position": next(i + 1 for i, x in enumerate(search) if x["canonical_ref"] == ref),
                    "detail_characters": len(builder.json_text(detail)),
                    "detail_utf8_bytes": len(builder.json_text(responses["get_knowledge_object"]).encode()),
                    "source_locations": sorted(e["content_location"] for e in evidence),
                    "original_visual_refs_resolve": True, "actual_media_display": "not_tested",
                    "candidate_build_seconds": round(build_seconds, 6), "sdk_seconds": timings,
                    "end_to_end_first_answer_seconds": None, "accuracy_improvement": "not_established",
                    "efficiency_improvement": "not_established", "responses": responses,
                }
                if os.environ.get("SAPD_METHOD_PILOT_SAVE_EVIDENCE") == "1":
                    (ARTIFACT / "supply-evidence.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
                print(json.dumps({k: v for k, v in report.items() if k != "responses"}, ensure_ascii=False))
            finally:
                core.close()
        self.assertEqual(builder.sha256_file(FORMAL), formal_hash_before)
        self.assertEqual(builder.sha256_file(source_path), source_hash_before)


if __name__ == "__main__":
    unittest.main()
