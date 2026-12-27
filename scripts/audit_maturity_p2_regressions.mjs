#!/usr/bin/env node
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const componentPath = path.join(root, "frontend/capability-browser/components/MaturityAssessmentWorkbench.js");
const component = readFileSync(componentPath, "utf8");
const appSource = readFileSync(path.join(root, "frontend/capability-browser/app.js"), "utf8");

for (const token of [
  "function scheduleDetailPersistence(detail)",
  "}, 300);",
  "function flushScheduledDetailPersistence()",
  'window.addEventListener("pagehide", flushScheduledDetailPersistence)',
  "pendingProjectId !== detail.project.id",
]) {
  assert(component.includes(token), `missing batched persistence contract: ${token}`);
}

for (const token of [
  'const homePage = model.root?.querySelector(".maturity-v1-list-page")',
  "homeTop",
  "homeLeft",
  "homePage.scrollTop = state.homeTop",
]) {
  assert(component.includes(token), `missing homepage scroll restoration contract: ${token}`);
}

for (const token of [
  "function rememberDeleteReturnFocus(actionTarget)",
  "function restoreDeleteReturnFocus(fallbackSelector)",
  "function applyDeleteModalInertBoundary(deleteLayer)",
  'document.addEventListener("keydown", handleDeleteModalKeydown, true)',
  'const deleteModal = model.root?.querySelector(".maturity-v53-delete-modal")',
  "!deleteModal.contains(document.activeElement)",
  "sibling.inert = true",
]) {
  assert(component.includes(token), `missing delete-dialog focus contract: ${token}`);
}

const renderWorkbenchSource = appSource.slice(
  appSource.indexOf("function renderWorkbench()"),
  appSource.indexOf("function sourceSearchPlaceholder("),
);
assert(
  renderWorkbenchSource.indexOf("MaturityAssessmentWorkbench?.unmount?.()") >= 0
    && renderWorkbenchSource.indexOf("MaturityAssessmentWorkbench?.unmount?.()") < renderWorkbenchSource.indexOf('setHtml("workbenchWorkspace"'),
  "workbench root replacement did not unmount the maturity component first",
);
const setActiveViewSource = appSource.slice(
  appSource.indexOf("function setActiveView("),
  appSource.indexOf("function bindEvents("),
);
assert(
  setActiveViewSource.includes('previousView === "workbench"')
    && setActiveViewSource.includes("MaturityAssessmentWorkbench?.unmount?.()"),
  "leaving the workbench did not unmount the maturity component",
);

const modelingGuideSource = appSource.slice(
  appSource.indexOf("function renderModelingLanguageGuide("),
  appSource.indexOf("function renderMaturityModelGuideNav("),
);
assert(
  modelingGuideSource.includes('bindSpecializedWheelSurfaces($("contentList"));'),
  "modeling language poster did not bind its local wheel surface after rendering",
);

