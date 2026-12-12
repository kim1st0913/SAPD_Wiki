"""Read-only lifecycle page projection used by the base knowledge query owner.

The lifecycle JSON is an existing page-owned projection, not a second formal
database.  This module deliberately keeps loading, validation, identity checks,
and stable derived references together so callers cannot accidentally read the
package per request or expose local package paths.
"""

from __future__ import annotations

import copy
import hashlib
import json
import re
import threading
from collections.abc import Iterable, Mapping
from pathlib import Path
from urllib.parse import quote
from typing import Any


PROJECTION_SOURCE = "existing_page_projection"
PROJECTION_CONTRACT_VERSION = "lifecycle-page-projection-v1"
POLICY_OBJECT_TYPE = "lifecycle_policy_row"
POLICY_RELATION_TYPE = "lifecycle_contains_policy"
POLICY_RELATION_LABEL = "包含生命周期策略行"
POLICY_RELATION_SCOPE = "derived_lifecycle_policy"
POLICY_LEVELS = ("I", "S", "N", "P")

_ABSOLUTE_POSIX_PATH = re.compile(r"^/(?:Users|home|private|var|etc|tmp|opt)(?:/|$)")
_ABSOLUTE_WINDOWS_PATH = re.compile(r"^[A-Za-z]:[\\/]")
_MAIN_FILE_NAME = "lifecycle-knowledge.json"
_WORKBENCH_FILE_NAME = "lifecycle-workbench.json"
_REQUIRED_POLICY_FIELDS = (
    "level",
    "label",
    "code",
    "text",
    "reference",
    "status",
    "sources",
)
_REQUIRED_ROW_FIELDS = (
    "id",
    "stage",
    "category",
    "sequence",
    "policies",
    "sources",
)
_REQUIRED_SOURCE_FIELDS = ("sheet", "row", "column", "cell", "raw_value")

_CACHE_LOCK = threading.RLock()
_CACHE: dict[tuple[str, tuple[int, int] | None, str | None, tuple[int, int] | None], "LifecycleProjection"] = {}


class LifecycleProjectionValidationError(ValueError):
    """A package validation failure with a stable base-only reason code."""

    def __init__(self, reason: str, message: str) -> None:
        super().__init__(message)
        self.reason = reason


def _sha256_bytes(payload: bytes) -> str:
    return f"sha256:{hashlib.sha256(payload).hexdigest()}"


