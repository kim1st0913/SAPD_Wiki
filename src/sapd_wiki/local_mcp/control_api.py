"""HTTP-shaped adapter for the session-protected MCP control service."""

from __future__ import annotations

import json
from typing import Any, Mapping, Protocol

from .control_models import (
    SESSION_HEADER,
    ControlApiRequest,
    ControlApiResponse,
    ControlError,
    assert_safe_response,
    require_closed_object,
)
from .control_service import ControlService


_READ_ROUTES = {
    "/api/v1/mcp/control-panel": "get_control_panel",
    "/api/v1/mcp/status": "get_status",
    "/api/v1/mcp/settings": "get_settings",
    "/api/v1/mcp/diagnostics": "get_diagnostics",
    "/api/v1/mcp/errors": "get_errors",
    "/api/v1/mcp/connections": "get_connections",
}
_MUTATION_ROUTES = {
    "/api/v1/mcp/actions/start": "start",
    "/api/v1/mcp/actions/stop": "stop",
    "/api/v1/mcp/actions/retry": "retry",
    "/api/v1/mcp/diagnostics/actions/check": "check_service",
}
_COMMON_MUTATION_FIELDS = frozenset({"request_id", "expected_state_version"})
_JSON_BODY_LIMIT = 8192


class SessionVerifier(Protocol):
    def __call__(self, supplied_session: str) -> bool: ...


