from __future__ import annotations

import json
import shutil
import sqlite3
import tempfile
import unittest
from dataclasses import replace
from pathlib import Path

from sapd_wiki.local_mcp.base_query_service import SCOPE, BaseKnowledgeQueryService
from sapd_wiki.local_mcp.dev_fixture import create_dev_formal_base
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


# The repaired 0.5.0 package has one physical item per numbered LC-AP activity.
STAGE_COUNTS = {"AP-01": 5, "AP-02": 5, "AP-03": 5, "AP-04": 4,
                "AP-05": 4, "AP-06": 5, "AP-07": 3, "AP-08": 5}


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


class ActivityChecks:
    def setUp(self) -> None:
        self.temporary = tempfile.TemporaryDirectory(prefix="sapd-lifecycle-activity-")
        self.addCleanup(self.temporary.cleanup)
        self.database = self.make_database(Path(self.temporary.name))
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
        self.addCleanup(connection.close)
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
        self.assertEqual(len(source_rows), 8)
        self.assertEqual(set(source_by_code), set(STAGE_COUNTS))
        physical = {code: [] for code in STAGE_COUNTS}
        for code, title in connection.execute("""
            SELECT s.code, t.title FROM knowledge_items s
            JOIN knowledge_relations r ON r.source_item_id=s.id
            JOIN knowledge_items t ON t.id=r.target_item_id
            WHERE s.type='lifecycle_process' AND s.code LIKE 'AP-%'
              AND r.relation_type='has_main_activity' AND t.type='lifecycle_activity'
        """):
            physical[code].append(title)
        for code, source_fields in source_by_code.items():
            detail = self.service.get_knowledge_object(
                code=code, request=self.request
            ).to_dict()["data"]
            self.assertEqual(
                detail["business_metadata"]["original_business_fields"],
                source_fields,
            )
            summary = detail["business_metadata"]["lifecycle_activity_projection"]
            summaries.append(summary)
            with self.subTest(stage=code):
                self.assertTrue(summary["projection_available"])
                self.assertEqual(summary["effective_activity_count"], STAGE_COUNTS[code])
                self.assertEqual(summary["legacy_physical_activity_count"], self.physical_counts[code])
                self.assertEqual(summary["legacy_reference_fragment_count"],
                                 self.physical_counts[code] - STAGE_COUNTS[code])
                self.assertEqual(len(physical[code]), self.physical_counts[code])
                self.assertEqual(summary["legacy_ambiguous_activity_count"], 0)
                expected = source_fields[ACTIVITY_SOURCE_FIELD].splitlines()
                self.assertEqual(detail["business_metadata"]["main_activities"], expected)
                self.assertCountEqual(physical[code], self.expected_titles(expected))
                related = self.service.get_related_knowledge(
                    code=code, direction="outgoing", relation_types=["has_main_activity"],
                    object_types=["lifecycle_activity"], limit=60, request=self.request,
                ).to_dict()["data"]
                self.assertEqual(related["total_count"], STAGE_COUNTS[code])
                self.assertEqual([item["related_object"]["name"] for item in related["items"]], expected)
        self.assertEqual(
            sum(item["effective_activity_count"] for item in summaries), 36
        )
        self.assertEqual(
            sum(item["legacy_physical_activity_count"] for item in summaries), self.physical_total
        )
        self.assertEqual(
            sum(item["legacy_reference_fragment_count"] for item in summaries), self.fragment_total
        )
        self.assertEqual(
            sum(item["legacy_uncovered_activity_count"] for item in summaries), 0
        )
        self.assertEqual(
            {item["projection_version"] for item in summaries},
            {ACTIVITY_PROJECTION_VERSION},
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
        self.assertEqual(response["data"]["total_count"], self.physical_counts["AP-01"])
        self.assertTrue(
            all(
                item["related_object"]["canonical_ref"].startswith(
                    "base:lifecycle_activity:"
                )
                for item in response["data"]["items"]
            )
        )
        self.assertTrue(any("numbering jumps" in warning for warning in response["warnings"]))


class LifecycleActivityLegacyTests(ActivityChecks, unittest.TestCase):
    """Reproduce the former semicolon splitter without relying on a retired package."""

    physical_counts = {"AP-01": 8, "AP-02": 6, "AP-03": 5, "AP-04": 4,
                       "AP-05": 4, "AP-06": 8, "AP-07": 3, "AP-08": 5}
    physical_total, fragment_total = 43, 7

    def expected_titles(self, source):
        return [part for line in source for part in line.split("；")]

    def make_database(self, root):
        path = create_dev_formal_base(root.resolve())
        connection = sqlite3.connect(path)
        try:
            for stage, count in STAGE_COUNTS.items():
                lines = [f"{n}）合成活动 {stage}-{n}" for n in range(1, count + 1)]
                extra = self.physical_counts[stage] - count
                if extra:
                    lines[-1] += "；".join(f"[{stage} 引用 {n}]" for n in range(extra + 1))
                fields = {ACTIVITY_SOURCE_FIELD: "\n".join(lines)}
                metadata = {"lifecycle_type": "application_security_development",
                            "original_business_fields": fields, "main_activities": self.expected_titles(lines)}
                connection.execute("""
                    INSERT INTO knowledge_items(id, type, code, title, status, metadata_json,
                        stable_ref, created_at, updated_at)
                    VALUES(?, 'lifecycle_process', ?, ?, 'active', ?, ?, 'now', 'now')
                """, (stage, stage, stage, json.dumps(metadata), f"base:lifecycle_process:{stage}"))
                for number, title in enumerate(self.expected_titles(lines), 1):
                    key = f"{stage}-{number}"
                    connection.execute("""
                        INSERT INTO knowledge_items(id, type, title, status, stable_ref, created_at, updated_at)
                        VALUES(?, 'lifecycle_activity', ?, 'active', ?, 'now', 'now')
                    """, (key, title, f"base:lifecycle_activity:{key}"))
                    connection.execute("""
                        INSERT INTO knowledge_relations(id, source_item_id, target_item_id, relation_type,
                            confidence, stable_ref, created_at, updated_at)
                        VALUES(?, ?, ?, 'has_main_activity', 'exact', ?, 'now', 'now')
                    """, (key, stage, key, f"base_relation:has_main_activity:{key}"))
            connection.commit()
        finally:
            connection.close()
        return path


class LifecycleActivityFormalCopyTests(ActivityChecks, unittest.TestCase):
    physical_counts = STAGE_COUNTS
    physical_total, fragment_total = 36, 0

    def make_database(self, root):
        if not FORMAL_DB.is_file():
            self.skipTest("formal read-only database is unavailable")
        return Path(shutil.copyfile(FORMAL_DB, root / "sapd_wiki.sqlite3"))

    def expected_titles(self, source):
        return source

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


if __name__ == "__main__":
    unittest.main()
