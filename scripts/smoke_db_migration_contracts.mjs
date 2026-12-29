#!/usr/bin/env node

import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const projectRoot = path.resolve(path.dirname(__filename), "..");

const DEFAULT_USER_DB = "data/user/sapd_wiki_user.sqlite3";
const DEFAULT_BASE_DB_CANDIDATES = ["data/base/sapd_wiki_base.sqlite3", "data/database/sapd_wiki.sqlite3"];
const DEFAULT_WORK_DIR = "/private/tmp";
const DEFAULT_USER_COPY = "sapd_wiki_user_schema_0_3_smoke.sqlite3";
const DEFAULT_BASE_COPY = "sapd_wiki_base_stable_key_smoke.sqlite3";

function usage() {
  return `
Usage:
  node scripts/smoke_db_migration_contracts.mjs [--synthetic-user | --user-db <path>] [--base-db <path>] [--work-dir <path>] [--json]

Copies the current base/user SQLite DBs to /private/tmp by default, applies the
user_schema_0.3 and base stable_key smoke migrations to the copies only, then
prints a compact summary. With --synthetic-user the suite initializes a new
temporary user DB, runs both migrations in a private directory and removes it. It never writes the project DB files.
`.trim();
}

function parseArgs(argv) {
  const args = {
    userDb: null,
    synthetic: false,
    baseDb: "",
    workDir: DEFAULT_WORK_DIR,
    json: false,
    help: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      args.help = true;
    } else if (arg === "--json") {
      args.json = true;
    } else if (arg === "--synthetic-user") {
      args.synthetic = true;
    } else if (arg === "--user-db") {
      args.userDb = argv[++index] || "";
      if (!args.userDb) throw new Error("--user-db requires a path");
    } else if (arg === "--base-db") {
      args.baseDb = argv[++index] || "";
      if (!args.baseDb) throw new Error("--base-db requires a path");
    } else if (arg === "--work-dir") {
      args.workDir = argv[++index] || "";
      if (!args.workDir) throw new Error("--work-dir requires a path");
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (args.synthetic && (args.userDb || argv.includes("--work-dir"))) {
    throw new Error("--synthetic-user cannot be combined with --user-db or --work-dir");
  }
  return args;
}

function resolveProjectPath(inputPath) {
  return path.isAbsolute(inputPath) ? path.normalize(inputPath) : path.join(projectRoot, inputPath);
}

function displayPath(absolutePath) {
  const relative = path.relative(projectRoot, absolutePath);
  return relative && !relative.startsWith("..") && !path.isAbsolute(relative) ? relative : absolutePath;
}

function firstExisting(candidates) {
  for (const candidate of candidates) {
    const absolutePath = resolveProjectPath(candidate);
    if (existsSync(absolutePath)) return absolutePath;
  }
  return resolveProjectPath(candidates[0]);
}

function runPythonMigration(userCopy, baseCopy, synthetic) {
  const python = String.raw`
import hashlib
import json
import re
import sqlite3
import sys
from pathlib import Path
from contextlib import closing
sys.path.insert(0, str(Path("src").resolve()))
from scripts.create_user_db import SCHEMA_SQL, initialize_user_db
from sapd_wiki.user_schema import CURRENT, PREVIOUS, inspect_connection

user_db = sys.argv[1]
base_db = sys.argv[2]

synthetic = sys.argv[3] == "synthetic"

def columns(connection, table):
    return [row[1] for row in connection.execute(f"PRAGMA table_info({table})").fetchall()]

def table_exists(connection, table):
    return connection.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",
        (table,),
    ).fetchone() is not None

def add_column(connection, table, column, declaration):
    if column not in columns(connection, table):
        connection.execute(f"ALTER TABLE {table} ADD COLUMN {column} {declaration}")
        return True
    return False

def parse_metadata(raw):
    if not raw:
        return {}
    try:
        value = json.loads(raw)
        return value if isinstance(value, dict) else {}
    except Exception:
        return {}

def stable_slug(raw, fallback_prefix):
    value = str(raw or "").strip()
    if value and re.match(r"^[A-Za-z0-9][A-Za-z0-9._:#/-]*$", value) and not re.search(r"\s", value):
        return value
    digest = hashlib.sha256((value or fallback_prefix).encode("utf-8")).hexdigest()[:16]
    prefix = re.sub(r"[^A-Za-z0-9._:#/-]+", "-", str(fallback_prefix or "object")).strip("-") or "object"
    return f"{prefix}:hash:{digest}"

def public_id(prefix, stable_ref):
    digest = hashlib.sha256(stable_ref.encode("utf-8")).hexdigest()[:16]
    return f"{prefix}_{digest}"

def migrate_user_db(path):
    # Use the production schema instead of maintaining another copy of the DDL.
    with closing(sqlite3.connect(path)) as db, db:
        if synthetic:
            db.executescript(SCHEMA_SQL)
            db.executescript("""
                DROP TABLE user_notes;
                CREATE TABLE user_notes(id TEXT PRIMARY KEY, target_ref TEXT NOT NULL, body TEXT NOT NULL,
                                        created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
                INSERT INTO user_notes VALUES ('note1','test:one','saved','t0','t1');
                INSERT INTO user_favorites(id,target_ref,note) VALUES ('fav1','test:one','kept');
            """)
            db.execute("INSERT INTO user_meta(key,value) VALUES('schema_version',?)", (PREVIOUS,))
            db.execute("INSERT INTO user_schema_migrations(version) VALUES (?)", (PREVIOUS,))
        previous = inspect_connection(db)
        before = {row[0] for row in db.execute("SELECT name FROM sqlite_schema WHERE type='table'")}
    for attempt in range(2 if synthetic else 1):
        initialize_user_db(Path(path), CURRENT, record_change_log=False)
        with closing(sqlite3.connect(path)) as db:
            version = inspect_connection(db)
            if version != CURRENT or not {"item_status","payload_json"} <= set(columns(db, "user_workspace_items")):
                raise ValueError("user database did not migrate to the current runtime schema")
            after = {row[0] for row in db.execute("SELECT name FROM sqlite_schema WHERE type='table'")}
            if synthetic:
                notes = db.execute("SELECT id,target_ref,body,created_at,updated_at,status,anchor_type FROM user_notes").fetchall()
                favorites = db.execute("SELECT id,target_ref,note FROM user_favorites").fetchall()
                if (previous != PREVIOUS or "user_workspace_items" in before
                        or notes != [("note1","test:one","saved","t0","t1","todo","object")]
                        or favorites != [("fav1","test:one","kept")]
                        or db.execute("SELECT COUNT(*) FROM user_change_logs WHERE action='migrate_user_schema'").fetchone()[0] != 1):
                    raise ValueError("synthetic upgrade failed to preserve records on reopen")
    return {"createdTables": sorted(after - before), "tableCount": len(after),
            "previousVersion": previous, "schemaVersion": version, "reopenedTwice": synthetic}

def migrate_base_db(path):
    connection = sqlite3.connect(path)
    connection.execute("PRAGMA foreign_keys = ON")
    added_columns = []
    for table in ("knowledge_items", "knowledge_relations"):
        for column in ("stable_key", "stable_ref", "public_id"):
            if add_column(connection, table, column, "TEXT"):
                added_columns.append(f"{table}.{column}")
    item_updates = 0
    if table_exists(connection, "knowledge_items"):
        item_columns = columns(connection, "knowledge_items")
        selected = [column for column in ("id", "type", "code", "title", "metadata_json") if column in item_columns]
        for row in connection.execute("SELECT " + ",".join(selected) + " FROM knowledge_items").fetchall():
            item = dict(zip(selected, row))
            metadata = parse_metadata(item.get("metadata_json"))
            raw_key = metadata.get("stable_key") or metadata.get("object_key") or item.get("code") or item.get("title") or item.get("id")
            item_type = item.get("type") or "knowledge_item"
            stable_key = stable_slug(raw_key, item_type)
            stable_ref = f"base:{item_type}:{stable_key}"
            connection.execute(
                "UPDATE knowledge_items SET stable_key=?, stable_ref=?, public_id=? WHERE id=?",
                (stable_key, stable_ref, public_id("ki", stable_ref), item.get("id")),
            )
            item_updates += 1
    relation_updates = 0
    if table_exists(connection, "knowledge_relations"):
        relation_columns = columns(connection, "knowledge_relations")
        selected = [column for column in ("id", "source_item_id", "target_item_id", "relation_type", "metadata_json") if column in relation_columns]
        for row in connection.execute("SELECT " + ",".join(selected) + " FROM knowledge_relations").fetchall():
            relation = dict(zip(selected, row))
            metadata = parse_metadata(relation.get("metadata_json"))
            relation_type = relation.get("relation_type") or "relation"
            raw_key = metadata.get("stable_key") or metadata.get("relation_key") or f"{relation.get('source_item_id')}:{relation_type}:{relation.get('target_item_id')}"
            stable_key = stable_slug(raw_key, relation_type)
            stable_ref = f"base_relation:{relation_type}:{stable_key}"
            connection.execute(
                "UPDATE knowledge_relations SET stable_key=?, stable_ref=?, public_id=? WHERE id=?",
                (stable_key, stable_ref, public_id("kr", stable_ref), relation.get("id")),
            )
            relation_updates += 1
    connection.execute("""
        CREATE TABLE IF NOT EXISTS base_id_redirects (
            id TEXT PRIMARY KEY,
            old_ref TEXT NOT NULL,
            new_ref TEXT,
            redirect_type TEXT NOT NULL,
            release_version TEXT,
            confidence REAL,
            note TEXT,
            created_at TEXT NOT NULL
        )
    """)
    connection.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_knowledge_items_stable_ref ON knowledge_items(stable_ref)")
    connection.execute("CREATE INDEX IF NOT EXISTS idx_knowledge_items_stable_key ON knowledge_items(type, stable_key)")
    connection.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_knowledge_relations_stable_ref ON knowledge_relations(stable_ref)")
    connection.execute("CREATE INDEX IF NOT EXISTS idx_knowledge_relations_stable_key ON knowledge_relations(relation_type, stable_key)")
    connection.execute("CREATE INDEX IF NOT EXISTS idx_base_id_redirects_old_ref ON base_id_redirects(old_ref)")
    connection.execute("CREATE INDEX IF NOT EXISTS idx_base_id_redirects_new_ref ON base_id_redirects(new_ref)")
    connection.commit()
    redirects = connection.execute("SELECT COUNT(*) FROM base_id_redirects").fetchone()[0]
    connection.close()
    return {
        "addedColumns": added_columns,
        "knowledgeItemsUpdated": item_updates,
        "knowledgeRelationsUpdated": relation_updates,
        "baseIdRedirectsRows": redirects,
    }

summary = {
    "user": migrate_user_db(user_db),
    "base": migrate_base_db(base_db),
}
print(json.dumps(summary, ensure_ascii=False, indent=2))
`;

  const completed = spawnSync("python3", ["-c", python, userCopy, baseCopy, synthetic ? "synthetic" : "copy"], {
    cwd: projectRoot,
    encoding: "utf8",
    maxBuffer: 1024 * 1024 * 30,
  });
  if (completed.error) throw completed.error;
  if (completed.status !== 0) {
    throw new Error((completed.stderr || completed.stdout || `python3 exited with ${completed.status}`).trim());
  }
  return JSON.parse(completed.stdout);
}

function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    console.error(usage());
    process.exit(2);
  }
  if (args.help) {
    console.log(usage());
    return;
  }

  if (!args.synthetic) return checkMigration(args, args.userDb || DEFAULT_USER_DB);
  const workDir = mkdtempSync(path.join(tmpdir(), "sapd-migration-"));
  try {
    checkMigration({ ...args, workDir }, null);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

function checkMigration(args, inputUserDb) {
  const userDb = inputUserDb && resolveProjectPath(inputUserDb);
  const baseDb = args.baseDb ? resolveProjectPath(args.baseDb) : firstExisting(DEFAULT_BASE_DB_CANDIDATES);
  if (userDb && !existsSync(userDb)) throw new Error(`user db not found: ${displayPath(userDb)}`);
  if (!existsSync(baseDb)) throw new Error(`base db not found: ${displayPath(baseDb)}`);

  const workDir = path.isAbsolute(args.workDir) ? args.workDir : path.join(projectRoot, args.workDir);
  mkdirSync(workDir, { recursive: true });
  const userCopy = path.join(workDir, DEFAULT_USER_COPY);
  const baseCopy = path.join(workDir, DEFAULT_BASE_COPY);
  if (userDb) copyFileSync(userDb, userCopy);
  copyFileSync(baseDb, baseCopy);

  const migration = runPythonMigration(userCopy, baseCopy, args.synthetic);
  const output = {
    result: "pass",
    writesPerformedOnProjectDatabases: false,
    syntheticUser: args.synthetic,
    inputs: {
      userDb: userDb ? displayPath(userDb) : "synthetic-0.2",
      baseDb: displayPath(baseDb),
    },
    copies: {
      userDb: userCopy,
      baseDb: baseCopy,
    },
    migration,
  };

  if (args.json) {
    console.log(JSON.stringify(output, null, 2));
  } else {
    console.log(`result=${output.result}`);
    console.log(`writesPerformedOnProjectDatabases=${output.writesPerformedOnProjectDatabases}`);
    console.log(`userCopy=${output.copies.userDb}`);
    console.log(`baseCopy=${output.copies.baseDb}`);
    console.log(`userSchemaVersion=${migration.user.schemaVersion}`);
    console.log(`userV03CreatedTables=${migration.user.createdTables.length}`);
    console.log(`baseAddedColumns=${migration.base.addedColumns.length}`);
    console.log(`knowledgeItemsUpdated=${migration.base.knowledgeItemsUpdated}`);
    console.log(`knowledgeRelationsUpdated=${migration.base.knowledgeRelationsUpdated}`);
    console.log(`baseIdRedirectsRows=${migration.base.baseIdRedirectsRows}`);
  }
}

main();
