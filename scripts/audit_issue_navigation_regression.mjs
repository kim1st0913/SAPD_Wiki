// OI-204. Use the real shared-runtime functions and an isolated in-memory API.
// No browser, service, workspace snapshot or user database is opened.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const read = (file) => readFileSync(new URL(`../frontend/capability-browser/${file}`, import.meta.url), "utf8");
const app = read("app.js").replace(/\ninit\(\);\s*$/, "");
assert.ok(!app.endsWith("\ninit();"), "Do not start the real application from this test");
const noop = () => {};
const note = (id, status = "todo", updated_at = "2026-12-01T12:00:00Z") => ({
  id, status, updated_at, target_ref: "base:standard_control:SDO-23", anchor_type: "row",
  page_route: "/standards/crf", page_title: "CRF Core", object_title: "SDO-23", body: `问题 ${id}`, tags: ["CRF"],
});
const ok = (value) => ({ data: { ok: true, ...value } });
const failed = { data: { ok: false, error: "模拟失败", notes: [] } };

function session(records = []) {
  const calls = [];
  const db = new Map(records.map((row) => [row.id, { ...row }]));
  const api = {
    getUserNotes: async () => ok({ notes: [...db.values()] }),
    createUserNote: async (request) => {
      calls.push(["create", request]);
      const created = { ...request, id: "new-23" };
      db.set(created.id, created);
      return ok({ note: created });
    },
    updateUserNote: async (id, changes) => {
      calls.push(["update", id, changes]);
      const next = { ...db.get(id), ...changes };
      db.set(id, next);
      return ok({ note: next });
    },
    deleteUserNote: async (id) => {
      calls.push(["delete", id]);
      return ok({ id, deleted: Number(db.delete(id)) });
    },
  };
  const document = { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener: noop };
  const window = {
    sapdDataClient: api, sapdComponents: {}, location: { search: "", pathname: "/" },
    requestAnimationFrame: noop, setTimeout: noop, clearTimeout: noop,
  };
  const ctx = vm.createContext({
    document, window, console, URLSearchParams, requestAnimationFrame: (fn) => fn(),
    MutationObserver: class { observe() {} },
  });
  vm.runInContext(app, ctx, { filename: "app.js" });
  const state = vm.runInContext("state", ctx);
  window.sapdComponents.utils = vm.runInContext("({ text, list, escapeHtml })", ctx);
  vm.runInContext(read("components/UserAnnotationDrawer.js"), ctx);
  vm.runInContext(read("components/P2ProductWorkspace.js"), ctx);
  Object.assign(state, {
    userNotes: records, userNotesLoaded: true, activeRoute: "/knowledge/scopes", activeView: "maintenance",
    selectedMaintenanceId: "A", activeStandardFramework: "old", activeStandardTableId: "old-table",
    activePageAnnotationTarget: { code: "/knowledge/scopes", title: "能力作用域", targetRef: "page:A" },
    activeUserTarget: { id: "A", targetRef: "base:scope:A", title: "作用域 A", objectType: "scope", anchorType: "object" },
  });
  Object.assign(ctx, {
    renderUserAnnotationDrawer: noop, renderMaintenance: noop, renderWorkbench: noop,
    renderActiveView: noop, clearAnnotationActiveAnchorState: noop, scheduleAnnotationAnchorMarkers: noop,
    renderGlobalSearchPanel: noop, syncSearchInputs: noop, persistWorkspaceState: noop, flushPageSearchReveal: noop,
    revealGlobalSearchTarget: noop, resetTransientContentOverlaysForRouteChange: noop,
    resolveRouteTarget: (route) => ({ route, view: route.startsWith("/workbench") ? "workbench" : "maintenance" }),
    setActiveView: (view) => { state.activeView = view; },
    syncBrowserRoute: (route) => calls.push(["route", route]),
    buildUserNoteContext: (target) => ({ object_id: target.id }),
  });
  ctx.refreshUserNoteRuntimeIndex();
  return { ctx, state, calls, db, api, components: window.sapdComponents };
}

const result = { route: "/standards/crf", standardFramework: "crf", standardTableId: "T2", selectedMaintenanceId: "SDO-23", title: "RASP" };

test("global result, list and same-page switches keep the original draft and selection until confirmation", async () => {
  const { ctx, state, calls, api } = session();
  state.userAnnotationDraft = "草稿 A";
  ctx.captureNewIssueTarget(state.activeUserTarget);
  ctx.activateGlobalSearchResult(result);
  assert.equal(state.selectedMaintenanceId, "A");
  assert.equal(state.activeStandardTableId, "old-table");
  assert.equal(state.activeRoute, "/knowledge/scopes");
  assert.equal(state.userWriteStatus.draftGuard, true);
  ctx.handleAnnotationDraftCancelSwitch();
  ctx.activateRoute("/workbench/annotations");
  assert.equal(state.userAnnotationDraft, "草稿 A");
  assert.equal(state.annotationDraftTarget.id, "A");
  assert.equal(calls.length, 0);
  ctx.handleAnnotationDraftCancelSwitch();
  ctx.activateGlobalSearchResult(result);
  const create = api.createUserNote;
  api.createUserNote = async () => failed;
  await ctx.handleAnnotationDraftSaveAndSwitch();
  assert.equal(state.selectedMaintenanceId, "A");
  assert.equal(state.userAnnotationDraft, "草稿 A");
  assert.equal(typeof state.pendingAnnotationAction, "function");
  assert.match(state.userNoteWriteError, /保存失败/);
  api.createUserNote = create;
  await Promise.all([ctx.handleAnnotationDraftSaveAndSwitch(), ctx.handleAnnotationDraftSaveAndSwitch()]);
  assert.deepEqual(calls.map(([op]) => op), ["create", "route"]);
  assert.equal(calls[0][1].target_ref, "base:scope:A");
  assert.equal(calls[0][1].page_route, "/knowledge/scopes");
  assert.equal(calls[0][1].context_json.object_id, "A");
  assert.equal(state.selectedMaintenanceId, "SDO-23");
  assert.equal(state.activeStandardTableId, "T2");
  assert.equal(state.pendingAnnotationAction, null);
  assert.equal(state.annotationDraftTarget, null);
  state.userAnnotationDraft = "同页切换";
  ctx.activateGlobalSearchResult({ ...result, selectedMaintenanceId: "other" });
  assert.equal(state.selectedMaintenanceId, "SDO-23");
  ctx.handleAnnotationDraftDiscardAndSwitch();
  assert.equal(state.selectedMaintenanceId, "other");
  assert.equal(calls.filter(([op]) => op === "create").length, 1);
});

test("a pristine context menu never pins a new draft to the previously visited object", async () => {
  const { ctx, state, calls } = session();
  ctx.captureNewIssueTarget(state.activeUserTarget);
  ctx.navigateWithIssueGuard(() => {
    state.activeUserTarget = { ...state.activeUserTarget, id: "B", targetRef: "base:scope:B" };
  }, "作用域 B");
  assert.equal(state.annotationDraftTarget, null);
  state.userAnnotationDraft = "只应记录在 B";
  await ctx.handleUserNoteCreate();
  assert.equal(calls[0][1].target_ref, "base:scope:B");
  assert.equal(calls[0][1].context_json.object_id, "B");
});

test("editing an existing note keeps even a cleared body and never creates a new note", async () => {
  const { ctx, state, calls, api, components } = session([note("one"), note("two")]);
  ctx.handleUserNoteEditStart("two");
  state.userAnnotationEditDraft = "";
  ctx.activateRoute("/workbench/annotations");
  await ctx.handleAnnotationDraftSaveAndSwitch();
  assert.equal(state.userAnnotationEditingNoteId, "two");
  assert.equal(state.userAnnotationEditDraft, "");
  assert.equal(calls.length, 0);
  const html = components.UserAnnotationDrawer.render({
    open: true, target: state.activeUserTarget, pageTarget: { code: "/standards/crf" }, notes: state.userNotes,
    currentNoteId: "two", editingNoteId: "two", editDraft: "", returnToIssueId: "two",
  });
  assert.match(html, /data-user-note-edit-draft="two"[^>]*><\/textarea>/);
  assert.match(html, /data-dashboard-issue-id="two"/);
  assert.match(html, /data-issue-return="two"/);
  assert.equal((html.match(/data-annotation-current-note="true"/g) || []).length, 1);
  state.userAnnotationEditDraft = "修改内容";
  const update = api.updateUserNote;
  api.updateUserNote = async () => ok({ note: note("wrong") });
  await ctx.handleAnnotationDraftSaveAndSwitch();
  assert.equal(state.userAnnotationEditDraft, "修改内容");
  assert.equal(state.activeRoute, "/knowledge/scopes");
  api.updateUserNote = update;
  await ctx.handleAnnotationDraftSaveAndSwitch();
  assert.equal(ctx.userNoteById("two").body, "修改内容");
  assert.deepEqual(calls.map(([op]) => op), ["update", "route"]);
});

test("inspector draft survives redraw, failed saves, canceled filter changes and explicit retry", async () => {
  const { ctx, state, api, db } = session([note("A"), note("B")]);
  ctx.activateRoute("/workbench/annotations", { workbenchIssueId: "B" });
  const fields = { body: "未保存正文", priority: "中", status: "reviewing" };
  const inspector = {
    dataset: { noteId: "B" },
    querySelector: (sel) => {
      const key = sel.match(/data-review-field="(.*?)"/)?.[1];
      return key ? { value: fields[key], focus: noop } : null;
    },
  };
  ctx.activeWorkbenchReviewPage = () => ({ querySelector: (sel) => sel === "[data-review-inspector]" ? inspector : null });
  ctx.setWorkbenchReviewDirty(true);
  ctx.changeIssueFilters({ workbenchIssueStatusFilter: "已关闭" });
  assert.equal(state.workbenchIssueStatusFilter, "全部");
  assert.match(ctx.renderWorkbenchIssues(), /data-annotation-draft-save-switch/);
  ctx.handleAnnotationDraftCancelSwitch();
  assert.equal(state.workbenchSelectedIssueId, "B");
  const update = api.updateUserNote;
  api.updateUserNote = async () => failed;
  ctx.selectWorkbenchReviewItem({ dataset: { noteId: "A" } });
  await ctx.handleAnnotationDraftSaveAndSwitch();
  assert.equal(state.workbenchSelectedIssueId, "B");
  assert.match(ctx.renderWorkbenchIssues(), /未保存正文/);
  assert.match(ctx.renderWorkbenchIssues(), /保存失败/);
  assert.equal(db.get("B").body, "问题 B");
  api.updateUserNote = update;
  await ctx.handleAnnotationDraftSaveAndSwitch();
  assert.equal(db.get("B").body, fields.body);
  assert.equal(db.get("B").status, "reviewing");
  assert.deepEqual([...db.get("B").tags], ["CRF", "中优先级"]);
  assert.equal(state.workbenchSelectedIssueId, "A");
});

