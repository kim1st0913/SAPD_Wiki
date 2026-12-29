#!/usr/bin/env python3
from __future__ import annotations

import base64
import copy
import json
import sys
from io import BytesIO
from pathlib import Path

from openpyxl import load_workbook


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from sapd_wiki.maturity import (  # noqa: E402
    build_maturity_workspace,
    export_maturity_score_exchange,
    export_maturity_template_exchange,
    import_maturity_score_exchange,
    import_maturity_template_exchange,
)


def require(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def workbook(package: dict):
    return load_workbook(BytesIO(base64.b64decode(package["workbookBase64"])), data_only=False)


def mutate(package: dict, mutation) -> dict:
    value = workbook(package)
    mutation(value)
    output = BytesIO()
    value.save(output)
    changed = copy.deepcopy(package)
    changed["workbookBase64"] = base64.b64encode(output.getvalue()).decode("ascii")
    return changed


def scored_entries(template: dict) -> list[dict]:
    return [
        {
            "scoreItemId": item["id"],
            "isApplicable": True,
            "elements": {key: (list(item.get("allowedLevels") or ("L1", "L2", "L3", "L4", "L5"))[1] if len(list(item.get("allowedLevels") or ("L1", "L2", "L3", "L4", "L5"))) > 2 else list(item.get("allowedLevels") or ("L1", "L2", "L3", "L4", "L5"))[0]) for key in ("organization", "process", "tool", "data")},
            "dimensionNotes": {"organization": "当前组织说明", "process": "当前流程说明", "tool": "当前工具说明", "data": "当前数据说明"},
            "reviewElements": {},
            "targetElements": {key: list(item.get("allowedLevels") or ("L1", "L2", "L3", "L4", "L5"))[-1] for key in ("organization", "process", "tool", "data")},
            "targetDimensionNotes": {"organization": "目标组织说明", "process": "目标流程说明", "tool": "目标工具说明", "data": "目标数据说明"},
            "status": "scored",
        }
        for item in template["scoreItems"]
    ]


def main() -> int:
    capability = json.loads((ROOT / "frontend" / "capability-browser" / "public" / "data" / "capability-workbench.json").read_text(encoding="utf-8"))
    component = (ROOT / "frontend" / "capability-browser" / "components" / "MaturityAssessmentWorkbench.js").read_text(encoding="utf-8")
    workspace = build_maturity_workspace(capability)
    template = workspace["template"]
    project = next(iter(workspace["projectDetails"].values()))["project"]

    standard_export = export_maturity_template_exchange({"template": template})
    require(standard_export["ok"] and standard_export["fileName"].endswith(".xlsx"), "standard template must export as XLSX")
    standard_book = workbook(standard_export["package"])
    require(standard_book.sheetnames == ["模板基础信息", "评估模板"], "workbook must contain exactly two business sheets")
    require(len(standard_book["评估模板"].merged_cells.ranges) > 20, "hierarchy relationships must be represented by merged business cells")
    visible = " ".join(str(cell.value or "") for sheet in standard_book.worksheets for row in sheet.iter_rows() for cell in row)
    require(all(token not in visible for token in ("模板 ID", "快照 ID", "结构哈希", "客户名称", project["id"])), "workbook must not expose developer or customer fields")
    require("文件用途" not in visible, "basic information must not expose the internal file-purpose field")
    require("评分标题和评分列必须保留" in visible, "template workbook must explain that score headers stay while score cells remain empty")
    require(any("标准模板,自定义模板" in str(rule.formula1) and "B3" in str(rule.sqref) for rule in standard_book["模板基础信息"].data_validations.dataValidation), "template type must provide a standard/custom dropdown")
    require(not import_maturity_template_exchange({"exchange": standard_export["package"]})["ok"], "standard template must not be accepted as a custom-template import")

    def convert_standard_to_custom(value):
        info = value["模板基础信息"]
        info["B2"] = "业务自定义模板"
        info["B3"] = "自定义模板"
        info["B5"] = "由业务人员维护的自定义能力、关注点和服务关系。"

    converted_custom = import_maturity_template_exchange({"exchange": mutate(standard_export["package"], convert_standard_to_custom)})
    require(converted_custom["ok"], "standard workbook must become importable after selecting custom type and filling a new name and description")
    converted_item = converted_custom["template"]["scoreItems"][0]
    require(
        converted_custom["template"]["rubricVersion"] == "sapd-maturity-custom-generic-rubric-v3-2026-07-30"
        and len(converted_item["rubricEntries"]) == 20
        and {entry["sourceType"] for entry in converted_item["rubricEntries"]} == {"CUSTOM_GENERIC_FALLBACK"},
        "custom workbook import must create the versioned four-dimension by five-level generic rubric",
    )

    custom_template = copy.deepcopy(template)
    custom_template.update({"type": "custom", "readOnly": False, "structureMutable": True, "weightMutable": True, "name": "业务自定义模板", "description": "由业务人员维护的成熟度评估模板。"})
    custom_export = export_maturity_template_exchange({"template": custom_template})
    custom_book = workbook(custom_export["package"])
    require(all(custom_book["评估模板"].cell(3, column).value in {None, ""} for column in range(8, 26)), "custom template export must keep all current/target score fields empty")
    custom_import = import_maturity_template_exchange({"exchange": custom_export["package"]})
    require(custom_import["ok"], "valid custom business workbook must import")
    require(custom_import["template"]["stats"]["scoreItems"] == template["stats"]["scoreItems"], "custom template round-trip must preserve assessment-point grain")
    def edit_focus_merge(book, variant):
        sheet = book["评估模板"]
        outer, inner = focus_ranges
        col, first, last = outer.min_col, outer.min_row, outer.max_row
        if variant == "overlap":
            sheet.merge_cells(start_column=col, end_column=col, start_row=last, end_row=inner.max_row)
            return
        sheet.unmerge_cells(outer.coord)
        if variant == "repeat":
            for row in range(first + 1, last + 1):
                sheet.cell(row, col).value = sheet.cell(first, col).value
            return
        sheet.unmerge_cells(inner.coord)
        sheet.merge_cells(start_column=col, end_column=col, start_row=first, end_row=inner.max_row)

    for column in (4, 5):
        spans = sorted((span for span in custom_book["评估模板"].merged_cells.ranges
                        if span.min_col == column and span.min_row >= 3), key=lambda span: span.min_row)
        focus_ranges = next((a, b) for a, b in zip(spans, spans[1:]) if a.max_row + 1 == b.min_row)
        for variant, code, where in (("repeat", None, None), ("overlap", "merge_overlap", focus_ranges[0].max_row),
                                    ("cross", "merge_hierarchy_invalid", focus_ranges[1].min_row)):
            changed = mutate(custom_export["package"], lambda book: edit_focus_merge(book, variant))
            checked = import_maturity_template_exchange({"exchange": changed})
            if code:
                require(not checked["ok"] and any(e.get("code") == code and e.get("row") == where for e in checked["rowErrors"]),
                        "ambiguous focus merges must identify the affected workbook row")
            else:
                require(checked["ok"] and checked["template"]["stats"] == custom_import["template"]["stats"],
                        "explicit repetition of the same focus must preserve service grain")

    scored_template = mutate(custom_export["package"], lambda value: setattr(value["评估模板"]["I3"], "value", "L3"))
    scored_template_result = import_maturity_template_exchange({"exchange": scored_template})
    require(any(error.get("code") == "template_contains_scores" for error in scored_template_result["rowErrors"]), "template import must reject score data")

    score_export = export_maturity_score_exchange({"project": project, "template": template, "scoreEntries": scored_entries(template)})
    score_import = import_maturity_score_exchange({"project": project, "template": template, "scoreEntries": [], "exchange": score_export["package"]})
    require(score_import["ok"] and score_import["batch"]["status"] == "success" and score_import["batch"]["successCount"] == template["stats"]["scoreItems"], "complete score XLSX must import every assessment point")
    first_round_trip = next(item for item in score_import["scoreEntries"] if item["scoreItemId"] == template["scoreItems"][0]["id"])
    first_allowed_levels = list(template["scoreItems"][0].get("allowedLevels") or ("L1", "L2", "L3", "L4", "L5"))
    expected_first_target = {key: first_allowed_levels[-1] for key in ("organization", "process", "tool", "data")}
    require(first_round_trip["targetElements"] == expected_first_target and first_round_trip["targetDimensionNotes"]["data"] == "目标数据说明" and first_round_trip["dimensionNotes"]["organization"] == "当前组织说明", "score XLSX must round-trip four current/target dimensions and their explanations")
    def make_first_target_equal_current(value):
        sheet = value["评估模板"]
        for current_column, target_column in zip(("I", "J", "K", "L"), ("Q", "R", "S", "T"), strict=True):
            sheet[f"{target_column}3"] = sheet[f"{current_column}3"].value
    equal_target_import = import_maturity_score_exchange({"project": project, "template": template, "scoreEntries": [], "exchange": mutate(score_export["package"], make_first_target_equal_current)})
    equal_target_entry = next(item for item in equal_target_import["scoreEntries"] if item["scoreItemId"] == template["scoreItems"][0]["id"])
    require(equal_target_import["ok"] and equal_target_entry["targetElements"] == equal_target_entry["elements"], "score XLSX must accept target dimensions equal to current dimensions")
    def convert_to_legacy_v21(value):
        sheet = value["评估模板"]
        for merged in list(sheet.merged_cells.ranges):
            if merged.max_row <= 2:
                sheet.unmerge_cells(str(merged))
        for column, label in enumerate(("组织与角色", "制度与流程", "平台与工具", "数据与信息", "目标等级", "评估说明"), start=9):
            sheet.cell(1, column, label)
            sheet.cell(2, column, "")
        for row in range(3, sheet.max_row + 1):
            sheet.cell(row, 13, "L4")
            sheet.cell(row, 14, "旧目标说明")
    legacy_import = import_maturity_score_exchange({"project": project, "template": template, "scoreEntries": [], "exchange": mutate(score_export["package"], convert_to_legacy_v21)})
    legacy_entry = next(item for item in legacy_import["scoreEntries"] if item["scoreItemId"] == template["scoreItems"][0]["id"])
    require(legacy_import["ok"] and legacy_entry["targetElements"] == {key: "L4" for key in ("organization", "process", "tool", "data")} and set(legacy_entry["targetDimensionNotes"].values()) == {"旧目标说明"}, "legacy V2.1 XLSX targets and notes must expand into four target dimensions")
    not_applicable_with_scores = mutate(score_export["package"], lambda value: setattr(value["评估模板"]["H3"], "value", "不适用"))
    not_applicable_result = import_maturity_score_exchange({"project": project, "template": template, "scoreEntries": [], "exchange": not_applicable_with_scores})
    first_entry = next(item for item in not_applicable_result["scoreEntries"] if item["scoreItemId"] == template["scoreItems"][0]["id"])
    require(not_applicable_result["ok"] and not_applicable_result["batch"]["status"] == "success" and first_entry["status"] == "not_applicable" and first_entry["elements"] == {} and first_entry["targetLevel"] is None, "scores on a not-applicable row must be ignored without creating blockers")
    require(all(token in component for token in ("SCORE_FILE_IMPORTED", "scoreImportNotice", "评分文件上传成功", "评分标题和评分列")), "frontend must persist score-upload success feedback and history while explaining the blank-score contract")
    changed_structure = mutate(score_export["package"], lambda value: setattr(value["评估模板"]["E3"], "value", "非法结构修改"))
    changed_result = import_maturity_score_exchange({"project": project, "template": template, "scoreEntries": [], "exchange": changed_structure})
    require(not changed_result["ok"] and changed_result["dataState"] == "invalid_structure", "score import must reject changed business structure")
    def lower_target(value):
        for column in ("Q", "R", "S", "T"):
            value["评估模板"][f"{column}3"] = "L1"
    invalid_target = mutate(score_export["package"], lower_target)
    target_result = import_maturity_score_exchange({"project": project, "template": template, "scoreEntries": [], "exchange": invalid_target})
    require(any(error.get("code") == "target_below_current" for error in target_result["rowErrors"]), "score import must create a blocker when target is below current maturity")

    def lower_one_target_dimension(value):
        sheet = value["评估模板"]
        for column, level in zip(("I", "J", "K", "L"), ("L4", "L1", "L1", "L1"), strict=True):
            sheet[f"{column}3"] = level
        for column, level in zip(("Q", "R", "S", "T"), ("L3", "L3", "L1", "L1"), strict=True):
            sheet[f"{column}3"] = level

    dimension_target_result = import_maturity_score_exchange({"project": project, "template": template, "scoreEntries": [], "exchange": mutate(score_export["package"], lower_one_target_dimension)})
    dimension_error = next((error for error in dimension_target_result["rowErrors"] if error.get("code") == "target_below_current"), {})
    require("组织与角色（当前 L4，目标 L3）" in dimension_error.get("message", ""), "score import must reject a same-dimension target regression even when the weighted target is not lower")

    # D4: order is a business relationship, including inside multi-line cells.
    multi = copy.deepcopy(custom_template)
    service_point = next(point for point in multi["scoreItems"] if point["itemType"] == "SERVICE")
    service_mapping = next(row for row in multi["focusServiceMappings"] if row["id"] == service_point["sourceMappingId"])
    second_scope = next(row for row in multi["scopes"] if row["code"] != service_point["scopeCode"])
    extra = {**service_mapping, "scopeCode": second_scope["code"], "scopeName": second_scope["name"],
             "id": "synthetic-mapping-second-scope", "sortOrder": 999}
    multi["focusServiceMappings"].append(extra)
    multi["scoreItems"].append({**service_point, "id": "synthetic-point-second-scope",
                                 "sourceMappingId": extra["id"], "scopeCode": second_scope["code"],
                                 "scopeName": second_scope["name"], "sortOrder": 999})
    reference = next(row for row in multi["focusServiceMappings"] if row["serviceRole"] == "PLATFORM_EVIDENCE_REFERENCE")
    reference_service = next(row for row in multi["services"] if row["id"] == reference["serviceId"])
    reference_service["name"] = "服务；名称;内含分号"
    extra_ref = {**reference, "id": "synthetic-reference", "scopeCode": "I-AP", "sortOrder": 999}
    multi["focusServiceMappings"].append(extra_ref)
    multi_export = export_maturity_template_exchange({"template": multi})
    require(multi_export["ok"], str(multi_export.get("rowErrors")))
    book = workbook(multi_export["package"])
    sheet = book["评估模板"]
    require(sheet.max_column == 26 and sheet["Z1"].value == "作用域", "visible scope must be the 26th column")
    ref_row = next(index for index in range(3, sheet.max_row + 1) if "内含分号" in str(sheet.cell(index, 6).value))
    names = sheet.cell(ref_row, 6).value
    scopes = sheet.cell(ref_row, 26).value
    require(names.splitlines() == [reference_service["name"]] * 2 and len(scopes.splitlines()) == 2, "paired reference rows")
    def alter_pair(book, service_text, scope_text):
        book["评估模板"].cell(ref_row, 6).value = service_text
        book["评估模板"].cell(ref_row, 26).value = scope_text
    common = mutate(multi_export["package"], lambda book: alter_pair(book, "\n" + names + "\n", "\n" + scopes + "\n"))
    rebuilt = import_maturity_template_exchange({"exchange": common})
    require(rebuilt["ok"] and rebuilt["template"]["stats"]["scoreItems"] == 186, "multi-scope reconstruction must preserve point grain")
    require(sum(r["serviceRole"] == "PLATFORM_EVIDENCE_REFERENCE" for r in rebuilt["template"]["focusServiceMappings"]) == 7, "reference roles must not be scored")
    for bad_names, bad_scopes in (("\n" + names, scopes), (names, scopes + "\n"),
                                  (names.replace("\n", "\n\n"), scopes.replace("\n", "\n\n")),
                                  (names, scopes.splitlines()[0] + "\n" + scopes.splitlines()[0])):
        problem = mutate(multi_export["package"], lambda book: alter_pair(book, bad_names, bad_scopes))
        errors = import_maturity_template_exchange({"exchange": problem})["rowErrors"]
        require(any(e["row"] == ref_row and e.get("line") for e in errors), "ambiguous pair must report workbook row and cell line")
    def old_sheet(book):
        sheet = book["评估模板"]
        sheet.unmerge_cells("Z1:Z2")
        sheet.delete_cols(26)
    old = mutate(score_export["package"], old_sheet)
    require(import_maturity_score_exchange({"project": project, "template": template, "exchange": old})["ok"], "unique old paths work")
    multi_scores = export_maturity_score_exchange({"project": project, "template": multi, "scoreEntries": scored_entries(multi)})
    require(import_maturity_score_exchange({"project": project, "template": multi, "exchange": multi_scores["package"]})["ok"],
            "26-column score round-trip must distinguish scopes")
    ambiguous = import_maturity_score_exchange({"project": project, "template": multi, "exchange": mutate(multi_scores["package"], old_sheet)})
    require(not ambiguous["ok"] and any(e["code"] == "scope_ambiguous" for e in ambiguous["rowErrors"]), "old paths must not guess scope by order")
    old_structure = mutate(custom_export["package"], old_sheet)
    require(not import_maturity_template_exchange({"exchange": old_structure})["ok"], "legacy structure needs explicit scope choice")
    require(import_maturity_template_exchange({"exchange": old_structure, "confirmAllScopes": True})["ok"], "explicit ALL as new scope is supported")
    no_l0 = copy.deepcopy(custom_template)
    category = next(c for c in no_l0["categories"] if c.get("capabilityLevel") == "L1")
    category["parentId"] = None
    for c in no_l0["capabilities"]:
        if c["categoryId"] == category["id"]:
            c["topCategoryId"] = None
    no_l0_package = export_maturity_template_exchange({"template": no_l0})
    require(no_l0_package.get("ok"), "T branch with no L0 can be expressed")
    restored = import_maturity_template_exchange({"exchange": no_l0_package["package"]})
    require(restored["ok"] and not next(c for c in restored["template"]["categories"] if c["name"] == category["name"])["parentId"],
            "blank L0 must not invent a grouping")
    print(json.dumps({"result": "pass", "rows": template["stats"]["scoreItems"], "scopedRows": 186,
                      "scopeAmbiguityCases": 4, "legacy": ["14", "25"], "current": 26}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
