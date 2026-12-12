"""Executable composition root for the local Web-development MCP sidecar."""

from __future__ import annotations

import argparse
import secrets
from collections.abc import Mapping
from pathlib import Path

from .base_query_service import POLICY_VERSION, BaseKnowledgeQueryService
from .core_adapter import CoreKnowledgeServiceAdapter
from .dev_fixture import create_dev_formal_base
from .audit import AuditLogger
from .control_store import ControlStore
from .sidecar import Sidecar, SidecarConfig


def _resolve_base_database(runtime_root: Path, base_database: Path | None) -> Path:
    if base_database is None:
        fixture_root = runtime_root / "base-fixture"
        fixture_root.mkdir(parents=True, exist_ok=True)
        candidate = fixture_root / "base-knowledge.sqlite3"
        return candidate if candidate.exists() else create_dev_formal_base(fixture_root)
    candidate = Path(base_database)
    if not candidate.is_absolute() or candidate.is_symlink():
        raise ValueError("base database must be an explicit absolute non-symlink path")
    return candidate.resolve(strict=True)


def run_dev_sidecar(
    *,
    runtime_root: Path,
    base_database: Path | None,
    configured_port: int,
    lifecycle_projection_path: Path | None = None,
    lifecycle_workbench_path: Path | None = None,
    content_supplemental_path: Path | None = None,
    content_supplemental_content_root: Path | None = None,
    content_supplemental_content_roots: Mapping[str, Path] | None = None,
    content_asset_db: Path | None = None,
    **_legacy_options: object,
) -> None:
    """Run the five-tool projection on loopback HTTP without setup secrets."""

    root = Path(runtime_root).expanduser().resolve()
    root.mkdir(parents=True, exist_ok=True)
    resolved_base = _resolve_base_database(root, base_database)
    core = BaseKnowledgeQueryService.create(
        base_database=resolved_base,
        # Cursor integrity belongs to the read-only query contract. It is not a
        # transport credential and is kept in-process rather than persisted.
        cursor_key=secrets.token_bytes(32),
        lifecycle_projection_path=lifecycle_projection_path,
        lifecycle_workbench_path=lifecycle_workbench_path,
        content_supplemental_path=content_supplemental_path,
        content_supplemental_content_root=content_supplemental_content_root,
        content_supplemental_content_roots=content_supplemental_content_roots,
        content_asset_db=content_asset_db,
    )
    control_store = None
    audit = None
    verifier_path = root / "verifier-key.bin"
    period_key_path = root / "audit-period-key.bin"
    if verifier_path.is_file() and period_key_path.is_file():
        control_store = ControlStore(
            root / "control" / "control.sqlite3",
            verifier_key=verifier_path.read_bytes(),
            auto_prune_audit=False,
        )
        audit = AuditLogger(
            control_store,
            period_key=period_key_path.read_bytes(),
        )
    sidecar = Sidecar.build(
        config=SidecarConfig.for_web_dev(
            configured_port=configured_port,
            policy_version=POLICY_VERSION,
        ),
        service=CoreKnowledgeServiceAdapter(core),
        audit=audit,
        connection_store=control_store,
    )
    try:
        sidecar.run()
    finally:
        sidecar.close()
        if control_store is not None:
            control_store.close()
        core.close()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Run the local SAPD Wiki Streamable HTTP MCP sidecar"
    )
    parser.add_argument("--runtime-root", required=True)
    parser.add_argument("--base-db")
    parser.add_argument("--lifecycle-projection")
    parser.add_argument("--lifecycle-workbench")
    parser.add_argument("--content-supplemental")
    parser.add_argument("--content-asset-db")
    parser.add_argument("--content-supplemental-root")
    parser.add_argument(
        "--content-supplemental-source-root",
        action="append",
        nargs=2,
        metavar=("NAME", "PATH"),
    )
    parser.add_argument("--port", required=True, type=int)
    args = parser.parse_args(argv)
    run_dev_sidecar(
        runtime_root=Path(args.runtime_root),
        base_database=Path(args.base_db) if args.base_db else None,
        configured_port=args.port,
        lifecycle_projection_path=(
            Path(args.lifecycle_projection) if args.lifecycle_projection else None
        ),
        lifecycle_workbench_path=(
            Path(args.lifecycle_workbench) if args.lifecycle_workbench else None
        ),
        content_supplemental_path=(
            Path(args.content_supplemental) if args.content_supplemental else None
        ),
        content_supplemental_content_root=(
            Path(args.content_supplemental_root)
            if args.content_supplemental_root
            else None
        ),
        content_supplemental_content_roots={
            str(name): Path(path)
            for name, path in (args.content_supplemental_source_root or [])
        },
        content_asset_db=Path(args.content_asset_db) if args.content_asset_db else None,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
