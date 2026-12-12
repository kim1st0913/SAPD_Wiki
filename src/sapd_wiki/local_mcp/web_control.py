"""Browser-safe MCP control projection for Web development."""

from __future__ import annotations

import secrets
from copy import deepcopy
from threading import RLock
from typing import Any, Mapping

from .control_api import ControlApi
from .control_models import GatewayActionError
from .control_service import ControlService
from .dev_supervisor import DevSidecarSupervisor


class BrowserOnlySupervisorGateway:
    """A deterministic browser projection used when no desktop owner exists."""

    def __init__(
        self,
        *,
        release_channel: str = "dev",
        configured_port: int = 28775,
        allow_synthetic_service_control: bool = False,
    ) -> None:
        self._allow_synthetic_service_control = allow_synthetic_service_control
        self._lock = RLock()
        self._snapshot = self._make_snapshot(
            release_channel=release_channel,
            configured_port=configured_port,
            allow_service_control=allow_synthetic_service_control,
        )

    @staticmethod
    def _make_snapshot(
        *,
        release_channel: str,
        configured_port: int,
        allow_service_control: bool,
    ) -> dict[str, Any]:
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
                "configured_port": configured_port,
                "bind_host": "127.0.0.1",
                "canonical_url": f"http://127.0.0.1:{configured_port}/mcp",
                "transport": "streamable_http",
                "auth_mode": "none",
                "release_channel": release_channel,
                "control_capabilities": {
                    "service_control": allow_service_control,
                    "port_configuration": False,
                    "diagnostics_check": allow_service_control,
                },
            },
            "diagnostics": {
                "overall_state": "unknown",
                "last_checked_at": None,
                "checks": [
                    {
                        "check_id": "desktop_runtime",
                        "status": "unknown",
                        "error_code": None,
                        "recovery_action": "open_desktop_app",
                    }
                ],
            },
            "recent_errors": [],
        }

    def read_snapshot(self) -> Mapping[str, Any]:
        with self._lock:
            return deepcopy(self._snapshot)

    def _mutate_service(
        self,
        *,
        expected_state_version: int,
        desired_state: str,
        service_state: str,
    ) -> Mapping[str, Any]:
        if not self._allow_synthetic_service_control:
            raise GatewayActionError("ACTION_REJECTED")
        with self._lock:
            current_version = self._snapshot["state_version"]
            if expected_state_version != current_version:
                raise GatewayActionError(
                    "STATE_VERSION_CONFLICT",
                    current_state_version=current_version,
                )
            self._snapshot["state_version"] += 1
            self._snapshot["status"].update(
                {
                    "desired_state": desired_state,
                    "service_state": service_state,
                    "last_success_at": None,
                    "recoverable_error": None,
                }
            )
            self._snapshot["settings"]["enabled"] = desired_state == "enabled"
            self._snapshot["diagnostics"]["overall_state"] = "ready"
            return {
                "state_version": self._snapshot["state_version"],
                "result": "completed",
                "changed": True,
            }

    def start_service(self, *, request_id: str, expected_state_version: int) -> Mapping[str, Any]:
        del request_id
        return self._mutate_service(
            expected_state_version=expected_state_version,
            desired_state="enabled",
            service_state="ready",
        )

    def stop_service(self, *, request_id: str, expected_state_version: int) -> Mapping[str, Any]:
        del request_id
        return self._mutate_service(
            expected_state_version=expected_state_version,
            desired_state="disabled",
            service_state="stopped",
        )

    def retry_service(self, *, request_id: str, expected_state_version: int) -> Mapping[str, Any]:
        del request_id
        return self._mutate_service(
            expected_state_version=expected_state_version,
            desired_state="enabled",
            service_state="ready",
        )

    def check_service(self, *, request_id: str, expected_state_version: int) -> Mapping[str, Any]:
        del request_id
        return self._mutate_service(
            expected_state_version=expected_state_version,
            desired_state=self._snapshot["status"]["desired_state"],
            service_state=self._snapshot["status"]["service_state"],
        )


def build_browser_control_api(
    *,
    expected_host: str,
    expected_origin: str,
    session_token: str,
    release_channel: str = "dev",
    configured_port: int = 28775,
    allow_synthetic_service_control: bool = False,
) -> ControlApi:
    if not session_token:
        raise ValueError("session_token is required")
    service = ControlService(
        BrowserOnlySupervisorGateway(
            release_channel=release_channel,
            configured_port=configured_port,
            allow_synthetic_service_control=allow_synthetic_service_control,
        )
    )
    return ControlApi(
        service,
        expected_host=expected_host,
        expected_origin=expected_origin,
        session_verifier=lambda supplied: secrets.compare_digest(supplied, session_token),
    )


def build_dev_control_api(
    *,
    expected_host: str,
    expected_origin: str,
    session_token: str,
    supervisor: DevSidecarSupervisor,
    **_legacy_options: object,
) -> ControlApi:
    if not session_token:
        raise ValueError("session_token is required")
    return ControlApi(
        ControlService(supervisor),
        expected_host=expected_host,
        expected_origin=expected_origin,
        session_verifier=lambda supplied: secrets.compare_digest(supplied, session_token),
    )
