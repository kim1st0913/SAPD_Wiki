#!/usr/bin/env python3
"""Build an isolated SAPD 0.5.0 data candidate or restore its baseline into a fresh directory."""
from __future__ import annotations

import argparse
import ast
from collections import defaultdict, Counter
from contextlib import closing
import csv
import hashlib
import json
from pathlib import Path
import shutil
import sqlite3
import sys
from tempfile import TemporaryDirectory
from unittest.mock import patch
from zipfile import BadZipFile

from openpyxl import load_workbook
from openpyxl.utils import range_boundaries

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts import audit_data_quality_043 as old
from scripts.audit_data_quality_043 import (
    BASE, BOOK, MANIFEST, PACKAGE_DIR, REVIEW, ROLE_FILES, Cells, api, digest, norm, read, require, unique,
)
from sapd_wiki import exports, reviewed_roles
from sapd_wiki.projection_contract import build_release_projection_identity, load_projection_identity

ASSET = BASE.with_name("sapd_content_assets.sqlite3")
REVIEW_PROJECTION = BASE.with_name(reviewed_roles.REVIEW_FILE)
HISTORY = REVIEW.parent / "security-measures-sync-and-env-containment"
MISSING = HISTORY / "01-missing-security-measures.csv"
SYNC = HISTORY / "02-sqlite-targeted-sync-report.json"
DB_FILES = (BASE, MANIFEST, ASSET)
SOURCE_FILES = (BOOK, REVIEW, MISSING, SYNC)
BASELINE_NAME = "0.5.0-D"
SHARED_META = ("manifest_id", "manifest_version", "content_release_id", "content_manifest_digest", "asset_manifest_digest")


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def hashes(folder):
    files = {}
    for p in sorted(folder.rglob("*")):
        require(not p.is_symlink() and (p.is_dir() or p.is_file()), "unexpected link or special file")
        if p.is_file():
            name = p.relative_to(folder).as_posix()
            require(not any(ch in name for ch in "\r\n"), "invalid filename")
            files[name] = digest(p)
    return files


def inputs(root):
    result = {}
    for path in (*DB_FILES, *SOURCE_FILES, PACKAGE_DIR):
        f = root / path
        require(f.resolve(strict=True) == f, f"unexpected indirect input: {path}")
        if path == PACKAGE_DIR:
            result.update({(path / key).as_posix(): h for key, h in hashes(f).items()})
        else:
            require(f.is_file(), f"not a file: {path}")
            result[path.as_posix()] = digest(f)
    for path in (BASE, ASSET):
        for suffix in ("-wal", "-shm", "-journal"):
            require(not Path(str(root / path) + suffix).exists(), "database sidecar requires a clean snapshot")
    return result


def snapshot(root, target):
    (target / BASE.parent).mkdir(parents=True)
    for name in DB_FILES:
        shutil.copyfile(root / name, target / name)
    shutil.copytree(root / PACKAGE_DIR, target / PACKAGE_DIR, symlinks=True)


def paired_meta(query, assets):
    require(all(query.get(k) and query[k] == assets.get(k) for k in SHARED_META), "incompatible content pair")
    require(query.get("schema_version") == "content-query-schema-v1"
            and assets.get("schema_version") == "content-asset-schema-v1", "unexpected content schema")
    return {key: query[key] for key in SHARED_META}


def verify_asset_pair(db, assets):
    originals = Counter(tuple(r) for r in db.execute("SELECT stable_ref,source_asset_hash FROM content_documents"))
    links = Counter(assets.execute("SELECT owner_ref,asset_hash FROM document_assets WHERE asset_role='original'"))
    require(originals and originals == links, "query and asset owners differ")
    entries = set()
    for key, length, content in assets.execute("SELECT asset_hash,byte_count,content_bytes FROM content_assets"):
        require(key not in entries and len(content) == length and hashlib.sha256(content).hexdigest() == key,
                "asset content hash mismatch")
        entries.add(key)
    require(entries == {r[0] for r in assets.execute("SELECT asset_hash FROM document_assets")},
            "asset link set mismatch")
    return {"linked_originals": len(originals), "verified_blobs": len(entries)}


