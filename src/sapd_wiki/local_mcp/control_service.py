"""Small, closed orchestration layer for the local MCP service controls."""

from __future__ import annotations

from collections import OrderedDict
from copy import deepcopy
import json
from threading import RLock
from typing import Any, Callable, Mapping, Protocol, runtime_checkable

from .control_models import (
    CONTROL_CONTRACT_VERSION,
    ControlError,
    GatewayActionError,
    StateVersionConflict,
    assert_safe_response,
    require_bool,
    require_closed_object,
    require_enum,
    require_int,
    require_nullable_string,
    require_string,
    validate_expected_state_version,
    validate_opaque_id,
)


@runtime_checkable
class SupervisorGateway(Protocol):
    def read_snapshot(self) -> Mapping[str, Any]: ...

    def read_connections(self) -> list[Mapping[str, Any]]: ...

    def read_audit_page(self, *, page: int, page_size: int) -> Mapping[str, Any]: ...

    def start_service(self, *, request_id: str, expected_state_version: int) -> Mapping[str, Any]: ...

    def stop_service(self, *, request_id: str, expected_state_version: int) -> Mapping[str, Any]: ...

    def retry_service(self, *, request_id: str, expected_state_version: int) -> Mapping[str, Any]: ...

    def check_service(self, *, request_id: str, expected_state_version: int) -> Mapping[str, Any]: ...


_DESIRED_STATES = frozenset({"disabled", "enabled"})
_SERVICE_STATES = frozenset({"stopped", "starting", "ready", "stopping", "error"})
_DIAGNOSTIC_STATES = frozenset({"ready", "degraded", "blocked", "unknown"})
_CHECK_STATES = frozenset({"pass", "warning", "fail", "unknown"})
_ACTION_RESULT_STATES = frozenset({"completed", "accepted"})
_CONNECTION_STATES = frozenset({"observed", "historical"})
_AUDIT_STATES = frozenset({"ready", "degraded", "disabled", "unknown"})


