(function () {
  const components = (window.sapdComponents = window.sapdComponents || {});
  const utils = components.utils || {};
  const text = utils.text || ((value) => (value == null ? "" : String(value)));
  const list = utils.list || ((value) => (Array.isArray(value) ? value : []));
  const escapeHtml =
    utils.escapeHtml ||
    ((value) =>
      text(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;"));

  const STORAGE_KEY = "sapd-wiki-maturity-controlled-demo-v2.1";
  const DASHBOARD_SUMMARY_STORAGE_KEY = "sapd-wiki-maturity-dashboard-summary-v1";
  const TAB_STORAGE_KEY = "sapd-wiki-maturity-project-tabs-v1";
  const LEGACY_PROJECT_ROUTE_ID = "project-001";
  const CONTROLLED_DEMO_PROJECT_IDS = new Set(["demo-project-001", "demo-project-002", "demo-project-003", "demo-project-004", "demo-project-005"]);
  const CONTROLLED_DEMO_REVISIONS = new Map([
    ["demo-project-001", "v1.6-two-fixed-seeds-20260919-r2-in-progress"],
    ["demo-project-002", "v1.6-two-fixed-seeds-20260919-r2-completed"],
  ]);
  const PROJECT_TAB_IDS = new Set(["overview", "template", "scoring", "review", "results", "report", "report-v2"]);
  const FORMAL_RESULT_TAB_IDS = new Set(["results", "report", "report-v2"]);
  const DIRECTORY_PANE_METRICS = components.AppShell?.directoryPaneMetrics || {
    defaultWidth: 276,
    minWidth: 260,
    maxWidth: 520,
    handleWidth: 6,
  };
  const LEVELS = ["L1", "L2", "L3", "L4", "L5"];
  const DIMENSIONS = [
    ["organization", "组织与角色"],
    ["process", "制度与流程"],
    ["tool", "平台与工具"],
    ["data", "数据与信息"],
  ];
  const LEVEL_NAMES = {
    L1: "非正式执行",
    L2: "计划跟踪",
    L3: "充分定义",
    L4: "量化控制",
    L5: "持续优化",
  };
  const CUSTOM_TEMPLATE_RUBRIC_RESOLUTION_POLICY = "LATEST_BY_ASSESSMENT_POINT_ORIGIN";
  const BASE_KNOWLEDGE_RUBRIC_POLICY = "BASE_KNOWLEDGE_LATEST";
  const CUSTOM_GENERIC_RUBRIC_POLICY = "CUSTOM_GENERIC_LATEST";
  const RADAR_SHORT_LABELS = {
    "T-AS.AD": "体系架构",
    "T-AS.AM": "资产管理",
    "T-AS.CM": "配置加固",
    "T-AS.VM": "漏洞补丁",
    "T-AS.IA": "身份访问",
    "T-AS.DS": "开发安全",
    "T-AS.LA": "日志审计",
    "T-AS.CG": "密码服务",
    "T-AS.DG": "数据治理",
    "T-PD.PP": "边界防护",
    "T-PD.AC": "访问控制",
    "T-PD.TP": "威胁防护",
    "T-PD.DP": "数据防护",
    "T-AD.SA": "态势感知",
    "T-AD.IR": "事件响应",
    "T-AD.SV": "架构评估",
    "T-IN.IO": "情报运营",
    "T-IN.IP": "情报生产",
    "T-OF.AT": "进攻反制",
    "G-SP.SM": "战略管理",
    "M-PM.PL": "安全规划",
    "M-PM.PR": "安全建设",
    "M-SA.AM": "安全保障",
    "M-SA.RM": "风险管理",
    "M-SA.RE": "合规管理",
    "M-SA.TP": "第三方",
    "M-SA.OP": "安全运行",
    "M-SA.CO": "安全协同",
    "M-SE.SE": "监督检查",
    "M-SE.PE": "绩效考核",
    "M-PS.HS": "人员管理",
    "M-PS.CT": "意识培养",
  };
  const EVIDENCE_NAMES = {
    E0: "无证据",
    E1: "文档证据",
    E2: "配置证据",
    E3: "运行证据",
    E4: "审计证据",
    E5: "持续证据",
  };
  const PROJECT_STATUS_NAMES = {
    draft: "草稿",
    template_configuring: "模板配置中",
    template_ready: "模板已保存",
    scoring: "评分中",
    score_review: "评分检查中",
    completed: "评估完成",
    reported: "已生成报告",
    archived: "已归档",
  };
  const LOCKED_ASSESSMENT_STATUSES = new Set(["completed", "reported", "archived"]);
  const ROADMAP_STATUSES = ["待规划", "已确认", "进行中", "已完成", "暂缓"];
  const REPORT_V2_FIELDS = [
    { id: "diagnosticInterpretation", stage: "1", label: "能力全景解读", maxLength: 220, question: "差距主要分布在哪里，哪些异常点需要优先解释？", structure: "差距分布 → 集中区域 → 异常点 → 优先切入点" },
    { id: "diagnosticManagementImplication", stage: "1", label: "诊断的管理含义", maxLength: 220, question: "四维差距对管理机制和能力建设方式意味着什么？", structure: "四维事实 → 管理影响 → 需要验证的机制" },
    { id: "executiveSummary", stage: "2", label: "总体差距研判", maxLength: 280, question: "为什么总体差距需要体系化处理，会影响哪些业务目标？", structure: "总体差距 → 体系性原因 → 业务影响" },
    { id: "keyFindings", stage: "2", label: "四维短板研判", maxLength: 280, question: "四个维度之间如何相互制约，主要原因是什么？", structure: "最高/最低维度 → 相互关系 → 原因判断" },
    { id: "managementRecommendations", stage: "3", label: "优先能力建设原则", maxLength: 280, question: "应采用什么跨部门建设原则和验收要求？", structure: "优先方向 → 责任协同 → 资源原则 → 验收证据" },
    { id: "nextSteps", stage: "3", label: "执行准备研判", maxLength: 280, question: "启动整改前必须满足哪些条件，30/60/90 天如何推进？", structure: "前置条件 → 30 天 → 60 天 → 90 天" },
    { id: "executionRiskConclusion", stage: "3", label: "执行风险结论", maxLength: 220, question: "当前首要执行风险是什么，可能造成什么影响？", structure: "风险 → 影响 → 处置要求" },
    { id: "executiveConclusionTitle", stage: "4", label: "管理层核心判断", maxLength: 60, question: "当前最需要管理层认识到什么？", structure: "一句话判断，不只重复分数", singleLine: true },
    { id: "executiveCurrentState", stage: "4", label: "现状解释", maxLength: 120, question: "当前阶段意味着什么，与目标状态有什么关键区别？", structure: "当前阶段 → 目标阶段 → 核心区别" },
    { id: "executiveJudgement", stage: "4", label: "原因判断", maxLength: 160, question: "差距属于局部问题还是体系问题，主要成因是什么？", structure: "问题性质 → 主要成因 → 判断依据" },
    { id: "executiveDecisionRecommendation", stage: "4", label: "决策建议", maxLength: 160, question: "管理层本次应批准哪些优先方向和时间要求？", structure: "批准事项 → 优先顺序 → 时间要求" },
    { id: "executiveMeetingDecision", stage: "5", label: "会议决议主张", maxLength: 80, question: "本次会议需要形成什么授权或决议？", structure: "决议对象 → 授权范围 → 生效要求", singleLine: true },
    { id: "decisionResponsibility", stage: "5", label: "责任授权决议", maxLength: 80, question: "牵头部门、流程所有者和协同关系如何明确？", structure: "牵头方 → 所有者 → 协同原则", singleLine: true },
    { id: "decisionResources", stage: "5", label: "资源投入决议", maxLength: 80, question: "人员、预算、平台和数据投入边界是什么？", structure: "资源类型 → 投入边界 → 优先顺序", singleLine: true },
    { id: "decisionCadence", stage: "5", label: "治理节奏决议", maxLength: 80, question: "整改周期、检查频率和复评要求如何确定？", structure: "周期 → 检查 → 验收 → 复评", singleLine: true },
  ];
  const REPORT_V2_STAGES = [
    { id: "1", index: "01", label: "解释数据", note: "先把雷达、差距和四维结果转成客观解读" },
    { id: "2", index: "02", label: "形成研判", note: "判断总体差距与四维短板之间的关系" },
    { id: "3", index: "03", label: "提出行动", note: "形成建设原则、执行准备和风险要求" },
    { id: "4", index: "04", label: "压缩摘要", note: "把前序判断压缩为管理层可读摘要" },
    { id: "5", index: "05", label: "形成决议", note: "明确责任、资源与治理节奏" },
  ];

  const model = {
    root: null,
    route: "/workbench/maturity",
    navigate: null,
    loading: false,
    loaded: false,
    loadPromise: null,
    error: "",
    workspace: null,
    details: {},
    activeTab: "scoring",
    selectedCapabilityId: "",
    selectedFocusId: "",
    selectedScoreItemId: "",
    selectedScoreViewLevel: "",
    selectedScoreViewId: "",
    selectedTemplateCapabilityId: "",
    selectedTemplateNodeType: "",
    selectedTemplateNodeId: "",
    templateContextMenu: null,
    templateCanvasContextMenu: null,
    templateLooseComposer: null,
    templateInlineCreate: null,
    templateInlineErrors: {},
    templateHistoryProjectId: "",
    templateHistorySnapshot: null,
    templateUndoStack: [],
    templateRedoStack: [],
    templateHistoryRestoring: false,
    templateDragState: null,
    templateMouseDrag: null,
    templateMindmapPointerDrag: null,
    templateMindmapGesture: null,
    templateMindmapGestureTimer: 0,
    templateMindmapPanX: 18,
    templateMindmapPanY: 10,
    templateMindmapZoom: 0.5,
    templateMindmapLayoutCache: null,
    templateDerivedCacheKey: "",
    templateMindmapViewProjectId: "",
    templateMindmapPendingCenter: false,
    templateOutlineOpen: false,
    templateInspectorOpen: false,
    templateInspectorSaveMessage: "",
    templateCollapseProjectId: "",
    collapsedTemplateNodeKeys: [],
    collapsedTemplateNodeKeySetSource: null,
    collapsedTemplateNodeKeySet: new Set(),
    workspaceBackgroundRefreshPromise: null,
    suppressTemplateClick: false,
    projectObjectSearch: "",
    projectObjectSearchIndex: 0,
    projectHistoryPage: 0,
    projectInfoEditId: "",
    projectInfoDraft: {},
    savingProjectInfo: null,
    projectInfoErrors: {},
    unlockConfirmProjectId: "",
    projectDeleteCandidateId: "",
    projectDeleteStep: 0,
    templateDeleteCandidateId: "",
    templateDeleteStep: 0,
    deleteReturnFocusSelector: "",
    deleteModalInertElements: [],
    deleteModalKeyboardBound: false,
    persistenceTimer: 0,
    pendingPersistenceDetail: null,
    listSearch: "",
    homeView: "projects",
    homeOrigin: null,
    listStatus: "all",
    listTemplateType: "all",
    listOwner: "all",
    listIndustry: "all",
    projectListPage: 1,
    projectListPageSize: 5,
    templateManagerView: "all",
    templateManagerPage: 1,
    templateManagerPageSize: 5,
    expandedProjectId: "",
    createOpen: false,
    createStep: 1,
    createErrors: {},
    createDraftProjectId: "",
    createDraft: {
      name: "",
      organization: "",
      industry: "",
      companySize: "",
      customerCharacteristics: "",
      constraints: "",
      owner: "",
      plannedStartDate: "",
      plannedEndDate: "",
      assessors: "",
      note: "",
      templateType: "",
      templateLibraryId: "",
    },
    scoringSearch: "",
    scoringStatus: "all",
    scoringEvidence: "all",
    focusBatchOpen: false,
    focusBatchLevel: "L3",
    focusBatchClearConfirmId: "",
    focusTargetBatchLevel: "L3",
    focusTargetClearConfirmId: "",
    capabilityBatchOpen: false,
    capabilityBatchLevel: "L3",
    capabilityBatchClearConfirmId: "",
    capabilityTargetBatchLevel: "L3",
    capabilityTargetClearConfirmId: "",
    capabilityL2BatchDrafts: {},
    capabilityL2BatchDraftDirty: {},
    capabilityL2UniformModes: {},
    l2ValidationError: null,
    scoreContextResizeBound: false,
    hierarchyExpansionByProject: {},
    directoryInitializedByProject: {},
    scoreDirectoryUiByProject: {},
    scoreDirectoryResizeCleanup: null,
    resultsView: "customer",
    reportEditingSection: "",
    reportV2Stage: "1",
    reportDownloadProjectId: "",
    reportDownloadFormat: "html",
    validation: null,
    calculating: false,
    reportGenerating: false,
    calculationSequence: 0,
    calculationTimer: 0,
    calculationPromise: null,
    toast: "",
    toastTone: "info",
    toastRoute: "",
    boundRoot: null,
    lastRenderContext: "",
  };

  const SCORE_DIRECTORY_MIN_WIDTH = DIRECTORY_PANE_METRICS.minWidth;
  const SCORE_DIRECTORY_MAX_WIDTH = DIRECTORY_PANE_METRICS.maxWidth;
  const SCORE_WORKBENCH_MIN_WIDTH = 640;

  function clone(value) {
    if (typeof structuredClone === "function") return structuredClone(value);
    return JSON.parse(JSON.stringify(value));
  }

  function normalizeTargetFields(entry) {
    if (!entry || typeof entry !== "object") return entry;
    if (!Object.prototype.hasOwnProperty.call(entry, "targetElements")) {
      entry.targetElements = LEVELS.includes(entry.targetLevel)
        ? DIMENSIONS.reduce((values, [key]) => ({ ...values, [key]: entry.targetLevel }), {})
        : {};
    }
    if (!Object.prototype.hasOwnProperty.call(entry, "targetDimensionNotes")) {
      entry.targetDimensionNotes = text(entry.targetReason)
        ? DIMENSIONS.reduce((values, [key]) => ({ ...values, [key]: text(entry.targetReason) }), {})
        : {};
    }
    entry.dimensionNotes = entry.dimensionNotes && typeof entry.dimensionNotes === "object" ? entry.dimensionNotes : {};
    return entry;
  }

  function syncLegacyTargetProjection(entry) {
    normalizeTargetFields(entry);
    const targetLevels = DIMENSIONS.map(([key]) => entry.targetElements?.[key]);
    entry.targetLevel = targetLevels.every((level) => LEVELS.includes(level)) && new Set(targetLevels).size === 1 ? targetLevels[0] : "";
    const notes = DIMENSIONS.map(([key]) => text(entry.targetDimensionNotes?.[key]).trim()).filter(Boolean);
    entry.targetReason = notes[0] || "";
    entry.targetConfirmed = hasCompleteElements(entry.targetElements);
    return entry;
  }

  function normalizeScoreEntries(entries) {
    return list(entries).map((entry) => normalizeTargetFields(entry));
  }

  function unwrap(response) {
    return response && typeof response === "object" && Object.prototype.hasOwnProperty.call(response, "data") ? response.data : response;
  }

  function nowLabel() {
    const date = new Date();
    const pad = (value) => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function uid(prefix) {
    if (window.crypto?.randomUUID) return `${prefix}:${window.crypto.randomUUID()}`;
    return `${prefix}:${Date.now()}:${Math.random().toString(16).slice(2)}`;
  }

  let localStoreReadAvailable = true;
  let localStoreFailure = null;

  function localStoreFailureSnapshot() {
    return localStoreFailure ? { ...localStoreFailure } : null;
  }

  function localStoreErrorName(error) {
    const name = typeof error?.name === "string" ? error.name.trim() : "";
    return name || "UnknownError";
  }

  function localStoreUtf8ByteLength(value) {
    let size = 0;
    for (const character of String(value || "")) {
      const codePoint = character.codePointAt(0);
      size += codePoint <= 0x7f ? 1 : codePoint <= 0x7ff ? 2 : codePoint <= 0xffff ? 3 : 4;
    }
    return size;
  }

  function recordLocalStoreFailure({ stage, kind, error = null, byteSize = 0 }) {
    localStoreFailure = {
      stage,
      kind,
      errorName: localStoreErrorName(error),
      byteSize: Math.max(0, Number(byteSize) || 0),
    };
    return localStoreFailure;
  }

  function clearLocalStoreFailure() {
    localStoreFailure = null;
  }

  function localStoreWriteFailureKind(error) {
    const name = localStoreErrorName(error);
    if (name === "QuotaExceededError" || Number(error?.code) === 22 || Number(error?.code) === 1014) return "quota_exceeded";
    const domExceptionNames = new Set(["AbortError", "DataError", "InvalidStateError", "NotAllowedError", "OperationError", "SecurityError", "UnknownError"]);
    const isDomException = (typeof DOMException !== "undefined" && error instanceof DOMException) || domExceptionNames.has(name);
    return isDomException ? "write_dom_exception" : "write_unknown";
  }

  function localStoreFailureMessage(subject = "本地成熟度数据") {
    const label = text(subject).trim() || "本地成熟度数据";
    switch (localStoreFailure?.kind) {
      case "quota_exceeded":
        return `${label}未保存：App 或浏览器本地存储容量不足。请先导出仍需保留的项目或模板，再删除明确不再需要的内容后重试。`;
      case "read_unavailable":
        return "本地成熟度数据当前无法读取；为保护现有数据，本次未写入。请确认 App 或浏览器存储可用后重试。";
      case "read_invalid_json":
        return "已有本地成熟度数据无法解析；为保护现有数据，本次未写入。请保留当前数据并联系维护人员处理。";
      case "read_invalid_structure":
        return "已有本地成熟度数据结构无效；为保护现有数据，本次未写入。请保留当前数据并联系维护人员处理。";
      case "project_changed":
        return "此项目已在另一处修改或删除，当前输入已保留。请重新载入并核对。";
      case "serialize_failed":
        return `${label}无法序列化，本次未写入。请撤销最近一次编辑后重试；持续失败请提供诊断信息。`;
      case "write_unavailable":
        return `${label}未保存：本地存储写入接口当前不可用。本次未覆盖现有数据，请重新打开 App 或页面后重试。`;
      case "write_dom_exception":
        return `${label}未保存：App 或浏览器拒绝了本地写入。本次未覆盖现有数据，请重新打开 App 或页面后重试。`;
      case "write_unknown":
      default:
        return `${label}写入失败，本次未覆盖现有数据。请保留当前页面并重试；持续失败请提供诊断信息。`;
    }
  }

  function isRecord(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }

  function safeStore() {
    let raw = null;
    try {
      const storage = window.localStorage;
      if (!storage || typeof storage.getItem !== "function") {
        localStoreReadAvailable = false;
        recordLocalStoreFailure({ stage: "read", kind: "read_unavailable" });
        return {};
      }
      raw = storage.getItem(STORAGE_KEY);
    } catch (error) {
      localStoreReadAvailable = false;
      recordLocalStoreFailure({ stage: "read", kind: "read_unavailable", error });
      return {};
    }
    let parsed = {};
    try {
      parsed = raw ? JSON.parse(raw) : {};
    } catch (error) {
      localStoreReadAvailable = false;
      recordLocalStoreFailure({ stage: "parse", kind: "read_invalid_json", error });
      return {};
    }
    if (!isRecord(parsed) || (Object.prototype.hasOwnProperty.call(parsed, "projects") && !isRecord(parsed.projects))) {
      localStoreReadAvailable = false;
      recordLocalStoreFailure({ stage: "structure", kind: "read_invalid_structure", error: new TypeError("invalid maturity local store structure") });
      return {};
    }
    localStoreReadAvailable = true;
    clearLocalStoreFailure();
    return parsed;
  }

  function dashboardSummaryEntry(detail) {
    const project = detail?.project || {};
    const summary = detail?.result?.summary || {};
    const completionReady = Number(summary.completionRate || 0) >= 100
      && Number(summary.notScoredCount || 0) === 0
      && Number(summary.targetBelowCurrentCount || 0) === 0;
    const resultReady = Boolean(
      detail?.result?.ok
      && LOCKED_ASSESSMENT_STATUSES.has(text(project.status))
      && !detail.resultStale
      && (summary.statisticsReady === true ? completionReady : summary.statisticsReady == null && completionReady)
    );
    return {
      id: text(project.id),
      name: text(project.name),
      organization: text(project.organization),
      status: text(project.status),
      statusLabel: PROJECT_STATUS_NAMES[project.status] || text(project.status) || "状态未填写",
      updatedAt: text(project.updatedAt),
      currentIndex: resultReady && Number.isFinite(Number(summary.currentIndex)) ? Number(summary.currentIndex) : null,
      currentLevel: resultReady ? text(summary.currentLevel) : "",
      completionRate: Number.isFinite(Number(summary.completionRate)) ? Number(summary.completionRate) : 0,
      resultReady,
      route: `/workbench/maturity/${encodeURIComponent(project.id || "")}`,
    };
  }

  function readDashboardSummary() {
    try {
      const storage = window.localStorage;
      if (!storage || typeof storage.getItem !== "function") return { available: false, entries: [] };
      const raw = storage.getItem(DASHBOARD_SUMMARY_STORAGE_KEY);
      if (raw == null) return { available: false, entries: [] };
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.some((item) => !isRecord(item) || !text(item.id))) {
        return { available: false, entries: [] };
      }
      return { available: true, entries: parsed };
    } catch {
      return { available: false, entries: [] };
    }
  }

  function writeDashboardSummaryEntries(entries, keepOnFailure = false) {
    try {
      const storage = window.localStorage;
      if (!storage || typeof storage.setItem !== "function") return false;
      storage.setItem(DASHBOARD_SUMMARY_STORAGE_KEY, JSON.stringify(entries));
      return true;
    } catch {
      if (keepOnFailure) return false;
      try {
        window.localStorage?.removeItem(DASHBOARD_SUMMARY_STORAGE_KEY);
      } catch {
        // Derived summary remains unavailable; the full maturity store is untouched.
      }
      return false;
    }
  }

  function updateDashboardSummary(detail) {
    const projectId = text(detail?.project?.id);
    if (!projectId) return false;
    const storedSummary = readDashboardSummary();
    const entries = (storedSummary.available
      ? storedSummary.entries
      : Object.values(model.details || {})
          .filter((item) => item?.project?.id && !item.project.templateWorkspace && !isControlledDemoProject(item))
          .map(dashboardSummaryEntry))
      .filter((item) => text(item.id) !== projectId);
    if (!detail.project.templateWorkspace && !isControlledDemoProject(detail)) entries.push(dashboardSummaryEntry(detail));
    entries.sort((left, right) => text(right.updatedAt).localeCompare(text(left.updatedAt), "zh-Hans-CN", { numeric: true }));
    return writeDashboardSummaryEntries(entries);
  }

  function refreshDashboardProgress(detail) {
    const { id, completionRate } = dashboardSummaryEntry(detail);
    const { entries } = readDashboardSummary();
    const row = entries.find(item => item.id === id);
    if (!row || row.completionRate === completionRate) return;
    row.completionRate = completionRate;
    writeDashboardSummaryEntries(entries, true);
  }

  function removeDashboardSummary(projectId) {
    const normalized = text(projectId);
    if (!normalized) return false;
    const summary = readDashboardSummary();
    if (!summary.available) return false;
    return writeDashboardSummaryEntries(summary.entries.filter((item) => text(item.id) !== normalized));
  }

  function rebuildDashboardSummary(details) {
    const entries = Object.values(details || {})
      .filter((detail) => detail?.project?.id && !detail.project.templateWorkspace && !isControlledDemoProject(detail))
      .map(dashboardSummaryEntry)
      .sort((left, right) => text(right.updatedAt).localeCompare(text(left.updatedAt), "zh-Hans-CN", { numeric: true }));
    const current = readDashboardSummary();
    if (current.available && JSON.stringify(entries) === JSON.stringify(current.entries)) return true;
    return writeDashboardSummaryEntries(entries);
  }

  function writeStore(store) {
    if (!localStoreReadAvailable) return false;
    let storage = null;
    try {
      storage = window.localStorage;
    } catch (error) {
      recordLocalStoreFailure({ stage: "write", kind: localStoreWriteFailureKind(error), error });
      return false;
    }
    if (!storage || typeof storage.setItem !== "function") {
      recordLocalStoreFailure({ stage: "write", kind: "write_unavailable" });
      return false;
    }
    let serialized = "";
    try {
      serialized = JSON.stringify(store);
    } catch (error) {
      recordLocalStoreFailure({ stage: "serialize", kind: "serialize_failed", error });
      return false;
    }
    try {
      storage.setItem(STORAGE_KEY, serialized);
      clearLocalStoreFailure();
      return true;
    } catch (error) {
      recordLocalStoreFailure({
        stage: "write",
        kind: localStoreWriteFailureKind(error),
        error,
        byteSize: localStoreUtf8ByteLength(serialized),
      });
      return false;
    }
  }

  function projectIdFromRoute(route = model.route) {
    const normalized = text(route).replace(/^#/, "").split("?")[0].replace(/\/+$/, "");
    const prefix = "/workbench/maturity/";
    if (!normalized.startsWith(prefix)) return "";
    const projectId = decodeURIComponent(normalized.slice(prefix.length));
    return projectId === LEGACY_PROJECT_ROUTE_ID && !Object.prototype.hasOwnProperty.call(model.details, projectId) ? "demo-project-001" : projectId;
  }

  function projectTabStore() {
    const tabs = {};
    for (const storage of [window.localStorage, window.sessionStorage]) {
      try {
        const parsed = JSON.parse(storage?.getItem(TAB_STORAGE_KEY) || "{}");
        if (parsed && typeof parsed === "object") Object.assign(tabs, parsed);
      } catch {
        // Continue to the next browser-scoped storage.
      }
    }
    return tabs;
  }

  function rememberedProjectTab(route = model.route) {
    const projectId = projectIdFromRoute(route);
    const candidate = projectId ? text(projectTabStore()[projectId]) : "";
    const detail = projectId ? model.details[projectId] : null;
    if (detail?.project?.templateWorkspace) return "template";
    if (detail?.project?.templateType === "custom" && detail.project.status === "template_configuring" && (!candidate || candidate === "scoring")) return "template";
    if (PROJECT_TAB_IDS.has(candidate)) return candidate;
    return "scoring";
  }

  function rememberProjectTab(tab = model.activeTab, projectId = projectIdFromRoute()) {
    if (!projectId || !PROJECT_TAB_IDS.has(tab)) return false;
    const tabs = projectTabStore();
    if (tabs[projectId] === tab) return true;
    tabs[projectId] = tab;
    for (const storage of [window.localStorage, window.sessionStorage]) {
      try {
        storage?.setItem(TAB_STORAGE_KEY, JSON.stringify(tabs));
        return true;
      } catch {
        // localStorage may be full because report content is large; sessionStorage keeps refresh continuity.
      }
    }
    return false;
  }

  function reportPersistenceReceipt(report) {
    if (!report?.id) return report || null;
    return {
      id: report.id,
      ok: report.ok !== false,
      formal: Boolean(report.formal),
      status: report.status || "",
      generatedAt: report.generatedAt || "",
      fileNames: clone(report.fileNames || {}),
      reportModel: { schemaVersion: report.reportModel?.schemaVersion || "" },
      html: "",
      markdown: "",
      persistence: report.persistence && typeof report.persistence === "object" ? clone(report.persistence) : "receipt_only",
    };
  }

  function compactTemplateForLocalStorage(template, baseTemplate = model.workspace?.template) {
    if (!template || template.type !== "custom") return template || null;
    const compact = clone(template);
    const baseItems = new Map(list(baseTemplate?.scoreItems).map((item) => [item.id, item]));
    compact.scoreItems = list(compact.scoreItems).map((item) => {
      const explicitCustom = item.rubricSourcePolicy === CUSTOM_GENERIC_RUBRIC_POLICY || templateRecordIsCustom(item);
      const base = explicitCustom ? null : baseItems.get(item.rubricSourceRef || item.rubricStorageRef || item.id);
      const stored = { ...item };
      if (base) {
        stored.rubricStorageRef = base.id;
        stored.rubricSourcePolicy = BASE_KNOWLEDGE_RUBRIC_POLICY;
        stored.rubricSourceRef = base.id;
      } else if (explicitCustom) {
        stored.rubricStoragePolicy = CUSTOM_GENERIC_RUBRIC_POLICY;
        stored.rubricSourcePolicy = CUSTOM_GENERIC_RUBRIC_POLICY;
        stored.rubricSourceRef = "custom-generic";
      } else {
        return item;
      }
      delete stored.rubricEntries;
      delete stored.assessmentRubricEntries;
      return stored;
    });
    return compact;
  }

  function compactMaturityStoreForRetry(store) {
    Object.values(store.projects || {}).forEach((stored) => {
      if (!stored || typeof stored !== "object" || LOCKED_ASSESSMENT_STATUSES.has(stored.project?.status)) return;
      if (stored.template?.type === "custom") stored.template = compactTemplateForLocalStorage(stored.template);
      stored.exchangeBatches = list(stored.exchangeBatches).slice(-8);
      stored.scoreImportIssues = list(stored.scoreImportIssues).slice(-80);
    });
    store.templateLibrary = list(store.templateLibrary).map((item) => {
      if (item?.template) return { ...item, template: compactTemplateForLocalStorage(item.template) };
      return compactTemplateForLocalStorage(item);
    });
    return store;
  }

  // Calculation results contain a rebuildable copy of the V1.6 rubric for
  // every capability. Keep the user-owned project, score, evidence, history,
  // template and report data in the durable store, but do not duplicate this
  // derived payload across every local save. Hydration marks the result stale
  // and refreshHydratedAssessments recalculates it from those user-owned
  // inputs. Older payloads that still contain result remain readable.
  function compactDerivedResultsForLocalStorage(store) {
    Object.values(store.projects || {}).forEach((stored) => {
      if (!stored || typeof stored !== "object" || LOCKED_ASSESSMENT_STATUSES.has(stored.project?.status)) return;
      if (stored.result && typeof stored.result === "object") {
        stored.result = null;
        stored.resultStale = true;
      }
    });
    return store;
  }

  // Both opt-in SQLite modes own their revisions. Never merge browser data on load.
  const serverBacked = (workspace) => ["isolated_sqlite", "local_sqlite"].includes(workspace?.persistence);
  const isolated = () => serverBacked(model.workspace);
  const persistentStore = () => model.workspace?.persistence === "local_sqlite";
  const positionKey = (id) => "sapd.maturity.position." + (persistentStore() ? model.workspace.workspaceId + "." : "") + id;

  function storeIdentity() {
    if (!persistentStore()) return {};
    const { storageVersion, workspaceId } = model.workspace;
    if (storageVersion !== 2 || !/^[0-9a-f]{32}$/.test(workspaceId)) throw new Error("本地工作区版本或标识不符，请核验后重新打开。");
    return { workspaceId };
  }

  function projectRequest(detail) {
    const p = detail?.project;
    return { ...(p ? { id: p.id, revision: p.revision, binding: p.binding } : {}), ...storeIdentity() };
  }
  const fixedOriginal = (detail) => Boolean(detail?.project?.fixedExample || CONTROLLED_DEMO_PROJECT_IDS.has(detail?.project?.id));
  const archivedOriginal = (detail) => isolated() && Boolean(detail?.project?.browserArchive || detail?.project?.snapshotMissing);
  const immutable = (detail) => archivedOriginal(detail) || fixedOriginal(detail) || detail?.project?.status === "archived" || detail?.project?.snapshotMissing || detail?.project?.resumePending || detail?.project?.legacyLocked;
  const canScore = (detail) => Boolean(detail?.project && !immutable(detail) && !detail.project.readOnly && !detail.project.templateWorkspace
    && ["scoring", "score_review"].includes(detail.project.status) && (!isolated() || detail.project.binding));
  const writes = new WeakMap();
  const originalRecords = new WeakMap();
  let archiveRead = null;
  // Browser-local records have no revision counter. Compare only this
  // project's actual persisted representation, before hydration expands it.
  const localProjectVersions = new Map();

  function projectStorageMatches(store, id, version = localProjectVersions.get(id), reportFailure = true) {
    if (!localStoreReadAvailable) return false;
    if (list(store.deletedProjectIds).some((item) => text(item?.id || item) === id)
        || JSON.stringify(store.projects?.[id]) !== version) {
      if (reportFailure) recordLocalStoreFailure({ stage: "write", kind: "project_changed" });
      return false;
    }
    return true;
  }

  function rememberPosition(detail) {
    if (!detail?.scoringLocation) return true;
    const location = { ...detail.scoringLocation, binding: detail.project.binding || detail.project.templateSnapshotId };
    const item = list(detail.template?.scoreItems).find((i) => i.id === location.scoreItemId);
    location.scopeCode = item?.scopeCode || "";
    try {
      window.localStorage?.setItem(positionKey(detail.project.id), JSON.stringify(location));
      return true;
    } catch { return false; }
  }

  function loadPosition(detail) {
    try {
      const raw = window.localStorage?.getItem(positionKey(detail.project.id));
      if (raw) detail.scoringLocation = JSON.parse(raw);
    } catch { /* An unavailable navigation preference cannot change scores. */ }
  }

  function isInitialScoreSuggestion(detail) {
    // Activation supplies an unbound FOCUS on the first template item. It is not
    // a saved visit. A resumed assessment and an explicit local visit are bound.
    const location = detail.scoringLocation;
    if (!detail.project.binding || detail.project.resumedFrom || !location || location.binding
        || location.ordinal != null || location.viewLevel !== "FOCUS") return false;
    const initial = list(detail.template?.scoreItems).find((item) => item.id);
    return Boolean(initial && location.scoreItemId === initial.id
      && location.focusId === initial.focusId && location.viewId === initial.focusId
      && location.capabilityId === initial.capabilityId && location.scopeCode === initial.scopeCode);
  }

  function prepareDetail(detail) {
    if (isInitialScoreSuggestion(detail)) detail.scoringLocation = null;
    detail.scoreEntries = normalizeScoreEntries(detail.scoreEntries);
    if (detail.project.resumedFrom && !LOCKED_ASSESSMENT_STATUSES.has(detail.project.status)) {
      for (const entry of detail.scoreEntries) entry.reviewElements = {};
    }
    detail.reportNarrative ||= defaultReportNarrative();
    detail.reportV2Conclusions ||= defaultReportV2Conclusions();
    detail.calculationRevision ||= 0;
    detail.localSaveState = "saved";
    detail.resultStale = Boolean(detail.resultStale || detail.project.resultStale || detail.project.resumePending);
    loadPosition(detail);
    return detail;
  }

  // Keep ambiguous writes in memory only. A lost HTTP response is not a
  // rejection: the server may already have committed the exact request.
  const unconfirmed = new WeakMap();
  const publications = new WeakMap();
  let creationSession = {};

  function advanceRevision(detail, saved) {
    if (saved?.project?.id !== detail.project.id || !(saved.project.revision > detail.project.revision)) {
      throw new Error("未收到当前项目的新修订，输入已保留。请重新核对。");
    }
    for (const key of ["revision", "scoreRevision", "updatedAt", "hasInput"]) {
      detail.project[key] = saved.project[key];
    }
    detail.source = saved.source;
    if (saved.batchPolicy) detail.batchPolicy = saved.batchPolicy;
  }

  async function command(detail, action, payload = {}) {
    const workspace = model.workspace;
    const context = projectRequest(detail);
    const wizard = action === "create" || action === "draft";
    const owner = wizard ? creationSession : workspace;
    const mutation = !["history", "original_record", "score_export", "calculate"].includes(action)
      && (action !== "report" || payload.operation === "formal")
      && (action !== "resume" || payload.confirmed) && (action !== "score_import" || payload.confirm);
    let pending = unconfirmed.get(owner);
    if (!pending) unconfirmed.set(owner, pending = new Map());
    // The wizard can allocate only one project. Both buttons must recover
    // the same pending allocation, even when the requested action changed.
    const slot = wizard ? (workspace.workspaceId || workspace)
      : JSON.stringify([workspace.workspaceId, action, context.id, context.binding, context.revision,
          payload.seed, payload.compact, payload.requestId, action === "workspace" && payload.source?.id]);
    const input = JSON.stringify({ action, ...payload, ...context });
    const outstanding = mutation && pending.get(slot);
    // Only an editor can merge newer input onto a recovered revision. A
    // changed file, source or confirmation is a new operation on its own.
    const edit = action === "save" || (action === "candidate" && payload.compact === true);
    const prior = outstanding && (wizard || edit || outstanding.input === input) ? outstanding : null;
    const request = prior || { input, requestId: (!outstanding && payload.requestId) || uid("request") };
    if (mutation) pending.set(slot, request);
    const sent = JSON.parse(request.input);
    let response;
    try {
      response = unwrap(await window.sapdDataClient.maturityProject({ ...sent, requestId: request.requestId }));
    } catch (error) {
      throw Object.assign(new Error(error?.message || "尚未收到保存回执，请重试。"), { unconfirmed: mutation });
    }
    const rejected = response?.ok === false && !["api_unavailable", "api_error"].includes(response.data_state || response.dataState);
    if (rejected && pending.get(slot) === request) pending.delete(slot);
    if (!response?.ok) {
      if (!wizard || owner === creationSession) rememberConflict(detail, response, workspace);
      const message = response?.message || list(response?.rowErrors)[0]?.message || response?.error || "项目保存未完成，请检查当前工作区。";
      throw Object.assign(new Error(message), { receipt: response, unconfirmed: mutation && !rejected });
    }
    if (workspace !== model.workspace || (wizard && owner !== creationSession)) throw new Error("工作区或建项操作已切换，请重新核对。");
    if (mutation && !response.unchanged && (!response.detail?.project?.id
        || (sent.id && response.detail.project.id !== sent.id)
        || (sent.revision && !(response.detail.project.revision > sent.revision)))) {
      throw Object.assign(new Error("未收到当前操作的完整回执，请重试。"), { unconfirmed: true });
    }
    if (pending.get(slot) === request) pending.delete(slot);
    if (response.summary) workspace.summary = response.summary;
    if (prior && request.input !== input) {
      // The live editor may have moved on while the previous revision was
      // unacknowledged. Advance only the version, never replace its newer input.
      if (edit) {
        if (!response.unchanged) advanceRevision(detail, response.detail);
        return command(detail, action, payload);
      }
      if (wizard) return { ...response, recoveredRequest: sent };
    }
    return response;
  }

  function rememberConflict(detail, response, workspace = model.workspace) {
    const id = detail?.project?.id;
    const conflict = response?.conflict;
    if (!id || workspace !== model.workspace || model.details[id] !== detail || response?.code !== "revision_conflict"
        || conflict?.id !== id || !Number.isSafeInteger(conflict.revision) || conflict.revision <= detail.project.revision) return;
    detail.revisionConflict = conflict;
    detail.saveError = response.message;
    detail.localSaveState = "error";
  }

  function hasBatchDraft(id) {
    return Object.keys(model.capabilityL2BatchDraftDirty).some(key => key.startsWith(id + ":"));
  }

  function discardServerProject(detail) {
    const id = detail.project.id;
    if (model.details[id] !== detail) return;
    if (model.pendingPersistenceDetail === detail) {
      window.clearTimeout(model.persistenceTimer);
      model.pendingPersistenceDetail = null;
      model.persistenceTimer = 0;
    }
    writes.delete(detail);
    for (const map of [model.capabilityL2BatchDraftDirty, model.capabilityL2BatchDrafts, model.capabilityL2UniformModes]) {
      for (const key of Object.keys(map)) if (key.startsWith(id + ":")) delete map[key];
    }
    for (const map of [model.hierarchyExpansionByProject, model.directoryInitializedByProject, model.scoreDirectoryUiByProject]) delete map[id];
    if (model.projectInfoEditId === id) Object.assign(model, { projectInfoEditId: "", projectInfoDraft: {}, projectInfoErrors: {} });
    if (model.templateHistoryProjectId === id) Object.assign(model, {
      templateHistoryProjectId: "", templateHistorySnapshot: null, templateUndoStack: [], templateRedoStack: [],
    });
    if (model.unlockConfirmProjectId === id) model.unlockConfirmProjectId = "";
    if (model.l2ValidationError?.projectId === id) model.l2ValidationError = null;
    if (model.suspendedWizard?.projectId === id) model.suspendedWizard = null;
    if (model.createDraftProjectId === id) {
      creationSession = {};
      Object.assign(model, { createOpen: false, createDraftProjectId: "", createErrors: {}, createDraft: emptyCreateDraft() });
    }
    if (activeProjectId() === id) {
      model.selectedCapabilityId = model.selectedFocusId = model.selectedScoreItemId = "";
      model.selectedScoreViewLevel = model.selectedScoreViewId = model.reportEditingSection = "";
      model.importPreview = null;
    }
    delete model.details[id];
    delete model.workspace.projectDetails?.[id];
  }

  function hasServerDraft(detail) {
    const id = detail.project.id;
    return publications.has(detail) || detail.localSaveState === "pending" || detail.saveError || model.pendingPersistenceDetail === detail
      || model.projectInfoEditId === id || hasBatchDraft(id);
  }

  function protectServerDrafts(event) {
    if (!isolated() || !(model.submitting || (model.createOpen && createDraftIsDirty())
        || Object.values(model.details).some(hasServerDraft))) return;
    event.preventDefault();
    event.returnValue = "";
  }

  function conflictFeedback(detail) {
    const conflict = detail?.revisionConflict;
    if (!conflict) return "";
    const message = conflict.deleted ? "另一窗口已删除该项目" : "另一窗口已保存修订 " + conflict.revision;
    return `<div class="maturity-v24-feedback is-error" data-maturity-conflict role="alert"><strong>版本冲突</strong>
      <span>${message}。本页仍为修订 ${detail.project.revision}。未保存的输入只保留在本页，请先复制需要的内容。${escapeHtml(conflict.problem || "")}</span>
      <button class="maturity-v1-button is-secondary" type="button" data-maturity-action="reload-conflict"
        data-project-id="${escapeHtml(detail.project.id)}">${conflict.deleted ? "核对删除" : "载入新版"}</button></div>`;
  }

  async function reloadConflict(detail) {
    if (!detail?.revisionConflict || model.submitting) return;
    const id = detail.project.id;
    const workspace = model.workspace;
    const conflict = detail.revisionConflict;
    const wizard = model.createOpen && model.createDraftProjectId === id;
    const current = () => workspace === model.workspace && model.details[id] === detail && conflict === detail.revisionConflict
      && (wizard ? model.createOpen && model.createDraftProjectId === id : activeDetail() === detail);
    if (!current()) return;
    model.submitting = true;
    try {
      const latest = unwrap(await window.sapdDataClient.getMaturityWorkspace());
      if (!current()) return;
      const saved = latest?.projectDetails?.[id];
      const deletion = latest?.deletedProjectRevisions?.[id];
      const deleted = conflict.deleted === true || (Number.isSafeInteger(deletion) && deletion > conflict.revision);
      if (latest?.dataState !== "ready" || latest.persistence !== workspace.persistence || latest.workspaceId !== workspace.workspaceId
          || latest.storageVersion !== workspace.storageVersion || !latest.projectDetails || (deleted ? saved !== undefined
            : saved?.project?.id !== id || !Number.isSafeInteger(saved.project.revision) || saved.project.revision < conflict.revision))
        throw new Error("未能核对原工作区和项目的新修订，请检查连接后重试。");
      const next = saved ? "载入修订 " + saved.project.revision : "从本页移除已删除的项目";
      if (!window.confirm(detail.project.name + " · " + next + "？本页对此项目的未保存修改将丢失，取消可继续保留。")) return;
      const replacement = saved && prepareDetail(saved);
      discardServerProject(detail);
      model.toast = "";
      if (latest.summary) workspace.summary = latest.summary;
      if (replacement) {
        model.details[id] = replacement;
        (workspace.projectDetails ||= {})[id] = replacement;
      }
      if (wizard) {
        if (saved?.project.status === "draft") return openCreateWizard(saved);
        closeCreateWizard();
      }
      if (!saved && activeProjectId() === id) return returnToMaturityHome();
      if (saved && FORMAL_RESULT_TAB_IDS.has(model.activeTab) && !formalAssessmentReady(saved)) model.activeTab = "overview";
      render();
    } catch (error) {
      if (current()) { conflict.problem = error.message || "读取失败，请重试。"; render(); }
    } finally { model.submitting = false; }
  }

  function replaceDetail(detail, saved) {
    if (!saved || model.details[detail.project.id] !== detail) return false;
    const position = detail.scoringLocation;
    const oldBinding = detail.project.binding;
    const resumed = detail.project.resumePending && saved.project.binding;
    const resumedPosition = resumed ? saved.scoringLocation : null;
    if (resumed || (oldBinding && oldBinding !== saved.project.binding)) {
      model.selectedCapabilityId = model.selectedFocusId = model.selectedScoreItemId = "";
      model.selectedScoreViewLevel = model.selectedScoreViewId = "";
      if (resumed || !isInitialScoreSuggestion(saved)) rememberPosition(saved);
      delete model.hierarchyExpansionByProject[detail.project.id];
      delete model.directoryInitializedByProject[detail.project.id];
    }
    const previousCalculation = detail.calculationRevision || 0;
    Object.keys(detail).forEach((key) => delete detail[key]);
    Object.assign(detail, prepareDetail(saved), { calculationRevision: previousCalculation + 1 });
    if (resumed) detail.scoringLocation = resumedPosition;
    else if (position && oldBinding === saved.project.binding) detail.scoringLocation = position;
    else if (oldBinding && oldBinding !== saved.project.binding && detail.scoringLocation?.binding === oldBinding)
      detail.scoringLocation = null;
    return true;
  }

  function queueWrite(detail, action, payload) {
    if (immutable(detail)) return false;
    // Until an explicit retry the failed revision stays authoritative. The
    // live detail continues to collect edits, including those made in flight.
    if (detail.saveError) {
      detail.localSaveState = "error";
      return true;
    }
    const previous = writes.get(detail);
    const store = model.workspace;
    const deferred = (previous || Promise.resolve(true)).then(async (ok) => {
      if (!ok || model.details[detail.project.id] !== detail || store !== model.workspace) return false;
      try {
        const response = await command(detail, action, { ...payload, compact: true });
        if (model.details[detail.project.id] !== detail || store !== model.workspace) return false;
        if (!response.unchanged) {
          const saved = response.detail;
          advanceRevision(detail, saved);
          if (writes.get(detail) === deferred) {
            if (saved.result) applyCalculatedResult(detail, saved.result);
            if (saved.project.status === "scoring") detail.project.status = "scoring";
            detail.scoreImportIssues = saved.scoreImportIssues || [];
          }
        }
        if (writes.get(detail) === deferred) {
          detail.localSaveState = "saved";
          detail.dirty = false;
          if (activeDetail() === detail && model.root) {
            syncIsolatedSaveState(detail);
            if (model.activeTab === "scoring") refreshScoringCalculatedState(detail);
            else if (model.activeTab === "review") render();
            else syncMaturityShellHeader(detail);
          }
        }
        return true;
      } catch (error) {
        detail.localSaveState = "error";
        detail.saveError = error.message || "保存未完成，输入仍保留在本页。";
        if (activeDetail() === detail) render();
        return false;
      }
    });
    writes.set(detail, deferred);
    detail.localSaveState = "pending";
    syncIsolatedSaveState(detail);
    return true;
  }

  function isolatedSaveMessage(detail) {
    if (!isolated()) return "";
    if (detail?.revisionConflict) return "版本冲突，未保存";
    if (detail?.localSaveState === "error") return "保存失败，请重试";
    if (detail?.localSaveState === "pending") return "正在保存，尚未确认";
    if (detail && hasBatchDraft(detail.project.id)) return "未应用到下级";
    return "";
  }

  function readOnlyScoreLabel(detail) {
    if (fixedOriginal(detail)) return "只读示例";
    return detail?.project?.readOnly || immutable(detail) ? "评分只读" : "";
  }

  function syncIsolatedSaveState(detail) {
    if (!model.root || activeDetail() !== detail || readOnlyScoreLabel(detail)) return;
    const label = isolatedSaveMessage(detail);
    const header = document.getElementById("maturityShellHeaderActions");
    const status = header?.querySelector(".maturity-v3-page-status [data-maturity-save-state]")
      || model.root.querySelector("[data-maturity-save-state]");
    if (status) {
      status.textContent = label || "已自动保存";
      status.className = label ? "" : "is-saved";
    }
    const footer = model.root.querySelector(".maturity-v3-score-footer > small");
    if (footer && footer.textContent !== "未应用到下级") footer.textContent = label || "已保存";
  }

  async function flushWrites(detail) {
    if (!detail) return;
    if (publications.has(detail)) throw new Error("请先在评估报告页核对上次出具回执。");
    let pending;
    do {
      // New edits can enter the debounce timer while a previous save is awaiting its receipt.
      if (model.pendingPersistenceDetail === detail) flushScheduledDetailPersistence();
      pending = writes.get(detail);
      if (pending && !(await pending)) throw new Error(detail.saveError || "未保存的修改仍保留在本页，请核对后再试。");
    } while (pending !== writes.get(detail) || model.pendingPersistenceDetail === detail);
    if (detail?.project && model.details[detail.project.id] !== detail) throw new Error("当前项目已变化，请重新选择。");
    if (detail?.saveError) throw new Error(detail.saveError);
  }

  async function submit(detail, action, payload = {}, nextTab = "") {
    if (!detail || model.submitting) return;
    const route = normalizedRoute();
    const tab = model.activeTab;
    const submittedInfo = payload.project && model.projectInfoEditId === detail.project.id && JSON.stringify(model.projectInfoDraft);
    model.submitting = true;
    try {
      await flushWrites(detail);
      if (normalizedRoute() !== route || activeDetail() !== detail) return;
      const response = await command(detail, action, payload);
      if (response.unchanged) return true;
      if (!replaceDetail(detail, response.detail)) return;
      if (normalizedRoute() !== route || activeDetail() !== detail || model.activeTab !== tab) return;
      if (submittedInfo && model.projectInfoEditId === detail.project.id && submittedInfo !== JSON.stringify(model.projectInfoDraft)) {
        model.projectInfoErrors.pending = "提交后的修改尚未保存，请核对后再次保存。";
        render();
        return false;
      }
      model.unlockConfirmProjectId = "";
      if (submittedInfo) model.projectInfoEditId = "";
      if (nextTab) model.activeTab = nextTab;
      render();
      showToast("已保存 · " + (detail.project.statusLabel || detail.project.name), "success");
      return true;
    } catch (error) {
      if (activeDetail() === detail) {
        if (error.receipt?.validation) detail.validation = error.receipt.validation;
        render();
        showToast(error.message, "error");
      }
      return false;
    } finally { model.submitting = false; }
  }

  function sourceFor(templateId) {
    if (templateId === model.workspace?.template?.id) return model.workspace.standardSource;
    return Object.values(model.details).find((d) => d.template?.id === templateId && d.available !== false)?.source;
  }

  async function createIsolated(action, payload) {
    if (model.submitting) return;
    const route = normalizedRoute();
    const session = creationSession;
    const wizard = ["draft", "create"].includes(action) ? session : null;
    const prior = wizard ? model.details[model.createDraftProjectId] : null;
    // Step validation replaces createDraft without changing wizard ownership.
    const draftState = () => JSON.stringify([model.createDraft, model.createStep]);
    const submittedDraft = wizard && draftState();
    const submittedErrors = model.createErrors;
    model.submitting = true;
    try {
      const continuation = wizard?.recovery?.workspace === model.workspace ? wizard.recovery : null;
      let receipt = continuation?.receipt || await command(prior, action, payload);
      if (wizard && receipt.recoveredRequest) {
        const original = receipt.recoveredRequest;
        const saved = receipt.detail;
        model.details[saved.project.id] = prepareDetail(saved);
        if (original.action === "draft") {
          // The prior draft now owns the ID. Reuse it even if the next
          // confirmation fails or the user switches back to the draft button.
          model.createDraftProjectId = saved.project.id;
          receipt = await command(saved, action, payload);
        } else {
          wizard.recovery = continuation || { workspace: model.workspace, receipt };
          if (action === "draft") {
            throw new Error("项目已创建，不能另存为建项草稿。请核对后续修改，或关闭向导查看原项目。");
          }
          if (original.intent !== payload.intent || JSON.stringify(original.source) !== JSON.stringify(payload.source)
              || original.project.organization !== payload.project.organization) {
            throw new Error("原项目已创建。请核对原客户和模板，需更换时请关闭向导后另建项目。");
          }
          if (wizard.recovery.updating || JSON.stringify(original.project) !== JSON.stringify(payload.project)) {
            wizard.recovery.updating = true;
            receipt = await command(saved, "save", { project: clone(payload.project) });
          }
          delete wizard.recovery;
        }
      }
      if (session !== creationSession) return;
      const detail = prepareDetail(receipt.detail);
      const id = detail.project.id;
      model.details[id] = detail;
      const edited = wizard && submittedDraft !== draftState();
      const invalid = submittedErrors !== model.createErrors && Object.keys(model.createErrors).length;
      if (wizard && (route !== normalizedRoute() || edited || invalid)) {
        // Keep the accepted ID, even if the user typed more while waiting.
        if (action === "draft") model.createDraftProjectId = id;
        else wizard.recovery = { workspace: model.workspace, receipt: { detail, recoveredRequest: { action, ...payload } } };
        if (edited) model.createErrors.pending = "提交后的修改尚未保存，请核对后再次提交。";
        if (route === normalizedRoute()) render();
        return;
      }
      if (route !== normalizedRoute()) return;
      model.createOpen = false;
      model.createDraftProjectId = "";
      model.createErrors = {};
      model.activeTab = detail.project.status === "template_configuring" ? "template" : "scoring";
      model.selectedTemplateNodeId = "";
      model.templateHistoryProjectId = "";
      model.templateMindmapViewProjectId = "";
      model.templateCollapseProjectId = "";
      model.templateInspectorOpen = Boolean(detail.project.templateWorkspace);
      if (action === "draft") {
        render();
        showToast("已保存建项草稿", "success");
        return;
      }
      rememberProjectTab(model.activeTab, id);
      model.navigate?.("/workbench/maturity/" + encodeURIComponent(id));
    } catch (error) {
      if (session !== creationSession || route !== normalizedRoute()) return;
      model.createErrors = { templateType: error.message };
      if (!error.unconfirmed && model.createOpen && model.createStep === 3) model.createStep = 2;
      render();
      showToast(error.message, "error");
    } finally { model.submitting = false; }
  }

  async function removeIsolated(detail) {
    if (!detail || model.submitting || immutable(detail)) return;
    model.submitting = true;
    try {
      await flushWrites(detail);
      const receipt = await command(detail, "delete", { confirmed: true });
      if (receipt.detail?.project?.deleted !== true) throw new Error("未能确认项目已删除，请重新核对。");
      discardServerProject(detail);
      closeDeleteConfirmations();
      await loadWorkspace({ force: true });
      showToast("已删除本机项目记录，外部文件保持原样。", "success");
    } catch (error) { closeDeleteConfirmations(); showToast(error.message, "error"); }
    finally { model.submitting = false; }
  }

  function reportEdits(detail) {
    return { reportNarrative: detail.reportNarrative || {}, reportV2Conclusions: detail.reportV2Conclusions || {},
      improvementRoadmap: detail.improvementRoadmap || [] };
  }

  function saveIsolated(detail) {
    if (immutable(detail)) return false;
    if (publications.has(detail)) {
      detail.localSaveState = "pending";
      return true;
    }
    if (detail.project.status === "template_configuring") return queueWrite(detail, "candidate", { template: clone(detail.template) });
    if (canScore(detail)) return queueWrite(detail, "save", { scoreEntries: clone(detail.scoreEntries) });
    if (LOCKED_ASSESSMENT_STATUSES.has(detail.project.status)) return queueWrite(detail, "save", clone(reportEdits(detail)));
    return false;
  }

  function persistDetail(detail) {
    if (isolated()) return saveIsolated(detail);
    if (!detail?.project?.id || detail.project.snapshotMissing) return false;
    if (LOCKED_ASSESSMENT_STATUSES.has(detail.project.status)
        && (!detail.template || !detail.result?.ok || detail.resultStale)) return false;
    if (model.pendingPersistenceDetail === detail) {
      window.clearTimeout(model.persistenceTimer);
      model.persistenceTimer = 0;
      model.pendingPersistenceDetail = null;
    }
    const store = safeStore();
    if (!projectStorageMatches(store, detail.project.id)) {
      detail.localSaveState = "error";
      syncPersistenceFeedback(detail);
      return false;
    }
    store.version = "2.1";
    store.projects = isRecord(store.projects) ? store.projects : {};
    const savedAt = nowLabel();
    const persistedDetail = {
      project: detail.project,
      scoreEntries: detail.scoreEntries,
      template: detail.template?.type === "custom" ? compactTemplateForLocalStorage(detail.template) : null,
      result: null,
      resultStale: true,
      localSaveState: "saved",
      lastSavedAt: savedAt,
      lastCalculatedAt: detail.lastCalculatedAt || "",
      validation: detail.validation || null,
      report: detail.report || null,
      reportNarrative: detail.reportNarrative || defaultReportNarrative(),
      reportNarrativeDirty: Boolean(detail.reportNarrativeDirty),
      reportV2Conclusions: detail.reportV2Conclusions || defaultReportV2Conclusions(),
      reportV2Dirty: Boolean(detail.reportV2Dirty),
      improvementRoadmap: list(detail.improvementRoadmap),
      exchangeBatches: list(detail.exchangeBatches).slice(-20),
      scoreImportIssues: list(detail.scoreImportIssues).slice(-200),
      scoreImportNotice: detail.scoreImportNotice || null,
      scoringLocation: detail.scoringLocation || null,
    };
    if (LOCKED_ASSESSMENT_STATUSES.has(detail.project.status) && detail.result?.ok && !detail.resultStale) {
      // A locked conclusion is a record, not a rebuildable cache. Keep the
      // owning rubric once on the L2 and never fetch it from a newer template.
      const original = clone(detail.template);
      for (const item of list(original?.scoreItems)) {
        if (item.rubricSourceType === "CAPABILITY_V1_6") {
          delete item.assessmentRubricEntries;
          delete item.rubricEntries;
        }
      }
      persistedDetail.template = original;
      persistedDetail.result = clone(detail.result);
      for (const point of list(persistedDetail.result.scoreItemResults)) delete point.assessmentRubricEntries;
      persistedDetail.resultStale = false;
    }
    store.projects[detail.project.id] = persistedDetail;
    const compactStore = compactDerivedResultsForLocalStorage(store);
    const saved = writeStore(compactStore) || writeStore(compactMaturityStoreForRetry(compactStore));
    detail.localSaveState = saved ? "saved" : "error";
    if (saved) {
      localProjectVersions.set(detail.project.id, JSON.stringify(compactStore.projects[detail.project.id]));
      clearLocalStoreFailure();
      detail.lastSavedAt = savedAt;
      updateDashboardSummary(detail);
    }
    syncPersistenceFeedback(detail);
    return saved;
  }

  function persistenceFailureFeedback() {
    return `<div class="maturity-v24-feedback is-error" role="alert" data-maturity-persistence-feedback><strong>保存失败</strong><span>${escapeHtml(localStoreFailureMessage("当前修改"))}</span></div>`;
  }

  function syncPersistenceFeedback(detail) {
    if (!model.root || activeDetail() !== detail) return;
    const existing = model.root.querySelector("[data-maturity-persistence-feedback]");
    if (detail.localSaveState !== "error") {
      existing?.remove();
      return;
    }
    if (existing) return;
    model.root.querySelector(".maturity-v1-page")?.insertAdjacentHTML("afterbegin", persistenceFailureFeedback());
  }

  function scheduleDetailPersistence(detail) {
    if (!detail?.project?.id) return false;
    const pendingProjectId = model.pendingPersistenceDetail?.project?.id;
    if (pendingProjectId && pendingProjectId !== detail.project.id) {
      flushScheduledDetailPersistence();
    }
    window.clearTimeout(model.persistenceTimer);
    model.pendingPersistenceDetail = detail;
    model.persistenceTimer = window.setTimeout(() => {
      const pending = model.pendingPersistenceDetail;
      model.persistenceTimer = 0;
      model.pendingPersistenceDetail = null;
      if (pending) persistDetail(pending);
    }, 300);
    return true;
  }

  function flushScheduledDetailPersistence() {
    const pending = model.pendingPersistenceDetail;
    if (!pending) return true;
    window.clearTimeout(model.persistenceTimer);
    model.persistenceTimer = 0;
    model.pendingPersistenceDetail = null;
    return persistDetail(pending);
  }

  function clearRememberedProjectTab(projectId) {
    if (!projectId) return;
    const tabs = projectTabStore();
    delete tabs[projectId];
    for (const storage of [window.localStorage, window.sessionStorage]) {
      try {
        storage?.setItem(TAB_STORAGE_KEY, JSON.stringify(tabs));
      } catch {
        // Project deletion has already been persisted; stale tab state is harmless.
      }
    }
  }

  function deleteProjectFromLocalWorkspace(detail) {
    if (!detail?.project?.id) return false;
    const projectId = detail.project.id;
    const deletedAt = nowLabel();
    const store = safeStore();
    if (!projectStorageMatches(store, projectId)) {
      showToast(localStoreFailureMessage("项目删除"), "error");
      return false;
    }
    store.version = "2.1";
    store.projects = isRecord(store.projects) ? store.projects : {};
    delete store.projects[projectId];
    store.deletedProjectIds = list(store.deletedProjectIds).filter((item) => text(item?.id || item) !== projectId);
    const deletedMarker = { id: projectId, deletedAt };
    const controlledDemoRevision = text(detail.project.controlledDemoRevision);
    if (CONTROLLED_DEMO_PROJECT_IDS.has(projectId) && controlledDemoRevision) deletedMarker.controlledDemoRevision = controlledDemoRevision;
    store.deletedProjectIds.push(deletedMarker);
    if (detail.template?.type === "custom" && detail.template?.id) {
      store.templateLibrary = list(store.templateLibrary).filter((item) => (item?.template || item)?.id !== detail.template.id);
      store.templateLibrary.push({
        template: compactTemplateForLocalStorage(detail.template),
        importedAt: deletedAt,
        sourceTemplateType: "custom",
        librarySourceType: "RETAINED_PROJECT",
        sourceProjectId: projectId,
        sourceProjectName: detail.project.name || "",
        sourceProjectDeletedAt: deletedAt,
      });
    }
    if (!writeStore(store)) {
      showToast("项目删除未保存，请检查本地存储空间后重试", "error");
      return false;
    }
    removeDashboardSummary(projectId);
    localProjectVersions.delete(projectId);
    delete model.details[projectId];
    clearRememberedProjectTab(projectId);
    if (model.expandedProjectId === projectId) model.expandedProjectId = "";
    model.projectDeleteCandidateId = "";
    model.projectDeleteStep = 0;
    model.projectListPage = 1;
    model.templateManagerPage = 1;
    showToast(detail.template?.type === "custom" ? "项目已删除；项目模板已保留到模板管理" : "项目已删除；标准模板未受影响", "success");
    return true;
  }

  function deleteTemplateFromLocalWorkspace(record) {
    if (!record?.template?.id || ["default", "project"].includes(record.source)) return false;
    const templateId = record.template.id;
    const store = safeStore();
    store.templateLibrary = list(store.templateLibrary).filter((item) => (item?.template || item)?.id !== templateId);
    if (record.source === "created" && record.editDetailId) {
      store.projects = isRecord(store.projects) ? store.projects : {};
      delete store.projects[record.editDetailId];
    }
    if (!writeStore(store)) {
      showToast("模板删除未保存，请检查本地存储空间后重试", "error");
      return false;
    }
    if (record.source === "created" && record.editDetailId) {
      delete model.details[record.editDetailId];
      removeDashboardSummary(record.editDetailId);
      clearRememberedProjectTab(record.editDetailId);
    }
    if (model.createDraft.templateLibraryId === templateId) model.createDraft.templateLibraryId = "";
    model.templateDeleteCandidateId = "";
    model.templateDeleteStep = 0;
    model.templateManagerPage = 1;
    showToast("模板已从模板管理删除；已有项目副本保持不变", "success");
    return true;
  }

  function clearStoredDemo() {
    try {
      window.localStorage?.removeItem(STORAGE_KEY);
      window.localStorage?.removeItem(DASHBOARD_SUMMARY_STORAGE_KEY);
    } catch {
      // The API-backed demo remains usable when localStorage is unavailable.
    }
  }

  function templateStructureIsUninitialized(template) {
    return ["categories", "capabilities", "focuses", "scoreItems"].every((key) => list(template?.[key]).length === 0);
  }

  function bindScoreItemToCapabilityRubric(item, capability, genericSource = null) {
    const allowed = new Set(allowedLevelsForItem(capability));
    const dedicatedEntries = list(capability?.rubricEntries)
      .filter((entry) => text(entry?.sourceType) === "CAPABILITY_V1_6" && allowed.has(text(entry.level).toUpperCase()) && text(entry.criteria).trim())
      .map((entry) => ({ ...clone(entry), scoreItemId: item.id, capabilityId: capability.id }));
    const genericEntries = list(genericSource?.rubricEntries)
      .filter((entry) => text(entry?.sourceType) !== "CAPABILITY_V1_6")
      .filter((entry) => allowed.has(text(entry.level).toUpperCase()) && text(entry.criteria).trim())
      .map((entry) => ({ ...clone(entry), scoreItemId: item.id }));
    item.rubricEntries = genericEntries.length ? genericEntries : customGenericRubricEntries(item.id).filter((entry) => allowed.has(entry.level));
    if (dedicatedEntries.length) item.assessmentRubricEntries = dedicatedEntries;
    else delete item.assessmentRubricEntries;
    ["minimumLevel", "maximumLevel", "allowedLevels", "rangeSource", "rubricSourceType", "rubricSourceVersion"].forEach((field) => {
      if (Object.prototype.hasOwnProperty.call(capability || {}, field)) item[field] = clone(capability[field]);
      else delete item[field];
    });
    item.rangeSource = "CAPABILITY_INHERITED_V1_6";
    item.rangeInheritedFromCapability = capability.id;
    item.rubricSourceType = "CAPABILITY_V1_6";
    item.rubricSourceVersion = text(capability.rubricSourceVersion || dedicatedEntries.find((entry) => entry.sourceVersion)?.sourceVersion);
    item.genericRubricSourceType = text(item.rubricEntries.find((entry) => entry.sourceType)?.sourceType || "GENERIC_V1_6");
    item.genericRubricSourceVersion = text(item.rubricEntries.find((entry) => entry.sourceVersion)?.sourceVersion);
    item.rubricSourcePolicy = BASE_KNOWLEDGE_RUBRIC_POLICY;
    item.rubricSourceRef = genericSource?.id || item.id;
    delete item.rubricStorageRef;
    delete item.rubricStoragePolicy;
    return item;
  }

  function bindScoreItemToBaseKnowledgeRubric(item, base, capability = null) {
    if (capability && list(capability.rubricEntries).some((entry) => text(entry?.sourceType) === "CAPABILITY_V1_6")) {
      return bindScoreItemToCapabilityRubric(item, capability, base);
    }
    const entries = list(base?.rubricEntries).map((entry) => ({ ...clone(entry), scoreItemId: item.id }));
    item.rubricEntries = entries;
    const assessmentEntries = list(base?.assessmentRubricEntries).map((entry) => ({ ...clone(entry), scoreItemId: item.id }));
    if (assessmentEntries.length) item.assessmentRubricEntries = assessmentEntries;
    else delete item.assessmentRubricEntries;
    ["minimumLevel", "maximumLevel", "allowedLevels", "rangeSource", "rangeInheritedFromCapability", "rubricSourceType", "rubricSourceVersion", "genericRubricSourceType", "genericRubricSourceVersion"].forEach((field) => {
      if (Object.prototype.hasOwnProperty.call(base || {}, field)) item[field] = clone(base[field]);
      else delete item[field];
    });
    item.rubricSourcePolicy = BASE_KNOWLEDGE_RUBRIC_POLICY;
    item.rubricSourceRef = base.id;
    item.rubricSourceVersion = text(entries.find((entry) => entry.sourceVersion)?.sourceVersion || base?.rubricVersion);
    delete item.rubricStorageRef;
    delete item.rubricStoragePolicy;
    return item;
  }

  function bindScoreItemToCurrentGenericRubric(item) {
    const reference = customGenericRubricReference();
    item.rubricEntries = customGenericRubricEntries(item.id);
    item.rubricSourcePolicy = CUSTOM_GENERIC_RUBRIC_POLICY;
    item.rubricSourceRef = "custom-generic";
    item.rubricSourceVersion = text(reference.version);
    delete item.assessmentRubricEntries;
    ["minimumLevel", "maximumLevel", "allowedLevels", "rangeSource", "rangeInheritedFromCapability", "rubricSourceType", "rubricSourceVersion", "genericRubricSourceType", "genericRubricSourceVersion"].forEach((field) => delete item[field]);
    item.rubricSourceVersion = text(reference.version);
    delete item.rubricStorageRef;
    delete item.rubricStoragePolicy;
    return item;
  }

  function refreshCustomTemplateRubrics(template, baseTemplate) {
    if (!template || template.type !== "custom") return template;
    const baseItems = new Map(list(baseTemplate?.scoreItems).map((item) => [item.id, item]));
    const capabilities = new Map(list(template.capabilities).map((capability) => [capability.id, capability]));
    list(template.scoreItems).forEach((item) => {
      const explicitCustom = item.rubricSourcePolicy === CUSTOM_GENERIC_RUBRIC_POLICY
        || item.rubricStoragePolicy === CUSTOM_GENERIC_RUBRIC_POLICY
        || templateRecordIsCustom(item);
      const base = explicitCustom ? null : baseItems.get(item.rubricSourceRef || item.rubricStorageRef || item.id);
      const capability = capabilities.get(item.capabilityId);
      const hasCapabilityRubric = capability && list(capability.rubricEntries).some((entry) => text(entry?.sourceType) === "CAPABILITY_V1_6");
      if (hasCapabilityRubric) bindScoreItemToCapabilityRubric(item, capability, base || item);
      else if (capability || explicitCustom) bindScoreItemToCurrentGenericRubric(item);
      else if (base) bindScoreItemToBaseKnowledgeRubric(item, base);
      else {
        delete item.rubricStorageRef;
        delete item.rubricStoragePolicy;
      }
    });
    template.rubricResolutionPolicy = CUSTOM_TEMPLATE_RUBRIC_RESOLUTION_POLICY;
    template.baseKnowledgeRubricVersion = text(baseTemplate?.rubricVersion);
    template.customGenericRubricVersion = text(customGenericRubricReference().version);
    return template;
  }

  function hydrateStandardTemplateDefinitions(template, baseTemplate) {
    if (!template || !baseTemplate) return template;
    ["categories", "capabilities", "focuses", "services"].forEach((collection) => {
      const baseById = new Map(list(baseTemplate[collection]).map((item) => [item.id, item]));
      list(template[collection]).forEach((item) => {
        const base = baseById.get(item.id);
        const standardElement = !templateRecordIsCustom(item);
        if (base && standardElement && !item.definitionOverridden && !text(item.description).trim()) {
          item.description = text(base.description);
        }
        if (collection === "capabilities" && base && standardElement) {
          ["minimumLevel", "maximumLevel", "allowedLevels", "rangeSource", "rubricSourceType", "rubricSourceVersion", "rubricEntries"].forEach((field) => {
            if (Object.prototype.hasOwnProperty.call(base, field) && !item.definitionOverridden) item[field] = clone(base[field]);
          });
        }
      });
    });
    return refreshCustomTemplateRubrics(template, baseTemplate);
  }

  function hydrateProjectTemplate(project, candidateTemplate, baseTemplate) {
    const candidate = clone(candidateTemplate || baseTemplate || {});
    const expectsCustom = project?.templateType === "custom" || candidate?.type === "custom";
    const needsBaseStructure = expectsCustom && (candidate?.type !== "custom" || templateStructureIsUninitialized(candidate));
    if (!needsBaseStructure) return { template: hydrateStandardTemplateDefinitions(candidate, baseTemplate), repaired: false };
    const source = clone(templateStructureIsUninitialized(candidate) ? baseTemplate || {} : candidate);
    const customMeta = candidate?.type === "custom" ? candidate : {};
    const projectTemplateName = text(project?.templateName);
    const name = text(customMeta.name)
      || (projectTemplateName && projectTemplateName !== "自定义模板待配置" ? projectTemplateName : `${text(project?.name) || "未命名项目"} 自定义模板`);
    return {
      repaired: true,
      template: hydrateStandardTemplateDefinitions({
        ...source,
        id: text(customMeta.id || project?.templateId) || uid("custom-template"),
        snapshotId: text(customMeta.snapshotId || project?.templateSnapshotId) || uid("draft-template"),
        name,
        type: "custom",
        status: text(customMeta.status) || "draft",
        readOnly: false,
        structureMutable: true,
        weightMutable: true,
        sourceTemplateId: text(customMeta.sourceTemplateId || baseTemplate?.id),
        sourceTemplateSnapshotId: text(customMeta.sourceTemplateSnapshotId || baseTemplate?.snapshotId),
        description: text(customMeta.description) || "默认带出当前基础模板形成的项目专属自定义模板。",
        looseNodes: clone(list(customMeta.looseNodes)),
      }, baseTemplate),
    };
  }

  function alignRepairedTemplateEntries(entries, template) {
    const existing = new Map(normalizeScoreEntries(clone(entries || [])).map((entry) => [entry.scoreItemId, entry]));
    return createBlankEntries(template).map((blank) => existing.get(blank.scoreItemId) || blank);
  }

  function hydrateWorkspace(workspace) {
    if (serverBacked(workspace)) {
      storeIdentity();
      archiveRead = null;
      model.details = Object.fromEntries(Object.entries(workspace.projectDetails || {})
        .filter(([id, detail]) => id && id === detail?.project?.id)
        .map(([id, detail]) => {
          const project = detail.project;
          if (!project.browserArchive && !project.snapshotMissing) return [id, prepareDetail(detail)];
          // Keep the archive as supplied. Never synthesize missing target
          // dimensions or clear a stale indication while preparing the list.
          const unavailable = project.snapshotMissing || detail.resultStale || project.resultStale;
          return [id, { ...detail, project: { ...project, readOnly: true }, result: unavailable ? null : detail.result }];
        }));
      return;
    }
    const localStore = safeStore();
    if (!localStoreReadAvailable) {
      throw new Error("本地成熟度工作区读取失败，请检查浏览器或 App 存储权限后重试。");
    }
    const currentControlledRevisions = new Map(Object.entries(workspace?.projectDetails || {})
      .filter(([id, detail]) => CONTROLLED_DEMO_PROJECT_IDS.has(id))
      .map(([id, detail]) => [id, text(detail?.project?.controlledDemoRevision)]));
    const deletedProjectIds = new Set();
    // A new controlled example supersedes only its own former deletion
    // marker. Viewing the workspace must leave the browser original intact.
    for (const marker of list(localStore.deletedProjectIds)) {
      const id = text(marker?.id || marker);
      const currentRevision = currentControlledRevisions.get(id);
      if (id && (!currentRevision || text(marker?.controlledDemoRevision) === currentRevision)) deletedProjectIds.add(id);
    }
    const details = {};
    Object.entries(workspace?.projectDetails || {}).forEach(([id, detail]) => {
      if (deletedProjectIds.has(id)) return;
      const project = clone(detail.project || {});
      const resolvedTemplate = hydrateProjectTemplate(project, detail.template || workspace.template, workspace.template);
      if (resolvedTemplate.repaired) {
        project.templateId = resolvedTemplate.template.id;
        project.templateName = resolvedTemplate.template.name;
        project.templateType = "custom";
        project.templateSnapshotId = resolvedTemplate.template.snapshotId;
      }
      details[id] = {
        ...clone(detail),
        project,
        scoreEntries: resolvedTemplate.repaired
          ? alignRepairedTemplateEntries(detail.scoreEntries, resolvedTemplate.template)
          : normalizeScoreEntries(clone(detail.scoreEntries || [])),
        template: resolvedTemplate.template,
        reportV2Conclusions: clone(detail.reportV2Conclusions || defaultReportV2Conclusions()),
        reportV2Dirty: Boolean(detail.reportV2Dirty),
        calculationRevision: 0,
      };
    });
    const storedProjects = localStore.projects || {};
    localProjectVersions.clear();
    Object.entries(storedProjects).forEach(([id, stored]) => {
      if (deletedProjectIds.has(id)) return;
      if (!stored?.project) return;
      localProjectVersions.set(id, JSON.stringify(stored));
      const existing = details[id] || {};
      const storedProject = clone(stored.project);
      if (!existing.project && /^demo-project-\d{3}$/.test(id)) return;
      const controlledDemoRevision = text(existing.project?.controlledDemoRevision);
      if (controlledDemoRevision && controlledDemoRevision !== text(storedProject.controlledDemoRevision)) {
        details[id] = {
          ...existing,
          scoringLocation: clone(stored.scoringLocation || existing.scoringLocation || null),
          locallyStored: false,
        };
        return;
      }
      const historical = LOCKED_ASSESSMENT_STATUSES.has(storedProject.status);
      if (historical) storedProject.readOnly = true;
      const oldVersion = storedProject.templateSnapshotId;
      const selected = stored.template || (!historical ? existing.template : null);
      const missingVersion = Boolean(oldVersion && (
        (!selected && oldVersion !== workspace.template?.snapshotId)
        || (selected && (selected.snapshotId !== oldVersion || templateStructureIsUninitialized(selected)))
        || (selected?.type === "custom" && selected.sourceTemplateSnapshotId
          && selected.sourceTemplateSnapshotId !== workspace.template?.snapshotId
          && list(selected.scoreItems).some((row) => !list(row.rubricEntries).length && !list(row.assessmentRubricEntries).length
            && !list(selected.capabilities).find((cap) => cap.id === row.capabilityId)?.rubricEntries?.length))));
      if ((historical || missingVersion) && !fixedOriginal({ project: storedProject })) {
        const original = clone(selected || {});
        const originalRubrics = new Map(list(original.capabilities).map((cap) => [cap.id, cap]));
        for (const item of list(original.scoreItems)) {
          const cap = originalRubrics.get(item.capabilityId);
          if (item.rubricSourceType === "CAPABILITY_V1_6" && !list(item.assessmentRubricEntries).length
              && cap?.rubricSourceType === "CAPABILITY_V1_6" && rubricIsComplete(cap)) {
            item.assessmentRubricEntries = clone(cap.rubricEntries);
          }
        }
        const recorded = stored.result || (reportBelongsToProject(storedProject, stored.report)
          ? stored.report.reportModel?.resultSnapshot : null);
        const incomplete = missingVersion || !recorded?.ok || !list(original.scoreItems).length
          || list(original.scoreItems).some((item) => !rubricIsComplete(item));
        details[id] = { ...clone(stored), project: { ...storedProject, readOnly: true, snapshotMissing: incomplete },
          template: original, scoreEntries: clone(stored.scoreEntries || []), result: clone(recorded || null),
          resultStale: incomplete, localSaveState: "saved", locallyStored: true, calculationRevision: 0 };
        if (incomplete && storedProject.id === id) originalRecords.set(details[id], stored);
        loadPosition(details[id]);
        return;
      }
      const resolvedTemplate = hydrateProjectTemplate(storedProject, stored.template || existing.template || workspace.template, workspace.template);
      const currentSeedRevision = currentControlledRevisions.get(id) || CONTROLLED_DEMO_REVISIONS.get(id) || "";
      const controlledSeedRefreshRequired = CONTROLLED_DEMO_PROJECT_IDS.has(id)
        && currentSeedRevision
        && text(storedProject.controlledDemoRevision) === currentSeedRevision;
      if (resolvedTemplate.repaired) {
        storedProject.templateId = resolvedTemplate.template.id;
        storedProject.templateName = resolvedTemplate.template.name;
        storedProject.templateType = "custom";
        storedProject.templateSnapshotId = resolvedTemplate.template.snapshotId;
      }
      details[id] = {
        ...existing,
        project: storedProject,
        template: resolvedTemplate.template,
        scoreEntries: resolvedTemplate.repaired
          ? alignRepairedTemplateEntries(stored.scoreEntries || existing.scoreEntries, resolvedTemplate.template)
          : normalizeScoreEntries(clone(stored.scoreEntries || existing.scoreEntries || [])),
        result: clone(stored.result || existing.result || null),
        // Recalculate controlled seeds from their current score entries after
        // a revision refresh; never replace a user's score entries with seed
        // data, only refresh the derived result used by reports.
        resultStale: Boolean(stored.resultStale) || controlledSeedRefreshRequired || !stored.result,
        localSaveState: stored.localSaveState || "saved",
        lastSavedAt: stored.lastSavedAt || "",
        lastCalculatedAt: stored.lastCalculatedAt || "",
        validation: clone(stored.validation || existing.validation || null),
        report: clone(stored.report || existing.report || null),
        reportNarrative: clone(stored.reportNarrative || existing.reportNarrative || defaultReportNarrative()),
        reportNarrativeDirty: Boolean(stored.reportNarrativeDirty),
        reportV2Conclusions: clone(stored.reportV2Conclusions || existing.reportV2Conclusions || defaultReportV2Conclusions()),
        reportV2Dirty: Boolean(stored.reportV2Dirty),
        improvementRoadmap: clone(stored.improvementRoadmap || existing.improvementRoadmap || []),
        exchangeBatches: clone(stored.exchangeBatches || existing.exchangeBatches || []),
        scoreImportIssues: clone(stored.scoreImportIssues || existing.scoreImportIssues || []),
        scoreImportNotice: clone(stored.scoreImportNotice || existing.scoreImportNotice || null),
        scoringLocation: clone(stored.scoringLocation || existing.scoringLocation || null),
        locallyStored: true,
        calculationRevision: 0,
      };
    });
    model.details = details;
    Object.values(details).forEach((detail) => {
      loadPosition(detail);
      if (detail?.template?.type !== "custom" || detail.project.readOnly || immutable(detail)) return;
      const corrected = enforceTemplateServiceRoles(detail);
      if (!corrected) return;
      detail.validation = null;
      detail.resultStale = true;
    });
    rebuildDashboardSummary(details);
  }

  function formalAssessmentReady(detail) {
    const summary = summaryOf(detail);
    const status = text(detail?.project?.status);
    if (!detail?.result?.ok || !LOCKED_ASSESSMENT_STATUSES.has(status) || detail?.resultStale) return false;
    const completionReady = Number(summary.completionRate || 0) >= 100
      && Number(summary.notScoredCount || 0) === 0
      && Number(summary.targetBelowCurrentCount || 0) === 0;
    return summary.statisticsReady === true ? completionReady : summary.statisticsReady == null && completionReady;
  }

  function reportReferencesCurrentAssessment(detail, report) {
    const reportModel = report?.reportModel || {};
    const reportProjectId = text(reportModel.project?.id || report?.persistence?.projectId);
    const liveRun = detail?.result?.calculationRun || {};
    const reportRun = reportModel.resultSnapshot?.calculationRun || {};
    const reportVersion = reportModel.resultVersion || {};
    return reportProjectId === text(detail?.project?.id)
      && Boolean(text(liveRun.inputHash))
      && text(reportRun.inputHash) === text(liveRun.inputHash)
      && text(reportRun.resultHash) === text(liveRun.resultHash)
      && text(reportVersion.resultHash) === text(liveRun.resultHash)
      && text(reportVersion.templateSnapshotId) === text(detail?.template?.snapshotId);
  }

  function reportMatchesCurrentAssessment(detail, report) {
    return formalAssessmentReady(detail) && report?.formal === true && reportReferencesCurrentAssessment(detail, report);
  }

  async function restorePersistedReports() {
    const candidates = Object.values(model.details).filter((detail) => detail?.project?.id && !detail.reportNarrativeDirty && formalAssessmentReady(detail));
    await Promise.all(candidates.map(async (detail) => {
      if (reportExportReady(detail.report) && reportMatchesCurrentAssessment(detail, detail.report)) {
        return;
      }
      const persistence = detail.report?.persistence && typeof detail.report.persistence === "object" ? detail.report.persistence : {};
      const calculationRun = detail.result?.calculationRun || {};
      const requestContext = {
        projectId: text(detail.project.id),
        reportId: text(detail.report?.id),
        storedVersion: localProjectVersions.get(detail.project.id),
        artifactId: text(persistence.artifactId),
        inputHash: text(calculationRun.inputHash),
        resultHash: text(calculationRun.resultHash),
        templateSnapshotId: text(detail.template?.snapshotId),
      };
      const needsLatestMatchingArtifact = !reportExportReady(detail.report);
      const response = await window.sapdDataClient?.getMaturityReportArtifact?.({
        projectId: requestContext.projectId,
        artifactId: needsLatestMatchingArtifact ? "" : requestContext.artifactId,
        reportId: needsLatestMatchingArtifact ? "" : requestContext.reportId,
        inputHash: requestContext.inputHash,
        resultHash: requestContext.resultHash,
      });
      const currentPersistence = detail.report?.persistence && typeof detail.report.persistence === "object" ? detail.report.persistence : {};
      const currentRun = detail.result?.calculationRun || {};
      if (
        model.details[requestContext.projectId] !== detail
        || localProjectVersions.get(requestContext.projectId) !== requestContext.storedVersion
        || detail.reportNarrativeDirty
        || text(detail.report?.id) !== requestContext.reportId
        || text(currentPersistence.artifactId) !== requestContext.artifactId
        || text(currentRun.inputHash) !== requestContext.inputHash
        || text(currentRun.resultHash) !== requestContext.resultHash
        || text(detail.template?.snapshotId) !== requestContext.templateSnapshotId
      ) return;
      const report = unwrap(response);
      if (!reportExportReady(report) || !reportMatchesCurrentAssessment(detail, report)) {
        detail.report = detail.report?.id ? reportPersistenceReceipt(detail.report) : null;
        return;
      }
      detail.report = report;
    }));
  }

  function activeProjectId() {
    return projectIdFromRoute();
  }

  function activeDetail() {
    const id = activeProjectId();
    const detail = id && Object.prototype.hasOwnProperty.call(model.details, id) ? model.details[id] : null;
    return detail?.project?.id === id ? detail : null;
  }

  function detailList() {
    return Object.values(model.details)
      .filter((detail) => detail?.project?.id)
      .sort((left, right) => text(right.project.updatedAt).localeCompare(text(left.project.updatedAt), "zh-Hans-CN", { numeric: true }));
  }

  function projectList() {
    return detailList().filter((detail) => !detail.project.templateWorkspace || archivedOriginal(detail));
  }

  function isControlledDemoProject(detail) {
    return /^demo-project-\d{3}$/.test(text(detail?.project?.id));
  }

  function templateWorkspaceList() {
    return detailList().filter((detail) => detail.project.templateWorkspace && !archivedOriginal(detail));
  }

  function dashboardSnapshot(limit = 3) {
    if (isolated() && model.workspace.summary) {
      const result = model.workspace.summary;
      return { ...result, projects: result.recentProjects.slice(0, limit) };
    }
    const normalizedLimit = Math.max(0, Number(limit) || 0);
    if (!model.loaded) {
      const summary = readDashboardSummary();
      if (!summary.available) {
        return { dataState: "summary_unavailable", total: null, resultReadyCount: null, projects: [] };
      }
      const projects = summary.entries;
      return {
        dataState: "ready",
        total: projects.length,
        resultReadyCount: projects.filter((item) => item.resultReady).length,
        projects: projects.slice(0, normalizedLimit),
      };
    }
    const projects = projectList().filter((detail) => !isControlledDemoProject(detail) && !detail.project.temporaryTrial);
    return {
      dataState: model.loaded && model.error ? "api_unavailable" : "ready",
      total: projects.length,
      resultReadyCount: projects.filter((detail) => statisticsReadyForDisplay(detail)).length,
      projects: projects.slice(0, normalizedLimit).map((detail) => {
        const project = detail.project;
        const summary = summaryOf(detail);
        const resultReady = statisticsReadyForDisplay(detail);
        return {
          id: project.id,
          name: project.name,
          organization: project.organization,
          status: project.status,
          statusLabel: PROJECT_STATUS_NAMES[project.status] || project.status || "状态未填写",
          updatedAt: project.updatedAt || "",
          currentIndex: resultReady && Number.isFinite(Number(summary.currentIndex)) ? Number(summary.currentIndex) : null,
          currentLevel: resultReady ? summary.currentLevel || "" : "",
          completionRate: Number.isFinite(Number(summary.completionRate)) ? Number(summary.completionRate) : 0,
          resultReady,
          route: `/workbench/maturity/${encodeURIComponent(project.id)}`,
        };
      }),
    };
  }

  function summaryOf(detail) {
    return detail?.result?.summary || {
      currentIndex: null,
      currentLevel: "Not Scored",
      currentPercent: 0,
      targetLevel: "Not Scored",
      targetIndex: null,
      targetAchievementRate: null,
      completionRate: 0,
      evidenceCoverage: 0,
      notScoredCount: activeTemplateData(detail?.template).scoreItems.length,
      notApplicableCount: 0,
    };
  }

  function statisticsReadyForDisplay(detail) {
    return formalAssessmentReady(detail);
  }

  function assessmentProgress(detail) {
    const summary = summaryOf(detail);
    const active = activeTemplateData(detail?.template);
    const capabilityRows = list(detail?.result?.capabilityResults);
    const focusRows = list(detail?.result?.focusResults);
    const applicableCapabilities = capabilityRows.filter((row) => row.status !== "not_applicable");
    const applicableFocuses = focusRows.filter((row) => row.status !== "not_applicable");
    const completedCapabilities = applicableCapabilities.filter((row) => row.status === "ready" || Number(row.completionRate || 0) >= 100);
    const completedFocuses = applicableFocuses.filter((row) => row.status === "ready" || Number(row.completionRate || 0) >= 100);
    const numeric = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;
    const applicableItemCount = numeric(summary.applicableItemCount, active.scoreItems.length - numeric(summary.notApplicableCount, 0));
    const completedItemCount = numeric(summary.scoredItemCount, 0);
    const priorityCapabilities = capabilityRows
      .filter((row) => row.status !== "not_applicable" && Number(row.completionRate || 0) < 100)
      .sort((left, right) => {
        const leftStarted = Number(left.completionRate || 0) > 0 ? 1 : 0;
        const rightStarted = Number(right.completionRate || 0) > 0 ? 1 : 0;
        return rightStarted - leftStarted
          || Number(right.completionRate || 0) - Number(left.completionRate || 0)
          || text(left.code || left.name).localeCompare(text(right.code || right.name), "zh-Hans-CN", { numeric: true });
      })
      .slice(0, 3);
    return {
      completionRate: numeric(summary.completionRate, 0),
      capabilityCount: numeric(summary.applicableCapabilityCount, capabilityRows.length ? applicableCapabilities.length : active.capabilities.length),
      completedCapabilityCount: numeric(summary.completedCapabilityCount, completedCapabilities.length),
      focusCount: numeric(summary.applicableFocusCount, focusRows.length ? applicableFocuses.length : active.focuses.length),
      completedFocusCount: numeric(summary.completedFocusCount, completedFocuses.length),
      applicableItemCount,
      completedItemCount,
      remainingItemCount: Math.max(0, applicableItemCount - completedItemCount),
      notApplicableCount: numeric(summary.notApplicableCount, 0),
      capabilityTotalCount: active.capabilities.length,
      focusTotalCount: active.focuses.length,
      itemTotalCount: active.scoreItems.length,
      priorityCapabilities,
    };
  }

  function completionPercent(completed, applicable) {
    const denominator = Math.max(0, Number(applicable || 0));
    if (!denominator) return 0;
    return Math.max(0, Math.min(100, (Number(completed || 0) / denominator) * 100));
  }

  function appendProjectHistory(detail, action, label, description, metadata = {}) {
    if (!detail?.project) return;
    detail.project.changeHistory = list(detail.project.changeHistory);
    detail.project.changeHistory.push({ action, label, description, changedAt: nowLabel(), ...metadata });
  }

  function projectChangeHistory(detail) {
    const history = list(detail?.project?.changeHistory);
    if (history.length) return history.slice().reverse();
    const project = detail?.project || {};
    return [{
      action: "CURRENT_SNAPSHOT",
      label: "当前项目状态",
      description: `${PROJECT_STATUS_NAMES[project.status] || project.status || "状态未填写"} · ${project.readOnly ? "评分已锁定" : "评分可编辑"}`,
      changedAt: project.updatedAt || "-",
    }];
  }

  function activeTemplateData(template) {
    const categories = list(template?.categories);
    const capabilities = list(template?.capabilities).filter((item) => item.included !== false);
    const capabilityIds = new Set(capabilities.map((item) => item.id));
    const focuses = list(template?.focuses).filter((item) => item.included !== false && capabilityIds.has(item.capabilityId));
    const focusIds = new Set(focuses.map((item) => item.id));
    const scoreItems = list(template?.scoreItems).filter((item) => focusIds.has(item.focusId));
    const focusServiceMappings = list(template?.focusServiceMappings).filter((item) => focusIds.has(item.focusId));
    const serviceIds = new Set([...scoreItems.filter((item) => item.itemType === "SERVICE" && item.serviceId).map((item) => item.serviceId), ...focusServiceMappings.map((item) => item.serviceId).filter(Boolean)]);
    return { categories, capabilities, focuses, scoreItems, focusServiceMappings, serviceIds };
  }

  function normalizeProjectObjectSearchValue(value) {
    return text(value)
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\s·•/\\_.，,。:：;；()（）\[\]{}\-—–]+/g, " ")
      .trim();
  }

  function projectObjectSearchDocument(...values) {
    return normalizeProjectObjectSearchValue(values.filter(Boolean).join(" "));
  }

  function projectObjectSearchResults(detail) {
    const query = normalizeProjectObjectSearchValue(model.projectObjectSearch);
    const queryTerms = query.split(" ").filter(Boolean);
    if (!queryTerms.length) return [];
    const active = activeTemplateData(detail?.template);
    const focusById = new Map(active.focuses.map((item) => [item.id, item]));
    const categoryById = new Map(active.categories.map((item) => [item.id, item]));
    const capabilityById = new Map(active.capabilities.map((item) => [item.id, item]));
    const baseTemplate = model.workspace?.template || {};
    const identityIndex = (rows) => {
      const index = new Map();
      list(rows).forEach((item) => {
        if (item.id) index.set(`id:${item.id}`, item);
        if (item.code) index.set(`code:${item.code}`, item);
      });
      return index;
    };
    const baseCategoryIndex = identityIndex(baseTemplate.categories);
    const baseCapabilityIndex = identityIndex(baseTemplate.capabilities);
    const baseFocusIndex = identityIndex(baseTemplate.focuses);
    const baseServiceIndex = identityIndex(baseTemplate.services);
    const baseRecord = (index, item) => index.get(`id:${item?.id || ""}`) || index.get(`code:${item?.code || ""}`) || {};
    const inheritedRecordSearchText = (index, item) => {
      const inherited = baseRecord(index, item);
      return [inherited.code, inherited.name, inherited.title, inherited.description, inherited.definition].filter(Boolean).join(" ");
    };
    const scoreItemsByFocus = new Map();
    const scoreItemsByMapping = new Map();
    const scoreItemsByFocusService = new Map();
    const appendGrouped = (groups, key, item) => {
      if (!key) return;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    };
    active.scoreItems.forEach((item) => {
      appendGrouped(scoreItemsByFocus, item.focusId, item);
      appendGrouped(scoreItemsByMapping, item.sourceMappingId, item);
      appendGrouped(scoreItemsByFocusService, item.focusId && item.serviceId ? `${item.focusId}:${item.serviceId}` : "", item);
    });
    const scoreItemSearchText = (items) => list(items).map((item) => [
      item.code,
      item.name,
      item.title,
      item.description,
      item.requirement,
      item.question,
      item.scopeCode,
      item.scopeName,
      item.serviceName,
    ].filter(Boolean).join(" ")).join(" ");
    const categoryPath = (category) => {
      const parent = categoryById.get(category?.parentId);
      return [parent?.code, parent?.name, category?.code, category?.name].filter(Boolean).join(" / ");
    };
    const capabilityPath = (capability) => {
      const category = categoryById.get(capability?.categoryId);
      return [categoryPath(category), capability?.code, capability?.name].filter(Boolean).join(" / ");
    };
    const categoryRows = byTemplateOrder(active.categories)
      .filter((item) => ["L0", "L1"].includes(categoryCapabilityLevel(item)))
      .map((item) => ({
        type: categoryCapabilityLevel(item),
        id: item.id,
        code: item.code,
        name: item.name,
        context: categoryPath(item),
        primarySearchText: projectObjectSearchDocument(item.code, item.name, item.title),
        directSearchText: projectObjectSearchDocument(item.code, item.name, item.title, item.description, item.definition, inheritedRecordSearchText(baseCategoryIndex, item), categoryPath(item)),
        searchText: projectObjectSearchDocument(item.code, item.name, item.title, item.description, item.definition, inheritedRecordSearchText(baseCategoryIndex, item), categoryPath(item)),
      }));
    const capabilityRows = byTemplateOrder(active.capabilities)
      .map((item) => ({
        type: "L2",
        id: item.id,
        code: item.code,
        name: item.name,
        context: capabilityPath(item),
        primarySearchText: projectObjectSearchDocument(item.code, item.name, item.title),
        directSearchText: projectObjectSearchDocument(item.code, item.name, item.title, item.description, item.definition, inheritedRecordSearchText(baseCapabilityIndex, item), capabilityPath(item)),
        searchText: projectObjectSearchDocument(item.code, item.name, item.title, item.description, item.definition, inheritedRecordSearchText(baseCapabilityIndex, item), capabilityPath(item)),
      }));
    const focusRows = byTemplateOrder(active.focuses)
      .map((item) => {
        const capability = capabilityById.get(item.capabilityId);
        const context = [capabilityPath(capability), item.code, item.name].filter(Boolean).join(" / ");
        return {
          type: "FOCUS",
          id: item.id,
          code: item.code,
          name: item.name,
          capabilityId: item.capabilityId,
          context,
          primarySearchText: projectObjectSearchDocument(item.code, item.name, item.title),
          directSearchText: projectObjectSearchDocument(item.code, item.name, item.title, item.description, item.definition, inheritedRecordSearchText(baseFocusIndex, item), context),
          searchText: projectObjectSearchDocument(item.code, item.name, item.title, item.description, item.definition, inheritedRecordSearchText(baseFocusIndex, item), context, scoreItemSearchText(scoreItemsByFocus.get(item.id))),
        };
      });
    const serviceById = new Map(list(detail?.template?.services).filter((item) => active.serviceIds.has(item.id)).map((item) => [item.id, item]));
    const serviceRows = byTemplateOrder(active.focusServiceMappings).map((mapping) => {
      const item = serviceById.get(mapping.serviceId) || {};
      const focus = focusById.get(mapping.focusId) || {};
      const capability = capabilityById.get(focus.capabilityId);
      const scoreItems = scoreItemsByMapping.get(mapping.id) || scoreItemsByFocusService.get(`${mapping.focusId}:${mapping.serviceId}`) || [];
      const context = [capabilityPath(capability), focus.code, focus.name, mapping.scopeCode, mapping.scopeName].filter(Boolean).join(" / ");
      return {
        type: "SERVICE",
        id: mapping.id,
        code: item.code,
        name: item.name,
        focusId: mapping.focusId,
        scoreItemId: scoreItems[0]?.id || "",
        context,
        primarySearchText: projectObjectSearchDocument(item.code, item.name, item.title),
        directSearchText: projectObjectSearchDocument(item.code, item.name, item.title, item.description, item.definition, inheritedRecordSearchText(baseServiceIndex, item), mapping.scopeCode, mapping.scopeName, context),
        searchText: projectObjectSearchDocument(item.code, item.name, item.title, item.description, item.definition, inheritedRecordSearchText(baseServiceIndex, item), mapping.scopeCode, mapping.scopeName, context, scoreItemSearchText(scoreItems)),
      };
    });
    const rank = (item) => {
      const primary = item.primarySearchText || "";
      if (primary === query) return 0;
      if (primary.startsWith(query)) return 1;
      if (primary.includes(query) || queryTerms.every((term) => primary.includes(term))) return 2;
      if (queryTerms.every((term) => item.directSearchText.includes(term))) return 3;
      return 4;
    };
    return [...categoryRows, ...capabilityRows, ...focusRows, ...serviceRows]
      .filter((item) => queryTerms.every((term) => item.searchText.includes(term)))
      .map((item, index) => ({ item, index, rank: rank(item) }))
      .sort((left, right) => left.rank - right.rank || left.index - right.index)
      .slice(0, 80)
      .map(({ item }) => item);
  }

  function renderProjectObjectSearchResultList(rows, activeIndex, query) {
    if (!query) return "";
    const typeNames = { L0: "L0", L1: "L1", L2: "L2", FOCUS: "关注点", SERVICE: "安全技术服务" };
    return `<div class="maturity-v21-project-search-results" role="listbox" aria-label="当前模板搜索结果">${rows.map((item, index) => `<button id="maturityProjectSearchResult${index}" class="${index === activeIndex ? "is-active" : ""}" type="button" role="option" aria-selected="${index === activeIndex}" data-project-search-index="${index}" data-maturity-action="open-project-object-result" data-object-type="${escapeHtml(item.type)}" data-object-id="${escapeHtml(item.id)}" data-focus-id="${escapeHtml(item.focusId || "")}" data-score-item-id="${escapeHtml(item.scoreItemId || "")}"><span>${escapeHtml(typeNames[item.type] || item.type)}</span><strong>${escapeHtml(item.code || "自定义")} ${escapeHtml(item.name || "未命名")}</strong>${item.context ? `<small>${escapeHtml(item.context)}</small>` : ""}</button>`).join("") || `<div class="maturity-v21-project-search-empty">当前模板没有匹配的业务对象</div>`}</div>`;
  }

  function projectObjectSearchState(detail) {
    const rows = projectObjectSearchResults(detail);
    const query = text(model.projectObjectSearch).trim();
    const activeIndex = rows.length ? Math.max(0, Math.min(rows.length - 1, Number(model.projectObjectSearchIndex || 0))) : 0;
    return { rows, query, activeIndex };
  }

  function renderProjectObjectSearch(detail) {
    const { rows, query, activeIndex } = projectObjectSearchState(detail);
    return `<div class="maturity-v21-project-search page-search-control" role="search" aria-label="当前评估模板对象搜索">
      <label class="page-search-input-shell"><span class="capability-search-icon" aria-hidden="true">⌕</span><input type="search" value="${escapeHtml(model.projectObjectSearch)}" placeholder="搜索能力、关注点或服务" data-maturity-project-search autocomplete="off" aria-label="搜索当前评估模板业务对象" aria-activedescendant="${rows.length ? `maturityProjectSearchResult${activeIndex}` : ""}" /></label>
      <span class="page-search-match-status" aria-live="polite">${query ? `${rows.length ? activeIndex + 1 : 0} / ${rows.length}` : ""}</span>
      <button class="page-search-step" type="button" data-maturity-action="step-project-search" data-search-step="-1" aria-label="上一个匹配" title="上一个匹配" ${rows.length ? "" : "disabled"}>‹</button>
      <button class="page-search-step" type="button" data-maturity-action="step-project-search" data-search-step="1" aria-label="下一个匹配" title="下一个匹配" ${rows.length ? "" : "disabled"}>›</button>
      ${renderProjectObjectSearchResultList(rows, activeIndex, query)}
    </div>`;
  }

  function updateProjectObjectSearchUi(detail, sourceInput = null) {
    const input = sourceInput || model.root?.querySelector("[data-maturity-project-search]");
    const search = input?.closest(".maturity-v21-project-search");
    if (!input || !search) return false;
    const { rows, query, activeIndex } = projectObjectSearchState(detail);
    model.projectObjectSearchIndex = activeIndex;
    input.setAttribute("aria-activedescendant", rows.length ? `maturityProjectSearchResult${activeIndex}` : "");
    const status = search.querySelector(".page-search-match-status");
    if (status) status.textContent = query ? `${rows.length ? activeIndex + 1 : 0} / ${rows.length}` : "";
    search.querySelectorAll('[data-maturity-action="step-project-search"]').forEach((button) => {
      button.disabled = !rows.length;
    });
    const currentResults = search.querySelector(".maturity-v21-project-search-results");
    const nextResults = renderProjectObjectSearchResultList(rows, activeIndex, query);
    if (currentResults && nextResults) currentResults.outerHTML = nextResults;
    else if (currentResults) currentResults.remove();
    else if (nextResults) search.insertAdjacentHTML("beforeend", nextResults);
    return true;
  }

  function templateStats(template) {
    const active = activeTemplateData(template);
    return {
      topCategories: active.categories.filter((item) => Number(item.level) === 1).length,
      domains: active.categories.filter((item) => Number(item.level) === 2).length,
      capabilities: active.capabilities.length,
      focuses: active.focuses.length,
      services: active.serviceIds.size,
      scoreItems: active.scoreItems.length,
    };
  }

  function defaultReportNarrative() {
    return {
      executiveSummary: "",
      keyFindings: "",
      managementRecommendations: "",
      nextSteps: "",
    };
  }

  function defaultReportV2Conclusions() {
    return Object.fromEntries(REPORT_V2_FIELDS.map((field) => [field.id, ""]));
  }

  function reportExportReady(report) {
    return ["sapd-maturity-report-model-v2", "sapd-maturity-report-model-v3"].includes(report?.reportModel?.schemaVersion)
      && Boolean(text(report.html).trim())
      && Boolean(text(report.markdown).trim());
  }

  function reportPreviouslyGenerated(detail) {
    if (detail?.report?.id) return true;
    if (["reported", "archived"].includes(detail?.project?.status)) return true;
    return list(detail?.project?.changeHistory).some((item) => ["REPORT_GENERATED", "REPORT_UPDATED"].includes(item?.action));
  }

  function defaultImprovementAction(gap) {
    return list(gap?.recommendations)
      .slice(0, 2)
      .map((item) => text(item?.text).trim())
      .filter(Boolean)
      .join(" ");
  }

  function improvementRoadmapRows(detail) {
    const storedRows = new Map(list(detail?.improvementRoadmap).map((row) => [text(row?.capabilityId), row]));
    return list(detail?.result?.gapItems).slice(0, 10).map((gap, index) => {
      const capabilityId = text(gap?.capabilityId);
      const hasStored = storedRows.has(capabilityId);
      const stored = storedRows.get(capabilityId) || {};
      return {
        rank: index + 1,
        capabilityId,
        capabilityCode: text(gap?.capabilityCode),
        capabilityName: text(gap?.capabilityName),
        priority: text(gap?.priority),
        priorityScore: gap?.priorityScore,
        currentLevel: text(gap?.currentLevel),
        targetLevel: text(gap?.targetLevel),
        gapIndex: gap?.gapIndex,
        action: hasStored ? text(stored.action) : defaultImprovementAction(gap),
        owner: text(stored.owner),
        resources: text(stored.resources),
        dependencies: text(stored.dependencies),
        status: ROADMAP_STATUSES.includes(stored.status) ? stored.status : "待规划",
      };
    });
  }

  function updateImprovementRoadmapField(detail, capabilityId, field, value) {
    if (!detail || !["action", "owner", "resources", "dependencies", "status"].includes(field)) return;
    if (immutable(detail)) return;
    const existing = new Map(list(detail.improvementRoadmap).map((row) => [row.capabilityId, row]));
    const item = existing.get(capabilityId) || improvementRoadmapRows(detail).find((row) => row.capabilityId === capabilityId);
    if (!item) return;
    existing.set(capabilityId, { ...item, [field]: value });
    detail.improvementRoadmap = [...existing.values()];
    detail.reportNarrativeDirty = true;
    detail.project.updatedAt = nowLabel();
    scheduleDetailPersistence(detail);
  }

  function templateLibraryRecords() {
    const baseTemplate = model.workspace?.template;
    const records = [];
    if (baseTemplate?.id) records.push({ template: baseTemplate, source: "default", sourceProjectId: "", editDetailId: "", importedAt: "" });
    projectList().forEach((detail) => {
      if (archivedOriginal(detail)) return;
      if (detail.template?.type !== "custom" || !detail.template?.id || detail.template.status !== "validated" || detail.project.temporaryTrial || detail.project.resumePending) return;
      records.push({ template: detail.template, source: "project", sourceProjectId: detail.project.id, editDetailId: detail.project.id, importedAt: detail.template.publishedAt || detail.project.updatedAt || "" });
    });
    templateWorkspaceList().forEach((detail) => {
      if (detail.template?.type !== "custom" || !detail.template?.id) return;
      records.push({ template: detail.template, source: "created", sourceProjectId: "", editDetailId: detail.project.id, importedAt: detail.template.publishedAt || detail.project.updatedAt || "" });
    });
    list(isolated() ? [] : safeStore().templateLibrary).forEach((item) => {
      const template = hydrateStandardTemplateDefinitions(clone(item?.template || item), baseTemplate);
      if (!template?.id) return;
      const librarySourceType = text(item?.librarySourceType || template?.librarySourceType).toUpperCase();
      const retainedProject = librarySourceType === "RETAINED_PROJECT";
      const copiedTemplate = librarySourceType === "TEMPLATE_COPY" || Boolean(item?.copiedFromTemplateId);
      records.push({
        template,
        source: retainedProject ? "project-retained" : copiedTemplate ? "copy" : "import",
        sourceProjectId: retainedProject ? text(item?.sourceProjectId) : "",
        sourceProjectName: retainedProject ? text(item?.sourceProjectName) : "",
        sourceProjectDeletedAt: retainedProject ? text(item?.sourceProjectDeletedAt) : "",
        editDetailId: "",
        importedAt: item?.importedAt || "",
      });
    });
    const unique = new Map();
    records.forEach((item) => {
      if (!unique.has(item.template.id)) unique.set(item.template.id, item);
    });
    const sourcePriority = { default: 0, project: 1, created: 2, "project-retained": 3, copy: 4, import: 5 };
    return [...unique.values()].sort((left, right) => {
      const priority = (sourcePriority[left.source] ?? 9) - (sourcePriority[right.source] ?? 9);
      if (priority) return priority;
      return text(right.importedAt).localeCompare(text(left.importedAt), "zh-Hans-CN", { numeric: true })
        || text(left.template?.name).localeCompare(text(right.template?.name), "zh-Hans-CN", { numeric: true });
    });
  }

  function templateLibrarySourceLabel(record) {
    if (!record) return "模板管理";
    if (record.source === "default") return "系统内置";
    if (record.source === "created") return "模板管理新增";
    if (record.source === "copy") return "模板复制";
    if (record.source === "import") return "XLSX 导入";
    if (record.source === "project-retained") return `原项目（已删除）：${record.sourceProjectName || record.template?.publishedFromProjectName || "本地项目"}`;
    return `项目：${templateProjectSourceName(record)}`;
  }

  function templateProjectSourceName(record) {
    const project = record?.sourceProjectId ? model.details[record.sourceProjectId]?.project : null;
    return project?.name || record?.sourceProjectName || record?.template?.publishedFromProjectName || "本地项目";
  }

  function renderTemplateProjectOrigin(record) {
    if (record?.source !== "project") return "";
    const projectName = templateProjectSourceName(record);
    return `<span class="maturity-v57-template-project-origin" title="来自项目：${escapeHtml(projectName)}"><span>来自项目</span><strong>${escapeHtml(projectName)}</strong></span>`;
  }

  function templateImportHistory() {
    const stored = list(isolated() ? [] : safeStore().templateImportBatches);
    const projectBatches = projectList().flatMap((detail) => list(detail.exchangeBatches).filter((item) => item?.exchangeType === "TEMPLATE_STRUCTURE" && item.direction !== "EXPORT"));
    const unique = new Map();
    [...stored, ...projectBatches].forEach((item) => {
      if (item?.id && !unique.has(item.id)) unique.set(item.id, item);
    });
    return [...unique.values()].sort((left, right) => text(right.importedAt || right.createdAt || right.id).localeCompare(text(left.importedAt || left.createdAt || left.id), "zh-Hans-CN", { numeric: true }));
  }

  function paginatedRows(rows, requestedPage, requestedPageSize) {
    const pageSize = [5, 10, 20].includes(Number(requestedPageSize)) ? Number(requestedPageSize) : 5;
    const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
    const page = Math.max(1, Math.min(pageCount, Number(requestedPage) || 1));
    const start = (page - 1) * pageSize;
    return { rows: rows.slice(start, start + pageSize), page, pageSize, pageCount, total: rows.length, start };
  }

  function renderWorkspacePagination(target, pagination) {
    const { page, pageSize, pageCount, total, start } = pagination;
    if (pageCount <= 1 && total <= 5) return "";
    const first = total ? start + 1 : 0;
    const last = total ? Math.min(total, start + pageSize) : 0;
    const pageButtons = Array.from({ length: pageCount }, (_, index) => index + 1)
      .filter((value) => pageCount <= 5 || value === 1 || value === pageCount || Math.abs(value - page) <= 1)
      .map((value, index, values) => `${index && value - values[index - 1] > 1 ? '<span aria-hidden="true">…</span>' : ""}<button class="${value === page ? "is-current" : ""}" type="button" data-maturity-action="set-workspace-page" data-page-target="${target}" data-page="${value}" aria-label="第 ${value} 页"${value === page ? ' aria-current="page"' : ""}>${value}</button>`)
      .join("");
    return `<footer class="maturity-v26-pagination" aria-label="${target === "projects" ? "评估项目" : "模板"}分页">
      <span>显示 ${first}–${last}，共 ${total} 项</span>
      <div><button type="button" data-maturity-action="set-workspace-page" data-page-target="${target}" data-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>上一页</button>${pageButtons}<button type="button" data-maturity-action="set-workspace-page" data-page-target="${target}" data-page="${page + 1}" ${page >= pageCount ? "disabled" : ""}>下一页</button></div>
      <label><span>每页</span><select data-maturity-page-size="${target}" aria-label="${target === "projects" ? "评估项目" : "模板"}每页条数">${[5, 10, 20].map((value) => `<option value="${value}"${value === pageSize ? " selected" : ""}>${value}</option>`).join("")}</select></label>
    </footer>`;
  }

  function renderTemplateManagerActions(record) {
    const templateId = escapeHtml(record.template.id);
    const actions = [];
    const managed = model.details[record.editDetailId];
    if (isolated() && sourceFor(record.template.id) && (record.template.type === "base" || record.template.status === "validated"))
      actions.push(`<button type="button" class="maturity-v1-button is-primary" data-maturity-action="use-template" data-template-id="${templateId}">用此模板建项目</button>`);
    if (record.source === "project") {
      actions.push(`<button class="maturity-v1-button is-primary maturity-v56-template-action" type="button" data-maturity-action="open-source-project-template" data-template-action-role="primary" data-project-id="${escapeHtml(record.sourceProjectId)}">查看快照</button>`);
      actions.push(`<button class="maturity-v1-button is-secondary maturity-v56-template-action" type="button" data-maturity-action="copy-template-to-manager" data-template-action-role="secondary" data-template-id="${templateId}" title="创建副本">创建副本</button>`);
    } else if (record.source === "created") {
      if (isolated() && managed?.project.status === "template_ready" && managed.available)
        actions.push(`<button class="maturity-v1-button is-secondary" type="button" data-maturity-action="copy-template-to-manager" data-template-id="${templateId}">创建副本</button>`);
      actions.push(`<button class="maturity-v1-button is-primary maturity-v56-template-action" type="button" data-maturity-action="manage-template-project" data-template-action-role="primary" data-project-id="${escapeHtml(record.editDetailId)}">${managed?.project.readOnly ? "查看快照" : "编辑"}</button>`);
    } else if (record.template.type === "custom") {
      actions.push(`<button class="maturity-v1-button is-secondary maturity-v56-template-action" type="button" data-maturity-action="copy-template-to-manager" data-template-action-role="secondary" data-template-id="${templateId}" title="创建副本">创建副本</button>`);
    }
    actions.push(`<button class="maturity-v1-button is-secondary maturity-v28-export-button maturity-v56-template-action" type="button" data-maturity-action="export-global-template" data-template-action-role="utility" data-template-id="${templateId}">导出</button>`);
    if (record.source !== "default") {
      const deleteTitle = record.source === "project" ? "项目仍在使用；点击查看删除约束" : "删除模板";
      actions.push(`<button class="maturity-v1-button maturity-v53-delete-button maturity-v56-template-action" type="button" data-maturity-action="request-template-delete" data-template-action-role="danger" data-template-id="${templateId}" title="${deleteTitle}">删除</button>`);
    }
    if (isolated() && managed?.project.templateWorkspace && managed.project.status === "template_ready" && !managed.project.retainedFrom) {
      actions.push(`<button type="button" class="maturity-v1-button is-secondary" data-maturity-action="${managed.available ? "retire" : "restore"}" data-project-id="${escapeHtml(managed.project.id)}">${managed.available ? "停用" : "修订恢复"}</button>`);
    }
    const actionCount = actions.length;
    return `<div class="maturity-v56-template-action-grid has-${actionCount}-actions" role="group" aria-label="模板操作，共 ${actionCount} 项" data-template-action-count="${actionCount}">${actions.join("")}</div>`;
  }

  function templateLibraryStatus(record) {
    const item = model.details[record.editDetailId];
    if (item?.available === false) return { label: "已停用", className: "is-warn", title: "仅可查看已生效的历史快照" };
    if (item?.project?.retainedFrom) return { label: "项目已删 · " + (record.template.status === "validated" ? "已校验" : "草稿"), className: "is-warn", title: "原项目已删除" };
    if (record.source === "project") {
      return { label: "项目锁定", className: "is-locked", title: "原项目快照只读，调整范围请先创建独立副本" };
    }
    const ready = record.template.type === "base" || record.template.status === "validated";
    return { label: ready ? "已校验" : "草稿", className: ready ? "is-good" : "is-warn", title: "" };
  }

  function renderTemplateManager() {
    const records = templateLibraryRecords();
    const filtered = model.templateManagerView === "custom" ? records.filter((item) => item.template.type === "custom") : records;
    const history = templateImportHistory();
    const templateRows = model.templateManagerView === "history" ? history : filtered;
    const pagination = paginatedRows(templateRows, model.templateManagerPage, model.templateManagerPageSize);
    model.templateManagerPage = pagination.page;
    return `<section class="maturity-v24-home-section maturity-v24-template-manager" aria-labelledby="maturityTemplateManagerTitle">
      <header class="maturity-v60-template-control-header"><div><h2 id="maturityTemplateManagerTitle">评估模板</h2><p>已生效的项目模板保留原快照，调整范围请创建独立副本。</p></div><div class="maturity-v51-template-manager-actions"><button class="maturity-v1-button is-primary" type="button" data-maturity-action="new-template">新增模板</button><button class="maturity-v1-button is-secondary maturity-v28-import-button" type="button" data-maturity-action="trigger-global-template-import">导入自定义模板</button><input type="file" accept="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.xlsx" hidden data-maturity-template-library-file /></div></header>
      <nav class="maturity-v24-template-views" aria-label="模板管理视图">
        ${[["all", "全部模板", records.length], ["custom", "自定义模板", records.filter((item) => item.template.type === "custom").length], ["history", "导入任务", history.length]].map(([value, label, count]) => `<button class="${model.templateManagerView === value ? "is-active" : ""}" type="button" data-maturity-action="set-template-view" data-template-view="${value}" aria-label="${label}，${count} 项" aria-pressed="${model.templateManagerView === value}">${label}</button>`).join("")}
      </nav>
      ${model.templateManagerView === "history" ? `<div class="maturity-v24-template-table"><table class="maturity-v28-template-table is-history"><thead><tr><th>导入时间</th><th>类型</th><th>状态</th><th>结果</th></tr></thead><tbody>${history.length ? pagination.rows.map((item) => `<tr><td><strong>${escapeHtml(item.importedAt || item.createdAt || "未记录")}</strong></td><td>自定义模板</td><td><span class="maturity-v1-status ${item.status === "success" ? "is-good" : "is-warn"}">${escapeHtml(exchangeStatusLabel(item.status))}</span></td><td>${Number(item.successCount || (item.status === "success" ? 1 : 0))} 成功 / ${Number(item.failureCount || 0)} 失败</td></tr>`).join("") : `<tr><td colspan="4"><div class="maturity-v1-table-empty"><strong>暂无模板导入任务</strong><span>导入自定义模板后，可在这里查看结果。</span></div></td></tr>`}</tbody></table></div>` : `<div class="maturity-v24-template-table"><table class="maturity-v28-template-table"><thead><tr><th>模板</th><th>类型 / 状态</th><th>结构</th><th>模板归属</th><th>操作</th></tr></thead><tbody>${filtered.length ? pagination.rows.map((item) => { const stats = templateStats(item.template); const status = templateLibraryStatus(item); const sourceLabel = templateLibrarySourceLabel(item); return `<tr><td><strong>${escapeHtml(displayTemplateLibraryName(item))}</strong>${renderTemplateProjectOrigin(item)}<small>${escapeHtml(item.template.description || "暂无模板说明")}</small></td><td><div class="maturity-v55-template-state"><div><span class="maturity-v2-template-kind">${item.template.type === "base" ? "标准" : "自定义"}</span><span class="maturity-v1-status ${status.className}"${status.title ? ` title="${escapeHtml(status.title)}"` : ""}>${status.label}</span></div><small>${escapeHtml(item.template.version || "V2.1")}</small></div></td><td><strong>${stats.capabilities} L2 · ${stats.focuses} 关注点</strong><small>${stats.scoreItems} 个评估点</small></td><td><strong>${escapeHtml(sourceLabel)}</strong><small>${escapeHtml(item.importedAt || "")}</small></td><td><div class="maturity-v24-template-actions">${renderTemplateManagerActions(item)}</div></td></tr>`; }).join("") : `<tr><td colspan="5"><div class="maturity-v1-table-empty"><strong>暂无自定义模板</strong><span>点击“新增模板”进入图谱工作台，或导入已有 XLSX 模板。</span></div></td></tr>`}</tbody></table></div>`}
      ${renderWorkspacePagination("templates", pagination)}
    </section>`;
  }

  function renderTemplateManagerRegion({ restoreTabFocus = false } = {}) {
    const current = model.root?.querySelector(".maturity-v24-template-manager");
    if (!current) {
      render();
      return;
    }
    const fragment = document.createElement("template");
    fragment.innerHTML = renderTemplateManager().trim();
    const next = fragment.content.firstElementChild;
    if (!next) return;
    current.replaceWith(next);
    if (restoreTabFocus) {
      window.setTimeout(() => model.root?.querySelector(`[data-maturity-action="set-template-view"][data-template-view="${model.templateManagerView}"]`)?.focus(), 0);
    }
  }

  function renderProjectDeleteConfirmation() {
    const detail = model.projectDeleteCandidateId ? model.details[model.projectDeleteCandidateId] : null;
    if (!detail?.project || model.projectDeleteStep < 1) return "";
    const project = detail.project;
    const retainTemplate = detail.template?.type === "custom";
    const secondStep = model.projectDeleteStep >= 2;
    return `<div class="maturity-v1-modal-backdrop maturity-v53-delete-layer" data-maturity-delete-layer>
      <aside class="maturity-v1-modal maturity-v53-delete-modal" role="dialog" aria-modal="true" aria-labelledby="maturityProjectDeleteTitle">
        <header><div><span>第 ${secondStep ? "2" : "1"} / 2 次确认</span><h3 id="maturityProjectDeleteTitle">${secondStep ? "最后确认删除项目" : "删除评估项目？"}</h3></div><button class="maturity-v1-icon-button" type="button" data-maturity-action="cancel-project-delete" aria-label="取消删除项目">×</button></header>
        <div class="maturity-v53-delete-body">
          <div class="maturity-v53-delete-object"><span>待删除项目</span><strong>${escapeHtml(project.name || "未命名项目")}</strong><small>${escapeHtml(project.organization || "企业组织未填写")} · ${escapeHtml(PROJECT_STATUS_NAMES[project.status] || project.status || "状态未知")}</small></div>
          ${secondStep
            ? `<p><strong>这是最后一次确认。</strong>删除后项目将从本机评估项目管理中移除，刷新页面也不会恢复；已生成的外部报告文件不在此次本地删除范围内。</p>`
            : `<p>本次操作删除本机保存的项目、评分与项目内配置。为避免模板资产随项目丢失，项目中的自定义模板会默认保留到模板管理。</p>`}
          <ul><li>项目删除后不可从本页面恢复</li><li>${retainTemplate ? "自定义模板保留，并标记为“原项目已删除”" : "标准模板属于知识库基线，不受项目删除影响"}</li><li>保留模板可在项目删除后单独删除</li></ul>
        </div>
        <footer><button class="maturity-v1-button is-secondary" type="button" data-maturity-action="cancel-project-delete">取消</button><button class="maturity-v1-button is-primary is-danger" type="button" data-maturity-action="${secondStep ? "confirm-project-delete" : "continue-project-delete"}">${secondStep ? "确认永久删除项目" : "继续删除"}</button></footer>
      </aside>
    </div>`;
  }

  function renderTemplateDeleteConfirmation() {
    const record = model.templateDeleteCandidateId
      ? templateLibraryRecords().find((item) => item.template.id === model.templateDeleteCandidateId)
      : null;
    if (!record || ["default", "project"].includes(record.source) || model.templateDeleteStep < 1) return "";
    const secondStep = model.templateDeleteStep >= 2;
    return `<div class="maturity-v1-modal-backdrop maturity-v53-delete-layer" data-maturity-template-delete-layer>
      <aside class="maturity-v1-modal maturity-v53-delete-modal" role="dialog" aria-modal="true" aria-labelledby="maturityTemplateDeleteTitle">
        <header><div><span>第 ${secondStep ? "2" : "1"} / 2 次确认</span><h3 id="maturityTemplateDeleteTitle">${secondStep ? "最后确认删除模板" : "删除模板资产？"}</h3></div><button class="maturity-v1-icon-button" type="button" data-maturity-action="cancel-template-delete" aria-label="取消删除模板">×</button></header>
        <div class="maturity-v53-delete-body">
          <div class="maturity-v53-delete-object"><span>待删除模板</span><strong>${escapeHtml(displayTemplateLibraryName(record))}</strong><small>${escapeHtml(templateLibrarySourceLabel(record))}</small></div>
          ${secondStep
            ? `<p><strong>这是最后一次确认。</strong>删除后模板会从本机模板管理中永久移除，刷新页面也不会恢复。</p>`
            : `<p>删除后该模板不再出现在模板管理，也不能作为新评估项目的来源。已经基于它创建的项目副本不受影响。</p>`}
          <ul><li>模板删除后不可从本页面恢复</li><li>已有评估项目及其模板副本保持不变</li></ul>
        </div>
        <footer><button class="maturity-v1-button is-secondary" type="button" data-maturity-action="cancel-template-delete">取消</button><button class="maturity-v1-button is-primary is-danger" type="button" data-maturity-action="${secondStep ? "confirm-template-delete" : "continue-template-delete"}">${secondStep ? "确认永久删除模板" : "继续删除"}</button></footer>
      </aside>
    </div>`;
  }

  function normalizedRoute(route = model.route) {
    return text(route || "/workbench/maturity").replace(/^#/, "").split("?")[0].replace(/\/+$/, "") || "/workbench/maturity";
  }

  function renderFeedback() {
    const detail = activeDetail();
    if (isolated() && detail?.revisionConflict) return conflictFeedback(detail);
    if (isolated() && detail?.saveError) {
      return `<div class="maturity-v24-feedback is-error" role="alert"><strong>保存失败</strong><span>${escapeHtml(detail.saveError)}</span>
        <button type="button" aria-label="重试保存" title="重试保存" data-maturity-action="retry-save">↻</button></div>`;
    }
    if (!model.toast && detail?.localSaveState === "error") return persistenceFailureFeedback();
    if (!model.toast || model.toastRoute !== normalizedRoute()) return "";
    const role = model.toastTone === "error" ? "alert" : "status";
    return `<div class="maturity-v24-feedback is-${escapeHtml(model.toastTone)}" data-maturity-toast role="${role}"><strong>${model.toastTone === "error" ? "需要处理" : model.toastTone === "success" ? "操作完成" : "操作提示"}</strong><span>${escapeHtml(model.toast)}</span><button type="button" data-maturity-action="dismiss-feedback" aria-label="关闭提示">×</button></div>`;
  }

  function showToast(message, tone = "info") {
    const normalizedMessage = text(message);
    window.clearTimeout(model.toastTimer);
    model.toast = normalizedMessage;
    model.toastTone = tone;
    model.toastRoute = normalizedRoute();
    render();
    if (tone === "error") return;
    model.toastTimer = window.setTimeout(() => {
      if (model.toast !== normalizedMessage || model.toastRoute !== normalizedRoute()) return;
      model.toast = model.toastRoute = "";
      // A file picker may still own its original input. Replacing the
      // workbench here would detach it from the delegated change listener.
      const toast = model.root?.querySelector?.("[data-maturity-toast]");
      if (toast) toast.outerHTML = renderFeedback();
    }, 2800);
  }

  function actionSelector(actionTarget) {
    const action = text(actionTarget?.dataset?.maturityAction);
    const projectId = text(actionTarget?.dataset?.projectId);
    const templateId = text(actionTarget?.dataset?.templateId);
    const escape = window.CSS?.escape || ((value) => String(value).replaceAll('"', '\\"'));
    return action
      ? `[data-maturity-action="${escape(action)}"]${projectId ? `[data-project-id="${escape(projectId)}"]` : ""}${templateId ? `[data-template-id="${escape(templateId)}"]` : ""}`
      : "";
  }

  function rememberDeleteReturnFocus(actionTarget) {
    model.deleteReturnFocusSelector = actionSelector(actionTarget);
  }

  function rememberHomeOrigin(target) {
    const page = model.root?.querySelector(".maturity-v1-list-page");
    if (!page) return;
    const table = target.closest(".maturity-v1-table-wrap, .maturity-v24-template-table");
    model.homeOrigin = {
      view: model.homeView, selector: actionSelector(target), projectId: target.dataset.projectId,
      tableTop: table?.scrollTop || 0,
      top: page.scrollTop, left: table?.scrollLeft || 0,
    };
  }

  function restoreHomeOrigin() {
    const origin = model.homeOrigin;
    if (!origin || model.createOpen) return;
    model.homeOrigin = null;
    if (origin.view !== model.homeView) return;
    const page = model.root?.querySelector(".maturity-v1-list-page");
    if (!page) return;
    // The shared header is refreshed after the list. Wait for its real trigger.
    window.setTimeout(() => {
      if (model.createOpen || model.root?.querySelector(".maturity-v1-list-page") !== page) return;
      page.scrollTop = origin.top;
      const target = page.querySelector(origin.selector)
        || document.getElementById("maturityNewProjectButton")
        || page.querySelector('button[data-home-view="templates"]');
      const table = target?.closest(".maturity-v1-table-wrap, .maturity-v24-template-table");
      if (table) { table.scrollTop = origin.tableTop; table.scrollLeft = origin.left; }
      target?.focus({ preventScroll: true });
      if (table && target) {
        const bounds = page.getBoundingClientRect();
        const button = target.getBoundingClientRect();
        if (button.top < bounds.top || button.bottom > bounds.bottom)
          target.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    }, 0);
  }

  function restoreDeleteReturnFocus(fallbackSelector) {
    const selector = model.deleteReturnFocusSelector;
    model.deleteReturnFocusSelector = "";
    window.setTimeout(() => {
      const fallback = fallbackSelector === "#maturityNewProjectButton"
        ? document.getElementById("maturityNewProjectButton") : model.root?.querySelector(fallbackSelector);
      ((selector ? model.root?.querySelector(selector) : null) || fallback)?.focus?.();
    }, 0);
  }

  function clearDeleteModalInertBoundary() {
    model.deleteModalInertElements.forEach((element) => { element.inert = false; });
    model.deleteModalInertElements = [];
  }

  function applyDeleteModalInertBoundary(deleteLayer) {
    let activeBranch = deleteLayer;
    while (activeBranch?.parentElement) {
      [...activeBranch.parentElement.children].forEach((sibling) => {
        if (sibling !== activeBranch && !sibling.inert) {
          sibling.inert = true;
          model.deleteModalInertElements.push(sibling);
        }
      });
      activeBranch = activeBranch.parentElement;
      if (activeBranch === document.body) break;
    }
  }

  function closeDeleteConfirmations(fallbackSelector = "#maturityNewProjectButton") {
    model.projectDeleteCandidateId = "";
    model.projectDeleteStep = 0;
    model.templateDeleteCandidateId = "";
    model.templateDeleteStep = 0;
    render();
    restoreDeleteReturnFocus(fallbackSelector);
  }

  function statusTone(status) {
    if (["completed", "reported", "archived"].includes(status)) return "is-good";
    if (status === "score_review") return "is-review";
    if (status === "template_configuring") return "is-warn";
    return "is-active";
  }

  function projectStatusGroup(status) {
    if (["completed", "reported", "archived"].includes(status)) return "completed";
    return "active";
  }

  function projectPrimaryAction(project) {
    if (project?.browserArchive || project?.snapshotMissing) return ["查看原记录", "overview"];
    if (project?.resumePending) return ["核对原版本", "overview"];
    if (fixedOriginal({ project }) && project.status === "scoring") return ["查看评分", "scoring"];
    const actions = {
      draft: ["继续设置", "overview"],
      template_configuring: ["继续配置", "template"],
      scoring: ["继续评分", "scoring"],
      score_review: ["进入复核", "review"],
      completed: ["查看结果", "results"],
      reported: ["查看报告", "report"],
      archived: ["查看快照", "overview"],
    };
    return actions[project?.status] || ["打开项目", "overview"];
  }

  function displayTemplateName(detail) {
    if (detail?.project?.browserArchive || detail?.project?.snapshotMissing) return detail.project.templateName || detail.template?.name || "未记录";
    if (detail?.project?.templateType === "base" || detail?.template?.type === "base") return "SAPD标准模板";
    if (detail?.project?.templateWorkspace) return standardCustomTemplateName(detail?.template?.name || detail?.project?.templateName) || "未命名模板";
    if (detail?.project?.templateType === "custom") return standardProjectTemplateName(detail?.project?.name);
    return standardCustomTemplateName(detail?.project?.templateName || detail?.template?.name || "未选择") || "未命名模板";
  }

  function standardProjectTemplateName(projectName = "") {
    const name = text(projectName).trim();
    if (!name) return "项目模板";
    return `${name}${name.endsWith("项目") ? "" : "项目"}模板`;
  }

  function standardCustomTemplateName(templateName = "") {
    let name = text(templateName).trim();
    if (!name || name === "未选择") return name;
    name = name.replace(/\s*模板\s*副本(?:\s*(\d+))?$/u, (_, index = "") => `副本${index}模板`);
    name = name.replace(/\s*模板\s+(\d+)$/u, "$1模板");
    return name.endsWith("模板") ? name : `${name}模板`;
  }

  function sourceTemplateName(record) {
    if (!record?.sourceTemplateId) return "未记录";
    const source = templateLibraryRecords().find(({ template }) => template.id === record.sourceTemplateId);
    return source ? displayTemplateLibraryName(source) : "原模板不在当前模板列表中";
  }

  function displayTemplateLibraryName(record) {
    if (record?.source === "default" || record?.template?.type === "base") return "SAPD标准模板";
    if (["project", "project-retained"].includes(record?.source)) return standardProjectTemplateName(templateProjectSourceName(record));
    return standardCustomTemplateName(record?.template?.name) || "未命名模板";
  }

  function createDraftIsDirty() {
    return Object.entries(model.createDraft || {}).some(([key, value]) => key !== "templateType" && text(value).trim());
  }

  function emptyCreateDraft() {
    return { name: "", organization: "", industry: "", companySize: "", customerCharacteristics: "", constraints: "", owner: "", plannedStartDate: "", plannedEndDate: "", assessors: "", note: "", templateType: "", templateLibraryId: "" };
  }

  function levelTone(level) {
    return LEVELS.includes(level) ? `is-${level.toLowerCase()}` : "is-unscored";
  }

  function allowedLevelsForItem(item) {
    const configured = list(item?.allowedLevels).map((level) => text(level).toUpperCase()).filter((level) => LEVELS.includes(level));
    if (configured.length) return [...new Set(configured)].sort((left, right) => LEVELS.indexOf(left) - LEVELS.indexOf(right));
    const minimum = LEVELS.includes(text(item?.minimumLevel).toUpperCase()) ? text(item.minimumLevel).toUpperCase() : "L1";
    const maximum = LEVELS.includes(text(item?.maximumLevel).toUpperCase()) ? text(item.maximumLevel).toUpperCase() : "L5";
    const minimumIndex = LEVELS.indexOf(minimum);
    const maximumIndex = LEVELS.indexOf(maximum);
    if (minimumIndex <= maximumIndex) return LEVELS.slice(minimumIndex, maximumIndex + 1);
    return [...LEVELS];
  }

  function allowedLevelLabel(item) {
    const allowed = allowedLevelsForItem(item);
    return allowed.length === LEVELS.length ? "L1—L5" : `${allowed[0]}—${allowed[allowed.length - 1]}`;
  }

  function renderLevelScore(level, score, label = "成熟度指数") {
    const normalizedLevel = text(level).toUpperCase() === "N/A" ? "N/A" : LEVELS.includes(level) ? level : "—";
    const scoreLabel = normalizedLevel === "N/A" ? "不适用" : `${label} / 5.00`;
    const hasScore = score !== null && score !== undefined && text(score).trim() !== "";
    const normalizedScore = hasScore && Number.isFinite(Number(score)) ? Number(score).toFixed(2) : "—";
    return `<span class="maturity-v24-level-score ${levelTone(normalizedLevel)}"><strong>${escapeHtml(normalizedLevel)}</strong><span><b>${escapeHtml(normalizedScore)}</b><small>${escapeHtml(scoreLabel)}</small></span></span>`;
  }

  function percent(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, Math.min(100, number)) : 0;
  }

  function levelOptions(selected, { includeEmpty = false, compact = false, allowedLevels = LEVELS } = {}) {
    const allowed = new Set(allowedLevels);
    return `${includeEmpty ? '<option value="">未设置</option>' : ""}${LEVELS.map(
      (level) => `<option value="${level}"${level === selected ? " selected" : ""}${allowed.has(level) ? "" : " disabled"}>${level}${compact ? "" : ` ${LEVEL_NAMES[level]}`}</option>`,
    ).join("")}`;
  }

  function evidenceOptions(selected) {
    return Object.entries(EVIDENCE_NAMES)
      .map(([value, label]) => `<option value="${value}"${value === selected ? " selected" : ""}>${value} ${escapeHtml(label)}</option>`)
      .join("");
  }

  function renderLoading() {
    return `
      <section class="maturity-v1-page is-loading" aria-label="成熟度评估正在加载">
        <div class="maturity-v1-loading-line"></div>
        <div class="maturity-v1-loading-grid"><span></span><span></span><span></span></div>
        <p>正在读取当前稳定能力字典并生成评估模板...</p>
      </section>
    `;
  }

  function renderError() {
    return `
      <section class="maturity-v1-page maturity-v1-empty" aria-label="成熟度评估加载失败">
        <h3>成熟度评估暂时无法打开</h3>
        <p>${escapeHtml(model.error || "暂时无法读取成熟度评估。")}</p>
        <button class="maturity-v1-button" type="button" data-maturity-action="retry-load">重新读取</button>
      </section>
    `;
  }

  function storageNotice() {
    const local = persistentStore();
    const rehearsal = !local && isolated();
    let legacy = "";
    if (local) {
      try {
        if (STORAGE_KEY in window.localStorage) legacy = "检测到旧版记录，旧项目未迁入";
      } catch { legacy = "无法检查旧版存储"; }
    }
    const mode = local ? "本机工作区" : rehearsal ? "隔离演练" : "兼容模式 · 当前浏览器";
    const desktop = model.workspace?.projectProfile === "delivery" && /Mac/.test(window.navigator?.platform || "");
    const guidance = (local ? "项目、评分和报告保存在本机。" : "旧项目保存在当前浏览器，清除浏览器数据前请先备份。")
      + (desktop ? `请先保存，在应用“系统设置”中${local ? "勾选" : "取消勾选"}“使用兼容模式查看旧项目”，再重新启动应用。`
        : `请先保存并关闭页面，再以${local ? "兼容模式从原浏览器和原地址打开旧项目" : "本机工作区模式重新打开"}。`);
    return `<details class="maturity-storage" data-maturity-storage>
      <summary>${mode} · ${legacy || "保存方式"}</summary>
      <p>${rehearsal ? "此处只保存演练项目，退出演练环境后请重新打开页面。" : guidance + "切换模式不会合并或删除项目。"}</p>
      ${!rehearsal && (!local || legacy) ? `<p>迁入前请先下载旧版副本。核对来源后确认迁入独立的新工作区，原件保持不变。</p>
        <button type="button" class="maturity-v1-button is-secondary" data-maturity-action="backup-browser">下载旧版副本</button>` : ""}
    </details>`;
  }

  function backupBrowserRecord() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return showToast("当前地址未找到旧版记录，请在原浏览器和原地址操作。", "error");
      downloadBlob(raw, "SAPD-成熟度-旧版副本.json", "application/json;charset=utf-8");
    } catch { showToast("无法下载旧版副本，请检查此站点的存储和下载权限。", "error"); }
  }

  function renderProjectList() {
    const projects = projectList();
    if (model.listStatus === "review") model.listStatus = "active";
    const search = text(model.listSearch).toLowerCase();
    const filtered = projects.filter((detail) => {
      const project = detail.project;
      if (model.listStatus !== "all" && projectStatusGroup(project.status) !== model.listStatus) return false;
      if (model.listTemplateType !== "all" && project.templateType !== model.listTemplateType) return false;
      if (model.listOwner !== "all" && project.owner !== model.listOwner) return false;
      if (model.listIndustry !== "all" && project.industry !== model.listIndustry) return false;
      if (!search) return true;
      return [project.name, project.organization, project.industry, project.companySize, displayTemplateName(detail), project.owner].join(" ").toLowerCase().includes(search);
    });
    const owners = [...new Set(projects.map((detail) => text(detail.project.owner).trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));
    const industries = [...new Set(projects.map((detail) => text(detail.project.industry).trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));
    const viewCounts = { active: 0, completed: 0, all: projects.length };
    projects.forEach((detail) => { const group = projectStatusGroup(detail.project.status); if (Object.prototype.hasOwnProperty.call(viewCounts, group)) viewCounts[group] += 1; });
    // The edited project may have moved to a different page after sorting by update time.
    const originId = !model.createOpen && model.homeOrigin?.view === "projects" && model.homeOrigin.projectId;
    const position = originId ? filtered.findIndex(({ project }) => project.id === originId) : -1;
    const page = position >= 0 ? Math.floor(position / model.projectListPageSize) + 1 : model.projectListPage;
    const pagination = paginatedRows(filtered, page, model.projectListPageSize);
    model.projectListPage = pagination.page;
    return `
      <section class="maturity-v1-page maturity-v1-list-page" aria-label="成熟度评估项目列表">
        ${renderFeedback()}
        <div class="maturity-v26-home-grid" data-home-view="${model.homeView}">
          <div class="maturity-home-tools"><nav class="maturity-home-views" aria-label="成熟度管理">
            ${[["projects", "评估项目"], ["templates", "模板与导入"]].map(([id, label]) =>
              `<button type="button" class="${model.homeView === id ? "is-active" : ""}" aria-pressed="${model.homeView === id}" data-maturity-action="set-home-view" data-home-view="${id}">${label}</button>`
            ).join("")}
          </nav>${storageNotice()}</div>
          <section class="maturity-v26-project-hub" aria-label="评估项目管理">
        <header class="maturity-v24-home-heading maturity-v60-project-control-header">
          <div class="maturity-v60-project-heading-copy"><h2>评估项目</h2></div>
          <div class="maturity-v1-filterbar maturity-v60-project-header-filters" aria-label="评估项目筛选">
            <label class="is-search"><span>项目 / 客户</span><input type="search" value="${escapeHtml(model.listSearch)}" placeholder="搜索项目、客户、负责人" autocomplete="off" data-maturity-list-search /></label>
            <label><span>模板</span><select data-maturity-list-filter="templateType">
              <option value="all">全部模板</option>
              <option value="base"${model.listTemplateType === "base" ? " selected" : ""}>SAPD标准模板</option>
              <option value="custom"${model.listTemplateType === "custom" ? " selected" : ""}>自定义模板</option>
            </select></label>
            <label><span>负责人</span><select data-maturity-list-filter="owner"><option value="all">全部负责人</option>${owners.map((value) => `<option value="${escapeHtml(value)}"${model.listOwner === value ? " selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select></label>
            <label><span>行业</span><select data-maturity-list-filter="industry"><option value="all">全部行业</option>${industries.map((value) => `<option value="${escapeHtml(value)}"${model.listIndustry === value ? " selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select></label>
            <button class="maturity-v1-link-button maturity-v2-clear-filters" type="button" data-maturity-action="clear-list-filters">清空筛选</button>
          </div>
        </header>
        <div class="maturity-v2-list-views" role="tablist" aria-label="项目状态视图">
          ${[["active", "进行中"], ["completed", "已完成"], ["all", "全部"]].map(([value, label]) => `<button class="${model.listStatus === value ? "is-active" : ""}" type="button" role="tab" aria-label="${label}，${viewCounts[value]} 项" aria-selected="${model.listStatus === value}" data-maturity-action="set-list-view" data-list-view="${value}">${label}<span aria-hidden="true">${viewCounts[value]}</span></button>`).join("")}
        </div>
        <div class="maturity-v1-project-layout">
          <section class="maturity-v1-table-wrap" aria-label="评估项目表">
            <table class="maturity-v1-table maturity-v1-project-table maturity-v28-project-table">
              <thead><tr><th>项目 / 客户</th><th>状态</th><th>采用模板</th><th>完成度</th><th>操作</th></tr></thead>
              <tbody>
                ${filtered.length ? pagination.rows.map((detail) => {
                  const project = detail.project;
                  const summary = summaryOf(detail);
                  const completedItems = Math.max(0, Number(summary.applicableItemCount || 0) - Number(summary.notScoredCount || 0));
                  const totalItems = Number(summary.applicableItemCount ?? (archivedOriginal(detail) ? list(detail.scoreEntries).length : activeTemplateData(detail.template).scoreItems.length));
                  const expanded = model.expandedProjectId === project.id;
                  const original = project.browserArchive || project.snapshotMissing;
                  const example = !original && fixedOriginal(detail);
                  const readOnlyLabel = original ? "只读原件" : example ? "只读示例" : "";
                  const [primaryLabel, primaryTab] = projectPrimaryAction(project);
                  return `<tr class="maturity-v2-project-row maturity-v28-project-row ${expanded ? "is-expanded" : ""}" data-maturity-action="toggle-project-preview" data-project-id="${escapeHtml(project.id)}" tabindex="0" aria-label="${escapeHtml(project.name || "未命名项目")}，${escapeHtml(project.organization || "客户未填写")}，展开项目摘要" aria-expanded="${expanded}">
                    <td><div class="maturity-v54-project-identity"><strong class="notranslate" translate="no" data-maturity-literal="project-name">${escapeHtml(project.name || "未命名项目")}</strong><small class="notranslate" translate="no" data-maturity-literal="organization">${escapeHtml(project.organization || "客户未填写")}</small></div></td>
                    <td><span class="maturity-v1-status ${statusTone(project.status)}">${escapeHtml(PROJECT_STATUS_NAMES[project.status] || project.status)}</span>${readOnlyLabel ? `<small class="r3-example">${readOnlyLabel}</small>` : ""}</td>
                    <td><strong>${escapeHtml(displayTemplateName(detail))}</strong><span class="maturity-v2-template-kind">${project.templateType === "custom" ? "自定义" : project.templateType === "base" ? "固定" : "待选择"}</span></td>
                    <td>${original && !detail.result?.summary ? "—" : `<div class="maturity-v28-completion"><span class="maturity-v1-progress"><i style="width:${percent(summary.completionRate)}%"></i></span><strong>${percent(summary.completionRate).toFixed(0)}%</strong><small>${completedItems} / ${totalItems || "-"}</small></div>`}</td>
                    <td><div class="maturity-v53-project-row-actions"><button class="maturity-v1-button maturity-v2-row-primary" type="button" data-maturity-action="open-project-tab" data-project-id="${escapeHtml(project.id)}" data-project-tab="${escapeHtml(primaryTab)}">${escapeHtml(primaryLabel)}<span aria-hidden="true">›</span></button>${readOnlyLabel ? "" : `<button class="maturity-v1-button maturity-v53-project-delete" type="button" data-maturity-action="request-project-delete" data-project-id="${escapeHtml(project.id)}" ${immutable(detail) ? "disabled" : ""}>删除</button>`}</div></td>
                  </tr>${expanded ? `<tr class="maturity-v2-project-preview maturity-v28-project-preview"><td colspan="5"><div><dl><div><dt>项目负责人</dt><dd class="maturity-v28-literal-value notranslate" translate="no" data-maturity-literal="project-owner" data-value="${escapeHtml(project.owner || "未填写")}" aria-label="${escapeHtml(project.owner || "未填写")}"></dd></div><div><dt>评估人员</dt><dd class="maturity-v28-literal-value notranslate" translate="no" data-maturity-literal="assessors" data-value="${escapeHtml(list(project.assessors).join("、") || "未填写")}" aria-label="${escapeHtml(list(project.assessors).join("、") || "未填写")}"></dd></div><div><dt>阻塞项</dt><dd>${Number(summary.reviewPendingCount || 0)}</dd></div><div><dt>不适用项</dt><dd>${Number(summary.notApplicableCount || 0)}</dd></div><div><dt>最近更新</dt><dd>${escapeHtml(project.updatedAt || "-")}</dd></div></dl></div></td></tr>` : ""}`;
                }).join("") : `<tr><td colspan="5"><div class="maturity-v1-table-empty"><strong>${projects.length ? "当前筛选下没有评估项目" : "从企业组织项目开始"}</strong><span>${projects.length ? "调整筛选条件，或清空筛选后继续。" : "点击页面右上角的“新建评估项目”，再选择标准或自定义模板。"}</span>${projects.length ? `<button class="maturity-v1-button is-primary" type="button" data-maturity-action="clear-list-filters">清空筛选</button>` : ""}</div></td></tr>`}
              </tbody>
            </table>
          </section>
        </div>
        ${renderWorkspacePagination("projects", pagination)}
          </section>
          ${renderTemplateManager()}
        </div>
        ${renderCreateWizard()}
        ${renderProjectDeleteConfirmation()}
        ${renderTemplateDeleteConfirmation()}
      </section>
    `;
  }

  function renderCompactCategoryBars(rows) {
    if (!list(rows).length) return `<div class="maturity-v1-empty-inline">完成评分后显示分类结果。</div>`;
    return `<div class="maturity-v1-mini-bars">${list(rows).map((row) => `<div><span title="${escapeHtml(row.name)}">${escapeHtml(row.code || row.name)}</span><i><b style="width:${percent(Number(row.currentIndex || 0) * 20)}%"></b></i><strong>${row.currentIndex ?? "-"}</strong></div>`).join("")}</div>`;
  }

  function renderCreateWizard() {
    if (!model.createOpen) return "";
    const draft = model.createDraft;
    const stepLabels = ["客户与项目", "选择模板", "确认创建"];
    const error = (field) => model.createErrors?.[field] ? `<small id="maturityCreateError-${field}" class="maturity-v2-field-error">${escapeHtml(model.createErrors[field])}</small>` : "";
    const fieldAttrs = (field) => `data-create-field="${field}"${model.createErrors?.[field] ? ` aria-invalid="true" aria-describedby="maturityCreateError-${field}"` : ""}`;
    const baseStats = templateStats(model.workspace?.template || {});
    const libraryRecords = templateLibraryRecords();
    const reusableTemplates = libraryRecords.filter((item) => item.template.type === "custom" && (!isolated() || sourceFor(item.template.id)));
    const selectedLibraryRecord = libraryRecords.find((item) => item.template.id === draft.templateLibraryId);
    const selectedLibraryDisplayName = selectedLibraryRecord ? displayTemplateLibraryName(selectedLibraryRecord) : "来源已失效，请重选";
    const selectedStats = selectedLibraryRecord ? templateStats(selectedLibraryRecord.template) : {};
    const canUseDirectly = selectedLibraryRecord?.template?.status === "validated" || selectedLibraryRecord?.template?.type === "base";
    return `
      <div class="maturity-v1-modal-backdrop maturity-v2-create-layer" data-maturity-create-layer data-shell-workflow-overlay="maturity-project-create">
        <button class="maturity-v2-create-scrim" type="button" data-maturity-action="close-create" aria-label="关闭新建评估项目浮层"></button>
        <aside class="maturity-v1-modal maturity-v2-create-workspace" data-shell-overlay-surface="maturity-project-create" role="dialog" aria-modal="true" aria-labelledby="maturityCreateTitle">
          <header><div><span>第 ${model.createStep} / 3 步</span><h3 id="maturityCreateTitle">${model.createDraftProjectId ? "继续设置评估项目" : "新建评估项目"}</h3></div><button class="maturity-v1-icon-button" type="button" data-maturity-action="close-create" aria-label="关闭浮层">×</button></header>
          <ol class="maturity-v1-stepper">${stepLabels.map((label, index) => `<li class="${index + 1 === model.createStep ? "is-active" : index + 1 < model.createStep ? "is-done" : ""}"${index + 1 === model.createStep ? ' aria-current="step"' : ""}><span>${index + 1}</span><strong>${escapeHtml(label)}</strong></li>`).join("")}</ol>
          <div class="maturity-v1-modal-body" data-maturity-create-scroll>
            ${conflictFeedback(model.details[model.createDraftProjectId])}${error("pending")}
            ${model.createStep === 1 ? `
              <div class="maturity-v1-form-grid">
                <label><span>项目名称 *</span><input id="maturityCreateName" class="maturity-v2-literal notranslate" translate="no" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-maturity-literal-input="project-name" ${fieldAttrs("name")} value="${escapeHtml(draft.name)}" placeholder="例如：某集团网络安全成熟度评估" />${error("name")}</label>
                <label><span>客户企业组织 *</span><input id="maturityCreateOrganization" class="maturity-v2-literal notranslate" translate="no" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-maturity-literal-input="organization" ${fieldAttrs("organization")} value="${escapeHtml(draft.organization)}" />${error("organization")}</label>
                <label><span>客户所属行业 *</span><input id="maturityCreateIndustry" ${fieldAttrs("industry")} value="${escapeHtml(draft.industry)}" placeholder="例如：制造业、金融、能源" />${error("industry")}</label>
                <label><span>企业规模 *</span><select id="maturityCreateCompanySize" ${fieldAttrs("companySize")}><option value="">请选择</option>${["大型企业", "中型企业", "小型企业"].map((value) => `<option value="${value}"${draft.companySize === value ? " selected" : ""}>${value}</option>`).join("")}</select>${error("companySize")}</label>
                <label class="is-wide"><span>客户特点</span><textarea id="maturityCreateCharacteristics" ${fieldAttrs("customerCharacteristics")} rows="3" placeholder="业务、信息化、安全环境或监管特点">${escapeHtml(draft.customerCharacteristics)}</textarea></label>
                <label class="is-wide"><span>客户偏好与约束</span><textarea id="maturityCreateConstraints" ${fieldAttrs("constraints")} rows="3" placeholder="预算、周期、风险偏好等，仅影响目标和路线图">${escapeHtml(draft.constraints)}</textarea></label>
                <label><span>项目负责人 *</span><input id="maturityCreateOwner" class="maturity-v2-literal notranslate" translate="no" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-maturity-literal-input="project-owner" ${fieldAttrs("owner")} value="${escapeHtml(draft.owner)}" />${error("owner")}</label>
                <div class="maturity-v2-date-pair"><label><span>计划开始时间</span><input id="maturityCreateStartDate" ${fieldAttrs("plannedStartDate")} type="date" value="${escapeHtml(draft.plannedStartDate)}" /></label><label><span>计划结束时间</span><input id="maturityCreateEndDate" ${fieldAttrs("plannedEndDate")} type="date" value="${escapeHtml(draft.plannedEndDate)}" /></label></div>
                <label><span>评估人员</span><input id="maturityCreateAssessors" class="maturity-v2-literal notranslate" translate="no" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-maturity-literal-input="assessors" ${fieldAttrs("assessors")} value="${escapeHtml(draft.assessors)}" placeholder="多人用顿号分隔" /></label>
                <label class="is-wide"><span>备注</span><textarea id="maturityCreateNote" ${fieldAttrs("note")} rows="2">${escapeHtml(draft.note)}</textarea></label>
              </div>
            ` : ""}
            ${model.createStep === 2 ? `
              <div class="maturity-v1-template-choice" role="radiogroup" aria-label="评估模板类型">
                <button class="${draft.templateType === "base" ? "is-selected" : ""}" type="button" data-maturity-action="choose-template" data-template-type="base" role="radio" aria-checked="${draft.templateType === "base"}">
                  <div><strong>SAPD标准模板</strong><span class="maturity-v2-readonly-badge">只读结构</span></div><span>按知识快照中的真实关注点、作用域与服务关系生成评估点。</span><small>V2.1 · ${baseStats.topCategories} 个能力 L0 / ${baseStats.domains} 个能力 L1 / ${baseStats.capabilities} 个能力 L2 / ${baseStats.focuses} 个关注点 / ${baseStats.scoreItems} 个评估点</small>
                </button>
                <button class="${draft.templateType === "custom" ? "is-selected" : ""}" type="button" data-maturity-action="choose-template" data-template-type="custom" role="radio" aria-checked="${draft.templateType === "custom"}">
                  <div><strong>自定义模板</strong><span class="maturity-v2-template-kind">创建项目副本</span></div><span>沿用已校验的自定义版本，或复制来源后调整本次范围。</span><small>修改只写入新项目副本，不会覆盖标准模板或已保存的来源模板。</small>
                </button>
              </div>
              ${draft.templateType === "custom" ? `<section class="maturity-v52-template-source-picker" aria-label="选择自定义模板来源"><label><span>来源模板</span><select data-create-template-library-id aria-describedby="maturityCustomTemplateSourceHint"><option value="${escapeHtml(model.workspace?.template?.id || "")}"${draft.templateLibraryId === model.workspace?.template?.id ? " selected" : ""}>SAPD标准模板</option>${reusableTemplates.map((item) => `<option value="${escapeHtml(item.template.id)}"${draft.templateLibraryId === item.template.id ? " selected" : ""}>${escapeHtml(displayTemplateLibraryName(item))} · ${item.template.status === "validated" ? "已校验" : "草稿"} · ${escapeHtml(templateLibrarySourceLabel(item))}</option>`).join("")}</select></label><div id="maturityCustomTemplateSourceHint"><strong>${escapeHtml(selectedLibraryDisplayName)}</strong><span>${escapeHtml(selectedLibraryRecord ? templateLibrarySourceLabel(selectedLibraryRecord) : "系统内置")} · 本次评估不会更改原模板。</span></div></section>` : ""}
              ${isolated() && draft.templateType === "custom" ? `<div class="maturity-v1-toolbar">
                <button type="button" class="maturity-v1-button ${draft.intent === "direct" ? "is-primary" : "is-secondary"}" data-maturity-action="choose-intent" data-intent="direct" ${!canUseDirectly || selectedLibraryRecord?.template.type === "base" ? "disabled" : ""}>按此版本评估</button>
                <button type="button" class="maturity-v1-button ${draft.intent === "adjust" ? "is-primary" : "is-secondary"}" data-maturity-action="choose-intent" data-intent="adjust">复制后调整 · 仅本项目</button>
                <button type="button" class="maturity-v1-button is-secondary" data-maturity-action="standalone-from-wizard">存为独立模板</button>
              </div>` : ""}
              ${error("templateType")}
            ` : ""}
            ${model.createStep === 3 ? `
              ${isolated() ? `<p class="maturity-v1-validation">${escapeHtml(selectedLibraryDisplayName)} · ${escapeHtml(selectedLibraryRecord?.template.version || "版本待核")} · ${selectedStats.capabilities || 0} 个能力 · ${selectedStats.focuses || 0} 个关注点 · ${selectedStats.scoreItems || 0} 个评估点 · ${draft.intent === "adjust" ? "复制后调整，校验后评分" : "按此版本开始空白评分"}</p>` : ""}
              <div class="maturity-v1-confirm-grid">
                <section><div class="maturity-v2-confirm-heading"><strong>客户与项目</strong><button type="button" data-maturity-action="create-edit-step" data-step="1">修改</button></div><dl><div><dt>项目</dt><dd class="notranslate" translate="no" data-maturity-literal="project-name">${escapeHtml(draft.name)}</dd></div><div><dt>客户企业组织</dt><dd class="notranslate" translate="no" data-maturity-literal="organization">${escapeHtml(draft.organization)}</dd></div><div><dt>所属行业 / 规模</dt><dd>${escapeHtml(draft.industry)} / ${escapeHtml(draft.companySize)}</dd></div><div><dt>项目负责人</dt><dd class="notranslate" translate="no" data-maturity-literal="project-owner">${escapeHtml(draft.owner)}</dd></div><div><dt>评估对象</dt><dd>企业组织</dd></div></dl></section>
                <section><div class="maturity-v2-confirm-heading"><strong>评估模板</strong><button type="button" data-maturity-action="create-edit-step" data-step="2">修改</button></div><div class="maturity-v1-confirm-template"><span>模板</span><strong>${draft.templateType === "custom" ? escapeHtml(standardProjectTemplateName(draft.name)) : "SAPD标准模板"}</strong><p>${draft.templateType === "custom" ? `将从“${escapeHtml(selectedLibraryDisplayName)}”创建项目专属模板；来源原件保持不变。` : "固定模板结构只读；作用域和服务均来自字典真实映射。"}</p></div></section>
              </div>
            ` : ""}
          </div>
          <footer>
            <button class="maturity-v1-button is-secondary" type="button" data-maturity-action="${model.createStep === 1 ? "close-create" : "create-back"}">${model.createStep === 1 ? "取消" : "返回"}</button>
            <button class="maturity-v1-button is-secondary" type="button" data-maturity-action="save-create-draft">保存建项草稿</button>
            <button class="maturity-v1-button is-primary" type="button" data-maturity-action="${model.createStep === 3 ? "create-project" : "create-next"}" ${model.createStep === 2 && !draft.templateType ? "disabled" : ""}>${model.createStep === 1 ? "下一步：选择模板" : model.createStep === 2 ? "下一步：确认信息" : isolated() && draft.intent === "direct" ? "确认并开始评分" : draft.templateType === "custom" ? "创建并进入评估模板" : "创建并进入评分执行"}</button>
          </footer>
        </aside>
      </div>
    `;
  }

  function renderProject(detail) {
    const project = detail.project;
    const summary = summaryOf(detail);
    const tabs = project.templateWorkspace
      ? [["template", "评估模板"]]
      : [
          ["overview", "项目概览"],
          ["template", "评估模板"],
          ["scoring", "评分执行"],
          ["review", "评分检查"],
          ["results", "评估结果"],
          ["report", "评估报告"],
        ];
    const reportMode = ["report", "report-v2"].includes(model.activeTab);
    const formalReady = formalAssessmentReady(detail);
    return `
      <section class="maturity-v1-page maturity-v1-project-page ${project.templateWorkspace || model.activeTab === "template" ? "is-template-workspace" : ""}" aria-label="${project.templateWorkspace ? "评估模板设计工作区" : "成熟度评估项目"}">
        <div class="maturity-v6-project-sticky-header" aria-label="当前项目与项目步骤">
          <div class="maturity-v21-project-tab-row">
            <nav class="maturity-v1-tabs" aria-label="${project.templateWorkspace ? "评估模板工作区" : "成熟度评估项目步骤"}">
              ${tabs.map(([id, label]) => {
                const blocked = (FORMAL_RESULT_TAB_IDS.has(id) && !formalReady)
                  || (project.status === "template_configuring" && !["overview", "template"].includes(id));
                const active = model.activeTab === id || (id === "report" && reportMode);
                return `<button class="${active ? "is-active" : ""}" type="button" data-maturity-tab="${id}" aria-pressed="${active}" ${blocked ? 'disabled aria-disabled="true" title="完成全部适用评估点并正式完成评估后开放"' : ""}><span>${escapeHtml(label)}</span>${id === "scoring" && summary.notScoredCount ? `<b>${summary.notScoredCount}</b>` : ""}</button>`;
              }).join("")}
            </nav>
            ${["report", "report-v2"].includes(model.activeTab) ? "" : renderProjectObjectSearch(detail)}
          </div>
          ${model.projectInfoEditId === project.id ? "" : conflictFeedback(detail)}
        </div>
        ${detail.revisionConflict ? "" : renderFeedback()}
        <div class="maturity-v1-project-body">
          ${reportMode && formalReady && !project.templateWorkspace ? `<nav class="maturity-report-modes" aria-label="报告类型">
            ${[["report", "客户报告"], ["report-v2", "报告 V2 · 研判稿"]].map(([id, label]) =>
              `<button type="button" class="${model.activeTab === id ? "is-active" : ""}" aria-pressed="${model.activeTab === id}" data-maturity-report-mode="${id}">${label}</button>`
            ).join("")}
          </nav>` : ""}
          ${renderProjectTab(detail)}
        </div>
      </section>
    `;
  }

  function renderProjectTab(detail) {
    if (model.activeTab === "template") return renderTemplateTab(detail);
    if (model.activeTab === "scoring") return renderScoringTab(detail);
    if (model.activeTab === "review") return renderReviewTab(detail);
    if (model.activeTab === "results") return renderResultsTab(detail);
    if (model.activeTab === "report") return renderReportTab(detail);
    if (model.activeTab === "report-v2") return renderReportV2Tab(detail);
    return renderOverviewTab(detail);
  }

  function renderFormalAssessmentBlocked(title) {
    return `<section class="maturity-v21-results-blocked sapd-stat-vibrancy" aria-label="正式评估内容尚不可用"><span>正式内容尚未开放</span><h2>${escapeHtml(title)}</h2><p>请先完成全部适用评估点，并在评分检查中正式完成评估。未完成项目不会输出成熟度结果或评估报告。</p><div><button class="maturity-v1-button is-primary" type="button" data-maturity-action="open-review-tab">前往评分检查</button></div></section>`;
  }

  function renderUnlockConfirmation(detail) {
    if (model.unlockConfirmProjectId !== detail?.project?.id) return "";
    return `<div class="maturity-v1-modal-backdrop maturity-v32-unlock-layer" data-maturity-unlock-layer>
      <aside class="maturity-v1-modal maturity-v32-unlock-modal" role="dialog" aria-modal="true" aria-labelledby="maturityUnlockTitle">
        <header><div><span>修改评估分数</span><h3 id="maturityUnlockTitle">确认解锁当前项目？</h3></div></header>
        <div class="maturity-v32-unlock-body"><p>解锁后，现有评分会完整保留并恢复编辑；项目回到“评分检查中”阶段，当前正式评估报告将失效。</p><ul><li>评分执行页恢复可编辑</li><li>评分检查页“完成评估”恢复可用</li><li>再次完成评估后重新锁定结果</li></ul></div>
        <footer><button class="maturity-v1-button is-secondary" type="button" data-maturity-action="cancel-score-unlock">取消</button><button class="maturity-v1-button is-primary" type="button" data-maturity-action="confirm-score-unlock">确认解锁</button></footer>
      </aside>
    </div>`;
  }

  function renderReportDownloadConfirmation(detail) {
    if (model.reportDownloadProjectId !== detail?.project?.id) return "";
    const exportReady = reportExportReady(detail.report);
    return `<div class="maturity-v1-modal-backdrop maturity-v33-report-download-layer" data-maturity-report-download-layer>
      <aside class="maturity-v1-modal maturity-v33-report-download-modal" role="dialog" aria-modal="true" aria-labelledby="maturityReportDownloadTitle">
        <header><div><span>下载评估报告</span><h3 id="maturityReportDownloadTitle">确认报告格式</h3></div></header>
        <div class="maturity-v33-report-download-body">
          <p>${exportReady ? "请选择本次下载格式。文件内容来自当前已生成的完整评估报告。" : "当前没有已核实的正式版。请到评估报告页核对文字和文件。"}</p>
          <div role="radiogroup" aria-label="评估报告下载格式">
            <label class="${model.reportDownloadFormat === "html" ? "is-selected" : ""}"><input type="radio" name="maturity-report-download-format" value="html" data-maturity-report-download-format ${model.reportDownloadFormat === "html" ? "checked" : ""} /><span><strong>HTML</strong><small>适合管理层汇报、浏览器阅读与打印</small></span></label>
            <label class="${model.reportDownloadFormat === "markdown" ? "is-selected" : ""}"><input type="radio" name="maturity-report-download-format" value="markdown" data-maturity-report-download-format ${model.reportDownloadFormat === "markdown" ? "checked" : ""} /><span><strong>Markdown</strong><small>适合内容归档、知识库维护与二次编辑</small></span></label>
          </div>
        </div>
        <footer><button class="maturity-v1-button is-secondary" type="button" data-maturity-action="cancel-overview-report-download">取消</button><button class="maturity-v1-button is-primary" type="button" data-maturity-action="confirm-overview-report-download">确认并下载</button></footer>
      </aside>
    </div>`;
  }

  function renderProjectInfoEditor(detail) {
    if (model.projectInfoEditId !== detail?.project?.id) return "";
    const draft = model.projectInfoDraft || {};
    const saving = model.savingProjectInfo === draft;
    const error = (field) => model.projectInfoErrors?.[field] ? `<small id="maturityProjectInfoError-${field}" class="maturity-v2-field-error">${escapeHtml(model.projectInfoErrors[field])}</small>` : "";
    const fieldAttrs = (field) => `data-project-info-field="${field}"${saving ? " disabled" : ""}${model.projectInfoErrors?.[field] ? ` aria-invalid="true" aria-describedby="maturityProjectInfoError-${field}"` : ""}`;
    return `<div class="maturity-v1-modal-backdrop maturity-v2-create-layer maturity-v37-project-edit-layer" data-maturity-project-info-layer data-shell-workflow-overlay="maturity-project-info-edit">
      <button class="maturity-v2-create-scrim" type="button" data-maturity-action="cancel-project-info-edit" aria-label="关闭项目信息编辑浮层"></button>
      <aside class="maturity-v1-modal maturity-v2-create-workspace maturity-v37-project-edit-workspace" data-shell-overlay-surface="maturity-project-info-edit" role="dialog" aria-modal="true" aria-labelledby="maturityProjectInfoEditTitle">
        <header><div><span>项目基本信息</span><h3 id="maturityProjectInfoEditTitle">编辑项目信息</h3></div><button class="maturity-v1-icon-button" type="button" data-maturity-action="cancel-project-info-edit" aria-label="关闭浮层">×</button></header>
        <div class="maturity-v1-modal-body">
          ${conflictFeedback(detail)}${error("pending")}
          <div class="maturity-v1-form-grid">
            <label><span>项目名称 *</span><input id="maturityProjectInfoName" class="maturity-v2-literal notranslate" translate="no" autocomplete="off" ${fieldAttrs("name")} value="${escapeHtml(draft.name)}" />${error("name")}</label>
            <label><span>客户企业组织 *</span><input id="maturityProjectInfoOrganization" class="maturity-v2-literal notranslate" translate="no" autocomplete="off" ${fieldAttrs("organization")} value="${escapeHtml(draft.organization)}" />${error("organization")}</label>
            <label><span>客户所属行业 *</span><input id="maturityProjectInfoIndustry" ${fieldAttrs("industry")} value="${escapeHtml(draft.industry)}" />${error("industry")}</label>
            <label><span>企业规模 *</span><select id="maturityProjectInfoCompanySize" ${fieldAttrs("companySize")}><option value="">请选择</option>${["大型企业", "中型企业", "小型企业"].map((value) => `<option value="${value}"${draft.companySize === value ? " selected" : ""}>${value}</option>`).join("")}</select>${error("companySize")}</label>
            <label class="is-wide"><span>客户特点</span><textarea id="maturityProjectInfoCharacteristics" rows="3" ${fieldAttrs("customerCharacteristics")}>${escapeHtml(draft.customerCharacteristics)}</textarea></label>
            <label class="is-wide"><span>客户偏好与约束</span><textarea id="maturityProjectInfoConstraints" rows="3" ${fieldAttrs("constraints")}>${escapeHtml(draft.constraints)}</textarea></label>
            <label><span>项目负责人 *</span><input id="maturityProjectInfoOwner" class="maturity-v2-literal notranslate" translate="no" autocomplete="off" ${fieldAttrs("owner")} value="${escapeHtml(draft.owner)}" />${error("owner")}</label>
            <div class="maturity-v2-date-pair"><label><span>计划开始时间</span><input id="maturityProjectInfoStartDate" type="date" ${fieldAttrs("plannedStartDate")} value="${escapeHtml(draft.plannedStartDate)}" /></label><label><span>计划结束时间</span><input id="maturityProjectInfoEndDate" type="date" ${fieldAttrs("plannedEndDate")} value="${escapeHtml(draft.plannedEndDate)}" />${error("plannedEndDate")}</label></div>
            <label><span>评估人员</span><input id="maturityProjectInfoAssessors" class="maturity-v2-literal notranslate" translate="no" autocomplete="off" ${fieldAttrs("assessors")} value="${escapeHtml(draft.assessors)}" placeholder="多人用顿号分隔" /></label>
            <label class="is-wide"><span>备注</span><textarea id="maturityProjectInfoNote" rows="2" ${fieldAttrs("note")}>${escapeHtml(draft.note)}</textarea></label>
          </div>
        </div>
        <footer><button class="maturity-v1-button is-secondary" type="button" data-maturity-action="cancel-project-info-edit">取消</button><button class="maturity-v1-button is-primary" type="button" data-maturity-action="save-project-info" ${saving ? "disabled" : ""}>${saving ? "正在核对原快照…" : "保存修改"}</button></footer>
      </aside>
    </div>`;
  }

  function renderLifecycle(detail) {
    if (!isolated()) return "";
    const p = detail.project;
    const history = list(detail.reportHistory).map((job) => `<button class="maturity-v1-button is-secondary" type="button" data-maturity-action="history" data-artifact-id="${escapeHtml(job.artifactId)}">历史第 ${job.edition} 版 · ${escapeHtml(job.createdAt.slice(0, 10))}</button>`).join("");
    const comparison = detail.comparison;
    const alternatives = canScore(detail) && !hasAssessmentInput(detail) && !p.temporaryTrial
      ? templateLibraryRecords().filter(({ template }) => template.id !== p.templateId && sourceFor(template.id)
        && (template.type === "base" || template.status === "validated")) : [];
    return `<section class="maturity-v43-lifecycle"><div class="maturity-v1-toolbar">
      ${p.fixedExample ? '<button class="maturity-v1-button is-primary" type="button" data-maturity-action="trial">创建临时试用副本</button><span>固定示例只读</span>' : ""}
      ${p.temporaryTrial ? '<strong>临时试用，不计入项目统计。</strong><button type="button" class="maturity-v1-button is-secondary" data-maturity-action="leave-trial">退出并丢弃试用</button>' : ""}
      ${alternatives.length ? `<select data-replace-source aria-label="新评估模板"><option value="">选择其他有效模板</option>${alternatives.map(({ template }) => `<option value="${escapeHtml(template.id)}">${escapeHtml(template.name)} · ${template.scoreItems.length} 点</option>`).join("")}</select>
      <button type="button" class="maturity-v1-button is-secondary" data-maturity-action="replace-empty">更换空白评估模板</button>` : ""}
      ${LOCKED_ASSESSMENT_STATUSES.has(p.status) && !p.temporaryTrial && !p.fixedExample ? '<button class="maturity-v1-button is-secondary" type="button" data-maturity-action="reassess">发起复评</button>' : ""}
      ${p.status === "reported" ? '<button class="maturity-v1-button is-secondary" type="button" data-maturity-action="archive">归档项目</button>' : ""}
      ${!immutable(detail) && !p.temporaryTrial && LOCKED_ASSESSMENT_STATUSES.has(p.status) && (!detail.report || detail.reportNarrativeDirty) ? '<button class="maturity-v1-button is-secondary" type="button" data-maturity-tab="report">核对报告及待补文字</button>' : ""}
      ${history}
    </div>${detail.reportDiagnostic ? `<p role="alert">${escapeHtml(detail.reportDiagnostic)}</p>` : ""}
    ${list(detail.reportPending).length ? "<p>正式报告待恢复，请在评估报告页核对并重试。</p>" : ""}
    ${comparison ? `<details><summary>与前次评估比较 · ${escapeHtml(comparison.label)}${comparison.difference == null ? "" : " · 当前指数变化 " + comparison.difference}</summary>
       ${[["前次", comparison.previousScope], ["本次", comparison.currentScope]].map(([label, scope]) =>
         scope ? `<p>${label}共 ${scope.total} 个评估点，适用 ${scope.applicable} 个，不适用 ${scope.notApplicable} 个。</p>` : "").join("")}
       <p>${escapeHtml(comparison.reason || "仅显示可核对的同口径差异。")}</p>
       ${list(comparison.rows).map((row) => `<p>${escapeHtml(row.name)} · ${row.eligible ? "当前指数变化 " + row.difference + "，前次目标 " + row.previousTarget + "，本次目标 " + row.target : escapeHtml(row.reason)}</p>`).join("")}</details>` : ""}
    </section>`;
  }

  function renderLegacyAssessment(detail) {
    const { project, continuation, continuationError, checkingOriginal } = detail;
    const action = (id, label, primary = false) =>
      `<button type="button" class="maturity-v1-button ${primary ? "is-primary" : "is-secondary"}" data-maturity-action="${id}" ${checkingOriginal ? "disabled" : ""}>${escapeHtml(label)}</button>`;
    const navigation = action("exit-legacy", "返回项目列表") + action("download-legacy", "导出原记录");
    let body = "";
    if (continuation) {
      const entries = new Map(list(detail.scoreEntries).map((row) => [row.scoreItemId, row]));
      const showLevels = (values) => DIMENSIONS.map(([key, name]) => name + " " + (values?.[key] || "未填")).join(" · ");
      const rows = list(continuation.rows).map((row) => {
        const entry = entries.get(row.id) || {};
        const notes = [entry.note, entry.naReason, entry.evidenceSummary, ...Object.values(entry.dimensionNotes || {}),
          ...Object.values(entry.targetDimensionNotes || {})].filter(Boolean).join(" · ");
        return `<details><summary>第 ${row.ordinal} 项 · ${escapeHtml(row.path)} · ${!row.applicable ? "不适用" : row.complete ? "已完成" : "待核对"}</summary>
          <p>判据 ${escapeHtml(row.criterion)} · 权重 ${escapeHtml(row.weight)}</p>
          <p>当前　${escapeHtml(showLevels(entry.elements))}</p><p>目标　${escapeHtml(showLevels(entry.targetElements))}</p>
          ${notes ? `<p>已填说明与证据　${escapeHtml(notes)}</p>` : ""}</details>`;
      }).join("");
      const next = continuation.nextItem;
      body = `<h3 tabindex="-1" data-legacy-result>结构差异 ${continuation.differences} 项 · 已完成 ${continuation.completed} / ${continuation.total} · 实际写入 0</h3>
        <p>已核对原修订 ${continuation.originalRevision} 的路径、映射、作用域、权重、判据和算法。可逐项展开查看已填内容。</p>
        <div class="maturity-v43-differences" tabindex="0" aria-label="原评估逐项核对">${rows}</div>
        <p>确认后从本次修订起绑定原版本，保留原分、说明和历史。未完成或不合法的评分仍需处理。</p>
        <div class="maturity-v1-toolbar">${action("cancel-legacy", "取消")}
          ${action("confirm-legacy", (project.status === "template_configuring" ? "校验并保存，" : "确认并") +
            (next ? "继续第 " + next.ordinal + " 项" : "进入评分检查"), true)}</div>`;
    } else {
      body = `<p>此项目尚无可核对的评估绑定。将使用原录入时的快照与当前保存的记录逐项比对，保留已有输入。</p>
        <div class="maturity-v1-toolbar">${action("check-legacy", checkingOriginal ? "正在核对…" : "核对原版本并续评", true)}</div>`;
    }
    return `<section class="maturity-v1-page maturity-v43-resume" aria-label="核对原版本并续评"><article>
      <header><h2>${escapeHtml(project.name)}</h2><div class="maturity-v1-toolbar">${navigation}</div></header>
      <p>${escapeHtml(project.organization)} · ${escapeHtml(project.templateName)} · 修订 ${project.revision} · 只读</p>
      ${renderFeedback()}${continuationError || project.snapshotMissing ? `<p role="alert">${escapeHtml(continuationError || "原快照缺失，请先找回原始依据。")}</p>` : ""}
      ${body}</article></section>`;
  }

  function reportBelongsToProject(project, report) {
    const ids = [report?.reportModel?.project?.id, report?.persistence?.projectId].filter(Boolean);
    const version = report?.reportModel?.resultVersion?.templateSnapshotId;
    return ids.length > 0 && ids.every((id) => id === project.id)
      && (!version || !project.templateSnapshotId || version === project.templateSnapshotId);
  }

  function originalReportSelector(detail) {
    const receipt = detail.report?.persistence;
    const history = list(detail.project.changeHistory).slice().reverse().find((row) => row.reportArtifactId || row.reportId);
    if (detail.report?.id || receipt?.artifactId) return { reportId: detail.report.id || receipt.reportId, artifactId: receipt?.artifactId };
    return { reportId: history?.reportId, artifactId: history?.reportArtifactId };
  }

  function originalReportActions(detail) {
    const local = reportBelongsToProject(detail.project, detail.report) && reportExportReady(detail.report);
    const selector = originalReportSelector(detail);
    if (!local && !selector.artifactId && !selector.reportId) return "";
    return `<div class="maturity-v1-toolbar">${[["html", "HTML"], ["markdown", "Markdown"]].map(([format, label]) =>
      `<button type="button" class="maturity-v1-button is-secondary" data-maturity-action="original-report" data-format="${format}">${local ? "导出" : "找回并导出"}原报告 ${label}</button>`).join("")}</div>`;
  }

  async function downloadOriginalReport(detail, format) {
    if (isolated() || !["html", "markdown"].includes(format)) return;
    const selector = originalReportSelector(detail);
    let report = detail.report;
    try {
      if (!reportExportReady(report) && (selector.reportId || selector.artifactId)) {
        report = unwrap(await window.sapdDataClient?.getMaturityReportArtifact?.({ projectId: detail.project.id, ...selector }));
      }
      if (activeDetail() !== detail) return;
      if (!reportExportReady(report) || !reportBelongsToProject(detail.project, report)
          || (selector.reportId && report.id !== selector.reportId)
          || (selector.artifactId && report.persistence?.artifactId !== selector.artifactId)) {
        throw new Error("无法核对原报告，请找回该项目的原始文件。");
      }
      const extension = format === "html" ? ".html" : ".md";
      downloadBlob(report[format], safeFileName(detail.project.name) + "-原报告" + extension,
        format === "html" ? "text/html;charset=utf-8" : "text/markdown;charset=utf-8");
    } catch (error) {
      if (activeDetail() === detail) showToast(error.message, "error");
    }
  }

  // A migrated projection is not the original. In particular, revision 1
  // locates the browser archive and need not be the revision inside its JSON.
  function currentArchive(read) {
    return Boolean(read && read === archiveRead && read.root && read.root === model.root
      && read.workspace === model.workspace && read.detail === activeDetail() && read.id === activeProjectId()
      && read.revision === read.detail.project.revision && read.binding === read.detail.project.binding
      && archivedOriginal(read.detail));
  }

  // Missing fields are common in browser 2.1 attachments. Check every
  // explicit reference without deriving an identity from just the result hash.
  function archiveReferencesMatch(detail, record, report = null) {
    const model = report?.reportModel;
    const projects = [detail.project, record?.project, model?.project];
    const templates = [detail.template, record?.template];
    const results = [detail.result, record?.result, model?.resultSnapshot];
    const runs = results.map((result) => result?.calculationRun);
    const summaries = results.map((result) => result?.summary);
    const versions = [...runs, ...summaries, model?.resultVersion];
    const claims = [...projects, ...templates, ...versions, ...results, report?.persistence];
    const same = (...fields) => {
      const values = fields.filter((value) => value != null && value !== "");
      return values.every((value) => typeof value === "string" && value === values[0]);
    };
    // The 2.1 wizard stamped its own version on the project. The scoring
    // algorithm is independently identified by the run, summary and report.
    return same(...projects.map((p) => p?.id), ...summaries.map((s) => s?.id), ...claims.map((c) => c?.projectId))
      && same(...templates.map((t) => t?.id), ...claims.map((c) => c?.templateId))
      && same(...templates.map((t) => t?.type), ...projects.map((p) => p?.templateType))
      && same(...templates.map((t) => t?.snapshotId), ...claims.map((c) => c?.templateSnapshotId))
      && same(...claims.flatMap((c) => [c?.knowledgeSnapshotId, c?.knowledgeVersion, c?.knowledge_version]))
      && same(detail.project.algorithmVersion, record?.project?.algorithmVersion)
      && same(...versions.map((v) => v?.algorithmVersion))
      && same(...runs.map((r) => r?.id), model?.resultVersion?.calculationRunId)
      && same(...claims.map((c) => c?.inputHash))
      && same(...claims.map((c) => c?.resultHash));
  }

  function readArchivedOriginal(detail) {
    if (currentArchive(archiveRead)) return archiveRead;
    const { id, revision, binding, browserArchive, templateSnapshotId } = detail.project;
    const read = archiveRead = { id, revision, binding, detail, workspace: model.workspace, root: model.root };
    read.pending = command(detail, "original_record").then(({ record }) => {
      if (!currentArchive(read)) return;
      const owner = record?.project;
      if (!owner || owner.id !== id || owner.status !== detail.project.status
          || owner.templateSnapshotId !== templateSnapshotId || !archiveReferencesMatch(detail, record)
          || (!browserArchive && (owner.revision !== revision || owner.binding !== binding))) {
        throw new Error("原记录与当前项目或版本不符，请重新载入后核对。");
      }
      read.record = record;
    }).catch((error) => {
      if (currentArchive(read)) read.error = error.message || "原记录读取失败。";
    }).finally(() => { if (currentArchive(read)) render(); });
    return read;
  }

  function archivedReport(read) {
    const { project, report } = read.record || {};
    if (!project || !reportExportReady(report) || !reportBelongsToProject(project, report)
        || !archiveReferencesMatch(read.detail, read.record, report)
        || (report.persistence?.reportId && report.persistence.reportId !== report.id)) return null;
    return report;
  }

  async function archivedAction(detail, { maturityAction: action, format, artifactId }) {
    const read = archiveRead;
    if (action === "exit-legacy") {
      archiveRead = null;
      return returnToMaturityHome();
    }
    if (!currentArchive(read) || read.detail !== detail) return;
    if (action === "retry-original" && read.error) {
      archiveRead = null;
      return render();
    }
    if (action === "dismiss-feedback") { model.toast = ""; return render(); }
    const file = safeFileName(detail.project.name);
    if (action === "download-legacy" && read.record) {
      return downloadBlob(JSON.stringify(read.record, null, 2), file + "-原记录.json", "application/json");
    }
    if (action === "original-report" && ["html", "markdown"].includes(format)) {
      const report = archivedReport(read);
      // Keep archived HTML out of the application's DOM and browsing context.
      if (report) downloadBlob(report[format], file + "-原报告" + (format === "html" ? ".html" : ".md"), "application/octet-stream");
    }
    if (action !== "history" || !artifactId || detail.project.browserArchive) return;
    const job = list(detail.reportHistory).find((row) => row.projectId === read.id && row.artifactId === artifactId);
    if (!job) return;
    try {
      const report = await command(detail, "history", { artifactId });
      if (!currentArchive(read)) return;
      if (report.persistence?.artifactId !== artifactId || report.persistence.projectId !== read.id
          || report.reportModel?.project?.id !== read.id || !report.formal || !reportExportReady(report)
          || !archiveReferencesMatch({ project: { id: read.id } }, null, report)
          || (job.reportId && report.id !== job.reportId)) throw new Error("无法核对原报告所属项目和版次。");
      if (await saveConfiguredReport(detail, "html", "history", artifactId)) return;
      if (currentArchive(read)) downloadBlob(report.html, file + "-历史报告.html", "application/octet-stream");
    } catch (error) {
      if (currentArchive(read)) showToast(error.message, "error");
    }
  }

  function renderOriginalRecord(detail, read = null) {
    const { project, result } = detail;
    const original = read?.record;
    const hasSnapshot = Boolean(project.templateSnapshotId) && !project.snapshotMissing && !original?.resultStale
      && !original?.project?.resultStale && result?.ok && original?.result?.ok
      && original.template?.snapshotId === project.templateSnapshotId
      && result.calculationRun?.templateSnapshotId === project.templateSnapshotId
      && result.calculationRun.inputHash && result.calculationRun.inputHash === original.result.calculationRun?.inputHash
      && result.calculationRun.resultHash && result.calculationRun.resultHash === original.result.calculationRun?.resultHash;
    const summary = read ? (hasSnapshot ? original.result.summary : null) : result?.summary;
    const entries = list(original?.scoreEntries || detail.scoreEntries);
    const report = read && archivedReport(read);
    const history = read && !project.browserArchive ? list(detail.reportHistory)
      .filter((job) => job.projectId === project.id && job.artifactId)
      .map((job) => `<button type="button" class="maturity-v1-button is-secondary" data-maturity-action="history" data-artifact-id="${escapeHtml(job.artifactId)}">历史第 ${escapeHtml(job.edition)} 版</button>`).join("") : "";
    const items = new Map(list(hasSnapshot && detail.template?.scoreItems).map((item) => [item.id, item]));
    const levels = (values) => DIMENSIONS.map(([key, label]) => label + " " + (values?.[key] || "未填")).join(" · ");
    const rows = entries.map((entry, i) => {
      const item = items.get(entry.scoreItemId);
      const criteria = list(item?.assessmentRubricEntries || item?.rubricEntries).map((row) =>
        `<p>${escapeHtml(DIMENSIONS.find(([key]) => key === row.dimensionCode)?.[1] || "")} ${escapeHtml(row.level)}　${escapeHtml(row.criteria)}</p>`).join("");
      const notes = [entry.note, entry.naReason, entry.evidenceSummary, entry.evidenceReference, entry.targetReason,
        ...Object.values(entry.dimensionNotes || {}), ...Object.values(entry.targetDimensionNotes || {})].filter(Boolean);
      return `<details${read && entries.length === 1 ? " open" : ""}><summary>第 ${i + 1} 项${entry.isApplicable === false ? " · 不适用" : ""}</summary>
        <p>现状　${escapeHtml(levels(entry.elements))}</p><p>目标　${escapeHtml(entry.targetElements ? levels(entry.targetElements) : entry.targetLevel || "未填")}</p>
        ${notes.length ? `<p>已填说明与证据　${escapeHtml(notes.join(" · "))}</p>` : ""}
        ${criteria ? `<details><summary>原评分判据</summary>${criteria}</details>` : ""}</details>`;
    }).join("");
    return `<section class="maturity-v1-page maturity-v43-resume" aria-label="原评估记录"><article>
      <header><h2>${escapeHtml(project.name)}</h2><div class="maturity-v1-toolbar">
        <button type="button" class="maturity-v1-button is-secondary" data-maturity-action="exit-legacy">返回项目列表</button>
        ${read && !original ? (read.error ? '<button type="button" class="maturity-v1-button is-secondary" data-maturity-action="retry-original">重新读取原件</button>' : '<span role="status">正在核对原件…</span>')
          : '<button type="button" class="maturity-v1-button is-secondary" data-maturity-action="download-legacy">导出原记录</button>'}</div></header>
      ${renderFeedback()}${read && !original && !read.error ? "" : `<p role="alert">${escapeHtml(read?.error || project.migrationDiagnostic ||
        (project.browserArchive ? "浏览器原记录只读，仅可查看和导出原件。" : "原评估快照不完整，仅可查看和导出已有记录。"))}</p>`}
      <p>${escapeHtml([project.organization, project.industry, project.companySize, project.templateName, PROJECT_STATUS_NAMES[project.status]].filter(Boolean).join(" · "))} · 只读</p>
      <p>负责人　${escapeHtml(project.owner || "未填写")}　评估人员　${escapeHtml(list(project.assessors).join("、") || "未填写")}</p>
      ${summary ? `<p>原记录现状　${escapeHtml(summary.currentLevel || "—")}　指数 ${escapeHtml(summary.currentIndex ?? "—")}　目标 ${escapeHtml(summary.targetLevel || "—")}</p>` : ""}
      ${original?.project.note ? `<p>原项目备注　${escapeHtml(original.project.note)}</p>` : ""}
      ${read ? (report ? originalReportActions(original) : "") : originalReportActions(detail)}
      ${history ? `<div class="maturity-v1-toolbar">${history}</div>` : ""}
      <h3>原评分记录 · ${entries.length} 项</h3>
      ${rows ? `<div class="maturity-v43-differences" tabindex="0" aria-label="逐项查看原评分">${rows}</div>` : ""}
    </article></section>`;
  }

  async function inspectOriginal(detail, exportRecord = false) {
    if (detail.checkingOriginal) return;
    detail.checkingOriginal = true;
    detail.continuationError = "";
    render();
    try {
      const response = await command(detail, exportRecord ? "original_record" : "resume");
      if (!model.root || activeDetail() !== detail) return;
      if (exportRecord) {
        downloadBlob(JSON.stringify(response.record, null, 2), safeFileName(detail.project.name) + "-原记录.json", "application/json");
      } else {
        detail.continuation = { ...response, requestId: uid("resume") };
      }
    } catch (error) {
      detail.continuationError = error.message;
    } finally {
      detail.checkingOriginal = false;
      if (model.root && activeDetail() === detail) {
        render();
        model.root.querySelector(exportRecord ? '[data-maturity-action="download-legacy"]' :
          detail.continuation ? "[data-legacy-result]" : '[data-maturity-action="check-legacy"]')?.focus();
      }
    }
  }

  function legacyAction(action, detail) {
    if (model.submitting || detail.checkingOriginal) return true;
    if (action === "exit-legacy") {
      delete detail.continuation;
      returnToMaturityHome();
    } else if (action === "download-legacy") {
      inspectOriginal(detail, true);
    } else if (action === "check-legacy") {
      inspectOriginal(detail);
    } else if (action === "cancel-legacy") {
      delete detail.continuation;
      render();
      model.root.querySelector('[data-maturity-action="check-legacy"]')?.focus();
    } else if (action === "confirm-legacy" && detail.continuation) {
      const { preview, requestId, nextItem } = detail.continuation;
      submit(detail, "resume", { confirmed: true, preview, requestId }, nextItem ? "scoring" : "review");
    }
    return true;
  }

  function lifecycleAction(action, target, detail) {
    if (action === "reload-conflict") { reloadConflict(model.details[target.dataset.projectId]); return true; }
    if (detail?.project.resumePending) return legacyAction(action, detail);
    const d = model.details[target.dataset.projectId];
    if (action === "use-template") {
      const record = templateLibraryRecords().find((item) => item.template.id === target.dataset.templateId);
      if (record) openCreateWizard(null, record.template);
    } else if (action === "trial") {
      createIsolated("trial", { seed: detail.project.id });
    } else if (action === "leave-trial" && detail.project.temporaryTrial) {
      if (window.confirm("退出后将丢弃本次试用副本，示例原件不变。确认退出？")) {
        flushWrites(detail).then(() => command(detail, "delete", { confirmed: true })).then(() => {
          discardServerProject(detail);
          if (activeProjectId() === detail.project.id) returnToMaturityHome();
        }).catch((error) => showToast(error.message, "error"));
      }
    } else if (action === "retry-save" && detail?.saveError && !detail.revisionConflict) {
      writes.delete(detail);
      delete detail.saveError;
      model.toast = "";
      saveIsolated(detail);
      render();
    } else if (action === "replace-empty" && canScore(detail) && !hasAssessmentInput(detail)) {
      const id = model.root.querySelector("[data-replace-source]")?.value;
      const next = templateLibraryRecords().find(({ template }) => template.id === id);
      const source = sourceFor(id);
      if (!next || !source) showToast("请选择当前有效模板。", "error");
      else if (window.confirm("更换为「" + next.template.name + "」？评估点 " + detail.template.scoreItems.length
        + " → " + next.template.scoreItems.length + "。原空白范围留存为历史修订。"))
        submit(detail, "replace", { source, confirmed: true }, "scoring");
    } else if (action === "reassess" || action === "resume-wizard") {
      const p = detail.project;
      const source = detail.template.type === "base" ? model.workspace.standardSource : sourceFor(detail.template.id);
      const previous = action === "resume-wizard" ? model.suspendedWizard : null;
      creationSession = {};
      model.createDraft = previous?.draft || { ...emptyCreateDraft(), ...projectInfoDraft(p),
        name: p.name + " · 复评", plannedStartDate: "", plannedEndDate: "", previousProjectId: p.id, previousRevision: p.revision };
      Object.assign(model.createDraft, { templateType: source ? detail.template.type : "", source, templateLibraryId: source?.id || "", intent: "direct" });
      model.createDraftProjectId = previous?.projectId || "";
      model.createStep = previous ? 2 : 1;
      model.createErrors = {};
      model.createOpen = true;
      model.suspendedWizard = null;
      model.navigate?.("/workbench/maturity");
    } else if (action === "archive") {
      if (window.confirm("归档后原件只读，不能再解锁、修改资料或更新报告。确认归档？"))
        submit(detail, "archive", { confirmed: true }, "overview");
    } else if (action === "retire" || action === "restore") {
      const reason = window.prompt(action === "restore" ? "原版保持停用。请填写修订恢复说明。" : "停用后不可用于新项目。请填写原因。");
      if (reason?.trim()) command(d, action, { reason }).then(() => loadWorkspace({ force: true })).catch((error) => showToast(error.message, "error"));
    } else if (action === "history") {
      readReport(detail, "html", target.dataset.artifactId);
    } else if (action === "export-draft") {
      publishReport(detail, "draft", target.dataset.format);
    } else if (action === "discard-issues") {
      if (window.confirm("放弃失败行的导入，保留这些评估点原值。真实缺项仍需补齐。")) submit(detail, "discard_issues");
    } else return false;
    return true;
  }

  function saveReportFile(report, format) {
    const type = format === "markdown" ? "text/markdown" : "text/html";
    downloadBlob(report[format], safeFileName(report.fileNames[format]), type + ";charset=utf-8");
  }

  async function saveConfiguredReport(detail, format, operation, artifactId) {
    if (!persistentStore()) return false;
    const receipt = unwrap(await window.sapdDataClient.exportMaturityReport({
      ...projectRequest(detail), format, operation, artifactId,
    }));
    if (!receipt?.ok) {
      rememberConflict(detail, receipt);
      throw new Error(receipt?.message || "评估报告导出失败");
    }
    const path = configuredExportPath(receipt);
    if (!path && receipt.destination === "download") return false;
    if (!path) throw new Error("未收到报告保存位置，请核对导出目录。");
    if (activeDetail() === detail) showToast(`评估报告已保存到：${path}`, "success");
    return true;
  }

  async function readReport(detail, format, artifactId = detail?.currentReport?.artifactId) {
    if (!artifactId) return showToast("找不到原报告，请核对历史文件。", "error");
    try {
      if (await saveConfiguredReport(detail, format, "history", artifactId)) return;
      const report = await command(detail, "history", { artifactId });
      if (activeDetail() === detail) saveReportFile(report, format);
    } catch (error) { if (activeDetail() === detail) showToast(error.message, "error"); }
  }

  async function publishReport(detail, operation, format = "html") {
    if (model.reportGenerating || immutable(detail) || detail.project.temporaryTrial) return;
    if (operation === "draft" && publications.has(detail)) return showToast("请先核对上次出具回执。", "info");
    model.reportGenerating = true;
    const route = normalizedRoute();
    let pending = publications.get(detail);
    try {
      if (!pending) await flushWrites(detail);
      if (activeDetail() !== detail || route !== normalizedRoute()) return;
      if (operation === "draft") {
        if (await saveConfiguredReport(detail, format, operation)) return;
        const receipt = await command(detail, "report", { operation });
        if (activeDetail() === detail && receipt.formal === false) saveReportFile(receipt, format);
        return;
      }
      // A lost reply may already have advanced the revision. Retry only the
      // confirmed request, never a fresh preview against the old revision.
      if (!pending) {
        const context = JSON.stringify(projectRequest(detail));
        const input = JSON.stringify(reportEdits(detail));
        const preview = await command(detail, "report", { operation: "preview" });
        if (activeDetail() !== detail || model.activeTab !== "report") return;
        const fields = reportNarrativeSections();
        if (context !== JSON.stringify(projectRequest(detail)) || input !== JSON.stringify(reportEdits(detail))
            || fields.some(({ key }) => text(preview.narrative?.[key]) !== text(detail.reportNarrative?.[key])))
          throw new Error("预览内容与当前输入不一致，请重新核对。");
        const sections = fields.map(({ key, label }) => label + " · " + preview.narrative[key]).join("\n\n");
        if (!window.confirm("确认生成第 " + preview.edition + " 版正式报告？\n" + detail.project.organization + " · " + detail.project.name + "\n\n" + sections)) return;
        pending = { context, input, edition: preview.edition, request: { operation: "formal", preview: preview.preview, requestId: uid("request") } };
        publications.set(detail, pending);
      }
      if (pending.context !== JSON.stringify(projectRequest(detail))) throw new Error("项目版本已变化，请核对报告历史。");
      render();
      const receipt = await command(detail, "report", pending.request);
      publications.delete(detail);
      if (pending.context !== JSON.stringify(projectRequest(detail))) return;
      const edits = reportEdits(detail);
      const changed = pending.input !== JSON.stringify(edits);
      if (changed) {
        const before = JSON.parse(pending.input);
        const dirty = ["reportNarrative", "improvementRoadmap"].some(key => JSON.stringify(before[key]) !== JSON.stringify(edits[key]));
        Object.assign(receipt.detail, edits, { reportNarrativeDirty: dirty });
      }
      if (!replaceDetail(detail, receipt.detail)) return;
      if (changed && model.pendingPersistenceDetail !== detail) saveIsolated(detail);
      if (activeDetail() === detail) showToast("已生成第 " + pending.edition + " 版正式报告" + (changed ? "，后续修改未包含在该版中。" : ""), "success");
    } catch (error) {
      if (pending && !error.unconfirmed) {
        publications.delete(detail);
        if (model.details[detail.project.id] === detail && detail.localSaveState === "pending") saveIsolated(detail);
      }
      if (activeDetail() === detail) showToast(publications.has(detail) ? "尚未收到正式版回执，后续输入已保留在本页。请核对上次出具回执。" : error.message, "error");
    } finally { model.reportGenerating = false; if (activeDetail() === detail) render(); }
  }

  function renderOverviewTab(detail) {
    const project = detail.project;
    const progress = assessmentProgress(detail);
    const workflow = [
      ["draft", "项目创建"],
      ["template_configuring", "模板配置"],
      ["scoring", "评分执行"],
      ["score_review", "评分检查"],
      ["completed", "评估完成"],
      ["reported", "评估报告"],
    ];
    const currentIndex = workflow.findIndex(([id]) => id === project.status);
    const currentStep = currentIndex < 0 ? 0 : currentIndex;
    const progressWidth = Math.max(0, Math.min(100, progress.completionRate));
    const remainingCapabilityCount = Math.max(0, progress.capabilityCount - progress.completedCapabilityCount);
    const remainingFocusCount = Math.max(0, progress.focusCount - progress.completedFocusCount);
    const notApplicableCapabilityCount = Math.max(0, progress.capabilityTotalCount - progress.capabilityCount);
    const notApplicableFocusCount = Math.max(0, progress.focusTotalCount - progress.focusCount);
    const capabilityCompletionRate = completionPercent(progress.completedCapabilityCount, progress.capabilityCount);
    const focusCompletionRate = completionPercent(progress.completedFocusCount, progress.focusCount);
    const itemCompletionRate = completionPercent(progress.completedItemCount, progress.applicableItemCount);
    const projectHistory = projectChangeHistory(detail);
    const projectHistoryPageSize = 3;
    const projectHistoryPageCount = Math.max(1, Math.ceil(projectHistory.length / projectHistoryPageSize));
    const projectHistoryPage = Math.max(0, Math.min(projectHistoryPageCount - 1, Number(model.projectHistoryPage || 0)));
    const visibleProjectHistory = projectHistory.slice(projectHistoryPage * projectHistoryPageSize, (projectHistoryPage + 1) * projectHistoryPageSize);
    const assessmentLocked = detail.project.readOnly && LOCKED_ASSESSMENT_STATUSES.has(detail.project.status);
    const original = immutable(detail);
    const reportDownloadAvailable = assessmentLocked && reportMatchesCurrentAssessment(detail, detail.report) && reportExportReady(detail.report) && !detail.reportNarrativeDirty;
    const priorityRows = progress.priorityCapabilities.map((row) => `<button type="button" data-maturity-action="continue-overview-capability" data-capability-id="${escapeHtml(row.id)}"><span><b>${escapeHtml(row.code || "自定义")}</b>${escapeHtml(row.name)}</span><strong>${Number(row.completionRate || 0).toFixed(0)}%</strong></button>`).join("");
    return `
      <div class="maturity-v1-overview-grid">
        <section class="maturity-v1-section maturity-v10-project-overview">
          <div class="maturity-v1-panel-heading"><div><span>项目基本信息</span><h3 class="notranslate" translate="no" data-maturity-literal="project-name">${escapeHtml(project.name || "未命名项目")}</h3></div><div class="maturity-v37-project-heading-actions"><button class="maturity-v1-button is-secondary" type="button" data-maturity-action="edit-project-info">编辑项目信息</button><span class="maturity-v1-status ${statusTone(project.status)}">${escapeHtml(PROJECT_STATUS_NAMES[project.status] || project.status)}</span></div></div>
          <dl class="maturity-v1-project-facts maturity-v10-project-facts">
            <div><dt>行业 / 规模</dt><dd>${escapeHtml(project.industry || "未填写")} / ${escapeHtml(project.companySize || "未填写")}</dd></div>
            <div><dt>项目负责人</dt><dd class="maturity-v28-literal-value notranslate" translate="no" data-maturity-literal="project-owner" data-value="${escapeHtml(project.owner || "未填写")}" aria-label="${escapeHtml(project.owner || "未填写")}"></dd></div>
            <div><dt>评估人员</dt><dd class="maturity-v28-literal-value notranslate" translate="no" data-maturity-literal="assessors" data-value="${escapeHtml(list(project.assessors).join("、") || "未填写")}" aria-label="${escapeHtml(list(project.assessors).join("、") || "未填写")}"></dd></div>
            <div><dt>计划时间</dt><dd>${escapeHtml(project.plannedStartDate || "未设置")} — ${escapeHtml(project.plannedEndDate || "未设置")}</dd></div>
            <div><dt>评估模板</dt><dd>${escapeHtml(displayTemplateName(detail))}</dd></div>
            <div><dt>最近更新</dt><dd>${escapeHtml(project.updatedAt || "-")}</dd></div>
            <div><dt>评估对象</dt><dd>企业组织</dd></div>
          </dl>
          ${renderLifecycle(detail)}
          ${!isolated() && assessmentLocked && detail.reportNarrativeDirty ? originalReportActions(detail) : ""}
          <section class="maturity-v32-project-history" aria-label="项目历史修改记录"><header><strong>历史修改记录</strong><span>共 ${projectHistory.length} 条</span></header><ol>${visibleProjectHistory.map((item) => `<li><div><strong>${escapeHtml(item.label || item.action || "项目变更")}</strong><span>${escapeHtml(item.description || "项目状态已更新")}</span></div><time>${escapeHtml(item.changedAt || "-")}</time></li>`).join("")}</ol><footer><span>第 ${projectHistoryPage + 1} / ${projectHistoryPageCount} 页 · 每页 3 条</span><div><button type="button" data-maturity-action="step-project-history" data-history-step="-1" aria-label="历史记录上一页" ${projectHistoryPage <= 0 ? "disabled" : ""}>‹</button><button type="button" data-maturity-action="step-project-history" data-history-step="1" aria-label="历史记录下一页" ${projectHistoryPage >= projectHistoryPageCount - 1 ? "disabled" : ""}>›</button></div></footer></section>
          <div class="maturity-v10-project-stage"><header><strong>当前进度阶段</strong><span>${escapeHtml(PROJECT_STATUS_NAMES[project.status] || project.status)}</span></header><ol class="maturity-v1-workflow">${workflow.map(([id, label], index) => `<li class="${index < currentStep ? "is-done" : index === currentStep ? "is-active" : ""}"><i>${index + 1}</i><span>${escapeHtml(label)}</span>${index === 5 && reportDownloadAvailable ? `<button class="maturity-v33-report-download-entry" type="button" data-maturity-action="request-overview-report-download">下载评估报告</button>` : ""}</li>`).join("")}</ol></div>
        </section>
        <aside class="maturity-v1-section maturity-v10-overview-progress sapd-stat-vibrancy">
          <div class="maturity-v1-panel-heading"><div><span>评估进度</span><h3>总体完成 ${progress.completionRate.toFixed(0)}%</h3></div><strong>${progress.completedItemCount} / ${progress.applicableItemCount} 个适用评估点</strong></div>
          <div class="maturity-v9-overall-progress" role="progressbar" aria-label="评估总体完成率" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress.completionRate.toFixed(0)}"><i style="width:${progressWidth}%"></i></div>
          <div class="maturity-v10-progress-metrics" aria-label="评估进度分层统计">
            <article><header><span>能力</span><small>L2</small></header><strong>${capabilityCompletionRate.toFixed(0)}%</strong><p>总计 ${progress.capabilityTotalCount} · 适用 ${progress.capabilityCount}</p><small>已完成 ${progress.completedCapabilityCount} / ${progress.capabilityCount} · 待完成 ${remainingCapabilityCount} · 不适用 ${notApplicableCapabilityCount}</small></article>
            <article><header><span>关注点</span></header><strong>${focusCompletionRate.toFixed(0)}%</strong><p>总计 ${progress.focusTotalCount} · 适用 ${progress.focusCount}</p><small>已完成 ${progress.completedFocusCount} / ${progress.focusCount} · 待完成 ${remainingFocusCount} · 不适用 ${notApplicableFocusCount}</small></article>
            <article><header><span>评估点</span></header><strong>${itemCompletionRate.toFixed(0)}%</strong><p>总计 ${progress.itemTotalCount} · 适用 ${progress.applicableItemCount}</p><small>已完成 ${progress.completedItemCount} / ${progress.applicableItemCount} · 待完成 ${progress.remainingItemCount} · 不适用 ${progress.notApplicableCount}</small></article>
          </div>
          <div class="maturity-v10-progress-rule"><strong>完成率口径</strong><p>总体完成率 = 已完成适用评估点 ÷ 适用评估点；能力、关注点、评估点分别按各自适用对象统计，不适用对象不进入分母。</p></div>
          ${!assessmentLocked && priorityRows ? `<div class="maturity-v9-progress-priorities"><header><strong>继续评分位置</strong><span>优先返回已经开始但尚未完成的能力</span></header><div>${priorityRows}</div></div>` : ""}
          ${original ? `<button class="maturity-v1-button is-primary is-full maturity-v9-overview-continue" type="button" data-maturity-tab="scoring">查看评分</button>` : assessmentLocked ? `<button class="maturity-v1-button is-primary is-full maturity-v9-overview-continue" type="button" data-maturity-action="request-score-unlock">修改评估分数</button>` : `<button class="maturity-v1-button is-primary is-full maturity-v9-overview-continue" type="button" data-maturity-tab="scoring">${progress.completionRate >= 100 ? "查看并调整评分" : "继续评分"}</button>`}
          <div class="maturity-v29-score-file-actions" aria-label="评分文件交换">
            <button class="maturity-v1-button is-secondary" type="button" data-maturity-action="export-score-exchange">下载评分表</button>
            <button class="maturity-v1-button is-secondary" type="button" data-maturity-action="trigger-score-import" ${!canScore(detail) ? "disabled" : ""}>上传评分文件</button>
            <input type="file" accept="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.xlsx" hidden data-maturity-score-file />
            ${original ? `<small>只读项目可下载评分表</small>` : assessmentLocked ? `<small>解锁评分后可上传 XLSX</small>` : detail.scoreImportNotice?.message ? `<small class="is-${escapeHtml(detail.scoreImportNotice.tone || "success")}" role="status">${escapeHtml(detail.scoreImportNotice.message)}</small>` : `<small>读取适用性、四维评分和目标等级</small>`}
          </div>
        </aside>
      </div>
      ${renderUnlockConfirmation(detail)}
      ${renderReportDownloadConfirmation(detail)}
      ${renderProjectInfoEditor(detail)}
    `;
  }

  function renderTemplateTab(detail) {
    const template = detail.template;
    const stats = templateStats(template);
    const isCustom = template?.type === "custom";
    if (isCustom && !detail.project.readOnly && detail.project.status === "template_configuring") return renderCustomTemplateEditor(detail);
    if (isCustom) return `<section class="maturity-v1-section"><div class="maturity-v1-panel-heading"><h3>${escapeHtml(template.name)} · 只读快照</h3><span>${stats.capabilities} 个能力 · ${stats.focuses} 个关注点 · ${stats.scoreItems} 个评估点</span></div>
      <div class="maturity-v1-toolbar"><button type="button" class="maturity-v1-button is-secondary" data-maturity-action="clone-custom-template">创建独立副本</button>
      ${model.suspendedWizard && detail.project.templateWorkspace ? '<button type="button" class="maturity-v1-button is-primary" data-maturity-action="resume-wizard">返回原建项并选用此版</button>' : ""}</div></section>${renderBaseTemplateDirectory(template)}`;
    return `
      <section class="maturity-v1-section maturity-v1-template-summary">
        <div class="maturity-v1-panel-heading">
          <div><span>基础能力体系模板</span><h3>SAPD标准模板</h3></div>
          <div class="maturity-v1-toolbar">
            <button class="maturity-v1-button is-secondary" type="button" data-maturity-action="clone-custom-template">复制为自定义模板</button>
            <span class="maturity-v2-readonly-badge">标准模板结构只读</span>
          </div>
        </div>
        <div class="maturity-v1-template-stats"><div><span>能力 L0</span><strong>${stats.topCategories || 0}</strong></div><div><span>能力 L1</span><strong>${stats.domains || 0}</strong></div><div><span>能力 L2</span><strong>${stats.capabilities || 0}</strong></div><div><span>关注点</span><strong>${stats.focuses || 0}</strong></div><div><span>安全技术服务</span><strong>${stats.services || 0}</strong></div><div><span>评估点</span><strong>${stats.scoreItems || 0}</strong></div></div>
        ${renderValidation(detail.validation, stats, template?.status)}
        ${renderExchangeBatches(detail)}
      </section>
      ${renderBaseTemplateDirectory(template)}
    `;
  }

  function exchangeStatusLabel(status) {
    return ({ success: "成功", partial_success: "部分成功", failed: "失败" })[status] || "待确认";
  }

  function renderExchangeBatches(detail) {
    const batches = list(detail.exchangeBatches).slice(-5).reverse();
    if (!batches.length) return "";
    return `<details class="maturity-v2-exchange-log"><summary><span>文件交换记录</span><strong>${batches.length} 个最近批次</strong></summary><div>${batches.map((batch) => `<article><span class="maturity-v1-row-status ${batch.status === "success" ? "is-good" : batch.status === "partial_success" ? "is-warn" : "is-muted"}">${escapeHtml(exchangeStatusLabel(batch.status))}</span><strong>${batch.exchangeType === "SCORE_DATA" ? "评估评分" : batch.exchangeType === "TEMPLATE_STRUCTURE" ? "评估模板" : "文件"}${batch.direction === "IMPORT" ? "导入" : batch.direction === "EXPORT" ? "导出" : "交换"}</strong><small>成功 ${Number(batch.successCount ?? batch.rowCount ?? 0)} / 失败 ${Number(batch.failureCount || 0)}</small>${list(batch.rowErrors).length ? `<ul>${list(batch.rowErrors).slice(0, 3).map((row) => `<li>第 ${row.row || "-"} 行：${escapeHtml(row.message || "请检查该项内容")}</li>`).join("")}</ul>` : ""}</article>`).join("")}</div></details>`;
  }

  function renderValidation(validation, stats = {}, templateStatus = "draft") {
    if (!validation && templateStatus === "validated") return `<div class="maturity-v1-validation is-valid"><strong>模板校验通过</strong><span>${Number(stats.topCategories || 0) + Number(stats.domains || 0)} 个分类、${stats.capabilities || 0} 个能力、${stats.scoreItems || 0} 个评估点。</span></div>`;
    if (!validation) return `<div class="maturity-v1-validation is-neutral"><strong>模板待校验</strong><span>进入评分前会检查分类、能力、关注点、作用域、服务评估点互斥和四维权重。</span></div>`;
    if (validation.valid) return `<div class="maturity-v1-validation is-valid"><strong>模板校验通过</strong><span>${validation.stats?.categories || 0} 个分类、${validation.stats?.capabilities || 0} 个能力、${validation.stats?.scoreItems || 0} 个评估点。</span></div>`;
    return `<div class="maturity-v1-validation is-invalid"><strong>模板有 ${list(validation.errors).length} 个问题</strong><span>${list(validation.errors).slice(0, 3).map((item) => escapeHtml(item.message)).join("；")}</span></div>`;
  }

  function renderBaseTemplateDirectory(template) {
    const capabilities = list(template?.capabilities);
    const categories = list(template?.categories);
    return `<section class="maturity-v1-section"><div class="maturity-v1-panel-heading"><div><span>只读知识快照</span><h3>能力 L0 / L1 / L2 评估目录</h3></div><span>项目内不能修改结构、映射和权重</span></div><div class="maturity-v1-directory-grid">${categories.filter((category) => categoryCapabilityLevel(category) === "L0").map((top) => `<section><h4>${escapeHtml(top.name)}</h4>${categories.filter((category) => categoryCapabilityLevel(category) === "L1" && category.parentId === top.id).map((domain) => `<div><strong>${escapeHtml(domain.code)} ${escapeHtml(domain.name)}</strong><span>${capabilities.filter((capability) => capability.categoryId === domain.id && capability.included !== false).length} 个 L2 能力</span></div>`).join("")}</section>`).join("")}</div></section>`;
  }

  function categoryCapabilityLevel(category) {
    return text(category?.capabilityLevel) || (Number(category?.level) === 1 ? "L0" : "L1");
  }

  function categoryOptions(template, selected) {
    return list(template?.categories).filter((category) => categoryCapabilityLevel(category) === "L1").map((category) => `<option value="${escapeHtml(category.id)}"${category.id === selected ? " selected" : ""}>${escapeHtml(category.code || "")} ${escapeHtml(category.name)}</option>`).join("");
  }

  function templateNodeRecord(detail, type, id) {
    const template = detail?.template || {};
    if (type === "TEMPLATE" && template.id === id) return { type, id, node: template };
    if (type === "DRAFT") {
      const node = list(template.looseNodes).find((item) => item.id === id);
      return node ? { type, id, node } : null;
    }
    if (["L0", "L1"].includes(type)) {
      const node = list(template.categories).find((item) => item.id === id && categoryCapabilityLevel(item) === type);
      return node ? { type, id, node } : null;
    }
    if (type === "L2") {
      const node = list(template.capabilities).find((item) => item.id === id && item.included !== false);
      return node ? { type, id, node } : null;
    }
    if (type === "FOCUS") {
      const node = list(template.focuses).find((item) => item.id === id && item.included !== false);
      return node ? { type, id, node } : null;
    }
    if (type === "SERVICE") {
      const mapping = list(template.focusServiceMappings).find((item) => item.id === id);
      const node = list(template.services).find((item) => item.id === mapping?.serviceId);
      return mapping && node ? { type, id, node, mapping } : null;
    }
    return null;
  }

  function selectedTemplateNode(detail) {
    let selected = templateNodeRecord(detail, model.selectedTemplateNodeType, model.selectedTemplateNodeId);
    if (!selected && model.selectedTemplateCapabilityId) selected = templateNodeRecord(detail, "L2", model.selectedTemplateCapabilityId);
    if (!selected && detail?.template?.id) selected = templateNodeRecord(detail, "TEMPLATE", detail.template.id);
    if (!selected) {
      const firstCapability = byTemplateOrder(list(detail?.template?.capabilities).filter((item) => item.included !== false))[0];
      if (firstCapability) selected = templateNodeRecord(detail, "L2", firstCapability.id);
    }
    if (!selected) {
      const firstCategory = byTemplateOrder(list(detail?.template?.categories))[0];
      if (firstCategory) selected = templateNodeRecord(detail, categoryCapabilityLevel(firstCategory), firstCategory.id);
    }
    if (selected) {
      model.selectedTemplateNodeType = selected.type;
      model.selectedTemplateNodeId = selected.id;
      if (selected.type === "L2") model.selectedTemplateCapabilityId = selected.id;
      if (selected.type === "FOCUS") model.selectedTemplateCapabilityId = selected.node.capabilityId;
      if (selected.type === "SERVICE") {
        const focus = list(detail.template.focuses).find((item) => item.id === selected.mapping.focusId);
        if (focus) model.selectedTemplateCapabilityId = focus.capabilityId;
      }
    }
    return selected;
  }

  function templateSelectionContext(detail, selected = selectedTemplateNode(detail)) {
    const template = detail.template;
    const categories = byTemplateOrder(list(template.categories));
    const capabilities = byTemplateOrder(list(template.capabilities).filter((item) => item.included !== false));
    const focuses = byTemplateOrder(list(template.focuses).filter((item) => item.included !== false));
    let capability = null;
    let focus = null;
    let explicitL0 = null;
    let explicitL1 = null;
    const partialHierarchySelection = ["L0", "L1"].includes(selected?.type);
    if (selected?.type === "L2") capability = selected.node;
    if (selected?.type === "FOCUS") {
      focus = selected.node;
      capability = capabilities.find((item) => item.id === focus.capabilityId) || null;
    }
    if (selected?.type === "SERVICE") {
      focus = focuses.find((item) => item.id === selected.mapping.focusId) || null;
      capability = capabilities.find((item) => item.id === focus?.capabilityId) || null;
    }
    if (selected?.type === "L1") {
      explicitL1 = selected.node;
      explicitL0 = categories.find((item) => item.id === selected.node.parentId) || null;
      capability = capabilities.find((item) => item.categoryId === selected.id) || null;
    }
    if (selected?.type === "L0") {
      explicitL0 = selected.node;
      const childL1Rows = categories.filter((item) => categoryCapabilityLevel(item) === "L1" && item.parentId === selected.id);
      const l1Ids = new Set(childL1Rows.map((item) => item.id));
      capability = capabilities.find((item) => l1Ids.has(item.categoryId)) || null;
      explicitL1 = childL1Rows.find((item) => item.id === capability?.categoryId) || childL1Rows[0] || null;
    }
    if (!partialHierarchySelection) capability = capability || capabilities.find((item) => item.id === model.selectedTemplateCapabilityId) || capabilities[0] || null;
    const capabilityFocuses = focuses.filter((item) => item.capabilityId === capability?.id);
    focus = focus && focus.capabilityId === capability?.id ? focus : capabilityFocuses[0] || null;
    const l1 = explicitL1 || categories.find((item) => item.id === capability?.categoryId) || null;
    const l0 = explicitL0 || categories.find((item) => item.id === l1?.parentId) || null;
    const mappings = byTemplateOrder(list(template.focusServiceMappings).filter((item) => item.focusId === focus?.id));
    return { categories, capabilities, focuses, capability, capabilityFocuses, focus, l0, l1, mappings };
  }

  function templateNodeLabel(type, node) {
    const names = { TEMPLATE: "自定义模板", DRAFT: "自由节点", L0: "能力 L0", L1: "能力 L1", L2: "能力 L2", FOCUS: "关注点", SERVICE: "安全技术服务" };
    return `${names[type] || type} ${node?.code || ""} ${node?.name || "未命名"}`.trim();
  }

  function normalizeTemplateIdentity(value, { code = false } = {}) {
    const normalized = text(value).trim().normalize?.("NFKC") || text(value).trim();
    return code ? normalized.toLocaleUpperCase("en-US") : normalized.toLocaleLowerCase("zh-CN");
  }

  function templateIdentityRecords(template) {
    return [
      ...list(template?.looseNodes).map((node) => ({ type: "DRAFT", id: node.id, node })),
      ...list(template?.categories).map((node) => ({ type: categoryCapabilityLevel(node), id: node.id, node })),
      ...list(template?.capabilities).filter((node) => node.included !== false).map((node) => ({ type: "L2", id: node.id, node })),
      ...list(template?.focuses).filter((node) => node.included !== false).map((node) => ({ type: "FOCUS", id: node.id, node })),
      ...list(template?.services).map((node) => ({ type: "SERVICE", id: node.id, node })),
    ];
  }

  function validateTemplateNodeIdentity(template, { id = "", name = "", code = "" } = {}) {
    const errors = {};
    const normalizedName = normalizeTemplateIdentity(name);
    const normalizedCode = normalizeTemplateIdentity(code, { code: true });
    if (!normalizedName) errors.name = "请输入节点名称";
    if (!normalizedCode) errors.code = "请输入节点编号";
    const records = templateIdentityRecords(template).filter((record) => record.id !== id);
    const nameConflict = normalizedName
      ? records.find((record) => normalizeTemplateIdentity(record.node?.name) === normalizedName)
      : null;
    const codeConflict = normalizedCode
      ? records.find((record) => normalizeTemplateIdentity(record.node?.code, { code: true }) === normalizedCode)
      : null;
    if (nameConflict) errors.name = `名称已被“${nameConflict.node.name}”（${nameConflict.node.code || templateTypeName(nameConflict.type)}）使用`;
    if (codeConflict) errors.code = `编号已被“${codeConflict.node.name}”使用`;
    return errors;
  }

  function nextUniqueTemplateNodeCode(template, type, reserved = new Set()) {
    const prefixes = { L0: "CUST-L0", L1: "CUST-L1", L2: "CUST-CAP", FOCUS: "CUST-F", SERVICE: "CUST-SVC" };
    const prefix = prefixes[type] || "CUST-NODE";
    const used = new Set([
      ...templateIdentityRecords(template).map((record) => normalizeTemplateIdentity(record.node?.code, { code: true })),
      ...[...reserved].map((value) => normalizeTemplateIdentity(value, { code: true })),
    ]);
    let index = 1;
    while (used.has(normalizeTemplateIdentity(`${prefix}-${index}`, { code: true }))) index += 1;
    return `${prefix}-${index}`;
  }

  function nextUniqueTemplateNodeName(template, baseName, reserved = new Set()) {
    const used = new Set([
      ...templateIdentityRecords(template).map((record) => normalizeTemplateIdentity(record.node?.name)),
      ...[...reserved].map((value) => normalizeTemplateIdentity(value)),
    ]);
    const base = text(baseName).trim() || "未命名节点";
    if (!used.has(normalizeTemplateIdentity(base))) return base;
    let index = 2;
    while (used.has(normalizeTemplateIdentity(`${base} ${index}`))) index += 1;
    return `${base} ${index}`;
  }

  function renderTemplateDirectoryNode(type, node, { depth = 0, children = "" } = {}) {
    const selected = model.selectedTemplateNodeType === type && model.selectedTemplateNodeId === node.id;
    const expandable = Boolean(children);
    return `<div class="maturity-v40-directory-branch" style="--template-tree-depth:${depth}">
      <div class="maturity-v4-directory-node maturity-v40-directory-node ${selected ? "is-selected" : ""}" data-template-node-type="${type}" data-template-node-id="${escapeHtml(node.id)}" data-template-drop-type="${type}" data-template-drop-id="${escapeHtml(node.id)}" data-template-draggable="true" title="拖动调整位置；右键打开编辑菜单">
        <span class="maturity-v4-directory-toggle ${expandable ? "" : "is-placeholder"}" aria-hidden="true">${expandable ? "⌄" : ""}</span>
        <button type="button" data-maturity-action="select-template-node" data-template-node-type="${type}" data-template-node-id="${escapeHtml(node.id)}" aria-current="${selected ? "true" : "false"}">
          <span class="maturity-v40-node-level is-${type.toLowerCase()}">${escapeHtml(type === "FOCUS" ? "F" : type)}</span>
          <span><strong>${escapeHtml(node.name || "未命名")}</strong><small>${escapeHtml(node.code || "自定义对象")}</small></span>
        </button>
        <span class="maturity-v40-node-grip" aria-hidden="true">⠿</span>
      </div>
      ${children ? `<div class="maturity-v4-directory-children">${children}</div>` : ""}
    </div>`;
  }

  function renderTemplateDirectory(detail) {
    const template = detail.template;
    const categories = byTemplateOrder(list(template.categories));
    const capabilities = byTemplateOrder(list(template.capabilities).filter((item) => item.included !== false));
    const focuses = byTemplateOrder(list(template.focuses).filter((item) => item.included !== false));
    const renderL2 = (capability, depth) => renderTemplateDirectoryNode("L2", capability, {
      depth,
      children: focuses.filter((focus) => focus.capabilityId === capability.id).map((focus) => renderTemplateDirectoryNode("FOCUS", focus, { depth: depth + 1 })).join(""),
    });
    const renderL1 = (category, depth) => renderTemplateDirectoryNode("L1", category, {
      depth,
      children: capabilities.filter((capability) => capability.categoryId === category.id).map((capability) => renderL2(capability, depth + 1)).join(""),
    });
    const l0Rows = categories.filter((item) => categoryCapabilityLevel(item) === "L0");
    const rootL1Rows = categories.filter((item) => categoryCapabilityLevel(item) === "L1" && !item.parentId);
    return `<aside class="maturity-v40-template-directory shell-directory-pane shell-directory-pane-has-meta" aria-label="评估模板目录">
      <header class="pane-head shell-directory-head">
        <div class="shell-directory-copy"><span class="shell-directory-title">评估模板目录</span><small class="shell-directory-meta">L0 / L1 / L2 / 关注点</small></div>
        <span class="shell-directory-action" aria-label="目录节点可拖动">拖动排序</span>
      </header>
      <div class="maturity-v40-directory-help"><span aria-hidden="true">⌘</span><p>单击定位，拖动到同级重排或拖到父级移动；右键打开编辑菜单。</p></div>
      <div class="shell-directory-tree maturity-v40-directory-tree">
        ${l0Rows.map((l0) => renderTemplateDirectoryNode("L0", l0, {
          depth: 0,
          children: categories.filter((l1) => categoryCapabilityLevel(l1) === "L1" && l1.parentId === l0.id).map((l1) => renderL1(l1, 1)).join(""),
        })).join("")}
        ${rootL1Rows.map((l1) => renderL1(l1, 0)).join("")}
      </div>
    </aside>`;
  }

  function renderTemplateCanvasNode(type, node, { selected = false, note = "", mapping = null } = {}) {
    const dragId = mapping?.id || node.id;
    const dropType = mapping ? "SERVICE" : type;
    const role = mapping?.serviceRole === "PLATFORM_EVIDENCE_REFERENCE" ? "平台工具参考" : type === "SERVICE" ? "独立评估点" : note;
    return `<button class="maturity-v40-canvas-node is-${type.toLowerCase()} ${selected ? "is-selected" : ""}" type="button" data-maturity-action="select-template-node" data-template-node-type="${dropType}" data-template-node-id="${escapeHtml(dragId)}" data-template-drop-type="${dropType}" data-template-drop-id="${escapeHtml(dragId)}" data-template-draggable="true" title="拖动调整位置；右键编辑">
      <span class="maturity-v40-node-level is-${type.toLowerCase()}">${escapeHtml(type === "FOCUS" ? "F" : type === "SERVICE" ? "S" : type)}</span>
      <span><strong>${escapeHtml(node.name || "未命名")}</strong><small>${escapeHtml(node.code || "自定义对象")}${role ? ` · ${escapeHtml(role)}` : ""}</small></span>
      <i aria-hidden="true">⠿</i>
    </button>`;
  }

  function renderTemplateCanvas(detail, selected) {
    const template = detail.template;
    const context = templateSelectionContext(detail, selected);
    if (!context.capability) return `<section class="maturity-v40-template-canvas"><div class="maturity-v1-table-empty"><strong>先创建或选择一个能力 L2</strong><span>评估模板至少需要一个可用能力，才能配置关注点与安全技术服务。</span></div></section>`;
    const selectedFocusId = selected?.type === "FOCUS" ? selected.id : selected?.type === "SERVICE" ? selected.mapping.focusId : context.focus?.id;
    const selectedFocus = context.capabilityFocuses.find((item) => item.id === selectedFocusId) || context.focus;
    const mappings = byTemplateOrder(list(template.focusServiceMappings).filter((item) => item.focusId === selectedFocus?.id));
    const serviceById = new Map(list(template.services).map((item) => [item.id, item]));
    return `<section class="maturity-v40-template-canvas" aria-label="评估模板可视化编辑画布">
      <header><div><span>可视化结构</span><h3>${escapeHtml(context.capability.code || "自定义")} ${escapeHtml(context.capability.name)}</h3></div><div class="maturity-v40-canvas-legend"><span><i class="is-blue"></i>能力</span><span><i class="is-lavender"></i>关注点</span><span><i class="is-sage"></i>安全技术服务</span></div></header>
      <div class="maturity-v40-flow-canvas">
        <section class="maturity-v40-flow-lane is-hierarchy" aria-label="能力层级链">
          <header><span>01</span><strong>能力层级</strong><small>当前路径</small></header>
          <div class="maturity-v40-hierarchy-chain">
            ${context.l0 ? renderTemplateCanvasNode("L0", context.l0, { selected: selected?.type === "L0" && selected.id === context.l0.id }) : ""}
            ${context.l0 ? `<span class="maturity-v40-flow-arrow" aria-hidden="true">→</span>` : ""}
            ${context.l1 ? renderTemplateCanvasNode("L1", context.l1, { selected: selected?.type === "L1" && selected.id === context.l1.id }) : ""}
            ${context.l1 ? `<span class="maturity-v40-flow-arrow" aria-hidden="true">→</span>` : ""}
            ${renderTemplateCanvasNode("L2", context.capability, { selected: selected?.type === "L2" && selected.id === context.capability.id })}
          </div>
        </section>
        <div class="maturity-v40-flow-columns">
          <section class="maturity-v40-flow-lane is-focus" data-template-drop-type="L2" data-template-drop-id="${escapeHtml(context.capability.id)}">
            <header><span>02</span><strong>关注点</strong><small>${context.capabilityFocuses.length} 项 · 可拖动</small></header>
            <div>${context.capabilityFocuses.map((focus) => renderTemplateCanvasNode("FOCUS", focus, { selected: focus.id === selectedFocus?.id, note: `${list(template.scoreItems).filter((item) => item.focusId === focus.id).length} 个评估点` })).join("") || `<div class="maturity-v40-drop-empty">拖入关注点，或右键新增</div>`}</div>
          </section>
          <span class="maturity-v40-flow-arrow is-column" aria-hidden="true">→</span>
          <section class="maturity-v40-flow-lane is-service" data-template-drop-type="FOCUS" data-template-drop-id="${escapeHtml(selectedFocus?.id || "")}">
            <header><span>03</span><strong>安全技术服务</strong><small>${mappings.length} 项 · ${escapeHtml(selectedFocus?.name || "未选择关注点")}</small></header>
            <div>${mappings.map((mapping) => {
              const service = serviceById.get(mapping.serviceId) || { id: mapping.serviceId, name: "服务信息待补充", code: mapping.serviceId };
              return renderTemplateCanvasNode("SERVICE", service, { selected: selected?.type === "SERVICE" && selected.id === mapping.id, mapping });
            }).join("") || `<div class="maturity-v40-drop-empty">拖入服务，或右键添加服务关系</div>`}</div>
          </section>
        </div>
      </div>
    </section>`;
  }

  const TEMPLATE_MINDMAP_POSITIONS = {
    root: { x: 58, width: 210 },
    l0: { x: 346, width: 196 },
    l1: { x: 624, width: 226 },
    l2: { x: 934, width: 236 },
    focus: { x: 1260, width: 270 },
    service: { x: 1620, width: 250 },
  };
  const TEMPLATE_INLINE_CREATE_GAP = 118;

  function templateQuickChildType(type) {
    return ({ TEMPLATE: "L0", L0: "L1", L1: "L2", L2: "FOCUS", FOCUS: "SERVICE" })[type] || "";
  }

  function templateTypeName(type) {
    return ({ TEMPLATE: "自定义模板", L0: "能力 L0", L1: "能力 L1", L2: "能力 L2", FOCUS: "关注点", SERVICE: "安全技术服务" })[type] || type;
  }

  function templateCapabilityKindToken(...values) {
    for (const value of values) {
      const normalized = text(value).trim().toUpperCase();
      const prefix = normalized.match(/^([TGM])(?:$|[-._\s])/);
      const suffix = normalized.match(/(?:^|\s)([TGM])$/);
      const kind = prefix?.[1] || suffix?.[1];
      if (kind) return kind;
    }
    return "";
  }

  function templateCapabilityKind(template, capabilityOrId) {
    const capability = typeof capabilityOrId === "string"
      ? list(template.capabilities).find((item) => item.id === capabilityOrId)
      : capabilityOrId;
    if (!capability) return "T";
    const l1 = list(template.categories).find((item) => item.id === capability.categoryId);
    const l0 = list(template.categories).find((item) => item.id === l1?.parentId);
    return templateCapabilityKindToken(
      l0?.code,
      l0?.name,
      l1?.code,
      l1?.name,
      capability.code,
      capability.name,
    ) || "T";
  }

  function requiredTemplateServiceRole(template, capabilityOrId) {
    return ["G", "M"].includes(templateCapabilityKind(template, capabilityOrId))
      ? "PLATFORM_EVIDENCE_REFERENCE"
      : "ASSESSMENT_POINT";
  }

  function requiredTemplateServiceRoleForFocus(template, focusOrId) {
    const focus = typeof focusOrId === "string"
      ? list(template.focuses).find((item) => item.id === focusOrId)
      : focusOrId;
    return requiredTemplateServiceRole(template, focus?.capabilityId);
  }

  function templateServiceRoleLabel(role) {
    return role === "PLATFORM_EVIDENCE_REFERENCE" ? "平台工具参考" : "独立服务评估点";
  }

  const TEMPLATE_ELEMENT_ORIGINS = {
    standard: {
      label: "标准元素",
      shortLabel: "标准",
      description: "来自当前基础模板，内容、位置和下级结构均未调整。",
    },
    modified: {
      label: "标准修改元素",
      shortLabel: "标准修改",
      description: "基于标准元素调整了属性、位置，或增加、移除、移动了下级节点。",
    },
    custom: {
      label: "模板自建元素",
      shortLabel: "新增",
      description: "在当前模板中新建或导入，只影响此模板，不会覆盖知识库标准。",
    },
  };

  function templateRecordIsCustom(record) {
    return Boolean(
      record
      && (
        record.isCustom
        || ["CUSTOM", "WORKBOOK_IMPORT"].includes(record.sourceType)
        || record.changeAction === "ADDED"
      )
    );
  }

  function templateRecordIsChanged(record) {
    return Boolean(record && record.changeAction && record.changeAction !== "UNCHANGED");
  }

  function templateStructureRecords(template) {
    if (model.templateStructureRecordsCache?.template === template) return model.templateStructureRecordsCache.records;
    const records = [
      ...list(template.categories).map((node) => ({ type: categoryCapabilityLevel(node), node })),
      ...list(template.capabilities).map((node) => ({ type: "L2", node })),
      ...list(template.focuses).map((node) => ({ type: "FOCUS", node })),
      ...list(template.focusServiceMappings).map((mapping) => ({
        type: "SERVICE",
        mapping,
        node: list(template.services).find((service) => service.id === mapping.serviceId) || null,
      })),
    ];
    model.templateStructureRecordsCache = { template, records };
    return records;
  }

  function templateDirectChildRecords(detail, type, id) {
    const template = detail.template;
    if (type === "TEMPLATE") {
      const l0Ids = new Set(list(template.categories).filter((item) => categoryCapabilityLevel(item) === "L0").map((item) => item.id));
      return templateStructureRecords(template).filter((record) => (
        (record.type === "L0")
        || (record.type === "L1" && (!record.node.parentId || !l0Ids.has(record.node.parentId)))
      ));
    }
    if (type === "L0") {
      return list(template.categories)
        .filter((item) => categoryCapabilityLevel(item) === "L1" && item.parentId === id)
        .map((node) => ({ type: "L1", node }));
    }
    if (type === "L1") {
      return list(template.capabilities)
        .filter((item) => item.included !== false && item.categoryId === id)
        .map((node) => ({ type: "L2", node }));
    }
    if (type === "L2") {
      return list(template.focuses)
        .filter((item) => item.included !== false && item.capabilityId === id)
        .map((node) => ({ type: "FOCUS", node }));
    }
    if (type === "FOCUS") {
      return list(template.focusServiceMappings)
        .filter((mapping) => mapping.focusId === id)
        .map((mapping) => ({
          type: "SERVICE",
          mapping,
          node: list(template.services).find((service) => service.id === mapping.serviceId) || null,
        }));
    }
    return [];
  }

  function transientTemplateRemovalWasCancelled(template, entry) {
    if (entry?.changeAction !== "REMOVED") return false;
    const sourceType = text(entry.sourceType || entry.snapshot?.sourceType).toLocaleUpperCase("en-US");
    if (sourceType !== "CUSTOM" && entry.snapshot?.changeAction !== "ADDED" && !entry.snapshot?.isCustom) return false;
    return !templateStructureRecords(template).some((record) => (record.mapping?.id || record.node?.id) === entry.objectId);
  }

  function removeTransientTemplateChangeLog(template, record) {
    if (!record || (text(record.sourceType).toLocaleUpperCase("en-US") !== "CUSTOM" && record.changeAction !== "ADDED" && !record.isCustom)) return false;
    template.changeLog = list(template.changeLog).filter((entry) => entry.objectId !== record.id);
    return true;
  }

  function restoreStandardRecordChangeAction(type, node) {
    if (!node || text(node.sourceType).toLocaleUpperCase("en-US") === "CUSTOM" || node.isCustom) return false;
    const base = model.workspace?.template || {};
    const collections = { L0: "categories", L1: "categories", L2: "capabilities", FOCUS: "focuses", SERVICE: "services" };
    const fieldsByType = {
      L0: ["name", "code", "description", "parentId"],
      L1: ["name", "code", "description", "parentId"],
      L2: ["name", "code", "description", "categoryId", "isCritical", "included"],
      FOCUS: ["name", "code", "description", "capabilityId", "isCritical", "included"],
      SERVICE: ["name", "code", "description"],
    };
    const baseline = list(base[collections[type]]).find((item) => item.id === node.id);
    if (!baseline) return false;
    const matches = list(fieldsByType[type]).every((field) => JSON.stringify(node[field] ?? null) === JSON.stringify(baseline[field] ?? null));
    if (!matches) return false;
    node.changeAction = "";
    return true;
  }

  function templateNodeHasChangedStructure(detail, type, id, visited = new Set()) {
    const key = `${type}:${id}`;
    const cache = model.templateStructureChangeCache || (model.templateStructureChangeCache = new Map());
    if (cache.has(key)) return cache.get(key);
    if (visited.has(key)) return false;
    visited.add(key);
    const template = detail.template;
    const relationChanged = templateStructureRecords(template).some((record) => {
      const relation = record.mapping || record.node;
      return templateRecordIsChanged(relation)
        && [relation?.originalParentId, relation?.currentParentId].includes(id);
    });
    const removedChild = list(template.changeLog).some((entry) => (
      entry.changeAction === "REMOVED"
      && [entry.originalParentId, entry.currentParentId].includes(id)
      && !transientTemplateRemovalWasCancelled(template, entry)
    ));
    if (relationChanged || removedChild) {
      cache.set(key, true);
      return true;
    }
    const changed = templateDirectChildRecords(detail, type, id).some((child) => {
      if (templateRecordIsCustom(child.node) || templateRecordIsCustom(child.mapping)) return true;
      if (templateRecordIsChanged(child.node) || templateRecordIsChanged(child.mapping)) return true;
      return templateNodeHasChangedStructure(detail, child.type, child.mapping?.id || child.node?.id, visited);
    });
    cache.set(key, changed);
    return changed;
  }

  function templateElementOrigin(detail, type, node, mapping = null) {
    const cacheKey = `${type}:${mapping?.id || node?.id || ""}`;
    const cache = model.templateElementOriginCache || (model.templateElementOriginCache = new Map());
    if (cache.has(cacheKey)) return cache.get(cacheKey);
    const origin = ["TEMPLATE", "DRAFT"].includes(type) || templateRecordIsCustom(node) || templateRecordIsCustom(mapping)
      ? { key: "custom", ...TEMPLATE_ELEMENT_ORIGINS.custom }
      : (
      templateRecordIsChanged(node)
      || templateRecordIsChanged(mapping)
      || templateNodeHasChangedStructure(detail, type, mapping?.id || node?.id)
      )
        ? { key: "modified", ...TEMPLATE_ELEMENT_ORIGINS.modified }
        : { key: "standard", ...TEMPLATE_ELEMENT_ORIGINS.standard };
    cache.set(cacheKey, origin);
    return origin;
  }

  function templateCollapseKey(type, id) {
    return `${type}:${id}`;
  }

  function collapsedTemplateNodeKeySet() {
    if (model.collapsedTemplateNodeKeySetSource !== model.collapsedTemplateNodeKeys) {
      model.collapsedTemplateNodeKeySetSource = model.collapsedTemplateNodeKeys;
      model.collapsedTemplateNodeKeySet = new Set(list(model.collapsedTemplateNodeKeys));
    }
    return model.collapsedTemplateNodeKeySet;
  }

  function templateNodeIsCollapsed(type, id) {
    return collapsedTemplateNodeKeySet().has(templateCollapseKey(type, id));
  }

  function setTemplateNodeCollapsed(type, id, collapsed) {
    const key = templateCollapseKey(type, id);
    const keys = new Set(collapsedTemplateNodeKeySet());
    if (collapsed) keys.add(key);
    else keys.delete(key);
    model.collapsedTemplateNodeKeys = [...keys];
  }

  function defaultCollapsedTemplateNodeKeys(detail) {
    const template = detail.template;
    const capabilities = list(template.capabilities).filter((item) => item.included !== false);
    const focuses = list(template.focuses).filter((item) => item.included !== false);
    const l1WithChildren = new Set(capabilities.map((item) => item.categoryId).filter(Boolean));
    const l2WithChildren = new Set(focuses.map((item) => item.capabilityId).filter(Boolean));
    const focusWithChildren = new Set(list(template.focusServiceMappings).map((item) => item.focusId).filter(Boolean));
    return [
      ...[...l1WithChildren].map((id) => templateCollapseKey("L1", id)),
      ...[...l2WithChildren].map((id) => templateCollapseKey("L2", id)),
      ...[...focusWithChildren].map((id) => templateCollapseKey("FOCUS", id)),
    ];
  }

  function allCollapsibleTemplateNodeKeys(detail) {
    const template = detail.template;
    const categories = list(template.categories);
    const capabilities = list(template.capabilities).filter((item) => item.included !== false);
    const focuses = list(template.focuses).filter((item) => item.included !== false);
    const mappings = list(template.focusServiceMappings);
    const l0Ids = new Set(categories.filter((item) => categoryCapabilityLevel(item) === "L0").map((item) => item.id));
    const l1Ids = new Set(categories.filter((item) => categoryCapabilityLevel(item) === "L1").map((item) => item.id));
    const l0WithChildren = new Set(categories.filter((item) => l1Ids.has(item.id) && l0Ids.has(item.parentId)).map((item) => item.parentId));
    const l1WithChildren = new Set(capabilities.map((item) => item.categoryId).filter((id) => l1Ids.has(id)));
    const l2WithChildren = new Set(focuses.map((item) => item.capabilityId).filter(Boolean));
    const focusWithChildren = new Set(mappings.map((item) => item.focusId).filter(Boolean));
    const hasRootChildren = categories.length > 0 || capabilities.length > 0 || list(template.looseNodes).length > 0;
    return [
      ...(hasRootChildren ? [templateCollapseKey("TEMPLATE", template.id)] : []),
      ...[...l0WithChildren].map((id) => templateCollapseKey("L0", id)),
      ...[...l1WithChildren].map((id) => templateCollapseKey("L1", id)),
      ...[...l2WithChildren].map((id) => templateCollapseKey("L2", id)),
      ...[...focusWithChildren].map((id) => templateCollapseKey("FOCUS", id)),
    ];
  }

  function setTemplateCollapsePreset(detail, preset) {
    model.collapsedTemplateNodeKeys = preset === "L1" ? defaultCollapsedTemplateNodeKeys(detail) : [];
  }

  function expandTemplateAncestors(detail, record) {
    if (!record) return;
    const template = detail.template;
    const keys = new Set(list(model.collapsedTemplateNodeKeys));
    const expand = (type, id) => {
      if (id) keys.delete(templateCollapseKey(type, id));
    };
    expand("TEMPLATE", template.id);
    let focus = null;
    let capability = null;
    let l1 = null;
    if (record.type === "SERVICE") focus = list(template.focuses).find((item) => item.id === record.mapping?.focusId);
    if (record.type === "FOCUS") focus = record.node;
    if (record.type === "L2") capability = record.node;
    if (focus) {
      expand("FOCUS", focus.id);
      capability = list(template.capabilities).find((item) => item.id === focus.capabilityId);
    }
    if (capability) {
      expand("L2", capability.id);
      l1 = list(template.categories).find((item) => item.id === capability.categoryId);
    }
    if (record.type === "L1") l1 = record.node;
    if (l1) {
      expand("L1", l1.id);
      expand("L0", l1.parentId);
    }
    if (record.type === "L0") expand("L0", record.id);
    model.collapsedTemplateNodeKeys = [...keys];
  }

  function renderTemplateCollapseButton(type, id, { x, y, width, childCount = 0, expanded = false }) {
    if (!childCount) return "";
    const actionName = expanded ? "收起" : "展开";
    return `<button class="maturity-v42-node-toggle is-${type.toLowerCase()} ${expanded ? "is-expanded" : ""}" type="button"
      style="left:${Math.round(x + width - 12)}px;top:${Math.round(y + 13)}px"
      data-maturity-action="toggle-template-node-collapse"
      data-template-node-type="${type}"
      data-template-node-id="${escapeHtml(id)}"
      aria-expanded="${expanded ? "true" : "false"}"
      aria-label="${actionName}${escapeHtml(templateTypeName(type))}下的 ${childCount} 个直接下级"
      title="${actionName}下级节点">
      <span aria-hidden="true">›</span>
    </button>`;
  }

  function renderTemplateInlineNode() {
    const inline = model.templateInlineCreate;
    if (!inline) return "";
    return `<div class="maturity-v42-inline-node is-${inline.nodeType.toLowerCase()}"
      style="left:${Math.round(inline.to.x)}px;top:${Math.round(inline.to.y)}px;width:${Math.round(inline.to.width)}px"
      data-template-inline-create>
      <span class="maturity-v41-node-badge">${escapeHtml(templateTypeName(inline.nodeType))}</span>
      <span><strong>${escapeHtml(inline.name || `新增${templateTypeName(inline.nodeType)}`)}</strong><small>${escapeHtml(inline.relationLabel)}</small></span>
      <span class="maturity-v50-inline-pending">待确认</span>
    </div>`;
  }

  function renderTemplateMindmapNode(detail, type, node, { x, y, width, selected = false, mapping = null, note = "", childCount = 0, expanded = false }) {
    const dragId = mapping?.id || node.id;
    const dropType = mapping ? "SERVICE" : type;
    const draftType = type === "DRAFT" ? node.nodeType || "FOCUS" : type;
    const badge = type === "DRAFT" ? `待吸附 · ${draftType}` : type === "FOCUS" ? "关注点" : type === "SERVICE" ? "服务" : type;
    const role = mapping?.serviceRole === "PLATFORM_EVIDENCE_REFERENCE" ? "平台工具参考" : note;
    const origin = templateElementOrigin(detail, type, node, mapping);
    const nodeButton = `<button class="maturity-v41-mindmap-node is-${type.toLowerCase()} is-origin-${origin.key} ${selected ? "is-selected" : ""}" type="button"
      style="left:${Math.round(x)}px;top:${Math.round(y)}px;width:${Math.round(width)}px"
      data-maturity-action="select-template-node"
      data-template-node-type="${dropType}"
      data-template-node-id="${escapeHtml(dragId)}"
      data-template-drop-type="${dropType}"
      data-template-drop-id="${escapeHtml(dragId)}"
      data-template-origin-label="${escapeHtml(origin.shortLabel)}"
      data-template-draggable="true"
      title="${escapeHtml(origin.label)}：${escapeHtml(origin.description)} ${type === "DRAFT" ? "先编辑节点类型，再拖到合法父级完成吸附。" : "拖动节点调整顺序或归属；右键编辑、复制。"}">
      <span class="maturity-v41-node-badge">${escapeHtml(badge)}</span>
      <span><strong>${escapeHtml(node.name || "未命名")}</strong><small>${escapeHtml(node.code || "自定义对象")}${role ? ` · ${escapeHtml(role)}` : ""}</small></span>
      <i aria-hidden="true">⠿</i>
    </button>`;
    return `${nodeButton}${renderTemplateCollapseButton(dropType, dragId, { x, y, width, childCount, expanded })}`;
  }

  function renderTemplateMindmapConnector(from, to, tone = "ability", provisional = false) {
    const startX = from.x + from.width;
    const startY = from.y + 26;
    const endX = to.x;
    const endY = to.y + 26;
    const bend = Math.max(42, (endX - startX) * 0.48);
    return `<path class="is-${tone}${provisional ? " is-provisional" : ""}" d="M ${startX} ${startY} C ${startX + bend} ${startY}, ${endX - bend} ${endY}, ${endX} ${endY}" />`;
  }

  function templateMindmapLayout(detail, selected) {
    const template = detail.template;
    const inlineCreate = model.templateInlineCreate?.projectId === detail.project.id ? model.templateInlineCreate : null;
    const cacheKey = [
      detail.project.id,
      Number(detail.templateRenderRevision || 0),
      list(model.collapsedTemplateNodeKeys).join("|"),
      inlineCreate ? `${inlineCreate.parentType}:${inlineCreate.parentId}:${inlineCreate.nodeType}` : "",
    ].join("::");
    if (model.templateMindmapLayoutCache?.key === cacheKey) return model.templateMindmapLayoutCache.layout;
    const context = templateSelectionContext(detail, null);
    const categories = context.categories;
    const capabilities = context.capabilities;
    const focuses = context.focuses;
    const serviceById = new Map(list(template.services).map((item) => [item.id, item]));
    const positions = TEMPLATE_MINDMAP_POSITIONS;
    let cursorY = 76;
    const l0Layouts = [];
    const l1Layouts = [];
    const l2Layouts = [];
    const focusLayouts = [];
    const nodeLayouts = new Map();
    const l0Rows = categories.filter((item) => categoryCapabilityLevel(item) === "L0");
    const l1Rows = categories.filter((item) => categoryCapabilityLevel(item) === "L1");
    const l0Ids = new Set(l0Rows.map((item) => item.id));
    const l1Ids = new Set(l1Rows.map((item) => item.id));
    const groupBy = (rows, keyOf) => rows.reduce((groups, item) => {
      const key = keyOf(item) || "";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
      return groups;
    }, new Map());
    const l1ByParent = groupBy(l1Rows, (item) => item.parentId);
    const l2ByParent = groupBy(capabilities, (item) => item.categoryId);
    const focusByParent = groupBy(focuses, (item) => item.capabilityId);
    const mappingsByFocus = groupBy(byTemplateOrder(list(template.focusServiceMappings)), (item) => item.focusId);
    const childL1Rows = (l0Id) => l1ByParent.get(l0Id) || [];
    const childL2Rows = (l1Id) => l2ByParent.get(l1Id) || [];
    const childFocusRows = (l2Id) => focusByParent.get(l2Id) || [];
    const collapsed = (type, id) => templateNodeIsCollapsed(type, id);
    const reservesInlineGap = (parentType, parentId, nodeType) => Boolean(
      inlineCreate
      && inlineCreate.parentType === parentType
      && inlineCreate.parentId === parentId
      && inlineCreate.nodeType === nodeType
    );
    const midpointY = (rows, fallbackY) => rows.length
      ? ((rows[0].y + 26) + (rows[rows.length - 1].y + 26)) / 2 - 26
      : fallbackY;
    const registerLayout = (type, id, layout) => {
      nodeLayouts.set(`${type}:${id}`, layout);
      return layout;
    };

    const allocateFocus = (focus, parentId) => {
      const mappings = mappingsByFocus.get(focus.id) || [];
      const expanded = mappings.length > 0 && !collapsed("FOCUS", focus.id);
      const visibleMappings = expanded ? mappings : [];
      const groupHeight = Math.max(58, Math.max(1, visibleMappings.length) * 58);
      const services = visibleMappings.map((mapping, index) => ({
        mapping,
        service: serviceById.get(mapping.serviceId) || { id: mapping.serviceId, name: "服务信息待补充", code: mapping.serviceId },
        x: positions.service.x,
        y: cursorY + index * 58,
        width: positions.service.width,
      }));
      const layout = {
        focus,
        parentId,
        mappings,
        childCount: mappings.length,
        expanded,
        services,
        x: positions.focus.x,
        y: cursorY + Math.max(0, (groupHeight - 52) / 2),
        width: positions.focus.width,
      };
      focusLayouts.push(layout);
      registerLayout("FOCUS", focus.id, layout);
      services.forEach((serviceLayout) => registerLayout("SERVICE", serviceLayout.mapping.id, serviceLayout));
      cursorY += groupHeight + 14;
      if (reservesInlineGap("FOCUS", focus.id, "SERVICE")) cursorY += TEMPLATE_INLINE_CREATE_GAP;
      return layout;
    };

    const allocateL2 = (capability, parentId) => {
      const startY = cursorY;
      const childRows = childFocusRows(capability.id);
      const expanded = childRows.length > 0 && !collapsed("L2", capability.id);
      const children = expanded ? childRows.map((focus) => allocateFocus(focus, capability.id)) : [];
      if (!children.length) cursorY += 66;
      const layout = {
        node: capability,
        parentId,
        childCount: childRows.length,
        expanded,
        x: positions.l2.x,
        y: midpointY(children, startY),
        width: positions.l2.width,
      };
      l2Layouts.push(layout);
      registerLayout("L2", capability.id, layout);
      cursorY += 20;
      if (reservesInlineGap("L2", capability.id, "FOCUS")) cursorY += TEMPLATE_INLINE_CREATE_GAP;
      return layout;
    };

    const allocateL1 = (category, parentId = "") => {
      const startY = cursorY;
      const childRows = childL2Rows(category.id);
      const expanded = childRows.length > 0 && !collapsed("L1", category.id);
      const children = expanded ? childRows.map((capability) => allocateL2(capability, category.id)) : [];
      if (!children.length) cursorY += 66;
      const layout = {
        node: category,
        parentId,
        childCount: childRows.length,
        expanded,
        x: positions.l1.x,
        y: midpointY(children, startY),
        width: positions.l1.width,
      };
      l1Layouts.push(layout);
      registerLayout("L1", category.id, layout);
      cursorY += 26;
      if (reservesInlineGap("L1", category.id, "L2")) cursorY += TEMPLATE_INLINE_CREATE_GAP;
      return layout;
    };

    const allocateL0 = (category) => {
      const startY = cursorY;
      const childRows = childL1Rows(category.id);
      const expanded = childRows.length > 0 && !collapsed("L0", category.id);
      const children = expanded ? childRows.map((l1) => allocateL1(l1, category.id)) : [];
      if (!children.length) cursorY += 66;
      const layout = {
        node: category,
        parentId: template.id,
        childCount: childRows.length,
        expanded,
        x: positions.l0.x,
        y: midpointY(children, startY),
        width: positions.l0.width,
      };
      l0Layouts.push(layout);
      registerLayout("L0", category.id, layout);
      cursorY += 34;
      if (reservesInlineGap("L0", category.id, "L1")) cursorY += TEMPLATE_INLINE_CREATE_GAP;
      return layout;
    };

    const rootL1Rows = l1Rows.filter((item) => !item.parentId || !l0Ids.has(item.parentId));
    const orphanCapabilityRows = capabilities.filter((item) => !l1Ids.has(item.categoryId));
    const rootChildCount = l0Rows.length + rootL1Rows.length + orphanCapabilityRows.length;
    const rootExpanded = rootChildCount > 0 && !collapsed("TEMPLATE", template.id);
    const topLevelLayouts = [];
    if (rootExpanded) {
      topLevelLayouts.push(...l0Rows.map(allocateL0));
      rootL1Rows.forEach((l1) => topLevelLayouts.push(allocateL1(l1, template.id)));
      orphanCapabilityRows.forEach((capability) => topLevelLayouts.push(allocateL2(capability, template.id)));
    }
    if (
      reservesInlineGap("TEMPLATE", template.id, "L0")
      || reservesInlineGap("TEMPLATE", template.id, "L1")
    ) cursorY += TEMPLATE_INLINE_CREATE_GAP;
    const stageHeight = Math.max(720, cursorY + 64);
    const root = registerLayout("TEMPLATE", template.id, {
      ...positions.root,
      y: midpointY(topLevelLayouts, stageHeight / 2 - 26),
      childCount: rootChildCount,
      expanded: rootExpanded,
    });
    const layout = {
      context,
      positions,
      root,
      l0Layouts,
      l1Layouts,
      l2Layouts,
      focusLayouts,
      nodeLayouts,
      stageHeight,
      stageWidth: 1940,
    };
    model.templateMindmapLayoutCache = { key: cacheKey, layout };
    return layout;
  }

  function maturityAdaptiveScale() {
    const scale = Number(document.documentElement?.dataset?.sapdUiScale);
    return Number.isFinite(scale) && scale > 0 ? scale : 1;
  }

  function maturityLogicalPoint(clientX, clientY, origin = { left: 0, top: 0 }, adaptiveScale = maturityAdaptiveScale()) {
    const scale = Number.isFinite(Number(adaptiveScale)) && Number(adaptiveScale) > 0 ? Number(adaptiveScale) : 1;
    return {
      x: (Number(clientX) - Number(origin?.left || 0)) / scale,
      y: (Number(clientY) - Number(origin?.top || 0)) / scale,
    };
  }

  function maturityLogicalRectSize(rect, adaptiveScale = maturityAdaptiveScale()) {
    const scale = Number.isFinite(Number(adaptiveScale)) && Number(adaptiveScale) > 0 ? Number(adaptiveScale) : 1;
    return {
      width: Number(rect?.width || 0) / scale,
      height: Number(rect?.height || 0) / scale,
    };
  }

  function maturityContextMenuPosition(clientX, clientY, { widthInset = 238, heightInset = 264 } = {}, adaptiveScale = maturityAdaptiveScale()) {
    const point = maturityLogicalPoint(clientX, clientY, undefined, adaptiveScale);
    const viewport = maturityLogicalRectSize({ width: window.innerWidth, height: window.innerHeight }, adaptiveScale);
    return {
      x: Math.max(12, Math.min(Math.max(12, viewport.width - widthInset), point.x)),
      y: Math.max(12, Math.min(Math.max(12, viewport.height - heightInset), point.y)),
    };
  }

  function fitMaturityContextMenuToViewport(menu, { viewportMargin = 12 } = {}) {
    if (!menu?.getBoundingClientRect) return false;
    const rect = menu.getBoundingClientRect();
    const viewportHeight = Number(window.innerHeight || 0);
    if (!viewportHeight || !Number.isFinite(rect.top) || !Number.isFinite(rect.bottom)) return false;
    const scale = maturityAdaptiveScale();
    const minimumTop = Math.max(0, Number(viewportMargin || 0));
    const maximumBottom = Math.max(minimumTop, viewportHeight - minimumTop);
    let nextPhysicalTop = rect.top;
    if (rect.bottom > maximumBottom) nextPhysicalTop -= rect.bottom - maximumBottom;
    if (nextPhysicalTop < minimumTop) nextPhysicalTop = minimumTop;
    const currentLogicalTop = Number.parseFloat(menu.style.top);
    const logicalTop = Number.isFinite(currentLogicalTop) ? currentLogicalTop : rect.top / scale;
    const nextLogicalTop = logicalTop + (nextPhysicalTop - rect.top) / scale;
    if (Math.abs(nextLogicalTop - logicalTop) > 0.01) menu.style.top = `${Math.max(0, nextLogicalTop)}px`;
    return true;
  }

  function maturityLogicalWheelDelta(delta, deltaMode, viewport, adaptiveScale = maturityAdaptiveScale()) {
    const scale = Number.isFinite(Number(adaptiveScale)) && Number(adaptiveScale) > 0 ? Number(adaptiveScale) : 1;
    const rawViewportHeight = viewport?.getBoundingClientRect?.().height || window.innerHeight || scale;
    const rawUnit = deltaMode === 1 ? 16 * scale : deltaMode === 2 ? Math.max(rawViewportHeight, scale) : 1;
    return Number(delta || 0) * rawUnit / scale;
  }

  function closestTemplateContextTarget(event, selector) {
    const direct = event.target?.closest?.(selector);
    if (direct) return direct;
    const path = typeof event.composedPath === "function" ? event.composedPath() : [];
    for (const candidate of path) {
      if (candidate?.matches?.(selector)) return candidate;
      const ancestor = candidate?.closest?.(selector);
      if (ancestor) return ancestor;
    }
    const hit = Number.isFinite(event.clientX) && Number.isFinite(event.clientY)
      ? document.elementFromPoint(event.clientX, event.clientY)
      : null;
    return hit?.closest?.(selector) || null;
  }

  function positionTemplateMindmapViewport(detail, selected, { fit = false } = {}) {
    const viewport = model.root?.querySelector("[data-template-mindmap-viewport]");
    const stage = viewport?.querySelector("[data-template-mindmap-stage]");
    if (!viewport || !stage || !detail) return false;
    const layout = templateMindmapLayout(detail, selected);
    const rect = viewport.getBoundingClientRect();
    const adaptiveScale = maturityAdaptiveScale();
    const logicalRect = maturityLogicalRectSize(rect, adaptiveScale);
    if (!logicalRect.width || !logicalRect.height) return false;
    const toolbarRect = viewport.querySelector(".maturity-v41-mindmap-toolbar")?.getBoundingClientRect();
    const toolbarHeight = maturityLogicalRectSize(toolbarRect, adaptiveScale).height || 58;
    const toolbarInset = Math.min(logicalRect.height * 0.32, Math.max(78, toolbarHeight + 24));
    const usableHeight = Math.max(180, logicalRect.height - toolbarInset);
    const zoom = fit
      ? Math.max(0.05, Math.min(0.82, Math.min((logicalRect.width - 52) / layout.stageWidth, (usableHeight - 36) / layout.stageHeight)))
      : Math.max(0.05, Math.min(1.3, Number(model.templateMindmapZoom || 0.5)));
    const target = templateLayoutNode(layout, selected?.type || "TEMPLATE", selected?.id || detail.template.id) || layout.root;
    model.templateMindmapZoom = Math.round(zoom * 100) / 100;
    if (fit) {
      model.templateMindmapPanX = Math.round((logicalRect.width - layout.stageWidth * model.templateMindmapZoom) / 2);
      model.templateMindmapPanY = Math.round(toolbarInset + (usableHeight - layout.stageHeight * model.templateMindmapZoom) / 2);
    } else {
      const anchorX = target === layout.root
        ? 34 + target.width * model.templateMindmapZoom / 2
        : logicalRect.width * 0.58;
      model.templateMindmapPanX = Math.round(anchorX - (target.x + target.width / 2) * model.templateMindmapZoom);
      model.templateMindmapPanY = Math.round(toolbarInset + usableHeight / 2 - (target.y + 26) * model.templateMindmapZoom);
    }
    stage.style.transform = `translate(${model.templateMindmapPanX}px, ${model.templateMindmapPanY}px) scale(${model.templateMindmapZoom})`;
    const output = model.root?.querySelector(".maturity-v41-mindmap-tools output");
    if (output) output.textContent = `${Math.round(model.templateMindmapZoom * 100)}%`;
    return true;
  }

  function renderTemplateMindmap(detail, selected) {
    const layout = templateMindmapLayout(detail, selected);
    const {
      context,
      root,
      l0Layouts,
      l1Layouts,
      l2Layouts,
      focusLayouts,
      stageHeight,
      stageWidth,
    } = layout;
    const scoreItemCountByFocus = list(detail.template.scoreItems).reduce((counts, item) => {
      counts.set(item.focusId, Number(counts.get(item.focusId) || 0) + 1);
      return counts;
    }, new Map());
    const connectors = [];
    l0Layouts.forEach((item) => connectors.push(renderTemplateMindmapConnector(root, item, "root")));
    l1Layouts.forEach((item) => {
      const parent = item.parentId === detail.template.id ? root : templateLayoutNode(layout, "L0", item.parentId);
      if (parent) connectors.push(renderTemplateMindmapConnector(parent, item, parent === root ? "root" : "ability"));
    });
    l2Layouts.forEach((item) => {
      const parent = item.parentId === detail.template.id ? root : templateLayoutNode(layout, "L1", item.parentId);
      if (parent) connectors.push(renderTemplateMindmapConnector(parent, item, parent === root ? "root" : "ability"));
    });
    focusLayouts.forEach((focusLayout) => {
      const parent = templateLayoutNode(layout, "L2", focusLayout.parentId);
      if (parent) connectors.push(renderTemplateMindmapConnector(parent, focusLayout, "focus"));
      focusLayout.services.forEach((serviceLayout) => connectors.push(renderTemplateMindmapConnector(focusLayout, serviceLayout, "service")));
    });
    const inline = model.templateInlineCreate?.projectId === detail.project.id ? model.templateInlineCreate : null;
    if (inline) connectors.push(renderTemplateMindmapConnector(inline.from, inline.to, inline.tone, true));
    const focusNodes = focusLayouts.map((focusLayout) => {
      const itemCount = Number(scoreItemCountByFocus.get(focusLayout.focus.id) || 0);
      const node = renderTemplateMindmapNode(detail, "FOCUS", focusLayout.focus, {
        ...focusLayout,
        selected: selected?.type === "FOCUS" && selected.id === focusLayout.focus.id,
        note: focusLayout.mappings.length ? `${itemCount} 个评估点 · ${focusLayout.expanded ? "服务已展开" : `${focusLayout.mappings.length} 项服务已收起`}` : `${itemCount} 个评估点`,
      });
      const serviceNodes = focusLayout.services.map((serviceLayout) => renderTemplateMindmapNode(detail, "SERVICE", serviceLayout.service, {
        ...serviceLayout,
        selected: selected?.type === "SERVICE" && selected.id === serviceLayout.mapping.id,
        mapping: serviceLayout.mapping,
        note: serviceLayout.mapping.scopeCode || "",
      })).join("");
      return `${node}${serviceNodes}`;
    }).join("");
    const l0Nodes = l0Layouts.map((item) => renderTemplateMindmapNode(detail, "L0", item.node, {
      ...item,
      selected: selected?.type === "L0" && selected.id === item.node.id,
      note: `${item.childCount} 个 L1`,
    })).join("");
    const l1Nodes = l1Layouts.map((item) => renderTemplateMindmapNode(detail, "L1", item.node, {
      ...item,
      selected: selected?.type === "L1" && selected.id === item.node.id,
      note: `${item.childCount} 个 L2`,
    })).join("");
    const l2Nodes = l2Layouts.map((item) => renderTemplateMindmapNode(detail, "L2", item.node, {
      ...item,
      selected: selected?.type === "L2" && selected.id === item.node.id,
      note: `${item.childCount} 个关注点`,
    })).join("");
    const looseNodes = list(detail.template.looseNodes).map((node) => renderTemplateMindmapNode(detail, "DRAFT", node, {
      x: Number(node.x || 420),
      y: Number(node.y || 140),
      width: 238,
      selected: selected?.type === "DRAFT" && selected.id === node.id,
      note: "拖到任意合法层级吸附",
    })).join("");
    const renderedStageHeight = Math.max(stageHeight, Number(inline?.to?.y || 0) + 110);
    return `<div class="maturity-v41-mindmap-stage" data-template-mindmap-stage
      data-template-layout-mode="full-tree"
      style="width:${stageWidth}px;height:${renderedStageHeight}px;transform:translate(${Number(model.templateMindmapPanX || 0)}px, ${Number(model.templateMindmapPanY || 0)}px) scale(${Number(model.templateMindmapZoom || 0.5)})">
      <svg class="maturity-v41-mindmap-links" width="${stageWidth}" height="${renderedStageHeight}" viewBox="0 0 ${stageWidth} ${renderedStageHeight}" aria-hidden="true">${connectors.join("")}</svg>
      <button class="maturity-v41-mindmap-root is-origin-custom ${selected?.type === "TEMPLATE" ? "is-selected" : ""}" type="button"
        style="left:${root.x}px;top:${root.y}px;width:${root.width}px"
        data-maturity-action="select-template-node"
        data-template-node-type="TEMPLATE"
        data-template-node-id="${escapeHtml(detail.template.id)}"
        data-template-drop-type="TEMPLATE"
        data-template-drop-id="${escapeHtml(detail.template.id)}"
        data-template-origin-label="${escapeHtml(TEMPLATE_ELEMENT_ORIGINS.custom.shortLabel)}"
        title="基础模板副本；右键编辑或复制完整模板">
        <span>自定义评估模板</span><strong>${escapeHtml(displayTemplateName(detail))}</strong>
        <small>${context.capabilities.length} 个 L2 · ${context.focuses.length} 个关注点</small>
      </button>
      ${renderTemplateCollapseButton("TEMPLATE", detail.template.id, root)}
      ${l0Nodes}
      ${l1Nodes}
      ${l2Nodes}
      ${focusNodes}
      ${looseNodes}
      ${inline ? renderTemplateInlineNode() : ""}
    </div>`;
  }

  function customGenericRubricReference() {
    return model.workspace?.customGenericRubric || {};
  }

  function renderTemplateInlineCreateInspector(detail, inline) {
    const errors = model.templateInlineErrors || {};
    const isService = inline.nodeType === "SERVICE";
    const focus = isService ? list(detail.template.focuses).find((item) => item.id === inline.parentId) : null;
    const capability = focus ? list(detail.template.capabilities).find((item) => item.id === focus.capabilityId) : null;
    const role = capability ? requiredTemplateServiceRole(detail.template, capability) : "";
    const kind = capability ? templateCapabilityKind(detail.template, capability) : "";
    const field = (name, label, value, input) => {
      const error = errors[name];
      const describedBy = error ? `maturityTemplateInline${name[0].toUpperCase()}${name.slice(1)}Error` : "";
      return `<label class="${error ? "is-invalid" : ""}"><span>${escapeHtml(label)} <b>必填</b></span>${input({
        value,
        invalid: error ? "true" : "false",
        describedBy,
      })}${error ? `<small id="${describedBy}" class="maturity-v50-field-error">${escapeHtml(error)}</small>` : ""}</label>`;
    };
    const nameField = field("name", "节点名称", inline.name || "", ({ value, invalid, describedBy }) => `<input id="maturityTemplateInlineName" value="${escapeHtml(value)}" placeholder="输入${escapeHtml(templateTypeName(inline.nodeType))}名称" autocomplete="off" aria-invalid="${invalid}"${describedBy ? ` aria-describedby="${describedBy}"` : ""} />`);
    const codeField = field("code", "节点编号", inline.code || "", ({ value, invalid, describedBy }) => `<input id="maturityTemplateInlineCode" value="${escapeHtml(value)}" placeholder="例如 ${escapeHtml(nextUniqueTemplateNodeCode(detail.template, inline.nodeType))}" autocomplete="off" aria-invalid="${invalid}"${describedBy ? ` aria-describedby="${describedBy}"` : ""} />`);
    const definitionField = `<label class="maturity-v51-definition-field"><span>节点定义 <b>可选</b></span><textarea id="maturityTemplateInlineDescription" rows="5" placeholder="说明该节点的业务范围、目标和边界">${escapeHtml(inline.description || "")}</textarea><small>定义随当前自定义模板保存，不会覆盖知识库标准。</small></label>`;
    const scopeField = !isService ? "" : field("scopeCode", "服务作用域", inline.scopeCode || "", ({ value, invalid, describedBy }) => `<select id="maturityTemplateInlineScope" aria-invalid="${invalid}"${describedBy ? ` aria-describedby="${describedBy}"` : ""}><option value="">请选择作用域</option>${list(detail.template.scopes).map((scope) => `<option value="${escapeHtml(scope.code)}"${scope.code === value ? " selected" : ""}>${escapeHtml(scope.code)} ${escapeHtml(scope.name)}</option>`).join("")}</select>`);
    return `<div class="maturity-v40-inspector-content maturity-v50-create-inspector">
      <header><div><span>新增${escapeHtml(templateTypeName(inline.nodeType))}</span><h3>${escapeHtml(inline.name || "未确认节点")}</h3></div><span class="maturity-v50-draft-status">待确认</span></header>
      <p>确认前仅作为画布草稿，不会写入模板结构，也不会改变上级节点状态。</p>
      <div class="maturity-v40-inspector-fields">${nameField}${codeField}${definitionField}${scopeField}${isService ? `<div class="maturity-v49-readonly-role"><span>服务角色（系统判定）</span><strong>${escapeHtml(templateServiceRoleLabel(role))}</strong><small>${kind === "T" ? "安全技术能力 T：服务作为独立评估点" : `${kind || "G/M"} 类治理/管理能力：服务仅作平台工具参考`}</small></div>` : ""}</div>
      <footer class="maturity-v50-inspector-actions"><button type="button" data-maturity-action="cancel-template-inline-create">取消</button><button class="is-primary" type="button" data-maturity-action="commit-template-inline-create" aria-label="确定新增节点">确认新增</button></footer>
    </div>`;
  }

  function saveTemplateNodeProperties(detail) {
    const selected = selectedTemplateNode(detail);
    const panel = model.root?.querySelector(".maturity-v40-template-inspector");
    if (!selected || !panel || detail?.project?.readOnly) return false;
    const record = selected.node;
    const control = (selector) => panel.querySelector(selector);
    const valueOf = (selector, fallback = "") => control(selector)?.value ?? fallback;
    const status = panel.querySelector(".maturity-v52-node-save-status");
    const fail = (message, target = null) => {
      if (status) {
        status.textContent = message;
        status.classList.remove("is-saved");
        status.classList.add("is-error");
      }
      target?.setAttribute("aria-invalid", "true");
      target?.focus();
      return false;
    };

    if (selected.type === "TEMPLATE") {
      const nameControl = control('[data-template-root-field="name"]');
      const name = detail.project.templateWorkspace
        ? standardCustomTemplateName(nameControl?.value)
        : standardProjectTemplateName(detail.project.name);
      if (!name) return fail("请输入模板名称", nameControl);
      detail.template.name = name;
      detail.template.description = valueOf('[data-template-root-field="description"]');
      detail.project.templateName = name;
      if (detail.project.templateWorkspace) detail.project.name = name;
    } else {
      const fieldMap = {
        DRAFT: { field: "templateLooseField", id: "looseId" },
        L0: { field: "templateCategoryField", id: "categoryId" },
        L1: { field: "templateCategoryField", id: "categoryId" },
        L2: { field: "templateCapabilityField", id: "capabilityId" },
        FOCUS: { field: "templateFocusField", id: "focusId" },
        SERVICE: { field: "templateServiceField", id: "serviceId" },
      };
      const attributes = fieldMap[selected.type];
      if (!attributes) return false;
      const selector = (field) => `[data-${attributes.field.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}="${field}"]`;
      const nameControl = control(selector("name"));
      const codeControl = control(selector("code"));
      const name = text(nameControl?.value).trim();
      const code = text(codeControl?.value).trim();
      const errors = validateTemplateNodeIdentity(detail.template, { id: record.id, name, code });
      if (errors.name) return fail(errors.name, nameControl);
      if (errors.code) return fail(errors.code, codeControl);
      const scopeControl = selected.type === "SERVICE" ? control('[data-template-mapping-field="scopeCode"]') : null;
      const scopeCode = selected.type === "SERVICE" ? text(scopeControl?.value).trim() : "";
      if (selected.type === "SERVICE" && !scopeCode) return fail("请选择服务作用域", scopeControl);
      nameControl?.removeAttribute("aria-invalid");
      codeControl?.removeAttribute("aria-invalid");
      record.name = name;
      record.code = code;
      record.description = valueOf(selector("description"));
      const collection = ["L0", "L1"].includes(selected.type)
        ? "categories"
        : selected.type === "L2"
          ? "capabilities"
          : selected.type === "FOCUS"
            ? "focuses"
            : selected.type === "SERVICE"
              ? "services"
              : "";
      const baseRecord = collection ? list(model.workspace?.template?.[collection]).find((item) => item.id === record.id) : null;
      record.definitionOverridden = baseRecord
        ? text(record.description) !== text(baseRecord.description)
        : Boolean(text(record.description).trim());
      if (selected.type === "DRAFT") {
        record.nodeType = valueOf(selector("nodeType"), record.nodeType || "FOCUS");
      } else {
        record.changeAction = record.changeAction === "ADDED" ? "ADDED" : "MODIFIED";
      }
      if (selected.type === "SERVICE") {
        const scope = list(detail.template.scopes).find((item) => item.code === scopeCode) || {};
        selected.mapping.scopeCode = scopeCode;
        selected.mapping.scopeName = scope.name || scopeCode;
        selected.mapping.changeAction = selected.mapping.changeAction === "ADDED" ? "ADDED" : "MODIFIED";
        record.scopeCode = scopeCode;
        record.scopeName = scope.name || scopeCode;
        list(detail.template.scoreItems).filter((item) => item.sourceMappingId === selected.mapping.id).forEach((item) => {
          item.scopeCode = scopeCode;
          item.scopeName = scope.name || scopeCode;
        });
      }
    }

    markTemplateDirty(detail);
    if (detail.localSaveState === "error") {
      model.templateInspectorSaveMessage = "保存失败，请重试";
      model.templateInspectorOpen = true;
      render();
      window.setTimeout(() => model.root?.querySelector('[data-maturity-action="confirm-template-node-properties"]')?.focus(), 0);
      return false;
    }
    model.templateInspectorSaveMessage = "";
    model.templateInspectorOpen = false;
    model.toast = "节点属性已保存，详情栏已关闭";
    model.toastTone = "success";
    model.toastRoute = normalizedRoute();
    render();
    return true;
  }

  function renderTemplateNodeInspector(detail, selected) {
    if (model.templateInlineCreate?.projectId === detail?.project?.id) return renderTemplateInlineCreateInspector(detail, model.templateInlineCreate);
    if (!selected) return `<div class="maturity-v1-table-empty">选择目录或画布节点后编辑属性。</div>`;
    const template = detail.template;
    const typeNames = { TEMPLATE: "自定义模板", DRAFT: "自由节点", L0: "能力 L0", L1: "能力 L1", L2: "能力 L2", FOCUS: "关注点", SERVICE: "安全技术服务" };
    const record = selected.node;
    const origin = templateElementOrigin(detail, selected.type, record, selected.mapping);
    const serviceFocus = selected.type === "SERVICE"
      ? list(template.focuses).find((item) => item.id === selected.mapping.focusId)
      : null;
    const serviceCapability = serviceFocus
      ? list(template.capabilities).find((item) => item.id === serviceFocus.capabilityId)
      : null;
    const serviceCapabilityKind = serviceCapability ? templateCapabilityKind(template, serviceCapability) : "";
    const serviceRole = serviceFocus ? requiredTemplateServiceRoleForFocus(template, serviceFocus) : "";
    const baseCollection = ["L0", "L1"].includes(selected.type)
      ? "categories"
      : selected.type === "L2"
        ? "capabilities"
        : selected.type === "FOCUS"
          ? "focuses"
          : selected.type === "SERVICE"
            ? "services"
            : "";
    const baseRecord = baseCollection ? list(model.workspace?.template?.[baseCollection]).find((item) => item.id === record.id) : null;
    const inheritedDefinition = !templateRecordIsCustom(record) && !record.definitionOverridden ? text(baseRecord?.description) : "";
    const definitionValue = text(record.description) || inheritedDefinition;
    const definitionField = (attribute, idAttribute, id) => `<label class="maturity-v51-definition-field"><span>定义 <b>可选</b></span><textarea rows="5" ${attribute}="description" ${idAttribute}="${escapeHtml(id)}" placeholder="说明该节点的业务范围、目标和边界">${escapeHtml(definitionValue)}</textarea><small>${baseRecord ? "已带出知识库标准定义；修改只保存在当前模板，并标记为“标准修改”。" : "定义为非必填，只保存在当前自定义模板中。"}</small></label>`;
    const fields = selected.type === "TEMPLATE"
      ? `<label><span>模板名称</span><input value="${escapeHtml(displayTemplateName(detail))}" data-template-root-field="name"${detail.project.templateWorkspace ? "" : " readonly aria-readonly=\"true\""} /></label><label><span>模板说明</span><textarea rows="4" data-template-root-field="description">${escapeHtml(record.description || "")}</textarea></label><p class="maturity-v41-base-source-note">${detail.project.templateWorkspace ? `来源模板：${escapeHtml(sourceTemplateName(record))}。修改仅保存在当前模板中。` : "项目模板名称跟随项目名称，仅可在项目信息中调整。"}</p>`
      : selected.type === "DRAFT"
        ? `<label><span>节点名称</span><input value="${escapeHtml(record.name)}" data-template-loose-field="name" data-loose-id="${escapeHtml(record.id)}" /></label><label><span>节点编号</span><input value="${escapeHtml(record.code || "")}" data-template-loose-field="code" data-loose-id="${escapeHtml(record.id)}" /></label>${definitionField("data-template-loose-field", "data-loose-id", record.id)}<label><span>节点类型</span><select data-template-loose-field="nodeType" data-loose-id="${escapeHtml(record.id)}">${[["L0", "能力 L0"], ["L1", "能力 L1"], ["L2", "能力 L2"], ["FOCUS", "关注点"], ["SERVICE", "安全技术服务"]].map(([value, label]) => `<option value="${value}"${record.nodeType === value ? " selected" : ""}>${label}</option>`).join("")}</select></label><p class="maturity-v41-base-source-note">编辑完成后，将节点拖到任意合法父级；蓝色吸附态出现时松开即可加入模板树。</p>`
        : ["L0", "L1"].includes(selected.type)
          ? `<label><span>名称</span><input value="${escapeHtml(record.name)}" data-template-category-field="name" data-category-id="${escapeHtml(record.id)}" /></label><label><span>编号</span><input value="${escapeHtml(record.code || "")}" data-template-category-field="code" data-category-id="${escapeHtml(record.id)}" /></label>${definitionField("data-template-category-field", "data-category-id", record.id)}`
          : selected.type === "L2"
            ? `<label><span>名称</span><input value="${escapeHtml(record.name)}" data-template-capability-field="name" data-capability-id="${escapeHtml(record.id)}" /></label><label><span>编号</span><input value="${escapeHtml(record.code || "")}" data-template-capability-field="code" data-capability-id="${escapeHtml(record.id)}" /></label>${definitionField("data-template-capability-field", "data-capability-id", record.id)}`
            : selected.type === "FOCUS"
              ? `<label><span>名称</span><input value="${escapeHtml(record.name)}" data-template-focus-field="name" data-focus-id="${escapeHtml(record.id)}" /></label><label><span>编号</span><input value="${escapeHtml(record.code || "")}" data-template-focus-field="code" data-focus-id="${escapeHtml(record.id)}" /></label>${definitionField("data-template-focus-field", "data-focus-id", record.id)}`
              : `<label><span>服务名称</span><input value="${escapeHtml(record.name)}" data-template-service-field="name" data-service-id="${escapeHtml(record.id)}" /></label><label><span>服务编号</span><input value="${escapeHtml(record.code || "")}" data-template-service-field="code" data-service-id="${escapeHtml(record.id)}" /></label>${definitionField("data-template-service-field", "data-service-id", record.id)}<label><span>服务作用域</span><select data-template-mapping-field="scopeCode" data-mapping-id="${escapeHtml(selected.mapping.id)}">${list(template.scopes).map((scope) => `<option value="${escapeHtml(scope.code)}"${scope.code === selected.mapping.scopeCode ? " selected" : ""}>${escapeHtml(scope.code)} ${escapeHtml(scope.name)}</option>`).join("")}</select></label><div class="maturity-v49-readonly-role"><span>服务角色（系统判定）</span><strong>${escapeHtml(templateServiceRoleLabel(serviceRole))}</strong><small>${serviceCapabilityKind === "T" ? "安全技术能力 T：服务作为独立评估点" : `${serviceCapabilityKind || "G/M"} 类治理/管理能力：服务仅作平台工具参考`}</small></div>`;
    return `<div class="maturity-v40-inspector-content" data-template-properties-form>
      <header><div><span>${escapeHtml(typeNames[selected.type] || selected.type)}</span><h3>${escapeHtml(record.name || "未命名")}</h3></div><span class="maturity-v48-origin-status is-${origin.key}" title="${escapeHtml(origin.description)}">${escapeHtml(origin.label)}</span></header>
      <p class="maturity-v54-inspector-scope"><strong>仅修改当前模板</strong><span>不会修改知识库中的原始定义。</span><small class="maturity-v48-origin-description">${escapeHtml(origin.description)}</small></p>
      <div class="maturity-v40-inspector-fields"><div class="maturity-v54-inspector-section-title"><strong>节点属性</strong><span>名称与编号必填，定义可选</span></div>${fields}</div>
      <footer class="maturity-v50-inspector-actions maturity-v52-node-confirm-actions"><span class="maturity-v52-node-save-status ${model.templateInspectorSaveMessage ? model.templateInspectorSaveMessage.startsWith("保存失败") ? "is-error" : "is-saved" : ""}" role="status">${escapeHtml(model.templateInspectorSaveMessage || "修改后点击保存")}</span><button class="is-primary" type="button" data-maturity-action="confirm-template-node-properties">保存修改</button></footer>
    </div>`;
  }

  function renderTemplateContextMenu(detail) {
    const menu = model.templateContextMenu;
    const record = menu ? templateNodeRecord(detail, menu.type, menu.id) : null;
    if (!menu || !record) return "";
    const canAddChild = ["TEMPLATE", "L0", "L1", "L2", "FOCUS"].includes(record.type);
    const canAddSibling = !["TEMPLATE", "DRAFT"].includes(record.type);
    const childCount = record.type === "TEMPLATE"
      ? list(detail.template.categories).filter((item) => categoryCapabilityLevel(item) === "L0" || (categoryCapabilityLevel(item) === "L1" && !item.parentId)).length
      : record.type === "L0"
        ? list(detail.template.categories).filter((item) => categoryCapabilityLevel(item) === "L1" && item.parentId === record.id).length
        : record.type === "L1"
          ? list(detail.template.capabilities).filter((item) => item.included !== false && item.categoryId === record.id).length
          : record.type === "L2"
            ? list(detail.template.focuses).filter((item) => item.included !== false && item.capabilityId === record.id).length
            : record.type === "FOCUS"
              ? list(detail.template.focusServiceMappings).filter((item) => item.focusId === record.id).length
              : 0;
    const expanded = childCount > 0 && !templateNodeIsCollapsed(record.type, record.id);
    const canMove = !["TEMPLATE", "DRAFT"].includes(record.type);
    const canRemove = record.type !== "TEMPLATE";
    return `<div class="maturity-v40-context-menu" role="menu" aria-label="${escapeHtml(templateNodeLabel(record.type, record.node))} 操作" style="left:${Math.max(12, Number(menu.x || 0))}px;top:${Math.max(12, Number(menu.y || 0))}px">
      <header><span>${escapeHtml(record.type === "TEMPLATE" ? "自定义模板" : record.type === "DRAFT" ? "自由节点" : record.type === "FOCUS" ? "关注点" : record.type === "SERVICE" ? "安全技术服务" : record.type)}</span><strong>${escapeHtml(record.node.name || "未命名")}</strong></header>
      <button type="button" role="menuitem" data-maturity-action="edit-template-node">编辑属性</button>
      ${record.type === "TEMPLATE" ? `<button type="button" role="menuitem" data-maturity-action="begin-template-inline-child" data-template-parent-type="TEMPLATE" data-template-parent-id="${escapeHtml(record.id)}" data-template-child-type="L0">新增能力 L0</button><button type="button" role="menuitem" data-maturity-action="begin-template-inline-child" data-template-parent-type="TEMPLATE" data-template-parent-id="${escapeHtml(record.id)}" data-template-child-type="L1">新增根级能力 L1</button>` : canAddChild ? `<button type="button" role="menuitem" data-maturity-action="add-template-child">新增下级</button>` : ""}
      ${canAddSibling ? `<button type="button" role="menuitem" data-maturity-action="add-template-sibling">新增同级</button>` : ""}
      ${childCount ? `<button type="button" role="menuitem" data-maturity-action="toggle-template-node-collapse" data-template-node-type="${record.type}" data-template-node-id="${escapeHtml(record.id)}">${expanded ? "收起" : "展开"}全部下级（${childCount}）</button>` : ""}
      <button type="button" role="menuitem" data-maturity-action="copy-template-subtree">${record.type === "TEMPLATE" ? "复制完整模板" : record.type === "DRAFT" ? "复制自由节点" : "复制节点及全部下级"}</button>
      ${canMove ? `<button type="button" role="menuitem" data-maturity-action="move-template-node" data-direction="-1">上移</button><button type="button" role="menuitem" data-maturity-action="move-template-node" data-direction="1">下移</button>` : ""}
      ${canRemove ? `<button class="is-danger" type="button" role="menuitem" data-maturity-action="remove-template-node">${record.type === "DRAFT" ? "移除自由节点" : "从模板移除"}</button>` : ""}
    </div>`;
  }

  function renderTemplateCanvasContextMenu() {
    const menu = model.templateCanvasContextMenu;
    if (!menu) return "";
    return `<div class="maturity-v40-context-menu maturity-v41-canvas-context-menu" role="menu" aria-label="画布空白位置操作" style="left:${Math.max(12, Number(menu.x || 0))}px;top:${Math.max(12, Number(menu.y || 0))}px">
      <header><span>画布操作</span><strong>在此处创建自由节点</strong></header>
      <button type="button" role="menuitem" data-maturity-action="start-add-loose-node">新增自由节点</button>
    </div>`;
  }

  function renderTemplateLooseComposer(detail) {
    const composer = model.templateLooseComposer;
    if (!composer) return "";
    return `<section class="maturity-v41-loose-composer" aria-label="新增自由节点" style="left:${Math.max(14, Number(composer.x || 0))}px;top:${Math.max(14, Number(composer.y || 0))}px" data-template-loose-composer>
      <header><span>自由节点</span><strong>先定义类型，再拖动吸附</strong></header>
      <label><span>节点名称</span><input id="maturityLooseNodeName" value="新建节点" autocomplete="off" /></label>
      <label><span>节点编号</span><input id="maturityLooseNodeCode" value="${escapeHtml(nextUniqueTemplateNodeCode(detail.template, "FOCUS"))}" autocomplete="off" /></label>
      <label><span>节点定义（可选）</span><textarea id="maturityLooseNodeDescription" rows="4" placeholder="说明业务范围、目标和边界"></textarea></label>
      <label><span>节点类型</span><select id="maturityLooseNodeType"><option value="L0">能力 L0</option><option value="L1">能力 L1</option><option value="L2">能力 L2</option><option value="FOCUS" selected>关注点</option><option value="SERVICE">安全技术服务</option></select></label>
      <label><span>服务作用域（安全技术服务必填）</span><select id="maturityLooseNodeScope"><option value="">请选择作用域</option>${list(detail.template.scopes).map((scope) => `<option value="${escapeHtml(scope.code)}">${escapeHtml(scope.code)} ${escapeHtml(scope.name)}</option>`).join("")}</select></label>
      <footer><button type="button" data-maturity-action="cancel-add-loose-node">取消</button><button class="is-primary" type="button" data-maturity-action="create-loose-node">放到画布</button></footer>
    </section>`;
  }

  function templateSelectionTitle(selected) {
    return selected?.type === "TEMPLATE"
      ? "模板结构"
      : `${selected?.node?.code || "自定义"} ${selected?.node?.name || "评估模板"}`;
  }

  function updateTemplateSelectionUi(detail, selected) {
    if (!model.root || !detail || !selected) return false;
    model.root.querySelectorAll('[data-maturity-action="select-template-node"].is-selected').forEach((node) => node.classList.remove("is-selected"));
    model.root.querySelectorAll('[data-maturity-action="select-template-node"]').forEach((node) => {
      if (node.dataset.templateNodeType === selected.type && node.dataset.templateNodeId === selected.id) node.classList.add("is-selected");
    });
    const title = model.root.querySelector(".maturity-v41-mindmap-title h3");
    if (title) title.textContent = templateSelectionTitle(selected);
    const panel = model.root.querySelector(".maturity-v41-floating-panel.is-inspector");
    const content = panel?.querySelector(".maturity-v40-inspector-content");
    if (panel && content && model.templateInspectorOpen) content.outerHTML = renderTemplateNodeInspector(detail, selected);
    model.root.querySelector(".maturity-v40-context-menu")?.remove();
    model.root.querySelector(".maturity-v41-canvas-context-menu")?.remove();
    return true;
  }

  function renderCustomTemplateEditor(detail) {
    if (model.templateMindmapViewProjectId !== detail.project.id) {
      model.templateMindmapViewProjectId = detail.project.id;
      model.templateCollapseProjectId = detail.project.id;
      model.collapsedTemplateNodeKeys = defaultCollapsedTemplateNodeKeys(detail);
      model.templateMindmapPendingCenter = true;
      model.selectedTemplateCapabilityId = "";
      model.selectedTemplateNodeType = "";
      model.selectedTemplateNodeId = "";
      model.templateMindmapPanX = 18;
      model.templateMindmapPanY = 10;
      model.templateMindmapZoom = 0.5;
    }
    ensureTemplateHistory(detail);
    ensureTemplateDerivedCaches(detail);
    const selected = selectedTemplateNode(detail);
    const stats = templateStats(detail.template);
    const zoom = Math.round(Number(model.templateMindmapZoom || 0.5) * 100);
    const collapsibleKeys = allCollapsibleTemplateNodeKeys(detail);
    const collapsedKeys = new Set(list(model.collapsedTemplateNodeKeys));
    const defaultCollapsedKeys = new Set(defaultCollapsedTemplateNodeKeys(detail));
    const collapsedToL1 = collapsibleKeys.every((key) => collapsedKeys.has(key) === defaultCollapsedKeys.has(key));
    const canCollapseAll = !collapsedToL1;
    const canExpandAll = collapsibleKeys.some((key) => collapsedKeys.has(key));
    const status = detail.validation?.valid || detail.template.status === "validated" ? "模板已校验" : list(detail.validation?.errors).length ? `${list(detail.validation.errors).length} 个校验问题` : "模板待校验";
    const selectedTitle = templateSelectionTitle(selected);
    const validationPanel = detail.validation && !detail.validation.valid ? renderValidation(detail.validation, stats, detail.template.status) : "";
    const exchangePanel = renderExchangeBatches(detail);
    return `
      <section class="maturity-v1-template-editor maturity-v41-mindmap-workbench" data-template-visual-editor>
        <header class="maturity-v47-template-shell-header">
          <div class="maturity-v47-template-identity">
            <span>自定义能力模板</span>
            <h3>${escapeHtml(displayTemplateName(detail))}</h3>
          </div>
          <div class="maturity-v47-template-actions">
            <button class="maturity-v1-button is-secondary" type="button" data-maturity-action="export-template">导出自定义模板</button>
            <button class="maturity-v1-button is-secondary" type="button" data-maturity-action="trigger-template-import">导入自定义模板</button>
            <input type="file" accept="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.xlsx" hidden data-maturity-template-file />
            <button class="maturity-v1-button is-primary" type="button" data-maturity-action="validate-template">校验并保存</button>
          </div>
          ${validationPanel || exchangePanel ? `<div class="maturity-v47-template-status">${validationPanel}${exchangePanel}</div>` : ""}
        </header>
        <div class="maturity-v41-mindmap-viewport ${model.templateMindmapPointerDrag?.active ? "is-panning" : ""}" data-template-mindmap-viewport aria-label="评估模板脑图画布">
          <div class="maturity-v41-mindmap-toolbar">
            <div class="maturity-v41-mindmap-title">
              <span>完整模板脑图 · 默认收起到 L1 · ${escapeHtml(status)}</span>
              <h3>${escapeHtml(selectedTitle)}</h3>
            </div>
            <div class="maturity-v41-mindmap-legend" aria-label="节点与来源图例">
              <span><i class="is-ability"></i>能力</span><span><i class="is-focus"></i>关注点</span><span><i class="is-service"></i>安全技术服务</span>
              <span class="maturity-v48-origin-key is-standard"><i></i>标准元素</span>
              <span class="maturity-v48-origin-key is-modified"><i></i>标准修改</span>
              <span class="maturity-v48-origin-key is-custom"><i></i>模板自建</span>
            </div>
            <div class="maturity-v41-mindmap-tools" aria-label="脑图画布工具">
              <button class="maturity-v47-undo-step" type="button" data-maturity-action="undo-template-change" aria-label="撤销上一步模板编辑" title="撤销上一步（⌘Z）" ${model.templateUndoStack.length ? "" : "disabled"}><span aria-hidden="true">↶</span>撤销上一步</button>
              <button type="button" data-maturity-action="redo-template-change" aria-label="重做模板编辑" title="重做（⇧⌘Z）" ${model.templateRedoStack.length ? "" : "disabled"}>↷ 重做</button>
              <span class="maturity-v41-tool-divider"></span>
              <button type="button" data-maturity-action="collapse-all-template-nodes" aria-label="全部收起到 L1" title="恢复默认视图：收起到 L1" ${canCollapseAll ? "" : "disabled"}>全部收起</button>
              <button type="button" data-maturity-action="expand-all-template-nodes" aria-label="全部展开模板节点" title="全部展开模板节点" ${canExpandAll ? "" : "disabled"}>全部展开</button>
              <span class="maturity-v41-tool-divider"></span>
              <button type="button" data-maturity-action="zoom-template-mindmap" data-zoom-step="-0.1" aria-label="缩小脑图">−</button>
              <output aria-label="当前缩放比例">${zoom}%</output>
              <button type="button" data-maturity-action="zoom-template-mindmap" data-zoom-step="0.1" aria-label="放大脑图">＋</button>
              <button type="button" data-maturity-action="center-template-mindmap" title="完整模板适配到当前画布">适配全图</button>
              <span class="maturity-v41-tool-divider"></span>
              <button type="button" data-maturity-action="toggle-template-inspector" aria-pressed="${model.templateInspectorOpen ? "true" : "false"}">属性</button>
            </div>
          </div>
          ${renderTemplateMindmap(detail, selected)}
          <div class="maturity-v41-canvas-hint"><span>空白处拖动 / 双指平移 / 捏合缩放</span><span>顶部搜索可定位并展开节点</span><span>右键新增；拖动节点会带上全部下级</span></div>
          ${model.templateInspectorOpen ? `<aside class="maturity-v41-floating-panel is-inspector maturity-v1-template-inspector maturity-v40-template-inspector ${model.templateInlineCreate?.projectId === detail.project.id ? "is-creating-node" : ""}" aria-label="模板对象属性"><button class="maturity-v41-panel-close" type="button" data-maturity-action="toggle-template-inspector" aria-label="关闭模板对象属性">×</button>${renderTemplateNodeInspector(detail, selected)}</aside>` : ""}
        </div>
        ${renderTemplateContextMenu(detail)}
        ${renderTemplateCanvasContextMenu()}
        ${renderTemplateLooseComposer(detail)}
      </section>
    `;
  }

  function includedCapabilities(template) {
    return list(template?.capabilities).filter((item) => item.included !== false);
  }

  function selectedCapability(detail) {
    const capabilities = includedCapabilities(detail.template);
    const selected = capabilities.find((item) => item.id === model.selectedCapabilityId) || null;
    if (selected && model.selectedCapabilityId !== selected.id) model.selectedCapabilityId = selected.id;
    return selected;
  }

  function scoreEntryMap(detail) {
    return new Map(list(detail.scoreEntries).map((entry) => [entry.scoreItemId, entry]));
  }

  function scoreEntry(detail, itemId) {
    let entry = list(detail.scoreEntries).find((item) => item.scoreItemId === itemId);
    if (!entry) {
      entry = { scoreItemId: itemId, isApplicable: true, elements: {}, dimensionNotes: {}, reviewElements: {}, targetElements: {}, targetDimensionNotes: {}, targetLevel: "", targetReason: "", targetConfirmed: false, evidenceLevel: "E0", evidenceSummary: "", note: "", naReason: "", status: "not_scored" };
      detail.scoreEntries.push(entry);
    }
    return normalizeTargetFields(entry);
  }

  function capabilityProgress(detail, capabilityId) {
    const focuses = list(detail.template.focuses).filter((focus) => focus.capabilityId === capabilityId && focus.included !== false);
    const focusIds = new Set(focuses.map((focus) => focus.id));
    const itemIds = new Set(list(detail.template.scoreItems).filter((item) => focusIds.has(item.focusId)).map((item) => item.id));
    const entries = list(detail.scoreEntries).filter((entry) => itemIds.has(entry.scoreItemId));
    const applicable = entries.filter((entry) => entry.isApplicable !== false);
    const scored = applicable.filter((entry) => entryIsComplete(entry));
    return applicable.length ? Math.round((100 * scored.length) / applicable.length) : itemIds.size ? 100 : 0;
  }

  function hasCompleteElements(elements) {
    return ["organization", "process", "tool", "data"].every((key) => LEVELS.includes(elements?.[key]));
  }

  function entryIsComplete(entry) {
    if (entry?.isApplicable === false) return true;
    normalizeTargetFields(entry);
    return hasCompleteElements(entry?.elements) && hasCompleteElements(entry?.targetElements);
  }

  function entryIsStarted(entry) {
    if (!entry) return false;
    if (entry.isApplicable === false) return true;
    return [entry.elements, entry.reviewElements, entry.dimensionNotes, entry.targetElements, entry.targetDimensionNotes]
      .some(values => Object.values(values || {}).some(value => text(value).trim()))
      || [entry.note, entry.naReason, entry.targetReason, entry.targetLevel, entry.evidenceSummary, entry.evidenceReference,
        entry.evidenceRef, entry.evidenceNotes].some(value => text(value).trim())
      || Boolean(entry.evidenceLevel && entry.evidenceLevel !== "E0");
  }

  function hasAssessmentInput(detail) {
    return detail.project.hasInput || list(detail.scoreEntries).some(entry => entry?.lastUpdateScope || entryIsStarted(entry));
  }

  function scoreProgressState(detail, items) {
    const rows = list(items).map((item) => scoreEntry(detail, item.id));
    const applicable = rows.filter((entry) => entry.isApplicable !== false);
    const excluded = rows.length - applicable.length;
    const completed = applicable.filter((entry) => entryIsComplete(entry)).length;
    const started = applicable.filter((entry) => entryIsStarted(entry)).length;
    const totals = { completed, applicable: applicable.length, count: `${completed} / ${applicable.length}`, excluded };
    if (rows.length && !applicable.length) return { key: "not-applicable", label: "不适用", ...totals };
    if (applicable.length && completed === applicable.length) return { key: "complete", label: "已完成", ...totals };
    if (started || excluded) return { key: "in-progress", label: "进行中", ...totals };
    return { key: "not-started", label: "未开始", ...totals };
  }

  function renderScoreProgressState(state, { compact = false, iconOnly = false } = {}) {
    const suffix = state.excluded ? ` · ${state.excluded} 不适用` : "";
    const accessibleLabel = `评分状态：${state.label}${state.excluded ? `，${state.excluded} 个不适用` : ""}`;
    const labelMarkup = iconOnly ? "" : `<b>${escapeHtml(state.label)}</b>`;
    const countMarkup = iconOnly || compact ? "" : `<small>${escapeHtml(state.count)}${escapeHtml(suffix)}</small>`;
    return `<span class="maturity-v4-score-state is-${escapeHtml(state.key)}${iconOnly ? " is-icon-only" : ""}" aria-label="${escapeHtml(accessibleLabel)}" title="${escapeHtml(accessibleLabel)}"><i></i>${labelMarkup}${countMarkup}</span>`;
  }

  function scoreEntryStatusLabel(entry) {
    if (entry?.isApplicable === false) return "不适用";
    normalizeTargetFields(entry);
    const dimensionCount = DIMENSIONS.filter(([key]) => LEVELS.includes(entry?.elements?.[key])).length;
    const targetCount = DIMENSIONS.filter(([key]) => LEVELS.includes(entry?.targetElements?.[key])).length;
    if (!dimensionCount && !targetCount) return "未评分";
    if (dimensionCount < DIMENSIONS.length) return `填写中 ${dimensionCount}/4`;
    if (targetCount < DIMENSIONS.length) return `待设置目标 ${targetCount}/4`;
    return "已完成";
  }

  function scoreItemResult(detail, itemId) {
    return list(detail?.result?.scoreItemResults).find((item) => item.id === itemId) || null;
  }

  function scoreTargetConflict(detail, itemId) {
    const pointResult = scoreItemResult(detail, itemId);
    return pointResult?.targetBelowCurrent === true ? pointResult : null;
  }

  function currentDimensionLevel(entry, dimension) {
    return entry?.reviewElements?.[dimension] || entry?.elements?.[dimension] || "";
  }

  // Keep the display-only L2 roll-up at the same level boundaries as the
  // backend maturity_level_from_index contract. This converts the existing
  // aggregate value; it does not recalculate child scores or create a draft.
  function maturityLevelFromAggregateIndex(value) {
    if (value == null || (typeof value === "string" && value.trim() === "")) return "";
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return "";
    if (numeric < 1.5) return "L1";
    if (numeric < 2.5) return "L2";
    if (numeric < 3.5) return "L3";
    if (numeric < 4.5) return "L4";
    return "L5";
  }

  function capabilityAggregateDimensionLevel(detail, capabilityId, kind, dimension) {
    if (!detail?.result || detail.resultStale) return null;
    const capabilityResult = list(detail.result.capabilityResults).find((item) => item.id === capabilityId);
    const values = kind === "target" ? capabilityResult?.targetDimensionResults : capabilityResult?.dimensionResults;
    if (!values || !Object.prototype.hasOwnProperty.call(values, dimension)) return null;
    return maturityLevelFromAggregateIndex(values?.[dimension]);
  }

  function targetLevelIsBelowCurrent(entry, dimension, targetLevel) {
    const currentLevel = currentDimensionLevel(entry, dimension);
    return LEVELS.includes(currentLevel)
      && LEVELS.includes(targetLevel)
      && LEVELS.indexOf(targetLevel) < LEVELS.indexOf(currentLevel);
  }

  function currentLevelIsAboveTarget(entry, dimension, currentLevel) {
    const targetLevel = entry?.targetElements?.[dimension] || "";
    return LEVELS.includes(currentLevel)
      && LEVELS.includes(targetLevel)
      && LEVELS.indexOf(currentLevel) > LEVELS.indexOf(targetLevel);
  }

  function batchAllowedLevels(detail, items) {
    let allowed = [...LEVELS];
    list(items).filter((item) => scoreEntry(detail, item.id).isApplicable !== false).forEach((item) => {
      const itemAllowed = new Set(allowedLevelsForItem(item));
      allowed = allowed.filter((level) => itemAllowed.has(level));
    });
    return allowed;
  }

  function focusCurrentMaximumLevel(detail, items) {
    const maximumIndex = list(items)
      .filter((item) => item.itemType === "SERVICE")
      .reduce((highest, item) => {
        const entry = scoreEntry(detail, item.id);
        if (entry.isApplicable === false) return highest;
        return DIMENSIONS.reduce((dimensionHighest, [key]) => {
          const level = currentDimensionLevel(entry, key);
          return LEVELS.includes(level) ? Math.max(dimensionHighest, LEVELS.indexOf(level)) : dimensionHighest;
        }, highest);
      }, 0);
    return LEVELS[maximumIndex] || "L1";
  }

  function focusTargetMinimumLevel(detail, items) {
    return focusCurrentMaximumLevel(detail, items);
  }

  function focusExistingTargetMinimumLevel(detail, items) {
    const targetIndexes = list(items)
      .filter((item) => item.itemType === "SERVICE")
      .flatMap((item) => {
        const entry = scoreEntry(detail, item.id);
        if (entry.isApplicable === false) return [];
        return DIMENSIONS.map(([key]) => LEVELS.indexOf(entry.targetElements?.[key])).filter((index) => index >= 0);
      });
    return targetIndexes.length ? LEVELS[Math.min(...targetIndexes)] : "";
  }

  function focusCurrentMaximumAllowedLevel(detail, items) {
    return focusExistingTargetMinimumLevel(detail, items) || "L5";
  }

  function capabilityScoreItems(detail, capabilityId) {
    const capabilityFocuses = list(detail?.template?.focuses)
      .filter((focus) => focus.capabilityId === capabilityId && focus.included !== false);
    const focusIds = new Set(capabilityFocuses.map((focus) => focus.id));
    const focusById = new Map(capabilityFocuses.map((focus) => [focus.id, focus]));
    return byTemplateOrder(list(detail?.template?.scoreItems)
      .filter((item) => focusIds.has(item.focusId)
        && (item.capabilityId === capabilityId || focusById.get(item.focusId)?.capabilityId === capabilityId)
        && item.included !== false));
  }

  function capabilityCurrentMaximumLevel(detail, items) {
    const maximumIndex = list(items)
      .filter((item) => scoreEntry(detail, item.id).isApplicable !== false)
      .reduce((highest, item) => {
        const entry = scoreEntry(detail, item.id);
        return DIMENSIONS.reduce((dimensionHighest, [key]) => {
          const level = currentDimensionLevel(entry, key);
          return LEVELS.includes(level) ? Math.max(dimensionHighest, LEVELS.indexOf(level)) : dimensionHighest;
        }, highest);
      }, 0);
    return LEVELS[maximumIndex] || "L1";
  }

  function capabilityTargetMinimumLevel(detail, items) {
    return capabilityCurrentMaximumLevel(detail, items);
  }

  function capabilityExistingTargetMinimumLevel(detail, items) {
    const targetIndexes = list(items)
      .filter((item) => scoreEntry(detail, item.id).isApplicable !== false)
      .flatMap((item) => {
        const entry = scoreEntry(detail, item.id);
        return DIMENSIONS.map(([key]) => LEVELS.indexOf(entry.targetElements?.[key])).filter((index) => index >= 0);
      });
    return targetIndexes.length ? LEVELS[Math.min(...targetIndexes)] : "";
  }

  function capabilityCurrentMaximumAllowedLevel(detail, items) {
    return capabilityExistingTargetMinimumLevel(detail, items) || "L5";
  }

  function capabilityL2BatchDraftKey(detail, capabilityId) {
    return `${text(detail?.project?.id) || "default"}:${text(capabilityId)}`;
  }

  function capabilityL2UniformModeKey(detail, capabilityId) {
    return capabilityL2BatchDraftKey(detail, capabilityId);
  }

  function capabilityL2UniformMode(detail, capabilityId, kind) {
    const state = model.capabilityL2UniformModes?.[capabilityL2UniformModeKey(detail, capabilityId)] || {};
    return state[kind] === true;
  }

  function setCapabilityL2UniformMode(detail, capabilityId, kind, enabled) {
    if (!detail?.project?.id || !capabilityId || !["current", "target"].includes(kind)) return;
    const key = capabilityL2UniformModeKey(detail, capabilityId);
    model.capabilityL2UniformModes ||= {};
    model.capabilityL2UniformModes[key] ||= { current: false, target: false };
    model.capabilityL2UniformModes[key][kind] = enabled === true;
  }

  function capabilityL2LevelDraftDirty(detail, capabilityId, kind) {
    const raw = model.capabilityL2BatchDraftDirty?.[capabilityL2BatchDraftKey(detail, capabilityId)] || {};
    const mapKey = kind === "target" ? "targetDimensions" : "currentDimensions";
    return Object.keys(raw[mapKey] || {}).length > 0 || raw[kind] === true;
  }

  function capabilityExistingBatchSideValue(detail, items, kind, dimension) {
    const values = list(items)
      .filter((item) => scoreEntry(detail, item.id).isApplicable !== false)
      .map((item) => {
        const entry = scoreEntry(detail, item.id);
        return kind === "target" ? text(entry.targetElements?.[dimension]) : text(currentDimensionLevel(entry, dimension));
      })
      .filter((value) => LEVELS.includes(value));
    if (!values.length) return null;
    return values.every((value) => value === values[0]) ? values[0] : "";
  }

  // Older records have one ITEM marker. Capture each side before an action
  // replaces it, including explanations saved before the first level.
  function manualScoreSides(entry) {
    const legacy = entry.lastUpdateScope === "ITEM";
    const filled = (...sets) => sets.some(values => Object.values(values || {}).some(value => text(value).trim()));
    return {
      current: entry.l2CurrentIndividuallyAdjusted ?? (legacy && filled(entry.elements, entry.reviewElements, entry.dimensionNotes)),
      target: entry.l2TargetIndividuallyAdjusted ?? (legacy && filled(entry.targetElements, entry.targetDimensionNotes)),
    };
  }

  function capabilityL2SideLockState(detail, items) {
    const sides = list(items).map(item => scoreEntry(detail, item.id)).filter(entry => entry.isApplicable !== false).map(manualScoreSides);
    return { current: sides.some(side => side.current), target: sides.some(side => side.target) };
  }

  function retainManualSides(entry, prior) {
    if (prior.current) entry.l2CurrentIndividuallyAdjusted ??= true;
    if (prior.target) entry.l2TargetIndividuallyAdjusted ??= true;
  }

  function hasUntouchedNotes(notes, edited = []) {
    return Object.entries(notes || {}).some(([key, value]) => text(value).trim() && !edited.includes(key));
  }

  function capabilityL2SideHasValue(detail, capabilityId, items, kind) {
    const draft = model.capabilityL2BatchDrafts?.[capabilityL2BatchDraftKey(detail, capabilityId)] || {};
    const values = kind === "target" ? draft.target : draft.current;
    if (Object.values(values || {}).some((value) => LEVELS.includes(value))) return true;
    return list(items).some((item) => {
      const entry = scoreEntry(detail, item.id);
      if (entry.isApplicable === false) return false;
      const side = kind === "target" ? entry.targetElements : entry.reviewElements && Object.keys(entry.reviewElements).length ? entry.reviewElements : entry.elements;
      return DIMENSIONS.some(([dimension]) => LEVELS.includes(side?.[dimension]));
    });
  }

  function setL2ValidationError(detail, capability, conflict, message) {
    model.l2ValidationError = {
      route: normalizedRoute(),
      projectId: text(detail?.project?.id),
      capabilityId: text(capability?.id),
      capabilityLabel: `${text(capability?.code || "自定义 L2")} ${text(capability?.name || "当前能力")}`.trim(),
      conflict: conflict || null,
      message: text(message),
    };
  }

  function clearL2ValidationError(capabilityId = "") {
    if (!model.l2ValidationError) return;
    if (!capabilityId || model.l2ValidationError.capabilityId === capabilityId) model.l2ValidationError = null;
  }

  function clearCapabilityL2DraftSide(detail, capabilityId, kind) {
    const key = capabilityL2BatchDraftKey(detail, capabilityId);
    model.capabilityL2BatchDrafts ||= {};
    model.capabilityL2BatchDrafts[key] ||= { current: {}, target: {}, currentNotes: {}, targetNotes: {} };
    const prefix = kind === "target" ? "target" : "current";
    model.capabilityL2BatchDrafts[key][prefix] = {};
    model.capabilityL2BatchDrafts[key][`${prefix}Notes`] = {};
    model.capabilityL2BatchDrafts[key][`${prefix}Cleared`] = true;
    const dirty = model.capabilityL2BatchDraftDirty?.[key];
    if (dirty) {
      dirty.edit = (dirty.edit || 0) + 1;
      dirty[prefix] = false;
      dirty[`${prefix}Notes`] = false;
      dirty[`${prefix}Dimensions`] = {};
      dirty[`${prefix}NoteDimensions`] = {};
      if (!capabilityL2BatchDraftPending(detail, capabilityId)) delete model.capabilityL2BatchDraftDirty[key];
    }
  }

  function capabilityExistingBatchDimensionNote(detail, items, kind, dimension) {
    const values = list(items)
      .filter((item) => scoreEntry(detail, item.id).isApplicable !== false)
      .map((item) => {
        const entry = scoreEntry(detail, item.id);
        const notes = kind === "target" ? entry.targetDimensionNotes : entry.dimensionNotes;
        return text(notes?.[dimension]).trim();
      })
      .filter(Boolean);
    return values.length && values.every((value) => value === values[0]) ? values[0] : "";
  }

  function capabilityCurrentMaximumLevelForDimension(detail, items, dimension) {
    const maximumIndex = list(items)
      .filter((item) => scoreEntry(detail, item.id).isApplicable !== false)
      .reduce((highest, item) => {
        const level = currentDimensionLevel(scoreEntry(detail, item.id), dimension);
        return LEVELS.includes(level) ? Math.max(highest, LEVELS.indexOf(level)) : highest;
      }, -1);
    return maximumIndex >= 0 ? LEVELS[maximumIndex] : "";
  }

  function capabilityExistingTargetMinimumLevelForDimension(detail, items, dimension) {
    const minimumIndex = list(items)
      .filter((item) => scoreEntry(detail, item.id).isApplicable !== false)
      .reduce((minimum, item) => {
        const level = scoreEntry(detail, item.id).targetElements?.[dimension];
        return LEVELS.includes(level) ? Math.min(minimum, LEVELS.indexOf(level)) : minimum;
      }, LEVELS.length);
    return minimumIndex < LEVELS.length ? LEVELS[minimumIndex] : "";
  }

  // L2 edits represent the complete side that will be inherited on save. Once
  // that side is dirty, use its pending value for the boundary instead of
  // combining it with a child value that the save will replace.
  function capabilityL2EffectiveCurrentMaximumLevel(detail, capability, items, draft, dimension) {
    if (capabilityL2BatchDirtyState(detail, capability?.id).currentDimensions.has(dimension)) return text(draft?.current?.[dimension]);
    return capabilityCurrentMaximumLevelForDimension(detail, items, dimension);
  }

  function capabilityL2EffectiveTargetMinimumLevel(detail, capability, items, draft, dimension) {
    if (capabilityL2BatchDirtyState(detail, capability?.id).targetDimensions.has(dimension)) return text(draft?.target?.[dimension]);
    return capabilityExistingTargetMinimumLevelForDimension(detail, items, dimension);
  }

  function capabilityL2BatchDraft(detail, capability, items) {
    if (!detail?.project?.id || !capability?.id) return { current: {}, target: {}, currentNotes: {}, targetNotes: {} };
    const key = capabilityL2BatchDraftKey(detail, capability.id);
    model.capabilityL2BatchDrafts ||= {};
    const existing = model.capabilityL2BatchDrafts[key] || {};
    const edited = capabilityL2BatchDirtyState(detail, capability.id);
    const allowed = batchAllowedLevels(detail, items).filter((level) => allowedLevelsForItem(capability).includes(level));
    const draft = {
      current: { ...(existing.current || {}) },
      target: { ...(existing.target || {}) },
      currentNotes: { ...(existing.currentNotes || {}) },
      targetNotes: { ...(existing.targetNotes || {}) },
      currentCleared: existing.currentCleared === true,
      targetCleared: existing.targetCleared === true,
    };
    DIMENSIONS.forEach(([dimension]) => {
      const existingCurrentValue = capabilityExistingBatchSideValue(detail, items, "current", dimension);
      const existingTargetValue = capabilityExistingBatchSideValue(detail, items, "target", dimension);
      const aggregateCurrentValue = capabilityAggregateDimensionLevel(detail, capability.id, "current", dimension);
      const aggregateTargetValue = capabilityAggregateDimensionLevel(detail, capability.id, "target", dimension);
      const display = (stored, aggregate) => LEVELS.includes(stored) ? stored : allowed.includes(aggregate) ? aggregate : "";
      if (!edited.currentDimensions.has(dimension)) draft.current[dimension] = draft.currentCleared ? "" : display(existingCurrentValue, aggregateCurrentValue);
      if (!edited.targetDimensions.has(dimension)) draft.target[dimension] = draft.targetCleared ? "" : display(existingTargetValue, aggregateTargetValue);
      if (!Object.prototype.hasOwnProperty.call(draft.currentNotes, dimension)) draft.currentNotes[dimension] = capabilityExistingBatchDimensionNote(detail, items, "current", dimension);
      if (!Object.prototype.hasOwnProperty.call(draft.targetNotes, dimension)) draft.targetNotes[dimension] = capabilityExistingBatchDimensionNote(detail, items, "target", dimension);
    });
    model.capabilityL2BatchDrafts[key] = draft;
    return draft;
  }

  function capabilityL2BatchDraftPending(detail, capabilityId) {
    const dirty = capabilityL2BatchDirtyState(detail, capabilityId);
    return dirty.current || dirty.target;
  }

  function capabilityL2BatchDirtyState(detail, capabilityId) {
    const key = capabilityL2BatchDraftKey(detail, capabilityId);
    const raw = model.capabilityL2BatchDraftDirty?.[key] || {};
    const dimensionSet = (mapKey, legacyKey) => {
      const values = new Set(Object.keys(raw[mapKey] || {}).filter((dimension) => DIMENSIONS.some(([key]) => key === dimension)));
      if (!values.size && raw[legacyKey]) DIMENSIONS.forEach(([dimension]) => values.add(dimension));
      return values;
    };
    const currentLevelDimensions = dimensionSet("currentDimensions", "current");
    const targetLevelDimensions = dimensionSet("targetDimensions", "target");
    const currentDimensions = currentLevelDimensions;
    const targetDimensions = targetLevelDimensions;
    const currentNoteDimensions = dimensionSet("currentNoteDimensions", "currentNotes");
    const targetNoteDimensions = dimensionSet("targetNoteDimensions", "targetNotes");
    return {
      currentDimensions,
      targetDimensions,
      currentNoteDimensions,
      targetNoteDimensions,
      current: currentDimensions.size > 0 || currentNoteDimensions.size > 0,
      target: targetDimensions.size > 0 || targetNoteDimensions.size > 0,
    };
  }

  function clearCapabilityL2BatchDraftDirty(detail, capabilityId, kinds = null) {
    const key = capabilityL2BatchDraftKey(detail, capabilityId);
    const dirty = model.capabilityL2BatchDraftDirty?.[key];
    if (!dirty) return;
    if (!kinds) {
      delete model.capabilityL2BatchDraftDirty[key];
      return;
    }
    const mapByKind = {
      current: "currentDimensions",
      target: "targetDimensions",
      currentNotes: "currentNoteDimensions",
      targetNotes: "targetNoteDimensions",
    };
    list(kinds).forEach((kind) => {
      dirty[kind] = false;
      const mapKey = mapByKind[kind];
      if (mapKey) dirty[mapKey] = {};
      if (kind === "current" && model.capabilityL2BatchDrafts?.[key]) model.capabilityL2BatchDrafts[key].currentCleared = false;
      if (kind === "target" && model.capabilityL2BatchDrafts?.[key]) model.capabilityL2BatchDrafts[key].targetCleared = false;
    });
    if (!capabilityL2BatchDraftPending(detail, capabilityId)) delete model.capabilityL2BatchDraftDirty[key];
  }

  function setCapabilityL2BatchDraft(detail, capabilityId, kind, dimension, value) {
    if (!canScore(detail)) return;
    if (!detail?.project?.id || !capabilityId || !["current", "target", "currentNotes", "targetNotes"].includes(kind) || !DIMENSIONS.some(([key]) => key === dimension)) return;
    const key = capabilityL2BatchDraftKey(detail, capabilityId);
    model.capabilityL2BatchDrafts ||= {};
    model.capabilityL2BatchDraftDirty ||= {};
    model.capabilityL2BatchDrafts[key] ||= { current: {}, target: {}, currentNotes: {}, targetNotes: {} };
    model.capabilityL2BatchDraftDirty[key] ||= {
      current: false,
      target: false,
      currentNotes: false,
      targetNotes: false,
      currentDimensions: {},
      targetDimensions: {},
      currentNoteDimensions: {},
      targetNoteDimensions: {},
    };
    model.capabilityL2BatchDrafts[key][kind][dimension] = text(value);
    model.capabilityL2BatchDraftDirty[key][kind] = true;
    const dirty = model.capabilityL2BatchDraftDirty[key];
    dirty.edit = (dirty.edit || 0) + 1;
    model.capabilityL2BatchDraftDirty[key].revision ??= detail.project.revision;
    model.capabilityL2BatchDraftDirty[key].binding ??= detail.project.binding;
    const mapKey = {
      current: "currentDimensions",
      target: "targetDimensions",
      currentNotes: "currentNoteDimensions",
      targetNotes: "targetNoteDimensions",
    }[kind];
    if (kind === "current") model.capabilityL2BatchDrafts[key].currentCleared = false;
    if (kind === "target") model.capabilityL2BatchDrafts[key].targetCleared = false;
    if (mapKey) model.capabilityL2BatchDraftDirty[key][mapKey][dimension] = true;
  }

  function capabilityApplicabilityState(detail, items) {
    const rows = list(items);
    const applicableCount = rows.filter((item) => scoreEntry(detail, item.id).isApplicable !== false).length;
    const totalCount = rows.length;
    return {
      totalCount,
      applicableCount,
      isEmpty: totalCount === 0,
      isAllNotApplicable: totalCount > 0 && applicableCount === 0,
      isPartiallyApplicable: applicableCount > 0 && applicableCount < totalCount,
    };
  }

  function capabilityBatchState(detail, items) {
    const rows = list(items);
    const applicableItems = rows.filter((item) => scoreEntry(detail, item.id).isApplicable !== false);
    const hasAnyScore = applicableItems.some((item) => {
      const entry = scoreEntry(detail, item.id);
      return DIMENSIONS.some(([key]) => LEVELS.includes(entry.elements?.[key]) || LEVELS.includes(entry.reviewElements?.[key]));
    });
    const hasAnyTarget = applicableItems.some((item) => {
      const entry = scoreEntry(detail, item.id);
      return DIMENSIONS.some(([key]) => LEVELS.includes(entry.targetElements?.[key]));
    });
    const hasAllScores = applicableItems.length > 0 && applicableItems.every((item) => {
      const entry = scoreEntry(detail, item.id);
      return DIMENSIONS.every(([key]) => LEVELS.includes(currentDimensionLevel(entry, key)));
    });
    const hasAllTargets = applicableItems.length > 0 && applicableItems.every((item) => {
      const entry = scoreEntry(detail, item.id);
      return DIMENSIONS.every(([key]) => LEVELS.includes(entry.targetElements?.[key]));
    });
    const hasItems = rows.length > 0;
    const hasApplicableItems = applicableItems.length > 0;
    const mutable = Boolean(hasItems && !detail.project.readOnly);
    const canApplyCurrent = Boolean(hasApplicableItems && !detail.project.readOnly && !hasAnyScore);
    const canApplyTarget = Boolean(hasApplicableItems && !detail.project.readOnly && !hasAnyTarget);
    const canClearCurrent = Boolean(mutable && hasAnyScore);
    const canClearTarget = Boolean(mutable && hasAnyTarget);
    const reason = !hasItems
      ? "当前能力没有可统一设置的实际评估点。"
      : detail.project.readOnly
          ? "当前项目已锁定，只能查看下级评估设置。"
          : hasAnyScore
            ? "下属评估点已有当前评分，清空后才能再次统一设置。"
            : !hasApplicableItems
              ? "当前能力下没有适用的评估点。"
              : "下属评估点均未设置当前评分，可以统一设置一个初始等级。";
    const targetReason = !hasItems
      ? "当前能力没有可统一设置的实际评估点。"
      : detail.project.readOnly
          ? "当前项目已锁定，只能查看下级目标状态。"
          : hasAnyTarget
            ? "下属评估点已有目标，清空后才能再次统一设置。"
            : !hasApplicableItems
              ? "当前能力下没有适用的评估点。"
              : "下属评估点均未设置目标，可以统一设置。";
    return {
      allowed: canApplyCurrent,
      canApply: canApplyCurrent,
      canClear: canClearCurrent,
      hasAnyScore,
      hasAnyTarget,
      hasItems,
      hasServiceItems: hasItems,
      itemCount: applicableItems.length,
      serviceItemCount: applicableItems.length,
      current: { hasAny: hasAnyScore, hasAll: hasAllScores, canApply: canApplyCurrent, canClear: canClearCurrent },
      target: { hasAny: hasAnyTarget, hasAll: hasAllTargets, canApply: canApplyTarget, canClear: canClearTarget, reason: targetReason },
      reason,
    };
  }

  function targetConflictMessage(conflict) {
    const dimensionConflicts = list(conflict?.targetDimensionConflicts);
    if (dimensionConflicts.length) {
      const first = dimensionConflicts[0];
      const suffix = dimensionConflicts.length > 1 ? `等 ${dimensionConflicts.length} 个维度` : "";
      return `${first.dimensionLabel || "目标状态"}${suffix}不能低于当前状态 ${first.currentLevel || first.minimumTargetLevel || ""}，请提高目标状态等级`;
    }
    return `目标等级不能低于当前评分计算等级 ${conflict?.minimumTargetLevel || conflict?.currentLevel || ""}，请先修改目标等级`;
  }

  function scorePointIsComplete(detail, itemId, entry = scoreEntry(detail, itemId)) {
    const pointResult = scoreItemResult(detail, itemId);
    if (!detail?.resultStale && pointResult) return pointResult.isComplete === true;
    return entryIsComplete(entry) && pointResult?.targetBelowCurrent !== true;
  }

  function scoringNavigationBlocked(detail, nextItemId) {
    const currentItemId = model.selectedScoreItemId;
    if (!currentItemId || currentItemId === nextItemId) return false;
    if (detail?.resultStale || model.calculating) {
      showToast("正在校验当前评分与目标等级，请稍候再切换评估点", "info");
      return true;
    }
    const conflict = scoreTargetConflict(detail, currentItemId);
    if (!conflict) return false;
    showToast(targetConflictMessage(conflict), "error");
    render();
    scheduleScoringLanding(detail, currentItemId, { targetConflict: true });
    return true;
  }

  function hierarchyExpansion(detail) {
    const projectId = detail?.project?.id || "default";
    if (!(model.hierarchyExpansionByProject[projectId] instanceof Set)) model.hierarchyExpansionByProject[projectId] = new Set();
    return model.hierarchyExpansionByProject[projectId];
  }

  function scoreDirectoryUi(detail) {
    const projectId = detail?.project?.id || "default";
    const current = model.scoreDirectoryUiByProject[projectId];
    if (!current || typeof current !== "object") {
      model.scoreDirectoryUiByProject[projectId] = { collapsed: false, width: DIRECTORY_PANE_METRICS.defaultWidth };
    }
    return model.scoreDirectoryUiByProject[projectId];
  }

  function clampScoreDirectoryWidth(value, shell = null) {
    const adaptiveScale = Math.max(1, Number(document.documentElement.dataset.sapdUiScale) || 1);
    const shellWidth = shell ? shell.getBoundingClientRect().width / adaptiveScale : 0;
    const availableMaximum = shellWidth
      ? Math.max(SCORE_DIRECTORY_MIN_WIDTH, shellWidth - SCORE_WORKBENCH_MIN_WIDTH - 6)
      : SCORE_DIRECTORY_MAX_WIDTH;
    return Math.round(Math.min(SCORE_DIRECTORY_MAX_WIDTH, availableMaximum, Math.max(SCORE_DIRECTORY_MIN_WIDTH, Number(value) || DIRECTORY_PANE_METRICS.defaultWidth)));
  }

  function applyScoreDirectoryWidth(shell, ui) {
    if (!shell || !ui) return;
    ui.width = clampScoreDirectoryWidth(ui.width, shell);
    shell.style.setProperty("--maturity-score-directory-width", `${ui.width}px`);
    const handle = shell.querySelector("[data-maturity-score-directory-resizer]");
    if (handle) handle.setAttribute("aria-valuenow", String(ui.width));
  }

  function beginScoreDirectoryResize(event) {
    const handle = event.target.closest?.("[data-maturity-score-directory-resizer]");
    if (!handle || event.button !== 0) return;
    const detail = activeDetail();
    const shell = handle.closest(".maturity-v4-scoring-shell");
    if (!detail || !shell || shell.classList.contains("is-directory-collapsed")) return;
    event.preventDefault();
    const ui = scoreDirectoryUi(detail);
    const adaptiveScale = Math.max(1, Number(document.documentElement.dataset.sapdUiScale) || 1);
    const startX = event.clientX;
    const startWidth = clampScoreDirectoryWidth(ui.width, shell);
    document.body.classList.add("is-resizing");
    model.scoreDirectoryResizeCleanup?.();
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      document.body.classList.remove("is-resizing");
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", finish);
      document.removeEventListener("pointercancel", finish);
      if (model.scoreDirectoryResizeCleanup === finish) model.scoreDirectoryResizeCleanup = null;
    };
    const move = (moveEvent) => {
      ui.width = startWidth + (moveEvent.clientX - startX) / adaptiveScale;
      applyScoreDirectoryWidth(shell, ui);
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", finish, { once: true });
    document.addEventListener("pointercancel", finish, { once: true });
    model.scoreDirectoryResizeCleanup = finish;
  }

  function hierarchyKey(level, id) {
    return `${level}:${id}`;
  }

  function expandHierarchyPathToCapability(detail, capabilityId) {
    const expanded = hierarchyExpansion(detail);
    const capability = list(detail.template?.capabilities).find((item) => item.id === capabilityId);
    if (!capability) return;
    expanded.add(hierarchyKey("L2", capability.id));
    const l1 = list(detail.template?.categories).find((item) => item.id === capability.categoryId);
    if (l1) {
      expanded.add(hierarchyKey("L1", l1.id));
      if (l1.parentId) expanded.add(hierarchyKey("L0", l1.parentId));
    }
  }

  function resetCapabilityBatchUi() {
    model.capabilityBatchOpen = false;
    model.capabilityBatchClearConfirmId = "";
    model.capabilityTargetClearConfirmId = "";
  }

  function aggregateLevelOptions(value) {
    const mixed = value === "__mixed__";
    return `${mixed ? '<option value="" selected disabled>混合</option>' : ""}${levelOptions(mixed ? "__mixed__" : value, { includeEmpty: true, compact: true })}`;
  }

  function commonScoreValue(rows, getter) {
    const values = rows.map(getter).filter((value) => LEVELS.includes(value));
    if (!values.length) return "";
    return new Set(values).size === 1 && values.length === rows.length ? values[0] : "__mixed__";
  }

  function focusDirectState(items, entries) {
    const rows = items.map((item) => entries.get(item.id) || { scoreItemId: item.id, isApplicable: true, elements: {}, targetLevel: "" });
    const applicableRows = rows.filter((entry) => entry.isApplicable !== false);
    const applicability = rows.length && rows.every((entry) => entry.isApplicable === false) ? "false" : rows.some((entry) => entry.isApplicable === false) ? "mixed" : "true";
    return {
      applicability,
      elements: DIMENSIONS.reduce((values, [key]) => ({ ...values, [key]: commonScoreValue(applicableRows, (entry) => entry.elements?.[key]) }), {}),
      targetLevel: commonScoreValue(applicableRows, (entry) => entry.targetLevel),
    };
  }

  function aggregateStatus(result, stale = false) {
    if (stale) return { label: "更新中", tone: "is-review" };
    if (result?.status === "not_applicable") return { label: "不适用", tone: "is-muted" };
    if (!result || result.currentIndex == null) return { label: "未评分", tone: "is-muted" };
    if (Number(result.completionRate || 0) >= 100) return { label: "已完成", tone: "is-good" };
    return { label: "填写中", tone: "is-warn" };
  }

  function renderAggregateSummary(result, stale = false) {
    const status = aggregateStatus(result, stale);
    const notApplicable = result?.status === "not_applicable";
    const currentLevel = notApplicable ? "N/A" : LEVELS.includes(result?.currentLevel) ? result.currentLevel : "未评分";
    const targetLevel = notApplicable ? "N/A" : LEVELS.includes(result?.targetLevel) ? result.targetLevel : "未设置";
    const completion = notApplicable ? "不适用" : `${Number(result?.completionRate || 0).toFixed(0)}%`;
    return `<span class="maturity-v2-aggregate-summary"><span>当前 <b>${escapeHtml(currentLevel)}</b>${notApplicable || result?.currentIndex == null ? "" : ` ${escapeHtml(result.currentIndex)}`}</span><span>目标 <b>${escapeHtml(targetLevel)}</b></span><span>完成 ${completion}</span><span class="maturity-v1-row-status ${status.tone}">${status.label}</span></span>`;
  }

  function renderHierarchyRow({ className, levelKey, label, id, code, name, result, expanded, stale }) {
    return `<tr class="${className}" data-hierarchy-row="${escapeHtml(levelKey)}:${escapeHtml(id)}"><td colspan="10"><button class="maturity-v2-hierarchy-toggle" type="button" data-maturity-action="toggle-score-hierarchy" data-hierarchy-level="${escapeHtml(levelKey)}" data-hierarchy-id="${escapeHtml(id)}" aria-expanded="${expanded}"><span class="maturity-v2-hierarchy-action">${expanded ? "收起" : "展开"}</span><span>${escapeHtml(label)}</span><strong>${escapeHtml(code || `自定义 ${levelKey}`)} ${escapeHtml(name)}</strong>${renderAggregateSummary(result, stale)}</button></td></tr>`;
  }

  function byTemplateOrder(rows) {
    return [...list(rows)].sort((left, right) => {
      const leftOrder = left?.sortOrder == null || left.sortOrder === "" || !Number.isFinite(Number(left.sortOrder)) ? Number.MAX_SAFE_INTEGER : Number(left.sortOrder);
      const rightOrder = right?.sortOrder == null || right.sortOrder === "" || !Number.isFinite(Number(right.sortOrder)) ? Number.MAX_SAFE_INTEGER : Number(right.sortOrder);
      return leftOrder - rightOrder || text(left?.code || left?.name).localeCompare(text(right?.code || right?.name), "zh-Hans-CN", { numeric: true });
    });
  }

  function renderScoringTabLegacy(detail) {
    const template = detail.template;
    const capabilities = includedCapabilities(template);
    if (!capabilities.length) return `<div class="maturity-v1-empty">当前模板没有可评分能力。</div>`;
    const capabilityById = new Map(capabilities.map((item) => [item.id, item]));
    const focuses = list(template.focuses).filter((item) => capabilityById.has(item.capabilityId) && item.included !== false);
    const focusById = new Map(focuses.map((item) => [item.id, item]));
    const allScoreItems = list(template.scoreItems).filter((item) => focusById.has(item.focusId));
    const entries = scoreEntryMap(detail);
    const search = text(model.scoringSearch).trim().toLowerCase();
    const scoreItems = allScoreItems.filter((item) => {
      const focus = focusById.get(item.focusId) || {};
      const capability = capabilityById.get(item.capabilityId) || {};
      const service = list(template.services).find((candidate) => candidate.id === item.serviceId) || {};
      const entry = entries.get(item.id) || {};
      const complete = entryIsComplete(entry);
      if (model.scoringStatus === "unscored" && complete) return false;
      if (model.scoringStatus === "complete" && (entry.isApplicable === false || !entryIsComplete(entry))) return false;
      if (model.scoringStatus === "na" && entry.isApplicable !== false) return false;
      if (model.scoringEvidence === "missing" && entry.isApplicable !== false && entry.evidenceLevel && entry.evidenceLevel !== "E0") return false;
      if (!search) return true;
      return [focus.code, focus.name, capability.code, capability.name, service.code, service.name, item.scopeCode, item.scopeName].join(" ").toLowerCase().includes(search);
    });
    const selectedItem = allScoreItems.find((item) => item.id === model.selectedScoreItemId) || null;
    const summary = summaryOf(detail);
    const categories = byTemplateOrder(list(template.categories).filter((item) => item.included !== false));
    const l0Categories = categories.filter((item) => categoryCapabilityLevel(item) === "L0");
    const l1Categories = categories.filter((item) => categoryCapabilityLevel(item) === "L1");
    const expandedKeys = hierarchyExpansion(detail);
    const forceExpanded = Boolean(search || model.scoringStatus !== "all" || model.scoringEvidence !== "all");
    const isExpanded = (level, id) => forceExpanded || expandedKeys.has(hierarchyKey(level, id));
    const categoryResults = new Map([...list(detail.result?.categoryResults), ...list(detail.result?.subCategoryResults)].map((item) => [item.id, item]));
    const capabilityResults = new Map(list(detail.result?.capabilityResults).map((item) => [item.id, item]));
    const focusResults = new Map(list(detail.result?.focusResults).map((item) => [item.id, item]));
    const stale = Boolean(detail.resultStale || model.calculating);
    const renderFocusRows = (focus) => {
      const visibleItems = byTemplateOrder(scoreItems.filter((item) => item.focusId === focus.id));
      if (!visibleItems.length) return "";
      const allItems = byTemplateOrder(allScoreItems.filter((item) => item.focusId === focus.id));
      const direct = focusDirectState(allItems, entries);
      const expanded = isExpanded("FOCUS", focus.id);
      const focusResult = focusResults.get(focus.id);
      const focusStatus = aggregateStatus(focusResult, stale);
      const applicabilityOptions = direct.applicability === "mixed" ? '<option value="" selected disabled>部分适用</option>' : "";
      return `<tr class="maturity-v2-focus-group" data-focus-group="${escapeHtml(focus.id)}">
        <td><button class="maturity-v2-focus-toggle" type="button" data-maturity-action="toggle-score-hierarchy" data-hierarchy-level="FOCUS" data-hierarchy-id="${escapeHtml(focus.id)}" aria-expanded="${expanded}"><span>${expanded ? "收起" : "展开"}</span><strong>${escapeHtml(focus.code || "自定义关注点")} ${escapeHtml(focus.name)}</strong></button></td>
        <td><span class="maturity-v2-focus-batch-label">关注点统一设置</span><small>${allItems.length} 个下级评估点</small></td>
        <td><select class="maturity-v2-applicability-select" data-focus-applicability data-focus-id="${escapeHtml(focus.id)}" ${detail.project.readOnly ? "disabled" : ""} aria-label="${escapeHtml(focus.name)}是否适用">${applicabilityOptions}<option value="true"${direct.applicability === "true" ? " selected" : ""}>适用</option><option value="false"${direct.applicability === "false" ? " selected" : ""}>不适用</option></select></td>
        ${DIMENSIONS.map(([key, label]) => `<td><select class="maturity-v2-dimension-select" data-focus-score-dimension="${key}" data-focus-id="${escapeHtml(focus.id)}" ${direct.applicability === "false" || detail.project.readOnly ? "disabled" : ""} aria-label="${escapeHtml(focus.name)}统一${escapeHtml(label)}评分">${aggregateLevelOptions(direct.elements[key])}</select></td>`).join("")}
        <td><span class="maturity-v1-level ${levelTone(focusResult?.currentLevel)}">${escapeHtml(LEVELS.includes(focusResult?.currentLevel) ? focusResult.currentLevel : "未计算")}</span><small>${focusResult?.currentIndex == null ? "服务评分后汇总" : `${focusResult.currentIndex} / ${focusResult.currentPercent}`}</small></td>
        <td><select data-focus-score-field="targetLevel" data-focus-id="${escapeHtml(focus.id)}" ${direct.applicability === "false" || detail.project.readOnly ? "disabled" : ""} aria-label="${escapeHtml(focus.name)}统一目标等级">${aggregateLevelOptions(direct.targetLevel)}</select><small>${focusResult?.targetLevel && LEVELS.includes(focusResult.targetLevel) ? `汇总 ${focusResult.targetLevel}` : "未设置"}</small></td>
        <td><span class="maturity-v1-row-status ${focusStatus.tone}">${focusStatus.label}</span><small>${detail.localSaveState === "error" ? "保存失败" : detail.lastSavedAt ? "已保存" : "未保存"}</small></td>
      </tr>${expanded ? visibleItems.map((item) => renderScoreRow(detail, item, focus, entries.get(item.id), item.id === selectedItem?.id)).join("") : ""}`;
    };
    const capabilityRows = (capability) => {
      const capabilityFocuses = byTemplateOrder(focuses.filter((focus) => focus.capabilityId === capability.id && scoreItems.some((item) => item.focusId === focus.id)));
      if (!capabilityFocuses.length) return "";
      const expanded = isExpanded("L2", capability.id);
      return `${renderHierarchyRow({ className: "maturity-v2-capability-group", levelKey: "L2", label: "能力 L2", id: capability.id, code: capability.code, name: capability.name, result: capabilityResults.get(capability.id), expanded, stale })}${expanded ? capabilityFocuses.map(renderFocusRows).join("") : ""}`;
    };
    const l1Rows = (category) => {
      const childCapabilities = byTemplateOrder(capabilities.filter((capability) => capability.categoryId === category.id && scoreItems.some((item) => item.capabilityId === capability.id)));
      if (!childCapabilities.length) return "";
      const expanded = isExpanded("L1", category.id);
      return `${renderHierarchyRow({ className: "maturity-v2-l1-group", levelKey: "L1", label: "能力 L1", id: category.id, code: category.code, name: category.name, result: categoryResults.get(category.id), expanded, stale })}${expanded ? childCapabilities.map(capabilityRows).join("") : ""}`;
    };
    const renderedL1Ids = new Set();
    const groupedRows = [
      ...l0Categories.map((category) => {
        const rows = l1Categories.filter((item) => item.parentId === category.id).map((item) => {
          const output = l1Rows(item);
          if (output) renderedL1Ids.add(item.id);
          return output;
        }).join("");
        if (!rows) return "";
        const expanded = isExpanded("L0", category.id);
        return `${renderHierarchyRow({ className: "maturity-v2-l0-group", levelKey: "L0", label: "能力 L0", id: category.id, code: category.code, name: category.name, result: categoryResults.get(category.id), expanded, stale })}${expanded ? rows : ""}`;
      }),
      ...l1Categories.filter((category) => !renderedL1Ids.has(category.id)).map((category) => {
        const output = l1Rows(category);
        if (output) renderedL1Ids.add(category.id);
        return output;
      }),
      ...byTemplateOrder(capabilities.filter((capability) => !l1Categories.some((category) => category.id === capability.categoryId))).map(capabilityRows),
    ].join("");
    return `
      <section class="maturity-v1-section maturity-v2-scoring-workspace">
        <div class="maturity-v2-scoring-toolbar">
          <div><span>四维评分</span><h3>${Number(summary.completionRate || 0).toFixed(0)}% 已完成</h3><small>${summary.scoredItemCount || 0} / ${summary.applicableItemCount ?? allScoreItems.length} 个适用评估点 · ${isolatedSaveMessage(detail) || (detail.localSaveState === "error" ? "保存失败" : model.calculating ? "已保存，正在试算" : detail.resultStale ? "已保存，等待汇总" : "已保存并完成汇总")}</small></div>
          <label><span>跳转到能力 L2</span><select data-maturity-capability-jump><option value="">选择能力</option>${capabilities.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.code || "自定义")} ${escapeHtml(item.name)}</option>`).join("")}</select></label>
          <label class="maturity-v2-score-search"><span>搜索评估点</span><input type="search" value="${escapeHtml(model.scoringSearch)}" placeholder="关注点、服务或作用域" autocomplete="off" data-maturity-score-search /></label>
          <label><span>状态</span><select data-maturity-score-filter="status"><option value="all">全部状态</option><option value="unscored"${model.scoringStatus === "unscored" ? " selected" : ""}>未完成</option><option value="complete"${model.scoringStatus === "complete" ? " selected" : ""}>已完成</option><option value="na"${model.scoringStatus === "na" ? " selected" : ""}>不适用</option></select></label>
          <label><span>证据（辅助）</span><select data-maturity-score-filter="evidence"><option value="all">全部</option><option value="missing"${model.scoringEvidence === "missing" ? " selected" : ""}>无证据</option></select></label>
          <div class="maturity-v1-toolbar"><button class="maturity-v1-button is-secondary" type="button" data-maturity-action="export-score-exchange">下载评分表</button><button class="maturity-v1-button is-secondary" type="button" data-maturity-action="trigger-score-import">上传评分文件</button><input type="file" accept="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.xlsx" hidden data-maturity-score-file /></div>
        </div>
        <div class="maturity-v1-table-wrap maturity-v1-score-table-scroll"><table class="maturity-v1-table maturity-v1-score-table maturity-v2-score-table"><thead><tr><th>安全技术服务 / 关注点评估项</th><th>类型 / 作用域</th><th>是否适用</th><th>组织</th><th>流程</th><th>工具</th><th>数据</th><th>系统当前</th><th>目标等级</th><th>状态</th></tr></thead><tbody>${groupedRows || `<tr><td colspan="10"><div class="maturity-v1-table-empty"><strong>没有符合条件的评估点</strong><span>清空搜索或筛选后继续评分。</span><button class="maturity-v1-button is-secondary" type="button" data-maturity-action="clear-score-filters">清空筛选</button></div></td></tr>`}</tbody></table></div>
      </section>
    `;
  }

  function scoringSelection(detail) {
    const active = activeTemplateData(detail.template);
    const categories = byTemplateOrder(active.categories.filter((item) => item.included !== false));
    const categoryById = new Map(categories.map((item) => [item.id, item]));
    const capabilities = byTemplateOrder(active.capabilities);
    const preferredCapabilityId = model.selectedCapabilityId || detail.scoringLocation?.capabilityId;
    const capability = capabilities.find((item) => item.id === preferredCapabilityId) || null;
    const l1 = capability ? categoryById.get(capability.categoryId) || null : null;
    const l0 = l1?.parentId ? categoryById.get(l1.parentId) || null : null;
    const focuses = capability
      ? byTemplateOrder(active.focuses.filter((item) => item.capabilityId === capability.id))
      : [];
    const preferredFocusId = model.selectedFocusId || detail.scoringLocation?.focusId;
    const focus = focuses.find((item) => item.id === preferredFocusId) || null;
    const scoreItems = focus
      ? byTemplateOrder(active.scoreItems.filter((item) => item.focusId === focus.id))
      : [];
    const preferredScoreItemId = model.selectedScoreItemId || detail.scoringLocation?.scoreItemId;
    const scoreItem = scoreItems.find((item) => item.id === preferredScoreItemId) || null;
    const storedViewLevel = text(model.selectedScoreViewLevel || detail.scoringLocation?.viewLevel).toUpperCase();
    const storedViewId = text(model.selectedScoreViewId || detail.scoringLocation?.viewId);
    const validView = storedViewLevel === "L0"
      ? categories.some((item) => item.id === storedViewId && categoryCapabilityLevel(item) === "L0")
      : storedViewLevel === "L1"
        ? categories.some((item) => item.id === storedViewId && categoryCapabilityLevel(item) === "L1")
        : storedViewLevel === "L2"
          ? capabilities.some((item) => item.id === storedViewId)
          : storedViewLevel === "FOCUS"
            ? active.focuses.some((item) => item.id === storedViewId)
            : false;
    const location = detail.scoringLocation || {};
    const stale = Boolean((location.binding && location.binding !== (detail.project.binding || detail.project.templateSnapshotId))
      || (preferredCapabilityId && !capability) || (preferredFocusId && !focus)
      || (preferredScoreItemId && !scoreItem) || (storedViewId && !validView)
      || (storedViewLevel === "FOCUS" && storedViewId && storedViewId !== focus?.id)
      || (storedViewLevel === "L2" && storedViewId !== capability?.id)
      || (storedViewLevel === "L1" && storedViewId !== l1?.id) || (storedViewLevel === "L0" && storedViewId !== l0?.id)
      || (location.scopeCode != null && location.scoreItemId === scoreItem?.id && text(location.scopeCode) !== text(scoreItem?.scopeCode)));
    if (stale || !capability || ((!scoreItem || !focus) && (!storedViewLevel || storedViewLevel === "FOCUS"))) {
      return { active, categories, categoryById, capabilities, capability, l1, l0, focuses, focus, scoreItems,
        scoreItem: null, viewLevel: "", viewId: "", needsSelection: true, stale };
    }
    const viewLevel = validView ? storedViewLevel : "FOCUS";
    const viewId = validView ? storedViewId : focus?.id || "";
    model.selectedCapabilityId = capability?.id || "";
    model.selectedFocusId = focus?.id || "";
    model.selectedScoreItemId = scoreItem?.id || "";
    model.selectedScoreViewLevel = viewLevel;
    model.selectedScoreViewId = viewId;
    detail.scoringLocation = {
      capabilityId: model.selectedCapabilityId,
      focusId: model.selectedFocusId,
      scoreItemId: model.selectedScoreItemId,
      viewLevel,
      viewId,
    };
    const projectId = detail.project?.id || "default";
    if (!model.directoryInitializedByProject[projectId] && capability) {
      expandHierarchyPathToCapability(detail, capability.id);
      if (focus) hierarchyExpansion(detail).add(hierarchyKey("FOCUS", focus.id));
      model.directoryInitializedByProject[projectId] = true;
    }
    return { active, categories, categoryById, capabilities, capability, l1, l0, focuses, focus, scoreItems, scoreItem, viewLevel, viewId };
  }

  function setScoringHierarchy(detail, level, objectId, { persist = true } = {}) {
    const active = activeTemplateData(detail.template);
    const categories = byTemplateOrder(active.categories.filter((item) => item.included !== false));
    const categoryById = new Map(categories.map((item) => [item.id, item]));
    const normalizedLevel = text(level).toUpperCase();
    let capability = null;
    if (normalizedLevel === "L2") {
      capability = active.capabilities.find((item) => item.id === objectId) || null;
    } else if (normalizedLevel === "L1") {
      capability = byTemplateOrder(active.capabilities.filter((item) => item.categoryId === objectId))[0] || null;
    } else if (normalizedLevel === "L0") {
      const l1Ids = new Set(categories.filter((item) => item.parentId === objectId && categoryCapabilityLevel(item) === "L1").map((item) => item.id));
      capability = byTemplateOrder(active.capabilities.filter((item) => l1Ids.has(item.categoryId) || item.categoryId === objectId))[0] || null;
    }
    if (!capability || !["L0", "L1", "L2"].includes(normalizedLevel)) return;
    resetCapabilityBatchUi();
    const focus = byTemplateOrder(active.focuses.filter((item) => item.capabilityId === capability.id))[0] || null;
    const scoreItem = byTemplateOrder(active.scoreItems.filter((item) => item.focusId === focus?.id))[0] || null;
    model.selectedCapabilityId = capability.id;
    model.selectedFocusId = focus?.id || "";
    model.selectedScoreItemId = scoreItem?.id || "";
    model.selectedScoreViewLevel = normalizedLevel;
    model.selectedScoreViewId = objectId;
    if (normalizedLevel === "L0") hierarchyExpansion(detail).add(hierarchyKey("L0", objectId));
    if (normalizedLevel === "L1") {
      hierarchyExpansion(detail).add(hierarchyKey("L1", objectId));
      const category = categoryById.get(objectId);
      if (category?.parentId) hierarchyExpansion(detail).add(hierarchyKey("L0", category.parentId));
    }
    if (normalizedLevel === "L2") expandHierarchyPathToCapability(detail, capability.id);
    detail.scoringLocation = {
      capabilityId: model.selectedCapabilityId,
      focusId: model.selectedFocusId,
      scoreItemId: model.selectedScoreItemId,
      viewLevel: normalizedLevel,
      viewId: objectId,
    };
    if (persist) rememberPosition(detail);
  }

  function setScoringCapability(detail, capabilityId) {
    const active = activeTemplateData(detail.template);
    const capability = active.capabilities.find((item) => item.id === capabilityId);
    if (capability) setScoringHierarchy(detail, "L2", capability.id);
  }

  function setScoringFocus(detail, focusId) {
    const active = activeTemplateData(detail.template);
    const focus = active.focuses.find((item) => item.id === focusId);
    if (!focus) return;
    resetCapabilityBatchUi();
    const scoreItem = byTemplateOrder(active.scoreItems.filter((item) => item.focusId === focus.id))[0];
    model.selectedCapabilityId = focus.capabilityId;
    model.selectedFocusId = focus.id;
    model.selectedScoreItemId = scoreItem?.id || "";
    model.selectedScoreViewLevel = "FOCUS";
    model.selectedScoreViewId = focus.id;
    expandHierarchyPathToCapability(detail, focus.capabilityId);
    hierarchyExpansion(detail).add(hierarchyKey("FOCUS", focus.id));
    detail.scoringLocation = { capabilityId: focus.capabilityId, focusId: focus.id, scoreItemId: model.selectedScoreItemId, viewLevel: "FOCUS", viewId: focus.id };
    rememberPosition(detail);
  }

  function setScoringItem(detail, scoreItemId, { persist = true } = {}) {
    const active = activeTemplateData(detail.template);
    const scoreItem = active.scoreItems.find((item) => item.id === scoreItemId);
    const focus = active.focuses.find((item) => item.id === scoreItem?.focusId);
    if (!scoreItem || !focus) return;
    resetCapabilityBatchUi();
    model.selectedCapabilityId = focus.capabilityId;
    model.selectedFocusId = focus.id;
    model.selectedScoreItemId = scoreItem.id;
    model.selectedScoreViewLevel = "FOCUS";
    model.selectedScoreViewId = focus.id;
    expandHierarchyPathToCapability(detail, focus.capabilityId);
    hierarchyExpansion(detail).add(hierarchyKey("FOCUS", focus.id));
    detail.scoringLocation = { capabilityId: focus.capabilityId, focusId: focus.id, scoreItemId: scoreItem.id, viewLevel: "FOCUS", viewId: focus.id };
    if (persist) rememberPosition(detail);
  }

  function compactChineseName(value) {
    return text(value)
      .replace(/\s+[A-Za-z][A-Za-z\s&/()-]*$/, "")
      .replace(/能力$/, "")
      .trim();
  }

  function renderCapabilityTab(item, active, action, dataName, label) {
    const visibleLabel = label || `${item.code || "自定义"} ${item.name}`;
    return `<button class="maturity-v3-capability-tab ${active ? "is-active" : ""}" type="button" data-maturity-action="${action}" ${dataName}="${escapeHtml(item.id)}" aria-pressed="${active}" title="${escapeHtml(`${item.code || "自定义"} ${item.name}`)}">${escapeHtml(visibleLabel)}</button>`;
  }

  function renderDimensionSummary(result) {
    return DIMENSIONS.map(([key, label]) => `<div><span>${escapeHtml(label)}</span><strong>${result?.dimensionResults?.[key] == null ? "-" : escapeHtml(Number(result.dimensionResults[key]).toFixed(2))}</strong></div>`).join("");
  }

  function resultProgressCopy(result) {
    if (result?.status === "not_applicable") return { rate: null, label: "不适用", tone: "is-muted" };
    if (result?.targetIndex == null) return { rate: null, label: "未设置目标", tone: "is-pending" };
    if (result?.currentIndex == null) return { rate: null, label: "待完成评分", tone: "is-pending" };
    const gap = Number(result?.gapIndex);
    if (Number.isFinite(gap) && gap > 0) return { rate: result.targetAchievementRate, label: `距目标尚差 ${gap.toFixed(2)} 级`, tone: "is-gap" };
    return { rate: result.targetAchievementRate, label: "已达到目标", tone: "is-ready" };
  }

  function renderStatisticDimensionRows(values, { levelValues = false } = {}) {
    return DIMENSIONS.map(([key, label]) => {
      const level = levelValues && LEVELS.includes(values?.[key]) ? values[key] : "";
      const numericValue = level ? LEVELS.indexOf(level) + 1 : values?.[key] == null ? null : Number(values[key]);
      const safeValue = Number.isFinite(numericValue) ? Math.max(1, Math.min(5, numericValue)) : null;
      const ratio = safeValue == null ? 0 : (safeValue - 1) / 4;
      return `<div data-maturity-point-dimension="${escapeHtml(key)}" style="--maturity-stat-ratio:${ratio}"><span>${escapeHtml(label)}</span><i aria-hidden="true"><b></b><em></em><u></u><u></u><u></u><u></u><u></u></i><strong>${safeValue == null ? "—" : escapeHtml(safeValue.toFixed(2))}</strong></div>`;
    }).join("");
  }

  function dimensionProfile(values) {
    return DIMENSIONS.map(([key, label]) => {
      const numeric = values?.[key] == null ? null : Number(values[key]);
      return { key, label, value: Number.isFinite(numeric) ? Math.max(1, Math.min(5, numeric)) : null };
    });
  }

  function profileExtremes(profile) {
    const scored = list(profile).filter((item) => item.value != null).sort((left, right) => right.value - left.value);
    return {
      strongest: scored[0] || null,
      weakest: scored[scored.length - 1] || null,
      spread: scored.length === DIMENSIONS.length ? scored[0].value - scored[scored.length - 1].value : null,
    };
  }

  function renderScoreOverview(detail, item, entry) {
    const pointResult = scoreItemResult(detail, item.id);
    const currentLevel = LEVELS.includes(pointResult?.currentLevel) ? pointResult.currentLevel : "";
    const currentIndex = pointResult?.currentIndex == null ? "—" : Number(pointResult.currentIndex).toFixed(2);
    const targetLevel = LEVELS.includes(pointResult?.targetLevel) ? pointResult.targetLevel : "";
    const targetIndex = pointResult?.targetIndex == null ? "" : Number(pointResult.targetIndex).toFixed(2);
    return `<section class="maturity-v12-score-summary maturity-v15-score-overview sapd-stat-vibrancy" data-maturity-current-summary>
      <header class="maturity-v17-score-overview-heading"><span>评估概览</span></header>
      <div class="maturity-v15-score-overview-body">
        <div class="maturity-v12-score-readout"><div><strong data-maturity-current-index>${escapeHtml(currentIndex)}</strong><span>综合得分</span></div><div><strong data-maturity-current-level>${escapeHtml(currentLevel || "—")}</strong><span>${escapeHtml(LEVEL_NAMES[currentLevel] || "成熟度待计算")}</span></div></div>
        <div class="maturity-v12-score-facts maturity-v16-score-target"><div><span>目标等级</span><strong>${escapeHtml(targetLevel ? `${targetIndex} ${targetLevel} ${LEVEL_NAMES[targetLevel]}` : "未设置")}</strong></div></div>
        <section class="maturity-v15-point-radar" aria-label="当前评估点四维雷达"><header><h3>四维雷达图</h3></header><canvas width="320" height="178" data-maturity-point-radar data-score-item-id="${escapeHtml(item.id)}" aria-label="组织、流程、工具、数据当前与目标四维得分雷达图"></canvas><div class="maturity-v15-radar-legend"><span><i></i>当前状态</span><span class="is-target"><i></i>目标状态</span></div></section>
      </div>
    </section>`;
  }

  function hierarchyResult(detail, level, id) {
    if (level === "L0") return list(detail.result?.categoryResults).find((item) => item.id === id) || null;
    if (level === "L1") return list(detail.result?.subCategoryResults).find((item) => item.id === id) || null;
    if (level === "L2") return list(detail.result?.capabilityResults).find((item) => item.id === id) || null;
    return null;
  }

  function hierarchyChildren(detail, selection) {
    const { viewLevel, viewId } = selection;
    if (viewLevel === "L0") {
      const subCategories = list(detail.result?.subCategoryResults)
        .filter((item) => item.parentId === viewId)
        .map((item) => ({ ...item, level: "L1" }));
      const directCapabilities = list(detail.result?.capabilityResults)
        .filter((item) => item.topCategoryId === viewId && !item.categoryId)
        .map((item) => ({ ...item, level: "L2" }));
      return [...subCategories, ...directCapabilities];
    }
    if (viewLevel === "L1") return list(detail.result?.capabilityResults).filter((item) => item.categoryId === viewId).map((item) => ({ ...item, level: "L2" }));
    if (viewLevel === "L2") return list(detail.result?.focusResults).filter((item) => item.capabilityId === viewId).map((item) => ({ ...item, level: "关注点" }));
    return [];
  }

  function hierarchyDimensionProfile(result) {
    return dimensionProfile(result?.dimensionResults || {});
  }

  function hierarchyLevelLabel(value, emptyLabel) {
    return LEVELS.includes(value) ? value : emptyLabel;
  }

  function renderHierarchyChildRow(item) {
    const notApplicable = item?.status === "not_applicable"
      || (Number(item?.applicableItemCount || 0) === 0 && Number(item?.notApplicableItemCount || 0) > 0);
    const numericCurrent = item?.currentIndex == null ? null : Number(item.currentIndex);
    const current = Number.isFinite(numericCurrent) ? Math.max(1, Math.min(5, numericCurrent)) : null;
    const ratio = current == null ? 0 : (current - 1) / 4;
    const currentLevel = notApplicable ? "N/A" : hierarchyLevelLabel(item?.currentLevel, "未评分");
    const targetLevel = notApplicable ? "N/A" : hierarchyLevelLabel(item?.targetLevel, "未设置");
    const targetValue = item?.targetIndex == null || !Number.isFinite(Number(item.targetIndex)) ? "" : Number(item.targetIndex).toFixed(2);
    const completed = Number(item?.completedItemCount || 0);
    const applicable = Number(item?.applicableItemCount || 0);
    const completionRate = Number(item?.completionRate || 0).toFixed(0);
    return `<div class="${current == null ? "is-unscored" : ""}" style="--maturity-child-ratio:${ratio}">
      <span>${escapeHtml(item.level)}</span>
      <div class="maturity-v14-child-identity"><strong>${escapeHtml(item.code || "自定义")} ${escapeHtml(item.name || "未命名")}</strong><div><i aria-hidden="true"><b></b><em></em></i><small>${notApplicable ? "N/A 不适用" : current == null ? "未评分" : `${current.toFixed(2)} ${escapeHtml(currentLevel)}`}</small></div></div>
      <dl><div><dt>目标</dt><dd>${notApplicable ? "N/A 不适用" : targetValue ? `${escapeHtml(targetValue)} ${escapeHtml(targetLevel)}` : "未设置"}</dd></div><div><dt>评估完成</dt><dd>${notApplicable ? "N/A 不适用" : `${completed} / ${applicable || "—"}`}<small>${notApplicable ? "—" : `${completionRate}%`}</small></dd></div></dl>
    </div>`;
  }

  function renderHierarchyStatistics(detail, selection, stale) {
    const { viewLevel, viewId, categories, capabilities } = selection;
    const object = viewLevel === "L2" ? capabilities.find((item) => item.id === viewId) : categories.find((item) => item.id === viewId);
    const result = hierarchyResult(detail, viewLevel, viewId);
    const progress = resultProgressCopy(result);
    const rate = progress.rate == null ? 0 : Math.max(0, Math.min(100, Number(progress.rate)));
    const completed = Number(result?.completedItemCount || 0);
    const applicable = Number(result?.applicableItemCount || 0);
    const children = hierarchyChildren(detail, selection);
    const childLabel = viewLevel === "L0" ? "下属能力域" : viewLevel === "L1" ? "归属能力" : "归属关注点";
    const childRadarTitle = `${childLabel}雷达图`;
    const currentLevel = LEVELS.includes(result?.currentLevel) ? result.currentLevel : "—";
    const targetLevel = LEVELS.includes(result?.targetLevel) ? result.targetLevel : "—";
    const scoredChildren = children.filter((item) => item.currentIndex != null && Number.isFinite(Number(item.currentIndex)));
    const isL2 = viewLevel === "L2";
    const isHierarchyCompact = ["L0", "L1", "L2"].includes(viewLevel);
    const capabilityItems = isL2 ? capabilityScoreItems(detail, viewId) : [];
    const capabilityBatch = isL2 ? capabilityBatchState(detail, capabilityItems) : null;
    const childComparison = `<section class="maturity-v13-hierarchy-children${isHierarchyCompact ? " maturity-v17-hierarchy-children" : ""}${isL2 ? " maturity-v17-l2-hierarchy-children" : ""}" aria-label="${escapeHtml(childLabel)}统计"><header><div><span>${escapeHtml(childLabel)}比较</span><strong>${children.length} 个对象</strong></div></header>${children.length ? `<div class="maturity-v13-child-list">${children.map(renderHierarchyChildRow).join("")}</div>` : `<div class="maturity-v1-table-empty"><strong>当前层级没有可统计的下级对象</strong></div>`}</section>`;
    if (isL2) {
      const l2CapabilityContext = renderL2CapabilityContext(detail, object, capabilityItems, capabilityBatch);
      const l2Analysis = `<section class="maturity-v14-hierarchy-analysis maturity-v16-hierarchy-strip maturity-v17-hierarchy-analysis maturity-v17-l2-hierarchy-analysis maturity-v18-l2-analysis sapd-stat-vibrancy ${stale ? "is-stale" : ""}" aria-label="当前汇总与双雷达">
        ${l2CapabilityContext}
        <aside class="maturity-v14-hierarchy-insight"><header><h3>当前汇总</h3></header><div class="maturity-v14-hierarchy-readout"><div><strong>${result?.currentIndex == null ? "—" : escapeHtml(Number(result.currentIndex).toFixed(2))}</strong><span>综合得分</span></div><div><strong>${escapeHtml(currentLevel)}</strong><span>${escapeHtml(LEVEL_NAMES[currentLevel] || "成熟度待计算")}</span></div></div><dl><div class="maturity-v22-hierarchy-target"><dt>目标等级</dt><dd>${escapeHtml(targetLevel)}${LEVEL_NAMES[targetLevel] ? ` ${escapeHtml(LEVEL_NAMES[targetLevel])}` : ""}</dd></div><div><dt>完成 / 适用</dt><dd>${completed} / ${applicable || "—"}</dd></div></dl><div class="maturity-v13-achievement"><div><span>目标达成率</span><strong>${progress.rate == null ? "—" : `${Number(progress.rate).toFixed(1)}%`}</strong></div><i role="progressbar" aria-label="目标达成率" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${rate.toFixed(1)}"><b style="width:${rate}%"></b></i><small class="${progress.tone}">${escapeHtml(progress.label)}；评分完成度 ${Number(result?.completionRate || 0).toFixed(0)}%</small></div><div class="maturity-v12-score-dimension-stats" aria-label="四维聚合精确值">${renderStatisticDimensionRows(result?.dimensionResults || {})}</div></aside>
        <div class="maturity-v14-hierarchy-visual"><header><h3>四维成熟度雷达图</h3><div class="maturity-v14-hierarchy-legend"><span><i></i>当前状态</span><span class="is-target"><i></i>目标状态</span></div></header><div class="maturity-v14-hierarchy-radar"><canvas width="440" height="286" data-maturity-hierarchy-radar data-hierarchy-level="L2" data-hierarchy-id="${escapeHtml(viewId)}" aria-label="L2 当前与目标四维成熟度雷达图"></canvas></div></div>
        <section class="maturity-v15-child-radar-panel" aria-label="归属关注点雷达图"><header><h3>归属关注点雷达图</h3><div class="maturity-v15-radar-legend"><span><i></i>当前结果</span><span class="is-target"><i></i>目标等级</span><small>${scoredChildren.length} / ${children.length} 已评分，未评分留空</small></div></header>${children.length >= 3 ? `<canvas width="820" height="360" data-maturity-child-radar data-hierarchy-level="L2" data-hierarchy-id="${escapeHtml(viewId)}" aria-label="L2 归属关注点直接下级成熟度雷达图"></canvas>` : `<div class="maturity-v1-empty-inline">直接下级少于 3 个，保留精确比较列表，不生成可能误导的雷达形状。</div>`}</section>
        ${childComparison}
      </section>`;
      const capabilityScoreBasis = renderL2ScoreBasis(detail, object, capabilityItems, capabilityBatch);
      return `<main class="maturity-v4-score-workbench maturity-v13-hierarchy-workbench maturity-v17-hierarchy-compact maturity-v17-l2-workbench maturity-v17-l2-hierarchy-workbench" aria-label="L2 聚合统计">
        <header class="maturity-v13-hierarchy-heading"><div><span>L2 评估结果</span></div></header>
        ${renderL2Summary(object, result, stale, detail, { showApplicability: false })}
        <div class="maturity-v18-l2-content-grid">${l2Analysis}${capabilityScoreBasis}</div>
        ${renderL2ScoreFooter(detail, object, selection)}
      </main>`;
    }
    return `<main class="maturity-v4-score-workbench maturity-v13-hierarchy-workbench${isHierarchyCompact ? " maturity-v17-hierarchy-compact" : ""}${isL2 ? " maturity-v17-l2-workbench maturity-v17-l2-hierarchy-workbench" : ""}" aria-label="${escapeHtml(viewLevel)} 聚合统计">
      <header class="maturity-v13-hierarchy-heading"><div><span>${escapeHtml(viewLevel)} 评估结果</span><h2>${escapeHtml(object?.code || viewLevel)} ${escapeHtml(object?.name || "未命名")}</h2></div></header>
      <section class="maturity-v14-hierarchy-analysis maturity-v16-hierarchy-strip${isHierarchyCompact ? " maturity-v17-hierarchy-analysis" : ""}${isL2 ? " maturity-v17-l2-hierarchy-analysis" : ""} sapd-stat-vibrancy ${stale ? "is-stale" : ""}" aria-label="当前汇总与双雷达">
        <aside class="maturity-v14-hierarchy-insight"><header><h3>当前汇总</h3></header><div class="maturity-v14-hierarchy-readout"><div><strong>${result?.currentIndex == null ? "—" : escapeHtml(Number(result.currentIndex).toFixed(2))}</strong><span>综合得分</span></div><div><strong>${escapeHtml(currentLevel)}</strong><span>${escapeHtml(LEVEL_NAMES[currentLevel] || "成熟度待计算")}</span></div></div><dl><div class="maturity-v22-hierarchy-target"><dt>目标等级</dt><dd>${escapeHtml(targetLevel)}${LEVEL_NAMES[targetLevel] ? ` ${escapeHtml(LEVEL_NAMES[targetLevel])}` : ""}</dd></div><div><dt>完成 / 适用</dt><dd>${completed} / ${applicable || "—"}</dd></div></dl><div class="maturity-v13-achievement"><div><span>目标达成率</span><strong>${progress.rate == null ? "—" : `${Number(progress.rate).toFixed(1)}%`}</strong></div><i role="progressbar" aria-label="目标达成率" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${rate.toFixed(1)}"><b style="width:${rate}%"></b></i><small class="${progress.tone}">${escapeHtml(progress.label)}；评分完成度 ${Number(result?.completionRate || 0).toFixed(0)}%</small></div><div class="maturity-v12-score-dimension-stats" aria-label="四维聚合精确值">${renderStatisticDimensionRows(result?.dimensionResults || {})}</div></aside>
        <div class="maturity-v14-hierarchy-visual"><header><h3>四维成熟度雷达图</h3><div class="maturity-v14-hierarchy-legend"><span><i></i>当前状态</span><span class="is-target"><i></i>目标状态</span></div></header><div class="maturity-v14-hierarchy-radar"><canvas width="440" height="286" data-maturity-hierarchy-radar data-hierarchy-level="${escapeHtml(viewLevel)}" data-hierarchy-id="${escapeHtml(viewId)}" aria-label="${escapeHtml(viewLevel)} 当前与目标四维成熟度雷达图"></canvas></div></div>
        <section class="maturity-v15-child-radar-panel" aria-label="${escapeHtml(childRadarTitle)}">
        <header><h3>${escapeHtml(childRadarTitle)}</h3><div class="maturity-v15-radar-legend"><span><i></i>当前结果</span><span class="is-target"><i></i>目标等级</span><small>${scoredChildren.length} / ${children.length} 已评分，未评分留空</small></div></header>
        ${children.length >= 3 ? `<canvas width="820" height="360" data-maturity-child-radar data-hierarchy-level="${escapeHtml(viewLevel)}" data-hierarchy-id="${escapeHtml(viewId)}" aria-label="${escapeHtml(childLabel)}直接下级成熟度雷达图"></canvas>` : `<div class="maturity-v1-empty-inline">直接下级少于 3 个，保留精确比较列表，不生成可能误导的雷达形状。</div>`}
        </section>
        ${isHierarchyCompact ? childComparison : ""}
      </section>
      ${isHierarchyCompact ? "" : childComparison}
    </main>`;
  }

  function renderL2Summary(capability, result, stale, detail = activeDetail(), { showApplicability = true } = {}) {
    const notApplicable = result?.status === "not_applicable";
    const currentLevel = notApplicable ? "N/A" : LEVELS.includes(result?.currentLevel) ? result.currentLevel : "未评分";
    const targetLevel = notApplicable ? "N/A" : LEVELS.includes(result?.targetLevel) ? result.targetLevel : "未设置";
    const completed = Number(result?.completedItemCount || 0);
    const applicable = Number(result?.applicableItemCount || 0);
    const notApplicableCount = Number(result?.notApplicableItemCount || 0);
    const total = applicable + notApplicableCount;
    const capabilityItems = detail && capability?.id ? capabilityScoreItems(detail, capability.id) : [];
    const applicability = capabilityApplicabilityState(detail, capabilityItems);
    const applicabilityChecked = !applicability.isEmpty && !applicability.isAllNotApplicable;
    const applicabilityDisabled = !detail || detail.project.readOnly || applicability.isEmpty;
    const applicabilityAriaState = applicability.isPartiallyApplicable ? "mixed" : applicabilityChecked ? "true" : "false";
    const applicabilityMarkup = showApplicability
      ? `<label class="maturity-v4-focus-applicability maturity-v25-l2-applicability" data-maturity-l2-applicability-state="${applicability.isEmpty ? "empty" : applicability.isAllNotApplicable ? "not-applicable" : applicability.isPartiallyApplicable ? "mixed" : "applicable"}"><input type="checkbox" data-capability-applicability-toggle data-capability-id="${escapeHtml(capability.id || "")}" ${applicabilityChecked ? "checked" : ""} ${applicabilityDisabled ? "disabled" : ""} aria-checked="${applicabilityAriaState}" aria-label="${escapeHtml(capability.name || "当前能力")}是否适用" /><span>适用性</span><strong>${applicability.isEmpty ? "无下级评估点" : applicability.isAllNotApplicable ? "不适用" : applicability.isPartiallyApplicable ? "部分适用" : "适用"}</strong></label>`
      : "";
    return `<section class="maturity-v3-l2-summary sapd-stat-vibrancy ${stale ? "is-stale" : ""}" aria-label="当前能力 L2 汇总">
      <div class="maturity-v3-l2-identity"><div class="maturity-v25-l2-identity-row"><h3>${escapeHtml(capability.code || "自定义 L2")} ${escapeHtml(capability.name)}</h3>${applicabilityMarkup}</div></div>
      <dl class="maturity-v22-maturity-summary"><div class="is-current"><dt>当前成熟度</dt><dd>${renderLevelScore(currentLevel, result?.currentIndex)}</dd></div><div class="is-target"><dt>目标成熟度</dt><dd>${renderLevelScore(targetLevel, result?.targetIndex, "目标指数")}</dd></div></dl>
      <div class="maturity-v3-dimension-summary maturity-v19-dimension-summary"><span>评估维度均值</span>${renderDimensionSummary(result)}</div>
      <div class="maturity-v22-point-summary"><span>评估点情况</span><div><div class="maturity-v20-applicability-summary" data-maturity-l2-applicability><span>适用性</span><strong>${applicable} / ${total || "—"}</strong><small>适用评估点 / 全部评估点</small></div><div class="maturity-v20-completion-summary"><span>评估进度</span><strong>${completed} / ${applicable || "—"}</strong><small>已完成 / 适用评估点</small></div></div></div>
    </section>`;
  }

  function renderScoringDescription(value, fallback) {
    const description = text(value).trim();
    if (!description) return `<p>${fallback}</p>`;
    return `<button type="button" class="maturity-score-disclosure" aria-expanded="false" aria-controls="maturityScoreDescription" data-maturity-action="toggle-score-description">展开说明</button>
      <p class="maturity-score-description" id="maturityScoreDescription">${escapeHtml(description)}</p>`;
  }

  function renderL2CapabilityContext(detail, capability, items, batch = capabilityBatchState(detail, items)) {
    if (!capability?.id) return "";
    const rows = list(items).map((item) => scoreEntry(detail, item.id));
    const applicability = capabilityApplicabilityState(detail, items);
    const completed = list(items).filter((item) => {
      const entry = scoreEntry(detail, item.id);
      return entry.isApplicable !== false && scorePointIsComplete(detail, item.id, entry);
    }).length;
    const state = scoreProgressState(detail, items);
    const applicabilityChecked = !applicability.isEmpty && !applicability.isAllNotApplicable;
    const applicabilityDisabled = detail.project.readOnly || applicability.isEmpty;
    const applicabilityState = applicability.isEmpty
      ? "empty"
      : applicability.isAllNotApplicable
        ? "not-applicable"
        : applicability.isPartiallyApplicable
          ? "mixed"
          : "applicable";
    const applicabilityLabel = applicability.isEmpty
      ? "无下级评估点"
      : applicability.isAllNotApplicable
        ? "不适用"
        : applicability.isPartiallyApplicable
          ? "部分适用"
          : "适用";
    return `<section class="maturity-v4-focus-context maturity-v18-l2-capability-context" aria-label="当前 L2 能力摘要">
      <div class="maturity-v18-focus-copy"><header class="maturity-v18-focus-heading"><h3>${escapeHtml(capability.code || "自定义 L2")} ${escapeHtml(capability.name || "未命名能力")}</h3><label class="maturity-v4-focus-applicability" data-maturity-l2-applicability-state="${applicabilityState}"><input type="checkbox" data-capability-applicability-toggle data-capability-id="${escapeHtml(capability.id)}" ${applicabilityChecked ? "checked" : ""} ${applicabilityDisabled ? "disabled" : ""} aria-checked="${applicability.isPartiallyApplicable ? "mixed" : applicabilityChecked ? "true" : "false"}" aria-label="${escapeHtml(capability.name || "当前能力")}是否适用" /><span>适用性</span><strong>${applicabilityLabel}</strong></label></header>${renderScoringDescription(capability.description, "暂无能力说明")}</div>
      <div class="maturity-v5-focus-status-panel">
        <div class="maturity-v5-focus-status-head">${renderScoreProgressState(state, { compact: true })}</div>
        <dl class="maturity-v5-focus-stats maturity-v17-focus-stats"><div><dt>完成</dt><dd>${completed}/${applicability.applicableCount}</dd></div><div><dt>适用性</dt><dd>${applicability.applicableCount}/${rows.length}</dd></div></dl>
      </div>
    </section>`;
  }

  function renderL2ScoreBasis(detail, capability, items, batch = capabilityBatchState(detail, items)) {
    if (!capability?.id) return "";
    const capabilityAllowedLevels = allowedLevelsForItem(capability);
    const batchAllowed = batchAllowedLevels(detail, items);
    const allowedLevels = (batchAllowed.length ? batchAllowed : capabilityAllowedLevels).filter((level) => capabilityAllowedLevels.includes(level));
    const policy = detail.batchPolicy?.[capability.id];
    if (policy?.allowed === false) return `<p role="status">${escapeHtml(policy.reason)}</p>`;
    const basis = policy?.itemId ? items.find((item) => item.id === policy.itemId) : capability;
    const completeRubric = Boolean(basis && rubricIsComplete(basis));
    const rubricFor = (dimension, level) => rubricRows(basis, dimension).find((entry) => entry.level === level) || null;
    const draft = capabilityL2BatchDraft(detail, capability, items);
    const sideLocks = capabilityL2SideLockState(detail, items);
    const validation = model.l2ValidationError?.capabilityId === capability.id && model.l2ValidationError?.projectId === text(detail.project?.id)
      ? model.l2ValidationError
      : null;
    const sideHeader = (kind, label) => {
      const uniform = capabilityL2UniformMode(detail, capability.id, kind);
      const locked = sideLocks[kind] && !uniform;
      const canClear = capabilityL2SideHasValue(detail, capability.id, items, kind);
      const modeLabel = kind === "target" ? "目标状态" : "当前状态";
      const note = locked
        ? "已锁定：下级存在单独调整；勾选“统一设置”后可整体修改"
        : uniform
          ? isolated() ? "逐维选择，保存前核对受影响的下级" : "统一设置中：选择任一维度等级将同步四维"
          : `${modeLabel}可按维度分别设置`;
      return {
        main: `<div class="maturity-v34-l2-side-header is-${kind} ${locked ? "is-locked" : ""}"><strong>${label}</strong><div class="maturity-v34-l2-side-actions"><label title="${isolated() ? "逐维核对并统一适用下级" : "选择后，点击任一等级会同步该侧四个维度"}"><input type="checkbox" data-maturity-l2-uniform-mode data-capability-id="${escapeHtml(capability.id)}" data-score-mode="${kind}" ${uniform ? "checked" : ""} ${detail.project.readOnly ? "disabled" : ""} /><span>统一设置</span></label><button class="maturity-v1-button is-secondary is-danger maturity-v34-l2-clear-button" type="button" data-maturity-l2-clear-side data-capability-id="${escapeHtml(capability.id)}" data-score-mode="${kind}" ${canClear && !detail.project.readOnly ? "" : "disabled"} title="清空当前 L2 与适用下级的该侧评分">清空已选</button></div></div>`,
        note: `<small class="maturity-v34-l2-side-note is-${kind} ${locked ? "is-locked" : ""}">${note}</small>`,
      };
    };
    const currentHeader = sideHeader("current", "当前状态");
    const targetHeader = sideHeader("target", "目标状态");
    const validationMarkup = validation
      ? `<section class="maturity-v34-l2-validation" role="alert" aria-live="assertive"><strong>当前 L2 评分存在冲突</strong><span>${escapeHtml(validation.message)}</span>${validation.conflict ? `<small>冲突维度：${escapeHtml(validation.conflict.dimensionLabel || "当前维度")} · 现状 ${escapeHtml(validation.conflict.currentLevel || "未设置")} · 目标 ${escapeHtml(validation.conflict.targetLevel || "未设置")}</small>` : ""}</section>`
      : "";
    const uniformTarget = !isolated() && capabilityL2UniformMode(detail, capability.id, "target");
    const uniformCurrent = !isolated() && capabilityL2UniformMode(detail, capability.id, "current");
    const effectiveCurrentIndexes = DIMENSIONS
      .map(([dimension]) => LEVELS.indexOf(capabilityL2EffectiveCurrentMaximumLevel(detail, capability, items, draft, dimension)))
      .filter((index) => index >= 0);
    const uniformTargetFloorIndex = effectiveCurrentIndexes.length ? Math.max(...effectiveCurrentIndexes) : -1;
    const effectiveTargetIndexes = DIMENSIONS
      .map(([dimension]) => LEVELS.indexOf(capabilityL2EffectiveTargetMinimumLevel(detail, capability, items, draft, dimension)))
      .filter((index) => index >= 0);
    const uniformCurrentCeilingIndex = effectiveTargetIndexes.length ? Math.min(...effectiveTargetIndexes) : -1;
    const renderLane = (dimension, label, kind) => {
      const isTarget = kind === "target";
      const selectedLevel = text(draft[isTarget ? "target" : "current"]?.[dimension]).toUpperCase();
      const selectedIndex = LEVELS.indexOf(selectedLevel);
      const currentLevel = text(draft.current?.[dimension]).toUpperCase();
      const currentIndex = LEVELS.indexOf(currentLevel);
      const existingCurrentLevel = capabilityL2EffectiveCurrentMaximumLevel(detail, capability, items, draft, dimension);
      const existingCurrentIndex = LEVELS.indexOf(existingCurrentLevel);
      const existingTargetLevel = capabilityL2EffectiveTargetMinimumLevel(detail, capability, items, draft, dimension);
      const existingTargetIndex = LEVELS.indexOf(existingTargetLevel);
      const targetFloorIndex = uniformTarget ? uniformTargetFloorIndex : existingCurrentIndex;
      const targetFloorLevel = LEVELS[targetFloorIndex] || existingCurrentLevel || currentLevel || allowedLevels[0] || "";
      const targetCeilingIndex = uniformCurrent ? uniformCurrentCeilingIndex : existingTargetIndex;
      const targetCeilingLevel = LEVELS[targetCeilingIndex] || existingTargetLevel || "";
      const selectedRubric = rubricFor(dimension, selectedLevel);
      const stateLabel = isTarget ? "目标状态" : "当前状态";
      const uniform = capabilityL2UniformMode(detail, capability.id, kind);
      const locked = sideLocks[kind] && !uniform;
      const laneStateLabel = locked ? `${stateLabel}（已锁定）` : stateLabel;
      const matrix = `<div class="maturity-v15-score-matrix ${selectedLevel ? "has-value" : ""} ${locked ? "is-locked" : ""}" role="radiogroup" aria-label="${escapeHtml(`${label}${laneStateLabel}等级`)}" data-maturity-l2-dimension-group="${escapeHtml(`${kind}-${dimension}`)}">${LEVELS.map((level, index) => {
        const rubric = rubricFor(dimension, level);
        const active = level === selectedLevel;
        const outsideRange = !allowedLevels.includes(level);
        const belowCurrent = isTarget && targetFloorIndex >= 0 && index < targetFloorIndex;
        const aboveTarget = !isTarget && targetCeilingIndex >= 0 && index > targetCeilingIndex;
        const boundaryHint = outsideRange
          ? `当前能力下级共同允许 ${allowedLevelLabel(capability)}`
          : belowCurrent
            ? `目标状态不能低于当前状态 ${targetFloorLevel}`
            : aboveTarget
              ? `当前状态不能高于目标状态 ${targetCeilingLevel}`
            : locked
              ? "下级存在单独调整，当前侧已锁定；勾选统一设置后可修改"
              : "";
        const disabled = detail.project.readOnly || !completeRubric || outsideRange || belowCurrent || aboveTarget || locked;
        return `<button class="${active ? "is-active" : selectedLevel && index < selectedIndex ? "is-before" : ""}${outsideRange ? " is-out-of-range" : ""}" type="button" role="radio" aria-checked="${active}" tabindex="${active || (!selectedLevel && level === allowedLevels[0]) ? "0" : "-1"}" data-maturity-score-level data-maturity-l2-dimension-level data-score-mode="${kind}" data-capability-id="${escapeHtml(capability.id)}" data-element="${escapeHtml(dimension)}" data-score-level="${escapeHtml(level)}" ${boundaryHint ? `title="${escapeHtml(boundaryHint)}" aria-label="${escapeHtml(`${level}，${boundaryHint}`)}"` : `aria-label="${escapeHtml(`${level} ${rubric?.levelName || LEVEL_NAMES[level] || ""}`)}"`} ${disabled ? "disabled" : ""}><strong>${escapeHtml(level)}</strong></button>`;
      }).join("")}</div>`;
      const feedback = `<output class="maturity-v15-score-feedback ${selectedRubric ? "has-value" : "is-empty"}" aria-live="polite"><strong>${escapeHtml(selectedLevel ? `${selectedLevel} ${selectedRubric?.levelName || LEVEL_NAMES[selectedLevel]}` : locked ? "已锁定" : "请选择等级")}</strong><span>${escapeHtml(selectedRubric?.criteria || (locked ? "下级已有单独调整；如需整体修改，请先勾选统一设置。" : `选择 ${escapeHtml(allowedLevelLabel(capability))} 后，在本行显示${stateLabel}等级定义。`))}</span></output>`;
      const noteValue = text(draft[isTarget ? "targetNotes" : "currentNotes"]?.[dimension]);
      const noteAttribute = isTarget ? "data-maturity-l2-dimension-note=\"target\"" : "data-maturity-l2-dimension-note=\"current\"";
      const note = `<input type="text" value="${escapeHtml(noteValue)}" placeholder="请输入${escapeHtml(label)}${stateLabel}说明（可选）" ${noteAttribute} data-capability-id="${escapeHtml(capability.id)}" data-element="${escapeHtml(dimension)}" ${detail.project.readOnly || !completeRubric || locked ? "disabled" : ""} />`;
      return `<article class="maturity-v33-score-lane is-${kind} ${locked ? "is-locked" : ""}" data-maturity-l2-dimension-state="${kind}"><span>${laneStateLabel}</span>${matrix}${feedback}${note}</article>`;
    };
    const rows = DIMENSIONS.map(([dimension, label]) => `<section data-maturity-dimension-row="${escapeHtml(dimension)}"><strong>${escapeHtml(label)}</strong><div class="maturity-v33-score-state-grid">${renderLane(dimension, label, "current")}${renderLane(dimension, label, "target")}</div></section>`).join("");
    return `<section class="maturity-v34-l2-score-basis" data-maturity-l2-score-basis aria-label="L2 四维现状与目标设置">${policy?.version ? `<small>${policy.source === "CAPABILITY_V1_6" ? "能力专用判据" : "通用判据"} · ${escapeHtml(policy.version)} · ${escapeHtml(policy.levels.join("、"))}</small>` : ""}${validationMarkup}<div class="maturity-v34-l2-dimension-grid maturity-v15-dimension-grid maturity-v33-dimension-grid"><header><strong>评估维度</strong>${currentHeader.main}${targetHeader.main}${currentHeader.note}${targetHeader.note}</header>${rows}</div></section>`;
  }

  function nextScoringRow(rows, id) {
    const index = rows.findIndex((row) => row.id === id);
    return index < 0 ? null : rows[index + 1] || null;
  }

  function renderL2ScoreFooter(detail, capability, selection) {
    if (!detail?.project?.id || !capability?.id) return "";
    const readOnly = readOnlyScoreLabel(detail);
    const atEnd = readOnly && !nextScoringRow(scoreDirectoryCapabilityOrder(detail, selection || activeTemplateData(detail.template)), capability.id);
    const pendingDraft = capabilityL2BatchDraftPending(detail, capability.id);
    const saveState = readOnly || isolatedSaveMessage(detail) || (detail.localSaveState === "error"
      ? "保存失败，请重试"
      : pendingDraft
        ? "未应用到下级"
        : model.calculating
          ? "正在保存并试算"
          : detail.resultStale
            ? "已保存，等待汇总"
            : "已保存");
    return `<footer class="maturity-v3-score-footer maturity-v34-l2-score-footer" data-maturity-l2-score-footer><span>不适用项不会进入评分、聚合或完成率分母。</span><small aria-live="polite">${saveState}</small><button class="maturity-v1-button is-primary" type="button" data-maturity-action="next-l2-capability" data-capability-id="${escapeHtml(capability.id)}"${atEnd ? " disabled" : ""}>${atEnd ? "已是最后一项" : readOnly ? "查看下一项" : "保存并转到下一项"}</button></footer>`;
  }

  function renderScoreDirectoryRow({ level, item, state, expanded = false, hasChildren = false, active = false, action, dataName }) {
    const visibleLevel = level === "FOCUS" ? "关注点" : level;
    const label = `${item.code || `自定义 ${visibleLevel}`} ${item.name || "未命名"}`.trim();
    return `<div class="maturity-v4-directory-row is-${escapeHtml(level.toLowerCase())} ${active ? "is-active" : ""}">
      ${hasChildren ? `<button class="maturity-v4-directory-toggle" type="button" data-maturity-action="toggle-score-hierarchy" data-hierarchy-level="${escapeHtml(level)}" data-hierarchy-id="${escapeHtml(item.id)}" aria-expanded="${expanded}" aria-label="${expanded ? "收起" : "展开"}${escapeHtml(label)}">${expanded ? "⌄" : "›"}</button>` : `<span class="maturity-v4-directory-spacer"></span>`}
      <button class="maturity-v4-directory-node" type="button" data-maturity-action="${escapeHtml(action)}" ${dataName}="${escapeHtml(item.id)}" aria-pressed="${active}">
        ${renderScoreProgressState(state, { iconOnly: true })}
        <span class="maturity-v4-directory-level">${escapeHtml(visibleLevel)}</span>
        <span class="maturity-v4-directory-label"><b>${escapeHtml(item.code || `自定义 ${visibleLevel}`)}</b><em>${escapeHtml(item.name || "未命名")}</em></span>
        <small>${escapeHtml(state.count)}</small>
      </button>
    </div>`;
  }

  function renderScoreDirectory(detail, selection, serviceById, directoryUi, startGroups = null) {
    const { active, categories, capabilities, viewLevel, viewId } = selection;
    const categoryById = new Map(categories.map((item) => [item.id, item]));
    const focusById = new Map(active.focuses.map((item) => [item.id, item]));
    const capabilityById = new Map(capabilities.map((item) => [item.id, item]));
    const filtersActive = Boolean(text(model.scoringSearch).trim() || model.scoringStatus !== "all" || model.scoringEvidence !== "all");
    const visibleItems = filtersActive
      ? active.scoreItems.filter((item) => scoreItemMatchesFilters(detail, item, focusById.get(item.focusId) || {}, capabilityById.get(item.capabilityId) || {}, serviceById.get(item.serviceId)))
      : active.scoreItems;
    const visibleItemIds = new Set(visibleItems.map((item) => item.id));
    const hasVisibleItems = (items) => list(items).some((item) => visibleItemIds.has(item.id));
    const itemsForFocus = (focusId) => byTemplateOrder(active.scoreItems.filter((item) => item.focusId === focusId));
    const itemsForCapability = (capabilityId) => byTemplateOrder(active.scoreItems.filter((item) => item.capabilityId === capabilityId));
    const capabilitiesForCategory = (categoryId) => byTemplateOrder(capabilities.filter((item) => item.categoryId === categoryId));
    const childL1 = (l0Id) => byTemplateOrder(categories.filter((item) => categoryCapabilityLevel(item) === "L1" && item.parentId === l0Id));
    const itemsForL1 = (l1Id) => capabilitiesForCategory(l1Id).flatMap((item) => itemsForCapability(item.id));
    const itemsForL0 = (l0Id) => childL1(l0Id).flatMap((item) => itemsForL1(item.id));
    const expanded = hierarchyExpansion(detail);
    const rowOpen = (level, id) => filtersActive || expanded.has(hierarchyKey(level, id));
    const renderFocusRows = (capabilityRow) => byTemplateOrder(active.focuses.filter((item) => item.capabilityId === capabilityRow.id && hasVisibleItems(itemsForFocus(item.id))))
      .map((focusRow) => renderScoreDirectoryRow({ level: "FOCUS", item: focusRow, state: scoreProgressState(detail, itemsForFocus(focusRow.id)), active: viewLevel === "FOCUS" && focusRow.id === viewId, action: "select-focus", dataName: "data-focus-id" }))
      .join("");
    const renderCapabilityRows = (l1Row) => capabilitiesForCategory(l1Row.id)
      .filter((capabilityRow) => hasVisibleItems(itemsForCapability(capabilityRow.id)))
      .map((capabilityRow) => {
        const open = rowOpen("L2", capabilityRow.id);
        return `${renderScoreDirectoryRow({ level: "L2", item: capabilityRow, state: scoreProgressState(detail, itemsForCapability(capabilityRow.id)), expanded: open, hasChildren: true, active: viewLevel === "L2" && capabilityRow.id === viewId, action: "select-capability", dataName: "data-capability-id" })}${open ? `<div class="maturity-v4-directory-children">${renderFocusRows(capabilityRow)}</div>` : ""}`;
      }).join("");
    const renderL1Rows = (l0Row) => childL1(l0Row.id)
      .filter((l1Row) => hasVisibleItems(itemsForL1(l1Row.id)))
      .map((l1Row) => {
        const open = rowOpen("L1", l1Row.id);
        const activeL1 = viewLevel === "L1" && l1Row.id === viewId;
        return `${renderScoreDirectoryRow({ level: "L1", item: l1Row, state: scoreProgressState(detail, itemsForL1(l1Row.id)), expanded: open, hasChildren: true, active: activeL1, action: "select-score-l1", dataName: "data-category-id" })}${open ? `<div class="maturity-v4-directory-children">${renderCapabilityRows(l1Row)}</div>` : ""}`;
      }).join("");
    const l0Rows = byTemplateOrder(categories.filter((item) => categoryCapabilityLevel(item) === "L0"))
      .filter((l0Row) => hasVisibleItems(itemsForL0(l0Row.id)))
      .map((l0Row) => {
        const open = rowOpen("L0", l0Row.id);
        const state = scoreProgressState(detail, itemsForL0(l0Row.id));
        startGroups?.push({ level: "L0", item: l0Row, state });
        return `${renderScoreDirectoryRow({ level: "L0", item: l0Row, state, expanded: open, hasChildren: true, active: viewLevel === "L0" && l0Row.id === viewId, action: "select-score-l0", dataName: "data-category-id" })}${open ? `<div class="maturity-v4-directory-children">${renderL1Rows(l0Row)}</div>` : ""}`;
      }).join("");
    const orphanL1Rows = byTemplateOrder(categories.filter((item) => categoryCapabilityLevel(item) === "L1" && !categoryById.has(item.parentId)))
      .filter((item) => hasVisibleItems(itemsForL1(item.id)))
      .map((item) => {
        const open = rowOpen("L1", item.id);
        const state = scoreProgressState(detail, itemsForL1(item.id));
        startGroups?.push({ level: "L1", item, state });
        return `${renderScoreDirectoryRow({ level: "L1", item, state, expanded: open, hasChildren: true, active: viewLevel === "L1" && item.id === viewId, action: "select-score-l1", dataName: "data-category-id" })}${open ? `<div class="maturity-v4-directory-children">${renderCapabilityRows(item)}</div>` : ""}`;
      }).join("");
    return `<aside class="maturity-v4-score-directory shell-directory-pane shell-directory-pane-has-meta" aria-label="成熟度评分能力目录" aria-hidden="${directoryUi.collapsed}">
      <header class="pane-head shell-directory-head"><div class="shell-directory-copy"><strong class="shell-directory-title">评分目录</strong><span class="shell-directory-meta">安全能力映射结构</span></div><div class="maturity-v4-score-directory-actions shell-directory-actions"><small class="shell-directory-meta">${capabilities.length} 个 L2 能力</small><button class="maturity-v1-button is-secondary maturity-v4-directory-collapse-button shell-directory-action" type="button" data-maturity-action="toggle-score-directory" aria-expanded="true" title="收起评分目录">收起目录</button></div></header>
      <div class="maturity-v4-score-legend" aria-label="评分状态图例">${renderScoreProgressState({ key: "complete", label: "已完成", count: "" }, { compact: true })}${renderScoreProgressState({ key: "in-progress", label: "进行中", count: "" }, { compact: true })}${renderScoreProgressState({ key: "not-started", label: "未开始", count: "" }, { compact: true })}</div>
      <div class="maturity-v4-directory-tree shell-directory-tree">${l0Rows}${orphanL1Rows}${l0Rows || orphanL1Rows ? "" : `<div class="maturity-v1-table-empty"><strong>没有符合条件的目录节点</strong><button class="maturity-v1-button is-secondary" type="button" data-maturity-action="clear-score-filters">清空筛选</button></div>`}</div>
    </aside>`;
  }

  function scoreItemMatchesFilters(detail, item, focus, capability, service) {
    const entry = scoreEntry(detail, item.id);
    const search = text(model.scoringSearch).trim().toLowerCase();
    if (search && ![focus.code, focus.name, capability.code, capability.name, service?.code, service?.name, item.scopeCode, item.scopeName].join(" ").toLowerCase().includes(search)) return false;
    if (model.scoringStatus === "unscored" && entryIsComplete(entry)) return false;
    if (model.scoringStatus === "complete" && (entry.isApplicable === false || !entryIsComplete(entry))) return false;
    if (model.scoringStatus === "na" && entry.isApplicable !== false) return false;
    if (model.scoringEvidence === "missing" && entry.isApplicable !== false && entry.evidenceLevel && entry.evidenceLevel !== "E0") return false;
    return true;
  }

  function renderScoringStart(progress, groups) {
    const choices = groups.map(({ level, item, state }) => {
      const code = text(item.code).trim();
      const name = text(item.name).trim() || "未命名分类";
      const title = code && name.endsWith(" " + code) ? name.slice(0, -code.length - 1) : name;
      return `<button type="button" data-maturity-action="reveal-score-group" data-hierarchy-level="${level}" data-hierarchy-id="${escapeHtml(item.id)}" data-group-code="${escapeHtml(code)}" aria-label="展开${escapeHtml(name)}，${escapeHtml(state.count)}">
        <i>${escapeHtml(code || level)}</i><strong>${escapeHtml(title)}</strong><span>${escapeHtml(state.count)}</span>
        ${state.applicable ? `<progress value="${state.completed}" max="${state.applicable}" aria-label="${escapeHtml(name)}评分进度"></progress>` : "<small>不适用</small>"}
      </button>`;
    }).join("");
    return `<section class="maturity-score-start" aria-label="选择评估项">
      <div class="maturity-score-progress">
        <header><span>评分进度</span><strong>${escapeHtml(progress.count)}${progress.excluded ? `　·　${progress.excluded} 项不适用` : ""}</strong></header>
        ${choices ? `<div class="maturity-score-groups">${choices}</div><p>展开能力分类后，在评分目录中选择评估项。</p>` : "<p>当前目录没有可评分的分类。</p>"}
      </div>
    </section>`;
  }

  function renderScoringTab(detail) {
    const selection = scoringSelection(detail);
    const { active, capability, focus, scoreItems, scoreItem, viewLevel } = selection;
    const directoryUi = scoreDirectoryUi(detail);
    const serviceById = new Map(list(detail.template.services).map((item) => [item.id, item]));
    const startGroups = selection.needsSelection && !selection.stale ? [] : null;
    const directory = `<div class="maturity-v4-scoring-shell ${directoryUi.collapsed ? "is-directory-collapsed" : ""}" style="--maturity-score-directory-width:${clampScoreDirectoryWidth(directoryUi.width)}px">
        <button class="maturity-v1-button is-secondary maturity-v4-directory-expand-tab" type="button" data-maturity-action="toggle-score-directory" aria-expanded="false" title="展开评分目录" ${directoryUi.collapsed ? "" : "hidden"}>目录</button>
        ${renderScoreDirectory(detail, selection, serviceById, directoryUi, startGroups)}
        <div class="maturity-v4-directory-resizer shell-directory-resizer" data-maturity-score-directory-resizer role="separator" aria-orientation="vertical" aria-label="调整评分目录宽度" aria-valuemin="${SCORE_DIRECTORY_MIN_WIDTH}" aria-valuemax="${SCORE_DIRECTORY_MAX_WIDTH}" aria-valuenow="${clampScoreDirectoryWidth(directoryUi.width)}" tabindex="0" title="拖动调整目录宽度"></div>`;
    if (selection.needsSelection) {
      const emptyPanel = selection.stale
        ? `<div class="maturity-v1-empty" role="alert">原评分项已变化，请重新选择。 ${escapeHtml([capability?.name, focus?.name].filter(Boolean).join(" / "))}</div>`
        : renderScoringStart(scoreProgressState(detail, active.scoreItems), startGroups);
      return `<section class="maturity-v3-scoring-workspace" data-maturity-v3-scoring>${directory}${emptyPanel}</div></section>`;
    }
    if (!capability) return `<div class="maturity-v1-empty">当前模板没有可评分能力。</div>`;
    const capabilityResult = list(detail.result?.capabilityResults).find((item) => item.id === capability.id);
    const summary = summaryOf(detail);
    const stale = Boolean(detail.resultStale || model.calculating);
    const readOnly = readOnlyScoreLabel(detail);
    const currentFocusItems = scoreItems;
    const sourceMode = currentFocusItems.some((item) => item.itemType === "SERVICE") ? "CHILD_ROLLUP" : "DIRECT";
    const directFocusAssessment = sourceMode === "DIRECT" && currentFocusItems.length === 1;
    const focusState = scoreProgressState(detail, currentFocusItems);
    const focusEntries = currentFocusItems.map((item) => scoreEntry(detail, item.id));
    const focusTotalCount = focusEntries.length;
    const focusApplicableCount = focusEntries.filter((entry) => entry.isApplicable !== false).length;
    const focusCompletedApplicableCount = currentFocusItems.filter((item) => {
      const entry = scoreEntry(detail, item.id);
      return entry.isApplicable !== false && scorePointIsComplete(detail, item.id, entry);
    }).length;
    const focusAllNotApplicable = Boolean(focusEntries.length && focusEntries.every((entry) => entry.isApplicable === false));
    const focusPartiallyApplicable = Boolean(!focusAllNotApplicable && focusEntries.some((entry) => entry.isApplicable === false));
    const focusNaReason = focusAllNotApplicable ? text(focusEntries.find((entry) => text(entry.naReason).trim())?.naReason).trim() : "";
    const serviceTabDensity = currentFocusItems.length <= 3 ? "is-sparse" : "is-dense";
    const serviceTabs = currentFocusItems.map((item) => {
      const service = serviceById.get(item.serviceId);
      const activeItem = item.id === scoreItem?.id;
      const state = scoreProgressState(detail, [item]);
      const itemLabel = item.itemType === "SERVICE" ? `${service?.code || ""} ${service?.name || "安全技术服务"}`.trim() : `${focus?.code || ""} 关注点自身`.trim();
      const entry = scoreEntry(detail, item.id);
      const applicable = entry.isApplicable !== false;
      const scopeAttrs = item.itemType === "SERVICE" ? window.sapdDisplay?.serviceScopeAttrs?.({ escapeHtml },
        { scopeCode: item.scopeCode || service?.scopeCode, serviceCode: service?.code }) || "" : "";
      return `<div class="maturity-v5-service-tab-item ${activeItem ? "is-active" : ""}"><button class="maintenance-section-tab maturity-v4-service-tab ${activeItem ? "active is-active" : ""}" type="button" role="tab"${scopeAttrs} aria-selected="${activeItem}" aria-label="${escapeHtml(`${state.label} ${itemLabel}`)}" title="${escapeHtml(`${state.label} · ${itemLabel}`)}" data-maturity-action="select-score-item" data-score-item-id="${escapeHtml(item.id)}"><span class="maturity-v4-service-tab-dot is-${escapeHtml(state.key)}" aria-hidden="true"></span><strong>${escapeHtml(itemLabel)}</strong></button><label class="maturity-v5-service-tab-applicability" title="${escapeHtml(`${itemLabel}是否适用`)}"><input type="checkbox" data-score-applicability data-score-item-id="${escapeHtml(item.id)}" ${applicable ? "checked" : ""} ${detail.project.readOnly ? "disabled" : ""} aria-label="${escapeHtml(`${itemLabel}是否适用`)}" /><span aria-hidden="true">✓</span></label></div>`;
    }).join("");
    return `<section class="maturity-v3-scoring-workspace" data-maturity-v3-scoring>
      <div class="maturity-v3-page-status" aria-label="${readOnly ? "评分进度" : "评分进度与保存状态"}"><strong>${summary.scoredItemCount || 0} / ${summary.applicableItemCount || active.scoreItems.length}</strong><span>个适用评估点 · ${Number(summary.completionRate || 0).toFixed(0)}% 已完成</span>${readOnly ? "" : `<i>·</i><span data-maturity-save-state class="${detail.localSaveState === "error" ? "is-error" : isolatedSaveMessage(detail) ? "" : "is-saved"}">${isolatedSaveMessage(detail) || (detail.localSaveState === "error" ? "保存失败" : model.calculating ? "已保存，正在试算" : stale ? "已保存，等待汇总" : "已自动保存")}</span>`}</div>
      ${directory}
        ${viewLevel !== "FOCUS" ? renderHierarchyStatistics(detail, selection, stale) : `<main class="maturity-v4-score-workbench" aria-label="当前评分工作台">
          <div class="maturity-v23-score-context" data-maturity-fixed-score-context>
          <header class="maturity-v13-hierarchy-heading"><div><span>L2 评估结果</span></div></header>
          ${renderL2Summary(capability, capabilityResult, stale, detail)}
          <section class="maturity-v4-focus-context" aria-label="当前关注点摘要">
            <div class="maturity-v18-focus-copy"><header class="maturity-v18-focus-heading"><h3>${escapeHtml(focus?.code || "-")} ${escapeHtml(focus?.name || "请选择关注点")}</h3><label class="maturity-v4-focus-applicability"><input type="checkbox" data-focus-applicability-toggle data-focus-id="${escapeHtml(focus?.id || "")}" ${focusAllNotApplicable ? "" : "checked"} ${detail.project.readOnly ? "disabled" : ""} /><span>适用性</span><strong>${focusAllNotApplicable ? "不适用" : focusPartiallyApplicable ? "部分适用" : "适用"}</strong></label></header>${renderScoringDescription(focus?.description, "暂无关注点定义")}</div>
            <div class="maturity-v5-focus-status-panel">
              <div class="maturity-v5-focus-status-head">${renderScoreProgressState(focusState, { compact: true })}</div>
              <dl class="maturity-v5-focus-stats maturity-v17-focus-stats"><div><dt>完成</dt><dd>${focusCompletedApplicableCount}/${focusApplicableCount}</dd></div><div><dt>适用性</dt><dd>${focusApplicableCount}/${focusTotalCount}</dd></div></dl>
            </div>
          </section>
          ${focusAllNotApplicable ? `<label class="maturity-v4-focus-na-reason"><span>不适用说明（可选）</span><textarea rows="2" data-focus-na-reason data-focus-id="${escapeHtml(focus?.id || "")}" ${detail.project.readOnly ? "disabled" : ""} placeholder="可记录该关注点不适用于本次评估的原因">${escapeHtml(focusNaReason)}</textarea><small>不适用项退出评分与聚合；说明用于复核参考，不阻塞完成评估。</small></label>` : ""}
          ${directFocusAssessment ? "" : `<div class="maturity-v4-service-tab-strip"><nav class="maintenance-section-tabs maturity-v4-service-tabs ${serviceTabDensity}" data-service-tab-count="${currentFocusItems.length}" role="tablist" aria-label="当前关注点安全技术服务">${serviceTabs || `<span>当前关注点没有可评分服务。</span>`}</nav></div>`}
          </div>
          <article class="maturity-v3-score-form" data-score-item-id="${escapeHtml(scoreItem?.id || "")}">${renderScoreInspector(detail, scoreItem, focus)}</article>
        </main>`}
      </div>
    </section>`;
  }

  function renderScoreRow(detail, item, focus, currentEntry, selected) {
    const entry = currentEntry || scoreEntry(detail, item.id);
    const applicable = entry.isApplicable !== false;
    const pointResult = scoreItemResult(detail, item.id);
    const currentLevel = pointResult?.currentLevel || "";
    const service = list(detail.template.services).find((candidate) => candidate.id === item.serviceId);
    const rowLabel = item.itemType === "SERVICE" ? `${service?.code || ""} ${service?.name || "安全技术服务"}`.trim() : "关注点评估点";
    const status = scoreEntryStatusLabel(entry);
    const elementValues = entry.reviewElements && Object.keys(entry.reviewElements).length ? entry.reviewElements : entry.elements || {};
    return `<tr class="maturity-v2-score-item-row ${selected ? "is-selected" : ""} ${!applicable ? "is-not-applicable" : ""}" data-score-item-id="${escapeHtml(item.id)}">
      <td><button class="maturity-v2-score-item-toggle" type="button" data-maturity-action="select-score-item" data-score-item-id="${escapeHtml(item.id)}" aria-expanded="${selected}"><strong>${escapeHtml(rowLabel)}</strong><span>${item.itemType === "SERVICE" ? "安全技术服务评估点" : "关注点整体评估"}</span></button></td>
      <td>${item.itemType === "SERVICE" ? `<span class="maturity-v1-scope" data-scope="${escapeHtml(item.scopeCode || "ALL")}">${escapeHtml(item.scopeCode || "ALL")}</span><small>${escapeHtml(item.scopeName || "全部作用域")}</small>` : `<span class="maturity-v1-row-status is-muted">关注点</span><small>关注点整体</small>`}</td>
      <td><label class="maturity-v3-applicability-check"><input type="checkbox" data-score-applicability data-score-item-id="${escapeHtml(item.id)}" ${applicable ? "checked" : ""} ${detail.project.readOnly ? "disabled" : ""} aria-label="${escapeHtml(rowLabel)}是否适用" /><span>适用</span></label></td>
      ${DIMENSIONS.map(([key, label]) => `<td><select class="maturity-v2-dimension-select" data-score-dimension="${key}" data-score-item-id="${escapeHtml(item.id)}" ${!applicable || detail.project.readOnly ? "disabled" : ""} aria-label="${escapeHtml(rowLabel)}${escapeHtml(label)}评分">${levelOptions(elementValues[key], { includeEmpty: true, compact: true, allowedLevels: allowedLevelsForItem(item) })}</select></td>`).join("")}
      <td><span class="maturity-v1-level ${levelTone(currentLevel)}">${escapeHtml(applicable ? currentLevel || "未计算" : "不计分")}</span><small>${!applicable ? "已退出计算" : pointResult?.currentIndex == null ? "四维完成后计算" : `${pointResult.currentIndex} / ${pointResult.currentPercent}`}</small></td>
      <td><span>${DIMENSIONS.map(([key]) => escapeHtml(entry.targetElements?.[key] || "-")).join(" / ")}</span><small>${!applicable ? "无需设置" : pointResult?.targetAchievementRate == null ? "待计算达成率" : `综合 ${escapeHtml(pointResult.targetLevel || "-")} · 达成 ${Number(pointResult.targetAchievementRate).toFixed(0)}%`}</small></td>
      <td><span class="maturity-v1-row-status ${status.includes("待") || status.includes("填写中") ? "is-warn" : status === "未评分" || !applicable ? "is-muted" : "is-good"}">${status}</span><small>${entry.lastUpdateScope === "FOCUS_BATCH" ? "关注点带入" : entry.lastUpdateScope === "FOCUS_CLEAR" ? "已清空下级评分" : entry.lastUpdateScope === "CAPABILITY_BATCH" || entry.lastUpdateScope === "CAPABILITY_TARGET_BATCH" ? "能力统一设置" : entry.lastUpdateScope === "CAPABILITY_CLEAR" ? "已清空能力下级评分" : entry.lastUpdateScope === "CAPABILITY_TARGET_CLEAR" ? "已清空能力下级目标" : entry.lastUpdateScope === "ITEM" ? "单项调整" : detail.lastSavedAt ? "已保存" : ""}</small></td>
    </tr>${selected ? `<tr class="maturity-v2-inline-score-row"><td colspan="10"><div class="maturity-v1-score-inspector">${renderScoreInspector(detail, item, focus)}</div></td></tr>` : ""}`;
  }

  function renderFocusBatchControls(detail, focus, items, batch = focusBatchState(detail, items), options = {}) {
    if (!focus) return "";
    const ownerType = options.ownerType === "capability" ? "capability" : "focus";
    const ownerDataAttr = ownerType === "capability" ? "data-capability-id" : "data-focus-id";
    const ownerLabel = ownerType === "capability" ? "当前能力" : "当前关注点";
    const batchAriaLabel = ownerType === "capability" ? "当前能力下级评估设置" : "当前关注点下级评估设置";
    const batchDescription = ownerType === "capability"
      ? "分别统一设置当前能力所有适用下级评估点的当前状态与目标状态；两类数据独立清空、互不影响。"
      : "分别统一设置下级当前状态与目标状态；两类数据独立清空、互不影响。";
    const currentLevelKey = ownerType === "capability" ? "capabilityBatchLevel" : "focusBatchLevel";
    const targetLevelKey = ownerType === "capability" ? "capabilityTargetBatchLevel" : "focusTargetBatchLevel";
    const currentConfirmKey = ownerType === "capability" ? "capabilityBatchClearConfirmId" : "focusBatchClearConfirmId";
    const targetConfirmKey = ownerType === "capability" ? "capabilityTargetClearConfirmId" : "focusTargetClearConfirmId";
    const actions = ownerType === "capability"
      ? {
          clearCurrent: "request-clear-capability-scores",
          applyCurrent: "apply-capability-batch-level",
          confirmCurrent: "confirm-clear-capability-scores",
          cancelCurrent: "cancel-clear-capability-scores",
          clearTarget: "request-clear-capability-targets",
          applyTarget: "apply-capability-target-batch-level",
          confirmTarget: "confirm-clear-capability-targets",
          cancelTarget: "cancel-clear-capability-targets",
        }
      : {
          clearCurrent: "request-clear-focus-scores",
          applyCurrent: "apply-focus-batch-level",
          confirmCurrent: "confirm-clear-focus-scores",
          cancelCurrent: "cancel-clear-focus-scores",
          clearTarget: "request-clear-focus-targets",
          applyTarget: "apply-focus-target-batch-level",
          confirmTarget: "confirm-clear-focus-targets",
          cancelTarget: "cancel-clear-focus-targets",
        };
    const ticks = LEVELS.map(() => `<span><i></i></span>`).join("");
    const renderBatchRow = ({ state, level, minimumLevel = "L1", maximumLevel = "L5", currentMaximumLevel = "", targetMinimumLevel = "", kind, title, clearAction, applyAction, clearLabel, applyLabel, confirmId, confirmAction, cancelAction }) => {
      const index = LEVELS.indexOf(level);
      const isTarget = kind === "target";
      const rangeUnavailable = !minimumLevel || !maximumLevel;
      const minimumIndex = minimumLevel ? Math.max(0, LEVELS.indexOf(minimumLevel)) : isTarget ? LEVELS.length - 1 : 0;
      const maximumIndex = maximumLevel ? Math.max(0, LEVELS.indexOf(maximumLevel)) : isTarget ? LEVELS.length - 1 : 0;
      const sliderHint = rangeUnavailable
        ? "当前没有有效的统一设置等级"
        : isTarget
          ? `${state.canApply ? "" : "清空后可重设；"}目标状态不能低于下级当前最高等级 ${currentMaximumLevel}`
          : targetMinimumLevel
            ? `${state.canApply ? "" : "清空后可重设；"}当前状态不能高于下级已有最低目标等级 ${targetMinimumLevel}`
          : state.canApply
            ? "拖动滑块选择统一等级"
            : "清空下级当前评分后可重新设置";
      const canApply = state.canApply && !rangeUnavailable;
      const batchCountLabel = ownerType === "capability" ? `作用于${ownerLabel} ${batch.itemCount} 个适用评估点。` : `作用于${ownerLabel} ${batch.serviceItemCount} 个下级评估点。`;
      const sliderMarkup = `<div class="maturity-v9-score-slider maturity-v10-batch-slider has-value ${canApply ? "" : "is-locked"}" style="--maturity-score-progress:${index * 25}%;--maturity-score-ratio:${index / 4}"><div class="maturity-v9-score-slider-copy"><strong data-focus-batch-slider-label="${kind}">${escapeHtml(level)} ${escapeHtml(LEVEL_NAMES[level])}</strong><span>${escapeHtml(sliderHint)}</span></div><div class="maturity-v9-score-slider-track"><span class="maturity-v9-score-slider-base"></span><span class="maturity-v9-score-slider-start-fill"></span><span class="maturity-v9-score-slider-fill"></span><span class="maturity-v9-score-slider-ticks" aria-hidden="true">${ticks}</span><input type="range" min="1" max="5" step="1" value="${index + 1}" data-maturity-focus-batch-slider="${kind}" data-maturity-batch-owner="${ownerType}" data-maturity-min-level="${minimumIndex + 1}" data-maturity-max-level="${maximumIndex + 1}" aria-label="${title}统一等级" aria-valuemin="${minimumIndex + 1}" aria-valuemax="${maximumIndex + 1}" aria-valuetext="${escapeHtml(`${level} ${LEVEL_NAMES[level]}`)}" ${canApply ? "" : "disabled"} /></div></div>`;
      const actionsMarkup = `<div class="maturity-v10-focus-batch-actions"><small>${(ownerType === "capability" ? batch.hasItems : batch.hasServiceItems) ? batchCountLabel : batch.reason}</small><div><button class="maturity-v1-button is-secondary is-danger" type="button" data-maturity-action="${clearAction}" ${ownerDataAttr}="${escapeHtml(focus.id)}" ${state.canClear ? "" : "disabled"}>${clearLabel}</button><button class="maturity-v1-button is-primary ${isTarget ? "is-target-action" : ""}" type="button" data-maturity-action="${applyAction}" ${ownerDataAttr}="${escapeHtml(focus.id)}" ${canApply ? "" : "disabled"}>${applyLabel}</button></div>${confirmId === focus.id ? `<div class="maturity-v11-focus-clear-confirm" role="alert"><strong>确认${clearLabel}？</strong><span>${isTarget ? "此操作只清除目标等级与目标说明，保留当前评分、适用性和证据。" : "此操作只清除当前四维评分，保留目标、适用性和证据。"}</span><div><button class="maturity-v1-button is-secondary" type="button" data-maturity-action="${cancelAction}">取消</button><button class="maturity-v1-button is-primary is-danger" type="button" data-maturity-action="${confirmAction}" ${ownerDataAttr}="${escapeHtml(focus.id)}">确认清空</button></div></div>` : ""}</div>`;
      return `<div class="maturity-v33-focus-batch-row is-${kind}"><div class="maturity-v33-focus-batch-label"><strong>${title}</strong><span>${state.hasAny ? `下级已有${isTarget ? "目标" : "当前评分"}，清空后可重新统一设置。` : `下级尚未设置${isTarget ? "目标" : "当前评分"}。`}</span></div>${sliderMarkup}${actionsMarkup}</div>`;
    };
    const existingTargetMinimumLevel = ownerType === "capability" ? capabilityExistingTargetMinimumLevel(detail, items) : focusExistingTargetMinimumLevel(detail, items);
    const currentMaximumAllowedLevel = ownerType === "capability" ? capabilityCurrentMaximumAllowedLevel(detail, items) : focusCurrentMaximumAllowedLevel(detail, items);
    const currentMaximumLevel = ownerType === "capability" ? capabilityCurrentMaximumLevel(detail, items) : focusCurrentMaximumLevel(detail, items);
    const batchAllowed = batchAllowedLevels(detail, items);
    const batchMinimumLevel = batchAllowed[0] || "";
    const batchMaximumLevel = batchAllowed[batchAllowed.length - 1] || "";
    const requestedCurrentLevel = currentLevelKey && LEVELS.includes(model[currentLevelKey]) ? model[currentLevelKey] : batchMinimumLevel || "L3";
    const currentLevel = batch.current.hasAny
        ? (batchAllowed.includes(currentMaximumLevel) ? currentMaximumLevel : batchMaximumLevel)
        : currentMaximumAllowedLevel
          ? (batchAllowed.includes(requestedCurrentLevel)
            ? requestedCurrentLevel
            : batchAllowed[Math.min(Math.max(LEVELS.indexOf(requestedCurrentLevel), 0), Math.max(batchAllowed.length - 1, 0))] || batchMinimumLevel)
          : batchMinimumLevel || "L1";
    if (currentLevelKey) model[currentLevelKey] = currentLevel;
    const targetMinimumLevel = ownerType === "capability" ? capabilityTargetMinimumLevel(detail, items) : focusTargetMinimumLevel(detail, items);
    const requestedTargetLevel = targetLevelKey && LEVELS.includes(model[targetLevelKey]) ? model[targetLevelKey] : batchMinimumLevel || "L3";
    const targetLevel = batch.target.hasAny && existingTargetMinimumLevel
        ? (batchAllowed.includes(existingTargetMinimumLevel) ? existingTargetMinimumLevel : batchMaximumLevel)
        : targetMinimumLevel
          ? (batchAllowed.find((level) => LEVELS.indexOf(level) >= Math.max(LEVELS.indexOf(requestedTargetLevel), LEVELS.indexOf(targetMinimumLevel))) || batchMaximumLevel)
          : batchMaximumLevel || "L5";
    if (targetLevelKey) model[targetLevelKey] = targetLevel;
    const batchRows = `${renderBatchRow({ state: batch.current, level: currentLevel, minimumLevel: batchMinimumLevel, maximumLevel: batchMaximumLevel && currentMaximumAllowedLevel ? (LEVELS.indexOf(currentMaximumAllowedLevel) < LEVELS.indexOf(batchMaximumLevel) ? currentMaximumAllowedLevel : batchMaximumLevel) : currentMaximumAllowedLevel, targetMinimumLevel: existingTargetMinimumLevel, kind: "current", title: "下级当前状态设置", clearAction: actions.clearCurrent, applyAction: actions.applyCurrent, clearLabel: "清空下级所有评分", applyLabel: "统一设置下级当前状态", confirmId: model[currentConfirmKey], confirmAction: actions.confirmCurrent, cancelAction: actions.cancelCurrent })}${renderBatchRow({ state: batch.target, level: targetLevel, minimumLevel: batchAllowed.includes(targetMinimumLevel) ? targetMinimumLevel : batchMinimumLevel, maximumLevel: batchMaximumLevel, currentMaximumLevel, kind: "target", title: "下级目标状态设置", clearAction: actions.clearTarget, applyAction: actions.applyTarget, clearLabel: "清空下级所有目标", applyLabel: "统一设置下级目标状态", confirmId: model[targetConfirmKey], confirmAction: actions.confirmTarget, cancelAction: actions.cancelTarget })}`;
    return `<section class="maturity-v3-focus-batch maturity-v33-focus-batch" aria-label="${batchAriaLabel}"><header><strong>下级评估设置</strong><span>${batchDescription}</span></header>${batchRows}</section>`;
  }

  function renderCapabilityBatchControls(detail, capability, items, batch = capabilityBatchState(detail, items)) {
    return renderFocusBatchControls(detail, capability, items, batch, { ownerType: "capability" });
  }

  function focusBatchState(detail, items) {
    const serviceItems = list(items).filter((item) => item.itemType === "SERVICE");
    const applicableServiceItems = serviceItems.filter((item) => scoreEntry(detail, item.id).isApplicable !== false);
    const hasAnyScore = serviceItems.some((item) => {
      const entry = scoreEntry(detail, item.id);
      return DIMENSIONS.some(([key]) => LEVELS.includes(entry.elements?.[key]) || LEVELS.includes(entry.reviewElements?.[key]));
    });
    const hasAnyTarget = serviceItems.some((item) => {
      const entry = scoreEntry(detail, item.id);
      return DIMENSIONS.some(([key]) => LEVELS.includes(entry.targetElements?.[key]));
    });
    const hasAllScores = applicableServiceItems.length > 0 && applicableServiceItems.every((item) => {
      const entry = scoreEntry(detail, item.id);
      return DIMENSIONS.every(([key]) => LEVELS.includes(currentDimensionLevel(entry, key)));
    });
    const hasAllTargets = applicableServiceItems.length > 0 && applicableServiceItems.every((item) => {
      const entry = scoreEntry(detail, item.id);
      return DIMENSIONS.every(([key]) => LEVELS.includes(entry.targetElements?.[key]));
    });
    const hasServiceItems = serviceItems.length > 0;
    const mutable = Boolean(hasServiceItems && !detail.project.readOnly);
    return {
      allowed: Boolean(mutable && !hasAnyScore),
      canApply: Boolean(mutable && !hasAnyScore),
      canClear: Boolean(mutable && hasAnyScore),
      hasAnyScore,
      hasAnyTarget,
      hasServiceItems,
      serviceItemCount: serviceItems.length,
      current: { hasAny: hasAnyScore, hasAll: hasAllScores, canApply: Boolean(mutable && !hasAnyScore), canClear: Boolean(mutable && hasAnyScore) },
      target: { hasAny: hasAnyTarget, hasAll: hasAllTargets, canApply: Boolean(mutable && !hasAnyTarget), canClear: Boolean(mutable && hasAnyTarget), reason: !hasServiceItems ? "当前关注点没有下级安全技术服务。" : detail.project.readOnly ? "当前项目已锁定，只能查看下级目标状态设置。" : hasAnyTarget ? "下级已有目标，清空后才能再次统一设置。" : "下级尚未设置目标，可以统一设置。" },
      reason: !hasServiceItems
        ? "当前关注点没有下级安全技术服务。"
        : detail.project.readOnly
          ? "当前项目已锁定，只能查看下级评估设置。"
          : hasAnyScore
            ? "下级已有评分，清空后才能再次统一设置。"
            : "下级均未评分，可以统一设置一个初始等级。",
    };
  }

  function renderScoreInspector(detail, item, focus) {
    if (!item || !focus) return `<div class="maturity-v1-table-empty">选择一个评估点查看四维评分、目标和证据。</div>`;
    const entry = scoreEntry(detail, item.id);
    const applicable = entry.isApplicable !== false;
    const targetConflict = scoreTargetConflict(detail, item.id);
    const readOnly = readOnlyScoreLabel(detail);
    const atEnd = readOnly && !nextScoringRow(activeTemplateData(detail.template).scoreItems, item.id);
    const service = list(detail.template.services).find((candidate) => candidate.id === item.serviceId);
    const serviceById = new Map(list(detail.template.services).map((candidate) => [candidate.id, candidate]));
    const platformReferences = list(detail.template.focusServiceMappings)
      .filter((mapping) => mapping.focusId === focus.id && mapping.serviceRole === "PLATFORM_EVIDENCE_REFERENCE")
      .map((mapping) => ({ mapping, service: serviceById.get(mapping.serviceId) || {} }));
    return `<div class="maturity-v3-score-form-inner ${applicable ? "" : "is-not-applicable"}">
      ${platformReferences.length ? `<details class="maturity-v2-platform-references"><summary>平台与工具评估参考（不单独计分）</summary>${platformReferences.map(({ mapping, service: reference }) => `<div><strong>${escapeHtml(reference.code || "")} ${escapeHtml(reference.name || "安全技术服务")}</strong><small>${escapeHtml(mapping.scopeCode || "")}${mapping.scopeName ? ` · ${escapeHtml(mapping.scopeName)}` : ""}</small></div>`).join("")}</details>` : ""}
      ${applicable ? "" : `<label class="maturity-v3-na-reason"><span>不适用说明（可选）</span><textarea rows="3" data-score-text="naReason" data-score-item-id="${escapeHtml(item.id)}" ${detail.project.readOnly ? "disabled" : ""} placeholder="可记录该服务或关注点不适用于本次企业组织评估的原因">${escapeHtml(entry.naReason || "")}</textarea></label>`}
      <div class="maturity-v12-score-layout">
        <div class="maturity-v12-score-dimensions">
          ${renderElementControls(detail, item, entry)}
          ${targetConflict ? `<section class="maturity-v15-assessment-details maturity-v33-target-validation" aria-label="目标校验"><div class="maturity-v21-target-conflict" role="alert"><strong>目标等级设置冲突</strong><span>当前四维评分计算为 ${escapeHtml(targetConflict.currentLevel)} ${targetConflict.currentIndex == null ? "" : escapeHtml(Number(targetConflict.currentIndex).toFixed(2))}，目标等级不能低于 ${escapeHtml(targetConflict.minimumTargetLevel || targetConflict.currentLevel)}。请先修改目标等级，才能切换到其他评估点。</span></div></section>` : ""}
          <details class="maturity-v3-secondary-fields maturity-v15-secondary-fields"><summary>证据等级与评分备注</summary><div><label><span>证据等级（可选）</span><select data-score-field="evidenceLevel" data-score-item-id="${escapeHtml(item.id)}" ${detail.project.readOnly || !applicable ? "disabled" : ""}>${evidenceOptions(entry.evidenceLevel || "E0")}</select></label><label><span>评分备注</span><textarea rows="2" data-score-text="note" data-score-item-id="${escapeHtml(item.id)}" ${detail.project.readOnly ? "disabled" : ""}>${escapeHtml(entry.note || "")}</textarea></label></div></details>
        </div>
        <aside class="maturity-v12-score-side" aria-label="当前评分概览">${renderScoreOverview(detail, item, entry)}</aside>
      </div>
      <footer class="maturity-v3-score-footer"><span>不适用项不会进入评分、聚合或完成率分母。</span><small aria-live="polite">${readOnly || isolatedSaveMessage(detail) || (detail.localSaveState === "error" ? "保存失败，请重试" : model.calculating ? "正在保存并试算" : detail.resultStale ? "已保存，等待汇总" : "已保存")}</small><button class="maturity-v1-button is-primary" type="button" data-maturity-action="next-score-item" data-score-item-id="${escapeHtml(item.id)}"${atEnd ? " disabled" : ""}>${atEnd ? "已是最后一项" : readOnly ? "查看下一项" : "保存并转到下一项"}</button></footer>
    </div>`;
  }

  function rubricRows(item, dimension) {
    const allowed = new Set(allowedLevelsForItem(item));
    const rubricEntries = list(item?.assessmentRubricEntries).length ? item.assessmentRubricEntries : item?.rubricEntries;
    return list(rubricEntries)
      .filter((entry) => entry.dimensionCode === dimension && allowed.has(entry.level) && LEVELS.includes(entry.level) && text(entry.criteria))
      .sort((left, right) => LEVELS.indexOf(left.level) - LEVELS.indexOf(right.level));
  }

  function rubricIsComplete(item) {
    const required = allowedLevelsForItem(item).length;
    return DIMENSIONS.every(([dimension]) => rubricRows(item, dimension).length === required);
  }

  function customGenericRubricEntries(scoreItemId) {
    const reference = customGenericRubricReference();
    return list(reference.dimensions).flatMap((dimension) =>
      list(dimension.levels).map((entry) => ({
        scoreItemId,
        dimensionCode: dimension.dimensionCode,
        level: entry.level,
        levelName: entry.levelName || LEVEL_NAMES[entry.level],
        criteria: entry.criteria,
        sourceType: "CUSTOM_GENERIC_FALLBACK",
        sourceVersion: reference.version,
      })),
    );
  }

  function renderRubricMissing(item, dimension) {
    const allowed = allowedLevelsForItem(item);
    if (rubricRows(item, dimension).length === allowed.length) return "";
    return `<div class="maturity-v3-rubric-missing" role="alert"><strong>评分标准缺失</strong><span>当前评估点缺少该维度完整 ${escapeHtml(allowedLevelLabel(item))} 标准，已阻止评分。</span></div>`;
  }

  function renderElementControls(detail, item, entry) {
    normalizeTargetFields(entry);
    const completeRubric = rubricIsComplete(item);
    const allowedLevels = allowedLevelsForItem(item);
    const renderLane = (key, label, state) => {
      const isTarget = state === "target";
      const elements = isTarget ? entry.targetElements || {} : entry.elements || {};
      const notes = isTarget ? entry.targetDimensionNotes || {} : entry.dimensionNotes || {};
      const activeIndex = LEVELS.indexOf(elements[key]);
      const selectedLevel = activeIndex >= 0 ? LEVELS[activeIndex] : "";
      const currentLevel = currentDimensionLevel(entry, key);
      const currentIndex = LEVELS.indexOf(currentLevel);
      const targetLevel = LEVELS.includes(entry.targetElements?.[key]) ? entry.targetElements[key] : "";
      const targetIndex = LEVELS.indexOf(targetLevel);
      const targetFloorConflict = isTarget && targetLevelIsBelowCurrent(entry, key, selectedLevel);
      const currentCeilingConflict = !isTarget && currentLevelIsAboveTarget(entry, key, selectedLevel);
      const selectedRubric = selectedLevel ? rubricRows(item, key).find((candidate) => candidate.level === selectedLevel) : null;
      const stateLabel = isTarget ? "目标状态" : "当前状态";
      const accessibleLabel = `${label}${stateLabel}等级，当前${selectedLevel ? `${selectedLevel} ${selectedRubric?.levelName || LEVEL_NAMES[selectedLevel]}` : "未评分"}`;
      const matrix = `<div class="maturity-v15-score-matrix ${selectedLevel ? "has-value" : ""}" role="radiogroup" aria-label="${escapeHtml(accessibleLabel)}" data-maturity-score-group="${escapeHtml(key)}">${LEVELS.map((level, index) => {
        const rubric = rubricRows(item, key).find((candidate) => candidate.level === level);
        const active = level === selectedLevel;
        const outsideRange = !allowedLevels.includes(level);
        const belowCurrent = isTarget && currentIndex >= 0 && index < currentIndex;
        const aboveTarget = !isTarget && targetIndex >= 0 && index > targetIndex;
        const disabled = detail.project.readOnly || entry.isApplicable === false || !completeRubric || outsideRange || belowCurrent || aboveTarget;
        const boundaryHint = belowCurrent
          ? `目标状态不能低于当前状态 ${currentLevel}`
          : aboveTarget
            ? `当前状态不能高于目标状态 ${targetLevel}`
            : outsideRange
              ? `当前能力允许 ${allowedLevelLabel(item)}`
            : "";
        return `<button class="${active ? "is-active" : activeIndex >= 0 && index < activeIndex ? "is-before" : ""}${outsideRange ? " is-out-of-range" : ""}" type="button" role="radio" aria-checked="${active}" tabindex="${active || (!selectedLevel && index === Math.max(currentIndex, 0)) ? "0" : "-1"}" data-maturity-score-level data-score-mode="${state}" data-score-item-id="${escapeHtml(item.id)}" data-element="${escapeHtml(key)}" data-score-level="${escapeHtml(level)}" ${boundaryHint ? `title="${escapeHtml(boundaryHint)}" aria-label="${escapeHtml(`${level}，${boundaryHint}`)}"` : ""} ${disabled ? "disabled" : ""}><strong>${escapeHtml(level)}</strong></button>`;
      }).join("")}</div>`;
      const feedbackId = `maturity-score-feedback-${state}-${text(item.id).replace(/[^a-zA-Z0-9_-]/g, "-")}-${key}`;
      const feedback = `<output class="maturity-v15-score-feedback ${selectedLevel ? "has-value" : "is-empty"}" id="${escapeHtml(feedbackId)}" aria-live="polite"><strong>${selectedLevel ? `${escapeHtml(selectedLevel)} ${escapeHtml(selectedRubric?.levelName || LEVEL_NAMES[selectedLevel])}` : "请选择等级"}</strong><span>${selectedRubric?.criteria ? escapeHtml(selectedRubric.criteria) : `选择 ${escapeHtml(allowedLevelLabel(item))} 后，在本行显示${stateLabel}等级定义。`}</span></output>`;
      const noteAttribute = isTarget ? `data-score-target-dimension-note="${key}"` : `data-score-dimension-note="${key}"`;
      const note = `<input type="text" value="${escapeHtml(notes[key] || "")}" placeholder="请输入${escapeHtml(label)}${stateLabel}评分说明（可选）" ${noteAttribute} data-score-item-id="${escapeHtml(item.id)}" ${detail.project.readOnly || entry.isApplicable === false || !completeRubric ? "disabled" : ""} />`;
      const allowedTargetRange = currentLevel && allowedLevels.includes(currentLevel)
        ? `${allowedLevels[Math.max(allowedLevels.indexOf(currentLevel), 0)]}—${allowedLevels[allowedLevels.length - 1]}`
        : allowedLevelLabel(item);
      const allowedCurrentRange = targetLevel && allowedLevels.includes(targetLevel)
        ? `${allowedLevels[0]}—${allowedLevels[Math.min(allowedLevels.indexOf(targetLevel), allowedLevels.length - 1)]}`
        : allowedLevelLabel(item);
      const boundaryMessage = targetFloorConflict
        ? `<small class="maturity-v33-target-floor-message" role="alert">${escapeHtml(label)}目标状态不能低于当前状态 ${escapeHtml(currentLevel)}，请选择 ${escapeHtml(allowedTargetRange)}。</small>`
        : currentCeilingConflict
          ? `<small class="maturity-v33-target-floor-message" role="alert">${escapeHtml(label)}当前状态不能高于目标状态 ${escapeHtml(targetLevel)}，请选择 ${escapeHtml(allowedCurrentRange)}。</small>`
          : "";
      return `<article class="maturity-v33-score-lane is-${state} ${targetFloorConflict || currentCeilingConflict ? "has-target-floor-conflict" : ""}" data-score-state="${state}"><span>${stateLabel}</span>${matrix}${feedback}${note}${boundaryMessage}</article>`;
    };
    return `<div class="maturity-v3-dimension-grid maturity-v15-dimension-grid maturity-v33-dimension-grid"><header><strong>打分维度</strong><span>当前状态</span><span>目标状态</span></header>${DIMENSIONS.map(([key, label]) => `<section data-maturity-dimension-row="${escapeHtml(key)}"><strong>${escapeHtml(label)}</strong><div class="maturity-v33-score-state-grid">${renderLane(key, label, "current")}${renderLane(key, label, "target")}</div>${renderRubricMissing(item, key)}</section>`).join("")}</div>`;
  }

  function renderReviewInspector(detail, item, focus) {
    if (!item || !focus) return `<div class="maturity-v1-table-empty">选择一个待处理评估点查看复核摘要。</div>`;
    const entry = scoreEntry(detail, item.id);
    const service = list(detail.template.services).find((candidate) => candidate.id === item.serviceId);
    const pointResult = scoreItemResult(detail, item.id);
    const scored = scorePointIsComplete(detail, item.id, entry);
    const targetConflict = pointResult?.targetBelowCurrent === true;
    const dimensionRows = DIMENSIONS.map(([key, label]) => {
      const selfLevel = LEVELS.includes(entry.elements?.[key]) ? entry.elements[key] : "";
      const reviewLevel = LEVELS.includes(entry.reviewElements?.[key]) ? entry.reviewElements[key] : "";
      const effectiveLevel = reviewLevel || selfLevel;
      const rubric = effectiveLevel ? rubricRows(item, key).find((candidate) => candidate.level === effectiveLevel) : null;
      const targetLevel = LEVELS.includes(entry.targetElements?.[key]) ? entry.targetElements[key] : "";
      const targetRubric = targetLevel ? rubricRows(item, key).find((candidate) => candidate.level === targetLevel) : null;
      return `<section data-maturity-review-dimension="${escapeHtml(key)}"><header><strong>${escapeHtml(label)}</strong><span>当前 ${escapeHtml(effectiveLevel || "未评分")} → 目标 ${escapeHtml(targetLevel || "未设置")}</span></header><div class="maturity-v33-review-state-pair"><div><strong>当前状态</strong><p>${escapeHtml(rubric?.criteria || "当前维度尚未形成可复核结果。")}</p><small>${escapeHtml(entry.dimensionNotes?.[key] || (reviewLevel && reviewLevel !== selfLevel ? `自评 ${selfLevel || "未评分"}，复核调整为 ${reviewLevel}` : "未填写说明"))}</small></div><div><strong>目标状态</strong><p>${escapeHtml(targetRubric?.criteria || "目标维度尚未设置。")}</p><small>${escapeHtml(entry.targetDimensionNotes?.[key] || "未填写说明")}</small></div></div></section>`;
    }).join("");
    return `<section class="maturity-v17-review-inspector" aria-label="当前评估点复核摘要">
      <header><div><span>检查对象</span><h3>${escapeHtml(focus.code || "-")} ${escapeHtml(focus.name || "评估点")}</h3><p>${escapeHtml(service ? `${service.code || ""} ${service.name || "安全技术服务"}`.trim() : "关注点整体评估")}${item.scopeName ? ` · ${escapeHtml(item.scopeName)}` : ""}</p></div><span class="maturity-v1-row-status ${entry.isApplicable === false ? "is-muted" : scored ? "is-good" : "is-warn"}">${entry.isApplicable === false ? "不适用" : targetConflict ? "目标冲突" : scored ? "已完成" : "未完成"}</span></header>
      <div class="maturity-v17-review-facts"><div><span>系统当前</span><strong>${escapeHtml(pointResult?.currentLevel || "—")} ${pointResult?.currentIndex == null ? "" : escapeHtml(Number(pointResult.currentIndex).toFixed(2))}</strong></div><div><span>综合目标</span><strong>${escapeHtml(pointResult?.targetLevel ? `${pointResult.targetLevel} ${LEVEL_NAMES[pointResult.targetLevel] || ""}`.trim() : "未设置")} ${pointResult?.targetIndex == null ? "" : escapeHtml(Number(pointResult.targetIndex).toFixed(2))}</strong></div><div class="is-wide"><span>说明状态</span><p>当前与目标说明按四个维度分别记录，均为可选。</p></div></div>
      ${entry.isApplicable === false ? `<div class="maturity-v1-validation is-valid"><strong>该评估点不适用</strong><span>${escapeHtml(entry.naReason || "未填写不适用说明")}</span></div>` : `<div class="maturity-v17-review-dimensions">${dimensionRows}</div>`}
      <footer><span>检查页只读展示当前记录；不适用项用于核对原因，不增加额外确认步骤。</span><div class="maturity-v19-review-inspector-actions"><button class="maturity-v1-button is-secondary" type="button" data-maturity-action="adjust-review-item" data-score-item-id="${escapeHtml(item.id)}">返回评分</button></div></footer>
    </section>`;
  }

  function renderReviewQueueRows(detail, rows, statusLabel) {
    return list(rows).map(({ entry, item, focus, service, pointResult }) => {
      const selected = model.selectedScoreItemId === item.id;
      const targetConflict = pointResult?.targetBelowCurrent === true;
      const visibleStatus = statusLabel || (entry.isApplicable === false ? "不适用" : targetConflict ? "目标冲突" : "未完成");
      const tone = ["不适用", "无证据"].includes(visibleStatus) ? "is-muted" : "is-warn";
      return `<tr class="${selected ? "is-selected" : ""}" data-maturity-action="select-review-item" data-score-item-id="${escapeHtml(item.id)}"><td><strong>${escapeHtml(focus.code || "")} ${escapeHtml(focus.name || "评估点")}</strong><span>${escapeHtml(service.code || "")} ${escapeHtml(service.name || "关注点评估点")}</span></td><td>${DIMENSIONS.map(([key]) => escapeHtml(entry.elements?.[key] || "-")).join(" / ")}</td><td>${escapeHtml(pointResult?.currentLevel || "-")} ${pointResult?.currentIndex ?? ""}</td><td>${DIMENSIONS.map(([key]) => escapeHtml(entry.targetElements?.[key] || "-")).join(" / ")}<small>${targetConflict ? `综合目标不得低于 ${escapeHtml(pointResult.minimumTargetLevel || pointResult.currentLevel)}` : `综合 ${escapeHtml(pointResult?.targetLevel || "-")} ${pointResult?.targetIndex ?? ""}`}</small></td><td>${escapeHtml(entry.evidenceLevel || "E0")}</td><td><div class="maturity-v19-review-row-actions"><span class="maturity-v1-row-status ${tone}">${escapeHtml(visibleStatus)}</span><button type="button" data-maturity-action="adjust-review-item" data-score-item-id="${escapeHtml(item.id)}">返回评分</button></div></td></tr>${selected ? `<tr class="maturity-v2-inline-score-row"><td colspan="6">${renderReviewInspector(detail, item, focus)}</td></tr>` : ""}`;
    }).join("") || `<tr><td colspan="6"><div class="maturity-v1-table-empty">当前分组没有需要核对的评估点。</div></td></tr>`;
  }

  function renderReviewQueueGroup(detail, { key, title, description, rows, statusLabel, open = false }) {
    return `<details class="maturity-v23-review-group is-${escapeHtml(key)}"${open ? " open" : ""} data-maturity-review-group="${escapeHtml(key)}"><summary><div><strong>${escapeHtml(title)}</strong><span>${escapeHtml(description)}</span></div><b>${rows.length}</b><small><span>展开</span><span>收起</span></small></summary><div class="maturity-v1-table-wrap maturity-v17-review-table"><table class="maturity-v1-table"><thead><tr><th>关注点 / 评估点</th><th>四维自评</th><th>系统当前</th><th>目标</th><th>证据</th><th>状态 / 操作</th></tr></thead><tbody>${renderReviewQueueRows(detail, rows, statusLabel)}</tbody></table></div></details>`;
  }

  function renderReviewTab(detail) {
    const template = detail.template;
    const itemById = new Map(list(template.scoreItems).map((item) => [item.id, item]));
    const focusById = new Map(list(template.focuses).map((item) => [item.id, item]));
    const serviceById = new Map(list(template.services).map((item) => [item.id, item]));
    const rows = activeTemplateData(template).scoreItems.map((templateItem) => {
      const item = itemById.get(templateItem.id) || templateItem;
      const entry = scoreEntry(detail, item.id);
      const focus = focusById.get(item.focusId) || {};
      const service = serviceById.get(item.serviceId) || {};
      const pointResult = scoreItemResult(detail, item.id);
      const scored = scorePointIsComplete(detail, item.id, entry);
      return { entry, item, focus, service, scored, pointResult };
    });
    const unscored = rows.filter((row) => row.entry.isApplicable !== false && !row.scored);
    const completed = rows.filter((row) => row.scored && row.entry.isApplicable !== false);
    const noEvidence = rows.filter((row) => row.entry.isApplicable !== false && (!row.entry.evidenceLevel || row.entry.evidenceLevel === "E0") && !text(row.entry.evidenceSummary).trim());
    const notApplicable = rows.filter((row) => row.entry.isApplicable === false);
    const targetConflicts = unscored.filter((row) => row.pointResult?.targetBelowCurrent === true);
    const incomplete = unscored.filter((row) => row.pointResult?.targetBelowCurrent !== true);
    const noEvidenceInformation = noEvidence;
    const scoreImportIssues = list(detail.scoreImportIssues);
    const summary = summaryOf(detail);
    const targetConflictCount = Math.max(targetConflicts.length, Number(summary.targetBelowCurrentCount || 0));
    const blockingCount = incomplete.length + targetConflictCount + scoreImportIssues.length;
    const canComplete = blockingCount === 0 && completed.length > 0 && canScore(detail) && !detail.resultStale;
    const reviewGroups = [
      { key: "target-conflict", title: "目标冲突", description: "目标等级低于当前评分计算等级，必须修改", rows: targetConflicts, statusLabel: "目标冲突", open: targetConflicts.length > 0 },
      { key: "incomplete", title: "未完成", description: "四维评分或目标等级尚未完整", rows: incomplete, statusLabel: "未完成", open: incomplete.length > 0 },
      { key: "not-applicable", title: "不适用核对", description: "退出评分与聚合，可选说明不阻塞完成", rows: notApplicable, statusLabel: "不适用" },
      { key: "no-evidence", title: "无证据（信息）", description: "证据材料可选，仅供补充，不阻塞完成", rows: noEvidenceInformation, statusLabel: "无证据" },
    ];
    return `
      <div class="maturity-v1-review-layout">
        <section class="maturity-v1-section">
          <div class="maturity-v1-panel-heading"><div><span>提交条件</span><h3>评分完整性检查</h3></div><span>${Number(summary.completionRate || 0).toFixed(0)}% 完成</span></div>
          <div class="maturity-v1-review-summary maturity-v19-review-summary"><div class="is-good"><span>已完成</span><strong>${completed.length}</strong><small>不在下方问题清单显示</small></div><button class="${unscored.length ? "is-warn" : "is-good"}" type="button" data-maturity-action="adjust-first-blocker" ${unscored.length ? "" : "disabled"}><span>未完成</span><strong>${unscored.length}</strong><small>${unscored.length ? "返回首个待调整项" : "全部完成"}</small></button><div class="is-muted"><span>不适用</span><strong>${notApplicable.length}</strong><small>下方保留原因核对</small></div><div class="is-muted"><span>无证据（信息）</span><strong>${noEvidence.length}</strong><small>可选材料，不阻塞</small></div></div>
          <div class="maturity-v1-review-actions">
            <span>${!completed.length && !unscored.length ? "没有适用评估点，请核对范围。" : "完成后锁定当前结果，补齐四段正文后方可生成正式报告。"}</span>
            <button class="maturity-v1-button is-primary" type="button" data-maturity-action="complete-assessment" ${canComplete ? "" : "disabled"}>完成评估</button>
          </div>
          ${immutable(detail) ? `<div class="maturity-v1-validation is-valid"><strong>${fixedOriginal(detail) ? "只读示例" : "原件只读"}</strong><span>${fixedOriginal(detail) && isolated() ? "如需体验评分，请在评分执行页创建临时试用副本。" : detail.project.status === "archived" ? "归档项目保留原评分，复评请另建项目。" : "可查看评估项及检查结果。"}</span></div>` : detail.project.readOnly ? `<div class="maturity-v1-validation is-valid"><strong>当前评估结果已锁定</strong><span>如需调整，请在项目概览选择“修改评估分数”并确认解锁。</span></div>` : blockingCount ? `<div class="maturity-v1-validation is-invalid"><strong>暂不能完成项目</strong><span>${scoreImportIssues.length ? `上传评分文件还有 ${scoreImportIssues.length} 个问题；` : ""}${targetConflictCount ? `还有 ${targetConflictCount} 个目标等级冲突；` : ""}${incomplete.length} 个适用评估点仍未形成完整有效评分。</span></div>` : `<div class="maturity-v1-validation is-valid"><strong>评分完整性通过</strong><span>不适用说明、评估说明和证据材料均为可选，不阻塞完成评估。</span></div>`}
        </section>
        <section class="maturity-v1-section">
          <div class="maturity-v1-panel-heading"><div><span>评分检查</span><h3>按问题类型核对</h3></div><span>已完成项已隐藏</span></div>
          ${scoreImportIssues.length ? `<section class="maturity-v29-import-issues" aria-label="评分文件校验问题"><header><div><span>文件校验</span><strong>上传评分文件有 ${scoreImportIssues.length} 个阻塞项</strong></div><button class="maturity-v1-button is-secondary" type="button" data-maturity-action="trigger-score-import">重新上传</button><button type="button" class="maturity-v1-button is-secondary" data-maturity-action="discard-issues">放弃错误行</button><input type="file" accept="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.xlsx" hidden data-maturity-score-file /></header><ul>${scoreImportIssues.map((issue) => `<li><b>${issue.row ? `第 ${issue.row} 行` : "文件"}</b><span>${escapeHtml(issue.message || issue.code || "评分文件校验失败")}</span></li>`).join("")}</ul></section>` : ""}
          <div class="maturity-v23-review-groups">${reviewGroups.map((group) => renderReviewQueueGroup(detail, group)).join("")}</div>
        </section>
      </div>
    `;
  }

  function capabilityRadarGroups(detail) {
    return capabilityRadarGroupsWithOptions(detail);
  }

  function radarCapabilityIsApplicable(row) {
    if (!row || typeof row !== "object") return false;
    if (row.applicableItemCount != null && text(row.applicableItemCount).trim() !== "") {
      const count = Number(row.applicableItemCount);
      return Number.isFinite(count) && count > 0;
    }
    // Older report snapshots did not carry the explicit count. Preserve an
    // applicable-but-unscored axis when no count is available; only the
    // explicit aggregate status can classify those legacy rows as N/A.
    return row.status !== "not_applicable";
  }

  function capabilityRadarGroupsWithOptions(detail, { radarOnly = false } = {}) {
    const categories = byTemplateOrder(list(detail?.template?.categories));
    const topCategories = categories.filter((item) => categoryCapabilityLevel(item) === "L0");
    const resultRows = list(detail?.result?.capabilityResults).filter((row) => !radarOnly || radarCapabilityIsApplicable(row));
    const rowsByTopCategory = new Map(topCategories.map((item) => [item.id, []]));
    const unmatched = [];
    resultRows.forEach((row) => {
      const bucket = rowsByTopCategory.get(row.topCategoryId);
      if (bucket) bucket.push(row);
      else unmatched.push(row);
    });
    const groups = topCategories.map((category) => ({
      id: category.id,
      code: category.code || "—",
      name: compactChineseName(category.name) || category.name || "其他能力",
      rows: rowsByTopCategory.get(category.id) || [],
    })).filter((group) => group.rows.length);
    if (unmatched.length) groups.push({ id: "ungrouped", code: "—", name: "未分组能力", rows: unmatched });
    return groups;
  }

  function capabilityRadarGroupsForRadar(detail) {
    return capabilityRadarGroupsWithOptions(detail, { radarOnly: true });
  }

  function reportRadarData(detail) {
    if (detail?.reportNarrativeDirty || !reportExportReady(detail?.report)) return null;
    const section = list(detail.report?.reportModel?.sections).find((item) => item?.id === "radars");
    return section?.data && typeof section.data === "object" ? section.data : null;
  }

  function reportSurfaceDetail(detail) {
    const snapshot = detail?.report?.reportModel?.resultSnapshot;
    return !detail?.reportNarrativeDirty && reportExportReady(detail?.report) && snapshot?.ok ? { ...detail, result: snapshot } : detail;
  }

  function reportCapabilityRadarGroups(detail) {
    const chart = reportRadarData(detail)?.capabilityRadar;
    const axes = list(chart?.axes);
    const snapshotRows = new Map(list(detail?.report?.reportModel?.resultSnapshot?.capabilityResults).map((row) => [text(row?.id), row]));
    const eligibleAxes = axes.filter((axis) => {
      const snapshotRow = snapshotRows.get(text(axis?.id));
      return radarCapabilityIsApplicable({ ...snapshotRow, ...axis });
    });
    const groups = list(chart?.groups).map((group) => ({
      id: group.id || group.code,
      code: group.code || "—",
      name: group.name || "未分组能力",
      rows: eligibleAxes
        .filter((axis) => text(axis.groupCode) === text(group.code))
        .map((axis) => ({
          id: axis.id,
          code: axis.code,
          name: axis.label,
          displayLabel: axis.displayLabel,
          currentIndex: axis.current,
          targetIndex: axis.target,
        })),
    })).filter((group) => group.rows.length);
    const knownAxisIds = new Set(groups.flatMap((group) => group.rows.map((row) => row.id)));
    const unmatched = eligibleAxes.filter((axis) => !knownAxisIds.has(axis.id));
    if (unmatched.length) {
      groups.push({
        id: "ungrouped",
        code: "—",
        name: "未分组能力",
        rows: unmatched.map((axis) => ({ id: axis.id, code: axis.code, name: axis.label, displayLabel: axis.displayLabel, currentIndex: axis.current, targetIndex: axis.target })),
      });
    }
    return groups.length ? groups : null;
  }

  function radarShortLabel(row) {
    if (text(row?.displayLabel)) return text(row.displayLabel);
    const configured = RADAR_SHORT_LABELS[text(row?.code)];
    if (configured) return configured;
    const fallback = compactChineseName(row?.name)
      .replace(/^网络安全/, "")
      .replace(/安全能力$/, "")
      .replace(/管理能力$/, "管理")
      .replace(/能力$/, "");
    return fallback.slice(0, 6) || text(row?.code) || "未命名";
  }

  function maturityResultGroupStats(detail, groups) {
    const topResults = new Map(list(detail?.result?.categoryResults).map((row) => [row.id, row]));
    const l1Results = list(detail?.result?.subCategoryResults);
    return groups.map((group) => {
      const l1Rows = l1Results.filter((row) => row.parentId === group.id);
      const l2CountByCategory = group.rows.reduce((counts, row) => {
        counts.set(row.categoryId, (counts.get(row.categoryId) || 0) + 1);
        return counts;
      }, new Map());
      return {
        ...group,
        result: topResults.get(group.id) || null,
        l1Rows: l1Rows.map((row) => ({ ...row, l2Count: l2CountByCategory.get(row.id) || 0 })),
        scoredL2Count: group.rows.filter((row) => row.currentIndex != null).length,
        belowTargetL2Count: group.rows.filter((row) => Number(row.gapIndex) > 0).length,
      };
    });
  }

  function backendPriorityCounts(detail, capabilityIds) {
    const allowed = capabilityIds instanceof Set ? capabilityIds : new Set(list(capabilityIds));
    return list(detail?.result?.gapItems).reduce((counts, item) => {
      if (!allowed.has(item.capabilityId) || !["高", "中", "低"].includes(item.priority)) return counts;
      counts[item.priority] += 1;
      return counts;
    }, { 高: 0, 中: 0, 低: 0 });
  }

  function renderBackendPriorityCounts(counts) {
    return `<div class="maturity-v19-priority-counts" aria-label="差距候选优先级"><span>差距优先级</span>${["高", "中", "低"].map((priority) => `<b class="is-${priority === "高" ? "high" : priority === "中" ? "medium" : "low"}">${priority} ${Number(counts?.[priority] || 0)}</b>`).join("")}</div>`;
  }

  function resultObjectLabel(row) {
    return [text(row?.code), compactChineseName(row?.name) || text(row?.name)].filter(Boolean).join(" ") || "未命名能力域";
  }

  function renderResultEvaluation(detail, rows) {
    const result = detail?.result || {};
    const scoredCount = rows.filter((row) => row.currentIndex != null).length;
    const belowTargetCount = rows.filter((row) => Number(row.gapIndex) > 0).length;
    const reachedTargetCount = rows.filter((row) => row.gapIndex != null && Number(row.gapIndex) <= 0).length;
    const l1Rows = list(result.subCategoryResults).filter((row) => row.currentIndex != null && Number.isFinite(Number(row.currentIndex)));
    const leadingL1 = [...l1Rows]
      .sort((left, right) => Number(right.currentIndex) - Number(left.currentIndex) || text(left.code).localeCompare(text(right.code), "zh-Hans-CN", { numeric: true }))
      .slice(0, 3);
    const improvementL1 = [...l1Rows]
      .filter((row) => row.gapIndex != null && Number(row.gapIndex) > 0)
      .sort((left, right) => Number(right.gapIndex) - Number(left.gapIndex) || text(left.code).localeCompare(text(right.code), "zh-Hans-CN", { numeric: true }))
      .slice(0, 3);
    const l1ById = new Map(l1Rows.map((row) => [row.id, row]));
    const leadingGap = list(result.gapItems)[0] || null;
    const leadingGapL1 = leadingGap ? l1ById.get(leadingGap.categoryId) : null;
    const maturityLeaders = list(result.maturityDistribution)
      .filter((item) => Number(item.count || 0) > 0)
      .sort((left, right) => Number(right.count || 0) - Number(left.count || 0))
      .slice(0, 2);
    const profile = dimensionProfile(result.summary?.dimensionResults || {});
    const { strongest, weakest, spread } = profileExtremes(profile);
    const evidenceRows = list(result.evidenceDistribution);
    const evidenceTotal = evidenceRows.reduce((sum, item) => sum + Number(item.count || 0), 0);
    const evidenceMissing = Number(evidenceRows.find((item) => item.level === "E0")?.count || 0);
    const evidenceFilled = Math.max(0, evidenceTotal - evidenceMissing);
    const leadingL1Text = leadingL1.length
      ? `${leadingL1.map((row) => `${escapeHtml(resultObjectLabel(row))}（${Number(row.currentIndex).toFixed(2)}）`).join("、")}相对表现突出。`
      : "当前没有可用于比较的 L1 能力域结果。";
    const improvementL1Text = improvementL1.length
      ? `${improvementL1.map((row) => `${escapeHtml(resultObjectLabel(row))}（当前 ${Number(row.currentIndex).toFixed(2)} / 目标 ${Number(row.targetIndex).toFixed(2)}）`).join("、")}需要进一步加强。`
      : "当前 L1 能力域均已达到目标。";
    const focusText = leadingGap
      ? `特别是${leadingGapL1 ? `“${escapeHtml(resultObjectLabel(leadingGapL1))}”能力域下的 ` : ""}${escapeHtml(leadingGap.capabilityCode)} ${escapeHtml(leadingGap.capabilityName)}，当前差距 ${Number(leadingGap.gapIndex).toFixed(2)}，位列改进优先首位。`
      : "当前没有需要单独聚焦的 L2 改进项。";
    const maturityText = maturityLeaders.length
      ? `当前能力主要分布在 ${maturityLeaders.map((item) => `${escapeHtml(item.level)}（${Number(item.count || 0)} 项）`).join(" 和 ")}；${belowTargetCount} 项低于目标。`
      : `${belowTargetCount} 项低于目标。`;
    const dimensionText = strongest && weakest
      ? `${escapeHtml(strongest.label)}得分最高（${strongest.value.toFixed(2)}），${escapeHtml(weakest.label)}得分最低（${weakest.value.toFixed(2)}）${spread == null ? "。" : `，四维极差 ${spread.toFixed(2)}。`}`
      : "四维结果尚未完整，暂不形成均衡性判断。";
    const evidenceText = evidenceTotal
      ? `${evidenceFilled} / ${evidenceTotal} 项达到 E1 及以上，E0 无证据 ${evidenceMissing} 项。`
      : "当前没有可汇总的证据等级数据。";
    return `<section class="maturity-v4-radar-observation" aria-label="结果评价"><span>结果评价</span><strong>${scoredCount} / ${rows.length} 项 L2 已有评分，${reachedTargetCount} 项已达到或超过目标</strong><div class="maturity-v34-result-insights"><p><b>成熟度轮廓</b><span>${maturityText}</span></p><p><b>L1 优势能力域</b><span>${leadingL1Text}</span></p><p><b>L1 重点加强</b><span>${improvementL1Text}${focusText}</span></p><p><b>四维均衡</b><span>${dimensionText}</span></p><p><b>证据基础</b><span>${evidenceText}</span></p></div>${renderAssessmentDistributions(result)}</section>`;
  }

  function renderRadarAnalysis(detail, groups) {
    const stats = maturityResultGroupStats(detail, groups);
    const rows = groups.flatMap((group) => group.rows);
    return `<aside class="maturity-v4-radar-analysis sapd-stat-vibrancy" aria-label="技术、治理、管理分层统计与结果评价">
      <header><span>分层统计</span><h4>T / G / M 总体与层级</h4><p>按当前模板的 L1、L2 结构统计。</p></header>
      <div class="maturity-v4-radar-tgm-stats">${stats.map((group) => `<section data-radar-group="${escapeHtml(group.code)}"><header><span><i></i><strong>${escapeHtml(group.code)} ${escapeHtml(group.name)}</strong></span><b>${group.result?.currentIndex == null ? "—" : escapeHtml(Number(group.result.currentIndex).toFixed(2))}<small> / 目标 ${group.result?.targetIndex == null ? "—" : escapeHtml(Number(group.result.targetIndex).toFixed(2))}</small></b></header><dl><div><dt>L1</dt><dd>${group.l1Rows.length}</dd></div><div><dt>L2</dt><dd>${group.rows.length}</dd></div><div><dt>低于目标</dt><dd>${group.belowTargetL2Count}</dd></div></dl>${renderBackendPriorityCounts(backendPriorityCounts(detail, new Set(group.rows.map((row) => row.id))))}</section>`).join("")}</div>
      <section class="maturity-v4-radar-l1-stats"><header><strong>L1 能力域</strong><span>当前 / 目标 · L2 数量 · 差距优先级</span></header><div>${stats.flatMap((group) => group.l1Rows.map((row) => { const capabilityRows = group.rows.filter((capability) => capability.categoryId === row.id); return `<div><span><i data-radar-group="${escapeHtml(group.code)}"></i><strong>${escapeHtml(row.code || compactChineseName(row.name))}</strong><small>${escapeHtml(compactChineseName(row.name))}</small></span><b>${row.currentIndex == null ? "—" : escapeHtml(Number(row.currentIndex).toFixed(2))} / ${row.targetIndex == null ? "—" : escapeHtml(Number(row.targetIndex).toFixed(2))}</b><em>${row.l2Count} L2</em>${renderBackendPriorityCounts(backendPriorityCounts(detail, new Set(capabilityRows.map((capability) => capability.id))))}</div>`; })).join("")}</div></section>
      ${renderResultEvaluation(detail, rows)}
    </aside>`;
  }

  function renderCapabilityRadar(detail) {
    const groups = capabilityRadarGroupsForRadar(detail);
    const rows = groups.flatMap((group) => group.rows);
    if (rows.length < 3) return `<div class="maturity-v1-empty-inline">有效 L2 能力少于 3 个，保留精确结果列表，不生成可能误导的雷达形状。</div>`;
    const unscoredCount = rows.filter((row) => row.currentIndex == null).length;
    return `<section class="maturity-v4-radar-panel maturity-v20-radar-suite maturity-v21-radar-suite sapd-stat-vibrancy" data-maturity-radar-contract="l2-capability-by-top-category">
      <header><div><span>成熟度轮廓</span><h3>全能力分组与四维成熟度雷达</h3></div><div class="maturity-v4-radar-group-legend" aria-label="雷达能力分组">${groups.map((group) => `<span data-radar-group="${escapeHtml(group.code)}"><i></i><strong>${escapeHtml(group.code)}</strong>${escapeHtml(group.name)} <b>${group.rows.length}</b></span>`).join("")}</div></header>
      <div class="maturity-v21-radar-stack">
        <div class="maturity-v4-radar-layout maturity-v21-capability-radar-layout">
          <div class="maturity-v25-radar-visual-column">
            <section class="maturity-v20-capability-radar" aria-label="全能力分组雷达"><header><h3>全能力分组雷达 <small>（${rows.length} 项适用 L2 能力）</small></h3><p>每条轴对应一项适用的 L2 能力。</p></header><div class="maturity-v4-radar-canvas-wrap"><canvas width="880" height="480" data-maturity-capability-radar aria-label="${rows.length} 项适用 L2 能力成熟度分组雷达，按${escapeHtml(groups.map((group) => group.name).join("、"))}展示"></canvas><div class="maturity-v4-radar-legend"><span class="is-current"><i></i>当前成熟度</span><span class="is-target"><i></i>目标等级</span>${unscoredCount ? `<span class="is-unscored"><i></i>${unscoredCount} 项未评分，不按 0 分计算</span>` : ""}</div></div></section>
            <div class="maturity-v21-dimension-radar-row maturity-v25-compact-dimension-radar">${renderResultDimensionRadar(detail)}</div>
          </div>
          ${renderRadarAnalysis(detail, groups)}
        </div>
      </div>
    </section>`;
  }

  function renderAssessmentDistributions(result) {
    return `<div class="maturity-v20-result-distributions" aria-label="成熟度与证据分布"><section><header><strong>成熟度分布</strong><span>L2 能力</span></header>${renderDistribution(result.maturityDistribution || [])}</section><section><header><strong>证据分布</strong><span>辅助完整性</span></header><div class="maturity-v1-evidence-list">${list(result.evidenceDistribution).map((item) => `<div><span>${escapeHtml(item.level)} ${escapeHtml(item.name)}</span><strong>${item.count}</strong></div>`).join("")}</div></section></div>`;
  }

  function renderResultSummary(detail) {
    const summary = detail?.result?.summary || {};
    const applicable = Number(summary.applicableItemCount || 0);
    const excluded = Number(summary.notApplicableCount || 0);
    const total = applicable + excluded;
    const completed = Number(summary.scoredItemCount || 0);
    const layerRows = list(detail?.result?.categoryResults).slice(0, 3);
    const currentLevel = LEVELS.includes(summary.currentLevel) ? summary.currentLevel : "未评分";
    const currentLevelName = LEVEL_NAMES[currentLevel] || "";
    const targetLevel = LEVELS.includes(summary.targetLevel) ? summary.targetLevel : "—";
    const targetIndex = Number.isFinite(Number(summary.targetIndex)) ? Number(summary.targetIndex).toFixed(2) : "—";
    return `<section class="maturity-v20-result-summary sapd-stat-vibrancy" aria-label="评估结果与统计口径">
      <header><div><span>评估结果</span><h2>${escapeHtml(currentLevel)}${currentLevelName ? ` ${escapeHtml(currentLevelName)}` : ""}</h2></div><p>已统计全部适用评估点。不适用与无证据仅作说明。</p></header>
      <div class="maturity-v20-result-metrics maturity-v21-result-metrics"><article class="is-target maturity-v25-target-maturity"><span>目标成熟度</span><div><strong>${escapeHtml(targetLevel)}</strong><b>${escapeHtml(targetIndex)}</b></div></article><article><span>适用性</span><strong>${applicable} / ${total || "—"}</strong><small>适用评估点 / 全部评估点</small></article><article><span>评估进度</span><strong>${completed} / ${applicable || "—"}</strong><small>已完成 / 适用评估点</small></article><article class="is-layered maturity-v27-category-scores"><span>能力类别评分</span><div>${layerRows.map((row) => `<div class="maturity-v27-category-score" data-radar-group="${escapeHtml(row.code)}"><span><i></i><strong>${escapeHtml(row.code || compactChineseName(row.name))}</strong><b>${row.currentIndex == null ? "—" : escapeHtml(Number(row.currentIndex).toFixed(2))}</b></span><small>${escapeHtml(compactChineseName(row.name))} · 目标 ${row.targetIndex == null ? "—" : escapeHtml(Number(row.targetIndex).toFixed(2))}</small></div>`).join("")}</div></article></div>
    </section>`;
  }

  function renderResultDimensionRadar(detail) {
    const summary = detail?.result?.summary || {};
    const profile = dimensionProfile(summary.dimensionResults || {});
    const { strongest, weakest, spread } = profileExtremes(profile);
    return `<section class="maturity-v15-result-dimension-radar" aria-label="评估结果四维雷达">
      <header><div><h3>四维成熟度雷达</h3><p>总体四维聚合结果</p></div><div class="maturity-v15-radar-legend"><span><i></i>当前状态</span><span class="is-target"><i></i>目标状态</span></div></header>
      <div class="maturity-v15-result-dimension-layout"><canvas width="520" height="300" data-maturity-result-radar aria-label="评估结果组织、流程、工具、数据四维雷达图"></canvas><aside><strong>${strongest && weakest ? `${escapeHtml(strongest.label)}最高，${escapeHtml(weakest.label)}最低` : "四维结果尚未完整"}</strong><p>${spread == null ? "完成四维评分后展示离散度。" : `四维极差 ${spread.toFixed(2)} 级；雷达形状用于暴露不均衡，不替代精确结果表。`}</p><dl>${profile.map((item) => `<div><dt>${escapeHtml(item.label)}</dt><dd>${item.value == null ? "—" : item.value.toFixed(2)}</dd></div>`).join("")}</dl></aside></div>
      <p>目标虚线来自四个维度分别设置并聚合后的目标状态。</p>
    </section>`;
  }

  function drawHierarchyRadar(detail) {
    const canvas = model.root?.querySelector("[data-maturity-hierarchy-radar]");
    if (!canvas) return;
    const viewLevel = text(canvas.dataset.hierarchyLevel).toUpperCase();
    const viewId = text(canvas.dataset.hierarchyId);
    const result = hierarchyResult(detail, viewLevel, viewId);
    const profile = hierarchyDimensionProfile(result);
    const context = canvas.getContext?.("2d");
    if (!context) return;
    const isCompact = ["L0", "L1", "L2"].includes(viewLevel);
    const cssWidth = isCompact ? Math.max(1, Math.round(canvas.getBoundingClientRect().width || 440)) : Math.max(300, Math.round(canvas.getBoundingClientRect().width || 520));
    const cssHeight = isCompact ? 236 : 286;
    const ratio = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    canvas.width = Math.round(cssWidth * ratio);
    canvas.height = Math.round(cssHeight * ratio);
    canvas.style.height = `${cssHeight}px`;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, cssWidth, cssHeight);
    const labelOffset = isCompact ? 10 : 22;
    const center = { x: cssWidth / 2, y: isCompact ? cssHeight / 2 : cssHeight / 2 + 3 };
    const radius = isCompact ? Math.min(cssWidth * 0.3, cssHeight / 2 - labelOffset - 12, 104) : Math.min(cssWidth * 0.3, 104);
    const angles = profile.map((_, index) => -Math.PI / 2 + (Math.PI * 2 * index) / profile.length);
    const point = (angle, value) => ({ x: center.x + Math.cos(angle) * radius * (value / 5), y: center.y + Math.sin(angle) * radius * (value / 5) });
    for (let level = 1; level <= 5; level += 1) {
      context.beginPath();
      angles.forEach((angle, index) => {
        const current = point(angle, level);
        if (!index) context.moveTo(current.x, current.y);
        else context.lineTo(current.x, current.y);
      });
      context.closePath();
      context.lineWidth = level === 5 ? 1.25 : 1;
      context.strokeStyle = level === 5 ? "#aebbc8" : "#dbe3ea";
      context.stroke();
    }
    angles.forEach((angle, index) => {
      const edge = point(angle, 5);
      context.beginPath();
      context.moveTo(center.x, center.y);
      context.lineTo(edge.x, edge.y);
      context.lineWidth = 1;
      context.strokeStyle = "#d5dee7";
      context.stroke();
      const labelPoint = { x: center.x + Math.cos(angle) * (radius + (isCompact ? 10 : 26)), y: center.y + Math.sin(angle) * (radius + labelOffset) };
      context.fillStyle = "#405a71";
      context.font = "700 11px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      context.textAlign = Math.cos(angle) > 0.22 ? "left" : Math.cos(angle) < -0.22 ? "right" : "center";
      context.textBaseline = "middle";
      context.fillText(profile[index].label, labelPoint.x, labelPoint.y);
    });
    const drawSeries = (values, { stroke, fill = "", dashed = false, points = false }) => {
      const complete = values.every((value) => value != null && Number.isFinite(Number(value)));
      if (!complete) return;
      context.beginPath();
      values.forEach((value, index) => {
        const current = point(angles[index], Math.max(1, Math.min(5, Number(value))));
        if (!index) context.moveTo(current.x, current.y);
        else context.lineTo(current.x, current.y);
      });
      context.closePath();
      if (fill) {
        context.fillStyle = fill;
        context.fill();
      }
      context.setLineDash(dashed ? [6, 5] : []);
      context.lineWidth = 2;
      context.strokeStyle = stroke;
      context.stroke();
      context.setLineDash([]);
      if (points) values.forEach((value, index) => {
        const current = point(angles[index], Math.max(1, Math.min(5, Number(value))));
        context.beginPath();
        context.arc(current.x, current.y, 3.2, 0, Math.PI * 2);
        context.fillStyle = "#f8fbfd";
        context.fill();
        context.lineWidth = 2;
        context.strokeStyle = stroke;
        context.stroke();
      });
    };
    const targetProfile = dimensionProfile(result?.targetDimensionResults || {});
    const hasTargetProfile = targetProfile.every((item) => item.value != null);
    const targetIndex = result?.targetIndex == null ? null : Number(result.targetIndex);
    const targetValues = hasTargetProfile ? targetProfile.map((item) => item.value) : Number.isFinite(targetIndex) ? profile.map(() => targetIndex) : [];
    if (targetValues.length) drawSeries(targetValues, { stroke: "#9a6d2f", dashed: true });
    drawSeries(profile.map((item) => item.value), { stroke: "#1676c5", fill: "rgba(22, 118, 197, 0.12)", points: true });
    context.fillStyle = "#6e7f90";
    context.font = "700 9px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    context.textAlign = "left";
    context.fillText("1", center.x + 4, center.y - radius / 5 + 3);
    context.fillText("5", center.x + 4, center.y - radius + 3);
  }

  function drawCompactDimensionRadar(canvas, result, { height = 236, maxRadius = 92 } = {}) {
    if (!canvas) return;
    const context = canvas.getContext?.("2d");
    if (!context) return;
    const profile = dimensionProfile(result?.dimensionResults || {});
    const cssWidth = Math.max(260, Math.round(canvas.getBoundingClientRect().width || 320));
    const cssHeight = height;
    const ratio = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    canvas.width = Math.round(cssWidth * ratio);
    canvas.height = Math.round(cssHeight * ratio);
    canvas.style.height = `${cssHeight}px`;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, cssWidth, cssHeight);
    const labelOffset = 18;
    const center = { x: cssWidth / 2, y: cssHeight / 2 };
    // Leave room for horizontal axis text on narrow score and report panels.
    const radius = Math.min(cssWidth * 0.34, Math.max(40, cssWidth / 2 - 80), Math.max(40, cssHeight / 2 - labelOffset - 8), maxRadius);
    const angles = profile.map((_, index) => -Math.PI / 2 + (Math.PI * 2 * index) / profile.length);
    const point = (angle, value) => ({ x: center.x + Math.cos(angle) * radius * (value / 5), y: center.y + Math.sin(angle) * radius * (value / 5) });
    for (let level = 1; level <= 5; level += 1) {
      context.beginPath();
      angles.forEach((angle, index) => {
        const current = point(angle, level);
        if (!index) context.moveTo(current.x, current.y);
        else context.lineTo(current.x, current.y);
      });
      context.closePath();
      context.lineWidth = level === 5 ? 1.2 : 1;
      context.strokeStyle = level === 5 ? "#aebbc8" : "#dbe3ea";
      context.stroke();
    }
    angles.forEach((angle, index) => {
      const edge = point(angle, 5);
      context.beginPath();
      context.moveTo(center.x, center.y);
      context.lineTo(edge.x, edge.y);
      context.strokeStyle = "#d5dee7";
      context.stroke();
      const labelPoint = { x: center.x + Math.cos(angle) * (radius + labelOffset), y: center.y + Math.sin(angle) * (radius + labelOffset) };
      context.fillStyle = "#405a71";
      context.font = "700 10px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      context.textAlign = Math.cos(angle) > 0.22 ? "left" : Math.cos(angle) < -0.22 ? "right" : "center";
      context.textBaseline = "middle";
      context.fillText(profile[index].label, labelPoint.x, labelPoint.y);
    });
    const drawSeries = (values, { stroke, fill = "", dashed = false, points = false }) => {
      if (!values.every((value) => value != null && Number.isFinite(Number(value)))) return;
      context.beginPath();
      values.forEach((value, index) => {
        const current = point(angles[index], Math.max(1, Math.min(5, Number(value))));
        if (!index) context.moveTo(current.x, current.y);
        else context.lineTo(current.x, current.y);
      });
      context.closePath();
      if (fill) {
        context.fillStyle = fill;
        context.fill();
      }
      context.setLineDash(dashed ? [6, 5] : []);
      context.lineWidth = 2;
      context.strokeStyle = stroke;
      context.stroke();
      context.setLineDash([]);
      if (points) values.forEach((value, index) => {
        const current = point(angles[index], Math.max(1, Math.min(5, Number(value))));
        context.beginPath();
        context.arc(current.x, current.y, 3, 0, Math.PI * 2);
        context.fillStyle = "#f8fbfd";
        context.fill();
        context.lineWidth = 2;
        context.strokeStyle = stroke;
        context.stroke();
      });
    };
    const targetProfile = dimensionProfile(result?.targetDimensionResults || {});
    const hasTargetProfile = targetProfile.every((item) => item.value != null);
    const targetIndex = result?.targetIndex == null ? null : Number(result.targetIndex);
    const targetValues = hasTargetProfile ? targetProfile.map((item) => item.value) : Number.isFinite(targetIndex) ? profile.map(() => targetIndex) : [];
    if (targetValues.length) drawSeries(targetValues, { stroke: "#9a6d2f", dashed: true });
    drawSeries(profile.map((item) => item.value), { stroke: "#1676c5", fill: "rgba(22, 118, 197, 0.12)", points: true });
  }

  function drawPointRadar(detail) {
    const canvas = model.root?.querySelector("[data-maturity-point-radar]");
    if (!canvas) return;
    drawCompactDimensionRadar(canvas, scoreItemResult(detail, canvas.dataset.scoreItemId), { height: 178 });
  }

  function drawResultDimensionRadar(detail) {
    const canvas = model.root?.querySelector("[data-maturity-result-radar]");
    if (!canvas) return;
    const height = Math.max(220, Number(canvas.dataset.radarHeight || 390));
    const maxRadius = Math.max(72, Number(canvas.dataset.radarRadius || 150));
    const reportAxes = model.activeTab === "report" ? list(reportRadarData(detail)?.dimensionRadar?.axes) : [];
    const result = reportAxes.length
      ? {
        dimensionResults: Object.fromEntries(reportAxes.map((axis) => [axis.id, axis.current])),
        targetIndex: reportAxes.find((axis) => axis.target != null)?.target ?? null,
      }
      : detail?.result?.summary;
    drawCompactDimensionRadar(canvas, result, { height, maxRadius });
  }

  function drawChildRadar(detail) {
    const canvas = model.root?.querySelector("[data-maturity-child-radar]");
    if (!canvas) return;
    const viewLevel = text(canvas.dataset.hierarchyLevel).toUpperCase();
    const viewId = text(canvas.dataset.hierarchyId);
    const rows = hierarchyChildren(detail, { viewLevel, viewId });
    const context = canvas.getContext?.("2d");
    if (rows.length < 3 || !context) return;
    const isCompact = ["L0", "L1", "L2"].includes(viewLevel);
    const cssWidth = isCompact ? Math.max(1, Math.round(canvas.getBoundingClientRect().width || 820)) : Math.max(520, Math.round(canvas.getBoundingClientRect().width || 820));
    const cssHeight = isCompact ? 236 : 360;
    const ratio = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    canvas.width = Math.round(cssWidth * ratio);
    canvas.height = Math.round(cssHeight * ratio);
    canvas.style.height = `${cssHeight}px`;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, cssWidth, cssHeight);
    const labelOffset = isCompact ? rows.length > 12 ? 10 : 14 : 22;
    const center = { x: cssWidth / 2, y: isCompact ? cssHeight / 2 : cssHeight / 2 + 3 };
    const radius = isCompact ? Math.min(cssWidth * 0.34, cssHeight / 2 - labelOffset - 12, 122) : Math.min(cssWidth * 0.34, cssHeight * 0.34, 122);
    const angles = rows.map((_, index) => -Math.PI / 2 + (Math.PI * 2 * index) / rows.length);
    const point = (angle, value) => ({ x: center.x + Math.cos(angle) * radius * (value / 5), y: center.y + Math.sin(angle) * radius * (value / 5) });
    for (let level = 1; level <= 5; level += 1) {
      context.beginPath();
      angles.forEach((angle, index) => {
        const current = point(angle, level);
        if (!index) context.moveTo(current.x, current.y);
        else context.lineTo(current.x, current.y);
      });
      context.closePath();
      context.lineWidth = level === 5 ? 1.2 : 1;
      context.strokeStyle = level === 5 ? "#aebbc8" : "#dbe3ea";
      context.stroke();
    }
    angles.forEach((angle, index) => {
      const edge = point(angle, 5);
      context.beginPath();
      context.moveTo(center.x, center.y);
      context.lineTo(edge.x, edge.y);
      context.strokeStyle = "#d5dee7";
      context.stroke();
      const labelRadius = radius + labelOffset + (!isCompact && rows.length > 12 && index % 2 ? 12 : 0);
      const labelPoint = { x: center.x + Math.cos(angle) * labelRadius, y: center.y + Math.sin(angle) * labelRadius };
      context.fillStyle = rows[index].currentIndex == null ? "#8492a0" : "#405a71";
      context.font = `${rows.length > 18 ? 8 : 9}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      context.textAlign = Math.cos(angle) > 0.22 ? "left" : Math.cos(angle) < -0.22 ? "right" : "center";
      context.textBaseline = "middle";
      context.fillText(text(rows[index].code || radarShortLabel(rows[index])).slice(0, 14), labelPoint.x, labelPoint.y);
    });
    const drawSeries = (values, { stroke, dashed = false, points = false }) => {
      const complete = values.every((value) => value != null && Number.isFinite(Number(value)));
      context.beginPath();
      let started = false;
      values.forEach((value, index) => {
        if (value == null || !Number.isFinite(Number(value))) {
          started = false;
          return;
        }
        const current = point(angles[index], Math.max(1, Math.min(5, Number(value))));
        if (!started) context.moveTo(current.x, current.y);
        else context.lineTo(current.x, current.y);
        started = true;
      });
      if (complete) context.closePath();
      context.setLineDash(dashed ? [6, 5] : []);
      context.lineWidth = 2;
      context.strokeStyle = stroke;
      context.stroke();
      context.setLineDash([]);
      if (points) values.forEach((value, index) => {
        if (value == null || !Number.isFinite(Number(value))) return;
        const current = point(angles[index], Math.max(1, Math.min(5, Number(value))));
        context.beginPath();
        context.arc(current.x, current.y, 2.8, 0, Math.PI * 2);
        context.fillStyle = "#f8fbfd";
        context.fill();
        context.lineWidth = 2;
        context.strokeStyle = stroke;
        context.stroke();
      });
    };
    drawSeries(rows.map((row) => row.targetIndex), { stroke: "#9a6d2f", dashed: true });
    drawSeries(rows.map((row) => row.currentIndex), { stroke: "#1676c5", points: true });
  }

  function drawMaturityRadar(detail) {
    drawHierarchyRadar(detail);
    drawPointRadar(detail);
    drawChildRadar(detail);
    drawResultDimensionRadar(detail);
    const canvas = model.root?.querySelector("[data-maturity-capability-radar]");
    if (!canvas) return;
    const groups = model.activeTab === "report" ? reportCapabilityRadarGroups(detail) || capabilityRadarGroupsForRadar(detail) : capabilityRadarGroupsForRadar(detail);
    const rows = groups.flatMap((group) => group.rows);
    const context = canvas.getContext?.("2d");
    if (!context) return;
    if (rows.length < 3) {
      const cssWidth = Math.max(1, Math.round(canvas.getBoundingClientRect().width || 880));
      const cssHeight = Math.max(280, Number(canvas.dataset.radarHeight || 480));
      const ratio = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
      canvas.width = Math.round(cssWidth * ratio);
      canvas.height = Math.round(cssHeight * ratio);
      canvas.style.height = `${cssHeight}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, cssWidth, cssHeight);
      return;
    }
    const minimumWidth = Math.max(320, Number(canvas.dataset.radarMinWidth || 560));
    const cssWidth = Math.max(minimumWidth, Math.round(canvas.getBoundingClientRect().width || 880));
    const cssHeight = Math.max(280, Number(canvas.dataset.radarHeight || 480));
    const ratio = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    canvas.width = Math.round(cssWidth * ratio);
    canvas.height = Math.round(cssHeight * ratio);
    canvas.style.height = `${cssHeight}px`;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, cssWidth, cssHeight);
    const center = { x: cssWidth / 2, y: cssHeight / 2 + 4 };
    const radius = Math.min(cssWidth * 0.33, cssHeight * 0.36);
    const angles = rows.map((_, index) => -Math.PI / 2 + (Math.PI * 2 * index) / rows.length);
    const point = (angle, value) => ({ x: center.x + Math.cos(angle) * radius * (value / 5), y: center.y + Math.sin(angle) * radius * (value / 5) });
    const groupColors = ["#2f78c4", "#7467b8", "#4f8a72"];
    let groupOffset = 0;
    groups.forEach((group, groupIndex) => {
      const start = -Math.PI / 2 + (Math.PI * 2 * (groupOffset - 0.5)) / rows.length;
      const end = -Math.PI / 2 + (Math.PI * 2 * (groupOffset + group.rows.length - 0.5)) / rows.length;
      context.beginPath();
      context.moveTo(center.x, center.y);
      context.arc(center.x, center.y, radius + 10, start, end);
      context.closePath();
      context.fillStyle = `${groupColors[groupIndex % groupColors.length]}30`;
      context.fill();
      groupOffset += group.rows.length;
    });
    context.lineWidth = 1;
    for (let level = 1; level <= 5; level += 1) {
      context.beginPath();
      angles.forEach((angle, index) => {
        const current = point(angle, level);
        if (!index) context.moveTo(current.x, current.y);
        else context.lineTo(current.x, current.y);
      });
      context.closePath();
      context.strokeStyle = level === 5 ? "#aebbc8" : "#dbe3ea";
      context.stroke();
    }
    angles.forEach((angle, index) => {
      const edge = point(angle, 5);
      context.beginPath();
      context.moveTo(center.x, center.y);
      context.lineTo(edge.x, edge.y);
      context.strokeStyle = "#d5dee7";
      context.stroke();
      const labelRadius = radius + 21 + (index % 2) * 13;
      const labelPoint = { x: center.x + Math.cos(angle) * labelRadius, y: center.y + Math.sin(angle) * labelRadius };
      context.fillStyle = rows[index].currentIndex == null ? "#8a96a3" : "#465b70";
      context.font = "700 9px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      context.textAlign = Math.cos(angle) > 0.22 ? "left" : Math.cos(angle) < -0.22 ? "right" : "center";
      context.textBaseline = "middle";
      context.fillText(radarShortLabel(rows[index]), labelPoint.x, labelPoint.y);
    });
    context.setLineDash([]);
    const drawSeries = (values, { stroke, dashed = false, points = false, fill = "" }) => {
      const normalizedValues = values.map((value) => value == null || !Number.isFinite(Number(value)) ? null : Number(value));
      const complete = normalizedValues.every((value) => value != null);
      context.setLineDash(dashed ? [6, 5] : []);
      context.lineWidth = 2;
      context.strokeStyle = stroke;
      if (complete) {
        context.beginPath();
        normalizedValues.forEach((value, index) => {
          const current = point(angles[index], Math.max(0, Math.min(5, value)));
          if (!index) context.moveTo(current.x, current.y);
          else context.lineTo(current.x, current.y);
        });
        context.closePath();
        if (fill) {
          context.fillStyle = fill;
          context.fill();
        }
        context.stroke();
      } else {
        normalizedValues.forEach((value, index) => {
          const nextIndex = (index + 1) % normalizedValues.length;
          const nextValue = normalizedValues[nextIndex];
          if (value == null || nextValue == null) return;
          const start = point(angles[index], Math.max(0, Math.min(5, value)));
          const end = point(angles[nextIndex], Math.max(0, Math.min(5, nextValue)));
          context.beginPath();
          context.moveTo(start.x, start.y);
          context.lineTo(end.x, end.y);
          context.stroke();
        });
      }
      context.setLineDash([]);
      if (points) angles.forEach((angle, index) => {
        if (normalizedValues[index] == null) return;
        const current = point(angle, Math.max(0, Math.min(5, normalizedValues[index])));
        context.beginPath();
        context.arc(current.x, current.y, 2.8, 0, Math.PI * 2);
        context.fillStyle = "#f8fbfd";
        context.fill();
        context.lineWidth = 2;
        context.strokeStyle = stroke;
        context.stroke();
      });
    };
    drawSeries(rows.map((row) => row.targetIndex), { stroke: "#9a6d2f", dashed: true });
    drawSeries(rows.map((row) => row.currentIndex), { stroke: "#1676c5", points: true, fill: "rgba(22,118,197,.12)" });
    rows.forEach((row, index) => {
      if (row.currentIndex != null) return;
      const marker = point(angles[index], 0.16);
      context.beginPath();
      context.arc(marker.x, marker.y, 3.2, 0, Math.PI * 2);
      context.fillStyle = "#f8fbfd";
      context.fill();
      context.lineWidth = 1.5;
      context.strokeStyle = "#8a96a3";
      context.stroke();
    });
    context.fillStyle = "#738397";
    context.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.fillText("1", center.x + 6, center.y - radius / 5);
    context.fillText("5", center.x + 6, center.y - radius + 2);
  }

  function renderResultsTab(detail) {
    const result = detail.result;
    if (!result?.ok) return `<section class="maturity-v1-empty"><h3>结果尚未生成</h3><p>请先完成模板校验并执行评分计算。</p><button class="maturity-v1-button is-primary" type="button" data-maturity-action="calculate">开始计算</button></section>`;
    const summary = result.summary || {};
    if (!statisticsReadyForDisplay(detail)) return `<section class="maturity-v21-results-blocked sapd-stat-vibrancy" aria-label="评估结果尚不可用"><span>评估结果暂不可用</span><h2>请先完成全部适用评估点</h2><p>仍有 ${Number(summary.notScoredCount || 0)} 个未完成或无效评分${Number(summary.targetBelowCurrentCount || 0) ? `，其中 ${Number(summary.targetBelowCurrentCount)} 个目标等级低于当前评分计算等级` : ""}。评分完整前不输出成熟度统计、雷达或优先级。</p><div><button class="maturity-v1-button is-primary" type="button" data-maturity-action="open-review-tab">前往评分检查</button><button class="maturity-v1-button is-secondary" type="button" data-maturity-action="adjust-first-blocker">返回首个待调整项</button></div></section>`;
    const viewSwitch = `<div class="maturity-v2-result-views" role="tablist" aria-label="评估结果视图"><button class="${model.resultsView === "customer" ? "is-active" : ""}" type="button" role="tab" aria-selected="${model.resultsView === "customer"}" data-maturity-action="set-results-view" data-results-view="customer">客户评估结果</button><button class="${model.resultsView === "internal" ? "is-active" : ""}" type="button" role="tab" aria-selected="${model.resultsView === "internal"}" data-maturity-action="set-results-view" data-results-view="internal">评分明细清单</button><span>按 L2 能力查看</span></div>`;
    if (model.resultsView === "internal") return `${viewSwitch}${renderInternalAssessmentDetails(detail, true)}`;
    return `
      <div class="maturity-v1-results">
        ${viewSwitch}
        ${renderResultSummary(detail)}
        ${renderCapabilityRadar(detail)}
        ${renderCollapsibleResultSection({ className: "maturity-v23-capability-heat", eyebrow: "能力分数", title: "L2 能力分数清单", meta: `${list(result.capabilityResults).length} 个能力，按 T / G / M 展开`, body: renderCapabilityHeatTable(detail) })}
        ${renderCollapsibleResultSection({ className: "maturity-v23-overall-priority maturity-v33-overall-rankings-section", eyebrow: "能力排行", title: "L2 能力 Top 10", meta: "", body: renderOverallCapabilityTop10(detail) })}
        ${renderDimensionPriorityTop10(detail)}
        ${renderImprovementRoadmap(detail)}
      </div>
    `;
  }

  function renderCategoryComparison(rows) {
    return `<div class="maturity-v1-comparison-bars">${list(rows).map((row) => `<div><div><strong>${escapeHtml(row.code || row.name)}</strong><span>${escapeHtml(row.name)}</span></div><div class="maturity-v1-dual-bar"><i class="is-target" style="width:${percent(Number(row.targetIndex || 0) * 20)}%"></i><i class="is-current ${levelTone(row.currentLevel)}" style="width:${percent(Number(row.currentIndex || 0) * 20)}%"></i></div><b>${row.currentIndex ?? "-"} / ${row.targetIndex ?? "-"}</b></div>`).join("")}</div>`;
  }

  function renderDistribution(rows) {
    const total = list(rows).reduce((sum, item) => sum + Number(item.count || 0), 0) || 1;
    return `<div class="maturity-v1-distribution"><div class="maturity-v1-distribution-bar">${list(rows).map((item) => `<i class="${levelTone(item.level)}" style="width:${(100 * Number(item.count || 0)) / total}%" title="${escapeHtml(item.level)} ${item.count}"></i>`).join("")}</div><div class="maturity-v1-distribution-legend">${list(rows).map((item) => `<span class="${levelTone(item.level)}"><i></i>${escapeHtml(item.level)} <b>${item.count}</b></span>`).join("")}</div></div>`;
  }

  function priorityTone(priority) {
    return priority === "高" ? "is-high" : priority === "中" ? "is-medium" : priority === "低" ? "is-low" : "is-none";
  }

  function renderPriorityBadge(priority) {
    return `<span class="maturity-v20-priority ${priorityTone(priority)}">${escapeHtml(priority || "—")}</span>`;
  }

  function renderCollapsibleResultSection({ className = "", eyebrow, title, meta, body, open = true }) {
    return `<details class="maturity-v1-section maturity-v23-result-section ${escapeHtml(className)}"${open ? " open" : ""}><summary class="maturity-v1-panel-heading"><div><span>${escapeHtml(eyebrow)}</span><h3>${escapeHtml(title)}</h3></div><span class="maturity-v23-result-section-meta">${escapeHtml(meta)}<b><i>展开</i><i>收起</i></b></span></summary><div class="maturity-v23-result-section-body">${body}</div></details>`;
  }

  function renderOverallCapabilityTop10(detail) {
    const result = detail?.result || {};
    const leadingRows = list(result.capabilityResults)
      .filter((row) => row.currentIndex != null && Number.isFinite(Number(row.currentIndex)))
      .sort((left, right) => Number(right.currentIndex) - Number(left.currentIndex)
        || Number(right.targetAchievementRate || 0) - Number(left.targetAchievementRate || 0)
        || text(left.code).localeCompare(text(right.code), "zh-Hans-CN", { numeric: true }))
      .slice(0, 10);
    const improvementRows = list(result.gapItems).slice(0, 10);
    const leadingTable = leadingRows.length
      ? `<div class="maturity-v36-ranking-columns"><i></i><span>能力</span><span>当前成熟度</span><span>目标成熟度</span><span>目标达成率</span></div><ol class="maturity-v34-overall-list is-leading">${leadingRows.map((row, index) => `<li><b>${index + 1}</b><span><strong>${escapeHtml(row.code)}</strong><small title="${escapeHtml(row.name)}">${escapeHtml(row.name)}</small></span><em><strong>${Number(row.currentIndex).toFixed(2)}</strong><small>${escapeHtml(row.currentLevel)} 当前</small></em><em><strong>${row.targetIndex == null ? "—" : Number(row.targetIndex).toFixed(2)}</strong><small>${escapeHtml(row.targetLevel || "未设置")} 目标</small></em><em><strong>${row.targetAchievementRate == null ? "—" : `${Number(row.targetAchievementRate).toFixed(0)}%`}</strong><small>目标达成</small></em></li>`).join("")}</ol>`
      : `<div class="maturity-v1-empty-inline">当前没有可计算的成熟度领先能力。</div>`;
    const improvementTable = improvementRows.length
      ? `<div class="maturity-v36-ranking-columns"><i></i><span>能力</span><span>当前成熟度</span><span>目标成熟度</span><span>优先级分数</span></div><ol class="maturity-v34-overall-list is-improvement">${improvementRows.map((row, index) => `<li><b>${index + 1}</b><span><strong>${escapeHtml(row.capabilityCode)}</strong><small title="${escapeHtml(row.capabilityName)}">${escapeHtml(row.capabilityName)}</small></span><em><strong>${row.currentIndex == null ? "—" : Number(row.currentIndex).toFixed(2)}</strong><small>${escapeHtml(row.currentLevel || "未评分")} 当前</small></em><em><strong>${row.targetIndex == null ? "—" : Number(row.targetIndex).toFixed(2)}</strong><small>${escapeHtml(row.targetLevel || "未设置")} 目标</small></em><em><strong>${Number(row.priorityScore).toFixed(1)}</strong><small>${escapeHtml(row.priority)}优先级</small></em></li>`).join("")}</ol>`
      : `<div class="maturity-v1-empty-inline">当前没有需要优先改进的成熟度差距。</div>`;
    return `<div class="maturity-v33-overall-rankings"><section><header><span>优势能力</span><h4>成熟度领先 Top 10</h4></header>${leadingTable}</section><section><header><span>差距能力</span><h4>改进优先 Top 10</h4></header>${improvementTable}</section></div>`;
  }

  function renderDimensionRankingRows(rows, key, priorityByCapability, { showPriority = false } = {}) {
    if (!rows.length) return `<ol><li class="is-empty">当前没有可展示的 L2 能力</li></ol>`;
    return `<ol>${rows.map((row, index) => { const priority = priorityByCapability.get(row.id); return `<li><b>${index + 1}</b><span><strong>${escapeHtml(row.code)}</strong><small title="${escapeHtml(row.name)}">${escapeHtml(row.name)}</small></span><em>${Number(row.dimensionResults[key]).toFixed(2)}</em>${showPriority ? renderPriorityBadge(priority?.priority) : "<i></i>"}</li>`; }).join("")}</ol>`;
  }

  function renderDimensionPriorityTop10(detail, { open = true } = {}) {
    const result = detail?.result || {};
    const priorityByCapability = new Map(list(result.gapItems).map((item) => [item.capabilityId, item]));
    const capabilityRows = list(result.capabilityResults);
    const panels = DIMENSIONS.map(([key, label]) => {
      const leadingRows = capabilityRows
        .filter((row) => row.dimensionResults?.[key] != null && Number.isFinite(Number(row.dimensionResults[key])))
        .sort((left, right) => Number(right.dimensionResults[key]) - Number(left.dimensionResults[key])
          || text(left.code).localeCompare(text(right.code), "zh-Hans-CN", { numeric: true }))
        .slice(0, 10);
      const improvementRows = capabilityRows
        .filter((row) => priorityByCapability.has(row.id) && row.dimensionResults?.[key] != null && Number.isFinite(Number(row.dimensionResults[key])))
        .sort((left, right) => Number(left.dimensionResults[key]) - Number(right.dimensionResults[key]) || Number(priorityByCapability.get(right.id)?.priorityScore || 0) - Number(priorityByCapability.get(left.id)?.priorityScore || 0) || text(left.code).localeCompare(text(right.code), "zh-Hans-CN", { numeric: true }))
        .slice(0, 10);
      return `<section data-priority-dimension="${escapeHtml(key)}"><header><div><span>评估维度</span><strong>${escapeHtml(label)}</strong></div><small>当前维度得分</small></header><div class="maturity-v33-dimension-rankings"><section><h4>领先能力 Top 10</h4>${renderDimensionRankingRows(leadingRows, key, priorityByCapability)}</section><section><h4>改进优先 Top 10</h4>${renderDimensionRankingRows(improvementRows, key, priorityByCapability, { showPriority: true })}</section></div></section>`;
    }).join("");
    return renderCollapsibleResultSection({ className: "maturity-v20-dimension-priorities maturity-v33-dimension-priorities", eyebrow: "维度评估", title: "维度评估 L2 能力 Top 10", meta: "", body: `<div class="maturity-v20-priority-grid maturity-v33-dimension-grid">${panels}</div>`, open });
  }

  function renderImprovementRoadmap(detail, { open = true } = {}) {
    const rows = improvementRoadmapRows(detail);
    if (isolated()) {
      const current = new Set(rows.map((item) => item.capabilityId));
      const results = new Map(list(detail.result?.capabilityResults).map(row => [row.id, row]));
      const gaps = new Map(list(detail.result?.gapItems).map(row => [row.capabilityId, row]));
      for (const item of list(detail.improvementRoadmap)) {
        if (current.has(item.capabilityId)) continue;
        const result = results.get(item.capabilityId);
        const gap = gaps.get(item.capabilityId);
        rows.push({ ...item, rank: "历史", capabilityName: result?.name || item.capabilityName,
          capabilityCode: result?.code || item.capabilityCode, priority: gap?.priority, priorityScore: gap?.priorityScore,
          currentLevel: result?.currentLevel, targetLevel: result?.targetLevel, gapIndex: result?.gapIndex });
      }
    }
    if (!rows.length) return renderCollapsibleResultSection({ className: "maturity-v35-improvement-roadmap", eyebrow: "行动规划", title: "改进路线图", meta: "0 项", body: `<div class="maturity-v1-empty-inline">当前没有可转化为行动计划的成熟度差距。</div>`, open });
    const editDisabled = model.reportGenerating ? " disabled" : "";
    const body = `<div class="maturity-v1-table-wrap maturity-v35-roadmap-scroll"><table class="maturity-v1-table maturity-v35-roadmap-table"><thead><tr><th>优先级</th><th>L2 能力</th><th>当前 / 目标</th><th>改进行动</th><th>负责人</th><th>资源投入</th><th>依赖事项</th><th>状态</th></tr></thead><tbody>${rows.map((row) => `<tr data-maturity-roadmap-row="${escapeHtml(row.capabilityId)}"><td><b class="maturity-v35-roadmap-rank">${row.rank}</b>${renderPriorityBadge(row.priority)}<small>${row.priorityScore == null ? "—" : Number(row.priorityScore).toFixed(1)}</small></td><td><span class="maturity-v1-code">${escapeHtml(row.capabilityCode)}</span><strong>${escapeHtml(row.capabilityName)}</strong><small>差距 ${row.gapIndex == null ? "—" : Number(row.gapIndex).toFixed(2)}</small></td><td><strong>${escapeHtml(row.currentLevel || "—")} → ${escapeHtml(row.targetLevel || "—")}</strong></td><td><textarea rows="3" data-maturity-roadmap-field="action" data-capability-id="${escapeHtml(row.capabilityId)}" placeholder="填写可执行的改进行动"${editDisabled}>${escapeHtml(row.action)}</textarea></td><td><input type="text" value="${escapeHtml(row.owner)}" data-maturity-roadmap-field="owner" data-capability-id="${escapeHtml(row.capabilityId)}" placeholder="责任部门 / 人"${editDisabled} /></td><td><input type="text" value="${escapeHtml(row.resources)}" data-maturity-roadmap-field="resources" data-capability-id="${escapeHtml(row.capabilityId)}" placeholder="预算、人力等"${editDisabled} /></td><td><textarea rows="2" data-maturity-roadmap-field="dependencies" data-capability-id="${escapeHtml(row.capabilityId)}" placeholder="前置条件或协同事项"${editDisabled}>${escapeHtml(row.dependencies)}</textarea></td><td><select data-maturity-roadmap-field="status" data-capability-id="${escapeHtml(row.capabilityId)}"${editDisabled}>${ROADMAP_STATUSES.map((status) => `<option value="${status}"${row.status === status ? " selected" : ""}>${status}</option>`).join("")}</select></td></tr>`).join("")}</tbody></table></div>`;
    return renderCollapsibleResultSection({ className: "maturity-v35-improvement-roadmap", eyebrow: "行动规划", title: "改进路线图", meta: `${rows.length} 项 · 自动保存，当前前十项同步到报告`, body, open });
  }

  function renderCapabilityHeatTable(detail) {
    const gapItems = list(detail?.result?.gapItems);
    const priorityByCapability = new Map(gapItems.map((item) => [item.capabilityId, item.priority]));
    const groups = capabilityRadarGroups(detail);
    const groupBodies = groups.map((group) => {
      const sorted = [...group.rows].sort((left, right) => Number(right.gapIndex || 0) - Number(left.gapIndex || 0) || text(left.code).localeCompare(text(right.code), "zh-Hans-CN", { numeric: true }));
      const rows = sorted.map((row) => {
        const notApplicable = row.status === "not_applicable"
          || (Number(row.applicableItemCount || 0) === 0 && Number(row.notApplicableItemCount || 0) > 0);
        const currentLevel = notApplicable ? "N/A" : row.currentLevel;
        const targetLevel = notApplicable ? "N/A" : row.targetLevel;
        const index = notApplicable ? "—" : row.currentIndex ?? "-";
        const targetIndex = notApplicable ? "—" : row.targetIndex ?? "-";
        const gap = notApplicable ? "—" : row.gapIndex ?? "-";
        const achievement = notApplicable || row.targetAchievementRate == null ? "—" : `${Number(row.targetAchievementRate).toFixed(0)}%`;
        const dimensions = notApplicable ? DIMENSIONS.map(() => "—") : DIMENSIONS.map(([key]) => row.dimensionResults?.[key] ?? "-");
        const evidence = notApplicable ? "—" : `${Number(row.evidenceCoverage || 0).toFixed(0)}%`;
        return `<tr><td><span class="maturity-v1-code">${escapeHtml(row.code)}</span><strong>${escapeHtml(row.name)}</strong></td><td><span class="maturity-v1-heat-cell ${levelTone(currentLevel)}">${escapeHtml(currentLevel)}</span><small>${index}</small></td><td>${escapeHtml(targetLevel)}<small>${targetIndex}</small></td><td>${gap}</td><td>${renderPriorityBadge(priorityByCapability.get(row.id))}</td><td>${achievement}</td>${dimensions.map((value) => `<td><span class="maturity-v2-dimension-result">${value}</span></td>`).join("")}<td>${evidence}</td></tr>`;
      }).join("");
      return `<tbody data-radar-group="${escapeHtml(group.code)}"><tr class="maturity-v23-heat-group"><th colspan="11"><span><i></i><strong>${escapeHtml(group.code)} ${escapeHtml(group.name)}</strong></span><b>${group.rows.length} 项 L2</b></th></tr>${rows}</tbody>`;
    }).join("");
    return `<div class="maturity-v1-table-wrap"><table class="maturity-v1-table maturity-v1-heat-table maturity-v2-capability-table"><thead><tr><th>L2 安全能力</th><th>当前</th><th>目标</th><th>差距</th><th>优先级</th><th>达成率</th><th>组织</th><th>流程</th><th>工具</th><th>数据</th><th>证据覆盖</th></tr></thead>${groupBodies}</table></div>`;
  }

  function renderInternalAssessmentDetails(detail, open = false) {
    const result = detail.result || {};
    const focusById = new Map(list(detail.template.focuses).map((item) => [item.id, item]));
    const scoreEntryById = new Map(list(detail.scoreEntries).map((item) => [item.scoreItemId, item]));
    const rows = list(result.scoreItemResults);
    return `<details class="maturity-v1-section maturity-v2-internal-details"${open ? " open" : ""}><summary><span>内部评估明细</span><strong>关注点、评估点、四维评分与证据</strong><small>${rows.length} 个评估点，仅用于评估工作台和报告附录</small></summary><div class="maturity-v1-table-wrap"><table class="maturity-v1-table"><thead><tr><th>关注点 / 评估点</th><th>类型 / 作用域</th><th>四维最终值</th><th>当前</th><th>目标</th><th>达成率</th><th>评估证据</th><th>状态</th></tr></thead><tbody>${rows.map((row) => {
      const focus = focusById.get(row.focusId) || {};
      const entry = scoreEntryById.get(row.id) || {};
      const isService = row.itemType === "SERVICE";
      const typeLabel = isService ? "" : row.itemType === "FOCUS" ? "关注点" : "评估点";
      const scopeCode = isService ? row.scopeCode || "ALL" : "关注点整体";
      const evidenceFilled = (entry.evidenceLevel && entry.evidenceLevel !== "E0") || Boolean(text(entry.evidenceSummary).trim());
      const notApplicable = row.status === "not_applicable" || entry.isApplicable === false;
      const currentLabel = notApplicable ? "N/A" : `${row.currentLevel} ${row.currentIndex ?? ""}`;
      const targetLabel = notApplicable ? "N/A" : `${row.targetLevel} ${row.targetIndex ?? ""}`;
      const statusLabel = row.status === "scored" ? "已完成" : row.status === "not_applicable" ? "不适用" : row.status === "incomplete" || row.status === "not_scored" ? "未完成" : row.isComplete ? "已完成" : "未完成";
      const statusToneClass = statusLabel === "已完成" ? "is-good" : statusLabel === "不适用" ? "is-muted" : "is-warn";
      return `<tr><td><strong>${escapeHtml(focus.code || "")} ${escapeHtml(focus.name || "关注点")}</strong><span>${escapeHtml(row.serviceCode || "")} ${escapeHtml(row.serviceName || "关注点评估点")}</span></td><td>${typeLabel ? `<span class="maturity-v1-row-status is-muted">${escapeHtml(typeLabel)}</span>` : ""}<small>${escapeHtml(scopeCode)}</small></td><td>${notApplicable ? "— / — / — / —" : DIMENSIONS.map(([key]) => row.dimensionResults?.[key] ?? "-").join(" / ")}</td><td>${escapeHtml(currentLabel)}</td><td>${escapeHtml(targetLabel)}</td><td>${notApplicable || row.targetAchievementRate == null ? "-" : `${Number(row.targetAchievementRate).toFixed(0)}%`}</td><td><span class="maturity-v1-row-status ${evidenceFilled ? "is-good" : "is-muted"}">${evidenceFilled ? "已填报" : "未填报"}</span></td><td><span class="maturity-v1-row-status ${statusToneClass}">${statusLabel}</span></td></tr>`;
    }).join("")}</tbody></table></div></details>`;
  }

  function renderGapTable(rows, limit) {
    const visible = list(rows).slice(0, limit);
    if (!visible.length) return `<div class="maturity-v1-empty-inline">当前没有可计算的成熟度差距。</div>`;
    return `<div class="maturity-v1-table-wrap"><table class="maturity-v1-table maturity-v1-gap-table"><thead><tr><th>优先级</th><th>能力</th><th>当前</th><th>目标</th><th>差距</th><th>优先级分数</th><th>建议方向</th></tr></thead><tbody>${visible.map((item) => `<tr><td><span class="maturity-v1-priority is-${item.priority === "高" ? "high" : item.priority === "中" ? "medium" : "low"}">${escapeHtml(item.priority)}</span></td><td><span class="maturity-v1-code">${escapeHtml(item.capabilityCode)}</span><strong>${escapeHtml(item.capabilityName)}</strong></td><td>${escapeHtml(item.currentLevel)}</td><td>${escapeHtml(item.targetLevel)}</td><td>${item.gapIndex}</td><td>${item.priorityScore}</td><td><span>${list(item.recommendations).slice(0, 2).map((row) => escapeHtml(row.type)).join(" / ")}</span><small>${list(item.relatedServices).slice(0, 2).map(escapeHtml).join("；") || "需人工确认建设措施"}</small></td></tr>`).join("")}</tbody></table></div>`;
  }

  function reportNarrativeSections() {
    return [
      { key: "executiveSummary", index: "一", label: "评估概况", helper: "请概述本次评估背景、范围、方法与结论要点（建议 3—6 行）。", placeholder: "填写评估背景、范围、方法、总体成熟度及对业务的影响。" },
      { key: "keyFindings", index: "二", label: "关键发现", helper: "请基于结果数据补充关键发现与差距洞察（建议 3—6 条要点）。", placeholder: "填写关键优势、主要短板、形成原因及重要约束。" },
      { key: "managementRecommendations", index: "三", label: "提升建议", helper: "请提出针对性的改进方向与优先建议（建议 3—6 条要点）。", placeholder: "填写改进方向、建议优先级、责任主体和资源安排。" },
      { key: "nextSteps", index: "四", label: "下一步计划", helper: "请明确后续行动计划、里程碑与责任人（建议 3—6 条要点）。", placeholder: "填写近期行动、里程碑、责任人与复评安排。" },
    ];
  }

  function renderReportNavigation(detail) {
    const report = detail?.report;
    const exportReady = reportExportReady(report) && !detail.reportNarrativeDirty;
    const previouslyGenerated = reportPreviouslyGenerated(detail);
    const automaticSections = [
      ["report-overall", "总体结果"],
      ["report-capability-radar", "全能力分组雷达"],
      ["report-dimension-radar", "四维成熟度雷达"],
      ["report-category-coverage", "能力类别评分"],
      ["report-l2-results", "L2 能力表"],
      ["report-overall-top10", "总体优先级 Top 10"],
      ["report-dimension-top10", "四维优先改进 Top 10"],
      ["report-result-analysis", "成熟度与证据分布"],
      ["report-internal-detail", "评分明细附录"],
    ];
    return `<aside class="maturity-v37-report-nav" aria-label="评估报告章节导航">
      <header><span>报告结构</span><h2>报告章节导航</h2></header>
      <nav aria-label="人工填写章节">${reportNarrativeSections().map((section) => `<button type="button" data-maturity-action="scroll-report-section" data-report-section-target="report-${escapeHtml(section.key)}"><b>${section.index}</b><span>${escapeHtml(section.label)}</span></button>`).join("")}</nav>
      <section><header><strong>结果章节自动同步</strong><span title="评估结果更新后，重新生成报告即可同步全部统计。">说明</span></header><p>以下结果章节均直接使用评估结果数据；重新生成后导出文件会同步更新。</p><div>${automaticSections.map(([id, label]) => `<button type="button" data-maturity-action="scroll-report-section" data-report-section-target="${id}"><em>同步</em><span>${escapeHtml(label)}</span></button>`).join("")}</div></section>
      <footer class="${detail.reportNarrativeDirty || (previouslyGenerated && !exportReady) ? "is-dirty" : exportReady ? "is-synced" : ""}"><strong>${detail.reportNarrativeDirty ? "汇报内容待更新" : exportReady ? "结果与报告已同步" : previouslyGenerated ? "评估报告需要更新" : "尚未生成评估报告"}</strong><span>${exportReady ? "可导出 HTML 或 Markdown" : previouslyGenerated ? "当前结果尚未同步到导出文件" : "完成编辑后首次生成评估报告"}</span></footer>
    </aside>`;
  }

  function renderReportOverall(detail) {
    const summary = summaryOf(detail);
    const applicable = Number(summary.applicableItemCount || 0);
    const excluded = Number(summary.notApplicableCount || 0);
    const completed = Number(summary.scoredItemCount || Math.max(0, applicable - Number(summary.notScoredCount || 0)));
    const currentLevel = LEVELS.includes(summary.currentLevel) ? summary.currentLevel : "—";
    const targetLevel = LEVELS.includes(summary.targetLevel) ? summary.targetLevel : "—";
    const currentIndex = Number.isFinite(Number(summary.currentIndex)) ? Number(summary.currentIndex).toFixed(2) : "—";
    const targetIndex = Number.isFinite(Number(summary.targetIndex)) ? Number(summary.targetIndex).toFixed(2) : "—";
    const categoryRows = list(detail?.result?.categoryResults).slice(0, 3);
    return `<section id="report-overall" class="maturity-v37-report-overall" data-report-section="report-overall" aria-labelledby="maturityReportOverallTitle">
      <header><i aria-hidden="true"></i><h2 id="maturityReportOverallTitle">总体结果（关键结论）</h2></header>
      <div class="maturity-v37-report-metrics">
        <article><span>当前成熟度</span><strong>${escapeHtml(currentLevel)}${LEVEL_NAMES[currentLevel] ? ` <small>${escapeHtml(LEVEL_NAMES[currentLevel])}</small>` : ""}</strong><small>成熟度指数 ${escapeHtml(currentIndex)} / 5.00</small></article>
        <article><span>目标成熟度</span><strong>${escapeHtml(targetLevel)}</strong><small>目标指数 ${escapeHtml(targetIndex)} / 5.00</small></article>
        <article><span>适用性</span><strong>${applicable} / ${applicable + excluded || "—"}</strong><small>适用评估点 / 全部评估点</small></article>
        <article><span>评估进度</span><strong>${completed} / ${applicable || "—"}</strong><small>已完成 / 适用评估点</small></article>
      </div>
      <div class="maturity-v37-report-categories"><span>能力类别评分</span>${categoryRows.map((row) => `<article data-radar-group="${escapeHtml(row.code)}"><i></i><div><strong>${escapeHtml(row.code || compactChineseName(row.name))} ${escapeHtml(compactChineseName(row.name))}</strong><span><b>${row.currentIndex == null ? "—" : Number(row.currentIndex).toFixed(2)}</b> / 目标 ${row.targetIndex == null ? "—" : Number(row.targetIndex).toFixed(2)}</span></div></article>`).join("")}</div>
    </section>`;
  }

  function renderReportCategoryCoverage(detail) {
    const groups = capabilityRadarGroups(detail);
    const scoredCount = groups.flatMap((group) => group.rows).filter((row) => row.currentIndex != null).length;
    const totalCount = groups.reduce((sum, group) => sum + group.rows.length, 0);
    return `<section id="report-category-coverage" class="maturity-v37-report-panel maturity-v37-report-coverage" data-report-section="report-category-coverage">
      <header><h3>L2 评估覆盖与差距</h3><span>按能力类别</span></header><p><strong>${scoredCount} / ${totalCount || "—"}</strong> 已评分的 L2 能力</p>
      <div>${groups.map((group) => { const belowTarget = group.rows.filter((row) => Number(row.gapIndex) > 0).length; return `<article data-radar-group="${escapeHtml(group.code)}"><strong>${escapeHtml(group.code)} ${escapeHtml(group.name)}</strong><b>${group.rows.length}<small> 个 L2 能力</small></b><span>低于目标 ${belowTarget}</span></article>`; }).join("")}</div>
    </section>`;
  }

  function renderReportPriorityTable(detail) {
    const rows = list(detail?.result?.gapItems).slice(0, 5);
    return `<section class="maturity-v37-report-panel maturity-v37-report-priority" aria-labelledby="maturityReportPriorityTitle"><header><h3 id="maturityReportPriorityTitle">总体优先级差距 Top 5</h3><span>优先级与分数</span></header><div class="maturity-v1-table-wrap"><table><thead><tr><th>排名</th><th>能力编号</th><th>能力名称</th><th>当前</th><th>目标</th><th>差距</th><th>优先级得分</th></tr></thead><tbody>${rows.length ? rows.map((row, index) => `<tr><td>${index + 1}</td><td><strong>${escapeHtml(row.capabilityCode)}</strong></td><td>${escapeHtml(row.capabilityName)}</td><td>${escapeHtml(row.currentLevel || "—")}</td><td>${escapeHtml(row.targetLevel || "—")}</td><td>${row.gapIndex == null ? "—" : Number(row.gapIndex).toFixed(2)}</td><td><span class="maturity-v37-priority-score"><i style="width:${percent(Number(row.priorityScore || 0))}%"></i></span><b>${row.priorityScore == null ? "—" : Number(row.priorityScore).toFixed(1)}</b></td></tr>`).join("") : `<tr><td colspan="7">当前没有已计算差距。</td></tr>`}</tbody></table></div></section>`;
  }

  function renderReportNarrative(detail, section, narrative) {
    const editing = model.reportEditingSection === section.key;
    const value = text(narrative[section.key]);
    return `<section id="report-${escapeHtml(section.key)}" class="maturity-v37-report-narrative ${editing ? "is-editing" : ""}" data-report-section="report-${escapeHtml(section.key)}">
      <header><h3>${section.index}、${escapeHtml(section.label)}</h3><button type="button" data-maturity-action="${editing ? "finish-report-section" : "edit-report-section"}" data-report-field="${escapeHtml(section.key)}">${editing ? "完成" : "编辑"}</button></header>
      ${editing ? `<textarea rows="5" data-maturity-report-field="${escapeHtml(section.key)}" placeholder="${escapeHtml(section.placeholder)}"${model.reportGenerating ? " disabled" : ""}>${escapeHtml(value)}</textarea><p>内容自动保存在当前项目；重新生成报告后同步到 HTML 与 Markdown。</p>` : `<p class="${value.trim() ? "has-content" : ""}">${value.trim() ? escapeHtml(value) : escapeHtml(section.helper)}</p>`}
    </section>`;
  }

  function renderReportResultAppendix(detail) {
    const groups = capabilityRadarGroups(detail);
    return `<section class="maturity-v37-report-appendix" aria-labelledby="maturityReportAppendixTitle">
      <header><span>完整自动同步结果</span><h2 id="maturityReportAppendixTitle">评估结果与数据附录</h2><p>以下章节与“评估结果”使用同一份结果对象，不在报告页面重新计算统计口径。</p></header>
      <div id="report-result-analysis" data-report-section="report-result-analysis">${renderCollapsibleResultSection({ className: "maturity-v37-report-analysis", eyebrow: "分层统计", title: "T / G / M、L1 与结果评价", meta: "成熟度与证据分布", body: renderRadarAnalysis(detail, groups), open: false })}</div>
      <div id="report-l2-results" data-report-section="report-l2-results">${renderCollapsibleResultSection({ className: "maturity-v37-report-l2", eyebrow: "完整数据", title: "L2 能力分数清单", meta: `${list(detail?.result?.capabilityResults).length} 项 L2`, body: renderCapabilityHeatTable(detail), open: false })}</div>
      <div id="report-overall-top10" data-report-section="report-overall-top10">${renderCollapsibleResultSection({ className: "maturity-v37-report-top10", eyebrow: "能力排行", title: "总体领先与改进优先 Top 10", meta: "按评分排序", body: renderOverallCapabilityTop10(detail), open: false })}</div>
      <div id="report-dimension-top10" data-report-section="report-dimension-top10">${renderDimensionPriorityTop10(detail, { open: false })}</div>
      <div id="report-improvement-roadmap" data-report-section="report-improvement-roadmap">${renderImprovementRoadmap(detail, { open: false })}</div>
      <div id="report-internal-detail" data-report-section="report-internal-detail">${renderInternalAssessmentDetails(detail, false)}</div>
    </section>`;
  }

  function reportV2Conclusions(detail) {
    return { ...defaultReportV2Conclusions(), ...(detail?.reportV2Conclusions || {}) };
  }

  function reportV2Facts(detail) {
    const summary = summaryOf(detail);
    const capabilityRows = list(detail?.result?.capabilityResults);
    const scoredCapabilities = capabilityRows.filter((row) => row.currentIndex != null);
    const belowTarget = capabilityRows.filter((row) => row.currentIndex != null && Number(row.gapIndex || 0) > 0);
    const topGaps = list(detail?.result?.gapItems).slice(0, 5);
    const roadmap = improvementRoadmapRows(detail);
    const dimensions = dimensionProfile(summary.dimensionResults || {});
    const currentIndex = Number.isFinite(Number(summary.currentIndex)) ? Number(summary.currentIndex).toFixed(2) : "—";
    const targetIndex = Number.isFinite(Number(summary.targetIndex)) ? Number(summary.targetIndex).toFixed(2) : "—";
    const gapIndex = Number.isFinite(Number(summary.gapIndex)) ? Number(summary.gapIndex).toFixed(2) : Number.isFinite(Number(summary.targetIndex)) && Number.isFinite(Number(summary.currentIndex)) ? (Number(summary.targetIndex) - Number(summary.currentIndex)).toFixed(2) : "—";
    const evidenceCoverage = Number.isFinite(Number(summary.evidenceCoverage)) ? `${Number(summary.evidenceCoverage).toFixed(1)}%` : "—";
    const topGapNames = topGaps.map((row) => `${row.capabilityCode || ""} ${row.capabilityName || ""}`.trim()).filter(Boolean);
    return {
      summary,
      capabilityRows,
      scoredCapabilities,
      belowTarget,
      topGaps,
      roadmap,
      dimensions,
      currentIndex,
      targetIndex,
      gapIndex,
      evidenceCoverage,
      topGapNames,
      missingOwnerCount: roadmap.filter((row) => !text(row.owner).trim()).length,
      missingResourceCount: roadmap.filter((row) => !text(row.resources).trim()).length,
      pendingRoadmapCount: roadmap.filter((row) => row.status === "待规划").length,
    };
  }

  function reportV2Evidence(fieldId, facts) {
    const dimensionText = facts.dimensions.map((row) => `${row.label} ${row.value == null ? "—" : row.value.toFixed(2)}`).join("；");
    const topGapText = facts.topGapNames.length ? `改进优先级前五项：${facts.topGapNames.join("、")}` : "暂无改进优先级排名";
    const maturityText = `当前 ${facts.summary.currentLevel || "—"} / ${facts.currentIndex}；目标 ${facts.summary.targetLevel || "—"} / ${facts.targetIndex}；差距 ${facts.gapIndex}`;
    const coverageText = `${facts.scoredCapabilities.length}/${facts.capabilityRows.length || "—"} 项 L2 已评分，${facts.belowTarget.length} 项低于目标；证据覆盖 ${facts.evidenceCoverage}`;
    const roadmapText = `Top ${facts.roadmap.length} 行动项中：负责人待补 ${facts.missingOwnerCount} 项，资源待补 ${facts.missingResourceCount} 项，待规划 ${facts.pendingRoadmapCount} 项`;
    const evidenceByField = {
      diagnosticInterpretation: `${coverageText}；${topGapText}`,
      diagnosticManagementImplication: `${dimensionText}；总体目标 ${facts.targetIndex}`,
      executiveSummary: `${maturityText}；${facts.belowTarget.length}/${facts.capabilityRows.length || "—"} 项 L2 低于目标`,
      keyFindings: `${dimensionText}；证据覆盖 ${facts.evidenceCoverage}`,
      managementRecommendations: topGapText,
      nextSteps: roadmapText,
      executionRiskConclusion: roadmapText,
      executiveConclusionTitle: `${maturityText}；低于目标 L2 ${facts.belowTarget.length} 项`,
      executiveCurrentState: maturityText,
      executiveJudgement: `${coverageText}；${dimensionText}`,
      executiveDecisionRecommendation: `${topGapText}；${roadmapText}`,
      executiveMeetingDecision: `${maturityText}；当前行动登记册 ${facts.roadmap.length} 项`,
      decisionResponsibility: `${topGapText}；负责人待补 ${facts.missingOwnerCount} 项`,
      decisionResources: `资源投入待补 ${facts.missingResourceCount} 项；${topGapText}`,
      decisionCadence: `待规划行动 ${facts.pendingRoadmapCount} 项；评估完成度 ${Number(facts.summary.completionRate || 0).toFixed(0)}%`,
    };
    return evidenceByField[fieldId] || maturityText;
  }

  function reportV2Progress(detail) {
    const conclusions = reportV2Conclusions(detail);
    const filled = REPORT_V2_FIELDS.filter((field) => text(conclusions[field.id]).trim()).length;
    return { conclusions, filled, total: REPORT_V2_FIELDS.length, percent: REPORT_V2_FIELDS.length ? (filled / REPORT_V2_FIELDS.length) * 100 : 0 };
  }

  function renderReportV2StageNavigation(detail, progress) {
    return `<aside class="maturity-v38-stage-nav" aria-label="评估报告 V2 编制阶段">
      <header><span>编制顺序</span><h2>从数据到管理决议</h2></header>
      <nav>${REPORT_V2_STAGES.map((stage) => { const fields = REPORT_V2_FIELDS.filter((field) => field.stage === stage.id); const filled = fields.filter((field) => text(progress.conclusions[field.id]).trim()).length; return `<button class="${model.reportV2Stage === stage.id ? "is-active" : ""}" type="button" data-maturity-action="select-report-v2-stage" data-report-v2-stage="${stage.id}"><b>${stage.index}</b><span><strong>${escapeHtml(stage.label)}</strong><small>${escapeHtml(stage.note)}</small></span><em data-report-v2-stage-count="${stage.id}">${filled}/${fields.length}</em></button>`; }).join("")}</nav>
      <footer><strong data-report-v2-state>${progress.filled === progress.total ? "内容已齐，可提交复核" : `尚缺 ${progress.total - progress.filled} 项人工结论`}</strong><span>当前为独立 V2 草稿，不影响原评估报告。</span></footer>
    </aside>`;
  }

  function renderReportV2AuthoringRow(field, conclusions, facts) {
    const value = text(conclusions[field.id]);
    return `<article class="maturity-v38-authoring-row" data-report-v2-field-row="${escapeHtml(field.id)}">
      <div class="maturity-v38-system-evidence"><span>系统依据</span><p>${escapeHtml(reportV2Evidence(field.id, facts))}</p></div>
      <div class="maturity-v38-writing-guide"><span>填写参考</span><strong>${escapeHtml(field.label)}</strong><p>${escapeHtml(field.question)}</p><small>建议结构：${escapeHtml(field.structure)}</small></div>
      <label class="maturity-v38-manual-input"><span>人工填写 <small>必填 · ${field.maxLength} 字以内</small></span><textarea rows="${field.singleLine ? 2 : 5}" maxlength="${field.maxLength}" data-maturity-report-v2-field="${escapeHtml(field.id)}" data-report-input="${escapeHtml(field.id)}" data-stage="${field.stage}" aria-label="${escapeHtml(field.label)}" aria-required="true" placeholder="请填写${escapeHtml(field.label)}">${escapeHtml(value)}</textarea><em><b data-report-v2-field-count="${escapeHtml(field.id)}">${value.trim().length}</b> / ${field.maxLength}</em></label>
    </article>`;
  }

  function renderReportV2Authoring(detail, progress, facts) {
    const stage = REPORT_V2_STAGES.find((item) => item.id === model.reportV2Stage) || REPORT_V2_STAGES[0];
    const fields = REPORT_V2_FIELDS.filter((field) => field.stage === stage.id);
    const filled = fields.filter((field) => text(progress.conclusions[field.id]).trim()).length;
    return `<section class="maturity-v38-authoring" data-report-authoring="sapd-maturity-report-v2">
      <header><div><span>阶段 ${stage.index}</span><h2>${escapeHtml(stage.label)}</h2><p>${escapeHtml(stage.note)}</p></div><strong>${filled} / ${fields.length} 已填写</strong></header>
      <div class="maturity-v38-authoring-columns" aria-hidden="true"><span>系统依据</span><span>填写问题与表达结构</span><span>人工填写内容</span></div>
      <div class="maturity-v38-authoring-rows">${fields.map((field) => renderReportV2AuthoringRow(field, progress.conclusions, facts)).join("")}</div>
    </section>`;
  }

  function renderReportV2PreviewField(fieldId, conclusions) {
    const field = REPORT_V2_FIELDS.find((item) => item.id === fieldId);
    if (!field) return "";
    const value = text(conclusions[fieldId]);
    return `<article class="maturity-v38-preview-field ${value.trim() ? "has-content" : "is-empty"}"><header><span>人工结论</span><strong>${escapeHtml(field.label)}</strong></header><div role="textbox" contenteditable="true" aria-label="${escapeHtml(field.label)}" aria-required="true" data-maturity-report-v2-preview-field="${escapeHtml(field.id)}" data-report-field="${escapeHtml(field.id)}" data-max-length="${field.maxLength}" data-placeholder="待人工填写：${escapeHtml(field.label)}">${escapeHtml(value)}</div></article>`;
  }

  function renderReportV2PreviewSection(title, index, fieldIds, conclusions) {
    return `<section class="maturity-v38-preview-section" data-report-section="report-v2-${escapeHtml(index)}"><header><span>${escapeHtml(index)}</span><div><h3>${escapeHtml(title)}</h3><p>人工结论与上方编制工作台实时同步</p></div></header><div>${fieldIds.map((fieldId) => renderReportV2PreviewField(fieldId, conclusions)).join("")}</div></section>`;
  }

  function renderReportV2FormalPreview(detail, progress) {
    const summary = summaryOf(detail);
    const capabilityAxes = capabilityRadarGroupsForRadar(detail).flatMap((group) => group.rows);
    return `<section id="maturityReportV2Preview" class="maturity-v38-formal-preview" data-report-model="sapd-maturity-report-v2-preview">
      <header class="maturity-v38-preview-masthead"><div><span>FORMAL REPORT PREVIEW</span><h2>${escapeHtml(detail.project.name)} 评估报告 V2</h2><p>${escapeHtml(detail.project.organization)} · ${escapeHtml(displayTemplateName(detail))} · 当前计算结果</p></div><strong>${progress.filled}/${progress.total} 人工结论</strong></header>
      ${renderReportV2PreviewSection("管理层摘要与会议决议", "P1", ["executiveConclusionTitle", "executiveCurrentState", "executiveJudgement", "executiveDecisionRecommendation", "executiveMeetingDecision", "decisionResponsibility", "decisionResources", "decisionCadence"], progress.conclusions)}
      ${renderReportOverall(detail)}
      <div class="maturity-v38-preview-dashboard">
        <section class="maturity-v37-report-panel maturity-v37-report-capability-radar" data-report-section="report-v2-capability-radar"><header><h3>L2 能力成熟度雷达（${capabilityAxes.length} 项适用能力）</h3><div><span class="is-current"><i></i>当前成熟度</span><span class="is-target"><i></i>目标成熟度</span></div></header>${capabilityAxes.length >= 3 ? `<canvas width="760" height="350" data-maturity-capability-radar data-radar-height="460" data-radar-min-width="420" aria-label="评估报告 V2 全能力成熟度雷达图"></canvas>` : `<div class="maturity-v1-empty-inline">有效 L2 能力少于 3 个，保留精确结果列表，不生成可能误导的雷达形状。</div>`}</section>
        <section class="maturity-v37-report-panel maturity-v37-report-dimension-radar" data-report-section="report-v2-dimension-radar"><header><h3>四维成熟度雷达</h3><span>当前状态 / 目标状态</span></header><canvas width="460" height="300" data-maturity-result-radar data-radar-height="300" data-radar-radius="108" aria-label="评估报告 V2 当前与目标四维成熟度雷达图"></canvas><dl>${dimensionProfile(summary.dimensionResults || {}).map((item) => { const target = Number(summary.targetDimensionResults?.[item.key]); return `<div><dt>${escapeHtml(item.label)}</dt><dd>${item.value == null ? "—" : item.value.toFixed(2)} / ${Number.isFinite(target) ? target.toFixed(2) : "—"}</dd></div>`; }).join("")}</dl></section>
        ${renderReportCategoryCoverage(detail)}
      </div>
      ${renderReportV2PreviewSection("差距诊断", "P2", ["diagnosticInterpretation", "diagnosticManagementImplication"], progress.conclusions)}
      ${renderReportPriorityTable(detail)}
      ${renderReportV2PreviewSection("管理研判与行动计划", "P3", ["executiveSummary", "keyFindings", "managementRecommendations", "nextSteps", "executionRiskConclusion"], progress.conclusions)}
      ${renderReportResultAppendix(detail)}
      <footer class="maturity-v37-report-note"><strong>V2 草稿说明</strong><span>系统图表与统计均来自当前评估结果；人工结论未完成或未确认时，不作为正式发布报告。</span><small>原评估报告页面与原导出逻辑未改动</small></footer>
    </section>`;
  }

  function renderReportV2Tab(detail) {
    if (!detail?.result?.ok) return `<section class="maturity-v1-empty"><h3>评估报告 V2 尚不可用</h3><p>请先完成评分计算，再进入报告编制工作台。</p><button class="maturity-v1-button is-primary" type="button" data-maturity-action="calculate">开始计算</button></section>`;
    if (!formalAssessmentReady(detail)) return renderFormalAssessmentBlocked("评估报告 V2 尚不可用");
    detail.reportV2Conclusions = reportV2Conclusions(detail);
    const progress = reportV2Progress(detail);
    const facts = reportV2Facts(detail);
    return `<div class="maturity-v38-report-v2" data-maturity-report-v2>
      <section class="maturity-v38-authoring-summary"><header><div><span>评估报告 V2</span><h2>报告编制工作台</h2><p>研判稿单独保存。以下文字不会代填客户报告，也不进入 HTML 或 Markdown 导出。</p></div><div><strong><b data-report-v2-filled>${progress.filled}</b> / <span data-report-v2-total>${progress.total}</span></strong><small>必填人工结论</small></div></header><i role="progressbar" aria-label="人工结论完成度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress.percent.toFixed(0)}"><b data-report-v2-progress style="width:${progress.percent}%"></b></i><div class="maturity-v38-facts"><article><span>当前成熟度</span><strong>${escapeHtml(facts.summary.currentLevel || "—")} / ${facts.currentIndex}</strong></article><article><span>目标成熟度</span><strong>${escapeHtml(facts.summary.targetLevel || "—")} / ${facts.targetIndex}</strong></article><article><span>低于目标 L2</span><strong>${facts.belowTarget.length} / ${facts.capabilityRows.length || "—"}</strong></article><article><span>证据覆盖</span><strong>${facts.evidenceCoverage}</strong></article><article><span>行动准备</span><strong>${facts.roadmap.length - facts.pendingRoadmapCount} / ${facts.roadmap.length || "—"}</strong></article></div></section>
      <div class="maturity-v38-authoring-layout">${renderReportV2StageNavigation(detail, progress)}${renderReportV2Authoring(detail, progress, facts)}</div>
      ${renderReportV2FormalPreview(detail, progress)}
    </div>`;
  }

  function renderReportTab(detail) {
    const report = detail.report;
    const reportDetail = reportSurfaceDetail(detail);
    const summary = summaryOf(reportDetail);
    const reportCapabilityGroups = reportCapabilityRadarGroups(reportDetail) || capabilityRadarGroupsForRadar(reportDetail);
    const reportCapabilityAxes = reportCapabilityGroups.flatMap((group) => group.rows);
    const narrative = { ...defaultReportNarrative(), ...(detail.reportNarrative || {}) };
    if (!detail?.result?.ok) return `<section class="maturity-v1-empty"><h3>评估报告尚不可用</h3><p>请先完成评分计算，再进入报告编制。</p><button class="maturity-v1-button is-primary" type="button" data-maturity-action="calculate">开始计算</button></section>`;
    if (!formalAssessmentReady(detail)) return renderFormalAssessmentBlocked("评估报告尚不可用");
    return `
      <div class="maturity-v37-report-shell" data-maturity-report-ready="true">
        ${renderReportNavigation(detail)}
        <main class="maturity-v37-report-document">
          ${renderReportOverall(reportDetail)}
          <div class="maturity-v37-report-dashboard">
            <section id="report-capability-radar" class="maturity-v37-report-panel maturity-v37-report-capability-radar" data-report-section="report-capability-radar"><header><h3>全能力分组雷达（${reportCapabilityAxes.length} 项适用 L2 能力）</h3><div><span class="is-current"><i></i>当前成熟度</span><span class="is-target"><i></i>目标成熟度</span></div></header>${reportCapabilityAxes.length >= 3 ? `<canvas width="760" height="350" data-maturity-capability-radar data-radar-height="460" data-radar-min-width="420" aria-label="全能力分组成熟度雷达图"></canvas>` : `<div class="maturity-v1-empty-inline">有效 L2 能力少于 3 个，保留精确结果列表，不生成可能误导的雷达形状。</div>`}</section>
            <section id="report-dimension-radar" class="maturity-v37-report-panel maturity-v37-report-dimension-radar" data-report-section="report-dimension-radar"><header><h3>四维成熟度雷达</h3><span>当前状态 / 目标状态</span></header><canvas width="460" height="300" data-maturity-result-radar data-radar-height="300" data-radar-radius="108" aria-label="组织、流程、工具、数据当前与目标四维成熟度雷达图"></canvas><dl>${dimensionProfile(summary.dimensionResults || {}).map((item) => { const target = Number(summary.targetDimensionResults?.[item.key]); return `<div><dt>${escapeHtml(item.label)}</dt><dd>${item.value == null ? "—" : item.value.toFixed(2)} / ${Number.isFinite(target) ? target.toFixed(2) : "—"}</dd></div>`; }).join("")}</dl></section>
            ${renderReportCategoryCoverage(reportDetail)}
            <div class="maturity-v37-report-narratives">${reportNarrativeSections().map((section) => renderReportNarrative(detail, section, narrative)).join("")}</div>
            ${renderReportPriorityTable(reportDetail)}
          </div>
          ${renderReportResultAppendix(reportDetail)}
          <footer class="maturity-v37-report-note"><strong>说明</strong><span>本报告由 SAPD 成熟度评估结果自动生成；结果数据保留生成时点的有效版本，人工章节用于管理汇报与决策参考。</span>${report ? `<small>${report.formal ? "正式评估报告" : "草稿报告"} · ${escapeHtml(report.generatedAt || "")}</small>` : `<small>尚未生成导出文件</small>`}</footer>
        </main>
      </div>
    `;
  }

  function activeControlLocator() {
    const element = document.activeElement;
    if (!element || !model.root?.contains(element)) return "";
    const attributes = [
      "id", "data-maturity-action", "data-project-id", "data-template-id",
      "data-list-view", "data-home-view", "data-template-view", "data-maturity-page-size",
      "data-page-target", "data-page", "data-search-step", "data-object-type", "data-object-id",
      "data-maturity-list-search", "data-maturity-score-search", "data-maturity-project-search",
      "data-maturity-tab", "data-maturity-report-mode", "data-maturity-report-field",
      "data-maturity-report-v2-field", "data-maturity-roadmap-field", "data-project-info-field", "data-create-field",
      "data-category-id", "data-capability-id", "data-score-level", "data-score-mode", "data-score-text",
      "data-score-dimension-note", "data-score-target-dimension-note", "data-maturity-l2-dimension-note",
      "data-score-review-dimension", "data-score-target-dimension",
      "data-score-item-id",
      "data-element",
      "data-score-dimension",
      "data-score-field",
      "data-score-applicability",
      "data-focus-id",
      "data-focus-score-dimension",
      "data-focus-score-field",
      "data-focus-applicability",
      "data-focus-applicability-toggle",
      "data-focus-na-reason",
      "data-hierarchy-level",
      "data-hierarchy-id",
    ];
    const parts = attributes
      .filter((name) => element.hasAttribute(name))
      .map((name) => `[${name}="${window.CSS?.escape?.(element.getAttribute(name)) || element.getAttribute(name)}"]`)
      .join("");
    const group = element.closest("[data-maturity-review-group]")?.dataset.maturityReviewGroup;
    const scope = group ? `[data-maturity-review-group="${CSS.escape(group)}"] ` : "";
    return parts ? `${scope}${element.localName}${parts}` : "";
  }

  // These scroll owners live below the replaced root. Reviews can show
  // the same assessment point under more than one independently folded group.
  const localPanes = [
    ".maturity-v1-project-layout > .maturity-v1-table-wrap", ".maturity-v24-template-table",
    ".maturity-v12-score-dimensions", ".maturity-v4-service-tabs", ".maturity-v35-roadmap-scroll",
    ".maturity-v40-directory-tree", ".maturity-v40-inspector-fields", ".maturity-v1-modal-body",
  ];

  function captureRenderPosition() {
    const owners = [];
    let node = model.root;
    while (node instanceof HTMLElement) {
      owners.push({ node, top: node.scrollTop, left: node.scrollLeft });
      node = node.parentElement;
    }
    const table = model.root?.querySelector(".maturity-v1-score-table-scroll");
    const homePage = model.root?.querySelector(".maturity-v1-list-page");
    const projectPage = model.root?.querySelector(".maturity-v1-project-page");
    const directoryTree = model.root?.querySelector(".maturity-v4-directory-tree");
    const scorePanels = [...(model.root?.querySelectorAll(".maturity-v3-focus-list > div, .maturity-v3-score-form") || [])].map((panel, index) => ({ index, top: panel.scrollTop, left: panel.scrollLeft }));
    return {
      owners,
      pageX: window.scrollX,
      pageY: window.scrollY,
      tableTop: table?.scrollTop || 0,
      tableLeft: table?.scrollLeft || 0,
      homeTop: homePage?.scrollTop || 0,
      homeLeft: homePage?.scrollLeft || 0,
      projectTop: projectPage?.scrollTop || 0,
      projectLeft: projectPage?.scrollLeft || 0,
      directoryTop: directoryTree?.scrollTop || 0,
      directoryLeft: directoryTree?.scrollLeft || 0,
      scorePanels,
      controlLocator: activeControlLocator(),
      control: document.activeElement,
      panes: localPanes.flatMap(selector => {
        const pane = model.root.querySelector(selector);
        return pane ? [{ selector, top: pane.scrollTop, left: pane.scrollLeft }] : [];
      }),
      groups: [...model.root.querySelectorAll("[data-maturity-review-group]")].map(group => {
        const pane = group.querySelector(".maturity-v17-review-table");
        return { key: group.dataset.maturityReviewGroup, open: group.open, top: pane?.scrollTop, left: pane?.scrollLeft };
      }),
    };
  }

  function restoreRenderPosition(state) {
    if (!state) return;
    // Restore once, before paint. Deferred replays used to undo the next
    // keyboard action or a deliberate scroll after a different render.
    const root = model.root;
    if (!root) return;
    const controls = state.controlLocator ? root.querySelectorAll(state.controlLocator) : [];
    const control = controls.length === 1 ? controls[0] : null;
    if (control && state.control?.closest("details[open]")) {
      const section = control.closest("details");
      if (section) section.open = true;
    }
    for (const { key, open, top, left } of state.groups || []) {
      const group = root.querySelector(`[data-maturity-review-group="${CSS.escape(key)}"]`);
      if (!group) continue;
      group.open = open;
      const pane = group.querySelector(".maturity-v17-review-table");
      if (pane) { pane.scrollTop = top; pane.scrollLeft = left; }
    }
    for (const { selector, top, left } of state.panes || []) {
      const pane = root.querySelector(selector);
      if (pane) { pane.scrollTop = top; pane.scrollLeft = left; }
    }
    state.owners.forEach(({ node, top, left }) => {
      node.scrollTop = top;
      node.scrollLeft = left;
    });
    window.scrollTo(state.pageX, state.pageY);
    const table = model.root?.querySelector(".maturity-v1-score-table-scroll");
    if (table) {
      table.scrollTop = state.tableTop;
      table.scrollLeft = state.tableLeft;
    }
    const homePage = model.root?.querySelector(".maturity-v1-list-page");
    if (homePage) {
      homePage.scrollTop = state.homeTop;
      homePage.scrollLeft = state.homeLeft;
    }
    const projectPage = model.root?.querySelector(".maturity-v1-project-page");
    if (projectPage) {
      projectPage.scrollTop = state.projectTop;
      projectPage.scrollLeft = state.projectLeft;
    }
    const directoryTree = model.root?.querySelector(".maturity-v4-directory-tree");
    if (directoryTree) {
      directoryTree.scrollTop = state.directoryTop;
      directoryTree.scrollLeft = state.directoryLeft;
    }
    const scorePanels = [...(model.root?.querySelectorAll(".maturity-v3-focus-list > div, .maturity-v3-score-form") || [])];
    state.scorePanels?.forEach(({ index, top, left }) => {
      const panel = scorePanels[index];
      if (!panel) return;
      panel.scrollTop = top;
      panel.scrollLeft = left;
    });
    if (!control || control.disabled || control.closest("[inert]")) return;
    control.focus({ preventScroll: true });
    if (typeof state.control?.selectionStart === "number" && control.value === state.control.value) {
      control.setSelectionRange(state.control.selectionStart, state.control.selectionEnd, state.control.selectionDirection);
      control.scrollTop = state.control.scrollTop;
      control.scrollLeft = state.control.scrollLeft;
    }
  }

  function syncMaturityShellHeader(detail) {
    if (!model.root) return;
    const slot = document.getElementById("maturityShellHeaderActions");
    if (!slot) return;
    const pageTitle = document.querySelector("#appPageTitle");
    const pageDescription = document.querySelector("#appPageHeader .page-header-copy > p");
    if (pageTitle) pageTitle.textContent = detail?.project?.templateWorkspace ? displayTemplateName(detail) : detail ? detail.project.name : "SAPD 成熟度评估";
    if (pageDescription) {
      pageDescription.textContent = detail?.project?.templateWorkspace
        ? `评估模板 · 最近更新 ${detail.project.updatedAt || "-"}`
        : detail
        ? `${detail.project.organization || "客户未填写"} · ${displayTemplateName(detail)} · 最近更新 ${detail.project.updatedAt || "-"}`
        : "管理成熟度评估项目、模板、评分、结果和评估报告。";
    }
    const scoringStatus = detail && model.activeTab === "scoring" ? model.root.querySelector(".maturity-v3-page-status") || slot.querySelector(".maturity-v3-page-status") : null;
    const listPage = !detail && model.root.querySelector(".maturity-v1-list-page");
    if (listPage && model.homeView === "templates") {
      slot.replaceChildren();
      slot.hidden = true;
      return;
    }
    if (listPage && slot.querySelector("#maturityNewProjectButton")) return;
    slot.replaceChildren();
    if (listPage) {
      slot.innerHTML = `<button id="maturityNewProjectButton" class="maturity-v1-button is-primary" type="button" data-maturity-action="new-project"><span aria-hidden="true">＋</span>新建评估项目</button>`;
    } else if (!detail || detail.project.resumePending || detail.project.snapshotMissing || archivedOriginal(detail)) {
      slot.hidden = true;
      return;
    } else if (fixedOriginal(detail) && ["results", "scoring"].includes(model.activeTab)) {
      slot.innerHTML = `<span class="r3-example">只读示例</span>`;
      if (scoringStatus) slot.append(scoringStatus);
    } else if (detail.project.templateWorkspace) {
      const saved = detail.template.status === "validated";
      const back = document.querySelector(".maturity-v39-shell-back");
      if (back) {
        const label = back.querySelector("span");
        if (label) label.textContent = "模板管理";
        back.title = "返回模板管理";
        back.setAttribute("aria-label", back.title);
      }
      slot.innerHTML = `<span class="maturity-v5-shell-project-state"><span class="maturity-v1-status ${saved ? "is-good" : "is-warn"}">${saved ? "模板已保存" : "模板草稿"}</span></span>${back ? "" : '<button class="maturity-v1-button is-secondary" type="button" data-maturity-action="return-template-manager">返回模板管理</button>'}`;
    } else if (model.activeTab === "scoring") {
      if (scoringStatus) slot.append(scoringStatus);
    } else if (FORMAL_RESULT_TAB_IDS.has(model.activeTab) && !formalAssessmentReady(detail)) {
      slot.innerHTML = `<span class="maturity-v37-shell-report-state"><span class="maturity-v1-status is-warn">评估尚未正式完成</span></span><button class="maturity-v1-button is-primary" type="button" data-maturity-action="open-review-tab">前往评分检查</button>`;
    } else if (model.activeTab === "report-v2") {
      const progress = reportV2Progress(detail);
      slot.innerHTML = `<span class="maturity-v38-shell-state"><span class="maturity-v1-status ${progress.filled === progress.total ? "is-good" : "is-active"}">${progress.filled} / ${progress.total} 已填写</span></span><button class="maturity-v1-button is-secondary" type="button" data-maturity-action="scroll-report-v2-preview">查看正式报告预览</button>`;
    } else if (model.activeTab === "report") {
      const report = detail.report;
      const exportReady = reportExportReady(report) && !detail.reportNarrativeDirty;
      const updateMode = reportPreviouslyGenerated(detail);
      const readOnly = immutable(detail) || detail.project.temporaryTrial;
      const reportState = readOnly && !exportReady ? "暂无可导出的正式报告" : detail.reportNarrativeDirty ? "汇报内容待更新"
        : exportReady ? "结果与报告已同步" : updateMode ? "评估报告需要更新" : "尚未生成评估报告";
      const generateLabel = isolated() ? (model.reportGenerating ? "处理中…" : publications.has(detail) ? "核对上次出具回执" : "预览并确认正式版")
        : model.reportGenerating ? updateMode ? "更新中..." : "生成中..." : updateMode ? "更新评估报告" : "生成评估报告";
      const actionHint = isolated() ? generateLabel : updateMode ? "基于当前评估结果和汇报内容更新评估报告" : "首次生成评估报告";
      const drafts = isolated() && !readOnly ? '<button type="button" class="maturity-v1-button is-secondary" data-maturity-action="export-draft" data-format="html">导出草稿 HTML</button><button type="button" class="maturity-v1-button is-secondary" data-maturity-action="export-draft" data-format="markdown">草稿 MD</button>' : "";
      const generate = readOnly ? "" : `<button class="maturity-v1-button is-primary" type="button" data-maturity-action="generate-report" data-report-operation="${updateMode ? "update" : "create"}" aria-label="${escapeHtml(actionHint)}" title="${escapeHtml(actionHint)}" ${model.reportGenerating ? "disabled" : ""}>${escapeHtml(generateLabel)}</button>`;
      slot.innerHTML = `<span class="maturity-v37-shell-report-state"><span class="maturity-v1-status ${detail.reportNarrativeDirty || (updateMode && !exportReady) ? "is-warn" : exportReady ? "is-good" : "is-active"}">${escapeHtml(reportState)}</span></span>${drafts}${generate}<button class="maturity-v1-button is-secondary" type="button" data-maturity-action="download-report" data-format="html" ${exportReady ? "" : "disabled"}>导出 HTML</button><button class="maturity-v1-button is-secondary" type="button" data-maturity-action="download-report" data-format="markdown" ${exportReady ? "" : "disabled"}>导出 Markdown</button>`;
    } else {
      const [primaryLabel, primaryTab] = projectPrimaryAction(detail.project);
      slot.innerHTML = `<span class="maturity-v5-shell-project-state"><span class="maturity-v1-status ${statusTone(detail.project.status)}">${escapeHtml(PROJECT_STATUS_NAMES[detail.project.status] || detail.project.status)}</span>${detail.project.status === "scoring" && !readOnlyScoreLabel(detail) ? `<span class="maturity-v2-save-state" aria-live="polite">${isolatedSaveMessage(detail) || (model.calculating ? "正在保存并试算..." : detail.dirty ? "已保存草稿，等待试算" : "已自动保存")}</span>` : ""}</span><button class="maturity-v1-button is-primary" type="button" data-maturity-tab="${primaryTab}">${escapeHtml(primaryLabel)}</button>`;
    }
    if (detail && !slot.querySelector(".r3-example")) {
      const identity = fixedOriginal(detail) ? "只读示例" : detail.project.temporaryTrial ? "临时试用"
        : detail.project.status === "archived" ? "已归档 · 只读" : immutable(detail) ? "只读原件" : "";
      if (identity) slot.insertAdjacentHTML("afterbegin", `<span class="r3-example">${identity}</span>`);
    }
    if (isolated() && model.activeTab === "scoring" && fixedOriginal(detail))
      slot.insertAdjacentHTML("beforeend", '<button class="maturity-v1-button is-primary" type="button" data-maturity-action="trial">创建临时试用副本</button>');
    slot.hidden = false;
    if (!slot.dataset.maturityBound) {
      slot.addEventListener("click", handleClick);
      slot.addEventListener("change", handleChange);
      slot.addEventListener("input", handleInput);
      slot.dataset.maturityBound = "true";
    }
  }

  function syncFixedScoreContextPosition() {
    const context = model.root?.querySelector("[data-maturity-fixed-score-context]");
    const workbench = context?.closest(".maturity-v4-score-workbench");
    if (!context || !workbench) return;
    const height = Math.ceil(context.getBoundingClientRect().height || 0);
    workbench.style.setProperty("--maturity-v23-score-context-height", `${height}px`);
  }

  function render() {
    if (!model.root) return;
    closeDepartedDialog();
    clearDeleteModalInertBoundary();
    const previousScrollTop = model.root.scrollTop;
    const renderContext = `${model.route}|${model.activeTab}`;
    const preservedPosition = model.lastRenderContext === renderContext ? captureRenderPosition() : null;
    if (model.loading || !model.loaded) {
      model.root.innerHTML = renderLoading();
      return;
    }
    if (model.error) {
      model.root.innerHTML = renderError();
      return;
    }
    const detail = activeDetail();
    if (archivedOriginal(detail)) {
      model.root.innerHTML = renderOriginalRecord(detail, readArchivedOriginal(detail));
      syncMaturityShellHeader(detail);
      return;
    }
    if (isolated() && detail?.project.resumePending) {
      model.root.innerHTML = renderLegacyAssessment(detail);
      syncMaturityShellHeader(detail);
      return;
    }
    if (detail?.project.snapshotMissing) {
      model.root.innerHTML = originalRecords.has(detail) ? renderOriginalRecord(detail)
        : '<div class="maturity-v1-empty" role="alert">原评估依据缺失，记录已保留。请找回原快照。</div>';
      syncMaturityShellHeader(detail);
      return;
    }
    if (detail?.project.status === "draft") {
      if (!model.createOpen) { openCreateWizard(detail); return; }
      model.root.innerHTML = renderCreateWizard();
      return;
    }
    if (detail?.project.status === "template_configuring" && !["overview", "template"].includes(model.activeTab)) model.activeTab = "template";
    if (detail) rememberProjectTab(model.activeTab, detail.project.id);
    model.root.innerHTML = detail ? renderProject(detail) : renderProjectList();
    if (!detail && activeProjectId()) model.root.insertAdjacentHTML("afterbegin", '<p role="alert">原项目已失效，请重新选择。</p>');
    if (detail && immutable(detail)) {
      model.root.querySelectorAll('[data-maturity-action="request-score-unlock"], [data-maturity-action="edit-project-info"], [data-maturity-action="edit-report-section"], [data-maturity-action="trigger-score-import"], [data-maturity-roadmap-field], [data-maturity-report-v2-field]').forEach((el) => { el.disabled = true; });
      model.root.querySelectorAll("[data-maturity-report-v2-preview-field]").forEach((el) => el.setAttribute("contenteditable", "false"));
    }
    const deleteLayer = model.root.querySelector("[data-maturity-delete-layer], [data-maturity-template-delete-layer]");
    if (deleteLayer) applyDeleteModalInertBoundary(deleteLayer);
    bindTemplateMindmapInputSurface();
    const renderedRoot = model.root;
    const stillMounted = () => model.root === renderedRoot && detail === activeDetail();
    window.requestAnimationFrame(() => {
      if (!stillMounted()) return;
      syncMaturityShellHeader(detail);
      syncFixedScoreContextPosition();
      if (detail) drawMaturityRadar(detail);
      if (detail && model.activeTab === "template" && model.templateMindmapPendingCenter) {
        const rootSelection = templateNodeRecord(detail, "TEMPLATE", detail.template.id);
        if (positionTemplateMindmapViewport(detail, rootSelection)) model.templateMindmapPendingCenter = false;
      }
    });
    window.setTimeout(() => { if (stillMounted()) syncMaturityShellHeader(detail); }, 0);
    model.lastRenderContext = renderContext;
    restoreRenderPosition(preservedPosition);
    if (!detail) restoreHomeOrigin();
    if (!detail && model.createOpen) {
      model.root.scrollTop = previousScrollTop;
      window.setTimeout(() => {
        const modal = model.root?.querySelector(".maturity-v2-create-workspace");
        if (modal && stillMounted() && !modal.contains(document.activeElement)) (modal.querySelector("input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled)") || modal)?.focus?.();
      }, 0);
    }
  }

  async function loadWorkspace({ force = false } = {}) {
    if (model.loading) return model.loadPromise;
    if (model.loaded && !force) return model.workspace;
    model.loading = true;
    model.loaded = false;
    model.error = "";
    render();
    model.loadPromise = (async () => {
      try {
        const response = await window.sapdDataClient?.getMaturityWorkspace?.();
        const workspace = unwrap(response);
        if (!workspace || workspace.dataState !== "ready") throw new Error(workspace?.notice || "暂时无法读取成熟度评估，请稍后重试。");
        // Refreshing the list must not discard another project's editor or its receipt queue.
        const previous = model.workspace;
        const drafts = force && isolated() ? Object.values(model.details).filter(hasServerDraft) : [];
        if (drafts.length && (previous.persistence !== workspace.persistence || previous.workspaceId !== workspace.workspaceId
            || previous.storageVersion !== workspace.storageVersion)) throw new Error("工作区已切换，原输入仍保留在本页。");
        model.workspace = drafts.length ? Object.assign(previous, workspace) : workspace;
        hydrateWorkspace(workspace);
        for (const draft of drafts) model.details[draft.project.id] = draft;
        model.loaded = true;
        model.loading = false;
        model.activeTab = rememberedProjectTab(model.route);
        const detail = activeDetail();
        if (detail && FORMAL_RESULT_TAB_IDS.has(model.activeTab) && !formalAssessmentReady(detail)) model.activeTab = "review";
        render();
        if (!isolated()) scheduleHydratedWorkspaceRefresh(workspace);
        return workspace;
      } catch (error) {
        model.loading = false;
        model.loaded = true;
        model.error = error?.message || "成熟度评估加载失败。";
        render();
        return null;
      } finally {
        model.loadPromise = null;
      }
    })();
    return model.loadPromise;
  }

  async function requestMaturityCalculation({ project, template, scoreEntries }) {
    const response = await window.sapdDataClient?.calculateMaturityAssessment?.({ project, template, scoreEntries });
    const result = unwrap(response);
    if (!result?.ok) throw new Error(list(result?.validation?.errors)[0]?.message || result?.error || "评分计算失败。请先校验模板。");
    return result;
  }

  function applyCalculatedResult(detail, result) {
    detail.result = result;
    detail.resultStale = false;
    detail.dirty = false;
    detail.lastCalculatedAt = nowLabel();
    detail.lastSavedAt = detail.lastCalculatedAt;
    detail.localSaveState = "saved";
  }

  async function refreshHydratedAssessments() {
    const candidates = Object.values(model.details).filter((detail) => (
      detail?.project?.id
      && !LOCKED_ASSESSMENT_STATUSES.has(detail.project.status)
      && !immutable(detail)
      && detail.locallyStored
      && !detail.project.templateWorkspace
      && detail.project.status !== "template_configuring"
      && (detail.resultStale || detail.dirty || !detail.result?.ok)
    ));
    await Promise.all(candidates.map(async (detail) => {
      const projectId = text(detail.project.id);
      const calculationRevision = Number(detail.calculationRevision || 0);
      const storedVersion = localProjectVersions.get(projectId);
      const requestIsCurrent = () => (
        model.details[projectId] === detail && localProjectVersions.get(projectId) === storedVersion
        && calculationRevision === Number(detail.calculationRevision || 0)
      );
      try {
        const result = await requestMaturityCalculation(detail);
        if (!requestIsCurrent() || (storedVersion && !projectStorageMatches(safeStore(), projectId, storedVersion, false))) return;
        // Rebuild omitted results in memory. Only explicit edits save a
        // browser project or change its last saved timestamp.
        detail.result = result;
        detail.resultStale = false;
        detail.lastCalculatedAt = nowLabel();
        if (storedVersion) refreshDashboardProgress(detail);
      } catch (error) {
        if (!requestIsCurrent()) return;
        detail.resultStale = true;
        detail.calculationRefreshError = error?.message || "后台试算暂不可用";
      }
    }));
  }

  function scheduleHydratedWorkspaceRefresh(workspace) {
    const run = async () => {
      if (model.workspace !== workspace || model.workspaceBackgroundRefreshPromise) return;
      model.workspaceBackgroundRefreshPromise = (async () => {
        try {
          await refreshHydratedAssessments();
          await restorePersistedReports();
          if (model.workspace !== workspace || !model.root || model.loading) return;
          if (model.activeTab !== "template") render();
        } catch {
          // Background refresh must never block or replace the already usable workspace.
        }
      })().finally(() => {
        model.workspaceBackgroundRefreshPromise = null;
      });
      await model.workspaceBackgroundRefreshPromise;
    };
    if (window.requestIdleCallback) window.requestIdleCallback(() => run(), { timeout: 900 });
    else window.setTimeout(() => run(), 40);
  }

  function touchDetail(detail, { invalidateResult = false, invalidateReport = false } = {}) {
    if (invalidateResult) {
      detail.result = null;
      detail.resultStale = true;
      detail.calculationRevision = Number(detail.calculationRevision || 0) + 1;
    }
    if (invalidateReport) detail.report = null;
    detail.project.updatedAt = nowLabel();
    detail.dirty = true;
    detail.lastSavedAt = nowLabel();
    detail.localSaveState = "saved";
    const saved = persistDetail(detail);
    if (!saved) detail.localSaveState = "error";
    return saved;
  }

  function markCalculationDirty(detail) {
    detail.resultStale = true;
    detail.calculationRevision = Number(detail.calculationRevision || 0) + 1;
  }

  function templateHistoryPayload(detail) {
    return clone({
      template: detail.template,
      scoreEntries: detail.scoreEntries,
      validation: detail.validation || null,
      project: {
        status: detail.project.status,
        statusLabel: detail.project.statusLabel,
        templateId: detail.project.templateId,
        templateName: detail.project.templateName,
        templateSnapshotId: detail.project.templateSnapshotId,
        updatedAt: detail.project.updatedAt,
      },
    });
  }

  function bumpTemplateRenderRevision(detail) {
    if (!detail) return;
    detail.templateRenderRevision = Number(detail.templateRenderRevision || 0) + 1;
    model.templateMindmapLayoutCache = null;
    model.templateDerivedCacheKey = "";
  }

  function ensureTemplateDerivedCaches(detail) {
    const cacheKey = `${detail?.project?.id || ""}:${Number(detail?.templateRenderRevision || 0)}`;
    if (model.templateDerivedCacheKey === cacheKey) return;
    model.templateDerivedCacheKey = cacheKey;
    model.templateStructureRecordsCache = null;
    model.templateStructureChangeCache = new Map();
    model.templateElementOriginCache = new Map();
  }

  function ensureTemplateHistory(detail) {
    if (!detail?.project?.id) return;
    if (model.templateHistoryProjectId === detail.project.id && model.templateHistorySnapshot) return;
    model.templateHistoryProjectId = detail.project.id;
    model.templateHistorySnapshot = templateHistoryPayload(detail);
    model.templateUndoStack = [];
    model.templateRedoStack = [];
    model.templateHistoryRestoring = false;
  }

  function recordTemplateHistory(detail) {
    if (model.templateHistoryRestoring) return;
    ensureTemplateHistory(detail);
    if (model.templateHistorySnapshot) {
      model.templateUndoStack.push(model.templateHistorySnapshot);
      model.templateUndoStack = model.templateUndoStack.slice(-15);
    }
    model.templateHistorySnapshot = templateHistoryPayload(detail);
    model.templateRedoStack = [];
  }

  function restoreTemplateHistory(detail, payload) {
    if (!detail || !payload) return;
    model.templateHistoryRestoring = true;
    detail.template = clone(payload.template);
    detail.scoreEntries = clone(payload.scoreEntries);
    detail.validation = clone(payload.validation);
    detail.project = { ...detail.project, ...clone(payload.project) };
    detail.result = null;
    detail.resultStale = true;
    detail.report = null;
    detail.dirty = true;
    detail.lastSavedAt = nowLabel();
    detail.localSaveState = "saved";
    bumpTemplateRenderRevision(detail);
    if (!persistDetail(detail)) detail.localSaveState = "error";
    model.templateHistorySnapshot = templateHistoryPayload(detail);
    model.templateHistoryRestoring = false;
    model.templateContextMenu = null;
    model.templateCanvasContextMenu = null;
    model.templateInlineCreate = null;
    model.templateInlineErrors = {};
  }

  function undoTemplateChange(detail) {
    ensureTemplateHistory(detail);
    const previous = model.templateUndoStack.pop();
    if (!previous) {
      showToast("当前没有可撤销的模板操作", "info");
      return;
    }
    model.templateRedoStack.push(templateHistoryPayload(detail));
    restoreTemplateHistory(detail, previous);
    render();
    showToast("已撤销上一步模板操作", "success");
  }

  function redoTemplateChange(detail) {
    ensureTemplateHistory(detail);
    const next = model.templateRedoStack.pop();
    if (!next) {
      showToast("当前没有可重做的模板操作", "info");
      return;
    }
    model.templateUndoStack.push(templateHistoryPayload(detail));
    restoreTemplateHistory(detail, next);
    render();
    showToast("已重做模板操作", "success");
  }

  function markTemplateDirty(detail) {
    detail.template.status = "draft";
    detail.project.status = "template_configuring";
    detail.validation = null;
    bumpTemplateRenderRevision(detail);
    touchDetail(detail, { invalidateResult: true, invalidateReport: true });
    recordTemplateHistory(detail);
  }

  function refreshScoringCalculatedState(detail) {
    if (!model.root || model.activeTab !== "scoring" || activeDetail() !== detail) {
      render();
      return;
    }
    const selection = scoringSelection(detail);
    if (selection.viewLevel === "L2") {
      const hierarchyWorkbench = model.root.querySelector(".maturity-v17-l2-hierarchy-workbench");
      if (hierarchyWorkbench) {
        const position = captureRenderPosition();
        hierarchyWorkbench.outerHTML = renderHierarchyStatistics(detail, selection, false);
        restoreRenderPosition(position);
        drawMaturityRadar(detail);
        syncMaturityShellHeader(detail);
        return;
      }
    }
    const capabilityResult = list(detail.result?.capabilityResults).find((item) => item.id === selection.capability?.id);
    const summaryNode = model.root.querySelector(".maturity-v3-l2-summary");
    if (summaryNode && selection.capability) summaryNode.outerHTML = renderL2Summary(selection.capability, capabilityResult, false, detail);
    const pointResult = scoreItemResult(detail, selection.scoreItem?.id);
    const currentSummary = model.root.querySelector("[data-maturity-current-summary]");
    if (currentSummary && selection.scoreItem) {
      currentSummary.outerHTML = renderScoreOverview(detail, selection.scoreItem, scoreEntry(detail, selection.scoreItem.id));
      drawPointRadar(detail);
    }
    const targetRate = model.root.querySelector(".maturity-v2-target-rate");
    if (targetRate) targetRate.innerHTML = `<span>目标达成率</span><strong>${pointResult?.targetAchievementRate == null ? "待计算" : `${Number(pointResult.targetAchievementRate).toFixed(1)}%`}</strong><small>当前指数 ÷ 目标指数，上限 100%</small>`;
    const saveState = model.root.querySelector(".maturity-v3-score-footer > small");
    if (saveState) saveState.textContent = isolatedSaveMessage(detail) || (detail.localSaveState === "error" ? "保存失败，请重试" : "已保存");
    syncMaturityShellHeader(detail);
  }

  async function calculateDetail(detail = activeDetail(), { silent = false } = {}) {
    if (detail?.project.snapshotMissing) return null;
    if (isolated()) {
      try { await flushWrites(detail); return detail?.result; }
      catch (error) { showToast(error.message, "error"); return null; }
    }
    if (!detail) return null;
    if (model.calculating) return model.calculationPromise;
    model.calculating = true;
    const sequence = ++model.calculationSequence;
    const calculationRevision = Number(detail.calculationRevision || 0);
    if (!silent) render();
    model.calculationPromise = (async () => {
      try {
        const result = await requestMaturityCalculation(detail);
        if (sequence !== model.calculationSequence || calculationRevision !== Number(detail.calculationRevision || 0)) {
          detail.resultStale = true;
          scheduleCalculation(detail);
          return null;
        }
        applyCalculatedResult(detail, result);
        persistDetail(detail);
        if (!silent) {
          model.toast = "评分试算已更新；完成评估前仍以评分检查中的阻断项为准。";
          model.toastTone = "success";
          model.toastRoute = normalizedRoute();
        }
        return result;
      } catch (error) {
        if (!silent) {
          model.toast = error?.message || "评分计算失败";
          model.toastTone = "error";
          model.toastRoute = normalizedRoute();
        }
        return null;
      } finally {
        if (sequence === model.calculationSequence) {
          model.calculating = false;
          model.calculationPromise = null;
        }
        if (silent) refreshScoringCalculatedState(detail);
        else render();
      }
    })();
    return model.calculationPromise;
  }

  function scheduleCalculation(detail = activeDetail()) {
    if (isolated()) return;
    window.clearTimeout(model.calculationTimer);
    model.calculationTimer = window.setTimeout(() => {
      if (model.calculating) {
        scheduleCalculation(detail);
        return;
      }
      calculateDetail(detail, { silent: true });
    }, 280);
  }

  function readCreateStepOne() {
    model.createDraft = {
      ...model.createDraft,
      name: text(document.getElementById("maturityCreateName")?.value).trim(),
      organization: text(document.getElementById("maturityCreateOrganization")?.value).trim(),
      owner: text(document.getElementById("maturityCreateOwner")?.value).trim(),
      industry: text(document.getElementById("maturityCreateIndustry")?.value).trim(),
      companySize: text(document.getElementById("maturityCreateCompanySize")?.value).trim(),
      customerCharacteristics: text(document.getElementById("maturityCreateCharacteristics")?.value).trim(),
      constraints: text(document.getElementById("maturityCreateConstraints")?.value).trim(),
      plannedStartDate: text(document.getElementById("maturityCreateStartDate")?.value).trim(),
      plannedEndDate: text(document.getElementById("maturityCreateEndDate")?.value).trim(),
      assessors: text(document.getElementById("maturityCreateAssessors")?.value).trim(),
      note: text(document.getElementById("maturityCreateNote")?.value).trim(),
    };
    const required = { name: "请填写项目名称", organization: "请填写客户企业组织", industry: "请填写客户所属行业", companySize: "请选择企业规模", owner: "请填写项目负责人" };
    model.createErrors = Object.entries(required).reduce((errors, [field, message]) => {
      if (!text(model.createDraft[field]).trim()) errors[field] = message;
      return errors;
    }, {});
    if (model.createDraft.plannedStartDate && model.createDraft.plannedEndDate && model.createDraft.plannedStartDate > model.createDraft.plannedEndDate)
      model.createErrors.plannedEndDate = "结束日期不能早于开始日期";
    return Object.keys(model.createErrors).length === 0;
  }

  function openCreateWizard(detail = null, libraryTemplate = null) {
    creationSession = {};
    const project = detail?.project || {};
    model.createOpen = true;
    model.createErrors = {};
    model.createDraftProjectId = project.status === "draft" ? project.id : "";
    model.createStep = Number(project.draftStep || 1);
    model.createDraft = project.status === "draft"
      ? {
          name: project.name || "",
          organization: project.organization || "",
          industry: project.industry || "",
          companySize: project.companySize || "",
          customerCharacteristics: project.customerCharacteristics || "",
          constraints: project.constraints || "",
          owner: project.owner || "",
          plannedStartDate: project.plannedStartDate || "",
          plannedEndDate: project.plannedEndDate || "",
          assessors: list(project.assessors).join("、"),
          note: project.note || "",
          templateType: project.templateType || "",
          templateLibraryId: project.templateLibraryId || "", source: project.selectedSource, intent: project.intent,
          previousProjectId: project.previousProjectId, previousRevision: project.previousRevision,
        }
      : emptyCreateDraft();
    if (isolated() && model.workspace.template?.id && project.status === "draft" && project.templateLibraryId) {
      const current = sourceFor(project.templateLibraryId);
      if (!current || ["id", "projectId", "versionId", "snapshotId", "contentHash"].some(key => current[key] !== project.selectedSource?.[key])) {
        // A restored version or retained copy can still have the old visible name.
        model.createStep = 2;
        model.createErrors.templateType = "原模板来源已变化或不可用，请重新选择。";
        Object.assign(model.createDraft, { templateLibraryId: "", source: undefined, templateType: "", intent: "" });
      }
    }
    if (!detail && libraryTemplate?.id) {
      model.createStep = 1;
      model.createDraft.templateType = libraryTemplate.type === "base" ? "base" : "custom";
      model.createDraft.templateLibraryId = libraryTemplate.id;
      model.createDraft.source = sourceFor(libraryTemplate.id);
      model.createDraft.intent = "direct";
    }
    render();
  }

  function closeCreateWizard() {
    creationSession = {};
    model.createOpen = false;
    model.createErrors = {};
    model.createDraftProjectId = "";
    model.createStep = 1;
    model.createDraft = emptyCreateDraft();
    const origin = model.homeOrigin;
    render();
    if (!origin) window.setTimeout(() => document.getElementById("maturityNewProjectButton")?.focus(), 0);
  }

  function projectInfoDraft(project = {}) {
    return {
      name: project.name || "",
      organization: project.organization || "",
      industry: project.industry || "",
      companySize: project.companySize || "",
      customerCharacteristics: project.customerCharacteristics || "",
      constraints: project.constraints || "",
      owner: project.owner || "",
      plannedStartDate: project.plannedStartDate || "",
      plannedEndDate: project.plannedEndDate || "",
      assessors: list(project.assessors).join("、"),
      note: project.note || "",
    };
  }

  function openProjectInfoEditor(detail) {
    if (!detail?.project?.id) return;
    model.projectInfoEditId = detail.project.id;
    model.projectInfoDraft = projectInfoDraft(detail.project);
    model.projectInfoErrors = {};
    render();
    window.setTimeout(() => model.root?.querySelector("#maturityProjectInfoName")?.focus(), 0);
  }

  function closeProjectInfoEditor() {
    model.projectInfoEditId = "";
    model.projectInfoDraft = {};
    model.projectInfoErrors = {};
    render();
    window.setTimeout(() => model.root?.querySelector('[data-maturity-action="edit-project-info"]')?.focus(), 0);
  }

  function readProjectInfoEditor() {
    model.projectInfoDraft = {
      name: text(document.getElementById("maturityProjectInfoName")?.value).trim(),
      organization: text(document.getElementById("maturityProjectInfoOrganization")?.value).trim(),
      industry: text(document.getElementById("maturityProjectInfoIndustry")?.value).trim(),
      companySize: text(document.getElementById("maturityProjectInfoCompanySize")?.value).trim(),
      customerCharacteristics: text(document.getElementById("maturityProjectInfoCharacteristics")?.value).trim(),
      constraints: text(document.getElementById("maturityProjectInfoConstraints")?.value).trim(),
      owner: text(document.getElementById("maturityProjectInfoOwner")?.value).trim(),
      plannedStartDate: text(document.getElementById("maturityProjectInfoStartDate")?.value).trim(),
      plannedEndDate: text(document.getElementById("maturityProjectInfoEndDate")?.value).trim(),
      assessors: text(document.getElementById("maturityProjectInfoAssessors")?.value).trim(),
      note: text(document.getElementById("maturityProjectInfoNote")?.value).trim(),
    };
    const required = { name: "请填写项目名称", organization: "请填写客户企业组织", industry: "请填写客户所属行业", companySize: "请选择企业规模", owner: "请填写项目负责人" };
    model.projectInfoErrors = Object.entries(required).reduce((errors, [field, message]) => {
      if (!text(model.projectInfoDraft[field]).trim()) errors[field] = message;
      return errors;
    }, {});
    if (model.projectInfoDraft.plannedStartDate && model.projectInfoDraft.plannedEndDate && model.projectInfoDraft.plannedEndDate < model.projectInfoDraft.plannedStartDate) {
      model.projectInfoErrors.plannedEndDate = "计划结束时间不能早于开始时间";
    }
    return Object.keys(model.projectInfoErrors).length === 0;
  }

  async function saveProjectInfo(detail) {
    if (!detail?.project || immutable(detail) || model.projectInfoEditId !== detail.project.id
        || model.savingProjectInfo === model.projectInfoDraft) return;
    if (!readProjectInfoEditor()) {
      render();
      window.setTimeout(() => model.root?.querySelector('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    const draft = model.projectInfoDraft;
    const assessors = draft.assessors.split(/[、,，]/).map((value) => value.trim()).filter(Boolean);
    const nextValues = { ...draft, assessors };
    const fieldLabels = {
      name: "项目名称",
      organization: "客户企业组织",
      industry: "客户所属行业",
      companySize: "企业规模",
      customerCharacteristics: "客户特点",
      constraints: "客户偏好与约束",
      owner: "项目负责人",
      plannedStartDate: "计划开始时间",
      plannedEndDate: "计划结束时间",
      assessors: "评估人员",
      note: "备注",
    };
    const changedFields = Object.keys(fieldLabels).filter((field) => JSON.stringify(detail.project[field] ?? (field === "assessors" ? [] : "")) !== JSON.stringify(nextValues[field]));
    if (!changedFields.length) {
      model.projectInfoEditId = "";
      model.projectInfoDraft = {};
      model.projectInfoErrors = {};
      showToast("项目信息没有变化", "info");
      return;
    }
    if (isolated()) {
      const changed = changedFields.map((field) => fieldLabels[field]).join("、");
      if (!window.confirm("将更新" + changed + "。请确认仍为同一评估对象。既有报告将保留在历史中。")) return;
      return submit(detail, "save", { project: nextValues, sameOrganization: true });
    }
    const locked = LOCKED_ASSESSMENT_STATUSES.has(detail.project.status);
    const candidate = clone(detail);
    const project = candidate.project;
    Object.assign(project, nextValues);
    if (!locked && project.templateType === "custom" && !project.templateWorkspace) {
      candidate.template.name = standardProjectTemplateName(project.name);
      project.templateName = candidate.template.name;
    }
    project.customerContextSnapshot = {
      ...(project.customerContextSnapshot || {}),
      organization: draft.organization,
      industry: draft.industry,
      companySize: draft.companySize,
      customerCharacteristics: draft.customerCharacteristics,
      constraints: draft.constraints,
    };
    appendProjectHistory(candidate, "PROJECT_INFO_UPDATED", "更新项目信息", `已修改：${changedFields.map((field) => fieldLabels[field]).join("、")}`);
    if (locked) {
      // The local store may be the only copy of the locked assessment. Do
      // not publish an intermediate record while validating the correction.
      const route = model.route;
      const root = model.root;
      const original = detail.result?.calculationRun;
      const revision = detail.calculationRevision;
      const isCurrent = () => model.route === route && model.root === root && model.projectInfoDraft === draft
        && model.details[project.id] === detail && model.projectInfoEditId === project.id;
      model.savingProjectInfo = draft;
      render();
      try {
        if (!original?.inputHash || !project.templateSnapshotId || project.templateSnapshotId !== candidate.template?.snapshotId
            || !list(candidate.template.scoreItems).length || !formalAssessmentReady(detail)) {
          throw new Error("原评估快照不完整，请先找回原始依据。");
        }
        const stored = localProjectVersions.get(project.id);
        if (!projectStorageMatches(safeStore(), project.id, stored)) throw new Error(localStoreFailureMessage("项目信息"));
        const result = await requestMaturityCalculation(candidate);
        if (!isCurrent()) return false;
        const run = result.calculationRun;
        if (revision !== detail.calculationRevision || project.status !== detail.project.status
            || original !== detail.result?.calculationRun || stored !== localProjectVersions.get(project.id)
            || !projectStorageMatches(safeStore(), project.id, stored)) throw new Error("项目已变化，请重新载入并核对。");
        if (!run?.resultHash || run.inputHash !== original.inputHash || run.templateSnapshotId !== project.templateSnapshotId
            || !formalAssessmentReady({ ...candidate, result })) throw new Error("无法核实原评估的版本和评分输入。");
        applyCalculatedResult(candidate, result);
        candidate.calculationRevision = Number(revision || 0) + 1;
        project.updatedAt = nowLabel();
        if (candidate.report || reportPreviouslyGenerated(candidate)) candidate.reportNarrativeDirty = true;
      } catch (error) {
        if (isCurrent()) {
          model.savingProjectInfo = null;
          showToast("项目信息未保存，原记录已保留。" + error.message, "error");
        }
        return false;
      } finally {
        if (model.savingProjectInfo === draft) model.savingProjectInfo = null;
      }
    }
    const saved = locked ? persistDetail(candidate) : touchDetail(candidate, { invalidateResult: true, invalidateReport: true });
    if (!saved) {
      detail.localSaveState = "error";
      showToast(localStoreFailureMessage("项目信息"), "error");
      return false;
    }
    Object.assign(detail, candidate);
    model.projectHistoryPage = 0;
    model.projectInfoEditId = "";
    model.projectInfoDraft = {};
    model.projectInfoErrors = {};
    showToast(locked ? (detail.reportNarrativeDirty ? "项目信息已保存，原报告已保留，请更新报告。" : "项目信息已保存，评分仍已锁定。")
      : "项目信息已保存，评估结果正在同步更新", "success");
    if (!locked) scheduleCalculation(detail);
    return true;
  }

  function saveCreateDraft() {
    const draft = model.createDraft;
    if (isolated()) return createIsolated("draft", {
      project: { ...draft, draftStep: model.createStep }, source: draft.source, intent: draft.intent,
      previousProjectId: draft.previousProjectId, previousRevision: draft.previousRevision,
    });
    const projectId = model.createDraftProjectId || uid("demo-project");
    const previousDetail = model.details[projectId] || null;
    const existing = previousDetail || {};
    const project = {
      ...(existing.project || {}),
      id: projectId,
      name: draft.name || "未命名成熟度评估项目",
      organization: draft.organization || "客户组织待填写",
      assessmentObjectType: "ENTERPRISE_ORGANIZATION",
      industry: draft.industry,
      companySize: draft.companySize,
      customerCharacteristics: draft.customerCharacteristics,
      constraints: draft.constraints,
      plannedStartDate: draft.plannedStartDate,
      plannedEndDate: draft.plannedEndDate,
      note: draft.note,
      owner: draft.owner,
      assessors: text(draft.assessors).split(/[、,，]/).map((value) => value.trim()).filter(Boolean),
      status: "draft",
      statusLabel: PROJECT_STATUS_NAMES.draft,
      templateType: draft.templateType || "",
      templateLibraryId: draft.templateLibraryId || "",
      templateName: draft.templateType === "custom" ? "自定义模板待配置" : draft.templateType === "base" ? model.workspace?.template?.name : "待选择模板",
      draftStep: model.createStep,
      updatedAt: nowLabel(),
      mode: "controlled_demo",
      readOnly: false,
    };
    const detail = { ...existing, project, template: existing.template || clone(model.workspace?.template), scoreEntries: list(existing.scoreEntries), result: existing.result || null, report: existing.report || null, reportNarrative: existing.reportNarrative || defaultReportNarrative(), reportNarrativeDirty: Boolean(existing.reportNarrativeDirty), reportV2Conclusions: existing.reportV2Conclusions || defaultReportV2Conclusions(), reportV2Dirty: Boolean(existing.reportV2Dirty), improvementRoadmap: list(existing.improvementRoadmap), exchangeBatches: list(existing.exchangeBatches), scoreImportIssues: list(existing.scoreImportIssues), scoreImportNotice: existing.scoreImportNotice || null, locallyStored: true };
    model.details[projectId] = detail;
    if (!persistDetail(detail)) {
      if (previousDetail) model.details[projectId] = previousDetail;
      else delete model.details[projectId];
      showToast("项目草稿未保存，请检查本地存储空间后重试", "error");
      render();
      return false;
    }
    model.createOpen = false;
    model.createDraftProjectId = "";
    render();
    showToast("项目草稿已保存", "success");
    return true;
  }

  function createBlankEntries(template) {
    return list(template.scoreItems).map((item) => ({ scoreItemId: item.id, isApplicable: true, elements: {}, dimensionNotes: {}, reviewElements: {}, targetElements: {}, targetDimensionNotes: {}, targetLevel: "", targetReason: "", targetConfirmed: false, evidenceLevel: "E0", evidenceSummary: "", note: "", naReason: "", status: "not_scored" }));
  }

  function nextStandaloneTemplateName(sourceName = "") {
    const used = new Set(templateLibraryRecords().map((item) => displayTemplateLibraryName(item).toLocaleLowerCase("zh-Hans-CN")));
    const sourceStem = standardCustomTemplateName(sourceName).replace(/模板$/u, "").trim();
    const preferredBase = text(sourceName).trim() ? `${sourceStem}副本` : "新建自定义";
    let index = 1;
    while (used.has(`${preferredBase}${index === 1 ? "" : index}模板`.toLocaleLowerCase("zh-Hans-CN"))) index += 1;
    return `${preferredBase}${index === 1 ? "" : index}模板`;
  }

  function createStandaloneTemplateWorkspace(sourceTemplate = null, sourceRecord = null) {
    const stableTemplate = model.workspace?.template || {};
    const baseTemplate = clone(sourceTemplate || stableTemplate);
    if (!baseTemplate?.id || !stableTemplate?.id) {
      showToast("基础模板尚未加载，暂时无法新增模板", "error");
      return;
    }
    if (isolated()) return createIsolated("workspace", {
      source: sourceFor(baseTemplate.id), project: { name: nextStandaloneTemplateName(sourceTemplate?.name) },
    });
    const workspaceId = uid("template-workspace");
    const copied = Boolean(sourceTemplate);
    const templateName = nextStandaloneTemplateName(copied ? (sourceRecord ? displayTemplateLibraryName(sourceRecord) : baseTemplate.name) : "");
    const template = {
      ...baseTemplate,
      id: uid("custom-template"),
      snapshotId: uid("draft-template"),
      name: templateName,
      type: "custom",
      status: "draft",
      readOnly: false,
      structureMutable: true,
      weightMutable: true,
      sourceTemplateId: baseTemplate.id,
      sourceTemplateSnapshotId: baseTemplate.snapshotId,
      description: copied ? text(baseTemplate.description) || "从模板管理复制形成的可复用自定义模板。" : "从 SAPD 标准能力成熟度模板复制形成的可复用自定义模板。",
      looseNodes: clone(list(baseTemplate.looseNodes)),
      librarySourceType: "TEMPLATE_MANAGER",
      copiedFromSourceType: sourceRecord?.source || (copied ? "TEMPLATE_LIBRARY" : "STANDARD"),
      copiedFromProjectId: sourceRecord?.sourceProjectId || "",
    };
    delete template.publishedAt;
    delete template.publishedFromProjectId;
    delete template.publishedFromProjectName;
    hydrateStandardTemplateDefinitions(template, stableTemplate);
    const project = {
      id: workspaceId,
      name: templateName,
      organization: "模板管理",
      assessmentObjectType: "ENTERPRISE_ORGANIZATION",
      status: "template_configuring",
      statusLabel: PROJECT_STATUS_NAMES.template_configuring,
      templateId: template.id,
      templateName: template.name,
      templateType: "custom",
      templateSnapshotId: template.snapshotId,
      knowledgeSnapshotId: model.workspace?.dictionarySnapshot?.id || baseTemplate.snapshotId,
      algorithmVersion: "sapd-maturity-v2.1.0",
      updatedAt: nowLabel(),
      mode: "controlled_demo",
      readOnly: false,
      templateWorkspace: true,
      hiddenFromProjectList: true,
    };
    const detail = {
      project,
      template,
      scoreEntries: createBlankEntries(template),
      result: null,
      report: null,
      reportNarrative: defaultReportNarrative(),
      reportNarrativeDirty: false,
      reportV2Conclusions: defaultReportV2Conclusions(),
      reportV2Dirty: false,
      improvementRoadmap: [],
      exchangeBatches: [],
      scoreImportIssues: [],
      scoreImportNotice: null,
      locallyStored: true,
    };
    model.details[workspaceId] = detail;
    if (!persistDetail(detail)) {
      delete model.details[workspaceId];
      showToast(localStoreFailureMessage("模板草稿"), "error");
      return false;
    }
    model.activeTab = "template";
    model.selectedTemplateCapabilityId = "";
    model.selectedTemplateNodeType = "TEMPLATE";
    model.selectedTemplateNodeId = template.id;
    model.templateContextMenu = null;
    model.templateCanvasContextMenu = null;
    model.templateLooseComposer = null;
    model.templateInlineCreate = null;
    model.templateInlineErrors = {};
    model.templateHistoryProjectId = "";
    model.templateHistorySnapshot = null;
    model.templateUndoStack = [];
    model.templateRedoStack = [];
    model.templateMindmapPanX = 18;
    model.templateMindmapPanY = 10;
    model.templateMindmapZoom = 0.5;
    model.templateMindmapViewProjectId = "";
    model.templateMindmapPendingCenter = false;
    model.templateOutlineOpen = false;
    model.templateInspectorOpen = true;
    model.templateCollapseProjectId = "";
    model.collapsedTemplateNodeKeys = [];
    rememberProjectTab("template", workspaceId);
    model.navigate?.(`/workbench/maturity/${encodeURIComponent(workspaceId)}`);
    showToast(copied ? "已创建独立模板副本，来源模板保持不变" : "已基于标准模板创建模板草稿", "success");
    return true;
  }

  function createProject() {
    const draft = model.createDraft;
    if (!draft.templateType || (draft.templateType === "custom" && !draft.templateLibraryId)) {
      model.createErrors = { templateType: draft.templateType === "custom" ? "请选择自定义模板来源" : "请选择评估模板" };
      model.createStep = 2;
      render();
      return;
    }
    if (isolated()) {
      if (!draft.source || draft.source.id !== draft.templateLibraryId) {
        model.createErrors = { templateType: "所选来源已失效，请重新选择模板。" };
        model.createStep = 2;
        return render();
      }
      return createIsolated("create", { project: clone(draft), intent: draft.intent, source: draft.source,
        previousProjectId: draft.previousProjectId, previousRevision: draft.previousRevision });
    }
    const projectId = model.createDraftProjectId || uid("demo-project");
    const libraryTemplate = templateLibraryRecords().find((item) => item.template.id === draft.templateLibraryId)?.template;
    if (!libraryTemplate && draft.templateType === "custom") {
      model.createErrors = { templateType: "原来源已失效，请重新选择。" };
      model.createStep = 2;
      return render();
    }
    const baseTemplate = clone(libraryTemplate || model.workspace.template);
    const isCustom = draft.templateType === "custom";
    const template = isCustom
      ? {
          ...baseTemplate,
          id: uid("custom-template"),
          snapshotId: uid("draft-template"),
          name: standardProjectTemplateName(draft.name),
          type: "custom",
          status: "draft",
          readOnly: false,
          structureMutable: true,
          weightMutable: true,
          sourceTemplateId: libraryTemplate?.id || baseTemplate.id,
          sourceTemplateSnapshotId: baseTemplate.snapshotId,
          description: libraryTemplate?.type === "custom"
            ? `从“${libraryTemplate.name}”复制形成的项目专属自定义模板。`
            : "加载固定知识库模板后形成的项目专属自定义模板。",
          looseNodes: clone(list(baseTemplate.looseNodes)),
          librarySourceType: "PROJECT_DRAFT",
          publishedAt: undefined,
          publishedFromProjectId: undefined,
          publishedFromProjectName: undefined,
        }
      : baseTemplate;
    if (isCustom) hydrateStandardTemplateDefinitions(template, model.workspace?.template);
    const project = {
      id: projectId,
      name: draft.name,
      organization: draft.organization,
      assessmentObjectType: "ENTERPRISE_ORGANIZATION",
      industry: draft.industry,
      companySize: draft.companySize,
      customerCharacteristics: draft.customerCharacteristics,
      constraints: draft.constraints,
      plannedStartDate: draft.plannedStartDate,
      plannedEndDate: draft.plannedEndDate,
      note: draft.note,
      owner: draft.owner,
      assessors: draft.assessors.split(/[、,，]/).map((value) => value.trim()).filter(Boolean),
      status: isCustom ? "template_configuring" : "scoring",
      statusLabel: isCustom ? PROJECT_STATUS_NAMES.template_configuring : PROJECT_STATUS_NAMES.scoring,
      templateId: template.id,
      templateName: template.name,
      templateType: template.type,
      templateLibraryId: draft.templateLibraryId || "",
      templateSnapshotId: template.snapshotId,
      knowledgeSnapshotId: model.workspace?.dictionarySnapshot?.id || model.workspace?.template?.snapshotId,
      algorithmVersion: "sapd-maturity-v2.1.0",
      customerContextSnapshot: {
        organization: draft.organization,
        industry: draft.industry,
        companySize: draft.companySize,
        customerCharacteristics: draft.customerCharacteristics,
        constraints: draft.constraints,
      },
      updatedAt: nowLabel(),
      mode: "controlled_demo",
      readOnly: false,
    };
    const previousDetail = model.details[projectId] || null;
    const detail = { project, template, scoreEntries: createBlankEntries(template), result: null, report: null, reportNarrative: defaultReportNarrative(), reportNarrativeDirty: false, reportV2Conclusions: defaultReportV2Conclusions(), reportV2Dirty: false, improvementRoadmap: [], exchangeBatches: [], scoreImportIssues: [], scoreImportNotice: null, locallyStored: true };
    model.details[projectId] = detail;
    if (!persistDetail(detail)) {
      if (previousDetail) model.details[projectId] = previousDetail;
      else delete model.details[projectId];
      showToast("项目未创建，请检查本地存储空间后重试", "error");
      render();
      return false;
    }
    model.createOpen = false;
    model.createDraftProjectId = "";
    model.createStep = 1;
    model.activeTab = isCustom ? "template" : "scoring";
    model.selectedCapabilityId = "";
    model.selectedFocusId = "";
    model.selectedScoreItemId = "";
    model.selectedScoreViewLevel = "";
    model.selectedScoreViewId = "";
    model.selectedTemplateCapabilityId = "";
    model.selectedTemplateNodeType = "";
    model.selectedTemplateNodeId = "";
    model.templateContextMenu = null;
    model.templateCanvasContextMenu = null;
    model.templateLooseComposer = null;
    model.templateInlineCreate = null;
    model.templateInlineErrors = {};
    model.templateHistoryProjectId = "";
    model.templateHistorySnapshot = null;
    model.templateUndoStack = [];
    model.templateRedoStack = [];
    model.templateMindmapPanX = 18;
    model.templateMindmapPanY = 10;
    model.templateMindmapZoom = 0.5;
    model.templateMindmapViewProjectId = "";
    model.templateMindmapPendingCenter = false;
    model.templateOutlineOpen = false;
    model.templateInspectorOpen = false;
    model.templateCollapseProjectId = "";
    model.collapsedTemplateNodeKeys = [];
    rememberProjectTab(model.activeTab, projectId);
    model.navigate?.(`/workbench/maturity/${encodeURIComponent(projectId)}`);
    showToast("成熟度评估项目已创建", "success");
    return true;
  }

  function cloneAsCustom(detail) {
    if (isolated()) return createStandaloneTemplateWorkspace(detail.template);
    if (immutable(detail) || detail.project.readOnly || hasAssessmentInput(detail) || detail.report) {
      return showToast("已有输入或锁定结果，请从模板管理另建副本。", "info");
    }
    detail.template = refreshCustomTemplateRubrics({
      ...clone(detail.template),
      id: uid("custom-template"),
      snapshotId: uid("draft-template"),
      name: `${detail.project.name} 自定义模板`,
      type: "custom",
      status: "draft",
      readOnly: false,
      structureMutable: true,
      weightMutable: true,
      sourceTemplateId: detail.template.id,
      sourceTemplateSnapshotId: detail.template.snapshotId,
    }, model.workspace?.template);
    detail.project.templateId = detail.template.id;
    detail.project.templateName = detail.template.name;
    detail.project.templateType = "custom";
    detail.project.templateSnapshotId = detail.template.snapshotId;
    markTemplateDirty(detail);
    render();
  }

  function addCustomCategory(detail) {
    const name = text(document.getElementById("maturityCustomCategoryName")?.value).trim();
    const capabilityLevel = text(document.getElementById("maturityCustomCategoryLevel")?.value).trim() || "L1";
    const level = capabilityLevel === "L0" ? 1 : 2;
    const parentId = capabilityLevel === "L1" ? text(document.getElementById("maturityCustomCategoryParent")?.value).trim() : "";
    const code = nextUniqueTemplateNodeCode(detail.template, capabilityLevel);
    const identityErrors = validateTemplateNodeIdentity(detail.template, { name, code });
    if (Object.keys(identityErrors).length) {
      showToast(identityErrors.name || identityErrors.code, "error");
      return;
    }
    const id = uid("custom-category");
    detail.template.categories.push({ id, code, name, description: "", level, capabilityLevel, parentId: parentId || null, weight: 1, sortOrder: detail.template.categories.length, includedInOverall: true, isCustom: true, sourceType: "CUSTOM", changeAction: "ADDED", originalParentId: null, currentParentId: parentId || null, changeReason: "模板内新增能力节点" });
    markTemplateDirty(detail);
    render();
  }

  function removeCustomCategory(detail, categoryId) {
    const category = list(detail.template.categories).find((item) => item.id === categoryId);
    if (!category) return;
    if (categoryCapabilityLevel(category) === "L1" && list(detail.template.capabilities).some((item) => item.included !== false && item.categoryId === categoryId)) {
      showToast("请先把该 L1 下的能力 L2 移动到其他 L1，再删除该节点", "error");
      return;
    }
    if (categoryCapabilityLevel(category) === "L0") {
      list(detail.template.categories).filter((item) => item.parentId === categoryId).forEach((item) => {
        item.parentId = null;
        item.currentParentId = null;
        item.changeAction = item.changeAction === "ADDED" ? "ADDED" : "MOVED";
      });
    }
    const transient = removeTransientTemplateChangeLog(detail.template, category);
    if (!transient) {
      detail.template.changeLog = list(detail.template.changeLog);
      detail.template.changeLog.push({ objectType: categoryCapabilityLevel(category), objectId: category.id, sourceType: category.sourceType || "DICTIONARY", changeAction: "REMOVED", originalParentId: category.originalParentId || category.parentId || null, currentParentId: null, changedAt: nowLabel(), snapshot: clone(category) });
    }
    detail.template.categories = list(detail.template.categories).filter((item) => item.id !== categoryId);
    markTemplateDirty(detail);
    render();
  }

  function addCustomScope(detail) {
    const code = text(document.getElementById("maturityCustomScopeCode")?.value).trim().toUpperCase();
    const name = text(document.getElementById("maturityCustomScopeName")?.value).trim();
    if (!code || !name) {
      showToast("请填写模板内作用域编码和名称", "error");
      return;
    }
    if (list(detail.template.scopes).some((scope) => scope.code === code)) {
      showToast("该作用域编码已存在", "error");
      return;
    }
    detail.template.scopes = list(detail.template.scopes);
    detail.template.scopes.push({ id: uid("custom-scope"), code, name, sourceType: "CUSTOM", changeAction: "ADDED", sourceSnapshotObjectId: null, isCustom: true });
    markTemplateDirty(detail);
    render();
  }

  function addScoreItemForFocus(template, capability, focus, itemType, serviceName = "", scopeCode = "ALL", serviceRole = "ASSESSMENT_POINT", serviceCode = "") {
    if (itemType === "SERVICE") {
      serviceRole = requiredTemplateServiceRole(template, capability);
      focus.itemType = serviceRole === "ASSESSMENT_POINT" ? "SERVICE" : "FOCUS";
      const scope = list(template.scopes).find((item) => item.code === scopeCode) || { code: scopeCode, name: scopeCode };
      const serviceId = uid("custom-service");
      template.services.push({ id: serviceId, code: serviceCode || nextUniqueTemplateNodeCode(template, "SERVICE"), name: serviceName || "自定义安全技术服务", scopeCode: scope.code, scopeName: scope.name, sourceType: "CUSTOM", changeAction: "ADDED", isCustom: true });
      const mappingId = uid("custom-mapping");
      template.focusServiceMappings = list(template.focusServiceMappings);
      template.focusServiceMappings.push({ id: mappingId, focusId: focus.id, scopeCode: scope.code, scopeName: scope.name, serviceId, serviceRole, weight: 1, sortOrder: list(focus.serviceMappingIds).length, sourceType: "CUSTOM", changeAction: "ADDED", originalParentId: null, currentParentId: focus.id, changeReason: "模板内新增服务关系" });
      focus.serviceMappingIds = list(focus.serviceMappingIds);
      focus.serviceMappingIds.push(mappingId);
      if (serviceRole === "PLATFORM_EVIDENCE_REFERENCE") {
        focus.platformEvidenceServiceIds = list(focus.platformEvidenceServiceIds);
        focus.platformEvidenceServiceIds.push(serviceId);
        return;
      }
      const itemId = uid("custom-score");
      template.scoreItems.push(bindScoreItemToCurrentGenericRubric({ id: itemId, itemType: "SERVICE", capabilityId: capability.id, focusId: focus.id, serviceId, scopeCode: scope.code, scopeName: scope.name, weight: 1, sortOrder: 0, required: true, sourceType: "CUSTOM", serviceRole: "ASSESSMENT_POINT", sourceMappingId: mappingId, elementWeights: { organization: 0.25, process: 0.25, tool: 0.25, data: 0.25 } }));
      focus.scoreItemIds.push(itemId);
      return;
    }
    const itemId = uid("custom-score");
    template.scoreItems.push(bindScoreItemToCurrentGenericRubric({ id: itemId, itemType: "FOCUS", capabilityId: capability.id, focusId: focus.id, serviceId: null, scopeCode: null, scopeName: null, weight: 1, sortOrder: 0, required: true, sourceType: "CUSTOM", serviceRole: null, platformEvidenceServiceIds: list(focus.platformEvidenceServiceIds), elementWeights: { organization: 0.25, process: 0.25, tool: 0.25, data: 0.25 } }));
    focus.scoreItemIds.push(itemId);
  }

  function captureFocusAssessmentBaseline(detail, focus) {
    if (!detail || !focus || focus.templateAdditionBaseline) return;
    const assessmentMappings = list(detail.template.focusServiceMappings).filter((mapping) => mapping.focusId === focus.id && mapping.serviceRole === "ASSESSMENT_POINT");
    if (assessmentMappings.length) return;
    const scoreItems = list(detail.template.scoreItems).filter((item) => item.focusId === focus.id && item.itemType === "FOCUS");
    if (!scoreItems.length) return;
    const scoreItemIds = new Set(scoreItems.map((item) => item.id));
    focus.templateAdditionBaseline = {
      itemType: focus.itemType || "FOCUS",
      scoreItems: clone(scoreItems),
      scoreEntries: clone(list(detail.scoreEntries).filter((entry) => scoreItemIds.has(entry.scoreItemId))),
      scoreItemIds: clone(list(focus.scoreItemIds)),
    };
  }

  function restoreFocusAssessmentBaseline(detail, focus) {
    const baseline = focus?.templateAdditionBaseline;
    if (!detail || !focus || !baseline) return false;
    const baselineIds = new Set(list(baseline.scoreItems).map((item) => item.id));
    const currentFocusItemIds = new Set(list(detail.template.scoreItems).filter((item) => item.focusId === focus.id).map((item) => item.id));
    detail.template.scoreItems = [
      ...list(detail.template.scoreItems).filter((item) => !currentFocusItemIds.has(item.id)),
      ...clone(list(baseline.scoreItems)),
    ];
    detail.scoreEntries = [
      ...list(detail.scoreEntries).filter((entry) => !currentFocusItemIds.has(entry.scoreItemId) && !baselineIds.has(entry.scoreItemId)),
      ...clone(list(baseline.scoreEntries)),
    ];
    focus.itemType = baseline.itemType || "FOCUS";
    focus.scoreItemIds = clone(list(baseline.scoreItemIds));
    delete focus.templateAdditionBaseline;
    return true;
  }

  function templateLayoutNode(layout, type, id) {
    if (!layout) return null;
    return layout.nodeLayouts?.get(`${type}:${id}`) || null;
  }

  function templateInlineTarget(layout, parentType, parentId, nodeType) {
    const from = templateLayoutNode(layout, parentType, parentId);
    if (!from) return null;
    const key = nodeType.toLowerCase();
    const position = layout.positions[key];
    if (!position) return null;
    let y = from.y;
    const parentMatches = (item) => item.parentId === parentId;
    const layoutRows = nodeType === "L0"
      ? layout.l0Layouts
      : nodeType === "L1"
        ? layout.l1Layouts.filter(parentMatches)
        : nodeType === "L2"
          ? layout.l2Layouts.filter(parentMatches)
          : [];
    if (layoutRows.length) y = layoutRows[layoutRows.length - 1].y + 86;
    if (nodeType === "FOCUS") {
      const rows = layout.focusLayouts.filter((item) => item.parentId === parentId);
      const last = rows[rows.length - 1];
      y = last ? last.y + 86 : from.y;
    }
    if (nodeType === "SERVICE") {
      const focusLayout = layout.focusLayouts.find((item) => item.focus.id === parentId);
      const last = focusLayout?.services?.[focusLayout.services.length - 1];
      y = last ? last.y + 58 : from.y;
    }
    return {
      from,
      to: { x: position.x, y, width: position.width },
      tone: nodeType === "FOCUS" ? "focus" : nodeType === "SERVICE" ? "service" : parentType === "TEMPLATE" ? "root" : "ability",
    };
  }

  function templateChildIsValid(parentType, nodeType) {
    return (parentType === "TEMPLATE" && ["L0", "L1"].includes(nodeType))
      || (parentType === "L0" && nodeType === "L1")
      || (parentType === "L1" && nodeType === "L2")
      || (parentType === "L2" && nodeType === "FOCUS")
      || (parentType === "FOCUS" && nodeType === "SERVICE");
  }

  function beginTemplateInlineCreate(detail, parentType, parentId, nodeType) {
    if (!detail || !templateChildIsValid(parentType, nodeType)) {
      showToast("当前节点不允许新增该类型下级", "error");
      return;
    }
    const parent = templateNodeRecord(detail, parentType, parentId);
    if (!parent) return;
    setTemplateNodeCollapsed(parentType, parentId, false);
    model.selectedTemplateNodeType = parentType;
    model.selectedTemplateNodeId = parentId;
    const layout = templateMindmapLayout(detail, parent);
    const target = templateInlineTarget(layout, parentType, parentId, nodeType);
    if (!target) {
      showToast("当前分支暂时无法定位新增节点", "error");
      return;
    }
    model.templateContextMenu = null;
    model.templateCanvasContextMenu = null;
    model.templateLooseComposer = null;
    model.templateInlineErrors = {};
    model.templateInlineCreate = {
      projectId: detail.project.id,
      parentType,
      parentId,
      nodeType,
      name: "",
      code: nextUniqueTemplateNodeCode(detail.template, nodeType),
      description: "",
      scopeCode: "",
      ...target,
      relationLabel: `${templateTypeName(parentType)} → ${templateTypeName(nodeType)}`,
    };
    model.templateInspectorOpen = true;
    render();
    window.setTimeout(() => document.getElementById("maturityTemplateInlineName")?.focus(), 0);
  }

  function templateSiblingParent(detail, record) {
    if (!record || ["TEMPLATE", "DRAFT"].includes(record.type)) return null;
    if (record.type === "L0") return { parentType: "TEMPLATE", parentId: detail.template.id, nodeType: "L0" };
    if (record.type === "L1") return { parentType: record.node.parentId ? "L0" : "TEMPLATE", parentId: record.node.parentId || detail.template.id, nodeType: "L1" };
    if (record.type === "L2") return { parentType: "L1", parentId: record.node.categoryId, nodeType: "L2" };
    if (record.type === "FOCUS") return { parentType: "L2", parentId: record.node.capabilityId, nodeType: "FOCUS" };
    return { parentType: "FOCUS", parentId: record.mapping.focusId, nodeType: "SERVICE" };
  }

  function createTemplateChildRecord(detail, parentType, parentId, nodeType, name, code, scopeCode = "", description = "") {
    const template = detail.template;
    if (!templateChildIsValid(parentType, nodeType)) return null;
    if (nodeType === "L0" || nodeType === "L1") {
      const category = {
        id: uid("custom-category"),
        code,
        name,
        description,
        capabilityLevel: nodeType,
        level: nodeType === "L0" ? 1 : 2,
        parentId: nodeType === "L1" && parentType === "L0" ? parentId : null,
        weight: 1,
        sortOrder: list(template.categories).length,
        includedInOverall: true,
        sourceType: "CUSTOM",
        changeAction: "ADDED",
        isCustom: true,
        originalParentId: null,
        currentParentId: nodeType === "L1" && parentType === "L0" ? parentId : null,
        changeReason: "能力图谱快捷新增",
      };
      template.categories = list(template.categories);
      template.categories.push(category);
      return { type: nodeType, id: category.id, node: category };
    }
    if (nodeType === "L2") {
      const category = list(template.categories).find((item) => item.id === parentId);
      if (!category) return null;
      const capability = {
        id: uid("custom-capability"),
        code,
        name,
        description,
        capabilityLevel: "L2",
        categoryId: category.id,
        topCategoryId: category.parentId || null,
        weight: 1,
        sortOrder: list(template.capabilities).length,
        included: true,
        isCustom: true,
        isCritical: false,
        businessImportance: 3,
        riskUrgency: 3,
        sourceType: "CUSTOM",
        changeAction: "ADDED",
        originalParentId: null,
        currentParentId: category.id,
        changeReason: "能力图谱快捷新增",
        focusIds: [],
      };
      template.capabilities = list(template.capabilities);
      template.capabilities.push(capability);
      return { type: "L2", id: capability.id, node: capability };
    }
    if (nodeType === "FOCUS") {
      const capability = list(template.capabilities).find((item) => item.id === parentId);
      if (!capability) return null;
      const focus = {
        id: uid("custom-focus"),
        code,
        name,
        description,
        capabilityId: capability.id,
        weight: 1,
        sortOrder: list(capability.focusIds).length,
        included: true,
        isCustom: true,
        isCritical: false,
        itemType: "FOCUS",
        sourceType: "CUSTOM",
        changeAction: "ADDED",
        originalParentId: null,
        currentParentId: capability.id,
        changeReason: "能力图谱快捷新增",
        serviceMappingIds: [],
        platformEvidenceServiceIds: [],
        scoreItemIds: [],
      };
      const before = new Set(list(template.scoreItems).map((item) => item.id));
      addScoreItemForFocus(template, capability, focus, "FOCUS");
      capability.focusIds = list(capability.focusIds);
      capability.focusIds.push(focus.id);
      template.focuses = list(template.focuses);
      template.focuses.push(focus);
      detail.scoreEntries.push(...createBlankEntries({ scoreItems: list(template.scoreItems).filter((item) => !before.has(item.id)) }));
      return { type: "FOCUS", id: focus.id, node: focus };
    }
    const focus = list(template.focuses).find((item) => item.id === parentId);
    const capability = list(template.capabilities).find((item) => item.id === focus?.capabilityId);
    if (!focus || !capability) return null;
    const beforeMappings = new Set(list(template.focusServiceMappings).map((item) => item.id));
    const beforeScores = new Set(list(template.scoreItems).map((item) => item.id));
    captureFocusAssessmentBaseline(detail, focus);
    addScoreItemForFocus(template, capability, focus, "SERVICE", name, scopeCode, "ASSESSMENT_POINT", code);
    syncFocusAssessmentMode(detail, focus.id);
    const mapping = list(template.focusServiceMappings).find((item) => !beforeMappings.has(item.id));
    const service = mapping ? list(template.services).find((item) => item.id === mapping.serviceId) : null;
    if (service) service.description = description;
    detail.scoreEntries.push(...createBlankEntries({ scoreItems: list(template.scoreItems).filter((item) => !beforeScores.has(item.id)) }));
    setTemplateNodeCollapsed("FOCUS", focus.id, false);
    return mapping ? { type: "SERVICE", id: mapping.id, node: list(template.services).find((item) => item.id === mapping.serviceId), mapping } : null;
  }

  function commitTemplateInlineCreate(detail) {
    const inline = model.templateInlineCreate;
    const name = text(document.getElementById("maturityTemplateInlineName")?.value).trim();
    const code = text(document.getElementById("maturityTemplateInlineCode")?.value).trim();
    const description = text(document.getElementById("maturityTemplateInlineDescription")?.value).trim();
    const scopeCode = inline?.nodeType === "SERVICE" ? text(document.getElementById("maturityTemplateInlineScope")?.value).trim() : "";
    if (!inline || inline.projectId !== detail?.project?.id) return;
    inline.name = name;
    inline.code = code;
    inline.description = description;
    inline.scopeCode = scopeCode;
    const errors = validateTemplateNodeIdentity(detail.template, { name, code });
    if (inline.nodeType === "SERVICE" && !scopeCode) errors.scopeCode = "请选择服务作用域";
    if (inline.nodeType === "SERVICE" && scopeCode && !list(detail.template.scopes).some((scope) => scope.code === scopeCode)) errors.scopeCode = "所选服务作用域已不可用，请重新选择";
    if (Object.keys(errors).length) {
      model.templateInlineErrors = errors;
      render();
      window.setTimeout(() => model.root?.querySelector(".maturity-v50-create-inspector [aria-invalid='true']")?.focus(), 0);
      showToast("请修正新增节点信息后再确认", "error");
      return;
    }
    const created = createTemplateChildRecord(detail, inline.parentType, inline.parentId, inline.nodeType, name, code, scopeCode, description);
    if (!created) {
      showToast("新增节点失败，请检查父级是否仍然有效", "error");
      return;
    }
    model.templateInlineCreate = null;
    model.templateInlineErrors = {};
    model.templateInspectorOpen = false;
    model.templateInspectorSaveMessage = "";
    setTemplateNodeCollapsed(inline.parentType, inline.parentId, false);
    model.selectedTemplateNodeType = created.type;
    model.selectedTemplateNodeId = created.id;
    if (created.type === "L2") model.selectedTemplateCapabilityId = created.id;
    if (created.type === "FOCUS") model.selectedTemplateCapabilityId = created.node.capabilityId;
    if (created.type === "SERVICE") {
      const focus = list(detail.template.focuses).find((item) => item.id === created.mapping.focusId);
      if (focus) model.selectedTemplateCapabilityId = focus.capabilityId;
    }
    normalizeTemplateSortOrders(detail.template);
    markTemplateDirty(detail);
    render();
    showToast(`${templateTypeName(created.type)}“${name}”已创建并建立关系`, "success");
  }

  function addCustomCapability(detail) {
    const template = detail.template;
    const name = text(document.getElementById("maturityCustomCapabilityName")?.value).trim();
    const categoryId = text(document.getElementById("maturityCustomCapabilityCategory")?.value).trim();
    const code = nextUniqueTemplateNodeCode(template, "L2");
    const identityErrors = validateTemplateNodeIdentity(template, { name, code });
    if (!categoryId || Object.keys(identityErrors).length) {
      showToast("请填写能力名称并选择分类", "error");
      return;
    }
    const category = list(template.categories).find((item) => item.id === categoryId) || {};
    const capability = { id: uid("custom-capability"), code, name, description: "模板内新增能力 L2。", capabilityLevel: "L2", categoryId, topCategoryId: category.parentId || null, weight: 1, sortOrder: template.capabilities.length, included: true, isCustom: true, isCritical: false, businessImportance: 3, riskUrgency: 3, sourceType: "CUSTOM", changeAction: "ADDED", originalParentId: null, currentParentId: categoryId, changeReason: "模板内新增能力 L2", focusIds: [] };
    const focus = { id: uid("custom-focus"), code: nextUniqueTemplateNodeCode(template, "FOCUS"), name: nextUniqueTemplateNodeName(template, `${name}整体评估`), description: "模板内新增关注点。", capabilityId: capability.id, weight: 1, sortOrder: 0, included: true, isCustom: true, isCritical: false, itemType: "FOCUS", sourceType: "CUSTOM", changeAction: "ADDED", originalParentId: null, currentParentId: capability.id, changeReason: "随新增能力创建", serviceMappingIds: [], platformEvidenceServiceIds: [], scoreItemIds: [] };
    addScoreItemForFocus(template, capability, focus, "FOCUS");
    capability.focusIds.push(focus.id);
    template.capabilities.push(capability);
    template.focuses.push(focus);
    detail.scoreEntries.push(...createBlankEntries({ scoreItems: template.scoreItems.filter((item) => focus.scoreItemIds.includes(item.id)) }));
    model.selectedTemplateCapabilityId = capability.id;
    markTemplateDirty(detail);
    render();
  }

  function addCustomFocus(detail, capabilityId) {
    const template = detail.template;
    const capability = list(template.capabilities).find((item) => item.id === capabilityId);
    const name = text(document.getElementById("maturityCustomFocusName")?.value).trim();
    const mode = text(document.getElementById("maturityCustomFocusMode")?.value).trim() || "FOCUS";
    const serviceName = text(document.getElementById("maturityCustomServiceName")?.value).trim();
    const serviceScope = text(document.getElementById("maturityCustomServiceScope")?.value).trim() || "ALL";
    const serviceRole = requiredTemplateServiceRole(template, capability);
    const code = nextUniqueTemplateNodeCode(template, "FOCUS");
    const identityErrors = validateTemplateNodeIdentity(template, { name, code });
    if (!capability || Object.keys(identityErrors).length) {
      showToast(identityErrors.name || identityErrors.code || "请先选择能力并填写关注点名称", "error");
      return;
    }
    const focus = { id: uid("custom-focus"), code, name, description: "模板内新增关注点。", capabilityId: capability.id, weight: 1, sortOrder: capability.focusIds.length, included: true, isCustom: true, isCritical: false, itemType: mode, sourceType: "CUSTOM", changeAction: "ADDED", originalParentId: null, currentParentId: capability.id, changeReason: "模板内新增关注点", serviceMappingIds: [], platformEvidenceServiceIds: [], scoreItemIds: [] };
    if (mode === "SERVICE") addScoreItemForFocus(template, capability, focus, "SERVICE", serviceName, serviceScope, serviceRole);
    if (!focus.scoreItemIds.length) addScoreItemForFocus(template, capability, focus, "FOCUS");
    capability.focusIds.push(focus.id);
    template.focuses.push(focus);
    detail.scoreEntries.push(...createBlankEntries({ scoreItems: template.scoreItems.filter((item) => focus.scoreItemIds.includes(item.id)) }));
    markTemplateDirty(detail);
    render();
  }

  function removeCustomFocus(detail, focusId) {
    const focus = list(detail.template.focuses).find((item) => item.id === focusId);
    if (!focus) return;
    const itemIds = new Set(list(detail.template.scoreItems).filter((item) => item.focusId === focusId).map((item) => item.id));
    const removedMappings = list(detail.template.focusServiceMappings).filter((item) => item.focusId === focusId);
    const removedServiceIds = new Set(removedMappings.map((item) => item.serviceId).filter(Boolean));
    const transient = removeTransientTemplateChangeLog(detail.template, focus);
    if (!transient) {
      detail.template.changeLog = list(detail.template.changeLog);
      detail.template.changeLog.push({ objectType: "FOCUS", objectId: focus.id, sourceType: focus.sourceType || "DICTIONARY", changeAction: "REMOVED", originalParentId: focus.originalParentId || focus.capabilityId, currentParentId: null, changedAt: nowLabel(), snapshot: clone(focus) });
    }
    detail.template.focuses = list(detail.template.focuses).filter((item) => item.id !== focusId);
    detail.template.focusServiceMappings = list(detail.template.focusServiceMappings).filter((item) => item.focusId !== focusId);
    detail.template.scoreItems = list(detail.template.scoreItems).filter((item) => item.focusId !== focusId);
    const remainingServiceIds = new Set(list(detail.template.focusServiceMappings).map((item) => item.serviceId).filter(Boolean));
    detail.template.services = list(detail.template.services).filter((item) => !removedServiceIds.has(item.id) || remainingServiceIds.has(item.id));
    detail.scoreEntries = list(detail.scoreEntries).filter((entry) => !itemIds.has(entry.scoreItemId));
    const capability = list(detail.template.capabilities).find((item) => item.id === focus.capabilityId);
    if (capability) capability.focusIds = list(capability.focusIds).filter((id) => id !== focusId);
    markTemplateDirty(detail);
    render();
  }

  function addCustomServiceToFocus(detail, focusId) {
    const template = detail.template;
    const focus = list(template.focuses).find((item) => item.id === focusId);
    const capability = list(template.capabilities).find((item) => item.id === focus?.capabilityId);
    const serviceName = text(document.getElementById("maturityCustomServiceName")?.value).trim();
    const serviceScope = text(document.getElementById("maturityCustomServiceScope")?.value).trim() || "ALL";
    const serviceRole = requiredTemplateServiceRole(template, capability);
    if (!focus || !capability || !serviceName) {
      showToast("请在下方填写自定义服务名称后再添加", "error");
      return;
    }
    const identityErrors = validateTemplateNodeIdentity(template, {
      name: serviceName,
      code: nextUniqueTemplateNodeCode(template, "SERVICE"),
    });
    if (Object.keys(identityErrors).length) {
      showToast(identityErrors.name || identityErrors.code, "error");
      return;
    }
    captureFocusAssessmentBaseline(detail, focus);
    const before = new Set(list(template.scoreItems).map((item) => item.id));
    addScoreItemForFocus(template, capability, focus, "SERVICE", serviceName, serviceScope, serviceRole);
    syncFocusAssessmentMode(detail, focus.id);
    detail.scoreEntries.push(...createBlankEntries({ scoreItems: list(template.scoreItems).filter((item) => !before.has(item.id)) }));
    setTemplateNodeCollapsed("FOCUS", focus.id, false);
    markTemplateDirty(detail);
    render();
    showToast(`已添加安全技术服务：${serviceName}`, "success");
  }

  function copyTemplateSubtree(detail, record = selectedTemplateNode(detail)) {
    if (!detail || !record) return;
    const template = detail.template;
    model.templateContextMenu = null;
    if (record.type === "TEMPLATE") {
      const copied = {
        ...clone(template),
        id: uid("custom-template-copy"),
        snapshotId: uid("draft-template-copy"),
        name: nextStandaloneTemplateName(displayTemplateName(detail)),
        status: "draft",
        sourceTemplateId: template.id,
        sourceTemplateSnapshotId: template.snapshotId,
      };
      const store = safeStore();
      store.templateLibrary = list(store.templateLibrary);
      store.templateLibrary.push({ template: compactTemplateForLocalStorage(copied), importedAt: nowLabel(), sourceTemplateType: "custom", librarySourceType: "TEMPLATE_COPY", copiedFromTemplateId: template.id });
      if (!writeStore(store)) {
        showToast("模板复制未保存，请检查本地存储空间后重试", "error");
        return;
      }
      showToast("已复制完整模板及全部下级内容，可在模板管理中创建项目副本", "success");
      render();
      return;
    }
    if (record.type === "DRAFT") {
      template.looseNodes = list(template.looseNodes);
      const copied = { ...clone(record.node), id: uid("loose-node"), name: `${record.node.name || "自由节点"} 副本`, x: Number(record.node.x || 420) + 34, y: Number(record.node.y || 140) + 34 };
      template.looseNodes.push(copied);
      model.selectedTemplateNodeType = "DRAFT";
      model.selectedTemplateNodeId = copied.id;
      markTemplateDirty(detail);
      render();
      showToast("自由节点已复制", "success");
      return;
    }

    const categoryIds = new Set();
    const capabilityIds = new Set();
    const focusIds = new Set();
    const mappingIds = new Set();
    if (record.type === "L0") {
      categoryIds.add(record.id);
      list(template.categories).filter((item) => item.parentId === record.id).forEach((item) => categoryIds.add(item.id));
    }
    if (record.type === "L1") categoryIds.add(record.id);
    if (["L0", "L1"].includes(record.type)) {
      list(template.capabilities).filter((item) => item.included !== false && categoryIds.has(item.categoryId)).forEach((item) => capabilityIds.add(item.id));
    }
    if (record.type === "L2") capabilityIds.add(record.id);
    if (["L0", "L1", "L2"].includes(record.type)) {
      list(template.focuses).filter((item) => item.included !== false && capabilityIds.has(item.capabilityId)).forEach((item) => focusIds.add(item.id));
    }
    if (record.type === "FOCUS") focusIds.add(record.id);
    if (["L0", "L1", "L2", "FOCUS"].includes(record.type)) {
      list(template.focusServiceMappings).filter((item) => focusIds.has(item.focusId)).forEach((item) => mappingIds.add(item.id));
    }
    if (record.type === "SERVICE") mappingIds.add(record.id);

    const includedMappings = list(template.focusServiceMappings).filter((item) => mappingIds.has(item.id));
    const serviceIds = new Set(includedMappings.map((item) => item.serviceId).filter(Boolean));
    const includedScoreItems = list(template.scoreItems).filter((item) => focusIds.has(item.focusId) || mappingIds.has(item.sourceMappingId));
    const categoryMap = new Map([...categoryIds].map((id) => [id, uid("custom-category-copy")]));
    const capabilityMap = new Map([...capabilityIds].map((id) => [id, uid("custom-capability-copy")]));
    const focusMap = new Map([...focusIds].map((id) => [id, uid("custom-focus-copy")]));
    const mappingMap = new Map([...mappingIds].map((id) => [id, uid("custom-mapping-copy")]));
    const serviceMap = new Map([...serviceIds].map((id) => [id, uid("custom-service-copy")]));
    const scoreMap = new Map(includedScoreItems.map((item) => [item.id, uid("custom-score-copy")]));
    const reservedCopyNames = new Set();
    const reservedCopyCodes = new Set();
    const withCopyState = (item, rootType, rootId) => ({
      ...clone(item),
      name: item.name,
      sourceType: "CUSTOM",
      changeAction: "ADDED",
      isCustom: true,
      originalParentId: null,
      changeReason: "复制节点及全部下级",
    });
    const withUniqueCopyIdentity = (item, type) => {
      item.name = nextUniqueTemplateNodeName(template, `${item.name || "未命名"} 副本`, reservedCopyNames);
      item.code = nextUniqueTemplateNodeCode(template, type, reservedCopyCodes);
      reservedCopyNames.add(item.name);
      reservedCopyCodes.add(item.code);
      return item;
    };

    const newCategories = list(template.categories).filter((item) => categoryIds.has(item.id)).map((item) => {
      const copied = withUniqueCopyIdentity(withCopyState(item, record.type, record.id), categoryCapabilityLevel(item));
      copied.id = categoryMap.get(item.id);
      copied.parentId = categoryMap.get(item.parentId) || item.parentId || null;
      copied.currentParentId = copied.parentId;
      return copied;
    });
    const newCapabilities = list(template.capabilities).filter((item) => capabilityIds.has(item.id)).map((item) => {
      const copied = withUniqueCopyIdentity(withCopyState(item, record.type, record.id), "L2");
      copied.id = capabilityMap.get(item.id);
      copied.categoryId = categoryMap.get(item.categoryId) || item.categoryId;
      copied.topCategoryId = categoryMap.get(item.topCategoryId) || item.topCategoryId || null;
      copied.currentParentId = copied.categoryId;
      copied.focusIds = list(item.focusIds).map((id) => focusMap.get(id)).filter(Boolean);
      return copied;
    });
    const newFocuses = list(template.focuses).filter((item) => focusIds.has(item.id)).map((item) => {
      const copied = withUniqueCopyIdentity(withCopyState(item, record.type, record.id), "FOCUS");
      copied.id = focusMap.get(item.id);
      copied.capabilityId = capabilityMap.get(item.capabilityId) || item.capabilityId;
      copied.currentParentId = copied.capabilityId;
      copied.serviceMappingIds = list(item.serviceMappingIds).map((id) => mappingMap.get(id)).filter(Boolean);
      copied.platformEvidenceServiceIds = list(item.platformEvidenceServiceIds).map((id) => serviceMap.get(id)).filter(Boolean);
      copied.scoreItemIds = list(item.scoreItemIds).map((id) => scoreMap.get(id)).filter(Boolean);
      return copied;
    });
    const newServices = list(template.services).filter((item) => serviceIds.has(item.id)).map((item) => {
      const copied = withUniqueCopyIdentity(withCopyState(item, record.type, record.node.id), "SERVICE");
      copied.id = serviceMap.get(item.id);
      return copied;
    });
    const newMappings = includedMappings.map((item) => {
      const copied = withCopyState(item, record.type, record.id);
      copied.id = mappingMap.get(item.id);
      copied.focusId = focusMap.get(item.focusId) || item.focusId;
      copied.serviceId = serviceMap.get(item.serviceId) || item.serviceId;
      copied.currentParentId = copied.focusId;
      return copied;
    });
    const newScoreItems = includedScoreItems.map((item) => {
      const copied = withCopyState(item, "", "");
      copied.id = scoreMap.get(item.id);
      copied.capabilityId = capabilityMap.get(item.capabilityId) || item.capabilityId;
      copied.focusId = focusMap.get(item.focusId) || item.focusId;
      copied.serviceId = serviceMap.get(item.serviceId) || item.serviceId || null;
      copied.sourceMappingId = mappingMap.get(item.sourceMappingId) || item.sourceMappingId || null;
      copied.platformEvidenceServiceIds = list(item.platformEvidenceServiceIds).map((id) => serviceMap.get(id) || id);
      return bindScoreItemToCurrentGenericRubric(copied);
    });

    template.categories = [...list(template.categories), ...newCategories];
    template.capabilities = [...list(template.capabilities), ...newCapabilities];
    template.focuses = [...list(template.focuses), ...newFocuses];
    template.services = [...list(template.services), ...newServices];
    template.focusServiceMappings = [...list(template.focusServiceMappings), ...newMappings];
    template.scoreItems = [...list(template.scoreItems), ...newScoreItems];
    if (record.type === "FOCUS") {
      const capability = list(template.capabilities).find((item) => item.id === record.node.capabilityId);
      if (capability) capability.focusIds = [...new Set([...list(capability.focusIds), ...newFocuses.map((item) => item.id)])];
    }
    if (record.type === "SERVICE") {
      const focus = list(template.focuses).find((item) => item.id === record.mapping.focusId);
      if (focus) {
        focus.serviceMappingIds = [...new Set([...list(focus.serviceMappingIds), ...newMappings.map((item) => item.id)])];
        focus.scoreItemIds = [...new Set([...list(focus.scoreItemIds), ...newScoreItems.map((item) => item.id)])];
        const referenceServiceIds = newMappings.filter((item) => item.serviceRole === "PLATFORM_EVIDENCE_REFERENCE").map((item) => item.serviceId);
        focus.platformEvidenceServiceIds = [...new Set([...list(focus.platformEvidenceServiceIds), ...referenceServiceIds])];
      }
    }
    detail.scoreEntries.push(...createBlankEntries({ scoreItems: newScoreItems }));
    normalizeTemplateSortOrders(template);
    const copiedId = categoryMap.get(record.id) || capabilityMap.get(record.id) || focusMap.get(record.id) || mappingMap.get(record.id);
    model.selectedTemplateNodeType = record.type;
    model.selectedTemplateNodeId = copiedId;
    if (record.type === "L2") model.selectedTemplateCapabilityId = copiedId;
    markTemplateDirty(detail);
    render();
    showToast(`已复制${templateNodeLabel(record.type, record.node)}及全部下级内容`, "success");
  }

  function createLooseTemplateNode(detail) {
    const composer = model.templateLooseComposer;
    const name = text(document.getElementById("maturityLooseNodeName")?.value).trim();
    const code = text(document.getElementById("maturityLooseNodeCode")?.value).trim();
    const description = text(document.getElementById("maturityLooseNodeDescription")?.value).trim();
    const nodeType = text(document.getElementById("maturityLooseNodeType")?.value).trim();
    const scopeCode = text(document.getElementById("maturityLooseNodeScope")?.value).trim();
    if (!composer || !["L0", "L1", "L2", "FOCUS", "SERVICE"].includes(nodeType)) {
      showToast("请选择有效节点类型", "error");
      return;
    }
    const identityErrors = validateTemplateNodeIdentity(detail.template, { name, code });
    if (Object.keys(identityErrors).length) {
      showToast(identityErrors.name || identityErrors.code, "error");
      return;
    }
    if (nodeType === "SERVICE" && !list(detail.template.scopes).some((scope) => scope.code === scopeCode)) {
      showToast("新增安全技术服务时必须选择有效作用域", "error");
      return;
    }
    detail.template.looseNodes = list(detail.template.looseNodes);
    const node = { id: uid("loose-node"), name, code, scopeCode, description, nodeType, x: composer.stageX, y: composer.stageY, sourceType: "CUSTOM", changeAction: "ADDED", isCustom: true };
    detail.template.looseNodes.push(node);
    model.templateLooseComposer = null;
    model.selectedTemplateNodeType = "DRAFT";
    model.selectedTemplateNodeId = node.id;
    model.templateInspectorOpen = true;
    markTemplateDirty(detail);
    render();
    showToast("自由节点已放到画布，请拖到合法父级完成吸附", "success");
  }

  function materializeLooseTemplateNode(detail, source, targetType, targetId) {
    const template = detail.template;
    const nodeType = source.node.nodeType;
    const target = templateNodeRecord(detail, targetType, targetId);
    const valid = (nodeType === "L0" && targetType === "TEMPLATE")
      || (nodeType === "L1" && ["TEMPLATE", "L0"].includes(targetType))
      || (nodeType === "L2" && targetType === "L1")
      || (nodeType === "FOCUS" && targetType === "L2")
      || (nodeType === "SERVICE" && targetType === "FOCUS");
    if (!target || !valid) {
      showToast("该节点类型不能吸附到这里，请拖到合法父级", "error");
      return false;
    }
    const identityErrors = validateTemplateNodeIdentity(template, {
      id: source.id,
      name: source.node.name,
      code: source.node.code,
    });
    if (Object.keys(identityErrors).length) {
      showToast(identityErrors.name || identityErrors.code, "error");
      return false;
    }
    if (nodeType === "SERVICE" && !list(template.scopes).some((scope) => scope.code === source.node.scopeCode)) {
      showToast("请先在属性中为安全技术服务选择有效作用域", "error");
      return false;
    }
    let createdId = "";
    if (nodeType === "L0" || nodeType === "L1") {
      const category = {
        id: uid("custom-category"),
        code: source.node.code,
        name: source.node.name,
        description: source.node.description || "",
        capabilityLevel: nodeType,
        level: nodeType === "L0" ? 1 : 2,
        parentId: nodeType === "L1" && targetType === "L0" ? target.id : null,
        sortOrder: list(template.categories).length,
        sourceType: "CUSTOM",
        changeAction: "ADDED",
        isCustom: true,
        originalParentId: null,
        currentParentId: nodeType === "L1" && targetType === "L0" ? target.id : null,
      };
      template.categories.push(category);
      createdId = category.id;
    } else if (nodeType === "L2") {
      const category = target.node;
      const capability = { id: uid("custom-capability"), code: source.node.code, name: source.node.name, description: source.node.description || "", capabilityLevel: "L2", categoryId: category.id, topCategoryId: category.parentId || null, weight: 1, sortOrder: list(template.capabilities).length, included: true, isCustom: true, isCritical: false, businessImportance: 3, riskUrgency: 3, sourceType: "CUSTOM", changeAction: "ADDED", originalParentId: null, currentParentId: category.id, changeReason: "自由节点吸附", focusIds: [] };
      template.capabilities.push(capability);
      createdId = capability.id;
      model.selectedTemplateCapabilityId = capability.id;
    } else if (nodeType === "FOCUS") {
      const capability = target.node;
      const focus = { id: uid("custom-focus"), code: source.node.code, name: source.node.name, description: source.node.description || "", capabilityId: capability.id, weight: 1, sortOrder: list(capability.focusIds).length, included: true, isCustom: true, isCritical: false, itemType: "FOCUS", sourceType: "CUSTOM", changeAction: "ADDED", originalParentId: null, currentParentId: capability.id, changeReason: "自由节点吸附", serviceMappingIds: [], platformEvidenceServiceIds: [], scoreItemIds: [] };
      const before = new Set(list(template.scoreItems).map((item) => item.id));
      addScoreItemForFocus(template, capability, focus, "FOCUS");
      capability.focusIds = list(capability.focusIds);
      capability.focusIds.push(focus.id);
      template.focuses.push(focus);
      detail.scoreEntries.push(...createBlankEntries({ scoreItems: list(template.scoreItems).filter((item) => !before.has(item.id)) }));
      createdId = focus.id;
      model.selectedTemplateCapabilityId = capability.id;
    } else if (nodeType === "SERVICE") {
      const focus = target.node;
      const capability = list(template.capabilities).find((item) => item.id === focus.capabilityId);
      const beforeMappings = new Set(list(template.focusServiceMappings).map((item) => item.id));
      const beforeScores = new Set(list(template.scoreItems).map((item) => item.id));
      captureFocusAssessmentBaseline(detail, focus);
      addScoreItemForFocus(template, capability, focus, "SERVICE", source.node.name, source.node.scopeCode, "ASSESSMENT_POINT", source.node.code);
      syncFocusAssessmentMode(detail, focus.id);
      const mapping = list(template.focusServiceMappings).find((item) => !beforeMappings.has(item.id));
      const service = mapping ? list(template.services).find((item) => item.id === mapping.serviceId) : null;
      if (service) service.description = source.node.description || "";
      detail.scoreEntries.push(...createBlankEntries({ scoreItems: list(template.scoreItems).filter((item) => !beforeScores.has(item.id)) }));
      createdId = mapping?.id || "";
      setTemplateNodeCollapsed("FOCUS", focus.id, false);
      model.selectedTemplateCapabilityId = focus.capabilityId;
    }
    template.looseNodes = list(template.looseNodes).filter((item) => item.id !== source.id);
    normalizeTemplateSortOrders(template);
    model.selectedTemplateNodeType = nodeType;
    model.selectedTemplateNodeId = createdId;
    markTemplateDirty(detail);
    render();
    showToast(`${source.node.name} 已吸附为${templateNodeLabel(nodeType, { name: "" }).trim()}`, "success");
    return true;
  }

  function moveArrayItemBefore(rows, sourceId, targetId) {
    const sourceIndex = rows.findIndex((item) => item.id === sourceId);
    if (sourceIndex < 0) return false;
    const [source] = rows.splice(sourceIndex, 1);
    const targetIndex = targetId ? rows.findIndex((item) => item.id === targetId) : rows.length;
    rows.splice(targetIndex < 0 ? rows.length : targetIndex, 0, source);
    return true;
  }

  function normalizeTemplateSortOrders(template) {
    const normalizeGroups = (rows, parentKey) => {
      const counts = new Map();
      rows.forEach((item) => {
        const key = text(parentKey(item));
        const order = counts.get(key) || 0;
        item.sortOrder = order;
        counts.set(key, order + 1);
      });
    };
    normalizeGroups(list(template.categories).filter((item) => categoryCapabilityLevel(item) === "L0"), () => "L0");
    normalizeGroups(list(template.categories).filter((item) => categoryCapabilityLevel(item) === "L1"), (item) => item.parentId || "ROOT");
    normalizeGroups(list(template.capabilities), (item) => item.categoryId || "ROOT");
    normalizeGroups(list(template.focuses), (item) => item.capabilityId || "ROOT");
    normalizeGroups(list(template.focusServiceMappings), (item) => item.focusId || "ROOT");
  }

  function ensureServiceScoreItemForMapping(detail, mapping) {
    const template = detail.template;
    if (mapping.serviceRole !== "ASSESSMENT_POINT") return null;
    const existing = list(template.scoreItems).find((item) => item.sourceMappingId === mapping.id);
    if (existing) return existing;
    const focus = list(template.focuses).find((item) => item.id === mapping.focusId);
    const capability = list(template.capabilities).find((item) => item.id === focus?.capabilityId);
    if (!focus || !capability) return null;
    const itemId = uid("custom-score");
    const item = bindScoreItemToCurrentGenericRubric({
      id: itemId,
      itemType: "SERVICE",
      capabilityId: capability.id,
      focusId: focus.id,
      serviceId: mapping.serviceId,
      scopeCode: mapping.scopeCode,
      scopeName: mapping.scopeName,
      weight: 1,
      sortOrder: list(template.scoreItems).filter((row) => row.focusId === focus.id).length,
      required: true,
      sourceType: "CUSTOM",
      serviceRole: "ASSESSMENT_POINT",
      sourceMappingId: mapping.id,
      elementWeights: { organization: 0.25, process: 0.25, tool: 0.25, data: 0.25 },
    });
    template.scoreItems.push(item);
    detail.scoreEntries.push(...createBlankEntries({ scoreItems: [item] }));
    focus.scoreItemIds = list(focus.scoreItemIds);
    if (!focus.scoreItemIds.includes(item.id)) focus.scoreItemIds.push(item.id);
    return item;
  }

  function syncFocusAssessmentMode(detail, focusId) {
    const template = detail.template;
    const focus = list(template.focuses).find((item) => item.id === focusId);
    const capability = list(template.capabilities).find((item) => item.id === focus?.capabilityId);
    if (!focus || !capability) return;
    const mappings = list(template.focusServiceMappings).filter((item) => item.focusId === focus.id);
    const assessmentMappings = mappings.filter((item) => item.serviceRole === "ASSESSMENT_POINT");
    const directItems = list(template.scoreItems).filter((item) => item.focusId === focus.id && item.itemType === "FOCUS");
    if (assessmentMappings.length) {
      const removedIds = new Set(directItems.map((item) => item.id));
      template.scoreItems = list(template.scoreItems).filter((item) => !removedIds.has(item.id));
      detail.scoreEntries = list(detail.scoreEntries).filter((entry) => !removedIds.has(entry.scoreItemId));
      focus.scoreItemIds = list(focus.scoreItemIds).filter((id) => !removedIds.has(id));
      focus.itemType = "SERVICE";
      assessmentMappings.forEach((mapping) => ensureServiceScoreItemForMapping(detail, mapping));
      return;
    }
    const serviceItemIds = new Set(list(template.scoreItems).filter((item) => item.focusId === focus.id && item.itemType === "SERVICE").map((item) => item.id));
    template.scoreItems = list(template.scoreItems).filter((item) => !serviceItemIds.has(item.id));
    detail.scoreEntries = list(detail.scoreEntries).filter((entry) => !serviceItemIds.has(entry.scoreItemId));
    focus.scoreItemIds = list(focus.scoreItemIds).filter((id) => !serviceItemIds.has(id));
    if (restoreFocusAssessmentBaseline(detail, focus)) return;
    focus.itemType = "FOCUS";
    if (!directItems.length) {
      const itemId = uid("custom-score");
      const item = bindScoreItemToCurrentGenericRubric({ id: itemId, itemType: "FOCUS", capabilityId: capability.id, focusId: focus.id, serviceId: null, scopeCode: null, scopeName: null, weight: 1, sortOrder: 0, required: true, sourceType: "CUSTOM", serviceRole: null, platformEvidenceServiceIds: mappings.filter((item) => item.serviceRole === "PLATFORM_EVIDENCE_REFERENCE").map((item) => item.serviceId), elementWeights: { organization: 0.25, process: 0.25, tool: 0.25, data: 0.25 } });
      template.scoreItems.push(item);
      detail.scoreEntries.push(...createBlankEntries({ scoreItems: [item] }));
      focus.scoreItemIds.push(item.id);
    }
  }

  function moveTemplateNode(detail, sourceType, sourceId, targetType, targetId) {
    const template = detail.template;
    const source = templateNodeRecord(detail, sourceType, sourceId);
    const target = templateNodeRecord(detail, targetType, targetId);
    if (!source || !target || (sourceType === targetType && sourceId === targetId)) return false;
    if (sourceType === "DRAFT") return materializeLooseTemplateNode(detail, source, targetType, targetId);
    const affectedFocusIds = new Set();
    if (sourceType === "SERVICE") affectedFocusIds.add(source.mapping.focusId);
    let moved = false;
    if (sourceType === "L0" && targetType === "L0") {
      moved = moveArrayItemBefore(template.categories, sourceId, targetId);
    } else if (sourceType === "L1" && ["L0", "L1"].includes(targetType)) {
      source.node.parentId = targetType === "L0" ? target.id : target.node.parentId || null;
      source.node.currentParentId = source.node.parentId;
      source.node.changeAction = source.node.changeAction === "ADDED" ? "ADDED" : "MOVED";
      moved = targetType === "L1" ? moveArrayItemBefore(template.categories, sourceId, targetId) : true;
    } else if (sourceType === "L2" && ["L1", "L2"].includes(targetType)) {
      const categoryId = targetType === "L1" ? target.id : target.node.categoryId;
      const category = list(template.categories).find((item) => item.id === categoryId);
      source.node.categoryId = categoryId;
      source.node.topCategoryId = category?.parentId || null;
      source.node.currentParentId = categoryId;
      source.node.changeAction = source.node.changeAction === "ADDED" ? "ADDED" : "MOVED";
      moved = targetType === "L2" ? moveArrayItemBefore(template.capabilities, sourceId, targetId) : true;
    } else if (sourceType === "FOCUS" && ["L2", "FOCUS"].includes(targetType)) {
      const nextCapabilityId = targetType === "L2" ? target.id : target.node.capabilityId;
      const previousCapabilityId = source.node.capabilityId;
      const previous = list(template.capabilities).find((item) => item.id === previousCapabilityId);
      const current = list(template.capabilities).find((item) => item.id === nextCapabilityId);
      source.node.capabilityId = nextCapabilityId;
      source.node.currentParentId = nextCapabilityId;
      source.node.changeAction = source.node.changeAction === "ADDED" ? "ADDED" : "MOVED";
      if (previous) previous.focusIds = list(previous.focusIds).filter((id) => id !== source.id);
      if (current && !list(current.focusIds).includes(source.id)) current.focusIds.push(source.id);
      list(template.scoreItems).filter((item) => item.focusId === source.id).forEach((item) => { item.capabilityId = nextCapabilityId; });
      moved = targetType === "FOCUS" ? moveArrayItemBefore(template.focuses, sourceId, targetId) : true;
    } else if (sourceType === "SERVICE" && ["FOCUS", "SERVICE"].includes(targetType)) {
      const nextFocusId = targetType === "FOCUS" ? target.id : target.mapping.focusId;
      const previousFocusId = source.mapping.focusId;
      const previous = list(template.focuses).find((item) => item.id === previousFocusId);
      const current = list(template.focuses).find((item) => item.id === nextFocusId);
      source.mapping.focusId = nextFocusId;
      source.mapping.currentParentId = nextFocusId;
      source.mapping.changeAction = source.mapping.changeAction === "ADDED" ? "ADDED" : "MOVED";
      if (previous) previous.serviceMappingIds = list(previous.serviceMappingIds).filter((id) => id !== source.id);
      if (current && !list(current.serviceMappingIds).includes(source.id)) current.serviceMappingIds.push(source.id);
      list(template.scoreItems).filter((item) => item.sourceMappingId === source.id).forEach((item) => {
        item.focusId = nextFocusId;
        item.capabilityId = current?.capabilityId || item.capabilityId;
      });
      moved = targetType === "SERVICE" ? moveArrayItemBefore(template.focusServiceMappings, sourceId, targetId) : true;
      affectedFocusIds.add(previousFocusId);
      affectedFocusIds.add(nextFocusId);
    }
    if (!moved) {
      showToast("该节点不能移动到目标位置", "error");
      return false;
    }
    if (sourceType === "L1") {
      const capabilityIds = new Set(list(template.capabilities).filter((item) => item.categoryId === source.id).map((item) => item.id));
      list(template.focuses).filter((item) => capabilityIds.has(item.capabilityId)).forEach((item) => affectedFocusIds.add(item.id));
    } else if (sourceType === "L2") {
      list(template.focuses).filter((item) => item.capabilityId === source.id).forEach((item) => affectedFocusIds.add(item.id));
    } else if (sourceType === "FOCUS") {
      affectedFocusIds.add(source.id);
    }
    enforceTemplateServiceRoles(detail, affectedFocusIds);
    if (template.type === "custom") refreshCustomTemplateRubrics(template, model.workspace?.template);
    normalizeTemplateSortOrders(template);
    model.selectedTemplateNodeType = sourceType;
    model.selectedTemplateNodeId = sourceId;
    expandTemplateAncestors(detail, source);
    markTemplateDirty(detail);
    render();
    animateTemplateNodeDrop(sourceType, sourceId);
    showToast(`${templateNodeLabel(sourceType, source.node)} 已移动，全部下级随节点保留`, "success");
    return true;
  }

  function siblingTemplateNodes(detail, record) {
    const template = detail.template;
    if (["TEMPLATE", "DRAFT"].includes(record.type)) return [];
    if (record.type === "L0") return byTemplateOrder(list(template.categories).filter((item) => categoryCapabilityLevel(item) === "L0")).map((node) => ({ type: "L0", id: node.id }));
    if (record.type === "L1") return byTemplateOrder(list(template.categories).filter((item) => categoryCapabilityLevel(item) === "L1" && (item.parentId || "") === (record.node.parentId || ""))).map((node) => ({ type: "L1", id: node.id }));
    if (record.type === "L2") return byTemplateOrder(list(template.capabilities).filter((item) => item.included !== false && item.categoryId === record.node.categoryId)).map((node) => ({ type: "L2", id: node.id }));
    if (record.type === "FOCUS") return byTemplateOrder(list(template.focuses).filter((item) => item.included !== false && item.capabilityId === record.node.capabilityId)).map((node) => ({ type: "FOCUS", id: node.id }));
    return byTemplateOrder(list(template.focusServiceMappings).filter((item) => item.focusId === record.mapping.focusId)).map((mapping) => ({ type: "SERVICE", id: mapping.id }));
  }

  function moveSelectedTemplateNode(detail, direction) {
    const selected = selectedTemplateNode(detail);
    if (!selected) return;
    const siblings = siblingTemplateNodes(detail, selected);
    const index = siblings.findIndex((item) => item.id === selected.id);
    const target = siblings[index + (Number(direction) < 0 ? -1 : 1)];
    model.templateContextMenu = null;
    if (!target) {
      showToast(Number(direction) < 0 ? "已经位于当前层级最前" : "已经位于当前层级最后", "info");
      return;
    }
    moveTemplateNode(detail, selected.type, selected.id, target.type, target.id);
  }

  function removeServiceMapping(detail, mappingId) {
    const template = detail.template;
    const mapping = list(template.focusServiceMappings).find((item) => item.id === mappingId);
    if (!mapping) return;
    const focusId = mapping.focusId;
    const transient = removeTransientTemplateChangeLog(template, mapping);
    if (!transient) {
      template.changeLog = list(template.changeLog);
      template.changeLog.push({
        objectType: "SERVICE",
        objectId: mapping.id,
        sourceType: mapping.sourceType || "DICTIONARY",
        changeAction: "REMOVED",
        originalParentId: mapping.originalParentId || focusId,
        currentParentId: null,
        changedAt: nowLabel(),
        snapshot: clone(mapping),
      });
    }
    const scoreItemIds = new Set(list(template.scoreItems).filter((item) => item.sourceMappingId === mappingId).map((item) => item.id));
    template.focusServiceMappings = list(template.focusServiceMappings).filter((item) => item.id !== mappingId);
    template.scoreItems = list(template.scoreItems).filter((item) => !scoreItemIds.has(item.id));
    detail.scoreEntries = list(detail.scoreEntries).filter((entry) => !scoreItemIds.has(entry.scoreItemId));
    const focus = list(template.focuses).find((item) => item.id === focusId);
    if (focus) {
      focus.serviceMappingIds = list(focus.serviceMappingIds).filter((id) => id !== mappingId);
      focus.platformEvidenceServiceIds = list(focus.platformEvidenceServiceIds).filter((id) => id !== mapping.serviceId);
      focus.scoreItemIds = list(focus.scoreItemIds).filter((id) => !scoreItemIds.has(id));
    }
    if (!list(template.focusServiceMappings).some((item) => item.serviceId === mapping.serviceId)) {
      template.services = list(template.services).filter((item) => item.id !== mapping.serviceId);
    }
    syncFocusAssessmentMode(detail, focusId);
    if (transient) restoreStandardRecordChangeAction("FOCUS", focus);
  }

  function removeTemplateCapability(detail, capabilityId) {
    const template = detail.template;
    const capability = list(template.capabilities).find((item) => item.id === capabilityId);
    if (!capability) return;
    const focusIds = new Set(list(template.focuses).filter((item) => item.capabilityId === capabilityId).map((item) => item.id));
    const mappings = list(template.focusServiceMappings).filter((item) => focusIds.has(item.focusId));
    const removedMappingIds = new Set(mappings.map((item) => item.id));
    const removedServiceIds = new Set(mappings.map((item) => item.serviceId).filter(Boolean));
    const removedScoreItemIds = new Set(list(template.scoreItems).filter((item) => item.capabilityId === capabilityId || focusIds.has(item.focusId)).map((item) => item.id));
    const transient = removeTransientTemplateChangeLog(template, capability);
    if (!transient) {
      template.changeLog = list(template.changeLog);
      template.changeLog.push({
        objectType: "L2",
        objectId: capability.id,
        sourceType: capability.sourceType || "DICTIONARY",
        changeAction: "REMOVED",
        originalParentId: capability.originalParentId || capability.categoryId || null,
        currentParentId: null,
        changedAt: nowLabel(),
        snapshot: clone(capability),
      });
      capability.included = false;
      capability.changeAction = "REMOVED";
      capability.currentParentId = null;
      capability.focusIds = [];
    } else {
      template.capabilities = list(template.capabilities).filter((item) => item.id !== capabilityId);
    }
    template.focuses = list(template.focuses).filter((item) => !focusIds.has(item.id));
    template.focusServiceMappings = list(template.focusServiceMappings).filter((item) => !removedMappingIds.has(item.id));
    template.scoreItems = list(template.scoreItems).filter((item) => !removedScoreItemIds.has(item.id));
    detail.scoreEntries = list(detail.scoreEntries).filter((entry) => !removedScoreItemIds.has(entry.scoreItemId));
    const remainingServiceIds = new Set(list(template.focusServiceMappings).map((item) => item.serviceId).filter(Boolean));
    template.services = list(template.services).filter((item) => !removedServiceIds.has(item.id) || remainingServiceIds.has(item.id));
    normalizeTemplateSortOrders(template);
    markTemplateDirty(detail);
    render();
  }

  function removeSelectedTemplateNode(detail) {
    const selected = selectedTemplateNode(detail);
    if (!selected) return;
    model.templateContextMenu = null;
    if (selected.type === "TEMPLATE") return;
    if (isolated() && selected.type === "L2") {
      const children = detail.template.focuses.filter((item) => item.capabilityId === selected.id);
      const points = detail.template.scoreItems.filter((item) => item.capabilityId === selected.id);
      if (!window.confirm("本次从候选范围移除 1 个 L2、" + children.length + " 个关注点、" + points.length
          + " 个评估点。原模板和已有评分不变。确认移除？")) return;
    }
    if (selected.type === "DRAFT") {
      detail.template.looseNodes = list(detail.template.looseNodes).filter((item) => item.id !== selected.id);
      model.selectedTemplateNodeType = "";
      model.selectedTemplateNodeId = "";
      markTemplateDirty(detail);
      render();
      showToast("自由节点已移除", "success");
      return;
    }
    if (selected.type === "L0" && list(detail.template.categories).some((item) => item.parentId === selected.id)) {
      showToast("请先把该 L0 下的能力 L1 移动到其他 L0 或根目录", "error");
      return;
    }
    if (selected.type === "L1" && list(detail.template.capabilities).some((item) => item.included !== false && item.categoryId === selected.id)) {
      showToast("请先把该 L1 下的能力 L2 移动到其他 L1", "error");
      return;
    }
    model.selectedTemplateNodeType = "";
    model.selectedTemplateNodeId = "";
    if (["L0", "L1"].includes(selected.type)) removeCustomCategory(detail, selected.id);
    if (selected.type === "L2") removeTemplateCapability(detail, selected.id);
    if (selected.type === "FOCUS") removeCustomFocus(detail, selected.id);
    if (selected.type === "SERVICE") {
      removeServiceMapping(detail, selected.id);
      markTemplateDirty(detail);
      render();
    }
  }

  function updateTemplateServiceMappingRole(detail, mapping, role) {
    const template = detail.template;
    const focus = list(template.focuses).find((item) => item.id === mapping.focusId);
    if (!focus) return "";
    role = requiredTemplateServiceRoleForFocus(template, focus);
    mapping.serviceRole = role;
    mapping.changeAction = mapping.changeAction === "ADDED" ? "ADDED" : "MODIFIED";
    if (role === "ASSESSMENT_POINT") {
      focus.platformEvidenceServiceIds = list(focus.platformEvidenceServiceIds).filter((id) => id !== mapping.serviceId);
      ensureServiceScoreItemForMapping(detail, mapping);
    } else {
      const removedIds = new Set(list(template.scoreItems).filter((item) => item.sourceMappingId === mapping.id).map((item) => item.id));
      template.scoreItems = list(template.scoreItems).filter((item) => !removedIds.has(item.id));
      detail.scoreEntries = list(detail.scoreEntries).filter((entry) => !removedIds.has(entry.scoreItemId));
      focus.scoreItemIds = list(focus.scoreItemIds).filter((id) => !removedIds.has(id));
      focus.platformEvidenceServiceIds = list(focus.platformEvidenceServiceIds);
      if (!focus.platformEvidenceServiceIds.includes(mapping.serviceId)) focus.platformEvidenceServiceIds.push(mapping.serviceId);
    }
    syncFocusAssessmentMode(detail, focus.id);
    return role;
  }

  function enforceTemplateServiceRolesForFocus(detail, focusId) {
    const template = detail.template;
    const focus = list(template.focuses).find((item) => item.id === focusId);
    if (!focus) return 0;
    const requiredRole = requiredTemplateServiceRoleForFocus(template, focus);
    let corrected = 0;
    list(template.focusServiceMappings).filter((item) => item.focusId === focus.id).forEach((mapping) => {
      if (mapping.serviceRole === requiredRole) return;
      updateTemplateServiceMappingRole(detail, mapping, requiredRole);
      corrected += 1;
    });
    syncFocusAssessmentMode(detail, focus.id);
    return corrected;
  }

  function enforceTemplateServiceRoles(detail, focusIds = null) {
    const targets = focusIds
      ? [...focusIds].filter(Boolean)
      : list(detail?.template?.focuses).map((item) => item.id);
    return [...new Set(targets)].reduce(
      (total, focusId) => total + enforceTemplateServiceRolesForFocus(detail, focusId),
      0,
    );
  }

  async function validateTemplate(detail) {
    detail.template.name = detail.project.templateWorkspace
      ? standardCustomTemplateName(detail.template.name)
      : standardProjectTemplateName(detail.project.name);
    detail.project.templateName = detail.template.name;
    if (detail.project.templateWorkspace) detail.project.name = detail.template.name;
    if (isolated()) {
      if (detail.project.status !== "template_configuring") return;
      return submit(detail, "activate", { template: clone(detail.template) }, detail.project.templateWorkspace ? "template" : "scoring");
    }
    const validationContext = {
      projectId: text(detail.project.id),
      calculationRevision: Number(detail.calculationRevision || 0),
      templateRenderRevision: Number(detail.templateRenderRevision || 0),
    };
    const response = await window.sapdDataClient?.validateMaturityTemplate?.(detail.template);
    const validation = unwrap(response);
    if (
      model.details[validationContext.projectId] !== detail
      || Number(detail.calculationRevision || 0) !== validationContext.calculationRevision
      || Number(detail.templateRenderRevision || 0) !== validationContext.templateRenderRevision
    ) {
      showToast("模板内容已在校验期间发生变化，请重新校验", "error");
      return false;
    }
    const previousDetail = clone(detail);
    detail.validation = validation;
    model.validation = validation;
    if (validation?.valid) {
      detail.template.status = "validated";
      if (validation.snapshotId) detail.template.snapshotId = validation.snapshotId;
      detail.template.publishedAt = nowLabel();
      detail.project.templateSnapshotId = detail.template.snapshotId;
      if (detail.project.templateWorkspace) {
        detail.template.librarySourceType = "TEMPLATE_MANAGER";
        detail.project.status = "template_ready";
        detail.project.statusLabel = PROJECT_STATUS_NAMES.template_ready;
      } else {
        detail.template.librarySourceType = "PROJECT";
        detail.template.publishedFromProjectId = detail.project.id;
        detail.template.publishedFromProjectName = detail.project.name;
        if (detail.project.status === "template_configuring") detail.project.status = "scoring";
        detail.project.statusLabel = PROJECT_STATUS_NAMES[detail.project.status] || detail.project.status;
      }
      if (!touchDetail(detail, { invalidateResult: true, invalidateReport: true })) {
        Object.keys(detail).forEach((key) => delete detail[key]);
        Object.assign(detail, previousDetail, { localSaveState: "error" });
        render();
        showToast("模板校验结果未保存，请检查本地存储空间后重试", "error");
        return false;
      }
      render();
      showToast(detail.project.templateWorkspace ? "模板校验通过，已保存到首页模板管理" : "模板校验通过，已保存；模板管理已同步项目来源", "success");
      return true;
    }
    render();
    showToast(list(validation?.errors)[0]?.message || "模板校验未通过", "error");
    return false;
  }

  async function exportTemplateRecord(template, detail = null) {
    try {
      const response = await window.sapdDataClient?.exportMaturityTemplateExchange?.(template);
      const exported = unwrap(response);
      if (!exported?.ok) throw new Error(exported?.message || list(exported?.validation?.errors)[0]?.message || "模板结构导出失败");
      if (detail) {
        detail.exchangeBatches = list(detail.exchangeBatches);
        detail.exchangeBatches.push(exported.batch);
        persistDetail(detail);
      }
      const outputPath = configuredExportPath(exported);
      if (!outputPath) {
        const fileName = exported.fileName || `${safeFileName(template.name || template.id)}-业务模板.xlsx`;
        downloadBlob(workbookBlob(exported.package), fileName, exported.mimeType || XLSX_MIME);
      }
      showToast(outputPath ? `${template.type === "base" ? "标准" : "自定义"}模板已保存到：${outputPath}` : `${template.type === "base" ? "标准" : "自定义"}模板 XLSX 已下载`, "success");
    } catch (error) {
      showToast(error?.message || "模板结构导出失败", "error");
    }
  }

  async function exportTemplate(detail) {
    return exportTemplateRecord(detail.template, detail);
  }

  async function previewTemplateExchange(exchange) {
    const inspect = async (confirmAllScopes) =>
      unwrap(await window.sapdDataClient?.importMaturityTemplateExchange?.(exchange, { confirmAllScopes }));
    let imported = await inspect(false);
    let confirmAllScopes = false;
    const errors = list(imported?.rowErrors);
    const unresolved = errors.filter((issue) => issue.code === "legacy_scope");
    if (unresolved.length && unresolved.length === errors.length) {
      const rows = unresolved.map((issue) => issue.row).join("、");
      confirmAllScopes = window.confirm("旧表第 " + rows + " 行没有记录作用域。确定将这些映射全部新建为 ALL？"
        + "此操作无法还原原有作用域。取消后可在新版表中逐行补齐。");
      if (!confirmAllScopes) return null;
      imported = await inspect(true);
    }
    if (!imported?.ok) {
      const problem = list(imported?.rowErrors).find((issue) => issue.code !== "legacy_scope") || errors[0];
      throw new Error((problem?.row ? "第 " + problem.row + " 行 · " : "") + (problem?.message || "导入模板校验未通过"));
    }
    return { imported, confirmAllScopes };
  }

  async function importTemplateToLibrary(file) {
    try {
      const exchange = await workbookExchange(file);
      const preview = await previewTemplateExchange(exchange);
      if (!preview) return;
      const { imported, confirmAllScopes } = preview;
      const duplicates = templateLibraryRecords().filter(({ template }) =>
        template.name === imported.template.name || template.snapshotId === imported.template.snapshotId);
      const conflicts = duplicates.length ? "已有同名或同结构版本 " + duplicates.length + " 个，将另存且不覆盖。\n" : "";
      if (!window.confirm(conflicts + "新增独立模板草稿「" + imported.template.name + "」 · " + imported.template.stats.scoreItems
          + " 个评估点 · " + imported.template.scopes.length + " 个作用域。将使用通用判据和默认权重，不带入评分或原标识。")) return;
      if (isolated()) return createIsolated("template_import", { exchange, confirmAllScopes });
      const store = safeStore();
      imported.template.id = uid("imported-template");
      store.templateLibrary = list(store.templateLibrary);
      const hydratedTemplate = hydrateStandardTemplateDefinitions({ ...imported.template, name: standardCustomTemplateName(imported.template?.name), type: "custom" }, model.workspace?.template);
      store.templateLibrary.push({ template: compactTemplateForLocalStorage(hydratedTemplate), importedAt: nowLabel(), sourceTemplateType: imported.sourceTemplateType || "custom", librarySourceType: "XLSX_IMPORT" });
      store.templateImportBatches = list(store.templateImportBatches);
      store.templateImportBatches.push({ ...imported.batch, importedAt: nowLabel(), sourceTemplateType: imported.sourceTemplateType || "custom" });
      if (!writeStore(store)) throw new Error("模板导入结果未保存，请检查本地存储空间后重试");
      model.templateManagerView = "custom";
      showToast("自定义业务模板已导入：评分标题和评分列已保留，评分数据单元格为空。", "success");
    } catch (error) {
      showToast(error?.message || "模板导入失败", "error");
    }
  }

  async function importTemplate(detail, file) {
    if (detail.project.status !== "template_configuring" || detail.project.binding || hasAssessmentInput(detail)
        || detail.project.readOnly || immutable(detail) || detail.result) {
      showToast("已有评估依据或录入内容，请另建空白项目调整模板。", "error");
      return;
    }
    const importContext = {
      projectId: text(detail?.project?.id),
      calculationRevision: Number(detail?.calculationRevision || 0),
      templateSnapshotId: text(detail?.template?.snapshotId),
    };
    try {
      const exchange = await workbookExchange(file);
      if (
        model.details[importContext.projectId] !== detail
        || Number(detail.calculationRevision || 0) !== importContext.calculationRevision
        || text(detail.template?.snapshotId) !== importContext.templateSnapshotId
      ) throw new Error("导入期间项目已被修改，本次模板结果未应用，请重新选择文件");
      const preview = await previewTemplateExchange(exchange);
      if (!preview) return;
      if (
        model.details[importContext.projectId] !== detail
        || Number(detail.calculationRevision || 0) !== importContext.calculationRevision
        || text(detail.template?.snapshotId) !== importContext.templateSnapshotId
      ) throw new Error("导入期间项目已被修改，本次模板结果未应用，请重新选择文件");
      const { imported } = preview;
      if (activeDetail() !== detail || !window.confirm("替换当前候选范围 · 评估点 " + detail.template.scoreItems.length
          + " → " + imported.template.scoreItems.length + " · " + imported.template.scopes.length
          + " 个作用域。将使用通用判据和默认权重，校验保存后才可评分。")) return;
      const candidate = { ...imported.template, id: detail.template.id, name: detail.template.name, type: "custom", status: "draft" };
      if (isolated()) return submit(detail, "candidate", { template: candidate }, "template");
      const importedDetail = clone(detail);
      importedDetail.template = candidate;
      importedDetail.project.templateId = importedDetail.template.id || uid("custom-template");
      importedDetail.project.templateName = importedDetail.template.name;
      importedDetail.project.templateType = "custom";
      importedDetail.project.templateSnapshotId = importedDetail.template.snapshotId;
      importedDetail.project.status = "template_configuring";
      importedDetail.scoreEntries = [];
      importedDetail.validation = imported.validation;
      importedDetail.exchangeBatches = list(importedDetail.exchangeBatches);
      importedDetail.exchangeBatches.push({ ...imported.batch, rowErrors: list(imported.rowErrors) });
      if (!touchDetail(importedDetail, { invalidateResult: true, invalidateReport: true })) {
        detail.localSaveState = "error";
        throw new Error("模板导入结果未保存，请检查本地存储空间后重试");
      }
      Object.keys(detail).forEach((key) => delete detail[key]);
      Object.assign(detail, importedDetail);
      render();
      showToast("候选结构已导入，请核对并校验保存。", "success");
    } catch (error) {
      showToast(error?.message || "模板导入失败", "error");
    }
  }

  async function exportScoreExchange(detail) {
    try {
      if (isolated()) {
        await flushWrites(detail);
        const data = persistentStore()
          ? unwrap(await window.sapdDataClient.exportMaturityScoreExchange(projectRequest(detail)))
          : await command(detail, "score_export");
        if (!data?.ok) {
          rememberConflict(detail, data);
          throw new Error(data?.message || "评分文件导出失败");
        }
        if (activeDetail() !== detail) return;
        const path = configuredExportPath(data);
        if (path) showToast(`评分表已保存到：${path}`, "success");
        else downloadBlob(workbookBlob(data.package), data.fileName, XLSX_MIME);
        return;
      }
      const response = await window.sapdDataClient?.exportMaturityScoreExchange?.({ project: detail.project, template: detail.template, scoreEntries: detail.scoreEntries });
      const exported = unwrap(response);
      if (!exported?.ok) throw new Error(list(exported?.validation?.errors)[0]?.message || "评分文件导出失败");
      detail.exchangeBatches = list(detail.exchangeBatches);
      detail.exchangeBatches.push(exported.batch);
      persistDetail(detail);
      const outputPath = configuredExportPath(exported);
      if (!outputPath) downloadBlob(workbookBlob(exported.package), exported.fileName || `${safeFileName(detail.project.name)}-评分表.xlsx`, exported.mimeType || XLSX_MIME);
      showToast(outputPath ? `评分表已保存到：${outputPath}` : "评分表已下载，可填写适用性、四维评分和目标等级", "success");
    } catch (error) {
      showToast(error?.message || "评分文件导出失败", "error");
    }
  }

  function scoreChangeText(before, after) {
    const result = [];
    const delta = (label, lhs, rhs) => {
      if (lhs !== rhs) result.push(label + " " + (lhs || "空") + " → " + (rhs || "空"));
    };
    delta("适用性", before.isApplicable ? "适用" : "不适用", after.isApplicable ? "适用" : "不适用");
    for (const [key, label] of DIMENSIONS) {
      delta("当前" + label, before.elements[key], after.elements[key]);
      delta("当前" + label + "说明", before.dimensionNotes[key], after.dimensionNotes[key]);
      delta("目标" + label, before.targetElements[key], after.targetElements[key]);
      delta("目标" + label + "说明", before.targetDimensionNotes[key], after.targetDimensionNotes[key]);
    }
    delta("备注", before.note, after.note);
    delta("不适用原因", before.naReason, after.naReason);
    return result.join("，");
  }

  // The shell and the workbench may repaint the same route while a file is being
  // checked. Keep the native modal outside either replaceable subtree.
  function mountMaturityDialog(dialog, detail) {
    model.exchangeDialog?.dialog.close();
    const session = { dialog, detail, route: normalizedRoute(), tab: model.activeTab };
    model.exchangeDialog = session;
    (document.body || model.root).append(dialog);
    dialog.addEventListener("close", () => {
      if (model.exchangeDialog === session) model.exchangeDialog = null;
      dialog.remove();
    }, { once: true });
  }

  function closeDepartedDialog() {
    const session = model.exchangeDialog;
    if (session && (!model.root || session.route !== normalizedRoute() || session.tab !== model.activeTab ||
        activeDetail() !== session.detail)) session.dialog.close();
  }

  function scoreImportButton(previous) {
    if (previous?.isConnected) return previous;
    const selector = '[data-maturity-action="trigger-score-import"]';
    return model.root?.querySelector(selector) || document.querySelector("#maturityShellHeaderActions " + selector);
  }

  async function scorePreview(detail, file) {
    if (!canScore(detail)) return;
    const returnFocus = model.importTrigger;
    const route = normalizedRoute();
    const dialog = document.createElement("dialog");
    dialog.className = "maturity-v43-exchange";
    dialog.setAttribute("aria-labelledby", "maturityExchangeTitle");
    dialog.innerHTML = `<header><h3 id="maturityExchangeTitle">核对评分文件</h3>
      <button type="button" class="maturity-v1-button is-secondary" data-cancel>取消</button></header>
      <p>${escapeHtml(file.name)} → ${escapeHtml(detail.project.name)} · ${escapeHtml(detail.template.name)}</p>
      <div class="maturity-v43-filter"><label><input type="checkbox" data-partial />仅导入已填写的行</label>
        <label>有歧义的其他说明 <select data-notes><option value="keep">维持原字段</option>
          <option value="replace">替换为非空文件文字</option><option value="clear">清空目标字段</option>
        </select></label><button type="button" class="maturity-v1-button is-secondary" data-switch>切换文件</button></div>
      <p role="status" aria-live="polite"></p><div class="maturity-v43-differences" tabindex="0"></div>
      <footer><label><input type="checkbox" data-verify />来源未核实，我已核对目标项目和差异</label>
      <button type="button" class="maturity-v1-button is-primary" data-commit disabled>确认导入有效变更</button></footer>`;
    mountMaturityDialog(dialog, detail);
    const get = (selector) => dialog.querySelector(selector);
    const commit = get("[data-commit]");
    const verify = get("[data-verify]");
    const status = get('[role="status"]');
    const table = get(".maturity-v43-differences");
    let turn = 0, preview, exchange, revision, requestId, writing = false;
    const existing = () => model.root && dialog.isConnected && dialog.open !== false && normalizedRoute() === route && activeDetail() === detail;
    const currentRevision = () => [detail.project.revision, detail.calculationRevision, detail.project.binding].join("/");
    const options = () => ({ exchange, partial: get("[data-partial]").checked, notePolicy: get("[data-notes]").value });
    const update = () => { commit.disabled = writing || !preview?.ok || !preview?.batch?.changedCount
        || (!preview.batch.sourceVerified && !verify.checked); };
    const cancel = () => { if (!writing) dialog.close(); };
    dialog.addEventListener("close", () => {
      if (model.root && !model.exchangeDialog && activeDetail() === detail && normalizedRoute() === route)
        scoreImportButton(returnFocus)?.focus();
    }, { once: true });
    dialog.addEventListener("cancel", (event) => { if (writing) event.preventDefault(); });
    get("[data-cancel]").onclick = cancel;
    get("[data-switch]").onclick = () => {
      if (writing) return;
      cancel();
      scoreImportButton(returnFocus)?.click();
    };
    dialog.showModal();
    async function refresh() {
      const token = ++turn;
      preview = null;
      requestId = uid("score-upload");
      verify.checked = false;
      update();
      status.textContent = "正在核对文件，尚未写入。";
      table.textContent = "";
      try {
        await flushWrites(detail);
        revision = currentRevision();
        exchange ||= await workbookExchange(file);
        if (!existing() || turn !== token) return;
        let receipt;
        try {
          receipt = isolated() ? await command(detail, "score_import", options())
            : unwrap(await window.sapdDataClient.importMaturityScoreExchange({ project: detail.project, template: detail.template,
              scoreEntries: detail.scoreEntries, ...options() }));
        } catch (error) {
          if (!error.receipt?.batch) throw error;
          receipt = error.receipt;
        }
        if (!existing() || turn !== token) return;
        if (revision !== currentRevision()) throw new Error("项目已变化，请重新预览。");
        preview = receipt;
        const batch = preview.batch || {};
        verify.parentElement.hidden = Boolean(batch.sourceVerified);
        status.textContent = `有效 ${batch.successCount || 0} · 变化 ${batch.changedCount || 0} · 错误 ${batch.failureCount || 0} · 跳过 ${batch.skippedCount || 0} · 实际写入 0`
          + (batch.sourceVerified ? " · 已核对导出登记" : " · 来源未核实");
        if (batch.fileTemplateName && batch.fileTemplateName !== batch.templateName)
          status.textContent += " · 旧名 " + batch.fileTemplateName + " → " + batch.templateName;
        table.innerHTML = list(preview.rowErrors).map((error) => `<p role="alert">第 ${Number(error.row || 0)} 行 · ${escapeHtml(error.message)}</p>`).join("")
          + list(preview.noteChecks).map((note) => `<p>第 ${note.row} 行 · 核对${note.field === "naReason" ? "不适用原因" : "备注"} · 原备注 ${escapeHtml(note.note || "空")}，原原因 ${escapeHtml(note.naReason || "空")}，文件 ${escapeHtml(note.fileText || "空")}</p>`).join("")
          + list(preview.changes).map((change) => `<article><strong>第 ${change.row} 行 · ${escapeHtml(change.path)}${change.manual ? " · 含手动调整" : ""}</strong><p>${escapeHtml(scoreChangeText(change.before, change.after))}</p></article>`).join("");
        if (!table.textContent) table.textContent = "没有可提交的变更。原评分和原有问题保持不变。";
        update();
      } catch (error) {
        if (existing() && turn === token) status.textContent = error.message || "文件核对失败，未写入。";
      }
    }
    get("[data-partial]").onchange = refresh;
    get("[data-notes]").onchange = refresh;
    verify.onchange = update;
    commit.onclick = async () => {
      if (commit.disabled || writing || !existing()) return;
      writing = true;
      dialog.querySelectorAll("input, select, button").forEach((el) => el.disabled = true);
      try {
        await flushWrites(detail);
        if (!existing() || revision !== currentRevision()) throw new Error("项目已变化，请取消后重新预览。");
        if (isolated()) {
          const response = await command(detail, "score_import", { ...options(), requestId, confirm: true,
            confirmSource: verify.checked, preview: preview.preview });
          if (!existing() || !replaceDetail(detail, response.detail)) return;
        } else {
          await applyLegacyImport(detail, file, preview);
        }
        const failures = Number(preview.batch.failureCount || 0);
        const written = Number(preview.batch.changedCount || 0);
        const message = "实际写入 " + written + " 个评估点" + (failures ? "，待修正 " + failures + " 行" : "");
        detail.scoreImportNotice = { tone: failures ? "info" : "success", message };
        dialog.close();
        render();
        showToast(message, failures ? "info" : "success");
      } catch (error) {
        status.textContent = error.message;
      } finally {
        writing = false;
        dialog.querySelectorAll("input, select, button").forEach((el) => el.disabled = false);
        update();
      }
    };
    await refresh();
  }

  async function importScoreExchange(detail, file) {
    if (!canScore(detail)) return;
    await scorePreview(detail, file);
  }

  async function applyLegacyImport(detail, file, imported) {
    if (!imported?.ok || !imported.batch?.changedCount) throw new Error("没有可导入的变更。");
    const importedDetail = clone(detail);
    importedDetail.exchangeBatches = list(importedDetail.exchangeBatches);
    importedDetail.exchangeBatches.push({ ...imported.batch, written: imported.batch.changedCount, rowErrors: list(imported.rowErrors) });
    importedDetail.scoreImportIssues = list(imported.rowErrors);
    importedDetail.scoreEntries = normalizeScoreEntries(list(imported.scoreEntries));
    const successes = Number(imported.batch.changedCount);
    const failures = Number(imported.batch.failureCount);
    const message = failures ? `实际写入 ${successes} 个评估点，待修正 ${failures} 行` : `评分文件上传成功，实际写入 ${successes} 个评估点`;
    importedDetail.scoreImportNotice = { tone: failures ? "info" : "success", message };
    appendProjectHistory(importedDetail, "SCORE_FILE_IMPORTED", "上传评分文件", file.name + " · " + message);
    if (!touchDetail(importedDetail, { invalidateResult: true, invalidateReport: true })) {
      detail.localSaveState = "error";
      throw new Error("评分导入结果未保存，请检查本地存储空间后重试");
    }
    Object.keys(detail).forEach((key) => delete detail[key]);
    Object.assign(detail, importedDetail);
    await calculateDetail(detail, { silent: true });
  }

  const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  async function workbookExchange(file) {
    if (!file || !/\.xlsx$/i.test(file.name || "")) throw new Error("请选择 XLSX 文件");
    const workbookBase64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("XLSX 文件读取失败"));
      reader.onload = () => resolve(text(reader.result).split(",", 2)[1] || "");
      reader.readAsDataURL(file);
    });
    if (!workbookBase64) throw new Error("XLSX 文件内容为空");
    return { fileName: file.name, workbookBase64, mimeType: file.type || XLSX_MIME };
  }

  function workbookBlob(exchangePackage) {
    const encoded = text(exchangePackage?.workbookBase64);
    if (!encoded) throw new Error("未能获取可下载的 XLSX 文件");
    const binary = window.atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return new Blob([bytes], { type: exchangePackage?.mimeType || XLSX_MIME });
  }

  function safeFileName(value) {
    return text(value || "maturity-template").replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, "-").slice(0, 80) || "maturity-template";
  }

  function downloadBlob(content, fileName, type) {
    const blob = content instanceof Blob ? content : new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  function configuredExportPath(exported) {
    return text(exported?.outputPath || exported?.output_path || exported?.export?.outputPath || exported?.export?.output_path).trim();
  }

  async function generateReport(detail) {
    if (immutable(detail)) return;
    if (isolated()) return publishReport(detail, "formal");
    if (!detail || model.reportGenerating) return;
    // A persisted result can predate the current seed/template payload. Build
    // the report from the live project, template and score entries when the
    // derived result is marked stale or has no calculation run; a valid live
    // result keeps the existing report persistence retry path intact.
    const calculationRun = detail.result?.calculationRun || {};
    if (detail.resultStale || !detail.result?.ok || !text(calculationRun.inputHash) || !text(calculationRun.resultHash)) {
      const currentResult = await calculateDetail(detail, { silent: true });
      if (!currentResult || detail.resultStale) {
        showToast("当前评估结果尚未刷新完成，请稍后重试", "error");
        return;
      }
    }
    if (!formalAssessmentReady(detail)) {
      showToast("请先完成全部适用评估点并正式完成评估，再生成评估报告", "error");
      return;
    }
    if (
      detail.reportLocalPersistencePending === true
      && !detail.reportNarrativeDirty
      && reportExportReady(detail.report)
      && reportMatchesCurrentAssessment(detail, detail.report)
    ) {
      if (persistDetail(detail)) {
        detail.reportLocalPersistencePending = false;
        showToast("评估报告已生成，本地工作区已恢复保存。", "success");
      } else {
        showToast("评估报告已生成，但本地工作区仍保存失败；请保持当前页面，并在本地存储恢复后重试。", "error");
      }
      return;
    }
    const updateMode = reportPreviouslyGenerated(detail);
    const narrative = { ...defaultReportNarrative(), ...(detail.reportNarrative || {}) };
    const roadmap = improvementRoadmapRows(detail);
    const reportInputSnapshot = JSON.stringify({ narrative, roadmap });
    const reportContext = {
      projectId: detail.project.id,
      project: detail.project,
      status: detail.project.status,
      readOnly: detail.project.readOnly,
      calculationRevision: Number(detail.calculationRevision || 0),
    };
    model.reportGenerating = true;
    render();
    try {
      const response = await window.sapdDataClient?.createMaturityReport?.({ project: detail.project, template: detail.template, scoreEntries: detail.scoreEntries, narrative, improvementRoadmap: improvementRoadmapRows(detail), operation: updateMode ? "update" : "create" });
      const report = unwrap(response);
      if (!report?.ok) throw new Error(list(report?.validation?.errors)[0]?.message || report?.error || "报告生成失败");
      if (JSON.stringify({ narrative: { ...defaultReportNarrative(), ...(detail.reportNarrative || {}) }, roadmap: improvementRoadmapRows(detail) }) !== reportInputSnapshot) {
        detail.reportNarrativeDirty = true;
        throw new Error("报告生成期间汇报内容已修改，旧结果未应用，请重新生成");
      }
      if (
        model.details[reportContext.projectId] !== detail
        || detail.project !== reportContext.project
        || detail.project.status !== reportContext.status
        || detail.project.readOnly !== reportContext.readOnly
        || Number(detail.calculationRevision || 0) !== reportContext.calculationRevision
      ) {
        throw new Error("报告生成期间项目状态已变化，旧结果未应用，请重新生成");
      }
      if (!reportReferencesCurrentAssessment(detail, report)) throw new Error("报告生成期间评估结果已变化，旧结果未应用，请重新生成");
      const reportResultHash = text(report.reportModel?.resultVersion?.resultHash);
      const reportSnapshotHash = text(report.reportModel?.resultSnapshot?.calculationRun?.resultHash);
      if (!reportResultHash || reportResultHash !== reportSnapshotHash) throw new Error("报告结果版本校验失败，请重新生成");
      const persistedDetail = clone(detail);
      persistedDetail.report = report;
      persistedDetail.reportNarrativeDirty = false;
      const htmlFileName = report.fileNames?.html || "maturity-report.html";
      appendProjectHistory(
        persistedDetail,
        updateMode ? "REPORT_UPDATED" : "REPORT_GENERATED",
        `${updateMode ? "更新" : "生成"} HTML ${report.formal ? "评估报告" : "报告草稿"}`,
        `${htmlFileName} · ${report.id || "报告快照"}`,
        {
          artifactType: "HTML",
          fileName: htmlFileName,
          reportId: report.id || "",
          reportGeneratedAt: report.generatedAt || "",
          reportArtifactId: report.persistence?.artifactId || "",
          reportArtifactPath: report.persistence?.relativePath || "",
        },
      );
      if (report.formal) {
        persistedDetail.project.status = "reported";
        persistedDetail.project.readOnly = true;
      }
      const locallySaved = touchDetail(persistedDetail);
      Object.keys(detail).forEach((key) => delete detail[key]);
      Object.assign(detail, persistedDetail);
      if (!locallySaved) {
        detail.localSaveState = "error";
        detail.reportLocalPersistencePending = true;
        model.toast = "评估报告已生成，但本地工作区保存失败；请保持当前页面，并在本地存储恢复后重试。";
        model.toastTone = "error";
        model.toastRoute = normalizedRoute();
        return;
      }
      detail.reportLocalPersistencePending = false;
      model.toast = report.formal
        ? updateMode ? "正式评估报告已更新" : "正式评估报告已生成"
        : updateMode ? "评估报告草稿已更新" : "评估报告草稿已生成";
      model.toastTone = "success";
      model.toastRoute = normalizedRoute();
    } catch (error) {
      model.toast = error?.message || "报告生成失败";
      model.toastTone = "error";
      model.toastRoute = normalizedRoute();
    } finally {
      model.reportGenerating = false;
      render();
    }
  }

  async function downloadReport(detail, format) {
    const example = fixedOriginal(detail);
    if (isolated() && !example) return readReport(detail, format);
    if (detail?.reportNarrativeDirty) return showToast("报告待更新，请重新生成后再导出。", "info");
    const report = detail?.report;
    // Packaged examples have their own original artifact, not a user history job.
    if (example && (activeDetail() !== detail || !["html", "markdown"].includes(format)
        || !report?.ok || !reportMatchesCurrentAssessment(detail, report) || !reportBelongsToProject(detail.project, report)
        || report.reportModel?.project?.id !== detail.project.id || report.persistence?.projectId !== detail.project.id
        || !report.id || report.persistence.reportId !== report.id || !report.persistence.artifactId
        || !detail.result.calculationRun?.resultHash)) return showToast("无法核对示例报告，请检查原件和评估版本。", "error");
    if (!report) return;
    if (!reportExportReady(report)) {
      showToast("请先生成包含完整图表与统计的评估报告", "error");
      return;
    }
    try {
      const run = detail.result?.calculationRun || {};
      const persistence = report.persistence || {};
      const response = await window.sapdDataClient?.exportMaturityReport?.({
        project: { id: detail.project?.id || "", name: detail.project?.name || "" },
        artifactId: persistence.artifactId || "",
        reportId: report.id || "",
        inputHash: run.inputHash || "",
        resultHash: run.resultHash || "",
        format,
      });
      const exported = unwrap(response);
      if (exported?.ok === false) throw new Error(exported?.message || exported?.error || "评估报告导出失败");
      const outputPath = configuredExportPath(exported);
      if (example && (!exported?.ok || (!outputPath && exported.destination !== "download")))
        throw new Error("未收到示例报告保存位置，请核对导出目录。");
      if (outputPath) {
        showToast(`评估报告已保存到：${outputPath}`, "success");
        return;
      }
      if (format === "markdown") downloadBlob(report.markdown || "", report.fileNames?.markdown || "maturity-report.md", "text/markdown;charset=utf-8");
      if (format === "html") downloadBlob(report.html || "", report.fileNames?.html || "maturity-report.html", "text/html;charset=utf-8");
      showToast(`评估报告已按 ${format === "html" ? "HTML" : "Markdown"} 格式下载`, "success");
    } catch (error) {
      showToast(error?.message || "评估报告导出失败", "error");
    }
  }

  async function confirmOverviewReportDownload(detail) {
    if (!detail || model.reportGenerating) return;
    if (!formalAssessmentReady(detail)) {
      showToast("评估尚未正式完成，不能生成或下载评估报告", "error");
      return;
    }
    const format = model.reportDownloadFormat === "markdown" ? "markdown" : "html";
    model.reportDownloadProjectId = "";
    render();
    if (!reportExportReady(detail.report) || !reportMatchesCurrentAssessment(detail, detail.report) || detail.reportNarrativeDirty) {
      model.activeTab = "report";
      render();
      return showToast(detail.reportDiagnostic || "没有可下载的当前正式版，请核对报告和文字。", "info");
    }
    if (!reportExportReady(detail.report)) return;
    await downloadReport(detail, format);
  }

  function updateScoreEntry(detail, itemId, changes, { rerender = true } = {}) {
    if (!canScore(detail)) return;
    if (detail.project.status === "score_review") detail.project.status = "scoring";
    const entry = scoreEntry(detail, itemId);
    if (!isolated()) detail.scoreImportIssues = list(detail.scoreImportIssues).filter((issue) => text(issue?.itemInstanceId) !== text(itemId));
    Object.assign(entry, changes);
    if (Object.prototype.hasOwnProperty.call(changes, "elements") || Object.prototype.hasOwnProperty.call(changes, "dimensionNotes") || Object.prototype.hasOwnProperty.call(changes, "reviewElements")) {
      entry.l2CurrentIndividuallyAdjusted = true;
    }
    if (Object.prototype.hasOwnProperty.call(changes, "targetElements") || Object.prototype.hasOwnProperty.call(changes, "targetDimensionNotes") || Object.prototype.hasOwnProperty.call(changes, "targetLevel") || Object.prototype.hasOwnProperty.call(changes, "targetReason") || Object.prototype.hasOwnProperty.call(changes, "targetConfirmed")) {
      entry.l2TargetIndividuallyAdjusted = true;
    }
    const scored = entryIsComplete(entry);
    entry.status = entry.isApplicable === false ? "not_applicable" : scored ? "scored" : "incomplete";
    entry.lastUpdateScope = "ITEM";
    entry.lastUpdatedAt = nowLabel();
    markCalculationDirty(detail);
    touchDetail(detail, { invalidateReport: true });
    if (rerender) render();
    scheduleCalculation(detail);
  }

  function flushScoreInspector(detail, itemId) {
    if (!detail || detail.project.readOnly || !itemId) return false;
    const entry = scoreEntry(detail, itemId);
    const item = list(detail.template?.scoreItems).find((candidate) => candidate.id === itemId);
    const allowed = new Set(allowedLevelsForItem(item));
    const controls = [...(model.root?.querySelectorAll(".maturity-v3-score-form [data-score-item-id]") || [])]
      .filter((control) => !control.disabled && control.dataset.scoreItemId === itemId);
    let changed = false;
    let currentChanged = false;
    let targetChanged = false;
    // Match the displayed defaults without adding empty fields to sparse entries.
    // A real edit from a nonempty value to "" must still be saved.
    controls.forEach((control) => {
      const scoreField = control.dataset.scoreField;
      const scoreText = control.dataset.scoreText;
      const dimension = control.dataset.scoreDimension;
      const dimensionNote = control.dataset.scoreDimensionNote;
      const targetDimensionNote = control.dataset.scoreTargetDimensionNote;
      if (scoreField && (entry[scoreField] || (scoreField === "evidenceLevel" ? "E0" : "")) !== control.value) {
        entry[scoreField] = control.value;
        changed = true;
      }
      if (scoreText && text(entry[scoreText]) !== control.value) {
        entry[scoreText] = control.value;
        changed = true;
      }
      if (dimension && text(entry.elements?.[dimension]) !== control.value) {
        if (control.value && !allowed.has(control.value)) return;
        if (currentLevelIsAboveTarget(entry, dimension, control.value)) return;
        entry.elements = { ...(entry.elements || {}), [dimension]: control.value };
        entry.reviewElements = {};
        currentChanged = true;
        changed = true;
      }
      if (dimensionNote && text(entry.dimensionNotes?.[dimensionNote]) !== control.value) {
        entry.dimensionNotes = { ...(entry.dimensionNotes || {}), [dimensionNote]: control.value };
        currentChanged = true;
        changed = true;
      }
      if (targetDimensionNote && text(entry.targetDimensionNotes?.[targetDimensionNote]) !== control.value) {
        entry.targetDimensionNotes = { ...(entry.targetDimensionNotes || {}), [targetDimensionNote]: control.value };
        syncLegacyTargetProjection(entry);
        targetChanged = true;
        changed = true;
      }
    });
    if (!changed) return false;
    entry.status = entry.isApplicable === false ? "not_applicable" : entryIsComplete(entry) ? "scored" : "incomplete";
    entry.lastUpdateScope = "ITEM";
    if (currentChanged) entry.l2CurrentIndividuallyAdjusted = true;
    if (targetChanged) entry.l2TargetIndividuallyAdjusted = true;
    entry.lastUpdatedAt = nowLabel();
    markCalculationDirty(detail);
    touchDetail(detail, { invalidateReport: true });
    return true;
  }

  async function saveAndAdvanceScoreItem(detail, itemId) {
    if (readOnlyScoreLabel(detail)) {
      const next = nextScoringRow(activeTemplateData(detail.template).scoreItems, itemId);
      if (next) setScoringItem(detail, next.id, { persist: false });
      return render();
    }
    window.clearTimeout(model.calculationTimer);
    flushScoreInspector(detail, itemId);
    if (model.calculating && model.calculationPromise) await model.calculationPromise;
    window.clearTimeout(model.calculationTimer);
    const result = await calculateDetail(detail, { silent: true });
    if (!result || detail.resultStale) {
      showToast("当前评分尚未完成校验，请检查保存状态后重试", "error");
      return;
    }
    const selection = scoringSelection(detail);
    const scoreItems = selection.focuses.flatMap((candidate) => byTemplateOrder(selection.active.scoreItems.filter((item) => item.focusId === candidate.id)));
    const currentIndex = scoreItems.findIndex((item) => item.id === itemId);
    const nextItem = currentIndex >= 0 ? scoreItems[currentIndex + 1] : null;
    if (nextItem && scoringNavigationBlocked(detail, nextItem.id)) return;
    if (nextItem) setScoringItem(detail, nextItem.id);
    render();
    if (nextItem) scheduleScoringLanding(detail, nextItem.id);
  }

  function validateL2BatchDraftForSave(detail, capability, items, draft, dirty) {
    const applicableItems = list(items).filter((item) => scoreEntry(detail, item.id).isApplicable !== false);
    if ((dirty.currentDimensions.size || dirty.targetDimensions.size) && !applicableItems.length) {
      return { ok: false, message: "当前 L2 没有适用下级，不能带入四维评分" };
    }
    const allowed = batchAllowedLevels(detail, items).filter((level) => allowedLevelsForItem(capability).includes(level));
    const invalidCurrent = [...dirty.currentDimensions].find((dimension) => !allowed.includes(draft.current?.[dimension]));
    if (invalidCurrent) return { ok: false, message: `当前${DIMENSIONS.find(([key]) => key === invalidCurrent)?.[1] || "维度"}等级不在当前能力允许范围内` };
    const invalidTarget = [...dirty.targetDimensions].find((dimension) => !allowed.includes(draft.target?.[dimension]));
    if (invalidTarget) return { ok: false, message: `目标${DIMENSIONS.find(([key]) => key === invalidTarget)?.[1] || "维度"}等级不在当前能力允许范围内` };
    const conflictTuple = DIMENSIONS.find(([dimension]) => applicableItems.some((item) => {
      const entry = scoreEntry(detail, item.id);
      const currentLevel = dirty.currentDimensions.has(dimension) ? draft.current?.[dimension] : currentDimensionLevel(entry, dimension);
      const targetLevel = dirty.targetDimensions.has(dimension) ? draft.target?.[dimension] : entry.targetElements?.[dimension];
      return LEVELS.includes(currentLevel) && LEVELS.includes(targetLevel) && LEVELS.indexOf(targetLevel) < LEVELS.indexOf(currentLevel);
    }));
    if (conflictTuple) {
      const [dimension, dimensionLabel] = conflictTuple;
      const source = applicableItems.find((item) => {
        const entry = scoreEntry(detail, item.id);
        const currentLevel = dirty.currentDimensions.has(dimension) ? draft.current?.[dimension] : currentDimensionLevel(entry, dimension);
        const targetLevel = dirty.targetDimensions.has(dimension) ? draft.target?.[dimension] : entry.targetElements?.[dimension];
        return LEVELS.includes(currentLevel) && LEVELS.includes(targetLevel) && LEVELS.indexOf(targetLevel) < LEVELS.indexOf(currentLevel);
      });
      const sourceEntry = source ? scoreEntry(detail, source.id) : null;
      const currentLevel = dirty.currentDimensions.has(dimension) ? draft.current?.[dimension] : currentDimensionLevel(sourceEntry, dimension);
      const targetLevel = dirty.targetDimensions.has(dimension) ? draft.target?.[dimension] : sourceEntry?.targetElements?.[dimension];
      const conflictDetail = { dimension, dimensionLabel, currentLevel, targetLevel, scoreItemId: source?.id || "" };
      return {
        ok: false,
        conflict: conflictDetail,
        message: `${text(capability?.code || "当前 L2")} ${text(capability?.name || "能力")} · ${dimensionLabel}：现状 ${currentLevel || "未设置"}，目标 ${targetLevel || "未设置"}；目标不能低于现状，请先调整目标或现状。`,
      };
    }
    return { ok: true };
  }

  function applyL2BatchDraftToChildren(detail, capabilityId, items, draft, dirty) {
    const currentDimensions = [...dirty.currentDimensions];
    const targetDimensions = [...dirty.targetDimensions];
    const currentNoteDimensions = [...dirty.currentNoteDimensions];
    const targetNoteDimensions = [...dirty.targetNoteDimensions];
    let changed = false;
    list(items).forEach((item) => {
      const entry = scoreEntry(detail, item.id);
      if (entry.isApplicable === false) return;
      const manual = manualScoreSides(entry);
      const before = JSON.stringify({
        elements: entry.elements || {},
        reviewElements: entry.reviewElements || {},
        dimensionNotes: entry.dimensionNotes || {},
        targetElements: entry.targetElements || {},
        targetDimensionNotes: entry.targetDimensionNotes || {},
        targetLevel: entry.targetLevel || "",
        targetReason: entry.targetReason || "",
        targetConfirmed: entry.targetConfirmed === true,
      });
      if (currentDimensions.length) {
        entry.elements = { ...(entry.elements || {}) };
        currentDimensions.forEach((dimension) => { entry.elements[dimension] = draft.current[dimension]; });
        entry.reviewElements = {};
      }
      if (currentNoteDimensions.length) {
        entry.dimensionNotes = { ...(entry.dimensionNotes || {}) };
        currentNoteDimensions.forEach((dimension) => {
          const value = text(draft.currentNotes?.[dimension]);
          if (value.trim()) entry.dimensionNotes[dimension] = value;
          else delete entry.dimensionNotes[dimension];
        });
      }
      if (targetDimensions.length) {
        entry.targetElements = { ...(entry.targetElements || {}) };
        targetDimensions.forEach((dimension) => { entry.targetElements[dimension] = draft.target[dimension]; });
      }
      if (targetNoteDimensions.length) {
        entry.targetDimensionNotes = { ...(entry.targetDimensionNotes || {}) };
        targetNoteDimensions.forEach((dimension) => {
          const value = text(draft.targetNotes?.[dimension]);
          if (value.trim()) entry.targetDimensionNotes[dimension] = value;
          else delete entry.targetDimensionNotes[dimension];
        });
      }
      if (targetDimensions.length || targetNoteDimensions.length) syncLegacyTargetProjection(entry);
      const after = JSON.stringify({
        elements: entry.elements || {},
        reviewElements: entry.reviewElements || {},
        dimensionNotes: entry.dimensionNotes || {},
        targetElements: entry.targetElements || {},
        targetDimensionNotes: entry.targetDimensionNotes || {},
        targetLevel: entry.targetLevel || "",
        targetReason: entry.targetReason || "",
        targetConfirmed: entry.targetConfirmed === true,
      });
      if (before === after) return;
      retainManualSides(entry, manual);
      if (currentDimensions.length === DIMENSIONS.length && !hasUntouchedNotes(entry.dimensionNotes, currentNoteDimensions)) entry.l2CurrentIndividuallyAdjusted = false;
      if (targetDimensions.length === DIMENSIONS.length && !hasUntouchedNotes(entry.targetDimensionNotes, targetNoteDimensions)) entry.l2TargetIndividuallyAdjusted = false;
      entry.status = entry.isApplicable === false ? "not_applicable" : entryIsComplete(entry) ? "scored" : "incomplete";
      entry.lastUpdateScope = dirty.current ? "CAPABILITY_BATCH" : "CAPABILITY_TARGET_BATCH";
      entry.capabilityBatchSourceId = capabilityId;
      entry.lastUpdatedAt = nowLabel();
      changed = true;
    });
    return changed;
  }

  function scoreDirectoryCapabilityOrder(detail, selection) {
    const categories = list(selection?.categories);
    const capabilities = list(selection?.capabilities);
    const categoryById = new Map(categories.map((item) => [item.id, item]));
    const ordered = [];
    const seen = new Set();
    const append = (rows) => byTemplateOrder(rows).forEach((capability) => {
      if (seen.has(capability.id) || !capabilityScoreItems(detail, capability.id).length) return;
      seen.add(capability.id);
      ordered.push(capability);
    });
    const capabilitiesForCategory = (categoryId) => capabilities.filter((item) => item.categoryId === categoryId);
    const childL1 = (l0Id) => byTemplateOrder(categories.filter((item) => categoryCapabilityLevel(item) === "L1" && item.parentId === l0Id));
    byTemplateOrder(categories.filter((item) => categoryCapabilityLevel(item) === "L0")).forEach((l0) => {
      childL1(l0.id).forEach((l1) => append(capabilitiesForCategory(l1.id)));
    });
    byTemplateOrder(categories.filter((item) => categoryCapabilityLevel(item) === "L1" && !categoryById.has(item.parentId)))
      .forEach((l1) => append(capabilitiesForCategory(l1.id)));
    // Keep malformed/direct capability records reachable without changing the
    // directory's normal hierarchy order.
    append(capabilities);
    return ordered;
  }

  async function saveIsolatedBatch(detail, selection, draft, dirty, advance = true) {
    if (model.submitting || !canScore(detail)) return false;
    const capability = selection.capability;
    const items = capabilityScoreItems(detail, capability.id);
    const key = capabilityL2BatchDraftKey(detail, capability.id);
    const pending = model.capabilityL2BatchDraftDirty[key];
    if (!pending) return false;
    const edit = pending.edit;
    const validation = validateL2BatchDraftForSave(detail, capability, items, draft, dirty);
    const policy = detail.batchPolicy?.[capability.id];
    if (!policy?.allowed) { showToast(policy?.reason || "当前没有适用下级。", "error"); return false; }
    if (!validation.ok) { showToast(validation.message, "error"); return false; }
    const applicable = items.filter((item) => scoreEntry(detail, item.id).isApplicable !== false);
    const locks = capabilityL2SideLockState(detail, items);
    const edited = ["current", "target"].filter((side) => dirty[side]);
    if (edited.some((side) => locks[side] && !capabilityL2UniformMode(detail, capability.id, side))) {
      showToast("下级存在单独调整，请先核对并选择统一设置。", "error"); return false;
    }
    const preview = edited.map((side) => (side === "current" ? "当前" : "目标") + " · " +
      [...dirty[side + "Dimensions"]].map((key) => DIMENSIONS.find(([id]) => id === key)[1] + " " + draft[side][key]).join("、") +
      "，修改说明 " + dirty[side + "NoteDimensions"].size + " 项" + (locks[side] ? "，将覆盖已手调的对应维度" : "")).join("\n");
    if (!window.confirm("将更新 " + applicable.length + " 个适用评估点，未选择的维度保留。\n" + preview)) return false;
    try {
      await flushWrites(detail);
      if (detail.project.revision !== pending.revision || detail.project.binding !== pending.binding || activeDetail() !== detail)
        throw new Error("评分或版本已变化，原草稿保留，请重新核对。");
      const candidate = { ...detail, scoreEntries: clone(detail.scoreEntries) };
      if (pending.edit !== edit || model.capabilityL2BatchDraftDirty[key] !== pending)
        throw new Error("评分草稿已更新，请重新核对。");
      applyL2BatchDraftToChildren(candidate, capability.id, items, draft, dirty);
      const ok = await submit(detail, "save", { scoreEntries: candidate.scoreEntries });
      if (!ok) return false;
      const current = model.capabilityL2BatchDraftDirty[key];
      if (current && (current !== pending || current.edit !== edit)) {
        current.revision = detail.project.revision;
        showToast("本次评分已提交，随后输入的修改还未应用到下级，请核对后再次保存。", "info");
        return false;
      }
      clearCapabilityL2BatchDraftDirty(detail, capability.id);
      delete model.capabilityL2BatchDrafts[key];
      delete model.capabilityL2UniformModes?.[key];
      if (advance) {
        const order = scoreDirectoryCapabilityOrder(detail, selection);
        const next = order[order.findIndex((row) => row.id === capability.id) + 1];
        if (next) setScoringHierarchy(detail, "L2", next.id);
      }
      render();
      return true;
    } catch (error) { showToast(error.message, "error"); return false; }
  }

  function saveAndAdvanceL2Capability(detail, capabilityId) {
    if (!detail?.project?.id) return;
    const selection = scoringSelection(detail);
    if (selection.viewLevel !== "L2" || selection.viewId !== capabilityId || selection.capability?.id !== capabilityId) {
      showToast("当前 L2 能力已变化，请重新选择后操作", "info");
      return;
    }
    const capability = selection.capability;
    const items = capabilityScoreItems(detail, capabilityId);
    const draft = capabilityL2BatchDraft(detail, capability, items);
    const dirty = capabilityL2BatchDirtyState(detail, capabilityId);
    const hasDraftChanges = dirty.current || dirty.target;
    const readOnly = readOnlyScoreLabel(detail);
    if (readOnly || (isolated() && !hasDraftChanges)) {
      const next = nextScoringRow(scoreDirectoryCapabilityOrder(detail, selection), capabilityId);
      if (next) setScoringHierarchy(detail, "L2", next.id, { persist: !readOnly });
      return render();
    }
    if (isolated() && hasDraftChanges) return saveIsolatedBatch(detail, selection, draft, dirty);
    const validation = validateL2BatchDraftForSave(detail, capability, items, draft, dirty);
    if (!validation.ok) {
      setL2ValidationError(detail, capability, validation.conflict, validation.message);
      showToast(validation.message, "error");
      render();
      return;
    }
    clearL2ValidationError(capabilityId);
    const currentCapabilityId = text(capability.id);
    const orderedCapabilities = scoreDirectoryCapabilityOrder(detail, selection);
    const currentIndex = orderedCapabilities.findIndex((candidate) => candidate.id === currentCapabilityId);
    const nextCapability = currentIndex >= 0 ? orderedCapabilities[currentIndex + 1] : null;
    const previousDetail = clone(detail);
    const previousModel = {
      selectedCapabilityId: model.selectedCapabilityId,
      selectedFocusId: model.selectedFocusId,
      selectedScoreItemId: model.selectedScoreItemId,
      selectedScoreViewLevel: model.selectedScoreViewLevel,
      selectedScoreViewId: model.selectedScoreViewId,
      capabilityBatchOpen: model.capabilityBatchOpen,
      capabilityBatchClearConfirmId: model.capabilityBatchClearConfirmId,
      capabilityTargetClearConfirmId: model.capabilityTargetClearConfirmId,
      scoringLocation: clone(detail.scoringLocation || null),
    };
    if (hasDraftChanges) {
      if (["score_review", "completed"].includes(detail.project.status)) detail.project.status = "scoring";
      applyL2BatchDraftToChildren(detail, capabilityId, items, draft, dirty);
      markCalculationDirty(detail);
    }
    if (nextCapability) setScoringHierarchy(detail, "L2", nextCapability.id, { persist: false });
    const saved = hasDraftChanges
      ? touchDetail(detail, { invalidateReport: true })
      : persistDetail(detail);
    if (!saved) {
      Object.keys(detail).forEach((key) => delete detail[key]);
      Object.assign(detail, previousDetail);
      Object.assign(model, previousModel);
      detail.localSaveState = "error";
      render();
      showToast("当前 L2 未保存成功，请检查保存状态后重试", "error");
      return;
    }
    if (dirty.current) clearCapabilityL2BatchDraftDirty(detail, capabilityId, ["current", "currentNotes"]);
    if (dirty.target) clearCapabilityL2BatchDraftDirty(detail, capabilityId, ["target", "targetNotes"]);
    render();
    if (hasDraftChanges) scheduleCalculation(detail);
    if (!nextCapability) showToast("当前 L2 已保存；已经是最后一个能力", "success");
  }

  function commitL2DimensionDraft(detail, button) {
    if (!canScore(detail) || button.disabled || model.submitting) return;
    const selection = scoringSelection(detail);
    const capabilityId = text(button.dataset.capabilityId);
    const dimension = text(button.dataset.element);
    const mode = button.dataset.scoreMode === "target" ? "target" : "current";
    const level = text(button.dataset.scoreLevel).toUpperCase();
    if (selection.viewLevel !== "L2" || selection.viewId !== capabilityId || selection.capability?.id !== capabilityId || !DIMENSIONS.some(([key]) => key === dimension) || !LEVELS.includes(level)) {
      showToast("当前 L2 能力已变化，请重新选择后操作", "info");
      return;
    }
    const capability = selection.capability;
    const items = capabilityScoreItems(detail, capabilityId);
    const draft = capabilityL2BatchDraft(detail, capability, items);
    const sideLocks = capabilityL2SideLockState(detail, items);
    const unlock = capabilityL2UniformMode(detail, capabilityId, mode);
    const uniform = unlock && !isolated();
    if (sideLocks[mode] && !unlock) {
      const sideLabel = mode === "target" ? "目标状态" : "当前状态";
      const lockMessage = `${text(capability.code || "当前 L2")} ${text(capability.name || "能力")} · ${sideLabel}已锁定：下级存在单独调整。请勾选“统一设置”后再整体修改。`;
      setL2ValidationError(detail, capability, null, lockMessage);
      showToast(lockMessage, "error");
      render();
      return;
    }
    const allowed = batchAllowedLevels(detail, items).filter((candidate) => allowedLevelsForItem(capability).includes(candidate));
    if (!allowed.includes(level)) {
      const message = `${text(capability.code || "当前 L2")} ${text(capability.name || "能力")}：当前下级共同允许 ${allowedLevelLabel(capability)}，不能选择 ${level}`;
      setL2ValidationError(detail, capability, null, message);
      showToast(message, "error");
      return;
    }
    const levelIndex = LEVELS.indexOf(level);
    const effectiveCurrent = capabilityL2EffectiveCurrentMaximumLevel(detail, capability, items, draft, dimension);
    const targetFloorIndex = mode === "target" && uniform
      ? Math.max(...DIMENSIONS.map(([key]) => LEVELS.indexOf(capabilityL2EffectiveCurrentMaximumLevel(detail, capability, items, draft, key))))
      : mode === "target" ? LEVELS.indexOf(effectiveCurrent) : -1;
    const targetCeilingIndices = mode === "current"
      ? DIMENSIONS.map(([key]) => LEVELS.indexOf(capabilityL2EffectiveTargetMinimumLevel(detail, capability, items, draft, key))).filter((index) => index >= 0)
      : [];
    const targetCeilingIndex = mode === "current"
      ? uniform
        ? targetCeilingIndices.length ? Math.min(...targetCeilingIndices) : -1
        : LEVELS.indexOf(capabilityL2EffectiveTargetMinimumLevel(detail, capability, items, draft, dimension))
      : -1;
    if (mode === "target" && levelIndex < targetFloorIndex) {
      const dimensionLabel = DIMENSIONS.find(([key]) => key === dimension)?.[1] || "当前维度";
      const currentLevel = LEVELS[targetFloorIndex] || draft.current?.[dimension] || effectiveCurrent;
      const message = `${text(capability.code || "当前 L2")} ${text(capability.name || "能力")} · ${dimensionLabel}：现状 ${currentLevel || "未设置"}，目标 ${level}；目标不能低于现状。`;
      setL2ValidationError(detail, capability, { dimension, dimensionLabel, currentLevel, targetLevel: level }, message);
      showToast(message, "error");
      return;
    }
    if (mode === "current" && targetCeilingIndex >= 0 && levelIndex > targetCeilingIndex) {
      const dimensionLabel = DIMENSIONS.find(([key]) => key === dimension)?.[1] || "当前维度";
      const targetLevel = LEVELS[targetCeilingIndex] || "未设置";
      const message = `${text(capability.code || "当前 L2")} ${text(capability.name || "能力")} · ${dimensionLabel}：现状 ${level}，目标 ${targetLevel}；现状不能高于目标。`;
      setL2ValidationError(detail, capability, { dimension, dimensionLabel, currentLevel: level, targetLevel }, message);
      showToast(message, "error");
      return;
    }
    clearL2ValidationError(capabilityId);
    if (uniform) {
      DIMENSIONS.forEach(([key]) => setCapabilityL2BatchDraft(detail, capabilityId, mode, key, level));
    } else {
      setCapabilityL2BatchDraft(detail, capabilityId, mode, dimension, level);
    }
    render();
  }

  function commitScoreLevel(detail, button) {
    if (!canScore(detail) || button.disabled || model.submitting) return;
    if (button.dataset.maturityL2DimensionLevel !== undefined) {
      commitL2DimensionDraft(detail, button);
      return;
    }
    const itemId = button.dataset.scoreItemId;
    const dimension = button.dataset.element;
    const level = button.dataset.scoreLevel;
    const mode = ["review", "target"].includes(button.dataset.scoreMode) ? button.dataset.scoreMode : "current";
    if (!LEVELS.includes(level) || !DIMENSIONS.some(([key]) => key === dimension)) return;
    const item = list(detail?.template?.scoreItems).find((candidate) => candidate.id === itemId);
    if (!item || !rubricRows(item, dimension).some((candidate) => candidate.level === level)) return;
    if (!allowedLevelsForItem(item).includes(level)) {
      showToast(`当前能力仅允许 ${allowedLevelLabel(item)}，不能选择 ${level}`, "error");
      return;
    }
    const entry = scoreEntry(detail, itemId);
    const dimensionLabel = DIMENSIONS.find(([key]) => key === dimension)?.[1] || "当前状态";
    if (mode === "review") {
      if (currentLevelIsAboveTarget(entry, dimension, level)) {
        showToast(`${dimensionLabel}复核状态不能高于目标状态 ${entry.targetElements?.[dimension]}`, "error");
        return;
      }
      if (entry.reviewElements?.[dimension] === level) return;
      updateScoreEntry(detail, itemId, { reviewElements: { ...(entry.reviewElements || {}), [dimension]: level } });
    } else if (mode === "target") {
      if (targetLevelIsBelowCurrent(entry, dimension, level)) {
        const currentLevel = currentDimensionLevel(entry, dimension);
        showToast(`${dimensionLabel}目标状态不能低于当前状态 ${currentLevel}`, "error");
        return;
      }
      if (entry.targetElements?.[dimension] === level) return;
      const targetElements = { ...(entry.targetElements || {}), [dimension]: level };
      entry.targetElements = targetElements;
      syncLegacyTargetProjection(entry);
      updateScoreEntry(detail, itemId, { targetElements, targetLevel: entry.targetLevel, targetReason: entry.targetReason, targetConfirmed: entry.targetConfirmed });
    } else {
      if (currentLevelIsAboveTarget(entry, dimension, level)) {
        showToast(`${dimensionLabel}当前状态不能高于目标状态 ${entry.targetElements?.[dimension]}`, "error");
        return;
      }
      if (entry.elements?.[dimension] === level) return;
      updateScoreEntry(detail, itemId, { elements: { ...(entry.elements || {}), [dimension]: level }, reviewElements: {} });
    }
  }

  function updateFocusEntries(detail, focusId, updater, { scope = "FOCUS_BATCH" } = {}) {
    if (!canScore(detail)) return;
    if (["score_review", "completed"].includes(detail.project.status)) detail.project.status = "scoring";
    const scoreItems = list(detail.template?.scoreItems).filter((item) => item.focusId === focusId);
    scoreItems.forEach((item) => {
      const entry = scoreEntry(detail, item.id);
      const manual = manualScoreSides(entry);
      updater(entry, item);
      retainManualSides(entry, manual);
      entry.status = entry.isApplicable === false ? "not_applicable" : entryIsComplete(entry) ? "scored" : "incomplete";
      entry.lastUpdateScope = scope;
      entry.lastUpdatedAt = nowLabel();
      if (scope === "FOCUS_CLEAR") delete entry.focusBatchSourceId;
      else entry.focusBatchSourceId = focusId;
    });
    markCalculationDirty(detail);
    touchDetail(detail, { invalidateReport: true });
    render();
    scheduleCalculation(detail);
  }

  function updateCapabilityEntries(detail, capabilityId, updater, { scope = "CAPABILITY_BATCH" } = {}) {
    if (!canScore(detail)) return;
    if (["score_review", "completed"].includes(detail.project.status)) detail.project.status = "scoring";
    const updatesApplicability = scope === "CAPABILITY_APPLICABILITY";
    let changed = false;
    capabilityScoreItems(detail, capabilityId).forEach((item) => {
      const entry = scoreEntry(detail, item.id);
      const manual = manualScoreSides(entry);
      const before = JSON.stringify({
        elements: entry.elements || {},
        reviewElements: entry.reviewElements || {},
        dimensionNotes: entry.dimensionNotes || {},
        targetElements: entry.targetElements || {},
        targetDimensionNotes: entry.targetDimensionNotes || {},
        targetLevel: entry.targetLevel || "",
        targetReason: entry.targetReason || "",
        targetConfirmed: entry.targetConfirmed === true,
        ...(updatesApplicability ? { isApplicable: entry.isApplicable !== false, naReason: entry.naReason || "" } : {}),
      });
      if (updater(entry, item) === false) return;
      const after = JSON.stringify({
        elements: entry.elements || {},
        reviewElements: entry.reviewElements || {},
        dimensionNotes: entry.dimensionNotes || {},
        targetElements: entry.targetElements || {},
        targetDimensionNotes: entry.targetDimensionNotes || {},
        targetLevel: entry.targetLevel || "",
        targetReason: entry.targetReason || "",
        targetConfirmed: entry.targetConfirmed === true,
        ...(updatesApplicability ? { isApplicable: entry.isApplicable !== false, naReason: entry.naReason || "" } : {}),
      });
      if (before === after) return;
      if (updatesApplicability || entry.isApplicable !== false) {
        entry.status = entry.isApplicable === false ? "not_applicable" : entryIsComplete(entry) ? "scored" : "incomplete";
        retainManualSides(entry, manual);
        entry.lastUpdateScope = scope;
        entry.lastUpdatedAt = nowLabel();
        if (["CAPABILITY_BATCH", "CAPABILITY_CLEAR"].includes(scope) && !hasUntouchedNotes(entry.dimensionNotes)) entry.l2CurrentIndividuallyAdjusted = false;
        if (["CAPABILITY_TARGET_BATCH", "CAPABILITY_TARGET_CLEAR"].includes(scope) && !hasUntouchedNotes(entry.targetDimensionNotes)) entry.l2TargetIndividuallyAdjusted = false;
        if (scope === "CAPABILITY_CLEAR" || scope === "CAPABILITY_TARGET_CLEAR") delete entry.capabilityBatchSourceId;
        else entry.capabilityBatchSourceId = capabilityId;
      }
      changed = true;
    });
    if (!changed) return;
    markCalculationDirty(detail);
    touchDetail(detail, { invalidateReport: true });
    render();
    scheduleCalculation(detail);
  }

  function clearL2CapabilitySide(detail, capabilityId, kind) {
    if (!detail || detail.project.readOnly || !["current", "target"].includes(kind)) return;
    const selection = scoringSelection(detail);
    if (selection.viewLevel !== "L2" || selection.viewId !== capabilityId || selection.capability?.id !== capabilityId) {
      showToast("当前 L2 能力已变化，请重新操作", "info");
      return;
    }
    const items = capabilityScoreItems(detail, capabilityId);
    const hasValues = capabilityL2SideHasValue(detail, capabilityId, items, kind);
    if (isolated() && hasValues && !window.confirm("仅清空本侧 " + items.filter((i) => scoreEntry(detail, i.id).isApplicable !== false).length + " 个适用下级的评分和维度说明。保留另一侧、证据、备注及不适用记录。")) return;
    if (!hasValues) {
      showToast(`当前 L2 没有可清空的${kind === "target" ? "目标状态" : "当前评分"}`, "info");
      return;
    }
    if (isolated()) {
      if (model.submitting || !canScore(detail)) return;
      const cloneEntries = clone(detail.scoreEntries);
      const selectedIds = new Set(items.map((item) => item.id));
      for (const entry of cloneEntries) {
        if (!selectedIds.has(entry.scoreItemId) || entry.isApplicable === false) continue;
        if (kind === "current") {
          Object.assign(entry, { elements: {}, reviewElements: {}, dimensionNotes: {}, l2CurrentIndividuallyAdjusted: false });
        } else {
          Object.assign(entry, { targetElements: {}, targetDimensionNotes: {}, targetLevel: "", targetReason: "",
            targetConfirmed: false, l2TargetIndividuallyAdjusted: false });
        }
      }
      const pending = model.capabilityL2BatchDraftDirty?.[capabilityL2BatchDraftKey(detail, capabilityId)];
      if (pending && pending.revision !== detail.project.revision)
        return showToast("草稿版本已变化，请先核对后再清空。", "error");
      submit(detail, "save", { scoreEntries: cloneEntries }).then((saved) => {
        if (!saved) return;
        clearCapabilityL2DraftSide(detail, capabilityId, kind);
        if (pending) pending.revision = detail.project.revision;
        setCapabilityL2UniformMode(detail, capabilityId, kind, false);
        clearL2ValidationError(capabilityId);
        if (activeDetail() === detail) render();
      });
      return;
    }
    clearCapabilityL2DraftSide(detail, capabilityId, kind);
    setCapabilityL2UniformMode(detail, capabilityId, kind, false);
    clearL2ValidationError(capabilityId);
    const scope = kind === "target" ? "CAPABILITY_TARGET_CLEAR" : "CAPABILITY_CLEAR";
    updateCapabilityEntries(detail, capabilityId, (entry) => {
      if (entry.isApplicable === false) return false;
      if (kind === "target") {
        entry.targetElements = {};
        entry.targetDimensionNotes = {};
        entry.targetLevel = "";
        entry.targetReason = "";
        entry.targetConfirmed = false;
        entry.l2TargetIndividuallyAdjusted = false;
      } else {
        entry.elements = {};
        entry.reviewElements = {};
        entry.dimensionNotes = {};
        entry.l2CurrentIndividuallyAdjusted = false;
      }
    }, { scope });
    showToast(`已清空当前 L2 ${kind === "target" ? "目标状态" : "当前四维评分"}，可以重新设置`, "success");
  }

  async function completeAssessment(detail) {
    if (!canScore(detail)) return;
    if (isolated()) return submit(detail, "complete", {}, "results");
    if (model.calculating) {
      showToast("正在校验评分，请稍候再完成评估", "info");
      return;
    }
    const previousDetail = clone(detail);
    model.calculating = true;
    detail.calculationRevision = Number(detail.calculationRevision || 0) + 1;
    const completionContext = {
      projectId: text(detail.project.id),
      calculationRevision: Number(detail.calculationRevision || 0),
    };
    const completionIsCurrent = () => (
      model.details[completionContext.projectId] === detail
      && Number(detail.calculationRevision || 0) === completionContext.calculationRevision
    );
    render();
    try {
      const liveResult = await requestMaturityCalculation(detail);
      if (!completionIsCurrent()) throw new Error("项目内容已在完成校验期间发生变化，请重新完成评估");
      const liveSummary = liveResult.summary || {};
      if (liveSummary.statisticsReady !== true) {
        model.activeTab = "review";
        model.toast = Number(liveSummary.targetBelowCurrentCount || 0) ? "存在目标等级低于当前评分计算等级的冲突，请先修改" : "仍有适用评分项未完成，不能完成评估";
        model.toastTone = "error";
        model.toastRoute = normalizedRoute();
        return;
      }

      const completedProject = { ...clone(detail.project), status: "completed", readOnly: true };
      const completedEntries = clone(detail.scoreEntries);
      completedEntries.forEach((entry) => {
        if (entry.isApplicable === false) return;
        entry.reviewElements = DIMENSIONS.reduce((values, [key]) => ({ ...values, [key]: entry.elements?.[key] }), {});
        entry.targetConfirmed = true;
        entry.status = "confirmed";
      });
      const finalResult = await requestMaturityCalculation({ project: completedProject, template: detail.template, scoreEntries: completedEntries });
      if (!completionIsCurrent()) throw new Error("项目内容已在完成校验期间发生变化，请重新完成评估");
      const finalSummary = finalResult.summary || {};
      if (finalSummary.statisticsReady !== true || Number(finalSummary.completionRate || 0) < 100 || Number(finalSummary.notScoredCount || 0) !== 0) {
        throw new Error("完成状态复核未通过，项目状态未改变");
      }

      detail.project = completedProject;
      detail.scoreEntries = completedEntries;
      applyCalculatedResult(detail, finalResult);
      appendProjectHistory(detail, "ASSESSMENT_COMPLETED", "完成评估并锁定评分", "评分检查通过，当前评估结果已重新锁定。");
      if (!touchDetail(detail, { invalidateReport: true })) {
        Object.keys(detail).forEach((key) => delete detail[key]);
        Object.assign(detail, previousDetail, { localSaveState: "error" });
        throw new Error("评估完成状态未保存，请检查本地存储空间后重试");
      }
      model.activeTab = "results";
      model.toast = "评估已完成，全部适用评估点已锁定；不适用与无证据项未作为阻断项。";
      model.toastTone = "success";
      model.toastRoute = normalizedRoute();
    } catch (error) {
      model.activeTab = "review";
      model.toast = error?.message || "完成评估失败，项目状态未改变";
      model.toastTone = "error";
      model.toastRoute = normalizedRoute();
    } finally {
      model.calculating = false;
      render();
    }
  }

  function unlockAssessmentForEditing(detail) {
    if (immutable(detail)) return;
    if (isolated()) return submit(detail, "unlock", { confirmed: true }, "scoring");
    if (!detail?.project || !LOCKED_ASSESSMENT_STATUSES.has(detail.project.status) || !detail.project.readOnly) return;
    const previousDetail = clone(detail);
    appendProjectHistory(detail, "ASSESSMENT_UNLOCKED", "解锁评分修改", "保留现有评分，项目回到评分检查阶段；原正式评估报告失效。");
    detail.project.status = "score_review";
    detail.project.readOnly = false;
    detail.scoreEntries.forEach((row) => { row.reviewElements = {}; row.targetConfirmed = false; });
    detail.resultStale = false;
    if (!touchDetail(detail, { invalidateReport: true })) {
      Object.keys(detail).forEach((key) => delete detail[key]);
      Object.assign(detail, previousDetail, { localSaveState: "error" });
      render();
      showToast("项目解锁状态未保存，请检查本地存储空间后重试", "error");
      return false;
    }
    model.unlockConfirmProjectId = "";
    model.activeTab = "scoring";
    render();
    showToast("项目已解锁，可以修改评分；评分检查中的“完成评估”已恢复。", "success");
    return true;
  }

  function scheduleScoringLanding(detail, itemId, { firstMissing = false, targetConflict = false } = {}) {
    const root = model.root;
    const stillSelected = () => root && model.root === root && model.activeTab === "scoring"
      && activeDetail() === detail && model.selectedScoreItemId === itemId;
    window.setTimeout(() => {
      window.requestAnimationFrame(() => {
        if (!stillSelected()) return;
        const entry = scoreEntry(detail, itemId);
        const missingCurrentDimension = firstMissing ? DIMENSIONS.find(([key]) => !LEVELS.includes(entry.elements?.[key]))?.[0] : "";
        const missingTargetDimension = firstMissing && !missingCurrentDimension ? DIMENSIONS.find(([key]) => !LEVELS.includes(entry.targetElements?.[key]))?.[0] : "";
        const missingDimension = missingCurrentDimension || missingTargetDimension || "organization";
        const organizationRow = model.root?.querySelector('[data-maturity-dimension-row="organization"]');
        const dimensionRow = model.root?.querySelector(`[data-maturity-dimension-row="${missingDimension || "organization"}"]`) || organizationRow;
        const targetControl = targetConflict || missingTargetDimension
          ? dimensionRow?.querySelector('[data-score-state="target"] [role="radio"][tabindex="0"]') || model.root?.querySelector('[data-score-state="target"] [role="radio"][tabindex="0"]')
          : null;
        const target = targetControl || dimensionRow;
        const dimensionScrollOwner = target?.closest(".maturity-v12-score-dimensions");
        const dimensionOverflow = dimensionScrollOwner ? window.getComputedStyle(dimensionScrollOwner).overflowY : "";
        const formScrollOwner = target?.closest(".maturity-v3-score-form");
        const formOverflow = formScrollOwner ? window.getComputedStyle(formScrollOwner).overflowY : "";
        const scrollOwner = /auto|scroll|overlay/.test(dimensionOverflow)
          ? dimensionScrollOwner
          : /auto|scroll|overlay/.test(formOverflow)
            ? formScrollOwner
            : target?.closest(".maturity-v1-project-page") || model.root?.querySelector(".maturity-v1-project-page");
        if (target && scrollOwner) {
          const ownerRect = scrollOwner.getBoundingClientRect();
          const targetRect = target.getBoundingClientRect();
          const projectHeader = model.root?.querySelector(".maturity-v6-project-sticky-header");
          const inset = scrollOwner.matches(".maturity-v12-score-dimensions")
            ? 44
            : scrollOwner.matches(".maturity-v3-score-form")
              ? 12
              : Math.max(0, projectHeader?.getBoundingClientRect().height || 0) + 12;
          scrollOwner.scrollTop = Math.max(0, scrollOwner.scrollTop + targetRect.top - ownerRect.top - inset);
        } else {
          target?.scrollIntoView({ block: "start" });
        }
        // Focus the connected row in this frame. Background calculations
        // can replace the row before a second animation frame runs.
        const dimensionControl = dimensionRow?.querySelector('[role="radio"][tabindex="0"]');
        const organizationControl = root.querySelector('[data-maturity-score-group="organization"] [role="radio"][tabindex="0"]');
        (targetControl || dimensionControl || organizationControl)?.focus({ preventScroll: true });
      });
    }, 0);
  }

  function openScoringItem(detail, itemId, { firstMissing = false } = {}) {
    const item = list(detail?.template?.scoreItems).find((candidate) => candidate.id === itemId);
    if (!item) return;
    model.activeTab = "scoring";
    setScoringItem(detail, item.id);
    render();
    scheduleScoringLanding(detail, item.id, { firstMissing });
  }

  function handlePendingBatch(detail, resume) {
    if (!model.root || !isolated() || !canScore(detail) || model.activeTab !== "scoring" || !hasBatchDraft(detail.project.id)) return false;
    const selection = scoringSelection(detail);
    if (selection.viewLevel !== "L2" || !capabilityL2BatchDraftPending(detail, selection.viewId)) return false;
    if (model.exchangeDialog?.dialog.open || model.submitting) return true;
    const dialog = document.createElement("dialog");
    dialog.className = "maturity-v43-exchange";
    dialog.setAttribute("aria-label", "处理未提交的评分");
    dialog.innerHTML = `<h3>当前能力有未提交的评分</h3><p>保存前可核对下级评估点和维度，放弃仅清除此能力未提交的设置。</p>
      <footer><button type="button" class="maturity-v1-button is-secondary" data-stay autofocus>留在原处</button>
      <button type="button" class="maturity-v1-button is-secondary" data-drop>放弃草稿</button>
      <button type="button" class="maturity-v1-button is-primary" data-apply>保存后继续</button></footer>`;
    mountMaturityDialog(dialog, detail);
    dialog.querySelector("[data-stay]").onclick = () => dialog.close();
    dialog.querySelector("[data-drop]").onclick = () => {
      dialog.close();
      const key = capabilityL2BatchDraftKey(detail, selection.viewId);
      clearCapabilityL2BatchDraftDirty(detail, selection.viewId);
      delete model.capabilityL2BatchDrafts[key];
      delete model.capabilityL2UniformModes[key];
      if (activeDetail() === detail) resume();
    };
    dialog.querySelector("[data-apply]").onclick = async () => {
      dialog.close();
      const cap = selection.capability;
      const draft = capabilityL2BatchDraft(detail, cap, capabilityScoreItems(detail, cap.id));
      const saved = await saveIsolatedBatch(detail, selection, draft, capabilityL2BatchDirtyState(detail, cap.id), false);
      if (saved && activeDetail() === detail && model.activeTab === "scoring") resume();
    };
    dialog.showModal();
    return true;
  }

  function handleClick(event) {
    if (model.suppressTemplateClick && event.target.closest?.("[data-template-node-type][data-template-node-id]")) {
      event.preventDefault();
      model.suppressTemplateClick = false;
      return;
    }
    const actionTarget = event.target.closest("[data-maturity-action]");
    const selected = activeDetail();
    if (archivedOriginal(selected)) return archivedAction(selected, actionTarget?.dataset || {});
    const tabTarget = event.target.closest("[data-maturity-tab], [data-maturity-report-mode]");
    const leavesBatch = tabTarget || ["select-capability", "select-score-l0", "select-score-l1", "select-focus",
      "select-score-item", "open-project-object-result", "trigger-score-import", "complete-assessment",
      "open-review-tab", "export-score-exchange"].includes(actionTarget?.dataset.maturityAction);
    if (leavesBatch && handlePendingBatch(activeDetail(), () => handleClick(event))) return;
    if (tabTarget) {
      const nextTab = tabTarget.dataset.maturityReportMode || tabTarget.dataset.maturityTab || "overview";
      const detail = activeDetail();
      if (FORMAL_RESULT_TAB_IDS.has(nextTab) && !formalAssessmentReady(detail)) {
        model.activeTab = "review";
        showToast("完成全部适用评估点并正式完成评估后，才能查看评估结果和报告", "info");
        return;
      }
      model.activeTab = nextTab;
      if (model.activeTab !== "report") model.reportEditingSection = "";
      model.projectObjectSearch = "";
      model.projectObjectSearchIndex = 0;
      render();
      const restore = tabTarget.dataset.maturityReportMode ? ".maturity-report-modes" : ".maturity-v1-tabs";
      model.root?.querySelector(restore + ' button[aria-pressed="true"]')?.focus({ preventScroll: true });
      return;
    }
    if (!actionTarget && (model.templateContextMenu || model.templateCanvasContextMenu)) {
      model.templateContextMenu = null;
      model.templateCanvasContextMenu = null;
      render();
      return;
    }
    const levelTarget = event.target.closest("[data-maturity-score-level]");
    if (levelTarget) {
      const detail = activeDetail();
      if (detail) commitScoreLevel(detail, levelTarget);
      return;
    }
    const l2ClearTarget = event.target.closest("[data-maturity-l2-clear-side]");
    if (l2ClearTarget) {
      const detail = activeDetail();
      if (detail) {
        const capabilityId = text(l2ClearTarget.dataset.capabilityId);
        const kind = l2ClearTarget.dataset.scoreMode === "target" ? "target" : "current";
        clearL2CapabilitySide(detail, capabilityId, kind);
      }
      return;
    }
    if (!actionTarget) return;
    const action = actionTarget.dataset.maturityAction;
    const detail = activeDetail();
    if (action === "original-report" && detail) return downloadOriginalReport(detail, actionTarget.dataset.format);
    if (originalRecords.has(detail)) {
      if (action === "exit-legacy") returnToMaturityHome();
      if (action === "download-legacy") downloadBlob(JSON.stringify(originalRecords.get(detail), null, 2),
        safeFileName(detail.project.name) + "-原记录.json", "application/json");
      if (action === "dismiss-feedback") { model.toast = ""; render(); }
      return;
    }
    if (!detail && !model.createOpen && ["open-project-tab", "manage-template-project", "open-source-project-template",
      "new-project", "resume-draft", "use-template", "new-template", "copy-template-to-manager"].includes(action)) {
      rememberHomeOrigin(actionTarget);
    }
    if (isolated() && lifecycleAction(action, actionTarget, detail)) return;
    if (action === "select-template-node" && detail) {
      const selectedFromOutline = Boolean(actionTarget.closest(".maturity-v41-floating-panel.is-outline"));
      model.selectedTemplateNodeType = actionTarget.dataset.templateNodeType || "";
      model.selectedTemplateNodeId = actionTarget.dataset.templateNodeId || "";
      const selected = selectedTemplateNode(detail);
      if (selected?.type === "L2") model.selectedTemplateCapabilityId = selected.id;
      if (selectedFromOutline) expandTemplateAncestors(detail, selected);
      if (selectedFromOutline && Number(model.templateMindmapZoom || 0.5) < 0.35) model.templateMindmapZoom = 0.5;
      model.templateContextMenu = null;
      model.templateCanvasContextMenu = null;
      model.templateInspectorSaveMessage = "";
      if (selectedFromOutline) {
        render();
        window.requestAnimationFrame(() => positionTemplateMindmapViewport(detail, selected));
      } else if (!updateTemplateSelectionUi(detail, selected)) {
        render();
      }
      return;
    }
    if (action === "toggle-template-node-collapse" && detail) {
      const nodeType = actionTarget.dataset.templateNodeType || "";
      const nodeId = actionTarget.dataset.templateNodeId || "";
      if (!templateNodeRecord(detail, nodeType, nodeId)) return;
      const beforeLayout = templateMindmapLayout(detail, selectedTemplateNode(detail));
      const beforeNode = templateLayoutNode(beforeLayout, nodeType, nodeId);
      setTemplateNodeCollapsed(nodeType, nodeId, !templateNodeIsCollapsed(nodeType, nodeId));
      const afterLayout = templateMindmapLayout(detail, selectedTemplateNode(detail));
      const afterNode = templateLayoutNode(afterLayout, nodeType, nodeId);
      if (beforeNode && afterNode) {
        const zoom = Number(model.templateMindmapZoom || 0.5);
        model.templateMindmapPanX += (beforeNode.x - afterNode.x) * zoom;
        model.templateMindmapPanY += (beforeNode.y - afterNode.y) * zoom;
      }
      model.templateContextMenu = null;
      model.templateCanvasContextMenu = null;
      render();
      return;
    }
    if (["collapse-all-template-nodes", "expand-all-template-nodes"].includes(action) && detail) {
      const shouldCollapse = action === "collapse-all-template-nodes";
      setTemplateCollapsePreset(detail, shouldCollapse ? "L1" : "EXPANDED");
      if (shouldCollapse) {
        model.selectedTemplateNodeType = "TEMPLATE";
        model.selectedTemplateNodeId = detail.template.id;
      }
      model.templateContextMenu = null;
      model.templateCanvasContextMenu = null;
      render();
      window.requestAnimationFrame(() => positionTemplateMindmapViewport(
        detail,
        { type: "TEMPLATE", id: detail.template.id },
        { fit: true },
      ));
      return;
    }
    if (action === "toggle-template-outline") {
      model.templateOutlineOpen = !model.templateOutlineOpen;
      render();
      return;
    }
    if (action === "toggle-template-inspector") {
      if (model.templateInspectorOpen && model.templateInlineCreate) {
        model.templateInlineCreate = null;
        model.templateInlineErrors = {};
        model.templateInspectorOpen = false;
        render();
        showToast("已取消未确认的新增节点", "info");
        return;
      }
      model.templateInspectorOpen = !model.templateInspectorOpen;
      model.templateInspectorSaveMessage = "";
      render();
      return;
    }
    if (action === "confirm-template-node-properties" && detail) {
      saveTemplateNodeProperties(detail);
      return;
    }
    if (action === "zoom-template-mindmap") {
      const nextZoom = Number(model.templateMindmapZoom || 0.5) + Number(actionTarget.dataset.zoomStep || 0);
      const viewport = model.root?.querySelector("[data-template-mindmap-viewport]");
      const rect = viewport?.getBoundingClientRect();
      if (!zoomTemplateMindmapAt(
        viewport,
        nextZoom,
        rect ? rect.left + rect.width / 2 : undefined,
        rect ? rect.top + rect.height / 2 : undefined,
      )) {
        model.templateMindmapZoom = Math.max(0.05, Math.min(1.3, Math.round(nextZoom * 100) / 100));
        render();
      }
      return;
    }
    if (action === "center-template-mindmap") {
      positionTemplateMindmapViewport(detail, selectedTemplateNode(detail), { fit: true });
      render();
      return;
    }
    if (action === "edit-project-info" && detail) { if (!immutable(detail)) openProjectInfoEditor(detail); return; }
    if (action === "cancel-project-info-edit") { closeProjectInfoEditor(); return; }
    if (action === "save-project-info" && detail) { saveProjectInfo(detail); return; }
    if (action === "toggle-score-description" && detail) {
      const open = actionTarget.getAttribute("aria-expanded") !== "true";
      actionTarget.setAttribute("aria-expanded", String(open));
      actionTarget.textContent = open ? "收起说明" : "展开说明";
      syncFixedScoreContextPosition();
      return;
    }
    if (action === "toggle-score-directory" && detail) {
      const ui = scoreDirectoryUi(detail);
      ui.collapsed = !ui.collapsed;
      render();
      window.setTimeout(() => {
        model.root?.querySelector(ui.collapsed ? ".maturity-v4-directory-expand-tab" : ".maturity-v4-score-directory-actions button")?.focus();
      }, 0);
      return;
    }
    if (action === "step-project-history" && detail) {
      const pageCount = Math.max(1, Math.ceil(projectChangeHistory(detail).length / 3));
      model.projectHistoryPage = Math.max(0, Math.min(pageCount - 1, Number(model.projectHistoryPage || 0) + Number(actionTarget.dataset.historyStep || 0)));
      render();
      return;
    }
    if (action === "dismiss-feedback") { model.toast = ""; model.toastRoute = ""; render(); return; }
    if (action === "retry-load") loadWorkspace({ force: true });
    if (action === "backup-browser" && !detail && !model.createOpen) return backupBrowserRecord();
    if (action === "new-project" && !model.createOpen) openCreateWizard();
    if (action === "new-template") createStandaloneTemplateWorkspace();
    if (action === "request-project-delete") {
      const candidate = model.details[actionTarget.dataset.projectId || ""];
      if (!candidate?.project || candidate.project.templateWorkspace) return;
      if (immutable(candidate)) return showToast("归档项目与固定示例只读，不能删除。", "info");
      rememberDeleteReturnFocus(actionTarget);
      model.projectDeleteCandidateId = candidate.project.id;
      model.projectDeleteStep = 1;
      render();
      window.setTimeout(() => model.root?.querySelector('[data-maturity-action="continue-project-delete"]')?.focus(), 0);
      return;
    }
    if (action === "continue-project-delete") {
      if (!model.projectDeleteCandidateId) return;
      model.projectDeleteStep = 2;
      render();
      window.setTimeout(() => model.root?.querySelector('[data-maturity-action="confirm-project-delete"]')?.focus(), 0);
      return;
    }
    if (action === "cancel-project-delete") {
      closeDeleteConfirmations();
      return;
    }
    if (action === "confirm-project-delete") {
      const candidate = model.details[model.projectDeleteCandidateId];
      if (isolated() && model.projectDeleteStep >= 2) return removeIsolated(candidate);
      if (model.projectDeleteStep >= 2 && candidate && deleteProjectFromLocalWorkspace(candidate)) {
        restoreDeleteReturnFocus("#maturityNewProjectButton");
      }
      return;
    }
    if (action === "request-template-delete") {
      const record = templateLibraryRecords().find((item) => item.template.id === actionTarget.dataset.templateId);
      if (!record) return;
      if (record.source === "default") {
        showToast("标准模板是知识库基线，不能删除", "error");
        return;
      }
      if (record.source === "project") {
        const projectName = model.details[record.sourceProjectId]?.project?.name || record.template.publishedFromProjectName || "当前项目";
        showToast(`该模板仍由项目“${projectName}”使用，请先删除项目；项目删除后模板会保留并可单独删除`, "error");
        return;
      }
      rememberDeleteReturnFocus(actionTarget);
      model.templateDeleteCandidateId = record.template.id;
      model.templateDeleteStep = 1;
      render();
      window.setTimeout(() => model.root?.querySelector('[data-maturity-action="continue-template-delete"]')?.focus(), 0);
      return;
    }
    if (action === "continue-template-delete") {
      if (!model.templateDeleteCandidateId) return;
      model.templateDeleteStep = 2;
      render();
      window.setTimeout(() => model.root?.querySelector('[data-maturity-action="confirm-template-delete"]')?.focus(), 0);
      return;
    }
    if (action === "cancel-template-delete") {
      closeDeleteConfirmations('[data-maturity-action="new-template"]');
      return;
    }
    if (action === "confirm-template-delete") {
      const record = templateLibraryRecords().find((item) => item.template.id === model.templateDeleteCandidateId);
      if (isolated() && model.templateDeleteStep >= 2) return removeIsolated(model.details[record?.editDetailId]);
      if (model.templateDeleteStep >= 2 && record && deleteTemplateFromLocalWorkspace(record)) {
        restoreDeleteReturnFocus('[data-maturity-action="new-template"]');
      }
      return;
    }
    if (action === "set-home-view" && !detail) {
      model.homeView = actionTarget.dataset.homeView === "templates" ? "templates" : "projects";
      render();
      model.root?.querySelector(`button[data-home-view="${model.homeView}"]`)?.focus({ preventScroll: true });
      return;
    }
    if (action === "return-template-manager") {
      returnToMaturityHome();
      return;
    }
    if (action === "close-create") closeCreateWizard();
    if (action === "save-create-draft") saveCreateDraft();
    if (action === "resume-draft") openCreateWizard(model.details[actionTarget.dataset.projectId]);
    if (action === "create-edit-step") { model.createStep = Number(actionTarget.dataset.step || 1); model.createErrors = {}; render(); }
    if (action === "set-list-view") { model.listStatus = actionTarget.dataset.listView || "all"; model.projectListPage = 1; model.expandedProjectId = ""; render(); }
    if (action === "clear-list-filters") { model.listSearch = ""; model.listTemplateType = "all"; model.listOwner = "all"; model.listIndustry = "all"; model.projectListPage = 1; render(); }
    if (action === "toggle-project-preview") { model.expandedProjectId = model.expandedProjectId === actionTarget.dataset.projectId ? "" : actionTarget.dataset.projectId; render(); }
    if (action === "open-project-tab") {
      const targetDetail = model.details[actionTarget.dataset.projectId];
      if (targetDetail?.project.status === "draft" && !archivedOriginal(targetDetail)) return openCreateWizard(targetDetail);
      model.activeTab = actionTarget.dataset.projectTab || "overview";
      rememberProjectTab(model.activeTab, actionTarget.dataset.projectId || "");
      model.navigate?.(`/workbench/maturity/${encodeURIComponent(actionTarget.dataset.projectId || "")}`);
    }
    if (action === "show-global-note") showToast(actionTarget.dataset.note || "该功能将在正式持久化阶段开放", "info");
    if (action === "set-template-view") {
      model.templateManagerView = actionTarget.dataset.templateView || "all";
      model.templateManagerPage = 1;
      renderTemplateManagerRegion({ restoreTabFocus: true });
    }
    if (action === "set-workspace-page") {
      const page = Math.max(1, Number(actionTarget.dataset.page) || 1);
      if (actionTarget.dataset.pageTarget === "templates") {
        model.templateManagerPage = page;
        renderTemplateManagerRegion();
      } else {
        model.projectListPage = page;
        model.expandedProjectId = "";
        render();
      }
    }
    if (action === "trigger-global-template-import") model.root.querySelector("[data-maturity-template-library-file]")?.click();
    if (action === "export-global-template") {
      const record = templateLibraryRecords().find((item) => item.template.id === actionTarget.dataset.templateId);
      if (record) exportTemplateRecord(record.template, record.sourceProjectId ? model.details[record.sourceProjectId] : null);
    }
    if (action === "copy-template-to-manager") {
      const record = templateLibraryRecords().find((item) => item.template.id === actionTarget.dataset.templateId);
      if (record) createStandaloneTemplateWorkspace(record.template, record);
    }
    if (["manage-template-project", "open-source-project-template"].includes(action)) {
      model.activeTab = "template";
      const projectId = actionTarget.dataset.projectId || "";
      rememberProjectTab("template", projectId);
      model.navigate?.(`/workbench/maturity/${encodeURIComponent(projectId)}`);
    }
    if (action === "set-results-view") { model.resultsView = actionTarget.dataset.resultsView || "customer"; render(); }
    if (action === "open-review-tab") { model.activeTab = "review"; model.projectObjectSearch = ""; render(); }
    if (action === "create-next") {
      if (model.createStep === 1 && !readCreateStepOne()) {
        render();
        window.setTimeout(() => model.root?.querySelector('[aria-invalid="true"]')?.focus(), 0);
        return;
      }
      if (model.createStep === 2 && (!model.createDraft.templateType || (model.createDraft.templateType === "custom" && !model.createDraft.templateLibraryId))) {
        model.createErrors = { templateType: model.createDraft.templateType === "custom" ? "请选择自定义模板来源" : "请选择评估模板" };
        render();
        return;
      }
      model.createErrors = {};
      model.createStep = Math.min(3, model.createStep + 1);
      render();
    }
    if (action === "create-back") {
      model.createStep = Math.max(1, model.createStep - 1);
      render();
    }
    if (action === "choose-template") {
      model.createDraft.templateType = actionTarget.dataset.templateType || "base";
      model.createDraft.templateLibraryId = model.workspace?.template?.id || "";
      model.createDraft.source = model.workspace?.standardSource;
      model.createDraft.intent = model.createDraft.templateType === "custom" ? "adjust" : "direct";
      model.createErrors = {};
      render();
    }
    if (action === "choose-intent") { model.createDraft.intent = actionTarget.dataset.intent; render(); return; }
    if (action === "standalone-from-wizard") {
      if (!window.confirm("本次只保存模板，原建项信息在本页暂存。跨次续办请先保存建项草稿。")) return;
      model.suspendedWizard = { draft: clone(model.createDraft), projectId: model.createDraftProjectId };
      return createIsolated("workspace", { project: { name: nextStandaloneTemplateName() }, source: model.createDraft.source });
    }
    if (action === "create-project") createProject();
    if (action === "reset-demo") {
      clearStoredDemo();
      model.loaded = false;
      model.workspace = null;
      model.details = {};
      loadWorkspace({ force: true });
    }
    if (!detail) return;
    if (action === "select-report-v2-stage") {
      const stageId = text(actionTarget.dataset.reportV2Stage);
      if (!REPORT_V2_STAGES.some((stage) => stage.id === stageId)) return;
      model.reportV2Stage = stageId;
      render();
      window.setTimeout(() => model.root?.querySelector("[data-report-authoring]")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
      return;
    }
    if (action === "scroll-report-v2-preview") {
      model.root?.querySelector("#maturityReportV2Preview")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (action === "scroll-report-section") {
      const target = model.root?.querySelector(`#${CSS.escape(actionTarget.dataset.reportSectionTarget || "")}`);
      const details = target?.matches("details") ? target : target?.querySelector(":scope > details");
      if (details) details.open = true;
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (action === "edit-report-section") {
      model.reportEditingSection = actionTarget.dataset.reportField || "";
      render();
      window.setTimeout(() => model.root?.querySelector(`[data-maturity-report-field="${CSS.escape(model.reportEditingSection)}"]`)?.focus(), 0);
      return;
    }
    if (action === "finish-report-section") {
      model.reportEditingSection = "";
      render();
      return;
    }
    if (action === "request-overview-report-download") {
      if (!reportExportReady(detail.report) || detail.reportNarrativeDirty) { model.activeTab = "report"; render(); return; }
      model.reportDownloadProjectId = detail.project.id;
      model.reportDownloadFormat = "html";
      render();
      window.setTimeout(() => model.root?.querySelector(".maturity-v33-report-download-modal input:checked")?.focus(), 0);
      return;
    }
    if (action === "cancel-overview-report-download") {
      model.reportDownloadProjectId = "";
      render();
      return;
    }
    if (action === "confirm-overview-report-download") {
      confirmOverviewReportDownload(detail);
      return;
    }
    if (action === "request-score-unlock") {
      if (immutable(detail)) return;
      if (!detail.project.readOnly || !LOCKED_ASSESSMENT_STATUSES.has(detail.project.status)) return;
      model.unlockConfirmProjectId = detail.project.id;
      render();
      window.setTimeout(() => model.root?.querySelector(".maturity-v32-unlock-modal button")?.focus(), 0);
      return;
    }
    if (action === "cancel-score-unlock") {
      model.unlockConfirmProjectId = "";
      render();
      return;
    }
    if (action === "confirm-score-unlock") {
      unlockAssessmentForEditing(detail);
      return;
    }
    if (action === "step-project-search") {
      const rows = projectObjectSearchResults(detail);
      if (!rows.length) return;
      const delta = Number(actionTarget.dataset.searchStep || 0) < 0 ? -1 : 1;
      model.projectObjectSearchIndex = (Number(model.projectObjectSearchIndex || 0) + delta + rows.length) % rows.length;
      updateProjectObjectSearchUi(detail);
      model.root?.querySelector("[data-maturity-project-search]")?.focus();
      return;
    }
    if (isolated() && action === "clone-custom-template" && !fixedOriginal(detail) && !detail.project.temporaryTrial) {
      createStandaloneTemplateWorkspace(detail.template);
      return;
    }
    const lockedActions = new Set(["clone-custom-template", "add-category", "remove-category", "add-custom-scope", "add-custom-capability", "add-custom-focus", "add-custom-service", "remove-custom-focus", "move-template-node", "remove-template-node", "copy-template-subtree", "create-loose-node", "begin-template-inline-child", "add-template-child", "add-template-sibling", "commit-template-inline-create", "undo-template-change", "redo-template-change", "validate-template", "trigger-template-import", "trigger-score-import", "complete-assessment"]);
    if (detail.project.readOnly && lockedActions.has(action)) {
      showToast("正式报告项目已锁定；请新建项目或复制模板后继续评估", "error");
      return;
    }
    if (action === "reveal-score-group") {
      // Expanding the directory must never select or persist a scoring location.
      const { hierarchyLevel: level, hierarchyId: id } = actionTarget.dataset;
      if (!id || !["L0", "L1"].includes(level)) return;
      scoreDirectoryUi(detail).collapsed = false;
      hierarchyExpansion(detail).add(hierarchyKey(level, id));
      render();
      window.requestAnimationFrame(() => {
        if (activeDetail() !== detail) return;
        const toggles = model.root?.querySelectorAll(".maturity-v4-directory-toggle") || [];
        const toggle = [...toggles].find((el) => el.dataset.hierarchyLevel === level && el.dataset.hierarchyId === id);
        toggle?.focus({ preventScroll: true });
        toggle?.scrollIntoView({ block: "nearest", inline: "nearest" });
      });
      return;
    }
    if (action === "toggle-score-hierarchy") {
      const key = hierarchyKey(actionTarget.dataset.hierarchyLevel || "", actionTarget.dataset.hierarchyId || "");
      const expanded = hierarchyExpansion(detail);
      if (expanded.has(key)) expanded.delete(key);
      else expanded.add(key);
      render();
    }
    if (action === "calculate") calculateDetail(detail);
    if (action === "open-report") {
      model.activeTab = "report";
      render();
    }
    if (action === "select-capability") {
      if (scoringNavigationBlocked(detail, "")) return;
      setScoringCapability(detail, actionTarget.dataset.capabilityId || "");
      render();
    }
    if (action === "continue-overview-capability") {
      if (scoringNavigationBlocked(detail, "")) return;
      model.activeTab = "scoring";
      setScoringCapability(detail, actionTarget.dataset.capabilityId || "");
      render();
    }
    if (action === "select-score-l0") {
      if (scoringNavigationBlocked(detail, "")) return;
      setScoringHierarchy(detail, "L0", actionTarget.dataset.categoryId || "");
      render();
    }
    if (action === "select-score-l1") {
      if (scoringNavigationBlocked(detail, "")) return;
      setScoringHierarchy(detail, "L1", actionTarget.dataset.categoryId || "");
      render();
    }
    if (action === "select-focus") {
      if (scoringNavigationBlocked(detail, "")) return;
      setScoringFocus(detail, actionTarget.dataset.focusId || "");
      model.focusBatchOpen = false;
      model.focusBatchClearConfirmId = "";
      render();
    }
    if (action === "select-score-item") {
      if (scoringNavigationBlocked(detail, actionTarget.dataset.scoreItemId || "")) return;
      setScoringItem(detail, actionTarget.dataset.scoreItemId || "");
      render();
    }
    if (action === "open-project-object-result") {
      const objectType = actionTarget.dataset.objectType || "";
      const objectId = actionTarget.dataset.objectId || "";
      const scoreItemId = actionTarget.dataset.scoreItemId || "";
      const focusId = actionTarget.dataset.focusId || "";
      if (model.activeTab === "template") {
        const selected = templateNodeRecord(detail, objectType, objectId);
        if (!selected) {
          showToast("该对象当前不在模板画布中", "info");
          return;
        }
        model.selectedTemplateNodeType = selected.type;
        model.selectedTemplateNodeId = selected.id;
        model.templateInspectorOpen = true;
        model.projectObjectSearch = "";
        model.projectObjectSearchIndex = 0;
        expandTemplateAncestors(detail, selected);
        if (Number(model.templateMindmapZoom || 0.5) < 0.35) model.templateMindmapZoom = 0.5;
        render();
        window.requestAnimationFrame(() => positionTemplateMindmapViewport(detail, selected));
        return;
      }
      if (scoringNavigationBlocked(detail, scoreItemId)) return;
      model.activeTab = "scoring";
      model.projectObjectSearch = "";
      model.projectObjectSearchIndex = 0;
      if (["L0", "L1", "L2"].includes(objectType)) setScoringHierarchy(detail, objectType, objectId);
      else if (objectType === "FOCUS") setScoringFocus(detail, objectId);
      else if (objectType === "SERVICE" && scoreItemId) setScoringItem(detail, scoreItemId);
      else if (objectType === "SERVICE" && focusId) setScoringFocus(detail, focusId);
      render();
      if (scoreItemId) scheduleScoringLanding(detail, scoreItemId);
    }
    if (action === "toggle-focus-batch") {
      const selection = scoringSelection(detail);
      const batch = focusBatchState(detail, selection.scoreItems);
      if (!batch.hasServiceItems) {
        showToast(batch.target.reason, "info");
        return;
      }
      model.focusBatchOpen = !model.focusBatchOpen;
      model.focusBatchClearConfirmId = "";
      model.focusTargetClearConfirmId = "";
      render();
    }
    if (action === "toggle-capability-batch") {
      const capabilityId = actionTarget.dataset.capabilityId || "";
      const selection = scoringSelection(detail);
      const items = capabilityScoreItems(detail, capabilityId);
      const batch = capabilityBatchState(detail, items);
      if (selection.viewLevel !== "L2" || selection.viewId !== capabilityId || selection.capability?.id !== capabilityId) {
        showToast("当前能力已变化，请重新操作", "info");
        return;
      }
      if (!batch.hasItems) {
        showToast(batch.reason, "info");
        return;
      }
      model.capabilityBatchOpen = !model.capabilityBatchOpen;
      model.capabilityBatchClearConfirmId = "";
      model.capabilityTargetClearConfirmId = "";
      render();
    }
    if (action === "request-clear-capability-scores") {
      const capabilityId = actionTarget.dataset.capabilityId || "";
      const selection = scoringSelection(detail);
      const items = capabilityScoreItems(detail, capabilityId);
      const batch = capabilityBatchState(detail, items);
      if (selection.viewLevel !== "L2" || selection.viewId !== capabilityId || selection.capability?.id !== capabilityId) {
        showToast("当前能力已变化，请重新操作", "info");
        return;
      }
      if (!batch.current.canClear) {
        showToast(batch.reason, "info");
        return;
      }
      model.capabilityBatchClearConfirmId = capabilityId;
      render();
      return;
    }
    if (action === "cancel-clear-capability-scores") {
      model.capabilityBatchClearConfirmId = "";
      render();
      return;
    }
    if (action === "confirm-clear-capability-scores") {
      const capabilityId = actionTarget.dataset.capabilityId || "";
      const selection = scoringSelection(detail);
      const items = capabilityScoreItems(detail, capabilityId);
      const batch = capabilityBatchState(detail, items);
      if (selection.viewLevel !== "L2" || selection.viewId !== capabilityId || selection.capability?.id !== capabilityId || !batch.current.canClear) {
        showToast("当前能力已变化，或当前评分已不能清空，请重新操作", "info");
        return;
      }
      model.capabilityBatchClearConfirmId = "";
      updateCapabilityEntries(detail, capabilityId, (entry) => {
        if (entry.isApplicable === false) return false;
        entry.elements = {};
        entry.reviewElements = {};
      }, { scope: "CAPABILITY_CLEAR" });
      showToast("已清空当前 L2 能力全部下级四维评分，可以重新统一设置", "success");
      return;
    }
    if (action === "apply-capability-batch-level") {
      const capabilityId = actionTarget.dataset.capabilityId || "";
      const selection = scoringSelection(detail);
      const items = capabilityScoreItems(detail, capabilityId);
      const batch = capabilityBatchState(detail, items);
      const level = model.capabilityBatchLevel;
      const existingTargetMinimumLevel = capabilityExistingTargetMinimumLevel(detail, items);
      const maximumAllowedLevel = capabilityCurrentMaximumAllowedLevel(detail, items);
      if (selection.viewLevel !== "L2" || selection.viewId !== capabilityId || selection.capability?.id !== capabilityId) {
        showToast("当前能力已变化，请重新操作", "info");
        return;
      }
      if (!batch.current.canApply || !LEVELS.includes(level)) {
        showToast(batch.reason || "请选择有效等级", "info");
        return;
      }
      const allowedBatchLevels = batchAllowedLevels(detail, items).filter((candidate) => allowedLevelsForItem(selection.capability).includes(candidate));
      if (!allowedBatchLevels.includes(level)) {
        showToast(`当前能力下级共同允许 ${allowedLevelLabel(selection.capability)}，不能选择 ${level}`, "error");
        return;
      }
      if (LEVELS.indexOf(level) > LEVELS.indexOf(maximumAllowedLevel)) {
        showToast(`下级当前状态不能高于下级已有最低目标等级 ${existingTargetMinimumLevel}`, "error");
        return;
      }
      model.capabilityBatchClearConfirmId = "";
      updateCapabilityEntries(detail, capabilityId, (entry) => {
        if (entry.isApplicable === false) return false;
        entry.elements = DIMENSIONS.reduce((values, [key]) => ({ ...values, [key]: level }), {});
        entry.reviewElements = {};
      });
      showToast(`已将 ${level} 作为当前 L2 能力下级评估点的四维初始等级`, "success");
      return;
    }
    if (action === "request-clear-capability-targets") {
      const capabilityId = actionTarget.dataset.capabilityId || "";
      const selection = scoringSelection(detail);
      const items = capabilityScoreItems(detail, capabilityId);
      const batch = capabilityBatchState(detail, items);
      if (selection.viewLevel !== "L2" || selection.viewId !== capabilityId || selection.capability?.id !== capabilityId) {
        showToast("当前能力已变化，请重新操作", "info");
        return;
      }
      if (!batch.target.canClear) {
        showToast(batch.target.reason, "info");
        return;
      }
      model.capabilityTargetClearConfirmId = capabilityId;
      render();
      return;
    }
    if (action === "cancel-clear-capability-targets") {
      model.capabilityTargetClearConfirmId = "";
      render();
      return;
    }
    if (action === "confirm-clear-capability-targets") {
      const capabilityId = actionTarget.dataset.capabilityId || "";
      const selection = scoringSelection(detail);
      const items = capabilityScoreItems(detail, capabilityId);
      const batch = capabilityBatchState(detail, items);
      if (selection.viewLevel !== "L2" || selection.viewId !== capabilityId || selection.capability?.id !== capabilityId || !batch.target.canClear) {
        showToast("当前能力已变化，或下级目标已不能清空，请重新操作", "info");
        return;
      }
      model.capabilityTargetClearConfirmId = "";
      updateCapabilityEntries(detail, capabilityId, (entry) => {
        if (entry.isApplicable === false) return false;
        entry.targetElements = {};
        entry.targetDimensionNotes = {};
        entry.targetLevel = "";
        entry.targetReason = "";
        entry.targetConfirmed = false;
      }, { scope: "CAPABILITY_TARGET_CLEAR" });
      showToast("已清空当前 L2 能力全部下级目标，当前评分保持不变", "success");
      return;
    }
    if (action === "apply-capability-target-batch-level") {
      const capabilityId = actionTarget.dataset.capabilityId || "";
      const selection = scoringSelection(detail);
      const items = capabilityScoreItems(detail, capabilityId);
      const batch = capabilityBatchState(detail, items);
      const level = model.capabilityTargetBatchLevel;
      const currentMaximumLevel = capabilityCurrentMaximumLevel(detail, items);
      const minimumLevel = capabilityTargetMinimumLevel(detail, items);
      if (selection.viewLevel !== "L2" || selection.viewId !== capabilityId || selection.capability?.id !== capabilityId) {
        showToast("当前能力已变化，请重新操作", "info");
        return;
      }
      if (!batch.target.canApply || !LEVELS.includes(level)) {
        showToast(batch.target.reason || "请选择有效目标等级", "info");
        return;
      }
      const allowedBatchLevels = batchAllowedLevels(detail, items).filter((candidate) => allowedLevelsForItem(selection.capability).includes(candidate));
      if (!allowedBatchLevels.includes(level)) {
        showToast(`当前能力下级共同允许 ${allowedLevelLabel(selection.capability)}，不能选择 ${level}`, "error");
        return;
      }
      if (LEVELS.indexOf(level) < LEVELS.indexOf(minimumLevel)) {
        showToast(`下级目标状态不能低于下级当前最高等级 ${currentMaximumLevel}`, "error");
        return;
      }
      model.capabilityTargetClearConfirmId = "";
      updateCapabilityEntries(detail, capabilityId, (entry) => {
        if (entry.isApplicable === false) return false;
        entry.targetElements = DIMENSIONS.reduce((values, [key]) => ({ ...values, [key]: level }), {});
        syncLegacyTargetProjection(entry);
      }, { scope: "CAPABILITY_TARGET_BATCH" });
      showToast(`已将 ${level} 作为当前 L2 能力下级目标状态`, "success");
      return;
    }
    if (action === "request-clear-focus-scores") {
      const selection = scoringSelection(detail);
      const batch = focusBatchState(detail, selection.scoreItems);
      if (!batch.canClear) {
        showToast(batch.reason, "info");
        return;
      }
      model.focusBatchClearConfirmId = actionTarget.dataset.focusId || "";
      render();
    }
    if (action === "cancel-clear-focus-scores") {
      model.focusBatchClearConfirmId = "";
      render();
    }
    if (action === "confirm-clear-focus-scores") {
      const selection = scoringSelection(detail);
      const batch = focusBatchState(detail, selection.scoreItems);
      const focusId = actionTarget.dataset.focusId || "";
      if (!batch.canClear || focusId !== selection.focus?.id) {
        showToast(batch.reason || "当前关注点已变化，请重新操作", "info");
        return;
      }
      model.focusBatchClearConfirmId = "";
      updateFocusEntries(detail, focusId, (entry, item) => {
        if (item.itemType !== "SERVICE") return;
        entry.elements = {};
        entry.reviewElements = {};
      }, { scope: "FOCUS_CLEAR" });
      showToast("已清空当前关注点全部下级四维评分，可以重新统一设置", "success");
    }
    if (action === "apply-focus-batch-level") {
      const selection = scoringSelection(detail);
      const batch = focusBatchState(detail, selection.scoreItems);
      const level = model.focusBatchLevel;
      const existingTargetMinimumLevel = focusExistingTargetMinimumLevel(detail, selection.scoreItems);
      const maximumAllowedLevel = focusCurrentMaximumAllowedLevel(detail, selection.scoreItems);
      const allowedBatchLevels = batchAllowedLevels(detail, selection.scoreItems);
      if (!batch.canApply || !allowedBatchLevels.includes(level)) {
        showToast(batch.reason || "请选择有效等级", "info");
        return;
      }
      if (LEVELS.indexOf(level) > LEVELS.indexOf(maximumAllowedLevel)) {
        showToast(`下级当前状态不能高于下级已有最低目标等级 ${existingTargetMinimumLevel}`, "error");
        return;
      }
      model.focusBatchOpen = !batch.target.hasAll;
      model.focusBatchClearConfirmId = "";
      updateFocusEntries(detail, actionTarget.dataset.focusId, (entry, item) => {
        if (item.itemType !== "SERVICE" || entry.isApplicable === false) return;
        entry.elements = DIMENSIONS.reduce((values, [key]) => ({ ...values, [key]: level }), {});
        entry.reviewElements = {};
      });
      showToast(`已将 ${level} 作为下级评估点的四维初始等级`, "success");
    }
    if (action === "request-clear-focus-targets") {
      const selection = scoringSelection(detail);
      const batch = focusBatchState(detail, selection.scoreItems);
      if (!batch.target.canClear) {
        showToast(batch.target.reason, "info");
        return;
      }
      model.focusTargetClearConfirmId = actionTarget.dataset.focusId || "";
      render();
    }
    if (action === "cancel-clear-focus-targets") {
      model.focusTargetClearConfirmId = "";
      render();
    }
    if (action === "confirm-clear-focus-targets") {
      const selection = scoringSelection(detail);
      const batch = focusBatchState(detail, selection.scoreItems);
      const focusId = actionTarget.dataset.focusId || "";
      if (!batch.target.canClear || focusId !== selection.focus?.id) {
        showToast(batch.target.reason || "当前关注点已变化，请重新操作", "info");
        return;
      }
      model.focusTargetClearConfirmId = "";
      updateFocusEntries(detail, focusId, (entry, item) => {
        if (item.itemType !== "SERVICE") return;
        entry.targetElements = {};
        entry.targetDimensionNotes = {};
        entry.targetLevel = "";
        entry.targetReason = "";
        entry.targetConfirmed = false;
      }, { scope: "FOCUS_TARGET_CLEAR" });
      showToast("已清空当前关注点全部下级目标，当前评分保持不变", "success");
    }
    if (action === "apply-focus-target-batch-level") {
      const selection = scoringSelection(detail);
      const batch = focusBatchState(detail, selection.scoreItems);
      const level = model.focusTargetBatchLevel;
      const currentMaximumLevel = focusCurrentMaximumLevel(detail, selection.scoreItems);
      const minimumLevel = focusTargetMinimumLevel(detail, selection.scoreItems);
      const allowedBatchLevels = batchAllowedLevels(detail, selection.scoreItems);
      if (!batch.target.canApply || !allowedBatchLevels.includes(level)) {
        showToast(batch.target.reason || "请选择有效目标等级", "info");
        return;
      }
      if (LEVELS.indexOf(level) < LEVELS.indexOf(minimumLevel)) {
        showToast(`下级目标状态不能低于下级当前最高等级 ${currentMaximumLevel}`, "error");
        return;
      }
      model.focusBatchOpen = !batch.current.hasAll;
      model.focusTargetClearConfirmId = "";
      updateFocusEntries(detail, actionTarget.dataset.focusId, (entry, item) => {
        if (item.itemType !== "SERVICE" || entry.isApplicable === false) return;
        entry.targetElements = DIMENSIONS.reduce((values, [key]) => ({ ...values, [key]: level }), {});
        syncLegacyTargetProjection(entry);
      }, { scope: "FOCUS_TARGET_BATCH" });
      showToast(`已将 ${level} 作为下级评估点的四维目标等级`, "success");
    }
    if (action === "select-review-item") {
      model.selectedScoreItemId = model.selectedScoreItemId === actionTarget.dataset.scoreItemId ? "" : actionTarget.dataset.scoreItemId || "";
      render();
    }
    if (action === "adjust-first-blocker") {
      const blocker = list(detail?.scoreEntries).find((entry) => entry.isApplicable !== false && !scorePointIsComplete(detail, entry.scoreItemId, entry));
      if (blocker) openScoringItem(detail, blocker.scoreItemId, { firstMissing: true });
    }
    if (action === "adjust-review-item") openScoringItem(detail, actionTarget.dataset.scoreItemId, { firstMissing: true });
    if (action === "close-score-item") {
      model.selectedScoreItemId = "";
      render();
    }
    if (action === "next-score-item") {
      saveAndAdvanceScoreItem(detail, actionTarget.dataset.scoreItemId);
      return;
    }
    if (action === "next-l2-capability") {
      saveAndAdvanceL2Capability(detail, actionTarget.dataset.capabilityId || "");
      return;
    }
    if (action === "clear-score-filters") {
      model.scoringSearch = "";
      model.scoringStatus = "all";
      model.scoringEvidence = "all";
      render();
    }
    if (action === "clone-custom-template") cloneAsCustom(detail);
    if (action === "add-category") addCustomCategory(detail);
    if (action === "remove-category") removeCustomCategory(detail, actionTarget.dataset.categoryId);
    if (action === "add-custom-scope") addCustomScope(detail);
    if (action === "select-template-capability") {
      model.selectedTemplateCapabilityId = actionTarget.dataset.capabilityId || "";
      render();
    }
    if (action === "add-custom-capability") addCustomCapability(detail);
    if (action === "add-custom-focus") addCustomFocus(detail, actionTarget.dataset.capabilityId);
    if (action === "add-custom-service") addCustomServiceToFocus(detail, actionTarget.dataset.focusId);
    if (action === "remove-custom-focus") removeCustomFocus(detail, actionTarget.dataset.focusId);
    if (action === "start-add-loose-node") {
      const menu = model.templateCanvasContextMenu;
      const logicalViewport = maturityLogicalRectSize({ width: window.innerWidth, height: window.innerHeight });
      model.templateCanvasContextMenu = null;
      model.templateLooseComposer = menu ? {
        ...menu,
        x: Math.max(14, Math.min(logicalViewport.width - 310, menu.x)),
        y: Math.max(14, Math.min(logicalViewport.height - 286, menu.y)),
      } : null;
      render();
      window.setTimeout(() => document.getElementById("maturityLooseNodeName")?.select(), 0);
    }
    if (action === "cancel-add-loose-node") {
      model.templateLooseComposer = null;
      render();
    }
    if (action === "create-loose-node") createLooseTemplateNode(detail);
    if (action === "edit-template-node") {
      model.templateContextMenu = null;
      model.templateInspectorOpen = true;
      model.templateInspectorSaveMessage = "";
      render();
      window.setTimeout(() => model.root?.querySelector(".maturity-v40-inspector-fields input:not([type='checkbox']), .maturity-v40-inspector-fields select")?.focus(), 0);
    }
    if (action === "begin-template-inline-child") {
      beginTemplateInlineCreate(
        detail,
        actionTarget.dataset.templateParentType || "",
        actionTarget.dataset.templateParentId || "",
        actionTarget.dataset.templateChildType || "",
      );
    }
    if (action === "cancel-template-inline-create") {
      model.templateInlineCreate = null;
      model.templateInlineErrors = {};
      render();
    }
    if (action === "commit-template-inline-create") commitTemplateInlineCreate(detail);
    if (action === "copy-template-subtree") copyTemplateSubtree(detail);
    if (action === "add-template-child") {
      const selected = selectedTemplateNode(detail);
      const childType = templateQuickChildType(selected?.type);
      if (selected && childType) beginTemplateInlineCreate(detail, selected.type, selected.id, childType);
    }
    if (action === "add-template-sibling") {
      const sibling = templateSiblingParent(detail, selectedTemplateNode(detail));
      if (sibling) beginTemplateInlineCreate(detail, sibling.parentType, sibling.parentId, sibling.nodeType);
    }
    if (action === "undo-template-change") undoTemplateChange(detail);
    if (action === "redo-template-change") redoTemplateChange(detail);
    if (action === "move-template-node") moveSelectedTemplateNode(detail, actionTarget.dataset.direction);
    if (action === "remove-template-node") removeSelectedTemplateNode(detail);
    if (action === "validate-template") validateTemplate(detail);
    if (action === "export-template") exportTemplate(detail);
    if (action === "trigger-template-import") model.root.querySelector("[data-maturity-template-file]")?.click();
    if (action === "export-score-exchange") exportScoreExchange(detail);
    if (action === "trigger-score-import" && canScore(detail)) {
      model.importTrigger = actionTarget;
      const input = model.root.querySelector("[data-maturity-score-file]") || document.querySelector("#maturityShellHeaderActions [data-maturity-score-file]");
      if (input) {
        input.oncancel = () => {
          if (model.root && activeDetail() === detail) scoreImportButton(actionTarget)?.focus();
        };
        input.click();
      }
    }
    if (action === "discard-issues" && canScore(detail) && window.confirm("放弃未通过的文件行？已有评分仍会按实际缺项检查。")) {
      if (isolated()) submit(detail, "discard_issues");
      else {
        detail.scoreImportIssues = [];
        persistDetail(detail);
        render();
      }
    }
    if (action === "complete-assessment") completeAssessment(detail);
    if (action === "generate-report") generateReport(detail);
    if (action === "download-report") downloadReport(detail, actionTarget.dataset.format);
  }

  function handleChange(event) {
    const detail = activeDetail();
    if (archivedOriginal(detail)) return;
    if (immutable(detail) && event.target.matches("[data-maturity-l2-uniform-mode],[data-maturity-roadmap-field],[data-maturity-score-file]")) return;
    if (event.target.matches("[data-maturity-report-field], [data-maturity-report-v2-field], [data-maturity-roadmap-field]")) {
      flushScheduledDetailPersistence();
    }
    if (event.target.matches("[data-maturity-report-download-format]")) {
      model.reportDownloadFormat = event.target.value === "markdown" ? "markdown" : "html";
      render();
      window.setTimeout(() => model.root?.querySelector(`[data-maturity-report-download-format][value="${model.reportDownloadFormat}"]`)?.focus(), 0);
      return;
    }
    if (event.target.matches("[data-maturity-list-filter='status']")) {
      model.listStatus = event.target.value || "all";
      model.projectListPage = 1;
      render();
      return;
    }
    if (event.target.matches("[data-maturity-list-filter='templateType']")) {
      model.listTemplateType = event.target.value || "all";
      model.projectListPage = 1;
      render();
      return;
    }
    if (event.target.matches("[data-maturity-list-filter='owner']")) {
      model.listOwner = event.target.value || "all";
      model.projectListPage = 1;
      render();
      return;
    }
    if (event.target.matches("[data-maturity-list-filter='industry']")) {
      model.listIndustry = event.target.value || "all";
      model.projectListPage = 1;
      render();
      return;
    }
    if (event.target.matches("[data-maturity-page-size]")) {
      const pageSize = Number(event.target.value) || 5;
      if (event.target.dataset.maturityPageSize === "templates") {
        model.templateManagerPageSize = pageSize;
        model.templateManagerPage = 1;
      } else {
        model.projectListPageSize = pageSize;
        model.projectListPage = 1;
        model.expandedProjectId = "";
      }
      render();
      return;
    }
    if (event.target.matches("[data-create-field]")) {
      model.createDraft[event.target.dataset.createField] = event.target.value;
      delete model.createErrors[event.target.dataset.createField];
      return;
    }
    if (event.target.matches("[data-create-template-library-id]")) {
      model.createDraft.templateLibraryId = event.target.value;
      model.createDraft.source = sourceFor(event.target.value);
      const selected = templateLibraryRecords().find((item) => item.template.id === event.target.value);
      model.createDraft.intent = selected?.template.type === "custom" && selected.template.status === "validated" ? "direct" : "adjust";
      delete model.createErrors.templateType;
      render();
      return;
    }
    if (event.target.matches("[data-maturity-template-library-file]") && event.target.files?.[0]) {
      importTemplateToLibrary(event.target.files[0]);
      event.target.value = "";
      return;
    }
    if (!detail) return;
    if (event.target.matches("[data-maturity-l2-uniform-mode]")) {
      const capabilityId = text(event.target.dataset.capabilityId);
      const kind = event.target.dataset.scoreMode === "target" ? "target" : "current";
      const selection = scoringSelection(detail);
      if (selection.viewLevel !== "L2" || selection.viewId !== capabilityId || selection.capability?.id !== capabilityId) {
        render();
        return;
      }
      clearL2ValidationError(capabilityId);
      setCapabilityL2UniformMode(detail, capabilityId, kind, event.target.checked);
      render();
      return;
    }
    if (event.target.matches("select[data-maturity-roadmap-field]")) {
      updateImprovementRoadmapField(detail, text(event.target.dataset.capabilityId), text(event.target.dataset.maturityRoadmapField), event.target.value);
      return;
    }
    if (event.target.matches("[data-maturity-capability-jump]")) {
      const capabilityId = event.target.value;
      if (capabilityId && handlePendingBatch(detail, () => { setScoringCapability(detail, capabilityId); render(); })) return;
      if (capabilityId && scoringNavigationBlocked(detail, "")) { render(); return; }
      if (capabilityId) setScoringCapability(detail, capabilityId);
      render();
      return;
    }
    if (event.target.matches("[data-maturity-score-filter='status']")) {
      model.scoringStatus = event.target.value || "all";
      model.selectedScoreItemId = "";
      render();
      return;
    }
    if (event.target.matches("[data-maturity-score-filter='evidence']")) {
      model.scoringEvidence = event.target.value || "all";
      model.selectedScoreItemId = "";
      render();
      return;
    }
    if (detail.project.readOnly && event.target.matches("[data-template-root-field], [data-template-loose-field], [data-template-capability-field], [data-template-category-field], [data-template-focus-field], [data-template-service-field], [data-template-mapping-field], [data-maturity-template-file], [data-maturity-score-file]")) {
      render();
      showToast("正式报告项目已锁定；模板不能继续修改", "error");
      return;
    }
    if (event.target.matches("[data-template-root-field], [data-template-loose-field], [data-template-capability-field], [data-template-category-field], [data-template-focus-field], [data-template-service-field], [data-template-mapping-field]")) {
      const saveStatus = model.root?.querySelector(".maturity-v52-node-save-status");
      if (saveStatus) {
        saveStatus.textContent = "有未保存修改";
        saveStatus.classList.remove("is-saved", "is-error");
      }
      model.templateInspectorSaveMessage = "";
      return;
    }
    if (event.target.matches("[data-capability-applicability-toggle]")) {
      const capabilityId = text(event.target.dataset.capabilityId).trim();
      const selection = scoringSelection(detail);
      if (!capabilityId || selection.capability?.id !== capabilityId) {
        render();
        return;
      }
      const capability = selection.capability;
      if (isolated() && capabilityL2BatchDraftPending(detail, capabilityId)) {
        showToast("请先保存或放弃当前能力的草稿，再调整适用性。", "info");
        return;
      }
      const isApplicable = event.target.checked;
      updateCapabilityEntries(detail, capabilityId, (entry) => {
        entry.isApplicable = isApplicable;
        entry.naReason = isApplicable ? entry.naReason : entry.naReason || `${capability.code || "当前"} ${capability.name || "能力"}整体标记为不适用。`;
      }, { scope: "CAPABILITY_APPLICABILITY" });
      return;
    }
    if (event.target.matches("[data-focus-applicability-toggle]")) {
      const focusId = event.target.dataset.focusId;
      const focus = list(detail.template?.focuses).find((item) => item.id === focusId) || {};
      const isApplicable = event.target.checked;
      updateFocusEntries(detail, focusId, (entry) => {
        entry.isApplicable = isApplicable;
        entry.naReason = isApplicable ? entry.naReason : entry.naReason || `${focus.code || "当前"} ${focus.name || "关注点"}整体标记为不适用。`;
      });
      return;
    }
    if (event.target.matches("[data-focus-applicability]")) {
      const isApplicable = event.target.value !== "false";
      updateFocusEntries(detail, event.target.dataset.focusId, (entry) => {
        entry.isApplicable = isApplicable;
        if (!isApplicable) entry.naReason ||= "";
      });
      return;
    }
    if (event.target.matches("[data-focus-score-dimension]")) {
      const key = event.target.dataset.focusScoreDimension;
      const value = event.target.value;
      const conflictingEntry = list(detail.template?.scoreItems)
        .filter((item) => item.focusId === event.target.dataset.focusId && item.itemType === "SERVICE")
        .map((item) => scoreEntry(detail, item.id))
        .find((entry) => entry.isApplicable !== false
          && LEVELS.includes(entry.targetElements?.[key])
          && LEVELS.indexOf(value) > LEVELS.indexOf(entry.targetElements[key]));
      if (conflictingEntry) {
        showToast(`下级当前状态不能高于已有目标状态 ${conflictingEntry.targetElements?.[key]}`, "error");
        render();
        return;
      }
      updateFocusEntries(detail, event.target.dataset.focusId, (entry) => {
        if (entry.isApplicable === false) return;
        entry.elements = { ...(entry.elements || {}), [key]: value };
        entry.reviewElements = {};
      });
      return;
    }
    if (event.target.matches("[data-focus-score-field='targetLevel']")) {
      const value = event.target.value;
      const focusItems = list(detail.template?.scoreItems).filter((item) => item.focusId === event.target.dataset.focusId);
      const currentMaximumLevel = focusCurrentMaximumLevel(detail, focusItems);
      const minimumLevel = focusTargetMinimumLevel(detail, focusItems);
      if (!minimumLevel || LEVELS.indexOf(value) < LEVELS.indexOf(minimumLevel)) {
        showToast(`下级目标状态不能低于下级当前最高等级 ${currentMaximumLevel}`, "error");
        render();
        return;
      }
      updateFocusEntries(detail, event.target.dataset.focusId, (entry) => {
        if (entry.isApplicable === false) return;
        entry.targetElements = DIMENSIONS.reduce((values, [key]) => ({ ...values, [key]: value }), {});
        syncLegacyTargetProjection(entry);
      }, { scope: "FOCUS_TARGET_BATCH" });
      return;
    }
    if (event.target.matches("[data-score-applicability]")) {
      const isApplicable = event.target.type === "checkbox" ? event.target.checked : event.target.value !== "false";
      updateScoreEntry(detail, event.target.dataset.scoreItemId, { isApplicable, naReason: scoreEntry(detail, event.target.dataset.scoreItemId).naReason || "" });
      return;
    }
    if (event.target.matches("[data-score-dimension]")) {
      const entry = scoreEntry(detail, event.target.dataset.scoreItemId);
      if (currentLevelIsAboveTarget(entry, event.target.dataset.scoreDimension, event.target.value)) {
        showToast(`当前状态不能高于目标状态 ${entry.targetElements?.[event.target.dataset.scoreDimension]}`, "error");
        render();
        return;
      }
      updateScoreEntry(detail, event.target.dataset.scoreItemId, { elements: { ...(entry.elements || {}), [event.target.dataset.scoreDimension]: event.target.value }, reviewElements: {} });
      return;
    }
    if (event.target.matches("[data-score-review-dimension]")) {
      const entry = scoreEntry(detail, event.target.dataset.scoreItemId);
      if (currentLevelIsAboveTarget(entry, event.target.dataset.scoreReviewDimension, event.target.value)) {
        showToast(`复核状态不能高于目标状态 ${entry.targetElements?.[event.target.dataset.scoreReviewDimension]}`, "error");
        render();
        return;
      }
      updateScoreEntry(detail, event.target.dataset.scoreItemId, { reviewElements: { ...(entry.reviewElements || {}), [event.target.dataset.scoreReviewDimension]: event.target.value } });
      return;
    }
    if (event.target.matches("[data-score-field]")) {
      updateScoreEntry(detail, event.target.dataset.scoreItemId, { [event.target.dataset.scoreField]: event.target.value });
      return;
    }
    // A text field's change can run between pointerdown and click on the
    // next control. Commit the value without replacing that control.
    if (event.target.matches("[data-score-text]")) {
      updateScoreEntry(detail, event.target.dataset.scoreItemId, { [event.target.dataset.scoreText]: event.target.value }, { rerender: false });
      return;
    }
    if (event.target.matches("[data-score-dimension-note]")) {
      const entry = scoreEntry(detail, event.target.dataset.scoreItemId);
      updateScoreEntry(detail, event.target.dataset.scoreItemId, { dimensionNotes: { ...(entry.dimensionNotes || {}), [event.target.dataset.scoreDimensionNote]: event.target.value } }, { rerender: false });
      return;
    }
    if (event.target.matches("[data-score-target-dimension-note]")) {
      const entry = scoreEntry(detail, event.target.dataset.scoreItemId);
      entry.targetDimensionNotes = { ...(entry.targetDimensionNotes || {}), [event.target.dataset.scoreTargetDimensionNote]: event.target.value };
      syncLegacyTargetProjection(entry);
      updateScoreEntry(detail, event.target.dataset.scoreItemId, { targetDimensionNotes: entry.targetDimensionNotes, targetReason: entry.targetReason }, { rerender: false });
      return;
    }
    if (event.target.matches("[data-maturity-template-file]") && event.target.files?.[0]) importTemplate(detail, event.target.files[0]);
    if (event.target.matches("[data-maturity-score-file]") && event.target.files?.[0]) {
      importScoreExchange(detail, event.target.files[0]);
      event.target.value = "";
    }
  }

  function syncReportV2ProgressDom(detail) {
    const progress = reportV2Progress(detail);
    const root = model.root;
    const filledNode = root?.querySelector("[data-report-v2-filled]");
    const totalNode = root?.querySelector("[data-report-v2-total]");
    const progressBar = root?.querySelector("[data-report-v2-progress]");
    const progressOwner = progressBar?.parentElement;
    const stateNode = root?.querySelector("[data-report-v2-state]");
    if (filledNode) filledNode.textContent = String(progress.filled);
    if (totalNode) totalNode.textContent = String(progress.total);
    if (progressBar) progressBar.style.width = `${progress.percent}%`;
    if (progressOwner) progressOwner.setAttribute("aria-valuenow", progress.percent.toFixed(0));
    if (stateNode) stateNode.textContent = progress.filled === progress.total ? "内容已齐，可提交复核" : `尚缺 ${progress.total - progress.filled} 项人工结论`;
    REPORT_V2_STAGES.forEach((stage) => {
      const fields = REPORT_V2_FIELDS.filter((field) => field.stage === stage.id);
      const filled = fields.filter((field) => text(progress.conclusions[field.id]).trim()).length;
      const node = root?.querySelector(`[data-report-v2-stage-count="${stage.id}"]`);
      if (node) node.textContent = `${filled}/${fields.length}`;
    });
    const shellBadge = document.querySelector("#maturityShellHeaderActions .maturity-v38-shell-state .maturity-v1-status");
    if (shellBadge) {
      shellBadge.textContent = `${progress.filled} / ${progress.total} 已填写`;
      shellBadge.classList.toggle("is-good", progress.filled === progress.total);
      shellBadge.classList.toggle("is-active", progress.filled !== progress.total);
    }
  }

  function updateReportV2Conclusion(detail, fieldId, rawValue, source) {
    const field = REPORT_V2_FIELDS.find((item) => item.id === fieldId);
    if (!detail || !field) return;
    let value = text(rawValue).replaceAll("\r", "");
    if (field.singleLine) value = value.replace(/\s*\n\s*/g, " ");
    value = value.slice(0, field.maxLength);
    detail.reportV2Conclusions = { ...defaultReportV2Conclusions(), ...(detail.reportV2Conclusions || {}), [fieldId]: value };
    detail.reportV2Dirty = true;
    detail.project.updatedAt = nowLabel();
    scheduleDetailPersistence(detail);
    const textarea = model.root?.querySelector(`[data-maturity-report-v2-field="${CSS.escape(fieldId)}"]`);
    const preview = model.root?.querySelector(`[data-maturity-report-v2-preview-field="${CSS.escape(fieldId)}"]`);
    if (textarea && textarea !== source && textarea.value !== value) textarea.value = value;
    if (preview && preview !== source && preview.textContent !== value) preview.textContent = value;
    if (preview && preview === source && preview.textContent !== value) preview.textContent = value;
    if (preview) {
      preview.closest(".maturity-v38-preview-field")?.classList.toggle("is-empty", !value.trim());
      preview.closest(".maturity-v38-preview-field")?.classList.toggle("has-content", Boolean(value.trim()));
    }
    const count = model.root?.querySelector(`[data-report-v2-field-count="${CSS.escape(fieldId)}"]`);
    if (count) count.textContent = String(value.trim().length);
    syncReportV2ProgressDom(detail);
  }

  function handleInput(event) {
    if (archivedOriginal(activeDetail())) return;
    if (event.target.matches("[data-project-info-field]")) {
      model.projectInfoDraft[event.target.dataset.projectInfoField] = event.target.value;
      return;
    }
    if (immutable(activeDetail()) && event.target.matches("[data-maturity-report-field],[data-maturity-report-v2-field],[data-maturity-report-v2-preview-field],[data-maturity-roadmap-field],[data-maturity-l2-dimension-note]")) return;
    if (event.target.matches("[data-maturity-l2-dimension-note]")) {
      const detail = activeDetail();
      if (!canScore(detail)) return;
      const capabilityId = text(event.target.dataset.capabilityId || detail?.scoringLocation?.viewId || model.selectedScoreViewId);
      const kind = event.target.dataset.maturityL2DimensionNote === "target" ? "targetNotes" : "currentNotes";
      setCapabilityL2BatchDraft(detail, capabilityId, kind, event.target.dataset.element, event.target.value);
      const footerState = model.root?.querySelector("[data-maturity-l2-score-footer] > small");
      if (footerState) footerState.textContent = "未应用到下级";
      if (isolated()) syncIsolatedSaveState(detail);
      return;
    }
    if (event.target.matches("[data-template-root-field], [data-template-loose-field], [data-template-capability-field], [data-template-category-field], [data-template-focus-field], [data-template-service-field], [data-template-mapping-field]")) {
      const saveStatus = model.root?.querySelector(".maturity-v52-node-save-status");
      if (saveStatus) {
        saveStatus.textContent = "有未保存修改";
        saveStatus.classList.remove("is-saved", "is-error");
      }
      model.templateInspectorSaveMessage = "";
      return;
    }
    if (event.target.matches("[data-maturity-focus-batch-slider]")) {
      const minimumValue = Math.max(1, Math.min(5, Number(event.target.dataset.maturityMinLevel || 1)));
      const maximumValue = Math.max(minimumValue, Math.min(5, Number(event.target.dataset.maturityMaxLevel || 5)));
      const requestedValue = Math.max(1, Math.min(5, Math.round(Number(event.target.value || 1))));
      const value = Math.max(minimumValue, Math.min(maximumValue, requestedValue));
      event.target.value = String(value);
      const index = value - 1;
      const level = LEVELS[index];
      const kind = event.target.dataset.maturityFocusBatchSlider === "target" ? "target" : "current";
      const ownerType = event.target.dataset.maturityBatchOwner === "capability" ? "capability" : "focus";
      if (kind === "target") model[ownerType === "capability" ? "capabilityTargetBatchLevel" : "focusTargetBatchLevel"] = level;
      else model[ownerType === "capability" ? "capabilityBatchLevel" : "focusBatchLevel"] = level;
      const control = event.target.closest(".maturity-v9-score-slider");
      control?.style.setProperty("--maturity-score-progress", `${index * 25}%`);
      control?.style.setProperty("--maturity-score-ratio", `${index / 4}`);
      const label = control?.querySelector(`[data-focus-batch-slider-label="${kind}"]`);
      if (label) label.textContent = `${level} ${LEVEL_NAMES[level]}`;
      event.target.setAttribute("aria-valuetext", `${level} ${LEVEL_NAMES[level]}`);
      return;
    }
    if (event.target.matches("[data-create-field]")) {
      model.createDraft[event.target.dataset.createField] = event.target.value;
      delete model.createErrors[event.target.dataset.createField];
      return;
    }
    if (event.target.matches("[data-maturity-report-field]")) {
      const detail = activeDetail();
      if (!detail) return;
      detail.reportNarrative = { ...defaultReportNarrative(), ...(detail.reportNarrative || {}), [event.target.dataset.maturityReportField]: event.target.value };
      detail.reportNarrativeDirty = true;
      detail.project.updatedAt = nowLabel();
      scheduleDetailPersistence(detail);
      return;
    }
    if (event.target.matches("[data-maturity-report-v2-field]")) {
      updateReportV2Conclusion(activeDetail(), event.target.dataset.maturityReportV2Field, event.target.value, event.target);
      return;
    }
    if (event.target.matches("[data-maturity-report-v2-preview-field]")) {
      updateReportV2Conclusion(activeDetail(), event.target.dataset.maturityReportV2PreviewField, event.target.innerText, event.target);
      return;
    }
    if (event.target.matches("[data-maturity-roadmap-field]:not(select)")) {
      const detail = activeDetail();
      if (!detail) return;
      updateImprovementRoadmapField(detail, text(event.target.dataset.capabilityId), text(event.target.dataset.maturityRoadmapField), event.target.value);
      return;
    }
    if (event.target.matches("[data-maturity-list-search]")) {
      model.listSearch = event.target.value;
      model.projectListPage = 1;
      render();
      return;
    }
    if (event.target.matches("[data-maturity-project-search]")) {
      model.projectObjectSearch = event.target.value;
      model.projectObjectSearchIndex = 0;
      if (!event.isComposing) updateProjectObjectSearchUi(activeDetail(), event.target);
      return;
    }
    if (event.target.matches("[data-maturity-score-search]")) {
      model.scoringSearch = event.target.value;
      model.selectedScoreItemId = "";
      render();
      return;
    }
    if (event.target.matches("[data-score-text]")) {
      const detail = activeDetail();
      if (!detail || detail.project.readOnly) return;
      const entry = scoreEntry(detail, event.target.dataset.scoreItemId);
      entry[event.target.dataset.scoreText] = event.target.value;
      entry.status = entry.isApplicable === false ? "not_applicable" : entryIsComplete(entry) ? "scored" : "incomplete";
      entry.lastUpdateScope = "ITEM";
      entry.lastUpdatedAt = nowLabel();
      markCalculationDirty(detail);
      touchDetail(detail, { invalidateReport: true });
      scheduleCalculation(detail);
    }
    if (event.target.matches("[data-score-dimension-note]")) {
      const detail = activeDetail();
      if (!detail || detail.project.readOnly) return;
      const entry = scoreEntry(detail, event.target.dataset.scoreItemId);
      entry.l2CurrentIndividuallyAdjusted = true;
      entry.dimensionNotes = { ...(entry.dimensionNotes || {}), [event.target.dataset.scoreDimensionNote]: event.target.value };
      entry.lastUpdateScope = "ITEM";
      entry.lastUpdatedAt = nowLabel();
      touchDetail(detail, { invalidateReport: true });
    }
    if (event.target.matches("[data-score-target-dimension-note]")) {
      const detail = activeDetail();
      if (!detail || detail.project.readOnly) return;
      const entry = scoreEntry(detail, event.target.dataset.scoreItemId);
      entry.l2TargetIndividuallyAdjusted = true;
      entry.targetDimensionNotes = { ...(entry.targetDimensionNotes || {}), [event.target.dataset.scoreTargetDimensionNote]: event.target.value };
      syncLegacyTargetProjection(entry);
      entry.lastUpdateScope = "ITEM";
      entry.lastUpdatedAt = nowLabel();
      touchDetail(detail, { invalidateReport: true });
    }
    if (event.target.matches("[data-focus-na-reason]")) {
      const detail = activeDetail();
      if (!detail || detail.project.readOnly) return;
      const focusId = event.target.dataset.focusId;
      const itemIds = new Set(list(detail.template?.scoreItems).filter((item) => item.focusId === focusId).map((item) => item.id));
      list(detail.scoreEntries).filter((entry) => itemIds.has(entry.scoreItemId) && entry.isApplicable === false).forEach((entry) => {
        retainManualSides(entry, manualScoreSides(entry));
        entry.naReason = event.target.value;
        entry.status = "not_applicable";
        entry.lastUpdateScope = "FOCUS_BATCH";
        entry.lastUpdatedAt = nowLabel();
      });
      markCalculationDirty(detail);
      touchDetail(detail, { invalidateReport: true });
      scheduleCalculation(detail);
    }
  }

  function handleCompositionEnd(event) {
    if (!event.target.matches?.("[data-maturity-project-search]")) return;
    model.projectObjectSearch = event.target.value;
    model.projectObjectSearchIndex = 0;
    updateProjectObjectSearchUi(activeDetail(), event.target);
  }

  function clearTemplateDropTargets() {
    model.root?.querySelectorAll(".is-template-drop-target, .is-template-parent-drop-target").forEach((node) => {
      node.classList.remove("is-template-drop-target", "is-template-parent-drop-target");
    });
  }

  function clearTemplateDropCandidates() {
    model.root?.querySelectorAll(".is-template-drop-candidate").forEach((node) => node.classList.remove("is-template-drop-candidate"));
  }

  function templateRectSnapshot(rect) {
    return {
      top: Number(rect?.top || 0),
      right: Number(rect?.right || 0),
      bottom: Number(rect?.bottom || 0),
      left: Number(rect?.left || 0),
      width: Number(rect?.width || 0),
      height: Number(rect?.height || 0),
    };
  }

  function refreshTemplateDropCandidateRects(state) {
    if (!state?.dropCandidates) return;
    state.dropCandidateRects = state.dropCandidates.map((element) => ({
      element,
      rect: templateRectSnapshot(element.getBoundingClientRect()),
    }));
    state.dropCandidateRectMap = new Map(state.dropCandidateRects.map((entry) => [entry.element, entry.rect]));
    state.dropCandidateRectsDirty = false;
    if (state.dragMetrics) state.dragMetrics.rectRebuilds += 1;
  }

  function shiftTemplateDropCandidateRects(state, deltaX, deltaY) {
    if (!state?.dropCandidateRects?.length || (!deltaX && !deltaY)) return;
    state.dropCandidateRects.forEach((entry) => {
      entry.rect.top += deltaY;
      entry.rect.right += deltaX;
      entry.rect.bottom += deltaY;
      entry.rect.left += deltaX;
    });
  }

  function templateDropRect(state, dropTarget) {
    if (!dropTarget) return null;
    if (state?.dropCandidateRectsDirty) refreshTemplateDropCandidateRects(state);
    return state?.dropCandidateRectMap?.get(dropTarget) || templateRectSnapshot(dropTarget.getBoundingClientRect());
  }

  function templateDropMagnetPoint(state, dropTarget, clientX, clientY) {
    const pointer = { x: clientX + 16, y: clientY + 14 };
    if (!dropTarget) return pointer;
    const rect = templateDropRect(state, dropTarget);
    const isParentTarget = templateQuickChildType(dropTarget.dataset.templateDropType || "") === (state.visualType || state.type);
    const ghostWidth = Math.min(250, Math.max(180, window.innerWidth - 32));
    const ghostHeight = 62;
    let dockX;
    let dockY;
    if (isParentTarget) {
      dockX = rect.right + ghostWidth + 20 <= window.innerWidth ? rect.right + 18 : rect.left - ghostWidth - 18;
      dockY = rect.top + rect.height / 2 - ghostHeight / 2;
    } else {
      dockX = rect.left;
      dockY = rect.bottom + 12;
    }
    dockX = Math.max(12, Math.min(window.innerWidth - ghostWidth - 12, dockX));
    dockY = Math.max(12, Math.min(window.innerHeight - ghostHeight - 12, dockY));
    const strength = isParentTarget ? 0.72 : 0.58;
    return {
      x: pointer.x + (dockX - pointer.x) * strength,
      y: pointer.y + (dockY - pointer.y) * strength,
      isParentTarget,
    };
  }

  function renderTemplateDragGhost(state, clientX, clientY, dropTarget = null) {
    if (!state.ghost) {
      const ghost = document.createElement("div");
      ghost.className = `maturity-v44-drag-ghost is-${state.type.toLowerCase()}`;
      ghost.setAttribute("aria-hidden", "true");
      const card = document.createElement("div");
      const badge = document.createElement("span");
      const title = document.createElement("strong");
      const hint = document.createElement("small");
      card.className = "maturity-v44-drag-ghost-card";
      badge.className = "maturity-v44-drag-ghost-badge";
      badge.textContent = state.source?.querySelector(".maturity-v41-node-badge")?.textContent?.trim() || templateTypeName(state.type);
      title.textContent = state.source?.querySelector("strong")?.textContent?.trim()
        || state.source?.textContent?.replace(/\s+/g, " ").trim()
        || templateTypeName(state.type);
      hint.textContent = "移动节点及全部下级";
      card.append(badge, title, hint);
      ghost.append(card);
      document.body.appendChild(ghost);
      document.body.classList.add("is-template-node-dragging");
      state.ghost = ghost;
      state.ghostHint = hint;
      model.root?.querySelector("[data-template-visual-editor]")?.classList.add("is-template-drag-active");
    }
    const magnet = templateDropMagnetPoint(state, dropTarget, clientX, clientY);
    state.ghost.style.setProperty("--maturity-drag-x", `${Math.round(magnet.x)}px`);
    state.ghost.style.setProperty("--maturity-drag-y", `${Math.round(magnet.y)}px`);
    const parentSnap = Boolean(dropTarget && magnet.isParentTarget);
    if (state.ghostDropTarget !== dropTarget || state.ghostParentSnap !== parentSnap) {
      const targetName = dropTarget?.querySelector("strong")?.textContent?.trim() || templateTypeName(dropTarget?.dataset.templateDropType || "");
      state.ghost.classList.toggle("is-over-target", Boolean(dropTarget));
      state.ghost.classList.toggle("is-parent-snap", parentSnap);
      state.ghostHint.textContent = dropTarget
        ? parentSnap
          ? `松开吸附到「${targetName}」下级`
          : "松开调整至此位置"
        : "移动节点及全部下级";
      state.ghostDropTarget = dropTarget;
      state.ghostParentSnap = parentSnap;
    }
  }

  function animateTemplateNodeDrop(type, id) {
    window.requestAnimationFrame(() => {
      const node = Array.from(model.root?.querySelectorAll("[data-template-node-type][data-template-node-id]") || [])
        .find((candidate) => candidate.dataset.templateNodeType === type && candidate.dataset.templateNodeId === id);
      if (!node) return;
      node.classList.add("is-template-drop-settling");
      node.addEventListener("animationend", () => node.classList.remove("is-template-drop-settling"), { once: true });
    });
  }

  function markTemplateDropCandidates(detail, state) {
    clearTemplateDropCandidates();
    state.dropCandidates = [];
    model.root?.querySelectorAll("[data-template-drop-type][data-template-drop-id]").forEach((candidate) => {
      if (templateDropIsValid(detail, state.type, state.id, candidate.dataset.templateDropType || "", candidate.dataset.templateDropId || "")) {
        candidate.classList.add("is-template-drop-candidate");
        state.dropCandidates.push(candidate);
      }
    });
    refreshTemplateDropCandidateRects(state);
  }

  function templateDropTargetAt(detail, state, clientX, clientY) {
    if (state.dropCandidateRectsDirty) refreshTemplateDropCandidateRects(state);
    const direct = document.elementFromPoint(clientX, clientY)?.closest?.("[data-template-drop-type][data-template-drop-id]");
    if (direct && templateDropIsValid(detail, state.type, state.id, direct.dataset.templateDropType || "", direct.dataset.templateDropId || "")) return direct;
    let nearest = null;
    let nearestDistance = 88;
    state.dropCandidateRects?.forEach(({ element: candidate, rect }) => {
      if (!rect.width || !rect.height || rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth) return;
      const distanceX = Math.max(rect.left - clientX, 0, clientX - rect.right);
      const distanceY = Math.max(rect.top - clientY, 0, clientY - rect.bottom);
      const distance = Math.hypot(distanceX, distanceY);
      if (distance < nearestDistance) {
        nearest = candidate;
        nearestDistance = distance;
      }
    });
    return nearest;
  }

  function templateAutoPanDelta(state) {
    if (!state?.viewport || !state?.stage) return { x: 0, y: 0 };
    if (!state.viewportRect || state.viewportRectDirty) {
      state.viewportRect = templateRectSnapshot(state.viewport.getBoundingClientRect());
      state.viewportRectDirty = false;
    }
    const rect = state.viewportRect;
    const clientX = state.latestClientX;
    const clientY = state.latestClientY;
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return;
    const edge = 52;
    return {
      x: clientX < rect.left + edge ? 14 : clientX > rect.right - edge ? -14 : 0,
      y: clientY < rect.top + edge ? 14 : clientY > rect.bottom - edge ? -14 : 0,
    };
  }

  function cancelTemplateDragFrames(state) {
    if (!state) return;
    if (state.moveFrame) window.cancelAnimationFrame(state.moveFrame);
    if (state.autoPanFrame) window.cancelAnimationFrame(state.autoPanFrame);
    state.moveFrame = 0;
    state.autoPanFrame = 0;
  }

  function updateTemplateDropTargetState(state, dropTarget) {
    if (state.currentDropTarget === dropTarget) return;
    state.currentDropTarget?.classList.remove("is-template-drop-target", "is-template-parent-drop-target");
    state.currentDropTarget = dropTarget;
    if (dropTarget) {
      dropTarget.classList.add("is-template-drop-target");
      if (templateQuickChildType(dropTarget.dataset.templateDropType || "") === state.visualType) {
        dropTarget.classList.add("is-template-parent-drop-target");
      }
    }
    if (state.dragMetrics) state.dragMetrics.targetMutations += 1;
  }

  function templateDragNow() {
    return window.performance?.now?.() ?? Date.now();
  }

  function scheduleTemplateDragFrame(detail, state) {
    if (!state?.active || state.moveFrame || state.cancelled) return;
    state.moveFrame = window.requestAnimationFrame(() => {
      state.moveFrame = 0;
      if (model.templateMouseDrag !== state || !state.active || state.cancelled) return;
      const startedAt = templateDragNow();
      const dropTarget = templateDropTargetAt(detail, state, state.latestClientX, state.latestClientY);
      updateTemplateDropTargetState(state, dropTarget);
      renderTemplateDragGhost(state, state.latestClientX, state.latestClientY, dropTarget);
      if (state.dragMetrics) {
        state.dragMetrics.frameDurations.push(templateDragNow() - startedAt);
        state.dragMetrics.eventLatencies.push(Math.max(0, startedAt - state.latestEventTime));
      }
    });
  }

  function scheduleTemplateAutoPan(detail, state) {
    if (!state?.active || state.cancelled) return;
    const delta = templateAutoPanDelta(state) || { x: 0, y: 0 };
    if (!delta.x && !delta.y) {
      if (state.autoPanFrame) window.cancelAnimationFrame(state.autoPanFrame);
      state.autoPanFrame = 0;
      return;
    }
    if (state.autoPanFrame) return;
    const run = () => {
      state.autoPanFrame = 0;
      if (model.templateMouseDrag !== state || !state.active || state.cancelled) return;
      const nextDelta = templateAutoPanDelta(state) || { x: 0, y: 0 };
      if (!nextDelta.x && !nextDelta.y) return;
      model.templateMindmapPanX += nextDelta.x;
      model.templateMindmapPanY += nextDelta.y;
      state.stage.style.transform = `translate(${Math.round(model.templateMindmapPanX)}px, ${Math.round(model.templateMindmapPanY)}px) scale(${Number(model.templateMindmapZoom || 0.5)})`;
      const screenScale = Number(state.adaptiveScale || 1);
      shiftTemplateDropCandidateRects(state, nextDelta.x * screenScale, nextDelta.y * screenScale);
      scheduleTemplateDragFrame(detail, state);
      state.autoPanFrame = window.requestAnimationFrame(run);
    };
    state.autoPanFrame = window.requestAnimationFrame(run);
  }

  function invalidateTemplateDragGeometry(state = model.templateMouseDrag) {
    if (!state?.active) return;
    state.dropCandidateRectsDirty = true;
    state.viewportRectDirty = true;
    scheduleTemplateDragFrame(state.detail, state);
    scheduleTemplateAutoPan(state.detail, state);
  }

  function percentile(values, ratio) {
    if (!values?.length) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1))];
  }

  function startTemplateDragMetrics(state) {
    if (!state?.dragMetrics || !window.PerformanceObserver?.supportedEntryTypes?.includes?.("longtask")) return;
    const collect = (entries) => entries.forEach((entry) => state.dragMetrics.longTasks.push(Number(entry.duration || 0)));
    state.dragMetrics.longTaskSupported = true;
    state.dragMetricsObserver = new window.PerformanceObserver((list) => collect(list.getEntries()));
    state.dragMetricsObserver.observe({ type: "longtask", buffered: false });
  }

  function reportTemplateDragMetrics(state, outcome) {
    if (!state?.dragMetrics || state.dragMetrics.reported) return;
    state.dragMetrics.reported = true;
    state.dragMetricsObserver?.takeRecords?.().forEach((entry) => state.dragMetrics.longTasks.push(Number(entry.duration || 0)));
    state.dragMetricsObserver?.disconnect?.();
    const durations = state.dragMetrics.frameDurations;
    const latencies = state.dragMetrics.eventLatencies;
    const summary = {
      outcome,
      moveEvents: state.dragMetrics.moveEvents,
      dragFrames: durations.length,
      durationP95: Math.round(percentile(durations, 0.95) * 100) / 100,
      durationP99: Math.round(percentile(durations, 0.99) * 100) / 100,
      latencyP50: Math.round(percentile(latencies, 0.5) * 100) / 100,
      latencyP95: Math.round(percentile(latencies, 0.95) * 100) / 100,
      rectRebuilds: state.dragMetrics.rectRebuilds,
      targetMutations: state.dragMetrics.targetMutations,
      longTaskSupported: state.dragMetrics.longTaskSupported,
      longTaskCount: state.dragMetrics.longTasks.length,
      maxLongTask: Math.round(Math.max(0, ...state.dragMetrics.longTasks) * 100) / 100,
    };
    document.documentElement.dataset.maturityDragMetrics = JSON.stringify(summary);
    console.info("[maturity-drag-metrics]", JSON.stringify(summary));
  }

  function clearTemplateMouseDrag(state) {
    cancelTemplateDragFrames(state);
    state?.ghost?.remove();
    if (state) state.ghost = null;
    if (state) state.ghostHint = null;
    if (state) state.currentDropTarget = null;
    document.body.classList.remove("is-template-node-dragging");
    clearTemplateDropTargets();
    clearTemplateDropCandidates();
    model.root?.querySelectorAll(".is-template-dragging").forEach((node) => node.classList.remove("is-template-dragging"));
    model.root?.querySelector("[data-template-visual-editor]")?.classList.remove("is-template-drag-active");
    model.templateDragState = null;
  }

  function templateDropIsValid(detail, sourceType, sourceId, targetType, targetId) {
    if (!detail || !sourceType || !targetType || (sourceType === targetType && sourceId === targetId)) return false;
    if (sourceType === "DRAFT") {
      const nodeType = templateNodeRecord(detail, "DRAFT", sourceId)?.node?.nodeType;
      return (nodeType === "L0" && targetType === "TEMPLATE")
        || (nodeType === "L1" && ["TEMPLATE", "L0"].includes(targetType))
        || (nodeType === "L2" && targetType === "L1")
        || (nodeType === "FOCUS" && targetType === "L2")
        || (nodeType === "SERVICE" && targetType === "FOCUS");
    }
    return (sourceType === "L0" && targetType === "L0")
      || (sourceType === "L1" && ["L0", "L1"].includes(targetType))
      || (sourceType === "L2" && ["L1", "L2"].includes(targetType))
      || (sourceType === "FOCUS" && ["L2", "FOCUS"].includes(targetType))
      || (sourceType === "SERVICE" && ["FOCUS", "SERVICE"].includes(targetType));
  }

  function handleTemplateContextMenu(event) {
    const target = closestTemplateContextTarget(event, "[data-template-node-type][data-template-node-id]");
    const detail = activeDetail();
    if (!detail || detail.project.readOnly || model.activeTab !== "template") return;
    if (!target) {
      const viewport = closestTemplateContextTarget(event, "[data-template-mindmap-viewport]");
      if (!viewport || event.target.closest?.(".maturity-v41-floating-panel")) return;
      event.preventDefault();
      const rect = viewport.getBoundingClientRect();
      const adaptiveScale = maturityAdaptiveScale();
      const logicalPoint = maturityLogicalPoint(event.clientX, event.clientY, rect, adaptiveScale);
      const menuPosition = maturityContextMenuPosition(event.clientX, event.clientY, { widthInset: 238, heightInset: 160 }, adaptiveScale);
      const zoom = Number(model.templateMindmapZoom || 0.5);
      const layout = templateMindmapLayout(detail, selectedTemplateNode(detail));
      model.templateContextMenu = null;
      model.templateCanvasContextMenu = {
        x: menuPosition.x,
        y: menuPosition.y,
        stageX: Math.max(24, Math.min(layout.stageWidth - 260, (logicalPoint.x - Number(model.templateMindmapPanX || 0)) / zoom)),
        stageY: Math.max(64, Math.min(layout.stageHeight - 100, (logicalPoint.y - Number(model.templateMindmapPanY || 0)) / zoom)),
      };
      render();
      fitMaturityContextMenuToViewport(model.root?.querySelector(".maturity-v41-canvas-context-menu"));
      window.setTimeout(() => model.root?.querySelector(".maturity-v41-canvas-context-menu button")?.focus(), 0);
      return;
    }
    event.preventDefault();
    model.selectedTemplateNodeType = target.dataset.templateNodeType || "";
    model.selectedTemplateNodeId = target.dataset.templateNodeId || "";
    const menuPosition = maturityContextMenuPosition(event.clientX, event.clientY, { widthInset: 238, heightInset: 332 });
    model.templateContextMenu = {
      type: model.selectedTemplateNodeType,
      id: model.selectedTemplateNodeId,
      x: menuPosition.x,
      y: menuPosition.y,
    };
    model.templateCanvasContextMenu = null;
    model.templateLooseComposer = null;
    selectedTemplateNode(detail);
    render();
    fitMaturityContextMenuToViewport(model.root?.querySelector(".maturity-v40-context-menu:not(.maturity-v41-canvas-context-menu)"));
    window.setTimeout(() => model.root?.querySelector(".maturity-v40-context-menu button")?.focus(), 0);
  }

  function handleTemplateMouseDown(event) {
    const target = event.target.closest?.("[data-template-node-type][data-template-node-id][data-template-draggable='true']");
    const detail = activeDetail();
    if (event.button !== 0 || !target || !detail || detail.project.readOnly || model.activeTab !== "template") return;
    event.preventDefault();
    clearTemplateTextSelection();
    const preventSelection = (selectEvent) => selectEvent.preventDefault();
    const state = {
      type: target.dataset.templateNodeType || "",
      id: target.dataset.templateNodeId || "",
      visualType: target.dataset.templateNodeType === "DRAFT"
        ? templateNodeRecord(detail, "DRAFT", target.dataset.templateNodeId || "")?.node?.nodeType || "DRAFT"
        : target.dataset.templateNodeType || "",
      startX: event.clientX,
      startY: event.clientY,
      latestClientX: event.clientX,
      latestClientY: event.clientY,
      latestEventTime: Number(event.timeStamp || templateDragNow()),
      active: false,
      source: target,
      preventSelection,
      moveFrame: 0,
      autoPanFrame: 0,
      cancelled: false,
      currentDropTarget: null,
      ghostDropTarget: null,
      ghostParentSnap: false,
      dropCandidateRectsDirty: false,
      viewportRectDirty: false,
      dragMetrics: new URLSearchParams(window.location.search).has("maturityDragMetrics") ? {
        moveEvents: 0,
        frameDurations: [],
        eventLatencies: [],
        rectRebuilds: 0,
        targetMutations: 0,
        longTaskSupported: false,
        longTasks: [],
        reported: false,
      } : null,
    };
    model.templateMouseDrag = state;
    document.addEventListener("selectstart", preventSelection);
    const invalidateGeometry = () => invalidateTemplateDragGeometry(state);
    state.invalidateGeometry = invalidateGeometry;
    window.addEventListener("resize", invalidateGeometry);
    window.addEventListener("scroll", invalidateGeometry, true);
    const move = (moveEvent) => {
      if (model.templateMouseDrag !== state) return;
      if (!state.active && Math.hypot(moveEvent.clientX - state.startX, moveEvent.clientY - state.startY) < 7) return;
      if (!state.active) {
        const active = activeDetail();
        if (!active) return;
        state.detail = active;
        state.viewport = model.root?.querySelector("[data-template-mindmap-viewport]");
        state.stage = state.viewport?.querySelector("[data-template-mindmap-stage]");
        state.adaptiveScale = maturityAdaptiveScale();
        state.viewportRect = state.viewport ? templateRectSnapshot(state.viewport.getBoundingClientRect()) : null;
        markTemplateDropCandidates(active, state);
        state.source?.classList.add("is-template-dragging");
        clearTemplateTextSelection();
        startTemplateDragMetrics(state);
      }
      state.active = true;
      model.templateDragState = { type: state.type, id: state.id };
      moveEvent.preventDefault();
      state.latestClientX = moveEvent.clientX;
      state.latestClientY = moveEvent.clientY;
      state.latestEventTime = Number(moveEvent.timeStamp || templateDragNow());
      if (state.dragMetrics) state.dragMetrics.moveEvents += 1;
      scheduleTemplateDragFrame(state.detail, state);
      scheduleTemplateAutoPan(state.detail, state);
    };
    const removeDocumentListeners = () => {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", finish);
      document.removeEventListener("selectstart", preventSelection);
      window.removeEventListener("resize", invalidateGeometry);
      window.removeEventListener("scroll", invalidateGeometry, true);
    };
    const finish = (upEvent) => {
      removeDocumentListeners();
      cancelTemplateDragFrames(state);
      if (model.templateMouseDrag !== state) return;
      model.templateMouseDrag = null;
      if (!state.active) {
        reportTemplateDragMetrics(state, "click");
        clearTemplateMouseDrag(state);
        return;
      }
      upEvent.preventDefault();
      state.latestClientX = upEvent.clientX;
      state.latestClientY = upEvent.clientY;
      state.latestEventTime = Number(upEvent.timeStamp || templateDragNow());
      const active = state.detail || activeDetail();
      const dropTarget = active ? templateDropTargetAt(active, state, upEvent.clientX, upEvent.clientY) : null;
      reportTemplateDragMetrics(state, dropTarget ? "drop" : "miss");
      clearTemplateMouseDrag(state);
      model.suppressTemplateClick = true;
      window.setTimeout(() => { model.suppressTemplateClick = false; }, 0);
      if (dropTarget && active && templateDropIsValid(active, state.type, state.id, dropTarget.dataset.templateDropType || "", dropTarget.dataset.templateDropId || "")) {
        moveTemplateNode(active, state.type, state.id, dropTarget.dataset.templateDropType || "", dropTarget.dataset.templateDropId || "");
      } else {
        showToast("未命中合法父级，节点保持原位", "info");
      }
    };
    state.cancel = () => {
      state.cancelled = true;
      removeDocumentListeners();
      cancelTemplateDragFrames(state);
      if (model.templateMouseDrag === state) model.templateMouseDrag = null;
      reportTemplateDragMetrics(state, "cancel");
      clearTemplateMouseDrag(state);
    };
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", finish, { once: true });
  }

  function clearTemplateTextSelection() {
    const selection = window.getSelection?.();
    if (selection?.rangeCount) selection.removeAllRanges();
  }

  function handleTemplateSelectStart(event) {
    if (event.target.closest?.("input, textarea, [contenteditable='true']")) return;
    if (model.templateMouseDrag || event.target.closest?.("[data-template-mindmap-stage]")) event.preventDefault();
  }

  function applyTemplateMindmapTransform(viewport) {
    const stage = viewport?.querySelector("[data-template-mindmap-stage]");
    if (!stage) return false;
    stage.style.transform = `translate(${Math.round(model.templateMindmapPanX)}px, ${Math.round(model.templateMindmapPanY)}px) scale(${Number(model.templateMindmapZoom || 0.5)})`;
    const output = model.root?.querySelector(".maturity-v41-mindmap-tools output");
    if (output) output.textContent = `${Math.round(Number(model.templateMindmapZoom || 0.5) * 100)}%`;
    return true;
  }

  function zoomTemplateMindmapAt(viewport, nextZoom, clientX, clientY) {
    if (!viewport) return false;
    const rect = viewport.getBoundingClientRect();
    const adaptiveScale = maturityAdaptiveScale();
    const logicalRect = maturityLogicalRectSize(rect, adaptiveScale);
    if (!logicalRect.width || !logicalRect.height) return false;
    const previousZoom = Math.max(0.05, Number(model.templateMindmapZoom || 0.5));
    const zoom = Math.max(0.05, Math.min(1.3, Math.round(Number(nextZoom || previousZoom) * 1000) / 1000));
    const anchor = Number.isFinite(clientX) && Number.isFinite(clientY)
      ? maturityLogicalPoint(clientX, clientY, rect, adaptiveScale)
      : { x: logicalRect.width / 2, y: logicalRect.height / 2 };
    const anchorX = anchor.x;
    const anchorY = anchor.y;
    const stageX = (anchorX - Number(model.templateMindmapPanX || 0)) / previousZoom;
    const stageY = (anchorY - Number(model.templateMindmapPanY || 0)) / previousZoom;
    model.templateMindmapZoom = zoom;
    model.templateMindmapPanX = anchorX - stageX * zoom;
    model.templateMindmapPanY = anchorY - stageY * zoom;
    const transformed = applyTemplateMindmapTransform(viewport);
    invalidateTemplateDragGeometry();
    return transformed;
  }

  function markTemplateGestureActive(viewport) {
    viewport?.classList.add("is-gesture-zooming");
    window.clearTimeout(model.templateMindmapGestureTimer);
    model.templateMindmapGestureTimer = window.setTimeout(() => viewport?.classList.remove("is-gesture-zooming"), 180);
  }

  function handleTemplateMindmapWheel(event) {
    const viewport = event.target.closest?.("[data-template-mindmap-viewport]");
    if (!viewport || model.activeTab !== "template" || event.target.closest?.(".maturity-v41-floating-panel, .maturity-v40-context-menu, .maturity-v41-loose-composer")) return;
    event.preventDefault();
    event.stopPropagation();
    if (model.templateMindmapGesture) return;
    const adaptiveScale = maturityAdaptiveScale();
    const deltaX = maturityLogicalWheelDelta(event.deltaX, event.deltaMode, viewport, adaptiveScale);
    const deltaY = maturityLogicalWheelDelta(event.deltaY, event.deltaMode, viewport, adaptiveScale);
    if (event.ctrlKey || event.metaKey) {
      const factor = Math.exp(-deltaY * 0.008);
      zoomTemplateMindmapAt(viewport, Number(model.templateMindmapZoom || 0.5) * factor, event.clientX, event.clientY);
      markTemplateGestureActive(viewport);
      return;
    }
    model.templateMindmapPanX -= deltaX;
    model.templateMindmapPanY -= deltaY;
    applyTemplateMindmapTransform(viewport);
    invalidateTemplateDragGeometry();
  }

  function handleTemplateGestureStart(event) {
    const viewport = event.target.closest?.("[data-template-mindmap-viewport]");
    if (!viewport || model.activeTab !== "template" || event.target.closest?.(".maturity-v41-floating-panel, .maturity-v40-context-menu, .maturity-v41-loose-composer")) return;
    event.preventDefault();
    model.templateMindmapGesture = {
      viewport,
      startZoom: Number(model.templateMindmapZoom || 0.5),
      clientX: Number.isFinite(event.clientX) ? event.clientX : undefined,
      clientY: Number.isFinite(event.clientY) ? event.clientY : undefined,
    };
    markTemplateGestureActive(viewport);
  }

  function handleTemplateGestureChange(event) {
    const state = model.templateMindmapGesture;
    if (!state) return;
    event.preventDefault();
    zoomTemplateMindmapAt(
      state.viewport,
      state.startZoom * Math.max(0.1, Number(event.scale || 1)),
      Number.isFinite(event.clientX) ? event.clientX : state.clientX,
      Number.isFinite(event.clientY) ? event.clientY : state.clientY,
    );
    markTemplateGestureActive(state.viewport);
  }

  function handleTemplateGestureEnd(event) {
    const state = model.templateMindmapGesture;
    if (!state) return;
    event.preventDefault();
    markTemplateGestureActive(state.viewport);
    model.templateMindmapGesture = null;
  }

  function bindTemplateMindmapInputSurface(root = model.root) {
    root?.querySelectorAll?.("[data-template-mindmap-viewport]").forEach((viewport) => {
      if (viewport.dataset.maturityMindmapInputBound === "true") return;
      viewport.addEventListener("wheel", handleTemplateMindmapWheel, { passive: false });
      viewport.addEventListener("gesturestart", handleTemplateGestureStart, { passive: false });
      viewport.addEventListener("gesturechange", handleTemplateGestureChange, { passive: false });
      viewport.addEventListener("gestureend", handleTemplateGestureEnd, { passive: false });
      viewport.dataset.maturityMindmapInputBound = "true";
    });
  }

  function handleTemplateMindmapPointerDown(event) {
    const viewport = event.target.closest?.("[data-template-mindmap-viewport]");
    if (event.button !== 0 || !viewport || event.target.closest?.("button, input, select, textarea, [data-template-node-type], .maturity-v41-floating-panel")) return;
    model.templateMindmapPointerDrag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: Number(model.templateMindmapPanX || 0),
      originY: Number(model.templateMindmapPanY || 0),
      adaptiveScale: maturityAdaptiveScale(),
      active: true,
      viewport,
    };
    viewport.classList.add("is-panning");
    viewport.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  }

  function handleTemplateMindmapPointerMove(event) {
    const state = model.templateMindmapPointerDrag;
    if (!state || state.pointerId !== event.pointerId) return;
    model.templateMindmapPanX = state.originX + (event.clientX - state.startX) / state.adaptiveScale;
    model.templateMindmapPanY = state.originY + (event.clientY - state.startY) / state.adaptiveScale;
    applyTemplateMindmapTransform(state.viewport);
    event.preventDefault();
  }

  function handleTemplateMindmapPointerUp(event) {
    const state = model.templateMindmapPointerDrag;
    if (!state || state.pointerId !== event.pointerId) return;
    state.viewport.releasePointerCapture?.(event.pointerId);
    state.viewport.classList.remove("is-panning");
    model.templateMindmapPointerDrag = null;
    event.preventDefault();
  }

  function handleDeleteModalKeydown(event) {
    const deleteModal = model.root?.querySelector(".maturity-v53-delete-modal");
    if (!deleteModal) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeDeleteConfirmations(model.templateDeleteCandidateId ? '[data-maturity-action="new-template"]' : "#maturityNewProjectButton");
      return;
    }
    if (event.key !== "Tab") return;
    event.stopPropagation();
    const focusable = [...deleteModal.querySelectorAll('button:not(:disabled), [tabindex]:not([tabindex="-1"])')].filter((element) => !element.hidden && element.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!deleteModal.contains(document.activeElement)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return;
    }
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  function handleKeydown(event) {
    if (archivedOriginal(activeDetail())) return;
    if (model.templateMouseDrag?.active && event.key === "Escape") {
      event.preventDefault();
      model.templateMouseDrag.cancel?.();
      showToast("已取消移动，节点保持原位", "info");
      return;
    }
    if (event.target.matches?.("#maturityTemplateInlineName, #maturityTemplateInlineCode") && ["Enter", "Escape"].includes(event.key)) {
      event.preventDefault();
      if (event.key === "Enter") commitTemplateInlineCreate(activeDetail());
      else {
        model.templateInlineCreate = null;
        model.templateInlineErrors = {};
        render();
      }
      return;
    }
    const shortcutKey = event.key.toLowerCase();
    const shortcutModifier = event.metaKey || event.ctrlKey;
    const isEditableTarget = Boolean(event.target.closest?.("input, textarea, select, [contenteditable='true']"));
    if (model.activeTab === "template" && shortcutModifier && !isEditableTarget && ["+", "=", "-", "0"].includes(shortcutKey)) {
      const detail = activeDetail();
      const viewport = model.root?.querySelector("[data-template-mindmap-viewport]");
      if (!detail || !viewport) return;
      event.preventDefault();
      event.stopPropagation();
      if (shortcutKey === "0") {
        positionTemplateMindmapViewport(detail, selectedTemplateNode(detail), { fit: true });
      } else {
        const rect = viewport.getBoundingClientRect();
        const step = shortcutKey === "-" ? -0.1 : 0.1;
        zoomTemplateMindmapAt(
          viewport,
          Number(model.templateMindmapZoom || 0.5) + step,
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
        );
      }
      return;
    }
    if (model.activeTab === "template" && shortcutModifier && !isEditableTarget && shortcutKey === "z") {
      event.preventDefault();
      if (event.shiftKey) redoTemplateChange(activeDetail());
      else undoTemplateChange(activeDetail());
      return;
    }
    if (model.activeTab === "template" && shortcutModifier && !isEditableTarget && shortcutKey === "d") {
      event.preventDefault();
      const detail = activeDetail();
      if (detail?.project?.readOnly) {
        showToast("正式报告项目已锁定，不能复制模板节点", "error");
        return;
      }
      copyTemplateSubtree(detail);
      return;
    }
    if ((model.templateContextMenu || model.templateCanvasContextMenu || model.templateLooseComposer) && event.key === "Escape") {
      event.preventDefault();
      model.templateContextMenu = null;
      model.templateCanvasContextMenu = null;
      model.templateLooseComposer = null;
      render();
      return;
    }
    const directoryResizer = event.target.closest?.("[data-maturity-score-directory-resizer]");
    if (directoryResizer && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      const detail = activeDetail();
      const shell = directoryResizer.closest(".maturity-v4-scoring-shell");
      if (!detail || !shell) return;
      event.preventDefault();
      const ui = scoreDirectoryUi(detail);
      ui.width = event.key === "Home"
        ? SCORE_DIRECTORY_MIN_WIDTH
        : event.key === "End"
          ? SCORE_DIRECTORY_MAX_WIDTH
          : ui.width + (event.key === "ArrowRight" ? 16 : -16);
      applyScoreDirectoryWidth(shell, ui);
      return;
    }
    const projectRow = event.target.closest?.(".maturity-v28-project-row[data-project-id]");
    if (projectRow && event.target === projectRow && ["Enter", " "].includes(event.key)) {
      event.preventDefault();
      model.expandedProjectId = model.expandedProjectId === projectRow.dataset.projectId ? "" : projectRow.dataset.projectId;
      render();
      window.setTimeout(() => model.root?.querySelector(`.maturity-v28-project-row[data-project-id="${projectRow.dataset.projectId}"]`)?.focus(), 0);
      return;
    }
    if (event.target.matches?.("[data-maturity-project-search]") && ["ArrowUp", "ArrowDown", "Enter", "Escape"].includes(event.key)) {
      if (event.isComposing || event.keyCode === 229) return;
      const detail = activeDetail();
      const rows = projectObjectSearchResults(detail);
      if (event.key === ["Escape"][0]) {
        event.preventDefault();
        model.projectObjectSearch = "";
        model.projectObjectSearchIndex = 0;
        event.target.value = "";
        updateProjectObjectSearchUi(detail, event.target);
        return;
      }
      if (!rows.length) return;
      event.preventDefault();
      if (event.key === "Enter") {
        model.root?.querySelector(`[data-project-search-index="${Math.max(0, Math.min(rows.length - 1, Number(model.projectObjectSearchIndex || 0)))}"]`)?.click();
        return;
      }
      model.projectObjectSearchIndex = (Number(model.projectObjectSearchIndex || 0) + (event.key === "ArrowUp" ? -1 : 1) + rows.length) % rows.length;
      updateProjectObjectSearchUi(detail, event.target);
      return;
    }
    const scoreLevel = event.target.closest?.("[data-maturity-score-level]");
    if (scoreLevel && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
      const group = scoreLevel.closest("[role='radiogroup']");
      const buttons = [...(group?.querySelectorAll("[data-maturity-score-level]:not(:disabled)") || [])];
      if (!buttons.length) return;
      event.preventDefault();
      const currentIndex = Math.max(0, buttons.indexOf(scoreLevel));
      const nextIndex = event.key === "Home"
        ? 0
        : event.key === "End"
          ? buttons.length - 1
          : (currentIndex + (["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : -1) + buttons.length) % buttons.length;
      const next = buttons[nextIndex];
      next.focus({ preventScroll: true });
      next.click();
      return;
    }
    const projectInfoModal = model.root?.querySelector(".maturity-v37-project-edit-workspace");
    if (projectInfoModal) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeProjectInfoEditor();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = [...projectInfoModal.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')].filter((element) => !element.hidden && element.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      return;
    }
    const reportDownloadModal = model.root?.querySelector(".maturity-v33-report-download-modal");
    if (reportDownloadModal) {
      if (event.key === "Escape") {
        event.preventDefault();
        model.reportDownloadProjectId = "";
        render();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = [...reportDownloadModal.querySelectorAll('button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])')].filter((element) => !element.hidden && element.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      return;
    }
    const unlockModal = model.root?.querySelector(".maturity-v32-unlock-modal");
    if (unlockModal) {
      if (event.key === ["Escape"][0]) {
        event.preventDefault();
        model.unlockConfirmProjectId = "";
        render();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = [...unlockModal.querySelectorAll('button:not(:disabled), [tabindex]:not([tabindex="-1"])')].filter((element) => !element.hidden && element.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      return;
    }
    if (!model.createOpen) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeCreateWizard();
      return;
    }
    if (event.key !== "Tab") return;
    const modal = model.root?.querySelector(".maturity-v2-create-workspace");
    if (!modal) return;
    const focusable = [...modal.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')].filter((element) => !element.hidden && element.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  function handleFocusOut(event) {
    if (event.target.matches?.("[data-maturity-report-field], [data-maturity-report-v2-field], [data-maturity-report-v2-preview-field], [data-maturity-roadmap-field]")) {
      flushScheduledDetailPersistence();
    }
  }

  function bindRoot(root) {
    if (model.boundRoot === root) return;
    model.boundRoot = root;
    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);
    root.addEventListener("input", handleInput);
    root.addEventListener("compositionend", handleCompositionEnd);
    root.addEventListener("focusout", handleFocusOut);
    root.addEventListener("keydown", handleKeydown);
    root.addEventListener("contextmenu", handleTemplateContextMenu);
    root.addEventListener("mousedown", handleTemplateMouseDown);
    root.addEventListener("selectstart", handleTemplateSelectStart);
    root.addEventListener("pointerdown", handleTemplateMindmapPointerDown);
    root.addEventListener("pointermove", handleTemplateMindmapPointerMove);
    root.addEventListener("pointerup", handleTemplateMindmapPointerUp);
    root.addEventListener("pointercancel", handleTemplateMindmapPointerUp);
    root.addEventListener("pointerdown", beginScoreDirectoryResize);
    if (!model.scoreContextResizeBound) {
      window.addEventListener("resize", syncFixedScoreContextPosition, { passive: true });
      model.scoreContextResizeBound = true;
    }
    if (!model.persistenceLifecycleBound) {
      window.addEventListener("beforeunload", protectServerDrafts);
      window.addEventListener("pagehide", flushScheduledDetailPersistence);
      model.persistenceLifecycleBound = true;
    }
    if (!model.deleteModalKeyboardBound) {
      document.addEventListener("keydown", handleDeleteModalKeydown, true);
      model.deleteModalKeyboardBound = true;
    }
  }

  function unbindRoot(root = model.boundRoot) {
    root?.removeEventListener?.("click", handleClick);
    root?.removeEventListener?.("change", handleChange);
    root?.removeEventListener?.("input", handleInput);
    root?.removeEventListener?.("compositionend", handleCompositionEnd);
    root?.removeEventListener?.("focusout", handleFocusOut);
    root?.removeEventListener?.("keydown", handleKeydown);
    root?.removeEventListener?.("contextmenu", handleTemplateContextMenu);
    root?.removeEventListener?.("mousedown", handleTemplateMouseDown);
    root?.removeEventListener?.("selectstart", handleTemplateSelectStart);
    root?.removeEventListener?.("pointerdown", handleTemplateMindmapPointerDown);
    root?.removeEventListener?.("pointermove", handleTemplateMindmapPointerMove);
    root?.removeEventListener?.("pointerup", handleTemplateMindmapPointerUp);
    root?.removeEventListener?.("pointercancel", handleTemplateMindmapPointerUp);
    root?.removeEventListener?.("pointerdown", beginScoreDirectoryResize);
  }

  function unmount() {
    archiveRead = null;
    const activeTemplateDrag = model.templateMouseDrag;
    model.templateMouseDrag = null;
    activeTemplateDrag?.cancel?.();
    const activeDirectoryResizeCleanup = model.scoreDirectoryResizeCleanup;
    model.scoreDirectoryResizeCleanup = null;
    activeDirectoryResizeCleanup?.();
    clearDeleteModalInertBoundary();
    model.projectDeleteCandidateId = "";
    model.projectDeleteStep = 0;
    model.templateDeleteCandidateId = "";
    model.templateDeleteStep = 0;
    model.deleteReturnFocusSelector = "";
    if (model.deleteModalKeyboardBound) {
      document.removeEventListener("keydown", handleDeleteModalKeydown, true);
      model.deleteModalKeyboardBound = false;
    }
    unbindRoot();
    model.root = null;
    model.boundRoot = null;
    if (model.exchangeDialog) window.setTimeout(closeDepartedDialog, 0);
  }

  function returnToMaturityHome() {
    if (!model.root || !activeProjectId() || !model.navigate) return false;
    if (handlePendingBatch(activeDetail(), returnToMaturityHome)) return true;
    const home = "/workbench/maturity";
    if (activeDetail()?.project.templateWorkspace) {
      model.homeView = "templates";
      if (model.homeOrigin?.view !== "templates") {
        model.templateManagerView = "custom";
        model.templateManagerPage = 1;
      }
    } else {
      model.homeView = model.homeOrigin?.view || "projects";
    }
    // Pop the actual list entry. A direct visit has no such entry to go back to.
    if (!components.AppShell?.returnToPreviousRoute?.(home)) model.navigate(home, { replace: true });
    return true;
  }

  components.MaturityAssessmentWorkbench = {
    // The shared shell invokes this hook for both template and project returns.
    returnToTemplateManager: returnToMaturityHome,
    deferNavigation: resume => handlePendingBatch(activeDetail(), resume),
    shellReturnLabel() {
      return model.root && activeDetail()?.project.templateWorkspace ? { label: "模板管理", title: "返回模板管理" } : null;
    },
    dashboardSnapshot,
    ensureDashboardData() {
      return loadWorkspace();
    },
    renderShell() {
      return `<section class="maturity-v1-page is-loading" aria-label="成熟度评估正在准备"><p>正在准备成熟度评估工作台...</p></section>`;
    },
    unmount,
    mount({ root, route, navigate }) {
      const nextRoute = normalizedRoute(route || "/workbench/maturity");
      if (model.toast && model.toastRoute && model.toastRoute !== nextRoute) {
        model.toast = "";
        model.toastRoute = "";
      }
      if (nextRoute !== model.route) {
        archiveRead = null;
        flushScheduledDetailPersistence();
        model.selectedCapabilityId = model.selectedFocusId = model.selectedScoreItemId = "";
        model.selectedScoreViewLevel = model.selectedScoreViewId = "";
        model.reportEditingSection = "";
        model.importPreview = null;
      }
      model.root = root;
      model.route = nextRoute;
      model.activeTab = rememberedProjectTab(nextRoute);
      const routedDetail = model.details[projectIdFromRoute(nextRoute)];
      if (routedDetail && FORMAL_RESULT_TAB_IDS.has(model.activeTab) && !formalAssessmentReady(routedDetail)) {
        model.activeTab = "review";
      }
      model.navigate = typeof navigate === "function" ? navigate : model.navigate;
      bindRoot(root);
      if (!model.loaded && !model.loading) loadWorkspace();
      else render();
    },
  };
})();