def repair_identity(candidate, db, baseline):
    manifest = read(candidate / MANIFEST)
    require(manifest.get("manifest_type") == "development-projection-identity"
            and manifest["base_database"]["file"] == BASE.name
            and manifest["content_asset_database"]["file"] == ASSET.name, "development identity required")
    current = load_projection_identity(candidate / MANIFEST)
    query = dict(db.execute("SELECT key,value FROM content_schema_meta"))
    with closing(sqlite3.connect((candidate / ASSET).as_uri() + "?mode=ro&immutable=1", uri=True)) as assets:
        assets.execute("PRAGMA query_only=ON")
        asset_meta = dict(assets.execute("SELECT key,value FROM asset_schema_meta"))
        pair = paired_meta(query, asset_meta)
        verified = verify_asset_pair(db, assets)
    sha = digest(candidate / BASE)
    asset_sha = digest(candidate / ASSET)
    require(sha == baseline[str(BASE)] and asset_sha == baseline[str(ASSET)], "database copy changed")
    identity = build_release_projection_identity(base_database=candidate / BASE, artifact_db_sha256=sha)
    require(current.artifact_db_sha256 == identity["parent_source_db_sha256"] == query["base_database_sha256"]
            and current.artifact_db_sha256 != sha and not current.role_review_sha256, "unexpected parent lineage")
    manifest.update(identity, role_review_sha256=digest(candidate / REVIEW_PROJECTION))
    manifest["base_database"].update(sha256=sha, schema_version=query["schema_version"])
    manifest["content_asset_database"].update(sha256=asset_sha, schema_version=asset_meta["schema_version"])
    write_json(candidate / MANIFEST, manifest)
    after = load_projection_identity(candidate / MANIFEST)
    return {"before": current.to_dict(), "after": after.to_dict(), "shared_content": pair, "asset_check": verified}


def repair_roles(root, candidate, db, reports):
    review = root / REVIEW
    decisions, _ = reviewed_roles.read_decisions(review)
    (candidate / REVIEW_PROJECTION).write_bytes(reviewed_roles.decision_bytes(decisions))
    functions = [dict(row) for row in old.items(db, "work_function")]
    for filename in ROLE_FILES:
        path = candidate / PACKAGE_DIR / filename
        payload = read(path)
        roles = payload["gartner_roles"]
        after = exports.project_gartner_roles(roles, functions, review=review)
        for before, projected in zip(roles, after, strict=True):
            # Only reviewed status and the formal function ID may differ.
            expected = {**before, "review_status": "已确认", "candidate_work_functions": [
                {**fn, "id": link["id"], "status": "已确认"} for fn, link in zip(
                    before["candidate_work_functions"], projected["candidate_work_functions"], strict=True)
            ]}
            require(projected == expected, f"{filename}: unrelated field drift")
        payload["gartner_roles"] = after
        write_json(path, payload)
    for row in reports["dictionary"]:
        row.pop("action")
        row["actual_id"] = row["expected_id"]
        row["actual_status"] = "已确认"


def assert_roles(roles, expected):
    by_key = unique(roles, lambda role: role["gartner_role_candidate_id"], "projected roles")
    actual = {}
    for key, role in by_key.items():
        require(role["review_status"] == "已确认" and role["candidate_quality"] == "user_confirmed_mapping"
                and role["confidence_or_rule"] == "user_confirmed" and
                role["candidate_count"] == len(role["candidate_work_functions"]), "incomplete role")
        for fn in role["candidate_work_functions"]:
            k = key, fn["code"]
            require(k not in actual and fn["status"] == "已确认" and fn["type"] == "work_function",
                    "duplicate or invalid role reference")
            actual[k] = (role["id"], role["title"], role["category"], fn["id"], fn["title"])
    require(actual == expected and len(actual) == 46 and len(by_key) == 28
            and len({k[1] for k in actual}) == 23, "role mapping changed")
    return len(actual)


