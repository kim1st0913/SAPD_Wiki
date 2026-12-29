// Exercise the normal workbench adapter without accessing a real user profile.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const componentPath = "frontend/capability-browser/components/MaturityAssessmentWorkbench.js";
const component = readFileSync(componentPath, "utf8");
const source = readFileSync("scripts/audit_maturity_p2_regressions.mjs", "utf8");
const harness = source.slice(source.indexOf("function maturityHarness("), source.indexOf("function deferred("))
  .replace("window.__maturityTest = { model,", "window.__maturityTest = { model, command, applyL2BatchDraftToChildren, renderImprovementRoadmap, updateImprovementRoadmapField, publishReport, importTemplate, entryIsStarted, storageNotice, renderLifecycle, showToast, saveIsolatedBatch, setCapabilityL2BatchDraft, capabilityL2BatchDraft, capabilityL2BatchDirtyState, removeIsolated, reloadConflict, isolatedSaveMessage, protectServerDrafts, renderReviewQueueRows, activeControlLocator, exportScoreExchange, rememberPosition, lifecycleAction, createIsolated, closeCreateWizard,");
const setup = new Function("assert", "component", "componentPath", "vm", harness + "\nreturn maturityHarness();");
const h = setup(assert, component, componentPath, vm);
const workspaceId = "b".repeat(32);
const project = { id: "p", name: "合成项目", revision: 3, binding: "sealed", status: "reported" };
h.model.route = "/workbench/maturity/p";
h.model.workspace = {
  persistence: "local_sqlite", storageVersion: 2, workspaceId,
  summary: { recentProjects: [{ id: "p" }], total: 1, resultReadyCount: 1 },
  projectDetails: { p: { project, scoreEntries: [], currentReport: { artifactId: "report-id" },
    scoringLocation: { scoreItemId: "point", scopeCode: "one" } } },
};
h.hydrateWorkspace(h.model.workspace);
const detail = h.model.details.p;
h.rememberPosition(detail);
const key = "sapd.maturity.position." + workspaceId + ".p";
assert.deepEqual(h.storageReadKeys, [key]);
assert.deepEqual([...h.storage.keys()], [key]);
assert.equal(h.dashboardSnapshot().resultReadyCount, 1);
const calls = [];
h.window.sapdDataClient = {
  maturityProject(payload) { calls.push(payload); return { data: { ok: true, unchanged: true } }; },
  exportMaturityReport(payload) { calls.push(payload); return { data: { ok: true, outputPath: "synthetic/report.html" } }; },
  exportMaturityScoreExchange(payload) { calls.push(payload); return { data: { ok: true, outputPath: "synthetic/scores.xlsx" } }; },
};
await h.command(detail, "save", { workspaceId: "other", revision: 0, note: "合成" });
await h.downloadReport(detail, "html");
await h.exportScoreExchange(detail);
assert.equal(calls.length, 3);
for (const call of calls) {
  assert.equal(call.workspaceId, workspaceId);
  assert.equal(call.id, "p");
  assert.equal(call.binding, "sealed");
  assert.equal(call.revision, 3);
}
assert.equal(calls[1].operation, "history");
assert.equal(calls[1].artifactId, "report-id");
assert.equal(calls[1].format, "html");
assert.match(h.model.toast, /scores\.xlsx/);
h.model.workspace.workspaceId = "corrupt";
assert.throws(() => h.hydrateWorkspace(h.model.workspace), /工作区/);
assert.equal(h.storageWriteCount(), 1);
console.log("local_sqlite UI identity, position, Dashboard, report and score exports passed");

// Checking the storage profile may reveal the existence of the old key.
// Reading or exporting the original requires an explicit user action.
{
  const ui = setup(assert, component, componentPath, vm);
  const key = "sapd-wiki-maturity-controlled-demo-v2.1";
  const original = '{ "version":"2.1", "projects":{}, "note":"旧版原文" }';
  ui.storage.set(key, original);
  ui.window.localStorage[key] = original;
  ui.model.workspace = { workspaceId, persistence: "local_sqlite", storageVersion: 2 };
  const notice = ui.storageNotice();
  assert.match(notice, /本机工作区/);
  assert.match(notice, /旧项目未迁入/);
  assert.doesNotMatch(notice, /bbbbbbbb|--maturity|app-config|旧版原文/);
  assert.deepEqual(ui.storageReadKeys, []);
  let href;
  ui.document.createElement = () => ({ click() { href = this.href; }, remove() {} });
  ui.document.body = { appendChild() {} };
  ui.handleClick({ target: { closest: selector => selector === "[data-maturity-action]"
    ? { dataset: { maturityAction: "backup-browser" } } : null } });
  assert.equal(await (await fetch(href)).text(), original);
  ui.runTimers();
  assert.deepEqual(ui.storageReadKeys, [key]);
  assert.equal(ui.storageWriteCount(), 0);
  assert.equal(ui.storage.get(key), original);
  ui.model.workspace.projectProfile = "delivery";
  ui.window.navigator = { platform: "MacIntel" };
  assert.match(ui.storageNotice(), /系统设置.*勾选.*兼容模式/);
  ui.model.workspace.persistence = "browser_local_only";
  assert.match(ui.storageNotice(), /兼容模式 · 当前浏览器/);
  assert.match(ui.storageNotice(), /取消勾选/);
  ui.model.workspace.persistence = "isolated_sqlite";
  assert.match(ui.storageNotice(), /隔离演练/);
  assert.doesNotMatch(ui.storageNotice(), /下载旧版副本/);
  console.log("storage modes, explicit original backup, no implicit read or write passed");
}

// Compatibility hydration is a view. Keep the original byte-for-byte until a
// user edit, including when a calculated result arrives after that edit.
{
  const key = "sapd-wiki-maturity-controlled-demo-v2.1";
  const record = {
    project: { id: "old", name: "旧项目", status: "scoring", templateType: "base", templateSnapshotId: "old-base" },
    scoreEntries: [{ scoreItemId: "point", isApplicable: true, note: "原值", elements: {} }],
    lastSavedAt: "旧时间", result: null, resultStale: true,
  };
  const original = JSON.stringify({ version: "2.1", projects: { old: record }, deletedProjectIds: ["demo-project-001"] }, null, 2);
  const workspace = { persistence: "browser_local_only", template: { type: "base", snapshotId: "old-base",
    scoreItems: [{ id: "point" }] }, projectDetails: { "demo-project-001": {
      project: { id: "demo-project-001", status: "scoring", controlledDemoRevision: "refreshed" }, scoreEntries: [] } } };
  const reopen = raw => {
    const ui = setup(assert, component, componentPath, vm);
    ui.storage.set(key, raw);
    ui.model.workspace = structuredClone(workspace);
    ui.hydrateWorkspace(ui.model.workspace);
    ui.window.sapdDataClient = { calculateMaturityAssessment: () => ({ data: { ok: true, marker: "试算", summary: { completionRate: 60 } } }) };
    return ui;
  };
  const cache = "sapd-wiki-maturity-dashboard-summary-v1";
  for (let pass = 0; pass < 2; ++pass) {
    const ui = reopen(original);
    const other = { id: "other", name: "独立项目", completionRate: 25 };
    ui.storage.set(cache, JSON.stringify([...JSON.parse(ui.storage.get(cache)), other]));
    await ui.refreshHydratedAssessments();
    assert.equal(ui.dashboardSnapshot().projects[0].completionRate, 60);
    assert.deepEqual(JSON.parse(ui.storage.get(cache))[1], other);
    const count = ui.storageWriteCount(cache);
    ui.model.details.old.resultStale = true;
    await ui.refreshHydratedAssessments();
    assert.equal(ui.storageWriteCount(cache), count);
    await ui.restorePersistedReports();
    assert.equal(ui.model.details.old.result.marker, "试算");
    assert.equal(ui.model.details.old.lastSavedAt, "旧时间");
    ui.unmount();
    assert.equal(ui.storage.get(key), original);
    assert.equal(ui.storageWriteCount(key), 0);
  }
  const ui = reopen(original);
  let resolve;
  ui.window.sapdDataClient.calculateMaturityAssessment = () => new Promise(done => { resolve = done; });
  const pending = ui.refreshHydratedAssessments();
  const detail = ui.model.details.old;
  ui.updateScoreEntry(detail, "point", { note: "主动修改", elements: { organization: "L2" } });
  resolve({ data: { ok: true, marker: "过期" } });
  await pending;
  assert.notEqual(detail.result?.marker, "过期");
  assert.equal(detail.resultStale, true);
  assert.equal(ui.storageWriteCount(key), 1);
  const changed = ui.storage.get(key);
  assert.notEqual(changed, original);
  const reopened = reopen(changed);
  await reopened.refreshHydratedAssessments();
  assert.equal(reopened.model.details.old.scoreEntries[0].note, "主动修改");
  assert.equal(reopened.model.details.old.scoreEntries[0].elements.organization, "L2");
  assert.equal(reopened.storage.get(key), changed);
  assert.equal(reopened.storageWriteCount(key), 0);
  const stale = reopen(original);
  stale.window.sapdDataClient.calculateMaturityAssessment = () => new Promise(done => { resolve = done; });
  const inflight = stale.refreshHydratedAssessments();
  stale.storage.set(key, changed);
  const nextCache = JSON.stringify([{ id: "old", completionRate: 90 }]);
  stale.storage.set(cache, nextCache);
  resolve({ data: { ok: true, summary: { completionRate: 15 } } });
  await inflight;
  assert.equal(stale.model.details.old.result, null);
  assert.equal(stale.storage.get(cache), nextCache);
  assert.equal(stale.storage.get(key), changed);
  console.log("compatibility view retains byte-identical records, explicit edits survive, stale calculations ignored");
}

