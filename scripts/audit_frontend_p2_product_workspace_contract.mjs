#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { frontendIndexAsset } from "./search_entry_scripts.mjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const configPath = path.join(projectRoot, "config/frontend-p2-product-workspace.json");
const read = (relativePath) => readFileSync(path.join(projectRoot, relativePath), "utf8");
const assert = (condition, message, issues) => {
  if (!condition) issues.push(message);
};
const includesAll = (source, values) => values.every((value) => source.includes(value));
const excludesAll = (source, values) => values.every((value) => !source.includes(value));
const argValue = (name) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] || "" : "";
};

function functionSlice(source, startName, endName) {
  const start = source.indexOf(`function ${startName}`);
  const end = source.indexOf(`function ${endName}`, start + 1);
  return start >= 0 ? source.slice(start, end >= 0 ? end : undefined) : "";
}

// Render a real hierarchy. Ancestors retained to explain a hit must not become hits.
function checkDirectory(shell, source, policy, issues) {
  const context = vm.createContext({ window: { innerWidth: 1440 }, innerWidth: 1440 });
  for (const script of [shell, read("frontend/capability-browser/viewModels.js"), source]) {
    vm.runInContext(script, context);
  }
  const directory = context.window.sapdComponents.CapabilityDirectoryMaintenanceTable;
  const capabilityTree = { categories: [{
    id: "category", code: "T", title: "技术", domains: [{
      id: "domain", code: "T-AS", title: "基础架构", capabilities: [{
        id: "capability", code: "T-AS.AD", title: "架构", focuses: [
          { id: "one", code: "T-AS.AD-01", title: "架构管控" },
          { id: "two", code: "T-AS.AD-02", title: "冗余设计", source_file: "DO_NOT_DISPLAY" },
          { id: "three", code: "T-AS.AD-03", title: "可恢复性" },
        ],
      }],
    }],
  }] };
  for (const [search, expected] of [["T-AS.AD-02", ["two"]], ["冗余设计", ["two"]],
    ["T-AS.AD", ["capability", "one", "two", "three"]], ["不存在的条目", []]]) {
    const model = context.window.sapdViewModels.buildMaintenanceWorkspaceViewModel({
      capabilityTree, section: "capability-directory", search,
    });
    const ids = [];
    function collect(row) {
      if (row.directMatch) ids.push(row.id);
      (row.domains || row.capabilities || row.focuses || []).forEach(collect);
    }
    model.capabilityGroups.forEach(collect);
    assert(JSON.stringify(ids) === JSON.stringify(expected), "目录命中对象不一致 " + search, issues);
    const rows = directory.render({ ...model, search, selectedId: null });
    assert(!rows.includes("DO_NOT_DISPLAY"), "目录存在非业务字段", issues);
    if (expected.length === 1) {
      assert(includesAll(rows, ["category", "domain", "capability", 'data-capability-directory-target-id="two"']) &&
        !rows.includes('data-capability-directory-target-id="one"'), "精确查找缺失祖先路径或夹带邻项", issues);
      const toolbar = directory.renderToolbar();
      const depths = [...toolbar.matchAll(/<option[^>]*value="([^"]+)"/g)].map(match => match[1]);
      assert(JSON.stringify(depths) === JSON.stringify(policy?.depthOptions) && toolbar.includes("切换能力目录"),
        "目录层级选项或切换入口不完整", issues);
    }
  }
}