def verify_export_gates(db, out, approvals):
    with TemporaryDirectory(dir=out) as tmp:
        temp = Path(tmp)
        for scope, operation, kwargs in (
            ("maintenance_export", exports.export_maintenance_knowledge, {"output_path": temp / "maintenance.json"}),
            ("lifecycle_export", exports.export_lifecycle_knowledge, {"output_path": temp / "lifecycle.json"}),
            ("full_workbenches", exports.export_frontend_workbenches, {"output_dir": temp / "workbenches"}),
        ):
            gate = approvals["gates"][scope]
            try:
                operation(db, **kwargs)
            except ValueError as exc:
                require(str(exc) == gate["first_error"] and not list(temp.iterdir()),
                        f"{scope}: changed blocker or partial writes")
                gate["export_result"] = "blocked_no_output"
            else:
                raise ValueError(f"{scope}: unexpected publication")


def candidate_contexts(cells, title, sources, services):
    # Old metadata de-duplicated D/E anchors and omitted B/C. Compare D/E as
    # pairs at a shared anchor only. Never extend them to F/G rows by proximity.
    raw = unique(sources, lambda s: s["cell"], "legacy metadata")
    pairs = [(s, raw["E" + key[1:]]) for key, s in raw.items()
             if key.startswith("D") and "E" + key[1:] in raw]
    result = []
    comparable = [(norm(d["raw_value"]), norm(e["raw_value"])) for d, e in pairs]
    for cell in cells.sheet["G"]:
        if norm(cell.value) != title:
            continue
        span = cells.at(cell.coordinate)["range"]
        start, end = range_boundaries(span)[1::2]
        contexts = []
        for row in range(start, end + 1):
            values = {col: cells.at(f"{col}{row}") for col in "BCDEFG"}
            d_now, e_now, f_now = [norm(values[col]["raw"]) for col in "DEF"]
            service = f_now.split(maxsplit=1)
            matches = len(service) == 2 and services.get(service[0]) == service[1]
            discrepancy = {}
            if not matches:
                discrepancy = {
                    "official_title_for_code": services.get(service[0]) if service else None,
                    "official_codes_for_title": [k for k, t in services.items() if len(service) == 2 and t == service[1]],
                }
            contexts.append({
                "row": row, "cells": values,
                "environment_in_history": False,
                "historical_object_scope_anchors": [[d["cell"], e["cell"]] for (d, e), key in zip(pairs, comparable)
                                                    if key == (d_now, e_now) and d_now and e_now],
                "historical_service_cells": [v["cell"] for v in sources if v["cell"].startswith("F")
                                             and f_now and norm(v["raw_value"]) == f_now],
                "unique_active_service_code_and_title": matches, "service_conflict": discrepancy,
            })
        result.append({"range": span, "contexts": contexts})
    return result


def review_measures(root, db, book, reports, approvals):
    report = read(root / SYNC)
    require(report["status"] == "applied" and report["insertedCount"] == 26, "unexpected historical sync")
    inserted = unique(report["inserted"], lambda row: row["id"], "history insert")
    with (root / MISSING).open(encoding="utf-8-sig", newline="") as f:
        missing = unique(csv.DictReader(f), lambda row: row["runtimeId"], "history CSV")
    records = unique(reports["measures"], lambda row: row["database_id"], "unbound measures")
    require(inserted.keys() == missing.keys() == records.keys() and len(records) == 26, "measure set differs")
    services = {r["code"]: r["title"] for r in old.items(db, old.SERVICE)}
    cells = Cells(book[old.ENV_SHEET])
    require([cells.value(f"{col}2") for col in "BCDEFG"] ==
            ["信息化环境", "信息化环境", "信息化对象", "作用域", "安全技术服务", "安全技术模块/措施"],
            "environment source schema changed")
    for row in old.items(db, old.MEASURE):
        key = row["id"]
        if key not in records:
            continue
        item, historical, metadata = records[key], missing[key], json.loads(row["metadata_json"])
        require(key == inserted[key]["runtimeId"] == metadata["canonical_runtime_id"]
                and inserted[key]["title"] == historical["name"] == item["title"]
                and historical["source_kind"] == metadata["source_kind"]
                and int(historical["source_count"]) == len(metadata["sources"])
                and ast.literal_eval(historical["related_service_names"]) == metadata["related_service_names"],
                "historical measure context changed")
        contexts = candidate_contexts(cells, item["title"], metadata["sources"], services)
        require([c["range"] for c in contexts] == item["current_title_candidates"], "lost candidate contexts")
        item.update(historical_id_and_name_verified=True, historical_sources=metadata["sources"],
                    candidates=contexts, source_binding_permitted=False,
                    sheet_scope_jobs=[job["job"] for job in approvals["current_workbook_approved_jobs"]],
                    outstanding=["历史元数据无 B/C 环境归属，D/E 去重坐标不能外推到其他行",
                                 "历史整表审批未证明 26 项逐项归属，需核定责任人与候选来源批次",
                                 "缺正式来源文件、版本哈希、对象凭证，补齐后重跑三个范围的发布预检"])
    ranges = [c for row in records.values() for c in row["candidates"]]
    all_rows = [r for c in ranges for r in c["contexts"]]
    return {"historical_items": len(records), "matching_name_ranges": len(ranges), "context_rows": len(all_rows),
            "historical_object_scope_overlap": sum(bool(r["historical_object_scope_anchors"]) for r in all_rows),
            "historical_service_overlap": sum(bool(r["historical_service_cells"]) for r in all_rows),
            "current_service_identities": sum(r["unique_active_service_code_and_title"] for r in all_rows),
            "service_conflict_cells": [r["cells"]["F"]["cell"] for r in all_rows if r["service_conflict"]],
            "source_bindings_written": 0}


