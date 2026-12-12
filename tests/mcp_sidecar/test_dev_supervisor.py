from __future__ import annotations

import http.client
import os
import socket
import ssl
import sys
import tempfile
import time
import unittest
from dataclasses import replace
from pathlib import Path
from unittest.mock import patch

from sapd_wiki.local_mcp.control_models import GatewayActionError
from sapd_wiki.local_mcp.control_service import ControlService
from sapd_wiki.local_mcp.certificate_trust import FakeCurrentUserTrustAdapter
from sapd_wiki.local_mcp.dev_supervisor import (
    DevSidecarSupervisor,
    _project_grouped_audit_events,
    _sidecar_command_prefix,
)
from sapd_wiki.local_mcp.platform_secrets import SecretCustodyError
from sapd_wiki.local_mcp.secret_transport import (
    create_parent_secret_channel,
)
from sapd_wiki.local_mcp.tls import (
    InMemorySecretProvider,
    KEY_PASSPHRASE_IPC_UNSAFE,
    TLSIdentityError,
)


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as candidate:
        candidate.bind(("127.0.0.1", 0))
        return int(candidate.getsockname()[1])


def provision_certificate(supervisor: DevSidecarSupervisor) -> dict:
    prepared = supervisor.prepare_certificate_action(
        action="certificate_provision",
        request_id="request-certificate-test-prepare",
        expected_state_version=supervisor.read_snapshot()["state_version"],
    )
    supervisor.confirm_certificate_action(
        confirmation_id=prepared["confirmation_id"],
        request_id="request-certificate-test-confirm",
        expected_state_version=prepared["state_version"],
    )
    return dict(supervisor.read_snapshot()["certificate"])


def wait_for_service_state(
    supervisor: DevSidecarSupervisor,
    expected: str,
    *,
    timeout: float = 8.0,
) -> dict:
    deadline = time.time() + timeout
    snapshot = dict(supervisor.read_snapshot())
    while time.time() < deadline:
        snapshot = dict(supervisor.read_snapshot())
        if snapshot["status"]["service_state"] == expected:
            return snapshot
        time.sleep(0.05)
    return snapshot


class UnsafeSecretChannel:
    def __init__(self) -> None:
        self._delegate = create_parent_secret_channel()

    @property
    def endpoint_kind(self):
        return self._delegate.endpoint_kind

    @property
    def child_endpoint(self):
        return self._delegate.child_endpoint

    def popen_kwargs(self):
        return self._delegate.popen_kwargs()

    def close_child_copy(self):
        self._delegate.close_child_copy()

    def close(self):
        self._delegate.close()

    def deliver(self, **_kwargs: object):
        self.close()
        raise TLSIdentityError(KEY_PASSPHRASE_IPC_UNSAFE)


class LockedSecretProvider(InMemorySecretProvider):
    def put_secret(self, reference: str, secret: bytes) -> None:
        del reference, secret
        raise SecretCustodyError("SECRET_STORE_UNAVAILABLE")


class RecordingSecretProvider(InMemorySecretProvider):
    def __init__(self) -> None:
        super().__init__()
        self.last_reference: str | None = None
        self.last_secret: bytes | None = None

    def put_secret(self, reference: str, secret: bytes) -> None:
        self.last_reference = reference
        self.last_secret = bytes(secret)
        super().put_secret(reference, secret)


class ToggleSecretProvider(InMemorySecretProvider):
    def __init__(self) -> None:
        super().__init__()
        self.temporarily_unavailable = False

    def get_secret(self, reference: str) -> bytes | None:
        if self.temporarily_unavailable:
            raise SecretCustodyError("SECRET_STORE_UNAVAILABLE")
        return super().get_secret(reference)


class RepairableAccessDeniedSecretProvider(RecordingSecretProvider):
    access_repair_available = True

    def __init__(self) -> None:
        super().__init__()
        self.access_denied = False
        self.repair_error: str | None = None
        self.repaired_references: list[str] = []

    def get_secret(self, reference: str) -> bytes | None:
        if self.access_denied:
            raise SecretCustodyError("SECRET_AUTH_OR_ACCESS_DENIED")
        return super().get_secret(reference)

    def repair_access(self, reference: str) -> None:
        self.repaired_references.append(reference)
        if self.repair_error is not None:
            raise SecretCustodyError(self.repair_error)
        self.access_denied = False

    def stored_secret_bytes(self, reference: str) -> bytes | None:
        value = self._values.get(reference)
        return bytes(value) if value is not None else None


class VolatileVerifiedAtTrust(FakeCurrentUserTrustAdapter):
    def __init__(self) -> None:
        super().__init__()
        self.inspection_count = 0

    def inspect_target(self, target):
        inspection = super().inspect_target(target)
        self.inspection_count += 1
        return replace(
            inspection,
            verified_at=f"2026-07-24T09:00:{self.inspection_count:02d}Z",
        )


