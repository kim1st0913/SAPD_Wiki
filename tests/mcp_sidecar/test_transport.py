from __future__ import annotations

import asyncio
import base64
import unittest

import httpx

from sapd_wiki.local_mcp.transport import (
    PROTOCOL_VERSION,
    TransportContractMiddleware,
    build_transport_app,
)
from sapd_wiki.local_mcp.visual_limits import (
    MAX_NATIVE_IMAGE_RESPONSE_BYTES,
    MAX_NATIVE_VISUAL_BYTES,
)


class FakeKnowledgeService:
    @staticmethod
    def result(items: list[object] | None = None) -> dict[str, object]:
        return {
            "contract_version": "sapd-mcp-tools-v1",
            "source_channel": "sapd_wiki",
            "knowledge_version": "knowledge-v1",
            "policy_version": "policy-v1",
            "identity_version": "identity-v1",
            "grant_version": "grant-v1",
            "content_trust": "untrusted_reference",
            "data": {"items": items or []},
            "page": {"next_cursor": None, "has_more": False},
            "warnings": [],
            "correlation_id": "correlation-1",
        }

    def search_knowledge(self, **kwargs: object) -> dict[str, object]:
        payload = self.result([{
            "display_name": kwargs["query"], "canonical_ref": "fixture://search/1",
            "object_type": "fixture", "status": "active",
        }])
        payload["data"]["total_count"] = 1
        return payload

    def get_knowledge_object(self, **kwargs: object) -> dict[str, object]:
        return self.result([{"canonical_ref": kwargs["canonical_ref"]}])

    def get_related_knowledge(self, **kwargs: object) -> dict[str, object]:
        payload = self.result()
        if kwargs.get("view") != "business":
            payload["data"].update(
                projection="related_object", total_count=0, returned_count=0, coverage="full",
                relation_summary={"relation_type_counts": [], "related_object_count": 0},
                framework_summary=[],
            )
            return payload
        relation = {"direction": "incoming", "relation_scope": "via_focus",
                    "relation_type": "supports_focus"}
        path = {**relation, "relation_ref": "fixture://relation/1", "relation_owner": "fixture",
                "confidence": "exact", "via_focus_refs": [
                    "fixture://focus/identity", "fixture://focus/authentication"]}
        payload["data"] = {
            "projection": "business_objects", "pagination_unit": "business_object",
            "page_limit": 60, "coverage": "full",
            "anchor": {"canonical_ref": "fixture://anchor", "object_type": "capability",
                       "name": "锚点", "definition": "测试能力"},
            "query_context": {"canonical_ref": "fixture://anchor", "knowledge_version": "knowledge-v1"},
            "items": [
                {
                    "category": "安全服务",
                    "canonical_ref": "fixture://services/identity",
                    "name": "身份管理服务", "object_type": "security_technical_service", "code": "S1",
                    "relationship_path_count": 1,
                    "associations": [
                        {
                            **relation, "paths": [path],
                            "focus_refs": ["fixture://focus/identity"],
                            "focus_codes": [],
                            "meaning": "经所列关注点支撑锚点",
                        },
                        {
                            **relation, "paths": [path],
                            "focus_refs": ["fixture://focus/authentication"],
                            "focus_codes": [],
                            "meaning": "经所列关注点支撑锚点",
                        }
                    ],
                }
            ],
            "definitions": [
                {
                    "canonical_ref": "fixture://focus/identity",
                    "object_type": "capability_focus", "definition": "合成关注点",
                    "code": "T-AS.IA-01",
                    "name": "身份生命周期管理",
                },
                {
                    "canonical_ref": "fixture://focus/authentication",
                    "object_type": "capability_focus", "definition": "合成关注点",
                    "code": "T-AS.IA-02",
                    "name": "访问身份认证",
                },
            ],
            "total_count": 1,
            "returned_count": 1,
            "returned_path_count": 1,
            "business_summary": {"business_object_count": 1, "relationship_path_count": 1,
                                 "category_counts": [{"category": "安全服务", "object_count": 1,
                                                      "relationship_path_count": 1}]},
            "relation_summary": {"relation_type_counts": [{"relation_type": "supports_focus", "count": 1}],
                                 "related_object_count": 1},
            "framework_summary": [],
        }
        return payload

    def get_source_evidence(self, **_kwargs: object) -> dict[str, object]:
        return self.result()

    def get_knowledge_version(self) -> dict[str, object]:
        return self.result()