def check_standards(candidate, baseline, book, db, service, reports):
    data = candidate / PACKAGE_DIR
    result = exports.export_standard_frameworks_data(db, output_path=data / "standards-index.json")
    require(result["count"] == 4893, "standard count drift")
    for filename in result["files"]:
        path = Path(filename)
        prior, after = read(baseline / path.relative_to(candidate)), read(path)
        prior.pop("generated_at")
        after.pop("generated_at")
        if after.get("id") in old.GAPS:
            for row in after["rows"]:
                row.pop("id")
                row.pop("tierId" if after["id"] == "csf-tiers" else "controlId")
        require(prior == after, f"unrelated standard change: {path.name}")
    candidates = old.standard_candidates(book, db)
    index = api.read_data_package("standards-index")
    counts, refs = Counter(), set()
    for fw in index["frameworks"]:
        tables = api._standard_detail_payloads(fw)
        for table in tables:
            tab = table["id"]
            if tab not in old.GAPS:
                continue
            fid, framework, kind, _, expected = old.GAPS[tab]
            require(fw["id"] == fid and fw["frameworkCode"] == framework and
                    len(table["rows"]) == expected == table["totalRows"], f"{tab}: table changed")
            by_number = unique(candidates[tab].values(), lambda v: v["original_id"], "source IDs")
            for row in table["rows"]:
                number = row["tierId" if kind == "standard_tier" else "controlId"]
                fields = tuple(row[k] for k in table["columns"])
                match = by_number[number]
                require(match == candidates[tab][fields] and match["kind"] == kind, f"{tab}: content drift")
                target = f'standard_control:{fid}:{tab}:{row["id"]}'
                owner = old.resolve_maintenance_ref(target, service=service, standards=index, read_tables=lambda _: tables)
                require(owner == match["candidate_ref"] and owner not in refs, f"{target}: owner changed")
                refs.add(owner)
                evidence = [v for v in old.evidence(service, owner)
                            if v.get("canonical_ref") == owner and v.get("source_sheet") == match["sheet"]
                            and v.get("source_cell") == match["cell"]
                            and v.get("source_hash") == match["database_source_sha256"]]
                require(len(evidence) == 1, f"{target}: missing or ambiguous historical evidence")
                if not counts[tab]:
                    response = api.content_knowledge_response("/api/v1/knowledge/evidence", {"target_ref": [target]})
                    require(response["data"]["canonical_ref"] == owner and evidence[0] in response["data"]["items"],
                            f"{target}: evidence dispatcher mismatch")
                counts[tab] += 1
                reports["standards"].append({**match, "table": tab, "target_ref": target,
                                             "resolved_ref": owner, "evidence_ref": evidence[0]["evidence_ref"]})
    require(len(refs) == 223, "incomplete source coverage")
    return {"exported_rows": result["count"], "source_owners_verified": len(refs), "by_table": dict(counts),
            "unchanged_other_rows": result["count"] - len(refs)}


