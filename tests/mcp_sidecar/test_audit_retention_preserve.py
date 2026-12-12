from __future__ import annotations

import ast
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from sapd_wiki.local_mcp.audit import AuditEvent, AuditLogger
from sapd_wiki.local_mcp.control_service import ControlService
from sapd_wiki.local_mcp.control_store import ControlStore
from sapd_wiki.local_mcp.dev_sidecar import run_dev_sidecar
from sapd_wiki.local_mcp.dev_supervisor import DevSidecarSupervisor


ROOT = Path(__file__).resolve().parents[2]
NOW = 1_800_000_000.0


def event(index: int, occurred_at: float, *, payload_width: int = 500) -> dict[str, object]:
    return {
        "occurred_at": occurred_at,
        "event_type": "TOOL_CALL",
        "result_code": "OK",
        "client_id": "retention-test-client",
        "tool_name": "search_knowledge",
        "scope": "scope-" + ("x" * payload_width),
        "query_fingerprint": None,
        "returned_count": 1,
        "duration_ms": 1,
        "correlation_id": f"retention-{index}",
        "versions": {"knowledge_version": "retention-fixture-v1"},
    }


class StopSidecar(RuntimeError):
    pass


class StubSidecar:
    def run(self) -> None:
        raise StopSidecar()

    def close(self) -> None:
        return None


class LargeCountGateway:
    def __init__(self, supervisor: DevSidecarSupervisor) -> None:
        self.supervisor = supervisor

    def read_snapshot(self):
        return self.supervisor.read_snapshot()

    def read_audit_page(self, *, page: int, page_size: int):
        result = dict(self.supervisor.read_audit_page(page=page, page_size=page_size))
        result["event_count"] = 1_000_001
        return result


class AuditRetentionPreserveTests(unittest.TestCase):
    def test_disabled_store_preserves_existing_new_and_reopened_rows(self) -> None:
        with tempfile.TemporaryDirectory(prefix="sapd-audit-preserve-") as temporary:
            path = Path(temporary) / "control.sqlite3"
            options = {
                "verifier_key": b"r" * 32,
                "clock": lambda: NOW,
                "audit_retention_days": 30,
                "audit_max_events": 100,
                "audit_max_bytes": 1024,
                "auto_prune_audit": False,
            }
            store = ControlStore(path, **options)
            try:
                for index in range(105):
                    store.append_audit(
                        event(
                            index,
                            NOW - 31 * 24 * 60 * 60 if index == 0 else NOW,
                        )
                    )
                self.assertEqual(store.count_audit(), 105)
            finally:
                store.close()

            reopened = ControlStore(path, **options)
            try:
                self.assertFalse(reopened.auto_prune_audit)
                self.assertEqual(reopened.count_audit(), 105)
                self.assertGreater(reopened._audit_payload_bytes_locked(), 1024)
                AuditLogger(
                    reopened,
                    period_key=b"p" * 32,
                    clock=lambda: NOW,
                ).record(
                    AuditEvent(
                        event_type="TOOL_CALL",
                        result_code="OK",
                        client_id="retention-test-client",
                        tool_name="search_knowledge",
                        correlation_id="appended-after-reopen",
                    )
                )
                self.assertEqual(reopened.count_audit(), 106)
                self.assertIn(
                    "retention-0",
                    {row["correlation_id"] for row in reopened.read_audit(limit=1000)},
                )
                self.assertIn(
                    "appended-after-reopen",
                    {row["correlation_id"] for row in reopened.read_audit(limit=1000)},
                )
            finally:
                reopened.close()

            reopened_again = ControlStore(path, **options)
            try:
                self.assertEqual(reopened_again.count_audit(), 106)
                self.assertEqual(len(reopened_again.read_audit(limit=10)), 10)
                reopened_again.prune_audit()
                self.assertLessEqual(reopened_again.count_audit(), 100)
                self.assertLessEqual(
                    reopened_again._audit_payload_bytes_locked(), 1024
                )
            finally:
                reopened_again.close()

    def test_web_parent_child_recreated_store_and_control_projection(self) -> None:
        with tempfile.TemporaryDirectory(prefix="sapd-audit-web-") as temporary:
            runtime_root = Path(temporary) / "runtime"
            supervisor = DevSidecarSupervisor(
                configured_port=28776,
                runtime_root=runtime_root,
                cleanup_on_close=False,
                anonymous_http=True,
            )
            try:
                self.assertFalse(supervisor._store.auto_prune_audit)
                for index in range(105):
                    supervisor._store.append_audit(event(index, NOW))
                direct = supervisor.read_audit_page(page=999, page_size=10)
                self.assertFalse(direct["auto_prune_audit"])
                self.assertEqual(direct["event_count"], 105)
                self.assertEqual((direct["page"], direct["page_count"]), (3, 3))
                self.assertLessEqual(len(direct["recent_events"]), 10)

                projected = ControlService(supervisor).get_audit_page(
                    page=999,
                    page_size=10,
                )
                self.assertFalse(projected["data"]["auto_prune_audit"])
                self.assertEqual(projected["data"]["event_count"], 105)
                large_count = ControlService(LargeCountGateway(supervisor)).get_audit_page(
                    page=1,
                    page_size=10,
                )
                self.assertEqual(large_count["data"]["event_count"], 1_000_001)

                supervisor._rotate_runtime_secrets()
                self.assertFalse(supervisor._store.auto_prune_audit)
            finally:
                supervisor.close()

            reopened = DevSidecarSupervisor(
                configured_port=28776,
                runtime_root=runtime_root,
                cleanup_on_close=False,
                anonymous_http=True,
            )
            try:
                self.assertFalse(reopened._store.auto_prune_audit)
            finally:
                reopened.close()

            child_root = Path(temporary) / "child-runtime"
            child_root.mkdir(mode=0o700)
            for name in ("verifier-key.bin", "audit-period-key.bin"):
                descriptor = os.open(
                    child_root / name,
                    os.O_WRONLY | os.O_CREAT | os.O_EXCL,
                    0o600,
                )
                try:
                    os.write(descriptor, b"c" * 48)
                finally:
                    os.close(descriptor)
            captured: dict[str, object] = {}

            def fake_build(**kwargs: object) -> StubSidecar:
                captured["store"] = kwargs["connection_store"]
                return StubSidecar()

            with patch(
                "sapd_wiki.local_mcp.dev_sidecar.Sidecar.build",
                side_effect=fake_build,
            ):
                with self.assertRaises(StopSidecar):
                    run_dev_sidecar(
                        runtime_root=child_root,
                        base_database=None,
                        configured_port=28776,
                    )
            self.assertFalse(captured["store"].auto_prune_audit)

    def test_web_control_store_call_sites_are_explicitly_preserving(self) -> None:
        for relative in (
            "src/sapd_wiki/local_mcp/dev_supervisor.py",
            "src/sapd_wiki/local_mcp/dev_sidecar.py",
        ):
            tree = ast.parse((ROOT / relative).read_text(encoding="utf-8"))
            calls = [
                node
                for node in ast.walk(tree)
                if isinstance(node, ast.Call)
                and (
                    isinstance(node.func, ast.Name)
                    and node.func.id == "ControlStore"
                    or isinstance(node.func, ast.Attribute)
                    and node.func.attr == "ControlStore"
                )
            ]
            self.assertTrue(calls, relative)
            for call in calls:
                keyword = next(
                    item
                    for item in call.keywords
                    if item.arg == "auto_prune_audit"
                )
                self.assertIsInstance(keyword.value, ast.Constant)
                self.assertIs(keyword.value.value, False)


if __name__ == "__main__":
    unittest.main(verbosity=2)
