"""SDK 2.3 candidate regressions. Only ASGI and a fresh synthetic snapshot."""

import asyncio
import base64
import json
import os
from pathlib import Path
import sys
import threading
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
from protocol_eras import (
    REF, TOOL, ProtocolTests as _Fixture, VisualFixture, modern, png, with_fixture,
)
from sapd_wiki.local_mcp.base_query_service import BaseKnowledgeQueryService
from sapd_wiki.local_mcp.sdk2_adapter import build_candidate_app
from sapd_wiki.local_mcp.visual_limits import (
    MAX_NATIVE_IMAGE_RESPONSE_BYTES, MAX_NATIVE_VISUAL_BYTES, MAX_RESPONSE_BYTES,
)


class Candidate050(unittest.IsolatedAsyncioTestCase):
    setUp, connect = _Fixture.setUp, _Fixture.connect

    def test_reject_reserved_hosts_before_initialization(self):
        for port in (5173, 28774, 28775, 28776):
            host = f"127.0.0.1:{port}"
            with self.assertRaises(ValueError):
                build_candidate_app(service=self.pool, canonical_host=host,
                                    canonical_origin="http://" + host)

    @with_fixture
    async def test_envelopes_rejected_before_execution_or_observation(self):
        old = {"jsonrpc": "2.0", "method": "initialize", "id": 0,
               "params": {"protocolVersion": "2025-11-25", "capabilities": {},
                          "clientInfo": {"name": "fixture", "version": "1"}}}
        bad = await self.client.post("/mcp", json=old, headers={"MCP-Protocol-Version": "2025-06-18"})
        self.assertEqual((bad.status_code, bad.json()["error"]["code"], bad.json()["id"]), (400, -32020, 0))
        h, b = modern()
        for extra, reason in (({"error": {}}, -32600), ({"result": {}}, -32600),
                              ({"id": True}, -32600), ({"id": None}, -32600),
                              ({"params": {**b["params"], "rogue": "secret-marker"}}, -32602),
                              ({"params": {**b["params"], "arguments": None}}, -32602)):
            r = await self.client.post("/mcp", json={**b, **extra}, headers=h)
            self.assertEqual((r.status_code, r.json()["error"]["code"]), (400, reason))
            self.assertNotIn("secret-marker", r.text)
        raw = json.dumps({**b, "id": "\ud800"}).encode()
        r = await self.client.post("/mcp", content=raw, headers={**h, "Content-Type": "application/json"})
        self.assertEqual((r.status_code, r.json()["error"]["code"]), (400, -32700))
        self.assertFalse(self.capture.connections or self.capture.calls)
        valid = await self.client.post("/mcp", json=old)
        self.assertEqual(valid.json()["result"]["protocolVersion"], "2025-11-25")
        self.assertEqual(len(self.capture.connections), 1)

    @with_fixture
    async def test_boundaries_between_eras_without_replaying_results(self):
        query = {"query": "common", "limit": 1}
        refs, correlations = [], set()
        for index in range(3):
            headers, body = modern(name="search_knowledge", args=query)
            if index == 1:
                headers = {"MCP-Protocol-Version": "2025-11-25"}
                del body["params"]["_meta"]
            reply = (await self.client.post("/mcp", headers=headers, json=body)).json()
            value = reply["result"]["structuredContent"]
            refs.append(value["data"]["items"][0]["canonical_ref"])
            correlations.add(value["correlation_id"])
            query["cursor"] = value["page"]["next_cursor"]
        self.assertEqual(len(set(refs)), 3)
        self.assertEqual(len(correlations), 3)
        self.assertIsNone(query["cursor"])
        self.assertEqual(len(self.capture.calls), 3)
        headers, body = modern(name="search_knowledge", args={**query, "cursor": "invalid"})
        reply = (await self.client.post("/mcp", headers=headers, json=body)).json()["result"]
        self.assertTrue(reply["isError"])
        self.assertIn("cursor is stale", reply["content"][0]["text"])
        headers, body = modern(name="get_knowledge_object", args={"canonical_ref": " " + REF + " "})
        result = (await self.client.post("/mcp", headers=headers, json=body)).json()["result"]
        self.assertEqual(result["structuredContent"]["data"]["canonical_ref"], REF)

    @with_fixture
    async def test_changed_snapshot_requires_fresh_app(self):
        h, body = modern()
        first = await self.client.post("/mcp", headers=h, json=body)
        self.assertFalse(first.json()["result"].get("isError"))
        st = self.db.stat()
        os.utime(self.db, ns=(st.st_atime_ns, st.st_mtime_ns + 1_000_000_000))
        response = await self.client.post("/mcp", headers=h, json=body)
        self.assertTrue(response.json()["result"]["isError"])
        self.assertNotIn(str(self.db), response.text)
        self.assertEqual(len(self.capture.calls), 1)

    async def test_four_readers_are_reused_cancelled_and_closed_on_own_thread(self):
        entered, unblock = threading.Barrier(5), threading.Event()
        opened, closed = [], []
        original_create, original_close = BaseKnowledgeQueryService.create, BaseKnowledgeQueryService.close
        original_version = BaseKnowledgeQueryService.get_knowledge_version

        def create(**kwargs):
            core = original_create(**kwargs)
            opened.append((id(core), threading.get_ident()))
            return core

        def close(core):
            closed.append((id(core), threading.get_ident()))
            original_close(core)

        def wait(core, **kwargs):
            entered.wait(5)
            unblock.wait(5)
            return original_version(core, **kwargs)

        with patch.object(BaseKnowledgeQueryService, "create", side_effect=create), \
                patch.object(BaseKnowledgeQueryService, "close", close):
            await self.pool.run(None, {}, None)
            self.assertEqual(len(opened), 1)
            with patch.object(BaseKnowledgeQueryService, "get_knowledge_version", wait):
                tasks = [asyncio.create_task(self.pool.run(TOOL, {}, None)) for _ in range(4)]
                try:
                    await asyncio.to_thread(entered.wait, 5)
                    tasks[0].cancel()
                    with self.assertRaises(asyncio.CancelledError):
                        await tasks[0]
                    # Even a cancelled request occupies its worker until SQL has stopped.
                    with self.assertRaises(TimeoutError):
                        await asyncio.wait_for(self.pool.run(TOOL, {}, None), .05)
                finally:
                    unblock.set()
                await asyncio.gather(*tasks[1:])
            values = [await self.pool.run(TOOL, {}, None) for _ in range(5)]
            self.assertEqual(len({v["correlation_id"] for v in values}), len(values))
            self.pool.close()
            self.assertEqual(len(opened), 4)
            self.assertCountEqual(opened, closed)
            with self.assertRaises(RuntimeError):
                await self.pool.run(TOOL, {}, None)

    @with_fixture
    async def test_mislabeled_bytes_and_substituted_object_are_not_delivered(self):
        fixture = VisualFixture()
        client = await self.connect(fixture)
        h, b = modern(name="get_knowledge_object", args={"canonical_ref": REF, "include_visual": True})
        fixture.raw = png(512)
        fixture.mime = "image/jpeg"
        wrong = (await client.post("/mcp", headers=h, json=b)).json()["result"]
        self.assertTrue(wrong["isError"])
        self.assertNotIn("structuredContent", wrong)
        fixture.mime = "image/png"
        fixture.read_visual_asset = lambda **_: ("image/png", png(511) + b"x")
        wrong = (await client.post("/mcp", headers=h, json=b)).json()["result"]
        self.assertTrue(wrong["isError"])
        previous = fixture.get_knowledge_object
        def other(**fields):
            value = previous(**fields)
            value["data"]["canonical_ref"] = "fixture://objects/public-b"
            value["data"]["content_asset_links"]["visual"]["owner_ref"] = value["data"]["canonical_ref"]
            return value
        fixture.get_knowledge_object = other
        with patch.object(fixture, "read_visual_asset") as reader:
            wrong = (await client.post("/mcp", headers=h, json=b)).json()["result"]
            self.assertTrue(wrong["isError"])
            reader.assert_not_called()

    @with_fixture
    async def test_independent_text_and_total_wire_caps_in_both_eras(self):
        class Padded(VisualFixture):
            size = 0

            def get_knowledge_object(self, **fields):
                value = super().get_knowledge_object(**fields)
                value["data"]["padding"] = "a" * self.size
                return value

        fixture = Padded()
        client = await self.connect(fixture)
        for legacy in (False, True):
            h, b = modern(name="get_knowledge_object", args={"canonical_ref": REF, "include_visual": True})
            if legacy:
                h = {"MCP-Protocol-Version": "2025-11-25"}
                del b["params"]["_meta"]
            for size in (786432, MAX_NATIVE_VISUAL_BYTES):
                fixture.raw, fixture.size = png(size), 0
                initial = await client.post("/mcp", headers=h, json=b)
                envelope = initial.json()
                encoded = envelope["result"]["content"][1].pop("data")
                self.assertEqual(base64.b64decode(encoded, validate=True), fixture.raw)
                text_bytes = len(json.dumps(envelope, ensure_ascii=not legacy, separators=(",", ":")).encode())
                if size < MAX_NATIVE_VISUAL_BYTES:
                    fixture.size = MAX_RESPONSE_BYTES - text_bytes
                else:
                    fixture.size = MAX_NATIVE_IMAGE_RESPONSE_BYTES - len(initial.content)
                accepted = await client.post("/mcp", headers=h, json=b)
                self.assertEqual(accepted.status_code, 200, (legacy, size, fixture.size, text_bytes, len(initial.content)))
                self.assertEqual(len(accepted.content), len(initial.content) + fixture.size)
                self.assertEqual(len(accepted.json()["result"]["content"]), 2)
                fixture.size += 1
                refused = await client.post("/mcp", headers=h, json=b)
                self.assertEqual((refused.status_code, refused.json()), (500, {"error": "RESPONSE_TOO_LARGE"}))


del _Fixture  # avoid re-running the separate 0.4.3 suite on discovery

if __name__ == "__main__":
    unittest.main()