def read_runtime(root):
    return patch.multiple(api, DATA_PACKAGE_ROOT=root / PACKAGE_DIR, CONTENT_QUERY_DB_PATH=root / BASE,
                          CONTENT_ASSET_DB_PATH=root / ASSET, _BATCH1_PROJECTION_CACHE=None,
                          _PROJECTION_IDENTITY_CACHE=None, _DATA_PACKAGE_CACHE={})


def runtime_roles(candidate, reports, identity):
    expected = {}
    for item in reports["dictionary"]:
        expected[(item["role_id"], item["function_code"])] = (
            item["role_record_id"], item["role_title"], item["category"], item["expected_id"], item["function_title"])
    counts = {}
    for filename in ROLE_FILES:
        counts[filename] = assert_roles(read(candidate / PACKAGE_DIR / filename)["gartner_roles"], expected)
    version = api.content_knowledge_response("/api/v1/knowledge/version", {})["data"]
    projection = api._runtime_batch1_projection()
    refs = projection.maintenance_section("references")
    actual = refs["identity"]
    require(actual == identity["after"] and version["knowledge_version"] == actual["knowledge_version"]
            and version["manifest_digest"] == "sha256:" + actual["artifact_db_sha256"]
            and version["base_manifest_digest"] == "sha256:" + actual["parent_source_db_sha256"]
            and all(version[key] == identity["shared_content"][key]
                    for key in ("content_manifest_digest", "asset_manifest_digest")), "version API mismatch")
    counts["runtime"] = assert_roles(refs["data"]["gartner_roles"], expected)
    services = projection.maintenance_section("services")["data"]["security_technical_services"]
    require(len(services) == 160 and not any(norm(v.get(k)) for v in services
            for k in ("definition", "description", "summary")), "unapproved service definition")
    return counts


def checksum_text(files):
    return "".join(f"{v}  {k}\n" for k, v in sorted(files.items()))


def build(root, out):
    original = inputs(root)
    baseline, candidate = out / "baseline", out / "candidate"
    snapshot(root, baseline)
    before = {k: v for k, v in original.items() if Path(k) not in SOURCE_FILES}
    require(hashes(baseline) == before, "baseline copy mismatch")
    snapshot(baseline, candidate)
    reports = defaultdict(list)
    packages = {p: read(baseline / PACKAGE_DIR / p) for p in {
        *ROLE_FILES, *old.SERVICE_FILES, "maintenance/work-functions.json", "maintenance/measures.json",
        "lifecycle-knowledge.json", "lifecycle-workbench.json",
    }}
    with closing(old.open_base(candidate / BASE)) as db, closing(load_workbook(
            root / BOOK, data_only=True, keep_links=False)) as book:
        approvals = old.approval_boundaries(db, original[str(BOOK)])
        verify_export_gates(db, out, approvals)
        services, service_info = old.audit_services(book, db, packages, reports)
        lifecycle = old.audit_lifecycle(book, db, packages, candidate / PACKAGE_DIR, services, reports)
        role_info = old.audit_roles(book, db, packages, root / REVIEW, reports)
        source_roles = {v["stable_ref"]: v for v in old.items(db, "work_role_reference")}
        for item in reports["dictionary"]:
            owner = source_roles[item["role_ref"]]
            item.update(role_record_id=owner["id"], category=owner["category"])
        repair_roles(root, candidate, db, reports)
        identity = repair_identity(candidate, db, before)
        with read_runtime(candidate), old.BaseKnowledgeQueryService.create(
                base_database=candidate / BASE, content_asset_db=candidate / ASSET,
                cursor_key=api._CONTENT_CURSOR_KEY) as service:
            measures = old.measure_gaps(book, db, service, packages, reports)
            measures.update(review_measures(root, db, book, reports, approvals))
            role_info["verified_after"] = runtime_roles(candidate, reports, identity)
            standards = check_standards(candidate, baseline, book, db, service, reports)
        require(db.total_changes == 0 and db.execute("PRAGMA query_only").fetchone()[0], "unexpected database writes")
    after = hashes(candidate)
    changes = {name: {"before": before.get(name), "after": after.get(name)} for name in sorted(before.keys() | after.keys())
               if before.get(name) != after.get(name)}
    allowed = {str(MANIFEST), str(REVIEW_PROJECTION), *(str(PACKAGE_DIR / f) for f in ROLE_FILES),
               *(str(Path(f)) for f in before if f.startswith(str(PACKAGE_DIR / "standards") + "/")),
               str(PACKAGE_DIR / "standards-index.json"), str(PACKAGE_DIR / "standards-data.json")}
    require(changes.keys() <= allowed and before.keys() <= after.keys(), "unrelated package changed")
    require(inputs(root) == original and hashes(baseline) == before, "source or baseline changed")
    summary = {"audit": BASELINE_NAME, "status": "candidate_verified_release_blocked", "release_ready": False,
               "inputs_unchanged": True, "user_db_access": False, "databases_unchanged": True,
               "baseline_files": len(before), "candidate_files": len(after), "changed_files": len(changes),
               "standards": standards, "roles": role_info, "measures": measures, "services": service_info,
               "lifecycle": lifecycle, "identity": identity, "blocked": approvals["blocked"]}
    for name, obj in (("summary", summary), ("inputs", original), ("changes", changes), ("approvals", approvals)):
        write_json(out / f"{name}.json", obj)
    for key, name in (("dictionary", "roles"), ("measures", "measures"), ("standards", "standards")):
        (out / f"{name}.jsonl").write_text("".join(json.dumps(row, ensure_ascii=False) + "\n"
                                                  for row in reports[key]), encoding="utf-8")
    (out / "SHA256SUMS").write_text(checksum_text(hashes(out)), encoding="utf-8")
    return summary


