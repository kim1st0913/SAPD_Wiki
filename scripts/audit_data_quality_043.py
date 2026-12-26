#!/usr/bin/env python3
"""Reconcile the local 0.4.3 D batch. No imports, exports or user-state access."""

from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from contextlib import closing
import csv
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import sys
from tempfile import TemporaryDirectory
from zipfile import BadZipFile

from openpyxl import load_workbook
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from sapd_wiki import api_server as api
from sapd_wiki.candidates import normalize_text as norm
from sapd_wiki.capability_maintenance_projection import _projection_id
from sapd_wiki.exports import _related_capability_focus_codes
from sapd_wiki.import_publication import validate_approved_job, validate_base_export
from sapd_wiki.local_mcp.base_query_service import BaseKnowledgeQueryService
from sapd_wiki.maintenance_evidence import _DICTIONARY_TYPES, resolve_maintenance_ref
from sapd_wiki.parsers import parse_csf_2_sheet, parse_debao_level3_sheet
from sapd_wiki.transformers import is_blank_or_placeholder

PACKAGE_DIR = Path("frontend/capability-browser/public/data")
BOOK = Path("data/raw-samples/wiki sample.xlsx")
BASE = Path("data/database/sapd_wiki.sqlite3")
MANIFEST = BASE.with_name("base-manifest.json")
REVIEW = Path("data/exports/worker-verify/sheet-review-2-2-gartner-to-work-function-candidates.csv")
SERVICE = "security_technical_service"
MEASURE = "security_technical_measure"
SERVICE_SHEET = "安全能力-安全技术服务"
STAGE_SHEET = "LC-DT 数据生命周期"
POLICY_SHEET = "LC-DT 安全技术服务、模块、策略映射表"
ENV_SHEET = "作用域-安全技术服务-安全技术模块映射"
ROLE_FILES = ("maintenance-knowledge.json", "maintenance/references.json", "maintenance/sections/references.json")
SERVICE_FILES = ("maintenance-knowledge.json", "maintenance/services.json", "maintenance/sections/services.json")
GAPS = {
    "mlps-level-3": ("mlps-level-3", "GB-T-22239-2019-L3", "standard_control", "", 113),
    "csf-core": ("nist-csf-2", "NIST-CSF-2.0", "standard_control", "core", 106),
    "csf-tiers": ("nist-csf-2", "NIST-CSF-2.0", "standard_tier", "tiers", 4),
}
WATERMARK_GAPS = {
    "DT-04": {"I-DI&T-PD.DP-01": "M40"},
    "DT-05": {"I-AP&T-PD.DP-01": "M55", "I-OS&T-PD.DP-01": "M55"},
}


def require(condition, detail):
    if not condition:
        raise ValueError(detail)


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def unique(rows, key, label):
    """Reject ambiguity even if identical rows were repeated."""
    result = {}
    for row in rows:
        k = key(row)
        require(k and k not in result, f"{label}: blank or duplicate key {k!r}")
        result[k] = row
    return result


def open_base(path):
    require(path.name == BASE.name and not path.is_symlink(), "expected the base knowledge database")
    require(not any(Path(str(path) + suffix).exists() for suffix in ("-wal", "-journal")),
            "active database sidecar, immutable snapshot required")
    db = sqlite3.connect(path.resolve(strict=True).as_uri() + "?mode=ro&immutable=1", uri=True)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA query_only=ON")
    require(db.execute("PRAGMA query_only").fetchone()[0] == 1, "read-only connection required")
    return db


class Cells:
    """Only explicitly merged cells inherit a value, never an unrelated blank."""

    def __init__(self, sheet):
        self.sheet = sheet
        self.ranges = {}
        for span in sheet.merged_cells.ranges:
            for row, col in span.cells:
                key = f"{get_column_letter(col)}{row}"
                require(key not in self.ranges, f"overlapping merges: {sheet.title}!{key}")
                self.ranges[key] = str(span)

    def at(self, cell):
        span = self.ranges.get(cell, cell)
        anchor = span.split(":")[0]
        return {"cell": cell, "range": span, "anchor": anchor, "raw": self.sheet[anchor].value}

    def value(self, cell):
        return norm(self.at(cell)["raw"])


def items(db, kind):
    return db.execute("SELECT * FROM knowledge_items WHERE type=? AND status='active' ORDER BY id", (kind,))


def item_sources(db, kind, sheet):
    result = defaultdict(list)
    for row in db.execute("""
        SELECT DISTINCT k.id, r.source_cell AS cell, r.raw_value, f.file_hash
        FROM knowledge_items k JOIN source_references r ON r.target_type='item' AND r.target_id=k.id
        JOIN source_files f ON f.id=r.source_file_id AND f.file_hash=r.source_hash
        WHERE k.type=? AND k.status='active' AND r.source_sheet=?
        ORDER BY k.id,cell,f.file_hash,r.raw_value
    """, (kind, sheet)):
        result[row["id"]].append({k: row[k] for k in ("cell", "raw_value", "file_hash")})
    return result


def evidence(service, ref):
    return service.get_source_evidence(
        ref, request=api._content_request_context(), include_excerpt=False, limit=8,
    ).to_dict()["data"]["items"]


