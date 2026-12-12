from __future__ import annotations

import hashlib
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

from sapd_wiki.local_mcp.base_query_service import (
    SCOPE,
    BaseKnowledgeQueryService,
)
from sapd_wiki.local_mcp.dev_fixture import create_dev_formal_base
from sapd_wiki.local_mcp.errors import (
    CursorStaleError,
    InvalidInputError,
    PolicyBlockedError,
    RuntimeBoundaryError,
)
from sapd_wiki.local_mcp.models import RequestContext
from sapd_wiki.local_mcp.readonly_runtime import FormalBaseRuntimeContext


ROOT = Path(__file__).resolve().parents[2]
CONTRACT_ROOT = (
    ROOT
    / "docs"
    / "01-architecture"
    / "contracts"
    / "mcp"
    / "base-knowledge"
    / "v1"
)


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def request_context() -> RequestContext:
    return RequestContext(
        client_id="base-client-a",
        grant_version="base-grant-a",
        scope=SCOPE,
        correlation_id="base-correlation-a",
    )


class BaseKnowledgeQueryServiceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary = tempfile.TemporaryDirectory(prefix="sapd-base-mcp-")
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.database = create_dev_formal_base(self.root)
        self.before_hash = sha256_file(self.database)
        self.service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"base-cursor-key-" + (b"x" * 32),
        )
        self.addCleanup(self.service.close)
        self.request = request_context()

    def test_contract_schema_and_business_rule_are_machine_valid(self) -> None:
        schema = json.loads(
            (CONTRACT_ROOT / "base-knowledge-access.schema.json").read_text(
                encoding="utf-8"
            )
        )
        contract = json.loads(
            (CONTRACT_ROOT / "base-knowledge-access.contract.json").read_text(
                encoding="utf-8"
            )
        )
        self.assertEqual(
            schema["properties"]["scope"]["const"],
            contract["scope"],
        )
        self.assertEqual(
            schema["properties"]["business_rule"]["const"],
            contract["business_rule"],
        )
        self.assertEqual(contract["scope"], SCOPE)
        self.assertEqual(
            contract["business_rule"],
            "all_base_knowledge_business_content_is_ai_readable",
        )
        self.assertEqual(
            contract["content_object_contract"]["tables"],
            [
                "content_documents",
                "content_fragments",
                "content_fragments_fts",
            ],
        )
        self.assertTrue(contract["relation_contract"]["direct_relation_ref"])
        self.assertTrue(
            contract["source_evidence_contract"]["supports_relation_ref"]
        )
        self.assertEqual(
            contract["relation_contract"]["binding_row_eligibility"],
            "status_active_and_confidence_exact_or_manual",
        )
        self.assertEqual(
            contract["tool_contract"]["query_contract_version"],
            "1.2.0",
        )
        self.assertTrue(
            contract["tool_contract"]["cursor_binds_all_filters"]
        )
        self.assertFalse(
            contract["tool_contract"]["legacy_defaults"][
                "include_bindings_omitted"
            ]
        )

    def test_search_includes_active_deprecated_and_internal_base_knowledge(self) -> None:
        response = self.service.search_knowledge(
            "common",
            request=self.request,
        ).to_dict()
        items = response["data"]["items"]
        self.assertEqual(len(items), 3)
        self.assertEqual(
            {item["status"] for item in items},
            {"active", "deprecated"},
        )
        self.assertIn(
            "fixture_internal_knowledge",
            {item["object_type"] for item in items},
        )
        self.assertFalse(
            any("metadata_json" in item or "source_file_id" in item for item in items)
        )

    def test_search_filters_are_optional_composable_and_counted(self) -> None:
        by_type = self.service.search_knowledge(
            "common",
            object_types=["fixture_internal_knowledge"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(by_type["total_count"], 1)
        self.assertEqual(
            [item["canonical_ref"] for item in by_type["items"]],
            ["fixture://objects/public-c"],
        )
        deprecated = self.service.search_knowledge(
            "common",
            category_codes=["standard"],
            statuses=["deprecated"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(deprecated["total_count"], 1)
        self.assertEqual(deprecated["items"][0]["canonical_ref"], "fixture://objects/public-b")
        with self.assertRaises(InvalidInputError):
            self.service.search_knowledge(
                "common",
                object_types=["not-a-declared-or-present-type"],
                request=self.request,
            )
        with self.assertRaises(InvalidInputError):
            self.service.search_knowledge(
                "common",
                source_refs=["/Users/example/private.xlsx"],
                request=self.request,
            )

    def test_search_name_match_precedes_description_prefix_match(self) -> None:
        self.service.close()
        connection = sqlite3.connect(self.database)
        connection.executemany(
            """
            INSERT INTO knowledge_items(
                id, type, code, title, description, category, status,
                parent_id, source_file_id, source_hash, metadata_json,
                created_at, updated_at, stable_key, stable_ref, public_id
            ) VALUES(?, 'fixture_priority', NULL, ?, ?, 'fixture', 'active',
                      NULL, 'source-a', NULL, '{}', '2026-07-24T00:00:00Z',
                      '2026-07-24T00:00:00Z', ?, ?, ?)
            """,
            [
                (
                    "priority-body",
                    "其他名称",
                    "common body prefix",
                    "fixture-priority-body",
                    "base:fixture_priority:00-body",
                    "priority-body",
                ),
                (
                    "priority-name",
                    "名称中的 common",
                    "common description prefix",
                    "fixture-priority-name",
                    "base:fixture_priority:99-name",
                    "priority-name",
                ),
            ],
        )
        connection.commit()
        connection.close()
        self.before_hash = sha256_file(self.database)
        self.service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"base-cursor-key-" + (b"x" * 32),
        )
        items = self.service.search_knowledge(
            "common",
            object_types=["fixture_priority"],
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertEqual(
            [item["canonical_ref"] for item in items],
            ["base:fixture_priority:99-name", "base:fixture_priority:00-body"],
        )

    def test_search_source_and_edition_filters_use_business_metadata_only(self) -> None:
        self.service.close()
        connection = sqlite3.connect(self.database)
        connection.execute(
            """
            UPDATE knowledge_items
            SET metadata_json=?
            WHERE id='object-a'
            """,
            (
                json.dumps(
                    {
                        "control_objective": "Protect synthetic identities.",
                        "source_refs": ["fixture://source/overall"],
                        "edition_role": "integrated_edition",
                        "file_path": "/private/synthetic/hidden.xlsx",
                    }
                ),
            ),
        )
        connection.commit()
        connection.close()
        self.before_hash = sha256_file(self.database)
        self.service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"base-cursor-key-" + (b"x" * 32),
        )
        filtered = self.service.search_knowledge(
            "common",
            source_refs=["fixture://source/overall"],
            edition_roles=["integrated_edition"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(filtered["total_count"], 1)
        self.assertEqual(filtered["items"][0]["canonical_ref"], "fixture://objects/public-a")
        self.assertNotIn("file_path", json.dumps(filtered))

    def test_filter_conditions_are_bound_into_search_cursor(self) -> None:
        first = self.service.search_knowledge(
            "common",
            object_types=["fixture_standard_control"],
            limit=1,
            request=self.request,
        ).to_dict()
        self.assertTrue(first["page"]["has_more"])
        cursor = first["page"]["next_cursor"]
        second = self.service.search_knowledge(
            "common",
            object_types=["fixture_standard_control"],
            limit=1,
            cursor=cursor,
            request=self.request,
        ).to_dict()
        self.assertTrue(second["data"]["items"])
        self.assertNotEqual(
            first["data"]["items"][0]["canonical_ref"],
            second["data"]["items"][0]["canonical_ref"],
        )
        with self.assertRaises(CursorStaleError):
            self.service.search_knowledge(
                "common",
                object_types=["fixture_standard_control"],
                statuses=["active"],
                limit=1,
                cursor=cursor,
                request=self.request,
            )

    def test_get_object_returns_full_business_content_and_sanitizes_technical_fields(
        self,
    ) -> None:
        data = self.service.get_knowledge_object(
            "fixture://objects/public-a",
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(
            data["description"],
            "Synthetic complete standard content Alpha.",
        )
        self.assertEqual(
            data["business_metadata"]["control_objective"],
            "Protect synthetic identities.",
        )
        serialized = json.dumps(data, ensure_ascii=False)
        for forbidden in (
            "metadata_json",
            "file_path",
            "/private/",
            "never expose",
            "source_file_id",
            "created_at",
        ):
            self.assertNotIn(forbidden, serialized)

    def test_object_lookup_accepts_code_and_fuzzy_name_without_picking_ambiguity(self) -> None:
        by_code = self.service.get_knowledge_object(
            code="STD-A",
            request=self.request,
        ).to_dict()["data"]
        by_name = self.service.get_knowledge_object(
            name="common Alpha",
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(by_code["canonical_ref"], by_name["canonical_ref"])
        with self.assertRaises(PolicyBlockedError) as context:
            self.service.get_knowledge_object(
                name="Synthetic common",
                request=self.request,
            )
        self.assertEqual(context.exception.code, "AMBIGUOUS_REFERENCE")

    def test_abbreviated_name_returns_all_equal_candidates(self) -> None:
        self.service.close()
        connection = sqlite3.connect(self.database)
        connection.executemany(
            """
            INSERT INTO knowledge_items(
                id, type, code, title, description, category, status,
                parent_id, source_file_id, source_hash, metadata_json,
                created_at, updated_at, stable_key, stable_ref, public_id
            ) VALUES(?, 'fixture_approximation', ?, ?, ?, 'fixture', 'active',
                      NULL, 'source-a', NULL, '{}', '2026-07-24T00:00:00Z',
                      '2026-07-24T00:00:00Z', ?, ?, ?)
            """,
            [
                (
                    "approximation-a",
                    "APPROX-A",
                    "开发安全管控能力",
                    "synthetic approximation A",
                    "fixture-approximation-a",
                    "base:fixture_approximation:approximation-a",
                    "approximation-a",
                ),
                (
                    "approximation-b",
                    "APPROX-B",
                    "开发安全治理能力",
                    "synthetic approximation B",
                    "fixture-approximation-b",
                    "base:fixture_approximation:approximation-b",
                    "approximation-b",
                ),
                (
                    "approximation-negative",
                    "APPROX-N",
                    "开发安全威胁建模能力",
                    "synthetic approximation negative",
                    "fixture-approximation-negative",
                    "base:fixture_approximation:approximation-negative",
                    "approximation-negative",
                ),
            ],
        )
        connection.commit()
        connection.close()
        self.before_hash = sha256_file(self.database)
        self.service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"base-cursor-key-" + (b"x" * 32),
        )

        candidates = self.service.repository.find_by_identifier(
            name="开发安全能力"
        )
        self.assertEqual(
            {candidate["canonical_ref"] for candidate in candidates},
            {
                "base:fixture_approximation:approximation-a",
                "base:fixture_approximation:approximation-b",
            },
        )
        with self.assertRaises(PolicyBlockedError) as context:
            self.service.get_knowledge_object(
                name="开发安全能力",
                request=self.request,
            )
        self.assertEqual(context.exception.code, "AMBIGUOUS_REFERENCE")

    def test_capability_identity_alias_is_scoped_to_one_formal_code(self) -> None:
        self.service.close()
        connection = sqlite3.connect(self.database)
        connection.execute(
            """
            INSERT INTO knowledge_items(
                id, type, code, title, description, category, status,
                parent_id, source_file_id, source_hash, metadata_json,
                created_at, updated_at, stable_key, stable_ref, public_id
            ) VALUES(?, 'capability', ?, ?, ?, 'capability', 'active',
                      NULL, 'source-a', NULL, '{}', '2026-07-24T00:00:00Z',
                      '2026-07-24T00:00:00Z', ?, ?, ?)
            """,
            (
                "capability-t-as-ds",
                "T-AS.DS",
                "开发安全管控能力",
                "Synthetic formal capability used for the controlled identity alias.",
                "fixture-capability-t-as-ds",
                "base:capability:capability::T-AS.DS",
                "capability-t-as-ds",
            ),
        )
        connection.commit()
        connection.close()
        self.before_hash = sha256_file(self.database)
        self.service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"base-cursor-key-" + (b"x" * 32),
        )

        for query in ("安全开发管控", "安全开发管控能力"):
            with self.subTest(query=query):
                data = self.service.search_knowledge(
                    query,
                    object_types=["capability"],
                    request=self.request,
                ).to_dict()["data"]
                self.assertEqual(data["total_count"], 1)
                self.assertEqual(data["items"][0]["code"], "T-AS.DS")

        by_code = self.service.get_knowledge_object(
            code="T-AS.DS",
            request=self.request,
        ).to_dict()["data"]
        by_name = self.service.get_knowledge_object(
            name="开发安全管控能力",
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(by_code["canonical_ref"], by_name["canonical_ref"])
        unrelated = self.service.search_knowledge(
            "安全开发威胁建模能力",
            object_types=["capability"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(unrelated["total_count"], 0)

    def test_capability_configuration_identity_alias_preserves_scope_and_filters(
        self,
    ) -> None:
        self.service.close()
        connection = sqlite3.connect(self.database)
        connection.execute(
            """
            INSERT INTO knowledge_items(
                id, type, code, title, description, category, status,
                parent_id, source_file_id, source_hash, metadata_json,
                created_at, updated_at, stable_key, stable_ref, public_id
            ) VALUES(?, 'capability', ?, ?, ?, 'capability', 'active',
                      NULL, 'source-a', NULL, '{}', '2026-07-24T00:00:00Z',
                      '2026-07-24T00:00:00Z', ?, ?, ?)
            """,
            (
                "capability-t-as-cm",
                "T-AS.CM",
                "安全配置与加固措施管理能力",
                "组织建立、实施和持续维护安全配置基线，并开展配置核查与系统加固。",
                "fixture-capability-t-as-cm",
                "base:capability:capability::T-AS.CM",
                "capability-t-as-cm",
            ),
        )
        connection.commit()
        connection.close()
        self.before_hash = sha256_file(self.database)
        self.service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"base-cursor-key-" + (b"x" * 32),
        )

        for query in ("安全配置管理", "安全配置管理能力"):
            with self.subTest(query=query):
                data = self.service.search_knowledge(
                    query,
                    object_types=["capability"],
                    request=self.request,
                ).to_dict()["data"]
                self.assertEqual(data["total_count"], 1)
                self.assertEqual(data["items"][0]["code"], "T-AS.CM")
                self.assertEqual(
                    data["items"][0]["display_name"],
                    "安全配置与加固措施管理能力",
                )

        exact = self.service.search_knowledge(
            "安全配置与加固措施管理能力",
            object_types=["capability"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(exact["total_count"], 1)
        self.assertEqual(exact["items"][0]["code"], "T-AS.CM")
        by_code = self.service.get_knowledge_object(
            code="T-AS.CM",
            request=self.request,
        ).to_dict()["data"]
        by_name = self.service.get_knowledge_object(
            name="安全配置与加固措施管理能力",
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(by_code["canonical_ref"], by_name["canonical_ref"])
        self.assertEqual(by_code["display_name"], "安全配置与加固措施管理能力")

        for object_type in ("content_section", "capability_focus"):
            with self.subTest(object_type=object_type):
                data = self.service.search_knowledge(
                    "安全配置管理",
                    object_types=[object_type],
                    request=self.request,
                ).to_dict()["data"]
                self.assertEqual(data["total_count"], 0)

        category_filtered = self.service.search_knowledge(
            "安全配置管理",
            object_types=["capability"],
            category_codes=["standard"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(category_filtered["total_count"], 0)
        status_filtered = self.service.search_knowledge(
            "安全配置管理",
            object_types=["capability"],
            statuses=["deprecated"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(status_filtered["total_count"], 0)

        unrelated = self.service.search_knowledge(
            "安全配置管理能力漏洞扫描平台",
            object_types=["capability"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(unrelated["total_count"], 0)

    def test_relations_and_source_evidence_are_read_only_safe_projections(self) -> None:
        relations = self.service.get_related_knowledge(
            "fixture://objects/public-a",
            "both",
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertEqual(len(relations), 2)
        self.assertEqual(
            {item["related_object"]["canonical_ref"] for item in relations},
            {
                "fixture://objects/public-b",
                "fixture://objects/public-c",
            },
        )
        self.assertTrue(all(item["related_object"]["name"] for item in relations))
        self.assertTrue(
            all(item["related_object"]["definition"] for item in relations)
        )
        self.assertTrue(all(item["direction"] for item in relations))
        by_label = self.service.get_related_knowledge(
            "fixture://objects/public-a",
            "both",
            relation_types=["A relates to B"],
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertEqual(
            [item["related_object"]["canonical_ref"] for item in by_label],
            ["fixture://objects/public-b"],
        )
        evidence = self.service.get_source_evidence(
            "fixture://objects/public-a",
            include_excerpt=False,
            request=self.request,
        ).to_dict()["data"]["items"][0]
        self.assertFalse(evidence["excerpt_included"])
        serialized = json.dumps(evidence, ensure_ascii=False)
        self.assertIn("Synthetic Standard.xlsx", serialized)
        self.assertNotIn("Synthetic raw value", serialized)
        self.assertNotIn("/private/", serialized)
        with self.assertRaises(InvalidInputError):
            self.service.get_source_evidence(
                "fixture://objects/public-a",
                include_excerpt=True,
                request=self.request,
            )

    def test_formal_relation_namespace_is_accepted_for_direct_reads(self) -> None:
        self.service.close()
        connection = sqlite3.connect(self.database)
        connection.execute(
            """
            UPDATE knowledge_relations
            SET stable_ref='base_relation:fixture:a-to-b'
            WHERE id='relation-a-b'
            """
        )
        connection.commit()
        connection.close()
        self.before_hash = sha256_file(self.database)
        self.service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"base-cursor-key-" + (b"x" * 32),
        )
        direct = self.service.get_related_knowledge(
            "base_relation:fixture:a-to-b",
            "both",
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertEqual(
            [item["relation_ref"] for item in direct],
            ["base_relation:fixture:a-to-b"],
        )

    def test_evidence_cursor_follows_lexical_evidence_reference_order(self) -> None:
        self.service.close()
        connection = sqlite3.connect(self.database)
        connection.executemany(
            """
            INSERT INTO source_references(
                id, target_type, target_id, source_file_id, source_sheet,
                source_row, source_column, source_cell, raw_value, source_hash,
                created_at
            ) VALUES(?, 'item', 'object-b', 'source-a', 'Controls', ?,
                      'Description', ?, 'fixture raw', ?, '2026-07-24T00:00:00Z')
            """,
            [
                ("2", 2, "C2", "sha256:" + ("2" * 64)),
                ("10", 10, "C10", "sha256:" + ("1" * 64)),
            ],
        )
        connection.commit()
        connection.close()
        self.before_hash = sha256_file(self.database)
        self.service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"base-cursor-key-" + (b"x" * 32),
        )
        first = self.service.get_source_evidence(
            "fixture://objects/public-b",
            include_excerpt=False,
            limit=1,
            request=self.request,
        ).to_dict()
        self.assertEqual(first["data"]["items"][0]["evidence_ref"], "base:evidence:10")
        second = self.service.get_source_evidence(
            "fixture://objects/public-b",
            include_excerpt=False,
            limit=1,
            cursor=first["page"]["next_cursor"],
            request=self.request,
        ).to_dict()
        self.assertEqual(second["data"]["items"][0]["evidence_ref"], "base:evidence:2")

    def test_search_uses_formal_domain_relations_for_l2_context(self) -> None:
        self.service.close()
        connection = sqlite3.connect(self.database)
        items = [
            ("domain-as", "capability_domain", "T-AS", "基础架构安全"),
            ("domain-as-process", "process_domain", "T-AS", "基础架构安全"),
            ("cap-as-ad", "capability", "T-AS.AD", "网络安全体系架构管控能力"),
            ("cap-as-am", "capability", "T-AS.AM", "架构管理"),
            ("domain-pd", "capability_domain", "T-PD", "数据保护"),
            ("cap-pd-ac", "capability", "T-PD.AC", "访问控制"),
            (
                "focus-as-ad-01",
                "capability_focus",
                "T-AS.AD-01",
                "遵循安全设计原则对网络安全架构进行设计和管控",
            ),
            (
                "focus-as-ad-02",
                "capability_focus",
                "T-AS.AD-02",
                "实施网络安全架构的冗余设计",
            ),
            (
                "focus-as-ad-03",
                "capability_focus",
                "T-AS.AD-03",
                "确保系统、应用的可靠性与可恢复性",
            ),
        ]
        connection.executemany(
            """
            INSERT INTO knowledge_items(
                id, type, code, title, description, category, status,
                parent_id, source_file_id, source_hash, metadata_json,
                created_at, updated_at, stable_key, stable_ref, public_id
            ) VALUES(?, ?, ?, ?, ?, 'fixture', 'active', NULL, 'source-a',
                      NULL, '{}', '2026-07-24T00:00:00Z', '2026-07-24T00:00:00Z',
                      ?, ?, ?)
            """,
            [
                (
                    *row,
                    (
                        f"{row[3]} definition; 纵深防御"
                        if row[0] == "cap-as-ad"
                        else f"{row[3]} definition"
                    ),
                    f"fixture-{row[0]}",
                    f"base:{row[1]}:{row[0]}",
                    row[0],
                )
                for row in items
            ],
        )
        relations = [
            ("rel-as-ad", "cap-as-ad", "domain-as", "T-AS.AD"),
            ("rel-as-am", "cap-as-am", "domain-as", "T-AS.AM"),
            ("rel-pd-ac", "cap-pd-ac", "domain-pd", "T-PD.AC"),
            ("rel-as-ad-01", "focus-as-ad-01", "cap-as-ad", "T-AS.AD-01"),
            ("rel-as-ad-02", "focus-as-ad-02", "cap-as-ad", "T-AS.AD-02"),
            ("rel-as-ad-03", "focus-as-ad-03", "cap-as-ad", "T-AS.AD-03"),
        ]
        connection.executemany(
            """
            INSERT INTO knowledge_relations(
                id, source_item_id, target_item_id, relation_type, relation_label,
                confidence, source_file_id, import_job_id, metadata_json,
                created_at, updated_at, stable_key, stable_ref, public_id
            ) VALUES(?, ?, ?, 'belongs_to', ?, 'exact', 'source-a', NULL, '{}',
                      '2026-07-24T00:00:00Z', '2026-07-24T00:00:00Z', ?, ?, ?)
            """,
            [
                (*row, f"fixture-{row[0]}", f"base_relation:{row[0]}", row[0])
                for row in relations
            ],
        )
        connection.commit()
        connection.close()
        self.before_hash = sha256_file(self.database)
        self.service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"base-cursor-key-" + (b"x" * 32),
        )
        as_items = self.service.search_knowledge(
            "基础架构安全",
            object_types=["capability"],
            limit=15,
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertEqual({item["code"] for item in as_items}, {"T-AS.AD", "T-AS.AM"})
        self.assertTrue(all(item["hierarchy"]["domain"]["code"] == "T-AS" for item in as_items))
        pd_items = self.service.search_knowledge(
            "数据保护",
            object_types=["capability"],
            limit=15,
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertEqual([item["code"] for item in pd_items], ["T-PD.AC"])
        focus_items = self.service.search_knowledge(
            "网络安全体系架构管控能力",
            object_types=["capability_focus"],
            limit=15,
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertEqual(
            [item["code"] for item in focus_items],
            ["T-AS.AD-01", "T-AS.AD-02", "T-AS.AD-03"],
        )
        self.assertTrue(
            all(item["hierarchy"]["parent"]["code"] == "T-AS.AD" for item in focus_items)
        )
        synonym_items = self.service.search_knowledge(
            "纵深防御",
            object_types=["capability_focus"],
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertEqual(synonym_items, [])
        self.assertEqual(
            self.service.search_knowledge(
                "基础架构安全",
                object_types=["capability_focus"],
                request=self.request,
            ).to_dict()["data"]["items"],
            [],
        )

    def test_runtime_is_immutable_and_rejects_non_business_table_reads(self) -> None:
        runtime_root = self.root / "runtime-boundary"
        runtime_root.mkdir()
        runtime_database = create_dev_formal_base(runtime_root)
        connection = sqlite3.connect(runtime_database)
        connection.execute("CREATE TABLE app_settings(key TEXT PRIMARY KEY, value TEXT)")
        connection.execute("INSERT INTO app_settings VALUES('secret-setting', 'hidden')")
        connection.commit()
        connection.close()
        before = sha256_file(runtime_database)
        runtime = FormalBaseRuntimeContext(base_database=runtime_database).open()
        self.addCleanup(runtime.close)
        with self.assertRaises(sqlite3.DatabaseError):
            runtime.connection.execute("SELECT * FROM app_settings").fetchall()
        with self.assertRaises(sqlite3.DatabaseError):
            runtime.connection.execute(
                "UPDATE knowledge_items SET title = title"
            )
        runtime.close()
        self.assertEqual(sha256_file(runtime_database), before)

    def test_user_store_schema_is_rejected_before_query(self) -> None:
        user_database = self.root / "account.sqlite3"
        connection = sqlite3.connect(user_database)
        connection.executescript(
            """
            CREATE TABLE knowledge_items(id TEXT);
            CREATE TABLE knowledge_relations(id TEXT);
            CREATE TABLE source_files(id TEXT);
            CREATE TABLE source_references(id TEXT);
            CREATE TABLE user_notes(id TEXT);
            """
        )
        connection.close()
        with self.assertRaisesRegex(RuntimeBoundaryError, "user-store"):
            FormalBaseRuntimeContext(base_database=user_database).open()

    def tearDown(self) -> None:
        try:
            self.service.close()
        finally:
            self.assertEqual(sha256_file(self.database), self.before_hash)


if __name__ == "__main__":
    unittest.main()
