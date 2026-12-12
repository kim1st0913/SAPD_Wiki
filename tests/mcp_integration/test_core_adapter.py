from __future__ import annotations

import asyncio
import tempfile
import unittest
from pathlib import Path
from tests.mcp.support import (
    POLICY_VERSION,
    build_synthetic_base,
    create_service,
)

from sapd_wiki.local_mcp.core_adapter import CoreKnowledgeServiceAdapter


class CoreAdapterTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory(prefix="sapd-mcp-integration-")
        self.root = Path(self.temp.name)
        self.database = build_synthetic_base(self.root)
        self.core = create_service(self.root, self.database)
        self.adapter = CoreKnowledgeServiceAdapter(self.core)

    def tearDown(self) -> None:
        self.core.close()
        self.temp.cleanup()

    @staticmethod
    def run_async(awaitable):
        return asyncio.run(awaitable)

    def test_anonymous_adapter_reaches_all_five_core_capabilities(self) -> None:
        search = self.run_async(
            self.adapter.search_knowledge(query="common", limit=2, cursor=None)
        )
        exact = self.run_async(
            self.adapter.get_knowledge_object(
                canonical_ref="fixture://objects/public-a"
            )
        )
        related = self.run_async(
            self.adapter.get_related_knowledge(
                canonical_ref="fixture://objects/public-a",
                direction="both",
                limit=2,
                cursor=None,
            )
        )
        evidence = self.run_async(
            self.adapter.get_source_evidence(
                canonical_ref="fixture://objects/public-a",
                include_excerpt=False,
                limit=8,
                cursor=None,
            )
        )
        version = self.run_async(self.adapter.get_knowledge_version())

        self.assertEqual(len(search["data"]["items"]), 2)
        self.assertEqual(exact["data"]["canonical_ref"], "fixture://objects/public-a")
        self.assertEqual(len(related["data"]["items"]), 2)
        self.assertFalse(evidence["data"]["items"][0]["excerpt_included"])
        self.assertEqual(version["policy_version"], POLICY_VERSION)

    def test_cursor_is_bound_to_the_fixed_loopback_projection(self) -> None:
        first = self.run_async(
            self.adapter.search_knowledge(query="common", limit=1, cursor=None)
        )
        cursor = first["page"]["next_cursor"]
        self.assertIsNotNone(cursor)
        next_page = self.run_async(
            self.adapter.search_knowledge(query="common", limit=1, cursor=cursor)
        )
        self.assertTrue(next_page["data"]["items"])

    def test_related_business_view_reaches_the_core_projection(self) -> None:
        class Response:
            @staticmethod
            def to_dict() -> dict[str, object]:
                return {"data": {"projection": "business_objects"}}

        class BusinessCore:
            def __init__(self) -> None:
                self.arguments: dict[str, object] = {}

            def get_related_knowledge(self, **kwargs: object) -> Response:
                self.arguments = kwargs
                return Response()

        core = BusinessCore()
        adapter = CoreKnowledgeServiceAdapter(core)  # type: ignore[arg-type]
        response = self.run_async(
            adapter.get_related_knowledge(
                canonical_ref="fixture://objects/public-a",
                direction="outgoing",
                limit=1,
                cursor=None,
                view="business",
            )
        )
        self.assertEqual(response["data"]["projection"], "business_objects")
        self.assertEqual(core.arguments["view"], "business")


if __name__ == "__main__":
    unittest.main()
