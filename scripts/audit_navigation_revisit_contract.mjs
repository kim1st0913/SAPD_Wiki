// Isolated VM and component tests. No API requests, saved state or knowledge files.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import test from "node:test";
import { hasSearchEntryScripts, hasVersionedAsset } from "./search_entry_scripts.mjs";

const require = createRequire(import.meta.url);
globalThis.window = { addEventListener() {} };
globalThis.document = { addEventListener() {} };
for (const file of [
  "viewModels", "components/AppShell", "components/RuntimeState", "components/EnvironmentTree",
  "components/CapabilityNetworkPlacement", "components/CapabilityNetworkLayout", "components/EnvironmentLocalRelationMap", "components/StandardFrameworkTable",
  "components/FocusManagementMapping", "components/FocusScopeServiceMatrix", "components/CapabilityLocalRelationMap",
  "components/TechnicalServiceMaintenanceTable", "components/MaintenanceDetailPanel", "components/SystemSettings",
]) require("../frontend/capability-browser/" + file + ".js");
const v = window.sapdViewModels;
const c = window.sapdComponents;

test("loading the current route leaves a manually opened menu intact, navigating selects the new group", (t) => {
  const app = { dataset: { shellRoute: "/" } };
  const summary = { classList: { toggle() {} }, setAttribute() {} };
  const group = {
    dataset: { navId: "workbench" }, open: true, classList: { toggle() {} },
    querySelector: (selector) => selector.includes("summary") ? summary : null,
  };
  const original = { document, css: globalThis.CSS, frame: window.requestAnimationFrame };
  t.after(() => {
    globalThis.document = original.document;
    globalThis.CSS = original.css;
    window.requestAnimationFrame = original.frame;
  });
  globalThis.document = {
    getElementById: (id) => id === "app" ? app : null,
    querySelectorAll: (selector) => selector === ".navigation-group" ? [group] : [],
    querySelector: () => null,
  };
  globalThis.CSS = { escape: String };
  window.requestAnimationFrame = () => {};
  const refresh = (activeRoute) => c.AppShell.updateApplicationShell({ activeRoute });
  refresh("/");
  assert.equal(group.open, true);
  refresh("/standards/crf");
  assert.equal(group.open, false);
  refresh("/workbench/annotations");
  assert.equal(group.open, true);
});

const environmentWorkbench = {
  environment_scope_tree: ["E1", "E2"].map((id) => ({
    id, title: id,
    objects: [{
      id: "shared", title: "同一信息化对象", sources: [{ sheet: id }],
      segments: [{ id: id + "-s", title: "分段" }],
      scope_mappings: [{
        scope: { id: "scope-" + id, title: "作用域" },
        services: [{ id: "service-" + id, modules: [{ id: "module-" + id }], measures: [{ id: "measure-" + id }], systems: [{ id: "system-" + id }] }],
      }],
    }],
  })),
};
const envRequest = { selectedEnvironmentId: "E2", selectedSegmentId: "E2-s", selectedObjectId: "shared" };
const environment = (request) => v.buildEnvironmentWorkspaceViewModel({ environmentWorkbench, ...request });

test("环境树、详情、关系和来源均定位到 E2 分支", () => {
  const m = environment(envRequest);
  assert.deepEqual(m.selection, v.resolveEnvironmentSelection({ environmentWorkbench, ...envRequest }));
  assert.equal(m.selection.status, "selected");
  assert.equal(m.selectedEnvironment.id, "E2");
  assert.equal(m.selectedSegment.id, "E2-s");
  assert.equal(m.selectedObject.id, "shared");
  assert.deepEqual(m.detailPanel.segments.map((s) => s.id), ["E2-s"]);
  assert.deepEqual(m.sourceEvidence.map((s) => s.sheet), ["E2"]);
  assert.equal(m.scopeServiceRows.length, 1);
  const [row] = m.scopeServiceRows;
  assert.equal(row.scope.id, "scope-E2");
  assert.equal(row.service.id, "service-E2");
  assert.equal(row.modules[0].id, "module-E2");
  assert.equal(row.measures[0].id, "measure-E2");
  assert.equal(row.securitySystems[0].id, "system-E2");
  const html = c.EnvironmentLocalRelationMap.render({
    viewModel: m, activeTab: "mapping", selectedEnvironmentId: "E1", expandedIds: ["E1", "E2", "E1-s", "E2-s"],
  });
  const active = html.match(/<button class="[^"]*environment-tree-row [^"]*active"[^>]*>/g) || [];
  assert.equal(active.length, 1);
  assert.match(active[0], /data-environment-id="E2" data-environment-segment-id="E2-s" data-environment-object-id="shared"/);
  assert.equal(environment({ selectedSegmentId: "E2-s" }).selectedMode, "segment");
  assert.equal(environment({ selectedEnvironmentId: "E2" }).selectedMode, "environment");
  assert.equal(environment({ search: "scope-E2" }).selectionSource, "search");
});

