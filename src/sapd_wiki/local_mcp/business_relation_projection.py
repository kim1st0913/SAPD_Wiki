"""Pure business-object projection for a complete filtered Related result."""

from __future__ import annotations

import json
from collections import Counter
from collections.abc import Mapping, Sequence
from typing import Any


_BUSINESS_CATEGORIES = {
    "security_technical_service": "安全服务",
    "process_group": "流程组",
    "process_reference": "流程",
    "security_work": "安全工作",
    "work_function": "职能",
    "standard_control": "控制项",
    "capability_focus": "关注点",
}


def _text(value: Any) -> str:
    return str(value or "").strip()


def business_category(object_type: Any) -> str:
    normalized = _text(object_type)
    return _BUSINESS_CATEGORIES.get(normalized, normalized or "相关对象")


def _object_label(item: Mapping[str, Any]) -> str:
    return _text(item.get("name") or item.get("display_name") or item.get("code"))


def _focus_objects(item: Mapping[str, Any]) -> list[dict[str, Any]]:
    candidates: list[Any] = []
    via_focus = item.get("via_focus")
    if isinstance(via_focus, Mapping):
        candidates.append(via_focus)
    via = item.get("via")
    if isinstance(via, Mapping):
        candidates.append(via)
    via_paths = item.get("via_paths")
    if isinstance(via_paths, list):
        candidates.extend(via_paths)
    related = item.get("related_object")
    if (
        not candidates
        and _text(item.get("relation_scope")) == "via_focus"
        and isinstance(related, Mapping)
        and _text(related.get("object_type")) == "capability_focus"
    ):
        candidates.append(related)

    result: list[dict[str, Any]] = []
    seen: set[str] = set()
    for candidate in candidates:
        if not isinstance(candidate, Mapping):
            continue
        canonical_ref = _text(candidate.get("canonical_ref"))
        identity = canonical_ref or json.dumps(
            [candidate.get("code"), _object_label(candidate)],
            ensure_ascii=False,
            separators=(",", ":"),
        )
        if not identity or identity in seen:
            continue
        seen.add(identity)
        focus = {
            "canonical_ref": canonical_ref or None,
            "code": _text(candidate.get("code")) or None,
            "name": _object_label(candidate) or None,
            "object_type": _text(candidate.get("object_type"))
            or "capability_focus",
            "definition": _text(candidate.get("definition")),
        }
        result.append(focus)
    return result


def _meaning(
    item: Mapping[str, Any], *, anchor_name: str, has_focus: bool
) -> str:
    relation_type = _text(item.get("relation_type"))
    relation_scope = _text(item.get("relation_scope"))
    relation_label = _text(item.get("relation_label"))
    if relation_scope == "direct":
        meaning = f"直接关联至“{anchor_name}”"
    elif relation_scope == "via_focus":
        meaning = {
            "supports_focus": f"经所列关注点支撑“{anchor_name}”",
            "maps_to_process": f"经所列关注点关联至“{anchor_name}”",
            "stakeholder_by": "经所列关注点关联到相关职能",
            "maps_to_work": f"经所列关注点关联至“{anchor_name}”",
            "maps_to_standard": "按所列关注点映射至控制项",
        }.get(
            relation_type,
            f"经所列关注点关联至“{anchor_name}”"
            if has_focus
            else "经关注点扩展关联",
        )
    elif relation_type == "maps_to_standard":
        meaning = "按返回的关注点映射关系对应控制项"
    elif relation_label:
        meaning = relation_label
    else:
        meaning = "关联关系已返回，范围未提供"
    if relation_label and relation_label not in meaning:
        meaning += f"（{relation_label}）"
    return meaning


def _path_evidence(
    item: Mapping[str, Any], focuses: Sequence[Mapping[str, Any]]
) -> dict[str, Any]:
    path: dict[str, Any] = {
        "relation_ref": _text(item.get("relation_ref")),
        "relation_type": _text(item.get("relation_type")),
        "direction": _text(item.get("direction")),
        "relation_owner": _text(item.get("relation_owner")),
        "confidence": _text(item.get("confidence")),
        "relation_scope": _text(item.get("relation_scope")) or "direct",
        "via_focus_refs": [
            _text(focus.get("canonical_ref"))
            for focus in focuses
            if _text(focus.get("canonical_ref"))
        ],
    }
    for field in (
        "relation_label",
        "mapping_paths",
        "business_metadata",
        "binding_type",
        "ordinal",
        "original_control_id",
    ):
        value = item.get(field)
        if value not in (None, "", [], {}):
            path[field] = value
    return path


