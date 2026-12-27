#!/usr/bin/env python3
"""Reproduce the reviewed 0.5.0 D data candidate. There is no install or approval command."""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from contextlib import closing
import hashlib
import json
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import BadZipFile

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts import rehearse_data_repair_050 as r
from scripts import publication_checks_050 as checks050
from scripts import retain_reviewed_projections_050 as retained
from scripts.audit_data_quality_043 import (
    BASE, BOOK, MANIFEST, PACKAGE_DIR, REVIEW, ROLE_FILES, SERVICE_FILES, Cells, digest, read, require, unique,
)
from sapd_wiki import exports, measure_registration as reg, reconciled_sources
from sapd_wiki.import_publication import validate_base_export

a = r.old
SWEEP = REVIEW.parent / "security-measure-relation-final-sweep/security-measure-relation-final-sweep.json"
EVIDENCE = "source-evidence/maintenance/measures.sources.json"
INPUT_SET = "bcdc673420f4d04ab0fb4bf78fdaf3498a774ccbca74847b8d24e8af4859073e"
BASELINE_SET = "c79620a187cae35c38cc6fbc6639348d0b57a9a056ef6881d2f4b8790c06a548"
STATUS = "isolated_exports_verified"


def packet(checks):
    return hashlib.sha256(r.checksum_text(checks).encode()).hexdigest()


def inputs(root):
    original = r.inputs(root)
    require(packet(original) == INPUT_SET, "the 541 reviewed input files differ")
    sweep = root / SWEEP
    require(sweep.resolve(strict=True) == sweep and digest(sweep) == reg.SWEEP_SHA, "June acceptance record changed")
    return {**original, str(SWEEP): reg.SWEEP_SHA}


def compare_evidence(root, db, book, maintenance, reports):
    sync, sweep = read(root / r.SYNC), read(root / SWEEP)
    inserted = unique(sync["inserted"], lambda row: row["id"], "June 19")
    accepted = unique(sweep["rows"], lambda row: row["id"], "June 20")
    measures = unique(maintenance["security_technical_measures"], lambda row: row["id"], "measures")
    evidence = read(root / PACKAGE_DIR / EVIDENCE)["evidenceById"]
    owners = {row["id"]: row for row in a.items(db, reg.MEASURE)}
    require(len(owners) == len(measures) == len(accepted) == 32 and len(inserted) == 26
            and sync["status"] == "applied" and sweep["counts"]["missingEvidenceCount"] == 0
            and sweep["scopePolicy"]["environmentAndObjectRelations"] == "DEFERRED_NOT_BLOCKING_CURRENT_SWEEP",
            "catalog or deferral changed")
    sheet = Cells(book[reg.SHEET])
    services = {s["code"]: s["title"] for s in a.items(db, a.SERVICE)}
    columns, absent, conflicts, bound = Counter(), [], [], {}
    for key in sorted(inserted):
        item = owners[key]
        old = json.loads(item["metadata_json"])
        require(inserted[key]["title"] == item["title"] == measures[key]["name"] == accepted[key]["name"]
                and accepted[key]["status"] == measures[key]["status"] == "normal"
                and old["sync_task"] == reg.SYNC_TASK and old["canonical_runtime_id"] == key
                and item["source_hash"] is None and item["source_file_id"] is None, f"unmatched owner {key}")
        require(not db.execute("SELECT 1 FROM source_references WHERE target_type='item' AND target_id=?",
                               (key,)).fetchone(), "item already has evidence")
        cells = unique(evidence[key], lambda row: row["cell"], "source cells")
        require(evidence[key] == measures[key]["sources"] and cells, "sidecar differs from maintenance")
        rows, anchors = [], set()
        for cell, src in cells.items():
            sheet_name, pos, header, address, raw = row = [
                src[k] for k in ("sheet", "row", "column", "cell", "raw_value")]
            col = cell[0]
            require(sheet_name == reg.SHEET and col in "DEFG" and cell == f"{col}{pos}"
                    and sheet.at(cell)["raw"] == raw, f"source mismatch {key}/{cell}")
            rows.append(row)
            columns[col] += 1
            if col == "G":
                require(raw == item["title"] and f"F{pos}" in cells, f"wrong measure at {cell}")
                for c in "DE":
                    anchor = sheet.at(f"{c}{pos}")["anchor"]
                    anchors.add(anchor)
                    if anchor not in cells:
                        absent.append((cell, anchor, len(cells)))
            elif col == "F":
                code, name = raw.split(maxsplit=1)
                require(f"G{pos}" in cells, f"orphaned service at {cell}")
                if services.get(code) != name:
                    conflicts.append({"cell": cell, "raw": raw, "item": key, "dictionary_title": services[code],
                                      "retained_services": accepted[key]["services"]})
                    require(set(accepted[key]["services"]) == set(measures[key]["related_service_names"])
                            and len(accepted[key]["services"]) == 4, "F322 service set changed")
        require({c for c in cells if c[0] in "DE"} <= anchors, "orphaned scope or object")
        bound[key] = [item["title"], item["stable_ref"], item["metadata_json"], sorted(rows)]
        reports["measures"].append({**reg.receipt(item, rows), "stable_ref": item["stable_ref"],
                                    "historical_metadata": old["sources"], "current_references": evidence[key]})
    require(reg.signature(bound) == reg.BINDINGS_SHA and columns == {"D":117,"E":117,"F":150,"G":150}
            and [x["cell"] for x in conflicts] == ["F322"]
            and absent == [("G539", "D529", 50), ("G539", "E529", 50)], "reviewed evidence changed")
    return {"registered_items": len(bound), "active": len(owners), "source_references": sum(columns.values()),
            "current_by_column": dict(columns), "historical_projection_count": sum(accepted[k]["evidenceCount"] for k in bound),
            "conflicts_retained": conflicts, "display_limit_omissions": absent, "environment_object_links": "deferred"}