test("mixed updates use exact confirmed IDs and retry only failed requests", async () => {
  const { ctx, state, api, db, calls } = session([note("ok"), note("bad"), note("rejected"), note("wrong")]);
  state.workbenchSelectedIssueIds = new Set(db.keys());
  const update = api.updateUserNote;
  api.updateUserNote = async (id, changes) => {
    if (id === "bad") return failed;
    if (id === "rejected") throw new Error("test backend offline");
    if (id === "wrong") return ok({ note: note("other", "reviewing") });
    return update(id, changes);
  };
  await ctx.handleWorkbenchIssueBulkStatus("reviewing");
  assert.match(state.workbenchIssueNotice.message, /已更新 1 条.*3 条未确认成功/);
  assert.deepEqual([...state.workbenchSelectedIssueIds], ["bad", "rejected", "wrong"]);
  assert.equal(ctx.userNoteById("other"), null);
  assert.equal(db.get("ok").status, "reviewing");
  assert.equal(db.get("bad").status, "todo");
  const selected = ctx.workbenchIssueExportMarkdown(ctx.workbenchSelectedIssueRows());
  assert.ok(!selected.includes("问题 ok"));
  assert.match(selected, /问题 bad/);
  api.updateUserNote = update;
  await ctx.handleWorkbenchIssueBulkStatus("reviewing");
  assert.deepEqual(calls.map((item) => item[1]), ["ok", "bad", "rejected", "wrong"]);
  assert.equal(state.workbenchSelectedIssueIds.size, 0);
});

test("loading, failed reads, old snapshots, retry and confirmed emptiness remain distinct", async () => {
  const { ctx, state, api } = session();
  state.userNotesLoaded = false;
  api.getUserNotes = async () => failed;
  const pending = ctx.ensureUserNotesLoaded();
  assert.match(ctx.renderWorkbenchIssues(), /正在读取/);
  await pending;
  assert.match(ctx.renderWorkbenchIssues(), /读取失败/);
  assert.doesNotMatch(ctx.renderWorkbenchIssues(), /暂无 Issue/);
  api.getUserNotes = async () => ok({ notes: [note("kept")] });
  await ctx.ensureUserNotesLoaded({ force: true });
  api.getUserNotes = async () => { throw new Error("failed"); };
  await ctx.ensureUserNotesLoaded({ force: true });
  assert.match(ctx.renderWorkbenchIssues(), /问题 kept/);
  assert.match(ctx.renderWorkbenchIssues(), /data-user-notes-retry/);
  api.getUserNotes = async () => ok({ notes: [] });
  await ctx.ensureUserNotesLoaded({ force: true });
  assert.match(ctx.renderWorkbenchIssues(), /暂无 Issue/);
});

test("confirmed deletes require one affected row and matching ID, legacy services are read back", async () => {
  const { ctx, state, api, calls } = session([note("A"), note("B")]);
  state.workbenchSelectedIssueId = "A";
  ctx.handleWorkbenchIssueDelete();
  state.workbenchPendingDeleteIssueId = "";
  await ctx.confirmWorkbenchIssueDelete();
  assert.equal(calls.length, 0);
  for (const response of [{ deleted: 0 }, { id: "B", deleted: 1 }, { deleted: 1 }]) {
    api.deleteUserNote = async () => ok(response);
    ctx.handleWorkbenchIssueDelete();
    await ctx.confirmWorkbenchIssueDelete();
    assert.ok(ctx.userNoteById("A"));
    assert.match(state.workbenchIssueNotice.message, /删除失败/);
  }
  api.deleteUserNote = async () => ok({ id: "A", deleted: 1 });
  ctx.handleWorkbenchIssueDelete();
  await ctx.confirmWorkbenchIssueDelete();
  assert.equal(ctx.userNoteById("A"), null);
  assert.ok(ctx.userNoteById("B"));
});

test("selected note ID, filter, sort, scope, multi-selection and reading positions survive a visit", () => {
  const { ctx, state } = session([note("first"), note("second")]);
  ctx.activateRoute("/workbench/annotations", { workbenchIssueId: "second" });
  assert.match(ctx.renderWorkbenchIssues(), /data-review-jump="second"/);
  Object.assign(state, {
    workbenchIssueStatusFilter: "待处理", workbenchIssuePageFilter: "/standards/crf", workbenchIssueSearch: "SDO-23",
    workbenchIssueSortKey: "title", workbenchIssueSortDirection: "asc", workbenchSelectedIssueIds: new Set(["first"]),
  });
  const panes = {
    ".workbench-review-queue": { scrollTop: 620 }, ".workbench-review-scope": { scrollTop: 55 },
    "[data-review-inspector-scroll]": { scrollTop: 80 },
  };
  ctx.activeWorkbenchReviewPage = () => ({ querySelector: (selector) => panes[selector] });
  let visited;
  ctx.jumpToUserNote = (id) => {
    visited = ctx.userNoteById(id);
    ctx.activateRoute(visited.page_route);
  };
  ctx.revisitWorkbenchIssue("first");
  assert.equal(visited, undefined);
  ctx.revisitWorkbenchIssue("second");
  assert.equal(visited.id, "second");
  assert.equal(visited.target_ref, "base:standard_control:SDO-23");
  assert.equal(visited.anchor_type, "row");
  assert.equal(state.activeRoute, "/standards/crf");
  state.workbenchIssueSearch = "";
  state.workbenchIssueStatusFilter = "已关闭";
  state.workbenchSelectedIssueIds.clear();
  ctx.activateRoute("/workbench/annotations");
  assert.equal(state.workbenchSelectedIssueId, "second");
  assert.equal(state.workbenchIssueSearch, "SDO-23");
  assert.equal(state.workbenchIssuePageFilter, "/standards/crf");
  assert.equal(state.workbenchIssueStatusFilter, "待处理");
  assert.equal(state.workbenchIssueSortDirection, "asc");
  assert.deepEqual([...state.workbenchSelectedIssueIds], ["first"]);
  let focused = "";
  ctx.activeWorkbenchReviewItem = () => ({ dataset: { noteId: "second" }, focus: () => { focused = "second"; } });
  for (const pane of Object.values(panes)) pane.scrollTop = 0;
  ctx.restoreWorkbenchPanes(state.workbenchIssueRestore.positions, state.workbenchIssueRestore.noteId);
  assert.equal(focused, "second");
  assert.deepEqual(Object.values(panes).map((pane) => pane.scrollTop), [620, 55, 80]);
});

test("recent tasks filter first, preserve group totals and leave specific row selection to the user", () => {
  const { ctx, state, components } = session([
    note("closed", "closed", "2026-12-12"), note("deferred", "deferred", "2026-12-11"),
    note("confirmed", "confirmed", "2026-12-10"), note("old", "todo"), note("waiting", "waiting_confirm"),
    note("review", "reviewing", "2026-12-05"), note("older", "reviewing"), note("unknown", "future"),
  ]);
  const summary = ctx.workbenchIssueSummary();
  assert.equal(summary.total, 8);
  assert.deepEqual([...summary.groups].map((g) => g.count), [1, 2, 1]);
  assert.equal(summary.activeGroup.status, "todo");
  assert.equal(summary.activeGroup.recent[0].id, "old");
  assert.equal(summary.unknownCount, 1);
  const dashboard = components.P2ProductWorkspace.render({
    summary: {}, issueSummary: summary, recentIssues: summary.activeGroup.recent, issueDataState: "ready",
  });
  assert.match(dashboard, /data-dashboard-issue-id="old"/);
  assert.match(dashboard, /data-dashboard-issue-status="todo"/);
  assert.doesNotMatch(dashboard, /data-dashboard-issue-id="closed"/);
  assert.match(dashboard, /复制本机 HTTP 地址/);
  const home = ctx.renderWorkbenchHome();
  assert.ok(home.indexOf('data-dashboard-issue-id="closed"') < home.indexOf('data-dashboard-issue-id="deferred"'));
  ctx.activateRoute("/workbench/annotations", { workbenchIssueStatus: "reviewing" });
  assert.equal(state.workbenchSelectedIssueId, "");
  assert.deepEqual([...ctx.workbenchIssueRows()].map((row) => row.id), ["review", "older"]);
  ctx.activateRoute("/workbench/annotations", { workbenchIssueId: "deferred" });
  assert.equal(state.workbenchSelectedIssueId, "deferred");
  assert.equal(state.workbenchIssueStatusFilter, "全部");
});

test("popstate and hashchange for the same visit restore the same queue only once", () => {
  const { ctx, state } = session([note("second")]);
  let viewChanges = 0;
  ctx.setActiveView = (view) => { state.activeView = view; viewChanges += 1; };
  state.workbenchIssueReturn = { noteId: "second", checked: ["second"], search: "SDO-23" };
  ctx.window.location.hash = "#/workbench/annotations";
  ctx.restoreRouteFromLocation();
  assert.equal(state.workbenchSelectedIssueId, "second");
  const restoring = state.workbenchIssueRestore;
  ctx.restoreRouteFromLocation();
  assert.equal(viewChanges, 1);
  assert.equal(state.workbenchIssueRestore, restoring);
  assert.equal(state.workbenchIssueSearch, "SDO-23");
  assert.deepEqual([...state.workbenchSelectedIssueIds], ["second"]);
});

