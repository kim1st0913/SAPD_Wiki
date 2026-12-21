#!/usr/bin/env python3
"""Run both normal SAPD Wiki HTTP entrypoints against isolated note fixtures."""

from __future__ import annotations

import argparse
from contextlib import closing, contextmanager
import hashlib
import http.client
import json
import os
from pathlib import Path
import shutil
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time


ROOT = Path(__file__).resolve().parents[1]
HOST = "127.0.0.1"
NOTES = "/api/v1/user/notes"
SCHEMA = "user_schema_0.3"
LEGACY = "legacy-fixture-note"
BASE_NAME = "sapd_wiki_base.sqlite3"
USER_NAME = "sapd_wiki_user.sqlite3"
OLD_BODY = "隔离样本旧批注 SDO-23"
ROUTE = "/standards/crf-core-2026"
TARGET = "standard_control:crf-core-2026:core:SDO-23"
CONTEXT = {
    "v": 1,
    "framework_id": "crf-core-2026",
    "table_id": "core",
    "row_id": "SDO-23",
    "knowledge_version": "base-fixture-v1",
    "source_hash": "d" * 64,
}


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def file_hash(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def snapshot(path):
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as conn:
        conn.row_factory = sqlite3.Row
        notes = [dict(row) for row in conn.execute("SELECT * FROM user_notes ORDER BY id")]
        logs = [dict(row) for row in conn.execute("SELECT * FROM user_change_logs ORDER BY id")]
        columns = [row[1] for row in conn.execute("PRAGMA table_info(user_notes)")]
        schema = conn.execute("SELECT value FROM user_meta WHERE key = 'schema_version'").fetchone()[0]
        integrity = [row[0] for row in conn.execute("PRAGMA integrity_check")]
        return dict(notes=notes, logs=logs, columns=columns, schema=schema, integrity=integrity)


def free_port():
    while True:
        with socket.socket() as probe:
            probe.bind((HOST, 0))
            port = probe.getsockname()[1]
        if port not in {5173, 18543, 28775}:
            return port


def request(port, path, method="GET", payload=None, auth=None):
    headers = {}
    if method != "GET":
        headers = {
            auth["header"]: auth["session_token"],
            "Content-Type": "application/json",
            "Origin": f"http://{HOST}:{port}",
        }
    body = json.dumps(payload, ensure_ascii=False).encode() if payload is not None else None
    with closing(http.client.HTTPConnection(HOST, port, timeout=2)) as connection:
        connection.request(method, path, body=body, headers=headers)
        response = connection.getresponse()
        parsed = json.loads(response.read())
        return response.status, parsed.get("data", parsed)


class NotesAPI:
    def __init__(self, port, auth):
        self.port = port
        self.auth = auth

    def list(self):
        status, result = request(self.port, NOTES)
        require(status == 200 and result.get("ok") is True, f"列批注失败（HTTP {status}）")
        return {note["id"]: note for note in result["notes"]}

    def create(self, body, context=None):
        payload = dict(
            target_ref=TARGET,
            page_route=ROUTE,
            page_title="合成 CRF 样例",
            anchor_type="row",
            object_type="standard_control",
            object_title="SDO-23",
            status="todo",
            body=body,
        )
        if context is not None:
            payload["context_json"] = context
        return request(self.port, NOTES, "POST", payload, self.auth)

    def update(self, note_id, **fields):
        status, result = request(self.port, f"{NOTES}/{note_id}", "PATCH", fields, self.auth)
        require(status == 200 and result.get("ok") is True, f"更新批注失败（HTTP {status}）")
        return result["note"]

    def delete(self, note_id):
        status, result = request(self.port, f"{NOTES}/{note_id}", "DELETE", {}, self.auth)
        require(status == 200 and result.get("ok") is True, f"删除批注失败（HTTP {status}）")
        return result["deleted"]


def fixture_bundle(root, port):
    from sapd_wiki.projection_contract import UI_PROJECTION_SUITE_VERSION, knowledge_version_for_artifact_sha256

    frontend = root / "app" / "frontend-dist"
    for name in (frontend, root / "config", root / "logs", root / "diagnostics", root / "data/base", root / "data/user"):
        name.mkdir(parents=True)
    (frontend / "index.html").write_text("<!doctype html><title>Isolated note test</title>", encoding="utf-8")
    (root / "SAPD-Wiki-Backend").touch()
    base_db = root / "data" / "base" / BASE_NAME
    parent_hash = "b" * 64
    with closing(sqlite3.connect(base_db)) as conn, conn:
        conn.execute("CREATE TABLE content_schema_meta(key TEXT PRIMARY KEY, value TEXT)")
        conn.execute("INSERT INTO content_schema_meta VALUES (?, ?)", ("base_database_sha256", parent_hash))
    base_sha = file_hash(base_db)
    write_json(base_db.parent / "base-manifest.json", {
        "app_version": "0.4.3",
        "bundle_type": "zip-alpha",
        "platform": "mac-arm64",
        "build_time": "2026-12-13T00:00:00Z",
        "knowledge_version": knowledge_version_for_artifact_sha256(base_sha),
        "parent_source_db_sha256": parent_hash,
        "projection_contract_version": UI_PROJECTION_SUITE_VERSION,
        "base_database": {"file": BASE_NAME, "sha256": base_sha},
        "user_database": {"file": USER_NAME, "schema_version": SCHEMA},
        "frontend": {"dir": "app/frontend-dist"},
        "backend": {"entry": "SAPD-Wiki-Backend"},
    })
    write_json(root / "config" / "app-config.json", {
        "host": HOST, "preferred_port": port, "fallback_ports": [],
        "open_browser_on_start": False, "mcp_platform_integration": False,
        "frontend_dist": "app/frontend-dist", "base_database": f"data/base/{BASE_NAME}",
        "user_database": f"data/user/{USER_NAME}", "import_dir": "data/import",
        "download_dir": "data/exports",
    })
    return root / "data" / "user" / USER_NAME


def dev_command(root, user_db, port):
    return [
        "-m", "sapd_wiki.cli", "serve", "--host", HOST, "--port", str(port),
        "--runtime-label", "dev-note-context-e2e",
        "--static-dir", str(root / "app/frontend-dist"),
        "--data-root", str(root / "app/frontend-dist"),
        "--base-db", str(root / "data" / "base" / BASE_NAME),
        "--user-db", str(user_db),
        "--app-data-root", str(root),
        "--import-dir", str(root / "data/import"),
        "--export-dir", str(root / "data/exports"),
        "--mcp-port", str(free_port()),
        "--mcp-runtime-root", str(root / "data" / "mcp-isolated"),
        "--mcp-python", sys.executable,
    ]


@contextmanager
def run_api(repo, root, user_db, port, label):
    if label == "bundle":
        command = ["scripts/run_local_server.py", "--bundle-root", str(root), "--no-browser"]
        expected_path = user_db.relative_to(root).as_posix()
    else:
        command = dev_command(root, user_db, port)
        expected_path = str(user_db)
    logfile = root / "logs" / f"e2e-{label}.txt"
    env = {**os.environ, "PYTHONPATH": str(repo / "src"), "PYTHONDONTWRITEBYTECODE": "1"}
    with logfile.open("w", encoding="utf-8") as log:
        process = subprocess.Popen(
            [sys.executable, "-B", "-u", *command],
            cwd=repo, env=env, stdin=subprocess.DEVNULL, stdout=log, stderr=log,
        )
        try:
            deadline = time.monotonic() + 12
            while time.monotonic() < deadline:
                if process.poll() is not None:
                    raise RuntimeError(f"{label} 入口提前退出，查看 {logfile}")
                try:
                    status, health = request(port, "/api/v1/health")
                except OSError:
                    time.sleep(0.05)
                    continue
                if status == 200:
                    break
                time.sleep(0.05)
            else:
                raise RuntimeError(f"{label} 健康接口超时，查看 {logfile}")
            db = health["runtime"]["user_database"]
            require(health["runtime"]["label"] == label, "健康接口运行配置不符")
            require(db["path"] == expected_path and db["persistent"] is True, "健康接口用户库未指向本轮合成副本")
            require(db["schema_version"] == SCHEMA and db["ready"], "健康接口用户库架构未就绪")
            auth = health["auth"]
            require(auth.get("writes_require_token") and auth.get("session_token"), "缺少本轮运行会话令牌")
            yield NotesAPI(port, auth)
        finally:
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=6)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=3)


