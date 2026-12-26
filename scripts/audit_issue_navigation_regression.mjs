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
  assert.equal((html.match(/class="dashboard-domain"/g) || []).length, 8);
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

test("late service relationships retain the explicit inspector and in-flight evidence without reopening a closed or stale target", async () => {
  const { ctx, state, components, api } = session();
  const frames = [];
  let pressing = true;
  let open = false;
  let finish;
  const row = { id: "S", canonical_ref: "service:S" };
  const model = { section: "services", selectedId: row.id, rows: [row], detailPanel: { title: "T" } };
  const source = { querySelector: () => ({ open: true, contains: () => false }) };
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
  vm.runInContext(app.slice(app.indexOf("function renderMaintenance(options"), app.indexOf("function setCapabilityDirectoryExpansion")), ctx);
  ctx.refreshMaintenanceAfterLoad();
  ctx.refreshMaintenanceAfterLoad();
  assert.equal(frames.length, 1);
  frames.shift()();
  assert.equal(frames.length, 1, "defer painting until the pressed button has delivered its click");
  pressing = false;
  ctx.renderMaintenance({ detailId: row.id });
  const detail = state.maintenanceDetail;
  assert.ok(open && detail?.id === row.id);
  api.getSourceEvidence = () => new Promise((resolve) => { finish = resolve; });
  api.getKnowledgeVersion = async () => ({ data: { knowledge_version: "v1" } });
  const readSource = ctx.readMaintenanceEvidence(detail);
  model.detailPanel = { title: "T", sections: ["supplemental"] };
  frames.shift()();
  assert.equal(state.maintenanceDetail, detail);
  assert.equal(detail.panel, model.detailPanel);
  finish({ data: { knowledgeVersion: "v1", definition: "S definition" } });
  await readSource;
  assert.equal(detail.evidence.status, "ready");
  assert.equal(detail.evidence.open, true);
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