test("page two search restores the exact non-first result and scroll offset; an expired key has no fallback", () => {
  const { ctx, state } = session();
  Object.assign(state, {
    activeView: "search", activeRoute: "/search", globalSearch: "RASP", globalSearchPageLoadedQuery: "RASP",
    globalSearchPageFilter: "标准 / 框架", globalSearchPageLoadedFilter: "标准 / 框架", globalSearchPageIndex: 2,
    globalSearchPageLoadedIndex: 2, globalSearchPageResults: [{ ...result, key: "first" }, { ...result, key: "second" }],
  });
  let focused = "";
  const rows = ["first", "second"].map((id) => ({ dataset: { searchPageResult: id }, focus: () => { focused = id; } }));
  const host = { scrollTop: 456, querySelectorAll: () => rows };
  ctx.globalSearchPageScrollHost = () => host;
  ctx.activateGlobalSearchResult(ctx.globalSearchPageResultForKey("second"));
  assert.equal(state.globalSearchPageSelectedKey, "second");
  assert.equal(state.globalSearchPageIndex, 2);
  assert.equal(state.globalSearchPageFilter, "标准 / 框架");
  state.activeView = "search";
  host.scrollTop = 0;
  ctx.restoreGlobalSearchPageScroll();
  assert.equal(focused, "second");
  assert.equal(host.scrollTop, 456);
  state.globalSearchPageSelectedKey = "expired";
  state.globalSearchRestoreFocus = true;
  focused = "";
  ctx.restoreGlobalSearchPageScroll();
  assert.equal(focused, "");
  assert.equal(ctx.selectedGlobalSearchPageResult(), null);
  assert.equal(ctx.globalSearchPageResultForKey("expired"), null);
});

test("a late list read cannot overwrite a newer write; a failed refresh keeps the retry set", async () => {
  const { ctx, state, api, db } = session([note("A"), note("B")]);
  let complete;
  const read = api.getUserNotes;
  api.getUserNotes = () => new Promise((resolve) => { complete = resolve; });
  const pending = ctx.ensureUserNotesLoaded({ force: true });
  const next = note("A", "reviewing");
  db.set("A", next);
  ctx.upsertNoteInState(next);
  api.getUserNotes = read;
  complete(ok({ notes: [note("A")] }));
  await pending;
  assert.equal(ctx.userNoteById("A").status, "reviewing");
  assert.ok(ctx.userNoteById("B"));
  state.workbenchSelectedIssueIds = new Set(["A", "B"]);
  const update = api.updateUserNote;
  api.updateUserNote = (id, changes) => id === "B" ? Promise.resolve(failed) : update(id, changes);
  api.getUserNotes = async () => failed;
  await ctx.handleWorkbenchIssueBulkStatus("closed");
  assert.equal(ctx.userNoteById("A").status, "closed");
  assert.deepEqual([...state.workbenchSelectedIssueIds], ["B"]);
  assert.equal(ctx.userNotesDataState(), "error");
  assert.match(state.workbenchIssueNotice.message, /重新读取失败/);
});

test("selected export uses checked records only, complete export requests the full library independently", async () => {
  const { ctx, state, api, calls } = session([note("A"), note("B")]);
  state.workbenchSelectedIssueIds = new Set(["B"]);
  state.workbenchSelectedIssueId = "A";
  api.saveMarkdownExport = async (request) => {
    calls.push(["selected", request.content]);
    return { ok: true, output_path: "memory-selected.md" };
  };
  api.exportUserNotes = async (...args) => {
    calls.push(["all", args]);
    return { ok: true, output_path: "memory-all.md" };
  };
  await ctx.handleWorkbenchIssueSelectedExport();
  await ctx.handleUserNotesExport();
  assert.deepEqual(calls.map(([op]) => op), ["selected", "all"]);
  assert.match(calls[0][1], /问题 B/);
  assert.doesNotMatch(calls[0][1], /问题 A/);
  assert.equal(calls[1][1].length, 0);
  assert.deepEqual([...state.workbenchSelectedIssueIds], ["B"]);
});

test("group counts cover the entire set before truncation; errors and finished history never show false empty data", () => {
  const { ctx, components } = session([1, 2, 3, 4, 5].map((i) => note(String(i), "waiting_confirm", `2026-12-0${i}`)));
  const summary = ctx.workbenchIssueSummary();
  assert.equal(summary.activeGroup.count, 5);
  assert.deepEqual([...summary.activeGroup.recent].map((issue) => issue.id), ["5", "4", "3"]);
  const render = (issueSummary, issueDataState) => components.P2ProductWorkspace.render({
    summary: {}, issueSummary, issueDataState, recentIssues: issueSummary.activeGroup?.recent || [],
  });
  const finished = ctx.workbenchIssueSummary([{ statusValue: "confirmed", status: "已采纳" }]);
  assert.match(render(finished, "ready"), /待办已全部处理/);
  assert.match(render(finished, "error"), /data-user-notes-retry/);
  assert.doesNotMatch(render(finished, "error"), /待办已全部处理|暂无 ISSUE/);
  assert.match(render(ctx.workbenchIssueSummary([]), "ready"), /暂无 ISSUE/);
});



test("summary refresh preserves the guide and only replaces the changed dashboard panel", () => {
  const { ctx, components } = session([note("test")]);
  const changes = [];
  const root = {
    set innerHTML(html) {
      assert.match(html, /data-dashboard-guide="issues"/);
      changes.push("layout");
    },
    querySelector(selector) {
      return { set outerHTML(value) { changes.push(selector); } };
    },
  };
  const model = { summary: {}, issueSummary: ctx.workbenchIssueSummary() };
  const refresh = () => components.P2ProductWorkspace.mount(root, model);
  refresh();
  refresh();
  model.issueDataState = "ready";
  refresh();
  Object.assign(model.summary, { dataState: "ready", dictionaryDataState: "ready", knowledgeSummary: { data_state: "ready" } });
  refresh();
  assert.deepEqual(changes, ["layout", ".dashboard-workbench-entry", ".dashboard-knowledge-panel"]);
});

test("an old positional row must not be selected across absent or different releases", async () => {
  const {ctx, api, state} = session();
  Object.assign(state, { activeMaintenancePage: "standards", activeRoute: "/standards/crf" });
  ctx.ensureRoutePackages = async () => {};
  const record = { ...note("old"), context_json: { row_id: "crf:table:8", knowledge_version: "base-old" } };
  api.getKnowledgeVersion = async () => { throw new Error("offline"); };
  assert.equal(await ctx.prepareNoteLocation(record, () => true), "version_unknown");
  api.getKnowledgeVersion = async () => ({ data: { knowledge_version: "base-new" } });
  assert.equal(await ctx.prepareNoteLocation(record, () => true), "version_changed");
  assert.equal(state.selectedMaintenanceId, "A");
});

test("the same UTC instant has one device-local label in the drawer, queue and dashboard", () => {
  const { ctx, components } = session();
  const sql = "2026-12-21 02:42:16";
  const iso = "2026-12-21T10:42:16+08:00";
  const instant = Date.parse("2026-12-21T02:42:16Z");
  const clock = components.UserAnnotationDrawer;
  assert.equal(clock.noteInstant(sql), instant);
  assert.equal(clock.noteInstant(iso), instant);
  assert.equal(ctx.workbenchIssueDateValue({ note: { updated_at: sql } }), instant);
  assert.equal(ctx.workbenchIssueUpdatedLabel({ updated_at: sql }), clock.noteDate(iso));
  const date = new Date(instant);
  const expected = [date.getHours(), date.getMinutes()].map((n) => String(n).padStart(2, "0")).join(":");
  assert.ok(clock.noteDate(sql).endsWith(expected));
  const html = components.P2ProductWorkspace.renderWorkplace({
    issueSummary: { total: 1 }, issueDataState: "ready", visits: [],
    recentIssues: [{ id: "a", title: "Issue", note: { updated_at: sql } }],
    maturitySummary: { dataState: "ready", total: 1, inProgress: 1,
      recentInProgress: [{ id: "p", route: "/workbench/maturity/p", updatedAt: iso }] },
  });
  assert.ok(html.split(expected).length >= 5);
});

test("project order, legacy recent updates, failed summaries and stale completions stay independent", async () => {
  const { ctx, api, components } = session();
  const appState = vm.runInContext("shellDashboard", ctx);
  const project = (id) => ({ id, name: id, route: "/workbench/maturity/" + id });
  const legacy = project("old");
  components.MaturityAssessmentWorkbench = { dashboardSnapshot: () => ({ dataState: "ready", projects: [legacy] }) };
  const render = (maturitySummary, projectOrder = "active") => components.P2ProductWorkspace.render({
    summary: {}, maturitySummary, projectOrder,
  });
  const recent = render(ctx.loadDashboardProjects());
  assert.match(recent, /本地项目 · 最近更新/);
  assert.doesNotMatch(recent, /进行中/);
  let finish;
  const wait = () => new Promise((resolve) => setImmediate(resolve));
  api.getMaturitySummary = () => new Promise((resolve) => { finish = resolve; });
  ctx.loadDashboardProjects({ force: true });
  await wait();
  const source = { dataState: "ready", total: 3, inProgress: 1, history: 1, unknown: 1,
    recentInProgress: [project("open")], recentProjects: [project("closed"), project("unverified"), project("open")] };
  api.getMaturitySummary = async () => ({ data: source });
  ctx.loadDashboardProjects({ force: true });
  await wait();
  finish({ data: { dataState: "summary_unavailable" } });
  await wait();
  const displayed = render(appState.projects);
  assert.match(displayed, /data-dashboard-project-id="open"/);
  assert.match(displayed, /状态待核 1/);
  assert.doesNotMatch(displayed, /data-dashboard-project-id="(?:old|closed|unverified)"/);
  assert.match(render(appState.projects, "latest"), /data-dashboard-project-id="closed"[\s\S]*?data-dashboard-project-id="open"/);
  for (const invalid of [() => Promise.reject(new Error("503")), async () => ({data: {...source,
    recentInProgress: [{id: "bad", route: "/workbench/maturity/someone-else"}]}})]) {
    api.getMaturitySummary = invalid;
    ctx.loadDashboardProjects({force: true});
    await wait();
    assert.match(render(appState.projects), /data-dashboard-project-retry/);
    assert.doesNotMatch(render(appState.projects), /data-dashboard-project-id|暂无自建项目/);
  }
});

