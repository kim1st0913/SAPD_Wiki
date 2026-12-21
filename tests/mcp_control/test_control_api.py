from __future__ import annotations

import json
from pathlib import Path
import secrets
import sys
import unittest
from unittest.mock import Mock, patch

SRC_ROOT = Path(__file__).resolve().parents[2] / "src"
sys.path.insert(0, str(SRC_ROOT))

from sapd_wiki.local_mcp import control_api
from sapd_wiki.local_mcp.control_api import ControlApi
from sapd_wiki.local_mcp.control_models import (
    NATIVE_CONFIRMATION_HEADER,
    SESSION_HEADER,
    GatewayActionError,
)
from sapd_wiki.local_mcp.control_service import ControlService

if __package__:
    from .test_control_service import FakeSupervisorGateway, VERSION
else:
    from test_control_service import FakeSupervisorGateway, VERSION


HOST = "127.0.0.1:5173"
ORIGIN = "http://127.0.0.1:5173"
SESSION = "synthetic-session-value"
NATIVE_CAPABILITY = "C" * 48


BASE = "/api/v1/mcp/"
READS = ("control-panel", "status", "settings", "diagnostics", "errors", "connections", "audit")
ACTIONS = ("actions/start", "actions/stop", "actions/retry", "diagnostics/actions/check")
START = {"request_id": "request-api-start", "expected_state_version": 0}


class ControlApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.gateway = FakeSupervisorGateway()
        self.api = ControlApi(
            ControlService(self.gateway),
            expected_host=HOST,
            expected_origin=ORIGIN,
            session_verifier=lambda supplied: secrets.compare_digest(supplied, SESSION),
        )

    @staticmethod
    def headers(*, mutation: bool = False, native: bool = False) -> dict[str, str]:
        result = {
            "Host": HOST,
            "Origin": ORIGIN,
            SESSION_HEADER: SESSION,
        }
        if mutation:
            result["Content-Type"] = "application/json; charset=utf-8"
        if native:
            result[NATIVE_CONFIRMATION_HEADER] = NATIVE_CAPABILITY
        return result

    def assert_json_response(self, response, status: int) -> None:
        self.assertEqual(response.status, status)
        self.assertEqual(response.headers["cache-control"], "no-store")
        self.assertEqual(response.headers["content-type"], "application/json")
        self.assertEqual(json.loads(response.json_bytes()), response.body)

    def assert_error(self, response, status: int, code: str, *, retryable=False, version=None) -> None:
        self.assert_json_response(response, status)
        fields = {"error", "message", "retryable"}
        if version is not None:
            fields.add("current_state_version")
            self.assertEqual(response.body["current_state_version"], version)
        self.assertEqual(set(response.body), fields)
        self.assertEqual(response.body["error"], code)
        self.assertIs(response.body["retryable"], retryable)
        self.assertIsInstance(response.body["message"], str)
        self.assertTrue(response.body["message"])

    def test_aggregate_and_read_only_endpoints_return_no_store(self) -> None:
        for route in READS:
            with self.subTest(route=route):
                response = self.api.dispatch("GET", BASE + route, self.headers())
                self.assert_json_response(response, 200)
                self.assertEqual(response.body["contract_version"], VERSION)
                self.assertEqual(response.body["state_version"], 0)
                if route == "control-panel":
                    self.assertEqual(set(response.body), {
                        "contract_version", "state_version", "status", "settings", "diagnostics", "recent_errors",
                    })
                else:
                    self.assertEqual(set(response.body), {"contract_version", "state_version", "data"})
        self.assertEqual(self.gateway.calls, [])

    def test_audit_read_accepts_one_bounded_page_and_rejects_other_queries(self) -> None:
        for query, page in (
            ({}, 1), ({"page": ["2"]}, 2), ({"page": ["99"], "page_size": ["10"]}, 3),
        ):
            response = self.api.dispatch("GET", BASE + "audit", self.headers(), query=query)
            self.assert_json_response(response, 200)
            data = response.body["data"]
            self.assertEqual((data["page"], data["page_size"], data["page_count"]), (page, 10, 3))
            self.assertEqual((data["event_count"], data["display_limit"]), (114, 30))
            self.assertFalse(data["auto_prune_audit"])
            self.assertEqual(data["recent_events"][0]["correlation_id"], f"group-{page}")
        for query in (
            {"page": ["0"]}, {"page": ["1", "2"]}, {"page": ["abc"]}, {"page": []},
            {"page_size": ["11"]}, {"page_size": ["10", "10"]}, {"limit": ["10"]},
        ):
            with self.subTest(query=query):
                rejected = self.api.dispatch("GET", BASE + "audit", self.headers(), query=query)
                self.assert_error(rejected, 400, "INVALID_REQUEST")

    def test_v2_route_allowlist_and_closed_mutation_results(self) -> None:
        # The archived v1 JSON is not a machine contract for v2. Audit has
        # a dedicated read handler with its own bounded pagination schema.
        self.assertEqual(set(control_api._READ_ROUTES) | {BASE + "audit"}, {BASE + path for path in READS})
        self.assertEqual(set(control_api._MUTATION_ROUTES), {BASE + path for path in ACTIONS})
        for version, route in enumerate(ACTIONS):
            payload = {"request_id": f"request-command-{version}", "expected_state_version": version}
            response = self.api.dispatch("POST", BASE + route, self.headers(mutation=True), payload)
            self.assert_json_response(response, 200)
            self.assertEqual(response.body, {
                "contract_version": VERSION, "state_version": version + 1, "changed": True, "result": "completed",
            })
        self.assertEqual([name for name, _ in self.gateway.calls], ["start", "stop", "retry", "check_service"])

    def test_certificate_prepare_confirm_and_keychain_repair_are_retired(self) -> None:
        for suffix, body in (
            ("prepare", {**START, "action": "certificate_provision"}),
            ("prepare", {**START, "action": "certificate_repair_secret_access"}),
            ("confirm", {**START, "confirmation_id": "certificate-0001"}),
        ):
            with self.subTest(suffix=suffix, body=body):
                result = self.api.dispatch(
                    "POST", BASE + "certificate/actions/" + suffix, self.headers(mutation=True), body,
                )
                self.assert_error(result, 404, "NOT_FOUND")
        self.assertEqual(self.gateway.calls, [])

    def test_native_confirmation_cannot_restore_retired_routes_or_replace_session(self) -> None:
        verifier = Mock(return_value=True)
        api = ControlApi(
            ControlService(self.gateway), expected_host=HOST, expected_origin=ORIGIN,
            session_verifier=lambda supplied: secrets.compare_digest(supplied, SESSION),
            native_confirmation_verifier=verifier,
        )
        for native in (None, "D" * 48, NATIVE_CAPABILITY):
            headers = self.headers(mutation=True)
            if native:
                headers[NATIVE_CONFIRMATION_HEADER] = native
            result = api.dispatch("POST", BASE + "certificate/actions/confirm", headers, START)
            self.assert_error(result, 404, "NOT_FOUND")
            del headers[SESSION_HEADER]
            self.assert_error(api.dispatch("POST", BASE + "actions/start", headers, START), 401, "SESSION_REQUIRED")
        verifier.assert_not_called()
        self.assertEqual(self.gateway.calls, [])

    def test_web_reset_and_authorization_mutations_are_unavailable_even_with_native_header(self) -> None:
        for route in ("certificate", "clients", "authorization-requests"):
            self.assert_error(self.api.dispatch("GET", BASE + route, self.headers()), 404, "NOT_FOUND")
        for route in (
            "settings/port", "authorization/actions/allow", "authorization/actions/deny",
            "clients/actions/revoke", "audit/actions/clear", "reset/actions/prepare",
            "reset/actions/confirm", "reset/actions/confirm-web",
        ):
            for native in (False, True):
                with self.subTest(route=route, native=native):
                    response = self.api.dispatch("POST", BASE + route, self.headers(mutation=True, native=native), START)
                    self.assert_error(response, 404, "NOT_FOUND")
                    self.assertNotIn(NATIVE_CAPABILITY, str(response.body))
        self.assertEqual(self.gateway.calls, [])

    def test_host_origin_and_session_are_exactly_checked(self) -> None:
        for overrides, status, code in (
            ({"Host": "localhost:5173"}, 403, "INVALID_HOST"),
            ({"Origin": ORIGIN + "/"}, 403, "INVALID_ORIGIN"),
            ({SESSION_HEADER: SESSION + "x"}, 401, "SESSION_REQUIRED"),
            ({SESSION_HEADER: ""}, 401, "SESSION_REQUIRED"),
            ({"host": HOST}, 400, "INVALID_REQUEST"),
            ({SESSION_HEADER.lower(): SESSION}, 400, "INVALID_REQUEST"),
        ):
            with self.subTest(overrides=overrides):
                headers = {**self.headers(), **overrides}
                self.assert_error(self.api.dispatch("GET", BASE + "status", headers), status, code)
        for route in READS + ACTIONS:
            headers = self.headers(mutation=True)
            del headers[SESSION_HEADER]
            method = "POST" if route in ACTIONS else "GET"
            self.assert_error(self.api.dispatch(method, BASE + route, headers), 401, "SESSION_REQUIRED")
        self.assertEqual(self.gateway.calls, [])

    def test_origin_may_be_absent_for_native_read_but_wrong_value_never_matches(self) -> None:
        headers = {"Host": HOST, SESSION_HEADER: SESSION}
        self.assert_json_response(self.api.dispatch("GET", BASE + "status", headers), 200)
        headers["Origin"] = "http://localhost:5173"
        self.assert_error(self.api.dispatch("GET", BASE + "status", headers), 403, "INVALID_ORIGIN")

    def test_browser_mutation_requires_exact_origin(self) -> None:
        for route in ACTIONS:
            for origin in (None, ORIGIN + "/"):
                headers = self.headers(mutation=True)
                if origin is None:
                    del headers["Origin"]
                else:
                    headers["Origin"] = origin
                self.assert_error(self.api.dispatch("POST", BASE + route, headers, START), 403, "INVALID_ORIGIN")
        self.assertEqual(self.gateway.calls, [])

    def test_closed_mutation_body_rejects_unknown_and_missing_fields(self) -> None:
        for payload in (
            {**START, "extra": True}, {"request_id": "request-api-0001"}, {"expected_state_version": 0},
            {**START, "request_id": "short"}, {**START, "expected_state_version": True},
            {**START, "expected_state_version": -1}, {**START, "expected_state_version": "0"},
        ):
            with self.subTest(payload=payload):
                response = self.api.dispatch("POST", BASE + "actions/start", self.headers(mutation=True), payload)
                self.assert_error(response, 400, "INVALID_REQUEST")
        self.assertEqual(self.gateway.calls, [])

    def test_duplicate_request_ids_and_versions_are_rejected_before_mutation(self) -> None:
        for payload in (
            '{"request_id":"request-api-0001","request_id":"request-api-0002","expected_state_version":0}',
            b'{"request_id":"request-api-0003","expected_state_version":88,"expected_state_version":0}',
            r'{"request_id":"request-api-0004","request_\u0069d":"request-api-0004","expected_state_version":0}',
        ):
            with self.subTest(payload=payload):
                response = self.api.dispatch("POST", BASE + "actions/start", self.headers(mutation=True), payload)
                self.assert_error(response, 400, "INVALID_JSON")
        self.assertEqual(self.gateway.calls, [])
        self.assertEqual(self.gateway.snapshot["state_version"], 0)

    def test_malformed_json_is_rejected_before_mutation(self) -> None:
        for payload in (None, "[]", "null", "{", b"\xff", b" " * 8193):
            with self.subTest(length=len(payload) if payload else 0):
                response = self.api.dispatch("POST", BASE + "actions/start", self.headers(mutation=True), payload)
                self.assert_error(response, 400, "INVALID_JSON")
        self.assertEqual(self.gateway.calls, [])

    def test_mutation_requires_json_and_is_idempotent(self) -> None:
        for value in ("text/plain", ""):
            response = self.api.dispatch("POST", BASE + "actions/start", {**self.headers(), "Content-Type": value}, START)
            self.assert_error(response, 415, "UNSUPPORTED_MEDIA_TYPE")
        headers = self.headers(mutation=True)
        first = self.api.dispatch("POST", BASE + "actions/start", headers, json.dumps(START).encode())
        replay = self.api.dispatch("POST", BASE + "actions/start", headers, START)
        self.assert_json_response(first, 200)
        self.assertEqual(first, replay)
        reused = self.api.dispatch("POST", BASE + "actions/stop", headers, {**START, "expected_state_version": 1})
        self.assert_error(reused, 409, "REQUEST_ID_REUSED")
        self.assertEqual(self.gateway.calls, [("start", START["request_id"])])

    def test_version_conflict_is_actionable_and_does_not_mutate(self) -> None:
        response = self.api.dispatch(
            "POST", BASE + "actions/retry", self.headers(mutation=True), {**START, "expected_state_version": 9},
        )
        self.assert_error(response, 409, "STATE_VERSION_CONFLICT", retryable=True, version=0)
        self.assertEqual(self.gateway.calls, [])

    def test_sensitive_supervisor_output_is_blocked_without_echo(self) -> None:
        self.gateway.snapshot["diagnostics"]["private_key"] = "secret-material"
        response = self.api.dispatch("GET", BASE + "control-panel", self.headers())
        self.assert_error(response, 500, "RESPONSE_POLICY_VIOLATION")
        self.assertNotIn("secret-material", str(response.body))
        self.assertNotIn("private_key", str(response.body))

    def test_error_projection_never_returns_gateway_details_and_recovers(self) -> None:
        for exc, status, code in (
            (RuntimeError("private detail"), 503, "SUPERVISOR_UNAVAILABLE"),
            (GatewayActionError("private detail"), 409, "ACTION_REJECTED"),
        ):
            with patch.object(self.gateway, "start_service", side_effect=exc):
                response = self.api.dispatch("POST", BASE + "actions/start", self.headers(mutation=True), START)
                self.assert_error(response, status, code, retryable=status == 503)
                self.assertNotIn("private detail", str(response.body))
        self.assert_json_response(self.api.dispatch("POST", BASE + "actions/start", self.headers(mutation=True), START), 200)
        self.assertEqual(len(self.gateway.calls), 1)

    def test_read_routes_reject_bodies_and_non_audit_queries(self) -> None:
        for route in READS:
            response = self.api.dispatch("GET", BASE + route, self.headers(), b"{}")
            self.assert_error(response, 400, "INVALID_REQUEST")
            if route != "audit":
                response = self.api.dispatch("GET", BASE + route, self.headers(), query={"page": ["1"]})
                self.assert_error(response, 400, "INVALID_REQUEST")

    def test_method_and_route_fail_closed(self) -> None:
        for route in READS + ACTIONS:
            wrong = "POST" if route in READS else "GET"
            for method in (wrong, "PUT", "DELETE"):
                with self.subTest(route=route, method=method):
                    response = self.api.dispatch(method, BASE + route, self.headers(mutation=True), START)
                    self.assert_error(response, 405, "METHOD_NOT_ALLOWED")
        self.assert_error(self.api.dispatch("GET", BASE + "unknown", self.headers()), 404, "NOT_FOUND")
        self.assertEqual(self.gateway.calls, [])


if __name__ == "__main__":
    unittest.main()
