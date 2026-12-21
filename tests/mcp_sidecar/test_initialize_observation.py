from __future__ import annotations

import asyncio
import json
import unittest
from unittest.mock import Mock

import httpx

from sapd_wiki.local_mcp.transport import (
    MAX_REQUEST_BYTES,
    MAX_RESPONSE_BYTES,
    PROTOCOL_VERSION,
    TransportContractMiddleware,
    build_transport_app,
)


HOST = "127.0.0.1:28991"
ORIGIN = f"http://{HOST}"
REQUEST = {
    "jsonrpc": "2.0",
    "id": 1,
    "method": "initialize",
    "params": {
        "protocolVersion": "2025-06-18",
        "capabilities": {},
        "clientInfo": {"name": "Test client", "version": "1"},
    },
}
SUCCESS = {"jsonrpc": "2.0", "id": 1, "result": {"protocolVersion": PROTOCOL_VERSION}}


class InitializationObservationTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self) -> None:
        self.store = Mock()
        self.store.save_observed_connection.return_value = "observed:fixture"
        self.audit = Mock()
        self.options = dict(
            canonical_host=HOST,
            canonical_origin=ORIGIN,
            connection_store=self.store,
            audit=self.audit,
        )

    async def test_real_sdk_rejection_retry_and_independent_reuse_of_id(self) -> None:
        app = build_transport_app(service=Mock(), **self.options)
        async with app.router.lifespan_context(app), httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url=ORIGIN,
            headers={"Accept": "application/json, text/event-stream"},
            trust_env=False,
        ) as client:
            bad = await client.post("/mcp", json={**REQUEST, "params": {"clientInfo": {}}})
            self.assertTrue(bad.status_code >= 400 or "error" in bad.json())
            self.store.save_observed_connection.assert_not_called()
            for _ in range(2):
                request = {**REQUEST, "params": {**REQUEST["params"], "protocolVersion": "unknown"}}
                response = await client.post("/mcp", json=request)
                self.assertEqual(response.status_code, 200)
                version = response.json()["result"]["protocolVersion"]
                self.assertEqual(version, PROTOCOL_VERSION)
            self.assertEqual(self.store.save_observed_connection.call_count, 2)
            self.store.save_observed_connection.assert_called_with(
                client_name="Test client", client_version="1", protocol_version=version
            )
            self.assertEqual(self.audit.record.call_count, 2)
            self.assertEqual(self.audit.record.call_args.args[0].event_type, "CONNECTION_INITIALIZED")

    async def exchange(
        self, request=REQUEST, response=SUCCESS, *, status=200, mode="", headers=()
    ):
        raw = json.dumps(request).encode()
        body = response if isinstance(response, bytes) else json.dumps(response).encode()
        sent = []

        request_read = False

        async def receive():
            nonlocal request_read
            if request_read:
                if mode == "silent_disconnect":
                    return {"type": "http.disconnect"}
                await asyncio.Event().wait()
            request_read = True
            return {"type": "http.request", "body": raw, "more_body": False}

        async def send(message):
            if mode == "disconnect" and message["type"] == "http.response.body":
                raise BrokenPipeError
            sent.append(message)

        async def app(scope, receive, send):
            await send({"type": "http.response.start", "status": status, "headers": []})
            await send({"type": "http.response.body", "body": body[:3], "more_body": True})
            if mode == "incomplete":
                return
            if mode == "timeout":
                await asyncio.sleep(1)
            if mode == "cancel":
                raise asyncio.CancelledError()
            await send({"type": "http.response.body", "body": body[3:]})
            if mode == "duplicate":
                await send({"type": "http.response.body", "body": b""})

        scope = {
            "type": "http", "scheme": "http", "method": "POST", "path": "/mcp",
            "headers": [(b"host", HOST.encode()), *headers],
        }
        middleware = TransportContractMiddleware(app, timeout_seconds=0.05, **self.options)
        await middleware(scope, receive, send)
        self.assertEqual(len(sent), 2)
        return sent[0]["status"], sent[1]["body"]

    async def test_http_failure_incomplete_timeout_cancel_and_disconnect_never_register(self):
        for options, expected in [
            ({"status": 403}, 403),
            ({"mode": "incomplete"}, 500),
            ({"mode": "timeout"}, 504),
            ({"mode": "silent_disconnect"}, 200),
            ({"headers": [(b"origin", b"http://invalid")]}, 403),
            ({"request": {**REQUEST, "extra": "x" * MAX_REQUEST_BYTES}}, 413),
            ({"response": {**SUCCESS, "extra": "x" * MAX_RESPONSE_BYTES}}, 500),
        ]:
            with self.subTest(expected=expected):
                self.assertEqual((await self.exchange(**options))[0], expected)
        with self.assertRaises(BrokenPipeError):
            await self.exchange(mode="disconnect")
        with self.assertRaises(asyncio.CancelledError):
            await self.exchange(mode="cancel")
        self.store.save_observed_connection.assert_not_called()
        self.audit.record.assert_not_called()

    async def test_only_well_formed_correlated_success_is_observed_once(self):
        for response in [
            b"{", [], {**SUCCESS, "error": None}, {**SUCCESS, "error": {"code": -32602}},
            {**SUCCESS, "jsonrpc": "1.0"}, {**SUCCESS, "id": True},
            {**SUCCESS, "id": "1"}, {**SUCCESS, "id": 1.0}, {**SUCCESS, "id": 2},
            {**SUCCESS, "result": {}}, {**SUCCESS, "result": {"protocolVersion": "unknown"}},
        ]:
            await self.exchange(response=response)
        for override in [
            {"method": "tools/call"}, {"id": True}, {"id": None}, {"jsonrpc": "1.0"},
            {"params": {}}, {"params": {**REQUEST["params"], "clientInfo": {}}},
            {"params": {**REQUEST["params"], "clientInfo": {"name": " ", "version": "1"}}},
        ]:
            await self.exchange(request={**REQUEST, **override})
        self.store.save_observed_connection.assert_not_called()
        self.audit.record.assert_not_called()
        status, body = await self.exchange(mode="duplicate")
        self.assertEqual((status, json.loads(body)), (200, SUCCESS))
        self.store.save_observed_connection.assert_called_once_with(
            client_name="Test client", client_version="1", protocol_version=PROTOCOL_VERSION
        )
        self.audit.record.assert_called_once()

    async def test_observation_failure_preserves_delivered_result(self):
        self.store.save_observed_connection.side_effect = RuntimeError("unavailable")
        self.assertEqual(json.loads((await self.exchange())[1]), SUCCESS)
        self.audit.record.assert_not_called()
        self.store.save_observed_connection.side_effect = None
        self.audit.record.side_effect = RuntimeError("unavailable")
        self.assertEqual(json.loads((await self.exchange())[1]), SUCCESS)
        self.audit.record.assert_called_once()