class ControlApi:
    """Dispatch a closed local API without exposing MCP setup internals."""

    def __init__(
        self,
        service: ControlService,
        *,
        expected_host: str,
        expected_origin: str,
        session_verifier: SessionVerifier,
        **_legacy_options: object,
    ) -> None:
        if not expected_host or not expected_origin or not callable(session_verifier):
            raise ValueError("expected_host, expected_origin and session_verifier are required")
        self._service = service
        self._expected_host = expected_host
        self._expected_origin = expected_origin
        self._session_verifier = session_verifier

    def dispatch(
        self,
        method: str,
        path: str,
        headers: Mapping[str, str],
        body: bytes | str | Mapping[str, Any] | None = None,
        query: Mapping[str, list[str]] | None = None,
    ) -> ControlApiResponse:
        return self.handle(ControlApiRequest(method, path, headers, body, query))

    def handle(self, request: ControlApiRequest) -> ControlApiResponse:
        try:
            method = request.method.upper() if isinstance(request.method, str) else ""
            path = request.path if isinstance(request.path, str) else ""
            headers = self._validate_request_boundary(
                request.headers,
                require_origin=method == "POST" and path in _MUTATION_ROUTES,
            )
            if path in _READ_ROUTES:
                if method != "GET":
                    raise ControlError("METHOD_NOT_ALLOWED", status=405)
                self._require_empty_body(request.body)
                self._require_empty_query(request.query)
                return self._success(getattr(self._service, _READ_ROUTES[path])())
            if path == "/api/v1/mcp/audit":
                if method != "GET":
                    raise ControlError("METHOD_NOT_ALLOWED", status=405)
                self._require_empty_body(request.body)
                page, page_size = self._parse_audit_query(request.query)
                return self._success(
                    self._service.get_audit_page(page=page, page_size=page_size)
                )
            if path in _MUTATION_ROUTES:
                if method != "POST":
                    raise ControlError("METHOD_NOT_ALLOWED", status=405)
                if not self._is_json_content_type(headers.get("content-type", "")):
                    raise ControlError("UNSUPPORTED_MEDIA_TYPE", status=415)
                payload = self._parse_json_object(request.body)
                action = _MUTATION_ROUTES[path]
                source = require_closed_object(payload, required=_COMMON_MUTATION_FIELDS)
                return self._success(
                    getattr(self._service, action)(
                        request_id=source["request_id"],
                        expected_state_version=source["expected_state_version"],
                    )
                )
            raise ControlError("NOT_FOUND", status=404)
        except ControlError as exc:
            return self._error(exc)
        except Exception:
            return self._error(ControlError("INTERNAL_ERROR", status=500))

    def _validate_request_boundary(
        self,
        raw_headers: Mapping[str, str],
        *,
        require_origin: bool,
    ) -> dict[str, str]:
        if not isinstance(raw_headers, Mapping):
            raise ControlError("INVALID_REQUEST", status=400)
        headers: dict[str, str] = {}
        for raw_name, raw_value in raw_headers.items():
            if not isinstance(raw_name, str) or not isinstance(raw_value, str):
                raise ControlError("INVALID_REQUEST", status=400)
            name = raw_name.casefold()
            if name in headers:
                raise ControlError("INVALID_REQUEST", status=400)
            headers[name] = raw_value
        if headers.get("host") != self._expected_host:
            raise ControlError("INVALID_HOST", status=403)
        origin = headers.get("origin")
        if require_origin and origin != self._expected_origin:
            raise ControlError("INVALID_ORIGIN", status=403)
        if origin is not None and origin != self._expected_origin:
            raise ControlError("INVALID_ORIGIN", status=403)
        supplied_session = headers.get(SESSION_HEADER.casefold(), "")
        if not supplied_session or not self._session_verifier(supplied_session):
            raise ControlError("SESSION_REQUIRED", status=401)
        return headers

    @staticmethod
    def _is_json_content_type(value: str) -> bool:
        return value.split(";", 1)[0].strip().casefold() == "application/json"

    @staticmethod
    def _unique_json_object(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
        # Reject ambiguous request IDs and versions before idempotency checks.
        result = dict(pairs)
        if len(result) != len(pairs):
            raise ControlError("INVALID_JSON", status=400)
        return result

    @staticmethod
    def _parse_json_object(body: bytes | str | Mapping[str, Any] | None) -> Mapping[str, Any]:
        if isinstance(body, Mapping):
            payload = body
        else:
            if body is None:
                raise ControlError("INVALID_JSON", status=400)
            raw = body.encode("utf-8") if isinstance(body, str) else body
            if not isinstance(raw, bytes) or len(raw) > _JSON_BODY_LIMIT:
                raise ControlError("INVALID_JSON", status=400)
            try:
                payload = json.loads(raw.decode("utf-8"), object_pairs_hook=ControlApi._unique_json_object)
            except (UnicodeDecodeError, json.JSONDecodeError) as exc:
                raise ControlError("INVALID_JSON", status=400) from exc
        if not isinstance(payload, Mapping):
            raise ControlError("INVALID_JSON", status=400)
        return payload

    @staticmethod
    def _require_empty_body(body: bytes | str | Mapping[str, Any] | None) -> None:
        if body not in (None, b"", ""):
            raise ControlError("INVALID_REQUEST", status=400)

    @staticmethod
    def _require_empty_query(query: Mapping[str, list[str]] | None) -> None:
        if query:
            raise ControlError("INVALID_REQUEST", status=400)

    @staticmethod
    def _parse_audit_query(query: Mapping[str, list[str]] | None) -> tuple[int, int]:
        if not query:
            return 1, 10
        if set(query) - {"page", "page_size"}:
            raise ControlError("INVALID_REQUEST", status=400)

        def one(name: str, default: int) -> int:
            values = query.get(name)
            if values is None:
                return default
            if not isinstance(values, list) or len(values) != 1:
                raise ControlError("INVALID_REQUEST", status=400)
            try:
                value = int(values[0])
            except (TypeError, ValueError) as exc:
                raise ControlError("INVALID_REQUEST", status=400) from exc
            return value

        return one("page", 1), one("page_size", 10)

    @staticmethod
    def _success(body: Mapping[str, Any]) -> ControlApiResponse:
        assert_safe_response(body)
        return ControlApiResponse(
            status=200,
            headers={"content-type": "application/json", "cache-control": "no-store"},
            body=body,
        )

    @staticmethod
    def _error(error: ControlError) -> ControlApiResponse:
        body: dict[str, Any] = {
            "error": error.code,
            "message": error.public_message,
            "retryable": error.retryable,
        }
        if error.current_state_version is not None:
            body["current_state_version"] = error.current_state_version
        return ControlApiResponse(
            status=error.status,
            headers={"content-type": "application/json", "cache-control": "no-store"},
            body=body,
        )