def seed_legacy(path):
    from create_user_db import initialize_user_db

    initialize_user_db(path, SCHEMA)
    with closing(sqlite3.connect(path)) as conn, conn:
        conn.execute(
            "INSERT INTO user_notes(id,target_ref,body,status,page_route,page_title,anchor_type,object_type,object_title,tags_json) "
            "VALUES(?,?,?,'todo',?,'合成 CRF 样例','row','standard_control','SDO-23','[]')",
            (LEGACY, TARGET, OLD_BODY, ROUTE),
        )


def mirrored(web, app):
    expected = web.list()
    require(app.list() == expected, "Web 与打包运行入口读取到的批注不一致")
    return expected


def successful_create(api, body, context=None):
    status, result = api.create(body, context)
    require(status == 200 and result.get("ok") is True and result["note"].get("id"), f"创建样例失败（HTTP {status}）")
    require(result["note"]["target_ref"] == TARGET and result["note"]["page_route"] == ROUTE, "创建返回的批注目标漂移")
    return result["note"]


def invalid_rolls_back(api, db, tag):
    before = snapshot(db)
    failures = []
    for coordinate in [
        {"v": 2, "row_id": "SDO-23"},
        {"v": 1, "row_id": "SDO-23", "private_path": "/tmp/synthetic"},
        {"v": 1, "page_number": True},
    ]:
        status, result = api.create("无效上下文，必须回滚", coordinate)
        require(status == 400 and result.get("ok") is not True, f"{tag} 无效上下文未返回 HTTP 400")
        require(snapshot(db) == before, f"{tag} 失败后用户批注或审计记录发生变更")
        failures.append(status)
    return failures


