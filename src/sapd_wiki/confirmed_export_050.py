"""Read-only independent exports of the single approved December 2026 data revision.

The trust root is the hash of the reviewed query database, never a receipt
supplied by its operator. This module does not authorize import jobs or install
generated packages. The registered workbook owners remain unchanged.
"""
from __future__ import annotations

from dataclasses import dataclass
from hashlib import sha256
import json
from pathlib import Path
import shutil
import sqlite3

from .measure_registration import BOOK_SHA, signature
from .paths import PROJECT_ROOT
from .projection_contract import load_projection_identity
from .reviewed_roles import APPROVED_SHA256, REVIEW_FILE
from .source_files import sha256_file

QUERY_SHA = "805df1d3765c540d8f4c339f9a18ec9cdb9f00d97e5dbc666e785c34de91da38"
MANIFEST_SHA = "b312c1098faffe964b10cdc4a1d7b93e56ca317f35f677315c22d59f536e33fc"
DATA_SHA = "b0e3e50b55078c74b82b75d6575bb4d65005a181b0c3b9f2d476cd067d7d50e6"
ASSET_SHA = "64824deda937d38ac1c7fa1d43d8579005ad68dd487ea74de6b3878e810c5e3b"
PARENT_SHA = "188f20efed31631f1f53219d4d8ef6f5e8c4fa5f2f07309b6bbe185994cf3680"
# Windows stages without this original. The ZIP assembler removes the same
# byte-identical PDF served by the pinned asset database on other platforms.
POSTER = "guides/archimate-poster/archimate-poster-v3.2-zh.pdf"
POSTER_SHA = "9e2a59b06d79c494a015fe57d3b151e82d7db84f321224f9f5bee03f1aa1f81b"
DB = Path("data/database/sapd_wiki.sqlite3")
BOOK = Path("data/raw-samples/wiki sample.xlsx")
REVIEW = Path("data/exports/worker-verify/sheet-review-2-2-gartner-to-work-function-candidates.csv")
DATA = Path("frontend/capability-browser/public/data")
REVIEW_SHA = "fd83eb9fac4817cd7c91cf30d1a25b267b4981cfd2b2b2686a4c5ff4a25ad1a1"
# An entry identifies the approved projection, independent of the caller's filename.
PROJECTIONS = {
    "export_maintenance_knowledge": "maintenance-knowledge.json",
    "export_lifecycle_knowledge": "lifecycle-knowledge.json",
    "export_capability_workbench": "capability-workbench.json",
    "export_environment_workbench": "environment-workbench.json",
    "export_lifecycle_workbench": "lifecycle-workbench.json",
    "export_shared_lookups": "shared-lookups.json",
    "export_standard_frameworks_data": "standards-index.json",
    "export_frontend_workbenches": None,
}


def _check(condition, reason):
    if not condition:
        raise ValueError("IMPORT_PUBLICATION_BLOCKED: " + reason)


def _bound_file(path, expected):
    _check(path.is_file() and path.resolve() == path and sha256_file(path) == expected,
           f"missing or changed confirmed input {path.name}")
    return path


def confirmed_database(conn: sqlite3.Connection) -> bool:
    """Never mistake a rehashed rehearsal, dirty transaction or stale WAL for the approved query."""
    files = conn.execute("PRAGMA database_list").fetchall()
    if len(files) != 1 or files[0][1] != "main" or not files[0][2] or conn.total_changes:
        return False
    path = Path(files[0][2])
    if not path.is_file() or path.resolve() != path or not conn.execute("PRAGMA query_only").fetchone()[0]:
        return False
    if any(Path(str(path) + suffix).exists() for suffix in ("-shm", "-wal", "-journal")):
        return False
    return (hasattr(conn, "serialize") and sha256_file(path) == QUERY_SHA
            and sha256(conn.serialize()).hexdigest() == QUERY_SHA)


def _projection_files(data: Path):
    _check(data.is_dir() and data.resolve() == data, "missing or indirect confirmed frontend data")
    observed = {}
    for path in data.rglob("*"):
        _check(not path.is_symlink(), "indirect confirmed package")
        if path.is_file() and path.name != ".DS_Store":
            observed[path.relative_to(data).as_posix()] = sha256_file(path)
    return observed


def verify_bundle_frontend(frontend: Path | None, *, packaged: bool):
    """Verify the reviewed path/hash set, independently of the bundle's own manifest."""
    _check(frontend is not None and not frontend.is_symlink(), "confirmed frontend required")
    observed = _projection_files(frontend.expanduser().absolute() / "public" / "data")
    if packaged:
        _check(POSTER not in observed, "asset database original in packaged frontend")
    observed.setdefault(POSTER, POSTER_SHA)
    _check(signature(observed) == DATA_SHA, "confirmed frontend projection version changed")


