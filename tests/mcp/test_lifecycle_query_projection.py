from __future__ import annotations

import json
import sqlite3
import tempfile
import unittest
from dataclasses import replace
from pathlib import Path

from sapd_wiki.local_mcp.base_query_service import SCOPE, BaseKnowledgeQueryService
from sapd_wiki.local_mcp.dev_fixture import create_dev_formal_base
from sapd_wiki.local_mcp.errors import CursorStaleError, PolicyBlockedError
from sapd_wiki.local_mcp.models import RequestContext


class LifecycleQueryProjectionTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary = tempfile.TemporaryDirectory(prefix="sapd-lifecycle-mcp-")
        self.addCleanup(self.temporary.cleanup)
        root = Path(self.temporary.name)
        self.database = create_dev_formal_base(root)
        self._seed_lifecycle_rows()
        self.service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"lifecycle-cursor-key-" + (b"x" * 32),
        )
        self.addCleanup(self.service.close)
        self.request = RequestContext(
            client_id="lifecycle-client",
            grant_version="lifecycle-grant",
            scope=SCOPE,
            correlation_id="lifecycle-correlation",
        )

    def _seed_lifecycle_rows(self) -> None:
        connection = sqlite3.connect(self.database)
        try:
            rows = [
                (
                    "scope-ap",
                    "scope_type",
                    "LC-AP",
                    "应用开发生命周期",
                    "应用开发生命周期 scope",
                    "过程",
                    {"category": "过程", "scenario": "过程"},
                    "base:scope_type:scope_type::LC-AP",
                ),
                (
                    "scope-dt",
                    "scope_type",
                    "LC-DT",
                    "数据生命周期",
                    "数据生命周期 scope",
                    "过程",
                    {"category": "过程", "scenario": "过程"},
                    "base:scope_type:scope_type::LC-DT",
                ),
                (
                    "stage-ap01",
                    "lifecycle_process",
                    "AP-01",
                    "需求分析",
                    "完整阶段定义",
                    "过程",
                    {
                        "lifecycle_type": "application_security_development",
                        "order": 1,
                        "goal": "goal",
                        "original_business_fields": {"阶段目标": "goal"},
                    },
                    "base:lifecycle_process:lifecycle_process:z-ap01",
                ),
                (
                    "stage-ap02",
                    "lifecycle_process",
                    "AP-02",
                    "架构设计",
                    "架构阶段定义",
                    "过程",
                    {
                        "lifecycle_type": "application_security_development",
                        "order": 2,
                    },
                    "base:lifecycle_process:lifecycle_process:a-ap02",
                ),
                (
                    "stage-dt01",
                    "lifecycle_process",
                    "DT-01",
                    "收集/采集",
                    "数据收集阶段定义",
                    "过程",
                    {"lifecycle_type": "data", "order": 1},
                    "base:lifecycle_process:lifecycle_process:fixture-dt01",
                ),
                (
                    "measure-dt01",
                    "security_technical_measure",
                    None,
                    "数据收集措施",
                    "措施定义",
                    "安全技术措施",
                    {},
                    "base:security_technical_measure:security_technical_measure:fixture-dt01",
                ),
            ]
            connection.executemany(
                """
                INSERT INTO knowledge_items(
                    id, type, code, title, description, category, status,
                    parent_id, source_file_id, source_hash, metadata_json,
                    created_at, updated_at, stable_key, stable_ref, public_id
                ) VALUES(?, ?, ?, ?, ?, ?, 'active', NULL, 'source-a', NULL, ?,
                          '2026-09-30T00:00:00Z', '2026-09-30T00:00:00Z', ?, ?, ?)
                """,
                [
                    (
                        item_id,
                        object_type,
                        code,
                        title,
                        description,
                        category,
                        json.dumps(metadata, ensure_ascii=False),
                        stable_ref,
                        stable_ref,
                        item_id,
                    )
                    for (
                        item_id,
                        object_type,
                        code,
                        title,
                        description,
                        category,
                        metadata,
                        stable_ref,
                    ) in rows
                ],
            )
            connection.execute(
                """
                INSERT INTO knowledge_relations(
                    id, source_item_id, target_item_id, relation_type,
                    relation_label, confidence, source_file_id, import_job_id,
                    metadata_json, created_at, updated_at, stable_key,
                    stable_ref, public_id
                )
                SELECT 'relation-dt01', source.id, target.id, 'maps_to_lifecycle',
                       '映射到生命周期', 'exact', 'source-a', NULL, ?,
                       '2026-09-30T00:00:00Z', '2026-09-30T00:00:00Z',
                       'relation-dt01', 'base_relation:maps_to_lifecycle:fixture-dt01',
                       'relation-dt01'
                FROM knowledge_items AS source
                JOIN knowledge_items AS target
                WHERE source.id='measure-dt01' AND target.id='stage-dt01'
                """,
                (
                    json.dumps(
                        {
                            "lifecycle_type": "data",
                            "strategy_category": "收集",
                            "policy_sequence": "1",
                            "relation_key": "do-not-project",
                        },
                        ensure_ascii=False,
                    ),
                ),
            )
            connection.commit()
        finally:
            connection.close()

    def test_scope_search_and_related_projection_are_ordered_and_reversible(self) -> None:
        search = self.service.search_knowledge(
            "LC-AP",
            object_types=["lifecycle_process"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(
            [item["code"] for item in search["items"]],
            ["AP-01", "AP-02"],
        )
        self.assertEqual(
            search["items"][0]["hierarchy"]["lifecycle"]["code"],
            "LC-AP",
        )
        by_name = self.service.search_knowledge(
            "应用开发生命周期",
            object_types=["lifecycle_process"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(
            [item["code"] for item in by_name["items"]],
            ["AP-01", "AP-02"],
        )
        data_scope = self.service.get_related_knowledge(
            code="LC-DT", direction="outgoing", request=self.request
        ).to_dict()["data"]
        self.assertEqual(data_scope["total_count"], 1)
        self.assertEqual(
            data_scope["items"][0]["related_object"]["code"], "DT-01"
        )

        first = self.service.get_related_knowledge(
            code="LC-AP",
            direction="outgoing",
            limit=1,
            request=self.request,
        ).to_dict()
        self.assertEqual(first["data"]["total_count"], 2)
        self.assertEqual(first["data"]["items"][0]["related_object"]["code"], "AP-01")
        self.assertTrue(first["page"]["has_more"])
        second = self.service.get_related_knowledge(
            code="LC-AP",
            direction="outgoing",
            limit=1,
            cursor=first["page"]["next_cursor"],
            request=self.request,
        ).to_dict()
        self.assertEqual(second["data"]["items"][0]["related_object"]["code"], "AP-02")

        reverse = self.service.get_related_knowledge(
            code="AP-01",
            direction="both",
            object_types=["scope_type"],
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertEqual(len(reverse), 1)
        self.assertEqual(reverse[0]["related_object"]["code"], "LC-AP")
        self.assertEqual(reverse[0]["direction"], "target_to_source")
        self.assertEqual(reverse[0]["confidence"], "derived")

        detail = self.service.get_knowledge_object(
            code="AP-01", request=self.request
        ).to_dict()["data"]
        self.assertEqual(
            detail["business_metadata"]["original_business_fields"]["阶段目标"],
            "goal",
        )

        parameters = {
            "query": "lc-ap",
            "limit": 1,
            "object_types": ("lifecycle_process",),
            "category_codes": (),
            "source_refs": (),
            "statuses": (),
            "edition_roles": (),
        }
        old_context = replace(
            self.service._cursor_context(
                tool="search_knowledge",
                parameters=parameters,
                request=self.request,
            ),
            sort_version="base-query-usability-v4",
        )
        old_cursor = self.service.cursor.encode(
            old_context,
            last_sort_key=self.service._cursor_sort_key("3:00:a"),
        )
        with self.assertRaises(CursorStaleError):
            self.service.search_knowledge(
                "LC-AP",
                object_types=["lifecycle_process"],
                limit=1,
                cursor=old_cursor,
                request=self.request,
            )

    def test_lifecycle_relation_context_is_whitelisted_and_readable_by_ref(self) -> None:
        page = self.service.get_related_knowledge(
            code="DT-01",
            direction="both",
            relation_types=["maps_to_lifecycle"],
            request=self.request,
        ).to_dict()
        item = page["data"]["items"][0]
        self.assertEqual(
            item["business_metadata"],
            {
                "lifecycle_type": "data",
                "strategy_category": "收集",
                "policy_sequence": "1",
            },
        )
        relation_page = self.service.get_related_knowledge(
            canonical_ref=item["relation_ref"],
            direction="both",
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(relation_page["projection"], "direct_endpoints")
        self.assertEqual(
            relation_page["items"][0]["business_metadata"],
            item["business_metadata"],
        )

    def test_duplicate_scope_code_is_not_silently_selected(self) -> None:
        self.service.close()
        connection = sqlite3.connect(self.database)
        try:
            connection.execute(
                """
                INSERT INTO knowledge_items(
                    id, type, code, title, description, category, status,
                    parent_id, source_file_id, source_hash, metadata_json,
                    created_at, updated_at, stable_key, stable_ref, public_id
                ) VALUES(
                    'scope-ap-duplicate', 'scope_type', 'LC-AP',
                    '重复应用开发生命周期', 'duplicate', '过程', 'active',
                    NULL, 'source-a', NULL, '{}',
                    '2026-09-30T00:00:00Z', '2026-09-30T00:00:00Z',
                    'scope-ap-duplicate', 'base:scope_type:duplicate-lc-ap',
                    'scope-ap-duplicate'
                )
                """
            )
            connection.commit()
        finally:
            connection.close()
        self.service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"lifecycle-cursor-key-" + (b"x" * 32),
        )
        self.addCleanup(self.service.close)
        with self.assertRaises(PolicyBlockedError) as context:
            self.service.get_knowledge_object(code="AP-01", request=self.request)
        self.assertEqual(context.exception.code, "AMBIGUOUS_REFERENCE")


if __name__ == "__main__":
    unittest.main()
