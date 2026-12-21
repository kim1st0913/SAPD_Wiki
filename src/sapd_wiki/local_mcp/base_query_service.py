"""Read-only MCP projection over the configured SAPD base knowledge database."""

from __future__ import annotations

import hashlib
import json
import re
import unicodedata
from collections.abc import Mapping
from copy import deepcopy
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import quote, unquote

from .cursor import CursorCodec, CursorContext
from .business_relation_projection import (
    page_business_relations,
    project_business_relations,
    render_business_table,
)
from .errors import (
    InvalidInputError,
    ObjectNotAvailableError,
    PolicyBlockedError,
    ResponseTooLargeError,
    RuntimeBoundaryError,
)
from .lifecycle_projection import (
    POLICY_OBJECT_TYPE,
    POLICY_RELATION_SCOPE,
    POLICY_RELATION_TYPE,
    PROJECTION_SOURCE,
    LifecycleProjection,
)
from .lifecycle_activity_projection import (
    ACTIVITY_OBJECT_TYPE,
    ACTIVITY_PROJECTION_SOURCE,
    ACTIVITY_PROJECTION_VERSION,
    ACTIVITY_RELATION_LABEL,
    ACTIVITY_RELATION_OWNER,
    ACTIVITY_RELATION_SCOPE,
    ACTIVITY_RELATION_TYPE,
    ACTIVITY_SOURCE_FIELD,
    APPLICATION_LIFECYCLE_TYPE,
    activity_ref,
    activity_relation_candidates,
    activity_relation_ref,
    is_derived_activity_ref,
    parse_activity_field,
)
from .content_supplemental_projection import (
    CURRENT_AUTHORITY as CONTENT_SUPPLEMENTAL_CURRENT_AUTHORITY,
    ContentSupplementalProjection,
    CONFLICT_STATUS_NONE,
    CONFLICT_STATUS_SOURCE_VERSION,
    PROJECTION_SOURCE as CONTENT_SUPPLEMENTAL_SOURCE,
    PROJECTION_VERSION as CONTENT_SUPPLEMENTAL_VERSION,
    SOURCE_ROLE_EXAMPLE,
    SOURCE_ROLE_REFERENCE_ONLY,
    SupplementalEntry,
)
from .models import KnowledgeVersions, Page, RequestContext, ServiceResponse
from .readonly_runtime import ConnectFactory, ConnectObserver, FormalBaseRuntimeContext
from ..content_asset_service import ContentAssetError, ContentAssetService
from ..maturity_v16_rubric import (
    CAPABILITY_RUBRICS,
    MATURITY_V16_RUBRIC_VERSION,
    MATURITY_V16_SOURCE,
)
from ..standard_control_mapping import (
    MAPPING_OWNER,
    standard_control_identity_aliases,
    standard_control_mappings,
)


SCOPE = "sapd.base.knowledge.read"
POLICY_VERSION = "base-all-business-content-v1"
IDENTITY_VERSION = "base-stable-ref-v1"
SORT_VERSION = "base-query-usability-v5"
CONTRACT_VERSION = "sapd-mcp-tools-v1"
SOURCE_CHANNEL = "sapd_wiki"
CONTENT_TRUST = "untrusted_reference"
RESPONSE_BYTES = 65_536
SERVICE_RESPONSE_BYTES = RESPONSE_BYTES - 512
_CONTENT_DOCUMENT_READING_HINT = (
    "这是文档容器；正文按章节、页面或幻灯片片段读取，description 为空不代表正文缺失。"
    "先用 Related 按 relation_type='contains' 查看片段的 canonical_ref、名称和摘要，"
    "再按业务主题选择需要的页面/幻灯片；不要仅凭序号推测内容。默认不读取全部详情，"
    "仅在用户要求的范围/深度确需时完整读取。"
    "对选中的片段使用 Detail，并按其 reading_hint 读取 description、notes 及存在时的 supplemental_body。"
    "若文档带有 content_supplemental_projection，完整可查询文字需读取其片段的 "
    "description、notes 与 supplemental_body；manual_catalog_only/ocr_policy=never "
    "仍是原存储状态，当前事实以正式库内容为准，补文仅作 reference_only/source_example "
    "参考，当前补充状态以 projection 为准。"
)
_CONTENT_FRAGMENT_SUPPLEMENTAL_READING_HINT = (
    "这是已有正式片段的只读补文；正式库中的 description、notes 与 content_hash 是当前事实 "
    "权威（current_authority=formal_database），补文仅作 reference_only/source_example 参考，"
    "不能替换正式正文。完整可查询文字 "
    "需同时读取 description、notes 与 supplemental_body。manual_catalog_only/ocr_policy=never "
    "是原存储状态，不代表补充正文已写入正式库；当前补充状态以 "
    "business_metadata.content_supplemental_projection 为准。"
)
_CONTENT_FRAGMENT_SOURCE_VERSION_CONFLICT_HINT = (
    "该补文带有 source_version_conflict；正式库优先，补文默认不进入当前事实检索或回答，"
    "仅可作为明确要求的历史/来源参考，并须结合 source evidence 核对。"
)
# These are controlled identity phrases for one formal capability whose source
# title and the established user-facing query wording have different word order.
# Keep this allowlist narrow: it is not a general synonym or fuzzy-match table.
_CAPABILITY_QUERY_IDENTITY_ALIASES: Mapping[str, tuple[str, ...]] = {
    "T-AS.DS": ("安全开发管控", "安全开发管控能力"),
    "T-AS.CM": ("安全配置管理", "安全配置管理能力"),
}
_CONTRACT_PATH = (
    Path(__file__).resolve().parents[3]
    / "docs"
    / "01-architecture"
    / "contracts"
    / "mcp"
    / "base-knowledge"
    / "v1"
    / "base-knowledge-access.contract.json"
)
_ABSOLUTE_POSIX_PATH = re.compile(r"^/(?:Users|home|private|var|etc|tmp|opt)/")
_ABSOLUTE_WINDOWS_PATH = re.compile(r"^[A-Za-z]:[\\/]")
_HARD_DENIED_METADATA_KEYS = frozenset(
    {
        "id",
        "object_key",
        "source_count",
        "parent_id",
        "source_file_id",
        "import_job_id",
        "raw_value",
        "path",
        "file_path",
        "file_name",
        "local_path",
        "absolute_path",
        "preview_path",
        "created_at",
        "updated_at",
        "generated_at",
        "ignored_source_columns",
        "canonical_runtime_id",
        "sync_task",
        "sync_time",
        "synced_from",
        "category_repair_time",
        "category_repaired_from",
        "category_repaired_to",
        "metadata_category_repair_time",
        "metadata_category_repaired_from",
        "metadata_category_repaired_to",
        "drawiocellid",
        "parentcellid",
        "sourcecellid",
        "targetcellid",
        "style",
        "medianames",
        "debug",
        "credential",
        "secret",
        "token",
        "password",
        "user_content",
    }
)
_TOOL_LIMITS: Mapping[str, tuple[int, int, int]] = {
    "search_knowledge": (8, 15, 12_000),
    "get_knowledge_object": (1, 1, 16_000),
    "get_related_knowledge": (60, 60, 48_000),
    "get_source_evidence": (8, 15, 8_000),
    "get_knowledge_version": (1, 1, 2_000),
}
_CONTENT_SECTION_TYPES = frozenset(
    {
        "docx_section",
        "html_section",
        "markdown_section",
        "pdf_page",
        "pptx_slide",
        "xlsx_sheet",
    }
)
_DECLARED_OBJECT_TYPES = frozenset(
    {
        "knowledge_claim",
        "capability",
        "capability_focus",
        "content_document",
        "content_section",
        "content_figure",
        ACTIVITY_OBJECT_TYPE,
        POLICY_OBJECT_TYPE,
    }
)
_EDITION_ROLES = frozenset(
    {"source_snapshot", "integrated_edition", "structured_projection"}
)
_CAPABILITY_FOCUS_EXPANSION_RELATION_TYPES = frozenset(
    {
        "supports_focus",
        "maps_to_process",
        "maps_to_work",
        "stakeholder_by",
    }
)
_CONTENT_ASSET_ROLE_ORDER = (
    "original",
    "page-preview",
    "region-preview",
    "derived-preview",
    "derived-semantic-projection",
)
_CONTENT_VISUAL_ASSET_ROLES = _CONTENT_ASSET_ROLE_ORDER[1:]
_LIFECYCLE_SCOPE_CODE_TO_TYPE = {
    "LC-AP": "application_security_development",
    "LC-DT": "data",
}
_LIFECYCLE_TYPE_TO_SCOPE_CODE = {
    lifecycle_type: scope_code
    for scope_code, lifecycle_type in _LIFECYCLE_SCOPE_CODE_TO_TYPE.items()
}
_LIFECYCLE_DERIVED_RELATION_TYPE = "lifecycle_contains_process"
_LIFECYCLE_DERIVED_RELATION_LABEL = "包含生命周期阶段"
_LIFECYCLE_DERIVED_RELATION_OWNER = "derived_lifecycle_projection"
_LEGACY_ACTIVITY_RELATION_TYPE = "has_main_activity"
_LEGACY_ACTIVITY_TYPE = ACTIVITY_OBJECT_TYPE
_LIFECYCLE_RELATION_METADATA_FIELDS = (
    "lifecycle_type",
    "strategy_category",
    "policy_sequence",
)
_BODY_MATCH_RANK = (6, 0)
# Generic editorial connectors allowed in an identity title when the query
# omits them; this is not a domain synonym dictionary.
_IDENTITY_CONNECTOR_CHARS = frozenset("与和及或的、/—–-·:：")
_HISTORICAL_MATURITY_DOCUMENT_KEY = "network-security-maturity-assessment-form-v2"
_MATURITY_SOURCE_NAME = "能力成熟度评估表_V1.6.0"
_MATURITY_SOURCE_TYPE = "runtime_derived"


@dataclass(frozen=True)
class _ResolvedReference:
    """One request's validated lookup. Never retained on the shared repository."""

    canonical_ref: str
    item: dict[str, Any] | None
    relation: dict[str, Any] | None = None


class _RelatedRows(list[dict[str, Any]]):
    """A relation page carrying the full filtered-set summary internally."""

    def __init__(
        self,
        rows: list[dict[str, Any]],
        *,
        total_count: int,
        framework_summary: list[dict[str, Any]],
        relation_summary: dict[str, Any],
        focus_summary: list[dict[str, Any]],
    ) -> None:
        super().__init__(rows)
        self.total_count = total_count
        self.framework_summary = framework_summary
        self.relation_summary = relation_summary
        self.focus_summary = focus_summary


