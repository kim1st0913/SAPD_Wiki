const DIRECTORY_PANE_METRICS = window.sapdComponents?.AppShell?.directoryPaneMetrics || {
  defaultWidth: 276,
  minWidth: 260,
  maxWidth: 520,
  handleWidth: 6,
};
const CAPABILITY_WORKBENCH_MIN_WIDTH = 580;

const state = {
  capability: null,
  capabilityWorkbench: null,
  capabilityWorkbenchViewModel: null,
  capabilityInitial: null,
  capabilityProjection: null,
  capabilityWorkspaceView: null,
  sharedLookups: null,
  environmentWorkbench: null,
  environmentWorkbenchViewModel: null,
  environmentDictionary: null,
  lifecycle: null,
  lifecycleWorkbench: null,
  lifecycleWorkbenchViewModel: null,
  analyticsSummary: null,
  dashboardKnowledgeSummary: null,
  content: null,
  guidePackages: {},
  maturityModelGuideActiveSection: "method",
  maturityModelGuidePendingSection: "",
  standards: null,
  maintenanceIndex: null,
  maintenanceKnowledge: null,
  activeView: "overview",
  activeRoute: "/",
  capabilityCatalogCollapsed: false,
  capabilityCatalogWidth: DIRECTORY_PANE_METRICS.defaultWidth,
  capabilityCatalogNarrowExpanded: false,
  devLifecycleCatalogCollapsed: false,
  expandedCapabilityIds: new Set(),
  expandedEnvironmentIds: new Set(),
  expandedSelectionId: null,
  expandedEnvironmentSelectionId: null,
  activeMaintenancePage: "scopes",
  settingsSystem: null,
  settingsPathPending: "",
  mcpControlSnapshot: null,
  mcpReadState: Object.fromEntries(["service", "connections", "audit"].map((key) => [
    key, { status: "idle", loadedAt: "", error: "" },
  ])),
  mcpControlLoading: false,
  mcpControlLoaded: false,
  mcpControlError: "",
  mcpAuditPage: 1,
  mcpPendingAction: "",
  mcpControlNotice: null,
  settingsRuntimeHealth: null,
  settingsRuntimeHealthLoading: false,
  settingsRuntimeHealthLoaded: false,
  settingsRuntimeHealthError: "",
  activeReferenceTab: "gbt",
  activeStandardFramework: "mlps-level-3",
  activeStandardTableId: "",
  activeContentPage: "html",
  selectedCapabilityId: null,
  activeCapabilityRelationTab: "overview",
  lastCapabilityRelationSelectionId: "",
  selectedEnvironmentId: null,
  selectedEnvironmentSegmentId: null,
  selectedEnvironmentObjectId: null,
  selectedEnvironmentRowId: null,
  activeEnvironmentTab: "topology",
  environmentCatalogCollapsed: false,
  selectedDevProcessId: null,
  selectedDataProcessId: null,
  devLifecycleStageSearch: "",
  dataLifecycleStageSearch: "",
  selectedMaintenanceId: null,
  maintenanceDetail: null,
  selectedContentId: null,
  selectedContentSlideIndex: 0,
  activeModelingLanguageTab: "overview",
  modelingPosterLightboxTarget: null,
  modelingPosterLightboxZoom: 1,
  modelingPosterLightboxDragging: false,
  contentSlideScrollMode: "preserve",
  standardFrameworkLoads: new Map(),
  standardFrameworkLoadErrors: new Map(),
  maintenanceSectionLoads: new Map(),
  loadedMaintenanceSections: new Set(),
  maintenanceSectionStaleReloads: new Set(),
  loadedPackages: new Set(),
  packageLoads: new Map(),
  packageLoadErrors: new Map(),
  capabilityProjectionRequestSeq: 0,
  activeCapabilityProjectionRequest: null,
  capabilityProjectionRequests: new Map(),
  capabilityProjectionLoadResults: new Map(),
  annotationContextLoads: new Map(),
  userFavorites: [],
  userFavoritesByRef: new Map(),
  userFavoritesLoaded: false,
  userFavoriteLoadPromise: null,
  userNotes: [],
  userNoteIndex: null,
  userNotesLoaded: false,
  userNotesLoadError: "",
  userNotesRevision: 0,
  annotationSwitchSaving: false,
  userNoteWriteError: "",
  userNoteDeleteId: "",
  userNotesLoadPromise: null,
  userNotesExporting: false,
  userNotesExportStatus: null,
  workbenchIssueExporting: false,
  workbenchIssueExportStatus: null,
  workbenchIssueStatusFilter: "全部",
  workbenchIssuePageFilter: "全部",
  workbenchIssuePriorityFilter: "全部",
  workbenchIssueSearch: "",
  workbenchSelectedIssueId: "",
  workbenchSelectedIssueIds: new Set(),
  workbenchIssueSortKey: "updated",
  workbenchIssueSortDirection: "desc",
  workbenchPendingDeleteIssueId: "",
  workbenchIssueSaving: false,
  workbenchIssueDraft: null,
  workbenchIssueReturn: null,
  workbenchIssueNotice: null,
  workbenchIssueRestore: null,
  activeUserTarget: null,
  activePageAnnotationTarget: null,
  userAnnotationDrawerOpen: false,
  userAnnotationDraft: "",
  annotationDraftTarget: null,
  annotationDraftPage: null,
  annotationDraftContext: null,
  userAnnotationExpandedNoteIds: new Set(),
  userAnnotationEditingNoteId: "",
  userAnnotationEditDraft: "",
  pendingAnnotationAction: null,
  pendingAnnotationTargetLabel: "",
  annotationContextMenu: null,
  userWriteStatus: { state: "idle", savingTargetRef: "" },
  activeUserNoteId: "",
  activeUserNoteTargetRef: "",
  activeUserNoteAnchorType: "",
  annotationMarkerFrame: 0,
  annotationMarkerTimers: [],
  annotationSurfaceObserver: null,
  annotationAnchorIndex: null,
  annotationHiddenAnchorIndex: null,
  annotationNoteIndex: null,
  annotationJumpFailure: null,
  annotationJumpToken: 0,
  globalSearch: "",
  globalSearchOpen: false,
  globalSearchLoading: false,
  globalSearchResults: [],
  globalSearchResultStats: null,
  globalSearchRequestSeq: 0,
  globalSearchStandardsReady: false,
  globalSearchLoadedQuery: "",
  globalSearchPageLoading: false,
  globalSearchPageResults: [],
  globalSearchPageResultStats: null,
  globalSearchPageLoadedQuery: "",
  globalSearchPageLoadedFilter: "全部",
  globalSearchPageLoadedIndex: 0,
  globalSearchPageRequestSeq: 0,
  globalSearchPageFilter: "全部",
  globalSearchPageSelectedKey: "",
  globalSearchRestoreFocus: false,
  globalSearchPageIndex: 1,
  globalSearchPageScrollPositions: {},
  searchHistoryExpandedKind: "",
  search: "",
  pageSearches: {},
  pendingPageSearchReveal: null,
  pageSearchNavigation: { scope: "", query: "", index: 0, count: 0 },
  pageSearchMatchSets: {},
  maintenanceSearchPositions: {},
  composingSearchInputId: "",
  pageHeaderSummary: [],
  pageHeaderNote: "",
  relationshipFilters: {},
  relationshipColumnWidths: [190, 180, 150, 160, 160, 150, 130, 160],
};

const modelingPosterDragState = {
  active: false,
  pointerId: null,
  startX: 0,
  startY: 0,
  scrollLeft: 0,
  scrollTop: 0,
};

const environmentBasemapDragState = {
  active: false,
  pointerId: null,
  startX: 0,
  startY: 0,
  panX: 0,
  panY: 0,
  moved: false,
  suppressNextClick: false,
};

const TEXT_SELECTION_CLICK_EXEMPT_SELECTOR = [
  "input",
  "textarea",
  "select",
  "option",
  "[contenteditable='true']",
  "[data-allow-selection-click]", "[data-content-slide-index]", "[data-content-slide-step]",
].join(", ");

const TEXT_SELECTION_DRAG_SURFACE_SELECTOR = [
  ".workspace-resizer",
  ".relationship-column-resizer",
  ".network-graph-canvas",
  "[data-environment-basemap-viewport]",
  ".modeling-poster-lightbox-scroll",
  ".basemap-lab-viewport",
  ".environment-object-funnel-viewport",
].join(", ");

function activeTextSelection() {
  const selection = window.getSelection?.();
  if (!selection || selection.isCollapsed || !selection.rangeCount) return null;
  const selectedText = String(selection.toString() || "").trim();
  if (!selectedText) return null;
  return selection;
}

function selectionIntersectsNode(selection, node) {
  if (!selection || !node) return false;
  for (let index = 0; index < selection.rangeCount; index += 1) {
    try {
      if (selection.getRangeAt(index).intersectsNode(node)) return true;
    } catch (_) {
      // Some SVG or detached nodes cannot be tested by Range.intersectsNode.
    }
  }
  return false;
}

function shouldSuppressClickForTextSelection(event) {
  const target = event.target;
  if (!target?.closest) return false;
  if (target.closest(TEXT_SELECTION_CLICK_EXEMPT_SELECTOR)) return false;
  if (target.closest(TEXT_SELECTION_DRAG_SURFACE_SELECTOR)) return false;
  const selection = activeTextSelection();
  if (!selection) return false;
  const clickableHost = target.closest(
    [
      "[data-app-route]",
      "[data-review-item]",
      "[data-search-page-result]",
      "[data-global-search-result]",
      "[data-capability-id]",
      "[data-maintenance-id]",
      "[data-environment-id]",
      "[data-environment-segment-id]",
      "[data-environment-object-id]",
      "[data-environment-row-id]",
      "[data-content-id]",
      "[data-lifecycle-kind]",
      "[data-source-page]",
      "[data-reference-tab]",
      ".catalog-row",
      ".source-nav-button",
      ".tree-row",
      "tr",
    ].join(", "),
  );
  return Boolean(clickableHost && selectionIntersectsNode(selection, clickableHost));
}

function suppressClickIfTextSelection(event) {
  if (!shouldSuppressClickForTextSelection(event)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}

function searchScopeForCurrentState() {
  if (state.activeView === "capabilities") return "capability-mapping";
  if (state.activeView === "environment") return "environment-mapping";
  if (state.activeView === "dev-lifecycle") return "development-security";
  if (state.activeView === "data-lifecycle") return "data-security";
  if (state.activeView === "maintenance") {
    if (state.activeMaintenancePage === "standards") {
      return `standards:${state.activeStandardFramework || ""}:${state.activeStandardTableId || ""}`;
    }
    return `knowledge:${state.activeMaintenancePage || ""}:${state.activeReferenceTab || ""}`;
  }
  if (state.activeView === "workbench") return `workbench:${state.activeRoute || "/workbench"}`;
  if (state.activeView === "content") return `content:${state.activeRoute || state.activeContentPage || ""}`;
  if (state.activeView === "placeholder") return `placeholder:${state.activeRoute || ""}`;
  return state.activeView || "overview";
}

function currentScopedSearch() {
  const scope = searchScopeForCurrentState();
  return text(state.pageSearches?.[scope] || "").trim();
}

function restoreScopedSearch() {
  state.search = currentScopedSearch();
}

function setScopedSearch(value) {
  const scope = searchScopeForCurrentState();
  const nextValue = text(value).trim();
  state.search = nextValue;
  state.pageSearches = { ...(state.pageSearches || {}), [scope]: nextValue };
}

const SEARCH_COMPOSITION_INPUT_SELECTOR = [
  "#searchInput",
  "#capabilitySearchInput",
  "#sourceSearchInput",
  "#environmentSearchInput",
  "#devLifecycleStageSearch",
  "#dataLifecycleStageSearch",
  "[data-relation-filter]",
  "[data-review-filter-control='search']",
].join(", ");

const SEARCH_HISTORY_INPUT_SELECTOR = [
  "#searchInput",
  "#capabilitySearchInput",
  "#sourceSearchInput",
  "#environmentSearchInput",
  "#devLifecycleStageSearch",
  "#dataLifecycleStageSearch",
  "#workbenchIssueSearchInput",
].join(", ");

function isManagedSearchInput(target) {
  return Boolean(target?.matches?.(SEARCH_COMPOSITION_INPUT_SELECTOR));
}

function isComposingSearchInput(event) {
  const target = event?.target;
  return Boolean(event?.isComposing || target?.dataset?.searchComposing === "true" || (target?.id && state.composingSearchInputId === target.id));
}

function restoreSearchInputFocus(inputId = "", cursor = null) {
  if (!inputId) return;
  requestAnimationFrame(() => {
    const input = $(inputId);
    if (!input) return;
    input.focus({ preventScroll: true });
    if (Number.isFinite(Number(cursor)) && typeof input.setSelectionRange === "function") {
      const offset = Math.max(0, Math.min(Number(cursor), text(input.value).length));
      input.setSelectionRange(offset, offset);
    }
  });
}

function queuePageSearchReveal(value, scope = searchScopeForCurrentState(), options = {}) {
  const query = text(value).trim();
  const current = state.pageSearchNavigation || {}, revealOptions = options && typeof options === "object" ? options : {};
  const activeIndex = current.scope === scope && current.query === query ? Number(current.index) || 0 : 0;
  const index = Number.isFinite(Number(revealOptions.index)) ? Number(revealOptions.index) : activeIndex;
  state.pageSearchNavigation = query ? { scope, query, index: activeIndex, count: 0 } : { scope, query: "", index: 0, count: 0 };
  state.pendingPageSearchReveal = query ? { ...revealOptions, scope, query, index } : null;
  if (!query) { clearPageSearchHighlights(); updatePageSearchControls(); }
}

function pageSearchQueryForScope(scope = searchScopeForCurrentState()) {
  if (scope === "development-security") return text(state.devLifecycleStageSearch).trim();
  if (scope === "data-security") return text(state.dataLifecycleStageSearch).trim();
  if (scope === "workbench:/workbench/annotations") return text(state.workbenchIssueSearch).trim();
  if (scope === searchScopeForCurrentState()) return text(state.search || currentScopedSearch()).trim();
  return text(state.pageSearches?.[scope] || "").trim();
}

function clearPageSearchMatchSet(scope = searchScopeForCurrentState()) {
  const nextSets = { ...(state.pageSearchMatchSets || {}) };
  delete nextSets[scope];
  state.pageSearchMatchSets = nextSets;
}

function pageSearchMatchSet(scope = searchScopeForCurrentState(), query = pageSearchQueryForScope(scope)) {
  const set = state.pageSearchMatchSets?.[scope] || null;
  const normalizedQuery = text(query).trim();
  if (!set || !normalizedQuery || text(set.query).trim() !== normalizedQuery) return null;
  return set;
}

function setPageSearchMatchSet(scope = searchScopeForCurrentState(), query = "", matches = [], activeId = "") {
  const normalizedQuery = text(query).trim();
  if (!normalizedQuery) {
    clearPageSearchMatchSet(scope);
    if (state.pageSearchNavigation?.scope === scope) state.pageSearchNavigation = { scope, query: "", index: 0, count: 0 };
    return;
  }
  const normalizedMatches = list(matches)
    .map((match) => ({
      ...match,
      id: text(match?.id).trim(),
      title: text(match?.title || match?.label || match?.code).trim(),
    }))
    .filter((match) => match.id);
  state.pageSearchMatchSets = {
    ...(state.pageSearchMatchSets || {}),
    [scope]: { query: normalizedQuery, matches: normalizedMatches },
  };
  const selectedIndex = Math.max(0, normalizedMatches.findIndex((match) => match.id === text(activeId).trim()));
  const count = normalizedMatches.length;
  state.pageSearchNavigation = { scope, query: normalizedQuery, index: count ? selectedIndex : 0, count };
  if (state.pendingPageSearchReveal?.scope === scope && state.pendingPageSearchReveal.query === normalizedQuery) {
    state.pendingPageSearchReveal.displayIndex = count ? selectedIndex : 0;
    state.pendingPageSearchReveal.displayCount = count;
    state.pendingPageSearchReveal.index = Number.isFinite(Number(state.pendingPageSearchReveal.index)) ? Number(state.pendingPageSearchReveal.index) : 0;
  }
}

function routeHasPageSearch(route = state.activeRoute) {
  const value = text(route).trim();
  return (
    value === "/capability-mapping" ||
    value === "/environment-mapping" ||
    value.startsWith("/knowledge/") ||
    value.startsWith("/standards/") ||
    value.startsWith("/guides/")
  );
}

function clearScopedSearchForCurrentDestination() {
  const scope = searchScopeForCurrentState();
  const pageSearches = { ...(state.pageSearches || {}) };
  if (scope && Object.prototype.hasOwnProperty.call(pageSearches, scope)) {
    delete pageSearches[scope];
    state.pageSearches = pageSearches;
  }
  state.search = "";
  if (state.pendingPageSearchReveal?.scope === scope) state.pendingPageSearchReveal = null;
}

function clearDestinationSearchForGlobalActivation(route = "") {
  clearScopedSearchForCurrentDestination();
  if (route === "/development-security") state.devLifecycleStageSearch = "";
  if (route === "/data-security") state.dataLifecycleStageSearch = "";
  syncSearchInputs();
}

function searchTextForActivatedResult(result = {}) {
  return cleanGlobalSearchDisplayText(result.targetText || result.title || result.code || state.globalSearch);
}

function syncSearchInputs() {
  const globalInput = $("searchInput");
  if (globalInput && globalInput.value !== state.globalSearch) globalInput.value = state.globalSearch;
  const capabilityInput = $("capabilitySearchInput");
  if (capabilityInput && capabilityInput.value !== state.search) capabilityInput.value = state.search;
  const sourceInput = $("sourceSearchInput");
  if (sourceInput && sourceInput.value !== state.search) sourceInput.value = state.search;
  const environmentInput = $("environmentSearchInput");
  if (environmentInput && environmentInput.value !== state.search) environmentInput.value = state.search;
}

const GLOBAL_SEARCH_MIN_QUERY_LENGTH = 1;
const GLOBAL_SEARCH_RESULT_LIMIT = 40;
const GLOBAL_SEARCH_PAGE_RESULT_LIMIT = 120;
const GLOBAL_SEARCH_PAGE_SIZE = 20;
const SEARCH_HISTORY_STORAGE_KEY = "sapd-wiki-search-history-v1";
const SEARCH_HISTORY_MAX_ITEMS = 10;
const SEARCH_HISTORY_COLLAPSED_ITEMS = 5;
const globalSearchIndexQueryCache = new Map();
const searchHistoryCommitTimers = new Map();
let globalSearchPageScrollPersistTimer = 0;
let searchHistoryMemoryStore = null;

function safeSearchHistoryStore() {
  if (searchHistoryMemoryStore) return searchHistoryMemoryStore;
  try {
    const raw = window.localStorage?.getItem(SEARCH_HISTORY_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    searchHistoryMemoryStore = parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    searchHistoryMemoryStore = {};
  }
  return searchHistoryMemoryStore;
}

function persistSearchHistoryStore(store = safeSearchHistoryStore()) {
  searchHistoryMemoryStore = store && typeof store === "object" ? store : {};
  try {
    window.localStorage?.setItem(SEARCH_HISTORY_STORAGE_KEY, JSON.stringify(searchHistoryMemoryStore));
  } catch {
    // localStorage can be unavailable in strict local previews; in-memory history still works.
  }
}

function searchHistoryKindForInput(input) {
  const id = text(input?.id).trim();
  const declaredKind = text(input?.dataset?.searchHistoryKind).trim();
  if (declaredKind && input?.matches?.(SEARCH_HISTORY_INPUT_SELECTOR)) return declaredKind;
  if (id === "searchInput") return "global";
  if (id === "capabilitySearchInput") return "capability";
  if (id === "environmentSearchInput") return "environment";
  if (id === "devLifecycleStageSearch") return "lc-ap";
  if (id === "dataLifecycleStageSearch") return "lc-dt";
  if (id === "sourceSearchInput") return sourceSearchHistoryKind();
  if (id === "workbenchIssueSearchInput") return "workbench-issues";
  return "";
}

function searchHistoryTitle(kind = "") {
  const titles = {
    global: "全局搜索记录",
    capability: "安全能力页搜索记录",
    environment: "信息化环境页搜索记录",
    "lc-ap": "LC-AP 页搜索记录",
    "lc-dt": "LC-DT 页搜索记录",
    knowledge: "知识库页搜索记录",
    standards: "标准 / 框架页搜索记录",
    guides: "指南页搜索记录",
    "workbench-issues": "Issue 筛选记录",
  };
  return titles[text(kind).trim()] || "页面内搜索记录";
}

function searchHistoryItems(kind = "") {
  return list(safeSearchHistoryStore()[kind]).map((item) => text(item).trim()).filter(Boolean).slice(0, SEARCH_HISTORY_MAX_ITEMS);
}

function setSearchHistoryItems(kind = "", items = []) {
  const targetKind = text(kind).trim();
  if (!targetKind) return;
  const store = { ...safeSearchHistoryStore() };
  store[targetKind] = list(items).map((item) => text(item).trim()).filter(Boolean).slice(0, SEARCH_HISTORY_MAX_ITEMS);
  persistSearchHistoryStore(store);
}

function refreshSearchHistoryPanelForKind(kind = "") {
  const targetKind = text(kind).trim();
  const panel = document.getElementById("searchHistoryPanel");
  if (!targetKind || !panel || panel.hidden || text(panel.dataset.searchHistoryKind).trim() !== targetKind) return;
  const inputId = text(panel.dataset.searchHistoryInputId).trim();
  const sourceInput = inputId ? $(inputId) : null;
  if (sourceInput?.matches?.(SEARCH_HISTORY_INPUT_SELECTOR)) renderSearchHistoryPanel(sourceInput);
}

function clearSearchHistoryCommitTimer(key = "") {
  const targetKey = text(key).trim();
  if (!targetKey) return;
  window.clearTimeout(searchHistoryCommitTimers.get(targetKey));
  searchHistoryCommitTimers.delete(targetKey);
}

function clearSearchHistoryCommitTimersForKind(kind = "") {
  const targetKind = text(kind).trim();
  if (!targetKind) return;
  document.querySelectorAll(SEARCH_HISTORY_INPUT_SELECTOR).forEach((input) => {
    if (searchHistoryKindForInput(input) === targetKind) clearSearchHistoryCommitTimer(input.id || targetKind);
  });
  clearSearchHistoryCommitTimer(targetKind);
}

function rememberSearchQuery(kind = "", query = "", options = {}) {
  const targetKind = text(kind).trim();
  const value = text(query).trim();
  if (!targetKind || !value) return;
  const nextItems = [value, ...searchHistoryItems(targetKind).filter((item) => item !== value)].slice(0, SEARCH_HISTORY_MAX_ITEMS);
  setSearchHistoryItems(targetKind, nextItems);
  if (options.refresh !== false) refreshSearchHistoryPanelForKind(targetKind);
}

function rememberCommittedSearchQuery(kind = "", query = "", options = {}) {
  const targetKind = text(kind).trim();
  const value = text(query).trim();
  if (!targetKind || !value) return;
  clearSearchHistoryCommitTimersForKind(targetKind);
  rememberSearchQuery(targetKind, value, options);
}

function globalSearchQueryHasLoaded(value = "") {
  const query = text(value).trim();
  if (query.length < GLOBAL_SEARCH_MIN_QUERY_LENGTH) return false;
  return text(state.globalSearchLoadedQuery).trim() === query || text(state.globalSearchPageLoadedQuery).trim() === query;
}

function commitLoadedSearchHistoryForInput(input) {
  const kind = searchHistoryKindForInput(input);
  const value = text(input?.value).trim();
  if (kind !== "global" || !globalSearchQueryHasLoaded(value)) return;
  rememberCommittedSearchQuery(kind, value, { refresh: false });
}

function scheduleSearchHistoryCommit(input, query = text(input?.value).trim()) {
  const kind = searchHistoryKindForInput(input);
  if (!kind) return;
  const key = input?.id || kind;
  window.clearTimeout(searchHistoryCommitTimers.get(key));
  searchHistoryCommitTimers.set(
    key,
    window.setTimeout(() => {
      searchHistoryCommitTimers.delete(key);
      rememberSearchQuery(kind, query);
    }, 700),
  );
}

function removeSearchHistoryItem(kind = "", query = "") {
  const target = text(query).trim();
  setSearchHistoryItems(kind, searchHistoryItems(kind).filter((item) => item !== target));
}

function clearSearchHistory(kind = "") {
  setSearchHistoryItems(kind, []);
}

function ensureSearchHistoryPanel() {
  let panel = document.getElementById("searchHistoryPanel");
  if (!panel) {
    document.body.insertAdjacentHTML("beforeend", '<div id="searchHistoryPanel" class="search-history-panel" hidden></div>');
    panel = document.getElementById("searchHistoryPanel");
  }
  return panel;
}

function hideSearchHistoryPanel() {
  const panel = document.getElementById("searchHistoryPanel");
  if (!panel) return;
  panel.hidden = true;
  panel.innerHTML = "";
}

function renderSearchHistoryPanel(input) {
  if (!input?.matches?.(SEARCH_HISTORY_INPUT_SELECTOR)) return;
  const kind = searchHistoryKindForInput(input);
  commitLoadedSearchHistoryForInput(input);
  const items = searchHistoryItems(kind);
  const panel = ensureSearchHistoryPanel();
  if (!kind || !items.length) {
    hideSearchHistoryPanel();
    return;
  }
  const expanded = state.searchHistoryExpandedKind === kind;
  const visibleItems = expanded ? items : items.slice(0, SEARCH_HISTORY_COLLAPSED_ITEMS);
  const rect = input.getBoundingClientRect();
  const panelWidth = Math.round(Math.min(Math.max(rect.width, 260), Math.max(260, window.innerWidth - 24)));
  const panelLeft = Math.round(Math.min(Math.max(12, rect.left), Math.max(12, window.innerWidth - panelWidth - 12)));
  panel.hidden = false;
  panel.dataset.searchHistoryKind = kind;
  panel.dataset.searchHistoryInputId = input.id || "";
  panel.style.left = `${panelLeft}px`;
  panel.style.top = `${Math.round(rect.bottom + 8)}px`;
  panel.style.width = `${panelWidth}px`;
  panel.innerHTML = `
    <div class="search-history-head">
      <strong>${escapeHtml(searchHistoryTitle(kind))}</strong>
      <button type="button" data-search-history-clear="${escapeHtml(kind)}">清空</button>
    </div>
    <div class="search-history-list" role="listbox">
      ${visibleItems
        .map(
          (item) => `
            <div class="search-history-row" role="option">
              <button class="search-history-pick" type="button" data-search-history-pick="${escapeHtml(item)}">${escapeHtml(item)}</button>
              <button class="search-history-remove" type="button" aria-label="删除 ${escapeHtml(item)}" data-search-history-remove="${escapeHtml(item)}">×</button>
            </div>
          `,
        )
        .join("")}
    </div>
    ${
      items.length > SEARCH_HISTORY_COLLAPSED_ITEMS
        ? `<button class="search-history-expand" type="button" data-search-history-expand="${escapeHtml(kind)}">${expanded ? "收起搜索记录" : `显示全部 ${items.length} 条`}</button>`
        : ""
    }
  `;
}

function applySearchHistoryQuery(input, query = "") {
  if (!input) return;
  const value = text(query).trim();
  if (!value) return;
  input.value = value;
  rememberCommittedSearchQuery(searchHistoryKindForInput(input), value);
  hideSearchHistoryPanel();
  if (input.id === "searchInput") {
    state.globalSearch = value;
    syncSearchInputs();
    runGlobalSearch();
    return;
  }
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function normalizeSearchText(value) {
  return text(value).trim().toLowerCase();
}

function compactSearchText(...values) {
  return values
    .flatMap((value) => (Array.isArray(value) ? value : [value]))
    .map((value) => (typeof value === "object" ? [value?.code, value?.title, value?.name, value?.description, value?.summary].filter(Boolean).join(" ") : text(value)))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

const GLOBAL_SEARCH_BUSINESS_ALIASES_BY_CODE = {};
const GLOBAL_SEARCH_QUERY_ALIASES = {};

function businessSearchAliasesForCode(code = "") {
  return GLOBAL_SEARCH_BUSINESS_ALIASES_BY_CODE[text(code).trim()] || "";
}

function searchQueryAliasesForText(query = "") {
  return list(GLOBAL_SEARCH_QUERY_ALIASES[text(query).trim()]).map(text).filter(Boolean);
}

function compactGlobalSearchComparable(value) {
  return normalizeSearchText(value).replace(/[^a-z0-9\u4e00-\u9fa5]+/gi, "");
}

function globalSearchQueryVariants(query = "") {
  const raw = normalizeSearchText(query);
  const compact = compactGlobalSearchComparable(raw);
  return [raw, compact, ...searchQueryAliasesForText(raw), ...searchQueryAliasesForText(compact)]
    .map((value) => normalizeSearchText(value))
    .filter(Boolean)
    .filter((value, index, values) => values.indexOf(value) === index);
}

function globalSearchValueMatches(value, variant = "") {
  const rawValue = normalizeSearchText(value);
  const compactValue = compactGlobalSearchComparable(value);
  const compactVariant = compactGlobalSearchComparable(variant);
  return Boolean((variant && rawValue.includes(variant)) || (compactVariant && compactValue.includes(compactVariant)));
}

function globalSearchValueStartsWith(value, variant = "") {
  const rawValue = normalizeSearchText(value);
  const compactValue = compactGlobalSearchComparable(value);
  const compactVariant = compactGlobalSearchComparable(variant);
  return Boolean((variant && rawValue.startsWith(variant)) || (compactVariant && compactValue.startsWith(compactVariant)));
}

function globalSearchValueExact(value, variant = "") {
  const rawValue = normalizeSearchText(value);
  const compactValue = compactGlobalSearchComparable(value);
  const compactVariant = compactGlobalSearchComparable(variant);
  return Boolean(rawValue === variant || (compactVariant && compactValue === compactVariant));
}

function isInternalSearchCode(value) {
  const normalized = text(value).trim();
  if (!normalized) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(normalized) || /^(?:[a-z][a-z0-9_]*:)?[0-9a-f]{12,}$/i.test(normalized);
}

function cleanGlobalSearchDisplayText(value) {
  let normalized = text(value).replace(/\s+/g, " ").trim();
  const internalPrefix = /^(?:(?:[a-z][a-z0-9_]*:)?[0-9a-f]{12,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s+/i;
  while (normalized && internalPrefix.test(normalized)) {
    normalized = normalized.replace(internalPrefix, "").trim();
  }
  return normalized;
}

function sanitizeGlobalSearchResult(result = {}) {
  const cleanCode = isInternalSearchCode(result.code) ? "" : text(result.code).trim();
  const cleanTitle = cleanGlobalSearchDisplayText(result.title || result.name || result.label || cleanCode || result.targetText || result.target_text);
  const cleanTargetText = cleanGlobalSearchDisplayText(result.targetText || result.target_text || cleanTitle || cleanCode);
  const targetRef = text(result.targetRef || result.target_ref).trim();
  const objectType = text(result.objectType || result.object_type).trim();
  const objectId = text(result.objectId || result.object_id).trim();
  const matchContext = cleanGlobalSearchDisplayText(result.matchContext || result.match_context || result.summary || "");
  const matchKind = text(result.matchKind || result.match_kind).trim();
  return {
    ...result,
    code: cleanCode,
    title: cleanTitle,
    targetText: cleanTargetText,
    matchContext,
    matchKind,
    targetRef,
    objectType,
    objectId,
  };
}

function scoreGlobalSearchResult(result, query) {
  return globalSearchMatchDetails(result, query).score;
}

function globalSearchMatchDetails(result = {}, query = "") {
  const variants = globalSearchQueryVariants(query);
  if (!variants.length) return { score: 0, matchKind: "none" };
  const code = result.code;
  const title = result.title;
  const targetText = result.targetText || result.target_text;
  const identity = compactSearchText(result.identityText, code, title, targetText, result.aliases);
  const content = compactSearchText(result.contentText, result.searchText, result.description, result.summary);
  const context = compactSearchText(result.contextText, result.subtitle);
  for (const variant of variants) {
    if (globalSearchValueExact(code, variant)) return { score: 130, matchKind: "code_exact" };
    if (globalSearchValueExact(title, variant) || globalSearchValueExact(targetText, variant)) return { score: 120, matchKind: "title_exact" };
    if (globalSearchValueStartsWith(code, variant)) return { score: 105, matchKind: "code_prefix" };
    if (globalSearchValueStartsWith(title, variant) || globalSearchValueStartsWith(targetText, variant)) return { score: 100, matchKind: "title_prefix" };
    if (globalSearchValueMatches(code, variant)) return { score: 90, matchKind: "code_contains" };
    if (globalSearchValueMatches(title, variant) || globalSearchValueMatches(targetText, variant)) return { score: 80, matchKind: "title_contains" };
    if (globalSearchValueMatches(identity, variant)) return { score: 72, matchKind: "identity_contains" };
    if (globalSearchValueMatches(content, variant)) return { score: 42, matchKind: "content_contains" };
    if (globalSearchValueMatches(context, variant)) return { score: 24, matchKind: "context_contains" };
  }
  return { score: 0, matchKind: "none" };
}

function addGlobalSearchResult(results, result) {
  const displayResult = sanitizeGlobalSearchResult(result);
  const key = globalSearchResultDedupKey(displayResult);
  if (!key || results.has(key)) return;
  results.set(key, { ...displayResult, key });
}

function globalSearchSemanticTargetKey(result = {}) {
  const route = text(result.route).trim();
  const targetRef = text(result.targetRef || result.target_ref).trim();
  if (targetRef) {
    const [targetType, ...targetParts] = targetRef.split(":");
    if (targetType && targetParts.length) {
      return ["target", route, targetType, targetParts.join(":")].filter(Boolean).join("::");
    }
    return ["target", route, targetRef].filter(Boolean).join("::");
  }

  const explicitObjectType = text(result.objectType || result.object_type).trim();
  const explicitObjectId = text(result.objectId || result.object_id).trim();
  if (explicitObjectType && explicitObjectId) {
    return ["target", route, explicitObjectType, explicitObjectId].filter(Boolean).join("::");
  }

  const semanticSelectors = [
    ["maintenance", result.selectedMaintenanceId],
    ["capability", result.selectedCapabilityId],
    ["environment_object", result.selectedEnvironmentObjectId],
    ["environment_segment", result.selectedEnvironmentSegmentId],
    ["environment", result.selectedEnvironmentId],
    ["process", result.selectedProcessId],
    ["content", result.selectedContentId],
    ["standard_table", result.standardTableId],
    ["standard_framework", result.standardFramework],
  ];
  const matchedSelector = semanticSelectors.find(([, value]) => text(value).trim());
  if (!matchedSelector) return "";
  const [semanticType, semanticId] = matchedSelector;
  return ["target", route, semanticType, text(semanticId).trim()].filter(Boolean).join("::");
}

function globalSearchResultDedupKey(result = {}) {
  const semanticKey = globalSearchSemanticTargetKey(result);
  if (semanticKey) return semanticKey;

  const route = text(result.route).trim();
  const type = text(result.typeLabel || result.type).trim();
  const title = cleanGlobalSearchDisplayText(result.title || result.targetText || result.code);
  const subtitle = cleanGlobalSearchDisplayText(result.subtitle || result.summary || result.description || "");
  return ["visible", type, route, title, subtitle].filter(Boolean).join("::");
}

function globalSearchNormalizedDisplayText(value) {
  return normalizeSearchText(cleanGlobalSearchDisplayText(value));
}

function isLifecycleGlobalSearchResult(result = {}) {
  const route = text(result.route).trim();
  return route === "/development-security" || route === "/data-security" || text(result.type).trim() === "lifecycle";
}

function globalSearchTargetRefDepth(result = {}) {
  const targetRef = text(result.targetRef || result.target_ref).trim();
  if (!targetRef) return 0;
  return targetRef.split(":").filter(Boolean).length;
}

function globalSearchHasLifecycleContext(result = {}) {
  return Boolean(text(result.selectedProcessId).trim() || globalSearchTargetRefDepth(result) >= 3);
}

function isLifecycleNonContextResult(result = {}) {
  return isLifecycleGlobalSearchResult(result) && !globalSearchHasLifecycleContext(result);
}

function isLifecycleContainerSearchResult(result = {}) {
  if (!isLifecycleGlobalSearchResult(result)) return false;
  const typeLabel = text(result.typeLabel || result.type_label).trim();
  const title = text(result.title || result.code).trim();
  return /(?:LC-AP|LC-DT|阶段|过程)/.test(typeLabel) || /^(?:AP|DT)-\d{2}\b/i.test(title);
}

function globalSearchResultSpecificity(result = {}, query = "") {
  const q = normalizeSearchText(query);
  const title = globalSearchNormalizedDisplayText(result.title);
  const targetText = globalSearchNormalizedDisplayText(result.targetText || result.target_text);
  let weight = Number(result.score) || 0;
  if (title && title === q) weight += 400;
  if (targetText && targetText === q) weight += 260;
  if (globalSearchTargetRefDepth(result) >= 3) weight += 160;
  if (text(result.targetRef || result.target_ref).trim()) weight += 80;
  if (globalSearchHasLifecycleContext(result)) weight += 50;
  if (text(result.objectType || result.object_type).trim()) weight += 20;
  if (isLifecycleContainerSearchResult(result) && title !== q) weight -= 240;
  return weight;
}

function isGlobalSearchIdentityMatch(result = {}) {
  const matchKind = text(result.matchKind || result.match_kind).trim();
  const score = Number(result.score) || 0;
  return score >= 72 && /^(?:code|title|identity)_/.test(matchKind);
}

function isGlobalSearchWeakMatch(result = {}) {
  const matchKind = text(result.matchKind || result.match_kind).trim();
  const score = Number(result.score) || 0;
  return /^(?:content|context)_/.test(matchKind) || (matchKind && score < 72);
}

function chooseMoreSpecificGlobalSearchResult(left, right, query = "") {
  if (!left) return right;
  const leftWeight = globalSearchResultSpecificity(left, query);
  const rightWeight = globalSearchResultSpecificity(right, query);
  if (rightWeight !== leftWeight) return rightWeight > leftWeight ? right : left;
  const rightScore = Number(right?.score) || 0;
  const leftScore = Number(left?.score) || 0;
  if (rightScore !== leftScore) return rightScore > leftScore ? right : left;
  return text(left.title).localeCompare(text(right.title), "zh-Hans-CN") <= 0 ? left : right;
}

function globalSearchVisibleDedupeKey(result = {}) {
  const route = text(result.route).trim();
  const category = globalSearchResultCategory(result);
  const title = globalSearchNormalizedDisplayText(result.title || result.targetText || result.code);
  const subtitle = globalSearchNormalizedDisplayText(result.subtitle || result.summary || result.description || "");
  const targetText = globalSearchNormalizedDisplayText(result.targetText || result.title || result.code);
  if (!route || !title) return "";
  return ["display", route, category, title, subtitle, targetText].join("::");
}

function pruneGlobalSearchResultsForQuery(results = [], query = "") {
  const q = normalizeSearchText(query);
  if (!q) return list(results);

  const visibleMap = new Map();
  list(results).forEach((result) => {
    const displayKey = globalSearchVisibleDedupeKey(result);
    if (!displayKey) return;
    visibleMap.set(displayKey, chooseMoreSpecificGlobalSearchResult(visibleMap.get(displayKey), result, q));
  });

  const rows = [...visibleMap.values()];
  const dropRows = new WeakSet();
  if (rows.some(isGlobalSearchIdentityMatch)) {
    rows.filter(isGlobalSearchWeakMatch).forEach((row) => dropRows.add(row));
  }
  const lifecycleExactTitleGroups = new Map();
  rows.forEach((result) => {
    if (!isLifecycleGlobalSearchResult(result)) return;
    const title = globalSearchNormalizedDisplayText(result.title);
    if (title !== q) return;
    const groupKey = [text(result.route).trim(), title].join("::");
    const group = lifecycleExactTitleGroups.get(groupKey) || [];
    group.push(result);
    lifecycleExactTitleGroups.set(groupKey, group);
  });

  lifecycleExactTitleGroups.forEach((group) => {
    const contextualRows = group.filter(globalSearchHasLifecycleContext);
    const candidateRows = contextualRows.length ? contextualRows : group;
    if (contextualRows.length) group.filter((row) => !globalSearchHasLifecycleContext(row)).forEach((row) => dropRows.add(row));

    const contextMap = new Map();
    candidateRows.forEach((row) => {
      const contextKey = text(row.selectedProcessId || row.targetRef || row.target_ref || row.subtitle || row.objectId || row.object_id || "").trim() || "__global";
      contextMap.set(contextKey, chooseMoreSpecificGlobalSearchResult(contextMap.get(contextKey), row, q));
    });
    candidateRows.forEach((row) => {
      const contextKey = text(row.selectedProcessId || row.targetRef || row.target_ref || row.subtitle || row.objectId || row.object_id || "").trim() || "__global";
      if (contextMap.get(contextKey) !== row) dropRows.add(row);
    });
  });

  const exactLifecycleRoutes = new Set(
    rows
      .filter((row) => !dropRows.has(row) && isLifecycleGlobalSearchResult(row) && globalSearchNormalizedDisplayText(row.title) === q)
      .map((row) => text(row.route).trim())
      .filter(Boolean),
  );

  return rows.filter((result) => {
    if (dropRows.has(result)) return false;
    const route = text(result.route).trim();
    const title = globalSearchNormalizedDisplayText(result.title);
    const targetText = globalSearchNormalizedDisplayText(result.targetText || result.target_text);
    const score = Number(result.score) || 0;
    if (exactLifecycleRoutes.has(route) && isLifecycleNonContextResult(result) && (title.includes(q) || targetText.includes(q))) return false;
    if (exactLifecycleRoutes.has(route) && isLifecycleContainerSearchResult(result) && title !== q && score <= 60) return false;
    return true;
  });
}

function flattenCapabilitySearchItems(capability, capabilityWorkbench) {
  const rows = [];
  const trailById = new Map();
  const visit = (item, route, trail = []) => {
    if (!item || typeof item !== "object") return;
    const id = text(item.id || item.code || item.title).trim();
    const code = text(item.code).trim();
    const title = text(item.title || item.name || code || id).trim();
    const typeLabels = {
      capability_category: "能力分类",
      capability_domain: "能力域",
      capability: "安全能力",
      capability_focus: "安全关注点",
    };
    if (title || code) {
      rows.push({
        id,
        code,
        title: [code, title].filter(Boolean).join(" "),
        type: "capability",
        typeLabel: typeLabels[item.type] || "安全能力",
        route: "/capability-mapping",
        subtitle: [...trail, title].filter(Boolean).join(" / "),
        selectedCapabilityId: id,
        targetText: title,
        searchText: compactSearchText(code, title, item.description),
      });
    }
    const nextTrail = [...trail, title].filter(Boolean);
    if (id) trailById.set(id, nextTrail);
    list(item.domains).forEach((child) => visit(child, route, nextTrail));
    list(item.capabilities).forEach((child) => visit(child, route, nextTrail));
    list(item.focuses).forEach((child) => visit(child, route, nextTrail));
  };
  list(capability?.categories).forEach((category) => visit(category, "/capability-mapping"));
  list(capability?.unlinked_focuses).forEach((focus) => visit(focus, "/capability-mapping", ["未挂接关注点"]));
  const objects = capabilityWorkbench?.objects && typeof capabilityWorkbench.objects === "object" ? capabilityWorkbench.objects : {};
  const byType = (objectType) => (objects[objectType] && typeof objects[objectType] === "object" ? objects[objectType] : {});
  const entity = (objectType, objectId) => byType(objectType)[objectId] || null;
  const addMapping = (map, key, value) => {
    if (!key || !value) return;
    if (!map.has(key)) map.set(key, new Set());
    map.get(key).add(value);
  };
  const serviceFocusIds = new Map();
  const serviceModuleIds = new Map();
  const serviceMeasureIds = new Map();
  list(capabilityWorkbench?.relations).forEach((relation) => {
    const relationType = text(relation?.type).trim();
    const sourceType = text(relation?.sourceType || relation?.source_type).trim();
    const targetType = text(relation?.targetType || relation?.target_type).trim();
    const sourceId = text(relation?.sourceId || relation?.source_id).trim();
    const targetId = text(relation?.targetId || relation?.target_id).trim();
    if (relationType === "supports_focus" && sourceType === "security_technical_service" && targetType === "capability_focus") addMapping(serviceFocusIds, sourceId, targetId);
    if (relationType === "implemented_by_module" && sourceType === "security_technical_service" && targetType === "security_technology_module") addMapping(serviceModuleIds, sourceId, targetId);
    if (relationType === "has_measure" && sourceType === "security_technical_service" && targetType === "security_technical_measure") addMapping(serviceMeasureIds, sourceId, targetId);
  });
  const pushCapabilityRelation = ({ item, focusId, relationType, typeLabel, objectType }) => {
    if (!item || !focusId) return;
    const id = text(item.id || item.code || item.title || item.name).trim();
    const code = text(item.code).trim();
    const title = text(item.title || item.name || code || id).trim();
    if (!id || (!title && !code)) return;
    const trail = trailById.get(focusId) || [];
    rows.push({
      id: `${focusId}:${relationType}:${id}`,
      code,
      title: [code, title].filter(Boolean).join(" "),
      type: "capability",
      typeLabel,
      route: "/capability-mapping",
      subtitle: trail.join(" / "),
      selectedCapabilityId: focusId,
      targetRef: `capability_relation:${relationType}:${focusId}:${id}`,
      targetText: title,
      objectType,
      objectId: id,
      searchText: compactSearchText(code, title, item.description, item.summary, globalSearchBusinessAliasesForCode(code)),
    });
  };
  for (const [serviceId, focusIds] of serviceFocusIds.entries()) {
    const service = entity("security_technical_service", serviceId);
    for (const focusId of focusIds) {
      pushCapabilityRelation({ item: service, focusId, relationType: "security_technical_service", typeLabel: "能力安全技术服务", objectType: "security_technical_service" });
      for (const moduleId of serviceModuleIds.get(serviceId) || []) {
        pushCapabilityRelation({ item: entity("security_technology_module", moduleId), focusId, relationType: "security_technology_module", typeLabel: "能力安全技术模块", objectType: "security_technology_module" });
      }
      for (const measureId of serviceMeasureIds.get(serviceId) || []) {
        pushCapabilityRelation({ item: entity("security_technical_measure", measureId), focusId, relationType: "security_technical_measure", typeLabel: "能力安全技术措施", objectType: "security_technical_measure" });
      }
    }
  }
  return rows;
}

function maintenanceSearchSections() {
  return [
    { key: "scope_types", typeLabel: "作用域", route: "/knowledge/scopes", objectType: "scope_type" },
    { key: "security_technical_services", typeLabel: "安全技术服务", route: "/knowledge/technical-services", objectType: "security_technical_service" },
    { key: "security_technology_modules", typeLabel: "安全技术模块", route: "/knowledge/technical-modules", objectType: "security_technology_module" },
    { key: "security_technical_measures", typeLabel: "安全技术措施", route: "/knowledge/technical-measures", objectType: "security_technical_measure" },
    { key: "security_works", typeLabel: "安全工作", route: "/knowledge/management-workflows", objectType: "security_work" },
    { key: "security_processes", typeLabel: "安全流程", route: "/knowledge/management-workflows", objectType: "security_process" },
    { key: "work_function_layers", typeLabel: "安全职能", route: "/knowledge/functions", objectType: "work_function" },
    {
      key: "gbt_42446_references",
      typeLabel: "GB/T 42446 任务",
      route: "/standards/workforce-reference",
      objectType: "gbt_42446_task_reference",
      standardFramework: "workforce-reference-standards",
      standardTableId: "gbt-42446-classification",
    },
    {
      key: "gartner_roles",
      typeLabel: "Gartner 岗位参考",
      route: "/standards/workforce-reference",
      objectType: "work_role_reference",
      standardFramework: "workforce-reference-standards",
      standardTableId: "gartner-work-roles",
    },
  ];
}

function searchSlug(value, fallback = "item") {
  return (
    text(value)
      .trim()
      .replace(/[^\w\u4e00-\u9fa5-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 72) || fallback
  );
}

function gbtSearchTaskName(title) {
  const value = text(title).trim();
  const parts = value.split(/[-－—]/).map((part) => part.trim()).filter(Boolean);
  return parts.length > 1 ? parts.slice(1).join("-") : value;
}

function workforceReferenceSearchId(section, item, index, title) {
  if (section.key === "gbt_42446_references") {
    const category = text(item?.category).trim();
    const task = gbtSearchTaskName(title);
    return `gbt-42446-classification-${searchSlug(category, "category")}-${searchSlug(task, `task-${index + 1}`)}-${index + 1}`;
  }
  if (section.key === "gartner_roles") {
    const category = text(item?.category).trim();
    return `gartner-work-role-${searchSlug(category, "category")}-${searchSlug(title, `role-${index + 1}`)}-${index + 1}`;
  }
  return text(item.id || item.code || item.title || item.name || `${section.key}:${index}`).trim();
}

function maintenanceSearchTargetRef(objectType = "", id = "") {
  const type = text(objectType).trim();
  const value = text(id).trim();
  if (!type || !value) return "";
  return value.startsWith(`${type}:`) ? value : `${type}:${value}`;
}

function flattenMaintenanceSearchItems(maintenance, lifecycle) {
  const rows = [];
  for (const section of maintenanceSearchSections()) {
    list(maintenance?.[section.key]).forEach((item, index) => {
      const entity = section.key === "security_technical_services" && item?.service ? item.service : item;
      const rawId = text(entity.id || entity.code || entity.title || entity.name || `${section.key}:${index}`).trim();
      const code = text(entity.code || entity.serviceCode || entity.processCode || entity.referenceCode).trim();
      const title = text(entity.title || entity.name || entity.serviceName || entity.processName || entity.description || code || rawId).trim();
      const id = workforceReferenceSearchId(section, entity, index, title);
      const objectType = text(section.objectType).trim();
      if (!title && !code) return;
      rows.push({
        id,
        code,
        title: [code, title].filter(Boolean).join(" "),
        type: "maintenance",
        typeLabel: section.typeLabel,
        route: section.route,
        selectedMaintenanceId: id,
        objectType,
        objectId: id,
        targetRef: maintenanceSearchTargetRef(objectType, id),
        standardFramework: section.standardFramework || "",
        standardTableId: section.standardTableId || "",
        referenceTab: "",
        targetText: title,
        subtitle: compactSearchText(entity.category, item.category, item.layer, item.group, item.capability, item.focus, item.scopes),
        searchText: compactSearchText(code, title, businessSearchAliasesForCode(code), entity.description, entity.definition, entity.summary),
      });
    });
  }
  list(lifecycle?.application_security_development?.application_system_types).forEach((item, index) => {
    const id = text(item.id || item.code || item.title || `application-system:${index}`).trim();
    const code = text(item.code).trim();
    const title = text(item.title || item.name || code || id).trim();
    rows.push({
      id,
      code,
      title: [code, title].filter(Boolean).join(" "),
      type: "maintenance",
      typeLabel: "应用系统目录",
      route: "/knowledge/application-systems",
      selectedMaintenanceId: id,
      targetText: title,
      subtitle: compactSearchText(item.description),
      searchText: compactSearchText(code, title, item.description, item.components),
    });
  });
  return rows;
}

function flattenLifecycleSearchItems(lifecycleWorkbench, lifecycle) {
  const rows = [];
  const addLifecycleObject = (item, route, typeLabel, selectedProcessId = "", index = 0, options = {}) => {
    const id = text(item.id || item.code || item.title || `${typeLabel}:${index}`).trim();
    const code = text(item.code).trim();
    const title = text(item.title || item.name || code || id).trim();
    if (!title && !code) return;
    const targetProcessId = selectedProcessId || (options.useOwnIdAsSelection ? id : "");
    rows.push({
      id,
      code,
      title: [code, title].filter(Boolean).join(" "),
      type: "lifecycle",
      typeLabel,
      route,
      selectedProcessId: targetProcessId,
      targetRef: text(options.targetRef).trim(),
      targetText: text(options.targetText || title).trim(),
      subtitle: compactSearchText(options.subtitle, item.description, item.stage, item.phase, targetProcessId ? "生命周期阶段明细" : ""),
      searchText: compactSearchText(code, title, options.searchText, item.description, item.stage, item.phase, item.objectKind, item.category),
    });
  };
  const addProcess = (item, route, typeLabel, index) => {
    addLifecycleObject(
      {
        ...item,
        description: compactSearchText(
          item.description,
          item.goal,
          ...list(item.main_activities).map((row) => row?.title || row?.name || row?.description),
          ...list(item.security_activities).map((row) => row?.title || row?.name || row?.description),
          ...list(item.technical_services).map((row) => row?.title || row?.name),
          ...list(item.development_technical_services).map((row) => row?.title || row?.name),
          ...list(item.development_technical_modules).map((row) => row?.title || row?.name),
          ...list(item.technology_modules).map((row) => row?.title || row?.name),
          ...list(item.technical_measures).map((row) => row?.title || row?.name),
        ),
      },
      route,
      typeLabel,
      "",
      index,
      { useOwnIdAsSelection: true },
    );
    [
      ["development_technical_services", "开发技术服务"],
      ["development_technical_modules", "开发技术模块"],
      ["technical_services", "安全技术服务"],
      ["technology_modules", "安全技术模块"],
      ["technical_measures", "安全技术措施"],
    ].forEach(([key, label]) => {
      list(item[key]).forEach((child, childIndex) => addLifecycleObject(child, route, label, item.id, childIndex));
    });
    if (route === "/data-security") {
      list(item.data_policy_rows || item.dataPolicyRows).forEach((row, rowIndex) => {
        const rowId = text(row?.id || `data-policy-row:${rowIndex + 1}`).trim();
        const rowTitle = compactSearchText(row?.category, row?.sequence) || "数据重要程度安全策略";
        const rowSubtitle = compactSearchText(typeLabel, item.title || item.name, rowTitle);
        const policyText = compactSearchText(
          ...list(row?.policies).flatMap((policy) => [policy?.level, policy?.label, policy?.code, policy?.text, policy?.reference, policy?.status]),
        );
        const services = list(row?.technical_services || row?.technicalServices);
        const modules = list(row?.module_or_measure_items || row?.moduleOrMeasureItems || row?.technology_modules || row?.technologyModules || row?.technical_measures || row?.technicalMeasures);
        addLifecycleObject(
          {
            id: `${item.id}:data_policy_row:${rowId}`,
            title: rowTitle,
            description: compactSearchText(
              policyText,
              ...services.flatMap((service) => [service?.code, service?.title || service?.name, service?.description, service?.category]),
              ...modules.flatMap((module) => [module?.code, module?.title || module?.name, module?.description, module?.category, module?.objectKind]),
            ),
          },
          route,
          "数据重要程度安全策略矩阵",
          item.id,
          rowIndex,
          {
            targetRef: lifecycleDataPolicyRowTargetRef(item.id, row),
            targetText: rowTitle,
            subtitle: rowSubtitle,
          },
        );
        services.forEach((service, serviceIndex) => {
          addLifecycleObject(
            service,
            route,
            "LC-DT 矩阵安全技术服务",
            item.id,
            serviceIndex,
            {
              targetRef: lifecycleDataPolicyRelationTargetRef(item.id, row, "security_technical_service", service),
              subtitle: rowSubtitle,
            },
          );
        });
        modules.forEach((module, moduleIndex) => {
          const relationType = lifecycleDataPolicyRelationType(module);
          addLifecycleObject(
            module,
            route,
            relationType === "security_technical_measure" ? "LC-DT 矩阵安全技术措施" : "LC-DT 矩阵安全技术模块",
            item.id,
            moduleIndex,
            {
              targetRef: lifecycleDataPolicyRelationTargetRef(item.id, row, relationType, module),
              subtitle: rowSubtitle,
            },
          );
        });
      });
    }
  };
  list(lifecycle?.application_security_development?.processes).forEach((item, index) => addProcess(item, "/development-security", "LC-AP 阶段", index));
  list(lifecycle?.data_lifecycle?.processes).forEach((item, index) => addProcess(item, "/data-security", "LC-DT 过程", index));
  list(lifecycle?.application_security_development?.development_technical_services).forEach((item, index) => addLifecycleObject(item, "/development-security", "开发技术服务", "", index));
  list(lifecycle?.application_security_development?.development_technical_modules).forEach((item, index) => addLifecycleObject(item, "/development-security", "开发技术模块", "", index));
  list(lifecycleWorkbench?.applicationProcesses || lifecycleWorkbench?.application_processes).forEach((item, index) =>
    addLifecycleObject(item, "/development-security", "LC-AP 阶段", "", index, { useOwnIdAsSelection: true }),
  );
  list(lifecycleWorkbench?.dataProcesses || lifecycleWorkbench?.data_processes).forEach((item, index) =>
    addLifecycleObject(item, "/data-security", "LC-DT 过程", "", index, { useOwnIdAsSelection: true }),
  );
  return rows;
}

function flattenContentSearchItems(content) {
  return [
    ...list(content?.html_documents).map((item, index) => ({ item, route: "/guides", typeLabel: "指南内容", fallback: `html:${index}` })),
    ...list(content?.diagram_views).map((item, index) => ({ item, route: "/guides/others", typeLabel: "Draw.io 视图", fallback: `drawio:${index}` })),
    ...list(content?.guide_pages).map((item, index) => ({ item, route: "/guides/others", typeLabel: "PPT 指南", fallback: `ppt:${index}` })),
  ].map(({ item, route, typeLabel, fallback }) => {
    const id = text(item.id || item.code || item.title || fallback).trim();
    const title = text(item.title || item.name || id).trim();
    return {
      id,
      code: text(item.code || item.slide_number || item.page_index).trim(),
      title,
      type: "content",
      typeLabel,
      route,
      selectedContentId: id,
      targetText: title,
      subtitle: compactSearchText(item.category, item.view_type),
      searchText: compactSearchText(title, item.summary, item.description, item.category, item.view_type),
    };
  });
}

function flattenNavigationSearchItems() {
  const components = window.sapdComponents || {};
  const walk = (items = [], parent = "") =>
    list(items).flatMap((item) => [
      {
        id: item.id || item.route,
        code: "",
        title: item.label || item.route,
        type: "navigation",
        typeLabel: "页面",
        route: item.route || "/",
        targetText: item.label || item.route,
        subtitle: parent,
        searchText: compactSearchText(item.label, item.route, parent),
      },
      ...walk(item.children, item.label || parent),
    ]);
  return walk(components.AppShell?.manifest?.navigation || []);
}

function flattenStandardSearchItems(standards) {
  const rows = [];
  list(standards?.frameworks).forEach((framework) => {
    rows.push({
      id: framework.id,
      code: text(framework.frameworkCode || framework.id),
      title: framework.title || framework.id,
      type: "standard",
      typeLabel: "标准 / 框架",
      route: framework.route || `/standards/${framework.id}`,
      standardFramework: framework.id,
      targetText: framework.title || framework.id,
      subtitle: compactSearchText(framework.totalRows ? `${framework.totalRows} 条索引记录` : "", framework.frameworkCode),
      searchText: compactSearchText(framework.title, framework.id, framework.frameworkCode),
    });
  });
  Object.entries(standards?.loadedFrameworks || {}).forEach(([frameworkId, framework]) => {
    const frameworkTitle = framework?.title || list(standards?.frameworks).find((item) => item.id === frameworkId)?.title || frameworkId;
    const addRows = (sourceRows, tableTitle = "", tableId = "") => {
      list(sourceRows).forEach((row, index) => {
        const values = row?.values || row;
        const code = text(row?.controlId || row?.controlCode || values?.["Safeguard ID"] || values?.["SCF编号"] || values?.["控制项"] || values?.["控制编号"] || values?.["控制ID"] || values?.["控制项ID"] || values?.["保护措施编号"] || values?.["等保控制项"] || values?.["编号"] || row?.code).trim();
        const title = text(row?.title || values?.["SCF控制项"] || values?.["保障措施描述"] || values?.["名称"] || values?.["控制项名称"] || values?.["安全控制项名称"] || values?.["等保三级控制要求"] || values?.["描述"] || values?.["保障措施域"] || values?.["SCF域"] || code || `control:${index}`).trim();
        const id = text(row?.id || `${frameworkId}:${tableId || frameworkId}:${index}`).trim();
        if (!title && !code) return;
        rows.push({
          id,
          code,
          title: [code, title].filter(Boolean).join(" "),
          type: "standard-control",
          typeLabel: "标准控制项",
          route: framework.route || `/standards/${frameworkId}`,
          standardFramework: frameworkId,
          standardTableId: tableId || frameworkId,
          selectedMaintenanceId: id,
          targetText: title, targetRef: `standard_control:${frameworkId}:${tableId || frameworkId}:${id}`, objectType: "standard_control", objectId: id,
          subtitle: [frameworkTitle, tableTitle].filter(Boolean).join(" / "),
          searchText: compactSearchText(code, title, Object.values(values || {})),
        });
      });
    };
    addRows(framework?.rows, "");
    list(framework?.tabs).forEach((tab) => addRows(tab.rows, tab.title || tab.id, tab.id || ""));
  });
  return rows;
}

function flattenEnvironmentSearchItems(environmentWorkbench) {
  const rows = [];
  const pushObject = (item, typeLabel, subtitle = "", context = {}) => {
    const id = text(item?.id || item?.code || item?.title || item?.name).trim();
    const code = text(item?.code).trim();
    const title = text(item?.title || item?.name || code || id).trim();
    if (!id && !title && !code) return;
    rows.push({
      id,
      code,
      title: [code, title].filter(Boolean).join(" "),
      type: "environment",
      typeLabel,
      route: "/environment-mapping",
      selectedEnvironmentId: typeLabel === "信息化环境" ? id : text(context.environment?.id).trim(),
      selectedEnvironmentSegmentId: typeLabel === "环境子类" ? id : text(context.segment?.id).trim(),
      selectedEnvironmentObjectId: typeLabel === "信息化对象" ? id : "",
      targetText: title,
      subtitle,
      searchText: compactSearchText(code, title, item?.description, subtitle),
    });
  };
  const pushRelation = (item, typeLabel, relationType, context = {}) => {
    if (!item || !context.object) return;
    const objectId = text(context.object.id || context.object.code || context.object.title || context.object.name).trim();
    const itemId = text(item.id || item.code || item.title || item.name || typeLabel).trim();
    const title = text(item.title || item.name || item.code || itemId).trim();
    if (!objectId || !itemId || !title) return;
    const code = text(item.code).trim();
    const locationContext = compactSearchText(context.environment?.title || context.environment?.name, context.object?.segments, context.object?.title || context.object?.name, context.scope);
    const serviceContext = compactSearchText(context.service?.title || context.service?.name);
    const subtitle = compactSearchText(locationContext, serviceContext);
    rows.push({
      id: `${objectId}:${relationType}:${itemId}`,
      code,
      title: [code, title].filter(Boolean).join(" "),
      type: "environment",
      typeLabel,
      route: "/environment-mapping",
      selectedEnvironmentId: text(context.environment?.id).trim(),
      selectedEnvironmentSegmentId: text(list(context.object?.segments)[0]?.id).trim(),
      selectedEnvironmentObjectId: objectId,
      targetRef: `${relationType}:${objectId}:${itemId}`,
      targetText: title,
      subtitle,
      searchText: compactSearchText(code, title, businessSearchAliasesForCode(code), item.description, item.category),
    });
  };
  const pushSystems = (systems, context = {}) => {
    list(systems).forEach((system) => pushRelation(system, "安全系统", "security_system", context));
  };
  list(environmentWorkbench?.environments).forEach((environment) => {
    pushObject(environment, "信息化环境");
    list(environment.segments).forEach((segment) => {
      pushObject(segment, "环境子类", text(environment.title || environment.name), { environment });
      list(segment.objects).forEach((object) => pushObject(object, "信息化对象", [environment.title || environment.name, segment.title || segment.name].filter(Boolean).join(" / "), { environment, segment }));
    });
  });
  list(environmentWorkbench?.mappingRows || environmentWorkbench?.rows).forEach((row) => {
    pushObject(row.information_object || row.object, "信息化对象", compactSearchText(row.environment, row.segments));
  });
  list(environmentWorkbench?.environment_scope_tree).forEach((environment) => {
    list(environment?.objects).forEach((object) => {
      list(object?.scope_mappings).forEach((mapping) => {
        const scope = mapping?.scope || {};
        list(mapping?.services).forEach((service) => {
          const serviceContext = { environment, object, scope, service };
          pushRelation(service, "环境安全技术服务", "security_technical_service", { environment, object, scope });
          list(service?.modules).forEach((module) => {
            pushRelation(module, "环境安全技术模块", "security_technology_module", serviceContext);
            pushSystems([...list(module?.securitySystems), ...list(module?.systems), ...list(module?.linkedSystems)], serviceContext);
          });
          list(service?.measures).forEach((measure) => {
            pushRelation(measure, "环境安全技术措施", "security_technical_measure", serviceContext);
            pushSystems([...list(measure?.securitySystems), ...list(measure?.systems), ...list(measure?.linkedSystems)], serviceContext);
          });
          list(service?.relationNodes).forEach((node) => {
            const isMeasure = text(node?.relationKind || node?.kind || node?.objectKind || node?.title).includes("measure") || text(node?.relationKind || node?.kind || node?.objectKind || node?.title).includes("措施");
            pushRelation(node, isMeasure ? "环境安全技术措施" : "环境安全技术模块", isMeasure ? "security_technical_measure" : "security_technology_module", serviceContext);
            pushSystems([...list(node?.securitySystems), ...list(node?.systems), ...list(node?.linkedSystems)], serviceContext);
          });
          pushSystems([...list(service?.securitySystems), ...list(service?.systems), ...list(service?.linkedSystems)], serviceContext);
        });
      });
    });
  });
  return rows;
}

async function ensureGlobalSearchPackages() {
  // P0 缓解：不再在全局搜索输入时做全量业务包预加载。
  // 全局搜索改为优先命中已加载数据，避免绕过路由懒加载契约导致 1-2 秒以上卡顿。
  return Promise.resolve();
}

async function ensureGlobalSearchStandardDetails() {
  // P0 缓解：暂不在全局搜索里预加载标准详情表。
  // 如需标准控制级检索，请先通过标准索引或目标页打开对应标准并完成 OI-150+。
  if (state.globalSearchStandardsReady) return;
  state.globalSearchStandardsReady = true;
  return Promise.resolve();
}

function buildGlobalSearchResults(query, limit = GLOBAL_SEARCH_RESULT_LIMIT) {
  const q = normalizeSearchText(query);
  if (q.length < GLOBAL_SEARCH_MIN_QUERY_LENGTH) return [];
  const resultMap = new Map();
  [
    ...flattenNavigationSearchItems(),
    ...flattenCapabilitySearchItems(state.capability, state.capabilityWorkbench),
    ...flattenMaintenanceSearchItems(state.maintenanceKnowledge, state.lifecycle),
    ...flattenLifecycleSearchItems(state.lifecycleWorkbench, state.lifecycle),
    ...flattenContentSearchItems(state.content),
    ...flattenStandardSearchItems(state.standards),
    ...flattenEnvironmentSearchItems(state.environmentWorkbench),
  ].forEach((result) => {
    const match = globalSearchMatchDetails(result, q);
    if (match.score > 0) addGlobalSearchResult(resultMap, { ...result, score: match.score, matchKind: match.matchKind });
  });
  return [...resultMap.values()]
    .sort((left, right) => right.score - left.score || text(left.typeLabel).localeCompare(text(right.typeLabel), "zh-Hans-CN") || text(left.title).localeCompare(text(right.title), "zh-Hans-CN"))
    .slice(0, limit);
}

function normalizeGlobalSearchIndexResult(result = {}) {
  const displayResult = sanitizeGlobalSearchResult(result);
  const route = text(result.route).trim();
  const objectType = text(result.object_type || result.objectType).trim();
  const objectId = text(result.object_id || result.objectId || result.id).trim();
  const targetRef = text(result.target_ref || result.targetRef).trim();
  const normalized = {
    ...displayResult,
    key: text(result.key || [result.type, route, targetRef || objectId, displayResult.title].filter(Boolean).join("::")).trim(),
    route,
    targetRef,
    targetText: displayResult.targetText,
    matchContext: displayResult.matchContext,
    typeLabel: text(result.typeLabel || result.type_label || "结果").trim(),
    score: Number(result.score) || 0,
    matchKind: text(result.match_kind || result.matchKind).trim(),
  };
  if (route === "/capability-mapping") {
    normalized.selectedCapabilityId = text(result.selectedCapabilityId || result.selected_capability_id).trim();
    if (!normalized.selectedCapabilityId && objectId) normalized.selectedCapabilityId = objectId;
  }
  if (route === "/environment-mapping") {
    normalized.selectedEnvironmentId = text(result.selectedEnvironmentId || result.selected_environment_id).trim();
    normalized.selectedEnvironmentSegmentId = text(result.selectedEnvironmentSegmentId || result.selected_environment_segment_id).trim();
    normalized.selectedEnvironmentObjectId = text(result.selectedEnvironmentObjectId || result.selected_environment_object_id).trim();
    if (objectId) {
      if (objectType === "information_environment") normalized.selectedEnvironmentId = normalized.selectedEnvironmentId || objectId;
      if (objectType === "environment_segment") normalized.selectedEnvironmentSegmentId = normalized.selectedEnvironmentSegmentId || objectId;
      if (objectType === "information_object") normalized.selectedEnvironmentObjectId = normalized.selectedEnvironmentObjectId || objectId;
    }
    const parentSelection = environmentSelectionForObjectId(normalized.selectedEnvironmentObjectId, normalized.selectedEnvironmentId, normalized.selectedEnvironmentSegmentId);
    if (parentSelection) {
      normalized.selectedEnvironmentId = normalized.selectedEnvironmentId || parentSelection.environmentId;
      normalized.selectedEnvironmentSegmentId = normalized.selectedEnvironmentSegmentId || parentSelection.segmentId;
      normalized.selectedEnvironmentObjectId = normalized.selectedEnvironmentObjectId || parentSelection.objectId;
    }
  }
  if (route.startsWith("/knowledge/") && objectId) normalized.selectedMaintenanceId = objectId;
  if (route === "/knowledge/gbt-42446") normalized.referenceTab = "gbt";
  if (route === "/knowledge/role-references") normalized.referenceTab = "gartner";
  if (route === "/standards/workforce-reference") {
    normalized.standardFramework = "workforce-reference-standards";
    if (objectId) normalized.selectedMaintenanceId = objectId;
    if (["gbt_42446_task_reference", "gbt_42446_task_definition"].includes(objectType)) normalized.standardTableId = "gbt-42446-classification";
    if (objectType === "work_role_reference") normalized.standardTableId = "gartner-work-roles";
  }
  if (route.startsWith("/standards/")) {
    normalized.standardFramework = text(result.standardFramework || result.standard_framework || normalized.standardFramework).trim();
    normalized.standardTableId = text(result.standardTableId || result.standard_table_id || normalized.standardTableId).trim();
    if (objectType === "standard_control" && objectId) normalized.selectedMaintenanceId = objectId;
  }
  if ((route === "/development-security" || route === "/data-security") && objectId) normalized.selectedProcessId = objectId;
  if (route.startsWith("/guides/") && objectId) normalized.selectedContentId = objectId;
  if (objectType === "standard_framework" && objectId) normalized.standardFramework = objectId;
  if (targetRef.startsWith("standard_table:")) {
    const [, frameworkId, tableId] = targetRef.split(":");
    if (frameworkId) normalized.standardFramework = frameworkId;
    if (tableId) normalized.standardTableId = tableId;
  }
  if (targetRef.startsWith("standard_control:")) {
    const [, frameworkId, tableId] = targetRef.split(":");
    if (frameworkId) normalized.standardFramework = frameworkId;
    if (tableId) normalized.standardTableId = tableId;
    if (objectId) normalized.selectedMaintenanceId = objectId;
  }
  return normalized;
}

function searchIndexPayloadFromEnvelope(envelope) {
  const firstLayer = envelope && typeof envelope === "object" ? envelope : {};
  const secondLayer = firstLayer.data && typeof firstLayer.data === "object" ? firstLayer.data : firstLayer;
  if (secondLayer?.data && typeof secondLayer.data === "object" && (Array.isArray(secondLayer.data.results) || secondLayer.data.data_state)) {
    return secondLayer.data;
  }
  return secondLayer;
}

function globalSearchFiniteNumber(value, fallback = 0) {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? numberValue : fallback;
}

function globalSearchCategoryCountsFromResults(results = []) {
  const counts = new Map([["全部", list(results).length]]);
  list(results).forEach((result) => {
    const category = globalSearchResultCategory(result);
    counts.set(category, (counts.get(category) || 0) + 1);
  });
  return counts;
}

function globalSearchStatsFromResults(results = [], limit = GLOBAL_SEARCH_RESULT_LIMIT) {
  const counts = globalSearchCategoryCountsFromResults(results);
  const order = ["全部", "安全能力", "信息化环境", "生命周期", "知识库", "标准 / 框架", "指南", "工作台", "其他"];
  return {
    total: list(results).length,
    returned: list(results).length,
    limit,
    offset: 0,
    truncated: false,
    categories: order
      .filter((label) => label === "全部" || counts.has(label))
      .map((label) => ({ label, count: counts.get(label) || 0 })),
  };
}

function normalizeGlobalSearchStats(payload = {}, results = [], limit = GLOBAL_SEARCH_RESULT_LIMIT) {
  const facets = payload?.facets && typeof payload.facets === "object" ? payload.facets : {};
  const stats = payload?.stats && typeof payload.stats === "object" ? payload.stats : {};
  const total = globalSearchFiniteNumber(facets.total ?? stats.matched, list(results).length);
  const returned = globalSearchFiniteNumber(facets.returned ?? stats.returned, list(results).length);
  const effectiveLimit = globalSearchFiniteNumber(facets.limit ?? stats.limit, limit);
  const offset = globalSearchFiniteNumber(facets.offset ?? stats.offset ?? payload?.offset, 0);
  const rawCategories = list(facets.categories);
  const categories = rawCategories.length
    ? rawCategories
        .map((row) => ({
          label: text(row?.label).trim(),
          count: globalSearchFiniteNumber(row?.count, 0),
        }))
        .filter((row) => row.label)
    : globalSearchStatsFromResults(results, effectiveLimit).categories;
  if (!categories.some((row) => row.label === "全部")) categories.unshift({ label: "全部", count: total });
  return {
    total,
    returned,
    limit: effectiveLimit,
    offset,
    truncated: Boolean(facets.truncated ?? stats.truncated ?? total > returned),
    categories,
  };
}

async function searchIndexPayloadForQuery(query, limit = GLOBAL_SEARCH_RESULT_LIMIT, options = {}) {
  const normalizedQuery = text(query).trim();
  if (normalizedQuery.length < GLOBAL_SEARCH_MIN_QUERY_LENGTH) return { results: [], stats: globalSearchStatsFromResults([], limit), dataState: "empty" };
  const offset = Number.isFinite(Number(options.offset)) ? Math.max(0, Math.trunc(Number(options.offset))) : 0;
  const category = text(options.category).trim();
  const cacheKey = `${normalizedQuery}::${limit}::${offset}::${category}`;
  if (globalSearchIndexQueryCache.has(cacheKey)) return globalSearchIndexQueryCache.get(cacheKey);
  const dataClient = window.sapdDataClient;
  const envelope = await dataClient?.getSearchIndex?.({ q: normalizedQuery, limit, offset, category });
  const payload = searchIndexPayloadFromEnvelope(envelope);
  const rows = list(payload?.results).map(normalizeGlobalSearchIndexResult).filter((result) => result.route);
  const normalizedPayload = {
    results: rows,
    stats: normalizeGlobalSearchStats(payload, rows, limit),
    dataState: text(payload?.data_state || payload?.dataState).trim(),
  };
  if (payload?.data_state === "ready" || rows.length) {
    globalSearchIndexQueryCache.set(cacheKey, normalizedPayload);
    return normalizedPayload;
  }
  return { results: [], stats: globalSearchStatsFromResults([], limit), dataState: "empty" };
}

async function searchIndexResultsForQuery(query) {
  const payload = await searchIndexPayloadForQuery(query, GLOBAL_SEARCH_RESULT_LIMIT);
  return payload.results;
}

function mergeGlobalSearchResults(primary = [], secondary = [], query = "", limit = GLOBAL_SEARCH_RESULT_LIMIT) {
  const resultMap = new Map();
  [...primary, ...secondary].forEach((result) => addGlobalSearchResult(resultMap, result));
  return pruneGlobalSearchResultsForQuery([...resultMap.values()], query)
    .sort((left, right) => (Number(right.score) || 0) - (Number(left.score) || 0) || text(left.typeLabel).localeCompare(text(right.typeLabel), "zh-Hans-CN") || text(left.title).localeCompare(text(right.title), "zh-Hans-CN"))
    .slice(0, limit);
}

function renderGlobalSearchPanel() {
  let panel = document.getElementById("globalSearchPanel");
  const root = document.querySelector(".global-search");
  if (!root) return;
  if (!panel) {
    document.body.insertAdjacentHTML("beforeend", '<div id="globalSearchPanel" class="global-search-panel" hidden></div>');
    panel = document.getElementById("globalSearchPanel");
  } else if (panel.parentElement !== document.body) {
    document.body.appendChild(panel);
  }
  const query = text(state.globalSearch).trim();
  const shouldShow = state.globalSearchOpen && query.length >= GLOBAL_SEARCH_MIN_QUERY_LENGTH;
  panel.hidden = !shouldShow;
  if (!shouldShow) {
    panel.innerHTML = "";
    return;
  }
  const rect = root.getBoundingClientRect();
  panel.style.left = `${Math.round(rect.left)}px`;
  panel.style.top = `${Math.round(rect.bottom + 8)}px`;
  panel.style.width = `${Math.round(rect.width)}px`;
  if (state.globalSearchLoading) {
    panel.innerHTML = '<div class="global-search-state">正在搜索...</div>';
    return;
  }
  if (!state.globalSearchResults.length) {
    panel.innerHTML = '<div class="global-search-state">未找到匹配结果</div>';
    return;
  }
  panel.innerHTML = `
    <div class="global-search-result-list" role="listbox" aria-label="全局搜索结果">
      ${state.globalSearchResults
        .map(
          (result, index) => {
            const metaLine = globalSearchResultMetaLine(result);
            const snippet = globalSearchResultSnippetLabel(result, query);
            return `
            <button class="global-search-result" type="button" role="option" data-global-search-result="${index}">
              <span class="global-search-result-type">${escapeHtml(result.typeLabel || "结果")}</span>
              <span class="global-search-result-main">
                <strong>${highlightFirstSearchText(result.title || "未命名结果", query)}</strong>
                ${metaLine ? `<small>${escapeHtml(metaLine)}</small>` : ""}
                ${snippet ? `<em>${highlightSearchText(snippet, query)}</em>` : ""}
              </span>
            </button>
          `;
          },
        )
        .join("")}
    </div>
    <div class="global-search-panel-footer">
      <button class="global-search-view-all" type="button" data-global-search-view-all>
        查看全部搜索结果
      </button>
    </div>
  `;
}

async function runGlobalSearch() {
  const options = arguments[0] || {};
  const renderPanel = options.panel !== false;
  const requestSeq = ++state.globalSearchRequestSeq;
  const query = text(state.globalSearch).trim();
  state.globalSearchOpen = renderPanel && Boolean(query);
  if (query.length < GLOBAL_SEARCH_MIN_QUERY_LENGTH) {
    state.globalSearchLoading = false;
    state.globalSearchResults = [];
    state.globalSearchResultStats = globalSearchStatsFromResults([], renderPanel ? GLOBAL_SEARCH_RESULT_LIMIT : GLOBAL_SEARCH_PAGE_RESULT_LIMIT);
    state.globalSearchLoadedQuery = query;
    if (renderPanel) renderGlobalSearchPanel();
    if (!renderPanel && state.activeView === "search") renderSearchPage();
    return;
  }
  state.globalSearchLoading = true;
  state.globalSearchResultStats = null;
  if (renderPanel) renderGlobalSearchPanel();
  await ensureGlobalSearchPackages();
  await ensureGlobalSearchStandardDetails();
  const resultLimit = renderPanel ? GLOBAL_SEARCH_RESULT_LIMIT : GLOBAL_SEARCH_PAGE_RESULT_LIMIT;
  const indexedPayload = await searchIndexPayloadForQuery(query, resultLimit);
  const indexedResults = indexedPayload.results;
  if (requestSeq !== state.globalSearchRequestSeq) return;
  state.globalSearchResults = mergeGlobalSearchResults(indexedResults, buildGlobalSearchResults(query, resultLimit), query, resultLimit);
  state.globalSearchResultStats = indexedPayload.dataState === "ready" || indexedResults.length
    ? indexedPayload.stats
    : globalSearchStatsFromResults(state.globalSearchResults, resultLimit);
  state.globalSearchLoading = false;
  state.globalSearchLoadedQuery = query;
  rememberCommittedSearchQuery("global", query);
  if (renderPanel) renderGlobalSearchPanel();
  if (!renderPanel && state.activeView === "search") renderSearchPage();
}

function resetGlobalSearchPageResults() {
  state.globalSearchPageLoading = false;
  state.globalSearchPageResults = [];
  state.globalSearchPageResultStats = null;
  state.globalSearchPageLoadedQuery = "";
  state.globalSearchPageLoadedFilter = "全部";
  state.globalSearchPageLoadedIndex = 0;
  state.globalSearchPageSelectedKey = "";
  state.globalSearchRestoreFocus = false;
}

function globalSearchPageWindowMatches(query = state.globalSearch, filter = state.globalSearchPageFilter, pageIndex = state.globalSearchPageIndex) {
  return (
    text(state.globalSearchPageLoadedQuery).trim() === text(query).trim() &&
    text(state.globalSearchPageLoadedFilter || "全部").trim() === (text(filter).trim() || "全部") &&
    Number(state.globalSearchPageLoadedIndex) === Number(pageIndex)
  );
}

function fallbackGlobalSearchPagePayload(query = "", limit = GLOBAL_SEARCH_PAGE_SIZE, offset = 0, category = "") {
  const fallbackLimit = Math.max(GLOBAL_SEARCH_PAGE_RESULT_LIMIT, offset + limit);
  const allResults = mergeGlobalSearchResults([], buildGlobalSearchResults(query, fallbackLimit), query, fallbackLimit);
  const filteredResults = category && category !== "全部" ? allResults.filter((result) => globalSearchResultCategory(result) === category) : allResults;
  const pageResults = filteredResults.slice(offset, offset + limit);
  return {
    results: pageResults,
    stats: globalSearchStatsFromResults(allResults, fallbackLimit),
    dataState: allResults.length ? "fallback" : "empty",
  };
}

async function runGlobalSearchPage() {
  const query = text(state.globalSearch).trim();
  const filter = text(state.globalSearchPageFilter || "全部").trim() || "全部";
  const pageIndex = clampGlobalSearchPageIndex(state.globalSearchPageIndex, Math.max(1, Math.ceil((globalSearchCategoryCount(state.globalSearchPageResultStats, filter, 0) || GLOBAL_SEARCH_PAGE_SIZE) / GLOBAL_SEARCH_PAGE_SIZE)));
  const requestSeq = ++state.globalSearchPageRequestSeq;
  const offset = (pageIndex - 1) * GLOBAL_SEARCH_PAGE_SIZE;
  if (query.length < GLOBAL_SEARCH_MIN_QUERY_LENGTH) {
    resetGlobalSearchPageResults();
    state.globalSearchPageLoadedQuery = query;
    if (state.activeView === "search") renderSearchPage();
    return;
  }
  state.globalSearchPageLoading = true;
  if (state.activeView === "search") renderSearchPage();
  await ensureGlobalSearchPackages();
  await ensureGlobalSearchStandardDetails();
  const category = filter === "全部" ? "" : filter;
  const indexedPayload = await searchIndexPayloadForQuery(query, GLOBAL_SEARCH_PAGE_SIZE, { offset, category });
  const useIndexedResults = indexedPayload.dataState === "ready" || indexedPayload.results.length;
  const pagePayload = useIndexedResults
    ? indexedPayload
    : fallbackGlobalSearchPagePayload(query, GLOBAL_SEARCH_PAGE_SIZE, offset, category);
  if (requestSeq !== state.globalSearchPageRequestSeq) return;
  state.globalSearchPageResults = list(pagePayload.results);
  state.globalSearchPageResultStats = pagePayload.stats || globalSearchStatsFromResults(state.globalSearchPageResults, GLOBAL_SEARCH_PAGE_SIZE);
  state.globalSearchPageLoading = false;
  state.globalSearchPageLoadedQuery = query;
  state.globalSearchPageLoadedFilter = filter;
  state.globalSearchPageLoadedIndex = pageIndex;
  state.globalSearchPageIndex = pageIndex;
  rememberCommittedSearchQuery("global", query);
  if (state.activeView === "search") renderSearchPage();
}

function clearGlobalSearchPanel({ keepQuery = false } = {}) {
  state.globalSearchRequestSeq++;
  state.globalSearchOpen = false;
  state.globalSearchLoading = false;
  state.globalSearchResults = [];
  if (!keepQuery) state.globalSearch = "";
  syncSearchInputs();
  renderGlobalSearchPanel();
}

function findElementByDataAttr(attributeName, value) {
  const expected = text(value).trim();
  if (!expected) return null;
  return Array.from(document.querySelectorAll(`[${attributeName}]`)).find((node) => text(node.getAttribute(attributeName)).trim() === expected) || null;
}

function activeGlobalSearchRootElement() {
  return activeSearchRootElement();
}

function activeSearchRootElement() {
  const workspaceMap = {
    overview: "overviewWorkspace",
    catalogue: "catalogueWorkspace",
    search: "searchWorkspace",
    settings: "settingsWorkspace",
    capabilities: "capabilityWorkspace",
    environment: "environmentWorkspace",
    "dev-lifecycle": "devLifecycleWorkspace",
    "data-lifecycle": "dataLifecycleWorkspace",
    maintenance: "maintenanceWorkspace",
    workbench: "workbenchWorkspace",
    content: "contentWorkspace",
    placeholder: "placeholderWorkspace",
  };
  return $(workspaceMap[state.activeView]) || document.querySelector(".app-main") || document.body;
}

function globalSearchTargetTexts(result = {}) {
  const values = [
    result.targetText,
    result.title,
    result.code,
    result.subtitle,
  ]
    .map((value) => cleanGlobalSearchDisplayText(value))
    .filter(Boolean);
  return [...new Set(values.flatMap((value) => [value, value.replace(/^\S+\s+/, "").trim()].filter(Boolean)))];
}

function nodeBusinessText(node) {
  if (!node) return "";
  return text(
      node.getAttribute?.("data-copy-text") ||
      node.getAttribute?.("data-annotation-tooltip") ||
      node.getAttribute?.("data-standard-row-text") ||
      node.getAttribute?.("title") ||
      node.getAttribute?.("aria-label") ||
      node.textContent,
  ).trim();
}

function isSearchChromeNode(node) {
  return Boolean(node?.closest?.("#globalSearchPanel, .global-search, .topbar, .page-local-search-toolbar, .page-search-control, .capability-workbench-tools, .source-catalog-tools, .lifecycle-stage-search, [data-annotation-drawer], [data-annotation-context-menu]"));
}

function isVisibleSearchTarget(node) {
  if (!node || node.hidden || isSearchChromeNode(node)) return false;
  const rect = node.getBoundingClientRect?.();
  return Boolean(rect && rect.width > 0 && rect.height > 0);
}

function searchTargetCandidates(root) {
  if (!root) return [];
  const selectors = [
    "[data-copy-text]",
    '[data-annotation-value="true"]',
    "[data-annotation-target-ref]",
    "[data-maintenance-id]",
    "[data-capability-id]",
    "[data-environment-id]",
    "[data-environment-segment-id]",
    "[data-environment-object-id]",
    "[data-content-id]",
    "[data-standard-group]",
    "[data-standard-row-text]",
    "[data-standard-detail-key]",
    ".relation-chip",
    ".standard-tooltip-chip",
    ".standard-framework-name",
    ".management-chip",
    ".taxonomy-chip",
    ".catalog-row",
    ".tree-row",
    ".lifecycle-nav-row",
    ".source-nav-button",
    ".relationship-table td",
    ".relationship-table th",
    ".maintenance-table td",
    ".maintenance-table th",
    ".standard-framework-table td",
    ".standard-framework-table th",
    ".review-table td",
    ".review-table th",
    "td",
    "th",
    "tr",
    "button",
    "h1",
    "h2",
    "h3",
    "h4",
    "p",
    "li",
  ];
  return Array.from(root.querySelectorAll(selectors.join(","))).filter(isVisibleSearchTarget);
}

function textTargetElement(targetTexts = [], root = activeSearchRootElement()) {
  if (!root || !targetTexts.length) return null;
  const candidates = searchTargetCandidates(root);
  for (const targetText of targetTexts) {
    const exact = candidates.find((node) => nodeBusinessText(node) === targetText);
    if (exact) return exact;
  }
  for (const targetText of targetTexts) {
    const normalized = targetText.toLowerCase();
    const fuzzy = candidates.find((node) => {
      const value = nodeBusinessText(node).toLowerCase();
      return value && normalized && (value.includes(normalized) || normalized.includes(value));
    });
    if (fuzzy) return fuzzy;
  }
  return null;
}

function globalSearchTextTargetElement(result = {}) {
  return textTargetElement(globalSearchTargetTexts(result), activeGlobalSearchRootElement());
}

function dedupeNestedSearchTargets(nodes = []) {
  const unique = [];
  list(nodes).forEach((node) => {
    if (!node) return;
    const nested = unique.some((existing) => existing === node || existing.contains(node) || node.contains(existing));
    if (!nested) unique.push(node);
  });
  return unique;
}

function pageSearchTargetElements(query = "", root = activeSearchRootElement()) {
  const searchText = text(query).trim();
  if (!searchText || !root) return [];
  const targetAliases = searchQueryAliasesForText(searchText);
  const targets = [searchText, ...targetAliases, searchText.replace(/^\S+\s+/, "").trim(), ...targetAliases.map((value) => value.replace(/^\S+\s+/, "").trim())].filter(Boolean);
  const normalizedTargets = [...new Set(targets.map((value) => value.toLowerCase()).filter(Boolean))];
  if (!normalizedTargets.length) return [];
  const candidates = searchTargetCandidates(root);
  const matches = candidates.filter((node) => {
    const value = nodeBusinessText(node).toLowerCase();
    if (!value) return false;
    return normalizedTargets.some((target) => value.includes(target) || target.includes(value));
  });
  return dedupeNestedSearchTargets(matches);
}

function localSearchTargets(query) {
  return pageSearchTargetElements(query, state.activeView === "maintenance" ? $("sourceList") : activeSearchRootElement());
}

// Recount the newly rendered list without opening a row or scrolling the
// inspector. An unrelated page's last match index is never a fallback.
function restoreMaintenanceSearchPosition() {
  const query = text(state.search).trim(), scope = searchScopeForCurrentState();
  if (!query || state.pendingPageSearchReveal?.scope === scope || state.activeView !== "maintenance") return;
  const saved = state.maintenanceSearchPositions[scope];
  const targets = localSearchTargets(query);
  const count = targets.length;
  const index = count && saved?.query === query ? Math.min(count - 1, saved.index) : 0;
  state.pageSearchNavigation = { scope, query, index, count };
  if (targets[index]) markPageSearchTarget(targets[index]);
}

function pageSearchTextTargetElement(query = "") {
  return pageSearchTargetElements(query)[0] || null;
}

function clearPageSearchHighlights() {
  document.querySelectorAll(".page-search-target-highlight, .page-search-current-match, .page-search-current-container").forEach((node) => {
    node.classList.remove("page-search-target-highlight", "page-search-current-match", "page-search-current-container");
    node.removeAttribute("data-page-search-current");
    node.removeAttribute("data-page-search-context");
  });
}

function pageSearchContextTarget(target) {
  return (
    target?.closest?.(
      [
        ".tree-row",
        ".environment-tree-row",
        ".lifecycle-nav-row",
        "[data-lifecycle-kind][data-lifecycle-id]",
        "[data-capability-id]",
        "[data-environment-id]",
        "[data-environment-segment-id]",
        "[data-environment-object-id]",
        "[data-environment-row-id]",
        "[data-maintenance-id]",
        "[data-search-page-result]",
        "tr",
      ].join(", "),
    ) || null
  );
}

function pageSearchHighlightTargets(target) {
  return [...new Set([target, pageSearchContextTarget(target)].filter(Boolean))];
}

function markPageSearchTarget(target) {
  if (!target) return;
  target.classList.add("page-search-current-match");
  target.setAttribute("data-page-search-current", "true");
  const context = pageSearchContextTarget(target);
  if (context && context !== target) {
    context.classList.add("page-search-current-container");
    context.setAttribute("data-page-search-context", "true");
  }
}

function expandSearchTargetLineage(target) {
  let node = target?.parentElement || null;
  while (node && node !== document.body) {
    if (node.tagName === "DETAILS") node.open = true;
    node = node.parentElement;
  }
  expandAnnotationHiddenLineage(target);
}

function scrollSearchTargetIntoView(target, attempt = 0) {
  if (!target?.scrollIntoView) return;
  const behavior = attempt ? "auto" : "smooth";
  target.scrollIntoView({ block: "center", inline: "nearest", behavior });
  requestAnimationFrame(() => {
    const targetRect = target.getBoundingClientRect?.();
    if (!targetRect) return;
    let node = target.parentElement;
    while (node && node !== document.body) {
      const style = window.getComputedStyle(node);
      const canScrollY = /(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 2;
      const canScrollX = /(auto|scroll)/.test(style.overflowX) && node.scrollWidth > node.clientWidth + 2;
      if (canScrollY || canScrollX) {
        const rect = node.getBoundingClientRect();
        if (canScrollY && (targetRect.top < rect.top + 24 || targetRect.bottom > rect.bottom - 24)) {
          node.scrollTop += targetRect.top - rect.top - Math.max(24, (node.clientHeight - targetRect.height) / 2);
        }
        if (canScrollX && (targetRect.left < rect.left + 24 || targetRect.right > rect.right - 24)) {
          node.scrollLeft += targetRect.left - rect.left - Math.max(24, (node.clientWidth - targetRect.width) / 2);
        }
      }
      node = node.parentElement;
    }
  });
}

function updatePageSearchControls() {
  const currentScope = searchScopeForCurrentState();
  const nav = state.pageSearchNavigation || {};
  document.querySelectorAll("[data-page-search-status]").forEach((node) => {
    const scope = text(node.dataset.pageSearchStatus).trim() || currentScope;
    const query = pageSearchQueryForScope(scope);
    const matchSet = pageSearchMatchSet(scope, query);
    const isActive = scope === nav.scope && query && query === nav.query;
    const count = matchSet ? matchSet.matches.length : isActive ? Number(nav.count) || 0 : 0;
    const rawIndex = isActive && count ? Number(nav.index) || 0 : 0;
    const index = count ? Math.max(0, Math.min(count - 1, rawIndex)) : 0;
    node.textContent = query ? `${count ? index + 1 : 0}/${count}` : "";
  });
  document.querySelectorAll("[data-page-search-step]").forEach((button) => {
    const scope = text(button.dataset.pageSearchScope).trim() || currentScope;
    const query = pageSearchQueryForScope(scope);
    const matchSet = pageSearchMatchSet(scope, query);
    const isActive = scope === nav.scope && query && query === nav.query;
    const count = matchSet ? matchSet.matches.length : isActive ? Number(nav.count) || 0 : 0;
    button.disabled = !query || count < 2;
  });
}

function revealPageSearchTarget(pending = state.pendingPageSearchReveal, attempt = 0) {
  if (!pending?.query || pending !== state.pendingPageSearchReveal) return false;
  if (pending.scope && pending.scope !== searchScopeForCurrentState()) return false;
  if (state.activeRoute === "/knowledge/capabilities" && !pending.targetAttribute && !pending.maintenanceResult &&
      window.sapdComponents?.CapabilityDirectoryMaintenanceTable?.revealHit?.(pending.query, pending.index)) return true;
  const targets = pending.maintenanceResult ? pageSearchTargetElements(pending.query) : localSearchTargets(pending.query);
  const count = targets.length;
  const requestedIndex = Number.isFinite(Number(pending.index)) ? Number(pending.index) : Number(state.pageSearchNavigation?.index) || 0;
  const activeIndex = count ? ((requestedIndex % count) + count) % count : 0;
  const displayCount = Number.isFinite(Number(pending.displayCount)) ? Number(pending.displayCount) : count;
  const displayIndex = Number.isFinite(Number(pending.displayIndex)) ? Number(pending.displayIndex) : activeIndex;
  state.pageSearchNavigation = {
    scope: pending.scope || searchScopeForCurrentState(),
    query: pending.query,
    index: displayIndex,
    count: displayCount,
  };
  if (state.activeView === "maintenance" && !pending.maintenanceResult && pending.query === state.search) {
    state.maintenanceSearchPositions[state.pageSearchNavigation.scope] = { query: pending.query, index: displayIndex };
  }
  updatePageSearchControls();
  let target = null;
  if (pending.targetAttribute === "data-lifecycle-id" && pending.targetId) {
    const kind = pending.scope === "data-security" ? "data" : "dev";
    const safeTargetId = window.CSS?.escape ? window.CSS.escape(pending.targetId) : text(pending.targetId).replace(/["\\]/g, "\\$&");
    const contentRoot = kind === "data" ? $("dataLifecycleMatrix") : $("devLifecycleLane");
    const selector = `[data-lifecycle-kind="${kind}"][data-lifecycle-id="${safeTargetId}"] .lifecycle-search-mark`;
    const marks = Array.from((contentRoot || document).querySelectorAll(selector)).filter(isVisibleSearchTarget);
    const markIndex = Number.isFinite(Number(pending.lifecycleOccurrenceIndex)) ? Number(pending.lifecycleOccurrenceIndex) : activeIndex;
    target = marks[Math.max(0, Math.min(marks.length - 1, markIndex))] || null;
  }
  if (!target && pending.targetAttribute && pending.targetId) {
    const preferredTarget = findElementByDataAttr(pending.targetAttribute, pending.targetId);
    if (preferredTarget && isVisibleSearchTarget(preferredTarget)) target = preferredTarget;
  }
  if (!pending.maintenanceResult) target = target || targets[activeIndex] || null;
  else target = globalSearchTargetElement(pending.maintenanceResult);
  if (target) {
    expandSearchTargetLineage(target);
    target.hidden = false;
    clearPageSearchHighlights();
    scrollSearchTargetIntoView(target, attempt);
    markPageSearchTarget(target);
    target.classList.add("page-search-target-highlight");
    window.setTimeout(() => target.classList.remove("page-search-target-highlight"), 2600);
    state.pendingPageSearchReveal = null;
    return true;
  }
  if (attempt >= 10) {
    state.pendingPageSearchReveal = null;
    return false;
  }
  window.setTimeout(() => revealPageSearchTarget(pending, attempt + 1), attempt < 4 ? 80 : 180);
  return false;
}

function flushPageSearchReveal() {
  const pending = state.pendingPageSearchReveal;
  if (!pending?.query) {
    updatePageSearchControls();
    return;
  }
  requestAnimationFrame(() => revealPageSearchTarget(pending));
}

function movePageSearchMatch(delta = 1, scope = searchScopeForCurrentState()) {
  const query = pageSearchQueryForScope(scope);
  if (!query || deferIssueNavigation(() => movePageSearchMatch(delta, scope), "下一处匹配")) return;
  if (scope === "workbench:/workbench/annotations" && moveWorkbenchIssueSearchMatch(delta, query)) return;
  if (scope === "development-security" || scope === "data-security") {
    moveLifecyclePageSearchMatch(scope === "data-security" ? "data" : "dev", delta, query);
    return;
  }
  if (scope === "capability-mapping" && moveCapabilityPageSearchMatch(delta, query)) return;
  if (scope === "environment-mapping" && moveEnvironmentPageSearchMatch(delta, query)) return;
  if (state.activeRoute === "/knowledge/capabilities" &&
      window.sapdComponents?.CapabilityDirectoryMaintenanceTable?.revealHit?.(query, (state.pageSearchNavigation?.index || 0) + delta)) return;
  const targets = localSearchTargets(query);
  const count = targets.length;
  const nav = state.pageSearchNavigation || {};
  const currentIndex = nav.scope === scope && nav.query === query ? Number(nav.index) || 0 : 0;
  const nextIndex = count ? ((currentIndex + delta) % count + count) % count : 0;
  state.pendingPageSearchReveal = { scope, query, index: nextIndex };
  revealPageSearchTarget(state.pendingPageSearchReveal, 1);
}

function lifecycleSearchRowsForKind(kind = "dev") {
  const safeKind = kind === "data" ? "data" : "dev";
  return Array.from(document.querySelectorAll(`[data-lifecycle-kind="${safeKind}"][data-lifecycle-id]`));
}

function lifecycleSearchScopeForKind(kind = "dev") {
  return kind === "data" ? "data-security" : "development-security";
}

function searchQueryOccurrenceCount(value = "", query = "") {
  const source = text(value).toLowerCase();
  const needle = text(query).trim().toLowerCase();
  if (!source || !needle) return 0;
  let count = 0;
  let cursor = 0;
  while (cursor < source.length) {
    const index = source.indexOf(needle, cursor);
    if (index < 0) break;
    count += 1;
    cursor = index + Math.max(needle.length, 1);
  }
  return count;
}

function lifecycleSearchOccurrenceSources(row = {}) {
  const values = [row.code, row.title, row.description, row.goal, row.order];
  const fields = row.originalBusinessFields || {};
  for (const [name, value] of Object.entries(fields)) {
    if (name !== "软件开发模式" || !row.developmentModeText) values.push(value);
  }
  if (row.developmentModeText) values.push(row.developmentModeText);
  [
    "mainActivities",
    "securityActivities",
    "policyRequirements",
    ...(row.developmentModeText ? [] : ["developmentTypes"]),
    "developmentServices",
    "developmentModules",
    "technicalServices",
    "technologyModules",
    "technicalMeasures",
    "scenes",
  ].forEach((key) => {
    list(row[key]).forEach((item) => {
      if (item && typeof item === "object") {
        values.push(item.code, item.title, item.name, item.description, item.category, item.objectKind, item.value, item.requirement);
        list(item.modules).forEach((module) => values.push(module?.code, module?.title, module?.name, module?.description, module?.objectKind));
      } else {
        values.push(item);
      }
    });
  });
  return values.map(text).filter(Boolean);
}

function lifecycleItemSearchValues(item = {}) {
  if (!item || typeof item !== "object") return [item];
  return [
    item.code,
    item.title,
    item.name,
    item.description,
    item.category,
    item.objectKind,
    item.object_kind,
    item.value,
    item.requirement,
    item.level,
    item.label,
    item.text,
    item.reference,
    item.status,
  ];
}

function lifecycleDataPolicyRowTargetRef(stageId = "", row = {}) {
  const ownerId = text(stageId).trim();
  const rowId = text(row.id).trim();
  return ownerId && rowId ? `lifecycle_policy_row:${ownerId}:${rowId}` : "";
}

function lifecycleDataPolicyRelationType(item = {}, fallback = "security_technology_module") {
  const type = text(item.type).trim();
  if (type) return type;
  const objectKind = text(item.objectKind || item.object_kind).trim();
  return objectKind.includes("措施") ? "security_technical_measure" : fallback;
}

function lifecycleDataPolicyRelationTargetRef(stageId = "", row = {}, relationType = "", item = {}) {
  const ownerId = text(stageId).trim();
  const rowId = text(row.id).trim();
  const objectId = text(item.id || item.code || item.title || item.name).trim();
  return ownerId && rowId && relationType && objectId ? `lifecycle_policy_relation:${relationType}:${ownerId}:${rowId}:${objectId}` : "";
}

function lifecycleDataPolicyOccurrenceMatches(stage = {}, query = "") {
  const stageId = text(stage.id).trim();
  const stageTitle = [stage.code, stage.title].filter(Boolean).join(" ");
  const matches = [];
  const pushMatches = (count, targetRef, title) => {
    const normalizedCount = Math.max(0, Number(count) || 0);
    if (!normalizedCount || !targetRef) return;
    for (let index = 0; index < normalizedCount; index += 1) {
      matches.push({
        id: `${stageId || "stage"}::${targetRef}::${matches.length}`,
        stageId,
        occurrenceIndex: 0,
        targetRef,
        title: title || stageTitle,
      });
    }
  };
  list(stage.dataPolicyRows).forEach((row) => {
    const rowTargetRef = lifecycleDataPolicyRowTargetRef(stageId, row);
    const rowLabel = [stageTitle, row.category, row.sequence].filter(Boolean).join(" / ");
    const rowValueCount = [row.category, row.sequence].reduce((total, value) => total + searchQueryOccurrenceCount(value, query), 0);
    pushMatches(rowValueCount, rowTargetRef, rowLabel);
    list(row.policies).forEach((policy) => {
      const count = lifecycleItemSearchValues(policy).reduce((total, value) => total + searchQueryOccurrenceCount(value, query), 0);
      pushMatches(count, rowTargetRef, [rowLabel, policy.code || policy.label].filter(Boolean).join(" / "));
    });
    list(row.technicalServices).forEach((service) => {
      const targetRef = lifecycleDataPolicyRelationTargetRef(stageId, row, "security_technical_service", service);
      const count = lifecycleItemSearchValues(service).reduce((total, value) => total + searchQueryOccurrenceCount(value, query), 0);
      pushMatches(count, targetRef, [rowLabel, service.code, service.title || service.name].filter(Boolean).join(" / "));
    });
    list(row.technologyModules).forEach((item) => {
      const relationType = lifecycleDataPolicyRelationType(item);
      const targetRef = lifecycleDataPolicyRelationTargetRef(stageId, row, relationType, item);
      const count = lifecycleItemSearchValues(item).reduce((total, value) => total + searchQueryOccurrenceCount(value, query), 0);
      pushMatches(count, targetRef, [rowLabel, item.code, item.title || item.name].filter(Boolean).join(" / "));
    });
  });
  return matches;
}

function lifecycleOccurrenceMatches(matchedStages = [], query = "") {
  const normalizedQuery = text(query).trim();
  if (!normalizedQuery) return [];
  return list(matchedStages).flatMap((row) => {
    const targetedMatches = lifecycleDataPolicyOccurrenceMatches(row, normalizedQuery);
    const sources = lifecycleSearchOccurrenceSources(row);
    let count = sources.reduce((total, value) => total + searchQueryOccurrenceCount(value, normalizedQuery), 0);
    if (!count && !targetedMatches.length) count = searchQueryOccurrenceCount(row.searchText, normalizedQuery);
    if (!count && targetedMatches.length) return targetedMatches;
    if (!count) count = 1;
    const genericMatches = Array.from({ length: count }, (_, occurrenceIndex) => ({
      id: `${row.id || "stage"}::${occurrenceIndex}`,
      stageId: row.id,
      occurrenceIndex,
      title: [row.code, row.title].filter(Boolean).join(" "),
    }));
    return [...genericMatches, ...targetedMatches];
  });
}

function updateLifecyclePageSearchNavigation(kind = "dev", matchedStages = [], query = "") {
  const scope = lifecycleSearchScopeForKind(kind);
  const normalizedQuery = text(query).trim();
  if (!normalizedQuery) {
    clearPageSearchMatchSet(scope);
    if (state.pageSearchNavigation?.scope === scope) state.pageSearchNavigation = { scope, query: "", index: 0, count: 0 };
    updatePageSearchControls();
    return;
  }
  const rows = lifecycleOccurrenceMatches(matchedStages, normalizedQuery);
  const selectedId = kind === "data" ? state.selectedDataProcessId : state.selectedDevProcessId;
  const nav = state.pageSearchNavigation || {};
  const previousIndex = nav.scope === scope && nav.query === normalizedQuery ? Number(nav.index) || 0 : 0;
  const previousMatch = rows[Math.max(0, Math.min(rows.length - 1, previousIndex))];
  const activeMatch = previousMatch?.stageId === selectedId ? previousMatch : rows.find((row) => row.stageId === selectedId) || rows[0] || null;
  setPageSearchMatchSet(scope, normalizedQuery, rows, activeMatch?.id || "");
  if (activeMatch && state.pendingPageSearchReveal?.scope === scope && state.pendingPageSearchReveal?.query === normalizedQuery) {
    state.pendingPageSearchReveal.targetAttribute = activeMatch.targetRef ? "data-lifecycle-target-ref" : "data-lifecycle-id";
    state.pendingPageSearchReveal.targetId = activeMatch.targetRef || activeMatch.stageId;
    state.pendingPageSearchReveal.lifecycleOccurrenceIndex = activeMatch.occurrenceIndex;
    state.pendingPageSearchReveal.displayIndex = rows.findIndex((row) => row.id === activeMatch.id);
    state.pendingPageSearchReveal.displayCount = rows.length;
  }
  updatePageSearchControls();
}

function moveLifecyclePageSearchMatch(kind = "dev", delta = 1, query = "") {
  const scope = lifecycleSearchScopeForKind(kind);
  const matchSet = pageSearchMatchSet(scope, query);
  const rows = matchSet?.matches || [];
  const count = rows.length;
  if (!count) {
    state.pageSearchNavigation = { scope, query, index: 0, count: 0 };
    updatePageSearchControls();
    return;
  }
  const selectedId = kind === "data" ? state.selectedDataProcessId : state.selectedDevProcessId;
  const nav = state.pageSearchNavigation || {};
  const selectedIndex = Math.max(0, rows.findIndex((row) => text(row.stageId || row.id).trim() === text(selectedId).trim()));
  const currentIndex = nav.scope === scope && nav.query === text(query).trim() ? Number(nav.index) || selectedIndex : selectedIndex;
  const nextIndex = ((currentIndex + delta) % count + count) % count;
  const nextMatch = rows[nextIndex] || {};
  const nextId = text(nextMatch.stageId || nextMatch.id).trim();
  if (kind === "data") state.selectedDataProcessId = nextId;
  else state.selectedDevProcessId = nextId;
  state.pageSearchNavigation = { scope, query, index: nextIndex, count };
  state.pendingPageSearchReveal = {
    scope,
    query,
    index: 0,
    targetAttribute: nextMatch.targetRef ? "data-lifecycle-target-ref" : "data-lifecycle-id",
    targetId: nextMatch.targetRef || nextId,
    lifecycleOccurrenceIndex: Number(nextMatch.occurrenceIndex) || 0,
    displayIndex: nextIndex,
    displayCount: count,
  };
  renderLifecycle(kind);
  flushPageSearchReveal();
}

function searchDisplayContext(value) {
  const label = cleanGlobalSearchDisplayText(value);
  if (isInternalSearchCode(label) || /来源证据|工作表名|源工作表|源文件名|导入批次|源行号|数据包版本|\b(?:source_ref|source_file|source_id|raw_sheet|raw_value|import_id|generated_at)\b|\.xlsx\b/i.test(label)) return "";
  return label;
}

function globalSearchResultMetaLine(result = {}) {
  const category = globalSearchResultCategory(result);
  const subtitle = searchDisplayContext(result.subtitle).replace(/(\S+)(?:\s+\1)+(?=\s|$)/g, "$1");
  const parts = [globalSearchRouteLabel(result.route), result.typeLabel !== category ? searchDisplayContext(result.typeLabel) : "", subtitle];
  return [...new Set(parts.filter(Boolean))].join(" · ");
}

function globalSearchResultSnippetLabel(result = {}, query = "") {
  const title = normalizeSearchText(result.title);
  if (query && title.includes(normalizeSearchText(query))) return "";
  return searchDisplayContext(globalSearchResultSnippet(result, query));
}

function highlightSearchText(value = "", query = "") {
  const source = text(value);
  const needle = text(query).trim();
  if (!source || !needle) return escapeHtml(source);
  const lowerSource = source.toLowerCase();
  const lowerNeedle = needle.toLowerCase();
  let cursor = 0;
  let output = "";
  while (cursor < source.length) {
    const nextIndex = lowerSource.indexOf(lowerNeedle, cursor);
    if (nextIndex < 0) {
      output += escapeHtml(source.slice(cursor));
      break;
    }
    output += escapeHtml(source.slice(cursor, nextIndex));
    output += `<mark class="global-search-snippet-mark">${escapeHtml(source.slice(nextIndex, nextIndex + needle.length))}</mark>`;
    cursor = nextIndex + needle.length;
  }
  return output || escapeHtml(source);
}

function highlightFirstSearchText(value = "", query = "") {
  const source = text(value);
  const needle = text(query).trim();
  if (!source || !needle) return escapeHtml(source);
  const index = source.toLowerCase().indexOf(needle.toLowerCase());
  if (index < 0) return escapeHtml(source);
  return `${escapeHtml(source.slice(0, index))}<mark class="global-search-snippet-mark">${escapeHtml(source.slice(index, index + needle.length))}</mark>${escapeHtml(source.slice(index + needle.length))}`;
}

function globalSearchPageStateKey(query = state.globalSearch, filter = state.globalSearchPageFilter, page = state.globalSearchPageIndex) {
  return [text(query).trim().toLowerCase(), text(filter).trim() || "全部", Math.max(1, Number(page) || 1)].join("::");
}

function globalSearchPageScrollHost() {
  return $("searchWorkspace")?.querySelector?.(".global-search-page-results") || null;
}

function rememberGlobalSearchPageScroll({ persist = false } = {}) {
  const host = globalSearchPageScrollHost();
  if (!host) return;
  state.globalSearchPageScrollPositions = {
    ...(state.globalSearchPageScrollPositions || {}),
    [globalSearchPageStateKey()]: Math.max(0, Math.round(host.scrollTop || 0)),
  };
  if (persist) persistWorkspaceState();
}

function resetGlobalSearchPageScroll() {
  state.globalSearchPageScrollPositions = {
    ...(state.globalSearchPageScrollPositions || {}),
    [globalSearchPageStateKey()]: 0,
  };
}

function restoreGlobalSearchPageScroll() {
  const key = globalSearchPageStateKey();
  const top = Math.max(0, Number(state.globalSearchPageScrollPositions?.[key]) || 0);
  requestAnimationFrame(() => {
    const host = globalSearchPageScrollHost();
    if (!host || state.activeView !== "search" || globalSearchPageStateKey() !== key) return;
    host.scrollTop = top;
    if (!state.globalSearchRestoreFocus || state.globalSearchPageLoading || !globalSearchPageWindowMatches(state.globalSearch, state.globalSearchPageFilter, state.globalSearchPageIndex)) return;
    state.globalSearchRestoreFocus = false;
    const selected = Array.from(host.querySelectorAll("[data-search-page-result]"))
      .find((row) => row.dataset.searchPageResult === state.globalSearchPageSelectedKey);
    if (selected) selected.focus({ preventScroll: true });
    else if (state.globalSearchPageSelectedKey) announceAppStatus("原搜索结果已不在本页，请重新选择。");
  });
}

function searchSelectorStringValue(value = "") {
  return text(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function findLifecycleSearchTargetByRef(targetRef = "", root = document) {
  const normalizedTargetRef = text(targetRef).trim();
  if (!normalizedTargetRef || !root?.querySelector) return null;
  return root.querySelector(`[data-lifecycle-target-ref="${searchSelectorStringValue(normalizedTargetRef)}"]`);
}

function lifecycleSearchValueTargetElement(result = {}, kind = "dev") {
  const processId = text(result.selectedProcessId).trim();
  const targetRef = text(result.targetRef || result.target_ref).trim();
  if (targetRef) {
    const targetByRef = findLifecycleSearchTargetByRef(targetRef, kind === "data" ? $("dataLifecycleMatrix") || document : $("devLifecycleLane") || document);
    if (targetByRef) return targetByRef;
  }
  const targetText = text(result.targetText || result.title).trim();
  if (!processId || !targetText) return null;
  const safeProcessId = window.CSS?.escape ? window.CSS.escape(processId) : processId.replace(/["\\]/g, "\\$&");
  const selector = `[data-lifecycle-kind="${kind}"][data-lifecycle-id="${safeProcessId}"] [data-copy-text]`;
  const candidates = Array.from(document.querySelectorAll(selector));
  const exact = candidates.find((node) => text(node.getAttribute("data-copy-text")).trim() === targetText);
  if (exact) return exact;
  const normalized = targetText.toLowerCase();
  return candidates.find((node) => text(node.getAttribute("data-copy-text")).toLowerCase().includes(normalized)) || null;
}

function selectorStringValue(value = "") {
  return searchSelectorStringValue(value);
}

function capabilityRelationTargetRef(result = {}) {
  return text(result.targetRef || result.target_ref).trim();
}

function parseCapabilityRelationTargetRef(result = {}) {
  const targetRef = capabilityRelationTargetRef(result);
  if (!targetRef.startsWith("capability_relation:")) return null;
  const [, relationType = "", focusId = "", ...objectParts] = targetRef.split(":");
  const objectId = objectParts.join(":");
  if (!relationType || !focusId || !objectId) return null;
  return { targetRef, relationType, focusId, objectId };
}

function capabilityRelationTabForSearchResult(result = {}) {
  const parsed = parseCapabilityRelationTargetRef(result);
  if (!parsed) return "";
  if (["security_technical_service", "security_technology_module", "security_technical_measure"].includes(parsed.relationType)) return "technical";
  return "";
}

function capabilitySearchValueTargetElement(result = {}) {
  const root = $("capabilityWorkspace") || document;
  const parsed = parseCapabilityRelationTargetRef(result);
  if (parsed?.targetRef) {
    const target = root.querySelector(`[data-capability-relation-target-ref="${selectorStringValue(parsed.targetRef)}"]`);
    if (target) return target;
  }
  if (parsed?.objectId) {
    const objectTarget = root.querySelector(
      `[data-capability-relation-type="${selectorStringValue(parsed.relationType)}"][data-capability-relation-object-id="${selectorStringValue(parsed.objectId)}"]`,
    );
    if (objectTarget) return objectTarget;
  }
  const targetText = text(result.targetText || result.title).trim();
  if (!targetText) return null;
  const candidates = Array.from(root.querySelectorAll("[data-copy-text]"));
  const exact = candidates.find((node) => text(node.getAttribute("data-copy-text")).trim() === targetText);
  if (exact) return exact;
  const normalized = targetText.toLowerCase();
  return candidates.find((node) => text(node.getAttribute("data-copy-text")).toLowerCase().includes(normalized)) || null;
}

function environmentSearchValueTargetElement(result = {}) {
  const targetText = text(result.targetText || result.title).trim();
  if (!targetText) return null;
  const root = $("environmentDetail")?.querySelector(".environment-tab-table-pane");
  if (!root || !environmentSelectionForObjectId(result.selectedEnvironmentObjectId, result.selectedEnvironmentId, result.selectedEnvironmentSegmentId)) return null;
  const candidates = Array.from(root.querySelectorAll("[data-copy-text]"));
  const exact = candidates.find((node) => text(node.getAttribute("data-copy-text")).trim() === targetText);
  if (exact) return exact;
  const normalized = targetText.toLowerCase();
  return candidates.find((node) => text(node.getAttribute("data-copy-text")).toLowerCase().includes(normalized)) || null;
}

function standardSearchTargetElement(result = {}) {
  const targetRef = text(result.targetRef || result.target_ref).trim();
  const rowId = standardSearchRowId(result, targetRef);
  if (result.standardFramework && result.standardFramework !== state.activeStandardFramework) return null;
  if (result.standardTableId && result.standardTableId !== state.activeStandardTableId) return null;
  const rows = Array.from($("sourceList")?.querySelectorAll("[data-standard-row-id]") || []);
  const matches = rows.filter((row) => (!rowId || row.dataset.standardRowId === rowId)
    && (!targetRef || row.dataset.standardTargetRef === targetRef));
  return matches.length === 1 ? matches[0] : null;
}

function standardSearchRowId(result = {}, targetRef = text(result.targetRef || result.target_ref).trim()) {
  return text(result.selectedMaintenanceId || result.objectId || result.object_id || (targetRef.startsWith("standard_control:") ? targetRef.split(":").slice(3).join(":") : "")).trim();
}

function globalSearchPageRevealOptions(result = {}) {
  const targetRef = text(result.targetRef || result.target_ref).trim();
  if (!targetRef.startsWith("standard_control:")) return result.selectedMaintenanceId ? { maintenanceResult: result } : {};
  const rowId = standardSearchRowId(result, targetRef);
  const target = rowId ? { targetAttribute: "data-standard-row-id", targetId: rowId } : { targetAttribute: "data-standard-target-ref", targetId: targetRef };
  return { ...target, maintenanceResult: result };
}

function globalSearchTargetElement(result = {}) {
  if (text(result.targetRef || result.target_ref).trim().startsWith("standard_control:")) {
    return standardSearchTargetElement(result);
  }
  if (result.selectedCapabilityId) {
    if (/^capability_relation:/.test(text(result.targetRef || result.target_ref))) {
      const valueTarget = capabilitySearchValueTargetElement(result);
      if (valueTarget) return valueTarget;
    }
    const target = findElementByDataAttr("data-capability-id", result.selectedCapabilityId);
    if (target) return target;
  }
  if (result.selectedMaintenanceId) {
    const rows = Array.from($("sourceList")?.querySelectorAll("[data-maintenance-id]") || []);
    const matches = rows.filter((row) => row.dataset.maintenanceId === result.selectedMaintenanceId);
    return matches.length === 1 ? matches[0] : null;
  }
  if (result.selectedProcessId) {
    const kind = result.route === "/data-security" ? "data" : "dev";
    const valueTarget = lifecycleSearchValueTargetElement(result, kind);
    if (valueTarget) return valueTarget;
    const target = Array.from(document.querySelectorAll(`[data-lifecycle-kind="${kind}"][data-lifecycle-id]`)).find((node) => text(node.dataset.lifecycleId).trim() === text(result.selectedProcessId).trim()) || null;
    if (target) return target;
  }
  if (result.selectedEnvironmentObjectId) {
    const valueTarget = environmentSearchValueTargetElement(result);
    if (valueTarget) return valueTarget;
    const location = environmentSelectionForObjectId(result.selectedEnvironmentObjectId, result.selectedEnvironmentId, result.selectedEnvironmentSegmentId);
    return location && Array.from(document.querySelectorAll("#environmentTree [data-environment-object-id]")).find((node) =>
      node.dataset.environmentObjectId === location.objectId && node.dataset.environmentId === location.environmentId
      && (node.dataset.environmentSegmentId || "") === (location.segmentId || ""));
  }
  if (result.selectedEnvironmentSegmentId) {
    const target = findElementByDataAttr("data-environment-segment-id", result.selectedEnvironmentSegmentId);
    if (target) return target;
  }
  if (result.selectedEnvironmentId) {
    const target = findElementByDataAttr("data-environment-id", result.selectedEnvironmentId);
    if (target) return target;
  }
  if (result.selectedContentId) {
    const target = findElementByDataAttr("data-content-id", result.selectedContentId);
    if (target) return target;
  }
  return globalSearchTextTargetElement(result);
}

function revealGlobalSearchTarget(result, attempt = 0) {
  if (result.selectedMaintenanceId) {
    const target = resolveRouteTarget(result.route);
    if (state.activeRoute !== target.route || state.selectedMaintenanceId !== result.selectedMaintenanceId
        || (target.maintenancePage && target.maintenancePage !== state.activeMaintenancePage)) return false;
  }
  const target = globalSearchTargetElement(result);
  if (target) {
    expandSearchTargetLineage(target);
    target.hidden = false;
    target.scrollIntoView({ block: "center", inline: "nearest", behavior: attempt ? "auto" : "smooth" });
    target.classList.add("global-search-target-highlight");
    window.setTimeout(() => target.classList.remove("global-search-target-highlight"), 2200);
    return true;
  }
  if (attempt >= 14 || result.selectedMaintenanceId) return false;
  window.setTimeout(() => revealGlobalSearchTarget(result, attempt + 1), attempt < 4 ? 120 : 260);
  return false;
}

function revealEnvironmentCatalogSelection(result = {}, attempt = 0) {
  const root = $("environmentTree");
  if (!root) {
    if (attempt < 14) window.setTimeout(() => revealEnvironmentCatalogSelection(result, attempt + 1), attempt < 4 ? 120 : 260);
    return false;
  }
  const selected = environmentSelectionForObjectId(
    result.selectedEnvironmentObjectId || result.selected_environment_object_id,
    result.selectedEnvironmentId || result.selected_environment_id,
    result.selectedEnvironmentSegmentId || result.selected_environment_segment_id,
  );
  if (selected && state.activeRoute === "/environment-mapping") {
    const matches = Array.from(root.querySelectorAll(".environment-tree-row.active")).filter((row) =>
      row.dataset.environmentId === selected.environmentId && (row.dataset.environmentSegmentId || "") === selected.segmentId
      && (row.dataset.environmentObjectId || "") === selected.objectId);
    if (matches.length === 1) {
      const [target] = matches;
      target.scrollIntoView({ block: "center", inline: "nearest", behavior: attempt ? "auto" : "smooth" });
      target.classList.add("global-search-target-highlight");
      window.setTimeout(() => target.classList.remove("global-search-target-highlight"), 2200);
      return true;
    }
  }
  if (attempt >= 14) return false;
  window.setTimeout(() => revealEnvironmentCatalogSelection(result, attempt + 1), attempt < 4 ? 120 : 260);
  return false;
}

function expandCapabilityAncestors(targetId) {
  if (!targetId) return;
  const path = [];
  const visit = (item, ancestors = []) => {
    if (!item) return false;
    if (item.id === targetId) {
      path.push(...ancestors);
      return true;
    }
    const children = [...list(item.domains), ...list(item.capabilities), ...list(item.focuses)];
    return children.some((child) => visit(child, [...ancestors, item.id].filter(Boolean)));
  };
  list(state.capability?.categories).some((category) => visit(category, []));
  path.forEach((id) => state.expandedCapabilityIds.add(id));
}

function activateGlobalSearchResult(result) {
  if (!result?.route) return;
  if (deferIssueNavigation(() => activateGlobalSearchResult(result), result.title || result.route)) return;
  if (state.activeView === "search") {
    rememberGlobalSearchPageScroll();
    const index = globalSearchPageResults().indexOf(result);
    if (index >= 0) {
      state.globalSearchPageSelectedKey = globalSearchResultKey(result, index);
      state.globalSearchRestoreFocus = true;
    }
  }
  const activationQuery = searchTextForActivatedResult(result);
  clearGlobalSearchPanel({ keepQuery: true });
  const route = result.route === "/guides" && result.selectedContentId ? "/guides?collection=local" : result.route;
  if (activateRoute(route, { resume: () => activateGlobalSearchResult(result) }) === false) return;
  if (result.standardFramework) state.activeStandardFramework = result.standardFramework;
  if (result.standardTableId) state.activeStandardTableId = result.standardTableId;
  if (result.referenceTab) state.activeReferenceTab = result.referenceTab;
  clearDestinationSearchForGlobalActivation(result.route);
  if (activationQuery && routeHasPageSearch(result.route)) {
    queuePageSearchReveal(activationQuery, searchScopeForCurrentState(), globalSearchPageRevealOptions(result));
  }
  if (result.selectedCapabilityId) {
    const capabilitySelectionChanged = state.selectedCapabilityId !== result.selectedCapabilityId;
    state.selectedCapabilityId = result.selectedCapabilityId;
    expandCapabilityAncestors(result.selectedCapabilityId);
    ensureCapabilityWorkspaceViewForSelection(result.selectedCapabilityId);
    const capabilityRelationTab = capabilityRelationTabForSearchResult(result);
    if (capabilityRelationTab) {
      state.activeCapabilityRelationTab = capabilityRelationTab;
      state.lastCapabilityRelationSelectionId = result.selectedCapabilityId;
    } else if (capabilitySelectionChanged) {
      state.activeCapabilityRelationTab = "overview";
    }
    renderCapabilities();
  }
  if (result.selectedMaintenanceId) {
    shellDashboard.pendingServiceId = null;
    shellDashboard.serviceOrigin = null;
    state.selectedMaintenanceId = result.selectedMaintenanceId;
    renderMaintenance();
  }
  if (result.selectedProcessId && result.route === "/development-security") {
    state.selectedDevProcessId = result.selectedProcessId;
    if (activationQuery) {
      queuePageSearchReveal(activationQuery, "development-security");
    }
    renderLifecycle("dev");
  }
  if (result.selectedProcessId && result.route === "/data-security") {
    state.selectedDataProcessId = result.selectedProcessId;
    if (activationQuery) {
      queuePageSearchReveal(activationQuery, "data-security");
    }
    renderLifecycle("data");
  }
  if (result.selectedContentId) {
    state.selectedContentId = result.selectedContentId;
    renderContent();
  }
  if (result.selectedEnvironmentId || result.selectedEnvironmentSegmentId || result.selectedEnvironmentObjectId) {
    const parentSelection = environmentSelectionForObjectId(result.selectedEnvironmentObjectId, result.selectedEnvironmentId, result.selectedEnvironmentSegmentId);
    state.activeEnvironmentTab = "mapping";
    state.environmentCatalogCollapsed = false;
    state.selectedEnvironmentId = result.selectedEnvironmentId || parentSelection?.environmentId || null;
    state.selectedEnvironmentSegmentId = result.selectedEnvironmentSegmentId || parentSelection?.segmentId || null;
    state.selectedEnvironmentObjectId = result.selectedEnvironmentObjectId || parentSelection?.objectId || null;
    if (state.selectedEnvironmentId) state.expandedEnvironmentIds.add(state.selectedEnvironmentId);
    if (state.selectedEnvironmentSegmentId) state.expandedEnvironmentIds.add(state.selectedEnvironmentSegmentId);
    renderEnvironment();
    revealEnvironmentCatalogSelection(result);
  }
  persistWorkspaceState();
  if (result.selectedMaintenanceId && state.activeView === "maintenance") {
    const page = state.activeMaintenancePage;
    const route = state.activeRoute;
    window.sapdComponents.AppShell?.watchSearchNavigation?.(awaitMaintenanceRows(page), (attempt) => {
      if (page !== state.activeMaintenancePage || state.activeRoute !== route
          || state.selectedMaintenanceId !== result.selectedMaintenanceId || state.search) return;
      return revealGlobalSearchTarget(result, attempt);
    }, () => {
      if (state.pendingPageSearchReveal?.maintenanceResult === result) state.pendingPageSearchReveal = null;
    });
  } else revealGlobalSearchTarget(result);
  flushPageSearchReveal();
}

const ENVIRONMENT_BASEMAP_MIN_SCALE = 0.12;
const ENVIRONMENT_BASEMAP_MAX_SCALE = 4;
const ENVIRONMENT_BASEMAP_FIT_PADDING = 28;
const ENVIRONMENT_BASEMAP_DRAG_THRESHOLD = 5;
const ENVIRONMENT_BASEMAP_TOOLTIP_DELAY = 500;
const environmentBasemapTooltipState = {
  timer: 0,
  node: null,
};

const environmentBasemapHtmlCache = new Map();
const environmentBasemapNodeDetailsCache = new Map();
const ENVIRONMENT_BASEMAP_OBJECT_TYPE_LABELS = Object.freeze({
  information_environment: "信息化环境",
  environment_segment: "环境子类",
  information_object: "信息化对象",
  environment_zone: "环境区域",
  external_network: "外部网络",
  actor: "参与方",
  scope_type: "作用域",
  security_technical_service: "安全技术服务",
  security_technology_module: "安全技术模块",
  security_technical_measure: "安全技术措施",
});

const $ = (id) => document.getElementById(id);
const list = (value) => (Array.isArray(value) ? value : []);
const text = (value) => (value == null ? "" : String(value));

function announceAppStatus(message) {
  const region = $("appLiveStatus");
  const value = text(message).trim();
  if (!region || !value) return;
  region.textContent = "";
  window.setTimeout(() => {
    if (region.isConnected) region.textContent = value;
  }, 0);
}
const WORKSPACE_STATE_STORAGE_KEY = "sapd:workspace-state:v1";
const WORKSPACE_STATE_PERSIST_DELAY_MS = 120;
let workspaceStatePersistTimer = 0;
const MODELING_LANGUAGE_GUIDE_ROUTE = "/guides/security-architecture-modeling-language";
const MATURITY_MODEL_GUIDE_ROUTE = "/guides/maturity-model-usage";
const MATURITY_MODEL_GUIDE_DOCUMENT_PATH = "/assets/guides/maturity-model-usage.html?embed=1&v=p1-6-guide-navigation-20260919-1&density=p2-3-guide-density-20260716-2";
const MATURITY_MODEL_GUIDE_NAV_ITEMS = [
  { id: "method", label: "1. 成熟度方法论说明" },
  { id: "levels", label: "2. 成熟度等级描述" },
  { id: "tool", label: "3. 成熟度评估工具使用" },
  { id: "scoring", label: "4. 四要素评分与计分" },
  { id: "evidence", label: "5. 证据、访谈与技术服务" },
  { id: "report", label: "6. 结果解释与报告使用" },
];
const MODELING_LANGUAGE_GUIDE_TABS = [
  { id: "overview", label: "ArchiMate® 3.2 - 企业架构建模标准" },
  { id: "elements", label: "SAPD 元素图例" },
];
window.__sapdAnnotationAnchorVersion = "v2-contextual";
const ARCHIMATE_POSTER_ASSET_BASE = "./public/data/guides/archimate-poster";
const ARCHIMATE_POSTER_PDF_PATH = `${ARCHIMATE_POSTER_ASSET_BASE}/archimate-poster-v3.2-zh.pdf`;
const ARCHIMATE_POSTER_OVERVIEW_IMAGE = `${ARCHIMATE_POSTER_ASSET_BASE}/archimate-poster-overview.jpg`;
const ARCHIMATE_POSTER_OVERVIEW_SIZE = { width: 6741, height: 4768 };
const ARCHIMATE_POSTER_REGIONS = [
  {
    id: "business-general",
    title: "业务层与通用元素",
    summary: "Business Layer、通用元素与通用行为模型，是业务对象、角色、流程和通用 notation 的基础参考。",
    image: `${ARCHIMATE_POSTER_ASSET_BASE}/archimate-poster-region-business-general.jpg`,
    width: 578,
    height: 1700,
    hotspot: { left: 3.7, top: 5.8, width: 33.9, height: 39.3 },
  },
  {
    id: "application-layer",
    title: "应用层",
    summary: "Application Component、Function、Service、Data Object 等应用架构元素。",
    image: `${ARCHIMATE_POSTER_ASSET_BASE}/archimate-poster-region-application-layer.jpg`,
    width: 1056,
    height: 1439,
    hotspot: { left: 38.2, top: 5.8, width: 21.9, height: 25.9 },
  },
  {
    id: "technology-physical",
    title: "技术层与物理层",
    summary: "Artifact、Device、Node、Communication Network、Facility、Equipment 等技术和物理元素。",
    image: `${ARCHIMATE_POSTER_ASSET_BASE}/archimate-poster-region-technology-physical.jpg`,
    width: 1014,
    height: 1439,
    hotspot: { left: 60.7, top: 5.8, width: 21.6, height: 25.9 },
  },
  {
    id: "motivation-strategy",
    title: "动机元素与战略元素",
    summary: "Requirement、Principle、Goal、Capability、Resource、Value Stream 等治理和战略表达元素。",
    image: `${ARCHIMATE_POSTER_ASSET_BASE}/archimate-poster-region-motivation-strategy.jpg`,
    width: 1030,
    height: 1439,
    hotspot: { left: 82.7, top: 5.8, width: 13.7, height: 39.3 },
  },
  {
    id: "risk-implementation",
    title: "实施迁移、风险与安全叠加",
    summary: "Implementation & Migration、Risk and Security Overlay、派生关系和传递关系等扩展参考。",
    image: `${ARCHIMATE_POSTER_ASSET_BASE}/archimate-poster-region-risk-implementation.jpg`,
    width: 539,
    height: 1700,
    hotspot: { left: 82.7, top: 45.9, width: 13.7, height: 42.1 },
  },
  {
    id: "relationships-views",
    title: "关系、视图与元模型结构",
    summary: "ArchiMate 层、关系线、角色职责、替代表达法、视点和视图示例。",
    image: `${ARCHIMATE_POSTER_ASSET_BASE}/archimate-poster-region-relationships-views.jpg`,
    width: 2200,
    height: 1359,
    hotspot: { left: 37.7, top: 32.8, width: 44.7, height: 55.2 },
  },
];
const DRAWIO_LEGEND_DEFAULT_SIZE = [150, 75];
const DRAWIO_LEGEND_SECURITY_SIZE = [150, 82.94701986754967];
const DRAWIO_ACTOR_SIZE = [26.5, 50];
const ARCHIMATE_ICON_LABEL_RULE = {
  chineseFontSize: 15,
  chineseLineHeight: 16.5,
  chineseWeight: 820,
  englishFontSize: 8.8,
  englishLineHeight: 9.8,
  englishWeight: 680,
  titleGap: 5,
  shapeTextPaddingX: 42,
  actorTextMaxWidth: 86,
};
const ARCHIMATE_NOTATION_REGISTRY = window.sapdArchimateNotationRegistry || {};
const MODELING_LEGEND_SECTIONS = [
  {
    id: "information",
    title: "信息化基础元素图例",
    columns: 4,
    items: [
      { name: "人员", base: "actor 图标", definition: "参与业务活动、承担角色的主动参与者。", fill: "#ffff99", iconType: "actor", drawioSize: DRAWIO_ACTOR_SIZE },
      { name: "系统软件", base: "System Software", definition: "运行在硬件上，支撑上层应用的基础软件环境，如操作系统。", fill: "#AFFFAF", iconType: "system-software", drawioSize: DRAWIO_LEGEND_DEFAULT_SIZE },
      { name: "设备", base: "Device", definition: "物理硬件实体，如物理主机、工控设备。", fill: "#AFFFAF", iconType: "device", drawioSize: DRAWIO_LEGEND_DEFAULT_SIZE },
      { name: "节点", base: "Node", definition: "逻辑的计算或通信资源，如主机、终端、网络边界等。", fill: "#AFFFAF", iconType: "node", drawioSize: DRAWIO_LEGEND_DEFAULT_SIZE },
      { name: "网络", base: "Communication Network", definition: "连接各个节点，实现数据传输的通信基础设施。", fill: "#AFFFAF", iconType: "network", drawioSize: DRAWIO_LEGEND_DEFAULT_SIZE },
      { name: "设施", base: "Facility", definition: "一个具体的物理环境，如数据中心。", fill: "#AFFFAF", iconType: "facility", drawioSize: DRAWIO_LEGEND_DEFAULT_SIZE },
      { name: "地点", base: "Location", definition: "一个物理或地理上的空间位置，如园区、分支机构、数据中心机房等。", fill: "#efd1e4", iconType: "location", drawioSize: DRAWIO_LEGEND_DEFAULT_SIZE },
      { name: "分组", base: "Grouping", definition: "具有共同特征的一组架构元素。", fill: "transparent", stroke: "#7d8997", dashed: true, iconType: "grouping", drawioSize: DRAWIO_LEGEND_DEFAULT_SIZE },
      { name: "应用组件", base: "Application Component", definition: "应用系统、平台、模块。", fill: "#99ffff", iconType: "component", drawioSize: DRAWIO_LEGEND_DEFAULT_SIZE },
      { name: "应用功能", base: "Application Function", definition: "用来执行特定任务的具体应用功能或操作。", fill: "#99ffff", rounded: true, iconType: "function", drawioSize: DRAWIO_LEGEND_DEFAULT_SIZE },
      { name: "应用服务", base: "Application Service", definition: "通常由一个或多个应用功能实现，并向其他应用组件或应用提供服务。", fill: "#99ffff", rounded: true, iconType: "service", drawioSize: DRAWIO_LEGEND_DEFAULT_SIZE },
      { name: "数据对象", base: "Data Object", definition: "应用中处理、传输或存储的数据实体。", fill: "#99ffff", iconType: "data", drawioSize: DRAWIO_LEGEND_DEFAULT_SIZE },
    ],
  },
  {
    id: "security",
    title: "SAPD 安全元素图例",
    columns: 4,
    items: [
      { name: "安全人员", base: "Actor", definition: "参与安全工作、承担角色的主动参与者。", fill: "#ffff99", iconType: "actor", drawioSize: DRAWIO_ACTOR_SIZE },
      { name: "安全技术服务", base: "Technology Service", definition: "作用于信息化对象或过程场景、满足特定安全需求的公开技术行为，支撑安全能力实现。", fill: "#f8cecc", stroke: "#b85450", rounded: true, iconType: "service", drawioSize: DRAWIO_LEGEND_SECURITY_SIZE },
      { name: "安全技术模块", base: "Function", definition: "实现一个或多个安全技术服务的安全技术逻辑实体，可以独立部署运行，通常代表一类安全产品。", fill: "#f8cecc", stroke: "#b85450", rounded: true, iconType: "function", drawioSize: DRAWIO_LEGEND_SECURITY_SIZE },
      { name: "安全系统", base: "Node", definition: "为解决某一场景或领域的安全问题，由多个安全模块组成、协同运行的系统。", fill: "#f8cecc", stroke: "#b85450", iconType: "node", drawioSize: DRAWIO_LEGEND_SECURITY_SIZE },
      { name: "安全技术工件", base: "Artifact", definition: "实现安全技术模块的源文件、可执行文件、脚本、数据库表等。", fill: "#f8cecc", stroke: "#b85450", iconType: "artifact", drawioSize: DRAWIO_LEGEND_SECURITY_SIZE },
      { name: "安全系统软件", base: "System Software", definition: "为存储、执行和使用其中部署的安全软件或数据提供环境的软件。", fill: "#f8cecc", stroke: "#b85450", iconType: "system-software", drawioSize: DRAWIO_LEGEND_SECURITY_SIZE },
      { name: "安全设备", base: "Device", definition: "具有安全处理能力的物理 IT 资源。", fill: "#f8cecc", stroke: "#b85450", iconType: "device", drawioSize: DRAWIO_LEGEND_SECURITY_SIZE },
      { name: "安全威胁", base: "Technology Event", definition: "可能危害到信息化对象或过程的机密性、完整性和可用性的行为。", fill: "#f8cecc", stroke: "#b85450", rounded: true, iconType: "event", drawioSize: DRAWIO_LEGEND_SECURITY_SIZE },
      { name: "安全应用 / 安全应用组件", base: "Application Component", definition: "为实现安全目标和策略、管理安全风险、保护敏感信息和数据而设计开发的应用程序、子系统或模块。", fill: "#99ffff", iconType: "component", drawioSize: DRAWIO_LEGEND_SECURITY_SIZE },
      { name: "安全应用功能", base: "Application Function", definition: "用来执行特定的安全任务的具体安全功能或操作。", fill: "#99ffff", rounded: true, iconType: "function", drawioSize: DRAWIO_LEGEND_SECURITY_SIZE },
      { name: "安全应用服务", base: "Application Service", definition: "用于满足特定安全需求，通常由一个或多个安全应用功能实现，并向其他应用组件或安全应用提供服务。", fill: "#99ffff", rounded: true, iconType: "service", drawioSize: DRAWIO_LEGEND_SECURITY_SIZE },
      { name: "安全数据", base: "Data Object", definition: "安全应用中处理、传输或存储的数据实体。", fill: "#99ffff", iconType: "data", drawioSize: DRAWIO_LEGEND_SECURITY_SIZE },
    ],
  },
  {
    id: "management",
    title: "安全管理元素图例",
    columns: 4,
    items: [
      { name: "安全组织单元", base: "Business Actor", definition: "安全人员所属组织。", fill: "#ffff99", iconType: "business-actor", drawioSize: DRAWIO_LEGEND_DEFAULT_SIZE },
      { name: "安全工作岗位", base: "Business Actor", definition: "安全人员所担任的岗位；岗位：职能 = 1:N。", fill: "#ffff99", iconType: "business-actor", drawioSize: DRAWIO_LEGEND_DEFAULT_SIZE },
      { name: "安全工作职能 / 角色", base: "Business Role", definition: "岗位承担的职责身份 / 责任集合；当前版本不再拆分“职能”和“角色”两套概念。", fill: "#ffff99", iconType: "role", drawioSize: DRAWIO_LEGEND_DEFAULT_SIZE },
      { name: "安全流程", base: "Business Process", definition: "参考 PCF 流程分类框架，分为 L1-L5：L1 安全流程类别；L2 安全职能流程组；L3 安全职能流程；L4 流程活动；L5 活动任务。", fill: "#ffff99", rounded: true, iconType: "process", drawioSize: DRAWIO_LEGEND_DEFAULT_SIZE },
    ],
  },
];
const MODELING_RELATION_LEGENDS = [
  { name: "服务关系", base: "Serving", definition: "应用之间的业务服务关系，表示某个元素将功能提供给另一个元素，例如某个应用组件提供认证服务给业务应用。", lineType: "serving" },
  { name: "数据流 / 控制流", base: "Flow", definition: "表示从一个元素转到另一个元素，通常用来表示信息流的传递。", lineType: "flow" },
  { name: "访问关系", base: "Access", definition: "三条线都是访问关系，表示行为和主动结构元素观察或处理被动结构元素的能力，典型示例如应用组件访问数据库。", lineType: "access", lineVariants: ["access-none", "access-both", "access-end"] },
  { name: "连接关系", base: "Association", definition: "表示两个架构元素之间存在一般连接或关联，用于表达不适合归入服务、流转或访问语义的弱关系。", lineType: "association", lineVariants: ["association-none", "association-end"] },
];
const escapeHtml = (value) =>
  text(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const annotationValueAttrsForHtml = (value) => {
  const raw = text(value).trim();
  if (!raw || raw === "/" || raw === "暂无" || raw === "待补充") return "";
  return ` data-annotation-value="true" data-copy-text="${escapeHtml(raw)}" data-annotation-tooltip="${escapeHtml(raw)}"`;
};

window.sapdDisplay = window.sapdDisplay || {};
window.sapdDisplay.annotationTargetAttrs = annotationTargetAttrsForHtml;

const titleOf = (value, fallback = "未命名") => {
  if (!value) return fallback;
  if (typeof value === "object") return text(value.title || value.name || value.code || value.id || fallback);
  return text(value);
};

const codeTitle = (value, fallback = "未命名") => [value?.code, titleOf(value, fallback)].filter(Boolean).join(" ");
const matchesSearch = (...values) => values.map(text).join(" ").toLowerCase().includes(state.search.toLowerCase());
const matchesTextQuery = (query, ...values) => {
  const normalized = text(query).trim().toLowerCase();
  if (!normalized) return true;
  const variants = [normalized, ...searchQueryAliasesForText(query).map((value) => value.toLowerCase())].filter(Boolean);
  const haystack = values.map(text).join(" ").toLowerCase();
  return variants.some((variant) => haystack.includes(variant));
};

function readWorkspaceState() {
  try {
    return JSON.parse(window.localStorage?.getItem(WORKSPACE_STATE_STORAGE_KEY) || "null");
  } catch {
    return null;
  }
}

function persistWorkspaceState() {
  try {
    window.localStorage?.setItem(
      WORKSPACE_STATE_STORAGE_KEY,
      JSON.stringify({
        activeRoute: state.activeRoute,
        activeView: state.activeView,
        selectedCapabilityId: state.selectedCapabilityId,
        activeCapabilityRelationTab: state.activeCapabilityRelationTab,
        expandedCapabilityIds: [...state.expandedCapabilityIds],
        capabilityCatalogCollapsed: state.capabilityCatalogCollapsed,
        capabilityCatalogWidth: state.capabilityCatalogWidth,
        selectedEnvironmentId: state.selectedEnvironmentId,
        selectedEnvironmentSegmentId: state.selectedEnvironmentSegmentId,
        selectedEnvironmentObjectId: state.selectedEnvironmentObjectId,
        selectedEnvironmentRowId: state.selectedEnvironmentRowId,
        expandedEnvironmentIds: [...state.expandedEnvironmentIds],
        activeEnvironmentTab: state.activeEnvironmentTab,
        environmentCatalogCollapsed: state.environmentCatalogCollapsed,
        selectedDevProcessId: state.selectedDevProcessId,
        devLifecycleStageSearch: state.devLifecycleStageSearch,
        selectedDataProcessId: state.selectedDataProcessId,
        dataLifecycleStageSearch: state.dataLifecycleStageSearch,
        devLifecycleCatalogCollapsed: state.devLifecycleCatalogCollapsed,
        activeMaintenancePage: state.activeMaintenancePage,
        activeReferenceTab: state.activeReferenceTab,
        activeStandardFramework: state.activeStandardFramework,
        activeStandardTableId: state.activeStandardTableId,
        selectedMaintenanceId: state.selectedMaintenanceId,
        activeContentPage: state.activeContentPage,
        selectedContentId: state.selectedContentId,
        selectedContentSlideIndex: state.selectedContentSlideIndex,
        activeModelingLanguageTab: state.activeModelingLanguageTab,
        globalSearch: state.globalSearch,
        globalSearchPageFilter: state.globalSearchPageFilter,
        globalSearchPageIndex: state.globalSearchPageIndex,
        globalSearchPageScrollPositions: state.globalSearchPageScrollPositions,
        savedAt: new Date().toISOString(),
      }),
    );
  } catch {
    // Ignore localStorage failures in file/private browsing contexts.
  }
}

function scheduleWorkspaceStatePersist() {
  if (workspaceStatePersistTimer) window.clearTimeout(workspaceStatePersistTimer);
  workspaceStatePersistTimer = window.setTimeout(() => {
    workspaceStatePersistTimer = 0;
    persistWorkspaceState();
  }, WORKSPACE_STATE_PERSIST_DELAY_MS);
}

function flushWorkspaceStatePersist() {
  if (workspaceStatePersistTimer) {
    window.clearTimeout(workspaceStatePersistTimer);
    workspaceStatePersistTimer = 0;
  }
  persistWorkspaceState();
}

function applyWorkspaceState(snapshot) {
  if (!snapshot || typeof snapshot !== "object") return;
  state.selectedCapabilityId = snapshot.selectedCapabilityId || state.selectedCapabilityId;
  state.activeCapabilityRelationTab = snapshot.activeCapabilityRelationTab || state.activeCapabilityRelationTab;
  if (snapshot.selectedCapabilityId && snapshot.activeCapabilityRelationTab) {
    state.lastCapabilityRelationSelectionId = snapshot.selectedCapabilityId;
  }
  state.expandedCapabilityIds = new Set(list(snapshot.expandedCapabilityIds));
  state.capabilityCatalogCollapsed = Boolean(snapshot.capabilityCatalogCollapsed);
  state.capabilityCatalogWidth = clampCapabilityCatalogWidth(snapshot.capabilityCatalogWidth);
  state.selectedEnvironmentId = snapshot.selectedEnvironmentId || state.selectedEnvironmentId;
  state.selectedEnvironmentSegmentId = snapshot.selectedEnvironmentSegmentId || state.selectedEnvironmentSegmentId;
  state.selectedEnvironmentObjectId = snapshot.selectedEnvironmentObjectId || state.selectedEnvironmentObjectId;
  state.selectedEnvironmentRowId = snapshot.selectedEnvironmentRowId || state.selectedEnvironmentRowId;
  state.expandedEnvironmentIds = new Set(list(snapshot.expandedEnvironmentIds));
  state.activeEnvironmentTab = snapshot.activeEnvironmentTab === "mapping" ? "mapping" : "topology";
  state.environmentCatalogCollapsed = Boolean(snapshot.environmentCatalogCollapsed);
  state.selectedDevProcessId = snapshot.selectedDevProcessId || state.selectedDevProcessId;
  state.devLifecycleStageSearch = snapshot.devLifecycleStageSearch || state.devLifecycleStageSearch;
  state.selectedDataProcessId = snapshot.selectedDataProcessId || state.selectedDataProcessId;
  state.dataLifecycleStageSearch = snapshot.dataLifecycleStageSearch || state.dataLifecycleStageSearch;
  state.devLifecycleCatalogCollapsed = Boolean(snapshot.devLifecycleCatalogCollapsed);
  state.activeMaintenancePage = snapshot.activeMaintenancePage || state.activeMaintenancePage;
  state.activeReferenceTab = snapshot.activeReferenceTab || state.activeReferenceTab;
  state.activeStandardFramework = snapshot.activeStandardFramework || state.activeStandardFramework;
  state.activeStandardTableId = snapshot.activeStandardTableId || state.activeStandardTableId;
  state.selectedMaintenanceId = snapshot.selectedMaintenanceId || state.selectedMaintenanceId;
  state.activeContentPage = snapshot.activeContentPage || state.activeContentPage;
  state.selectedContentId = snapshot.selectedContentId || state.selectedContentId;
  state.selectedContentSlideIndex = Number.isFinite(Number(snapshot.selectedContentSlideIndex)) ? Number(snapshot.selectedContentSlideIndex) : state.selectedContentSlideIndex;
  state.activeModelingLanguageTab = snapshot.activeModelingLanguageTab || state.activeModelingLanguageTab;
  const canRestoreSearchPageState = state.activeRoute !== "/search" || !snapshot.globalSearch || snapshot.globalSearch === state.globalSearch;
  if (canRestoreSearchPageState) {
    state.globalSearch = snapshot.globalSearch || state.globalSearch;
    state.globalSearchPageFilter = snapshot.globalSearchPageFilter || state.globalSearchPageFilter;
    state.globalSearchPageIndex = Number.isFinite(Number(snapshot.globalSearchPageIndex)) ? Math.max(1, Number(snapshot.globalSearchPageIndex)) : state.globalSearchPageIndex;
    state.globalSearchPageScrollPositions = snapshot.globalSearchPageScrollPositions && typeof snapshot.globalSearchPageScrollPositions === "object" ? snapshot.globalSearchPageScrollPositions : state.globalSearchPageScrollPositions;
  }
}

const PACKAGE_GETTERS = {
  capability: "getCapabilityTree",
  capabilityWorkbench: "getCapabilityWorkbench",
  capabilityInitial: "getCapabilityWorkspaceInitial",
  capabilityProjection: "getCapabilityWorkspaceProjection",
  environmentDictionary: "getEnvironmentDictionary",
  environmentWorkbench: "getEnvironmentWorkbench",
  lifecycleWorkbench: "getLifecycleWorkbench",
  analyticsSummary: "getAnalyticsSummary",
  dashboardKnowledgeSummary: "getDashboardKnowledgeSummary",
  maintenanceIndex: "getMaintenanceIndex",
  maintenanceKnowledge: "getMaintenanceKnowledge",
  sharedLookups: "getSharedLookups",
  content: "getContentViews",
  securityArchitectureDesignGuide: "getSecurityArchitectureDesignGuide",
  dataSecurityDesignGuide: "getDataSecurityDesignGuide",
  lightPlanningGuide: "getLightPlanningGuide",
  standards: "getStandardFrameworks",
  lifecycle: "getLifecycleKnowledge",
};

const GUIDE_ROUTE_PACKAGES = {
  "/guides/security-architecture-design": "securityArchitectureDesignGuide",
  "/guides/data-security-design": "dataSecurityDesignGuide",
  "/guides/light-planning": "lightPlanningGuide",
};

function assignPackageData(name, data) {
  if (name === "capability") state.capability = data;
  if (name === "capabilityInitial") {
    state.capabilityInitial = data;
    state.capabilityWorkbench = data;
    if (!state.loadedPackages.has("capability")) state.capability = capabilityTreeFromWorkbench(data);
    state.capabilityProjection = data;
    const explicitSelected = data?.selected;
    if (!state.selectedCapabilityId && explicitSelected?.id && explicitSelected?.type) state.selectedCapabilityId = explicitSelected.id;
  }
  if (name === "capabilityWorkbench") {
    state.capabilityWorkbench = data;
    if (!state.loadedPackages.has("capability")) state.capability = capabilityTreeFromWorkbench(data);
  }
  if (name === "capabilityProjection") state.capabilityProjection = data;
  if (name === "sharedLookups") state.sharedLookups = data;
  if (name === "environmentDictionary") state.environmentDictionary = data;
  if (name === "environmentWorkbench") state.environmentWorkbench = data;
  if (name === "lifecycleWorkbench") state.lifecycleWorkbench = data;
  if (name === "analyticsSummary") state.analyticsSummary = data;
  if (name === "dashboardKnowledgeSummary") state.dashboardKnowledgeSummary = data;
  if (name === "maintenanceIndex") state.maintenanceIndex = data;
  if (name === "maintenanceKnowledge") state.maintenanceKnowledge = data;
  if (name === "content") state.content = data;
  if (name === "securityArchitectureDesignGuide") state.guidePackages = { ...state.guidePackages, "security-architecture-design": data };
  if (name === "dataSecurityDesignGuide") state.guidePackages = { ...state.guidePackages, "data-security-design": data };
  if (name === "lightPlanningGuide") state.guidePackages = { ...state.guidePackages, "light-planning": data };
  if (name === "standards") state.standards = data;
  if (name === "lifecycle") state.lifecycle = data;
}

function loadDataPackage(name) {
  if (state.loadedPackages.has(name)) return Promise.resolve();
  if (state.packageLoads.has(name)) return state.packageLoads.get(name);
  const dataClient = window.sapdDataClient;
  const getterName = PACKAGE_GETTERS[name];
  const getter = getterName ? dataClient?.[getterName] : null;
  if (!getter) return Promise.resolve();
  state.packageLoadErrors.delete(name);
  const load = getter
    .call(dataClient)
    .then((envelope) => {
      assignPackageData(name, envelope?.data ?? null);
      state.loadedPackages.add(name);
      state.packageLoadErrors.delete(name);
    })
    .catch((error) => {
      console.warn(`数据包加载失败：${name}`, error);
      state.packageLoadErrors.set(name, error?.message || "数据请求失败");
    })
    .finally(() => {
      state.packageLoads.delete(name);
      scheduleCapabilityRenderAfterPackageLoad(name);
    });
  state.packageLoads.set(name, load);
  return load;
}

const RUNTIME_CONTEXT_KEYS = [
  "selectedCapabilityId",
  "selectedEnvironmentId",
  "selectedEnvironmentSegmentId",
  "selectedEnvironmentObjectId",
  "selectedEnvironmentRowId",
  "selectedDevProcessId",
  "selectedDataProcessId",
  "selectedMaintenanceId",
  "selectedContentId",
];

function captureRuntimeContext() {
  return {
    activeRoute: state.activeRoute,
    values: Object.fromEntries(RUNTIME_CONTEXT_KEYS.map((key) => [key, state[key]])),
  };
}

function restoreRuntimeContext(snapshot) {
  if (!snapshot || state.activeRoute !== snapshot.activeRoute) return false;
  const selectionWasSuperseded = RUNTIME_CONTEXT_KEYS.some((key) => state[key] !== snapshot.values[key]);
  if (selectionWasSuperseded) return false;
  RUNTIME_CONTEXT_KEYS.forEach((key) => {
    state[key] = snapshot.values[key];
  });
  return true;
}

function retryDataPackage(name) {
  if (!PACKAGE_GETTERS[name]) return Promise.resolve(false);
  const snapshot = captureRuntimeContext();
  state.loadedPackages.delete(name);
  state.packageLoadErrors.delete(name);
  window.sapdDataClient?.invalidatePackage?.(name);
  renderActiveView();
  return loadDataPackage(name).finally(() => {
    if (state.activeRoute !== snapshot.activeRoute) return;
    restoreRuntimeContext(snapshot);
    renderActiveView();
  });
}

function retryStandardLoad(loadKey) {
  const key = text(loadKey).trim();
  if (!key) return false;
  clearStandardFrameworkLoadError(key);
  if (state.activeView === "maintenance" && state.activeMaintenancePage === "standards") renderMaintenance();
  return true;
}

function scheduleCapabilityRenderAfterPackageLoad(name) {
  if (state.activeView !== "capabilities") return;
  const capabilityPackageNames = new Set([
    "capability",
    "capabilityInitial",
    "capabilityWorkbench",
    "capabilityProjection",
    "maintenanceIndex",
    "maintenanceKnowledge",
    "sharedLookups",
    "standards",
  ]);
  if (!capabilityPackageNames.has(name) && !String(name || "").startsWith("capability")) return;
  const schedule = window.requestAnimationFrame || ((callback) => window.setTimeout(callback, 0));
  schedule(() => {
    if (state.activeView === "capabilities") renderCapabilities();
  });
}

function routePackagesForCurrentState() {
  if (state.activeView === "placeholder" || state.activeView === "catalogue") return [];
  if (state.activeView === "workbench") return [];
  if (state.activeView === "search") return [];
  if (state.activeView === "settings") return [];
  if (state.activeView === "overview") return ["analyticsSummary", "maintenanceIndex", "dashboardKnowledgeSummary"];
  if (state.activeView === "capabilities") return ["capabilityInitial", "maintenanceIndex"];
  if (state.activeView === "environment") {
    return ["environmentWorkbench"];
  }
  if (state.activeView === "dev-lifecycle") return ["lifecycleWorkbench", "lifecycle"];
  if (state.activeView === "data-lifecycle") return ["lifecycleWorkbench", "lifecycle"];
  if (state.activeView === "content") {
    if (state.activeRoute === MATURITY_MODEL_GUIDE_ROUTE) return [];
    const guidePackage = GUIDE_ROUTE_PACKAGES[state.activeRoute];
    return guidePackage ? ["content", guidePackage] : ["content"];
  }
  if (state.activeView === "maintenance") {
    if (state.activeMaintenancePage === "standards") return ["standards"];
    const contract = maintenanceLoadContractForPage(state.activeMaintenancePage);
    return uniqueBy(["maintenanceIndex", ...list(contract.requiredPackages)], (name) => name);
  }
  return ["content", "standards"];
}

function mergeCapabilityProjection(projection) {
  if (!projection) return;
  const previous = state.capabilityProjection || {};
  const previousMaps = previous.localRelationMapsByFocusId || previous.local_relation_maps_by_focus_id || {};
  const nextMaps = projection.localRelationMapsByFocusId || projection.local_relation_maps_by_focus_id || {};
  const mergedMaps = { ...previousMaps, ...nextMaps };
  const mergeRows = (left, right) => {
    const rows = new Map();
    list(left).forEach((row) => rows.set(row.id || row.focus?.id || JSON.stringify(row), row));
    list(right).forEach((row) => rows.set(row.id || row.focus?.id || JSON.stringify(row), row));
    return [...rows.values()];
  };
  state.capabilityProjection = {
    ...previous,
    ...projection,
    technicalMappingRows: mergeRows(previous.technicalMappingRows || previous.technical_mapping_rows, projection.technicalMappingRows || projection.technical_mapping_rows),
    managementMappingRows: mergeRows(previous.managementMappingRows || previous.management_mapping_rows, projection.managementMappingRows || projection.management_mapping_rows),
    localRelationMapsByFocusId: mergedMaps,
    localRelationMaps: Object.values(mergedMaps),
    localRelationMap: projection.localRelationMap || previous.localRelationMap || null,
  };
}

function capabilityItemTypeById(id) {
  return capabilityItemById(id)?.type || "";
}

function capabilityItemById(id) {
  if (!id) return "";
  const stack = [...list(state.capability?.categories)];
  while (stack.length) {
    const item = stack.shift();
    if (item?.id === id) return item;
    stack.push(...list(item?.domains), ...list(item?.capabilities), ...list(item?.focuses));
  }
  return null;
}

function announceCapabilitySelection(id) {
  const item = capabilityItemById(id);
  const label = [item?.code, item?.title || item?.name].map(text).filter(Boolean).join(" ");
  if (label) announceAppStatus(`已选择 ${label}`);
}

function capabilityProjectionHasFocus(focusId) {
  if (!focusId) return false;
  return capabilityObjectViewHasFocus(state.capabilityProjection, focusId) || capabilityObjectViewHasFocus(state.capabilityWorkspaceView, focusId);
}

function capabilityObjectViewHasFocus(projection, focusId) {
  if (!projection || !focusId) return false;
  const maps = projection.localRelationMapsByFocusId || projection.local_relation_maps_by_focus_id || {};
  if (maps[focusId]) return true;
  const item = capabilityItemById(focusId);
  if (!item || item.type !== "capability_focus") return false;
  const localMap = projection.localRelationMap || projection.local_relation_map || null;
  return capabilityProjectionMatchesSelection(projection, item) && Boolean(localMap || projection.graph);
}

function capabilityWorkbenchHasFullRelations() {
  const workbench = state.capabilityWorkbench;
  if (!workbench || typeof workbench !== "object") return false;
  const objects = workbench.objects && typeof workbench.objects === "object" ? workbench.objects : {};
  return Boolean(list(workbench.relationshipGroups).length || list(workbench.relations).length || Object.keys(objects).length);
}

function capabilityProjectionLoadKey(focusId) {
  const item = capabilityItemById(focusId);
  return capabilityProjectionLoadKeyForItem(item || { id: focusId, type: "capability_focus" });
}

function capabilityProjectionLoadKeyForItem(item) {
  return `capabilityProjection:${item?.type || "unknown"}:${item?.id || ""}`;
}

function capabilityWorkspaceViewLoadKeyForItem(item) {
  return `capabilityWorkspaceView:${item?.type || "unknown"}:${item?.id || ""}`;
}

function capabilityLoadFailureMessage(error) {
  return error?.message || String(error || "请求结束但没有返回可用的能力对象投影。");
}

function capabilityLoadFailure(loadKey) {
  const result = state.capabilityProjectionLoadResults.get(loadKey);
  if (!result || result.status === "ready") return null;
  return result;
}

function markCapabilityLoadResult(loadKey, result = null) {
  if (!loadKey) return;
  if (!result || result.status === "ready") {
    state.capabilityProjectionLoadResults.delete(loadKey);
    return;
  }
  state.capabilityProjectionLoadResults.set(loadKey, {
    ...result,
    at: Date.now(),
  });
}

function capabilityProjectionObjectMatches(actual, expected) {
  if (actual?.id && expected?.id) return text(actual.id) === text(expected.id);
  const actualKeys = [actual?.id, actual?.code].map(text).filter(Boolean);
  const expectedKeys = [expected?.id, expected?.code].map(text).filter(Boolean);
  return actualKeys.some((key) => expectedKeys.includes(key));
}

function capabilityProjectionMatchesSelection(projection, expectedItem) {
  if (!projection || !expectedItem) return false;
  const dataState = text(projection.dataState || projection.data_state).trim();
  if (dataState && dataState !== "ready" && dataState !== "empty") return false;
  const selected = projection.selected || null;
  const center = projection.graph?.center || null;
  if (!selected || !center) return false;
  if (text(selected.type) !== text(expectedItem.type)) return false;
  if (text(center.type) !== text(selected.type)) return false;
  return capabilityProjectionObjectMatches(selected, expectedItem) && capabilityProjectionObjectMatches(center, selected);
}

function currentCapabilityObjectView() {
  const item = capabilityItemById(state.selectedCapabilityId);
  if (capabilityProjectionMatchesSelection(state.capabilityWorkspaceView, item)) return state.capabilityWorkspaceView;
  if (capabilityProjectionMatchesSelection(state.capabilityProjection, item)) return state.capabilityProjection;
  return null;
}

function isActiveCapabilityProjectionRequest(request) {
  return (
    request &&
    state.activeCapabilityProjectionRequest?.seq === request.seq &&
    state.activeCapabilityProjectionRequest?.objectId === request.objectId &&
    state.activeCapabilityProjectionRequest?.objectType === request.objectType &&
    state.activeView === "capabilities" &&
    state.selectedCapabilityId === request.objectId
  );
}

function ensureCapabilityProjectionForFocus(focusId) {
  if (!focusId || capabilityProjectionHasFocus(focusId)) return Promise.resolve();
  const item = capabilityItemById(focusId);
  if (!item || item.type !== "capability_focus") return Promise.resolve();
  const loadKey = capabilityProjectionLoadKeyForItem(item);
  if (state.packageLoads.has(loadKey)) {
    const pendingRequest = state.capabilityProjectionRequests.get(loadKey);
    if (pendingRequest) state.activeCapabilityProjectionRequest = pendingRequest;
    return state.packageLoads.get(loadKey);
  }
  const request = {
    seq: ++state.capabilityProjectionRequestSeq,
    objectId: item.id,
    objectType: item.type,
    objectCode: item.code || "",
  };
  state.activeCapabilityProjectionRequest = request;
  state.capabilityProjectionRequests.set(loadKey, request);
  const dataClient = window.sapdDataClient;
  const load = dataClient
    ?.getCapabilityWorkspaceProjection?.({ objectType: item.type, objectId: item.id })
    .then(async (envelope) => {
      if (!isActiveCapabilityProjectionRequest(request)) return;
      const projection = envelope?.data;
      if (!capabilityProjectionMatchesSelection(projection, item)) {
        console.warn("关注点关系投影与当前选择不一致，已丢弃", { requested: request, selected: projection?.selected, center: projection?.graph?.center });
        markCapabilityLoadResult(loadKey, {
          status: "mismatch",
          title: "加载失败：当前关注点关系数据",
          message: "返回的关系投影与当前选择不一致，已停止加载态。已回退到已有视图数据，可重试加载当前关注点。",
        });
      } else {
        mergeCapabilityProjection(projection);
        markCapabilityLoadResult(loadKey, { status: "ready" });
      }
      if (state.activeView === "capabilities" && state.selectedCapabilityId === focusId) renderCapabilities();
    })
    .catch((error) => {
      console.warn("关注点关系投影加载失败", error);
      markCapabilityLoadResult(loadKey, {
        status: "error",
        title: "加载失败：当前关注点关系数据",
        message: `${capabilityLoadFailureMessage(error)} 已停止加载态。已回退到已有视图数据，可重试加载当前关注点。`,
      });
    })
    .finally(() => {
      state.packageLoads.delete(loadKey);
      state.capabilityProjectionRequests.delete(loadKey);
      scheduleCapabilityRenderAfterPackageLoad(loadKey);
    });
  if (load) state.packageLoads.set(loadKey, load);
  return load || Promise.resolve();
}

function ensureCapabilityWorkspaceViewForSelection(selectedId) {
  const item = capabilityItemById(selectedId);
  if (!item?.id || !item.type) return Promise.resolve();
  if (capabilityProjectionMatchesSelection(state.capabilityWorkspaceView, item)) return Promise.resolve();
  const loadKey = capabilityWorkspaceViewLoadKeyForItem(item);
  if (state.packageLoads.has(loadKey)) {
    const pendingRequest = state.capabilityProjectionRequests.get(loadKey);
    if (pendingRequest) state.activeCapabilityProjectionRequest = pendingRequest;
    return state.packageLoads.get(loadKey);
  }
  const request = {
    seq: ++state.capabilityProjectionRequestSeq,
    objectId: item.id,
    objectType: item.type,
    objectCode: item.code || "",
  };
  state.activeCapabilityProjectionRequest = request;
  state.capabilityProjectionRequests.set(loadKey, request);
  const dataClient = window.sapdDataClient;
  const load = dataClient
    ?.getCapabilityWorkspaceView?.({ objectType: item.type, objectId: item.id })
    .then((envelope) => {
      if (!isActiveCapabilityProjectionRequest(request)) return;
      const view = envelope?.data;
      if (!capabilityProjectionMatchesSelection(view, item)) {
        console.warn("能力对象工作区视图与当前选择不一致，已丢弃", { requested: request, selected: view?.selected, center: view?.graph?.center });
        markCapabilityLoadResult(loadKey, {
          status: "mismatch",
          title: "加载失败：当前能力对象关系数据",
          message: "返回的能力对象视图与当前选择不一致，已停止加载态。已回退到已有视图数据，可重试加载当前对象。",
        });
      } else {
        state.capabilityWorkspaceView = view;
        markCapabilityLoadResult(loadKey, { status: "ready" });
      }
      if (state.activeView === "capabilities" && state.selectedCapabilityId === item.id) renderCapabilities();
    })
    .catch((error) => {
      console.warn("能力对象工作区视图加载失败", error);
      markCapabilityLoadResult(loadKey, {
        status: "error",
        title: "加载失败：当前能力对象关系数据",
        message: `${capabilityLoadFailureMessage(error)} 已停止加载态。已回退到已有视图数据，可重试加载当前对象。`,
      });
    })
    .finally(() => {
      state.packageLoads.delete(loadKey);
      state.capabilityProjectionRequests.delete(loadKey);
      scheduleCapabilityRenderAfterPackageLoad(loadKey);
    });
  if (load) state.packageLoads.set(loadKey, load);
  return load || Promise.resolve();
}

function capabilityNodeFromWorkbench(node) {
  const base = {
    id: node?.id || "",
    type: node?.type || "",
    code: node?.code || "",
    title: titleOf(node, ""),
    name: node?.name || "",
    description: node?.description || "",
  };
  const children = list(node?.children);
  if (base.type === "capability_category") {
    return { ...base, domains: children.map(capabilityNodeFromWorkbench) };
  }
  if (base.type === "capability_domain") {
    return { ...base, capabilities: children.map(capabilityNodeFromWorkbench) };
  }
  if (base.type === "capability") {
    return { ...base, focuses: children.map(capabilityNodeFromWorkbench) };
  }
  return base;
}

function capabilityTreeFromWorkbench(workbench) {
  const tree = list(workbench?.navigator?.tree);
  return {
    generated_at: workbench?.meta?.generated_at || null,
    data_state: workbench?.__data_state === "missing_file" ? "missing_file" : "ready",
    stats: workbench?.meta?.stats || {},
    categories: tree.map(capabilityNodeFromWorkbench),
    unlinked_focuses: [],
  };
}

function capabilityUserObjectLabel(type) {
  const labels = {
    capability_category: "能力分类",
    capability_domain: "能力域",
    capability: "能力",
    capability_focus: "关注点",
  };
  return labels[type] || "能力对象";
}

function hashText(value) {
  let hash = 5381;
  for (const char of text(value)) hash = ((hash << 5) + hash) ^ char.charCodeAt(0);
  return Math.abs(hash >>> 0).toString(36);
}

function encodeAnchorPart(value) {
  return encodeURIComponent(text(value).trim() || "_");
}

const ANNOTATION_VALUE_SELECTOR = [
  '[data-annotation-value="true"]',
  "[data-copy-text]",
  ".relation-chip",
  ".standard-tooltip-chip",
  ".standard-framework-name",
  ".management-chip",
  ".taxonomy-chip",
].join(", ");

const ANNOTATION_CELL_VALUE_SELECTOR = "td";
const ANNOTATION_TARGET_REF_SELECTOR = "[data-annotation-target-ref]";
const ANNOTATION_JUMP_MAX_ATTEMPTS = 12;
const ANNOTATION_JUMP_RETRY_DELAY_MS = 120;
const ANNOTATION_JUMP_TIMEOUT_MS = 1800;
const ANNOTATION_JUMP_MARKER_REFRESH_LIMIT = 1;
const ANNOTATION_MARKER_TEXT_FALLBACK_TIMEOUT_MS = 120;
const ANNOTATION_MARKER_MAX_TEXT_FALLBACKS = 40;

const ANNOTATION_CONTEXT_SELECTOR = [
  ANNOTATION_VALUE_SELECTOR,
  ANNOTATION_TARGET_REF_SELECTOR,
  ANNOTATION_CELL_VALUE_SELECTOR,
  "tr",
  "[data-capability-id]",
  "[data-maintenance-id]",
].join(", ");

function annotationPerfNow() {
  return Number(globalThis.performance?.now?.()) || Date.now();
}

function annotationValueText(node) {
  return text(node?.dataset?.copyText || node?.dataset?.annotationValueText || node?.textContent).trim();
}

function annotationTargetAttrsForHtml(target, { title = "" } = {}) {
  if (!target?.targetRef) return "";
  const targetTitle = text(title || target.title || target.code || target.id || target.targetRef).trim();
  return [
    `data-annotation-target-ref="${escapeHtml(target.targetRef)}"`,
    `data-annotation-anchor-type="${escapeHtml(target.anchorType || "object")}"`,
    `data-annotation-object-type="${escapeHtml(target.objectType || "knowledge_object")}"`,
    `data-annotation-object-label="${escapeHtml(target.objectLabel || "业务对象")}"`,
    `data-annotation-object-id="${escapeHtml(target.id || "")}"`,
    `data-annotation-object-code="${escapeHtml(target.code || "")}"`,
    `data-annotation-title="${escapeHtml(targetTitle)}"`,
    `data-annotation-tooltip="${escapeHtml(targetTitle)}"`,
  ].join(" ");
}

function annotationCellValueText(node) {
  const value = text(node?.dataset?.copyText || node?.textContent)
    .replace(/\s+/g, " ")
    .trim();
  if (!value || value === "/" || value === "暂无" || value === "待补充") return "";
  return value;
}

function annotationCellValueNode(element) {
  const cell = element?.closest?.(ANNOTATION_CELL_VALUE_SELECTOR);
  if (!cell || cell.closest?.("[data-annotation-drawer], [data-annotation-context-menu]")) return null;
  if (!cell.closest?.("table")) return null;
  if (element.closest?.(ANNOTATION_VALUE_SELECTOR)) return null;
  if (cell.querySelector?.(ANNOTATION_VALUE_SELECTOR)) return null;
  return annotationCellValueText(cell) ? cell : null;
}

function normalizeAnnotationLookupText(value) {
  return text(value)
    .replace(/\u00a0/g, " ")
    .replace(/[｜|]/g, " ")
    .replace(/[：:]/g, " ")
    .replace(/[，,。；;、]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function compactAnnotationLookupText(value) {
  return normalizeAnnotationLookupText(value).replace(/\s+/g, "");
}

function uniqueAnnotationTextVariants(values) {
  const seen = new Set();
  const variants = [];
  for (const value of values.flatMap((item) => (Array.isArray(item) ? item : [item]))) {
    const normalized = normalizeAnnotationLookupText(value);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    variants.push(normalized);
  }
  return variants;
}

function annotationLeadingCodeVariant(value = "") {
  const raw = text(value).trim();
  const match = raw.match(/^([A-Za-z0-9][A-Za-z0-9&._:-]*[.-][A-Za-z0-9&._:-]+)(?:\s+|$)/);
  return match?.[1] || "";
}

function annotationTextCoreVariants(value = "") {
  const raw = text(value).trim();
  if (!raw) return [];
  return [
    raw,
    raw.replace(/^[\s\-*•·]+/u, "").trim(),
    raw.replace(/^\(?[A-Za-z]\)?[).）、]\s*/u, "").trim(),
    raw.replace(/^\d+(?:\.\d+)*['’′]?[).）、]\s*/u, "").trim(),
  ].filter(Boolean);
}

function annotationBusinessTextVariants(value = "") {
  const raw = text(value).trim();
  if (!raw) return [];
  const values = [raw];
  raw
    .split(/[｜|]/)
    .map((item) => item.trim())
    .filter(Boolean)
    .forEach((item) => values.push(item));
  const prefixes = ["选中值", "表格行", "标准控制项", "安全技术服务", "安全技术模块", "安全技术措施", "能力", "关注点", "页面"];
  const suffixes = ["持续管理流程组", "持续管理流程", "管理流程组", "流程组", "流程"];
  for (const item of [...values]) {
    prefixes.forEach((prefix) => {
      if (item.startsWith(prefix)) values.push(item.slice(prefix.length).trim());
    });
    suffixes.forEach((suffix) => {
      if (item.endsWith(suffix)) values.push(item.slice(0, -suffix.length).trim());
    });
  }
  return uniqueAnnotationTextVariants(values.flatMap((item) => annotationTextCoreVariants(item)));
}

function noteLookupTextVariants(note = {}) {
  const objectTitle = text(note.object_title).trim();
  const body = text(note.body).trim();
  const values = annotationBusinessTextVariants(objectTitle);
  values.push(
    objectTitle
      .replace(/^(选中值|表格行|标准控制项|安全技术服务|安全技术模块|安全技术措施|能力|关注点|页面)\s*/u, "")
      .trim(),
  );
  if (body && body.length <= 80) values.push(body);
  if (body && body.length <= 80) annotationTextCoreVariants(body).forEach((item) => values.push(item));
  return uniqueAnnotationTextVariants(values);
}

function annotationElementLookupTexts(node) {
  if (!node) return [];
  return uniqueAnnotationTextVariants([
    node.dataset?.annotationTitle,
    node.dataset?.annotationTooltip,
    node.dataset?.copyText,
    node.dataset?.annotationValueText,
    node.getAttribute?.("title"),
    node.getAttribute?.("aria-label"),
    annotationValueText(node),
    annotationCellValueText(node),
    node.querySelector?.("strong")?.textContent,
    node.textContent,
  ]);
}

function annotationTextMatchScore(node, note) {
  const targetRef = text(note?.target_ref).trim();
  let score = node.dataset?.annotationTargetRef && text(node.dataset.annotationTargetRef).trim() === targetRef ? 220 : 0;
  const anchorType = normalizedAnnotationAnchorType(note.anchor_type || annotationAnchorTypeFromTargetRef(note.target_ref));
  if (anchorType === "field" && node.matches?.("tr, .standard-group-row")) return 0;
  const noteTexts = noteLookupTextVariants(note);
  const nodeTexts = annotationElementLookupTexts(node);
  if (noteTexts.length && nodeTexts.length) {
    for (const noteText of noteTexts) {
      const compactNote = compactAnnotationLookupText(noteText);
      if (!compactNote) continue;
      for (const nodeText of nodeTexts) {
        const compactNode = compactAnnotationLookupText(nodeText);
        if (!compactNode) continue;
        if (compactNode === compactNote) score = Math.max(score, 130);
        else if (compactNode.includes(compactNote)) score = Math.max(score, compactNote.length >= 3 ? 92 : 54);
        else if (compactNote.includes(compactNode) && compactNode.length >= 3) score = Math.max(score, 76);
      }
    }
  }
  if (!score) return 0;
  if (score && anchorType === "field" && node.matches?.(ANNOTATION_VALUE_SELECTOR)) score += 12;
  if (score && anchorType === "row" && node.matches?.("tr, [data-maintenance-id], [data-capability-id]")) score += 12;
  return score;
}

function visibleAnnotationCandidates(selector, includeHidden = false) {
  return Array.from(document.querySelectorAll(selector)).filter((node) => {
    if (node.closest?.("[data-annotation-drawer], [data-annotation-context-menu]")) return false;
    return includeHidden || isAnnotationAnchorVisible(node);
  });
}

function bestAnnotationCandidate(candidates, note, minimumScore = 58) {
  let best = null;
  let bestScore = 0;
  for (const candidate of candidates) {
    const score = annotationTextMatchScore(candidate, note);
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return bestScore >= minimumScore ? best : null;
}

function pushAnnotationIndexEntry(bucket, key, entry) {
  const normalizedKey = text(key).trim();
  if (!normalizedKey || !entry?.node) return;
  const rows = bucket.get(normalizedKey) || [];
  rows.push(entry);
  bucket.set(normalizedKey, rows);
}

function pushAnnotationTextIndexEntry(bucket, node) {
  if (!node) return;
  for (const value of annotationElementLookupTexts(node)) {
    const compact = compactAnnotationLookupText(value);
    if (!compact) continue;
    pushAnnotationIndexEntry(bucket, compact, { node });
  }
}

function annotationTargetRefAliasesForNode(node) {
  const dataset = node?.dataset || {};
  const objectType = text(dataset.annotationObjectType).trim();
  const baseValues = [
    dataset.annotationTargetRef,
    dataset.annotationObjectId,
    dataset.annotationObjectCode,
    dataset.annotationTitle,
    dataset.annotationTooltip,
    node?.getAttribute?.("title"),
  ]
    .map((value) => text(value).trim())
    .filter(Boolean);
  const valueSeen = new Set();
  const values = [...baseValues, ...baseValues.map(annotationLeadingCodeVariant)]
    .map((value) => text(value).trim())
    .filter((value) => value && !valueSeen.has(value) && valueSeen.add(value));
  const aliases = new Set();
  text(dataset.annotationTargetRef).trim() && aliases.add(text(dataset.annotationTargetRef).trim());
  if (objectType) {
    values.forEach((value) => {
      aliases.add(`base:${objectType}:${value}`);
    });
  }
  values.forEach((value) => {
    aliases.add(`base:field_value:${fieldAnnotationId(value, node)}`);
  });
  return [...aliases].filter(Boolean);
}

function createAnnotationAnchorIndex({ includeHidden = false } = {}) {
  const index = {
    refs: new Map(),
    texts: new Map(),
    candidatesByKind: {
      target: [],
      value: [],
      cell: [],
      capability: [],
      maintenance: [],
      row: [],
    },
  };
  const usable = (node) => {
    if (!node || node.closest?.("[data-annotation-drawer], [data-annotation-context-menu], tr.r4-table-group, [data-directory-unresolved]")) return false;
    return includeHidden || isAnnotationAnchorVisible(node);
  };
  const addRef = (targetRef, node, anchorType = "") => {
    if (!usable(node)) return;
    pushAnnotationIndexEntry(index.refs, targetRef, { node, anchorType });
    pushAnnotationTextIndexEntry(index.texts, node);
  };
  document.querySelectorAll(ANNOTATION_TARGET_REF_SELECTOR).forEach((node) => {
    if (!usable(node)) return;
    annotationTargetRefAliasesForNode(node).forEach((targetRef) => {
      addRef(targetRef, node, node.dataset.annotationAnchorType || "object");
    });
    index.candidatesByKind.target.push(node);
  });
  document.querySelectorAll(ANNOTATION_VALUE_SELECTOR).forEach((node) => {
    if (!usable(node)) return;
    const value = annotationValueText(node);
    if (!value) return;
    if (!node.getAttribute("title")) node.setAttribute("title", value);
    if (!node.dataset.annotationTooltip) node.dataset.annotationTooltip = value;
    addRef(`base:field_value:${fieldAnnotationId(value, node)}`, node, "field");
    index.candidatesByKind.value.push(node);
  });
  document.querySelectorAll(ANNOTATION_CELL_VALUE_SELECTOR).forEach((node) => {
    if (node.querySelector(ANNOTATION_VALUE_SELECTOR)) return;
    if (!usable(node)) return;
    const value = annotationCellValueText(node);
    if (!value) return;
    if (!node.getAttribute("title")) node.setAttribute("title", value);
    if (!node.dataset.annotationTooltip) node.dataset.annotationTooltip = value;
    addRef(`base:field_value:${fieldAnnotationId(value, node)}`, node, "field");
    index.candidatesByKind.cell.push(node);
  });
  document.querySelectorAll("[data-capability-id]").forEach((node) => {
    if (!usable(node)) return;
    const id = node.dataset.capabilityId;
    const item = capabilityItemById(id);
    const objectType = item?.type || capabilityItemTypeById(id) || "capability_object";
    const targetRef = targetRefForAnnotationTarget(
      buildBaseUserTarget({
        objectType,
        objectLabel: capabilityUserObjectLabel(objectType),
        id,
        code: item?.code || id,
        title: codeTitle(item || { id, code: id }, id),
        anchorType: "row",
      }),
    );
    addRef(targetRef, node, "row");
    index.candidatesByKind.capability.push(node);
  });
  document.querySelectorAll("[data-maintenance-id]").forEach((node) => {
    if (!usable(node)) return;
    const id = node.dataset.maintenanceId;
    addRef(`base:table_row:${rowAnnotationId(node, id)}`, node, "row");
    index.candidatesByKind.maintenance.push(node);
  });
  document.querySelectorAll("tr").forEach((node) => {
    if (!usable(node)) return;
    const title = text(node.querySelector("strong")?.textContent || node.cells?.[1]?.textContent || node.textContent).trim();
    if (!title) return;
    addRef(`base:table_row:${rowAnnotationId(node, title)}`, node, "row");
    index.candidatesByKind.row.push(node);
  });
  return index;
}

function annotationAnchorIndex({ includeHidden = false, refresh = false } = {}) {
  const key = includeHidden ? "annotationHiddenAnchorIndex" : "annotationAnchorIndex";
  if (refresh || !state[key]) state[key] = createAnnotationAnchorIndex({ includeHidden });
  return state[key];
}

function invalidateAnnotationAnchorIndex() {
  state.annotationAnchorIndex = null;
  state.annotationHiddenAnchorIndex = null;
}

function annotationIndexEntriesForTargetRef(targetRef, { includeHidden = false } = {}) {
  return annotationAnchorIndex({ includeHidden }).refs.get(text(targetRef).trim()) || [];
}

function annotationCandidatesFromIndex(note, { includeHidden = false } = {}) {
  const targetRef = text(note?.target_ref).trim();
  const anchorType = normalizedAnnotationAnchorType(note?.anchor_type || annotationAnchorTypeFromTargetRef(targetRef));
  const index = annotationAnchorIndex({ includeHidden });
  const exact = index.refs.get(targetRef) || [];
  if (exact.length) return exact.map((entry) => entry.node);
  if (targetRef.startsWith("base:capability:")) {
    return [...index.candidatesByKind.capability, document.querySelector("#capabilityFocusHeader"), document.querySelector("#tree")].filter(Boolean);
  }
  if (anchorType === "row") {
    return [...index.candidatesByKind.target, ...index.candidatesByKind.maintenance, ...index.candidatesByKind.capability, ...index.candidatesByKind.row];
  }
  const textCandidates = [];
  for (const noteText of noteLookupTextVariants(note)) {
    const compact = compactAnnotationLookupText(noteText);
    if (!compact) continue;
    textCandidates.push(...(index.texts.get(compact) || []).map((entry) => entry.node));
  }
  return [...new Set([...textCandidates, ...index.candidatesByKind.value, ...index.candidatesByKind.cell, ...index.candidatesByKind.target])];
}

function addUserNoteIndexEntry(map, key, note) {
  const normalized = text(key).trim();
  if (!normalized) return;
  if (!map.has(normalized)) map.set(normalized, []);
  map.get(normalized).push(note);
}

function routeTargetNoteIndexKey(route = "", targetRef = "") {
  return `${canonicalAnnotationRoute(route || "/")}::${text(targetRef).trim()}`;
}

function createUserNoteRuntimeIndex(notes = []) {
  const index = {
    notes: list(notes),
    byId: new Map(),
    byPageRoute: new Map(),
    byTargetRef: new Map(),
    byRouteTargetRef: new Map(),
    byAnchorType: new Map(),
    byObjectType: new Map(),
    invalid: [],
  };
  for (const note of index.notes) {
    const id = text(note?.id).trim();
    const pageRoute = canonicalAnnotationRoute(note?.page_route || "/");
    const targetRef = text(note?.target_ref).trim();
    const anchorType = normalizedAnnotationAnchorType(note?.anchor_type || annotationAnchorTypeFromTargetRef(targetRef)) || "object";
    const objectType = text(note?.object_type).trim() || annotationTargetRefObjectType(targetRef) || "unknown";
    if (!id || !pageRoute || !targetRef) {
      index.invalid.push({
        id: id || "(missing-id)",
        pageRoute,
        targetRef,
        reason: !id ? "missing_id" : !pageRoute ? "missing_page_route" : "missing_target_ref",
      });
      continue;
    }
    index.byId.set(id, note);
    addUserNoteIndexEntry(index.byPageRoute, pageRoute, note);
    addUserNoteIndexEntry(index.byTargetRef, targetRef, note);
    addUserNoteIndexEntry(index.byRouteTargetRef, routeTargetNoteIndexKey(pageRoute, targetRef), note);
    addUserNoteIndexEntry(index.byAnchorType, anchorType, note);
    addUserNoteIndexEntry(index.byObjectType, objectType, note);
  }
  return index;
}

function refreshUserNoteRuntimeIndex() {
  state.userNoteIndex = createUserNoteRuntimeIndex(state.userNotes);
  return state.userNoteIndex;
}

function userNoteRuntimeIndex() {
  return state.userNoteIndex || refreshUserNoteRuntimeIndex();
}

function userNoteById(noteId = "") {
  return userNoteRuntimeIndex().byId.get(text(noteId).trim()) || null;
}

function userNotesForPageRoute(pageRoute = "") {
  return userNoteRuntimeIndex().byPageRoute.get(canonicalAnnotationRoute(pageRoute || state.activeRoute || "/")) || [];
}

function buildAnnotationNoteIndex(pageRoute = "") {
  const notes = userNotesForPageRoute(pageRoute).filter((note) => annotationNoteMatchesCurrentPage(note, pageRoute));
  const counts = new Map();
  const anchorTypes = new Map();
  for (const note of notes) {
    const targetRef = text(note.target_ref).trim();
    if (!targetRef || targetRef.startsWith("page:")) continue;
    counts.set(targetRef, (counts.get(targetRef) || 0) + 1);
    if (!anchorTypes.has(targetRef)) {
      anchorTypes.set(targetRef, note.anchor_type || annotationAnchorTypeFromTargetRef(targetRef));
    }
  }
  state.annotationNoteIndex = { pageRoute, notes, counts, anchorTypes };
  return state.annotationNoteIndex;
}

function decodeLegacyAnchorPart(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function legacyAnnotationTargetMeta(targetRef = "") {
  const parts = text(targetRef).trim().split(":");
  if (parts[0] !== "base" || parts[2] !== "v2") return null;
  const decoded = parts.slice(3).map(decodeLegacyAnchorPart);
  const view = decoded[1] || "";
  const contextEndByView = {
    capabilities: 4,
    maintenance: 6,
    content: 5,
    "dev-lifecycle": 3,
    "data-lifecycle": 3,
  };
  const contextEnd = contextEndByView[view] || 2;
  return {
    objectType: parts[1] || "",
    route: decoded[0] || "",
    view,
    context: decoded.slice(0, contextEnd),
    rowHash: decoded[contextEnd] || "",
    coordinate: decoded[contextEnd + 1] || "",
    valueHash: decoded[contextEnd + 2] || "",
  };
}

function annotationTargetContextMatchesCurrent(note = {}) {
  const meta = legacyAnnotationTargetMeta(note.target_ref);
  if (!meta) return true;
  const currentRoute = canonicalAnnotationRoute(state.activeRoute || "/");
  const noteRoute = canonicalAnnotationRoute(note?.page_route || meta.route || "");
  const metaRoute = canonicalAnnotationRoute(meta.route || "");
  if (meta.view === "dev-lifecycle" || meta.view === "data-lifecycle") {
    const preferredProcessId = decodeLegacyAnchorPart(meta.context?.[2] || "");
    const resolvedProcessId = lifecycleAnnotationProcessIdForNote(note, meta.view, preferredProcessId);
    const currentProcessId = meta.view === "dev-lifecycle" ? state.selectedDevProcessId : state.selectedDataProcessId;
    if (resolvedProcessId) return !currentProcessId || resolvedProcessId === currentProcessId;
  }
  if (
    (meta.view !== state.activeView || !meta.context.length) &&
    noteRoute &&
    noteRoute === currentRoute &&
    (!metaRoute || metaRoute === currentRoute)
  ) {
    return true;
  }
  if (
    meta.view === "capabilities" &&
    ["field_value", "table_row"].includes(meta.objectType) &&
    noteRoute &&
    noteRoute === currentRoute &&
    (!metaRoute || metaRoute === currentRoute)
  ) {
    const legacyTab = decodeLegacyAnchorPart(meta.context?.[3] || "");
    return !legacyTab || legacyTab === "_" || legacyTab === state.activeCapabilityRelationTab;
  }
  if (meta.view === "maintenance" && noteRoute && noteRoute === currentRoute && (!metaRoute || metaRoute === currentRoute)) {
    return true;
  }
  const current = annotationContextId().split(":").map(decodeLegacyAnchorPart);
  return meta.context.every((part, index) => !part || part === "_" || current[index] === part);
}

function guideSlideTargetMetaFromNote(note = {}) {
  const targetRef = text(note?.target_ref).trim();
  if (!targetRef.startsWith("base:security_guide_slide:")) return null;
  const stableKey = targetRef.replace(/^base:security_guide_slide:/, "");
  const hashIndex = stableKey.lastIndexOf("#");
  const contentId = hashIndex >= 0 ? stableKey.slice(0, hashIndex) : stableKey;
  const rawPage = hashIndex < 0 ? "" : stableKey.slice(hashIndex + 1);
  const pageNumber = Number(rawPage);
  if (!contentId || !/^[1-9]\d*$/.test(rawPage) || !Number.isSafeInteger(pageNumber) || pageNumber > 1000000) return null;
  const context = note.context_json || {};
  if ((context.document_id && context.document_id !== contentId) || (context.page_number && context.page_number !== pageNumber)) return null;
  return { contentId, pageNumber };
}

function guideSlideLocation(note) {
  const target = guideSlideTargetMetaFromNote(note);
  if (!target) return null;
  const rows = contentRows().filter((row) => [row.id, row.route, row.guide_id, row.code].includes(target.contentId));
  if (rows.length !== 1) return null;
  const slides = contentSlides(rows[0]);
  const matches = slides.filter((slide) => slide.pageNumber === target.pageNumber);
  if (matches.length !== 1) return null;
  return { id: rows[0].id, index: slides.indexOf(matches[0]) };
}

function restoreGuideSlideContextFromNote(note = {}) {
  const location = guideSlideLocation(note);
  if (!location) return false;
  state.activeContentPage = "html";
  state.selectedContentId = location.id;
  state.selectedContentSlideIndex = location.index;
  state.contentSlideScrollMode = "active";
  return true;
}

function candidateFromLegacyCoordinate(note, { includeHidden = false } = {}) {
  const meta = legacyAnnotationTargetMeta(note?.target_ref);
  if (meta && !annotationTargetContextMatchesCurrent(note)) return null;
  const match = text(meta?.coordinate).match(/^t(\d+)r(\d+)c(\d+)v(.+)$/);
  if (!match) return null;
  const anchorType = normalizedAnnotationAnchorType(note?.anchor_type || annotationAnchorTypeFromTargetRef(note?.target_ref));
  const [, tableIndexText, rowIndexText, cellIndexText, valueIndexText] = match;
  const tableIndex = Number(tableIndexText);
  const rowIndex = Number(rowIndexText);
  const cellIndex = Number(cellIndexText);
  const visibleTables = visibleAnnotationCandidates("table", includeHidden);
  const allTables = Array.from(document.querySelectorAll("table")).filter((node) => !node.closest?.("[data-annotation-drawer], [data-annotation-context-menu]"));
  const tables = [...new Set([visibleTables[tableIndex], allTables[tableIndex], ...visibleTables].filter(Boolean))];
  const candidates = [];
  for (const table of tables) {
    if (!includeHidden && !isAnnotationAnchorVisible(table)) continue;
    const row = annotationTableRows(table)[rowIndex];
    if (!row || (!includeHidden && !isAnnotationAnchorVisible(row))) continue;
    const cell = Array.from(row.children).find((candidate) => Number(annotationColumnId(candidate)) === cellIndex);
    const valueNodes = cell ? Array.from(cell.querySelectorAll(ANNOTATION_VALUE_SELECTOR)) : [];
    if (anchorType === "field") {
      if (valueIndexText === "cell" && cell) candidates.push(cell);
      else {
        const valueIndex = Number(valueIndexText);
        if (Number.isFinite(valueIndex) && valueNodes[valueIndex]) candidates.push(valueNodes[valueIndex]);
        candidates.push(...valueNodes);
        if (cell && !valueNodes.length) candidates.push(cell);
      }
      continue;
    }
    if (valueIndexText === "cell" && cell) candidates.push(cell);
    else {
      const valueIndex = Number(valueIndexText);
      if (Number.isFinite(valueIndex) && valueNodes[valueIndex]) candidates.push(valueNodes[valueIndex]);
      if (cell) candidates.push(...valueNodes, cell);
    }
    candidates.push(row);
  }
  return bestAnnotationCandidate(candidates, note, 42);
}

function findAnnotationAnchorElementByNoteText(note, { includeHidden = false } = {}) {
  const candidates = annotationCandidatesFromIndex(note, { includeHidden });
  return bestAnnotationCandidate(candidates, note);
}

function capabilityItemByCodeOrTitle(value) {
  const target = compactAnnotationLookupText(value);
  if (!target) return null;
  let fuzzy = null;
  const stack = [...list(state.capability?.categories)];
  while (stack.length) {
    const item = stack.shift();
    const values = [item?.id, item?.code, item?.title, codeTitle(item || {})].map(compactAnnotationLookupText);
    if (values.some((candidate) => candidate && candidate === target)) return item;
    if (!fuzzy && values.some((candidate) => candidate && candidate.length >= target.length && candidate.includes(target))) fuzzy = item;
    stack.push(...list(item?.domains), ...list(item?.capabilities), ...list(item?.focuses));
  }
  return fuzzy;
}

function annotationTargetRefObjectType(targetRef = "") {
  const parts = text(targetRef).trim().split(":");
  return parts[0] === "base" ? parts[1] || "" : "";
}

function annotationTargetRefStableKey(targetRef = "") {
  const parts = text(targetRef).trim().split(":");
  if (parts[0] !== "base") return "";
  if (parts[2] === "v2") return "";
  return parts.slice(2).join(":");
}

function environmentSelectionForObjectId(objectId = "", environmentId = "", segmentId = "") {
  const selection = window.sapdViewModels?.resolveEnvironmentSelection?.({
    environmentWorkbench: state.environmentWorkbench,
    environmentWorkbenchViewModel: state.environmentWorkbenchViewModel,
    selectedEnvironmentId: environmentId, selectedSegmentId: segmentId, selectedObjectId: objectId,
  });
  return selection?.status === "selected" ? selection : null;
}

function annotationNoteMatchesEnvironmentSearch(note = {}) {
  const query = text(state.search).trim();
  if (!query) return true;
  const target = environmentAnnotationSelectionForNote(note);
  if (!target) return false;
  const view = window.sapdViewModels?.buildEnvironmentWorkspaceViewModel?.({
    environmentWorkbench: state.environmentWorkbench, environmentWorkbenchViewModel: state.environmentWorkbenchViewModel,
    selectedEnvironmentId: target.environmentId, selectedSegmentId: target.segmentId,
    selectedObjectId: target.objectId, search: query,
  });
  return view?.selectionSource === "explicit";
}

function environmentAnnotationSelectionForNote(note = {}) {
  const route = canonicalAnnotationRoute(note.page_route || "");
  if (route && route !== "/environment-mapping") return null;
  const ctx = note.context_json || {};
  if (ctx.object_id || ctx.segment_id || ctx.environment_id) {
    return environmentSelectionForObjectId(ctx.object_id, ctx.environment_id, ctx.segment_id);
  }
  const key = annotationTargetRefStableKey(note.target_ref);
  const type = annotationTargetRefObjectType(note.target_ref);
  if (!key) return null;
  if (type === "information_environment") return environmentSelectionForObjectId("", key);
  if (type === "environment_segment") return environmentSelectionForObjectId("", "", key);
  return type === "information_object" ? environmentSelectionForObjectId(key) : null;
}

function restoreEnvironmentContextFromNote(note = {}) {
  if (canonicalAnnotationRoute(note.page_route || state.activeRoute || "") !== "/environment-mapping") return false;
  const selection = environmentAnnotationSelectionForNote(note);
  let changed = false;
  if (state.activeEnvironmentTab !== "mapping") {
    state.activeEnvironmentTab = "mapping";
    changed = true;
  }
  if (!selection) return changed;
  if (state.search && !annotationNoteMatchesEnvironmentSearch(note)) {
    state.search = "";
    changed = true;
  }
  const before = [state.selectedEnvironmentId, state.selectedEnvironmentSegmentId, state.selectedEnvironmentObjectId];
  state.selectedEnvironmentId = selection.environmentId || null;
  state.selectedEnvironmentSegmentId = selection.segmentId || null;
  state.selectedEnvironmentObjectId = selection.objectId || null;
  if (state.environmentCatalogCollapsed) {
    state.environmentCatalogCollapsed = false;
    changed = true;
  }
  for (const id of [selection.environmentId, selection.segmentId]) {
    if (!id || state.expandedEnvironmentIds.has(id)) continue;
    state.expandedEnvironmentIds.add(id);
    changed = true;
  }
  changed ||= before[0] !== state.selectedEnvironmentId || before[1] !== state.selectedEnvironmentSegmentId
    || before[2] !== state.selectedEnvironmentObjectId;
  return changed;
}

function annotationContextId() {
  const parts = [state.activeRoute || "/", state.activeView || ""];
  if (state.activeView === "capabilities") {
    parts.push(state.selectedCapabilityId || "", state.activeCapabilityRelationTab || "");
  } else if (state.activeView === "maintenance") {
    parts.push(state.activeMaintenancePage || "", state.activeReferenceTab || "", state.activeStandardFramework || "", state.activeStandardTableId || "");
  } else if (state.activeView === "content") {
    parts.push(state.activeContentPage || "", state.selectedContentId || "", String(state.selectedContentSlideIndex || 0));
  } else if (state.activeView === "dev-lifecycle") {
    parts.push(state.selectedDevProcessId || "");
  } else if (state.activeView === "data-lifecycle") {
    parts.push(state.selectedDataProcessId || "");
  }
  return parts.map(encodeAnchorPart).join(":");
}

function annotationRowLabelFromElement(element) {
  const row = element?.closest?.("tr, [data-capability-id], [data-maintenance-id]");
  if (!row) return "";
  return text(row.dataset?.annotationRowLabel || row.querySelector?.("strong")?.textContent || row.cells?.[1]?.textContent || row.textContent).trim();
}

function isAnnotationAnchorVisible(element) {
  if (!element || !element.isConnected) return false;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  const style = window.getComputedStyle(element);
  return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity || 1) !== 0;
}

function annotationColumnId(cell) {
  return cell?.dataset?.annotationColumn ?? cell?.cellIndex;
}

function annotationTableRows(table) {
  const rows = Array.from(table.querySelectorAll("tbody tr, thead tr, tfoot tr, tr")).filter(row => !row.matches?.("tr.r4-table-group"));
  return table.matches?.(".r4-ledger") ? window.sapdComponents.CapabilityDirectoryMaintenanceTable.annotationRows(rows) : rows;
}

function annotationElementCoordinate(element) {
  const node = element?.closest?.(ANNOTATION_CONTEXT_SELECTOR);
  if (!node) return "n0";
  const table = node.closest?.("table");
  if (table) {
    const nodeIsCell = node.matches?.(ANNOTATION_CELL_VALUE_SELECTOR);
    const row = node.closest("tr");
    const cell = nodeIsCell ? node : node.closest("td, th");
    const tableIndex = row?.dataset?.directoryOrdinal ? 0 : Array.from(document.querySelectorAll("table")).indexOf(table);
    const rowIndex = row ? annotationTableRows(table).indexOf(row) : -1;
    if (row && rowIndex < 0) return "";
    const cellIndex = cell && row ? annotationColumnId(cell) ?? Array.from(row.children).indexOf(cell) : -1;
    const valueIndex =
      cell && node !== row
        ? nodeIsCell
          ? "cell"
          : Math.max(0, Array.from(cell.querySelectorAll(ANNOTATION_VALUE_SELECTOR)).indexOf(node))
        : -1;
    return `t${Math.max(0, tableIndex)}r${Math.max(0, rowIndex)}c${Math.max(0, cellIndex)}v${valueIndex === -1 ? 0 : valueIndex}`;
  }
  if (node.dataset?.capabilityId) {
    return `cap${Math.max(0, Array.from(document.querySelectorAll("[data-capability-id]")).indexOf(node))}`;
  }
  if (node.dataset?.maintenanceId) {
    return `mnt${Math.max(0, Array.from(document.querySelectorAll("[data-maintenance-id]")).indexOf(node))}`;
  }
  return `n${Math.max(0, Array.from(document.querySelectorAll(ANNOTATION_VALUE_SELECTOR)).indexOf(node))}`;
}

function fieldAnnotationId(value, element) {
  return `v2:${annotationContextId()}:${hashText(annotationRowLabelFromElement(element))}:${annotationElementCoordinate(element)}:${hashText(value)}`;
}

function rowAnnotationId(element, fallback = "") {
  const rowLabel = annotationRowLabelFromElement(element) || fallback;
  return `v2:${annotationContextId()}:${hashText(rowLabel)}:${annotationElementCoordinate(element)}`;
}

function buildBaseUserTarget({ objectType, objectLabel, id, code, title, anchorType = "object" }) {
  const normalizedType = text(objectType || "object").trim();
  const stableKey =
    normalizedType === "field_value" || normalizedType === "table_row" ? text(id || code).trim() : text(code || id).trim();
  if (!normalizedType || !stableKey) return null;
  return {
    targetRef: `base:${normalizedType}:${stableKey}`,
    objectType: normalizedType,
    objectLabel: objectLabel || "业务对象",
    id: id || stableKey,
    code: text(code),
    title: text(title || code || id || stableKey),
    anchorType,
  };
}

function capabilityUserTarget(viewModel) {
  const selected = viewModel?.selectedCapability || capabilityItemById(state.selectedCapabilityId);
  if (!selected?.id) return null;
  const objectType = selected.type || capabilityItemTypeById(selected.id) || "capability_object";
  return buildBaseUserTarget({
    objectType,
    objectLabel: capabilityUserObjectLabel(objectType),
    id: selected.id,
    code: selected.code,
    title: codeTitle(selected, "未命名能力对象"),
  });
}

function maintenanceUserObjectLabel(section, row) {
  const labels = {
    scopes: "安全能力作用域",
    "environment-objects": "信息化对象",
    services: "安全技术服务",
    modules: "安全技术模块",
    measures: "安全技术措施",
    "security-works": "安全工作",
    processes: "安全流程",
    "work-functions": "安全职能",
    references: row?.referenceType || "岗位 / 职能参考",
    "application-systems": "应用系统",
    "lcap-references": "LC-AP 参考对象",
    standards: "标准控制项",
  };
  return labels[section] || "知识库对象";
}

function maintenanceUserObjectType(section, row) {
  const types = {
    scopes: "scope_type",
    "environment-objects": "information_object",
    services: "security_technical_service",
    modules: "security_technology_module",
    measures: "security_technical_measure",
    "security-works": "security_work",
    processes: "process_reference",
    "work-functions": "work_function",
    references: row?.referenceKind === "role" ? "work_role_reference" : "gbt_42446_task_reference",
    "application-systems": "application_system_type",
    "lcap-references": "lifecycle_reference",
    standards: "standard_control",
  };
  return types[section] || "knowledge_object";
}

function maintenanceRowCode(row = {}, section = "") {
  if (section === "standards") {
    const values = row.values || {};
    return values["Safeguard ID"] || values["SCF编号"] || values["控制项"] || values["控制编号"]
      || values["控制ID"] || values["控制项ID"] || values["保护措施编号"] || values["等保控制项"]
      || values["编号"] || values["ID"] || row.id;
  }
  return row.code || row.displayCode || row.serviceCode || row.id;
}

function maintenanceRowTitle(row = {}, section = "") {
  if (section === "standards") {
    const values = row.values || {};
    return values["名称"] || values["控制名称"] || values["等保三级控制要求"] || values["描述"] || maintenanceRowCode(row, section);
  }
  return row.serviceLabel || row.measureName || row.processReference || row.title || row.name || row.description || maintenanceRowCode(row, section);
}

function maintenanceUserTarget(viewModel) {
  if (!viewModel) return null;
  if (viewModel.section === "capability-directory") {
    const selectedCapability = capabilityItemById(viewModel.selectedId);
    return selectedCapability ? capabilityUserTarget({ selectedCapability }) : null;
  }
  if (viewModel.section === "standards") {
    const row = list(viewModel.rows).find((item) => item.id === viewModel.selectedId);
    if (row) return maintenanceRowTarget(viewModel.section, row);
    return buildBaseUserTarget({
      objectType: "standard_framework",
      objectLabel: "标准 / 框架",
      id: viewModel.activeFrameworkId,
      code: viewModel.activeFrameworkId,
      title: viewModel.activeFrameworkTitle || "标准 / 框架",
    });
  }
  const row = list(viewModel.rows).find((item) => item.id === viewModel.selectedId);
  return row ? maintenanceRowTarget(viewModel.section, row) : null;
}

function maintenanceRowTarget(section, row) {
  const target = buildBaseUserTarget({
    objectType: maintenanceUserObjectType(section, row),
    objectLabel: maintenanceUserObjectLabel(section, row),
    id: row.id,
    code: maintenanceRowCode(row, section),
    title: maintenanceRowTitle(row, section),
  });
  // In MLPS the displayed control code identifies a group of clauses.
  if (target && section === "standards" && row.frameworkId === "mlps-level-3" && row.id) {
    target.targetRef = `base:standard_control:${row.id}`;
  }
  return target;
}

function annotationTargetFromDataset(node) {
  const targetRef = text(node?.dataset?.annotationTargetRef).trim();
  if (!targetRef) return null;
  const title =
    text(node.dataset.annotationTitle || node.dataset.annotationTooltip || node.getAttribute("title")).trim() ||
    text(node.querySelector?.("strong")?.textContent || node.textContent).trim() ||
    targetRef;
  return {
    targetRef,
    objectType: text(node.dataset.annotationObjectType || "knowledge_object").trim(),
    objectLabel: text(node.dataset.annotationObjectLabel || "业务对象").trim(),
    id: text(node.dataset.annotationObjectId || targetRef).trim(),
    code: text(node.dataset.annotationObjectCode || "").trim(),
    title,
    anchorType: text(node.dataset.annotationAnchorType || "object").trim(),
  };
}

function applyAnnotationTargetDataset(node, target, { title = "" } = {}) {
  if (!node || !target?.targetRef) return;
  const targetTitle = text(title || target.title || target.code || target.id || target.targetRef).trim();
  node.dataset.annotationTargetRef = target.targetRef;
  node.dataset.annotationAnchorType = target.anchorType || "object";
  node.dataset.annotationObjectType = target.objectType || "knowledge_object";
  node.dataset.annotationObjectLabel = target.objectLabel || "业务对象";
  node.dataset.annotationObjectId = target.id || "";
  node.dataset.annotationObjectCode = target.code || "";
  node.dataset.annotationTitle = targetTitle;
  node.dataset.annotationTooltip = targetTitle;
  if (targetTitle && !node.getAttribute("title")) node.setAttribute("title", targetTitle);
}

function hydrateMaintenanceAnnotationTargets(viewModel) {
  const root = $("sourceList");
  if (!root || !viewModel?.section) return;
  const rows = list(viewModel.rows);
  if (!rows.length) return;
  const rowById = new Map(rows.map((row) => [text(row.id).trim(), row]).filter(([id]) => id));
  root.querySelectorAll("[data-maintenance-id]").forEach((node) => {
    const id = text(node.dataset.maintenanceId).trim();
    if (viewModel.section === "capability-directory") {
      return applyAnnotationTargetDataset(node, maintenanceUserTarget({ section: viewModel.section, selectedId: id }));
    }
    const row = rowById.get(id);
    if (!row) return;
    applyAnnotationTargetDataset(node, maintenanceRowTarget(viewModel.section, row));
    if (!node.querySelector("[data-maintenance-detail]") && !node.matches("button, a")) {
      const cell = node.querySelector("td:not([rowspan])") || node.querySelector("td");
      if (!cell) return;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "maintenance-count-bubble";
      button.dataset.maintenanceDetail = id;
      button.setAttribute("aria-label", maintenanceRowTitle(row, viewModel.section) + "的详情");
      button.textContent = "详情";
      cell.append(button);
    }
  });
}

function contentUserTarget(selected, routeInfo = {}) {
  if (selected) {
    return buildBaseUserTarget({
      objectType: "security_guide",
      objectLabel: "安全指南",
      id: selected.id,
      code: selected.route || selected.id,
      title: selected.title || selected.route || selected.id,
    });
  }
  if (state.activeRoute.startsWith("/guides/")) {
    const item = routeInfo.item || {};
    return buildBaseUserTarget({
      objectType: "security_guide",
      objectLabel: "安全指南",
      id: state.activeRoute,
      code: state.activeRoute,
      title: item.label || routeInfo.description || state.activeRoute,
    });
  }
  return null;
}

function contentSlideUserTarget(row, slide, slideIndex = 0) {
  if (!row || !slide) return null;
  const pageNumber = Number(slide.pageNumber || slide.slide_number || slideIndex + 1) || slideIndex + 1;
  const guideTitle = text(row.title || row.route || row.id || "安全指南").trim();
  return buildBaseUserTarget({
    objectType: "security_guide_slide",
    objectLabel: "幻灯片页",
    id: `${row.id || row.route || state.activeRoute}:slide:${pageNumber}`,
    code: `${row.id || row.route || state.activeRoute}#${pageNumber}`,
    title: `${guideTitle} 第 ${pageNumber} 页`,
    anchorType: "object",
  });
}

function environmentUserTarget(viewModel) {
  const selectedObject = viewModel?.selectedObject;
  if (selectedObject?.id) {
    return buildBaseUserTarget({
      objectType: "information_object",
      objectLabel: "信息化对象",
      id: selectedObject.id,
      code: selectedObject.code,
      title: codeTitle(selectedObject, "信息化对象"),
    });
  }
  const selectedSegment = viewModel?.selectedSegment;
  if (selectedSegment?.id) {
    return buildBaseUserTarget({
      objectType: "environment_segment",
      objectLabel: "环境子类",
      id: selectedSegment.id,
      code: selectedSegment.code,
      title: codeTitle(selectedSegment, "环境子类"),
    });
  }
  const selectedEnvironment = viewModel?.selectedEnvironment;
  if (selectedEnvironment?.id) {
    return buildBaseUserTarget({
      objectType: "information_environment",
      objectLabel: "信息化环境",
      id: selectedEnvironment.id,
      code: selectedEnvironment.code,
      title: codeTitle(selectedEnvironment, "信息化环境"),
    });
  }
  return null;
}

function lifecycleAnnotationKindFromView(view = "") {
  if (view === "dev-lifecycle") return "dev";
  if (view === "data-lifecycle") return "data";
  return "";
}

function lifecycleViewModelForAnnotation(kind = "", { selectedProcessId = null, search = "" } = {}) {
  const viewModels = window.sapdViewModels;
  if (!viewModels) return null;
  const lifecycleWorkbenchViewModel =
    viewModels.buildLifecycleWorkbenchViewModel?.({ workbench: state.lifecycleWorkbench }) || state.lifecycleWorkbenchViewModel;
  if (lifecycleWorkbenchViewModel) state.lifecycleWorkbenchViewModel = lifecycleWorkbenchViewModel;
  const args = {
    lifecycleWorkbench: state.lifecycleWorkbench,
    lifecycleWorkbenchViewModel,
    lifecycle: state.lifecycle,
    selectedProcessId,
    search,
  };
  if (kind === "dev") return viewModels.buildApplicationSecurityLifecycleViewModel?.(args) || null;
  if (kind === "data") return viewModels.buildDataSecurityLifecycleViewModel?.(args) || null;
  return null;
}

function lifecycleAnnotationProcessIdForNote(note = {}, view = "", preferredProcessId = "") {
  const kind = lifecycleAnnotationKindFromView(view);
  if (!kind) return "";
  const viewModel = lifecycleViewModelForAnnotation(kind, { selectedProcessId: null, search: "" });
  const rows = list(viewModel?.stageTree || viewModel?.navigationTree);
  const preferred = text(note.context_json?.process_id || preferredProcessId).trim();
  const objectType = annotationTargetRefObjectType(note.target_ref);
  if (["lifecycle_data_process", "lifecycle_application_stage"].includes(objectType)) {
    if ((kind === "data") !== (objectType === "lifecycle_data_process")) return "";
    const key = annotationTargetRefStableKey(note.target_ref);
    const matches = rows.filter((row) => [row.id, row.code || row.order].some((value) => key && text(value).trim() === key)
      && (!note.context_json?.process_id || row.id === preferred));
    return matches.length === 1 ? matches[0].id : "";
  }
  return preferred && preferred !== "_" && rows.filter((row) => text(row.id).trim() === preferred).length === 1 ? preferred : "";
}

function lifecycleSearchIncludesProcess(kind = "", processId = "", search = "") {
  const normalizedProcessId = text(processId).trim();
  if (!normalizedProcessId) return false;
  if (!text(search).trim()) return true;
  const viewModel = lifecycleViewModelForAnnotation(kind, { selectedProcessId: normalizedProcessId, search });
  return list(viewModel?.stageTree || viewModel?.navigationTree).some((row) => text(row.id).trim() === normalizedProcessId);
}

function restoreLifecycleStage(view, process) {
  const kind = lifecycleAnnotationKindFromView(view);
  const selected = kind === "dev" ? "selectedDevProcessId" : "selectedDataProcessId";
  const filter = kind === "dev" ? "devLifecycleStageSearch" : "dataLifecycleStageSearch";
  const clear = !lifecycleSearchIncludesProcess(kind, process, state[filter]);
  const changed = clear || state[selected] !== process;
  state[selected] = process;
  if (clear) state[filter] = "";
  return changed;
}

function lifecycleUserTarget(viewModel, kind = "dev") {
  const selected = viewModel?.selectedProcess || viewModel?.selectedStage;
  if (!selected?.id) return null;
  const isData = kind === "data";
  return buildBaseUserTarget({
    objectType: isData ? "lifecycle_data_process" : "lifecycle_application_stage",
    objectLabel: isData ? "LC-DT 数据过程" : "LC-AP 阶段",
    id: selected.id,
    code: selected.code || selected.id,
    title: codeTitle(selected, isData ? "LC-DT 数据过程" : "LC-AP 阶段"),
  });
}

function buildUserNoteContext(target, pageTarget, node = null) {
  if (!target || target.objectType === "page") return null;
  if (target.returnContext) return target.returnContext;
  const ctx = { v: 1 };
  const put = (key, value) => {
    const id = text(value).trim();
    if (/^[\p{L}\p{N}_.:@+()（）#｜|·-]{1,256}$/u.test(id)) ctx[key] = id;
  };
  if (state.activeView === "maintenance") {
    if (state.activeMaintenancePage === "standards") {
      put("framework_id", state.activeStandardFramework);
      put("table_id", state.activeStandardTableId);
    } else if (state.activeMaintenancePage === "references") put("reference_tab", state.activeReferenceTab);
    const row = node?.closest?.("[data-maintenance-id]");
    put("row_id", row?.dataset.maintenanceId || (target.anchorType === "object" && target.objectType !== "standard_framework" ? target.id : null));
    if (state.activeMaintenancePage !== "standards" || state.activeStandardFramework !== "mlps-level-3") {
      put("object_id", row?.dataset.standardRowCode || (!row && target.objectType === "standard_control" && target.code !== target.id ? target.code : null));
    }
    const cell = target.objectType !== "standard_control" && node?.closest?.("td,th");
    if (row && cell && cell.closest("tr") === row && cell.cellIndex >= 0) put("column_id", String(annotationColumnId(cell)));
  } else if (state.activeView === "environment" || state.activeRoute === "/environment-mapping") {
    const row = node?.closest?.(".environment-tree-row");
    put("environment_id", row ? row.dataset.environmentId : state.selectedEnvironmentId);
    put("segment_id", row ? row.dataset.environmentSegmentId : state.selectedEnvironmentSegmentId);
    put("object_id", row ? row.dataset.environmentObjectId : state.selectedEnvironmentObjectId);
  } else if (state.activeView === "content") {
    const slide = guideSlideTargetMetaFromNote({ target_ref: target.targetRef });
    put("document_id", slide?.contentId || state.selectedContentId);
    if (slide) ctx.page_number = slide.pageNumber;
  } else if (state.activeView === "capabilities") {
    put("capability_id", node?.closest?.("[data-capability-id]")?.dataset.capabilityId || state.selectedCapabilityId);
    put("reference_tab", state.activeCapabilityRelationTab);
  } else if (state.activeView === "dev-lifecycle" || state.activeView === "data-lifecycle") {
    put("process_id", node?.closest?.("[data-lifecycle-id]")?.dataset.lifecycleId
      || (state.activeView === "dev-lifecycle" ? state.selectedDevProcessId : state.selectedDataProcessId));
  }
  return Object.keys(ctx).length > 1 ? ctx : null;
}

function currentPageAnnotationTarget(pageTitleOverride = "") {
  const pageTitle =
    text(pageTitleOverride).trim() ||
    text(document.querySelector("#appPageHeader h1")?.textContent).trim() ||
    text(document.querySelector(".page-title-copy h1")?.textContent).trim() ||
    (state.activeView === "content" ? text(document.querySelector("#contentPageTitle")?.textContent).trim() : "") ||
    (state.activeView === "content" ? text(document.querySelector("#contentNavTitle")?.textContent).trim() : "") ||
    state.activeRoute ||
    "当前页面";
  return {
    targetRef: `page:${state.activeRoute || "/"}`,
    objectType: "page",
    objectLabel: "页面",
    id: state.activeRoute || "/",
    code: state.activeRoute || "/",
    title: pageTitle,
    tags: [pageTitle, "页面"],
  };
}

function annotationTargetFromElement(element) {
  if (!element || element.closest?.("[data-annotation-drawer], [data-annotation-context-menu], tr.r4-table-group, [data-directory-unresolved], input, textarea, select")) return null;
  const preferredStableTargetNode = element.closest?.('[data-annotation-prefer-target="true"]');
  const preferredStableTarget = annotationTargetFromDataset(preferredStableTargetNode);
  if (preferredStableTarget) return preferredStableTarget;
  const valueNode = element.closest?.(ANNOTATION_VALUE_SELECTOR);
  if (valueNode) {
    const value = annotationValueText(valueNode);
    if (value) {
      return buildBaseUserTarget({
        objectType: "field_value",
        objectLabel: "选中值",
        id: fieldAnnotationId(value, valueNode),
        code: value,
        title: value,
        anchorType: "field",
      });
    }
  }
  const cellNode = annotationCellValueNode(element);
  if (cellNode) {
    const value = annotationCellValueText(cellNode);
    if (value) {
      return buildBaseUserTarget({
        objectType: "field_value",
        objectLabel: "选中值",
        id: fieldAnnotationId(value, cellNode),
        code: value,
        title: value,
        anchorType: "field",
      });
    }
  }
  const stableTargetNode = element.closest?.(ANNOTATION_TARGET_REF_SELECTOR);
  const stableTarget = annotationTargetFromDataset(stableTargetNode);
  if (stableTarget) return stableTarget;
  const capabilityRow = element.closest?.("[data-capability-id]");
  if (capabilityRow) {
    const id = capabilityRow.dataset.capabilityId;
    const item = capabilityItemById(id);
    const objectType = item?.type || capabilityItemTypeById(id) || "capability_object";
    return buildBaseUserTarget({
      objectType,
      objectLabel: capabilityUserObjectLabel(objectType),
      id,
      code: item?.code || id,
      title: codeTitle(item || { id, code: id }, text(capabilityRow.textContent).trim() || id),
      anchorType: "row",
    });
  }
  const maintenanceRow = element.closest?.("[data-maintenance-id]");
  if (maintenanceRow) {
    const id = maintenanceRow.dataset.maintenanceId;
    const title = annotationRowLabelFromElement(maintenanceRow);
    return buildBaseUserTarget({
      objectType: "table_row",
      objectLabel: "表格行",
      id: rowAnnotationId(maintenanceRow, id),
      code: id,
      title: title || id,
      anchorType: "row",
    });
  }
  const tableRow = element.closest?.("tr");
  if (tableRow && tableRow.closest?.("table")) {
    const title = text(tableRow.querySelector("strong")?.textContent || tableRow.cells?.[1]?.textContent || tableRow.textContent).trim();
    if (title) {
      return buildBaseUserTarget({
        objectType: "table_row",
        objectLabel: "表格行",
        id: rowAnnotationId(tableRow, title),
        code: title,
        title,
        anchorType: "row",
      });
    }
  }
  return null;
}

function targetRefForAnnotationTarget(target) {
  return text(target?.targetRef).trim();
}

const activeAnchorAttributes = [
  "data-user-note-anchor-active",
  "data-user-note-anchor-cell-active",
  "data-user-note-anchor-row-active",
];
const allAnchorAttributes = [
  ...activeAnchorAttributes,
  "data-user-note-anchor-marked",
  "data-user-note-anchor-cell-marked",
  "data-user-note-anchor-row-marked",
];
const anchorSelector = (attributes) => attributes.map((name) => `[${name}='true']`).join(",");
const annotationTooltipSelector = "[data-annotation-tooltip]," + anchorSelector(allAnchorAttributes);

function clearAnnotationAnchorState(attributes = allAnchorAttributes) {
  document.querySelectorAll(anchorSelector(attributes)).forEach((node) => {
    for (const name of attributes) node.removeAttribute(name);
    if (attributes === allAnchorAttributes) node.removeAttribute("data-user-note-count");
  });
}

function clearAnnotationActiveAnchorState() {
  clearAnnotationAnchorState(activeAnchorAttributes);
}

function activeUserNoteForCurrentPage() {
  const activeNoteId = text(state.activeUserNoteId).trim();
  const activeTargetRef = text(state.activeUserNoteTargetRef).trim();
  if (!activeNoteId && !activeTargetRef) return null;
  if (activeNoteId) {
    const note = userNoteById(activeNoteId);
    return note && annotationNoteMatchesCurrentPage(note, state.activeRoute) ? note : null;
  }
  const matches = userNotesForPageRoute(state.activeRoute).filter((note) =>
    text(note.target_ref).trim() === activeTargetRef && annotationNoteMatchesCurrentPage(note, state.activeRoute));
  return matches.length === 1 ? matches[0] : null;
}

function markActiveAnnotationTargetFromState() {
  const activeNote = activeUserNoteForCurrentPage();
  if (!activeNote || !annotationTargetContextMatchesCurrent(activeNote)) return false;
  const anchor = findAnnotationAnchorElement(activeNote) || (activeNote.context_json?.row_id &&
    window.sapdComponents.DirectoryTables?.groupedField?.(findAnnotationAnchorElement(activeNote, { includeHidden: true })));
  if (!anchor) return false;
  markAnnotationAnchorContext(annotationAnchorElementForNote(anchor, activeNote), "active", activeNote.anchor_type || state.activeUserNoteAnchorType || annotationAnchorTypeFromTargetRef(activeNote.target_ref), activeNote);
  return true;
}

function annotationAnchorElementForNote(anchor, note = null) {
  if (!anchor) return null;
  const anchorType = normalizedAnnotationAnchorType(note?.anchor_type || annotationAnchorTypeFromTargetRef(note?.target_ref));
  return anchorType === "field" || anchorType === "value" ? fieldAnnotationAnchorElement(anchor, note) || anchor : anchor;
}

function normalizedAnnotationAnchorType(anchorType = "") {
  const type = text(anchorType).trim();
  if (type === "value") return "field";
  if (["field", "row", "cell", "column", "area", "object", "relation"].includes(type)) return type;
  return "";
}

function annotationAnchorTypeFromTargetRef(targetRef = "") {
  const ref = text(targetRef).trim();
  if (ref.startsWith("base:field_value:")) return "field";
  if (ref.startsWith("base:table_row:")) return "row";
  return "";
}

function canonicalAnnotationRoute(route = "") {
  const normalized = text(route).trim() || "/";
  const aliases = {
    "/knowledge/technical-modules": "/knowledge/technical",
    "/knowledge/technical-measures": "/knowledge/technical",
    "/knowledge/processes": "/knowledge/management-workflows",
    "/knowledge/work-items": "/knowledge/management-workflows",
  };
  return aliases[normalized] || normalized;
}

function annotationNoteMatchesCurrentPage(note, pageRoute = "") {
  const noteRoute = canonicalAnnotationRoute(note?.page_route);
  const currentRoute = canonicalAnnotationRoute(pageRoute || state.activeRoute || "/");
  if (!noteRoute || noteRoute !== currentRoute) return false;
  const meta = legacyAnnotationTargetMeta(note?.target_ref);
  if (!meta || meta.view !== "maintenance") return true;
  const maintenancePage = decodeLegacyAnchorPart(meta.context?.[2] || "");
  return !maintenancePage || maintenancePage === "_" || maintenancePage === state.activeMaintenancePage;
}

function scheduleAnnotationAnchorMarkers(reason = "", { delays = [0, 80, 240] } = {}) {
  invalidateAnnotationAnchorIndex();
  if (state.annotationMarkerFrame) window.cancelAnimationFrame(state.annotationMarkerFrame);
  state.annotationMarkerTimers.forEach((timer) => window.clearTimeout(timer));
  state.annotationMarkerTimers = [];
  const run = () => {
    state.annotationMarkerFrame = 0;
    applyAnnotationAnchorMarkers();
  };
  state.annotationMarkerFrame = window.requestAnimationFrame(run);
  state.annotationMarkerTimers = delays
    .filter((delay) => delay > 0)
    .map((delay) =>
      window.setTimeout(() => {
        applyAnnotationAnchorMarkers();
      }, delay),
    );
}

function setupAnnotationSurfaceObserver() {
  state.annotationSurfaceObserver?.disconnect?.();
  if (typeof MutationObserver !== "function") return;
  const roots = [
    "capabilityWorkspace",
    "environmentWorkspace",
    "devLifecycleWorkspace",
    "dataLifecycleWorkspace",
    "maintenanceWorkspace",
    "contentWorkspace",
    "overviewWorkspace",
  ]
    .map((id) => $(id))
    .filter(Boolean);
  if (!roots.length) return;
  state.annotationSurfaceObserver = new MutationObserver((mutations) => {
    const changed = mutations.some((mutation) => {
      if (mutation.type !== "childList") return false;
      const target = mutation.target;
      if (target?.closest?.("[data-annotation-drawer], [data-annotation-context-menu]")) return false;
      return mutation.addedNodes.length || mutation.removedNodes.length;
    });
    if (changed) scheduleAnnotationAnchorMarkers("surface-dom-mutated", { delays: [0, 80, 240, 520] });
  });
  roots.forEach((root) => {
    state.annotationSurfaceObserver.observe(root, { childList: true, subtree: true });
  });
}

function fieldAnnotationAnchorElement(node, note = null) {
  if (!node) return null;
  if (node.matches?.(ANNOTATION_VALUE_SELECTOR)) return node;
  const valueNodes = Array.from(node.querySelectorAll?.(ANNOTATION_VALUE_SELECTOR) || []).filter(isAnnotationAnchorVisible);
  if (valueNodes.length) return note ? bestAnnotationCandidate(valueNodes, note, 1) || valueNodes[0] : valueNodes[0];
  const cell = node.matches?.("td, th") ? node : node.closest?.("td, th");
  if (cell && !cell.querySelector?.(ANNOTATION_VALUE_SELECTOR) && annotationCellValueText(cell)) return cell;
  return node;
}

function annotationRevealScrollElement(node, note = null) {
  const anchorType = normalizedAnnotationAnchorType(note?.anchor_type || annotationAnchorTypeFromTargetRef(note?.target_ref));
  const anchor = anchorType === "field" || anchorType === "value" ? fieldAnnotationAnchorElement(node, note) : node;
  return anchor?.querySelector?.(".line-text, .relation-chip-text, strong") || anchor || node;
}

function markAnnotationAnchorContext(node, stateName = "marked", anchorType = "", note = null) {
  if (!node) return;
  const isActive = stateName === "active";
  const type = normalizedAnnotationAnchorType(anchorType);
  const anchorAttr = isActive ? "data-user-note-anchor-active" : "data-user-note-anchor-marked";
  const cellAttr = isActive ? "data-user-note-anchor-cell-active" : "data-user-note-anchor-cell-marked";
  const rowAttr = isActive ? "data-user-note-anchor-row-active" : "data-user-note-anchor-row-marked";
  const cell = node.closest?.("td, th");
  const row = node.closest?.("tr");
  if (type === "field" || type === "value") {
    fieldAnnotationAnchorElement(node, note)?.setAttribute(anchorAttr, "true");
    return;
  }
  if (type === "row") {
    (row || node).setAttribute(row ? rowAttr : anchorAttr, "true");
    return;
  }
  if (type === "cell" || type === "column" || type === "area") {
    (cell || node).setAttribute(cell ? cellAttr : anchorAttr, "true");
    return;
  }
  node.setAttribute(anchorAttr, "true");
  if (cell && node !== cell) cell.setAttribute(cellAttr, "true");
  if (row && node !== row) row.setAttribute(rowAttr, "true");
}

function applyAnnotationAnchorMarkers({ refreshIndex = true, fallbackText = true, source = "scheduled" } = {}) {
  clearAnnotationAnchorState();
  const pageRoute = text((state.activePageAnnotationTarget || currentPageAnnotationTarget()).code).trim();
  const { notes, counts: noteCounts, anchorTypes: noteAnchorTypes } = buildAnnotationNoteIndex(pageRoute);
  if (!noteCounts.size) return;
  const markedTargetRefs = new Set();
  const index = annotationAnchorIndex({ refresh: refreshIndex });
  const markerStartedAt = annotationPerfNow();
  let textFallbackCount = 0;

  const mark = (node, targetRef, preferredAnchorType = "") => {
    const count = noteCounts.get(targetRef);
    if (!node || !count) return;
    const anchorType = preferredAnchorType || noteAnchorTypes.get(targetRef) || annotationAnchorTypeFromTargetRef(targetRef);
    markAnnotationAnchorContext(node, "marked", anchorType);
    markedTargetRefs.add(targetRef);
  };

  const exactTable = state.activeView === "maintenance" && ["services", "capability-directory"].includes(state.activeMaintenancePage);
  for (const [targetRef, entries] of index.refs) {
    if (exactTable && /^base:(field_value|table_row):v2:/.test(targetRef)) continue;
    if (!noteCounts.has(targetRef)) continue;
    const owners = notes.filter((note) => note.target_ref === targetRef);
    entries.forEach((entry) => {
      if (owners.some((note) => noteMatchesBranch(note, entry.node))) mark(entry.node, targetRef, entry.anchorType);
    });
  }
  for (const note of notes) {
    const targetRef = text(note.target_ref).trim();
    if (!targetRef || targetRef.startsWith("page:")) continue;
    if (targetRef.startsWith("base:standard_control:")) {
      if (note.context_json?.row_id) mark(findAnnotationAnchorElement(note), targetRef, note.anchor_type);
      continue;
    }
    if (markedTargetRefs.has(targetRef)) continue;
    if (!annotationTargetContextMatchesCurrent(note)) continue;
    if (exactTable && /^base:(field_value|table_row):v2:/.test(targetRef)) {
      mark(findAnnotationAnchorElement(note), targetRef, note.anchor_type);
      continue;
    }
    if (!fallbackText || note.context_json || note.context_invalid) continue;
    if (textFallbackCount >= ANNOTATION_MARKER_MAX_TEXT_FALLBACKS || annotationPerfNow() - markerStartedAt > ANNOTATION_MARKER_TEXT_FALLBACK_TIMEOUT_MS) break;
    textFallbackCount += 1;
    const fallbackAnchor = candidateFromLegacyCoordinate(note) || findAnnotationAnchorElementByNoteText(note);
    if (!fallbackAnchor) continue;
    markAnnotationAnchorContext(fallbackAnchor, "marked", note.anchor_type || annotationAnchorTypeFromTargetRef(targetRef), note);
    markedTargetRefs.add(targetRef);
  }
  markActiveAnnotationTargetFromState();
}

function noteMatchesBranch(note, node) {
  const ctx = note.context_json || {};
  if (note.context_invalid) return false;
  if (ctx.framework_id && ctx.framework_id !== state.activeStandardFramework) return false;
  if (ctx.table_id && ctx.table_id !== state.activeStandardTableId) return false;
  const standardObject = state.activeView === "maintenance" && state.activeMaintenancePage === "standards" && note.target_ref?.startsWith("base:standard_control:");
  if (standardObject) {
    const row = node.dataset;
    const legacy = ctx.row_id && row.standardRowCode && note.target_ref === "base:standard_control:" + row.standardRowCode;
    if (!row.standardRowId || (!legacy && row.annotationTargetRef !== note.target_ref)) return false;
    if (state.activeStandardFramework === "mlps-level-3" && (!note.object_title || note.object_title !== row.annotationTitle)) return false;
  }
  if (ctx.row_id) {
    const row = node.closest?.("[data-maintenance-id]");
    if (row?.dataset.maintenanceId !== ctx.row_id) return false;
    if (ctx.object_id && row.dataset.standardRowCode !== ctx.object_id) return false;
    if (!standardObject && ctx.column_id && String(annotationColumnId(node.closest?.("td,th"))) !== ctx.column_id) return false;
  }
  if (ctx.environment_id) {
    const treeRow = node.closest?.(".environment-tree-row");
    if ((treeRow ? treeRow.dataset.environmentId : state.selectedEnvironmentId) !== ctx.environment_id) return false;
    if (ctx.segment_id && (treeRow ? treeRow.dataset.environmentSegmentId : state.selectedEnvironmentSegmentId) !== ctx.segment_id) return false;
    if (ctx.object_id && (treeRow ? treeRow.dataset.environmentObjectId : state.selectedEnvironmentObjectId) !== ctx.object_id) return false;
  }
  if (ctx.document_id && state.selectedContentId !== ctx.document_id) return false;
  if (ctx.process_id) {
    const stage = node.closest?.("[data-lifecycle-id]")?.dataset.lifecycleId;
    if (stage && stage !== ctx.process_id) return false;
    if (ctx.process_id !== (state.activeView === "dev-lifecycle" ? state.selectedDevProcessId : state.selectedDataProcessId)) return false;
  }
  if (ctx.capability_id && ctx.capability_id !== state.selectedCapabilityId) return false;
  return true;
}

function findAnnotationAnchorElement(note, { includeHidden = false } = {}) {
  const targetRef = text(note?.target_ref).trim();
  if (!targetRef || targetRef.startsWith("page:")) return null;
  const page = state.activeMaintenancePage;
  if (state.activeView === "maintenance" && (page === "services" || (page === "capability-directory" && note.context_json?.row_id))) {
    const meta = legacyAnnotationTargetMeta(targetRef);
    if (meta && ["table_row", "field_value"].includes(meta.objectType)) {
      if (meta.view !== "maintenance" || meta.context[2] !== page || meta.route !== state.activeRoute || !annotationNoteMatchesCurrentPage(note)) return null;
      const lookup = page === "services" ? window.sapdComponents.AppShell.serviceAnnotationAnchor
        : window.sapdComponents.CapabilityDirectoryMaintenanceTable?.annotationAnchor;
      const node = lookup?.(note, meta, {
        cellText: annotationCellValueText, columnId: annotationColumnId,
        hashText, valueSelector: ANNOTATION_VALUE_SELECTOR, valueText: annotationValueText, coordinate: annotationElementCoordinate,
      });
      return node && noteMatchesBranch(note, node) && (includeHidden || isAnnotationAnchorVisible(node)) ? node : null;
    }
  }
  const ctx = note.context_json || {};
  const lookupRef = targetRef.startsWith("base:standard_control:") && ctx.row_id && state.activeStandardFramework === "mlps-level-3"
    ? `base:standard_control:${ctx.row_id}` : targetRef;
  const nodes = new Set(annotationIndexEntriesForTargetRef(lookupRef, { includeHidden })
    .map((entry) => entry.node)
    .filter((node) => (includeHidden || isAnnotationAnchorVisible(node)) && noteMatchesBranch(note, node)));
  if (nodes.size === 1) return annotationAnchorElementForNote([...nodes][0], note);
  if (nodes.size > 1 || note.context_invalid || ctx.row_id || ctx.environment_id || ctx.document_id) return null;
  if (targetRef.startsWith("base:capability:")) {
    const legacyCapabilityKey = targetRef.replace(/^base:capability:/, "");
    const item = capabilityItemByCodeOrTitle(legacyCapabilityKey || note?.object_title);
    if (item?.id && item.id === state.selectedCapabilityId) {
      const treeNode = annotationAnchorIndex({ includeHidden }).candidatesByKind.capability.find((node) => node.dataset.capabilityId === item.id);
      return treeNode || document.querySelector("#capabilityFocusHeader");
    }
  }
  for (const node of annotationAnchorIndex({ includeHidden }).candidatesByKind.capability) {
    const id = node.dataset.capabilityId;
    const item = capabilityItemById(id);
    const legacyCapabilityCode = targetRef.startsWith("base:capability:") ? targetRef.replace(/^base:capability:/, "") : "";
    if (
      legacyCapabilityCode &&
      [id, item?.code, codeTitle(item || { id }, id)]
        .map(compactAnnotationLookupText)
        .some((candidate) => candidate && candidate === compactAnnotationLookupText(legacyCapabilityCode))
    ) {
      return node;
    }
    const objectType = item?.type || capabilityItemTypeById(id) || "capability_object";
    const candidate = targetRefForAnnotationTarget(
      buildBaseUserTarget({
        objectType,
        objectLabel: capabilityUserObjectLabel(objectType),
        id,
        code: item?.code || id,
        title: codeTitle(item || { id, code: id }, id),
        anchorType: "row",
      }),
    );
    if (candidate === targetRef) return node;
  }
  for (const node of annotationAnchorIndex({ includeHidden }).candidatesByKind.maintenance) {
    const id = node.dataset.maintenanceId;
    if (`base:table_row:${rowAnnotationId(node, id)}` === targetRef) return node;
  }
  for (const node of annotationAnchorIndex({ includeHidden }).candidatesByKind.row) {
    const label = text(node.querySelector("strong")?.textContent || node.cells?.[1]?.textContent || node.textContent).trim();
    if (!label) continue;
    if (`base:table_row:${rowAnnotationId(node, label)}` === targetRef) return node;
  }
  if (!annotationTargetContextMatchesCurrent(note)) return null;
  // A label match does not prove that a moved or retired row is the original.
  return annotationAnchorElementForNote(candidateFromLegacyCoordinate(note, { includeHidden }), note);
}

function restoreAnnotationContextFromNote(note) {
  const targetRef = text(note?.target_ref).trim();
  const parts = targetRef.split(":");
  if (parts[0] !== "base") return false;
  if (restoreGuideSlideContextFromNote(note) || restoreEnvironmentContextFromNote(note)) return true;
  if (parts[2] !== "v2") {
    if (state.activeView !== "capabilities" || note.context_json?.capability_id) return false;
    const item = capabilityItemByCodeOrTitle(parts.slice(2).join(":") || note?.object_title);
    if (!item?.id || item.id === state.selectedCapabilityId) return false;
    state.selectedCapabilityId = item.id;
    state.capabilityCatalogCollapsed = false;
    capabilityAncestorIds(item.id).forEach((id) => state.expandedCapabilityIds.add(id));
    state.expandedSelectionId = item.id;
    return true;
  }
  if (parts.length < 5) return false;
  const { context: decoded, view } = legacyAnnotationTargetMeta(targetRef);
  const value = (index) => decoded[index] === "_" ? "" : decoded[index];
  let changed = false;
  if (view === "capabilities") {
    const [capabilityId, tab] = [value(2), value(3)];
    const item = capabilityItemById(capabilityId);
    if (item?.id && capabilityId !== state.selectedCapabilityId) {
      state.selectedCapabilityId = capabilityId;
      state.activeCapabilityRelationTab = "overview";
      state.capabilityCatalogCollapsed = false;
      capabilityAncestorIds(capabilityId).forEach((id) => state.expandedCapabilityIds.add(id));
      state.expandedSelectionId = capabilityId;
      changed = true;
    }
    if (capabilityId && capabilityItemTypeById(capabilityId) === "capability_focus") {
      ensureCapabilityProjectionForFocus(capabilityId);
    }
    if (tab && tab !== state.activeCapabilityRelationTab) {
      state.activeCapabilityRelationTab = tab;
      state.lastCapabilityRelationSelectionId = capabilityId;
      changed = true;
    }
  } else if (view === "maintenance") {
    const [maintenancePage, referenceTab, framework, tableId] = [2, 3, 4, 5].map(value);
    if (maintenancePage && maintenancePage !== state.activeMaintenancePage) {
      state.activeMaintenancePage = maintenancePage;
      changed = true;
    }
    if (referenceTab) state.activeReferenceTab = referenceTab;
    if (framework) state.activeStandardFramework = framework;
    if (tableId) state.activeStandardTableId = tableId;
  } else if (view === "content") {
    const [contentPage, contentId] = [value(2), value(3)];
    const slideIndex = Number(decoded[4]);
    if (contentPage && contentPage !== state.activeContentPage) {
      state.activeContentPage = contentPage;
      changed = true;
    }
    if (contentId && contentId !== state.selectedContentId) {
      state.selectedContentId = contentId;
      changed = true;
    }
    if (Number.isFinite(slideIndex) && slideIndex !== state.selectedContentSlideIndex) {
      state.selectedContentSlideIndex = slideIndex;
      changed = true;
    }
  } else if (lifecycleAnnotationKindFromView(view)) {
    const process = lifecycleAnnotationProcessIdForNote(note, view, decoded[2]);
    if (process && process === decoded[2]) return restoreLifecycleStage(view, process);
  }
  return changed;
}

function annotationStandardFrameworkForNote(note = {}) {
  const target = compactAnnotationLookupText(note.object_title || note.object_code || "");
  if (!target) return null;
  return (
    list(state.standards?.frameworks).find((framework) =>
      [framework?.id, framework?.title, framework?.frameworkCode, framework?.code]
        .map(compactAnnotationLookupText)
        .some((candidate) => candidate && (candidate === target || candidate.includes(target) || target.includes(candidate))),
    ) || null
  );
}

function standardFrameworkRowsLoaded(frameworkId) {
  const loaded = loadedStandardFramework(frameworkId) || standardFrameworkIndexById(frameworkId);
  return standardTablesForFramework(loaded).some((table) => list(table.rows).length);
}

function promiseWithTimeout(promise, timeoutMs = 3200) {
  if (!promise?.then) return Promise.resolve(promise);
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(null), timeoutMs);
    promise
      .then((value) => resolve(value))
      .catch(() => resolve(null))
      .finally(() => window.clearTimeout(timer));
  });
}

function ensureStandardFrameworkLoadedForAnnotationNote(note) {
  const loadKey = `annotationStandardFramework:${compactAnnotationLookupText(note.object_title || note.object_code || "")}`;
  if (state.annotationContextLoads.has(loadKey)) return state.annotationContextLoads.get(loadKey);
  const run = async () => {
    if (!state.loadedPackages.has("standards")) await loadDataPackage("standards");
    const framework = annotationStandardFrameworkForNote(note);
    if (!framework?.id || standardFrameworkRowsLoaded(framework.id)) return;
    const envelope = await window.sapdDataClient?.getStandardFramework?.(framework.id);
    if (!envelope?.data) return;
    state.standards = {
      ...state.standards,
      loadedFrameworks: { ...state.standards?.loadedFrameworks, [framework.id]: envelope.data },
    };
  };
  const load = promiseWithTimeout(run()).finally(() => {
    state.annotationContextLoads.delete(loadKey);
  });
  state.annotationContextLoads.set(loadKey, load);
  return load;
}

function annotationCapabilityValueNeedles(note = {}) {
  const values = [note.object_title, note.object_code, note.object_name, note.field_value]
    .map((value) => text(value).trim())
    .filter(Boolean);
  const variants = values.flatMap((value) => annotationBusinessTextVariants(value));
  return uniqueBy([...values, ...variants].map(compactAnnotationLookupText).filter(Boolean), (value) => value);
}

function isGenericAnnotationCapabilityValue(note = {}) {
  const values = annotationCapabilityValueNeedles(note);
  return values.length > 0 && values.every((value) => ["all", "全部", "全部对象", "全部范围"].includes(value));
}

function relatedCapabilityAnnotationValueNotes(note = {}) {
  const meta = legacyAnnotationTargetMeta(note?.target_ref);
  if (!meta || meta.view !== "capabilities") return [];
  const legacyCapabilityId = decodeLegacyAnchorPart(meta.context?.[2] || "");
  if (!legacyCapabilityId || legacyCapabilityId === "_") return [];
  return userNotesForPageRoute("/capability-mapping").filter((candidate) => {
    if (candidate === note || candidate?.id === note?.id) return false;
    const candidateMeta = legacyAnnotationTargetMeta(candidate?.target_ref);
    if (!candidateMeta || candidateMeta.view !== "capabilities" || candidateMeta.objectType !== "field_value") return false;
    if (decodeLegacyAnchorPart(candidateMeta.context?.[2] || "") !== legacyCapabilityId) return false;
    return !isGenericAnnotationCapabilityValue(candidate);
  });
}

function ensureCapabilityProjectionForAnnotationItem(item) {
  if (!item?.id) return Promise.resolve(false);
  if (state.selectedCapabilityId !== item.id) state.activeCapabilityRelationTab = "overview";
  state.selectedCapabilityId = item.id;
  state.capabilityCatalogCollapsed = false;
  capabilityAncestorIds(item.id).forEach((id) => state.expandedCapabilityIds.add(id));
  state.expandedSelectionId = item.id;
  const load =
    item.type === "capability_focus" ? ensureCapabilityProjectionForFocus(item.id) : ensureCapabilityWorkspaceViewForSelection(item.id);
  return Promise.resolve(load).then(() => true);
}

function ensureCapabilityAnnotationProjectionForNote(note) {
  const meta = legacyAnnotationTargetMeta(note?.target_ref);
  if (!meta || meta.view !== "capabilities" || !["field_value", "table_row"].includes(meta.objectType)) return Promise.resolve(false);
  const lookupNotes = isGenericAnnotationCapabilityValue(note) ? relatedCapabilityAnnotationValueNotes(note) : [note, ...relatedCapabilityAnnotationValueNotes(note)];
  const loadKey = `annotationCapabilityProjection:${[text(note?.target_ref).trim(), ...lookupNotes.flatMap((item) => annotationCapabilityValueNeedles(item))].join("|")}`;
  if (state.annotationContextLoads.has(loadKey)) return state.annotationContextLoads.get(loadKey);
  const run = async () => {
    if (findAnnotationAnchorElement(note)) return false;
    const legacyCapabilityId = decodeLegacyAnchorPart(meta.context?.[2] || "");
    const directItem = capabilityItemById(legacyCapabilityId);
    if (directItem?.id) return ensureCapabilityProjectionForAnnotationItem(directItem);
    try {
      const located = await window.sapdDataClient?.locateCapability?.({ targetRef: note?.target_ref });
      const locatedItem = capabilityItemById(located?.data?.selected?.id);
      if (locatedItem?.id) return ensureCapabilityProjectionForAnnotationItem(locatedItem);
    } catch (error) {
      console.warn("能力 Issue 精确定位失败", error);
    }
    return false;
  };
  const load = promiseWithTimeout(run(), 3200).finally(() => {
    state.annotationContextLoads.delete(loadKey);
  });
  state.annotationContextLoads.set(loadKey, load);
  return load;
}

function annotationContextLoadPromiseForNote(note) {
  const meta = legacyAnnotationTargetMeta(note?.target_ref);
  if (!meta || meta.view !== "capabilities") return Promise.resolve();
  const capabilityId = decodeLegacyAnchorPart(meta.context?.[2] || "");
  const loads = [ensureStandardFrameworkLoadedForAnnotationNote(note), ensureCapabilityAnnotationProjectionForNote(note)];
  if (capabilityId && capabilityId !== "_" && capabilityItemTypeById(capabilityId) === "capability_focus") {
    loads.push(ensureCapabilityProjectionForFocus(capabilityId));
  }
  return promiseWithTimeout(Promise.all(loads), 3200);
}

function expandAnnotationHiddenLineage(anchor) {
  if (window.sapdComponents?.DirectoryGroups?.reveal?.(anchor)) return true;
  if (window.sapdComponents?.CapabilityDirectoryMaintenanceTable?.reveal?.(anchor)) return true;
  window.sapdComponents?.ReferenceTables?.revealField?.(anchor);
  const table = anchor?.closest?.("table");
  const row = anchor?.closest?.("tr");
  if (!table || !row) return false;
  const lineage = text(row.dataset?.standardLineage)
    .split(/\s+/)
    .map((item) => item.trim())
    .filter(Boolean);
  const groupRows = Array.from(table.querySelectorAll(".standard-group-row[data-standard-group]"));
  const rows = Array.from(table.querySelectorAll("[data-standard-parent]"));
  for (const groupId of lineage) {
    const groupRow = groupRows.find((candidate) => candidate.dataset.standardGroup === groupId);
    if (groupRow) {
      groupRow.hidden = false;
      groupRow.classList.add("expanded");
      groupRow.querySelector(".standard-group-toggle")?.setAttribute("aria-expanded", "true");
    }
    rows.filter((candidate) => candidate.dataset.standardParent === groupId).forEach((candidate) => {
      candidate.hidden = false;
    });
  }
  row.hidden = false;
  if (lineage.length) scheduleAnnotationAnchorMarkers("expand-annotation-hidden-lineage", { delays: [0, 80] });
  return Boolean(lineage.length);
}

function resolveAnnotationAnchorElement(note) {
  const visibleAnchor = findAnnotationAnchorElement(note);
  if (visibleAnchor) return visibleAnchor;
  const hiddenAnchor = findAnnotationAnchorElement(note, { includeHidden: true });
  if (!hiddenAnchor) return null;
  expandAnnotationHiddenLineage(hiddenAnchor);
  if (hiddenAnchor.dataset?.annotationCollapsed === "true") {
    window.sapdComponents.TechnicalServiceMaintenanceTable?.revealAnnotationValue(hiddenAnchor);
    invalidateAnnotationAnchorIndex();
    return findAnnotationAnchorElement(note);
  }
  return findAnnotationAnchorElement(note) || hiddenAnchor;
}

function annotationJumpBudgetStatus(startedAt, attempt) {
  const elapsedMs = annotationPerfNow() - startedAt;
  if (elapsedMs >= ANNOTATION_JUMP_TIMEOUT_MS) return { exceeded: true, reason: "timeout", elapsedMs };
  if (attempt >= ANNOTATION_JUMP_MAX_ATTEMPTS) return { exceeded: true, reason: "target_not_loaded", elapsedMs };
  return { exceeded: false, reason: "", elapsedMs };
}

function annotationJumpFailureMessage(reason) {
  if (reason === "version_unknown") return "暂时无法核对记录时的知识版本，请稍后重试定位。";
  if (reason === "version_changed") return "内容已更新，请重新搜索并选择对象。";
  if (reason === "target_missing") return "原对象、页码或分支已失效或无法唯一确认。请保留此 Issue，核对原引用后重新检索。";
  if (reason === "timeout") return "定位超过时间预算，目标可能还未加载。已停止自动重试，可点击重试定位。";
  if (reason === "route_changed") return "页面已切换，已停止本次定位。可回到目标页面后重试定位。";
  return "目标未加载或当前筛选未展开。已停止自动重试，可点击重试定位。";
}

function setAnnotationJumpFailure(note, reason) {
  const noteId = text(note?.id).trim();
  if (!noteId) return;
  state.annotationJumpFailure = {
    noteId,
    reason,
    message: annotationJumpFailureMessage(reason),
    targetTitle: text(note.object_title || note.object_type || note.page_title || note.target_ref).trim(),
  };
  state.userAnnotationDrawerOpen = true;
  renderUserAnnotationDrawer({ preserveScroll: true });
}

function clearAnnotationJumpFailure(noteId = "") {
  if (!state.annotationJumpFailure) return false;
  const normalized = text(noteId).trim();
  if (normalized && text(state.annotationJumpFailure.noteId).trim() !== normalized) return false;
  state.annotationJumpFailure = null;
  return true;
}

async function prepareNoteLocation(note, current) {
  const ctx = note.context_json || {};
  const ref = text(note.target_ref).trim();
  const meta = legacyAnnotationTargetMeta(ref);
  if (!ref || note.context_invalid || resolveRouteTarget(state.activeRoute).targetMissing) return false;
  if (meta && (meta.view !== state.activeView || canonicalAnnotationRoute(meta.route) !== canonicalAnnotationRoute(state.activeRoute))) return false;
  await ensureRoutePackages({ rerender: false });
  if (!current()) return false;
  if (ref.startsWith("page:")) return canonicalAnnotationRoute(ref.slice(5)) === canonicalAnnotationRoute(state.activeRoute);
  if (state.activeView === "maintenance") {
    const previous = state.activeMaintenancePage;
    const page = meta ? meta.context[2] : previous;
    if (page !== previous && !window.sapdComponents?.AppShell?.canRestoreMaintenanceTab?.(state.activeRoute, previous, note, meta)) return false;
    if (page !== "standards") {
      await awaitMaintenanceRows(page);
      if (!current() || previous !== state.activeMaintenancePage) return false;
      state.activeMaintenancePage = page;
    }
    if (state.activeMaintenancePage === "standards") {
      if (ctx.row_id && !ctx.object_id && ctx.knowledge_version) {
        const release = await window.sapdDataClient.getKnowledgeVersion().catch(() => null);
        if (!current()) return false;
        const version = release?.data?.knowledge_version;
        if (!version) return "version_unknown";
        if (version !== ctx.knowledge_version) return "version_changed";
      }
      const frameworkId = ctx.framework_id || meta?.context[4] || state.activeStandardFramework;
      const tableId = ctx.table_id || meta?.context[5] || "";
      if (!frameworkId || frameworkId !== state.activeStandardFramework || !standardFrameworkIndexById(frameworkId)) return false;
      if (meta && ((ctx.table_id && meta.context[5] !== ctx.table_id) || (ctx.framework_id && meta.context[4] !== ctx.framework_id))) return false;
      state.activeStandardTableId = tableId;
      state.selectedMaintenanceId = null;
      renderMaintenance();
      await state.standardFrameworkLoads.get(frameworkId);
      if (!current()) return false;
      const framework = loadedStandardFramework(frameworkId);
      const tables = standardTablesForFramework(framework);
      const candidates = tableId ? tables.filter((table) => table.id === tableId) : tables;
      if (candidates.length !== 1) return false;
      state.activeStandardTableId = candidates[0].id;
      ensureStandardFrameworkTableLoaded(frameworkId, candidates[0].id);
      await state.standardFrameworkLoads.get(frameworkId + ":" + candidates[0].id);
      if (!current()) return false;
    }
    if (ctx.reference_tab) state.activeReferenceTab = ctx.reference_tab;
    // Apply the row only after checking its stable code against the current table.
    state.selectedMaintenanceId = null;
    state.search = "";
    renderMaintenance();
    const standardObject = page === "standards" && ref.startsWith("base:standard_control:");
    if (ctx.row_id || standardObject) {
      const matches = Array.from($("sourceList").querySelectorAll("[data-maintenance-id]"))
        .filter((row) => standardObject ? noteMatchesBranch(note, row) : row.dataset.maintenanceId === ctx.row_id);
      if (matches.length !== 1 || (ctx.object_id && matches[0].dataset.standardRowCode !== ctx.object_id)) return false;
      if (page === "capability-directory" && meta && !findAnnotationAnchorElement(note, { includeHidden: true })) return false;
      state.selectedMaintenanceId = matches[0].dataset.maintenanceId;
    }
  } else if (state.activeRoute === "/environment-mapping") {
    if (!environmentAnnotationSelectionForNote(note)) return false;
  } else if (state.activeView === "content") {
    if (ref.startsWith("base:security_guide_slide:")) return Boolean(guideSlideLocation(note));
    if (ctx.document_id || meta?.context[3]) {
      const id = ctx.document_id || meta.context[3];
      const rows = contentRows().filter((row) => row.id === id);
      if (rows.length !== 1 || (meta && id !== meta.context[3])) return false;
      const index = Number(meta?.context[4] || 0);
      if (!Number.isSafeInteger(index) || index < 0 || index >= Math.max(1, contentSlides(rows[0]).length)) return false;
      state.selectedContentId = id;
    }
  } else if (state.activeView === "dev-lifecycle" || state.activeView === "data-lifecycle") {
    const process = lifecycleAnnotationProcessIdForNote(note, state.activeView, meta?.context[2] || annotationTargetRefStableKey(ref));
    if (!process || (meta && process !== meta.context[2])) return false;
    restoreLifecycleStage(state.activeView, process);
  } else if (state.activeView === "capabilities" && ctx.capability_id) {
    if (!capabilityItemById(ctx.capability_id) || (meta && ctx.capability_id !== meta.context[2])) return false;
    state.selectedCapabilityId = ctx.capability_id;
    expandCapabilityAncestors(ctx.capability_id);
    if (ctx.reference_tab) state.activeCapabilityRelationTab = ctx.reference_tab;
  }
  return current();
}

function jumpToUserNote(noteId) {
  const note = userNoteById(noteId);
  if (!note) return;
  const route = text(note.page_route).trim();
  const destination = resolveRouteTarget(route);
  if (!route || destination.targetMissing || !destination.route || (destination.route === "/" && route !== "/")) {
    setAnnotationJumpFailure(note, "target_missing");
    return;
  }
  if (route !== state.activeRoute) activateRoute(route, { resume: () => jumpToUserNote(noteId) });
  if (state.activeRoute !== destination.route) return;
  const jumpToken = ++state.annotationJumpToken;
  const isCurrentJump = () => jumpToken === state.annotationJumpToken && state.activeRoute === destination.route;
  const failureWasVisible = clearAnnotationJumpFailure(note.id);
  if (failureWasVisible && state.userAnnotationDrawerOpen) renderUserAnnotationDrawer({ preserveScroll: true });
  state.activeUserNoteId = text(note.id).trim();
  state.activeUserNoteTargetRef = text(note.target_ref).trim();
  state.activeUserNoteAnchorType = note.anchor_type || annotationAnchorTypeFromTargetRef(note.target_ref);
  state.userAnnotationDrawerOpen = true;
  state.userAnnotationExpandedNoteIds.add(state.activeUserNoteId);
  renderUserAnnotationDrawer({ preserveScroll: true, focusNoteId: state.activeUserNoteId });
  clearAnnotationActiveAnchorState();
  const isCoveredByOpenDrawer = (anchor) => {
    if (!state.userAnnotationDrawerOpen || !anchor) return false;
    const panel = document.querySelector(".user-annotation-drawer.is-open .annotation-drawer-panel");
    if (!panel) return false;
    const anchorRect = anchor.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    return anchorRect.right > panelRect.left - 12 && anchorRect.left < panelRect.right && anchorRect.bottom > panelRect.top && anchorRect.top < panelRect.bottom;
  };
  const scrollEnvironmentGraphViewportToAnchor = (anchor) => {
    const viewport = anchor?.closest?.(".environment-object-funnel-viewport, .environment-object-graph-stage, .semantic-scroll, .preview-stage-scroll");
    if (!viewport) return false;
    const viewportRect = viewport.getBoundingClientRect();
    const anchorRect = anchor.getBoundingClientRect();
    const nextLeft = viewport.scrollLeft + anchorRect.left - viewportRect.left - Math.max(24, (viewportRect.width - anchorRect.width) / 2);
    const nextTop = viewport.scrollTop + anchorRect.top - viewportRect.top - Math.max(24, (viewportRect.height - anchorRect.height) / 2);
    viewport.scrollTo?.({
      left: Math.max(0, nextLeft),
      top: Math.max(0, nextTop),
      behavior: "smooth",
    });
    return true;
  };
  const revealAnchor = (anchor, isCurrent = () => true) => {
    if (!isCurrent()) return;
    const clearedFailure = clearAnnotationJumpFailure(note.id);
    if (clearedFailure && state.userAnnotationDrawerOpen) renderUserAnnotationDrawer({ preserveScroll: true });
    const anchorType = note.anchor_type || annotationAnchorTypeFromTargetRef(note.target_ref);
    state.activeUserNoteId = text(note.id).trim();
    state.activeUserNoteTargetRef = text(note.target_ref).trim();
    state.activeUserNoteAnchorType = anchorType;
    clearAnnotationActiveAnchorState();
    markAnnotationAnchorContext(annotationAnchorElementForNote(anchor, note), "active", anchorType, note);
    const scrollTarget = annotationRevealScrollElement(anchor, note);
    if (scrollTarget instanceof HTMLElement) {
      if (!scrollTarget.hasAttribute("tabindex")) scrollTarget.tabIndex = -1;
      scrollTarget.focus({ preventScroll: true });
    }
    scrollEnvironmentGraphViewportToAnchor(scrollTarget);
    scrollTarget?.scrollIntoView?.({ behavior: "smooth", block: "center", inline: "nearest" });
    if (state.userAnnotationDrawerOpen) scrollAnnotationDrawerNoteIntoView(note.id, { attempts: 4 });
    [180, 520, 980].forEach((delay) => {
      window.setTimeout(() => {
        if (!isCurrent()) return;
        const current = resolveAnnotationAnchorElement(note) || anchor;
        markAnnotationAnchorContext(annotationAnchorElementForNote(current, note), "active", anchorType, note);
        if (state.userAnnotationDrawerOpen) scrollAnnotationDrawerNoteIntoView(note.id, { attempts: 1 });
      }, delay);
    });
  };
  const doJump = () => {
    if (!isCurrentJump()) return;
    if (text(note.target_ref).startsWith("page:")) {
      document.querySelector(".workspace-stage")?.scrollIntoView?.({ block: "start" });
      return;
    }
    const changed = restoreAnnotationContextFromNote(note);
    if (changed) renderActiveView();
    const pendingContextLoad = annotationContextLoadPromiseForNote(note);
    let revealed = false;
    let finished = false;
    let markerRefreshCount = 0;
    let contextPending = true;
    let startedAt = annotationPerfNow();
    const applyMarkersForJump = () => {
      if (markerRefreshCount >= ANNOTATION_JUMP_MARKER_REFRESH_LIMIT) return;
      markerRefreshCount += 1;
      applyAnnotationAnchorMarkers({ refreshIndex: true, fallbackText: false, source: "jumpToUserNote" });
    };
    const finishWithFailure = (reason) => {
      if (finished || revealed || !isCurrentJump()) return;
      finished = true;
      if (text(note.target_ref).trim().startsWith("page:")) {
        document.querySelector(".workspace-stage")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
        return;
      }
      setAnnotationJumpFailure(note, reason);
    };
    const resolveAndReveal = (attempt = 0) => {
      if (finished || revealed || !isCurrentJump()) return;
      if (route && route !== state.activeRoute) {
        finishWithFailure("route_changed");
        return;
      }
      applyMarkersForJump();
      const anchor = resolveAnnotationAnchorElement(note);
      if (!anchor) {
        const budget = annotationJumpBudgetStatus(startedAt, attempt);
        if (budget.exceeded) {
          finishWithFailure(budget.reason);
          return;
        }
        if (contextPending && attempt < ANNOTATION_JUMP_MAX_ATTEMPTS * 2) {
          window.setTimeout(() => resolveAndReveal(attempt + 1), ANNOTATION_JUMP_RETRY_DELAY_MS);
          return;
        }
        window.setTimeout(() => resolveAndReveal(attempt + 1), ANNOTATION_JUMP_RETRY_DELAY_MS);
        return;
      }
      revealed = true;
      finished = true;
      if (isCoveredByOpenDrawer(anchor)) {
        state.userAnnotationDrawerOpen = false;
        renderUserAnnotationDrawer({ preserveScroll: true });
        requestAnimationFrame(() => {
          if (!isCurrentJump()) return;
          scheduleAnnotationAnchorMarkers("jump-drawer-covered", { delays: [0, 80] });
          revealAnchor(resolveAnnotationAnchorElement(note) || anchor, isCurrentJump);
        });
        return;
      }
      revealAnchor(anchor, isCurrentJump);
    };
    pendingContextLoad?.then?.(() => {
      if (!isCurrentJump() || finished || revealed || (route && route !== state.activeRoute)) return;
      contextPending = false;
      startedAt = annotationPerfNow();
      markerRefreshCount = 0;
      renderActiveView();
      scheduleAnnotationAnchorMarkers("jump-context-loaded", { delays: [0, 80] });
      requestAnimationFrame(() => resolveAndReveal(0));
    });
    pendingContextLoad?.finally?.(() => {
      if (!isCurrentJump()) return;
      contextPending = false;
    });
  };
  promiseWithTimeout(prepareNoteLocation(note, isCurrentJump), 8000).then((ready) => {
    if (!isCurrentJump()) return;
    if (ready === true) doJump();
    else {
      state.annotationJumpToken += 1;
      setAnnotationJumpFailure(note, typeof ready === "string" ? ready : ready === false ? "target_missing" : "timeout");
    }
  });
}

function annotationTooltipTextFromTarget(target) {
  const node = annotationTooltipHost(target);
  if (!node) return "";
  return text(node.dataset?.annotationTooltip || node.getAttribute("title") || node.dataset?.copyText || node.textContent).trim();
}

function annotationTooltipHost(target) {
  return target?.closest?.(annotationTooltipSelector);
}

function stripNativeAnnotationTitle(host) { if (host?.hasAttribute?.("title")) host.removeAttribute("title"); }

function ensureAnnotationTooltip() {
  let tooltip = document.getElementById("annotationTooltip");
  if (tooltip) return tooltip;
  tooltip = document.createElement("div");
  tooltip.id = "annotationTooltip";
  tooltip.className = "annotation-tooltip";
  tooltip.hidden = true;
  document.body.appendChild(tooltip);
  return tooltip;
}

function showAnnotationTooltip(event) {
  const host = annotationTooltipHost(event.target);
  const body = annotationTooltipTextFromTarget(event.target);
  if (!body) return;
  stripNativeAnnotationTitle(host);
  const tooltip = ensureAnnotationTooltip();
  tooltip.textContent = body;
  tooltip.hidden = false;
  positionAnnotationTooltip(event);
}

function positionAnnotationTooltip(event) {
  const tooltip = document.getElementById("annotationTooltip");
  if (!tooltip || tooltip.hidden) return;
  const margin = 12;
  const offset = 14;
  const rect = tooltip.getBoundingClientRect();
  const x = Math.min(window.innerWidth - rect.width - margin, Math.max(margin, event.clientX + offset));
  const y = Math.min(window.innerHeight - rect.height - margin, Math.max(margin, event.clientY + offset));
  tooltip.style.left = `${x}px`;
  tooltip.style.top = `${y}px`;
}

function hideAnnotationTooltip() {
  const tooltip = document.getElementById("annotationTooltip");
  if (tooltip) tooltip.hidden = true;
}

function setCurrentAnnotationTarget(target, options = {}) {
  const pageTarget = currentPageAnnotationTarget(options.pageTitle);
  state.activePageAnnotationTarget = pageTarget;
  state.activeUserTarget = target || pageTarget;
  if (!state.activeUserTarget?.tags?.length) {
    state.activeUserTarget = {
      ...state.activeUserTarget,
      tags: [state.activeUserTarget?.objectLabel, pageTarget.title].filter(Boolean),
    };
  }
  state.annotationContextMenu = null;
  requestAnimationFrame(() => renderUserAnnotationDrawer());
  scheduleAnnotationAnchorMarkers("set-current-annotation-target");
}

function hasUnsavedNoteEdit() {
  const noteId = state.userAnnotationEditingNoteId;
  return Boolean(noteId && text(state.userAnnotationEditDraft) !== text(userNoteById(noteId)?.body));
}

function hasUnsavedAnnotationDraft() {
  return Boolean(state.workbenchIssueDraft || text(state.userAnnotationDraft).trim() || hasUnsavedNoteEdit());
}

function issueWritePending() {
  return Boolean(state.annotationSwitchSaving || state.userWriteStatus.savingNote || state.workbenchIssueSaving);
}

// The navigation callback owns *all* route, selection and filter changes.
function deferIssueNavigation(action, label) {
  if (issueWritePending() || state.pendingAnnotationAction) return true;
  if (!hasUnsavedAnnotationDraft()) {
    // Opening a context menu without typing must not pin the next issue to the old object.
    if (state.annotationDraftTarget) clearNewIssueDraft();
    return false;
  }
  requestAnnotationContextSwitch(action, label);
  return true;
}

function navigateWithIssueGuard(action, label) {
  if (!deferIssueNavigation(action, label)) action();
}

function clearNewIssueDraft() {
  state.userAnnotationDraft = "";
  state.annotationDraftTarget = null;
  state.annotationDraftPage = null;
  state.annotationDraftContext = null;
}

function captureNewIssueTarget(target) {
  const page = state.activePageAnnotationTarget || currentPageAnnotationTarget();
  state.annotationDraftTarget = target || page;
  state.annotationDraftPage = page;
  state.annotationDraftContext = typeof buildUserNoteContext === "function" ? buildUserNoteContext(state.annotationDraftTarget, page) : null;
}

function resetAnnotationInteraction({ collapse = false, clearDraft = false } = {}) {
  state.annotationJumpToken += 1;
  if (collapse) state.userAnnotationDrawerOpen = false;
  if (clearDraft) {
    clearNewIssueDraft();
    state.workbenchIssueDraft = null;
    state.pendingAnnotationAction = null;
    state.pendingAnnotationTargetLabel = "";
  }
  state.annotationContextMenu = null;
  state.userAnnotationEditingNoteId = "";
  state.userAnnotationEditDraft = "";
  state.userNoteDeleteId = "";
  state.userNoteWriteError = "";
  state.userWriteStatus = { ...state.userWriteStatus, draftGuard: false };
  state.annotationJumpFailure = null;
  state.activeUserNoteId = "";
  state.activeUserNoteTargetRef = "";
  state.activeUserNoteAnchorType = "";
  clearAnnotationActiveAnchorState();
}

function requestAnnotationContextSwitch(action, label = "新页面") {
  if (issueWritePending() || state.pendingAnnotationAction) return false;
  if (!hasUnsavedAnnotationDraft()) {
    resetAnnotationInteraction({ collapse: true, clearDraft: true });
    action();
    return true;
  }
  state.pendingAnnotationAction = action;
  state.pendingAnnotationTargetLabel = label;
  state.userWriteStatus = { ...state.userWriteStatus, draftGuard: true };
  if (state.workbenchIssueDraft) renderWorkbench();
  else {
    state.userAnnotationDrawerOpen = true;
    renderUserAnnotationDrawer();
  }
  return false;
}

function runPendingAnnotationAction() {
  const action = state.pendingAnnotationAction;
  if (typeof action !== "function" || issueWritePending()) return;
  resetAnnotationInteraction({ collapse: true, clearDraft: true });
  renderUserAnnotationDrawer();
  action();
}

function openAnnotationTarget(target) {
  if (!target?.targetRef) return;
  const action = () => {
    captureNewIssueTarget(target);
    setCurrentAnnotationTarget(target);
    state.userAnnotationDrawerOpen = true;
    state.annotationContextMenu = null;
    renderUserAnnotationDrawer();
    requestAnimationFrame(() => document.querySelector("[data-user-note-draft]")?.focus?.());
  };
  if (!deferIssueNavigation(action, target.title || target.code || "当前选择")) action();
}

function openAnnotationContextMenu(event) {
  const target = annotationTargetFromElement(event.target);
  if (!target?.targetRef) return false;
  event.preventDefault();
  document.querySelectorAll("[data-annotation-anchor-selected='true']").forEach((node) => node.removeAttribute("data-annotation-anchor-selected"));
  const anchorNode =
    event.target.closest?.(ANNOTATION_CONTEXT_SELECTOR) || event.target;
  anchorNode?.setAttribute?.("data-annotation-anchor-selected", "true");
  target.returnContext = buildUserNoteContext(target, state.activePageAnnotationTarget, event.target);
  state.annotationContextMenu = { x: event.clientX, y: event.clientY, target };
  renderUserAnnotationDrawer();
  return true;
}

function refreshUserFavoritesMap() {
  state.userFavoritesByRef = new Map(list(state.userFavorites).map((favorite) => [text(favorite.target_ref).trim(), favorite]));
}

function ensureUserFavoritesLoaded() {
  if (state.userFavoritesLoaded) return Promise.resolve();
  if (state.userFavoriteLoadPromise) return state.userFavoriteLoadPromise;
  const dataClient = window.sapdDataClient;
  if (!dataClient?.getUserFavorites) {
    state.userWriteStatus = { ...state.userWriteStatus, state: "api_unavailable", savingTargetRef: "" };
    state.userFavoritesLoaded = true;
    return Promise.resolve();
  }
  state.userWriteStatus = { ...state.userWriteStatus, state: "loading" };
  state.userFavoriteLoadPromise = dataClient
    .getUserFavorites()
    .then((envelope) => {
      const data = envelope?.data || {};
      state.userFavorites = list(data.favorites);
      refreshUserFavoritesMap();
      state.userWriteStatus = { ...state.userWriteStatus, state: data.ok === false ? data.data_state || "api_unavailable" : "ready", savingTargetRef: "" };
      state.userFavoritesLoaded = true;
    })
    .catch((error) => {
      console.warn("用户收藏加载失败", error);
      state.userWriteStatus = { ...state.userWriteStatus, state: "api_unavailable", savingTargetRef: "" };
      state.userFavoritesLoaded = true;
    })
    .finally(() => {
      state.userFavoriteLoadPromise = null;
      if (["capabilities", "maintenance", "content"].includes(state.activeView)) renderUserAnnotationDrawer({ preserveScroll: true });
    });
  return state.userFavoriteLoadPromise;
}

function userNotesDataState() {
  if (state.userNotesLoadError) return "error";
  return state.userNotesLoaded && !state.userNotesLoadPromise ? "ready" : "loading";
}

function requireNoteResponse(envelope) {
  const data = envelope?.data;
  if (envelope?.ok === false || !data || data.ok === false || (data.ok !== true && envelope.ok !== true)) {
    throw new Error(data?.error?.message || data?.error || envelope?.error?.message || "未收到有效的 Issue 回执，请重试。");
  }
  return data;
}

async function readUserNotes() {
  const dataClient = window.sapdDataClient;
  if (!dataClient?.getUserNotes) throw new Error("当前运行环境未提供 Issue 读取服务。");
  const data = requireNoteResponse(await dataClient.getUserNotes());
  if (!Array.isArray(data.notes)) throw new Error("ISSUE清单数据不完整。");
  return data.notes;
}

function refreshIssueViews() {
  // A delayed notes response must not unmount an unrelated project, dialog or file picker.
  if (state.activeView === "overview") renderOverview();
  if (state.activeView === "workbench" && ["/workbench", "/workbench/annotations"].includes(state.activeRoute)) renderWorkbench();
}

function ensureUserNotesLoaded({ force = false } = {}) {
  if (state.userNotesLoadPromise) return state.userNotesLoadPromise;
  if (!force && (state.userNotesLoaded || state.userNotesLoadError)) return Promise.resolve(!state.userNotesLoadError);
  state.userNotesLoadError = "";
  const revision = state.userNotesRevision;
  state.userNotesLoadPromise = readUserNotes()
    .then((notes) => {
      // A completed write must never be overwritten by an earlier list response.
      if (revision !== state.userNotesRevision) return false;
      state.userNotes = notes;
      refreshUserNoteRuntimeIndex();
      state.userNotesLoaded = true;
      return true;
    })
    .catch((error) => {
      state.userNotesLoadError = text(error?.message || "暂时无法读取本地 Issue。");
      return false;
    })
    .finally(() => {
      state.userNotesLoadPromise = null;
      if (revision !== state.userNotesRevision) return ensureUserNotesLoaded({ force: true });
      renderUserAnnotationDrawer();
      refreshIssueViews();
      scheduleAnnotationAnchorMarkers("user-notes-loaded");
    });
  return state.userNotesLoadPromise;
}

function userNotesExportFileNameFallback() {
  const now = new Date();
  const iso = now.toISOString();
  return `user-notes-export-${iso.slice(0, 4)}${iso.slice(5, 7)}${iso.slice(8, 10)}-${iso.slice(11, 13)}${iso.slice(14, 16)}${iso.slice(17, 19)}Z.md`;
}

function downloadBlobFile(blob, filename = "") {
  const data = blob instanceof Blob ? blob : new Blob([text(blob || "")], { type: "text/markdown" });
  const safeName = text(filename).trim() || userNotesExportFileNameFallback();
  if (typeof window === "undefined" || !window.URL || !window.URL.createObjectURL) {
    window.alert("当前环境不支持文件下载。");
    return false;
  }
  const href = window.URL.createObjectURL(data);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = safeName;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(href), 700);
  return true;
}

function issueExportSuccessState(result, labels = {}) {
  if (result?.blob) {
    if (!downloadBlobFile(result.blob, result.filename)) throw new Error("当前环境不支持文件下载");
    return {
      state: "success",
      message: `${text(labels.downloaded || "Issue 下载已开始")}；保存位置由浏览器下载设置决定。`,
      outputPath: "",
    };
  }
  const outputPath = text(result?.output_path || result?.data?.output_path).trim();
  if (!outputPath) throw new Error("导出服务未返回文件下载路径");
  return {
    state: "success",
    message: `${text(labels.saved || "Issue 已导出到文件下载路径")}：${outputPath}`,
    outputPath,
  };
}

function syncUserNotesExportButton() {
  document.querySelectorAll("[data-user-notes-export]").forEach((button) => {
    const ready = userNotesDataState() === "ready";
    const hasIssues = state.userNotes.length > 0;
    button.disabled = !ready || issueWritePending() || state.userNotesExporting || !hasIssues;
    button.textContent = state.userNotesExporting ? "导出中..." : "导出全部";
    button.title = !ready ? "请先读取 Issue" : hasIssues ? "导出全部 Issue" : "当前没有 Issue 可导出";
    button.classList.toggle("is-exporting", Boolean(state.userNotesExporting));
  });
}

async function handleUserNotesExport() {
  if (userNotesDataState() !== "ready" || state.userNotesExporting || issueWritePending()) return;
  const dataClient = window.sapdDataClient;
  if (!dataClient?.exportUserNotes) {
    window.alert("当前运行环境未提供 Issue 导出能力。");
    return;
  }
  if (!workbenchAllIssueRows().length) { state.userNotesExportStatus = { state: "idle", message: "当前没有 Issue 可导出。" }; syncUserNotesExportButton(); syncWorkbenchIssueHeaderControls(); return; }
  state.userNotesExporting = true;
  state.workbenchIssueExportStatus = null;
  state.userNotesExportStatus = { state: "running", message: "正在导出全部批注..." };
  syncUserNotesExportButton();
  syncWorkbenchIssueHeaderControls();
  try {
    const result = await dataClient.exportUserNotes();
    if (result?.ok === false) throw new Error(result.error || "导出失败");
    state.userNotesExportStatus = issueExportSuccessState(result, {
      downloaded: "全部 Issue 下载已开始",
      saved: "已导出全部 Issue 到文件下载路径",
    });
  } catch (error) {
    console.warn("用户 Issue 导出失败", error);
    state.userNotesExportStatus = { state: "error", message: `Issue 导出失败：${text(error?.message || error) || "请检查应用服务是否可用"}` };
    window.alert(`Issue 导出失败：${text(error?.message || error) || "请检查应用服务是否可用"}`);
  } finally {
    state.userNotesExporting = false;
    syncUserNotesExportButton();
    syncWorkbenchIssueHeaderControls();
  }
}

function workbenchSelectedIssueRows() {
  const selectedIds = Array.from(state.workbenchSelectedIssueIds || []).map((noteId) => text(noteId).trim()).filter(Boolean);
  if (!selectedIds.length) return [];
  const selectedIdSet = new Set(selectedIds);
  return workbenchAllIssueRows().filter((issue) => selectedIdSet.has(issue.id));
}

function workbenchIssueExportMarkdown(rows = [], title = "SAPD Wiki Issue 导出") {
  const exportedAt = new Date().toISOString();
  const body = list(rows)
    .map(
      (issue, index) => [
        `## ${index + 1}. ${issue.title || "未命名 Issue"}`,
        "",
        `- 状态：${issue.status || "-"}`,
        `- 优先级：${issue.priority || "-"}`,
        `- 所属页面：${issue.page || "-"}`,
        `- 关联对象：${issue.object || "-"}`,
        `- 更新时间：${issue.updated || "-"}`,
        "",
        issue.body || issue.summary || "",
      ].join("\n"),
    )
    .join("\n\n");
  return [`# ${title}`, "", `导出时间：${exportedAt}`, `Issue 数量：${rows.length}`, "", body || "无可导出的 Issue。", ""].join("\n");
}

function workbenchIssueExportFilename(prefix = "sapd-issues-selected") {
  const now = new Date();
  const iso = now.toISOString();
  return `${prefix}-${iso.slice(0, 4)}${iso.slice(5, 7)}${iso.slice(8, 10)}-${iso.slice(11, 13)}${iso.slice(14, 16)}${iso.slice(17, 19)}Z.md`;
}

async function handleWorkbenchIssueSelectedExport() {
  if (userNotesDataState() !== "ready" || state.workbenchIssueExporting || issueWritePending()) return;
  const rows = workbenchSelectedIssueRows();
  if (!rows.length) {
    setWorkbenchReviewWarning("请先勾选需要导出的 Issue。", true);
    syncWorkbenchIssueHeaderControls();
    return;
  }
  const dataClient = window.sapdDataClient;
  if (!dataClient?.saveMarkdownExport) {
    window.alert("当前运行环境未提供 Issue 导出能力。");
    return;
  }
  state.workbenchIssueExporting = true;
  state.userNotesExportStatus = null;
  state.workbenchIssueExportStatus = { state: "running", message: `正在导出已选 ${formatNumber(rows.length)} 条 Issue...` };
  syncWorkbenchIssueHeaderControls();
  const markdown = workbenchIssueExportMarkdown(rows, "SAPD Wiki 所选 Issue");
  try {
    const result = await dataClient.saveMarkdownExport({
      filename_prefix: "sapd-issues-selected",
      filename: workbenchIssueExportFilename(),
      content: markdown,
    });
    if (result?.ok === false) throw new Error(result.error || "导出失败");
    state.workbenchIssueExportStatus = issueExportSuccessState(result, {
      downloaded: "所选 Issue 下载已开始",
      saved: "已导出所选 Issue 到文件下载路径",
    });
  } catch (error) {
    console.warn("所选 Issue 导出失败", error);
    state.workbenchIssueExportStatus = { state: "error", message: `所选 Issue 导出失败：${text(error?.message || error) || "请检查应用服务是否可用"}` };
    window.alert(`所选 Issue 导出失败：${text(error?.message || error) || "请检查应用服务是否可用"}`);
  } finally {
    state.workbenchIssueExporting = false;
    syncWorkbenchIssueHeaderControls();
  }
}

function favoriteForTarget(targetRef) {
  return state.userFavoritesByRef.get(text(targetRef).trim()) || null;
}

function upsertFavoriteInState(favorite) {
  if (!favorite?.target_ref) return;
  const targetRef = text(favorite.target_ref).trim();
  const rows = list(state.userFavorites).filter((row) => text(row.target_ref).trim() !== targetRef);
  state.userFavorites = [favorite, ...rows];
  refreshUserFavoritesMap();
}

function removeFavoriteFromState(targetRef) {
  const normalized = text(targetRef).trim();
  state.userFavorites = list(state.userFavorites).filter((row) => text(row.target_ref).trim() !== normalized);
  refreshUserFavoritesMap();
}

function upsertNoteInState(note) {
  if (!note?.id) return;
  state.userNotesRevision += 1;
  const rows = list(state.userNotes).filter((row) => text(row.id).trim() !== text(note.id).trim());
  state.userNotes = [note, ...rows];
  refreshUserNoteRuntimeIndex();
}

function removeNoteFromState(noteId) {
  state.userNotesRevision += 1;
  const normalized = text(noteId).trim();
  state.userNotes = list(state.userNotes).filter((row) => text(row.id).trim() !== normalized);
  refreshUserNoteRuntimeIndex();
}

function annotationJumpFailureForCurrentPage() {
  const failure = state.annotationJumpFailure;
  if (!failure?.noteId) return null;
  const note = userNoteById(failure.noteId);
  if (!note || !annotationNoteMatchesCurrentPage(note, state.activeRoute)) return null;
  return failure;
}

function annotationDrawerFocusNoteId(options = {}) {
  const explicit = text(options.focusNoteId).trim();
  if (explicit) return explicit;
  const failure = annotationJumpFailureForCurrentPage();
  if (failure?.noteId) return text(failure.noteId).trim();
  const activeNoteId = text(state.activeUserNoteId).trim();
  if (activeNoteId) {
    const activeNote = userNoteById(activeNoteId);
    if (activeNote && annotationNoteMatchesCurrentPage(activeNote, state.activeRoute)) return activeNoteId;
  }
  return "";
}

function scrollAnnotationDrawerNoteIntoView(noteId, { attempts = 3 } = {}) {
  const targetNoteId = text(noteId).trim();
  if (!targetNoteId) return;
  const mount = $("userAnnotationMount");
  const panel = mount?.querySelector?.(".user-annotation-drawer.is-open .annotation-drawer-panel");
  const scroll = panel?.querySelector?.(".annotation-drawer-scroll");
  const card = Array.from(scroll?.querySelectorAll?.(".annotation-note-card[data-user-note-id]") || []).find((node) => text(node.dataset.userNoteId).trim() === targetNoteId);
  if (!scroll || !card) return;
  if (!card.open) card.open = true;
  const align = () => {
    const scrollRect = scroll.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    if (!scrollRect.height || !cardRect.height) return;
    const topGutter = 12;
    const bottomGutter = 18;
    const fullyVisible = cardRect.top >= scrollRect.top + topGutter && cardRect.bottom <= scrollRect.bottom - bottomGutter;
    if (fullyVisible) return;
    const nextTop = Math.max(0, scroll.scrollTop + cardRect.top - scrollRect.top - Math.max(topGutter, Math.round((scrollRect.height - Math.min(cardRect.height, scrollRect.height)) * 0.32)));
    scroll.scrollTo?.({ top: nextTop, behavior: "auto" });
    scroll.scrollTop = nextTop;
  };
  align();
  for (let index = 1; index < attempts; index += 1) {
    window.setTimeout(align, index * 80);
  }
}

const ANNOTATION_CAPABILITY_TAB_LABELS = {
  summary: "关系图谱",
  technical: "技术视角",
  management: "管理视角",
  standards: "标准 / 框架映射",
};

const ANNOTATION_MAINTENANCE_PAGE_LABELS = {
  "capability-directory": "安全能力清单",
  scopes: "安全能力作用域目录",
  "environment-objects": "信息化环境-对象目录",
  services: "安全技术服务清单",
  modules: "安全技术模块/措施清单",
  measures: "安全技术模块/措施清单",
  "security-works": "安全管理工作/流程清单",
  processes: "安全管理工作/流程清单",
  "application-systems": "应用系统目录",
  "work-functions": "安全职能清单",
  references: "安全职能参考",
  standards: "安全标准 / 框架",
};

const ANNOTATION_OBJECT_TYPE_LABELS = {
  page: "页面",
  capability_category: "能力分类",
  capability_domain: "能力域",
  capability: "能力",
  capability_focus: "关注点",
  field_value: "值",
  table_row: "行",
  information_environment: "信息化环境",
  environment_segment: "环境子类",
  information_object: "信息化对象",
  environment_scope_tree: "作用域",
  security_technical_service: "安全技术服务",
  security_technology_module: "安全技术模块",
  security_technical_measure: "安全技术措施",
  security_system: "安全系统",
  lifecycle_application_stage: "LC-AP 阶段",
  lifecycle_data_process: "LC-DT 数据过程",
  security_guide: "安全指南",
  security_guide_slide: "幻灯片页",
  standard_framework: "标准 / 框架",
  standard_control: "标准控制项",
};

function annotationPageLabel(route = "") {
  const normalizedRoute = canonicalAnnotationRoute(route || state.activeRoute || "/");
  const routeInfo = window.sapdComponents?.AppShell?.getRouteInfo?.(normalizedRoute) || {};
  return text(routeInfo.item?.label || routeInfo.description || normalizedRoute).trim() || "当前页面";
}

function annotationObjectTypeLabel(value = "") {
  const normalized = text(value).trim();
  return ANNOTATION_OBJECT_TYPE_LABELS[normalized] || capabilityUserObjectLabel(normalized) || normalized || "业务对象";
}

function capabilityPathLabels(targetId = "") {
  const id = text(targetId).trim();
  if (!id) return [];
  const walk = (items, trail = []) => {
    for (const item of list(items)) {
      const label = codeTitle(item, item?.id || "能力对象");
      const nextTrail = [...trail, label].filter(Boolean);
      if (text(item?.id).trim() === id) return nextTrail;
      const childTrail = walk([...list(item?.domains), ...list(item?.capabilities), ...list(item?.focuses), ...list(item?.children)], nextTrail);
      if (childTrail.length) return childTrail;
    }
    return [];
  };
  return walk(state.capability?.categories || state.capabilityWorkbench?.navigator?.tree || []);
}

function environmentObjectPathLabels(targetId = "") {
  const id = text(targetId).trim();
  if (!id) return [];
  const tree = state.environmentWorkbenchViewModel?.navigationTree || state.environmentWorkbench?.navigator?.tree || state.environmentWorkbench?.navigationTree || [];
  const walk = (items, trail = []) => {
    for (const item of list(items)) {
      const label = codeTitle(item, item?.id || "环境对象");
      const nextTrail = [...trail, label].filter(Boolean);
      if (text(item?.id).trim() === id || text(item?.code).trim() === id) return nextTrail;
      const childTrail = walk([...list(item?.children), ...list(item?.segments), ...list(item?.objects)], nextTrail);
      if (childTrail.length) return childTrail;
    }
    return [];
  };
  return walk(tree);
}

function annotationBusinessContextParts(note = {}) {
  const route = canonicalAnnotationRoute(note.page_route || state.activeRoute || "/");
  const meta = legacyAnnotationTargetMeta(note.target_ref);
  const parts = [annotationPageLabel(route)];
  if (meta?.view === "capabilities") {
    const capabilityId = decodeLegacyAnchorPart(meta.context?.[2] || "");
    const capabilityPath = capabilityPathLabels(capabilityId).slice(-2);
    parts.push(...(capabilityPath.length ? capabilityPath : ["历史能力映射"]));
    const tab = decodeLegacyAnchorPart(meta.context?.[3] || "");
    if (tab && tab !== "_") parts.push(ANNOTATION_CAPABILITY_TAB_LABELS[tab] || tab);
  } else if (meta?.view === "maintenance") {
    const maintenancePage = decodeLegacyAnchorPart(meta.context?.[2] || "");
    const framework = decodeLegacyAnchorPart(meta.context?.[4] || "");
    if (maintenancePage && maintenancePage !== "_") parts.push(ANNOTATION_MAINTENANCE_PAGE_LABELS[maintenancePage] || maintenancePage);
    if (framework && framework !== "_") parts.push(framework);
  } else if (meta?.view === "dev-lifecycle" || route === "/development-security") {
    const processId = decodeLegacyAnchorPart(meta?.context?.[2] || "");
    parts.push(processId && processId !== "_" ? processId : "LC-AP 阶段");
  } else if (meta?.view === "data-lifecycle" || route === "/data-security") {
    const processId = decodeLegacyAnchorPart(meta?.context?.[2] || "");
    parts.push(processId && processId !== "_" ? processId : "LC-DT 数据过程");
  } else if (route === "/environment-mapping") {
    const objectPath = environmentObjectPathLabels(note.object_id || note.object_code || "");
    parts.push(...(objectPath.length ? objectPath.slice(-2) : [annotationObjectTypeLabel(note.object_type)]));
  } else if (route.startsWith("/guides/")) {
    parts.push(annotationObjectTypeLabel(note.object_type || meta?.objectType || "security_guide"));
  } else {
    parts.push(annotationObjectTypeLabel(note.object_type || meta?.objectType));
  }
  return uniqueBy(parts.map((part) => text(part).trim()).filter(Boolean), (part) => part);
}

function annotationNoteContextForDrawer(note = {}) {
  const route = canonicalAnnotationRoute(note.page_route || state.activeRoute || "/");
  const meta = legacyAnnotationTargetMeta(note.target_ref);
  const objectType = text(note.object_type || meta?.objectType || annotationTargetRefObjectType(note.target_ref)).trim();
  const anchorType = normalizedAnnotationAnchorType(note.anchor_type || annotationAnchorTypeFromTargetRef(note.target_ref)) || "object";
  const pathParts = annotationBusinessContextParts(note);
  const targetLabel = text(note.object_title || note.object_code || note.page_title || note.target_ref).trim();
  const detailParts = [
    annotationObjectTypeLabel(objectType),
    anchorType === "field" ? "值级 Issue" : anchorType === "row" ? "行级 Issue" : anchorType === "page" ? "页面 Issue" : "对象 Issue",
    targetLabel,
  ].filter(Boolean);
  return {
    pageLabel: pathParts[0] || annotationPageLabel(route),
    pathLabel: pathParts.join(" / "),
    detailLabel: uniqueBy(detailParts, (part) => compactAnnotationLookupText(part)).join(" · "),
    targetLabel,
  };
}

function annotationNoteContextsForDrawer(notes = []) {
  return Object.fromEntries(list(notes).map((note) => [text(note.id).trim(), annotationNoteContextForDrawer(note)]).filter(([id]) => id));
}

function renderUserAnnotationDrawer(options = {}) {
  ensureUserFavoritesLoaded();
  ensureUserNotesLoaded();
  const mount = $("userAnnotationMount");
  const components = window.sapdComponents || {};
  if (!mount || !components.UserAnnotationDrawer?.render) return;
  const previousDrawer = mount.querySelector(".user-annotation-drawer");
  const previousOpen = previousDrawer ? previousDrawer.classList.contains("is-open") : null;
  const nextOpen = Boolean(state.userAnnotationDrawerOpen);
  const previousPanelScrollTop = options.preserveScroll ? mount.querySelector(".annotation-drawer-scroll")?.scrollTop || 0 : 0;
  const focusNoteId = annotationDrawerFocusNoteId(options);
  if (focusNoteId) state.userAnnotationExpandedNoteIds.add(focusNoteId);
  const target = state.annotationDraftTarget || state.activeUserTarget || state.activePageAnnotationTarget || currentPageAnnotationTarget();
  const pageTarget = state.annotationDraftPage || state.activePageAnnotationTarget || currentPageAnnotationTarget();
  setHtml(
    "userAnnotationMount",
    components.UserAnnotationDrawer.render({
      open: state.userAnnotationDrawerOpen,
      writing: Boolean(state.annotationDraftTarget || state.userAnnotationDraft),
      target,
      pageTarget,
      notes: state.userNotes,
      noteContexts: annotationNoteContextsForDrawer(userNotesForPageRoute(pageTarget?.code || state.activeRoute || "/")),
      favorite: favoriteForTarget(target?.targetRef),
      status: {
        ...state.userWriteStatus,
        noteDataState: userNotesDataState(),
        noteError: state.userNoteWriteError,
        savingNote: issueWritePending(),
        draftGuard: Boolean(state.pendingAnnotationAction && !state.workbenchIssueDraft),
      },
      returnToIssueId: state.workbenchIssueReturn?.noteId,
      deleteNoteId: state.userNoteDeleteId,
      draft: state.userAnnotationDraft,
      editingNoteId: state.userAnnotationEditingNoteId,
      editDraft: state.userAnnotationEditDraft,
      expandedNoteIds: Array.from(state.userAnnotationExpandedNoteIds),
      currentNoteId: focusNoteId,
      pendingTargetLabel: state.pendingAnnotationTargetLabel,
      contextMenu: state.annotationContextMenu,
      jumpFailure: annotationJumpFailureForCurrentPage(),
    }),
  );
  requestAnimationFrame(() => {
    const drawer = mount.querySelector(".user-annotation-drawer");
    if (drawer && previousOpen !== null && previousOpen !== nextOpen) {
      drawer.classList.toggle("is-open", previousOpen);
      drawer.classList.toggle("is-closing", previousOpen && !nextOpen);
      drawer.dataset.annotationTransitioning = "true";
      requestAnimationFrame(() => {
        drawer.classList.toggle("is-open", nextOpen);
        window.setTimeout(() => {
          drawer.classList.remove("is-closing");
          drawer.removeAttribute("data-annotation-transitioning");
        }, 420);
      });
    }
    if (options.preserveScroll && !focusNoteId) {
      const nextPanel = mount.querySelector(".annotation-drawer-scroll");
      if (nextPanel) nextPanel.scrollTop = previousPanelScrollTop;
    }
    if (nextOpen && focusNoteId) scrollAnnotationDrawerNoteIntoView(focusNoteId);
    scheduleAnnotationAnchorMarkers("render-drawer", { delays: [0, 80] });
  });
}

function noteFromWriteResponse(envelope, { noteId, targetRef, status } = {}) {
  const note = requireNoteResponse(envelope).note;
  const returnedId = text(note?.id).trim();
  if (!returnedId || (noteId && returnedId !== noteId) || (targetRef && note.target_ref !== targetRef)) {
    throw new Error("保存回执与原 Issue 不匹配，请重新读取清单核对。");
  }
  if (status && note.status !== status) throw new Error("状态未更新，请重试。");
  return note;
}

async function deleteVerifiedUserNote(noteId) {
  const data = requireNoteResponse(await window.sapdDataClient.deleteUserNote(noteId));
  if (data.deleted !== 1 || (data.id != null && text(data.id).trim() !== noteId)) {
    throw new Error(data.deleted === 0 ? "原 Issue 已不存在，请重新读取清单核对。" : "删除回执与原 Issue 不匹配，请重新读取清单核对。");
  }
  // Older services only report the row count. Verify the exact ID is absent.
  if (data.id == null && (await readUserNotes()).some((note) => text(note.id).trim() === noteId)) {
    throw new Error("重新读取后原 Issue 仍存在，请核对后重试。");
  }
  removeNoteFromState(noteId);
}

async function writeDrawerIssue(action, errorLabel) {
  if (state.userWriteStatus.savingNote || state.workbenchIssueSaving) return false;
  state.userWriteStatus = { ...state.userWriteStatus, savingNote: true };
  state.userNoteWriteError = "";
  renderUserAnnotationDrawer({ preserveScroll: true });
  try {
    await action();
    if (state.activeRoute === "/workbench/annotations" || state.activeRoute === "/workbench") renderWorkbench();
    if (state.activeView === "overview") renderOverview();
    return true;
  } catch (error) {
    state.userNoteWriteError = `${errorLabel}。${text(error?.message || "请稍后重试。")}`;
    return false;
  } finally {
    state.userWriteStatus = { ...state.userWriteStatus, savingNote: false };
    renderUserAnnotationDrawer({ preserveScroll: true });
  }
}

async function handleUserNoteCreate() {
  const dataClient = window.sapdDataClient;
  if (!state.annotationDraftTarget) captureNewIssueTarget(state.activeUserTarget);
  const target = state.annotationDraftTarget;
  const pageTarget = state.annotationDraftPage || state.activePageAnnotationTarget || currentPageAnnotationTarget();
  const body = text(state.userAnnotationDraft).trim();
  if (!target?.targetRef || !body || !dataClient?.createUserNote) {
    state.userNoteWriteError = !body ? "请填写 Issue 内容。" : "当前无法保存，请核对原对象和本地服务。";
    renderUserAnnotationDrawer({ preserveScroll: true });
    return false;
  }
  return writeDrawerIssue(async () => {
    let context = state.annotationDraftContext;
    if (context?.row_id && !context.object_id && pageTarget.code?.startsWith("/standards/")) {
      const release = await promiseWithTimeout(Promise.resolve().then(() => dataClient.getKnowledgeVersion?.()), 1800);
      const version = text(release?.data?.knowledge_version).trim();
      if (!version || release?.ok === false || release?.data?.ok === false) throw new Error("暂时无法核对知识版本，草稿已保留，请重试。");
      context = { ...context, knowledge_version: version };
    }
    const envelope = await dataClient.createUserNote({
      target_ref: target.targetRef,
      body,
      status: "todo",
      page_route: pageTarget.code,
      page_title: pageTarget.title,
      anchor_type: target.anchorType || (target.objectType === "page" ? "page" : "object"),
      object_type: target.objectType,
      object_title: target.title,
      tags: [target.objectLabel, pageTarget.title].filter(Boolean),
      ...(context ? { context_json: context } : {}),
    });
    const note = noteFromWriteResponse(envelope, { targetRef: target.targetRef });
    upsertNoteInState(note);
    clearNewIssueDraft();
    state.activeUserNoteId = text(note.id).trim();
    state.userAnnotationExpandedNoteIds.add(state.activeUserNoteId);
  }, "Issue 保存失败");
}

async function handleUserNoteStatus(noteId, status) {
  if (!noteId || issueWritePending()) return false;
  return writeDrawerIssue(async () => {
    const response = await window.sapdDataClient.updateUserNote(noteId, { status });
    upsertNoteInState(noteFromWriteResponse(response, { noteId, status }));
  }, "状态更新失败");
}

function handleUserNoteEditStart(noteId) {
  if (state.userAnnotationEditingNoteId === noteId) return;
  if (deferIssueNavigation(() => handleUserNoteEditStart(noteId), "编辑 Issue")) return;
  const note = userNoteById(noteId);
  if (!note) return;
  state.userAnnotationDrawerOpen = true;
  state.userAnnotationEditingNoteId = note.id;
  state.userAnnotationEditDraft = text(note.body);
  state.userAnnotationExpandedNoteIds.add(text(note.id).trim());
  renderUserAnnotationDrawer({ preserveScroll: true });
}

async function handleUserNoteEditSave(noteId) {
  const body = text(state.userAnnotationEditDraft).trim();
  if (!noteId || noteId !== state.userAnnotationEditingNoteId || !body) {
    state.userNoteWriteError = "请填写 Issue 内容。";
    renderUserAnnotationDrawer({ preserveScroll: true });
    return false;
  }
  return writeDrawerIssue(async () => {
    const response = await window.sapdDataClient.updateUserNote(noteId, { body });
    upsertNoteInState(noteFromWriteResponse(response, { noteId }));
    state.userAnnotationEditingNoteId = "";
    state.userAnnotationEditDraft = "";
  }, "Issue 修改失败");
}

function handleUserNoteEditCancel() {
  if (issueWritePending()) return;
  state.userAnnotationEditingNoteId = "";
  state.userAnnotationEditDraft = "";
  state.userNoteWriteError = "";
  renderUserAnnotationDrawer({ preserveScroll: true });
}

async function handleUserNoteDelete(noteId) {
  if (!noteId || issueWritePending() || !userNoteById(noteId)) return;
  if (state.userNoteDeleteId !== noteId) {
    state.userNoteDeleteId = noteId;
    renderUserAnnotationDrawer({ preserveScroll: true });
    return;
  }
  state.userNoteDeleteId = "";
  const deleted = await writeDrawerIssue(() => deleteVerifiedUserNote(noteId), "删除失败");
  if (!deleted) return;
  if (state.userAnnotationEditingNoteId === noteId) handleUserNoteEditCancel();
  if (state.activeUserNoteId === noteId) {
    state.activeUserNoteId = "";
    state.activeUserNoteTargetRef = "";
    state.activeUserNoteAnchorType = "";
  }
  announceAppStatus("Issue 已删除。");
}

async function handleAnnotationDraftSaveAndSwitch() {
  if (!state.pendingAnnotationAction || issueWritePending()) return;
  state.annotationSwitchSaving = true;
  let saved = false;
  try {
    if (state.workbenchIssueDraft && !await saveWorkbenchReviewInspector()) return;
    if (hasUnsavedNoteEdit() && !await handleUserNoteEditSave(state.userAnnotationEditingNoteId)) return;
    if (text(state.userAnnotationDraft).trim() && !await handleUserNoteCreate()) return;
    saved = true;
  } finally {
    state.annotationSwitchSaving = false;
    if (saved) runPendingAnnotationAction();
    else if (state.workbenchIssueDraft) renderWorkbench();
    else {
      state.userAnnotationDrawerOpen = true;
      renderUserAnnotationDrawer({ preserveScroll: true });
    }
  }
}

function handleAnnotationDraftDiscardAndSwitch() {
  runPendingAnnotationAction();
}

function handleAnnotationDraftCancelSwitch() {
  if (issueWritePending()) return;
  state.pendingAnnotationAction = null;
  state.pendingAnnotationTargetLabel = "";
  state.userWriteStatus = { ...state.userWriteStatus, draftGuard: false };
  if (state.workbenchIssueDraft) {
    renderWorkbench();
    activeWorkbenchReviewPage()?.querySelector('[data-review-field="body"]')?.focus({ preventScroll: true });
  } else {
    state.userAnnotationDrawerOpen = true;
    renderUserAnnotationDrawer({ preserveScroll: true });
    const selector = hasUnsavedNoteEdit() ? "[data-user-note-edit-draft]" : "[data-user-note-draft]";
    document.querySelector(selector)?.focus({ preventScroll: true });
  }
}

function mergeSharedLookups(payload) {
  const serviceModuleIndex = list(state.sharedLookups?.service_module_index);
  if (!serviceModuleIndex.length || list(payload?.service_module_index).length) return payload;
  return {
    ...(payload || {}),
    stats: {
      ...(payload?.stats || {}),
      service_module_index: serviceModuleIndex.length,
    },
    service_module_index: serviceModuleIndex,
  };
}

const MAINTENANCE_PAGE_LOAD_CONTRACT = {
  "capability-directory": {
    requiredPackages: ["capability"],
    requiredSections: [],
    supplementalPackages: [],
    supplementalSections: [],
  },
  scopes: {
    requiredPackages: [],
    requiredSections: ["scopes"],
    supplementalPackages: [],
    supplementalSections: ["services"],
  },
  "environment-objects": {
    requiredPackages: ["environmentWorkbench"],
    requiredSections: [],
    supplementalPackages: [],
    supplementalSections: [],
  },
  services: {
    requiredPackages: [],
    requiredSections: ["services"],
    supplementalPackages: ["capability", "environmentWorkbench"],
    supplementalSections: ["scopes", "modules", "measures"],
  },
  modules: {
    requiredPackages: ["sharedLookups"],
    requiredSections: ["modules"],
    supplementalPackages: ["environmentWorkbench"],
    supplementalSections: ["services", "scopes"],
  },
  measures: {
    requiredPackages: [],
    requiredSections: ["measures"],
    supplementalPackages: ["environmentWorkbench"],
    supplementalSections: ["services", "scopes"],
  },
  "security-works": {
    requiredPackages: [],
    requiredSections: ["security-works"],
    supplementalPackages: ["capability"],
    supplementalSections: [],
  },
  processes: {
    requiredPackages: [],
    requiredSections: ["processes"],
    supplementalPackages: [],
    supplementalSections: [],
  },
  "work-functions": {
    requiredPackages: [],
    requiredSections: ["work-functions"],
    supplementalPackages: [],
    supplementalSections: ["references", "processes"],
  },
  references: {
    requiredPackages: [],
    requiredSections: ["references"],
    supplementalPackages: [],
    supplementalSections: ["work-functions", "processes"],
  },
  "application-systems": {
    requiredPackages: ["lifecycle"],
    requiredSections: [],
    supplementalPackages: [],
    supplementalSections: [],
  },
  "lcap-references": {
    requiredPackages: ["lifecycle"],
    requiredSections: [],
    supplementalPackages: [],
    supplementalSections: [],
  },
};

function maintenanceLoadContractForPage(page) {
  const contract =
    MAINTENANCE_PAGE_LOAD_CONTRACT[page] || {
      requiredPackages: [],
      requiredSections: [],
      supplementalPackages: [],
      supplementalSections: [],
    };
  if (
    page === "environment-objects"
    && window.sapdDataClient?.isEnvironmentMasterDictionaryEnabled?.()
  ) {
    return {
      ...contract,
      requiredPackages: ["environmentDictionary", "environmentWorkbench"],
    };
  }
  return contract;
}

function maintenanceSectionForPage(page) {
  const contract = maintenanceLoadContractForPage(page);
  return list(contract.requiredSections)[0] || "";
}

function maintenanceSectionsForPage(page) {
  return list(maintenanceLoadContractForPage(page).requiredSections);
}

function maintenancePackagesForPage(page) {
  return list(maintenanceLoadContractForPage(page).requiredPackages);
}

function supplementalMaintenanceSectionsForPage(page) {
  return list(maintenanceLoadContractForPage(page).supplementalSections);
}

function supplementalMaintenancePackagesForPage(page) {
  return list(maintenanceLoadContractForPage(page).supplementalPackages);
}

function maintenanceRenderSectionsForPage(page) {
  const contract = maintenanceLoadContractForPage(page);
  return uniqueBy([...list(contract.requiredSections), ...list(contract.supplementalSections)], (sectionId) => sectionId);
}

function maintenanceRenderPackagesForPage(page) {
  const contract = maintenanceLoadContractForPage(page);
  return uniqueBy([...list(contract.requiredPackages), ...list(contract.supplementalPackages)], (packageName) => packageName);
}

const MAINTENANCE_SECTION_FIELDS = {
  scopes: ["scope_types"],
  "security-works": ["security_works"],
  services: ["security_technical_services"],
  modules: ["security_technology_modules"],
  measures: ["security_technical_measures"],
  processes: ["security_processes"],
  "work-functions": ["work_function_layers"],
  references: ["gbt_42446_references", "gartner_roles"],
};

const MAINTENANCE_SPLIT_FIELDS = uniqueBy(Object.values(MAINTENANCE_SECTION_FIELDS).flat(), (field) => field);

function maintenanceSectionRecordCount(sectionId, payload = state.maintenanceKnowledge) {
  return list(MAINTENANCE_SECTION_FIELDS[sectionId]).reduce((sum, field) => sum + list(payload?.[field]).length, 0);
}

function expectedMaintenanceSectionCount(sectionId) {
  const counts = state.maintenanceIndex?.section_counts || state.maintenanceKnowledge?.section_counts || {};
  return Number(counts[sectionId]) || 0;
}

function isMaintenanceSectionReady(sectionId) {
  if (!sectionId) return true;
  if (maintenanceSectionRecordCount(sectionId) > 0) return true;
  if (!state.loadedMaintenanceSections.has(sectionId)) return false;
  if (expectedMaintenanceSectionCount(sectionId) <= 0) return true;
  if (state.maintenanceSectionStaleReloads.has(sectionId)) return true;
  state.maintenanceSectionStaleReloads.add(sectionId);
  state.loadedMaintenanceSections.delete(sectionId);
  return false;
}

function mergeMaintenanceSectionPayload(payload) {
  if (!payload) return;
  const sectionFields = new Set(MAINTENANCE_SECTION_FIELDS[payload.section_id] || []);
  const scopedPayload = { ...payload };
  MAINTENANCE_SPLIT_FIELDS.forEach((field) => {
    if (!sectionFields.has(field) && list(payload[field]).length === 0 && list(state.maintenanceKnowledge?.[field]).length > 0) {
      scopedPayload[field] = state.maintenanceKnowledge[field];
    }
  });
  if (payload.section_id && maintenanceSectionRecordCount(payload.section_id, payload) > 0) {
    state.maintenanceSectionStaleReloads.delete(payload.section_id);
  }
  state.maintenanceKnowledge = {
    generated_at: scopedPayload.generated_at || state.maintenanceKnowledge?.generated_at || state.maintenanceIndex?.generated_at || null,
    data_state: scopedPayload.data_state || state.maintenanceKnowledge?.data_state || state.maintenanceIndex?.data_state || "ready",
    ...(state.maintenanceKnowledge || {}),
    ...scopedPayload,
    stats: {
      ...(state.maintenanceIndex?.stats || {}),
      ...(state.maintenanceKnowledge?.stats || {}),
      ...(scopedPayload.stats || {}),
    },
    section_counts: {
      ...(state.maintenanceIndex?.section_counts || {}),
      ...(state.maintenanceKnowledge?.section_counts || {}),
      ...(scopedPayload.section_counts || {}),
    },
    source_evidence_by_id: {
      ...(state.maintenanceKnowledge?.source_evidence_by_id || {}),
      ...(scopedPayload.source_evidence_by_id || {}),
    },
    maintenance_index: state.maintenanceIndex || scopedPayload.maintenance_index || state.maintenanceKnowledge?.maintenance_index || null,
  };
}

function resolveMaintenanceSectionId(section) {
  return MAINTENANCE_SECTION_FIELDS[section] ? section : maintenanceSectionForPage(section);
}

// The route index can arrive before the table and its relationships. Resolve
// the destination only after those same page loads and their queued repaint.
async function awaitMaintenanceRows(page) {
  const framework = state.activeStandardFramework;
  const table = state.activeStandardTableId;
  const sections = maintenanceRenderSectionsForPage(page);
  sections.filter((id) => !isMaintenanceSectionReady(id)).forEach(ensureMaintenanceSectionLoaded);
  await Promise.all([
    ...sections.map((id) => state.maintenanceSectionLoads.get(id)),
    ...maintenanceRenderPackagesForPage(page).map(loadDataPackage),
    loadDataPackage(page === "standards" ? "standards" : "maintenanceIndex"),
  ]);
  if (page === "standards") {
    await state.standardFrameworkLoads.get(framework);
    await state.standardFrameworkLoads.get(`${framework}:${table}`);
  }
  await new Promise((resolve) => requestAnimationFrame(resolve));
}

let serviceRefreshQueued = false;

function refreshMaintenanceAfterLoad() {
  if (state.activeMaintenancePage !== "services" || !$("sourceList")?.querySelector(".technical-service-maintenance-table")) {
    return renderMaintenance({ preserveTableScroll: Boolean($("sourceList")?.querySelector(".maintenance-table-scroll")) });
  }
  if (serviceRefreshQueued) return;
  serviceRefreshQueued = true;
  const route = state.activeRoute;
  requestAnimationFrame(function refresh() {
    serviceRefreshQueued = false;
    if (state.activeView !== "maintenance" || state.activeRoute !== route || state.activeMaintenancePage !== "services") return;
    // Supplemental tables must not replace a button between press and click.
    if (document.querySelector("#maintenanceWorkspace :active")) return refreshMaintenanceAfterLoad();
    const detail = state.maintenanceDetail;
    const keep = detail?.route === route && detail.id === state.selectedMaintenanceId;
    renderMaintenance({ preserveTableScroll: true, previousDetail: keep ? detail : null, detailId: keep ? detail.id : null });
  });
}

function ensureMaintenanceSectionLoaded(section) {
  const sectionId = resolveMaintenanceSectionId(section);
  if (!sectionId || state.loadedMaintenanceSections.has(sectionId)) return false;
  if (state.maintenanceSectionLoads.has(sectionId)) return true;
  const dataClient = window.sapdDataClient;
  if (!dataClient?.getMaintenanceSection) return false;
  const loadPromise = dataClient
    .getMaintenanceSection(sectionId)
    .then((envelope) => {
      mergeMaintenanceSectionPayload(envelope?.data);
      state.loadedMaintenanceSections.add(sectionId);
      state.maintenanceSectionLoads.delete(sectionId);
      if (state.activeView === "maintenance" && maintenanceRenderSectionsForPage(state.activeMaintenancePage).includes(sectionId)) refreshMaintenanceAfterLoad();
    })
    .catch((error) => {
      console.warn(`知识库字典分片加载失败：${sectionId}`, error);
      state.maintenanceSectionLoads.delete(sectionId);
    });
  state.maintenanceSectionLoads.set(sectionId, loadPromise);
  return true;
}

function ensureMaintenancePackageLoaded(packageName) {
  if (!packageName || state.loadedPackages.has(packageName)) return false;
  const routeAtStart = state.activeRoute;
  const load = loadDataPackage(packageName);
  load.then(() => {
    if (
      state.activeRoute === routeAtStart &&
      state.activeView === "maintenance" &&
      maintenanceRenderPackagesForPage(state.activeMaintenancePage).includes(packageName)
    ) {
      refreshMaintenanceAfterLoad();
    }
  });
  return true;
}

function ensureSupplementalMaintenanceSectionsLoaded(page) {
  supplementalMaintenanceSectionsForPage(page).forEach((sectionId) => ensureMaintenanceSectionLoaded(sectionId));
  supplementalMaintenancePackagesForPage(page).forEach((packageName) => ensureMaintenancePackageLoaded(packageName));
}

function environmentManagementForMaintenance(viewModels) {
  if (!state.environmentWorkbench || state.environmentWorkbench.__data_state === "missing_file") return {};
  const environmentWorkbenchViewModel = viewModels?.buildEnvironmentWorkbenchViewModel?.({ workbench: state.environmentWorkbench });
  const environmentManagement = viewModels?.buildEnvironmentManagementFromWorkbench?.(environmentWorkbenchViewModel) || {};
  return {
    environment_scope_tree: list(environmentManagement.environment_scope_tree),
  };
}

function maintenanceManagementForViewModel(viewModels) {
  const base = mergeSharedLookups(state.maintenanceKnowledge || { ...(state.maintenanceIndex || {}), maintenance_index: state.maintenanceIndex });
  const environmentManagement = environmentManagementForMaintenance(viewModels);
  if (!list(environmentManagement.environment_scope_tree).length) return base;
  return {
    ...base,
    environment_scope_tree: environmentManagement.environment_scope_tree,
  };
}

const STANDARD_TABLE_PREFETCH_MAX_ROWS = 200;

function standardFrameworkIndexById(frameworkId) {
  return list(state.standards?.frameworks).find((framework) => framework.id === frameworkId) || null;
}

function loadedStandardFramework(frameworkId) {
  return state.standards?.loadedFrameworks?.[frameworkId] || null;
}

function standardTablesForFramework(framework) {
  if (list(framework?.tabs).length) return list(framework.tabs);
  if (!framework) return [];
  return [
    {
      id: framework.id || "standard",
      title: framework.title || "标准/框架",
      columns: list(framework.columns),
      rows: list(framework.rows),
      totalRows: Number(framework.totalRows) || list(framework.rows).length,
      dataPath: framework.dataPath || "",
      loaded: Boolean(list(framework.rows).length),
    },
  ];
}

function standardTableHasRows(table) {
  return list(table?.rows).length > 0;
}

function activeStandardTableIdForFramework(framework) {
  const tables = standardTablesForFramework(framework);
  if (!tables.length) return state.activeStandardTableId || "";
  if (state.activeStandardTableId) return state.activeStandardTableId;
  if (state.selectedMaintenanceId && tables.length > 1) return "";
  return tables[0].id || "";
}

function standardTableById(framework, tableId) {
  return standardTablesForFramework(framework).find((table) => table.id === tableId) || null;
}

function mergeLoadedStandardFrameworkTable(frameworkId, loadedTable) {
  if (!frameworkId || !loadedTable) return;
  const current = loadedStandardFramework(frameworkId) || standardFrameworkIndexById(frameworkId) || {};
  const tables = standardTablesForFramework(current);
  const nextTabs = list(current.tabs).length
    ? tables.map((table) => (table.id === loadedTable.id ? { ...table, ...loadedTable, loaded: true } : table))
    : list(current.tabs);
  const nextFramework = list(current.tabs).length
    ? { ...current, tabs: nextTabs, loaded: true }
    : { ...current, ...loadedTable, loaded: true };
  state.standards = {
    ...(state.standards || {}),
    loadedFrameworks: {
      ...(state.standards?.loadedFrameworks || {}),
      [frameworkId]: nextFramework,
    },
  };
}

function standardFrameworkLoadError(key) {
  return state.standardFrameworkLoadErrors.get(key) || "";
}

function setStandardFrameworkLoadError(key, error) {
  if (!key) return;
  const message = error?.message || String(error || "标准 / 框架数据加载失败");
  state.standardFrameworkLoadErrors.set(key, message);
}

function clearStandardFrameworkLoadError(key) {
  if (!key) return;
  state.standardFrameworkLoadErrors.delete(key);
}

function ensureStandardFrameworkTableLoaded(frameworkId, tableId) {
  const framework = loadedStandardFramework(frameworkId);
  const table = standardTableById(framework, tableId);
  if (!framework || !table || standardTableHasRows(table) || !table.dataPath) return false;
  const loadKey = `${frameworkId}:${tableId}`;
  if (state.standardFrameworkLoads.has(loadKey)) return true;
  const dataClient = window.sapdDataClient;
  if (!dataClient?.getStandardFrameworkTable) return false;
  const loadPromise = dataClient
    .getStandardFrameworkTable(frameworkId, tableId)
    .then((envelope) => {
      clearStandardFrameworkLoadError(loadKey);
      mergeLoadedStandardFrameworkTable(frameworkId, envelope?.data || table);
    })
    .catch((error) => {
      console.warn(`标准 / 框架表格加载失败：${loadKey}`, error);
      setStandardFrameworkLoadError(loadKey, error);
    })
    .finally(() => {
      state.standardFrameworkLoads.delete(loadKey);
      if (state.activeMaintenancePage === "standards" && state.activeStandardFramework === frameworkId && state.activeStandardTableId === tableId) {
        renderMaintenance();
      }
    });
  state.standardFrameworkLoads.set(loadKey, loadPromise);
  return true;
}

function ensureSupplementalStandardTablesLoaded(frameworkId) {
  const framework = loadedStandardFramework(frameworkId);
  if (!framework) return;
  for (const table of standardTablesForFramework(framework)) {
    if (table.id === state.activeStandardTableId) continue;
    const shouldPrefetch = Number(table.totalRows) > 0 && Number(table.totalRows) <= STANDARD_TABLE_PREFETCH_MAX_ROWS;
    if (shouldPrefetch) ensureStandardFrameworkTableLoaded(frameworkId, table.id);
  }
}

function ensureRoutePackages({ rerender = true } = {}) {
  const routeAtStart = state.activeRoute;
  const packages = routePackagesForCurrentState().filter((name) => !state.loadedPackages.has(name));
  if (!packages.length) return Promise.resolve();
  return Promise.all(packages.map(loadDataPackage)).then(() => {
    if (rerender && state.activeRoute === routeAtStart) {
      renderActiveView();
      setupResizableWorkspaces();
      updateApplicationShellChrome();
    }
  });
}

function scheduleOverviewWarmup() {
  const warmup = () => {
    if (state.activeView !== "overview") return;
    Promise.all(["analyticsSummary"].map(loadDataPackage)).then(() => {
      if (state.activeView === "overview") renderOverview();
    });
  };
  if (window.requestIdleCallback) window.requestIdleCallback(warmup, { timeout: 4000 });
  else window.setTimeout(warmup, 2500);
}

function capabilityFocusByCode(capabilityTree) {
  const rows = {};
  for (const category of list(capabilityTree?.categories)) {
    for (const domain of list(category.domains)) {
      for (const capability of list(domain.capabilities)) {
        for (const focus of list(capability.focuses)) {
          if (!focus?.code) continue;
          rows[focus.code] = {
            code: focus.code,
            title: titleOf(focus, focus.code),
            description: text(focus.description),
            capabilityCode: text(capability.code),
            capability: titleOf(capability, ""),
            domainCode: text(domain.code),
            domain: titleOf(domain, ""),
            categoryCode: text(category.code),
            category: titleOf(category, ""),
          };
        }
      }
    }
  }
  return rows;
}

function setHtml(id, html) {
  const element = $(id);
  if (!element) return;
  const network = id === "detail" ? window.sapdComponents?.CapabilityNetwork : null;
  network?.dispose?.(element);
  element.innerHTML = html;
  network?.mount?.(element, shellDashboard.focusRestore?.network);
}

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = text(value);
}

function loadScriptOnce(src, isReady) {
  if (isReady?.()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      existing.addEventListener("load", resolve, { once: true });
      existing.addEventListener("error", reject, { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = reject;
    document.body.appendChild(script);
  });
}

function emptyState(title, body = "请选择要查看的对象") {
  return `<div class="detail-empty"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(body)}</span></div>`;
}

function runtimeStateHtml(runtimeState, options = {}) {
  const component = window.sapdComponents?.RuntimeState;
  if (component?.render) return component.render({ state: runtimeState, ...options });
  return emptyState(options.title || "当前内容暂不可用", options.message || "请稍后重试。");
}

function packageDataForRuntimeState(name) {
  if (name === "capability") return state.capability;
  if (name === "capabilityInitial") return state.capabilityInitial;
  if (name === "environmentDictionary") return state.environmentDictionary;
  if (name === "environmentWorkbench") return state.environmentWorkbench;
  if (name === "maintenanceIndex") return state.maintenanceIndex;
  if (name === "maintenanceKnowledge") return state.maintenanceKnowledge;
  if (name === "sharedLookups") return state.sharedLookups;
  if (name === "standards") return state.standards;
  if (name === "lifecycle") return state.lifecycle;
  if (name === "lifecycleWorkbench") return state.lifecycleWorkbench;
  if (name === "content") return state.content;
  return null;
}

function runtimeStateForPackage(name, { hasData = null } = {}) {
  const data = packageDataForRuntimeState(name);
  const dataState = data?.__data_state || data?.data_state || data?.dataState || data?.meta?.dataState || "";
  const loading = state.packageLoads.has(name) || (!state.loadedPackages.has(name) && !state.packageLoadErrors.has(name));
  return (
    window.sapdComponents?.RuntimeState?.resolveState({
      loading,
      error: state.packageLoadErrors.get(name) || null,
      dataState,
      hasData,
    }) || (loading ? "loading" : "ready")
  );
}

function runtimePackageStateHtml(name, options = {}) {
  const runtimeState = runtimeStateForPackage(name, options);
  const action = ["error", "missing_file"].includes(runtimeState)
    ? { scope: "package", key: name, label: runtimeState === "missing_file" ? "重新检查" : "重新加载" }
    : null;
  return runtimeStateHtml(runtimeState, { ...options, action });
}

function pillList(items, empty = "暂无") {
  const rows = list(items).filter(Boolean);
  if (!rows.length) return `<span class="empty-inline">${escapeHtml(empty)}</span>`;
  return rows.map((item) => `<span class="stakeholder-pill">${escapeHtml(titleOf(item))}</span>`).join("");
}

function flattenCapabilities() {
  const rows = [];
  for (const category of list(state.capability?.categories)) {
    rows.push({ level: "分类", item: category });
    for (const domain of list(category.domains)) {
      rows.push({ level: "L1", item: domain });
      for (const capability of list(domain.capabilities)) {
        rows.push({ level: "L2", item: capability });
        for (const focus of list(capability.focuses)) rows.push({ level: "关注点", item: focus });
      }
    }
  }
  return rows;
}

function focusRows() {
  return flattenCapabilities().filter((row) => row.item.type === "capability_focus");
}

function uniqueBy(items, keyFn) {
  const seen = new Set();
  return list(items).filter((item) => {
    const key = keyFn(item);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function compactChips(items, empty = "暂无", limit = 3) {
  const rows = uniqueBy(list(items).filter(Boolean), (item) => (typeof item === "string" ? item : item.id || item.code || item.title || item.name));
  if (!rows.length) return `<span class="empty-inline">${escapeHtml(empty)}</span>`;
  const visible = rows.slice(0, limit);
  const more = rows.length - visible.length;
  return `${visible
    .map((item) => {
      const label = titleOf(item);
      return `<span class="relation-chip"${annotationValueAttrsForHtml(label)}>${escapeHtml(label)}</span>`;
    })
    .join("")}${more > 0 ? `<span class="relation-chip muted">+${more}</span>` : ""}`;
}

function slideImagePath(row, slideNumber) {
  const numberText = String(slideNumber).padStart(3, "0");
  return text(row?.slide_path_pattern || "").replace("{n}", numberText);
}

function contentSlides(row) {
  const guidePackage = state.guidePackages?.[row?.guide_id] || null;
  const packageSlides = guidePackage?.slides || null;
  if (packageSlides?.path_pattern && packageSlides?.count) {
    const slideWidth = Number(packageSlides.width || row?.slide_width || 16);
    const slideHeight = Number(packageSlides.height || row?.slide_height || 9);
    return Array.from({ length: Number(packageSlides.count) }, (_, index) => ({
      pageNumber: index + 1,
      title: `第 ${index + 1} 页`,
      image: text(packageSlides.path_pattern).replace("{n}", String(index + 1).padStart(3, "0")),
      width: slideWidth,
      height: slideHeight,
    }));
  }
  const explicitSlides = list(row?.slides);
  if (explicitSlides.length) {
    return explicitSlides.map((slide, index) => ({
      pageNumber: Number(slide.pageNumber || slide.slide_number || index + 1),
      title: text(slide.title || `第 ${index + 1} 页`),
      image: text(slide.image || slide.preview_path || slide.path),
      width: Number(slide.width || row?.slide_width || 16),
      height: Number(slide.height || row?.slide_height || 9),
    }));
  }
  const count = Number(row?.slide_count || 0);
  if (!count || !row?.slide_path_pattern) return [];
  const slideWidth = Number(row?.slide_width || 16);
  const slideHeight = Number(row?.slide_height || 9);
  return Array.from({ length: count }, (_, index) => ({
    pageNumber: index + 1,
    title: `第 ${index + 1} 页`,
    image: slideImagePath(row, index + 1),
    width: slideWidth,
    height: slideHeight,
  }));
}

function clampSlideIndex(slides) {
  const count = slides.length;
  if (!count) return 0;
  const index = Number(state.selectedContentSlideIndex || 0);
  if (Number.isNaN(index)) return 0;
  return Math.max(0, Math.min(index, count - 1));
}

let contentSlideImageRequestToken = 0;
const contentSlideImageCache = new Map();
const CONTENT_SLIDE_IMAGE_CACHE_LIMIT = 5;

function preloadContentSlideImage(slide) {
  const src = text(slide?.image).trim();
  if (!src) return Promise.resolve(null);
  if (contentSlideImageCache.has(src)) return contentSlideImageCache.get(src);
  const request = new Promise((resolve) => {
    const image = new Image();
    image.loading = "eager";
    image.decoding = "async";
    image.alt = text(slide?.title);
    const finish = () => resolve(image.naturalWidth > 0 ? image : null);
    image.addEventListener("load", async () => {
      try {
        await image.decode?.();
      } catch {
        // A completed image is still safe to present when decode() is unavailable or rejects.
      }
      finish();
    }, { once: true });
    image.addEventListener("error", finish, { once: true });
    image.src = src;
    if (image.complete) finish();
  });
  contentSlideImageCache.set(src, request);
  request.then((image) => {
    if (!image && contentSlideImageCache.get(src) === request) contentSlideImageCache.delete(src);
  });
  while (contentSlideImageCache.size > CONTENT_SLIDE_IMAGE_CACHE_LIMIT) {
    contentSlideImageCache.delete(contentSlideImageCache.keys().next().value);
  }
  return request;
}

function warmAdjacentContentSlides(slides, activeIndex) {
  [activeIndex - 1, activeIndex + 1]
    .filter((index) => index >= 0 && index < slides.length)
    .forEach((index) => preloadContentSlideImage(slides[index]));
}

function updateContentSlideChrome(row, slides, nextIndex, scrollMode) {
  const player = document.querySelector(".guide-slide-player");
  const stage = player?.querySelector(".guide-slide-stage");
  if (!player || !stage || player.dataset.guideId !== text(row?.id)) return null;
  const slide = slides[nextIndex];
  const target = contentSlideUserTarget(row, slide, nextIndex);
  const slideWidth = Math.max(1, Number(slide.width || row?.slide_width || 16));
  const slideHeight = Math.max(1, Number(slide.height || row?.slide_height || 9));
  stage.setAttribute("aria-label", `${row.title || "指南"}第 ${slide.pageNumber} 页`);
  stage.style.setProperty("--guide-slide-aspect", `${slideWidth} / ${slideHeight}`);
  stage.style.setProperty("--guide-slide-ratio", (slideWidth / slideHeight).toFixed(6));
  applyAnnotationTargetDataset(stage, target, { title: target?.title });
  player.querySelector(".guide-slide-page").textContent = `第 ${slide.pageNumber} / ${slides.length} 页`;
  const previous = player.querySelector('[data-content-slide-step="-1"]');
  const next = player.querySelector('[data-content-slide-step="1"]');
  if (previous) previous.disabled = nextIndex <= 0;
  if (next) next.disabled = nextIndex >= slides.length - 1;

  const rail = $("contentNavList");
  rail?.querySelectorAll("[data-content-slide-index]").forEach((thumb) => {
    thumb.classList.toggle("active", Number(thumb.dataset.contentSlideIndex) === nextIndex);
  });
  requestAnimationFrame(() => {
    if (!rail) return;
    if (scrollMode === "active") {
      rail.querySelector(".guide-thumb.active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  });
  setCurrentAnnotationTarget(target, { pageTitle: row.title });
  return stage;
}

function showGuideImageFailure(stage) {
  if (!stage?.isConnected) return;
  stage.innerHTML = '<div class="runtime-state" role="alert">本页图片加载失败。<button type="button" data-guide-image-retry>重新加载</button></div>';
}

function selectContentSlide(nextIndex, scrollMode = "active") {
  if (deferIssueNavigation(() => selectContentSlide(nextIndex, scrollMode), "其他幻灯片")) return;
  const selected = contentRows().find((row) => row.id === state.selectedContentId);
  const slides = contentSlides(selected);
  if (!slides.length) return;
  const clampedIndex = Math.max(0, Math.min(Number(nextIndex) || 0, slides.length - 1));
  state.selectedContentSlideIndex = clampedIndex;
  state.contentSlideScrollMode = scrollMode;
  const stage = updateContentSlideChrome(selected, slides, clampedIndex, scrollMode);
  if (!stage) {
    renderContent();
    return;
  }

  const requestToken = ++contentSlideImageRequestToken;
  stage.textContent = "正在加载本页图片…";
  preloadContentSlideImage(slides[clampedIndex]).then((loadedImage) => {
    if (
      requestToken !== contentSlideImageRequestToken ||
      state.selectedContentId !== selected.id ||
      clampSlideIndex(slides) !== clampedIndex
    ) return;
    if (loadedImage?.naturalWidth > 0) {
      loadedImage.alt = text(slides[clampedIndex].title);
      stage.replaceChildren(loadedImage);
    } else {
      showGuideImageFailure(stage);
    }
    warmAdjacentContentSlides(slides, clampedIndex);
  });
}

function changeContentSlide(delta, scrollMode = "active") {
  const selected = contentRows().find((row) => row.id === state.selectedContentId);
  const slides = contentSlides(selected);
  if (!slides.length) return;
  selectContentSlide(clampSlideIndex(slides) + delta, scrollMode);
}

function activateContentSlideStep(slideStep, event = null) {
  if (!slideStep) return false;
  event?.preventDefault?.();
  event?.stopPropagation?.();
  if (slideStep.disabled || slideStep.getAttribute("aria-disabled") === "true") return true;
  slideStep.blur?.();
  changeContentSlide(Number(slideStep.dataset.contentSlideStep || 0), "active");
  scheduleWorkspaceStatePersist();
  return true;
}

function activateContentSlideThumb(slideThumb, event = null) { if (!slideThumb) return false; event?.preventDefault?.(); event?.stopPropagation?.(); const nextIndex = Number(slideThumb.dataset.contentSlideIndex || 0); if (!Number.isFinite(nextIndex)) return true; selectContentSlide(nextIndex, "preserve"); scheduleWorkspaceStatePersist(); return true; }

function scaledDrawioSize(size = DRAWIO_LEGEND_DEFAULT_SIZE, maxWidth = 96, maxHeight = 58) {
  const width = Number(size[0]) || DRAWIO_LEGEND_DEFAULT_SIZE[0];
  const height = Number(size[1]) || DRAWIO_LEGEND_DEFAULT_SIZE[1];
  const scale = Math.min(maxWidth / width, maxHeight / height);
  return {
    width: Math.round(width * scale * 100) / 100,
    height: Math.round(height * scale * 100) / 100,
  };
}

function splitIconEnglishTitle(value) {
  const words = text(value)
    .replace(" 图标", "")
    .split(/\s+|\/+/)
    .map((word) => word.trim())
    .filter(Boolean);
  if (!words.length) return [];
  if (words.length <= 2) return [words.join(" ")];
  return [words.slice(0, 2).join(" "), words.slice(2).join(" ")].filter(Boolean);
}

function splitIconChineseTitle(value) {
  const title = text(value).replace(/\s+/g, " ").trim();
  if (title.includes(" / ")) return title.split(" / ").map((part, index, rows) => (index < rows.length - 1 ? `${part} /` : part));
  if (title.length <= 7) return [title];
  return [title.slice(0, 7), title.slice(7)].filter(Boolean);
}

function estimatedSvgTextWidth(line, size) {
  return Array.from(text(line)).reduce((total, char) => {
    const code = char.codePointAt(0) || 0;
    if (code > 255) return total + size * 0.95;
    if (char === " ") return total + size * 0.34;
    return total + size * 0.56;
  }, 0);
}

function renderSvgTextLines(lines, x, y, options = {}) {
  const size = Number(options.size || 10);
  const weight = Number(options.weight || 700);
  const lineHeight = Number(options.lineHeight || size + 2);
  const anchor = options.anchor || "middle";
  return list(lines)
    .map((line, index) => {
      const maxWidth = Number(options.maxWidth || 0);
      const textLength = maxWidth && estimatedSvgTextWidth(line, size) > maxWidth ? ` textLength="${maxWidth}" lengthAdjust="spacingAndGlyphs"` : "";
      return `<text x="${x}" y="${y + index * lineHeight}" text-anchor="${anchor}" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI','Microsoft YaHei',sans-serif" font-size="${size}" font-weight="${weight}" fill="${escapeHtml(options.fill || "#344054")}"${textLength}>${escapeHtml(line)}</text>`;
    })
    .join("");
}

function renderArchimateCornerIcon(type, width, height, options = {}) {
  const x = Math.max(0, width - 20);
  const y = Math.max(0, Math.min(8, height * 0.1));
  const stroke = escapeHtml(options.stroke || "#111827");
  const rawFill = options.fill || "none";
  const fill = rawFill === "none" ? "none" : escapeHtml(rawFill);
  const blackFill = stroke;
  const outline = `fill="${fill}" stroke="${stroke}" stroke-width="1" stroke-miterlimit="10"`;
  const noFill = `fill="none" stroke="${stroke}" stroke-width="1" stroke-miterlimit="10"`;
  const group = (content, dx = 0, dy = 0) => `<g transform="translate(${x + dx} ${y + dy})">${content}</g>`;

  if (type === "location") {
    return group(`<path d="M4.5 0 C2.56 0 0 1.51 0 4.5 C0 6.11 0.7 7.17 1.37 8.23 C2.61 10.18 3.85 11.99 4.5 15 C5.15 11.99 6.39 10.18 7.63 8.23 C8.3 7.17 9 6.11 9 4.5 C9 1.51 6.44 0 4.5 0 Z" ${outline}/>`, 3, 0);
  }
  if (type === "network") {
    return group(`
      <path d="M3.75 2.2 L10.5 2.2 L6.75 8.8 L0 8.8 Z" ${noFill}/>
      <ellipse cx="3.75" cy="2.2" rx="2.25" ry="2.2" fill="${blackFill}" stroke="none"/>
      <ellipse cx="10.5" cy="2.2" rx="2.25" ry="2.2" fill="${blackFill}" stroke="none"/>
      <ellipse cx="0" cy="8.8" rx="2.25" ry="2.2" fill="${blackFill}" stroke="none"/>
      <ellipse cx="6.75" cy="8.8" rx="2.25" ry="2.2" fill="${blackFill}" stroke="none"/>
    `, 2.25, 2.2);
  }
  if (type === "device") {
    return group(`<rect x="0" y="0" width="15" height="13.2" rx="1.5" ry="1.5" ${outline}/><path d="M1.5 13.2 L0 15 L15 15 L13.5 13.2" ${outline}/>`);
  }
  if (type === "system-software") {
    return group(`<ellipse cx="9.75" cy="5.25" rx="5.25" ry="5.25" ${outline}/><ellipse cx="7.35" cy="7.35" rx="7.35" ry="7.35" ${outline}/>`);
  }
  if (type === "component" || type === "artifact") {
    return group(`<rect x="4.25" y="0" width="9.75" height="15" ${outline}/><rect x="1" y="3.75" width="6.5" height="2.25" ${outline}/><rect x="1" y="9" width="6.5" height="2.25" ${outline}/>`);
  }
  if (type === "function") {
    return group(`<path d="M7.5 0 L15 3 L15 15 L7.5 12 L0 15 L0 3 Z" ${outline}/>`);
  }
  if (type === "service" || type === "business-actor") {
    return group(`<path d="M10.5 0 C12.99 0 15 2.01 15 4.5 C15 6.99 12.99 9 10.5 9 L4.5 9 C2.01 9 0 6.99 0 4.5 C0 2.01 2.01 0 4.5 0 Z" ${outline}/>`, 0, 3);
  }
  if (type === "data") {
    return group(`<path d="M0 0 L15 0 L15 9 L0 9 Z M0 1.8 L15 1.8" ${outline}/>`, 0, 3);
  }
  if (type === "event") {
    return group(`<path d="M10.5 0 C12.99 0 15 2.01 15 4.5 C15 6.98 12.99 9 10.5 9 L0 9 L4.5 4.5 L0 0 Z" ${outline}/>`, 0, 3);
  }
  if (type === "node") {
    return group(`<path d="M0 3.75 L3.75 0 L15 0 L15 11.25 L11.25 15 L0 15 Z M0 3.75 L11.25 3.75 L11.25 15 M15 0 L11.25 3.75" ${outline}/>`);
  }
  if (type === "role") {
    return group(`<path d="M12 0 L3 0 C1.34 0 0 2.01 0 4.5 C0 6.99 1.34 9 3 9 L12 9" ${outline}/><ellipse cx="12" cy="4.5" rx="3" ry="4.5" ${outline}/>`, 0, 3);
  }
  if (type === "process") {
    return group(`<path d="M0 2.7 L9 2.7 L9 0 L15 4.5 L9 9 L9 6.3 L0 6.3 Z" ${outline}/>`, 0, 3);
  }
  if (type === "grouping") {
    return group(`<path d="M0 3.3 L15 3.3 L15 11 L0 11 Z M0 3.3 L0 0 L11.25 0 L11.25 3.3" fill="none" stroke="${stroke}" stroke-width="1" stroke-miterlimit="10" stroke-dasharray="3 3"/>`, 0, 2);
  }
  if (type === "facility") {
    return group(`<path d="M0 15 L0 0 L1.95 0 L1.95 10.5 L6.3 8.25 L6.3 10.5 L10.65 8.25 L10.65 10.5 L15 8.25 L15 15 Z" ${outline}/>`);
  }
  return group(`<rect x="0" y="0" width="15" height="15" ${outline}/>`);
}

function notationForLegendItem(item = {}) {
  return ARCHIMATE_NOTATION_REGISTRY[item.notationId || item.iconType] || null;
}

function renderPendingNotationIcon(item) {
  return `
    <span class="modeling-legend-icon-frame modeling-legend-icon-frame-pending" aria-hidden="true">
      <svg class="modeling-legend-drawio-icon" style="width:124px;height:62px" viewBox="0 0 150 75" role="img" focusable="false">
        <rect x="0.75" y="0.75" width="148.5" height="73.5" rx="0" fill="none" stroke="#9aa4b2" stroke-width="1.5" stroke-dasharray="7 5"/>
        ${renderSvgTextLines(["待映射"], 75, 36, { size: ARCHIMATE_ICON_LABEL_RULE.chineseFontSize, weight: ARCHIMATE_ICON_LABEL_RULE.chineseWeight, fill: "#344054", maxWidth: 112 })}
        ${renderSvgTextLines([text(item.base || "Non-standard")], 75, 54, { size: ARCHIMATE_ICON_LABEL_RULE.englishFontSize, weight: ARCHIMATE_ICON_LABEL_RULE.englishWeight, fill: "#667085", maxWidth: 112 })}
      </svg>
    </span>
  `;
}

function renderModelingLegendIcon(item) {
  const notation = notationForLegendItem(item);
  if (!notation) return renderPendingNotationIcon(item);
  const actor = notation.renderer === "actor";
  const rawSize = actor ? DRAWIO_LEGEND_DEFAULT_SIZE : item.drawioSize || notation.drawioSize || DRAWIO_LEGEND_DEFAULT_SIZE;
  const size = scaledDrawioSize(rawSize, 124, 72);
  const viewWidth = Number(rawSize[0]) || DRAWIO_LEGEND_DEFAULT_SIZE[0];
  const viewHeight = Number(rawSize[1]) || DRAWIO_LEGEND_DEFAULT_SIZE[1];
  const stroke = item.stroke || "#2f3b4d";
  const fill = text(item.fill).toLowerCase() === "transparent" ? "none" : item.fill || "#ffffff";
  const dash = notation.dashed ? `stroke-dasharray="7 5"` : "";
  const radius = notation.rounded ? Math.min(18, viewHeight * 0.22) : 0;
  const chineseLines = splitIconChineseTitle(item.name);
  const englishLines = splitIconEnglishTitle(item.base);
  const chineseSize = ARCHIMATE_ICON_LABEL_RULE.chineseFontSize;
  const englishSize = ARCHIMATE_ICON_LABEL_RULE.englishFontSize;
  const chineseLineHeight = ARCHIMATE_ICON_LABEL_RULE.chineseLineHeight;
  const englishLineHeight = ARCHIMATE_ICON_LABEL_RULE.englishLineHeight;
  const titleBlockHeight = chineseLines.length * chineseLineHeight + ARCHIMATE_ICON_LABEL_RULE.titleGap + englishLines.length * englishLineHeight;
  const chineseStartY = Math.max(23, (viewHeight - titleBlockHeight) / 2 + chineseSize);
  const englishY = chineseStartY + chineseLines.length * chineseLineHeight + ARCHIMATE_ICON_LABEL_RULE.titleGap;
  const textMaxWidth = Math.max(82, viewWidth - ARCHIMATE_ICON_LABEL_RULE.shapeTextPaddingX);
  const shape = actor
    ? `
      <rect x="0.75" y="0.75" width="${viewWidth - 1.5}" height="${viewHeight - 1.5}" rx="0" fill="transparent" stroke="transparent"/>
      <g transform="translate(18 12)">
        <circle cx="13.25" cy="7" r="7" fill="${escapeHtml(fill)}" stroke="${escapeHtml(stroke)}" stroke-width="1.5"/>
        <path d="M13.25 14 V30 M2 21 H24.5 M13.25 30 L2 45 M13.25 30 L24.5 45" fill="none" stroke="${escapeHtml(stroke)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      ${renderSvgTextLines(chineseLines, 96, chineseLines.length > 1 ? 29 : 34, { size: chineseSize, weight: ARCHIMATE_ICON_LABEL_RULE.chineseWeight, fill: "#111827", lineHeight: chineseLineHeight, maxWidth: ARCHIMATE_ICON_LABEL_RULE.actorTextMaxWidth })}
      ${renderSvgTextLines(englishLines, 96, chineseLines.length > 1 ? 59 : 55, { size: englishSize, weight: ARCHIMATE_ICON_LABEL_RULE.englishWeight, fill: "#344054", lineHeight: englishLineHeight, maxWidth: ARCHIMATE_ICON_LABEL_RULE.actorTextMaxWidth - 6 })}
    `
    : `
      <rect x="0.75" y="0.75" width="${viewWidth - 1.5}" height="${viewHeight - 1.5}" rx="${radius}" fill="${escapeHtml(fill)}" stroke="${escapeHtml(stroke)}" stroke-width="1.5" ${dash}/>
      ${renderArchimateCornerIcon(notation.cornerIcon, viewWidth, viewHeight, { fill, stroke })}
      ${renderSvgTextLines(chineseLines, viewWidth / 2, chineseStartY, { size: chineseSize, weight: ARCHIMATE_ICON_LABEL_RULE.chineseWeight, fill: "#111827", lineHeight: chineseLineHeight, maxWidth: textMaxWidth })}
      ${renderSvgTextLines(englishLines, viewWidth / 2, englishY, { size: englishSize, weight: ARCHIMATE_ICON_LABEL_RULE.englishWeight, fill: "#344054", lineHeight: englishLineHeight, maxWidth: textMaxWidth - 8 })}
    `;
  return `
    <span class="modeling-legend-icon-frame" aria-hidden="true" data-archimate-element="${escapeHtml(notation.archimateElementTypeId)}" data-drawio-shape="${escapeHtml(notation.drawioShape)}" data-drawio-app-type="${escapeHtml(notation.appType || "")}" data-drawio-archi-type="${escapeHtml(notation.archiType || "")}">
      <svg class="modeling-legend-drawio-icon" style="width:${size.width}px;height:${size.height}px" viewBox="0 0 ${viewWidth} ${viewHeight}" role="img" focusable="false">
        ${shape}
      </svg>
    </span>
  `;
}

function renderModelingLegendCard(item) {
  return `
    <article class="modeling-legend-card">
      ${renderModelingLegendIcon(item)}
      <div class="modeling-legend-card-body">
        <div class="modeling-legend-definition">
          <p>${escapeHtml(item.definition)}</p>
        </div>
      </div>
    </article>
  `;
}

function renderModelingLegendSection(section) {
  return `
    <details class="modeling-legend-section modeling-legend-section-${escapeHtml(section.id)}">
      <summary class="modeling-legend-section-summary">
        <span class="modeling-legend-section-heading">
          <span class="modeling-legend-section-signal" aria-hidden="true"></span>
          <h3>${escapeHtml(section.title)}</h3>
        </span>
        <span class="modeling-legend-section-actions">
          <span class="modeling-legend-section-count">${list(section.items).length} 个元素</span>
          <span class="modeling-legend-section-chevron" aria-hidden="true"></span>
        </span>
      </summary>
      <div class="modeling-legend-section-body">
        <div class="modeling-legend-grid columns-${Number(section.columns) || 3}">
          ${list(section.items).map(renderModelingLegendCard).join("")}
        </div>
      </div>
    </details>
  `;
}

function renderModelingRelationLine(lineType, variant = "") {
  return `<span class="modeling-relation-line line-${escapeHtml(lineType)} ${variant ? `variant-${escapeHtml(variant)}` : ""}" aria-hidden="true"><i></i></span>`;
}

function renderModelingRelationLegendCard(item) {
  return `
    <article class="modeling-relation-legend-card line-${escapeHtml(item.lineType)}">
      <div class="modeling-relation-line-stack">
        ${list(item.lineVariants).length ? list(item.lineVariants).map((variant) => renderModelingRelationLine(item.lineType, variant)).join("") : renderModelingRelationLine(item.lineType)}
      </div>
      <div>
        <strong>${escapeHtml(item.name)}</strong>
        <span>${escapeHtml(item.base)}</span>
        <p>${escapeHtml(item.definition)}</p>
      </div>
    </article>
  `;
}

function renderModelingElementLegendPanel() {
  return `
    <div class="modeling-legend-stack">
      ${MODELING_LEGEND_SECTIONS.map(renderModelingLegendSection).join("")}
      <details class="modeling-legend-section modeling-legend-section-relations">
        <summary class="modeling-legend-section-summary">
          <span class="modeling-legend-section-heading">
            <span class="modeling-legend-section-signal" aria-hidden="true"></span>
            <h3>关系线图例</h3>
          </span>
          <span class="modeling-legend-section-actions">
            <span class="modeling-legend-section-count">${MODELING_RELATION_LEGENDS.length} 类关系</span>
            <span class="modeling-legend-section-chevron" aria-hidden="true"></span>
          </span>
        </summary>
        <div class="modeling-legend-section-body">
          <div class="modeling-relation-legend-grid">
            ${MODELING_RELATION_LEGENDS.map(renderModelingRelationLegendCard).join("")}
          </div>
        </div>
      </details>
    </div>
  `;
}

function setModelingLegendSections(open) {
  document.querySelectorAll(".modeling-language-guide-workspace .modeling-legend-section").forEach((section) => {
    section.open = Boolean(open);
  });
}

function getModelingPosterTarget(targetId) {
  if (targetId && targetId !== "full") {
    const region = ARCHIMATE_POSTER_REGIONS.find((item) => item.id === targetId);
    if (region) return region;
  }
  return {
    id: "full",
    title: "ArchiMate® 3.2 企业架构建模标准",
    summary: "本地 ArchiMate Poster 整页视图，作为 SAPD 安全架构元素映射的语言标准参考。",
    image: ARCHIMATE_POSTER_OVERVIEW_IMAGE,
    width: ARCHIMATE_POSTER_OVERVIEW_SIZE.width,
    height: ARCHIMATE_POSTER_OVERVIEW_SIZE.height,
  };
}

function renderModelingPosterImage(target, imageClass = "", loading = "lazy") {
  return `
    <img
      class="modeling-poster-image ${escapeHtml(imageClass)}"
      src="${escapeHtml(target.image)}"
      alt="${escapeHtml(target.title)}"
      loading="${escapeHtml(loading)}"
      decoding="async"
      width="${escapeHtml(target.width || ARCHIMATE_POSTER_OVERVIEW_SIZE.width)}"
      height="${escapeHtml(target.height || ARCHIMATE_POSTER_OVERVIEW_SIZE.height)}"
    />
    ${target.id === "full" ? '<span class="modeling-poster-redaction" aria-hidden="true"></span>' : ""}
  `;
}

function renderModelingPosterLightbox() {
  if (!state.modelingPosterLightboxTarget) return "";
  const target = getModelingPosterTarget(state.modelingPosterLightboxTarget);
  const zoom = Number(state.modelingPosterLightboxZoom || 1);
  const zoomWidth = Math.round(Number(target.width || ARCHIMATE_POSTER_OVERVIEW_SIZE.width) * zoom);
  const posterRatio = Number(target.width || ARCHIMATE_POSTER_OVERVIEW_SIZE.width) / Number(target.height || ARCHIMATE_POSTER_OVERVIEW_SIZE.height);
  const isFit = zoom <= 1;
  return `
    <section class="modeling-poster-lightbox" data-modeling-poster-lightbox role="dialog" aria-modal="true" aria-label="${escapeHtml(target.title)} 图片预览">
      <button class="modeling-poster-lightbox-backdrop" type="button" data-modeling-poster-lightbox-close aria-label="关闭图片预览"></button>
      <div class="modeling-poster-lightbox-stage">
        <div class="modeling-poster-lightbox-toolbar" aria-label="图片预览工具">
          <button type="button" data-modeling-poster-lightbox-action="zoom-out" aria-label="缩小">−</button>
          <button type="button" data-modeling-poster-lightbox-action="fit" aria-label="适应屏幕">适应</button>
          <button type="button" data-modeling-poster-lightbox-action="zoom-in" aria-label="放大">＋</button>
        </div>
        <button class="modeling-poster-lightbox-close" type="button" data-modeling-poster-lightbox-close aria-label="关闭">
          <span aria-hidden="true">×</span>
        </button>
        <div class="modeling-poster-lightbox-scroll">
          <div
            class="modeling-poster-lightbox-canvas ${isFit ? "is-fit" : "is-zoomed"}"
            style="--poster-zoom-width:${escapeHtml(zoomWidth)}px;--poster-ratio:${escapeHtml(posterRatio.toFixed(6))};--poster-aspect-ratio:${escapeHtml(target.width || ARCHIMATE_POSTER_OVERVIEW_SIZE.width)} / ${escapeHtml(target.height || ARCHIMATE_POSTER_OVERVIEW_SIZE.height)}"
          >
            <img
              class="modeling-poster-lightbox-image ${isFit ? "is-fit" : "is-zoomed"}"
              src="${escapeHtml(target.image)}"
              alt="${escapeHtml(target.title)}"
              width="${escapeHtml(target.width || ARCHIMATE_POSTER_OVERVIEW_SIZE.width)}"
              height="${escapeHtml(target.height || ARCHIMATE_POSTER_OVERVIEW_SIZE.height)}"
              decoding="async"
            />
            ${target.id === "full" ? '<span class="modeling-poster-redaction" aria-hidden="true"></span>' : ""}
          </div>
        </div>
      </div>
    </section>
  `;
}

function requestModelingPosterFullscreen() {
  const lightbox = document.querySelector(".modeling-poster-lightbox");
  if (!lightbox || document.fullscreenElement === lightbox || !lightbox.requestFullscreen) return;
  lightbox.requestFullscreen().catch(() => {});
}

function resetModelingPosterLightboxState() { const viewport = document.querySelector(".modeling-poster-lightbox-scroll"); if (viewport && modelingPosterDragState.pointerId != null) { try { viewport.releasePointerCapture?.(modelingPosterDragState.pointerId); } catch (_) {} } viewport?.classList.remove("is-dragging"); state.modelingPosterLightboxTarget = null; state.modelingPosterLightboxZoom = 1; state.modelingPosterLightboxDragging = false; modelingPosterDragState.active = false; modelingPosterDragState.pointerId = null; }

function exitModelingPosterFullscreenIfActive() { const fullscreenElement = document.fullscreenElement; if (!fullscreenElement?.matches?.(".modeling-poster-lightbox") || !document.exitFullscreen) return Promise.resolve(); return document.exitFullscreen().catch(() => {}); }

function resetTransientContentOverlaysForRouteChange(nextRoute = "") { if (nextRoute === MODELING_LANGUAGE_GUIDE_ROUTE || (!state.modelingPosterLightboxTarget && !document.querySelector(".modeling-poster-lightbox"))) return; resetModelingPosterLightboxState(); exitModelingPosterFullscreenIfActive(); }

function getModelingPosterFittedWidth(target, viewport) {
  const naturalWidth = Number(target.width || ARCHIMATE_POSTER_OVERVIEW_SIZE.width);
  const naturalHeight = Number(target.height || ARCHIMATE_POSTER_OVERVIEW_SIZE.height);
  const viewportWidth = Math.max(320, Number(viewport?.clientWidth || window.innerWidth || 1280) - 24);
  const viewportHeight = Math.max(240, Number(viewport?.clientHeight || window.innerHeight || 720) - 24);
  const widthByHeight = viewportHeight * (naturalWidth / naturalHeight);
  return Math.min(naturalWidth, viewportWidth, widthByHeight);
}

function openModelingPosterLightbox(targetId = "full") {
  state.modelingPosterLightboxTarget = targetId || "full";
  state.modelingPosterLightboxZoom = 1;
  renderContent();
  requestModelingPosterFullscreen();
}

function closeModelingPosterLightbox() {
  const exitPromise = exitModelingPosterFullscreenIfActive();
  resetModelingPosterLightboxState();
  exitPromise.finally(() => renderContent());
}

function applyModelingPosterLightboxZoom(nextZoom, originEvent = null) {
  if (!state.modelingPosterLightboxTarget) return;
  const target = getModelingPosterTarget(state.modelingPosterLightboxTarget);
  const viewport = document.querySelector(".modeling-poster-lightbox-scroll");
  const image = document.querySelector(".modeling-poster-lightbox-image");
  if (!image || !viewport) return;
  const fittedWidth = getModelingPosterFittedWidth(target, viewport);
  const naturalWidth = Number(target.width || ARCHIMATE_POSTER_OVERVIEW_SIZE.width);
  const maxZoom = Math.max(2, Math.min(5, naturalWidth / fittedWidth));
  const previousRect = image.getBoundingClientRect();
  const previousScrollLeft = viewport.scrollLeft;
  const previousScrollTop = viewport.scrollTop;
  const previousX = originEvent ? originEvent.clientX : previousRect.left + previousRect.width / 2;
  const previousY = originEvent ? originEvent.clientY : previousRect.top + previousRect.height / 2;
  const previousRatioX = previousRect.width > 0 ? (previousX - previousRect.left + previousScrollLeft) / previousRect.width : 0.5;
  const previousRatioY = previousRect.height > 0 ? (previousY - previousRect.top + previousScrollTop) / previousRect.height : 0.5;
  state.modelingPosterLightboxZoom = Math.max(1, Math.min(maxZoom, Number(nextZoom.toFixed(2))));
  const zoom = Number(state.modelingPosterLightboxZoom || 1);
  image.classList.toggle("is-fit", zoom <= 1);
  image.classList.toggle("is-zoomed", zoom > 1);
  image.style.setProperty("--poster-zoom-width", `${Math.round(fittedWidth * zoom)}px`);
  requestAnimationFrame(() => {
    if (zoom <= 1) {
      viewport.scrollLeft = 0;
      viewport.scrollTop = 0;
      return;
    }
    const nextRect = image.getBoundingClientRect();
    viewport.scrollLeft = Math.max(0, previousRatioX * nextRect.width - (previousX - nextRect.left));
    viewport.scrollTop = Math.max(0, previousRatioY * nextRect.height - (previousY - nextRect.top));
  });
}

function updateModelingPosterLightboxZoom(action) {
  if (!state.modelingPosterLightboxTarget) return;
  const currentZoom = Number(state.modelingPosterLightboxZoom || 1);
  if (action === "fit") applyModelingPosterLightboxZoom(1);
  if (action === "zoom-in") applyModelingPosterLightboxZoom(currentZoom + 0.18);
  if (action === "zoom-out") applyModelingPosterLightboxZoom(currentZoom - 0.18);
}

function handleModelingPosterLightboxWheel(event) {
  if (!state.modelingPosterLightboxTarget) return;
  if (!event.target?.closest?.(".modeling-poster-lightbox")) return;
  event.preventDefault();
  const currentZoom = Number(state.modelingPosterLightboxZoom || 1);
  const zoomDelta = event.deltaY < 0 ? 0.08 : -0.08;
  applyModelingPosterLightboxZoom(currentZoom + zoomDelta, event);
}

function bindSpecializedWheelSurfaces(root = document) {
  root?.querySelectorAll?.("[data-environment-basemap-viewport]").forEach((viewport) => {
    if (viewport.dataset.environmentBasemapWheelBound === "true") return;
    viewport.addEventListener("wheel", handleEnvironmentBasemapWheel, { passive: false });
    viewport.dataset.environmentBasemapWheelBound = "true";
  });
  root?.querySelectorAll?.(".modeling-poster-lightbox-scroll").forEach((viewport) => {
    if (viewport.dataset.modelingPosterWheelBound === "true") return;
    viewport.addEventListener("wheel", handleModelingPosterLightboxWheel, { passive: false });
    viewport.dataset.modelingPosterWheelBound = "true";
  });
}

function beginModelingPosterLightboxDrag(event) {
  if (!state.modelingPosterLightboxTarget) return;
  if (event.button !== 0) return;
  const viewport = event.target?.closest?.(".modeling-poster-lightbox-scroll");
  if (!viewport || event.target?.closest?.(".modeling-poster-lightbox-toolbar, .modeling-poster-lightbox-close")) return;
  modelingPosterDragState.active = true;
  modelingPosterDragState.pointerId = event.pointerId;
  modelingPosterDragState.startX = event.clientX;
  modelingPosterDragState.startY = event.clientY;
  modelingPosterDragState.scrollLeft = viewport.scrollLeft;
  modelingPosterDragState.scrollTop = viewport.scrollTop;
  state.modelingPosterLightboxDragging = true;
  viewport.classList.add("is-dragging");
  viewport.setPointerCapture?.(event.pointerId);
  event.preventDefault();
}

function updateModelingPosterLightboxDrag(event) {
  if (!modelingPosterDragState.active) return;
  if (modelingPosterDragState.pointerId !== event.pointerId) return;
  const viewport = document.querySelector(".modeling-poster-lightbox-scroll");
  if (!viewport) return;
  viewport.scrollLeft = modelingPosterDragState.scrollLeft - (event.clientX - modelingPosterDragState.startX);
  viewport.scrollTop = modelingPosterDragState.scrollTop - (event.clientY - modelingPosterDragState.startY);
}

function endModelingPosterLightboxDrag(event) {
  if (!modelingPosterDragState.active) return;
  if (modelingPosterDragState.pointerId !== event.pointerId) return;
  const viewport = document.querySelector(".modeling-poster-lightbox-scroll");
  viewport?.releasePointerCapture?.(event.pointerId);
  viewport?.classList.remove("is-dragging");
  modelingPosterDragState.active = false;
  modelingPosterDragState.pointerId = null;
  window.setTimeout(() => {
    state.modelingPosterLightboxDragging = false;
  }, 0);
}

function getEnvironmentBasemapViewer(target = document) {
  return target?.closest?.("[data-environment-basemap-viewer]") || document.querySelector("[data-environment-basemap-viewer]");
}

function getEnvironmentBasemapViewport(viewer) {
  return viewer?.querySelector?.("[data-environment-basemap-viewport]");
}

function getEnvironmentBasemapPanZoomLayer(viewer) {
  return viewer?.querySelector?.("[data-environment-basemap-panzoom-layer]") || viewer?.querySelector?.("[data-environment-basemap-stage]");
}

function environmentBasemapNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function clampEnvironmentBasemapScale(value) {
  return Math.max(ENVIRONMENT_BASEMAP_MIN_SCALE, Math.min(ENVIRONMENT_BASEMAP_MAX_SCALE, environmentBasemapNumber(value, 1)));
}

function environmentBasemapCanvasSize(layer) {
  return {
    width: Math.max(1, Number.parseFloat(layer?.style?.getPropertyValue("--basemap-stage-width")) || layer?.offsetWidth || 1),
    height: Math.max(1, Number.parseFloat(layer?.style?.getPropertyValue("--basemap-stage-height")) || layer?.offsetHeight || 1),
  };
}

function environmentBasemapViewportSize(viewer) {
  const viewport = getEnvironmentBasemapViewport(viewer) || viewer;
  return {
    width: Math.max(1, viewport?.clientWidth || viewer?.clientWidth || 1),
    height: Math.max(1, viewport?.clientHeight || viewer?.clientHeight || 1),
  };
}

function updateEnvironmentBasemapZoomLabel(viewer, scale, mode = "") {
  const labelRoot = viewer?.closest?.(".environment-basemap-map") || viewer || document;
  const label = labelRoot?.querySelector?.("[data-environment-basemap-zoom-label]");
  if (!label) return;
  label.textContent = mode === "fit" ? "适应" : `${Math.round(scale * 100)}%`;
}

function applyEnvironmentBasemapTransform(viewer) {
  const layer = getEnvironmentBasemapPanZoomLayer(viewer);
  if (!layer) return;
  const scale = clampEnvironmentBasemapScale(viewer.dataset.basemapScale || 1);
  const panX = environmentBasemapNumber(viewer.dataset.basemapPanX, 0);
  const panY = environmentBasemapNumber(viewer.dataset.basemapPanY, 0);
  viewer.dataset.basemapScale = String(scale);
  viewer.dataset.basemapPanX = String(panX);
  viewer.dataset.basemapPanY = String(panY);
  layer.style.setProperty("--basemap-viewer-scale", String(scale));
  layer.style.setProperty("--basemap-viewer-x", `${panX}px`);
  layer.style.setProperty("--basemap-viewer-y", `${panY}px`);
  updateEnvironmentBasemapZoomLabel(viewer, scale, viewer.dataset.basemapMode);
}

function setEnvironmentBasemapTransform(viewer, nextScale, nextPanX, nextPanY, mode = "custom") {
  if (!viewer) return;
  viewer.dataset.basemapScale = String(clampEnvironmentBasemapScale(nextScale));
  viewer.dataset.basemapPanX = String(environmentBasemapNumber(nextPanX, 0));
  viewer.dataset.basemapPanY = String(environmentBasemapNumber(nextPanY, 0));
  viewer.dataset.basemapMode = mode;
  applyEnvironmentBasemapTransform(viewer);
}

function fitEnvironmentBasemapViewer(viewer) {
  if (!viewer) return;
  const layer = getEnvironmentBasemapPanZoomLayer(viewer);
  if (!layer) return;
  const canvas = environmentBasemapCanvasSize(layer);
  const viewport = environmentBasemapViewportSize(viewer);
  const availableWidth = Math.max(1, viewport.width - ENVIRONMENT_BASEMAP_FIT_PADDING);
  const availableHeight = Math.max(1, viewport.height - ENVIRONMENT_BASEMAP_FIT_PADDING);
  const scale = clampEnvironmentBasemapScale(Math.min(availableWidth / canvas.width, availableHeight / canvas.height));
  const panX = (viewport.width - canvas.width * scale) / 2;
  const panY = (viewport.height - canvas.height * scale) / 2;
  setEnvironmentBasemapTransform(viewer, scale, panX, panY, "fit");
}

function zoomEnvironmentBasemapAt(viewer, nextScale, clientX = null, clientY = null) {
  if (!viewer) return;
  const viewport = getEnvironmentBasemapViewport(viewer);
  if (!viewport) return;
  const currentScale = clampEnvironmentBasemapScale(viewer.dataset.basemapScale || 1);
  const scale = clampEnvironmentBasemapScale(nextScale);
  const rect = viewport.getBoundingClientRect();
  const focusX = Number.isFinite(clientX) ? clientX - rect.left : rect.width / 2;
  const focusY = Number.isFinite(clientY) ? clientY - rect.top : rect.height / 2;
  const panX = environmentBasemapNumber(viewer.dataset.basemapPanX, 0);
  const panY = environmentBasemapNumber(viewer.dataset.basemapPanY, 0);
  const contentX = (focusX - panX) / currentScale;
  const contentY = (focusY - panY) / currentScale;
  setEnvironmentBasemapTransform(viewer, scale, focusX - contentX * scale, focusY - contentY * scale, "custom");
}

function updateEnvironmentBasemapViewer(action, trigger = null) {
  const viewer = getEnvironmentBasemapViewer(trigger);
  if (!viewer) return;
  const currentScale = clampEnvironmentBasemapScale(viewer.dataset.basemapScale || 1);
  if (action === "fit") {
    fitEnvironmentBasemapViewer(viewer);
    return;
  }
  if (action === "zoom-in") zoomEnvironmentBasemapAt(viewer, currentScale * 1.16);
  if (action === "zoom-out") zoomEnvironmentBasemapAt(viewer, currentScale / 1.16);
}

function handleEnvironmentBasemapWheel(event) {
  const viewport = event.target?.closest?.("[data-environment-basemap-viewport]");
  const viewer = viewport?.closest?.("[data-environment-basemap-viewer]");
  if (!viewer) return false;
  event.preventDefault();
  const currentScale = clampEnvironmentBasemapScale(viewer.dataset.basemapScale || 1);
  const factor = Math.exp(-event.deltaY * 0.0012);
  zoomEnvironmentBasemapAt(viewer, currentScale * factor, event.clientX, event.clientY);
  return true;
}

function beginEnvironmentBasemapDrag(event) {
  if (event.button !== 0) return;
  const viewport = event.target?.closest?.("[data-environment-basemap-viewport]");
  const viewer = viewport?.closest?.("[data-environment-basemap-viewer]");
  const layer = getEnvironmentBasemapPanZoomLayer(viewer);
  if (!viewport || !viewer || !layer || event.target?.closest?.("[data-environment-basemap-action], [data-environment-basemap-fullscreen]")) return;
  environmentBasemapDragState.active = true;
  environmentBasemapDragState.pointerId = event.pointerId;
  environmentBasemapDragState.startX = event.clientX;
  environmentBasemapDragState.startY = event.clientY;
  environmentBasemapDragState.panX = environmentBasemapNumber(viewer.dataset.basemapPanX, 0);
  environmentBasemapDragState.panY = environmentBasemapNumber(viewer.dataset.basemapPanY, 0);
  environmentBasemapDragState.moved = false;
  layer.classList.add("is-dragging");
  viewport.setPointerCapture?.(event.pointerId);
  event.preventDefault();
}

function updateEnvironmentBasemapDrag(event) {
  if (!environmentBasemapDragState.active) return;
  if (environmentBasemapDragState.pointerId !== event.pointerId) return;
  const viewer = document.querySelector("[data-environment-basemap-viewer]");
  if (!viewer) return;
  const deltaX = event.clientX - environmentBasemapDragState.startX;
  const deltaY = event.clientY - environmentBasemapDragState.startY;
  if (!environmentBasemapDragState.moved && Math.hypot(deltaX, deltaY) < ENVIRONMENT_BASEMAP_DRAG_THRESHOLD) return;
  environmentBasemapDragState.moved = true;
  setEnvironmentBasemapTransform(
    viewer,
    viewer.dataset.basemapScale || 1,
    environmentBasemapDragState.panX + deltaX,
    environmentBasemapDragState.panY + deltaY,
    "custom",
  );
}

function endEnvironmentBasemapDrag(event) {
  if (!environmentBasemapDragState.active) return;
  if (environmentBasemapDragState.pointerId !== event.pointerId) return;
  const viewport = document.querySelector("[data-environment-basemap-viewport]");
  const layer = getEnvironmentBasemapPanZoomLayer(document.querySelector("[data-environment-basemap-viewer]"));
  viewport?.releasePointerCapture?.(event.pointerId);
  layer?.classList.remove("is-dragging");
  if (environmentBasemapDragState.moved) {
    environmentBasemapDragState.suppressNextClick = true;
    window.setTimeout(() => {
      environmentBasemapDragState.suppressNextClick = false;
    }, 80);
  }
  environmentBasemapDragState.active = false;
  environmentBasemapDragState.pointerId = null;
  environmentBasemapDragState.moved = false;
}

function prepareEnvironmentBasemapNodeTooltips(slot) {
  slot?.querySelectorAll?.(".basemap-node[title]").forEach((node) => {
    const value = node.getAttribute("title");
    if (value) node.dataset.basemapTooltip = value;
    node.removeAttribute("title");
  });
}

function hideEnvironmentBasemapTooltip() {
  if (environmentBasemapTooltipState.timer) window.clearTimeout(environmentBasemapTooltipState.timer);
  environmentBasemapTooltipState.timer = 0;
  environmentBasemapTooltipState.node = null;
  document.querySelectorAll("[data-environment-basemap-tooltip]").forEach((tooltip) => {
    tooltip.hidden = true;
    tooltip.textContent = "";
  });
}

function showEnvironmentBasemapTooltip(node) {
  const viewer = getEnvironmentBasemapViewer(node);
  const viewport = getEnvironmentBasemapViewport(viewer);
  const tooltip = viewer?.querySelector?.("[data-environment-basemap-tooltip]");
  if (!node || !viewport || !tooltip || environmentBasemapTooltipState.node !== node) return;
  const label = text(node.dataset.basemapTooltip || node.dataset.label || node.dataset.mxId).trim();
  if (!label) return;
  const viewportRect = viewport.getBoundingClientRect();
  const nodeRect = node.getBoundingClientRect();
  tooltip.textContent = label;
  tooltip.hidden = false;
  const top = Math.max(10, Math.min(viewportRect.height - 46, nodeRect.top - viewportRect.top + 12));
  const left = Math.max(10, Math.min(viewportRect.width - 260, nodeRect.right - viewportRect.left + 10));
  tooltip.style.transform = `translate(${left}px, ${top}px)`;
}

function scheduleEnvironmentBasemapTooltip(node) {
  if (!node) return;
  hideEnvironmentBasemapTooltip();
  environmentBasemapTooltipState.node = node;
  environmentBasemapTooltipState.timer = window.setTimeout(() => {
    environmentBasemapTooltipState.timer = 0;
    showEnvironmentBasemapTooltip(node);
  }, ENVIRONMENT_BASEMAP_TOOLTIP_DELAY);
}

function handleEnvironmentBasemapPointerOver(event) {
  const node = event.target?.closest?.(".basemap-node[data-mx-id]");
  if (!node || !event.target?.closest?.("[data-environment-basemap-viewport]")) return;
  scheduleEnvironmentBasemapTooltip(node);
}

function handleEnvironmentBasemapPointerOut(event) {
  const node = event.target?.closest?.(".basemap-node[data-mx-id]");
  if (!node) return;
  if (node.contains(event.relatedTarget)) return;
  hideEnvironmentBasemapTooltip();
}

async function hydrateEnvironmentBasemapHtml() {
  const slot = document.querySelector("[data-environment-basemap-html]");
  if (!slot || slot.dataset.basemapLoaded === "true") return;
  const url = slot.dataset.environmentBasemapHtml;
  if (!url) return;
  try {
    let html = environmentBasemapHtmlCache.get(url);
    if (!html) {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      html = await response.text();
      environmentBasemapHtmlCache.set(url, html);
    }
    slot.innerHTML = html;
    prepareEnvironmentBasemapNodeTooltips(slot);
    slot.dataset.basemapLoaded = "true";
    requestAnimationFrame(() => fitEnvironmentBasemapViewer(slot.closest("[data-environment-basemap-viewer]")));
  } catch (error) {
    slot.innerHTML = `<div class="empty-state"><strong>信息化环境底图加载失败</strong><p>${escapeHtml(error?.message || "无法读取生成的 HTML 底图")}</p></div>`;
  }
}

function environmentBasemapTypeLabel(value) {
  const key = text(value).trim();
  return ENVIRONMENT_BASEMAP_OBJECT_TYPE_LABELS[key] || key || "未标注类型";
}

function environmentBasemapEntityName(entity) {
  if (!entity || typeof entity !== "object") return "";
  const code = text(entity.objectCode || entity.code).trim();
  const name = text(entity.objectName || entity.name || entity.title).trim();
  return [code, name].filter(Boolean).join(" ");
}

function pushEnvironmentBasemapName(names, seen, value) {
  const name = text(value).trim();
  if (!name || seen.has(name)) return;
  seen.add(name);
  names.push(name);
}

function collectEnvironmentBasemapNames(items, mapper) {
  const names = [];
  const seen = new Set();
  list(items).forEach((item) => pushEnvironmentBasemapName(names, seen, mapper(item)));
  return names;
}

function collectEnvironmentBasemapDetailLists(detail) {
  const mappings = list(detail?.scopeMappings);
  const scopes = collectEnvironmentBasemapNames(mappings, (mapping) => environmentBasemapEntityName(mapping.scope));
  const services = [];
  const modules = [];
  const measures = [];
  const seenServices = new Set();
  const seenModules = new Set();
  const seenMeasures = new Set();
  mappings.forEach((mapping) => {
    list(mapping.services).forEach((service) => {
      pushEnvironmentBasemapName(services, seenServices, environmentBasemapEntityName(service));
      list(service.modules).forEach((module) => {
        pushEnvironmentBasemapName(modules, seenModules, environmentBasemapEntityName(module));
      });
      list(service.measures).forEach((measure) => {
        pushEnvironmentBasemapName(measures, seenMeasures, environmentBasemapEntityName(measure));
      });
    });
  });
  return { scopes, services, modules, measures };
}

function renderEnvironmentBasemapValue(value) {
  const label = text(value).trim();
  return label ? `<span class="environment-basemap-value">${escapeHtml(label)}</span>` : '<span class="environment-basemap-empty-value">暂无</span>';
}

function renderEnvironmentBasemapChipList(items, maxItems = 10) {
  const values = list(items).map((item) => text(item).trim()).filter(Boolean);
  if (!values.length) return '<span class="environment-basemap-empty-value">暂无</span>';
  const visible = values.slice(0, maxItems);
  const hiddenCount = Math.max(0, values.length - visible.length);
  return `
    <div class="environment-basemap-chip-list">
      ${visible.map((item) => `<span class="environment-basemap-chip">${escapeHtml(item)}</span>`).join("")}
      ${hiddenCount ? `<span class="environment-basemap-chip is-more">另 ${escapeHtml(hiddenCount)} 项</span>` : ""}
    </div>
  `;
}

function renderEnvironmentBasemapField(label, valueHtml) {
  return `
    <div class="environment-basemap-detail-field">
      <dt>${escapeHtml(label)}</dt>
      <dd>${valueHtml}</dd>
    </div>
  `;
}

function renderEnvironmentBasemapBoundDetail(detail, node) {
  const lists = collectEnvironmentBasemapDetailLists(detail);
  const objectName =
    text(detail?.objectName).trim() ||
    environmentBasemapEntityName(detail?.informationObject) ||
    text(node?.dataset?.objectName).trim() ||
    text(node?.dataset?.label).trim() ||
    "未命名对象";
  const environmentName = environmentBasemapEntityName(detail?.environment) || (detail?.objectType === "information_environment" ? objectName : "");
  const segments = collectEnvironmentBasemapNames(detail?.segments, environmentBasemapEntityName);
  return `
    <div class="environment-basemap-detail-card is-bound">
      <div class="environment-basemap-detail-head">
        <strong>${escapeHtml(objectName)}</strong>
        <span>已绑定业务对象</span>
      </div>
      <dl class="environment-basemap-detail-grid">
        ${renderEnvironmentBasemapField("对象名称", renderEnvironmentBasemapValue(objectName))}
        ${renderEnvironmentBasemapField("对象类型", renderEnvironmentBasemapValue(environmentBasemapTypeLabel(detail?.objectType)))}
        ${renderEnvironmentBasemapField("所属环境", renderEnvironmentBasemapValue(environmentName))}
        ${renderEnvironmentBasemapField("环境子类", renderEnvironmentBasemapChipList(segments, 8))}
        ${renderEnvironmentBasemapField("作用域", renderEnvironmentBasemapChipList(lists.scopes, 8))}
        ${renderEnvironmentBasemapField("安全技术服务", renderEnvironmentBasemapChipList(lists.services, 8))}
        ${renderEnvironmentBasemapField("安全技术模块", renderEnvironmentBasemapChipList(lists.modules, 8))}
        ${renderEnvironmentBasemapField("安全技术措施", renderEnvironmentBasemapChipList(lists.measures, 8))}
      </dl>
    </div>
  `;
}

function environmentBasemapIgnoredReason(reason) {
  if (reason === "ignored_by_override") return "按绑定规则标记为图示 / 归类节点。";
  return "图示 / 归类节点，不绑定业务对象。";
}

function renderEnvironmentBasemapIgnoredDetail(ignoredNode, node) {
  const label = text(ignoredNode?.label || node?.dataset?.label).trim() || "未命名节点";
  const objectType = ignoredNode?.objectType || node?.dataset?.objectType || "";
  return `
    <div class="environment-basemap-detail-card is-ignored">
      <div class="environment-basemap-detail-head">
        <strong>${escapeHtml(label)}</strong>
        <span>图示 / 归类节点，不绑定业务对象</span>
      </div>
      <dl class="environment-basemap-detail-grid">
        ${renderEnvironmentBasemapField("对象类型", renderEnvironmentBasemapValue(environmentBasemapTypeLabel(objectType)))}
        ${renderEnvironmentBasemapField("忽略原因", renderEnvironmentBasemapValue(environmentBasemapIgnoredReason(ignoredNode?.bindingReason)))}
      </dl>
    </div>
  `;
}

function renderEnvironmentBasemapMissingDetail(node) {
  const label = text(node?.dataset?.label).trim() || "未命名节点";
  return `
    <div class="environment-basemap-detail-card is-empty">
      <div class="environment-basemap-detail-head">
        <strong>${escapeHtml(label)}</strong>
        <span>未找到可展示的业务详情</span>
      </div>
    </div>
  `;
}

function renderEnvironmentBasemapLoading(node) {
  const label = text(node?.dataset?.label).trim() || "节点";
  return `
    <div class="environment-basemap-detail-card is-loading">
      <div class="environment-basemap-detail-head">
        <strong>${escapeHtml(label)}</strong>
        <span>正在读取节点详情...</span>
      </div>
    </div>
  `;
}

function renderEnvironmentBasemapError(error) {
  return `
    <div class="environment-basemap-detail-card is-empty">
      <div class="environment-basemap-detail-head">
        <strong>节点详情加载失败</strong>
        <span>${escapeHtml(error?.message || "无法读取节点详情数据")}</span>
      </div>
    </div>
  `;
}

function clearEnvironmentBasemapSelection(viewer = document) {
  const root = viewer?.querySelectorAll ? viewer : document;
  root.querySelectorAll(".basemap-node.is-selected").forEach((item) => item.classList.remove("is-selected"));
  const selection = document.getElementById("environmentBasemapSelection");
  if (selection) selection.textContent = "点击底图中的业务对象查看详情。";
}

function getEnvironmentBasemapNodeDetailsPath(viewer) {
  return text(viewer?.dataset?.environmentBasemapNodeDetails || window.sapdEnvironmentBasemapData?.nodeDetailsPath).trim();
}

async function loadEnvironmentBasemapNodeDetails(viewer) {
  const url = getEnvironmentBasemapNodeDetailsPath(viewer);
  if (!url) return { nodeDetailsByMxId: {}, ignoredNodes: [] };
  const cached = environmentBasemapNodeDetailsCache.get(url);
  if (cached) return cached;
  const request = fetch(url, { cache: "no-store" }).then(async (response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  });
  environmentBasemapNodeDetailsCache.set(url, request);
  try {
    return await request;
  } catch (error) {
    environmentBasemapNodeDetailsCache.delete(url);
    throw error;
  }
}

function findEnvironmentBasemapIgnoredNode(details, mxId) {
  return list(details?.ignoredNodes).find((item) => item?.mxId === mxId);
}

async function selectEnvironmentBasemapNode(node) {
  if (!node || deferIssueNavigation(() => selectEnvironmentBasemapNode(node), "其他环境对象")) return;
  document.querySelectorAll(".basemap-node.is-selected").forEach((item) => {
    if (item !== node) item.classList.remove("is-selected");
  });
  node.classList.add("is-selected");
  const selection = document.getElementById("environmentBasemapSelection");
  if (!selection) return;
  const mxId = node.dataset.mxId || "";
  const viewer = getEnvironmentBasemapViewer(node);
  selection.innerHTML = renderEnvironmentBasemapLoading(node);
  try {
    const details = await loadEnvironmentBasemapNodeDetails(viewer);
    if (!node.classList.contains("is-selected")) return;
    const detail = details?.nodeDetailsByMxId?.[mxId];
    if (detail) {
      selection.innerHTML = renderEnvironmentBasemapBoundDetail(detail, node);
      return;
    }
    const ignoredNode = findEnvironmentBasemapIgnoredNode(details, mxId);
    if (ignoredNode || node.dataset.bindStatus === "ignored") {
      selection.innerHTML = renderEnvironmentBasemapIgnoredDetail(ignoredNode, node);
      return;
    }
    selection.innerHTML = renderEnvironmentBasemapMissingDetail(node);
  } catch (error) {
    if (!node.classList.contains("is-selected")) return;
    selection.innerHTML = renderEnvironmentBasemapError(error);
  }
}

function renderModelingLanguageOverviewPanel() {
  const posterTarget = getModelingPosterTarget("full");
  return `
    <section class="modeling-poster-panel">
      <div class="modeling-poster-page-viewer">
        <div class="modeling-poster-page-stage" aria-label="ArchiMate Poster 整页图">
          <button class="modeling-poster-image-map" type="button" data-modeling-poster-open="full" aria-label="查看 ArchiMate Poster 大图">
            ${renderModelingPosterImage(posterTarget, "is-overview", "eager")}
          </button>
        </div>
      </div>
    </section>
    ${renderModelingPosterLightbox()}
  `;
}

function renderModelingLanguageGuide(routeInfo = {}) {
  ensureUserFavoritesLoaded();
  const workspace = $("contentWorkspace");
  const detailPane = document.querySelector(".content-detail-pane");
  workspace?.classList.remove("guide-slide-layout", "maturity-guide-workspace");
  workspace?.classList.add("modeling-language-guide-workspace");
  detailPane?.classList.add("is-hidden");
  if (workspace) {
    workspace.querySelectorAll(":scope > .workspace-resizer").forEach((handle) => handle.remove());
    workspace.classList.remove("is-resizable");
    workspace.dataset.resizableReady = "";
    workspace.style.gridTemplateColumns = "";
    workspace._paneWidths = null;
  }

  const activeTab = MODELING_LANGUAGE_GUIDE_TABS.some((tab) => tab.id === state.activeModelingLanguageTab)
    ? state.activeModelingLanguageTab
    : MODELING_LANGUAGE_GUIDE_TABS[0].id;
  state.activeModelingLanguageTab = activeTab;
  if (workspace) workspace.dataset.modelingLanguageTab = activeTab;
  const activeTabLabel = MODELING_LANGUAGE_GUIDE_TABS.find((tab) => tab.id === activeTab)?.label || "安全架构建模语言";
  const tabPanels = {
    overview: renderModelingLanguageOverviewPanel(),
    elements: renderModelingElementLegendPanel(),
  };
  const headerActions = activeTab === "overview" ? `
    <div class="modeling-poster-actions">
      <button class="modeling-poster-expand-button" type="button" data-modeling-poster-open="full">
        <span aria-hidden="true">⤢</span>
        全页面显示
      </button>
      <a class="modeling-poster-download" href="${escapeHtml(ARCHIMATE_POSTER_PDF_PATH)}" download="archimate-poster-v3.2-zh.pdf">
        <span aria-hidden="true">↓</span>
        下载 PDF
      </a>
    </div>
  ` : `
    <div class="modeling-legend-bulk-actions" aria-label="元素图例折叠控制">
      <button class="modeling-legend-bulk-button" type="button" data-modeling-legend-action="expand-all">全部展开</button>
      <button class="modeling-legend-bulk-button" type="button" data-modeling-legend-action="collapse-all">全部收起</button>
    </div>
  `;

  const tabs = MODELING_LANGUAGE_GUIDE_TABS.map(
    (tab) => `
      <button class="maintenance-section-tab ${tab.id === activeTab ? "active" : ""}" type="button" role="tab" aria-selected="${tab.id === activeTab ? "true" : "false"}" data-modeling-language-tab="${escapeHtml(tab.id)}">
        <span>${escapeHtml(tab.label)}</span>
      </button>
    `,
  ).join("");
  const routeItem = routeInfo.item || {};
  setCurrentAnnotationTarget(contentUserTarget(null, routeInfo), { pageTitle: routeItem.label || "安全架构建模语言" });
  setText("contentNavTitle", "");
  setHtml("contentNavList", "");
  setText("contentPageTitle", activeTabLabel);
  const pageCount = $("contentPageCount");
  if (pageCount) pageCount.className = "count-pill";
  setText("contentPageCount", "");
  setHtml(
    "modelingLanguageHeaderTabs",
    `
      <div class="maintenance-section-tabs modeling-language-tabs" role="tablist" aria-label="安全架构建模语言页签">
        ${tabs}
      </div>
    `,
  );
  setHtml(
    "contentList",
    `
      <article class="modeling-language-guide-panel">
        <header class="modeling-language-guide-header">
          <h2>${escapeHtml(activeTabLabel)}</h2>
          ${headerActions}
        </header>
        <div class="modeling-language-guide-body" role="tabpanel">
          ${activeTab === "elements" ? `
            <section class="modeling-language-lead">
              <p>SAPD 安全架构建模使用的元素图例，按受控 registry 渲染。</p>
            </section>
          ` : ""}
          ${tabPanels[activeTab]}
        </div>
      </article>
    `,
  );
  bindSpecializedWheelSurfaces($("contentList"));
  setText("contentDetailType", "");
  setHtml("contentDetail", "");
}

function renderMaturityModelGuideNav() {
  const activeSection = MATURITY_MODEL_GUIDE_NAV_ITEMS.some((item) => item.id === state.maturityModelGuideActiveSection)
    ? state.maturityModelGuideActiveSection
    : MATURITY_MODEL_GUIDE_NAV_ITEMS[0].id;
  return MATURITY_MODEL_GUIDE_NAV_ITEMS.map(
    (item) => `
      <button class="source-nav-button maturity-guide-nav-button ${item.id === activeSection ? "active" : ""}" type="button" data-maturity-guide-anchor="${escapeHtml(item.id)}">
        <span>${escapeHtml(item.label)}</span>
      </button>
    `,
  ).join("");
}

function scrollMaturityModelGuideFrameToSection(sectionId) {
  const normalized = text(sectionId).trim();
  const frame = $("maturityModelGuideFrame");
  const frameDocument = frame?.contentDocument;
  const section = normalized ? frameDocument?.getElementById(normalized) : null;
  const scrollOwner = frameDocument?.scrollingElement || frameDocument?.documentElement;
  let didScroll = false;
  if (section) {
    section.scrollIntoView({ block: "start" });
    if (scrollOwner) scrollOwner.scrollTop = Math.max(0, scrollOwner.scrollTop - 20);
    didScroll = true;
  }
  if (normalized && frame?.contentWindow) {
    frame.contentWindow.postMessage({ type: "sapd:maturity-guide:navigate", sectionId: normalized }, window.location.origin);
  }
  return didScroll;
}

function handleMaturityModelGuideMessage(event) {
  const frame = $("maturityModelGuideFrame");
  const sectionId = text(event.data?.sectionId).trim();
  if (
    event.origin !== window.location.origin
    || event.source !== frame?.contentWindow
    || event.data?.type !== "sapd:maturity-guide:navigated"
    || !MATURITY_MODEL_GUIDE_NAV_ITEMS.some((item) => item.id === sectionId)
  ) return;
  state.maturityModelGuideActiveSection = sectionId;
  state.maturityModelGuidePendingSection = "";
  document.querySelectorAll("[data-maturity-guide-anchor]").forEach((button) => {
    button.classList.toggle("active", button.dataset.maturityGuideAnchor === sectionId);
  });
}

function prepareMaturityModelGuideFrame() {
  const frame = $("maturityModelGuideFrame");
  if (!frame || frame.dataset.guideWired === "true") return;
  frame.dataset.guideWired = "true";

  const finishLoading = () => {
    frame.closest(".maturity-guide-frame-shell")?.classList.add("is-ready");
    const targetSection = state.maturityModelGuidePendingSection || state.maturityModelGuideActiveSection;
    if (scrollMaturityModelGuideFrameToSection(targetSection)) {
      state.maturityModelGuidePendingSection = "";
    }
  };

  frame.addEventListener("load", finishLoading);
  finishLoading();
}

function renderMaturityModelGuide(routeInfo = {}) {
  ensureUserFavoritesLoaded();
  const workspace = $("contentWorkspace");
  const detailPane = document.querySelector(".content-detail-pane");
  workspace?.classList.remove("modeling-language-guide-workspace");
  workspace?.classList.add("guide-slide-layout", "maturity-guide-workspace");
  detailPane?.classList.add("is-hidden");
  if (workspace) {
    workspace.querySelectorAll(":scope > .workspace-resizer").forEach((handle) => handle.remove());
    workspace.classList.remove("is-resizable");
    workspace.dataset.resizableReady = "";
    workspace.style.gridTemplateColumns = "";
    workspace._paneWidths = null;
  }

  const routeItem = routeInfo.item || {};
  const guideRow = {
    id: "guide:maturity-model-usage",
    route: MATURITY_MODEL_GUIDE_ROUTE,
    title: routeItem.label || "成熟度模型使用指南",
    category: "安全指南",
    view_type: "html",
  };
  const annotationTarget = contentUserTarget(guideRow, routeInfo);
  setCurrentAnnotationTarget(annotationTarget, { pageTitle: guideRow.title });
  if (!$("maturityModelGuideFrame")) {
    state.maturityModelGuideActiveSection = MATURITY_MODEL_GUIDE_NAV_ITEMS[0].id;
    state.maturityModelGuidePendingSection = "";
  }
  setText("contentNavTitle", "指南目录");
  const pageCount = $("contentPageCount");
  if (pageCount) pageCount.className = "count-pill";
  setText("contentPageTitle", "");
  setText("contentPageCount", "");
  setHtml("contentNavList", renderMaturityModelGuideNav());
  setText("contentDetailType", "");
  setHtml("contentDetail", "");
  if (!$("maturityModelGuideFrame")) {
    setHtml(
      "contentList",
      `<div class="maturity-guide-frame-shell">
        <div id="maturityGuideFrameLoading" class="maturity-guide-frame-loading" role="status">正在打开成熟度模型使用指南</div>
        <iframe
          id="maturityModelGuideFrame"
          class="maturity-guide-frame"
          src="${escapeHtml(MATURITY_MODEL_GUIDE_DOCUMENT_PATH)}"
          aria-label="${escapeHtml(guideRow.title)}"
          aria-describedby="maturityGuideFrameLoading"
        ></iframe>
      </div>`,
    );
  }
  prepareMaturityModelGuideFrame();
}

function scrollMaturityModelGuideSection(sectionId) {
  const normalized = text(sectionId).trim();
  if (!normalized) return;
  state.maturityModelGuideActiveSection = normalized;
  document.querySelectorAll("[data-maturity-guide-anchor]").forEach((button) => {
    button.classList.toggle("active", button.dataset.maturityGuideAnchor === normalized);
  });
  if (scrollMaturityModelGuideFrameToSection(normalized)) {
    state.maturityModelGuidePendingSection = "";
  } else {
    state.maturityModelGuidePendingSection = normalized;
  }
}

function renderSlideDeck(row) {
  const slides = contentSlides(row);
  if (!slides.length) return emptyState("暂无幻灯片", "请确认内容包是否包含 slide_count 或 slides。");
  const activeIndex = clampSlideIndex(slides);
  state.selectedContentSlideIndex = activeIndex;
  const activeSlide = slides[activeIndex];
  const slideTarget = contentSlideUserTarget(row, activeSlide, activeIndex);
  const slideTargetAttrs = annotationTargetAttrsForHtml(slideTarget);
  const previousDisabled = activeIndex <= 0 ? "disabled" : "";
  const nextDisabled = activeIndex >= slides.length - 1 ? "disabled" : "";
  const slideWidth = Math.max(1, Number(activeSlide.width || row?.slide_width || 16));
  const slideHeight = Math.max(1, Number(activeSlide.height || row?.slide_height || 9));
  const slideRatio = slideWidth / slideHeight;
  const slideStyle = `--guide-slide-aspect:${slideWidth} / ${slideHeight};--guide-slide-ratio:${slideRatio.toFixed(6)};`;
  return `
    <div class="guide-slide-player" data-guide-id="${escapeHtml(row.id)}">
      <div class="guide-slide-stage" tabindex="0" aria-label="${escapeHtml(`${row.title || "指南"}第 ${activeSlide.pageNumber} 页`)}" data-annotation-slide-stage="true" style="${escapeHtml(slideStyle)}" ${slideTargetAttrs}>
        <img src="${escapeHtml(activeSlide.image)}" alt="${escapeHtml(activeSlide.title)}" loading="eager" />
      </div>
      <div class="guide-slide-controls" data-content-slide-controls="true" aria-label="幻灯片翻页控制">
        <button class="guide-slide-arrow" type="button" data-content-slide-step="-1" aria-label="上一页" title="上一页" ${previousDisabled}>
          <span aria-hidden="true">‹</span>
        </button>
        <span class="guide-slide-page">第 ${activeSlide.pageNumber} / ${slides.length} 页</span>
        <button class="guide-slide-arrow" type="button" data-content-slide-step="1" aria-label="下一页" title="下一页" ${nextDisabled}>
          <span aria-hidden="true">›</span>
        </button>
      </div>
    </div>
  `;
}

function renderSlidePreviewRail(row) {
  const slides = contentSlides(row);
  if (!slides.length) return "";
  const activeIndex = clampSlideIndex(slides);
  return `
    <div class="guide-thumb-rail guide-thumb-rail-nav" aria-label="幻灯片页面预览">
      ${slides
        .map(
          (slide, index) => {
            const slideTarget = contentSlideUserTarget(row, slide, index);
            return `
            <button class="guide-thumb ${index === activeIndex ? "active" : ""}" type="button" data-content-slide-index="${index}" aria-label="查看第 ${slide.pageNumber} 页" ${annotationTargetAttrsForHtml(slideTarget)}>
              <img src="${escapeHtml(slide.image)}" alt="" loading="lazy" />
              <span>${slide.pageNumber}</span>
            </button>
          `;
          },
        )
        .join("")}
    </div>
  `;
}

function renderContentDetail(selected) {
  if (!selected) return emptyState("请选择内容");
  const slides = contentSlides(selected);
  const activeIndex = clampSlideIndex(slides);
  const activeSlide = slides[activeIndex];
  if (slides.length) {
    return `
      <div class="source-entity-code">${escapeHtml(selected.category || "安全指南")}</div>
      <h2 class="source-entity-title">${escapeHtml(selected.title || "未命名内容")}</h2>
      <p class="source-entity-desc">${escapeHtml(selected.content || selected.note || "本地指南幻灯片视图。")}</p>
      <dl class="guide-detail-list">
        <div><dt>当前页</dt><dd>${escapeHtml(activeSlide ? `${activeSlide.pageNumber} / ${slides.length}` : `0 / ${slides.length}`)}</dd></div>
        <div><dt>视图类型</dt><dd>${escapeHtml(selected.view_type || "slide_deck")}</dd></div>
      </dl>
    `;
  }
  return `
    <div class="source-entity-code">${escapeHtml(selected.view_type || selected.category || "内容")}</div>
    <h2 class="source-entity-title">${escapeHtml(selected.title || "未命名内容")}</h2>
    <p class="source-entity-desc">${escapeHtml(selected.content || selected.note || "首版为索引占位，后续补充预览内容。")}</p>
  `;
}

function findCapabilityItemAndFocuses(targetId) {
  let selected = null;
  let focuses = [];
  const collectCapabilityFocuses = (capability) => list(capability.focuses);
  const collectDomainFocuses = (domain) => list(domain.capabilities).flatMap(collectCapabilityFocuses);
  const collectCategoryFocuses = (category) => list(category.domains).flatMap(collectDomainFocuses);
  for (const category of list(state.capability?.categories)) {
    if (category.id === targetId) {
      selected = category;
      focuses = collectCategoryFocuses(category);
      break;
    }
    for (const domain of list(category.domains)) {
      if (domain.id === targetId) {
        selected = domain;
        focuses = collectDomainFocuses(domain);
        break;
      }
      for (const capability of list(domain.capabilities)) {
        if (capability.id === targetId) {
          selected = capability;
          focuses = collectCapabilityFocuses(capability);
          break;
        }
        const focus = list(capability.focuses).find((item) => item.id === targetId);
        if (focus) {
          selected = focus;
          focuses = [focus];
          break;
        }
      }
      if (selected) break;
    }
    if (selected) break;
  }
  return { selected, focuses: focuses.length ? focuses : focusRows().map((row) => row.item) };
}

function capabilityPathForFocus(focusId) {
  for (const category of list(state.capability?.categories)) {
    for (const domain of list(category.domains)) {
      for (const capability of list(domain.capabilities)) {
        const focus = list(capability.focuses).find((item) => item.id === focusId);
        if (focus) return { category, domain, capability, focus };
      }
    }
  }
  return {};
}

function capabilityAncestorIds(targetId) {
  for (const category of list(state.capability?.categories)) {
    if (category.id === targetId) return [];
    for (const domain of list(category.domains)) {
      if (domain.id === targetId) return [category.id];
      for (const capability of list(domain.capabilities)) {
        if (capability.id === targetId) return [category.id, domain.id];
        if (list(capability.focuses).some((item) => item.id === targetId)) return [category.id, domain.id, capability.id];
      }
    }
  }
  return [];
}

function capabilityCategoryIds() {
  return list(state.capability?.categories)
    .map((category) => category.id)
    .filter(Boolean);
}

function lifecycleProcesses(kind) {
  if (kind === "dev") return list(state.lifecycle?.application_security_development?.processes);
  return list(state.lifecycle?.data_lifecycle?.processes);
}

function contentRows() {
  let rows = list(state.content?.html_documents);
  if (state.activeContentPage === "drawio") rows = list(state.content?.diagram_views);
  if (state.activeContentPage === "ppt") rows = list(state.content?.guide_pages);
  if (state.activeRoute.startsWith("/guides/")) {
    const routeRows = rows.filter((row) => row.route === state.activeRoute);
    return routeRows;
  }
  return rows;
}

function formatNumber(value) {
  const number = Number(value) || 0;
  return number.toLocaleString("zh-CN");
}

function dashboardSummaries() {
  const summary = state.analyticsSummary || {};
  const maintenanceIndex = state.maintenanceIndex || {};
  return {
    dataState: summary.meta?.dataState || summary.compatibility?.sourcePackages?.[0]?.dataState || "loading",
    capabilityMap: summary.businessSummary?.capabilityMap || {},
    standardControls: summary.reconciliationSummary?.standardControls || {},
    dictionaryCounts: maintenanceIndex.section_counts || {},
    knowledgeSummary: state.dashboardKnowledgeSummary || {},
    dictionaryDataState: maintenanceIndex.data_state || maintenanceIndex.dataState || "loading",
    totalFocuses: summary.coverageSummary?.totalFocuses ?? summary.meta?.stats?.focusCount,
  };
}

// These are per-tab display choices. No project summary or visit is persisted.
const shellDashboard = {
  issueGroup: "", projectOrder: "active", projects: null, visits: [], request: 0,
  pendingServiceId: null, serviceOrigin: null, focusRestore: null,
};

function loadDashboardProjects({ force = false } = {}) {
  if (!force && shellDashboard.projects) return shellDashboard.projects;
  const client = window.sapdDataClient;
  const validRows = (rows) => Array.isArray(rows) && rows.every((row) =>
    row?.id && row.route === `/workbench/maturity/${encodeURIComponent(row.id)}`);
  // The older client knows recent updates only. Its snapshot cannot establish
  // current lifecycle counts and is never used on a failed summary request.
  const localUpdates = () => {
    const snapshot = window.sapdComponents?.MaturityAssessmentWorkbench?.dashboardSnapshot?.(3);
    return snapshot?.dataState === "ready" && validRows(snapshot.projects) && snapshot.projects.length
      ? { dataState: "local_updates", recentProjects: snapshot.projects }
      : { dataState: "summary_unavailable" };
  };
  if (typeof client?.getMaturitySummary !== "function") return localUpdates();
  const request = ++shellDashboard.request;
  shellDashboard.projects = { dataState: "loading" };
  Promise.resolve().then(() => client.getMaturitySummary()).then((envelope) => {
    const data = envelope?.data;
    if (request !== shellDashboard.request) return;
    if (data?.dataState === "summary_unavailable") {
      shellDashboard.projects = localUpdates();
      return;
    }
    if (data?.dataState !== "ready" || !Number.isInteger(data.total) || data.total < 0
      || !Number.isInteger(data.inProgress) || data.inProgress < 0 || data.inProgress > data.total
      || !validRows(data.recentProjects) || !validRows(data.recentInProgress)) throw new Error("项目摘要不完整");
    if (request === shellDashboard.request) shellDashboard.projects = data;
  }).catch(() => {
    if (request === shellDashboard.request) shellDashboard.projects = { dataState: "unavailable" };
  }).finally(() => {
    if (request !== shellDashboard.request) return;
    if (state.activeView === "overview") renderOverview();
    if (state.activeRoute === "/workbench") renderWorkbench();
  });
  return shellDashboard.projects;
}

function rememberShellVisit() {
  const visits = window.sapdComponents?.P2ProductWorkspace?.captureVisit?.(state, shellDashboard.visits, environmentObjectPathLabels);
  if (visits) shellDashboard.visits = visits;
}

function resumeShellVisit(visit) {
  if (!visit || deferIssueNavigation(() => resumeShellVisit(visit), visit.title)) return;
  const alias = { measures: "/knowledge/technical-measures", processes: "/knowledge/processes" }[visit.section];
  const capabilityTarget = visit.route === "/capability-mapping" && visit.selectedCapabilityId ? visit : null;
  activateRoute(alias || visit.route, { fromDirectory: visit.fromDirectory, capabilityTarget });
  if (state.activeRoute !== visit.route || capabilityTarget) return;
  if (visit.selectedMaintenanceId) {
    state.selectedMaintenanceId = visit.selectedMaintenanceId;
    if (visit.section === "services") shellDashboard.pendingServiceId = visit.selectedMaintenanceId;
    if (visit.standardFramework) {
      state.activeStandardFramework = visit.standardFramework;
      state.activeStandardTableId = visit.standardTableId;
    }
  } else if (visit.selectedEnvironmentId) {
    state.activeEnvironmentTab = "mapping";
    state.selectedEnvironmentId = visit.selectedEnvironmentId;
    state.selectedEnvironmentSegmentId = visit.selectedEnvironmentSegmentId;
    state.selectedEnvironmentObjectId = visit.selectedEnvironmentObjectId;
    state.environmentCatalogCollapsed = false;
  } else if (visit.selectedProcessId && visit.route === "/development-security") {
    state.selectedDevProcessId = visit.selectedProcessId;
  } else if (visit.selectedProcessId && visit.route === "/data-security") {
    state.selectedDataProcessId = visit.selectedProcessId;
  } else if (visit.route.startsWith("/guides/")) {
    state.activeModelingLanguageTab = visit.tab;
    state.selectedContentId = visit.selectedContentId;
    state.selectedContentSlideIndex = visit.slide;
  }
  renderActiveView();
  updateApplicationShellChrome();
  persistWorkspaceState();
}

// The return context belongs to this service visit, never to a catalogue default.
function captureFocusReturn(service) {
  const target = state.activeUserTarget;
  const selected = capabilityItemById(target?.id);
  if (state.activeRoute !== "/capability-mapping" || !service.dataset.shellServiceId || !service.closest("#detail")
      || !target?.id || target.id !== state.selectedCapabilityId || !target.title || !selected
      || (service.dataset.capabilityRelationFocusId && service.dataset.capabilityRelationFocusId !== target.id)) return null;
  return {
    route: state.activeRoute, selectedCapabilityId: target.id,
    title: target.title, code: text(selected.code).trim(), tab: state.activeCapabilityRelationTab,
    serviceId: service.dataset.shellServiceId, scopeId: service.dataset.shellScopeId,
    scroll: window.sapdComponents.AppShell.captureCapabilityScroll(),
    network: window.sapdComponents?.CapabilityNetwork?.capture?.(service),
  };
}

function restoreFocusVisit(visit) {
  if (state.activeRoute !== visit.route || state.selectedCapabilityId !== visit.selectedCapabilityId
      || state.activeCapabilityRelationTab !== visit.tab) return;
  window.sapdComponents.AppShell.restoreCapabilityScroll(visit);
}

function syncShellShortcuts() {
  const first = shellDashboard.visits[0];
  const resume = $("shellResume");
  if (resume && first) resume.innerHTML = `<button class="shell-resume" type="button" data-shell-visit="0">${window.sapdComponents.shellIcon?.("target", 16) || ""}<span>继续核对 · ${escapeHtml(first.title)}</span></button>`;
  window.sapdComponents.AppShell?.setShellReturn?.(shellReturnContext());
}

function shellReturnContext() {
  if (state.activeView === "overview" || state.activeView === "settings") return null;
  const origin = state.activeRoute === "/knowledge/technical-services" && shellDashboard.serviceOrigin;
  if (origin) {
    const name = origin.code && !origin.title.startsWith(origin.code) ? `${origin.code} ${origin.title}` : origin.title;
    return {
      focus: true, label: origin.code ? `能力映射 · ${origin.code}` : "能力映射",
      title: `返回安全能力映射 · ${name}`,
    };
  }
  if (state.workbenchIssueReturn?.noteId && state.activeRoute !== "/workbench/annotations") {
    return { route: "/workbench/annotations", label: "ISSUE清单", title: "返回ISSUE清单" };
  }
  if (shellDashboard.returnQuery && state.activeView !== "search") {
    const query = globalSearchQueryFromRoute(shellDashboard.returnQuery);
    return { route: shellDashboard.returnQuery, label: "搜索结果", title: query ? `返回搜索结果 · ${query}` : "返回搜索结果" };
  }
  if (state.activeRoute.startsWith("/workbench/maturity/")) {
    const copy = window.sapdComponents.MaturityAssessmentWorkbench?.shellReturnLabel?.();
    return { route: "/workbench/maturity", maturity: true, label: copy?.label || "成熟度评估", title: copy?.title || "返回项目列表" };
  }
  const parent = shellDashboard.catalogueOrigin;
  return parent ? { route: parent.route, label: parent.label, title: `返回${parent.label}` } : null;
}

function renderOverview() {
  const summary = dashboardSummaries();
  const sourceStates = {
    dashboardKnowledgeSummary: summary.knowledgeSummary?.data_state,
    analyticsSummary: summary.dataState,
    maintenanceIndex: summary.dictionaryDataState,
  };
  // The client may resolve a missing-file envelope after a 503. A settled
  // response without ready data needs a retry affordance, not a spinner or zeros.
  summary.unavailable = Object.keys(sourceStates).find((key) => state.packageLoadErrors.has(key)
    || (state.loadedPackages.has(key) && sourceStates[key] !== "ready"));
  if (!state.userNotesLoaded && !state.userNotesLoadPromise) ensureUserNotesLoaded();
  const issueSummary = workbenchIssueSummary(workbenchAllIssueRows());
  window.sapdComponents?.P2ProductWorkspace?.mount($("overviewWorkspace"), {
    summary, issueSummary, issueDataState: userNotesDataState(),
    maturitySummary: loadDashboardProjects(), selectedIssueGroup: shellDashboard.issueGroup,
    projectOrder: shellDashboard.projectOrder,
  });
}

function workbenchRouteType(route = state.activeRoute) {
  const normalized = normalizeAppRoute(route);
  if (normalized === "/workbench/annotations") return "issues";
  if (normalized === "/workbench/maturity") return "maturity";
  if (normalized.startsWith("/workbench/maturity/")) return "maturity-project";
  return "home";
}

function renderWorkbenchHome() {
  if (!state.userNotesLoaded && !state.userNotesLoadPromise) ensureUserNotesLoaded();
  const issueRows = workbenchAllIssueRows();
  return window.sapdComponents.P2ProductWorkspace.renderWorkplace({
    issueSummary: workbenchIssueSummary(issueRows),
    recentIssues: workbenchRecentIssueRows(issueRows, 5),
    issueDataState: userNotesDataState(),
    maturitySummary: loadDashboardProjects(),
    visits: shellDashboard.visits,
  });
}

const WORKBENCH_ISSUE_STATUS_LABELS = {
  todo: "待处理",
  reviewing: "处理中",
  waiting_confirm: "待确认",
  confirmed: "已采纳",
  closed: "已关闭",
  deferred: "已忽略",
};

const WORKBENCH_ISSUE_STATUS_BY_LABEL = Object.fromEntries(
  Object.entries(WORKBENCH_ISSUE_STATUS_LABELS).map(([value, label]) => [label, value]),
);

const WORKBENCH_ISSUE_STATUS_SORT_ORDER = {
  todo: 10,
  reviewing: 20,
  waiting_confirm: 30,
  confirmed: 40,
  deferred: 50,
  closed: 60,
};

const WORKBENCH_ISSUE_PRIORITY_SORT_ORDER = { "未标注": 10, "低": 20, "中": 30, "高": 40 };

const WORKBENCH_ISSUE_PRIORITY_VALUES = ["未标注", "低", "中", "高"];
const WORKBENCH_ISSUE_PRIORITY_TAGS = ["高优先级", "中优先级", "低优先级"];
const WORKBENCH_ISSUE_SEARCH_SCOPE = "workbench:/workbench/annotations";

const WORKBENCH_ISSUE_SORT_COLUMNS = [
  { key: "title", label: "Issue", type: "text", defaultDirection: "asc" },
  { key: "pageObject", label: "所属页面 / 对象", type: "text", defaultDirection: "asc" },
  { key: "status", label: "状态", type: "workflow", defaultDirection: "asc" },
  { key: "priority", label: "优先级", type: "priority", defaultDirection: "asc" },
  { key: "updated", label: "更新时间", type: "time", defaultDirection: "desc" },
];

const WORKBENCH_ISSUE_SORT_COLUMN_MAP = Object.fromEntries(WORKBENCH_ISSUE_SORT_COLUMNS.map((column) => [column.key, column]));

function workbenchIssueStatusLabel(status = "") {
  const normalized = text(status || "todo").trim();
  return WORKBENCH_ISSUE_STATUS_LABELS[normalized] || "状态待核";
}

function workbenchIssueStatusValue(labelOrValue = "") {
  const normalized = text(labelOrValue || "todo").trim();
  return WORKBENCH_ISSUE_STATUS_LABELS[normalized] ? normalized : WORKBENCH_ISSUE_STATUS_BY_LABEL[normalized] || "unknown";
}

function workbenchIssueShortText(value = "", maxLength = 72) {
  const normalized = text(value).replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, Math.max(1, maxLength - 1))}…`;
}

function workbenchIssueUpdatedLabel(note = {}) {
  return window.sapdComponents.UserAnnotationDrawer.noteDate(note.updated_at || note.created_at) || "-";
}

function workbenchIssueTagList(note = {}) {
  return list(note.tags).map((item) => text(item).trim()).filter(Boolean);
}

function workbenchIssuePriority(note = {}) {
  const tags = workbenchIssueTagList(note);
  if (tags.includes("高优先级")) return "高";
  if (tags.includes("中优先级")) return "中";
  if (tags.includes("低优先级")) return "低";
  const haystack = [note.priority, note.severity, note.body, note.object_title, ...tags].map(text).join(" ");
  if (/(高优先级|紧急|严重|阻塞|P0|P1|high|urgent|blocker)/i.test(haystack)) return "高";
  if (/(中优先级|中等优先级|P2|medium|normal)/i.test(haystack)) return "中";
  if (/(低优先级|可后置|low|later)/i.test(haystack)) return "低";
  return "未标注";
}

function workbenchIssueTagsWithPriority(tags = [], priority = "未标注") {
  const normalizedPriority = text(priority || "未标注").trim() || "未标注";
  const nextTags = list(tags)
    .map((item) => text(item).trim())
    .filter((item) => item && !WORKBENCH_ISSUE_PRIORITY_TAGS.includes(item));
  if (normalizedPriority === "高") nextTags.push("高优先级");
  if (normalizedPriority === "中") nextTags.push("中优先级");
  if (normalizedPriority === "低") nextTags.push("低优先级");
  return Array.from(new Set(nextTags));
}

function workbenchIssueTitle(note = {}, index = 0) {
  return workbenchIssueShortText(note.object_title || note.page_title || note.target_ref || `Issue #${index + 1}`, 48);
}

function workbenchIssueObjectLabel(note = {}) {
  const context = annotationNoteContextForDrawer(note);
  return text(context.detailLabel || note.object_title || note.object_type || note.target_ref || "业务对象").trim();
}

function workbenchIssuePageLabel(note = {}) {
  return text(note.page_title || annotationNoteContextForDrawer(note).pageLabel || annotationPageLabel(note.page_route) || note.page_route || "未命名页面").trim();
}

function workbenchIssueTagsLabel(note = {}) {
  const tags = workbenchIssueTagList(note);
  return tags.length ? tags.join(" / ") : "无标签";
}

function workbenchAllIssueRows() {
  const rows = list(state.userNotes)
    .map((note, index) => {
      const statusValue = workbenchIssueStatusValue(note.status);
      const status = workbenchIssueStatusLabel(statusValue);
      const title = workbenchIssueTitle(note, index);
      const body = text(note.body).trim();
      const page = workbenchIssuePageLabel(note);
      const pageRoute = canonicalAnnotationRoute(note.page_route || "/");
      const object = workbenchIssueObjectLabel(note);
      const priority = workbenchIssuePriority(note);
      return {
        id: text(note.id).trim(),
        note,
        title,
        summary: workbenchIssueShortText(body || object || page, 76),
        body,
        page,
        pageRoute,
        object,
        status,
        statusValue,
        priority,
        updated: workbenchIssueUpdatedLabel(note),
        created: workbenchIssueUpdatedLabel({ updated_at: note.created_at }),
        anchorType: text(note.anchor_type || "object").trim() || "object",
        objectType: text(note.object_type || "").trim() || "unknown",
        tags: workbenchIssueTagsLabel(note),
        tagsList: workbenchIssueTagList(note),
      };
    })
    .filter((row) => row.id);
  return rows.sort(compareWorkbenchIssueRows);
}

function workbenchIssueDateValue(issue = {}) {
  const raw = issue.note?.updated_at || issue.note?.created_at;
  const timestamp = raw ? window.sapdComponents.UserAnnotationDrawer.noteInstant(raw) : Date.parse(issue.updated);
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function workbenchRecentIssueRows(rows = workbenchAllIssueRows(), limit = 5) {
  const normalizedLimit = Math.max(0, Number(limit) || 0);
  return [...list(rows)]
    .sort((left, right) => (
      workbenchIssueDateValue(right) - workbenchIssueDateValue(left)
      || text(left.title).localeCompare(text(right.title), "zh-Hans-CN", { numeric: true, sensitivity: "base" })
      || text(left.id).localeCompare(text(right.id), "zh-Hans-CN")
    ))
    .slice(0, normalizedLimit);
}

function workbenchIssueSortText(issue = {}, key = "title") {
  if (key === "pageObject") return `${text(issue.page)} ${text(issue.object)}`.trim();
  return text(issue[key]).trim();
}

function workbenchIssueSortRank(issue = {}, key = "updated") {
  if (key === "updated") return workbenchIssueDateValue(issue);
  if (key === "status") return WORKBENCH_ISSUE_STATUS_SORT_ORDER[issue.statusValue] ?? 999;
  if (key === "priority") return WORKBENCH_ISSUE_PRIORITY_SORT_ORDER[issue.priority] ?? 999;
  return workbenchIssueSortText(issue, key);
}

function compareWorkbenchIssueRows(left, right) {
  const key = WORKBENCH_ISSUE_SORT_COLUMN_MAP[state.workbenchIssueSortKey]?.key || "updated";
  const direction = state.workbenchIssueSortDirection === "asc" ? 1 : -1;
  const leftValue = workbenchIssueSortRank(left, key);
  const rightValue = workbenchIssueSortRank(right, key);
  let result = 0;
  if (typeof leftValue === "number" && typeof rightValue === "number") result = leftValue - rightValue;
  else result = text(leftValue).localeCompare(text(rightValue), "zh-Hans-CN", { numeric: true, sensitivity: "base" });
  if (result !== 0) return result * direction;
  return (
    text(left.title).localeCompare(text(right.title), "zh-Hans-CN", { numeric: true, sensitivity: "base" }) ||
    text(left.id).localeCompare(text(right.id), "zh-Hans-CN")
  );
}

function setWorkbenchIssueSort(key = "updated") {
  const column = WORKBENCH_ISSUE_SORT_COLUMN_MAP[key] || WORKBENCH_ISSUE_SORT_COLUMN_MAP.updated;
  if (state.workbenchIssueSortKey === column.key) {
    state.workbenchIssueSortDirection = state.workbenchIssueSortDirection === "asc" ? "desc" : "asc";
  } else {
    state.workbenchIssueSortKey = column.key;
    state.workbenchIssueSortDirection = column.defaultDirection || "asc";
  }
  state.workbenchPendingDeleteIssueId = "";
}

function workbenchIssueById(noteId = "") {
  const normalized = text(noteId).trim();
  if (!normalized) return null;
  return workbenchAllIssueRows().find((issue) => issue.id === normalized) || null;
}

function workbenchIssueMatchesFilters(issue) {
  const statusFilter = text(state.workbenchIssueStatusFilter || "全部").trim();
  const pageFilter = text(state.workbenchIssuePageFilter || "全部").trim();
  const priorityFilter = text(state.workbenchIssuePriorityFilter || "全部").trim();
  const query = compactAnnotationLookupText(state.workbenchIssueSearch || "");
  if (statusFilter && statusFilter !== "全部" && issue.status !== statusFilter) return false;
  if (pageFilter && pageFilter !== "全部" && issue.pageRoute !== pageFilter) return false;
  if (priorityFilter && priorityFilter !== "全部" && issue.priority !== priorityFilter) return false;
  if (query) {
    const haystack = compactAnnotationLookupText(
      [issue.title, issue.summary, issue.body, issue.page, issue.object, issue.tags, issue.status, issue.priority].join(" "),
    );
    if (!haystack.includes(query)) return false;
  }
  return true;
}

function workbenchIssueRows() {
  const rows = workbenchAllIssueRows();
  const filteredRows = rows.filter(workbenchIssueMatchesFilters);
  const selectedStillVisible = filteredRows.some((issue) => issue.id === state.workbenchSelectedIssueId);
  if (!selectedStillVisible && state.userNotesLoaded && !state.workbenchIssueDraft) state.workbenchSelectedIssueId = "";
  const visibleIds = new Set(filteredRows.map((issue) => issue.id));
  for (const noteId of Array.from(state.workbenchSelectedIssueIds || [])) {
    if (!visibleIds.has(noteId)) state.workbenchSelectedIssueIds.delete(noteId);
  }
  return filteredRows.map((issue) => ({
    ...issue,
    selected: Boolean(state.workbenchSelectedIssueId) && issue.id === state.workbenchSelectedIssueId,
    checked: state.workbenchSelectedIssueIds?.has(issue.id) || false,
  }));
}

function syncWorkbenchIssueSearchNavigation(rows = workbenchIssueRows()) {
  const query = text(state.workbenchIssueSearch).trim();
  if (!query) {
    setPageSearchMatchSet(WORKBENCH_ISSUE_SEARCH_SCOPE, "", []);
    updatePageSearchControls();
    return;
  }
  setPageSearchMatchSet(
    WORKBENCH_ISSUE_SEARCH_SCOPE,
    query,
    rows.map((issue) => ({ id: issue.id, title: issue.title })),
    state.workbenchSelectedIssueId,
  );
  updatePageSearchControls();
}

function moveWorkbenchIssueSearchMatch(delta = 1, query = state.workbenchIssueSearch) {
  const normalizedQuery = text(query).trim();
  if (!normalizedQuery) return false;
  const rows = workbenchIssueRows();
  if (!rows.length) {
    syncWorkbenchIssueSearchNavigation(rows);
    return false;
  }
  if (deferIssueNavigation(() => moveWorkbenchIssueSearchMatch(delta, query), "其他匹配项")) return true;
  const currentIndex = rows.findIndex((issue) => issue.id === state.workbenchSelectedIssueId);
  const origin = currentIndex < 0 && delta < 0 ? 0 : currentIndex;
  const nextIndex = ((origin + Number(delta || 1)) % rows.length + rows.length) % rows.length;
  state.workbenchSelectedIssueId = rows[nextIndex].id;
  state.workbenchPendingDeleteIssueId = "";
  renderWorkbench();
  requestAnimationFrame(() => {
    const safeId = window.CSS?.escape ? window.CSS.escape(state.workbenchSelectedIssueId) : text(state.workbenchSelectedIssueId).replace(/["\\]/g, "\\$&");
    const target = activeWorkbenchReviewPage()?.querySelector(`[data-review-item][data-note-id="${safeId}"]`);
    if (!target) return;
    scrollSearchTargetIntoView(target);
    markPageSearchTarget(target);
    target.classList.add("page-search-target-highlight");
    window.setTimeout(() => target.classList.remove("page-search-target-highlight"), 1800);
  });
  return true;
}

function workbenchIssueSummary(rows = workbenchAllIssueRows()) {
  const statusCount = (statusLabel) => rows.filter((issue) => issue.status === statusLabel).length;
  const highCount = rows.filter((issue) => issue.priority === "高").length;
  const groups = ["todo", "reviewing", "waiting_confirm"].map((status) => {
    const matching = rows.filter((issue) => issue.statusValue === status);
    return { status, label: WORKBENCH_ISSUE_STATUS_LABELS[status], count: matching.length, recent: workbenchRecentIssueRows(matching, 3) };
  });
  return {
    groups,
    activeGroup: groups.find((group) => group.count > 0) || null,
    unknownCount: rows.filter((issue) => issue.statusValue === "unknown").length,
    total: rows.length,
    todoCount: statusCount("待处理"),
    reviewingCount: statusCount("处理中"),
    confirmedCount: statusCount("已采纳"),
    ignoredCount: statusCount("已忽略"),
    closedCount: statusCount("已关闭"),
    waitingCount: statusCount("待确认"),
    highCount,
    latestIssue: workbenchRecentIssueRows(rows, 1)[0] || null,
  };
}

function renderWorkbenchIssueStatusCapsules(summary = workbenchIssueSummary()) {
  const activeStatusFilter = state.workbenchIssueStatusFilter || "全部";
  const activePriorityFilter = state.workbenchIssuePriorityFilter || "全部";
  return [
    ["全部", summary.total, activeStatusFilter === "全部" && activePriorityFilter === "全部"],
    ["待处理", summary.todoCount, activeStatusFilter === "待处理"],
    ["处理中", summary.reviewingCount, activeStatusFilter === "处理中"],
    ["待确认", summary.waitingCount, activeStatusFilter === "待确认"],
    ["已采纳", summary.confirmedCount, activeStatusFilter === "已采纳"],
    ["已忽略", summary.ignoredCount, activeStatusFilter === "已忽略"],
    ["已关闭", summary.closedCount, activeStatusFilter === "已关闭"],
    ["高优先级", summary.highCount, activePriorityFilter === "高"],
  ]
    .map(
      ([label, value, active]) =>
        `<button class="workbench-review-stat ${active ? "is-active" : ""}" type="button" data-review-filter="${escapeHtml(label)}" aria-pressed="${active}"><span>${escapeHtml(label)}</span><strong>${escapeHtml(formatNumber(value))}</strong></button>`,
    )
    .join("");
}

function renderWorkbenchExportStatus() {
  const status = state.workbenchIssueExportStatus || state.userNotesExportStatus;
  if (!status?.message) return "";
  const statusName = text(status.state || "idle").trim();
  return `<div class="workbench-export-status ${statusName ? `is-${escapeHtml(statusName)}` : ""}" title="${escapeHtml(status.outputPath || status.message)}">${escapeHtml(status.message)}</div>`;
}

function syncWorkbenchIssueHeaderControls() {
  const statsHost = $("workbenchIssueHeaderStats");
  const actionsHost = $("workbenchIssueHeaderActions");
  if (!statsHost && !actionsHost) return;
  if (state.activeRoute !== "/workbench/annotations") {
    if (statsHost) statsHost.innerHTML = "";
    if (actionsHost) actionsHost.innerHTML = "";
    return;
  }
  if (statsHost) statsHost.innerHTML = userNotesDataState() === "ready" ? renderWorkbenchIssueStatusCapsules(workbenchIssueSummary(workbenchAllIssueRows())) : "";
  if (actionsHost) {
    const selectedCount = state.workbenchSelectedIssueIds?.size || 0;
    const exporting = Boolean(state.userNotesExporting || state.workbenchIssueExporting || issueWritePending() || userNotesDataState() !== "ready");
    const selectedLabel = state.workbenchIssueExporting ? "导出中..." : `导出所选${selectedCount ? ` ${escapeHtml(formatNumber(selectedCount))}` : ""}`;
    actionsHost.innerHTML = `
      <button class="workbench-prototype-action" type="button" data-user-notes-export>导出全部</button>
      <button class="workbench-prototype-action is-secondary ${state.workbenchIssueExporting ? "is-exporting" : ""}" type="button" data-review-export-selected ${selectedCount && !exporting ? "" : "disabled"} title="${selectedCount ? `导出已选 ${selectedCount} 条 Issue` : "请先勾选需要导出的 Issue"}">${selectedLabel}</button>
      ${renderWorkbenchExportStatus()}
    `;
    syncUserNotesExportButton();
  }
}

function workbenchIssuePageGroups(rows = workbenchAllIssueRows()) {
  const groups = new Map();
  for (const issue of rows) {
    const key = issue.pageRoute || "全部";
    const current = groups.get(key) || { page: issue.page, pageRoute: key, total: 0, todo: 0, latest: "" };
    current.total += 1;
    if (issue.status === "待处理") current.todo += 1;
    current.latest = [current.latest, issue.updated].filter(Boolean).sort().at(-1) || issue.updated;
    groups.set(key, current);
  }
  return Array.from(groups.values()).sort((a, b) => b.total - a.total || a.page.localeCompare(b.page, "zh-Hans-CN"));
}

function workbenchReviewPillTone(value, kind = "status") {
  const normalized = text(value).trim();
  if (kind === "priority") {
    if (normalized === "高") return "is-warn";
    if (normalized === "低") return "is-muted";
    return "";
  }
  if (normalized === "已采纳") return "is-good";
  if (normalized === "待处理" || normalized === "已忽略" || normalized === "已关闭") return "is-muted";
  return "";
}

function renderWorkbenchPill(value, kind = "status") {
  const tone = workbenchReviewPillTone(value, kind);
  return `<span class="workbench-prototype-pill${tone ? ` ${tone}` : ""}">${escapeHtml(value)}</span>`;
}

function renderWorkbenchIssueSortableHead(column) {
  const active = state.workbenchIssueSortKey === column.key;
  const direction = active ? state.workbenchIssueSortDirection : column.defaultDirection;
  const arrow = active ? (direction === "asc" ? "↑" : "↓") : "↕";
  return `
    <button class="workbench-review-sort-button issue-column-${escapeHtml(column.key)} ${active ? "is-active" : ""}" type="button"
      data-review-sort-key="${escapeHtml(column.key)}"
      aria-label="按${escapeHtml(column.label)}排序，当前排序类型：${escapeHtml(column.type)}">
      <span>${escapeHtml(column.label)}</span><small>${escapeHtml(arrow)}</small>
    </button>
  `;
}

function renderWorkbenchIssueQueueHead(issues = []) {
  const selectedVisibleCount = issues.filter((issue) => state.workbenchSelectedIssueIds?.has(issue.id)).length;
  const allVisibleSelected = Boolean(issues.length) && selectedVisibleCount === issues.length;
  return `
    <div class="workbench-review-queue-head" role="row">
      <label class="workbench-review-select-all-shell" title="全选或取消当前筛选下的 Issue">
        <input class="workbench-review-select-all" type="checkbox" data-review-select-all aria-label="全选或取消当前筛选下的 Issue"${allVisibleSelected ? " checked" : ""} />
      </label>
      ${WORKBENCH_ISSUE_SORT_COLUMNS.map(renderWorkbenchIssueSortableHead).join("")}
    </div>
  `;
}

function renderWorkbenchIssueItem(issue, index) {
  return `
    <div class="workbench-review-item ${issue.selected ? "is-active" : ""} ${issue.checked ? "is-checked" : ""}" role="button" tabindex="0" data-review-item
      data-note-id="${escapeHtml(issue.id)}"
      data-title="${escapeHtml(issue.title)}"
      data-body="${escapeHtml(issue.body)}"
      data-page="${escapeHtml(issue.page)}"
      data-page-route="${escapeHtml(issue.pageRoute)}"
      data-object="${escapeHtml(issue.object)}"
      data-status="${escapeHtml(issue.status)}"
      data-status-value="${escapeHtml(issue.statusValue)}"
      data-priority="${escapeHtml(issue.priority)}"
      data-anchor-type="${escapeHtml(issue.anchorType)}"
      data-object-type="${escapeHtml(issue.objectType)}"
      data-tags="${escapeHtml(issue.tags)}"
      data-created="${escapeHtml(issue.created)}"
      data-updated="${escapeHtml(issue.updated)}">
      <input class="workbench-review-checkbox" type="checkbox" aria-label="选择 ${escapeHtml(issue.title)}" data-note-id="${escapeHtml(issue.id)}"${issue.checked ? " checked" : ""} />
      <span class="workbench-review-item-title issue-column-title"><strong>${escapeHtml(issue.title)}</strong><span>${escapeHtml(issue.summary)}</span></span>
      <span class="workbench-review-item-meta issue-column-pageObject">${escapeHtml(issue.page)}<br />${escapeHtml(issue.object)}</span>
      <span class="issue-column-status">${renderWorkbenchPill(issue.status)}</span>
      <span class="issue-column-priority">${renderWorkbenchPill(issue.priority, "priority")}</span>
      <span class="workbench-review-item-meta issue-column-updated">${escapeHtml(issue.updated || `#${index + 1}`)}</span>
    </div>
  `;
}

function workbenchIssuePageObjectLabel(issue = {}) {
  return [issue.page, issue.object].map((item) => text(item).trim()).filter(Boolean).join(" / ") || "-";
}

function renderWorkbenchIssueStatusOptions(activeStatusValue = "todo") {
  const options = Object.entries(WORKBENCH_ISSUE_STATUS_LABELS);
  if (activeStatusValue === "unknown") options.unshift(["unknown", "状态待核"]);
  return options
    .map(([value, label]) => `<option value="${escapeHtml(value)}"${value === activeStatusValue ? " selected" : ""}>${escapeHtml(label)}</option>`)
    .join("");
}

function renderWorkbenchIssuePriorityOptions(activePriority = "未标注") {
  return WORKBENCH_ISSUE_PRIORITY_VALUES
    .map((value) => `<option value="${escapeHtml(value)}"${value === activePriority ? " selected" : ""}>${escapeHtml(value)}</option>`)
    .join("");
}

function renderWorkbenchIssueDeleteDialog() {
  const issue = workbenchIssueById(state.workbenchPendingDeleteIssueId);
  if (!issue?.id) return "";
  const title = escapeHtml(issue.title || "当前 Issue");
  return `<div class="workbench-review-dialog-backdrop" data-review-delete-backdrop><section class="workbench-review-dialog" role="dialog" aria-modal="true" aria-labelledby="workbenchReviewDeleteTitle" aria-describedby="workbenchReviewDeleteDescription"><span class="workbench-review-dialog-kicker">删除确认</span><h3 id="workbenchReviewDeleteTitle">删除 Issue</h3><p id="workbenchReviewDeleteDescription">确认删除「${title}」？此操作会写入本地用户库，删除后不会再出现在 ISSUE清单。</p><div class="workbench-review-dialog-actions"><button class="workbench-prototype-action is-secondary" type="button" data-review-delete-cancel>取消</button><button class="workbench-prototype-action is-danger" type="button" data-review-delete-confirm>确认删除</button></div></section></div>`;
}

function renderWorkbenchIssueDetailInspector(issue = {}) {
  return `
    <div class="workbench-review-form">
      <div class="workbench-review-field"><label>Issue 标题</label><input class="workbench-review-input" value="${escapeHtml(issue.title)}" data-review-field="title" readonly /></div>
      <div class="workbench-review-field"><label>Issue 内容</label><textarea class="workbench-review-textarea" data-review-field="body">${escapeHtml(issue.body)}</textarea></div>
      <div class="workbench-review-form-row">
        <div class="workbench-review-field"><label>状态</label><select class="workbench-review-select" data-review-field="status">${renderWorkbenchIssueStatusOptions(issue.statusValue)}</select></div>
        <div class="workbench-review-field"><label>优先级</label><select class="workbench-review-select" data-review-field="priority">${renderWorkbenchIssuePriorityOptions(issue.priority)}</select></div>
      </div>
      <div class="workbench-review-field">
        <label>关联页面/对象</label>
        <span class="workbench-review-field-value" data-review-field="pageObject">${escapeHtml(workbenchIssuePageObjectLabel(issue))}</span>
        <button class="workbench-prototype-action is-secondary" type="button" data-review-jump="${escapeHtml(issue.id)}">回到原对象</button>
      </div>
      <div class="workbench-review-field"><label>标签</label><span class="workbench-review-field-value" data-review-field="tags">${escapeHtml(issue.tags)}</span></div>
      <div class="workbench-review-field">
        <label>状态流转记录</label>
        <div class="workbench-review-timeline">
          <span>创建：${escapeHtml(issue.created || "-")}</span>
          <span>更新：${escapeHtml(issue.updated || "-")}</span>
          <span>当前状态：${escapeHtml(issue.status)}</span>
        </div>
      </div>
    </div>
  `;
}

function renderWorkbenchIssueDetailActions() {
  return `<div class="workbench-review-inspector-actions"><button class="workbench-prototype-action" type="button" data-review-save>${escapeHtml(state.workbenchIssueSaving ? "保存中" : "保存")}</button><button class="workbench-prototype-action is-secondary" type="button" data-review-cancel>取消</button><button class="workbench-prototype-action is-secondary" type="button" data-review-status-action="confirmed">标记已采纳</button><button class="workbench-prototype-action is-secondary" type="button" data-review-status-action="deferred">忽略</button><button class="workbench-prototype-action is-secondary" type="button" data-review-delete>删除</button></div>`;
}

function renderWorkbenchIssueBatchInspector(selectedRows = []) {
  const statusSummary = Object.values(WORKBENCH_ISSUE_STATUS_LABELS)
    .map((label) => [label, selectedRows.filter((issue) => issue.status === label).length])
    .filter(([, count]) => count > 0);
  const previewRows = selectedRows.slice(0, 5);
  return `
    <div class="workbench-review-batch-panel">
      <div class="workbench-review-batch-summary">
        <strong>已选择 ${escapeHtml(formatNumber(selectedRows.length))} 条 Issue</strong>
        <span>批量操作会写入本地用户库；如需编辑正文，请只打开单条 Issue。</span>
      </div>
      <div class="workbench-review-batch-stats">
        ${statusSummary.map(([label, count]) => `<span>${escapeHtml(label)} <strong>${escapeHtml(formatNumber(count))}</strong></span>`).join("")}
      </div>
      <div class="workbench-review-batch-list" aria-label="已选择的 Issue 摘要">
        ${previewRows.map((issue) => `<span>${escapeHtml(issue.title)}<small>${escapeHtml(workbenchIssuePageObjectLabel(issue))}</small></span>`).join("")}
        ${selectedRows.length > previewRows.length ? `<span class="is-more">还有 ${escapeHtml(formatNumber(selectedRows.length - previewRows.length))} 条</span>` : ""}
      </div>
    </div>
  `;
}

function renderWorkbenchIssueBatchActions() {
  return `<div class="workbench-review-inspector-actions is-batch"><button class="workbench-prototype-action is-secondary" type="button" data-review-bulk-status="closed">全部关闭</button><button class="workbench-prototype-action is-secondary" type="button" data-review-bulk-status="reviewing">改为处理中</button><button class="workbench-prototype-action is-secondary" type="button" data-review-bulk-status="deferred">全部忽略</button><button class="workbench-prototype-action is-secondary" type="button" data-review-bulk-status="confirmed">标记已采纳</button><button class="workbench-prototype-action is-secondary" type="button" data-review-clear-selection>清除选择</button></div>`;
}

function renderIssueReadNotice() {
  if (state.userNotesLoadError) {
    return `<div class="workbench-review-warning" role="alert">Issue 读取失败。${state.userNotes.length ? "仍显示上次读取的记录。" : ""}
      <button type="button" class="workbench-prototype-action is-secondary" data-user-notes-retry>重新读取</button></div>`;
  }
  return `<div class="workbench-review-loading" role="status">正在读取本地 Issue...</div>`;
}

function renderWorkbenchIssueNotice() {
  const notice = state.workbenchIssueNotice;
  if (!notice?.message) return "";
  const showIssue = notice.noteId && userNoteById(notice.noteId);
  return `<div class="workbench-review-warning" role="status" data-review-notice>
    ${escapeHtml(notice.message)}
    ${showIssue ? `<button class="workbench-prototype-action is-secondary" type="button" data-app-route="/workbench/annotations" data-dashboard-issue-id="${escapeHtml(notice.noteId)}">查看该条</button>` : ""}
    ${notice.retryRead ? `<button class="workbench-prototype-action is-secondary" type="button" data-user-notes-retry>重新读取</button>` : ""}
  </div>`;
}

function renderWorkbenchDraftGuard() {
  if (!state.pendingAnnotationAction || !state.workbenchIssueDraft) return "";
  const disabled = issueWritePending() ? " disabled" : "";
  return `<div class="workbench-review-dialog-backdrop"><section class="workbench-review-dialog" role="alertdialog" aria-modal="true" aria-labelledby="workbenchDraftTitle">
    <h3 id="workbenchDraftTitle">当前 Issue 尚未保存</h3>
    <p>将切换到${escapeHtml(state.pendingAnnotationTargetLabel)}。是否保存当前修改？</p>
    ${state.workbenchIssueDraft.error ? `<p role="alert">${escapeHtml(state.workbenchIssueDraft.error)}</p>` : ""}
    <div class="workbench-review-dialog-actions">
      <button class="workbench-prototype-action" type="button" data-annotation-draft-save-switch${disabled}>保存并切换</button>
      <button class="workbench-prototype-action is-secondary" type="button" data-annotation-draft-discard-switch${disabled}>放弃并切换</button>
      <button class="workbench-prototype-action is-secondary" type="button" data-annotation-draft-cancel-switch${disabled}>继续编辑</button>
    </div>
  </section></div>`;
}

function renderWorkbenchIssueZeroState() { return `<div class="workbench-review-zero-state" role="status" aria-live="polite">${renderWorkbenchIssueNotice()}<span class="workbench-prototype-pill is-muted">0 条</span><h3>暂无 Issue</h3><p>当前没有需要处理的 Issue。</p></div>`; }

function renderWorkbenchIssueInspectorContent(issue) { return issue ? renderWorkbenchIssueDetailInspector(issue) : ""; }

function renderWorkbenchIssueInspectorActions(issue) { return issue ? renderWorkbenchIssueDetailActions() : ""; }

function renderWorkbenchIssues() {
  if (!state.userNotesLoaded && !state.userNotesLoadPromise) ensureUserNotesLoaded();
  const allIssues = workbenchAllIssueRows();
  const issues = workbenchIssueRows();
  const summary = workbenchIssueSummary(allIssues);
  const pageGroups = workbenchIssuePageGroups(allIssues);
  const issueState = userNotesDataState();
  if (issueState !== "ready" && !allIssues.length && !state.workbenchIssueDraft) {
    return `<section class="workbench-route-page workbench-issues-route is-empty" aria-label="ISSUE清单">${renderIssueReadNotice()}</section>`;
  }
  const statusOptions = [
    ["全部", "全部状态"],
    ["待处理", "待处理"],
    ["处理中", "处理中"],
    ["待确认", "待确认"],
    ["已采纳", "已采纳"],
    ["已忽略", "已忽略"],
    ["已关闭", "已关闭"],
  ];
  const priorityOptions = [["全部", "全部优先级"], ...WORKBENCH_ISSUE_PRIORITY_VALUES.map((value) => [value, value])];
  const activeStatusFilter = state.workbenchIssueStatusFilter || "全部";
  const activePageFilter = state.workbenchIssuePageFilter || "全部";
  const activePriorityFilter = state.workbenchIssuePriorityFilter || "全部";
  const draft = state.workbenchIssueDraft?.id === state.workbenchSelectedIssueId ? state.workbenchIssueDraft : null;
  const inspectorIssue = draft || workbenchIssueById(state.workbenchSelectedIssueId);
  const hasNoIssueData = issueState === "ready" && summary.total === 0 && !draft;
  const filterChips = [
    activeStatusFilter !== "全部" ? { label: "状态", value: activeStatusFilter } : null,
    activePriorityFilter !== "全部" ? { label: "优先级", value: activePriorityFilter } : null,
    state.workbenchIssueSearch ? { label: "关键词", value: state.workbenchIssueSearch } : null,
  ].filter(Boolean);
  const queueContext = `${formatNumber(issues.length)} / ${formatNumber(summary.total)} 条`;
  if (hasNoIssueData) return `<section class="workbench-route-page workbench-issues-route is-empty" aria-label="ISSUE清单">${renderWorkbenchIssueZeroState()}${renderWorkbenchIssueDeleteDialog()}</section>`;
  const queueRowsMarkup = issues.length ? `${renderWorkbenchIssueQueueHead(issues)}${issues.map(renderWorkbenchIssueItem).join("")}` : `<div class="workbench-review-empty">当前筛选下没有 Issue。</div>`;
  return `
    <section class="workbench-route-page workbench-issues-route" aria-label="ISSUE清单">
      <div class="workbench-review-toolbar" aria-label="Issue 筛选工具条">
        <div class="workbench-review-filter-group">
          <label class="workbench-review-filter-field"><span>状态</span><select class="workbench-review-select" aria-label="状态筛选" data-review-filter-control="status">${statusOptions.map(([value, label]) => `<option value="${escapeHtml(value)}"${value === activeStatusFilter ? " selected" : ""}>${escapeHtml(label)}</option>`).join("")}</select></label>
          <label class="workbench-review-filter-field"><span>优先级</span><select class="workbench-review-select" aria-label="优先级筛选" data-review-filter-control="priority">${priorityOptions.map(([value, label]) => `<option value="${escapeHtml(value)}"${value === activePriorityFilter ? " selected" : ""}>${escapeHtml(label)}</option>`).join("")}</select></label>
          <div class="workbench-review-search-shell">
            <div class="workbench-review-search-control page-search-control" role="search" aria-label="Issue 页面内搜索">
              <label class="page-search-input-shell" for="workbenchIssueSearchInput">
                <span class="capability-search-icon" aria-hidden="true">⌕</span>
                <input id="workbenchIssueSearchInput" class="workbench-review-search" type="search" value="${escapeHtml(state.workbenchIssueSearch || "")}" placeholder="搜索 Issue 标题、内容、页面或对象" aria-label="搜索 Issue 标题、内容、页面或对象" autocomplete="off" data-search-history-kind="workbench-issues" data-review-filter-control="search" />
              </label>
              <span class="page-search-match-status" data-page-search-status="${WORKBENCH_ISSUE_SEARCH_SCOPE}" aria-live="polite"></span>
              <button class="page-search-step" type="button" data-page-search-step="-1" data-page-search-scope="${WORKBENCH_ISSUE_SEARCH_SCOPE}" title="上一个匹配" aria-label="上一个匹配">‹</button>
              <button class="page-search-step" type="button" data-page-search-step="1" data-page-search-scope="${WORKBENCH_ISSUE_SEARCH_SCOPE}" title="下一个匹配" aria-label="下一个匹配">›</button>
            </div>
          </div>
          <button class="workbench-prototype-action is-secondary" type="button" data-review-clear-filters>清除筛选</button>
        </div>
        <div class="workbench-review-active-filters" data-review-filter-state>
          ${
            filterChips.length
              ? filterChips.map((chip) => `<span class="workbench-review-filter-chip"><span>${escapeHtml(chip.label)}</span><strong>${escapeHtml(chip.value)}</strong></span>`).join("")
              : ""
          }
        </div>
      </div>
      <div class="workbench-review-bulkbar" data-review-bulkbar>
        <strong data-review-selection-count>已选 0 条</strong>
        <div class="workbench-review-bulk-actions">
          <button class="workbench-prototype-action is-secondary" type="button" data-review-bulk-status="closed">全部关闭</button>
          <button class="workbench-prototype-action is-secondary" type="button" data-review-bulk-status="reviewing">改为处理中</button>
          <button class="workbench-prototype-action is-secondary" type="button" data-review-bulk-status="deferred">全部忽略</button>
          <button class="workbench-prototype-action is-secondary" type="button" data-review-bulk-status="confirmed">标记已采纳</button>
          <button class="workbench-prototype-action is-secondary" type="button" data-review-clear-selection>清除选择</button>
        </div>
      </div>
      <div class="workbench-prototype-annotation-layout ${inspectorIssue ? "has-inspector" : ""}" data-review-inspector-open="${inspectorIssue ? "true" : "false"}">
        <aside class="workbench-review-scope" aria-label="Issue 范围导航">
          <div class="workbench-review-panel-title">Issue 范围 <span class="workbench-prototype-pill is-muted">${escapeHtml(formatNumber(summary.total))} 条</span></div>
          <button class="workbench-review-scope-row ${activePageFilter === "全部" ? "is-active" : ""}" type="button" data-review-page-route="全部"><strong>全部 Issue</strong><span>${escapeHtml(formatNumber(summary.total))} 条 / ${escapeHtml(formatNumber(summary.todoCount))} 待处理</span></button>
          ${pageGroups
            .map(
              (group) => `
                <button class="workbench-review-scope-row ${activePageFilter === group.pageRoute ? "is-active" : ""}" type="button" data-review-page-route="${escapeHtml(group.pageRoute)}">
                  <strong>${escapeHtml(group.page)}</strong><span>${escapeHtml(formatNumber(group.total))} 条 / ${escapeHtml(formatNumber(group.todo))} 待处理</span>
                </button>
              `,
            )
            .join("")}
        </aside>
        <div class="workspace-resizer workbench-issue-pane-resizer" data-workspace-resize-index="0" role="separator" aria-orientation="vertical" aria-label="调整 Issue 范围和处理队列宽度" title="拖动调整宽度"></div>
        <section class="workbench-review-queue" aria-label="Issue 处理队列">
          <div class="workbench-review-panel-title">Issue 处理队列 <span class="workbench-prototype-pill is-muted" data-review-queue-context>${escapeHtml(queueContext)}</span></div>
          ${issueState === "ready" ? "" : renderIssueReadNotice()}
          ${renderWorkbenchIssueNotice()}
          ${queueRowsMarkup}
        </section>
        ${
          inspectorIssue
            ? `<div class="workspace-resizer workbench-issue-pane-resizer" data-workspace-resize-index="1" role="separator" aria-orientation="vertical" aria-label="调整处理队列和选中 Issue 宽度" title="拖动调整宽度"></div>
              <aside class="workbench-review-inspector" aria-label="Issue 编辑面板" data-review-inspector data-dirty="${Boolean(draft)}" data-note-id="${escapeHtml(inspectorIssue.id)}">
                <div class="workbench-review-panel-title"><span>选中 Issue <span class="workbench-prototype-pill ${draft ? "is-warn" : "is-good"}" data-review-dirty>${draft ? "未保存" : "已保存"}</span></span><button class="workbench-prototype-action is-secondary" type="button" data-review-inspector-close>关闭详情</button></div>
                <div class="workbench-review-warning" data-review-warning role="status"${draft?.error ? "" : " hidden"}>${escapeHtml(draft?.error || "")}</div>
                ${renderWorkbenchIssueInspectorActions(inspectorIssue)}
                <div class="workbench-review-inspector-content" data-review-inspector-scroll>${renderWorkbenchIssueInspectorContent(inspectorIssue)}</div>
              </aside>`
            : ""
        }
      </div>
      ${renderWorkbenchIssueDeleteDialog()}
      ${renderWorkbenchDraftGuard()}
    </section>
  `;
}

function renderWorkbenchMaturity() {
  return window.sapdComponents?.MaturityAssessmentWorkbench?.renderShell?.() || `<section class="maturity-v1-page is-loading"><p>正在准备成熟度评估工作台...</p></section>`;
}

function renderWorkbenchProject() {
  return renderWorkbenchMaturity();
}

function workbenchPanePositions() {
  const page = activeWorkbenchReviewPage();
  if (!page) return null;
  return {
    queue: page.querySelector(".workbench-review-queue")?.scrollTop || 0,
    scope: page.querySelector(".workbench-review-scope")?.scrollTop || 0,
    inspector: page.querySelector("[data-review-inspector-scroll]")?.scrollTop || 0,
  };
}

function restoreWorkbenchPanes(positions, noteId = "") {
  const page = activeWorkbenchReviewPage();
  if (!page || state.activeRoute !== "/workbench/annotations") return;
  if (positions) {
    for (const [key, selector] of [["queue", ".workbench-review-queue"], ["scope", ".workbench-review-scope"], ["inspector", "[data-review-inspector-scroll]"]]) {
      const pane = page.querySelector(selector);
      if (pane) pane.scrollTop = positions[key];
    }
  }
  if (!noteId || state.workbenchSelectedIssueId !== noteId) return;
  const item = activeWorkbenchReviewItem();
  if (item?.dataset.noteId !== noteId) return;
  item.focus({ preventScroll: true });
  if (!positions) item.scrollIntoView({ block: "nearest", inline: "nearest" });
}

function revisitWorkbenchIssue(noteId) {
  if (!noteId || noteId !== state.workbenchSelectedIssueId) return;
  const snapshot = {
    noteId,
    positions: workbenchPanePositions(),
    status: state.workbenchIssueStatusFilter,
    page: state.workbenchIssuePageFilter,
    priority: state.workbenchIssuePriorityFilter,
    search: state.workbenchIssueSearch,
    sort: state.workbenchIssueSortKey,
    direction: state.workbenchIssueSortDirection,
    checked: [...state.workbenchSelectedIssueIds],
  };
  const visit = () => {
    const note = userNoteById(noteId);
    if (!note?.target_ref || !note.page_route || !note.anchor_type) {
      state.workbenchIssueNotice = { message: "原对象定位信息不完整，请核对 Issue 或重新检索。", retryRead: true };
      renderWorkbench();
      return;
    }
    state.workbenchIssueReturn = snapshot;
    jumpToUserNote(note.id);
  };
  if (!deferIssueNavigation(visit, "原对象")) visit();
}

function enterWorkbenchIssues(options) {
  const noteId = text(options.workbenchIssueId).trim();
  const group = WORKBENCH_ISSUE_STATUS_LABELS[options.workbenchIssueStatus];
  const previous = noteId || group || options.resetIssueFilters ? null : state.workbenchIssueReturn;
  state.workbenchIssueReturn = null;
  state.workbenchIssueNotice = null;
  state.workbenchPendingDeleteIssueId = "";
  state.workbenchSelectedIssueIds = new Set(previous?.checked || []);
  state.workbenchSelectedIssueId = previous?.noteId || noteId;
  if (previous || noteId || group || options.resetIssueFilters) {
    state.workbenchIssueStatusFilter = previous?.status || group || "全部";
    state.workbenchIssuePageFilter = previous?.page || "全部";
    state.workbenchIssuePriorityFilter = previous?.priority || "全部";
    state.workbenchIssueSearch = previous?.search || "";
    state.workbenchIssueSortKey = previous?.sort || "updated";
    state.workbenchIssueSortDirection = previous?.direction || "desc";
  }
  state.workbenchIssueRestore = previous || { noteId };
}

function renderWorkbench() {
  const routeType = workbenchRouteType();
  const root = $("workbenchWorkspace");
  const projectPage = routeType === "maturity" || routeType === "maturity-project";
  // The project owns its own redraw cycle, including pending asynchronous imports.
  // Only a changed full route or a new root is a new mount.
  if (projectPage && root?.dataset?.mountedMaturityRoute === state.activeRoute) return;
  const restoring = routeType === "issues" && state.workbenchIssueRestore;
  const positions = routeType === "issues" && !restoring ? workbenchPanePositions() : null;
  const focusedId = positions && document.activeElement?.closest?.("[data-review-item]")?.dataset.noteId;
  if (restoring?.noteId && state.userNotesLoaded) {
    const issue = workbenchIssueById(restoring.noteId);
    if (!issue) state.workbenchIssueNotice = { message: "原 Issue 已不存在，请重新读取清单核对。", retryRead: true };
    else if (!workbenchIssueMatchesFilters(issue)) {
      state.workbenchIssueNotice = { message: "原 Issue 已不符合当前筛选条件。", noteId: issue.id };
    }
  }
  const templates = {
    home: renderWorkbenchHome,
    issues: renderWorkbenchIssues,
    maturity: renderWorkbenchMaturity,
    "maturity-project": renderWorkbenchProject,
  };
  window.sapdComponents?.MaturityAssessmentWorkbench?.unmount?.();
  if (root) delete root.dataset.mountedMaturityRoute;
  setHtml("workbenchWorkspace", (templates[routeType] || renderWorkbenchHome)());
  if (projectPage && root && window.sapdComponents?.MaturityAssessmentWorkbench?.mount) {
    window.sapdComponents.MaturityAssessmentWorkbench.mount({
      root,
      route: state.activeRoute,
      navigate: activateRoute,
    });
    root.dataset.mountedMaturityRoute = state.activeRoute;
  }
  if (routeType === "issues") {
    syncWorkbenchIssueSearchNavigation();
    if (state.workbenchIssueSaving) {
      activeWorkbenchReviewPage()?.querySelectorAll("button, input, select, textarea").forEach((control) => { control.disabled = true; });
    }
    if (restoring && state.userNotesLoaded) {
      state.workbenchIssueRestore = null;
      restoreWorkbenchPanes(restoring.positions, restoring.noteId);
    } else if (positions) restoreWorkbenchPanes(positions, focusedId);
    if (state.pendingAnnotationAction && state.workbenchIssueDraft) {
      activeWorkbenchReviewPage()?.querySelector("[data-annotation-draft-cancel-switch]")?.focus({ preventScroll: true });
    }
  }
  updateWorkbenchReviewSelection();
  syncWorkbenchIssueHeaderControls();
  requestAnimationFrame(updateWorkbenchPaneScrollAffordance);
}

function sourceSearchPlaceholder(section = state.activeMaintenancePage) {
  if (section === "standards") return "搜索标准或控制条款";
  if (section === "capability-directory") return "搜索能力、关注点或编码";
  if (section === "environment-objects") return "搜索信息化环境、环境子类或信息化对象";
  if (section === "application-systems") return "搜索应用系统、类型或组件";
  if (section === "services") return "搜索服务、编码或作用域";
  if (section === "modules") return "搜索模块、编码、服务或作用域";
  if (section === "measures") return "搜索措施、编码、服务或环境对象";
  if (section === "work-functions") return "搜索职能、层级、任务或流程";
  if (section === "references") return "搜索标准任务、岗位或关联职能";
  return "搜索名称、编码、分组或关系";
}

function sourceSearchHistoryKind(section = state.activeMaintenancePage) {
  if (section === "standards") return "standards";
  if (text(state.activeRoute).trim().startsWith("/guides/")) return "guides";
  return "knowledge";
}

function renderSourceLocalSearchToolbar(viewModel = {}, { standardsMode = false } = {}) {
  const components = window.sapdComponents || {};
  const scope = searchScopeForCurrentState();
  const historyKind = sourceSearchHistoryKind(viewModel.section);
  const leading = viewModel.section === "services"
    ? `<span class="r31-scope-heading">${components.shellIcon?.("layers", 16) || ""}按作用域分组</span>`
    : viewModel.section === "capability-directory" ? components.CapabilityDirectoryMaintenanceTable?.renderToolbar?.() || ""
    : standardsMode ? "" : components.MaintenanceShell?.render({ viewModel }) || "";
  return `
    <div class="source-local-search-toolbar page-local-search-toolbar ${standardsMode ? "is-standards" : "is-knowledge"}" aria-label="${standardsMode ? "标准 / 框架局部搜索" : "知识库字典局部搜索"}">
      <div class="source-local-toolbar-leading">${leading}</div>
      <div class="source-catalog-tools page-search-control" role="search" aria-label="${standardsMode ? "标准 / 框架页面内搜索" : "知识库字典页面内搜索"}">
        <label class="page-search-input-shell" for="sourceSearchInput">
          <span class="capability-search-icon" aria-hidden="true">⌕</span>
          <input id="sourceSearchInput" type="search" value="${escapeHtml(state.search || "")}" placeholder="${escapeHtml(sourceSearchPlaceholder(viewModel.section))}" autocomplete="off" data-search-history-kind="${escapeHtml(historyKind)}" />
        </label>
        <span class="page-search-match-status" data-page-search-status="${escapeHtml(scope)}" aria-live="polite"></span>
        <button class="page-search-step" type="button" data-page-search-step="-1" data-page-search-scope="${escapeHtml(scope)}" title="上一个匹配" aria-label="上一个匹配">‹</button>
        <button class="page-search-step" type="button" data-page-search-step="1" data-page-search-scope="${escapeHtml(scope)}" title="下一个匹配" aria-label="下一个匹配">›</button>
      </div>
    </div>
  `;
}

function activeWorkbenchReviewPage() {
  return $("workbenchWorkspace")?.querySelector(".workbench-route-page[aria-label='ISSUE清单']") || null;
}

function updateWorkbenchPaneScrollAffordance() {
  const page = activeWorkbenchReviewPage();
  if (!page) return;
  page.querySelectorAll(".workbench-review-scope, .workbench-review-queue, .workbench-review-inspector").forEach((pane) => {
    const scrollTarget = pane.matches(".workbench-review-inspector") ? pane.querySelector("[data-review-inspector-scroll]") || pane : pane;
    const hasOverflow = scrollTarget.scrollHeight > scrollTarget.clientHeight + 2;
    pane.classList.toggle("has-scroll-overflow", hasOverflow);
  });
}

function activeWorkbenchReviewItem() {
  return activeWorkbenchReviewPage()?.querySelector("[data-review-item].is-active") || null;
}

function updateWorkbenchReviewSelection() {
  const page = activeWorkbenchReviewPage();
  if (!page) {
    syncWorkbenchIssueHeaderControls();
    return;
  }
  const checkedIds = Array.from(page.querySelectorAll(".workbench-review-checkbox:checked"))
    .map((checkbox) => text(checkbox.dataset.noteId).trim())
    .filter(Boolean);
  state.workbenchSelectedIssueIds = new Set(checkedIds);
  const checkedCount = state.workbenchSelectedIssueIds.size;
  const visibleCheckboxes = Array.from(page.querySelectorAll(".workbench-review-checkbox"));
  const selectAll = page.querySelector("[data-review-select-all]");
  if (selectAll) {
    selectAll.checked = Boolean(visibleCheckboxes.length) && checkedCount === visibleCheckboxes.length;
    selectAll.indeterminate = checkedCount > 0 && checkedCount < visibleCheckboxes.length;
    selectAll.disabled = visibleCheckboxes.length === 0;
  }
  const bulkbar = page.querySelector("[data-review-bulkbar]");
  const counter = page.querySelector("[data-review-selection-count]");
  if (counter) counter.textContent = `已选 ${checkedCount} 条`;
  if (bulkbar) bulkbar.hidden = checkedCount === 0;
  syncWorkbenchIssueHeaderControls();
  updateWorkbenchPaneScrollAffordance();
}

function workbenchDraftFromInspector(inspector) {
  const id = text(inspector?.dataset.noteId).trim();
  if (!id || id !== state.workbenchSelectedIssueId) return null;
  const issue = state.workbenchIssueDraft?.id === id ? state.workbenchIssueDraft : workbenchIssueById(id);
  if (!issue) return null;
  const field = (key) => inspector.querySelector(`[data-review-field="${key}"]`)?.value;
  return {
    ...issue,
    body: field("body") ?? issue.body,
    statusValue: field("status") ?? issue.statusValue,
    priority: field("priority") ?? issue.priority,
    error: "",
  };
}

function setWorkbenchReviewDirty(isDirty) {
  const inspector = activeWorkbenchReviewPage()?.querySelector("[data-review-inspector]");
  if (!inspector || issueWritePending()) return;
  state.workbenchIssueDraft = isDirty ? workbenchDraftFromInspector(inspector) : null;
  inspector.dataset.dirty = isDirty ? "true" : "false";
  const dirtyPill = inspector.querySelector("[data-review-dirty]");
  if (dirtyPill) {
    dirtyPill.textContent = isDirty ? "未保存" : "已保存";
    dirtyPill.classList.toggle("is-warn", isDirty);
    dirtyPill.classList.toggle("is-good", !isDirty);
  }
}

function setWorkbenchReviewWarning(message, visible = true) {
  const warning = activeWorkbenchReviewPage()?.querySelector("[data-review-warning]");
  if (!warning) return;
  warning.textContent = message;
  warning.hidden = !visible;
}

function cancelWorkbenchReviewInspector() {
  if (issueWritePending()) return;
  const wasDirty = Boolean(state.workbenchIssueDraft);
  state.workbenchIssueDraft = null;
  state.workbenchPendingDeleteIssueId = "";
  renderWorkbench();
  setWorkbenchReviewWarning(wasDirty ? "已恢复为上次保存内容。" : "当前 Issue 没有未保存修改。");
}

function closeWorkbenchReviewInspector() {
  const noteId = state.workbenchSelectedIssueId;
  if (!noteId || deferIssueNavigation(closeWorkbenchReviewInspector, "关闭详情")) return false;
  state.workbenchSelectedIssueId = "";
  state.workbenchPendingDeleteIssueId = "";
  renderWorkbench();
  requestAnimationFrame(() => activeWorkbenchReviewPage()?.querySelector(`[data-review-item][data-note-id="${CSS.escape(noteId)}"]`)?.focus({ preventScroll: true }));
  return true;
}

function selectWorkbenchReviewItem(reviewItem) {
  const noteId = text(reviewItem?.dataset.noteId).trim();
  if (!noteId || noteId === state.workbenchSelectedIssueId) return false;
  const select = () => {
    if (!userNoteById(noteId)) return;
    state.workbenchSelectedIssueId = noteId;
    state.workbenchPendingDeleteIssueId = "";
    state.workbenchIssueNotice = null;
    renderWorkbench();
    restoreWorkbenchPanes(null, noteId);
  };
  if (deferIssueNavigation(select, "其他 Issue")) return false;
  select();
  return true;
}

async function saveWorkbenchReviewInspector() {
  if (state.workbenchIssueSaving || state.userWriteStatus.savingNote) return false;
  const inspector = activeWorkbenchReviewPage()?.querySelector("[data-review-inspector]");
  const draft = workbenchDraftFromInspector(inspector);
  if (!draft) return false;
  state.workbenchIssueDraft = draft;
  const noteId = draft.id;
  const body = text(draft.body).trim();
  const status = draft.statusValue;
  const tags = workbenchIssueTagsWithPriority(draft.tagsList, draft.priority);
  if (!body || !WORKBENCH_ISSUE_STATUS_LABELS[status]) {
    draft.error = !body ? "请填写 Issue 内容。" : "请核对并选择有效状态。";
    renderWorkbench();
    return false;
  }
  state.workbenchIssueSaving = true;
  state.workbenchIssueNotice = null;
  renderWorkbench();
  try {
    const response = await window.sapdDataClient.updateUserNote(noteId, { body, status, tags });
    const note = noteFromWriteResponse(response, { noteId, status });
    upsertNoteInState(note);
    state.workbenchIssueDraft = null;
    const saved = workbenchIssueById(noteId);
    if (!saved || !workbenchIssueMatchesFilters(saved)) {
      state.workbenchIssueNotice = { message: "已保存。该条 Issue 已退出当前筛选。", noteId };
    }
    return true;
  } catch (error) {
    draft.error = `保存失败。${text(error?.message || "请检查本地服务后重试。")}`;
    return false;
  } finally {
    state.workbenchIssueSaving = false;
    renderWorkbench();
  }
}

async function handleWorkbenchIssueBulkStatus(statusValue = "") {
  if (!WORKBENCH_ISSUE_STATUS_LABELS[statusValue] || issueWritePending()) return;
  const noteIds = [...state.workbenchSelectedIssueIds].map((id) => text(id).trim()).filter(Boolean);
  if (!noteIds.length) return;
  if (deferIssueNavigation(() => handleWorkbenchIssueBulkStatus(statusValue), "批量更新")) return;
  const dataClient = window.sapdDataClient;
  state.workbenchIssueSaving = true;
  state.workbenchIssueNotice = { message: `正在批量更新 ${noteIds.length} 条 Issue…` };
  renderWorkbench();
  try {
    const results = await Promise.allSettled(noteIds.map(async (noteId) => {
      const response = await dataClient.updateUserNote(noteId, { status: statusValue });
      return noteFromWriteResponse(response, { noteId, status: statusValue });
    }));
    const failedIds = [];
    results.forEach((result, index) => {
      if (result.status === "fulfilled") upsertNoteInState(result.value);
      else failedIds.push(noteIds[index]);
    });
    const succeeded = noteIds.length - failedIds.length;
    state.workbenchSelectedIssueIds = new Set(failedIds);
    state.workbenchSelectedIssueId = "";
    let message = `已更新 ${succeeded} 条 Issue。`;
    if (failedIds.length) {
      message += `${failedIds.length} 条未确认成功。`;
      // Read back only after all requests settled. Never count a failed envelope as a successful write.
      const synced = await ensureUserNotesLoaded({ force: true });
      const visible = workbenchIssueRows().filter((issue) => issue.checked).length;
      if (visible) message += `已保留勾选 ${visible} 条，可重试。`;
      if (visible < failedIds.length) message += "部分记录已不存在或退出当前筛选，请核对清单。";
      if (!synced) message += "重新读取失败，仍显示上次记录。";
    }
    state.workbenchIssueNotice = { message, failedIds };
  } finally {
    state.workbenchIssueSaving = false;
    renderWorkbench();
  }
}

function handleWorkbenchIssueDelete() {
  const noteId = state.workbenchSelectedIssueId;
  if (!noteId || issueWritePending() || !userNoteById(noteId)) return;
  state.workbenchPendingDeleteIssueId = noteId;
  renderWorkbench();
}

async function confirmWorkbenchIssueDelete() {
  const noteId = state.workbenchPendingDeleteIssueId;
  if (!noteId || noteId !== state.workbenchSelectedIssueId || issueWritePending()) return;
  state.workbenchIssueSaving = true;
  renderWorkbench();
  try {
    await deleteVerifiedUserNote(noteId);
    state.workbenchIssueDraft = null;
    state.workbenchSelectedIssueId = "";
    state.workbenchSelectedIssueIds.delete(noteId);
    state.workbenchIssueNotice = { message: "Issue 已删除。" };
  } catch (error) {
    state.workbenchIssueNotice = { message: `删除失败。${text(error?.message || "请检查本地服务。")}`, retryRead: true };
  } finally {
    state.workbenchPendingDeleteIssueId = "";
    state.workbenchIssueSaving = false;
    renderWorkbench();
  }
}

function mountAppShellComponents() {
  const components = window.sapdComponents || {};
  components.AppShell?.mountApplicationShell?.({
    activeRoute: state.activeRoute,
    activeModelingLanguageTab: state.activeModelingLanguageTab,
    activeEnvironmentTab: state.activeEnvironmentTab,
  });
  components.AppShell?.mountCapabilityWorkspace($("capabilityWorkspace"));
  syncMcpTopbarStatus();
  if ($("localModeStatus")) setHtml("localModeStatus", "");
  components.AppShell?.hydrateLicenseStatus?.();
  syncUserNotesExportButton();
}

function applyRouteTarget(target = {}) {
  if (target.maintenancePage) {
    state.activeMaintenancePage = target.maintenancePage;
    state.selectedMaintenanceId = null;
  }
  if (target.referenceTab) state.activeReferenceTab = target.referenceTab;
  if (target.standardFramework) {
    if (state.activeStandardFramework !== target.standardFramework) state.activeStandardTableId = "";
    state.activeStandardFramework = target.standardFramework;
    state.selectedMaintenanceId = null;
  }
  if (target.standardTableId) state.activeStandardTableId = target.standardTableId;
  if (target.contentPage) {
    state.activeContentPage = target.contentPage;
    state.selectedContentId = null;
    state.selectedContentSlideIndex = 0;
  }
}

function normalizeAppRoute(route) {
  const value = text(route).trim();
  if (!value) return "/";
  const withoutHash = value.startsWith("#") ? value.slice(1) : value;
  const withoutQuery = withoutHash.split("?")[0];
  const normalized = withoutQuery.startsWith("/") ? withoutQuery : `/${withoutQuery}`;
  return normalized.replace(/\/+$/, "") || "/";
}

function routeQueryString(route) {
  const value = text(route).trim();
  if (!value) return "";
  const withoutHash = value.startsWith("#") ? value.slice(1) : value;
  const queryStart = withoutHash.indexOf("?");
  if (queryStart < 0) return "";
  const query = withoutHash.slice(queryStart + 1).split("#")[0];
  return query ? `?${query}` : "";
}

function globalSearchRoute(query = state.globalSearch) {
  const q = text(query).trim();
  return q ? `/search?q=${encodeURIComponent(q)}` : "/search";
}

function globalSearchQueryFromRoute(route = "") {
  const value = text(route).trim();
  const normalizedRoute = value.startsWith("#") ? value.slice(1) : value;
  const query = routeQueryString(normalizedRoute);
  if (!query) return "";
  return text(new URLSearchParams(query.slice(1)).get("q")).trim();
}

function globalSearchQueryFromBrowser() {
  return globalSearchQueryFromRoute(window.location.hash || "");
}

function globalSearchQueryFromLocationSearch() {
  return text(new URLSearchParams(window.location.search || "").get("q")).trim();
}

function resolveRouteTarget(route) {
  const normalized = normalizeAppRoute(route);
  const components = window.sapdComponents || {};
  const shellTarget = components.AppShell?.getRouteTarget?.(normalized);
  if (shellTarget?.route) return shellTarget;

  if (normalized === "/workbench") {
    return { route: "/workbench", view: "workbench" };
  }

  if (normalized.startsWith("/workbench/annotations")) {
    return { route: "/workbench/annotations", view: "workbench" };
  }

  if (normalized.startsWith("/workbench/maturity")) {
    return { route: normalized, view: "workbench" };
  }

  if (normalized.startsWith("/workbench")) {
    return { route: "/workbench", view: "workbench" };
  }

  if (normalized.startsWith("/search")) {
    return { route: "/search", view: "search" };
  }

  return { route: "/", view: "overview" };
}

function routeFromBrowserLocation() {
  const rawHashRoute = text(window.location.hash || "").trim();
  const hashRoute = normalizeAppRoute(rawHashRoute);
  if (hashRoute !== "/") return rawHashRoute.startsWith("#") ? rawHashRoute.slice(1) : rawHashRoute;
  const pathname = window.location.pathname || "/";
  if (pathname.includes("/frontend/capability-browser")) return "/";
  return normalizeAppRoute(pathname);
}

function appRouteBasePath() {
  const pathname = window.location.pathname || "/";
  if (!pathname.includes("/frontend/capability-browser")) return "/";
  return pathname.endsWith("/") ? pathname : `${pathname.replace(/index\.html$/, "").replace(/\/+$/, "")}/`;
}

function routePreservesQuery(route) {
  const normalized = normalizeAppRoute(route);
  return normalized === "/search" || normalized === "/guides";
}

function syncBrowserRoute(route, { replace = false, fromDirectory = false } = {}) {
  const normalized = normalizeAppRoute(route);
  const query = routePreservesQuery(normalized) ? routeQueryString(route) : "";
  const nextHash = normalized === "/" ? "" : `#${normalized}${query}`;
  const nextPath = appRouteBasePath();
  const same = window.location.pathname === nextPath && window.location.hash === nextHash;
  if (same && Number.isInteger(window.history.state?.sapdDepth)) return;
  const nextUrl = `${nextPath}${window.location.search}${nextHash}`;
  const depth = Number(window.history.state?.sapdDepth || 0);
  if (replace || same) window.history.replaceState({ route: normalized, sapdDepth: depth }, "", nextUrl);
  else window.history.pushState({
    route: normalized, sapdDepth: depth + 1, r42FromDirectory: fromDirectory, sapdPreviousRoute: routeFromBrowserLocation(),
  }, "", nextUrl);
  state.activeRouteDepth = window.history.state.sapdDepth;
  window.sapdComponents?.AppShell?.updateDirectoryBackLink?.(normalized);
}

function browserRouteForTarget(target, route) {
  return routePreservesQuery(target.route) ? route : state.activeRoute;
}

function activateRoute(route, options = {}) {
  const target = resolveRouteTarget(route);
  const catalogue = window.sapdComponents?.AppShell?.isCatalogue?.(target.route)
    && !(target.route === "/guides" && new URLSearchParams(routeQueryString(route)).get("collection") === "local");
  const routeChanged = target.route !== state.activeRoute || Boolean(catalogue) !== (state.activeView === "catalogue");
  const directoryReturn = options.fromBrowser && target.route === "/knowledge/capabilities" && window.history?.state?.r42Directory;
  const keepDirectory = directoryReturn && state.activeRoute === "/capability-mapping";
  const isWorkbenchIssueRoute = target.route === "/workbench/annotations";
  const enterIssues = isWorkbenchIssueRoute && (routeChanged || options.workbenchIssueId || options.workbenchIssueStatus || options.resetIssueFilters);
  const origin = state.activeRoute;
  const leavingProject = routeChanged && state.activeView === "workbench" && workbenchRouteType() === "maturity-project";
  // Roll back app-owned entries for either draft without overwriting the previous list.
  const depth = window.history?.state?.sapdDepth;
  const offset = options.fromBrowser && window.history?.go && Number.isInteger(depth) ? state.activeRouteDepth - depth : 0;
  if (offset && state.restoringRouteHistory) return false;
  const resume = () => {
    if (state.activeRoute !== origin) return;
    if (offset) window.history.go(-offset);
    else if (keepDirectory) window.history.back();
    else if (options.resume) options.resume();
    else activateRoute(route, { ...options, fromBrowser: false, returnToFocus: options.returnToFocus || options.fromBrowser });
  };
  const deferScore = () => leavingProject && window.sapdComponents?.MaturityAssessmentWorkbench?.deferNavigation?.(resume);
  const afterIssue = () => {
    if (state.activeRoute === origin && !deferScore()) resume();
  };
  const pendingIssue = !options.skipAnnotationGuard && (routeChanged || enterIssues || target.route === "/search")
    && deferIssueNavigation(afterIssue, target.description || target.route || "新页面");
  if (pendingIssue || deferScore()) {
    if (offset) {
      state.restoringRouteHistory = true;
      window.history.go(offset);
    } else if (keepDirectory) syncBrowserRoute(origin, { fromDirectory: true });
    else if (options.fromBrowser) syncBrowserRoute(state.activeView === "search" ? globalSearchRoute() : origin, { replace: true });
    return false;
  }
  const shell = window.sapdComponents.AppShell;
  if (routeChanged && !options.fromBrowser && !options.replace && (target.route === "/search" || options.capabilityTarget)) {
    shell?.rememberMaintenanceSource?.(state, target.route, captureMaintenanceScrollPosition, shellDashboard);
  }
  const source = routeChanged && options.fromBrowser ? shell?.takeMaintenanceSource?.(target, state.activeRoute) : null;
  if (routeChanged || options.topLevel) {
    state.pendingPageSearchReveal = null;
    shellDashboard.catalogueOrigin = state.activeView === "catalogue" && !options.topLevel
      ? window.sapdComponents.AppShell?.getRouteInfo?.(target.route)?.parent : null;
    if (shellDashboard.catalogueOrigin?.route !== state.activeRoute) shellDashboard.catalogueOrigin = null;
  }
  if (routeChanged && (target.route === "/search" || options.capabilityTarget)) shellDashboard.returnQuery = "";
  if (routeChanged && state.activeView === "search") {
    shellDashboard.returnQuery = !options.fromBrowser && !options.topLevel ? globalSearchRoute(state.globalSearch) : "";
  }
  if (routeChanged && ["/", "/workbench"].includes(target.route)) {
    shellDashboard.projects = null;
    shellDashboard.request++;
  }
  const focusReturn = (options.returnToFocus || options.fromBrowser)
    && state.activeRoute === "/knowledge/technical-services" && shellDashboard.serviceOrigin?.route === target.route
    ? shellDashboard.serviceOrigin : null;
  if (routeChanged || options.topLevel || options.serviceOrigin !== undefined) {
    shellDashboard.serviceOrigin = target.route === "/knowledge/technical-services" ? options.serviceOrigin || null : null;
    shellDashboard.pendingServiceId = null;
  }
  if (routeChanged) {
    hideAnnotationTooltip();
    window.sapdComponents?.StandardFrameworkTable?.hideTooltip?.();
    rememberShellVisit();
  }
  if (routeChanged) resetAnnotationInteraction({ collapse: true, clearDraft: !options.preserveAnnotationDraft });
  if (routeChanged) resetTransientContentOverlaysForRouteChange(target.route);
  if (enterIssues) enterWorkbenchIssues(options);
  state.activeRoute = target.route || "/";
  if (target.route === "/search") {
    const nextSearchQuery = globalSearchQueryFromRoute(route) || globalSearchQueryFromLocationSearch();
    if (state.globalSearch !== nextSearchQuery) {
      state.globalSearchLoadedQuery = "";
      state.globalSearchResultStats = null;
      resetGlobalSearchPageResults();
      state.globalSearchPageFilter = "全部";
      state.globalSearchPageIndex = 1;
    }
    state.globalSearch = nextSearchQuery;
    syncSearchInputs();
  }
  if (!catalogue) applyRouteTarget(target);
  if (source) {
    state.activeMaintenancePage = source.section;
    if (source.framework) state.activeStandardTableId = source.table;
    else state.activeReferenceTab = source.referenceTab;
    state.selectedMaintenanceId = source.selected;
    shellDashboard.serviceOrigin = source.serviceOrigin;
    shellDashboard.catalogueOrigin = source.catalogueOrigin;
    shellDashboard.returnQuery = source.returnQuery;
  }
  if (routeChanged || options.topLevel) {
    window.sapdComponents?.CapabilityDirectoryMaintenanceTable?.prepareReturn?.(directoryReturn);
  }
  if (focusReturn && capabilityItemById(focusReturn.selectedCapabilityId)) {
    state.selectedCapabilityId = focusReturn.selectedCapabilityId;
    state.lastCapabilityRelationSelectionId = focusReturn.selectedCapabilityId;
    state.activeCapabilityRelationTab = focusReturn.tab;
    expandCapabilityAncestors(focusReturn.selectedCapabilityId);
    shellDashboard.focusRestore = focusReturn;
  } else if (routeChanged) shellDashboard.focusRestore = null;
  restoreScopedSearch();
  setActiveView(catalogue ? "catalogue" : target.view || "overview", {
    syncRoute: false,
    skipAnnotationGuard: true,
    environmentTab: options.environmentTab,
    capabilityTarget: options.capabilityTarget,
    maintenanceSource: source,
  });
  if (source) shell.restoreMaintenanceSource(source, state.maintenanceDetail);
  const browserRoute = browserRouteForTarget(target, route);
  if (!options.fromBrowser) {
    syncBrowserRoute(browserRoute, { replace: Boolean(options.replace), fromDirectory: options.fromDirectory });
  } else if (normalizeAppRoute(route) !== state.activeRoute) {
    syncBrowserRoute(state.activeRoute, { replace: true });
  }
  state.activeRouteDepth = window.history?.state?.sapdDepth || 0;
}

function restoreRouteFromLocation() {
  const route = routeFromBrowserLocation();
  // A history traversal can emit both popstate and hashchange. Replaying the same
  // route would replace the row we just focused and reset the selected object.
  if (normalizeAppRoute(route) === state.activeRoute &&
    (state.activeRoute !== "/guides" || (state.activeView === "content") === (new URLSearchParams(routeQueryString(route)).get("collection") === "local")) &&
    (state.activeRoute !== "/search" || globalSearchQueryFromRoute(route) === state.globalSearch)) {
    state.restoringRouteHistory = false;
    state.activeRouteDepth = window.history?.state?.sapdDepth || 0;
    return;
  }
  activateRoute(route, { fromBrowser: true });
}

function openGlobalSearchPage(query = state.globalSearch, options = {}) {
  const nextSearchQuery = text(query).trim();
  if (deferIssueNavigation(() => openGlobalSearchPage(nextSearchQuery, options), "全局搜索")) return;
  state.globalSearch = nextSearchQuery;
  state.globalSearchLoadedQuery = "";
  state.globalSearchOpen = false;
  resetGlobalSearchPageResults();
  state.globalSearchPageFilter = "全部";
  state.globalSearchPageIndex = 1;
  rememberCommittedSearchQuery("global", nextSearchQuery);
  syncSearchInputs();
  renderGlobalSearchPanel();
  activateRoute(globalSearchRoute(state.globalSearch), { replace: Boolean(options.replace) });
}

function routeForCurrentState(view = state.activeView) {
  const components = window.sapdComponents || {};
  if (view === "search") return globalSearchRoute();
  if (view === "settings" && normalizeAppRoute(state.activeRoute).startsWith("/settings")) {
    return normalizeAppRoute(state.activeRoute);
  }
  if (view === "workbench" && normalizeAppRoute(state.activeRoute).startsWith("/workbench")) {
    return normalizeAppRoute(state.activeRoute);
  }
  return (
    components.AppShell?.routeForView?.({
      view,
      activeMaintenancePage: state.activeMaintenancePage,
      activeReferenceTab: state.activeReferenceTab,
      activeContentPage: state.activeContentPage,
      activeStandardFramework: state.activeStandardFramework,
    }) || "/"
  );
}

function updatePageHeaderSummary() {
  const countNode = $("pageHeaderCount");
  if (!countNode) return;
  const badges = list(state.pageHeaderSummary);
  const note = text(state.pageHeaderNote);
  countNode.hidden = !badges.length && !note;
  countNode.innerHTML = [
    ...badges.map(
      (badge) =>
        `<span class="page-title-summary-badge"><strong>${escapeHtml(badge.value)}</strong><span>${escapeHtml(`${badge.unit || ""}${badge.label || ""}`)}</span></span>`,
    ),
    note ? `<span class="page-title-summary-note">${escapeHtml(note)}</span>` : "",
  ].join("");
}

function updateApplicationShellChrome() {
  const components = window.sapdComponents || {};
  syncMcpTopbarStatus();
  components.AppShell?.updateApplicationShell?.({
    activeRoute: state.activeRoute,
    activeView: state.activeView,
    activeModelingLanguageTab: state.activeModelingLanguageTab,
    activeEnvironmentTab: state.activeEnvironmentTab,
  });
  components.ReferenceTables?.refresh?.();
  updatePageHeaderSummary();
  syncWorkbenchIssueHeaderControls();
  syncShellShortcuts();
  syncSearchInputs();
}

function capabilityInnerWidth(workspace) {
  const style = window.getComputedStyle?.(workspace);
  return Math.max(0, workspace.clientWidth - (parseFloat(style?.paddingLeft) || 0) - (parseFloat(style?.paddingRight) || 0));
}

function clampCapabilityCatalogWidth(value, workspace = null) {
  const requested = Math.max(
    DIRECTORY_PANE_METRICS.minWidth,
    Number(value) || DIRECTORY_PANE_METRICS.defaultWidth,
  );
  const availableMaximum = workspace?.clientWidth
    ? Math.max(
        DIRECTORY_PANE_METRICS.minWidth,
        capabilityInnerWidth(workspace) - CAPABILITY_WORKBENCH_MIN_WIDTH - DIRECTORY_PANE_METRICS.handleWidth,
      )
    : DIRECTORY_PANE_METRICS.maxWidth;
  return Math.round(Math.min(DIRECTORY_PANE_METRICS.maxWidth, availableMaximum, requested));
}

function applyCapabilityCatalogState() {
  const workspace = $("capabilityWorkspace");
  const narrow = Boolean(window.matchMedia?.("(max-width: 1099px)")?.matches);
  const collapsed = narrow ? !state.capabilityCatalogNarrowExpanded : state.capabilityCatalogCollapsed;
  workspace?.classList.toggle("catalog-collapsed", collapsed);
  workspace?.classList.toggle("catalog-narrow", narrow);
  if (workspace) {
    const resizer = workspace.querySelector(".workspace-resizer");
    const width = clampCapabilityCatalogWidth(state.capabilityCatalogWidth, workspace);
    const handle = DIRECTORY_PANE_METRICS.handleWidth;
    workspace.style.gridTemplateColumns = collapsed
      ? "0 minmax(0, 1fr)"
      : `${width}px ${resizer ? `${handle}px ` : ""}minmax(0, 1fr)`;
    workspace._paneWidths = !resizer ? null : collapsed
      ? [0, workspace.clientWidth]
      : [width, Math.max(0, capabilityInnerWidth(workspace) - width - handle)];
    resizer?.setAttribute("aria-valuenow", String(width));
  }
  const button = $("toggleCapabilityCatalog");
  if (button) {
    button.textContent = collapsed ? "展开" : "收起目录";
    button.title = collapsed ? "展开安全能力目录" : "收起安全能力目录";
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-expanded", collapsed ? "false" : "true");
  }
  const tab = $("expandCapabilityCatalogTab");
  if (tab) {
    tab.hidden = !collapsed;
    tab.setAttribute("aria-expanded", collapsed ? "false" : "true");
  }
}

function applyDevLifecycleCatalogState() {
  const workspace = $("devLifecycleWorkspace");
  workspace?.classList.remove("catalog-collapsed");
  if (workspace) {
    workspace.style.gridTemplateColumns = "minmax(0, 1fr)";
    workspace._paneWidths = null;
  }
  const button = $("toggleDevLifecycleCatalog");
  if (button) {
    button.hidden = true;
    button.textContent = "";
    button.title = "";
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-expanded", "false");
  }
  const tab = $("expandDevLifecycleCatalogTab");
  if (tab) {
    tab.hidden = true;
    tab.setAttribute("aria-expanded", "false");
  }
}

function environmentAncestorIds(viewModel) {
  const ids = [];
  const environmentId = viewModel?.selectedEnvironment?.id;
  const segmentId = viewModel?.selectedSegment?.id;
  const objectId = viewModel?.selectedObject?.id;
  if (environmentId) ids.push(environmentId);
  if (segmentId) ids.push(segmentId);
  if (objectId && !segmentId) {
    const environment = list(viewModel?.navigationTree).find((row) => row.id === environmentId);
    const segment = list(environment?.segments).find((row) =>
      list(row.objects).some((object) => object.id === objectId),
    );
    if (segment?.id) ids.push(segment.id);
  }
  return ids;
}

function ensureCapabilityCatalogToggle() {
  const paneHead = document.querySelector(".capability-tree-pane .pane-head");
  if (!paneHead || $("toggleCapabilityCatalog")) return;
  const actionGroup = document.createElement("div");
  actionGroup.className = "pane-head-actions shell-directory-actions";
  const toggleButton = document.createElement("button");
  toggleButton.id = "toggleCapabilityCatalog";
  toggleButton.className = "shell-directory-action";
  toggleButton.type = "button";
  toggleButton.title = "收起安全能力目录";
  toggleButton.setAttribute("aria-label", "收起安全能力目录");
  toggleButton.setAttribute("aria-expanded", "true");
  toggleButton.textContent = "收起目录";
  actionGroup.appendChild(toggleButton);
  paneHead.appendChild(actionGroup);
}

function capabilityInitialDataReady() {
  return Boolean(state.capability && (state.loadedPackages.has("capabilityInitial") || state.loadedPackages.has("capabilityWorkbench")));
}

function createCapabilityLoadState(selectedType, selectedId) {
  const item = capabilityItemById(selectedId);
  const loadKey = item ? capabilityWorkspaceViewLoadKeyForItem(item) : "";
  const hasObjectView = capabilityProjectionMatchesSelection(state.capabilityWorkspaceView, item) || capabilityProjectionMatchesSelection(state.capabilityProjection, item);
  const loadState = {
    phase: "initial",
    selectedId,
    selectedType,
    objectViewPending: false,
    focusProjectionPending: false,
    objectViewFailed: false,
    focusProjectionFailed: false,
    blocksDetail: false,
    loadKey,
    retryLoadKey: "",
    loadFailure: null,
    title: "",
    body: "",
  };
  if (item && !hasObjectView) {
    const failure = capabilityLoadFailure(loadKey);
    if (failure) {
      loadState.phase = "object_view_failed";
      loadState.objectViewFailed = true;
      loadState.retryLoadKey = loadKey;
      loadState.loadFailure = failure;
    } else {
      loadState.phase = "object_view_pending";
      loadState.objectViewPending = true;
      ensureCapabilityWorkspaceViewForSelection(selectedId);
    }
  }
  const focusLoadKey = capabilityProjectionLoadKey(selectedId);
  const isFocusProjectionPending =
    selectedType === "capability_focus" &&
    !loadState.objectViewPending &&
    !loadState.objectViewFailed &&
    !capabilityProjectionHasFocus(selectedId);
  if (isFocusProjectionPending) {
    const failure = capabilityLoadFailure(focusLoadKey);
    if (failure) {
      loadState.phase = "focus_projection_failed";
      loadState.focusProjectionFailed = true;
      loadState.retryLoadKey = focusLoadKey;
      loadState.loadFailure = failure;
    } else {
      loadState.phase = "focus_projection_pending";
      loadState.focusProjectionPending = true;
      loadState.retryLoadKey = focusLoadKey;
      ensureCapabilityProjectionForFocus(selectedId);
    }
  }
  return loadState;
}

function resolveCapabilityDetailLoadState(viewModel, loadState) {
  const selected = viewModel.selectedCapability;
  if (!selected) {
    return {
      ...loadState,
      phase: "no_selection",
      blocksDetail: true,
      title: "尚未选择能力对象",
      body: "请从左侧能力目录选择分类、L1、L2 或关注点查看详情。",
    };
  }
  const canRenderInBackground = capabilityLoadStateCanRenderInBackground(viewModel, loadState);
  if (loadState.objectViewPending && state.packageLoads.has(loadState.loadKey)) {
    if (canRenderInBackground) {
      return {
        ...loadState,
        phase: "object_view_pending_background",
        blocksDetail: false,
        title: "正在补全当前能力对象关系数据",
        body: "已先显示当前对象的可用关系视图，后台投影完成后会自动刷新。",
      };
    }
    return {
      ...loadState,
      phase: "object_view_pending",
      blocksDetail: true,
      title: "正在加载当前能力对象关系数据",
      body: "对象级工作区视图加载完成后会自动显示。",
    };
  }
  if (loadState.objectViewFailed || loadState.focusProjectionFailed) {
    if (canRenderInBackground) {
      return {
        ...loadState,
        phase: `${loadState.phase}_background`,
        blocksDetail: false,
        title: loadState.loadFailure?.title || "加载失败：当前能力关系数据",
        body: loadState.loadFailure?.message || "请求结束但没有返回可用数据。已继续显示已有视图数据，可重试加载。",
      };
    }
    return {
      ...loadState,
      blocksDetail: true,
      title: loadState.loadFailure?.title || "加载失败：当前能力关系数据",
      body: loadState.loadFailure?.message || "请求结束但没有返回可用数据。已停止加载态，已回退到已有视图数据，可重试加载。",
    };
  }
  if (loadState.focusProjectionPending && state.packageLoads.has(capabilityProjectionLoadKey(state.selectedCapabilityId))) {
    if (canRenderInBackground) {
      return {
        ...loadState,
        phase: "focus_projection_pending_background",
        blocksDetail: false,
        title: "正在补全当前关注点关系数据",
        body: "已先显示当前关注点的可用关系视图，后台投影完成后会自动刷新。",
      };
    }
    return {
      ...loadState,
      phase: "focus_projection_pending",
      blocksDetail: true,
      title: "正在加载当前关注点关系数据",
      body: "关系投影加载完成后会自动显示。",
    };
  }
  return { ...loadState, phase: "ready", blocksDetail: false };
}

function capabilityViewModelHasRenderableDetail(viewModel) {
  if (!viewModel?.selectedCapability?.id) return false;
  if (viewModel.localRelationMap?.focus?.id || viewModel.localRelationMap?.focus?.code) return true;
  if (viewModel.capabilityOverview?.selected?.id || list(viewModel.capabilityOverview?.children).length) return true;
  if (viewModel.detailInspector) return true;
  return Boolean(list(viewModel.technicalMappingRows).length || list(viewModel.managementMappingRows).length || list(viewModel.standardMappingRows).length);
}

function capabilityLoadStateCanRenderInBackground(viewModel, loadState) {
  if (!capabilityViewModelHasRenderableDetail(viewModel)) return false;
  const selected = viewModel?.selectedCapability || null;
  if (selected?.type !== "capability_focus") return true;
  const item = capabilityItemById(loadState.selectedId || selected.id);
  const objectView = currentCapabilityObjectView();
  return Boolean(
    item?.id &&
      viewModel.localRelationMapSource === "backend_projection" &&
      capabilityProjectionMatchesSelection(objectView, item) &&
      capabilityObjectViewHasFocus(objectView, item.id),
  );
}

function capabilityManagementForViewModel() {
  const maintenanceKnowledge = state.maintenanceKnowledge || {};
  const maintenanceIndex = state.maintenanceIndex || maintenanceKnowledge.maintenance_index || maintenanceKnowledge.maintenanceIndex || null;
  return mergeSharedLookups({
    ...maintenanceKnowledge,
    maintenance_index: maintenanceIndex,
    stats: {
      ...(maintenanceIndex?.stats || {}),
      ...(maintenanceKnowledge.stats || {}),
    },
    section_counts: {
      ...(maintenanceIndex?.section_counts || {}),
      ...(maintenanceKnowledge.section_counts || {}),
    },
  });
}

function buildCapabilityViewModel(viewModels) {
  const capabilityWorkbenchViewModel =
    viewModels.buildCapabilityWorkbenchViewModel?.({ workbench: state.capabilityWorkbench }) || state.capabilityWorkbenchViewModel;
  state.capabilityWorkbenchViewModel = capabilityWorkbenchViewModel;
  return viewModels.buildCapabilityWorkspaceViewModel({
    capabilityWorkbench: state.capabilityWorkbench,
    capabilityWorkbenchViewModel,
    capabilityTree: state.capability,
    capabilityProjection: currentCapabilityObjectView(),
    management: capabilityManagementForViewModel(),
    standards: state.standards,
    selectedCapabilityId: state.selectedCapabilityId,
    search: state.search,
    relationshipFilters: state.relationshipFilters,
  });
}

function capabilitySearchDirectMatches(viewModel, query = state.search) {
  const normalizedQuery = text(query).trim();
  if (!normalizedQuery) return [];
  const directRowMatches = (row) =>
    matchesTextQuery(
      normalizedQuery,
      row?.level,
      row?.code,
      row?.title,
      row?.label,
      row?.subtitle,
    );
  return list(viewModel?.navigationTree)
    .filter(directRowMatches)
    .map((row) => ({
      id: row.id,
      title: [row.code, row.title].filter(Boolean).join(" "),
      type: row.type,
    }));
}

function environmentSearchObjectMatches(viewModel, query = state.search) {
  const normalizedQuery = text(query).trim();
  if (!normalizedQuery) return [];
  const rows = [];
  const seen = new Set();
  const addObject = (environment, segment, object) => {
    const objectId = text(object?.id).trim();
    if (!objectId || seen.has(objectId)) return;
    if (
      !matchesTextQuery(
        normalizedQuery,
        environment?.code,
        environment?.title,
        segment?.code,
        segment?.title,
        object?.code,
        object?.title,
        object?.label,
        object?.description,
        object?.searchText,
      )
    ) {
      return;
    }
    seen.add(objectId);
    rows.push({
      id: objectId,
      objectId,
      environmentId: text(environment?.id).trim(),
      segmentId: text(segment?.id).trim(),
      title: [object?.code, object?.title].filter(Boolean).join(" ") || objectId,
      type: "information_object",
    });
  };
  list(viewModel?.navigationTree).forEach((environment) => {
    list(environment?.objects).forEach((object) => addObject(environment, null, object));
    list(environment?.segments).forEach((segment) => {
      list(segment?.objects).forEach((object) => addObject(environment, segment, object));
    });
  });
  return rows;
}

function resolveCapabilitySelection(viewModel) {
  const previousSelectedCapabilityId = state.selectedCapabilityId;
  const query = text(state.search).trim();
  const rowMatchesDirectly = (row) =>
    matchesTextQuery(query, row?.level, row?.code, row?.title, row?.label, row?.subtitle);
  const pending = state.pendingPageSearchReveal;
  const typedSearch = pending?.scope === "capability-mapping" && pending.query === query && pending.selectCapabilityMatch;
  if (query && !shellDashboard.focusRestore && (!state.selectedCapabilityId || typedSearch)) {
    const directMatches = list(viewModel?.navigationTree).filter(rowMatchesDirectly);
    const currentMatch = directMatches.find((row) => row.id === state.selectedCapabilityId);
    const nextRow = currentMatch || directMatches[0];
    if (nextRow?.id && state.selectedCapabilityId !== nextRow.id) {
      state.selectedCapabilityId = nextRow.id;
      if (state.selectedCapabilityId !== previousSelectedCapabilityId) state.activeCapabilityRelationTab = "overview";
    }
  }
  const hadSelectedCapability = Boolean(state.selectedCapabilityId);
  if (!state.selectedCapabilityId) state.selectedCapabilityId = viewModel.selectedCapability?.id || null;
  if (!hadSelectedCapability && viewModel.selectedCapability?.type === "capability_category" && state.selectedCapabilityId) {
    capabilityCategoryIds().forEach((id) => state.expandedCapabilityIds.add(id));
  }
  if (state.selectedCapabilityId && state.expandedSelectionId !== state.selectedCapabilityId) {
    capabilityAncestorIds(state.selectedCapabilityId).forEach((id) => state.expandedCapabilityIds.add(id));
    state.expandedSelectionId = state.selectedCapabilityId;
  }
}

function updateCapabilityPageSearchNavigation(viewModel) {
  const scope = "capability-mapping";
  const query = text(state.search).trim();
  if (!query) {
    clearPageSearchMatchSet(scope);
    updatePageSearchControls();
    return;
  }
  const matches = capabilitySearchDirectMatches(viewModel, query);
  if (matches.length) {
    const activeMatch = matches.find((row) => row.id === state.selectedCapabilityId) || matches[0];
    setPageSearchMatchSet(scope, query, matches, activeMatch?.id || state.selectedCapabilityId);
    if (activeMatch && state.pendingPageSearchReveal?.scope === scope && state.pendingPageSearchReveal?.query === query) {
      const activeIndex = Math.max(0, matches.findIndex((row) => row.id === activeMatch.id));
      state.pendingPageSearchReveal.targetAttribute = "data-capability-id";
      state.pendingPageSearchReveal.targetId = activeMatch.id;
      state.pendingPageSearchReveal.displayIndex = activeIndex;
      state.pendingPageSearchReveal.displayCount = matches.length;
      state.pageSearchNavigation = { scope, query, index: activeIndex, count: matches.length };
    }
  } else {
    clearPageSearchMatchSet(scope);
  }
  updatePageSearchControls();
}

function moveCapabilityPageSearchMatch(delta = 1, query = state.search) {
  const scope = "capability-mapping";
  const matchSet = pageSearchMatchSet(scope, query);
  if (!matchSet?.matches?.length) return false;
  const count = matchSet.matches.length;
  const nav = state.pageSearchNavigation || {};
  const currentIndex = nav.scope === scope && nav.query === text(query).trim() ? Number(nav.index) || 0 : 0;
  const nextIndex = ((currentIndex + delta) % count + count) % count;
  const nextId = matchSet.matches[nextIndex]?.id;
  if (!nextId) return false;
  state.selectedCapabilityId = nextId;
  state.activeCapabilityRelationTab = "overview";
  capabilityAncestorIds(nextId).forEach((id) => state.expandedCapabilityIds.add(id));
  state.pageSearchNavigation = { scope, query: text(query).trim(), index: nextIndex, count };
  state.pendingPageSearchReveal = {
    scope,
    query: text(query).trim(),
    index: 0,
    displayIndex: nextIndex,
    displayCount: count,
    targetAttribute: "data-capability-id",
    targetId: nextId,
  };
  renderCapabilities();
  flushPageSearchReveal();
  return true;
}

function updateEnvironmentPageSearchNavigation(viewModel) {
  const scope = "environment-mapping";
  const query = text(state.search).trim();
  if (!query) {
    clearPageSearchMatchSet(scope);
    updatePageSearchControls();
    return;
  }
  const matches = environmentSearchObjectMatches(viewModel, query);
  if (matches.length) {
    const activeMatch = matches.find((row) => row.objectId === state.selectedEnvironmentObjectId) || matches[0];
    setPageSearchMatchSet(scope, query, matches, activeMatch?.id || state.selectedEnvironmentObjectId);
    if (activeMatch && state.pendingPageSearchReveal?.scope === scope && state.pendingPageSearchReveal?.query === query) {
      const activeIndex = Math.max(0, matches.findIndex((row) => row.id === activeMatch.id));
      state.pendingPageSearchReveal.displayIndex = activeIndex;
      state.pendingPageSearchReveal.displayCount = matches.length;
      state.pageSearchNavigation = { scope, query, index: activeIndex, count: matches.length };
    }
  } else {
    clearPageSearchMatchSet(scope);
  }
  updatePageSearchControls();
}

function moveEnvironmentPageSearchMatch(delta = 1, query = state.search) {
  const scope = "environment-mapping";
  const matchSet = pageSearchMatchSet(scope, query);
  if (!matchSet?.matches?.length) return false;
  const count = matchSet.matches.length;
  const nav = state.pageSearchNavigation || {};
  const currentIndex = nav.scope === scope && nav.query === text(query).trim() ? Number(nav.index) || 0 : 0;
  const nextIndex = ((currentIndex + delta) % count + count) % count;
  const nextMatch = matchSet.matches[nextIndex] || {};
  if (!nextMatch.objectId) return false;
  state.selectedEnvironmentId = nextMatch.environmentId || null;
  state.selectedEnvironmentSegmentId = nextMatch.segmentId || null;
  state.selectedEnvironmentObjectId = nextMatch.objectId;
  state.selectedEnvironmentRowId = null;
  state.pageSearchNavigation = { scope, query: text(query).trim(), index: nextIndex, count };
  state.pendingPageSearchReveal = {
    scope,
    query: text(query).trim(),
    index: 0,
    displayIndex: nextIndex,
    displayCount: count,
  };
  renderEnvironment();
  flushPageSearchReveal();
  return true;
}

function renderCapabilityTree(components, viewModel) {
  setHtml(
    "tree",
    components.DimensionTree?.render({
      navigationTree: viewModel.navigationTree,
      selectedCapabilityId: state.selectedCapabilityId,
      expandedIds: state.expandedCapabilityIds,
      search: state.search,
    }) || emptyState("能力树组件未加载"),
  );
}

function renderCapabilityPendingDetail(loadState) {
  if (!loadState.blocksDetail) return false;
  setHtml("capabilityFocusHeader", "");
  setHtml("capabilityViewControls", "");
  const runtimeState = loadState.phase === "no_selection" ? "no_selection" : loadState.loadFailure ? "error" : "loading";
  const action = loadState.loadFailure
    ? { scope: "capability", key: loadState.retryLoadKey || loadState.loadKey || "", label: "重试加载" }
    : null;
  setHtml(
    "detail",
    runtimeStateHtml(runtimeState, {
      title: loadState.title,
      message: loadState.body,
      action,
    }),
  );
  applyCapabilityCatalogState();
  return true;
}

function renderCapabilityDetail(components, viewModel) {
  const userTarget = capabilityUserTarget(viewModel);
  const capabilityOverview = viewModel.capabilityOverview || {};
  const selectedCapabilityId = viewModel.selectedCapability?.id || "";
  if (selectedCapabilityId && state.lastCapabilityRelationSelectionId !== selectedCapabilityId) {
    state.lastCapabilityRelationSelectionId = selectedCapabilityId;
    if (state.activeCapabilityRelationTab !== "overview") {
      state.activeCapabilityRelationTab = "overview";
      persistWorkspaceState();
    }
  }
  const availableRelationTabs = capabilityOverview.detailPolicy === "overview" ? ["overview", "summary"] : ["overview", "technical", "management", "standard", "summary"];
  if (!availableRelationTabs.includes(state.activeCapabilityRelationTab)) state.activeCapabilityRelationTab = "overview";
  const shouldRenderDetailMatrices = capabilityOverview.detailPolicy !== "overview" && capabilityOverview.detailPolicy !== "mixed_summary";
  setCurrentAnnotationTarget(userTarget);
  setHtml(
    "capabilityFocusHeader",
    components.CapabilityLocalRelationMap?.renderFocusStrip?.(viewModel.localRelationMap, viewModel.focusOverview, capabilityOverview) || "",
  );
  setHtml(
    "capabilityViewControls",
    components.CapabilityLocalRelationMap?.renderTabControls?.(viewModel.localRelationMap, capabilityOverview, state.activeCapabilityRelationTab) || "",
  );
  setHtml(
    "detail",
    `
      ${
        components.CapabilityLocalRelationMap?.render({
          localRelationMap: viewModel.localRelationMap,
          focusOverview: viewModel.focusOverview,
          capabilityOverview,
          activeTab: state.activeCapabilityRelationTab,
          technicalMappingRows: shouldRenderDetailMatrices ? viewModel.technicalMappingRows : [],
          managementMappingRows: shouldRenderDetailMatrices ? viewModel.managementMappingRows : [],
          standardMappingRows: shouldRenderDetailMatrices ? viewModel.standardMappingRows : [],
        }) || emptyState("局部关系图组件未加载")
      }
    `,
  );
  const returning = shellDashboard.focusRestore;
  if (returning && selectedCapabilityId === returning.selectedCapabilityId) {
    shellDashboard.focusRestore = null;
    requestAnimationFrame(() => restoreFocusVisit(returning));
  }
}

function renderCapabilities() {
  const viewModels = window.sapdViewModels;
  const components = window.sapdComponents || {};
  ensureCapabilityCatalogToggle();
  ensureUserFavoritesLoaded();
  const capabilityHasData = Boolean(list(state.capability?.categories).length || list(state.capabilityInitial?.navigator?.tree).length);
  const capabilityRuntimeState = runtimeStateForPackage("capabilityInitial", { hasData: capabilityHasData });
  if (capabilityRuntimeState !== "ready" || !capabilityInitialDataReady()) {
    setHtml(
      "tree",
      runtimePackageStateHtml("capabilityInitial", {
        hasData: capabilityHasData,
        compact: true,
        title: capabilityRuntimeState === "loading" ? "正在加载安全能力目录" : "安全能力目录暂不可用",
      }),
    );
    setHtml("capabilityFocusHeader", "");
    setHtml("capabilityViewControls", "");
    setHtml(
      "detail",
      runtimePackageStateHtml("capabilityInitial", {
        hasData: capabilityHasData,
        title: capabilityRuntimeState === "loading" ? "正在加载安全能力映射数据" : "安全能力映射数据暂不可用",
      }),
    );
    return;
  }
  if (!viewModels?.buildCapabilityWorkspaceViewModel) {
    setHtml("detail", emptyState("能力视图模型未加载"));
    return;
  }
  const selectedType = capabilityItemTypeById(state.selectedCapabilityId);
  let loadState = createCapabilityLoadState(selectedType, state.selectedCapabilityId);
  let viewModel = buildCapabilityViewModel(viewModels);
  const previousSelectedCapabilityId = state.selectedCapabilityId;
  resolveCapabilitySelection(viewModel);
  if (state.selectedCapabilityId !== previousSelectedCapabilityId) {
    viewModel = buildCapabilityViewModel(viewModels);
    loadState = createCapabilityLoadState(capabilityItemTypeById(state.selectedCapabilityId), state.selectedCapabilityId);
    announceCapabilitySelection(state.selectedCapabilityId);
  }
  if (!loadState.selectedId && state.selectedCapabilityId) {
    loadState = createCapabilityLoadState(capabilityItemTypeById(state.selectedCapabilityId), state.selectedCapabilityId);
  }
  renderCapabilityTree(components, viewModel);
  updateCapabilityPageSearchNavigation(viewModel);
  if (renderCapabilityPendingDetail(resolveCapabilityDetailLoadState(viewModel, loadState))) return;
  renderCapabilityDetail(components, viewModel);
  applyCapabilityCatalogState();
  updateCapabilityPageSearchNavigation(viewModel);
}

function renderEnvironmentHeaderTabs() {
  const root = $("environmentHeaderTabs");
  if (!root) return;
  const tabs = [
    { id: "topology", label: "信息化环境视图" },
    { id: "mapping", label: "信息化环境-安全技术" },
  ];
  const activeTab = tabs.some((tab) => tab.id === state.activeEnvironmentTab) ? state.activeEnvironmentTab : "topology";
  root.innerHTML = `
    <div class="maintenance-section-tabs environment-page-tabs" role="tablist" aria-label="信息化环境页面视图">
      ${tabs
        .map(
          (tab) => `
            <button class="maintenance-section-tab ${tab.id === activeTab ? "active" : ""}" type="button" role="tab" aria-selected="${tab.id === activeTab ? "true" : "false"}" data-environment-tab="${escapeHtml(tab.id)}">
              <span>${escapeHtml(tab.label)}</span>
            </button>
          `,
        )
        .join("")}
    </div>
  `;
}

function environmentTreeScrollOwner() {
  return $("environmentDetail")?.querySelector("[data-environment-tree-scroll]");
}

function restoreEnvironmentTreeScroll(previousScrollTop) {
  if (!Number.isFinite(previousScrollTop)) return;
  requestAnimationFrame(() => {
    const tree = environmentTreeScrollOwner();
    if (!tree) return;
    const maxScrollTop = Math.max(0, tree.scrollHeight - tree.clientHeight);
    tree.scrollTop = Math.min(previousScrollTop, maxScrollTop);
  });
}

function renderEnvironment(options = {}) {
  const previousTreeScrollTop = options?.preserveTreeScroll ? environmentTreeScrollOwner()?.scrollTop : null;
  renderEnvironmentHeaderTabs();
  const viewModels = window.sapdViewModels;
  const components = window.sapdComponents || {};
  const environmentHasData = Boolean(list(state.environmentWorkbench?.navigator?.tree).length || Object.keys(state.environmentWorkbench?.objects || {}).length);
  const environmentRuntimeState = runtimeStateForPackage("environmentWorkbench", { hasData: environmentHasData });
  if (environmentRuntimeState !== "ready") {
    setHtml(
      "environmentDetail",
      runtimePackageStateHtml("environmentWorkbench", {
        hasData: environmentHasData,
        title: environmentRuntimeState === "loading" ? "正在加载信息化环境映射数据" : "信息化环境映射数据暂不可用",
      }),
    );
    return;
  }
  if (!viewModels?.buildEnvironmentWorkspaceViewModel) {
    setHtml("environmentDetail", emptyState("信息化环境视图模型未加载"));
    return;
  }
  const environmentWorkbenchViewModel =
    viewModels.buildEnvironmentWorkbenchViewModel?.({ workbench: state.environmentWorkbench }) || state.environmentWorkbenchViewModel;
  state.environmentWorkbenchViewModel = environmentWorkbenchViewModel;
  const viewModel = viewModels.buildEnvironmentWorkspaceViewModel({
    environmentWorkbench: state.environmentWorkbench,
    environmentWorkbenchViewModel,
    management: null,
    selectedObjectId: state.selectedEnvironmentObjectId,
    selectedEnvironmentId: state.selectedEnvironmentId,
    selectedSegmentId: state.selectedEnvironmentSegmentId,
    search: state.search,
  });
  const canSyncEnvironmentSelection = viewModel.selectionSource === "explicit" || viewModel.selectionSource === "search";
  if (canSyncEnvironmentSelection && viewModel.selectedEnvironment?.id && state.selectedEnvironmentId !== viewModel.selectedEnvironment.id) {
    state.selectedEnvironmentId = viewModel.selectedEnvironment.id;
  }
  if (canSyncEnvironmentSelection && viewModel.selectedObject?.id && state.selectedEnvironmentObjectId !== viewModel.selectedObject.id) {
    state.selectedEnvironmentObjectId = viewModel.selectedObject.id;
  }
  if (canSyncEnvironmentSelection && viewModel.selectedSegment?.id && state.selectedEnvironmentSegmentId !== viewModel.selectedSegment.id) {
    state.selectedEnvironmentSegmentId = viewModel.selectedSegment.id;
  }
  if (state.selectedEnvironmentId && state.expandedEnvironmentSelectionId !== `${state.selectedEnvironmentId}:${state.selectedEnvironmentSegmentId || ""}:${state.selectedEnvironmentObjectId || ""}`) {
    environmentAncestorIds(viewModel).forEach((id) => state.expandedEnvironmentIds.add(id));
    state.expandedEnvironmentSelectionId = `${state.selectedEnvironmentId}:${state.selectedEnvironmentSegmentId || ""}:${state.selectedEnvironmentObjectId || ""}`;
  }
  setCurrentAnnotationTarget(environmentUserTarget(viewModel), { pageTitle: "信息化环境安全能力映射" });
  setHtml(
    "environmentDetail",
    `
      ${
        components.EnvironmentLocalRelationMap?.render({
          viewModel,
          selectedRowId: state.selectedEnvironmentRowId,
          selectedEnvironmentId: state.selectedEnvironmentId,
          selectedSegmentId: state.selectedEnvironmentSegmentId,
          selectedObjectId: state.selectedEnvironmentObjectId,
          search: state.search,
          activeTab: state.activeEnvironmentTab,
          expandedIds: state.expandedEnvironmentIds,
          catalogCollapsed: state.environmentCatalogCollapsed,
        }) || emptyState("环境图谱组件未加载")
      }
    `,
  );
  const basemapRoot = $("environmentDetail")?.querySelector("[data-environment-basemap-viewer-svg]");
  if (basemapRoot && components.EnvironmentBasemapViewer?.mount) {
    components.EnvironmentBasemapViewer.mount(basemapRoot);
  }
  bindSpecializedWheelSurfaces($("environmentDetail"));
  components.EnvironmentScopeServiceMatrix?.mount?.($("environmentDetail"));
  restoreEnvironmentTreeScroll(previousTreeScrollTop);
  updateEnvironmentPageSearchNavigation(viewModel);
  updatePageSearchControls();
}

function renderLifecycle(kind) {
  if (kind === "dev") {
    const viewModels = window.sapdViewModels;
    const components = window.sapdComponents || {};
    const devWorkspace = $("devLifecycleWorkspace");
    const devDetailPane = devWorkspace?.querySelector(".lifecycle-detail-pane");
    devWorkspace?.classList.add("dev-lifecycle-workspace");
    devDetailPane?.classList.add("is-hidden");
    applyDevLifecycleCatalogState();
    if (!state.loadedPackages.has("lifecycleWorkbench")) {
      setText("devLifecycleCount", 0);
      setText("devLifecycleType", "LC-AP");
      setText("devLifecyclePageTitle", "");
      if ($("devLifecycleStageSearch")) $("devLifecycleStageSearch").value = state.devLifecycleStageSearch;
      setHtml("devLifecycleNav", emptyState("正在加载开发安全生命周期数据"));
      setHtml("devLifecycleLane", emptyState("正在加载开发安全生命周期关系数据", "当前页面优先加载，完成后会自动显示。"));
      setHtml("devLifecycleDetail", "");
      return;
    }
    if (!viewModels?.buildApplicationSecurityLifecycleViewModel) {
      setHtml("devLifecycleDetail", emptyState("安全开发视图模型未加载"));
      return;
    }
    const lifecycleWorkbenchViewModel =
      viewModels.buildLifecycleWorkbenchViewModel?.({ workbench: state.lifecycleWorkbench }) || state.lifecycleWorkbenchViewModel;
    state.lifecycleWorkbenchViewModel = lifecycleWorkbenchViewModel;
    let viewModel = viewModels.buildApplicationSecurityLifecycleViewModel({
      lifecycleWorkbench: state.lifecycleWorkbench,
      lifecycleWorkbenchViewModel,
      lifecycle: state.lifecycle,
      selectedProcessId: state.selectedDevProcessId,
      search: state.devLifecycleStageSearch,
    });
    const stageQuery = text(state.devLifecycleStageSearch).trim();
    const matchedStages = list(viewModel.stageTree).filter((row) => matchesTextQuery(stageQuery, row.title, row.code, row.order, row.searchText));
    if (stageQuery && matchedStages.length && !matchedStages.some((row) => row.id === viewModel.relationshipSummary?.selectedProcessId)) {
      viewModel = viewModels.buildApplicationSecurityLifecycleViewModel({
        lifecycleWorkbench: state.lifecycleWorkbench,
        lifecycleWorkbenchViewModel,
        lifecycle: state.lifecycle,
        selectedProcessId: matchedStages[0].id,
        search: state.devLifecycleStageSearch,
        selectionSource: "page_search",
      });
    }
    const noStageMatch = Boolean(stageQuery && !matchedStages.length);
    const devRenderSelectedProcessId = viewModel.relationshipSummary?.selectedProcessId || viewModel.selectedProcess?.id || null;
    if (!noStageMatch && !["search_preview", "target_missing", "ambiguous"].includes(viewModel.selection?.status)) state.selectedDevProcessId = devRenderSelectedProcessId;
    updateLifecyclePageSearchNavigation("dev", matchedStages, state.devLifecycleStageSearch);
    setCurrentAnnotationTarget(noStageMatch ? null : lifecycleUserTarget(viewModel, "dev"), { pageTitle: "LC-AP安全开发生命周期" });
    if ($("devLifecycleStageSearch")) $("devLifecycleStageSearch").value = state.devLifecycleStageSearch;
    setText("devLifecyclePageTitle", "");
    setText("devLifecycleCount", viewModel.navigationTree.length);
    setText("devLifecycleType", viewModel.dataState || "LC-AP");
    setHtml(
      "devLifecycleNav",
      components.ApplicationSecurityLifecycle?.renderNavigation({
        stageTree: viewModel.stageTree,
        selectedProcessId: devRenderSelectedProcessId,
        search: state.devLifecycleStageSearch,
      }) || emptyState("安全开发阶段树组件未加载"),
    );
    setHtml(
      "devLifecycleLane",
      noStageMatch ? emptyState("未找到匹配的阶段", "请更换关键词或清空搜索。") : `
        ${components.ApplicationSecurityLifecycle?.renderStageOverview(viewModel) || ""}
        ${components.ApplicationSecurityLifecycle?.renderRelationTable({ rows: viewModel.relationRows, policyRows: viewModel.policyRows, overview: viewModel.stageOverview, searchQuery: state.devLifecycleStageSearch, mode: "dev", selectedStageId: devRenderSelectedProcessId, emptyMessage: viewModel.emptyState }) || ""}
      `,
    );
    setHtml("devLifecycleDetail", "");
    applyDevLifecycleCatalogState();
    updatePageSearchControls();
    return;
  }
  if (kind === "data") {
    const viewModels = window.sapdViewModels;
    const components = window.sapdComponents || {};
    const dataWorkspace = $("dataLifecycleWorkspace");
    const dataDetailPane = dataWorkspace?.querySelector(".lifecycle-detail-pane");
    dataWorkspace?.classList.add("dev-lifecycle-workspace");
    dataDetailPane?.classList.add("is-hidden");
    if (!state.loadedPackages.has("lifecycleWorkbench")) {
      setText("dataLifecycleCount", 0);
      setText("dataLifecycleType", "LC-DT");
      setText("dataLifecyclePageTitle", "");
      if ($("dataLifecycleStageSearch")) $("dataLifecycleStageSearch").value = state.dataLifecycleStageSearch;
      setHtml("dataLifecycleNav", emptyState("正在加载数据生命周期安全数据"));
      setHtml("dataLifecycleMatrix", emptyState("正在加载数据生命周期安全关系数据", "当前页面优先加载，完成后会自动显示。"));
      setHtml("dataLifecycleDetail", "");
      return;
    }
    if (!viewModels?.buildDataSecurityLifecycleViewModel) {
      setHtml("dataLifecycleDetail", emptyState("数据生命周期安全视图模型未加载"));
      return;
    }
    const lifecycleWorkbenchViewModel =
      viewModels.buildLifecycleWorkbenchViewModel?.({ workbench: state.lifecycleWorkbench }) || state.lifecycleWorkbenchViewModel;
    state.lifecycleWorkbenchViewModel = lifecycleWorkbenchViewModel;
    let viewModel = viewModels.buildDataSecurityLifecycleViewModel({
      lifecycleWorkbench: state.lifecycleWorkbench,
      lifecycleWorkbenchViewModel,
      lifecycle: state.lifecycle,
      selectedProcessId: state.selectedDataProcessId,
      search: state.dataLifecycleStageSearch,
    });
    const stageQuery = text(state.dataLifecycleStageSearch).trim();
    const matchedStages = list(viewModel.stageTree).filter((row) => matchesTextQuery(stageQuery, row.title, row.code, row.order, row.searchText));
    if (stageQuery && matchedStages.length && !matchedStages.some((row) => row.id === viewModel.relationshipSummary?.selectedProcessId)) {
      viewModel = viewModels.buildDataSecurityLifecycleViewModel({
        lifecycleWorkbench: state.lifecycleWorkbench,
        lifecycleWorkbenchViewModel,
        lifecycle: state.lifecycle,
        selectedProcessId: matchedStages[0].id,
        search: state.dataLifecycleStageSearch,
        selectionSource: "page_search",
      });
    }
    const noStageMatch = Boolean(stageQuery && !matchedStages.length);
    const dataRenderSelectedProcessId = viewModel.relationshipSummary?.selectedProcessId || viewModel.selectedProcess?.id || null;
    if (!noStageMatch && !["search_preview", "target_missing", "ambiguous"].includes(viewModel.selection?.status)) state.selectedDataProcessId = dataRenderSelectedProcessId;
    updateLifecyclePageSearchNavigation("data", matchedStages, state.dataLifecycleStageSearch);
    setCurrentAnnotationTarget(noStageMatch ? null : lifecycleUserTarget(viewModel, "data"), { pageTitle: "LC-DT数据生命周期安全" });
    if ($("dataLifecycleStageSearch")) $("dataLifecycleStageSearch").value = state.dataLifecycleStageSearch;
    setText("dataLifecyclePageTitle", "");
    setText("dataLifecycleCount", viewModel.navigationTree.length);
    setText("dataLifecycleType", viewModel.dataState || "LC-DT");
    setHtml(
      "dataLifecycleNav",
      components.ApplicationSecurityLifecycle?.renderNavigation({
        stageTree: viewModel.stageTree,
        selectedProcessId: dataRenderSelectedProcessId,
        search: state.dataLifecycleStageSearch,
        kind: "data",
      }) || emptyState("数据生命周期过程树组件未加载"),
    );
    setHtml(
      "dataLifecycleMatrix",
      noStageMatch ? emptyState("未找到匹配的阶段", "请更换关键词或清空搜索。") : `
        ${components.ApplicationSecurityLifecycle?.renderStageOverview(viewModel) || ""}
        ${components.ApplicationSecurityLifecycle?.renderRelationTable({ rows: viewModel.relationRows, policyRows: viewModel.policyRows, overview: viewModel.stageOverview, searchQuery: state.dataLifecycleStageSearch, mode: "data", selectedStageId: dataRenderSelectedProcessId, emptyMessage: viewModel.emptyState }) || ""}
      `,
    );
    setHtml("dataLifecycleDetail", "");
    updatePageSearchControls();
    return;
  }
}

function renderMaintenancePackageState(packageName, { title, loadingTitle = "", hasData = null } = {}) {
  const runtimeState = runtimeStateForPackage(packageName, { hasData });
  if (runtimeState === "ready") return false;
  setText("sourcePageTitle", title);
  setText("sourcePageCount", 0);
  setHtml("maintenanceNavigation", "");
  setHtml(
    "sourceList",
    runtimePackageStateHtml(packageName, {
      hasData,
      compact: true,
      title: runtimeState === "loading" ? loadingTitle || `正在加载${title}` : `${title}暂不可用`,
    }),
  );
  setText("sourceDetailType", "");
  setHtml("sourceDetail", "");
  return true;
}

function captureMaintenanceScrollPosition(enabled = false) {
  if (!enabled) return null;
  const sourceList = $("sourceList");
  const table = window.sapdComponents.AppShell.maintenanceScrollOwner(sourceList);
  const panel = table?.closest?.(".standard-framework-tab-panel");
  return {
    panelId: panel?.dataset.tabPanel,
    frameworkId: panel?.dataset.frameworkId,
    sourceTop: sourceList?.scrollTop || 0,
    tableTop: table?.scrollTop || 0,
    tableLeft: table?.scrollLeft || 0,
    expandedGroupIds: Array.from(table?.querySelectorAll(".standard-group-row.expanded[data-standard-group]") || [])
      .map((row) => text(row.dataset.standardGroup).trim())
      .filter(Boolean),
  };
}

function applySourceSearchInput(input) {
  const { value, selectionStart } = input;
  const apply = () => {
    // A new local filter is not a request to locate the previously inspected row.
    // Explicit search results and Issue jumps carry their own selected IDs.
    shellDashboard.pendingServiceId = null;
    state.selectedMaintenanceId = null;
    scheduleSearchHistoryCommit(input, value);
    setScopedSearch(value);
    queuePageSearchReveal(value);
    renderMaintenance();
    flushPageSearchReveal();
    restoreSearchInputFocus("sourceSearchInput", selectionStart);
  };
  if (deferIssueNavigation(apply, "新的筛选结果")) input.value = state.search;
  else apply();
}

function dismissMaintenanceOnEscape(event) {
  if (event.key !== "Escape" || event.defaultPrevented || event.isComposing
      || state.activeView !== "maintenance" || !state.maintenanceDetail || state.userAnnotationDrawerOpen
      || state.globalSearchOpen || $("app")?.classList.contains("navigation-open")
      || event.target.closest?.("input,textarea,select,[contenteditable=true],[role=dialog],.mcp-status-monitor")) return;
  event.preventDefault();
  $("sourceDetailPane")?.querySelector("[data-shell-auxiliary-dismiss]")?.click();
}

function renderMaintenanceDetail(detail) {
  if (state.maintenanceDetail !== detail || state.activeRoute !== detail.route) return;
  setText("sourceDetailType", detail.panel.type || "详情");
  setHtml("sourceDetail", window.sapdComponents.MaintenanceDetailPanel.render({
    detailPanel: detail.panel,
  }));
}

function renderMaintenance(options = {}) {
  if (state.activeView === "maintenance") {
    hideAnnotationTooltip();
    window.sapdComponents?.StandardFrameworkTable?.hideTooltip?.();
  }
  const previous = options.previousDetail;
  state.maintenanceDetail = null;
  const scrollSnapshot = captureMaintenanceScrollPosition(Boolean(options.preserveTableScroll));
  const viewModels = window.sapdViewModels;
  const components = window.sapdComponents || {};
  const dataClient = window.sapdDataClient;
  if (!previous) components.AppShell?.setAuxiliaryLayerState?.("sourceDetailPane", false);
  ensureUserFavoritesLoaded();
  if (resolveRouteTarget(state.activeRoute).targetMissing) {
    setText("sourcePageTitle", "未定位到标准框架");
    setText("sourcePageCount", 0);
    setHtml("sourceList", emptyState("未定位到原标准框架，请从标准目录重新选择。"));
    setHtml("sourceDetail", "");
    setCurrentAnnotationTarget(null);
    return;
  }
  const standardsHasData = list(state.standards?.frameworks).length > 0;
  if (
    state.activeMaintenancePage === "standards" &&
    renderMaintenancePackageState("standards", {
      title: "标准 / 框架",
      loadingTitle: "正在加载标准 / 框架索引",
      hasData: standardsHasData,
    })
  ) {
    return;
  }
  if (state.activeMaintenancePage !== "standards") {
    if (!state.loadedPackages.has("maintenanceIndex")) {
      loadDataPackage("maintenanceIndex").then(() => {
        if (state.activeView === "maintenance" && state.activeMaintenancePage !== "standards") renderMaintenance();
      });
    }
    if (
      renderMaintenancePackageState("maintenanceIndex", {
        title: "知识库字典",
        loadingTitle: "正在加载知识库字典目录",
        hasData: list(state.maintenanceIndex?.sections).length > 0,
      })
    ) {
      return;
    }
  }
  const maintenanceSectionIds = maintenanceSectionsForPage(state.activeMaintenancePage);
  const missingMaintenanceSectionId = maintenanceSectionIds.find((sectionId) => !isMaintenanceSectionReady(sectionId));
  if (missingMaintenanceSectionId) {
    ensureMaintenanceSectionLoaded(missingMaintenanceSectionId);
    setText("sourcePageTitle", "知识库字典");
    setText("sourcePageCount", 0);
    setHtml("maintenanceNavigation", "");
    setHtml("sourceList", `<div class="maintenance-empty-state">正在加载知识库字典分片...</div>`);
    setText("sourceDetailType", "");
    setHtml("sourceDetail", "");
    return;
  }
  const maintenancePackageNames = maintenancePackagesForPage(state.activeMaintenancePage);
  const missingMaintenancePackageName = maintenancePackageNames.find((packageName) => !state.loadedPackages.has(packageName));
  if (missingMaintenancePackageName) {
    ensureMaintenancePackageLoaded(missingMaintenancePackageName);
    const loadingTitle =
      state.activeMaintenancePage === "capability-directory"
        ? "安全能力清单"
        : state.activeMaintenancePage === "environment-objects"
          ? "信息化环境-对象目录"
        : state.activeMaintenancePage === "application-systems"
          ? "应用系统目录"
          : "知识库字典";
    renderMaintenancePackageState(missingMaintenancePackageName, {
      title: loadingTitle,
      loadingTitle: `正在加载${loadingTitle}数据`,
    });
    return;
  }
  if (
    state.activeMaintenancePage === "capability-directory" &&
    renderMaintenancePackageState("capability", {
      title: "安全能力清单",
      loadingTitle: "正在加载安全能力与关注点目录",
      hasData: list(state.capability?.categories).length > 0,
    })
  ) {
    return;
  }
  if (
    state.activeMaintenancePage === "application-systems" &&
    renderMaintenancePackageState("lifecycle", {
      title: "应用系统目录",
      loadingTitle: "正在加载 LC-AP 应用系统目录",
      hasData: list(state.lifecycle?.application_security_development?.processes).length > 0,
    })
  ) {
    return;
  }
  if (
    state.activeMaintenancePage === "environment-objects" &&
    !(
      dataClient?.isEnvironmentMasterDictionaryEnabled?.()
      && viewModels?.environmentDictionaryCompatibility?.(state.environmentDictionary)?.usable
    )
    && renderMaintenancePackageState("environmentWorkbench", {
        title: "信息化环境-对象目录",
        loadingTitle: "正在加载信息化环境对象树",
        hasData: list(state.environmentWorkbench?.environment_scope_tree || state.environmentWorkbench?.environmentScopeTree).length > 0,
      })
  ) {
    return;
  }
  ensureSupplementalMaintenanceSectionsLoaded(state.activeMaintenancePage);
  if (!viewModels?.buildMaintenanceWorkspaceViewModel) {
    setHtml("sourceList", emptyState("专项维护视图模型未加载"));
    return;
  }
  if (state.activeMaintenancePage === "standards" && dataClient?.getStandardFramework) {
    const frameworkId = state.activeStandardFramework || "mlps-level-3";
    const loadedFramework = state.standards?.loadedFrameworks?.[frameworkId];
    const frameworkLoadError = standardFrameworkLoadError(frameworkId);
    if (!loadedFramework && frameworkLoadError) {
      setHtml(
        "sourceList",
        runtimeStateHtml("error", {
          compact: true,
          title: "标准 / 框架数据加载失败",
          message: "未能读取当前框架数据。当前页面与框架选择会保留，可重新加载。",
          action: { scope: "standard", key: frameworkId, label: "重新加载" },
        }),
      );
      setText("sourceDetailType", "");
      setHtml("sourceDetail", "");
      return;
    }
    if (!loadedFramework) {
      setHtml(
        "sourceList",
        runtimeStateHtml("loading", {
          compact: true,
          title: `正在加载 ${frameworkId} 标准 / 框架数据`,
        }),
      );
      const existingLoad = state.standardFrameworkLoads.get(frameworkId);
      const loadPromise =
        existingLoad ||
        dataClient
          .getStandardFramework(frameworkId)
          .then((envelope) => {
            clearStandardFrameworkLoadError(frameworkId);
            state.standards = {
              ...(state.standards || {}),
              loadedFrameworks: {
                ...(state.standards?.loadedFrameworks || {}),
                [frameworkId]: envelope?.data || { id: frameworkId, rows: [], tabs: [], loaded: true },
              },
            };
          })
          .catch((error) => {
            console.warn(`标准 / 框架加载失败：${frameworkId}`, error);
            setStandardFrameworkLoadError(frameworkId, error);
          })
          .finally(() => {
            state.standardFrameworkLoads.delete(frameworkId);
            if (state.activeMaintenancePage === "standards" && state.activeStandardFramework === frameworkId) renderMaintenance();
          });
      state.standardFrameworkLoads.set(frameworkId, loadPromise);
      return;
    }
    state.activeStandardTableId = activeStandardTableIdForFramework(loadedFramework);
    const activeTable = standardTableById(loadedFramework, state.activeStandardTableId);
    const activeTableLoading = activeTable && ensureStandardFrameworkTableLoaded(frameworkId, state.activeStandardTableId);
    const activeTableLoadError = standardFrameworkLoadError(`${frameworkId}:${state.activeStandardTableId}`);
    if (activeTableLoadError) {
      setHtml(
        "sourceList",
        runtimeStateHtml("error", {
          compact: true,
          title: "标准 / 框架表格加载失败",
          message: "未能读取当前表格数据。当前页面与表格选择会保留，可重新加载。",
          action: { scope: "standard", key: `${frameworkId}:${state.activeStandardTableId}`, label: "重新加载" },
        }),
      );
      setText("sourceDetailType", "");
      setHtml("sourceDetail", "");
      return;
    }
    if (activeTableLoading && activeTable && !standardTableHasRows(activeTable)) {
      setHtml(
        "sourceList",
        runtimeStateHtml("loading", {
          compact: true,
          title: `正在加载 ${activeTable.title || frameworkId} 数据`,
        }),
      );
      setText("sourceDetailType", "");
      setHtml("sourceDetail", "");
      return;
    }
    ensureSupplementalStandardTablesLoaded(frameworkId);
  }
  const viewModel = viewModels.buildMaintenanceWorkspaceViewModel({
    capabilityTree: state.capability,
    environmentDictionary: state.environmentDictionary,
    environmentDictionaryEnabled: Boolean(
      dataClient?.isEnvironmentMasterDictionaryEnabled?.(),
    ),
    management: maintenanceManagementForViewModel(viewModels),
    lifecycle: state.lifecycle,
    standards: state.standards,
    section: state.activeMaintenancePage,
    selectedId: state.selectedMaintenanceId,
    search: state.search,
    referenceTab: state.activeReferenceTab,
    standardFrameworkId: state.activeStandardFramework,
    standardTableId: state.activeStandardTableId,
  });
  state.activeMaintenancePage = viewModel.section;
  state.activeReferenceTab = viewModel.referenceTab || state.activeReferenceTab;
  if (viewModel.activeStandardTableId) state.activeStandardTableId = viewModel.activeStandardTableId;
  if (!["target_missing", "ambiguous", "search_preview"].includes(viewModel.selection?.status)) state.selectedMaintenanceId = viewModel.selectedId;
  if (shellDashboard.pendingServiceId) {
    const id = shellDashboard.pendingServiceId;
    if (viewModel.section === "services" && state.selectedMaintenanceId === id && viewModel.selectedId === id
        && viewModel.detailPanel && list(viewModel.rows).filter((row) => row.id === id).length === 1) {
      options = { ...options, detailId: id };
    } else {
      shellDashboard.pendingServiceId = null;
    }
  }
  const standardsMode = viewModel.section === "standards";
  const knowledgeDirectoryMode = !standardsMode;
  state.pageHeaderSummary = standardsMode ? list(viewModel.summaryBadges) : maintenanceHeaderSummary(viewModel);
  state.pageHeaderNote = standardsMode && !/唯一口径|数据包|导入批次|来源文件|原始表/.test(text(viewModel.summaryNote)) ? text(viewModel.summaryNote) : "";
  $("maintenanceWorkspace")?.classList.toggle("standards-mode", standardsMode);
  $("maintenanceWorkspace")?.classList.toggle("knowledge-directory-mode", knowledgeDirectoryMode);
  $("maintenanceWorkspace")?.classList.toggle("short-maintenance-table", knowledgeDirectoryMode && list(viewModel.rows).length > 0 && list(viewModel.rows).length <= 12);
  $("sourceNavPane")?.classList.toggle("is-hidden", standardsMode || knowledgeDirectoryMode);
  const matches = options.detailId ? list(viewModel.rows).filter((row) => row.id === options.detailId) : [];
  const showDetail = matches.length === 1 && viewModel.selectedId === options.detailId && Boolean(viewModel.detailPanel);
  $("sourceDetailPane")?.classList.toggle("is-hidden", !showDetail);
  if (previous && !showDetail) components.AppShell?.setAuxiliaryLayerState?.("sourceDetailPane", false);
  updatePageHeaderSummary();
  setHtml("maintenanceNavigation", components.MaintenanceNavigation?.render({ navigationItems: viewModel.navigationItems }) || "");
  setText("sourcePageTitle", standardsMode ? viewModel.activeFrameworkTitle || "标准/框架清单" : viewModel.page?.title || "专项知识维护");
  setText("sourcePageCount", viewModel.rows.length);
  let tableHtml = `<div class="maintenance-empty-state">${escapeHtml(viewModel.emptyState || "该专项页面将在后续阶段接入。")}</div>`;
  if (viewModel.section === "capability-directory") {
    tableHtml =
      components.CapabilityDirectoryMaintenanceTable?.render({
        fullCapabilityGroups: viewModel.fullCapabilityGroups,
        capabilityGroups: viewModel.capabilityGroups,
        selectedId: viewModel.selectedId,
        emptyState: viewModel.emptyState,
        search: state.search,
        revealSelection: Boolean(viewModel.selectedId),
      }) || tableHtml;
  } else if (viewModel.section === "scopes") {
    tableHtml =
      components.ScopeMaintenanceTable?.render({
        rows: viewModel.rows,
        hierarchyRows: viewModel.hierarchyRows,
        hasHierarchy: viewModel.hasHierarchy,
        selectedId: viewModel.selectedId,
        emptyState: viewModel.emptyState,
      }) || tableHtml;
  } else if (viewModel.section === "environment-objects") {
    tableHtml =
      components.EnvironmentObjectDirectoryTable?.render({
        environmentGroups: viewModel.environmentGroups,
        masterCategories: viewModel.masterCategories,
        directoryMode: viewModel.directoryMode,
        compatibilityNotice: viewModel.compatibilityNotice,
        emptyState: viewModel.emptyState,
        search: state.search,
        selectedId: viewModel.selectedId,
      }) || tableHtml;
  } else if (viewModel.section === "processes") {
    tableHtml = components.ProcessMaintenanceTable?.render({ rows: viewModel.rows, selectedId: viewModel.selectedId, emptyState: viewModel.emptyState }) || tableHtml;
  } else if (viewModel.section === "work-functions") {
    tableHtml = components.WorkFunctionMaintenanceTable?.render({ rows: viewModel.rows, selectedId: viewModel.selectedId, emptyState: viewModel.emptyState, search: state.search }) || tableHtml;
  } else if (viewModel.section === "security-works") {
    tableHtml = components.SecurityWorkMaintenanceTable?.render({ rows: viewModel.rows, selectedId: viewModel.selectedId, emptyState: viewModel.emptyState }) || tableHtml;
  } else if (viewModel.section === "services") {
    tableHtml = components.TechnicalServiceMaintenanceTable?.render({ rows: viewModel.rows, scopeGroups: viewModel.serviceScopeGroups, selectedId: viewModel.selectedId, emptyState: viewModel.emptyState, search: state.search }) || tableHtml;
  } else if (viewModel.section === "modules") {
    tableHtml = components.TechnologyModuleMaintenanceTable?.render({ rows: viewModel.rows, selectedId: viewModel.selectedId, emptyState: viewModel.emptyState, search: state.search }) || tableHtml;
  } else if (viewModel.section === "measures") {
    tableHtml = components.TechnicalMeasureMaintenanceTable?.render({ rows: viewModel.rows, selectedId: viewModel.selectedId, emptyState: viewModel.emptyState }) || tableHtml;
  } else if (viewModel.section === "application-systems") {
    tableHtml =
      components.ApplicationSystemDirectoryTable?.render({
        rows: viewModel.rows,
        selectedId: viewModel.selectedId,
        emptyState: viewModel.emptyState,
      }) || tableHtml;
  } else if (viewModel.section === "lcap-references") {
    tableHtml =
      components.LcapReferenceMaintenanceTable?.render({
        softwareRows: viewModel.softwareRows,
        applicationRows: viewModel.applicationRows,
        selectedId: viewModel.selectedId,
        emptyState: viewModel.emptyState,
      }) || tableHtml;
  } else if (viewModel.section === "references") {
    tableHtml = components.StandardRoleReferenceTable?.render({ standardRows: viewModel.standardRows, roleRows: viewModel.roleRows, selectedId: viewModel.selectedId, emptyState: viewModel.emptyState, activeTab: viewModel.referenceTab, search: state.search }) || tableHtml;
  } else if (viewModel.section === "standards") {
    tableHtml =
      components.StandardFrameworkTable?.render({
        selection: viewModel.selection,
        activeFrameworkId: viewModel.activeFrameworkId,
        activeTableId: viewModel.activeStandardTableId,
        rows: viewModel.rows,
        columns: viewModel.columns,
        tables: viewModel.tables,
        selectedId: viewModel.selectedId,
        emptyState: viewModel.emptyState,
        focusByCode: capabilityFocusByCode(state.capability),
        search: state.search,
      }) || tableHtml;
  }
  setCurrentAnnotationTarget(maintenanceUserTarget(viewModel));
  setHtml(
    "sourceList",
    `
      ${renderSourceLocalSearchToolbar(viewModel, { standardsMode })}
      <div class="source-local-search-body">
        ${tableHtml || ""}
        ${knowledgeDirectoryMode && viewModel.rows.length ? `<div class="maintenance-table-endcap">已显示全部 ${escapeHtml(viewModel.rows.length)} 条记录</div>` : ""}
      </div>
    `,
  );
  hydrateMaintenanceAnnotationTargets(viewModel);
  scheduleAnnotationAnchorMarkers("render-maintenance");
  if (!showDetail) {
    setText("sourceDetailType", "");
    setHtml("sourceDetail", "");
  } else {
    const row = matches[0];
    const targetRef = standardsMode
      ? ["standard_control", viewModel.activeFrameworkId, viewModel.activeStandardTableId, row.id].join(":")
      : row.canonical_ref || row.stable_ref || ["base", maintenanceUserObjectType(viewModel.section, row), row.id].join(":");
    const sameTarget = previous?.id === row.id && previous.route === state.activeRoute && previous.targetRef === targetRef;
    // A late relationship response can refresh the same inspector. It must
    // never transfer its trigger or scroll position to another selected row.
    state.maintenanceDetail = sameTarget ? previous : { id: row.id, route: state.activeRoute, targetRef };
    state.maintenanceDetail.panel = viewModel.detailPanel;
    if (options.trigger) state.maintenanceDetail.trigger = options.trigger;
    renderMaintenanceDetail(state.maintenanceDetail);
    if (!sameTarget && $("sourceDetail")) $("sourceDetail").scrollTop = 0;
    components.AppShell?.setAuxiliaryLayerState?.("sourceDetailPane", true);
  }
  if (scrollSnapshot) components.AppShell.restoreMaintenanceScrollPosition(scrollSnapshot);
  components.DirectoryWorkspace?.refresh?.(viewModel);
  if (viewModel.section === "capability-directory") components.CapabilityDirectoryMaintenanceTable?.mount?.();
  else restoreMaintenanceSearchPosition();
  const serviceId = shellDashboard.pendingServiceId;
  if (serviceId) requestAnimationFrame(() => {
    if (shellDashboard.pendingServiceId !== serviceId || state.selectedMaintenanceId !== serviceId) return;
    shellDashboard.pendingServiceId = null;
    const selected = $("sourceList")?.querySelector(`[data-maintenance-id="${CSS.escape(serviceId)}"].active`);
    selected?.scrollIntoView({ block: "center", inline: "nearest" });
  });
  flushPageSearchReveal();
}

function maintenanceHeaderSummary(viewModel) {
  if (viewModel.section === "environment-objects") {
    if (viewModel.directoryMode === "master_dictionary") {
      return [
        { value: viewModel.summary?.totalEnvironments ?? 0, label: "信息化环境", unit: "条" },
        { value: viewModel.summary?.totalSegmentTypes ?? 0, label: "环境子类", unit: "条" },
        { value: viewModel.summary?.totalObjects ?? 0, label: "信息化对象", unit: "条" },
      ];
    }
    return [
      { value: viewModel.summary?.totalEnvironments ?? 0, label: "信息化环境", unit: "类" },
      { value: viewModel.summary?.totalSegments ?? 0, label: "环境子类", unit: "类" },
      { value: viewModel.summary?.totalObjects ?? 0, label: "信息化对象", unit: "个" },
      { value: viewModel.summary?.totalContextRows ?? list(viewModel.rows).length, label: "目录记录", unit: "条" },
    ];
  }
  if (viewModel.section === "application-systems") {
    return [
      { value: viewModel.summary?.totalApplicationSystems ?? list(viewModel.rows).length, label: "应用系统", unit: "类" },
      { value: viewModel.summary?.applicationComponents ?? 0, label: "应用组件", unit: "个" },
    ];
  }
  if (viewModel.section === "capability-directory") {
    return [
      { value: viewModel.summary?.l0 ?? 0, label: "L0 分类", unit: "类" },
      { value: viewModel.summary?.l1 ?? 0, label: "L1 能力域", unit: "个" },
      { value: viewModel.summary?.l2 ?? 0, label: "L2 安全能力", unit: "项" },
      { value: viewModel.summary?.focuses ?? 0, label: "安全关注点", unit: "个" },
    ];
  }
  const navigationCounts = Object.fromEntries(list(viewModel.navigationItems).map((item) => [item.id, Number(item.count) || 0]));
  const sectionTabCounts = Object.fromEntries(list(viewModel.sectionTabs).map((tab) => [tab.id, Number(tab.count) || 0]));
  const counts = { ...navigationCounts, ...sectionTabCounts };
  const labels = {
    "capability-directory": ["能力/关注点", "项"],
    scopes: ["作用域", "个"],
    "environment-objects": ["环境对象目录", "条"],
    services: ["技术服务", "项"],
    modules: ["技术模块", "个"],
    measures: ["技术措施", "项"],
    "security-works": ["安全工作", "项"],
    processes: ["流程", "条"],
    "application-systems": ["应用系统", "类"],
    "work-functions": ["安全职能", "个"],
    references: ["岗位 / 职能参考", "条"],
    "references-gbt": ["GB/T 任务参考", "条"],
    "references-gartner": ["Gartner 岗位参考", "条"],
  };
  const tabIds = list(viewModel.sectionTabs).map((tab) => tab.id);
  const ids = tabIds.length ? tabIds : [viewModel.section];
  return ids
    .map((id) => {
      const [label, unit] = labels[id] || [id, ""];
      return { value: counts[id] ?? list(viewModel.rows).length, label, unit };
    })
    .filter((badge) => badge.value || badge.value === 0);
}

function visibleWorkspaceElements() {
  return [
    "overviewWorkspace",
    "workbenchWorkspace",
    "capabilityWorkspace",
    "environmentWorkspace",
    "devLifecycleWorkspace",
    "dataLifecycleWorkspace",
    "maintenanceWorkspace",
    "contentWorkspace",
  ]
    .map((id) => $(id))
    .filter(Boolean);
}

function workspacePanes(workspace) {
  return [...workspace.children].filter(
    (child) =>
      !child.classList.contains("workspace-resizer") &&
      !child.classList.contains("is-hidden") &&
      child.dataset.shellAuxiliaryMode !== "overlay",
  );
}

function applyWorkspaceGrid(workspace, widths) {
  const handleWidth = workspace.classList.contains("workbench-prototype-annotation-layout") ? 4 : 6;
  if (workspace.id === "capabilityWorkspace" && widths.length === 2 && !workspace.classList.contains("catalog-collapsed")) {
    const width = clampCapabilityCatalogWidth(widths[0], workspace);
    workspace.style.gridTemplateColumns = `${width}px ${handleWidth}px minmax(0, 1fr)`;
    workspace._paneWidths = [width, Math.max(0, capabilityInnerWidth(workspace) - width - handleWidth)];
    return;
  }
  workspace.style.gridTemplateColumns = widths
    .map((width, index) => {
      const minWidth = ["capabilityWorkspace", "devLifecycleWorkspace"].includes(workspace.id) && workspace.classList.contains("catalog-collapsed") && index === 0 ? 64 : 160;
      return `${Math.max(minWidth, Math.round(width))}px${index < widths.length - 1 ? ` ${handleWidth}px` : ""}`;
    })
    .join(" ");
  workspace._paneWidths = widths;
}

function defaultWorkspaceWidths(workspace, panes) {
  const handlesWidth = 6 * (panes.length - 1);
  const total = Math.max(480, workspace.clientWidth - handlesWidth);
  const rest = (...fixed) => Math.max(220, total - fixed.reduce((sum, value) => sum + value, 0));
  if (workspace.id === "capabilityWorkspace") {
    const width = clampCapabilityCatalogWidth(state.capabilityCatalogWidth, workspace);
    return [width, rest(width)];
  }
  if (workspace.id === "environmentWorkspace") return [300, rest(300)];
  if (workspace.id === "devLifecycleWorkspace" && panes.length === 2) return [200, rest(200)];
  if (workspace.id === "devLifecycleWorkspace" || workspace.id === "dataLifecycleWorkspace") return [270, rest(270, 220), 220];
  if (workspace.id === "maintenanceWorkspace" && workspace.classList.contains("standards-mode")) return [rest()];
  if (workspace.id === "maintenanceWorkspace" && panes.length === 2) return [220, rest(220)];
  if (workspace.id === "maintenanceWorkspace") return [220, rest(220, 260), 260];
  if (workspace.id === "contentWorkspace" && panes.length === 2) return [220, rest(220)];
  if (workspace.id === "contentWorkspace") return [220, rest(220, 260), 260];
  if (workspace.id === "overviewWorkspace") {
    const issueWidth = 240;
    const mapWidth = Math.max(420, Math.round((total - issueWidth) * 0.6));
    return [mapWidth, rest(mapWidth, issueWidth), issueWidth];
  }
  const measured = panes.map((pane) => Math.max(160, pane.getBoundingClientRect().width));
  const measuredTotal = measured.reduce((sum, width) => sum + width, 0) || panes.length;
  return measured.map((width) => (width / measuredTotal) * total);
}

function ensureWorkspaceResizable(workspace) {
  if (workspace.classList.contains("is-hidden") || workspace.clientWidth <= 0) return;
  if (workspace.id === "overviewWorkspace") return;
  if (workspace.id === "devLifecycleWorkspace") return;
  if (workspace.id === "contentWorkspace" && workspace.classList.contains("guide-slide-layout")) return;
  if (workspace.id === "contentWorkspace" && workspace.classList.contains("modeling-language-guide-workspace")) return;
  const panes = workspacePanes(workspace);
  if (panes.length < 2) return;
  workspace.classList.add("is-resizable");
  if (!workspace.dataset.resizableReady) {
    panes.slice(0, -1).forEach((pane, index) => {
      const handle = document.createElement("div");
      handle.className = "workspace-resizer";
      handle.dataset.workspaceResizeIndex = index;
      handle.setAttribute("role", "separator");
      handle.setAttribute("aria-orientation", "vertical");
      handle.setAttribute("aria-label", workspace.id === "capabilityWorkspace" ? "调整安全能力目录宽度" : "调整工作区宽度");
      handle.tabIndex = 0;
      if (workspace.id === "capabilityWorkspace") {
        handle.classList.add("shell-directory-resizer");
        handle.setAttribute("aria-valuemin", String(DIRECTORY_PANE_METRICS.minWidth));
        handle.setAttribute("aria-valuemax", String(DIRECTORY_PANE_METRICS.maxWidth));
        handle.setAttribute("aria-valuenow", String(Math.round(workspace._paneWidths?.[0] || DIRECTORY_PANE_METRICS.defaultWidth)));
      }
      handle.title = "拖动调整宽度";
      pane.after(handle);
    });
    workspace.dataset.resizableReady = "true";
  }
  if (!workspace._paneWidths) {
    applyWorkspaceGrid(workspace, defaultWorkspaceWidths(workspace, panes));
  }
}

function setupResizableWorkspaces() {
  visibleWorkspaceElements().forEach(ensureWorkspaceResizable);
}

function beginWorkspaceResize(event, handle) {
  const workspace = handle.parentElement;
  const index = Number(handle.dataset.workspaceResizeIndex);
  const panes = workspacePanes(workspace);
  if (!workspace || Number.isNaN(index) || index >= panes.length - 1) return;
  event.preventDefault();
  const startX = event.clientX;
  const startWidths = workspace._paneWidths || panes.map((pane) => pane.getBoundingClientRect().width);
  const adaptiveScale = Math.max(1, Number(document.documentElement.dataset.sapdUiScale) || 1);
  document.body.classList.add("is-resizing");
  const onMove = (moveEvent) => {
    const delta = (moveEvent.clientX - startX) / adaptiveScale;
    const nextWidths = [...startWidths];
    const minFor = (pane) => pane.classList.contains("workbench-review-queue") ? 520 : pane.classList.contains("workbench-review-inspector") ? 320 : 200;
    if (workspace.id === "capabilityWorkspace" && index === 0 && !workspace.classList.contains("catalog-collapsed")) {
      const pairWidth = startWidths[index] + startWidths[index + 1];
      const availableMaximum = Math.max(DIRECTORY_PANE_METRICS.minWidth, pairWidth - CAPABILITY_WORKBENCH_MIN_WIDTH);
      nextWidths[index] = Math.min(availableMaximum, clampCapabilityCatalogWidth(startWidths[index] + delta));
      nextWidths[index + 1] = Math.max(CAPABILITY_WORKBENCH_MIN_WIDTH, pairWidth - nextWidths[index]);
      state.capabilityCatalogWidth = nextWidths[index];
      handle.setAttribute("aria-valuenow", String(Math.round(nextWidths[index])));
    } else {
      nextWidths[index] = Math.max(minFor(panes[index]), startWidths[index] + delta);
      nextWidths[index + 1] = Math.max(minFor(panes[index + 1]), startWidths[index + 1] - delta);
    }
    applyWorkspaceGrid(workspace, nextWidths);
  };
  const onUp = () => {
    document.body.classList.remove("is-resizing");
    document.removeEventListener("pointermove", onMove);
    document.removeEventListener("pointerup", onUp);
    document.removeEventListener("pointercancel", onUp);
    if (workspace.id === "capabilityWorkspace") persistWorkspaceState();
  };
  document.addEventListener("pointermove", onMove);
  document.addEventListener("pointerup", onUp, { once: true });
  document.addEventListener("pointercancel", onUp, { once: true });
}

function adjustWorkspaceResizeFromKeyboard(event, handle) {
  const workspace = handle.parentElement;
  const index = Number(handle.dataset.workspaceResizeIndex);
  if (workspace?.id !== "capabilityWorkspace" || index !== 0 || workspace.classList.contains("catalog-collapsed")) return;
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const panes = workspacePanes(workspace);
  const widths = workspace._paneWidths || defaultWorkspaceWidths(workspace, panes);
  const pairWidth = widths[0] + widths[1];
  const availableMaximum = Math.max(DIRECTORY_PANE_METRICS.minWidth, Math.min(DIRECTORY_PANE_METRICS.maxWidth, pairWidth - CAPABILITY_WORKBENCH_MIN_WIDTH));
  const nextCatalogWidth = event.key === "Home"
    ? DIRECTORY_PANE_METRICS.minWidth
    : event.key === "End"
      ? availableMaximum
      : Math.min(availableMaximum, clampCapabilityCatalogWidth(widths[0] + (event.key === "ArrowRight" ? 16 : -16)));
  applyWorkspaceGrid(workspace, [nextCatalogWidth, Math.max(CAPABILITY_WORKBENCH_MIN_WIDTH, pairWidth - nextCatalogWidth)]);
  state.capabilityCatalogWidth = nextCatalogWidth;
  handle.setAttribute("aria-valuenow", String(nextCatalogWidth));
  persistWorkspaceState();
}

function applyRelationshipColumnWidths() {
  document.querySelectorAll(".relationship-matrix-table col[data-relation-column-index]").forEach((column) => {
    const index = Number(column.dataset.relationColumnIndex);
    if (!Number.isNaN(index)) column.style.width = `${Math.max(110, state.relationshipColumnWidths[index] || 150)}px`;
  });
}

function beginRelationshipColumnResize(event, handle) {
  const index = Number(handle.dataset.relationColumnIndex);
  if (Number.isNaN(index)) return;
  event.preventDefault();
  event.stopPropagation();
  const startX = event.clientX;
  const startWidths = [...state.relationshipColumnWidths];
  document.body.classList.add("is-resizing");
  const onMove = (moveEvent) => {
    const delta = moveEvent.clientX - startX;
    state.relationshipColumnWidths[index] = Math.max(110, startWidths[index] + delta);
    applyRelationshipColumnWidths();
  };
  const onUp = () => {
    document.body.classList.remove("is-resizing");
    document.removeEventListener("pointermove", onMove);
    document.removeEventListener("pointerup", onUp);
  };
  document.addEventListener("pointermove", onMove);
  document.addEventListener("pointerup", onUp, { once: true });
}

function renderContent() {
  if (resolveRouteTarget(state.activeRoute).targetMissing) {
    setText("contentPageTitle", "未定位到指南");
    setText("contentPageCount", 0);
    setHtml("contentNavList", "");
    setHtml("contentDetail", "");
    setHtml("contentList", emptyState("原指南已失效或不存在，请从指南目录重新选择。"));
    setCurrentAnnotationTarget(null);
    return;
  }
  ensureUserFavoritesLoaded();
  window.sapdComponents?.AppShell?.setAuxiliaryLayerState?.("contentDetailPane", false);
  const navList = $("contentNavList");
  const previousThumbScrollTop = navList?.scrollTop || 0;
  const previousThumbScrollLeft = navList?.scrollLeft || 0;
  const routeInfo = window.sapdComponents?.AppShell?.getRouteInfo?.(state.activeRoute) || {};
  if (state.activeRoute === MODELING_LANGUAGE_GUIDE_ROUTE) {
    renderModelingLanguageGuide(routeInfo);
    return;
  }
  if (state.activeRoute === MATURITY_MODEL_GUIDE_ROUTE) {
    renderMaturityModelGuide(routeInfo);
    return;
  }
  $("contentWorkspace")?.classList.remove("modeling-language-guide-workspace", "maturity-guide-workspace");
  const pageCount = $("contentPageCount");
  if (pageCount) pageCount.className = "count-pill";
  const requiredGuidePackage = GUIDE_ROUTE_PACKAGES[state.activeRoute];
  if (!state.loadedPackages.has("content") || (requiredGuidePackage && !state.loadedPackages.has(requiredGuidePackage))) {
    setText("contentNavTitle", "幻灯片目录");
    setText("contentPageTitle", "安全指南");
    setText("contentPageCount", 0);
    setHtml("contentNavList", emptyState("正在加载指南目录"));
    setHtml("contentList", emptyState("正在加载指南内容", "当前页面优先加载，完成后会自动显示。"));
    setText("contentDetailType", "");
    setHtml("contentDetail", "");
    return;
  }
  const rows = contentRows().filter((row) => matchesSearch(row.title, row.category, row.view_type, row.content));
  const isSpecificGuideRoute = state.activeRoute.startsWith("/guides/");
  const routeItem = routeInfo.item || {};
  const requestedContentId = text(state.selectedContentId).trim();
  const selectedById = requestedContentId ? rows.find((row) => row.id === requestedContentId) || null : null;
  const contentSelection = requestedContentId
    ? {
        status: selectedById ? "selected" : "target_missing",
        id: selectedById?.id || null,
        message: selectedById ? "" : `未定位到指南内容：${requestedContentId}`,
      }
    : {
        status: rows[0] ? "default_landing" : "empty",
        id: rows[0]?.id || null,
        message: rows[0] ? "" : "暂无内容视图",
      };
  if (!requestedContentId && contentSelection.id) state.selectedContentId = contentSelection.id;
  if (!contentSelection.id) state.selectedContentSlideIndex = 0;
  const titles = { html: "HTML 知识说明", drawio: "Draw.io 只读图", ppt: "PPT 使用说明" };
  const selected = selectedById || (!requestedContentId ? rows[0] : null);
  const selectedSlides = contentSlides(selected);
  const activeSlideIndex = selectedSlides.length ? clampSlideIndex(selectedSlides) : 0;
  const activeSlide = selectedSlides[activeSlideIndex] || null;
  const workspace = $("contentWorkspace");
  const detailPane = document.querySelector(".content-detail-pane");
  const isSlideDeck = selectedSlides.length > 0;
  workspace?.classList.toggle("guide-slide-layout", isSlideDeck);
  detailPane?.classList.toggle("is-hidden", isSlideDeck);
  if (isSpecificGuideRoute && !rows.length) detailPane?.classList.add("is-hidden");
  if (workspace && isSlideDeck) {
    workspace.querySelectorAll(":scope > .workspace-resizer").forEach((handle) => handle.remove());
    workspace.classList.remove("is-resizable");
    workspace.dataset.resizableReady = "";
    workspace.style.gridTemplateColumns = "";
    workspace._paneWidths = null;
  }
  setText("contentNavTitle", isSlideDeck || isSpecificGuideRoute ? "幻灯片目录" : "说明与视图");
  setText("contentPageTitle", selected?.title || (isSpecificGuideRoute ? routeItem.label : "") || titles[state.activeContentPage]);
  setText("contentPageCount", selectedSlides.length || rows.length);
  setHtml(
    "contentNavList",
    isSlideDeck
      ? renderSlidePreviewRail(selected)
      : isSpecificGuideRoute && !rows.length
        ? emptyState(routeItem.label || "暂无页面预览", "该指南内容待补充。")
      : `
        <button id="htmlDocsTab" class="source-nav-button ${state.activeContentPage === "html" ? "active" : ""}" type="button" data-content-page="html">
          <span>HTML 知识说明</span>
          <strong>${list(state.content?.html_documents).length}</strong>
        </button>
        <button id="drawioViewsTab" class="source-nav-button ${state.activeContentPage === "drawio" ? "active" : ""}" type="button" data-content-page="drawio">
          <span>Draw.io 只读图</span>
          <strong>${list(state.content?.diagram_views).length}</strong>
        </button>
        <button id="pptGuideTab" class="source-nav-button ${state.activeContentPage === "ppt" ? "active" : ""}" type="button" data-content-page="ppt">
          <span>PPT 使用说明</span>
          <strong>${list(state.content?.guide_pages).length}</strong>
        </button>
      `,
  );
  setCurrentAnnotationTarget(
    isSlideDeck ? contentSlideUserTarget(selected, activeSlide, activeSlideIndex) : contentUserTarget(selected, routeInfo),
    { pageTitle: selected?.title || (isSpecificGuideRoute ? routeItem.label : "") || titles[state.activeContentPage] },
  );
  setHtml(
    "contentList",
    `${
      isSlideDeck
        ? renderSlideDeck(selected)
      : isSpecificGuideRoute && !rows.length
        ? emptyState(routeItem.label || "暂无指南内容", routeInfo.description || "本页内容暂不可用。")
      : rows.map((row) => `<button class="catalog-row ${row.id === selected?.id ? "active" : ""}" type="button" data-content-id="${escapeHtml(row.id)}"><span class="catalog-main"><strong>${escapeHtml(row.title || "未命名内容")}</strong><small>${escapeHtml(row.view_type || row.category || "")}</small></span><span class="catalog-meta"><span>${escapeHtml(row.slide_number || row.page_index || row.updated_at || "")}</span></span></button>`).join("") || emptyState(contentSelection.message || "暂无内容视图", "HTML / Draw.io / PPT 已预留入口")
    }`,
  );
  if (isSlideDeck) {
    warmAdjacentContentSlides(selectedSlides, activeSlideIndex);
    requestAnimationFrame(() => {
      const rail = $("contentNavList");
      if (!rail) return;
      if (state.contentSlideScrollMode === "active") {
        rail.querySelector(".guide-thumb.active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
      } else {
        rail.scrollTop = previousThumbScrollTop;
        rail.scrollLeft = previousThumbScrollLeft;
      }
      state.contentSlideScrollMode = "preserve";
    });
  }
  const typeLabels = { slide_deck: "幻灯片", html: "HTML", drawio: "Draw.io", ppt: "PPT" };
  setText("contentDetailType", typeLabels[selected?.view_type] || typeLabels[state.activeContentPage] || selected?.view_type || state.activeContentPage);
      setHtml(
        "contentDetail",
        selected
          ? renderContentDetail(selected)
          : emptyState(contentSelection.message || "请选择内容")
      );
  bindSpecializedWheelSurfaces($("contentDetail"));
  window.sapdComponents?.AppShell?.setAuxiliaryLayerState?.(
    "contentDetailPane",
    Boolean(state.selectedContentId) && !isSlideDeck,
  );
}

function globalSearchResultKey(result = {}, index = 0) {
  return text(result.key || [result.route, result.targetRef, result.targetText, result.title, index].filter(Boolean).join("::")).trim();
}

function globalSearchRouteLabel(route = "") {
  const components = window.sapdComponents || {};
  const routeInfo = components.AppShell?.getRouteInfo?.(route) || {};
  return text(routeInfo.item?.label || routeInfo.title || route).trim() || "未知页面";
}

function globalSearchResultCategory(result = {}) {
  const route = text(result.route).trim();
  if (route === "/capability-mapping") return "安全能力";
  if (route === "/environment-mapping") return "信息化环境";
  if (route === "/development-security" || route === "/data-security") return "生命周期";
  if (route.startsWith("/knowledge/")) return "知识库";
  if (route.startsWith("/standards")) return "标准 / 框架";
  if (route.startsWith("/guides/")) return "指南";
  if (route.startsWith("/workbench")) return "工作台";
  return text(result.typeLabel || "其他").trim() || "其他";
}

function globalSearchResultSnippet(result = {}, query = "") {
  const source = text(result.matchContext || result.match_context || result.summary || result.description || result.subtitle || result.searchText || result.targetText || "");
  const compact = searchDisplayContext(source);
  if (!compact) return "";
  const q = normalizeSearchText(query);
  const lower = normalizeSearchText(compact);
  const index = q ? lower.indexOf(q) : -1;
  if (index < 0) return compact.length > 120 ? `${compact.slice(0, 118)}...` : compact;
  const start = Math.max(0, index - 44);
  const end = Math.min(compact.length, index + q.length + 76);
  const prefix = start > 0 ? "..." : "";
  const suffix = end < compact.length ? "..." : "";
  return `${prefix}${compact.slice(start, end)}${suffix}`;
}

function globalSearchPageResults() {
  const filter = text(state.globalSearchPageFilter || "全部").trim() || "全部";
  const results = list(state.globalSearchPageResults);
  if (filter === "全部" || state.globalSearchPageLoadedFilter === filter) return results;
  return results.filter((result) => globalSearchResultCategory(result) === filter);
}

function globalSearchStatsForPage(results = state.globalSearchPageResults) {
  return state.globalSearchPageResultStats || state.globalSearchResultStats || globalSearchStatsFromResults(results, GLOBAL_SEARCH_PAGE_SIZE);
}

function globalSearchCategoryCount(stats, label, fallback = 0) {
  const targetLabel = text(label).trim() || "全部";
  const matched = list(stats?.categories).find((row) => row.label === targetLabel);
  return matched ? globalSearchFiniteNumber(matched.count, fallback) : fallback;
}

function globalSearchPageFilterRows(results = state.globalSearchResults) {
  const order = ["全部", "安全能力", "信息化环境", "生命周期", "知识库", "标准 / 框架", "指南", "工作台", "其他"];
  const fallbackCounts = globalSearchCategoryCountsFromResults(results);
  const stats = globalSearchStatsForPage(results);
  const statCounts = new Map(list(stats?.categories).map((row) => [row.label, globalSearchFiniteNumber(row.count, 0)]));
  return order
    .filter((label) => label === "全部" || statCounts.has(label) || fallbackCounts.has(label))
    .map((label) => ({ label, count: statCounts.get(label) ?? fallbackCounts.get(label) ?? 0 }));
}

function selectedGlobalSearchPageResult(results = globalSearchPageResults()) {
  const selectedKey = text(state.globalSearchPageSelectedKey).trim();
  const matched = list(results).find((result, index) => globalSearchResultKey(result, index) === selectedKey);
  return matched || null;
}

function globalSearchPageResultForKey(key, results = globalSearchPageResults()) {
  const targetKey = text(key).trim();
  if (!targetKey) return null;
  return list(results).find((result, index) => globalSearchResultKey(result, index) === targetKey) || null;
}

function clampGlobalSearchPageIndex(value, pageCount = 1) {
  const numeric = Number(value);
  const page = Number.isFinite(numeric) ? Math.trunc(numeric) : 1;
  return Math.min(Math.max(page, 1), Math.max(1, pageCount));
}

function globalSearchPaginationItems(currentPage, pageCount) {
  const lastPage = Math.max(1, Number(pageCount) || 1);
  if (lastPage <= 7) return Array.from({ length: lastPage }, (_, index) => index + 1);
  const pages = new Set([1, lastPage, currentPage - 1, currentPage, currentPage + 1]);
  return [...pages].filter((page) => page >= 1 && page <= lastPage).sort((a, b) => a - b);
}

function renderGlobalSearchPagination({ currentPage, pageCount, pageStart, pageEnd, activeTotal, loadedCount, placement = "bottom" }) {
  if (pageCount <= 1 && activeTotal <= GLOBAL_SEARCH_PAGE_SIZE) return "";
  const pages = globalSearchPaginationItems(currentPage, pageCount);
  const rangeText = `第 ${pageStart}-${pageEnd} 条 / 全量 ${activeTotal} 条`;
  let previousPage = 0;
  const pageButtons = pages
    .map((page) => {
      const gap = previousPage && page - previousPage > 1 ? `<span class="global-search-pagination-gap" aria-hidden="true">...</span>` : "";
      previousPage = page;
      return `${gap}<button class="global-search-pagination-button ${page === currentPage ? "is-current" : ""}" type="button" data-search-page-page="${page}" ${page === currentPage ? 'aria-current="page"' : ""}>${page}</button>`;
    })
    .join("");
  return `
    <nav class="global-search-pagination is-${escapeHtml(placement)}" aria-label="搜索结果分页">
      <span class="global-search-page-range">${escapeHtml(rangeText)}</span>
      <div class="global-search-pagination-pages">
        <button class="global-search-pagination-button is-boundary" type="button" data-search-page-page="${currentPage - 1}" ${currentPage <= 1 ? "disabled" : ""}>上一页</button>
        ${pageButtons}
        <button class="global-search-pagination-button is-boundary" type="button" data-search-page-page="${currentPage + 1}" ${currentPage >= pageCount ? "disabled" : ""}>下一页</button>
        <label class="global-search-pagination-jump">
          <span>跳至</span>
          <input type="number" min="1" max="${escapeHtml(String(pageCount))}" value="${escapeHtml(String(currentPage))}" data-search-page-jump-input />
          <span>/ ${escapeHtml(String(pageCount))}</span>
          <button type="button" data-search-page-jump>跳转</button>
        </label>
      </div>
    </nav>
  `;
}

function renderSearchPage() {
  const query = text(state.globalSearch).trim();
  const hasQuery = query.length >= GLOBAL_SEARCH_MIN_QUERY_LENGTH;
  const resultStats = globalSearchStatsForPage();
  const filters = globalSearchPageFilterRows();
  if (state.globalSearchPageFilter !== "全部" && !filters.some((row) => row.label === state.globalSearchPageFilter)) {
    state.globalSearchPageFilter = "全部";
  }
  const activeTotal = hasQuery ? globalSearchCategoryCount(resultStats, state.globalSearchPageFilter, list(state.globalSearchPageResults).length) : 0;
  const pageCount = Math.max(1, Math.ceil(Math.max(activeTotal, 0) / GLOBAL_SEARCH_PAGE_SIZE));
  state.globalSearchPageIndex = clampGlobalSearchPageIndex(state.globalSearchPageIndex, pageCount);
  const windowMatches = hasQuery && globalSearchPageWindowMatches(query, state.globalSearchPageFilter, state.globalSearchPageIndex);
  const needsLoad = hasQuery && !state.globalSearchPageLoading && !windowMatches;
  const isLoading = hasQuery && (state.globalSearchPageLoading || !windowMatches);
  const pageResults = hasQuery && !isLoading ? globalSearchPageResults() : [];
  const loadedCount = pageResults.length;
  const currentPage = hasQuery ? state.globalSearchPageIndex : 1;
  const pageStartIndex = (currentPage - 1) * GLOBAL_SEARCH_PAGE_SIZE;
  const pageStart = pageResults.length ? pageStartIndex + 1 : 0;
  const pageEnd = pageStartIndex + pageResults.length;
  const compactPage = hasQuery && !isLoading && activeTotal > 0 && activeTotal <= 3;
  const paginationTop = !isLoading && pageResults.length
    ? renderGlobalSearchPagination({ currentPage, pageCount, pageStart, pageEnd, activeTotal, loadedCount, placement: "top" })
    : "";
  const paginationBottom = !isLoading && pageResults.length
    ? renderGlobalSearchPagination({ currentPage, pageCount, pageStart, pageEnd, activeTotal, loadedCount, placement: "bottom" })
    : "";
  setHtml(
    "searchWorkspace",
    `
      <section class="global-search-page ${compactPage ? "is-compact" : ""}">
        <div class="global-search-page-sticky">
          <div class="global-search-page-toolbar">
            <div class="global-search-page-context">
              <span>当前查询</span>
              <strong>${query ? `“${escapeHtml(query)}”` : "等待输入"}</strong>
              <small>使用顶部全局搜索框修改关键词</small>
            </div>
          </div>
          <div class="global-search-filter-strip" aria-label="搜索结果范围">
            ${filters
              .map(
                (row) => `
                  <button class="${row.label === state.globalSearchPageFilter ? "active" : ""}" type="button" data-search-page-filter="${escapeHtml(row.label)}" aria-pressed="${row.label === state.globalSearchPageFilter ? "true" : "false"}">
                    <span>${escapeHtml(row.label)}</span>
                    <strong>${escapeHtml(String(row.count))}</strong>
                  </button>
                `,
              )
              .join("")}
          </div>
        </div>
        <div class="global-search-page-layout">
          <section class="global-search-page-results" aria-label="搜索结果列表">
            <div class="pane-head">
              <h2>搜索结果</h2>
              ${paginationTop}
            </div>
            ${
              !hasQuery
                ? `<div class="global-search-page-empty"><strong>请输入关键词</strong><span>建议搜索能力编码、对象名称、安全技术服务、标准名称或流程关键词。</span></div>`
                : isLoading
                  ? `<div class="global-search-page-empty"><strong>正在搜索...</strong></div>`
                  : !pageResults.length
                    ? `<div class="global-search-page-empty"><strong>${activeTotal ? "当前页未返回结果" : "未找到匹配结果"}</strong><span>${activeTotal ? "请返回上一页，或使用页码跳转重新定位。" : "可以更换关键词，或进入具体模块使用页面内搜索。"}</span></div>`
                    : `<div class="global-search-page-list">
                        ${pageResults
                          .map((result, index) => {
                            const key = globalSearchResultKey(result, index);
                            const metaLine = globalSearchResultMetaLine(result);
                            const snippet = globalSearchResultSnippetLabel(result, query);
                            return `
                              <div class="global-search-page-row" role="button" tabindex="0" data-search-page-result="${escapeHtml(key)}">
                                <span class="global-search-page-row-type">${escapeHtml(globalSearchResultCategory(result))}</span>
                                <span class="global-search-page-row-main">
                                  <strong>${highlightFirstSearchText(result.title || "未命名结果", query)}</strong>
                                  <small>${escapeHtml(metaLine)}</small>
                                  ${snippet ? `<em>${highlightFirstSearchText(snippet, query)}</em>` : ""}
                                </span>
                              </div>
                            `;
                          })
                          .join("")}
                      </div>`
                      + paginationBottom
            }
          </section>
        </div>
      </section>
    `,
  );
  restoreGlobalSearchPageScroll();
  if (needsLoad) runGlobalSearchPage();
}

function syncMcpTopbarStatus() {
  const components = window.sapdComponents || {};
  components.AppShell?.updateMcpStatusMonitor?.(state.mcpControlSnapshot, {
    error: Boolean(state.mcpControlError),
  });
}

function settingsScrollSnapshot() {
  const scroller = document.querySelector("#settingsWorkspace .system-settings-scroll");
  const page = scroller?.querySelector("[data-settings-page]")?.dataset.settingsPage || "";
  if (!scroller || !page) return null;
  return {
    page,
    top: scroller.scrollTop,
    left: scroller.scrollLeft,
  };
}

function restoreSettingsScroll(snapshot) {
  if (!snapshot) return;
  const scroller = document.querySelector("#settingsWorkspace .system-settings-scroll");
  const page = scroller?.querySelector("[data-settings-page]")?.dataset.settingsPage || "";
  if (!scroller || page !== snapshot.page) return;
  scroller.scrollTop = Math.min(snapshot.top, Math.max(0, scroller.scrollHeight - scroller.clientHeight));
  scroller.scrollLeft = Math.min(snapshot.left, Math.max(0, scroller.scrollWidth - scroller.clientWidth));
}

function preserveSettingsDetailsState(currentSection, nextSection) {
  const openDetails = new Map();
  currentSection.querySelectorAll("details").forEach((details, index) => {
    const summary = details.querySelector("summary")?.textContent?.trim() || "";
    openDetails.set(`${summary}:${index}`, details.open);
  });
  nextSection.querySelectorAll("details").forEach((details, index) => {
    const summary = details.querySelector("summary")?.textContent?.trim() || "";
    if (openDetails.get(`${summary}:${index}`)) details.open = true;
  });
}

function settingsActiveEditor(section, activeElement) {
  return Boolean(
    activeElement
    && section.contains(activeElement)
    && activeElement.matches?.('input, textarea, select, [contenteditable="true"]'),
  );
}

function syncSettingsSilently(html) {
  const currentWorkspace = document.querySelector("#settingsWorkspace > .system-settings-workspace");
  const currentPage = currentWorkspace?.querySelector('[data-settings-page="ai-integration"]');
  if (!currentWorkspace || !currentPage) return false;
  const template = document.createElement("template");
  template.innerHTML = text(html).trim();
  const nextWorkspace = template.content.firstElementChild;
  const nextPage = nextWorkspace?.querySelector('[data-settings-page="ai-integration"]');
  if (!nextWorkspace || !nextPage) return false;

  const scrollSnapshot = settingsScrollSnapshot();
  const activeElement = document.activeElement;
  const nextSections = Array.from(nextPage.children).filter((section) => section.dataset.settingsSection);
  const nextKeys = new Set(nextSections.map((section) => section.dataset.settingsSection));

  Array.from(currentPage.children).forEach((section) => {
    const key = section.dataset.settingsSection;
    if (!key || nextKeys.has(key) || settingsActiveEditor(section, activeElement)) return;
    section.remove();
  });

  nextSections.forEach((nextSection, index) => {
    const key = nextSection.dataset.settingsSection;
    let currentSection = currentPage.querySelector(`:scope > [data-settings-section="${key}"]`);
    if (currentSection) {
      if (currentSection.isEqualNode(nextSection) || settingsActiveEditor(currentSection, activeElement)) return;
      const activeButtonLabel = currentSection.contains(activeElement) && activeElement.matches?.("button")
        ? activeElement.textContent.trim()
        : "";
      preserveSettingsDetailsState(currentSection, nextSection);
      currentSection.replaceWith(nextSection);
      if (activeButtonLabel) {
        const matchingButtons = Array.from(nextSection.querySelectorAll("button"))
          .filter((button) => button.textContent.trim() === activeButtonLabel);
        if (matchingButtons.length === 1) matchingButtons[0].focus({ preventScroll: true });
      }
      return;
    }
    const followingKey = nextSections
      .slice(index + 1)
      .map((section) => section.dataset.settingsSection)
      .find((candidate) => currentPage.querySelector(`:scope > [data-settings-section="${candidate}"]`));
    const followingSection = followingKey
      ? currentPage.querySelector(`:scope > [data-settings-section="${followingKey}"]`)
      : null;
    currentPage.insertBefore(nextSection, followingSection);
  });

  currentWorkspace.setAttribute("aria-busy", nextWorkspace.getAttribute("aria-busy") || "false");
  restoreSettingsScroll(scrollSnapshot);
  return true;
}

function renderSettings({ silent = false } = {}) {
  const components = window.sapdComponents || {};
  const component = components.SystemSettings;
  if (!component?.render) {
    setHtml("settingsWorkspace", '<section class="runtime-state" role="alert">系统设置组件未加载。</section>');
    return;
  }
  const html = component.render({
    route: state.activeRoute,
    system: state.settingsSystem || systemSettingsModel(state.settingsRuntimeHealth || {}),
    mcp: state.mcpControlSnapshot,
    mcpControlError: state.mcpControlError,
    mcpReadState: state.mcpReadState,
    loading: state.mcpControlLoading && !state.mcpControlSnapshot,
    pendingAction: state.settingsPathPending || state.mcpPendingAction,
    notice: state.mcpControlNotice,
  });
  if (silent && syncSettingsSilently(html)) return;
  const scrollSnapshot = settingsScrollSnapshot();
  setHtml("settingsWorkspace", html);
  restoreSettingsScroll(scrollSnapshot);
}

function settingsPath(value) {
  if (value && typeof value === "object") return text(value.path).trim();
  return text(value).trim();
}

function systemSettingsModel(health = {}, desktop = {}) {
  const runtime = health.runtime || health.state || {};
  const settingsPaths = runtime.settings_paths || {};
  const dataRoot =
    text(desktop.dataRoot).trim()
    || text(settingsPaths.data_root).trim()
    || settingsPath(runtime.app_data_root)
    || settingsPath(runtime.data_root)
    || settingsPath(runtime.bundle_root);
  return {
    currentVersion:
      text(desktop.currentVersion).trim()
      || text(health.app_version || health.version).trim(),
    userHome:
      text(desktop.userHome).trim()
      || text(settingsPaths.user_home).trim(),
    dataRoot,
    runtimeRoot:
      text(desktop.runtimeRoot).trim()
      || text(settingsPaths.runtime_root).trim()
      || settingsPath(runtime.runtime_root)
      || (dataRoot ? `${dataRoot}/Runtime` : ""),
    importDirectory:
      text(desktop.importDirectory).trim()
      || text(settingsPaths.import_directory).trim()
      || settingsPath(runtime.import_directory)
      || settingsPath(runtime.import_dir),
    downloadDirectory:
      text(desktop.downloadDirectory).trim()
      || text(settingsPaths.download_directory).trim()
      || settingsPath(runtime.export_directory)
      || settingsPath(runtime.export_dir),
  };
}

async function chooseSettingsPath(action) {
  const bridgeMethod = {
    dataRoot: "chooseDataRoot",
    importDirectory: "chooseImportDirectory",
    downloadDirectory: "chooseDownloadDirectory",
  }[text(action).trim()];
  const bridge = window.sapdDesktop;
  if (!bridgeMethod || typeof bridge?.[bridgeMethod] !== "function") {
    state.mcpControlNotice = { tone: "info", message: "路径更改请在 SAPD Wiki 桌面客户端中完成。" };
    renderSettings();
    return;
  }
  state.settingsPathPending = bridgeMethod;
  state.mcpControlNotice = null;
  renderSettings();
  try {
    const result = await bridge[bridgeMethod]();
    if (result?.cancelled) {
      state.mcpControlNotice = { tone: "info", message: "已取消路径更改。" };
    } else {
      state.settingsSystem = systemSettingsModel({}, result || {});
      state.mcpControlNotice = {
        tone: "success",
        message: result?.restartRequired ? "路径已保存，重启 SAPD Wiki 后完整生效。" : "路径已保存。",
      };
    }
  } catch (error) {
    state.mcpControlNotice = {
      tone: "error",
      message: `路径设置失败：${text(error?.message || error) || "请重试"}`,
    };
  } finally {
    state.settingsPathPending = "";
    renderSettings();
  }
}

async function copySettingsText(value, successMessage, { inlineStatusSelector = "" } = {}) {
  const normalized = text(value).trim();
  const inlineStatus = inlineStatusSelector
    ? document.querySelector(inlineStatusSelector)
    : null;
  const announceInline = (tone, message) => {
    if (!inlineStatus) return false;
    inlineStatus.className = `system-settings-workbuddy-copy-status is-${tone}`;
    inlineStatus.textContent = message;
    return true;
  };
  if (!normalized) {
    if (!announceInline("error", "当前没有可复制的内容。")) {
      state.mcpControlNotice = { tone: "error", message: "当前没有可复制的内容。" };
      renderSettings();
    }
    return;
  }
  try {
    if (typeof navigator.clipboard?.writeText !== "function") throw new Error("clipboard unavailable");
    await navigator.clipboard.writeText(normalized);
    if (!announceInline("success", successMessage)) {
      state.mcpControlNotice = { tone: "success", message: successMessage };
      renderSettings();
    }
  } catch (error) {
    if (!announceInline("error", "复制失败，请手动选择页面中的内容。")) {
      state.mcpControlNotice = { tone: "error", message: "复制失败，请手动选择页面中的内容。" };
      renderSettings();
    }
  }
}

async function loadSettingsRuntimeHealth({ force = false } = {}) {
  if (state.settingsRuntimeHealthLoading) return null;
  if (state.settingsRuntimeHealthLoaded && !force) return state.settingsRuntimeHealth;
  const dataClient = window.sapdDataClient;
  if (!dataClient?.getRuntimeHealth) {
    state.settingsRuntimeHealthLoaded = true;
    state.settingsRuntimeHealthError = "当前运行环境未提供本地数据包诊断接口。";
    state.settingsRuntimeHealth = null;
    if (state.activeView === "settings") renderSettings();
    return null;
  }
  state.settingsRuntimeHealthLoading = true;
  if (!state.settingsRuntimeHealth) state.settingsRuntimeHealthError = "";
  if (state.activeView === "settings") renderSettings();
  try {
    const [envelope, desktopSettings] = await Promise.all([
      dataClient.getRuntimeHealth(),
      window.sapdDesktop?.getSettings?.() || Promise.resolve({}),
    ]);
    state.settingsRuntimeHealth = envelope?.data || null;
    state.settingsSystem = systemSettingsModel(state.settingsRuntimeHealth || {}, desktopSettings || {});
    state.settingsRuntimeHealthError = "";
    state.settingsRuntimeHealthLoaded = true;
    return state.settingsRuntimeHealth;
  } catch (error) {
    state.settingsRuntimeHealthLoaded = true;
    state.settingsRuntimeHealthError = text(error?.message).trim() || "无法读取本地数据包诊断信息。";
    if (!state.settingsRuntimeHealth) state.settingsRuntimeHealth = null;
    return null;
  } finally {
    state.settingsRuntimeHealthLoading = false;
    if (state.activeView === "settings") renderSettings();
  }
}

async function loadMcpControlPanel({ force = false, silent = false } = {}) {
  if (state.mcpControlLoading) return null;
  if (state.mcpControlLoaded && !force) return state.mcpControlSnapshot;
  const client = window.sapdDataClient;
  const previous = state.mcpControlSnapshot;
  const reads = state.mcpReadState;
  const previousErrors = [reads.service.error, reads.connections.error, reads.audit.error];
  const requestedPage = Math.max(1, Number.parseInt(state.mcpAuditPage, 10) || 1);
  state.mcpControlLoading = true;
  if (!silent || !state.mcpControlLoaded) {
    for (const read of Object.values(reads)) read.status = "loading";
  }
  if (!silent && state.activeView === "settings") renderSettings();
  // The three reads do not share a revision. Only the service can authorize a mutation.
  const readPart = async (key, load, validate) => {
    try {
      const envelope = await load();
      const data = envelope?.data ?? envelope;
      if (!validate(data)) throw new Error("返回的数据不完整，请重试。");
      reads[key] = { status: "ready", loadedAt: new Date().toISOString(), error: "" };
      return data;
    } catch (error) {
      reads[key] = {
        status: "error", loadedAt: reads[key].loadedAt,
        error: error?.name === "McpControlError" ? error.message : "读取失败，请重试。",
      };
      return null;
    }
  };
  const [service, connections, audit] = await Promise.all([
    readPart("service", () => client.getMcpControlPanel(), (value) => value?.contract_version === "sapd-mcp-control-v2"),
    readPart("connections", () => client.getMcpConnections(), Array.isArray),
    readPart("audit", () => client.getMcpAuditPage(requestedPage), (value) => Array.isArray(value?.recent_events)),
  ]);
  const snapshot = {
    ...(service || previous),
    connections: connections ?? previous?.connections,
    audit: audit ?? previous?.audit,
  };
  state.mcpControlSnapshot = snapshot;
  state.mcpControlError = reads.service.error;
  state.mcpAuditPage = Number(snapshot.audit?.page) || requestedPage;
  state.mcpControlLoaded = true;
  state.mcpControlLoading = false;
  syncMcpTopbarStatus();
  const errors = [reads.service.error, reads.connections.error, reads.audit.error];
  const errorChanged = errors.some((error, index) => error !== previousErrors[index]);
  if (state.activeView === "settings" && (!silent || errorChanged || JSON.stringify(previous) !== JSON.stringify(snapshot))) {
    renderSettings({ silent: silent && !errorChanged });
  }
  return service ? snapshot : null;
}

function mcpRequestId(action = "action") {
  const suffix = window.crypto?.randomUUID?.()
    || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `mcp:${text(action).replace(/[^a-z0-9_-]+/gi, "-")}:${suffix}`;
}

function mcpMutationPayload(action) {
  if (state.mcpReadState.service.status !== "ready") return null;
  const stateVersion = Number(state.mcpControlSnapshot?.state_version);
  if (!Number.isInteger(stateVersion) || stateVersion < 0) return null;
  return {
    requestId: mcpRequestId(action),
    expectedStateVersion: stateVersion,
  };
}

function mcpActionSuccessMessage(action) {
  return {
    start: "MCP 服务已启动。",
    stop: "MCP 服务已停止。",
    retry: "MCP 服务已重试启动。",
    check: "MCP 服务检查已完成。",
  }[action] || "MCP 状态已刷新。";
}

async function performMcpControlAction(action) {
  if (state.mcpPendingAction) return;
  const methodByAction = {
    start: "startMcpService",
    stop: "stopMcpService",
    retry: "retryMcpService",
    check: "checkMcpService",
  };
  const dataClient = window.sapdDataClient;
  const method = methodByAction[action];
  const payload = mcpMutationPayload(action);
  if (!payload || !method || typeof dataClient?.[method] !== "function") {
    state.mcpControlNotice = { tone: "error", message: "当前状态不可用，请先刷新页面。" };
    renderSettings();
    return;
  }
  state.mcpPendingAction = action;
  state.mcpControlNotice = { tone: "info", message: "正在更新本地 MCP 服务状态…" };
  renderSettings();
  try {
    await dataClient[method](payload);
    const refreshed = await loadMcpControlPanel({ force: true });
    if (!refreshed) throw new Error("控制动作已返回，但无法读取最新状态。");
    state.mcpControlNotice = { tone: "success", message: mcpActionSuccessMessage(action) };
    announceAppStatus(state.mcpControlNotice.message);
  } catch (error) {
    await loadMcpControlPanel({ force: true });
    state.mcpControlNotice = {
      tone: "error",
      message: text(error?.message).trim() || "控制动作未完成，请按最新状态重试。",
    };
    announceAppStatus(state.mcpControlNotice.message);
  } finally {
    state.mcpPendingAction = "";
    if (state.activeView === "settings") renderSettings();
  }
}

function renderPlaceholder() {
  const components = window.sapdComponents || {};
  const routeInfo = components.AppShell?.getRouteInfo?.(state.activeRoute) || {};
  const item = routeInfo.item || {};
  const pageTitle = item.label || "预留页面";
  setHtml(
    "placeholderDetail",
    `
      <div class="placeholder-page-card">
        <h2>${escapeHtml(pageTitle)}</h2><p>此功能暂未开放。</p>
      </div>
    `,
  );
}

function renderActiveView(maintenanceSource = null) {
  setCurrentAnnotationTarget(null);
  if (state.activeView === "overview") renderOverview();
  if (state.activeView === "catalogue") setHtml("catalogueWorkspace", window.sapdComponents.AppShell.renderCatalogue(state.activeRoute));
  if (state.activeView === "search") renderSearchPage();
  if (state.activeView === "settings") renderSettings();
  if (state.activeView === "workbench") renderWorkbench();
  if (state.activeView === "capabilities") renderCapabilities();
  if (state.activeView === "environment") renderEnvironment();
  if (state.activeView === "dev-lifecycle") renderLifecycle("dev");
  if (state.activeView === "data-lifecycle") renderLifecycle("data");
  if (state.activeView === "maintenance") renderMaintenance(maintenanceSource || {});
  if (state.activeView === "content") renderContent();
  if (state.activeView === "placeholder") renderPlaceholder();
  scheduleAnnotationAnchorMarkers("render-active-view");
  syncSearchInputs();
  flushPageSearchReveal();
}

function setActiveView(view, options = {}) {
  const previousView = state.activeView;
  if (!options.skipAnnotationGuard && view !== previousView && hasUnsavedAnnotationDraft()) {
    requestAnnotationContextSwitch(() => setActiveView(view, { ...options, skipAnnotationGuard: true }), view);
    return;
  }
  if (view !== previousView) resetAnnotationInteraction({ collapse: true, clearDraft: true });
  if (previousView === "workbench" && view !== "workbench") {
    window.sapdComponents?.MaturityAssessmentWorkbench?.unmount?.();
    const root = $("workbenchWorkspace");
    if (root) delete root.dataset.mountedMaturityRoute;
  }
  if (view === "capabilities" && previousView !== "capabilities" && !shellDashboard.focusRestore) {
    state.selectedCapabilityId = null;
    state.expandedCapabilityIds = new Set();
    state.expandedSelectionId = null;
  }
  if (view === "environment" && (previousView !== "environment" || options.environmentTab)) {
    state.activeEnvironmentTab = options.environmentTab === "mapping" ? "mapping" : "topology";
  }
  state.activeView = view;
  if (view === "capabilities" && options.capabilityTarget) {
    const visit = options.capabilityTarget;
    clearDestinationSearchForGlobalActivation(visit.route);
    state.selectedCapabilityId = visit.selectedCapabilityId;
    state.activeCapabilityRelationTab = visit.tab || "overview";
    state.lastCapabilityRelationSelectionId = visit.selectedCapabilityId;
    expandCapabilityAncestors(visit.selectedCapabilityId);
  } else if (options.maintenanceSource) setScopedSearch(options.maintenanceSource.search);
  else restoreScopedSearch();
  document.body.dataset.activeView = view;
  for (const button of document.querySelectorAll(".module-tab")) {
    const active = button.dataset.view === view;
    button.classList.toggle("active", active);
    button.setAttribute("aria-current", active ? "page" : "false");
  }
  const workspaceMap = {
    overview: "overviewWorkspace",
    catalogue: "catalogueWorkspace",
    search: "searchWorkspace",
    settings: "settingsWorkspace",
    workbench: "workbenchWorkspace",
    capabilities: "capabilityWorkspace",
    environment: "environmentWorkspace",
    "dev-lifecycle": "devLifecycleWorkspace",
    "data-lifecycle": "dataLifecycleWorkspace",
    maintenance: "maintenanceWorkspace",
    content: "contentWorkspace",
    placeholder: "placeholderWorkspace",
  };
  for (const [key, id] of Object.entries(workspaceMap)) $(id)?.classList.toggle("is-hidden", key !== view);
  renderActiveView(options.maintenanceSource);
  syncSearchInputs();
  setupResizableWorkspaces();
  if (view === "capabilities") applyCapabilityCatalogState();
  if (view === "settings") {
    loadMcpControlPanel();
    loadSettingsRuntimeHealth();
  }
  if (options.syncRoute !== false) {
    state.activeRoute = routeForCurrentState(view);
    syncBrowserRoute(state.activeRoute, { replace: Boolean(options.replaceRoute) });
  }
  ensureRoutePackages();
  updateApplicationShellChrome();
  persistWorkspaceState();
}

function selectCapabilityFromRow(row) {
  const id = row?.dataset.capabilityId;
  if (!id || id === state.selectedCapabilityId) return;
  navigateWithIssueGuard(() => {
    state.selectedCapabilityId = id;
    state.activeCapabilityRelationTab = "overview";
    if (capabilityItemTypeById(id) === "capability_focus") ensureCapabilityProjectionForFocus(id);
    renderCapabilities();
    announceCapabilitySelection(id);
  }, "其他安全能力");
}

function activateAppRouteButton(routeButton) {
  const route = routeButton.dataset.appRoute;
  if (deferIssueNavigation(() => activateAppRouteButton(routeButton), routeButton.textContent?.trim() || route)) return;
  if (routeButton.matches?.(".maturity-v39-shell-back")
    && window.sapdComponents?.MaturityAssessmentWorkbench?.returnToTemplateManager?.() === true) return;
  if (routeButton.closest("#shellReturn") && window.sapdComponents.AppShell?.returnToPreviousRoute?.(route)) return;
  const topLevel = Boolean(routeButton.closest(".app-sidebar,.shell-compact-brand,.dashboard-domain,.r3-hero"));
  if (topLevel) {
    shellDashboard.returnQuery = "";
    state.workbenchIssueReturn = null;
    state.globalSearchRestoreFocus = false;
    clearGlobalSearchPanel();
    window.sapdComponents?.AppShell?.setNavigationDrawer?.(false);
  }
  const dashboardIssueId = text(routeButton.dataset.dashboardIssueId).trim();
  const settingsAnchor = text(routeButton.dataset.settingsAnchor).trim();
  const environmentId = text(routeButton.dataset.environmentId).trim();
  const environmentSegmentId = text(routeButton.dataset.environmentSegmentId).trim();
  const environmentObjectId = text(routeButton.dataset.environmentObjectId).trim();
  const environmentTargetTab = text(routeButton.dataset.environmentTargetTab).trim();
  if (environmentId || environmentSegmentId || environmentObjectId) {
    state.selectedEnvironmentId = environmentId || null;
    state.selectedEnvironmentSegmentId = environmentSegmentId || null;
    state.selectedEnvironmentObjectId = environmentObjectId || null;
    if (environmentId) state.expandedEnvironmentIds.add(environmentId);
    if (environmentSegmentId) state.expandedEnvironmentIds.add(environmentSegmentId);
  }
  activateRoute(route, {
    topLevel,
    workbenchIssueId: dashboardIssueId,
    workbenchIssueStatus: routeButton.dataset.dashboardIssueStatus,
    resetIssueFilters: Boolean(routeButton.closest("#overviewWorkspace, .shell-workplace, .app-sidebar, .workbench-prototype-card")),
    environmentTab: environmentTargetTab,
  });
  if (settingsAnchor) {
    window.requestAnimationFrame(() => {
      const target = document.getElementById(settingsAnchor);
      if (!target) return;
      const scroller = target.closest(".system-settings-scroll");
      if (scroller) {
        const targetTop = scroller.scrollTop + target.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
        scroller.scrollTo({ top: Math.max(0, targetTop - 12), behavior: "smooth" });
      } else {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      target.focus({ preventScroll: true });
    });
  }
}

function changeIssueFilters(changes, { clearCurrent = false, searchInput = null } = {}) {
  const applyFilters = () => {
    Object.assign(state, changes);
    if (clearCurrent) state.workbenchSelectedIssueId = "";
    state.workbenchSelectedIssueIds = new Set();
    state.workbenchPendingDeleteIssueId = "";
    state.workbenchIssueNotice = null;
    if (searchInput) scheduleSearchHistoryCommit(searchInput, changes.workbenchIssueSearch);
    renderWorkbench();
    if (searchInput) requestAnimationFrame(() => {
      const input = activeWorkbenchReviewPage()?.querySelector("[data-review-filter-control='search']");
      if (!input || state.activeRoute !== "/workbench/annotations") return;
      input.focus();
      const end = text(input.value).length;
      input.setSelectionRange?.(end, end);
    });
  };
  if (!deferIssueNavigation(applyFilters, "新的筛选结果")) applyFilters();
}

function bindEvents() {
  $("contentList")?.addEventListener("error", (event) => {
    if (event.target.matches?.(".guide-slide-stage img")) showGuideImageFailure(event.target.closest(".guide-slide-stage"));
  }, true);
  $("contentList")?.addEventListener("click", (event) => {
    if (event.target.closest("[data-guide-image-retry]")) selectContentSlide(state.selectedContentSlideIndex);
  });
  window.addEventListener("message", handleMaturityModelGuideMessage);
  document.querySelectorAll(".module-tab").forEach((button) => {
    const label = button.querySelector("span:not(.nav-symbol)")?.textContent || button.textContent.trim();
    button.title = label;
  });
  document.addEventListener("sapd:shell-auxiliary-dismiss", (event) => {
    if (event.detail?.id === "sourceDetailPane") {
      const selected = state.maintenanceDetail;
      shellDashboard.pendingServiceId = null;
      state.selectedMaintenanceId = null;
      renderMaintenance({ preserveTableScroll: true });
      window.sapdComponents.AppShell.restoreMaintenanceTrigger(selected, state.activeRoute);
      return;
    }
    if (event.detail?.id === "contentDetailPane") {
      state.selectedContentId = null;
      renderContent();
    }
  });
  document.addEventListener("click", suppressClickIfTextSelection, true);
  document.addEventListener("click", (event) => {
    const packageRetry = event.target?.closest?.("[data-runtime-state-retry]");
    if (packageRetry) {
      event.preventDefault();
      retryDataPackage(packageRetry.dataset.runtimeStateRetry || "");
      return;
    }
    const standardRetry = event.target?.closest?.("[data-standard-load-retry]");
    if (standardRetry) {
      event.preventDefault();
      retryStandardLoad(standardRetry.dataset.standardLoadRetry || "");
    }
  });
  document.addEventListener("click", (event) => {
    const slideStep = event.target?.closest?.("[data-content-slide-step]"); if (slideStep) { activateContentSlideStep(slideStep, event); return; }
    const slideThumb = event.target?.closest?.("[data-content-slide-index]");
    if (slideThumb) activateContentSlideThumb(slideThumb, event);
  }, true);
  document.addEventListener("click", (event) => {
    const pathButton = event.target?.closest?.("[data-settings-path-action]");
    if (pathButton) {
      event.preventDefault();
      chooseSettingsPath(pathButton.dataset.settingsPathAction);
      return;
    }
    const refreshButton = event.target?.closest?.("[data-settings-refresh]");
    if (refreshButton) {
      event.preventDefault();
      state.mcpControlNotice = null;
      loadMcpControlPanel({ force: true });
      loadSettingsRuntimeHealth({ force: true });
      return;
    }
    const settingsAction = event.target?.closest?.("[data-mcp-settings-action]");
    if (settingsAction) {
      event.preventDefault();
      performMcpControlAction(text(settingsAction.dataset.mcpSettingsAction).trim());
      return;
    }
    const auditPageButton = event.target?.closest?.("[data-mcp-audit-page]");
    if (auditPageButton) {
      event.preventDefault();
      if (auditPageButton.disabled) return;
      const page = Math.max(1, Number.parseInt(auditPageButton.dataset.mcpAuditPage, 10) || 1);
      if (page === state.mcpAuditPage) return;
      state.mcpAuditPage = page;
      loadMcpControlPanel({ force: true, silent: true });
      return;
    }
    const copyUrl = event.target?.closest?.("[data-mcp-copy-url]");
    if (copyUrl) {
      event.preventDefault();
      copySettingsText(copyUrl.dataset.mcpCopyUrl, "MCP 连接地址已复制。");
      return;
    }
    const copyWorkbuddy = event.target?.closest?.("[data-mcp-copy-workbuddy]");
    if (copyWorkbuddy) {
      event.preventDefault();
      const configuration = document.querySelector("[data-workbuddy-json]")?.textContent || "";
      copySettingsText(configuration, "WorkBuddy JSON 已复制。");
      return;
    }
  });
  document.addEventListener("click", (event) => {
    const routeButton = event.target?.closest?.("[data-app-route]");
    if (!routeButton) return;
    // Overview owns source-backed cross-route links so it can persist the
    // exact Atlas focus and scroll position before the shared router runs.
    if (
      routeButton.matches?.(".sok-source-link")
      && routeButton.closest?.(".sok-module-shell[data-sok-page='overview']")
    ) return;
    event.preventDefault();
    event.stopPropagation();
    activateAppRouteButton(routeButton);
  }, true);
  document.addEventListener("click", (event) => {
    document.querySelectorAll(".dashboard-overflow-menu[open]").forEach((menu) => {
      if (!menu.contains(event.target)) menu.removeAttribute("open");
    });
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const menu = event.target?.closest?.(".dashboard-overflow-menu[open]") || document.querySelector(".dashboard-overflow-menu[open]");
    if (!menu) return;
    event.preventDefault();
    menu.removeAttribute("open");
    menu.querySelector("summary")?.focus();
  });
  document.addEventListener("click", (event) => {
    if (event.target.closest("[data-user-notes-retry]")) {
      if (issueWritePending() || state.userNotesLoadPromise) return;
      state.workbenchIssueNotice = null;
      ensureUserNotesLoaded({ force: true });
      renderUserAnnotationDrawer({ preserveScroll: true });
      refreshIssueViews();
      return;
    }
    const reviewJump = event.target.closest("[data-review-jump]");
    if (reviewJump && reviewJump.closest("#workbenchWorkspace")) {
      revisitWorkbenchIssue(reviewJump.dataset.reviewJump);
      return;
    }
    const reviewFilterButton = event.target.closest("[data-review-filter]");
    if (reviewFilterButton && (reviewFilterButton.closest("#workbenchWorkspace") || reviewFilterButton.closest("#appPageHeader"))) {
      const filter = text(reviewFilterButton.dataset.reviewFilter).trim() || "全部";
      changeIssueFilters({
        workbenchIssueStatusFilter: filter === "高优先级" ? "全部" : filter,
        workbenchIssuePriorityFilter: filter === "高优先级" ? "高" : "全部",
      }, { clearCurrent: true });
      return;
    }

    const reviewScopeButton = event.target.closest(".workbench-review-scope-row");
    if (reviewScopeButton && reviewScopeButton.closest("#workbenchWorkspace")) {
      changeIssueFilters({ workbenchIssuePageFilter: text(reviewScopeButton.dataset.reviewPageRoute).trim() || "全部" }, { clearCurrent: true });
      return;
    }

    const clearSelectionButton = event.target.closest("[data-review-clear-selection]");
    if (clearSelectionButton && clearSelectionButton.closest("#workbenchWorkspace")) {
      state.workbenchSelectedIssueIds = new Set();
      state.workbenchPendingDeleteIssueId = "";
      renderWorkbench();
      return;
    }

    const sortButton = event.target.closest("[data-review-sort-key]");
    if (sortButton && sortButton.closest("#workbenchWorkspace")) {
      setWorkbenchIssueSort(sortButton.dataset.reviewSortKey);
      renderWorkbench();
      return;
    }

    const clearFiltersButton = event.target.closest("[data-review-clear-filters]");
    if (clearFiltersButton && clearFiltersButton.closest("#workbenchWorkspace")) {
      changeIssueFilters({ workbenchIssueStatusFilter: "全部", workbenchIssuePriorityFilter: "全部", workbenchIssueSearch: "" });
      return;
    }

    const bulkStatusButton = event.target.closest("[data-review-bulk-status]");
    if (bulkStatusButton && bulkStatusButton.closest("#workbenchWorkspace")) {
      handleWorkbenchIssueBulkStatus(bulkStatusButton.dataset.reviewBulkStatus);
      return;
    }

    const selectedExportButton = event.target.closest("[data-review-export-selected]");
    if (selectedExportButton && (selectedExportButton.closest("#workbenchWorkspace") || selectedExportButton.closest("#appPageHeader"))) {
      handleWorkbenchIssueSelectedExport();
      return;
    }

    if (event.target.closest("[data-review-save]") && event.target.closest("#workbenchWorkspace")) {
      saveWorkbenchReviewInspector();
      return;
    }

    if (event.target.closest("[data-review-cancel]") && event.target.closest("#workbenchWorkspace")) {
      cancelWorkbenchReviewInspector();
      return;
    }

    if (event.target.closest("[data-review-inspector-close]") && event.target.closest("#workbenchWorkspace")) {
      closeWorkbenchReviewInspector();
      return;
    }

    const reviewStatusAction = event.target.closest("[data-review-status-action]");
    if (reviewStatusAction && reviewStatusAction.closest("#workbenchWorkspace")) {
      const status = reviewStatusAction.dataset.reviewStatusAction;
      const statusField = activeWorkbenchReviewPage()?.querySelector('[data-review-field="status"]');
      if (statusField && status) {
        statusField.value = status;
        setWorkbenchReviewDirty(true);
        saveWorkbenchReviewInspector();
      }
      return;
    }

    if (event.target.closest("[data-review-delete-cancel]") && event.target.closest("#workbenchWorkspace")) {
      state.workbenchPendingDeleteIssueId = ""; renderWorkbench(); return;
    }

    if (event.target.matches?.("[data-review-delete-backdrop]") && event.target.closest("#workbenchWorkspace")) {
      state.workbenchPendingDeleteIssueId = ""; renderWorkbench(); return;
    }

    if (event.target.closest("[data-review-delete-confirm]") && event.target.closest("#workbenchWorkspace")) {
      confirmWorkbenchIssueDelete();
      return;
    }

    if (event.target.closest("[data-review-delete]") && event.target.closest("#workbenchWorkspace")) {
      handleWorkbenchIssueDelete();
      return;
    }

    const reviewItem = event.target.closest("[data-review-item]");
    if (reviewItem && reviewItem.closest("#workbenchWorkspace") && !event.target.closest("input, select, textarea, button")) {
      selectWorkbenchReviewItem(reviewItem);
    }
  });
  document.addEventListener("click", (event) => {
    const exportButton = event.target.closest("[data-user-notes-export]");
    if (!exportButton) return;
    event.preventDefault();
    if (state.userNotesExporting) return;
    handleUserNotesExport();
  });
  document.querySelectorAll(".module-tab").forEach((button) => {
    if (!button.dataset.view || button.dataset.appRoute) return;
    button.addEventListener("click", () => {
      activateRoute(routeForCurrentState(button.dataset.view));
    });
  });
  document.addEventListener("compositionstart", (event) => {
    if (!isManagedSearchInput(event.target)) return;
    event.target.dataset.searchComposing = "true";
    state.composingSearchInputId = event.target.id || "";
  });
  document.addEventListener("compositionend", (event) => {
    if (!isManagedSearchInput(event.target)) return;
    event.target.dataset.searchComposing = "false";
    state.composingSearchInputId = "";
    event.target.dispatchEvent(new Event("input", { bubbles: true }));
  });
  document.addEventListener("focusin", (event) => {
    if (!event.target?.matches?.(SEARCH_HISTORY_INPUT_SELECTOR)) return;
    renderSearchHistoryPanel(event.target);
  });
  document.addEventListener("click", (event) => {
    const panel = event.target.closest("#searchHistoryPanel");
    const historyInput = event.target.closest(SEARCH_HISTORY_INPUT_SELECTOR);
    if (historyInput && !panel) {
      renderSearchHistoryPanel(historyInput);
      return;
    }
    if (!panel) {
      hideSearchHistoryPanel();
      return;
    }
    const kind = text(panel.dataset.searchHistoryKind).trim();
    const sourceInput = $(panel.dataset.searchHistoryInputId || "");
    const pick = event.target.closest("[data-search-history-pick]");
    if (pick) {
      event.preventDefault();
      event.stopPropagation();
      applySearchHistoryQuery(sourceInput, pick.dataset.searchHistoryPick);
      return;
    }
    const remove = event.target.closest("[data-search-history-remove]");
    if (remove) {
      event.preventDefault();
      event.stopPropagation();
      removeSearchHistoryItem(kind, remove.dataset.searchHistoryRemove);
      renderSearchHistoryPanel(sourceInput);
      return;
    }
    const clear = event.target.closest("[data-search-history-clear]");
    if (clear) {
      event.preventDefault();
      event.stopPropagation();
      clearSearchHistory(clear.dataset.searchHistoryClear);
      renderSearchHistoryPanel(sourceInput);
      return;
    }
    const expand = event.target.closest("[data-search-history-expand]");
    if (expand) {
      event.preventDefault();
      event.stopPropagation();
      state.searchHistoryExpandedKind = state.searchHistoryExpandedKind === kind ? "" : kind;
      renderSearchHistoryPanel(sourceInput);
    }
  }, true);
  document.addEventListener("change", (event) => {
    const picker = event.target.closest?.("[data-shell-service-picker]");
    if (!picker) return;
    const open = picker.closest(".shell-service-picker").querySelector("[data-shell-open-service]");
    open.disabled = !picker.value;
    open.dataset.shellServiceId = picker.value;
  });
  document.addEventListener("click", (event) => {
    if (event.target.closest?.("[data-return-to-focus]")) {
      const visit = shellDashboard.serviceOrigin;
      if (visit && state.activeRoute === "/knowledge/technical-services") {
        navigateWithIssueGuard(() => {
          if (!window.sapdComponents.AppShell.returnToPreviousRoute(visit.route)) activateRoute(visit.route, { returnToFocus: true });
        }, "安全能力映射");
      }
      return;
    }
    const service = event.target.closest?.("[data-shell-service-id]");
    if (service) {
      const serviceId = service.dataset.shellServiceId;
      if (!serviceId) return;
      const serviceOrigin = captureFocusReturn(service);
      navigateWithIssueGuard(() => {
        activateRoute("/knowledge/technical-services", { serviceOrigin });
        clearDestinationSearchForGlobalActivation("/knowledge/technical-services");
        state.selectedMaintenanceId = serviceId;
        shellDashboard.pendingServiceId = serviceId;
        renderMaintenance();
        updateApplicationShellChrome();
        persistWorkspaceState();
      }, "服务详情");
      return;
    }
    const visit = event.target.closest?.("[data-shell-visit]");
    if (visit) resumeShellVisit(shellDashboard.visits[Number(visit.dataset.shellVisit)]);
  });
  $("shellHistoryBack")?.addEventListener("click", () => {
    const goBack = () => {
      if (window.history.state?.sapdDepth > 0) window.history.back();
      else if (state.activeRoute !== "/") activateRoute("/", { replace: true });
    };
    if (!deferIssueNavigation(goBack, "上一页")) goBack();
  });
  document.addEventListener("click", (event) => {
    const button = event.target.closest?.("[data-dashboard-group], [data-dashboard-order], [data-dashboard-project-retry]");
    if (!button) return;
    if (button.hasAttribute("data-dashboard-project-retry")) {
      loadDashboardProjects({ force: true });
      if (state.activeRoute === "/workbench") renderWorkbench();
      else renderOverview();
      return;
    }
    const key = button.hasAttribute("data-dashboard-order") ? "data-dashboard-order" : "data-dashboard-group";
    const next = button.getAttribute(key);
    if (key === "data-dashboard-order") shellDashboard.projectOrder = next;
    else shellDashboard.issueGroup = next;
    renderOverview();
    $("overviewWorkspace")?.querySelector(`[${key}="${CSS.escape(next)}"]`)?.focus({ preventScroll: true });
  });
  document.addEventListener("keydown", (event) => {
    if (!event.target.closest?.("#searchInput, #globalSearchPanel") || isComposingSearchInput(event)) return;
    if (event.key === "Escape" && event.target.closest("#globalSearchPanel")) {
      event.preventDefault();
      $("searchInput")?.focus({ preventScroll: true });
      clearGlobalSearchPanel({ keepQuery: true });
    }
    if (!["ArrowDown","ArrowUp"].includes(event.key)) return;
    const options = [...document.querySelectorAll("#globalSearchPanel:not([hidden]) button")];
    if (!options.length) return;
    event.preventDefault();
    const at = options.indexOf(event.target);
    const delta = event.key === "ArrowDown" ? 1 : -1;
    const next = at < 0 ? (delta > 0 ? 0 : options.length - 1) : (at + delta + options.length) % options.length;
    options[next].focus();
  });
  $("searchInput")?.addEventListener("input", (event) => {
    if (isComposingSearchInput(event)) return;
    state.globalSearch = event.target.value.trim();
    scheduleSearchHistoryCommit(event.target, state.globalSearch);
    syncSearchInputs();
    runGlobalSearch();
  });
  $("searchInput")?.addEventListener("focus", () => {
    if (text(state.globalSearch).trim().length >= GLOBAL_SEARCH_MIN_QUERY_LENGTH) {
      state.globalSearchOpen = true;
      runGlobalSearch();
    }
  });
  $("searchInput")?.addEventListener("keydown", (event) => {
    if (isComposingSearchInput(event)) return;
    if (event.key === "Escape") {
      event.preventDefault();
      clearGlobalSearchPanel({ keepQuery: true });
      event.target.blur();
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      rememberCommittedSearchQuery("global", event.target.value);
      openGlobalSearchPage(event.target.value);
    }
  });
  $("globalSearchActionButton")?.addEventListener("click", () => {
    const input = $("searchInput");
    input?.focus();
    state.globalSearch = text(input?.value || state.globalSearch).trim();
    if (state.globalSearch.length >= GLOBAL_SEARCH_MIN_QUERY_LENGTH) {
      rememberCommittedSearchQuery("global", state.globalSearch);
      openGlobalSearchPage(state.globalSearch);
    }
  });
  document.addEventListener("pointerdown", (event) => { const resultButton = event.target.closest("[data-global-search-result]"); const result = resultButton ? state.globalSearchResults[Number(resultButton.dataset.globalSearchResult)] : null; if (result) { event.preventDefault(); activateGlobalSearchResult(result); } });
  document.addEventListener("click", (event) => {
    const viewAllButton = event.target.closest("[data-global-search-view-all]");
    if (viewAllButton) {
      event.preventDefault();
      rememberCommittedSearchQuery("global", state.globalSearch);
      openGlobalSearchPage(state.globalSearch);
      return;
    }
    const resultButton = event.target.closest("[data-global-search-result]");
    if (resultButton) {
      activateGlobalSearchResult(state.globalSearchResults[Number(resultButton.dataset.globalSearchResult)]);
      return;
    }
    if (!event.target.closest(".global-search") && !event.target.closest("#globalSearchPanel")) clearGlobalSearchPanel({ keepQuery: true });
  });
  document.addEventListener("click", (event) => {
    const filter = event.target.closest("[data-search-page-filter]");
    if (filter) {
      event.preventDefault();
      event.stopPropagation();
      state.globalSearchPageFilter = text(filter.dataset.searchPageFilter).trim() || "全部";
      state.globalSearchPageSelectedKey = "";
      state.globalSearchPageIndex = 1;
      state.globalSearchPageLoadedFilter = "";
      resetGlobalSearchPageScroll();
      persistWorkspaceState();
      renderSearchPage();
      return;
    }
    const pageButton = event.target.closest("[data-search-page-page]");
    if (pageButton) {
      event.preventDefault();
      event.stopPropagation();
      const activeTotal = globalSearchCategoryCount(globalSearchStatsForPage(), state.globalSearchPageFilter, 0);
      const pageCount = Math.max(1, Math.ceil(activeTotal / GLOBAL_SEARCH_PAGE_SIZE));
      state.globalSearchPageIndex = clampGlobalSearchPageIndex(pageButton.dataset.searchPagePage, pageCount);
      state.globalSearchPageSelectedKey = "";
      resetGlobalSearchPageScroll();
      persistWorkspaceState();
      renderSearchPage();
      return;
    }
    const jumpButton = event.target.closest("[data-search-page-jump]");
    if (jumpButton) {
      event.preventDefault();
      event.stopPropagation();
      const container = jumpButton.closest(".global-search-pagination");
      const input = container?.querySelector("[data-search-page-jump-input]");
      const activeTotal = globalSearchCategoryCount(globalSearchStatsForPage(), state.globalSearchPageFilter, 0);
      const pageCount = Math.max(1, Math.ceil(activeTotal / GLOBAL_SEARCH_PAGE_SIZE));
      state.globalSearchPageIndex = clampGlobalSearchPageIndex(input?.value, pageCount);
      state.globalSearchPageSelectedKey = "";
      resetGlobalSearchPageScroll();
      persistWorkspaceState();
      renderSearchPage();
      return;
    }
    const row = event.target.closest("[data-search-page-result]");
    if (row) {
      event.preventDefault();
      event.stopPropagation();
      const result = globalSearchPageResultForKey(row.dataset.searchPageResult);
      activateGlobalSearchResult(result);
      return;
    }
  }, true);
  document.addEventListener("scroll", (event) => {
    if (!event.target?.matches?.(".global-search-page-results")) return;
    rememberGlobalSearchPageScroll();
    window.clearTimeout(globalSearchPageScrollPersistTimer);
    globalSearchPageScrollPersistTimer = window.setTimeout(persistWorkspaceState, 180);
  }, true);
  document.addEventListener("keydown", (event) => {
    if (!event.target?.matches?.("[data-search-page-jump-input]")) return;
    if (event.key !== "Enter") return;
    event.preventDefault();
    const container = event.target.closest(".global-search-pagination");
    container?.querySelector("[data-search-page-jump]")?.click();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const row = event.target?.closest?.("[data-search-page-result]");
    if (!row) return;
    event.preventDefault();
    const result = globalSearchPageResultForKey(row.dataset.searchPageResult);
    activateGlobalSearchResult(result);
  });
  $("capabilitySearchInput")?.addEventListener("input", (event) => {
    if (isComposingSearchInput(event)) return;
    const cursor = event.target.selectionStart;
    scheduleSearchHistoryCommit(event.target, event.target.value);
    setScopedSearch(event.target.value);
    queuePageSearchReveal(event.target.value, "capability-mapping", { selectCapabilityMatch: true });
    renderCapabilities();
    flushPageSearchReveal();
    restoreSearchInputFocus("capabilitySearchInput", cursor);
  });
  document.addEventListener("input", (event) => {
    if (!event.target?.matches?.("[data-user-note-draft]")) return;
    if (!state.annotationDraftTarget) captureNewIssueTarget(state.activeUserTarget);
    state.userAnnotationDraft = event.target.value;
  });
  document.addEventListener("input", (event) => {
    if (!event.target?.matches?.("[data-user-note-edit-draft]")) return;
    state.userAnnotationEditDraft = event.target.value;
  });
  document.addEventListener("contextmenu", (event) => {
    openAnnotationContextMenu(event);
  });
  document.addEventListener("mouseover", (event) => {
    showAnnotationTooltip(event);
  });
  document.addEventListener("mousemove", (event) => {
    positionAnnotationTooltip(event);
  });
  document.addEventListener("mouseout", (event) => {
    const fromHost = annotationTooltipHost(event.target);
    const toHost = annotationTooltipHost(event.relatedTarget);
    if (fromHost && fromHost !== toHost) hideAnnotationTooltip();
  });
  document.addEventListener("submit", (event) => {
    if (!event.target?.matches?.("[data-user-note-form]")) return;
    event.preventDefault();
    if (!state.pendingAnnotationAction && !issueWritePending()) handleUserNoteCreate();
  });
  document.addEventListener("change", (event) => {
    if (event.target?.matches?.("[data-review-select-all]") && event.target.closest("#workbenchWorkspace")) {
      const page = event.target.closest(".workbench-route-page");
      const visibleIds = Array.from(page?.querySelectorAll(".workbench-review-checkbox") || [])
        .map((checkbox) => text(checkbox.dataset.noteId).trim())
        .filter(Boolean);
      state.workbenchSelectedIssueIds = event.target.checked ? new Set(visibleIds) : new Set();
      if (!state.workbenchIssueDraft) state.workbenchSelectedIssueId = "";
      state.workbenchPendingDeleteIssueId = "";
      renderWorkbench();
      return;
    }
    if (event.target?.matches?.(".workbench-review-checkbox") && event.target.closest("#workbenchWorkspace")) {
      updateWorkbenchReviewSelection();
      state.workbenchPendingDeleteIssueId = ""; renderWorkbench(); return;
    }
    const filterControl = event.target?.closest?.("[data-review-filter-control]");
    if (filterControl && filterControl.closest("#workbenchWorkspace")) {
      const control = filterControl.dataset.reviewFilterControl;
      if (control === "status") changeIssueFilters({ workbenchIssueStatusFilter: filterControl.value || "全部" });
      if (control === "priority") changeIssueFilters({ workbenchIssuePriorityFilter: filterControl.value || "全部" });
      return;
    }
    if (event.target?.closest?.("[data-review-inspector]") && event.target.closest("#workbenchWorkspace")) {
      setWorkbenchReviewDirty(true);
      return;
    }
    const statusSelect = event.target?.closest?.("[data-user-note-status]");
    if (!statusSelect) return;
    handleUserNoteStatus(statusSelect.dataset.userNoteStatus, statusSelect.value);
  });
  document.addEventListener("input", (event) => {
    const filterControl = event.target?.closest?.("[data-review-filter-control='search']");
    if (filterControl && isComposingSearchInput(event)) return;
    if (filterControl && filterControl.closest("#workbenchWorkspace")) {
      changeIssueFilters({ workbenchIssueSearch: filterControl.value || "" }, { searchInput: filterControl });
      return;
    }
    if (!event.target?.closest?.("[data-review-inspector]") || !event.target.closest("#workbenchWorkspace")) return;
    setWorkbenchReviewDirty(true);
  });
  document.addEventListener("keydown", (event) => {
    const reviewItem = event.target?.closest?.("[data-review-item]");
    if (!reviewItem || !reviewItem.closest("#workbenchWorkspace")) return;
    if (event.target.closest("input, select, textarea, button")) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const rows = Array.from(reviewItem.closest(".workbench-review-queue")?.querySelectorAll("[data-review-item]") || []);
      const index = rows.indexOf(reviewItem);
      const nextIndex = event.key === "ArrowDown" ? Math.min(rows.length - 1, index + 1) : Math.max(0, index - 1);
      rows[nextIndex]?.focus({ preventScroll: true });
      rows[nextIndex]?.scrollIntoView({ block: "nearest", inline: "nearest" });
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    selectWorkbenchReviewItem(reviewItem);
  });
  document.addEventListener(
    "toggle",
    (event) => {
      const noteCard = event.target?.closest?.(".annotation-note-card[data-user-note-id]");
      if (!noteCard) return;
      const noteId = text(noteCard.dataset.userNoteId).trim();
      if (!noteId) return;
      if (noteCard.open) state.userAnnotationExpandedNoteIds.add(noteId);
      else if (state.userAnnotationEditingNoteId !== noteId) state.userAnnotationExpandedNoteIds.delete(noteId);
    },
    true,
  );
  $("tree")?.addEventListener("click", (event) => {
    const toggle = event.target.closest("[data-tree-toggle-id]");
    if (toggle) {
      const id = toggle.dataset.treeToggleId;
      if (state.expandedCapabilityIds.has(id)) state.expandedCapabilityIds.delete(id);
      else state.expandedCapabilityIds.add(id);
      renderCapabilities();
      return;
    }
    selectCapabilityFromRow(event.target.closest("[data-capability-id]"));
  });
  $("detail")?.addEventListener("click", (event) => {
    const retry = event.target.closest("[data-capability-load-retry]");
    if (retry) {
      const retryKey = retry.dataset.capabilityLoadRetry || "";
      if (retryKey) state.capabilityProjectionLoadResults.delete(retryKey);
      const selectedType = capabilityItemTypeById(state.selectedCapabilityId);
      if (selectedType === "capability_focus" && retryKey.startsWith("capabilityProjection:")) {
        ensureCapabilityProjectionForFocus(state.selectedCapabilityId);
      } else {
        ensureCapabilityWorkspaceViewForSelection(state.selectedCapabilityId);
      }
      renderCapabilities();
      return;
    }
    selectCapabilityFromRow(event.target.closest("[data-capability-id]"));
  });
  $("capabilityViewControls")?.addEventListener("keydown", (event) => {
    const activeTab = event.target?.closest?.(".relation-view-tab[role='tab']");
    if (!activeTab) return;
    const tabs = Array.from(event.currentTarget.querySelectorAll(".relation-view-tab[role='tab']"));
    const index = tabs.indexOf(activeTab);
    let nextIndex = index;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = tabs.length - 1;
    else if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    const target = tabs[nextIndex] || activeTab;
    target.click();
    target.focus();
  });
  $("detail")?.addEventListener("change", (event) => {
    const tab = event.target.closest(".relation-view-radio");
    if (!tab) return;
    const nextTabId = tab.value || "overview";
    const selectTab = () => {
      state.activeCapabilityRelationTab = nextTabId;
      const activeLabel = document.querySelector(`#capabilityViewControls [for="capability-relation-tab-${state.activeCapabilityRelationTab}"]`)?.textContent?.trim();
      persistWorkspaceState();
      renderCapabilities();
      requestAnimationFrame(() => {
        const nextTab = document.querySelector(`#capabilityViewControls [for="capability-relation-tab-${state.activeCapabilityRelationTab}"]`);
        nextTab?.focus({ preventScroll: true });
        if (activeLabel) announceAppStatus(`已切换到${activeLabel}`);
      });
    };
    if (deferIssueNavigation(selectTab, "其他关系页签")) {
      document.querySelectorAll(".relation-view-radio").forEach((radio) => { radio.checked = radio.value === state.activeCapabilityRelationTab; });
    } else selectTab();
  });
  $("detail")?.addEventListener("input", (event) => {
    const input = event.target.closest("[data-relation-filter]");
    if (!input) return;
    if (isComposingSearchInput(event)) return;
    state.relationshipFilters[input.dataset.relationFilter] = input.value;
    queuePageSearchReveal(input.value);
    const field = input.dataset.relationFilter;
    const cursor = input.selectionStart;
    renderCapabilities();
    flushPageSearchReveal();
    requestAnimationFrame(() => {
      const nextInput = $("detail")?.querySelector(`[data-relation-filter="${field}"]`);
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(cursor, cursor);
      }
    });
  });
  $("detail")?.addEventListener("pointerdown", (event) => {
    const handle = event.target.closest(".relationship-column-resizer");
    if (handle) beginRelationshipColumnResize(event, handle);
  });
  document.addEventListener("input", (event) => {
    if (event.target?.id !== "environmentSearchInput") return;
    if (isComposingSearchInput(event)) return;
    const cursor = event.target.selectionStart;
    scheduleSearchHistoryCommit(event.target, event.target.value);
    setScopedSearch(event.target.value);
    queuePageSearchReveal(event.target.value, "environment-mapping");
    renderEnvironment();
    flushPageSearchReveal();
    restoreSearchInputFocus("environmentSearchInput", cursor);
  });
  $("devLifecycleStageSearch")?.addEventListener("input", (event) => {
    if (isComposingSearchInput(event)) return;
    const cursor = event.target.selectionStart;
    scheduleSearchHistoryCommit(event.target, event.target.value);
    state.devLifecycleStageSearch = event.target.value.trim();
    queuePageSearchReveal(event.target.value, "development-security");
    renderLifecycle("dev");
    flushPageSearchReveal();
    restoreSearchInputFocus("devLifecycleStageSearch", cursor);
  });
  $("dataLifecycleStageSearch")?.addEventListener("input", (event) => {
    if (isComposingSearchInput(event)) return;
    const cursor = event.target.selectionStart;
    scheduleSearchHistoryCommit(event.target, event.target.value);
    state.dataLifecycleStageSearch = event.target.value.trim();
    queuePageSearchReveal(event.target.value, "data-security");
    renderLifecycle("data");
    flushPageSearchReveal();
    restoreSearchInputFocus("dataLifecycleStageSearch", cursor);
  });
  $("environmentDetail")?.addEventListener("click", (event) => {
    const environmentCatalogToggle = event.target.closest("[data-toggle-environment-catalog]");
    if (environmentCatalogToggle) {
      state.activeEnvironmentTab = "mapping";
      state.environmentCatalogCollapsed = !state.environmentCatalogCollapsed;
      renderEnvironment({ preserveTreeScroll: true });
      return;
    }
    const environmentToggle = event.target.closest("[data-environment-tree-toggle-id]");
    if (environmentToggle) {
      state.activeEnvironmentTab = "mapping";
      const id = environmentToggle.dataset.environmentTreeToggleId;
      if (state.expandedEnvironmentIds.has(id)) state.expandedEnvironmentIds.delete(id);
      else state.expandedEnvironmentIds.add(id);
      renderEnvironment({ preserveTreeScroll: true });
      return;
    }
    const objectRow = event.target.closest("[data-environment-object-id]");
    const segmentRow = event.target.closest("[data-environment-segment-id]");
    const environmentRow = event.target.closest("[data-environment-id]");
    if (objectRow || segmentRow || environmentRow) {
      navigateWithIssueGuard(() => {
        state.activeEnvironmentTab = objectRow ? "mapping" : event.target.closest(".environment-tab-panel-mapping") ? "mapping" : "topology";
        state.selectedEnvironmentId = environmentRow?.dataset.environmentId || null;
        state.selectedEnvironmentSegmentId = segmentRow?.dataset.environmentSegmentId || null;
        state.selectedEnvironmentObjectId = objectRow?.dataset.environmentObjectId || null;
        state.selectedEnvironmentRowId = null;
        renderEnvironment({ preserveTreeScroll: true });
      }, "其他环境对象");
      return;
    }
    const row = event.target.closest("[data-environment-row-id]");
    if (!row) return;
    navigateWithIssueGuard(() => {
      state.activeEnvironmentTab = "mapping";
      state.selectedEnvironmentRowId = row.dataset.environmentRowId;
      renderEnvironment({ preserveTreeScroll: true });
    }, "其他环境行");
  });
  document.addEventListener("input", (event) => {
    if (event.target?.id !== "sourceSearchInput") return;
    if (isComposingSearchInput(event)) return;
    applySourceSearchInput(event.target);
  });
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-source-page]");
    if (!button) return;
    if (!button.closest("#maintenanceWorkspace")) return;
    const switchMaintenancePage = () => {
      shellDashboard.serviceOrigin = null;
      shellDashboard.pendingServiceId = null;
      state.activeMaintenancePage = button.dataset.sourcePage;
      if (button.dataset.referenceTab) state.activeReferenceTab = button.dataset.referenceTab;
      state.activeRoute = routeForCurrentState("maintenance");
      if (state.activeMaintenancePage === "references" && !state.activeReferenceTab) state.activeReferenceTab = "gbt";
      if (state.activeMaintenancePage === "standards") state.activeRoute = `/standards/${state.activeStandardFramework}`;
      restoreScopedSearch();
      state.selectedMaintenanceId = null;
      renderMaintenance();
      syncBrowserRoute(state.activeRoute);
      ensureRoutePackages();
      updateApplicationShellChrome();
    };
    requestAnnotationContextSwitch(switchMaintenancePage, button.textContent.trim() || "知识库页面");
  });
  window.sapdComponents?.CapabilityDirectoryMaintenanceTable?.bind?.($("sourceList"), {
    guard: navigateWithIssueGuard, map: resumeShellVisit, scope: searchScopeForCurrentState,
    restore(scope, query) {
      state.pageSearches = { ...state.pageSearches, [scope]: query };
      state.pendingPageSearchReveal = null;
    },
    select(row) {
      state.selectedMaintenanceId = row?.id || null;
      setCurrentAnnotationTarget(maintenanceUserTarget({ section: "capability-directory", selectedId: state.selectedMaintenanceId }));
    },
    match(query, index, count, row, reveal) {
      state.pendingPageSearchReveal = null;
      state.pageSearchNavigation = { scope: searchScopeForCurrentState(), query, index, count };
      updatePageSearchControls();
      clearPageSearchHighlights();
      if (row) markPageSearchTarget(row);
      if (row && reveal) scrollSearchTargetIntoView(row, 1);
    },
  });
  document.addEventListener("keydown", dismissMaintenanceOnEscape);
  $("sourceList")?.addEventListener("click", (event) => {
    const detail = event.target.closest("[data-maintenance-detail]");
    if (detail) {
      const id = detail.dataset.maintenanceDetail;
      const row = detail.closest("[data-maintenance-id]");
      if (!id || row?.dataset.maintenanceId !== id) return;
      const trigger = {
        parent: row.dataset.standardParent,
        index: [...row.querySelectorAll(`[data-maintenance-detail="${CSS.escape(id)}"]`)].indexOf(detail),
      };
      navigateWithIssueGuard(() => {
        shellDashboard.pendingServiceId = null;
        state.selectedMaintenanceId = id;
        renderMaintenance({ preserveTableScroll: true, detailId: id, previousDetail: state.maintenanceDetail, trigger });
        $("sourceDetailPane")?.querySelector("[data-shell-auxiliary-dismiss]")?.focus({ preventScroll: true });
      }, "对象详情");
      return;
    }
    const tab = event.target.closest("[data-reference-tab]");
    if (tab && !tab.dataset.sourcePage) {
      navigateWithIssueGuard(() => {
        state.activeReferenceTab = tab.dataset.referenceTab;
        restoreScopedSearch();
        state.selectedMaintenanceId = null;
        renderMaintenance();
      }, "其他参考页签");
      return;
    }
    if (event.target.closest("button, a, input, select, textarea, summary")) return;
    if (event.target.closest(".maintenance-count-bubble")) return;
    const row = event.target.closest("[data-maintenance-id]");
    if (!row) return;
    navigateWithIssueGuard(() => {
      state.selectedMaintenanceId = row.dataset.maintenanceId;
      renderMaintenance({ preserveTableScroll: true });
    }, "其他知识对象");
  });
  document.addEventListener("sapd:standard-table-select", (event) => {
    const tableId = event.detail?.tableId || "";
    const frameworkId = event.detail?.frameworkId || state.activeStandardFramework;
    if (!tableId || state.activeMaintenancePage !== "standards") return;
    if (frameworkId && frameworkId !== state.activeStandardFramework) return;
    navigateWithIssueGuard(() => {
      state.activeStandardTableId = tableId;
      restoreScopedSearch();
      state.selectedMaintenanceId = null;
      renderMaintenance();
    }, "其他标准表");
  });
  document.addEventListener("pointerdown", (event) => {
    const handle = event.target.closest(".workspace-resizer");
    if (handle) beginWorkspaceResize(event, handle);
  });
  document.addEventListener("keydown", (event) => {
    const handle = event.target.closest(".workspace-resizer");
    if (handle) adjustWorkspaceResizeFromKeyboard(event, handle);
  });
  document.addEventListener("pointerdown", (event) => {
    beginEnvironmentBasemapDrag(event);
    beginModelingPosterLightboxDrag(event);
  });
  document.addEventListener("pointerover", handleEnvironmentBasemapPointerOver);
  document.addEventListener("pointerout", handleEnvironmentBasemapPointerOut);
  document.addEventListener("pointermove", (event) => {
    updateEnvironmentBasemapDrag(event);
    updateModelingPosterLightboxDrag(event);
  });
  document.addEventListener("pointerup", (event) => {
    endEnvironmentBasemapDrag(event);
    endModelingPosterLightboxDrag(event);
  });
  document.addEventListener("pointercancel", (event) => {
    endEnvironmentBasemapDrag(event);
    endModelingPosterLightboxDrag(event);
  });
  document.addEventListener("dblclick", (event) => {
    if (!state.modelingPosterLightboxTarget) return;
    if (!event.target?.closest?.(".modeling-poster-lightbox-scroll")) return;
    applyModelingPosterLightboxZoom(1);
  });
  document.addEventListener("fullscreenchange", () => {
    if (!state.modelingPosterLightboxTarget || document.fullscreenElement) return;
    resetModelingPosterLightboxState();
    renderContent();
  });
  document.addEventListener("fullscreenchange", () => {
    const viewer = document.querySelector("[data-environment-basemap-viewer]");
    if (!viewer) return;
    window.requestAnimationFrame(() => fitEnvironmentBasemapViewer(viewer));
  });
  window.addEventListener("resize", () => {
    if (state.activeView === "capabilities") applyCapabilityCatalogState();
    document.querySelectorAll("[data-environment-basemap-viewer][data-basemap-mode='fit']").forEach((viewer) => {
      window.requestAnimationFrame(() => fitEnvironmentBasemapViewer(viewer));
    });
    window.requestAnimationFrame(updateWorkbenchPaneScrollAffordance);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state.userAnnotationDrawerOpen && event.target.closest?.("[data-annotation-drawer]")) {
      event.preventDefault();
      if (state.pendingAnnotationAction) handleAnnotationDraftCancelSwitch();
      else {
        state.userAnnotationDrawerOpen = false;
        renderUserAnnotationDrawer();
        document.querySelector("[data-annotation-drawer-toggle]")?.focus({ preventScroll: true });
      }
      return;
    }
    if (state.modelingPosterLightboxTarget && event.key === "Escape") {
      event.preventDefault();
      closeModelingPosterLightbox();
      return;
    }
    const environmentBasemapNode = event.target?.closest?.(".basemap-node[data-mx-id]");
    if (environmentBasemapNode && ["Enter", " "].includes(event.key)) {
      event.preventDefault();
      selectEnvironmentBasemapNode(environmentBasemapNode);
      return;
    }
    if (state.activeView !== "content") return;
    if (!["ArrowUp", "ArrowDown"].includes(event.key)) return;
    if (event.target?.matches?.("input, textarea, select, [contenteditable='true']")) return;
    const selected = contentRows().find((row) => row.id === state.selectedContentId);
    if (!contentSlides(selected).length) return;
    event.preventDefault();
    changeContentSlide(event.key === "ArrowDown" ? 1 : -1, "active");
  });
  document.addEventListener("click", (event) => {
    // Each legend group is owned by native <details>/<summary>. Keep the whole
    // group out of the shared document action router; otherwise a click inside
    // the group can rerender the page and reset every section at once.
    if (event.target.closest(".modeling-legend-section")) return;
    const pageSearchStep = event.target.closest("[data-page-search-step]");
    if (pageSearchStep) {
      event.preventDefault();
      event.stopPropagation();
      movePageSearchMatch(Number(pageSearchStep.dataset.pageSearchStep) || 1, pageSearchStep.dataset.pageSearchScope || searchScopeForCurrentState());
      return;
    }
    const drawerToggle = event.target.closest("[data-annotation-drawer-toggle]");
    if (drawerToggle) {
      state.userAnnotationDrawerOpen = !state.userAnnotationDrawerOpen;
      renderUserAnnotationDrawer();
      return;
    }
    if (event.target.closest("[data-annotation-drawer-close]")) {
      state.userAnnotationDrawerOpen = false;
      renderUserAnnotationDrawer();
      return;
    }
    if (event.target.closest("[data-annotation-context-add]")) {
      openAnnotationTarget(state.annotationContextMenu?.target);
      return;
    }
    if (!event.target.closest("[data-annotation-context-menu]")) {
      if (state.annotationContextMenu) {
        state.annotationContextMenu = null;
        renderUserAnnotationDrawer();
      }
    }
    if (event.target.closest("[data-annotation-draft-save-switch]")) {
      handleAnnotationDraftSaveAndSwitch();
      return;
    }
    if (event.target.closest("[data-annotation-draft-discard-switch]")) {
      handleAnnotationDraftDiscardAndSwitch();
      return;
    }
    if (event.target.closest("[data-annotation-draft-cancel-switch]")) {
      handleAnnotationDraftCancelSwitch();
      return;
    }
    const noteEdit = event.target.closest("[data-user-note-edit]");
    if (noteEdit) {
      handleUserNoteEditStart(noteEdit.dataset.userNoteEdit);
      return;
    }
    const noteJump = event.target.closest("[data-user-note-jump]");
    if (noteJump) {
      const visit = () => jumpToUserNote(noteJump.dataset.userNoteJump);
      if (!deferIssueNavigation(visit, "原对象")) visit();
      return;
    }
    const noteJumpRetry = event.target.closest("[data-annotation-jump-retry]");
    if (noteJumpRetry) {
      const retry = () => jumpToUserNote(noteJumpRetry.dataset.annotationJumpRetry);
      if (!deferIssueNavigation(retry, "原对象")) retry();
      return;
    }
    const noteEditSave = event.target.closest("[data-user-note-edit-save]");
    if (noteEditSave) {
      handleUserNoteEditSave(noteEditSave.dataset.userNoteEditSave);
      return;
    }
    if (event.target.closest("[data-user-note-edit-cancel]")) {
      handleUserNoteEditCancel();
      return;
    }
    if (event.target.closest("[data-user-note-delete-cancel]")) {
      state.userNoteDeleteId = "";
      renderUserAnnotationDrawer({ preserveScroll: true });
      return;
    }
    const confirmDelete = event.target.closest("[data-user-note-delete-confirm]");
    if (confirmDelete) {
      if (state.userNoteDeleteId === confirmDelete.dataset.userNoteDeleteConfirm) handleUserNoteDelete(state.userNoteDeleteId);
      return;
    }
    const noteDelete = event.target.closest("[data-user-note-delete]");
    if (noteDelete) {
      handleUserNoteDelete(noteDelete.dataset.userNoteDelete);
      return;
    }
    if (event.target.closest("#toggleCapabilityCatalog, #expandCapabilityCatalogTab")) {
      if (window.matchMedia?.("(max-width: 1099px)")?.matches) {
        state.capabilityCatalogNarrowExpanded = !state.capabilityCatalogNarrowExpanded;
      } else {
        state.capabilityCatalogCollapsed = !state.capabilityCatalogCollapsed;
      }
      applyCapabilityCatalogState();
      return;
    }
    if (event.target.closest("#toggleDevLifecycleCatalog, #expandDevLifecycleCatalogTab")) {
      state.devLifecycleCatalogCollapsed = !state.devLifecycleCatalogCollapsed;
      applyDevLifecycleCatalogState();
      return;
    }
    const lifecycle = event.target.closest("button.lifecycle-nav-row[data-lifecycle-kind][data-lifecycle-id]");
    if (lifecycle) {
      navigateWithIssueGuard(() => {
        const { lifecycleKind: kind, lifecycleId } = lifecycle.dataset;
        if (kind === "dev") state.selectedDevProcessId = lifecycleId;
        if (kind === "data") state.selectedDataProcessId = lifecycleId;
        renderLifecycle(kind);
        const nav = $(kind === "dev" ? "devLifecycleNav" : "dataLifecycleNav");
        const selected = Array.from(nav?.querySelectorAll("button.lifecycle-nav-row") || [])
          .find((button) => button.dataset.lifecycleId === lifecycleId);
        selected?.focus({ preventScroll: true });
      }, "其他生命周期阶段");
      return;
    }
    const environmentBasemapAction = event.target.closest("[data-environment-basemap-action]");
    if (environmentBasemapAction) {
      updateEnvironmentBasemapViewer(environmentBasemapAction.dataset.environmentBasemapAction, environmentBasemapAction);
      return;
    }
    if (environmentBasemapDragState.suppressNextClick) return;
    const environmentBasemapNode = event.target.closest(".basemap-node[data-mx-id]");
    if (environmentBasemapNode) {
      selectEnvironmentBasemapNode(environmentBasemapNode);
      return;
    }
    const environmentBasemapFullscreen = event.target.closest("[data-environment-basemap-fullscreen]");
    if (environmentBasemapFullscreen) {
      const viewer = document.querySelector("[data-environment-basemap-viewer]");
      if (viewer?.requestFullscreen) viewer.requestFullscreen().catch(() => {});
      return;
    }
    const environmentBasemapViewer = event.target.closest("[data-environment-basemap-viewer]");
    if (environmentBasemapViewer) {
      if (!event.target.closest("#environmentBasemapSelection")) clearEnvironmentBasemapSelection(environmentBasemapViewer);
      return;
    }
    const environmentBasemapMap = event.target.closest(".environment-basemap-map");
    if (environmentBasemapMap) {
      clearEnvironmentBasemapSelection(environmentBasemapMap);
      return;
    }
    const modelingPosterLightboxClose = event.target.closest("[data-modeling-poster-lightbox-close]");
    if (modelingPosterLightboxClose) {
      closeModelingPosterLightbox();
      return;
    }
    if (state.modelingPosterLightboxTarget && event.target?.classList?.contains("modeling-poster-lightbox-scroll")) {
      if (state.modelingPosterLightboxDragging) return;
      closeModelingPosterLightbox();
      return;
    }
    const modelingPosterLightboxAction = event.target.closest("[data-modeling-poster-lightbox-action]");
    if (modelingPosterLightboxAction) {
      updateModelingPosterLightboxZoom(modelingPosterLightboxAction.dataset.modelingPosterLightboxAction);
      return;
    }
    const modelingPosterOpen = event.target.closest("[data-modeling-poster-open]");
    if (modelingPosterOpen) {
      openModelingPosterLightbox(modelingPosterOpen.dataset.modelingPosterOpen || "full");
      return;
    }
    const modelingLegendAction = event.target.closest("[data-modeling-legend-action]");
    if (modelingLegendAction) {
      setModelingLegendSections(modelingLegendAction.dataset.modelingLegendAction === "expand-all");
      return;
    }
    const modelingLanguageTab = event.target.closest("[data-modeling-language-tab]");
    if (modelingLanguageTab) {
      navigateWithIssueGuard(() => {
        state.activeModelingLanguageTab = modelingLanguageTab.dataset.modelingLanguageTab;
        renderContent();
      }, "其他建模语言页签");
      return;
    }
    const maturityGuideAnchor = event.target.closest("[data-maturity-guide-anchor]");
    if (maturityGuideAnchor) {
      scrollMaturityModelGuideSection(maturityGuideAnchor.dataset.maturityGuideAnchor);
      return;
    }
    const environmentPageTab = event.target.closest("[data-environment-tab]");
    if (environmentPageTab) {
      navigateWithIssueGuard(() => {
        const nextEnvironmentTab = environmentPageTab.dataset.environmentTab;
        state.activeEnvironmentTab = nextEnvironmentTab === "mapping" ? "mapping" : "topology";
        renderEnvironment();
      }, "其他环境页签");
      return;
    }
    const contentPage = event.target.closest("[data-content-page]");
    if (contentPage && contentPage.closest("#contentWorkspace")) {
      const switchContentPage = () => {
        state.activeContentPage = contentPage.dataset.contentPage;
        state.activeRoute = routeForCurrentState("content");
        restoreScopedSearch();
        state.selectedContentId = null;
        state.selectedContentSlideIndex = 0;
        renderContent();
        syncBrowserRoute(state.activeRoute);
        ensureRoutePackages();
        updateApplicationShellChrome();
      };
      requestAnnotationContextSwitch(switchContentPage, contentPage.textContent.trim() || "安全指南页面");
      return;
    }
    const content = event.target.closest("[data-content-id]");
    if (content) {
      navigateWithIssueGuard(() => {
        state.selectedContentId = content.dataset.contentId;
        state.selectedContentSlideIndex = 0;
        renderContent();
      }, "其他指南");
    }
  });
  document.addEventListener("mouseleave", (event) => {
    const stage = event.target.closest?.(".guide-slide-stage");
    if (!stage) return;
    if (stage.contains(document.activeElement)) document.activeElement.blur?.();
  }, true);
  document.addEventListener("click", scheduleWorkspaceStatePersist);
  document.addEventListener("keydown", scheduleWorkspaceStatePersist);
  window.addEventListener("pagehide", flushWorkspaceStatePersist);
  document.addEventListener("keydown", (event) => {
    if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
    event.preventDefault();
    const input = $("searchInput");
    input?.focus();
    input?.select?.();
  });
}

async function init() {
  const dataClient = window.sapdDataClient;
  if (!dataClient) throw new Error("SAPD Wiki dataClient 未加载");
  await loadScriptOnce("./models/relationGraphModel.js?v=capability-graph-focus-untangle-20260608-3", () => Boolean(window.sapdModels?.buildLocalRelationGraphModel));
  await loadScriptOnce("./components/LocalRelationNetworkGraph.js?v=capability-graph-controls-20260701-1", () => Boolean(window.sapdComponents?.LocalRelationNetworkGraph));
  await loadScriptOnce("./components/CapabilityNetworkPlacement.js?v=native-r52-1-b6-b7-b8", () => Boolean(window.sapdComponents?.CapabilityNetworkPlacement));
  await loadScriptOnce("./components/CapabilityNetworkLayout.js?v=native-r52-1-b6-b7-b8", () => Boolean(window.sapdComponents?.CapabilityNetworkLayout));
  await loadScriptOnce("./components/CapabilityNetwork.js?v=native-r52-1-b6-dots-b7-b8", () => Boolean(window.sapdComponents?.CapabilityNetwork));
  await loadScriptOnce("./components/CapabilityLocalRelationMap.js?v=annotation-framework-anchor-20260605-1-oi156-anchor-20260630-1-oi159-overview-mode-20260701-1-capability-tabs-20260701-2-oi159-summary-20260701-1-oi159-title-tabs-20260701-1-oi159-title-baseline-20260701-1-oi159-summary-compact-20260702-1-oi159-attached-control-20260702-2-oi159-l2-summary-tabs-20260702-1-oi159-reader-summary-cards-20260702-1-oi159-definition-source-20260702-1-oi159-coverage-ratio-20260702-1-oi159-coverage-denominator-scale-20260702-1-oi159-service-coverage-scale-crop-20260702-1-native-r31-20261226-1-native-r52-20261227-1", () => Boolean(window.sapdComponents?.CapabilityLocalRelationMap));
  await loadScriptOnce("./models/environmentRelationGraphModel.js?v=environment-graph-20260521-1", () => Boolean(window.sapdModels?.buildEnvironmentRelationGraphModel));
  await loadScriptOnce("./components/EnvironmentLocalRelationMap.js?v=environment-backup-tab-removal-20260629-1-oi156-anchor-20260630-1-oi154-page-search-nav-20260703-1-oi154-search-p6-20260703-1-oi154-search-p7-20260703-1-oi154-search-p8-20260703-1-oi154-local-search-baseline-20260703-1-oi154-all-local-search-baseline-20260703-1-oi154-search-toolbar-align-20260703-1-oi154-env-search-tab-preserve-20260703-1-oi154-basemap-search-remove-20260703-1-oi154-default-shell-20260704-1-oi154-single-tab-state-20260704-1-oi185-domain-search-history-20260705-1-service-scope-chip-color-20260709-3-p1-1-runtime-state-20260714-1-directory-shell-20260714-1-environment-drawio-expand-20260721-2-043-20261213-1-apple-20261221-native-r52-20261227-1", () => Boolean(window.sapdComponents?.EnvironmentLocalRelationMap));
  mountAppShellComponents();
  setupAnnotationSurfaceObserver();
  bindEvents();
  const restoredState = readWorkspaceState();
  window.addEventListener("hashchange", restoreRouteFromLocation);
  window.addEventListener("popstate", restoreRouteFromLocation);
  const browserRoute = routeFromBrowserLocation();
  const restoredRoute = normalizeAppRoute(restoredState?.activeRoute || "");
  const initialRoute = browserRoute;
  activateRoute(initialRoute, { replace: true });
  if (restoredRoute === state.activeRoute) applyWorkspaceState(restoredState);
  persistWorkspaceState();
  renderActiveView();
  loadMcpControlPanel();
  window.setInterval(() => {
    if (document.hidden || state.mcpControlLoading || state.mcpPendingAction) return;
    loadMcpControlPanel({ force: true, silent: true });
  }, 2000);
  scheduleOverviewWarmup();
}

init();