def compare_fields(db, book, packages, records):
    """Compare current bytes to the actual retained fields, preserving source-version distinctions."""
    jobs = reconciled_sources.verify_sheet_jobs(db)
    catalog = Cells(book[reconciled_sources.SCOPE])
    scopes = {v["code"]: v for v in packages[ROLE_FILES[0]]["scope_types"] if v["code"] != "ALL"}
    for i in range(3, 12):
        raw = catalog.at(f"C{i}")["raw"]
        code, title = raw.split(maxsplit=1)
        prior = scopes[code]
        require((title, catalog.value(f"B{i}"), catalog.value(f"D{i}")) ==
                (prior["title"], prior["scenario"], prior["description"]), f"catalog row {i} changed")
        require(db.execute("""SELECT 1 FROM source_references r JOIN source_files f ON f.id=r.source_file_id
                    JOIN import_jobs j ON j.source_file_id=f.id
                    WHERE r.target_type='item' AND r.target_id=? AND r.source_hash=f.file_hash
                    AND r.source_sheet=? AND r.source_cell=? AND r.raw_value=? AND j.id=?""",
                    (prior["id"], reconciled_sources.SCOPE, f"C{i}", raw, reconciled_sources._SCOPE_JOB)).fetchone(),
                "scope has no matching original owner")
        records.append({"kind":"scope", "sheet":reconciled_sources.SCOPE, "code":code,
                        "owner_id":prior["id"], "current":[catalog.at(f"{col}{i}") for col in "BCD"],
                        "accepted":{k:prior[k] for k in ("scenario","code","title","description")},
                        "historical_literal_cell":f"C{i}"})
    policy = book[a.POLICY_SHEET]
    checked = 0
    for stage in packages["lifecycle-knowledge.json"]["data_lifecycle"]["processes"]:
        for row in stage["data_policy_rows"]:
            for field in [row, *row["policies"]]:
                for src in field["sources"]:
                    require(src["sheet"] == policy.title and policy[src["cell"]].value == src["raw_value"],
                            f"policy evidence changed: {src['cell']}")
                    records.append({"kind":"policy", "owner_id":row["id"], "accepted":src,
                                    "current":policy[src["cell"]].value})
                    checked += 1
    require(checked == 756 and len(scopes) == 9, "incomplete field comparison")
    # The capability-first mapping sheet is outside the historical standard job.
    # Compare its keys only; it does not inherit that job's approval.
    worksheet = book[reconciled_sources.STANDARD]
    controls = exports._standard_items_for_workbench(db)[1]
    mapped = exports._mapping_rows_from_sheet(worksheet)
    pairs = set()
    for item in mapped:
        key = item["framework_code"], item["normalized_control_id"]
        control = controls[key]
        require(item["focus_code"] in exports.extract_focus_codes(control["related_capability_focus"]),
                "mapping lacks a corresponding historical control")
        pairs.add((*key, item["focus_code"]))
        records.append({"kind":"mapping", "selected_by_standard_job":False, "owner_id":control["id"],
                        "current_raw":worksheet[item["source"]["cell"]].value,
                        "stored_focus_field":control["related_capability_focus"], **item})
    require(len(mapped) == 2300 and len(pairs) == 2288, "standard comparison coverage changed")
    return {"historical_jobs": jobs, "current_workbook": reg.BOOK_SHA, "historical_workbook_bytes_available": False,
            "scope_rows_verified": len(scopes), "policy_cells_compared_to_accepted_package": checked,
            "scope_note": "9cd68f63 仅批准两条关系。26 项以 6 月补录和验收为凭，不作新增审批。"
                          "现表只在独立候选中按字段和既有裁定核对，不代替旧原件。M40、M55 沿用 OI-189。"}