@dataclass(frozen=True)
class ConfirmedInputs:
    root: Path

    def frontend(self, name):
        return self.root / DATA / name

    def projection_hashes(self):
        observed = _projection_files(self.root / DATA)
        _check(signature(observed) == DATA_SHA, "confirmed projection version changed")
        return observed

    def validate(self):
        db = self.root / DB
        _bound_file(self.root / BOOK, BOOK_SHA)
        _bound_file(self.root / REVIEW, REVIEW_SHA)
        _bound_file(db.with_name(REVIEW_FILE), APPROVED_SHA256)
        _bound_file(db.with_name("sapd_content_assets.sqlite3"), ASSET_SHA)
        manifest_path = db.with_name("base-manifest.json")
        _bound_file(manifest_path, MANIFEST_SHA)
        manifest = load_projection_identity(manifest_path)
        _check((manifest.artifact_db_sha256, manifest.parent_source_db_sha256,
                manifest.content_asset_sha256, manifest.role_review_sha256) ==
               (QUERY_SHA, PARENT_SHA, ASSET_SHA, APPROVED_SHA256), "confirmed release manifest mismatch")
        return self.projection_hashes()

    def check_output(self, output):
        _check(output.resolve() == output and not output.exists() and not output.is_symlink(),
               "fresh independent export directory required")
        for root in (self.root, PROJECT_ROOT):
            for branch in ("data", "frontend", ".git"):
                protected = root / branch
                _check(not (output.is_relative_to(protected) or protected.is_relative_to(output)),
                       "independent export destination required")


def confirmed_inputs(conn, output):
    _check(confirmed_database(conn), "isolated workbook comparison required")
    path = Path(conn.execute("PRAGMA database_list").fetchone()[2])
    _check(path.parts[-3:] == DB.parts, "confirmed data root required")
    inputs = ConfirmedInputs(path.parents[2])
    inputs.check_output(output)
    inputs.validate()
    return inputs


def verify_scope(rows):
    fields = sorted((r["code"], r["title"], r["scenario"], r["description"]) for r in rows)
    _check(len(fields) == 9 and signature(fields) == "04c629e0b08ed8a97cd1c8daeedcb6ac74e4f357e7f6b985b7c7f484b3bf206b", "scope fields changed")


def verify_lifecycle(payload):
    ap = payload["application_security_development"]["processes"]
    dt = payload["data_lifecycle"]["processes"]
    activities = sorted((stage["code"], [row["title"] for row in stage["main_activities"]]) for stage in ap)
    _check([len(items) for _,items in activities] == [5,5,5,4,4,5,3,5] and
           signature(activities) == "c005d7b94aeb8dfe49d01cfcf858d58a8c64f651026baa4f364c4200c0555e26", "AP activity identity changed")
    services = sorted((stage["code"], sorted(row["code"] for row in stage["technical_services"])) for stage in dt)
    _check(signature(services) == "647f8a2bee51c567a2779954fd93bf11ba57eb67c87531461df2142f10ebc9bf", "DT stage services changed")
    fields = sorted((stage["code"],row["id"],row["stage"],row["category"],row["sequence"],
                     row["sources"],row["policies"],[v["id"] for v in row["technical_services"]],
                     [v["id"] for v in row["module_or_measure_items"]]) for stage in dt for row in stage["data_policy_rows"])
    _check(len(fields) == 63 and signature(fields) == "15571a06d2d42887759c96e4e145a922b3e99c798aef80b7f5aad44822d9708d", "DT policy rows changed")


def verify_environment(payload, original):
    def keys(graph):
        return sorted((x["sourceType"],x["sourceId"],x["type"],x["targetType"],x["targetId"])
                      for x in graph["relations"])
    def paths(graph):
        return sorted((e["id"],tuple(s["id"] for s in obj["segments"]),obj["id"],mapping["scope"]["id"],
                       svc["id"], item["id"]) for e in graph["environment_scope_tree"]
                      for obj in e["objects"] for mapping in obj["scope_mappings"]
                      for svc in mapping["services"] for item in svc["measures"])
    _check(keys(original) == keys(payload) and paths(original) == paths(payload), "environment paths changed")


