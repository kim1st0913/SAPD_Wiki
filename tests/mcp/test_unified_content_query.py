from __future__ import annotations

import asyncio
import hashlib
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

from mcp.server.fastmcp import FastMCP

from sapd_wiki.local_mcp.base_query_service import (
    SCOPE,
    BaseKnowledgeQueryService,
)
from sapd_wiki.local_mcp.dev_fixture import create_dev_formal_base
from sapd_wiki.local_mcp.core_adapter import CoreKnowledgeServiceAdapter
from sapd_wiki.local_mcp.mcp_tools import SERVER_INSTRUCTIONS, ToolRegistrar
from sapd_wiki.local_mcp.models import RequestContext
from sapd_wiki.local_mcp.errors import PolicyBlockedError


ROOT = Path(__file__).resolve().parents[2]
QUERY_SCHEMA = ROOT / "config/sql/content-query-schema-v1.sql"
DOCUMENT_REF = "base:content_document:test-value-chain"
FRAGMENT_REF = f"{DOCUMENT_REF}:slide:001"
RANKED_FRAGMENT_REF = f"{DOCUMENT_REF}:slide:002"
CONTENT_RELATION_REF = f"{DOCUMENT_REF}:contains:slide:001"
BASE_RELATION_REF = "fixture://relations/a-to-b"
FORMAL_DB = ROOT / "data" / "database" / "sapd_wiki.sqlite3"
FORMAL_CONTENT_ROOT = ROOT / "frontend" / "capability-browser" / "public" / "data"
FORMAL_ASSETS_ROOT = ROOT / "frontend" / "capability-browser" / "assets"
FORMAL_MANIFEST = FORMAL_CONTENT_ROOT / "content-supplemental-projection.v1.json"


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def request_context() -> RequestContext:
    return RequestContext(
        client_id="unified-content-client",
        grant_version="unified-content-grant",
        scope=SCOPE,
        correlation_id="unified-content-correlation",
    )


def add_content_projection(database: Path) -> None:
    connection = sqlite3.connect(database)
    try:
        connection.executescript(QUERY_SCHEMA.read_text(encoding="utf-8"))
        timestamp = "2026-07-26T21:30:00+08:00"
        connection.execute(
            """
            INSERT INTO content_documents(
              id, stable_ref, document_key, title, format, semantic_source,
              parser, ocr_policy, logical_file_name, source_asset_hash,
              manifest_id, manifest_version, metadata_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "content-document-a",
                DOCUMENT_REF,
                "test-value-chain",
                "价值链安全指南",
                "pptx",
                1,
                "presentationml",
                "image-only-slide-fallback",
                "value-chain-security-guide.pptx",
                "a" * 64,
                "test-content-manifest",
                "1.0.0",
                json.dumps(
                    {
                        "inclusion_status": "approved",
                        "source_refs": ["fixture://source/value-chain"],
                        "edition_role": "source_snapshot",
                        "category_code": "architecture",
                    }
                ),
                timestamp,
                timestamp,
            ),
        )
        connection.execute(
            """
            INSERT INTO content_fragments(
              id, stable_ref, document_id, fragment_type, ordinal, title,
              body, notes, source_locator, extraction_status, content_hash,
              metadata_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "content-fragment-a",
                FRAGMENT_REF,
                "content-document-a",
                "pptx_slide",
                1,
                "从价值链角度看安全的角色",
                "ftsbodyonlytoken 安全越来越成为价值交付的质量保障要素。",
                "",
                "pptx-slide:1",
                "ocr_reviewed",
                "b" * 64,
                json.dumps(
                    {
                        "businessTerm": "value delivery",
                        "drawioCellId": "must-not-leak",
                        "style": "must-not-leak",
                    },
                    ensure_ascii=False,
                ),
                timestamp,
                timestamp,
            ),
        )
        connection.executemany(
            """
            INSERT INTO content_bindings(
              id, content_ref, knowledge_ref, binding_type, confidence,
              status, metadata_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    "binding-active-exact",
                    DOCUMENT_REF,
                    "fixture://objects/public-a",
                    "defines",
                    "exact",
                    "active",
                    '{"basis":"reviewed"}',
                    timestamp,
                    timestamp,
                ),
                (
                    "binding-active-manual",
                    DOCUMENT_REF,
                    "fixture://objects/public-c",
                    "describes",
                    "manual",
                    "active",
                    '{"basis":"manual-review"}',
                    timestamp,
                    timestamp,
                ),
                (
                    "binding-active-candidate",
                    DOCUMENT_REF,
                    "fixture://objects/public-b",
                    "elaborates",
                    "candidate",
                    "active",
                    '{}',
                    timestamp,
                    timestamp,
                ),
                (
                    "binding-rejected-exact",
                    DOCUMENT_REF,
                    "fixture://objects/public-b",
                    "provides_rule",
                    "exact",
                    "rejected",
                    '{}',
                    timestamp,
                    timestamp,
                ),
                (
                    "binding-superseded-manual",
                    DOCUMENT_REF,
                    "fixture://objects/public-b",
                    "provides_metric",
                    "manual",
                    "superseded",
                    '{}',
                    timestamp,
                    timestamp,
                ),
            ],
        )
        connection.execute(
            """
            INSERT INTO content_relations(
              id, stable_ref, source_ref, target_ref, relation_type,
              relation_label, ordinal, metadata_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "content-relation-a",
                CONTENT_RELATION_REF,
                DOCUMENT_REF,
                FRAGMENT_REF,
                "contains",
                "contains slide",
                1,
                "{}",
                timestamp,
                timestamp,
            ),
        )
        connection.executemany(
            """
            INSERT INTO content_source_evidence(
              id, target_ref, source_asset_hash, source_locator,
              extraction_method, evidence_hash, metadata_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    "content-evidence-fragment",
                    FRAGMENT_REF,
                    "a" * 64,
                    "pptx-slide:1",
                    "tesseract-ocr-reviewed",
                    "c" * 64,
                    "{}",
                    timestamp,
                ),
                (
                    "content-evidence-relation",
                    CONTENT_RELATION_REF,
                    "a" * 64,
                    "pptx-slide:1",
                    "presentationml-relation",
                    "d" * 64,
                    "{}",
                    timestamp,
                ),
            ],
        )
        connection.execute(
            """
            INSERT INTO source_references(
              id, target_type, target_id, source_file_id,
              source_sheet, source_row, source_column, source_cell,
              raw_value, source_hash, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "evidence-relation-a-b",
                "relation",
                "relation-a-b",
                "source-a",
                "Relations",
                3,
                "Relation",
                "A3",
                "raw relation evidence must not be returned",
                "e" * 64,
                timestamp,
            ),
        )
        connection.commit()
    finally:
        connection.close()


class UnifiedContentQueryTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary = tempfile.TemporaryDirectory(prefix="sapd-unified-content-")
        self.addCleanup(self.temporary.cleanup)
        self.database = create_dev_formal_base(Path(self.temporary.name))
        add_content_projection(self.database)
        self.before_hash = sha256_file(self.database)
        self.service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"unified-content-cursor-" + (b"x" * 32),
        )
        self.addCleanup(self.service.close)
        self.request = request_context()

    def test_search_and_exact_read_cover_content_document_and_fragment(self) -> None:
        search = self.service.search_knowledge(
            "价值链",
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertEqual(
            [item["canonical_ref"] for item in search],
            [DOCUMENT_REF, FRAGMENT_REF],
        )

        document = self.service.get_knowledge_object(
            DOCUMENT_REF,
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(document["object_type"], "content_document")
        self.assertEqual(document["logical_file_name"], "value-chain-security-guide.pptx")

        fragment = self.service.get_knowledge_object(
            FRAGMENT_REF,
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(fragment["object_type"], "pptx_slide")
        self.assertIn("价值交付", fragment["description"])
        self.assertEqual(fragment["business_metadata"]["businessTerm"], "value delivery")
        serialized = json.dumps(fragment, ensure_ascii=False)
        self.assertNotIn("must-not-leak", serialized)
        self.assertNotIn("metadata_json", serialized)

    def test_search_uses_fts_without_reading_fragment_payload_or_document_assets(
        self,
    ) -> None:
        reads: list[tuple[str | None, str | None]] = []

        def audit_read(
            action: int,
            table: str | None,
            column: str | None,
            database: str | None,
            source: str | None,
        ) -> int:
            del database, source
            if action == sqlite3.SQLITE_READ:
                reads.append((table, column))
            return sqlite3.SQLITE_OK

        connection = self.service.repository._connection
        connection.set_authorizer(audit_read)
        try:
            response = self.service.search_knowledge(
                "ftsbodyonlytoken",
                object_types=["content_section"],
                request=self.request,
            ).to_dict()
        finally:
            connection.set_authorizer(None)

        self.assertEqual(
            [item["canonical_ref"] for item in response["data"]["items"]],
            [FRAGMENT_REF],
        )
        forbidden_reads = {
            ("content_fragments", "body"),
            ("content_fragments", "notes"),
            ("content_fragments", "source_locator"),
            ("content_fragments", "content_hash"),
            ("content_documents", "parser"),
            ("content_documents", "ocr_policy"),
            ("content_documents", "source_asset_hash"),
        }
        self.assertFalse(forbidden_reads & set(reads), reads)
        serialized = json.dumps(response, ensure_ascii=False)
        self.assertNotIn("ftsbodyonlytoken", serialized)
        self.assertNotIn("pptx-slide:1", serialized)
        self.assertNotIn("b" * 64, serialized)

    def test_content_name_match_precedes_body_match_and_paginates_without_gaps(
        self,
    ) -> None:
        self.service.close()
        connection = sqlite3.connect(self.database)
        connection.execute(
            """
            INSERT INTO content_fragments(
              id, stable_ref, document_id, fragment_type, ordinal, title,
              body, notes, source_locator, extraction_status, content_hash,
              metadata_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "content-fragment-ranked",
                RANKED_FRAGMENT_REF,
                "content-document-a",
                "pptx_slide",
                2,
                "名称中的 ftsbodyonlytoken",
                "正文不包含查询词。",
                "",
                "pptx-slide:2",
                "ocr_reviewed",
                "d" * 64,
                "{}",
                "2026-07-26T21:30:00+08:00",
                "2026-07-26T21:30:00+08:00",
            ),
        )
        connection.commit()
        connection.close()
        self.before_hash = sha256_file(self.database)
        self.service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"unified-content-cursor-" + (b"x" * 32),
        )

        response = self.service.search_knowledge(
            "ftsbodyonlytoken",
            object_types=["content_section"],
            request=self.request,
        ).to_dict()
        self.assertEqual(
            [item["canonical_ref"] for item in response["data"]["items"]],
            [RANKED_FRAGMENT_REF, FRAGMENT_REF],
        )

        seen: list[str] = []
        cursor: str | None = None
        while True:
            page = self.service.search_knowledge(
                "ftsbodyonlytoken",
                object_types=["content_section"],
                limit=1,
                cursor=cursor,
                request=self.request,
            ).to_dict()
            refs = [item["canonical_ref"] for item in page["data"]["items"]]
            self.assertLessEqual(len(refs), 1)
            seen.extend(refs)
            if not page["page"]["has_more"]:
                break
            cursor = page["page"]["next_cursor"]
        self.assertEqual(seen, [RANKED_FRAGMENT_REF, FRAGMENT_REF])
        self.assertEqual(len(seen), len(set(seen)))

    def test_content_search_filters_support_source_edition_category_and_alias_type(self) -> None:
        response = self.service.search_knowledge(
            "价值链",
            object_types=["content_document"],
            category_codes=["architecture"],
            source_refs=["fixture://source/value-chain"],
            edition_roles=["source_snapshot"],
            statuses=["approved"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(response["total_count"], 1)
        self.assertEqual(response["items"][0]["canonical_ref"], DOCUMENT_REF)
        section = self.service.search_knowledge(
            "价值链",
            object_types=["content_section"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(section["total_count"], 1)
        self.assertEqual(section["items"][0]["canonical_ref"], FRAGMENT_REF)

    def test_non_ascii_multiterm_fallback_is_same_fragment_and_filter_safe(self) -> None:
        multi_refs = {
            "split": f"{DOCUMENT_REF}:slide:003",
            "body_only": f"{DOCUMENT_REF}:slide:004",
            "notes_only": f"{DOCUMENT_REF}:slide:005",
            "mixed": f"{DOCUMENT_REF}:slide:006",
            "literal": f"{DOCUMENT_REF}:slide:007",
            "wildcard_candidate": f"{DOCUMENT_REF}:slide:008",
            "title_body": f"{DOCUMENT_REF}:slide:009",
            "title_only": f"{DOCUMENT_REF}:slide:010",
        }
        connection = sqlite3.connect(self.database)
        connection.executemany(
            """
            INSERT INTO content_fragments(
              id, stable_ref, document_id, fragment_type, ordinal, title,
              body, notes, source_locator, extraction_status, content_hash,
              metadata_json, created_at, updated_at
            ) VALUES (?, ?, 'content-document-a', 'pptx_slide', ?, ?, ?, ?, ?,
                      'ocr_reviewed', ?, ?, ?, ?)
            """,
            [
                (
                    "content-fragment-multi-split",
                    multi_refs["split"],
                    3,
                    "同一页分散命中",
                    "正文记录漏洞扫描结果。",
                    "备注记录整改事项。",
                    "pptx-slide:3",
                    "e" * 64,
                    json.dumps(
                        {
                            "category_code": "multi-term",
                            "source_refs": ["fixture://source/multi"],
                        },
                        ensure_ascii=False,
                    ),
                    "2026-07-26T21:30:00+08:00",
                    "2026-07-26T21:30:00+08:00",
                ),
                (
                    "content-fragment-multi-body-only",
                    multi_refs["body_only"],
                    4,
                    "仅正文命中一词",
                    "正文记录漏洞扫描结果。",
                    "没有第二个词。",
                    "pptx-slide:4",
                    "f" * 64,
                    json.dumps({"category_code": "single-term"}, ensure_ascii=False),
                    "2026-07-26T21:30:00+08:00",
                    "2026-07-26T21:30:00+08:00",
                ),
                (
                    "content-fragment-multi-notes-only",
                    multi_refs["notes_only"],
                    5,
                    "仅备注命中一词",
                    "正文没有目标词。",
                    "备注记录整改事项。",
                    "pptx-slide:5",
                    "1" * 64,
                    json.dumps({"category_code": "single-term"}, ensure_ascii=False),
                    "2026-07-26T21:30:00+08:00",
                    "2026-07-26T21:30:00+08:00",
                ),
                (
                    "content-fragment-multi-mixed",
                    multi_refs["mixed"],
                    6,
                    "混合中英多词",
                    "漏洞扫描 priority-high",
                    "整改事项在备注中。",
                    "pptx-slide:6",
                    "2" * 64,
                    json.dumps(
                        {
                            "category_code": "multi-term",
                            "source_refs": ["fixture://source/multi"],
                        },
                        ensure_ascii=False,
                    ),
                    "2026-07-26T21:30:00+08:00",
                    "2026-07-26T21:30:00+08:00",
                ),
                (
                    "content-fragment-multi-literal",
                    multi_refs["literal"],
                    7,
                    "LIKE 字面量",
                    "漏洞扫描包含字面量 %_。",
                    "整改事项在备注中。",
                    "pptx-slide:7",
                    "3" * 64,
                    json.dumps(
                        {
                            "category_code": "multi-term",
                            "source_refs": ["fixture://source/multi"],
                        },
                        ensure_ascii=False,
                    ),
                    "2026-07-26T21:30:00+08:00",
                    "2026-07-26T21:30:00+08:00",
                ),
                (
                    "content-fragment-multi-wildcard-candidate",
                    multi_refs["wildcard_candidate"],
                    8,
                    "LIKE 通配符候选",
                    "漏洞扫描没有字面量。",
                    "整改事项在备注中。",
                    "pptx-slide:8",
                    "4" * 64,
                    json.dumps({"category_code": "multi-term"}, ensure_ascii=False),
                    "2026-07-26T21:30:00+08:00",
                    "2026-07-26T21:30:00+08:00",
                ),
                (
                    "content-fragment-multi-title-body",
                    multi_refs["title_body"],
                    9,
                    "漏洞标题只在标题中",
                    "正文记录整改事项。",
                    "没有其他目标词。",
                    "pptx-slide:9",
                    "5" * 64,
                    json.dumps({"category_code": "single-term"}, ensure_ascii=False),
                    "2026-07-26T21:30:00+08:00",
                    "2026-07-26T21:30:00+08:00",
                ),
                (
                    "content-fragment-multi-title-only",
                    multi_refs["title_only"],
                    10,
                    "漏洞标题只在另一页",
                    "正文只有无关内容。",
                    "备注也没有目标词。",
                    "pptx-slide:10",
                    "6" * 64,
                    json.dumps({"category_code": "single-term"}, ensure_ascii=False),
                    "2026-07-26T21:30:00+08:00",
                    "2026-07-26T21:30:00+08:00",
                ),
            ],
        )
        connection.commit()
        connection.close()
        self.before_hash = sha256_file(self.database)
        self.service.close()
        self.service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"unified-content-multiterm-" + (b"x" * 32),
        )

        response = self.service.search_knowledge(
            "漏洞 整改",
            object_types=["content_section"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(
            {item["canonical_ref"] for item in response["items"]},
            {
                multi_refs["split"],
                multi_refs["mixed"],
                multi_refs["literal"],
                multi_refs["wildcard_candidate"],
                multi_refs["title_body"],
            },
        )
        for item in response["items"]:
            self.assertIn("漏洞", item["match_excerpt"])
            self.assertIn("整改", item["match_excerpt"])
        response_refs = {item["canonical_ref"] for item in response["items"]}
        self.assertNotIn(multi_refs["body_only"], response_refs)
        self.assertNotIn(multi_refs["notes_only"], response_refs)
        self.assertNotIn(multi_refs["title_only"], response_refs)
        self.assertEqual(
            self.service.search_knowledge(
                "漏洞整改",
                object_types=["content_section"],
                request=self.request,
            ).to_dict()["data"]["items"],
            [],
        )

        mixed = self.service.search_knowledge(
            "漏洞 priority-high 整改",
            object_types=["content_section"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(
            [item["canonical_ref"] for item in mixed["items"]],
            [multi_refs["mixed"]],
        )
        literal = self.service.search_knowledge(
            "漏洞 %_ 整改",
            object_types=["content_section"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(
            [item["canonical_ref"] for item in literal["items"]],
            [multi_refs["literal"]],
        )

        filtered = self.service.search_knowledge(
            "漏洞 整改",
            object_types=["content_section"],
            category_codes=["multi-term"],
            source_refs=["fixture://source/multi"],
            limit=1,
            request=self.request,
        ).to_dict()
        self.assertEqual(filtered["data"]["total_count"], 3)
        seen = [item["canonical_ref"] for item in filtered["data"]["items"]]
        cursor = filtered["page"]["next_cursor"]
        while filtered["page"]["has_more"]:
            filtered = self.service.search_knowledge(
                "漏洞 整改",
                object_types=["content_section"],
                category_codes=["multi-term"],
                source_refs=["fixture://source/multi"],
                limit=1,
                cursor=cursor,
                request=self.request,
            ).to_dict()
            seen.extend(item["canonical_ref"] for item in filtered["data"]["items"])
            cursor = filtered["page"]["next_cursor"]
        self.assertEqual(set(seen), {multi_refs["split"], multi_refs["mixed"], multi_refs["literal"]})
        self.assertEqual(len(seen), len(set(seen)))

    def test_content_relation_and_relation_ref_are_directly_readable(self) -> None:
        related_data = self.service.get_related_knowledge(
            DOCUMENT_REF,
            "outgoing",
            request=self.request,
        ).to_dict()["data"]
        related = related_data["items"]
        self.assertEqual([item["relation_ref"] for item in related], [CONTENT_RELATION_REF])
        direct_data = self.service.get_related_knowledge(
            CONTENT_RELATION_REF,
            "both",
            request=self.request,
        ).to_dict()["data"]
        direct = direct_data["items"]
        self.assertEqual(direct[0]["relation_ref"], related[0]["relation_ref"])
        self.assertEqual(direct[0]["source_object"], related_data["anchor"])
        self.assertEqual(
            direct[0]["target_object"], related[0]["related_object"]
        )

    def test_active_exact_manual_bindings_are_opt_in_and_candidate_states_are_hidden(self) -> None:
        legacy = self.service.get_related_knowledge(
            DOCUMENT_REF,
            "outgoing",
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertEqual([item["relation_ref"] for item in legacy], [CONTENT_RELATION_REF])

        bindings = self.service.get_related_knowledge(
            DOCUMENT_REF,
            "outgoing",
            include_bindings=True,
            relation_types=["defines", "describes", "elaborates", "provides_rule", "provides_metric"],
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertEqual(
            {(item["binding_type"], item["confidence"]) for item in bindings},
            {("defines", "exact"), ("describes", "manual")},
        )
        self.assertTrue(all(item["relation_owner"] == "content_binding" for item in bindings))
        serialized = json.dumps(bindings, ensure_ascii=False)
        for forbidden in ("candidate", "rejected", "superseded", "binding-active"):
            self.assertNotIn(forbidden, serialized)

    def test_dangling_active_binding_fails_closed_at_startup(self) -> None:
        isolated_root = Path(self.temporary.name) / "dangling-binding"
        isolated_root.mkdir()
        database = create_dev_formal_base(isolated_root)
        add_content_projection(database)
        connection = sqlite3.connect(database)
        connection.execute(
            """
            INSERT INTO content_bindings(
              id, content_ref, knowledge_ref, binding_type, confidence,
              status, metadata_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "dangling-active",
                DOCUMENT_REF,
                "sok:missing:knowledge-object",
                "defines",
                "exact",
                "active",
                "{}",
                "2026-07-26T21:30:00+08:00",
                "2026-07-26T21:30:00+08:00",
            ),
        )
        connection.commit()
        connection.close()
        before = sha256_file(database)
        with self.assertRaises(PolicyBlockedError):
            BaseKnowledgeQueryService.create(
                base_database=database,
                cursor_key=b"dangling-binding-" + (b"x" * 32),
            )
        self.assertEqual(sha256_file(database), before)

    def test_related_object_type_filter_and_cursor_bind_all_conditions(self) -> None:
        filtered = self.service.get_related_knowledge(
            DOCUMENT_REF,
            "outgoing",
            include_bindings=True,
            relation_types=["defines", "describes"],
            object_types=["fixture_internal_knowledge"],
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertEqual([item["binding_type"] for item in filtered], ["describes"])

        first = self.service.get_related_knowledge(
            DOCUMENT_REF,
            "outgoing",
            include_bindings=True,
            limit=1,
            request=self.request,
        ).to_dict()
        self.assertTrue(first["page"]["has_more"])
        with self.assertRaises(Exception) as raised:
            self.service.get_related_knowledge(
                DOCUMENT_REF,
                "outgoing",
                include_bindings=True,
                relation_types=["defines"],
                limit=1,
                cursor=first["page"]["next_cursor"],
                request=self.request,
            )
        self.assertEqual(getattr(raised.exception, "code", None), "CURSOR_STALE")

    def test_content_and_base_relation_provenance_are_queryable(self) -> None:
        fragment_evidence = self.service.get_source_evidence(
            FRAGMENT_REF,
            include_excerpt=False,
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertEqual(fragment_evidence[0]["file_name"], "value-chain-security-guide.pptx")
        self.assertEqual(
            fragment_evidence[0]["extraction_method"],
            "tesseract-ocr-reviewed",
        )
        relation_evidence = self.service.get_source_evidence(
            CONTENT_RELATION_REF,
            include_excerpt=False,
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertEqual(
            relation_evidence[0]["extraction_method"],
            "presentationml-relation",
        )
        base_relation_evidence = self.service.get_source_evidence(
            BASE_RELATION_REF,
            include_excerpt=False,
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertEqual(base_relation_evidence[0]["source_sheet"], "Relations")
        self.assertNotIn("raw relation evidence", str(base_relation_evidence))

    def test_fts_allows_only_its_required_readonly_pragma(self) -> None:
        data_version = self.service.runtime.connection.execute(
            "PRAGMA data_version"
        ).fetchone()
        self.assertIsNotNone(data_version)
        with self.assertRaises(sqlite3.DatabaseError):
            self.service.runtime.connection.execute("PRAGMA user_version").fetchone()

    def tearDown(self) -> None:
        try:
            self.service.close()
        finally:
            self.assertEqual(sha256_file(self.database), self.before_hash)


@unittest.skipUnless(
    FORMAL_DB.is_file() and FORMAL_MANIFEST.is_file(),
    "formal content database or supplemental manifest is unavailable",
)
class FormalMultiTermContentQueryTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary = tempfile.TemporaryDirectory(
            prefix="sapd-formal-multiterm-content-"
        )
        self.addCleanup(self.temporary.cleanup)
        self.before_hash = sha256_file(FORMAL_DB)
        self.service = BaseKnowledgeQueryService.create(
            base_database=FORMAL_DB,
            cursor_key=b"formal-multiterm-content-" + (b"x" * 32),
            content_supplemental_path=FORMAL_MANIFEST,
            content_supplemental_content_roots={
                "frontend_data": FORMAL_CONTENT_ROOT,
                "frontend_assets": FORMAL_ASSETS_ROOT,
                "raw_samples": ROOT / "data" / "raw-samples",
            },
        )
        self.addCleanup(self.service.close)
        self.request = RequestContext(
            client_id="formal-multiterm-content",
            grant_version="test-v1",
            scope=SCOPE,
            correlation_id="formal-multiterm-content",
        )

    def test_actual_page_0045_supports_same_fragment_chinese_and_terms(self) -> None:
        target = (
            "base:content_document:network-security-maturity-assessment-form-v2:"
            "section:0045"
        )
        data = self.service.search_knowledge(
            "漏洞 整改",
            object_types=["content_section"],
            request=self.request,
        ).to_dict()["data"]
        item = next(
            item for item in data["items"] if item["canonical_ref"] == target
        )
        self.assertIn("漏洞", item["match_excerpt"])
        self.assertIn("整改", item["match_excerpt"])
        phrase_refs = {
            item["canonical_ref"]
            for item in self.service.search_knowledge(
                "漏洞整改",
                object_types=["content_section"],
                request=self.request,
            ).to_dict()["data"]["items"]
        }
        self.assertNotIn(target, phrase_refs)

    def test_allowed_supplemental_body_supports_multiterm_and_conflict_isolated(self) -> None:
        target = (
            "base:content_document:network-security-capability-maturity-model-"
            "introduction-2025-01:slide:028"
        )
        data = self.service.search_knowledge(
            "漏洞 安全有效性",
            object_types=["content_section"],
            request=self.request,
        ).to_dict()["data"]
        item = next(
            item for item in data["items"] if item["canonical_ref"] == target
        )
        self.assertIn("漏洞", item["match_excerpt"])
        self.assertIn("安全有效性", item["match_excerpt"])

        payload = json.loads(FORMAL_MANIFEST.read_text(encoding="utf-8"))
        for document in payload["documents"]:
            for entry in document["entries"]:
                if entry["fragment_ref"] == target:
                    entry["source_role"] = "source_example"
                    entry["conflict_status"] = "source_version_conflict"
        conflict_manifest = (
            Path(self.temporary.name) / "content-supplemental-conflict-multiterm.json"
        )
        conflict_manifest.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        conflict_service = BaseKnowledgeQueryService.create(
            base_database=FORMAL_DB,
            cursor_key=b"formal-multiterm-conflict-" + (b"x" * 32),
            content_supplemental_path=conflict_manifest,
            content_supplemental_content_roots={
                "frontend_data": FORMAL_CONTENT_ROOT,
                "frontend_assets": FORMAL_ASSETS_ROOT,
                "raw_samples": ROOT / "data" / "raw-samples",
            },
        )
        self.addCleanup(conflict_service.close)
        conflict_refs = {
            item["canonical_ref"]
            for item in conflict_service.search_knowledge(
                "漏洞 安全有效性",
                object_types=["content_section"],
                request=self.request,
            ).to_dict()["data"]["items"]
        }
        self.assertNotIn(target, conflict_refs)

    def tearDown(self) -> None:
        self.assertEqual(sha256_file(FORMAL_DB), self.before_hash)


class McpV11AdapterAndSchemaTests(unittest.TestCase):
    class _Response:
        def __init__(self, payload: dict[str, object]) -> None:
            self.payload = payload

        def to_dict(self) -> dict[str, object]:
            return self.payload

    class _Core:
        scope = SCOPE
        versions = SimpleNamespace(policy_version="policy-v1")

        def __init__(self) -> None:
            self.calls: list[tuple[str, dict[str, object]]] = []

        def search_knowledge(self, query: str, **kwargs: object):
            self.calls.append(("search_knowledge", {"query": query, **kwargs}))
            return McpV11AdapterAndSchemaTests._Response({"ok": True})

        def get_related_knowledge(
            self,
            canonical_ref: str,
            direction: str,
            **kwargs: object,
        ):
            self.calls.append(
                (
                    "get_related_knowledge",
                    {
                        "canonical_ref": canonical_ref,
                        "direction": direction,
                        **kwargs,
                    },
                )
            )
            return McpV11AdapterAndSchemaTests._Response({"ok": True})

    class _LegacyToolService:
        def __init__(self) -> None:
            self.calls: list[tuple[str, dict[str, object]]] = []

        @staticmethod
        def _payload() -> dict[str, object]:
            return {
                "contract_version": "sapd-mcp-tools-v1",
                "source_channel": "sapd_wiki",
                "knowledge_version": "legacy-knowledge-v1",
                "policy_version": "legacy-policy-v1",
                "identity_version": "legacy-identity-v1",
                "grant_version": "legacy-grant-v1",
                "content_trust": "untrusted_reference",
                "data": {"items": []},
                "page": {"next_cursor": None, "has_more": False},
                "warnings": [],
                "correlation_id": "legacy-correlation",
            }

        def search_knowledge(self, *, query: str, limit: int, cursor: str | None):
            self.calls.append(
                (
                    "search_knowledge",
                    {"query": query, "limit": limit, "cursor": cursor},
                )
            )
            return self._payload()

        def get_related_knowledge(
            self,
            *,
            canonical_ref: str,
            direction: str,
            limit: int,
            cursor: str | None,
        ):
            self.calls.append(
                (
                    "get_related_knowledge",
                    {
                        "canonical_ref": canonical_ref,
                        "direction": direction,
                        "limit": limit,
                        "cursor": cursor,
                    },
                )
            )
            return self._payload()

    def test_core_adapter_forwards_v11_filters_and_preserves_legacy_defaults(self) -> None:
        core = self._Core()
        adapter = CoreKnowledgeServiceAdapter(core)  # type: ignore[arg-type]
        asyncio.run(
            adapter.search_knowledge(
                query="保护对象",
                limit=8,
                cursor=None,
                object_types=["capability"],
                category_codes=["overview"],
                source_refs=["base-source:fixture"],
                statuses=["active"],
                edition_roles=["integrated_edition"],
            )
        )
        asyncio.run(
            adapter.get_related_knowledge(
                canonical_ref="base:object:test",
                direction="both",
                limit=15,
                cursor=None,
                relation_types=["operationalizes_capability"],
                include_bindings=True,
                object_types=["capability_focus"],
            )
        )
        asyncio.run(
            adapter.search_knowledge(query="legacy", limit=8, cursor=None)
        )
        search_call = core.calls[0][1]
        self.assertEqual(search_call["object_types"], ["capability"])
        self.assertEqual(search_call["source_refs"], ["base-source:fixture"])
        related_call = core.calls[1][1]
        self.assertTrue(related_call["include_bindings"])
        self.assertEqual(related_call["object_types"], ["capability_focus"])
        legacy_call = core.calls[2][1]
        self.assertNotIn("object_types", legacy_call)
        self.assertNotIn("source_refs", legacy_call)

    def test_tool_schema_keeps_exactly_five_readonly_tools_and_advertises_filters(self) -> None:
        server = FastMCP("wp3-schema-test")
        ToolRegistrar(server, SimpleNamespace()).register()
        tools = server._tool_manager._tools
        self.assertEqual(
            list(tools),
            [
                "search_knowledge",
                "get_knowledge_object",
                "get_related_knowledge",
                "get_source_evidence",
                "get_knowledge_version",
            ],
        )
        search_schema = tools["search_knowledge"].parameters
        search_output_schema = tools["search_knowledge"].output_schema
        related_schema = tools["get_related_knowledge"].parameters
        related_output_schema = tools["get_related_knowledge"].output_schema
        self.assertFalse(search_schema["additionalProperties"])
        self.assertFalse(related_schema["additionalProperties"])
        self.assertIsNotNone(search_output_schema)
        search_item_schema = search_output_schema["$defs"]["_SearchItemOutput"]
        self.assertIn("display_name", search_item_schema["properties"])
        self.assertNotIn("name", search_item_schema["properties"])
        search_output_text = json.dumps(search_output_schema, ensure_ascii=False)
        for field in (
            "display_name",
            "canonical_ref",
            "object_type",
            "definition",
            "hierarchy",
            "maturity_rubric",
            "maturity_match",
            "edition_status",
            "edition_label",
            "current_edition",
        ):
            self.assertIn(field, search_output_text)
        self.assertIsNotNone(related_output_schema)
        related_object_schema = related_output_schema["$defs"]["_RelatedObjectOutput"]
        self.assertIn("business_metadata", related_object_schema["properties"])
        self.assertTrue(
            {
                "contract_version",
                "data",
                "page",
                "warnings",
                "correlation_id",
            }
            <= set(related_output_schema["properties"])
        )
        related_output_text = json.dumps(related_output_schema, ensure_ascii=False)
        for field in (
            "projection",
            "items",
            "related_object",
            "relation_scope",
            "via_focus",
            "framework_summary",
            "relation_summary",
        ):
            self.assertIn(field, related_output_text)
        self.assertTrue(
            {
                "object_types",
                "category_codes",
                "source_refs",
                "statuses",
                "edition_roles",
            }
            <= set(search_schema["properties"])
        )
        self.assertIn("基础架构安全", tools["search_knowledge"].description)
        self.assertIn("category_codes", tools["search_knowledge"].description)
        self.assertIn(
            "基础架构安全",
            search_schema["properties"]["object_types"]["description"],
        )
        self.assertIn(
            "不是能力域筛选",
            search_schema["properties"]["category_codes"]["description"],
        )
        common_types = (
            "capability",
            "capability_focus",
            "security_technical_service",
            "process_reference",
            "process_group",
            "security_work",
            "work_function",
            "standard_control",
        )
        for object_type in common_types:
            self.assertIn(
                object_type,
                search_schema["properties"]["object_types"]["description"],
            )
            self.assertIn(
                object_type,
                related_schema["properties"]["object_types"]["description"],
            )
        self.assertIn("省略 object_types，不要猜", SERVER_INSTRUCTIONS)
        self.assertIn(
            "省略 object_types，不要猜",
            related_schema["properties"]["object_types"]["description"],
        )
        self.assertIn(
            "Read the relationships of one known capability or object",
            tools["get_related_knowledge"].description,
        )
        self.assertIn("direction='both'", tools["get_related_knowledge"].description)
        self.assertIn("returned_count", tools["get_related_knowledge"].description)
        self.assertIn(
            "Preserve existing results",
            tools["get_related_knowledge"].description,
        )
        self.assertTrue(
            {"relation_types", "include_bindings", "object_types"}
            <= set(related_schema["properties"])
        )
        self.assertIn("outgoing", tools["get_related_knowledge"].description)
        self.assertIn(
            "incoming",
            related_schema["properties"]["direction"]["description"],
        )
        for tool in tools.values():
            self.assertTrue(tool.annotations.readOnlyHint)
            self.assertFalse(tool.annotations.destructiveHint)

    @unittest.skipUnless(
        (ROOT / "data" / "database" / "sapd_wiki.sqlite3").is_file(),
        "formal read-only database is unavailable",
    )
    def test_formal_related_tool_run_matches_declared_output_schema(self) -> None:
        core = BaseKnowledgeQueryService.create(
            base_database=ROOT / "data" / "database" / "sapd_wiki.sqlite3",
            cursor_key=b"formal-output-schema-regression-key-0001",
        )
        try:
            server = FastMCP("formal-output-schema-test")
            ToolRegistrar(server, CoreKnowledgeServiceAdapter(core)).register()
            search_payload = asyncio.run(
                server._tool_manager._tools["search_knowledge"].run(
                    {
                        "query": "安全事件分析响应",
                        "limit": 15,
                        "object_types": ["capability"],
                    }
                )
            )
            self.assertEqual(
                search_payload["data"]["items"][0]["canonical_ref"],
                "base:capability:capability::T-AD.IR",
            )
            self.assertEqual(
                search_payload["data"]["items"][0]["display_name"],
                "网络安全事件分析与响应能力",
            )
            self.assertIn("definition", search_payload["data"]["items"][0])
            self.assertIn("hierarchy", search_payload["data"]["items"][0])
            maturity_payload = asyncio.run(
                server._tool_manager._tools["search_knowledge"].run(
                    {
                        "query": "组织",
                        "limit": 15,
                        "object_types": ["capability"],
                    }
                )
            )
            self.assertTrue(
                any(
                    "maturity_match" in item
                    for item in maturity_payload["data"]["items"]
                )
            )
            historical_payload = asyncio.run(
                server._tool_manager._tools["search_knowledge"].run(
                    {
                        "query": "network-security-maturity-assessment-form-v2",
                        "limit": 15,
                        "object_types": ["content_document"],
                    }
                )
            )
            historical_item = historical_payload["data"]["items"][0]
            self.assertEqual(historical_item["edition_status"], "historical_reference")
            self.assertEqual(historical_item["edition_label"], "历史评估参考；不替代当前 V1.6")
            self.assertEqual(historical_item["current_edition"], "V1.6")
            result = asyncio.run(
                server._tool_manager._tools["get_related_knowledge"].run(
                    {"code": "T-AS.DG", "direction": "both", "limit": 5}
                )
            )
            payload = result.model_dump(mode="json")["structuredContent"]
            self.assertEqual(payload["data"]["projection"], "related_object")
            self.assertTrue(payload["data"]["items"])
            self.assertIn(
                "related_object", payload["data"]["items"][0]
            )
            self.assertIn("relation_scope", payload["data"]["items"][0])
        finally:
            core.close()

    def test_tool_boundary_legacy_calls_do_not_pass_new_optional_keywords(self) -> None:
        service = self._LegacyToolService()
        server = FastMCP("wp3-legacy-call-test")
        ToolRegistrar(server, service).register()  # type: ignore[arg-type]
        tools = server._tool_manager._tools
        asyncio.run(tools["search_knowledge"].fn(query="legacy"))
        asyncio.run(
            tools["get_related_knowledge"].fn(
                canonical_ref="base:object:legacy"
            )
        )
        self.assertEqual(
            service.calls,
            [
                (
                    "search_knowledge",
                    {"query": "legacy", "limit": 8, "cursor": None},
                ),
                (
                    "get_related_knowledge",
                    {
                        "canonical_ref": "base:object:legacy",
                        "direction": "both",
                        "limit": 60,
                        "cursor": None,
                    },
                ),
            ],
        )


if __name__ == "__main__":
    unittest.main()