def standard_cells(cells, row, tab):
    columns = {"mlps-level-3": "BCDEG", "csf-core": "BCDEF", "csf-tiers": "BCD"}[tab]
    coords = [cells.at(f"{col}{row}") for col in columns]
    values = [norm(c["raw"]) for c in coords]
    if tab != "csf-tiers":
        values[-1] = _related_capability_focus_codes(values[-1])
    return coords, tuple(values)


def standard_values(item, tab, md):
    if tab == "csf-tiers":
        return tuple(norm(md[k]) for k in ("tier", "cybersecurity_risk_governance", "cybersecurity_risk_management"))
    fields = ("level", "requirement_group", "control_group") if tab == "mlps-level-3" else (
        "function", "category", "category_id")
    return (*(norm(md[k]) for k in fields), norm(item["description"]),
            _related_capability_focus_codes(md.get("related_capability_focus")))


def standard_candidates(book, db):
    """Independent three-way check. Neither the projection index nor a title is an identity."""
    owners = defaultdict(list)
    for kind in ("standard_control", "standard_tier"):
        for item in items(db, kind):
            md = json.loads(item["metadata_json"])
            original = md.get("original_control_id" if kind == "standard_control" else "original_tier_id")
            owners[kind, md["framework_code"], norm(original)].append((item, md))
    result = defaultdict(dict)
    for parser in (parse_debao_level3_sheet, parse_csf_2_sheet):
        parsed = parser(book)
        require(not parsed.validations, f"{parser.__name__}: source parse warnings")
        ws = Cells(book[parsed.objects[0].sources[0].sheet])
        for candidate in parsed.objects:
            if candidate.type == "standard_framework":
                continue
            meta = candidate.metadata
            tab = {"core": "csf-core", "tiers": "csf-tiers", "": "mlps-level-3"}[meta.get("standard_section", "")]
            _, fw, kind, section, _ = GAPS[tab]
            orig = meta["original_tier_id" if kind == "standard_tier" else "original_control_id"]
            key = (kind, fw, orig)
            require(len(owners[key]) == 1, f"{key}: expected exactly one active owner")
            item, md = owners[key][0]
            require(md.get("standard_section", "") == section and item["code"] == candidate.code
                    and norm(item["title"]) == norm(candidate.title), f"{key}: identity mismatch")
            # The CSF tier header is shared. Only the tier body's source is a row anchor.
            src = candidate.sources[-1]
            coords, fields = standard_cells(ws, src.row, tab)
            require(fields == standard_values(item, tab, md), f"{key}: Excel vs database field drift")
            require(fields not in result[tab], f"{key}: ambiguous source row")
            result[tab][fields] = {
                "kind": kind, "framework_code": fw, "section": section, "original_id": orig,
                "candidate_ref": item["stable_ref"], "database_id": item["id"], "title": item["title"],
                "database_source_sha256": item["source_hash"], "sheet": src.sheet, "cell": src.cell,
                "current_cells": coords,
            }
    return result


def audit_standards(book, db, service, reports):
    candidates = standard_candidates(book, db)
    index = api.read_data_package("standards-index")
    require(index.get("data_state") == "ready" and len(index["frameworks"]) == 7, "standard index incomplete")
    totals, seen, resolved = {}, set(), set()
    for framework in index["frameworks"]:
        fid = framework["id"]
        tables = api._standard_detail_payloads(framework)
        require(len(tables) == len(framework.get("tabs") or [framework]), f"{fid}: missing split table")
        for table in tables:
            tab = table.get("id") or fid
            require(tab not in totals and table.get("data_state") == "ready"
                    and table["generated_at"] == index["generated_at"] and table["frameworkCode"] == framework["frameworkCode"]
                    and table.get("frameworkId", fid) == fid and len(table["rows"]) == table["totalRows"] > 0,
                    f"{fid}/{tab}: duplicate, stale or partial table")
            if tab in GAPS:
                expected_fid, expected_fw, *_ = GAPS[tab]
                require((fid, framework["frameworkCode"]) == (expected_fid, expected_fw), f"framework drift {tab}")
            count = 0
            row_ids = set()
            for pos, row in enumerate(table["rows"]):
                rid = str(row.get("id") or f"{fid}:{tab}:{pos}")
                target = f"standard_control:{fid}:{tab}:{rid}"
                require(rid not in row_ids, f"duplicate target {target}")
                row_ids.add(rid)
                actual = resolve_maintenance_ref(target, service=service, standards=index, read_tables=lambda _: tables)
                if tab not in GAPS:
                    require(actual, f"{target}: new unresolved row")
                    resolved.add(actual)
                    count += 1
                    continue
                fields = tuple(row[k] for k in table["columns"])
                match = candidates[tab].get(fields)
                require(match and match["candidate_ref"] not in seen, f"{target}: missing/duplicate candidate")
                ref = match["candidate_ref"]
                seen.add(ref)
                require(not actual, f"{target}: live mapping changed, review the 0.4.3 baseline")
                sources = [v for v in evidence(service, ref) if v.get("canonical_ref") == ref
                           and v.get("source_sheet") == match["sheet"] and v.get("source_cell") == match["cell"]
                           and v.get("source_hash") == match["database_source_sha256"]]
                require(len(sources) == 1, f"{target}: expected one exact historical source")
                reports["standards"].append({
                    **match, "framework": fid, "table": tab, "projection_row": pos, "target_ref": target,
                    "resolved_ref": actual, "evidence_ref": sources[0]["evidence_ref"],
                    "action": "沿用已确认的标准原文和关注点映射。补维护页来源定位时保留原始编号，按框架、表、对象类型和编号解析，禁止按行号或标题回填。",
                })
            totals[tab] = {"rows": len(row_ids), "resolved": count}
    require(len(totals) == 10 and sum(t["rows"] for t in totals.values()) == index["stats"]["controls"] == 4893
            and len(resolved) == 3202 and all(len(candidates[t]) == totals[t]["rows"] == v[-1] for t, v in GAPS.items()),
            "standards coverage drift")
    return {"frameworks": 7, "rows": sum(t["rows"] for t in totals.values()), "tables": totals,
            "resolved": sum(t["resolved"] for t in totals.values()), "distinct_resolved_owners": len(resolved),
            "unresolved": len(reports["standards"]), "cross_checked_candidates": len(seen)}


