#!/usr/bin/env python3
"""Check a SAPD Wiki ZIP alpha bundle runtime directory."""

from __future__ import annotations

import argparse
import hashlib
import ipaddress
import json
import os
import re
import socket
import sqlite3
import sys
import tempfile
from contextlib import closing
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parent
SRC_ROOT = REPO_ROOT / "src"


def configure_import_roots() -> None:
    if getattr(sys, "frozen", False):
        frozen_root_value = getattr(sys, "_MEIPASS", "")
        if not frozen_root_value:
            raise RuntimeError("frozen runtime root is unavailable")
        runtime_source_root = Path(frozen_root_value).resolve() / "runtime_src"
        package_root = runtime_source_root / "sapd_wiki"
        required_package_files = [
            package_root / "__init__.py",
            package_root / "projection_contract.py",
            package_root / "reviewed_roles.py",
            package_root / "reconciled_sources.py",
            package_root / "confirmed_export_050.py",
            package_root / "user_schema.py",
        ]
        if not runtime_source_root.is_dir() or not all(
            path.is_file() for path in required_package_files
        ):
            raise RuntimeError(
                "frozen runtime source package is unavailable: "
                f"{runtime_source_root}"
            )
        import_roots = (runtime_source_root,)
    else:
        import_roots = (SCRIPT_DIR, SRC_ROOT)

    for import_root in import_roots:
        import_value = str(import_root)
        if import_value in sys.path:
            sys.path.remove(import_value)
        sys.path.insert(0, import_value)


configure_import_roots()

from create_user_db import DEFAULT_SCHEMA_VERSION, initialize_user_db
from sapd_wiki.projection_contract import (
    UI_PROJECTION_SUITE_VERSION,
    ProjectionIdentity,
    ProjectionManifestError,
    knowledge_version_for_artifact_sha256,
    load_projection_identity,
    parent_source_db_sha256,
)
from sapd_wiki.reconciled_sources import registered_candidate
from sapd_wiki.confirmed_export_050 import (
    ASSET_SHA, MANIFEST_SHA, PARENT_SHA, QUERY_SHA, confirmed_database, verify_bundle_frontend,
)
from sapd_wiki.reviewed_roles import REVIEW_FILE, project_roles, runtime_decisions
from sapd_wiki.user_schema import has_unique_key, inspect_user_schema


REQUIRED_MANIFEST_FIELDS = [
    "app_version",
    "bundle_type",
    "platform",
    "build_time",
    "knowledge_version",
    "parent_source_db_sha256",
    "projection_contract_version",
    "base_database",
    "user_database",
    "frontend",
    "backend",
]

MAC_DEMO_FILES = frozenset(f"dashboard-home-demo.{ext}" for ext in ("js", "html", "css"))
SUPPORTED_PLATFORMS = {"win-x64", "mac-arm64", "mac-x64"}
SHA256_PATTERN = re.compile(r"^[0-9a-f]{64}$")
PLACEHOLDER_BACKEND = b"This is a placeholder backend marker for structure checks only.\n"


def is_loopback_host(host: str) -> bool:
    value = str(host or "").strip().strip("[]").lower()
    if value == "localhost":
        return True
    try:
        address = ipaddress.ip_address(value)
    except ValueError:
        return False
    return address.version == 4 and address.is_loopback


def safe_bundle_child(base_dir: Path, file_value: Any, default_name: str) -> Path:
    raw_value = str(file_value or default_name).strip()
    relative = Path(raw_value)
    if not raw_value:
        raise ValueError("empty path")
    if relative.is_absolute():
        raise ValueError(f"absolute path is not allowed: {raw_value}")
    if any(part in {"", ".", ".."} for part in relative.parts):
        raise ValueError(f"path traversal is not allowed: {raw_value}")
    base = base_dir.resolve()
    candidate = (base / relative).resolve()
    try:
        candidate.relative_to(base)
    except ValueError as error:
        raise ValueError(f"path escapes bundle directory: {raw_value}") from error
    return candidate


