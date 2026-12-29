"""Read-only OI-207 acceptance against the approved workbook, base and running API."""
from __future__ import annotations

import argparse
from collections import defaultdict
from contextlib import closing
import http.client
import json
from pathlib import Path
import re
import sqlite3
import sys
from urllib.parse import urlencode

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from sapd_wiki import confirmed_export_050 as release
from sapd_wiki import measure_registration as registration
from sapd_wiki.import_publication import validate_base_export
from sapd_wiki.source_files import sha256_file

VERSION = "base-" + release.QUERY_SHA[:16]
FIELDS = ("source_hash", "source_sheet", "source_row", "source_column", "source_cell")


def require(ok, detail):
    if not ok:
        raise ValueError("OI-207: " + detail)


def check_cells(sheet, refs):
    """One reference per object and cell. Shared coordinates are not duplicates."""
    coordinates = {ref["source_cell"] for ref in refs}
    anchors = {}
    for area in sheet.merged_cells.ranges:
        for row in sheet.iter_rows(min_row=area.min_row, max_row=area.max_row,
                                   min_col=area.min_col, max_col=area.max_col):
            for cell in row:
                if cell.coordinate in coordinates:
                    anchors[cell.coordinate] = area.start_cell
    shifted = 0
    for ref in refs:
        coordinate = ref["source_cell"]
        original = sheet[coordinate]
        anchor = anchors.get(coordinate, original)
        require(sheet.title == ref["source_sheet"] and original.row == ref["source_row"]
                and anchor.value == ref["raw_value"], f"workbook mismatch at {coordinate}")
        shifted += int(anchor.coordinate != coordinate)
    return {"distinct_cells": len(coordinates), "merged_offsets": shifted}


def expected(runtime):
    if runtime is None:
        release.ConfirmedInputs(ROOT).validate()
        db = ROOT / release.DB
    else:
        base = runtime / "data/base"
        db = base / "sapd_wiki_base.sqlite3"
        release.verify_bundle_frontend(runtime / "app/frontend-dist", packaged=True)
        require(sha256_file(base / "sapd_content_assets.sqlite3") == release.ASSET_SHA
                and sha256_file(base / release.REVIEW_FILE) == release.APPROVED_SHA256,
                "packaged asset or role mapping mismatch")
    book = ROOT / release.BOOK
    require(sha256_file(book) == registration.BOOK_SHA, "source workbook mismatch")
    with closing(sqlite3.connect(db.absolute().as_uri() + "?mode=ro&immutable=1", uri=True)) as conn:
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA query_only = ON")
        require(release.confirmed_database(conn), "wrong database or uncommitted companion files")
        validate_base_export(conn, item_types=(registration.MEASURE,), relation_types=())
        refs = conn.execute("""
            SELECT k.stable_ref, r.* FROM knowledge_items k
            JOIN source_references r ON r.target_type='item' AND r.target_id=k.id
            WHERE k.type=? AND k.status='active' AND json_extract(k.metadata_json,'$.sync_task')=?
        """, (registration.MEASURE, registration.SYNC_TASK)).fetchall()
    grouped = defaultdict(dict)
    for ref in refs:
        grouped[ref["stable_ref"]]["base:evidence:" + ref["id"]] = {k: ref[k] for k in FIELDS}
    require(len(grouped) == 26 and len(refs) == sum(map(len, grouped.values())) == 534,
            "incomplete approved bindings")
    with closing(load_workbook(book, data_only=True)) as source:
        stats = check_cells(source[registration.SHEET], refs)
    return grouped, stats


def local_reader(url):
    match = re.fullmatch(r"http://127[.]0[.]0[.]1:([1-9][0-9]{0,4})/?", url)
    require(match and int(match[1]) <= 65535, "expected a numeric loopback HTTP origin")
    port = int(match[1])

    def read(route, **params):
        path = "/api/v1/health" if route == "health" else "/api/v1/knowledge/" + route
        if params:
            path += "?" + urlencode(params)
        with closing(http.client.HTTPConnection("127.0.0.1", port, timeout=15)) as client:
            client.request("GET", path)
            response = client.getresponse()
            require(response.status == 200, f"HTTP {response.status} on {route}")
            return json.load(response)
    return read


def bundle_identity(read, runtime, url):
    # A web server on the same data revision cannot stand in for the installed process.
    health = read("health")
    info = health["data"]["runtime"]
    state = health.get("state")
    require(health.get("ok") is True and info.get("label") == "bundle" and isinstance(state, dict),
            "expected a running desktop bundle")
    root = runtime.resolve(strict=True)
    require(state == json.loads((root / "logs/runtime-state.json").read_text(encoding="utf-8"))
            and Path(state["bundle_root"]).resolve() == root and state["host"] == "127.0.0.1"
            and state["url"] == url.rstrip("/") + "/" == f"http://127.0.0.1:{state['port']}/"
            and type(state["pid"]) is int and state["pid"] > 0 and state["started_at"],
            "desktop process or runtime root mismatch")
    for field, filename in (("content_query_database", "sapd_wiki_base.sqlite3"),
                            ("content_asset_database", "sapd_content_assets.sqlite3")):
        require((root / info[field]["path"]).resolve() == root / "data/base" / filename,
                "desktop database path mismatch")
    return state["pid"], state["started_at"]


def check_api(read, grouped):
    def check_version():
        version = read("version")["data"]
        require(version["knowledge_version"] == VERSION
                and version["manifest_digest"] == "sha256:" + release.QUERY_SHA,
                "runtime database version mismatch")

    check_version()
    pages = 0
    for target, bindings in grouped.items():
        remaining = dict(bindings)
        cursors = set()
        params = dict(canonical_ref=target, limit=8)
        while True:
            reply = read("evidence", **params)
            pages += 1
            rows = reply["data"]["items"]
            require(rows, f"empty page for {target}")
            for item in rows:
                ref = item["evidence_ref"]
                require(item["canonical_ref"] == target and ref in remaining,
                        f"wrong target, unknown or duplicate evidence for {target}")
                require(remaining.pop(ref) == {key: item[key] for key in FIELDS},
                        f"locator mismatch for {ref}")
            more = reply["page"]["has_more"]
            require(isinstance(more, bool) and more == bool(remaining),
                    f"pagination does not match expected evidence for {target}")
            if not more:
                break
            cursor = reply["page"]["next_cursor"]
            require(isinstance(cursor, str) and cursor and cursor not in cursors, "invalid cursor")
            cursors.add(cursor)
            params["cursor"] = cursor
    check_version()
    return pages


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", required=True, help="http://127.0.0.1:PORT")
    parser.add_argument("--runtime", type=Path, help="packaged Runtime directory instead of project data")
    args = parser.parse_args()
    read = local_reader(args.url)
    identity = bundle_identity(read, args.runtime, args.url) if args.runtime else None
    grouped, stats = expected(args.runtime)
    pages = check_api(read, grouped)
    if args.runtime:
        require(bundle_identity(read, args.runtime, args.url) == identity, "desktop process changed")
    print(json.dumps(dict(result="pass", decision="OI-207", knowledge_version=VERSION,
                          packaged=args.runtime is not None, measures=len(grouped),
                          references=sum(map(len, grouped.values())), pages=pages, **stats)))


if __name__ == "__main__":
    main()
