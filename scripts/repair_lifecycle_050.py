"""One-shot 0.5.0 lifecycle reconciliation. Only the D candidate builder owns the transaction."""
from __future__ import annotations

import json
from pathlib import Path
import re
import sqlite3
import sys

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "src")]
from scripts.audit_data_quality_043 import Cells, POLICY_SHEET, SERVICE, STAGE_SHEET, items, read, require, unique
from sapd_wiki.candidates import item_key, normalize_text as norm
from sapd_wiki.exports import _policy_code_and_text
from sapd_wiki.import_review import canonical, is_protected, snapshot
from sapd_wiki.parsers import _application_main_activities, _split_lines

AP_SHEET = "LC-AP 应用安全开发生命周期"
MAIN = "阶段主要活动（L4流程活动）"
AP_COUNTS = (5, 5, 5, 4, 4, 5, 3, 5)
AP_JOB = "c66fb9e7-93d5-4f4a-8647-fa2619b71f50"
DT_JOB = "b8ed0cfd-42af-48be-83f6-7e56bccbff41"
DT_HASH = "51593902b2675516872c77302d2048ca2bb19d406f89e18e2bf76ae4b5a4f279"
AP_MARK = "I-AP&T-PD.DP-01"
OS_MARK = "I-OS&T-PD.DP-01"
DI_MARK = "I-DI&T-PD.DP-01"
# Stage merge, independent policy row, policy stage merge, sequence, live policy and obsolete edges.
WATERMARKS = {
    "DT-04": ("H22:H25", "M40", "B33:B48", "8", {AP_MARK, OS_MARK}, {DI_MARK}),
    "DT-05": ("H26:H27", "M55", "B49:B58", "7", {DI_MARK}, {AP_MARK, OS_MARK}),
}
LOG = "lifecycle-050:"


def _guard(conn):
    require(conn.in_transaction and conn.execute("PRAGMA foreign_keys").fetchone()[0], "candidate transaction required")
    main = next(r["file"] for r in conn.execute("PRAGMA database_list") if r["name"] == "main")
    path = Path(main).resolve(strict=True)
    require(path.parts[-5:] == ("result", "candidate", "data", "database", "sapd_wiki.sqlite3")
            and path.parents[4].name.startswith(".sapd-050-") and path.stat().st_nlink == 1,
            "not an isolated 0.5.0 lifecycle candidate")
    require([r[0] for r in conn.execute("SELECT path FROM temp.sapd_candidate_050")] == [str(path)],
            "candidate marker mismatch")
    require(not conn.execute("SELECT 1 FROM change_logs WHERE id LIKE ?", (LOG + "%",)).fetchone(),
            "lifecycle repair already applied")


def _owners(conn, kind):
    return unique(items(conn, kind), lambda r: r["code"], kind)


def _approved_source(conn, job, sheets):
    row = conn.execute("""SELECT j.source_file_id, j.summary_json, f.file_hash FROM import_jobs j
        JOIN source_files f ON f.id=j.source_file_id WHERE j.id=? AND j.status='approved'""", (job,)).fetchone()
    require(row and sheets <= set(json.loads(row["summary_json"])["selected_sheets"]), f"unconfirmed source {job}")
    return row


def _log(conn, kind, before, action, after):
    conn.execute("""INSERT INTO change_logs(id,target_type,target_id,change_type,before_json,after_json,import_job_id)
                    VALUES (?,?,?,?,?,?,NULL)""",
                 (LOG + kind + ":" + before["id"], kind, before["id"], action, canonical(before), canonical(after)))


def _check_external_references(conn, row):
    refs = (row["id"], row["stable_ref"], row["public_id"])
    linked = conn.execute("""WITH ids(ref) AS (VALUES (?),(?),(?))
        SELECT 1 FROM content_bindings WHERE knowledge_ref IN ids
        UNION ALL SELECT 1 FROM content_relations WHERE source_ref IN ids OR target_ref IN ids
        UNION ALL SELECT 1 FROM content_source_evidence WHERE target_ref IN ids
        UNION ALL SELECT 1 FROM base_id_redirects WHERE old_ref IN ids OR new_ref IN ids LIMIT 1""", refs)
    require(not linked.fetchone(), f"external reference to {row['id']}")


