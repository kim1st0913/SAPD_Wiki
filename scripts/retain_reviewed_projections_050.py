"""Transport only the reviewed deltas from a complete comparison export into the D candidate."""
from __future__ import annotations

from collections import Counter
import gzip
import json
from pathlib import Path
import shutil

from scripts import rehearse_data_repair_050 as r
from scripts.audit_data_quality_043 import PACKAGE_DIR, ROLE_FILES, digest, read, require, unique
from sapd_wiki import measure_registration as reg

LC = "lifecycle-knowledge.json"
WB = "lifecycle-workbench.json"
ENV = "environment-workbench.json"
CAP = "capability-workbench.json"


def by_id(objects):
    return unique(objects, lambda obj: obj["id"], "projection objects")


def differences(previous, proposed, path=()):
    """Compare dictionaries by field, lists by stable ID where possible, otherwise exact position."""
    if type(previous) is type(proposed) and previous == proposed:
        return
    if isinstance(previous, dict) and isinstance(proposed, dict):
        for key in sorted(previous.keys() | proposed.keys()):
            if key not in previous:
                yield path + (key,), "add", proposed[key]
            elif key not in proposed:
                yield path + (key,), "remove", previous[key]
            else:
                yield from differences(previous[key], proposed[key], path + (key,))
    elif isinstance(previous, list) and isinstance(proposed, list):
        if all(isinstance(v, dict) and isinstance(v.get("id"), str) and v["id"] for v in previous + proposed):
            old, new = ({v["id"]: v for v in rows} for rows in (previous, proposed))
            if len(old) == len(previous) and len(new) == len(proposed):
                if list(old) != list(new):
                    yield path, "order", [list(old), list(new)]
                yield from differences(old, new, path)
                return
        for index in range(max(len(previous), len(proposed))):
            if index >= len(previous):
                yield path + (index,), "add", proposed[index]
            elif index >= len(proposed):
                yield path + (index,), "remove", previous[index]
            else:
                yield from differences(previous[index], proposed[index], path + (index,))
    else:
        yield path, "replace", [previous, proposed]


def compare_packages(prior, proposed, filenames, ledger):
    delta = {}
    with gzip.open(ledger, "wt", encoding="utf-8", compresslevel=2) as output:
        for name in sorted(filenames):
            if digest(prior/name) == digest(proposed/name):
                continue
            fields = Counter()
            for path, change, values in differences(read(prior/name), read(proposed/name)):
                field = next((part for part in reversed(path) if isinstance(part, str)), "$")
                fields[field] += 1
                output.write(json.dumps([name, path, change, values], ensure_ascii=False, separators=(",", ":")) + "\n")
            if fields:
                delta[name] = {"differences": sum(fields.values()), "fields": dict(fields)}
    return delta


def edge_key(edge):
    return tuple(edge[k] for k in ("sourceType", "sourceId", "type", "targetType", "targetId"))


def check_workbenches(original, generated, lifecycle):
    report = {}
    for name in (ENV, CAP, WB):
        old, new = read(original/name), read(generated/name)
        a, b = [unique(pkg["relations"], edge_key, name) for pkg in (old, new)]
        added, removed = b.keys() - a.keys(), a.keys() - b.keys()
        old_ids, new_ids = ({(kind, key) for kind, objs in pkg["objects"].items() for key in objs}
                            for pkg in (old, new))
        require(not new_ids - old_ids, f"{name}: unreviewed new object")
        if name == WB and lifecycle:
            require(not added and Counter(k[2] for k in removed) == {"maps_to_service":3, "contains_activity":7}
                    and old_ids-new_ids == {(k[3], k[4]) for k in removed if k[2] == "contains_activity"},
                    "unexpected lifecycle delta")
        else:
            require(not added and not removed and old_ids == new_ids, f"{name}: unrelated graph change")
        report[name] = {"old_objects":len(old_ids), "old_edges":len(a), "raw_edges":len(b),
                        "raw_added":sorted(added), "raw_removed":sorted(removed),
                        "retained_baseline":name != WB or not lifecycle}
    return report