def project_business_relations(
    relation_items: Sequence[Mapping[str, Any]],
    *,
    query_anchor: Mapping[str, Any],
    knowledge_version: str,
) -> dict[str, Any]:
    """Group relation rows by object identity before a caller applies page limits."""

    anchor_ref = _text(query_anchor.get("canonical_ref"))
    anchor_name = _object_label(query_anchor) or anchor_ref or "当前查询对象"
    version = _text(knowledge_version)
    groups: dict[tuple[str, str, str], dict[str, Any]] = {}
    definitions: dict[tuple[str, str, str, str], dict[str, Any]] = {}

    def add_definition(value: Mapping[str, Any]) -> None:
        canonical_ref = _text(value.get("canonical_ref"))
        object_type = _text(value.get("object_type"))
        code = _text(value.get("code"))
        name = _object_label(value)
        definition = _text(value.get("definition"))
        if not (canonical_ref or code or name or definition):
            return
        identity = (canonical_ref, object_type, code, name)
        existing = definitions.get(identity)
        if existing is None:
            definitions[identity] = {
                "canonical_ref": canonical_ref or None,
                "object_type": object_type or None,
                "code": code or None,
                "name": name or None,
                "definition": definition,
            }
        elif definition and not existing["definition"]:
            existing["definition"] = definition

    add_definition(query_anchor)
    for item in relation_items:
        related = item.get("related_object")
        if not isinstance(related, Mapping):
            continue
        canonical_ref = _text(related.get("canonical_ref"))
        relation_ref = _text(item.get("relation_ref"))
        object_identity = canonical_ref or f"relation:{relation_ref}"
        identity = (object_identity, anchor_ref, version)
        object_type = _text(related.get("object_type"))
        code = _text(related.get("code"))
        name = _object_label(related)
        category = business_category(object_type)
        group = groups.get(identity)
        if group is None:
            group = {
                "canonical_ref": canonical_ref or None,
                "object_type": object_type or None,
                "code": code or None,
                "name": name or "未提供",
                "category": category,
                "associations": {},
                "_related_sort_key": json.dumps(
                    [object_identity, anchor_ref, version],
                    ensure_ascii=False,
                    separators=(",", ":"),
                ),
                "_definition_refs": set(),
            }
            groups[identity] = group
        elif not group["code"] and code:
            group["code"] = code
        if group["name"] == "未提供" and name:
            group["name"] = name

        add_definition(
            {
                "canonical_ref": canonical_ref,
                "object_type": object_type,
                "code": code,
                "name": name,
                "definition": related.get("definition"),
            }
        )
        if canonical_ref:
            group["_definition_refs"].add(canonical_ref)

        focuses = _focus_objects(item)
        for focus in focuses:
            add_definition(focus)
            focus_ref = _text(focus.get("canonical_ref"))
            if focus_ref:
                group["_definition_refs"].add(focus_ref)
        focus_refs = tuple(
            _text(focus.get("canonical_ref"))
            for focus in focuses
            if _text(focus.get("canonical_ref"))
        )
        focus_codes = tuple(
            str(code_value).strip()
            for code_value in item.get("focus_codes", [])
            if str(code_value).strip()
        ) if isinstance(item.get("focus_codes"), list) else ()
        meaning = _meaning(
            item,
            anchor_name=anchor_name,
            has_focus=bool(focuses or focus_codes),
        )
        relation_type = _text(item.get("relation_type"))
        relation_scope = _text(item.get("relation_scope")) or "direct"
        relation_label = _text(item.get("relation_label"))
        direction = _text(item.get("direction"))
        association_identity = (
            relation_type,
            relation_label,
            relation_scope,
            direction,
            meaning,
            focus_refs,
            focus_codes,
        )
        association = group["associations"].get(association_identity)
        if association is None:
            association = {
                "relation_type": relation_type,
                "relation_scope": relation_scope,
                "direction": direction,
                "meaning": meaning,
                "focus_refs": list(focus_refs),
                "focus_codes": list(focus_codes),
                "paths": [],
            }
            if relation_label:
                association["relation_label"] = relation_label
            group["associations"][association_identity] = association
        association["paths"].append(_path_evidence(item, focuses))

    projected_items: list[dict[str, Any]] = []
    for group in groups.values():
        associations = list(group.pop("associations").values())
        associations.sort(
            key=lambda value: (
                value["relation_type"],
                value["relation_scope"],
                value["direction"],
                value["meaning"],
                tuple(value["focus_refs"]),
                tuple(value["focus_codes"]),
            )
        )
        group["associations"] = associations
        group["relationship_path_count"] = sum(
            len(association["paths"]) for association in associations
        )
        projected_items.append(group)
    projected_items.sort(key=lambda item: item["_related_sort_key"])

    category_object_counts: Counter[str] = Counter()
    category_path_counts: Counter[str] = Counter()
    for item in projected_items:
        category = str(item["category"])
        category_object_counts[category] += 1
        category_path_counts[category] += int(item["relationship_path_count"])
    category_counts = [
        {
            "category": category,
            "object_count": category_object_counts[category],
            "relationship_path_count": category_path_counts[category],
        }
        for category in sorted(category_object_counts)
    ]

    return {
        "items": projected_items,
        "definitions": [
            definitions[key]
            for key in sorted(definitions, key=lambda value: value)
        ],
        "business_object_count": len(projected_items),
        "relationship_path_count": len(relation_items),
        "category_counts": category_counts,
    }


