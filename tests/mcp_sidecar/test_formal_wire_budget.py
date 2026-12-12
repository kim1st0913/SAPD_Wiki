from __future__ import annotations

import asyncio
import json
import sqlite3
import tempfile
from contextlib import closing
from pathlib import Path
import unittest

import httpx

from sapd_wiki.local_mcp.base_query_service import (
    POLICY_VERSION as BASE_POLICY_VERSION,
    BaseKnowledgeQueryService,
)
from sapd_wiki.local_mcp.core_adapter import CoreKnowledgeServiceAdapter
from sapd_wiki.local_mcp.sidecar import Sidecar, SidecarConfig


ROOT = Path(__file__).resolve().parents[2]
FORMAL_DB = ROOT / "data" / "database" / "sapd_wiki.sqlite3"
ANCHOR_REF = "base:capability:capability::T-AD.IR"


@unittest.skipUnless(FORMAL_DB.is_file(), "formal read-only database is unavailable")
class FormalWireBudgetTests(unittest.TestCase):
    def setUp(self) -> None:
        # ASGITransport exercises the same HTTP middleware and JSON-RPC
        # serialization without binding a real socket in the sandbox.
        self.port = 28991
        self.temporary = tempfile.TemporaryDirectory(prefix="sapd-formal-wire-")
        self.addCleanup(self.temporary.cleanup)
        snapshot = Path(self.temporary.name) / "sapd_wiki.sqlite3"
        with closing(sqlite3.connect(
            FORMAL_DB.resolve().as_uri() + "?mode=ro", uri=True
        )) as source, closing(sqlite3.connect(snapshot)) as destination:
            source.backup(destination)
        self.core = BaseKnowledgeQueryService.create(
            base_database=snapshot,
            cursor_key=b"formal-wire-budget-regression-key-0001",
            connect_factory=lambda database, **kwargs: sqlite3.connect(
                database,
                check_same_thread=False,
                **kwargs,
            ),
        )
        self.sidecar = Sidecar.build(
            config=SidecarConfig.for_web_dev(
                configured_port=self.port,
                policy_version=BASE_POLICY_VERSION,
            ),
            service=CoreKnowledgeServiceAdapter(self.core),
        )

    def tearDown(self) -> None:
        self.core.close()
        self.sidecar.close()

    def call_related(
        self,
        cursor: str | None = None,
        *,
        arguments: dict | None = None,
    ) -> tuple[dict, int, str]:
        query = dict(arguments) if arguments is not None else {
            "canonical_ref": ANCHOR_REF,
            "direction": "both",
            "relation_types": ["stakeholder_by"],
            "limit": 60,
        }
        if cursor is not None:
            query["cursor"] = cursor
        body = json.dumps(
            {
                "jsonrpc": "2.0",
                "id": 1 if cursor is None else 2,
                "method": "tools/call",
                "params": {
                    "name": "get_related_knowledge",
                    "arguments": query,
                },
            }
        ).encode("utf-8")
        response = asyncio.run(self._post(body))
        wire_body = response.content
        content_length = response.headers.get("Content-Length", "")
        self.assertEqual(response.status_code, 200, wire_body)
        self.assertLess(len(wire_body), 65_536)
        self.assertEqual(content_length, str(len(wire_body)))
        payload = json.loads(wire_body.decode("utf-8"))
        self.assertNotIn("error", payload)
        result = payload["result"]
        self.assertFalse(result.get("isError", False), payload)
        self.assertIn("structuredContent", result)
        return result["structuredContent"], len(wire_body), content_length

    async def _post(self, body: bytes) -> httpx.Response:
        # The MCP SDK session manager is single-run, so each isolated request
        # gets a fresh app while the read-only core/database remains shared.
        request_sidecar = Sidecar.build(
            config=self.sidecar.config,
            service=CoreKnowledgeServiceAdapter(self.core),
        )
        transport = httpx.ASGITransport(app=request_sidecar.app)
        async with request_sidecar.app.router.lifespan_context(request_sidecar.app):
            async with httpx.AsyncClient(
                transport=transport,
                base_url=f"http://127.0.0.1:{self.port}",
            ) as client:
                return await client.post(
                    "/mcp",
                    content=body,
                    headers={
                        "Accept": "application/json",
                        "Content-Type": "application/json",
                        "MCP-Protocol-Version": "2025-11-25",
                    },
                )

    def test_relation_limit_60_stays_inside_real_wire_budget_and_paginates(self) -> None:
        first, first_bytes, _ = self.call_related()
        first_data = first["data"]
        self.assertEqual(first_data["total_count"], 68)
        self.assertEqual(first_data["returned_count"], len(first_data["items"]))
        self.assertGreater(first_data["returned_count"], 0)
        self.assertLess(first_data["returned_count"], 60)
        self.assertTrue(first["page"]["has_more"])
        self.assertTrue(first["page"]["next_cursor"])
        self.assertLess(first_bytes, 65_536)
        self.assertEqual(
            first_data["relation_summary"],
            {
                "relation_type_counts": [
                    {"relation_type": "stakeholder_by", "count": 68}
                ],
                "related_object_count": 17,
            },
        )
        self.assertTrue(
            all(
                item["relation_scope"] == "via_focus"
                for item in first_data["items"]
            )
        )
        self.assertTrue(all("via_focus" in item for item in first_data["items"]))

        second, second_bytes, _ = self.call_related(first["page"]["next_cursor"])
        second_data = second["data"]
        self.assertEqual(second_data["total_count"], 68)
        self.assertFalse(second["page"]["has_more"])
        self.assertIsNone(second["page"]["next_cursor"])
        self.assertLess(second_bytes, 65_536)
        self.assertEqual(
            second_data["relation_summary"], first_data["relation_summary"]
        )
        self.assertEqual(
            second_data["framework_summary"], first_data["framework_summary"]
        )
        relation_refs = [
            item["relation_ref"]
            for item in first_data["items"] + second_data["items"]
        ]
        self.assertEqual(len(relation_refs), 68)
        self.assertEqual(len(relation_refs), len(set(relation_refs)))

    def test_business_contract_four_query_shapes_through_real_http(self) -> None:
        arguments = {
            "canonical_ref": "base:capability:capability::T-AS.IA",
            "direction": "both",
            "limit": 60,
        }
        report: dict[str, object] = {}

        def collect(query: dict) -> tuple[list[dict], list[dict], list[int]]:
            pages, items, sizes = [], [], []
            cursor = None
            while True:
                payload, wire_bytes, _ = self.call_related(
                    cursor, arguments=query
                )
                pages.append(payload)
                items.extend(payload["data"]["items"])
                sizes.append(wire_bytes)
                self.assertEqual(
                    payload["data"]["returned_count"],
                    len(payload["data"]["items"]),
                )
                if not payload["page"]["has_more"]:
                    self.assertIsNone(payload["page"]["next_cursor"])
                    return pages, items, sizes
                cursor = payload["page"]["next_cursor"]
                self.assertTrue(cursor)

        def old_path(item: dict) -> tuple:
            focuses = item.get("via_paths") or [
                item.get("via_focus") or item.get("via") or {}
            ]
            return (
                item["related_object"]["canonical_ref"],
                item["relation_ref"],
                item["relation_type"],
                item["relation_scope"],
                item["direction"],
                tuple(sorted(f["canonical_ref"] for f in focuses if f.get("canonical_ref"))),
                item.get("relation_label") or None,
            )

        def business_paths(items: list[dict]) -> list[tuple]:
            return sorted(
                (
                    item["canonical_ref"],
                    path["relation_ref"],
                    path["relation_type"],
                    path["relation_scope"],
                    path["direction"],
                    tuple(sorted(path["via_focus_refs"])),
                    association.get("relation_label"),
                )
                for item in items
                for association in item["associations"]
                for path in association["paths"]
            )

        with self.subTest(case="legacy_relations"):
            legacy_pages, legacy_items, sizes = collect(arguments)
            self.assertEqual(len(legacy_items), legacy_pages[0]["data"]["total_count"])
            self.assertTrue(all(p["data"]["projection"] == "related_object" for p in legacy_pages))
            legacy_paths = sorted(old_path(item) for item in legacy_items)
            report["legacy_relations"] = {"rows": len(legacy_items), "wire_bytes": sizes}

        with self.subTest(case="unfiltered_business"):
            pages, items, sizes = collect({**arguments, "view": "business"})
            self.assertEqual(business_paths(items), legacy_paths)
            self.assertEqual(len(items), len({row[0] for row in legacy_paths}))
            self.assertEqual(len(items), pages[0]["data"]["total_count"])
            self.assertEqual(
                pages[0]["data"]["framework_summary"],
                legacy_pages[0]["data"]["framework_summary"],
            )
            report["unfiltered_business"] = {
                "objects": len(items), "paths": len(legacy_paths), "wire_bytes": sizes
            }

        with self.subTest(case="six_controls_without_label"):
            payload, size, _ = self.call_related(arguments={
                **arguments, "view": "business",
                "object_types": ["standard_control"], "limit": 6,
            })
            controls = payload["data"]["items"]
            self.assertEqual(len(controls), 6)
            self.assertTrue(all(item["object_type"] == "standard_control" for item in controls))
            self.assertTrue(all(
                "relation_label" not in association
                for item in controls for association in item["associations"]
            ))
            report["six_controls_without_label"] = {
                "objects": len(controls), "wire_bytes": [size],
                "has_more": payload["page"]["has_more"],
            }
            if payload["page"]["has_more"]:
                next_payload, next_size, _ = self.call_related(
                    payload["page"]["next_cursor"],
                    arguments={**arguments, "view": "business", "object_types": ["standard_control"], "limit": 6},
                )
                self.assertTrue(next_payload["data"]["items"])
                self.assertFalse(
                    {i["canonical_ref"] for i in controls}
                    & {i["canonical_ref"] for i in next_payload["data"]["items"]}
                )
                report["six_controls_without_label"]["next_wire_bytes"] = next_size

        with self.subTest(case="existing_non_control_scope"):
            object_types = [
                "capability_focus", "process_reference", "process_group",
                "security_work", "work_function", "security_technical_service",
            ]
            query = {
                **arguments, "view": "business", "object_types": object_types,
                "relation_types": ["supports_focus", "maps_to_process", "maps_to_work", "stakeholder_by"],
            }
            pages, items, sizes = collect(query)
            expected = [item for item in legacy_items if (
                item["related_object"]["object_type"] in object_types
                and item["relation_type"] in query["relation_types"]
            )]
            self.assertEqual(business_paths(items), sorted(old_path(item) for item in expected))
            required = [item for item in items if item["object_type"] != "security_work"]
            self.assertEqual(len(required), 32)
            self.assertEqual(len(business_paths(required)), 59)
            report["existing_non_control_scope"] = {
                "objects": len(items), "paths": len(expected),
                "required_objects": len(required), "required_paths": 59,
                "wire_bytes": sizes,
            }

        print("BUSINESS_CONTRACT_ACCEPTANCE=" + json.dumps(report, ensure_ascii=False))


if __name__ == "__main__":
    unittest.main()