test("a settled missing-file envelope shows retry, keeps the directory, and never reports fake zero counts", () => {
  const { ctx, state, components } = session();
  state.loadedPackages.add("dashboardKnowledgeSummary");
  state.dashboardKnowledgeSummary = { data_state: "missing_file", catalog: { standard_frameworks: 0 } };
  let model;
  components.P2ProductWorkspace.mount = (_, value) => { model = value; };
  ctx.renderOverview();
  const html = components.P2ProductWorkspace.render(model);
  assert.match(html, /data-runtime-state-retry="dashboardKnowledgeSummary"/);
  const tiles = [...html.matchAll(/class="dashboard-domain tile-([a-z]+)" data-app-route="([^"]+)"/g)];
  assert.deepEqual(tiles.map(([, symbol, route]) => [symbol, route]), [
    ["layers", "/capability-mapping"], ["env", "/environment-mapping"],
    ["dev", "/development-security"], ["db", "/data-security"], ["book", "/guides"],
    ["dict", "/knowledge"], ["shield", "/standards"], ["search", "/search"],
  ]);
  assert.doesNotMatch(html, /正在读取知识统计|dashboard-knowledge-stat|dashboard-stat-details/);
});

test("service links require a source ID, and environment links also require the exact branch", () => {
  const { ctx, components } = session();
  components.utils.codeTitleOf = (row) => row.title;
  vm.runInContext(read("components/FocusScopeServiceMatrix.js"), ctx);
  vm.runInContext(read("components/EnvironmentLocalRelationMap.js"), ctx);
  const real = { id: "TS1", navigationId: "TS1", title: "同名服务" };
  const label = { id: "同名服务", title: "同名服务" };
  const row = { status: "covered", focus: { id: "F" }, scope: {code: "I-DI", title: "数据"}, services: [real, label],
    environment: {id: "E"}, object: {id: "O"} };
  const capability = components.FocusScopeServiceMatrix.render({rows: [row]});
  assert.match(capability, /data-shell-service-id="TS1"/);
  assert.doesNotMatch(capability, /data-shell-service-id="同名服务"/);
  const ambiguous = components.FocusScopeServiceMatrix.render({ rows: [
    {...row, status: "ambiguous_service_mapping", candidateServices: [real]},
  ] });
  assert.doesNotMatch(ambiguous, /data-shell-service-id/);
  const env = (selectedSegmentId) => components.EnvironmentLocalRelationMap.render({
    viewModel: {selectedMode:"object",selectedEnvironment: row.environment,selectedSegment: {id:"S"},
      selectedObject: row.object,scopeServiceRows:[row]},
    activeTab:"mapping", selectedEnvironmentId:"E", selectedSegmentId, selectedObjectId:"O",
  });
  assert.match(env("S"), /option value="TS1"/);
  assert.doesNotMatch(env("S"), /option value="同名服务"/);
  assert.doesNotMatch(env("other"), /data-shell-service-picker/);
});

test("refreshing notes or re-rendering the full project route preserves the active maturity mount", async () => {
  const { ctx, components, state } = session();
  const calls = [];
  const root = { dataset: {} };
  ctx.document.getElementById = (id) => id === "workbenchWorkspace" ? root : null;
  Object.assign(ctx, {
    setHtml: () => calls.push("replace"), updateWorkbenchReviewSelection: noop,
    syncWorkbenchIssueHeaderControls: noop, updateWorkbenchPaneScrollAffordance: noop,
  });
  components.MaturityAssessmentWorkbench = {
    renderShell: () => "project", mount: ({ route }) => calls.push(route), unmount: () => calls.push("unmount"),
  };
  // The session helper normally stubs workbench painting. Exercise the actual controller here.
  vm.runInContext(app.slice(app.indexOf("function renderWorkbench()"), app.indexOf("function sourceSearchPlaceholder(")), ctx);
  state.activeView = "workbench";
  state.activeRoute = "/workbench/maturity/first";
  ctx.renderWorkbench();
  assert.deepEqual(calls, ["unmount", "replace", state.activeRoute]);
  calls.length = 0;
  await ctx.ensureUserNotesLoaded({force:true});
  ctx.renderWorkbench();
  assert.deepEqual(calls, []);
  state.activeRoute = "/workbench/maturity/second";
  ctx.renderWorkbench();
  assert.deepEqual(calls, ["unmount", "replace", state.activeRoute]);
});

test("opening a navigation domain closes the previous list before the next paint or deferred toggle", () => {
  const { ctx, components } = session();
  vm.runInContext(read("components/AppShell.js"), ctx);
  const group = (navId) => {
    const events = {};
    const summary = { classList: { toggle: noop }, setAttribute: noop, addEventListener: (key, fn) => { events[key] = fn; } };
    return { events, dataset: { navId }, open: false, classList: { toggle: noop }, querySelector: () => summary };
  };
  const guides = group("guides");
  const knowledge = group("knowledge");
  ctx.CSS = { escape: String };
  ctx.document.querySelectorAll = (selector) => selector === ".navigation-group" ? [guides, knowledge] : [];
  components.AppShell.mountApplicationShell({ activeRoute: "/guides/light-planning" });
  assert.ok(guides.open && !knowledge.open);
  knowledge.events.click({ target: { closest: () => ({ tagName: "BUTTON" }) } });
  assert.equal(guides.open, true, "a route button must still pass through the draft guard");
  knowledge.events.click({ target: { closest: () => null } });
  assert.equal(guides.open, false);
});

test("late relationships refresh only the selected inspector without loading source panels or reopening closed targets", () => {
  const { ctx, state, components, api } = session();
  const frames = [];
  let pressing = true;
  let open = false;
  let sourceReads = 0;
  api.getSourceEvidence = () => { sourceReads++; };
  const row = { id: "S", canonical_ref: "service:S" };
  const model = { section: "services", selectedId: row.id, rows: [row], detailPanel: { title: "T" } };
  const source = { scrollTop: 300 };
  const table = { querySelector: () => ({}) };
  ctx.document.getElementById = (id) => ({ sourceList: table, sourceDetail: source })[id] || null;
  ctx.document.querySelector = (selector) => pressing && selector === "#maintenanceWorkspace :active";
  ctx.window.sapdViewModels = { buildMaintenanceWorkspaceViewModel: () => model };
  components.MaintenanceDetailPanel = { render: () => "detail" };
  components.AppShell = { setAuxiliaryLayerState: (id, value) => { if (id === "sourceDetailPane") open = value; } };
  Object.assign(ctx, {
    requestAnimationFrame: (fn) => frames.push(fn), captureMaintenanceScrollPosition: noop,
    ensureUserFavoritesLoaded: noop, renderMaintenancePackageState: noop, ensureSupplementalMaintenanceSectionsLoaded: noop,
    updatePageHeaderSummary: noop, renderSourceLocalSearchToolbar: noop, hydrateMaintenanceAnnotationTargets: noop,
    setCurrentAnnotationTarget: noop, maintenanceUserTarget: noop, activeUserNoteForCurrentPage: noop,
  });
  Object.assign(state, { activeRoute: "/knowledge/technical-services", activeMaintenancePage: "services",
    selectedMaintenanceId: row.id, maintenanceKnowledge: { security_technical_services: [row] } });
  state.loadedPackages.add("maintenanceIndex");
  vm.runInContext(app.slice(app.indexOf("function renderMaintenance(options"), app.indexOf("function maintenanceHeaderSummary")), ctx);
  ctx.refreshMaintenanceAfterLoad();
  ctx.refreshMaintenanceAfterLoad();
  assert.equal(frames.length, 1);
  frames.shift()();
  assert.equal(frames.length, 1, "defer painting until the pressed button has delivered its click");
  pressing = false;
  ctx.renderMaintenance({ detailId: row.id });
  const detail = state.maintenanceDetail;
  assert.ok(open && detail?.id === row.id);
  assert.equal(source.scrollTop, 0);
  source.scrollTop = 80;
  model.detailPanel = { title: "T", sections: ["supplemental"] };
  frames.shift()();
  assert.equal(state.maintenanceDetail, detail);
  assert.equal(detail.panel, model.detailPanel);
  assert.equal(source.scrollTop, 80);
  assert.equal(sourceReads, 0);
  assert.equal(detail.evidence, undefined);
  assert.doesNotMatch(app, /data-maintenance-evidence|readMaintenanceEvidence/);
  assert.equal(open, true);
  ctx.refreshMaintenanceAfterLoad();
  state.selectedMaintenanceId = null;
  ctx.renderMaintenance();
  frames.shift()();
  assert.equal(open, false);
  assert.equal(state.maintenanceDetail, null);
  state.selectedMaintenanceId = row.id;
  ctx.renderMaintenance({ detailId: row.id });
  ctx.refreshMaintenanceAfterLoad();
  model.rows = [row, { ...row }];
  frames.shift()();
  assert.equal(open, false, "ambiguous IDs must not carry an open inspector across refreshes");
  assert.equal(state.maintenanceDetail, null);
});