def parse_port(value: Any, default: int) -> int:
    port = int(value if value is not None else default)
    if port < 1 or port > 65535:
        raise ValueError(f"port out of range: {port}")
    return port


def parse_port_list(value: Any, default: list[int]) -> list[int]:
    if value is None:
        raw_ports = default
    elif isinstance(value, list):
        raw_ports = value
    else:
        raise ValueError("fallback_ports must be a list")
    ports: list[int] = []
    for raw_port in raw_ports:
        ports.append(parse_port(raw_port, 0))
    return ports


def expected_backend_name(platform_name: str) -> str:
    return "SAPD-Wiki-Backend.exe" if platform_name.startswith("win") else "SAPD-Wiki-Backend"


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def load_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def check_database_projection(
    base_db: Path, asset_db: Path | None, *, structure_only: bool,
    frontend: Path | None = None, packaged: bool = False,
) -> ProjectionIdentity | None:
    """Check approval scope and OI-038. Callers verify the actual assembled DB hashes."""
    directory = base_db.parent
    manifest = directory / "base-manifest.json"
    for path in (base_db, asset_db, manifest, directory / REVIEW_FILE):
        if path is not None and (path.is_symlink() or path.parent.is_symlink()):
            raise ValueError(f"symbolic link in database projection: {path}")
    for db in (base_db, asset_db):
        if db is not None and any(Path(str(db) + suffix).exists() for suffix in ("-wal", "-shm", "-journal")):
            raise ValueError("database sidecar requires a clean snapshot")
    payload = load_json(manifest) if manifest.exists() else {}
    if not isinstance(payload, dict):
        raise ProjectionManifestError("projection manifest must be an object")
    identity = load_projection_identity(manifest) if "role_review_sha256" in payload else None
    decisions = runtime_decisions(directory, identity.role_review_sha256 if identity else "")
    with closing(sqlite3.connect(base_db.resolve(strict=True).as_uri() + "?mode=ro&immutable=1", uri=True)) as conn:
        # The reviewed display mapping cannot authorize a registered data repair.
        conn.execute("PRAGMA query_only=ON")
        if registered_candidate(conn):
            exact = confirmed_database(conn)
            # Historical structure tests may still inspect a non-runnable placeholder.
            # Never grant that exception to the confirmed identity or a claim to it.
            if exact:
                if (not identity or identity.artifact_db_sha256 != QUERY_SHA
                        or identity.parent_source_db_sha256 != PARENT_SHA
                        or identity.content_asset_sha256 != ASSET_SHA
                        or not asset_db or sha256_file(asset_db) != ASSET_SHA
                        or (not packaged and sha256_file(manifest) != MANIFEST_SHA)):
                    raise ValueError("IMPORT_PUBLICATION_BLOCKED: isolated candidate is not approved for packaging")
                verify_bundle_frontend(frontend, packaged=packaged)
            elif not (structure_only and identity and identity.artifact_db_sha256 != QUERY_SHA):
                raise ValueError("IMPORT_PUBLICATION_BLOCKED: isolated candidate is not approved for packaging")
        if identity:
            if (not asset_db or payload["base_database"].get("file") != base_db.name
                    or payload["content_asset_database"].get("file") != asset_db.name):
                raise ProjectionManifestError("OI-038 database files do not match the review manifest")
            conn.row_factory = sqlite3.Row
            rows = [dict(row) for row in conn.execute(
                "SELECT id, type, code, category, title, status FROM knowledge_items "
                "WHERE status='active' AND type IN ('work_role_reference', 'work_function')"
            )]
            project_roles((r for r in rows if r["type"] == "work_role_reference"),
                          (r for r in rows if r["type"] == "work_function"), decisions)
    return identity


def verify_mac_projection(identity: ProjectionIdentity | None, frontend: Path) -> None:
    """macOS 0.5.0 must not silently fall back to an older unregistered release."""
    if not identity or identity.artifact_db_sha256 != QUERY_SHA:
        raise ValueError("IMPORT_PUBLICATION_BLOCKED: macOS requires the confirmed query and role review")
    if any(path.name.casefold() in MAC_DEMO_FILES for path in frontend.rglob("*")):
        raise ValueError("IMPORT_PUBLICATION_BLOCKED: macOS frontend contains a dashboard demo")


