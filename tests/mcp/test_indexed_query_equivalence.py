"""Equivalence and work bounds for the immutable, indexed MCP repository."""
from __future__ import annotations

from contextlib import closing
import json
from pathlib import Path
import shutil
import sqlite3
import tempfile
import unittest
from unittest.mock import patch

from sapd_wiki.local_mcp import base_query_service as query
from sapd_wiki.local_mcp.dev_fixture import create_dev_formal_base
from sapd_wiki.local_mcp.errors import CursorStaleError
from tests.mcp.test_unified_content_query import (
    CONTENT_RELATION_REF, DOCUMENT_REF, FRAGMENT_REF, add_content_projection, request_context,
)


CAP = "base:capability:test"
FOCUS_A = "base:capability_focus:a"
FOCUS_B = "base:capability_focus:b"
CONTROL = "base:standard_control:shared"
INDEXES = """
CREATE UNIQUE INDEX idx_knowledge_items_stable_ref ON knowledge_items(stable_ref);
CREATE INDEX idx_knowledge_items_type_code ON knowledge_items(type, code);
CREATE INDEX idx_knowledge_relations_pair ON knowledge_relations(source_item_id, relation_type, target_item_id);
CREATE INDEX idx_knowledge_relations_target_type ON knowledge_relations(target_item_id, relation_type);
"""