def restore(run, out):
    all_files = hashes(run)
    require(all_files.pop("SHA256SUMS", None) and (run / "SHA256SUMS").read_text(encoding="utf-8")
            == checksum_text(all_files), "rehearsal checksum mismatch")
    summary = read(run / "summary.json")
    require(summary["audit"] == BASELINE_NAME and summary["status"] == "candidate_verified_release_blocked",
            "not a verified rehearsal")
    expected = {k: v for k, v in read(run / "inputs.json").items() if Path(k) not in SOURCE_FILES}
    snapshot(run / "baseline", out)
    require(hashes(out) == expected and not (out / REVIEW_PROJECTION).exists(), "rollback mismatch")
    return {"audit": BASELINE_NAME, "status": "restored_copy_verified", "release_ready": False,
            "restored_files": len(expected), "all_files_byte_identical": True,
            "baseline_manifest_sha256": expected[str(MANIFEST)], "evidence_sha256": digest(run / "SHA256SUMS")}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--source-root", type=Path, default=ROOT)
    mode.add_argument("--restore", type=Path, metavar="RUN")
    parser.add_argument("--output", type=Path, required=True, help="fresh directory, never an existing path")
    parser.add_argument("--strict", action="store_true", help="also return 1 for outstanding publication blockers")
    args = parser.parse_args(argv)
    try:
        source = (args.restore or args.source_root).resolve(strict=True)
        target = args.output.resolve()
        require(not args.output.is_symlink() and not target.exists(), "output must be a new directory")
        require(not any(target.is_relative_to(p) for p in
                        (source / "data", source / PACKAGE_DIR, ROOT / "data", ROOT / PACKAGE_DIR)),
                "output inside protected data")
        require(not args.restore or not target.is_relative_to(source), "cannot alter a completed rehearsal")
        target.parent.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=target.parent, prefix=".sapd-050-") as tmp:
            out = Path(tmp) / "result"
            out.mkdir(mode=0o700)
            result = restore(source, out) if args.restore else build(source, out)
            require(not target.exists() and not target.is_symlink(), "output collision")
            out.rename(target)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return int(bool(args.strict and not args.restore and result["blocked"]))
    except (ValueError, KeyError, TypeError, SyntaxError, IndexError, OSError, sqlite3.Error, RuntimeError, BadZipFile) as exc:
        print(json.dumps({"status": "failed", "release_ready": False, "error": str(exc)}, ensure_ascii=False), file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