def apply_repairs(path, book, reports, lifecycle):
    require(path == path.resolve(strict=True) and path.stat().st_nlink == 1 and path.parents[2].name == "candidate"
            and path.parents[4].name.startswith(".sapd-050-") and path.name == BASE.name, "candidate copy required")
    with closing(sqlite3.connect(path.as_uri() + "?mode=rw", uri=True)) as db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("BEGIN IMMEDIATE")
        db.execute("CREATE TEMP TABLE sapd_candidate_050 (path TEXT NOT NULL)")
        db.execute("INSERT INTO sapd_candidate_050 VALUES (?)", (str(path),))
        with db:
            for info in reports["measures"]:
                key = info["item_id"]
                updated = db.execute("""UPDATE knowledge_items SET source_file_id=?,source_hash=?
                           WHERE id=? AND status='active' AND type=? AND source_file_id IS NULL AND source_hash IS NULL""",
                           (reg.SOURCE_ID, reg.BOOK_SHA, key, reg.MEASURE))
                require(updated.rowcount == 1, "missing or already bound item")
                for ref in info["current_references"]:
                    db.execute("""INSERT INTO source_references (id,target_type,target_id,source_file_id,source_hash,
                            source_sheet,source_row,source_column,source_cell,raw_value) VALUES (?,'item',?,?,?,?,?,?,?,?)""",
                            (f"{reg.REGISTER}{key}:{ref['cell']}", key, reg.SOURCE_ID, reg.BOOK_SHA,
                             ref["sheet"], ref["row"], ref["column"], ref["cell"], ref["raw_value"]))
                before = dict(source_file_id=None, source_hash=None, ref_count=0)
                after = {k:v for k,v in info.items() if k not in ("historical_metadata","current_references","stable_ref")}
                db.execute("""INSERT INTO change_logs (id,target_type,target_id,change_type,before_json,after_json)
                               VALUES (?,'item',?,'update',?,?)""",
                           (reg.REGISTER + key, key, json.dumps(before), json.dumps(after, ensure_ascii=False)))
            delta = lifecycle.apply_candidate(db, book) if lifecycle else None
            require(db.in_transaction and not db.execute("PRAGMA foreign_key_check").fetchall(), "transaction or FK error")
            require(db.execute("PRAGMA integrity_check").fetchone()[0] == "ok", "SQLite integrity failure")
            validate_base_export(db)
    return delta