def _archive_edge(conn, edge, reason):
    _check_external_references(conn, edge)
    require(not conn.execute("""SELECT 1 FROM item_aliases a JOIN source_references s
        ON a.source_reference_id=s.id WHERE s.target_type='relation' AND s.target_id=?""",
        (edge["id"],)).fetchone(), f"referenced relation evidence {edge['id']}")
    require(not is_protected(edge), f"protected edge {edge['id']}")
    require(not conn.execute("SELECT 1 FROM staging_relations WHERE matched_relation_id=?", (edge["id"],)).fetchone(),
            f"staged edge {edge['id']}")
    before = snapshot(conn, "relation", edge)
    require(before["sources"], "missing relation history")
    _log(conn, "relation", before, "deprecate", reason)
    # As in loader._withdraw, keep the full edge and every source in the change snapshot.
    conn.execute("DELETE FROM source_references WHERE target_type='relation' AND target_id=?", (edge["id"],))
    require(conn.execute("DELETE FROM knowledge_relations WHERE id=?", (edge["id"],)).rowcount == 1,
            f"changed relation {edge['id']}")
    return {"id": edge["id"], "stable_ref": edge["stable_ref"], "source_count": len(before["sources"]), **reason}


def _ap_rows(conn, stage):
    return list(conn.execute("""SELECT a.*, r.id edge_id FROM knowledge_relations r
        JOIN knowledge_items a ON r.target_item_id=a.id
        WHERE r.source_item_id=? AND r.relation_type='has_main_activity' AND a.status='active'
        ORDER BY json_extract(a.metadata_json, '$.order')""", (stage["id"],)))


def _ap(conn, book, stages, *, repair):
    sheet = book[AP_SHEET]
    owner = _approved_source(conn, AP_JOB, {AP_SHEET})
    result = {}
    require([c.row for c in sheet["B"][3:] if norm(c.value)] == list(range(4, 12)), "AP stage range changed")
    for index, count in enumerate(AP_COUNTS, 1):
        code = f"AP-{index:02}"
        stage = stages[code]
        cell = f"D{index + 3}"
        raw = sheet[cell].value
        meta = json.loads(stage["metadata_json"])
        require(stage["title"] == norm(sheet[f"B{index + 3}"].value)
                and meta["original_business_fields"][MAIN] == raw
                and stage["source_file_id"] == owner["source_file_id"] and stage["source_hash"] == owner["file_hash"],
                f"{code}: historical source differs from {cell}")
        names = _application_main_activities(raw)
        require(names == [norm(line) for line in raw.splitlines() if norm(line)]
                and len(names) == count and all(re.match(r"^\d+['’′]?）", title) for title in names),
                f"{cell}: numbered AP activities changed")
        records = _ap_rows(conn, stage)
        expected = _split_lines(raw) if repair else names
        require([a["title"] for a in records] == expected == meta["main_activities"]
                and all(a["type"] == "lifecycle_activity" and json.loads(a["metadata_json"])["order"] == pos
                        for pos, a in enumerate(records, 1)), f"{code}: unexpected activity sequence")
        result[code] = {"cell": cell, "before": len(records), "after": count, "restored_titles": [], "archived": []}
        if expected == names:
            continue
        require(not is_protected(stage), f"protected {code}")
        position = 0
        for order, name in enumerate(names, 1):
            survivor_id = records[position]["id"]
            fragments = _split_lines(name)
            for part, fragment in enumerate(fragments):
                item = records[position]
                position += 1
                edge = conn.execute("SELECT * FROM knowledge_relations WHERE id=?", (item["edge_id"],)).fetchone()
                require(fragment == item["title"] and not is_protected(item) and not is_protected(edge)
                        and item["source_file_id"] == owner["source_file_id"] and item["source_hash"] == owner["file_hash"]
                        and edge["import_job_id"] == AP_JOB, f"{code}: changed AP owner or fragment")
                if not part and name == fragment and order == position:
                    continue
                _correct_activity(conn, code, stage, cell, item, edge, name, order, survivor_id, result[code])
        require(position == len(records), "unaccounted AP activity")
        before = snapshot(conn, "item", stage)
        meta["main_activities"] = names
        conn.execute("UPDATE knowledge_items SET metadata_json=?,updated_at=datetime('now') WHERE id=?",
                     (canonical(meta), stage["id"]))
        _log(conn, "item", before, "update", {"cell": cell, "main_activities": names})
    return result