def check_scene_paths(old, new, cells, receipt):
    """Independently compare paths, not just the union of service-to-measure edges."""
    def paths(package):
        result = {}
        for env in package["environment_scope_tree"]:
            for obj in env["objects"]:
                for mapping in obj["scope_mappings"]:
                    for svc in mapping["services"]:
                        require(svc["measure_count"] == len(svc["measures"]), "invalid scene measure count")
                        for measure in svc["measures"]:
                            key = (env["id"], tuple(s["id"] for s in obj["segments"]), obj["id"],
                                   mapping["scope"]["id"], svc["id"], measure["id"])
                            require(key not in result and len(obj["segments"]) == 1, "ambiguous scene identity")
                            result[key] = ((env["title"], obj["segments"][0]["title"], obj["title"],
                                            mapping["scope"]["code"], svc["code"], measure["title"]), measure)
        return result

    previous, generated = paths(old), paths(new)
    require(previous.keys() == generated.keys(), "environment scene identity changed")
    expected = unique(receipt["rows"], lambda r: (r["path"][0], r["segment"], *r["path"][1:]), "scene rows")
    require(len(generated) == len(expected), "environment scene coverage differs")
    checked = []
    for key, (path, item) in generated.items():
        prior = expected[path]
        require(previous[key][0] == path and tuple(prior["pair"]) == key[-2:], "environment labels changed")
        refs = item["mapping_sources"]
        require(item["sources"] == refs and len(refs) == 6, "incomplete B:G source evidence")
        for col, source in zip("BCDEFG", refs, strict=True):
            anchor = cells.at(f'{col}{prior["source_row"]}')
            require(source["sheet"] == reg.SHEET and source["cell"] == anchor["anchor"]
                    and source["row"] == int(anchor["anchor"][1:]) and source["raw_value"] == anchor["raw"],
                    f'wrong physical source at {col}{prior["source_row"]}')
        checked.append({"identity":key, "physical_row":prior["source_row"], "sources":refs})
    pairs = {key[-2:] for key in generated}
    exceptions = {tuple(pair) for pair in receipt["edges_outside_catalog"]}
    require(not pairs & exceptions, "graph-only exception promoted to a path")

    def edges(package):
        return unique((edge for edge in package["relations"] if edge["type"] == "has_measure"),
                      lambda r: (r["sourceId"],r["targetId"]), "environment edges")

    prior_edges, current = edges(old), edges(new)
    require(prior_edges.keys() == current.keys() == pairs | exceptions, "environment edge set changed")
    refs = by_id(new["evidenceRefs"])
    old_refs = by_id(old["evidenceRefs"])
    for pair in exceptions:
        require(current[pair] == prior_edges[pair] and all(
            old_refs[k] == refs[k] for k in current[pair]["evidenceRefs"]), "graph-only evidence changed")
    return {"source_sha256":reg.BOOK_SHA, "path_count":len(checked), "path_pairs":len(pairs),
            "graph_only_pairs":len(exceptions), "edges":[current[k] for k in sorted(exceptions)], "rows":checked}