def split_packages(candidate):
    # This generator works exclusively relative to cwd. It receives only the disposable snapshot.
    result = subprocess.run(["node", str(ROOT/"scripts/build_oi149_split_candidate.mjs")], cwd=candidate,
                            capture_output=True, text=True, timeout=120)
    require(result.returncode == 0, f"split packages: {result.stdout} {result.stderr}")
    outputs = candidate / REVIEW.parent / "oi-149-p4-json-split-candidate"
    files = outputs / "public-data"
    target = candidate / PACKAGE_DIR
    generated = r.hashes(files)
    for name in generated:
        require((target / name).is_file(), f"unknown split file {name}")
        shutil.copyfile(files / name, target / name)
    manifest = read(target / "oi149-split-manifest.json")
    for pkg in manifest["sourcePackages"].values():
        require(digest(candidate / pkg["path"]) == pkg["sha256"], "split parent hash changed")
    shutil.rmtree(outputs)
    return json.loads(result.stdout)


def run_exports(root, candidate, db):
    data = candidate / PACKAGE_DIR
    results = {}
    with reconciled_sources.isolated_projection(db, workbook=root / BOOK, review=root / REVIEW, output=data):
        for name, export, kwargs in (
                ("maintenance_export", exports.export_maintenance_knowledge, {"output_path": data/"maintenance-knowledge.json"}),
                ("lifecycle_export", exports.export_lifecycle_knowledge, {"output_path": data/"lifecycle-knowledge.json"}),
                ("full_workbenches", exports.export_frontend_workbenches, {"output_dir": data})):
            result = export(db, **kwargs)
            results[name] = {"count": result["count"], "files": [str(Path(f).relative_to(data)) for f in result["files"]]}
    compare = read(data/"capability-workbench.json")["meta"]["standardMappingValidation"]
    require(compare["uniqueSourcePairs"] == compare["mappedRelations"] == 2288
            and compare["sourceRows"] == 2300 and not any(v for k,v in compare.items()
              if k not in ("uniqueSourcePairs","mappedRelations","sourceRows")), "standard mapping set changed")
    return results, compare


def audit_registry(db):
    return {table: reg.signature([tuple(row) for row in db.execute(f"SELECT * FROM {table} ORDER BY id")])
            for table in ("source_files", "import_jobs")}


def verify_exports(candidate, db, book, baseline_packages, reports, *, raw=False):
    data = candidate / PACKAGE_DIR
    pack = read(data / ROLE_FILES[0])
    measures = unique(pack["security_technical_measures"], lambda row: row["id"], "catalog")
    require(len(measures) == 32, "measure catalog changed")
    for old in baseline_packages[ROLE_FILES[0]]["security_technical_measures"]:
        now = measures[old["id"]]
        for field in ("name", "category", "status", "related_service_ids", "related_scope_ids", "related_capability_focus_ids"):
            require(now[field] == old[field], f"measure changed: {old['name']} {field}")
    source = read(data / EVIDENCE)["evidenceById"]
    for item in reports["measures"]:
        key = item["item_id"]
        expected = [{**v, "source_hash": reg.BOOK_SHA, "source_file_id": reg.SOURCE_ID}
                    for v in item["current_references"]]
        require(source[key] == measures[key]["sources"] == (expected if raw else item["current_references"]), f"wrong or duplicated references {key}")
    for name in ("maintenance/measures.json", "maintenance/sections/measures.json"):
        require({v["id"]: v["name"] for v in read(data / name)["security_technical_measures"]} ==
                {k: v["name"] for k,v in measures.items()}, "split catalog differs")
    services = {name: read(data/name) for name in SERVICE_FILES}
    a.audit_services(book, db, services, defaultdict(list))
    prior = baseline_packages["lifecycle-knowledge.json"]["data_lifecycle"]["processes"]
    current = read(data / "lifecycle-knowledge.json")["data_lifecycle"]["processes"]
    def business(rows):
        return {row["id"]: (row["stage"], row["category"], row["sequence"], row["policies"],
                            [v["id"] for v in row["technical_services"]],
                            [v["id"] for v in row["module_or_measure_items"]])
                for stage in rows for row in stage["data_policy_rows"]}
    require(len(business(current)) == 63 and business(prior) == business(current), "policy fields changed")


