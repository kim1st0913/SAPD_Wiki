"""Candidate-only ASGI checks. Run with the isolated 2.3.0 interpreter."""

import asyncio
import base64
from contextlib import AsyncExitStack
from functools import wraps
from hashlib import sha256
import json
from pathlib import Path
import struct
import sys
import tempfile
from types import SimpleNamespace
import unittest
import zlib

import httpx
from mcp.shared.inbound import encode_header_value
import mcp_types as types

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from sapd_wiki.local_mcp.core_adapter import CoreKnowledgeServiceAdapter
from sapd_wiki.local_mcp.dev_fixture import create_dev_formal_base
from sapd_wiki.local_mcp.sdk2_adapter import (
    DualProtocolTransport, IsolatedQueryPool, MODERN, build_candidate_app,
)
from sapd_wiki.local_mcp.visual_limits import MAX_NATIVE_IMAGE_RESPONSE_BYTES

HOST = "127.0.0.1:43581"
ORIGIN = "http://" + HOST
REF = "fixture://objects/public-a"
TOOL = "get_knowledge_version"


def modern(method="tools/call", args=None, name=TOOL, version=MODERN):
    meta = {types.PROTOCOL_VERSION_META_KEY: version, types.CLIENT_CAPABILITIES_META_KEY: {}}
    body = {"jsonrpc": "2.0", "id": "query-1", "method": method, "params": {"_meta": meta}}
    headers = {"MCP-Protocol-Version": version, "Mcp-Method": method}
    if method == "tools/call":
        body["params"].update(name=name, arguments=args or {})
        headers["Mcp-Name"] = name
    return headers, body


class Capture:
    def __init__(self):
        self.calls, self.connections = [], []

    def record(self, event):
        self.calls.append((event.event_type, event.result_code))

    def save_observed_connection(self, **data):
        self.connections.append(data)
        return "test"


def with_fixture(test):
    @wraps(test)
    async def run(self):
        async with AsyncExitStack() as self.stack:
            self.client = await self.connect(self.pool)
            await test(self)
    return run


class ProtocolTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.db = create_dev_formal_base(Path(temp.name) / "base")
        self.pool = IsolatedQueryPool(self.db)
        self.addCleanup(self.pool.close)
        self.capture = Capture()

    async def connect(self, service):
        app = build_candidate_app(service=service, canonical_host=HOST, canonical_origin=ORIGIN,
                                  connection_store=self.capture, audit=self.capture)
        await self.stack.enter_async_context(app.router.lifespan_context(app))
        return await self.stack.enter_async_context(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url=ORIGIN, trust_env=False,
            headers={"Accept": "application/json, text/event-stream"}))

    @with_fixture
    async def test_both_eras_with_no_implicit_identity(self):
        h, b = modern()
        b["id"] = "长" * 500
        r = await self.client.post("/mcp", headers=h, json=b)
        self.assertEqual(r.json()["id"], b["id"])
        self.assertEqual(r.json()["result"]["resultType"], "complete")
        self.assertFalse(self.capture.connections)
        h, b = modern("server/discover")
        discovery = (await self.client.post("/mcp", headers=h, json=b)).json()["result"]
        self.assertIn(MODERN, discovery["supportedVersions"])
        self.assertEqual((discovery["cacheScope"], discovery["ttlMs"]), ("private", 0))
        self.assertEqual(set(discovery["capabilities"]), {"tools"})
        for revision in ("2024-11-05", "2025-03-26", "2025-06-18", "2025-11-25"):
            data = {"jsonrpc": "2.0", "id": 5, "method": "initialize",
                    "params": {"protocolVersion": revision, "capabilities": {},
                               "clientInfo": {"name": "fixture", "version": "1"}}}
            result = (await self.client.post("/mcp", json=data)).json()["result"]
            self.assertEqual(result["protocolVersion"], revision)
            self.assertEqual(self.capture.connections[-1]["protocol_version"], revision)
            listed = await self.client.post("/mcp", headers={"MCP-Protocol-Version": revision},
                                            json={"jsonrpc": "2.0", "id": 6, "method": "tools/list"})
            self.assertEqual(len(listed.json()["result"]["tools"]), 5)
        data["params"]["capabilities"] = "bad"
        self.assertIn("error", (await self.client.post("/mcp", json=data)).json())
        self.assertEqual(len(self.capture.connections), 4)
        _, b = modern()
        b["params"]["_meta"] = {"trace": "legacy-opaque"}
        self.assertIn("structuredContent", (await self.client.post("/mcp", json=b)).json()["result"])

    @with_fixture
    async def test_no_cross_era_downgrade_and_no_execution_for_invalid_arguments(self):
        for name, replacement in (
            ("Mcp-Method", "tools/Call"), ("Mcp-Method", None), ("Mcp-Name", "other"),
            ("Mcp-Name", None), ("MCP-Protocol-Version", None), ("MCP-Protocol-Version", "2025-11-25"),
        ):
            h, b = modern()
            if replacement:
                h[name] = replacement
            else:
                del h[name]
            r = await self.client.post("/mcp", headers=h, json=b)
            self.assertEqual((r.status_code, r.json()["error"]["code"]), (400, -32020))
        h, b = modern()
        r = await self.client.post("/mcp", headers=[*h.items(), ("mcp-name", TOOL)], json=b)
        self.assertEqual((r.status_code, r.json()["error"]["code"]), (400, -32020))
        r = await self.client.post("/mcp", headers=h,
                                   content=json.dumps(b).replace('"params":', '"params":{},"params":'))
        self.assertEqual((r.status_code, r.json()["error"]["code"]), (400, -32600))
        del b["params"]["_meta"][types.CLIENT_CAPABILITIES_META_KEY]
        r = await self.client.post("/mcp", headers=h, json=b)
        self.assertEqual((r.status_code, r.json()["error"]["code"]), (400, -32602))
        for method, rev, expected in [("probe/missing", MODERN, (404, -32601)),
                                      ("server/discover", "2099-01-01", (400, -32022))]:
            h, b = modern(method, version=rev)
            r = await self.client.post("/mcp", headers=h, json=b)
            self.assertEqual((r.status_code, r.json()["error"]["code"]), expected)
            if rev != MODERN:
                self.assertEqual(r.json()["error"]["data"]["requested"], rev)
                self.assertIn(MODERN, r.json()["error"]["data"]["supported"])
        for tool, args in ((TOOL, {"rogue": "private-marker"}),
                           ("get_knowledge_object", {"name": "x", "canonical_ref": REF}),
                           ("get_source_evidence", {"canonical_ref": REF, "include_excerpt": True}),
                           ("search_knowledge", {"query": "a", "limit": True})):
            h, b = modern(name=tool, args=args)
            r = await self.client.post("/mcp", headers=h, json=b)
            self.assertTrue(r.json()["result"]["isError"])
            self.assertNotIn("private-marker", r.text)
        self.assertFalse(self.capture.calls)
        self.assertFalse(self.capture.connections)

    @with_fixture
    async def test_transport_limits_and_origin(self):
        h, b = modern()
        for headers, status in (({"Host": "localhost:43581"}, 421), ({"Origin": "https://example.invalid"}, 403),
                                ({"X-Oversize": "x" * 8192}, 431), ({"Accept": "text/event-stream"}, 406)):
            r = await self.client.post("/mcp", headers={**h, **headers}, json=b)
            self.assertEqual(r.status_code, status)
        self.assertEqual((await self.client.post("/mcp", headers=h, content=b"x" * 32769)).status_code, 413)
        for method in ("GET", "DELETE"):
            r = await self.client.request(method, "/mcp")
            self.assertEqual((r.status_code, r.headers["allow"]), (405, "POST"))
        self.assertFalse(self.capture.calls)
        h["Mcp-Name"] = encode_header_value(TOOL)
        b["id"] = "汉" * 10000
        r = await self.client.post("/mcp", headers=h, json=b)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["id"], b["id"])

    @with_fixture
    async def test_valid_png_boundaries_missing_and_mismatched_owner(self):
        fixture = VisualFixture()
        client = await self.connect(fixture)
        for size in (786431, 786432, 786433, 1012167, 1048575, 1048576, 1048577):
            fixture.raw = png(size)
            reads = fixture.reads
            h, b = modern(name="get_knowledge_object", args={"canonical_ref": REF, "include_visual": True})
            response = await client.post("/mcp", json=b, headers=h)
            result = response.json()["result"]
            self.assertFalse(result.get("isError"), result["content"][0]["text"])
            self.assertEqual(result["structuredContent"]["data"]["canonical_ref"], REF)
            self.assertLessEqual(len(response.content), MAX_NATIVE_IMAGE_RESPONSE_BYTES)
            if size > 1048576:
                self.assertEqual(len(result["content"]), 1)
                self.assertIn("超过原生预览预算", result["content"][0]["text"])
                self.assertEqual(fixture.reads, reads)
            else:
                self.assertEqual(len(result["content"]), 2)
                self.assertEqual(base64.b64decode(result["content"][1]["data"]), fixture.raw)
                self.assertEqual(fixture.reads, reads + 1)
        fixture.raw = png(1024)
        b["params"]["arguments"].pop("include_visual")
        reads = fixture.reads
        self.assertEqual(len((await client.post("/mcp", json=b, headers=h)).json()["result"]["content"]), 1)
        self.assertEqual(fixture.reads, reads)
        b["params"]["arguments"]["include_visual"] = True
        fixture.owner = "fixture://objects/public-b"
        self.assertTrue((await client.post("/mcp", json=b, headers=h)).json()["result"]["isError"])
        self.assertEqual(fixture.reads, reads)
        fixture.owner = REF
        fixture.mime = "text/html"
        self.assertTrue((await client.post("/mcp", json=b, headers=h)).json()["result"]["isError"])
        self.assertEqual(fixture.reads, reads)
        fixture.mime = "image/png"
        fixture.corrupt = True
        mismatch = (await client.post("/mcp", json=b, headers=h)).json()["result"]
        self.assertTrue(mismatch["isError"])
        self.assertNotIn("structuredContent", mismatch)
        self.assertEqual(fixture.reads, reads + 1)

    @with_fixture
    async def test_final_envelope_including_actual_id_uses_wire_budget(self):
        h, b = modern()
        # Keep a valid JSON-RPC request under 32 KiB. The full real id still
        # counts against the 64 KiB response, in addition to the body.
        b["id"] = "a" * 30000

        class Large:
            def get_knowledge_version(self):
                return {"contract_version": "sapd-mcp-tools-v1", "source_channel": "sapd_wiki",
                        "knowledge_version": "v", "policy_version": "p", "identity_version": "i",
                        "grant_version": "g", "content_trust": "untrusted_reference", "warnings": [],
                        "correlation_id": "budget", "data": {"text": "x" * 20000},
                        "page": {"has_more": False, "next_cursor": None}}

        client = await self.connect(Large())
        result = await client.post("/mcp", headers=h, json=b)
        self.assertEqual((result.status_code, result.json()["error"]), (500, "RESPONSE_TOO_LARGE"))
        b["id"] = 0
        result = await client.post("/mcp", headers=h, json=b)
        self.assertEqual((result.status_code, result.json()["id"]), (200, 0))

    @with_fixture
    async def test_modern_disconnect_releases_capacity_without_a_second_response(self):
        entered = asyncio.Event()
        resource_released = asyncio.Event()

        async def slow(scope, receive, send):
            await receive()
            try:
                entered.set()
                await asyncio.sleep(3)
            finally:
                resource_released.set()

        app = DualProtocolTransport(slow, canonical_host=HOST, canonical_origin=ORIGIN,
                                    concurrent_requests=1, timeout_seconds=.5)
        h, b = modern()
        queue = asyncio.Queue()
        await queue.put({"type": "http.request", "body": json.dumps(b).encode()})
        scope = {"type": "http", "path": "/mcp", "scheme": "http", "method": "POST",
                 "headers": [(k.lower().encode(), v.encode()) for k, v in {**h, "Host": HOST}.items()]}
        sent = []

        async def send(frame):
            sent.append(frame)

        task = asyncio.create_task(app(scope, queue.get, send))
        await asyncio.wait_for(entered.wait(), 2)
        await queue.put({"type": "http.disconnect"})
        await asyncio.wait_for(task, 1)
        self.assertTrue(resource_released.is_set())
        self.assertFalse(sent)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=ORIGIN) as http:
            response = await http.post("/mcp", headers=h, json=b)
            self.assertEqual(response.status_code, 504)