// Exercise the shipped scripts in entry order. The optional orbit API must
// actually be present at mount time and bind just once across summary refreshes.
function checkDashboardOrbit(shell, workspace, issues) {
  const context = vm.createContext({
    window: {}, document: { addEventListener() {} },
    MouseEvent: class { constructor(type, options) { this.type = type; this.bubbles = options.bubbles; } },
  });
  for (const source of [shell, workspace, read("frontend/capability-browser/native-orbit.js")]) {
    vm.runInContext(source, context);
  }
  const { AppShell, P2ProductWorkspace } = context.window.sapdComponents;
  const keys = [];
  const root = {
    querySelector: () => null,
    addEventListener(type, listener) { if (type === "keydown") keys.push(listener); },
  };
  P2ProductWorkspace.mount(root, { summary: {} });
  P2ProductWorkspace.mount(root, { summary: { unavailable: "dashboardKnowledgeSummary" } });
  const nodes = [...root.innerHTML.matchAll(/<g [^>]*data-app-route="([^"]+)"[^>]*>/g)];
  const targets = new Set(nodes.map(([, route]) => route));
  for (const route of ["/capability-mapping", "/environment-mapping", "/development-security", "/standards"]) {
    assert(targets.has(route) && AppShell.getRouteTarget(route).route === route, `知识导航缺少可用路由 ${route}`, issues);
  }
  for (const [tag, route] of nodes) {
    assert(includesAll(tag, ['role="button"', 'tabindex="0"']) && /aria-label="[^"]+"/.test(tag),
      `知识导航缺少键盘或读屏入口 ${route}`, issues);
  }
  const clicks = [];
  const button = { dispatchEvent: event => clicks.push(event) };
  const target = { closest: selector => selector.includes(".r3-orbit") ? button : null };
  for (const listener of keys) {
    for (const [key, repeat] of [["Enter", false], [" ", false], ["Enter", true], ["Tab", false]]) {
      listener({ key, repeat, target, preventDefault() {} });
    }
  }
  assert(keys.length === 1 && clicks.length === 2 && clicks.every(e => e.type === "click" && e.bubbles),
    "星盘刷新后，回车与空格应各触发一次可冒泡的导航操作", issues);
}

