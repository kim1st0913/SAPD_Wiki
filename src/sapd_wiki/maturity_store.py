"""Independent local maturity stores. No user database discovery or in-place conversion."""
from __future__ import annotations

import errno
import json
import os
import re
import sqlite3
import uuid
import zlib
from contextlib import closing, contextmanager
from pathlib import Path

from . import maturity_upgrade as upgrade, maturity_workspace as workspace
from .maturity_workspace import require

LOCK = "store.lock"
MAGIC = b"SAPD maturity store v2\n"
FORMAT = "sapd-maturity-local-2"
ARCHIVE = "sapd-maturity-backup-2"
ID = re.compile("[0-9a-f]{32}")
STORE_ERRORS = (OSError, ValueError, KeyError, TypeError, AttributeError, RuntimeError, sqlite3.Error, zlib.error)


def user_message(error):
    """Do not echo OS paths or untrusted low-level diagnostics into the UI."""
    if isinstance(error, BlockingIOError) or getattr(error, "sqlite_errorname", "") in {"SQLITE_BUSY", "SQLITE_LOCKED"}:
        return "成熟度工作区正在使用，请先停止相关服务再重试。"
    if isinstance(error, PermissionError) or getattr(error, "errno", None) == errno.EROFS or getattr(
            error, "sqlite_errorname", "") in {"SQLITE_READONLY", "SQLITE_CANTOPEN", "SQLITE_PERM"}:
        return "无法读写成熟度工作区，请检查当前用户对目录及文件的读写权限后重试。"
    if isinstance(error, FileNotFoundError):
        return "找不到所需的目录或文件，请核对来源、目标父目录和备份是否完整。"
    if isinstance(error, FileExistsError):
        return "目标位置已被占用，请另选独立的新目录。"
    if getattr(error, "errno", None) in {errno.ENOSPC, errno.EFBIG} or getattr(error, "sqlite_errorname", "") == "SQLITE_FULL":
        return "存储空间或文件大小受限，请检查磁盘空间和配额，再从已核验的备份恢复。"
    if type(error) is ValueError and re.search("[一-龥]", str(error)) and "/" not in str(error) and "\\" not in str(error):
        return str(error)
    return "成熟度存储核验失败，请保留原件，检查来源和备份完整性，必要时恢复到独立新目录。"


def _path(value):
    path = Path(value)
    require(path.is_absolute() and ".." not in path.parts and path.resolve() == path
            and not path.is_symlink() and not path.is_mount(), "请选择独立的本地绝对路径，不允许链接或路径跳转。")
    if os.name == "nt":
        require(not str(path).startswith("\\\\") and all(not getattr(p, "is_junction", lambda: False)()
                for p in (path, *path.parents)), "工作区必须在本地，不支持网络路径或目录联接。")
    return path


def _directory(path):
    require(path.is_dir() and not path.is_symlink(), "成熟度存储目录缺失或被替换，请核对工作区和备份是否完整。")
    if os.name == "posix":
        require(path.stat().st_uid == os.getuid() and not path.stat().st_mode & 0o022,
                "请检查目录权限，应由当前用户所有且不允许其他用户写入。")
    return path


def _separate(source, dest):
    require(source != dest and source not in dest.parents and dest not in source.parents,
            "来源与目标必须互相独立。")


def _new_root(root, *, exclusive=False):
    require(not workspace.protected_upgrade_path(root.parent)
            and not root.name.startswith(".maturity-v2-")
            and not any(os.path.lexists(p / workspace.DATABASE) or os.path.lexists(p / upgrade.DATABASE)
                        or any(p.glob(".maturity-v2-*")) for p in root.parents if p.parent != p),
            "不能在已有工作区或备份内部新建存储。")
    root.mkdir(mode=0o700, exist_ok=not exclusive)
    _directory(root)
    if not any(root.iterdir()):
        with (root / LOCK).open("xb") as stream:
            stream.write(MAGIC)
            stream.flush()
            os.fsync(stream.fileno())
        upgrade._sync(root)


@contextmanager
def _locked(root, *, offline):
    # A stable file lock spans the report command's intermediate SQLite commits.
    _path(root)
    try:
        root.stat()
    except FileNotFoundError:
        raise ValueError("找不到成熟度工作区，请核对所选目录。首次使用请在新目录执行 init。") from None
    _directory(root)
    path = root / LOCK
    try:
        marker = upgrade._read(path, 128)
    except FileNotFoundError:
        raise ValueError("未找到工作区标识，请选择已初始化的目录。首次使用请在空目录执行 init。") from None
    require(marker == MAGIC, "所选目录未经成熟度初始化，请核对工作区或选择已验证的备份。")
    with path.open("rb") as stream:
        require(os.path.samestat(path.lstat(), os.fstat(stream.fileno())), "目录锁被替换。")
        if os.name == "nt":
            import msvcrt
            msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK if offline else msvcrt.LK_LOCK, 1)
        else:
            import fcntl
            fcntl.flock(stream.fileno(), (fcntl.LOCK_EX if offline else fcntl.LOCK_SH) | fcntl.LOCK_NB)
        for child in root.iterdir():
            if child.name != LOCK:
                require(child.name in {"live", "source", "published", "rollback", "archive"}
                        or re.fullmatch(r"\.partial-[a-z0-9_]{8}", child.name), "拒绝混用已有目录。")
                _directory(child)
        yield