test("local filtering releases a previous inspector selection only after the Issue draft guard", () => {
  for (const page of ["standards", "services"]) {
    const { ctx, state } = session();
    const renders = [];
    Object.assign(ctx, {
      scheduleSearchHistoryCommit: noop, restoreSearchInputFocus: noop,
      renderMaintenance: () => renders.push([state.search, state.selectedMaintenanceId]),
    });
    state.activeMaintenancePage = page;
    state.userAnnotationDraft = "未保存";
    state.selectedMaintenanceId = "row:11";
    ctx.setScopedSearch("原查询");
    const input = { value: "网络架构", selectionStart: 4 };
    ctx.applySourceSearchInput(input);
    assert.equal(input.value, "原查询");
    assert.equal(state.selectedMaintenanceId, "row:11");
    assert.equal(renders.length, 0);
    ctx.handleAnnotationDraftCancelSwitch();
    assert.equal(state.userAnnotationDraft, "未保存");
    ctx.applySourceSearchInput({ ...input, value: "网络架构" });
    ctx.handleAnnotationDraftDiscardAndSwitch();
    assert.deepEqual(renders, [["网络架构", null]]);
    assert.equal(ctx.currentScopedSearch(), "网络架构");
    state.selectedMaintenanceId = "row:16";
    ctx.applySourceSearchInput({ value: "", selectionStart: 0 });
    assert.deepEqual(renders.at(-1), ["", null]);
  }
});

test("service return restores the exact focus, tab, scroll and scoped link; top-level visits start fresh", () => {
  for (const mode of ["return", "history", "guardedHistory", "topLevel"]) {
    const { ctx, state, components } = session();
    vm.runInContext(read("components/AppShell.js"), ctx);
    vm.runInContext(app.slice(app.indexOf("function setActiveView("), app.indexOf("function selectCapabilityFromRow(")), ctx);
    const route = "/capability-mapping";
    const selected = { id: "F-2", title: "应用冗余", type: "capability_focus" };
    const service = { closest: (selector) => selector === "#detail", dataset: {
      shellServiceId: "S-2", shellScopeId: "scope-2", capabilityRelationFocusId: selected.id,
    } };
    const restored = [];
    let dismissals = 0;
    components.StandardFrameworkTable = { hideTooltip: () => { dismissals++; } };
    const tree = { scrollTop: 73, scrollLeft: 0, scrollTo: ({ top }) => restored.push(top) };
    const dom = {
      annotationTooltip: { hidden: false }, shellReturn: { hidden: true },
      capabilityWorkspace: { classList: { toggle: noop }, querySelector: (s) => s === "#tree" ? tree : null },
      detail: { querySelectorAll: (selector) => [{ focus: () => restored.push(selector) }] },
    };
    ctx.document.body = { dataset: {} };
    ctx.document.getElementById = (id) => dom[id] || null;
    Object.assign(ctx, {
      CSS: { escape: String }, ensureRoutePackages: noop, updateApplicationShellChrome: noop,
      setupResizableWorkspaces: noop, applyCapabilityCatalogState: noop, setCurrentAnnotationTarget: noop,
      setHtml: noop, rememberShellVisit: noop, resolveRouteTarget: components.AppShell.getRouteTarget,
    });
    Object.assign(state, {
      activeRoute: route, activeView: "capabilities", activeUserTarget: selected, selectedCapabilityId: selected.id,
      activeCapabilityRelationTab: "technical", capability: { categories: [
        { id: "T", domains: [{ id: "D", capabilities: [{ id: "C", focuses: [{ id: "F-1" }, selected] }] }] },
      ] },
    });
    const origin = ctx.captureFocusReturn(service);
    assert.ok(origin);
    service.dataset.capabilityRelationFocusId = "F-1";
    assert.equal(ctx.captureFocusReturn(service), null);
    ctx.activateRoute("/knowledge/technical-services", { serviceOrigin: origin });
    ctx.syncShellShortcuts();
    assert.equal(dom.annotationTooltip.hidden, true);
    assert.equal(dismissals, 1);
    assert.match(dom.shellReturn.innerHTML, /data-return-to-focus.*应用冗余/);
    state.selectedCapabilityId = null;
    state.activeCapabilityRelationTab = "overview";
    if (mode === "guardedHistory") state.userAnnotationDraft = "未保存";
    ctx.activateRoute(route, mode === "return" ? { returnToFocus: true }
      : mode === "topLevel" ? { topLevel: true } : { fromBrowser: true });
    if (mode === "guardedHistory") {
      assert.equal(state.activeRoute, "/knowledge/technical-services");
      ctx.handleAnnotationDraftDiscardAndSwitch();
    }
    assert.equal(state.activeRoute, route);
    if (mode === "topLevel") {
      assert.equal(state.selectedCapabilityId, null);
      assert.deepEqual(restored, []);
      continue;
    }
    assert.equal(state.selectedCapabilityId, selected.id);
    assert.equal(state.activeCapabilityRelationTab, "technical");
    assert.deepEqual([...state.expandedCapabilityIds], ["T", "D", "C"]);
    ctx.renderCapabilityDetail(components, { selectedCapability: selected, capabilityOverview: { detailPolicy: "focus" } });
    assert.deepEqual(restored, [73, '[data-shell-service-id="S-2"][data-shell-scope-id="scope-2"]']);
  }
});

test("a matching code cannot override a mismatched object ID, grain or projection center", () => {
  const { ctx } = session();
  for (const type of ["capability_category", "capability_domain", "capability", "capability_focus"]) {
    const expected = { type, id: "current", code: "T-AS" };
    const matches = (selected, center = selected) => ctx.capabilityProjectionMatchesSelection({ selected, graph: { center } }, expected);
    assert.equal(matches(expected), true);
    assert.equal(matches({ ...expected, id: "other" }), false);
    assert.equal(matches(expected, { ...expected, id: "other" }), false);
    assert.equal(matches({ ...expected, type: "wrong" }), false);
  }
});

test("directory geometry tracks scaled pointer movement, keyboard limits, collapse and recovery", () => {
  const { ctx, state } = session();
  const listeners = new Map();
  const classes = new Set();
  const classList = { contains: (k) => classes.has(k), toggle: (k, on) => on ? classes.add(k) : classes.delete(k) };
  const workspace = { id: "capabilityWorkspace", style: {}, classList, clientWidth: 1130, querySelector: () => handle };
  const handle = { parentElement: workspace, dataset: { workspaceResizeIndex: "0" }, setAttribute: (k, v) => { handle[k] = v; } };
  ctx.workspacePanes = () => [{}, {}];
  ctx.document.getElementById = (id) => id === workspace.id ? workspace : null;
  ctx.document.documentElement = { dataset: { sapdUiScale: "1.5" } };
  ctx.document.body = { classList: { add: noop, remove: noop } };
  ctx.document.addEventListener = (name, fn) => listeners.set(name, fn);
  ctx.document.removeEventListener = (name) => listeners.delete(name);
  ctx.window.getComputedStyle = () => ({ paddingLeft: "20px", paddingRight: "20px" });
  const key = (key) => ctx.adjustWorkspaceResizeFromKeyboard({ key, preventDefault: noop }, handle);
  ctx.applyCapabilityCatalogState();
  assert.equal(workspace.style.gridTemplateColumns, "276px 6px minmax(0, 1fr)");
  ctx.beginWorkspaceResize({ preventDefault: noop, clientX: 20 }, handle);
  listeners.get("pointermove")({ clientX: 80 });
  assert.equal(state.capabilityCatalogWidth, 316);
  listeners.get("pointercancel")();
  assert.equal(listeners.size, 0);
  key("ArrowRight");
  assert.equal(handle["aria-valuenow"], "332");
  key("End");
  assert.equal(state.capabilityCatalogWidth, 504);
  assert.equal(ctx.clampCapabilityCatalogWidth(600, { clientWidth: 1700 }), 520);
  key("Home");
  assert.equal(state.capabilityCatalogWidth, 260);
  state.capabilityCatalogCollapsed = true;
  ctx.applyCapabilityCatalogState();
  assert.equal(workspace.style.gridTemplateColumns, "0 minmax(0, 1fr)");
  state.capabilityCatalogCollapsed = false;
  ctx.applyCapabilityCatalogState();
  assert.equal(workspace.style.gridTemplateColumns, "260px 6px minmax(0, 1fr)");
});

test("home excludes non-actionable build labels while settings, licence errors and MCP stay live", async () => {
  const { ctx, components, api } = session();
  vm.runInContext(read("components/AppShell.js"), ctx);
  const shell = components.AppShell;
  const badge = {};
  const appRoot = { dataset: { shellRoute: "/" } };
  ctx.document.getElementById = (id) => ({ app: appRoot, licenseStatusBadge: badge })[id] || null;
  let checks = 0;
  api.getMcpControlPanel = async () => { checks++; return { data: { running: true } }; };
  for (const display_text of ["开发环境", "无限制版"]) {
    api.getRuntimeHealth = async () => ({ data: { license: { state: "open", display_text } } });
    appRoot.dataset.shellRoute = "/";
    await shell.hydrateLicenseStatus();
    assert.equal(badge.hidden, true);
    assert.doesNotMatch(shell.renderTopBar() + shell.renderSideNavigation("/"), /开发环境|无限制版|shellVersion/);
    assert.match(shell.renderTopBar(), /id="mcpStatusMonitor"/);
    appRoot.dataset.shellRoute = "/settings/system";
    await shell.hydrateLicenseStatus();
    assert.match(badge.innerHTML, new RegExp(display_text));
    assert.equal(badge.hidden, false);
  }
  assert.equal(checks, 4);
  appRoot.dataset.shellRoute = "/";
  for (const state of ["trial", "expired", "activated", "unknown", "open"]) {
    api.getRuntimeHealth = async () => ({ data: { license: { state, display_text: "实际授权信息" } } });
    await shell.hydrateLicenseStatus();
    assert.match(badge.innerHTML, /实际授权信息/);
  }
  api.getRuntimeHealth = async () => { throw new Error("offline"); };
  await shell.hydrateLicenseStatus();
  assert.match(badge.innerHTML, /授权状态未知/);
  assert.equal(ctx.systemSettingsModel({ license: { display_text: "开发环境" } }).currentVersion, "");
  assert.equal(ctx.systemSettingsModel({ app_version: "0.5.0" }).currentVersion, "0.5.0");
});

