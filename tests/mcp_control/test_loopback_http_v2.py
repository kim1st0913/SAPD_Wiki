from __future__ import annotations

from copy import deepcopy
from pathlib import Path
import sys
import unittest

SRC_ROOT = Path(__file__).resolve().parents[2] / "src"
sys.path.insert(0, str(SRC_ROOT))

from sapd_wiki.local_mcp.control_api import ControlApi
from sapd_wiki.local_mcp.control_models import GatewayActionError, SESSION_HEADER
from sapd_wiki.local_mcp.control_service import ControlService


HOST = "127.0.0.1:5173"
ORIGIN = "http://127.0.0.1:5173"
SESSION = "synthetic-session-value"


def snapshot(*, service_state: str = "stopped", port: int = 28775) -> dict:
    return {
        "state_version": 0,
        "status": {
            "desired_state": "disabled",
            "service_state": service_state,
            "last_success_at": None,
            "recoverable_error": None,
        },
        "settings": {
            "enabled": False,
            "configured_port": port,
            "bind_host": "127.0.0.1",
            "canonical_url": f"http://127.0.0.1:{port}/mcp",
            "transport": "streamable_http",
            "auth_mode": "none",
            "release_channel": "test",
            "control_capabilities": {
                "service_control": True,
                "port_configuration": False,
                "diagnostics_check": True,
            },
        },
        "diagnostics": {
            "overall_state": "unknown",
            "last_checked_at": None,
            "checks": [],
        },
        "recent_errors": [],
    }


class FakeGateway:
    def __init__(self, *, port_in_use: bool = False) -> None:
        self.state = snapshot()
        self.port_in_use = port_in_use

    def read_snapshot(self) -> dict:
        return deepcopy(self.state)

    def start_service(self, *, expected_state_version: int, request_id: str) -> dict:
        if self.port_in_use:
            raise GatewayActionError(
                "PORT_IN_USE",
                current_state_version=self.state["state_version"],
            )
        self._check_version(expected_state_version)
        self.state["state_version"] += 1
        self.state["status"].update(desired_state="enabled", service_state="ready")
        self.state["settings"]["enabled"] = True
        return {
            "state_version": self.state["state_version"],
            "result": "completed",
            "changed": True,
        }

    def stop_service(self, *, expected_state_version: int, request_id: str) -> dict:
        self._check_version(expected_state_version)
        self.state["state_version"] += 1
        self.state["status"].update(
            desired_state="disabled",
            service_state="stopped",
        )
        self.state["settings"]["enabled"] = False
        return {
            "state_version": self.state["state_version"],
            "result": "completed",
            "changed": True,
        }

    def retry_service(self, *, expected_state_version: int, request_id: str) -> dict:
        return self.start_service(
            expected_state_version=expected_state_version,
            request_id=request_id,
        )

    def check_service(self, *, expected_state_version: int, request_id: str) -> dict:
        self._check_version(expected_state_version)
        self.state["state_version"] += 1
        self.state["diagnostics"] = {
            "overall_state": "ready",
            "last_checked_at": "2026-09-20T00:00:00Z",
            "checks": [],
        }
        return {
            "state_version": self.state["state_version"],
            "result": "completed",
            "changed": True,
        }

    @staticmethod
    def _check_version(expected_state_version: int) -> None:
        if expected_state_version < 0:
            raise GatewayActionError("STATE_VERSION_CONFLICT")


class LoopbackHttpControlV2Tests(unittest.TestCase):
    def api(self, gateway: FakeGateway | None = None) -> ControlApi:
        return ControlApi(
            ControlService(gateway or FakeGateway()),
            expected_host=HOST,
            expected_origin=ORIGIN,
            session_verifier=lambda supplied: supplied == SESSION,
        )

    def headers(self) -> dict[str, str]:
        return {
            "Host": HOST,
            "Origin": ORIGIN,
            SESSION_HEADER: SESSION,
            "Content-Type": "application/json",
        }

    def test_snapshot_is_anonymous_fixed_loopback_v2(self) -> None:
        response = self.api().dispatch(
            method="GET",
            path="/api/v1/mcp/control-panel",
            headers=self.headers(),
        )

        self.assertEqual(response.status, 200)
        self.assertEqual(response.body["contract_version"], "sapd-mcp-control-v2")
        self.assertEqual(response.body["settings"]["configured_port"], 28775)
        self.assertEqual(response.body["settings"]["canonical_url"], "http://127.0.0.1:28775/mcp")
        self.assertEqual(response.body["settings"]["auth_mode"], "none")
        self.assertNotIn("certificate", response.body)
        self.assertNotIn("clients", response.body)
        self.assertNotIn("audit", response.body)

    def test_start_stop_and_check_use_the_v2_snapshot(self) -> None:
        api = self.api()
        start = api.dispatch(
            method="POST",
            path="/api/v1/mcp/actions/start",
            headers=self.headers(),
            body={"expected_state_version": 0, "request_id": "start-001"},
        )
        self.assertEqual(start.status, 200)
        self.assertEqual(start.body["state_version"], 1)
        self.assertEqual(start.body["result"], "completed")

        check = api.dispatch(
            method="POST",
            path="/api/v1/mcp/diagnostics/actions/check",
            headers=self.headers(),
            body={"expected_state_version": 1, "request_id": "check-001"},
        )
        self.assertEqual(check.status, 200)
        self.assertEqual(check.body["state_version"], 2)
        self.assertEqual(check.body["result"], "completed")

        stop = api.dispatch(
            method="POST",
            path="/api/v1/mcp/actions/stop",
            headers=self.headers(),
            body={"expected_state_version": 2, "request_id": "stop-001"},
        )
        self.assertEqual(stop.status, 200)
        self.assertEqual(stop.body["state_version"], 3)

    def test_port_conflict_is_explicit_and_safe(self) -> None:
        response = self.api(FakeGateway(port_in_use=True)).dispatch(
            method="POST",
            path="/api/v1/mcp/actions/start",
            headers=self.headers(),
            body={"expected_state_version": 0, "request_id": "start-conflict"},
        )

        self.assertEqual(response.status, 409)
        self.assertEqual(response.body["error"], "PORT_IN_USE")
        self.assertFalse(response.body["retryable"])
        self.assertNotIn("pid", response.body)
        self.assertNotIn("absolute_path", response.body)

    def test_web_session_remains_the_only_control_api_guard(self) -> None:
        headers = self.headers()
        headers.pop(SESSION_HEADER)
        response = self.api().dispatch(
            method="GET",
            path="/api/v1/mcp/control-panel",
            headers=headers,
        )
        self.assertEqual(response.status, 401)

    def test_retired_certificate_routes_are_not_current_contract(self) -> None:
        response = self.api().dispatch(
            method="GET",
            path="/api/v1/mcp/certificate",
            headers=self.headers(),
        )
        self.assertEqual(response.status, 404)

if __name__ == "__main__":
    unittest.main()