def activity_changes(old, new):
    """Apply only the repaired AP clauses and the retired DT stage links. Keep other text and evidence."""
    ap = "application_security_development"
    dt = "data_lifecycle"
    restored = {}
    for prior, after in zip(old[ap]["processes"],new[ap]["processes"],strict=True):
        require(prior["id"] == after["id"], "changed AP order")
        previous = by_id(prior["main_activities"])
        selected = []
        for row in after["main_activities"]:
            activity = previous[row["id"]]
            if activity["title"] != row["title"]:
                restored[activity["id"]] = activity["title"] = row["title"]
                activity["metadata"]["object_key"] = row["metadata"]["object_key"]
                refs = [v for v in row["sources"] if v["raw_value"] == row["title"]]
                require(len(refs) == 1, "expected a unique complete AP clause")
                activity["sources"].append({k:v for k,v in refs[0].items() if k not in ("source_hash","source_file_id")})
            activity["metadata"]["order"] = row["metadata"]["order"]
            selected.append(activity)
        prior["main_activities"] = selected
        prior["metadata"]["main_activities"] = after["metadata"]["main_activities"]
    require(len(restored) == 4 and new["stats"]["lifecycle_activities"] == 36, "AP changes differ")
    old["stats"]["lifecycle_activities"] = 36
    for prior, after in zip(old[dt]["processes"], new[dt]["processes"], strict=True):
        require(prior["id"] == after["id"], "changed DT order")
        current = by_id(after["technical_services"])
        original = by_id(prior["technical_services"])
        removed = {v["code"] for k,v in original.items() if k not in current}
        require(current.keys() <= original.keys() and removed == set(r.old.WATERMARK_GAPS.get(prior["code"], {})),
                "unexpected DT service change")
        prior["technical_services"] = [v for k,v in original.items() if k in current]
        prior["technical_service_count"] = len(current)
    old["generated_at"] = new["generated_at"]
    return restored


def workbench_changes(old, new, restored):
    activities = old["objects"]["lifecycle_activity"]
    fresh = new["objects"]["lifecycle_activity"]
    for key in list(activities):
        if key not in fresh:
            del activities[key]
        elif key in restored:
            require(fresh[key]["name"] == fresh[key]["title"] == restored[key], "AP title mismatch")
            activities[key].update(name=restored[key], title=restored[key])
    remaining = by_id(new["relations"])
    old["relations"] = [v for v in old["relations"] if v["id"] in remaining]
    require(len(old["relations"]) == len(remaining), "changed lifecycle relation IDs")
    for group in old["relationshipGroups"]:
        group["relationIds"] = [v for v in group["relationIds"] if v in remaining]
        group["count"] = len(group["relationIds"])
    for owner in ("overview", "meta"):
        for field in ("lifecycle_activity", "objects", "relations"):
            old[owner]["stats"][field] = new[owner]["stats"][field]
    old["meta"]["generated_at"] = new["meta"]["generated_at"]


def retain(root, out, db, reports, results, lifecycle, book, environment):
    candidate, baseline = (out / label / PACKAGE_DIR for label in ("candidate","baseline"))
    files = {name for result in results.values() for name in result["files"]}
    require(len(files) == 43, "partial comparison export")
    ledger = compare_packages(baseline, candidate, files, out / "raw-differences.jsonl.gz")
    graphs = check_workbenches(baseline, candidate, lifecycle)
    scene = check_scene_paths(read(baseline / ENV), read(candidate / ENV), r.old.Cells(book[reg.SHEET]), environment)
    r.write_json(out / "environment-raw.json", scene)
    graphs[ENV].update({k:v for k,v in scene.items() if k not in ("edges", "rows")})
    # Preserve the approved display contract, including the frozen environment tree,
    # source redaction and ordering. Never transfer incidental full-export changes.
    old, new = read(baseline / ROLE_FILES[0]), read(candidate / ROLE_FILES[0])
    reviewed = by_id(old["security_technical_measures"])
    proposed = by_id(new["security_technical_measures"])
    for info in reports["measures"]:
        key = info["item_id"]
        fresh = proposed[key]
        require(fresh["source_kind"] == "scope_service_module_mapping" and fresh["source_label"] == "安全知识措施映射表",
                "unrecognized source labels")
        for field in ("source_kind", "source_label"):
            reviewed[key][field] = fresh[field]
    old["generated_at"] = new["generated_at"]
    if lifecycle:
        knowledge, workbench = read(baseline / LC), read(baseline / WB)
        restored = activity_changes(knowledge, read(candidate / LC))
        workbench_changes(workbench, read(candidate / WB), restored)
    for name in files:
        if name not in ("standards-index.json", "standards-data.json") and not name.startswith("standards/"):
            shutil.copyfile(baseline/name, candidate/name)
    r.write_json(candidate / ROLE_FILES[0], old)
    if lifecycle:
        r.write_json(candidate / LC, knowledge)
        r.write_json(candidate / WB, workbench)
    r.repair_roles(root, out / "candidate", db, reports)
    return {"raw_changes": ledger, "workbench_comparison": graphs}