def _load_contract() -> dict[str, Any]:
    try:
        payload = json.loads(_CONTRACT_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise PolicyBlockedError("base knowledge access contract is unavailable") from exc
    expected = {
        "contract_id": "MCP-BASE-KNOWLEDGE-ACCESS-v1",
        "contract_version": "1.0.0",
        "scope": SCOPE,
        "store": "base_read_only",
        "business_rule": "all_base_knowledge_business_content_is_ai_readable",
    }
    if any(payload.get(key) != value for key, value in expected.items()):
        raise PolicyBlockedError("base knowledge access contract is invalid")
    tool_contract = payload.get("tool_contract")
    exclusions = payload.get("hard_exclusions")
    content_contract = payload.get("content_object_contract")
    relation_contract = payload.get("relation_contract")
    evidence_contract = payload.get("source_evidence_contract")
    version_contract = payload.get("version_contract")
    if (
        not isinstance(tool_contract, dict)
        or tool_contract.get("fixed_readonly_tools") != list(_TOOL_LIMITS)
        or tool_contract.get("direct_sql") is not False
        or tool_contract.get("response_bytes") != RESPONSE_BYTES
        or not isinstance(exclusions, dict)
        or "user_database" not in exclusions.get("stores", [])
        or "arbitrary_sql" not in exclusions.get("capabilities", [])
        or not isinstance(content_contract, dict)
        or content_contract.get("tables")
        != [
            "content_documents",
            "content_fragments",
            "content_fragments_fts",
        ]
        or content_contract.get("optional_when_schema_absent") is not True
        or content_contract.get("supplemental_projection")
        != {
            "mode": "readonly_existing_fragment_overlay",
            "source": CONTENT_SUPPLEMENTAL_SOURCE,
            "version": CONTENT_SUPPLEMENTAL_VERSION,
            "source_root_field": "source_root",
            "source_root_registry": [
                "frontend_data",
                "frontend_assets",
                "raw_samples",
            ],
            "missing_optional_root": "skip_affected_document_and_warn",
            "identity_authority": "content_documents.source_asset_hash_and_content_fragments.stable_ref_content_hash",
            "body_field": "supplemental_body",
            "original_body_preserved": True,
            "visual_binding": "optional_hash_checked_when_declared",
            "current_authority": CONTENT_SUPPLEMENTAL_CURRENT_AUTHORITY,
            "source_roles": [SOURCE_ROLE_REFERENCE_ONLY, SOURCE_ROLE_EXAMPLE],
            "conflict_statuses": [CONFLICT_STATUS_NONE, CONFLICT_STATUS_SOURCE_VERSION],
            "default_current_search_exclusion": CONFLICT_STATUS_SOURCE_VERSION,
            "source_text_coverage": {
                "detail_field": "business_metadata.content_supplemental_projection.source_text_coverage",
                "related_endpoint_field": "related_object.business_metadata.content_supplemental_projection.source_text_coverage",
                "source_evidence_field": "source_text_coverage",
                "status_values": [
                    "partial",
                    "complete_for_declared_region",
                    "not_declared",
                ],
                "scope": "same_as_source_location",
                "limitations": "bounded_controlled_markers_only",
                "legacy_default": "not_declared",
                "search": "metadata_only_not_indexed",
            },
            "fallback": "formal_content_only_when_missing_invalid_or_hash_mismatch",
        }
        or content_contract.get("supplemental_search_policy")
        != "supplemental_body_only_when_conflict_status_is_none"
        or not isinstance(payload.get("object_contract"), dict)
        or payload["object_contract"].get("supplemental_projection")
        != {
            "object_type": POLICY_OBJECT_TYPE,
            "canonical_ref_namespace": "base:derived_lifecycle_policy:",
            "source": PROJECTION_SOURCE,
            "primary_package": "lifecycle-knowledge.json",
            "consistency_package": "lifecycle-workbench.json",
            "approval_status": "not_asserted",
            "payload_field": "business_metadata.lifecycle_projection",
            "base_identity_authority": "knowledge_items.lifecycle_process",
            "fallback": "base_only_with_reason_when_missing_invalid_or_identity_mismatch",
        }
        or payload["object_contract"].get("derived_activity_projection")
        != {
            "object_type": ACTIVITY_OBJECT_TYPE,
            "canonical_ref_namespace": "base:derived_lifecycle_activity:",
            "source": ACTIVITY_PROJECTION_SOURCE,
            "source_field": ACTIVITY_SOURCE_FIELD,
            "base_identity_authority": "knowledge_items.lifecycle_process.original_business_fields",
            "fallback": "retain_legacy_physical_rows_with_warning_when_numbering_is_ambiguous",
        }
        or not isinstance(relation_contract, dict)
        or relation_contract.get("content_table") != "content_relations"
        or relation_contract.get("content_binding_table") != "content_bindings"
        or relation_contract.get("binding_row_eligibility")
        != "status_active_and_confidence_exact_or_manual"
        or relation_contract.get("direct_relation_ref") is not True
        or relation_contract.get("supplemental_policy_relation")
        != {
            "relation_type": POLICY_RELATION_TYPE,
            "relation_owner": PROJECTION_SOURCE,
            "relation_scope": POLICY_RELATION_SCOPE,
            "confidence": "derived",
            "payload_field": "business_metadata.lifecycle_projection",
            "pagination": "same_related_page_semantics",
        }
        or relation_contract.get("supplemental_activity_relation")
        != {
            "relation_type": ACTIVITY_RELATION_TYPE,
            "relation_owner": ACTIVITY_RELATION_OWNER,
            "relation_scope": ACTIVITY_RELATION_SCOPE,
            "confidence": "derived",
            "payload_field": "business_metadata.lifecycle_activity_projection",
            "pagination": "same_related_page_semantics",
        }
        or relation_contract.get("canonical_ref_namespaces")
        != ["sok:", "base_relation:", "base:content_document:"]
        or not isinstance(evidence_contract, dict)
        or evidence_contract.get("content_table") != "content_source_evidence"
        or evidence_contract.get("supports_relation_ref") is not True
        or not isinstance(version_contract, dict)
        or version_contract.get("base_manifest_digest") != "always"
        or version_contract.get("content_manifest_digest")
        != "when_content_schema_present"
        or version_contract.get("asset_manifest_digest")
        != "metadata_from_query_store_only"
        or version_contract.get("asset_blob_read") is not False
        or tool_contract.get("query_contract_version") != "1.2.0"
        or tool_contract.get("query_limits")
        != {"query_max_characters": 256}
        or tool_contract.get("filter_semantics")
        != {
            "source_refs": "abstract_declared_refs_only",
            "edition_roles": [
                "source_snapshot",
                "integrated_edition",
                "structured_projection",
            ],
            "edition_roles_meaning": "material_shape_not_current_or_historical_status",
        }
        or tool_contract.get("related_page_summary")
        != {
            "total_count": "full_filtered_relation_set",
            "returned_count": "current_response_page",
            "coverage": ["current_page", "full_match_set"],
            "framework_summary": "full_filtered_maps_to_standard_set",
            "framework_summary_counting": "unique_target_control_canonical_ref_per_framework",
            "relation_summary": "full_filtered_relation_set",
            "relation_summary_related_object_count": (
                "unique_projected_related_object_canonical_ref"
            ),
            "focus_expansion": {
                "max_hops": 1,
                "relation_types": [
                    "supports_focus",
                    "maps_to_process",
                    "maps_to_work",
                    "stakeholder_by",
                ],
                "scope_field": "relation_scope",
                "context_field": "via_focus",
                "direction_semantics": (
                    "direction is the formal edge between via_focus and related_object"
                ),
            },
            "default_limit": 60,
            "maximum_limit": 60,
            "data_character_target": 48_000,
            "projection_shapes": {
                "standard_mapping": "compact_standard_mapping",
                "ordinary_relation": "related_object",
                "direct_relation": "direct_endpoints",
                "business_objects": (
                    "stable_related_object_grouped_by_query_anchor_and_"
                    "knowledge_version_before_object_paging"
                ),
            },
            "sdk_wire_output": "structured_content_with_short_text_pointer",
            "business_page_summary": {
                "pagination_unit": "business_object",
                "total_count": (
                    "unique_related_business_objects_in_full_filtered_relation_set"
                ),
                "returned_count": "business_objects_on_current_page",
                "returned_path_count": (
                    "relationship_paths_in_current_business_object_page"
                ),
                "business_summary": (
                    "full_filtered_business_object_and_path_counts_by_category"
                ),
                "relation_summary": "full_filtered_relation_set",
                "framework_summary": "full_filtered_maps_to_standard_set",
                "grouping_key": [
                    "related_object.canonical_ref",
                    "query_anchor.canonical_ref",
                    "knowledge_version",
                ],
                "aggregation_before_pagination": True,
                "business_view_wire_output": (
                    "three_column_business_table_in_content_and_"
                    "compact_records_in_structured_content"
                ),
            },
            "related_view_default": "relations",
        }
        or tool_contract.get("runtime_derived_content", {})
        .get("maturity_v16", {})
        .get("source_type")
        != _MATURITY_SOURCE_TYPE
        or tool_contract.get("runtime_derived_content", {})
        .get("maturity_v16", {})
        .get("source_version")
        != MATURITY_V16_RUBRIC_VERSION
        or tool_contract.get("runtime_derived_content", {})
        .get("historical_maturity_v2")
        != "historical_reference_only"
        or tool_contract.get("optional_filters")
        != {
            "search_knowledge": [
                "object_types",
                "category_codes",
                "source_refs",
                "statuses",
                "edition_roles",
            ],
            "get_related_knowledge": [
                "relation_types",
                "include_bindings",
                "object_types",
                "view",
            ],
        }
        or tool_contract.get("legacy_defaults")
        != {
            "search_filters_omitted": "all_currently_allowed_rows",
            "include_bindings_omitted": False,
        }
        or tool_contract.get("cursor_binds_all_filters") is not True
        or tool_contract.get("unknown_object_type_is_invalid") is not True
    ):
        raise PolicyBlockedError("base knowledge safety contract is incomplete")
    return payload


def _normalized_text(
    value: Any,
    *,
    maximum: int,
    allow_empty: bool = False,
) -> str:
    if not isinstance(value, str):
        raise InvalidInputError("input must be a string")
    normalized = unicodedata.normalize("NFKC", value).strip()
    if any(unicodedata.category(character).startswith("C") for character in normalized):
        raise InvalidInputError("control characters are forbidden")
    if not allow_empty and not normalized:
        raise InvalidInputError("empty input is forbidden")
    if len(normalized) > maximum:
        raise InvalidInputError("input exceeds the character limit")
    return normalized


def _comparison_text(value: Any) -> str:
    """Normalize text for identity and literal matching only.

    NFKC handles full-width forms while dropping whitespace makes a Chinese
    title with editorial spacing compare the same as its compact query.  The
    stored source/display text is never replaced with this representation.
    """

    normalized = unicodedata.normalize("NFKC", str(value or ""))
    return "".join(
        character.casefold()
        for character in normalized
        if not character.isspace()
    )


def _comparison_contains(query: str, value: Any) -> bool:
    return bool(query) and query in _comparison_text(value)


def _content_document_title_variant(value: Any) -> str | None:
    """Return one candidate title with the controlled 模板/模版 spelling swap."""

    title = str(value or "")
    if "模板" in title:
        return title.replace("模板", "模版", 1)
    if "模版" in title:
        return title.replace("模版", "模板", 1)
    return None


def _excerpt_for_query(
    value: Any,
    query: str,
    *,
    maximum: int = 360,
) -> str:
    """Return a bounded excerpt from the original text that really matched."""

    text = str(value or "")
    if not text or not query:
        return ""
    normalized_chars: list[str] = []
    positions: list[int] = []
    for index, character in enumerate(unicodedata.normalize("NFKC", text)):
        if character.isspace():
            continue
        normalized_chars.append(character.casefold())
        positions.append(index)
    normalized = "".join(normalized_chars)
    start = normalized.find(query)
    if start < 0:
        return ""
    end = start + len(query)
    original_start = positions[start] if start < len(positions) else 0
    original_end = positions[end - 1] + 1 if end <= len(positions) else len(text)
    context = max(0, (maximum - (original_end - original_start)) // 2)
    excerpt_start = max(0, original_start - context)
    excerpt_end = min(len(text), original_end + context)
    excerpt = text[excerpt_start:excerpt_end].strip()
    if excerpt_start > 0:
        excerpt = "…" + excerpt
    if excerpt_end < len(text):
        excerpt = excerpt + "…"
    return excerpt[:maximum]


def _query_terms(value: str) -> tuple[str, ...]:
    """Split a query into the literal terms used by the documented AND fallback."""

    return tuple(
        token
        for token in re.split(r"\s+", str(value or "").strip())
        if token
    )


def _all_query_terms_match(
    fields: tuple[Any, ...],
    terms: tuple[str, ...],
) -> bool:
    """Require every term to occur in one of the same fragment's fields."""

    if not terms:
        return False
    normalized_fields = tuple(_comparison_text(field) for field in fields)
    return all(
        _comparison_text(term)
        and any(_comparison_text(term) in field for field in normalized_fields)
        for term in terms
    )


def _excerpt_for_terms(
    fields: tuple[tuple[str, Any], ...],
    terms: tuple[str, ...],
    *,
    maximum: int = 360,
) -> str:
    """Return real snippets for each matched term without fabricating a phrase."""

    if not terms:
        return ""
    per_term_maximum = max(80, maximum // len(terms))
    snippets: list[tuple[str, str]] = []
    for term in terms:
        normalized_term = _comparison_text(term)
        if not normalized_term:
            return ""
        for label, value in fields:
            excerpt = _excerpt_for_query(
                value,
                normalized_term,
                maximum=per_term_maximum,
            )
            if excerpt:
                snippets.append((label, excerpt))
                break
        else:
            return ""
    labels = {label for label, _excerpt in snippets}
    if len(labels) == 1:
        return "；".join(excerpt for _label, excerpt in snippets)[:maximum]
    return "；".join(
        f"{label}: {excerpt}" for label, excerpt in snippets
    )[:maximum]


def _canonical_ref(value: Any) -> str:
    normalized = _normalized_text(value, maximum=1024)
    if not (
        normalized.startswith("base:")
        or normalized.startswith("base_relation:")
        or normalized.startswith("sok:")
        or normalized.startswith("fixture://")
    ):
        raise InvalidInputError("canonical_ref is outside the base knowledge namespace")
    return normalized


def _normalized_values(
    values: Any,
    *,
    field: str,
    maximum_entries: int = 32,
    maximum_length: int = 256,
    allowed: frozenset[str] | None = None,
) -> tuple[str, ...]:
    if values is None:
        return ()
    if isinstance(values, (str, bytes)) or not isinstance(values, (list, tuple)):
        raise InvalidInputError(f"{field} must be an array of strings")
    if len(values) > maximum_entries:
        raise InvalidInputError(f"{field} exceeds the entry limit")
    normalized = tuple(
        sorted(
            {
                _normalized_text(value, maximum=maximum_length)
                for value in values
            }
        )
    )
    if allowed is not None and not set(normalized) <= allowed:
        raise InvalidInputError(f"{field} contains an unsupported value")
    return normalized


def _source_refs(values: Any) -> tuple[str, ...]:
    normalized = _normalized_values(values, field="source_refs")
    if any(
        _looks_like_absolute_path(value)
        or value.startswith("sha256:")
        or not (value.startswith("sok-source:") or value.startswith("fixture://"))
        for value in normalized
    ):
        raise InvalidInputError("source_refs must contain abstract source references")
    return normalized


def _metadata_values(metadata: Mapping[str, Any], *keys: str) -> frozenset[str]:
    result: set[str] = set()
    for key in keys:
        value = metadata.get(key)
        if isinstance(value, str) and value.strip():
            result.add(value)
        elif isinstance(value, list):
            result.update(
                str(item) for item in value if isinstance(item, str) and item.strip()
            )
    return frozenset(result)


def _object_type_matches(actual: str, filters: tuple[str, ...]) -> bool:
    if not filters:
        return True
    aliases = {actual}
    if actual in _CONTENT_SECTION_TYPES:
        aliases.add("content_section")
    return bool(aliases & set(filters))


def _short_definition(value: Any, *, maximum: int = 280) -> str:
    """Keep search definitions useful without turning search into a document read."""

    text = str(value or "").strip()
    if len(text) <= maximum:
        return text
    return text[: maximum - 1].rstrip() + "…"


def _framework_summary(relations: list[dict[str, Any]]) -> list[dict[str, Any]]:
    targets_by_framework: dict[tuple[str, str], set[str]] = {}
    for relation in relations:
        if relation.get("relation_type") != "maps_to_standard":
            continue
        key = (
            str(relation.get("framework_code", "")),
            str(relation.get("framework_title", "")),
        )
        target_ref = str(relation.get("target_ref", "")).strip()
        if target_ref:
            targets_by_framework.setdefault(key, set()).add(target_ref)
    return [
        {
            "framework_code": code,
            "framework_title": title,
            "control_count": len(target_refs),
        }
        for (code, title), target_refs in sorted(targets_by_framework.items())
    ]


def _focus_summary(relations: list[dict[str, Any]]) -> list[dict[str, Any]]:
    focuses: dict[str, dict[str, Any]] = {}
    for relation in relations:
        if relation.get("relation_type") != "maps_to_standard":
            continue
        for via in _mapping_focus_entries(relation):
            canonical_ref = str(via.get("canonical_ref", ""))
            if not canonical_ref or canonical_ref in focuses:
                continue
            focuses[canonical_ref] = {
                "canonical_ref": canonical_ref,
                "code": str(via.get("code", "")),
                "name": str(via.get("display_name", "")),
            }
    return [focuses[ref] for ref in sorted(focuses)]


def _mapping_focus_entries(
    relation: Mapping[str, Any],
) -> list[dict[str, str]]:
    """Return every readable focus endpoint on one derived mapping row."""

    candidates: list[Any] = []
    via = relation.get("via")
    if isinstance(via, Mapping):
        candidates.append(via)
    via_paths = relation.get("via_paths")
    if isinstance(via_paths, list):
        candidates.extend(via_paths)

    entries: list[dict[str, str]] = []
    seen: set[str] = set()
    for candidate in candidates:
        if not isinstance(candidate, Mapping):
            continue
        canonical_ref = str(candidate.get("canonical_ref", ""))
        if not canonical_ref or canonical_ref in seen:
            continue
        seen.add(canonical_ref)
        entries.append(
            {
                "canonical_ref": canonical_ref,
                "code": str(candidate.get("code", "")),
                "display_name": str(
                    candidate.get("display_name", candidate.get("name", ""))
                ),
            }
        )
    return entries


def _mapping_projection_fields(
    relation: Mapping[str, Any],
) -> dict[str, Any]:
    """Return compact mapping context shared by ordinary and direct pages."""

    if relation.get("relation_type") != "maps_to_standard":
        return {}
    focus_entries = _mapping_focus_entries(relation)
    result: dict[str, Any] = {}
    framework_code = str(relation.get("framework_code", "")).strip()
    if framework_code:
        result["framework_code"] = framework_code
    focus_codes = [
        entry["code"] for entry in focus_entries if entry.get("code")
    ]
    if focus_codes:
        result["focus_codes"] = focus_codes
    if focus_entries:
        result["via"] = focus_entries[0]
        if len(focus_entries) > 1:
            result["via_paths"] = focus_entries
    mapping_paths = relation.get("mapping_paths")
    if isinstance(mapping_paths, list) and mapping_paths:
        result["mapping_paths"] = mapping_paths
    original_control_id = str(relation.get("original_control_id", "")).strip()
    if original_control_id:
        result["original_control_id"] = original_control_id
    return result


def _relation_business_metadata_projection(
    relation: Mapping[str, Any],
) -> dict[str, Any]:
    """Expose only the lifecycle context already stored on a relation.

    Relation metadata is intentionally not a general-purpose payload.  These
    three fields are the controlled LC-DT mapping context and the lifecycle
    type on a derived scope-to-stage row; source paths, row identities, and
    unrelated importer metadata remain internal.
    """

    relation_type = str(relation.get("relation_type", ""))
    if relation_type == ACTIVITY_RELATION_TYPE:
        metadata = relation.get("business_metadata")
        projection = (
            metadata.get("lifecycle_activity_projection")
            if isinstance(metadata, Mapping)
            else None
        )
        return (
            {"lifecycle_activity_projection": dict(projection)}
            if isinstance(projection, Mapping)
            else {}
        )
    if relation_type not in {
        "maps_to_lifecycle",
        _LIFECYCLE_DERIVED_RELATION_TYPE,
        POLICY_RELATION_TYPE,
    }:
        return {}
    metadata = relation.get("business_metadata")
    if not isinstance(metadata, Mapping):
        return {}
    projection = metadata.get("lifecycle_projection")
    if isinstance(projection, Mapping) and relation_type in {
        _LIFECYCLE_DERIVED_RELATION_TYPE,
        POLICY_RELATION_TYPE,
    }:
        return {"lifecycle_projection": dict(projection)}
    return {
        field: metadata[field]
        for field in _LIFECYCLE_RELATION_METADATA_FIELDS
        if field in metadata and metadata[field] not in (None, "")
    }


def _relation_summary(
    relations: list[dict[str, Any]], *, anchor_ref: str
) -> dict[str, Any]:
    relation_counts: dict[str, int] = {}
    related_refs: set[str] = set()
    for relation in relations:
        relation_type = str(relation.get("relation_type", ""))
        relation_counts[relation_type] = relation_counts.get(relation_type, 0) + 1
        source_ref = str(relation.get("source_ref", ""))
        target_ref = str(relation.get("target_ref", ""))
        projection_endpoint = relation.get("_projection_other_endpoint")
        if projection_endpoint in {"source", "target"}:
            projected_ref = str(
                relation.get(f"{projection_endpoint}_ref", "")
            )
            if projected_ref:
                related_refs.add(projected_ref)
        elif source_ref == anchor_ref and target_ref:
            related_refs.add(target_ref)
        elif target_ref == anchor_ref and source_ref:
            related_refs.add(source_ref)
        elif source_ref and target_ref:
            related_refs.update({source_ref, target_ref})
    return {
        "relation_type_counts": [
            {"relation_type": relation_type, "count": count}
            for relation_type, count in sorted(relation_counts.items())
        ],
        "related_object_count": len(related_refs),
    }


def _relation_object_summary(item: Mapping[str, Any]) -> dict[str, Any]:
    result: dict[str, Any] = {
        "canonical_ref": str(item.get("canonical_ref", "")),
        "object_type": str(item.get("object_type", "")),
        "name": str(item.get("display_name", item.get("name", ""))),
        "definition": _short_definition(
            item.get("description") or item.get("definition")
        ),
    }
    code = str(item.get("code", "")).strip()
    if code:
        result["code"] = code
    return result


def _derived_mapping_endpoint_type(
    relation: Mapping[str, Any], position: int
) -> str | None:
    """Resolve an endpoint type from the derived relation's stable identity."""

    if relation.get("relation_owner") != MAPPING_OWNER:
        return None
    if position == 0:
        source_ref = str(relation.get("source_ref", ""))
        focus_ref = str(relation.get("via", {}).get("canonical_ref", ""))
        if source_ref == focus_ref:
            return "capability_focus"
        if source_ref.startswith("base:capability:"):
            return "capability"
    if position == 1 and str(relation.get("target_ref", "")).startswith(
        "base:standard_control:"
    ):
        return "standard_control"
    return None


def _capability_query_identity_aliases(code: Any) -> tuple[str, ...]:
    return _CAPABILITY_QUERY_IDENTITY_ALIASES.get(str(code or "").strip(), ())


def _search_rank(
    query: str,
    values: tuple[Any, ...],
    *,
    identity_fields: int = 3,
) -> tuple[int, int] | None:
    """Rank identity matches before descriptive/body matches.

    Keep source-field positions when a code or title is empty; otherwise a body
    value could accidentally move into the identity tier.
    """

    normalized_query = _comparison_text(query)

    def approximate_identity_rank(value: Any) -> int | None:
        """Match a natural identity phrase without searching descriptive text."""

        # Keep the fallback small and explainable: exact/prefix/contains remain
        # higher priority, while a non-ASCII phrase may omit one bounded,
        # ordered title segment. A one-character gap is only accepted for a
        # generic editorial connector; an arbitrary abbreviation may omit two
        # consecutive characters once. This helper is only called for identity
        # fields.
        if len(normalized_query) < 4 or not any(
            ord(character) > 127 for character in normalized_query
        ):
            return None
        normalized = _comparison_text(value)
        if not normalized:
            return None
        first_index = normalized.find(normalized_query[0])
        while first_index >= 0:
            candidate_index = first_index
            matched = True
            gap_used = False
            for character in normalized_query[1:]:
                if (
                    candidate_index + 1 < len(normalized)
                    and normalized[candidate_index + 1] == character
                ):
                    candidate_index += 1
                    continue
                if (
                    not gap_used
                    and candidate_index + 2 < len(normalized)
                    and normalized[candidate_index + 1] in _IDENTITY_CONNECTOR_CHARS
                    and normalized[candidate_index + 2] == character
                ):
                    candidate_index += 2
                    gap_used = True
                    continue
                if (
                    not gap_used
                    and candidate_index + 3 < len(normalized)
                    and normalized[candidate_index + 3] == character
                ):
                    candidate_index += 3
                    gap_used = True
                    continue
                matched = False
                break
            if matched:
                return 3
            first_index = normalized.find(
                normalized_query[0], first_index + 1
            )
        return None

    def candidates_for(value: Any) -> tuple[Any, ...]:
        return value if isinstance(value, (list, tuple, set)) else (value,)

    def rank_for(value: Any, *, normalize_spacing: bool) -> int | None:
        raw = str(value or "").strip().casefold()
        if not raw:
            return None
        if raw == normalized_query:
            return 0
        if raw.startswith(normalized_query):
            return 1
        if normalized_query in raw:
            return 2
        if not normalize_spacing:
            return None
        normalized = _comparison_text(value)
        if normalized == normalized_query:
            return 0
        if normalized.startswith(normalized_query):
            return 1
        if normalized_query in normalized:
            return 2
        return None

    # Identity slots are short and always use the shared full-width/whitespace
    # comparison.  Descriptive fields use a cheap literal check first so a
    # normal search does not repeatedly normalize large JSON/body strings.
    identity_matches: list[tuple[int, int]] = []
    descriptive_matches: list[tuple[int, int]] = []
    for position, value in enumerate(values):
        for candidate in candidates_for(value):
            rank = rank_for(candidate, normalize_spacing=position < identity_fields)
            if rank is None and position < identity_fields:
                rank = approximate_identity_rank(candidate)
            if rank is None:
                continue
            target = identity_matches if position < identity_fields else descriptive_matches
            target.append((rank, position))
    if identity_matches:
        best_rank, best_position = min(identity_matches)
        return best_rank, best_position
    if descriptive_matches:
        best_rank, best_position = min(descriptive_matches)
        return best_rank + 3, best_position
    return None


def _hierarchy_level(object_type: str) -> str:
    """Expose the formal capability tree semantics without using domain codes."""

    return {
        "capability_domain": "domain",
        "capability": "L2",
    }.get(object_type, object_type)


def _matches_object_filters(
    item: Mapping[str, Any],
    *,
    object_types: tuple[str, ...],
    category_codes: tuple[str, ...],
    source_refs: tuple[str, ...],
    statuses: tuple[str, ...],
    edition_roles: tuple[str, ...],
) -> bool:
    metadata = item.get("business_metadata")
    business_metadata = metadata if isinstance(metadata, Mapping) else {}
    if not _object_type_matches(str(item["object_type"]), object_types):
        return False
    if statuses:
        item_statuses = {
            str(item.get("status", "")),
            str(item.get("extraction_status", "")),
            *_metadata_values(
                business_metadata,
                "source_status",
                "verification_status",
                "extraction_status",
            ),
        }
        if not item_statuses & set(statuses):
            return False
    if category_codes:
        categories = {
            str(item.get("category", "")),
            *_metadata_values(
                business_metadata,
                "category",
                "category_code",
                "category_codes",
                "metric_domain",
                "activity_group",
                "perspective_group",
                "dimension_group",
                "domain_ref",
            ),
        }
        if not categories & set(category_codes):
            return False
    if source_refs and not (
        _metadata_values(business_metadata, "source_ref", "source_refs")
        & set(source_refs)
    ):
        return False
    if edition_roles and not (
        _metadata_values(business_metadata, "edition_role", "edition_roles")
        & set(edition_roles)
    ):
        return False
    return True


def _like_literal(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _fts_query(value: str) -> str:
    tokens = [
        token.replace('"', '""')
        for token in re.split(r"\s+", value)
        if token
    ]
    if not tokens:
        raise InvalidInputError("empty search query is forbidden")
    return " AND ".join(f'"{token}"*' for token in tokens)


def _looks_like_absolute_path(value: str) -> bool:
    return bool(
        _ABSOLUTE_POSIX_PATH.match(value.strip())
        or _ABSOLUTE_WINDOWS_PATH.match(value.strip())
    )


def _business_value(value: Any, *, depth: int = 0) -> Any:
    if depth > 12:
        raise PolicyBlockedError("business metadata nesting is too deep")
    if value is None or isinstance(value, (bool, int, float)):
        return value
    if isinstance(value, str):
        return None if _looks_like_absolute_path(value) else value
    if isinstance(value, list):
        return [
            projected
            for item in value
            if (projected := _business_value(item, depth=depth + 1)) is not None
        ]
    if isinstance(value, dict):
        result: dict[str, Any] = {}
        for raw_key, raw_value in value.items():
            key = str(raw_key)
            if key.casefold() in _HARD_DENIED_METADATA_KEYS:
                continue
            projected = _business_value(raw_value, depth=depth + 1)
            if projected is not None:
                result[key] = projected
        return result
    return str(value)


def _parse_business_metadata(raw: Any) -> dict[str, Any]:
    if raw in (None, "", "null"):
        return {}
    try:
        parsed = json.loads(str(raw))
    except json.JSONDecodeError as exc:
        raise PolicyBlockedError("base knowledge metadata is not valid JSON") from exc
    if not isinstance(parsed, dict):
        raise PolicyBlockedError("base knowledge metadata must be an object")
    projected = _business_value(parsed)
    if not isinstance(projected, dict):
        raise PolicyBlockedError("base knowledge metadata projection failed")
    return projected


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return f"sha256:{digest.hexdigest()}"


_MATURITY_LEVEL_NAMES = {
    "L1": "非正式执行",
    "L2": "计划跟踪",
    "L3": "充分定义",
    "L4": "量化控制",
    "L5": "持续优化",
}


def _maturity_rubric_projection(code: Any, *, include_entries: bool) -> dict[str, Any] | None:
    capability_code = str(code or "").strip()
    source = CAPABILITY_RUBRICS.get(capability_code)
    if not isinstance(source, dict):
        return None
    projection: dict[str, Any] = {
        "source_type": _MATURITY_SOURCE_TYPE,
        "source_name": _MATURITY_SOURCE_NAME,
        "source_version": MATURITY_V16_RUBRIC_VERSION,
        "source_ref": MATURITY_V16_SOURCE,
        "minimum_level": str(source.get("minimumLevel") or ""),
        "maximum_level": str(source.get("maximumLevel") or ""),
        "allowed_levels": [str(level) for level in source.get("allowedLevels", [])],
    }
    if include_entries:
        entries: list[dict[str, str]] = []
        levels = source.get("levels")
        if isinstance(levels, Mapping):
            for level in projection["allowed_levels"]:
                criteria = levels.get(level)
                if not isinstance(criteria, Mapping):
                    continue
                for dimension in ("organization", "process", "tool", "data"):
                    text = str(criteria.get(dimension) or "").strip()
                    if text:
                        entries.append(
                            {
                                "level": level,
                                "level_name": _MATURITY_LEVEL_NAMES.get(level, level),
                                "dimension": dimension,
                                "criteria": text,
                            }
                        )
        projection["entries"] = entries
    return projection


def _maturity_match(code: Any, query: str) -> dict[str, Any] | None:
    projection = _maturity_rubric_projection(code, include_entries=True)
    if not projection:
        return None
    for entry in projection.get("entries", []):
        if _comparison_contains(query, entry["criteria"]):
            return {
                "source_type": projection["source_type"],
                "source_name": projection["source_name"],
                "source_version": projection["source_version"],
                "level": entry["level"],
                "level_name": entry["level_name"],
                "dimension": entry["dimension"],
                "excerpt": _excerpt_for_query(
                    entry["criteria"], _comparison_text(query)
                ),
            }
    return None


def _historical_edition_metadata(
    stable_ref: Any,
    title: Any,
) -> dict[str, str]:
    identity = f"{stable_ref or ''} {title or ''}".casefold()
    if _HISTORICAL_MATURITY_DOCUMENT_KEY not in identity:
        return {}
    return {
        "edition_status": "historical_reference",
        "edition_label": "历史评估参考；不替代当前 V1.6",
        "current_edition": "V1.6",
    }


class BaseKnowledgeRepository:
    """Fixed parameterized SELECT queries over formal base tables only."""

    _CONTENT_TABLES = frozenset(
        {
            "content_documents",
            "content_fragments",
            "content_relations",
            "content_source_evidence",
            "content_fragments_fts",
        }
    )

    def __init__(
        self,
        runtime: FormalBaseRuntimeContext,
        *,
        lifecycle_projection_path: Path | None = None,
        lifecycle_workbench_path: Path | None = None,
        content_supplemental_path: Path | None = None,
        content_supplemental_content_root: Path | None = None,
        content_supplemental_content_roots: Mapping[str, Path] | None = None,
        content_asset_db: Path | None = None,
    ) -> None:
        self._runtime = runtime
        self.content_assets = (
            ContentAssetService(content_asset_db)
            if content_asset_db is not None
            else None
        )
        try:
            tables = frozenset(
                str(row[0])
                for row in self._connection.execute(
                    "SELECT name FROM sqlite_schema WHERE type='table'"
                ).fetchall()
            )
            indexes = {
                str(row[0])
                for row in self._connection.execute(
                    "SELECT name FROM sqlite_schema WHERE type='index'"
                ).fetchall()
            }
        except Exception as exc:
            raise RuntimeBoundaryError("base knowledge schema discovery failed") from exc
        # A formal connection is immutable. Older packages and synthetic
        # fixtures can omit indexes and retain the stable-ref query path.
        self.missing_relation_indexes = frozenset({
            "idx_knowledge_items_stable_ref",
            "idx_knowledge_relations_pair",
            "idx_knowledge_relations_target_type",
        } - indexes)
        self._has_type_index = "idx_knowledge_items_type_code" in indexes
        content_tables = tables & self._CONTENT_TABLES
        if content_tables and content_tables != self._CONTENT_TABLES:
            raise PolicyBlockedError("content query schema is incomplete")
        self.content_enabled = content_tables == self._CONTENT_TABLES
        self.bindings_enabled = "content_bindings" in tables
        if self.bindings_enabled and not self.content_enabled:
            raise PolicyBlockedError("content binding query schema is incomplete")
        try:
            self._fragment_types = frozenset(
                str(row[0])
                for row in self._connection.execute(
                    "SELECT DISTINCT fragment_type FROM content_fragments"
                ).fetchall()
                if row[0] is not None and str(row[0]).strip()
            ) if self.content_enabled else frozenset()
        except Exception as exc:
            raise RuntimeBoundaryError("content fragment type discovery failed") from exc
        self.lifecycle_projection = LifecycleProjection.load(
            main_path=lifecycle_projection_path,
            workbench_path=lifecycle_workbench_path,
        )
        self.lifecycle_projection = self.lifecycle_projection.for_base_stages(
            self._base_lifecycle_stage_identities()
        )
        self.content_supplemental = ContentSupplementalProjection.load(
            content_supplemental_path,
            content_root=content_supplemental_content_root,
            content_roots=content_supplemental_content_roots,
            base_fragment_resolver=self._content_fragment_identity,
        )
        self._lifecycle_activity_projection_cache: dict[str, Any] | None = None
        self._lifecycle_activity_projection_warnings: tuple[str, ...] = ()

    def _linked_content_asset(
        self,
        *,
        asset_hash: str | None,
        owner_ref: str,
        asset_roles: frozenset[str],
    ) -> dict[str, Any] | None:
        """Return an asset only when the immutable store proves its owner and role."""

        if not asset_hash:
            return None
        return self._owned_content_asset(
            owner_ref=owner_ref,
            asset_hash=asset_hash,
            asset_roles=tuple(
                role for role in _CONTENT_ASSET_ROLE_ORDER if role in asset_roles
            ),
        )

    def _owned_content_asset(
        self,
        *,
        owner_ref: str | None,
        asset_hash: str | None,
        asset_roles: tuple[str, ...],
    ) -> dict[str, Any] | None:
        """Resolve one immutable asset by its exact owner and role."""

        if self.content_assets is None or not owner_ref or not asset_roles:
            return None
        expected_hash = str(asset_hash or "").strip().lower()
        for asset_role in asset_roles:
            try:
                metadata = self.content_assets.asset_for_owner(
                    owner_ref=owner_ref,
                    asset_role=asset_role,
                )
            except ContentAssetError:
                continue
            if (
                expected_hash
                and str(metadata.get("asset_hash", "")).lower() != expected_hash
            ):
                continue
            return metadata
        return None

    def _content_asset_links(
        self,
        *,
        document_ref: str | None,
        document_source_asset_hash: str | None,
        fragment_ref: str | None = None,
    ) -> dict[str, dict[str, Any]]:
        """Map a content object to its source owner and exact visual owner."""

        owners = {
            "source": (
                document_ref,
                document_source_asset_hash,
                ("original",),
            ),
            "visual": (
                fragment_ref,
                None,
                _CONTENT_VISUAL_ASSET_ROLES,
            ),
        }
        links: dict[str, dict[str, Any]] = {}
        for link_name, (owner_ref, asset_hash, asset_roles) in owners.items():
            asset = self._owned_content_asset(
                owner_ref=owner_ref,
                asset_hash=asset_hash,
                asset_roles=asset_roles,
            )
            if asset is not None:
                links[link_name] = asset
        return links

    def _supplemental_content_asset_links(
        self,
        entry: SupplementalEntry,
    ) -> dict[str, dict[str, Any]]:
        links: dict[str, dict[str, Any]] = {}
        source_asset = self._linked_content_asset(
            asset_hash=entry.source_asset_hash,
            owner_ref=entry.document_ref,
            asset_roles=frozenset({"original"}),
        )
        if source_asset is not None:
            links["source"] = source_asset
        visual_asset = self._linked_content_asset(
            asset_hash=entry.visual_asset_hash,
            owner_ref=entry.fragment_ref,
            asset_roles=frozenset(_CONTENT_VISUAL_ASSET_ROLES),
        )
        if visual_asset is not None:
            links["visual"] = visual_asset
        return links

    def _content_fragment_identity(
        self, canonical_ref: str
    ) -> Mapping[str, Any] | None:
        if not self.content_enabled:
            return None
        try:
            row = self._connection.execute(
                """
                SELECT
                  fragment.stable_ref,
                  fragment.fragment_type,
                  fragment.title,
                  fragment.body,
                  fragment.notes,
                  fragment.ordinal,
                  fragment.source_locator,
                  fragment.extraction_status,
                  fragment.content_hash,
                  fragment.metadata_json,
                  document.stable_ref AS document_ref,
                  document.title AS document_title,
                  document.format AS document_format,
                  document.logical_file_name AS document_file_name,
                  document.source_asset_hash AS document_source_asset_hash
                FROM content_fragments AS fragment
                JOIN content_documents AS document
                  ON document.id=fragment.document_id
                WHERE fragment.stable_ref=?
                """,
                (canonical_ref,),
            ).fetchone()
        except Exception as exc:
            raise RuntimeBoundaryError(
                "content supplemental fragment identity query failed"
            ) from exc
        if row is None:
            return None
        return {
            "fragment_type": str(row["fragment_type"] or ""),
            "title": str(row["title"] or ""),
            "notes": str(row["notes"] or ""),
            "ordinal": int(row["ordinal"]),
            "source_locator": str(row["source_locator"] or ""),
            "extraction_status": str(row["extraction_status"] or ""),
            "content_hash": str(row["content_hash"] or ""),
            "metadata": _parse_business_metadata(row["metadata_json"]),
            "document_ref": str(row["document_ref"] or ""),
            "document_title": str(row["document_title"] or ""),
            "document_format": str(row["document_format"] or ""),
            "document_file_name": str(row["document_file_name"] or ""),
            "document_source_asset_hash": str(
                row["document_source_asset_hash"] or ""
            ),
        }

    def _base_lifecycle_stage_identities(self) -> list[dict[str, str]]:
        try:
            rows = self._connection.execute(
                """
                SELECT code, title, metadata_json
                FROM knowledge_items
                WHERE type='lifecycle_process'
                ORDER BY stable_ref
                """
            ).fetchall()
        except Exception as exc:
            raise RuntimeBoundaryError("lifecycle stage identity query failed") from exc
        result: list[dict[str, str]] = []
        for row in rows:
            metadata = _parse_business_metadata(row["metadata_json"])
            result.append(
                {
                    "code": str(row["code"] or ""),
                    "title": str(row["title"] or ""),
                    "lifecycle_type": str(metadata.get("lifecycle_type", "")),
                }
            )
        return result

    def allowed_object_types(self) -> frozenset[str]:
        try:
            base_types = {
                str(row[0])
                for row in self._connection.execute(
                    "SELECT DISTINCT type FROM knowledge_items"
                ).fetchall()
                if row[0] is not None and str(row[0]).strip()
            }
        except Exception as exc:
            raise RuntimeBoundaryError("base knowledge type discovery failed") from exc
        return frozenset(base_types | self._fragment_types | _DECLARED_OBJECT_TYPES)

    def supports_metadata_filter(self, field: str) -> bool:
        """Check whether the configured snapshot declares a filter field."""

        aliases = {
            "source_refs": ("source_ref", "source_refs"),
            "edition_roles": ("edition_role", "edition_roles"),
        }.get(field)
        if aliases is None:
            return True
        tables = ["knowledge_items"]
        if self.content_enabled:
            tables.extend(("content_documents", "content_fragments"))
        try:
            for table in tables:
                for row in self._connection.execute(
                    f"SELECT metadata_json FROM {table}"
                ).fetchall():
                    metadata = _parse_business_metadata(row["metadata_json"])
                    if any(alias in metadata for alias in aliases):
                        return True
        except Exception as exc:
            raise RuntimeBoundaryError(
                f"{field} support discovery failed"
            ) from exc
        return False

    @property
    def _connection(self):
        return self._runtime.connection

    def validate_integrity(self) -> None:
        try:
            objects = self._connection.execute(
                """
                SELECT
                    COUNT(*) AS total,
                    SUM(CASE WHEN stable_ref IS NULL OR trim(stable_ref) = '' THEN 1 ELSE 0 END)
                        AS invalid
                FROM knowledge_items
                """
            ).fetchone()
            relations = self._connection.execute(
                """
                SELECT
                    COUNT(*) AS total,
                    SUM(
                        CASE
                            WHEN r.stable_ref IS NULL OR trim(r.stable_ref) = ''
                              OR source.stable_ref IS NULL OR target.stable_ref IS NULL
                            THEN 1 ELSE 0
                        END
                    ) AS invalid
                FROM knowledge_relations AS r
                LEFT JOIN knowledge_items AS source ON source.id = r.source_item_id
                LEFT JOIN knowledge_items AS target ON target.id = r.target_item_id
                """
            ).fetchone()
        except Exception as exc:
            raise RuntimeBoundaryError("base knowledge integrity query failed") from exc
        if (
            objects is None
            or relations is None
            or int(objects["total"] or 0) < 1
            or int(objects["invalid"] or 0) != 0
            or int(relations["invalid"] or 0) != 0
        ):
            raise PolicyBlockedError("base knowledge stable identity is incomplete")
        if not self.content_enabled:
            return
        try:
            content = self._connection.execute(
                """
                WITH refs AS (
                  SELECT stable_ref FROM content_documents
                  UNION
                  SELECT stable_ref FROM content_fragments
                )
                SELECT
                  (SELECT COUNT(*) FROM content_documents) AS documents,
                  (SELECT COUNT(*) FROM content_fragments) AS fragments,
                  (
                    SELECT COUNT(*)
                    FROM content_relations
                    WHERE source_ref NOT IN (SELECT stable_ref FROM refs)
                       OR target_ref NOT IN (SELECT stable_ref FROM refs)
                  ) AS dangling_relations,
                  (
                    SELECT COUNT(*)
                    FROM content_fragments
                    WHERE extraction_status='ocr_pending'
                  ) AS pending_ocr
                """
            ).fetchone()
        except Exception as exc:
            raise RuntimeBoundaryError("content knowledge integrity query failed") from exc
        if (
            content is None
            or int(content["documents"] or 0) < 1
            or int(content["fragments"] or 0) < 1
            or int(content["dangling_relations"] or 0) != 0
            or int(content["pending_ocr"] or 0) != 0
        ):
            raise PolicyBlockedError("content knowledge projection is incomplete")
        if self.bindings_enabled:
            try:
                bindings = self._connection.execute(
                    """
                    WITH content_refs AS (
                      SELECT stable_ref FROM content_documents
                      UNION
                      SELECT stable_ref FROM content_fragments
                    )
                    SELECT COUNT(*) AS dangling
                    FROM content_bindings AS binding
                    WHERE binding.status='active'
                      AND binding.confidence IN ('exact', 'manual')
                      AND (
                        binding.content_ref NOT IN (SELECT stable_ref FROM content_refs)
                        OR binding.knowledge_ref NOT IN (
                          SELECT stable_ref FROM knowledge_items
                        )
                      )
                    """
                ).fetchone()
            except Exception as exc:
                raise RuntimeBoundaryError(
                    "active content binding integrity query failed"
                ) from exc
            if bindings is None or int(bindings["dangling"] or 0) != 0:
                raise PolicyBlockedError(
                    "active content binding endpoints are incomplete"
                )

    @staticmethod
    def _object(row: Any, *, include_content: bool) -> dict[str, Any]:
        result: dict[str, Any] = {
            "canonical_ref": str(row["stable_ref"]),
            "object_type": str(row["type"]),
            "display_name": str(row["title"]),
            "status": str(row["status"]),
        }
        for field in ("code", "category"):
            if row[field] is not None and str(row[field]).strip():
                result[field] = str(row[field])
        if str(row["type"]) == "capability":
            rubric = _maturity_rubric_projection(
                row["code"], include_entries=include_content
            )
            if rubric is not None:
                result["maturity_rubric"] = rubric
        if "description" in row.keys() and row["description"]:
            result["definition"] = _short_definition(row["description"])
        if include_content:
            result["description"] = str(row["description"] or "")
            result["business_metadata"] = _parse_business_metadata(row["metadata_json"])
        return result

    def lifecycle_activity_warnings(self) -> tuple[str, ...]:
        self._lifecycle_activity_projection_data()
        return self._lifecycle_activity_projection_warnings

    @property
    def lifecycle_activity_projection_version(self) -> str:
        return ACTIVITY_PROJECTION_VERSION

    def _lifecycle_activity_projection_data(self) -> dict[str, Any]:
        """Build the read-only LC-AP activity projection once per repository."""

        if self._lifecycle_activity_projection_cache is not None:
            return self._lifecycle_activity_projection_cache
        try:
            stage_rows = self._connection.execute(
                """
                SELECT id, stable_ref, code, title, description, status, metadata_json
                FROM knowledge_items
                WHERE type='lifecycle_process'
                ORDER BY stable_ref
                """
            ).fetchall()
        except Exception as exc:
            raise RuntimeBoundaryError(
                "LC-AP activity projection stage query failed"
            ) from exc

        data: dict[str, Any] = {
            "by_ref": {},
            "by_stage_ref": {},
            "by_stage_code": {},
            "legacy_by_activity_ref": {},
            "legacy_by_relation_ref": {},
            "stage_summaries": {},
            "warnings": [],
            "effective_total_count": 0,
            "legacy_physical_total_count": 0,
            "legacy_uncovered_total_count": 0,
        }
        for stage_row in stage_rows:
            metadata = _parse_business_metadata(stage_row["metadata_json"])
            if metadata.get("lifecycle_type") != APPLICATION_LIFECYCLE_TYPE:
                continue
            stage_ref = str(stage_row["stable_ref"])
            stage_code = str(stage_row["code"] or "")
            original_fields = metadata.get("original_business_fields")
            raw_value = (
                original_fields.get(ACTIVITY_SOURCE_FIELD)
                if isinstance(original_fields, Mapping)
                else None
            )
            parsed = parse_activity_field(
                stage_code=stage_code,
                stage_ref=stage_ref,
                raw_value=raw_value,
            )
            source_field_valid = bool(
                isinstance(raw_value, str) and raw_value.strip() and not parsed.warning
            )
            if parsed.warning:
                data["warnings"].append(parsed.warning)
            try:
                legacy_rows = self._connection.execute(
                    """
                    SELECT
                        relation.stable_ref AS relation_ref,
                        target.stable_ref AS activity_ref,
                        target.title AS activity_name
                    FROM knowledge_relations AS relation
                    JOIN knowledge_items AS target
                      ON target.id=relation.target_item_id
                    WHERE relation.source_item_id=?
                      AND relation.relation_type=?
                    ORDER BY relation.stable_ref
                    """,
                    (stage_row["id"], _LEGACY_ACTIVITY_RELATION_TYPE),
                ).fetchall()
            except Exception as exc:
                raise RuntimeBoundaryError(
                    "LC-AP activity projection legacy relation query failed"
                ) from exc

            normalized_legacy = [
                {
                    "relation_ref": str(row["relation_ref"]),
                    "activity_ref": str(row["activity_ref"]),
                    "activity_name": str(row["activity_name"] or "").strip(),
                }
                for row in legacy_rows
            ]
            if raw_value is None and normalized_legacy:
                data["warnings"].append(
                    f"LC-AP activity projection skipped for {stage_code or stage_ref}: "
                    "source field is missing while legacy physical activities exist"
                )
            elif isinstance(raw_value, str) and not raw_value.strip() and normalized_legacy:
                data["warnings"].append(
                    f"LC-AP activity projection skipped for {stage_code or stage_ref}: "
                    "source field is blank while legacy physical activities exist"
                )

            # A physical row may be an exact source segment, a shortened
            # prefix of that segment, or one reference fragment split from
            # its tail.  Only a unique literal containment match is accepted;
            # there is no semantic or fuzzy reassignment here.
            legacy_owners: dict[str, tuple[Any, str]] = {}
            ambiguous_legacy: set[str] = set()
            if not parsed.warning:
                for row in normalized_legacy:
                    name = row["activity_name"]
                    candidates = [
                        activity
                        for activity in parsed.activities
                        if name and name in activity.display_name
                    ]
                    if len(candidates) != 1:
                        if len(candidates) > 1:
                            ambiguous_legacy.add(row["relation_ref"])
                        continue
                    activity = candidates[0]
                    exact = name == activity.display_name
                    numbered_prefix = bool(
                        re.match(r"^\d+(?:['’′])?[）)]", name)
                    )
                    role = (
                        "source_segment"
                        if exact or numbered_prefix
                        else "reference_fragment"
                    )
                    legacy_owners[row["relation_ref"]] = (activity, role)

            if ambiguous_legacy:
                data["warnings"].append(
                    f"LC-AP activity projection retained ambiguous legacy rows for "
                    f"{stage_code or stage_ref}"
                )

            records: list[dict[str, Any]] = []
            covered_legacy_refs: set[str] = set()
            covered_legacy_relation_refs: set[str] = set()
            for activity in parsed.activities:
                matches = [
                    row
                    for row in normalized_legacy
                    if row["relation_ref"] in legacy_owners
                    and legacy_owners[row["relation_ref"]][0] == activity
                ]
                match_roles = {
                    row["relation_ref"]: legacy_owners[row["relation_ref"]][1]
                    for row in matches
                }
                legacy_activity_refs = tuple(
                    row["activity_ref"] for row in matches
                )
                legacy_relation_refs = tuple(
                    row["relation_ref"] for row in matches
                )
                covered_legacy_refs.update(legacy_activity_refs)
                covered_legacy_relation_refs.update(legacy_relation_refs)
                effective_ref = activity_ref(stage_code, activity.activity_number)
                coverage = "covered" if matches else "no_exact_legacy_row"
                projection_metadata = {
                    "derived": True,
                    "projection_source": ACTIVITY_PROJECTION_SOURCE,
                    "projection_version": ACTIVITY_PROJECTION_VERSION,
                    "source_stage_code": stage_code,
                    "source_stage_ref": stage_ref,
                    "source_field": ACTIVITY_SOURCE_FIELD,
                    "activity_number": activity.activity_number,
                    "ordinal": activity.ordinal,
                    "source_text": activity.display_name,
                    "activity_text": activity.text,
                    "legacy_coverage": coverage,
                    "covered_legacy_roles": [
                        {
                            "relation_ref": row["relation_ref"],
                            "role": match_roles[row["relation_ref"]],
                        }
                        for row in matches
                    ],
                    "covered_legacy_activity_refs": list(legacy_activity_refs),
                    "covered_legacy_relation_refs": list(legacy_relation_refs),
                }
                item = {
                    "canonical_ref": effective_ref,
                    "object_type": ACTIVITY_OBJECT_TYPE,
                    "display_name": activity.display_name,
                    "status": "active",
                    "category": "生命周期活动",
                    "definition": _short_definition(activity.display_name),
                    "description": activity.display_name,
                    "business_metadata": {
                        "lifecycle_activity_projection": projection_metadata
                    },
                }
                record = {
                    "stage_ref": stage_ref,
                    "stage_code": stage_code,
                    "stage_name": str(stage_row["title"] or ""),
                    "activity": activity,
                    "canonical_ref": effective_ref,
                    "object": item,
                    "legacy_activity_refs": legacy_activity_refs,
                    "legacy_relation_refs": legacy_relation_refs,
                }
                records.append(record)
                data["by_ref"][effective_ref] = record

                marker = {
                    "derived": False,
                    "projection_source": ACTIVITY_PROJECTION_SOURCE,
                    "source_stage_code": stage_code,
                    "source_stage_ref": stage_ref,
                    "source_field": ACTIVITY_SOURCE_FIELD,
                    "legacy": True,
                    "legacy_status": "covered_by_effective_activity",
                    "covered_by_canonical_ref": effective_ref,
                    "activity_number": activity.activity_number,
                    "source_text": activity.display_name,
                }
                for legacy in matches:
                    role = match_roles[legacy["relation_ref"]]
                    legacy_marker = {
                        **marker,
                        "legacy_status": (
                            "covered_reference_fragment_of_effective_activity"
                            if role == "reference_fragment"
                            else "covered_by_effective_activity"
                        ),
                        "legacy_role": role,
                        "not_current_activity": role == "reference_fragment",
                    }
                    data["legacy_by_activity_ref"].setdefault(
                        legacy["activity_ref"], legacy_marker
                    )
                    data["legacy_by_relation_ref"][legacy["relation_ref"]] = {
                        **legacy_marker,
                        "legacy_relation_ref": legacy["relation_ref"],
                        "legacy_activity_ref": legacy["activity_ref"],
                    }

            uncovered_rows = [
                row
                for row in normalized_legacy
                if row["relation_ref"] not in legacy_owners
                and row["relation_ref"] not in ambiguous_legacy
            ]
            ambiguous_rows = [
                row
                for row in normalized_legacy
                if row["relation_ref"] in ambiguous_legacy
            ]
            if uncovered_rows:
                data["warnings"].append(
                    f"LC-AP activity projection retained unmapped legacy rows for "
                    f"{stage_code or stage_ref}"
                )
            for row in (*uncovered_rows, *ambiguous_rows):
                marker = {
                    "derived": False,
                    "projection_source": ACTIVITY_PROJECTION_SOURCE,
                    "source_stage_code": stage_code,
                    "source_stage_ref": stage_ref,
                    "source_field": ACTIVITY_SOURCE_FIELD,
                    "legacy": True,
                    "legacy_status": (
                        "ambiguous_source_mapping"
                        if row in ambiguous_rows
                        else (
                            "legacy_projection_unavailable"
                            if not source_field_valid
                            else "unmapped_physical_activity"
                        )
                    ),
                    "source_text": row["activity_name"],
                    "legacy_relation_ref": row["relation_ref"],
                    "legacy_activity_ref": row["activity_ref"],
                }
                if source_field_valid:
                    marker["not_current_activity"] = True
                data["legacy_by_activity_ref"].setdefault(
                    row["activity_ref"], marker
                )
                data["legacy_by_relation_ref"][row["relation_ref"]] = marker

            summary = {
                "derived": True,
                "projection_source": ACTIVITY_PROJECTION_SOURCE,
                "projection_version": ACTIVITY_PROJECTION_VERSION,
                "source_field": ACTIVITY_SOURCE_FIELD,
                "stage_code": stage_code,
                "projection_available": bool(
                    source_field_valid
                    and not ambiguous_legacy
                    and not uncovered_rows
                ),
                "effective_activity_count": len(records),
                "legacy_physical_activity_count": len(normalized_legacy),
                "legacy_uncovered_activity_count": len(uncovered_rows),
                "legacy_uncovered_activity_titles": [
                    row["activity_name"] for row in uncovered_rows
                ],
                "legacy_ambiguous_activity_count": len(ambiguous_rows),
                "legacy_reference_fragment_count": sum(
                    1
                    for _relation_ref, (_activity, role) in legacy_owners.items()
                    if role == "reference_fragment"
                ),
                "legacy_status": "readable_legacy_rows_are_not_current_activities",
            }
            data["by_stage_ref"][stage_ref] = records
            data["by_stage_code"][stage_code] = records
            data["stage_summaries"][stage_ref] = summary
            data["effective_total_count"] += len(records)
            data["legacy_physical_total_count"] += len(normalized_legacy)
            data["legacy_uncovered_total_count"] += len(uncovered_rows)
            data.setdefault("legacy_ambiguous_total_count", 0)
            data["legacy_ambiguous_total_count"] += len(ambiguous_rows)
            data.setdefault("legacy_reference_fragment_total_count", 0)
            data["legacy_reference_fragment_total_count"] += summary[
                "legacy_reference_fragment_count"
            ]

        for summary in data["stage_summaries"].values():
            summary["effective_total_count"] = data["effective_total_count"]
            summary["legacy_physical_total_count"] = data[
                "legacy_physical_total_count"
            ]
            summary["legacy_uncovered_total_count"] = data[
                "legacy_uncovered_total_count"
            ]
            summary["legacy_ambiguous_total_count"] = data.get(
                "legacy_ambiguous_total_count", 0
            )
            summary["legacy_reference_fragment_total_count"] = data.get(
                "legacy_reference_fragment_total_count", 0
            )
        data["warnings"] = list(dict.fromkeys(data["warnings"]))
        self._lifecycle_activity_projection_warnings = tuple(data["warnings"])
        self._lifecycle_activity_projection_cache = data
        return data

    def _lifecycle_activity_record(
        self, canonical_ref: str
    ) -> dict[str, Any] | None:
        return self._lifecycle_activity_projection_data()["by_ref"].get(canonical_ref)

    def _lifecycle_activity_stage_summary(
        self, stage_ref: str
    ) -> dict[str, Any] | None:
        summary = self._lifecycle_activity_projection_data()["stage_summaries"].get(
            stage_ref
        )
        return deepcopy(summary) if summary is not None else None

    def _legacy_activity_marker(
        self, canonical_ref: str
    ) -> dict[str, Any] | None:
        marker = self._lifecycle_activity_projection_data()[
            "legacy_by_activity_ref"
        ].get(canonical_ref)
        return deepcopy(marker) if marker is not None else None

    def _legacy_activity_relation_marker(
        self, relation_ref: str
    ) -> dict[str, Any] | None:
        marker = self._lifecycle_activity_projection_data()[
            "legacy_by_relation_ref"
        ].get(relation_ref)
        return deepcopy(marker) if marker is not None else None

    def _decorate_legacy_activity_item(
        self, item: dict[str, Any]
    ) -> dict[str, Any]:
        if str(item.get("object_type", "")) != _LEGACY_ACTIVITY_TYPE:
            return item
        marker = self._legacy_activity_marker(str(item.get("canonical_ref", "")))
        if marker is None:
            return item
        metadata = item.get("business_metadata")
        if not isinstance(metadata, dict):
            metadata = {}
            item["business_metadata"] = metadata
        metadata["lifecycle_activity_projection"] = marker
        return item

    def _decorate_legacy_activity_relation(
        self, relation: dict[str, Any]
    ) -> dict[str, Any]:
        if str(relation.get("relation_type", "")) != _LEGACY_ACTIVITY_RELATION_TYPE:
            return relation
        marker = self._legacy_activity_relation_marker(
            str(relation.get("relation_ref", ""))
        )
        if marker is None:
            return relation
        metadata = relation.get("business_metadata")
        if not isinstance(metadata, dict):
            metadata = {}
            relation["business_metadata"] = metadata
        metadata["lifecycle_activity_projection"] = marker
        return relation

    @staticmethod
    def _content_document(row: Any, *, include_content: bool) -> dict[str, Any]:
        metadata = _parse_business_metadata(row["metadata_json"])
        result: dict[str, Any] = {
            "canonical_ref": str(row["stable_ref"]),
            "object_type": "content_document",
            "display_name": str(row["title"]),
            "status": str(metadata.pop("inclusion_status", "approved")),
            "format": str(row["format"]),
            "semantic_source": bool(row["semantic_source"]),
            "logical_file_name": str(row["logical_file_name"]),
        }
        result["definition"] = str(row["title"] or "")
        result["reading_hint"] = _CONTENT_DOCUMENT_READING_HINT
        result.update(_historical_edition_metadata(row["stable_ref"], row["title"]))
        if include_content:
            result.update(
                {
                    "description": "",
                    "parser": str(row["parser"]),
                    "ocr_policy": str(row["ocr_policy"]),
                    "asset_hash": str(row["source_asset_hash"]),
                    "business_metadata": metadata,
                }
            )
        return result

    @staticmethod
    def _content_fragment(row: Any, *, include_content: bool) -> dict[str, Any]:
        metadata = _parse_business_metadata(row["metadata_json"])
        result: dict[str, Any] = {
            "canonical_ref": str(row["stable_ref"]),
            "object_type": str(row["fragment_type"]),
            "display_name": str(row["title"] or row["stable_ref"]),
            "status": "available",
            "parent_ref": str(row["document_stable_ref"]),
            "ordinal": int(row["ordinal"]),
            "extraction_status": str(row["extraction_status"]),
        }
        result["definition"] = str(row["title"] or row["stable_ref"])
        result.update(
            _historical_edition_metadata(
                row["stable_ref"],
                row["document_title"] if "document_title" in row.keys() else "",
            )
        )
        if "document_title" in row.keys() and row["document_title"]:
            result["parent_name"] = str(row["document_title"])
        method_unit = metadata.get("method_unit")
        if row["extraction_status"] == "method_structure_v1" and isinstance(method_unit, dict):
            # Keep this bounded identity/coverage visible in Search as well as
            # Detail. A candidate is not an approved source or a raw PDF page.
            result["method_unit"] = method_unit
            result["status"] = (
                "approved_derivative"
                if method_unit.get("approval_status") == "approved"
                else "candidate"
            )
        if include_content:
            result.update(
                {
                    "description": str(row["body"] or ""),
                    "notes": str(row["notes"] or ""),
                    "content_location": str(row["source_locator"]),
                    "content_hash": str(row["content_hash"]),
                    "business_metadata": metadata,
                }
            )
        return result

    def _content_supplemental_fragment(
        self,
        entry: SupplementalEntry,
        *,
        include_content: bool,
    ) -> dict[str, Any]:
        """Project one validated supplement using the existing fragment ref."""

        reading_hint = _CONTENT_FRAGMENT_SUPPLEMENTAL_READING_HINT
        if not entry.default_search_allowed:
            reading_hint += _CONTENT_FRAGMENT_SOURCE_VERSION_CONFLICT_HINT
        business_metadata = {
            **dict(entry.base_metadata),
            **entry.metadata(),
        }
        asset_links = self._supplemental_content_asset_links(entry)
        if asset_links:
            projection = business_metadata.get("content_supplemental_projection")
            if isinstance(projection, dict):
                projection["content_asset_links"] = asset_links
        result: dict[str, Any] = {
            "canonical_ref": entry.fragment_ref,
            "object_type": entry.fragment_type,
            "display_name": entry.title,
            "status": "available",
            "parent_ref": entry.document_ref,
            "ordinal": entry.ordinal,
            "extraction_status": entry.base_extraction_status,
            "definition": entry.title,
            "parent_name": entry.document_title,
            "reading_hint": reading_hint,
            "business_metadata": business_metadata,
            "_content_supplemental": True,
        }
        if include_content:
            result.update(
                {
                    "description": entry.base_body,
                    "notes": entry.notes,
                    "content_location": entry.base_source_locator,
                    "content_hash": entry.base_content_hash,
                    "supplemental_body": entry.body_text,
                    "supplemental_content_location": entry.source_locator,
                    "supplemental_content_hash": entry.supplemental_body_hash,
                }
            )
        return result

    def _content_fragment_projection(
        self,
        row: Any,
        *,
        include_content: bool,
    ) -> dict[str, Any]:
        entry = self.content_supplemental.entry(str(row["stable_ref"]))
        if entry is not None:
            return self._content_supplemental_fragment(
                entry,
                include_content=include_content,
            )
        return self._content_fragment(row, include_content=include_content)

    def content_supplemental_warnings(self) -> tuple[str, ...]:
        return self.content_supplemental.warnings

    @property
    def content_supplemental_projection_version(self) -> str:
        return self.content_supplemental.cursor_version

    @staticmethod
    def _base_relation(row: Any) -> dict[str, Any]:
        item: dict[str, Any] = {
            "relation_ref": str(row["stable_ref"]),
            "relation_type": str(row["relation_type"]),
            "source_ref": str(row["source_stable_ref"]),
            "target_ref": str(row["target_stable_ref"]),
            "confidence": str(row["confidence"]),
            "relation_owner": "knowledge_relation",
            "business_metadata": _parse_business_metadata(row["metadata_json"]),
        }
        for endpoint in ("source", "target"):
            type_key = f"{endpoint}_type"
            code_key = f"{endpoint}_code"
            name_key = f"{endpoint}_name"
            definition_key = f"{endpoint}_definition"
            if type_key in row.keys() and row[type_key] is not None:
                item[type_key] = str(row[type_key])
            if code_key in row.keys() and row[code_key] is not None and str(row[code_key]).strip():
                item[code_key] = str(row[code_key])
            if name_key in row.keys() and row[name_key] is not None:
                item[name_key] = str(row[name_key])
            if definition_key in row.keys() and row[definition_key] is not None:
                item[definition_key] = _short_definition(row[definition_key])
        if row["relation_label"] is not None and str(row["relation_label"]).strip():
            item["relation_label"] = str(row["relation_label"])
        return item

    @staticmethod
    def _content_relation(row: Any) -> dict[str, Any]:
        item: dict[str, Any] = {
            "relation_ref": str(row["stable_ref"]),
            "relation_type": str(row["relation_type"]),
            "source_ref": str(
                row["source_ref"]
                if "source_ref" in row.keys()
                else row["source_stable_ref"]
            ),
            "target_ref": str(
                row["target_ref"]
                if "target_ref" in row.keys()
                else row["target_stable_ref"]
            ),
            "confidence": "exact",
            "relation_owner": "content_relation",
            "business_metadata": _parse_business_metadata(row["metadata_json"]),
        }
        for endpoint in ("source", "target"):
            type_key = f"{endpoint}_type"
            code_key = f"{endpoint}_code"
            name_key = f"{endpoint}_name"
            definition_key = f"{endpoint}_definition"
            if type_key in row.keys() and row[type_key] is not None:
                item[type_key] = str(row[type_key])
            if code_key in row.keys() and row[code_key] is not None and str(row[code_key]).strip():
                item[code_key] = str(row[code_key])
            if name_key in row.keys() and row[name_key] is not None:
                item[name_key] = str(row[name_key])
            if definition_key in row.keys() and row[definition_key] is not None:
                item[definition_key] = _short_definition(row[definition_key])
        if row["relation_label"] is not None and str(row["relation_label"]).strip():
            item["relation_label"] = str(row["relation_label"])
        if row["ordinal"] is not None:
            item["ordinal"] = int(row["ordinal"])
        return item

    @staticmethod
    def _binding_relation(row: Any) -> dict[str, Any]:
        identity = "\u0000".join(
            (
                str(row["content_ref"]),
                str(row["knowledge_ref"]),
                str(row["binding_type"]),
            )
        ).encode("utf-8")
        binding_type = str(row["binding_type"])
        item: dict[str, Any] = {
            "relation_ref": f"base:content_binding:{hashlib.sha256(identity).hexdigest()}",
            "relation_type": binding_type,
            "binding_type": binding_type,
            "relation_owner": "content_binding",
            "source_ref": str(row["content_ref"]),
            "target_ref": str(row["knowledge_ref"]),
            "confidence": str(row["confidence"]),
            "business_metadata": _parse_business_metadata(row["metadata_json"]),
        }
        for endpoint in ("source", "target"):
            type_key = f"{endpoint}_type"
            code_key = f"{endpoint}_code"
            name_key = f"{endpoint}_name"
            definition_key = f"{endpoint}_definition"
            if type_key in row.keys() and row[type_key] is not None:
                item[type_key] = str(row[type_key])
            if code_key in row.keys() and row[code_key] is not None and str(row[code_key]).strip():
                item[code_key] = str(row[code_key])
            if name_key in row.keys() and row[name_key] is not None:
                item[name_key] = str(row[name_key])
            if definition_key in row.keys() and row[definition_key] is not None:
                item[definition_key] = _short_definition(row[definition_key])
        return item

    def object_type(self, canonical_ref: str) -> str | None:
        item = self.get_object(canonical_ref)
        return str(item["object_type"]) if item is not None else None

    def _lifecycle_scope_for_type(
        self, lifecycle_type: Any
    ) -> dict[str, Any] | None:
        scope_code = _LIFECYCLE_TYPE_TO_SCOPE_CODE.get(str(lifecycle_type))
        if scope_code is None:
            return None
        try:
            rows = self._connection.execute(
                """
                SELECT stable_ref, type, code, title, description,
                       category, status, metadata_json
                FROM knowledge_items
                WHERE type='scope_type' AND code=?
                ORDER BY stable_ref
                """,
                (scope_code,),
            ).fetchall()
        except Exception as exc:
            raise RuntimeBoundaryError("lifecycle scope query failed") from exc
        if len(rows) > 1:
            raise PolicyBlockedError(
                "lifecycle scope identity is ambiguous",
                code="AMBIGUOUS_REFERENCE",
            )
        row = rows[0] if rows else None
        return self._object(row, include_content=False) if row is not None else None

    @staticmethod
    def _lifecycle_type_for_item(item: Mapping[str, Any]) -> str | None:
        object_type = str(item.get("object_type", ""))
        if object_type == "scope_type":
            return _LIFECYCLE_SCOPE_CODE_TO_TYPE.get(
                str(item.get("code", "")).strip()
            )
        if object_type != "lifecycle_process":
            return None
        metadata = item.get("business_metadata")
        if not isinstance(metadata, Mapping):
            return None
        lifecycle_type = str(metadata.get("lifecycle_type", "")).strip()
        return (
            lifecycle_type
            if lifecycle_type in _LIFECYCLE_TYPE_TO_SCOPE_CODE
            else None
        )

    @staticmethod
    def _lifecycle_order(item: Mapping[str, Any]) -> int | None:
        metadata = item.get("business_metadata")
        if not isinstance(metadata, Mapping):
            return None
        raw_order = metadata.get("order")
        if raw_order in (None, "") or isinstance(raw_order, bool):
            return None
        try:
            return int(raw_order)
        except (TypeError, ValueError):
            return None

    def _lifecycle_stage_items(self, lifecycle_type: str) -> list[dict[str, Any]]:
        if lifecycle_type not in _LIFECYCLE_TYPE_TO_SCOPE_CODE:
            return []
        try:
            rows = self._connection.execute(
                """
                SELECT stable_ref, type, code, title, description,
                       category, status, metadata_json
                FROM knowledge_items
                WHERE type='lifecycle_process'
                ORDER BY stable_ref
                """
            ).fetchall()
        except Exception as exc:
            raise RuntimeBoundaryError("lifecycle stage query failed") from exc
        stages: list[dict[str, Any]] = []
        for row in rows:
            metadata = _parse_business_metadata(row["metadata_json"])
            if str(metadata.get("lifecycle_type", "")).strip() != lifecycle_type:
                continue
            item = self._object(row, include_content=False)
            item["business_metadata"] = metadata
            self._attach_lifecycle_projection_summary(item)
            self._attach_lifecycle_activity_summary(item)
            stages.append(item)
        stages.sort(
            key=lambda item: (
                self._lifecycle_order(item)
                if self._lifecycle_order(item) is not None
                else 2**31 - 1,
                str(item["canonical_ref"]),
            )
        )
        return stages

    def _attach_lifecycle_projection_summary(self, item: dict[str, Any]) -> None:
        if not self.lifecycle_projection.enabled:
            return
        if str(item.get("object_type", "")) != "lifecycle_process":
            return
        metadata = item.get("business_metadata")
        if not isinstance(metadata, dict):
            metadata = {}
            item["business_metadata"] = metadata
        summary = self.lifecycle_projection.stage_summary(str(item.get("code", "")))
        if summary is not None:
            metadata["lifecycle_projection"] = summary

    def _attach_lifecycle_activity_summary(self, item: dict[str, Any]) -> None:
        if str(item.get("object_type", "")) != "lifecycle_process":
            return
        summary = self._lifecycle_activity_stage_summary(
            str(item.get("canonical_ref", ""))
        )
        if summary is None:
            return
        metadata = item.get("business_metadata")
        if not isinstance(metadata, dict):
            metadata = {}
            item["business_metadata"] = metadata
        metadata["lifecycle_activity_projection"] = summary
        if summary.get("projection_available"):
            records = self._lifecycle_activity_projection_data()["by_stage_ref"].get(
                str(item.get("canonical_ref", "")), ()
            )
            metadata["main_activities"] = [
                str(record["object"]["display_name"]) for record in records
            ]

    def _lifecycle_policy_relations(
        self, anchor: Mapping[str, Any], direction: str
    ) -> list[dict[str, Any]]:
        if not self.lifecycle_projection.enabled:
            return []
        canonical_ref = str(anchor["canonical_ref"])
        object_type = str(anchor.get("object_type", ""))
        if object_type == "lifecycle_process":
            if direction not in {"outgoing", "both"}:
                return []
            return self.lifecycle_projection.relations_for_stage(anchor)
        if object_type != POLICY_OBJECT_TYPE or direction not in {"incoming", "both"}:
            return []
        stage_code = self.lifecycle_projection.row_stage_code(canonical_ref)
        if stage_code is None:
            return []
        stage = next(
            (
                item
                for item in self._lifecycle_stage_items("data")
                if str(item.get("code", "")) == stage_code
            ),
            None,
        )
        if stage is None:
            return []
        result: list[dict[str, Any]] = []
        for relation in self.lifecycle_projection.relations_for_stage(stage):
            if relation.get("target_ref") != canonical_ref:
                continue
            # The derived edge is stage -> policy.  When the policy is the
            # anchor, the stage is the related object, so endpoint projection
            # and object_types filtering must use the source endpoint.
            incoming_relation = dict(relation)
            incoming_relation["_projection_other_endpoint"] = "source"
            result.append(incoming_relation)
        return result

    def _lifecycle_activity_relation(
        self, record: Mapping[str, Any]
    ) -> dict[str, Any]:
        activity = record["object"]
        stage = self.get_object(str(record["stage_ref"])) or {}
        activity_metadata = activity.get("business_metadata", {}).get(
            "lifecycle_activity_projection", {}
        )
        return {
            "relation_ref": activity_relation_ref(
                str(record["stage_ref"]), str(record["canonical_ref"])
            ),
            "relation_type": ACTIVITY_RELATION_TYPE,
            "relation_label": ACTIVITY_RELATION_LABEL,
            "source_ref": str(record["stage_ref"]),
            "source_type": "lifecycle_process",
            "source_code": str(record.get("stage_code", "")),
            "source_name": str(record.get("stage_name", "")),
            "source_definition": _short_definition(
                stage.get("description") or stage.get("definition")
            ),
            "target_ref": str(record["canonical_ref"]),
            "target_type": ACTIVITY_OBJECT_TYPE,
            "target_name": str(activity.get("display_name", "")),
            "target_definition": _short_definition(
                activity.get("description") or activity.get("definition")
            ),
            "confidence": "derived",
            "relation_owner": ACTIVITY_RELATION_OWNER,
            "business_metadata": {
                "lifecycle_activity_projection": dict(activity_metadata)
            },
            "ordinal": int(record["activity"].ordinal),
            "_relation_scope": ACTIVITY_RELATION_SCOPE,
        }

    def _lifecycle_activity_relations(
        self, canonical_ref: str, direction: str
    ) -> list[dict[str, Any]]:
        data = self._lifecycle_activity_projection_data()
        result: list[dict[str, Any]] = []
        if direction in {"outgoing", "both"}:
            for record in data["by_stage_ref"].get(canonical_ref, ()):
                relation = self._lifecycle_activity_relation(record)
                relation["_projection_other_endpoint"] = "target"
                result.append(relation)
        if direction in {"incoming", "both"}:
            record = data["by_ref"].get(canonical_ref)
            if record is not None:
                relation = self._lifecycle_activity_relation(record)
                relation["_projection_other_endpoint"] = "source"
                result.append(relation)
        return result

    @staticmethod
    def _lifecycle_relation_ref(scope_ref: str, stage_ref: str) -> str:
        return (
            "base:derived_relation:lifecycle_contains_process:"
            f"{quote(scope_ref, safe='')}:{quote(stage_ref, safe='')}"
        )

    @classmethod
    def _lifecycle_relation(
        cls,
        scope: Mapping[str, Any],
        stage: Mapping[str, Any],
        lifecycle_type: str,
    ) -> dict[str, Any]:
        relation: dict[str, Any] = {
            "relation_ref": cls._lifecycle_relation_ref(
                str(scope["canonical_ref"]), str(stage["canonical_ref"])
            ),
            "relation_type": _LIFECYCLE_DERIVED_RELATION_TYPE,
            "relation_label": _LIFECYCLE_DERIVED_RELATION_LABEL,
            "source_ref": str(scope["canonical_ref"]),
            "source_type": str(scope.get("object_type", "scope_type")),
            "source_code": str(scope.get("code", "")),
            "source_name": str(scope.get("display_name", "")),
            "source_definition": _short_definition(
                scope.get("description") or scope.get("definition")
            ),
            "target_ref": str(stage["canonical_ref"]),
            "target_type": str(stage.get("object_type", "lifecycle_process")),
            "target_code": str(stage.get("code", "")),
            "target_name": str(stage.get("display_name", "")),
            "target_definition": _short_definition(
                stage.get("description") or stage.get("definition")
            ),
            "confidence": "derived",
            "relation_owner": _LIFECYCLE_DERIVED_RELATION_OWNER,
            "business_metadata": {"lifecycle_type": lifecycle_type},
            "_relation_scope": "derived_lifecycle",
        }
        order = cls._lifecycle_order(stage)
        if order is not None:
            relation["ordinal"] = order
        return relation

    def _lifecycle_projection_relations(
        self, anchor: Mapping[str, Any] | None, direction: str
    ) -> list[dict[str, Any]]:
        if anchor is None:
            return []
        lifecycle_type = self._lifecycle_type_for_item(anchor)
        if lifecycle_type is None:
            return []
        if anchor.get("object_type") == "scope_type":
            if direction not in {"outgoing", "both"}:
                return []
            stages = self._lifecycle_stage_items(lifecycle_type)
            result = [
                self._lifecycle_relation(anchor, stage, lifecycle_type)
                for stage in stages
            ]
            for relation in result:
                relation["_projection_other_endpoint"] = "target"
                if lifecycle_type == "data":
                    summary = self.lifecycle_projection.stage_summary(
                        str(relation.get("target_code", ""))
                    )
                    if summary is not None:
                        relation.setdefault("business_metadata", {})[
                            "lifecycle_projection"
                        ] = summary
            return result
        if direction not in {"incoming", "both"}:
            return []
        scope = self._lifecycle_scope_for_type(lifecycle_type)
        if scope is None:
            return []
        relation = self._lifecycle_relation(scope, anchor, lifecycle_type)
        relation["_projection_other_endpoint"] = "source"
        if lifecycle_type == "data":
            summary = self.lifecycle_projection.stage_summary(
                str(anchor.get("code", ""))
            )
            if summary is not None:
                relation.setdefault("business_metadata", {})[
                    "lifecycle_projection"
                ] = summary
        return [relation]

    def _decorate_hierarchy(self, items: list[dict[str, Any]]) -> None:
        refs = tuple(dict.fromkeys(str(item["canonical_ref"]) for item in items))
        if not refs:
            return
        placeholders = ", ".join("?" for _ref in refs)
        try:
            rows = self._connection.execute(
                f"""
                SELECT child.stable_ref AS child_ref,
                       parent.stable_ref AS parent_ref,
                       parent.type AS parent_type,
                       parent.code AS parent_code,
                       parent.title AS parent_name
                FROM knowledge_relations AS relation
                JOIN knowledge_items AS child
                  ON child.id=relation.source_item_id
                JOIN knowledge_items AS parent
                  ON parent.id=relation.target_item_id
                WHERE relation.relation_type='belongs_to'
                  AND child.stable_ref IN ({placeholders})
                ORDER BY child.stable_ref, parent.stable_ref
                """,
                refs,
            ).fetchall()
        except Exception as exc:
            raise RuntimeBoundaryError("knowledge hierarchy query failed") from exc

        parents: dict[str, list[dict[str, Any]]] = {}
        for row in rows:
            identity: dict[str, Any] = {
                "canonical_ref": str(row["parent_ref"]),
                "object_type": str(row["parent_type"]),
                "display_name": str(row["parent_name"]),
            }
            if row["parent_code"] is not None and str(row["parent_code"]).strip():
                identity["code"] = str(row["parent_code"])
            parents.setdefault(str(row["child_ref"]), []).append(identity)

        for item in items:
            object_type = str(item.get("object_type", ""))
            hierarchy: dict[str, Any] = {"level": _hierarchy_level(object_type)}
            direct = parents.get(str(item["canonical_ref"]), [])
            domains = [
                parent
                for parent in direct
                if str(parent["object_type"]).endswith("_domain")
            ]
            other_parents = [
                parent
                for parent in direct
                if not str(parent["object_type"]).endswith("_domain")
            ]
            if object_type.endswith("_domain"):
                hierarchy["domain"] = {
                    key: item[key]
                    for key in ("canonical_ref", "object_type", "display_name", "code")
                    if key in item
                }
            elif len(domains) == 1:
                hierarchy["domain"] = domains[0]
            elif len(domains) > 1:
                hierarchy["domains"] = domains
            if len(other_parents) == 1:
                hierarchy["parent"] = other_parents[0]
            elif len(other_parents) > 1:
                hierarchy["parents"] = other_parents
            lifecycle_type = self._lifecycle_type_for_item(item)
            if lifecycle_type is not None and object_type == "lifecycle_process":
                scope = self._lifecycle_scope_for_type(lifecycle_type)
                if scope is not None:
                    hierarchy["lifecycle"] = {
                        key: scope[key]
                        for key in (
                            "canonical_ref",
                            "object_type",
                            "display_name",
                            "code",
                        )
                        if key in scope
                    }
                    hierarchy["lifecycle"]["lifecycle_type"] = lifecycle_type
                    hierarchy["lifecycle"]["derived"] = True
            item["hierarchy"] = hierarchy

    @staticmethod
    def _standard_mapping_relation_ref(
        source_ref: str,
        focus_ref: str,
        target_ref: str,
    ) -> str:
        return (
            "base:derived_relation:maps_to_standard:"
            f"{quote(source_ref, safe='')}:{quote(focus_ref, safe='')}"
            f":{quote(target_ref, safe='')}"
        )

    @staticmethod
    def _derived_mapping_relation_candidates(relation_ref: str) -> tuple[str, ...]:
        prefix = "base:derived_relation:maps_to_standard:"
        if not relation_ref.startswith(prefix):
            return ()
        encoded = relation_ref.removeprefix(prefix).split(":")
        if len(encoded) != 3 or not all(encoded):
            return ()
        source_ref, _focus_ref, target_ref = (unquote(value) for value in encoded)
        return tuple(dict.fromkeys((source_ref, target_ref)))

    @staticmethod
    def _derived_lifecycle_relation_candidates(
        relation_ref: str,
    ) -> tuple[str, str] | None:
        prefix = "base:derived_relation:lifecycle_contains_process:"
        if not relation_ref.startswith(prefix):
            return None
        encoded = relation_ref.removeprefix(prefix).split(":")
        if len(encoded) != 2 or not all(encoded):
            return None
        scope_ref, stage_ref = (unquote(value) for value in encoded)
        return scope_ref, stage_ref

    @staticmethod
    def _derived_lifecycle_policy_relation_candidates(
        relation_ref: str,
    ) -> tuple[str, str] | None:
        prefix = "base:derived_relation:lifecycle_contains_policy:"
        if not relation_ref.startswith(prefix):
            return None
        encoded = relation_ref.removeprefix(prefix).split(":")
        if len(encoded) != 2 or not all(encoded):
            return None
        stage_ref, policy_ref = (unquote(value) for value in encoded)
        return stage_ref, policy_ref

    def _standard_focuses_for_capability(
        self,
        capability_ref: str,
    ) -> list[dict[str, Any]]:
        try:
            rows = self._connection.execute(
                """
                SELECT
                  child.stable_ref, child.type, child.code, child.title,
                  child.description, child.category, child.status,
                  child.metadata_json
                FROM knowledge_relations AS relation
                JOIN knowledge_items AS child
                  ON child.id=relation.source_item_id
                JOIN knowledge_items AS parent
                  ON parent.id=relation.target_item_id
                WHERE relation.relation_type='belongs_to'
                  AND parent.stable_ref=?
                  AND child.type='capability_focus'
                ORDER BY child.stable_ref
                """,
                (capability_ref,),
            ).fetchall()
        except Exception as exc:
            raise RuntimeBoundaryError(
                "standard mapping capability focus query failed"
            ) from exc
        return [self._object(row, include_content=False) for row in rows]

    def _standard_control_rows(self) -> list[Any]:
        try:
            return self._connection.execute(
                """
                SELECT stable_ref, type, code, title, description,
                       category, status, metadata_json
                FROM knowledge_items
                WHERE type='standard_control'
                  AND status='active'
                ORDER BY stable_ref
                """
            ).fetchall()
        except Exception as exc:
            raise RuntimeBoundaryError("standard control mapping query failed") from exc

    def _standard_mapping_relation(
        self,
        *,
        source: Mapping[str, Any],
        focus: Mapping[str, Any],
        control: Mapping[str, Any],
        mapping: Mapping[str, str],
        direction: str,
        anchor_is_target: bool = False,
    ) -> dict[str, Any]:
        source_ref = str(source["canonical_ref"])
        focus_ref = str(focus["canonical_ref"])
        target_ref = str(control["canonical_ref"])
        relation_direction = "target_to_source" if anchor_is_target else "source_to_target"
        if source_ref == target_ref:
            relation_direction = direction
        framework_code = mapping["framework_code"]
        framework_title = mapping["framework_title"]
        original_control_id = mapping["original_control_id"]
        return {
            "relation_ref": self._standard_mapping_relation_ref(
                source_ref, focus_ref, target_ref
            ),
            "relation_type": "maps_to_standard",
            "source_ref": source_ref,
            "target_ref": target_ref,
            "target_code": str(control.get("code", "")),
            "target_name": str(control.get("display_name", "")),
            "target_definition": _short_definition(
                control.get("description") or control.get("definition")
            ),
            "confidence": mapping["confidence"],
            "relation_owner": mapping["owner"],
            "via": {
                "canonical_ref": focus_ref,
                "code": str(focus.get("code", "")),
                "display_name": str(focus.get("display_name", "")),
            },
            "mapping_path": (
                [focus_ref, target_ref]
                if source_ref == focus_ref
                else [source_ref, focus_ref, target_ref]
            ),
            "framework_code": framework_code,
            "framework_title": framework_title,
            "original_control_id": original_control_id,
            "direction": relation_direction,
        }

    def standard_mapping_relations(
        self,
        *,
        canonical_ref: str,
        direction: str,
    ) -> list[dict[str, Any]]:
        """Return only the page-owned focus/control mapping projection."""

        anchor = self.get_object(canonical_ref)
        return self._standard_mappings_for_anchor(anchor, direction) if anchor else []

    def _standard_mappings_for_anchor(
        self, anchor: Mapping[str, Any], direction: str
    ) -> list[dict[str, Any]]:
        canonical_ref = str(anchor["canonical_ref"])
        anchor_type = str(anchor.get("object_type", ""))
        if anchor_type == "standard_control":
            if direction not in {"incoming", "both"}:
                return []
            # A reverse lookup is scoped to this exact control. Never project
            # all other controls that happen to share one of its focuses.
            results = []
            for mapping in standard_control_mappings(anchor):
                try:
                    row = self._connection.execute(
                        """
                        SELECT stable_ref, type, code, title, description,
                               category, status, metadata_json
                        FROM knowledge_items
                        WHERE type='capability_focus' AND code=?
                        """,
                        (mapping["focus_code"],),
                    ).fetchone()
                except Exception as exc:
                    raise RuntimeBoundaryError(
                        "standard mapping focus lookup failed"
                    ) from exc
                if row is not None:
                    focus = self._object(row, include_content=False)
                    results.append(
                        self._standard_mapping_relation(
                            source=focus, focus=focus, control=anchor,
                            mapping=mapping, direction=direction, anchor_is_target=True,
                        )
                    )
        elif anchor_type in {"capability", "capability_focus"}:
            if direction not in {"outgoing", "both"}:
                return []
            focuses = (
                self._standard_focuses_for_capability(canonical_ref)
                if anchor_type == "capability" else [anchor]
            )
            # Decode each control once per lookup and retain only matching
            # objects. Replay in focus order, then stable control order, so
            # primary paths and all additional paths remain deterministic.
            by_focus: dict[str, list[tuple[dict[str, Any], dict[str, str]]]] = {
                str(focus.get("code", "")): [] for focus in focuses
            }
            if not by_focus:
                return []
            for row in self._standard_control_rows():
                metadata = _parse_business_metadata(row["metadata_json"])
                control = None
                for mapping in standard_control_mappings({"business_metadata": metadata}):
                    bucket = by_focus.get(mapping["focus_code"])
                    if bucket is None:
                        continue
                    if control is None:
                        control = self._object(row, include_content=False)
                    bucket.append((control, mapping))
            results = [
                self._standard_mapping_relation(
                    source=anchor, focus=focus, control=control,
                    mapping=mapping, direction=direction,
                )
                for focus in focuses
                for control, mapping in by_focus[str(focus.get("code", ""))]
            ]
        else:
            return []
        if anchor_type == "capability":
            deduplicated: dict[str, dict[str, Any]] = {}
            for relation in results:
                target_ref = str(relation["target_ref"])
                existing = deduplicated.get(target_ref)
                if existing is None:
                    deduplicated[target_ref] = relation
                    continue
                via_paths = existing.setdefault("via_paths", [existing["via"]])
                via_paths.append(relation["via"])
                mapping_paths = existing.setdefault(
                    "mapping_paths", [existing["mapping_path"]]
                )
                mapping_paths.append(relation["mapping_path"])
            results = list(deduplicated.values())
        for relation in results:
            # source_ref + target_ref + the readable focus identify the normal
            # one-hop path. Keep full mapping_paths only where multiple focus
            # paths exist, avoiding the same path on every ordinary row.
            relation["_mapping_scope"] = (
                "via_focus" if anchor_type == "capability" else "direct"
            )
            relation.pop("mapping_path", None)
        return results

    def search(
        self,
        *,
        query: str,
        after_ref: str,
        limit: int,
        object_types: tuple[str, ...] = (),
        category_codes: tuple[str, ...] = (),
        source_refs: tuple[str, ...] = (),
        statuses: tuple[str, ...] = (),
        edition_roles: tuple[str, ...] = (),
    ) -> tuple[list[dict[str, Any]], int]:
        comparison_query = _comparison_text(query)
        expand_capabilities = "capability" in object_types
        expand_focuses = "capability_focus" in object_types
        # Preserve direct hits on the requested types and the exact parents
        # which can contribute children. Remaining filters still run after all
        # contributing sources are ranked and merged by stable reference.
        requested = set(object_types) if self._has_type_index else set()
        if "content_section" in requested:
            requested.update(_CONTENT_SECTION_TYPES)
        physical_types = set(requested)
        if expand_capabilities and requested:
            physical_types.add("capability_domain")
        if expand_focuses and requested:
            physical_types.add("capability")
        if "lifecycle_process" in requested:
            physical_types.add("scope_type")
        params = tuple(sorted(physical_types))
        condition = ""
        if params:
            condition = "WHERE type IN (" + ", ".join("?" for _ in params) + ")"
        try:
            base_rows = self._connection.execute(
                f"""
                SELECT
                  stable_ref, type, code, title, description,
                  category, status, metadata_json
                FROM knowledge_items
                {condition}
                """,
                params,
            ).fetchall()
        except Exception as exc:
            raise RuntimeBoundaryError("base knowledge search failed") from exc

        ranked: dict[str, tuple[tuple[int, int], dict[str, Any]]] = {}
        matching_capability_domains: list[str] = []
        matching_capabilities: list[str] = []
        matching_lifecycle_scopes: list[str] = []
        for row in base_rows:
            if str(row["type"]) == _LEGACY_ACTIVITY_TYPE:
                marker = self._legacy_activity_marker(str(row["stable_ref"]))
                if marker is not None:
                    stage_summary = self._lifecycle_activity_stage_summary(
                        str(marker.get("source_stage_ref", ""))
                    )
                    if stage_summary and stage_summary.get("projection_available"):
                        # Current search enumerates the source-field projection;
                        # the physical row remains readable by canonical_ref.
                        continue
            metadata = (
                _parse_business_metadata(row["metadata_json"])
                if str(row["type"]) == "standard_control"
                else {}
            )
            aliases = standard_control_identity_aliases(
                {"business_metadata": metadata}
            )
            capability_aliases = (
                _capability_query_identity_aliases(row["code"])
                if str(row["type"]) == "capability"
                else ()
            )
            match_rank = _search_rank(
                query,
                (
                    row["stable_ref"],
                    tuple(
                        value
                        for value in (row["code"], *aliases)
                        if value
                    ),
                    (row["title"], *capability_aliases),
                    row["description"],
                    row["category"],
                ),
            )
            if match_rank is None and comparison_query in str(
                row["metadata_json"] or ""
            ).casefold():
                match_rank = (6, 5)
            maturity_match = (
                _maturity_match(row["code"], query)
                if str(row["type"]) == "capability"
                else None
            )
            if match_rank is None and maturity_match is None:
                continue
            if not metadata and row["metadata_json"]:
                metadata = _parse_business_metadata(row["metadata_json"])
            item = self._object(row, include_content=False)
            item["business_metadata"] = metadata
            if maturity_match is not None:
                item["maturity_match"] = maturity_match
            effective_rank = match_rank or _BODY_MATCH_RANK
            previous = ranked.get(str(row["stable_ref"]))
            if previous is None or effective_rank < previous[0]:
                ranked[str(row["stable_ref"])] = (effective_rank, item)
            if (
                expand_capabilities
                and str(row["type"]) == "capability_domain"
                and _search_rank(query, (row["code"], row["title"])) is not None
            ):
                matching_capability_domains.append(str(row["stable_ref"]))
            if (
                expand_focuses
                and str(row["type"]) == "capability"
                and _search_rank(
                    query,
                    (
                        row["code"],
                        (
                            row["title"],
                            *_capability_query_identity_aliases(row["code"]),
                        ),
                    ),
                )
                is not None
            ):
                matching_capabilities.append(str(row["stable_ref"]))
            if (
                str(row["type"]) == "scope_type"
                and str(row["code"] or "") in _LIFECYCLE_SCOPE_CODE_TO_TYPE
                and _search_rank(query, (row["code"], row["title"])) is not None
            ):
                matching_lifecycle_scopes.append(str(row["stable_ref"]))

        # A formal capability-domain hit also exposes its direct L2 children.
        # The mapping is read from belongs_to rows; no domain-code prefix is used.
        if matching_capability_domains:
            placeholders = ", ".join("?" for _ref in matching_capability_domains)
            try:
                domain_children = self._connection.execute(
                    f"""
                    SELECT
                      child.stable_ref, child.type, child.code, child.title,
                      child.description, child.category, child.status,
                      child.metadata_json
                    FROM knowledge_relations AS relation
                    JOIN knowledge_items AS child
                      ON child.id=relation.source_item_id
                    JOIN knowledge_items AS parent
                      ON parent.id=relation.target_item_id
                    WHERE relation.relation_type='belongs_to'
                      AND parent.type='capability_domain'
                      AND parent.stable_ref IN ({placeholders})
                      AND child.type='capability'
                    ORDER BY child.stable_ref
                    """,
                    matching_capability_domains,
                ).fetchall()
            except Exception as exc:
                raise RuntimeBoundaryError(
                    "capability hierarchy search failed"
                ) from exc
            for row in domain_children:
                stable_ref = str(row["stable_ref"])
                if stable_ref in ranked:
                    continue
                item = self._object(row, include_content=False)
                item["business_metadata"] = _parse_business_metadata(
                    row["metadata_json"]
                )
                ranked[stable_ref] = ((3, 0), item)

        # A formal L2 capability hit also exposes its direct capability_focus
        # children. The parent identity is limited to code/title; descriptions
        # and body text are never treated as a capability synonym. This is one-hop only.
        if matching_capabilities:
            placeholders = ", ".join("?" for _ref in matching_capabilities)
            try:
                capability_focuses = self._connection.execute(
                    f"""
                    SELECT
                      child.stable_ref, child.type, child.code, child.title,
                      child.description, child.category, child.status,
                      child.metadata_json
                    FROM knowledge_relations AS relation
                    JOIN knowledge_items AS child
                      ON child.id=relation.source_item_id
                    JOIN knowledge_items AS parent
                      ON parent.id=relation.target_item_id
                    WHERE relation.relation_type='belongs_to'
                      AND parent.type='capability'
                      AND parent.stable_ref IN ({placeholders})
                      AND child.type='capability_focus'
                    ORDER BY child.stable_ref
                    """,
                    matching_capabilities,
                ).fetchall()
            except Exception as exc:
                raise RuntimeBoundaryError(
                    "capability focus hierarchy search failed"
                ) from exc
            for row in capability_focuses:
                stable_ref = str(row["stable_ref"])
                if stable_ref in ranked:
                    continue
                item = self._object(row, include_content=False)
                item["business_metadata"] = _parse_business_metadata(
                    row["metadata_json"]
                )
                ranked[stable_ref] = ((3, 0), item)

        # A controlled lifecycle scope hit exposes its formal lifecycle_process
        # children. The scope-code mapping is explicit; stage codes and titles
        # are read from the metadata-bearing rows rather than inferred.
        if matching_lifecycle_scopes:
            for scope_ref in matching_lifecycle_scopes:
                scope = self.get_object(scope_ref)
                if scope is None:
                    continue
                lifecycle_type = self._lifecycle_type_for_item(scope)
                if lifecycle_type is None:
                    continue
                for stage in self._lifecycle_stage_items(lifecycle_type):
                    stable_ref = str(stage["canonical_ref"])
                    order = self._lifecycle_order(stage)
                    stage_rank = (3, order if order is not None else 0)
                    previous = ranked.get(stable_ref)
                    if previous is None or stage_rank < previous[0]:
                        ranked[stable_ref] = (stage_rank, stage)

        # LC-AP activity search is derived directly from the stage's original
        # business field.  Physical rows are not used as current activity
        # enumeration when that field can be validated.
        activities = (
            self._lifecycle_activity_projection_data()["by_ref"].values()
            if not requested or ACTIVITY_OBJECT_TYPE in requested
            else ()
        )
        for record in activities:
            activity = record["activity"]
            match_rank = _search_rank(
                query,
                (
                    record["canonical_ref"],
                    (activity.activity_number, record["stage_code"]),
                    activity.display_name,
                    activity.text,
                    record["stage_name"],
                ),
            )
            if match_rank is None:
                continue
            ranked[record["canonical_ref"]] = (
                match_rank,
                deepcopy(record["object"]),
            )

        if self.lifecycle_projection.enabled and (
            not requested or POLICY_OBJECT_TYPE in requested
        ):
            for row_ref in self.lifecycle_projection.policy_refs:
                match_rank = _search_rank(
                    query,
                    self.lifecycle_projection.row_search_values(row_ref),
                )
                if match_rank is None:
                    continue
                item = self.lifecycle_projection.row_search_item(row_ref)
                if item is None:
                    continue
                ranked[row_ref] = (match_rank, item)

        if self.content_enabled and (
            not requested
            or "content_document" in requested
            or not self._fragment_types.isdisjoint(requested)
        ):
            try:
                document_rows = self._connection.execute(
                    """
                    SELECT
                      stable_ref, title, format, semantic_source,
                      logical_file_name, metadata_json
                    FROM content_documents
                    ORDER BY stable_ref
                    """
                ).fetchall()
                fragment_rows = self._connection.execute(
                    """
                    SELECT
                      fragment.rowid AS fragment_rowid,
                      fragment.stable_ref,
                      fragment.fragment_type,
                      fragment.title,
                      fragment.ordinal,
                      fragment.extraction_status,
                      fragment.metadata_json,
                      document.stable_ref AS document_stable_ref,
                      document.title AS document_title
                    FROM content_fragments AS fragment
                    JOIN content_documents AS document
                      ON document.id=fragment.document_id
                    ORDER BY fragment.stable_ref
                    """
                ).fetchall()
                fts_rows = self._connection.execute(
                    """
                    SELECT rowid
                    FROM content_fragments_fts
                    WHERE content_fragments_fts MATCH ?
                    """,
                    (_fts_query(query),),
                ).fetchall()
            except Exception as exc:
                raise RuntimeBoundaryError("content knowledge search failed") from exc
            fts_rowids = {int(row["rowid"]) for row in fts_rows}
            body_refs: set[str] = set()
            # SQLite's unicode FTS tokenizer does not reliably match every
            # Chinese substring.  Only non-ASCII queries use the bounded
            # literal fallback; ASCII FTS-only searches never read payload
            # columns, preserving the existing search-read boundary.
            if any(ord(character) > 127 for character in comparison_query):
                query_terms = _query_terms(query)
                if query_terms:
                    term_clauses: list[str] = []
                    term_parameters: list[str] = []
                    for term in query_terms:
                        escaped_term = f"%{_like_literal(term)}%"
                        term_clauses.append(
                            "(lower(COALESCE(title, '')) LIKE lower(?) ESCAPE '\\' "
                            "OR lower(COALESCE(body, '')) LIKE lower(?) ESCAPE '\\' "
                            "OR lower(COALESCE(notes, '')) LIKE lower(?) ESCAPE '\\')"
                        )
                        term_parameters.extend(
                            (escaped_term, escaped_term, escaped_term)
                        )
                    try:
                        body_rows = self._connection.execute(
                            f"""
                            SELECT stable_ref
                            FROM content_fragments
                            WHERE {' AND '.join(term_clauses)}
                            """,
                            tuple(term_parameters),
                        ).fetchall()
                    except Exception as exc:
                        raise RuntimeBoundaryError(
                            "content body fallback search failed"
                        ) from exc
                    body_refs = {str(row["stable_ref"]) for row in body_rows}
                else:
                    query_terms = ()
            else:
                query_terms = ()
            payload_by_ref: dict[str, dict[str, str]] = {
                entry.fragment_ref: {
                    "body": "\n".join(
                        value
                        for value in (
                            entry.base_body,
                            entry.body_text if entry.default_search_allowed else "",
                        )
                        if value
                    ),
                    "notes": entry.notes,
                }
                for entry in self.content_supplemental.entries_by_ref.values()
            }
            for entry in self.content_supplemental.entries_by_ref.values():
                if not entry.default_search_allowed or not query_terms:
                    continue
                if _all_query_terms_match(
                    (entry.title, entry.base_body, entry.notes, entry.body_text),
                    query_terms,
                ):
                    body_refs.add(entry.fragment_ref)
            if body_refs:
                placeholders = ", ".join("?" for _ref in body_refs)
                try:
                    payload_rows = self._connection.execute(
                        f"""
                        SELECT stable_ref, body, notes
                        FROM content_fragments
                        WHERE stable_ref IN ({placeholders})
                        """,
                        tuple(body_refs),
                    ).fetchall()
                except Exception as exc:
                    raise RuntimeBoundaryError(
                        "content body excerpt query failed"
                    ) from exc
                payload_by_ref.update(
                    {
                        str(row["stable_ref"]): {
                            "body": str(row["body"] or ""),
                            "notes": str(row["notes"] or ""),
                        }
                        for row in payload_rows
                    }
                )
            for row in document_rows:
                match_rank = _search_rank(
                    query,
                    (
                        row["stable_ref"],
                        (),
                        row["title"],
                        row["logical_file_name"],
                        row["format"],
                    ),
                )
                if match_rank is None:
                    title_variant = _content_document_title_variant(row["title"])
                    if title_variant and _search_rank(
                        query,
                        (title_variant,),
                        identity_fields=1,
                    ) is not None:
                        # Literal exact/prefix/contains title matches retain
                        # their existing ranks above this title-only variant.
                        match_rank = (3, 2)
                if match_rank is None:
                    continue
                item = self._content_document(row, include_content=False)
                item["business_metadata"] = _parse_business_metadata(
                    row["metadata_json"]
                )
                ranked[str(row["stable_ref"])] = (match_rank, item)
            for row in fragment_rows:
                stable_ref = str(row["stable_ref"])
                payload = payload_by_ref.get(stable_ref, {})
                supplemental_entry = self.content_supplemental.entry(stable_ref)
                match_rank = _search_rank(
                    query,
                    (
                        stable_ref,
                        (),
                        row["title"],
                        payload.get("body", ""),
                        payload.get("notes", ""),
                    ),
                )
                if (
                    match_rank is None
                    and supplemental_entry is not None
                    and supplemental_entry.default_search_allowed
                ):
                    supplemental_match = (
                        _all_query_terms_match(
                            (
                                supplemental_entry.title,
                                supplemental_entry.base_body,
                                supplemental_entry.notes,
                                supplemental_entry.body_text,
                            ),
                            query_terms,
                        )
                        if query_terms
                        else _comparison_contains(
                            comparison_query,
                            supplemental_entry.body_text,
                        )
                    )
                    if supplemental_match:
                        match_rank = _BODY_MATCH_RANK
                if (
                    match_rank is None
                    and int(row["fragment_rowid"]) in fts_rowids
                    and (not query_terms or stable_ref in body_refs)
                ):
                    match_rank = _BODY_MATCH_RANK
                if match_rank is None and stable_ref in body_refs:
                    match_rank = _BODY_MATCH_RANK
                if match_rank is None and stable_ref not in body_refs:
                    continue
                item = self._content_fragment_projection(
                    row,
                    include_content=False,
                )
                if not item.get("_content_supplemental"):
                    item["business_metadata"] = _parse_business_metadata(
                        row["metadata_json"]
                    )
                if query_terms:
                    if supplemental_entry is not None:
                        excerpt_fields: tuple[tuple[str, Any], ...] = (
                            ("title", supplemental_entry.title),
                            ("body", supplemental_entry.base_body),
                            ("notes", supplemental_entry.notes),
                        ) + (
                            (("supplemental_body", supplemental_entry.body_text),)
                            if supplemental_entry.default_search_allowed
                            else ()
                        )
                    else:
                        excerpt_fields = (
                            ("title", row["title"]),
                            ("body", payload.get("body", "")),
                            ("notes", payload.get("notes", "")),
                        )
                    excerpt = _excerpt_for_terms(excerpt_fields, query_terms)
                else:
                    # Keep the previous ASCII FTS-only excerpt behavior. The
                    # payload is populated only for already-allowed
                    # supplemental entries, so this does not add a fragment
                    # body read to an ASCII search.
                    excerpt = ""
                    for field in ("body", "notes"):
                        excerpt = _excerpt_for_query(
                            payload.get(field, ""), comparison_query
                        )
                        if excerpt:
                            break
                if excerpt:
                    item["match_excerpt"] = excerpt
                ranked[str(row["stable_ref"])] = (match_rank, item)

        filtered = [
            (rank, item)
            for rank, item in ranked.values()
            if _matches_object_filters(
                item,
                object_types=object_types,
                category_codes=category_codes,
                source_refs=source_refs,
                statuses=statuses,
                edition_roles=edition_roles,
            )
        ]
        filtered.sort(
            key=lambda pair: (
                pair[0][0],
                pair[0][1],
                str(pair[1]["canonical_ref"]),
            )
        )
        total_count = len(filtered)
        page = []
        for rank, item in filtered:
            sort_key = f"{rank[0]}:{rank[1]:02d}:{item['canonical_ref']}"
            if sort_key <= after_ref:
                continue
            item["_search_sort_key"] = sort_key
            page.append(item)
            if len(page) >= limit:
                break
        self._decorate_hierarchy(page)
        for item in page:
            supplemental = bool(item.pop("_content_supplemental", False))
            if item.get("object_type") == "lifecycle_process":
                metadata = item.get("business_metadata")
                projection = (
                    metadata.get("lifecycle_projection")
                    if isinstance(metadata, Mapping)
                    else None
                )
                item.pop("business_metadata", None)
                if projection is not None:
                    item["business_metadata"] = {
                        "lifecycle_projection": projection
                    }
            elif item.get("object_type") != POLICY_OBJECT_TYPE:
                if supplemental:
                    metadata = item.get("business_metadata")
                    if isinstance(metadata, Mapping):
                        item["business_metadata"] = {
                            "content_supplemental_projection": dict(
                                metadata.get(
                                    "content_supplemental_projection", {}
                                )
                            )
                        }
                elif not (
                    item.get("object_type") == ACTIVITY_OBJECT_TYPE
                    and is_derived_activity_ref(str(item.get("canonical_ref", "")))
                ):
                    item.pop("business_metadata", None)
        return page, total_count

    def get_object(self, canonical_ref: str) -> dict[str, Any] | None:
        projected_policy = self.lifecycle_projection.row_object(canonical_ref)
        if projected_policy is not None:
            return projected_policy
        projected_activity = self._lifecycle_activity_record(canonical_ref)
        if projected_activity is not None:
            return deepcopy(projected_activity["object"])
        try:
            row = self._connection.execute(
                """
                SELECT stable_ref, type, code, title, description, category, status, metadata_json
                FROM knowledge_items
                WHERE stable_ref = ?
                """,
                (canonical_ref,),
            ).fetchone()
        except Exception as exc:
            raise RuntimeBoundaryError("base knowledge object query failed") from exc
        if row is not None:
            item = self._object(row, include_content=True)
            self._attach_lifecycle_projection_summary(item)
            self._attach_lifecycle_activity_summary(item)
            self._decorate_legacy_activity_item(item)
            self._decorate_hierarchy([item])
            return item
        if not self.content_enabled:
            return None
        try:
            document = self._connection.execute(
                """
                SELECT
                  stable_ref, title, format, semantic_source, parser,
                  ocr_policy, logical_file_name, source_asset_hash, metadata_json
                FROM content_documents
                WHERE stable_ref=?
                """,
                (canonical_ref,),
            ).fetchone()
            if document is not None:
                item = self._content_document(document, include_content=True)
                asset_links = self._content_asset_links(
                    document_ref=str(document["stable_ref"]),
                    document_source_asset_hash=str(
                        document["source_asset_hash"] or ""
                    ),
                )
                if asset_links:
                    item["content_asset_links"] = asset_links
                supplemental = self.content_supplemental.document_metadata(
                    str(document["stable_ref"])
                )
                if supplemental is not None:
                    item["business_metadata"].update(supplemental)
                return item
            fragment = self._connection.execute(
                """
                SELECT
                  fragment.stable_ref,
                  fragment.fragment_type,
                  fragment.title,
                  fragment.body,
                  fragment.notes,
                  fragment.ordinal,
                  fragment.source_locator,
                  fragment.extraction_status,
                  fragment.content_hash,
                  fragment.metadata_json,
                  document.stable_ref AS document_stable_ref,
                  document.title AS document_title,
                  document.source_asset_hash AS document_source_asset_hash
                FROM content_fragments AS fragment
                JOIN content_documents AS document
                  ON document.id=fragment.document_id
                WHERE fragment.stable_ref=?
                """,
                (canonical_ref,),
            ).fetchone()
        except Exception as exc:
            raise RuntimeBoundaryError("content knowledge object query failed") from exc
        if fragment is None:
            return None
        item = self._content_fragment_projection(fragment, include_content=True)
        if not item.get("_content_supplemental"):
            asset_links = self._content_asset_links(
                document_ref=str(fragment["document_stable_ref"]),
                document_source_asset_hash=str(
                    fragment["document_source_asset_hash"] or ""
                ),
                fragment_ref=str(fragment["stable_ref"]),
            )
            if asset_links:
                item["content_asset_links"] = asset_links
        item.pop("_content_supplemental", None)
        return item

    def find_by_identifier(
        self,
        *,
        code: str | None = None,
        name: str | None = None,
    ) -> list[dict[str, Any]]:
        """Locate an exact identity, then prefix/contains/connector candidates."""

        if (code is None) == (name is None):
            raise InvalidInputError("exactly one object identifier is required")
        value = code if code is not None else name
        assert value is not None
        comparison_value = _comparison_text(value)
        try:
            rows = self._connection.execute(
                """
                SELECT stable_ref, type AS object_type, code,
                       title AS display_name, metadata_json
                FROM knowledge_items
                """
            ).fetchall()
            if self.content_enabled and name is not None:
                rows = list(rows) + list(
                    self._connection.execute(
                        """
                        SELECT stable_ref, 'content_document' AS object_type,
                               NULL AS code, title AS display_name,
                               metadata_json
                        FROM content_documents
                        UNION ALL
                        SELECT stable_ref, fragment_type AS object_type,
                               NULL AS code, title AS display_name,
                               metadata_json
                        FROM content_fragments
                        """
                    ).fetchall()
                )
        except Exception as exc:
            raise RuntimeBoundaryError("knowledge identifier query failed") from exc
        if name is not None:
            current_rows: list[Any] = []
            for row in rows:
                if str(row["object_type"]) == _LEGACY_ACTIVITY_TYPE and self._legacy_activity_marker(
                    str(row["stable_ref"])
                ) is not None:
                    continue
                current_rows.append(row)
            rows = current_rows
            rows.extend(
                {
                    "stable_ref": record["canonical_ref"],
                    "object_type": ACTIVITY_OBJECT_TYPE,
                    "code": None,
                    "display_name": record["object"]["display_name"],
                    "metadata_json": "{}",
                }
                for record in self._lifecycle_activity_projection_data()["by_ref"].values()
            )
        if self.lifecycle_projection.enabled:
            rows = list(rows) + self.lifecycle_projection.identifier_candidates(
                code=code,
                name=name,
            )

        def project_candidates(candidate_rows: list[Any]) -> list[dict[str, Any]]:
            return [
                {
                    "canonical_ref": str(row["stable_ref"]),
                    "object_type": str(row["object_type"]),
                    "display_name": str(row["display_name"]),
                    **(
                        {"code": str(row["code"])}
                        if row["code"] is not None
                        and str(row["code"]).strip()
                        else {}
                    ),
                }
                for row in candidate_rows
            ]

        if name is not None:
            ranked_candidates: list[tuple[tuple[int, int], Any]] = []
            for row in rows:
                match_rank = _search_rank(
                    comparison_value,
                    (str(row["display_name"] or ""),),
                    identity_fields=1,
                )
                if match_rank is not None:
                    ranked_candidates.append((match_rank, row))
            if ranked_candidates:
                best_rank = min(rank for rank, _row in ranked_candidates)
                selected_rows = [
                    row for rank, row in ranked_candidates if rank == best_rank
                ]
                selected_rows.sort(key=lambda row: str(row["stable_ref"]))
                return project_candidates(selected_rows)
            return []

        def identity_values(row: Any) -> tuple[str, ...]:
            metadata = _parse_business_metadata(row["metadata_json"])
            return tuple(
                value
                for value in (
                    row["code"],
                    *standard_control_identity_aliases(
                        {"business_metadata": metadata}
                    ),
                )
                if value is not None and str(value).strip()
            )

        # Resolve code and aliases once per row. Pick the best match mode
        # globally, then sort by alias position and stable ref as before.
        best_mode = 3
        candidates: list[tuple[int, Any]] = []
        for row in rows:
            matches = []
            for position, candidate in enumerate(identity_values(row)):
                normalized = _comparison_text(candidate)
                if normalized == comparison_value:
                    matches.append((0, position))
                elif normalized.startswith(comparison_value):
                    matches.append((1, position))
                elif comparison_value in normalized:
                    matches.append((2, position))
            if not matches:
                continue
            mode, position = min(matches)
            if mode < best_mode:
                best_mode = mode
                candidates.clear()
            if mode == best_mode:
                candidates.append((position, row))
        candidates.sort(key=lambda pair: (pair[0], str(pair[1]["stable_ref"])))
        return project_candidates([row for _position, row in candidates])

    def get_base_object_by_exact_identity(
        self,
        *,
        object_type: str,
        object_id: str,
        code: str,
    ) -> dict[str, Any] | None:
        """Resolve one formal base object only when all identity fields agree."""

        try:
            row = self._connection.execute(
                """
                SELECT
                    id, stable_ref, type, code, title, description,
                    category, status, metadata_json
                FROM knowledge_items
                WHERE type = ? AND id = ? AND code = ?
                """,
                (object_type, object_id, code),
            ).fetchone()
        except Exception as exc:
            raise RuntimeBoundaryError(
                "base knowledge exact identity query failed"
            ) from exc
        if row is None:
            return None
        result = self._object(row, include_content=True)
        result["id"] = str(row["id"])
        return result

    def get_base_object_by_canonical_ref(
        self,
        canonical_ref: str,
    ) -> dict[str, Any] | None:
        """Return a formal base object's UI identity for a canonical ref."""

        try:
            row = self._connection.execute(
                """
                SELECT
                    id, stable_ref, type, code, title, description,
                    category, status, metadata_json
                FROM knowledge_items
                WHERE stable_ref = ?
                """,
                (canonical_ref,),
            ).fetchone()
        except Exception as exc:
            raise RuntimeBoundaryError(
                "base knowledge canonical identity query failed"
            ) from exc
        if row is None:
            return None
        result = self._object(row, include_content=True)
        result["id"] = str(row["id"])
        return result

    def list_base_objects(
        self,
        *,
        object_types: tuple[str, ...],
        active_only: bool = True,
    ) -> list[dict[str, Any]]:
        """Return formal base objects for a controlled projection type set."""

        if not object_types:
            return []
        placeholders = ", ".join("?" for _value in object_types)
        status_sql = "AND status = 'active'" if active_only else ""
        try:
            rows = self._connection.execute(
                f"""
                SELECT
                    id, stable_ref, type, code, title, description,
                    category, status, metadata_json
                FROM knowledge_items
                WHERE type IN ({placeholders})
                  {status_sql}
                ORDER BY type, stable_ref
                """,
                object_types,
            ).fetchall()
        except Exception as exc:
            raise RuntimeBoundaryError(
                "base knowledge object collection query failed"
            ) from exc
        result: list[dict[str, Any]] = []
        for row in rows:
            item = self._object(row, include_content=True)
            item["id"] = str(row["id"])
            result.append(item)
        return result

    def list_base_relations(
        self,
        *,
        relation_types: tuple[str, ...],
    ) -> list[dict[str, Any]]:
        """Return formal relations for a controlled projection relation set."""

        if not relation_types or ACTIVITY_RELATION_TYPE in relation_types:
            return []
        placeholders = ", ".join("?" for _value in relation_types)
        try:
            rows = self._connection.execute(
                f"""
                SELECT
                    relation.stable_ref,
                    relation.relation_type,
                    relation.relation_label,
                    relation.confidence,
                    relation.metadata_json,
                    source.stable_ref AS source_stable_ref,
                    target.stable_ref AS target_stable_ref
                FROM knowledge_relations AS relation
                JOIN knowledge_items AS source
                  ON source.id = relation.source_item_id
                JOIN knowledge_items AS target
                  ON target.id = relation.target_item_id
                WHERE relation.relation_type IN ({placeholders})
                ORDER BY relation.stable_ref
                """,
                relation_types,
            ).fetchall()
        except Exception as exc:
            raise RuntimeBoundaryError(
                "base knowledge relation collection query failed"
            ) from exc
        return [self._base_relation(row) for row in rows]

    def controlled_lcdt_measure_sources(self) -> list[dict[str, Any]]:
        """Return distinct LC-DT source cells used by the existing single-pair rule."""

        try:
            rows = self._connection.execute(
                """
                SELECT DISTINCT
                    reference.source_row,
                    reference.source_column,
                    reference.raw_value
                FROM source_references AS reference
                WHERE reference.target_type = 'item'
                  AND reference.source_sheet =
                      'LC-DT 安全技术服务、模块、策略映射表'
                  AND reference.source_column IN (
                      '安全技术服务', '安全技术模块'
                  )
                  AND reference.source_row IS NOT NULL
                  AND trim(COALESCE(reference.raw_value, '')) <> ''
                ORDER BY reference.source_row, reference.source_column,
                         reference.raw_value
                """
            ).fetchall()
        except Exception as exc:
            raise RuntimeBoundaryError(
                "LC-DT controlled measure source query failed"
            ) from exc
        return [
            {
                "source_row": int(row["source_row"]),
                "source_column": str(row["source_column"]),
                "raw_value": str(row["raw_value"]),
            }
            for row in rows
        ]

    def get_relation(self, relation_ref: str) -> dict[str, Any] | None:
        try:
            base = self._connection.execute(
                """
                SELECT
                  relation.stable_ref,
                  relation.relation_type,
                  relation.relation_label,
                  relation.confidence,
                  relation.metadata_json,
                  source.stable_ref AS source_stable_ref,
                  source.type AS source_type,
                  source.code AS source_code,
                  source.title AS source_name,
                  source.description AS source_definition,
                  target.stable_ref AS target_stable_ref,
                  target.type AS target_type,
                  target.code AS target_code,
                  target.title AS target_name,
                  target.description AS target_definition
                FROM knowledge_relations AS relation
                JOIN knowledge_items AS source
                  ON source.id=relation.source_item_id
                JOIN knowledge_items AS target
                  ON target.id=relation.target_item_id
                WHERE relation.stable_ref=?
                """,
                (relation_ref,),
            ).fetchone()
        except Exception as exc:
            raise RuntimeBoundaryError("base knowledge relation query failed") from exc
        if base is not None:
            return self._decorate_legacy_activity_relation(self._base_relation(base))
        activity_candidates = activity_relation_candidates(relation_ref)
        if activity_candidates is not None:
            stage_ref, activity_canonical_ref = activity_candidates
            for relation in self._lifecycle_activity_relations(
                stage_ref, "outgoing"
            ):
                if (
                    relation["relation_ref"] == relation_ref
                    and relation["target_ref"] == activity_canonical_ref
                ):
                    return relation
        # The page-owned metadata mapping has a deterministic, readable
        # relation reference and is still re-readable through this method.
        for candidate_ref in self._derived_mapping_relation_candidates(relation_ref):
            # Each anchor has exactly one applicable direction. "both" covers
            # that direction once even for an expired or mismatched reference.
            for relation in self.standard_mapping_relations(
                canonical_ref=candidate_ref,
                direction="both",
            ):
                if relation["relation_ref"] == relation_ref:
                    return relation
        lifecycle_candidates = self._derived_lifecycle_relation_candidates(relation_ref)
        if lifecycle_candidates is not None:
            scope_ref, stage_ref = lifecycle_candidates
            for relation in self._lifecycle_projection_relations(
                self.get_object(scope_ref), "outgoing"
            ):
                if (
                    relation["relation_ref"] == relation_ref
                    and relation["target_ref"] == stage_ref
                ):
                    return relation
        policy_candidates = self._derived_lifecycle_policy_relation_candidates(
            relation_ref
        )
        if policy_candidates is not None:
            stage_ref, policy_ref = policy_candidates
            stage = self.get_object(stage_ref)
            if stage is not None:
                for relation in self.lifecycle_projection.relations_for_stage(stage):
                    if (
                        relation["relation_ref"] == relation_ref
                        and relation["target_ref"] == policy_ref
                    ):
                        return relation
        if not self.content_enabled:
            return None
        try:
            content = self._connection.execute(
                """
                WITH endpoint_identities AS (
                  SELECT stable_ref, 'content_document' AS object_type,
                         NULL AS code, title AS display_name,
                         title AS definition
                  FROM content_documents
                  UNION ALL
                  SELECT stable_ref, fragment_type AS object_type,
                         NULL AS code, title AS display_name,
                         body AS definition
                  FROM content_fragments
                )
                SELECT
                  relation.stable_ref,
                  relation.relation_type,
                  relation.relation_label,
                  relation.source_ref AS source_stable_ref,
                  source_identity.object_type AS source_type,
                  source_identity.code AS source_code,
                  source_identity.display_name AS source_name,
                  source_identity.definition AS source_definition,
                  relation.target_ref AS target_stable_ref,
                  target_identity.object_type AS target_type,
                  target_identity.code AS target_code,
                  target_identity.display_name AS target_name,
                  target_identity.definition AS target_definition,
                  relation.ordinal, relation.metadata_json
                FROM content_relations AS relation
                LEFT JOIN endpoint_identities AS source_identity
                  ON source_identity.stable_ref=relation.source_ref
                LEFT JOIN endpoint_identities AS target_identity
                  ON target_identity.stable_ref=relation.target_ref
                WHERE relation.stable_ref=?
                """,
                (relation_ref,),
            ).fetchone()
        except Exception as exc:
            raise RuntimeBoundaryError("content knowledge relation query failed") from exc
        if content is not None:
            return self._content_relation(content)
        # Physical and content relation refs above have precedence. Only a
        # generated binding ref can match the final, hash-based projection.
        if not self.bindings_enabled or not relation_ref.startswith("base:content_binding:"):
            return None
        try:
            bindings = self._connection.execute(
                """
                WITH endpoint_identities AS (
                  SELECT stable_ref, 'content_document' AS object_type,
                         NULL AS code, title AS display_name,
                         title AS definition
                  FROM content_documents
                  UNION ALL
                  SELECT stable_ref, fragment_type AS object_type,
                         NULL AS code, title AS display_name,
                         body AS definition
                  FROM content_fragments
                )
                SELECT
                  binding.content_ref,
                  source_identity.object_type AS source_type,
                  source_identity.code AS source_code,
                  source_identity.display_name AS source_name,
                  source_identity.definition AS source_definition,
                  binding.knowledge_ref,
                  target.type AS target_type,
                  target.code AS target_code,
                  target.title AS target_name,
                  target.description AS target_definition,
                  binding.binding_type, binding.confidence,
                  binding.metadata_json
                FROM content_bindings AS binding
                LEFT JOIN endpoint_identities AS source_identity
                  ON source_identity.stable_ref=binding.content_ref
                LEFT JOIN knowledge_items AS target
                  ON target.stable_ref=binding.knowledge_ref
                WHERE binding.status='active'
                  AND binding.confidence IN ('exact', 'manual')
                ORDER BY binding.content_ref, binding.knowledge_ref, binding.binding_type
                """
            ).fetchall()
        except Exception as exc:
            raise RuntimeBoundaryError("content binding query failed") from exc
        return next(
            (
                projected
                for row in bindings
                if (projected := self._binding_relation(row))["relation_ref"]
                == relation_ref
            ),
            None,
        )

    def _physical_relation_rows(
        self,
        refs: tuple[str, ...],
        direction: str,
        *,
        relation_types: tuple[str, ...] = (),
    ) -> list[Any]:
        """Read physical edges only. A missing ID does not rule out other sources."""
        if not refs:
            return []
        keys = refs
        source, target = "source.stable_ref", "target.stable_ref"
        try:
            if not self.missing_relation_indexes:
                placeholders = ", ".join("?" for _ in refs)
                keys = tuple(
                    row[0] for row in self._connection.execute(
                        f"SELECT id FROM knowledge_items WHERE stable_ref IN ({placeholders})",
                        refs,
                    ).fetchall()
                )
                if not keys:
                    return []
                source, target = "r.source_item_id", "r.target_item_id"
            # Size both IN clauses from the resolved IDs, not the input refs.
            match = "= ?" if len(keys) == 1 else "IN (" + ", ".join("?" for _ in keys) + ")"
            predicate = {
                "outgoing": f"{source} {match}",
                "incoming": f"{target} {match}",
                "both": f"({source} {match} OR {target} {match})",
            }[direction]
            params = keys + keys if direction == "both" else keys
            if relation_types:
                placeholders = ", ".join("?" for _ in relation_types)
                predicate += f" AND r.relation_type IN ({placeholders})"
                params += relation_types
            return self._connection.execute(
                f"""
                SELECT
                    r.stable_ref,
                    r.relation_type,
                    r.relation_label,
                    r.confidence,
                    r.metadata_json,
                    source.stable_ref AS source_stable_ref,
                    source.type AS source_type,
                    source.code AS source_code,
                    source.title AS source_name,
                    source.description AS source_definition,
                    target.stable_ref AS target_stable_ref,
                    target.type AS target_type,
                    target.code AS target_code,
                    target.title AS target_name,
                    target.description AS target_definition
                FROM knowledge_relations AS r
                JOIN knowledge_items AS source ON source.id = r.source_item_id
                JOIN knowledge_items AS target ON target.id = r.target_item_id
                WHERE {predicate}
                ORDER BY r.stable_ref
                """,
                params,
            ).fetchall()
        except Exception as exc:
            raise RuntimeBoundaryError("base knowledge relation query failed") from exc

    def _capability_focus_expansion_relations(
        self,
        focus_refs: tuple[str, ...],
    ) -> list[dict[str, Any]]:
        """Return one bounded business-edge hop from capability focuses.

        This deliberately excludes standard mappings and arbitrary graph walks.
        The returned rows retain their original relation endpoints; the
        projection layer adds the focus context that made the row visible.
        """

        rows = self._physical_relation_rows(
            focus_refs,
            "both",
            relation_types=tuple(sorted(_CAPABILITY_FOCUS_EXPANSION_RELATION_TYPES)),
        )
        focus_ref_set = set(focus_refs)
        result: list[dict[str, Any]] = []
        for row in rows:
            relation = self._base_relation(row)
            source_ref = str(relation["source_ref"])
            target_ref = str(relation["target_ref"])
            if source_ref in focus_ref_set:
                focus_endpoint = "source"
                related_endpoint = "target"
            elif target_ref in focus_ref_set:
                focus_endpoint = "target"
                related_endpoint = "source"
            else:
                continue
            focus_summary: dict[str, Any] = {
                "canonical_ref": str(relation[f"{focus_endpoint}_ref"]),
                "object_type": str(relation.get(f"{focus_endpoint}_type", "")),
                "name": str(relation.get(f"{focus_endpoint}_name", "")),
                "definition": _short_definition(
                    relation.get(f"{focus_endpoint}_definition", "")
                ),
            }
            focus_code = str(relation.get(f"{focus_endpoint}_code", "")).strip()
            if focus_code:
                focus_summary["code"] = focus_code
            relation["_relation_scope"] = "via_focus"
            relation["_projection_other_endpoint"] = related_endpoint
            relation["_via_focus_direction"] = (
                "source_to_target"
                if focus_endpoint == "source"
                else "target_to_source"
            )
            relation["_expansion_via_focus"] = focus_summary
            result.append(relation)
        return result

    def related(
        self,
        *,
        canonical_ref: str,
        direction: str,
        after_ref: str,
        limit: int,
        relation_types: tuple[str, ...] = (),
        include_bindings: bool = False,
        object_types: tuple[str, ...] = (),
        full_match_set: bool = False,
        _resolved: _ResolvedReference | None = None,
    ) -> list[dict[str, Any]]:
        if _resolved is not None and _resolved.canonical_ref != canonical_ref:
            raise InvalidInputError("resolved relation anchor does not match")
        direct_relation = (
            _resolved.relation
            if _resolved is not None and _resolved.relation is not None
            else self.get_relation(canonical_ref)
        )
        if direct_relation is not None:
            candidates = [direct_relation]
            reference_for_other_end = None
        else:
            candidates = []
            reference_for_other_end = canonical_ref
        direction_params = (
            (canonical_ref, canonical_ref)
            if direction == "both"
            else (canonical_ref,)
        )
        base_rows = self._physical_relation_rows((canonical_ref,), direction)
        result = [
            self._decorate_legacy_activity_relation(self._base_relation(row))
            for row in base_rows
        ]
        if not relation_types or ACTIVITY_RELATION_TYPE in relation_types:
            current_result: list[dict[str, Any]] = []
            for relation in result:
                if relation.get("relation_type") != _LEGACY_ACTIVITY_RELATION_TYPE:
                    current_result.append(relation)
                    continue
                stage_ref = str(relation.get("source_ref", ""))
                if stage_ref != canonical_ref:
                    current_result.append(relation)
                    continue
                stage_summary = self._lifecycle_activity_stage_summary(stage_ref)
                if not stage_summary or not stage_summary.get("projection_available"):
                    current_result.append(relation)
            result = current_result
        if self.content_enabled:
            content_direction_sql = {
                "outgoing": "relation.source_ref = ?",
                "incoming": "relation.target_ref = ?",
                "both": "(relation.source_ref = ? OR relation.target_ref = ?)",
            }[direction]
            try:
                content_rows = self._connection.execute(
                    f"""
                    SELECT
                      relation.stable_ref,
                      relation.relation_type,
                      relation.relation_label,
                      relation.source_ref AS source_stable_ref,
                      source_identity.object_type AS source_type,
                      source_identity.code AS source_code,
                      source_identity.display_name AS source_name,
                      source_identity.definition AS source_definition,
                      relation.target_ref AS target_stable_ref,
                      target_identity.object_type AS target_type,
                      target_identity.code AS target_code,
                      target_identity.display_name AS target_name,
                      target_identity.definition AS target_definition,
                      relation.ordinal, relation.metadata_json
                    FROM content_relations AS relation
                    LEFT JOIN (
                      SELECT stable_ref, 'content_document' AS object_type,
                             NULL AS code, title AS display_name,
                             title AS definition
                      FROM content_documents
                      UNION ALL
                      SELECT stable_ref, fragment_type AS object_type,
                             NULL AS code, title AS display_name,
                             body AS definition
                      FROM content_fragments
                    ) AS source_identity
                      ON source_identity.stable_ref=relation.source_ref
                    LEFT JOIN (
                      SELECT stable_ref, 'content_document' AS object_type,
                             NULL AS code, title AS display_name,
                             title AS definition
                      FROM content_documents
                      UNION ALL
                      SELECT stable_ref, fragment_type AS object_type,
                             NULL AS code, title AS display_name,
                             body AS definition
                      FROM content_fragments
                    ) AS target_identity
                      ON target_identity.stable_ref=relation.target_ref
                    WHERE {content_direction_sql}
                    ORDER BY relation.stable_ref
                    """,
                    direction_params,
                ).fetchall()
            except Exception as exc:
                raise RuntimeBoundaryError(
                    "content knowledge relation query failed"
                ) from exc
            result.extend(self._content_relation(row) for row in content_rows)
        if self.bindings_enabled and include_bindings and direct_relation is None:
            binding_direction_sql = {
                "outgoing": "binding.content_ref = ?",
                "incoming": "binding.knowledge_ref = ?",
                "both": "(binding.content_ref = ? OR binding.knowledge_ref = ?)",
            }[direction]
            try:
                binding_rows = self._connection.execute(
                    f"""
                    WITH endpoint_identities AS (
                      SELECT stable_ref, 'content_document' AS object_type,
                             NULL AS code, title AS display_name,
                             title AS definition
                      FROM content_documents
                      UNION ALL
                      SELECT stable_ref, fragment_type AS object_type,
                             NULL AS code, title AS display_name,
                             body AS definition
                      FROM content_fragments
                    )
                    SELECT
                      binding.content_ref,
                      source_identity.object_type AS source_type,
                      source_identity.code AS source_code,
                      source_identity.display_name AS source_name,
                      source_identity.definition AS source_definition,
                      binding.knowledge_ref,
                      target.type AS target_type,
                      target.code AS target_code,
                      target.title AS target_name,
                      target.description AS target_definition,
                      binding.binding_type, binding.confidence,
                      binding.metadata_json
                    FROM content_bindings AS binding
                    LEFT JOIN endpoint_identities AS source_identity
                      ON source_identity.stable_ref=binding.content_ref
                    LEFT JOIN knowledge_items AS target
                      ON target.stable_ref=binding.knowledge_ref
                    WHERE {binding_direction_sql}
                      AND binding.status='active'
                      AND binding.confidence IN ('exact', 'manual')
                    ORDER BY binding.content_ref, binding.knowledge_ref, binding.binding_type
                    """,
                    direction_params,
                ).fetchall()
            except Exception as exc:
                raise RuntimeBoundaryError("active content binding query failed") from exc
            result.extend(self._binding_relation(row) for row in binding_rows)
        if direct_relation is None:
            if not relation_types or ACTIVITY_RELATION_TYPE in relation_types:
                result.extend(
                    self._lifecycle_activity_relations(
                        canonical_ref=canonical_ref,
                        direction=direction,
                    )
                )
            anchor = _resolved.item if _resolved is not None else self.get_object(canonical_ref)
            if anchor is not None:
                result.extend(self._lifecycle_projection_relations(anchor, direction))
                result.extend(self._lifecycle_policy_relations(anchor, direction))
                # Totals use the full filtered set. Derived mappings have
                # type maps_to_standard and no alternative relation label.
                if not relation_types or "maps_to_standard" in relation_types:
                    result.extend(self._standard_mappings_for_anchor(anchor, direction))
                if direction in {"incoming", "both"} and anchor.get("object_type") == "capability":
                    focus_refs = tuple(
                        dict.fromkeys(
                            str(relation["source_ref"])
                            for relation in result
                            if relation.get("relation_type") == "belongs_to"
                            and relation.get("target_ref") == canonical_ref
                            and relation.get("source_type") == "capability_focus"
                        )
                    )
                    result.extend(
                        self._capability_focus_expansion_relations(focus_refs)
                    )
        candidates.extend(result)

        def other_type_matches(relation: Mapping[str, Any]) -> bool:
            if not object_types:
                return True
            expanded_endpoint = relation.get("_projection_other_endpoint")
            if expanded_endpoint in {"source", "target"}:
                resolved = relation.get(f"{expanded_endpoint}_type")
                return resolved is not None and _object_type_matches(
                    str(resolved), object_types
                )
            endpoints = (str(relation["source_ref"]), str(relation["target_ref"]))
            if reference_for_other_end in endpoints:
                positions = [
                    index
                    for index, ref in enumerate(endpoints)
                    if ref != reference_for_other_end
                ]
            else:
                positions = [0, 1]
            return any(
                (
                    resolved := relation.get(
                        "source_type" if position == 0 else "target_type"
                    )
                    or _derived_mapping_endpoint_type(relation, position)
                ) is not None
                and _object_type_matches(str(resolved), object_types)
                for position in positions
            )

        selected: list[dict[str, Any]] = []
        for relation in candidates:
            if relation_types and not (
                relation["relation_type"] in relation_types
                or relation.get("relation_label") in relation_types
            ):
                continue
            if not include_bindings and relation.get("relation_owner") == "content_binding":
                continue
            if not other_type_matches(relation):
                continue
            if relation.get("_relation_scope") == "via_focus":
                relation["direction"] = str(
                    relation.get("_via_focus_direction", "source_to_target")
                )
            elif direct_relation is not None or canonical_ref == relation.get("source_ref"):
                relation["direction"] = "source_to_target"
            elif canonical_ref == relation.get("target_ref"):
                relation["direction"] = "target_to_source"
            else:
                relation["direction"] = direction
            if relation.get("_relation_scope") is None:
                relation["_relation_scope"] = (
                    str(relation.get("_mapping_scope", "direct"))
                    if relation.get("relation_type") == "maps_to_standard"
                    else "direct"
                )
            if relation.get("relation_owner") != MAPPING_OWNER:
                relation["relation"] = {
                    "type": relation["relation_type"],
                    "direction": relation["direction"],
                }
            selected.append(relation)

        def relation_sort_key(item: Mapping[str, Any]) -> tuple[int, str]:
            # Keep direct and one-hop business context visible before the large
            # standard-control set; pagination still exposes every mapping.
            relation_rank = (
                2
                if item.get("relation_type") == "maps_to_standard"
                else 1
                if item.get("_relation_scope") == "via_focus"
                else 0
            )
            if item.get("_relation_scope") in {
                "derived_lifecycle",
                POLICY_RELATION_SCOPE,
                ACTIVITY_RELATION_SCOPE,
            }:
                ordinal = item.get("ordinal")
                if isinstance(ordinal, int) and not isinstance(ordinal, bool):
                    return relation_rank, f"{ordinal:012d}:{item['relation_ref']}"
                return relation_rank, f"{2**31 - 1:012d}:{item['relation_ref']}"
            return relation_rank, str(item["relation_ref"])

        ordered = sorted(selected, key=relation_sort_key)
        for relation in ordered:
            relation_rank, relation_ref = relation_sort_key(relation)
            relation["_related_sort_key"] = f"{relation_rank}:{relation_ref}"
        page = [
            relation
            for relation in ordered
            if relation["_related_sort_key"] > after_ref
        ]
        return _RelatedRows(
            page if full_match_set else page[:limit],
            total_count=len(ordered),
            framework_summary=_framework_summary(ordered),
            relation_summary=_relation_summary(ordered, anchor_ref=canonical_ref),
            focus_summary=_focus_summary(ordered),
        )

    def source_evidence(
        self,
        *,
        canonical_ref: str,
        after_ref: str,
        limit: int,
        _resolved: _ResolvedReference | None = None,
    ) -> list[dict[str, Any]]:
        if _resolved is not None and _resolved.canonical_ref != canonical_ref:
            raise InvalidInputError("resolved evidence anchor does not match")
        projection_record = self._lifecycle_activity_record(canonical_ref)
        activity_relation = activity_relation_candidates(canonical_ref)
        projection_lookup_refs: tuple[str, ...] = ()
        if projection_record is not None:
            projection_lookup_refs = tuple(
                dict.fromkeys(
                    (
                        *projection_record["legacy_activity_refs"],
                        str(projection_record["stage_ref"]),
                    )
                )
            )
        elif activity_relation is not None:
            _stage_ref, activity_canonical_ref = activity_relation
            related_record = self._lifecycle_activity_record(activity_canonical_ref)
            if related_record is not None:
                projection_lookup_refs = tuple(
                    dict.fromkeys(
                        (
                            *related_record["legacy_activity_refs"],
                            str(related_record["stage_ref"]),
                        )
                    )
                )
        if projection_lookup_refs:
            placeholders = ", ".join("?" for _ref in projection_lookup_refs)
            base_evidence_sql = f"""
                SELECT
                    reference.id,
                    file.file_name,
                    file.file_type,
                    reference.source_sheet,
                    reference.source_row,
                    reference.source_column,
                    reference.source_cell,
                    reference.source_hash
                FROM source_references AS reference
                JOIN source_files AS file ON file.id = reference.source_file_id
                WHERE reference.target_type='item'
                  AND reference.target_id IN (
                    SELECT id FROM knowledge_items
                    WHERE stable_ref IN ({placeholders})
                  )
                """
            base_evidence_params: tuple[Any, ...] = projection_lookup_refs
        else:
            base_evidence_sql = """
                SELECT
                    reference.id,
                    file.file_name,
                    file.file_type,
                    reference.source_sheet,
                    reference.source_row,
                    reference.source_column,
                    reference.source_cell,
                    reference.source_hash
                FROM source_references AS reference
                JOIN source_files AS file ON file.id = reference.source_file_id
                WHERE (
                    (
                      reference.target_type='item'
                      AND reference.target_id=(
                        SELECT id FROM knowledge_items WHERE stable_ref=?
                      )
                    )
                    OR
                    (
                      reference.target_type='relation'
                      AND reference.target_id=(
                        SELECT id FROM knowledge_relations WHERE stable_ref=?
                      )
                    )
                  )
                """
            base_evidence_params = (canonical_ref, canonical_ref)
        try:
            base_rows = self._connection.execute(
                base_evidence_sql,
                base_evidence_params,
            ).fetchall()
        except Exception as exc:
            raise RuntimeBoundaryError("base knowledge evidence query failed") from exc
        result: list[dict[str, Any]] = []
        seen_base_evidence: set[str] = set()
        for row in base_rows:
            if projection_lookup_refs:
                evidence_identity = f"{canonical_ref}\x00{row['id']}"
                evidence_ref = (
                    "base:derived:evidence:"
                    + hashlib.sha256(evidence_identity.encode("utf-8")).hexdigest()
                )
            else:
                evidence_ref = f"base:evidence:{row['id']}"
            if evidence_ref in seen_base_evidence:
                continue
            seen_base_evidence.add(evidence_ref)
            item: dict[str, Any] = {
                "evidence_ref": evidence_ref,
                "canonical_ref": canonical_ref,
                "file_name": str(row["file_name"]),
                "file_type": str(row["file_type"]),
                "source_hash": str(row["source_hash"]),
                "excerpt_included": False,
            }
            for field in (
                "source_sheet",
                "source_row",
                "source_column",
                "source_cell",
            ):
                if row[field] is not None and str(row[field]).strip():
                    item[field] = row[field]
            result.append(item)
        content_object = _resolved.item if _resolved is not None else self.get_object(canonical_ref)
        if self.content_enabled:
            try:
                content_rows = self._connection.execute(
                    """
                    SELECT
                      evidence.id,
                      evidence.source_asset_hash,
                      evidence.source_locator,
                      evidence.extraction_method,
                      evidence.evidence_hash,
                      document.logical_file_name,
                      document.format
                    FROM content_source_evidence AS evidence
                    LEFT JOIN content_documents AS document
                      ON document.source_asset_hash=evidence.source_asset_hash
                    WHERE evidence.target_ref=?
                    """,
                    (canonical_ref,),
                ).fetchall()
            except Exception as exc:
                raise RuntimeBoundaryError(
                    "content knowledge evidence query failed"
                ) from exc
            for row in content_rows:
                item = {
                    "evidence_ref": f"base:evidence:{row['id']}",
                    "canonical_ref": canonical_ref,
                    "file_name": str(row["logical_file_name"] or "content-asset"),
                    "file_type": str(row["format"] or "unknown"),
                    "source_hash": str(row["source_asset_hash"]),
                    "content_location": str(row["source_locator"]),
                    "extraction_method": str(row["extraction_method"]),
                    "evidence_hash": str(row["evidence_hash"]),
                    "excerpt_included": False,
                }
                content_asset_links = (
                    content_object.get("content_asset_links")
                    if isinstance(content_object, Mapping)
                    else None
                )
                if isinstance(content_asset_links, Mapping):
                    item["content_asset_links"] = deepcopy(
                        dict(content_asset_links)
                    )
                result.append(item)
            supplemental = self.content_supplemental.entry(canonical_ref)
            if supplemental is not None:
                item = supplemental.evidence()
                asset_links = self._supplemental_content_asset_links(supplemental)
                if asset_links:
                    item["content_asset_links"] = asset_links
                result.append(item)
        if content_object and content_object.get("object_type") == "capability":
            rubric = content_object.get("maturity_rubric")
            if isinstance(rubric, Mapping):
                result.append(
                    {
                        "evidence_ref": (
                            "base:runtime:maturity-rubric:"
                            + str(content_object.get("code", ""))
                        ),
                        "canonical_ref": canonical_ref,
                        "file_name": _MATURITY_SOURCE_NAME,
                        "file_type": "runtime-rubric",
                        "source_ref": str(rubric.get("source_ref", MATURITY_V16_SOURCE)),
                        "source_version": str(
                            rubric.get("source_version", MATURITY_V16_RUBRIC_VERSION)
                        ),
                        "evidence_kind": _MATURITY_SOURCE_TYPE,
                        "excerpt_included": False,
                    }
                )
        if self.lifecycle_projection.enabled:
            projection_sources: list[dict[str, Any]] = []
            projection_ref = canonical_ref
            policy_stage_code = self.lifecycle_projection.row_stage_code(canonical_ref)
            if policy_stage_code is not None:
                projection_sources.extend(
                    self.lifecycle_projection.source_entries(canonical_ref)
                )
            elif content_object and content_object.get("object_type") == "lifecycle_process":
                stage_code = str(content_object.get("code", ""))
                projection_sources.extend(
                    self.lifecycle_projection.stage_source_entries(stage_code)
                )
            else:
                policy_relation = self._derived_lifecycle_policy_relation_candidates(
                    canonical_ref
                )
                if policy_relation is not None:
                    stage_ref, policy_ref = policy_relation
                    projection_ref = policy_ref
                    projection_sources.extend(
                        self.lifecycle_projection.stage_source_entries(
                            self.lifecycle_projection.row_stage_code(policy_ref) or ""
                        )
                    )
                    projection_sources.extend(
                        self.lifecycle_projection.source_entries(policy_ref)
                    )
                    _ = stage_ref
            seen_projection_evidence: set[str] = set()
            for source in projection_sources:
                if not isinstance(source, Mapping):
                    continue
                identity = json.dumps(
                    {
                        "ref": projection_ref,
                        "source": dict(source),
                    },
                    ensure_ascii=False,
                    sort_keys=True,
                    separators=(",", ":"),
                )
                evidence_ref = (
                    "base:projection:evidence:"
                    + hashlib.sha256(identity.encode("utf-8")).hexdigest()
                )
                if evidence_ref in seen_projection_evidence:
                    continue
                seen_projection_evidence.add(evidence_ref)
                item: dict[str, Any] = {
                    "evidence_ref": evidence_ref,
                    "canonical_ref": canonical_ref,
                    "file_name": "lifecycle-knowledge.json",
                    "file_type": "json",
                    "source_hash": str(self.lifecycle_projection.digest),
                    "evidence_kind": PROJECTION_SOURCE,
                    "projection_version": self.lifecycle_projection.cursor_version,
                    "excerpt_included": False,
                }
                for source_field, output_field in (
                    ("sheet", "source_sheet"),
                    ("row", "source_row"),
                    ("column", "source_column"),
                    ("cell", "source_cell"),
                ):
                    if source_field in source and source[source_field] not in (None, ""):
                        item[output_field] = source[source_field]
                sheet = str(source.get("sheet", "")).strip()
                cell = str(source.get("cell", "")).strip()
                if sheet and cell:
                    item["content_location"] = f"{sheet}!{cell}"
                elif sheet and source.get("row") not in (None, ""):
                    item["content_location"] = f"{sheet}:row-{source['row']}"
                result.append(item)
        result.sort(key=lambda item: item["evidence_ref"])
        return [
            item
            for item in result
            if not after_ref or item["evidence_ref"] > after_ref
        ][:limit]


class BaseKnowledgeQueryService:
    """Expose the full base knowledge business projection through five read-only tools."""

    scope = SCOPE

    def __init__(
        self,
        *,
        runtime: FormalBaseRuntimeContext,
        repository: BaseKnowledgeRepository,
        cursor: CursorCodec,
        versions: KnowledgeVersions,
    ) -> None:
        self.contract = _load_contract()
        self.runtime = runtime
        self.repository = repository
        self.cursor = cursor
        self.versions = versions
        repository.validate_integrity()

    @classmethod
    def create(
        cls,
        *,
        base_database: Path,
        cursor_key: bytes,
        lifecycle_projection_path: Path | None = None,
        lifecycle_workbench_path: Path | None = None,
        content_supplemental_path: Path | None = None,
        content_supplemental_content_root: Path | None = None,
        content_supplemental_content_roots: Mapping[str, Path] | None = None,
        content_asset_db: Path | None = None,
        cursor_ttl_seconds: int = 900,
        cursor_clock: Any = None,
        connect_factory: ConnectFactory | None = None,
        connect_observer: ConnectObserver | None = None,
    ) -> "BaseKnowledgeQueryService":
        runtime_arguments: dict[str, Any] = {
            "base_database": Path(base_database),
            "connect_observer": connect_observer,
        }
        if connect_factory is not None:
            runtime_arguments["connect_factory"] = connect_factory
        runtime = FormalBaseRuntimeContext(**runtime_arguments).open()
        try:
            manifest_digest = _sha256_file(runtime.base_path)
            content_meta: dict[str, str] = {}
            if "content_schema_meta" in {
                str(row[0])
                for row in runtime.connection.execute(
                    """
                    SELECT name
                    FROM sqlite_master
                    WHERE type='table' AND name='content_schema_meta'
                    """
                )
            }:
                content_meta = {
                    str(row["key"]): str(row["value"])
                    for row in runtime.connection.execute(
                        """
                        SELECT key, value
                        FROM content_schema_meta
                        WHERE key IN (
                          'base_database_sha256',
                          'content_manifest_digest',
                          'asset_manifest_digest'
                        )
                        """
                    )
                }
            base_digest_value = content_meta.get("base_database_sha256")
            base_manifest_digest = (
                f"sha256:{base_digest_value.removeprefix('sha256:')}"
                if base_digest_value
                else manifest_digest
            )
            cursor_arguments: dict[str, Any] = {"ttl_seconds": cursor_ttl_seconds}
            if cursor_clock is not None:
                cursor_arguments["clock"] = cursor_clock
            return cls(
                runtime=runtime,
                repository=BaseKnowledgeRepository(
                    runtime,
                    lifecycle_projection_path=lifecycle_projection_path,
                    lifecycle_workbench_path=lifecycle_workbench_path,
                    content_supplemental_path=content_supplemental_path,
                    content_supplemental_content_root=content_supplemental_content_root,
                    content_supplemental_content_roots=content_supplemental_content_roots,
                    content_asset_db=content_asset_db,
                ),
                cursor=CursorCodec(cursor_key, **cursor_arguments),
                versions=KnowledgeVersions(
                    knowledge_version=f"base-{manifest_digest.removeprefix('sha256:')[:16]}",
                    policy_version=POLICY_VERSION,
                    identity_version=IDENTITY_VERSION,
                    manifest_digest=manifest_digest,
                    base_manifest_digest=base_manifest_digest,
                    content_manifest_digest=content_meta.get(
                        "content_manifest_digest"
                    ),
                    asset_manifest_digest=content_meta.get(
                        "asset_manifest_digest"
                    ),
                ),
            )
        except Exception:
            runtime.close()
            raise

    def close(self) -> None:
        self.runtime.close()

    def __enter__(self) -> "BaseKnowledgeQueryService":
        return self

    def __exit__(self, _exc_type: Any, _exc: Any, _traceback: Any) -> None:
        self.close()

    def _request(self, request: RequestContext) -> RequestContext:
        if not isinstance(request, RequestContext):
            raise InvalidInputError("request context is required")
        if request.scope != self.scope:
            raise InvalidInputError("request scope does not match the base knowledge contract")
        return RequestContext(
            client_id=_normalized_text(request.client_id, maximum=256),
            grant_version=_normalized_text(request.grant_version, maximum=256),
            scope=request.scope,
            correlation_id=_normalized_text(request.correlation_id, maximum=256),
        )

    @staticmethod
    def _limit(tool_name: str, value: int | None) -> int:
        default, maximum, _target = _TOOL_LIMITS[tool_name]
        limit = default if value is None else value
        if (
            isinstance(limit, bool)
            or not isinstance(limit, int)
            or not 1 <= limit <= maximum
        ):
            raise InvalidInputError(f"{tool_name} limit is outside the contract")
        return limit

    @staticmethod
    def _cursor_sort_key(value: str) -> str:
        """Keep base refs valid for the legacy cursor codec namespace check."""

        return f"fixture://cursor/{value}"

    @staticmethod
    def _decoded_cursor_sort_key(value: str) -> str:
        prefix = "fixture://cursor/"
        return value.removeprefix(prefix)

    def _resolve_reference(
        self,
        *,
        canonical_ref: str | None,
        code: str | None,
        name: str | None,
        allow_relation: bool,
    ) -> _ResolvedReference:
        provided = sum(value is not None for value in (canonical_ref, code, name))
        if provided != 1:
            raise InvalidInputError(
                "provide exactly one of canonical_ref, code, or name"
            )
        if canonical_ref is not None:
            resolved = _canonical_ref(canonical_ref)
            item = self.repository.get_object(resolved)
            if item is not None:
                return _ResolvedReference(resolved, item)
            relation = self.repository.get_relation(resolved) if allow_relation else None
            if relation is None:
                raise ObjectNotAvailableError()
            return _ResolvedReference(resolved, None, relation)

        identifier = code if code is not None else name
        assert identifier is not None
        normalized = _normalized_text(identifier, maximum=512)
        candidates = self.repository.find_by_identifier(
            code=normalized if code is not None else None,
            name=normalized if name is not None else None,
        )
        if not candidates:
            raise ObjectNotAvailableError()
        if len(candidates) > 1:
            preview = "; ".join(
                " ".join(
                    value
                    for value in (
                        candidate.get("code"),
                        candidate.get("display_name"),
                        candidate.get("canonical_ref"),
                    )
                    if value
                )
                for candidate in candidates[:5]
            )
            suffix = "" if len(candidates) <= 5 else f"; and {len(candidates) - 5} more"
            raise PolicyBlockedError(
                f"object identifier is ambiguous; choose a candidate: {preview}{suffix}",
                code="AMBIGUOUS_REFERENCE",
            )
        resolved = str(candidates[0]["canonical_ref"])
        return _ResolvedReference(resolved, self.repository.get_object(resolved))

    def _cursor_context(
        self,
        *,
        tool: str,
        parameters: Mapping[str, Any],
        request: RequestContext,
    ) -> CursorContext:
        normalized_parameters = dict(parameters)
        normalized_parameters["_lifecycle_projection_version"] = (
            self.repository.lifecycle_projection.cursor_version
        )
        normalized_parameters["_lifecycle_activity_projection_version"] = (
            self.repository.lifecycle_activity_projection_version
        )
        normalized_parameters["_content_supplemental_projection_version"] = (
            self.repository.content_supplemental_projection_version
        )
        return CursorContext(
            tool=tool,
            normalized_parameters=normalized_parameters,
            client=request.client_id,
            grant=request.grant_version,
            scope=request.scope,
            policy_version=self.versions.policy_version,
            knowledge_version=self.versions.knowledge_version,
            identity_version=self.versions.identity_version,
            sort_version=SORT_VERSION,
        )

    def _relation_endpoint_summary(
        self, relation: Mapping[str, Any], endpoint: str
    ) -> dict[str, Any]:
        ref = str(relation.get(f"{endpoint}_ref", ""))
        object_type = relation.get(f"{endpoint}_type")
        if not object_type:
            object_type = _derived_mapping_endpoint_type(
                relation, 0 if endpoint == "source" else 1
            )
        code = str(relation.get(f"{endpoint}_code", "") or "").strip()
        name = str(relation.get(f"{endpoint}_name", "") or "").strip()
        definition = relation.get(f"{endpoint}_definition")
        if not object_type or not name or definition is None:
            item = self.repository.get_object(ref) if ref else None
            if item is not None:
                object_summary = _relation_object_summary(item)
                object_type = object_type or object_summary["object_type"]
                code = code or str(object_summary.get("code", ""))
                name = name or object_summary["name"]
                definition = (
                    definition
                    if definition is not None
                    else object_summary.get("definition", "")
                )
        return {
            "canonical_ref": ref,
            "object_type": str(object_type or ""),
            **({"code": code} if code else {}),
            "name": name,
            "definition": _short_definition(definition),
            **(
                {"business_metadata": supplemental.metadata()}
                if (
                    supplemental := self.repository.content_supplemental.entry(ref)
                )
                is not None
                else {}
            ),
        }

    def _compact_mapping_item(
        self,
        relation: Mapping[str, Any],
        *,
        anchor_ref: str,
        focus_objects: Mapping[str, Mapping[str, Any]],
    ) -> dict[str, Any]:
        source_ref = str(relation.get("source_ref", ""))
        target_ref = str(relation.get("target_ref", ""))
        if source_ref == anchor_ref:
            related_object = {
                "canonical_ref": target_ref,
                "object_type": "standard_control",
                "code": str(relation.get("target_code", "")),
                "name": str(relation.get("target_name", "")),
                "definition": _short_definition(
                    relation.get("target_definition", "")
                ),
            }
        elif target_ref == anchor_ref:
            focus_ref = str(relation.get("via", {}).get("canonical_ref", ""))
            focus = focus_objects.get(focus_ref)
            if focus is None:
                related_object = self._relation_endpoint_summary(relation, "source")
            else:
                related_object = dict(focus)
        else:
            related_object = self._relation_endpoint_summary(relation, "target")

        via = relation.get("via")
        via_paths = relation.get("via_paths")
        focus_codes = []
        if isinstance(via_paths, list):
            focus_codes = [
                str(path.get("code", ""))
                for path in via_paths
                if isinstance(path, Mapping) and str(path.get("code", ""))
            ]
        elif isinstance(via, Mapping) and str(via.get("code", "")):
            focus_codes = [str(via["code"])]
        item: dict[str, Any] = {
            "relation_ref": str(relation["relation_ref"]),
            "related_object": related_object,
            "framework_code": str(relation.get("framework_code", "")),
            "focus_codes": focus_codes,
        }
        original_control_id = str(relation.get("original_control_id", "")).strip()
        if original_control_id:
            item["original_control_id"] = original_control_id
        mapping_paths = relation.get("mapping_paths")
        if isinstance(mapping_paths, list) and mapping_paths:
            item["mapping_paths"] = mapping_paths
        return item

    def _compact_mapping_data(
        self,
        *,
        anchor_ref: str,
        anchor: Mapping[str, Any] | None,
        selected: list[dict[str, Any]],
        rows: _RelatedRows,
        direction: str,
        total_count: int,
        returned_count: int,
        coverage: str,
    ) -> dict[str, Any]:
        anchor_summary = (
            _relation_object_summary(anchor)
            if anchor is not None
            else {"canonical_ref": anchor_ref, "object_type": "", "name": "", "definition": ""}
        )
        focus_objects: dict[str, dict[str, Any]] = {}
        focus_summary: list[dict[str, Any]] = []
        for focus in rows.focus_summary:
            focus_ref = str(focus.get("canonical_ref", ""))
            detail = self.repository.get_object(focus_ref) if focus_ref else None
            summary = (
                _relation_object_summary(detail)
                if detail is not None
                else {
                    "canonical_ref": focus_ref,
                    "object_type": "capability_focus",
                    "code": str(focus.get("code", "")),
                    "name": str(focus.get("name", "")),
                    "definition": "",
                }
            )
            focus_objects[focus_ref] = summary
            focus_summary.append(summary)
        relation_rows = selected or []
        owners = {
            str(item.get("relation_owner", MAPPING_OWNER)) for item in relation_rows
        }
        confidences = {
            str(item.get("confidence", "derived")) for item in relation_rows
        }
        directions = {str(item.get("direction", "")) for item in relation_rows}
        relation_context = {
            "type": "maps_to_standard",
            "owner": next(iter(owners)) if len(owners) == 1 else MAPPING_OWNER,
            "confidence": next(iter(confidences)) if len(confidences) == 1 else "derived",
            "direction": next(iter(directions)) if len(directions) == 1 else direction,
            "query_direction": direction,
        }
        return {
            "projection": "compact_standard_mapping",
            "anchor": anchor_summary,
            "relation": relation_context,
            "focus_summary": focus_summary,
            "items": [
                self._compact_mapping_item(
                    item,
                    anchor_ref=anchor_ref,
                    focus_objects=focus_objects,
                )
                for item in selected
            ],
            "total_count": total_count,
            "returned_count": returned_count,
            "coverage": coverage,
            "relation_summary": rows.relation_summary,
            "framework_summary": list(rows.framework_summary),
        }

    def _related_object_data(
        self,
        *,
        anchor_ref: str,
        anchor: Mapping[str, Any] | None,
        selected: list[dict[str, Any]],
        rows: _RelatedRows,
        total_count: int,
        returned_count: int,
        coverage: str,
    ) -> dict[str, Any]:
        anchor_summary = (
            _relation_object_summary(anchor)
            if anchor is not None
            else {"canonical_ref": anchor_ref, "object_type": "", "name": "", "definition": ""}
        )
        items: list[dict[str, Any]] = []
        for relation in selected:
            projected_endpoint = relation.get("_projection_other_endpoint")
            if projected_endpoint in {"source", "target"}:
                other_endpoint = str(projected_endpoint)
            elif relation.get("source_ref") == anchor_ref:
                other_endpoint = "target"
            elif relation.get("target_ref") == anchor_ref:
                other_endpoint = "source"
            else:
                other_endpoint = "target"
            projected: dict[str, Any] = {
                "relation_ref": str(relation["relation_ref"]),
                "relation_type": str(relation.get("relation_type", "")),
                "direction": str(relation.get("direction", "")),
                "relation_owner": str(relation.get("relation_owner", "")),
                "confidence": str(relation.get("confidence", "")),
                "relation_scope": str(
                    relation.get("_relation_scope", "direct")
                ),
                "related_object": self._relation_endpoint_summary(
                    relation, other_endpoint
                ),
            }
            via_focus = relation.get("_expansion_via_focus")
            if isinstance(via_focus, Mapping):
                projected["via_focus"] = dict(via_focus)
            relation_metadata = _relation_business_metadata_projection(relation)
            if relation_metadata:
                projected["business_metadata"] = relation_metadata
            projected.update(_mapping_projection_fields(relation))
            for field in ("relation_label", "binding_type", "ordinal"):
                if field in relation and relation[field] not in (None, ""):
                    projected[field] = relation[field]
            items.append(projected)
        return {
            "projection": "related_object",
            "anchor": anchor_summary,
            "items": items,
            "total_count": total_count,
            "returned_count": returned_count,
            "coverage": coverage,
            "relation_summary": rows.relation_summary,
            "framework_summary": list(rows.framework_summary),
        }

    def _direct_relation_data(
        self,
        *,
        selected: list[dict[str, Any]],
        rows: _RelatedRows,
        total_count: int,
        returned_count: int,
        coverage: str,
    ) -> dict[str, Any]:
        items: list[dict[str, Any]] = []
        for relation in selected:
            projected: dict[str, Any] = {
                "relation_ref": str(relation["relation_ref"]),
                "relation_type": str(relation.get("relation_type", "")),
                "direction": str(relation.get("direction", "source_to_target")),
                "relation_owner": str(relation.get("relation_owner", "")),
                "confidence": str(relation.get("confidence", "")),
                "source_object": self._relation_endpoint_summary(relation, "source"),
                "target_object": self._relation_endpoint_summary(relation, "target"),
            }
            relation_metadata = _relation_business_metadata_projection(relation)
            if relation_metadata:
                projected["business_metadata"] = relation_metadata
            projected.update(_mapping_projection_fields(relation))
            for field in ("relation_label", "binding_type", "ordinal"):
                if field in relation and relation[field] not in (None, ""):
                    projected[field] = relation[field]
            items.append(projected)
        return {
            "projection": "direct_endpoints",
            "items": items,
            "total_count": total_count,
            "returned_count": returned_count,
            "coverage": coverage,
            "relation_summary": rows.relation_summary,
            "framework_summary": list(rows.framework_summary),
        }

    def _response(
        self,
        *,
        tool_name: str,
        data: dict[str, Any],
        request: RequestContext,
        page: Page | None = None,
        business_content: str | None = None,
    ) -> ServiceResponse:
        encoded_data = json.dumps(
            data,
            ensure_ascii=False,
            sort_keys=True,
            separators=(",", ":"),
        )
        target = _TOOL_LIMITS[tool_name][2]
        if len(encoded_data) > target:
            raise ResponseTooLargeError(
                f"{tool_name} response exceeds its character target"
            )
        response = ServiceResponse(
            contract_version=CONTRACT_VERSION,
            source_channel=SOURCE_CHANNEL,
            knowledge_version=self.versions.knowledge_version,
            policy_version=self.versions.policy_version,
            identity_version=self.versions.identity_version,
            grant_version=request.grant_version,
            content_trust=CONTENT_TRUST,
            data=data,
            page=page or Page(),
            warnings=tuple(
                warning
                for warning in (
                    self.repository.lifecycle_projection.warning(),
                    *self.repository.lifecycle_activity_warnings(),
                    *self.repository.content_supplemental_warnings(),
                )
                if warning
            ),
            correlation_id=request.correlation_id,
        )
        if business_content is None:
            response_bytes = len(
                json.dumps(
                    response.to_dict(),
                    ensure_ascii=False,
                    sort_keys=True,
                    separators=(",", ":"),
                ).encode("utf-8")
            )
        else:
            from mcp.types import CallToolResult, JSONRPCResponse, TextContent

            tool_result = CallToolResult(
                content=[TextContent(type="text", text=business_content)],
                structuredContent=response.to_dict(),
                isError=False,
            )
            json_rpc_response = JSONRPCResponse(
                jsonrpc="2.0",
                id=0,
                result=tool_result.model_dump(
                    mode="json", by_alias=True, exclude_none=True
                ),
            )
            response_bytes = len(
                json_rpc_response.model_dump_json(
                    by_alias=True, exclude_none=True
                ).encode("utf-8")
            )
        response_limit = (
            RESPONSE_BYTES if business_content is not None else SERVICE_RESPONSE_BYTES
        )
        if response_bytes > response_limit:
            raise ResponseTooLargeError()
        return response

    def search_knowledge(
        self,
        query: str,
        *,
        request: RequestContext,
        limit: int | None = None,
        cursor: str | None = None,
        object_types: list[str] | tuple[str, ...] | None = None,
        category_codes: list[str] | tuple[str, ...] | None = None,
        source_refs: list[str] | tuple[str, ...] | None = None,
        statuses: list[str] | tuple[str, ...] | None = None,
        edition_roles: list[str] | tuple[str, ...] | None = None,
    ) -> ServiceResponse:
        checked_request = self._request(request)
        # Keep query whitespace so FTS and the non-ASCII literal fallback can
        # enforce the documented same-fragment AND semantics. Identity fields
        # still use _comparison_text inside _search_rank.
        normalized_query = _normalized_text(query, maximum=256)
        checked_limit = self._limit("search_knowledge", limit)
        checked_object_types = _normalized_values(
            object_types,
            field="object_types",
            allowed=self.repository.allowed_object_types(),
        )
        checked_category_codes = _normalized_values(
            category_codes, field="category_codes"
        )
        checked_source_refs = _source_refs(source_refs)
        checked_statuses = _normalized_values(statuses, field="statuses")
        checked_edition_roles = _normalized_values(
            edition_roles,
            field="edition_roles",
            allowed=_EDITION_ROLES,
        )
        if checked_source_refs and not self.repository.supports_metadata_filter(
            "source_refs"
        ):
            raise InvalidInputError(
                "source_refs filtering is unavailable for this knowledge snapshot; "
                "omit the filter or use a declared abstract source reference"
            )
        if checked_edition_roles and not self.repository.supports_metadata_filter(
            "edition_roles"
        ):
            raise InvalidInputError(
                "edition_roles filtering is unavailable for this knowledge snapshot; "
                "it does not express current or historical status"
            )
        parameters = {
            "query": normalized_query,
            "limit": checked_limit,
            "object_types": checked_object_types,
            "category_codes": checked_category_codes,
            "source_refs": checked_source_refs,
            "statuses": checked_statuses,
            "edition_roles": checked_edition_roles,
        }
        context = self._cursor_context(
            tool="search_knowledge",
            parameters=parameters,
            request=checked_request,
        )
        after_ref = (
            self._decoded_cursor_sort_key(self.cursor.decode(cursor, context))
            if cursor
            else ""
        )
        rows, total_count = self.repository.search(
            query=normalized_query,
            after_ref=after_ref,
            limit=checked_limit + 1,
            object_types=checked_object_types,
            category_codes=checked_category_codes,
            source_refs=checked_source_refs,
            statuses=checked_statuses,
            edition_roles=checked_edition_roles,
        )
        sort_keys = [item.pop("_search_sort_key", None) for item in rows]
        selected_count = min(checked_limit, len(rows))
        if selected_count == 0:
            return self._response(
                tool_name="search_knowledge",
                data={"items": [], "total_count": total_count},
                request=checked_request,
                page=Page(),
            )
        while selected_count > 0:
            selected = rows[:selected_count]
            has_more = len(rows) > selected_count
            last_sort_key = sort_keys[selected_count - 1]
            next_cursor = (
                self.cursor.encode(
                    context,
                    last_sort_key=self._cursor_sort_key(str(last_sort_key)),
                )
                if has_more and last_sort_key
                else None
            )
            try:
                return self._response(
                    tool_name="search_knowledge",
                    data={"items": selected, "total_count": total_count},
                    request=checked_request,
                    page=Page(next_cursor=next_cursor, has_more=has_more),
                )
            except ResponseTooLargeError:
                selected_count -= 1
        raise ResponseTooLargeError(
            "search_knowledge cannot return even one matching item within the response budget"
        )

    def get_knowledge_object(
        self,
        canonical_ref: str | None = None,
        *,
        request: RequestContext,
        code: str | None = None,
        name: str | None = None,
    ) -> ServiceResponse:
        checked_request = self._request(request)
        resolved = self._resolve_reference(
            canonical_ref=canonical_ref,
            code=code,
            name=name,
            allow_relation=False,
        )
        item = resolved.item
        if item is None:
            raise ObjectNotAvailableError()
        return self._response(
            tool_name="get_knowledge_object",
            data=item,
            request=checked_request,
        )

    def get_related_knowledge(
        self,
        canonical_ref: str | None = None,
        direction: str = "both",
        *,
        request: RequestContext,
        limit: int | None = None,
        cursor: str | None = None,
        relation_types: list[str] | tuple[str, ...] | None = None,
        include_bindings: bool = False,
        object_types: list[str] | tuple[str, ...] | None = None,
        code: str | None = None,
        name: str | None = None,
        view: str = "relations",
    ) -> ServiceResponse:
        checked_request = self._request(request)
        resolved = self._resolve_reference(
            canonical_ref=canonical_ref,
            code=code,
            name=name,
            allow_relation=True,
        )
        resolved_ref = resolved.canonical_ref
        anchor = resolved.item
        direct_relation = anchor is None
        if direction not in {"outgoing", "incoming", "both"}:
            raise InvalidInputError("relation direction is invalid")
        if not isinstance(view, str) or view not in {"relations", "business"}:
            raise InvalidInputError("related view must be 'relations' or 'business'")
        business_view = view == "business"
        if business_view and direct_relation:
            raise InvalidInputError("business view requires a knowledge object anchor")
        checked_limit = self._limit("get_related_knowledge", limit)
        checked_relation_types = _normalized_values(
            relation_types,
            field="relation_types",
        )
        if not isinstance(include_bindings, bool):
            raise InvalidInputError("include_bindings must be a boolean")
        checked_object_types = _normalized_values(
            object_types,
            field="object_types",
            allowed=self.repository.allowed_object_types(),
        )
        parameters = {
            "canonical_ref": resolved_ref,
            "direction": direction,
            "limit": checked_limit,
            "relation_types": checked_relation_types,
            "include_bindings": include_bindings,
            "object_types": checked_object_types,
        }
        if business_view:
            parameters["view"] = "business"
        context = self._cursor_context(
            tool="get_related_knowledge",
            parameters=parameters,
            request=checked_request,
        )
        after_ref = (
            self._decoded_cursor_sort_key(self.cursor.decode(cursor, context))
            if cursor
            else ""
        )
        rows = self.repository.related(
            canonical_ref=resolved_ref,
            direction=direction,
            after_ref="" if business_view else after_ref,
            limit=checked_limit + 1,
            relation_types=checked_relation_types,
            include_bindings=include_bindings,
            object_types=checked_object_types,
            full_match_set=business_view,
            _resolved=resolved,
        )
        if business_view:
            full_relation_data = self._related_object_data(
                anchor_ref=resolved_ref,
                anchor=anchor,
                selected=list(rows),
                rows=rows,
                total_count=rows.total_count,
                returned_count=len(rows),
                coverage="full_match_set",
            )
            projection = project_business_relations(
                full_relation_data["items"],
                query_anchor=full_relation_data["anchor"],
                knowledge_version=self.versions.knowledge_version,
            )
            selected_count = min(
                checked_limit,
                int(projection["business_object_count"]),
            )
            while True:
                business_page = page_business_relations(
                    projection,
                    after_ref=after_ref,
                    limit=selected_count,
                )
                has_more = bool(business_page["has_more"])
                next_cursor = (
                    self.cursor.encode(
                        context,
                        last_sort_key=self._cursor_sort_key(
                            str(business_page["last_sort_key"])
                        ),
                    )
                    if has_more
                    else None
                )
                data = {
                    "projection": "business_objects",
                    "anchor": full_relation_data["anchor"],
                    "query_context": {
                        "canonical_ref": resolved_ref,
                        "knowledge_version": self.versions.knowledge_version,
                    },
                    "pagination_unit": "business_object",
                    "page_limit": checked_limit,
                    "items": business_page["items"],
                    "definitions": business_page["definitions"],
                    "total_count": business_page["business_object_count"],
                    "returned_count": business_page["returned_object_count"],
                    "returned_path_count": business_page["returned_path_count"],
                    "coverage": (
                        "full_match_set"
                        if not cursor and not has_more
                        else "current_page"
                    ),
                    "business_summary": {
                        "business_object_count": projection[
                            "business_object_count"
                        ],
                        "relationship_path_count": projection[
                            "relationship_path_count"
                        ],
                        "category_counts": projection["category_counts"],
                    },
                    "relation_summary": rows.relation_summary,
                    "framework_summary": list(rows.framework_summary),
                }
                table = render_business_table(
                    business_page["items"], business_page["definitions"]
                )
                try:
                    return self._response(
                        tool_name="get_related_knowledge",
                        data=data,
                        request=checked_request,
                        page=Page(next_cursor=next_cursor, has_more=has_more),
                        business_content=table,
                    )
                except ResponseTooLargeError:
                    if selected_count <= 1:
                        raise
                    selected_count -= 1
        selected_count = min(checked_limit, len(rows))
        total_count = int(getattr(rows, "total_count", len(rows)))
        compact_mapping = not direct_relation and checked_relation_types == (
            "maps_to_standard",
        ) and (
            all(
                relation.get("relation_owner") == MAPPING_OWNER
                for relation in rows
            )
            or (
                not rows
                and anchor is not None
                and anchor.get("object_type")
                in {"capability", "capability_focus", "standard_control"}
            )
        )

        def page_data(
            selected: list[dict[str, Any]],
            *,
            returned_count: int,
            coverage: str,
        ) -> dict[str, Any]:
            if compact_mapping:
                return self._compact_mapping_data(
                    anchor_ref=resolved_ref,
                    anchor=anchor,
                    selected=selected,
                    rows=rows,
                    direction=direction,
                    total_count=total_count,
                    returned_count=returned_count,
                    coverage=coverage,
                )
            if direct_relation:
                return self._direct_relation_data(
                    selected=selected,
                    rows=rows,
                    total_count=total_count,
                    returned_count=returned_count,
                    coverage=coverage,
                )
            return self._related_object_data(
                anchor_ref=resolved_ref,
                anchor=anchor,
                selected=selected,
                rows=rows,
                total_count=total_count,
                returned_count=returned_count,
                coverage=coverage,
            )

        if selected_count == 0:
            return self._response(
                tool_name="get_related_knowledge",
                data=page_data(
                    [],
                    returned_count=0,
                    coverage="full_match_set" if not cursor else "current_page",
                ),
                request=checked_request,
                page=Page(),
            )
        while selected_count > 0:
            selected = rows[:selected_count]
            has_more = len(rows) > selected_count
            next_cursor = (
                self.cursor.encode(
                    context,
                    last_sort_key=self._cursor_sort_key(
                        str(
                            selected[-1].get(
                                "_related_sort_key",
                                selected[-1]["relation_ref"],
                            )
                        )
                    ),
                )
                if has_more
                else None
            )
            try:
                return self._response(
                    tool_name="get_related_knowledge",
                    data=page_data(
                        selected,
                        returned_count=selected_count,
                        coverage=(
                            "full_match_set"
                            if not cursor and not has_more
                            else "current_page"
                        ),
                    ),
                    request=checked_request,
                    page=Page(next_cursor=next_cursor, has_more=has_more),
                )
            except ResponseTooLargeError:
                selected_count -= 1
        raise ResponseTooLargeError(
            "get_related_knowledge cannot return even one relation within the response budget"
        )

    def get_source_evidence(
        self,
        canonical_ref: str | None = None,
        *,
        include_excerpt: bool,
        request: RequestContext,
        limit: int | None = None,
        cursor: str | None = None,
        code: str | None = None,
        name: str | None = None,
    ) -> ServiceResponse:
        checked_request = self._request(request)
        resolved = self._resolve_reference(
            canonical_ref=canonical_ref,
            code=code,
            name=name,
            allow_relation=True,
        )
        resolved_ref = resolved.canonical_ref
        if include_excerpt is not False:
            raise InvalidInputError("source file excerpts are outside the MCP contract")
        checked_limit = self._limit("get_source_evidence", limit)
        parameters = {
            "canonical_ref": resolved_ref,
            "include_excerpt": False,
            "limit": checked_limit,
        }
        context = self._cursor_context(
            tool="get_source_evidence",
            parameters=parameters,
            request=checked_request,
        )
        after_ref = (
            self._decoded_cursor_sort_key(self.cursor.decode(cursor, context))
            if cursor
            else ""
        )
        rows = self.repository.source_evidence(
            canonical_ref=resolved_ref,
            _resolved=resolved,
            after_ref=after_ref,
            limit=checked_limit + 1,
        )
        selected_count = min(checked_limit, len(rows))
        if selected_count == 0:
            return self._response(
                tool_name="get_source_evidence",
                data={"items": []},
                request=checked_request,
                page=Page(),
            )
        while selected_count > 0:
            selected = rows[:selected_count]
            has_more = len(rows) > selected_count
            next_cursor = (
                self.cursor.encode(
                    context,
                    last_sort_key=self._cursor_sort_key(
                        selected[-1]["evidence_ref"]
                    ),
                )
                if has_more
                else None
            )
            try:
                return self._response(
                    tool_name="get_source_evidence",
                    data={"items": selected},
                    request=checked_request,
                    page=Page(next_cursor=next_cursor, has_more=has_more),
                )
            except ResponseTooLargeError:
                selected_count -= 1
        raise ResponseTooLargeError(
            "get_source_evidence cannot return even one evidence item within the response budget"
        )

    def get_knowledge_version(
        self,
        *,
        request: RequestContext,
    ) -> ServiceResponse:
        checked_request = self._request(request)
        version_data = self.versions.to_dict()
        if self.repository.lifecycle_projection.configured:
            version_data["lifecycle_projection"] = (
                self.repository.lifecycle_projection.version_metadata()
            )
        version_data["content_supplemental_projection"] = (
            self.repository.content_supplemental.version_metadata()
        )
        return self._response(
            tool_name="get_knowledge_version",
            data=version_data,
            request=checked_request,
        )
