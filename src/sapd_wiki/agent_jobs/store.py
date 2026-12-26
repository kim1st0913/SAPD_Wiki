"""A private, synthetic lab journal. All transitions and their events commit together."""

from __future__ import annotations

from contextlib import closing, contextmanager
import json
import os
import re
from pathlib import Path
import sqlite3
import time

from .models import JobError, uid


class Store:
    def __init__(self, root: Path):
        if not root.is_absolute() or root.is_symlink():
            raise ValueError("Expected an absolute private lab directory")
        root.mkdir(mode=0o700, parents=True, exist_ok=True)
        if os.name == "posix" and (root.stat().st_mode & 0o077 or root.stat().st_uid != os.getuid()):
            raise ValueError("The lab directory must be private to its owner")
        self.root = root.resolve()
        self.path = self.root / "synthetic-agent-jobs.sqlite3"
        marker = root / ".sapd-agent-lab"
        if not any(root.iterdir()):
            with marker.open("x", encoding="ascii") as stream:
                stream.write(uid())
        if (not marker.is_file() or marker.is_symlink() or self.path.is_symlink()
                or any(p.is_symlink() for p in root.iterdir())):
            raise ValueError("Unexpected directory contents")
        if (marker.stat().st_size != 32 or marker.stat().st_nlink != 1
                or self.path.exists() and (not self.path.is_file() or self.path.stat().st_nlink != 1)):
            raise ValueError("Unsafe lab files")
        self.owner = marker.read_text(encoding="ascii")
        if not re.fullmatch("[a-f0-9]{32}", self.owner):
            raise ValueError("Unknown lab owner")
        with closing(sqlite3.connect(self.path)) as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS jobs(
                    id TEXT PRIMARY KEY, owner TEXT NOT NULL, state TEXT NOT NULL, revision INTEGER NOT NULL,
                    target TEXT NOT NULL, doc TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS events(
                    id TEXT, seq INTEGER, state TEXT, reason_code TEXT, created_at INTEGER, PRIMARY KEY(id,seq));
                CREATE TABLE IF NOT EXISTS requests(
                    owner TEXT, request_id TEXT, digest TEXT, status INTEGER, receipt TEXT,
                    PRIMARY KEY(owner,request_id));
                CREATE TABLE IF NOT EXISTS approvals(
                    id TEXT PRIMARY KEY, owner TEXT, revision INTEGER, digest TEXT, expires_at INTEGER,
                    consumed_by TEXT UNIQUE);
                CREATE TABLE IF NOT EXISTS dispatch(
                    id TEXT PRIMARY KEY, attempt TEXT UNIQUE, message TEXT UNIQUE, target TEXT, epoch INTEGER,
                    remote_id TEXT, context TEXT);
            """)
        self.path.chmod(0o600)

    @contextmanager
    def exclusive_host(self):
        # A host crash automatically releases this independent file lock. The task
        # journal itself remains available for short API and runner transactions.
        path = self.root / "synthetic-agent-owner.sqlite3"
        if path.is_symlink() or path.exists() and (not path.is_file() or path.stat().st_nlink != 1):
            raise ValueError("Unsafe host lock")
        with closing(sqlite3.connect(path, timeout=0, check_same_thread=False)) as db:
            try:
                db.execute("BEGIN EXCLUSIVE")
            except sqlite3.OperationalError as exc:
                raise RuntimeError("Agent lab directory already in use") from exc
            yield

    @contextmanager
    def transaction(self):
        with closing(sqlite3.connect(self.path)) as db, db:
            db.row_factory = sqlite3.Row
            db.execute("BEGIN IMMEDIATE")
            yield db

    @staticmethod
    def load(db, job_id, owner):
        row = db.execute("SELECT doc FROM jobs WHERE id=? AND owner=?", (job_id, owner)).fetchone()
        if row is None:
            raise JobError("NOT_FOUND", 404)
        return json.loads(row["doc"])

    @staticmethod
    def transition(db, job, state, reason):
        revision = job["revision"]
        job.update(revision=revision + 1, state=state)
        args = (job["job_id"], job["owner"], state, job["revision"], job["target_profile_id"],
                json.dumps(job, ensure_ascii=False))
        if revision == 0:
            db.execute("INSERT INTO jobs VALUES(?,?,?,?,?,?)", args)
        else:
            row = db.execute("UPDATE jobs SET state=?, revision=?, target=?, doc=? "
                             "WHERE id=? AND owner=? AND revision=?", args[2:] + args[:2] + (revision,))
            if row.rowcount != 1:
                raise JobError("REVISION_CONFLICT", 409)
        db.execute("INSERT INTO events VALUES(?,?,?,?,?)",
                   (job["job_id"], job["revision"], state, reason, int(time.time())))

    @staticmethod
    def events(db, job_id, after):
        rows = db.execute("SELECT seq,state,reason_code,created_at FROM events WHERE id=? AND seq>? "
                          "ORDER BY seq LIMIT 51", (job_id, after)).fetchall()
        items = [dict(row) for row in rows[:50]]
        return {"items": items, "has_more": len(rows) > 50, "next_after": items[-1]["seq"] if items else after}