def page_business_relations(
    projection: Mapping[str, Any], *, after_ref: str, limit: int
) -> dict[str, Any]:
    """Select one object page while retaining page-local definitions and path counts."""

    all_items = projection.get("items")
    if not isinstance(all_items, list):
        all_items = []
    eligible = [
        item
        for item in all_items
        if isinstance(item, Mapping)
        and str(item.get("_related_sort_key", "")) > after_ref
    ]
    selected = eligible[:limit]
    selected_items: list[dict[str, Any]] = []
    definition_refs: set[str] = set()
    returned_path_count = 0
    for item in selected:
        projected = {
            key: value
            for key, value in item.items()
            if not key.startswith("_")
        }
        selected_items.append(projected)
        returned_path_count += int(projected.get("relationship_path_count", 0))
        if item.get("canonical_ref"):
            definition_refs.add(str(item["canonical_ref"]))
        definition_refs.update(
            str(focus_ref)
            for association in item.get("associations", [])
            for focus_ref in association.get("focus_refs", [])
            if focus_ref
        )
    definitions = [
        definition
        for definition in projection.get("definitions", [])
        if isinstance(definition, Mapping)
        and str(definition.get("canonical_ref") or "") in definition_refs
    ]
    return {
        "items": selected_items,
        "definitions": definitions,
        "business_object_count": int(projection.get("business_object_count", 0)),
        "returned_object_count": len(selected_items),
        "relationship_path_count": int(
            projection.get("relationship_path_count", 0)
        ),
        "returned_path_count": returned_path_count,
        "category_counts": list(projection.get("category_counts", [])),
        "has_more": len(eligible) > len(selected_items),
        "last_sort_key": (
            str(selected[-1].get("_related_sort_key", "")) if selected else ""
        ),
    }


def render_business_table(
    items: Sequence[Mapping[str, Any]],
    definitions: Sequence[Mapping[str, Any]],
) -> str:
    """Render the business view as the native content's three-column table."""

    definitions_by_ref = {
        str(item.get("canonical_ref")): item
        for item in definitions
        if item.get("canonical_ref")
    }

    def cell(value: Any) -> str:
        return (
            str(value or "未提供")
            .replace("|", r"\|")
            .replace("\r\n", "<br>")
            .replace("\n", "<br>")
            .replace("`", r"\`")
        )

    rows = ["| 类别 | 对象 | 对应关注点及关联含义 |", "| --- | --- | --- |"]
    for item in items:
        meaning_groups: dict[str, dict[str, Any]] = {}
        for association in item.get("associations", []):
            focus_labels: list[str] = []
            for focus_ref in association.get("focus_refs", []):
                focus = definitions_by_ref.get(str(focus_ref), {})
                label = _object_label(focus) or _text(focus.get("canonical_ref"))
                if label and label not in focus_labels:
                    focus_labels.append(label)
            focus_labels.extend(
                code for code in association.get("focus_codes", [])
                if code not in focus_labels
            )
            meaning = str(association.get("meaning") or "关联关系已返回")
            group = meaning_groups.setdefault(
                meaning, {"focus_labels": [], "unqualified": False}
            )
            group["focus_labels"].extend(
                label
                for label in focus_labels
                if label not in group["focus_labels"]
            )
            if not focus_labels:
                group["unqualified"] = True
        associations: list[str] = []
        for meaning, group in meaning_groups.items():
            focus_labels = group["focus_labels"]
            if focus_labels:
                associations.append(f"{'、'.join(focus_labels)}：{meaning}")
            if group["unqualified"] or not focus_labels:
                associations.append(meaning)
        association_text = "；".join(associations) or "关联关系已返回"
        rows.append(
            "| "
            + " | ".join(
                cell(value)
                for value in (
                    item.get("category"),
                    item.get("name"),
                    association_text,
                )
            )
            + " |"
        )
    return "\n".join(rows)