// A locked report restored from a receipt lives in memory only.
{
  const fixtures = source.slice(source.indexOf("function assessmentDetail("), source.indexOf("function editableAssessment("));
  const { assessmentDetail, fullReport } = new Function(fixtures + "return { assessmentDetail, fullReport };")();
  const ui = setup(assert, component, componentPath, vm);
  const locked = assessmentDetail("locked");
  const report = fullReport("formal", locked);
  ui.model.details = { locked };
  ui.window.sapdDataClient = { getMaturityReportArtifact: () => ({ data: report }) };
  await ui.restorePersistedReports();
  assert.equal(locked.report.html, report.html);
  assert.equal(ui.storageWriteCount(), 0);
}

// A packaged example has a read-only formal artifact but no workspace history
// job. Use the configured export adapter or an explicit browser download.
for (const persistence of ["local_sqlite", "browser_local_only"]) {
  const fixtures = source.slice(source.indexOf("function assessmentDetail("), source.indexOf("function editableAssessment("));
  const { assessmentDetail, fullReport } = new Function(fixtures + "return { assessmentDetail, fullReport };")();
  const ui = setup(assert, component, componentPath, vm);
  const id = "demo-project-002";
  const d = assessmentDetail(id);
  d.project.fixedExample = true;
  d.project.templateSnapshotId = d.template.snapshotId;
  d.report = fullReport("formal", d);
  d.report.persistence.mode = "local_user_artifact";
  d.report.fileNames = { html: "example.html", markdown: "example.md" };
  const original = structuredClone(d);
  Object.assign(ui.model, { route: "/workbench/maturity/" + id, details: { [id]: d }, activeTab: "report",
    workspace: { workspaceId, storageVersion: 2, persistence } });
  const requests = [], downloads = [];
  let receipt = { ok: true, outputPath: "maturity-reports/example/report.html" };
  ui.window.sapdDataClient = { exportMaturityReport: payload => { requests.push(payload); return { data: receipt }; },
    maturityProject: args => { requests.push(args); throw new Error("unexpected workspace mutation"); } };
  ui.document.createElement = () => ({ click() { downloads.push({ href: this.href, name: this.download }); }, remove() {} });
  ui.document.body = { appendChild() {} };
  await ui.downloadReport(d, "html");
  assert.equal(requests.length, 1, persistence);
  assert.deepEqual(structuredClone(requests[0]), { project: { id, name: id }, artifactId: "formal-artifact",
    reportId: "formal", inputHash: "input-hash", resultHash: "result-hash", format: "html" });
  assert.match(ui.model.toast, /maturity-reports/);
  assert.equal(downloads.length, 0);
  receipt = { ok: true, destination: "download" };
  for (const format of ["html", "markdown"]) {
    await ui.downloadReport(d, format);
    assert.equal(downloads.at(-1).name, d.report.fileNames[format]);
    assert.equal(await (await fetch(downloads.at(-1).href)).text(), d.report[format]);
  }
  await ui.generateReport(d);
  await ui.publishReport(d, "formal");
  assert.deepEqual(d, original);
  assert.equal(requests.length, 3);
  const invalid = [
    row => { row.report.formal = false; }, row => { row.report.markdown = ""; },
    row => { row.report.persistence.reportId = "other"; }, row => { row.report.persistence.projectId = "other"; },
    row => { row.report.reportModel.project.id = "other"; }, row => { row.report.persistence.artifactId = ""; },
    row => { row.report.reportModel.resultVersion.templateSnapshotId = "other"; },
    row => { row.result.calculationRun.inputHash = "other"; }, row => { row.result.calculationRun.resultHash = "other"; },
    row => { row.reportNarrativeDirty = true; }, row => { row.resultStale = true; },
  ];
  for (const change of invalid) {
    const edited = structuredClone(original);
    change(edited);
    ui.model.details[id] = edited;
    await ui.downloadReport(edited, "html");
  }
  ui.model.details[id] = d;
  await ui.downloadReport(d, "json");
  assert.equal(requests.length, 3);
  receipt = { ok: false, message: "原件版本不符" };
  await ui.downloadReport(d, "html");
  assert.match(ui.model.toast, /原件版本不符/);
  receipt = { ok: true };
  await ui.downloadReport(d, "html");
  assert.equal(downloads.length, 2);
  assert.equal(ui.storageWriteCount(), 0);
  ui.runTimers();
}
console.log("fixed formal example identity, configured export, explicit HTML/Markdown downloads and read-only failures passed");

// A locked result can still belong to an editable project. Only fixed,
// archived and trial records omit authoring controls in the report header.
{
  const fixtures = source.slice(source.indexOf("function assessmentDetail("), source.indexOf("function editableAssessment("));
  const { assessmentDetail, fullReport } = new Function(fixtures + "return { assessmentDetail, fullReport };")();
  const ui = setup(assert, component, componentPath, vm);
  const slot = { dataset: {}, innerHTML: "", replaceChildren() { this.innerHTML = ""; },
    querySelector() { return null; }, addEventListener() {}, insertAdjacentHTML(_, html) { this.innerHTML += html; } };
  ui.document.getElementById = id => id === "maturityShellHeaderActions" ? slot : null;
  ui.model.root = { querySelector() { return null; } };
  for (const persistence of ["browser_local_only", "local_sqlite"]) {
    ui.model.workspace = { persistence, storageVersion: 2, workspaceId };
    ui.model.activeTab = "report";
    for (const kind of ["fixed", "archived", "trial", "editable"]) {
      const d = assessmentDetail(kind === "fixed" ? "demo-project-002" : kind);
      if (kind === "archived") d.project.status = "archived";
      if (kind === "trial") d.project.temporaryTrial = true;
      for (const available of [true, false]) {
        d.report = available ? fullReport("formal", d) : null;
        ui.syncMaturityShellHeader(d);
        if (kind === "editable") {
          assert.match(slot.innerHTML, /data-maturity-action="generate-report"/);
          assert.equal(slot.innerHTML.includes("export-draft"), persistence === "local_sqlite");
        } else {
          assert.doesNotMatch(slot.innerHTML, /generate-report|export-draft|更新评估报告|生成评估报告/, persistence + " " + kind);
        }
        assert.equal((slot.innerHTML.match(/data-maturity-action="download-report"/g) || []).length, 2);
        assert.equal((slot.innerHTML.match(/data-format="(?:html|markdown)" disabled/g) || []).length, available ? 0 : 2);
      }
    }
  }
}
console.log("read-only report header preserves downloads and normal authoring in both storage modes");

