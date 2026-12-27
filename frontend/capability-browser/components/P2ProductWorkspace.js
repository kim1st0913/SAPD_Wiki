(function () {
  const components = (window.sapdComponents = window.sapdComponents || {});
  const utils = components.utils;

  function formatNumber(value) {
    const number = typeof value === "number" || (typeof value === "string" && value.trim()) ? Number(value) : NaN;
    return Number.isFinite(number) ? number.toLocaleString("zh-CN") : "待核";
  }

  function formatValue(value, unit = "") {
    if (typeof value === "number") return `${formatNumber(value)}${unit && unit !== "个" ? unit : ""}`;
    const display = utils.text(value) || "待核";
    return `${display}${unit && !display.includes(unit) ? unit : ""}`;
  }

  function guideManifestStats() {
    const navigation = utils.list(components.AppShell?.manifest?.navigation);
    const guideGroup = navigation.find((item) => item.id === "guides") || {};
    const guideEntries = utils.list(guideGroup.children).filter((item) => item.type === "document-page");
    return {
      guideEntries: guideEntries.length,
      modelingGuides: guideEntries.filter((item) => item.id === "security-architecture-modeling-language").length,
      maturityGuides: guideEntries.filter((item) => item.id === "maturity-model-usage").length,
    };
  }

  function knowledgeStats(summary) {
    const counts = summary.dictionaryCounts || {};
    const capabilityMap = summary.capabilityMap || {};
    const catalog = summary.knowledgeSummary?.catalog || {};
    return [
      { id: "capabilities", label: "安全能力", value: capabilityMap.capabilities, unit: "项", hint: "L2 能力", route: "/knowledge/capabilities", tone: "blue" },
      { id: "focuses", label: "能力关注点", value: capabilityMap.focuses ?? summary.totalFocuses, unit: "个", hint: "关注点", route: "/capability-mapping", tone: "indigo" },
      { id: "services", label: "安全技术服务", value: counts.services, unit: "项", hint: "服务字典", route: "/knowledge/technical-services", tone: "teal" },
      { id: "technical", label: "模块 / 措施", value: `${formatNumber(counts.modules)} / ${formatNumber(counts.measures)}`, unit: "", hint: "模块 / 措施", route: "/knowledge/technical", tone: "cyan" },
      { id: "standards", label: "标准索引", value: summary.standardControls?.standardsIndex, unit: "行", hint: "包含层级和重复记录", route: "/standards", tone: "amber" },
      { id: "environment-master", label: "环境主数据", value: catalog.environment_master_records, unit: "项", hint: "环境 / 子类 / 对象", route: "/knowledge/environment-objects", tone: "indigo" },
    ];
  }

  function dictionaryRows(summary) {
    const counts = summary.dictionaryCounts || {};
    const capabilityMap = summary.capabilityMap || {};
    const catalog = summary.knowledgeSummary?.catalog || {};
    return [
      { label: "安全能力", value: capabilityMap.capabilities, route: "/knowledge/capabilities" },
      { label: "能力作用域", value: catalog.scope_types ?? counts.scopes, route: "/knowledge/scopes" },
      { label: "环境主数据", value: catalog.environment_master_records, route: "/knowledge/environment-objects" },
      { label: "技术服务", value: catalog.technical_services ?? counts.services, route: "/knowledge/technical-services" },
      { label: "技术模块", value: catalog.technical_modules ?? counts.modules, route: "/knowledge/technical-modules" },
      { label: "技术措施", value: catalog.technical_measures ?? counts.measures, route: "/knowledge/technical-measures" },
      { label: "安全工作", value: catalog.security_works ?? counts["security-works"], route: "/knowledge/work-items" },
      { label: "安全流程", value: catalog.security_processes ?? counts.processes, route: "/knowledge/processes" },
      {
        label: "应用系统 / 组件",
        displayValue: `${formatNumber(catalog.application_system_types)} / ${formatNumber(catalog.application_components)}`,
        route: "/knowledge/application-systems",
      },
      { label: "安全职能", value: catalog.work_functions, route: "/knowledge/functions" },
      { label: "岗位 / 职能参考", value: catalog.workforce_references ?? counts.references, route: "/standards/workforce-reference" },
      { label: "标准 / 框架", value: catalog.standard_frameworks, route: "/standards" },
    ];
  }

  function insightBands(summary) {
    const knowledge = summary.knowledgeSummary || {};
    const environment = knowledge.environment || {};
    const lifecycles = knowledge.lifecycles || {};
    const content = knowledge.content || {};
    const manifest = guideManifestStats();
    return [
      {
        id: "environment",
        label: "信息化环境",
        note: "唯一主数据口径，关联上下文不重复计数",
        tone: "ocean",
        items: [
          { label: "环境", value: environment.information_environments, route: "/knowledge/environment-objects" },
          { label: "环境子类", value: environment.environment_segment_types, route: "/knowledge/environment-objects" },
          { label: "对象", value: environment.information_objects, route: "/knowledge/environment-objects" },
        ],
      },
      {
        id: "lifecycle",
        label: "安全生命周期",
        note: "两个生命周期独立呈现",
        tone: "sunset",
        items: [
          { label: "LC-AP 阶段", value: lifecycles.lc_ap_stages, route: "/development-security" },
          { label: "LC-DT 阶段", value: lifecycles.lc_dt_stages, route: "/data-security" },
        ],
      },
      {
        id: "content",
        label: "指南与知识表达",
        note: "只统计当前可用内容入口",
        tone: "orchid",
        items: [
          { label: "指南", value: manifest.guideEntries, route: "/guides" },
          { label: "幻灯片指南", value: content.slide_decks },
          { label: "建模语言", value: manifest.modelingGuides, route: "/guides/security-architecture-modeling-language" },
          { label: "成熟度指南", value: manifest.maturityGuides, route: "/guides/maturity-model-usage" },
        ],
      },
    ];
  }

  function renderKnowledgeStat(item) {
    const content = `<span>${utils.escapeHtml(item.label)}</span><strong>${utils.escapeHtml(formatValue(item.value, item.unit))}</strong><small>${utils.escapeHtml(item.hint)}</small>`;
    if (!item.route) return `<div class="dashboard-knowledge-stat is-static tone-${utils.escapeHtml(item.tone)}" data-dashboard-stat="${utils.escapeHtml(item.id)}">${content}</div>`;
    return `<button class="dashboard-knowledge-stat is-link tone-${utils.escapeHtml(item.tone)}" type="button" data-app-route="${utils.escapeHtml(item.route)}" data-dashboard-stat="${utils.escapeHtml(item.id)}" title="${utils.escapeHtml(item.hint)}" aria-label="打开${utils.escapeHtml(item.label)}页面">${content}</button>`;
  }

  function renderInsightValue(item) {
    const content = `<strong>${utils.escapeHtml(formatNumber(item.value))}</strong><small>${utils.escapeHtml(item.label)}</small>`;
    if (!item.route) return `<span class="dashboard-insight-value is-static">${content}</span>`;
    return `<button class="dashboard-insight-value is-link" type="button" data-app-route="${utils.escapeHtml(item.route)}" title="${utils.escapeHtml(item.hint)}" aria-label="打开${utils.escapeHtml(item.label)}页面">${content}</button>`;
  }

  function renderInsightBand(band) {
    return `
      <section class="dashboard-insight-band tone-${utils.escapeHtml(band.tone)}" data-dashboard-band="${utils.escapeHtml(band.id)}" aria-label="${utils.escapeHtml(band.label)}统计">
        <span class="dashboard-insight-band-head"><strong>${utils.escapeHtml(band.label)}</strong><small>${utils.escapeHtml(band.note)}</small></span>
        <span class="dashboard-insight-values">${band.items.map(renderInsightValue).join("")}</span>
      </section>`;
  }

  function secondaryNavigationStats(summary) {
    const includedLabels = new Set([
      "能力作用域",
      "安全工作",
      "安全流程",
      "应用系统 / 组件",
      "安全职能",
      "岗位 / 职能参考",
      "标准 / 框架",
    ]);
    return dictionaryRows(summary).filter((item) => includedLabels.has(item.label));
  }

  function renderNavigationStat(item) {
    return `
      <button class="dashboard-navigation-stat" type="button" data-app-route="${utils.escapeHtml(item.route)}">
        <span>${utils.escapeHtml(item.label)}</span>
        <strong>${utils.escapeHtml(item.displayValue || formatNumber(item.value))}</strong>
      </button>`;
  }

  const esc = utils.escapeHtml;
  const icon = (name, size) => components.shellIcon?.(name, size) || "";
  const glyph = (name, size) => components.AppShell?.glyph?.(name, size) || "";
  const issueRoute = "/workbench/annotations";
  const projectRoute = "/workbench/maturity";

  function timestamp(value) {
    const date = new Date(value);
    if (value == null || value === "" || !Number.isFinite(date.getTime())) return "暂无更新时间";
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const day = date.toDateString() === now.toDateString() ? "今天"
      : date.toDateString() === yesterday.toDateString() ? "昨天"
        : date.toLocaleDateString("zh-CN", { year: date.getFullYear() === now.getFullYear() ? undefined : "numeric", month: "numeric", day: "numeric" });
    return `${day} ${date.toLocaleTimeString("zh-CN", {hour: "2-digit", minute: "2-digit", hour12: false})}`;
  }

  function empty(title, note = "", retry = "") {
    return `<div class="dashboard-recent-empty" role="${retry ? "alert" : "status"}"><strong>${esc(title)}</strong>${note ? `<span>${esc(note)}</span>` : ""}${retry}</div>`;
  }

  function sectionHead(symbol, title, route, action) {
    return `<header class="dashboard-section-heading"><h2>${icon(symbol, 23)}${esc(title)}</h2>
      <button class="dashboard-more" type="button" data-app-route="${route}">${action}${icon("right", 14)}</button>
    </header>`;
  }

  const tones = { "待处理":"gold", "待确认":"purple", "处理中":"blue", "已采纳":"green", "评分中":"blue",
    "模板配置中":"gold", "评分检查中":"purple", "已完成":"green", "已生成报告":"green" };
  function issueRow(issue, showStatus = false) {
    const raw = issue.note?.updated_at || issue.note?.created_at;
    const time = timestamp(raw ? components.UserAnnotationDrawer.noteInstant(raw) : issue.updated);
    const context = [issue.page, issue.object].filter(Boolean).join(" · ");
    const title = issue.body || issue.title;
    return `<button class="dashboard-recent-row dashboard-issue-row tone-${tones[issue.status] || "slate"}" type="button" data-app-route="${issueRoute}" data-dashboard-issue-id="${esc(issue.id)}" aria-label="打开 Issue，${esc(title)}，${esc(context)}，${esc(time)}">
      <span class="dashboard-pin"></span><span class="dashboard-recent-copy"><strong>${esc(title)}</strong><small>${esc(context)}</small></span>
      ${showStatus ? `<span class="dashboard-state">${esc(issue.status)}</span>` : ""}<time>${esc(time)}</time>${icon("right", 14)}
    </button>`;
  }

  function issueStateMessage(summary, dataState) {
    if (dataState === "loading") return empty("正在读取 ISSUE清单");
    if (dataState !== "ready") return empty("Issue 读取失败", "", '<button type="button" data-user-notes-retry>重新读取</button>');
    if (!summary.total) return empty("暂无 ISSUE", "在业务页面记录 Issue 后，可在这里继续办理。");
    return "";
  }

  function renderRecentIssues(issueSummary, dataState, selected) {
    const message = issueStateMessage(issueSummary, dataState);
    if (message) return message;
    const groups = utils.list(issueSummary.groups);
    const group = groups.find((item) => item.status === selected) || issueSummary.activeGroup;
    if (!group) return issueSummary.unknownCount
      ? empty("有 Issue 状态待核", "请在完整清单中核对。")
      : empty("待办已全部处理", "可打开清单查看历史记录。");
    const recentIssues = utils.list(group.recent);
    return `<div class="dashboard-summary-line dashboard-status-groups" role="group" aria-label="Issue 办理状态">
      ${groups.map((item) => `<button type="button" aria-pressed="${group.status === item.status}" data-dashboard-group="${item.status}" data-dashboard-issue-status="${item.status}">${esc(item.label)} <b>${formatNumber(item.count)}</b></button>`).join("")}
      </div>${recentIssues.slice(0, 3).map((issue) => issueRow(issue)).join("") || empty("本组暂无事项", "可切换至其他分组。")}
      ${group.count > 3 ? `<button class="dashboard-more" type="button" data-app-route="${issueRoute}" data-dashboard-issue-status="${esc(group.status)}">查看本组全部 ${formatNumber(group.count)} 条${icon("right",14)}</button>` : ""}
    `;
  }

  function projectRow(project) {
    const completed = project.progress?.completed;
    const total = project.progress?.total;
    const valid = Number.isInteger(completed) && Number.isInteger(total) && total > 0 && completed >= 0 && completed <= total;
    const count = valid ? `${formatNumber(completed)} / ${formatNumber(total)} 个评估点` : "";
    const label = project.statusLabel || "状态待核";
    const title = [project.customerName || project.organization, project.name].filter(Boolean).join(" · ") || "未命名项目";
    const metrics = [count, timestamp(project.updatedAt)].filter(Boolean).join(" · ");
    return `<button type="button" class="dashboard-recent-row dashboard-maturity-row tone-${tones[label] || "slate"}" data-app-route="${esc(project.route)}" data-dashboard-project-id="${esc(project.id)}" aria-label="打开成熟度项目，${esc(title)}，${esc(metrics)}，${esc(label)}">
      <span class="dashboard-completion" aria-hidden="true">${valid && completed
        ? `<svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19"></circle><circle cx="22" cy="22" r="19" pathLength="${total}" stroke-dasharray="${completed} ${total}"></circle></svg><span>${completed}</span>`
        : icon(label === "模板配置中" ? "template" : "draft", 20)}</span>
      <span class="dashboard-recent-copy"><strong>${esc(title)}</strong><small>${esc(metrics)}</small></span>
      <span class="dashboard-state">${esc(label)}</span>${icon("right",14)}
    </button>`;
  }

  function renderMaturityProjects(summary, latest = false, workplace = false) {
    if (summary.dataState === "loading") return empty("正在读取成熟度项目");
    if (summary.dataState === "local_updates") return `<div class="dashboard-summary-line">本地项目 · 最近更新</div>${summary.recentProjects.slice(0, 3).map(projectRow).join("")}`;
    if (summary.dataState === "summary_unavailable") return empty("暂时没有项目摘要", "打开评估工作台查看本地项目。", `<button type="button" data-app-route="${projectRoute}">进入工作台</button>`);
    if (summary.dataState !== "ready") return empty("成熟度项目摘要暂不可用", "", '<button type="button" data-dashboard-project-retry>重新读取</button>');
    if (!summary.total) return empty("暂无自建项目", "新建评估项目后，最近进展会显示在这里。", `<button type="button" data-app-route="${projectRoute}">查看评估示例</button>`);
    const projects = utils.list(latest ? summary.recentProjects : summary.recentInProgress);
    const unknown = summary.unknown ? `<span class="dashboard-pending">状态待核 ${formatNumber(summary.unknown)}</span>` : "";
    return `<div class="dashboard-summary-line"><span><b>${formatNumber(summary.inProgress)}</b> 进行中</span>
      <span>共 ${formatNumber(summary.total)} 个项目</span>${unknown}
      ${workplace ? "" : `<div class="dashboard-order" role="group" aria-label="项目顺序">
        <button type="button" data-dashboard-order="active" aria-pressed="${!latest}">进行中</button>
        <button type="button" data-dashboard-order="latest" aria-pressed="${latest}">最近更新</button></div>`}
      </div>${projects.slice(0, 3).map(projectRow).join("") || empty(latest ? "暂无最近更新" : "暂无进行中的项目", "历史记录可在最近更新中查看。")}`;
  }

  function renderWorkbench({ issueSummary = {}, issueDataState, maturitySummary, selectedIssueGroup, projectOrder }) {
    return `<div class="dashboard-workbench-entry dashboard-p2-action-grid">
      <section class="dashboard-surface dashboard-projects" aria-label="成熟度评估工作区">
        ${sectionHead("chartFill", "成熟度评估", projectRoute, "全部项目")}${renderMaturityProjects(maturitySummary, projectOrder === "latest")}
      </section>
      <section class="dashboard-surface dashboard-issues" aria-label="Issue 办理">
        ${sectionHead("issueFill", "Issue 办理", issueRoute, "ISSUE清单")}${renderRecentIssues(issueSummary, issueDataState, selectedIssueGroup)}
      </section>
    </div>`;
  }

  function renderWorkplace({ issueSummary, recentIssues, issueDataState, maturitySummary, visits }) {
    return `<section class="shell-workplace" aria-label="工作台首页">
      <div class="dashboard-p2-action-grid">
        <section class="dashboard-surface dashboard-issues">${sectionHead("issueFill", "最近更新", issueRoute, "ISSUE清单")}
          ${issueStateMessage(issueSummary, issueDataState) || recentIssues.map((row) => issueRow(row, true)).join("")}
        </section>
        <section class="dashboard-surface dashboard-projects">${sectionHead("chartFill", maturitySummary.dataState === "ready" ? "进行中的评估" : "成熟度评估", projectRoute, "全部项目")}
          ${renderMaturityProjects(maturitySummary, false, true)}
        </section>
      </div>
      <section class="dashboard-surface dashboard-visits"><header class="dashboard-section-heading"><h2>${icon("time",22)}最近访问</h2></header>
        ${visits.map((visit, index) => `<button class="dashboard-recent-row" type="button" data-shell-visit="${index}">
          ${icon("target", 18)}<span class="dashboard-recent-copy"><strong>${esc(visit.title)}</strong><small>${esc(visit.context)}</small></span>
          ${icon("right",14)}</button>`).join("") || empty("暂无访问记录", "在本标签页打开知识对象后，可在这里继续核对。")}
      </section>
    </section>`;
  }

  function renderKnowledgeHeader(summary, ready) {
    const counts = summary.dictionaryCounts || {};
    const capabilityMap = summary.capabilityMap || {};
    const metrics = [
      [capabilityMap.capabilities, "项 L2 能力", "/knowledge/capabilities"],
      [capabilityMap.focuses ?? summary.totalFocuses, "个关注点", "/capability-mapping"],
      [counts.services, "项技术服务", "/knowledge/technical-services"],
      [counts.modules, "项模块", "/knowledge/technical-modules"],
      [counts.measures, "项措施", "/knowledge/technical-measures"],
    ];
    return `<section class="r3-hero" aria-label="安全能力与技术服务">
      <div class="r3-hero-left">
        <h2>安全能力与技术服务</h2>
        ${ready ? `<div class="r3-metrics">${metrics.map(([count, label, route]) => `
          <button type="button" data-app-route="${route}"><strong>${formatNumber(count)}</strong><span>${label}</span></button>`).join("")}</div>`
          : `<p role="status">${summary.unavailable
            ? `知识统计读取失败，可继续浏览目录。<button type="button" data-runtime-state-retry="${esc(summary.unavailable)}">重试</button>`
            : "正在读取知识统计…"}</p>`}
        <div class="r3-actions">
          <button type="button" data-app-route="/capability-mapping">查看能力映射 ${icon("right",14)}</button>
          <button type="button" data-app-route="/knowledge/technical-services">技术服务清单</button>
        </div>
      </div>
      <div class="r3-orbit">${components.DashboardOrbit?.render() || ""}</div>
    </section>`;
  }

  function renderKnowledge(summary) {
    const ready = !summary.unavailable && summary.dataState === "ready" && summary.dictionaryDataState === "ready" && summary.knowledgeSummary?.data_state === "ready";
    const groupCount = (id) => utils.list(components.AppShell?.manifest?.navigation?.find((item) => item.id === id)?.children)
      .filter((item) => item.type !== "placeholder-page").length;
    const stages = summary.knowledgeSummary?.lifecycles || {};
    const domains = [
      ["/capability-mapping","layers","安全能力映射",ready ? `${formatNumber(summary.capabilityMap?.capabilities)} 项 L2 能力` : "", "查看能力、技术与管理支撑"],
      ["/environment-mapping","env","环境映射",ready ? `${formatNumber(summary.knowledgeSummary.environment?.information_environments)} 个环境` : "", "按环境分段定位对象"],
      ["/development-security","dev","安全开发生命周期",ready ? `${formatNumber(stages.lc_ap_stages)} 个阶段` : "LC-AP","核对开发阶段与安全活动"],
      ["/data-security","db","数据生命周期安全",ready ? `${formatNumber(stages.lc_dt_stages)} 个过程` : "LC-DT","核对数据场景与分级策略"],
      ["/guides","book","安全指南",`${groupCount("guides")} 份指南`,"阅读设计方法与建模语言"],
      ["/knowledge","dict","知识库字典",`${groupCount("knowledge")} 个目录`,"查看定义和适用范围"],
      ["/standards","shield","安全标准 / 框架",`${groupCount("standards")} 个入口`,"含安全框架与人力资源参考标准"],
      ["/search","search","全局搜索",/Mac|iPhone|iPad/.test(window.navigator?.platform || "") ? "⌘ K" : "Ctrl K","按名称、编码或关键词检索"],
    ];
    return `<section class="dashboard-knowledge-panel" aria-label="知识目录">
      ${renderKnowledgeHeader(summary, ready)}
      <div class="r3-domain-panel">
        <header class="dashboard-section-heading"><h2>知识目录</h2></header>
        <div class="dashboard-domains">${domains.map(([route, symbol, title, hint, detail]) => `
          <button type="button" class="dashboard-domain tile-${symbol}" data-app-route="${route}" title="${esc(detail)}" aria-describedby="dashboard-help-${symbol}">
            <span class="r3-glyph-wrap">${glyph(symbol,25)}${icon("right",14)}</span>
            <strong>${esc(title)}</strong><small>${esc(hint || detail)}</small>
            <span id="dashboard-help-${symbol}" class="sapd-visually-hidden">${esc(detail)}</span>
          </button>`).join("")}</div>
      </div>
      ${ready ? `<details class="dashboard-stat-details"><summary>系统数据总览</summary>
        <div class="dashboard-surface">
          <div class="dashboard-knowledge-stats" aria-label="知识库基础数量">${knowledgeStats(summary).map(renderKnowledgeStat).join("")}</div>
          <div class="dashboard-stat-mosaic-secondary" aria-label="全局导航数据">
            <div class="dashboard-navigation-stats">${secondaryNavigationStats(summary).map(renderNavigationStat).join("")}</div>
            ${insightBands(summary).map(renderInsightBand).join("")}
          </div>
        </div>
      </details>` : ""}
    </section>`;
  }

  function usageGuideGroups() {
    return {
      operational: {
        title: "快速开始",
        status: "3 条业务流",
        rows: [
          {
            id: "mcp",
            title: "MCP 集成",
            description: "将外部 AI 客户端安全连接到本机 SAPD Wiki，只读使用受控知识内容。",
            flow: "系统设置 → AI 集成 → 启动本机 MCP → 复制本机 HTTP 地址 → 客户端连接 → 查看连接与访问审计",
            actionLabel: "进入设置",
            route: "/settings/ai-integration",
          },
          {
            id: "issues",
            title: "ISSUE 生成与管理",
            description: "把业务页面中的疑问、缺口和复核结论转入统一清单持续处理。",
            flow: "业务页面创建 Issue → 补充上下文 → 设置状态与优先级 → 处理与复核 → 批量管理或导出",
            actionLabel: "进入清单",
            route: "/workbench/annotations",
          },
          {
            id: "maturity",
            title: "成熟度评估",
            description: "按统一模板完成现状与目标评估，并形成可复核、可导出的结果和报告。",
            flow: "创建项目 → 选择模板 → 设置适用性 → 现状/目标评分与说明 → 复核 → 结果 → 报告",
            actionLabel: "开始评估",
            route: "/workbench/maturity",
          },
        ],
      },
    };
  }

  function renderUsageGuideRow(item, index, interactive) {
    const content = `
      <span class="dashboard-usage-guide-index">${String(index + 1).padStart(2, "0")}</span>
      <span class="dashboard-usage-guide-copy">
        <strong>${utils.escapeHtml(item.title)}</strong>
        <small>${utils.escapeHtml(item.description)}</small>
        ${item.flow ? `<em>${utils.escapeHtml(item.flow)}</em>` : ""}
      </span>`;
    if (!interactive) {
      return `<div class="dashboard-usage-guide-item" role="listitem" data-dashboard-guide="${utils.escapeHtml(item.id)}">${content}</div>`;
    }
    return `
      <button type="button" class="dashboard-usage-guide-item" data-app-route="${utils.escapeHtml(item.route)}" data-dashboard-guide="${utils.escapeHtml(item.id)}" aria-label="${utils.escapeHtml(item.actionLabel)}：${utils.escapeHtml(item.title)}">
        ${content}
        <span class="dashboard-usage-guide-action">${utils.escapeHtml(item.actionLabel)} <span aria-hidden="true">›</span></span>
      </button>`;
  }

  function renderUsageGuide(group) {
    return `<details class="dashboard-usage-guide">
      <summary>${esc(group.title)}</summary>
      <div class="dashboard-usage-guide-list">${group.rows.map((item, index) => renderUsageGuideRow(item, index, true)).join("")}</div>
    </details>`;
  }

  function renderLayout(knowledge, workbench) {
    return `<section class="dashboard-p2-layout">${knowledge}${workbench}${renderUsageGuide(usageGuideGroups().operational)}</section>`;
  }

  function panels({ summary, issueSummary, issueDataState = "loading", maturitySummary = {}, selectedIssueGroup, projectOrder }) {
    return {
      knowledge: renderKnowledge(summary),
      workbench: renderWorkbench({ issueSummary, issueDataState, maturitySummary, selectedIssueGroup, projectOrder }),
    };
  }

  function render(model) {
    const { knowledge, workbench } = panels(model);
    return renderLayout(knowledge, workbench);
  }

  // Independent reads finish at different times. Keep the static guide and
  // unchanged panels in the DOM so a pending click or focus isn't discarded.
  const lastPanels = new WeakMap();
  function mount(root, model) {
    if (!root) return;
    const next = panels(model);
    const previous = lastPanels.get(root);
    const knowledge = root.querySelector(".dashboard-knowledge-panel");
    const workbench = root.querySelector(".dashboard-workbench-entry");
    if (!previous || !knowledge || !workbench) {
      root.innerHTML = renderLayout(next.knowledge, next.workbench);
    } else {
      if (previous.knowledge !== next.knowledge) knowledge.outerHTML = next.knowledge.trim();
      if (previous.workbench !== next.workbench) workbench.outerHTML = next.workbench.trim();
    }
    components.DashboardOrbit?.bind(root);
    lastPanels.set(root, next);
  }

  function captureVisit(state, visits, environmentObjectPathLabels) {
    const target = state.activeUserTarget;
    if (!target?.id || !target.title || target.objectType === "page") return;
    const route = state.activeRoute;
    const view = state.activeView;
    const visit = { route, title: target.title, context: target.objectLabel || "" };
    if (view === "maintenance" && target.id === state.selectedMaintenanceId) {
      visit.selectedMaintenanceId = target.id;
      visit.section = state.activeMaintenancePage;
      if (visit.section === "standards") {
        if (!state.activeStandardFramework || !state.activeStandardTableId) return;
        visit.standardFramework = state.activeStandardFramework;
        visit.standardTableId = state.activeStandardTableId;
        visit.context = window.sapdComponents.AppShell?.getRouteInfo?.(route)?.item?.label || visit.context;
      }
    } else if (view === "capabilities" && target.id === state.selectedCapabilityId) {
      visit.selectedCapabilityId = target.id;
      visit.tab = state.activeCapabilityRelationTab;
    } else if (view === "environment" && state.activeEnvironmentTab === "mapping" && state.selectedEnvironmentId) {
      if (target.id !== (state.selectedEnvironmentObjectId || state.selectedEnvironmentSegmentId || state.selectedEnvironmentId)) return;
      visit.selectedEnvironmentId = state.selectedEnvironmentId;
      visit.selectedEnvironmentSegmentId = state.selectedEnvironmentSegmentId;
      visit.selectedEnvironmentObjectId = state.selectedEnvironmentObjectId;
      if (visit.selectedEnvironmentObjectId && !visit.selectedEnvironmentSegmentId) return;
      visit.context = environmentObjectPathLabels(target.id).join(" / ") || visit.context;
    } else if (view === "dev-lifecycle" && state.selectedDevProcessId === target.id) {
      visit.selectedProcessId = target.id;
    } else if (view === "data-lifecycle" && state.selectedDataProcessId === target.id) {
      visit.selectedProcessId = target.id;
    } else if (view === "content" && route.startsWith("/guides/") && target.objectType?.startsWith("security_guide")) {
      visit.selectedContentId = state.selectedContentId;
      visit.slide = state.selectedContentSlideIndex;
      visit.tab = state.activeModelingLanguageTab;
    } else return;
    visit.key = JSON.stringify([route, visit.section, visit.standardTableId, visit.selectedEnvironmentId,
      visit.selectedEnvironmentSegmentId, target.id, visit.slide, visit.tab]);
    return [visit, ...visits.filter((item) => item.key !== visit.key)].slice(0, 6);
  }

  components.P2ProductWorkspace = { render, mount, renderWorkplace, captureVisit };
})();