def dictionary_ids(service):
    stats = {}
    for kind in sorted(_DICTIONARY_TYPES):
        records = service.repository.list_base_objects(object_types=(kind,), active_only=True)
        for item in records:
            target = f"base:{kind}:{_projection_id(item)}"
            ref = resolve_maintenance_ref(target, service=service, standards={}, read_tables=lambda _: [])
            require(ref and ref == item["canonical_ref"], f"dictionary identity drift: {target}")
        stats[kind] = len(records)
    require(len(stats) == 16 and sum(stats.values()) == 799, "dictionary scope drift")
    return {"resolved": sum(stats.values()), "types": stats}


def service_code(raw):
    bits = norm(raw).split(maxsplit=1)
    require(len(bits) == 2, f"invalid service entry {raw!r}")
    return tuple(bits)


def audit_services(book, db, packages, reports):
    cells = Cells(book[SERVICE_SHEET])
    require(cells.at("G2")["range"] == "G2:M2" and cells.value("G2") == "安全技术服务"
            and all(cells.value(f"{c}3") for c in "GHIJKLM")
            and not any("定义" in norm(c.value) for row in cells.sheet.iter_rows(min_row=2, max_row=3) for c in row),
            "service heading or definition contract changed")
    stored = unique(items(db, SERVICE), lambda r: r["code"], "service owners")
    sources = item_sources(db, SERVICE, SERVICE_SHEET)
    by_focus = defaultdict(list)
    for relation in db.execute("""
        SELECT r.source_item_id, t.code FROM knowledge_relations r JOIN knowledge_items t ON t.id=r.target_item_id
        WHERE r.relation_type='supports_focus' AND t.type='capability_focus' AND t.status='active'
    """):
        by_focus[relation[0]].append(relation[1])
    projected = [unique((v["service"] for v in packages[p]["security_technical_services"]),
                        lambda x: x["id"], p) for p in SERVICE_FILES]
    require(all(set(p) == {item["id"] for item in stored.values()} for p in projected), "service package coverage drift")
    seen = set()
    for row in cells.sheet.iter_rows(min_row=4, min_col=7, max_col=13):
        for c in row:
            if is_blank_or_placeholder(c.value):
                continue
            code, title = service_code(c.value)
            require(code in stored and code not in seen, f"{c.coordinate}: ambiguous or missing service code {code}")
            seen.add(code)
            obj = stored[code]
            sid = obj["id"]
            variants = sources[sid]
            require(obj["title"] == title and not norm(obj["description"]) and {r["cell"] for r in variants} == {c.coordinate}
                    and any(norm(r["raw_value"]) == norm(c.value) for r in variants), f"{code}: service source drift")
            for projection in projected:
                p = projection[sid]
                require((p["type"], p["code"], p["title"]) == (SERVICE, code, title)
                        and not any(norm(p.get(k)) for k in ("description", "definition", "summary")),
                        f"{code}: changed service identity/definition")
            require(by_focus[sid] == [cells.value(f"E{c.row}")], f"{code}: focus anchor changed")
            span = cells.at(c.coordinate)
            last = cells.sheet[span["range"].split(":")[-1]].row
            reports["services"].append({
                "id": sid, "code": code, "title": title, "canonical_ref": obj["stable_ref"], "sheet": SERVICE_SHEET,
                **span, "context_focus_codes": [cells.value(f"E{i}") for i in range(c.row, last + 1)],
                "formal_focus_codes": by_focus[sid], "historical_evidence": variants,
                "historical_variants": sorted({r["raw_value"] for r in variants if norm(r["raw_value"]) != norm(c.value)}),
                "database_description": obj["description"], "package_description": projected[0][sid]["description"],
                "action": "沿用权威编号和名称，独立定义缺失时如实提示。按 OI-187 保留明确的关注点关联，合并覆盖行不自动生成关系。",
            })
    require(seen == set(stored) and len(seen) == 160, "source service coverage changed")
    return stored, {"independent_definitions_missing": len(seen),
                    "historical_name_variants": sum(bool(r["historical_variants"]) for r in reports["services"]),
                    "merged_cells": sum(r["cell"] != r["range"] for r in reports["services"]),
                    "multirow_cells": sum(len(r["context_focus_codes"]) > 1 for r in reports["services"])}


def source_services(value, services, label):
    records = unique((service_code(v) for v in str(value or "").splitlines() if v.strip()),
                     lambda x: x[0], label)
    for code, title in records.values():
        require(code in services and services[code]["title"] == title, f"{label}: unknown code/title {code}")
    return set(records)


