"""Only the new method-content supply and publication boundary; no agent reruns."""
from __future__ import annotations

import asyncio
import copy
import hashlib
import importlib.util
import json
import sqlite3
import tempfile
import unittest
from types import SimpleNamespace
from contextlib import closing
from pathlib import Path
from unittest import mock

from mcp.server.fastmcp import FastMCP
from sapd_wiki.local_mcp.base_query_service import BaseKnowledgeQueryService
from sapd_wiki.local_mcp.core_adapter import CoreKnowledgeServiceAdapter
from sapd_wiki.local_mcp.dev_fixture import create_dev_formal_base
from sapd_wiki.local_mcp.mcp_tools import ToolRegistrar
from tests.test_content_candidate_t1 import MODULE as builder
from tests.test_content_release_pipeline import MODULE as publisher
from tests.mcp.test_unified_content_query import request_context

ROOT = Path(__file__).resolve().parents[2]
REF = "base:content_document:method-fixture"


def fixture_unit():
    return {"approval": {"status": "pending"}, "structure": {
        "schema_version": "method-unit-v1", "method_id": "fixture-method",
        "method_version": "v1", "unit_key": "design", "title": "测试方法 目标设计",
        "source_sha256": "a" * 64, "parent": {"key": "design", "title": "目标设计"},
        "coverage": {"complete_method": False, "included_steps": ["s1", "s2"], "scope": "仅设计阶段"},
        "sources": [{"ref": f"{REF}:page:00{i}", "locator": f"pdf-page:{i}", "label": f"来源{i}"} for i in (1, 2)],
        "steps": [
            {"key": "s1", "title": "工作需求", "parent_key": "design", "views": [
                {"source_ref": REF + ":page:001", "label": "步骤表", "fields": [{"name": "输入", "values": ["调研记录", "/"]}]},
                {"source_ref": REF + ":page:002", "label": "图示", "fields": [{"name": "输入", "values": ["远景"]}]}]},
            {"key": "s2", "title": "能力设计", "parent_key": "design", "views": [
                {"source_ref": REF + ":page:001", "label": "步骤表", "fields": [{"name": "输入", "values": ["工作需求"]}]}]}
        ],
        "dependencies": [{"from_step": "s1", "to_step": "s2", "artifact": "工作需求", "source_refs": [REF + ":page:001"]}],
        "external_inputs": [], "limitations": ["不覆盖其他阶段"]
    }}


def approve_fixture(unit):
    # Synthetic approval is test data only, never a real content-owner approval.
    unit["approval"] = {
        "status": "approved", "reviewer": "fixture-only-owner", "reviewer_role": "content_owner",
        "approved_at": "2026-10-26T00:00:00Z", "source_sha256": unit["structure"]["source_sha256"],
        "structure_sha256": builder.sha256_bytes(builder.json_text(unit["structure"]).encode()),
        "source_refs": [s["ref"] for s in unit["structure"]["sources"]],
    }


class MethodUnitContentTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="sapd-method-unit-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.database = create_dev_formal_base(self.root)
        self.unit = fixture_unit()
        self.document = {
            "document_id": "method-fixture", "stable_ref": REF,
            "business_title": "测试方法", "format": "pdf", "source_path": "unused.pdf",
            "semantic_source": True, "parser": "pdf-text-layer", "ocr_policy": "never",
            "logical_file_name": "method-fixture.pdf", "sha256": "a" * 64,
            "method_units": [self.unit],
        }
        self.sources = {f"{REF}:page:00{i}": builder.Fragment(
            stable_ref=f"{REF}:page:00{i}", fragment_type="pdf_page", ordinal=i,
            title=f"原始页{i}", body=f"原始页{i}内容", notes="", source_locator=f"pdf-page:{i}",
            extraction_status="text_layer") for i in (1, 2)}
        self.manifest = {"manifest_id": "method-test", "manifest_version": "1", "documents": [self.document]}
        self.manifest_path = self.root / "manifest.json"
        with closing(sqlite3.connect(self.database)) as conn, conn:
            conn.row_factory = sqlite3.Row
            conn.executescript((ROOT / "config/sql/content-query-schema-v1.sql").read_text())
            with mock.patch.dict(builder.PARSERS, {"pdf": lambda *_: (list(self.sources.values()), [])}):
                builder.insert_document(conn, self.document, self.manifest, {"entries": [], "policy": {}}, "2026-10-26")

    def insert(self):
        with closing(sqlite3.connect(self.database)) as conn, conn:
            conn.row_factory = sqlite3.Row
            builder.insert_method_units(conn, self.document, "2026-10-26")
        self.manifest_path.write_text(builder.json_text(self.manifest))
        return builder.method_unit_fragment(self.document, self.unit, self.sources, 3)

    def service(self):
        service = BaseKnowledgeQueryService.create(base_database=self.database, cursor_key=b"method-unit-key-" + b"x" * 32)
        self.addCleanup(service.close)
        return service

    def test_search_detail_source_sdk_preserve_complete_unit_and_candidate_identity(self):
        fragment = self.insert()
        before = hashlib.sha256(self.database.read_bytes()).hexdigest()
        service = self.service()
        server = FastMCP("method-unit-affected-check")
        ToolRegistrar(server, CoreKnowledgeServiceAdapter(service)).register()
        tools = server._tool_manager._tools
        search = asyncio.run(tools["search_knowledge"].run({"query": "目标设计", "object_types": ["content_section"]}))
        item = search["data"]["items"][0]
        self.assertEqual(item["canonical_ref"], fragment.stable_ref)
        self.assertEqual(item["status"], "candidate")
        self.assertFalse(item["method_unit"]["coverage"]["complete_method"])
        detail = asyncio.run(tools["get_knowledge_object"].run({"canonical_ref": item["canonical_ref"]}))
        detail = detail.structuredContent
        self.assertEqual(detail["data"]["description"], fragment.body)
        structure = detail["data"]["business_metadata"]["method_structure"]
        self.assertEqual(structure, self.unit["structure"])
        self.assertEqual(structure["steps"][0]["views"][0]["fields"][0]["values"], ["调研记录", "/"])
        self.assertEqual(structure["steps"][0]["views"][1]["fields"][0]["values"], ["远景"])
        evidence = asyncio.run(tools["get_source_evidence"].run({"canonical_ref": fragment.stable_ref}))
        self.assertEqual({e["content_location"] for e in evidence["data"]["items"]}, {"pdf-page:1", "pdf-page:2"})
        self.assertLess(len(builder.json_text(detail["data"])), 16000)
        self.assertEqual(hashlib.sha256(self.database.read_bytes()).hexdigest(), before)

    def test_revision_is_content_addressed_not_ordinal_and_old_ref_never_redirects(self):
        first = self.insert()
        reordered = builder.method_unit_fragment(self.document, self.unit, self.sources, 9)
        self.assertEqual(first.stable_ref, reordered.stable_ref)
        self.unit["structure"]["steps"][0]["views"][0]["fields"][0]["values"].append("新增依据")
        with closing(sqlite3.connect(self.database)) as conn, conn:
            conn.execute("DELETE FROM content_source_evidence WHERE target_ref=?", (first.stable_ref,))
            conn.execute("DELETE FROM content_fragments WHERE stable_ref=?", (first.stable_ref,))
        second = self.insert()
        self.assertNotEqual(first.stable_ref, second.stable_ref)
        service = self.service()
        self.assertIsNone(service.repository.get_object(first.stable_ref))
        self.assertEqual(service.repository.get_object(second.stable_ref)["description"], second.body)

    def test_method_summary_survives_actual_http_output_conversion(self):
        """Tool.run alone skips SDK output conversion; use the HTTP boundary."""
        import httpx
        from sapd_wiki.local_mcp.base_query_service import POLICY_VERSION
        from sapd_wiki.local_mcp.sidecar import Sidecar, SidecarConfig

        fragment = self.insert()
        service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"method-wire-key-" + b"x" * 32,
            connect_factory=lambda database, **kwargs: sqlite3.connect(
                database, check_same_thread=False, **kwargs
            ),
        )
        self.addCleanup(service.close)
        sidecar = Sidecar.build(
            config=SidecarConfig.for_web_dev(configured_port=28991, policy_version=POLICY_VERSION),
            service=CoreKnowledgeServiceAdapter(service),
        )
        self.addCleanup(sidecar.close)

        async def request():
            async with sidecar.app.router.lifespan_context(sidecar.app):
                async with httpx.AsyncClient(
                    transport=httpx.ASGITransport(app=sidecar.app),
                    base_url="http://127.0.0.1:28991",
                ) as client:
                    return await client.post("/mcp", json={
                        "jsonrpc": "2.0", "id": 1, "method": "tools/call",
                        "params": {"name": "search_knowledge", "arguments": {
                            "query": "目标设计", "object_types": ["content_section"]
                        }},
                    }, headers={"Accept": "application/json", "MCP-Protocol-Version": "2025-11-25"})

        response = asyncio.run(request())
        self.assertEqual(response.status_code, 200, response.text)
        result = response.json()["result"]
        self.assertFalse(result.get("isError", False), result)
        item = next(x for x in result["structuredContent"]["data"]["items"]
                    if x["canonical_ref"] == fragment.stable_ref)
        expected = fragment.metadata["method_unit"]
        self.assertEqual(item.get("method_unit"), expected)
        self.assertEqual(item["status"], "candidate")
        self.assertLess(len(response.content), 65536)

    def test_source_parent_coverage_and_budget_fail_closed(self):
        changes = [
            lambda s: s.update(source_sha256="b" * 64),
            lambda s: s["sources"][0].update(locator="pdf-page:99"),
            lambda s: s["steps"][0].update(parent_key="requirements"),
            lambda s: s["coverage"].update(included_steps=["s1"]),
            lambda s: s["steps"][0]["views"][0]["fields"][0].update(values=["大" * 16000]),
        ]
        for change in changes:
            unit = copy.deepcopy(self.unit)
            change(unit["structure"])
            with self.subTest(change=change), self.assertRaises(ValueError):
                builder.method_unit_fragment(self.document, unit, self.sources, 3)

    def test_pending_content_is_readable_only_as_candidate_and_blocks_publication(self):
        self.insert()
        with self.assertRaisesRegex(ValueError, "APPROVAL_REQUIRED"):
            publisher.require_method_publication(self.manifest_path, self.database)

    def test_approval_binds_content_sources_and_actual_database(self):
        approve_fixture(self.unit)
        fragment = self.insert()
        publisher.require_method_publication(self.manifest_path, self.database)
        with closing(sqlite3.connect(self.database)) as conn, conn:
            conn.execute("UPDATE content_fragments SET body=body || ' altered' WHERE stable_ref=?", (fragment.stable_ref,))
        with self.assertRaisesRegex(ValueError, "STRUCTURE_MISMATCH"):
            publisher.require_method_publication(self.manifest_path, self.database)

    def test_approval_is_not_inherited_by_a_changed_structure(self):
        approve_fixture(self.unit)
        self.unit["structure"]["title"] += " 修订"
        with self.assertRaisesRegex(ValueError, "APPROVAL_BINDING"):
            self.insert()

    def test_legal_source_upgrade_changes_ref_even_when_business_fields_are_identical(self):
        approve_fixture(self.unit)
        original = builder.method_unit_fragment(self.document, self.unit, self.sources, 3)
        upgraded = copy.deepcopy(self.unit)
        document = copy.deepcopy(self.document)
        document["sha256"] = "b" * 64
        upgraded["structure"]["source_sha256"] = document["sha256"]
        # Old approval cannot follow the otherwise unchanged business fields.
        with self.assertRaisesRegex(ValueError, "APPROVAL_BINDING"):
            builder.method_unit_fragment(document, upgraded, self.sources, 3)
        approve_fixture(upgraded)
        replacement = builder.method_unit_fragment(document, upgraded, self.sources, 3)
        self.assertNotEqual(original.stable_ref, replacement.stable_ref)
        self.assertEqual(original.metadata["method_structure"]["steps"], replacement.metadata["method_structure"]["steps"])

    def test_undeclared_method_content_blocks_publication(self):
        self.insert()
        self.manifest_path.write_text('{"documents":[]}')
        with self.assertRaisesRegex(ValueError, "UNDECLARED"):
            publisher.require_method_publication(self.manifest_path, self.database)

    def test_apply_rechecks_approval_before_any_copy(self):
        self.insert()
        run_dir = self.root / "release"
        run_dir.mkdir()
        sentinel = self.root / "formal-sentinel.sqlite3"
        sentinel.write_bytes(b"must-not-be-touched")
        state = {"status": "gated", "release_id": "a" * 64,
                 "verification": {"result": "pass", "candidate": {}},
                 "build": {"candidate": {}}, "paths": {
                     "formal_query": str(sentinel), "formal_asset": str(sentinel),
                     "candidate_query": str(self.database), "candidate_asset": str(sentinel),
                     "user_database": str(sentinel), "content_manifest": str(self.manifest_path)}}
        with mock.patch.object(publisher, "bounded_release_dir", return_value=run_dir), \
                mock.patch.object(publisher, "load_state", return_value=(run_dir, state)), \
                mock.patch.object(publisher, "ensure_inputs_unchanged"), \
                mock.patch.object(publisher, "atomic_copy") as copy_call:
            with self.assertRaisesRegex(ValueError, "APPROVAL_REQUIRED"):
                publisher.apply_release(SimpleNamespace(release_id=state["release_id"], confirm="APPLY_CONTENT_RELEASE_" + state["release_id"]))
            copy_call.assert_not_called()
        self.assertEqual(sentinel.read_bytes(), b"must-not-be-touched")
        self.assertFalse((run_dir / "recovery").exists())


if __name__ == "__main__":
    unittest.main()