def build(root, out, lifecycle):
    original = inputs(root)
    baseline, candidate = out / "baseline", out / "candidate"
    r.snapshot(root, baseline)
    before = r.hashes(baseline)
    require(packet(before) == BASELINE_SET, "baseline differs")
    reports = defaultdict(list)
    packages = {p: read(baseline / PACKAGE_DIR / p) for p in {
        *ROLE_FILES, *SERVICE_FILES, "maintenance/work-functions.json", "lifecycle-knowledge.json", "lifecycle-workbench.json",
    }}
    with closing(load_workbook(root / BOOK, data_only=True, keep_links=False)) as book:
        with closing(a.open_base(baseline / BASE)) as db:
            approvals = a.approval_boundaries(db, original[str(BOOK)])
            r.verify_export_gates(db, out, approvals)
            registry = audit_registry(db)
            checks = compare_fields(db, book, packages, reports["fields"])
            checks["historical_comparison"] = checks050.historical_ledger(
                db, book, out / "historical-fields.jsonl.gz")
            environment = retained.environment_evidence(baseline / PACKAGE_DIR, book)
            r.write_json(out / "environment.json", environment)
            measures = compare_evidence(root, db, book, packages[ROLE_FILES[0]], reports)
            services, service_info = a.audit_services(book, db, packages, reports)
            a.audit_lifecycle(book, db, packages, baseline / PACKAGE_DIR, services, reports)
            roles = a.audit_roles(book, db, packages, root / REVIEW, reports)
            role_objects = {v["stable_ref"]: v for v in a.items(db, "work_role_reference")}
            for info in reports["dictionary"]:
                owner = role_objects[info["role_ref"]]
                info.update(role_record_id=owner["id"], category=owner["category"])
        r.snapshot(baseline, candidate)
        delta = apply_repairs(candidate / BASE, book, reports, lifecycle)
        with closing(a.open_base(candidate / BASE)) as db:
            require(audit_registry(db) == registry, "a job or source file was altered")
            changes_db = retained.verify_database_changes(db, baseline / BASE, lifecycle)
            decisions, _ = r.reviewed_roles.read_decisions(root / REVIEW)
            (candidate / r.REVIEW_PROJECTION).write_bytes(r.reviewed_roles.decision_bytes(decisions))
            identity = r.repair_identity(candidate, db, {**before, str(BASE):digest(candidate/BASE)})
            identity["input_query_sha256"] = before[str(BASE)]
            results, mapping = run_exports(root, candidate, db)
            verify_exports(candidate, db, book, packages, reports, raw=True)
            comparison = retained.retain(root, out, db, reports, results, lifecycle, book, environment)
            with r.read_runtime(candidate), a.BaseKnowledgeQueryService.create(
                    base_database=candidate / BASE, content_asset_db=candidate / r.ASSET,
                    cursor_key=a.api._CONTENT_CURSOR_KEY) as service:
                with reconciled_sources.isolated_projection(
                        db, workbook=root / BOOK, review=root / REVIEW, output=candidate / PACKAGE_DIR):
                    standards = r.check_standards(candidate, baseline, book, db, service, reports)
                split = split_packages(candidate)
                roles["verified_after"] = r.runtime_roles(candidate, reports, identity)
                for item in reports["measures"]:
                    evidence = a.evidence(service, item["stable_ref"])
                    require(evidence and all(v["canonical_ref"] == item["stable_ref"]
                            and v["source_hash"] == reg.BOOK_SHA for v in evidence), "query source evidence mismatch")
            verify_exports(candidate, db, book, packages, reports)
            verified = lifecycle.verify_candidate(db, candidate / PACKAGE_DIR, book) if lifecycle else None
            checks.update(standard_pairs=mapping, approved_jobs_unchanged=True, registry=registry,
                          scoped_exports=results, pre_repair_gates=approvals["gates"], publication_authorized=False)
    after = r.hashes(candidate)
    require(before.keys() <= after.keys() and after[str(r.ASSET)] == before[str(r.ASSET)]
            and after[str(BASE)] == identity["after"]["artifact_db_sha256"], "candidate drift")
    changes = checks050.delta(before, after)
    r.write_json(out / "rollback.json", checks050.rollback_plan(before, changes))
    comparison["standard_batch"] = checks050.standard_batch(baseline/PACKAGE_DIR, candidate/PACKAGE_DIR)
    comparison["database_changes"] = changes_db
    comparison["scope"] = retained.validate_scope(baseline/PACKAGE_DIR, candidate/PACKAGE_DIR, changes, lifecycle)
    comparison["candidate_changes"] = retained.compare_packages(
        baseline/PACKAGE_DIR, candidate/PACKAGE_DIR,
        [str(Path(k).relative_to(PACKAGE_DIR)) for k in changes if Path(k).is_relative_to(PACKAGE_DIR)],
        out/"candidate-differences.jsonl.gz")
    r.write_json(out/"comparison.json", comparison)
    require(inputs(root) == original and r.hashes(baseline) == before, "inputs or rollback changed")
    summary = {"audit": r.BASELINE_NAME, "status": STATUS, "release_ready": False, "publication_authorized": False,
               "inputs_unchanged": True, "user_db_access": False, "asset_db_unchanged": True,
               "baseline_files": len(before), "candidate_files": len(after), "changed_files": len(changes),
               "standards": standards, "roles": roles, "measures": measures, "services":service_info,
               "identity": identity, "exports": {k:len(v["files"]) for k,v in results.items()}, "split": split,
               "environment": {k:v for k,v in environment.items() if k not in ("rows","edges_outside_catalog")},
               "lifecycle": verified, "release_blockers": ["正式替换未授权", "历史工作簿原字节不可用，现表只作隔离等价比对"]}
    for name, obj in (("summary", summary), ("inputs", original), ("changes", changes), ("approvals", checks),
                      ("lifecycle", delta)):
        r.write_json(out / f"{name}.json", obj)
    for key, name in (("dictionary","roles"), ("measures","measures"), ("standards","standards"), ("fields","field-checks")):
        (out / f"{name}.jsonl").write_text("".join(json.dumps(row, ensure_ascii=False) + "\n"
                                                   for row in reports[key]), encoding="utf-8")
    (out / "SHA256SUMS").write_text(r.checksum_text(r.hashes(out)), encoding="utf-8")
    return summary