// Equal applicable counts do not imply equal original assessment scopes.
{
  const ui = setup(assert, component, componentPath, vm);
  ui.model.workspace = { persistence: "local_sqlite", storageVersion: 2, workspaceId };
  const comparison = { label: "部分可比", difference: null, rows: [],
    previousScope: { total: 171, applicable: 171, notApplicable: 0 },
    currentScope: { total: 185, applicable: 171, notApplicable: 14 } };
  const panel = ui.renderLifecycle({ project: { ...project, status: "completed" }, comparison });
  assert.match(panel, /前次共 171 个评估点，适用 171 个，不适用 0 个/);
  assert.match(panel, /本次共 185 个评估点，适用 171 个，不适用 14 个/);
  assert.doesNotMatch(panel, /当前指数变化/);
}

// Uncertain receipt state cannot cross a workspace switch or new wizard.
{
  const ui = setup(assert, component, componentPath, vm);
  ui.window.crypto.randomUUID = randomUUID;
  const requests = [];
  ui.window.sapdDataClient = { maturityProject(payload) {
    requests.push(payload);
    return { data: { ok: false, data_state: "api_unavailable" } };
  } };
  ui.model.workspace = { persistence: "local_sqlite", workspaceId, storageVersion: 2 };
  const draft = { project: { name: "同名项目" } };
  const interrupted = () => assert.rejects(ui.command(null, "create", draft));
  await interrupted();
  await interrupted();
  assert.deepEqual(requests[0], requests[1]);
  ui.openCreateWizard();
  await interrupted();
  assert.notEqual(requests[2].requestId, requests[1].requestId);
  ui.model.workspace = { ...ui.model.workspace, workspaceId: "a".repeat(32) };
  await interrupted();
  assert.notEqual(requests[3].requestId, requests[2].requestId);
  assert.equal(requests[3].workspaceId, "a".repeat(32));
  assert.equal(ui.storageWriteCount(), 0);
}

// A new file or source is an instruction to operate on B, never to send
// the earlier A in the background. Lose the first two requests before send.
{
  const ui = setup(assert, component, componentPath, vm);
  ui.window.crypto.randomUUID = randomUUID;
  ui.model.workspace = { workspaceId, persistence: "local_sqlite", storageVersion: 2 };
  ui.model.route = "/workbench/maturity";
  ui.model.navigate = route => { ui.model.route = route; };
  const imported = [];
  ui.window.sapdDataClient = { maturityProject(payload) {
    imported.push(payload);
    if (imported.length === 1) throw new Error("发送前断线");
    return { data: { ok: true, detail: { project: { id: "import-B", name: payload.exchange.fileName,
      templateWorkspace: true, status: "template_configuring", revision: 1 } } } };
  } };
  for (const fileName of ["A.xlsx", "B.xlsx"]) {
    await ui.createIsolated("template_import", { exchange: { fileName, workbookBase64: fileName[0] } });
  }
  assert.deepEqual(imported.map(r => r.exchange.fileName), ["A.xlsx", "B.xlsx"]);
  assert.notEqual(imported[0].requestId, imported[1].requestId);
  assert.equal(ui.model.details["import-B"].project.name, "B.xlsx");
  assert.equal(ui.model.route, "/workbench/maturity/import-B");
  for (const [action, choose] of [
    ["replace", name => ({ source: { id: name }, confirmed: true })],
    ["activate", name => ({ template: { id: "candidate", name } })],
    ["candidate", name => ({ template: { id: "candidate", name } })],
    ["retire", reason => ({ reason })],
    ["restore", reason => ({ reason })],
    ["report", preview => ({ operation: "formal", preview })],
    ["score_import", preview => ({ confirm: true, preview, requestId: "same-preview-slot" })],
    ["resume", preview => ({ confirmed: true, preview, requestId: "same-resume-slot" })],
  ]) {
    const requests = [];
    ui.window.sapdDataClient = { maturityProject(payload) {
      requests.push(structuredClone(payload));
      if (requests.length < 3) throw new Error("发送前断线");
      return { data: { ok: true, detail: { project: { id: "p", revision: 4 } } } };
    } };
    const invoke = choice => ui.command({ project }, action, choose(choice));
    await assert.rejects(invoke("A"), /发送前断线/);
    await assert.rejects(invoke("B"), /发送前断线/);
    await invoke("B");
    const expected = { ...requests[0], ...choose("B"), requestId: requests[1].requestId };
    assert.notEqual(requests[0].requestId, requests[1].requestId, action);
    assert.deepEqual(requests[1], expected, action);
    assert.deepEqual(requests[2], requests[1], action);
  }
  console.log("changed file, template, source, reason, approval and exact retry passed");
}

// A stale second window must keep all local edits until the user confirms a
// targeted refresh. Re-reading another workspace is never a refresh.
{
  const ui = setup(assert, component, componentPath, vm);
  ui.model.workspace = { persistence: "local_sqlite", storageVersion: 2, workspaceId };
  ui.model.route = "/workbench/maturity/shared";
  const old = { project: { ...project, id: "shared", status: "scoring" }, scoreEntries: [{ scoreItemId: "p", note: "旧页输入" }] };
  const other = { project: { ...project, id: "other" }, localSaveState: "saved" };
  ui.model.details = { shared: old, other };
  const next = { project: { ...old.project, revision: 4 }, scoreEntries: [{ scoreItemId: "p", note: "新版输入" }] };
  const latest = { ...ui.model.workspace, dataState: "ready", projectDetails: { shared: next } };
  let sent = 0, confirmed = false;
  ui.window.sapdDataClient = {
    maturityProject() {
      sent++;
      return { data: { ok: false, code: "revision_conflict", dataState: "rejected",
        conflict: { id: "shared", revision: 4, deleted: false }, message: "项目已在另一处修改" } };
    },
    getMaturityWorkspace: () => structuredClone(latest),
  };
  const blocked = () => {
    let prevented = false;
    ui.protectServerDrafts({ preventDefault() { prevented = true; } });
    return prevented;
  };
  assert.equal(blocked(), false);
  ui.persistDetail(old);
  assert.equal(blocked(), true);
  await assert.rejects(ui.flushWrites(old), /另一处/);
  old.scoreEntries[0].note = "冲突后补充";
  ui.persistDetail(old);
  assert.equal(sent, 1);
  assert.equal(blocked(), true);
  assert.match(ui.renderFeedback(), /版本冲突.*[\s\S]*载入新版/);
  assert.doesNotMatch(ui.renderFeedback(), /retry-save/);
  assert.match(ui.isolatedSaveMessage(old), /版本冲突/);
  ui.model.capabilityL2BatchDraftDirty = { "shared:cap": { current: true }, "other:cap": { target: true } };
  ui.window.confirm = message => {
    assert.match(message, /载入修订 4.*未保存修改将丢失/);
    return confirmed;
  };
  await ui.reloadConflict(old);
  assert.equal(ui.model.details.shared, old);
  assert.equal(old.scoreEntries[0].note, "冲突后补充");
  confirmed = true;
  latest.workspaceId = "f".repeat(32);
  await ui.reloadConflict(old);
  assert.equal(ui.model.details.shared, old);
  assert.match(ui.renderFeedback(), /未能核对/);
  latest.workspaceId = workspaceId;
  await ui.reloadConflict(old);
  assert.equal(ui.model.details.shared.project.revision, 4);
  assert.equal(ui.model.details.shared.scoreEntries[0].note, "新版输入");
  assert.equal(ui.model.details.other, other);
  assert.deepEqual(Object.keys(ui.model.capabilityL2BatchDraftDirty), ["other:cap"]);
  assert.equal(blocked(), true);
  delete ui.model.capabilityL2BatchDraftDirty["other:cap"];
  assert.equal(blocked(), false);
  assert.equal(sent, 1);
  assert.equal(ui.storageWriteCount(), 0);
  console.log("conflict, late input, beforeunload, wrong workspace, cancel and project-only reload passed");
}

