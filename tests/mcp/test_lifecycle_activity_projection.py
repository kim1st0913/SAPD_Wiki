from __future__ import annotations

import json
import shutil
import sqlite3
import tempfile
import unittest
from dataclasses import replace
from pathlib import Path

from sapd_wiki.local_mcp.base_query_service import SCOPE, BaseKnowledgeQueryService
from sapd_wiki.local_mcp.errors import CursorStaleError
from sapd_wiki.local_mcp.lifecycle_activity_projection import (
    ACTIVITY_SOURCE_FIELD,
    ACTIVITY_PROJECTION_VERSION,
    activity_ref,
    parse_activity_field,
)
from sapd_wiki.local_mcp.models import RequestContext


ROOT = Path(__file__).resolve().parents[2]
FORMAL_DB = ROOT / "data" / "database" / "sapd_wiki.sqlite3"


class LifecycleActivityParserTests(unittest.TestCase):
    def test_line_start_parser_preserves_source_text_and_apostrophe_numbering(self) -> None:
        raw = (
            "1）准备开发\n"
            "2）编码实现软件系统元素；保留内部引用[6.4.1]\n"
            "2'）采购实现软件系统元素\n"
            "3）编码安全检查：第一行\n第二行仍属于该活动\n"
            "4）管理开发结果"
        )
        result = parse_activity_field(
            stage_code="AP-03",
            stage_ref="base:stage:ap03",
            raw_value=raw,
        )
        self.assertIsNone(result.warning)
        self.assertEqual([activity.activity_number for activity in result.activities], ["1", "2", "2'", "3", "4"])
        self.assertEqual(result.activities[1].display_name, "2）编码实现软件系统元素；保留内部引用[6.4.1]")
        self.assertIn("第一行\n第二行", result.activities[3].display_name)
        self.assertEqual(
            activity_ref("AP-03", "2'"),
            "base:derived_lifecycle_activity:AP-03:2%27",
        )
        prime = parse_activity_field(
            stage_code="AP-03",
            stage_ref="base:stage:ap03",
            raw_value="1）编码\n2′）采购",
        )
        self.assertEqual(
            [activity.activity_number for activity in prime.activities], ["1", "2′"]
        )

    def test_invalid_numbering_does_not_guess_segments(self) -> None:
        result = parse_activity_field(
            stage_code="AP-X",
            stage_ref="base:stage:apx",
            raw_value="1）第一项\n3）跳过第二项",
        )
        self.assertEqual(result.activities, ())
        self.assertIn("numbering jumps", str(result.warning))