def legacy_runtime(repo, directory, backup):
    app_port, web_port = free_port(), free_port()
    root = directory / "legacy-bundle"
    db = fixture_bundle(root, app_port)
    shutil.copyfile(backup, db)
    with run_api(repo, root, db, web_port, "dev-note-context-e2e") as web, run_api(repo, root, db, app_port, "bundle") as app:
        original = mirrored(web, app)[LEGACY]
        require(original["body"] == OLD_BODY and "context_json" not in original, "旧接口读取发生锚点或正文漂移")
        for caller in (web, app):
            row = successful_create(caller, "未迁移副本上的兼容创建", CONTEXT)
            require("context_json" not in row, "未迁移旧库不应自动增加上下文")
            require(mirrored(web, app)[row["id"]]["body"] == row["body"], "另一个入口不可见新建批注")
        clean = snapshot(db)
        require("context_json" not in clean["columns"] and clean["schema"] == SCHEMA, "启用 API 或兼容写入时自动迁移了旧库")
    return dict(schema=clean["schema"], context_columns=clean["columns"].count("context_json"), notes=len(clean["notes"]))


def migrated_runtime(repo, directory, backup):
    from sapd_wiki.note_context import rehearse_copy

    app_port, web_port = free_port(), free_port()
    root = directory / "migrated-bundle"
    db = fixture_bundle(root, app_port)
    rehearse_copy(backup, db)
    first = snapshot(db)
    old = snapshot(backup)
    require(first["columns"] == [*old["columns"], "context_json"], "首次迁移只应增加一个可选列")
    require(first["notes"] == [{**old["notes"][0], "context_json": None}] and first["logs"] == old["logs"], "首迁移旧数据或操作记录失真")
    require(first["schema"] == old["schema"] == SCHEMA and first["integrity"] == ["ok"], "首迁移 schema 或完整性异常")
    original_migrated_hash = file_hash(db)
    try:
        rehearse_copy(backup, db)
    except FileExistsError:
        pass
    else:
        raise AssertionError("重复目标路径应拒绝覆盖")
    require(file_hash(db) == original_migrated_hash, "拒绝重复迁移后候验文件变了")

    with run_api(repo, root, db, web_port, "dev-note-context-e2e") as web, run_api(repo, root, db, app_port, "bundle") as app:
        require(mirrored(web, app)[LEGACY]["body"] == OLD_BODY, "迁移后旧记录不可读")
        web_note = successful_create(web, "Web 创建腿", CONTEXT)
        app_note = successful_create(app, "打包服务创建腿", CONTEXT)
        require(web_note["id"] != app_note["id"], "两个入口返回重复批注 ID")
        for row in (web_note, app_note):
            require(row.get("context_json") == CONTEXT, "创建返回缺少或改变已知上下文")
            require(mirrored(web, app)[row["id"]].get("context_json") == CONTEXT, "两个入口互读时上下文丢失")
        changed_web_note = app.update(web_note["id"], body="打包服务修改 Web 批注", status="reviewing")
        changed_app_note = web.update(app_note["id"], body="Web 修改打包服务批注", status="waiting_confirm")
        changed_old = web.update(LEGACY, body="临时副本旧批注更新", status="reviewing")
        visible = mirrored(web, app)
        for row in (changed_web_note, changed_app_note):
            require(row.get("context_json") == CONTEXT and visible[row["id"]] == row, "交叉更新改变了上下文或未落库")
        require("context_json" not in changed_old and visible[LEGACY] == changed_old, "更新旧批注时补入了未知上下文")
        invalid = {
            "web": invalid_rolls_back(web, db, "Web"),
            "bundle": invalid_rolls_back(app, db, "打包运行"),
        }
        before_repeat = snapshot(db)
        before_repeat_sha = file_hash(db)
        repeated = directory / "migrated-again.sqlite3"
        rehearse_copy(db, repeated)
        require(snapshot(repeated) == before_repeat, "再次迁移副本后多出列或丢失上下文及旧记录")
        require(file_hash(db) == before_repeat_sha, "再次迁移读取污染了输入副本")
        require(app.delete(web_note["id"]) == 1 and web.delete(app_note["id"]) == 1, "两个入口交叉删除未返回实际删除数")
        require(mirrored(web, app) == {LEGACY: changed_old}, "交叉删除波及其他批注或未落库")
        require(app.delete(LEGACY) == 1, "迁移后的旧记录应可正常删除")
        require(web.delete(LEGACY) == 0 and mirrored(web, app) == {}, "已删除 ID 不应再次报告成功")
    return dict(schema=SCHEMA, context_columns=first["columns"].count("context_json"), repeated_notes=len(before_repeat["notes"]), invalid=invalid, deleted_verified=3)