def _published(root, receipt):
    # Activation and publication are separate. If the latter exists, a missing
    # live directory is data loss, never a fresh install or an interrupted copy.
    marker = _directory(root / "published")
    require({p.name for p in marker.iterdir()} == {"receipt.json"}
            and _receipt(marker, FORMAT) == receipt, "工作区发布登记缺失或不符，请保留现场并从备份恢复到新目录。")


def _identity(receipt):
    return receipt["workspaceId"], receipt["sourceHash"]


def _receipt(folder, kind):
    _directory(folder)
    receipt = json.loads(upgrade._read(folder / "receipt.json", 8192))
    require(receipt["format"] == kind and ID.fullmatch(receipt["workspaceId"])
            and upgrade.HASH.fullmatch(receipt["sourceHash"]) and upgrade.HASH.fullmatch(receipt["originHash"]),
            "存储标识或版本无效。")
    return receipt


def _origin(folder):
    _directory(folder)
    if (folder / upgrade.BROWSER).is_file():
        require({p.name for p in folder.iterdir()} == {upgrade.BROWSER}, "浏览器备份中存在未识别的文件。")
        return {upgrade.BROWSER: upgrade._read(folder / upgrade.BROWSER)}
    return upgrade._files(folder, workspace.DATABASE)


def _input_hash(original, seed, identity):
    origin = upgrade._fingerprint(original)
    return workspace.digest([origin, upgrade._fingerprint(seed), identity]) if seed is not None else origin


def _read_source(folder, kind=FORMAT):
    receipt = _receipt(folder, kind)
    original = _origin(folder / "original")
    seed = None
    identity = receipt.get("seedIdentity")
    if identity is not None:
        require(isinstance(identity, list) and len(identity) == 2 and ID.fullmatch(identity[0])
                and upgrade.HASH.fullmatch(identity[1]), "备份来源身份无效。")
    if (folder / "snapshot").exists():
        seed = upgrade._files(_directory(folder / "snapshot"), upgrade.DATABASE)
    require({p.name for p in folder.iterdir()} == ({"original", "receipt.json"} | ({"snapshot"} if seed else set()))
            and receipt["originHash"] == upgrade._fingerprint(original)
            and receipt["sourceHash"] == _input_hash(original, seed, identity), "来源备份内容已改变。")
    if kind == FORMAT:
        expected_format = (ARCHIVE if identity else "verified-candidate") if seed else (
            "browser-2.1" if upgrade.BROWSER in original else "workspace-v1")
        require(receipt["inputFormat"] == expected_format or
                (expected_format == "workspace-v1" and receipt["inputFormat"] == "new"),
                "工作区登记的迁入类型不符。")
    require(not identity or seed, "缺少登记的备份快照。")
    if seed:
        with upgrade._offline(seed[upgrade.DATABASE], receipt["originHash"], tuple(identity) if identity else None) as db:
            upgrade._recheck(db, folder / "snapshot", seed, original)
    return receipt, original, seed


def _save_source(root, name, receipt, original, seed):
    stage = upgrade._stage(root, {"receipt.json": json.dumps(receipt, sort_keys=True).encode()})
    upgrade._publish(upgrade._stage(stage, original), stage / "original")
    if seed:
        upgrade._publish(upgrade._stage(stage, seed), stage / "snapshot")
    require(_read_source(stage, receipt["format"])[0] == receipt, "备份核验失败。")
    upgrade._publish(stage, root / name)


def _input(source):
    source = _path(source)
    if source.is_dir() and (source / "archive").is_dir():
        with _locked(source, offline=True):
            receipt, original, seed = _read_source(source / "archive", ARCHIVE)
            require(seed and receipt.get("seedIdentity"), "备份缺少正式存储快照。")
            return receipt, original, seed
    if source.is_dir() and any(source.glob(".maturity-v2-*")):
        # Promotion accepts only a verified, still-active rehearsal, including
        # its post-upgrade revisions. A bare candidate DB has no provenance.
        require(os.name == "posix", "演练候选只可在原 POSIX 环境晋级，请使用正式备份迁移到其他平台。")
        with upgrade._lock(source, exclusive=True):
            origin = upgrade._plan(source)
            _, original = upgrade._backup(source, origin)
            folder = upgrade.candidate_root(source)
            seed = upgrade._files(folder, upgrade.DATABASE)
            with upgrade._offline(seed[upgrade.DATABASE], origin) as db:
                counts = upgrade._recheck(db, folder, seed, original)
            return {"format": "verified-candidate", "originHash": origin,
                    "sourceHash": _input_hash(original, seed, None), **counts}, original, seed
    require(not workspace.protected_upgrade_path(source) and not any((p / LOCK).exists() for p in source.parents),
            "请提供独立旧版副本、完整演练目录或已核验备份。")
    info, original = upgrade._inspect_data(source)
    return {**info, "originHash": info["sourceHash"]}, original, None