function maturityHarness(storage = new Map()) {
  let nextTimer = 1;
  const timers = new Map();
  const storageReadKeys = [];
  const storageWritesByKey = new Map();
  let storageWriteCount = 0;
  let failedWrites = 0;
  let failedReads = 0;
  let writeFailure = null;
  let readFailure = null;
  let elementFromPoint = () => null;
  const window = {
    sapdComponents: {},
    localStorage: {
      getItem(key) {
        storageReadKeys.push(key);
        if (failedReads > 0) {
          failedReads -= 1;
          throw readFailure || new Error("storage unavailable");
        }
        return storage.get(key) ?? null;
      },
      setItem(key, value) {
        storageWriteCount += 1;
        storageWritesByKey.set(key, (storageWritesByKey.get(key) || 0) + 1);
        if (failedWrites > 0) {
          failedWrites -= 1;
          throw writeFailure || new Error("storage unavailable");
        }
        storage.set(key, String(value));
      },
      removeItem(key) { storage.delete(key); },
    },
    sessionStorage: { getItem() { return null; }, setItem() {} },
    clearTimeout(id) { timers.delete(id); },
    setTimeout(callback) {
      const id = nextTimer++;
      timers.set(id, callback);
      return id;
    },
    requestAnimationFrame(callback) { callback(); },
    addEventListener() {},
    scrollX: 0,
    scrollY: 0,
    innerWidth: 1920,
    innerHeight: 1080,
    scrollTo(x, y) { this.scrollX = x; this.scrollY = y; },
    CSS: { escape: (value) => String(value) },
    crypto: { randomUUID: () => "test-uuid" },
  };
  class FileReader {
    readAsDataURL() {
      this.result = "data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,ZmFrZQ==";
      this.onload?.();
    }
  }
  const documentListeners = new Map();
  const documentListenerCounts = new Map();
  const document = {
    activeElement: null,
    body: null,
    documentElement: { dataset: { sapdUiScale: "1" } },
    querySelector() { return null; },
    getElementById() { return null; },
    elementFromPoint(clientX, clientY) { return elementFromPoint(clientX, clientY); },
    addEventListener(type, listener, capture) {
      const key = `${type}:${Boolean(capture)}`;
      documentListeners.set(key, listener);
      documentListenerCounts.set(key, (documentListenerCounts.get(key) || 0) + 1);
    },
    removeEventListener(type, listener, capture) {
      const key = `${type}:${Boolean(capture)}`;
      if (documentListeners.get(key) === listener) documentListeners.delete(key);
    },
  };
  const marker = "  components.MaturityAssessmentWorkbench = {";
  assert(component.includes(marker), "maturity test harness injection point missing");
  const instrumented = component.replace(marker, `  window.__maturityTest = { model, archivePending: () => archiveRead?.pending, projectPrimaryAction, restoreDeleteReturnFocus, saveAndAdvanceScoreItem, flushScoreInspector, capabilityL2SideLockState, reportV2Facts, renderReportV2AuthoringRow, REPORT_V2_FIELDS, renderReportNavigation, renderExchangeBatches, handleClick, handleInput, handleChange, renderFeedback, renderL2ScoreFooter, updateScoreEntry, deleteProjectFromLocalWorkspace, flushWrites, templateImportHistory, openCreateWizard, reportSurfaceDetail, downloadReport, previewTemplateExchange, scoreImportButton, mountMaturityDialog, closeDepartedDialog, persistDetail, scheduleDetailPersistence, flushScheduledDetailPersistence, hydrateWorkspace, dashboardSnapshot, bindRoot, handleDeleteModalKeydown, applyDeleteModalInertBoundary, clearDeleteModalInertBoundary, restoreRenderPosition, render, renderProjectList, displayTemplateName, standardProjectTemplateName, standardCustomTemplateName, syncMaturityShellHeader, copyTemplateSubtree, createStandaloneTemplateWorkspace, refreshHydratedAssessments, restorePersistedReports, importTemplate, importScoreExchange, generateReport, calculateDetail, saveCreateDraft, createProject, saveProjectInfo, validateTemplate, completeAssessment, unlockAssessmentForEditing, beginScoreDirectoryResize, safeStore, writeStore, localStoreFailureSnapshot, localStoreFailureMessage, persistenceFailureFeedback, maturityAdaptiveScale, maturityLogicalPoint, maturityLogicalRectSize, maturityContextMenuPosition, fitMaturityContextMenuToViewport, maturityLogicalWheelDelta, closestTemplateContextTarget, unmount: typeof unmount === "function" ? unmount : undefined };\n${marker}`);
  vm.runInNewContext(instrumented, {
    window,
    document,
    documentListeners,
    documentListenerCounts,
    window,
    console,
    structuredClone,
    CSS: window.CSS,
    FileReader,
    Blob,
    URL,
  }, { filename: componentPath });
  return {
    ...window.__maturityTest,
    document,
    documentListeners,
    documentListenerCounts,
    window,
    storage,
    storageReadKeys,
    storageWriteCount(key) { return key == null ? storageWriteCount : (storageWritesByKey.get(key) || 0); },
    failNextReads(count, error = null) { failedReads = count; readFailure = error; },
    failNextWrites(count, error = null) { failedWrites = count; writeFailure = error; },
    setElementFromPoint(callback) { elementFromPoint = callback; },
    runTimers() {
      while (timers.size) {
        const pending = [...timers.values()];
        timers.clear();
        pending.forEach((callback) => callback());
      }
    },
  };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function assessmentDetail(id = "project-assessment") {
  return {
    project: { id, name: id, status: "completed", readOnly: true, updatedAt: "2026-08-05 10:00" },
    template: { id: "template", snapshotId: "template-snapshot", type: "base", categories: [], capabilities: [], focuses: [], services: [], scoreItems: [] },
    scoreEntries: [],
    result: {
      ok: true,
      summary: { statisticsReady: true, completionRate: 100, notScoredCount: 0, targetBelowCurrentCount: 0 },
      calculationRun: { inputHash: "input-hash", resultHash: "result-hash" },
    },
    resultStale: false,
    dirty: false,
    calculationRevision: 0,
    report: {
      id: "old-receipt",
      ok: true,
      formal: true,
      reportModel: { schemaVersion: "sapd-maturity-report-model-v2" },
      persistence: { projectId: id, artifactId: "old-artifact", reportId: "old-receipt" },
    },
    reportNarrative: { executiveSummary: "old narrative" },
    reportNarrativeDirty: false,
    reportV2Conclusions: {},
    improvementRoadmap: [],
    exchangeBatches: [],
    scoreImportIssues: [],
    locallyStored: true,
  };
}

function fullReport(id, detail) {
  return {
    id,
    ok: true,
    formal: true,
    html: `<p>${id}</p>`,
    markdown: id,
    reportModel: {
      schemaVersion: "sapd-maturity-report-model-v3",
      project: { id: detail.project.id },
      resultSnapshot: { calculationRun: { ...detail.result.calculationRun } },
      resultVersion: { resultHash: detail.result.calculationRun.resultHash, templateSnapshotId: detail.template.snapshotId },
    },
    persistence: { projectId: detail.project.id, artifactId: `${id}-artifact`, reportId: id },
  };
}

function editableAssessment(id) {
  const project = assessmentDetail(id);
  project.project.status = "scoring";
  project.project.readOnly = false;
  project.resultStale = true;
  project.dirty = true;
  return project;
}

function readyCalculation(marker) {
  return {
    ok: true,
    marker,
    summary: { statisticsReady: true, completionRate: 100, notScoredCount: 0, targetBelowCurrentCount: 0 },
    calculationRun: { inputHash: `${marker}-input`, resultHash: `${marker}-result` },
  };
}

{
  const harness = maturityHarness();
  harness.model.workspace = { template: assessmentDetail().template, dictionarySnapshot: { id: "dictionary" } };
  harness.model.createDraft = {
    name: "新项目", organization: "测试组织", industry: "测试行业", companySize: "中型", customerCharacteristics: "", constraints: "",
    owner: "负责人", plannedStartDate: "", plannedEndDate: "", assessors: "评估员", note: "", templateType: "base", templateLibraryId: "template",
  };
  harness.model.createOpen = true;
  harness.failNextWrites(2);
  harness.createProject();
  assert.equal(harness.model.createOpen, true, "failed project creation closed the wizard and implied success");
  assert.deepEqual(Object.keys(harness.model.details), [], "failed project creation remained in the live workspace");
  assert.equal(harness.model.toastTone, "error");

  harness.createProject();
  assert.equal(harness.model.createOpen, false, "successful project creation did not close the wizard");
  assert.equal(Object.keys(harness.model.details).length, 1);
  assert.equal(harness.model.toastTone, "success");
}

{
  const harness = maturityHarness();
  harness.model.workspace = { template: assessmentDetail().template };
  harness.model.createDraft = {
    name: "草稿", organization: "测试组织", industry: "测试行业", companySize: "中型", customerCharacteristics: "", constraints: "",
    owner: "负责人", plannedStartDate: "", plannedEndDate: "", assessors: "", note: "", templateType: "", templateLibraryId: "",
  };
  harness.model.createOpen = true;
  harness.failNextWrites(2);
  harness.saveCreateDraft();
  assert.equal(harness.model.createOpen, true, "failed draft save closed the wizard and implied success");
  assert.deepEqual(Object.keys(harness.model.details), [], "failed draft save remained in the live workspace");
  assert.equal(harness.model.toastTone, "error");

  harness.saveCreateDraft();
  assert.equal(harness.model.createOpen, false);
  assert.equal(Object.keys(harness.model.details).length, 1);
  assert.equal(harness.model.toastTone, "success");
}

{
  const harness = maturityHarness();
  const project = editableAssessment("project-info-save");
  project.project.organization = "旧组织";
  project.project.industry = "旧行业";
  project.project.companySize = "小型";
  project.project.owner = "旧负责人";
  harness.model.details = { [project.project.id]: project };
  harness.model.projectInfoEditId = project.project.id;
  const values = {
    maturityProjectInfoName: project.project.name,
    maturityProjectInfoOrganization: "新组织",
    maturityProjectInfoIndustry: "新行业",
    maturityProjectInfoCompanySize: "中型",
    maturityProjectInfoCharacteristics: "",
    maturityProjectInfoConstraints: "",
    maturityProjectInfoOwner: "新负责人",
    maturityProjectInfoStartDate: "",
    maturityProjectInfoEndDate: "",
    maturityProjectInfoAssessors: "",
    maturityProjectInfoNote: "",
  };
  harness.document.getElementById = (id) => ({ value: values[id] ?? "" });
  harness.failNextWrites(2);
  harness.saveProjectInfo(project);
  assert.equal(project.project.organization, "旧组织", "failed project-info save remained applied in memory");
  assert.equal(harness.model.projectInfoEditId, project.project.id, "failed project-info save closed the editor");
  assert.equal(harness.model.toastTone, "error");

  harness.saveProjectInfo(project);
  assert.equal(project.project.organization, "新组织");
  assert.equal(harness.model.projectInfoEditId, "");
  assert.equal(harness.model.toastTone, "success");
}

{
  const harness = maturityHarness();
  const project = editableAssessment("project-template-validation-race");
  project.template.type = "custom";
  const response = deferred();
  harness.model.details = { [project.project.id]: project };
  harness.window.sapdDataClient = { validateMaturityTemplate: () => response.promise };
  const validating = harness.validateTemplate(project);
  project.calculationRevision += 1;
  project.template.name = "用户随后修改的新模板";
  response.resolve({ data: { valid: true, snapshotId: "stale-snapshot" } });
  await validating;
  assert.equal(project.template.name, "用户随后修改的新模板");
  assert.notEqual(project.template.snapshotId, "stale-snapshot", "stale validation marked newer template content valid");
  assert.notEqual(project.template.status, "validated");
  assert.equal(harness.model.toastTone, "error");
}

{
  const harness = maturityHarness();
  const project = editableAssessment("project-template-validation-save");
  project.template.type = "custom";
  harness.model.details = { [project.project.id]: project };
  harness.window.sapdDataClient = { validateMaturityTemplate: async () => ({ data: { valid: true, snapshotId: "validated-snapshot" } }) };
  harness.failNextWrites(2);
  await harness.validateTemplate(project);
  assert.notEqual(project.template.status, "validated", "unsaved validation result remained active");
  assert.equal(harness.model.toastTone, "error");

  await harness.validateTemplate(project);
  assert.equal(project.template.status, "validated");
  assert.equal(harness.model.toastTone, "success");
}

{
  const harness = maturityHarness();
  const project = editableAssessment("project-completion-save");
  harness.model.details = { [project.project.id]: project };
  harness.window.sapdDataClient = { calculateMaturityAssessment: async ({ project: requestProject }) => ({ data: readyCalculation(requestProject.status === "completed" ? "final" : "validation") }) };
  harness.failNextWrites(2);
  await harness.completeAssessment(project);
  assert.equal(project.project.status, "scoring", "completion with failed final persistence remained locked in memory");
  assert.equal(project.project.readOnly, false);
  assert.equal(project.localSaveState, "error");
  assert.equal(harness.model.toastTone, "error");

  await harness.completeAssessment(project);
  assert.equal(project.project.status, "completed");
  assert.equal(project.project.readOnly, true);
  assert.equal(harness.model.toastTone, "success");
}

{
  const harness = maturityHarness();
  const project = editableAssessment("project-completion-race");
  const response = deferred();
  harness.model.details = { [project.project.id]: project };
  harness.window.sapdDataClient = { calculateMaturityAssessment: () => response.promise };
  const completing = harness.completeAssessment(project);
  const replacement = editableAssessment(project.project.id);
  replacement.project.name = "replacement";
  harness.model.details[project.project.id] = replacement;
  response.resolve({ data: readyCalculation("stale-completion") });
  await completing;
  assert.equal(replacement.project.status, "scoring");
  assert.equal(project.project.status, "scoring", "stale completion changed the detached project");
  assert.equal(harness.model.toastTone, "error");
}

{
  const harness = maturityHarness();
  const project = editableAssessment("project-score-api-failure");
  project.localSaveState = "saved";
  harness.model.details = { [project.project.id]: project };
  harness.window.sapdDataClient = { calculateMaturityAssessment: async () => { throw new Error("评分服务不可用"); } };
  await harness.calculateDetail(project);
  assert.equal(project.localSaveState, "saved", "score API failure was mislabeled as local persistence failure");
  assert.equal(harness.model.toastTone, "error");
  assert.match(harness.model.toast, /评分服务不可用/);
}

{
  const harness = maturityHarness();
  const project = assessmentDetail("project-unlock-save");
  harness.model.details = { [project.project.id]: project };
  harness.failNextWrites(2);
  harness.unlockAssessmentForEditing(project);
  assert.equal(project.project.status, "completed", "unsaved unlock remained active in memory");
  assert.equal(project.project.readOnly, true);
  assert.equal(harness.model.toastTone, "error");

  harness.unlockAssessmentForEditing(project);
  assert.equal(project.project.status, "score_review");
  assert.equal(project.project.readOnly, false);
  assert.equal(harness.model.toastTone, "success");
}

{
  const harness = maturityHarness();
  const project = assessmentDetail("project-report-no-write-amplification");
  project.report = fullReport("complete-report", project);
  harness.model.details = { [project.project.id]: project };
  const writesBefore = harness.storageWriteCount();
  await harness.restorePersistedReports();
  await harness.restorePersistedReports();
  assert.equal(harness.storageWriteCount(), writesBefore, "unchanged completed report restore rewrote the full local workspace");
}

{
  const harness = maturityHarness();
  let dragCancelled = 0;
  harness.model.templateMouseDrag = { cancel() { dragCancelled += 1; } };
  const project = editableAssessment("project-active-resize");
  harness.model.details = { [project.project.id]: project };
  harness.model.route = `/workbench/maturity/${project.project.id}`;
  harness.document.documentElement = { dataset: {} };
  harness.document.body = { classList: { add() {}, remove() {} } };
  const shell = {
    classList: { contains() { return false; } },
    getBoundingClientRect() { return { width: 1200 }; },
    querySelector() { return null; },
    style: { setProperty() {} },
  };
  const handle = { closest(selector) { return selector === ".maturity-v4-scoring-shell" ? shell : null; } };
  harness.beginScoreDirectoryResize({
    button: 0,
    clientX: 300,
    preventDefault() {},
    target: { closest(selector) { return selector === "[data-maturity-score-directory-resizer]" ? handle : null; } },
  });
  assert.equal(harness.documentListeners.has("pointermove:false"), true, "directory resize did not register its active document listener");
  // This harness omits AppShell. Its fallback must use the same bounds as the shared directory.
  const directory = harness.model.scoreDirectoryUiByProject[project.project.id];
  const move = harness.documentListeners.get("pointermove:false");
  assert.equal(directory.width, 276);
  move({ clientX: 100 });
  assert.equal(directory.width, 260);
  move({ clientX: 600 });
  assert.equal(directory.width, 520);
  move({ clientX: 360 });
  assert.equal(directory.width, 336);
  harness.unmount();
  harness.unmount();
  assert.equal(dragCancelled, 1, "active template drag was not cancelled exactly once on unmount");
  assert.equal(harness.documentListeners.has("pointermove:false"), false, "active directory resize listener survived unmount");
  assert.equal(harness.documentListeners.has("pointerup:false"), false, "active directory resize completion listener survived unmount");
  assert.equal(harness.documentListeners.has("pointercancel:false"), false, "active directory resize cancellation listener survived unmount");
}

for (const invalidStore of ["[]", "1", '{"version":"2.1","projects":[]}']) {
  const harness = maturityHarness();
  const key = "sapd-wiki-maturity-controlled-demo-v2.1";
  harness.storage.set(key, invalidStore);
  const incoming = detail("project-invalid-store");
  assert.equal(harness.persistDetail(incoming), false, `invalid store structure was accepted: ${invalidStore}`);
  assert.equal(incoming.localSaveState, "error");
  assert.equal(harness.storage.get(key), invalidStore, "invalid store structure was overwritten");
  assert.equal(
    harness.localStoreFailureSnapshot().kind,
    "read_invalid_structure",
    "invalid local-store structure did not retain a neutral failure classification",
  );
}

{
  const harness = maturityHarness();
  harness.window.innerWidth = 3008;
  harness.window.innerHeight = 1092;
  harness.document.documentElement.dataset.sapdUiScale = "1.56";
  assert.equal(harness.maturityAdaptiveScale(), 1.56);
  const logicalPoint = harness.maturityLogicalPoint(312, 468, { left: 156, top: 156 });
  assert.equal(logicalPoint.x, 100, "viewport X was not converted only when entering maturity logical space");
  assert.equal(logicalPoint.y, 200, "viewport Y was not converted only when entering maturity logical space");
  const logicalRect = harness.maturityLogicalRectSize({ width: 1560, height: 780 });
  assert.equal(logicalRect.width, 1000, "scaled DOM rect width was not converted to maturity logical size");
  assert.equal(logicalRect.height, 500, "scaled DOM rect height was not converted to maturity logical size");
  const underestimatedMenu = harness.maturityContextMenuPosition(3000, 1080, { widthInset: 238, heightInset: 264 });
  assert(
    underestimatedMenu.y * 1.56 + 498.91 > 1092,
    "the former 264 logical-pixel estimate no longer reproduces the real node-menu overflow",
  );
  const menu = harness.maturityContextMenuPosition(3000, 1080, { widthInset: 238, heightInset: 332 });
  assert(menu.x >= 12 && menu.y >= 12, "scaled context menu escaped the logical viewport start boundary");
  assert((menu.x + 238) * 1.56 <= 3008, "scaled context menu escaped the physical viewport width");
  const nodeMenu = {
    style: { top: `${menu.y}px` },
    getBoundingClientRect() {
      const top = Number.parseFloat(this.style.top) * 1.56;
      return { top, bottom: top + 498.91, height: 498.91 };
    },
  };
  harness.fitMaturityContextMenuToViewport(nodeMenu);
  const nodeMenuRect = nodeMenu.getBoundingClientRect();
  assert(nodeMenuRect.bottom <= 1092 && 1092 - nodeMenuRect.bottom >= 0, "3008x1092 node menu escaped the physical viewport height");
  assert(1092 - nodeMenuRect.bottom >= 11, "node menu did not retain the physical viewport margin");

  const canvasPosition = harness.maturityContextMenuPosition(3000, 1080, { widthInset: 238, heightInset: 160 });
  const canvasMenu = {
    style: { top: `${canvasPosition.y}px` },
    getBoundingClientRect() {
      const top = Number.parseFloat(this.style.top) * 1.56;
      return { top, bottom: top + 180, height: 180 };
    },
  };
  harness.fitMaturityContextMenuToViewport(canvasMenu);
  assert(canvasMenu.getBoundingClientRect().bottom <= 1092, "3008x1092 canvas menu escaped the physical viewport height");
  assert.equal(harness.maturityLogicalWheelDelta(156, 0, { getBoundingClientRect: () => ({ height: 780 }) }), 100);

  const node = { closest(selector) { return selector === "[data-template-node-type][data-template-node-id]" ? this : null; } };
  let point = null;
  harness.setElementFromPoint((clientX, clientY) => { point = [clientX, clientY]; return node; });
  const matched = harness.closestTemplateContextTarget({
    clientX: 211,
    clientY: 377,
    target: { closest() { return null; } },
    composedPath() { return []; },
  }, "[data-template-node-type][data-template-node-id]");
  assert.equal(matched, node, "node context fallback did not recover the visible node");
  assert.equal(point[0], 211, "elementFromPoint changed the raw viewport X coordinate");
  assert.equal(point[1], 377, "elementFromPoint changed the raw viewport Y coordinate");

  harness.document.documentElement.dataset.sapdUiScale = "1";
  const baselinePoint = harness.maturityLogicalPoint(312, 468, { left: 156, top: 156 });
  assert.equal(baselinePoint.x, 156);
  assert.equal(baselinePoint.y, 312);
  harness.window.innerWidth = 1920;
  harness.window.innerHeight = 1080;
  const baselineMenuPosition = harness.maturityContextMenuPosition(1910, 1070, { widthInset: 238, heightInset: 332 });
  const baselineMenu = {
    style: { top: `${baselineMenuPosition.y}px` },
    getBoundingClientRect() {
      const top = Number.parseFloat(this.style.top);
      return { top, bottom: top + 319.5, height: 319.5 };
    },
  };
  harness.fitMaturityContextMenuToViewport(baselineMenu);
  assert(baselineMenu.getBoundingClientRect().bottom <= 1080, "1920x1080 node menu escaped the physical viewport height");
}

{
  const harness = maturityHarness();
  const key = "sapd-wiki-maturity-controlled-demo-v2.1";
  const original = JSON.stringify({ version: "2.1", projects: { kept: detail("kept") } });
  harness.storage.set(key, original);

  harness.failNextWrites(1, new DOMException("full", "QuotaExceededError"));
  assert.equal(harness.writeStore({ version: "2.1", projects: { quota: detail("quota") } }), false);
  assert.equal(harness.storage.get(key), original, "quota failure overwrote existing local maturity data");
  assert.equal(harness.localStoreFailureSnapshot().stage, "write");
  assert.equal(harness.localStoreFailureSnapshot().kind, "quota_exceeded");
  assert(harness.localStoreFailureSnapshot().byteSize > 0, "quota diagnostic omitted serialized byte size");
  assert.deepEqual(
    Object.keys(harness.localStoreFailureSnapshot()).sort(),
    ["byteSize", "errorName", "kind", "stage"],
    "storage diagnostics retained more than neutral metadata",
  );
  assert.match(harness.localStoreFailureMessage("模板草稿"), /容量不足/);
  assert.match(harness.persistenceFailureFeedback(), /容量不足/);

  assert.equal(harness.writeStore({ version: "2.1", projects: {} }), true);
  assert.equal(harness.localStoreFailureSnapshot(), null, "successful write did not clear stale storage failure state");
}

{
  const harness = maturityHarness();
  harness.failNextWrites(1, new DOMException("denied", "SecurityError"));
  assert.equal(harness.writeStore({ version: "2.1", projects: {} }), false);
  assert.equal(harness.localStoreFailureSnapshot().kind, "write_dom_exception");
  assert.match(harness.localStoreFailureMessage(), /拒绝了本地写入/);
}

{
  const harness = maturityHarness();
  const key = "sapd-wiki-maturity-controlled-demo-v2.1";
  const original = JSON.stringify({ version: "2.1", projects: { kept: detail("kept") } });
  harness.storage.set(key, original);
  harness.failNextReads(1, new DOMException("denied", "SecurityError"));
  assert.equal(Object.keys(harness.safeStore()).length, 0);
  assert.equal(harness.localStoreFailureSnapshot().kind, "read_unavailable");
  assert.match(harness.localStoreFailureMessage(), /为保护现有数据，本次未写入/);
  assert.equal(harness.writeStore({ version: "2.1", projects: {} }), false, "read denial did not fail closed");
  assert.equal(harness.storage.get(key), original, "read denial changed existing local maturity data");
}

{
  const harness = maturityHarness();
  harness.window.localStorage = null;
  assert.equal(Object.keys(harness.safeStore()).length, 0);
  assert.equal(harness.localStoreFailureSnapshot().kind, "read_unavailable");
  assert.match(harness.localStoreFailureMessage(), /当前无法读取/);
}

{
  const harness = maturityHarness();
  const key = "sapd-wiki-maturity-controlled-demo-v2.1";
  harness.storage.set(key, "{broken");
  assert.equal(Object.keys(harness.safeStore()).length, 0);
  assert.equal(harness.localStoreFailureSnapshot().kind, "read_invalid_json");
  assert.match(harness.localStoreFailureMessage(), /无法解析/);
  assert.equal(harness.storage.get(key), "{broken", "damaged JSON was overwritten");
}

{
  const harness = maturityHarness();
  const cyclic = {};
  cyclic.self = cyclic;
  assert.equal(harness.writeStore(cyclic), false);
  assert.equal(harness.localStoreFailureSnapshot().kind, "serialize_failed");
  assert.equal(harness.localStoreFailureSnapshot().byteSize, 0);

  harness.failNextWrites(1, new Error("unknown write failure"));
  assert.equal(harness.writeStore({ version: "2.1", projects: {} }), false);
  assert.equal(harness.localStoreFailureSnapshot().kind, "write_unknown");
  assert.doesNotMatch(harness.localStoreFailureMessage(), /清空|删除全部/);
}

{
  const harness = maturityHarness();
  const detail = {
    project: { id: "project-template-copy", name: "模板复制项目" },
    template: {
      id: "template-source",
      snapshotId: "snapshot-source",
      name: "待复制模板",
      type: "custom",
      categories: [],
      capabilities: [],
      focuses: [],
      services: [],
      scoreItems: [],
    },
  };
  harness.failNextWrites(1);
  harness.copyTemplateSubtree(detail, { type: "TEMPLATE" });
  assert.equal(harness.model.toastTone, "error", "failed template copy reported success");
  assert.equal(harness.storage.has("sapd-wiki-maturity-controlled-demo-v2.1"), false);

  harness.copyTemplateSubtree(detail, { type: "TEMPLATE" });
  const stored = JSON.parse(harness.storage.get("sapd-wiki-maturity-controlled-demo-v2.1"));
  assert.equal(harness.model.toastTone, "success", "template copy did not recover after storage became writable");
  assert.equal(stored.templateLibrary.length, 1);
}

{
  const harness = maturityHarness();
  harness.model.workspace = { template: assessmentDetail().template, dictionarySnapshot: { id: "dictionary" } };
  harness.model.navigate = () => assert.fail("failed template draft must not navigate");
  harness.failNextWrites(2, new DOMException("full", "QuotaExceededError"));
  const created = harness.createStandaloneTemplateWorkspace();
  assert.equal(created, false);
  assert.deepEqual(Object.keys(harness.model.details), [], "failed template draft remained in memory");
  assert.equal(harness.model.toastTone, "error", "failed template draft reported success");
  assert.match(harness.model.toast, /容量不足/, "failed template draft did not surface the classified storage reason");
}

{
  const harness = maturityHarness();
  const project = assessmentDetail("project-background-calc");
  project.project.status = "scoring";
  project.resultStale = true;
  project.dirty = true;
  const response = deferred();
  harness.window.sapdDataClient = { calculateMaturityAssessment: () => response.promise };
  harness.model.details = { [project.project.id]: project };
  const refresh = harness.refreshHydratedAssessments();
  project.calculationRevision += 1;
  project.result = { ...project.result, marker: "newer-local-result" };
  response.resolve({ data: { ...project.result, marker: "old-background-result", ok: true } });
  await refresh;
  assert.equal(project.result.marker, "newer-local-result", "stale background calculation replaced a newer edit");
  assert.equal(project.resultStale, true);
  assert.equal(project.dirty, true);
}

{
  const harness = maturityHarness();
  const project = assessmentDetail("project-background-completion-race");
  project.project.status = "scoring";
  project.project.readOnly = false;
  project.resultStale = true;
  project.dirty = true;
  const requests = [];
  harness.window.sapdDataClient = {
    calculateMaturityAssessment() {
      const request = deferred();
      requests.push(request);
      return request.promise;
    },
  };
  harness.model.details = { [project.project.id]: project };
  const refresh = harness.refreshHydratedAssessments();
  assert.equal(requests.length, 1, "background hydration calculation did not start");
  const completing = harness.completeAssessment(project);
  assert.equal(requests.length, 2, "completion validation calculation did not start");
  const readyResult = (marker) => ({
    ok: true,
    marker,
    summary: { statisticsReady: true, completionRate: 100, notScoredCount: 0, targetBelowCurrentCount: 0 },
    calculationRun: { inputHash: `${marker}-input`, resultHash: `${marker}-result` },
  });
  requests[1].resolve({ data: readyResult("completion-validation") });
  while (requests.length < 3) await Promise.resolve();
  requests[2].resolve({ data: readyResult("completion-final") });
  await completing;
  assert.equal(project.result.marker, "completion-final");
  assert.equal(project.project.status, "completed");
  requests[0].resolve({ data: readyResult("old-background") });
  await refresh;
  assert.equal(project.result.marker, "completion-final", "old hydration result replaced the completed assessment result");
  assert.equal(project.project.status, "completed");
  assert.equal(project.project.readOnly, true);
}

{
  const harness = maturityHarness();
  const project = assessmentDetail("project-background-error-race");
  project.project.status = "scoring";
  project.project.readOnly = false;
  project.resultStale = true;
  project.dirty = true;
  const response = deferred();
  harness.window.sapdDataClient = { calculateMaturityAssessment: () => response.promise };
  harness.model.details = { [project.project.id]: project };
  const refresh = harness.refreshHydratedAssessments();
  project.calculationRevision += 1;
  project.result = { ...project.result, marker: "newer-success" };
  project.resultStale = false;
  project.dirty = false;
  delete project.calculationRefreshError;
  response.reject(new Error("old background failure"));
  await refresh;
  assert.equal(project.result.marker, "newer-success");
  assert.equal(project.resultStale, false, "old hydration failure marked a newer result stale");
  assert.equal(project.calculationRefreshError, undefined, "old hydration failure overwrote the current refresh state");
}

{
  const harness = maturityHarness();
  const project = assessmentDetail("project-report-restore");
  const response = deferred();
  let restoreRequest = null;
  harness.window.sapdDataClient = { getMaturityReportArtifact: (request) => { restoreRequest = request; return response.promise; } };
  harness.model.details = { [project.project.id]: project };
  const restore = harness.restorePersistedReports();
  assert.equal(restoreRequest.artifactId, "", "receipt-only restore pinned the stale artifact instead of reconciling the latest matching artifact");
  assert.equal(restoreRequest.reportId, "", "receipt-only restore pinned the stale report id instead of reconciling the latest matching artifact");
  assert.equal(restoreRequest.inputHash, "input-hash");
  assert.equal(restoreRequest.resultHash, "result-hash");
  const newerReport = fullReport("newly-generated", project);
  project.report = newerReport;
  response.resolve({ data: fullReport("old-restored", project) });
  await restore;
  assert.equal(project.report.id, "newly-generated", "old artifact restore replaced a newly generated report");
}

{
  const harness = maturityHarness();
  const project = assessmentDetail("project-template-import-save");
  project.project.status = "template_configuring";
  project.project.readOnly = false;
  project.result = null;
  harness.window.confirm = () => true;
  harness.model.route = "/workbench/maturity/" + project.project.id;
  const originalSnapshot = project.template.snapshotId;
  harness.model.details = { [project.project.id]: project };
  harness.model.workspace = { template: project.template };
  harness.window.sapdDataClient = {
    importMaturityTemplateExchange: async () => ({ data: { ok: true, template: { ...project.template, id: "imported", snapshotId: "imported-snapshot", type: "custom", stats: { scoreItems: 2 }, scopes: [] }, validation: {}, batch: {}, rowErrors: [] } }),
  };
  harness.failNextWrites(2);
  await harness.importTemplate(project, { name: "template.xlsx", type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  assert.equal(project.template.snapshotId, originalSnapshot, "failed project template import remained applied in memory");
  assert.equal(project.localSaveState, "error");
  assert.equal(harness.model.toastTone, "error");
}

{
  const harness = maturityHarness();
  const project = assessmentDetail("project-template-import-race");
  project.project.status = "template_configuring";
  project.project.readOnly = false;
  project.result = null;
  harness.model.route = "/workbench/maturity/" + project.project.id;
  const response = deferred();
  let requested = false;
  harness.model.details = { [project.project.id]: project };
  harness.model.workspace = { template: project.template };
  harness.window.sapdDataClient = { importMaturityTemplateExchange: () => { requested = true; return response.promise; } };
  const importing = harness.importTemplate(project, { name: "template.xlsx" });
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(requested, true);
  project.calculationRevision += 1;
  project.template.snapshotId = "newer-template-snapshot";
  response.resolve({ data: { ok: true, template: { ...project.template, snapshotId: "old-imported-snapshot" }, validation: {}, batch: {}, rowErrors: [] } });
  await importing;
  assert.equal(project.template.snapshotId, "newer-template-snapshot", "stale template import replaced a newer edit");
  assert.equal(harness.model.toastTone, "error");
}

{
  const harness = maturityHarness();
  const project = assessmentDetail("protected-project-import");
  const initial = structuredClone(project);
  harness.model.details = { [project.project.id]: project };
  harness.window.sapdDataClient = { importMaturityTemplateExchange() { assert.fail("locked upload must be stopped locally"); } };
  await harness.importTemplate(project, { name: "structure.xlsx" });
  assert.deepEqual(project, initial);
  assert.equal(harness.storageWriteCount(), 0);
}

function attachImportDialog(harness, project) {
  project.project.status = "scoring";
  project.project.readOnly = false;
  harness.model.route = "/workbench/maturity/" + project.project.id;
  const controls = new Map();
  const dialog = {
    isConnected: true,
    querySelector(selector) {
      if (!controls.has(selector)) controls.set(selector, { value: "keep", checked: false, parentElement: {} });
      return controls.get(selector);
    },
    querySelectorAll: () => [...controls.values()],
    setAttribute() {}, addEventListener() {}, showModal() {}, close() { this.isConnected = false; },
  };
  harness.document.createElement = () => dialog;
  harness.model.root = { querySelector() { return null; }, append() {} };
  return dialog;
}

{
  const harness = maturityHarness();
  const project = assessmentDetail("project-score-import-race");
  const dialog = attachImportDialog(harness, project);
  const response = deferred();
  let requested = false;
  harness.model.details = { [project.project.id]: project };
  harness.window.sapdDataClient = { importMaturityScoreExchange: () => { requested = true; return response.promise; } };
  const importing = harness.importScoreExchange(project, { name: "scores.xlsx" });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(requested, true);
  project.calculationRevision += 1;
  project.scoreEntries = [{ scoreItemId: "newer-score" }];
  response.resolve({ data: { ok: true, scoreEntries: [{ scoreItemId: "old-imported-score" }], batch: { successCount: 1, failureCount: 0 }, rowErrors: [] } });
  await importing;
  assert.equal(project.scoreEntries[0].scoreItemId, "newer-score", "stale score import replaced a newer edit");
  assert.match(dialog.querySelector('[role="status"]').textContent, /重新预览/);
  assert.equal(dialog.querySelector("[data-commit]").disabled, true);
}

{
  const harness = maturityHarness();
  const project = assessmentDetail("project-score-import-save");
  const dialog = attachImportDialog(harness, project);
  project.scoreEntries = [{ scoreItemId: "original-score" }];
  harness.model.details = { [project.project.id]: project };
  harness.window.sapdDataClient = {
    importMaturityScoreExchange: async () => ({ data: { ok: true, scoreEntries: [{ scoreItemId: "imported-score" }], batch: { successCount: 1, changedCount: 1, failureCount: 0 }, rowErrors: [] } }),
  };
  harness.failNextWrites(2);
  await harness.importScoreExchange(project, { name: "scores.xlsx" });
  assert.equal(harness.storageWriteCount(), 0, "preview must be read-only");
  assert.equal(dialog.querySelector("[data-commit]").disabled, true, "an unverified source needs separate confirmation");
  dialog.querySelector("[data-verify]").checked = true;
  dialog.querySelector("[data-verify]").onchange();
  await dialog.querySelector("[data-commit]").onclick();
  assert.equal(project.scoreEntries[0].scoreItemId, "original-score", "failed score import remained applied in memory");
  assert.equal(project.localSaveState, "error");
  assert.match(dialog.querySelector('[role="status"]').textContent, /未保存/, "failed score import reported success");
}

{
  const harness = maturityHarness();
  const project = assessmentDetail("project-report-generation-race");
  const response = deferred();
  harness.model.details = { [project.project.id]: project };
  harness.window.sapdDataClient = {
    calculateMaturityAssessment: async ({ project: requestProject }) => ({ data: readyCalculation(requestProject.status === "completed" ? "final" : "validation") }),
    createMaturityReport: () => response.promise,
  };
  const generating = harness.generateReport(project);
  project.reportNarrative.executiveSummary = "newer narrative";
  project.reportNarrativeDirty = true;
  response.resolve({ data: fullReport("old-generated", project) });
  await generating;
  assert.notEqual(project.report.id, "old-generated", "report generated from stale narrative replaced the current receipt");
  assert.equal(project.reportNarrativeDirty, true);
  assert.equal(harness.model.toastTone, "error");
}

{
  const harness = maturityHarness();
  const project = assessmentDetail("project-report-unlock-race");
  const response = deferred();
  harness.model.details = { [project.project.id]: project };
  harness.window.sapdDataClient = {
    calculateMaturityAssessment: async ({ project: requestProject }) => ({ data: readyCalculation(requestProject.status === "completed" ? "final" : "validation") }),
    createMaturityReport: () => response.promise,
  };
  const generating = harness.generateReport(project);
  harness.unlockAssessmentForEditing(project);
  response.resolve({ data: fullReport("stale-after-unlock", project) });
  await generating;
  assert.equal(project.project.status, "score_review", "stale report response relocked an unlocked assessment");
  assert.equal(project.project.readOnly, false, "stale report response restored read-only state");
  assert.equal(project.report, null, "stale report response restored an invalidated report");
  assert.equal(harness.model.toastTone, "error");
}

{
  const harness = maturityHarness();
  const project = assessmentDetail("project-report-save");
  harness.model.details = { [project.project.id]: project };
  let createCalls = 0;
  harness.window.sapdDataClient = {
    calculateMaturityAssessment: async ({ project: requestProject }) => ({ data: readyCalculation(requestProject.status === "completed" ? "final" : "validation") }),
    createMaturityReport: async () => {
      createCalls += 1;
      return { data: fullReport("unsaved-generated", project) };
    },
  };
  harness.failNextWrites(2);
  await harness.generateReport(project);
  assert.equal(createCalls, 1);
  assert.equal(project.project.status, "reported", "backend-persisted report was not retained in the live lifecycle");
  assert.equal(project.project.readOnly, true);
  assert.equal(project.report.id, "unsaved-generated", "backend-persisted report receipt was discarded after local storage failure");
  assert.equal(project.localSaveState, "error");
  assert.equal(harness.model.toastTone, "error", "local persistence failure was not surfaced");
  assert.match(harness.model.toast, /评估报告已生成.*本地工作区保存失败/);
  assert.match(harness.model.toast, /本地工作区保存失败/);
  assert.doesNotMatch(harness.model.toast, /报告生成失败/);
  assert.equal(project.reportLocalPersistencePending, true);

  harness.failNextWrites(2);
  await harness.generateReport(project);
  assert.equal(createCalls, 1, "local report persistence retry created a duplicate backend artifact");
  assert.equal(project.localSaveState, "error");
  assert.match(harness.model.toast, /仍保存失败/);
  assert.equal(project.reportLocalPersistencePending, true);

  await harness.generateReport(project);
  assert.equal(createCalls, 1, "successful local report persistence retry called the backend again");
  const stored = JSON.parse(harness.storage.get("sapd-wiki-maturity-controlled-demo-v2.1"));
  assert.equal(stored.projects[project.project.id].report.id, "unsaved-generated", "in-memory report receipt could not be persisted after storage recovered");
  assert.equal(project.localSaveState, "saved");
  assert.equal(project.reportLocalPersistencePending, false);
  assert.equal(harness.model.toastTone, "success");
  assert.match(harness.model.toast, /本地工作区已恢复保存/);
}

const importTemplateSource = component.slice(
  component.indexOf("async function importTemplateToLibrary("),
  component.indexOf("async function importTemplate(detail"),
);
assert(
  importTemplateSource.includes('if (!writeStore(store)) throw new Error("模板导入结果未保存，请检查本地存储空间后重试")'),
  "template-library import still ignores local persistence failure",
);

{
  const harness = maturityHarness();
  const existing = detail("project-kept");
  harness.persistDetail(existing);
  const original = harness.storage.get("sapd-wiki-maturity-controlled-demo-v2.1");
  const incoming = detail("project-new");
  harness.failNextReads(1);
  assert.equal(harness.persistDetail(incoming), false, "read failure must fail closed instead of replacing the local store");
  assert.equal(incoming.localSaveState, "error");
  assert.equal(harness.storage.get("sapd-wiki-maturity-controlled-demo-v2.1"), original, "read failure changed the existing local store");
  assert.deepEqual(Object.keys(JSON.parse(original).projects), ["project-kept"]);
}

function detail(id, updatedAt = "2026-08-04 12:00") {
  return {
    project: { id, name: id, updatedAt },
    scoreEntries: [],
    reportNarrative: {},
    reportV2Conclusions: {},
    improvementRoadmap: [],
  };
}

{
  const harness = maturityHarness();
  const first = detail("project-a");
  const second = detail("project-b");
  harness.scheduleDetailPersistence(first);
  harness.scheduleDetailPersistence(second);
  harness.runTimers();
  const persisted = JSON.parse(harness.storage.get("sapd-wiki-maturity-controlled-demo-v2.1"));
  assert.deepEqual(Object.keys(persisted.projects).sort(), ["project-a", "project-b"], "cross-project debounce lost a pending project");

  harness.failNextWrites(2);
  harness.scheduleDetailPersistence(first);
  harness.runTimers();
  assert.equal(first.localSaveState, "error", "failed local persistence was not surfaced");
  harness.scheduleDetailPersistence(first);
  harness.runTimers();
  assert.equal(first.localSaveState, "saved", "successful retry did not clear stale save failure");
  assert.equal(JSON.parse(harness.storage.get("sapd-wiki-maturity-controlled-demo-v2.1")).projects["project-a"].localSaveState, "saved");
}

{
  const harness = maturityHarness();
  const project = detail("project-derived-result-compact");
  project.project.changeHistory = [{ action: "EDIT", label: "保留历史", description: "保留" }];
  project.scoreEntries = [{ scoreItemId: "item-1", elements: { organization: "L3" }, evidenceSummary: "保留证据" }];
  project.result = { ok: true, capabilityResults: [{ id: "cap-1", rubricEntries: Array.from({ length: 120 }, (_, index) => ({ criteria: `重复依据 ${index}` })) }] };
  project.report = { id: "historic-report", ok: true, html: "历史报告正文", markdown: "历史报告 Markdown", reportModel: { schemaVersion: "test" }, persistence: { projectId: project.project.id, artifactId: "historic-artifact" } };
  harness.failNextWrites(1, new DOMException("full", "QuotaExceededError"));
  assert.equal(harness.persistDetail(project), true, "quota retry did not recover after the derived result was compacted");
  assert.equal(project.localSaveState, "saved");
  assert.equal(harness.localStoreFailureSnapshot(), null, "successful quota retry left a stale global failure state");
  const stored = JSON.parse(harness.storage.get("sapd-wiki-maturity-controlled-demo-v2.1"));
  assert.equal(stored.projects[project.project.id].result, null, "rebuildable calculation result was retained in the durable payload");
  assert.equal(stored.projects[project.project.id].resultStale, true, "compacted result did not request a refresh");
  assert.deepEqual(stored.projects[project.project.id].scoreEntries, project.scoreEntries, "score entries were lost during compact persistence");
  assert.deepEqual(stored.projects[project.project.id].project.changeHistory, project.project.changeHistory, "project history was lost during compact persistence");
  assert.equal(stored.projects[project.project.id].report.html, project.report.html, "historical report body was lost when derived result was compacted");
  assert.equal(stored.projects[project.project.id].report.markdown, project.report.markdown, "historical report Markdown was lost when derived result was compacted");

  harness.hydrateWorkspace({ template: {}, projectDetails: {} });
  const restored = harness.model.details[project.project.id];
  assert(restored, "compacted project was not restored after refresh");
  assert.equal(restored.scoreEntries[0].scoreItemId, project.scoreEntries[0].scoreItemId, "score entry identity did not survive hydration");
  assert.deepEqual(restored.scoreEntries[0].elements, project.scoreEntries[0].elements, "score entry values did not survive hydration");
  assert.equal(restored.scoreEntries[0].evidenceSummary, project.scoreEntries[0].evidenceSummary, "score entry evidence did not survive hydration");
  assert.deepEqual(restored.project.changeHistory, project.project.changeHistory, "project history did not survive hydration");
  assert.equal(restored.resultStale, true, "hydration did not schedule the rebuildable result refresh");
  harness.window.sapdDataClient = { calculateMaturityAssessment: async () => ({ data: readyCalculation("rehydrated") }) };
  await harness.refreshHydratedAssessments();
  assert.equal(restored.resultStale, false, "hydrated project remained stale after the background calculation");
  assert.equal(restored.result.marker, "rehydrated", "background calculation did not restore the in-memory result");
  const refreshedStore = JSON.parse(harness.storage.get("sapd-wiki-maturity-controlled-demo-v2.1"));
  assert.equal(refreshedStore.projects[project.project.id].report.html, project.report.html, "background result refresh replaced the historical report body");
}

{
  const harness = maturityHarness();
  harness.model.loaded = true;
  harness.model.details = {
    "demo-project-001": detail("demo-project-001", "2026-08-04 13:00"),
    "demo-project:local": detail("demo-project:local", "2026-08-04 12:30"),
    "project-real": detail("project-real", "2026-08-04 12:00"),
  };
  const snapshot = harness.dashboardSnapshot(3);
  assert.equal(JSON.stringify(snapshot.projects.map((item) => item.id)), JSON.stringify(["demo-project:local", "project-real"]), "controlled demo leaked into the homepage snapshot");
}

{
  const harness = maturityHarness();
  const project = detail("project-summary-only");
  harness.persistDetail(project);
  harness.model.loaded = false;
  harness.storageReadKeys.length = 0;
  const snapshot = harness.dashboardSnapshot(3);
  assert.equal(JSON.stringify(snapshot.projects.map((item) => item.id)), JSON.stringify(["project-summary-only"]));
  assert.deepEqual(
    harness.storageReadKeys,
    ["sapd-wiki-maturity-dashboard-summary-v1"],
    "unloaded homepage parsed the full maturity workspace instead of the compact summary",
  );
}

for (const summaryValue of [null, "{broken"]) {
  const harness = maturityHarness();
  harness.storage.set(
    "sapd-wiki-maturity-controlled-demo-v2.1",
    JSON.stringify({ version: "2.1", projects: { "project-existing": detail("project-existing") } }),
  );
  if (summaryValue != null) harness.storage.set("sapd-wiki-maturity-dashboard-summary-v1", summaryValue);
  harness.storageReadKeys.length = 0;
  const snapshot = harness.dashboardSnapshot(3);
  assert.equal(snapshot.dataState, "summary_unavailable");
  assert.equal(snapshot.total, null);
  assert.equal(snapshot.projects.length, 0);
  assert.deepEqual(
    harness.storageReadKeys,
    ["sapd-wiki-maturity-dashboard-summary-v1"],
    "missing or invalid summary caused the homepage to parse the full maturity store",
  );
}

{
  const harness = maturityHarness();
  const storeKey = "sapd-wiki-maturity-controlled-demo-v2.1";
  const summaryKey = "sapd-wiki-maturity-dashboard-summary-v1";
  const originalStore = JSON.stringify({ version: "2.1", projects: { "project-local": detail("project-local") } });
  const originalSummary = JSON.stringify([{ id: "project-local", name: "project-local", resultReady: false }]);
  harness.storage.set(storeKey, originalStore);
  harness.storage.set(summaryKey, originalSummary);
  harness.model.details = { "project-visible": detail("project-visible") };
  harness.failNextReads(1);
  assert.throws(
    () => harness.hydrateWorkspace({ projectDetails: {}, template: null }),
    /本地成熟度工作区读取失败/,
    "hydrate treated a local-store read failure as an empty workspace",
  );
  assert.deepEqual(Object.keys(harness.model.details), ["project-visible"], "failed hydration replaced the current in-memory workspace");
  assert.equal(harness.storage.get(storeKey), originalStore, "failed hydration changed the full local maturity store");
  assert.equal(harness.storage.get(summaryKey), originalSummary, "failed hydration rewrote the dashboard summary as an empty workspace");
}

{
  const harness = maturityHarness();
  let focused = "";
  const first = { hidden: false, offsetParent: {}, focus() { focused = "first"; } };
  const last = { hidden: false, offsetParent: {}, focus() { focused = "last"; } };
  const modal = {
    querySelectorAll() { return [first, last]; },
    contains(active) { return active === first || active === last; },
  };
  harness.model.root = {
    querySelector() { return modal; },
    addEventListener() {},
  };
  harness.bindRoot(harness.model.root);
  const globalKeydown = harness.documentListeners.get("keydown:true");
  assert.equal(typeof globalKeydown, "function", "delete dialog key handler was not bound at document capture boundary");
  harness.document.activeElement = { outside: true };
  let prevented = false;
  let stopped = false;
  globalKeydown({ key: "Tab", shiftKey: false, preventDefault() { prevented = true; }, stopPropagation() { stopped = true; } });
  assert.equal(prevented, true);
  assert.equal(stopped, true);
  assert.equal(focused, "first", "focus outside the delete dialog was not recovered");

  harness.document.activeElement = { outside: true };
  focused = "";
  globalKeydown({ key: "Tab", shiftKey: true, preventDefault() {}, stopPropagation() {} });
  assert.equal(focused, "last", "Shift+Tab outside the dialog did not recover to the last control");
  harness.document.activeElement = first;
  focused = "";
  globalKeydown({ key: "Tab", shiftKey: true, preventDefault() {}, stopPropagation() {} });
  assert.equal(focused, "last", "Shift+Tab did not wrap from first to last");
  harness.document.activeElement = last;
  focused = "";
  globalKeydown({ key: "Tab", shiftKey: false, preventDefault() {}, stopPropagation() {} });
  assert.equal(focused, "first", "Tab did not wrap from last to first");

  const secondRoot = { querySelector() { return modal; }, addEventListener() {} };
  harness.bindRoot(secondRoot);
  assert.equal(harness.documentListenerCounts.get("keydown:true"), 1, "root replacement rebound the global delete-dialog listener");
  harness.model.root = secondRoot;
  harness.model.projectDeleteCandidateId = "project-delete";
  harness.model.projectDeleteStep = 2;
  harness.model.loading = true;
  harness.model.loaded = false;
  prevented = false;
  stopped = false;
  globalKeydown({ key: "Escape", preventDefault() { prevented = true; }, stopPropagation() { stopped = true; } });
  assert.equal(prevented, true);
  assert.equal(stopped, true);
  assert.equal(harness.model.projectDeleteCandidateId, "");
  assert.equal(harness.model.projectDeleteStep, 0);
}

{
  const harness = maturityHarness();
  const body = { inert: false, parentElement: null, children: [] };
  const shell = { inert: false, parentElement: body, children: [] };
  const preInert = { inert: true, parentElement: body, children: [] };
  const branch = { inert: false, parentElement: shell, children: [] };
  const sibling = { inert: false, parentElement: shell, children: [] };
  const layer = { inert: false, parentElement: branch, children: [] };
  branch.children = [layer];
  shell.children = [branch, sibling];
  body.children = [shell, preInert];
  harness.document.body = body;
  harness.applyDeleteModalInertBoundary(layer);
  assert.equal(sibling.inert, true);
  assert.equal(preInert.inert, true);
  harness.clearDeleteModalInertBoundary();
  assert.equal(sibling.inert, false, "dialog cleanup did not restore a sibling changed by this dialog");
  assert.equal(preInert.inert, true, "dialog cleanup cleared an element that was already inert");

  const stale = { inert: true };
  harness.model.deleteModalInertElements = [stale];
  harness.model.root = { scrollTop: 0, innerHTML: "", querySelector() { return null; } };
  harness.model.loading = true;
  harness.render();
  assert.equal(stale.inert, false, "loading render left the previous dialog boundary inert");
  assert.equal(harness.model.deleteModalInertElements.length, 0);
}

{
  const harness = maturityHarness();
  const body = { inert: false, parentElement: null, children: [] };
  const shell = { inert: false, parentElement: body, children: [] };
  const branch = { inert: false, parentElement: shell, children: [] };
  const sibling = { inert: false, parentElement: shell, children: [] };
  const layer = { inert: false, parentElement: branch, children: [] };
  branch.children = [layer];
  shell.children = [branch, sibling];
  body.children = [shell];
  harness.document.body = body;
  const rootListeners = new Set();
  const mountedRoot = {
    querySelector() { return null; },
    addEventListener(type, listener) { rootListeners.add(`${type}:${listener.name}`); },
    removeEventListener(type, listener) { rootListeners.delete(`${type}:${listener.name}`); },
  };
  harness.model.root = mountedRoot;
  harness.bindRoot(mountedRoot);
  assert(rootListeners.size > 0);
  harness.applyDeleteModalInertBoundary(layer);
  assert.equal(sibling.inert, true);
  assert.equal(typeof harness.unmount, "function", "maturity component does not expose lifecycle cleanup");
  harness.unmount();
  assert.equal(sibling.inert, false, "route unmount left a shell sibling inert");
  assert.equal(harness.model.root, null, "route unmount retained the detached root");
  assert.equal(rootListeners.size, 0, "route unmount retained root event handlers that would be rebound on remount");
  assert.equal(harness.documentListeners.has("keydown:true"), false, "route unmount retained the delete-dialog keyboard trap");
}

{
  const harness = maturityHarness();
  const owner = { scrollTop: 0, scrollLeft: 0 };
  const table = { scrollTop: 0, scrollLeft: 0 };
  const home = { scrollTop: 0, scrollLeft: 0 };
  const project = { scrollTop: 0, scrollLeft: 0 };
  const directory = { scrollTop: 0, scrollLeft: 0 };
  const panels = [{ scrollTop: 0, scrollLeft: 0 }];
  harness.model.root = {
    querySelector(selector) {
      return new Map([
        [".maturity-v1-score-table-scroll", table],
        [".maturity-v1-list-page", home],
        [".maturity-v1-project-page", project],
        [".maturity-v4-directory-tree", directory],
      ]).get(selector) || null;
    },
    querySelectorAll() { return panels; },
  };
  harness.restoreRenderPosition({
    owners: [{ node: owner, top: 11, left: 12 }],
    pageX: 13,
    pageY: 14,
    tableTop: 21,
    tableLeft: 22,
    homeTop: 31,
    homeLeft: 32,
    projectTop: 41,
    projectLeft: 42,
    directoryTop: 51,
    directoryLeft: 52,
    scorePanels: [{ index: 0, top: 61, left: 62 }],
    controlLocator: "",
  });
  harness.runTimers();
  assert.deepEqual([owner.scrollTop, owner.scrollLeft], [11, 12]);
  assert.deepEqual([table.scrollTop, table.scrollLeft], [21, 22]);
  assert.deepEqual([home.scrollTop, home.scrollLeft], [31, 32]);
  assert.deepEqual([project.scrollTop, project.scrollLeft], [41, 42]);
  assert.deepEqual([directory.scrollTop, directory.scrollLeft], [51, 52]);
  assert.deepEqual([panels[0].scrollTop, panels[0].scrollLeft], [61, 62]);
  assert.deepEqual([harness.window.scrollX, harness.window.scrollY], [13, 14]);
}

{
  const harness = maturityHarness();
  assert.equal(harness.displayTemplateName({ project: { templateType: "base" }, template: { type: "base" } }), "SAPD标准模板");
  assert.equal(harness.standardProjectTemplateName("甲方"), "甲方项目模板");
  assert.equal(harness.standardProjectTemplateName("甲方项目"), "甲方项目模板");
  assert.equal(harness.standardCustomTemplateName("专项模板 副本"), "专项副本模板");
  const title = { textContent: "" };
  const description = { textContent: "" };
  const slot = {
    hidden: false,
    dataset: {},
    innerHTML: "",
    replaceChildren() { this.innerHTML = ""; },
    querySelector() { return null; },
    addEventListener() {},
    append() {},
  };
  harness.document.getElementById = (id) => id === "maturityShellHeaderActions" ? slot : null;
  harness.document.querySelector = (selector) => selector === "#appPageTitle" ? title : selector === "#appPageHeader .page-header-copy > p" ? description : null;
  harness.model.root = { querySelector() { return null; } };
  harness.model.workspace = { template: { name: "SAPD标准能力成熟度模板" } };
  const project = detail("project-header");
  project.project.organization = "甲方";
  project.project.templateType = "base";
  project.project.status = "scoring";
  project.template = { type: "base" };
  for (const tab of ["overview", "scoring", "report"]) {
    harness.model.activeTab = tab;
    harness.syncMaturityShellHeader(project);
    assert.equal(title.textContent, "project-header", `project identity changed on ${tab}`);
  }
}


{
  const harness = maturityHarness();
  const first = assessmentDetail("same-client-project-a");
  const second = assessmentDetail("same-client-project-b");
  first.project.name = "蓝队一期评估";
  second.project.name = "蓝队二期评估";
  for (const project of [first, second]) {
    project.project.organization = "同一客户";
    project.project.templateType = "base";
    project.project.owner = "同一负责人";
  }
  harness.model.workspace = { template: first.template };
  harness.model.details = { [first.project.id]: first, [second.project.id]: second };
  harness.model.listStatus = "all";
  let html = harness.renderProjectList();
  assert.match(html, /蓝队一期评估/, "project name is not visible in the project list");
  assert.match(html, /蓝队二期评估/, "same-client projects cannot be distinguished by name");
  harness.model.listSearch = "二期";
  html = harness.renderProjectList();
  assert.match(html, /蓝队二期评估/, "project name is not searchable");
  assert.doesNotMatch(html, /蓝队一期评估/, "project-name search did not isolate the matching project");
  assert.match(html, /搜索项目、客户、负责人/, "project search affordance does not describe project-name search");
}

async function verifyUserExportTokenRetry() {
  const dataClientSource = readFileSync(path.join(root, "frontend/capability-browser/dataClient.js"), "utf8");
  const requests = [];
  let healthCount = 0;
  const jsonResponse = (status, payload) => ({
    ok: status >= 200 && status < 300,
    status,
    headers: { get(name) { return name.toLowerCase() === "content-type" ? "application/json" : ""; } },
    async json() { return payload; },
  });
  const fetch = async (url, options = {}) => {
    requests.push({ url: String(url), headers: { ...(options.headers || {}) } });
    if (String(url).endsWith("/api/v1/health")) {
      healthCount += 1;
      return jsonResponse(200, { data: { auth: { writes_require_token: true, header: "X-SAPD-Session-Token", session_token: healthCount === 1 ? "old-token" : "new-token" }, state: { bundle_root: "/tmp/runtime" } } });
    }
    if (requests.filter((item) => item.url.includes("/api/v1/user/notes/export")).length === 1) return jsonResponse(403, { error: "expired" });
    return jsonResponse(200, { data: { ok: true, data_state: "ready", note_count: 0 } });
  };
  const window = { location: { protocol: "http:" }, SAPD_API_BASE: "", fetch };
  vm.runInNewContext(dataClientSource, {
    window,
    fetch,
    console,
    URLSearchParams,
    AbortController,
    Headers,
    Blob,
    Date,
    setTimeout,
    clearTimeout,
  }, { filename: "dataClient.js" });
  const result = await window.sapdDataClient.exportUserNotes({ save: true });
  assert.equal(result.ok, true);
  const exportRequests = requests.filter((item) => item.url.includes("/api/v1/user/notes/export"));
  assert.equal(exportRequests.length, 2, "configured export must retry exactly once after authorization failure");
  assert.equal(exportRequests[0].headers["X-SAPD-Session-Token"], "old-token");
  assert.equal(exportRequests[1].headers["X-SAPD-Session-Token"], "new-token");
}

await verifyUserExportTokenRetry();

async function verifyApiFailureIsolation() {
  const dataClientSource = readFileSync(path.join(root, "frontend/capability-browser/dataClient.js"), "utf8");
  const requests = [];
  const jsonResponse = (status, payload) => ({
    ok: status >= 200 && status < 300,
    status,
    headers: { get(name) { return name.toLowerCase() === "content-type" ? "application/json" : ""; } },
    async json() { return payload; },
  });
  const fetch = async (url) => {
    requests.push(String(url));
    if (String(url).endsWith("/api/v1/dashboard/knowledge-summary")) return jsonResponse(500, { error: "temporary dashboard failure" });
    if (String(url).endsWith("/api/v1/maturity/workspace")) return jsonResponse(200, { data: { dataState: "ready", projects: [{ id: "project-ready" }] } });
    return jsonResponse(404, { error: "not found" });
  };
  const window = { location: { protocol: "http:" }, SAPD_API_BASE: "", fetch };
  vm.runInNewContext(dataClientSource, {
    window,
    fetch,
    console,
    URLSearchParams,
    AbortController,
    Headers,
    Blob,
    Date,
    setTimeout,
    clearTimeout,
  }, { filename: "dataClient.js" });
  await window.sapdDataClient.getDashboardKnowledgeSummary();
  const maturity = await window.sapdDataClient.getMaturityWorkspace();
  assert.equal(maturity.data.dataState, "ready", "one endpoint failure blocked an unrelated API read");
  assert.equal(requests.filter((url) => url.endsWith("/api/v1/maturity/workspace")).length, 1);
}

await verifyApiFailureIsolation();

async function verifyDynamicApiFailureBackoffIsBounded() {
  const dataClientSource = readFileSync(path.join(root, "frontend/capability-browser/dataClient.js"), "utf8");
  const marker = "  window.sapdDataClient = dataClient;";
  assert(dataClientSource.includes(marker), "data client test harness injection point missing");
  const instrumented = dataClientSource.replace(
    marker,
    `  window.__apiFailureBackoff = apiFailureBackoff;\n${marker}`,
  );
  const requests = [];
  const fetch = async (url) => {
    requests.push(String(url));
    return {
      ok: false,
      status: 500,
      headers: { get() { return "application/json"; } },
      async json() { return { error: "temporary failure" }; },
    };
  };
  const window = { location: { protocol: "http:" }, SAPD_API_BASE: "", fetch };
  vm.runInNewContext(instrumented, {
    window,
    fetch,
    console,
    URLSearchParams,
    AbortController,
    Headers,
    Blob,
    Date,
    setTimeout,
    clearTimeout,
  }, { filename: "dataClient.js" });
  for (let index = 0; index < 100; index += 1) {
    await window.sapdDataClient.getSearchIndex({ q: `dynamic-query-${index}` });
  }
  assert.equal(
    requests.filter((url) => url.includes("/api/v1/search-index?")).length,
    100,
    "one failed query variant blocked a different request to the same endpoint",
  );
  assert.equal(window.__apiFailureBackoff.size, 64, "dynamic query failures grew the backoff cache beyond its fixed bound");
}

await verifyDynamicApiFailureBackoffIsBounded();

async function verifyConcurrentTokenRefresh() {
  const dataClientSource = readFileSync(path.join(root, "frontend/capability-browser/dataClient.js"), "utf8");
  const requests = [];
  let healthCount = 0;
  let oldExportCount = 0;
  let releaseOldExports;
  const oldExportBarrier = new Promise((resolve) => { releaseOldExports = resolve; });
  const jsonResponse = (status, payload) => ({
    ok: status >= 200 && status < 300,
    status,
    headers: { get(name) { return name.toLowerCase() === "content-type" ? "application/json" : ""; } },
    async json() { return payload; },
  });
  const fetch = async (url, options = {}) => {
    const headers = { ...(options.headers || {}) };
    requests.push({ url: String(url), headers });
    if (String(url).endsWith("/api/v1/health")) {
      healthCount += 1;
      const token = healthCount === 1 ? "old-token" : "new-token";
      return jsonResponse(200, { data: { auth: { writes_require_token: true, header: "X-SAPD-Session-Token", session_token: token }, state: { bundle_root: "/tmp/runtime" } } });
    }
    if (String(url).includes("/api/v1/user/notes/export") && headers["X-SAPD-Session-Token"] === "old-token") {
      oldExportCount += 1;
      if (oldExportCount === 2) releaseOldExports();
      await oldExportBarrier;
      return jsonResponse(403, { error: "expired" });
    }
    return jsonResponse(200, { data: { ok: true, data_state: "ready", note_count: 0 } });
  };
  const window = { location: { protocol: "http:" }, SAPD_API_BASE: "", fetch };
  vm.runInNewContext(dataClientSource, {
    window,
    fetch,
    console,
    URLSearchParams,
    AbortController,
    Headers,
    Blob,
    Date,
    setTimeout,
    clearTimeout,
  }, { filename: "dataClient.js" });
  const results = await Promise.all([
    window.sapdDataClient.exportUserNotes({ save: true }),
    window.sapdDataClient.exportUserNotes({ save: true }),
  ]);
  assert(results.every((result) => result.ok === true));
  assert.equal(healthCount, 2, "concurrent authorization failures must share one token refresh");
  const exports = requests.filter((item) => item.url.includes("/api/v1/user/notes/export"));
  assert.equal(exports.length, 4);
  assert.equal(exports.filter((item) => item.headers["X-SAPD-Session-Token"] === "new-token").length, 2);
}

await verifyConcurrentTokenRefresh();

{
  const harness = maturityHarness();
  const confirmed = [];
  harness.window.sapdDataClient = {
    importMaturityTemplateExchange: async (exchange, options) => {
      confirmed.push(options.confirmAllScopes);
      return { data: options.confirmAllScopes ? { ok: true } : { ok: false, rowErrors: [
        { code: "legacy_scope", row: 13 }, { code: "legacy_scope", row: 20 }] } };
    },
  };
  harness.window.confirm = (message) => { assert.match(message, /13、20 行.*ALL/); return false; };
  assert.equal(await harness.previewTemplateExchange({}), null);
  harness.window.confirm = () => true;
  assert((await harness.previewTemplateExchange({})).confirmAllScopes);
  assert.deepEqual(confirmed, [false, false, true]);
  assert.equal(harness.storageWriteCount(), 0);
}

{
  const harness = maturityHarness();
  const project = assessmentDetail("project-exchange-modal");
  const dialog = attachImportDialog(harness, project);
  harness.model.details = { [project.project.id]: project };
  let mounted = null;
  harness.document.body = { append(value) { mounted = value; } };
  harness.mountMaturityDialog(dialog, project);
  assert.equal(mounted, dialog);
  harness.unmount();
  const button = { isConnected: true };
  harness.model.root = { querySelector() { return button; } };
  harness.runTimers();
  assert.equal(dialog.isConnected, true, "same-route redraw removed the pending file preview");
  assert.equal(harness.scoreImportButton({ isConnected: false }), button, "file cancellation focused a stale button");
  harness.model.route = "/workbench/maturity/other";
  harness.closeDepartedDialog();
  assert.equal(dialog.isConnected, false, "leaving the project did not dismiss the preview");
}

{
  const harness = maturityHarness();
  const project = assessmentDetail("project-locked-171");
  project.project.templateSnapshotId = "old-171";
  project.project.templateType = "custom";
  const levels = ["L3", "L4", "L5"];
  const rubricEntries = ["organization", "process", "tool", "data"].flatMap(dimensionCode =>
    levels.map(level => ({ dimensionCode, level, criteria: "旧版依据" })));
  project.template = { ...project.template, type: "custom", snapshotId: "old-171", sourceTemplateSnapshotId: "old-base",
    capabilities: [{ id: "old-cap", allowedLevels: levels, rubricSourceType: "CAPABILITY_V1_6", rubricEntries }],
    scoreItems: Array.from({length: 171}, (_, i) => ({ id: "old-" + i, capabilityId: "old-cap",
      allowedLevels: levels, rubricSourceType: "CAPABILITY_V1_6", assessmentRubricEntries: rubricEntries })) };
  project.scoreEntries = project.template.scoreItems.map(({ id }) => ({ scoreItemId: id, elements: { organization: "L3" } }));
  project.result.summary.scoreItemCount = 171;
  assert.equal(harness.persistDetail(project), true);
  const key = "sapd-wiki-maturity-controlled-demo-v2.1";
  const before = JSON.parse(harness.storage.get(key));
  const incomplete = structuredClone(before.projects[project.project.id]);
  incomplete.project.id = "lost-snapshot";
  incomplete.project.status = "reported";
  incomplete.template = null;
  before.projects[incomplete.project.id] = incomplete;
  harness.storage.set(key, JSON.stringify(before));
  const savedProjects = harness.storage.get(key);
  const overviewKey = "sapd-wiki-maturity-dashboard-summary-v1";
  const projectWrites = harness.storageWriteCount(key);
  const overviewWrites = harness.storageWriteCount(overviewKey);
  harness.hydrateWorkspace({ template: { type: "base", snapshotId: "new-185",
    scoreItems: Array.from({length: 185}, (_, i) => ({ id: "new-" + i })) }, projectDetails: {} });
  harness.window.sapdDataClient = { calculateMaturityAssessment() { assert.fail("history must not be recalculated"); } };
  await harness.refreshHydratedAssessments();
  const restored = harness.model.details[project.project.id];
  assert.equal(restored.project.status, "completed");
  assert.equal(restored.project.snapshotMissing, false);
  assert.equal(restored.template.scoreItems.length, 171);
  assert.equal(restored.scoreEntries.length, 171);
  assert.equal(restored.template.scoreItems[170].assessmentRubricEntries[0].criteria, "旧版依据");
  const lost = harness.model.details[incomplete.project.id];
  assert.equal(lost.project.status, "reported");
  assert.equal(lost.project.readOnly && lost.project.snapshotMissing, true);
  assert.equal(lost.scoreEntries.length, 171);
  assert.equal(lost.template.scoreItems, undefined);
  assert.equal(harness.storageWriteCount(key), projectWrites, "hydration must not write even identical project bytes");
  assert.equal(harness.storageWriteCount(overviewKey), overviewWrites + 1, "dashboard projection should refresh independently");
  assert.equal(harness.storage.get(key), savedProjects, "hydration rewrote locked project storage");
}


const maturityStoreKey = "sapd-wiki-maturity-controlled-demo-v2.1";

function localLockedProject(status) {
  const detail = assessmentDetail("record-" + status);
  Object.assign(detail.project, {
    status, templateType: "base", templateSnapshotId: detail.template.snapshotId,
    owner: "原负责人", industry: "行业", companySize: "中型企业", organization: "原组织",
  });
  const rubricEntries = ["organization", "process", "tool", "data"].map(dimensionCode =>
    ({ dimensionCode, level: "L3", criteria: "原判据" }));
  detail.template.scoreItems = [{ id: "point", allowedLevels: ["L3"], rubricEntries }];
  detail.scoreEntries = [{ scoreItemId: "point", elements: { organization: "L3" }, note: "原说明" }];
  detail.result.calculationRun.templateSnapshotId = detail.template.snapshotId;
  detail.result.summary.currentIndex = 3;
  detail.report = status === "reported" ? fullReport("original-report", detail) : null;
  if (detail.report) detail.report.reportModel.resultSnapshot = structuredClone(detail.result);
  return detail;
}

function editOwner(harness, detail) {
  harness.model.details = { [detail.project.id]: detail };
  harness.model.projectInfoEditId = detail.project.id;
  const values = { Name: detail.project.name, Organization: detail.project.organization, Industry: detail.project.industry,
    CompanySize: detail.project.companySize, Owner: "新负责人" };
  harness.document.getElementById = (id) => ({ value: values[id.replace("maturityProjectInfo", "")] || "" });
}

const newerWorkspace = { template: { type: "base", snapshotId: "new-template", scoreItems: [{ id: "new-point" }] }, projectDetails: {} };

for (const status of ["completed", "reported"]) {
  const harness = maturityHarness();
  const detail = localLockedProject(status);
  editOwner(harness, detail);
  assert.equal(harness.persistDetail(detail), true);
  const before = harness.storage.get(maturityStoreKey);
  const first = deferred();
  harness.window.sapdDataClient = { calculateMaturityAssessment: () => first.promise };
  const pending = harness.saveProjectInfo(detail);
  assert.equal(harness.storage.get(maturityStoreKey), before, "pending metadata correction rewrote the locked record");
  assert.equal(detail.project.owner, "原负责人");
  assert.notEqual(harness.model.toastTone, "success");
  first.reject(new Error("计算失败"));
  assert.equal(await pending, false);
  assert.equal(harness.storage.get(maturityStoreKey), before);
  assert.equal(harness.model.projectInfoEditId, detail.project.id);
  assert.equal(harness.model.toastTone, "error");
  const wrong = structuredClone(detail.result);
  wrong.calculationRun.inputHash = "different-score-input";
  harness.window.sapdDataClient.calculateMaturityAssessment = async () => ({ data: wrong });
  assert.equal(await harness.saveProjectInfo(detail), false);
  assert.equal(harness.storage.get(maturityStoreKey), before);
  harness.window.sapdDataClient.calculateMaturityAssessment = async ({ template, project, scoreEntries }) => {
    assert.equal(template.snapshotId, "template-snapshot");
    assert.equal(project.owner, "新负责人");
    assert.equal(scoreEntries[0].note, "原说明");
    return { data: structuredClone(detail.result) };
  };
  harness.failNextWrites(2);
  assert.equal(await harness.saveProjectInfo(detail), false);
  assert.equal(detail.project.owner, "原负责人");
  assert.equal(harness.storage.get(maturityStoreKey), before, "quota failure replaced the locked snapshot");
  const writes = harness.storageWriteCount(maturityStoreKey);
  assert.equal(await harness.saveProjectInfo(detail), true);
  assert.equal(harness.storageWriteCount(maturityStoreKey), writes + 1, "correction must use a single project write");
  assert.equal(harness.model.toastTone, "success");
  const reopened = maturityHarness();
  reopened.storage.set(maturityStoreKey, harness.storage.get(maturityStoreKey));
  reopened.hydrateWorkspace(newerWorkspace);
  await reopened.refreshHydratedAssessments();
  await reopened.restorePersistedReports();
  const saved = reopened.model.details[detail.project.id];
  assert.equal(saved.project.status, status);
  assert.equal(saved.project.owner, "新负责人");
  assert.equal(saved.project.readOnly, true);
  assert.equal(saved.project.snapshotMissing, false);
  assert.equal(saved.project.changeHistory.length, 1);
  assert.deepEqual(saved.template, detail.template);
  assert.deepEqual(saved.scoreEntries, detail.scoreEntries);
  assert.deepEqual(saved.result, detail.result);
  assert.deepEqual(saved.report, detail.report);
  if (saved.report) {
    assert.equal(saved.reportNarrativeDirty, true);
    assert.equal(reopened.reportSurfaceDetail(saved), saved);
    await reopened.downloadReport(saved, "html");
    assert.match(reopened.model.toast, /待更新/);
  }
}

{
  const harness = maturityHarness();
  const project = localLockedProject("reported");
  editOwner(harness, project);
  harness.persistDetail(project);
  const before = harness.storage.get(maturityStoreKey);
  const response = deferred();
  harness.window.sapdDataClient = { calculateMaturityAssessment: () => response.promise };
  const saving = harness.saveProjectInfo(project);
  harness.model.details[project.project.id] = structuredClone(project);
  response.resolve({ data: structuredClone(project.result) });
  assert.equal(await saving, false);
  assert.equal(harness.storage.get(maturityStoreKey), before, "detached editor overwrote a newer project");
}

function clickMaturity(harness, action, format = "") {
  const button = { dataset: { maturityAction: action, format } };
  return harness.handleClick({ target: { closest(selector) { return selector === "[data-maturity-action]" ? button : null; } } });
}

{
  const harness = maturityHarness();
  const record = localLockedProject("reported");
  const report = structuredClone(record.report);
  // Old standard projects persisted no template or calculation. Only their
  // own report, entries and metadata remain available for historical access.
  Object.assign(record, { template: null, result: null, resultStale: true });
  const raw = JSON.stringify({ version: "2.1", projects: { [record.project.id]: record } });
  harness.storage.set(maturityStoreKey, raw);
  let calls = 0;
  harness.window.sapdDataClient = {
    calculateMaturityAssessment() { calls++; },
    getMaturityReportArtifact() { calls++; },
    createMaturityReport() { calls++; },
  };
  harness.hydrateWorkspace(newerWorkspace);
  const detail = harness.model.details[record.project.id];
  const root = { innerHTML: "", querySelector() { return null; } };
  Object.assign(harness.model, { route: "/workbench/maturity/" + record.project.id, loaded: true, root });
  const downloads = [];
  harness.document.body = { appendChild() {} };
  harness.document.createElement = () => ({ click() { downloads.push(fetch(this.href).then(r => r.text())); }, remove() {} });
  harness.render();
  assert.match(root.innerHTML, /原负责人/);
  assert.match(root.innerHTML, /原说明/);
  assert.match(root.innerHTML, /指数 3/);
  assert.match(root.innerHTML, /导出原报告 HTML/);
  assert.doesNotMatch(root.innerHTML, /edit-project-info|generate-report|request-score-unlock/);
  await harness.refreshHydratedAssessments();
  await harness.restorePersistedReports();
  await harness.generateReport(detail);
  await harness.calculateDetail(detail);
  assert.equal(harness.persistDetail(detail), false);
  await clickMaturity(harness, "original-report", "html");
  await clickMaturity(harness, "original-report", "markdown");
  await clickMaturity(harness, "download-legacy");
  assert.equal(await downloads[0], report.html);
  assert.equal(await downloads[1], report.markdown);
  assert.deepEqual(JSON.parse(await downloads[2]), record);
  assert.equal(calls, 0, "a complete historical report was fetched or recomputed");
  detail.report = { id: report.id, persistence: report.persistence };
  let fetched;
  harness.window.sapdDataClient.getMaturityReportArtifact = async (params) => { fetched = params; return { data: report }; };
  await clickMaturity(harness, "original-report", "html");
  assert.equal(fetched.projectId, record.project.id);
  assert.equal(fetched.artifactId, report.persistence.artifactId);
  assert.equal(fetched.reportId, report.id);
  assert.equal(await downloads[3], report.html);
  report.reportModel.project.id = "other-project";
  await clickMaturity(harness, "original-report", "html");
  assert.equal(downloads.length, 4, "foreign report was exported");
  assert.equal(harness.model.toastTone, "error");
  assert.equal(harness.storage.get(maturityStoreKey), raw);
  harness.runTimers();
}

{
  const harness = maturityHarness();
  let requestSequence = 0;
  harness.window.crypto.randomUUID = () => "save-" + (++requestSequence);
  const detail = editableAssessment("isolated-save-retry");
  Object.assign(detail.project, { revision: 4, binding: "frozen" });
  detail.scoreEntries = [{ scoreItemId: "point", elements: {}, targetElements: {} }];
  Object.assign(harness.model, { workspace: { persistence: "isolated_sqlite" },
    route: "/workbench/maturity/" + detail.project.id, details: { [detail.project.id]: detail } });
  const requests = [];
  const first = deferred();
  harness.window.sapdDataClient = { maturityProject: (args) => {
    requests.push(args);
    if (requests.length === 1) return first.promise;
    if (requests.length === 2) return { data: { ok: false, message: "项目已在另一处修改，请重新载入并核对。" } };
    return { data: { ok: true, detail: { project: { ...detail.project, revision: 5 }, result: readyCalculation("retried") } } };
  } };
  const change = note => harness.updateScoreEntry(detail, "point", { note }, { rerender: false });
  const footer = () => harness.renderL2ScoreFooter(detail, { id: "cap" });
  change("第一笔");
  change("第二笔");
  assert.match(footer(), /正在保存，尚未确认/);
  first.reject(new Error("工作区暂时不可写"));
  await assert.rejects(harness.flushWrites(detail), /暂时不可写/);
  // A native change event fires on blur, before click on the retry button.
  // Replacing the workbench here would discard the target of that click.
  harness.model.root = { set innerHTML(_) { assert.fail("score text blur replaced the retry button"); } };
  for (const [selector, dataset, value] of [
    ["[data-score-text]", { scoreText: "note" }, "第三笔"],
    ["[data-score-target-dimension-note]", { scoreTargetDimensionNote: "organization" }, "目标说明"],
    ["[data-score-dimension-note]", { scoreDimensionNote: "organization" }, "现状说明"],
  ]) {
    const target = { dataset: { scoreItemId: "point", ...dataset }, value, matches: query => query === selector };
    harness.handleInput({ target });
    harness.handleChange({ target });
  }
  harness.model.root = null;
  assert.equal(detail.localSaveState, "error");
  assert.match(harness.renderFeedback(), /retry-save/);
  assert.match(footer(), /保存失败/);
  await assert.rejects(harness.flushWrites(detail), /暂时不可写/);
  assert.equal(requests.length, 1);
  clickMaturity(harness, "retry-save");
  assert.match(footer(), /正在保存，尚未确认/);
  await assert.rejects(harness.flushWrites(detail), /另一处修改/);
  assert.equal(requests.length, 2, "one retry click must submit exactly one request");
  assert.deepEqual(requests[1], requests[0], "an ambiguous write must recover its original receipt before advancing");
  assert.equal(detail.scoreEntries[0].note, "第三笔");
  assert.equal(detail.scoreEntries[0].dimensionNotes.organization, "现状说明");
  assert.equal(detail.scoreEntries[0].targetDimensionNotes.organization, "目标说明");
  assert.equal(detail.project.revision, 4);
  assert.match(harness.renderFeedback(), /另一处修改/);
  assert.match(harness.renderFeedback(), /retry-save/);
  change("保留最新输入");
  clickMaturity(harness, "retry-save");
  await harness.flushWrites(detail);
  assert.equal(requests[2].revision, 4);
  assert.notEqual(requests[2].requestId, requests[1].requestId, "explicit rejection ends the prior attempt");
  assert.equal(requests[2].scoreEntries[0].note, "保留最新输入");
  assert.equal(requests[2].scoreEntries[0].dimensionNotes.organization, "现状说明");
  assert.equal(requests[2].scoreEntries[0].targetDimensionNotes.organization, "目标说明");
  assert.equal(detail.project.revision, 5);
  assert.equal(detail.localSaveState, "saved");
  assert.doesNotMatch(harness.renderFeedback(), /retry-save/);
  assert.match(footer(), /已保存/);
}

{
  const harness = maturityHarness();
  harness.storage.set(maturityStoreKey, JSON.stringify({ templateImportBatches: [{ id: "browser-record" }] }));
  harness.model.workspace = { persistence: "isolated_sqlite" };
  const project = editableAssessment("isolated-import");
  project.exchangeBatches = [{ id: "isolated-record", exchangeType: "TEMPLATE_STRUCTURE" }];
  harness.model.details = { [project.project.id]: project };
  assert.deepEqual(Array.from(harness.templateImportHistory(), item => item.id), ["isolated-record"]);
  assert.equal(harness.storageReadKeys.includes(maturityStoreKey), false);
  harness.model.workspace = {};
  assert.equal(harness.templateImportHistory().length, 2);
}

{
  const harness = maturityHarness();
  harness.model.workspace = { persistence: "isolated_sqlite" };
  harness.model.createDraft = { name: "复评草稿", previousProjectId: "preceding", previousRevision: 7,
    source: { id: "base" }, intent: "direct", templateType: "base", templateLibraryId: "base" };
  const requests = [];
  harness.window.sapdDataClient = { maturityProject: async args => {
    requests.push(args);
    const { previousProjectId, previousRevision, ...project } = args.project;
    return { data: { ok: true, detail: { project: { ...project, id: "draft", status: "draft", revision: 1,
      selectedSource: args.source, previousProjectId: args.previousProjectId, previousRevision: args.previousRevision } } } };
  } };
  await harness.saveCreateDraft();
  harness.openCreateWizard(harness.model.details.draft);
  await harness.createProject();
  assert.equal(requests.length, 2);
  assert.equal(requests[0].action, "draft");
  assert.equal(requests[1].action, "create");
  for (const args of requests) {
    assert.equal(args.previousProjectId, "preceding");
    assert.equal(args.previousRevision, 7);
  }
}


for (const change of ["unlock", "delete", "during-calculation", "another-project"]) {
  const shared = new Map();
  const a = maturityHarness(shared);
  const b = maturityHarness(shared);
  const original = localLockedProject("reported");
  const id = original.project.id;
  assert.equal(a.persistDetail(original), true);
  a.hydrateWorkspace(newerWorkspace);
  b.hydrateWorkspace(newerWorkspace);
  const editing = a.model.details[id];
  const other = b.model.details[id];
  editOwner(a, editing);
  const response = deferred();
  let calls = 0;
  a.window.sapdDataClient = { calculateMaturityAssessment: () => { calls++; return response.promise; } };
  const inFlight = change === "during-calculation" || change === "another-project";
  const pending = inFlight ? a.saveProjectInfo(editing) : null;
  if (change === "delete") {
    assert.equal(b.deleteProjectFromLocalWorkspace(other), true);
  } else if (change === "another-project") {
    assert.equal(b.persistDetail(localLockedProject("completed")), true);
  } else {
    b.unlockAssessmentForEditing(other);
    other.scoreEntries[0].elements.organization = "L4";
    assert.equal(b.persistDetail(other), true, "same page did not advance its own storage baseline");
    const current = JSON.parse(shared.get(maturityStoreKey)).projects[id];
    assert.equal(current.project.status, "score_review");
    assert.equal(current.scoreEntries[0].elements.organization, "L4");
    assert.equal(current.report, null);
  }
  const latest = shared.get(maturityStoreKey);
  const before = a.storageWriteCount(maturityStoreKey);
  response.resolve({ data: structuredClone(editing.result) });
  const accepted = await (pending ?? a.saveProjectInfo(editing));
  assert.equal(calls, inFlight ? 1 : 0, "a stale page reached recalculation");
  if (change === "another-project") {
    assert.equal(accepted, true);
    const records = JSON.parse(shared.get(maturityStoreKey)).projects;
    assert.equal(records[id].project.owner, "新负责人");
    assert.deepEqual(records["record-completed"], JSON.parse(latest).projects["record-completed"]);
  } else {
    assert.equal(accepted, false, change);
    assert.equal(a.model.projectInfoDraft.owner, "新负责人");
    assert.equal(a.model.projectInfoEditId, id);
    assert.equal(a.model.toastTone, "error");
    assert.match(a.model.toast, /重新载入/);
    assert.equal(a.persistDetail(editing), false, "a subsequent autosave bypassed the conflict");
    assert.equal(a.storageWriteCount(maturityStoreKey), before);
    assert.equal(shared.get(maturityStoreKey), latest, "stale project changed the latest stored bytes");
  }
}


function archiveHarness(record, projectFlags = {}, request = () => ({ data: { ok: true, record } })) {
  const harness = maturityHarness();
  const calls = [], files = [];
  const { id } = record.project;
  const projection = {
    project: { ...record.project, readOnly: true, revision: 1, legacyLocked: true,
      browserArchive: true, snapshotMissing: true, ...projectFlags },
    template: structuredClone(record.template || {}), result: structuredClone(record.result), resultStale: record.resultStale,
    scoreEntries: structuredClone(record.scoreEntries), available: false,
  };
  const workspace = { persistence: "isolated_sqlite", storageVersion: 2, projectDetails: { [id]: projection } };
  const root = { innerHTML: "", querySelector() { return null; } };
  harness.window.sapdDataClient = { maturityProject(args) { calls.push(args); return request(args); } };
  harness.document.body = { appendChild() {} };
  harness.document.createElement = () => ({ click() { files.push(fetch(this.href).then(r => r.text())); }, remove() {} });
  Object.assign(harness.model, { loaded: true, root, workspace, route: "/workbench/maturity/" + encodeURIComponent(id) });
  harness.hydrateWorkspace(workspace);
  return { harness, root, projection: harness.model.details[id], calls, files };
}

{
  const record = localLockedProject("reported");
  record.project.revision = 44;
  record.project.note = '<img src=x onerror="bad()">';
  record.report.html = "<script>outside()</script>原报告正文";
  Object.assign(record, { template: null, result: null, resultStale: true });
  const { harness, root, projection, calls, files } = archiveHarness(record);
  harness.render();
  await harness.archivePending();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].action, "original_record");
  assert.equal(calls[0].id, record.project.id);
  assert.equal(calls[0].revision, 1, "browser's original revision is not the SQLite lookup revision");
  assert.match(root.innerHTML, /<details open>.*原说明/s);
  assert.match(root.innerHTML, /&lt;img/);
  assert.doesNotMatch(root.innerHTML, /<script|<img|原报告正文|原记录现状|generate-report|edit-project-info|check-legacy/);
  assert.match(root.innerHTML, /导出原报告 HTML/);
  await clickMaturity(harness, "download-legacy");
  await clickMaturity(harness, "original-report", "html");
  await clickMaturity(harness, "original-report", "markdown");
  assert.deepEqual(JSON.parse(await files[0]), record);
  assert.equal(await files[1], record.report.html);
  assert.equal(await files[2], record.report.markdown);
  assert.equal(harness.persistDetail(projection), false);
  assert.equal(harness.storageReadKeys.includes(maturityStoreKey), false);
  assert.equal(calls.length, 1, "archive export must not generate a report or write the original");
  harness.runTimers();
}

for (const status of ["scoring", "draft"]) {
  const record = localLockedProject(status);
  record.project.id = status === "draft" ? "project-001" : "old:score";
  const { harness, projection, calls, root } = archiveHarness(record, { resumePending: true });
  harness.render();
  await harness.archivePending();
  assert.equal(harness.projectPrimaryAction(projection.project)[0], "查看原记录");
  assert.equal(projection.result, null);
  assert.equal(projection.scoreEntries[0].targetElements, undefined, "archive acquired a synthetic target");
  assert.match(root.innerHTML, /原说明/);
  assert.doesNotMatch(root.innerHTML, /check-legacy|confirm-legacy|create-project|原记录现状/);
  for (const op of ["check-legacy", "confirm-legacy", "reassess", "generate-report", "request-score-unlock"]) {
    await clickMaturity(harness, op);
  }
  assert.deepEqual(calls.map(args => args.action), ["original_record"]);
  assert.equal(harness.model.createOpen, false);
}

{
  const record = localLockedProject("reported");
  const { harness, root } = archiveHarness(record, { snapshotMissing: false });
  harness.render();
  await harness.archivePending();
  assert.match(root.innerHTML, /指数 3/);
  assert.match(root.innerHTML, /原判据/);
  assert.doesNotMatch(root.innerHTML, /request-score-unlock|edit-project-info|generate-report/);
  record.resultStale = true;
  const stale = archiveHarness(record, { snapshotMissing: false });
  assert.equal(stale.projection.resultStale, true);
  assert.equal(stale.projection.result, null);
  stale.harness.render();
  await stale.harness.archivePending();
  assert.doesNotMatch(stale.root.innerHTML, /原记录现状|指数 3/);
}

{
  const record = localLockedProject("reported");
  const wrong = structuredClone(record);
  wrong.project.id = "different";
  wrong.project.note = "绝不能出现";
  let first = true;
  const { harness, root, files } = archiveHarness(record, {}, () => ({ data: { ok: true, record: first ? wrong : record } }));
  harness.render();
  await harness.archivePending();
  assert.match(root.innerHTML, /retry-original/);
  assert.doesNotMatch(root.innerHTML, /绝不能出现|download-legacy|original-report/);
  await clickMaturity(harness, "download-legacy");
  assert.equal(files.length, 0);
  first = false;
  record.report.reportModel.project.id = "foreign";
  await clickMaturity(harness, "retry-original");
  await harness.archivePending();
  assert.match(root.innerHTML, /download-legacy/);
  assert.doesNotMatch(root.innerHTML, /original-report/);
  await clickMaturity(harness, "original-report", "html");
  assert.equal(files.length, 0);
}

for (const leave of ["switch", "revision", "unmount"]) {
  const record = localLockedProject("reported");
  const response = deferred();
  const { harness, root, projection, files } = archiveHarness(record, {}, () => response.promise);
  harness.render();
  const pending = harness.archivePending();
  if (leave === "switch") harness.model.route = "/workbench/maturity/other";
  if (leave === "revision") projection.project.revision++;
  if (leave === "unmount") harness.unmount();
  root.innerHTML = "new view";
  response.resolve({ data: { ok: true, record } });
  await pending;
  assert.equal(root.innerHTML, "new view");
  if (leave === "revision") await clickMaturity(harness, "download-legacy");
  assert.equal(files.length, 0);
}

{
  const record = localLockedProject("scoring");
  const { harness, root, calls } = archiveHarness(record, {
    browserArchive: false, snapshotMissing: false, resumePending: true, legacyLocked: false,
  });
  harness.model.workspace.storageVersion = 1;
  harness.render();
  assert.match(root.innerHTML, /check-legacy/);
  assert.equal(calls.length, 0, "the valid SQLite continuation must remain explicit");
}

{
  const record = localLockedProject("reported");
  Object.assign(record.project, { revision: 2, binding: "old" });
  const { harness, projection, root, files, calls } = archiveHarness(record, {
    browserArchive: false, revision: 2,
  }, args => ({ data: args.action === "history" ? record.report : { ok: true, record } }));
  projection.reportHistory = [{ projectId: record.project.id, edition: 1, artifactId: record.report.persistence.artifactId,
    reportId: record.report.id }];
  harness.render();
  await harness.archivePending();
  assert.match(root.innerHTML, /历史第 1 版/);
  const history = artifactId => harness.handleClick({ target: { closest: selector => selector === "[data-maturity-action]"
    ? { dataset: { maturityAction: "history", artifactId } } : null } });
  await history("foreign");
  assert.equal(calls.length, 1);
  await history(record.report.persistence.artifactId);
  assert.equal(calls[1].action, "history");
  assert.equal(calls[1].binding, "old");
  assert.equal(calls[1].revision, 2);
  assert.equal(await files[0], record.report.html);
  harness.runTimers();
}


function browser21Report() {
  const record = localLockedProject("reported");
  const { project, result, template, report } = record;
  const basis = { templateSnapshotId: template.snapshotId, knowledgeSnapshotId: template.snapshotId,
    algorithmVersion: "sapd-maturity-v2.2.0" };
  Object.assign(project, basis, { templateId: template.id, algorithmVersion: "sapd-maturity-v2.1.0" });
  Object.assign(result.summary, basis, { id: project.id });
  Object.assign(result.calculationRun, basis, { id: "historical-run", status: "formal" });
  report.reportModel.resultSnapshot = structuredClone(result);
  Object.assign(report.reportModel.resultVersion, basis, { calculationRunId: result.calculationRun.id });
  return record;
}

for (const [field, change] of [
  ["template.snapshotId", record => { record.template.snapshotId = "other-snapshot"; }],
  ["template.id", record => { record.template.id = "other-template"; }],
  ["template.knowledgeVersion", record => { record.template.knowledgeVersion = "other-knowledge"; }],
  ["result.inputHash", record => { record.result.calculationRun.inputHash = "different-notes"; }],
  ["summary.id", record => { record.result.summary.id = "different-project"; }],
]) {
  const source = browser21Report();
  const swapped = structuredClone(source);
  change(swapped);
  const { harness, root, files } = archiveHarness(source, { snapshotMissing: false }, () => ({ data: { ok: true, record: swapped } }));
  harness.render();
  await harness.archivePending();
  assert.match(root.innerHTML, /原记录与当前项目或版本不符/, field);
  assert.doesNotMatch(root.innerHTML, /指数 3|download-legacy|original-report/, field);
  await clickMaturity(harness, "download-legacy");
  await clickMaturity(harness, "original-report", "html");
  assert.equal(files.length, 0, field);
}

for (const [field, change] of [
  ["inputHash", model => { model.resultSnapshot.calculationRun.inputHash = "other-input-same-result"; }],
  ["summary.id", model => { model.resultSnapshot.summary.id = "another-project"; }],
  ["knowledgeSnapshotId", model => { model.resultVersion.knowledgeSnapshotId = "other-knowledge"; }],
  ["templateSnapshotId", model => { model.resultSnapshot.summary.templateSnapshotId = "other-template"; }],
  ["calculationRunId", model => { model.resultVersion.calculationRunId = "different-run"; }],
]) {
  const source = browser21Report();
  change(source.report.reportModel);
  const { harness, root, files } = archiveHarness(source, { snapshotMissing: false });
  harness.render();
  await harness.archivePending();
  assert.match(root.innerHTML, /download-legacy/, field);
  assert.doesNotMatch(root.innerHTML, /original-report/, field);
  await clickMaturity(harness, "original-report", "markdown");
  assert.equal(files.length, 0, field);
  await clickMaturity(harness, "download-legacy");
  assert.deepEqual(JSON.parse(await files[0]), source);
  harness.runTimers();
}

for (const missing of [false, true]) {
  const source = browser21Report();
  if (missing) {
    source.template = null;
    source.result = null;
    source.resultStale = true;
    delete source.report.reportModel.resultSnapshot.calculationRun.inputHash;
  }
  const { harness, root, files } = archiveHarness(source, { snapshotMissing: missing });
  harness.render();
  await harness.archivePending();
  assert.equal(root.innerHTML.includes("指数 3"), !missing);
  assert.match(root.innerHTML, /导出原报告 HTML/);
  await clickMaturity(harness, "original-report", "html");
  assert.equal(await files[0], source.report.html);
  harness.runTimers();
}

{
  const h = maturityHarness();
  const listeners = new Map();
  let focused = 0;
  const create = { focus() { focused++; }, dataset: { maturityAction: "new-project" } };
  const slot = {
    hidden: true, dataset: {}, innerHTML: "",
    replaceChildren() { this.innerHTML = ""; },
    querySelector(selector) { return selector === "#maturityNewProjectButton" && this.innerHTML.includes("maturityNewProjectButton") ? create : null; },
    addEventListener(type, callback) {
      assert(!listeners.has(type), "the shell must not duplicate listeners on a list refresh");
      listeners.set(type, callback);
    },
    insertAdjacentHTML(position, html) { this.innerHTML += html; },
  };
  const listRoot = { querySelector(selector) { return selector === ".maturity-v1-list-page" ? {} : null; } };
  h.document.getElementById = (id) => id === "maturityShellHeaderActions" ? slot : id === "maturityNewProjectButton" ? create : null;
  h.model.workspace = { persistence: "isolated_sqlite", template: assessmentDetail().template };
  h.model.root = listRoot;
  h.syncMaturityShellHeader(null);
  h.syncMaturityShellHeader(null);
  assert.equal(slot.hidden, false);
  assert.match(slot.innerHTML, /新建评估项目/);
  assert.doesNotMatch(h.renderProjectList(), /maturityNewProjectButton/, "list duplicated the shell action");
  h.model.root = null;
  listeners.get("click")({ target: { closest(selector) { return selector === "[data-maturity-action]" ? create : null; } } });
  assert.equal(h.model.createOpen, true);
  h.model.createDraft.name = "保留未提交的项目";
  clickMaturity(h, "new-project");
  assert.match(h.renderProjectList(), /保留未提交的项目/);
  clickMaturity(h, "close-create");
  h.model.root = listRoot;
  h.runTimers();
  assert.equal(focused, 1, "closing creation must return focus to the shared header");
  h.restoreDeleteReturnFocus("#maturityNewProjectButton");
  h.runTimers();
  assert.equal(focused, 2, "a deleted project must fall back to the shared header");
  const example = assessmentDetail("fixed-score");
  Object.assign(example.project, { status: "scoring", fixedExample: true });
  h.model.activeTab = "scoring";
  h.syncMaturityShellHeader(example);
  assert.match(slot.innerHTML, /只读示例.*创建临时试用副本/);
  assert.doesNotMatch(slot.innerHTML, /new-project/);
  h.syncMaturityShellHeader({ project: { ...example.project, browserArchive: true } });
  assert.equal(slot.hidden, true, "migrated records cannot expose trial or write actions");
}

{
  const h = maturityHarness();
  const example = assessmentDetail("fixed/score");
  Object.assign(example.project, { status: "scoring", fixedExample: true, owner: "甲", industry: "电力", templateType: "base" });
  const user = assessmentDetail("real-project");
  Object.assign(user.project, { status: "scoring", readOnly: false, owner: "乙", industry: "金融", templateType: "base" });
  const done = assessmentDetail("done");
  done.project.fixedExample = true;
  h.model.workspace = { persistence: "isolated_sqlite", template: example.template, standardSource: { version: 1 } };
  h.model.details = Object.fromEntries([example, user, done].map(d => [d.project.id, d]));
  const list = h.renderProjectList();
  assert.match(list, /<h2>评估项目<.*评估模板<\/h2>.*模板归属.*系统内置.*用此模板建项目/s);
  assert.match(list, /data-project-id="fixed\/score" data-project-tab="scoring">查看评分/);
  assert.match(list, /data-project-id="real-project" data-project-tab="scoring">继续评分/);
  assert.match(list, /data-project-id="done" data-project-tab="results">查看结果/);
  assert.deepEqual([...list.matchAll(/data-maturity-action="request-project-delete" data-project-id="([^"]+)"/g)].map(m => m[1]), ["real-project"]);
  h.model.listStatus = "active";
  h.model.listOwner = "乙";
  h.model.listIndustry = "金融";
  assert.doesNotMatch(h.renderProjectList(), /data-project-id="(fixed\/score|done)"/);
  clickMaturity(h, "clear-list-filters");
  assert.match(h.renderProjectList(), /data-project-id="fixed\/score"/);
  assert.doesNotMatch(h.renderProjectList(), /data-project-id="done"/, "clear filters changed status scope");
  let route;
  h.model.navigate = value => { route = value; };
  const target = { dataset: { maturityAction: "open-project-tab", projectId: example.project.id, projectTab: "scoring" } };
  h.handleClick({ target: { closest(selector) { return selector === "[data-maturity-action]" ? target : null; } } });
  assert.equal(route, "/workbench/maturity/fixed%2Fscore");
  assert.equal(h.model.activeTab, "scoring");
}

{
  const record = localLockedProject("reported");
  record.project.templateName = "原件模板";
  const { harness } = archiveHarness(record);
  harness.model.listSearch = "原件模板";
  const html = harness.renderProjectList();
  assert.match(html, /只读原件.*原件模板.*查看原记录/s);
  assert.doesNotMatch(html, /request-project-delete|maturity-v28-completion|继续评分|查看报告/);
}

{
  const h = maturityHarness();
  const project = assessmentDetail("report");
  const item = { id: "internal-batch", status: "success", direction: "IMPORT", exchangeType: "TEMPLATE_STRUCTURE", importedAt: "2026-12-25" };
  project.exchangeBatches = [item, { ...item, id: "other-batch", direction: "EXPORT", importedAt: "2026-12-26" }];
  h.model.details = { report: project };
  h.model.templateManagerView = "history";
  assert.match(h.renderProjectList(), /2026-12-25/);
  assert.doesNotMatch(h.renderProjectList(), /internal-batch|other-batch|2026-12-26|TEMPLATE_STRUCTURE/);
  assert.match(h.renderExchangeBatches(project), /评估模板导出.*评估模板导入/s);
  assert.doesNotMatch(h.renderExchangeBatches(project), /internal-batch|other-batch|TEMPLATE_STRUCTURE/);
  assert.doesNotMatch(h.renderReportNavigation(project), /old-receipt/);
}

{
  const h = maturityHarness();
  const project = assessmentDetail("report-priority");
  // The largest gap can rank outside the top five by composite priority.
  project.result.gapItems = [[1, 62.5], [3, 57.5], [2, 55], [1.5, 53.8], [1.25, 50.6], [3.2, 50]]
    .map(([gapIndex, priorityScore], index) => ({ capabilityCode: "C" + index, gapIndex, priorityScore }));
  for (const id of ["diagnosticInterpretation", "managementRecommendations", "executiveDecisionRecommendation", "decisionResponsibility", "decisionResources"]) {
    const field = h.REPORT_V2_FIELDS.find(row => row.id === id);
    const html = h.renderReportV2AuthoringRow(field, {}, h.reportV2Facts(project));
    assert.match(html, /系统依据<\/span><p>[^<]*改进优先级前五项：C0、C1、C2、C3、C4/, id);
    assert.doesNotMatch(html, /差距最大的五项|Top 5 差距|C5/, id);
  }
}

{
  const h = maturityHarness();
  const detail = editableAssessment("writable-next");
  Object.assign(detail.project, { revision: 4, binding: "frozen" });
  Object.assign(detail, { resultStale: false, dirty: false });
  detail.template.capabilities = [{ id: "cap" }];
  detail.template.focuses = [{ id: "focus", capabilityId: "cap" }];
  detail.template.scoreItems = ["first", "second"].map((id, sortOrder) =>
    ({ id, capabilityId: "cap", focusId: "focus", sortOrder, itemType: "SERVICE" }));
  detail.scoreEntries = detail.template.scoreItems.map(({ id }) => ({
    scoreItemId: id, elements: {}, dimensionNotes: {}, targetElements: {}, targetDimensionNotes: {},
  }));
  const entry = detail.scoreEntries[0];
  Object.assign(entry, { elements: { organization: "L3" }, dimensionNotes: { organization: "合成组织说明" },
    lastUpdateScope: "ITEM", lastUpdatedAt: "2026-12-21 14:05", l2CurrentIndividuallyAdjusted: true,
    reviewElements: { organization: "L3" }, evidenceSummary: "现场说明" });
  const control = (dataset, value) => ({ dataset: { scoreItemId: "first", ...dataset }, value });
  const controls = ["organization", "process", "tool", "data"].flatMap(key => [
    control({ scoreDimensionNote: key }, entry.dimensionNotes[key] || ""),
    control({ scoreTargetDimensionNote: key }, ""),
  ]);
  controls.push(control({ scoreField: "evidenceLevel" }, "E0"), control({ scoreText: "note" }, ""));
  const calls = [];
  h.window.sapdDataClient = { maturityProject(args) { calls.push(args); return { data: { ok: true, unchanged: true } }; } };
  Object.assign(h.model, { workspace: { persistence: "isolated_sqlite" },
    route: "/workbench/maturity/" + detail.project.id, details: { [detail.project.id]: detail },
    selectedCapabilityId: "cap", selectedFocusId: "focus", selectedScoreItemId: "first",
    selectedScoreViewId: "focus", selectedScoreViewLevel: "FOCUS",
    root: { querySelector() { return null; }, querySelectorAll(selector) {
      return selector === ".maturity-v3-score-form [data-score-item-id]" ? controls : [];
    } } });
  const before = JSON.stringify(detail.scoreEntries);
  await h.saveAndAdvanceScoreItem(detail, "first");
  assert.equal(JSON.stringify(detail.scoreEntries), before, "untouched controls must not materialize blank notes or mark a manual target");
  assert.equal(calls.length, 0, "an unchanged score should advance without another save");
  assert.equal(h.model.selectedScoreItemId, "second");
  assert.equal(h.capabilityL2SideLockState(detail, detail.template.scoreItems).target, false);
  controls[0].value = "";
  controls[1].value = "主动录入目标";
  assert.equal(h.flushScoreInspector(detail, "first"), true);
  await h.flushWrites(detail);
  assert.equal(calls.length, 1);
  const saved = calls[0].scoreEntries[0];
  assert.equal(saved.dimensionNotes.organization, "", "an intentional clear must still persist");
  assert.equal(saved.targetDimensionNotes.organization, "主动录入目标");
  assert.equal(saved.l2TargetIndividuallyAdjusted, true);
  assert.equal(saved.evidenceSummary, "现场说明");
  assert.equal(saved.elements.organization, "L3");
}

console.log("result=pass checks=85");