def _canonical_json(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def _stat_key(path: Path | None) -> tuple[int, int] | None:
    if path is None:
        return None
    try:
        stat = path.stat()
    except OSError:
        return None
    return (int(stat.st_size), int(stat.st_mtime_ns))


def _safe_file_bytes(path: Path, *, expected_name: str) -> bytes:
    if not path.is_absolute() or path.is_symlink() or not path.is_file():
        raise ValueError(f"{expected_name} must be an existing absolute non-symlink file")
    if path.name != expected_name:
        raise ValueError(f"lifecycle projection file name must be {expected_name}")
    payload = path.read_bytes()
    if not payload or len(payload) > 64 * 1024 * 1024:
        raise ValueError("lifecycle projection file size is outside the allowed range")
    return payload


def _contains_absolute_path(value: Any) -> bool:
    if isinstance(value, str):
        return bool(
            _ABSOLUTE_POSIX_PATH.match(value.strip())
            or _ABSOLUTE_WINDOWS_PATH.match(value.strip())
        )
    if isinstance(value, list):
        return any(_contains_absolute_path(item) for item in value)
    if isinstance(value, dict):
        return any(
            _contains_absolute_path(key) or _contains_absolute_path(item)
            for key, item in value.items()
        )
    return False


def _text(value: Any, field: str, *, allow_empty: bool = False) -> str:
    if not isinstance(value, str):
        raise ValueError(f"lifecycle projection field {field} must be a string")
    result = value.strip()
    if not allow_empty and not result:
        raise ValueError(f"lifecycle projection field {field} is empty")
    return result


def _source_list(value: Any, *, field: str) -> list[dict[str, Any]]:
    if not isinstance(value, list):
        raise ValueError(f"lifecycle projection field {field} must be a list")
    result: list[dict[str, Any]] = []
    for source in value:
        if not isinstance(source, dict):
            raise ValueError(f"lifecycle projection {field} contains an invalid source")
        for required in _REQUIRED_SOURCE_FIELDS:
            if required not in source:
                raise ValueError(
                    f"lifecycle projection source is missing {required}"
                )
        result.append(source)
    return result


def _policy_source_text(policy: Mapping[str, Any]) -> str:
    """Return the source cell text for the policy body, excluding references."""

    for source in policy.get("sources", []):
        if not isinstance(source, Mapping):
            continue
        column = str(source.get("column", "")).strip()
        if "参考来源" in column:
            continue
        raw_value = source.get("raw_value")
        if raw_value is None:
            continue
        text = str(raw_value).strip()
        if text:
            return text
    return ""


def _policy_has_body(policy: Mapping[str, Any]) -> bool:
    return bool(str(policy.get("text", "")).strip() or _policy_source_text(policy))


def _effective_policy_status(policy: Mapping[str, Any]) -> str:
    source_status = str(policy.get("status", "")).strip()
    if source_status == "not_applicable":
        return "not_applicable"
    if not _policy_has_body(policy):
        return "unspecified"
    return source_status or "unspecified"


def _validate_policy_row(row: Any, *, stage_title: str) -> dict[str, Any]:
    if not isinstance(row, dict):
        raise ValueError("lifecycle policy row must be an object")
    for required in _REQUIRED_ROW_FIELDS:
        if required not in row:
            raise ValueError(f"lifecycle policy row is missing {required}")
    row_id = _text(row["id"], "data_policy_rows.id")
    if _text(row["stage"], "data_policy_rows.stage") != stage_title:
        raise ValueError("lifecycle policy row stage identity does not match its parent")
    if not isinstance(row["policies"], list):
        raise ValueError("lifecycle policy row policies must be a list")
    if not row["policies"]:
        raise LifecycleProjectionValidationError(
            "policy_levels_empty",
            f"lifecycle policy row {row_id} has an empty policy level list",
        )
    _source_list(row["sources"], field="data_policy_rows.sources")
    levels: list[str] = []
    for policy in row["policies"]:
        if not isinstance(policy, dict):
            raise ValueError("lifecycle policy entry must be an object")
        for required in _REQUIRED_POLICY_FIELDS:
            if required not in policy:
                raise ValueError(f"lifecycle policy entry is missing {required}")
        for field in ("level", "label", "code", "text", "reference", "status"):
            _text(policy[field], f"policy.{field}", allow_empty=True)
        _source_list(policy["sources"], field="policy.sources")
        levels.append(str(policy["level"]).strip())
    unknown = sorted(set(levels) - set(POLICY_LEVELS))
    if unknown:
        raise LifecycleProjectionValidationError(
            "policy_levels_unknown",
            f"lifecycle policy row {row_id} contains unknown policy levels: {','.join(unknown)}",
        )
    duplicates = sorted(
        level for level in set(levels) if levels.count(level) > 1
    )
    if duplicates:
        raise LifecycleProjectionValidationError(
            "policy_levels_duplicate",
            f"lifecycle policy row {row_id} contains duplicate policy levels: {','.join(duplicates)}",
        )
    missing = [level for level in POLICY_LEVELS if level not in levels]
    if missing:
        raise LifecycleProjectionValidationError(
            "policy_levels_missing",
            f"lifecycle policy row {row_id} is missing policy levels: {','.join(missing)}",
        )
    return row


def _processes(
    payload: Mapping[str, Any],
    domain_key: str,
    lifecycle_type: str,
) -> dict[str, dict[str, Any]]:
    domain = payload.get(domain_key)
    if not isinstance(domain, dict) or not isinstance(domain.get("processes"), list):
        raise ValueError(f"lifecycle projection domain {domain_key} is incomplete")
    result: dict[str, dict[str, Any]] = {}
    for process in domain["processes"]:
        if not isinstance(process, dict):
            raise ValueError("lifecycle projection process must be an object")
        if _text(process.get("type"), "process.type") != "lifecycle_process":
            raise ValueError("lifecycle projection process type is invalid")
        code = _text(process.get("code"), "process.code")
        title = _text(process.get("title"), "process.title")
        if _text(process.get("lifecycle_type"), "process.lifecycle_type") != lifecycle_type:
            raise ValueError("lifecycle projection process lifecycle type is invalid")
        if code in result:
            raise ValueError("lifecycle projection contains duplicate stage codes")
        result[code] = process
        if lifecycle_type == "data":
            rows = process.get("data_policy_rows")
            if not isinstance(rows, list):
                raise ValueError("LC-DT stage is missing data_policy_rows")
            seen_row_ids: set[str] = set()
            for row in rows:
                validated = _validate_policy_row(row, stage_title=title)
                row_id = str(validated["id"])
                if row_id in seen_row_ids:
                    raise ValueError("lifecycle projection contains duplicate policy row ids")
                seen_row_ids.add(row_id)
    return result


def _validate_workbench(
    payload: Mapping[str, Any],
    data_stages: Mapping[str, Mapping[str, Any]],
) -> None:
    objects = payload.get("objects")
    stages = objects.get("lifecycle_stage") if isinstance(objects, dict) else None
    if not isinstance(stages, dict):
        raise ValueError("lifecycle workbench lifecycle_stage objects are missing")
    for code, process in data_stages.items():
        matches = [
            item
            for item in stages.values()
            if isinstance(item, dict)
            and str(item.get("code", "")).strip() == code
            and str(item.get("lifecycleType", "")).strip() == "data"
        ]
        if len(matches) != 1:
            raise ValueError("lifecycle workbench stage identity is incomplete")
        workbench_stage = matches[0]
        if str(workbench_stage.get("title", "")).strip() != str(process["title"]).strip():
            raise ValueError("lifecycle workbench stage title does not match")
        primary_rows = process.get("data_policy_rows")
        workbench_rows = workbench_stage.get("dataPolicyRows")
        if not isinstance(workbench_rows, list):
            raise ValueError("lifecycle workbench dataPolicyRows are missing")
        for row in workbench_rows:
            _validate_policy_row(
                row,
                stage_title=str(workbench_stage.get("title", "")).strip(),
            )
        if _canonical_json(primary_rows) != _canonical_json(workbench_rows):
            raise ValueError("lifecycle workbench policy rows do not match the primary package")


def _stage_identity(process: Mapping[str, Any]) -> dict[str, Any]:
    return {
        "code": str(process.get("code", "")),
        "title": str(process.get("title", "")),
        "lifecycle_type": str(process.get("lifecycle_type", "")),
    }


class LifecycleProjection:
    """One validated, immutable-in-practice lifecycle package snapshot."""

    def __init__(
        self,
        *,
        main_path: Path | None,
        workbench_path: Path | None,
        digest: str | None,
        generated_at: str | None,
        stages: dict[tuple[str, str], dict[str, Any]] | None,
        data_rows: dict[tuple[str, str], dict[str, Any]] | None,
        row_refs: dict[str, tuple[str, str]] | None,
        row_policy_codes: dict[str, list[str]] | None,
        enabled: bool,
        state: str,
        reason: str | None,
        consistency: str,
        configured: bool,
    ) -> None:
        self.main_path = main_path
        self.workbench_path = workbench_path
        self.digest = digest
        self.generated_at = generated_at
        self._stages = stages or {}
        self._data_rows = data_rows or {}
        self._row_refs = row_refs or {}
        self._row_policy_codes = row_policy_codes or {}
        self.enabled = bool(enabled)
        self.state = state
        self.reason = reason
        self.consistency = consistency
        self.configured = bool(configured)

    @classmethod
    def _disabled(
        cls,
        *,
        main_path: Path | None,
        workbench_path: Path | None,
        reason: str | None,
        configured: bool,
    ) -> "LifecycleProjection":
        return cls(
            main_path=main_path,
            workbench_path=workbench_path,
            digest=None,
            generated_at=None,
            stages=None,
            data_rows=None,
            row_refs=None,
            row_policy_codes=None,
            enabled=False,
            state="base_only",
            reason=reason,
            consistency="failed" if reason not in {None, "not_configured"} else "not_checked",
            configured=configured,
        )

    @classmethod
    def load(
        cls,
        *,
        main_path: Path | None,
        workbench_path: Path | None = None,
    ) -> "LifecycleProjection":
        main = Path(main_path).expanduser() if main_path is not None else None
        workbench = Path(workbench_path).expanduser() if workbench_path is not None else None
        if main is None:
            return cls._disabled(
                main_path=None,
                workbench_path=workbench,
                reason="not_configured",
                configured=False,
            )
        cache_key = (
            str(main),
            _stat_key(main),
            str(workbench) if workbench is not None else None,
            _stat_key(workbench),
        )
        with _CACHE_LOCK:
            cached = _CACHE.get(cache_key)
        if cached is not None:
            return cached

        try:
            main_bytes = _safe_file_bytes(main, expected_name=_MAIN_FILE_NAME)
            payload = json.loads(main_bytes.decode("utf-8"))
            if not isinstance(payload, dict) or _contains_absolute_path(payload):
                raise ValueError("lifecycle projection format is unsafe")
            ap_stages = _processes(
                payload,
                "application_security_development",
                "application_security_development",
            )
            dt_stages = _processes(payload, "data_lifecycle", "data")
            stages: dict[tuple[str, str], dict[str, Any]] = {}
            for lifecycle_type, values in (
                ("application_security_development", ap_stages),
                ("data", dt_stages),
            ):
                for code, process in values.items():
                    stages[(lifecycle_type, code)] = process
            if workbench is not None:
                workbench_bytes = _safe_file_bytes(
                    workbench, expected_name=_WORKBENCH_FILE_NAME
                )
                workbench_payload = json.loads(workbench_bytes.decode("utf-8"))
                if not isinstance(workbench_payload, dict) or _contains_absolute_path(
                    workbench_payload
                ):
                    raise ValueError("lifecycle workbench format is unsafe")
                _validate_workbench(workbench_payload, dt_stages)
                consistency = "matched"
            else:
                consistency = "not_checked"

            data_rows: dict[tuple[str, str], dict[str, Any]] = {}
            row_refs: dict[str, tuple[str, str]] = {}
            row_policy_codes: dict[str, list[str]] = {}
            for stage_code, process in dt_stages.items():
                for row in process["data_policy_rows"]:
                    row_id = str(row["id"])
                    data_rows[(stage_code, row_id)] = row
                    row_ref = cls.policy_ref(stage_code, row_id)
                    row_refs[row_ref] = (stage_code, row_id)
                    row_policy_codes[row_ref] = [
                        str(policy.get("code", "")).strip()
                        for policy in row["policies"]
                        if str(policy.get("code", "")).strip()
                    ]
            projection = cls(
                main_path=main,
                workbench_path=workbench,
                digest=_sha256_bytes(main_bytes),
                generated_at=str(payload.get("generated_at") or "") or None,
                stages=stages,
                data_rows=data_rows,
                row_refs=row_refs,
                row_policy_codes=row_policy_codes,
                enabled=True,
                state="projected",
                reason=None,
                consistency=consistency,
                configured=True,
            )
        except LifecycleProjectionValidationError as exc:
            projection = cls._disabled(
                main_path=main,
                workbench_path=workbench,
                reason=exc.reason,
                configured=True,
            )
        except (OSError, UnicodeError, ValueError, json.JSONDecodeError, TypeError) as exc:
            reason = "invalid_format"
            message = str(exc).casefold()
            if "missing" in message or "existing" in message or "file" in message:
                reason = "missing_package"
            projection = cls._disabled(
                main_path=main,
                workbench_path=workbench,
                reason=reason,
                configured=True,
            )
        with _CACHE_LOCK:
            _CACHE[cache_key] = projection
        return projection

    @staticmethod
    def policy_ref(stage_code: str, row_id: str) -> str:
        return (
            "base:derived_lifecycle_policy:"
            f"{quote(str(stage_code), safe='')}:{quote(str(row_id), safe='')}"
        )

    @staticmethod
    def policy_relation_ref(stage_ref: str, policy_ref: str) -> str:
        return (
            "base:derived_relation:lifecycle_contains_policy:"
            f"{quote(str(stage_ref), safe='')}:{quote(str(policy_ref), safe='')}"
        )

    @property
    def cursor_version(self) -> str:
        if self.enabled and self.digest:
            return f"{PROJECTION_CONTRACT_VERSION}:{self.digest}"
        return f"base-only:{self.reason or 'disabled'}"

    @property
    def policy_refs(self) -> tuple[str, ...]:
        return tuple(sorted(self._row_refs)) if self.enabled else ()

    def warning(self) -> str | None:
        if not self.configured or self.enabled:
            return None
        return f"lifecycle_projection:{self.state}:{self.reason or 'unknown'}"

    def version_metadata(self) -> dict[str, Any]:
        result: dict[str, Any] = {
            "state": self.state,
            "projection_source": PROJECTION_SOURCE,
            "approval_status": "not_asserted",
            "consistency": self.consistency,
        }
        if self.reason:
            result["reason"] = self.reason
        if self.digest:
            result["projection_digest"] = self.digest
            result["projection_version"] = self.cursor_version
        if self.generated_at:
            result["generated_at"] = self.generated_at
        return result

    def for_base_stages(
        self,
        base_stages: Iterable[Mapping[str, Any]],
    ) -> "LifecycleProjection":
        if not self.enabled:
            return self
        base_keys: set[tuple[str, str]] = set()
        for item in base_stages:
            code = str(item.get("code", "")).strip()
            lifecycle_type = str(item.get("lifecycle_type", "")).strip()
            title = str(item.get("title", item.get("display_name", ""))).strip()
            if not code or not lifecycle_type:
                return self._copy_disabled("stage_identity_mismatch")
            key = (lifecycle_type, code)
            if key in base_keys:
                return self._copy_disabled("stage_identity_mismatch")
            base_keys.add(key)
            process = self._stages.get(key)
            if process is None or str(process.get("title", "")).strip() != title:
                return self._copy_disabled("stage_identity_mismatch")
        if base_keys != set(self._stages):
            return self._copy_disabled("stage_identity_mismatch")
        return self

    def _copy_disabled(self, reason: str) -> "LifecycleProjection":
        clone = copy.copy(self)
        clone.enabled = False
        clone.state = "base_only"
        clone.reason = reason
        clone.consistency = "failed"
        return clone

    def stage(self, lifecycle_type: str, code: str) -> dict[str, Any] | None:
        return self._stages.get((str(lifecycle_type), str(code))) if self.enabled else None

    def data_stage(self, code: str) -> dict[str, Any] | None:
        return self.stage("data", code)

    def data_rows(self, stage_code: str) -> list[dict[str, Any]]:
        if not self.enabled:
            return []
        process = self.data_stage(stage_code)
        if process is None:
            return []
        return [
            self._data_rows[(str(stage_code), str(row["id"]))]
            for row in process.get("data_policy_rows", [])
            if (str(stage_code), str(row.get("id", ""))) in self._data_rows
        ]

    def stage_summary(self, stage_code: str) -> dict[str, Any] | None:
        process = self.data_stage(stage_code)
        if process is None:
            return None
        rows = self.data_rows(stage_code)
        return {
            "derived": True,
            "projection_source": PROJECTION_SOURCE,
            "approval_status": "not_asserted",
            "projection_version": self.cursor_version,
            "projection_digest": self.digest,
            "generated_at": self.generated_at,
            "consistency": self.consistency,
            "coverage": "lc-dt-policy-rows",
            "stage_identity": _stage_identity(process),
            "policy_row_count": len(rows),
            "policy_item_count": sum(len(row.get("policies", [])) for row in rows),
        }

    def row_payload(self, row_ref: str) -> dict[str, Any] | None:
        if not self.enabled:
            return None
        identity = self._row_refs.get(str(row_ref))
        if identity is None:
            return None
        stage_code, row_id = identity
        row = self._data_rows.get((stage_code, row_id))
        process = self.data_stage(stage_code)
        if row is None or process is None:
            return None
        payload = copy.deepcopy(row)
        for policy in payload.get("policies", []):
            if not isinstance(policy, dict):
                continue
            policy["source_status"] = policy.get("status", "")
            policy["status"] = _effective_policy_status(policy)
        payload.update(
            {
                "derived": True,
                "projection_source": PROJECTION_SOURCE,
                "approval_status": "not_asserted",
                "projection_version": self.cursor_version,
                "projection_digest": self.digest,
                "generated_at": self.generated_at,
                "consistency": self.consistency,
                "coverage": "lc-dt-policy-row",
                "stage_identity": _stage_identity(process),
            }
        )
        return payload

    def row_object(self, row_ref: str) -> dict[str, Any] | None:
        payload = self.row_payload(row_ref)
        identity = self._row_refs.get(str(row_ref))
        if payload is None or identity is None:
            return None
        stage_code, row_id = identity
        process = self.data_stage(stage_code)
        if process is None:
            return None
        policies = payload.get("policies", [])
        codes = [
            str(policy.get("code", "")).strip()
            for policy in policies
            if isinstance(policy, dict) and str(policy.get("code", "")).strip()
        ]
        text_parts: list[str] = []
        for policy in policies:
            if not isinstance(policy, dict):
                continue
            code = str(policy.get("code", "")).strip()
            text = str(policy.get("text", ""))
            reference = str(policy.get("reference", ""))
            prefix = f"{code}: " if code else ""
            text_parts.append(f"{prefix}{text}" + (f"（参考：{reference}）" if reference else ""))
        description = "\n".join(text_parts)
        display_name = f"{stage_code} / {row_id}"
        result: dict[str, Any] = {
            "canonical_ref": str(row_ref),
            "object_type": POLICY_OBJECT_TYPE,
            "display_name": display_name,
            "status": "derived",
            "definition": display_name,
            "description": description,
            "business_metadata": {"lifecycle_projection": payload},
        }
        if codes:
            result["code"] = codes[0]
        category = str(payload.get("category", "")).strip()
        if category:
            result["category"] = category
        return result

    def row_search_item(self, row_ref: str) -> dict[str, Any] | None:
        item = self.row_object(row_ref)
        summary = self.row_payload(row_ref)
        if item is None or summary is None:
            return None
        item["description"] = _short_text(item.get("description", ""))
        item["definition"] = _short_text(item.get("definition", ""))
        item["business_metadata"] = {
            "lifecycle_projection": {
                key: summary[key]
                for key in (
                    "derived",
                    "projection_source",
                    "approval_status",
                    "projection_version",
                    "projection_digest",
                    "generated_at",
                    "consistency",
                    "coverage",
                    "stage_identity",
                    "id",
                    "category",
                    "sequence",
                )
                if key in summary
            }
        }
        return item

    def row_search_values(self, row_ref: str) -> tuple[str, ...]:
        payload = self.row_payload(row_ref)
        identity = self._row_refs.get(str(row_ref))
        if payload is None or identity is None:
            return ()
        stage_code, _row_id = identity
        process = self.data_stage(stage_code) or {}
        values: list[str] = [
            str(row_ref),
            stage_code,
            str(process.get("title", "")),
            "LC-DT",
            str(payload.get("id", "")),
            str(payload.get("category", "")),
            str(payload.get("sequence", "")),
            PROJECTION_SOURCE,
        ]
        for policy in payload.get("policies", []):
            if isinstance(policy, dict):
                values.extend(
                    str(policy.get(field, ""))
                    for field in ("level", "label", "code", "text", "reference", "status")
                )
        for field in (
            "technical_services",
            "technology_modules",
            "technical_measures",
            "module_or_measure_items",
        ):
            for value in payload.get(field, []):
                if isinstance(value, dict):
                    values.extend(
                        str(value.get(key, "")) for key in ("code", "title", "name", "description")
                    )
        return tuple(value for value in values if value)

    def identifier_candidates(
        self,
        *,
        code: str | None = None,
        name: str | None = None,
    ) -> list[dict[str, Any]]:
        if not self.enabled:
            return []
        result: list[dict[str, Any]] = []
        for row_ref in sorted(self._row_refs):
            item = self.row_object(row_ref)
            if item is None:
                continue
            if name is not None:
                result.append(
                    {
                        "stable_ref": row_ref,
                        "object_type": POLICY_OBJECT_TYPE,
                        "code": None,
                        "display_name": item["display_name"],
                        "metadata_json": "{}",
                    }
                )
            else:
                for policy_code in self._row_policy_codes.get(row_ref, []):
                    result.append(
                        {
                            "stable_ref": row_ref,
                            "object_type": POLICY_OBJECT_TYPE,
                            "code": policy_code,
                            "display_name": item["display_name"],
                            "metadata_json": "{}",
                        }
                    )
        return result

    def relations_for_stage(
        self,
        stage: Mapping[str, Any],
    ) -> list[dict[str, Any]]:
        if not self.enabled or str(stage.get("object_type", "")) != "lifecycle_process":
            return []
        stage_code = str(stage.get("code", "")).strip()
        process = self.data_stage(stage_code)
        if process is None:
            return []
        result: list[dict[str, Any]] = []
        for ordinal, row in enumerate(self.data_rows(stage_code), start=1):
            row_ref = self.policy_ref(stage_code, str(row["id"]))
            row_object = self.row_object(row_ref)
            if row_object is None:
                continue
            relation: dict[str, Any] = {
                "relation_ref": self.policy_relation_ref(
                    str(stage["canonical_ref"]), row_ref
                ),
                "relation_type": POLICY_RELATION_TYPE,
                "relation_label": POLICY_RELATION_LABEL,
                "source_ref": str(stage["canonical_ref"]),
                "source_type": str(stage.get("object_type", "lifecycle_process")),
                "source_code": stage_code,
                "source_name": str(stage.get("display_name", process.get("title", ""))),
                "source_definition": str(stage.get("definition", process.get("description", ""))),
                "target_ref": row_ref,
                "target_type": POLICY_OBJECT_TYPE,
                "target_code": str(row_object.get("code", "")),
                "target_name": str(row_object.get("display_name", "")),
                "target_definition": str(row_object.get("description", "")),
                "confidence": "derived",
                "relation_owner": PROJECTION_SOURCE,
                "business_metadata": {
                    "lifecycle_projection": self.row_payload(row_ref),
                },
                "_relation_scope": POLICY_RELATION_SCOPE,
                "_projection_other_endpoint": "target",
                "ordinal": ordinal,
            }
            result.append(relation)
        return result

    def row_stage_code(self, row_ref: str) -> str | None:
        identity = self._row_refs.get(str(row_ref))
        return identity[0] if identity is not None else None

    def source_entries(self, row_ref: str) -> list[dict[str, Any]]:
        payload = self.row_payload(row_ref)
        if payload is None:
            return []
        entries: list[dict[str, Any]] = []
        entries.extend(payload.get("sources", []))
        for policy in payload.get("policies", []):
            if isinstance(policy, dict):
                entries.extend(policy.get("sources", []))
        return _dedupe_sources(entries)

    def stage_source_entries(self, stage_code: str) -> list[dict[str, Any]]:
        process = self.data_stage(stage_code)
        if process is None:
            return []
        return _dedupe_sources(process.get("sources", []))


def _short_text(value: Any, maximum: int = 280) -> str:
    text = str(value or "").strip()
    return text if len(text) <= maximum else text[: maximum - 1].rstrip() + "…"


def _dedupe_sources(values: Iterable[Any]) -> list[dict[str, Any]]:
    result: list[dict[str, Any]] = []
    seen: set[str] = set()
    for value in values:
        if not isinstance(value, dict):
            continue
        projected = {
            key: value.get(key)
            for key in _REQUIRED_SOURCE_FIELDS
            if key in value
        }
        identity = _canonical_json(projected)
        if identity in seen:
            continue
        seen.add(identity)
        result.append(projected)
    return result
