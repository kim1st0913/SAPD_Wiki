from __future__ import annotations

from copy import deepcopy
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

SRC_ROOT = Path(__file__).resolve().parents[2] / "src"
sys.path.insert(0, str(SRC_ROOT))

from sapd_wiki.local_mcp.control_models import (
    ControlError,
    GatewayActionError,
    ResponsePolicyViolation,
    assert_safe_response,
)
from sapd_wiki.local_mcp.control_service import ControlService, SupervisorGateway


VERSION = "sapd-mcp-control-v2"
TIME = "2026-07-23T01:02:00Z"


def sample_snapshot() -> dict:
    return {
        "state_version": 0,
        "status": {
            "desired_state": "disabled",
            "service_state": "stopped",
            "last_success_at": None,
            "recoverable_error": None,
        },
        "settings": {
            "enabled": False,
            "configured_port": 28775,
            "bind_host": "127.0.0.1",
            "canonical_url": "http://127.0.0.1:28775/mcp",
            "transport": "streamable_http",
            "auth_mode": "none",
            "release_channel": "stable",
            "control_capabilities": {
                "service_control": True,
                "port_configuration": False,
                "diagnostics_check": True,
            },
        },
        "diagnostics": {
            "overall_state": "ready",
            "last_checked_at": TIME,
            "checks": [
                {
                    "check_id": "loopback_http",
                    "status": "pass",
                    "error_code": None,
                    "recovery_action": None,
                }
            ],
        },
        "recent_errors": [
            {"occurred_at": TIME, "code": "PORT_IN_USE", "recovery_action": "stop_the_other_local_service"}
        ],
    }


class FakeSupervisorGateway:
    """Only the active v2 projection and four commands, with separate history reads."""

    def __init__(self) -> None:
        self.snapshot = sample_snapshot()
        self.calls: list[tuple[str, str]] = []
        self.connections = [
            {
                "connection_id": "observed:001",
                "display_name": "Synthetic client",
                "client_version": "1.0",
                "protocol_version": "2025-11-25",
                "first_connected_at": TIME,
                "last_connected_at": TIME,
                "last_tool_call_at": None,
                "status": "observed",
            }
        ]
        self.audit = {
            "enabled": True,
            "state": "ready",
            "retention_days": 30,
            "max_events": 100,
            "retention_bytes": 20 * 1024 * 1024,
            "auto_prune_audit": False,
            "display_limit": 30,
            "event_count": 114,
            "last_event_at": TIME,
            "page": 1,
            "page_size": 10,
            "page_count": 3,
            "recent_events": [
                {
                    "occurred_at": TIME,
                    "first_occurred_at": TIME,
                    "last_occurred_at": TIME,
                    "occurrence_count": 10,
                    "event_type": "TOOL_CALL",
                    "tool_name": "search_knowledge",
                    "result_code": "OK",
                    "returned_count": 3,
                    "duration_ms": 18,
                    "correlation_id": "group-1",
                }
            ],
        }

    def read_snapshot(self) -> dict:
        return deepcopy(self.snapshot)

    def read_state_version(self) -> int:
        return self.snapshot["state_version"]

    def read_connections(self) -> list[dict]:
        return deepcopy(self.connections)

    def read_audit_page(self, *, page: int, page_size: int) -> dict:
        result = deepcopy(self.audit)
        result["page"] = min(max(page, 1), result["page_count"])
        result["page_size"] = page_size
        result["recent_events"][0]["correlation_id"] = f"group-{result['page']}"
        return result

    def _mutate(self, action: str, request_id: str, expected_state_version: int) -> dict:
        if expected_state_version != self.snapshot["state_version"]:
            raise GatewayActionError(
                "STATE_VERSION_CONFLICT",
                current_state_version=self.snapshot["state_version"],
            )
        self.calls.append((action, request_id))
        self.snapshot["state_version"] += 1
        return {
            "state_version": self.snapshot["state_version"],
            "result": "completed",
            "changed": True,
        }

    def start_service(self, *, request_id: str, expected_state_version: int) -> dict:
        result = self._mutate("start", request_id, expected_state_version)
        self.snapshot["status"]["desired_state"] = "enabled"
        self.snapshot["status"]["service_state"] = "ready"
        self.snapshot["settings"]["enabled"] = True
        return result

    def stop_service(self, *, request_id: str, expected_state_version: int) -> dict:
        result = self._mutate("stop", request_id, expected_state_version)
        self.snapshot["status"].update(desired_state="disabled", service_state="stopped")
        self.snapshot["settings"]["enabled"] = False
        return result

    def retry_service(self, *, request_id: str, expected_state_version: int) -> dict:
        return self._mutate("retry", request_id, expected_state_version)

    def check_service(self, *, request_id: str, expected_state_version: int) -> dict:
        return self._mutate("check_service", request_id, expected_state_version)


class ControlServiceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.gateway = FakeSupervisorGateway()
        self.service = ControlService(self.gateway)

    def test_gateway_satisfies_protocol(self) -> None:
        self.assertIsInstance(self.gateway, SupervisorGateway)

    def test_control_panel_is_closed_and_excludes_histories_and_retired_state(self) -> None:
        with patch.object(self.gateway, "read_connections", side_effect=AssertionError), \
             patch.object(self.gateway, "read_audit_page", side_effect=AssertionError):
            panel = self.service.get_control_panel()
        self.assertEqual(panel, {"contract_version": VERSION, **sample_snapshot()})
        self.assertNotIn("display_state", panel["status"])
        self.assertNotIn("connections", panel)
        self.assertNotIn("audit", panel)

    def test_individual_read_interfaces_share_the_versioned_projection(self) -> None:
        self.gateway.snapshot["state_version"] = 4
        for reader, expected in (
            (self.service.get_status, self.gateway.snapshot["status"]),
            (self.service.get_settings, self.gateway.snapshot["settings"]),
            (self.service.get_diagnostics, self.gateway.snapshot["diagnostics"]),
            (self.service.get_errors, self.gateway.snapshot["recent_errors"]),
            (self.service.get_connections, self.gateway.connections),
            (self.service.get_audit_page, self.gateway.audit),
        ):
            with self.subTest(reader=reader.__name__):
                self.assertEqual(reader(), {"contract_version": VERSION, "state_version": 4, "data": expected})

    def test_history_reads_are_independent_and_support_snapshot_only_version_readers(self) -> None:
        with patch.object(self.gateway, "read_snapshot", side_effect=RuntimeError("offline")):
            self.assertEqual(self.service.get_connections()["data"], self.gateway.connections)
            self.assertEqual(self.service.get_audit_page()["data"], self.gateway.audit)
        with patch.object(self.gateway, "read_state_version", None):
            self.gateway.snapshot["state_version"] = 5
            self.assertEqual(self.service.get_connections()["state_version"], 5)
            self.assertEqual(self.service.get_audit_page()["state_version"], 5)

    def test_audit_pagination_preserves_total_grouping_and_retention_policy(self) -> None:
        for requested, actual in ((1, 1), (2, 2), (4, 3)):
            page = self.service.get_audit_page(page=requested, page_size=10)["data"]
            self.assertEqual((page["page"], page["page_size"], page["page_count"]), (actual, 10, 3))
            self.assertEqual((page["event_count"], page["display_limit"]), (114, 30))
            self.assertFalse(page["auto_prune_audit"])
            event, = page["recent_events"]
            self.assertEqual((event["occurrence_count"], event["correlation_id"]), (10, f"group-{actual}"))
            self.assertNotIn("client_id", event)
        for page, size in ((0, 10), (True, 10), (1, 0), (1, 9), (1, 11), (1, True)):
            with self.subTest(page=page, size=size), self.assertRaises(ControlError) as raised:
                self.service.get_audit_page(page=page, page_size=size)
            self.assertEqual((raised.exception.status, raised.exception.code), (400, "INVALID_REQUEST"))
        self.assertEqual(self.gateway.calls, [])

    def test_history_rejects_authorization_fields_invalid_group_counts_and_unknown_status(self) -> None:
        connection = self.gateway.connections[0]
        event = self.gateway.audit["recent_events"][0]
        with patch.dict(connection, {"status": "historical"}):
            self.assertEqual(self.service.get_connections()["data"][0]["status"], "historical")
        for row, extra, reader in (
            (connection, {"status": "authorized"}, self.service.get_connections),
            (connection, {"client_id": "legacy"}, self.service.get_connections),
            (event, {"occurrence_count": 0}, self.service.get_audit_page),
            (event, {"client_id": "legacy"}, self.service.get_audit_page),
            (self.gateway.audit, {"auto_prune_audit": 1}, self.service.get_audit_page),
        ):
            with self.subTest(extra=extra), patch.dict(row, extra), self.assertRaises(ControlError) as raised:
                reader()
            self.assertEqual((raised.exception.status, raised.exception.code), (502, "SNAPSHOT_INVALID"))

    def test_certificate_and_oauth_state_are_rejected_even_with_valid_v2_fields(self) -> None:
        for field in ("certificate", "authorization_requests", "clients", "audit"):
            with self.subTest(field=field), patch.dict(self.gateway.snapshot, {field: {}}), \
                 self.assertRaises(ControlError) as raised:
                self.service.get_control_panel()
            self.assertEqual((raised.exception.status, raised.exception.code), (502, "SNAPSHOT_INVALID"))
        for field, value in (
            ("auth_mode", "oauth"), ("transport", "sse"), ("bind_host", "localhost"),
            ("canonical_url", "https://127.0.0.1:28775/mcp"),
            ("canonical_url", "http://127.0.0.1:28776/mcp"),
        ):
            with self.subTest(field=field), patch.dict(self.gateway.snapshot["settings"], {field: value}), \
                 self.assertRaises(ControlError) as raised:
                self.service.get_settings()
            self.assertEqual((raised.exception.status, raised.exception.code), (502, "SNAPSHOT_INVALID"))

    def test_retired_certificate_keychain_reset_and_client_operations_are_unavailable(self) -> None:
        for method in (
            "get_certificate", "prepare_certificate_action", "confirm_certificate_action",
            "get_clients", "decide_authorization", "revoke_client", "update_port", "clear_audit",
            "prepare_reset", "confirm_reset", "confirm_web_reset",
        ):
            with self.subTest(method=method):
                self.assertFalse(hasattr(self.service, method))
        self.assertEqual(self.gateway.calls, [])

    def test_recent_error_and_recovery_projection_remain_bounded(self) -> None:
        recovery = {"code": "PORT_IN_USE", "recovery_action": "stop_the_other_local_service"}
        self.gateway.snapshot["status"].update(service_state="error", recoverable_error=recovery)
        self.assertEqual(self.service.get_status()["data"]["recoverable_error"], recovery)
        self.gateway.snapshot["recent_errors"] *= 20
        self.assertEqual(len(self.service.get_errors()["data"]), 20)
        self.gateway.snapshot["recent_errors"].append({"occurred_at": TIME, **recovery})
        with self.assertRaises(ControlError) as raised:
            self.service.get_errors()
        self.assertEqual((raised.exception.status, raised.exception.code), (502, "SNAPSHOT_INVALID"))

    def test_sensitive_gateway_field_is_rejected_recursively(self) -> None:
        self.gateway.snapshot["diagnostics"]["checks"][0]["access_token"] = "not-returned"
        with self.assertRaises(ResponsePolicyViolation):
            self.service.get_control_panel()

    def test_all_forbidden_response_field_families_are_rejected(self) -> None:
        for key in (
            "token",
            "private_key",
            "passphrase",
            "redirect_query",
            "absolute_path",
            "PID",
            "raw logs",
            "query",
            "knowledge",
            "user content",
        ):
            with self.subTest(key=key), self.assertRaises(ResponsePolicyViolation):
                assert_safe_response({"safe": {key: "not-returned"}})
        with self.assertRaises(ResponsePolicyViolation):
            assert_safe_response({"safe": "/Users/synthetic/private.txt"})

    def test_unknown_gateway_field_fails_closed(self) -> None:
        self.gateway.snapshot["settings"]["extra"] = "not-in-contract"
        with self.assertRaises(ControlError) as raised:
            self.service.get_settings()
        self.assertEqual(raised.exception.code, "SNAPSHOT_INVALID")
        self.assertEqual(raised.exception.status, 502)

    def test_mutation_is_idempotent_for_same_request_and_fingerprint(self) -> None:
        first = self.service.start(
            request_id="request-start-0001",
            expected_state_version=0,
        )
        second = self.service.start(
            request_id="request-start-0001",
            expected_state_version=0,
        )
        self.assertEqual(first, second)
        self.assertEqual(self.gateway.calls, [("start", "request-start-0001")])
        self.assertEqual(first["state_version"], 1)

    def test_request_id_cannot_be_reused_for_another_mutation(self) -> None:
        self.service.start(request_id="request-reuse-0001", expected_state_version=0)
        with self.assertRaises(ControlError) as raised:
            self.service.stop(request_id="request-reuse-0001", expected_state_version=1)
        self.assertEqual(raised.exception.code, "REQUEST_ID_REUSED")

    def test_stale_expected_version_is_rejected_before_gateway_mutation(self) -> None:
        with self.assertRaises(ControlError) as raised:
            self.service.retry(request_id="request-stale-0001", expected_state_version=8)
        self.assertEqual(raised.exception.code, "STATE_VERSION_CONFLICT")
        self.assertEqual(raised.exception.current_state_version, 0)
        self.assertEqual(self.gateway.calls, [])

    def test_actions_are_separate_gateway_commands(self) -> None:
        for version, command in enumerate(("start", "stop", "retry", "check_service")):
            response = getattr(self.service, command)(
                request_id=f"request-{command}-0002", expected_state_version=version,
            )
            self.assertEqual(response, {
                "contract_version": VERSION, "state_version": version + 1, "result": "completed", "changed": True,
            })
        self.assertEqual([name for name, _ in self.gateway.calls], ["start", "stop", "retry", "check_service"])

    def test_idempotency_protects_cached_result_and_includes_version_in_fingerprint(self) -> None:
        params = {"request_id": "request-cached-0001", "expected_state_version": 0}
        first = self.service.start(**params)
        first["state_version"] = 99
        self.assertEqual(self.service.start(**params)["state_version"], 1)
        with self.assertRaises(ControlError) as raised:
            self.service.start(request_id=params["request_id"], expected_state_version=1)
        self.assertEqual((raised.exception.status, raised.exception.code), (409, "REQUEST_ID_REUSED"))
        self.assertEqual(len(self.gateway.calls), 1)

    def test_evicted_replay_cannot_bypass_current_version_guard(self) -> None:
        service = ControlService(self.gateway, idempotency_capacity=2)
        start = dict(request_id="request-start-lru", expected_state_version=0)
        stop = dict(request_id="request-stop-lru", expected_state_version=1)
        first = service.start(**start)
        service.stop(**stop)
        self.assertEqual(service.start(**start), first)
        service.check_service(request_id="request-check-lru", expected_state_version=2)
        self.assertEqual(service.start(**start), first)
        with self.assertRaises(ControlError) as raised:
            service.stop(**stop)
        self.assertEqual((raised.exception.code, raised.exception.current_state_version), ("STATE_VERSION_CONFLICT", 3))
        self.assertEqual(len(self.gateway.calls), 3)

    def test_failed_or_invalid_commands_are_not_cached(self) -> None:
        params = dict(request_id="request-check-retry", expected_state_version=0)
        for error, code, status in (
            (RuntimeError("private detail"), "SUPERVISOR_UNAVAILABLE", 503),
            (GatewayActionError("PORT_IN_USE"), "PORT_IN_USE", 409),
            (GatewayActionError("unpublished detail"), "ACTION_REJECTED", 409),
        ):
            with self.subTest(code=code), patch.object(self.gateway, "check_service", side_effect=error), \
                 self.assertRaises(ControlError) as raised:
                self.service.check_service(**params)
            self.assertEqual((raised.exception.code, raised.exception.status), (code, status))
        with patch.object(self.gateway, "check_service", return_value={"state_version": 1}), \
             self.assertRaises(ControlError) as raised:
            self.service.check_service(**params)
        self.assertEqual(raised.exception.code, "SNAPSHOT_INVALID")
        self.assertEqual(self.service.check_service(**params)["state_version"], 1)
        self.assertEqual(len(self.gateway.calls), 1)


if __name__ == "__main__":
    unittest.main()
