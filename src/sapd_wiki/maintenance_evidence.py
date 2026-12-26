"""Resolve a current maintenance selection to its formal source owner, read-only."""
from __future__ import annotations

from collections.abc import Callable, Iterable
import sqlite3
from typing import Any, NamedTuple

from .capability_maintenance_projection import MAINTENANCE_TYPES, _projection_id
from .local_mcp.base_query_service import BaseKnowledgeQueryService
from .local_mcp.errors import RuntimeBoundaryError


_Row = dict[str, Any]
_TableReader = Callable[[_Row], list[_Row]]
_DICTIONARY_TYPES = set(MAINTENANCE_TYPES) - {"standard_framework", "standard_control", "lifecycle_process"}


class _StandardTable(NamedTuple):
    framework_code: str
    id_column: str
    section: str = ""
    tier_framework_code: str = ""
    explicit_id: bool = False


# Only columns exported from the source control/tier ID in exports.py qualify.
# The two DSP tabs describe the same controls. CRF tiers have a separate owner.
_STANDARD_TABLES = {
    ("mlps-level-3", "mlps-level-3"): _StandardTable("GB-T-22239-2019-L3", "controlId", explicit_id=True),
    ("nist-csf-2", "csf-core"): _StandardTable("NIST-CSF-2.0", "controlId", "core", explicit_id=True),
    ("nist-csf-2", "csf-tiers"): _StandardTable("NIST-CSF-2.0", "tierId", "tiers", "NIST-CSF-2.0", True),
    ("cis-csc-v8", "cis-csc-v8"): _StandardTable("CIS-CSC-V8.1.2", "保护措施编号"),
    ("iso-27001-2022", "iso-27001-2022"): _StandardTable("ISO-IEC-27001-2022", "控制编号"),
    ("dsp-level-2", "dsp-scf-controls-2026"): _StandardTable("DSP-SCF-2026", "SCF编号", "scf_controls"),
    ("dsp-level-2", "dsp-scf-maturity-2026"): _StandardTable("DSP-SCF-2026", "SCF编号", "scf_controls"),
    ("crf", "crf-safeguards-core-2026"): _StandardTable(
        "CRF-SAFEGUARDS-CORE-2026", "Safeguard ID", "safeguards_core"
    ),
    ("crf", "crf-maturity-model-2026"): _StandardTable(
        "CRF-SAFEGUARDS-CORE-2026", "等级编号", "maturity_model", "CRF-MATURITY-MODEL-2026"
    ),
    ("nist-800-53-rev5", "nist-800-53-rev5"): _StandardTable("NIST-800-53-REV5", "安全策略编号"),
}


def _only(rows: Iterable[_Row]) -> _Row | None:
    candidates = iter(rows)
    item = next(candidates, None)
    return item if next(candidates, None) is None else None