def projected_services(objects, services, label):
    by_id = unique(objects, lambda obj: obj["id"], label)
    for sid, obj in by_id.items():
        code = obj["code"]
        require(code in services and obj["type"] == SERVICE and services[code]["id"] == sid
                and obj["title"] == services[code]["title"], f"{label}: invalid service {code}/{sid}")
    return {obj["code"] for obj in objects}


def relation_owners(db):
    result = defaultdict(dict)
    for r in db.execute("""
        SELECT t.id AS stage_id, s.code, r.id, r.stable_ref, r.import_job_id, f.file_hash,
               r.source_file_id, j.status, j.summary_json, r.metadata_json
        FROM knowledge_relations r JOIN knowledge_items s ON s.id=r.source_item_id
        JOIN knowledge_items t ON t.id=r.target_item_id JOIN source_files f ON f.id=r.source_file_id
        JOIN import_jobs j ON j.id=r.import_job_id AND j.source_file_id=r.source_file_id
        WHERE r.relation_type='maps_to_lifecycle' AND t.type='lifecycle_process' AND t.code LIKE 'DT-%'
          AND s.type='security_technical_service' AND t.status='active' AND s.status='active'
    """):
        group = result[r["stage_id"]]
        require(r["code"] not in group and r["status"] == "approved"
                and {STAGE_SHEET, POLICY_SHEET} <= set(json.loads(r["summary_json"])["selected_sheets"]),
                f"ambiguous or unapproved lifecycle relation {r['id']}")
        group[r["code"]] = r
    return result


def stage_codes(payload, sid, services):
    edges = [r for r in payload["relations"] if r["sourceId"] == sid and r["type"] == "maps_to_service"]
    require(all(e["targetType"] == SERVICE and e["sourceType"] == "lifecycle_stage" for e in edges),
            f"{sid}: invalid service edge type")
    return projected_services([payload["objects"][SERVICE][r["targetId"]] for r in edges], services, sid)


def audit_lifecycle(book, db, packages, data_dir, services, reports):
    stage_sheet, policy_sheet = Cells(book[STAGE_SHEET]), Cells(book[POLICY_SHEET])
    stage_names = unique((c for c in stage_sheet.sheet["C"][3:] if c.value), lambda c: norm(c.value), STAGE_SHEET)
    stages = unique(packages["lifecycle-knowledge.json"]["data_lifecycle"]["processes"],
                    lambda s: s["code"], "stage code")
    wb = packages["lifecycle-workbench.json"]
    relation_index = relation_owners(db)
    summary = {}
    observed_rows = set()
    require(set(stages) == {f"DT-{n:02}" for n in range(1, 8)} and len(stage_names) == len(stages)
            and {s["id"] for s in stages.values()} == set(relation_index), "invalid lifecycle stage set")
    for stage_code, stage in sorted(stages.items()):
        sid, title = stage["id"], stage["title"]
        record = db.execute("SELECT * FROM knowledge_items WHERE id=? AND status='active' AND type='lifecycle_process'",
                            (sid,)).fetchone()
        source_row = stage_names[title].row
        span = stage_sheet.at(f"H{source_row}")
        require(record and record["code"] == stage_code and record["title"] == title
                and stage_sheet.value(f"B{source_row}") == str(int(stage_code[-2:]))
                and stage_sheet.at(f"C{source_row}")["range"].replace("C", "H") == span["range"],
                f"wrong stage merge or identity: {stage_code}")
        raw_stage = source_services(span["raw"], services, span["cell"])
        package_stage = projected_services(stage["technical_services"], services, stage_code)
        stage_owner = wb["objects"]["lifecycle_stage"][sid]
        split = read(data_dir / "lifecycle/projections" / f"{sid}.json")
        require(package_stage == set(relation_index[sid]) == stage_codes(wb, sid, services)
                == stage_codes(split, sid, services) and split["selected"]["id"] == sid
                and stage_owner["code"] == stage_code and stage_owner["dataPolicyRows"] == stage["data_policy_rows"],
                f"{stage_code}: stage/workbench projection mismatch")
        raw_policy, package_policy = set(), set()
        coords = {}
        for row in stage["data_policy_rows"]:
            pos = int(row["id"].rsplit(":", 1)[-1])
            cell = policy_sheet.at(f"M{pos}")
            b = policy_sheet.at(f"B{pos}")
            require(pos not in observed_rows and row["id"] == f"data-policy:{title}:{pos}" and row["stage"] == title
                    and str(b["raw"]).splitlines()[0].strip() == title
                    and policy_sheet.value(f"C{pos}") == row["category"] and policy_sheet.value(f"D{pos}") == row["sequence"],
                    f"{row['id']}: mismatched stage/category/sequence")
            observed_rows.add(pos)
            here = source_services(cell["raw"], services, cell["cell"])
            projected = projected_services(row["technical_services"], services, row["id"])
            require(here == projected, f"{row['id']}: changed service list")
            raw_policy.update(here)
            package_policy.update(projected)
            coords[cell["cell"]] = (cell, b, row)
            reports["lifecycle-cells"].append({
                "stage_code": stage_code, "stage_id": sid, "stage_cell": span["range"], "policy_row": row["id"],
                "policy_stage_range": b["range"], "category": row["category"], "sequence": row["sequence"],
                "sheet": POLICY_SHEET, **cell, "codes": sorted(here), "service_ids": sorted(services[c]["id"] for c in here),
            })
        expected = WATERMARK_GAPS.get(stage_code, {})
        require(raw_stage == raw_policy == package_policy and package_stage - package_policy == set(expected)
                and not package_policy - package_stage, f"{stage_code}: unexpected scope difference")
        for code in sorted(expected):
            relation = relation_index[sid][code]
            cell, b, row = coords[expected[code]]
            meta = json.loads(relation["metadata_json"])
            history = [dict(v) for v in db.execute("""
                SELECT DISTINCT source_sheet,source_cell,raw_value,source_hash FROM source_references
                WHERE target_type='relation' AND target_id=? AND source_file_id=? AND source_hash=?
                ORDER BY source_sheet,source_cell
            """, (relation["id"], relation["source_file_id"], relation["file_hash"]))]
            require({(h["source_sheet"], h["source_cell"]) for h in history}
                    == {(STAGE_SHEET, span["cell"]), (POLICY_SHEET, cell["cell"])}
                    and all(service_code(h["raw_value"]) == (code, services[code]["title"]) for h in history)
                    and row["category"] == meta["strategy_category"] == "水印" and meta["policy_sequence"] == row["sequence"],
                    f"{stage_code}/{code}: missing historical relation evidence")
            reports["lifecycle"].append({
                "stage": stage_code, "stage_id": sid, "stage_title": title, "service_code": code,
                "service_id": services[code]["id"], "service_title": services[code]["title"],
                "relation_ref": relation["stable_ref"], "approved_job": relation["import_job_id"],
                "relation_sources": history, "current_stage": span, "current_policy": cell, "policy_row_id": row["id"],
                "policy_stage_range": b["range"], "current_policy_codes": [p["code"] for p in row["policies"]],
                "action": "沿用 OI-189 已验收的策略行范围，不补写策略。阶段包仍沿用旧版正式关系，核查阶段来源版本和关系变更审批，不自动删除关系。",
            })
        summary[stage_code] = {
            "excel_stage": len(raw_stage), "excel_policy": len(raw_policy), "database_stage": len(relation_index[sid]),
            "package_stage": len(package_stage), "package_policy": len(package_policy),
            "stage_only": sorted(package_stage - package_policy), "policy_only": sorted(package_policy - package_stage),
            "stage_range": span["range"], "policy_rows": len(coords),
        }
    require(observed_rows == {c.row for c in policy_sheet.sheet["D"][5:] if c.value} and len(observed_rows) == 63,
            "incomplete policy row coverage")
    return summary