test("a cold Issue waits for the service and supplementary rows before validating the object", async () => {
  for (const cancelled of [false, true]) {
    const { ctx, state, api } = session();
    const route = "/knowledge/technical-services";
    const row = { dataset: { maintenanceId: "service-77" } };
    const pending = new Map();
    let rows = [];
    let current = true;
    Object.assign(state, { activeRoute: route, activeMaintenancePage: "services", selectedMaintenanceId: null });
    ctx.ensureRoutePackages = async () => {};
    ctx.refreshMaintenanceAfterLoad = noop;
    ctx.renderMaintenance = () => { rows = [row]; };
    ctx.document.getElementById = (id) => id === "sourceList" ? { querySelectorAll: () => rows } : null;
    api.getMaintenanceSection = (id) => new Promise((resolve) => pending.set(id, () => resolve({ data: { section_id: id } })));
    const serviceIssue = {
      target_ref: "base:field_value:v2:%2Fknowledge%2Ftechnical-services:maintenance:services:gbt:crf:controls:1r8a8c:t0r2c1v0:1r8a8c",
      page_route: route, context_json: { v: 1, row_id: row.dataset.maintenanceId, column_id: "1" },
    };
    const ready = ctx.prepareNoteLocation(serviceIssue, () => current);
    await new Promise(setImmediate);
    assert.deepEqual([...pending.keys()].sort(), ["measures", "modules", "scopes", "services"]);
    for (const [key, release] of pending) if (key !== "measures") release();
    await new Promise(setImmediate);
    assert.equal(rows.length, 0, "do not test a partially loaded table for a missing object");
    if (cancelled) current = false;
    pending.get("measures")();
    assert.equal(await ready, !cancelled);
    assert.equal(state.selectedMaintenanceId, cancelled ? null : row.dataset.maintenanceId);
  }
});

test("cold global module search reveals the final exact row after supplemental redraws only", async () => {
  for (const resultState of ["valid", "missing", "duplicate", "navigated", "scrolled"]) {
    const { ctx, state, components } = session();
    vm.runInContext(read("components/AppShell.js"), ctx);
    ctx.resolveRouteTarget = components.AppShell.getRouteTarget;
    const listeners = new Map();
    ctx.document.addEventListener = (key, callback) => listeners.set(key, callback);
    ctx.document.removeEventListener = (key) => listeners.delete(key);
    const effects = [];
    const found = { route: "/knowledge/technical-modules", title: "运行时应用自防护（RASP）", selectedMaintenanceId: "rasp-77" };
    const timers = [];
    ctx.window.setTimeout = (callback, delay) => { if (delay <= 260) timers.push(callback); };
    let release;
    const supplemental = new Promise((resolve) => { release = resolve; });
    const target = (id) => ({
      dataset: { maintenanceId: id }, hidden: true, closest: () => null,
      scrollIntoView: ({ block }) => effects.push([id, block]),
      classList: { add: (value) => effects.push([id, value]) },
    });
    const old = target("rasp-77");
    const exact = target("rasp-77");
    let rows = [old];
    state.globalSearch = "RASP";
    state.activeMaintenancePage = "modules";
    state.pageSearches = { "standards:crf:controls": "网络架构" };
    ctx.document.getElementById = (id) => id === "sourceList" ? { querySelectorAll: () => rows } : null;
    ctx.loadDataPackage = (name) => name === "environmentWorkbench" ? supplemental : Promise.resolve();
    vm.runInContext(app.slice(app.indexOf("function revealGlobalSearchTarget("), app.indexOf("function revealEnvironmentCatalogSelection(")), ctx);
    ctx.activateGlobalSearchResult(found);
    assert.equal(state.activeRoute, "/knowledge/technical");
    assert.equal(effects.length, 0);
    rows = [target("similar-title")];
    if (resultState !== "missing") rows.push(exact);
    if (resultState === "duplicate") rows.push(target("rasp-77"));
    if (resultState === "navigated") state.activeRoute = "/workbench";
    if (resultState === "scrolled") listeners.get("wheel")();
    release();
    await new Promise(setImmediate);
    for (let attempt = 0; timers.length && attempt < 15; attempt++) timers.shift()();
    assert.equal(timers.length, 0);
    assert.equal(listeners.size, 0);
    assert.equal(old.hidden, true);
    assert.equal(state.globalSearch, "RASP");
    assert.equal(state.pageSearches["standards:crf:controls"], "网络架构");
    assert.equal(state.search, "");
    if (resultState === "valid") {
      assert.equal(exact.hidden, false);
      assert.deepEqual(effects, [["rasp-77", "center"], ["rasp-77", "global-search-target-highlight"]]);
    } else assert.deepEqual(effects, []);
  }
});

test("Escape defers to text entry and overlays and returns to the scoped maintenance trigger", () => {
  const { ctx, state, components } = session();
  vm.runInContext(read("components/AppShell.js"), ctx);
  ctx.CSS = { escape: String };
  const actions = [];
  state.activeRoute = "/knowledge/technical-services";
  const row = (standardParent) => ({ dataset: { standardParent, maintenanceId: "S" }, querySelectorAll: () => [0, 1].map((index) => ({
    focus: () => actions.push([standardParent, index]), scrollIntoView: noop,
  })) });
  const rows = [row("other"), row("match")];
  state.maintenanceDetail = { route: state.activeRoute, id: "S", trigger: { parent: "match", index: 1 } };
  ctx.document.getElementById = (id) => ({
    sourceDetailPane: { querySelector: () => ({ click: () => actions.push("close") }) },
    sourceList: { querySelectorAll: () => rows },
  })[id] || null;
  const esc = (opts = {}) => ctx.dismissMaintenanceOnEscape({ key: "Escape", target: {}, preventDefault: noop, ...opts });
  esc({ isComposing: true });
  esc({ target: { closest: () => true } });
  state.userAnnotationDrawerOpen = true;
  esc();
  state.userAnnotationDrawerOpen = false;
  assert.deepEqual(actions, []);
  esc();
  components.AppShell.restoreMaintenanceTrigger(state.maintenanceDetail, state.activeRoute);
  components.AppShell.restoreMaintenanceTrigger(state.maintenanceDetail, "/other");
  rows.push(row("match"));
  components.AppShell.restoreMaintenanceTrigger(state.maintenanceDetail, state.activeRoute);
  assert.deepEqual(actions, ["close", ["match", 1]]);
});

test("scope detail restores only the original visible row after layout", () => {
  const { ctx, components } = session();
  vm.runInContext(read("components/AppShell.js"), ctx);
  ctx.CSS = { escape: String };
  const focused = [], frames = [];
  ctx.requestAnimationFrame = fn => frames.push(fn);
  const row = {
    isConnected: true, classList: { contains: name => name === "r4-click" }, dataset: { maintenanceId: "I-US" }, getClientRects: () => [{}],
    querySelectorAll: () => [{ focus: () => focused.push("hidden button"), scrollIntoView: noop }],
    focus: () => focused.push("row"), scrollIntoView: noop,
  };
  const rows = [row];
  ctx.document.getElementById = id => id === "sourceList" ? { querySelectorAll: () => rows } : null;
  const route = "/knowledge/scopes";
  const restore = () => components.AppShell.restoreMaintenanceTrigger({ route, id: "I-US" }, route);
  restore();
  assert.deepEqual(focused, []);
  frames.shift()();
  assert.deepEqual(focused, ["row"]);
  restore();
  row.isConnected = false;
  frames.shift()();
  row.isConnected = true;
  restore();
  row.dataset.maintenanceId = "I-AP";
  frames.shift()();
  row.dataset.maintenanceId = "I-US";
  rows.push({ ...row });
  restore();
  assert.equal(frames.length, 0);
  assert.deepEqual(focused, ["row"], "do not transfer focus to a stale, ambiguous or replaced ID");
});

test("new positional standard Issues require a live knowledge version, preserving the draft on failure", async () => {
  const { ctx, state, api, calls } = session();
  vm.runInContext(app.slice(app.indexOf("function buildUserNoteContext("), app.indexOf("function currentPageAnnotationTarget(")), ctx);
  const route = "/standards/crf";
  Object.assign(state, {
    activeRoute: route, activeMaintenancePage: "standards", activeStandardFramework: "crf", activeStandardTableId: "table",
    activePageAnnotationTarget: { code: route, title: "CRF" }, userAnnotationDraft: "核查这一条要求",
  });
  const row = { dataset: { maintenanceId: "crf:table:8", standardRowCode: "" } };
  const target = { targetRef: "base:field_value:v2:original", title: "控制说明", objectType: "field_value", anchorType: "field" };
  const node = { closest: (s) => s === "[data-maintenance-id]" ? row : null };
  const draft = ctx.buildUserNoteContext(target, state.activePageAnnotationTarget, node);
  state.annotationDraftContext = draft;
  state.annotationDraftTarget = target;
  assert.equal(draft.row_id, row.dataset.maintenanceId);
  assert.equal(draft.object_id, undefined);
  for (const release of [
    async () => { throw new Error("offline"); },
    async () => ({ data: {} }),
    async () => ({ ok: false, data: { knowledge_version: "old" } }),
    () => new Promise(() => {}),
  ]) {
    api.getKnowledgeVersion = release;
    ctx.window.setTimeout = (callback, limit) => { assert.equal(limit, 1800); return setImmediate(callback); };
    ctx.window.clearTimeout = clearImmediate;
    assert.equal(await ctx.handleUserNoteCreate(), false);
    assert.equal(calls.length, 0);
    assert.equal(state.annotationDraftTarget, target);
    assert.equal(state.userAnnotationDraft, "核查这一条要求");
    assert.match(state.userNoteWriteError, /知识版本.*草稿已保留/);
  }
  api.getKnowledgeVersion = async () => ({ data: { knowledge_version: "base-current" } });
  assert.equal(await ctx.handleUserNoteCreate(), true);
  assert.equal(calls[0][1].context_json.knowledge_version, "base-current");
  assert.equal(draft.knowledge_version, undefined);
  let reads = 0;
  api.getKnowledgeVersion = async () => { reads++; };
  for (const [code, objectId] of [[route, "SDO-23"], ["/knowledge/technical-services", ""]]) {
    state.annotationDraftPage = { code, title: "目录" };
    state.annotationDraftTarget = target;
    state.userAnnotationDraft = "无需额外读取";
    state.annotationDraftContext = { v: 1, row_id: "row:8", object_id: objectId };
    assert.equal(await ctx.handleUserNoteCreate(), true);
  }
  assert.equal(reads, 0);
});

