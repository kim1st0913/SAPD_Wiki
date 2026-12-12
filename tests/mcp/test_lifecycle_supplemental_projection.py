from __future__ import annotations

import hashlib
import json
import shutil
import tempfile
import unittest
from pathlib import Path

from sapd_wiki.local_mcp.base_query_service import SCOPE, BaseKnowledgeQueryService
from sapd_wiki.local_mcp.errors import CursorStaleError
from sapd_wiki.local_mcp.lifecycle_projection import POLICY_RELATION_TYPE, LifecycleProjection
from sapd_wiki.local_mcp.models import RequestContext


ROOT = Path(__file__).resolve().parents[2]
BASE_SOURCE = ROOT / "data" / "database" / "sapd_wiki.sqlite3"
LIFECYCLE_SOURCE = (
    ROOT / "frontend" / "capability-browser" / "public" / "data" / "lifecycle-knowledge.json"
)
WORKBENCH_SOURCE = (
    ROOT / "frontend" / "capability-browser" / "public" / "data" / "lifecycle-workbench.json"
)


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


class LifecycleSupplementalProjectionTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary = tempfile.TemporaryDirectory(prefix="sapd-lifecycle-projection-")
        self.addCleanup(self.temporary.cleanup)
        root = Path(self.temporary.name)
        self.database = root / "base.sqlite3"
        self.lifecycle = root / "lifecycle-knowledge.json"
        self.workbench = root / "lifecycle-workbench.json"
        shutil.copy2(BASE_SOURCE, self.database)
        shutil.copy2(LIFECYCLE_SOURCE, self.lifecycle)
        shutil.copy2(WORKBENCH_SOURCE, self.workbench)
        self.request = RequestContext(
            client_id="lifecycle-projection-test",
            grant_version="test-grant",
            scope=SCOPE,
            correlation_id="lifecycle-projection-test",
        )

    def _service(
        self,
        *,
        projection: Path | None = None,
        workbench: Path | None = None,
        cursor_key: bytes = b"lifecycle-projection-cursor-key-000000000000",
    ) -> BaseKnowledgeQueryService:
        return BaseKnowledgeQueryService.create(
            base_database=self.database.resolve(),
            cursor_key=cursor_key,
            lifecycle_projection_path=(projection or self.lifecycle).resolve()
            if projection is not None or workbench is not None
            else None,
            lifecycle_workbench_path=(workbench or self.workbench).resolve()
            if workbench is not None
            else None,
        )

    def test_normal_search_detail_related_pagination_and_source_are_complete(self) -> None:
        before = _sha256(self.database)
        with self._service(projection=self.lifecycle, workbench=self.workbench) as service:
            version = service.get_knowledge_version(request=self.request).to_dict()
            projection_info = version["data"]["lifecycle_projection"]
            self.assertEqual(projection_info["state"], "projected")
            self.assertEqual(projection_info["projection_source"], "existing_page_projection")
            self.assertEqual(projection_info["approval_status"], "not_asserted")
            self.assertEqual(projection_info["consistency"], "matched")
            self.assertEqual(version["warnings"], [])

            search = service.search_knowledge(
                "I.CL.01",
                request=self.request,
                limit=8,
            ).to_dict()
            policy_items = [
                item
                for item in search["data"]["items"]
                if item["object_type"] == "lifecycle_policy_row"
            ]
            self.assertEqual(search["data"]["total_count"], 1)
            self.assertEqual(len(policy_items), 1)
            row_ref = policy_items[0]["canonical_ref"]

            detail = service.get_knowledge_object(
                canonical_ref=row_ref,
                request=self.request,
            ).to_dict()["data"]
            payload = detail["business_metadata"]["lifecycle_projection"]
            self.assertTrue(payload["derived"])
            self.assertEqual(payload["stage_identity"]["code"], "DT-01")
            self.assertEqual(payload["id"], "data-policy:收集/采集:6")
            self.assertEqual(payload["policies"][0]["code"], "I.CL.01")
            self.assertTrue(payload["policies"][0]["text"])

            blank_ref = LifecycleProjection.policy_ref("DT-06", "data-policy:公开:59")
            blank_payload = service.get_knowledge_object(
                canonical_ref=blank_ref,
                request=self.request,
            ).to_dict()["data"]["business_metadata"]["lifecycle_projection"]
            self.assertTrue(
                any(
                    policy["code"] == "" and policy["text"] == "" and policy["reference"] == ""
                    for policy in blank_payload["policies"]
                )
            )
            blank_policies = [
                policy for policy in blank_payload["policies"] if not policy["text"]
            ]
            self.assertEqual(
                {policy["status"] for policy in blank_policies},
                {"unspecified"},
            )
            self.assertEqual(
                {policy["source_status"] for policy in blank_policies},
                {"applicable"},
            )
            self.assertTrue(
                all(
                    source["raw_value"] is None
                    for policy in blank_policies
                    for source in policy["sources"]
                    if "参考来源" not in source["column"]
                )
            )

            not_applicable_ref = LifecycleProjection.policy_ref(
                "DT-04", "data-policy:加工/使用:39"
            )
            not_applicable_payload = service.get_knowledge_object(
                canonical_ref=not_applicable_ref,
                request=self.request,
            ).to_dict()["data"]["business_metadata"]["lifecycle_projection"]
            not_applicable = next(
                policy
                for policy in not_applicable_payload["policies"]
                if policy["level"] == "P"
            )
            self.assertEqual(not_applicable["status"], "not_applicable")
            self.assertEqual(not_applicable["source_status"], "not_applicable")

            outgoing = service.get_related_knowledge(
                code="DT-01",
                direction="outgoing",
                relation_types=[POLICY_RELATION_TYPE],
                limit=1,
                request=self.request,
            ).to_dict()
            outgoing_item = outgoing["data"]["items"][0]
            policy_ref = outgoing_item["related_object"]["canonical_ref"]
            stage_ref = outgoing["data"]["anchor"]["canonical_ref"]
            self.assertEqual(
                outgoing_item["related_object"]["object_type"],
                "lifecycle_policy_row",
            )
            self.assertEqual(outgoing_item["direction"], "source_to_target")

            for direction in ("incoming", "both"):
                reverse = service.get_related_knowledge(
                    canonical_ref=policy_ref,
                    direction=direction,
                    relation_types=[POLICY_RELATION_TYPE],
                    object_types=["lifecycle_process"],
                    limit=1,
                    request=self.request,
                ).to_dict()
                self.assertEqual(reverse["data"]["total_count"], 1)
                reverse_item = reverse["data"]["items"][0]
                self.assertEqual(
                    reverse_item["relation_ref"], outgoing_item["relation_ref"]
                )
                self.assertEqual(reverse_item["direction"], "target_to_source")
                self.assertEqual(
                    reverse_item["related_object"]["canonical_ref"], stage_ref
                )
                self.assertEqual(
                    reverse_item["related_object"]["object_type"],
                    "lifecycle_process",
                )

            collected_refs: list[str] = []
            cursor = None
            pages = 0
            while True:
                page = service.get_related_knowledge(
                    code="DT-01",
                    direction="outgoing",
                    relation_types=[POLICY_RELATION_TYPE],
                    limit=2,
                    cursor=cursor,
                    request=self.request,
                ).to_dict()
                pages += 1
                self.assertEqual(page["data"]["total_count"], 8)
                for item in page["data"]["items"]:
                    self.assertEqual(item["relation_type"], POLICY_RELATION_TYPE)
                    self.assertEqual(item["relation_scope"], "derived_lifecycle_policy")
                    self.assertEqual(
                        item["business_metadata"]["lifecycle_projection"]["stage_identity"]["code"],
                        "DT-01",
                    )
                    collected_refs.append(item["related_object"]["canonical_ref"])
                if not page["page"]["has_more"]:
                    break
                cursor = page["page"]["next_cursor"]
                self.assertIsNotNone(cursor)
                self.assertLess(pages, 20)
            self.assertEqual(len(collected_refs), 8)
            self.assertEqual(len(set(collected_refs)), 8)

            evidence = service.get_source_evidence(
                canonical_ref=row_ref,
                include_excerpt=False,
                limit=15,
                request=self.request,
            ).to_dict()["data"]["items"]
            self.assertGreaterEqual(len(evidence), 1)
            self.assertTrue(all(item["file_name"] == "lifecycle-knowledge.json" for item in evidence))
            self.assertTrue(all("/Users/" not in json.dumps(item, ensure_ascii=False) for item in evidence))
            self.assertTrue(all("source_row" in item and "source_cell" in item for item in evidence))

            ap_detail = service.get_knowledge_object(
                code="AP-03",
                request=self.request,
            ).to_dict()["data"]
            self.assertIn(
                "original_business_fields",
                ap_detail["business_metadata"],
            )
        self.assertEqual(before, _sha256(self.database))

    def test_policy_level_integrity_degrades_isolated_mutated_pairs(self) -> None:
        def make_pair(slug: str, mutation: object) -> tuple[Path, Path]:
            root = Path(self.temporary.name) / slug
            root.mkdir()
            lifecycle_payload = json.loads(self.lifecycle.read_text(encoding="utf-8"))
            workbench_payload = json.loads(self.workbench.read_text(encoding="utf-8"))
            lifecycle_row = next(
                row
                for process in lifecycle_payload["data_lifecycle"]["processes"]
                if process["code"] == "DT-01"
                for row in process["data_policy_rows"]
                if row["id"] == "data-policy:收集/采集:6"
            )
            workbench_row = next(
                row
                for stage in workbench_payload["objects"]["lifecycle_stage"].values()
                if stage.get("code") == "DT-01"
                for row in stage["dataPolicyRows"]
                if row["id"] == "data-policy:收集/采集:6"
            )
            mutation(lifecycle_row)
            mutation(workbench_row)
            lifecycle_path = root / "lifecycle-knowledge.json"
            workbench_path = root / "lifecycle-workbench.json"
            lifecycle_path.write_text(
                json.dumps(lifecycle_payload, ensure_ascii=False), encoding="utf-8"
            )
            workbench_path.write_text(
                json.dumps(workbench_payload, ensure_ascii=False), encoding="utf-8"
            )
            return lifecycle_path, workbench_path

        cases = (
            ("missing", lambda row: row["policies"].pop()),
            (
                "duplicate",
                lambda row: row["policies"].append(dict(row["policies"][0])),
            ),
            ("unknown", lambda row: row["policies"][-1].__setitem__("level", "X")),
            ("empty", lambda row: row.__setitem__("policies", [])),
        )
        expected_reasons = {
            "missing": "policy_levels_missing",
            "duplicate": "policy_levels_duplicate",
            "unknown": "policy_levels_unknown",
            "empty": "policy_levels_empty",
        }
        for slug, mutation in cases:
            lifecycle_path, workbench_path = make_pair(slug, mutation)
            with self.subTest(slug=slug), self._service(
                projection=lifecycle_path,
                workbench=workbench_path,
            ) as service:
                info = service.get_knowledge_version(request=self.request).to_dict()
                projection = info["data"]["lifecycle_projection"]
                self.assertEqual(projection["state"], "base_only")
                self.assertEqual(projection["consistency"], "failed")
                self.assertEqual(projection["reason"], expected_reasons[slug])
                self.assertEqual(
                    info["warnings"],
                    [f"lifecycle_projection:base_only:{expected_reasons[slug]}"],
                )
                self.assertEqual(
                    service.search_knowledge(
                        "I.CL.01", request=self.request
                    ).to_dict()["data"]["total_count"],
                    0,
                )

    def test_missing_invalid_and_identity_mismatch_degrade_to_base_only(self) -> None:
        missing = self.lifecycle.parent / "missing" / "lifecycle-knowledge.json"
        with self._service(projection=missing) as service:
            info = service.get_knowledge_version(request=self.request).to_dict()
            self.assertEqual(info["data"]["lifecycle_projection"]["state"], "base_only")
            self.assertEqual(info["data"]["lifecycle_projection"]["reason"], "missing_package")
            self.assertIn("lifecycle_projection:base_only:missing_package", info["warnings"])
            self.assertEqual(
                service.get_knowledge_object(code="AP-01", request=self.request).to_dict()["data"]["code"],
                "AP-01",
            )
            self.assertEqual(
                service.search_knowledge("I.CL.01", request=self.request).to_dict()["data"]["total_count"],
                0,
            )

        invalid = self.lifecycle.parent / "invalid" / "lifecycle-knowledge.json"
        invalid.parent.mkdir()
        invalid.write_text("{not-json", encoding="utf-8")
        with self._service(projection=invalid) as service:
            info = service.get_knowledge_version(request=self.request).to_dict()
            self.assertEqual(info["data"]["lifecycle_projection"]["reason"], "invalid_format")
            self.assertEqual(
                service.get_knowledge_object(code="DT-01", request=self.request).to_dict()["data"]["code"],
                "DT-01",
            )

        mismatch = self.lifecycle.parent / "mismatch" / "lifecycle-knowledge.json"
        mismatch.parent.mkdir()
        payload = json.loads(self.lifecycle.read_text(encoding="utf-8"))
        payload["application_security_development"]["processes"][0]["title"] = "不匹配阶段"
        mismatch.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        with self._service(projection=mismatch) as service:
            info = service.get_knowledge_version(request=self.request).to_dict()
            self.assertEqual(
                info["data"]["lifecycle_projection"]["reason"],
                "stage_identity_mismatch",
            )

    def test_workbench_mismatch_fails_closed_and_projection_digest_stales_cursor(self) -> None:
        broken_workbench = self.workbench.parent / "broken" / "lifecycle-workbench.json"
        broken_workbench.parent.mkdir()
        payload = json.loads(self.workbench.read_text(encoding="utf-8"))
        stage = next(
            item
            for item in payload["objects"]["lifecycle_stage"].values()
            if item.get("code") == "DT-01"
        )
        stage["dataPolicyRows"][0]["category"] = "不一致"
        broken_workbench.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        with self._service(projection=self.lifecycle, workbench=broken_workbench) as service:
            info = service.get_knowledge_version(request=self.request).to_dict()
            self.assertEqual(info["data"]["lifecycle_projection"]["state"], "base_only")
            self.assertEqual(info["data"]["lifecycle_projection"]["reason"], "invalid_format")

        cursor_key = b"same-lifecycle-cursor-key-000000000000000000"
        first_service = self._service(
            projection=self.lifecycle,
            workbench=self.workbench,
            cursor_key=cursor_key,
        )
        try:
            first = first_service.get_related_knowledge(
                code="DT-01",
                direction="outgoing",
                relation_types=[POLICY_RELATION_TYPE],
                limit=1,
                request=self.request,
            ).to_dict()
            cursor = first["page"]["next_cursor"]
            self.assertIsNotNone(cursor)
        finally:
            first_service.close()
        self.lifecycle.write_bytes(self.lifecycle.read_bytes() + b"\n")
        with self._service(
            projection=self.lifecycle,
            workbench=self.workbench,
            cursor_key=cursor_key,
        ) as second_service:
            with self.assertRaises(CursorStaleError):
                second_service.get_related_knowledge(
                    code="DT-01",
                    direction="outgoing",
                    relation_types=[POLICY_RELATION_TYPE],
                    limit=1,
                    cursor=cursor,
                    request=self.request,
                )


if __name__ == "__main__":
    unittest.main()
