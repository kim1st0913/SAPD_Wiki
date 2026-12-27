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
  .replace("window.__maturityTest = { model,", "window.__maturityTest = { model, command, exportScoreExchange, rememberPosition, lifecycleAction, createIsolated, closeCreateWizard,");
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