def confirmed_candidates(csv_row):
    key = csv_row["gartner_role_id"]
    require(csv_row["review_status"] == csv_row["confidence_or_rule"] == "user_confirmed"
            and csv_row["candidate_quality"] == "user_confirmed_mapping", f"{key}: missing confirmation")
    pairs = [norm(s).split(maxsplit=1) for s in re.split("[；;]", csv_row["candidate_work_functions"]) if norm(s)]
    require(all(len(v) == 2 for v in pairs) and len(pairs) == int(csv_row["candidate_count"])
            and len({v[0] for v in pairs}) == len(pairs), f"{key}: malformed or duplicate reviewed codes")
    return pairs


def audit_roles(book, db, packages, review_path, reports):
    with review_path.open(encoding="utf-8-sig", newline="") as f:
        decisions = unique(csv.DictReader(f), lambda r: r["gartner_role_id"], "Gartner decisions")
    functions = unique(items(db, "work_function"), lambda r: r["code"], "work function owners")
    roles = unique(items(db, "work_role_reference"), lambda r: r["id"], "Gartner owners")
    dictionary = unique((fn for layer in packages["maintenance/work-functions.json"]["work_function_layers"]
                         for group in layer["groups"] for fn in group["functions"]), lambda f: str(f["code"]), "functions")
    role_cells, fn_cells = Cells(book["gartner工作岗位参考"]), Cells(book["安全工作职能清单"])
    fn_rows = unique((c for c in fn_cells.sheet["D"][2:] if c.value), lambda c: norm(c.value), "work function source")
    counts = {}
    for filename in ROLE_FILES:
        role_rows = packages[filename]["gartner_roles"]
        projected = unique(role_rows, lambda r: r["gartner_role_candidate_id"], filename)
        require(set(projected) == set(decisions) and len(roles) == len(decisions) == 28, f"{filename}: role set drift")
        count = 0
        for i, row in enumerate(role_rows):
            key, rid = row["gartner_role_candidate_id"], row["id"]
            owner, decision = roles[rid], decisions[key]
            role_row = int(key.split("-")[-1])
            require(owner["title"] == row["title"] == norm(decision["gartner_role_name"]) == role_cells.value(f"C{role_row}")
                    and owner["category"] == row["category"] == norm(decision["gartner_role_category"]) == role_cells.value(f"B{role_row}")
                    and row["review_status"] == "待复核" and row["candidate_quality"] == "user_confirmed_mapping"
                    and row["confidence_or_rule"] == "user_confirmed", f"{filename}/{key}: role/status drift")
            reviewed = confirmed_candidates(decision)
            require(len(reviewed) == row["candidate_count"] == len(row["candidate_work_functions"]),
                    f"{filename}/{key}: wrong mapping count")
            for j, ((code, title), projected_fn) in enumerate(zip(reviewed, row["candidate_work_functions"], strict=True)):
                official, fn = functions[code], dictionary[code]
                fn_row = fn_rows[code].row
                require(official["id"] == fn["id"] and fn["title"] == official["title"] == title
                        == fn_cells.value(f"E{fn_row}") == projected_fn["title"] and projected_fn["code"] == code
                        and projected_fn["id"] == f"work-function-candidate:{code}" and projected_fn["status"] == "待复核"
                        and projected_fn["type"] == "work_function", f"{filename}/{key}: function identity drift {code}")
                reports["dictionary"].append({
                    "file": filename, "json_path": f"$.gartner_roles[{i}].candidate_work_functions[{j}]",
                    "role_id": key, "role_ref": owner["stable_ref"], "role_title": row["title"], "role_cell": f"C{role_row}",
                    "role_category_range": role_cells.at(f"B{role_row}")["range"], "function_cell": f"E{fn_row}",
                    "function_code": code, "function_title": title, "projected_id": projected_fn["id"],
                    "expected_id": official["id"], "expected_ref": official["stable_ref"],
                    "role_status": row["review_status"], "function_status": projected_fn["status"],
                    "reviewed_status": decision["review_status"], "expected_status": "已确认",
                    "issue": "pending_candidate_reference_id",
                    "action": "沿用 OI-038 已确认的 46 对映射，修复三份导出和动态维护投影的正式职能 ID、状态及页面关联。保留候选字段名，不自动建立物理关系。",
                })
                count += 1
        counts[filename] = count
    distinct = {(r["role_id"], r["function_code"]) for r in reports["dictionary"]}
    require(len(distinct) == 46 and set(counts.values()) == {46}, "reviewed pairs changed")
    return {"roles": len(decisions), "distinct_role_function_pairs": len(distinct),
            "distinct_functions": len({v[1] for v in distinct}), "occurrences": sum(counts.values()), "by_file": counts}