def environment_evidence(data, book):
    """Audit each retained path against one physical row without correcting the frozen package."""
    env = read(data / ENV)
    catalog = by_id(read(data / ROLE_FILES[0])["security_technical_measures"])
    cells = r.old.Cells(book[reg.SHEET])
    index = {}
    for i in range(3, cells.sheet.max_row + 1):
        service = cells.value(f"F{i}").split(maxsplit=1)
        if not service:
            continue
        for scope in str(cells.at(f"E{i}")["raw"] or "").splitlines():
            if scope.strip():
                key = cells.value(f"B{i}"), cells.value(f"D{i}"), scope.split()[0], service[0], cells.value(f"G{i}")
                index.setdefault(key, set()).add(i)
    edges = {(v["sourceId"],v["targetId"]) for v in env["relations"] if v["type"] == "has_measure"}
    rows, observed = [], set()
    for environment in env["environment_scope_tree"]:
        for obj in environment["objects"]:
            for mapping in obj["scope_mappings"]:
                for service in mapping["services"]:
                    for measure in service["measures"]:
                        path = (environment["title"],obj["title"],mapping["scope"]["code"],service["code"],measure["title"])
                        matches = index.get(path,set())
                        require(len(matches) == 1, f"no unique environment row: {path}")
                        row = next(iter(matches))
                        require(cells.value(f"C{row}") in {s["title"] for s in obj["segments"]}, "wrong segment")
                        pair = (service["id"],measure["id"])
                        require(pair in edges and pair[0] in catalog[pair[1]]["related_service_ids"],
                                "unexpected service in a retained object path")
                        observed.add(pair)
                        name = cells.value(f"F{row}").split(maxsplit=1)[1]
                        require((name == service["title"]) == (row != 322), "unexpected service discrepancy")
                        prior = set()
                        for ref in measure["mapping_sources"]:
                            require(ref["sheet"] == reg.SHEET and cells.at(ref["cell"])["raw"] == ref["raw_value"],
                                    f"changed original cell {ref['cell']}")
                            if ref["cell"][0] in "FG":
                                prior.add(ref["row"])
                        rows.append({"path":path, "segment":cells.value(f"C{row}"), "pair":pair,
                                     "source_row":row, "prior_rows":sorted(prior), "present":row in prior,
                                     "service_label_conflict":row == 322,
                                     "anchors":{col:cells.at(f"{col}{row}")["anchor"] for col in "BCDEFG"}})
    unlinked = sorted(edges-observed)
    require(len(rows) == 191 and len(edges) == 75 and len(unlinked) == 27
            and all(s not in catalog[m]["related_service_ids"] for s,m in unlinked)
            and sum(not v["present"] for v in rows) == 5, "environment baseline changed")
    return {"retained_paths":len(rows), "same_row":sum(v["present"] for v in rows),
            "retained_edges":len(edges), "edges_outside_catalog":unlinked, "rows":rows}