test("standard search cancellation survives the pending framework, detail table and scheduled retries", async () => {
  for (const phase of ["framework", "table", "retry", "complete"]) {
    const { ctx, state, components } = session();
    vm.runInContext(read("components/AppShell.js"), ctx);
    vm.runInContext(app.slice(app.indexOf("function revealGlobalSearchTarget("), app.indexOf("function revealEnvironmentCatalogSelection(")), ctx);
    ctx.resolveRouteTarget = components.AppShell.getRouteTarget;
    const listeners = new Map();
    const timers = new Map();
    ctx.document.addEventListener = (key, fn) => listeners.set(key, fn);
    ctx.document.removeEventListener = (key) => listeners.delete(key);
    ctx.window.setTimeout = (callback, delay) => {
      if (delay <= 260) timers.set(callback, delay);
      return callback;
    };
    ctx.window.clearTimeout = (callback) => timers.delete(callback);
    const moves = [];
    const targetRef = "standard_control:crf:T2:SDO-23";
    const row = {
      dataset: { standardRowId: "SDO-23", standardTargetRef: targetRef },
      scrollIntoView: (options) => moves.push(options.block), classList: { add: noop },
    };
    let rows = [];
    ctx.document.getElementById = (id) => id === "sourceList" ? { querySelectorAll: () => rows } : null;
    let frameworkReady, tableReady;
    state.standardFrameworkLoads.set("crf", new Promise((resolve) => { frameworkReady = resolve; }));
    ctx.activateGlobalSearchResult({ ...result, targetRef });
    await new Promise(setImmediate);
    assert.equal(listeners.size, 4);
    assert.equal(timers.size, 0);
    if (phase === "framework") listeners.get("keydown")();
    state.standardFrameworkLoads.set("crf:T2", new Promise((resolve) => { tableReady = resolve; }));
    frameworkReady();
    await new Promise(setImmediate);
    assert.equal(timers.size, 0);
    if (phase === "table") listeners.get("wheel")();
    tableReady();
    await new Promise(setImmediate);
    const [retry] = timers.keys();
    if (phase === "retry") {
      assert.equal(timers.size, 1);
      listeners.get("pointerdown")();
    }
    rows = [row];
    retry?.(); // A queued callback must also stay inert after cancellation.
    assert.deepEqual(moves, phase === "complete" ? ["center"] : []);
    assert.equal(state.pendingPageSearchReveal, null);
    assert.equal(timers.size, 0);
    assert.equal(listeners.size, 0);
  }
});

test("directory labels do not renumber fields and filtering preserves full catalogue ordinals", () => {
  const { ctx } = session();
  vm.runInContext(read("components/CapabilityDirectoryMaintenanceTable.js"), ctx);
  const header = { dataset: {} };
  const title = { matches: selector => selector === "tr.r4-table-group" };
  const row = { dataset: {} };
  const cell = { cellIndex: 1, matches: () => true, closest: selector => selector === "table" ? table : selector === "tr" ? row : cell };
  let rows = [header, title, row];
  const table = { querySelectorAll: () => rows };
  ctx.document.querySelectorAll = () => [table];
  assert.equal(ctx.annotationElementCoordinate(cell), "t0r1c1vcell");
  assert.equal(ctx.annotationTableRows(table)[1], row);
  table.matches = selector => selector === ".r4-ledger";
  row.dataset = { r4Index: "3", directoryOrdinal: "5" };
  rows = [header, row];
  assert.equal(ctx.annotationElementCoordinate(cell), "t0r5c1vcell");
  assert.equal(ctx.annotationTableRows(table)[5], row);
  assert.equal(ctx.annotationTableRows(table)[1], undefined);
  delete row.dataset.directoryOrdinal;
  assert.equal(ctx.annotationElementCoordinate(cell), "", "ambiguous item must not inherit a neighbour's position");
});

test("shared route Issues may restore only a tab belonging to that route", () => {
  const { ctx, components } = session();
  vm.runInContext(read("components/AppShell.js"), ctx);
  const route = "/knowledge/management-workflows";
  const meta = { route, objectType: "field_value", rowHash: "abc", coordinate: "t0r1c2vcell", context: [route, "maintenance", "processes"] };
  const allowed = (overrides, page_route = route) => components.AppShell.canRestoreMaintenanceTab(route, "security-works",
    { page_route, context_json: { row_id: "process-1" } }, { ...meta, ...overrides });
  assert.ok(allowed({}));
  assert.ok(allowed({}, "/knowledge/processes"));
  assert.equal(allowed({ context: [route, "maintenance", "measures"] }), false);
  assert.equal(allowed({ rowHash: "" }), false);
  assert.equal(allowed({ coordinate: "unrelated" }), false);
  assert.equal(allowed({}, "/knowledge/technical-measures"), false);
});

test("technical measures keep the business name in the Issue drawer and the original ID in the reference", () => {
  const { ctx } = session();
  const row = { id: "security_technical_measure:01", measureName: "应用程序威胁建模" };
  const target = ctx.maintenanceUserTarget({ section: "measures", selectedId: row.id, rows: [row] });
  assert.equal(target.title, row.measureName);
  assert.equal(target.targetRef, "base:security_technical_measure:" + row.id);
});

test("two Issues sharing a target keep the clicked ID across route restoration and marker refresh", () => {
  for (const [page_route, target_ref] of [
    ["/environment-mapping", "base:information_object:shared"],
    ["/standards/crf", "base:standard_control:SDO-23"],
  ]) {
    const records = ["one", "two"].map((id) => ({ ...note(id), page_route, target_ref }));
    const { ctx, state } = session(records);
    Object.assign(state, { activeRoute: page_route, activeUserNoteId: "two", activeUserNoteTargetRef: target_ref });
    assert.equal(ctx.activeUserNoteForCurrentPage()?.id, "two");
    state.activeUserNoteId = "retired";
    assert.equal(ctx.activeUserNoteForCurrentPage(), null);
    state.activeUserNoteId = "";
    assert.equal(ctx.activeUserNoteForCurrentPage(), null);
  }
});

test("an Issue on an environment object reveals its exact branch even when only the Issue text matches the filter", () => {
  const { ctx, state } = session();
  vm.runInContext(read("viewModels.js"), ctx);
  Object.assign(state, {
    activeView: "environment", activeRoute: "/environment-mapping", selectedEnvironmentId: "E1",
    selectedEnvironmentObjectId: "shared", selectedEnvironmentSegmentId: "S1", activeEnvironmentTab: "mapping",
    environmentCatalogCollapsed: true, search: "仅第一条路径",
    environmentWorkbench: { environment_scope_tree: [1, 2].map((i) => ({
      id: "E" + i, title: i === 1 ? "仅第一条路径" : "第二条路径",
      objects: [{ id: "shared", title: "共同对象", segments: [{ id: "S" + i, title: "分段" }] }],
    })) },
  });
  const record = {
    page_route: state.activeRoute, target_ref: "base:information_object:shared", body: "仅第一条路径",
    context_json: { environment_id: "E2", segment_id: "S2", object_id: "shared" },
  };
  assert.equal(ctx.restoreEnvironmentContextFromNote(record), true);
  assert.equal(state.search, "");
  assert.equal(state.environmentCatalogCollapsed, false);
  assert.deepEqual([state.selectedEnvironmentId, state.selectedEnvironmentSegmentId, state.selectedEnvironmentObjectId], ["E2", "S2", "shared"]);
  state.search = "共同对象";
  ctx.restoreEnvironmentContextFromNote(record);
  assert.equal(state.search, "共同对象");
  state.expandedEnvironmentIds.clear();
  assert.equal(ctx.restoreEnvironmentContextFromNote(record), true, "an already selected object can be inside a collapsed branch");
  assert.ok(state.expandedEnvironmentIds.has("S2"));
});

test("AP and DT stage Issues restore by ID, clear conflicting filters and disambiguate same-code navigation buttons", async () => {
  for (const [view, route, type, kind, key] of [
    ["dev-lifecycle", "/development-security", "lifecycle_application_stage", "application_security_development", "dev"],
    ["data-lifecycle", "/data-security", "lifecycle_data_process", "data", "data"],
  ]) {
    const { ctx, state } = session();
    vm.runInContext(read("viewModels.js"), ctx);
    ctx.ensureRoutePackages = async () => {};
    const filter = key + "LifecycleStageSearch";
    const selected = key === "dev" ? "selectedDevProcessId" : "selectedDataProcessId";
    Object.assign(state, {
      activeRoute: route, activeView: view, [selected]: "one", [filter]: "第一阶段",
      lifecycleWorkbench: { objects: { lifecycle_stage: {
        one: { id: "one", title: "第一阶段", code: "shared", lifecycleType: kind },
        two: { id: "two", title: "第二阶段", code: "shared", lifecycleType: kind },
      } } },
    });
    const issue = { target_ref: "base:" + type + ":shared", page_route: route, context_json: { process_id: "two" } };
    assert.equal(await ctx.prepareNoteLocation(issue, () => true), true);
    assert.equal(state[selected], "two");
    assert.equal(state[filter], "");
    const button = (lifecycleId) => ({ closest: () => ({ dataset: { lifecycleId } }) });
    assert.equal(ctx.noteMatchesBranch(issue, button("one")), false);
    assert.equal(ctx.noteMatchesBranch(issue, button("two")), true);
    state[filter] = "第二阶段";
    assert.equal(await ctx.prepareNoteLocation(issue, () => true), true);
    assert.equal(state[filter], "第二阶段");
    assert.equal(await ctx.prepareNoteLocation({ ...issue, context_json: {} }, () => true), false);
    assert.equal(await ctx.prepareNoteLocation({ ...issue, target_ref: "base:" + type + ":stale" }, () => true), false);
    assert.equal(await ctx.prepareNoteLocation({ ...issue, context_json: { process_id: "retired" } }, () => true), false);
  }
});