test("过期路径、交叉分支、歧义和被筛掉的显式路径不能回退", () => {
  for (const [request, status] of [
    [{ selectedObjectId: "shared" }, "ambiguous"],
    [{ selectedObjectId: "shared", search: "scope-E1" }, "ambiguous"],
    [{ ...envRequest, selectedObjectId: "expired" }, "target_missing"],
    [{ ...envRequest, selectedSegmentId: "E1-s" }, "target_missing"],
    [{ ...envRequest, selectedEnvironmentId: "expired" }, "target_missing"],
    [{ ...envRequest, search: "scope-E1" }, "target_missing"],
  ]) {
    const m = environment(request);
    assert.equal(m.selection.status, status);
    assert.equal(m.selectedObject, null);
    assert.equal(m.selectedEnvironment, null);
    assert.equal(m.selectedSegment, null);
    assert.equal(m.scopeServiceRows.length, 0);
    assert.equal(m.sourceEvidence.length, 0);
    assert.match(c.EnvironmentLocalRelationMap.render({ viewModel: m, activeTab: "mapping" }), /重新选择/);
  }
  const management = structuredClone(environmentWorkbench);
  management.environment_scope_tree[1].objects[0].segments.push({ id: "E2-other", sources: [{ sheet: "other" }] });
  assert.equal(environment({ management, ...envRequest, selectedSegmentId: "" }).selection.status, "ambiguous");
  const m = environment({ management, ...envRequest });
  assert.deepEqual(m.detailPanel.segments.map((s) => s.id), ["E2-s"]);
  assert.deepEqual(m.sourceEvidence.map((s) => s.sheet), ["E2"]);
  management.environment_scope_tree[1].objects[0].segments = [];
  assert.equal(environment({ management, ...envRequest, selectedSegmentId: "E2:segment:unclassified" }).selectedObject.id, "shared");
});

const tab = (id, ids) => ({ id, title: id, columns: ["数量"], rows: ids.map((key) => ({ id: key, 数量: 0 })) });
const standards = { frameworks: [
  { id: "F1", title: "F1", tabs: [tab("first", ["row"])] },
  { id: "F2", title: "F2", tabs: [tab("first", ["row"]), tab("second", ["row", "other"])] },
] };
const standard = (request) => v.buildMaintenanceWorkspaceViewModel({ section: "standards", standards, standardFrameworkId: "F2", ...request });
const standardHtml = (model) => c.StandardFrameworkTable.render({ ...model, activeTableId: model.activeStandardTableId });