def _correct_activity(conn, code, stage, cell, item, edge, name, order, survivor_id, report):
    aid = item["id"]
    before = snapshot(conn, "item", {k: item[k] for k in item.keys() if k != "edge_id"})
    rel_before = snapshot(conn, "relation", edge)
    for record in (before, rel_before):
        require(any(ref["source_file_id"] == stage["source_file_id"] and ref["source_hash"] == stage["source_hash"]
                    and ref["source_sheet"] == AP_SHEET and ref["source_cell"] == cell
                    and ref["raw_value"] == item["title"] for ref in record["sources"]),
                f"{code}: missing original activity evidence")
    require(conn.execute("""SELECT count(*) FROM knowledge_relations
        WHERE source_item_id=? OR target_item_id=?""", (aid, aid)).fetchone()[0] == 1, f"{aid}: external edge")
    if aid != survivor_id:
        _check_external_references(conn, item)
        for record in (before, rel_before):
            require(len(record["sources"]) == 3 and all(
                r["source_hash"] == r["registered_hash"] and r["source_sheet"] == AP_SHEET
                and r["source_cell"] == cell and r["raw_value"] == item["title"] for r in record["sources"]),
                f"{code}: unexpected AP fragment evidence")
        require(re.fullmatch(r"\[6\.[^\]]+\]", item["title"]), "unexpected non-reference AP fragment")
        for sql, values in [
            ("SELECT 1 FROM item_aliases WHERE item_id=?", (aid,)),
            ("SELECT 1 FROM knowledge_items WHERE parent_id=?", (aid,)),
            ("SELECT 1 FROM staging_items WHERE matched_item_id=?", (aid,)),
        ]:
            require(not conn.execute(sql, values).fetchone(), f"referenced AP fragment {aid}")
        reason = {"stage": code, "cell": cell, "merged_into": name, "fragment": item["title"],
                  "retired_item_id": aid, "merged_into_id": survivor_id, "candidate_only": True}
        report["archived"].append(_archive_edge(conn, edge, reason))
        conn.execute("UPDATE knowledge_items SET status='deprecated',updated_at=datetime('now') WHERE id=?", (aid,))
        _log(conn, "item", before, "merge", reason)
        return

    meta = before["metadata_json"].copy()
    meta.update(order=order, object_key=item_key("lifecycle_activity", None, name, stage["title"]))
    conn.execute("UPDATE knowledge_items SET title=?,metadata_json=?,updated_at=datetime('now') WHERE id=?",
                 (name, canonical(meta), aid))
    if name != item["title"]:
        # The approved stage already holds this full, exact D-cell. Retain the old split evidence as well.
        for kind, record in (("item", before), ("relation", rel_before)):
            conn.execute("""INSERT INTO source_references
                (id,target_type,target_id,source_file_id,source_sheet,source_row,source_column,source_cell,raw_value,source_hash)
                VALUES (?,?,?,?,?,?,?,?,?,?)""",
                (LOG + kind + ":" + record["id"], kind, record["id"], stage["source_file_id"],
                 AP_SHEET, int(cell[1:]), MAIN, cell, name, stage["source_hash"]))
        rel_meta = rel_before["metadata_json"].copy()
        rel_meta["relation_key"] = "::".join((json.loads(stage["metadata_json"])["object_key"],
                                             "has_main_activity", meta["object_key"]))
        conn.execute("UPDATE knowledge_relations SET metadata_json=?,updated_at=datetime('now') WHERE id=?",
                     (canonical(rel_meta), edge["id"]))
        _log(conn, "relation", rel_before, "update", {"cell": cell, "relation_key": rel_meta["relation_key"]})
        report["restored_titles"].append({"id": aid, "order": order, "before": item["title"], "after": name})
    _log(conn, "item", before, "update", {"cell": cell, "title": name, "order": order})


def _lines(value):
    return [norm(line) for line in str(value or "").splitlines() if norm(line) and norm(line) != "\\"]


