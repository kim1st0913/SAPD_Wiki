#!/usr/bin/env node
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const componentPath = path.join(root, "frontend/capability-browser/components/MaturityAssessmentWorkbench.js");
const component = readFileSync(componentPath, "utf8");

function createHarness() {
  const timers = new Map();
  let nextTimer = 1;
  const storage = new Map();
  let failStorageWrites = false;
  const listeners = new Map();
  const window = {
    sapdComponents: {
      utils: {
        text: (value) => (value == null ? "" : String(value)),
        list: (value) => (Array.isArray(value) ? value : []),
        escapeHtml: (value) => String(value == null ? "" : value)
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")
          .replaceAll(">", "&gt;")
          .replaceAll('"', "&quot;"),
      },
      AppShell: { directoryPaneMetrics: { defaultWidth: 276, minWidth: 260, maxWidth: 520, handleWidth: 6 } },
    },
    localStorage: {
      getItem(key) { return storage.get(key) ?? null; },
      setItem(key, value) {
        if (failStorageWrites) {
          const error = new Error("simulated quota");
          error.name = "QuotaExceededError";
          throw error;
        }
        storage.set(key, String(value));
      },
      removeItem(key) { storage.delete(key); },
    },
    sessionStorage: {
      getItem() { return null; },
      setItem() {},
      removeItem() {},
    },
    crypto: { randomUUID: () => "l2-batch-runtime" },
    CSS: { escape: (value) => String(value) },
    requestAnimationFrame(callback) { callback(); },
    addEventListener(type, listener) { listeners.set(type, listener); },
    removeEventListener(type, listener) {
      if (listeners.get(type) === listener) listeners.delete(type);
    },
    setTimeout(callback) {
      const id = nextTimer++;
      timers.set(id, callback);
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
  };
  const document = {
    activeElement: null,
    body: { classList: { add() {}, remove() {} } },
    documentElement: { dataset: { sapdUiScale: "1" } },
    querySelector() { return null; },
    getElementById() { return null; },
    addEventListener() {},
    removeEventListener() {},
  };
  const marker = "  components.MaturityAssessmentWorkbench = {";
  assert(component.includes(marker), "component registration marker is required for the runtime harness");
  const instrumented = component.replace(marker, `  window.__maturityTest = { model, bindRoot, handleClick, handleChange, handleInput, showToast, scoringSelection, capabilityScoreItems, capabilityApplicabilityState, capabilityBatchState, renderHierarchyStatistics, renderL2Summary, renderL2ScoreBasis, renderL2ScoreFooter, commitScoreLevel, renderScoringTab, renderLevelScore, setScoringHierarchy, setScoringFocus, setScoringItem, saveAndAdvanceL2Capability, persistDetail, hydrateWorkspace, refreshCustomTemplateRubrics, moveTemplateNode, renderCapabilityHeatTable, renderHierarchyChildRow };
${marker}`);
  vm.runInNewContext(instrumented, {
    window,
    document,
    console,
    CSS: window.CSS,
    structuredClone,
    DOMException,
  }, { filename: componentPath });
  const test = window.__maturityTest;

  class Root {
    constructor() { this.listeners = new Map(); this.innerHTML = ""; this.scrollTop = 0; }
    addEventListener(type, listener) { this.listeners.set(type, listener); }
    removeEventListener(type, listener) {
      if (this.listeners.get(type) === listener) this.listeners.delete(type);
    }
    querySelector() { return null; }
    querySelectorAll() { return []; }
    dispatchEvent(event) {
      this.listeners.get(event.type)?.(event);
      return true;
    }
  }

  const rootElement = new Root();
  test.model.root = null;
  test.bindRoot(rootElement);
  return {
    ...test,
    window,
    rootElement,
    storage,
    setStorageWriteFailure(value) { failStorageWrites = Boolean(value); },
    pendingTimerCount() { return timers.size; },
    runEvent(type, target) { rootElement.dispatchEvent({ type, target, preventDefault() {}, stopPropagation() {} }); },
  };
}

function eventTarget(action, data = {}) {
  return {
    dataset: { maturityAction: action, ...data },
    closest(selector) {
      if (selector === "[data-maturity-action]") return this;
      if (selector === "[data-maturity-score-level]") return null;
      if (selector === "[data-maturity-tab]") return null;
      return null;
    },
    matches() { return false; },
  };
}

function l2DimensionTarget(capabilityId, dimension, mode, level) {
  return {
    disabled: false,
    dataset: {
      maturityL2DimensionLevel: "",
      scoreMode: mode,
      capabilityId,
      element: dimension,
      scoreLevel: level,
    },
  };
}

function l2UniformTarget(capabilityId, mode, checked) {
  return {
    checked,
    dataset: { maturityL2UniformMode: "", capabilityId, scoreMode: mode },
    matches(selector) { return selector === "[data-maturity-l2-uniform-mode]"; },
  };
}

function l2ClearTarget(capabilityId, mode, checked = true) {
  return {
    dataset: { maturityL2ClearSide: "", capabilityId, scoreMode: mode },
    disabled: !checked,
    matches(selector) { return selector === "[data-maturity-l2-clear-side]"; },
    closest(selector) { return selector === "[data-maturity-l2-clear-side]" ? this : null; },
  };
}

function sliderTarget(kind, value, ownerType = "capability") {
  const label = { textContent: "" };
  const control = {
    style: { setProperty() {} },
    querySelector() { return label; },
  };
  return {
    value: String(value),
    dataset: {
      maturityFocusBatchSlider: kind,
      maturityBatchOwner: ownerType,
      maturityMinLevel: "1",
      maturityMaxLevel: "5",
    },
    matches(selector) { return selector === "[data-maturity-focus-batch-slider]"; },
    closest(selector) { return selector === ".maturity-v9-score-slider" ? control : null; },
    setAttribute() {},
  };
}

function capabilityApplicabilityTarget(capabilityId, checked) {
  return {
    dataset: { capabilityId },
    checked,
    matches(selector) { return selector === "[data-capability-applicability-toggle]"; },
  };
}

const dimensions = ["organization", "process", "tool", "data"];
const allAt = (level) => Object.fromEntries(dimensions.map((key) => [key, level]));

function baseEntry(scoreItemId, overrides = {}) {
  return {
    scoreItemId,
    isApplicable: true,
    elements: {},
    dimensionNotes: { organization: "保留当前说明" },
    reviewElements: {},
    targetElements: {},
    targetDimensionNotes: { organization: "保留目标说明" },
    targetLevel: "",
    targetReason: "",
    targetConfirmed: false,
    evidenceLevel: "E2",
    evidenceSummary: "保留证据",
    note: "保留备注",
    naReason: "",
    status: "incomplete",
    ...overrides,
  };
}

function makeDetail(id = "l2-batch-project") {
  const categories = [{ id: "cat-1", code: "C1", name: "分类", parentId: null, included: true, sortOrder: 0 }];
  const capabilities = [
    { id: "cap-A", code: "A", name: "能力 A", description: "能力说明 A", categoryId: "cat-1", included: true, sortOrder: 0 },
    { id: "cap-B", code: "B", name: "能力 B", description: "能力说明 B", categoryId: "cat-1", included: true, sortOrder: 1 },
  ];
  const focuses = [
    { id: "focus-A-direct", code: "A.F1", name: "直接关注点", capabilityId: "cap-A", included: true, sortOrder: 0 },
    { id: "focus-A-service", code: "A.F2", name: "服务关注点", capabilityId: "cap-A", included: true, sortOrder: 1 },
    { id: "focus-B", code: "B.F1", name: "兄弟关注点", capabilityId: "cap-B", included: true, sortOrder: 0 },
  ];
  const scoreItems = [
    { id: "item-A-direct", itemType: "FOCUS", capabilityId: "cap-A", focusId: "focus-A-direct", included: true, sortOrder: 0, weight: 1 },
    { id: "item-A-service", itemType: "SERVICE", capabilityId: "cap-A", focusId: "focus-A-service", included: true, sortOrder: 1, weight: 1 },
    { id: "item-A-na", itemType: "SERVICE", capabilityId: "cap-A", focusId: "focus-A-service", included: true, sortOrder: 2, weight: 1 },
    { id: "item-B-service", itemType: "SERVICE", capabilityId: "cap-B", focusId: "focus-B", included: true, sortOrder: 0, weight: 1 },
  ];
  const detail = {
    project: { id, name: id, status: "scoring", readOnly: false, updatedAt: "2026-09-08 10:00" },
    template: { id: "template", snapshotId: "snapshot", type: "base", categories, capabilities, focuses, services: [], scoreItems },
    scoreEntries: [
      baseEntry("item-A-direct"),
      baseEntry("item-A-service", { elements: { organization: "L2" }, reviewElements: { process: "L3" } }),
      baseEntry("item-A-na", {
        isApplicable: false,
        elements: { organization: "L1" },
        reviewElements: { tool: "L2" },
        targetElements: { data: "L4" },
        targetDimensionNotes: { data: "不适用草稿目标说明" },
        targetLevel: "",
        targetReason: "不适用草稿目标理由",
        targetConfirmed: false,
        naReason: "明确不适用",
        lastUpdateScope: "LEGACY_IMPORT",
        lastUpdatedAt: "2026-09-07 09:00",
        capabilityBatchSourceId: "legacy-source",
      }),
      baseEntry("item-B-service", { elements: allAt("L2"), targetElements: allAt("L4"), targetLevel: "L4", targetConfirmed: true }),
    ],
    result: {
      capabilityResults: [{ id: "cap-A", code: "A", name: "能力 A", currentIndex: 2, currentLevel: "L2", targetIndex: 4, targetLevel: "L4", dimensionResults: { organization: 2, process: 2, tool: 2, data: 2 }, completionRate: 50, applicableItemCount: 2, completedItemCount: 0 }],
      focusResults: [
        { id: "focus-A-direct", capabilityId: "cap-A", currentIndex: 2, targetIndex: 4, currentLevel: "L2", targetLevel: "L4" },
        { id: "focus-A-service", capabilityId: "cap-A", currentIndex: 2, targetIndex: 4, currentLevel: "L2", targetLevel: "L4" },
      ],
      summary: { statisticsReady: false, completionRate: 0, notScoredCount: 2, targetBelowCurrentCount: 0 },
    },
    resultStale: true,
    dirty: false,
    calculationRevision: 0,
    locallyStored: true,
  };
  return detail;
}

function makeDirectoryOrderDetail() {
  const detail = makeDetail("l2-directory-order");
  const template = detail.template;
  template.categories = [
    { id: "cat-root", code: "AS", name: "攻击与安全", parentId: null, capabilityLevel: "L0", included: true, sortOrder: 0 },
    { id: "cat-as", code: "AS", name: "攻击安全", parentId: "cat-root", capabilityLevel: "L1", included: true, sortOrder: 0 },
    { id: "cat-in", code: "IN", name: "输入输出", parentId: "cat-root", capabilityLevel: "L1", included: true, sortOrder: 1 },
  ];
  const capAd = { ...template.capabilities[0], id: "cap-ad", code: "T-AS.AD", name: "攻击防御", categoryId: "cat-as", sortOrder: 0 };
  const capIo = { ...template.capabilities[1], id: "cap-io", code: "T-IN.IO", name: "输入输出", categoryId: "cat-in", sortOrder: 1 };
  const capAm = { ...capAd, id: "cap-am", code: "T-AS.AM", name: "攻击管理", categoryId: "cat-as", sortOrder: 2 };
  template.capabilities = [capAd, capIo, capAm];
  template.focuses = template.focuses.map((focus) => ({
    ...focus,
    capabilityId: focus.capabilityId === "cap-A" ? "cap-ad" : "cap-io",
  }));
  template.focuses.push({ id: "focus-AM", code: "AM.F1", name: "攻击管理关注点", capabilityId: "cap-am", included: true, sortOrder: 0 });
  template.scoreItems = template.scoreItems.map((item) => ({
    ...item,
    capabilityId: item.capabilityId === "cap-A" ? "cap-ad" : "cap-io",
  }));
  template.scoreItems.push({ id: "item-AM-service", itemType: "SERVICE", capabilityId: "cap-am", focusId: "focus-AM", included: true, sortOrder: 0, weight: 1 });
  detail.scoreEntries.push(baseEntry("item-AM-service"));
  return detail;
}

function addCompleteL2Rubric(detail, capabilityId = "cap-A") {
  const capability = detail.template.capabilities.find((item) => item.id === capabilityId);
  capability.rubricEntries = dimensions.flatMap((dimension) => ["L1", "L2", "L3", "L4", "L5"].map((level) => ({
    level,
    dimensionCode: dimension,
    criteria: `${level}-${dimension}`,
  })));
  return detail;
}

function useCapability(harness, detail, capabilityId = "cap-A") {
  harness.model.details = { [detail.project.id]: detail };
  harness.model.route = `/workbench/maturity/${detail.project.id}`;
  harness.model.selectedCapabilityId = capabilityId;
  harness.model.selectedFocusId = capabilityId === "cap-A" ? "focus-A-direct" : "focus-B";
  harness.model.selectedScoreItemId = capabilityId === "cap-A" ? "item-A-direct" : "item-B-service";
  harness.model.selectedScoreViewLevel = "L2";
  harness.model.selectedScoreViewId = capabilityId;
  detail.scoringLocation = {
    capabilityId,
    focusId: harness.model.selectedFocusId,
    scoreItemId: harness.model.selectedScoreItemId,
    viewLevel: "L2",
    viewId: capabilityId,
  };
  harness.model.capabilityBatchClearConfirmId = "";
  harness.model.capabilityTargetClearConfirmId = "";
  return detail;
}

function entry(detail, id) {
  return detail.scoreEntries.find((item) => item.scoreItemId === id);
}

function fire(harness, action, capabilityId = "cap-A") {
  harness.runEvent("click", eventTarget(action, { capabilityId }));
}

function setL2Draft(harness, detail, capabilityId, current, target, currentNotes = {}, targetNotes = {}, options = {}) {
  const currentDirty = options.current !== false;
  const targetDirty = options.target !== false;
  const currentNoteKeys = Object.keys(currentNotes);
  const targetNoteKeys = Object.keys(targetNotes);
  const dirty = {
    current: currentDirty,
    target: targetDirty,
    currentNotes: currentNoteKeys.length > 0,
    targetNotes: targetNoteKeys.length > 0,
    currentDimensions: currentDirty ? Object.fromEntries(dimensions.map((key) => [key, true])) : {},
    targetDimensions: targetDirty ? Object.fromEntries(dimensions.map((key) => [key, true])) : {},
    currentNoteDimensions: Object.fromEntries(currentNoteKeys.map((key) => [key, true])),
    targetNoteDimensions: Object.fromEntries(targetNoteKeys.map((key) => [key, true])),
  };
  harness.model.capabilityL2BatchDrafts = {
    ...(harness.model.capabilityL2BatchDrafts || {}),
    [`${detail.project.id}:${capabilityId}`]: { current, target, currentNotes, targetNotes },
  };
  harness.model.capabilityL2BatchDraftDirty = {
    ...(harness.model.capabilityL2BatchDraftDirty || {}),
    [`${detail.project.id}:${capabilityId}`]: dirty,
  };
}

function currentSnapshot(item) {
  return JSON.stringify({
    elements: item.elements,
    reviewElements: item.reviewElements,
    targetElements: item.targetElements,
    targetDimensionNotes: item.targetDimensionNotes,
    targetLevel: item.targetLevel,
    targetReason: item.targetReason,
    targetConfirmed: item.targetConfirmed,
    isApplicable: item.isApplicable,
    dimensionNotes: item.dimensionNotes,
    evidenceLevel: item.evidenceLevel,
    evidenceSummary: item.evidenceSummary,
    note: item.note,
    naReason: item.naReason,
  });
}

function assertJsonEqual(actual, expected, message) {
  assert.equal(JSON.stringify(actual), JSON.stringify(expected), message);
}

function renderedL2LevelButton(rendered, mode, dimension, level) {
  return rendered.match(new RegExp(`<button[^>]+data-score-mode="${mode}"[^>]+data-element="${dimension}"[^>]+data-score-level="${level}"[^>]*>`))?.[0] || "";
}

// Stale UI state must not resurrect the retired child settings on either kind of focus.
for (const [level, focus, point] of [
  ["L2", "focus-A-direct", "item-A-direct"],
  ["FOCUS", "focus-A-direct", "item-A-direct"],
  ["FOCUS", "focus-A-service", "item-A-service"],
]) {
  for (const readOnly of [false, true]) {
    const view = createHarness();
    const project = useCapability(view, makeDetail());
    Object.assign(view.model, {
      selectedScoreViewLevel: level, selectedScoreViewId: level === "L2" ? "cap-A" : focus,
      selectedFocusId: focus, selectedScoreItemId: point, focusBatchOpen: true,
    });
    Object.assign(project.project, { readOnly, status: readOnly ? "completed" : "scoring" });
    const before = JSON.stringify(project.scoreEntries);
    const html = view.renderScoringTab(project);
    assert.equal(JSON.stringify(project.scoreEntries), before);
    assert.equal(view.model.selectedScoreItemId, point);
    assert.doesNotMatch(html, /toggle-focus-batch|下级评估设置|data-maturity-focus-batch-slider/);
    if (level === "FOCUS") {
      assert.ok(html.includes(`data-score-item-id="${point}"`));
      assert.match(html, /aria-label="当前关注点摘要"/);
      assert.equal(html.includes("maturity-v4-service-tabs"), focus === "focus-A-service");
      assert.doesNotMatch(html, /data-maturity-l2-(uniform-mode|clear-side)/);
    } else if (!readOnly) {
      assert.equal((html.match(/data-capability-applicability-toggle/g) || []).length, 1);
      for (const attr of ["data-maturity-l2-uniform-mode", "data-maturity-l2-clear-side"]) {
        assert.equal(html.split(attr).length - 1, 2);
      }
    }
  }
}

const harness = createHarness();
const errorTimerCount = harness.pendingTimerCount();
harness.showToast("L2 组织维度存在冲突", "error");
assert.equal(harness.pendingTimerCount(), errorTimerCount, "error feedback must remain until dismissed instead of scheduling the short success timeout");
assert.equal(harness.model.toast, "L2 组织维度存在冲突", "error feedback must remain available for the visible alert");
harness.runEvent("click", eventTarget("dismiss-feedback"));
assert.equal(harness.model.toast, "", "error feedback must be dismissible");
const detail = useCapability(harness, makeDetail());
{
  const directory = createHarness();
  const project = useCapability(directory, makeDetail("resizable-directory"));
  const html = directory.renderScoringTab(project);
  assert.match(html, /--maturity-score-directory-width:276px/);
  assert.match(html, /aria-valuemin="260" aria-valuemax="520" aria-valuenow="276"/);
  fire(directory, "toggle-score-directory");
  assert.match(directory.renderScoringTab(project), /maturity-v4-scoring-shell is-directory-collapsed/);
  fire(directory, "toggle-score-directory");
  const restored = directory.renderScoringTab(project);
  assert.doesNotMatch(restored, /maturity-v4-scoring-shell is-directory-collapsed/);
  assert.match(restored, /aria-valuenow="276"/);
}
const capabilityItems = harness.capabilityScoreItems(detail, "cap-A");
assertJsonEqual(capabilityItems.map((item) => item.id), ["item-A-direct", "item-A-service", "item-A-na"], "L2 batch must include FOCUS and SERVICE items but exclude sibling L2");
const initialNaSnapshot = currentSnapshot(entry(detail, "item-A-na"));
const initialNaMetadata = {
  status: entry(detail, "item-A-na").status,
  lastUpdateScope: entry(detail, "item-A-na").lastUpdateScope,
  lastUpdatedAt: entry(detail, "item-A-na").lastUpdatedAt,
  capabilityBatchSourceId: entry(detail, "item-A-na").capabilityBatchSourceId,
};

const rendered = harness.renderHierarchyStatistics(detail, harness.scoringSelection(detail), false);
assert.doesNotMatch(rendered, /data-maturity-action="toggle-capability-batch"/, "L2 hierarchy must remove the legacy head-card unified-settings toggle");
assert.equal(harness.model.capabilityBatchOpen, false, "L2 unified settings must start collapsed");
assert.match(rendered, /maturity-v3-l2-summary/, "L2 hierarchy must reuse the resident capability summary strip");
assert.match(rendered, /maturity-v18-l2-content-grid/, "L2 hierarchy must keep the full-width statistics surface");
assert.match(rendered, /maturity-v4-focus-context/, "L2 statistics must reuse the FOCUS head-card shell");
assert.match(rendered, /maturity-v18-focus-heading/, "L2 head card must render the selected capability identity");
assert.match(rendered, /能力说明 A/, "L2 statistics must render the selected capability description text");
assert.equal((rendered.match(/data-capability-applicability-toggle/g) || []).length, 1, "L2 hierarchy must expose one applicability control in the head card");
assert.doesNotMatch(rendered, /maturity-v34-l2-batch-disclosure|<details\b/, "L2 basis must not render a legacy disclosure panel");
const analysisPosition = rendered.indexOf("maturity-v18-l2-analysis");
const basisPosition = rendered.indexOf("maturity-v34-l2-score-basis");
const batchPosition = rendered.indexOf("maturity-v33-focus-batch");
assert.ok(analysisPosition >= 0 && basisPosition > analysisPosition && batchPosition < 0, "L2 statistics and score basis must render while unified settings remain collapsed");
assert.doesNotMatch(rendered, /V1\.6 L2 四维评分依据|现状 \/ 目标逐维带入草稿|当前四维输入只作草稿/, "L2 hierarchy must remove implementation-oriented basis guidance headers");
assert.match(rendered, /maturity-v34-l2-dimension-grid/, "L2 hierarchy must render the compact four-dimension basis grid");
assert.match(rendered, /不适用项不会进入评分、聚合或完成率分母。/, "L2 hierarchy must reuse the resident score-footer applicability rule");
assert.match(rendered, /data-maturity-action="next-l2-capability"/, "L2 hierarchy must expose the resident save-and-next action");
assert.match(rendered, /保存并转到下一项/, "L2 hierarchy must label the save-and-next action consistently with evaluation points");
assert.equal((rendered.match(/role="radiogroup"/g) || []).length, 8, "L2 hierarchy must render current and target groups for all four dimensions");
assert.equal((rendered.match(/data-maturity-l2-dimension-level/g) || []).length, 40, "L2 hierarchy must render five levels for each current/target dimension group");
assert.match(rendered, /data-maturity-l2-dimension-note="current"/, "L2 hierarchy must render per-dimension current explanation inputs");
assert.match(rendered, /data-maturity-l2-dimension-note="target"/, "L2 hierarchy must render per-dimension target explanation inputs");
assert.match(rendered, /maturity-v15-score-feedback/, "L2 hierarchy must render the selected dimension's V1.6 basis inline");
assert.doesNotMatch(rendered, /该等级完整评分依据（原文）/, "L2 basis must not render a redundant original-text label");
assert.doesNotMatch(rendered, /data-maturity-l2-score-level|data-maturity-l2-batch-note|maturity-v34-l2-score-panel|maturity-v34-l2-rubric-text/, "L2 basis must not retain the old single-level draft UI");
assert.doesNotMatch(rendered, /data-maturity-focus-batch-slider=/, "L2 hierarchy must not duplicate the legacy sliders");
assert.equal((rendered.match(/data-maturity-l2-uniform-mode/g) || []).length, 2, "L2 basis must expose independent current and target uniform-setting checkboxes");
assert.equal((rendered.match(/data-maturity-l2-clear-side/g) || []).length, 2, "L2 basis must expose independent current and target clear buttons");
assert.equal((rendered.match(/<button[^>]+data-maturity-l2-clear-side/g) || []).length, 2, "L2 basis clear controls must use the resident button treatment");
assert.doesNotMatch(rendered, /data-maturity-action="toggle-focus-batch"|下级评估设置/, "FOCUS must not expose a child unified-settings entry");
assert.match(harness.renderLevelScore("L2", null), /<b>—<\/b>/, "an unscored maturity index must render as an em dash");
assert.match(harness.renderLevelScore("L2", 0), /<b>0\.00<\/b>/, "a valid zero maturity index must remain numeric");
const draftBeforeDimensionClick = currentSnapshot(entry(detail, "item-A-service"));
harness.commitScoreLevel(detail, l2DimensionTarget("cap-A", "process", "current", "L4"));
assert.equal(harness.model.capabilityL2BatchDrafts[`${detail.project.id}:cap-A`].current.process, "L4", "L2 dimension click must update only the current draft");
assert.equal(currentSnapshot(entry(detail, "item-A-service")), draftBeforeDimensionClick, "L2 dimension draft click must not write child scoreEntries");
const pendingFooter = harness.renderL2ScoreFooter(detail, detail.template.capabilities[0]);
assert.match(pendingFooter, /未应用到下级/, "an edited L2 draft must show the unapplied state until save or uniform apply");

const completeSideDetail = makeDetail("l2-complete-side");
useCapability(harness, completeSideDetail, "cap-A");
setL2Draft(harness, completeSideDetail, "cap-A", allAt("L3"), allAt("L4"));
harness.commitScoreLevel(completeSideDetail, l2DimensionTarget("cap-A", "process", "current", "L4"));
const completeSideDraft = JSON.parse(JSON.stringify(harness.model.capabilityL2BatchDrafts[`${completeSideDetail.project.id}:cap-A`]));
assert.notEqual(completeSideDraft.current.organization, entry(completeSideDetail, "item-A-service").elements.organization, "the unclicked current dimension must differ from the child baseline for this regression");
harness.saveAndAdvanceL2Capability(completeSideDetail, "cap-A");
assert.equal(harness.model.selectedScoreViewId, "cap-B", "editing one current dimension must still save and advance");
assertJsonEqual(entry(completeSideDetail, "item-A-service").elements, completeSideDraft.current, "editing one current dimension must inherit the complete current four-dimension side");

const singleBlank = useCapability(harness, makeDetail("one-explicit-dimension"));
singleBlank.scoreEntries.forEach((row) => {
  row.elements = {}; row.reviewElements = {}; row.targetElements = {}; row.targetLevel = "";
});
harness.commitScoreLevel(singleBlank, l2DimensionTarget("cap-A", "organization", "current", "L2"));
harness.saveAndAdvanceL2Capability(singleBlank, "cap-A");
for (const id of ["item-A-service", "item-A-direct"]) {
  assertJsonEqual(entry(singleBlank, id).elements, { organization: "L2" }, "single selection never fills other dimensions");
  assertJsonEqual(entry(singleBlank, id).targetElements, {}, "single selection never fills target");
}
useCapability(harness, singleBlank);
const oldLocation = JSON.stringify(singleBlank.scoringLocation);
harness.model.selectedCapabilityId = "missing";
assert.equal(harness.scoringSelection(singleBlank).scoreItem, null);
assert.equal(JSON.stringify(singleBlank.scoringLocation), oldLocation, "invalid target preserves position");
const uniformDetail = makeDetail("l2-uniform");
const uniformNaBefore = currentSnapshot(entry(uniformDetail, "item-A-na"));
uniformDetail.scoreEntries.filter((item) => ["item-A-direct", "item-A-service"].includes(item.scoreItemId)).forEach((item) => {
  item.elements = {};
  item.reviewElements = {};
  item.targetElements = {};
  item.targetDimensionNotes = {};
  item.targetLevel = "";
  item.targetReason = "";
  item.targetConfirmed = false;
});
useCapability(harness, uniformDetail, "cap-A");
harness.runEvent("change", l2UniformTarget("cap-A", "current", true));
harness.commitScoreLevel(uniformDetail, l2DimensionTarget("cap-A", "organization", "current", "L3"));
harness.runEvent("change", l2UniformTarget("cap-A", "target", true));
harness.commitScoreLevel(uniformDetail, l2DimensionTarget("cap-A", "organization", "target", "L3"));
harness.saveAndAdvanceL2Capability(uniformDetail, "cap-A");
assertJsonEqual(entry(uniformDetail, "item-A-direct").elements, allAt("L3"), "uniform current setting must apply L3 to every applicable child dimension");
assertJsonEqual(entry(uniformDetail, "item-A-service").elements, allAt("L3"), "uniform current setting must include direct and service children");
assert.equal(currentSnapshot(entry(uniformDetail, "item-A-na")), uniformNaBefore, "uniform current apply must preserve N/A entry data");
assertJsonEqual(entry(uniformDetail, "item-A-direct").targetElements, allAt("L3"), "uniform target setting must apply L3 to every applicable child dimension");
assertJsonEqual(entry(uniformDetail, "item-A-service").targetElements, allAt("L3"), "uniform target setting must include direct and service children");
assert.equal(currentSnapshot(entry(uniformDetail, "item-A-na")), uniformNaBefore, "uniform target apply must preserve N/A entry data");

const pendingCurrentDetail = addCompleteL2Rubric(makeDetail("l2-pending-current-overrides-old"));
pendingCurrentDetail.scoreEntries.filter((item) => ["item-A-direct", "item-A-service"].includes(item.scoreItemId)).forEach((item) => {
  item.elements = allAt("L4");
  item.reviewElements = {};
  item.targetElements = allAt("L5");
  item.targetLevel = "L5";
  item.targetConfirmed = true;
});
useCapability(harness, pendingCurrentDetail, "cap-A");
setL2Draft(harness, pendingCurrentDetail, "cap-A", allAt("L2"), allAt("L5"), {}, {}, { current: true, target: false });
harness.runEvent("change", l2UniformTarget("cap-A", "target", true));
const pendingCurrentRendered = harness.renderHierarchyStatistics(pendingCurrentDetail, harness.scoringSelection(pendingCurrentDetail), false);
const pendingTargetL3Button = renderedL2LevelButton(pendingCurrentRendered, "target", "organization", "L3");
assert.ok(pendingTargetL3Button && !pendingTargetL3Button.includes("disabled"), "a pending full L2 current side must lower the target floor below an old child L4");
harness.commitScoreLevel(pendingCurrentDetail, l2DimensionTarget("cap-A", "organization", "target", "L3"));
harness.saveAndAdvanceL2Capability(pendingCurrentDetail, "cap-A");
assertJsonEqual(entry(pendingCurrentDetail, "item-A-direct").elements, allAt("L2"), "pending L2 current L2 must replace the old child L4 on save");
assertJsonEqual(entry(pendingCurrentDetail, "item-A-direct").targetElements, allAt("L3"), "target L3 must be selectable after the pending current override");

const targetOnlyLowerDetail = addCompleteL2Rubric(makeDetail("l2-target-only-lower"));
targetOnlyLowerDetail.scoreEntries.filter((item) => ["item-A-direct", "item-A-service"].includes(item.scoreItemId)).forEach((item) => {
  item.elements = allAt("L4");
  item.reviewElements = {};
  item.targetElements = allAt("L5");
  item.targetLevel = "L5";
  item.targetConfirmed = true;
});
useCapability(harness, targetOnlyLowerDetail, "cap-A");
setL2Draft(harness, targetOnlyLowerDetail, "cap-A", allAt("L4"), allAt("L3"), {}, {}, { current: false, target: true });
harness.runEvent("change", l2UniformTarget("cap-A", "target", true));
const targetOnlyLowerRendered = harness.renderHierarchyStatistics(targetOnlyLowerDetail, harness.scoringSelection(targetOnlyLowerDetail), false);
const blockedTargetL3Button = renderedL2LevelButton(targetOnlyLowerRendered, "target", "organization", "L3");
assert.match(blockedTargetL3Button, /disabled/, "a target-only L3 edit must remain blocked by the retained child current L4");
harness.commitScoreLevel(targetOnlyLowerDetail, l2DimensionTarget("cap-A", "organization", "target", "L3"));
assert.match(harness.model.l2ValidationError?.message || "", /目标不能低于现状/, "target-only lowering must keep the target>=current validation");
assert.equal(harness.model.selectedScoreViewId, "cap-A", "a rejected target-only lowering must not advance the L2 directory");

const currentOnlyHigherDetail = addCompleteL2Rubric(makeDetail("l2-current-only-higher"));
currentOnlyHigherDetail.scoreEntries.filter((item) => ["item-A-direct", "item-A-service"].includes(item.scoreItemId)).forEach((item) => {
  item.elements = allAt("L2");
  item.reviewElements = {};
  item.targetElements = allAt("L3");
  item.targetLevel = "L3";
  item.targetConfirmed = true;
});
useCapability(harness, currentOnlyHigherDetail, "cap-A");
setL2Draft(harness, currentOnlyHigherDetail, "cap-A", allAt("L4"), allAt("L3"), {}, {}, { current: true, target: false });
harness.runEvent("change", l2UniformTarget("cap-A", "current", true));
const currentOnlyHigherRendered = harness.renderHierarchyStatistics(currentOnlyHigherDetail, harness.scoringSelection(currentOnlyHigherDetail), false);
const blockedCurrentL4Button = renderedL2LevelButton(currentOnlyHigherRendered, "current", "organization", "L4");
assert.match(blockedCurrentL4Button, /disabled/, "a current-only L4 edit must remain blocked by the retained target L3");
dimensions.forEach((dimension) => {
  const button = renderedL2LevelButton(currentOnlyHigherRendered, "current", dimension, "L4");
  assert.match(button, /disabled/, `uniform current L4 must be blocked by the lowest final target in ${dimension}`);
});
harness.commitScoreLevel(currentOnlyHigherDetail, l2DimensionTarget("cap-A", "organization", "current", "L4"));
assert.match(harness.model.l2ValidationError?.message || "", /现状不能高于目标/, "current-only raising must keep the reverse current<=target validation");

const crossDimensionDetail = addCompleteL2Rubric(makeDetail("l2-cross-dimension-boundary"));
crossDimensionDetail.scoreEntries.filter((item) => ["item-A-direct", "item-A-service"].includes(item.scoreItemId)).forEach((item) => {
  item.elements = allAt("L4");
  item.reviewElements = {};
  item.targetElements = allAt("L5");
  item.targetLevel = "L5";
  item.targetConfirmed = true;
});
const crossDimensionCurrent = { organization: "L3", process: "L3", tool: "L4", data: "L4" };
useCapability(harness, crossDimensionDetail, "cap-A");
setL2Draft(harness, crossDimensionDetail, "cap-A", crossDimensionCurrent, allAt("L5"));
harness.runEvent("change", l2UniformTarget("cap-A", "target", true));
const crossDimensionRendered = harness.renderHierarchyStatistics(crossDimensionDetail, harness.scoringSelection(crossDimensionDetail), false);
dimensions.forEach((dimension) => {
  const button = renderedL2LevelButton(crossDimensionRendered, "target", dimension, "L3");
  assert.match(button, /disabled/, `uniform target L3 must be blocked by the highest final current in ${dimension}`);
});
harness.commitScoreLevel(crossDimensionDetail, l2DimensionTarget("cap-A", "organization", "target", "L3"));
assert.match(harness.model.l2ValidationError?.message || "", /目标不能低于现状/, "uniform target must respect the highest final current dimension");
harness.commitScoreLevel(crossDimensionDetail, l2DimensionTarget("cap-A", "organization", "target", "L5"));
harness.saveAndAdvanceL2Capability(crossDimensionDetail, "cap-A");
assertJsonEqual(entry(crossDimensionDetail, "item-A-direct").elements, crossDimensionCurrent, "split current 3/3/4/4 must inherit as a complete side");
assertJsonEqual(entry(crossDimensionDetail, "item-A-direct").targetElements, allAt("L5"), "split current 3/3/4/4 with target L5 must save successfully");

const aggregateEchoDetail = addCompleteL2Rubric(makeDetail("l2-aggregate-echo"));
aggregateEchoDetail.scoreEntries.filter((item) => ["item-A-direct", "item-A-service"].includes(item.scoreItemId)).forEach((item, index) => {
  item.elements = index === 0
    ? { organization: "L2", process: "L3", tool: "L4", data: "L3" }
    : { organization: "L4", process: "L3", tool: "L2", data: "L4" };
  item.reviewElements = {};
  item.targetElements = index === 0
    ? { organization: "L4", process: "L4", tool: "L4", data: "L4" }
    : { organization: "L4", process: "L3", tool: "L4", data: "L5" };
  item.targetLevel = "L4";
  item.targetConfirmed = true;
});
aggregateEchoDetail.resultStale = false;
aggregateEchoDetail.result.capabilityResults[0].dimensionResults = { organization: 2.70, process: 3.00, tool: 3.10, data: 3.60 };
aggregateEchoDetail.result.capabilityResults[0].targetDimensionResults = { organization: 4.00, process: 3.60, tool: 4.20, data: 4.70 };
useCapability(harness, aggregateEchoDetail, "cap-A");
const aggregateEchoBefore = currentSnapshot(entry(aggregateEchoDetail, "item-A-direct"));
const aggregateEchoRendered = harness.renderHierarchyStatistics(aggregateEchoDetail, harness.scoringSelection(aggregateEchoDetail), false);
const aggregateEchoExpected = {
  current: { organization: "L3", process: "L3", tool: "L3", data: "L4" },
  target: { organization: "L4", process: "L4", tool: "L4", data: "L5" },
};
Object.entries(aggregateEchoExpected).forEach(([mode, expected]) => {
  Object.entries(expected).forEach(([dimension, level]) => {
    const button = renderedL2LevelButton(aggregateEchoRendered, mode, dimension, level);
    assert.match(button, /aria-checked="true"/, `L2 ${mode} ${dimension} must echo the existing aggregate level ${level}`);
  });
});
assert.equal(harness.model.capabilityL2BatchDraftDirty?.["l2-aggregate-echo:cap-A"], undefined, "aggregate echo must not create a dirty L2 draft");
harness.saveAndAdvanceL2Capability(aggregateEchoDetail, "cap-A");
assert.equal(currentSnapshot(entry(aggregateEchoDetail, "item-A-direct")), aggregateEchoBefore, "display-only aggregate echo must not overwrite child score entries on save/navigation");
useCapability(harness, aggregateEchoDetail, "cap-A");
const aggregateEchoAfterReturn = harness.renderHierarchyStatistics(aggregateEchoDetail, harness.scoringSelection(aggregateEchoDetail), false);
assert.match(renderedL2LevelButton(aggregateEchoAfterReturn, "current", "data", "L4"), /aria-checked="true"/, "aggregate echo must survive L2 return without becoming a draft");

const nullAggregateDetail = addCompleteL2Rubric(makeDetail("l2-null-aggregate"));
nullAggregateDetail.scoreEntries.filter((item) => ["item-A-direct", "item-A-service"].includes(item.scoreItemId)).forEach((item, index) => {
  item.elements = allAt(index === 0 ? "L2" : "L3");
  item.reviewElements = {};
  item.targetElements = allAt(index === 0 ? "L4" : "L5");
  item.targetLevel = "L4";
  item.targetConfirmed = true;
});
nullAggregateDetail.resultStale = false;
nullAggregateDetail.result.capabilityResults[0].dimensionResults = { organization: null, process: "", tool: null, data: null };
nullAggregateDetail.result.capabilityResults[0].targetDimensionResults = { organization: null, process: "", tool: null, data: null };
useCapability(harness, nullAggregateDetail, "cap-A");
const nullAggregateRendered = harness.renderHierarchyStatistics(nullAggregateDetail, harness.scoringSelection(nullAggregateDetail), false);
dimensions.forEach((dimension) => {
  assert.doesNotMatch(renderedL2LevelButton(nullAggregateRendered, "current", dimension, "L1"), /aria-checked="true"/, `current ${dimension} null aggregate must not echo L1`);
  assert.doesNotMatch(renderedL2LevelButton(nullAggregateRendered, "target", dimension, "L1"), /aria-checked="true"/, `target ${dimension} empty aggregate must not echo L1`);
});

const splitCurrent = { organization: "L3", process: "L4", tool: "L3", data: "L2" };
const splitTarget = { organization: "L4", process: "L4", tool: "L5", data: "L3" };
const splitDetail = makeDetail("l2-split");
const splitNaBefore = currentSnapshot(entry(splitDetail, "item-A-na"));
const splitSiblingBefore = currentSnapshot(entry(splitDetail, "item-B-service"));
useCapability(harness, splitDetail, "cap-A");
setL2Draft(harness, splitDetail, "cap-A", splitCurrent, splitTarget, {
  organization: "当前组织说明",
  process: "当前流程说明",
  tool: "当前工具说明",
  data: "当前数据说明",
}, {
  organization: "目标组织说明",
  process: "目标流程说明",
  tool: "目标工具说明",
  data: "目标数据说明",
});
harness.saveAndAdvanceL2Capability(splitDetail, "cap-A");
assert.equal(harness.model.selectedScoreViewId, "cap-B", "saving split L2 dimensions must advance to the next capability");
assertJsonEqual(entry(splitDetail, "item-A-direct").elements, splitCurrent, "split current 3/4/3/2 must inherit per dimension");
assertJsonEqual(entry(splitDetail, "item-A-service").elements, splitCurrent, "split current must inherit to every applicable child");
assertJsonEqual(entry(splitDetail, "item-A-direct").targetElements, splitTarget, "split target must inherit independently per dimension");
assertJsonEqual(entry(splitDetail, "item-A-direct").dimensionNotes, {
  organization: "当前组织说明",
  process: "当前流程说明",
  tool: "当前工具说明",
  data: "当前数据说明",
}, "split current notes must inherit with current dimensions");
assertJsonEqual(entry(splitDetail, "item-A-direct").targetDimensionNotes, {
  organization: "目标组织说明",
  process: "目标流程说明",
  tool: "目标工具说明",
  data: "目标数据说明",
}, "split target notes must inherit with target dimensions");
assert.equal(currentSnapshot(entry(splitDetail, "item-A-na")), splitNaBefore, "split save must preserve N/A entry data");
assert.equal(currentSnapshot(entry(splitDetail, "item-B-service")), splitSiblingBefore, "split save must not touch sibling L2 capability");
const splitPersisted = JSON.parse(harness.storage.get("sapd-wiki-maturity-controlled-demo-v2.1"));
assertJsonEqual(splitPersisted.projects[splitDetail.project.id].scoreEntries, splitDetail.scoreEntries, "split save must persist through the existing local scoreEntries path");
assert.equal(splitPersisted.projects[splitDetail.project.id].scoringLocation.viewId, "cap-B", "split save must persist the existing next-capability location");

const childBeforeEdit = currentSnapshot(entry(splitDetail, "item-A-direct"));
harness.setScoringHierarchy(splitDetail, "L2", "cap-A");
harness.runEvent("change", {
  value: "L3",
  dataset: { scoreItemId: "item-A-service", scoreDimension: "data" },
  matches(selector) { return selector === "[data-score-dimension]"; },
});
assert.equal(entry(splitDetail, "item-A-service").elements.data, "L3", "an applicable child can be edited independently after L2 inheritance");
assert.equal(currentSnapshot(entry(splitDetail, "item-A-direct")), childBeforeEdit, "editing one child must not change its sibling child");
const lockedRendered = harness.renderHierarchyStatistics(splitDetail, harness.scoringSelection(splitDetail), false);
assert.match(lockedRendered, /maturity-v33-score-lane is-current is-locked/, "an independently edited child must lock the matching L2 current side");
assert.match(lockedRendered, /已锁定：下级存在单独调整/, "the L2 locked side must explain why it cannot be edited");
harness.runEvent("change", l2UniformTarget("cap-A", "current", true));
const unlockedRendered = harness.renderHierarchyStatistics(splitDetail, harness.scoringSelection(splitDetail), false);
assert.doesNotMatch(unlockedRendered, /maturity-v33-score-lane is-current is-locked/, "explicit current uniform mode must unlock the L2 current side");
// Clearing current must not erase a legacy ITEM marker that is the only
// evidence of an independently adjusted target side.
const legacyTargetEntry = entry(splitDetail, "item-A-direct");
legacyTargetEntry.lastUpdateScope = "ITEM";
delete legacyTargetEntry.l2TargetIndividuallyAdjusted;
harness.runEvent("click", l2ClearTarget("cap-A", "current"));
assert.equal(entry(splitDetail, "item-A-direct").elements.organization, undefined, "clearing current from L2 must clear the applicable child's current side");
assert.equal(entry(splitDetail, "item-A-direct").targetElements.organization, splitTarget.organization, "clearing current from L2 must preserve the target side");
const targetLockAfterCurrentClear = harness.renderHierarchyStatistics(splitDetail, harness.scoringSelection(splitDetail), false);
assert.match(targetLockAfterCurrentClear, /maturity-v33-score-lane is-target is-locked/, "clearing current must preserve an independently adjusted target lock");
harness.runEvent("click", l2ClearTarget("cap-A", "target"));
assert.equal(entry(splitDetail, "item-A-direct").targetElements.organization, undefined, "clearing target from L2 must clear the applicable child's target side");
assert.equal(entry(splitDetail, "item-A-direct").elements.organization, undefined, "clearing target from L2 must preserve the already-cleared current side");

const reverseClearDetail = makeDetail("l2-clear-target-preserves-current");
reverseClearDetail.scoreEntries.filter((item) => ["item-A-direct", "item-A-service"].includes(item.scoreItemId)).forEach((item) => {
  item.elements = allAt("L3");
  item.targetElements = allAt("L4");
  item.lastUpdateScope = "ITEM";
  delete item.l2CurrentIndividuallyAdjusted;
});
useCapability(harness, reverseClearDetail, "cap-A");
harness.runEvent("click", l2ClearTarget("cap-A", "target"));
const currentLockAfterTargetClear = harness.renderHierarchyStatistics(reverseClearDetail, harness.scoringSelection(reverseClearDetail), false);
assert.match(currentLockAfterTargetClear, /maturity-v33-score-lane is-current is-locked/, "clearing target must preserve an independently adjusted current lock");

const targetOnlyDetail = makeDetail("l2-target-only");
targetOnlyDetail.scoreEntries.filter((item) => ["item-A-direct", "item-A-service"].includes(item.scoreItemId)).forEach((item) => {
  item.elements = allAt("L2");
  item.targetElements = allAt("L3");
});
useCapability(harness, targetOnlyDetail, "cap-A");
const currentBeforeTargetOnly = JSON.stringify(entry(targetOnlyDetail, "item-A-direct").elements);
setL2Draft(harness, targetOnlyDetail, "cap-A", allAt("L4"), allAt("L4"), {}, {}, { current: false, target: true });
harness.saveAndAdvanceL2Capability(targetOnlyDetail, "cap-A");
assert.equal(harness.model.selectedScoreViewId, "cap-B", "target-only L2 save must advance");
assert.equal(JSON.stringify(entry(targetOnlyDetail, "item-A-direct").elements), currentBeforeTargetOnly, "target-only save must preserve current dimensions");
assertJsonEqual(entry(targetOnlyDetail, "item-A-direct").targetElements, allAt("L4"), "target-only save must update target dimensions only");

const invalidDetail = makeDetail("l2-invalid-range");
useCapability(harness, invalidDetail, "cap-A");
setL2Draft(harness, invalidDetail, "cap-A", allAt("L4"), allAt("L3"));
const invalidBefore = currentSnapshot(entry(invalidDetail, "item-A-direct"));
harness.saveAndAdvanceL2Capability(invalidDetail, "cap-A");
assert.equal(harness.model.selectedScoreViewId, "cap-A", "target below current must block L2 save-and-next");
assert.equal(currentSnapshot(entry(invalidDetail, "item-A-direct")), invalidBefore, "invalid target/current draft must not partially write children");
const invalidRendered = harness.renderHierarchyStatistics(invalidDetail, harness.scoringSelection(invalidDetail), false);
assert.match(invalidRendered, /当前 L2 评分存在冲突/, "an invalid L2 save must render an inline visible conflict notice");
assert.match(invalidRendered, /现状 L4/, "the L2 conflict notice must include the conflicting current level");
assert.match(invalidRendered, /目标 L3/, "the L2 conflict notice must include the conflicting target level");

const staleDraftDetail = makeDetail("l2-stale-draft");
staleDraftDetail.scoreEntries.filter((item) => ["item-A-direct", "item-A-service"].includes(item.scoreItemId)).forEach((item) => {
  item.elements = allAt("L4");
  item.targetElements = allAt("L3");
});
useCapability(harness, staleDraftDetail, "cap-A");
const staleDraftKey = `${staleDraftDetail.project.id}:cap-A`;
harness.model.capabilityL2BatchDrafts[staleDraftKey] = { current: allAt("L4"), target: allAt("L5"), currentNotes: {}, targetNotes: {} };
harness.model.capabilityL2BatchDraftDirty[staleDraftKey] = { current: false, target: false, currentDimensions: {}, targetDimensions: {}, currentNoteDimensions: {}, targetNoteDimensions: {} };
harness.saveAndAdvanceL2Capability(staleDraftDetail, "cap-A");
assert.equal(harness.model.selectedScoreViewId, "cap-A", "a stale clean L2 draft must not bypass the child current/target conflict");
assert.match(harness.model.l2ValidationError?.message || "", /现状 L4.*目标 L3/, "stale L2 draft validation must use the persisted child values and report both sides");

const failureDetail = makeDetail("l2-save-failure");
useCapability(harness, failureDetail, "cap-A");
setL2Draft(harness, failureDetail, "cap-A", splitCurrent, splitTarget);
const failureBefore = currentSnapshot(entry(failureDetail, "item-A-direct"));
harness.setStorageWriteFailure(true);
harness.saveAndAdvanceL2Capability(failureDetail, "cap-A");
assert.equal(harness.model.selectedScoreViewId, "cap-A", "a failed L2 save must not navigate");
assert.equal(failureDetail.localSaveState, "error", "a failed L2 save must expose the existing save-error state");
assert.equal(currentSnapshot(entry(failureDetail, "item-A-direct")), failureBefore, "a failed L2 save must roll back child writes for retry");
assert.equal(harness.model.capabilityL2BatchDrafts[`${failureDetail.project.id}:cap-A`].current.process, "L4", "a failed L2 save must retain retry input");
harness.setStorageWriteFailure(false);
harness.saveAndAdvanceL2Capability(failureDetail, "cap-A");
assert.equal(harness.model.selectedScoreViewId, "cap-B", "a retried L2 save must advance after persistence succeeds");
assertJsonEqual(entry(failureDetail, "item-A-direct").elements, splitCurrent, "a retried L2 save must apply the retained current draft");

const allNaDetail = makeDetail("l2-all-na");
allNaDetail.scoreEntries.filter((item) => item.scoreItemId.startsWith("item-A-")).forEach((item) => { item.isApplicable = false; });
useCapability(harness, allNaDetail);
const allNaState = harness.capabilityBatchState(allNaDetail, harness.capabilityScoreItems(allNaDetail, "cap-A"));
assert.equal(allNaState.current.canApply, false, "an all-inapplicable L2 must not offer a unified write");
assert.equal(allNaState.current.canClear, false, "an all-inapplicable L2 must not offer a current clear action");
assert.equal(allNaState.target.canClear, false, "an all-inapplicable L2 must not offer a target clear action");
const allNaBefore = currentSnapshot(entry(allNaDetail, "item-A-na"));
fire(harness, "request-clear-capability-scores");
fire(harness, "confirm-clear-capability-scores");
assert.equal(currentSnapshot(entry(allNaDetail, "item-A-na")), allNaBefore, "all-inapplicable current clear must preserve N/A data");
fire(harness, "request-clear-capability-targets");
fire(harness, "confirm-clear-capability-targets");
assert.equal(currentSnapshot(entry(allNaDetail, "item-A-na")), allNaBefore, "all-inapplicable target clear must preserve N/A data");

const readOnlyDetail = makeDetail("l2-readonly");
readOnlyDetail.project.readOnly = true;
useCapability(harness, readOnlyDetail);
const readOnlyBefore = JSON.stringify(readOnlyDetail.scoreEntries);
fire(harness, "apply-capability-batch-level");
assert.equal(JSON.stringify(readOnlyDetail.scoreEntries), readOnlyBefore, "read-only L2 projects must not accept unified writes");

const siblingDetail = makeDetail("l2-sibling");
useCapability(harness, siblingDetail, "cap-A");
harness.setScoringHierarchy(siblingDetail, "L2", "cap-B");
const siblingRendered = harness.renderHierarchyStatistics(siblingDetail, harness.scoringSelection(siblingDetail), false);
assert.match(siblingRendered, /data-capability-id="cap-B"/, "changing L2 selection must keep the resident controls bound to the selected capability");
assert.doesNotMatch(siblingRendered, /data-capability-id="cap-A"/, "resident L2 controls must not retain a stale capability target");
const capABefore = currentSnapshot(entry(siblingDetail, "item-A-direct"));
fire(harness, "confirm-clear-capability-scores", "cap-A");
assert.equal(currentSnapshot(entry(siblingDetail, "item-A-direct")), capABefore, "a capability clear must revalidate the selected L2 identity");

const focusDetail = makeDetail("focus-regression");
focusDetail.scoreEntries = [
  baseEntry("item-A-direct"),
  baseEntry("item-A-service"),
  baseEntry("item-A-na", { isApplicable: false }),
];
useCapability(harness, focusDetail, "cap-A");
harness.model.selectedScoreViewLevel = "FOCUS";
harness.model.selectedScoreViewId = "focus-A-service";
harness.model.selectedFocusId = "focus-A-service";
harness.model.focusBatchLevel = "L2";
harness.runEvent("click", eventTarget("apply-focus-batch-level", { focusId: "focus-A-service" }));
assertJsonEqual(entry(focusDetail, "item-A-service").elements, allAt("L2"), "existing FOCUS batch apply must keep working");
assertJsonEqual(entry(focusDetail, "item-A-direct").elements, {}, "existing FOCUS batch must not include direct FOCUS rows");

const applicabilityDetail = makeDetail("l2-applicability");
useCapability(harness, applicabilityDetail, "cap-A");
const capabilitySummary = harness.renderL2Summary(
  applicabilityDetail.template.capabilities[0],
  applicabilityDetail.result.capabilityResults[0],
  false,
  applicabilityDetail,
);
assert.match(capabilitySummary, /data-capability-applicability-toggle/, "L2 summary must expose one capability applicability control");
assert.match(capabilitySummary, /data-capability-id="cap-A"/, "L2 applicability control must carry the selected capability ID");
assert.match(capabilitySummary, /data-maturity-l2-applicability-state="mixed"/, "mixed descendants must expose mixed applicability state");
assert.match(capabilitySummary, />部分适用<\/strong>/, "mixed descendants must show the partial-applicability badge");
const preservedByToggle = ["item-A-direct", "item-A-service", "item-A-na"].map((id) => {
  const item = entry(applicabilityDetail, id);
  return { id, elements: item.elements, reviewElements: item.reviewElements, targetElements: item.targetElements, targetDimensionNotes: item.targetDimensionNotes, evidenceLevel: item.evidenceLevel, evidenceSummary: item.evidenceSummary, note: item.note };
});
const siblingApplicabilityBefore = entry(applicabilityDetail, "item-B-service").isApplicable;
harness.runEvent("change", capabilityApplicabilityTarget("cap-A", false));
assert.equal(harness.capabilityApplicabilityState(applicabilityDetail, harness.capabilityScoreItems(applicabilityDetail, "cap-A")).isAllNotApplicable, true, "capability toggle off must mark every direct and service descendant not applicable");
assert.equal(entry(applicabilityDetail, "item-B-service").isApplicable, siblingApplicabilityBefore, "capability applicability must not touch sibling L2 entries");
preservedByToggle.forEach(({ id, ...expected }) => {
  const item = entry(applicabilityDetail, id);
  assertJsonEqual({ id, elements: item.elements, reviewElements: item.reviewElements, targetElements: item.targetElements, targetDimensionNotes: item.targetDimensionNotes, evidenceLevel: item.evidenceLevel, evidenceSummary: item.evidenceSummary, note: item.note }, { id, ...expected }, `capability applicability must preserve scores and evidence for ${id}`);
});
assert.equal(entry(applicabilityDetail, "item-A-direct").status, "not_applicable", "capability applicability must update the derived status");
assert.equal(entry(applicabilityDetail, "item-A-direct").lastUpdateScope, "CAPABILITY_APPLICABILITY", "capability applicability must record the existing owner scope");
const allNaSummary = harness.renderL2Summary(applicabilityDetail.template.capabilities[0], null, false, applicabilityDetail);
assert.match(allNaSummary, /data-maturity-l2-applicability-state="not-applicable"/, "all-NA descendants must show the not-applicable state");
assert.match(allNaSummary, /data-capability-applicability-toggle data-capability-id="cap-A"/, "all-NA capability must remain re-toggleable");
assert.doesNotMatch(allNaSummary, /data-capability-applicability-toggle[^>]*\schecked(?:\s|>)/, "all-NA capability toggle must render unchecked");
harness.runEvent("change", capabilityApplicabilityTarget("cap-A", true));
assert.equal(harness.capabilityApplicabilityState(applicabilityDetail, harness.capabilityScoreItems(applicabilityDetail, "cap-A")).applicableCount, 3, "all-NA capability must be re-applicable without clearing score evidence");
const persistedApplicability = JSON.parse(harness.storage.get("sapd-wiki-maturity-controlled-demo-v2.1"));
assertJsonEqual(persistedApplicability.projects[applicabilityDetail.project.id].scoreEntries, applicabilityDetail.scoreEntries, "capability applicability must persist through the existing scoreEntries path");
useCapability(harness, applicabilityDetail, "cap-A");
harness.model.selectedScoreViewLevel = "FOCUS";
harness.model.selectedScoreViewId = "focus-A-service";
assert.match(harness.renderScoringTab(applicabilityDetail), /原评分项已变化/, "inconsistent restored IDs must not fall back to a different child");
harness.setScoringItem(applicabilityDetail, "item-A-service");
const focusSummary = harness.renderScoringTab(applicabilityDetail);
assert.match(focusSummary, /data-capability-applicability-toggle data-capability-id="cap-A"/, "FOCUS scoring surface must reuse the same L2 applicability control");
assert.doesNotMatch(focusSummary, /评分依据：所属 L2 能力专用判据（V1\.6）|评分依据：通用四维判据/, "score inspector must not render the implementation-oriented basis row");
const emptyDetail = makeDetail("l2-empty");
emptyDetail.template.scoreItems = [];
useCapability(harness, emptyDetail, "cap-A");
const emptySummary = harness.renderL2Summary(emptyDetail.template.capabilities[0], null, false, emptyDetail);
assert.match(emptySummary, /data-maturity-l2-applicability-state="empty"/, "empty L2 descendants must expose the empty state");
assert.match(emptySummary, /data-capability-applicability-toggle[^>]*disabled/, "empty L2 descendants must disable the applicability control");
const readOnlyApplicability = makeDetail("l2-applicability-readonly");
readOnlyApplicability.project.readOnly = true;
useCapability(harness, readOnlyApplicability, "cap-A");
const readOnlySummary = harness.renderL2Summary(readOnlyApplicability.template.capabilities[0], readOnlyApplicability.result.capabilityResults[0], false, readOnlyApplicability);
assert.match(readOnlySummary, /data-capability-applicability-toggle[^>]*disabled/, "read-only L2 summaries must disable the applicability control");
const readOnlyApplicabilityBefore = JSON.stringify(readOnlyApplicability.scoreEntries);
harness.runEvent("change", capabilityApplicabilityTarget("cap-A", false));
assert.equal(JSON.stringify(readOnlyApplicability.scoreEntries), readOnlyApplicabilityBefore, "read-only capability applicability must not write entries");

// Read-only navigation uses the same matrix and hierarchy as an editable assessment.
for (const fixedExample of [true, false]) {
  const h = createHarness();
  const calls = [];
  h.window.sapdDataClient = {
    maturityProject(params) { calls.push(params); },
    calculateMaturityAssessment(params) { calls.push(params); },
  };
  const project = makeDetail(fixedExample ? "fixed-example" : "completed-locked");
  h.model.workspace = { persistence: "isolated_sqlite" };
  Object.assign(project.project, { readOnly: true, fixedExample, status: fixedExample ? "scoring" : "completed" });
  useCapability(h, project, "cap-A");
  const frozen = () => JSON.stringify([project.project, project.scoreEntries, project.result]);
  const original = frozen();
  const assertReadOnly = (action) => {
    const html = h.renderScoringTab(project);
    assert.match(html, fixedExample ? /只读示例/ : /评分只读/);
    assert.doesNotMatch(html, /已自动保存|已保存|保存并转到下一项|data-maturity-save-state/);
    assert.match(html, new RegExp('data-maturity-action="' + action + '"[^>]*>查看下一项'));
  };
  assertReadOnly("next-l2-capability");
  fire(h, "next-l2-capability");
  assert.equal(h.model.selectedScoreViewId, "cap-B");
  assert.match(h.renderScoringTab(project), /data-maturity-action="next-l2-capability"[^>]* disabled>已是最后一项/);
  h.setScoringItem(project, "item-A-direct", { persist: false });
  assertReadOnly("next-score-item");
  h.runEvent("click", eventTarget("next-score-item", { scoreItemId: "item-A-direct" }));
  assert.equal(h.model.selectedScoreItemId, "item-A-service");
  assertReadOnly("next-score-item");
  h.setScoringItem(project, "item-B-service", { persist: false });
  assert.match(h.renderScoringTab(project), /data-maturity-action="next-score-item"[^>]* disabled>已是最后一项/);
  assert.equal(frozen(), original, "reading the next item must preserve the original scores, result and project");
  assert.equal(h.storage.size, 0, "read-only next-item navigation wrote local storage");
  assert.deepEqual(calls, [], "read-only next-item navigation requested a save or recalculation");
  assert.equal(h.pendingTimerCount(), 0);
}

const draftFooterDetail = makeDetail("l2-footer-draft");
useCapability(harness, draftFooterDetail, "cap-A");
harness.commitScoreLevel(draftFooterDetail, l2DimensionTarget("cap-A", "process", "current", "L3"));
const draftFooter = harness.renderL2ScoreFooter(draftFooterDetail, draftFooterDetail.template.capabilities[0]);
assert.match(draftFooter, /未应用到下级/, "L2 footer must identify an unapplied dimension draft instead of claiming it is saved");
assert.doesNotMatch(draftFooter, /aria-live="polite">已保存(?:<|，)/, "an unapplied L2 draft must not be presented as saved");
harness.saveAndAdvanceL2Capability(draftFooterDetail, "cap-A");
assert.equal(harness.model.selectedScoreViewId, "cap-B", "save-and-next must apply an edited L2 draft and advance");
assert.equal(entry(draftFooterDetail, "item-A-service").elements.process, "L3", "save-and-next must inherit the edited current dimension without a separate apply action");

const footerNavigationDetail = makeDetail("l2-footer-navigation");
useCapability(harness, footerNavigationDetail, "cap-A");
harness.setStorageWriteFailure(true);
harness.saveAndAdvanceL2Capability(footerNavigationDetail, "cap-A");
assert.equal(harness.model.selectedScoreViewId, "cap-A", "a failed L2 save must not navigate to the next capability");
assert.equal(footerNavigationDetail.localSaveState, "error", "a failed L2 save must expose the existing save-error state");
harness.setStorageWriteFailure(false);
harness.saveAndAdvanceL2Capability(footerNavigationDetail, "cap-A");
assert.equal(harness.model.selectedScoreViewId, "cap-B", "a successful L2 save must advance in current directory order");
const footerNavigationStore = JSON.parse(harness.storage.get("sapd-wiki-maturity-controlled-demo-v2.1"));
assert.equal(footerNavigationStore.projects[footerNavigationDetail.project.id].scoringLocation.viewId, "cap-B", "successful L2 navigation must persist the existing scoring location");
harness.saveAndAdvanceL2Capability(footerNavigationDetail, "cap-B");
assert.equal(harness.model.selectedScoreViewId, "cap-B", "the last L2 capability must remain selected after save-and-next");

const directoryOrderDetail = makeDirectoryOrderDetail();
useCapability(harness, directoryOrderDetail, "cap-B");
harness.model.selectedCapabilityId = "cap-ad";
harness.model.selectedFocusId = "focus-A-direct";
harness.model.selectedScoreItemId = "item-A-direct";
harness.model.selectedScoreViewLevel = "L2";
harness.model.selectedScoreViewId = "cap-ad";
directoryOrderDetail.scoringLocation = {
  capabilityId: "cap-ad",
  focusId: "focus-A-direct",
  scoreItemId: "item-A-direct",
  viewLevel: "L2",
  viewId: "cap-ad",
};
harness.saveAndAdvanceL2Capability(directoryOrderDetail, "cap-ad");
assert.equal(harness.model.selectedScoreViewId, "cap-am", "L2 save-and-next must follow the scoring directory hierarchy within the current L1");
harness.saveAndAdvanceL2Capability(directoryOrderDetail, "cap-am");
assert.equal(harness.model.selectedScoreViewId, "cap-io", "L2 save-and-next must continue to the next scoring-directory capability");
harness.saveAndAdvanceL2Capability(directoryOrderDetail, "cap-io");
assert.equal(harness.model.selectedScoreViewId, "cap-io", "L2 save-and-next must remain on the last scoring-directory capability");

// A newly created custom child attached to a known V1.6 capability must
// inherit that capability's range and dedicated criteria, regardless of its
// custom source marker. Moving it back must follow the new owner as well.
const v16Entries = [];
for (const level of ["L1", "L2", "L3", "L4", "L5"]) {
  for (const dimension of dimensions) {
    v16Entries.push({ level, dimensionCode: dimension, criteria: `${level}-${dimension}`, sourceType: "CAPABILITY_V1_6", sourceVersion: "sapd-maturity-v1.6.0" });
  }
}
const customChild = {
  id: "custom-child-known-capability",
  itemType: "FOCUS",
  capabilityId: "custom-cap-tof",
  focusId: "custom-focus-tof",
  rubricSourcePolicy: "CUSTOM_GENERIC_LATEST",
  rubricEntries: dimensions.flatMap((dimension) => ["L1", "L2", "L3", "L4", "L5"].map((level) => ({ level, dimensionCode: dimension, criteria: `${level}-${dimension}`, sourceType: "CUSTOM_GENERIC_FALLBACK", sourceVersion: "custom" }))),
};
const customCapability = {
  id: "custom-cap-tof",
  code: "T-OF.AT",
  allowedLevels: ["L3", "L4", "L5"],
  minimumLevel: "L3",
  maximumLevel: "L5",
  rangeSource: "CAPABILITY_V1_6",
  rubricSourceType: "CAPABILITY_V1_6",
  rubricSourceVersion: "sapd-maturity-v1.6.0",
  rubricEntries: v16Entries.filter((entry) => ["L3", "L4", "L5"].includes(entry.level)),
};
const customRegularCapability = {
  ...customCapability,
  id: "custom-cap-regular",
  code: "G-SP.SM",
  allowedLevels: ["L1", "L2", "L3", "L4", "L5"],
  minimumLevel: "L1",
  maximumLevel: "L5",
  rubricEntries: v16Entries,
};
const customTemplate = { type: "custom", capabilities: [customCapability, customRegularCapability], scoreItems: [customChild] };
harness.refreshCustomTemplateRubrics(customTemplate, { scoreItems: [] });
assert.deepEqual(customChild.allowedLevels, ["L3", "L4", "L5"], "new custom child must inherit the known T-OF range");
assert.equal(customChild.rangeInheritedFromCapability, "custom-cap-tof", "new custom child must record its current V1.6 owner");
assert.equal(customChild.assessmentRubricEntries.length, 12, "new custom child must receive all four-dimensional T-OF criteria");
customChild.capabilityId = "custom-cap-regular";
harness.refreshCustomTemplateRubrics(customTemplate, { scoreItems: [] });
assert.deepEqual(customChild.allowedLevels, ["L1", "L2", "L3", "L4", "L5"], "custom child moved to a regular capability must follow the new owner range");
assert.equal(customChild.rangeInheritedFromCapability, "custom-cap-regular", "custom child owner metadata must update after moving back");

console.log("maturity L2 capability batch runtime checks passed");