def measure_gaps(book, db, service, packages, reports):
    cells = Cells(book[ENV_SHEET])
    active = unique(items(db, MEASURE), lambda r: r["title"], "measure owners")
    projected = unique(packages["maintenance/measures.json"]["security_technical_measures"],
                       lambda r: r["name"], "measure projection")
    require(set(projected) == set(active) and len(active) == 32, "measure catalogue drift")
    unbound = list(db.execute("""
        SELECT k.* FROM knowledge_items k LEFT JOIN source_files f ON k.source_file_id=f.id
        WHERE k.status='active' AND (f.id IS NULL OR k.source_hash IS NOT f.file_hash)
        ORDER BY k.id
    """))
    require(len(unbound) == 26, "source ownership changed, review the base publication gate")
    historical, matches = 0, 0
    for row in unbound:
        metadata = json.loads(row["metadata_json"])
        require(row["type"] == MEASURE and row["source_file_id"] is None and row["source_hash"] is None
                and metadata["source_kind"] == "scope_service_module_mapping"
                and not db.execute("SELECT 1 FROM source_references WHERE target_type='item' AND target_id=?",
                                   (row["id"],)).fetchone() and not evidence(service, row["stable_ref"]),
                f"{row['id']}: unexpected ownership drift")
        locations = []
        for src in metadata["sources"]:
            if src["sheet"] != ENV_SHEET or not src["cell"].startswith("G"):
                continue
            current = cells.at(src["cell"])
            locations.append({"historical_value": src["raw_value"], "current_location": current,
                              "text_matches": norm(src["raw_value"]) == norm(current["raw"])})
        require(locations, f"{row['id']}: no legacy G cells")
        historical += len(locations)
        matches += sum(v["text_matches"] for v in locations)
        reports["measures"].append({
            "database_id": row["id"], "projection_id": projected[row["title"]]["id"], "canonical_ref": row["stable_ref"],
            "title": row["title"], "source_sheet": ENV_SHEET, "source_file_id": None, "source_hash": None,
            "formal_item_evidence": 0, "legacy_locations": locations,
            "current_title_candidates": [cells.at(c.coordinate)["range"] for c in cells.sheet["G"]
                                         if norm(c.value) == row["title"]],
            "action": "沿用 OI-098、OI-174 的 32 项多来源目录。逐项核实环境、对象、作用域和服务上下文，审批后补来源。旧坐标和同名候选均不能直接绑定。",
        })
    return {"active": len(active), "missing_owner_and_item_evidence": len(unbound),
            "metadata_G_locations": historical, "current_text_at_old_location": matches}