def _codes(value, services):
    codes = []
    for line in _lines(value):
        code, title = line.split(" ", 1)
        require(code not in codes and code in services and services[code]["title"] == title, f"service mismatch {line}")
        codes.append(code)
    return codes


def _dt(conn, book, stages, services, *, repair):
    sheet, policy = Cells(book[STAGE_SHEET]), Cells(book[POLICY_SHEET])
    owner = _approved_source(conn, DT_JOB, {STAGE_SHEET, POLICY_SHEET})
    require(owner["file_hash"] == DT_HASH, "unexpected historical DT source")
    results = {}
    for entry in sheet.sheet["C"][3:]:
        if not norm(entry.value):
            continue
        n = entry.row
        code = f'DT-{int(sheet.value(f"B{n}")):02}'
        stage = stages[code]
        span = sheet.at(f"H{n}")
        require(code not in results and stage["title"] == norm(entry.value) and span["anchor"] == f"H{n}"
                and span["range"] == sheet.at(f"C{n}")["range"].replace("C", "H"), f"{code}: stage merge")
        expected = set(_codes(span["raw"], services))
        edges = unique(conn.execute("""SELECT r.*,s.code service_code FROM knowledge_relations r
            JOIN knowledge_items s ON s.id=r.source_item_id WHERE r.target_item_id=?
            AND r.relation_type='maps_to_lifecycle' AND s.type=? AND s.status='active'""", (stage["id"], SERVICE)),
            lambda r: r["service_code"], code)
        obsolete = WATERMARKS[code][-1] if code in WATERMARKS and repair else set()
        require(set(edges) == expected | obsolete and not expected & obsolete, f"{code}: unexpected DT difference")
        results[code] = {"range": span["range"], "before": len(edges), "after": len(expected),
                         "codes": sorted(expected), "archived": []}
        if code not in WATERMARKS:
            continue
        merge, cell, policy_merge, seq, current, _ = WATERMARKS[code]
        row = cell[1:]
        p = policy.at(cell)
        require(span["range"] == merge and p["range"] == cell and policy.at("B" + row)["range"] == policy_merge
                and str(policy.at("B" + row)["raw"]).splitlines()[0].strip() == stage["title"]
                and policy.value("C" + row) == "水印" and policy.value("D" + row) == seq
                and set(_codes(p["raw"], services)) == current
                and expected & {AP_MARK, OS_MARK, DI_MARK} == current, f"{code}: changed stage or policy anchor")
        results[code]["policy"] = {"cell": cell, "raw": p["raw"]}
        for service in sorted(obsolete):
            edge = edges[service]
            meta = json.loads(edge["metadata_json"])
            require(edge["import_job_id"] == DT_JOB and edge["source_file_id"] == owner["source_file_id"]
                    and edge["source_item_id"] == services[service]["id"] and edge["confidence"] == "exact"
                    and meta["strategy_category"] == "水印" and meta["policy_sequence"] == seq,
                    f"{code}/{service}: not the confirmed historical edge")
            edge = {k: edge[k] for k in edge.keys() if k != "service_code"}
            refs = snapshot(conn, "relation", edge)["sources"]
            anchors = {(STAGE_SHEET, span["anchor"]), (POLICY_SHEET, cell)}
            require(len(refs) == 4
                    and {(r["source_sheet"], r["source_cell"]) for r in refs if r["source_hash"] == DT_HASH} == anchors
                    and all((r["source_sheet"], r["source_cell"]) in anchors and r["source_hash"] == r["registered_hash"]
                            and r["raw_value"] == service + " " + services[service]["title"] for r in refs),
                    f"{code}/{service}: unexpected or mixed evidence")
            results[code]["archived"].append(_archive_edge(conn, edge, {
                "stage": code, "service": service, "range": merge, "policy_cell": cell, "candidate_only": True,
            }))
    require(set(results) == {f"DT-{n:02}" for n in range(1, 8)}, "incomplete DT stage set")
    return results