def verify_run(run):
    stored = r.hashes(run)
    require(stored.pop("SHA256SUMS", None) and (run / "SHA256SUMS").read_text(encoding="utf-8")
            == r.checksum_text(stored), "rehearsal checksum mismatch")
    require(read(run / "summary.json")["status"] == STATUS, "not a completed candidate")
    before = r.hashes(run/"baseline")
    require(packet(before) == BASELINE_SET, "unrecognized baseline")
    return before


def restore(run, out):
    verify_run(run)
    r.snapshot(run / "baseline", out)
    restored = r.hashes(out)
    require(packet(restored) == BASELINE_SET, "rollback mismatch")
    return {"status":"restored_copy_verified", "restored_files":len(restored),
            "all_files_byte_identical":True, "release_ready":False}


def preflight(run, root, copies=()):
    """Recheck evidence on disk. This program never accepts a release authorization."""
    before = verify_run(run)
    baseline, candidate = run / "baseline", run / "candidate"
    summary, approvals = read(run/"summary.json"), read(run/"approvals.json")
    require(summary["publication_authorized"] is False and summary["release_ready"] is False
            and approvals["publication_authorized"] is False, "invalid authorization claim")
    original = inputs(root)
    require(original == read(run/"inputs.json"), "input manifest differs")
    changes = checks050.delta(before, r.hashes(candidate))
    require(changes == read(run/"changes.json") and checks050.rollback_plan(before, changes) ==
            read(run/"rollback.json"), "file delta or backup plan mismatch")
    comparison = read(run/"comparison.json")
    require(checks050.standard_batch(baseline/PACKAGE_DIR, candidate/PACKAGE_DIR) == comparison["standard_batch"],
            "standard batch breakdown differs")
    lifecycle = bool(summary["lifecycle"])
    require(retained.validate_scope(baseline/PACKAGE_DIR, candidate/PACKAGE_DIR, changes, lifecycle) ==
            comparison["scope"], "candidate file scope mismatch")
    with closing(a.open_base(baseline/BASE)) as old, closing(a.open_base(candidate/BASE)) as db:
        require(audit_registry(old) == audit_registry(db) == approvals["registry"], "approval registry changed")
        validate_base_export(db)
        require(reconciled_sources.registered_candidate(db), "unmarked candidate")
        try:
            reconciled_sources.candidate_input(db, output=candidate/PACKAGE_DIR)
        except ValueError as exc:
            require("isolated workbook comparison required" in str(exc), "unexpected export guard")
        else:
            raise ValueError("candidate escaped ordinary export guard")
        require(retained.verify_database_changes(db, baseline/BASE, lifecycle) == comparison["database_changes"],
                "database delta differs")
        jobs = reconciled_sources.verify_sheet_jobs(old)
        historical = checks050.historical_copies(jobs, copies)
        packages = {name:read(baseline/PACKAGE_DIR/name) for name in (ROLE_FILES[0], retained.LC)}
        with closing(load_workbook(root/BOOK, data_only=True, keep_links=False)) as book:
            fields = []
            require(all(approvals[k] == v for k,v in compare_fields(old, book, packages, fields).items()),
                    "source comparison changed")
            with (run/"field-checks.jsonl").open(encoding="utf-8") as stream:
                require(fields == [json.loads(line) for line in stream], "compared fields differ")
            require(checks050.historical_ledger(old, book, run/"historical-fields.jsonl.gz", verify=True)
                    == approvals["historical_comparison"], "historical observations differ")
    require(inputs(root) == original, "input drift during preflight")
    blockers = ["REPLACEMENT_NOT_AUTHORIZED", "ISOLATED_CANDIDATE_ONLY"]
    if historical["missing_sha256"]:
        blockers.append("HISTORICAL_WORKBOOKS_MISSING")
    return {"status":"publication_blocked", "publication_authorized":False, "release_ready":False,
            "evidence_verified":True, "blockers":blockers, "historical":historical,
            "backup_files":len(before), "changed_files":len(changes), "fields_checked":len(fields),
            "approval_registry_unchanged":True, "writes":0}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--restore", type=Path)
    source.add_argument("--preflight", type=Path, help="verify an isolated run read-only, exit 2 if blocked")
    parser.add_argument("--source-root", type=Path)
    parser.add_argument("--historical-copy", action="append", type=Path, default=[])
    parser.add_argument("--output", type=Path)
    parser.add_argument("--with-lifecycle", action="store_true")
    args = parser.parse_args(argv)
    try:
        require(not (args.restore and args.source_root), "restore has no source root")
        root = (args.restore or args.source_root or ROOT).resolve(strict=True)
        if args.preflight:
            require(not args.output and not args.with_lifecycle, "read-only preflight does not accept output")
            result = preflight(args.preflight.resolve(strict=True), root, args.historical_copy)
            print(json.dumps(result, ensure_ascii=False, indent=2))
            return 2
        require(args.output and not args.historical_copy, "output required; historical copies only for preflight")
        target = args.output.resolve()
        require(not args.output.is_symlink() and not target.exists(), "fresh destination required")
        require(not any(target.is_relative_to(d / prefix) for d in (root, ROOT)
                        for prefix in ("data", PACKAGE_DIR, ".git")), "protected destination")
        require(not args.restore or (not args.with_lifecycle and not target.is_relative_to(root)), "invalid restore")
        lifecycle = None
        if args.with_lifecycle:
            from scripts import repair_lifecycle_050 as lifecycle
        target.parent.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=target.parent, prefix=".sapd-050-") as tmp:
            out = Path(tmp) / "result"
            out.mkdir(mode=0o700)
            result = restore(root, out) if args.restore else build(root, out, lifecycle)
            require(not target.exists() and not target.is_symlink(), "output collision")
            out.rename(target)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0
    except (ImportError, ValueError, KeyError, TypeError, IndexError, OSError, sqlite3.Error, RuntimeError,
            subprocess.SubprocessError, BadZipFile) as exc:
        print(json.dumps({"status":"failed","release_ready":False,"error":str(exc)}, ensure_ascii=False),file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
