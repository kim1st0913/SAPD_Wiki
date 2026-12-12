(function () {
  "use strict";

  const STATUS_LABELS = {
    todo: "待处理",
    reviewing: "处理中",
    waiting_confirm: "待确认",
    confirmed: "已采纳",
    closed: "已关闭",
    deferred: "已忽略",
  };
  const CATALOG_COLORS = {
    service: "--morandi-blue",
    module: "--morandi-sage",
    measure: "--morandi-clay",
  };
  const ISSUE_STATUS_TONES = {
    todo: "clay",
    reviewing: "blue",
    waiting_confirm: "sand",
    confirmed: "sage",
    closed: "slate",
    deferred: "lavender",
    unknown: "muted",
  };
  const MATURITY_STATUS_TONES = {
    draft: "sand",
    template_configuring: "blue",
    template_ready: "blue",
    scoring: "sage",
    score_review: "lavender",
  };

  const sampleNotes = [
    {
      id: "sample-issue-001",
      object_title: "能力关注点与服务目录映射复核",
      page_title: "安全能力映射",
      page_route: "/capability-mapping",
      status: "todo",
      updated_at: "2026-10-08T10:30:00",
    },
    {
      id: "sample-issue-002",
      object_title: "标准控制项的来源说明待补充",
      page_title: "标准与框架",
      page_route: "/standards",
      status: "reviewing",
      updated_at: "2026-10-07T16:20:00",
    },
    {
      id: "sample-issue-003",
      object_title: "环境对象与安全措施关系确认",
      page_title: "信息化环境",
      page_route: "/environment-mapping",
      status: "waiting_confirm",
      updated_at: "2026-10-06T09:10:00",
    },
    {
      id: "sample-issue-004",
      object_title: "旧版目录条目合并建议",
      page_title: "知识维护",
      page_route: "/maintenance",
      status: "confirmed",
      updated_at: "2026-10-04T11:00:00",
    },
  ];

  const sampleProjects = [
    {
      id: "sample-assessment-completed-001",
      name: "已完成评估过滤样例",
      organization: "测试样例组织",
      status: "completed",
      updatedAt: "2026-10-09 11:30",
    },
    {
      id: "sample-assessment-002",
      name: "研发与交付体系阶段性复核",
      organization: "测试样例组织",
      status: "scoring",
      updatedAt: "2026-10-07 09:40",
    },
    {
      id: "sample-assessment-003",
      name: "数据安全治理基线评估",
      organization: "测试样例组织",
      status: "draft",
      updatedAt: "2026-10-05 17:10",
    },
    {
      id: "sample-assessment-001",
      name: "华东区域安全能力成熟度评估",
      organization: "测试样例组织",
      status: "score_review",
      updatedAt: "2026-10-08 14:20",
    },
  ];

  const sampleKnowledge = {
    data_state: "ready",
    catalog: {
      capabilities: 56,
      scope_types: 8,
      environment_master_records: 214,
      technical_services: 42,
      technical_modules: 68,
      technical_measures: 193,
      security_works: 86,
      security_processes: 31,
      application_system_types: 7,
      application_components: 19,
      work_functions: 24,
      workforce_references: 13,
      standard_frameworks: 11,
    },
    environment: {
      information_environments: 7,
      environment_segment_types: 21,
      information_objects: 186,
      scope_types: 8,
    },
    lifecycles: { lc_ap_stages: 9, lc_dt_stages: 7 },
    content: { html_documents: 18, slide_decks: 4, diagram_views: 6, guide_pages: 12 },
  };

  const sampleAnalytics = {
    meta: { dataState: "ready", stats: {} },
    coverageSummary: { totalFocuses: 143 },
    reconciliationSummary: { standardControls: { standardsIndex: 1286 } },
  };

  const sampleWorkspace = {
    dataState: "ready",
    mode: "sample",
    persistence: "memory_only",
    projects: sampleProjects,
    projectStatuses: [
      { id: "draft", name: "草稿" },
      { id: "template_configuring", name: "模板配置中" },
      { id: "template_ready", name: "模板已保存" },
      { id: "scoring", name: "评分中" },
      { id: "score_review", name: "评分检查中" },
      { id: "completed", name: "评估完成" },
      { id: "reported", name: "已生成报告" },
      { id: "archived", name: "已归档" },
    ],
  };

  const sampleData = {
    knowledge: sampleKnowledge,
    analytics: sampleAnalytics,
    notes: { data_state: "ready", notes: sampleNotes },
    workspace: sampleWorkspace,
    maturityState: "ready",
  };

  const longSampleData = {
    knowledge: sampleKnowledge,
    analytics: sampleAnalytics,
    notes: {
      data_state: "ready",
      notes: [
        {
          id: "sample-long-issue-001",
          object_title: "面向跨地域混合云与本地数据中心的安全技术服务能力关注点映射复核及证据说明",
          page_title: "安全架构关系视图 — Cross-region Hybrid Cloud and On-premises Data Center",
          page_route: "/capability-mapping",
          status: "todo",
          updated_at: "2026-10-08T10:30:00",
        },
        sampleNotes[1],
        sampleNotes[2],
      ],
    },
    workspace: {
      ...sampleWorkspace,
      projects: [
        {
          id: "sample-long-assessment-001",
          name: "跨地域集团型组织安全能力成熟度现状与目标综合评估项目（第一阶段实施与持续改进计划）",
          organization: "测试样例组织",
          status: "score_review",
          updatedAt: "2026-10-08 14:20",
        },
        ...sampleProjects.slice(1, 3),
      ],
    },
    maturityState: "ready",
  };

  const partialSampleData = {
    ...sampleData,
    workspace: null,
    maturityState: "api_unavailable",
    readErrors: ["maturity_workspace_unavailable"],
  };

  const elements = {
    root: document.getElementById("dashboardHomeDemo"),
    badge: document.getElementById("dashboardHomeModeBadge"),
    sampleNote: document.getElementById("dashboardHomeSampleNote"),
    stateSelect: document.getElementById("dashboardDemoState"),
    issueState: document.getElementById("dashboardIssueState"),
    issueTodoCount: document.getElementById("dashboardIssueTodoCount"),
    issueTotalCount: document.getElementById("dashboardIssueTotalCount"),
    issueDonut: document.getElementById("dashboardIssueDonut"),
    issueLegend: document.getElementById("dashboardIssueLegend"),
    issueList: document.getElementById("dashboardRecentIssues"),
    knowledgeState: document.getElementById("dashboardKnowledgeState"),
    capabilityCount: document.getElementById("dashboardCapabilityCount"),
    catalogCanvas: document.getElementById("dashboardCatalogCanvas"),
    catalogLegend: document.getElementById("dashboardCatalogLegend"),
    maturityState: document.getElementById("dashboardMaturityState"),
    maturityDistribution: document.getElementById("dashboardMaturityDistribution"),
    maturityList: document.getElementById("dashboardMaturityProjects"),
    knowledgeStats: document.getElementById("dashboardKnowledgeStats"),
    secondaryStats: document.getElementById("dashboardSecondaryStats"),
    lifecycleStats: document.getElementById("dashboardLifecycleStats"),
    guideStats: document.getElementById("dashboardGuideStats"),
    message: document.getElementById("dashboardHomeMessage"),
  };

  let mode = "live";
  let liveData = null;
  let liveLoadRevision = 0;
  let catalogChartModel = null;
  let catalogPointerKey = null;
  let catalogFocusKey = null;
  let catalogSelectedKey = null;
  let issuePointerKey = null;
  let issueFocusKey = null;
  let issueSelectedKey = null;
  let maturityPointerKey = null;
  let maturityFocusKey = null;
  let maturitySelectedKey = null;

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (character) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;",
        "'": "&#39;",
      }[character];
    });
  }

  function dataState(data) {
    return String(
      data && (
        data.data_state ||
        data.dataState ||
        (data.meta && data.meta.dataState)
      ) || "",
    );
  }

  function isReady(data) {
    return dataState(data) === "ready";
  }

  function numberText(value, ready) {
    if (!ready || value == null || value === "" || !Number.isFinite(Number(value))) return "—";
    return Number(value).toLocaleString("zh-CN");
  }

  function dateText(value) {
    const raw = String(value || "").trim();
    if (!raw) return "暂无更新时间";
    const timestamp = Date.parse(raw);
    if (!Number.isFinite(timestamp)) return raw.replace("T", " ").replace("Z", "").slice(0, 16);
    return new Intl.DateTimeFormat("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(timestamp));
  }

  function selectedData() {
    if (mode === "sample-loading") return { state: "loading" };
    if (mode === "sample-empty") {
      return {
        state: "ready",
        knowledge: {
          ...sampleKnowledge,
          catalog: Object.fromEntries(Object.keys(sampleKnowledge.catalog).map((key) => [key, 0])),
          environment: Object.fromEntries(Object.keys(sampleKnowledge.environment).map((key) => [key, 0])),
          lifecycles: { lc_ap_stages: 0, lc_dt_stages: 0 },
          content: Object.fromEntries(Object.keys(sampleKnowledge.content).map((key) => [key, 0])),
        },
        analytics: {
          meta: { dataState: "ready", stats: {} },
          coverageSummary: { totalFocuses: 0 },
          reconciliationSummary: { standardControls: { standardsIndex: 0 } },
        },
        notes: { data_state: "ready", notes: [] },
        workspace: { dataState: "ready", mode: "sample", persistence: "memory_only", projects: [], projectStatuses: [] },
        maturityState: "ready",
      };
    }
    if (mode === "sample-error") return { state: "error" };
    if (mode === "sample-partial") return { state: "ready", ...partialSampleData };
    if (mode === "sample-long") return { state: "ready", ...longSampleData };
    if (mode === "sample-populated") return { state: "ready", ...sampleData };
    if (!liveData) return { state: "loading" };
    return { state: "ready", ...liveData };
  }

  function renderRecordEmpty(title, detail) {
    return '<div class="dashboard-home-empty"><strong>' + escapeHtml(title) + "</strong>" + escapeHtml(detail) + "</div>";
  }

  function noteStatus(note) {
    const raw = String(note && note.status || "").trim();
    const key = Object.prototype.hasOwnProperty.call(STATUS_LABELS, raw)
      ? raw
      : Object.keys(STATUS_LABELS).find(function (statusKey) { return STATUS_LABELS[statusKey] === raw; }) || "unknown";
    return { raw: raw, key: key, label: STATUS_LABELS[key] || "未识别状态" };
  }

  function issueTitle(note, index) {
    return String(note && (note.object_title || note.page_title) || "Issue #" + (index + 1));
  }

  function noteTimestamp(note) {
    const raw = String(note && (note.updated_at || note.created_at) || "").trim();
    const parsed = raw ? Date.parse(raw) : NaN;
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function syncIssueHighlight() {
    const key = issuePointerKey || issueFocusKey || issueSelectedKey;
    if (key) elements.issueDonut.dataset.highlightedKey = key;
    else delete elements.issueDonut.dataset.highlightedKey;
    elements.issueDonut.querySelectorAll(".dashboard-home-donut-segment").forEach(function (segment) {
      const active = Boolean(key && segment.dataset.key === key);
      segment.dataset.highlighted = String(active);
    });
    elements.issueLegend.querySelectorAll(".dashboard-home-issue-legend-item").forEach(function (item) {
      const active = Boolean(key && item.dataset.key === key);
      item.dataset.highlighted = String(active);
      item.setAttribute("aria-pressed", String(Boolean(issueSelectedKey && item.dataset.key === issueSelectedKey)));
    });
  }

  function syncMaturityHighlight() {
    const key = maturityPointerKey || maturityFocusKey || maturitySelectedKey;
    const bar = elements.maturityDistribution.querySelector(".dashboard-home-maturity-bar");
    if (bar) {
      if (key) bar.dataset.highlightedKey = key;
      else delete bar.dataset.highlightedKey;
      bar.querySelectorAll("[data-key]").forEach(function (segment) {
        segment.dataset.highlighted = String(Boolean(key && segment.dataset.key === key));
      });
    }
    elements.maturityDistribution.querySelectorAll(".dashboard-home-maturity-legend-item").forEach(function (item) {
      const active = Boolean(key && item.dataset.key === key);
      item.dataset.highlighted = String(active);
      item.setAttribute("aria-pressed", String(Boolean(maturitySelectedKey && item.dataset.key === maturitySelectedKey)));
    });
  }

  function syncCatalogHighlight() {
    const key = catalogPointerKey || catalogFocusKey || catalogSelectedKey;
    elements.catalogLegend.querySelectorAll(".dashboard-home-catalog-item").forEach(function (item) {
      const active = Boolean(key && item.dataset.kind === key);
      item.dataset.highlighted = String(active);
      item.setAttribute("aria-pressed", String(Boolean(catalogSelectedKey && item.dataset.kind === catalogSelectedKey)));
    });
    drawCatalogChart(elements.catalogCanvas, catalogChartModel);
  }

  function renderIssueDistribution(notes, unavailableLabel) {
    if (!Array.isArray(notes)) {
      elements.issueDonut.innerHTML = "";
      elements.issueDonut.removeAttribute("data-highlighted-key");
      elements.issueDonut.removeAttribute("aria-label");
      elements.issueLegend.innerHTML = '<div class="dashboard-home-chart-empty">' +
        escapeHtml(unavailableLabel || "ISSUE 状态分布暂不可用") + "</div>";
      return;
    }
    const counts = Object.create(null);
    Object.keys(STATUS_LABELS).forEach(function (key) { counts[key] = 0; });
    counts.unknown = 0;
    const items = notes;
    items.forEach(function (note) {
      const status = noteStatus(note);
      counts[status.key] = (counts[status.key] || 0) + 1;
    });
    const total = items.length;
    const segments = Object.keys(counts)
      .filter(function (key) { return counts[key] > 0; })
      .map(function (key) { return { key: key, label: STATUS_LABELS[key] || "未识别状态", count: counts[key] }; });
    if (!total) {
      elements.issueDonut.innerHTML = "";
      elements.issueDonut.removeAttribute("data-highlighted-key");
      elements.issueDonut.removeAttribute("aria-label");
      elements.issueLegend.innerHTML = '<div class="dashboard-home-chart-empty">暂无 ISSUE 状态数据</div>';
      return;
    }

    const circumference = 2 * Math.PI * 36;
    let traversed = 0;
    const segmentMarkup = segments.map(function (item) {
      const arc = circumference * item.count / total;
      const markup = '<circle class="dashboard-home-donut-segment" data-key="' + escapeHtml(item.key) +
        '" data-tone="' + escapeHtml(ISSUE_STATUS_TONES[item.key] || "muted") + '" cx="50" cy="50" r="36" fill="none"' +
        ' stroke-dasharray="' + arc.toFixed(3) + " " + (circumference - arc).toFixed(3) +
        '" stroke-dashoffset="-' + traversed.toFixed(3) + '" vector-effect="non-scaling-stroke" title="' +
        escapeHtml(item.label + " " + item.count + " 条") + '"></circle>';
      traversed += arc;
      return markup;
    }).join("");
    elements.issueDonut.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><circle class="dashboard-home-donut-track" cx="50" cy="50" r="36"></circle>' +
      segmentMarkup + "</svg>";
    syncIssueHighlight();
    elements.issueLegend.innerHTML = segments.map(function (item) {
      return '<button type="button" class="dashboard-home-issue-legend-item" data-key="' + escapeHtml(item.key) +
        '" data-tone="' + escapeHtml(ISSUE_STATUS_TONES[item.key] || "muted") + '" aria-pressed="false" aria-label="' +
        escapeHtml(item.label + "，" + item.count + " 条") + '"><span>' + escapeHtml(item.label) +
        '</span><strong>' + numberText(item.count, true) + "</strong></button>";
    }).join("");
    syncIssueHighlight();
  }

  function recentNotes(notes) {
    return (Array.isArray(notes) ? notes : [])
      .filter(function (note) { return note && note.id; })
      .slice()
      .sort(function (left, right) {
        return noteTimestamp(right) - noteTimestamp(left) ||
          issueTitle(left, 0).localeCompare(issueTitle(right, 0), "zh-Hans-CN", { numeric: true, sensitivity: "base" }) ||
          String(left.id).localeCompare(String(right.id), "zh-Hans-CN");
      })
      .slice(0, 3);
  }

  function renderIssues(data) {
    const notesPayload = data.notes || {};
    const state = data.state === "loading" ? "loading" : data.state === "error" ? "error" : dataState(notesPayload);
    const notesReady = state === "ready" && Array.isArray(notesPayload.notes);
    elements.issueState.textContent = notesReady ? "数据已就绪" : state === "loading" ? "读取中" : "暂不可用";
    if (!notesReady) {
      elements.issueTodoCount.textContent = "—";
      elements.issueTotalCount.textContent = "全部 — 条";
      renderIssueDistribution(null, state === "loading" ? "ISSUE 状态分布读取中" : "ISSUE 状态分布暂不可用");
      elements.issueList.innerHTML = renderRecordEmpty(
        state === "loading" ? "正在更新工作事项" : "ISSUE 摘要暂不可用",
        state === "loading" ? "稍后查看待处理数量与最近更新。" : "刷新页面可重新读取。",
      );
      return;
    }

    const notes = notesPayload.notes;
    elements.issueTotalCount.textContent = "全部 " + numberText(notes.length, true) + " 条";
    renderIssueDistribution(notes);
    const todoCount = notes.filter(function (note) {
      return noteStatus(note).key === "todo";
    }).length;
    elements.issueTodoCount.textContent = numberText(todoCount, true);

    const recent = recentNotes(notes);
    if (!recent.length) {
      elements.issueList.innerHTML = renderRecordEmpty("暂无近期事项", "新增或更新 ISSUE 后会显示在这里。");
      return;
    }
    elements.issueList.innerHTML = recent.map(function (note, index) {
      const status = noteStatus(note);
      const title = issueTitle(note, index);
      const page = String(note.page_title || note.page_route || "未命名页面");
      const updated = dateText(note.updated_at || note.created_at);
      const accessibleName = title + "，" + page + "，" + updated + "，" + status.label;
      return '<div class="dashboard-home-record-item" role="listitem"><a class="dashboard-home-record-link" href="./index.html#/workbench/annotations" data-issue-id="' +
        escapeHtml(note.id) + '" aria-label="' + escapeHtml(accessibleName) + '" title="' + escapeHtml(accessibleName) + '">' +
        '<span class="dashboard-home-record-copy"><strong>' + escapeHtml(title) + '</strong><small>' +
        escapeHtml(page) + " · " + escapeHtml(updated) + '</small></span>' +
        '<span class="dashboard-home-record-status" data-status="' + escapeHtml(status.key) + '">' +
        escapeHtml(status.label) + "</span></a></div>";
    }).join("");
  }

  function projectStatusLabel(project, workspace) {
    const statuses = Array.isArray(workspace.projectStatuses) ? workspace.projectStatuses : [];
    const found = statuses.find(function (item) { return item && item.id === project.status; });
    return String(found && found.name || project.statusLabel || project.status || "项目状态未提供");
  }

  function projectTimestamp(project) {
    const raw = String(project && (project.updatedAt || project.updated_at) || "").trim();
    const parsed = raw ? Date.parse(raw) : NaN;
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function projectStatusGroup(status) {
    return ["completed", "reported", "archived"].includes(String(status || "").trim()) ? "completed" : "active";
  }

  function maturityStatusTone(status) {
    return MATURITY_STATUS_TONES[String(status || "").trim()] || "slate";
  }

  function renderMaturityDistribution(projects, workspace) {
    const counts = new Map();
    (Array.isArray(projects) ? projects : []).forEach(function (project) {
      const statusKey = String(project && project.status || "").trim() || "__missing__";
      const label = projectStatusLabel(project, workspace);
      const current = counts.get(statusKey) || { key: statusKey, label: label, count: 0 };
      current.count += 1;
      counts.set(statusKey, current);
    });
    const items = Array.from(counts.values()).sort(function (left, right) {
      return left.label.localeCompare(right.label, "zh-Hans-CN", { numeric: true, sensitivity: "base" });
    });
    const total = items.reduce(function (sum, item) { return sum + item.count; }, 0);
    if (!total) {
      elements.maturityDistribution.innerHTML = '<div class="dashboard-home-chart-empty">暂无进行中的项目</div>';
      return;
    }
    const accessibleSummary = "进行中项目状态分布，共 " + total + " 个项目：" +
      items.map(function (item) { return item.label + " " + item.count + " 个"; }).join("、");
    const segments = items.map(function (item) {
      const width = item.count / total * 100;
      return '<span data-key="' + escapeHtml(item.key) + '" data-tone="' + escapeHtml(maturityStatusTone(item.key)) + '" style="width:' +
        width.toFixed(3) + '%" title="' + escapeHtml(item.label + " " + item.count + " 个") + '" aria-hidden="true"></span>';
    }).join("");
    const legend = items.map(function (item) {
      return '<button type="button" class="dashboard-home-maturity-legend-item" data-key="' + escapeHtml(item.key) +
        '" data-tone="' + escapeHtml(maturityStatusTone(item.key)) + '" aria-pressed="false" aria-label="' +
        escapeHtml(item.label + "，" + item.count + " 个项目") + '"><span>' + escapeHtml(item.label) +
        '</span><strong>' + numberText(item.count, true) + "</strong></button>";
    }).join("");
    elements.maturityDistribution.innerHTML = '<div class="dashboard-home-maturity-distribution-heading"><span>进行中项目</span><strong>' +
      numberText(total, true) + '</strong></div><div class="dashboard-home-maturity-bar" role="img" aria-label="' +
      escapeHtml(accessibleSummary) + '">' + segments + '</div><div class="dashboard-home-maturity-legend" role="group" aria-label="进行中项目状态及数量">' +
      legend + "</div>";
    syncMaturityHighlight();
  }

  function renderMaturity(data) {
    const workspace = data.workspace || {};
    const state = data.state === "loading" ? "loading" : data.maturityState || dataState(workspace);
    if (state !== "ready") {
      elements.maturityState.textContent = state === "loading" ? "读取中" : "暂不可用";
      elements.maturityDistribution.innerHTML = renderRecordEmpty(
        state === "loading" ? "项目状态分布读取中" : "项目状态分布暂不可用",
        state === "loading" ? "稍后查看进行中项目。" : "刷新页面可重新读取。",
      );
      elements.maturityList.innerHTML = renderRecordEmpty(
        state === "loading" ? "正在更新项目" : "成熟度待办暂不可用",
        state === "loading" ? "稍后查看最近更新。" : "刷新页面可重新读取。",
      );
      return;
    }

    const controlled = workspace.mode === "controlled_demo" || workspace.persistence === "browser_local_only";
    if (controlled) {
      elements.maturityState.textContent = "暂不可用";
      elements.maturityDistribution.innerHTML = renderRecordEmpty("项目状态分布暂不可用", "成熟度项目准备好后会显示在这里。");
      elements.maturityList.innerHTML = renderRecordEmpty(
        "暂无可展示的项目",
        "成熟度项目准备好后，最近更新会显示在这里。",
      );
      return;
    }
    if (!Array.isArray(workspace.projects)) {
      elements.maturityState.textContent = "暂不可用";
      elements.maturityDistribution.innerHTML = renderRecordEmpty("项目状态分布暂不可用", "刷新页面可重新读取。");
      elements.maturityList.innerHTML = renderRecordEmpty(
        "项目列表暂不可用",
        "刷新页面可重新读取。",
      );
      return;
    }
    const projects = workspace.projects;
    const activeProjects = projects.filter(function (project) {
      return project && projectStatusGroup(project.status) === "active";
    });
    const visibleProjects = activeProjects
      .filter(function (project) { return project.id; })
      .slice()
      .sort(function (left, right) {
        return projectTimestamp(right) - projectTimestamp(left) ||
          String(left.id).localeCompare(String(right.id), "zh-Hans-CN", { numeric: true });
      })
      .slice(0, 3);
    renderMaturityDistribution(activeProjects, workspace);
    elements.maturityState.textContent = visibleProjects.length ? "继续评估" : "暂无待办";
    if (!visibleProjects.length) {
      elements.maturityList.innerHTML = renderRecordEmpty("暂无成熟度待办", "创建评估或进入评分检查后会显示在这里。");
      return;
    }

    elements.maturityList.innerHTML = visibleProjects.map(function (project) {
      const status = projectStatusLabel(project, workspace);
      const updated = dateText(project.updatedAt || project.updated_at);
      const organization = String(project.organization || "组织信息未填写");
      const name = String(project.name || "未命名评估项目");
      const route = "./index.html#/workbench/maturity/" + encodeURIComponent(String(project.id));
      const accessibleName = name + "，" + organization + "，" + updated + "，" + status;
      return '<div class="dashboard-home-record-item" role="listitem"><a class="dashboard-home-record-link" href="' + escapeHtml(route) +
        '" data-project-id="' + escapeHtml(project.id) + '" aria-label="' + escapeHtml(accessibleName) + '" title="' + escapeHtml(accessibleName) + '">' +
        '<span class="dashboard-home-record-copy"><strong>' + escapeHtml(name) + '</strong><small>' +
        escapeHtml(organization) + " · " + escapeHtml(updated) + '</small></span>' +
        '<span class="dashboard-home-record-status">' + escapeHtml(status) + "</span></a></div>";
    }).join("");
  }

  function primaryStats(data) {
    const knowledge = data.knowledge || {};
    const analytics = data.analytics || {};
    const knowledgeReady = isReady(knowledge);
    const analyticsReady = isReady(analytics);
    const catalog = knowledge.catalog || {};
    const focusCount = analytics.coverageSummary && analytics.coverageSummary.totalFocuses;
    const standardsIndex = analytics.reconciliationSummary &&
      analytics.reconciliationSummary.standardControls &&
      analytics.reconciliationSummary.standardControls.standardsIndex;
    const moduleValue = numberText(catalog.technical_modules, knowledgeReady);
    const measureValue = numberText(catalog.technical_measures, knowledgeReady);
    const capabilityCount = numberText(catalog.capabilities, knowledgeReady);
    elements.capabilityCount.textContent = capabilityCount;
    elements.knowledgeState.textContent = !knowledgeReady
      ? data.state === "loading" ? "读取中" : "暂不可用"
      : capabilityCount === "—" ? "能力数量暂缺" : "目录已就绪";
    return [
      { label: "能力关注点", value: numberText(focusCount, analyticsReady) },
      { label: "技术服务", value: numberText(catalog.technical_services, knowledgeReady) },
      {
        label: "技术模块 / 措施",
        moduleValue: moduleValue,
        measureValue: measureValue,
        accessibleValue: "安全技术模块 " + moduleValue + "，安全技术措施 " + measureValue + "，分别计数",
      },
      { label: "标准控制项", value: numberText(standardsIndex, analyticsReady) },
      { label: "环境主数据记录", value: numberText(catalog.environment_master_records, knowledgeReady) },
    ];
  }

  function renderPrimaryStats(data) {
    elements.knowledgeStats.innerHTML = primaryStats(data).map(function (item) {
      return '<div class="dashboard-home-stat" role="listitem"' + (item.accessibleValue ? ' aria-label="' + escapeHtml(item.accessibleValue) + '"' : "") + '>' +
        '<span class="dashboard-home-stat-label">' + escapeHtml(item.label) + "</span>" +
        (item.moduleValue != null ? '<span class="dashboard-home-stat-pair"><span>模块<strong>' + escapeHtml(item.moduleValue) +
          '</strong></span><span>措施<strong>' + escapeHtml(item.measureValue) + "</strong></span></span>" :
          '<strong class="dashboard-home-stat-value">' + escapeHtml(item.value) + "</strong>") + "</div>";
    }).join("");
  }

  function validCount(value) {
    if (value == null || value === "") return null;
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : null;
  }

  function renderCatalogChart(data) {
    const knowledge = data.knowledge || {};
    const ready = isReady(knowledge);
    const catalog = knowledge.catalog || {};
    const items = [
      { key: "service", label: "服务", value: catalog.technical_services },
      { key: "module", label: "模块", value: catalog.technical_modules },
      { key: "measure", label: "措施", value: catalog.technical_measures },
    ];
    const values = items.map(function (item) { return validCount(item.value); });
    catalogChartModel = ready && values.every(function (value) { return value !== null; })
      ? items.map(function (item, index) { return { key: item.key, label: item.label, value: values[index] }; })
      : null;
    elements.catalogLegend.innerHTML = items.map(function (item) {
      const accessibleValue = numberText(item.value, ready);
      return '<button type="button" class="dashboard-home-catalog-item" data-kind="' + item.key + '" aria-pressed="false" aria-label="' +
        escapeHtml(item.label + "目录，" + accessibleValue + " 项") + '">' +
        "<i aria-hidden=\"true\"></i><span>" + escapeHtml(item.label) + "</span><strong>" +
        accessibleValue + "</strong></button>";
    }).join("");
    syncCatalogHighlight();
  }

  function cssColor(token) {
    return getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  }

  function canvasContext(canvas) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return null;
    const ratio = Math.max(1, Number(window.devicePixelRatio) || 1);
    const pixelWidth = Math.max(1, Math.round(rect.width * ratio));
    const pixelHeight = Math.max(1, Math.round(rect.height * ratio));
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, rect.width, rect.height);
    return { context: context, width: rect.width, height: rect.height };
  }

  function drawCatalogChart(canvas, items) {
    const surface = canvasContext(canvas);
    if (!surface) return;
    const context = surface.context;
    const width = surface.width;
    const height = surface.height;
    const baseline = height - 7;
    context.lineWidth = 1;
    context.strokeStyle = cssColor("--line");
    [0.28, 0.56, 0.84].forEach(function (fraction) {
      const y = Math.round(height * fraction) + 0.5;
      context.beginPath();
      context.moveTo(2, y);
      context.lineTo(width - 2, y);
      context.stroke();
    });
    context.beginPath();
    context.moveTo(2, baseline + 0.5);
    context.lineTo(width - 2, baseline + 0.5);
    context.stroke();
    if (!items || !items.length) return;
    const maximum = Math.max(1, ...items.map(function (item) { return item.value; }));
    const slot = width / items.length;
    const barWidth = Math.min(42, slot * 0.42);
    const maxHeight = Math.max(1, height - 29);
    items.forEach(function (item, index) {
      const barHeight = item.value / maximum * maxHeight;
      if (barHeight <= 0) return;
      const x = index * slot + (slot - barWidth) / 2;
      const y = baseline - barHeight;
      const activeKey = catalogPointerKey || catalogFocusKey || catalogSelectedKey;
      context.globalAlpha = activeKey && activeKey !== item.key ? 0.42 : 1;
      context.fillStyle = cssColor(CATALOG_COLORS[item.key] || "--morandi-slate");
      context.beginPath();
      if (typeof context.roundRect === "function") {
        context.roundRect(x, y, barWidth, barHeight, [5, 5, 2, 2]);
      } else {
        context.rect(x, y, barWidth, barHeight);
      }
      context.fill();
      if (activeKey === item.key) {
        context.globalAlpha = 1;
        context.fillStyle = cssColor("--ink");
        context.font = "600 12px system-ui, -apple-system, sans-serif";
        context.textAlign = "center";
        context.textBaseline = "bottom";
        context.fillText(numberText(item.value, true), x + barWidth / 2, Math.max(13, y - 4));
      }
      context.globalAlpha = 1;
    });
  }

  function renderSecondaryStats(data) {
    const knowledge = data.knowledge || {};
    if (!isReady(knowledge)) {
      elements.secondaryStats.innerHTML = renderRecordEmpty("目录数量暂不可用", "刷新页面可重新读取。");
      return;
    }
    const catalog = knowledge.catalog || {};
    const environment = knowledge.environment || {};
    const items = [
      ["能力作用域", catalog.scope_types],
      ["安全工作", catalog.security_works],
      ["安全流程", catalog.security_processes],
      ["应用系统类型", catalog.application_system_types],
      ["应用组件", catalog.application_components],
      ["安全职能", catalog.work_functions],
      ["岗位职能参考", catalog.workforce_references],
      ["标准与框架", catalog.standard_frameworks],
      ["信息化环境", environment.information_environments],
      ["环境子类", environment.environment_segment_types],
      ["信息化对象", environment.information_objects],
    ];
    elements.secondaryStats.innerHTML = items.map(function (item) {
      return '<div class="dashboard-home-secondary-item"><span>' + escapeHtml(item[0]) +
        '</span><strong>' + numberText(item[1], true) + "</strong></div>";
    }).join("");
  }

  function renderLifecycleAndGuideStats(data) {
    const knowledge = data.knowledge || {};
    const ready = isReady(knowledge);
    const lifecycles = knowledge.lifecycles || {};
    const content = knowledge.content || {};
    const lifecycleItems = [
      { label: "LC-AP 阶段", value: lifecycles.lc_ap_stages, route: "./index.html#/development-security" },
      { label: "LC-DT 阶段", value: lifecycles.lc_dt_stages, route: "./index.html#/data-security" },
    ];
    const guideItems = [
      { label: "指南页面", value: content.guide_pages },
      { label: "幻灯片指南", value: content.slide_decks },
      { label: "HTML 文档", value: content.html_documents },
      { label: "图示视图", value: content.diagram_views },
    ];
    elements.lifecycleStats.innerHTML = lifecycleItems.map(function (item) {
      const value = numberText(item.value, ready);
      const validValue = validCount(item.value);
      const maximum = Math.max(1, ...lifecycleItems.map(function (candidate) { return validCount(candidate.value) || 0; }));
      const width = ready && validValue != null ? validValue / maximum * 100 : 0;
      const accessibleName = item.label + "，" + value + "，打开对应生命周期页面";
      return '<a class="dashboard-home-lifecycle-link" href="' + escapeHtml(item.route) + '" aria-label="' + escapeHtml(accessibleName) + '" title="' + escapeHtml(accessibleName) + '">' +
        '<span>' + escapeHtml(item.label.replace(" 阶段", "")) + '</span><span class="dashboard-home-lifecycle-bar-track" aria-hidden="true"><i style="--bar-size:' +
        width.toFixed(3) + '%"></i></span><strong>' + escapeHtml(value) + "</strong></a>";
    }).join("");
    elements.guideStats.innerHTML = guideItems.map(function (item) {
      return '<div class="dashboard-home-guide-stat" role="listitem"><span>' + escapeHtml(item.label) + '</span><strong>' +
        escapeHtml(numberText(item.value, ready)) + "</strong></div>";
    }).join("");
  }

  function renderMessage(data) {
    const messages = [];
    const knowledge = data.knowledge || {};
    const analytics = data.analytics || {};
    if (data.state === "loading") {
      messages.push("首页内容正在更新，请稍候。");
    } else if (data.state === "error") {
      messages.push("当前摘要暂不可用。刷新页面可重新读取。");
    } else if (data.state === "ready") {
      const unavailable = [];
      if (!isReady(knowledge)) unavailable.push("目录数量");
      if (!isReady(analytics)) unavailable.push("关注点与标准数量");
      if (unavailable.length) {
        messages.push(unavailable.join("、") + "暂不可用，以 — 显示。刷新页面可重新读取。");
      }
    }
    if (data.readErrors && data.readErrors.length) {
      messages.push("部分摘要暂不可用，未将未返回内容显示为 0。");
    }
    elements.message.textContent = messages.join(" ");
  }

  function bindChartInteractions() {
    const chartButton = function (event, selector, root) {
      const item = event.target && event.target.closest ? event.target.closest(selector) : null;
      return item && root.contains(item) ? item : null;
    };

    elements.catalogLegend.addEventListener("pointerover", function (event) {
      const item = chartButton(event, ".dashboard-home-catalog-item", elements.catalogLegend);
      if (!item) return;
      catalogPointerKey = item.dataset.kind;
      syncCatalogHighlight();
    });
    elements.catalogLegend.addEventListener("pointerleave", function () {
      catalogPointerKey = null;
      syncCatalogHighlight();
    });
    elements.catalogLegend.addEventListener("focusin", function (event) {
      const item = chartButton(event, ".dashboard-home-catalog-item", elements.catalogLegend);
      if (!item) return;
      catalogFocusKey = item.dataset.kind;
      syncCatalogHighlight();
    });
    elements.catalogLegend.addEventListener("focusout", function (event) {
      const next = event.relatedTarget && event.relatedTarget.closest
        ? event.relatedTarget.closest(".dashboard-home-catalog-item")
        : null;
      if (next && elements.catalogLegend.contains(next)) return;
      catalogFocusKey = null;
      syncCatalogHighlight();
    });
    elements.catalogLegend.addEventListener("click", function (event) {
      const item = chartButton(event, ".dashboard-home-catalog-item", elements.catalogLegend);
      if (!item) return;
      catalogSelectedKey = catalogSelectedKey === item.dataset.kind ? null : item.dataset.kind;
      syncCatalogHighlight();
    });

    elements.issueDonut.addEventListener("pointerover", function (event) {
      const segment = chartButton(event, ".dashboard-home-donut-segment", elements.issueDonut);
      if (!segment) return;
      issuePointerKey = segment.dataset.key;
      syncIssueHighlight();
    });
    elements.issueDonut.addEventListener("pointerleave", function () {
      issuePointerKey = null;
      syncIssueHighlight();
    });
    elements.issueDonut.addEventListener("click", function (event) {
      const segment = chartButton(event, ".dashboard-home-donut-segment", elements.issueDonut);
      if (!segment) return;
      issueSelectedKey = issueSelectedKey === segment.dataset.key ? null : segment.dataset.key;
      syncIssueHighlight();
    });
    elements.issueLegend.addEventListener("pointerover", function (event) {
      const item = chartButton(event, ".dashboard-home-issue-legend-item", elements.issueLegend);
      if (!item) return;
      issuePointerKey = item.dataset.key;
      syncIssueHighlight();
    });
    elements.issueLegend.addEventListener("pointerleave", function () {
      issuePointerKey = null;
      syncIssueHighlight();
    });
    elements.issueLegend.addEventListener("focusin", function (event) {
      const item = chartButton(event, ".dashboard-home-issue-legend-item", elements.issueLegend);
      if (!item) return;
      issueFocusKey = item.dataset.key;
      syncIssueHighlight();
    });
    elements.issueLegend.addEventListener("focusout", function (event) {
      const next = event.relatedTarget && event.relatedTarget.closest
        ? event.relatedTarget.closest(".dashboard-home-issue-legend-item")
        : null;
      if (next && elements.issueLegend.contains(next)) return;
      issueFocusKey = null;
      syncIssueHighlight();
    });
    elements.issueLegend.addEventListener("click", function (event) {
      const item = chartButton(event, ".dashboard-home-issue-legend-item", elements.issueLegend);
      if (!item) return;
      issueSelectedKey = issueSelectedKey === item.dataset.key ? null : item.dataset.key;
      syncIssueHighlight();
    });

    elements.maturityDistribution.addEventListener("pointerover", function (event) {
      const item = chartButton(event, ".dashboard-home-maturity-legend-item, .dashboard-home-maturity-bar span", elements.maturityDistribution);
      if (!item) return;
      maturityPointerKey = item.dataset.key;
      syncMaturityHighlight();
    });
    elements.maturityDistribution.addEventListener("pointerleave", function () {
      maturityPointerKey = null;
      syncMaturityHighlight();
    });
    elements.maturityDistribution.addEventListener("focusin", function (event) {
      const item = chartButton(event, ".dashboard-home-maturity-legend-item", elements.maturityDistribution);
      if (!item) return;
      maturityFocusKey = item.dataset.key;
      syncMaturityHighlight();
    });
    elements.maturityDistribution.addEventListener("focusout", function (event) {
      const next = event.relatedTarget && event.relatedTarget.closest
        ? event.relatedTarget.closest(".dashboard-home-maturity-legend-item")
        : null;
      if (next && elements.maturityDistribution.contains(next)) return;
      maturityFocusKey = null;
      syncMaturityHighlight();
    });
    elements.maturityDistribution.addEventListener("click", function (event) {
      const item = chartButton(event, ".dashboard-home-maturity-legend-item, .dashboard-home-maturity-bar span", elements.maturityDistribution);
      if (!item) return;
      maturitySelectedKey = maturitySelectedKey === item.dataset.key ? null : item.dataset.key;
      syncMaturityHighlight();
    });
  }

  function render() {
    catalogPointerKey = null;
    catalogFocusKey = null;
    catalogSelectedKey = null;
    issuePointerKey = null;
    issueFocusKey = null;
    issueSelectedKey = null;
    maturityPointerKey = null;
    maturityFocusKey = null;
    maturitySelectedKey = null;
    const sampleMode = mode !== "live";
    const data = selectedData();
    const loading = data.state === "loading";
    const errored = data.state === "error";
    elements.root.dataset.state = sampleMode ? mode : loading ? "loading" : "live";
    elements.sampleNote.hidden = !sampleMode;
    elements.badge.dataset.tone = sampleMode ? errored ? "error" : "sample" : loading ? "loading" : "ready";
    elements.badge.textContent = sampleMode ? "测试样例 · 仅内存" : loading ? "正在更新数据…" : "实时数据 · 只读";
    renderIssues(data);
    renderMaturity(data);
    renderPrimaryStats(data);
    renderSecondaryStats(data);
    renderLifecycleAndGuideStats(data);
    renderCatalogChart(data);
    renderMessage(data);
  }

  async function loadLiveData() {
    const revision = ++liveLoadRevision;
    liveData = null;
    render();
    const client = window.sapdDataClient;
    if (!client) {
      liveData = {
        knowledge: null,
        analytics: null,
        notes: null,
        workspace: null,
        maturityState: "api_unavailable",
        readErrors: ["dataClient_unavailable"],
      };
      if (mode === "live" && revision === liveLoadRevision) render();
      return;
    }

    const results = await Promise.allSettled([
      client.getDashboardKnowledgeSummary(),
      client.getAnalyticsSummary(),
      client.getUserNotes(),
      client.getMaturityWorkspace(),
    ]);
    if (revision !== liveLoadRevision) return;

    const unwrap = function (result) {
      return result.status === "fulfilled" ? result.value && result.value.data : null;
    };
    liveData = {
      knowledge: unwrap(results[0]),
      analytics: unwrap(results[1]),
      notes: unwrap(results[2]),
      workspace: unwrap(results[3]),
      maturityState: results[3].status === "fulfilled" ? dataState(results[3].value && results[3].value.data) : "api_unavailable",
      readErrors: results.filter(function (result) { return result.status === "rejected"; }),
    };
    if (mode === "live") render();
  }

  elements.stateSelect.addEventListener("change", function () {
    mode = elements.stateSelect.value;
    if (mode === "live") {
      loadLiveData();
      return;
    }
    render();
  });

  bindChartInteractions();

  if (typeof ResizeObserver === "function") {
    const chartObserver = new ResizeObserver(function () {
      drawCatalogChart(elements.catalogCanvas, catalogChartModel);
    });
    chartObserver.observe(elements.catalogCanvas);
  } else {
    window.addEventListener("resize", function () {
      drawCatalogChart(elements.catalogCanvas, catalogChartModel);
    }, { passive: true });
  }

  render();
  loadLiveData();
})();