def is_port_available(host: str, port: int) -> bool:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.settimeout(0.2)
            return sock.connect_ex((host, port)) != 0
    except OSError:
        return False


# Old 0.3 databases can lack an entire feature. A partial schema must not
# become an empty view or be repaired by startup against the live user file.
DESKTOP_GROUPS = (
    ("user_workspaces", "user_workspace_items", "workspace_id"),
    ("user_data_baskets", "user_data_basket_items", "basket_id"),
    ("user_export_profiles", "user_export_jobs", None),
)
DESKTOP_FIELDS = {
    "user_workspaces": "id name description status created_at updated_at",
    "user_workspace_items": "id workspace_id target_ref item_status sort_order payload_json created_at updated_at",
    "user_data_baskets": "id name description status created_at updated_at",
    "user_data_basket_items": "id basket_id target_ref object_type object_title payload_json created_at updated_at",
    "user_export_profiles": "id name export_type config_json created_at updated_at",
    "user_export_jobs": "id profile_id export_type source_ref status preview_json output_path created_at updated_at",
}


def inspect_desktop_tables(db: sqlite3.Connection) -> set[str]:
    tables = {row[0] for row in db.execute("SELECT name FROM main.sqlite_schema WHERE type='table'")}
    invalid = "用户库功能表、关联字段或唯一约束不完整。请保留原库并核对备份。"
    for parent, child, foreign_key in DESKTOP_GROUPS:
        if not tables.intersection((parent, child)):
            continue
        for table in (parent, child):
            columns = db.execute(f"PRAGMA main.table_info({table})").fetchall()
            if (table not in tables or not set(DESKTOP_FIELDS[table].split()) <= {col[1] for col in columns}
                    or [col[1] for col in columns if col[5]] != ["id"]):
                raise ValueError(invalid)
        if foreign_key:
            links = db.execute(f"PRAGMA main.foreign_key_list({child})")
            if not any((row[2], row[3], row[4], row[6]) == (parent, foreign_key, "id", "CASCADE") for row in links):
                raise ValueError(invalid)
            if not has_unique_key(db, child, (foreign_key, "target_ref")):
                raise ValueError(invalid)
    return tables


def inspect_desktop_user(path: Path, *, structure_only: bool = False) -> None:
    if inspect_user_schema(path, structure_only=structure_only) != DEFAULT_SCHEMA_VERSION:
        raise ValueError("旧版用户库须先预检并备份，确认升级后再启动。原库已保留。")
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as db:
        db.execute("PRAGMA trusted_schema=OFF")
        inspect_desktop_tables(db)


def prepare_user_database(path: Path, expected: str, *, create: bool, read_only: bool) -> tuple[str, str]:
    if expected != DEFAULT_SCHEMA_VERSION:
        raise ValueError("运行目录声明的用户库版本与本程序不匹配。")
    if os.path.lexists(path):
        inspect_desktop_user(path)
        return "user_schema_matches", expected
    if any(os.path.lexists(str(path) + suffix) for suffix in ("-wal", "-shm", "-journal")):
        raise ValueError("用户库文件不完整。请恢复原库并重新启动。")
    if read_only:
        return "user_db_pending_initialization", "first launch will initialize the user database"
    if not create:
        raise ValueError("user database missing")
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as stage:
        candidate = Path(stage) / path.name
        initialize_user_db(candidate, expected)
        if inspect_user_schema(candidate) != expected:
            raise ValueError("新用户库未通过检查。")
        os.link(candidate, path)  # Exclusive, never replace a concurrently created database.
    return "user_db_initialized", expected


