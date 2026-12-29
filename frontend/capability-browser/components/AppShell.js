(function () {
  const components = (window.sapdComponents = window.sapdComponents || {});
  const display = window.sapdDisplay || {};

  const DIRECTORY_PANE_METRICS = Object.freeze({
    defaultWidth: 276,
    minWidth: 260,
    maxWidth: 520,
    handleWidth: 6,
  });

  const text = (value) => (value == null ? "" : String(value));
  const escapeHtml = (value) =>
    text(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");

  components.utils = {
    escapeHtml,
    text,
    list: (value) => (Array.isArray(value) ? value : []),
    titleOf(value, fallback = "未命名") {
      if (!value) return fallback;
      if (typeof value === "object") return text(value.title || value.name || value.code || value.id || fallback);
      return text(value);
    },
    codeTitleOf(value, fallback = "未命名") {
      if (!value || typeof value !== "object") return this.titleOf(value, fallback);
      const code = text(value.code || "").trim();
      const title = this.titleOf(value, fallback);
      return [code, title].filter(Boolean).join(" ");
    },
  };

  const NAV_MANIFEST = {
    version: "v1",
    appName: "SAPD Wiki",
    navigation: [
      { id: "global-navigation", label: "工作概览", route: "/", type: "application-shell", children: [] },
      {
        id: "workbench",
        label: "工作台",
        route: "/workbench",
        type: "workbench-module",
        children: [
          {
            id: "workbench-maturity",
            label: "成熟度评估",
            route: "/workbench/maturity",
            type: "workbench-page",
            children: [
              { id: "workbench-maturity-project", label: "网络安全成熟度评估", route: "/workbench/maturity/demo-project-001", type: "workbench-page", children: [] },
            ],
          },
          { id: "workbench-issues", label: "ISSUE清单", route: "/workbench/annotations", type: "workbench-page", children: [] },
        ],
      },
      {
        id: "guides",
        label: "安全指南",
        route: "/guides",
        type: "document-hub",
        children: [
          { id: "security-architecture-design", label: "安全技术架构设计方法", route: "/guides/security-architecture-design", type: "document-page", children: [] },
          { id: "security-architecture-modeling-language", label: "安全架构建模语言", route: "/guides/security-architecture-modeling-language", type: "document-page", children: [] },
          { id: "data-security-design", label: "数据安全设计方法", route: "/guides/data-security-design", type: "document-page", children: [] },
          { id: "light-planning", label: "轻规划", route: "/guides/light-planning", type: "document-page", children: [] },
          { id: "security-governance-model", label: "安全管控模式设计方法", route: "/guides/security-governance-model", type: "placeholder-page", children: [] },
          { id: "maturity-model-usage", label: "成熟度模型使用指南", route: "/guides/maturity-model-usage", type: "document-page", children: [] },
          { id: "other-guides", label: "其他指南", route: "/guides/others", type: "placeholder-page", children: [] },
        ],
      },
      { id: "capability-mapping", label: "安全能力映射", route: "/capability-mapping", type: "capability-mapping-workbench", children: [] },
      { id: "environment-mapping", label: "信息化环境安全能力映射", route: "/environment-mapping", type: "environment-mapping-workbench", children: [] },
      { id: "development-security", label: "LC-AP 安全开发生命周期", route: "/development-security", type: "domain-module", children: [] },
      { id: "data-security", label: "LC-DT 数据生命周期安全", route: "/data-security", type: "domain-module", children: [] },
      {
        id: "knowledge",
        label: "知识库字典",
        route: "/knowledge",
        type: "knowledge-directory",
        children: [
          { id: "security-capabilities", label: "安全能力清单", route: "/knowledge/capabilities", type: "knowledge-directory", children: [] },
          { id: "security-scopes", label: "安全能力作用域目录", route: "/knowledge/scopes", type: "knowledge-directory", children: [] },
          { id: "environment-objects", label: "信息化环境-对象目录", route: "/knowledge/environment-objects", type: "knowledge-directory", children: [] },
          { id: "technical-services", label: "安全技术服务清单", route: "/knowledge/technical-services", type: "knowledge-directory", children: [] },
          { id: "technical-knowledge", label: "安全技术模块/措施清单", route: "/knowledge/technical", type: "knowledge-directory", children: [] },
          { id: "management-workflows", label: "安全管理工作/流程清单", route: "/knowledge/management-workflows", type: "knowledge-directory", children: [] },
          { id: "application-systems", label: "应用系统目录", route: "/knowledge/application-systems", type: "knowledge-directory", children: [] },
          {
            id: "security-functions",
            label: "安全职能清单",
            route: "/knowledge/functions",
            type: "knowledge-directory",
            children: [],
          },
          { id: "hype-cycle", label: "Hype Cycle", route: "/knowledge/hype-cycle", type: "placeholder-page", children: [] },
          { id: "other-knowledge", label: "其他知识目录", route: "/knowledge/others", type: "placeholder-page", children: [] },
        ],
      },
      {
        id: "standards",
        label: "安全标准 / 框架",
        route: "/standards",
        type: "standard-framework-directory",
        children: [
          { id: "mlps-level-3", label: "GB/T 22239-2019 网络安全等级保护基本要求 第三级", route: "/standards/mlps-level-3", type: "standard-framework-page", children: [] },
          { id: "nist-csf-2", label: "NIST Cybersecurity Framework 2.0", route: "/standards/nist-csf-2", type: "standard-framework-page", children: [] },
          { id: "iso-27001-2022", label: "ISO/IEC 27001:2022", route: "/standards/iso-27001-2022", type: "standard-framework-page", children: [] },
          { id: "dsp-level-2", label: "DSP Secure Controls Framework (SCF) - 2026", route: "/standards/dsp-level-2", type: "standard-framework-page", children: [] },
          { id: "cis-csc-v8", label: "CIS Controls v8.1.2", route: "/standards/cis-csc-v8", type: "standard-framework-page", children: [] },
          { id: "crf", label: "CRF Safeguards Core Edition v2026", route: "/standards/crf", type: "standard-framework-page", children: [] },
          { id: "nist-800-53-rev5", label: "NIST SP 800-53 Rev.5", route: "/standards/nist-800-53-rev5", type: "standard-framework-page", children: [] },
          { id: "workforce-reference-standards", label: "人力资源 Workforce 参考标准", route: "/standards/workforce-reference", type: "standard-framework-page", children: [] },
          { id: "other-standards", label: "其他标准 / 框架", route: "/standards/others", type: "placeholder-page", children: [] },
        ],
      },
    ],
  };

  const SETTINGS_UTILITY_ITEM = {
    id: "system-settings",
    label: "系统设置",
    route: "/settings",
    type: "system-settings",
    children: [
      { id: "system-settings-main", label: "系统设置", route: "/settings/system", type: "system-settings", children: [] },
      { id: "system-settings-ai-integration", label: "AI 功能集成", route: "/settings/ai-integration", type: "system-settings", children: [] },
      { id: "system-settings-privacy-audit", label: "隐私与审计", route: "/settings/privacy-audit", type: "system-settings", children: [] },
    ],
  };

  const SIDEBAR_STATE_KEY = "sapd.appShell.sidebarCollapsed";
  const SHELL_AUXILIARY_EVENT = "sapd:shell-auxiliary-dismiss";
  const auxiliaryReturnFocus = new WeakMap();
  let lastMcpStatusSnapshot = null;
  let lastMcpStatusOptions = {};

  const ROUTE_TARGETS = {
    "/": { view: "overview" },
    "/search": { view: "search" },
    "/settings": { view: "settings", settingsPage: "system", canonicalRoute: "/settings/system" },
    "/settings/system": { view: "settings", settingsPage: "system" },
    "/settings/basic": { view: "settings", settingsPage: "system", canonicalRoute: "/settings/system" },
    "/settings/ai-integration": { view: "settings", settingsPage: "ai-integration" },
    "/settings/privacy-audit": { view: "settings", settingsPage: "privacy-audit" },
    "/workbench": { view: "workbench" },
    "/workbench/annotations": { view: "workbench" },
    "/workbench/maturity": { view: "workbench" },
    "/workbench/maturity/demo-project-001": { view: "workbench" },
    "/guides": { view: "content", contentPage: "html" },
    "/guides/security-architecture-design": { view: "content", contentPage: "html" },
    "/guides/security-architecture-modeling-language": { view: "content", contentPage: "html" },
    "/guides/data-security-design": { view: "content", contentPage: "html" },
    "/guides/light-planning": { view: "content", contentPage: "html" },
    "/guides/security-governance-model": { view: "placeholder", placeholder: true },
    "/guides/maturity-model-usage": { view: "content", contentPage: "html" },
    "/guides/others": { view: "placeholder", placeholder: true },
    "/capability-mapping": { view: "capabilities" },
    "/security-operations": { view: "placeholder", placeholder: true, canonicalRoute: "/security-operations" },
    "/guides/security-operations": { view: "placeholder", placeholder: true, canonicalRoute: "/guides/security-operations" },
    "/environment-mapping": { view: "environment" },
    "/development-security": { view: "dev-lifecycle" },
    "/data-security": { view: "data-lifecycle" },
    "/sapd-maturity-assessment": { view: "workbench", canonicalRoute: "/workbench/maturity" },
    "/knowledge": { view: "maintenance", maintenancePage: "scopes" },
    "/knowledge/capabilities": { view: "maintenance", maintenancePage: "capability-directory" },
    "/knowledge/scopes": { view: "maintenance", maintenancePage: "scopes" },
    "/knowledge/environment-objects": { view: "maintenance", maintenancePage: "environment-objects" },
    "/knowledge/technical-services": { view: "maintenance", maintenancePage: "services" },
    "/knowledge/technical": { view: "maintenance", maintenancePage: "modules" },
    "/knowledge/technical-modules": { view: "maintenance", maintenancePage: "modules", canonicalRoute: "/knowledge/technical" },
    "/knowledge/technical-measures": { view: "maintenance", maintenancePage: "measures", canonicalRoute: "/knowledge/technical" },
    "/knowledge/management-workflows": { view: "maintenance", maintenancePage: "security-works" },
    "/knowledge/work-items": { view: "maintenance", maintenancePage: "security-works", canonicalRoute: "/knowledge/management-workflows" },
    "/knowledge/processes": { view: "maintenance", maintenancePage: "processes", canonicalRoute: "/knowledge/management-workflows" },
    "/knowledge/application-systems": { view: "maintenance", maintenancePage: "application-systems" },
    "/knowledge/functions": { view: "maintenance", maintenancePage: "work-functions" },
    "/knowledge/gbt-42446": { view: "maintenance", maintenancePage: "standards", standardFramework: "workforce-reference-standards", standardTableId: "gbt-42446-task-definitions", canonicalRoute: "/standards/workforce-reference" },
    "/knowledge/role-references": { view: "maintenance", maintenancePage: "standards", standardFramework: "workforce-reference-standards", standardTableId: "gartner-work-roles", canonicalRoute: "/standards/workforce-reference" },
    "/knowledge/hype-cycle": { view: "placeholder", placeholder: true },
    "/knowledge/others": { view: "placeholder", placeholder: true },
    "/standards": { view: "maintenance", maintenancePage: "standards", standardFramework: "mlps-level-3" },
    "/standards/mlps-level-3": { view: "maintenance", maintenancePage: "standards", standardFramework: "mlps-level-3" },
    "/standards/nist-csf-2": { view: "maintenance", maintenancePage: "standards", standardFramework: "nist-csf-2" },
    "/standards/iso-27001-2022": { view: "maintenance", maintenancePage: "standards", standardFramework: "iso-27001-2022" },
    "/standards/dsp-level-2": { view: "maintenance", maintenancePage: "standards", standardFramework: "dsp-level-2" },
    "/standards/cis-csc-v8": { view: "maintenance", maintenancePage: "standards", standardFramework: "cis-csc-v8" },
    "/standards/crf": { view: "maintenance", maintenancePage: "standards", standardFramework: "crf" },
    "/standards/nist-800-53-rev5": { view: "maintenance", maintenancePage: "standards", standardFramework: "nist-800-53-rev5" },
    "/standards/workforce-reference": { view: "maintenance", maintenancePage: "standards", standardFramework: "workforce-reference-standards" },
    "/standards/others": { view: "placeholder", placeholder: true },
  };

  const VIEW_ROUTES = {
    overview: "/",
    search: "/search",
    settings: "/settings/system",
    capabilities: "/capability-mapping",
    environment: "/environment-mapping",
    "dev-lifecycle": "/development-security",
    "data-lifecycle": "/data-security",
    workbench: "/workbench",
    content: "/guides",
    maintenance: "/knowledge/scopes",
  };

  const MAINTENANCE_ROUTES = {
    "capability-directory": "/knowledge/capabilities",
    scopes: "/knowledge/scopes",
    "environment-objects": "/knowledge/environment-objects",
    services: "/knowledge/technical-services",
    modules: "/knowledge/technical",
    measures: "/knowledge/technical",
    "security-works": "/knowledge/management-workflows",
    processes: "/knowledge/management-workflows",
    "application-systems": "/knowledge/application-systems",
    "work-functions": "/knowledge/functions",
    "lcap-references": "/development-security",
    references: "/knowledge/functions",
  };

  const CONTENT_ROUTES = {
    html: "/guides",
    drawio: "/guides/others",
    ppt: "/guides/others",
  };

  function normalizeRoute(route) {
    const value = text(route).trim();
    if (!value) return "/";
    const withoutHash = value.startsWith("#") ? value.slice(1) : value;
    const withoutQuery = withoutHash.split("?")[0];
    const normalized = withoutQuery.startsWith("/") ? withoutQuery : `/${withoutQuery}`;
    return normalized.replace(/\/+$/, "") || "/";
  }

  const PAGE_DESCRIPTIONS = {
    "/": "查看当前已导入安全能力、信息化环境、生命周期和知识维护数据的关系覆盖状态。",
    "/search": "跨安全能力、信息化环境、生命周期、知识库和标准 / 框架检索知识对象，并进入目标页面定位。",
    "/settings/system": "管理当前版本、App 保存位置、文件上传路径和文件下载路径。",
    "/settings/ai-integration": "管理本地 MCP 服务、固定连接地址和只读工具状态。",
    "/settings/privacy-audit": "查看客户端连接记录、工具调用元数据和本机隐私边界。",
    "/workbench": "集中进入 Issue 处理和成熟度评估工作流。",
    "/workbench/annotations": "筛选和办理 Issue，回到原对象核对依据。",
    "/workbench/maturity": "管理成熟度评估项目、模板、评分、结果和报告快照。",
    "/workbench/maturity/demo-project-001": "管理成熟度评估项目、模板、评分、结果和报告快照。",
    "/guides": "按方法阅读章节，或定位到具体图页。",
    "/guides/security-architecture-modeling-language": "安全架构设计元素图例，安全架构中的各种元素都需要映射到 ArchiMate 的元素。",
    "/guides/data-security-design": "以本地幻灯片形式浏览数据安全设计方法，后续可扩展为数据安全设计指南目录。",
    "/guides/light-planning": "以本地幻灯片形式浏览轻规划设计报告模版，后续可扩展为轻规划设计指南目录。",
    "/guides/maturity-model-usage": "说明成熟度模型的方法论、等级含义、评估工具、四要素评分、证据采集和报告使用。",
    "/capability-mapping": "从安全能力和关注点出发，核对技术视角、管理视角和标准 / 框架映射。",
    "/security-operations": "安全运行页面已移入独立审阅 Demo；主版本暂不提供该模块运行时入口。",
    "/guides/security-operations": "安全运行页面已移入独立审阅 Demo；主版本暂不提供该模块运行时入口。",
    "/environment-mapping": "从信息化环境和对象出发，核对对象、作用域、服务、模块、措施和能力关联。",
    "/development-security": "按阶段核对开发活动、安全活动与控制要求。",
    "/data-security": "从数据处理场景核对安全策略和技术支撑。",
    "/knowledge": "从对象定义进入适用范围和关联依据。",
    "/knowledge/capabilities": "安全能力清单按 L0 能力分类、L1 能力域、L2 安全能力逐层归纳展开，并展示安全关注点表格。",
    "/knowledge/environment-objects": "按信息化环境、环境子类和信息化对象三级结构维护环境对象字典，并与信息化环境安全能力映射共用权威数据。",
    "/knowledge/technical-services": "查看安全技术服务的适用范围、关联能力与技术模块或措施。",
    "/knowledge/technical": "安全系统（为解决某一场景 / 领域的安全问题，由多个安全模块组成、协同运行的实体）；安全技术模块（实现一个或多个安全能力的安全技术逻辑实体，可以独立部署运行，通常代表一类安全产品）。",
    "/knowledge/management-workflows": "用页签集中维护安全工作清单和安全职能流程清单。",
    "/knowledge/application-systems": "来自 LC-AP 应用安全开发生命周期元素目录，按应用系统、定义和应用组件归纳展开。",
    "/knowledge/functions": "集中维护安全工作职能清单；GB/T 与 Gartner 人力资源参考已迁移到安全标准 / 框架模块。",
    "/standards": "选择框架和版本，查看控制表及关联关系。",
    "/standards/workforce-reference": "集中查看 GB/T 42446-2023 工作任务定义、工作类别分类和 Gartner 工作岗位参考。",
  };

  const PAGE_HEADER_OVERRIDES = {
    "/": {
      title: "工作概览",
      description: "",
      hideTypeLabel: true,
    },
    "/settings/system": {
      title: "系统设置",
      description: PAGE_DESCRIPTIONS["/settings/system"],
      hideTypeLabel: true,
    },
    "/settings/ai-integration": {
      title: "系统设置",
      description: PAGE_DESCRIPTIONS["/settings/ai-integration"],
      hideTypeLabel: true,
    },
    "/settings/privacy-audit": {
      title: "系统设置",
      description: PAGE_DESCRIPTIONS["/settings/privacy-audit"],
      hideTypeLabel: true,
    },
  };

  const GUIDE_DOWNLOADS = {
    "/guides/maturity-model-usage": {
      href: "./assets/guides/maturity-model-usage.html",
      filename: "SAPD-成熟度模型使用指南-v1.6.html",
      label: "下载指南",
    },
  };

  const TYPE_LABELS = {
    "application-shell": "应用壳",
    "search-page": "检索页",
    "system-settings": "系统设置",
    "workbench-module": "工作台",
    "workbench-page": "工作台页面",
    "document-hub": "文档集合",
    "document-page": "文档页",
    "capability-mapping-workbench": "能力工作台",
    "business-workspace": "业务知识工作台",
    "business-workspace-page": "业务知识页",
    "environment-mapping-workbench": "环境工作台",
    "domain-module": "专题模块",
    "knowledge-directory": "知识目录",
    "standard-framework-directory": "标准目录",
    "standard-framework-page": "标准页",
    "placeholder-page": "预留页",
  };

  const NAV_SYMBOLS = {
    "global-navigation": "home", workbench: "brief", guides: "book",
    "capability-mapping": "layers", "environment-mapping": "env",
    "development-security": "dev", "data-security": "db",
    knowledge: "dict", standards: "shield", "system-settings": "settings",
  };
  const NAV_SHORT = {
    "environment-mapping": "环境安全能力映射",
    "development-security": "安全开发生命周期", "data-security": "数据生命周期安全",
  };
  const icon = (name, size) => components.shellIcon?.(name, size) || "";
  function glyph(name, size = 18) {
    return `<i class="shell-glyph glyph-${escapeHtml(name)}" aria-hidden="true">${icon(`${name}Fill`, size) || icon(name, size)}</i>`;
  }

  function allNavItems(items = NAV_MANIFEST.navigation, parent = null) {
    return components.utils.list(items).flatMap((item) => [{ ...item, parent }, ...allNavItems(item.children, item)]);
  }

  function utilityItems() {
    return [{ ...SETTINGS_UTILITY_ITEM, parent: null }, ...allNavItems(SETTINGS_UTILITY_ITEM.children, SETTINGS_UTILITY_ITEM)];
  }

  function manifestRouteFor(route) {
    const normalized = normalizeRoute(route);
    if (normalized.startsWith("/workbench/maturity/")) return "/workbench/maturity";
    return ROUTE_TARGETS[normalized]?.canonicalRoute || normalized;
  }

  function findNavItem(route) {
    const manifestRoute = manifestRouteFor(route);
    return utilityItems().find((item) => item.route === manifestRoute)
      || allNavItems().find((item) => item.route === manifestRoute)
      || NAV_MANIFEST.navigation[0];
  }

  function parentForRoute(route) {
    const manifestRoute = manifestRouteFor(route);
    if (components.utils.list(SETTINGS_UTILITY_ITEM.children).some((child) => child.route === manifestRoute)) return SETTINGS_UTILITY_ITEM;
    return allNavItems().find((item) => components.utils.list(item.children).some((child) => child.route === manifestRoute)) || null;
  }

  // The bar survives page-header replacements. Keep a focused button in place
  // when an asynchronous refresh has not changed its destination.
  const returnMarkup = new WeakMap();
  function setShellReturn(context) {
    const holder = document.getElementById("shellReturn");
    if (!holder) return;
    const history = document.getElementById("shellHistoryBack");
    const route = context?.route;
    const action = context?.focus ? "data-return-to-focus" : `data-app-route="${escapeHtml(route)}"`;
    const title = escapeHtml(context?.title);
    const classes = context?.maturity ? "shell-back-button maturity-v39-shell-back" : "shell-back-button";
    const markup = context
      ? `<button class="${classes}" type="button" ${action} aria-label="${title}" title="${title}">${icon("left", 14)}<span>${escapeHtml(context.label)}</span></button>`
      : "";
    if (returnMarkup.get(holder) !== markup) {
      holder.innerHTML = markup;
      returnMarkup.set(holder, markup);
    }
    holder.hidden = !context;
    if (history) history.hidden = Boolean(context);
  }

  function getRouteTarget(route) {
    const normalized = normalizeRoute(route);
    if (ROUTE_TARGETS[normalized]) {
      const target = ROUTE_TARGETS[normalized];
      return { ...target, route: target.canonicalRoute || normalized };
    }

    if (normalized.startsWith("/search")) return { view: "search", route: "/search", canonicalRoute: "/search" };
    if (normalized.startsWith("/standards/")) {
      return {
        view: "maintenance",
        maintenancePage: "standards",
        standardFramework: normalized.slice("/standards/".length),
        route: normalized,
        canonicalRoute: normalized,
        targetMissing: true,
      };
    }
    if (normalized.startsWith("/guides/")) {
      return { view: "content", contentPage: "html", route: normalized, canonicalRoute: normalized, targetMissing: true };
    }
    if (normalized.startsWith("/settings")) {
      const route = normalized === "/settings" || normalized === "/settings/basic" ? "/settings/system" : normalized;
      return { view: "settings", route, canonicalRoute: route };
    }

    if (normalized === "/workbench") return { view: "workbench", route: "/workbench", canonicalRoute: "/workbench" };

    if (normalized.startsWith("/workbench/annotations")) {
      return { view: "workbench", route: "/workbench/annotations", canonicalRoute: "/workbench/annotations" };
    }

    if (normalized.startsWith("/workbench/maturity")) {
      return { view: "workbench", route: normalized, canonicalRoute: normalized };
    }

    if (normalized.startsWith("/workbench")) return { view: "workbench", route: "/workbench", canonicalRoute: "/workbench" };

    if (normalized.startsWith("/security-operations/") || normalized === "/guides/security-operations") {
      return {
        view: "placeholder",
        placeholder: true,
        route: normalized,
        canonicalRoute: normalized,
      };
    }

    const target = ROUTE_TARGETS[normalized] || { view: "overview", route: "/" };
    return { ...target, route: target.canonicalRoute || target.route || "/" };
  }

  function routeForView({ view, activeMaintenancePage, activeReferenceTab, activeContentPage, activeStandardFramework } = {}) {
    if (view === "maintenance" && activeMaintenancePage === "standards") {
      if (activeStandardFramework === "workforce-reference-standards") return "/standards/workforce-reference";
      return `/standards/${activeStandardFramework || "mlps-level-3"}`;
    }
    if (view === "search") return VIEW_ROUTES.search;
    if (view === "maintenance") return MAINTENANCE_ROUTES[activeMaintenancePage] || VIEW_ROUTES.maintenance;
    if (view === "content") return CONTENT_ROUTES[activeContentPage] || VIEW_ROUTES.content;
    return VIEW_ROUTES[view] || "/";
  }

  function canRestoreMaintenanceTab(route, current, note, meta) {
    const section = meta.context[2];
    const shared = ["security-works", "processes", "modules", "measures"];
    if (!shared.includes(current) || !shared.includes(section) ||
        MAINTENANCE_ROUTES[current] !== route || MAINTENANCE_ROUTES[section] !== route) return false;
    if (!["field_value", "table_row"].includes(meta.objectType) || !meta.rowHash ||
        !/^t\d+r\d+c\d+v(?:\d+|cell)$/.test(meta.coordinate)) return false;
    return [meta.route, note.page_route].every(source => {
      const target = ROUTE_TARGETS[source];
      return target?.view === "maintenance" && (target.canonicalRoute || source) === route
        && (source === route || target.maintenancePage === section);
    });
  }

  function childRouteActive(parent, route) {
    return components.utils.list(parent.children).some((child) => child.route === route || childRouteActive(child, route));
  }

  function activeNavigationLabel(item, activeRoute) {
    const activeChild = components.utils.list(item.children).find((child) => child.route === activeRoute || childRouteActive(child, activeRoute));
    if (!activeChild) return item.label;
    return activeNavigationLabel(activeChild, activeRoute);
  }

  function renderGlobalSearch() {
    const command = /Mac|iPhone|iPad/.test(window.navigator?.platform || "") ? "⌘ K" : "Ctrl K";
    return `
      <div class="global-search" role="search" aria-label="全局搜索">
        ${icon("search")}
        <input id="searchInput" type="search" aria-label="全局搜索" aria-controls="globalSearchPanel" aria-keyshortcuts="Meta+k Control+k" placeholder="搜索能力、服务、标准或指南" autocomplete="off" data-search-history-kind="global" />
        <button id="globalSearchActionButton" class="global-search-shortcut" type="button" title="聚焦全局搜索 / 打开搜索结果" aria-label="聚焦全局搜索或打开搜索结果">${command}</button>
      </div>
    `;
  }

  function renderTopBar() {
    return `
      <button class="shell-tool" id="openNavigation" type="button" aria-expanded="false" aria-controls="mainNavigation" aria-label="打开导航">${icon("menu", 21)}</button>
      <button class="shell-wordmark shell-compact-brand" type="button" data-app-route="/" aria-label="SAPD Wiki 首页">
        <img src="./assets/sapd-app.png" alt="" width="32" height="32" /><b>SAPD Wiki</b>
      </button>
      <button class="shell-tool" id="shellHistoryBack" type="button" aria-label="返回上一页" title="返回上一页">${icon("left", 17)}</button>
      <div class="shell-return" id="shellReturn" hidden></div>
      ${renderGlobalSearch()}
      <span id="appLiveStatus" class="sapd-visually-hidden" role="status" aria-live="polite" aria-atomic="true"></span>
      <div id="localModeStatus" class="topbar-status" aria-label="本地运行状态"></div>
      <div class="topbar-actions" aria-label="全局操作">
        ${renderMcpStatusMonitor()}
        <span id="licenseStatusBadge" class="topbar-license-status" aria-live="polite">${renderLocalModeStatus()}</span>
      </div>
    `;
  }

  function readSidebarCollapsed() {
    try {
      return window.localStorage?.getItem(SIDEBAR_STATE_KEY) === "true";
    } catch (error) {
      return false;
    }
  }

  function writeSidebarCollapsed(collapsed) {
    try {
      window.localStorage?.setItem(SIDEBAR_STATE_KEY, collapsed ? "true" : "false");
    } catch (error) {
      // Local storage can be disabled in restricted browser modes.
    }
  }

  function applySidebarState(collapsed, { persist = true } = {}) {
    const app = document.getElementById("app");
    const sidebar = document.querySelector(".app-sidebar");
    const toggle = document.getElementById("globalSidebarToggle");
    app?.classList.toggle("sidebar-collapsed", collapsed);
    sidebar?.setAttribute("data-collapsed", collapsed ? "true" : "false");
    if (toggle) {
      toggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
      toggle.setAttribute("aria-label", collapsed ? "展开全局导航" : "收起全局导航");
      toggle.setAttribute("title", collapsed ? "展开全局导航" : "收起全局导航");
    }
    document.querySelectorAll(".secondary-navigation").forEach((nav) => {
      nav.setAttribute("aria-hidden", collapsed ? "true" : "false");
      nav.querySelectorAll("button").forEach((button) => {
        if (collapsed) button.setAttribute("tabindex", "-1");
        else button.removeAttribute("tabindex");
      });
    });
    if (persist) writeSidebarCollapsed(collapsed);
  }

  function renderNavigationItem(item, activeRoute) {
    const children = components.utils.list(item.children).filter((child) => child.type !== "placeholder-page");
    const active = item.route === activeRoute || childRouteActive(item, activeRoute);
    const code = { "development-security": "AP", "data-security": "DT" }[item.id];
    const button = `<button class="shell-nav-link" type="button" data-app-route="${escapeHtml(item.route)}" aria-label="${escapeHtml(item.label)}" title="${escapeHtml(item.label)}" ${item.route === activeRoute ? 'aria-current="page"' : ""}>
      ${glyph(NAV_SYMBOLS[item.id])}<span>${escapeHtml(NAV_SHORT[item.id] || item.label)}</span>${code ? `<em>${code}</em>` : ""}
    </button>`;
    if (!children.length) return `<div class="shell-nav-row">${button}</div>`;
    return `
      <details class="navigation-group" name="sapd-navigation" ${active ? "open" : ""} data-nav-id="${escapeHtml(item.id)}">
        <summary class="shell-nav-row">${button}<span class="shell-disclosure" aria-label="展开或收起${escapeHtml(item.label)}">${icon("right", 14)}</span></summary>
        <div class="secondary-navigation">
          ${children.map((child) => `<button class="shell-nav-child" type="button" data-app-route="${escapeHtml(child.route)}" ${child.route === activeRoute ? 'aria-current="page"' : ""}>${escapeHtml(child.label)}</button>`).join("")}
        </div>
      </details>
    `;
  }

  function renderSideNavigation(activeRoute = "/") {
    const row = (id) => renderNavigationItem(NAV_MANIFEST.navigation.find((item) => item.id === id), manifestRouteFor(activeRoute));
    return `
      <div class="shell-brand">
        <button class="shell-wordmark" type="button" data-app-route="/" aria-label="SAPD Wiki 首页">
          <img src="./assets/sapd-app.png" alt="" width="40" height="40" /><strong class="brand-title">SAPD Wiki</strong>
        </button>
        <button id="globalSidebarToggle" class="shell-tool" type="button" aria-controls="mainNavigation" aria-label="收起全局导航">${icon("menu", 20)}</button>
      </div>
      <nav class="module-tabs manifest-navigation" aria-label="SAPD Wiki 全局导航">
        ${row("global-navigation")}${row("workbench")}
        <div class="shell-nav-heading">知识探索</div>
        ${row("capability-mapping")}${row("environment-mapping")}${row("development-security")}${row("data-security")}
        <div class="shell-nav-heading">参考资料</div>
        ${row("guides")}${row("knowledge")}${row("standards")}
      </nav>
      <div class="shell-nav-bottom">
        <div class="shell-nav-row"><button class="shell-nav-link" type="button" data-app-route="/settings/system" title="系统设置" aria-label="系统设置">${glyph("settings")}<span>系统设置</span></button></div>
        <div class="shell-runtime"><span>本地模式</span></div>
      </div>
    `;
  }

  const compactNavigation = () => document.documentElement?.dataset.sapdNavigation === "drawer";

  function setNavigationDrawer(open, { focus = true } = {}) {
    const app = document.getElementById("app");
    const compact = compactNavigation();
    const trigger = document.getElementById("openNavigation");
    const sidebar = document.querySelector(".app-sidebar");
    const scrim = document.querySelector(".shell-scrim");
    const main = document.querySelector(".app-main");
    if (!app || !main || !sidebar || !trigger || !scrim) return;
    const visible = compact && open;
    app.classList.toggle("navigation-open", visible);
    trigger.setAttribute("aria-expanded", String(visible));
    scrim.hidden = !visible;
    sidebar.inert = compact && !visible;
    main.inert = visible;
    if (visible) {
      revealCurrentNavigationAfterExpansion(app?.dataset.shellRoute || "/");
      sidebar.querySelector(".shell-wordmark")?.focus({ preventScroll: true });
    } else if (compact && focus) trigger.focus({ preventScroll: true });
  }

  function bindSidebarControls() {
    const app = document.getElementById("app");
    const toggle = document.getElementById("globalSidebarToggle");
    const close = () => setNavigationDrawer(false);
    document.getElementById("openNavigation")?.addEventListener("click", () => setNavigationDrawer(true));
    document.querySelector(".shell-scrim")?.addEventListener("click", close);
    toggle?.addEventListener("click", () => {
      if (compactNavigation()) return close();
      const collapsed = !app?.classList.contains("sidebar-collapsed");
      applySidebarState(collapsed);
      if (!collapsed) revealCurrentNavigationAfterExpansion(app?.dataset.shellRoute || "/");
    });
    const updateMode = () => {
      const hadFocus = document.activeElement?.closest?.(".app-sidebar, #openNavigation, .shell-compact-brand");
      const target = compactNavigation() ? document.getElementById("openNavigation") : toggle;
      applySidebarState(!compactNavigation() && readSidebarCollapsed(), { persist: false });
      setNavigationDrawer(false, { focus: false });
      if (hadFocus) target?.focus({ preventScroll: true });
    };
    document.addEventListener("sapd:navigation-layout", updateMode);
    updateMode();
    document.addEventListener("keydown", (event) => {
      const area = event.target.closest?.(".app-sidebar, .shell-catalogue, .dashboard-domains");
      if (area && ["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(event.key)) {
        const buttons = [...area.querySelectorAll("button[data-app-route]")].filter((button) => button.getClientRects().length);
        const at = buttons.indexOf(event.target);
        if (at < 0) return;
        const delta = ["ArrowDown", "ArrowRight"].includes(event.key) ? 1 : -1;
        event.preventDefault();
        buttons[(at + delta + buttons.length) % buttons.length].focus();
      }
      if (event.key === "Escape" && app?.classList.contains("navigation-open")) {
        event.preventDefault();
        close();
      }
    });
    document.querySelectorAll(".navigation-group").forEach((group) => {
      // Older WebViews lack native details[name] exclusivity. Close siblings
      // in the same activation, before a pointer can target the shifted list.
      group.querySelector(":scope > summary")?.addEventListener("click", (event) => {
        if (group.open || event.defaultPrevented || event.target.closest("button")) return;
        document.querySelectorAll(".navigation-group").forEach((candidate) => {
          if (candidate !== group) candidate.open = false;
        });
      });
    });
  }

  function syncNavigationGroups(activeRoute = "/", { scroll = true, preserveExpansion = false } = {}) {
    const manifestRoute = manifestRouteFor(activeRoute);
    let activeTarget = null;
    document.querySelectorAll(".navigation-group").forEach((group) => {
      const parent = NAV_MANIFEST.navigation.find((item) => item.id === group.dataset.navId);
      const active = parent ? parent.route === manifestRoute || childRouteActive(parent, manifestRoute) : false;
      group.classList.toggle("active", active);
      if (!preserveExpansion) group.open = active;
      const summary = group.querySelector(":scope > summary");
      summary?.classList.toggle("active", active);
      summary?.setAttribute("aria-current", active && parent?.route === manifestRoute ? "page" : "false");
      if (active && group.open) activeTarget = group.querySelector(`[data-app-route="${CSS.escape(manifestRoute)}"]`) || summary;
      if (preserveExpansion && group.open && !active) activeTarget = summary;
    });
    activeTarget ||= document.querySelector(`.manifest-navigation [data-app-route="${CSS.escape(manifestRoute)}"]`);
    if (!scroll || !activeTarget || activeTarget.closest?.("[inert]")) return;
    window.requestAnimationFrame(() => {
      activeTarget?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" });
      const navigation = activeTarget?.closest(".manifest-navigation");
      const targetRect = activeTarget?.getBoundingClientRect();
      const navigationRect = navigation?.getBoundingClientRect();
      const inset = 10;
      if (!navigation || !targetRect || !navigationRect) return;
      if (targetRect.top < navigationRect.top + inset) navigation.scrollTop -= navigationRect.top + inset - targetRect.top;
      else if (targetRect.bottom > navigationRect.bottom - inset) navigation.scrollTop += targetRect.bottom - (navigationRect.bottom - inset);
    });
  }

  function revealCurrentNavigationAfterExpansion(activeRoute = "/") {
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const reveal = () => {
      if (document.getElementById("app")?.dataset.shellRoute === activeRoute) {
        syncNavigationGroups(activeRoute, { preserveExpansion: true });
      }
    };
    window.requestAnimationFrame(reveal);
    if (!reducedMotion) window.setTimeout(reveal, 440);
  }

  function breadcrumbItems(route) {
    const item = findNavItem(route);
    const parent = parentForRoute(route);
    return [NAV_MANIFEST.navigation[0], parent, item].filter(Boolean).filter((row, index, rows) => rows.findIndex((candidate) => candidate.route === row.route) === index);
  }

  function renderBreadcrumb(route = "/") {
    return `
      <nav class="breadcrumb" aria-label="当前位置">
        ${breadcrumbItems(route)
          .map((item, index, rows) => `<span>${escapeHtml(item.label)}</span>${index < rows.length - 1 ? '<i aria-hidden="true">/</i>' : ""}`)
          .join("")}
      </nav>
    `;
  }

  function renderModelingLanguageHeaderTabs(activeTab = "overview") {
    const tabs = [
      { id: "overview", label: "ArchiMate® 3.2 - 企业架构建模标准" },
      { id: "elements", label: "SAPD 元素图例" },
    ];
    const normalizedActiveTab = tabs.some((tab) => tab.id === activeTab) ? activeTab : "overview";
    return `
      <div id="modelingLanguageHeaderTabs" class="modeling-language-title-tabs" aria-label="安全架构建模语言页签">
        <div class="maintenance-section-tabs modeling-language-tabs" role="tablist" aria-label="安全架构建模语言页签">
          ${tabs
            .map(
              (tab) => `
                <button class="maintenance-section-tab ${tab.id === normalizedActiveTab ? "active" : ""}" type="button" role="tab" aria-selected="${tab.id === normalizedActiveTab ? "true" : "false"}" data-modeling-language-tab="${escapeHtml(tab.id)}">
                  <span>${escapeHtml(tab.label)}</span>
                </button>
              `,
            )
            .join("")}
        </div>
      </div>
    `;
  }

  function renderEnvironmentHeaderTabs(activeTab = "topology") {
    const tabs = [
      { id: "topology", label: "信息化环境视图" },
      { id: "mapping", label: "信息化环境-安全技术" },
    ];
    const normalizedActiveTab = tabs.some((tab) => tab.id === activeTab) ? activeTab : "topology";
    return `
      <div id="environmentHeaderTabs" class="environment-title-tabs" aria-label="信息化环境页面视图">
        <div class="maintenance-section-tabs environment-page-tabs" role="tablist" aria-label="信息化环境页面视图">
          ${tabs
            .map(
              (tab) => `
                <button class="maintenance-section-tab ${tab.id === normalizedActiveTab ? "active" : ""}" type="button" role="tab" aria-selected="${tab.id === normalizedActiveTab ? "true" : "false"}" data-environment-tab="${escapeHtml(tab.id)}">
                  <span>${escapeHtml(tab.label)}</span>
                </button>
              `,
            )
            .join("")}
        </div>
      </div>
    `;
  }

  function renderGuideHeaderActions(activeRoute = "/") {
    const download = GUIDE_DOWNLOADS[normalizeRoute(activeRoute)];
    if (!download) return "";
    return `
      <div class="page-header-actions guide-header-actions" aria-label="指南操作">
        <a
          class="maturity-guide-download"
          href="${escapeHtml(download.href)}"
          download="${escapeHtml(download.filename)}"
          data-guide-download="${escapeHtml(normalizeRoute(activeRoute))}"
          aria-label="下载 ${escapeHtml(download.filename)}"
        >${escapeHtml(download.label)}</a>
      </div>
    `;
  }

  function isCatalogue(route) {
    return ["/knowledge", "/guides", "/standards"].includes(route);
  }

  // These describe routes, not knowledge objects. Versions and complete titles
  // come from the same navigation manifest used by direct links.
  const GUIDES = {
    "security-architecture-design": ["layers", "blue", "安全技术架构", "设计方法", "图页"],
    "security-architecture-modeling-language": ["map", "purple", "安全架构", "建模语言", "图例与海报"],
    "data-security-design": ["db", "green", "数据安全", "设计方法", "图页"],
    "light-planning": ["guideFill", "clay", "轻规划", "", "图页"],
    "maturity-model-usage": ["chartFill", "slate", "成熟度模型", "使用指南", "章节阅读"],
  };
  const DIRECTORIES = {
    "capabilities": ["layers", "能力分类、能力域和关注点"],
    "scopes": ["target", "作用域及其关联范围"],
    "environment-objects": ["env", "信息化环境、子类和对象"],
    "technical-services": ["service", "适用范围与关联能力"],
    "technical": ["measures", "技术模块和技术措施"],
    "management-workflows": ["flow", "安全工作和流程"],
    "application-systems": ["domain", "应用系统与应用组件"],
    "functions": ["users", "职能分层和工作关联"],
  };
  const FRAMEWORKS = {
    "mlps-level-3":"等保", "nist-csf-2":"CSF", "iso-27001-2022":"ISO", "dsp-level-2":"DSP",
    "cis-csc-v8":"CIS", "crf":"CRF", "nist-800-53-rev5":"NIST", "workforce-reference-standards":"WF",
  };

  function renderCatalogue(route) {
    if (!isCatalogue(route)) return "";
    const items = findNavItem(route).children;
    const available = items.filter((item) => !getRouteTarget(item.route).placeholder);
    const planned = items.filter((item) => getRouteTarget(item.route).placeholder);
    const reading = route === "/guides";
    const title = reading ? "方法与工具" : route === "/standards" ? "框架目录" : "业务目录";
    const card = (item, index) => {
      const id = item.route.split("/").pop();
      const guide = GUIDES[item.id];
      if (guide) {
        const [symbol, tone, first, second, type] = guide;
        return `<button class="shell-guide" type="button" data-app-route="${item.route}" aria-label="${escapeHtml(item.label)}，${type}">
          <span class="shell-cover cover-${tone}"><span>SAPD　${String(index+1).padStart(2,"0")}</span><strong>${first}<br>${second}</strong>${icon(symbol,54)}</span>
          <span class="shell-cover-meta">${type} ${icon("right",14)}</span>
        </button>`;
      }
      const [symbol, hint] = DIRECTORIES[id] || [];
      const stamp = FRAMEWORKS[item.id];
      return `<button type="button" class="shell-directory-link" data-app-route="${item.route}">
        <span class="shell-stamp${stamp ? " standard" : ""}">${stamp || icon(symbol,24)}</span>
        <span><strong>${escapeHtml(item.label)}</strong>${hint ? `<small>${hint}</small>` : ""}</span>${icon("right",16)}
      </button>`;
    };
    return `<section class="shell-catalogue">
      <header class="dashboard-section-heading"><h2>${title}</h2><small>${available.length} ${reading ? "份指南" : "个入口"}</small></header>
      <div class="${reading ? "shell-bookshelf" : "shell-directory-list"}">${available.map(card).join("")}</div>
      ${reading ? '<button type="button" class="shell-library-link" data-app-route="/guides?collection=local">本地说明与视图</button>' : ""}
      ${planned.length ? `<footer><span>规划中</span>${planned.map((item) => `<button type="button" data-app-route="${item.route}">${escapeHtml(item.label)}</button>`).join("")}</footer>` : ""}
    </section>`;
  }

  function renderPageHeader({ activeRoute = "/", activeModelingLanguageTab = "overview", activeEnvironmentTab = "topology" } = {}) {
    const item = findNavItem(activeRoute);
    const manifestRoute = manifestRouteFor(activeRoute);
    const headerOverride = PAGE_HEADER_OVERRIDES[activeRoute] || PAGE_HEADER_OVERRIDES[manifestRoute] || null;
    const pageTitle = headerOverride?.title || (activeRoute === "/development-security"
        ? "LC-AP 安全开发生命周期"
        : activeRoute === "/data-security"
          ? "LC-DT 数据生命周期安全"
          : activeRoute === "/search"
            ? "全局搜索"
            : item.label);
    const target = getRouteTarget(activeRoute);
    const isSourceTablePage = target.view === "maintenance" && !isCatalogue(activeRoute);
    const isGuidePage = activeRoute.startsWith("/guides/");
    const isPlaceholderPage = target.placeholder || target.view === "placeholder";
    const isWorkbenchIssuePage = activeRoute === "/workbench/annotations";
    const isMaturityPage = activeRoute === "/workbench/maturity" || activeRoute.startsWith("/workbench/maturity/");
    const typeLabel = activeRoute === "/search" ? TYPE_LABELS["search-page"] : TYPE_LABELS[item.type] || item.type;
    return `
      <section class="app-page-header" id="appPageHeader" data-shell-title-owner="true" data-full-route="${escapeHtml(activeRoute)}" data-shell-route="${escapeHtml(manifestRoute)}" aria-labelledby="appPageTitle">
        <div class="page-header-copy">
          <div class="page-title-row">
            <h1 id="appPageTitle">${escapeHtml(pageTitle)}</h1>
            ${isWorkbenchIssuePage ? '<span id="workbenchIssueHeaderStats" class="workbench-review-stats is-compact page-title-issue-stats" aria-label="Issue 状态筛选"></span>' : ""}
            ${isSourceTablePage ? '<span id="pageHeaderCount" class="page-title-summary" hidden></span>' : ""}
            ${isSourceTablePage || isWorkbenchIssuePage || headerOverride?.hideTypeLabel ? "" : `<span class="shell-tag muted">${escapeHtml(typeLabel)}</span>`}
            ${activeRoute === "/guides/security-architecture-modeling-language" ? renderModelingLanguageHeaderTabs(activeModelingLanguageTab) : ""}
            ${activeRoute === "/environment-mapping" ? renderEnvironmentHeaderTabs(activeEnvironmentTab) : ""}
          </div>
        </div>
        ${
          activeRoute === "/"
            ? `<div class="shell-overview-tools"><span id="shellResume"></span><span class="shell-date">${icon("calendar", 18)}${new Intl.DateTimeFormat("zh-CN", {month:"long",day:"numeric",weekday:"long"}).format(new Date()).replace(/星期/, "　星期")}</span></div>`
            : isMaturityPage
            ? `<div id="maturityShellHeaderActions" class="maturity-v3-header-slot" aria-label="成熟度评估状态与操作"></div>`
            : isWorkbenchIssuePage
              ? `<div id="workbenchIssueHeaderActions" class="workbench-issue-page-actions" aria-label="Issue 导出操作"></div>`
            : isGuidePage
              ? renderGuideHeaderActions(activeRoute)
              : isPlaceholderPage
                ? ""
              : ""
        }
      </section>
    `;
  }

  function ensurePageHeader({ activeRoute = "/", activeModelingLanguageTab = "overview", activeEnvironmentTab = "topology" } = {}) {
    const main = document.querySelector(".app-main");
    const stage = document.querySelector(".workspace-stage");
    if (!main || !stage) return;
    let header = document.getElementById("appPageHeader");
    if (!header) {
      stage.insertAdjacentHTML("beforebegin", renderPageHeader({ activeRoute, activeModelingLanguageTab, activeEnvironmentTab }));
      return;
    }
    // A mounted maturity page owns this header's command and file inputs.
    if ((activeRoute === "/workbench/maturity" || activeRoute.startsWith("/workbench/maturity/"))
        && header.dataset.fullRoute === activeRoute) return;
    header.outerHTML = renderPageHeader({ activeRoute, activeModelingLanguageTab, activeEnvironmentTab });
  }

  function applyWorkbenchContainers() {
    [
      ["overviewWorkspace", "three"],
      ["searchWorkspace", "one"],
      ["settingsWorkspace", "one"],
      ["workbenchWorkspace", "one"],
      ["capabilityWorkspace", "two"],
      ["environmentWorkspace", "two"],
      ["devLifecycleWorkspace", "three"],
      ["dataLifecycleWorkspace", "three"],
      ["maintenanceWorkspace", "three"],
      ["contentWorkspace", "three"],
      ["placeholderWorkspace", "two"],
    ].forEach(([id, mode]) => {
      const workspace = document.getElementById(id);
      if (!workspace) return;
      workspace.classList.add("workbench-layout", `workbench-layout-${mode}`);
    });
    [
      ".overview-issue-pane",
      ".lifecycle-detail-pane",
      ".source-detail-pane",
      ".content-detail-pane",
    ].forEach((selector) => {
      document.querySelectorAll(selector).forEach((panel) => panel.classList.add("right-insight-panel"));
    });

    const configureAuxiliary = (selector, { kind, mode, dismissLabel = "关闭详情" }) => {
      const panel = document.querySelector(selector);
      if (!panel) return;
      panel.dataset.shellAuxiliary = kind;
      panel.dataset.shellAuxiliaryMode = mode;
      if (kind === "directory") panel.classList.add("shell-directory-pane");
      if (mode !== "overlay") return;
      panel.classList.add("is-shell-closed");
      panel.dataset.shellOpen = "false";
      panel.setAttribute("aria-hidden", "true");
      const head = panel.querySelector(":scope > .pane-head");
      if (!head || head.querySelector("[data-shell-auxiliary-dismiss]")) return;
      const button = document.createElement("button");
      button.className = "shell-auxiliary-dismiss";
      button.type = "button";
      button.dataset.shellAuxiliaryDismiss = panel.id || kind;
      button.setAttribute("aria-label", dismissLabel);
      button.textContent = "关闭";
      button.addEventListener("click", () => {
        setAuxiliaryLayerState(panel.id || kind, false, { restoreFocus: true });
        document.dispatchEvent(new CustomEvent(SHELL_AUXILIARY_EVENT, { detail: { id: panel.id || kind } }));
      });
      head.append(button);
    };

    const workspaceLayouts = [
      ["overviewWorkspace", "main-resident-auxiliary"],
      ["settingsWorkspace", "main-only"],
      ["workbenchWorkspace", "main-only"],
      ["capabilityWorkspace", "resident-directory-main"],
      ["environmentWorkspace", "main-only"],
      ["devLifecycleWorkspace", "main-resident-inspector"],
      ["dataLifecycleWorkspace", "main-resident-inspector"],
      ["maintenanceWorkspace", "directory-main-overlay"],
      ["contentWorkspace", "directory-main-overlay"],
    ];
    workspaceLayouts.forEach(([id, layout]) => {
      const workspace = document.getElementById(id);
      if (workspace) workspace.dataset.shellLayout = layout;
    });
    configureAuxiliary(".overview-issue-pane", { kind: "inspector", mode: "resident" });
    configureAuxiliary(".capability-tree-pane", { kind: "directory", mode: "resident" });
    configureAuxiliary("#devLifecycleWorkspace .lifecycle-detail-pane", { kind: "inspector", mode: "resident" });
    configureAuxiliary("#dataLifecycleWorkspace .lifecycle-detail-pane", { kind: "inspector", mode: "resident" });
    configureAuxiliary("#sourceNavPane", { kind: "directory", mode: "resident" });
    configureAuxiliary("#sourceDetailPane", { kind: "inspector", mode: "overlay", dismissLabel: "关闭详情" });
    configureAuxiliary("#contentWorkspace .content-nav-pane", { kind: "directory", mode: "resident" });
    configureAuxiliary("#contentWorkspace .content-detail-pane", { kind: "inspector", mode: "overlay", dismissLabel: "关闭内容详情" });
  }

  // The original service table had a sequence column. Its logical columns,
  // full row labels and copy values are part of the persisted v2 Issue key.
  function serviceAnnotationAnchor(note, meta, { hashText, valueSelector, valueText, coordinate }) {
    const ctx = note.context_json || {};
    const field = meta.objectType === "field_value";
    const match = /^t\d+r\d+c(\d+)v(\d+|cell)$/.exec(meta.coordinate);
    if (!match || note.context_invalid || (note.context_json && !ctx.row_id)) return null;
    const rows = Array.from(document.getElementById("sourceList")?.querySelectorAll("[data-annotation-row-label]") || []);
    const matches = rows.filter((row) => ctx.row_id ? row.dataset.maintenanceId === ctx.row_id
      : hashText(row.dataset.annotationRowLabel) === meta.rowHash);
    if (matches.length !== 1) return null;
    const row = matches[0];
    const label = row.dataset.annotationRowLabel;
    if (!row.dataset.maintenanceId || !label || hashText(label) !== meta.rowHash) return null;
    if (!ctx.row_id) {
      // Older stores have no context_json. A name by itself is not an object key.
      const code = row.querySelector("[data-service-code]")?.dataset.serviceCode?.trim();
      if (!code || code === "待补充" || !label.startsWith(code + " ")) return null;
    }
    if (!field) {
      if (note.object_title && note.object_title !== label) return null;
      return ctx.row_id || coordinate(row) === meta.coordinate ? row : null;
    }
    const column = match[1];
    if (!/^[1-5]$/.test(column) || (ctx.column_id && ctx.column_id !== column)) return null;
    const cells = Array.from(row.cells).filter((cell) => cell.dataset.annotationColumn === column);
    if (cells.length !== 1) return null;
    const values = Array.from(cells[0].querySelectorAll(valueSelector));
    if (match[2] === "cell" && !values.length) values.push(cells[0]);
    const hits = values.filter((node) => {
      const value = valueText(node);
      return value && hashText(value) === meta.valueHash && (!note.object_title || value === note.object_title);
    });
    if (hits.length !== 1 || (!ctx.row_id && coordinate(hits[0]) !== meta.coordinate)) return null;
    return hits[0];
  }

  // A loading destination must never pull the viewport back after the
  // reader has started scrolling or interacting with the new page.
  let pendingSearchNavigation = null;
  function watchSearchNavigation(ready, reveal, clearPending) {
    pendingSearchNavigation?.();
    const events = ["pointerdown", "wheel", "keydown", "touchstart"];
    let timer;
    const stop = () => {
      if (pendingSearchNavigation !== stop) return;
      pendingSearchNavigation = null;
      for (const type of events) document.removeEventListener?.(type, stop, true);
      if (timer != null) window.clearTimeout(timer);
      clearPending();
    };
    const locate = (attempt = 0) => {
      if (pendingSearchNavigation !== stop) return;
      // Only a valid destination still waiting for its row may retry.
      if (reveal(attempt) !== false || attempt >= 14) return stop();
      timer = window.setTimeout(() => locate(attempt + 1), attempt < 4 ? 120 : 260);
    };
    pendingSearchNavigation = stop;
    for (const type of events) document.addEventListener(type, stop, { capture: true, passive: true });
    ready.then(() => locate(), stop);
  }

  // Only the history entry that launched this search or capability link can
  // recover the inspector. Keep object IDs and view data out of the URL/history.
  const maintenanceSources = new Map();
  let maintenanceVisit = 0;
  function rememberMaintenanceSource(state, destination, captureScroll, dashboard) {
    const section = state.activeMaintenancePage;
    const standard = section === "standards";
    if (!window.history?.replaceState || state.activeView !== "maintenance" || section === "capability-directory"
      || (standard && (!state.activeStandardFramework || !state.activeStandardTableId))
      || (!standard && MAINTENANCE_ROUTES[section] !== state.activeRoute)) return;
    const detail = state.maintenanceDetail;
    const open = detail?.id && detail.id === state.selectedMaintenanceId && detail.route === state.activeRoute;
    const depth = window.history?.state?.sapdDepth || 0;
    const token = ++maintenanceVisit;
    window.history.replaceState({ ...window.history.state, sapdMaintenanceVisit: token }, "");
    for (const key of maintenanceSources.keys()) if (key >= depth) maintenanceSources.delete(key);
    maintenanceSources.set(depth, {
      token, destination, route: state.activeRoute, section, referenceTab: state.activeReferenceTab,
      framework: standard ? state.activeStandardFramework : null, table: standard ? state.activeStandardTableId : null,
      selected: state.selectedMaintenanceId, search: state.search, scroll: captureScroll(true),
      serviceOrigin: section === "services" ? dashboard.serviceOrigin : null,
      catalogueOrigin: dashboard.catalogueOrigin, returnQuery: dashboard.returnQuery,
      detailId: open ? detail.id : null, trigger: open ? detail.trigger : null,
      detailTop: open ? document.getElementById("sourceDetail")?.scrollTop : 0,
    });
  }

  function takeMaintenanceSource(target, fromRoute) {
    const depth = window.history?.state?.sapdDepth || 0;
    const origin = maintenanceSources.get(depth);
    if (!origin || origin.token !== window.history?.state?.sapdMaintenanceVisit
      || origin.destination !== fromRoute || origin.route !== target.route
      || target.view !== "maintenance" || target.targetMissing
      || origin.framework !== (target.standardFramework || null)
      || (origin.section !== target.maintenancePage && MAINTENANCE_ROUTES[origin.section] !== target.route)) return null;
    maintenanceSources.delete(depth);
    return origin;
  }

  function restoreMaintenanceSource(origin, detail) {
    restoreMaintenanceScrollPosition(origin.scroll);
    if (!origin.detailId || detail?.id !== origin.detailId || detail.route !== origin.route) return;
    const pane = document.getElementById("sourceDetail");
    if (pane) pane.scrollTop = origin.detailTop || 0;
    document.getElementById("sourceDetailPane")?.querySelector("[data-shell-auxiliary-dismiss]")?.focus({ preventScroll: true });
  }

  function returnToPreviousRoute(route) {
    if (!(window.history?.state?.sapdDepth > 0) || window.history.state.sapdPreviousRoute !== route) return false;
    window.history.back();
    return true;
  }

  function maintenanceScrollOwner(sourceList) {
    const tabs = sourceList?.querySelector(".standard-framework-tab-panels");
    // An empty or still-loading active panel must never use a hidden sibling.
    const panel = tabs ? tabs.querySelector(".standard-framework-tab-panel.active:not([hidden])") : sourceList;
    return panel?.querySelector(".maintenance-table-scroll") || null;
  }

  function restoreMaintenanceScrollPosition(snapshot) {
    if (!snapshot) return;
    const sourceList = document.getElementById("sourceList");
    const table = maintenanceScrollOwner(sourceList);
    const panel = table?.closest?.(".standard-framework-tab-panel");
    if (snapshot.panelId !== panel?.dataset.tabPanel || snapshot.frameworkId !== panel?.dataset.frameworkId) return;
    if (table && components.utils.list(snapshot.expandedGroupIds).length) {
      const groupRows = Array.from(table.querySelectorAll(".standard-group-row[data-standard-group]"));
      const descendants = Array.from(table.querySelectorAll("[data-standard-parent]"));
      for (const groupId of snapshot.expandedGroupIds) {
        const groupRow = groupRows.find((row) => text(row.dataset.standardGroup).trim() === groupId);
        if (!groupRow) continue;
        groupRow.hidden = false;
        groupRow.classList.add("expanded");
        groupRow.querySelector(".standard-group-toggle")?.setAttribute("aria-expanded", "true");
        descendants
          .filter((row) => text(row.dataset.standardParent).trim() === groupId)
          .forEach((row) => {
            row.hidden = false;
          });
      }
    }
    window.requestAnimationFrame(() => {
      if (sourceList !== document.getElementById("sourceList") || table !== maintenanceScrollOwner(sourceList)) return;
      if (sourceList) sourceList.scrollTop = Math.min(snapshot.sourceTop, Math.max(0, sourceList.scrollHeight - sourceList.clientHeight));
      if (table) {
        table.scrollTop = Math.min(snapshot.tableTop, Math.max(0, table.scrollHeight - table.clientHeight));
        table.scrollLeft = Math.min(snapshot.tableLeft, Math.max(0, table.scrollWidth - table.clientWidth));
      }
    });
  }

  function restoreMaintenanceTrigger(detail, activeRoute) {
    if (!detail?.id || detail.route !== activeRoute) return;
    const rows = [...(document.getElementById("sourceList")?.querySelectorAll(`[data-maintenance-id="${CSS.escape(detail.id)}"]`) || [])];
    const visible = rows.filter((row) => !row.hidden && (!detail.trigger?.parent || row.dataset.standardParent === detail.trigger.parent));
    if (visible.length !== 1) return;
    const buttons = visible[0].querySelectorAll(`[data-maintenance-detail="${CSS.escape(detail.id)}"]`);
    const button = buttons[detail.trigger?.index ?? 0];
    if (button?.classList?.contains("r4-trigger") || (activeRoute === "/knowledge/scopes" && visible[0].classList?.contains("r4-click"))) {
      const row = visible[0];
      requestAnimationFrame(() => {
        if (!row.isConnected || !row.getClientRects().length || row.dataset.maintenanceId !== detail.id) return;
        row.focus({ preventScroll: true });
        row.scrollIntoView({ block: "nearest", inline: "nearest" });
      });
      return;
    }
    button?.focus({ preventScroll: true });
    button?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  function captureCapabilityScroll() {
    const panels = ["#tree", "#detail", ".preview-stage-scroll", ".preview-tab-panel:not([hidden])", ".relationship-matrix-scroll", ".r3-focus-services"];
    return panels.flatMap(selector => {
      const pane = document.getElementById("capabilityWorkspace")?.querySelector(selector);
      return pane ? [[selector, pane.scrollTop, pane.scrollLeft]] : [];
    });
  }

  function restoreCapabilityScroll(visit) {
    for (const [selector, top, left] of visit.scroll) {
      const pane = document.getElementById("capabilityWorkspace")?.querySelector(selector);
      if (pane) pane.scrollTo({ top, left, behavior: "instant" });
    }
    const scope = visit.scopeId ? `[data-shell-scope-id="${CSS.escape(visit.scopeId)}"]` : "";
    const links = document.getElementById("detail")?.querySelectorAll(`[data-shell-service-id="${CSS.escape(visit.serviceId)}"]${scope}`);
    if (links?.length === 1) links[0].focus({ preventScroll: true });
  }

  function setAuxiliaryLayerState(id, open, { restoreFocus = false } = {}) {
    const panel = document.getElementById(id) || document.querySelector(`[data-shell-auxiliary="${CSS.escape(text(id))}"]`);
    if (!panel || panel.dataset.shellAuxiliaryMode !== "overlay") return false;
    const wasOpen = panel.dataset.shellOpen === "true";
    if (open && !wasOpen && document.activeElement instanceof HTMLElement && !panel.contains(document.activeElement)) {
      auxiliaryReturnFocus.set(panel, document.activeElement);
    }
    panel.dataset.shellOpen = open ? "true" : "false";
    panel.classList.toggle("is-shell-closed", !open);
    panel.setAttribute("aria-hidden", open ? "false" : "true");
    if (open && !wasOpen) panel.querySelector("[data-shell-auxiliary-dismiss]")?.focus({ preventScroll: true });
    if (!open && wasOpen && restoreFocus) {
      const returnTarget = auxiliaryReturnFocus.get(panel);
      if (returnTarget?.isConnected) returnTarget.focus({ preventScroll: true });
    }
    return true;
  }

  function mountApplicationShell({ activeRoute = "/", activeModelingLanguageTab = "overview", activeEnvironmentTab = "topology" } = {}) {
    document.body?.classList.add("app-shell-locked");
    const app = document.getElementById("app");
    app?.classList.add("app-shell-integrated");
    const sidebar = document.querySelector(".app-sidebar");
    const topbar = document.querySelector(".topbar");
    if (sidebar) sidebar.innerHTML = renderSideNavigation(activeRoute);
    if (topbar) topbar.innerHTML = renderTopBar();
    bindSidebarControls();
    ensurePageHeader({ activeRoute, activeModelingLanguageTab, activeEnvironmentTab });
    applyWorkbenchContainers();
    updateApplicationShell({ activeRoute, activeModelingLanguageTab, activeEnvironmentTab });
  }

  function updateDirectoryBackLink(activeRoute) {
    const back = document.getElementById("shellHistoryBack");
    if (!back) return;
    const known = activeRoute === "/capability-mapping" && window.history?.state?.r42FromDirectory === true;
    back.classList.toggle("r42-return-directory", known);
    back.title = known ? "返回安全能力清单" : "返回上一页";
    back.setAttribute("aria-label", back.title);
  }

  function updateApplicationShell({ activeRoute = "/", activeModelingLanguageTab = "overview", activeEnvironmentTab = "topology" } = {}) {
    const app = document.getElementById("app");
    const normalized = normalizeRoute(activeRoute);
    updateDirectoryBackLink(normalized);
    const routeChanged = app?.dataset.shellRoute !== normalized;
    if (app) app.dataset.shellRoute = normalized;
    if (routeChanged) syncLicenseStatusBadge();
    const manifestRoute = manifestRouteFor(activeRoute);
    document.querySelectorAll("[data-app-route]").forEach((element) => {
      const active = element.dataset.appRoute === manifestRoute && !element.closest?.("#shellReturn");
      element.classList.toggle("active", active);
      element.setAttribute("aria-current", active ? "page" : "false");
    });
    // Finishing an async read on the same route must not close a menu in use.
    const settings = document.querySelector(".shell-nav-bottom [data-app-route]");
    if (settings) {
      const current = normalized.startsWith("/settings/");
      settings.classList.toggle("active", current);
      settings.setAttribute("aria-current", current ? "page" : "false");
    }
    if (routeChanged) syncNavigationGroups(activeRoute);
    ensurePageHeader({ activeRoute, activeModelingLanguageTab, activeEnvironmentTab });
  }

  function renderWorkbenchLayout({ left = "", main = "", right = "" } = {}) {
    return `
      <section class="workbench-layout workbench-layout-three">
        <aside class="workbench-layout-left">${left}</aside>
        <section class="workbench-layout-main">${main}</section>
        <aside class="right-insight-panel">${right}</aside>
      </section>
    `;
  }

  function renderRightInsightPanel({ title = "洞察区", count = "", body = "" } = {}) {
    return `
      <aside class="right-insight-panel">
        <div class="pane-head">
          <h2>${escapeHtml(title)}</h2>
          ${count === "" ? "" : `<span class="count-pill">${escapeHtml(count)}</span>`}
        </div>
        <div class="right-insight-body">${body}</div>
      </aside>
    `;
  }

  function displaySelectedType(value) {
    const labels = {
      capability_category: "能力分类",
      capability_focus: display.label?.("capability_focus", "能力关注点") || "能力关注点",
      service: display.label?.("security_technical_service", "安全技术服务") || "安全技术服务",
      scope: display.label?.("scope_type", "作用域") || "作用域",
      process: "安全流程",
      module: display.label?.("security_technology_module", "安全技术模块") || "安全技术模块",
      measure: display.label?.("security_technical_measure", "安全技术措施") || "安全技术措施",
    };
    return labels[value] || value || "能力对象";
  }

  // Legacy helper kept for the existing capability page. Global shell work lives in mountApplicationShell.
  function renderCapabilityWorkspace() {
    return `
      <aside class="capability-tree-pane shell-directory-pane app-shell-secondary">
        <div class="pane-head shell-directory-head">
          <div class="shell-directory-copy"><h2 class="shell-directory-title">安全能力映射</h2></div>
        </div>
        <div id="tree" class="tree shell-directory-tree"></div>
      </aside>

      <section class="capability-relation-pane app-shell-workspace">
        <button id="expandCapabilityCatalogTab" class="catalog-expand-tab" type="button" aria-label="展开安全能力目录" aria-expanded="false">目录</button>
        <div class="capability-workbench-head">
          <div id="capabilityFocusHeader" class="capability-focus-head-slot"></div>
        </div>
        <div class="capability-workspace-surface">
          <div class="capability-workspace-control page-local-search-toolbar" aria-label="能力映射工作区控制轨">
            <div id="capabilityViewControls" class="capability-view-controls" aria-label="能力页视图切换"></div>
            <div class="capability-workbench-tools page-search-control" aria-label="能力页局部搜索">
              <label class="page-search-input-shell" for="capabilitySearchInput">
                <span class="capability-search-icon" aria-hidden="true">⌕</span>
                <input id="capabilitySearchInput" type="search" placeholder="搜索能力、服务或流程" aria-label="搜索能力、服务、流程或模块及措施" autocomplete="off" data-search-history-kind="capability" />
              </label>
              <span class="page-search-match-status" data-page-search-status="capability-mapping" aria-live="polite"></span>
              <button class="page-search-step" type="button" data-page-search-step="-1" data-page-search-scope="capability-mapping" title="上一个匹配" aria-label="上一个匹配">‹</button>
              <button class="page-search-step" type="button" data-page-search-step="1" data-page-search-scope="capability-mapping" title="下一个匹配" aria-label="下一个匹配">›</button>
            </div>
          </div>
          <div id="detail" class="capability-relation-workspace"></div>
        </div>
      </section>
    `;
  }

  function mountCapabilityWorkspace(root) {
    if (!root || root.dataset.appShellMounted === "true") return;
    root.innerHTML = renderCapabilityWorkspace();
    root.dataset.appShellMounted = "true";
    root.classList.add("app-shell-two-column");
  }

  function renderCapabilitySummary(summary = {}) {
    const statusBadge = components.StatusBadge;
    const rows = [
      { label: display.label?.("capability_focus", "能力关注点") || "能力关注点", value: summary.rowCount ?? 0 },
      { label: "技术映射", value: summary.technicalRowCount ?? 0 },
      { label: "管理映射", value: summary.managementRowCount ?? 0 },
      { label: display.state?.("no_applicable_service") || "无适用服务", value: summary.noServiceCount ?? 0 },
      { label: "异常", value: summary.ambiguousCount ?? 0 },
      { label: "对象", value: displaySelectedType(summary.selectedType) },
    ];
    return rows
      .map((item) =>
        statusBadge
          ? statusBadge.render({ label: item.label, value: item.value, tone: item.label === "异常" && Number(item.value) > 0 ? "warning" : item.label === "类型" ? "neutral" : "info" })
          : `<span class="status-badge"><small>${escapeHtml(item.label)}</small><strong>${escapeHtml(item.value)}</strong></span>`,
      )
      .join("");
  }

  function mcpStatusPresentation(snapshot = null, { error = false } = {}) {
    const status = snapshot?.status || {};
    const state = text(snapshot?.service_state || status.service_state).trim();
    const labels = {
      ready: ["已启动", "ok"],
      starting: ["启动中", "warning"],
      stopping: ["停止中", "warning"],
      stopped: ["已停止", "neutral"],
      error: ["异常", "danger"],
    };
    const [serviceLabel, tone] = error ? ["状态不可用", "danger"] : (labels[state] || ["状态未知", "neutral"]);
    const endpoint = text(snapshot?.settings?.canonical_url).trim() || "http://127.0.0.1:28775/mcp";
    return {
      tone,
      serviceLabel,
      serviceMeta: error || !labels[state] ? "请到 AI 功能集成页刷新状态" : state === "ready" ? endpoint : "启动后提供本机只读工具",
      endpoint,
    };
  }

  function renderMcpStatusMonitor(snapshot = null, options = {}) {
    const status = mcpStatusPresentation(snapshot, options);
    return `
      <div id="mcpStatusMonitor" class="mcp-status-monitor" data-status-tone="${escapeHtml(status.tone)}">
        <button class="mcp-status-monitor-button" type="button" data-app-route="/settings/ai-integration" title="MCP 服务状态" aria-label="${escapeHtml(`MCP ${status.serviceLabel}，打开 AI 功能集成`)}"><i aria-hidden="true"></i><span>MCP</span><span class="shell-mcp-label">${escapeHtml(status.serviceLabel)}</span></button>
        <div class="mcp-status-popover" role="group" aria-label="MCP 状态监测">
          <header class="mcp-status-popover-title"><strong>MCP 状态监测</strong><small>本机只读服务</small></header>
          <span class="mcp-status-popover-row"><small class="mcp-status-popover-label">MCP 服务</small><span class="mcp-status-popover-value"><strong>${escapeHtml(status.serviceLabel)}</strong><small>${escapeHtml(status.serviceMeta)}</small></span></span>
          <span class="mcp-status-popover-row"><small class="mcp-status-popover-label">连接地址</small><span class="mcp-status-popover-value"><strong class="system-settings-code">${escapeHtml(status.endpoint)}</strong><small>HTTP · 127.0.0.1</small></span></span>
          <button class="mcp-status-popover-footer" type="button" data-app-route="/settings/ai-integration">打开 AI 功能集成</button>
        </div>
      </div>
    `;
  }

  function updateMcpStatusMonitor(snapshot = null, options = {}) {
    const target = document.getElementById("mcpStatusMonitor");
    if (!target) return;
    if (snapshot && typeof snapshot === "object") lastMcpStatusSnapshot = snapshot;
    lastMcpStatusOptions = { ...lastMcpStatusOptions, ...options };
    const template = document.createElement("template");
    template.innerHTML = renderMcpStatusMonitor(lastMcpStatusSnapshot, lastMcpStatusOptions).trim();
    const next = template.content.firstElementChild;
    if (!next || target.isEqualNode(next)) return;
    target.replaceWith(next);
  }

  function renderLocalModeStatus(license = window.sapdLicenseStatus, route = "/") {
    const state = text(license?.state || "").trim();
    const displayText = text(license?.display_text || "").trim();
    // Only the two known, non-actionable build labels belong in settings.
    // Never suppress a trial, expiry, diagnostic, or unknown response.
    const buildLabel = state === "open" && (displayText === "开发环境" || displayText === "无限制版");
    if (buildLabel && !route.startsWith("/settings/")) return "";
    const tone = state === "activated" || state === "open" ? "success" : state === "expired" ? "warning" : "info";
    const label = buildLabel ? "运行环境" : state === "expired" ? "到期" : state === "trial" ? "试用" : "授权";
    const value = displayText || "授权状态读取中";
    return `
      <span class="status-badge license-status-badge license-status-${escapeHtml(tone)}">
        <small>${escapeHtml(label)}</small>
        <strong>${escapeHtml(value)}</strong>
      </span>
    `;
  }

  function syncLicenseStatusBadge() {
    const target = document.getElementById("licenseStatusBadge");
    if (!target) return;
    const route = document.getElementById("app")?.dataset.shellRoute || "/";
    target.innerHTML = renderLocalModeStatus(window.sapdLicenseStatus, route);
    target.hidden = !target.innerHTML;
  }

  async function hydrateLicenseStatus() {
    syncLicenseStatusBadge();
    const dataClient = window.sapdDataClient;
    if (!dataClient?.getRuntimeHealth) {
      updateMcpStatusMonitor();
      return;
    }
    const [health, mcp] = await Promise.allSettled([
      Promise.resolve().then(() => dataClient.getRuntimeHealth()),
      Promise.resolve().then(() => dataClient.getMcpControlPanel?.()),
    ]);
    const runtime = health.value?.data || health.value || {};
    window.sapdLicenseStatus = runtime.license || { state: "unknown", display_text: "授权状态未知" };
    syncLicenseStatusBadge();
    updateMcpStatusMonitor(mcp.value?.data || mcp.value || null, { error: mcp.status === "rejected" });
  }

  components.AppShell = {
    manifest: NAV_MANIFEST,
    directoryPaneMetrics: DIRECTORY_PANE_METRICS,
    glyph,
    setNavigationDrawer,
    routeTargets: ROUTE_TARGETS,
    getRouteTarget,
    getRouteInfo(route) {
      const requested = normalizeRoute(route);
      const normalized = ROUTE_TARGETS[requested] || requested.startsWith("/workbench/maturity/") || requested.startsWith("/security-operations/") || getRouteTarget(requested).targetMissing ? requested : "/";
      const item = findNavItem(normalized);
      const rootRoute = parentForRoute(normalized)?.route || normalized;
      return {
        item,
        parent: parentForRoute(normalized),
        description: PAGE_DESCRIPTIONS[normalized] || PAGE_DESCRIPTIONS[rootRoute] || "此页面暂未开放。",
        target: getRouteTarget(normalized),
      };
    },
    routeForView,
    canRestoreMaintenanceTab,
    mountApplicationShell,
    updateApplicationShell,
    updateDirectoryBackLink,
    setShellReturn,
    setAuxiliaryLayerState,
    serviceAnnotationAnchor,
    watchSearchNavigation,
    rememberMaintenanceSource,
    takeMaintenanceSource,
    restoreMaintenanceSource,
    returnToPreviousRoute,
    maintenanceScrollOwner,
    restoreMaintenanceScrollPosition,
    restoreMaintenanceTrigger,
    captureCapabilityScroll,
    restoreCapabilityScroll,
    renderTopBar,
    renderGlobalSearch,
    renderSideNavigation,
    renderBreadcrumb,
    renderPageHeader,
    renderCatalogue,
    isCatalogue,
    renderWorkbenchLayout,
    renderRightInsightPanel,
    mountCapabilityWorkspace,
    renderCapabilitySummary,
    renderMcpStatusMonitor,
    updateMcpStatusMonitor,
    renderLocalModeStatus,
    hydrateLicenseStatus,
  };
})();
