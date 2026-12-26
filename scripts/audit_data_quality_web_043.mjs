// Invoked by the opt-in local HTTP test. Only GET requests to its disposable listener.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const origin = process.argv[2];
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const originalFetch = globalThis.fetch;
const calls = [];
globalThis.fetch = async (path, opts) => {
  const url = new URL(path, origin);
  assert.equal(url.origin, origin);
  assert.equal(opts?.method ?? "GET", "GET");
  const response = await originalFetch(url, { ...opts, redirect: "error" });
  calls.push({ path: url.pathname, status: response.status });
  return response;
};
globalThis.window = { SAPD_API_BASE: origin, location: new URL(origin) };
const require = createRequire(import.meta.url);
require("../frontend/capability-browser/dataClient.js");
require("../frontend/capability-browser/viewModels.js");
const api = window.sapdDataClient;
const vm = window.sapdViewModels;
const version = (await api.getKnowledgeVersion()).data.knowledge_version;
const services = (await api.getMaintenanceSection("services")).data;
const serviceView = vm.buildMaintenanceWorkspaceViewModel({ maintenance: services, section: "services" });
assert.equal(serviceView.rows.length, 160);
assert.ok(serviceView.rows.every(r => r.definition === "待补充定义" && r.missingFields.includes("定义")));
const roles = (await api.getStandardFrameworkTable("workforce-reference-standards", "gartner-work-roles")).data.rows;
assert.equal(roles.length, 28);
assert.ok(roles.every(row => row["关联安全职能"] === ""));
const lifecycle = (await api.getLifecycleKnowledge()).data;
const lifecycleWorkbench = (await api.getLifecycleWorkbench()).data;
const lifecycleWorkbenchViewModel = vm.buildLifecycleWorkbenchViewModel({ workbench: lifecycleWorkbench });
const stages = {};
for (const stage of lifecycle.data_lifecycle.processes) {
  const view = vm.buildDataSecurityLifecycleViewModel({
    lifecycle, lifecycleWorkbench, lifecycleWorkbenchViewModel, selectedProcessId: stage.id,
  });
  assert.equal(view.selectedStage.id, stage.id);
  const delta = ({ "DT-04": 1, "DT-05": 2 })[stage.code] ?? 0;
  assert.equal(view.relationshipSummary.serviceConsistencyDelta, delta);
  if (delta > 0) assert.equal(view.relationshipSummary.technicalConsistencyStatus, "待核对");
  stages[stage.code] = view.relationshipSummary;
}
const rows = {};
for (const [framework, table, expected] of [
  ["mlps-level-3", "mlps-level-3", 113], ["nist-csf-2", "csf-core", 106], ["nist-csf-2", "csf-tiers", 4],
]) {
  const data = framework === table ? await api.getStandardFramework(framework)
    : await api.getStandardFrameworkTable(framework, table);
  assert.equal(data.data.rows.length, expected);
  const target = "standard_control:" + framework + ":" + table + ":" + framework + ":" + table + ":0";
  await assert.rejects(api.getSourceEvidence(target, { byTarget: true }), /未能读取来源依据/);
  assert.deepEqual(calls.at(-1), { path: "/api/v1/knowledge/evidence", status: 404 });
  rows[table] = expected;
}
const control = await api.getSourceEvidence("standard_control:crf:crf-safeguards-core-2026:crf:crf-safeguards-core-2026:220", { byTarget: true });
assert.ok(control.data.items.length > 0);
assert.equal(control.data.knowledgeVersion, version);
assert.ok(calls.every(c => c.status === 200 || c.path === "/api/v1/knowledge/evidence"));
console.log(JSON.stringify({ version, servicesAwaitingDefinition: serviceView.rows.length,
  gartnerRowsWithoutFunctions: roles.length, stages, unlinkedTables: rows, controlEvidence: control.data.items.length,
  requests: calls.length, http404: calls.filter(c => c.status === 404).length }));