// A subsequent deletion needs its own proof. An absent detail alone could
// also be an incomplete response and must never cause a discard.
{
  const ui = setup(assert, component, componentPath, vm);
  const old = { project: { ...project, id: "shared" }, saveError: "冲突", revisionConflict: { id: "shared", revision: 4, deleted: false } };
  ui.model.workspace = { persistence: "local_sqlite", storageVersion: 2, workspaceId };
  ui.model.details.shared = old;
  ui.model.route = "/workbench/maturity/shared";
  const latest = { ...ui.model.workspace, dataState: "ready", projectDetails: {} };
  ui.window.sapdDataClient = { getMaturityWorkspace: () => latest };
  let confirmations = 0;
  ui.window.confirm = message => {
    assert.match(message, /移除已删除的项目.*未保存修改将丢失/);
    return ++confirmations === 2;
  };
  for (const map of [undefined, { other: 5 }, { shared: 4 }, { shared: "5" }]) {
    latest.deletedProjectRevisions = map;
    await ui.reloadConflict(old);
    assert.equal(ui.model.details.shared, old);
    assert.equal(confirmations, 0);
  }
  latest.deletedProjectRevisions = { shared: 5 };
  await ui.reloadConflict(old);
  assert.equal(ui.model.details.shared, old);
  await ui.reloadConflict(old);
  assert.equal(confirmations, 2);
  assert.equal(ui.model.details.shared, undefined);
  console.log("conflict followed by delete, missing or stale proof, cancel and targeted removal passed");
}

// Recreate the old sidebar bypass with two dirty projects. A failed delete
// keeps both. A confirmed delete cannot be reintroduced by list hydration.
{
  const ui = setup(assert, component, componentPath, vm);
  const shared = { project: { ...project, id: "shared", status: "scoring" } };
  const other = { project: { ...project, id: "shared-two", status: "scoring" } };
  const model = ui.model;
  model.details = { shared, "shared-two": other };
  model.workspace = { persistence: "local_sqlite", storageVersion: 2, workspaceId, projectDetails: { ...model.details } };
  const maps = [model.capabilityL2BatchDraftDirty, model.capabilityL2BatchDrafts, model.capabilityL2UniformModes];
  for (const map of maps) Object.assign(map, { "shared:cap": { current: true }, "shared:cap2": {}, "shared-two:cap": { target: true } });
  model.projectInfoEditId = "shared-two";
  model.projectInfoDraft = { name: "不能丢" };
  model.l2ValidationError = { projectId: "shared" };
  model.hierarchyExpansionByProject.shared = new Set();
  ui.unmount();
  assert.equal(ui.window.sapdComponents.MaturityAssessmentWorkbench.deferNavigation(() => {}), false);
  let receipt = false;
  ui.window.sapdDataClient = {
    maturityProject() { return { data: { ok: true, detail: { project: { ...shared.project, revision: 4, deleted: receipt } } } }; },
    getMaturityWorkspace: () => ({ ...model.workspace, dataState: "ready", projectDetails: { "shared-two": structuredClone(other) } }),
  };
  await ui.removeIsolated(shared);
  assert.equal(model.details.shared, shared);
  assert.equal(maps[0]["shared:cap"].current, true);
  receipt = true;
  await ui.removeIsolated(shared);
  assert.equal(model.error, "");
  assert.equal(model.loaded, true);
  assert.equal(model.details.shared, undefined);
  assert.equal(model.workspace.projectDetails.shared, undefined);
  assert.equal(model.details["shared-two"], other);
  assert.equal(model.projectInfoDraft.name, "不能丢");
  assert.equal(model.l2ValidationError, null);
  assert.equal(model.hierarchyExpansionByProject.shared, undefined);
  for (const map of maps) assert.deepEqual(Object.keys(map), ["shared-two:cap"]);
  console.log("confirmed deletion removes only its own dirty editor, even after unmount and reload");
}

// A delayed response acknowledges the sent values. Later edits remain in
// the same wizard or metadata editor, attached to the accepted revision.
{
  const ui = setup(assert, component, componentPath, vm);
  const model = ui.model;
  model.workspace = { persistence: "local_sqlite", storageVersion: 2, workspaceId };
  const requests = [];
  let resolve;
  ui.window.sapdDataClient = { maturityProject(payload) {
    requests.push(payload);
    return new Promise(done => { resolve = () => done({ data: { ok: true, detail: { project: {
      ...payload.project, id: "accepted", status: payload.action === "draft" ? "draft" : "scoring", revision: requests.length,
    } } } }); });
  } };
  const edit = (field, value) => ui.handleInput({ target: { value, dataset: { [field]: "name" },
    matches: selector => selector === (field === "createField" ? "[data-create-field]" : "[data-project-info-field]") } });
  ui.openCreateWizard();
  edit("createField", "A1");
  let saving = ui.saveCreateDraft();
  edit("createField", "A2");
  resolve();
  await saving;
  assert.equal(requests[0].project.name, "A1");
  assert.equal(model.createOpen, true);
  assert.equal(model.createDraft.name, "A2");
  assert.equal(model.createDraftProjectId, "accepted");
  assert.match(model.createErrors.pending, /尚未保存/);
  saving = ui.saveCreateDraft();
  resolve();
  await saving;
  assert.equal(model.createOpen, false);
  assert.equal(requests[1].id, "accepted");
  assert.equal(requests[1].revision, 1);
  assert.equal(requests[1].project.name, "A2");
  const detail = model.details.accepted;
  Object.assign(detail.project, { status: "scoring", binding: "sealed" });
  model.projectInfoEditId = "accepted";
  model.route = "/workbench/maturity/accepted";
  const fields = { Name: "A3", Organization: "客户", Industry: "行业", CompanySize: "大型企业", Owner: "负责人" };
  ui.document.getElementById = id => ({ value: fields[id.replace("maturityProjectInfo", "")] || "" });
  ui.window.confirm = () => true;
  saving = ui.saveProjectInfo(detail);
  await Promise.resolve();
  edit("projectInfoField", "A4");
  resolve();
  await saving;
  assert.equal(requests[2].project.name, "A3");
  assert.equal(detail.project.revision, 3);
  assert.equal(model.projectInfoDraft.name, "A4");
  assert.equal(model.projectInfoEditId, "accepted");
  assert.match(model.projectInfoErrors.pending, /尚未保存/);
  fields.Name = "A4";
  saving = ui.saveProjectInfo(detail);
  await Promise.resolve();
  resolve();
  await saving;
  assert.equal(requests[3].revision, 3);
  assert.equal(requests[3].project.name, "A4");
  assert.equal(model.projectInfoEditId, "");
  model.route = "/workbench/maturity";
  ui.openCreateWizard();
  Object.assign(model.createDraft, { name: "B1", templateType: "base", templateLibraryId: "base",
    source: { id: "base" }, intent: "direct", organization: "客户" });
  saving = ui.createProject();
  edit("createField", "B2");
  resolve();
  await saving;
  assert.equal(model.createOpen, true);
  assert.equal(requests[4].project.name, "B1");
  saving = ui.createProject();
  resolve();
  await saving;
  assert.equal(requests[5].action, "save");
  assert.equal(requests[5].revision, 5);
  assert.equal(requests[5].project.name, "B2");
  assert.equal(model.createOpen, false);
  console.log("delayed wizard and metadata receipts retain subsequent edits and reuse the accepted ID");
}