def _rows(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def _identifier(value: Any) -> str:
    return str(value).strip() if type(value) in (str, int) else ""


def _original_id(row: _Row, column: str) -> str:
    values = row.get("values")
    return _identifier((values if isinstance(values, dict) else row).get(column))


def _standard_id(
    framework_id: str, table_id: str, row_id: str, spec: _StandardTable,
    standards: _Row, read_tables: _TableReader,
) -> str:
    if not isinstance(standards, dict) or standards.get("data_state", "ready") != "ready":
        return ""
    framework = _only(
        f for f in _rows(standards.get("frameworks"))
        if isinstance(f, dict) and f.get("id") == framework_id
    )
    if not framework or framework.get("frameworkCode") != spec.framework_code:
        return ""
    if framework.get("tabs") and not _only(
        tab for tab in _rows(framework["tabs"]) if isinstance(tab, dict) and tab.get("id") == table_id
    ):
        return ""
    table = _only(
        t for t in _rows(read_tables(framework))
        if isinstance(t, dict) and (t.get("id") or framework_id) == table_id
    )
    if (
        not table or table.get("data_state", "ready") != "ready"
        or table.get("frameworkId", framework_id) != framework_id
        or table.get("frameworkCode", spec.framework_code) != spec.framework_code
        or (standards.get("generated_at") and table.get("generated_at") != standards["generated_at"])
    ):
        return ""
    # Reproduce _add_standard_search_items' full row ID before filtering. Its
    # index is local to this projection and must never select a database row.
    rows = _rows(table.get("rows"))
    selected = _only(
        row for index, row in enumerate(rows)
        if isinstance(row, dict)
        and _identifier(row.get("id") or f"{framework_id}:{table_id}:{index}") == row_id
    )
    if not selected:
        return ""
    original_id = _original_id(selected, spec.id_column)
    if spec.explicit_id and (
        not standards.get("generated_at") or table.get("frameworkCode") != spec.framework_code
        or (framework_id != table_id and (not framework.get("tabs") or table.get("frameworkId") != framework_id))
        or selected.get("id") != f"{table_id}:original:{original_id}"
    ):
        return ""
    if not original_id or not _only(
        row for row in rows if isinstance(row, dict) and _original_id(row, spec.id_column) == original_id
    ):
        return ""
    return original_id


def _standard_owner(service: BaseKnowledgeQueryService, spec: _StandardTable, original_id: str) -> str:
    # Use the service's existing immutable connection. Projecting descriptions
    # and full metadata for thousands of unrelated controls is unnecessary.
    tier = bool(spec.tier_framework_code)
    try:
        rows = service.runtime.connection.execute(
            """
            SELECT stable_ref, json_extract(metadata_json, '$.standard_section') AS section
            FROM knowledge_items
            WHERE type = :kind AND status = 'active'
              AND CASE WHEN json_valid(metadata_json) THEN
                    json_extract(metadata_json, '$.framework_code') = :framework
                AND json_type(metadata_json, :field) IN ('text', 'integer')
                AND trim(CAST(json_extract(metadata_json, :field) AS TEXT)) = :original_id
              END
            LIMIT 2
            """,
            {
                "kind": "standard_tier" if tier else "standard_control",
                "framework": spec.tier_framework_code or spec.framework_code,
                "field": "$.original_tier_id" if tier else "$.original_control_id",
                "original_id": original_id,
            },
        ).fetchall()
    except sqlite3.Error as exc:
        raise RuntimeBoundaryError("standard evidence identity query failed") from exc
    if len(rows) != 1:
        return ""
    owner, = rows
    if spec.explicit_id and (owner["section"] or "") != spec.section:
        return ""
    if spec.section and owner["section"] not in (None, spec.section):
        return ""
    return _identifier(owner["stable_ref"])


def resolve_maintenance_ref(
    target_ref: str, *, service: BaseKnowledgeQueryService, standards: _Row, read_tables: _TableReader,
) -> str:
    """Return the unique active canonical ref, or empty for unknown/ambiguous identities."""
    if not isinstance(target_ref, str):
        return ""
    parts = target_ref.split(":", 2)
    if len(parts) != 3 or not all(parts):
        return ""
    prefix, kind, identity = parts
    if prefix == "base":
        # This is the process reference's existing maintenance search alias.
        object_type = "process_reference" if kind == "security_process" else kind
        if object_type not in _DICTIONARY_TYPES:
            return ""
        objects = service.repository.list_base_objects(object_types=(object_type,), active_only=True)
        # The maintenance projection exposes record_id and its explicit
        # projection id. Older measure records can have distinct values.
        owner = _only(item for item in objects if identity in (item.get("id"), _projection_id(item)))
        return _identifier(owner.get("canonical_ref")) if owner else ""
    if prefix == "standard_control":
        table_id, _, row_id = identity.partition(":")
        spec = _STANDARD_TABLES.get((kind, table_id))
        if not spec or not row_id:
            return ""
        original_id = _standard_id(kind, table_id, row_id, spec, standards, read_tables)
        return _standard_owner(service, spec, original_id) if original_id else ""
    return ""