def restored_runtime(repo, directory, backup, old_hash):
    port = free_port()
    root = directory / "restored-bundle"
    db = fixture_bundle(root, port)
    shutil.copyfile(backup, db)
    require(file_hash(db) == old_hash and snapshot(db) == snapshot(backup), "恢复文件与原始备份不一致")
    with run_api(repo, root, db, port, "bundle") as app:
        restored = app.list()
        require(set(restored) == {LEGACY} and restored[LEGACY]["body"] == OLD_BODY, "恢复后旧记录未通过正常入口读取")
        require("context_json" not in restored[LEGACY], "恢复旧库被启动过程自动迁移")
    return dict(hash_before_open=old_hash, restored_notes=len(restored), context_columns=snapshot(db)["columns"].count("context_json"))


def main():
    sys.dont_write_bytecode = True
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", default=ROOT, type=Path)
    repo = parser.parse_args().repo.resolve()
    require((repo / "src/sapd_wiki/note_context.py").is_file(), "应指定包含 note_context.py 的集成仓库")
    sys.path[:0] = [str(repo / "src"), str(repo / "scripts")]
    with tempfile.TemporaryDirectory(prefix="sapd-note-rehearsal-") as tmp:
        rehearse(repo, Path(tmp).resolve())


def rehearse(repo, directory):
    report = {}
    try:
        original = directory / "original-legacy.sqlite3"
        backup = directory / "read-only-backup.sqlite3"
        seed_legacy(original)
        original_sha = file_hash(original)
        shutil.copyfile(original, backup)
        backup.chmod(0o400)
        require(file_hash(backup) == original_sha, "只读备份与旧库哈希不一致")
        report["legacy"] = legacy_runtime(repo, directory, backup)
        report["migration_and_http"] = migrated_runtime(repo, directory, backup)
        report["recovery"] = restored_runtime(repo, directory, backup, original_sha)
        require(file_hash(original) == file_hash(backup) == original_sha, "原始夹具或只读备份已被变更")
        report["original_and_backup_unchanged"] = True
        for name in report:
            print(f"PASS {name}", flush=True)
    except Exception as error:
        report["failure"] = str(error)
        raise
    finally:
        print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