class LargeDetailKnowledgeService(FakeKnowledgeService):
    def __init__(
        self,
        *,
        description_chars: int,
        include_visual: bool = False,
        visual_byte_count: int = 8,
    ) -> None:
        self.description = "身份治理" * (description_chars // 4)
        self.include_visual = include_visual
        self.visual_bytes = b"\x89PNG\r\n\x1a\n" + b"x" * (visual_byte_count - 8)
        self.visual_read_count = 0

    def get_knowledge_object(self, **kwargs: object) -> dict[str, object]:
        canonical_ref = str(kwargs.get("canonical_ref") or "base:fixture:detail")
        data: dict[str, object] = {
            "canonical_ref": canonical_ref,
            "display_name": "Synthetic detail",
            "description": self.description,
        }
        if self.include_visual:
            data["content_asset_links"] = {
                "visual": {
                    "owner_ref": canonical_ref,
                    "asset_role": "page-preview",
                    "asset_hash": "a" * 64,
                    "mime_type": "image/png",
                    "byte_count": len(self.visual_bytes),
                }
            }
        payload = self.result()
        payload["data"] = data
        return payload

    def read_visual_asset(
        self,
        *,
        owner_ref: str,
        asset_role: str,
        asset_hash: str,
    ) -> tuple[str, bytes]:
        del owner_ref, asset_role, asset_hash
        self.visual_read_count += 1
        return "image/png", self.visual_bytes


class TransportTests(unittest.TestCase):
    def setUp(self) -> None:
        self.app = build_transport_app(
            service=FakeKnowledgeService(),
            canonical_host="127.0.0.1:28775",
            canonical_origin="http://127.0.0.1:28775",
        )

    async def assert_retired_routes_absent(self, client: httpx.AsyncClient) -> None:
        for method, path in (
            ("GET", "/.well-known/oauth-authorization-server"),
            ("GET", "/.well-known/oauth-protected-resource/mcp"),
            ("GET", "/oauth/authorize"), ("POST", "/oauth/token"),
            ("POST", "/oauth/register"), ("POST", "/oauth/revoke"),
            ("POST", "/register"), ("POST", "/token"), ("GET", "/authorize"),
        ):
            with self.subTest(method=method, path=path):
                response = await client.request(method, path)
                self.assertEqual(response.status_code, 404)
                self.assertNotIn("location", response.headers)
                self.assertNotIn("www-authenticate", response.headers)
                self.assertNotIn("access_token", response.text)

    async def exercise_profile(self) -> None:
        async with self.app.router.lifespan_context(self.app):
            transport = httpx.ASGITransport(app=self.app)
            async with httpx.AsyncClient(
                transport=transport,
                base_url="http://127.0.0.1:28775",
            ) as client:
                await self.assert_retired_routes_absent(client)
                headers = {
                    "Accept": "application/json",
                    "MCP-Protocol-Version": PROTOCOL_VERSION,
                    "Origin": "http://127.0.0.1:28775",
                }
                initialized = await client.post(
                    "/mcp",
                    headers=headers,
                    json={
                        "jsonrpc": "2.0",
                        "id": 1,
                        "method": "initialize",
                        "params": {
                            "protocolVersion": PROTOCOL_VERSION,
                            "capabilities": {},
                            "clientInfo": {
                                "name": "fixture-client",
                                "version": "1.0",
                            },
                        },
                    },
                )
                self.assertEqual(initialized.status_code, 200, initialized.text)
                self.assertEqual(
                    initialized.json()["result"]["protocolVersion"],
                    PROTOCOL_VERSION,
                )
                self.assertNotIn("mcp-session-id", initialized.headers)
                self.assertEqual(
                    initialized.headers["content-type"].split(";")[0],
                    "application/json",
                )
                listed = await client.post(
                    "/mcp",
                    headers=headers,
                    json={
                        "jsonrpc": "2.0",
                        "id": 2,
                        "method": "tools/list",
                        "params": {},
                    },
                )
                self.assertEqual(listed.status_code, 200, listed.text)
                tools = listed.json()["result"]["tools"]
                self.assertEqual(len(tools), 5)
                self.assertTrue(
                    all(
                        tool["inputSchema"]["additionalProperties"] is False
                        for tool in tools
                    )
                )
                self.assertTrue(
                    all(tool["annotations"]["readOnlyHint"] is True for tool in tools)
                )
                related_schema = next(
                    tool["inputSchema"]
                    for tool in tools
                    if tool["name"] == "get_related_knowledge"
                )
                self.assertEqual(
                    related_schema["properties"]["view"]["default"], "relations"
                )
                called = await client.post(
                    "/mcp",
                    headers=headers,
                    json={
                        "jsonrpc": "2.0",
                        "id": 3,
                        "method": "tools/call",
                        "params": {
                            "name": "search_knowledge",
                            "arguments": {"query": "Synthetic"},
                        },
                    },
                )
                self.assertEqual(called.status_code, 200, called.text)
                result = called.json()["result"]
                self.assertFalse(result["isError"])
                self.assertEqual(
                    result["structuredContent"]["data"]["items"][0][
                        "display_name"
                    ],
                    "Synthetic",
                )
                legacy_related = await client.post(
                    "/mcp",
                    headers=headers,
                    json={
                        "jsonrpc": "2.0",
                        "id": 5,
                        "method": "tools/call",
                        "params": {
                            "name": "get_related_knowledge",
                            "arguments": {"canonical_ref": "fixture://anchor"},
                        },
                    },
                )
                legacy_result = legacy_related.json()["result"]
                self.assertIn("完整关系页", legacy_result["content"][0]["text"])
                business_related = await client.post(
                    "/mcp",
                    headers=headers,
                    json={
                        "jsonrpc": "2.0",
                        "id": 6,
                        "method": "tools/call",
                        "params": {
                            "name": "get_related_knowledge",
                            "arguments": {
                                "canonical_ref": "fixture://anchor",
                                "view": "business",
                            },
                        },
                    },
                )
                business_result = business_related.json()["result"]
                self.assertFalse(business_result["isError"], business_result)
                self.assertIn(
                    "| 类别 | 对象 | 对应关注点及关联含义 |",
                    business_result["content"][0]["text"],
                )
                business_text = business_result["content"][0]["text"]
                self.assertIn(
                    "身份生命周期管理、访问身份认证：经所列关注点支撑锚点",
                    business_text,
                )
                self.assertEqual(
                    business_text.count("经所列关注点支撑锚点"), 1
                )
                self.assertEqual(
                    business_result["structuredContent"]["data"]["returned_path_count"],
                    1,
                )
                extra_argument = await client.post(
                    "/mcp",
                    headers=headers,
                    json={
                        "jsonrpc": "2.0",
                        "id": 4,
                        "method": "tools/call",
                        "params": {
                            "name": "search_knowledge",
                            "arguments": {
                                "query": "Synthetic",
                                "unexpected": True,
                            },
                        },
                    },
                )
                self.assertEqual(extra_argument.status_code, 200)
                self.assertTrue(extra_argument.json()["result"]["isError"])
                notification = await client.post(
                    "/mcp",
                    headers=headers,
                    json={
                        "jsonrpc": "2.0",
                        "method": "notifications/initialized",
                    },
                )
                self.assertEqual(notification.status_code, 202)
                self.assertEqual(await notification.aread(), b"")
                self.assertEqual(
                    (await client.get("/mcp", headers=headers)).status_code,
                    405,
                )
                self.assertEqual(
                    (await client.delete("/mcp", headers=headers)).status_code,
                    405,
                )

    def test_stateless_json_fastmcp_profile_and_five_tools(self) -> None:
        asyncio.run(self.exercise_profile())

    async def exercise_security(self) -> None:
        async with self.app.router.lifespan_context(self.app):
            transport = httpx.ASGITransport(app=self.app)
            async with httpx.AsyncClient(
                transport=transport,
                base_url="http://127.0.0.1:28775",
            ) as client:
                payload = {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/list",
                    "params": {},
                }
                anonymous = await client.post(
                    "/mcp",
                    headers={"Accept": "application/json"},
                    json=payload,
                )
                self.assertEqual(anonymous.status_code, 200)
                self.assertEqual(len(anonymous.json()["result"]["tools"]), 5)
                self.assertNotIn("www-authenticate", anonymous.headers)
                self.assertNotIn("set-cookie", anonymous.headers)
                self.assertNotIn("mcp-session-id", anonymous.headers)
                self.assertNotIn("resource_metadata", anonymous.text)
                self.assertFalse(hasattr(self.app.state, "oauth_provider"))
                oversized_headers = await client.post(
                    "/mcp", headers={"X-Oversize": "x" * 8192}, json=payload
                )
                self.assertEqual(oversized_headers.status_code, 431)
                wrong_host = await client.post(
                    "/mcp",
                    headers={
                        "Host": "localhost:28775",
                        "Accept": "application/json",
                    },
                    json=payload,
                )
                self.assertEqual(wrong_host.status_code, 421)
                wrong_origin = await client.post(
                    "/mcp",
                    headers={
                        "Origin": "https://localhost:28775",
                        "Accept": "application/json",
                    },
                    json=payload,
                )
                self.assertEqual(wrong_origin.status_code, 403)
                wrong_protocol = await client.post(
                    "/mcp",
                    headers={
                        "Accept": "application/json",
                        "MCP-Protocol-Version": "2099-01-01",
                    },
                    json=payload,
                )
                self.assertEqual(wrong_protocol.status_code, 400)
                compatible_protocol = await client.post(
                    "/mcp",
                    headers={
                        "Accept": "application/json",
                        "MCP-Protocol-Version": "2025-06-18",
                    },
                    json=payload,
                )
                self.assertEqual(compatible_protocol.status_code, 200)
                self.assertEqual(compatible_protocol.json()["result"], anonymous.json()["result"])
                self.assertNotIn("www-authenticate", compatible_protocol.headers)
                too_large = await client.post(
                    "/mcp",
                    headers={"Accept": "application/json"},
                    content=b"x" * 32769,
                )
                self.assertEqual(too_large.status_code, 413)
                sse = await client.post(
                    "/mcp",
                    headers={"Accept": "text/event-stream"},
                    json=payload,
                )
                self.assertEqual(sse.status_code, 406)

            retired_transport = httpx.ASGITransport(app=self.app)
            async with httpx.AsyncClient(
                transport=retired_transport,
                base_url="https://127.0.0.1:28775",
            ) as retired:
                response = await retired.get(
                    "/.well-known/oauth-authorization-server"
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json()["error"], "LOOPBACK_HTTP_REQUIRED")
                request = await retired.post("/mcp", json=payload)
                self.assertEqual(request.status_code, 400)
                self.assertEqual(request.json()["error"], "LOOPBACK_HTTP_REQUIRED")

    def test_host_origin_tls_protocol_and_limits_fail_closed(self) -> None:
        asyncio.run(self.exercise_security())

    async def exercise_response_limit(self) -> None:
        async def oversized_app(
            _scope: object,
            _receive: object,
            send: object,
        ) -> None:
            await send(
                {
                    "type": "http.response.start",
                    "status": 200,
                    "headers": [(b"content-type", b"application/json")],
                }
            )
            await send(
                {
                    "type": "http.response.body",
                    "body": b"x" * 65537,
                    "more_body": False,
                }
            )

        app = TransportContractMiddleware(
            oversized_app,
            canonical_host="127.0.0.1:28775",
            canonical_origin="http://127.0.0.1:28775",
        )
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport,
            base_url="http://127.0.0.1:28775",
        ) as client:
            response = await client.post(
                "/mcp",
                headers={"Accept": "application/json"},
                json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"},
            )
        self.assertEqual(response.status_code, 500)
        self.assertEqual(response.json()["error"], "RESPONSE_TOO_LARGE")
        self.assertLess(len(response.content), 65536)

    def test_response_larger_than_64_kib_fails_before_start(self) -> None:
        asyncio.run(self.exercise_response_limit())

    async def exercise_detail_wire_budget(self) -> None:
        async def call_detail(
            service: LargeDetailKnowledgeService,
            *,
            include_visual: bool,
        ) -> httpx.Response:
            app = build_transport_app(
                service=service,
                canonical_host="127.0.0.1:28775",
                canonical_origin="http://127.0.0.1:28775",
            )
            async with app.router.lifespan_context(app):
                transport = httpx.ASGITransport(app=app)
                async with httpx.AsyncClient(
                    transport=transport,
                    base_url="http://127.0.0.1:28775",
                ) as client:
                    headers = {
                        "Accept": "application/json",
                        "MCP-Protocol-Version": PROTOCOL_VERSION,
                        "Origin": "http://127.0.0.1:28775",
                    }
                    return await client.post(
                        "/mcp",
                        headers=headers,
                        json={
                            "jsonrpc": "2.0",
                            "id": 2,
                            "method": "tools/call",
                            "params": {
                                "name": "get_knowledge_object",
                                "arguments": {
                                    "canonical_ref": "base:fixture:detail",
                                    "include_visual": include_visual,
                                },
                            },
                        },
                    )

        long_response = await call_detail(
            LargeDetailKnowledgeService(description_chars=12_000),
            include_visual=False,
        )
        self.assertEqual(long_response.status_code, 200, long_response.text)
        self.assertLess(len(long_response.content), 65_536)
        long_result = long_response.json()["result"]
        self.assertFalse(long_result["isError"], long_result)
        self.assertEqual(len(long_result["content"]), 1)
        self.assertEqual(long_result["content"][0]["type"], "text")
        self.assertIn("structuredContent", long_result["content"][0]["text"])
        self.assertEqual(
            len(long_result["structuredContent"]["data"]["description"]), 12_000
        )

        visual_response = await call_detail(
            LargeDetailKnowledgeService(description_chars=1_000, include_visual=True),
            include_visual=True,
        )
        self.assertEqual(visual_response.status_code, 200, visual_response.text)
        self.assertLess(len(visual_response.content), 65_536)
        visual_result = visual_response.json()["result"]
        self.assertFalse(visual_result["isError"], visual_result)
        self.assertEqual(
            [block["type"] for block in visual_result["content"]],
            ["text", "image"],
        )
        self.assertEqual(
            len(visual_result["structuredContent"]["data"]["description"]), 1_000
        )

        page028_service = LargeDetailKnowledgeService(
            description_chars=1_000,
            include_visual=True,
            visual_byte_count=1_012_167,
        )
        page028_response = await call_detail(page028_service, include_visual=True)
        self.assertEqual(page028_response.status_code, 200, page028_response.text)
        self.assertGreater(len(page028_response.content), 65_536)
        self.assertEqual(MAX_NATIVE_VISUAL_BYTES, 1_048_576)
        self.assertEqual(
            MAX_NATIVE_IMAGE_RESPONSE_BYTES,
            65_536 + ((MAX_NATIVE_VISUAL_BYTES + 2) // 3) * 4,
        )
        self.assertLessEqual(
            len(page028_response.content), MAX_NATIVE_IMAGE_RESPONSE_BYTES
        )
        page028_result = page028_response.json()["result"]
        self.assertFalse(page028_result["isError"], page028_result)
        page028_image = page028_result["content"][1]
        self.assertEqual(page028_image["type"], "image")
        self.assertEqual(
            base64.b64decode(page028_image["data"]), page028_service.visual_bytes
        )
        self.assertEqual(len(page028_service.visual_bytes), 1_012_167)
        self.assertEqual(page028_service.visual_read_count, 1)

        oversized_service = LargeDetailKnowledgeService(
            description_chars=1_000,
            include_visual=True,
            visual_byte_count=1_048_577,
        )
        oversized_response = await call_detail(oversized_service, include_visual=True)
        self.assertEqual(oversized_response.status_code, 200, oversized_response.text)
        self.assertLess(len(oversized_response.content), 65_536)
        oversized_result = oversized_response.json()["result"]
        self.assertEqual(
            [block["type"] for block in oversized_result["content"]], ["text"]
        )
        self.assertIn("超过原生预览预算", oversized_result["content"][0]["text"])
        self.assertEqual(oversized_service.visual_read_count, 0)
        self.assertEqual(
            len(oversized_result["structuredContent"]["data"]["description"]), 1_000
        )

    def test_detail_wire_budget_and_adjacent_visual(self) -> None:
        asyncio.run(self.exercise_detail_wire_budget())


if __name__ == "__main__":
    unittest.main()
