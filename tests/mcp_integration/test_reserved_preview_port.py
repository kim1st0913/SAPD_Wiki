from __future__ import annotations

import argparse
import importlib.util
import os
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import Mock, patch

from sapd_wiki import api_server


ROOT = Path(__file__).resolve().parents[2]


def serve_args(**overrides: object) -> argparse.Namespace:
    values: dict[str, object] = {
        "port": 5173,
        "static_dir": "frontend/capability-browser",
        "base_db": None,
        "db": str(api_server.DEFAULT_DB_PATH),
        "user_db": None,
        "ephemeral_user_state": False,
        "data_root": None,
        "export_dir": None,
        "runtime_label": "stable",
        "mcp_port": 28775,
        "mcp_runtime_root": None,
    }
    values.update(overrides)
    return argparse.Namespace(**values)


def load_dev_server_guard():
    path = ROOT / "scripts" / "dev_server_guard.py"
    spec = importlib.util.spec_from_file_location("sapd_dev_server_guard", path)
    if spec is None or spec.loader is None:
        raise RuntimeError("failed to load dev_server_guard")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class ReservedPreviewPortTests(unittest.TestCase):
    @staticmethod
    def make_runtime_fixture(root: Path) -> Path:
        runtime_root = root / "runtime"
        runtime_root.mkdir(mode=0o700)
        for name, payload in (
            ("runtime-id.txt", b"runtime-test-runtime-0001"),
            ("instance-id.txt", b"sapd-wiki-test-instance-0001"),
            ("verifier-key.bin", b"v" * 48),
            ("audit-period-key.bin", b"a" * 48),
            ("cursor-key.bin", b"c" * 48),
        ):
            path = runtime_root / name
            path.write_bytes(payload)
            os.chmod(path, 0o600)
        control_dir = runtime_root / "control"
        control_dir.mkdir(mode=0o700)
        database = control_dir / "control.sqlite3"
        connection = sqlite3.connect(database)
        connection.executescript(
            """
            CREATE TABLE control_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
            CREATE TABLE oauth_clients (id INTEGER PRIMARY KEY);
            CREATE TABLE authorization_requests (id INTEGER PRIMARY KEY);
            CREATE TABLE authorization_codes (id INTEGER PRIMARY KEY);
            CREATE TABLE token_families (id INTEGER PRIMARY KEY);
            CREATE TABLE token_verifiers (id INTEGER PRIMARY KEY);
            CREATE TABLE audit_events (event_id INTEGER PRIMARY KEY, result_code TEXT);
            INSERT INTO control_meta(key, value) VALUES ('schema_version', '1');
            INSERT INTO oauth_clients(id) VALUES (1);
            INSERT INTO audit_events(event_id, result_code) VALUES (1, 'OK'), (2, 'OK');
            """
        )
        connection.commit()
        connection.close()
        os.chmod(database, 0o600)
        return runtime_root

    @staticmethod
    def project_process(runtime_root: Path) -> list[dict[str, str]]:
        return [
            {
                "pid": "4242",
                "command": "Python",
                "is_project_server": True,
                "command_line": (
                    "python -m sapd_wiki.cli serve --port 5187 "
                    f"--mcp-runtime-root {runtime_root}"
                ),
            }
        ]

    def test_guard_batch1_projection_routes_all_200_pass(self) -> None:
        guard = load_dev_server_guard()
        responses = [
            {"status": 200, "ok": True, "time_seconds": 0.01},
            {"status": 200, "ok": True, "time_seconds": 0.02},
            {"status": 200, "ok": True, "time_seconds": 0.03},
        ]
        with patch.object(guard, "http_status", side_effect=responses) as request:
            routes = guard.batch1_projection_route_statuses(5173)

        self.assertEqual(
            [call.args[0] for call in request.call_args_list],
            [
                f"http://127.0.0.1:5173{path}"
                for path in guard.BATCH1_PROJECTION_ROUTES.values()
            ],
        )
        self.assertEqual(
            routes,
            {
                "capability_catalog": {
                    "status": 200,
                    "ok": True,
                    "time_seconds": 0.01,
                },
                "maintenance": {
                    "status": 200,
                    "ok": True,
                    "time_seconds": 0.02,
                },
                "shared_lookups": {
                    "status": 200,
                    "ok": True,
                    "time_seconds": 0.03,
                },
            },
        )
        self.assertEqual(
            guard.guard_result(
                stop_only=False,
                home={"ok": True},
                health={"ok": True},
                workspace_projection={"ok": True},
                batch1_projection_routes=routes,
                has_project_server=True,
                profile_ok=True,
            ),
            "pass",
        )

    def test_guard_batch1_projection_404_or_503_warns_and_restarts(self) -> None:
        guard = load_dev_server_guard()
        for status in (404, 503):
            with self.subTest(status=status):
                routes = {
                    name: {
                        "status": status if name == "maintenance" else 200,
                        "ok": name != "maintenance",
                        "time_seconds": 0.01,
                    }
                    for name in guard.BATCH1_PROJECTION_ROUTES
                }
                self.assertEqual(
                    guard.guard_result(
                        stop_only=False,
                        home={"ok": True},
                        health={"ok": True},
                        workspace_projection={"ok": True},
                        batch1_projection_routes=routes,
                        has_project_server=True,
                        profile_ok=True,
                    ),
                    "warn",
                )
                self.assertTrue(
                    guard.existing_server_requires_restart(
                        [{"is_project_server": True}],
                        {"ok": True, "json": {"data": {"runtime": {}}}},
                        {},
                        routes,
                    )
                )

    def test_guard_stop_only_still_passes_without_server(self) -> None:
        guard = load_dev_server_guard()
        self.assertEqual(
            guard.guard_result(
                stop_only=True,
                home={"ok": False},
                health={"ok": False},
                workspace_projection={"ok": False},
                batch1_projection_routes={},
                has_project_server=False,
                profile_ok=False,
            ),
            "pass",
        )

    def test_guard_prefers_isolated_mcp_python_for_integrated_web_runtime(self) -> None:
        guard = load_dev_server_guard()
        with self.subTest("local MCP runtime"):
            self.assertEqual(
                guard.server_python_executable(),
                ROOT / ".venv-local-mcp-web" / "bin" / "python",
            )

    def test_stable_default_runtime_is_allowed_on_5173(self) -> None:
        self.assertEqual(api_server.reserved_preview_port_blockers(serve_args()), [])

    @patch.dict(os.environ, SAPD_MATURITY_CANDIDATE_DIR="/unused/candidate", SAPD_MATURITY_WORKSPACE_DIR="")
    def test_upgrade_candidate_rejected_before_stable_restart_or_user_state_access(self) -> None:
        guard = load_dev_server_guard()
        self.assertIn("maturity upgrade candidates are test-only",
                      guard.reserved_preview_port_blockers(5173, {}))
        with patch.object(guard, "run_lsof") as probe, patch("sys.argv", ["guard", "--restart"]), patch("builtins.print"):
            self.assertEqual(guard.main(), 2)
            probe.assert_not_called()
        with patch.object(api_server, "configure_runtime_paths") as paths:
            with self.assertRaisesRegex(ValueError, "reserved for the stable"):
                api_server.serve(serve_args(host="127.0.0.1"))
            for change in ({"ephemeral_user_state": False}, {"host": "0.0.0.0"}, {"mcp_platform_integration": True}):
                options = {"host": "127.0.0.1", "port": 0, "ephemeral_user_state": True, **change}
                with self.subTest(change=change), self.assertRaisesRegex(ValueError, "maturity upgrade candidate"):
                    api_server.serve(serve_args(**options))
            with patch.dict(os.environ, SAPD_MATURITY_WORKSPACE_DIR="/unused/workspace"):
                with self.assertRaisesRegex(ValueError, "maturity upgrade candidate"):
                    api_server.serve(serve_args(host="127.0.0.1", port=0, ephemeral_user_state=True))
            with patch.object(api_server.maturity_workspace, "workspace_root", side_effect=ValueError("candidate inactive")):
                with self.assertRaisesRegex(ValueError, "candidate inactive"):
                    api_server.serve(serve_args(host="127.0.0.1", port=0, ephemeral_user_state=True))
            paths.assert_not_called()

    def test_dev_runtime_is_blocked_on_5173(self) -> None:
        with self.assertRaisesRegex(ValueError, "reserved for the stable"):
            api_server.validate_reserved_preview_runtime(
                serve_args(runtime_label="dev")
            )

    def test_ephemeral_runtime_is_blocked_on_5173(self) -> None:
        with self.assertRaisesRegex(ValueError, "ephemeral user state"):
            api_server.validate_reserved_preview_runtime(
                serve_args(ephemeral_user_state=True)
            )

    def test_synthetic_database_is_blocked_on_5173(self) -> None:
        with self.assertRaisesRegex(ValueError, "base_db"):
            api_server.validate_reserved_preview_runtime(
                serve_args(base_db="/private/tmp/synthetic-base.sqlite3")
            )

    def test_fixture_runtime_is_allowed_on_non_reserved_port(self) -> None:
        api_server.validate_reserved_preview_runtime(
            serve_args(
                port=5187,
                runtime_label="dev",
                ephemeral_user_state=True,
                base_db="/private/tmp/synthetic-base.sqlite3",
                mcp_runtime_root="/private/tmp/sapd-mcp-runtime",
            )
        )

    def test_guard_blocks_fixture_runtime_on_5173(self) -> None:
        guard = load_dev_server_guard()
        blockers = guard.reserved_preview_port_blockers(
            5173,
            {
                "runtime_label": "dev",
                "ephemeral_user_state": "1",
                "base_db": "/private/tmp/synthetic-base.sqlite3",
                "mcp_runtime_root": "/private/tmp/sapd-mcp-runtime",
            },
        )
        self.assertGreaterEqual(len(blockers), 4)

    def test_guard_allows_same_fixture_runtime_on_non_reserved_port(self) -> None:
        guard = load_dev_server_guard()
        self.assertEqual(
            guard.reserved_preview_port_blockers(
                5187,
                {
                    "runtime_label": "dev",
                    "ephemeral_user_state": "1",
                    "base_db": "/private/tmp/synthetic-base.sqlite3",
                    "mcp_runtime_root": "/private/tmp/sapd-mcp-runtime",
                },
            ),
            [],
        )

    def test_guard_blocks_5173_from_linked_worktree(self) -> None:
        guard = load_dev_server_guard()
        with patch.object(guard, "primary_git_worktree_root", return_value=ROOT.parent / "primary"):
            blockers = guard.reserved_preview_port_blockers(
                5173,
                guard.expected_runtime(argparse.Namespace(
                    port=5173,
                    base_db="",
                    user_db="",
                    ephemeral_user_state=False,
                    data_root="",
                    export_dir="",
                    runtime_label="",
                    mcp_port=0,
                    mcp_runtime_root="",
                    mcp_platform_integration=False,
                )),
            )
        self.assertTrue(any("primary worktree" in blocker for blocker in blockers))

    def test_guard_restarts_project_server_with_wrong_project_root(self) -> None:
        guard = load_dev_server_guard()
        health = {
            "ok": True,
            "json": {
                "data": {
                    "runtime": {
                        "label": "stable",
                        "settings_paths": {"data_root": "/private/tmp/SAPD_Wiki-main-merged"},
                    }
                }
            },
        }
        self.assertTrue(
            guard.existing_server_requires_restart(
                [{"is_project_server": True}],
                health,
                {"runtime_label": "stable", "project_root": str(ROOT)},
            )
        )

    def test_guard_keeps_project_server_with_matching_project_root(self) -> None:
        guard = load_dev_server_guard()
        health = {
            "ok": True,
            "json": {
                "data": {
                    "runtime": {
                        "label": "stable",
                        "settings_paths": {"data_root": str(ROOT)},
                    }
                }
            },
        }
        self.assertFalse(
            guard.existing_server_requires_restart(
                [{"is_project_server": True}],
                health,
                {"runtime_label": "stable", "project_root": str(ROOT)},
            )
        )

    def test_guard_uses_project_persistent_mcp_runtime_on_5173(self) -> None:
        guard = load_dev_server_guard()
        args = argparse.Namespace(
            port=5173,
            base_db="",
            user_db="",
            ephemeral_user_state=False,
            data_root="",
            export_dir="",
            runtime_label="",
            mcp_port=0,
            mcp_runtime_root="",
            mcp_platform_integration=False,
        )
        runtime = guard.expected_runtime(args)
        self.assertEqual(runtime["mcp_platform_integration"], "1")
        self.assertEqual(
            Path(runtime["mcp_runtime_root"]),
            ROOT / "data" / "mcp" / "web-stable",
        )

    def test_stable_web_uses_project_owned_runtime_root(self) -> None:
        guard = load_dev_server_guard()
        args = argparse.Namespace(
            port=5173,
            base_db="",
            content_asset_db="",
            user_db="",
            ephemeral_user_state=False,
            data_root="",
            export_dir="",
            runtime_label="",
            mcp_port=0,
            mcp_runtime_root="",
            mcp_platform_integration=False,
        )
        runtime = guard.expected_runtime(args)
        self.assertEqual(
            Path(runtime["mcp_runtime_root"]),
            ROOT / "data" / "mcp" / "web-stable",
        )
        self.assertEqual(
            api_server.default_stable_web_mcp_runtime_root(),
            ROOT / "data" / "mcp" / "web-stable",
        )
        self.assertEqual(runtime["mcp_platform_integration"], "1")
        self.assertEqual(guard.reserved_preview_port_blockers(5173, runtime), [])
        self.assertEqual(
            api_server.reserved_preview_port_blockers(
                serve_args(
                    mcp_runtime_root=str(
                        ROOT / "data" / "mcp" / "web-stable"
                    )
                )
            ),
            [],
        )

    def test_cli_serve_forwards_content_supplemental_overlay_to_mcp_supervisor(self) -> None:
        with tempfile.TemporaryDirectory(prefix="sapd-cli-content-overlay-") as temporary:
            root = Path(temporary).resolve()
            data_root = ROOT / "frontend" / "capability-browser" / "public" / "data"
            captured: dict[str, object] = {}
            supervisor = Mock()
            supervisor.canonical_url = "http://127.0.0.1:5187/mcp"

            class FakeHttpServer:
                def __init__(self, address: tuple[str, int], _handler: object) -> None:
                    self.server_address = address

                def serve_forever(self) -> None:
                    raise KeyboardInterrupt

                def server_close(self) -> None:
                    return None

            def build_supervisor(**kwargs: object) -> Mock:
                captured.update(kwargs)
                return supervisor

            args = argparse.Namespace(
                host="127.0.0.1",
                port=5187,
                static_dir=str(ROOT / "frontend" / "capability-browser"),
                base_db=str(ROOT / "data" / "database" / "sapd_wiki.sqlite3"),
                db=str(ROOT / "data" / "database" / "sapd_wiki.sqlite3"),
                content_query_db=None,
                content_asset_db=str(ROOT / "data" / "database" / "sapd_content_assets.sqlite3"),
                user_db=str(root / "test-user.sqlite3"),
                ephemeral_user_state=False,
                data_root=str(data_root),
                export_dir=str(root / "exports"),
                import_dir=None,
                app_data_root=None,
                app_version="0.4.2",
                runtime_label="dev",
                mcp_port=28776,
                mcp_runtime_root=str(root / "mcp-runtime"),
                mcp_python=None,
                mcp_platform_integration=True,
            )
            with patch.object(api_server, "LocalWebServer", FakeHttpServer), patch.object(
                api_server,
                "DevSidecarSupervisor",
                side_effect=build_supervisor,
            ), patch.object(api_server, "build_dev_control_api", return_value=object()):
                api_server.serve(args)
                self.assertFalse(api_server.maturity_workspace.persistent())

            self.assertEqual(
                captured["content_supplemental_path"],
                (data_root / "content-supplemental-projection.v1.json").resolve(),
            )
            self.assertEqual(
                captured["content_supplemental_content_roots"],
                {
                    "frontend_data": data_root.resolve(),
                    "frontend_assets": (ROOT / "frontend" / "capability-browser" / "assets").resolve(),
                    "raw_samples": (ROOT / "data" / "raw-samples").resolve(),
                },
            )
            self.assertEqual(captured["configured_port"], 28776)
            self.assertEqual(captured["runtime_root"], (root / "mcp-runtime"))

    def test_stable_web_rejects_another_runtime_root(self) -> None:
        guard = load_dev_server_guard()
        blockers = guard.reserved_preview_port_blockers(
            5173,
            {
                "runtime_label": "stable",
                "project_root": str(ROOT),
                "mcp_runtime_root": "/Users/example/Library/Application Support/SAPD Wiki/LocalMCP/Runtime/dev",
                "mcp_platform_integration": "1",
                "mcp_port": "28775",
            },
        )
        self.assertTrue(any("mcp_runtime_root" in blocker for blocker in blockers))

    def test_guard_backs_up_control_before_stopping_project_server(self) -> None:
        guard = load_dev_server_guard()
        with tempfile.TemporaryDirectory(prefix="sapd guard fixture-") as temporary:
            root = Path(temporary)
            runtime_root = self.make_runtime_fixture(root)
            recovery_root = root / "recovery"
            expected = {
                "runtime_label": "dev",
                "mcp_runtime_root": str(runtime_root),
            }
            backup_paths: list[str] = []
            live_connection = sqlite3.connect(
                runtime_root / "control/control.sqlite3"
            )
            live_connection.execute("PRAGMA journal_mode=WAL")
            live_connection.execute(
                "INSERT INTO audit_events(event_id, result_code) VALUES (3, 'OK')"
            )
            live_connection.commit()

            def assert_backup_before_kill(_pid: int, _signal: int) -> None:
                self.assertEqual(len(backup_paths), 1)
                backup_database = Path(backup_paths[0]) / "control/control.sqlite3"
                self.assertTrue(backup_database.is_file())
                with closing(sqlite3.connect(backup_database)) as connection:
                    self.assertEqual(
                        connection.execute("PRAGMA integrity_check").fetchone()[0],
                        "ok",
                    )

            try:
                with patch.object(guard, "MCP_RECOVERY_ROOT", recovery_root), patch.object(
                    guard.os, "kill", side_effect=assert_backup_before_kill
                ) as kill:
                    stopped = guard.stop_project_servers(
                        self.project_process(runtime_root),
                        expected_runtime=expected,
                        backup_paths=backup_paths,
                    )
            finally:
                live_connection.close()
            self.assertEqual(stopped, ["4242"])
            kill.assert_called_once_with(4242, guard.signal.SIGTERM)
            self.assertEqual(len(backup_paths), 1)
            backup = Path(backup_paths[0])
            self.assertTrue((backup / "control/control.sqlite3").is_file())
            self.assertTrue((backup / "identity/runtime-id.txt").is_file())
            with closing(sqlite3.connect(backup / "control/control.sqlite3")) as connection:
                self.assertEqual(
                    connection.execute("PRAGMA integrity_check").fetchone()[0],
                    "ok",
                )
                self.assertEqual(
                    connection.execute("SELECT COUNT(*) FROM audit_events").fetchone()[0],
                    3,
                )

    def test_guard_refuses_stop_when_runtime_root_or_control_backup_is_unverified(
        self,
    ) -> None:
        guard = load_dev_server_guard()
        with tempfile.TemporaryDirectory(prefix="sapd guard fixture-") as temporary:
            root = Path(temporary)
            runtime_root = self.make_runtime_fixture(root)
            expected = {
                "runtime_label": "dev",
                "mcp_runtime_root": str(runtime_root),
            }
            with self.assertRaises(TypeError):
                guard.stop_project_servers(self.project_process(runtime_root))

            near_match = {
                **self.project_process(runtime_root)[0],
                "command_line": (
                    "python -m sapd_wiki.cli serve --port 5187 "
                    f"--mcp-runtime-root {runtime_root}-other"
                ),
            }
            same_string_elsewhere = {
                **self.project_process(runtime_root)[0],
                "command_line": (
                    "python -m sapd_wiki.cli serve --port 5187 "
                    f"--other-flag {runtime_root} --mcp-runtime-root /private/tmp/other"
                ),
            }
            root_with_archive_suffix = {
                **self.project_process(runtime_root)[0],
                "command_line": (
                    "python -m sapd_wiki.cli serve --port 5187 "
                    f"--mcp-runtime-root {runtime_root} archive"
                ),
            }
            duplicated_root = {
                **self.project_process(runtime_root)[0],
                "command_line": (
                    "python -m sapd_wiki.cli serve --port 5187 "
                    f"--mcp-runtime-root {runtime_root} "
                    f"--mcp-runtime-root {runtime_root}"
                ),
            }
            with patch.object(guard, "MCP_RECOVERY_ROOT", root / "recovery"), patch.object(
                guard.os, "kill"
            ) as kill:
                with self.assertRaises(guard.GuardSafetyError):
                    guard.stop_project_servers(
                        [near_match],
                        expected_runtime=expected,
                    )
                kill.assert_not_called()
                with self.assertRaises(guard.GuardSafetyError):
                    guard.stop_project_servers(
                        [same_string_elsewhere],
                        expected_runtime=expected,
                    )
                kill.assert_not_called()
                for invalid_process in (root_with_archive_suffix, duplicated_root):
                    with self.assertRaises(guard.GuardSafetyError):
                        guard.stop_project_servers(
                            [invalid_process],
                            expected_runtime=expected,
                        )
                    kill.assert_not_called()

            (runtime_root / "control" / "control.sqlite3").unlink()
            with patch.object(guard, "MCP_RECOVERY_ROOT", root / "recovery-2"), patch.object(
                guard.os, "kill"
            ) as kill:
                with self.assertRaises(guard.GuardSafetyError):
                    guard.stop_project_servers(
                        self.project_process(runtime_root),
                        expected_runtime=expected,
                    )
                kill.assert_not_called()

    def test_guard_restarts_5173_when_persistent_mcp_runtime_is_not_attached(
        self,
    ) -> None:
        guard = load_dev_server_guard()
        health = {
            "ok": True,
            "json": {
                "data": {
                    "runtime": {
                        "label": "stable",
                        "settings_paths": {"data_root": str(ROOT)},
                    }
                }
            },
        }
        expected = {
            "runtime_label": "stable",
            "project_root": str(ROOT),
            "mcp_platform_integration": "1",
        }
        self.assertTrue(
            guard.existing_server_requires_restart(
                [{"is_project_server": True, "command_line": "sapd_wiki.cli serve"}],
                health,
                expected,
            )
        )
        self.assertFalse(
            guard.existing_server_requires_restart(
                [
                    {
                        "is_project_server": True,
                        "command_line": (
                            "sapd_wiki.cli serve --mcp-platform-integration"
                        ),
                    }
                ],
                health,
                expected,
            )
        )


if __name__ == "__main__":
    unittest.main()