class IndexedQueryTests(unittest.TestCase):
    def setUp(self) -> None:
        root = tempfile.TemporaryDirectory(prefix="sapd-query-equivalence-")
        self.addCleanup(root.cleanup)
        plain = create_dev_formal_base(Path(root.name) / "base")
        add_content_projection(plain)
        with closing(sqlite3.connect(plain)) as connection, connection:
            entries = [
                ("d", "capability_domain", "DOMAIN-1", "领域", "base:capability_domain:d", {}),
                ("c", "capability", "T-AS.CM", "配置管理", CAP, {}),
                ("a", "capability_focus", "T-AS.CM-01", "同名", FOCUS_A, {}),
                ("b", "capability_focus", "T-AS.CM-02", "同名", FOCUS_B, {}),
                ("s", "standard_control", "STD-1", "共享", CONTROL, {
                    "related_capability_focus": "T-AS.CM-02 T-AS.CM-01 T-AS.CM-02",
                    "framework_code": "TEST", "framework_title": "测试框架",
                    "original_control_id": "AC-2",
                }),
                ("t", "standard_control", "STD-2", "另一个", "base:standard_control:single", {
                    "related_capability_focus": "T-AS.CM-01",
                    "framework_code": "TEST", "framework_title": "测试框架",
                    "original_control_id": "AC-21",
                }),
            ]
            connection.executemany(
                """INSERT INTO knowledge_items
                   (id,type,code,title,stable_ref,metadata_json,status,created_at,updated_at)
                   VALUES (?,?,?,?,?,?,'active','now','now')""",
                [(*entry[:-1], json.dumps(entry[-1])) for entry in entries],
            )
            edges = [
                ("c", "d", "belongs_to"), ("b", "c", "belongs_to"), ("a", "c", "belongs_to"),
                ("object-a", "a", "supports_focus"), ("a", "object-b", "maps_to_work"),
                ("a", "a", "self"), ("a", "b", "forward"), ("a", "b", "parallel"),
                ("b", "a", "reverse"),
            ]
            connection.executemany(
                """INSERT INTO knowledge_relations
                   (id,source_item_id,target_item_id,relation_type,stable_ref,
                    relation_label,confidence,metadata_json,created_at,updated_at)
                   VALUES (?,?,?,?,?,'标签','exact','{}','now','now')""",
                [(str(i), *edge, f"base_relation:test:{i}") for i, edge in enumerate(edges)],
            )
        indexed = plain.with_name("indexed.sqlite3")
        shutil.copyfile(plain, indexed)
        with closing(sqlite3.connect(indexed)) as connection:
            connection.executescript(INDEXES)
        self.plain, self.indexed = [self.service(db) for db in (plain, indexed)]
        self.repo = self.indexed.repository
        self.request = request_context()
        self.assertTrue(self.plain.repository.missing_relation_indexes)
        self.assertFalse(self.repo.missing_relation_indexes)

    def service(self, database):
        service = query.BaseKnowledgeQueryService.create(
            base_database=database,
            cursor_key=b"synthetic-index-test-" + b"x" * 32,
            cursor_clock=lambda: 1000,
        )
        self.addCleanup(service.close)
        return service

    def test_direction_index_matches_fallback_and_keeps_every_page_summary(self) -> None:
        for anchor in (CAP, FOCUS_A, DOCUMENT_REF, "fixture://objects/public-a", "base:missing"):
            for direction in ("incoming", "outgoing", "both"):
                with self.subTest(anchor=anchor, direction=direction):
                    params = dict(canonical_ref=anchor, direction=direction, include_bindings=True)
                    full = self.plain.repository.related(**params, after_ref="", limit=100)
                    seen = []
                    cursor = ""
                    while True:
                        page = self.repo.related(**params, after_ref=cursor, limit=2)
                        self.assertEqual(vars(full), vars(page))
                        seen.extend(page)
                        if not page:
                            break
                        self.assertGreater(page[-1]["_related_sort_key"], cursor)
                        cursor = page[-1]["_related_sort_key"]
                    self.assertEqual(seen, full)
        rows = self.repo.related(canonical_ref=FOCUS_A, direction="both", after_ref="", limit=100,
                                 relation_types=("标签",))
        self.assertCountEqual(
            [row["relation_type"] for row in rows],
            ["belongs_to", "supports_focus", "maps_to_work", "self", "forward", "parallel", "reverse"],
        )
        self.assertEqual(
            self.repo._capability_focus_expansion_relations((FOCUS_A, "base:missing", FOCUS_A)),
            self.repo._capability_focus_expansion_relations((FOCUS_A,)),
        )

    def test_control_mapping_once_per_request_preserves_order_paths_and_reverse_scope(self) -> None:
        with patch.object(query, "standard_control_mappings", wraps=query.standard_control_mappings) as mappings:
            rows = self.repo.related(canonical_ref=CAP, direction="both", after_ref="", limit=100)
            self.assertEqual(mappings.call_count, 2)
            self.assertEqual(rows.framework_summary, [
                {"framework_code": "TEST", "framework_title": "测试框架", "control_count": 2}
            ])
            shared = next(row for row in rows if row["target_ref"] == CONTROL)
            self.assertEqual(shared["mapping_paths"], [[CAP, FOCUS_A, CONTROL], [CAP, FOCUS_B, CONTROL]])
            self.assertEqual(shared["via"]["canonical_ref"], FOCUS_A)
            self.assertEqual([row["canonical_ref"] for row in rows.focus_summary], [FOCUS_A, FOCUS_B])
            direct = self.indexed.get_related_knowledge(shared["relation_ref"], request=self.request)
            self.assertEqual(mappings.call_count, 4)
            self.assertEqual(direct.data["items"][0]["mapping_paths"], shared["mapping_paths"])
            self.indexed.get_related_knowledge(CAP, request=self.request, relation_types=["belongs_to"])
            self.assertEqual(mappings.call_count, 4)
        reverse = self.repo.standard_mapping_relations(canonical_ref=CONTROL, direction="incoming")
        self.assertEqual([row["source_ref"] for row in reverse], [FOCUS_B, FOCUS_A])
        self.assertEqual({row["target_ref"] for row in reverse}, {CONTROL})

    def test_alias_multitype_and_fragment_sources_match_unfiltered_scan(self) -> None:
        for term, kinds in [
            ("DOMAIN-1", ("capability",)),
            ("安全配置管理", ("capability", "capability_focus")),
            ("AC-2", ("standard_control",)),
            ("价值链 安全", ("content_section",)),
            ("安全", ("capability", "content_section", "content_document")),
            ("ftsbodyonlytoken", ("pptx_slide",)),
        ]:
            with self.subTest(term=term):
                params = dict(query=term, object_types=kinds, after_ref="", limit=20)
                expected = self.plain.repository.search(**params)
                self.assertGreater(expected[1], 0)
                self.assertEqual(self.repo.search(**params), expected)
        self.assertEqual([i["canonical_ref"] for i in self.repo.find_by_identifier(name="同名")],
                         [FOCUS_A, FOCUS_B])
        self.assertEqual([i["canonical_ref"] for i in self.repo.find_by_identifier(code="AC-2")],
                         [CONTROL])
        with patch.object(query, "_parse_business_metadata", wraps=query._parse_business_metadata) as parse:
            self.assertEqual(self.repo.find_by_identifier(code="NO-MATCH"), [])
            count = self.indexed.runtime.connection.execute("SELECT COUNT(*) FROM knowledge_items").fetchone()[0]
            self.assertEqual(parse.call_count, count)

    def test_content_binding_and_relation_evidence_survive_missing_physical_anchor(self) -> None:
        with patch.object(self.repo, "get_object", wraps=self.repo.get_object) as read:
            self.indexed.get_knowledge_object(FRAGMENT_REF, request=self.request)
            self.assertEqual(read.call_count, 1)
            self.indexed.get_source_evidence(FRAGMENT_REF, include_excerpt=False, request=self.request)
            self.assertEqual(read.call_count, 2)
        result = self.indexed.get_related_knowledge(
            DOCUMENT_REF, direction="outgoing", include_bindings=True, request=self.request
        ).data
        bindings = [item for item in result["items"] if item["relation_owner"] == "content_binding"]
        self.assertEqual({item["confidence"] for item in bindings}, {"manual", "exact"})
        for binding in bindings:
            ref = binding["relation_ref"]
            self.assertEqual(self.repo.get_relation(ref), self.plain.repository.get_relation(ref))
            self.assertEqual(self.repo.get_relation(ref)["source_ref"], DOCUMENT_REF)
        evidence = self.indexed.get_source_evidence(
            CONTENT_RELATION_REF, include_excerpt=False, request=self.request
        ).data["items"]
        self.assertEqual(evidence[0]["content_location"], "pptx-slide:1")

    def test_versions_and_cursors_are_not_reused_across_snapshots(self) -> None:
        params = dict(canonical_ref=CAP, request=self.request, limit=1)
        first = self.indexed.get_related_knowledge(**params).to_dict()
        self.assertTrue(first["page"]["has_more"])
        self.assertNotEqual(first["knowledge_version"], self.plain.versions.knowledge_version)
        with self.assertRaises(CursorStaleError):
            self.plain.get_related_knowledge(**params, cursor=first["page"]["next_cursor"])