class ControlService:
    """Project supervisor state and serialize idempotent start/stop actions."""

    def __init__(self, gateway: SupervisorGateway, *, idempotency_capacity: int = 128) -> None:
        if idempotency_capacity < 1:
            raise ValueError("idempotency_capacity must be positive")
        self._gateway = gateway
        self._idempotency_capacity = idempotency_capacity
        self._idempotency: OrderedDict[str, tuple[str, dict[str, Any]]] = OrderedDict()
        self._mutation_lock = RLock()

    def get_control_panel(self) -> dict[str, Any]:
        return self._read_projected_snapshot()

    def get_status(self) -> dict[str, Any]:
        snapshot = self._read_projected_snapshot()
        return self._envelope(snapshot["state_version"], snapshot["status"])

    def get_settings(self) -> dict[str, Any]:
        snapshot = self._read_projected_snapshot()
        return self._envelope(snapshot["state_version"], snapshot["settings"])

    def get_diagnostics(self) -> dict[str, Any]:
        snapshot = self._read_projected_snapshot()
        return self._envelope(snapshot["state_version"], snapshot["diagnostics"])

    def get_errors(self) -> dict[str, Any]:
        snapshot = self._read_projected_snapshot()
        return self._envelope(snapshot["state_version"], snapshot["recent_errors"])

    def get_connections(self) -> dict[str, Any]:
        snapshot = self._read_projected_snapshot()
        reader = getattr(self._gateway, "read_connections", None)
        try:
            raw = reader() if callable(reader) else []
            data = self._project_connections(raw)
        except ControlError:
            raise
        except Exception as exc:
            raise ControlError("SUPERVISOR_UNAVAILABLE", status=503, retryable=True) from exc
        return self._envelope(snapshot["state_version"], data)

    def get_audit_page(self, *, page: int = 1, page_size: int = 10) -> dict[str, Any]:
        if isinstance(page, bool) or not isinstance(page, int) or page < 1:
            raise ControlError("INVALID_REQUEST", status=400)
        if isinstance(page_size, bool) or not isinstance(page_size, int) or page_size != 10:
            raise ControlError("INVALID_REQUEST", status=400)
        snapshot = self._read_projected_snapshot()
        reader = getattr(self._gateway, "read_audit_page", None)
        try:
            raw = (
                reader(page=page, page_size=page_size)
                if callable(reader)
                else self._empty_audit_page(page=page, page_size=page_size)
            )
            data = self._project_audit_page(raw)
        except ControlError:
            raise
        except Exception as exc:
            raise ControlError("SUPERVISOR_UNAVAILABLE", status=503, retryable=True) from exc
        return self._envelope(snapshot["state_version"], data)

    def start(self, *, request_id: str, expected_state_version: int) -> dict[str, Any]:
        return self._simple_mutation(
            "start",
            request_id,
            expected_state_version,
            lambda: self._gateway.start_service(
                request_id=request_id,
                expected_state_version=expected_state_version,
            ),
        )

    def stop(self, *, request_id: str, expected_state_version: int) -> dict[str, Any]:
        return self._simple_mutation(
            "stop",
            request_id,
            expected_state_version,
            lambda: self._gateway.stop_service(
                request_id=request_id,
                expected_state_version=expected_state_version,
            ),
        )

    def retry(self, *, request_id: str, expected_state_version: int) -> dict[str, Any]:
        return self._simple_mutation(
            "retry",
            request_id,
            expected_state_version,
            lambda: self._gateway.retry_service(
                request_id=request_id,
                expected_state_version=expected_state_version,
            ),
        )

    def check_service(self, *, request_id: str, expected_state_version: int) -> dict[str, Any]:
        return self._simple_mutation(
            "check",
            request_id,
            expected_state_version,
            lambda: self._gateway.check_service(
                request_id=request_id,
                expected_state_version=expected_state_version,
            ),
        )

    def _simple_mutation(
        self,
        action: str,
        request_id: str,
        expected_state_version: int,
        operation: Callable[[], Mapping[str, Any]],
    ) -> dict[str, Any]:
        request_id = validate_opaque_id(request_id)
        expected_state_version = validate_expected_state_version(expected_state_version)
        operation_key = json.dumps(
            {"action": action, "expected_state_version": expected_state_version},
            sort_keys=True,
            separators=(",", ":"),
        )
        with self._mutation_lock:
            cached = self._idempotency.get(request_id)
            if cached is not None:
                cached_key, cached_response = cached
                if cached_key != operation_key:
                    raise ControlError("REQUEST_ID_REUSED", status=409)
                self._idempotency.move_to_end(request_id)
                return deepcopy(cached_response)

            snapshot = self._read_projected_snapshot()
            current_version = snapshot["state_version"]
            if current_version != expected_state_version:
                raise StateVersionConflict(current_version)
            try:
                raw_result = operation()
            except ControlError:
                raise
            except Exception as exc:
                raise ControlError(
                    "SUPERVISOR_UNAVAILABLE",
                    status=503,
                    retryable=True,
                ) from exc
            assert_safe_response(raw_result)
            response = self._project_action_result(raw_result)
            self._idempotency[request_id] = (operation_key, deepcopy(response))
            self._idempotency.move_to_end(request_id)
            while len(self._idempotency) > self._idempotency_capacity:
                self._idempotency.popitem(last=False)
            return response

    def _read_projected_snapshot(self) -> dict[str, Any]:
        try:
            raw = self._gateway.read_snapshot()
        except ControlError:
            raise
        except Exception as exc:
            raise ControlError("SUPERVISOR_UNAVAILABLE", status=503, retryable=True) from exc
        assert_safe_response(raw)
        return self._project_snapshot(raw)

    @staticmethod
    def _envelope(state_version: int, data: Any) -> dict[str, Any]:
        response = {
            "contract_version": CONTROL_CONTRACT_VERSION,
            "state_version": state_version,
            "data": data,
        }
        assert_safe_response(response)
        return response

    @staticmethod
    def _project_snapshot(raw: Mapping[str, Any]) -> dict[str, Any]:
        source = require_closed_object(
            raw,
            required=frozenset(
                {"state_version", "status", "settings", "diagnostics", "recent_errors"}
            ),
            error_code="SNAPSHOT_INVALID",
        )
        state_version = require_int(source["state_version"], error_code="SNAPSHOT_INVALID")
        status = ControlService._project_status(source["status"])
        settings = ControlService._project_settings(source["settings"])
        diagnostics = ControlService._project_diagnostics(source["diagnostics"])
        recent_errors = ControlService._project_errors(source["recent_errors"])
        result = {
            "contract_version": CONTROL_CONTRACT_VERSION,
            "state_version": state_version,
            "status": status,
            "settings": settings,
            "diagnostics": diagnostics,
            "recent_errors": recent_errors,
        }
        assert_safe_response(result)
        return result

    @staticmethod
    def _project_connections(raw: Any) -> list[dict[str, Any]]:
        if not isinstance(raw, list):
            raise ControlError("SNAPSHOT_INVALID", status=502)
        projected: list[dict[str, Any]] = []
        required = frozenset(
            {
                "connection_id",
                "display_name",
                "client_version",
                "protocol_version",
                "first_connected_at",
                "last_connected_at",
                "last_tool_call_at",
                "status",
            }
        )
        for raw_connection in raw:
            connection = require_closed_object(
                raw_connection,
                required=required,
                error_code="SNAPSHOT_INVALID",
            )
            projected.append(
                {
                    "connection_id": require_string(
                        connection["connection_id"], minimum=1, maximum=160
                    ),
                    "display_name": require_string(
                        connection["display_name"], minimum=1, maximum=128
                    ),
                    "client_version": require_nullable_string(connection["client_version"]),
                    "protocol_version": require_nullable_string(connection["protocol_version"]),
                    "first_connected_at": require_nullable_string(
                        connection["first_connected_at"]
                    ),
                    "last_connected_at": require_nullable_string(
                        connection["last_connected_at"]
                    ),
                    "last_tool_call_at": require_nullable_string(
                        connection["last_tool_call_at"]
                    ),
                    "status": require_enum(connection["status"], _CONNECTION_STATES),
                }
            )
        return projected

    @staticmethod
    def _empty_audit_page(*, page: int, page_size: int) -> dict[str, Any]:
        return {
            "state": "unknown",
            "enabled": False,
            "event_count": 0,
            "last_event_at": None,
            "retention_days": 0,
            "max_events": 0,
            "retention_bytes": 0,
            "auto_prune_audit": False,
            "display_limit": 0,
            "page": page,
            "page_size": page_size,
            "page_count": 1,
            "recent_events": [],
        }

    @staticmethod
    def _project_audit_page(raw: Any) -> dict[str, Any]:
        source = require_closed_object(
            raw,
            required=frozenset(
                {
                    "state",
                    "enabled",
                    "event_count",
                    "last_event_at",
                    "retention_days",
                    "max_events",
                    "retention_bytes",
                    "auto_prune_audit",
                    "display_limit",
                    "page",
                    "page_size",
                    "page_count",
                    "recent_events",
                }
            ),
            error_code="SNAPSHOT_INVALID",
        )
        recent_raw = source["recent_events"]
        if not isinstance(recent_raw, list) or len(recent_raw) > 30:
            raise ControlError("SNAPSHOT_INVALID", status=502)
        events: list[dict[str, Any]] = []
        event_fields = frozenset(
            {
                "occurred_at",
                "first_occurred_at",
                "last_occurred_at",
                "occurrence_count",
                "event_type",
                "tool_name",
                "result_code",
                "returned_count",
                "duration_ms",
                "correlation_id",
            }
        )
        for raw_event in recent_raw:
            event = require_closed_object(
                raw_event,
                required=event_fields,
                error_code="SNAPSHOT_INVALID",
            )
            events.append(
                {
                    "occurred_at": require_string(event["occurred_at"], minimum=1),
                    "first_occurred_at": require_string(
                        event["first_occurred_at"], minimum=1
                    ),
                    "last_occurred_at": require_string(
                        event["last_occurred_at"], minimum=1
                    ),
                    "occurrence_count": require_int(
                        event["occurrence_count"], minimum=1, maximum=1000000
                    ),
                    "event_type": require_string(event["event_type"], minimum=1, maximum=64),
                    "tool_name": require_nullable_string(event["tool_name"], maximum=128),
                    "result_code": require_string(event["result_code"], minimum=1, maximum=64),
                    "returned_count": (
                        None
                        if event["returned_count"] is None
                        else require_int(event["returned_count"], maximum=1000000)
                    ),
                    "duration_ms": (
                        None
                        if event["duration_ms"] is None
                        else require_int(event["duration_ms"], maximum=3600000)
                    ),
                    "correlation_id": require_nullable_string(
                        event["correlation_id"], maximum=128
                    ),
                }
            )
        return {
            "state": require_enum(source["state"], _AUDIT_STATES),
            "enabled": require_bool(source["enabled"]),
            "event_count": require_int(source["event_count"]),
            "last_event_at": require_nullable_string(source["last_event_at"]),
            "retention_days": require_int(source["retention_days"], maximum=3650),
            "max_events": require_int(source["max_events"], maximum=1000000),
            "retention_bytes": require_int(source["retention_bytes"], maximum=1024 * 1024 * 1024),
            "auto_prune_audit": require_bool(source["auto_prune_audit"]),
            "display_limit": require_int(source["display_limit"], maximum=1000000),
            "page": require_int(source["page"], minimum=1, maximum=1000000),
            "page_size": require_int(source["page_size"], minimum=1, maximum=100),
            "page_count": require_int(source["page_count"], minimum=1, maximum=1000000),
            "recent_events": events,
        }

    @staticmethod
    def _project_status(raw: Any) -> dict[str, Any]:
        source = require_closed_object(
            raw,
            required=frozenset({"desired_state", "service_state", "last_success_at", "recoverable_error"}),
            error_code="SNAPSHOT_INVALID",
        )
        desired_state = require_enum(source["desired_state"], _DESIRED_STATES)
        service_state = require_enum(source["service_state"], _SERVICE_STATES)
        recoverable = source["recoverable_error"]
        if recoverable is not None:
            recoverable_source = require_closed_object(
                recoverable,
                required=frozenset({"code", "recovery_action"}),
                error_code="SNAPSHOT_INVALID",
            )
            recoverable = {
                "code": require_string(recoverable_source["code"], minimum=1),
                "recovery_action": require_string(recoverable_source["recovery_action"], minimum=1),
            }
        return {
            "desired_state": desired_state,
            "service_state": service_state,
            "last_success_at": require_nullable_string(source["last_success_at"]),
            "recoverable_error": recoverable,
        }

    @staticmethod
    def _project_settings(raw: Any) -> dict[str, Any]:
        source = require_closed_object(
            raw,
            required=frozenset(
                {
                    "enabled",
                    "configured_port",
                    "bind_host",
                    "canonical_url",
                    "transport",
                    "auth_mode",
                    "release_channel",
                    "control_capabilities",
                }
            ),
            error_code="SNAPSHOT_INVALID",
        )
        caps = require_closed_object(
            source["control_capabilities"],
            required=frozenset({"service_control", "port_configuration", "diagnostics_check"}),
            error_code="SNAPSHOT_INVALID",
        )
        configured_port = require_int(source["configured_port"], minimum=1024, maximum=65535)
        bind_host = require_string(source["bind_host"], minimum=1, maximum=64)
        if bind_host != "127.0.0.1":
            raise ControlError("SNAPSHOT_INVALID", status=502)
        canonical_url = require_string(source["canonical_url"], minimum=1, maximum=256)
        if canonical_url != f"http://127.0.0.1:{configured_port}/mcp":
            raise ControlError("SNAPSHOT_INVALID", status=502)
        transport = require_string(source["transport"], minimum=1, maximum=64)
        if transport != "streamable_http":
            raise ControlError("SNAPSHOT_INVALID", status=502)
        auth_mode = require_string(source["auth_mode"], minimum=1, maximum=64)
        if auth_mode != "none":
            raise ControlError("SNAPSHOT_INVALID", status=502)
        release_channel = require_string(
            source["release_channel"],
            minimum=1,
            maximum=32,
        )
        return {
            "enabled": require_bool(source["enabled"]),
            "configured_port": configured_port,
            "bind_host": bind_host,
            "canonical_url": canonical_url,
            "transport": transport,
            "auth_mode": auth_mode,
            "release_channel": release_channel,
            "control_capabilities": {
                key: require_bool(caps[key])
                for key in ("service_control", "port_configuration", "diagnostics_check")
            },
        }

    @staticmethod
    def _project_diagnostics(raw: Any) -> dict[str, Any]:
        source = require_closed_object(
            raw,
            required=frozenset({"overall_state", "last_checked_at", "checks"}),
            error_code="SNAPSHOT_INVALID",
        )
        checks_raw = source["checks"]
        if not isinstance(checks_raw, list) or len(checks_raw) > 16:
            raise ControlError("SNAPSHOT_INVALID", status=502)
        checks: list[dict[str, Any]] = []
        for raw_check in checks_raw:
            check = require_closed_object(
                raw_check,
                required=frozenset({"check_id", "status", "error_code", "recovery_action"}),
                error_code="SNAPSHOT_INVALID",
            )
            checks.append(
                {
                    "check_id": require_string(check["check_id"], minimum=1, maximum=64),
                    "status": require_enum(check["status"], _CHECK_STATES),
                    "error_code": require_nullable_string(check["error_code"]),
                    "recovery_action": require_nullable_string(check["recovery_action"]),
                }
            )
        return {
            "overall_state": require_enum(source["overall_state"], _DIAGNOSTIC_STATES),
            "last_checked_at": require_nullable_string(source["last_checked_at"]),
            "checks": checks,
        }

    @staticmethod
    def _project_errors(raw: Any) -> list[dict[str, Any]]:
        if not isinstance(raw, list) or len(raw) > 20:
            raise ControlError("SNAPSHOT_INVALID", status=502)
        projected: list[dict[str, Any]] = []
        for raw_error in raw:
            error = require_closed_object(
                raw_error,
                required=frozenset({"occurred_at", "code", "recovery_action"}),
                error_code="SNAPSHOT_INVALID",
            )
            projected.append(
                {
                    "occurred_at": require_string(error["occurred_at"], minimum=1),
                    "code": require_string(error["code"], minimum=1, maximum=64),
                    "recovery_action": require_string(error["recovery_action"], minimum=1, maximum=128),
                }
            )
        return projected

    @staticmethod
    def _project_action_result(raw: Mapping[str, Any]) -> dict[str, Any]:
        source = require_closed_object(
            raw,
            required=frozenset({"state_version", "result", "changed"}),
            error_code="SNAPSHOT_INVALID",
        )
        response = {
            "contract_version": CONTROL_CONTRACT_VERSION,
            "state_version": require_int(source["state_version"], error_code="SNAPSHOT_INVALID"),
            "result": require_enum(source["result"], _ACTION_RESULT_STATES),
            "changed": require_bool(source["changed"]),
        }
        assert_safe_response(response)
        return response
