from __future__ import annotations

from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from sapd_wiki.local_mcp.audit import AuditEvent, AuditLogger
from sapd_wiki.local_mcp.control_api import ControlApi
from sapd_wiki.local_mcp.control_models import SESSION_HEADER
from sapd_wiki.local_mcp.control_service import ControlService
from sapd_wiki.local_mcp.control_store import ControlStore
from sapd_wiki.local_mcp.dev_supervisor import DevSidecarSupervisor
from sapd_wiki.local_mcp.web_control import BrowserOnlySupervisorGateway


class IndependentControlReadsTests(unittest.TestCase):
    def setUp(self) -> None:
        root = tempfile.TemporaryDirectory(prefix="sapd-control-read-")
        self.addCleanup(root.cleanup)
        self.supervisor = DevSidecarSupervisor(
            configured_port=28991,
            runtime_root=Path(root.name) / "isolated",
            anonymous_http=True,
            auto_restore_enabled=False,
        )
        self.addCleanup(self.supervisor.close)
        self.api = self.make_api(self.supervisor)

    @staticmethod
    def make_api(gateway):
        return ControlApi(
            ControlService(gateway),
            expected_host="127.0.0.1:28992",
            expected_origin="http://127.0.0.1:28992",
            session_verifier=lambda supplied: supplied == "fixture",
        )

    def read(self, route):
        return self.api.dispatch(
            method="GET",
            path="/api/v1/mcp/" + route,
            headers={
                "Host": "127.0.0.1:28992",
                "Origin": "http://127.0.0.1:28992",
                SESSION_HEADER: "fixture",
            },
        )

    def test_external_commit_increments_revision_without_loading_histories(self) -> None:
        initial = self.read("control-panel").body["state_version"]
        store = self.supervisor._store
        writer = ControlStore(store.path, verifier_key=b"f" * 32, auto_prune_audit=False)
        try:
            connection = writer.save_observed_connection(
                client_name="fixture", client_version="1", protocol_version="2025-06-18"
            )
            AuditLogger(writer, period_key=b"p" * 32).record(
                AuditEvent(event_type="CONNECTION_INITIALIZED", result_code="OK", client_id=connection)
            )
        finally:
            writer.close()

        routes = ("control-panel", "connections", "audit")
        baseline = {route: self.read(route).body for route in routes}
        self.assertGreater(baseline["control-panel"]["state_version"], initial)
        self.assertEqual(baseline["connections"]["data"][0]["connection_id"], connection)
        self.assertEqual(baseline["audit"]["data"]["event_count"], 1)
        self.assertFalse(baseline["audit"]["data"]["auto_prune_audit"])
        for failed, owner, name in (
            ("connections", store, "list_client_summaries"),
            ("audit", store, "read_audit"),
            ("control-panel", self.supervisor, "read_snapshot"),
        ):
            with self.subTest(failed=failed):
                with patch.object(owner, name, side_effect=RuntimeError("private detail")):
                    for route in routes:
                        response = self.read(route)
                        if route != failed:
                            self.assertEqual(response.status, 200)
                            self.assertEqual(response.body, baseline[route])
                            continue
                        self.assertEqual(response.status, 503)
                        self.assertTrue(response.body["retryable"])
                        self.assertEqual(response.body["error"], "SUPERVISOR_UNAVAILABLE")
                        self.assertNotIn("private detail", str(response.body))
                self.assertEqual(self.read(failed).body, baseline[failed])
        self.assertEqual(store.count_audit(), 1)

    def test_missing_history_readers_are_unavailable_not_empty(self) -> None:
        self.api = self.make_api(BrowserOnlySupervisorGateway())
        self.assertEqual(self.read("control-panel").status, 200)
        for route in ("connections", "audit"):
            response = self.read(route)
            self.assertEqual(response.status, 503)
            self.assertNotIn("data", response.body)
