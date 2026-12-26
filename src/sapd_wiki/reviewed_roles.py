"""OI-038 is a reviewed display mapping. It never creates knowledge_relations."""
from __future__ import annotations

import csv
import hashlib
import json
from pathlib import Path
from typing import Any, Iterable

from .projection_contract import ProjectionManifestError

REVIEW_FILE = "oi038-reviewed-roles.json"
# Pin the reviewed business fields only, independently of CSV formatting,
# lookup order, generated record UUIDs and unreviewed keyword suggestions.
APPROVED_SHA256 = "4bfbdb3094c6003e9402dcd19618713ab900d690bdc232d9fb5292e559558b1f"


def _text(value: object) -> str:
    return " ".join(str(value or "").split())


def _parts(value: str) -> list[str]:
    return [s.strip() for s in value.replace("；", ";").split(";") if s.strip()]


def _require(valid: object, detail: str) -> None:
    if not valid:
        raise ValueError(f"OI-038: {detail}")


def read_decisions(path: Path) -> tuple[list[dict], dict[str, dict]]:
    """Separate the small runtime projection from export-only annotations."""
    decisions, extras = [], {}
    with path.open(encoding="utf-8-sig", newline="") as file:
        for row in csv.DictReader(file):
            role = row["gartner_role_id"]
            _require(role and role not in extras and row["confidence_or_rule"] == row["review_status"]
                     == "user_confirmed" and row["candidate_quality"] == "user_confirmed_mapping",
                     "missing, duplicate or unconfirmed decision")
            pairs = [_text(part).split(maxsplit=1) for part in _parts(row["candidate_work_functions"])]
            _require(pairs and len(pairs) == int(row["candidate_count"]) and
                     all(len(pair) == 2 for pair in pairs) and len(set(p[0] for p in pairs)) == len(pairs),
                     "invalid reviewed pairs")
            decisions.append({"role": role, "category": _text(row["gartner_role_category"]),
                              "title": _text(row["gartner_role_name"]), "functions": pairs})
            extras[role] = {
                "candidate_work_function_layers": _parts(row["candidate_work_function_layers"]),
                "candidate_work_function_groups": _parts(row["candidate_work_function_groups"]),
                "match_basis": row["match_basis"],
            }
    decisions.sort(key=lambda r: r["role"])
    _require(hashlib.sha256(decision_bytes(decisions)).hexdigest() == APPROVED_SHA256,
             "mapping does not match the approved review")
    return decisions, extras


def decision_bytes(decisions: list[dict]) -> bytes:
    return json.dumps(decisions, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def runtime_decisions(directory: Path, digest: str) -> list[dict] | None:
    path = directory / REVIEW_FILE
    if not digest and not path.exists() and not path.is_symlink():
        return None  # Legacy manifest and package, before the review projection existed.
    if digest != APPROVED_SHA256 or path.is_symlink():
        raise ProjectionManifestError("OI-038 review identity invalid")
    try:
        raw = path.read_bytes()
    except OSError as exc:
        raise ProjectionManifestError("OI-038 review unavailable") from exc
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ProjectionManifestError("OI-038 review digest mismatch")
    return json.loads(raw)


def project_roles(roles: Iterable[dict], functions: Iterable[dict], decisions: list[dict],
                  extras: dict[str, dict] | None = None) -> list[dict[str, Any]]:
    """Resolve reviewed keys to the *current* unique active formal IDs."""
    roles = list(roles)
    reviewed = {(r["category"], r["title"]): r for r in decisions}
    _require(len(reviewed) == len(decisions) == len(roles), "role set changed")
    by_code = {}
    formal_ids = set()
    for fn in functions:
        code = _text(fn.get("code"))
        if not code:
            continue
        _require(fn.get("type") == "work_function" and fn.get("status") == "active" and fn.get("id")
                 and fn["id"] not in formal_ids and code not in by_code
                 and not str(fn["id"]).startswith("work-function-candidate:"), "ambiguous or invalid work function")
        by_code[code] = fn
        formal_ids.add(fn["id"])
    output = []
    seen_ids = set()
    for role in roles:
        decision = reviewed.pop((_text(role.get("category")), _text(role.get("title"))), None)
        _require(decision and role.get("id") and role["id"] not in seen_ids
                 and role.get("type") == "work_role_reference" and role.get("status", "active") == "active",
                 "unknown or duplicate role")
        seen_ids.add(role["id"])
        role_id = decision["role"]
        _require(role.get("gartner_role_candidate_id", role_id) == role_id, "wrong reviewed role ID")
        links = []
        for code, title in decision["functions"]:
            fn = by_code.get(code)
            _require(fn and _text(fn["title"]) == title, f"unresolved function for {role_id}")
            links.append({"id": fn["id"], "type": "work_function", "code": code,
                          "title": fn["title"], "status": "已确认"})
        output.append({
            **role, **(extras[role_id] if extras is not None else {}),
            "gartner_role_candidate_id": role_id, "candidate_work_functions": links,
            "candidate_count": len(links), "review_status": "已确认",
            "confidence_or_rule": "user_confirmed", "candidate_quality": "user_confirmed_mapping",
        })
    return output