def preflight(source):
    return {"state": "checked", **_input(source)[0]}


def _live(folder, receipt):
    _directory(folder)
    db_path = folder / upgrade.DATABASE
    try:
        upgrade._regular(db_path)
    except FileNotFoundError:
        raise ValueError("工作区数据库文件缺失，请保留现有目录并从独立备份恢复到新目录。") from None
    require(os.access(folder, os.W_OK) and os.access(db_path, os.R_OK | os.W_OK),
            "成熟度工作区不可写，请检查数据库文件和所在目录的读写权限。")
    for child in folder.iterdir():
        if child.name in {upgrade.DATABASE, upgrade.DATABASE + "-journal"}:
            try:
                upgrade._regular(child)
            except FileNotFoundError:
                if child == db_path:
                    raise
        else:
            require(upgrade.ARTIFACT.fullmatch(child.name) or re.fullmatch(r"tmp[a-z0-9_]{8}", child.name),
                    "工作区内有未识别的文件。")
            if child.exists():
                _directory(child)
    db = sqlite3.connect(db_path.as_uri() + "?mode=rw", uri=True, timeout=20)
    try:
        upgrade._check_db(db, receipt["originHash"], _identity(receipt))
        db.execute("PRAGMA synchronous=FULL")
        return db
    except BaseException:
        db.close()
        raise


def _check_live(folder, receipt, original, seed=None):
    with closing(_live(folder, receipt)) as db:
        db.execute("BEGIN IMMEDIATE")
        require(db.execute("PRAGMA integrity_check").fetchall() == [("ok",)]
                and not db.execute("PRAGMA foreign_key_check").fetchall(), "正式子库完整性检查失败。")
        files = upgrade._files(folder, upgrade.DATABASE, live=True, compare=original)
        counts = upgrade._recheck(db, folder, files, original)
        if seed:
            # A restored store can contain work added long after the initial
            # migration. Verify that history against the actual restore point.
            identity = receipt.get("seedIdentity")
            with upgrade._offline(seed[upgrade.DATABASE], receipt["originHash"], tuple(identity) if identity else None) as prior:
                upgrade._retained_history(db, prior)
        return counts


def _activate(root, receipt, original, seed):
    if seed:
        stage = upgrade._stage(root, seed)
    else:
        info = {"format": "browser-2.1" if upgrade.BROWSER in original else "workspace-v1",
                "sourceHash": receipt["originHash"]}
        if workspace.DATABASE in original:
            with upgrade._offline(original[workspace.DATABASE]) as db:
                upgrade._audit(db, root / "source" / "original", original)
        stage = upgrade._prepare_v2(root, info, original)
    with closing(sqlite3.connect(stage / upgrade.DATABASE)) as db:
        db.execute("BEGIN IMMEDIATE")
        if receipt.get("seedIdentity"):
            # A restore is a new workspace. A stale browser must not be able to
            # submit a write intended for the previous mounted generation.
            db.execute("DELETE FROM store_identity")
        else:
            db.execute(upgrade.STORE_SCHEMA)
        db.execute("INSERT INTO store_identity VALUES (?,?)", _identity(receipt))
        db.commit()
    counts = _check_live(stage, receipt, original, seed)
    upgrade._publish(stage, root / "live")
    return counts