def validate_scope(baseline, candidate, changes, with_lifecycle):
    allowed = {*ROLE_FILES, "oi149-split-manifest.json", "standards-data.json", "standards-index.json"}
    if with_lifecycle:
        allowed.update((LC, WB, "lifecycle/index.json"))
    moved = []
    full = read(candidate / WB)
    primary = {v["id"] for v in full["relations"]}
    for key in changes:
        if key in {str(r.BASE), str(r.MANIFEST), str(r.REVIEW_PROJECTION)}:
            continue
        name = Path(key).relative_to(PACKAGE_DIR).as_posix()
        stage = name.startswith("lifecycle/projections/") and with_lifecycle
        require(name in allowed or name.startswith("standards/") or stage, f"unrelated change {name}")
        raw = (candidate / name).read_bytes()
        require(b'"source_file_id"' not in raw and b'"source_hash"' not in raw, f"private keys in {name}")
        if stage:
            prior, now = read(baseline / name), read(candidate / name)
            old, current = by_id(prior["relations"]), by_id(now["relations"])
            require(current.keys() <= old.keys() and all(old[k] == v for k,v in current.items()),
                    f"unreviewed split relation change {name}")
            for rel in (old.keys() - current.keys()) & primary:
                edge = old[rel]
                service = full["objects"]["security_technical_service"][edge["sourceId"]]
                require(edge["type"] == "implemented_by_module" and service["code"] in
                        r.old.WATERMARK_GAPS.get(prior["selected"]["code"], {}), "unexpected indirect relation")
                moved.append({"stage":prior["selected"]["code"],"service":service["code"],"relation":edge})
    require(len(moved) == (2 if with_lifecycle else 0), "unexpected change in indirect EDLP links")
    return {"all_unrelated_files_byte_identical":True, "new_private_keys":0,
            "indirect_links_outside_stage_only":moved}


def verify_database_changes(db, original, with_lifecycle):
    """Compare rows, including the full previous change history, in two immutable snapshots."""
    db.execute("ATTACH DATABASE ? AS frozen", (original.as_uri() + "?mode=ro&immutable=1",))
    try:
        summary = {}
        added_logs = list(db.execute("""SELECT c.* FROM change_logs c LEFT JOIN frozen.change_logs p
                                        ON c.id=p.id WHERE p.id IS NULL"""))
        require(len(added_logs) == (59 if with_lifecycle else 26)
                and all(row["import_job_id"] is None for row in added_logs), "invalid additional change history")
        registered = {row["target_id"] for row in added_logs if row["id"].startswith(reg.REGISTER)}
        lifecycle = {(row["target_type"],row["target_id"]) for row in added_logs if row["id"].startswith("lifecycle-050:")}
        for table in ("knowledge_items","knowledge_relations","source_references","change_logs"):
            fields = [v[1] for v in db.execute(f"PRAGMA table_info({table})")]
            drift = " OR ".join(f'p."{col}" IS NOT n."{col}"' for col in fields)
            records = list(db.execute(f"""SELECT p.*,n.id AS retained FROM frozen.{table} p
                                        LEFT JOIN main.{table} n ON n.id=p.id WHERE {drift}"""))
            extra = list(db.execute(f"""SELECT n.* FROM main.{table} n LEFT JOIN frozen.{table} p
                                        ON n.id=p.id WHERE p.id IS NULL"""))
            if table == "knowledge_items":
                require(not extra and all(v["retained"] for v in records), "item identity set changed")
                for v in records:
                    if v["id"] in registered:
                        fresh = dict(db.execute("SELECT * FROM knowledge_items WHERE id=?", (v["id"],)).fetchone())
                        prior = dict(v)
                        prior.pop("retained")
                        require(fresh == {**prior,"source_file_id":reg.SOURCE_ID,"source_hash":reg.BOOK_SHA},
                                "unreviewed measure field changed")
                    else:
                        require(("item",v["id"]) in lifecycle and v["type"] in ("lifecycle_process","lifecycle_activity"),
                                "unrelated item was updated")
            elif table == "knowledge_relations":
                require(not extra and all(("relation",v["id"]) in lifecycle for v in records),
                        "unrelated or new relation")
            elif table == "source_references":
                require(all(not v["retained"] and (v["target_type"],v["target_id"]) in lifecycle for v in records)
                        and all((v["target_type"],v["target_id"]) in lifecycle or
                                (v["target_type"]=="item" and v["target_id"] in registered) for v in extra),
                        "unrelated source reference")
            else:
                require(not records, "historical log overwritten")
            summary[table] = {"previous_rows":db.execute(f"SELECT count(*) FROM frozen.{table}").fetchone()[0],
                              "added":len(extra), "removed":sum(v["retained"] is None for v in records),
                              "changed":sum(v["retained"] is not None for v in records)}
        return summary
    finally:
        db.execute("DETACH DATABASE frozen")