class DevSupervisorTests(unittest.TestCase):
    def test_persistent_runtime_reopen_preserves_identity_and_observed_connection(
        self,
    ) -> None:
        with tempfile.TemporaryDirectory(prefix="sapd-mcp-persistent-") as temporary:
            runtime_root = Path(temporary) / "runtime"
            first = DevSidecarSupervisor(
                configured_port=28776,
                runtime_root=runtime_root,
                cleanup_on_close=False,
                anonymous_http=True,
            )
            try:
                first._store.save_observed_connection(
                    client_name="Persistent fixture",
                    client_version="test-client",
                    protocol_version="2025-06-18",
                    connection_id="observed:persistent-fixture",
                )
                first_runtime_id = first.runtime_id
                first_instance_id = first._instance_id
            finally:
                first.close()

            reopened = DevSidecarSupervisor(
                configured_port=28776,
                runtime_root=runtime_root,
                cleanup_on_close=False,
                anonymous_http=True,
            )
            try:
                self.assertEqual(reopened.runtime_id, first_runtime_id)
                self.assertEqual(reopened._instance_id, first_instance_id)
                connections = ControlService(reopened).get_connections()["data"]
                self.assertEqual(
                    [item["connection_id"] for item in connections],
                    ["observed:persistent-fixture"],
                )
            finally:
                reopened.close()

            self.assertTrue(runtime_root.exists())

    def test_control_projection_keeps_all_observed_connections_over_100(self) -> None:
        supervisor = DevSidecarSupervisor(configured_port=28776)
        runtime_root = supervisor.runtime_root
        try:
            for index in range(105):
                supervisor._store.save_observed_connection(
                    client_name=f"Observed client {index}",
                    client_version="test-client",
                    protocol_version="2025-06-18",
                    connection_id=f"observed:test-{index:03d}",
                )

            data = ControlService(supervisor).get_connections()["data"]
            self.assertEqual(len(data), 105)
            self.assertEqual(
                {
                    item["connection_id"] for item in data
                },
                {f"observed:test-{index:03d}" for index in range(105)},
            )
        finally:
            supervisor.close()
        self.assertFalse(runtime_root.exists())

    def test_frozen_runtime_reenters_backend_for_sidecar(self) -> None:
        with patch.object(sys, "frozen", True, create=True):
            self.assertEqual(
                _sidecar_command_prefix("/tmp/SAPD-Wiki-Backend"),
                ["/tmp/SAPD-Wiki-Backend", "--mcp-sidecar"],
            )

    def test_source_runtime_uses_python_module_entrypoint(self) -> None:
        with patch.object(sys, "frozen", False, create=True):
            self.assertEqual(
                _sidecar_command_prefix("/tmp/python"),
                [
                    "/tmp/python",
                    "-m",
                    "sapd_wiki.local_mcp.dev_sidecar",
                ],
            )

    def test_audit_projection_groups_successes_without_hiding_failures(self) -> None:
        events = [
            {
                "occurred_at": 200_000.0,
                "event_type": "TOKEN_REFRESHED",
                "client_id": "client-a",
                "tool_name": None,
                "result_code": "OK",
                "returned_count": None,
                "duration_ms": None,
            },
            {
                "occurred_at": 199_000.0,
                "event_type": "TOOL_CALL",
                "client_id": "client-a",
                "tool_name": "search_knowledge",
                "result_code": "OK",
                "returned_count": 3,
                "duration_ms": 12,
            },
            {
                "occurred_at": 196_400.0,
                "event_type": "TOKEN_REFRESHED",
                "client_id": "client-a",
                "tool_name": None,
                "result_code": "OK",
                "returned_count": None,
                "duration_ms": None,
            },
            {
                "occurred_at": 190_000.0,
                "event_type": "TOOL_CALL",
                "client_id": "client-a",
                "tool_name": "search_knowledge",
                "result_code": "OK",
                "returned_count": 2,
                "duration_ms": 8,
            },
            {
                "occurred_at": 188_000.0,
                "event_type": "TOOL_CALL",
                "client_id": "client-a",
                "tool_name": "search_knowledge",
                "result_code": "RATE_LIMITED",
                "returned_count": 0,
                "duration_ms": 5,
            },
            {
                "occurred_at": 187_000.0,
                "event_type": "TOOL_CALL",
                "client_id": "client-a",
                "tool_name": "search_knowledge",
                "result_code": "OK",
                "returned_count": 1,
                "duration_ms": 4,
            },
        ]

        projected = _project_grouped_audit_events(events)

        self.assertEqual(len(projected), 4)
        self.assertEqual(projected[0]["occurrence_count"], 2)
        self.assertEqual(projected[1]["occurrence_count"], 2)
        self.assertEqual(projected[1]["returned_count"], 5)
        self.assertEqual(projected[1]["duration_ms"], 20)
        self.assertEqual(projected[2]["occurrence_count"], 1)
        self.assertEqual(projected[2]["result_code"], "RATE_LIMITED")
        self.assertEqual(projected[3]["occurrence_count"], 1)

    def test_real_https_process_starts_stops_and_cleans_owned_root(self) -> None:
        port = free_port()
        supervisor = DevSidecarSupervisor(configured_port=port)
        root = supervisor.runtime_root
        try:
            certificate = provision_certificate(supervisor)
            initial = supervisor.read_snapshot()
            started = supervisor.start_service(
                request_id="request-start-real-0001",
                expected_state_version=initial["state_version"],
            )
            snapshot = supervisor.read_snapshot()
            self.assertEqual(snapshot["status"]["service_state"], "ready")
            self.assertTrue(started["changed"])
            self.assertIsNotNone(supervisor.process)
            self.assertIsNone(supervisor.process.poll())

            context = ssl.create_default_context(
                ssl.Purpose.SERVER_AUTH,
                cafile=supervisor.ca_path,
            )
            connection = http.client.HTTPSConnection(
                "127.0.0.1",
                port,
                timeout=2,
                context=context,
            )
            connection.request("GET", "/.well-known/oauth-protected-resource/mcp")
            response = connection.getresponse()
            payload = response.read()
            connection.close()
            self.assertEqual(response.status, 200, payload)

            repeated = supervisor.start_service(
                request_id="request-start-real-0002",
                expected_state_version=snapshot["state_version"],
            )
            self.assertFalse(repeated["changed"])

            stopped = supervisor.stop_service(
                request_id="request-stop-real-0001",
                expected_state_version=supervisor.read_snapshot()["state_version"],
            )
            self.assertTrue(stopped["changed"])
            self.assertEqual(
                supervisor.read_snapshot()["status"]["service_state"],
                "stopped",
            )
            restarted = supervisor.start_service(
                request_id="request-start-real-0003",
                expected_state_version=supervisor.read_snapshot()["state_version"],
            )
            self.assertTrue(restarted["changed"])
            self.assertEqual(
                supervisor.read_snapshot()["certificate"][
                    "ca_fingerprint_sha256"
                ],
                certificate["ca_fingerprint_sha256"],
            )
            supervisor.stop_service(
                request_id="request-stop-real-0002",
                expected_state_version=supervisor.read_snapshot()["state_version"],
            )
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
                probe.settimeout(0.4)
                self.assertNotEqual(probe.connect_ex(("127.0.0.1", port)), 0)
        finally:
            supervisor.close()
        self.assertFalse(root.exists())

    def test_external_port_conflict_is_reported_and_listener_is_not_killed(self) -> None:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as external:
            external.bind(("127.0.0.1", 0))
            external.listen(1)
            port = int(external.getsockname()[1])
            supervisor = DevSidecarSupervisor(configured_port=port)
            try:
                provision_certificate(supervisor)
                with self.assertRaises(GatewayActionError):
                    supervisor.start_service(
                        request_id="request-port-conflict",
                        expected_state_version=supervisor.read_snapshot()[
                            "state_version"
                        ],
                    )
                self.assertEqual(external.getsockname()[1], port)
                self.assertEqual(
                    supervisor.read_snapshot()["status"]["recoverable_error"]["code"],
                    "PORT_IN_USE",
                )
                replacement = free_port()
                recovered = supervisor.update_port(
                    configured_port=replacement,
                    request_id="request-port-conflict-recovery",
                    expected_state_version=supervisor.read_snapshot()["state_version"],
                )
                self.assertTrue(recovered["changed"])
                self.assertEqual(
                    supervisor.read_snapshot()["status"]["service_state"],
                    "stopped",
                )
            finally:
                supervisor.close()

    def test_reserved_stable_preview_port_is_rejected(self) -> None:
        with self.assertRaisesRegex(ValueError, "reserved"):
            DevSidecarSupervisor(configured_port=5173)

    def test_port_update_requires_stopped_service(self) -> None:
        first = free_port()
        second = free_port()
        supervisor = DevSidecarSupervisor(configured_port=first)
        try:
            changed = supervisor.update_port(
                configured_port=second,
                request_id="request-update-port",
                expected_state_version=0,
            )
            self.assertTrue(changed["changed"])
            self.assertEqual(
                supervisor.read_snapshot()["settings"]["canonical_resource"],
                f"https://127.0.0.1:{second}/mcp",
            )
        finally:
            supervisor.close()

    def test_certificate_prepare_confirm_restart_and_reset_use_fake_trust_only(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            runtime_root = Path(temporary) / "runtime"
            identity_root = Path(temporary) / "identity"
            provider = InMemorySecretProvider()
            trust = FakeCurrentUserTrustAdapter()
            supervisor = DevSidecarSupervisor(
                configured_port=28776,
                runtime_root=runtime_root,
                certificate_identity_root=identity_root,
                certificate_secret_provider=provider,
                certificate_trust_adapter=trust,
                cleanup_on_close=False,
            )
            try:
                self.assertEqual(
                    supervisor.read_snapshot()["certificate"]["state"],
                    "not_configured",
                )
                prepared = supervisor.prepare_certificate_action(
                    action="certificate_provision",
                    request_id="request-certificate-prepare-0001",
                    expected_state_version=0,
                )
                confirmed = supervisor.confirm_certificate_action(
                    confirmation_id=prepared["confirmation_id"],
                    request_id="request-certificate-confirm-0001",
                    expected_state_version=prepared["state_version"],
                )
                self.assertTrue(confirmed["changed"])
                first = supervisor.read_snapshot()["certificate"]
                self.assertEqual(first["state"], "valid")
                fingerprint = first["ca_fingerprint_sha256"]
            finally:
                supervisor.close()

            restarted = DevSidecarSupervisor(
                configured_port=28777,
                runtime_root=runtime_root,
                certificate_identity_root=identity_root,
                certificate_secret_provider=provider,
                certificate_trust_adapter=trust,
                cleanup_on_close=False,
            )
            try:
                self.assertEqual(
                    restarted.read_snapshot()["certificate"][
                        "ca_fingerprint_sha256"
                    ],
                    fingerprint,
                )
                reset = restarted.prepare_reset(
                    audit_disposition="retain",
                    request_id="request-reset-certificate-0001",
                    expected_state_version=restarted.read_snapshot()["state_version"],
                )
                restarted.confirm_web_reset(
                    reset_id=reset["reset_id"],
                    request_id="request-reset-certificate-confirm-0001",
                    expected_state_version=reset["state_version"],
                )
                self.assertEqual(
                    restarted.read_snapshot()["certificate"]["state"],
                    "not_configured",
                )
            finally:
                restarted.close()

    def test_certificate_provision_surfaces_locked_keychain_as_retryable(
        self,
    ) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            supervisor = DevSidecarSupervisor(
                configured_port=28776,
                runtime_root=Path(temporary) / "runtime",
                certificate_identity_root=Path(temporary) / "identity",
                certificate_secret_provider=LockedSecretProvider(),
                certificate_trust_adapter=FakeCurrentUserTrustAdapter(),
                cleanup_on_close=False,
            )
            try:
                prepared = supervisor.prepare_certificate_action(
                    action="certificate_provision",
                    request_id="request-certificate-locked-prepare",
                    expected_state_version=0,
                )
                with self.assertRaises(GatewayActionError):
                    supervisor.confirm_certificate_action(
                        confirmation_id=prepared["confirmation_id"],
                        request_id="request-certificate-locked-confirm",
                        expected_state_version=prepared["state_version"],
                    )
                snapshot = supervisor.read_snapshot()
                self.assertEqual(
                    snapshot["status"]["recoverable_error"],
                    {
                        "code": "SECRET_STORE_UNAVAILABLE",
                        "recovery_action": "unlock_keychain",
                    },
                )
                self.assertEqual(
                    snapshot["certificate"]["state"],
                    "not_configured",
                )
            finally:
                supervisor.close()

    def test_trust_observation_timestamp_does_not_churn_state_version(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            supervisor = DevSidecarSupervisor(
                configured_port=28779,
                runtime_root=Path(temporary) / "runtime",
                certificate_identity_root=Path(temporary) / "identity",
                certificate_secret_provider=InMemorySecretProvider(),
                certificate_trust_adapter=VolatileVerifiedAtTrust(),
                cleanup_on_close=False,
            )
            try:
                provision_certificate(supervisor)
                first = supervisor.read_snapshot()
                second = supervisor.read_snapshot()
                self.assertNotEqual(
                    first["certificate"]["trust_verified_at"],
                    second["certificate"]["trust_verified_at"],
                )
                self.assertEqual(
                    first["state_version"],
                    second["state_version"],
                )
            finally:
                supervisor.close()

    def test_rotation_projects_retiring_operation_and_reset_cleans_all_generations(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            provider = InMemorySecretProvider()
            trust = FakeCurrentUserTrustAdapter()
            supervisor = DevSidecarSupervisor(
                configured_port=28778,
                runtime_root=Path(temporary) / "runtime",
                certificate_identity_root=Path(temporary) / "identity",
                certificate_secret_provider=provider,
                certificate_trust_adapter=trust,
                cleanup_on_close=False,
            )
            try:
                first = provision_certificate(supervisor)
                prepared = supervisor.prepare_certificate_action(
                    action="certificate_rotate",
                    request_id="request-certificate-rotate-prepare",
                    expected_state_version=supervisor.read_snapshot()[
                        "state_version"
                    ],
                )
                result = supervisor.confirm_certificate_action(
                    confirmation_id=prepared["confirmation_id"],
                    request_id="request-certificate-rotate-confirm",
                    expected_state_version=prepared["state_version"],
                )
                snapshot = supervisor.read_snapshot()
                self.assertNotEqual(
                    snapshot["certificate"]["ca_fingerprint_sha256"],
                    first["ca_fingerprint_sha256"],
                )
                self.assertEqual(
                    snapshot["certificate"]["operation"]["phase"],
                    "retiring",
                )
                self.assertTrue(snapshot["certificate"]["cleanup_pending"])
                self.assertTrue(
                    snapshot["certificate"]["client_restart_required"]
                )
                self.assertEqual(
                    result["operation_id"],
                    snapshot["certificate"]["operation"]["operation_id"],
                )
                reset = supervisor.prepare_reset(
                    audit_disposition="retain",
                    request_id="request-reset-after-rotation",
                    expected_state_version=snapshot["state_version"],
                )
                supervisor.confirm_web_reset(
                    reset_id=reset["reset_id"],
                    request_id="request-reset-after-rotation-confirm",
                    expected_state_version=reset["state_version"],
                )
                final = supervisor.read_snapshot()
                self.assertEqual(final["certificate"]["state"], "not_configured")
                self.assertEqual(
                    list(
                        (
                            Path(temporary)
                            / "identity"
                            / "generations"
                        ).iterdir()
                    ),
                    [],
                )
            finally:
                supervisor.close()

    def test_running_service_stops_when_current_user_trust_disappears(self) -> None:
        port = free_port()
        trust = FakeCurrentUserTrustAdapter()
        supervisor = DevSidecarSupervisor(
            configured_port=port,
            certificate_trust_adapter=trust,
        )
        try:
            certificate = provision_certificate(supervisor)
            supervisor.start_service(
                request_id="request-start-runtime-drift",
                expected_state_version=supervisor.read_snapshot()[
                    "state_version"
                ],
            )
            trust.simulate_external_removal(
                display_name=certificate["ca_display_name"]
            )
            deadline = time.time() + 4
            while time.time() < deadline:
                if (
                    supervisor.read_snapshot()["status"]["service_state"]
                    == "error"
                ):
                    break
                time.sleep(0.05)
            snapshot = supervisor.read_snapshot()
            self.assertEqual(snapshot["status"]["service_state"], "error")
            self.assertEqual(
                snapshot["status"]["recoverable_error"]["code"],
                "CERTIFICATE_RUNTIME_INVALID",
            )
            self.assertIsNone(supervisor.process)
        finally:
            supervisor.close()

    def test_running_service_survives_temporary_secret_store_unavailability(
        self,
    ) -> None:
        port = free_port()
        provider = ToggleSecretProvider()
        supervisor = DevSidecarSupervisor(
            configured_port=port,
            certificate_secret_provider=provider,
        )
        try:
            provision_certificate(supervisor)
            supervisor.start_service(
                request_id="request-start-before-keychain-lock",
                expected_state_version=supervisor.read_snapshot()[
                    "state_version"
                ],
            )
            process = supervisor.process
            self.assertIsNotNone(process)
            original_pid = process.pid

            provider.temporarily_unavailable = True
            unavailable = supervisor.read_snapshot()
            self.assertEqual(
                unavailable["certificate"]["reason_code"],
                "CERTIFICATE_SECRET_STORE_UNAVAILABLE",
            )
            self.assertEqual(
                unavailable["status"]["service_state"],
                "ready",
            )
            self.assertIsNotNone(supervisor.process)
            self.assertEqual(supervisor.process.pid, original_pid)
            self.assertIsNone(supervisor.process.poll())

            provider.temporarily_unavailable = False
            recovered = supervisor.read_snapshot()
            self.assertEqual(recovered["certificate"]["state"], "valid")
            self.assertEqual(recovered["status"]["service_state"], "ready")
            self.assertEqual(supervisor.process.pid, original_pid)
        finally:
            supervisor.close()

    def test_stopped_service_can_be_retried_after_secret_store_recovers(
        self,
    ) -> None:
        port = free_port()
        provider = ToggleSecretProvider()
        supervisor = DevSidecarSupervisor(
            configured_port=port,
            certificate_secret_provider=provider,
            auto_restore_enabled=True,
        )
        try:
            provision_certificate(supervisor)
            provider.temporarily_unavailable = True
            with self.assertRaises(GatewayActionError):
                supervisor.start_service(
                    request_id="request-start-while-keychain-locked",
                    expected_state_version=supervisor.read_snapshot()[
                        "state_version"
                    ],
                )
            unavailable = supervisor.read_snapshot()
            self.assertEqual(
                unavailable["status"]["recoverable_error"]["code"],
                "KEY_STORE_TEMPORARILY_UNAVAILABLE",
            )
            self.assertIsNone(supervisor.process)

            provider.temporarily_unavailable = False
            supervisor.start_service(
                request_id="request-start-after-keychain-unlock",
                expected_state_version=supervisor.read_snapshot()[
                    "state_version"
                ],
            )
            recovered = supervisor.read_snapshot()
            self.assertEqual(recovered["certificate"]["state"], "valid")
            self.assertEqual(recovered["status"]["service_state"], "ready")
            self.assertIsNotNone(supervisor.process)
            self.assertIsNone(supervisor.process.poll())
        finally:
            supervisor.close()

    def test_keychain_access_denial_repairs_exact_item_and_preserves_identity(
        self,
    ) -> None:
        port = free_port()
        provider = RepairableAccessDeniedSecretProvider()
        supervisor = DevSidecarSupervisor(
            configured_port=port,
            certificate_secret_provider=provider,
            auto_restore_enabled=True,
        )
        try:
            certificate = provision_certificate(supervisor)
            original_ca = certificate["ca_fingerprint_sha256"]
            original_server = certificate["server_fingerprint_sha256"]
            original_reference = provider.last_reference
            original_secret = provider.last_secret
            provider.access_denied = True

            denied = supervisor.read_snapshot()
            self.assertEqual(
                denied["certificate"]["reason_code"],
                "CERTIFICATE_SECRET_ACCESS_DENIED",
            )
            self.assertEqual(
                denied["certificate"]["next_action"],
                "certificate_repair_secret_access",
            )
            self.assertTrue(
                denied["settings"]["control_capabilities"][
                    "certificate_repair_secret_access"
                ]
            )
            with self.assertRaises(GatewayActionError):
                supervisor.start_service(
                    request_id="request-start-access-denied",
                    expected_state_version=denied["state_version"],
                )
            failed_start = supervisor.read_snapshot()
            self.assertEqual(
                failed_start["status"]["recoverable_error"],
                {
                    "code": "KEY_STORE_ACCESS_DENIED",
                    "recovery_action": "repair_keychain_access",
                },
            )

            prepared = supervisor.prepare_certificate_action(
                action="certificate_repair_secret_access",
                request_id="request-prepare-access-repair",
                expected_state_version=failed_start["state_version"],
            )
            self.assertEqual(
                prepared["effects"],
                [
                    "repair_current_item_access",
                    "preserve_managed_identity",
                    "preserve_client_authorization",
                ],
            )
            supervisor.confirm_certificate_action(
                confirmation_id=prepared["confirmation_id"],
                request_id="request-confirm-access-repair",
                expected_state_version=prepared["state_version"],
            )

            repaired = supervisor.read_snapshot()
            self.assertEqual(provider.repaired_references, [original_reference])
            self.assertEqual(provider.last_secret, original_secret)
            self.assertEqual(repaired["certificate"]["state"], "valid")
            self.assertEqual(
                repaired["certificate"]["ca_fingerprint_sha256"],
                original_ca,
            )
            self.assertEqual(
                repaired["certificate"]["server_fingerprint_sha256"],
                original_server,
            )
            repair_events = [
                event
                for event in repaired["audit"]["recent_events"]
                if event["event_type"] == "KEYCHAIN_ACCESS_REPAIR"
            ]
            self.assertEqual(repair_events[0]["result_code"], "SUCCESS")

            supervisor.retry_service(
                request_id="request-retry-after-access-repair",
                expected_state_version=repaired["state_version"],
            )
            self.assertEqual(
                supervisor.read_snapshot()["status"]["service_state"],
                "ready",
            )
        finally:
            supervisor.close()

    def test_cancelled_keychain_access_repair_fails_closed_and_consumes_confirmation(
        self,
    ) -> None:
        provider = RepairableAccessDeniedSecretProvider()
        supervisor = DevSidecarSupervisor(
            configured_port=free_port(),
            certificate_secret_provider=provider,
            auto_restore_enabled=True,
        )
        try:
            certificate = provision_certificate(supervisor)
            original_reference = provider.last_reference
            original_secret = provider.last_secret
            original_ca = certificate["ca_fingerprint_sha256"]
            original_server = certificate["server_fingerprint_sha256"]
            provider.access_denied = True
            provider.repair_error = "SECRET_ACCESS_REPAIR_CANCELLED"

            denied = supervisor.read_snapshot()
            prepared = supervisor.prepare_certificate_action(
                action="certificate_repair_secret_access",
                request_id="request-prepare-cancelled-access-repair",
                expected_state_version=denied["state_version"],
            )
            with self.assertRaises(GatewayActionError):
                supervisor.confirm_certificate_action(
                    confirmation_id=prepared["confirmation_id"],
                    request_id="request-confirm-cancelled-access-repair",
                    expected_state_version=prepared["state_version"],
                )

            failed = supervisor.read_snapshot()
            self.assertIsNotNone(original_reference)
            self.assertEqual(
                provider.stored_secret_bytes(original_reference),
                original_secret,
            )
            self.assertEqual(
                failed["certificate"]["ca_fingerprint_sha256"],
                original_ca,
            )
            self.assertEqual(
                failed["certificate"]["server_fingerprint_sha256"],
                original_server,
            )
            self.assertEqual(
                failed["status"]["recoverable_error"],
                {
                    "code": "SECRET_ACCESS_REPAIR_CANCELLED",
                    "recovery_action": "repair_keychain_access",
                },
            )
            repair_events = [
                event
                for event in failed["audit"]["recent_events"]
                if event["event_type"] == "KEYCHAIN_ACCESS_REPAIR"
            ]
            self.assertEqual(
                repair_events[0]["result_code"],
                "SECRET_ACCESS_REPAIR_CANCELLED",
            )
            self.assertEqual(len(provider.repaired_references), 1)

            with self.assertRaises(GatewayActionError):
                supervisor.confirm_certificate_action(
                    confirmation_id=prepared["confirmation_id"],
                    request_id="request-replay-cancelled-access-repair",
                    expected_state_version=failed["state_version"],
                )
            self.assertEqual(len(provider.repaired_references), 1)
        finally:
            supervisor.close()

    def test_web_reset_is_two_step_stops_service_and_rotates_secrets(self) -> None:
        port = free_port()
        supervisor = DevSidecarSupervisor(configured_port=port)
        try:
            provision_certificate(supervisor)
            supervisor.start_service(
                request_id="request-start-before-reset",
                expected_state_version=supervisor.read_snapshot()[
                    "state_version"
                ],
            )
            verifier_path = supervisor.runtime_root / "verifier-key.bin"
            original_verifier = verifier_path.read_bytes()
            prepared = supervisor.prepare_reset(
                audit_disposition="clear",
                request_id="request-prepare-web-reset",
                expected_state_version=supervisor.read_snapshot()["state_version"],
            )
            self.assertEqual(prepared["confirmation_mode"], "web")
            confirmed = supervisor.confirm_web_reset(
                reset_id=prepared["reset_id"],
                request_id="request-confirm-web-reset",
                expected_state_version=prepared["state_version"],
            )
            self.assertTrue(confirmed["changed"])
            self.assertEqual(
                supervisor.read_snapshot()["status"]["service_state"],
                "stopped",
            )
            self.assertFalse(supervisor.ca_path.exists())
            self.assertNotEqual(verifier_path.read_bytes(), original_verifier)
            with self.assertRaises(GatewayActionError):
                supervisor.confirm_web_reset(
                    reset_id=prepared["reset_id"],
                    request_id="request-confirm-web-reset-replay",
                    expected_state_version=confirmed["state_version"],
                )
        finally:
            supervisor.close()

    def test_enabled_service_and_authorization_restore_after_supervisor_restart(
        self,
    ) -> None:
        with tempfile.TemporaryDirectory(prefix="sapd-mcp-restore-") as temporary:
            root = Path(temporary)
            runtime_root = root / "runtime"
            identity_root = root / "identity"
            provider = InMemorySecretProvider()
            trust = FakeCurrentUserTrustAdapter()
            port = free_port()
            access_token = "persisted-access-" + ("a" * 48)
            refresh_token = "persisted-refresh-" + ("r" * 48)
            supervisor = DevSidecarSupervisor(
                configured_port=port,
                runtime_root=runtime_root,
                certificate_identity_root=identity_root,
                certificate_secret_provider=provider,
                certificate_trust_adapter=trust,
                cleanup_on_close=False,
                auto_restore_enabled=True,
            )
            try:
                provision_certificate(supervisor)
                supervisor.start_service(
                    request_id="request-persistent-start",
                    expected_state_version=supervisor.read_snapshot()[
                        "state_version"
                    ],
                )
                supervisor._store.save_client(
                    "codex-persisted",
                    {"client_name": "Codex"},
                    registration_mode="DCR",
                )
                supervisor._store.create_token_family(
                    family_id="family-persisted",
                    client_id="codex-persisted",
                    scopes=["sapd.base.public.summary.read"],
                    resource=f"https://127.0.0.1:{port}/mcp",
                    instance_id=supervisor._instance_id,
                    runtime_id=supervisor._runtime_id,
                    grant_version="grant-v1",
                    policy_version="policy-v1",
                    access_token=access_token,
                    access_expires_at=time.time() + 3600,
                    refresh_token=refresh_token,
                    refresh_expires_at=time.time() + 86400,
                )
                first_instance_id = supervisor._instance_id
                first_runtime_id = supervisor._runtime_id
            finally:
                supervisor.close()

            restarted = DevSidecarSupervisor(
                configured_port=free_port(),
                runtime_root=runtime_root,
                certificate_identity_root=identity_root,
                certificate_secret_provider=provider,
                certificate_trust_adapter=trust,
                cleanup_on_close=False,
                auto_restore_enabled=True,
            )
            try:
                snapshot = wait_for_service_state(restarted, "ready")
                self.assertEqual(snapshot["status"]["service_state"], "ready")
                self.assertEqual(snapshot["settings"]["configured_port"], port)
                self.assertTrue(snapshot["settings"]["auto_restore"])
                self.assertEqual(restarted._instance_id, first_instance_id)
                self.assertEqual(restarted._runtime_id, first_runtime_id)
                self.assertIsNotNone(
                    restarted._store.lookup_token(access_token, kind="access")
                )
                self.assertEqual(
                    snapshot["status"]["authorization_state"],
                    "authorized",
                )
                restarted.stop_service(
                    request_id="request-persistent-stop",
                    expected_state_version=restarted.read_snapshot()[
                        "state_version"
                    ],
                )
            finally:
                restarted.close()

            stopped = DevSidecarSupervisor(
                configured_port=free_port(),
                runtime_root=runtime_root,
                certificate_identity_root=identity_root,
                certificate_secret_provider=provider,
                certificate_trust_adapter=trust,
                cleanup_on_close=False,
                auto_restore_enabled=True,
            )
            try:
                time.sleep(1.2)
                snapshot = stopped.read_snapshot()
                self.assertEqual(snapshot["status"]["desired_state"], "disabled")
                self.assertEqual(snapshot["status"]["service_state"], "stopped")
                self.assertIsNone(stopped.process)
            finally:
                stopped.close()

    def test_unexpected_sidecar_exit_is_restarted_automatically(self) -> None:
        port = free_port()
        supervisor = DevSidecarSupervisor(
            configured_port=port,
            auto_restore_enabled=True,
        )
        try:
            provision_certificate(supervisor)
            supervisor.start_service(
                request_id="request-auto-recovery-start",
                expected_state_version=supervisor.read_snapshot()["state_version"],
            )
            process = supervisor.process
            self.assertIsNotNone(process)
            first_pid = process.pid
            process.kill()
            process.wait(timeout=5)
            snapshot = wait_for_service_state(supervisor, "ready")
            self.assertEqual(snapshot["status"]["service_state"], "ready")
            self.assertIsNotNone(supervisor.process)
            self.assertNotEqual(supervisor.process.pid, first_pid)
            self.assertEqual(snapshot["status"]["reconnect_state"], "idle")
        finally:
            supervisor.close()

    def test_unsafe_secret_channel_blocks_start_and_does_not_listen(self) -> None:
        port = free_port()
        supervisor = DevSidecarSupervisor(
            configured_port=port,
            secret_channel_factory=UnsafeSecretChannel,
        )
        try:
            provision_certificate(supervisor)
            with self.assertRaises(GatewayActionError):
                supervisor.start_service(
                    request_id="request-unsafe-secret-channel",
                    expected_state_version=supervisor.read_snapshot()[
                        "state_version"
                    ],
                )
            snapshot = supervisor.read_snapshot()
            self.assertEqual(snapshot["status"]["service_state"], "error")
            self.assertEqual(
                snapshot["status"]["recoverable_error"]["code"],
                KEY_PASSPHRASE_IPC_UNSAFE,
            )
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
                probe.settimeout(0.4)
                self.assertNotEqual(probe.connect_ex(("127.0.0.1", port)), 0)
        finally:
            supervisor.close()

    def test_secret_and_identity_paths_do_not_leak_to_process_metadata_or_state(
        self,
    ) -> None:
        port = free_port()
        provider = RecordingSecretProvider()
        captured_popen: list[tuple[object, dict[str, object]]] = []
        original_popen = __import__("subprocess").Popen

        def recording_popen(
            args: object,
            **kwargs: object,
        ):
            captured_popen.append((args, dict(kwargs)))
            return original_popen(args, **kwargs)

        with tempfile.TemporaryDirectory(prefix="sapd-mcp-c0b-leak-") as temporary:
            root = Path(temporary)
            supervisor = DevSidecarSupervisor(
                configured_port=port,
                runtime_root=root / "runtime",
                certificate_identity_root=root / "identity",
                certificate_secret_provider=provider,
                cleanup_on_close=False,
            )
            try:
                provision_certificate(supervisor)
                manifest = supervisor._certificate_identity.load_manifest()
                self.assertIsNotNone(manifest)
                with patch(
                    "sapd_wiki.local_mcp.dev_supervisor.subprocess.Popen",
                    side_effect=recording_popen,
                ):
                    supervisor.start_service(
                        request_id="request-no-secret-leak",
                        expected_state_version=supervisor.read_snapshot()[
                            "state_version"
                        ],
                    )
                self.assertEqual(len(captured_popen), 1)
                args, kwargs = captured_popen[0]
                self.assertNotIn("env", kwargs)
                self.assertNotIn(provider.last_reference, repr(args))
                self.assertNotIn(
                    str(
                        supervisor._certificate_identity.active_identity_files(
                            manifest
                        ).encrypted_private_key_path
                    ),
                    repr(args),
                )
                secret = provider.last_secret.decode("ascii")
                artifacts = [
                    repr(args),
                    repr(kwargs),
                    (supervisor.runtime_root / "sidecar.log").read_text(
                        encoding="utf-8"
                    ),
                    (supervisor.runtime_root / "sidecar.lease.json").read_text(
                        encoding="utf-8"
                    ),
                    repr(supervisor.read_snapshot()),
                    repr(dict(os.environ)),
                ]
                self.assertTrue(secret)
                for artifact in artifacts:
                    self.assertNotIn(secret, artifact)
                    self.assertNotIn(provider.last_reference, artifact)
                supervisor.stop_service(
                    request_id="request-no-secret-leak-stop",
                    expected_state_version=supervisor.read_snapshot()[
                        "state_version"
                    ],
                )
            finally:
                supervisor.close()


if __name__ == "__main__":
    unittest.main()