def verify_mapping(rows):
    keys = sorted((r["focus_code"],r["framework_code"],r["normalized_control_id"]) for r in rows)
    _check(len(rows) == 2300 and len(set(keys)) == 2288 and signature(keys) == "f00078993e9354873d35adc903e2e9bc0d5c2a6d0d0d07faf188f45fd471e368",
           "standard mapping changed")


def verify_management(conn, payload):
    """The 534 technical references stay in the DB; freeze the original public display."""
    refs = {}
    for item, cell, raw in conn.execute(
            "SELECT target_id, source_cell, raw_value FROM source_references "
            "WHERE target_type='item' AND id GLOB 'oi207:source-registration:*'"):
        refs.setdefault(item, []).append((cell,raw))
    by_id = {m["id"]:m for m in payload["security_technical_measures"]}
    _check(len(by_id) == 32 and len(refs) == 26 and sum(map(len,refs.values())) == 534 and
           all(sorted(values) == sorted((s["cell"],s["raw_value"]) for s in by_id[key]["sources"]
               if s.get("source_hash") == BOOK_SHA) for key,values in refs.items()), "measure source fields changed")


# Bind the actual recomputation as well as the public release. These are the
# canonical hashes of {relative output: JSON digest}, excluding ONLY generation
# clocks. The standard sheets are compared in full against their reviewed files
# below. Their controls and the legacy alias must share one generation.
_RECOMPUTED = {
    "export_maintenance_knowledge": "8a69e29cb1c6a6fb223d513b6fd586a32c0c8c799f2501722f67da58cc2574b4",
    "export_lifecycle_knowledge": "995257308d6abfadd5f7163bc238b6bcc4aeede439dfbf966617090a016a8fd3",
    "export_environment_workbench": "9977c508346033c2fafe571195335bd25589c15e2dab0fad2f56ff8cba23de13",
    "export_capability_workbench": "4e0986b49bc0a25cf70be7f0a6f4b07c51381fd3e97708cc3fd6647bb5963d8a",
    "export_lifecycle_workbench": "1205b1ed02d14e8b10aba5acd58ebbd400e1b41030de86bbe941db776ac7bf86",
    "export_shared_lookups": "366871e3cb92b8d632990a736e03b8a87d2981c7492eb7a3ed6a364ab97d7ca8",
    "export_frontend_workbenches": "1930f0fdfbc7bddb55bf9a8f4507c838d651dc2779083a7e2626c4c70253e071",
}


def finish_projection(inputs, operation, directory, primary):
    """Validate the real export before preserving the pinned, reviewed public representation.

    Scope approval does not extend to rewritten descriptions, source internals,
    unrelated graph fields, reordered lists or a new standard generation.
    """
    _bound_file(inputs.root / DB, QUERY_SHA)
    pins = inputs.validate()
    canonical = PROJECTIONS[operation]
    computed = {}
    standards = set()
    clocks = set()
    files = {}
    for path in directory.rglob("*"):
        _check(not path.is_symlink(), "indirect computed file")
        if not path.is_file():
            continue
        name = path.relative_to(directory).as_posix()
        key = canonical if canonical and name == primary else name
        _check(key in pins and key not in files, "unapproved export file")
        files[key] = path
        new = json.loads(path.read_bytes())
        if key.startswith("standards"):
            old = json.loads(inputs.frontend(key).read_bytes())
            old.pop("generated_at")
            clocks.add(new.pop("generated_at"))
            standards.add(key)
            _check(old == new, "standard controls or IDs changed")
        else:
            new.pop("generated_at", None)
            new.get("meta", {}).pop("generated_at", None)
            computed[key] = signature(new)

    expected_standards = set()
    if operation in ("export_frontend_workbenches", "export_standard_frameworks_data"):
        # standards/index.json is the separately maintained split-package index.
        expected_standards = {k for k in pins if k.startswith("standards/") and k != "standards/index.json"}
        expected_standards.update({"standards-index.json", "standards-data.json"})
        if primary == "standards-data.json":
            expected_standards.remove("standards-data.json")
        _check(len(clocks) == 1 and all(clocks), "mixed standard generations")
    _check(standards == expected_standards, "incomplete standard export")
    _check((signature(computed) if computed else None) == _RECOMPUTED.get(operation),
           "computed projection changed")
    _check(not canonical or (canonical in files and files[canonical].name == primary),
           "missing primary projection")

    for key, path in files.items():
        shutil.copyfile(inputs.frontend(key), path)
        _check(sha256_file(path) == pins[key], "confirmed projection changed during export")
    if canonical and canonical.endswith("-workbench.json"):
        return json.loads(files[canonical].read_bytes())["meta"]["stats"]
    return None