def check_bundle(bundle_root: Path, create_user: bool = False, *, read_only: bool = False) -> dict[str, Any]:
    if read_only and create_user:
        raise ValueError("read-only validation cannot initialize a user database")
    root = bundle_root.resolve()
    frontend = root / "app" / "frontend-dist"
    manifest_path = root / "data" / "base" / "base-manifest.json"
    config_path = root / "config" / "app-config.json"
    logs_dir = root / "logs"
    diagnostics_dir = root / "diagnostics"

    checks: list[dict[str, Any]] = []

    def add(name: str, ok: bool, detail: str = "") -> None:
        checks.append({"name": name, "ok": ok, "detail": detail})

    add("bundle_root_exists", root.exists(), str(root))
    add("frontend_dist_exists", frontend.exists(), str(frontend))
    add("manifest_exists", manifest_path.exists(), str(manifest_path))
    add("config_exists", config_path.exists(), str(config_path))
    add("logs_dir_exists", logs_dir.exists(), str(logs_dir))
    add("diagnostics_dir_exists", diagnostics_dir.exists(), str(diagnostics_dir))

    manifest: dict[str, Any] = {}
    if any(path.is_symlink() for path in (root / "data", manifest_path.parent, manifest_path)):
        add("manifest_json_valid", False, "symbolic link in base manifest path")
    elif manifest_path.exists():
        try:
            payload = load_json(manifest_path)
            if not isinstance(payload, dict):
                raise ValueError("manifest must be an object")
            manifest = payload
            add("manifest_json_valid", True)
        except (OSError, ValueError) as error:
            add("manifest_json_valid", False, str(error))
    else:
        add("manifest_json_valid", False, "manifest missing")

    for field in REQUIRED_MANIFEST_FIELDS:
        add(f"manifest_has_{field}", field in manifest)

    platform_name = str(manifest.get("platform", ""))
    add("platform_supported", platform_name in SUPPORTED_PLATFORMS, platform_name)
    if platform_name:
        backend_path = root / expected_backend_name(platform_name)
        add("backend_component_exists", backend_path.exists(), str(backend_path))

    base_info = manifest.get("base_database", {}) if isinstance(manifest.get("base_database"), dict) else {}
    asset_info = (
        manifest.get("content_asset_database", {})
        if isinstance(manifest.get("content_asset_database"), dict)
        else {}
    )
    user_info = manifest.get("user_database", {}) if isinstance(manifest.get("user_database"), dict) else {}
    artifact_manifest_hash = str(base_info.get("sha256") or "").lower()
    parent_manifest_hash = str(manifest.get("parent_source_db_sha256") or "").lower()
    knowledge_version = str(manifest.get("knowledge_version") or "")
    projection_contract = str(manifest.get("projection_contract_version") or "")
    artifact_hash_valid = bool(SHA256_PATTERN.fullmatch(artifact_manifest_hash))
    parent_hash_valid = bool(SHA256_PATTERN.fullmatch(parent_manifest_hash))
    add("base_db_sha256_format_valid", artifact_hash_valid, artifact_manifest_hash)
    add("parent_source_db_sha256_format_valid", parent_hash_valid, parent_manifest_hash)
    add(
        "projection_contract_version_matches",
        projection_contract == UI_PROJECTION_SUITE_VERSION,
        f"actual={projection_contract}; expected={UI_PROJECTION_SUITE_VERSION}",
    )
    if artifact_hash_valid:
        expected_knowledge_version = knowledge_version_for_artifact_sha256(
            artifact_manifest_hash
        )
        add(
            "knowledge_version_matches_artifact",
            knowledge_version == expected_knowledge_version,
            f"actual={knowledge_version}; expected={expected_knowledge_version}",
        )
    else:
        add(
            "knowledge_version_matches_artifact",
            False,
            "base_database.sha256 is unavailable or invalid",
        )
    base_file = base_info.get("file", "sapd_wiki_base.sqlite3")
    user_file = user_info.get("file", "sapd_wiki_user.sqlite3")
    expected_user_schema = user_info.get("schema_version", DEFAULT_SCHEMA_VERSION)
    base_db: Path | None = None
    content_asset_db: Path | None = None
    user_db: Path | None = None
    try:
        if (manifest_path.parent / str(base_file)).is_symlink():
            raise ValueError("base database must not be a symbolic link")
        base_db = safe_bundle_child(root / "data" / "base", base_file, "sapd_wiki_base.sqlite3")
        add("base_db_path_safe", True, str(base_db.relative_to(root)))
    except ValueError as error:
        add("base_db_path_safe", False, str(error))
    if asset_info:
        try:
            if (manifest_path.parent / str(asset_info.get("file"))).is_symlink():
                raise ValueError("asset database must not be a symbolic link")
            content_asset_db = safe_bundle_child(
                root / "data" / "base",
                asset_info.get("file"),
                "sapd_content_assets.sqlite3",
            )
            add(
                "content_asset_db_path_safe",
                True,
                str(content_asset_db.relative_to(root)),
            )
        except ValueError as error:
            add("content_asset_db_path_safe", False, str(error))
    try:
        user_path = root / "data" / "user" / str(user_file)
        if user_path.resolve() != user_path or user_path.is_symlink():
            raise ValueError("user database links are not allowed")
        user_db = safe_bundle_child(root / "data" / "user", user_file, "sapd_wiki_user.sqlite3")
        add("user_db_path_safe", True, str(user_db.relative_to(root)))
    except ValueError as error:
        add("user_db_path_safe", False, str(error))

    add("base_db_exists", bool(base_db and base_db.exists()), str(base_db) if base_db else "unsafe base database path")
    if base_db and base_db.exists() and base_info.get("sha256"):
        actual_hash = sha256_file(base_db)
        add("base_db_sha256_matches", actual_hash == base_info["sha256"], actual_hash)
    elif base_db and base_db.exists():
        add("base_db_sha256_matches", False, "manifest missing base_database.sha256")
    else:
        add("base_db_sha256_matches", False, "base database missing")
    if base_db and base_db.exists():
        try:
            actual_parent_hash = parent_source_db_sha256(base_db)
            add(
                "parent_source_db_sha256_matches",
                parent_hash_valid and actual_parent_hash == parent_manifest_hash,
                f"actual={actual_parent_hash}; manifest={parent_manifest_hash}",
            )
        except ProjectionManifestError as error:
            add("parent_source_db_sha256_matches", False, str(error))
    else:
        add(
            "parent_source_db_sha256_matches",
            False,
            "base database missing",
        )
    if asset_info:
        add(
            "content_asset_db_exists",
            bool(content_asset_db and content_asset_db.exists()),
            str(content_asset_db)
            if content_asset_db
            else "unsafe content asset database path",
        )
        if content_asset_db and content_asset_db.exists() and asset_info.get("sha256"):
            actual_asset_hash = sha256_file(content_asset_db)
            add(
                "content_asset_db_sha256_matches",
                actual_asset_hash == asset_info["sha256"],
                actual_asset_hash,
            )
        elif content_asset_db and content_asset_db.exists():
            add(
                "content_asset_db_sha256_matches",
                False,
                "manifest missing content_asset_database.sha256",
            )
        else:
            add(
                "content_asset_db_sha256_matches",
                False,
                "content asset database missing",
            )

    try:
        if not base_db or base_db.parent != manifest_path.parent or not manifest:
            raise ValueError("base database and manifest must share a directory")
        package = manifest.get("package")
        backend = root / expected_backend_name(platform_name)
        structure_only = (
            not create_user and not read_only and isinstance(package, dict) and package.get("placeholder_backend") is True
            and not backend.is_symlink() and backend.is_file()
            and backend.stat().st_size == len(PLACEHOLDER_BACKEND) and backend.read_bytes() == PLACEHOLDER_BACKEND
        )
        identity = check_database_projection(
            base_db, content_asset_db, structure_only=structure_only, frontend=frontend, packaged=True,
        )
        if (platform_name.startswith("mac-") and manifest.get("bundle_type") == "zip-portable"
                and manifest.get("app_version") == "0.5.0"):
            verify_mac_projection(identity, frontend)
        if identity and identity.artifact_db_sha256 == QUERY_SHA:
            settings = load_json(config_path)
            if (not isinstance(settings, dict) or settings.get("frontend_dist") != "app/frontend-dist"
                    or settings.get("base_database") != base_db.relative_to(root).as_posix()
                    or user_file != "sapd_wiki_user.sqlite3"
                    or settings.get("user_database") != "data/user/sapd_wiki_user.sqlite3"
                    or settings.get("content_asset_database") != content_asset_db.relative_to(root).as_posix()):
                raise ValueError("IMPORT_PUBLICATION_BLOCKED: confirmed runtime paths changed")
        add("database_projection_valid", True, identity.role_review_sha256 if identity else "legacy")
    except (OSError, sqlite3.Error, ValueError, ProjectionManifestError) as error:
        add("database_projection_valid", False, str(error))

    if read_only:
        add("logs_access", os.access(logs_dir, os.W_OK), str(logs_dir))
    else:
        try:
            from tempfile import TemporaryFile
            with TemporaryFile(dir=logs_dir) as probe:
                probe.write(b"ok")
            add("logs_writable", True)
        except OSError as error:
            add("logs_writable", False, str(error))

    config: dict[str, Any] = {}
    if config_path.exists():
        try:
            config = load_json(config_path)
            add("config_json_valid", True)
        except json.JSONDecodeError as error:
            add("config_json_valid", False, str(error))
        except OSError as error:
            add("config_json_valid", False, str(error))
    else:
        add("config_json_valid", False, "config missing")
    add("config_frontend_path_set", bool(config.get("frontend_dist")), str(config.get("frontend_dist", "")))
    add("config_base_db_path_set", bool(config.get("base_database")), str(config.get("base_database", "")))
    if asset_info:
        add(
            "config_content_asset_db_path_set",
            bool(config.get("content_asset_database")),
            str(config.get("content_asset_database", "")),
        )
    add("config_user_db_path_set", bool(config.get("user_database")), str(config.get("user_database", "")))
    host = str(config.get("host", "127.0.0.1")).strip() or "127.0.0.1"
    host_is_loopback = is_loopback_host(host)
    add("config_host_loopback", host_is_loopback, host)
    try:
        preferred = parse_port(config.get("preferred_port"), 18765)
        add("config_preferred_port_valid", True, str(preferred))
    except (TypeError, ValueError) as error:
        preferred = None
        add("config_preferred_port_valid", False, str(error))
    try:
        fallbacks = parse_port_list(config.get("fallback_ports"), [18766, 18767, 18768])
        add("config_fallback_ports_valid", True, ",".join(str(port) for port in fallbacks))
    except (TypeError, ValueError) as error:
        fallbacks = []
        add("config_fallback_ports_valid", False, str(error))
    selected_port = None
    candidate_ports = ([preferred] if preferred else []) + fallbacks
    if host_is_loopback:
        for port in candidate_ports:
            if is_port_available(host, port):
                selected_port = port
                break
    add("available_port_found", selected_port is not None, f"{host}:{selected_port}" if selected_port else "none")

    if user_db:
        try:
            name, detail = prepare_user_database(
                user_db, expected_user_schema, create=create_user and all(c["ok"] for c in checks), read_only=read_only,
            )
            add(name, True, detail)
        except (OSError, ValueError, sqlite3.Error) as error:
            add("user_schema_matches", False, str(error))
    ok = all(check["ok"] for check in checks)
    return {"bundle_root": str(root), "ok": ok, "selected_port": selected_port, "checks": checks}


def main() -> int:
    parser = argparse.ArgumentParser(description="Check a SAPD Wiki ZIP alpha bundle.")
    parser.add_argument("bundle_root", type=Path)
    parser.add_argument("--create-user-db", action="store_true")
    parser.add_argument("--json", action="store_true", help="Print machine-readable JSON.")
    args = parser.parse_args()

    result = check_bundle(args.bundle_root, create_user=args.create_user_db)
    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    else:
        for check in result["checks"]:
            status = "PASS" if check["ok"] else "FAIL"
            detail = f" - {check['detail']}" if check.get("detail") else ""
            print(f"{status} {check['name']}{detail}")
        print(f"selected_port={result['selected_port']}")
        print(f"result={'pass' if result['ok'] else 'fail'}")
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