def _ensure(target, expect, *, incoming=None, verify_only=False, exclusive=False):
    root = _path(target)
    if incoming:
        info, original, seed = incoming
        require(info["sourceHash"] == expect, "预检后原件已变化。")
        _new_root(root, exclusive=exclusive)
    with _locked(root, offline=True):
        require(not (root / "archive").exists() and not (root / "rollback").exists(),
                "不能挂载备份或已回退的存储，请选择已发布工作区或将备份恢复到新目录。")
        published = (root / "published").exists()
        if not (root / "source").exists():
            require(incoming and not published and not (root / "live").exists(), "来源备份尚未完成，请从原件重新开始。")
            receipt = {"format": FORMAT, "workspaceId": uuid.uuid4().hex, "sourceHash": expect,
                       "originHash": info["originHash"], "seedIdentity": info.get("seedIdentity"),
                       "inputFormat": info["format"]}
            _save_source(root, "source", receipt, original, seed)
        receipt, original, seed = _read_source(root / "source")
        require((expect is None or receipt["sourceHash"] == expect)
                and (not incoming or receipt["inputFormat"] == info["format"]), "目标已属于另一来源，拒绝覆盖。")
        repeated = (root / "live").exists()
        if published:
            _published(root, receipt)
            require(repeated, "已发布工作区的数据库目录缺失，请从独立备份恢复到新目录。")
        else:
            require(not verify_only, "未找到工作区发布标记。若迁入中断，请核对原指纹并执行 resume，否则请从备份恢复到新目录。")
        if repeated:
            counts = _check_live(root / "live", receipt, original, seed)
        else:
            counts = _activate(root, receipt, original, seed)
        if not published:
            stage = upgrade._stage(root, {"receipt.json": json.dumps(receipt, sort_keys=True).encode()})
            upgrade._publish(stage, root / "published")
        return {"state": "ready", "target": str(root), "schemaVersion": 2, "repeated": repeated,
                "workspaceId": receipt["workspaceId"], "sourceHash": receipt["sourceHash"], **counts}


def prepare_default(target):
    """Only the product's fixed new directory can be initialized on launch."""
    root = _path(target)
    if os.path.lexists(root):
        return verify(root)
    require(not workspace.protected_upgrade_path(root.parent), "不能在已有工作区或备份内部新建存储。")
    root.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    # A concurrent creator must not turn a previously absent directory into
    # an implicit resume or an upgrade source between the check and mkdir.
    return init(root, exclusive=True)


def init(target, *, exclusive=False):
    with closing(sqlite3.connect(":memory:")) as db:
        db.executescript(workspace.WORKSPACE_SCHEMA)
        original = {workspace.DATABASE: db.serialize()}
    expect = upgrade._fingerprint(original)
    return _ensure(target, expect, exclusive=exclusive, incoming=({"format": "new", "sourceHash": expect,
                                              "originHash": expect}, original, None))


def migrate(source, target, expect, *, restore=False):
    _separate(_path(source), _path(target))
    incoming = _input(source)
    require((incoming[0]["format"] == ARCHIVE) == restore, "原版迁入请用 upgrade，正式备份恢复请用 restore。")
    return _ensure(target, expect, incoming=incoming)


def resume(target, expect):
    return _ensure(target, expect)


def verify(target, expect=None):
    return _ensure(target, expect, verify_only=True)


def backup(target, output):
    root, dest = _path(target), _path(output)
    _separate(root, dest)
    with _locked(root, offline=True):
        receipt, original, seed = _read_source(root / "source")
        _published(root, receipt)
        if (root / "rollback").exists():
            require(_read_source(root / "rollback")[0] == receipt, "回退登记与原始来源不符。")
        counts = _check_live(root / "live", receipt, original, seed)
        seed = upgrade._files(root / "live", upgrade.DATABASE, live=True)
        identity = _identity(receipt)
        key = _input_hash(original, seed, identity)
        archive = {**receipt, "format": ARCHIVE, "sourceHash": key, "seedIdentity": list(identity)}
        _new_root(dest)
        with _locked(dest, offline=True):
            require(not any((dest / item).exists() for item in ("live", "source", "published", "rollback", "archive")),
                    "备份目标已使用，请另选独立新目录。")
            _save_source(dest, "archive", archive, original, seed)
        return {"state": "backed_up", "backup": str(dest), "sourceHash": key, **counts}


def rollback(target, expect):
    root = _path(target)
    with _locked(root, offline=True):
        receipt, original, seed = _read_source(root / "source")
        require(receipt["sourceHash"] == expect, "来源指纹与回退目标不匹配。")
        dest = root / "rollback"
        if not dest.exists():
            # Never overwrite the live store. The service checks this barrier
            # under the same lock before each new transaction.
            _save_source(root, "rollback", receipt, original, seed)
        require(_read_source(dest)[0] == receipt, "现有回退副本有变化。")
        return {"state": "rolled_back", "target": str(root), "sourceHash": expect,
                "original": str(dest / "original"), "snapshot": str(dest / "snapshot") if seed else None}


@contextmanager
def transaction(root, workspace_id):
    with _locked(root, offline=False):
        require(not (root / "rollback").exists() and not (root / "archive").exists(), "存储已回退，请重新选择工作区。")
        receipt = _receipt(root / "source", FORMAT)
        _published(root, receipt)
        require(workspace_id == receipt["workspaceId"], "工作区已切换，请重新打开成熟度页面。")
        with closing(_live(root / "live", receipt)) as db:
            db.execute("BEGIN IMMEDIATE")
            yield db
            db.commit()