// Going forward reads the form into a new object, including on validation
// failure. A live wizard owns its ID independently of that object's identity.
for (const mode of ["next", "invalid", "closed", "reopened", "reopened-error"]) {
  const ui = setup(assert, component, componentPath, vm);
  const model = ui.model;
  model.workspace = { persistence: "local_sqlite", storageVersion: 2, workspaceId };
  const click = maturityAction => ui.handleClick({ target: {
    closest: selector => selector === "[data-maturity-action]" ? { dataset: { maturityAction } } : null,
  } });
  const fields = { Name: "A1", Organization: "客户", Owner: "负责人", Industry: "行业", CompanySize: "大型企业" };
  ui.document.getElementById = id => ({ value: fields[id.replace("maturityCreate", "")] || "" });
  const type = value => {
    fields.Name = value;
    ui.handleInput({ target: { dataset: { createField: "name" }, value, matches: selector => selector === "[data-create-field]" } });
  };
  const requests = [];
  let release;
  ui.window.sapdDataClient = { maturityProject(payload) {
    requests.push(payload);
    const number = requests.length;
    return new Promise(resolve => { release = () => resolve({ data: mode === "reopened-error" && number === 1
      ? { ok: false, dataState: "rejected", message: "旧向导已拒绝" }
      : { ok: true, detail: { project: { ...payload.project, id: payload.id || "created-" + number, status: "draft",
        revision: (payload.revision || 0) + 1 } } } }); });
  } };
  const finish = async () => { release(); await new Promise(resolve => setImmediate(resolve)); };
  click("new-project");
  type("A1");
  click("save-create-draft");
  type("A2");
  if (mode === "invalid") fields.Owner = "";
  click("create-next");
  if (mode === "closed" || mode.startsWith("reopened")) click("close-create");
  if (mode.startsWith("reopened")) { click("new-project"); type("B"); }
  await finish();
  assert.equal(requests[0].project.name, "A1");
  assert.equal(model.createOpen, mode !== "closed", mode);
  if (mode === "closed" || mode.startsWith("reopened")) {
    assert.equal(model.createDraftProjectId, "", mode);
    assert.equal(model.createDraft.name, mode === "closed" ? "" : "B");
    assert.equal(Object.keys(model.createErrors).length, 0);
    assert.equal(model.toast || "", "");
    if (mode === "closed") continue;
    click("save-create-draft");
    await finish();
    assert.equal(requests[1].id, undefined);
    assert.equal(requests[1].revision, undefined);
    assert.equal(requests[1].project.name, "B");
    continue;
  }
  assert.equal(model.createDraftProjectId, "created-1", mode);
  assert.equal(model.createStep, mode === "invalid" ? 1 : 2);
  if (mode === "invalid") assert.match(model.createErrors.owner, /负责人/);
  assert.equal(model.createDraft.name, "A2");
  click("save-create-draft");
  await finish();
  assert.equal(requests[1].id, "created-1");
  assert.equal(requests[1].revision, 1);
  assert.equal(requests[1].project.name, "A2");
  assert.deepEqual(Object.keys(model.details), ["created-1"]);
  assert.equal(model.details["created-1"].project.revision, 2);
  assert.equal(model.createOpen, false);
}
console.log("wizard step validation, assigned ID reuse, dismissal and independent next wizard passed");

// An edit made while applying an L2 selection stays in the active batch.
// Only the approved dimensions reach the first request.
{
  const ui = setup(assert, component, componentPath, vm);
  const model = ui.model;
  model.workspace = { persistence: "local_sqlite", storageVersion: 2, workspaceId };
  model.route = "/workbench/maturity/shared";
  const capability = { id: "cap" };
  const items = [{ id: "point", focusId: "focus", capabilityId: "cap" }];
  const detail = model.details.shared = { project: { ...project, id: "shared", status: "scoring" }, scoreEntries: [],
    template: { capabilities: [capability], focuses: [{ id: "focus", capabilityId: "cap" }], scoreItems: items },
    batchPolicy: { cap: { allowed: true } } };
  const requests = [];
  let done;
  ui.window.confirm = () => true;
  ui.window.sapdDataClient = { maturityProject(payload) {
    requests.push(payload);
    return new Promise(resolve => { done = () => resolve({ data: { ok: true, detail: { ...detail,
      project: { ...detail.project, revision: detail.project.revision + 1 }, scoreEntries: payload.scoreEntries } } }); });
  } };
  const apply = () => ui.saveIsolatedBatch(detail, { capability }, ui.capabilityL2BatchDraft(detail, capability, items),
    ui.capabilityL2BatchDirtyState(detail, "cap"), false);
  ui.setCapabilityL2BatchDraft(detail, "cap", "current", "organization", "L2");
  let applying = apply();
  await Promise.resolve();
  await Promise.resolve();
  ui.setCapabilityL2BatchDraft(detail, "cap", "current", "organization", "L3");
  done();
  assert.equal(await applying, false);
  assert.equal(requests[0].scoreEntries[0].elements.organization, "L2");
  assert.equal(model.capabilityL2BatchDrafts["shared:cap"].current.organization, "L3");
  assert.equal(model.capabilityL2BatchDraftDirty["shared:cap"].revision, 4);
  applying = apply();
  await Promise.resolve();
  await Promise.resolve();
  done();
  assert.equal(await applying, true);
  assert.equal(requests[1].revision, 4);
  assert.equal(requests[1].scoreEntries[0].elements.organization, "L3");
  assert.equal(model.capabilityL2BatchDraftDirty["shared:cap"], undefined);
  model.selectedCapabilityId = model.selectedScoreViewId = "cap";
  model.selectedScoreViewLevel = "L2";
  model.root = { append() {} };
  let exits = 0, dialogs = 0;
  const controls = {};
  ui.document.createElement = () => {
    dialogs++;
    return { setAttribute() {}, addEventListener() {}, showModal() { this.open = true; }, close() { this.open = false; },
      querySelector(key) { return controls[key] ||= {}; } };
  };
  const defer = ui.window.sapdComponents.MaturityAssessmentWorkbench.deferNavigation;
  assert.equal(defer(() => exits++), false);
  ui.setCapabilityL2BatchDraft(detail, "cap", "target", "organization", "L4");
  assert.equal(defer(() => exits++), true);
  assert.equal(defer(() => exits++), true);
  assert.equal(dialogs, 1);
  controls["[data-stay]"].onclick();
  assert.equal(exits, 0);
  assert.equal(defer(() => exits++), true);
  controls["[data-drop]"].onclick();
  assert.equal(exits, 1);
  assert.equal(defer(() => exits++), false);
  console.log("delayed L2 acceptance retains a newer edit without advancing");
}

// Dismissing the previous export receipt must not replace the file input
// while the platform picker is open. Subsequent selection still previews.
{
  const ui = setup(assert, component, componentPath, vm);
  ui.model.workspace = { persistence: "local_sqlite", storageVersion: 2, workspaceId };
  ui.showToast("模板已保存", "success");
  const toast = { outerHTML: ui.renderFeedback() };
  const file = { name: "评估模板.xlsx" };
  const input = { files: [file], value: file.name, matches: s => s === "[data-maturity-template-library-file]" };
  let preview = null;
  ui.window.sapdDataClient = { importMaturityTemplateExchange(exchange) {
    preview = exchange;
    return { data: { ok: true, template: { name: "待确认模板", stats: { scoreItems: 1 }, scopes: [] } } };
  } };
  ui.window.confirm = () => false;
  ui.model.root = { querySelector: selector => selector === "[data-maturity-toast]" ? toast : input,
    set innerHTML(value) { assert.fail("file input was replaced while choosing a file"); } };
  ui.runTimers();
  assert.equal(toast.outerHTML, "");
  ui.handleChange({ target: input });
  ui.model.root = null;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(preview.fileName, file.name);
  assert.equal(input.value, "");
  console.log("export toast expiry keeps the template picker connected and preview reaches the client");
}

// Long queues and repeated rows require stable group + control identifiers.
// The timer queue may not move focus or scroll after a later interaction.
{
  const ui = setup(assert, component, componentPath, vm);
  const rows = Array.from({ length: 185 }, (_, n) => ({
    entry: { isApplicable: true }, item: { id: "point-" + n }, focus: { name: "关注点" }, service: {},
  }));
  const markup = ui.renderReviewQueueRows({}, rows, "未完成");
  assert.equal(markup.match(/data-maturity-action="adjust-review-item"/g)?.length, 185);
  assert.match(markup, /data-score-item-id="point-184"/);
  const attrs = { "data-score-item-id": "point-184", "data-score-level": "L4", "data-score-mode": "target", "data-element": "tool" };
  const control = { localName: "button", hasAttribute: name => Object.hasOwn(attrs, name), getAttribute: name => attrs[name],
    closest: selector => selector.includes("review-group") ? { dataset: { maturityReviewGroup: "no-evidence" } } : null };
  ui.document.activeElement = control;
  let focused = 0;
  ui.model.root = { contains: () => true, querySelector: () => null, querySelectorAll: () => [] };
  const locator = ui.activeControlLocator();
  for (const field of ["no-evidence", "point-184", "L4", "target", "tool"]) assert.ok(locator.includes(field));
  const tree = { scrollTop: 0, scrollLeft: 0 };
  const group = { open: false, querySelector: () => null };
  ui.model.root = {
    querySelector: query => query.includes("review-group") ? group : query.includes("directory-tree") ? tree : null,
    querySelectorAll: query => query === locator ? [{ closest: () => null, focus() { focused++; } }] : [],
  };
  ui.restoreRenderPosition({ controlLocator: locator, control, owners: [], groups: [{ key: "no-evidence", open: true }],
    directoryTop: 2450, directoryLeft: 0, pageX: 0, pageY: 0 });
  assert.equal(tree.scrollTop, 2450);
  assert.equal(group.open, true);
  tree.scrollTop = 2700;
  ui.runTimers();
  assert.equal(tree.scrollTop, 2700);
  assert.equal(focused, 1);
  console.log("185 review rows, duplicate groups, target level + direction and subsequent scroll passed");
}

