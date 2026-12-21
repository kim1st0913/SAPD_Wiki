from __future__ import annotations

import json
from contextlib import closing
import sqlite3
from pathlib import Path
import tempfile
import unittest

from sapd_wiki.local_mcp.base_query_service import BaseKnowledgeQueryService, _search_rank
from sapd_wiki.local_mcp.errors import InvalidInputError, PolicyBlockedError
from sapd_wiki.local_mcp.models import RequestContext
from sapd_wiki.maturity_v16_rubric import (
    CAPABILITY_RUBRICS,
    MATURITY_V16_CAPABILITY_COUNT,
    MATURITY_V16_CRITERIA_CELL_COUNT,
    MATURITY_V16_LEVEL_ROW_COUNT,
)
from sapd_wiki.standard_control_mapping import MAPPING_OWNER, standard_control_mappings
from sapd_wiki.local_mcp.dev_fixture import create_dev_formal_base


ROOT = Path(__file__).resolve().parents[2]
FORMAL_DB = ROOT / "data" / "database" / "sapd_wiki.sqlite3"


@unittest.skipUnless(FORMAL_DB.is_file(), "formal read-only database is unavailable")
class FormalQueryUsabilityRound3Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.service = BaseKnowledgeQueryService.create(
            base_database=FORMAL_DB,
            cursor_key=b"query-usability-round3-test-key-0001",
        )
        cls.request = RequestContext(
            client_id="query-usability-round3-test",
            grant_version="test-v1",
            scope="sapd.base.knowledge.read",
            correlation_id="query-usability-round3",
        )

    @classmethod
    def tearDownClass(cls) -> None:
        cls.service.close()

    def test_normalized_body_identity_and_top_level_status_filter(self) -> None:
        for query in ("不是分数继承", "静默提高"):
            response = self.service.search_knowledge(query, request=self.request)
            payload = response.to_dict()["data"]["items"]
            self.assertTrue(payload)
            self.assertTrue(
                any(query in str(item.get("match_excerpt", "")) for item in payload)
            )

        fullwidth = self.service.search_knowledge(
            "4）管理测试结果", request=self.request
        ).to_dict()["data"]["items"]
        halfwidth = self.service.search_knowledge(
            "4)管理测试结果", request=self.request
        ).to_dict()["data"]["items"]
        self.assertEqual(fullwidth[0]["canonical_ref"], halfwidth[0]["canonical_ref"])
        named = self.service.get_knowledge_object(
            name="4）管理测试结果", request=self.request
        ).to_dict()["data"]
        self.assertEqual(named["canonical_ref"], fullwidth[0]["canonical_ref"])

        nodes = self.service.search_knowledge(
            "Application Component",
            object_types=["drawio_node"],
            statuses=["parsed"],
            request=self.request,
        ).to_dict()["data"]["items"]
        self.assertEqual(len(nodes), 2)
        self.assertTrue(all(item.get("extraction_status") == "parsed" for item in nodes))

    def test_natural_identity_phrase_is_approximate_but_body_scoped(self) -> None:
        abbreviated = self.service.search_knowledge(
            "开发安全能力",
            object_types=["capability"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(abbreviated["total_count"], 1)
        self.assertEqual(abbreviated["items"][0]["code"], "T-AS.DS")

        approximate = self.service.search_knowledge(
            "安全事件分析响应",
            object_types=["capability"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(approximate["total_count"], 1)
        self.assertEqual(approximate["items"][0]["code"], "T-AD.IR")
        self.assertEqual(
            approximate["items"][0]["display_name"],
            "网络安全事件分析与响应能力",
        )
        with self.assertRaises(PolicyBlockedError) as named_error:
            self.service.get_knowledge_object(
                name="安全事件分析响应",
                request=self.request,
            )
        self.assertEqual(named_error.exception.code, "AMBIGUOUS_REFERENCE")
        self.assertIn(approximate["items"][0]["canonical_ref"], str(named_error.exception))

        shorter_phrase = self.service.search_knowledge(
            "事件分析响应",
            object_types=["capability"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(
            [item["canonical_ref"] for item in shorter_phrase["items"]],
            [approximate["items"][0]["canonical_ref"]],
        )

        body_only = self.service.search_knowledge(
            "静默提高",
            object_types=["capability"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(body_only["total_count"], 0)

        self.assertEqual(
            _search_rank(
                "安全事件分析响应",
                ("T-X", "", "网络安全事件分析与响应能力"),
            ),
            (3, 2),
        )
        self.assertIsNone(
            _search_rank(
                "安全事件分析响应",
                ("T-X", "", "安全技术事件分析系统响应"),
            )
        )
        self.assertIsNone(
            _search_rank(
                "开发安全能力",
                ("T-X", "", "开发安全威胁建模能力"),
            )
        )

    def test_controlled_security_development_identity_phrases(self) -> None:
        for query in ("安全开发管控", "安全开发管控能力"):
            with self.subTest(query=query):
                data = self.service.search_knowledge(
                    query,
                    object_types=["capability"],
                    request=self.request,
                ).to_dict()["data"]
                self.assertEqual(data["total_count"], 1)
                self.assertEqual(data["items"][0]["code"], "T-AS.DS")
                self.assertEqual(
                    data["items"][0]["display_name"],
                    "开发安全管控能力",
                )

        unfiltered = self.service.search_knowledge(
            "安全开发管控",
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(unfiltered["items"][0]["code"], "T-AS.DS")

        by_name = self.service.get_knowledge_object(
            name="开发安全管控能力",
            request=self.request,
        ).to_dict()["data"]
        by_code = self.service.get_knowledge_object(
            code="T-AS.DS",
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(by_name["canonical_ref"], by_code["canonical_ref"])

        unrelated = self.service.search_knowledge(
            "安全开发威胁建模能力",
            object_types=["capability"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(unrelated["total_count"], 0)

    def test_controlled_security_configuration_identity_phrases(self) -> None:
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

        by_name = self.service.get_knowledge_object(
            name="安全配置与加固措施管理能力",
            request=self.request,
        ).to_dict()["data"]
        by_code = self.service.get_knowledge_object(
            code="T-AS.CM",
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(by_name["canonical_ref"], by_code["canonical_ref"])

        for object_type in ("content_section", "capability_focus"):
            with self.subTest(object_type=object_type):
                data = self.service.search_knowledge(
                    "安全配置管理",
                    object_types=[object_type],
                    request=self.request,
                ).to_dict()["data"]
                self.assertFalse(
                    any(item.get("code") == "T-AS.CM" for item in data["items"])
                )

        category_filtered = self.service.search_knowledge(
            "安全配置管理",
            object_types=["capability"],
            category_codes=["standard"],
            request=self.request,
        ).to_dict()["data"]
        self.assertFalse(
            any(item.get("code") == "T-AS.CM" for item in category_filtered["items"])
        )
        status_filtered = self.service.search_knowledge(
            "安全配置管理",
            object_types=["capability"],
            statuses=["deprecated"],
            request=self.request,
        ).to_dict()["data"]
        self.assertFalse(
            any(item.get("code") == "T-AS.CM" for item in status_filtered["items"])
        )

        unrelated = self.service.search_knowledge(
            "安全配置管理能力漏洞扫描平台",
            object_types=["capability"],
            request=self.request,
        ).to_dict()["data"]
        self.assertFalse(
            any(item.get("code") == "T-AS.CM" for item in unrelated["items"])
        )

    def test_rubric_projection_and_standard_mapping_summary(self) -> None:
        detail = self.service.get_knowledge_object(
            code="T-AS.AM", request=self.request
        ).to_dict()["data"]
        rubric = detail["maturity_rubric"]
        self.assertEqual(rubric["source_version"], "sapd-maturity-v1.6.0-2026-09-18")
        self.assertEqual(len(rubric["entries"]), 20)

        ofat = self.service.get_knowledge_object(
            code="T-OF.AT", request=self.request
        ).to_dict()["data"]["maturity_rubric"]["entries"]
        self.assertEqual({entry["level"] for entry in ofat}, {"L3", "L4", "L5"})

        mapped = self.service.get_related_knowledge(
            code="T-AS.AM-01",
            direction="outgoing",
            limit=30,
            request=self.request,
        ).to_dict()["data"]
        self.assertTrue(
            any(
                item["related_object"].get("code") == "NIST-CSF-2.0-ID.AM-02"
                for item in mapped["items"]
            )
        )
        self.assertEqual(mapped["projection"], "related_object")
        self.assertTrue(mapped["items"][0]["related_object"]["canonical_ref"])
        self.assertIsNotNone(
            self.service.repository.get_relation(mapped["items"][0]["relation_ref"])
        )

        capability_page = self.service.get_related_knowledge(
            code="T-AS.AM",
            direction="outgoing",
            relation_types=["maps_to_standard"],
            limit=30,
            request=self.request,
        ).to_dict()["data"]
        self.assertGreater(capability_page["total_count"], len(capability_page["items"]))
        self.assertEqual(capability_page["coverage"], "current_page")
        self.assertTrue(capability_page["framework_summary"])
        self.assertEqual(
            len(capability_page["items"]),
            len(
                {
                    item["related_object"]["canonical_ref"]
                    for item in capability_page["items"]
                }
            ),
        )

        evidence = self.service.get_source_evidence(
            code="T-AS.AM",
            include_excerpt=False,
            limit=15,
            request=self.request,
        ).to_dict()["data"]["items"]
        runtime = next(item for item in evidence if item.get("evidence_kind") == "runtime_derived")
        self.assertEqual(runtime["source_version"], "sapd-maturity-v1.6.0-2026-09-18")
        self.assertNotIn("/Users/", json.dumps(runtime, ensure_ascii=False))

        self.assertEqual(len(CAPABILITY_RUBRICS), MATURITY_V16_CAPABILITY_COUNT)
        self.assertEqual(
            sum(len(rubric["levels"]) for rubric in CAPABILITY_RUBRICS.values()),
            MATURITY_V16_LEVEL_ROW_COUNT,
        )
        self.assertEqual(
            sum(
                len(levels)
                for rubric in CAPABILITY_RUBRICS.values()
                for levels in rubric["levels"].values()
            ),
            MATURITY_V16_CRITERIA_CELL_COUNT,
        )

    def test_cursor_budget_and_query_contract_errors(self) -> None:
        first = self.service.get_related_knowledge(
            canonical_ref="base:content_document:sapd-maturity-model-usage-guide",
            direction="both",
            limit=15,
            request=self.request,
        ).to_dict()
        self.assertTrue(first["page"]["has_more"])
        second = self.service.get_related_knowledge(
            canonical_ref="base:content_document:sapd-maturity-model-usage-guide",
            direction="both",
            limit=15,
            cursor=first["page"]["next_cursor"],
            request=self.request,
        ).to_dict()
        self.assertFalse(second["page"]["has_more"])
        self.assertEqual(
            first["data"]["total_count"], second["data"]["total_count"]
        )
        refs = [item["relation_ref"] for item in first["data"]["items"] + second["data"]["items"]]
        self.assertEqual(len(refs), 24)
        self.assertEqual(len(refs), len(set(refs)))

        with self.assertRaises(InvalidInputError):
            self.service.search_knowledge("x" * 257, request=self.request)
        with self.assertRaises(InvalidInputError):
            self.service.search_knowledge(
                "x", edition_roles=["current"], request=self.request
            )
        with self.assertRaises(PolicyBlockedError) as context:
            self.service.get_knowledge_object(code="T-AS.AM-0", request=self.request)
        self.assertEqual(context.exception.code, "AMBIGUOUS_REFERENCE")

    def test_standard_control_reverse_mapping_stays_anchor_scoped(self) -> None:
        for direction in ("incoming", "both"):
            data = self.service.get_related_knowledge(
                code="NIST-CSF-2.0-ID.AM-02",
                direction=direction,
                relation_types=["maps_to_standard"],
                object_types=["capability_focus"],
                limit=30,
                request=self.request,
            ).to_dict()["data"]
            self.assertEqual(data["total_count"], 1)
            self.assertEqual(len(data["items"]), 1)
            relation = data["items"][0]
            self.assertEqual(
                data["anchor"]["code"], "NIST-CSF-2.0-ID.AM-02"
            )
            self.assertEqual(relation["related_object"]["code"], "T-AS.AM-01")
            self.assertEqual(data["relation"]["owner"], MAPPING_OWNER)
            self.assertEqual(data["relation"]["confidence"], "derived")
            self.assertIsNotNone(
                self.service.repository.get_relation(relation["relation_ref"])
            )

        multi_focus = self.service.get_related_knowledge(
            code="GB-T-22239-2019-L3-8.1.9.6",
            direction="incoming",
            relation_types=["maps_to_standard"],
            limit=30,
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(multi_focus["total_count"], 2)
        self.assertEqual(
            sum(
                item["count"]
                for item in multi_focus["relation_summary"]["relation_type_counts"]
            ),
            2,
        )
        self.assertEqual(
            multi_focus["relation_summary"]["related_object_count"], 2
        )
        self.assertEqual(
            sum(item["control_count"] for item in multi_focus["framework_summary"]),
            1,
        )

        outgoing = self.service.get_related_knowledge(
            code="NIST-CSF-2.0-ID.AM-02",
            direction="outgoing",
            relation_types=["maps_to_standard"],
            object_types=["capability_focus"],
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(outgoing["total_count"], 0)

    def test_compact_mapping_projection_preserves_targets_and_multi_paths(self) -> None:
        pages: list[dict] = []
        cursor: str | None = None
        while True:
            page = self.service.get_related_knowledge(
                code="T-AS.AM",
                direction="outgoing",
                relation_types=["maps_to_standard"],
                limit=60,
                cursor=cursor,
                request=self.request,
            ).to_dict()
            pages.append(page)
            if not page["page"]["has_more"]:
                break
            cursor = page["page"]["next_cursor"]

        items = [item for page in pages for item in page["data"]["items"]]
        first = items[0]
        self.assertEqual(pages[0]["data"]["projection"], "compact_standard_mapping")
        self.assertEqual(len(pages[0]["data"]["items"]), 60)
        self.assertLessEqual(len(pages), 3)
        self.assertEqual(len(items), 135)
        self.assertEqual(len({item["relation_ref"] for item in items}), 135)
        self.assertEqual(
            len({item["related_object"]["canonical_ref"] for item in items}),
            135,
        )
        self.assertNotIn("target_ref", first)
        self.assertNotIn("source_ref", first)
        self.assertNotIn("business_metadata", first)
        for page in pages:
            page_data = page["data"]
            self.assertLessEqual(
                len(json.dumps(page_data, ensure_ascii=False, separators=(",", ":"))),
                48_000,
            )
            self.assertLessEqual(
                len(
                    json.dumps(
                        page,
                        ensure_ascii=False,
                        sort_keys=True,
                        separators=(",", ":"),
                    ).encode("utf-8")
                ),
                65_536,
            )
        for item in items:
            self.assertTrue(
                all(
                    item.get(field)
                    for field in (
                        "relation_ref",
                        "framework_code",
                        "focus_codes",
                    )
                )
            )
            related = item["related_object"]
            self.assertTrue(
                all(
                    related.get(field)
                    for field in (
                        "canonical_ref",
                        "object_type",
                        "code",
                        "name",
                        "definition",
                    )
                )
            )
            self.assertIsNotNone(
                self.service.repository.get_relation(item["relation_ref"])
            )

        capability = self.service.get_knowledge_object(
            code="T-AS.AM", request=self.request
        ).to_dict()["data"]
        focus_codes = {
            focus["code"]
            for focus in self.service.repository._standard_focuses_for_capability(
                capability["canonical_ref"]
            )
        }
        expected_targets = {
            control["canonical_ref"]
            for row in self.service.repository._standard_control_rows()
            for control in [
                self.service.repository._object(row, include_content=False)
            ]
            if any(
                mapping["focus_code"] in focus_codes
                for mapping in standard_control_mappings(
                    {
                        **control,
                        "business_metadata": json.loads(row["metadata_json"] or "{}"),
                    }
                )
            )
        }
        self.assertEqual(
            {item["related_object"]["canonical_ref"] for item in items},
            expected_targets,
        )

        multi_capability = self.service.get_knowledge_object(
            code="M-PM.PR", request=self.request
        ).to_dict()["data"]
        multi_page = self.service.get_related_knowledge(
            canonical_ref=multi_capability["canonical_ref"],
            direction="outgoing",
            relation_types=["maps_to_standard"],
            request=self.request,
        ).to_dict()["data"]
        multi_item = next(
            item for item in multi_page["items"] if item.get("mapping_paths")
        )
        self.assertGreater(len(multi_item["focus_codes"]), 1)
        self.assertEqual(
            len(multi_item["focus_codes"]), len(multi_item["mapping_paths"])
        )
        self.assertTrue(
            all(
                path[0] == multi_capability["canonical_ref"]
                for path in multi_item["mapping_paths"]
            )
        )

    def test_mixed_and_direct_mapping_projections_preserve_context_and_paths(self) -> None:
        mixed_response = self.service.get_related_knowledge(
            code="M-PM.PR",
            direction="both",
            limit=60,
            request=self.request,
        ).to_dict()
        mixed = mixed_response["data"]
        mixed_items = list(mixed["items"])
        cursor = mixed_response["page"]["next_cursor"]
        while cursor:
            next_page = self.service.get_related_knowledge(
                code="M-PM.PR",
                direction="both",
                limit=60,
                cursor=cursor,
                request=self.request,
            ).to_dict()
            mixed_items.extend(next_page["data"]["items"])
            cursor = next_page["page"]["next_cursor"]
        mixed_item = next(
            item
            for item in mixed_items
            if item["relation_type"] == "maps_to_standard"
            and item["related_object"].get("code")
            == "GB-T-22239-2019-L3-8.1.9.6"
        )
        self.assertEqual(mixed["projection"], "related_object")
        self.assertEqual(
            set(mixed_item["focus_codes"]),
            {"M-PM.PR-01", "M-PM.PR-02"},
        )
        self.assertEqual(mixed_item["relation_scope"], "via_focus")
        self.assertEqual(len(mixed_item["via_paths"]), 2)
        self.assertEqual(len(mixed_item["mapping_paths"]), 2)
        self.assertEqual(
            {via["code"] for via in mixed_item["via_paths"]},
            set(mixed_item["focus_codes"]),
        )

        relation_ref = mixed_item["relation_ref"]
        for relation_types in (None, ["maps_to_standard"]):
            kwargs = {}
            if relation_types is not None:
                kwargs["relation_types"] = relation_types
            direct = self.service.get_related_knowledge(
                canonical_ref=relation_ref,
                direction="both",
                limit=60,
                request=self.request,
                **kwargs,
            ).to_dict()["data"]
            self.assertEqual(direct["projection"], "direct_endpoints")
            self.assertNotIn("anchor", direct)
            self.assertEqual(len(direct["items"]), 1)
            direct_item = direct["items"][0]
            self.assertEqual(direct_item["relation_ref"], relation_ref)
            self.assertEqual(
                direct_item["target_object"], mixed_item["related_object"]
            )
            self.assertEqual(
                set(direct_item["focus_codes"]),
                {"M-PM.PR-01", "M-PM.PR-02"},
            )
            self.assertEqual(len(direct_item["via_paths"]), 2)
            self.assertEqual(len(direct_item["mapping_paths"]), 2)

        compact = self.service.get_related_knowledge(
            code="M-PM.PR",
            direction="outgoing",
            relation_types=["maps_to_standard"],
            limit=60,
            request=self.request,
        ).to_dict()["data"]
        focus_summary_codes = [focus["code"] for focus in compact["focus_summary"]]
        self.assertEqual(
            set(focus_summary_codes),
            {"M-PM.PR-01", "M-PM.PR-02"},
        )
        self.assertEqual(len(focus_summary_codes), len(set(focus_summary_codes)))

        focus_mapping = self.service.get_related_knowledge(
            code="M-PM.PR-01",
            direction="outgoing",
            limit=60,
            request=self.request,
        ).to_dict()["data"]
        focus_mapping_items = [
            item
            for item in focus_mapping["items"]
            if item["relation_type"] == "maps_to_standard"
        ]
        self.assertTrue(focus_mapping_items)
        self.assertEqual(
            {item["relation_scope"] for item in focus_mapping_items},
            {"direct"},
        )

        control_mapping = self.service.get_related_knowledge(
            code="GB-T-22239-2019-L3-8.1.9.6",
            direction="incoming",
            limit=60,
            request=self.request,
        ).to_dict()["data"]
        control_mapping_items = [
            item
            for item in control_mapping["items"]
            if item["relation_type"] == "maps_to_standard"
        ]
        self.assertTrue(control_mapping_items)
        self.assertEqual(
            {item["relation_scope"] for item in control_mapping_items},
            {"direct"},
        )

    def test_capability_page_keeps_one_hop_business_context_before_standard_rows(self) -> None:
        data = self.service.get_related_knowledge(
            code="T-AS.DG",
            direction="both",
            limit=60,
            request=self.request,
        ).to_dict()["data"]
        items = data["items"]
        self.assertTrue(data["framework_summary"])
        self.assertEqual(
            {
                item["relation_scope"]
                for item in data["items"]
                if item["relation_type"] == "maps_to_standard"
            },
            {"via_focus"},
        )
        first_standard_index = next(
            index
            for index, item in enumerate(items)
            if item["relation_type"] == "maps_to_standard"
        )
        self.assertTrue(
            all(
                item["relation_type"] != "maps_to_standard"
                for item in items[:first_standard_index]
            )
        )
        business_items = [
            item
            for item in items
            if item["relation_type"]
            in {
                "supports_focus",
                "maps_to_process",
                "maps_to_work",
                "stakeholder_by",
            }
        ]
        self.assertTrue(business_items)
        expanded_business_items = [
            item for item in business_items if item["relation_scope"] == "via_focus"
        ]
        self.assertTrue(
            expanded_business_items
        )
        self.assertTrue(
            all(
                item["via_focus"]["object_type"] == "capability_focus"
                for item in expanded_business_items
            )
        )
        self.assertEqual(
            {
                item["direction"]
                for item in expanded_business_items
                if item["relation_type"] == "supports_focus"
            },
            {"target_to_source"},
        )
        self.assertEqual(
            {
                item["direction"]
                for item in expanded_business_items
                if item["relation_type"] == "maps_to_process"
            },
            {"source_to_target"},
        )
        self.assertEqual(
            {
                item["related_object"]["object_type"]
                for item in expanded_business_items
            },
            {
                "process_reference",
                "security_work",
                "work_function",
                "security_technical_service",
            },
        )
        self.assertEqual(
            len(
                {
                    item["related_object"]["canonical_ref"]
                    for item in expanded_business_items
                    if item["related_object"]["object_type"] == "work_function"
                }
            ),
            4,
        )

        filtered = self.service.get_related_knowledge(
            code="T-AS.DG",
            direction="both",
            object_types=["security_technical_service"],
            limit=60,
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(
            {
                item["related_object"]["object_type"]
                for item in filtered["items"]
            },
            {"security_technical_service"},
        )
        self.assertEqual(filtered["total_count"], 3)
        self.assertEqual(
            filtered["relation_summary"]["related_object_count"],
            3,
        )

        functions = self.service.get_related_knowledge(
            code="T-AS.DG",
            direction="both",
            object_types=["work_function"],
            limit=60,
            request=self.request,
        ).to_dict()["data"]
        self.assertEqual(len(functions["items"]), 6)
        self.assertEqual(
            functions["relation_summary"]["related_object_count"],
            4,
        )

    def test_related_coverage_marks_only_complete_first_pages_full(self) -> None:
        guide_ref = "base:content_document:sapd-maturity-model-usage-guide"
        first = self.service.get_related_knowledge(
            canonical_ref=guide_ref,
            direction="both",
            limit=5,
            request=self.request,
        ).to_dict()
        self.assertTrue(first["page"]["has_more"])
        self.assertEqual(first["data"]["coverage"], "current_page")

        middle = self.service.get_related_knowledge(
            canonical_ref=guide_ref,
            direction="both",
            limit=5,
            cursor=first["page"]["next_cursor"],
            request=self.request,
        ).to_dict()
        self.assertTrue(middle["page"]["has_more"])
        self.assertEqual(middle["data"]["coverage"], "current_page")

        cursor = middle["page"]["next_cursor"]
        last = middle
        while cursor:
            last = self.service.get_related_knowledge(
                canonical_ref=guide_ref,
                direction="both",
                limit=5,
                cursor=cursor,
                request=self.request,
            ).to_dict()
            cursor = last["page"]["next_cursor"]
        self.assertFalse(last["page"]["has_more"])
        self.assertEqual(last["data"]["coverage"], "current_page")
        self.assertEqual(last["data"]["total_count"], 24)

        complete = self.service.get_related_knowledge(
            code="NIST-CSF-2.0-ID.AM-02",
            direction="incoming",
            relation_types=["maps_to_standard"],
            object_types=["capability_focus"],
            limit=30,
            request=self.request,
        ).to_dict()
        self.assertFalse(complete["page"]["has_more"])
        self.assertEqual(len(complete["data"]["items"]), 1)
        self.assertEqual(complete["data"]["coverage"], "full_match_set")
        self.assertEqual(
            complete["data"]["items"][0]["related_object"]["code"],
            "T-AS.AM-01",
        )

        empty = self.service.get_related_knowledge(
            code="T-AS.AM",
            direction="outgoing",
            relation_types=["no_such_relation"],
            limit=1,
            request=self.request,
        ).to_dict()
        self.assertEqual(empty["data"]["items"], [])
        self.assertEqual(empty["data"]["total_count"], 0)
        self.assertEqual(empty["data"]["coverage"], "full_match_set")

    def test_relation_summary_uses_the_full_filtered_set(self) -> None:
        page = self.service.get_related_knowledge(
            code="T-AS.AM",
            direction="both",
            limit=5,
            request=self.request,
        ).to_dict()
        summary = page["data"]["relation_summary"]
        self.assertEqual(
            sum(item["count"] for item in summary["relation_type_counts"]),
            page["data"]["total_count"],
        )

        all_related_refs = {
            item["related_object"]["canonical_ref"]
            for item in page["data"]["items"]
        }
        cursor = page["page"]["next_cursor"]
        while cursor:
            next_page = self.service.get_related_knowledge(
                code="T-AS.AM",
                direction="both",
                limit=5,
                cursor=cursor,
                request=self.request,
            ).to_dict()
            all_related_refs.update(
                item["related_object"]["canonical_ref"]
                for item in next_page["data"]["items"]
            )
            cursor = next_page["page"]["next_cursor"]
        self.assertEqual(
            summary["related_object_count"], len(all_related_refs)
        )
        self.assertEqual(page["data"]["coverage"], "current_page")


class BusinessRelatedProjectionTests(unittest.TestCase):
    def test_business_view_groups_before_object_paging_and_keeps_legacy_default(self) -> None:
        with tempfile.TemporaryDirectory(prefix="sapd-related-business-") as temp:
            root = Path(temp)
            database = create_dev_formal_base(root)
            with closing(sqlite3.connect(database)) as connection, connection:
                connection.execute(
                    """
                    INSERT INTO knowledge_relations (
                        id, source_item_id, target_item_id, relation_type,
                        relation_label, confidence, source_file_id, import_job_id,
                        metadata_json, created_at, updated_at, stable_key,
                        stable_ref, public_id
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        "relation-a-b-second-path",
                        "object-a",
                        "object-b",
                        "fixture_related",
                        "A has a second path to B",
                        "exact",
                        "source-a",
                        None,
                        '{"relationship_basis":"synthetic"}',
                        "2026-07-24T00:00:00Z",
                        "2026-07-24T00:00:00Z",
                        "fixture-relation-a-b-second-path",
                        "fixture://relations/a-to-b-second-path",
                        "fixture-public-relation-a-b-second-path",
                    ),
                )
            service = BaseKnowledgeQueryService.create(
                base_database=database,
                cursor_key=b"business-projection-test-key-0001",
            )
            request = RequestContext(
                client_id="business-projection-test",
                grant_version="test-v1",
                scope="sapd.base.knowledge.read",
                correlation_id="business-projection-test",
            )
            try:
                legacy = service.get_related_knowledge(
                    canonical_ref="fixture://objects/public-a",
                    direction="outgoing",
                    limit=1,
                    request=request,
                ).to_dict()
                self.assertEqual(legacy["data"]["projection"], "related_object")
                self.assertEqual(legacy["data"]["returned_count"], 1)
                self.assertEqual(len(legacy["data"]["items"]), 1)

                first = service.get_related_knowledge(
                    canonical_ref="fixture://objects/public-a",
                    direction="outgoing",
                    limit=1,
                    view="business",
                    request=request,
                ).to_dict()
                self.assertEqual(first["data"]["projection"], "business_objects")
                self.assertEqual(first["data"]["pagination_unit"], "business_object")
                self.assertEqual(first["data"]["total_count"], 2)
                self.assertEqual(first["data"]["returned_count"], 1)
                self.assertEqual(first["data"]["returned_path_count"], 2)
                self.assertEqual(
                    first["data"]["items"][0]["relationship_path_count"], 2
                )
                self.assertTrue(first["page"]["has_more"])

                second = service.get_related_knowledge(
                    canonical_ref="fixture://objects/public-a",
                    direction="outgoing",
                    limit=1,
                    cursor=first["page"]["next_cursor"],
                    view="business",
                    request=request,
                ).to_dict()
                self.assertFalse(second["page"]["has_more"])
                self.assertEqual(second["data"]["returned_count"], 1)
                self.assertEqual(second["data"]["returned_path_count"], 1)
                self.assertEqual(
                    first["data"]["anchor"]["canonical_ref"],
                    second["data"]["anchor"]["canonical_ref"],
                )
                self.assertEqual(
                    first["knowledge_version"],
                    first["data"]["query_context"]["knowledge_version"],
                )
            finally:
                service.close()