def approval_boundaries(db, workbook_sha):
    from sapd_wiki import exports

    jobs = []
    for j in db.execute("""SELECT j.id,j.status,j.summary_json,f.file_hash FROM import_jobs j
                           JOIN source_files f ON f.id=j.source_file_id ORDER BY j.id"""):
        summary = json.loads(j["summary_json"] or "{}")
        if j["status"] == "approved":
            validate_approved_job(db, j["id"])
        jobs.append({"job": j["id"], "status": j["status"], "sha256": j["file_hash"],
                     "sheets": summary.get("selected_sheets", []),
                     "review_digest": bool(summary.get("approval_summary", {}).get("review_digest"))})
    current = [j for j in jobs if j["sha256"] == workbook_sha and j["status"] == "approved"]
    require(len(current) == 1 and current[0]["sheets"] == [ENV_SHEET],
            "unrecognized workbook version or approved sheet scope changed")
    scopes = {
        "standards": (("standard_control", "standard_tier"), ()),
        "services_only": ((SERVICE,), ()),
        "services_and_supports_focus": ((SERVICE,), ("supports_focus",)),
        "roles_and_functions_only": (("work_function", "work_role_reference"), ()),
        "lifecycle_process_and_mappings": (("lifecycle_process",), ("maps_to_lifecycle",)),
        "maintenance_export": (exports.SOURCE_PAGE_ITEM_TYPES, exports.SOURCE_PAGE_RELATION_TYPES),
        "lifecycle_export": (exports.LIFECYCLE_ITEM_TYPES + exports.SERVICE_MODULE_INDEX_ITEM_TYPES,
                             exports.LIFECYCLE_RELATION_TYPES + exports.SERVICE_MODULE_INDEX_RELATION_TYPES),
        "full_workbenches": (None, None),
    }
    gates = {}
    for name, (item_types, relation_types) in scopes.items():
        try:
            job_ids = validate_base_export(db, item_types=item_types, relation_types=relation_types)
            gates[name] = {"status": "passed_read_only_preflight", "jobs": sorted(job_ids)}
        except ValueError as exc:
            if not re.fullmatch(r"IMPORT_PUBLICATION_BLOCKED: security_technical_measure:[a-f0-9]+ \(missing source or hash mismatch\)", str(exc)):
                raise
            gates[name] = {"status": "blocked", "first_error": str(exc)}
    blocked = [k for k, v in gates.items() if v["status"] == "blocked"]
    require(set(blocked) == {"maintenance_export", "lifecycle_export", "full_workbenches"},
            "publication scope changed")
    return {"jobs": jobs, "gates": gates, "current_workbook_approved_jobs": current, "blocked": blocked,
            "automatic_writes": False, "publication_authorized": False,
            "unverified": ["正式批次授权责任人", "可选关系清单", "内容发布父版本与候选资产", "正式恢复演练"]}


def runtime_checks(db_path, data_dir, packages, reports):
    """Exercise the real read dispatchers. No web listener, user database or package build."""
    from sapd_wiki.local_mcp.errors import ObjectNotAvailableError

    api.CONTENT_QUERY_DB_PATH = db_path
    api.CONTENT_ASSET_DB_PATH = None
    api.DATA_PACKAGE_ROOT = data_dir
    base_version = api.content_knowledge_response("/api/v1/knowledge/version", {})["knowledge_version"]
    projection = api._runtime_batch1_projection()
    services = projection.maintenance_section("services")
    references = projection.maintenance_section("references")
    require(services["identity"] == references["identity"], "inconsistent maintenance projection versions")
    projected = unique(services["data"]["security_technical_services"], lambda s: s["id"], "runtime service")
    require(len(projected) == len(reports["services"]), "service projection count changed")
    for record in reports["services"]:
        runtime = projected[record["id"]]
        require(runtime["canonical_ref"] == record["canonical_ref"] and runtime["code"] == record["code"]
                and runtime["title"] == record["title"] and not any(norm(runtime.get(k))
                for k in ("definition", "description", "summary")), f"runtime service drift {record['code']}")
    roles = references["data"]["gartner_roles"]
    require({v["id"] for v in roles} == {v["id"] for v in packages[ROLE_FILES[0]]["gartner_roles"]}
            and len(roles) == 28 and all(not r.get("candidate_work_functions") for r in roles),
            "runtime role mapping changed")
    tested = {}
    for tab in GAPS:
        sample = next(s for s in reports["standards"] if s["table"] == tab)
        path = "/api/v1/knowledge/evidence"
        try:
            api.content_knowledge_response(path, {"target_ref": [sample["target_ref"]]})
        except ObjectNotAvailableError:
            pass
        else:
            raise ValueError(f"{tab}: unexpected live mapping")
        direct = api.content_knowledge_response(path, {"canonical_ref": [sample["candidate_ref"]]})
        require(any(v["evidence_ref"] == sample["evidence_ref"] for v in direct["data"]["items"]),
                f"{tab}: missing historical evidence")
        tested[tab] = {"target_ref": sample["target_ref"], "target_result": "object_not_available",
                       "canonical_evidence": sample["evidence_ref"]}
    return {"knowledge_version": base_version, "projection_version": services["identity"]["knowledge_version"],
            "version_match": base_version == services["identity"]["knowledge_version"],
            "services_without_definition": len(projected), "roles": len(roles), "candidate_work_functions": 0,
            "evidence_dispatch_samples": tested}


def input_hashes(root, data_dir):
    result = {p.as_posix(): digest(root / p) for p in (BASE, BOOK, MANIFEST, REVIEW)}
    files = {*ROLE_FILES, *SERVICE_FILES, "maintenance/work-functions.json", "maintenance/measures.json",
             "standards-index.json", "lifecycle-knowledge.json", "lifecycle-workbench.json"}
    for folder in ("standards", "lifecycle/projections"):
        files.update(path.relative_to(data_dir).as_posix() for path in (data_dir / folder).rglob("*.json"))
    for filename in sorted(files):
        path = data_dir / filename
        require(path.resolve(strict=True).is_relative_to(data_dir), f"split package outside root: {filename}")
        result[(PACKAGE_DIR / filename).as_posix()] = digest(path)
    return result