test("标准行仅在指定表选中，保留零值和超出初次渲染范围的定位目标", () => {
  const m = standard({ standardTableId: "second", selectedId: "row" });
  assert.equal(m.selection.status, "selected");
  assert.equal(m.selection.row.tableId, "second");
  assert.equal(m.detailPanel.facts[0].value, 0);
  const html = standardHtml(m);
  assert.match(html, /data-maintenance-detail="row" data-framework-id="F2" data-table-id="second" data-standard-row-ref="standard_control:F2:second:row"/);
  assert.equal((html.match(/<tr class="[^"]* active"/g) || []).length, 1);
  assert.equal(standard({ selectedId: "other" }).activeStandardTableId, "second");
  const bigTable = tab("many", Array.from({ length: 1001 }, (_, i) => "R" + i));
  const big = standard({ standards: { frameworks: [{ id: "F2", tabs: [bigTable] }] }, selectedId: "R1000" });
  assert.match(standardHtml(big), /<tr class="[^"]* active" data-maintenance-id="R1000"/);
});

test("标准框架、表和行失效或歧义时显示可恢复提示，旧指南路由不改投首页", () => {
  for (const [request, status] of [
    [{ standardFrameworkId: "expired", standardTableId: "first", selectedId: "row" }, "target_missing"],
    [{ standardFrameworkId: "", standardTableId: "first", selectedId: "row" }, "target_missing"],
    [{ standardFrameworkId: "F1", standardTableId: "expired", selectedId: "row" }, "target_missing"],
    [{ standardTableId: "expired", selectedId: "row" }, "target_missing"],
    [{ standardTableId: "first", selectedId: "other" }, "target_missing"],
    [{ standardTableId: "first", selectedId: "expired" }, "target_missing"],
    [{ selectedId: "row" }, "ambiguous"],
    [{ standards: { ...standards, loadedFrameworks: { F2: standards.frameworks[0] } }, selectedId: "row" }, "target_missing"],
  ]) {
    const model = standard(request);
    assert.equal(model.selection.status, status);
    assert.equal(model.selectedId, null);
    assert.equal(model.detailPanel, null);
    const html = standardHtml(model);
    assert.match(html, /role="status"/);
    assert.doesNotMatch(html, /<tr class="[^"]* active"/);
    if (request.standardTableId === "expired") {
      assert.doesNotMatch(html, /aria-selected="true"/);
      assert.match(html, /tabindex="0"[^>]*data-tab-target="first"/);
    }
  }
  const staleId = "mlps-level-3:mlps-level-3:999999";
  const invalid = standard({ standardTableId: "first", selectedId: staleId });
  assert.equal(invalid.selection.requestedId, staleId);
  assert.equal(invalid.selection.status, "target_missing");
  assert.match(standardHtml(invalid), /未定位到标准行，请重新选择。/);
  assert.ok(!standardHtml(invalid).includes(staleId));
  const stale = c.StandardFrameworkTable.render({ ...standard({}), activeTableId: "expired", selectedId: "row" });
  assert.doesNotMatch(stale, /aria-selected="true"/);
  assert.match(stale, /未定位到标准表/);
  for (const route of ["/standards/expired", "/guides/expired"]) {
    const target = c.AppShell.getRouteTarget(route);
    assert.equal(target.route, route);
    assert.equal(target.targetMissing, true);
  }
  assert.equal(c.AppShell.getRouteTarget("/standards/workforce-reference").route, "/standards/workforce-reference");
});

test("同名同码的数据过程不共用策略，跨生命周期、缺 ID 和过期请求不回退", () => {
  const lifecycleWorkbench = { objects: { lifecycle_stage: {
    a: { id: "a", code: "DT-A", lifecycleType: "data", title: "同名过程" },
    b: { id: "b", code: "DT-A", lifecycleType: "data", title: "同名过程" },
    p: { id: "p", lifecycleType: "application_security_development", title: "开发" },
    untyped: { id: "untyped", title: "未知" },
    noId: { code: "NO-ID", lifecycleType: "data" },
  } } };
  const options = {
    lifecycleWorkbench, lifecycleWorkbenchViewModel: v.buildLifecycleWorkbenchViewModel({ workbench: lifecycleWorkbench }),
    lifecycle: { data_lifecycle: { processes: [{
      id: "a", code: "DT-A", title: "同名过程",
      data_policy_rows: [{ category: "只属于A" }, { category: "错放的策略", stage_id: "b" }],
    }] } },
  };
  const dt = (selectedProcessId, search = "") => v.buildDataSecurityLifecycleViewModel({ ...options, selectedProcessId, search });
  assert.deepEqual(dt("a").policyRows.map((row) => row.category), ["只属于A"]);
  assert.deepEqual(dt("b").policyRows, []);
  assert.deepEqual(dt("b", "只属于A").navigationTree.map((s) => s.id), ["a"]);
  assert.equal(dt("b").relationshipSummary.technicalConsistencyStatus, "无法核对");
  for (const id of ["p", "expired", "NO-ID", "untyped"]) {
    assert.equal(dt(id).selection.status, "target_missing");
    assert.equal(dt(id).selectedStage, null);
  }
  for (const id of ["b", "expired", "untyped"]) {
    const ap = v.buildApplicationSecurityLifecycleViewModel({ ...options, selectedProcessId: id });
    assert.equal(ap.selection.status, "target_missing");
    assert.equal(ap.selectedStage, null);
  }
  const raw = v.buildDataSecurityLifecycleViewModel({ lifecycle: options.lifecycle, selectedProcessId: "a", search: "错放的策略" });
  assert.equal(raw.navigationTree.length, 0);
  assert.deepEqual(raw.selectedStage.dataPolicyRows.map((row) => row.category), ["只属于A"]);
});

test("技术映射核对要求两侧有可核对的标识，不以同名代替身份", () => {
  const first = { id: "s1", code: "same", title: "同名" };
  const other = { ...first, id: "s2" };
  const unnamed = { title: "同名" };
  for (const [services, policyServices, expected] of [
    [[], [], "无法核对"], [[first], [], "无法核对"], [[], [first], "无法核对"],
    [[unnamed], [unnamed], "无法核对"], [[first], [other], "待核对"], [[first], [first], "两表一致"],
  ]) {
    const stage = { id: "dt", title: "数据", order: 0, technical_services: services, data_policy_rows: [{ technical_services: policyServices }] };
    const m = v.buildDataSecurityLifecycleViewModel({ lifecycle: { data_lifecycle: { processes: [stage] } }, selectedProcessId: "dt" });
    assert.equal(m.selectedStage.order, 0);
    assert.equal(m.relationshipSummary.technicalConsistencyStatus, expected);
    assert.equal(m.relationshipSummary.serviceConsistencyDelta, expected === "无法核对" ? null : expected === "待核对" ? 2 : 0);
  }
});

function serviceModel(fields) {
  const service = { id: "S", code: "S1", title: "服务", sources: [{ sheet: "来源表", raw_value: "不显示原文", row: 0 }], ...fields };
  return v.buildMaintenanceWorkspaceViewModel({
    section: "services", selectedId: "S",
    management: { security_technical_services: [{ service, scopes: [{ id: "scope", title: "私有云" }] }] },
  });
}

test("服务回访仅展示选中服务的定义和适用范围，保留来源数据供后台定位", () => {
  const m = serviceModel({ description: "短摘要", definition: "受控定义 <服务>" });
  const html = c.TechnicalServiceMaintenanceTable.render({ ...m, scopeGroups: m.serviceScopeGroups });
  assert.match(html, /data-maintenance-detail="S" data-service-code="S1"/);
  assert.match(html, /<tr class="[^"]* active"[^>]*data-maintenance-id="S">/);
  assert.equal(m.sourceEvidence[0].row, 0);
  const detail = c.MaintenanceDetailPanel.render(m);
  assert.match(detail, /<h2 class="source-entity-title">服务<\/h2>/);
  assert.match(detail, /<p class="source-entity-desc">受控定义 &lt;服务&gt;<\/p>/);
  assert.match(detail, /class="r3-refs" data-tone="scope"[\s\S]*私有云/);
  assert.doesNotMatch(detail + html, /来源表|第 0 行|不显示原文|来源与版本|data-maintenance-evidence|定义状态|短摘要/);
  assert.doesNotMatch(c.MaintenanceDetailPanel.render(serviceModel({})), /待补充定义|source-entity-desc/);
});

test("服务没有标识时按行保留，不按同名、顺序或邻项打开详情", () => {
  const anonymous = { title: "同名服务", modules: [{ title: "模块甲" }, { title: "模块乙" }] };
  const management = { security_technical_services: [anonymous, { ...anonymous }, { title: "同名服务", code: "S-3" }] };
  const view = (selectedId) => v.buildMaintenanceWorkspaceViewModel({ management, section: "services", selectedId });
  for (const id of ["同名服务", "technical-service-0", "不存在"]) {
    const m = view(id);
    assert.equal(m.selection.status, "target_missing");
    assert.equal(m.detailPanel, null);
    assert.ok(!m.selection.message.includes(id));
  }
  const m = view("S-3");
  assert.equal(m.selection.status, "selected");
  const html = c.TechnicalServiceMaintenanceTable.render({ ...m, scopeGroups: m.serviceScopeGroups });
  assert.equal((html.match(/class="maintenance-data-row/g) || []).length, 3);
  assert.equal((html.match(/data-annotation-row-label=/g) || []).length, 1);
  assert.equal((html.match(/data-maintenance-detail=/g) || []).length, 1);
  assert.match(html, /data-maintenance-detail="S-3"/);
  const anonymousRows = [...html.matchAll(/<tr class="maintenance-data-row[\s\S]*?<\/tr>/g)]
    .map((match) => match[0]).filter((row) => !row.includes("data-maintenance-id"));
  assert.equal(anonymousRows.length, 2);
  for (const row of anonymousRows) {
    assert.match(row, />模块甲<[\s\S]*>模块乙</);
    assert.doesNotMatch(row, /data-annotation-collapsed|data-maintenance-detail/);
  }
});

test("来源响应不能替换已选服务的业务定义或显示溯源字段", () => {
  const m = serviceModel({ definition: "当前服务定义" });
  const item = { canonical_ref: "service:S", file_name: "/private/home/file.xlsx", source_cell: "C2", source_hash: "new", raw_value: "不显示原文" };
  const expected = c.MaintenanceDetailPanel.render(m);
  for (const extra of [{}, { canonicalRef: "service:other" }, { hasMore: true }, { status: "error", error: "读取失败" }]) {
    const html = c.MaintenanceDetailPanel.render({ ...m, evidence: {
      status: "ready", open: true, definition: "非业务定义", canonicalRef: "service:S", items: [item],
      knowledgeVersion: "V2", savedVersion: "V1", savedSourceHash: "old", ...extra,
    } });
    assert.equal(html, expected);
    assert.match(html, /当前服务定义/);
    assert.doesNotMatch(html, /非业务定义|file.xlsx|单元格|来源|版本|指纹|读取失败/);
  }
});

test("标准详情分开显示标题、条文和层级，零值及业务引用保留，溯源不进入表格和局部检索", () => {
  const row = {
    id: "control1", 等保控制项: "8.1.2 网络架构", 等保三级控制要求: "8.1.2.1网络架构本项要求包括：a)甲；b)乙",
    数量: 0, 参考来源: "GB/T 22239", source_file: "测试文件.xlsx", 行号: 456, 导入批次: "批次值",
  };
  const input = { standards: { frameworks: [{ id: "F2", columns: Object.keys(row).slice(1), rows: [row] }] }, selectedId: row.id };
  const m = standard(input);
  const table = standardHtml(m);
  const detail = c.MaintenanceDetailPanel.render(m);
  assert.match(detail, /<h2 class="source-entity-title">8\.1\.2\.1网络架构<\/h2>/);
  assert.match(detail, /本项要求包括：<br>a\)甲；<br>b\)乙/);
  assert.equal(detail.match(/本项要求包括/g).length, 1);
  assert.match(detail, /等保控制项<\/dt><dd[^>]*>8\.1\.2 网络架构/);
  assert.match(detail, /数量<\/dt><dd[^>]*>0<\/dd>/);
  assert.match(detail, /GB\/T 22239/);
  assert.doesNotMatch(detail + table, /source_file|测试文件|行号|导入批次|批次值|详情与来源/);
  assert.equal(standard({ ...input, search: "批次值" }).detailPanel, null);
  assert.equal(typeof c.StandardFrameworkTable.hideTooltip, "function");
});

test("管理映射展示行内全部 L3 和 L4，活动空缺时不推断关联", () => {
  const names = (prefix, n) => Array.from({ length: n }, (_, i) => ({ title: prefix + i }));
  const rows = [{ securityWorks: names("工作", 5), processReferences: names("流程", 6), activities: [] }];
  const render = () => c.FocusManagementMapping.render({ rows });
  const initial = render();
  assert.equal(initial.match(/<th>/g).length, 4);
  assert.match(initial, /流程5/);
  assert.match(initial, /工作4/);
  assert.doesNotMatch(initial, /L4 活动/);
  rows.push({ processReferences: names("另行流程", 2), activities: names("活动", 5) });
  const expanded = render();
  assert.equal(expanded.match(/<th>/g).length, 4);
  const [first, second] = expanded.split("<tbody>")[1].split("</tr>");
  assert.doesNotMatch(first, /活动4|另行流程/);
  assert.match(second, /另行流程1[\s\S]*L4 活动[\s\S]*活动4/);
});

test("关注点摘要与技术矩阵以当前服务 ID 和作用域定位，不跳转候选服务", () => {
  const focus = { id: "F", type: "capability_focus", title: "关注点" };
  const service = { id: "S", title: "服务", navigationId: "S" };
  const rows = ["one", "two"].map((id) => ({ focus, scope: { id, title: id }, services: [service] }));
  rows.push({ focus, scope: { id: "ambiguous" }, status: "ambiguous_service_mapping", candidateServices: [service] });
  rows.push({ focus, scope: { id: "stale" }, services: [{ ...service, navigationId: "other" }] });
  const options = {
    localRelationMap: { focus }, technicalMappingRows: rows,
    capabilityOverview: { selected: focus, selectedType: focus.type },
  };
  for (const activeTab of ["overview", "technical"]) {
    const html = c.CapabilityLocalRelationMap.render({ ...options, activeTab });
    assert.equal(html.match(/data-shell-service-id="S"/g).length, 2);
    for (const id of ["one", "two"]) assert.ok(html.includes(`data-shell-scope-id="${id}"`));
    assert.doesNotMatch(html, /data-shell-service-id="other"|data-shell-scope-id="ambiguous"/);
  }
  const stale = { ...options, capabilityOverview: { ...options.capabilityOverview, selected: { id: "other" } } };
  assert.doesNotMatch(c.CapabilityLocalRelationMap.render(stale), /data-shell-service-id/);
});

const ready = { status: "ready", loadedAt: "2026-12-13T02:00:00Z" };
const error = { status: "error", error: "读取失败<测试>" };
const settings = (route, mcp, mcpReadState) => c.SystemSettings.render({ route: "/settings/" + route, mcp, mcpReadState });
const ai = (service, connections, mcp) => settings("ai-integration", mcp, { service, connections });
const privacy = (audit, read) => settings("privacy-audit", { audit }, { audit: read });

test("服务与连接独立失败和恢复，状态未知时不显示已停止或启动按钮", () => {
  const mcp = { status: { service_state: "ready" }, connections: [] };
  const connectionFailure = ai(ready, error, mcp);
  assert.match(connectionFailure, /已启动/);
  assert.match(connectionFailure, /读取失败&lt;测试&gt;/);
  assert.doesNotMatch(connectionFailure, /尚无客户端连接记录|已停止/);
  assert.match(connectionFailure, /仅限本机连接，免认证/);
  const serviceFailure = ai(error, ready, { status: { service_state: "stopped" }, connections: [{ display_name: "恢复的连接" }] });
  assert.match(serviceFailure, /恢复的连接/);
  assert.match(serviceFailure, /状态未知/);
  assert.doesNotMatch(serviceFailure, /已停止|data-mcp-settings-action="start"/);
  const stale = ai({ ...error, loadedAt: ready.loadedAt }, ready, mcp);
  assert.match(stale, /上次成功读取/);
  assert.match(stale, /上次服务状态/);
  assert.doesNotMatch(stale, /data-mcp-settings-action="stop"/);
  const recovered = ai(ready, ready, { status: { service_state: "stopped" }, connections: [] });
  assert.match(recovered, /已停止/);
  assert.match(recovered, /data-mcp-settings-action="start"/);
  assert.match(recovered, /尚无客户端连接记录/);
  assert.doesNotMatch(recovered, /读取失败/);
  const paths = c.SystemSettings.render({ route: "/settings/system", pendingAction: "dataRoot" });
  assert.equal((paths.match(/data-settings-path-action="[^"]+" disabled/g) || []).length, 3);
});

test("审计失败、未知、空集、上次快照、保留策略和分页显示互不冒充", () => {
  const empty = { state: "ready", enabled: true, event_count: 0, recent_events: [] };
  const unknown = privacy({ ...empty, state: "unknown", enabled: false }, ready);
  assert.match(unknown, /状态未知/);
  assert.doesNotMatch(unknown, /未启用|暂无审计记录|<strong>0 条/);
  const failure = privacy(empty, error);
  assert.match(failure, /读取失败/);
  assert.match(failure, /data-settings-refresh/);
  assert.doesNotMatch(failure, /未启用|暂无审计记录|<strong>0 条/);
  const recovered = privacy(empty, ready);
  assert.match(recovered, /暂无审计记录/);
  assert.doesNotMatch(recovered, /30 天|已关闭|读取失败/);
  assert.match(privacy({ ...empty, auto_prune_audit: false }, ready), /已关闭/);
  assert.match(privacy({ ...empty, state: "disabled", enabled: false }, ready), /未启用/);
  const audit = {
    ...empty, event_count: 44, display_limit: 30, page: 2, page_count: 3, page_size: 10,
    auto_prune_audit: true, retention_days: 7, retention_bytes: 1048576, max_events: 100,
    recent_events: [{ event_type: "TOOL_CALL", tool_name: "search_knowledge", result_code: "OK", occurrence_count: 10 }],
  };
  const page = privacy(audit, ready);
  assert.match(page, /原始记录 11–20，本页合并为 1 组（共存储 44 条）/);
  assert.match(page, /第 2 \/ 3 页/);
  assert.match(page, /7 天、100 条或 1 MB/);
  const stale = privacy(audit, { ...error, loadedAt: ready.loadedAt });
  assert.match(stale, /上次快照/);
  assert.doesNotMatch(stale, /data-mcp-audit-page|记录正常/);
});

test("入口资源应唯一、带版本且顺序正确，不依赖某次构建的时间戳", () => {
  const client = '<script defer src="./dataClient.js?v=next-1"></script>';
  const app = '<script src="./app.js?v=next-2"></script>';
  assert.ok(hasSearchEntryScripts(client + app));
  assert.ok(hasVersionedAsset('<link rel="stylesheet" href="./app.css?v=3">', "app.css"));
  for (const invalid of [
    app + client, client + app + app, client + "<!-- " + app + " -->",
    client + app.replace("app.js", "app.js.old"), client + app.replace("next-2", ""),
    client + app.replace("next-2", "1&v=2"), client + app.replace("?v=next-2", ""),
  ]) assert.equal(hasSearchEntryScripts(invalid), false);
});

test("a shared module survives capability graph drag, detour and restore at different widths", () => {
  const layout = c.CapabilityNetworkLayout;
  for (const width of [650, 1050]) {
    const node = (kind, key, tw) => ({ kind, key, tw, w: tw, th: 35, r: kind === "focus" ? 25 : 16 });
    const focus = node("focus", "F", 94);
    const a = node("service", "S1", 114);
    const b = node("service", "S2", 132);
    const shared = node("module", "M1", 126);
    const standard = node("standard", "N", 100);
    const nodes = [focus, a, b, shared, standard];
    const edges = [[focus,a], [focus,b], [a,shared], [b,shared], [focus,standard]].map(([a,b]) => ({ a, b }));
    const { w, h } = layout.plan(nodes, edges, focus, width, 480);
    const verify = () => {
      for (const n of nodes) assert.ok(layout.vacant(n, nodes, w, h, n), n.key);
      for (const edge of edges) {
        assert.ok(edge.path.length >= 2);
        for (const segment of layout.fragments(edge)) {
          for (const n of nodes) {
            if (n === edge.a || n === edge.b) continue;
            assert.ok(!layout.pierces(segment.a, segment.b, n.box), n.key);
          }
        }
      }
    };
    verify();
    assert.equal(layout.cut(edges).pairs, 0);
    const before = layout.save(nodes, edges);
    const initial = JSON.stringify(before);
    assert.ok(layout.moveClear(a, { x: shared.x, y: shared.y }, nodes, edges, w, h, Infinity, true));
    verify();
    assert.ok(layout.len(a, shared) > a.r + shared.r);
    layout.load(nodes, edges, before);
    assert.equal(JSON.stringify(layout.save(nodes, edges)), initial);
  }
});

test("dense graph placement keeps object identity, labels and all routes stable across projection order changes", () => {
  const layout = c.CapabilityNetworkLayout;
  function sample(split, reverse) {
    const node = (key, kind) => ({ key, kind, tw: 94, w: 94, th: 35, r: kind === "focus" ? 25 : 16 });
    const root = node("root", "focus");
    const services = ["a", "b", "c"].map((key) => node(key, "service"));
    const shared = node("shared", "module");
    const other = node("other", split ? "service" : "measure");
    const nodes = [root, ...services, shared, other];
    const edges = [];
    for (const service of services) {
      edges.push({ a: root, b: service }, { a: service, b: shared });
      if (split) {
        const join = node("join-" + service.key, "measure");
        nodes.push(join);
        edges.push({ a: service, b: join }, { a: other, b: join });
      } else edges.push({ a: service, b: other });
    }
    if (split) edges.push({ a: root, b: other });
    if (reverse) {
      nodes.reverse();
      edges.reverse();
    }
    const ids = nodes.map((n) => n.key);
    const key = (e) => e.a.key + "/" + e.b.key;
    const relations = edges.map(key);
    const { w, h } = layout.plan(nodes, edges, root, 1031, 524);
    assert.deepEqual(nodes.map((n) => n.key), ids);
    assert.deepEqual(edges.map(key), relations);
    for (const n of nodes) assert.ok(layout.vacant(n, nodes, w, h, n), n.key);
    const paths = {};
    for (const edge of edges) {
      assert.equal(edge.path[0], edge.a);
      assert.equal(edge.path.at(-1), edge.b);
      for (const point of edge.path) assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y));
      paths[key(edge)] = edge.path.map(({ x, y }) => [x, y]);
      for (const { a, b } of layout.fragments(edge)) {
        for (const n of nodes) {
          if (n !== edge.a && n !== edge.b) assert.equal(layout.pierces(a, b, n.box), false, n.key);
        }
      }
    }
    return paths;
  }
  for (const split of [false, true]) assert.deepEqual(sample(split, true), sample(split, false));
});

test("oversized graphs keep all routes and label clearance without the dense placement search", (t) => {
  const layout = c.CapabilityNetworkLayout;
  const refine = t.mock.method(c.CapabilityNetworkPlacement, "refine");
  const node = (kind, i, r) => ({ key: kind + i, family: "技术", kind, r, tw: 96, th: 20 });
  const root = node("root", 1, 27);
  const services = Array.from({ length: 16 }, (_, i) => node("service", i, 16));
  const modules = Array.from({ length: 68 }, (_, i) => node("module", i, 12));
  const nodes = [root, ...services, ...modules];
  const edges = services.map((b) => ({ a: root, b }));
  modules.forEach((b, i) => {
    for (const j of [i, i + 1 + Math.floor(i / services.length)]) edges.push({ a: services[j % services.length], b });
  });
  const { w, h } = layout.plan(nodes, edges, root, 900, 580);
  assert.equal(refine.mock.callCount(), 0);
  assert.equal(edges.length, 152);
  for (const n of nodes) assert.ok(layout.vacant(n, nodes, w, h, n), n.key);
  for (const edge of edges) {
    assert.equal(edge.path[0], edge.a);
    assert.equal(edge.path.at(-1), edge.b);
    for (const { a, b } of layout.fragments(edge)) {
      for (const n of nodes) if (n !== edge.a && n !== edge.b) assert.equal(layout.pierces(a, b, n.box), false);
    }
  }
});

test("framing preserves a readable centred graph and includes offscreen labels and bends", () => {
  const { framing } = c.CapabilityNetworkPlacement;
  const plane = { w: 1200, h: 800 };
  const nodes = [{ box: { l: 205, r: 990, t: 120, b: 680 } }];
  const edge = { path: [{ x: 300, y: 240 }, { x: 620, y: 180 }] };
  assert.deepEqual(framing(nodes, [edge], plane, 800, 600), { x: 600, y: 400, ww: 800, hh: 600 });
  nodes[0].box.r = 1050;
  edge.path.push({ x: 150, y: 730 });
  const frame = framing(nodes, [edge], plane, 800, 600);
  assert.equal(frame.x, 600);
  assert.equal(frame.y, 425);
  assert.ok(frame.ww > 900 && frame.hh > 610);
});

test("an avoidable crossing can be cleared without moving nodes or changing any endpoint", () => {
  const point = (x, y) => ({ x, y, box: { l: x - 8, r: x + 8, t: y - 8, b: y + 8 } });
  const nodes = [point(20, 160), point(320, 160), point(175, 135), point(175, 185)];
  const route = (a, b) => ({ a, b, path: [a, b] });
  const edges = [route(nodes[0], nodes[1]), route(nodes[2], nodes[3])];
  const before = JSON.stringify(nodes);
  const layout = c.CapabilityNetworkLayout;
  assert.equal(layout.cut(edges).pairs, 1);
  c.CapabilityNetworkPlacement.tidy(nodes, edges, 360, 320, layout);
  assert.equal(layout.cut(edges).pairs, 0);
  assert.equal(JSON.stringify(nodes), before);
  for (const e of edges) {
    assert.equal(e.path[0], e.a);
    assert.equal(e.path.at(-1), e.b);
    for (const s of layout.fragments(e)) {
      for (const n of nodes) if (n !== e.a && n !== e.b) assert.equal(layout.pierces(s.a, s.b, n.box), false);
    }
  }
});

test("keyboard pan survives a local or service round trip, but stationary focus keeps automatic fitting", () => {
  // Exercise the mounted component's own viewport functions with a fixed 948 × 402 pane.
  const source = readFileSync(require.resolve("../frontend/capability-browser/components/CapabilityNetwork.js"), "utf8");
  const functions = ["focusNode", "viewport", "restoreView", "centre"].map((name) => {
    const start = source.indexOf("    function " + name + "(");
    assert.notEqual(start, -1);
    return source.slice(start, source.indexOf("\n    }", start) + 6);
  });
  const box = { left: 0, top: 0, right: 948, bottom: 402, width: 948, height: 402 };
  const pane = {
    area: { clientWidth: box.width, clientHeight: box.height, getBoundingClientRect: () => box },
    size: [box.width, box.height], plane: { w: 2400, h: 990 }, local: null, active: null, gesture: null,
    components: c, visible: [{ box: { l: 12, t: 12, r: 2388, b: 978 } }], links: [],
    at: (node) => node, peerOf() {}, highlight() {}, transform() {},
  };
  vm.runInNewContext(functions.join("\n"), pane);
  const focus = (x, y) => pane.focusNode({ el: {
    matches: () => true,
    getBoundingClientRect: () => ({ left: x - 32, right: x + 32, top: y - 20, bottom: y + 20 }),
  } });
  pane.centre("auto");
  const initial = pane.viewport();
  focus(200, 144);
  assert.deepEqual(pane.viewport(), initial);
  pane.gesture = {};
  focus(-298, 144);
  assert.deepEqual(pane.viewport(), initial);
  pane.gesture = null;
  focus(-298, 144);
  const panned = pane.viewport();
  assert.equal(panned.zoom, initial.zoom);
  assert.equal(panned.ty, initial.ty);
  assert.equal(-298 + panned.tx - initial.tx, 40);
  pane.centre("auto");
  pane.restoreView(panned);
  assert.deepEqual(pane.viewport(), panned);
  pane.centre("auto");
  focus(300, 512);
  const vertical = pane.viewport();
  assert.equal(vertical.tx, initial.tx);
  assert.equal(512 + vertical.ty - initial.ty, 374);
  pane.centre("auto");
  pane.restoreView(vertical);
  assert.deepEqual(pane.viewport(), vertical);
  pane.centre(true);
  const explicit = pane.viewport();
  focus(-298, 144);
  assert.deepEqual(pane.viewport(), explicit);
});

test("wide planar graphs use available space without losing readable captions or changing links", () => {
  const layout = c.CapabilityNetworkLayout;
  const { tighten, framing } = c.CapabilityNetworkPlacement;
  const nodes = [[850, 450], [200, 160], [1510, 160], [1510, 740], [200, 740]].map(([x, y], i) => {
    const node = { key: String(i), r: i ? 16 : 27, tw: 116, th: 35, kind: i ? "service" : "root" };
    return Object.assign(node, layout.pose(node, x, y, 0));
  });
  const edges = nodes.slice(1).map((b) => ({ a: nodes[0], b, path: [nodes[0], b] }));
  const old = { w: 1700, h: 900, scale: 1 };
  const fit = (plane) => {
    const bounds = framing(nodes, edges, plane, 948, 402);
    return Math.min(948 / bounds.ww, 402 / bounds.hh);
  };
  assert.ok(fit(old) < 0.72);
  const plane = tighten(nodes, edges, old, 948, 402, layout);
  assert.ok(fit(plane) >= 0.72);
  assert.equal(layout.cut(edges).pairs, 0);
  for (const [i, e] of edges.entries()) {
    assert.equal(e.path[0], nodes[0]);
    assert.equal(e.path[1], nodes[i + 1]);
    for (const n of nodes) {
      if (n !== e.a && n !== e.b) assert.equal(layout.pierces(e.a, e.b, n.box, 1.8), false);
      assert.equal(n.tw, 116);
      assert.equal(n.th, 35);
    }
  }
  const pose = JSON.stringify(nodes);
  assert.equal(tighten(nodes, edges, plane, 948, 402, layout), plane, "do not move a readable drawing");
  edges[0].path.splice(1, 0, { x: 2100, y: 35 });
  assert.equal(tighten(nodes, edges, old, 948, 402, layout), old, "routed paths must retain their bends");
  assert.equal(JSON.stringify(nodes), pose);
});