def png(size):
    """A valid one-pixel PNG padded with a private ancillary chunk."""
    def chunk(kind, raw):
        return struct.pack(">I", len(raw)) + kind + raw + struct.pack(">I", zlib.crc32(kind + raw))
    header = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0))
    pixels = b"\0\x12\x34\x56"
    end = chunk(b"IDAT", zlib.compress(pixels)) + chunk(b"IEND", b"")
    return header + chunk(b"saPd", b"x" * (size - len(header) - len(end) - 12)) + end


class VisualFixture:
    owner, mime, reads, corrupt = REF, "image/png", 0, False

    def __init__(self):
        repository = SimpleNamespace(content_assets=self)
        self.read_visual_asset = CoreKnowledgeServiceAdapter(SimpleNamespace(repository=repository)).read_visual_asset

    def get_knowledge_object(self, canonical_ref):
        assert canonical_ref == REF
        visual = self.asset_for_owner()
        return {"contract_version": "sapd-mcp-tools-v1", "source_channel": "sapd_wiki",
                "knowledge_version": "v", "policy_version": "p", "identity_version": "i", "grant_version": "g",
                "content_trust": "untrusted_reference", "warnings": [], "correlation_id": "image-test",
                "data": {"canonical_ref": REF, "content_asset_links": {"visual": visual}},
                "page": {"has_more": False, "next_cursor": None}}

    def asset_for_owner(self, **kwargs):
        return {"owner_ref": self.owner, "asset_role": "page-preview", "mime_type": self.mime,
                "byte_count": len(self.raw), "asset_hash": sha256(self.raw).hexdigest()}

    def stream_asset(self, asset_hash, stream, byte_range):
        self.reads += 1
        stream.write(b"x" * len(self.raw) if self.corrupt else self.raw)


if __name__ == "__main__":
    unittest.main()