// A second keystroke enters the debounce timer while the first auto-save is
// still in flight. It must reach the server before the confirmation is built.
for (const mode of ["accepted", "rejected", "stale-preview"]) {
  const ui = setup(assert, component, componentPath, vm);
  const d = { project: { ...project, status: "completed" }, scoreEntries: [], reportNarrative: { nextSteps: "先前文字" } };
  Object.assign(ui.model, { route: "/workbench/maturity/p", details: { p: d }, activeTab: "report",
    workspace: { workspaceId, storageVersion: 2, persistence: "local_sqlite" } });
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  let revision = project.revision, stored, confirmation;
  const sent = [];
  ui.window.crypto.randomUUID = randomUUID;
  ui.window.confirm = prompt => { confirmation = prompt; return true; };
  ui.window.sapdDataClient = { async maturityProject(payload) {
    sent.push(payload);
    if (payload.action === "save") {
      if (sent.length === 1) await pending;
      else if (mode === "rejected") return { data: { ok: false, dataState: "rejected", message: "权限不足" } };
      stored = structuredClone(payload.reportNarrative);
      return { data: { ok: true, detail: { project: { ...d.project, revision: ++revision } } } };
    }
    if (payload.operation === "preview") return { data: { ok: true, edition: 1, preview: "proof",
      narrative: mode === "stale-preview" ? { nextSteps: "先前文字" } : stored } };
    return { data: { ok: true, detail: { project: { ...project, revision: ++revision }, currentReport: { edition: 1 },
      scoreEntries: [], reportNarrative: stored } } };
  } };
  ui.persistDetail(d);
  const running = ui.publishReport(d, "formal");
  await Promise.resolve();
  assert.equal(sent.length, 1);
  ui.handleInput({ target: { matches: rule => rule === "[data-maturity-report-field]",
    dataset: { maturityReportField: "nextSteps" }, value: "第二次输入" } });
  assert.equal(ui.model.pendingPersistenceDetail, d);
  release();
  await running;
  ui.runTimers();
  if (mode === "rejected") await assert.rejects(ui.flushWrites(d), /权限不足/);
  else await ui.flushWrites(d);
  assert.equal(d.reportNarrative.nextSteps, "第二次输入");
  assert.equal(stored.nextSteps, mode === "rejected" ? "先前文字" : "第二次输入");
  const actions = sent.map(row => row.operation || row.action);
  if (mode === "accepted") {
    assert.deepEqual(actions, ["save", "save", "preview", "formal"]);
    assert.deepEqual(sent.map(row => row.revision), [3, 4, 5, 5]);
    assert.match(confirmation, /第二次输入/);
    assert.doesNotMatch(confirmation, /先前文字/);
    assert.equal(d.project.revision, 6);
  } else {
    assert.equal(confirmation, undefined);
    assert.deepEqual(actions, mode === "rejected" ? ["save", "save"] : ["save", "save", "preview"]);
  }
}
console.log("pre-publication auto-save drains delayed keystrokes, rejects stale previews and blocks failed saves");

// A legacy child can use a single ITEM marker for both current and target.
for (const persistence of ["local_sqlite", "browser_local_only"]) {
  const ui = setup(assert, component, componentPath, vm);
  ui.model.workspace = { workspaceId, storageVersion: 2, persistence };
  const items = [{ id: "only" }];
  const dirty = { current: true, currentDimensions: new Set(["organization"]), targetDimensions: new Set(),
    currentNoteDimensions: new Set(), targetNoteDimensions: new Set() };
  for (const prior of ["legacy", "explicit", "notes"]) {
    const entry = { scoreItemId: "only", lastUpdateScope: "ITEM", isApplicable: true,
      elements: { data: "L2" }, targetElements: { data: "L4" }, dimensionNotes: { data: "独立现状说明" },
      targetDimensionNotes: { data: "独立目标说明" } };
    if (prior === "explicit") Object.assign(entry, { l2CurrentIndividuallyAdjusted: true, l2TargetIndividuallyAdjusted: true });
    if (prior === "notes") Object.assign(entry, { elements: {}, targetElements: {} });
    const d = { scoreEntries: [entry] };
    ui.applyL2BatchDraftToChildren(d, "cap", items, { current: { organization: "L3" } }, dirty);
    const locks = ui.capabilityL2SideLockState(d, items);
    assert.ok(locks.target && locks.current, persistence + " " + prior);
    assert.equal(entry.dimensionNotes.data, "独立现状说明");
    assert.equal(entry.targetDimensionNotes.data, "独立目标说明");
    assert.equal(entry.elements.data, prior === "notes" ? undefined : "L2");
    assert.equal(entry.targetElements.data, prior === "notes" ? undefined : "L4");
    const excluded = structuredClone({ ...entry, isApplicable: false });
    d.scoreEntries = [excluded];
    const before = JSON.stringify(excluded);
    ui.applyL2BatchDraftToChildren(d, "cap", items, { current: { organization: "L2" } }, dirty);
    assert.equal(JSON.stringify(excluded), before);
  }
}
console.log("single-dimension saves preserve untouched manual values, explanations, locks and excluded entries");

// Four new levels do not imply consent to replace the explanations.
for (const side of ["current", "target"]) {
  const ui = setup(assert, component, componentPath, vm);
  const dims = ["organization", "process", "tool", "data"];
  const items = [{ id: "A" }, { id: "B" }];
  const notes = side === "current" ? "dimensionNotes" : "targetDimensionNotes";
  const opposite = side === "current" ? "target" : "current";
  for (const mode of ["levels", "partial", "replace", "clear", "empty"]) {
    const d = { scoreEntries: items.map(({ id }) => ({
      scoreItemId: id, isApplicable: true, lastUpdateScope: "ITEM",
      elements: { organization: "L1" }, targetElements: { organization: "L5" },
      [notes]: mode === "empty" ? {} : { process: "流程说明" + id, data: "数据说明" + id },
      ...(id === "A" ? { l2CurrentIndividuallyAdjusted: true, l2TargetIndividuallyAdjusted: true } : {}),
    })) };
    const dirty = { currentDimensions: new Set(), targetDimensions: new Set(), currentNoteDimensions: new Set(),
      targetNoteDimensions: new Set(), [side]: true, [side + "Dimensions"]: new Set(dims) };
    if (mode === "partial") dirty[side + "NoteDimensions"].add("process");
    if (["replace", "clear"].includes(mode)) dirty[side + "NoteDimensions"] = new Set(["process", "data"]);
    const draft = { [side]: Object.fromEntries(dims.map(key => [key, "L3"])),
      [side + "Notes"]: mode === "clear" ? {} : { process: "统一流程", data: "统一数据" } };
    ui.applyL2BatchDraftToChildren(d, "cap", items, draft, dirty);
    const protectedNote = mode === "levels" || mode === "partial";
    for (const entry of d.scoreEntries) {
      const locks = ui.capabilityL2SideLockState(d, [{ id: entry.scoreItemId }]);
      assert.equal(locks[side], protectedNote, [side, mode, entry.scoreItemId].join("/"));
      assert.equal(locks[opposite], true);
      if (protectedNote) assert.equal(entry[notes].data, "数据说明" + entry.scoreItemId);
      if (mode === "replace") assert.equal(entry[notes].data, "统一数据");
      if (mode === "clear") assert.equal(Object.keys(entry[notes]).length, 0);
    }
  }
}
console.log("full level edits keep untouched current and target explanations protected until explicit replacement or clearing");

