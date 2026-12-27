#!/usr/bin/env python3
from __future__ import annotations

import copy
import base64
import json
import os
from unittest.mock import patch
import sys
import tempfile
from io import BytesIO
from pathlib import Path

from openpyxl import load_workbook


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from sapd_wiki.maturity import (  # noqa: E402
    build_maturity_workspace,
    calculate_maturity_assessment,
    create_maturity_report_snapshot,
    export_maturity_score_exchange,
    export_maturity_template_exchange,
    import_maturity_score_exchange,
    import_maturity_template_exchange,
    validate_maturity_template,
    _radar_capability_is_applicable,
)
from sapd_wiki import api_server as maturity_api  # noqa: E402


DIMENSIONS = ("organization", "process", "tool", "data")


def require(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def read_exchange_workbook(package: dict):
    return load_workbook(BytesIO(base64.b64decode(package["workbookBase64"])), data_only=False)


def mutate_exchange_workbook(package: dict, mutation) -> dict:
    workbook = read_exchange_workbook(package)
    mutation(workbook)
    output = BytesIO()
    workbook.save(output)
    changed = copy.deepcopy(package)
    changed["workbookBase64"] = base64.b64encode(output.getvalue()).decode("ascii")
    return changed


def scored_entry(item_id: str, levels: tuple[str, str, str, str] = ("L1", "L2", "L3", "L4"), *, target: str = "L4", evidence: str = "E0") -> dict:
    return {
        "scoreItemId": item_id,
        "isApplicable": True,
        "elements": dict(zip(DIMENSIONS, levels, strict=True)),
        "reviewElements": {},
        "targetLevel": target,
        "targetReason": "基于风险、业务重要性与实施可行性的人工建议。",
        "targetConfirmed": True,
        "evidenceLevel": evidence,
        "evidenceSummary": "契约审计证据" if evidence != "E0" else "",
        "note": "",
        "naReason": "",
        "status": "scored",
    }


def not_applicable_entry(item_id: str, reason: str = "该对象不适用于本次企业组织评估。") -> dict:
    return {
        "scoreItemId": item_id,
        "isApplicable": False,
        "elements": {},
        "reviewElements": {},
        "targetLevel": None,
        "targetReason": "",
        "targetConfirmed": False,
        "evidenceLevel": "E0",
        "evidenceSummary": "",
        "note": "",
        "naReason": reason,
        "status": "not_applicable",
    }


def minimal_template() -> dict:
    return {
        "id": "maturity-v2.1-minimal",
        "snapshotId": "maturity-v2.1-minimal-snapshot",
        "knowledgeSnapshotId": "knowledge-v2.1-test",
        "name": "V2.1 四维评分审计模板",
        "version": "V2.1",
        "type": "custom",
        "status": "validated",
        "readOnly": False,
        "structureMutable": True,
        "weightMutable": True,
        "categories": [{"id": "l1-1", "code": "L1-A", "name": "顶级能力 L1", "level": 2, "capabilityLevel": "L1", "parentId": None, "weight": 1, "includedInOverall": True, "sourceType": "CUSTOM", "changeAction": "ADDED"}],
        "capabilities": [{"id": "capability-1", "code": "C1.1", "name": "能力 L2", "capabilityLevel": "L2", "categoryId": "l1-1", "topCategoryId": None, "weight": 1, "included": True, "isCustom": True, "sourceType": "CUSTOM", "changeAction": "ADDED", "businessImportance": 3, "riskUrgency": 3, "focusIds": ["focus-1"]}],
        "focuses": [{"id": "focus-1", "code": "C1.1-01", "name": "关注点", "capabilityId": "capability-1", "weight": 1, "included": True, "isCustom": True, "sourceType": "CUSTOM", "changeAction": "ADDED", "itemType": "FOCUS", "serviceMappingIds": [], "platformEvidenceServiceIds": [], "scoreItemIds": ["score-1"]}],
        "services": [],
        "scopes": [{"id": "scope:ALL", "code": "ALL", "name": "全部作用域", "sourceType": "DICTIONARY"}],
        "focusServiceMappings": [],
        "scoreItems": [{"id": "score-1", "itemType": "FOCUS", "capabilityId": "capability-1", "focusId": "focus-1", "serviceId": None, "scopeCode": None, "scopeName": None, "weight": 1, "required": True, "sourceType": "CUSTOM", "elementWeights": {key: 0.25 for key in DIMENSIONS}}],
        "criticalRules": [],
        "elementWeights": {key: 0.25 for key in DIMENSIONS},
    }


def main() -> int:
    workbench = read_json(ROOT / "frontend" / "capability-browser" / "public" / "data" / "capability-workbench.json")
    workspace = build_maturity_workspace(workbench)
    delivery_workspace = build_maturity_workspace(workbench, project_profile="delivery")
    for runtime_label, expected_profile in (("web", "development"), ("bundle", "delivery")):
        with tempfile.TemporaryDirectory() as directory, patch.dict(os.environ, SAPD_MATURITY_WORKSPACE_DIR=directory), \
             patch.object(maturity_api, "RUNTIME_LABEL", runtime_label), patch.object(maturity_api, "read_data_package", return_value=workbench):
            actual = maturity_api.maturity_workspace_response()
            require(actual["projectProfile"] == expected_profile and set(actual["projectDetails"]) == {"demo-project-001", "demo-project-002"}
                    and all(d["project"]["readOnly"] and d["project"]["fixedExample"] for d in actual["projectDetails"].values()),
                    f"{runtime_label} must expose the two immutable original examples through the shared workspace")
            require(actual["summary"]["total"] == 0, "fixed examples must not increase ordinary-project counts")
    base = workspace["template"]
    expected_stats = {"topCategories": 3, "domains": 10, "capabilities": 32, "focuses": 91, "services": 160, "serviceMappings": 160, "platformEvidenceReferences": 6, "serviceItems": 154, "focusItems": 31, "scoreItems": 185}
    require(workspace["mode"] == "controlled_demo" and workspace["persistence"] == "browser_local_only", "V2.1 must stay a browser-local controlled demo")
    require(base["version"] == "V2.1" and base["readOnly"] is True and base["structureMutable"] is False and base["weightMutable"] is False, "fixed template must identify V2.1 and lock structure and weights")
    require(base["name"] == "SAPD标准能力成熟度模板", "the default template must expose its canonical SAPD maturity name")
    require(base["stats"] == expected_stats, f"unexpected V2.1 stats: {base['stats']}")
    require(validate_maturity_template(base)["valid"], "V2.1 fixed template must validate")
    require(
        all(item.get("description", "").strip() for item in base["categories"])
        and all(item.get("description", "").strip() for item in base["capabilities"])
        and all(item.get("description", "").strip() for item in base["focuses"]),
        "standard categories, capabilities and focuses must project their knowledge definitions into the maturity template",
    )
    definition_changed = copy.deepcopy(base)
    definition_changed["focuses"][0]["description"] = "契约审计：模板内定义修改"
    definition_validation = validate_maturity_template(definition_changed)
    require(
        definition_validation["valid"]
        and definition_validation["snapshotId"] != validate_maturity_template(base)["snapshotId"],
        "a template-local definition edit must participate in validation identity without mutating the standard baseline",
    )
    duplicate_identity = copy.deepcopy(base)
    duplicate_identity["focuses"][1]["name"] = duplicate_identity["focuses"][0]["name"]
    duplicate_identity["services"][1]["code"] = duplicate_identity["services"][0]["code"].lower()
    duplicate_identity_errors = validate_maturity_template(duplicate_identity)["errors"]
    require(
        any(error["code"] == "duplicate_name" and error.get("field") == "name" for error in duplicate_identity_errors)
        and any(error["code"] == "duplicate_code" and error.get("field") == "code" for error in duplicate_identity_errors),
        "template validation must reject case-insensitive duplicate node names and codes",
    )
    require(
        all(
            len(item.get("rubricEntries", [])) == len(item.get("allowedLevels", [])) * len(DIMENSIONS)
            and len(item.get("assessmentRubricEntries", [])) == len(item.get("allowedLevels", [])) * len(DIMENSIONS)
            and all(entry.get("sourceType") == "CAPABILITY_V1_6" for entry in item.get("assessmentRubricEntries", []))
            for item in base["scoreItems"]
        ),
        "standard score items must expose the inherited range and the V1.6 capability rubric without retaining out-of-range levels",
    )
    require(all("scopeCodes" not in detail["project"] for detail in workspace["projectDetails"].values()), "projects must not carry project scope selections")
    require(all(detail["project"].get("assessmentObjectType") == "ENTERPRISE_ORGANIZATION" for detail in workspace["projectDetails"].values()), "assessment object must be the enterprise organization")
    require(workspace.get("projectProfile") == "development" and set(workspace["projectDetails"]) == {"demo-project-001", "demo-project-002"}, "the development workspace must expose exactly the two V1.6 controlled test projects")
    require(delivery_workspace.get("projectProfile") == "delivery" and set(delivery_workspace["projectDetails"]) == {"demo-project-001", "demo-project-002"}, "the delivery workspace must package exactly one in-progress and one completed test case")
    group_demo = workspace["projectDetails"]["demo-project-001"]
    completed_demo = workspace["projectDetails"]["demo-project-002"]
    require(
        group_demo["project"].get("controlledDemoRevision") == "v1.6-two-fixed-seeds-20260919-r2-in-progress"
        and group_demo["project"].get("status") == "scoring"
        and group_demo["result"]["summary"].get("statisticsReady") is False
        and group_demo["result"]["summary"].get("targetBelowCurrentCount") == 0
        and "V1.6 固定模板测试" in group_demo["project"].get("name", ""),
        "the in-progress V1.6 test case must remain incomplete without an artificial target conflict",
    )
    require(
        completed_demo["project"].get("controlledDemoRevision") == "v1.6-two-fixed-seeds-20260919-r2-completed"
        and completed_demo["project"].get("status") == "completed"
        and completed_demo["result"]["summary"].get("statisticsReady") is True
        and completed_demo["result"]["summary"].get("completionRate") == 100
        and "V1.6 固定模板测试" in completed_demo["project"].get("name", ""),
        "the completed test case must be formally complete",
    )

    capability_by_id = {item["id"]: item for item in base["capabilities"]}
    focus_by_id = {item["id"]: item for item in base["focuses"]}
    mapping_by_focus: dict[str, list[dict]] = {}
    for mapping in base["focusServiceMappings"]:
        mapping_by_focus.setdefault(mapping["focusId"], []).append(mapping)
    for focus in base["focuses"]:
        capability = capability_by_id[focus["capabilityId"]]
        rows = [item for item in base["scoreItems"] if item["focusId"] == focus["id"]]
        mappings = mapping_by_focus.get(focus["id"], [])
        if capability["code"].startswith("T-") and mappings:
            require(all(item["itemType"] == "SERVICE" and item.get("scopeCode") for item in rows), "technical mappings must generate service points from actual scopes")
            require(len(rows) == sum(1 for item in mappings if item["serviceRole"] == "ASSESSMENT_POINT"), "technical service point count must equal actual assessment mappings")
        if capability["code"].startswith(("G-", "M-")):
            require(len(rows) == 1 and rows[0]["itemType"] == "FOCUS", "governance and management focuses must remain one FOCUS point")
            require(all(item["serviceRole"] == "PLATFORM_EVIDENCE_REFERENCE" for item in mappings), "governance and management services must be platform evidence references")
            require(not any(item.get("serviceId") in {mapping["serviceId"] for mapping in mappings} for item in rows), "platform evidence references must not become score items")

    technical_role_conflict = copy.deepcopy(base)
    technical_mapping = next(
        mapping
        for mapping in technical_role_conflict["focusServiceMappings"]
        if capability_by_id[focus_by_id[mapping["focusId"]]["capabilityId"]]["code"].startswith("T-")
    )
    technical_mapping["serviceRole"] = "PLATFORM_EVIDENCE_REFERENCE"
    require(
        any(error["code"] == "service_role_capability_kind_conflict" for error in validate_maturity_template(technical_role_conflict)["errors"]),
        "T capability services must be rejected when changed to platform references",
    )
    management_role_conflict = copy.deepcopy(base)
    management_mapping = next(
        mapping
        for mapping in management_role_conflict["focusServiceMappings"]
        if capability_by_id[focus_by_id[mapping["focusId"]]["capabilityId"]]["code"].startswith(("G-", "M-"))
    )
    management_mapping["serviceRole"] = "ASSESSMENT_POINT"
    require(
        any(error["code"] == "service_role_capability_kind_conflict" for error in validate_maturity_template(management_role_conflict)["errors"]),
        "G/M capability services must be rejected when changed to assessment points",
    )

    template = minimal_template()
    template["rubricVersion"] = base["rubricVersion"]
    template["scoreItems"][0]["rubricEntries"] = [
        {**entry, "scoreItemId": "score-1"}
        for entry in base["scoreItems"][0]["rubricEntries"]
    ]
    project = {"id": "v2.1-score", "name": "V2.1 评分审计", "organization": "测试企业", "status": "scoring", "assessmentObjectType": "ENTERPRISE_ORGANIZATION", "knowledgeSnapshotId": "knowledge-v2.1-test"}
    direct_level = calculate_maturity_assessment({"project": project, "template": template, "scoreEntries": [{"scoreItemId": "score-1", "isApplicable": True, "selfLevel": "L5", "targetLevel": "L5", "targetReason": "人工建议"}]})
    require(direct_level["summary"]["currentIndex"] is None, "direct current overall level input must be ignored")

    entry = scored_entry("score-1")
    result = calculate_maturity_assessment({"project": project, "template": template, "scoreEntries": [entry]})
    require(result["summary"]["currentIndex"] == 2.5 and result["summary"]["currentLevel"] == "L3", "four dimensions must calculate current maturity")
    require(result["summary"]["targetIndex"] == 4.0 and result["summary"]["targetAchievementRate"] == 62.5, "target must aggregate and calculate achievement rate")
    require(result["summary"]["completionRate"] == 100 and result["summary"]["evidenceCoverage"] == 0, "evidence must be optional and separate from completion")
    require(
        result["summary"]["applicableCapabilityCount"] == 1
        and result["summary"]["completedCapabilityCount"] == 1
        and result["summary"]["applicableFocusCount"] == 1
        and result["summary"]["completedFocusCount"] == 1,
        "project progress summary must expose completed and applicable capability/focus counts",
    )
    require(result["calculationRun"]["algorithmVersion"] == "sapd-maturity-v2.2.0", "calculation run must freeze the per-dimension target algorithm version")
    require(result["scoreItemResults"][0]["targetDimensionResults"] == {key: 4.0 for key in DIMENSIONS}, "legacy target level must expand to all four target dimensions")
    equal_target = scored_entry("score-1", levels=("L1", "L2", "L3", "L4"), target="L4")
    equal_target["targetElements"] = copy.deepcopy(equal_target["elements"])
    equal_target_result = calculate_maturity_assessment({"project": project, "template": template, "scoreEntries": [equal_target]})
    require(
        equal_target_result["scoreItemResults"][0]["targetBelowCurrent"] is False
        and equal_target_result["scoreItemResults"][0]["isComplete"] is True
        and equal_target_result["summary"]["statisticsReady"] is True,
        "target dimensions equal to current dimensions must remain valid and complete",
    )
    varied_target = copy.deepcopy(entry)
    varied_target["targetElements"] = {"organization": "L3", "process": "L4", "tool": "L4", "data": "L5"}
    varied_target["targetDimensionNotes"] = {key: f"{key} 目标说明" for key in DIMENSIONS}
    varied_result = calculate_maturity_assessment({"project": project, "template": template, "scoreEntries": [varied_target]})
    require(varied_result["summary"]["targetIndex"] == 4.0 and varied_result["summary"]["targetDimensionResults"] == {"organization": 3.0, "process": 4.0, "tool": 4.0, "data": 5.0}, "four target dimensions must aggregate with the configured weights")
    incomplete_target = copy.deepcopy(varied_target)
    incomplete_target["targetElements"].pop("data")
    incomplete_result = calculate_maturity_assessment({"project": project, "template": template, "scoreEntries": [incomplete_target]})
    require(incomplete_result["summary"]["completionRate"] == 0 and incomplete_result["scoreItemResults"][0]["targetIndex"] is None, "an explicitly incomplete targetElements object must not fall back to legacy targetLevel")
    with_evidence = calculate_maturity_assessment({"project": project, "template": template, "scoreEntries": [scored_entry("score-1", evidence="E5")]})
    require(with_evidence["summary"]["currentIndex"] == result["summary"]["currentIndex"], "evidence must not change the default maturity score")
    no_reason = copy.deepcopy(entry)
    no_reason["targetReason"] = ""
    no_reason_result = calculate_maturity_assessment({"project": project, "template": template, "scoreEntries": [no_reason]})
    require(
        no_reason_result["summary"]["completionRate"] == 100
        and no_reason_result["scoreItemResults"][0]["isComplete"]
        and no_reason_result["scoreItemResults"][0]["targetConfirmed"],
        "an optional assessment note must not block completion after four dimensions and target level are set",
    )
    conflicting_target = scored_entry("score-1", target="L2")
    conflicting_result = calculate_maturity_assessment({"project": project, "template": template, "scoreEntries": [conflicting_target]})
    locked_formal_result = calculate_maturity_assessment({"project": {**project, "status": "completed"}, "template": template, "scoreEntries": [conflicting_target]})
    require(
        conflicting_result["scoreItemResults"][0]["currentLevel"] == "L3"
        and conflicting_result["scoreItemResults"][0]["minimumTargetLevel"] == "L3"
        and conflicting_result["scoreItemResults"][0]["targetBelowCurrent"] is True
        and conflicting_result["scoreItemResults"][0]["isComplete"] is False,
        "target level below the backend-calculated current level must invalidate the score item",
    )
    require(
        conflicting_result["summary"]["statisticsReady"] is False
        and conflicting_result["summary"]["targetBelowCurrentCount"] == 1
        and conflicting_result["summary"]["notScoredCount"] == 1,
        "a target conflict must block project statistics and completion for active scoring",
    )
    dimension_conflict_entry = scored_entry("score-1", levels=("L4", "L1", "L1", "L1"), target="L3")
    dimension_conflict_entry["targetElements"] = {"organization": "L3", "process": "L3", "tool": "L1", "data": "L1"}
    dimension_conflict_result = calculate_maturity_assessment({"project": project, "template": template, "scoreEntries": [dimension_conflict_entry]})
    require(
        dimension_conflict_result["scoreItemResults"][0]["targetIndex"] >= dimension_conflict_result["scoreItemResults"][0]["currentIndex"]
        and dimension_conflict_result["scoreItemResults"][0]["targetBelowCurrent"] is True
        and dimension_conflict_result["scoreItemResults"][0]["targetDimensionConflicts"][0]["dimension"] == "organization",
        "a same-dimension target regression must block the item even when the weighted target is not below the weighted current result",
    )
    require(
        locked_formal_result["summary"]["statisticsReady"] is True
        and locked_formal_result["summary"]["notScoredCount"] == 0
        and locked_formal_result["scoreItemResults"][0]["targetBelowCurrent"] is False,
        "a locked historical formal snapshot must retain its persisted conclusion after the target-floor rule is introduced",
    )

    exclusion_template = copy.deepcopy(template)
    exclusion_template["capabilities"][0]["focusIds"].append("focus-2")
    second_focus = copy.deepcopy(exclusion_template["focuses"][0])
    second_focus.update({"id": "focus-2", "code": "C1.1-02", "name": "不适用关注点", "scoreItemIds": ["score-2"]})
    exclusion_template["focuses"].append(second_focus)
    second_item = copy.deepcopy(exclusion_template["scoreItems"][0])
    second_item.update({"id": "score-2", "focusId": "focus-2"})
    second_item["rubricEntries"] = [{**rubric, "scoreItemId": "score-2"} for rubric in second_item["rubricEntries"]]
    exclusion_template["scoreItems"].append(second_item)
    exclusion_result = calculate_maturity_assessment({"project": project, "template": exclusion_template, "scoreEntries": [entry, not_applicable_entry("score-2")]})
    optional_na_result = calculate_maturity_assessment({"project": project, "template": exclusion_template, "scoreEntries": [entry, not_applicable_entry("score-2", reason="")]})
    exclusion_capability = exclusion_result["capabilityResults"][0]
    exclusion_category = exclusion_result["categoryResults"][0]
    exclusion_focus = next(item for item in exclusion_result["focusResults"] if item["id"] == "focus-2")
    require(
        exclusion_result["summary"]["applicableItemCount"] == 1
        and exclusion_result["summary"]["notApplicableCount"] == 1
        and exclusion_result["summary"]["completionRate"] == 100
        and exclusion_result["summary"]["currentIndex"] == 2.5,
        "not-applicable focuses must be excluded from the overall score and completion denominator",
    )
    require(
        exclusion_focus["status"] == "not_applicable"
        and exclusion_capability["applicableItemCount"] == 1
        and exclusion_capability["notApplicableItemCount"] == 1
        and exclusion_capability["completionRate"] == 100
        and exclusion_category["completionRate"] == 100,
        "not-applicable focuses must be excluded consistently from capability and category percentages",
    )
    require(
        optional_na_result["summary"]["statisticsReady"] is True
        and optional_na_result["summary"]["invalidNaReasonCount"] == 1
        and optional_na_result["scoreItemResults"][1]["isComplete"] is True,
        "an optional not-applicable reason must remain visible as information without blocking statistics or project completion",
    )

    score_export = export_maturity_score_exchange({"project": project, "template": template, "scoreEntries": [entry]})
    require(score_export["ok"] and score_export["package"]["schemaVersion"] == "maturity-score-exchange-v2.2", "score exchange export must identify the four-dimension target schema")
    score_workbook = read_exchange_workbook(score_export["package"])
    require(score_workbook.sheetnames == ["模板基础信息", "评估模板"], "business XLSX must contain exactly the basic-information and assessment sheets")
    visible_values = " ".join(str(cell.value or "") for sheet in score_workbook.worksheets for row in sheet.iter_rows() for cell in row)
    require(all(token not in visible_values for token in ("模板 ID", "快照 ID", "结构哈希", "客户名称", project["id"])), "business XLSX must not expose developer fields or customer identity")
    require(score_workbook["评估模板"]["I1"].value == "当前状态" and score_workbook["评估模板"]["Q1"].value == "目标状态", "assessment XLSX must expose paired current and target sections")
    require(all(score_workbook["评估模板"].cell(2, column).value == expected for column, expected in ((9, "组织与角色"), (10, "制度与流程"), (11, "平台与工具"), (12, "数据与信息"), (17, "组织与角色"), (18, "制度与流程"), (19, "平台与工具"), (20, "数据与信息"))), "assessment XLSX must expose four current and four target dimensions")
    score_import = import_maturity_score_exchange({"project": project, "template": template, "scoreEntries": [], "exchange": score_export["package"]})
    require(score_import["ok"] and score_import["batch"]["status"] == "success" and len(score_import["scoreEntries"]) == 1, "valid score exchange must import")
    optional_note_exchange = mutate_exchange_workbook(score_export["package"], lambda workbook: setattr(workbook["评估模板"]["U3"], "value", ""))
    optional_note_import = import_maturity_score_exchange({"project": project, "template": template, "scoreEntries": [], "exchange": optional_note_exchange})
    require(optional_note_import["ok"] and optional_note_import["batch"]["status"] == "success", "score exchange import must accept an empty optional assessment note")
    def mark_not_applicable(workbook):
        sheet = workbook["评估模板"]
        sheet["H3"] = "不适用"
    optional_na_exchange = mutate_exchange_workbook(score_export["package"], mark_not_applicable)
    optional_na_import = import_maturity_score_exchange({"project": project, "template": template, "scoreEntries": [], "exchange": optional_na_exchange})
    require(optional_na_import["ok"] and optional_na_import["batch"]["status"] == "success" and optional_na_import["scoreEntries"][0]["status"] == "not_applicable" and optional_na_import["scoreEntries"][0]["elements"] == {} and optional_na_import["scoreEntries"][0]["targetLevel"] is None, "score exchange import must ignore residual scores on a not-applicable row without creating blockers")
    def lower_all_targets(workbook):
        for column in ("Q", "R", "S", "T"):
            workbook["评估模板"][f"{column}3"] = "L2"
    conflicting_exchange = mutate_exchange_workbook(score_export["package"], lower_all_targets)
    conflicting_import = import_maturity_score_exchange({"project": project, "template": template, "scoreEntries": [], "exchange": conflicting_exchange})
    require(
        conflicting_import["batch"]["status"] == "failed"
        and any(error.get("code") == "target_below_current" for error in conflicting_import["rowErrors"]),
        "score exchange import must reject a target below the backend-calculated current level",
    )
    changed_structure = mutate_exchange_workbook(score_export["package"], lambda workbook: setattr(workbook["评估模板"]["E3"], "value", "非法修改结构"))
    rejected = import_maturity_score_exchange({"project": project, "template": template, "scoreEntries": [], "exchange": changed_structure})
    require(not rejected["ok"] and rejected["dataState"] == "invalid_structure", "score import must reject structural changes")

    template_export = export_maturity_template_exchange({"template": template})
    require(template_export["ok"] and template_export["package"]["schemaVersion"] == "maturity-template-exchange-v2.1", "custom template structure must export with V2.1 schema")
    template_workbook = read_exchange_workbook(template_export["package"])
    require(all(template_workbook["评估模板"].cell(3, column).value in {None, ""} for column in range(8, 15)), "template export must leave applicability and every scoring field empty")
    template_import = import_maturity_template_exchange({"exchange": template_export["package"]})
    require(template_import["ok"] and template_import["template"]["id"] != template["id"] and template_import["template"]["type"] == "custom" and template_import["sourceTemplateType"] == "custom", "valid custom business workbook must import as a custom template")
    scored_template_exchange = mutate_exchange_workbook(template_export["package"], lambda workbook: setattr(workbook["评估模板"]["I3"], "value", "L3"))
    scored_template_import = import_maturity_template_exchange({"exchange": scored_template_exchange})
    require(not scored_template_import["ok"] and any(error.get("code") == "template_contains_scores" for error in scored_template_import["rowErrors"]), "template import must reject any workbook containing score data")
    base_template_export = export_maturity_template_exchange({"template": base})
    base_template_import = import_maturity_template_exchange({"exchange": base_template_export["package"]})
    require(base_template_export["ok"] and not base_template_import["ok"] and any(error.get("code") == "standard_template_import_forbidden" for error in base_template_import["rowErrors"]), "standard template workbooks must not be accepted as custom template imports")

    multi_focus = next(item for item in base["focuses"] if len(item.get("scoreItemIds", [])) > 1)
    multi_items = [item for item in base["scoreItems"] if item["focusId"] == multi_focus["id"]]
    inherited_entries = [scored_entry(item["id"], levels=("L2", "L2", "L2", "L2"), target="L4") for item in multi_items]
    inherited_result = calculate_maturity_assessment({"project": project, "template": base, "scoreEntries": inherited_entries})
    inherited_focus = next(item for item in inherited_result["focusResults"] if item["id"] == multi_focus["id"])
    overridden_entries = copy.deepcopy(inherited_entries)
    overridden_entries[0]["elements"] = dict.fromkeys(DIMENSIONS, "L4")
    overridden_result = calculate_maturity_assessment({"project": project, "template": base, "scoreEntries": overridden_entries})
    overridden_focus = next(item for item in overridden_result["focusResults"] if item["id"] == multi_focus["id"])
    require(inherited_focus["currentIndex"] == 2.0 and 2.0 < overridden_focus["currentIndex"] < 4.0, "service overrides must aggregate back to the parent focus instead of preserving the inherited batch value")
    service_exclusion_entries = [scored_entry(multi_items[0]["id"])] + [not_applicable_entry(item["id"]) for item in multi_items[1:]]
    service_exclusion_result = calculate_maturity_assessment({"project": project, "template": base, "scoreEntries": service_exclusion_entries})
    service_exclusion_focus = next(item for item in service_exclusion_result["focusResults"] if item["id"] == multi_focus["id"])
    require(
        service_exclusion_focus["applicableItemCount"] == 1
        and service_exclusion_focus["notApplicableItemCount"] == len(multi_items) - 1
        and service_exclusion_focus["completedItemCount"] == 1
        and service_exclusion_focus["completionRate"] == 100
        and service_exclusion_focus["currentIndex"] == 2.5,
        "not-applicable technical services must not affect their focus score or completion denominator",
    )

    completed = copy.deepcopy(workspace["projectDetails"]["demo-project-002"])
    for completed_entry in completed["scoreEntries"]:
        if completed_entry.get("isApplicable") is not False:
            completed_entry["targetLevel"] = "L5"
    completed_result = calculate_maturity_assessment(completed)
    roadmap_gap = completed_result["gapItems"][0]
    report = create_maturity_report_snapshot({"project": completed["project"], "template": completed["template"], "scoreEntries": completed["scoreEntries"], "narrative": {"executiveSummary": "管理层摘要审计", "keyFindings": "关键发现审计", "managementRecommendations": "管理建议审计", "nextSteps": "下一步审计"}, "improvementRoadmap": [{"capabilityId": roadmap_gap["capabilityId"], "action": "完成高优先级能力整改并复核", "owner": "安全架构组", "resources": "2 人月", "dependencies": "管理层批准预算", "status": "已确认"}]})
    incomplete_report = create_maturity_report_snapshot({"project": group_demo["project"], "template": group_demo["template"], "scoreEntries": group_demo["scoreEntries"]})
    require(incomplete_report.get("ok") is False and incomplete_report.get("dataState") == "assessment_incomplete" and incomplete_report.get("error") == "assessment_must_be_completed_before_report_generation", "in-progress assessment must be rejected before any report artifact is generated")
    require(report["formal"] and set(report["fileNames"]) == {"markdown", "html"} and "json" not in report, "complete V2.1 project must generate only Markdown and HTML formal report outputs")
    report_model = report["reportModel"]
    report_sections = {item["id"]: item for item in report_model["sections"]}
    required_report_sections = {"overall", "narratives", "radars", "hierarchy_statistics", "evaluation", "capability_results", "overall_rankings", "dimension_rankings", "improvement_roadmap", "score_appendix", "traceability"}
    require(report_model["schemaVersion"] == "sapd-maturity-report-model-v3" and set(report_sections) == required_report_sections and report_model["resultVersion"]["resultHash"] == completed_result["calculationRun"]["resultHash"], "report snapshot must expose one versioned, extensible model tied to the exact calculation result")
    require(all(axis.get("target") == completed_result["summary"]["targetDimensionResults"].get(axis.get("id")) for axis in report_sections["radars"]["data"]["dimensionRadar"]["axes"]), "report radar must use actual per-dimension target results")
    expected_radar_capabilities = [item for item in completed_result["capabilityResults"] if _radar_capability_is_applicable(item)]
    require(len(report_sections["radars"]["data"]["capabilityRadar"]["axes"]) == len(expected_radar_capabilities) and len(report_sections["radars"]["data"]["dimensionRadar"]["axes"]) == 4 and {item["code"] for item in report_sections["radars"]["data"]["capabilityRadar"]["groups"]} >= {"T", "G", "M"}, "report model must retain every applicable backend L2 current/target axis plus the overall four-dimension radar")
    report_capability_axes = {item["id"]: item for item in report_sections["radars"]["data"]["capabilityRadar"]["axes"]}
    require(all(report_capability_axes[item["id"]]["current"] == item["currentIndex"] and report_capability_axes[item["id"]]["target"] == item["targetIndex"] and report_capability_axes[item["id"]]["applicableItemCount"] == item["applicableItemCount"] for item in expected_radar_capabilities) and all(item.get("displayLabel") for item in report_capability_axes.values()), "HTML radar axes must preserve every applicable current/target value from the exact calculation result and expose the same compact labels as the report page")
    ordered_l0_ids = [
        item["id"]
        for item in sorted(
            [item for item in completed["template"]["categories"] if item.get("capabilityLevel") == "L0"],
            key=lambda item: (item.get("sortOrder") if isinstance(item.get("sortOrder"), (int, float)) else float("inf"), item.get("code") or item.get("name") or ""),
        )
    ]
    expected_radar_axis_ids = [
        row["id"]
        for category_id in ordered_l0_ids
        for row in completed_result["capabilityResults"]
        if _radar_capability_is_applicable(row)
        if row.get("topCategoryId") == category_id
    ]
    actual_radar_axis_ids = [item["id"] for item in report_sections["radars"]["data"]["capabilityRadar"]["axes"]]
    require(actual_radar_axis_ids == expected_radar_axis_ids, "HTML report and report-page radar must share the template sortOrder axis sequence")
    require(len(report_sections["capability_results"]["data"]) == len(completed_result["capabilityResults"]) and len(report_sections["score_appendix"]["data"]) == len(completed_result["scoreItemResults"]) and len(report_sections["overall_rankings"]["data"]["leading"]) <= 10 and len(report_sections["overall_rankings"]["data"]["improvement"]) <= 10 and all(len(item["leading"]) <= 10 and len(item["improvement"]) <= 10 for item in report_sections["dimension_rankings"]["data"]), "report model must retain complete L2 and score-item tables together with bounded overall and per-dimension Top 10 rankings")
    require({item["key"]: item["label"] for item in report_model["narrativeFields"]} == {"executiveSummary": "评估概况", "keyFindings": "关键发现", "managementRecommendations": "提升建议", "nextSteps": "下一步计划"}, "report narrative fields must preserve API keys while exposing the approved report labels")
    require(all(token in report["markdown"] for token in ("## 成熟度雷达", "## 完整 L2 能力结果", "## 总体 L2 能力 Top 10", "## 四维 L2 能力 Top 10", "## 完整评分明细附录", "管理层摘要审计", "安全架构组")) and all(token in report["html"] for token in ("contenteditable='true'", "<svg class='radar-svg'", "radar-series-current", "radar-series-target", ">体系架构</text>", ">意识培养</text>", "全 L2 能力分组雷达", "总体四维成熟度雷达", "完整 L2 能力结果", "完整评分明细附录", "管理建议审计", "管理层批准预算")) and report["improvementRoadmap"][0]["capabilityId"] == roadmap_gap["capabilityId"], "Markdown and self-contained HTML must consume the same complete model, including visible partial radar series, shared compact labels, editable narratives, both radars, rankings, roadmap and appendix")
    require(all(token in report["html"] for token in ("executive-brief", "maturity-path", "maturity-track__progress", "target-readiness", "decision-focus", "executive-facts", "scorecard-main", "总体四维成熟度雷达", "APPENDIX · PAGE THREE", "第 3 页 · 附录", "评估口径说明", 'field.setAttribute("role", "textbox")')) and "结果哈希" not in report["html"] and "结果哈希" not in report["markdown"] and "报告快照：" not in report["html"] and "报告快照：" not in report["markdown"], "formal report outputs must use the approved management-first executive HTML template with dynamic maturity trajectory, retain the approved appendix and four-dimension radar, and exclude non-business snapshot/hash fields")
    changed_narrative_report = create_maturity_report_snapshot({"project": completed["project"], "template": completed["template"], "scoreEntries": completed["scoreEntries"], "narrative": {"executiveSummary": "另一个评估概况"}})
    changed_result_report = create_maturity_report_snapshot({"project": completed["project"], "template": completed["template"], "scoreEntries": [{**completed["scoreEntries"][0], "elements": dict.fromkeys(DIMENSIONS, "L5")}, *completed["scoreEntries"][1:]], "narrative": {"executiveSummary": "管理层摘要审计"}})
    require(changed_narrative_report["id"] != report["id"] and changed_result_report["id"] != report["id"], "snapshot hash must include the full report model, authored narrative and calculation-result version")
    original_user_db_path = maturity_api.USER_DB_PATH
    try:
        with tempfile.TemporaryDirectory(prefix="sapd-maturity-report-history-") as temporary_root:
            temporary_user_db = Path(temporary_root) / "Runtime" / "data" / "user" / "sapd_wiki_user.sqlite3"
            maturity_api.configure_runtime_paths(user_db=temporary_user_db)
            report_payload = {"project": completed["project"], "operation": "create"}
            first_artifact = maturity_api.persist_maturity_report_artifact(copy.deepcopy(report), report_payload)
            report_payload["operation"] = "update"
            second_artifact = maturity_api.persist_maturity_report_artifact(copy.deepcopy(report), report_payload)
            restored_artifact = maturity_api.load_maturity_report_artifact(
                project_id=completed["project"]["id"],
                artifact_id=first_artifact["persistence"]["artifactId"],
            )
            manifest = json.loads(
                (maturity_api._maturity_project_root(completed["project"]["id"]) / "manifest.json").read_text(encoding="utf-8")
            )
            require(
                first_artifact["persistence"]["artifactId"] != second_artifact["persistence"]["artifactId"]
                and len(manifest["artifacts"]) == 2
                and restored_artifact["html"] == report["html"]
                and restored_artifact["markdown"] == report["markdown"],
                "generated and updated reports must persist as separate recoverable artifacts beside the configured user database",
            )
    finally:
        maturity_api.configure_runtime_paths(user_db=original_user_db_path)

    component = (ROOT / "frontend" / "capability-browser" / "components" / "MaturityAssessmentWorkbench.js").read_text(encoding="utf-8")
    styles = (ROOT / "frontend" / "capability-browser" / "maturity-assessment-workbench.css").read_text(encoding="utf-8")
    native_styles = (ROOT / "frontend" / "capability-browser" / "native-assessment.css").read_text(encoding="utf-8")
    app_shell = (ROOT / "frontend" / "capability-browser" / "components" / "AppShell.js").read_text(encoding="utf-8")
    directory_shell = (ROOT / "frontend" / "capability-browser" / "shared-directory-shell.css").read_text(encoding="utf-8")
    app_js = (ROOT / "frontend" / "capability-browser" / "app.js").read_text(encoding="utf-8")
    maturity_py = (ROOT / "src" / "sapd_wiki" / "maturity.py").read_text(encoding="utf-8")
    api_server_source = (ROOT / "src" / "sapd_wiki" / "api_server.py").read_text(encoding="utf-8")
    bundle_server_source = (ROOT / "scripts" / "run_local_server.py").read_text(encoding="utf-8")
    data_client = (ROOT / "frontend" / "capability-browser" / "dataClient.js").read_text(encoding="utf-8")
    frontend_spec = (ROOT / "frontend" / "design-handoff" / "implementation-specs" / "maturity-assessment-v2-1-complete-frontend-design-2026-07-12.md").read_text(encoding="utf-8")
    global_plan = (ROOT / "frontend" / "design-handoff" / "implementation-specs" / "frontend-global-optimization-plan-2026-07-11.md").read_text(encoding="utf-8")
    default_spec = ROOT.parent.parent / "04_workspace" / "research" / "知识库工程" / "SAPD maturity assesment" / "SAPD_成熟度评估业务设计_V2.1_20260712.md"
    business_spec = Path(os.environ.get("SAPD_MATURITY_BUSINESS_SPEC") or default_spec).read_text(encoding="utf-8")
    report_config = (ROOT / "config" / "maturity" / "report-template-v1.yaml").read_text(encoding="utf-8")
    project_list_block = component.split("function renderProjectList()", 1)[1].split("function renderCompactCategoryBars", 1)[0]
    template_manager_block = component.split("function renderTemplateManager()", 1)[1].split("function normalizedRoute", 1)[0]
    overview_block = component.split("function renderOverviewTab(detail)", 1)[1].split("function renderTemplateTab", 1)[0]
    scoring_block = component.split("function renderScoringTab(detail)", 1)[1].split("function renderScoreRow", 1)[0]
    batch_block = component.split("function renderFocusBatchControls", 1)[1].split("function renderScoreInspector", 1)[0]
    inspector_block = component.split("function renderScoreInspector", 1)[1].split("function rubricRows", 1)[0]
    assessment_details_block = inspector_block.split('class="maturity-v15-assessment-details maturity-v33-target-validation"', 1)[1].split("</section>", 1)[0]
    score_overview_block = component.split("function renderScoreOverview", 1)[1].split("function hierarchyResult", 1)[0]
    l2_summary_block = component.split("function renderL2Summary", 1)[1].split("function renderScoreDirectoryRow", 1)[0]
    element_controls_block = component.split("function renderElementControls", 1)[1].split("function renderReviewTab", 1)[0]
    review_block = component.split("function renderReviewInspector", 1)[1].split("function renderReviewTab", 1)[0]
    review_tab_block = component.split("function renderReviewTab", 1)[1].split("function capabilityRadarGroups", 1)[0]
    result_summary_block = component.split("function renderResultSummary", 1)[1].split("function renderResultDimensionRadar", 1)[0]
    capability_radar_block = component.split("function renderCapabilityRadar", 1)[1].split("function renderAssessmentDistributions", 1)[0]
    project_search_block = component.split("function projectObjectSearchResults", 1)[1].split("function templateStats", 1)[0]
    project_search_data_block = component.split("function projectObjectSearchResults", 1)[1].split("function projectObjectSearchState", 1)[0]
    feedback_block = component.split("function renderFeedback", 1)[1].split("function showToast", 1)[0]
    results_tab_block = component.split("function renderResultsTab", 1)[1].split("function renderInternalAssessmentDetails", 1)[0]
    internal_details_block = component.split("function renderInternalAssessmentDetails", 1)[1].split("function renderGapTable", 1)[0]
    report_tab_block = component.split("function renderReportTab", 1)[1].split("function activeControlLocator", 1)[0]
    complete_assessment_block = component.split("async function completeAssessment", 1)[1].split("function scheduleScoringLanding", 1)[0]
    score_update_block = component.split("function updateScoreEntry", 1)[1].split("function updateFocusEntries", 1)[0]
    display_template_name_block = component.split("function displayTemplateName(detail)", 1)[1].split("function standardProjectTemplateName", 1)[0]
    require("data-create-scope" not in component and "filterTemplateByScopes" not in component and "项目作用域" not in component, "frontend project flow must remove project scope selection and filtering")
    require("评估对象类型" not in component and "ENTERPRISE_ORGANIZATION" in component and "客户所属行业" in component and "企业规模" in component, "project creation must use the V2.1 enterprise customer fields")
    require("标准模板结构只读" in component and "PLATFORM_EVIDENCE_REFERENCE" in component, "fixed-template lock and platform evidence role must be visible")
    require("maturity-v1-scoring-layout" not in component and "maturity-v3-scoring-workspace" in component and "data-maturity-capability-jump" in component, "scoring must use the selected L2/focus/point workspace")
    require('model.activeTab === "scoring" ? ""' not in component and "maturity-v5-project-context" not in component and "maturityShellHeaderActions" in app_shell and all(token in component for token in ("syncMaturityShellHeader", "pageTitle.textContent = detail?.project?.templateWorkspace ? displayTemplateName(detail) : detail ? detail.project.name", "最近更新")) and 'model.activeTab === "report" ? " 评估报告" : ""' not in component, "all concrete maturity project tabs must keep one shared project identity and header geometry without report-only title or description variants")
    require('<header class="maturity-v1-page-header">' not in component and '<header class="maturity-v1-project-header">' not in component and '["workbenchWorkspace", "main-only"]' in app_shell, "maturity list and project pages must share the main-only Apple Shell layout")
    require('details class="maturity-v3-scoring-tools"' not in scoring_block and "更多" not in scoring_block and "scoringTools" not in component and all(token in overview_block for token in ("export-score-exchange", "trigger-score-import")) and all(token in project_search_block for token in ("page-search-control", "data-maturity-project-search")), "the scoring App Shell must remove the redundant More popover while keeping score exchange on overview and shared project search in the tab rail")
    require("scorePanelCollapsed" not in component and 'data-maturity-action="toggle-score-panel"' not in inspector_block and '<header class="maturity-v3-score-form-header">' not in inspector_block, "the active score form must remove the redundant header and collapse control")
    require("maturity-v4-scoring-shell" in component and ".maturity-v4-scoring-shell" in styles and "grid-template-columns: var(--maturity-score-directory-width) 6px minmax(0, 1fr)" in styles, "scoring must use a resizable left directory and right workbench layout")
    directory_metrics = ("defaultWidth: 276", "minWidth: 260", "maxWidth: 520", "handleWidth: 6")
    directory_fallback = component.split("components.AppShell?.directoryPaneMetrics || {", 1)[-1].split("};", 1)[0]
    shared_metrics = app_shell.split("const DIRECTORY_PANE_METRICS = Object.freeze({", 1)[-1].split("});", 1)[0]
    require(all(token in component for token in ("scoreDirectoryUiByProject", 'data-maturity-action="toggle-score-directory"', "data-maturity-score-directory-resizer", "beginScoreDirectoryResize", "aria-valuemin", "components.AppShell?.directoryPaneMetrics", "shell-directory-pane shell-directory-pane-has-meta", "shell-directory-resizer"))
            and all(token in styles for token in (".maturity-v4-scoring-shell.is-directory-collapsed", ".maturity-v4-scoring-shell.is-directory-collapsed .maturity-v4-score-workbench", ".maturity-v4-directory-resizer", ".maturity-v4-directory-expand-tab", "--maturity-score-directory-width: 276px", "var(--maturity-score-directory-width, 276px)"))
            and "directoryPaneMetrics" in app_shell
            and all(token in shared_metrics and token in directory_fallback for token in directory_metrics)
            and all(token in directory_shell for token in ("shell-directory-head", "shell-directory-title", "shell-directory-action", "shell-directory-tree", "shell-directory-resizer")),
            "scoring directory and fallbacks must use the shared 276 / 260—520 width contract and retain full-pane collapse and resize behavior")
    require("maturity-v2-create-page" not in component and "maturity-v1-modal-backdrop maturity-v2-create-layer" in component and "role=\"dialog\"" in component and 'data-shell-workflow-overlay="maturity-project-create"' in component and 'data-shell-overlay-surface="maturity-project-create"' in component, "project creation must use the centered Apple Shell workflow overlay without replacing the project list")
    require("maturityDrawerIn" not in styles and "animation: maturityModalIn" in styles and "@keyframes maturityModalIn" in styles, "project creation must not use right-side drawer motion")
    require("width: min(780px, calc(100vw - 48px))" in styles and "place-items: center" in styles and "grid-template-columns: repeat(2, minmax(0, 1fr))" in styles and "border-radius: var(--sapd-shell-radius-overlay, 14px)" in styles, "project creation must preserve the centered 780px desktop modal, Apple Shell overlay radius and compact two-column form")
    require("maturity-v1-summary-strip" not in component and "maturity-v2-list-views" in component and "toggle-project-preview" in component, "project list must be an operational queue without KPI strip and with inline preview")
    require("下一步：选择模板" in component and "下一步：确认信息" in component and "创建并进入评估模板" in component and "创建并进入评分执行" in component, "create modal must expose one primary action per step")
    close_create_block = component.split("function closeCreateWizard()", 1)[1].split("function saveCreateDraft", 1)[0]
    create_keyboard_block = component.split("if (!model.createOpen) return;", 1)[1].split('if (event.key !== "Tab") return;', 1)[0]
    require(
        "function closeCreateWizard()" in component
        and "createDraftIsDirty()" not in close_create_block
        and component.count('data-maturity-action="close-create"') >= 2
        and 'model.createStep === 1 ? "close-create" : "create-back"' in component
        and 'if (action === "close-create") closeCreateWizard();' in component
        and 'if (event.key === "Escape")' in create_keyboard_block
        and "closeCreateWizard();" in create_keyboard_block
        and "maturity-v2-close-confirm" not in component
        and "maturity-v2-close-confirm" not in styles,
        "cancel, close, Escape and scrim must dismiss the uncreated project directly",
    )
    require('data-maturity-literal-input="project-owner"' in component and 'translate="no"' in component and 'class="maturity-v2-literal notranslate"' in component, "project identity inputs must opt out of translation and text rewriting")
    require(component.count('data-maturity-literal="project-owner"') >= 3, "project owner must remain a literal value in confirmation, expanded preview and project detail views")
    require(".maturity-v2-literal" in styles and "text-transform: none !important" in styles, "literal project identity values must preserve user-entered letter case")
    require("data-maturity-score-search" in component and "data-maturity-score-filter" in component and "maturity-v4-score-directory" in component, "scoring must retain search and filters while using the capability directory")
    require(all(token in component for token in ("select-score-l0", "select-score-l1", "select-capability", "select-focus")), "scoring must navigate from L0 through L1 and L2 to a focus")
    require("data-score-item-switch" not in scoring_block and "previous-score-item-in-focus" not in component and "next-score-item-in-focus" not in component and "maturity-v5-service-tab-item" in scoring_block and "maintenance-section-tab maturity-v4-service-tab" in scoring_block and "select-score-item" in scoring_block, "service navigation must use full-text shared tabs instead of previous/next actions, cards or a child assessment dropdown")
    require('type="checkbox" data-score-applicability' in scoring_block and "maturity-v5-service-tab-applicability" in scoring_block and 'aria-label="${escapeHtml(`${itemLabel}是否适用`)}"' in scoring_block, "each service tab must place its square applicability checkbox directly after the full service label")
    require(all(token in element_controls_block for token in ("maturity-v15-score-matrix", "data-maturity-score-level", 'role="radiogroup"', 'role="radio"', 'aria-checked="${active}"')) and "data-maturity-score-slider" not in element_controls_block, "all four dimensions must use independent object-rubric-backed L1-L5 score matrices instead of per-row sliders")
    require("is-not-applicable" in component and "不适用说明（可选）" in component, "not-applicable points must disable scoring and target inputs while keeping an optional explanation field")
    require(all(token in batch_block for token in ("apply-focus-batch-level", "apply-focus-target-batch-level", "data-maturity-focus-batch-slider", 'type="range" min="1" max="5" step="1"', 'data-maturity-min-level="${minimumIndex + 1}"', 'data-maturity-max-level="${maximumIndex + 1}"', "下级评估设置", "下级目标状态设置", "清空下级所有评分", "统一设置下级当前状态", "统一设置下级目标状态", "focusCurrentMaximumLevel", "focusTargetMinimumLevel", "focusExistingTargetMinimumLevel", "focusCurrentMaximumAllowedLevel", "目标状态不能低于下级当前最高等级", "当前状态不能高于下级已有最低目标等级", "batch.current.hasAny", "batch.target.hasAny && existingTargetMinimumLevel")) and all(token in component for token in ('return focusCurrentMaximumLevel(detail, items);', 'return focusExistingTargetMinimumLevel(detail, items) || "L5";', "dataset.maturityMinLevel", "dataset.maturityMaxLevel", "Math.max(minimumValue, Math.min(maximumValue, requestedValue))", "event.target.value = String(value)", "DIMENSIONS.reduce", "作为下级评估点的四维初始等级")) and all(token not in component for token in ("目标状态必须高于下级当前最高等级", "当前状态必须低于下级已有最低目标等级", "无法统一设置更高目标", "currentMaximumIndex + 1", "targetMinimumIndex - 1")), "focus initialization must retain fixed L1-L5 slider geometry, show existing current maximum and target minimum instead of stale slider memory, and enforce the order-independent inclusive target-greater-than-or-equal-to-current rule")
    normalized_batch_block = " ".join(batch_block.split())
    require(
        (
            "const currentLevel = batch.current.hasAny "
            "? (batchAllowed.includes(currentMaximumLevel) ? currentMaximumLevel : batchMaximumLevel)"
        ) in normalized_batch_block
        and (
            "const targetLevel = batch.target.hasAny && existingTargetMinimumLevel "
            "? (batchAllowed.includes(existingTargetMinimumLevel) ? existingTargetMinimumLevel : batchMaximumLevel)"
        ) in normalized_batch_block,
        "locked child batch rows must display the actual current maximum and existing target minimum while respecting the inherited V1.6 range",
    )
    require(all(token in element_controls_block for token in ("currentLevelIsAboveTarget", "aboveTarget", "当前状态不能高于目标状态", "currentCeilingConflict", "allowedCurrentRange")) and all(token in component for token in ("复核状态不能高于目标状态", "if (currentLevelIsAboveTarget(entry, dimension, level))", "if (currentLevelIsAboveTarget(entry, event.target.dataset.scoreDimension, event.target.value))", "if (currentLevelIsAboveTarget(entry, event.target.dataset.scoreReviewDimension, event.target.value))")), "current and review writes must enforce the same-dimension target ceiling before local persistence regardless of edit order")
    require(all(token in batch_block for token in ("hasAnyScore", "hasAnyTarget", "hasAllScores", "hasAllTargets", "current:", "target:", "hasAll:", "canApply", "canClear", "清空后可重新统一设置")), "child current and target initialization must lock, complete and clear independently")
    require('model.focusBatchOpen = !batch.target.hasAll' in component and 'model.focusBatchOpen = !batch.current.hasAll' in component and component.count("model.focusBatchOpen = false") == 1, "applying the first child current or target batch must keep settings open and only the second completed batch may close them")
    require('.maturity-v9-score-slider-track > input[type="range"]:disabled { cursor: not-allowed; opacity: 1; }' in styles, "disabled batch slider thumbs must remain opaque so the track and tick cannot show through the circular center")
    require(
        all(token not in scoring_block for token in ("toggle-focus-batch", "下级评估设置", "renderFocusBatchControls(", "model.focusBatchOpen"))
        and all(token in scoring_block for token in ("renderHierarchyStatistics(", "renderScoreInspector(", "directFocusAssessment"))
        and all(token in component for token in ("data-maturity-l2-uniform-mode", "data-maturity-l2-clear-side", "data-capability-applicability-toggle")),
        "focus scoring must retain direct and service inspectors without the retired batch entry; L2 owns applicability and uniform scoring",
    )
    require(all(token in component for token in ("request-clear-focus-scores", "confirm-clear-focus-scores", "cancel-clear-focus-scores", 'entry.elements = {};', 'entry.reviewElements = {};', 'scope: "FOCUS_CLEAR"')) and 'item.itemType === "SERVICE"' in component, "clearing child scores must be a confirmed service-item action that removes only self and review dimension scores")
    require(all(token in component for token in ("request-clear-focus-targets", "confirm-clear-focus-targets", "cancel-clear-focus-targets", 'entry.targetElements = {};', 'entry.targetDimensionNotes = {};', 'scope: "FOCUS_TARGET_CLEAR"')), "clearing child targets must be confirmed and must not remove current scores")
    require('entry.lastUpdateScope = scope' in component and 'entry.lastUpdateScope = "ITEM"' in component and 'delete entry.focusBatchSourceId' in component, "focus initialization, clearing and later item overrides must remain distinguishable")
    require("focus?.description" in scoring_block and "maturity-v5-focus-stats" in scoring_block and "focusApplicableCount" in scoring_block and "focusCompletedApplicableCount" in scoring_block and "currentIndex" not in scoring_block and "targetLevel" not in scoring_block, "focus execution header must show definition, applicability and completed/applicable counts without feeding child aggregate scores back into the scoring header")
    require("capabilityResults" in component and "renderL2Summary" in component, "L2 result summary must continue to use backend aggregate results")
    require("projectTop" in component and 'querySelector(".maturity-v1-project-page")' in component and "preventScroll: true" in component and "requestAnimationFrame" in component, "score updates must re-query the live project scroll owner and restore position across rerenders")
    require(all(token in component for token in ("maturity-v4-score-state", 'label: "已完成"', 'label: "进行中"', 'label: "未开始"')) and all(token in styles for token in (".maturity-v4-score-state.is-complete", ".maturity-v4-score-state.is-in-progress", ".maturity-v4-score-state.is-not-started")), "every directory node must expose distinct complete, in-progress and not-started statuses")
    require("iconOnly" in component and "is-icon-only" in component and "title=\"${escapeHtml(accessibleLabel)}\"" in component and ".maturity-v4-score-state.is-icon-only" in styles and "display: none" in styles, "directory status tags must be visual-only while retaining accessible labels")
    require(".maturity-v4-service-tabs.maintenance-section-tabs" in styles and "--maturity-service-tab-columns" not in scoring_block and "display: flex" in styles and "flex-wrap: nowrap" in styles and "title=\"${escapeHtml(`${state.label} · ${itemLabel}`)}\"" in scoring_block, "service navigation must return to the one-line global Apple Shell tab grammar")
    require("maturity-v5-service-tab-item" in scoring_block and "maturity-v5-service-tab-applicability" in scoring_block and "translateY(-2px)" in styles and ".maturity-v5-service-tab-item.is-active .maturity-v4-service-tab strong" in styles and "max-width: none" in styles, "the selected service tab must rise and reveal its full label while retaining the compact applicability checkbox")
    require("通用等级定义" not in component and "selectedRubric?.criteria" in element_controls_block and "maturity-v15-score-feedback" in element_controls_block and 'aria-live="polite"' in element_controls_block and "maturity-v3-selected-rubric" not in component, "the selected object-specific rubric must live in its own persistent row feedback lane without duplicate generic copy")
    require("差距" not in l2_summary_block and "评估维度均值" in l2_summary_block and "适用评估点" in l2_summary_block and "grid-template-columns: repeat(3" in styles and "grid-template-rows: 18px minmax(50px, 1fr)" in styles, "L2 execution summary must remove the gap metric, align all remaining rows and name the four-dimension aggregate as assessment-dimension mean")
    require('const visibleLevel = level === "FOCUS" ? "关注点" : level' in component and '<span class="maturity-v1-row-status is-muted">关注点</span>' in component and '<span class="maturity-v1-row-status is-muted">FOCUS</span>' not in component, "FOCUS may remain an internal object type but all execution-page type labels must read 关注点")
    require("maturity-v1-demo-notice" not in component and "受控 demo" not in component and "演示项目" not in app_shell and "演示项目" not in app_js, "customer-facing maturity UI must not expose demo banners or demo project labels")
    persist_block = component.split("function persistDetail(detail)", 1)[1].split("function persistenceFailureFeedback", 1)[0]
    require(
        all(token in persist_block for token in (
            "scoreEntries: detail.scoreEntries", "report: detail.report", "result: null", "resultStale: true",
            'detail.localSaveState = saved ? "saved" : "error"', "detail.lastSavedAt = savedAt",
        )) and "|| !stored.result" in component and "refreshHydratedAssessments(" in component,
        "local saves must preserve scoring inputs, report and save feedback, then rebuild omitted aggregates after hydration",
    )
    require(all(token in component for token in ("function normalizeTargetFields", 'hasOwnProperty.call(entry, "targetElements")', "entry.targetLevel", 'hasOwnProperty.call(entry, "targetDimensionNotes")', "entry.targetReason", "normalizeScoreEntries")), "legacy browser-local target level and reason must hydrate into four target dimensions without replacing existing new fields")
    require("target-dimensions-20260720-1" in (ROOT / "frontend" / "capability-browser" / "index.html").read_text(encoding="utf-8"), "the paired current/target workbench assets must use a fresh shared cache version")
    require("保存并转到下一项" in component and "保存并刷新试算" not in component, "inline scoring must use autosave semantics instead of implying a single-row authoritative calculation")
    require("maturity-v4-score-header-actions" not in inspector_block and 'footer class="maturity-v3-score-footer"' in inspector_block and 'data-maturity-action="next-score-item"' in inspector_block and "不适用项不会进入评分、聚合或完成率分母。" in inspector_block, "the primary save-and-next action and exclusion rule must live together in the score footer")
    require(
        '.maturity-v1-project-page:has([data-maturity-v3-scoring]) > .maturity-v1-project-body' in styles
        and '.maturity-v4-score-directory {\n  position: sticky;\n  z-index: 2;\n  top: 100px;\n  align-self: start;' in styles
        and 'twenty-seventh acceptance: outer scoring scroll' in styles
        and '.maturity-v4-score-workbench > .maturity-v3-score-form {\n    height: auto;\n    min-height: 0;\n    overflow: visible;\n    overscroll-behavior: auto;\n    scrollbar-gutter: auto;' in styles
        and '.maturity-v12-score-dimensions {\n    height: auto;\n    min-height: 0;\n    max-height: none;\n    overflow: visible;' in styles
        and '.maturity-v12-score-side {\n    height: max-content;\n    max-height: calc(100dvh - var(--topbar-height, 72px) - var(--page-header-height, 100px) - 118px);\n    position: sticky;' in styles
        and 'const formScrollOwner = target?.closest(".maturity-v3-score-form")' in component
        and 'maturity-project-info-profile-20260720-1' in (ROOT / "frontend" / "capability-browser" / "index.html").read_text(encoding="utf-8"),
        "the scoring project page must be the only vertical scroll owner while the expanded form stays in normal flow and the overview remains sticky",
    )
    require("data-focus-applicability-toggle" in scoring_block and "data-focus-na-reason" in scoring_block and "不适用项退出评分与聚合" in component, "focus and service applicability controls must expose the exclusion contract")
    require(all(token in component for token in ("capabilityRadarGroups", "topCategoryId", "全能力分组雷达", 'data-maturity-radar-contract="l2-capability-by-top-category"', "不按 0 分计算", "RADAR_SHORT_LABELS", "renderRadarAnalysis", "subCategoryResults", "低于目标")) and all(token in styles for token in ("maturity-v4-radar-layout", "maturity-v4-radar-analysis", "maturity-v21-radar-stack", "maturity-v21-capability-radar-layout")) and "data-maturity-result-capability" not in component, "results must show every backend L2 capability on a Chinese-short-label fixed-scale radar with adjacent L0/L1/L2 backend statistics")
    require("maturity-v6-project-sticky-header" in component and '.maturity-v6-project-sticky-header' in styles and "position: sticky" in styles and "height: 52px" in styles, "project identity and all six project tabs must share one locked Apple Shell header region")
    require(component.index('class="maturity-v6-project-sticky-header"') < component.index('class="maturity-v21-project-tab-row"') < component.index('class="maturity-v1-tabs"') and 'aria-label="当前项目与项目步骤"' in component and "maturity-v5-project-context" not in component, "the locked project region must retain only the shared six-step navigation after project identity moves to the App Shell header")
    require("renderAssessmentCoverage" not in component and all(token in component for token in ("renderResultSummary", "renderAssessmentDistributions", "适用评估点 / 全部评估点", "已完成 / 适用评估点", "maturity-v20-result-distributions")), "result statistics must consolidate applicability and progress denominators while moving maturity and evidence distributions under result evaluation")
    require(".maturity-v9-score-slider-track" in styles and 'input[type="range"]::-webkit-slider-thumb' in styles and "data-maturity-focus-batch-slider" in batch_block and "width: min(100%, 290px)" in styles and "width: 34px" in styles and "height: 30px" in styles and "border: 0 !important" in styles and "--maturity-score-progress" in styles and "--maturity-score-ratio" in styles and "prefers-reduced-motion: reduce" in styles, "the retained focus-batch initializer must continue using the shared discrete macOS slider without leaking that control into per-dimension scoring")
    require(all(token in element_controls_block for token in ("data-maturity-score-group", "LEVELS.map", "maturity-v15-score-matrix", 'renderLane(key, label, "current")', 'renderLane(key, label, "target")', "data-score-target-dimension-note")) and "maturity-v3-level-buttons" not in element_controls_block and "set-element-level" not in element_controls_block, "every dimension must render paired current and target five-cell score matrices with separate explanations")
    require("commitScoreLevel" in score_update_block and "rubricRows(item, dimension)" in score_update_block and "updateScoreEntry" in score_update_block and all(token in score_update_block for token in ("reviewElements", "elements", "targetElements", "syncLegacyTargetProjection")), "matrix selections must validate the object rubric and update current, review or target fields through the existing score-entry contract")
    require(all(token in element_controls_block for token in ("currentDimensionLevel", "targetLevelIsBelowCurrent", "belowCurrent", "目标状态不能低于当前状态", "maturity-v33-target-floor-message")) and all(token in score_update_block for token in ("targetLevelIsBelowCurrent", "showToast", '"error"')), "target matrices must disable levels below the same-dimension current state and retain a defensive action guard")
    require(all(token in styles for token in ("grid-template-columns: minmax(180px, 0.7fr) minmax(300px, 1.35fr) minmax(310px, 1fr)", ".maturity-v33-focus-batch-row.is-target", "background: #a3681f", ".maturity-v1-button.is-primary.is-target-action")), "both child-setting rows must share fixed grid tracks while target controls use the established warm Apple Shell target semantic")
    require(all(token in component for token in ('"ArrowRight"', '"ArrowLeft"', '"Home"', '"End"', "data-maturity-score-level")) and "is-tip-animating" not in component, "the five-cell matrix must provide radio-style keyboard navigation without transient cross-row tip animation")
    require('const serviceTabDensity = currentFocusItems.length <= 3 ? "is-sparse" : "is-dense"' in scoring_block and 'data-service-tab-count="${currentFocusItems.length}"' in scoring_block, "service tabs must choose sparse or dense Apple Shell width behavior from the current focus item count")
    require(".maturity-v4-service-tabs.maintenance-section-tabs.is-sparse" in styles and "min-width: max-content" in styles and "margin-inline: 0 auto" in styles and "justify-content: flex-start" in styles, "one to three service tabs must form a left-aligned content-width Apple Shell control")
    require("assessmentProgress" in component and all(token in component for token in ("completedCapabilityCount", "completedFocusCount", "completedItemCount", "remainingCapabilityCount", "remainingFocusCount", "remainingItemCount", "notApplicableCapabilityCount", "notApplicableFocusCount", "notApplicableCount")), "project overview progress must expose completed, remaining and not-applicable counts at capability, focus and score-item grain")
    require(all(token in component for token in ("maturity-v10-project-overview", "项目基本信息", "maturity-v10-overview-progress", "评估进度", "完成率分母")) and "当前结果" not in overview_block and "renderCompactCategoryBars" not in overview_block, "project overview must separate project facts on the left from assessment progress on the right without mixing result aggregates")
    require("maturity-v1-gap-preview" not in component and "差距摘要" not in component and "maturity-v9-overview-continue" in component and "margin-top: auto" in styles, "project overview must remove the gap summary and anchor continue-scoring at the bottom of the progress column")
    require(all(token in maturity_py for token in ("applicableCapabilityCount", "completedCapabilityCount", "applicableFocusCount", "completedFocusCount")), "backend maturity summary must project progress counts instead of deriving completion semantics only in the browser")
    require("refreshScoringCalculatedState" in component and 'if (silent) refreshScoringCalculatedState(detail);' in component and 'querySelector(".maturity-v3-l2-summary")' in component and 'querySelector("[data-maturity-current-summary]")' in component and "renderScoreOverview" in component and "drawPointRadar(detail)" in component, "silent backend recalculation must refresh the fixed-open score overview and its radar while leaving score controls mounted")
    require(all(token in inspector_block for token in ("maturity-v12-score-layout", "maturity-v12-score-dimensions", "maturity-v12-score-side", "maturity-v33-target-validation", "renderScoreOverview")) and "maturity-v16-target-settings" not in inspector_block and 'data-score-text="targetReason"' not in inspector_block and all(token in element_controls_block for token in ("data-score-dimension-note", "data-score-target-dimension-note", "${stateLabel}评分说明（可选）")), "score execution must replace the scalar target block with paired per-dimension current and target explanations")
    require("sapd-stat-vibrancy" in score_overview_block and component.count("sapd-stat-vibrancy") >= 6 and "stat-vibrancy.css" in (ROOT / "frontend" / "capability-browser" / "index.html").read_text(encoding="utf-8"), "maturity statistic surfaces must reuse the shared Apple Shell vibrancy class instead of local decorative glass")
    require(all(token in score_overview_block for token in ("maturity-v15-score-overview", "maturity-v17-score-overview-heading", "data-maturity-point-radar", "当前状态", "目标状态", "maturity-v16-score-target", "pointResult?.targetLevel")) and all(token not in score_overview_block for token in ("总体目标（等轴）", "非逐维目标", "<details", "<summary", "项目适用评估点", "目标达成率", "强项", "待加强", "maturity-v15-score-observation", "维度得分明细")), "the fixed-open score overview must use the backend per-dimension target result without an equal-axis placeholder")
    require(all(token in component for token in ('<canvas width="320" height="178" data-maturity-point-radar', "const labelOffset = 18", "y: cssHeight / 2", "cssHeight / 2 - labelOffset - 8", "radius + labelOffset")) and ".maturity-v15-point-radar canvas { max-height: none; }" in styles, "the scoring radar must preserve its drawing aspect ratio and reserve symmetric label-safe space")
    require("if (model.calculating)" in component and "scheduleCalculation(detail);" in component.split("function scheduleCalculation", 1)[1].split("function readCreateStepOne", 1)[0], "rapid score changes must queue a final backend recalculation instead of dropping the newest dimension value")
    require("人工目标" not in component and component.count("目标等级") >= 6, "all maturity user-facing target labels must use the unified target-level wording")
    require("grid-template-columns: minmax(78px, 90px) minmax(500px, 1fr)" in styles and "overflow-x: auto" in styles and "workbenchOverflow" not in component, "the stable four-dimension picker must fit desktop and keep narrow-width overflow local")
    require("目标达成率" in component and "证据等级（可选）" in component, "target achievement and optional evidence semantics must be visible")
    require("rubricEntries" in component and "rubric_missing" in maturity_py, "rubric data must come from the API contract and block incomplete score definitions")
    require("exportMaturityScoreExchange" in component and "importMaturityScoreExchange" in component and "文件交换记录" in component, "score file exchange and batch feedback must exist")
    require("maturityScoreExport" in data_client and "maturityTemplateImport" in data_client, "dataClient must own V2.1 exchange API contracts")
    require(".maturity-v2-platform-references" in styles and ".maturity-v2-exchange-log" in styles and "@media (max-width: 720px)" in styles, "V2.1 UI must style reference services, exchange batches and responsive constraints")
    require(all(token in frontend_spec for token in ("四维评分判定契约", "当前已经稳定实现的最高完整等级", "对象专用标准", "rubric_missing", "数据与信息")), "frontend maturity specification must define independent four-dimension scoring and rubric fallback boundaries")
    require("FE-R53" in global_plan and "数据维度不等于证据数量" in global_plan and "工具维度不由服务映射或部署事实自动生成" in global_plan, "global frontend plan must preserve the maturity rubric visibility and non-inference contract")
    require(all(token in frontend_spec for token in ("DIRECT", "CHILD_ROLLUP", "统一设置下级", "一个有效来源")), "frontend maturity specification must make direct scoring and child rollup mutually exclusive")
    require("minmax(380px, 1fr)" in frontend_spec and "方案 2" in frontend_spec and "加长评分依据" in frontend_spec, "selected design must preserve the wide scoring-basis column and inline rubric row")
    require("G-SP.SM-01" in frontend_spec and "FOCUS 完整样例" in frontend_spec and "不生成空服务" in frontend_spec, "frontend specification must include a no-service FOCUS golden sample")
    require(all(token in frontend_spec for token in ("关注点单等级初始化", "下级已有任一维度评分后锁定", "评分执行页不回写关注点评级", "结果页后端聚合", "适用性方框勾选", "当前下级评估点不使用下拉菜单", "评分后保持原位")), "frontend specification must freeze the second-round scoring interaction and aggregation boundaries")
    require(all(token in global_plan for token in ("FE-R54", "FE-R55", "DIRECT / CHILD_ROLLUP", "评分依据最小 `380px`")), "global frontend plan must cover score-source collision and narrow scoring-basis risks")
    require(all(token in global_plan for token in ("FE-R56", "FE-R57", "G-SP.SM-01", "用户可见 demo 信息清零")), "global frontend plan must cover applicability, FOCUS and removal of user-facing demo information")
    require(all(token in frontend_spec for token in ("第三轮授权变化与保留边界", "左侧评分目录", "未在此清单内的功能删除或对象粒度变化一律视为回归")), "third-round maturity redesign must preserve explicit functional and object-granularity boundaries")
    require(all(token in frontend_spec for token in ("第四十轮逐维当前/目标评分", "targetElements", "清空下级所有目标", "同维度当前状态", "旧 14 列评分表继续可导入")) and all(token in global_plan for token in ("FE-R193", "FE-R194", "FE-R195", "同维度当前状态", "sapd-maturity-v2.2.0")) and all(token in business_spec for token in ("0.1.50 逐维当前/目标评分", "targetDimensionResults", "统一设置下级目标状态", "同维度当前状态")), "all three maturity contracts must synchronize per-dimension targets, same-dimension target floors, legacy migration and independent child-target controls")
    require(all(token in frontend_spec for token in ("两张独立设计图", "不得上下拼接", "G-SP.SM-02", "G-SP.SM-03")), "SERVICE and no-service FOCUS review images must be separate and use the real focus sibling list")
    require("FE-R58" in global_plan and "第二轮八项修正白名单" in global_plan and "本轮结构变化可逐条映射" in global_plan, "global frontend plan must keep authorized maturity redesign changes traceable to user feedback")
    require(all(token in frontend_spec for token in ("评分目录状态契约", "共享服务 Tab", "L2 全能力分组雷达", "技术、治理、管理", "完成率分母", "1.14")), "frontend maturity specification must freeze the directory, shared tabs, all-L2 grouped radar, exclusion and animation contracts")
    require(all(token in global_plan for token in ("FE-R62", "FE-R63", "FE-R64", "FE-R65", "FE-R66", "FE-R67", "FE-R68", "FE-R69", "FE-R70", "保存并转到下一项", "固定 1—5 量尺")), "global frontend plan must track directory density, project context, shared tabs, all-L2 result grain and score animation risks")
    require(all(token in business_spec for token in ("0.1.12", "左侧安全能力评分目录", "完成率只使用适用评估点作为分母", "22.3.1 L2 全能力分组雷达", "技术、治理、管理", "减少动态效果偏好")), "business design must synchronize the project context, shared tabs, all-L2 grouped radar and motion rules")
    require(all(token in frontend_spec for token in ("第六轮评分交互重新裁定", "同一 Tab 项", "选中评分格", "项目身份区与六个步骤页签组成的完整")), "frontend maturity specification must freeze the sixth-round integrated-tab, in-cell rubric and whole-header lock corrections")
    require(all(token in global_plan for token in ("FE-R76", "FE-R77", "FE-R78", "格内同时显示", "整体 sticky")), "global frontend plan must track sixth-round integrated service tabs, expanding score cells and full project header lock")
    require(all(token in business_spec for token in ("0.1.16", "选中评分格本身平滑扩展", "项目标题和六个项目步骤页签作为一个整体锁定", "不改变评分、聚合或 `targetLevel`")), "business design must synchronize the sixth-round interaction without changing target or aggregation semantics")
    require(all(token in frontend_spec for token in ("第七轮 Apple Shell 与局部评分动效裁定", "评估维度均值", "用户文案固定为“关注点”", "稳定五格轨道")), "frontend maturity specification must freeze the seventh-round labels, Apple Shell tabs and isolated square score motion")
    require(all(token in global_plan for token in ("FE-R79", "FE-R80", "FE-R81", "FE-R82", "单行 Apple Shell Tab", "不得触发其他维度重建")), "global frontend plan must track the seventh-round metric, naming, tab and score-render isolation risks")
    require(all(token in business_spec for token in ("0.1.17", "评估维度均值", "安全技术服务切换使用单行 Apple Shell Tab", "只更新当前维度控件")), "business design must synchronize the seventh-round UI workflow without changing scoring semantics")
    require(all(token in frontend_spec for token in ("第九轮五档滑杆、稀疏 Tab 与进度概览裁定", "五档离散滑杆", "1—3 项左对齐", "评估进度", "删除差距摘要", "继续评分按钮固定在右侧区域底部")), "frontend maturity specification must freeze the discrete slider, sparse-tab alignment and progress-first overview")
    require(all(token in global_plan for token in ("FE-R85", "FE-R86", "FE-R87", "五档离散滑杆", "少量 Tab 左对齐", "项目概览只解释评估进度")), "global frontend plan must track slider overlap, sparse-tab alignment and overview information-scope risks")
    require(all(token in business_spec for token in ("0.1.19", "五档离散滑杆", "1—3 个评估点时左对齐", "已完成能力", "已完成关注点", "差距摘要从项目概览删除")), "business design must synchronize the discrete slider and progress metrics without changing scoring semantics")
    require(all(token in frontend_spec for token in ("第十轮项目概览分区与 macOS 滑块裁定", "左侧只展示项目名称", "右侧只突出评估进度", "应用到下级")) and all(token in global_plan for token in ("FE-R88", "FE-R89", "左侧项目基本信息", "拖动不直接覆盖下级")) and all(token in business_spec for token in ("0.1.20", "不同对象粒度的不适用数量不得相加", "不显示表单式外框和 1—5 数字标签", "用户点击“应用到下级”")), "all three maturity documents must synchronize the project/progress split and shared macOS slider contract")
    require(all(token in frontend_spec for token in ("第十一轮滑块比例与下级评估设置裁定", "290px", "清空全部下级 `elements / reviewElements`")) and all(token in global_plan for token in ("FE-R90", "FE-R91", "下级评估设置", "确认清空")) and all(token in business_spec for token in ("0.1.21", "清空下级当前所有评分", "统一设置应用到下级", "elements / reviewElements")), "all three maturity documents must synchronize the short thick slider and clear-before-reapply child assessment settings contract")
    require(all(token in frontend_spec for token in ("第十二轮真实工程双栏评分与 Vibrancy 裁定", "五个定位点始终可见", "等级解释 Tip", "右侧统计区")) and all(token in global_plan for token in ("FE-R93", "FE-R94", "统计类 Vibrancy", "普通表单", "禁用")) and all(token in business_spec for token in ("0.1.23", "等级解释 Tip", "当前汇总与目标等级", "本轮无评分规则变化")), "all three maturity documents must synchronize the selected split scoring, endpoint markers, animated tip and restrained statistic vibrancy contract")
    require(all(token in component for token in ("selectedScoreViewLevel", "setScoringHierarchy", "renderHierarchyStatistics", "categoryResults", "subCategoryResults", "capabilityResults", "focusResults")), "L0, L1 and L2 directory selections must render backend aggregates at the selected object grain before focus scoring")
    require("目标达成率" in component and "result.targetAchievementRate" in component and "距目标尚差" in component and "评分完成度" in component and "maturity-v13-achievement" in styles, "target achievement must use the backend rate while gap copy and scoring completion remain separate explanatory measures")
    require("maturity-v15-score-feedback" in styles and "grid-column: 2" in styles and "maturity-v12-score-tip" not in element_controls_block and "maturity-v9-score-slider-copy" not in element_controls_block, "dimension rows must keep rubric feedback inside the selected row without slider-tip overlays or duplicate level copy")
    require('<strong>${escapeHtml(level)}</strong></button>' in element_controls_block and '<span>${escapeHtml(rubric?.levelName' not in element_controls_block and "selectedRubric?.levelName || LEVEL_NAMES[selectedLevel]" in element_controls_block and "${stateLabel}等级定义" in element_controls_block and all(token in styles for token in ("font-size: 17px", ".maturity-v15-score-feedback > span", "font-size: 13px")), "score cells must show only enlarged L1-L5 labels while each current/target lane carries its object rubric definition")
    require(all(token in frontend_spec for token in ("第十三轮统计口径、层级聚合与评分密度裁定", "目标达成率", "完成 / 适用", "L0 / L1 / L2")) and all(token in global_plan for token in ("FE-R95", "FE-R96", "FE-R97", "同粒度后端聚合")) and all(token in business_spec for token in ("0.1.24", "目录层级统计", "距目标尚差", "重复静态等级说明")), "all three maturity documents must synchronize the backend aggregate grain, target-achievement explanation and compact score-row contract")
    require(all(token in component for token in ("drawHierarchyRadar", "data-maturity-hierarchy-radar", "dimensionResults", "targetDimensionResults", "当前状态", "目标状态")) and "总体目标（等轴）" not in component and "非逐维目标" not in component, "L0, L1 and L2 statistics must render same-grain current and per-dimension target radars")
    require(all(token in component for token in ("maturity-v16-hierarchy-strip", "maturity-v14-hierarchy-insight", "maturity-v14-hierarchy-visual", "maturity-v15-child-radar-panel", 'viewLevel === "L0" ? "下属能力域"', 'viewLevel === "L1" ? "归属能力"', 'const childRadarTitle = `${childLabel}雷达图`')) and all(token in styles for token in (".maturity-v16-hierarchy-strip", "grid-template-columns: minmax(250px, 0.84fr) minmax(260px, 1fr) minmax(300px, 1.16fr)", ".maturity-v14-hierarchy-insight > .maturity-v12-score-dimension-stats")) and "当前轮廓与目标参考" not in component and "直接下级能力雷达" not in component, "hierarchy statistics must place current summary and both renamed radars in one horizontal desktop region")
    require(all(token in component for token in ("drawChildRadar", "data-maturity-child-radar", "hierarchyChildren", "currentIndex", "targetIndex", "未评分留空")) and all(token in styles for token in (".maturity-v15-child-radar-panel", ".maturity-v15-radar-legend")), "L0, L1 and L2 statistics must render child current/target radars without inventing missing values")
    require("current_index is not None and target_index is not None" in maturity_py and "current_index is not None and target_index is not None and bool(target_reason)" not in maturity_py and "适用项必须填写有效的 L1—L5 四维目标" in maturity_py, "backend completion and score-import validation must require four target dimensions while keeping all explanations optional")
    require(all(token in component for token in ("renderResultDimensionRadar", "drawResultDimensionRadar", "data-maturity-result-radar", "summary.dimensionResults", "summary.targetDimensionResults", "目标虚线来自四个维度")) and all(token in styles for token in (".maturity-v15-result-profile-grid", ".maturity-v15-result-dimension-radar", ".maturity-v15-result-dimension-layout")), "assessment results must add a backend current/target four-dimension radar next to coverage while preserving the all-L2 capability radar")
    require("maturity-v12-score-tip" not in element_controls_block and "maturity-v14-score-tip-feedback" not in styles and "maturity-v15-score-feedback" in element_controls_block and "maturity-v15-score-feedback" in styles, "score rubric feedback must remain permanently row-owned and must not return as hover, focus or transient cross-row overlays")
    require('@media (max-width: 860px)' in styles and '.app-shell.app-shell-integrated:has(#maturityShellHeaderActions)' in styles and 'grid-template-columns: var(--app-sidebar-width) minmax(0, 1fr);' in styles, "the maturity route must preserve the integrated two-column App Shell below the legacy 860px block-layout breakpoint")
    require(all(token in frontend_spec for token in ("第十四轮层级统计雷达与评分 Tip 行内化裁定", "总体目标参考", "不代表逐维目标", "四维极差", "1280ms")) and all(token in global_plan for token in ("FE-R98", "FE-R99", "FE-R100", "总体目标参考")) and all(token in business_spec for token in ("0.1.25", "总体目标参考", "行内反馈槽", "本轮无评分规则变化")), "all three maturity documents must synchronize the hierarchy radar, overall-target reference and row-contained score-tip contract")
    require(all(token in frontend_spec for token in ("第十五轮五档刻度矩阵、评估概览与双雷达裁定", "评估执行采用方案 1", "评估概览采用方案 2", "删除原“维度得分明细”", "直接下级对象雷达")) and all(token in global_plan for token in ("FE-R101", "FE-R102", "FE-R103", "FE-R104", "不得恢复为 `data-maturity-score-slider`")) and all(token in business_spec for token in ("0.1.26", "五档刻度矩阵", "删除“维度得分明细”", "直接下级雷达", "本轮无评分规则变化")), "all three maturity documents must synchronize the selected score matrix, collapsed overview scope and dual-radar contract")
    require(all(token in frontend_spec for token in ("第十六轮字体、可选说明、概览减法与层级横排裁定", "评估说明（可选）", "下属能力域雷达图", "归属能力雷达图", "归属关注点雷达图")) and all(token in global_plan for token in ("FE-R105", "FE-R106", "FE-R107", "FE-R108", "四维评分 + 目标等级")) and all(token in business_spec for token in ("0.1.27", "评估说明（可选）", "四维评分 + 目标等级", "本轮完成条件变化", "评分公式不变")), "all three maturity documents must synchronize the optional-note completion rule, typography cleanup, overview reduction and horizontal hierarchy strip")
    require(all(token in component for token in ('action === "next-score-item"', '[data-maturity-dimension-row="organization"]', '.maturity-v1-project-page', '.maturity-v6-project-sticky-header', "getBoundingClientRect", "scrollOwner.scrollTop", 'scrollIntoView({ block: "start" })', '[data-maturity-score-group="organization"] [role="radio"][tabindex="0"]', "requestAnimationFrame", "preventScroll: true")), "save-and-next must align the next item first organization row below the locked header and then move keyboard focus into that row")
    require("<span>当前关注点</span>" not in scoring_block and "focus?.description" in scoring_block and all(token in styles for token in (".maturity-v4-focus-context p", "overflow: visible", "-webkit-line-clamp: initial")), "the focus summary must remove its redundant eyebrow and expose the full backend definition")
    require(all(token in scoring_block for token in ("maturity-v18-focus-heading", "maturity-v4-focus-applicability", "focusTotalCount", "focusApplicableCount", "focusCompletedApplicableCount", "<dt>完成</dt>", "<dt>适用性</dt>", '${focusCompletedApplicableCount}/${focusApplicableCount}', '${focusApplicableCount}/${focusTotalCount}')) and "focusResolvedCount" not in scoring_block and "关注点适用" not in scoring_block, "focus completion must be completed/applicable while applicability remains applicable/total")
    require("<details" not in score_overview_block and "maturity-v17-score-overview-heading" in score_overview_block and all(token in styles for token in (".maturity-v16-score-target > div", "align-items: baseline", "font-size: 18px", ".maturity-v16-target-settings select", "font-size: 16px")), "the score overview must stay open while target summary and target settings use prominent horizontal typography")
    require("评分标准`" not in element_controls_block and "selectedRubric?.levelName || LEVEL_NAMES[selectedLevel]" in element_controls_block and all(token in styles for token in (".maturity-v15-score-feedback > strong", "font-size: 14px", "line-height: 1.62")), "the score feedback lane must title itself with the selected level name instead of the generic scoring-standard label")
    require(all(token in l2_summary_block for token in ("completedItemCount", "applicableItemCount", "notApplicableItemCount", "maturity-v20-applicability-summary", "maturity-v20-completion-summary", "适用评估点 / 全部评估点", "已完成 / 适用评估点", '${applicable} / ${total || "—"}', '${completed} / ${applicable || "—"}')) and "当前 L2 · 下级汇总" not in l2_summary_block, "L2 summary must expose applicability as applicable/total and progress as completed/applicable from backend counts")
    require(all(token in review_block for token in ("检查对象", "data-maturity-review-dimension", "当前状态", "目标状态", "返回评分", "renderReviewInspector(detail, item, focus)")) and "renderReviewQueueGroup" in review_tab_block and "renderScoreInspector" not in review_tab_block and "data-score-field" not in review_block and "data-score-text" not in review_block and all(token in styles for token in (".maturity-v17-review-inspector", ".maturity-v17-review-dimensions", ".maturity-v33-review-state-pair")), "score checking must use an independent read-only current/target summary instead of nesting the editable scoring workbench")
    require('class="maturity-v4-radar-panel maturity-v20-radar-suite maturity-v21-radar-suite sapd-stat-vibrancy"' in component and "maturity-v4-radar-analysis sapd-stat-vibrancy" in component and all(token in styles for token in (".maturity-v4-radar-analysis", "border-radius: 14px", ".maturity-v4-radar-l1-stats > div", "max-height: none", "overflow: visible")), "layer statistics must expose complete shared vibrancy surfaces without internal vertical clipping")
    require(all(token in frontend_spec for token in ("第十七轮连续评分、完成语义、复核摘要与统计材质裁定", "评估完成 `completed / applicable`", "复核页不完整复制评估执行表单")) and all(token in global_plan for token in ("FE-R109", "FE-R110", "FE-R111", "FE-R112")) and all(token in business_spec for token in ("0.1.28", "评估完成 `5 / 6`", "复核页不复制一套可编辑评估执行表单", "本轮无评分规则变化")), "all three maturity documents must synchronize continuous focus, completion semantics, read-only review and unclipped vibrancy")
    require(all(token in styles for token in (".maturity-v18-focus-heading .maturity-v4-focus-applicability input", "width: 20px", "font-size: 13px", ".maturity-v3-l2-summary dl > .is-completion dd > span", "white-space: nowrap", ".maturity-v15-score-feedback", "width: min(100%, 760px)")), "focus applicability, L2 completion and rubric feedback must keep stable readable geometry")
    require(all(token in component for token in ("function flushScoreInspector", "async function saveAndAdvanceScoreItem", "await model.calculationPromise", "await calculateDetail(detail, { silent: true })")), "save-and-next must flush the current inspector and await authoritative backend calculation before navigation")
    require(all(token in component for token in ("adjust-first-blocker", "adjust-review-item", "返回评分", "完成评估", "不阻塞完成评估", "complete-assessment")) and all(token not in review_tab_block for token in ("confirm-review-item", "确认全部待复核项", "评分完整，尚未确认", "已执行显式确认")) and "confirmReviewItem" not in component, "review must diagnose blockers, return every issue to scoring and keep only the meaningful project completion action")
    require(all(token in component for token in ("scheduleScoringLanding", "firstMissing", "missingDimension", ".maturity-v12-score-dimensions", ".maturity-v1-project-page", "dimensionOverflow", "preventScroll: true")) and "maturity-v33-target-validation" in component, "blocker adjustment must land on the exact current/target score item in either a local or shared scoring scroll owner")
    require(all(token in l2_summary_block for token in ("const notApplicable = result?.status === \"not_applicable\"", "const notApplicableCount = Number(result?.notApplicableItemCount || 0)", "const total = applicable + notApplicableCount", "notApplicable ? \"N/A\"", "maturity-v22-maturity-summary", "maturity-v19-dimension-summary", "maturity-v22-point-summary", "maturity-v20-applicability-summary", "maturity-v20-completion-summary", "评估点情况", "适用评估点 / 全部评估点", "已完成 / 适用评估点", "is-current", "is-target")) and l2_summary_block.index("is-current") < l2_summary_block.index("is-target") < l2_summary_block.index("maturity-v19-dimension-summary") < l2_summary_block.index("maturity-v22-point-summary"), "L2 summary must order current/target maturity, explicit N/A semantics, dimension means and one grouped assessment-point summary")
    require(all(token in component for token in ("backendPriorityCounts", "detail?.result?.gapItems", "item.priority", "高", "中", "低")) and "priorityThreshold" not in component and "gapThreshold" not in component, "result priority statistics must count existing backend gap-item priority fields without frontend thresholds")
    require(results_tab_block.index("${renderResultSummary(detail)}") < results_tab_block.index("${renderCapabilityRadar(detail)}") and "maturity-v19-result-warning" not in results_tab_block and all(token in component for token in ("评估结果与统计口径", "maturity-v20-result-metrics", "适用评估点 / 全部评估点", "已完成 / 适用评估点")), "results must open with one source-backed result and scope strip and must remove the redundant trial warning")
    require(all(token in capability_radar_block for token in ("maturity-v21-radar-stack", "maturity-v25-radar-visual-column", "maturity-v21-dimension-radar-row", "maturity-v25-compact-dimension-radar", "maturity-v21-capability-radar-layout", "renderResultDimensionRadar(detail)", "renderRadarAnalysis(detail, groups)")) and capability_radar_block.index("maturity-v20-capability-radar") < capability_radar_block.index("maturity-v21-dimension-radar-row") < capability_radar_block.index("renderRadarAnalysis(detail, groups)") and all(token in styles for token in (".maturity-v21-radar-stack", ".maturity-v21-capability-radar-layout", ".maturity-v25-radar-visual-column", ".maturity-v25-compact-dimension-radar", ".maturity-v20-result-distributions")), "the left result column must stack the capability radar and compact four-dimension radar before the right-side layered analysis")
    require("groupBoundaries" not in component and "context.lineWidth = 3.4" not in component and 'context.fillStyle = `${groupColors[groupIndex % groupColors.length]}30`' in component and all(token in styles for token in ('.maturity-v21-capability-radar-layout .maturity-v4-radar-tgm-stats > section[data-radar-group="T"]', "rgba(47, 120, 196, 0.16)", "rgba(116, 103, 184, 0.16)", "rgba(79, 138, 114, 0.16)")), "T/G/M result sections must use clearly distinguishable low-saturation tonal regions without abrupt separator lines")
    require(all(token in styles for token in ("twenty-fifth acceptance: scoring-only scroll", "overflow-y: auto", ".maturity-v15-dimension-grid > header { position: sticky; top: 0; }", ".maturity-v23-score-context", "position: static", ".maturity-v15-score-overview-body { min-height: 0; overflow: hidden; }")), "desktop scoring must keep summary, focus, service tabs and overview stationary while only the dimension column scrolls")
    require(all(token in component for token in ("renderOverallCapabilityTop10", 'title: "L2 能力 Top 10"', "成熟度领先 Top 10", "改进优先 Top 10", "maturity-v36-ranking-columns", "当前成熟度", "目标成熟度", "renderDimensionPriorityTop10", "renderDimensionRankingRows", "leadingRows", "improvementRows", "维度评估 L2 能力 Top 10", "priorityByCapability", "dimensionResults?.[key]", "priorityScore", "renderResultEvaluation", "L1 优势能力域", "L1 重点加强", "四维均衡", "证据基础")) and all(token in styles for token in (".maturity-v33-overall-rankings", ".maturity-v34-overall-list", ".maturity-v36-ranking-columns", ".maturity-v34-result-insights", ".maturity-v33-dimension-grid", ".maturity-v33-dimension-rankings")) and "priorityThreshold" not in component and "dimensionPriorityThreshold" not in component, "results must pair source-backed leading and improvement Top 10 rankings overall, expose current and target maturity as independent columns, and preserve source-backed narrative evaluation without inventing frontend thresholds")
    require(all(token in results_tab_block for token in ("L2 能力分数清单", 'title: "L2 能力 Top 10"', "维度评估 L2 能力 Top 10")) and "总体评估 L2 能力 Top 10" not in results_tab_block and all(token not in results_tab_block for token in ("优先级与分数沿用后端结果", "后端维度聚合与总体优先级")), "result section names must use customer-facing score and ranking language without implementation-owner captions")
    require(all(token in component for token in ("maturityDistribution", "subCategoryResults", "gapItems", "dimensionResults", "evidenceDistribution", "特别是", "位列改进优先首位")) and "差距与优先级均沿用后端结果，不在前端重算。" not in component, "result evaluation must explain maturity distribution, L1 strengths and improvement areas, the leading L2 gap, four-dimension balance and evidence coverage without implementation-owner copy")
    require(all(token in internal_details_block for token in ("评估证据", "已填报", "未填报", 'row.status === "scored" ? "已完成"', 'row.status === "not_applicable" ? "不适用"', 'const isService = row.itemType === "SERVICE"', 'const typeLabel = isService ? ""')) and '${escapeHtml(row.itemType)}' not in internal_details_block, "internal score details must hide raw SERVICE labels, localize row status and show whether assessment evidence was submitted")
    require(all(token in styles for token in (".maturity-v19-dimension-summary > div strong", "font-size: 24px", ".maturity-v3-l2-summary dl > .is-current dd > span", "color: #0878d9", ".maturity-v3-l2-summary dl > .is-target dd > span", "color: #a3681f", ".maturity-v5-focus-batch-state", "font-size: 12px", ".maturity-v15-score-feedback", "min-height: 52px")), "L2 metrics, downstream status text and compact rubric definitions must preserve the requested hierarchy and readable emphasis")
    require(all(token in frontend_spec for token in ("第十九轮复核闭环、结果首屏与评分锁定裁定", "全能力分组雷达优先")) and all(token in global_plan for token in ("FE-R117", "FE-R118", "FE-R119", "FE-R120", "FE-R121")) and all(token in business_spec for token in ("0.1.30", "适用评估点 / 全部评估点", "后端差距候选", "本轮无评分规则变化")), "the nineteenth-round baseline must remain documented after the twentieth-round correction")
    require(all(token in frontend_spec for token in ("第二十轮结果信息架构、共享滚动与检查语义裁定", "applicable / total", "completed / applicable", "四维优先改进 Top 10", "无需逐项确认")) and all(token in global_plan for token in ("FE-R122", "FE-R123", "FE-R124", "FE-R125", "FE-R126")) and all(token in business_spec for token in ("0.1.31", "完成评估", "共享项目滚动", "本轮无评分规则变化")), "all three maturity documents must synchronize result IA, review semantics, denominator ownership, backend-only priority and shared scoring scroll")
    require("成熟度差距" not in result_summary_block and "目标达成率" not in result_summary_block and "当前成熟度" not in result_summary_block and "目标指数" not in result_summary_block and "同粒度后端聚合" not in result_summary_block and "分层评价" not in result_summary_block and all(token in result_summary_block for token in ("目标成熟度", "maturity-v25-target-maturity", "targetLevel", "targetIndex", "适用性", "评估进度", "能力类别评分", "maturity-v27-category-score")), "the result lead strip must avoid duplicating current maturity and keep T/G/M code, score and target in one compact category-score group")
    require(all(token in maturity_py for token in ("target_dimension_conflicts", "targetDimensionConflicts", "target_below_current", "targetBelowCurrent", "minimumTargetDimensions", "statisticsReady", "resultAvailability")) and all(token in component for token in ("scoreTargetConflict", "scoringNavigationBlocked", "targetConflict: true", "targetConflictMessage", "不能低于当前状态")), "backend same-dimension target validation and frontend navigation must share one authoritative conflict contract")
    require(all(token in results_tab_block for token in ('!statisticsReadyForDisplay(detail)', "评分完整前不输出成熟度统计、雷达或优先级", "open-review-tab")) and all(token in component for token in ("function statisticsReadyForDisplay", 'summary.statisticsReady === true', '["completed", "reported", "archived"]', "summary.notScoredCount", "detail?.resultStale", "const blockingCount", "const canComplete")) and all(token in complete_assessment_block for token in ("liveSummary.statisticsReady !== true", "finalSummary.statisticsReady !== true")), "only incomplete applicable scores or backend target conflicts may block project completion and result statistics")
    require(all(token in review_tab_block for token in ("targetConflicts", "incomplete", "notApplicable", "noEvidenceInformation", "reviewGroups", "按问题类型核对", "已完成项已隐藏")) and all(token in component for token in ("maturity-v23-review-group", 'data-maturity-review-group=', "renderReviewQueueGroup", "返回评分")), "score checking must group target conflicts, incomplete items, not-applicable checks and no-evidence information into collapsible sections")
    require(all(token in project_search_data_block for token in ('["L0", "L1"].includes(categoryCapabilityLevel(item))', 'type: "L2"', 'type: "FOCUS"', 'type: "SERVICE"', "focusServiceMappings", "scoreItems")) and "querySelector" not in project_search_data_block and all(token in component for token in ("data-maturity-project-search", "open-project-object-result", "搜索能力、关注点或服务")), "project-local search must use template business objects instead of DOM text or cross-project inference")
    require("data-maturity-l2-applicability" in l2_summary_block and "适用评估点 / 全部评估点" in l2_summary_block and "maturity-v20-applicability-summary[data-maturity-l2-applicability]" in styles, "L2 scoring summary must visibly retain applicable/total beside completed/applicable")
    require(all(token in component for token in ("controlledDemoRevision", "storedProject.controlledDemoRevision", "locallyStored: false")) and all(token in maturity_py for token in ("remaining_target_conflicts", 'project_profile: str = "development"', 'normalized_profile = "delivery"', '"demo-project-002"')) and all(token in api_server_source for token in ("maturity_workspace_project_profile", 'RUNTIME_LABEL == "bundle"', "project_profile=maturity_workspace_project_profile()")) and "projection_api.maturity_workspace_response()" in bundle_server_source, "development and delivery runtimes must select the two V1.6 controlled projects without artificial target conflicts")
    require(all(token in component for token in ("function renderFeedback", "maturity-v24-feedback", "toastRoute", "normalizedRoute", "dismiss-feedback")) and 'insertAdjacentHTML("beforeend"' not in feedback_block and all(token in styles for token in (".maturity-v24-feedback", "grid-template-columns: auto minmax(0, 1fr) auto")), "maturity feedback must stay inside the owning route and must not float over the global top-right shell")
    require("maturity-v22-hierarchy-target" in component and all(token in styles for token in (".maturity-v22-hierarchy-target", "rgba(164, 118, 48, 0.11)", "font-size: 18px")), "L0, L1 and L2 hierarchy statistics must visibly emphasize the backend target level")
    require(all(token in styles for token in (".maturity-v22-point-summary", ".maturity-v22-point-summary > div", "grid-template-columns: repeat(2, minmax(0, 1fr))", ".maturity-v19-dimension-summary")), "assessment-point status and dimension means must share the same grouped summary grammar")
    require(all(token in frontend_spec for token in ("第二十一轮正式统计门禁、纵向雷达与局部对象搜索裁定", "statisticsReady", "目标等级不得低于当前评分计算等级")) and all(token in global_plan for token in ("FE-R127", "FE-R128", "FE-R129", "FE-R130", "FE-R131")) and all(token in business_spec for token in ("0.1.32", "结果统计不可用", "L0 / L1 / L2 / 关注点 / 安全技术服务")), "all three maturity documents must synchronize the twenty-first-round business gate, vertical radar composition and scoped search contract")
    require(all(token in frontend_spec for token in ("第二十二轮反馈槽、受控 demo 冲突数与 L2 摘要顺序裁定", "controlledDemoRevision", "当前成熟度、目标成熟度、评估维度均值、评估点情况")) and all(token in global_plan for token in ("FE-R132", "FE-R133", "FE-R134", "FE-R135")) and all(token in business_spec for token in ("0.1.33", "固定生成 3 个目标等级冲突", "短时全局反馈进入顶部反馈槽")), "all three maturity documents must synchronize feedback ownership, exact demo conflict count, hierarchy target emphasis and L2 metric order")
    require(results_tab_block.index("${renderResultSummary(detail)}") < results_tab_block.index("${renderCapabilityRadar(detail)}") < results_tab_block.index('className: "maturity-v23-capability-heat"') < results_tab_block.index('className: "maturity-v23-overall-priority maturity-v33-overall-rankings-section"') < results_tab_block.index("${renderDimensionPriorityTop10(detail)}") and all(token in component for token in ("renderCollapsibleResultSection", "maturity-v23-result-section", "按 T / G / M 展开", "data-radar-group")), "result analysis must order the grouped collapsible heat table, backend overall priority and four-dimension priority after the radar suite")
    require("maturity-v4-radar-axis-details" not in capability_radar_block and all(token in component for token in ("function renderCapabilityHeatTable(detail)", "capabilityRadarGroups(detail)", "maturity-v23-heat-group")), "L2 exact values must have one T/G/M-grouped heat-table owner instead of a duplicate radar details list")
    require(all(token in component for token in ("const directoryTree = model.root?.querySelector(\".maturity-v4-directory-tree\")", "directoryTop", "directoryLeft", "directoryTree.scrollTop = state.directoryTop")), "directory selection rerenders must preserve the explicit maturity directory scroll position")
    require(all(token in component for token in ("maturity-v23-score-context", "data-maturity-fixed-score-context", "syncFixedScoreContextPosition", "--maturity-v23-score-context-height")) and all(token in styles for token in (".maturity-v23-score-context > .maturity-v3-l2-summary {\n  height: auto;\n  min-height: 94px;", ".maturity-v4-score-workbench > .maturity-v23-score-context {\n    min-height: 0;\n    flex: 0 0 auto;", ".maturity-v23-score-context {\n    position: static;", "scrollbar-gutter: stable", ".maturity-v12-score-dimensions {\n    height: auto;", "overflow: visible;\n    overscroll-behavior: auto;", ".maturity-v12-score-side {\n    height: max-content;")), "the natural-height L2 context must precede the single scrolling score form whose overview remains sticky")
    require(all(token in scoring_block for token in ("directFocusAssessment", 'sourceMode === "DIRECT"', '${directFocusAssessment ? ""', "maturity-v4-focus-applicability")) and 'filter((item) => item.focusId === focusId);' in component and "关注点自身" in scoring_block, "a direct FOCUS assessment must use the title-owned applicability control and must not render a one-item pseudo service tab")
    require(all(token in maturity_py for token in ("invalid_na_reason_count", 'is_complete = True if not is_applicable', "scored_item_count == applicable_item_count", "target_below_current_count == 0")) and "and invalid_na_reason_count == 0" not in maturity_py and all(token in review_tab_block for token in ("不适用说明、评估说明和证据材料均为可选", "不阻塞完成评估")), "not-applicable reasons and evidence must remain informational while applicable completion and target-floor conflicts own the completion gate")
    require(all(token in frontend_spec for token in ("第二十三轮结果分组、评分上下文与检查门禁裁定", "成熟度热力表 → 总体优先级 → 维度优先级", "不适用与无证据不阻塞")) and all(token in global_plan for token in ("FE-R136", "FE-R137", "FE-R138", "FE-R139")) and all(token in business_spec for token in ("0.1.35", "按问题类型分组折叠", "不适用说明为可选")), "all three maturity documents must synchronize result section ownership, stable scoring context, directory position and the revised completion gate")
    require(all(token in project_list_block for token in ("<h2>评估项目</h2>", "renderTemplateManager()")) and all(token in template_manager_block for token in (">评估模板</h2>", "全部模板", "自定义模板", "导入任务", "new-template", "trigger-global-template-import", "新增模板", "导入自定义模板", "已生效的项目模板保留原快照，调整范围请创建独立副本")) and all(token in component for token in ("export-global-template", "查看快照", "创建副本", "用此模板建项目")) and "模板管理将在正式持久化阶段开放" not in component, "the maturity homepage must visibly own project progress and a standalone custom-template create/import/export manager")
    require(all(token in component for token in ("function createStandaloneTemplateWorkspace(", "templateWorkspace: true", "hiddenFromProjectList: true", "publishedFromProjectId", "publishedFromProjectName", 'detail.template.status !== "validated"', "模板管理新增", "项目：")), "standalone templates must reuse the project graph editor while validated project templates publish into template management with project provenance")
    require(all(token in component for token in ("templateLibraryRecords", "templateImportHistory", "importTemplateToLibrary", "workbookExchange", "workbookBlob", "scoreImportIssues", "上传评分文件", "SCORE_FILE_IMPORTED", "评分标题和评分列")) and all(token in maturity_py for token in ("MATURITY_INFO_SHEET", "MATURITY_ASSESSMENT_SHEET", "standard_template_import_forbidden", "template_contains_scores", "custom_template_metadata_required", "containsCustomerInformation", "_merged_value_map")), "business XLSX exchange must separate custom-template structure from project scoring, record score imports, and preserve merged-cell relationships")
    require(all(token in complete_assessment_block for token in ("requestMaturityCalculation", "completedProject", "completedEntries", 'model.activeTab = "results"', "不适用与无证据项未作为阻断项")) and all(token in component for token in ("toastRoute", "normalizedRoute", "model.toastRoute !== nextRoute")), "completion must calculate and validate a cloned formal candidate before committing project status")
    require(all(token in component for token in ("function renderLevelScore", 'label = "成熟度指数"', 'const scoreLabel = normalizedLevel === "N/A" ? "不适用" : `${label} / 5.00`', "${escapeHtml(scoreLabel)}")) and "目标指数" not in result_summary_block and all(token in styles for token in (".maturity-v22-maturity-summary .maturity-v24-level-score", ".maturity-v25-target-maturity > div")) and capability_radar_block.index("maturity-v20-capability-radar") < capability_radar_block.index("maturity-v21-dimension-radar-row"), "execution and result level/index readouts must keep distinct visual roles while rendering explicit N/A semantics")
    segments = (".maturity-home-views", ".maturity-v2-result-views", ".maturity-report-modes")
    selectors = [rule.partition("{")[0].strip() for rule in native_styles.split("}")]
    require(all(token in component for token in (">客户评估结果</button>", ">评分明细清单</button>"))
            and "客户结果</button>" not in component and "内部明细</button>" not in component
            and all(any(selector.endswith(suffix) and all(name in selector for name in segments)
                        for selector in selectors) for suffix in (") button", ") button.is-active"))
            and ".maturity-v2-result-views { margin:0" in native_styles,
            "management, report and named customer/detail results must share native segmented controls")
    require(all(token in report_tab_block for token in ("maturity-v37-report-shell", "renderReportOverall(reportDetail)", "renderReportCategoryCoverage(reportDetail)", "renderReportPriorityTable(reportDetail)", "renderReportResultAppendix(reportDetail)", "data-maturity-capability-radar", "data-maturity-result-radar")) and all(token in component for token in ("评估概况", "关键发现", "提升建议", "下一步计划", "data-maturity-report-field", "能力类别评分", "Boolean(text(report.html).trim())", "Boolean(text(report.markdown).trim())")) and "report-limitations" not in component and "口径与限制" not in report_tab_block and component.count('data-maturity-action="download-report"') == 2 and all(token in component for token in ('data-format="markdown"', 'data-format="html"', 'if (format === "markdown") downloadBlob', 'if (format === "html") downloadBlob')) and all(token in styles for token in (".maturity-v37-report-shell", ".maturity-v37-report-nav", ".maturity-v37-report-dashboard", ".maturity-v37-report-narrative", ".maturity-v37-report-appendix", ".maturity-v37-report-appendix .maturity-v23-result-section-meta", ".maturity-v37-report-appendix .maturity-v2-internal-details summary small { display: none; }", "project identity is owned by the shared page header", "top: 52px", "top: 60px")) and ".maturity-v1-project-page:has(.maturity-v37-report-shell) .maturity-v21-project-tab-row" not in styles and 'data-format="json"' not in component and 'data-format="package"' not in component and all(token in report_config for token in ("markdown:", "html:", "sapd-maturity-report-model-v2", "executiveSummary", "keyFindings", "managementRecommendations", "nextSteps", "radar_suite", "score_appendix")) and "json:" not in report_config, "assessment report UI and configuration must expose the selected executive workspace, editable narratives, real result radars, full appendices without the removed limitations card, stable tabs and two independent Markdown/HTML downloads")
    require(all(token in component for token in ("function formalAssessmentReady(detail)", "function reportMatchesCurrentAssessment(detail, report)", "async function restorePersistedReports()", "refreshHydratedAssessments", "getMaturityReportArtifact", "reportRun.inputHash", "reportVersion.resultHash", 'operation: updateMode ? "update" : "create"', 'updateMode ? "更新评估报告" : "生成评估报告"')) and "detail.result = clone(report" not in component and all(token in api_server_source for token in ("maturity_report_storage_root", "persist_maturity_report_artifact", "load_maturity_report_artifact", "create_and_persist_maturity_report", 'report.get("ok") is not True')) and "if (!detail.report) generateReport(detail);" not in component, "refresh must recalculate current scores before restoring only a hash-matched formal report and must never replace the live result with report data")
    require(all(token in data_client for token in ("inputHash", "resultHash", 'params.set("input_hash"', 'params.set("result_hash"')) and all(token in api_server_source for token in ("input_hash", "result_hash", "matches_result_version", "calculation_run.get(\"inputHash\")", "report_version.get(\"resultHash\")")), "report restoration must search local history by the live input and result hashes instead of assuming the latest artifact matches")
    require(all(token in component for token in ("FORMAL_RESULT_TAB_IDS", "renderFormalAssessmentBlocked", "formalAssessmentReady(detail)", "评估尚未正式完成")) and all(token in maturity_py for token in ("assessment_incomplete", "assessment_must_be_completed_before_report_generation")), "incomplete assessments must not expose result/report tabs or generate report artifacts")
    require("na_reason_missing" not in maturity_py and "summary.get(\"invalidNaReasonCount\") == 0" not in maturity_py and "summary.get(\"confirmedCount\") == summary.get(\"applicableItemCount\")" not in maturity_py, "optional not-applicable reasons and evidence must not re-enter completion through import or report gates")
    require(all(token in frontend_spec for token in ("第二十四轮首页、模板资产、结果层级与报告快照裁定", "项目进展", "Markdown 与自包含 HTML")) and all(token in global_plan for token in ("FE-R140", "FE-R141", "FE-R142", "FE-R143", "FE-R144", "FE-R145")) and all(token in business_spec for token in ("0.1.36", "始终创建新的 `CUSTOM` 副本", "汇报型报告快照")), "all three maturity documents must synchronize round 24 feedback, template, result and report contracts")
    require(all(token in frontend_spec for token in ("第四十四轮节点定义与共享模板资产闭环", "草稿、配置和校验失败阶段不得进入首页模板资产列表", "原件只能回到项目继续优化", "节点定义（可选）")) and all(token in global_plan for token in ("FE-R211", "FE-R212", "FE-R213", "FE-R214")) and all(token in business_spec for token in ("0.1.53 节点定义与共享模板资产闭环", "项目内自定义模板只有通过复核校验并发布后", "不展示“在右侧完成”")), "all three maturity documents must synchronize node-definition editing, compact inspector and shared-template publication contracts")
    require(all(token in frontend_spec for token in ("第二十五轮评分滚动、结果雷达与目标摘要裁定", "客户评估结果", "评分明细清单")) and all(token in global_plan for token in ("FE-R146", "FE-R147", "FE-R148", "FE-R149")) and all(token in business_spec for token in ("0.1.38", "只有组织与角色、制度与流程、平台与工具、数据与信息四维打分区域上下滚动", "目标成熟度")), "all three maturity documents must synchronize round 25 score-scroll ownership, nested radar layout, compact target summary and result tab names")
    require('detail?.project?.templateType === "base" || detail?.template?.type === "base"' in display_template_name_block and 'return "SAPD标准模板"' in display_template_name_block and "detail.project" not in display_template_name_block.split("return", 1)[0], "base projects must use the canonical current default-template display name without mutating project records")
    home_rule = native_styles.split("#app .maturity-v1-list-page .maturity-v26-home-grid", 1)[-1].split("}", 1)[0]
    require("maturity-v26-home-grid" in project_list_block
            and "知识快照" not in overview_block
            and ".maturity-v1-overview-grid {\n  grid-template-columns: minmax(0, 2fr) minmax(300px, 1fr)" in styles
            and all(token in "".join(home_rule.split()) for token in ("grid-template-columns:minmax(0,1fr)", "grid-template-rows:autoauto", "height:auto"))
            and ".maturity-v26-home-grid > section" in native_styles
            and all(token in project_list_block for token in ('["projects", "评估项目"]', '["templates", "模板与导入"]',
                                                             'data-maturity-action="set-home-view"', 'aria-pressed='))
            and all(token in native_styles for token in ('[data-home-view=projects] > .maturity-v24-template-manager,',
                                                        '[data-home-view=templates] > .maturity-v26-project-hub { display:none }')),
            "the maturity homepage must switch between full-width projects and templates, while project overview retains its two-to-one project/progress layout and hides knowledge snapshot metadata")
    require(all(token in styles for token in ("grid-template-rows: 18px minmax(0, 1fr)", ".maturity-v22-maturity-summary .maturity-v24-level-score > span > b", "font-size: var(--maturity-l2-readout-size, 26px) !important", "@container maturity-score-workbench (max-width: 760px)", ".maturity-v22-maturity-summary > div + div")), "all four L2 summary headings must share one title rail, level/index values must use the same main number size, and narrow workbenches must stack groups without overlap")
    require('const currentLevelName = LEVEL_NAMES[currentLevel] || ""' in result_summary_block and 'Number(canvas.dataset.radarHeight || 390)' in component and 'Number(canvas.dataset.radarRadius || 150)' in component and 'cssWidth * 0.34' in component and 'cssHeight / 2 - labelOffset - 8' in component and all(token in styles for token in ("grid-template-rows: auto minmax(440px, 1fr)", ".maturity-v25-compact-dimension-radar aside dl", "grid-template-columns: repeat(2, minmax(0, 1fr))")), "result title and the radar visual column must use the named level, an enlarged label-safe four-dimension radar, report-specific geometry and compact value cards")
    require(all(token in frontend_spec for token in ("第二十六轮评分滚动、摘要基线与双栏首页裁定", "评分表单是唯一纵向滚动所有者", "SAPD标准模板")) and all(token in global_plan for token in ("FE-R150", "FE-R151", "FE-R152", "FE-R153", "FE-R154", "FE-R155")) and all(token in business_spec for token in ("0.1.39", "完整评分表单是唯一纵向滚动区域", "项目情况 `2/3`")), "all three maturity documents must synchronize round 26 scroll ownership, summary alignment, radar scale, named result and workspace proportions")
    require(all(token in frontend_spec for token in ("第二十七轮外层滚动、摘要排版、能力类别评分与双格式报告裁定", "项目页外层容器是唯一纵向滚动所有者", "能力类别评分")) and all(token in global_plan for token in ("FE-R156", "FE-R157", "FE-R158", "FE-R159", "FE-R160")) and all(token in business_spec for token in ("0.1.40", "项目页外层容器是唯一纵向滚动所有者", "Markdown 与 HTML 两个独立导出按钮")), "all three maturity documents must synchronize round 27 outer scrolling, aligned metrics, dense overview, category scores and dual report exports")
    require(all(token in styles for token in ("twenty-eighth acceptance: independent current/target maturity cells", "grid-template-columns: minmax(220px, 1.02fr) minmax(280px, 1fr)", "grid-template-rows: minmax(76px, 1fr)", ".maturity-v22-maturity-summary dd > .maturity-v24-level-score", "@container maturity-score-workbench (max-width: 1130px)")), "current and target maturity must own full-height cells with enough width and an explicit responsive fallback")
    require(all(token in frontend_spec for token in ("第二十八轮当前与目标成熟度独立单元裁定", "不得跨过中间分隔线")) and all(token in global_plan for token in ("FE-R161", "独立内容边界")) and all(token in business_spec for token in ("0.1.41", "本轮无评分规则变化")), "all three maturity documents must synchronize the round 28 current/target cell geometry without changing scoring rules")
    require(all(token in styles for token in ("twenty-ninth acceptance: complete L2 dimension labels and aligned values", ".maturity-v19-dimension-summary > div > span {\n  overflow: visible;", "text-overflow: clip", "grid-template-rows: 18px 28px", "font-variant-numeric: tabular-nums", "@container maturity-score-workbench (max-width: 480px)")), "L2 dimension means must keep all four full business labels and align their tabular values on one value rail without text ellipsis")
    require(all(token in frontend_spec for token in ("第二十九轮 L2 四维均值完整标签与数值基线裁定", "组织与角色", "不得把标签压成")) and all(token in global_plan for token in ("FE-R162", "完整业务标签")) and all(token in business_spec for token in ("0.1.42", "四维均值", "本轮无评分规则变化")), "all three maturity documents must synchronize the round 29 L2 dimension-label and value-baseline contract")
    require(all(token in styles for token in ("thirtieth acceptance: keep L2 dimension values on one row", "grid-template-columns: minmax(260px, 0.85fr) minmax(300px, 1.4fr) minmax(220px, 0.85fr)", "@container maturity-score-workbench (max-width: 480px)", "grid-template-columns: repeat(4, minmax(0, 1fr))")), "wide and medium L2 workbenches must reserve a four-column dimension rail and defer the two-row fallback to true narrow widths")
    require(all(token in frontend_spec for token in ("第三十轮 L2 四维均值单行与摘要宽度裁定", "480px")) and all(token in global_plan for token in ("FE-R163", "同一数值行")) and all(token in business_spec for token in ("0.1.43", "同一数值行", "本轮无评分规则变化")), "all three maturity documents must synchronize the round 30 single-row L2 dimension layout contract")
    require(all(token in styles for token in ("thirty-first acceptance: narrow point status and align each L2 readout group", "--maturity-l2-readout-size: 28px", "minmax(210px, 0.65fr)", ".maturity-v22-maturity-summary > div {\n  justify-items: stretch;\n  text-align: left;", ".maturity-v22-maturity-summary dt {\n  width: 100%;\n  justify-content: flex-start;\n  text-align: left;", ".maturity-v22-maturity-summary dd {\n  width: 100%;\n  justify-content: center;\n  text-align: center;", ".maturity-v22-point-summary > div {\n  width: 100%;\n  display: grid;", "align-self: center")) and "maturity-project-info-profile-20260720-1" in (ROOT / "frontend" / "capability-browser" / "index.html").read_text(encoding="utf-8"), "current and target maturity titles must align left while their readouts stay centered, share the maturity/dimension token and allocate less width to point status")
    require(all(token in native_styles for token in (
        ".maturity-v3-l2-summary {", "--maturity-l2-readout-size:15px", "--maturity-l2-readout-size:13px",
        "var(--maturity-l2-readout-size)/1.25", "minmax(0,1.05fr) minmax(0,1.65fr) minmax(0,1fr)",
        ".maturity-v3-l2-identity {", "grid-column:1 / -1", ".maturity-v3-dimension-summary > div > span",
        ".maturity-v37-report-dashboard", "grid-template-columns:repeat(2,minmax(0,1fr))")),
        "R5.2 must keep a shared L2 readout size, full-width identity, legible dimensions and the report comparison row")
    require("scoring overview: pin below the project header without the static L2 summary offset" in styles and ".maturity-v12-score-side {\n    top: 108px;\n  }" in styles and "maturity-project-info-profile-20260720-1" in (ROOT / "frontend" / "capability-browser" / "index.html").read_text(encoding="utf-8"), "the scoring overview must stay pinned below the project header without adding the static L2 summary height")
    require(all(token in overview_block for token in ("总体完成", "总计 ${progress.capabilityTotalCount} · 适用 ${progress.capabilityCount}", "总计 ${progress.focusTotalCount} · 适用 ${progress.focusCount}", "总计 ${progress.itemTotalCount} · 适用 ${progress.applicableItemCount}", "修改评估分数", "visibleProjectHistory", "每页 3 条", "renderUnlockConfirmation")) and "maturity-v10-project-identity" not in overview_block and all(token in component for token in ("LOCKED_ASSESSMENT_STATUSES", "unlockAssessmentForEditing", 'detail.project.status = "score_review"', "ASSESSMENT_UNLOCKED", "ASSESSMENT_COMPLETED", 'detail.project.changeHistory = list(detail.project.changeHistory);', 'action === "step-project-history"')) and any(token in component for token in ('detail.project.readOnly = true', 'persistedDetail.project.readOnly = true')) and all(token in project_search_block for token in ("page-search-control", "page-search-input-shell", "page-search-match-status", "step-project-search")) and all(token in styles for token in ("compact equal-height cards, paged history and capability-mapping search grammar", ".maturity-v32-project-history > footer", "width: var(--page-local-search-width", ".maturity-v32-unlock-modal", ".maturity-v21-project-search.page-search-control")) and '"readOnly": status in {"completed", "reported", "archived"}' in maturity_py and "maturity-project-info-profile-20260720-1" in (ROOT / "frontend" / "capability-browser" / "index.html").read_text(encoding="utf-8"), "completed assessments must expose compact equal-height cards, unbounded paged history, confirmed score unlocking and the capability-mapping local-search grammar")
    require(all(token in overview_block for token in ("编辑项目信息", "renderProjectInfoEditor(detail)")) and all(token in component for token in ("function openProjectInfoEditor", "function saveProjectInfo", "PROJECT_INFO_UPDATED", "customerContextSnapshot", "invalidateResult: true", "invalidateReport: true", "scheduleCalculation(detail)", "计划结束时间不能早于开始时间")) and '["name", "organization", "owner", "assessors", "customerCharacteristics", "constraints"].forEach' not in component and all(token in styles for token in (".maturity-v37-project-heading-actions", ".maturity-v37-project-edit-workspace")), "project overview must edit and persist project metadata without seed hydration rolling user fields back")
    overview_download = component.split("async function confirmOverviewReportDownload(detail)", 1)[1].split("function updateScoreEntry", 1)[0]
    require("generateReport(" not in overview_download and "await downloadReport(" in overview_download,
            "the overview only downloads an existing verified report")
    require(all(token in overview_block for token in ("renderReportDownloadConfirmation", "reportDownloadAvailable", "assessmentLocked && reportMatchesCurrentAssessment(detail, detail.report)", "!detail.reportNarrativeDirty", "index === 5 && reportDownloadAvailable", "下载评估报告")) and all(token in component for token in ("confirmOverviewReportDownload", "request-overview-report-download", "confirm-overview-report-download", "maturity-report-download-format", "确认并下载", "reportCapabilityRadarGroups", "reportRadarData", "TAB_STORAGE_KEY", "rememberedProjectTab", "rememberProjectTab", "nextIndex = (index + 1) % normalizedValues.length")) and all(token in styles for token in (".maturity-v33-report-download-entry", ".maturity-v33-report-download-modal", "grid-template-rows: 26px minmax(15px, auto) 28px")) and ".maturity-v1-project-page:has(.maturity-v37-report-shell) > .maturity-v1-project-body" not in styles and "maturity-project-info-profile-20260720-1" in (ROOT / "frontend" / "capability-browser" / "index.html").read_text(encoding="utf-8"), "completed assessments must place report download under step six, restore the active project tab, share page-body geometry and render report-page radars with the same adjacent-axis rule as HTML")
    require(all(token in frontend_spec for token in ("第三十二轮项目概览、完成后解锁与局部搜索裁定", "修改评估分数", "最近修改记录")) and all(token in global_plan for token in ("FE-R165", "FE-R166", "FE-R167", "FE-R168")), "the frontend contracts must synchronize equal-height overview cards, layered progress, confirmed unlocking, history and shared local search")
    require(all(token in frontend_spec for token in ("第三十三轮结果排行与评分明细术语裁定", "左右并列", "成熟度领先 Top 10", "改进优先 Top 10", "需要加强的 L1 能力域", "已填报 / 未填报")) and all(token in global_plan for token in ("FE-R169", "FE-R170", "FE-R171", "FE-R183", "前端不得引入新的优先级阈值")), "the frontend contracts must synchronize source-backed leading/improvement rankings, narrative evaluation and Chinese internal-detail terminology")
    require(all(token in component for token in ("ROADMAP_STATUSES", "improvementRoadmapRows", "renderImprovementRoadmap", "data-maturity-roadmap-field", "improvementRoadmap: improvementRoadmapRows(detail)", "内容待更新")) and "dueDate" not in component.split("function improvementRoadmapRows", 1)[1].split("function templateLibraryRecords", 1)[0] and all(token in styles for token in ("official gap-to-action improvement roadmap", ".maturity-v35-roadmap-scroll", "overflow-x: auto", ".maturity-v35-roadmap-table")) and all(token in maturity_py for token in ("IMPROVEMENT_ROADMAP_STATUSES", '"improvementRoadmap": improvement_roadmap', "roadmap_rows_html", "## 改进路线图")) and "完成期限" not in maturity_py.split("def create_maturity_report_snapshot", 1)[1] and "improvement_roadmap" in report_config, "the result page must persist an official-gap-based improvement roadmap without a completion-date field and synchronize it into the report snapshot")
    require(all(token in frontend_spec for token in ("第三十六轮改进路线图与报告同步裁定", "按 `capabilityId`", "Markdown、自包含 HTML")) and all(token in global_plan for token in ("FE-R184", "改进路线图", "纳入快照哈希")), "the frontend contracts must synchronize the source-owned improvement roadmap and dual-format report parity")
    require(all(token in frontend_spec for token in ("第三十一轮 L2 摘要组内居中与评估点收窄裁定", "每个子格水平居中")) and all(token in global_plan for token in ("FE-R164", "评估点情况")) and all(token in business_spec for token in ("0.1.44", "共享 `28px` 主读数 token", "本轮无评分规则变化")), "all three maturity documents must synchronize the round 31 centered-readout and point-width contract")
    require(all(token in frontend_spec for token in ("第三十九轮项目信息编辑与开发/交付测试数据分层裁定", "development", "delivery")) and all(token in global_plan for token in ("FE-R191", "FE-R192", "development=5", "delivery=2")) and all(token in business_spec for token in ("0.1.49", "项目信息维护", "测试数据环境分层")), "all three maturity documents must synchronize project metadata editing and the five-development/two-delivery test-data contract")

    print(json.dumps({
        "result": "pass",
        "checks": 236,
        "baseStats": base["stats"],
        "fourDimensionIndex": result["summary"]["currentIndex"],
        "targetAchievementRate": result["summary"]["targetAchievementRate"],
        "algorithmVersion": result["calculationRun"]["algorithmVersion"],
        "scoreExchangeStatus": score_import["batch"]["status"],
        "reportStatus": report["status"],
    }, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
