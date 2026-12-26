#!/usr/bin/env python3
"""Focused V1.6 rubric, range, seed, and exchange behavior checks."""

from __future__ import annotations

import copy
import json
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from sapd_wiki.maturity import (  # noqa: E402
    ELEMENT_KEYS,
    _custom_generic_rubric_entries_for_item,
    _legacy_export_maturity_score_exchange,
    _legacy_import_maturity_score_exchange,
    build_maturity_workspace,
    calculate_maturity_assessment,
    validate_maturity_template,
)
from sapd_wiki.maturity_workspace import _resolve_criteria  # noqa: E402
from sapd_wiki.maturity_v16_rubric import (  # noqa: E402
    CAPABILITY_RANGES,
    CAPABILITY_RUBRICS,
    MATURITY_V16_CAPABILITY_COUNT,
    MATURITY_V16_CRITERIA_CELL_COUNT,
    MATURITY_V16_LEVEL_ROW_COUNT,
    MATURITY_V16_RUBRIC_VERSION,
)


def require(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def main() -> int:
    workbench = json.loads((ROOT / "frontend/capability-browser/public/data/capability-workbench.json").read_text(encoding="utf-8"))
    workspace = build_maturity_workspace(workbench)
    template = workspace["template"]
    require(
        (len(CAPABILITY_RUBRICS), sum(len(item["allowedLevels"]) for item in CAPABILITY_RUBRICS.values()), sum(len(item["allowedLevels"]) * len(ELEMENT_KEYS) for item in CAPABILITY_RUBRICS.values()))
        == (MATURITY_V16_CAPABILITY_COUNT, MATURITY_V16_LEVEL_ROW_COUNT, MATURITY_V16_CRITERIA_CELL_COUNT),
        "V1.6 static resource counts must remain 32/158/632",
    )
    require(validate_maturity_template(template)["valid"], "V1.6 standard template must validate")
    require(template.get("capabilityRubricVersion") == MATURITY_V16_RUBRIC_VERSION, "standard template must identify the V1.6 rubric resource")

    capabilities = {item["id"]: item for item in template["capabilities"]}
    for capability in template["capabilities"]:
        code = capability["code"]
        source = CAPABILITY_RUBRICS[code]
        require(capability["allowedLevels"] == list(source["allowedLevels"]), f"{code} range must come from V1.6")
        entries = {(entry["level"], entry["dimensionCode"]): entry for entry in capability["rubricEntries"]}
        for level in source["allowedLevels"]:
            for dimension in ELEMENT_KEYS:
                expected = source["levels"][level][dimension]
                require(entries[(level, dimension)]["criteria"] == expected, f"{code} {level} {dimension} criteria mismatch")
                require(entries[(level, dimension)]["sourceType"] == "CAPABILITY_V1_6", f"{code} must identify the dedicated source")

    for item in template["scoreItems"]:
        capability = capabilities[item["capabilityId"]]
        expected_count = len(capability["allowedLevels"]) * len(ELEMENT_KEYS)
        require(item["allowedLevels"] == capability["allowedLevels"], f"{item['id']} must inherit the capability range")
        require(len(item.get("assessmentRubricEntries", [])) == expected_count, f"{item['id']} must carry complete V1.6 criteria")
        require(len(item.get("rubricEntries", [])) == expected_count, f"{item['id']} generic compatibility entries must respect the range")
        require(all(entry.get("sourceType") == "CAPABILITY_V1_6" for entry in item["assessmentRubricEntries"]), f"{item['id']} dedicated criteria source is missing")

    project_details = workspace["projectDetails"]
    require(set(project_details) == {"demo-project-001", "demo-project-002"}, "only the two V1.6 controlled seeds may be created")
    tof_capability = next(item for item in template["capabilities"] if item["code"] == "T-OF.AT")
    require(tof_capability["allowedLevels"] == ["L3", "L4", "L5"], "T-OF.AT must be restricted to L3-L5")
    for project_id, detail in project_details.items():
        tof_items = [item for item in template["scoreItems"] if item["capabilityId"] == tof_capability["id"]]
        entries = {entry["scoreItemId"]: entry for entry in detail["scoreEntries"]}
        tof_entries = [entries[item["id"]] for item in tof_items]
        if project_id == "demo-project-001":
            require(all(entry.get("isApplicable") is True for entry in tof_entries), "in-progress seed must cover the applicable T-OF branch")
            require(all(value in {"L3", "L4", "L5"} for entry in tof_entries for value in entry["elements"].values()), "applicable T-OF scores must stay in L3-L5")
        else:
            require(all(entry.get("isApplicable") is False for entry in tof_entries), "completed seed must cover the T-OF N/A branch")
            require(detail["result"]["summary"]["statisticsReady"] is True, "completed seed must expose ready results")
        require(detail["result"]["summary"].get("targetBelowCurrentCount") == 0, "controlled seeds must not use artificial target conflicts")

    # The backend must reject a score outside the inherited range and a target below a dimension current value.
    target_detail = copy.deepcopy(project_details["demo-project-001"])
    regular_item = next(item for item in template["scoreItems"] if item["capabilityId"] != tof_capability["id"])
    regular_entry = next(entry for entry in target_detail["scoreEntries"] if entry["scoreItemId"] == regular_item["id"] and entry.get("isApplicable") is not False)
    regular_entry["elements"] = {key: "L3" for key in ELEMENT_KEYS}
    regular_entry["targetElements"] = {key: "L2" for key in ELEMENT_KEYS}
    regular_entry["targetLevel"] = "L2"
    result = calculate_maturity_assessment(target_detail)
    result_item = next(item for item in result["scoreItemResults"] if item["id"] == regular_item["id"])
    require(result_item["targetBelowCurrent"] is True and result_item["isComplete"] is False, "target must not be below current even when the old weighted target field is present")

    range_detail = copy.deepcopy(project_details["demo-project-001"])
    tof_item = next(item for item in template["scoreItems"] if item["capabilityId"] == tof_capability["id"])
    tof_entry = next(entry for entry in range_detail["scoreEntries"] if entry["scoreItemId"] == tof_item["id"])
    tof_entry["elements"] = {key: "L2" for key in ELEMENT_KEYS}
    tof_entry["targetLevel"] = "L3"
    range_result = calculate_maturity_assessment(range_detail)
    range_item = next(item for item in range_result["scoreItemResults"] if item["id"] == tof_item["id"])
    require(range_item["status"] == "invalid_range" and range_item["currentIndex"] is None and range_item["rangeViolations"], "out-of-range T-OF scores must be blocked rather than reinterpreted")

    # A moved score item must resolve the current template capability owner in
    # both directions, even when its original source item still carries the
    # other capability's metadata.
    moved_to_tof = copy.deepcopy(project_details["demo-project-001"])
    moved_to_tof["template"] = copy.deepcopy(template)
    moved_regular_item = next(item for item in moved_to_tof["template"]["scoreItems"] if item["capabilityId"] != tof_capability["id"])
    def move_focus(candidate, source_item, destination):
        # An item cannot move to a different L2 while its focus and siblings stay behind.
        focus_id = source_item["focusId"]
        for cap in candidate["capabilities"]:
            if focus_id in cap["focusIds"]:
                cap["focusIds"].remove(focus_id)
            if cap["id"] == destination["id"]:
                cap["focusIds"].append(focus_id)
        next(f for f in candidate["focuses"] if f["id"] == focus_id)["capabilityId"] = destination["id"]
        for point in candidate["scoreItems"]:
            if point["focusId"] == focus_id:
                point["capabilityId"] = destination["id"]
        candidate.update(type="custom", status="validated")
        _resolve_criteria(candidate, template)
        require(source_item["rubricSourceType"] == "CUSTOM_GENERIC_FALLBACK", "moved focus must use generic criteria")

    broken = copy.deepcopy(template)
    broken["scoreItems"][0]["capabilityId"] = tof_capability["id"]
    require(any(e["code"] == "score_item_parent_invalid" for e in validate_maturity_template(broken)["errors"]),
            "misaligned point owner must be rejected")
    move_focus(moved_to_tof["template"], moved_regular_item, tof_capability)
    moved_regular_entry = next(entry for entry in moved_to_tof["scoreEntries"] if entry["scoreItemId"] == moved_regular_item["id"])
    moved_regular_entry["elements"] = {key: "L2" for key in ELEMENT_KEYS}
    moved_regular_entry["targetElements"] = {key: "L3" for key in ELEMENT_KEYS}
    moved_regular_entry["targetLevel"] = "L3"
    moved_to_tof_result = calculate_maturity_assessment(moved_to_tof)
    moved_to_tof_item = next(item for item in moved_to_tof_result["scoreItemResults"] if item["id"] == moved_regular_item["id"])
    require(moved_to_tof_item["status"] == "invalid_range" and set(moved_to_tof_item["rangeViolations"][0]["allowedLevels"]) == {"L3", "L4", "L5"}, "moving a regular item to T-OF must use the current L3-L5 owner range")

    moved_to_regular = copy.deepcopy(project_details["demo-project-001"])
    moved_to_regular["template"] = copy.deepcopy(template)
    moved_tof_item = next(item for item in moved_to_regular["template"]["scoreItems"] if item["capabilityId"] == tof_capability["id"])
    regular_capability = next(item for item in moved_to_regular["template"]["capabilities"] if item["id"] != tof_capability["id"])
    move_focus(moved_to_regular["template"], moved_tof_item, regular_capability)
    moved_tof_entry = next(entry for entry in moved_to_regular["scoreEntries"] if entry["scoreItemId"] == moved_tof_item["id"])
    moved_tof_entry["elements"] = {key: "L2" for key in ELEMENT_KEYS}
    moved_tof_entry["targetElements"] = {key: "L3" for key in ELEMENT_KEYS}
    moved_tof_entry["targetLevel"] = "L3"
    moved_to_regular_result = calculate_maturity_assessment(moved_to_regular)
    moved_to_regular_result_item = next(item for item in moved_to_regular_result["scoreItemResults"] if item["id"] == moved_tof_item["id"])
    require(not moved_to_regular_result_item["rangeViolations"] and moved_to_regular_result_item["currentIndex"] == 2.0, "moving a T-OF item to a regular capability must restore the current L1-L5 owner range")

    # JSON exchange must carry the dedicated reference and restore it without changing scores.
    completed = project_details["demo-project-002"]
    json_export = _legacy_export_maturity_score_exchange({"project": completed["project"], "template": completed["template"], "scoreEntries": completed["scoreEntries"]})
    require(json_export["ok"], "JSON score exchange export must succeed")
    exchange_package = json_export["package"]
    first_assessment_item = exchange_package["assessmentItems"][0]
    require(first_assessment_item["assessmentRubricEntries"], "JSON assessment item must carry V1.6 criteria")
    require(exchange_package["rubricReference"]["capabilityRubricVersion"] == MATURITY_V16_RUBRIC_VERSION, "JSON rubric reference must identify V1.6")
    json_import = _legacy_import_maturity_score_exchange({"project": completed["project"], "template": completed["template"], "scoreEntries": [], "exchange": exchange_package})
    require(json_import["ok"] and len(json_import["scoreEntries"]) == len(completed["scoreEntries"]), "JSON score exchange must restore every score entry")

    # Unknown custom objects retain the pre-existing generic fallback and do not claim a standard V1.6 rubric.
    custom_item_id = "custom-score-1"
    custom_template = {
        "id": "custom-v16-fallback",
        "snapshotId": "custom-v16-fallback-snapshot",
        "name": "自定义通用对象",
        "version": "V2.1",
        "type": "custom",
        "status": "validated",
        "readOnly": False,
        "structureMutable": True,
        "weightMutable": True,
        "categories": [{"id": "custom-l1", "code": "C1", "name": "自定义分类", "level": 2, "capabilityLevel": "L1", "parentId": None, "weight": 1, "includedInOverall": True}],
        "capabilities": [{"id": "custom-cap", "code": "CUSTOM", "name": "自定义能力", "capabilityLevel": "L2", "categoryId": "custom-l1", "weight": 1, "included": True, "focusIds": ["custom-focus"]}],
        "focuses": [{"id": "custom-focus", "code": "C1-01", "name": "自定义关注点", "capabilityId": "custom-cap", "weight": 1, "included": True, "itemType": "FOCUS", "scoreItemIds": [custom_item_id]}],
        "services": [],
        "scopes": [],
        "focusServiceMappings": [],
        "scoreItems": [{"id": custom_item_id, "itemType": "FOCUS", "capabilityId": "custom-cap", "focusId": "custom-focus", "weight": 1, "required": True, "elementWeights": {key: 0.25 for key in ELEMENT_KEYS}, "rubricEntries": _custom_generic_rubric_entries_for_item(custom_item_id)}],
        "criticalRules": [],
        "elementWeights": {key: 0.25 for key in ELEMENT_KEYS},
        "rubricVersion": "sapd-maturity-custom-generic-rubric-v3-2026-07-30",
    }
    require(validate_maturity_template(custom_template)["valid"], "unknown custom object must remain valid under the generic fallback")
    custom_result = calculate_maturity_assessment({"project": {"id": "custom-project", "name": "custom", "status": "scoring"}, "template": custom_template, "scoreEntries": [{"scoreItemId": custom_item_id, "isApplicable": True, "elements": {key: "L2" for key in ELEMENT_KEYS}, "targetElements": {key: "L3" for key in ELEMENT_KEYS}, "targetLevel": "L3"}]})
    custom_item_result = custom_result["scoreItemResults"][0]
    require(custom_item_result["rubricSourceType"] == "GENERIC_FALLBACK" and not custom_item_result.get("rangeViolations"), "unknown custom object must not claim the standard V1.6 authority")

    print(json.dumps({"result": "pass", "checks": "v1.6-rubric-range-seed-json-custom", "capabilities": len(template["capabilities"]), "scoreItems": len(template["scoreItems"]), "seeds": sorted(project_details)}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