// A note entered after a uniform batch overrides its explicit false marker,
// even when the score itself is unchanged.
{
  const ui = setup(assert, component, componentPath, vm);
  const entry = { scoreItemId: "only", isApplicable: true, elements: {}, targetElements: {},
    l2CurrentIndividuallyAdjusted: false, l2TargetIndividuallyAdjusted: false };
  const d = { project: { ...project, status: "scoring" }, scoreEntries: [entry],
    template: { scoreItems: [{ id: "only" }] } };
  Object.assign(ui.model, { route: "/workbench/maturity/p", details: { p: d },
    workspace: { workspaceId, storageVersion: 2, persistence: "local_sqlite" } });
  ui.window.sapdDataClient = { maturityProject: () => ({ data: { ok: true, unchanged: true } }) };
  for (const [selector, field] of [["[data-score-dimension-note]", "scoreDimensionNote"], ["[data-score-target-dimension-note]", "scoreTargetDimensionNote"]]) {
    ui.handleInput({ target: { matches: rule => rule === selector,
      dataset: { scoreItemId: "only", [field]: "data" }, value: "补充说明" } });
    await ui.flushWrites(d);
    assert.equal(entry.l2CurrentIndividuallyAdjusted, true);
    assert.equal(entry.l2TargetIndividuallyAdjusted, field === "scoreTargetDimensionNote");
  }
}

// Tracking keeps past actions, but must not misrepresent their saved levels as today's result.
{
  const ui = setup(assert, component, componentPath, vm);
  ui.model.workspace = { workspaceId, storageVersion: 2, persistence: "local_sqlite" };
  const d = { project, result: { gapItems: [], capabilityResults: [
    { id: "A", name: "本次能力", code: "A", currentLevel: "L4", targetLevel: "L4", gapIndex: 0 }] },
    improvementRoadmap: [{ capabilityId: "A", currentLevel: "L1", targetLevel: "L3", owner: "原负责人", priority: "P1", priorityScore: 85 },
      { capabilityId: "B", capabilityName: "移出范围", currentLevel: "L2", targetLevel: "L4", action: "保留历史行动" }] };
  const original = JSON.stringify(d);
  const markup = ui.renderImprovementRoadmap(d);
  for (const value of ["本次能力", "原负责人", "L4 → L4", "差距 0.00", "移出范围", "保留历史行动", "— → —"]) assert.ok(markup.includes(value), value);
  assert.doesNotMatch(markup, /L1 → L3|L2 → L4|85\.0/);
  assert.equal(JSON.stringify(d), original);
}

// The first publication completed on the server but its HTTP response was lost.
// A second preview at the obsolete revision would fail before recovering it.
for (const mode of ["lost", "slow", "preview-edit", "rejected"]) {
  const ui = setup(assert, component, componentPath, vm);
  const d = { project: { ...project, status: "completed" }, scoreEntries: [], reportNarrative: { nextSteps: "已预览" } };
  Object.assign(ui.model, { route: "/workbench/maturity/p", details: { p: d }, activeTab: "report",
    workspace: { workspaceId, storageVersion: 2, persistence: "local_sqlite" } });
  ui.window.crypto.randomUUID = randomUUID;
  let confirmations = 0;
  const requests = [];
  ui.window.confirm = () => { confirmations++; return true; };
  ui.window.sapdDataClient = { async maturityProject(payload) {
    requests.push(payload);
    if (payload.operation === "preview") {
      if (mode === "preview-edit") d.reportNarrative.nextSteps = "新计划";
      return { data: { ok: true, edition: 1, preview: "proof", narrative: { nextSteps: "已预览" } } };
    }
    if (payload.action === "save") return { data: { ok: true, detail: { project: { ...project, revision: 5 } } } };
    if (mode === "lost" && requests.length === 2) throw new Error("连接超时");
    if (mode === "rejected" && requests.length === 2) return { data: { ok: false, dataState: "rejected", message: "权限不足" } };
    if (mode === "slow") {
      d.reportNarrative.nextSteps = "新计划";
      ui.persistDetail(d);
      await Promise.resolve();
    }
    return { data: { ok: true, detail: { project: { ...project, revision: 4 }, currentReport: { edition: 1 },
      scoreEntries: [], reportNarrative: { nextSteps: "已预览" } } } };
  } };
  await ui.publishReport(d, "formal");
  if (mode === "lost" || mode === "rejected") await ui.publishReport(d, "formal");
  if (mode === "lost") {
    assert.deepEqual(requests.map(row => row.operation), ["preview", "formal", "formal"]);
    assert.deepEqual(requests[1], requests[2]);
    assert.equal(confirmations, 1);
  } else if (mode === "rejected") {
    assert.equal(confirmations, 2);
    assert.notEqual(requests[1].requestId, requests[3].requestId);
  } else if (mode === "slow") {
    await ui.flushWrites(d);
    assert.equal(d.reportNarrative.nextSteps, "新计划");
    assert.equal(d.reportNarrativeDirty, true);
    assert.equal(requests.at(-1).revision, 4);
    assert.equal(d.project.revision, 5);
  } else {
    assert.equal(confirmations, 0);
    assert.equal(requests.length, 1);
    assert.equal(d.reportNarrative.nextSteps, "新计划");
  }
}
console.log("formal report retry, definitive rejection and late preview/publication replies passed");

for (const field of ["evidenceReference", "evidenceRef", "evidenceNotes", "targetReason", "naReason", "lastUpdateScope", "evidenceLevel"]) {
  const ui = setup(assert, component, componentPath, vm);
  const entry = { [field]: field === "evidenceLevel" ? "E2" : field === "lastUpdateScope" ? "ITEM" : "保留", targetDimensionNotes: {} };
  const d = { project: { id: "p", status: "template_configuring" }, scoreEntries: [entry] };
  ui.model.details = { p: d };
  await ui.importTemplate(d, {});
  assert.match(ui.model.toast, /已有评估依据/, field);
  if (field !== "lastUpdateScope") assert.ok(ui.entryIsStarted(entry), field);
}

// Restoring a template creates a new version even if its visible name and ID
// remain unchanged. An old draft must require an explicit new selection.
for (const replacement of ["same", "retired", "deleted", "restored", "changed", "retained"]) {
  const ui = setup(assert, component, componentPath, vm);
  const source = { id: "policy", versionId: "old", projectId: "source", snapshotId: "snapshot", contentHash: "v1" };
  const current = { ...source };
  if (replacement === "restored") current.versionId = "new";
  if (replacement === "retained") current.projectId = "copy";
  if (replacement === "changed") current.contentHash = "v2";
  ui.model.workspace = { persistence: "local_sqlite", storageVersion: 2, workspaceId, template: { id: "standard" } };
  ui.model.details = replacement === "deleted" ? {} : { source: {
    project: { id: "source", templateWorkspace: true }, available: replacement !== "retired", source: current,
    template: { id: source.id, type: "custom", status: "validated", name: "行业模板" } } };
  ui.openCreateWizard({ project: { id: "draft", name: "保留名称", status: "draft", templateType: "custom",
    templateLibraryId: source.id, selectedSource: source, draftStep: 3, intent: "direct" } });
  assert.equal(ui.model.createDraft.name, "保留名称");
  assert.equal(ui.model.createStep, replacement === "same" ? 3 : 2, replacement);
  if (replacement !== "same") {
    assert.match(ui.model.createErrors.templateType, /重新选择/);
    assert.equal(ui.model.createDraft.templateLibraryId, "");
    assert.equal(ui.model.createDraft.source, undefined);
  }
}
console.log("resumed drafts require explicit reselection after retirement, deletion or source version change");

