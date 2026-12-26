// Use the workbench's real browser-local writer with the Python calculation service.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import vm from "node:vm";

const componentPath = "frontend/capability-browser/components/MaturityAssessmentWorkbench.js";
const component = readFileSync(componentPath, "utf8");
const source = readFileSync("scripts/audit_maturity_p2_regressions.mjs", "utf8");
const harness = source.slice(source.indexOf("function maturityHarness("), source.indexOf("function deferred("));
assert.ok(harness.startsWith("function maturityHarness("));
const setup = new Function("assert", "component", "componentPath", "vm", harness + "\nreturn maturityHarness();");
const h = setup(assert, component, componentPath, vm);
h.model.workspace = JSON.parse(readFileSync(0, "utf8"));
h.model.createDraft = {
  name: "旧浏览器建项", organization: "合成企业", industry: "合成行业", companySize: "中型",
  customerCharacteristics: "", constraints: "", owner: "演练负责人", plannedStartDate: "", plannedEndDate: "",
  assessors: "评估员", note: "", templateType: "base", templateLibraryId: h.model.workspace.template.id,
};
assert.equal(h.createProject(), true);
const [detail] = Object.values(h.model.details);
assert.equal(detail.project.knowledgeSnapshotId, h.model.workspace.dictionarySnapshot.id);
assert.equal(detail.project.knowledgeSnapshotId, detail.template.snapshotId);
assert.equal(detail.project.algorithmVersion, "sapd-maturity-v2.1.0");
for (const [index, entry] of detail.scoreEntries.entries()) {
  if (index === 0) {
    for (const key of ["organization", "process", "tool", "data"]) {
      entry.elements[key] = "L3";
      entry.targetElements[key] = "L4";
    }
    entry.status = "scored";
  } else {
    entry.isApplicable = false;
    entry.naReason = "演练范围以外";
    entry.status = "not_applicable";
  }
}
const calculate = "import json,sys;sys.path.insert(0,'src');from sapd_wiki.maturity import calculate_maturity_assessment as calc;print(json.dumps(calc(json.load(sys.stdin)),ensure_ascii=False))";
h.window.sapdDataClient = {
  calculateMaturityAssessment(payload) {
    const result = execFileSync(process.argv[2], ["-c", calculate], {
      input: JSON.stringify(payload), encoding: "utf8", maxBuffer: 64 * 1024 * 1024,
    });
    return JSON.parse(result);
  },
};
await h.completeAssessment(detail);
assert.equal(detail.project.status, "completed", h.model.toast);
const raw = h.storage.get("sapd-wiki-maturity-controlled-demo-v2.1");
assert.equal(JSON.parse(raw).projects[detail.project.id].result.summary.completionRate, 100);
process.stdout.write(raw);
