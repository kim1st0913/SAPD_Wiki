"""Evidence for the isolated 0.5.0 rehearsal. No approval, migration or install entry."""
from __future__ import annotations

from collections import Counter
import gzip
import json
from pathlib import Path

from openpyxl.utils import get_column_letter, range_boundaries

from scripts.audit_data_quality_043 import Cells, GAPS, digest, norm, read, require
from sapd_wiki import measure_registration as reg, reconciled_sources


def compare_locator(sheet, address, historical):
    """A parsed item in a multi-value field is not proof of entire-cell equivalence."""
    left, top, right, bottom = range_boundaries(address)
    require((right-left+1)*(bottom-top+1) <= 64, "unexpected historical range size")
    current = [sheet.at(f"{get_column_letter(col)}{row}") for row in range(top, bottom+1)
               for col in range(left, right+1)]
    if len(current) > 1:
        return "range_only", current
    value = current[0]["raw"]
    if value == historical:
        return "literal", current
    if norm(value) and norm(value) == norm(historical):
        return "whitespace_only", current
    if norm(historical) and norm(historical) in {norm(v) for v in str(value or "").splitlines()}:
        return "single_line_only", current
    return "different_or_blank", current


def historical_ledger(db, book, ledger: Path, *, verify=False):
    """Group stored references by exact old coordinates/field/raw value, within selected sheets.

    The same file can appear in multiple imports. Never assign a reference to a
    job solely on its file hash. Observed locators do not imply job approvals.
    """
    jobs = reconciled_sources.verify_sheet_jobs(db)
    result = {}
    with gzip.open(ledger, "rt" if verify else "wt", encoding="utf-8", compresslevel=2) as stream:
        for key, job in jobs.items():
            if key == reg.SHEET_JOB:
                continue
            sheets = {}
            result[key] = {"expected_sha256":job["sha256"], "compared_sha256":reg.BOOK_SHA,
                           "historical_bytes_verified":False, "sheets":sheets}
            for name in job["sheets"]:
                sheet = Cells(book[name])
                classes, fields = Counter(), {}
                count = 0
                rows = db.execute("""
                    SELECT r.source_cell, r.source_column, r.raw_value, count(*) AS occurrences
                      FROM source_references r
                      JOIN source_files f ON f.id=r.source_file_id AND f.file_hash=r.source_hash
                      JOIN import_jobs j ON j.source_file_id=f.id
                     WHERE j.id=? AND r.source_sheet=? AND r.source_hash=?
                     GROUP BY r.source_cell,r.source_column,r.raw_value
                     ORDER BY r.source_cell,r.source_column,r.raw_value""", (key, name, job["sha256"]))
                for address, field, raw, occurrences in rows:
                    status, current = compare_locator(sheet, address, raw)
                    record = {"scope_job":key, "historical_sha256":job["sha256"], "current_sha256":reg.BOOK_SHA,
                              "sheet":name, "field":field, "address":address, "stored_raw":raw,
                              "references":occurrences, "current":current, "comparison":status}
                    line = json.dumps(record, ensure_ascii=False, separators=(",", ":"), default=str) + "\n"
                    if verify:
                        require(stream.readline() == line, f"historical field ledger differs: {name}!{address}")
                    else:
                        stream.write(line)
                    classes[status] += 1
                    fields.setdefault(field, Counter())[status] += 1
                    count += occurrences
                require(count, f"no historical references: {key} {name}")
                sheets[name] = {"stored_references":count, "distinct_field_values":sum(classes.values()),
                                "comparisons":dict(classes), "by_field":fields}
        if verify:
            require(not stream.readline(), "unexpected trailing historical fields")
    require(len(result) == 3, "historical source set changed")
    return result


def historical_copies(jobs, copies):
    """Only explicit copies are read. Match their bytes; never rebind the registered paths."""
    expected = {job["sha256"] for k,job in jobs.items() if k != reg.SHEET_JOB}
    observed = set()
    for path in copies:
        require(not path.is_symlink() and path.is_file(), "regular historical copy required")
        fingerprint = digest(path)
        require(fingerprint in expected and fingerprint not in observed, "unknown or repeated historical fingerprint")
        observed.add(fingerprint)
    return {"verified_copy_sha256":sorted(observed), "missing_sha256":sorted(expected - observed)}


def delta(before, after):
    require(before.keys() <= after.keys(), "unexpected file removal")
    return {key: {"before":before.get(key), "after":after[key]}
            for key in sorted(after) if before.get(key) != after[key]}


def rollback_plan(before, changes):
    return {"backup_files":len(before), "backup":before, "restore_to_fresh_directory_only":True,
            "replace_from_backup":sorted(k for k,v in changes.items() if v["before"] is not None),
            "candidate_only_excluded_on_restore":sorted(k for k,v in changes.items() if v["before"] is None)}


def standard_batch(baseline, candidate):
    """Reject mixed generations. Only three tables can acquire new locator fields."""
    index = "standards-index.json"
    previous, current = (read(folder / index)["generated_at"] for folder in (baseline, candidate))
    require(previous and current and previous != current, "new standard batch timestamp required")
    tables = [tab["dataPath"].removeprefix("./public/data/") for f in read(baseline/index)["frameworks"]
              for tab in f.get("tabs", [f])]
    require(len(set(tables)) == len(tables) == 10 and all(
        path.startswith("standards/") and ".." not in Path(path).parts for path in tables), "bad standard index")
    files = [index, "standards-data.json", *sorted(tables)]
    identity, timestamps = {}, []
    for name in files:
        old, new = read(baseline/name), read(candidate/name)
        require(old.pop("generated_at") == previous and new.pop("generated_at") == current,
                f"mixed standard batch: {name}")
        tab = new.get("id")
        if tab in GAPS:
            count = GAPS[tab][-1]
            require(len(new["rows"]) == count, f"wrong table size: {name}")
            identity[name] = count
            for row in new["rows"]:
                key = row.pop("tierId" if tab == "csf-tiers" else "controlId")
                require(key and row.pop("id") == f"{tab}:original:{key}", f"invalid standard locator: {name}")
        else:
            timestamps.append(name)
        require(old == new, f"unrelated standard field changed: {name}")
    require(len(identity) == len(GAPS) and len(timestamps) == 9, "standard file set changed")
    return {"before":previous, "after":current, "locator_rows_by_file":identity,
            "generated_at_only":timestamps}
