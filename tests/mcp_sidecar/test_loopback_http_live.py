from __future__ import annotations

import json
from http.client import HTTPConnection
import sqlite3
import socket
import sys
import tempfile
import threading
import time
from pathlib import Path
import unittest

import uvicorn

from sapd_wiki.local_mcp.control_models import GatewayActionError
from sapd_wiki.local_mcp.base_query_service import (
    POLICY_VERSION as BASE_POLICY_VERSION,
    BaseKnowledgeQueryService,
)
from sapd_wiki.local_mcp.core_adapter import CoreKnowledgeServiceAdapter
from sapd_wiki.local_mcp.dev_fixture import create_dev_formal_base
from sapd_wiki.local_mcp.dev_supervisor import DevSidecarSupervisor
from sapd_wiki.local_mcp.sidecar import Sidecar, SidecarConfig


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as candidate:
        candidate.bind(("127.0.0.1", 0))
        return int(candidate.getsockname()[1])


def wait_for_port(port: int, timeout: float = 8.0) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            with socket.create_connection(("127.0.0.1", port), timeout=0.2):
                return
        except OSError:
            time.sleep(0.05)
    raise AssertionError(f"loopback port {port} did not become ready")


class LiveLoopbackHttpTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary = tempfile.TemporaryDirectory(prefix="sapd-mcp-live-http-")
        self.root = Path(self.temporary.name)
        self.database = create_dev_formal_base(self.root / "base")
        # Uvicorn serves requests from its own thread in this test.  The
        # production sidecar creates its read-only connection inside that
        # process; this fixture keeps the same immutable connection while
        # allowing the test server thread to exercise the real HTTP path.
        self.core = BaseKnowledgeQueryService.create(
            base_database=self.database,
            cursor_key=b"live-http-formal-output-schema-key-0001",
            connect_factory=lambda database, **kwargs: sqlite3.connect(
                database,
                check_same_thread=False,
                **kwargs,
            ),
        )
        self.port = free_port()
        self.sidecar = Sidecar.build(
            config=SidecarConfig.for_web_dev(
                configured_port=self.port,
                policy_version=BASE_POLICY_VERSION,
            ),
            service=CoreKnowledgeServiceAdapter(self.core),
        )
        self.server = uvicorn.Server(
            uvicorn.Config(
                self.sidecar.app,
                host="127.0.0.1",
                port=self.port,
                log_level="error",
                access_log=False,
            )
        )
        self.thread = threading.Thread(target=self.server.run, daemon=True)
        self.thread.start()
        wait_for_port(self.port)

    def tearDown(self) -> None:
        self.server.should_exit = True
        self.thread.join(timeout=8)
        self.core.close()
        self.sidecar.close()
        self.temporary.cleanup()

    def request(self, payload: dict[str, object], *, origin: str | None = None) -> dict:
        connection = HTTPConnection("127.0.0.1", self.port, timeout=8)
        headers = {
            "Accept": "application/json",
            "Content-Type": "application/json",
            "MCP-Protocol-Version": "2025-06-18",
        }
        if origin is not None:
            headers["Origin"] = origin
        connection.request(
            "POST",
            "/mcp",
            body=json.dumps(payload).encode("utf-8"),
            headers=headers,
        )
        response = connection.getresponse()
        body = response.read()
        content_type = response.headers.get("Content-Type", "")
        connection.close()
        self.assertEqual(response.status, 200, body)
        self.assertIn("application/json", content_type)
        return json.loads(body.decode("utf-8"))

    def call_tool(self, request_id: int, name: str, arguments: dict[str, object]) -> dict:
        response = self.request(
            {
                "jsonrpc": "2.0",
                "id": request_id,
                "method": "tools/call",
                "params": {"name": name, "arguments": arguments},
            }
        )
        self.assertNotIn("error", response)
        result = response["result"]
        self.assertFalse(result.get("isError", False), response)
        structured = result.get("structuredContent")
        self.assertIsInstance(structured, dict)
        self.assertEqual(structured["contract_version"], "sapd-mcp-tools-v1")
        self.assertEqual(structured["source_channel"], "sapd_wiki")
        return structured

    def test_anonymous_initialize_tools_and_all_five_read_only_calls(self) -> None:
        initialized = self.request(
            {
                "jsonrpc": "2.0",
                "id": 1,
                "method": "initialize",
                "params": {
                    "protocolVersion": "2025-06-18",
                    "capabilities": {},
                    "clientInfo": {"name": "sapd-live-test", "version": "1"},
                },
            }
        )
        self.assertEqual(initialized["result"]["protocolVersion"], "2025-06-18")
        listed = self.request(
            {"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}}
        )
        names = [tool["name"] for tool in listed["result"]["tools"]]
        self.assertEqual(
            names,
            [
                "search_knowledge",
                "get_knowledge_object",
                "get_related_knowledge",
                "get_source_evidence",
                "get_knowledge_version",
            ],
        )

        search = self.call_tool(3, "search_knowledge", {"query": "common", "limit": 2})
        self.assertEqual(len(search["data"]["items"]), 2)
        exact = self.call_tool(
            4,
            "get_knowledge_object",
            {"canonical_ref": "fixture://objects/public-a"},
        )
        self.assertEqual(exact["data"]["canonical_ref"], "fixture://objects/public-a")
        related = self.call_tool(
            5,
            "get_related_knowledge",
            {
                "canonical_ref": "fixture://objects/public-a",
                "direction": "both",
                "limit": 2,
            },
        )
        self.assertEqual(len(related["data"]["items"]), 2)
        evidence = self.call_tool(
            6,
            "get_source_evidence",
            {
                "canonical_ref": "fixture://objects/public-a",
                "include_excerpt": False,
                "limit": 2,
            },
        )
        self.assertFalse(evidence["data"]["items"][0]["excerpt_included"])
        version = self.call_tool(7, "get_knowledge_version", {})
        self.assertTrue(version["knowledge_version"].startswith("base-"))

    def test_sdk_rejects_cross_origin_without_custom_protocol_layer(self) -> None:
        connection = HTTPConnection("127.0.0.1", self.port, timeout=5)
        connection.request(
            "POST",
            "/mcp",
            body=b"{}",
            headers={
                "Accept": "application/json",
                "Content-Type": "application/json",
                "Origin": "http://127.0.0.1:9",
            },
        )
        response = connection.getresponse()
        response.read()
        connection.close()
        self.assertEqual(response.status, 403)


class LiveSupervisorTests(unittest.TestCase):
    def test_spawn_uses_venv_entry_and_start_stop_restart(self) -> None:
        with tempfile.TemporaryDirectory(prefix="sapd-mcp-live-supervisor-") as td:
            root = Path(td)
            database = create_dev_formal_base(root / "base")
            supervisor = DevSidecarSupervisor(
                configured_port=free_port(),
                runtime_root=root / "runtime",
                python_executable=Path(sys.executable),
                base_database=database,
            )
            try:
                initial = supervisor.read_snapshot()
                try:
                    started = supervisor.start_service(
                        request_id="live-supervisor-start-001",
                        expected_state_version=initial["state_version"],
                    )
                except GatewayActionError as exc:
                    self.fail(f"supervisor failed to start: {exc.code}")
                ready = supervisor.read_snapshot()
                self.assertEqual(ready["status"]["service_state"], "ready")
                self.assertTrue(started["changed"])
                self.assertIsNotNone(supervisor.process)
                self.assertIsNone(supervisor.process.poll())

                stopped = supervisor.stop_service(
                    request_id="live-supervisor-stop-001",
                    expected_state_version=ready["state_version"],
                )
                self.assertTrue(stopped["changed"])
                self.assertEqual(
                    supervisor.read_snapshot()["status"]["service_state"],
                    "stopped",
                )
                restarted = supervisor.start_service(
                    request_id="live-supervisor-start-002",
                    expected_state_version=supervisor.read_snapshot()["state_version"],
                )
                self.assertTrue(restarted["changed"])
                self.assertEqual(
                    supervisor.read_snapshot()["status"]["service_state"],
                    "ready",
                )
            finally:
                supervisor.close()

    def test_port_conflict_is_explicit_and_does_not_kill_external_listener(self) -> None:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as external:
            external.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            external.bind(("127.0.0.1", 0))
            external.listen(1)
            port = int(external.getsockname()[1])
            with tempfile.TemporaryDirectory(prefix="sapd-mcp-live-conflict-") as td:
                root = Path(td)
                database = create_dev_formal_base(root / "base")
                supervisor = DevSidecarSupervisor(
                    configured_port=port,
                    runtime_root=root / "runtime",
                    python_executable=Path(sys.executable),
                    base_database=database,
                )
                try:
                    with self.assertRaises(GatewayActionError) as raised:
                        supervisor.start_service(
                            request_id="live-supervisor-conflict-001",
                            expected_state_version=supervisor.read_snapshot()["state_version"],
                        )
                    self.assertEqual(raised.exception.code, "PORT_IN_USE")
                    probe = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
                    try:
                        probe.settimeout(1)
                        self.assertEqual(probe.connect_ex(("127.0.0.1", port)), 0)
                    finally:
                        probe.close()
                finally:
                    supervisor.close()

if __name__ == "__main__":
    unittest.main()
