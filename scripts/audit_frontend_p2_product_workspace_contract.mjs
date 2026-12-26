#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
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

function capabilityDirectoryActions(source) {
  return [...source.matchAll(/data-capability-directory-action="([^"]+)"/g)].map((match) => match[1]);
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
  const directoryActions = capabilityDirectoryActions(directoryRenderSource);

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
  assert(workspaceSource.includes('${workbench}${knowledge}${renderUsageGuide(usageGuideGroups().operational)}'), "首页应依次呈现工作区、目录与快速开始", issues);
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

  assert(includesAll(directoryRenderSource, ['revealSelection = false', 'data-capability-directory-action="expand-all"', 'data-capability-directory-action="collapse-l0"']), "P2-2 能力目录默认收起或操作不完整", issues);
  assert(JSON.stringify(directoryActions) === JSON.stringify(["expand-all", "collapse-l0"]), `P2-2 能力目录工具栏必须且只能保留两个动作，实际为 ${directoryActions.join(",") || "空"}`, issues);
  assert(excludesAll(`${directorySource}\n${appSource}`, ["locate-recent", "capabilityDirectoryRecent", "rememberCapabilityDirectorySelection", "locateRecentCapabilityDirectorySelection", "定位最近", "目录层级", "默认全部收起"]), "P2-2 工具栏说明、最近定位控件或无用状态仍残留", issues);
  assert(includesAll(directorySource, ["hasSearchMatchBelowCapability", "hasSearchMatchBelowDomain", "hasSearchMatchBelowCategory"]), "P2-2 能力目录搜索祖先路径契约未固化", issues);
  assert(!directorySource.includes("Boolean(utils.text(search).trim())"), "P2-2 能力搜索仍触发全目录展开", issues);
  assert(includesAll(serviceSource, ['technical-service-maintenance-table:v5', "const expanded = expandAll || expandedGroups.has(id)"]), "P2-2 安全技术服务未默认收起", issues);
  assert(!serviceSource.includes("!hasSavedExpandedGroups") && !serviceSource.includes("groupHasSelectedService"), "P2-2 安全技术服务仍由旧状态或选中项自动展开", issues);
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
    "components/P2ProductWorkspace.js", "components/MaturityAssessmentWorkbench.js", "p2-product-workspace.css"];
  const indexed = assets.map((asset) => frontendIndexAsset(indexSource, asset));

  const forbiddenFields = ["raw_value", "source_file", "import_id", "source_id", "source_ref", "source_label", "generated_at", "metadata", "intermediate"];
  assert(excludesAll(`${workspaceSource}\n${directoryRenderSource}`, forbiddenFields), "P2 主展示区泄露非业务字段", issues);

  const baseUrl = argValue("--url");
  if (baseUrl) {
    try {
      const liveIndex = await fetchText(baseUrl, "index.html");
      const paths = assets.map((path) => frontendIndexAsset(liveIndex, path));
      assert(paths.every((path, i) => path === indexed[i]), "当前网页的工作台资源版本不匹配", issues);
      const [liveApp, liveAppShell, liveDirectory, liveWorkspace, liveMaturity, liveCss, liveGuide, liveSummary] = await Promise.all([
        ...paths.map((path) => fetchText(baseUrl, path)),
        fetchText(baseUrl, "assets/guides/maturity-model-usage.html?embed=1&density=p2-3-guide-density-20260716-2"),
        fetchJson(baseUrl, "api/v1/dashboard/knowledge-summary"),
      ]);
      const summary = liveSummary?.data || liveSummary;
      assert(liveApp === appSource && liveWorkspace === workspaceSource && liveCss === cssSource, "网页没有加载本次验收的首页代码", issues);
      assert(liveApp.includes("dashboardKnowledgeSummary") && liveApp.includes("loadDashboardProjects()") && liveApp.includes("dashboardSnapshot?.(3)") && liveApp.includes("p2-3-guide-density-20260716-2") && !liveApp.includes("capabilityDirectoryRecent"), "5173 app 未接入 P2 V7", issues);
      assert(liveAppShell.includes('title: "工作概览"') && liveAppShell.includes("shellResume") && liveAppShell.includes("shellHistoryBack") && liveAppShell.includes("hideTypeLabel: true"), "5173 AppShell 未加载全局导航标题契约", issues);
      assert(JSON.stringify(capabilityDirectoryActions(liveDirectory)) === JSON.stringify(["expand-all", "collapse-l0"]) && excludesAll(liveDirectory, ["定位最近", "目录层级", "默认全部收起"]), "5173 能力目录工具栏不是无外框双动作", issues);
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
  console.log(`collapsed_families_checked=${config.p2_2.families.length}`);
  if (issues.length) {
    console.error("result=fail");
    issues.forEach((issue) => console.error(`issue=${issue}`));
    process.exit(1);
  }
  console.log("result=pass");
}

main();
