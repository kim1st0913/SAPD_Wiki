#!/usr/bin/env python3
"""Build the manually requested Windows no-license portable ZIP locally.

The entry point always assembles the current frontend/Electron source and the
approved local databases.  A backend comes from the exact-source cache or one
matching public workflow artifact; this script does not schedule, watch, or
retry a failed build.
"""

from __future__ import annotations

from contextlib import contextmanager
from datetime import datetime
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
import zipfile
from pathlib import PurePosixPath

REPO_ROOT = Path(__file__).resolve().parents[1]
ELECTRON_ROOT = REPO_ROOT / "apps" / "electron"
PACKAGE_JSON = ELECTRON_ROOT / "package.json"
FRONTEND_ROOT = REPO_ROOT / "frontend" / "capability-browser"
GENERATED_DATA_ROOT = FRONTEND_ROOT / "public" / "data"
BASE_DB = REPO_ROOT / "data" / "database" / "sapd_wiki.sqlite3"
CONTENT_ASSET_DB = REPO_ROOT / "data" / "database" / "sapd_content_assets.sqlite3"
BACKEND_CACHE_ROOT = ELECTRON_ROOT / ".build" / "backend-cache" / "win-x64"
BUILD_ROOT = ELECTRON_ROOT / ".build" / "local-windows-package"
RELEASE_ROOT = ELECTRON_ROOT / "releases"
LOCK_PATH = ELECTRON_ROOT / ".build" / "local-windows-package.lock"
BACKEND_NAME = "SAPD-Wiki-Backend.exe"
SOURCE_DATA_ARTIFACT = "guides/archimate-poster/archimate-poster-v3.2-zh.pdf"
SOURCE_DATA_ARTIFACTS = {SOURCE_DATA_ARTIFACT}
MAX_BACKEND_ARCHIVE_FILES = 20_000
MAX_BACKEND_ARCHIVE_BYTES = 2 * 1024 * 1024 * 1024
GITHUB_RUN_LIMIT = 20
GITHUB_RUN_WAIT_SECONDS = 20 * 60
GITHUB_POLL_INTERVAL_SECONDS = 5
SHA40_RE = re.compile(r"^[0-9a-f]{40}$")
REQUIRED_RUNTIME_FILES = (
    "SAPD Wiki.exe",
    "resources/app.asar",
    "resources/runtime-template/SAPD-Wiki-Backend.exe",
    "resources/runtime-template/config/app-config.json",
    "resources/runtime-template/data/base/sapd_wiki_base.sqlite3",
    "resources/runtime-template/data/base/sapd_content_assets.sqlite3",
    "resources/runtime-template/data/user/sapd_wiki_user.sqlite3",
    "使用说明.txt",
)
REQUIRED_DATA_FILES = (
    "analytics-summary.json",
    "standards-index.json",
    "guides/security-architecture-design.json",
    "guides/data-security-design.json",
    "guides/light-planning.json",
    "capability-workbench.json",
    "content-views.json",
    "maintenance-knowledge.json",
    "lifecycle-knowledge.json",
)
NO_LICENSE_CONFIG = {
    "state": "open",
    "display_text": "无限制版",
    "license_mode": "no-license",
    "enabled": False,
}
GITHUB_REPOSITORY = "kim1st0913/SAPD_Wiki"
WINDOWS_WORKFLOW = "windows-code-bundle.yml"
BACKEND_INPUTS = (
    "src",
    "scripts/run_local_server.py",
    "scripts/check_bundle_runtime.py",
    "scripts/export_diagnostics.py",
    "scripts/create_user_db.py",
    "scripts/verify_windows_runtime.py",
    "scripts/windows_delivery_data.py",
    "scripts/package_backend_pyinstaller.py",
    "scripts/package_backend_windows.ps1",
    "requirements/windows-build-py311-x64.lock",
    "pyproject.toml",
    "docs/01-architecture/contracts/mcp/base-knowledge/v1",
)


class PackageError(RuntimeError):
    """A local packaging failure with an actionable message."""


