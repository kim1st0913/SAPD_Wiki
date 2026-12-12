"""Fail-closed, read-only overlays for existing content fragments.

This is an append-only query projection.  It never creates a content object or
relation and never replaces the formal fragment body or notes.  A manifest is
accepted only when its source files and fragment bindings still match the
formal content document and fragment identities.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Mapping


PROJECTION_VERSION = "content-supplemental-v1"
PROJECTION_SOURCE = "readonly_content_supplemental_projection"
BODY_STATUS = "source_visible_text"
CURRENT_AUTHORITY = "formal_database"
SOURCE_ROLE_REFERENCE_ONLY = "reference_only"
SOURCE_ROLE_EXAMPLE = "source_example"
SOURCE_ROLE_VALUES = frozenset(
    (SOURCE_ROLE_REFERENCE_ONLY, SOURCE_ROLE_EXAMPLE)
)
CONFLICT_STATUS_NONE = "none"
CONFLICT_STATUS_SOURCE_VERSION = "source_version_conflict"
CONFLICT_STATUS_VALUES = frozenset(
    (CONFLICT_STATUS_NONE, CONFLICT_STATUS_SOURCE_VERSION)
)
_HEX64 = frozenset("0123456789abcdef")
_DEFAULT_SOURCE_ROOT = "frontend_data"
_ALLOWED_SOURCE_ROOTS = frozenset(
    ("frontend_data", "frontend_assets", "raw_samples")
)
_SOURCE_TEXT_COVERAGE_KEYS = frozenset(("status", "scope", "limitations"))
_SOURCE_TEXT_COVERAGE_STATUSES = frozenset(
    ("partial", "complete_for_declared_region", "not_declared")
)
_SOURCE_TEXT_COVERAGE_LIMITATIONS = frozenset(
    (
        "coverage_not_declared",
        "focus_title_suffixes_occluded",
        "ia_definition_bottom_truncated",
        "subsequent_rows_outside_page",
        "background_not_covered",
        "thumbnail_not_covered",
        "connections_not_covered",
        "unreadable_content_not_covered",
        "blank_cells_not_transcribed",
        "non_label_diagram_content_not_covered",
        "unpaired_type_component_mapping_not_covered",
        "out_of_region_content_not_covered",
    )
)


def _json_text(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def _sha256_text(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _valid_sha256(value: Any) -> bool:
    text = str(value or "").strip().lower()
    return len(text) == 64 and set(text) <= _HEX64


def _controlled_load_reason(exc: BaseException) -> str:
    """Map loader failures to bounded reasons without echoing host paths."""

    if isinstance(exc, PermissionError):
        return "controlled_file_unreadable"
    if isinstance(exc, (FileNotFoundError, NotADirectoryError)):
        return "controlled_file_missing"
    if isinstance(exc, OSError):
        return "controlled_file_error"
    if isinstance(exc, json.JSONDecodeError):
        return "manifest_json_invalid"
    message = str(exc)
    reason_map = (
        ("escapes the controlled content root", "path_outside_controlled_root"),
        ("source asset hash mismatch", "source_asset_hash_mismatch"),
        ("visual asset hash mismatch", "visual_asset_hash_mismatch"),
        ("formal document asset hash mismatch", "formal_document_hash_mismatch"),
        ("formal document format mismatch", "formal_document_format_mismatch"),
        ("formal fragment hash mismatch", "formal_fragment_hash_mismatch"),
        ("formal fragment location mismatch", "formal_fragment_location_mismatch"),
        ("formal fragment is unavailable", "formal_fragment_missing"),
        ("review explanation leaked into body", "review_text_in_source_body"),
        ("source location is invalid", "source_location_invalid"),
        ("relative controlled path", "path_invalid"),
        ("manifest schema version is unsupported", "manifest_schema_unsupported"),
        ("manifest mode is not a readonly fragment overlay", "manifest_mode_invalid"),
        ("controlled content root is invalid", "controlled_root_invalid"),
        ("controlled source root is unavailable", "controlled_root_unavailable"),
    )
    for marker, reason in reason_map:
        if marker in message:
            return reason
    return "manifest_invalid"


def _safe_relative_path(value: Any) -> Path | None:
    raw = str(value or "").strip()
    if not raw:
        return None
    candidate = Path(raw)
    if candidate.is_absolute() or ".." in candidate.parts:
        return None
    return candidate


def _source_body(raw_entry: Mapping[str, Any], fragment_ref: str) -> str:
    """Normalize source_text plus visible labels without importing review prose."""

    source_text = raw_entry.get("source_text")
    if not isinstance(source_text, str) or not source_text.strip():
        raise ValueError(f"visible body is missing: {fragment_ref}")
    labels = raw_entry.get("visible_english_labels", ())
    if labels is None:
        labels = ()
    if not isinstance(labels, (list, tuple)):
        raise ValueError(f"visible English labels are invalid: {fragment_ref}")
    body_text = source_text
    for label in labels:
        if not isinstance(label, str) or not label.strip():
            raise ValueError(f"visible English label is invalid: {fragment_ref}")
        if label not in body_text:
            body_text += "\n" + label
    return body_text


_SOURCE_LOCATION_KEYS = frozenset(("page", "slide", "section", "region"))


def _safe_location_value(value: Any) -> bool:
    if isinstance(value, bool) or value in (None, ""):
        return False
    if isinstance(value, int):
        return value > 0
    if not isinstance(value, str):
        return False
    text = value.strip()
    return bool(
        text
        and len(text) <= 256
        and "\x00" not in text
        and not text.startswith(("/", "\\", "~"))
        and "://" not in text
        and "\\" not in text
    )


def _normalize_source_location(
    raw_entry: Mapping[str, Any],
    fragment_ref: str,
) -> dict[str, Any]:
    source_location = raw_entry.get("source_location")
    if source_location is not None:
        if not isinstance(source_location, Mapping):
            raise ValueError(f"source location is invalid: {fragment_ref}")
        if set(source_location) - _SOURCE_LOCATION_KEYS:
            raise ValueError(f"source location is invalid: {fragment_ref}")
        location = {
            key: source_location[key]
            for key in _SOURCE_LOCATION_KEYS
            if key in source_location
        }
    else:
        location = {
            key: raw_entry.get(f"source_{key}")
            for key in _SOURCE_LOCATION_KEYS
            if raw_entry.get(f"source_{key}") not in (None, "")
        }
        if raw_entry.get("region_key") not in (None, ""):
            location["region"] = raw_entry["region_key"]
    if not location or any(not _safe_location_value(value) for value in location.values()):
        raise ValueError(f"source location is invalid: {fragment_ref}")
    return location


def _source_text_coverage(
    raw_value: Any,
    *,
    source_location: Mapping[str, Any],
    fragment_ref: str,
) -> dict[str, Any]:
    """Parse bounded source-text coverage without accepting free-form review data."""

    if raw_value is None:
        return {
            "status": "not_declared",
            "scope": dict(source_location),
            "limitations": ["coverage_not_declared"],
        }
    if not isinstance(raw_value, Mapping):
        raise ValueError(f"source text coverage is invalid: {fragment_ref}")
    if set(raw_value) != _SOURCE_TEXT_COVERAGE_KEYS:
        raise ValueError(f"source text coverage is invalid: {fragment_ref}")

    status = raw_value.get("status")
    if not isinstance(status, str) or status not in _SOURCE_TEXT_COVERAGE_STATUSES:
        raise ValueError(f"source text coverage is invalid: {fragment_ref}")

    scope = raw_value.get("scope")
    if not isinstance(scope, Mapping) or set(scope) - _SOURCE_LOCATION_KEYS:
        raise ValueError(f"source text coverage is invalid: {fragment_ref}")
    normalized_scope = dict(scope)
    if (
        not normalized_scope
        or any(not _safe_location_value(value) for value in normalized_scope.values())
        or normalized_scope != dict(source_location)
    ):
        raise ValueError(f"source text coverage is invalid: {fragment_ref}")

    limitations = raw_value.get("limitations")
    if not isinstance(limitations, (list, tuple)):
        raise ValueError(f"source text coverage is invalid: {fragment_ref}")
    if not 1 <= len(limitations) <= 8:
        raise ValueError(f"source text coverage is invalid: {fragment_ref}")
    if any(
        not isinstance(marker, str)
        or marker not in _SOURCE_TEXT_COVERAGE_LIMITATIONS
        for marker in limitations
    ):
        raise ValueError(f"source text coverage is invalid: {fragment_ref}")
    if len(set(limitations)) != len(limitations):
        raise ValueError(f"source text coverage is invalid: {fragment_ref}")
    if status == "not_declared":
        if list(limitations) != ["coverage_not_declared"]:
            raise ValueError(f"source text coverage is invalid: {fragment_ref}")
    elif "coverage_not_declared" in limitations:
        raise ValueError(f"source text coverage is invalid: {fragment_ref}")
    return {
        "status": status,
        "scope": normalized_scope,
        "limitations": list(limitations),
    }


def _same_location_value(expected: str, actual: Any) -> bool:
    if expected.isdigit() and isinstance(actual, int):
        return int(expected) == actual
    if expected.isdigit() and isinstance(actual, str) and actual.strip().isdigit():
        return int(expected) == int(actual.strip())
    return expected == str(actual)


def _formal_location_matches(
    location: Mapping[str, Any],
    base: Mapping[str, Any],
) -> bool:
    """Ensure the supplement points at the same formal page/slide/section."""

    locator = str(base.get("source_locator") or "")
    if locator.startswith("pdf-page:"):
        expected_key, prefix = "page", "pdf-page:"
    elif locator.startswith("pptx-slide:"):
        expected_key, prefix = "slide", "pptx-slide:"
    elif locator.startswith("html-section:"):
        expected_key, prefix = "section", "html-section:"
    elif locator.startswith("manual-region:"):
        expected_key, prefix = "region", "manual-region:"
    else:
        return False
    expected = locator[len(prefix) :].split("#", 1)[0].strip()
    if not expected or expected_key not in location:
        return False
    if not _same_location_value(expected, location[expected_key]):
        return False
    for key in ("page", "slide", "section"):
        if key in location and key != expected_key:
            # A manual catalog region may additionally bind the page in the
            # source asset, but a formal page/slide/section cannot change type.
            if not (expected_key == "region" and key == "page"):
                return False
    return True


def _source_fragment_hash(
    *,
    fragment_ref: str,
    source_location: Mapping[str, Any],
    source_asset_hash: str,
    body_text: str,
) -> str:
    return _sha256_text(
        _json_text(
            {
                "fragment_ref": fragment_ref,
                "source_location": dict(source_location),
                "source_asset_hash": source_asset_hash,
                "body_text": body_text,
            }
        )
    )


@dataclass(frozen=True)
class SupplementalEntry:
    """A supplemental body bound to one already-existing fragment ref."""

    fragment_ref: str
    document_ref: str
    document_format: str
    fragment_type: str
    title: str
    ordinal: int
    base_source_locator: str
    base_extraction_status: str
    base_body: str
    notes: str
    document_title: str
    source_asset_hash: str
    source_file_name: str
    source_location: Mapping[str, Any]
    source_locator: str
    extraction_method: str
    body_text: str
    body_status: str
    base_content_hash: str
    source_fragment_hash: str
    supplemental_body_hash: str
    visual_asset_hash: str | None
    base_metadata: Mapping[str, Any]
    review_metadata: Mapping[str, Any]
    source_text_coverage: Mapping[str, Any]
    source_role: str
    conflict_status: str

    @property
    def default_search_allowed(self) -> bool:
        return self.conflict_status != CONFLICT_STATUS_SOURCE_VERSION

    def metadata(self) -> dict[str, Any]:
        """Return provenance metadata without exposing review prose or paths."""

        projection: dict[str, Any] = {
            "projection_source": PROJECTION_SOURCE,
            "projection_version": PROJECTION_VERSION,
            "body_status": self.body_status,
            "source_asset_hash": self.source_asset_hash,
            "source_fragment_hash": self.source_fragment_hash,
            "supplemental_body_hash": self.supplemental_body_hash,
            "base_fragment_hash": self.base_content_hash,
            "source_location": dict(self.source_location),
            "source_region_ref": self.fragment_ref,
            "source_locator": self.source_locator,
            "extraction_method": self.extraction_method,
            "review": dict(self.review_metadata),
            "source_text_coverage": dict(self.source_text_coverage),
            "current_authority": CURRENT_AUTHORITY,
            "source_role": self.source_role,
            "conflict_status": self.conflict_status,
            "default_current_search": (
                "allowed" if self.default_search_allowed else "excluded"
            ),
        }
        if self.visual_asset_hash:
            projection["visual_asset_hash"] = self.visual_asset_hash
        for key in ("page", "slide", "section", "region"):
            if key in self.source_location:
                projection[f"source_{key}"] = self.source_location[key]
        return {"content_supplemental_projection": projection}

    def evidence(self) -> dict[str, Any]:
        evidence_identity = "\x00".join(
            (
                self.fragment_ref,
                self.source_asset_hash,
                self.source_locator,
                self.source_fragment_hash,
            )
        )
        item: dict[str, Any] = {
            "evidence_ref": "base:supplemental:evidence:" + _sha256_text(evidence_identity),
            "canonical_ref": self.fragment_ref,
            "file_name": self.source_file_name,
            "file_type": self.document_format,
            "source_hash": self.source_asset_hash,
            "content_location": self.source_locator,
            "source_region_ref": self.fragment_ref,
            "source_fragment_hash": self.source_fragment_hash,
            "base_fragment_hash": self.base_content_hash,
            "extraction_method": self.extraction_method,
            "evidence_hash": self.source_fragment_hash,
            "evidence_kind": PROJECTION_SOURCE,
            "projection_version": PROJECTION_VERSION,
            "current_authority": CURRENT_AUTHORITY,
            "source_role": self.source_role,
            "conflict_status": self.conflict_status,
            "source_text_coverage": dict(self.source_text_coverage),
            "default_current_search": (
                "allowed" if self.default_search_allowed else "excluded"
            ),
            "excerpt_included": False,
        }
        for key in ("page", "slide", "section", "region"):
            if key in self.source_location:
                item[f"source_{key}"] = self.source_location[key]
        if self.visual_asset_hash:
            item["visual_asset_hash"] = self.visual_asset_hash
        return item


@dataclass(frozen=True)
class ContentSupplementalProjection:
    state: str
    manifest_digest: str | None
    entries_by_ref: Mapping[str, SupplementalEntry]
    warnings: tuple[str, ...]
    source_asset_hashes: tuple[str, ...]

    @classmethod
    def disabled(
        cls,
        *,
        state: str = "unconfigured",
        warnings: tuple[str, ...] = (),
    ) -> "ContentSupplementalProjection":
        return cls(state, None, {}, warnings, ())

    @classmethod
    def load(
        cls,
        path: Path | None,
        *,
        content_root: Path | None = None,
        content_roots: Mapping[str, Path] | None = None,
        base_fragment_resolver: Callable[[str], Mapping[str, Any] | None],
    ) -> "ContentSupplementalProjection":
        if path is None:
            return cls.disabled()
        candidate = Path(path)
        if not candidate.is_absolute() or candidate.is_symlink() or not candidate.is_file():
            return cls.disabled(
                state="disabled",
                warnings=("content supplemental projection unavailable: manifest file is missing",),
            )
        if content_root is None:
            if not content_roots:
                return cls.disabled(
                    state="disabled",
                    warnings=(
                        "content supplemental projection disabled: "
                        "controlled content root is missing",
                    ),
                )
        try:
            roots: dict[str, Path] = {}
            if content_roots:
                for root_name, root_value in content_roots.items():
                    name = str(root_name or "").strip()
                    if name not in _ALLOWED_SOURCE_ROOTS:
                        raise ValueError("controlled source root is unavailable")
                    root = Path(root_value)
                    if (
                        not root.is_absolute()
                        or root.is_symlink()
                        or not root.is_dir()
                    ):
                        raise ValueError("controlled content root is invalid")
                    roots[name] = root.resolve(strict=True)
            if content_root is not None:
                root = Path(content_root)
                if (
                    not root.is_absolute()
                    or root.is_symlink()
                    or not root.is_dir()
                ):
                    raise ValueError("controlled content root is invalid")
                roots.setdefault(_DEFAULT_SOURCE_ROOT, root.resolve(strict=True))
            if not roots:
                raise ValueError("controlled source root is unavailable")
            manifest_digest = _sha256_file(candidate)
            payload = json.loads(candidate.read_text(encoding="utf-8"))
            entries, parse_warnings = cls._parse_manifest(
                payload,
                content_roots=roots,
                base_fragment_resolver=base_fragment_resolver,
            )
            if not entries:
                return cls.disabled(
                    state="disabled",
                    warnings=tuple(
                        "content supplemental projection disabled: " + warning
                        for warning in (parse_warnings or ("no_valid_entries",))
                    ),
                )
        except Exception as exc:  # noqa: BLE001 - optional projection fails closed.
            return cls.disabled(
                state="disabled",
                warnings=(
                    "content supplemental projection disabled: "
                    f"{_controlled_load_reason(exc)}",
                ),
            )
        return cls(
            state="enabled",
            manifest_digest=manifest_digest,
            entries_by_ref={entry.fragment_ref: entry for entry in entries},
            warnings=tuple(
                "content supplemental projection fallback: " + warning
                for warning in parse_warnings
            ),
            source_asset_hashes=tuple(sorted({entry.source_asset_hash for entry in entries})),
        )

    @classmethod
    def _parse_manifest(
        cls,
        payload: Any,
        *,
        content_roots: Mapping[str, Path],
        base_fragment_resolver: Callable[[str], Mapping[str, Any] | None],
    ) -> tuple[tuple[SupplementalEntry, ...], tuple[str, ...]]:
        if not isinstance(payload, Mapping):
            raise ValueError("manifest must be an object")
        if payload.get("schema_version") != PROJECTION_VERSION:
            raise ValueError("manifest schema version is unsupported")
        if payload.get("mode") != "readonly_existing_fragment_overlay":
            raise ValueError("manifest mode is not a readonly fragment overlay")
        for field in ("formal_write", "new_objects", "new_relations"):
            if payload.get(field) is not False:
                raise ValueError(f"manifest {field} must be false")
        documents = payload.get("documents")
        if not isinstance(documents, list) or not documents:
            raise ValueError("manifest documents are missing")

        def resolve_existing(relative: Any, label: str, root: Path) -> Path:
            safe = _safe_relative_path(relative)
            if safe is None:
                raise ValueError(f"{label} must be a relative controlled path")
            raw_path = root / safe
            resolved = raw_path.resolve(strict=True)
            if root != resolved and root not in resolved.parents:
                raise ValueError(f"{label} escapes the controlled content root")
            if raw_path.is_symlink() or not resolved.is_file():
                raise ValueError(f"{label} is not a regular file")
            return resolved

        entries: list[SupplementalEntry] = []
        warnings: list[str] = []
        seen_refs: set[str] = set()
        for document in documents:
            if not isinstance(document, Mapping):
                raise ValueError("manifest document entry must be an object")
            document_ref = str(document.get("document_ref") or "").strip()
            if not document_ref.startswith("base:content_document:"):
                raise ValueError("document_ref is outside the base content namespace")
            source_root_name = str(
                document.get("source_root") or _DEFAULT_SOURCE_ROOT
            ).strip()
            document_source_role = str(
                document.get("source_role") or SOURCE_ROLE_REFERENCE_ONLY
            ).strip()
            document_conflict_status = str(
                document.get("conflict_status") or CONFLICT_STATUS_NONE
            ).strip()
            if document_source_role not in SOURCE_ROLE_VALUES:
                raise ValueError("supplemental source role is invalid")
            if document_conflict_status not in CONFLICT_STATUS_VALUES:
                raise ValueError("supplemental conflict status is invalid")
            source_root = content_roots.get(source_root_name)
            if source_root is None:
                warnings.append("controlled_root_unavailable")
                continue
            source_asset_hash = str(document.get("source_asset_hash") or "").strip().lower()
            if not _valid_sha256(source_asset_hash):
                raise ValueError(f"invalid source asset hash for {document_ref}")
            source_asset = resolve_existing(
                document.get("source_asset_path"),
                "source asset path",
                source_root,
            )
            if _sha256_file(source_asset) != source_asset_hash:
                raise ValueError(f"source asset hash mismatch for {document_ref}")
            source_file_name = str(document.get("source_file_name") or "").strip()
            if not source_file_name or "/" in source_file_name or "\\" in source_file_name:
                raise ValueError(f"source file name is invalid for {document_ref}")
            declared_format = str(document.get("format") or "").strip()
            raw_entries = document.get("entries")
            if not isinstance(raw_entries, list) or not raw_entries:
                raise ValueError(f"supplemental entries are missing for {document_ref}")
            for raw_entry in raw_entries:
                if not isinstance(raw_entry, Mapping):
                    raise ValueError("supplemental entry must be an object")
                fragment_ref = str(raw_entry.get("fragment_ref") or "").strip()
                if not fragment_ref.startswith(document_ref + ":"):
                    raise ValueError(f"fragment ref is not owned by {document_ref}")
                if fragment_ref in seen_refs:
                    raise ValueError(f"duplicate supplemental fragment {fragment_ref}")
                seen_refs.add(fragment_ref)
                base = base_fragment_resolver(fragment_ref)
                if not isinstance(base, Mapping):
                    raise ValueError(f"formal fragment is unavailable: {fragment_ref}")
                if str(base.get("document_ref") or "") != document_ref:
                    raise ValueError(f"formal fragment document mismatch: {fragment_ref}")
                formal_asset_hash = str(base.get("document_source_asset_hash") or "").strip().lower()
                if formal_asset_hash != source_asset_hash:
                    raise ValueError(f"formal document asset hash mismatch: {fragment_ref}")
                formal_format = str(base.get("document_format") or "").strip()
                if declared_format and formal_format != declared_format:
                    raise ValueError(f"formal document format mismatch: {fragment_ref}")
                base_content_hash = str(raw_entry.get("base_content_hash") or "").strip().lower()
                if not _valid_sha256(base_content_hash) or str(base.get("content_hash")) != base_content_hash:
                    raise ValueError(f"formal fragment hash mismatch: {fragment_ref}")
                body_status = str(raw_entry.get("body_status") or "").strip()
                if body_status != BODY_STATUS:
                    raise ValueError(f"body status is not source-visible: {fragment_ref}")
                body_text = _source_body(raw_entry, fragment_ref)
                if any(
                    marker in body_text
                    for marker in ("复核边界", "review_notes", "review notes", "readable_range", "覆盖说明")
                ):
                    raise ValueError(f"review explanation leaked into body: {fragment_ref}")
                location = _normalize_source_location(raw_entry, fragment_ref)
                if not _formal_location_matches(location, base):
                    raise ValueError(f"formal fragment location mismatch: {fragment_ref}")
                source_text_coverage = _source_text_coverage(
                    raw_entry.get("source_text_coverage"),
                    source_location=location,
                    fragment_ref=fragment_ref,
                )
                source_region_ref = str(raw_entry.get("source_region_ref") or "").strip()
                if source_region_ref and source_region_ref != fragment_ref:
                    raise ValueError(f"source region ref mismatch: {fragment_ref}")
                source_locator = str(raw_entry.get("source_locator") or "").strip()
                if not source_locator:
                    raise ValueError(f"source locator is missing: {fragment_ref}")
                visual_path_value = raw_entry.get("visual_asset_path", raw_entry.get("region_image_path"))
                visual_hash = str(
                    raw_entry.get("visual_asset_hash", raw_entry.get("region_image_hash", ""))
                    or ""
                ).strip().lower()
                if (visual_path_value in (None, "")) != (visual_hash == ""):
                    raise ValueError(f"visual asset binding is incomplete: {fragment_ref}")
                if visual_path_value not in (None, ""):
                    if not _valid_sha256(visual_hash):
                        raise ValueError(f"visual asset hash is invalid: {fragment_ref}")
                    visual_root_name = str(
                        raw_entry.get("visual_asset_root") or source_root_name
                    ).strip()
                    visual_root = content_roots.get(visual_root_name)
                    if visual_root is None:
                        raise ValueError("controlled source root is unavailable")
                    visual_path = resolve_existing(
                        visual_path_value,
                        "visual asset path",
                        visual_root,
                    )
                    if _sha256_file(visual_path) != visual_hash:
                        raise ValueError(f"visual asset hash mismatch: {fragment_ref}")
                source_fragment_hash = str(raw_entry.get("source_fragment_hash") or "").strip().lower()
                expected_fragment_hash = _source_fragment_hash(
                    fragment_ref=fragment_ref,
                    source_location=location,
                    source_asset_hash=source_asset_hash,
                    body_text=body_text,
                )
                if source_fragment_hash != expected_fragment_hash:
                    raise ValueError(f"source fragment hash mismatch: {fragment_ref}")
                review = raw_entry.get("review")
                if not isinstance(review, Mapping):
                    review = {}
                authority = raw_entry.get("authority")
                if authority is None:
                    authority = {}
                if not isinstance(authority, Mapping):
                    raise ValueError("supplemental authority metadata is invalid")
                source_role = str(
                    raw_entry.get(
                        "source_role",
                        authority.get("source_role", document_source_role),
                    )
                    or document_source_role
                ).strip()
                conflict_status = str(
                    raw_entry.get(
                        "conflict_status",
                        authority.get("conflict_status", document_conflict_status),
                    )
                    or document_conflict_status
                ).strip()
                if source_role not in SOURCE_ROLE_VALUES:
                    raise ValueError("supplemental source role is invalid")
                if conflict_status not in CONFLICT_STATUS_VALUES:
                    raise ValueError("supplemental conflict status is invalid")
                base_metadata = base.get("metadata")
                if not isinstance(base_metadata, Mapping):
                    base_metadata = {}
                safe_review = {
                    key: str(review[key])
                    for key in ("candidate_revision", "review_status")
                    if review.get(key) not in (None, "")
                }
                entries.append(
                    SupplementalEntry(
                        fragment_ref=fragment_ref,
                        document_ref=document_ref,
                        document_format=formal_format or declared_format,
                        fragment_type=str(base.get("fragment_type") or ""),
                        title=str(base.get("title") or fragment_ref),
                        ordinal=int(base.get("ordinal") or 0),
                        base_source_locator=str(base.get("source_locator") or ""),
                        base_extraction_status=str(base.get("extraction_status") or ""),
                        base_body=str(base.get("body") or ""),
                        notes=str(base.get("notes") or ""),
                        document_title=str(base.get("document_title") or ""),
                        source_asset_hash=source_asset_hash,
                        source_file_name=source_file_name,
                        source_location=location,
                        source_locator=source_locator,
                        extraction_method=str(
                            raw_entry.get("extraction_method") or "visible_text_cross_checked"
                        ),
                        body_text=body_text,
                        body_status=body_status,
                        base_content_hash=base_content_hash,
                        source_fragment_hash=source_fragment_hash,
                        supplemental_body_hash=_sha256_text(body_text),
                        visual_asset_hash=visual_hash or None,
                        base_metadata=dict(base_metadata),
                        review_metadata=safe_review,
                        source_text_coverage=source_text_coverage,
                        source_role=source_role,
                        conflict_status=conflict_status,
                    )
                )
        if not entries:
            return (), tuple(dict.fromkeys(warnings))
        return tuple(entries), tuple(dict.fromkeys(warnings))

    @property
    def cursor_version(self) -> str:
        return ":".join((PROJECTION_VERSION, self.state, self.manifest_digest or "none"))

    def entry(self, fragment_ref: str) -> SupplementalEntry | None:
        return self.entries_by_ref.get(fragment_ref)

    def document_metadata(self, document_ref: str) -> dict[str, Any] | None:
        entries = [entry for entry in self.entries_by_ref.values() if entry.document_ref == document_ref]
        if not entries:
            return None
        return {
            "content_supplemental_projection": {
                "projection_source": PROJECTION_SOURCE,
                "projection_version": PROJECTION_VERSION,
                "state": self.state,
                "entry_count": len(entries),
                "source_asset_hashes": sorted({entry.source_asset_hash for entry in entries}),
                "coverage": "existing_fragment_refs_only",
                "current_authority": CURRENT_AUTHORITY,
                "source_roles": sorted({entry.source_role for entry in entries}),
                "conflict_statuses": sorted(
                    {entry.conflict_status for entry in entries}
                ),
                "default_current_search_excluded_count": sum(
                    not entry.default_search_allowed for entry in entries
                ),
            }
        }

    def version_metadata(self) -> dict[str, Any]:
        return {
            "projection": PROJECTION_SOURCE,
            "version": PROJECTION_VERSION,
            "state": self.state,
            "manifest_digest": self.manifest_digest,
            "entry_count": len(self.entries_by_ref),
            "source_asset_hashes": list(self.source_asset_hashes),
            "warnings": list(self.warnings),
            "current_authority": CURRENT_AUTHORITY,
            "source_roles": sorted(
                {entry.source_role for entry in self.entries_by_ref.values()}
            ),
            "conflict_statuses": sorted(
                {entry.conflict_status for entry in self.entries_by_ref.values()}
            ),
            "default_current_search_excluded_count": sum(
                not entry.default_search_allowed
                for entry in self.entries_by_ref.values()
            ),
            "fallback": "formal_content_only_when_missing_invalid_or_hash_mismatch",
        }