// Python owns the disposable directory. Each real command reopens SQLite in
// a separate process. Drop replies only *after* that process has committed.
if (process.argv[2] && process.argv[3]) {
  const [python, folder] = process.argv.slice(2);
  const initial = JSON.parse(readFileSync(0, "utf8"));
  const invoke = [
    "import json,sys",
    "sys.path[:0] = ['src','scripts']",
    "from sapd_wiki import maturity_workspace as w",
    "from audit_maturity_legacy_continuation import standard",
    "def model():",
    "    data = standard()",
    "    data['template']['knowledgeSnapshotId'] = 'synthetic-050'",
    "    return data",
    "w.configure_store(sys.argv[1])",
    "print(json.dumps(w.command(json.load(sys.stdin), model), ensure_ascii=False))",
  ].join("\n");
  const ui = setup(assert, component, componentPath, vm);
  ui.window.crypto.randomUUID = randomUUID;
  ui.window.confirm = () => true;
  ui.model.workspace = { workspaceId: initial.workspaceId, storageVersion: 2, persistence: "local_sqlite" };
  ui.model.route = "/workbench/maturity";
  ui.model.navigate = route => { ui.model.route = route; };
  const sent = [], committed = [];
  let lose = "";
  ui.window.sapdDataClient = { maturityProject(args) {
    sent.push(structuredClone(args));
    const result = JSON.parse(execFileSync(python, ["-c", invoke, folder], {
      input: JSON.stringify(args), encoding: "utf8", maxBuffer: 64 * 1024 * 1024,
    }));
    assert.equal(result.ok, true, result.message);
    committed.push([result.detail.project.id, result.detail.project.revision, Boolean(result.repeated)]);
    const failure = lose === "on-create" ? (args.action === "create" ? "throw" : "") : lose;
    if (failure) lose = "";
    if (failure === "throw") throw new Error("回执中断");
    if (failure === "envelope") return { data: { ok: false, data_state: "api_unavailable", error: "回执中断" } };
    return { data: result };
  } };
  const begin = name => {
    ui.openCreateWizard();
    Object.assign(ui.model.createDraft, initial.fields, { name, templateType: "base",
      templateLibraryId: initial.source.id, source: initial.source, intent: "direct" });
    ui.model.createStep = 3;
  };
  begin("首次建项");
  lose = "envelope";
  await ui.createProject();
  assert.equal(ui.model.createOpen, true);
  await ui.createProject();
  assert.deepEqual(sent[0], sent[1]);
  const id = committed[0][0];
  assert.deepEqual(committed[1], [id, 1, true]);
  const current = ui.model.details[id];
  assert.equal(ui.dashboardSnapshot().total, 1);
  function edit(note) {
    current.scoreEntries[0].note = note;
    current.scoreEntries[0].elements.organization = "L3";
    ui.persistDetail(current);
  }
  const retry = () => ui.lifecycleAction("retry-save", { dataset: {} }, current);
  for (const note of ["第一笔", "第二笔"]) {
    edit(note);
    await ui.flushWrites(current);
  }
  assert.equal(current.project.revision, 3);
  lose = "throw";
  edit("服务端已收");
  await assert.rejects(ui.flushWrites(current), /回执中断/);
  assert.equal(current.project.revision, 3);
  assert.deepEqual(committed.at(-1), [id, 4, false]);
  edit("中断后补写");
  retry();
  await ui.flushWrites(current);
  assert.deepEqual(sent[4], sent[5]);
  assert.equal(sent[5].scoreEntries[0].note, "服务端已收");
  assert.equal(sent[6].scoreEntries[0].note, "中断后补写");
  assert.equal(sent[6].revision, 4);
  assert.notEqual(sent[5].requestId, sent[6].requestId);
  assert.equal(current.project.revision, 5);
  assert.equal(current.localSaveState, "saved");
  lose = "envelope";
  edit("后续独立编辑");
  await assert.rejects(ui.flushWrites(current), /回执中断/);
  retry();
  await ui.flushWrites(current);
  assert.deepEqual(sent[7], sent[8]);
  assert.equal(current.project.revision, 6);
  assert.equal(ui.dashboardSnapshot().total, 1);

  begin("另一次建项");
  lose = "throw";
  await ui.createProject();
  ui.model.createDraft.note = "建项回执中断后补写";
  await ui.createProject();
  assert.deepEqual(sent[9], sent[10]);
  assert.notEqual(sent[0].requestId, sent[9].requestId);
  assert.equal(sent[11].action, "save");
  assert.equal(sent[11].revision, 1);
  assert.equal(ui.model.details[committed[9][0]].project.note, "建项回执中断后补写");
  assert.equal(ui.dashboardSnapshot().total, 2);

  await ui.createIsolated("trial", { seed: "demo-project-002" });
  const trialId = committed.at(-1)[0];
  const trial = ui.model.details[trialId];
  assert.equal(trial.project.temporaryTrial, true);
  const discard = async () => {
    ui.lifecycleAction("leave-trial", { dataset: {} }, trial);
    await new Promise(resolve => setImmediate(resolve));
  };
  lose = "throw";
  await discard();
  assert.equal(ui.model.details[trialId], trial);
  await discard();
  assert.deepEqual(sent.at(-2), sent.at(-1));
  assert.equal(ui.model.details[trialId], undefined);
  assert.equal(ui.dashboardSnapshot().total, 2);
  // A committed create cannot be converted back into a new draft.
  begin("建项转草稿");
  lose = "throw";
  await ui.createProject();
  const created = committed.at(-1)[0];
  const afterCreate = sent.length;
  ui.model.createDraft.note = "未确认变更";
  await ui.saveCreateDraft();
  assert.equal(sent.length, afterCreate + 1);
  assert.deepEqual(sent.at(-1), sent.at(-2));
  assert.equal(sent.at(-1).action, "create");
  assert.match(ui.model.toast, /项目已创建，不能另存为建项草稿/);
  assert.equal(ui.model.createOpen, true);
  assert.equal(ui.model.createDraft.note, "未确认变更");
  await ui.saveCreateDraft();
  assert.equal(sent.length, afterCreate + 1);
  ui.closeCreateWizard();
  assert.equal(ui.model.createOpen, false);
  assert.equal(ui.model.details[created].project.revision, 1);
  assert.notEqual(ui.model.details[created].project.note, "未确认变更");
  assert.equal(ui.dashboardSnapshot().total, 3);

  // A committed draft is confirmed with its actual identity and revision.
  begin("草稿转建项");
  lose = "envelope";
  await ui.saveCreateDraft();
  const drafted = committed.at(-1)[0];
  ui.model.createDraft.note = "找回草稿后补写";
  await ui.createProject();
  assert.deepEqual(sent.at(-3), sent.at(-2));
  assert.equal(sent.at(-2).action, "draft");
  assert.equal(sent.at(-1).action, "create");
  assert.notEqual(sent.at(-1).requestId, sent.at(-2).requestId);
  assert.equal(sent.at(-1).id, drafted);
  assert.equal(sent.at(-1).revision, 1);
  assert.equal(ui.model.details[drafted].project.note, "找回草稿后补写");
  assert.equal(ui.model.details[drafted].project.revision, 2);
  assert.equal(ui.model.route, "/workbench/maturity/" + drafted);
  assert.equal(ui.dashboardSnapshot().total, 4);

  // Lose the follow-up confirmation too, switch back and finally apply a
  // later edit. All writes must stay with that single recovered project.
  begin("连续切换");
  lose = "envelope";
  await ui.saveCreateDraft();
  const switched = committed.at(-1)[0];
  lose = "on-create";
  await ui.createProject();
  assert.equal(sent.at(-1).id, switched);
  ui.model.createDraft.note = "连续切换后修改";
  await ui.saveCreateDraft();
  assert.deepEqual(sent.at(-1), sent.at(-2));
  assert.match(ui.model.toast, /项目已创建/);
  await ui.createProject();
  assert.equal(sent.at(-1).action, "save");
  assert.equal(sent.at(-1).id, switched);
  assert.equal(sent.at(-1).revision, 2);
  assert.equal(ui.model.details[switched].project.revision, 3);
  assert.equal(ui.model.details[switched].project.note, "连续切换后修改");
  assert.equal(ui.dashboardSnapshot().total, 5);
  console.log("create -> draft, draft -> create and interrupted double switch passed");
  console.log("real SQLite lost acknowledgements: create, v3/v4 retry + v5 edit, same-input retry, new wizard and trial delete passed");
}