def run(root, data_dir):
    require(all((root / p).resolve(strict=True) == root / p for p in (BASE, BOOK, MANIFEST, REVIEW)),
            "expected direct paths for base and original sources")
    before = input_hashes(root, data_dir)
    reports = defaultdict(list)
    packages = {f: read(data_dir / f) for f in sorted({*ROLE_FILES, *SERVICE_FILES, "maintenance/work-functions.json",
                "maintenance/measures.json", "lifecycle-knowledge.json", "lifecycle-workbench.json"})}
    api.DATA_PACKAGE_ROOT = data_dir
    with closing(open_base(root / BASE)) as db, closing(load_workbook(
            root / BOOK, data_only=True, keep_links=False)) as book:
        approvals = approval_boundaries(db, before[BOOK.as_posix()])
        services, service_info = audit_services(book, db, packages, reports)
        lifecycle = audit_lifecycle(book, db, packages, data_dir, services, reports)
        role_info = audit_roles(book, db, packages, root / REVIEW, reports)
        with BaseKnowledgeQueryService.create(base_database=root / BASE, cursor_key=api._CONTENT_CURSOR_KEY) as service:
            measures = measure_gaps(book, db, service, packages, reports)
            identities = dictionary_ids(service)
            standards = audit_standards(book, db, service, reports)
        runtime = runtime_checks(root / BASE, data_dir, packages, reports)
        require(runtime["knowledge_version"] == "base-" + before[BASE.as_posix()][:16],
                "knowledge API hash mismatch")
        require(db.total_changes == 0 and db.execute("PRAGMA query_only").fetchone()[0], "unexpected write")
    require(before == input_hashes(root, data_dir), "input changed during audit")
    summary = {
        "audit": "0.4.3-D", "status": "completed_with_findings", "release_ready": False,
        "knowledge_version": runtime["knowledge_version"], "inputs_unchanged": True, "user_db_access": False,
        "workbook_sha256": before[BOOK.as_posix()], "standards": standards, "services": service_info,
        "lifecycle": lifecycle, "dictionary_ids": identities, "dictionary": role_info, "measures": measures,
        "approval": {"job_states": dict(Counter(j["status"] for j in approvals["jobs"])),
                     "blocked": approvals["blocked"], "publication_authorized": False},
        "runtime": runtime, "detail_rows": {k: len(v) for k, v in reports.items()},
    }
    return summary, reports, approvals, before


def check_collisions(dest, names):
    """Only refresh our own intact prior report. Never replace another tool's files."""
    existing = {name for name in names if (dest / name).exists() or (dest / name).is_symlink()}
    if not existing:
        return
    require(existing == names and all((dest / name).is_file() and not (dest / name).is_symlink()
                                      for name in names), "output collides with unrelated or partial files")
    prior = read(dest / "summary.json")
    require(isinstance(prior, dict) and prior.get("audit") == "0.4.3-D", "output belongs to another audit")
    checksums = "".join(f"{digest(dest / name)}  {name}\n" for name in sorted(names - {"SHA256SUMS"}))
    require((dest / "SHA256SUMS").read_text(encoding="utf-8") == checksums, "prior report was modified")


def save(output, result, root, data_dir):
    summary, reports, approvals, inputs = result
    dest = output.resolve()
    require(all(not dest.is_relative_to(p) for p in (root / "data", root / PACKAGE_DIR, data_dir,
                                                    ROOT / "data", ROOT / PACKAGE_DIR)),
            "audit output must be separate from protected data")
    check_collisions(dest, {"summary.json", "approvals.json", "inputs.json", "SHA256SUMS",
                            *(name + ".jsonl" for name in reports)})
    dest.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=".audit-", dir=dest) as tmp:
        folder = Path(tmp)
        for name, rows in reports.items():
            (folder / (name + ".jsonl")).write_text("".join(
                json.dumps(row, ensure_ascii=False, sort_keys=True) + "\n" for row in rows), encoding="utf-8")
        for name, value in (("approvals", approvals), ("inputs", inputs), ("summary", summary)):
            (folder / (name + ".json")).write_text(
                json.dumps(value, ensure_ascii=False, sort_keys=True, indent=2) + "\n", encoding="utf-8")
        files = sorted(folder.iterdir())
        (folder / "SHA256SUMS").write_text("".join(f"{digest(p)}  {p.name}\n" for p in files), encoding="utf-8")
        for p in [*files, folder / "SHA256SUMS"]:
            p.replace(dest / p.name)


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--source-root", type=Path, default=ROOT, help="checkout containing local business data")
    p.add_argument("--package-dir", type=Path, help="override the public/data package directory")
    mode = p.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="print only, no files (default)")
    mode.add_argument("--output", type=Path, help="directory for local JSON/JSONL reports")
    p.add_argument("--strict", action="store_true", help="exit 1 for known findings as well")
    args = p.parse_args(argv)
    try:
        root = args.source_root.resolve(strict=True)
        packages = (args.package_dir or root / PACKAGE_DIR).resolve(strict=True)
        result = run(root, packages)
        if args.output:
            save(args.output, result, root, packages)
        print(json.dumps(result[0], ensure_ascii=False, sort_keys=True, indent=2))
        return 1 if args.strict and not result[0]["release_ready"] else 0
    except (ValueError, KeyError, IndexError, TypeError, OSError, sqlite3.Error, RuntimeError, BadZipFile) as exc:
        print(json.dumps({"status": "audit_failed", "release_ready": False,
                          "error": f"{type(exc).__name__}: {exc}"}, ensure_ascii=False), file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