test("MLPS Issues require one matching clause, including legacy groups with explicit coordinates", async () => {
  const { ctx, state } = session();
  const id = "mlps-level-3";
  const code = "8.1.1安全物理环境";
  const rows = ["8.1.1.9防静电", "8.1.1.10电磁防护"].map((title, i) => {
    const rowId = id + ":" + id + ":" + (8 + i);
    const target = ctx.maintenanceRowTarget("standards", {
      id: rowId, frameworkId: id, tableId: id, values: { 等保控制项: code, 等保三级控制要求: title },
    });
    const row = {
      dataset: { maintenanceId: rowId, standardRowId: rowId, standardRowCode: code,
        annotationTargetRef: target.targetRef, annotationTitle: title },
      closest: (selector) => selector === "[data-maintenance-id]" ? row : null,
    };
    return row;
  });
  const picked = rows[1].dataset;
  assert.notEqual(rows[0].dataset.annotationTargetRef, picked.annotationTargetRef);
  Object.assign(state, {
    activeRoute: "/standards/" + id, activeMaintenancePage: "standards", activeStandardFramework: id,
    activeStandardTableId: id, standards: { frameworks: [{ id }], loadedFrameworks: { [id]: { id, rows } } },
  });
  ctx.document.getElementById = (key) => key === "sourceList" ? { querySelectorAll: () => rows } : null;
  ctx.annotationIndexEntriesForTargetRef = (ref) => rows.filter((row) => row.dataset.annotationTargetRef === ref).map((node) => ({ node }));
  ctx.ensureRoutePackages = async () => {};
  ctx.ensureStandardFrameworkTableLoaded = noop;
  ctx.isAnnotationAnchorVisible = () => true;
  const entry = {
    ...note("mlps"), anchor_type: "object", page_route: state.activeRoute,
    target_ref: picked.annotationTargetRef, object_title: picked.annotationTitle,
  };
  const legacy = { ...entry, target_ref: "base:standard_control:" + code };
  const coordinate = { framework_id: id, table_id: id, object_id: code, row_id: picked.maintenanceId, column_id: "1" };
  const verify = async (issue, hit) => {
    assert.equal(await ctx.prepareNoteLocation(issue, () => true), hit);
    assert.equal(state.selectedMaintenanceId, hit ? picked.maintenanceId : null);
    assert.equal(ctx.findAnnotationAnchorElement(issue), hit ? rows[1] : null);
  };
  await verify(entry, true);
  await verify({ ...legacy, context_json: coordinate }, true);
  await verify(legacy, false);
  await verify({ ...legacy, context_json: { ...coordinate, row_id: rows[0].dataset.maintenanceId } }, false);
  await verify({ ...entry, object_title: "已变更" }, false);
  await verify({ ...entry, target_ref: "base:standard_control:retired" }, false);
  rows.push({ ...rows[1] });
  await verify(entry, false);
});

test("leaving maturity with a pending edit preserves the two history entries on cancellation and resumes the same traversal", () => {
  const { ctx, state, components } = session();
  const project = "/workbench/maturity/editing";
  const list = "/workbench/maturity";
  const history = [list, project, "/knowledge/scopes"];
  let position = 1;
  const moves = [];
  ctx.window.history = {
    get state() { return { sapdDepth: position }; },
    go(delta) { moves.push(delta); },
  };
  ctx.routeFromBrowserLocation = () => history[position];
  let pending;
  let dirty = true;
  components.MaturityAssessmentWorkbench = {
    deferNavigation(resume) {
      if (!dirty) return false;
      pending = resume;
      return true;
    },
  };
  ctx.activateRoute(project);
  for (const direction of [-1, 1, -1]) {
    position += direction;
    ctx.restoreRouteFromLocation(); // popstate
    ctx.restoreRouteFromLocation(); // hashchange before history.go() has moved
    assert.equal(state.activeRoute, project);
    assert.equal(moves.at(-1), -direction);
    position += moves.at(-1);
    ctx.restoreRouteFromLocation();
    assert.equal(position, 1);
  }
  dirty = false;
  pending();
  position += moves.at(-1);
  assert.equal(position, 0);
  ctx.restoreRouteFromLocation();
  assert.equal(state.activeRoute, list);
  assert.deepEqual(moves, [1, -1, 1, -1]);
});

test("maturity route guard ignores stale callbacks, other workspaces and same-project refresh", () => {
  const { ctx, state, components } = session();
  const project = "/workbench/maturity/project-A";
  let pending;
  components.MaturityAssessmentWorkbench = {
    deferNavigation(resume) { pending = resume; return true; },
  };
  ctx.activateRoute(project);
  ctx.activateRoute(project);
  assert.equal(pending, undefined);
  ctx.activateRoute("/knowledge/scopes");
  assert.equal(state.activeRoute, project);
  state.activeRoute = "/workbench/maturity/project-B";
  pending();
  assert.equal(state.activeRoute, "/workbench/maturity/project-B");
  components.MaturityAssessmentWorkbench.deferNavigation = () => false;
  ctx.activateRoute("/knowledge/scopes");
  assert.equal(state.activeRoute, "/knowledge/scopes");
});

test("deferred search resumes the complete result after confirmation, preserving the local guide route and standard row", () => {
  for (const item of [result, { route: "/guides", selectedContentId: "guide-2", title: "本地指南" }]) {
    const { ctx, state, components, calls } = session();
    const project = "/workbench/maturity/editing";
    ctx.activateRoute(project);
    Object.assign(state, { selectedMaintenanceId: "before", selectedContentId: "guide-1" });
    let pending;
    let dirty = true;
    components.MaturityAssessmentWorkbench = {
      deferNavigation(action) {
        if (!dirty) return false;
        pending = action;
        return true;
      },
    };
    ctx.renderContent = noop;
    const resolve = ctx.resolveRouteTarget;
    const routes = [];
    ctx.resolveRouteTarget = (route) => {
      routes.push(route);
      return route.startsWith("/guides") ? { view: "content", route: "/guides" } : resolve(route);
    };
    calls.length = 0;
    ctx.activateGlobalSearchResult(item);
    assert.equal(state.activeRoute, project);
    assert.equal(state.selectedMaintenanceId, "before");
    assert.equal(state.selectedContentId, "guide-1");
    assert.equal(calls.length, 0);
    dirty = false;
    pending();
    assert.equal(state.activeRoute, item.route);
    const requested = item.selectedContentId ? "/guides?collection=local" : item.route;
    assert.ok(routes.filter((route) => route === requested).length >= 2);
    assert.deepEqual(calls.filter(([kind]) => kind === "route"), [["route", requested]]);
    if (item.selectedContentId) assert.equal(state.selectedContentId, "guide-2");
    else assert.equal(state.selectedMaintenanceId, "SDO-23");
  }
});

test("Issue guards preserve the list during Back and Forward, with or without a pending L2 edit", async () => {
  for (const action of ["cancel", "discard", "save", "issue-only", "standard", "standard-save"]) {
    const { ctx, state, components, calls } = session();
    const standard = action.startsWith("standard");
    const list = standard ? "/workbench/annotations" : "/workbench/maturity";
    const project = standard ? "/standards/crf" : list + "/project-A";
    const original = ["/knowledge/scopes", list, project];
    const history = [...original];
    let position = 2;
    const moves = [];
    ctx.window.history = {
      get state() { return { sapdDepth: position }; },
      go(delta) { moves.push(delta); },
    };
    ctx.routeFromBrowserLocation = () => history[position];
    ctx.syncBrowserRoute = (route, { replace } = {}) => {
      if (replace) history[position] = route;
      else history.splice(++position, history.length, route);
    };
    const traverse = (delta) => {
      position += delta;
      ctx.restoreRouteFromLocation(); // popstate
      ctx.restoreRouteFromLocation(); // hashchange, before queued go() runs
      assert.deepEqual(history, original);
    };
    const complete = (delta) => {
      assert.deepEqual(moves.splice(0), [delta]);
      traverse(delta);
      assert.equal(state.activeRouteDepth, position);
      assert.equal(state.activeRoute, history[position]);
    };
    ctx.activateRoute(project, { fromBrowser: true });
    state.userAnnotationDraft = "Issue on project A";
    ctx.captureNewIssueTarget(state.activeUserTarget);
    let dirty = !standard && action !== "issue-only";
    let proceed;
    components.MaturityAssessmentWorkbench = {
      deferNavigation(resume) {
        if (!dirty) return false;
        assert.equal(proceed, undefined, "the second browser event must not reopen the dialog");
        proceed = resume;
        return true;
      },
    };

    traverse(-1);
    complete(1);
    assert.ok(state.pendingAnnotationAction);
    assert.equal(proceed, undefined);
    ctx.handleAnnotationDraftCancelSwitch();
    assert.equal(state.userAnnotationDraft, "Issue on project A");
    assert.equal(position, 2);
    assert.deepEqual(moves, []);

    if (action === "cancel") ctx.clearNewIssueDraft();
    traverse(-1);
    complete(1);
    if (action.endsWith("save")) await ctx.handleAnnotationDraftSaveAndSwitch();
    else if (action !== "cancel") ctx.handleAnnotationDraftDiscardAndSwitch();
    assert.equal(calls.filter(([kind]) => kind === "create").length, Number(action.endsWith("save")));
    assert.equal(state.userAnnotationDraft, "");
    if (dirty) {
      assert.equal(typeof proceed, "function");
      assert.deepEqual(moves, [], "opening the L2 dialog must leave the history position unchanged");
      if (action !== "save") {
        proceed = undefined; // choose to stay, then try Back again
        traverse(-1);
        complete(1);
      }
      dirty = false;
      proceed();
    }
    complete(-1);
    assert.equal(state.activeRoute, list);
    traverse(1);
    assert.equal(state.activeRoute, project);
    assert.deepEqual(moves, []);
  }
});