// Use the production renderer and storage key. An explicit empty list means
// the user closed every group. A deep link must still reveal its own row.
function checkServiceGroups(appShell, services, issues) {
  let saved = {};
  const context = vm.createContext({
    document: { addEventListener() {} },
    window: {
      addEventListener() {}, requestAnimationFrame() {},
      localStorage: { getItem: key => key === "sapd:technical-service-maintenance-table:v5" ? JSON.stringify(saved) : null },
    },
  });
  vm.runInContext(appShell, context);
  vm.runInContext(services, context);
  const rows = ["a", "b"].map(id => ({ id, title: id, code: id, serviceLabel: id }));
  const scopeGroups = rows.map(row => ({ id: row.id, label: row.title, rows: [row] }));
  const render = context.window.sapdComponents.TechnicalServiceMaintenanceTable.render;
  function check(state, selectedId, expected, label) {
    saved = state;
    const html = render({ rows, scopeGroups, selectedId });
    const expanded = [...html.matchAll(/class="standard-group-toggle"[^>]*aria-expanded="(true|false)"/g)]
      .map(match => match[1] === "true");
    const visible = [...html.matchAll(/<tr [^>]*data-maintenance-id="[^"]+"[^>]*>/g)]
      .map(match => !/\shidden\b/.test(match[0]));
    assert([expanded, visible].every(result => JSON.stringify(result) === JSON.stringify(expected)),
      `安全技术服务分组展开状态与可见行不一致（${label}）`, issues);
  }
  check({}, "", [true, false], "首次进入");
  check({ expandedGroups: [] }, "", [false, false], "手工全部收起");
  check({ expandedGroups: ["technical-service-scope-1-b"] }, "", [false, true], "恢复已保存分组");
  check({ expandedGroups: [] }, "b", [false, true], "跨页定位");
  check({}, "unknown", [false, false], "找不到指定服务时不回落到第一组");
}

async function fetchText(baseUrl, relativePath) {
  const response = await fetch(new URL(relativePath, `${baseUrl.replace(/\/$/, "")}/`), { cache: "no-store" });
  if (!response.ok) throw new Error(`${relativePath} HTTP ${response.status}`);
  return response.text();
}

async function fetchJson(baseUrl, relativePath) {
  const response = await fetch(new URL(relativePath, `${baseUrl.replace(/\/$/, "")}/`), { cache: "no-store" });
  if (!response.ok) throw new Error(`${relativePath} HTTP ${response.status}`);
  return response.json();
}

async function main() {
  const issues = [];
  assert(existsSync(configPath), "缺少 P2 前端优化配置", issues);
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  const appSource = read("frontend/capability-browser/app.js");
  const dataClientSource = read("frontend/capability-browser/dataClient.js");
  const appShellSource = read("frontend/capability-browser/components/AppShell.js");
  const workspaceSource = read("frontend/capability-browser/components/P2ProductWorkspace.js");
  const maturitySource = read("frontend/capability-browser/components/MaturityAssessmentWorkbench.js");
  const directorySource = read("frontend/capability-browser/components/CapabilityDirectoryMaintenanceTable.js");
  const serviceSource = read("frontend/capability-browser/components/TechnicalServiceMaintenanceTable.js");
  const moduleSource = read("frontend/capability-browser/components/TechnologyModuleMaintenanceTable.js");
  const functionSource = read("frontend/capability-browser/components/WorkFunctionMaintenanceTable.js");
  const roleSource = read("frontend/capability-browser/components/StandardRoleReferenceTable.js");
  const standardSource = read("frontend/capability-browser/components/StandardFrameworkTable.js");
  const cssSource = read("frontend/capability-browser/p2-product-workspace.css");
  const guideSource = read("frontend/capability-browser/assets/guides/maturity-model-usage.html");
  const indexSource = read("frontend/capability-browser/index.html");
  const apiSource = read("src/sapd_wiki/api_server.py");
  const serverSource = read("scripts/run_local_server.py");
  const routePackagesSource = functionSlice(appSource, "routePackagesForCurrentState", "mergeCapabilityProjection");
  const overviewSource = functionSlice(appSource, "renderOverview", "workbenchRouteType");
  const directoryRenderStart = directorySource.indexOf("function render({");
  const directoryRenderSource = directoryRenderStart >= 0 ? directorySource.slice(directoryRenderStart) : "";
  checkDirectory(appShellSource, directorySource, config.p2_2.capabilityDirectory, issues);

  assert(routePackagesSource.includes('return ["analyticsSummary", "maintenanceIndex", "dashboardKnowledgeSummary"]'), "P2-1 总览未使用三个轻量权威摘要", issues);
  assert(includesAll(overviewSource, ["P2ProductWorkspace", "workbenchIssueSummary", "selectedIssueGroup", "loadDashboardProjects()", "projectOrder", "dashboardSummaries"]), "P2-1 工作台与知识库概览组件接入不完整", issues);
  const projectLoad = functionSlice(appSource, "loadDashboardProjects", "rememberShellVisit");
  assert(includesAll(projectLoad, ["client.getMaturitySummary()", "dashboardSnapshot?.(3)", "summary_unavailable", "recentInProgress", "recentProjects", "validRows", "request !== shellDashboard.request"]), "项目摘要须校验身份、请求时序，并区分旧版本和异常", issues);
  assert(includesAll(overviewSource, ["sourceStates", "state.loadedPackages.has(key)", "state.packageLoadErrors.has(key)"]) && workspaceSource.includes("data-runtime-state-retry"), "统计缺失必须结束加载并支持重试", issues);
  assert(includesAll(dataClientSource, ["dashboardKnowledgeSummary", "/api/v1/dashboard/knowledge-summary", "getDashboardKnowledgeSummary"]), "P2-1 轻量统计客户端契约不完整", issues);
  assert(includesAll(apiSource, ["def dashboard_knowledge_summary", '"information_environments"', '"environment_segment_types"', '"information_objects"', '"environment_master_records"', '"application_system_types"', '"work_functions"', '"standard_frameworks"', '"lc_ap_stages"', '"lc_dt_stages"', '"slide_decks"']), "P2-1 服务端轻量统计字段不完整", issues);
  assert(serverSource.includes('/api/v1/dashboard/knowledge-summary'), "P2-1 5173 开发服务未暴露轻量统计接口", issues);
  assert(includesAll(workspaceSource, ["知识目录", "系统数据总览", "信息化环境", "安全生命周期", "指南与知识表达", "幻灯片指南", "建模语言", "成熟度指南", "全局导航数据", "应用系统 / 组件", "catalog.application_components", "secondaryNavigationStats", "dashboard-stat-mosaic-secondary"]), "P2-1 系统统计或全局导航数据合并表达不完整", issues);
  assert(includesAll(workspaceSource, ["function renderInsightValue", "dashboard-insight-value is-static", "dashboard-insight-value is-link", 'route: "/development-security"', 'route: "/data-security"', 'route: "/guides/security-architecture-modeling-language"', 'route: "/guides/maturity-model-usage"', 'route: "/knowledge/environment-objects"', 'route: "/knowledge/application-systems"', 'route: "/knowledge/technical-modules"', 'route: "/knowledge/technical-measures"', 'route: "/knowledge/work-items"', 'route: "/knowledge/processes"']), "Dashboard 分类统计未按独立业务页面分配精确路由", issues);
  assert(!workspaceSource.includes('<button class="dashboard-insight-band') && includesAll(workspaceSource, ['<section class="dashboard-insight-band', 'if (!item.route) return `<span class="dashboard-insight-value is-static">', 'if (!item.route) return `<div class="dashboard-knowledge-stat is-static']), "无独立页面的 Dashboard 统计仍可能整体可点击", issues);
  assert(includesAll(appShellSource, ['title: "工作概览"', "shellResume", "shellHistoryBack", "shellReturn", "hideTypeLabel: true"]), "P2-1 首页 AppShell 标题内容未统一为工作概览", issues);
  assert(!workspaceSource.includes("工作台与知识库概览") && !workspaceSource.includes("dashboard-p2-heading"), "P2-1 首页正文仍重复持有页面标题", issues);
  assert(includesAll(workspaceSource, ["安全能力", "能力关注点", "安全技术服务", "模块 / 措施", "标准索引", "standardsIndex", "包含层级和重复记录", "环境主数据"]), "P2-1 基础统计对象不完整", issues);
  assert(excludesAll(workspaceSource, ["renderDashboardMetric", "renderDashboardCoverageRows", "renderDashboardCapabilityMap", "%", "达成率", "覆盖率", "dashboard-donut", "dashboard-bar"]), "P2-1 总览仍渲染达成率、覆盖率或图表装饰", issues);
  assert(!workspaceSource.includes("暂存评估") && !workspaceSource.includes("1 暂存"), "P2-1 总览仍含硬编码成熟度数量", issues);
  assert(config.p2_1?.recentWork?.issueLimit === 3 && config.p2_1?.recentWork?.maturityLimit === 3, "P2-1 待办展示数量契约不是 ISSUE 3 条 / 成熟度 3 个", issues);
  assert(includesAll(workspaceSource, ["recentIssues.slice(0, 3)", "projects.slice(0, 3)", "全部项目", "ISSUE清单", "查看本组全部", "data-dashboard-issue-status", "data-dashboard-project-id", "data-dashboard-issue-id"]), "P2-1 待办工作列表或全部入口实现不完整", issues);
  assert(config.p2_1?.dashboardComposition?.rule === "action-lists-are-bounded-subsections-not-recent-content-walls" && config.p2_1?.dashboardComposition?.forbiddenRegression === "flat-list-only-workbench", "P2-1 待办中心与内部任务列表的层级契约未固化", issues);
  assert(config.p2_1?.dashboardComposition?.sections?.join("/") === "成熟度评估/Issue 办理" && config.p2_1?.dashboardComposition?.crossStreamSummary === "forbidden" && !config.p2_1?.dashboardComposition?.layers?.includes("work-status-overview"), "P2-1 ISSUE 与成熟度评估仍可能被混进统计区", issues);
  assert(config.p2_1?.usageGuide?.pattern === "single-document-directory" && config.p2_1?.usageGuide?.groups?.operational?.length === 3 && !config.p2_1?.usageGuide?.groups?.knowledge && config.p2_1?.usageGuide?.routes?.length === 3 && config.p2_1?.usageGuide?.placement?.primary === "folded-below-directory" && config.p2_1?.usageGuide?.columnBalance === "projects-and-issues-equal", "P2-1 快速开始与双列工作区布局契约不完整", issues);
  assert(includesAll(workspaceSource, ["function renderUsageGuide", "function renderUsageGuideRow", "dashboard-usage-guide-list", "快速开始", "MCP 集成", "ISSUE 生成与管理", "成熟度评估", "启动本机 MCP", "复制本机 HTTP 地址", "业务页面创建 Issue", "创建项目 → 选择模板", "进入设置", "进入清单", "开始评估", "设置状态与优先级", "模板", "复核", "结果", "报告", 'route: "/settings/ai-integration"', 'route: "/workbench/annotations"', 'route: "/workbench/maturity"', "dashboard-usage-guide-item"]), "P2-1 快速开始、本机连接步骤、工作流摘要或操作不完整", issues);
  assert(excludesAll(workspaceSource, ["生成本机安全连接证书", "本机批准授权"]), "快速开始仍引导使用退役的 MCP 证书或授权流程", issues);
  assert(excludesAll(workspaceSource, ["知识库概况", "知识库与指南说明", "KNOWLEDGE GUIDE", "dashboard-dictionary-summary"]), "P2-1 首页仍保留知识概况或独立导航统计表", issues);
  assert(!workspaceSource.includes("选择知识域 → 展开目录") && !workspaceSource.includes("打开安全指南 → 选择主题"), "P2-1 知识库与指南静态说明仍保留重复流程解释", issues);
  assert(workspaceSource.includes('${knowledge}${workbench}${renderUsageGuide(usageGuideGroups().operational)}') &&
    config.p2_1.dashboardComposition.layers[0] === "knowledge-header-and-orbit",
    "首页应先展示知识概览和目录，再展示工作区与快速开始", issues);
  checkDashboardOrbit(appShellSource, workspaceSource, issues);
  assert(includesAll(cssSource, [".dashboard-p2-action-grid", "grid-template-columns: repeat(2,minmax(0,1fr))", ".dashboard-usage-guide", ".dashboard-usage-guide-list", ".dashboard-usage-guide-copy", ".dashboard-usage-guide-action", ".dashboard-usage-guide-item", ".dashboard-stat-mosaic-secondary", ".dashboard-navigation-stats", ".dashboard-domain", ".dashboard-status-groups", "@media (max-width: 720px)", "font-size: 13px"]), "首页业务目录、双列工作区、统计和窄屏布局不完整", issues);
  assert(config.p2_1?.knowledgeLayout?.pattern === "eight-domain-links-with-statistics" && config.p2_1?.knowledgeLayout?.globalNavigationData === "folded-below-key-counts" && config.p2_1?.knowledgeLayout?.crossGrainAggregation === "forbidden", "导航入口与各类统计对象的口径未分离", issues);
  assert(includesAll(workspaceSource, ["成熟度评估", "Issue 办理", "dashboard-status-groups", "dashboard-summary-line", "dashboard-order", "最近更新", "进行中", "状态待核", "dashboard-stat-details", "dashboard-projects", "dashboard-issues", "shell-workplace", "最近访问"]) && includesAll(appSource, ["继续核对", "resumeShellVisit", "workbenchRecentIssueRows"]), "独立工作流、快捷继续或分组摘要不完整", issues);
  assert(excludesAll(workspaceSource, ["renderWorkbenchOverview", "dashboard-workbench-overview", "本地工作进度", "继续评审与评估", "ISSUE 总数"]), "P2-1 仍保留跨 ISSUE / 成熟度评估混合概览", issues);
  assert(excludesAll(workspaceSource, ["dashboard-workbench-card", ">进入<", "进入<em>工作台", "dashboard-workbench-updated"]), "P2-1 首页回退到旧大入口卡或重复更新时间", issues);
  assert(includesAll(appSource, ["function workbenchRecentIssueRows", "workbenchIssueDateValue(right) - workbenchIssueDateValue(left)", "dashboardIssueId", "options.workbenchIssueId", "workbenchIssueId: dashboardIssueId", 'state.workbenchIssueSortKey = previous?.sort || "updated"', "workbenchRecentIssueRows(matching, 3)", "issue.statusValue === status"]), "P2-1 最近 ISSUE 排序或显式对象打开契约未固化", issues);
  assert(includesAll(maturitySource, ["function dashboardSnapshot(limit = 3)", "statisticsReadyForDisplay(detail)", "resultReadyCount", "resultReady", "ensureDashboardData()", "loadPromise"]), "P2-1 成熟度最近项目摘要未复用真实项目与正式统计口径", issues);
  assert(includesAll(cssSource, ["width: min(100%, 1560px)", "dashboard-stat-mosaic-secondary", "dashboard-navigation-stats", "dashboard-summary-line", "dashboard-status-groups", "dashboard-recent-row", "dashboard-knowledge-panel", "dashboard-recent-empty", "grid-template-columns: repeat(6, minmax(0, 1fr))", "tone-gold", "tone-green", "tone-purple", "var(--shell-paper)", "var(--shell-shadow)"]), "共享面板、紧凑单排核心统计或次级统计样式不完整", issues);
  assert(!/\.dashboard-knowledge-stat\[data-dashboard-stat=[^}]+grid-(?:column|row):\s*span/s.test(cssSource), "P2-1 核心统计仍存在跨列或跨行布局，无法保持宽屏单排", issues);
  assert(!cssSource.includes("dashboard-workbench-overview"), "P2-1 混合工作进度样式仍残留", issues);

  assert(includesAll(appSource, ["prepareReturn", "revealHit", "renderToolbar", "DirectoryWorkspace"]) &&
    includesAll(directorySource, ["directMatch", "data-r4-index", "aria-selected", "r4-scroll"]),
    "P2-2 分层目录未接入查找、选择与返回", issues);
  assert(excludesAll(directorySource, ["locate-recent", "定位最近", "data-capability-directory-action"]),
    "P2-2 保留了过期的定位或展开按钮", issues);
  assert(config.p2_2.technicalServices?.initial === "first-group-only", "缺少技术服务首次展开规则", issues);
  checkServiceGroups(appShellSource, serviceSource, issues);
  assert(!moduleSource.includes("hasSelected(") && includesAll(moduleSource, ["const categoryExpanded = expandAll", "const systemExpanded = expandAll"]), "P2-2 安全技术模块未默认收起", issues);
  assert(!functionSource.includes("hasSelected(") && includesAll(functionSource, ["const layerExpanded = expandAll", "const groupExpanded = expandAll"]), "P2-2 工作职能未默认收起", issues);
  assert(!roleSource.includes("hasSelected(") && roleSource.includes("const expanded = expandAll"), "P2-2 岗位 / 职能参考未默认收起", issues);
  assert(standardSource.includes("const expanded = expandAll"), "P2-2 标准框架未默认收起", issues);
  assert(includesAll(cssSource, [":has(.capability-directory-maintenance-table)", "grid-template-rows: auto minmax(0, 1fr) auto", ".capability-directory-toolbar", "position: static", "justify-content: flex-end"]), "P2-2 能力目录工具栏布局未收敛", issues);
  assert(!/\.capability-directory-toolbar\s*\{[^}]*\b(?:padding|border|background|min-height)\s*:/s.test(cssSource), "P2-2 工具栏外框或占位样式仍残留", issues);

  assert(includesAll(guideSource, ["P2-3 V2: larger reading canvas", ".main { max-width: 1120px", "body { font-size: 17px", ".hero { height: 194px", ".section h2 { margin-bottom: 14px; font-size: 30px"]), "P2-3 阅读列、字号或封面密度未落地", issues);
  assert(appSource.includes("density=p2-3-guide-density-20260716-2"), "P2-3 指南 iframe 缓存版本未更新", issues);
  assert(includesAll(cssSource, ["grid-template-columns: 244px minmax(0, 1fr)", "min-height: 44px", "font-size: 14px"]), "P2-3 指南目录宽度或可读性未放大", issues);
  const assets = ["app.js", "components/AppShell.js", "components/CapabilityDirectoryMaintenanceTable.js",
    "components/P2ProductWorkspace.js", "components/MaturityAssessmentWorkbench.js", "p2-product-workspace.css",
    "native-orbit.js", "native-workspace.css", "native-inspection.css", "native-assessment.css",
    "native-directory.css", "native-tables.css", "native-catalog.css", "native-groups.css", "native-reference.css",
    "native-lifecycle.css", "native-environment.css", "native-objects.css", "native-network.css",
    "components/DirectoryWorkspace.js", "components/DirectoryTables.js", "components/DirectoryGroups.js", "components/ReferenceTables.js"];
  const indexed = assets.map((asset) => frontendIndexAsset(indexSource, asset));

  const forbiddenFields = ["raw_value", "source_file", "import_id", "source_id", "source_ref", "source_label", "generated_at", "metadata", "intermediate"];
  assert(excludesAll(`${workspaceSource}\n${directoryRenderSource}`, forbiddenFields), "P2 主展示区泄露非业务字段", issues);

  const baseUrl = argValue("--url");
  if (baseUrl) {
    try {
      const liveIndex = await fetchText(baseUrl, "index.html");
      const paths = assets.map((path) => frontendIndexAsset(liveIndex, path));
      assert(paths.every((path, i) => path === indexed[i]), "当前网页的工作台资源版本不匹配", issues);
      const [liveAssets, liveGuide, liveSummary] = await Promise.all([
        Promise.all(paths.map((path) => fetchText(baseUrl, path))),
        fetchText(baseUrl, "assets/guides/maturity-model-usage.html?embed=1&density=p2-3-guide-density-20260716-2"),
        fetchJson(baseUrl, "api/v1/dashboard/knowledge-summary"),
      ]);
      const [liveApp, liveAppShell, liveDirectory, liveWorkspace, liveMaturity, liveCss] = liveAssets;
      const summary = liveSummary?.data || liveSummary;
      for (const [i, asset] of assets.entries()) {
        assert(liveAssets[i] === read(`frontend/capability-browser/${asset}`), `网页资源与工作区不一致，${asset}`, issues);
      }
      assert(liveApp.includes("dashboardKnowledgeSummary") && liveApp.includes("loadDashboardProjects()") && liveApp.includes("dashboardSnapshot?.(3)") && liveApp.includes("p2-3-guide-density-20260716-2") && !liveApp.includes("capabilityDirectoryRecent"), "5173 app 未接入 P2 V7", issues);
      assert(liveAppShell.includes('title: "工作概览"') && liveAppShell.includes("shellResume") && liveAppShell.includes("shellHistoryBack") && liveAppShell.includes("hideTypeLabel: true"), "5173 AppShell 未加载全局导航标题契约", issues);
      assert(includesAll(liveDirectory, ["renderToolbar", "revealHit", "prepareReturn"]), "网页缺少目录控制或定位入口", issues);
      assert(liveWorkspace.includes("recentIssues.slice(0, 3)") && liveWorkspace.includes("projects.slice(0, 3)") && liveWorkspace.includes("Issue 办理") && !liveWorkspace.includes("dashboard-workbench-overview") && liveWorkspace.includes("dashboard-status-groups") && liveWorkspace.includes("dashboard-order") && liveWorkspace.includes("知识目录") && liveWorkspace.includes("全局导航数据") && liveWorkspace.includes("快速开始") && !liveWorkspace.includes("知识库与指南说明") && liveWorkspace.includes("复制本机 HTTP 地址") && !liveWorkspace.includes("生成本机安全连接证书") && liveWorkspace.includes("dashboard-stat-mosaic-secondary"), "5173 首页缺少系统统计、待办工作、快速开始或本机连接步骤", issues);
      assert(liveMaturity.includes("function dashboardSnapshot(limit = 3)") && liveMaturity.includes("statisticsReadyForDisplay(detail)") && liveMaturity.includes("resultReadyCount"), "5173 成熟度项目摘要不是正式统计口径", issues);
      assert(!liveCss.includes("dashboard-workbench-overview") && liveCss.includes("dashboard-status-groups") && liveCss.includes("dashboard-order") && liveCss.includes("dashboard-domains") && liveCss.includes("dashboard-stat-mosaic-secondary") && liveCss.includes("dashboard-navigation-stats") && liveCss.includes("dashboard-p2-action-grid") && liveCss.includes("grid-template-columns: repeat(6, minmax(0, 1fr))") && liveCss.includes("@media (max-width: 720px)") && liveCss.includes("grid-template-rows: auto minmax(0, 1fr) auto") && liveCss.includes("justify-content: flex-end"), "5173 CSS 不是 P2 V9 或缺少紧凑统计 / 行动区样式", issues);
      assert(liveGuide.includes("P2-3 V2: larger reading canvas") && liveGuide.includes("max-width: 1120px"), "5173 指南不是 P2-3 V2", issues);
      assert(summary?.data_state === "ready", "5173 轻量统计接口未就绪", issues);
      assert(summary?.environment?.information_environments === 10 && summary?.environment?.environment_segment_types === 16 && summary?.environment?.information_objects === 51 && summary?.environment?.scope_types === 6, "5173 环境 / 子类 / 对象 / 作用域统计不符合权威投影", issues);
      assert(summary?.catalog?.environment_master_records === 77 && summary?.catalog?.application_system_types === 3 && summary?.catalog?.application_components === 13 && summary?.catalog?.work_functions === 86 && summary?.catalog?.standard_frameworks === 7, "5173 全局导航目录统计未覆盖环境主数据、应用系统、职能或标准", issues);
      assert(summary?.lifecycles?.lc_ap_stages === 8 && summary?.lifecycles?.lc_dt_stages === 7, "5173 生命周期阶段统计不符合权威投影", issues);
      assert(summary?.content?.html_documents === 3 && summary?.content?.slide_decks === 3 && summary?.content?.diagram_views === 1 && summary?.content?.guide_pages === 2, "5173 指南与内容统计不符合权威投影", issues);
    } catch (error) {
      issues.push(`5173 P2 V8 运行态核对失败：${error.message}`);
    }
  }

  console.log(`contract=${config.version}`);
  console.log(`routes_checked=${config.routes.length}`);
  console.log(`knowledge_statistics_checked=${config.p2_1.statistics.length}`);
  console.log(`expansion_families_checked=${config.p2_2.families.length}`);
  if (issues.length) {
    console.error("result=fail");
    issues.forEach((issue) => console.error(`issue=${issue}`));
    process.exit(1);
  }
  console.log("result=pass");
}

main();