def apply_candidate(conn: sqlite3.Connection, workbook: openpyxl.Workbook) -> dict:
    """Caller must roll back the whole candidate on any exception."""
    _guard(conn)
    stages = _owners(conn, "lifecycle_process")
    services = _owners(conn, SERVICE)
    ap = _ap(conn, workbook, stages, repair=True)
    dt = _dt(conn, workbook, stages, services, repair=True)
    activities_before = sum(x["before"] for x in ap.values())
    dt_retired = sum(len(x["archived"]) for x in dt.values())
    require(dt_retired == 3, "unexpected DT correction scope")
    require(activities_before == 43 and sum(len(x["archived"]) for x in ap.values()) == 7
            and {code for code, x in ap.items() if x["restored_titles"]} == {"AP-01", "AP-02", "AP-04", "AP-06"}, "unexpected AP correction scope")
    _ap(conn, workbook, _owners(conn, "lifecycle_process"), repair=False)
    _dt(conn, workbook, stages, services, repair=False)
    return {"status": "pass", "candidate_only": True, "ap": ap, "dt": dt, "activities_before": activities_before,
            "activities_after": sum(x["after"] for x in ap.values()), "retired_dt_edges": dt_retired}


def _projection(payload, stage, relation_type, item_type):
    sid = stage["id"]
    node = payload["objects"]["lifecycle_stage"][sid]
    require(node["id"] == sid and node["code"] == stage["code"] and node["title"] == stage["title"],
            f"{sid}: wrong stage identity")
    targets = []
    for edge in payload["relations"]:
        if edge["sourceId"] != sid or edge["type"] != relation_type:
            continue
        require(edge["sourceType"] == "lifecycle_stage" and edge["targetType"] == item_type,
                f"{sid}: wrong edge grain")
        obj = payload["objects"][item_type][edge["targetId"]]
        require(obj["id"] == edge["targetId"] and obj["type"] == item_type, f"{sid}: wrong target")
        targets.append(obj)
    return targets


def _verify_policy(row, sheet, services):
    pos = int(row["id"].rsplit(":", 1)[-1])
    stage = str(sheet.at(f"B{pos}")["raw"]).splitlines()[0].strip()
    require(row["id"] == f"data-policy:{stage}:{pos}" and row["stage"] == stage
            and row["category"] == sheet.value(f"C{pos}") and row["sequence"] == sheet.value(f"D{pos}"),
            f"policy identity changed: {pos}")
    require([p["level"] for p in row["policies"]] == list("ISNP"), f"policy levels: {pos}")
    for p, text, ref in zip(row["policies"], "EGIK", "FHJL"):
        require((p["code"], p["text"]) == _policy_code_and_text(sheet.at(text + str(pos))["raw"])
                and p["reference"] == sheet.value(ref + str(pos))
                and p["status"] == ("not_applicable" if p["text"] == "不涉及" else "applicable"),
                f"changed policy text or reference: {text}{pos}")
    codes = _codes(sheet.at(f"M{pos}")["raw"], services)
    require([(r["id"], r["code"], r["title"]) for r in row["technical_services"]] ==
            [(services[code]["id"], code, services[code]["title"]) for code in codes], f"policy services: M{pos}")
    require([r["title"] for r in row["module_or_measure_items"]] == _lines(sheet.at(f"N{pos}")["raw"]),
            f"policy modules or measures: N{pos}")
    return pos


def _verify_archives(conn, stages, services):
    logs = list(conn.execute("""SELECT target_id, before_json, after_json FROM change_logs WHERE id LIKE ?
        AND change_type='deprecate' AND target_type='relation' AND import_job_id IS NULL""", (LOG + "%",)))
    require(len(logs) == 10, "incomplete retirement history")
    pending = {(stage, service) for stage, spec in WATERMARKS.items() for service in spec[-1]}
    source_ids = set()
    for log in logs:
        old, reason = json.loads(log["before_json"]), json.loads(log["after_json"])
        stage = stages[reason["stage"]]
        require(old["id"] == log["target_id"] and reason["candidate_only"] is True
                and all(r["target_id"] == old["id"] and r["target_type"] == "relation"
                        and r["source_hash"] == r["registered_hash"] for r in old["sources"]),
                "invalid archived evidence")
        source_ids.update(r["id"] for r in old["sources"])
        if old["import_job_id"] == DT_JOB:
            key = (reason["stage"], reason["service"])
            require(key in pending and len(old["sources"]) == 4 and old["relation_type"] == "maps_to_lifecycle"
                    and old["source_item_id"] == services[key[1]]["id"] and old["target_item_id"] == stage["id"],
                    "wrong archived watermark relation")
            pending.remove(key)
        else:
            retired = conn.execute("SELECT title,status FROM knowledge_items WHERE id=?", (old["target_item_id"],)).fetchone()
            require(old["import_job_id"] == AP_JOB and old["relation_type"] == "has_main_activity"
                    and old["source_item_id"] == stage["id"] and old["target_item_id"] == reason["retired_item_id"]
                    and len(old["sources"]) == 3 and retired and retired["status"] == "deprecated"
                    and retired["title"] == reason["fragment"] and reason["fragment"] in reason["merged_into"]
                    and any(a["id"] == reason["merged_into_id"] and a["title"] == reason["merged_into"]
                            for a in _ap_rows(conn, stage)), "wrong archived activity relation")
    require(not pending and len(source_ids) == 33, "incomplete source history")
    return {"archived_edges": len(logs), "old_source_references": len(source_ids)}