@contextmanager
def package_lock():
    LOCK_PATH.parent.mkdir(parents=True, exist_ok=True)
    handle = None
    lock_fd: int | None = None
    try:
        try:
            import fcntl
        except ImportError:  # pragma: no cover - Windows host fallback
            fcntl = None
        if fcntl is not None:
            handle = LOCK_PATH.open("a+", encoding="utf-8")
            try:
                fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError as error:
                handle.close()
                handle = None
                raise PackageError("已有另一个 Windows 本地打包正在运行") from error
        else:  # pragma: no cover - Windows host fallback
            try:
                lock_fd = os.open(LOCK_PATH, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            except FileExistsError as error:
                raise PackageError("已有另一个 Windows 本地打包正在运行") from error
        yield
    finally:
        if handle is not None:
            import fcntl

            fcntl.flock(handle.fileno(), fcntl.LOCK_UN)
            handle.close()
        if lock_fd is not None:
            os.close(lock_fd)
            LOCK_PATH.unlink(missing_ok=True)


def run(command: list[str], *, cwd: Path, env: dict[str, str] | None = None) -> None:
    completed = subprocess.run(command, cwd=cwd, env=env, check=False)
    if completed.returncode:
        raise PackageError(f"命令失败（退出码 {completed.returncode}）：{' '.join(command)}")


def app_version() -> str:
    package = json.loads(PACKAGE_JSON.read_text(encoding="utf-8"))
    version = str(package.get("version") or "").strip()
    if not version:
        raise PackageError(f"package.json 缺少版本号：{PACKAGE_JSON}")
    return version


def source_revision() -> str:
    completed = subprocess.run(
        ["git", "rev-parse", "HEAD"],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    if completed.returncode:
        raise PackageError("无法读取当前源码 revision")
    revision = completed.stdout.strip().lower()
    if len(revision) != 40 or any(character not in "0123456789abcdef" for character in revision):
        raise PackageError(f"当前源码 revision 无效：{revision}")
    return revision


def backend_dirty_paths() -> list[str]:
    completed = subprocess.run(
        ["git", "status", "--short", "--untracked-files=all", "--", *BACKEND_INPUTS],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        check=True,
    )
    paths: list[str] = []
    for line in completed.stdout.splitlines():
        if not line:
            continue
        path = line[3:]
        if " -> " in path:
            path = path.rsplit(" -> ", 1)[-1]
        paths.append(path)
    return paths


def backend_cache_info(backend_root: Path, expected_source_revision: str) -> dict[str, object]:
    executable = backend_root / BACKEND_NAME
    internal = backend_root / "_internal"
    build_info_path = backend_root / "build-info.json"
    if not executable.is_file() or not internal.is_dir() or not build_info_path.is_file():
        raise PackageError(f"Windows backend cache 结构不完整：{backend_root}")
    try:
        build_info = json.loads(build_info_path.read_text(encoding="utf-8-sig"))
    except (OSError, UnicodeError, json.JSONDecodeError) as error:
        raise PackageError(f"Windows backend build-info.json 无法读取：{build_info_path}") from error
    source = str(build_info.get("sourceRevision") or "").strip().lower()
    if source != expected_source_revision:
        raise PackageError(f"backend cache sourceRevision 不匹配：{build_info_path}")
    if build_info.get("platform") != "win-x64" or build_info.get("executable") != BACKEND_NAME:
        raise PackageError(f"backend cache 身份不匹配：{build_info_path}")
    return build_info


def backend_inputs_match(cache_revision: str, current_revision: str) -> bool:
    if cache_revision == current_revision:
        return True
    if not SHA40_RE.fullmatch(cache_revision) or not SHA40_RE.fullmatch(current_revision):
        return False
    completed = subprocess.run(
        ["git", "diff", "--quiet", cache_revision, current_revision, "--", *BACKEND_INPUTS],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    return completed.returncode == 0


def cached_backend_candidates(revision: str) -> list[tuple[str, Path]]:
    if not BACKEND_CACHE_ROOT.is_dir():
        return []
    candidates: list[tuple[str, Path]] = []
    for path in sorted(BACKEND_CACHE_ROOT.iterdir(), key=lambda item: item.name):
        if not path.is_dir() or path.name.startswith("."):
            continue
        cache_revision = path.name.lower()
        if not SHA40_RE.fullmatch(cache_revision):
            continue
        try:
            backend_cache_info(path, cache_revision)
        except PackageError:
            continue
        candidates.append((cache_revision, path))
    candidates.sort(key=lambda item: (item[0] != revision, -item[1].stat().st_mtime))
    return candidates


def gh_json(endpoint: str) -> object:
    try:
        completed = subprocess.run(
            ["gh", "api", endpoint],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            check=False,
            timeout=60,
        )
    except (OSError, subprocess.TimeoutExpired) as error:
        raise PackageError(f"GitHub API 读取失败：{endpoint}") from error
    if completed.returncode:
        detail = (completed.stderr or completed.stdout).strip().replace("\n", " ")
        raise PackageError(f"GitHub API 读取失败：{detail[:300]}")
    try:
        return json.loads(completed.stdout)
    except json.JSONDecodeError as error:
        raise PackageError(f"GitHub API 返回无法解析：{endpoint}") from error


def gh_command(command: list[str], *, timeout: int = 120) -> None:
    try:
        completed = subprocess.run(
            command,
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            check=False,
            timeout=timeout,
        )
    except (OSError, subprocess.TimeoutExpired) as error:
        raise PackageError("GitHub 命令未能明确完成；本次不重发") from error
    if completed.returncode:
        detail = (completed.stderr or completed.stdout).strip().replace("\n", " ")
        raise PackageError(f"GitHub 命令失败；本次不重发：{detail[:300]}")


def github_workflow_runs() -> list[dict[str, object]]:
    payload = gh_json(
        f"repos/{GITHUB_REPOSITORY}/actions/workflows/{Path(WINDOWS_WORKFLOW).name}/runs?per_page={GITHUB_RUN_LIMIT}"
    )
    if not isinstance(payload, dict) or not isinstance(payload.get("workflow_runs"), list):
        raise PackageError("GitHub workflow runs 响应缺少 workflow_runs")
    return [item for item in payload["workflow_runs"] if isinstance(item, dict)]


def run_source_revision(run: dict[str, object]) -> str | None:
    for field in ("display_title", "run_name"):
        title = str(run.get(field) or "").strip().lower()
        match = re.search(r"([0-9a-f]{40})$", title)
        if match:
            return match.group(1)
    inputs = run.get("inputs")
    if isinstance(inputs, dict):
        value = str(inputs.get("source_sha") or "").strip().lower()
        if SHA40_RE.fullmatch(value):
            return value
    return None


def github_run_artifact(run_id: int, source_revision: str) -> dict[str, object] | None:
    payload = gh_json(
        f"repos/{GITHUB_REPOSITORY}/actions/runs/{run_id}/artifacts?per_page=100"
    )
    if not isinstance(payload, dict) or not isinstance(payload.get("artifacts"), list):
        raise PackageError("GitHub workflow artifact 响应缺少 artifacts")
    expected_name = f"windows-code-bundle-{source_revision}"
    matches = [
        item
        for item in payload["artifacts"]
        if isinstance(item, dict)
        and item.get("name") == expected_name
        and item.get("expired") is not True
    ]
    if len(matches) > 1:
        raise PackageError(f"同一 Run 存在多个可用 artifact：{expected_name}")
    return matches[0] if matches else None


def active_run(run: dict[str, object]) -> bool:
    return str(run.get("status") or "").lower() in {
        "queued",
        "in_progress",
        "requested",
        "waiting",
        "pending",
    }


def wait_for_github_run(run_id: int) -> dict[str, object]:
    deadline = time.monotonic() + GITHUB_RUN_WAIT_SECONDS
    while True:
        payload = gh_json(f"repos/{GITHUB_REPOSITORY}/actions/runs/{run_id}")
        if not isinstance(payload, dict):
            raise PackageError("GitHub workflow run 响应无法识别；本次不重发")
        status = str(payload.get("status") or "").lower()
        if status == "completed":
            if payload.get("conclusion") != "success":
                raise PackageError(
                    f"GitHub Windows backend Run {run_id} 未成功：{payload.get('conclusion')}"
                )
            return payload
        if not active_run(payload):
            raise PackageError(f"GitHub workflow run 状态无法识别：{status}；本次不重发")
        if time.monotonic() >= deadline:
            raise PackageError(f"GitHub workflow run {run_id} 等待超时；本次不重发")
        time.sleep(GITHUB_POLL_INTERVAL_SECONDS)


def download_github_artifact(run_id: int, artifact_name: str, destination: Path) -> None:
    destination.mkdir(parents=True, exist_ok=True)
    gh_command(
        [
            "gh",
            "run",
            "download",
            str(run_id),
            "--repo",
            GITHUB_REPOSITORY,
            "--name",
            artifact_name,
            "--dir",
            str(destination),
        ],
        timeout=180,
    )


def dispatch_github_workflow(source_revision: str) -> None:
    gh_command(
        [
            "gh",
            "workflow",
            "run",
            WINDOWS_WORKFLOW,
            "--repo",
            GITHUB_REPOSITORY,
            "--ref",
            "main",
            "--field",
            f"source_sha={source_revision}",
        ],
        timeout=60,
    )


def locate_backend_root(root: Path) -> Path | None:
    """Find a backend directory in either the direct or legacy artifact layout."""
    candidates: list[Path] = []
    for executable in root.rglob(BACKEND_NAME):
        if not executable.is_file():
            continue
        backend_root = executable.parent
        if (backend_root / "_internal").is_dir() and (backend_root / "build-info.json").is_file():
            candidates.append(backend_root)
    if not candidates:
        return None
    candidates.sort(key=lambda path: (len(path.parts), path.as_posix()))
    return candidates[0]


def safe_extract_backend_zip(archive_path: Path, destination: Path) -> None:
    """Extract a downloaded GitHub artifact without accepting unsafe ZIP paths."""
    destination.mkdir(parents=True, exist_ok=True)
    seen: set[str] = set()
    file_count = 0
    total_bytes = 0
    try:
        archive = zipfile.ZipFile(archive_path)
    except (OSError, zipfile.BadZipFile) as error:
        raise PackageError(f"远端 backend ZIP 无法读取：{archive_path}") from error
    with archive:
        for member in archive.infolist():
            raw_name = member.filename
            if "\\" in raw_name or "\x00" in raw_name:
                raise PackageError(f"远端 backend ZIP 路径非法：{raw_name!r}")
            relative = PurePosixPath(raw_name)
            if relative.is_absolute() or any(part in {"", ".", ".."} for part in relative.parts):
                raise PackageError(f"远端 backend ZIP 路径越界：{raw_name!r}")
            if relative.parts and re.fullmatch(r"[A-Za-z]:", relative.parts[0]):
                raise PackageError(f"远端 backend ZIP 路径非法：{raw_name!r}")
            key = relative.as_posix().casefold()
            if not key:
                continue
            if key in seen:
                raise PackageError(f"远端 backend ZIP 存在重复路径：{raw_name!r}")
            seen.add(key)
            target = destination.joinpath(*relative.parts)
            if member.is_dir():
                target.mkdir(parents=True, exist_ok=True)
                continue
            # ZIP symlinks are represented by a Unix mode in external_attr.
            mode = (member.external_attr >> 16) & 0o170000
            if mode == 0o120000:
                raise PackageError(f"远端 backend ZIP 不得包含符号链接：{raw_name!r}")
            file_count += 1
            total_bytes += member.file_size
            if file_count > MAX_BACKEND_ARCHIVE_FILES or total_bytes > MAX_BACKEND_ARCHIVE_BYTES:
                raise PackageError("远端 backend ZIP 超过本地解包限制")
            target.parent.mkdir(parents=True, exist_ok=True)
            try:
                with archive.open(member, "r") as source, target.open("wb") as output:
                    shutil.copyfileobj(source, output)
            except (OSError, RuntimeError, ValueError, zipfile.BadZipFile) as error:
                raise PackageError(f"远端 backend ZIP 文件无法解包：{raw_name!r}") from error


def materialize_backend_cache(download_root: Path, source_revision: str) -> Path:
    """Normalize a direct or legacy downloaded artifact into the long-lived cache."""
    backend_root = locate_backend_root(download_root)
    temporary_extract = tempfile.TemporaryDirectory(prefix="sapd-backend-artifact-")
    try:
        extract_root = Path(temporary_extract.name)
        pending = sorted(download_root.rglob("*.zip"), key=lambda path: path.as_posix())
        seen_archives: set[Path] = set()
        index = 0
        while backend_root is None and index < len(pending):
            archive_path = pending[index].resolve()
            index += 1
            if archive_path in seen_archives:
                continue
            seen_archives.add(archive_path)
            extracted = extract_root / f"archive-{index}"
            safe_extract_backend_zip(archive_path, extracted)
            backend_root = locate_backend_root(extracted)
            pending.extend(
                sorted(extracted.rglob("*.zip"), key=lambda path: path.as_posix())
            )
        if backend_root is None:
            raise PackageError("远端 artifact 未找到 Windows backend 目录")
        backend_cache_info(backend_root, source_revision)
        BACKEND_CACHE_ROOT.mkdir(parents=True, exist_ok=True)
        target = BACKEND_CACHE_ROOT / source_revision
        if target.exists():
            backend_cache_info(target, source_revision)
            return target
        staging = BACKEND_CACHE_ROOT / f".{source_revision}.download-{os.getpid()}"
        if staging.exists():
            shutil.rmtree(staging)
        try:
            shutil.copytree(backend_root, staging)
            backend_cache_info(staging, source_revision)
            staging.rename(target)
        except Exception:
            if staging.exists():
                shutil.rmtree(staging)
            raise
        return target
    finally:
        temporary_extract.cleanup()


def download_run_to_cache(run: dict[str, object], source_revision: str) -> Path:
    run_id_value = run.get("id")
    try:
        run_id = int(run_id_value)
    except (TypeError, ValueError) as error:
        raise PackageError("GitHub workflow run 缺少有效 ID；本次不重发") from error
    artifact = github_run_artifact(run_id, source_revision)
    if artifact is None:
        raise PackageError(
            f"Run {run_id} 缺少匹配 artifact windows-code-bundle-{source_revision}；本次不重发"
        )
    artifact_name = str(artifact.get("name") or "")
    if artifact_name != f"windows-code-bundle-{source_revision}":
        raise PackageError("GitHub artifact 名称无法确认 sourceRevision；本次不重发")
    with tempfile.TemporaryDirectory(prefix="sapd-backend-download-") as downloaded:
        download_root = Path(downloaded)
        download_github_artifact(run_id, artifact_name, download_root)
        return materialize_backend_cache(download_root, source_revision)


def _run_sort_key(run: dict[str, object]) -> tuple[str, int]:
    created = str(run.get("created_at") or run.get("updated_at") or "")
    try:
        run_id = int(run.get("id") or 0)
    except (TypeError, ValueError):
        run_id = 0
    return created, run_id


def _new_dispatched_run(
    runs: list[dict[str, object]], before_ids: set[str], source_revision: str
) -> dict[str, object] | None:
    candidates = [
        run
        for run in runs
        if str(run.get("id") or "") not in before_ids
        and run_source_revision(run) == source_revision
    ]
    if len(candidates) > 1:
        raise PackageError("dispatch 后出现多个同 source workflow run；本次不重发")
    return candidates[0] if candidates else None


def github_source_revision_exists(source_revision: str) -> None:
    try:
        completed = subprocess.run(
            ["gh", "api", f"repos/{GITHUB_REPOSITORY}/commits/{source_revision}"],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            check=False,
            timeout=60,
        )
    except (OSError, subprocess.TimeoutExpired) as error:
        raise PackageError("GitHub source revision 查询失败；本次不发起 workflow") from error
    if completed.returncode:
        detail = (completed.stderr or completed.stdout).strip().replace("\n", " ")
        if "404" in detail or "not found" in detail.lower():
            raise PackageError(
                f"sourceRevision 尚未推到 GitHub：{source_revision}；本次不发起 workflow"
            )
        raise PackageError("GitHub source revision 查询失败；本次不发起 workflow")
    try:
        payload = json.loads(completed.stdout)
    except json.JSONDecodeError as error:
        raise PackageError("GitHub source revision 响应无法解析；本次不发起 workflow") from error
    if not isinstance(payload, dict) or str(payload.get("sha") or "").lower() != source_revision:
        raise PackageError("GitHub source revision 无法确认；本次不发起 workflow")


def resolve_backend_from_github(source_revision: str) -> Path:
    """Reuse one exact-source run or dispatch one manual build, then stop on failure."""
    runs = github_workflow_runs()
    exact_runs = [run for run in runs if run_source_revision(run) == source_revision]
    successful: list[dict[str, object]] = []
    active: list[dict[str, object]] = []
    for run in exact_runs:
        status = str(run.get("status") or "").lower()
        if status == "completed" and run.get("conclusion") == "success":
            if github_run_artifact(int(run["id"]), source_revision) is not None:
                successful.append(run)
        elif active_run(run):
            active.append(run)
    if successful:
        return download_run_to_cache(max(successful, key=_run_sort_key), source_revision)
    if active:
        # A concurrent exact-source run is the single source of truth for this invocation.
        return download_run_to_cache(
            wait_for_github_run(int(max(active, key=_run_sort_key)["id"])), source_revision
        )

    github_source_revision_exists(source_revision)
    before_ids = {str(run.get("id") or "") for run in runs}
    dispatch_github_workflow(source_revision)
    discovery_deadline = time.monotonic() + 60
    dispatched: dict[str, object] | None = None
    while dispatched is None:
        after = github_workflow_runs()
        dispatched = _new_dispatched_run(after, before_ids, source_revision)
        if dispatched is not None:
            break
        if time.monotonic() >= discovery_deadline:
            raise PackageError("dispatch 后无法发现唯一 workflow run；本次不重发")
        time.sleep(GITHUB_POLL_INTERVAL_SECONDS)
    completed = wait_for_github_run(int(dispatched["id"]))
    return download_run_to_cache(completed, source_revision)


def resolve_backend(revision: str) -> Path:
    dirty = backend_dirty_paths()
    if dirty:
        raise PackageError("backend 输入存在未提交改动，不能复用或生成 Windows backend：" + ", ".join(dirty))
    for cache_revision, backend_root in cached_backend_candidates(revision):
        if backend_inputs_match(cache_revision, revision):
            return backend_root
    return resolve_backend_from_github(revision)


def validate_databases() -> None:
    for path in (BASE_DB, CONTENT_ASSET_DB):
        if not path.is_file():
            raise PackageError(f"正式本地批准数据库不存在：{path}")
        with sqlite3.connect(f"file:{path.resolve()}?mode=ro", uri=True) as connection:
            if connection.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                raise PackageError(f"数据库 integrity_check 失败：{path}")


def prepare_runtime(version: str, revision: str, backend_root: Path, work_root: Path) -> Path:
    runtime = work_root / "runtime-template"
    command = [
        sys.executable,
        str(REPO_ROOT / "scripts" / "prepare_windows_electron_runtime.py"),
        "--backend-artifact",
        str(backend_root),
        "--frontend-dist",
        str(FRONTEND_ROOT),
        "--generated-frontend-data",
        str(GENERATED_DATA_ROOT),
        "--base-db",
        str(BASE_DB),
        "--content-asset-db",
        str(CONTENT_ASSET_DB),
        "--output-dir",
        str(runtime),
        "--app-version",
        version,
    ]
    run(command, cwd=REPO_ROOT)
    return runtime


def stage_runtime_for_builder(runtime: Path) -> None:
    target = ELECTRON_ROOT / ".build" / "runtime-template"
    if target.exists():
        shutil.rmtree(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(runtime, target)


def locked_electron_version() -> str:
    lockfile = ELECTRON_ROOT / "package-lock.json"
    try:
        lock = json.loads(lockfile.read_text(encoding="utf-8"))
        version = str(lock["packages"]["node_modules/electron"]["version"])
    except (KeyError, OSError, UnicodeError, TypeError, json.JSONDecodeError) as error:
        raise PackageError(f"无法从 package-lock.json 读取 Electron 版本：{lockfile}") from error
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise PackageError(f"package-lock.json 中 Electron 版本无效：{version}")
    return version


def find_cached_electron_dist(version: str) -> Path | None:
    cache_roots = (
        Path.home() / "Library" / "Caches" / "electron",
        Path.home() / ".cache" / "electron",
    )
    filename = f"electron-v{version}-win32-x64.zip"
    candidates: list[Path] = []
    for cache_root in cache_roots:
        if not cache_root.is_dir():
            continue
        candidates.extend(
            path for path in cache_root.rglob(filename) if path.is_file() and path.stat().st_size > 0
        )
    return sorted(set(candidates), key=lambda path: path.as_posix())[0] if candidates else None


def build_windows_dir(work_root: Path) -> Path:
    builder = ELECTRON_ROOT / "node_modules" / ".bin" / "electron-builder"
    if not builder.is_file():
        raise PackageError(f"electron-builder 不存在：{builder}")
    builder_output = work_root / "electron-dist"
    builder_output.mkdir(parents=True, exist_ok=True)
    package = json.loads(PACKAGE_JSON.read_text(encoding="utf-8"))
    config = dict(package.get("build") or {})
    config.setdefault("directories", {})["output"] = str(builder_output)
    electron_dist = find_cached_electron_dist(locked_electron_version())
    if electron_dist is not None:
        config["electronDist"] = str(electron_dist)
    config_path = work_root / "electron-builder.local.json"
    config_path.write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    run(
        [str(builder), "--win", "--x64", "--dir", "--config", str(config_path)],
        cwd=ELECTRON_ROOT,
    )
    unpacked = builder_output / "win-unpacked"
    if not unpacked.is_dir():
        raise PackageError(f"electron-builder 未生成 win-unpacked：{unpacked}")
    return unpacked


def write_usage(unpacked: Path, version: str, stamp: str, timezone_name: str) -> None:
    (unpacked / "使用说明.txt").write_text(
        f"""SAPD Wiki Windows 无授权免安装包 {version}

打包时间：{stamp}（{timezone_name}）

1. 先完全退出正在运行的 SAPD Wiki，确认程序已关闭。
2. 将本 ZIP 内的全部文件解压并全量覆盖纯程序目录：D:\\SAPDWiki-App。
3. 双击目录内的「SAPD Wiki.exe」启动。
4. 升级会继续使用已有的设置、用户数据路径和用户库。

请保留用户已选的数据路径；现有 D:\\SAPD WIKI\\SAPDWiki\\Runtime 不得卸载、删除或格式化。
本包为无授权版，启动后顶部显示“无限制版”，不进入授权试用流程。
""",
        encoding="utf-8",
    )


def zip_flat(unpacked: Path, output: Path) -> None:
    output.parent.mkdir(parents=True, exist_ok=True)
    if output.exists():
        raise PackageError(f"目标 ZIP 已存在，不覆盖既有产物：{output}")
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for path in sorted(unpacked.rglob("*"), key=lambda item: item.relative_to(unpacked).as_posix()):
            if path.is_file():
                archive.write(path, path.relative_to(unpacked).as_posix())


def generated_data_files(root: Path) -> set[str]:
    if not root.is_dir():
        raise PackageError(f"正式 generated data 目录不存在：{root}")
    return {
        path.relative_to(root).as_posix()
        for path in root.rglob("*")
        if path.is_file() and path.name != ".gitkeep"
    }


def validate_runtime_tree(root: Path) -> dict[str, int | str]:
    missing = [relative for relative in REQUIRED_RUNTIME_FILES if not (root / relative).exists()]
    if missing:
        raise PackageError("Windows unpacked 目录缺少必要文件：" + ", ".join(missing))
    runtime = root / "resources" / "runtime-template"
    internal_root = runtime / "_internal"
    if not internal_root.is_dir() or not any(path.is_file() for path in internal_root.rglob("*")):
        raise PackageError("Windows runtime backend 缺少 _internal 文件")
    data_root = runtime / "app" / "frontend-dist" / "public" / "data"
    expected_data = generated_data_files(GENERATED_DATA_ROOT) - SOURCE_DATA_ARTIFACTS
    actual_data = generated_data_files(data_root)
    source_files = actual_data & SOURCE_DATA_ARTIFACTS
    if source_files:
        raise PackageError("原始 ArchiMate PDF 不得进入 Windows data")
    actual_data -= SOURCE_DATA_ARTIFACTS
    missing_data = sorted(expected_data - actual_data)
    unexpected_data = sorted(actual_data - expected_data)
    if missing_data or unexpected_data:
        detail = []
        if missing_data:
            detail.append("缺少=" + ", ".join(missing_data))
        if unexpected_data:
            detail.append("多出=" + ", ".join(unexpected_data))
        raise PackageError("打包 data 文件集合与正式 generated data 不一致：" + "; ".join(detail))
    for relative in REQUIRED_DATA_FILES:
        try:
            json.loads((data_root / relative).read_text(encoding="utf-8"))
        except (OSError, UnicodeError, json.JSONDecodeError) as error:
            raise PackageError(f"必需 generated JSON 无法读取：{relative}") from error
    config = json.loads((runtime / "config" / "app-config.json").read_text(encoding="utf-8"))
    if config.get("license") != {
        "state": "open",
        "display_text": "无限制版",
        "activated": False,
        "can_skip": False,
        "trial_days": 30,
        "license_mode": "no-license",
        "enabled": False,
    }:
        raise PackageError("Runtime license config 不是 no-license 合同")
    for database in (
        runtime / "data" / "base" / "sapd_wiki_base.sqlite3",
        runtime / "data" / "base" / "sapd_content_assets.sqlite3",
        runtime / "data" / "user" / "sapd_wiki_user.sqlite3",
    ):
        with sqlite3.connect(f"file:{database.resolve()}?mode=ro", uri=True) as connection:
            if connection.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                raise PackageError(f"打包数据库 integrity_check 失败：{database}")
    user_db = runtime / "data" / "user" / "sapd_wiki_user.sqlite3"
    with sqlite3.connect(f"file:{user_db.resolve()}?mode=ro", uri=True) as connection:
        tables = [
            row[0]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'user_%'"
            )
            if row[0] not in {"user_meta", "user_change_logs", "user_schema_migrations"}
        ]
        non_empty = [
            table for table in tables
            if connection.execute(f'SELECT COUNT(*) FROM "{table}"').fetchone()[0]
        ]
    if non_empty:
        raise PackageError("空 user 模板存在业务数据：" + ", ".join(non_empty))
    return {"dataFiles": len(actual_data), "userBusinessTables": len(tables)}


def validate_zip(output: Path, work_root: Path) -> dict[str, int | str]:
    with zipfile.ZipFile(output) as archive:
        if archive.testzip() is not None:
            raise PackageError(f"ZIP CRC 校验失败：{output}")
        names = set(archive.namelist())
        missing = [relative for relative in REQUIRED_RUNTIME_FILES if relative not in names]
        if missing:
            raise PackageError("ZIP 缺少必要文件：" + ", ".join(missing))
        internal_prefix = "resources/runtime-template/_internal/"
        if not any(
            name.startswith(internal_prefix) and not name.endswith("/") for name in names
        ):
            raise PackageError("ZIP 缺少 runtime _internal 文件")
        with tempfile.TemporaryDirectory(prefix="sapd-win-zip-check-") as extracted:
            archive.extractall(extracted)
            result = validate_runtime_tree(Path(extracted))
    result["zipBytes"] = output.stat().st_size
    return result


def package() -> Path:
    version = app_version()
    revision = source_revision()
    validate_databases()
    backend = resolve_backend(revision)
    local_now = datetime.now().astimezone()
    stamp = local_now.strftime("%Y%m%d-%H%M%S")
    timezone_name = local_now.tzname() or local_now.isoformat(timespec="seconds")
    work_root = BUILD_ROOT / revision / stamp
    work_root.mkdir(parents=True, exist_ok=False)
    runtime = prepare_runtime(version, revision, backend, work_root)
    stage_runtime_for_builder(runtime)
    unpacked = build_windows_dir(work_root)
    write_usage(unpacked, version, stamp, timezone_name)
    validate_runtime_tree(unpacked)
    output = RELEASE_ROOT / version / f"SAPD-Wiki-{version}-no-license-win-x64-{stamp}.zip"
    partial = output.with_name(output.name + ".partial")
    if output.exists():
        raise PackageError(f"目标 ZIP 已存在，不覆盖既有产物：{output}")
    partial.unlink(missing_ok=True)
    try:
        zip_flat(unpacked, partial)
        result = validate_zip(partial, work_root)
        partial.replace(output)
    except BaseException:
        partial.unlink(missing_ok=True)
        raise
    print(f"package={output}")
    print(f"version={version}")
    print(f"sourceRevision={revision}")
    print(f"backend={backend}")
    print(f"timestamp={stamp} ({timezone_name})")
    print(json.dumps(result, ensure_ascii=False, sort_keys=True))
    return output


def main() -> int:
    try:
        with package_lock():
            package()
    except (PackageError, OSError, ValueError, json.JSONDecodeError) as error:
        print(f"Windows 本地打包失败：{error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