@unittest.skipUnless(FORMAL_DB.is_file(), "formal read-only database is unavailable")
class LifecycleActivityFormalCopyTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary = tempfile.TemporaryDirectory(prefix="sapd-lifecycle-activity-")
        self.addCleanup(self.temporary.cleanup)
        self.database = Path(self.temporary.name) / "sapd_wiki.sqlite3"
        shutil.copy2(FORMAL_DB, self.database)
        self.service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"lifecycle-activity-test-key-0000000000000000000000000001",
        )
        self.addCleanup(self.service.close)
        self.request = RequestContext(
            client_id="lifecycle-activity-test",
            grant_version="test-v1",
            scope=SCOPE,
            correlation_id="lifecycle-activity-test",
        )

    def test_effective_counts_and_legacy_coverage_are_explicit(self) -> None:
        summaries = []
        connection = sqlite3.connect(self.database)
        connection.row_factory = sqlite3.Row
        source_rows = connection.execute(
            """
            SELECT code, metadata_json
            FROM knowledge_items
            WHERE type='lifecycle_process' AND code LIKE 'AP-%'
            ORDER BY code
            """
        ).fetchall()
        source_by_code = {
            str(row["code"]): json.loads(row["metadata_json"] or "{}").get(
                "original_business_fields", {}
            )
            for row in source_rows
        }
        connection.close()
        for code, source_fields in source_by_code.items():
            detail = self.service.get_knowledge_object(
                code=code, request=self.request
            ).to_dict()["data"]
            self.assertEqual(
                detail["business_metadata"]["original_business_fields"],
                source_fields,
            )
            summaries.append(
                detail["business_metadata"]["lifecycle_activity_projection"]
            )
        self.assertEqual(
            sum(item["effective_activity_count"] for item in summaries), 36
        )
        self.assertEqual(
            sum(item["legacy_physical_activity_count"] for item in summaries), 43
        )
        self.assertEqual(
            sum(item["legacy_reference_fragment_count"] for item in summaries), 7
        )
        self.assertEqual(
            sum(item["legacy_uncovered_activity_count"] for item in summaries), 0
        )
        self.assertEqual(
            {item["projection_version"] for item in summaries},
            {ACTIVITY_PROJECTION_VERSION},
        )

    def test_search_and_related_use_effective_activities(self) -> None:
        search = self.service.search_knowledge(
            "参考可见",
            object_types=["lifecycle_activity"],
            limit=15,
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(search["total_count"], 4)
        self.assertTrue(
            all(
                item["canonical_ref"].startswith("base:derived_lifecycle_activity:")
                and not item["display_name"].startswith("[")
                for item in search["items"]
            )
        )
        named = self.service.get_knowledge_object(
            name="4）安全需求分析：参考可见[6.4.1.3 (c) 1)]；[6.4.2.3 (c) 1)]；[6.4.2.3 (d) 2)]；[6.4.3.3 (b) 4)]",
            request=self.request,
        ).to_dict()["data"]
        self.assertTrue(
            named["canonical_ref"].startswith("base:derived_lifecycle_activity:")
        )

        related = self.service.get_related_knowledge(
            code="AP-01",
            direction="outgoing",
            relation_types=["has_main_activity"],
            object_types=["lifecycle_activity"],
            limit=60,
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(related["total_count"], 5)
        detail = self.service.get_knowledge_object(
            code="AP-01", request=self.request
        ).to_dict()["data"]
        self.assertEqual(
            detail["business_metadata"]["main_activities"],
            [item["related_object"]["name"] for item in related["items"]],
        )
        self.assertEqual(
            {item["relation_scope"] for item in related["items"]},
            {"derived_lifecycle_activity"},
        )
        self.assertTrue(
            all(
                item["related_object"]["canonical_ref"].startswith(
                    "base:derived_lifecycle_activity:"
                )
                for item in related["items"]
            )
        )
        parameters = {
            "canonical_ref": detail["canonical_ref"],
            "direction": "outgoing",
            "limit": 2,
            "relation_types": ("has_main_activity",),
            "include_bindings": False,
            "object_types": ("lifecycle_activity",),
        }
        current_context = self.service._cursor_context(
            tool="get_related_knowledge",
            parameters=parameters,
            request=self.request,
        )
        old_parameters = dict(current_context.normalized_parameters)
        old_parameters.pop("_lifecycle_activity_projection_version")
        old_context = replace(
            current_context,
            normalized_parameters=old_parameters,
        )
        old_cursor = self.service.cursor.encode(
            old_context,
            last_sort_key=self.service._cursor_sort_key(
                "0:base_relation:has_main_activity:legacy-page"
            ),
        )
        with self.assertRaises(CursorStaleError):
            self.service.get_related_knowledge(
                canonical_ref=detail["canonical_ref"],
                direction="outgoing",
                relation_types=["has_main_activity"],
                object_types=["lifecycle_activity"],
                limit=2,
                cursor=old_cursor,
                request=self.request,
            )

    def test_detail_reverse_relation_and_source_evidence_close_the_loop(self) -> None:
        related = self.service.get_related_knowledge(
            code="AP-01",
            direction="outgoing",
            relation_types=["has_main_activity"],
            object_types=["lifecycle_activity"],
            limit=60,
            request=self.request,
        ).to_dict()["data"]["items"]
        item = next(
            item
            for item in related
            if "安全需求分析" in item["related_object"]["name"]
        )
        activity_ref_value = item["related_object"]["canonical_ref"]
        detail = self.service.get_knowledge_object(
            canonical_ref=activity_ref_value, request=self.request
        ).to_dict()["data"]
        self.assertIn(
            "[6.4.2.3 (c) 1)]",
            detail["business_metadata"]["lifecycle_activity_projection"][
                "source_text"
            ],
        )
        reverse = self.service.get_related_knowledge(
            canonical_ref=activity_ref_value,
            direction="incoming",
            relation_types=["has_main_activity"],
            object_types=["lifecycle_process"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(reverse["total_count"], 1)
        self.assertEqual(reverse["items"][0]["related_object"]["code"], "AP-01")
        evidence = self.service.get_source_evidence(
            canonical_ref=activity_ref_value,
            include_excerpt=False,
            limit=15,
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertTrue(
            any(item.get("source_column") == ACTIVITY_SOURCE_FIELD for item in evidence)
        )
        relation_evidence = self.service.get_source_evidence(
            canonical_ref=item["relation_ref"],
            include_excerpt=False,
            limit=15,
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertTrue(
            any(
                item.get("source_column") == ACTIVITY_SOURCE_FIELD
                for item in relation_evidence
            )
        )

    def test_invalid_source_retains_physical_rows_and_warning(self) -> None:
        self.service.close()
        connection = sqlite3.connect(self.database)
        try:
            row = connection.execute(
                "SELECT metadata_json FROM knowledge_items WHERE type='lifecycle_process' AND code='AP-01'"
            ).fetchone()
            metadata = json.loads(row[0])
            metadata.setdefault("original_business_fields", {})[
                ACTIVITY_SOURCE_FIELD
            ] = "1）第一项\n3）跳过第二项"
            connection.execute(
                "UPDATE knowledge_items SET metadata_json=? WHERE type='lifecycle_process' AND code='AP-01'",
                (json.dumps(metadata, ensure_ascii=False),),
            )
            connection.commit()
        finally:
            connection.close()
        self.service = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"lifecycle-activity-test-key-0000000000000000000000000001",
        )
        self.addCleanup(self.service.close)
        response = self.service.get_related_knowledge(
            code="AP-01",
            direction="outgoing",
            relation_types=["has_main_activity"],
            object_types=["lifecycle_activity"],
            limit=60,
            request=self.request,
        ).to_dict()
        self.assertEqual(response["data"]["total_count"], 8)
        self.assertTrue(
            all(
                item["related_object"]["canonical_ref"].startswith(
                    "base:lifecycle_activity:"
                )
                for item in response["data"]["items"]
            )
        )
        self.assertTrue(any("numbering jumps" in warning for warning in response["warnings"]))


if __name__ == "__main__":
    unittest.main()