def verify_candidate(conn: sqlite3.Connection, data_dir: Path, workbook: openpyxl.Workbook) -> dict:
    """Read back actual candidate rows, both lifecycle payloads and each stage projection."""
    stages = _owners(conn, "lifecycle_process")
    services = _owners(conn, SERVICE)
    ap = _ap(conn, workbook, stages, repair=False)
    dt = _dt(conn, workbook, stages, services, repair=False)
    knowledge = read(data_dir / "lifecycle-knowledge.json")
    workbench = read(data_dir / "lifecycle-workbench.json")
    policy = Cells(workbook[POLICY_SHEET])
    require(knowledge["stats"]["lifecycle_activities"] == sum(AP_COUNTS)
            == len(list(items(conn, "lifecycle_activity"))), "wrong AP activity total")
    observed = set()
    for domain, expected in (("application_security_development", ap), ("data_lifecycle", dt)):
        processes = unique(knowledge[domain]["processes"], lambda obj: obj["code"], domain)
        require(set(processes) == set(expected), f"{domain}: wrong stage list")
        for code, obj in processes.items():
            stage = stages[code]
            sid = stage["id"]
            require(obj["id"] == sid and obj["title"] == stage["title"], f"{code}: wrong stage ID")
            split = read(data_dir / "lifecycle/projections" / f"{sid}.json")
            require(split["selected"]["id"] == sid, f"{code}: wrong projection target")
            owner = workbench["objects"]["lifecycle_stage"][sid]
            if code in ap:
                raw = workbook[AP_SHEET][ap[code]["cell"]].value
                activities = [(r["id"], r["title"]) for r in _ap_rows(conn, stage)]
                require(obj["original_business_fields"][MAIN] == raw == owner["originalBusinessFields"][MAIN]
                        and [(a["id"], a["title"]) for a in obj["main_activities"]] == activities,
                        f"{code}: AP details or sequence differ")
                for payload in (workbench, split):
                    actual = _projection(payload, stage, "contains_activity", "lifecycle_activity")
                    require(sorted((a["id"], a["title"]) for a in actual) == sorted(activities),
                            f"{code}: AP relationship projection mismatch")
            else:
                service_keys = [(c, services[c]["id"], services[c]["title"]) for c in dt[code]["codes"]]
                for actual in (obj["technical_services"],
                               _projection(workbench, stage, "maps_to_service", SERVICE),
                               _projection(split, stage, "maps_to_service", SERVICE)):
                    require(sorted((s["code"], s["id"], s["title"]) for s in actual) == service_keys,
                            f"{code}: stage services differ from sheet H")
                require(obj["data_policy_rows"] == owner["dataPolicyRows"], f"{code}: policy packages disagree")
                for row in obj["data_policy_rows"]:
                    pos = _verify_policy(row, policy, services)
                    require(pos not in observed and row["stage"] == stage["title"], f"policy stage mismatch: {pos}")
                    observed.add(pos)
    require(observed == set(range(6, 69)), "policy rows 6–68 incomplete")
    return {"status": "pass", "ap_activity_counts": {k: v["after"] for k, v in ap.items()},
            "dt_service_counts": {k: v["after"] for k, v in dt.items()}, "stage_projections": len(ap) + len(dt),
            "policies": len(observed), **_verify_archives(conn, stages, services)}
